import { and, desc, eq, inArray, isNotNull, isNull, lte, ne, sql } from "drizzle-orm";

import { messageStatuses, visibilityNames } from "#/lib/conversations.ts";
import type { MessageStatus, messageKinds } from "#/lib/conversations.ts";

import type { Writer } from "#/organization/database.ts";
import { customerWrote, mergeLeads } from "#/organization/leads.ts";
import {
  contactAlias,
  conversation,
  media,
  message,
  quote,
  sendAttempt,
  whatsappLink,
} from "#/organization/schema.ts";

// Takes in what happened on WhatsApp, in clockwerk's own terms: who carried it is not
// said here (docs/adr/0002). Anything can come twice, and in any order, so each item is
// written so that taking it again, or before what it speaks of, ends in the same rows.

type MessageRow = typeof message.$inferSelect;

/** What names a message: its id alone is not unique. */
interface MessageRef {
  contactId: string;
  fromMe: boolean;
  messageId: string;
}

interface MediaFile {
  id: string;
  mime: string;
  size: number;
}

export interface MessageContent {
  kind: (typeof messageKinds)[number];
  text: string | null;
  truncated: boolean;
  fileName: string | null;
  seconds: number | null;
  reason: string | null;
  media: MediaFile | null;
}

export type IntakeItem =
  | {
      type: "contact";
      contactId: string;
      phone: string | null;
      name: string | null;
      replaces: string[];
    }
  | {
      type: "message";
      ref: MessageRef;
      at: number;
      history: boolean;
      content: MessageContent;
    }
  | { type: "edit"; ref: MessageRef; at: number; text: string; truncated: boolean }
  | { type: "deletion"; ref: MessageRef; at: number }
  | { type: "reaction"; ref: MessageRef; at: number; byMe: boolean; emoji: string | null }
  | {
      type: "receipt";
      contactId: string;
      messageIds: string[];
      status: "delivered" | "read" | "played";
    }
  | { type: "mediaUnavailable"; mediaId: string; reason: string };

/** Stores one item in `writer`'s transaction. */
export function takeIn(writer: Writer, item: IntakeItem): void {
  switch (item.type) {
    case "contact":
      return meetContact(writer, item);
    case "message":
      return storeMessage(writer, item);
    case "edit": {
      const { text: editedText, truncated: editedTruncated, at: editedAt } = item;
      return edit(writer, messageRow(writer, item.ref), { editedText, editedTruncated, editedAt });
    }
    case "deletion": {
      const row = messageRow(writer, item.ref);
      return change(writer, row, { deletedAt: row.deletedAt ?? item.at });
    }
    case "reaction":
      return react(writer, messageRow(writer, item.ref), item);
    case "receipt":
      for (const messageId of item.messageIds) {
        const ref = { contactId: item.contactId, fromMe: true, messageId };
        raiseStatus(writer, messageRow(writer, ref), item.status);
      }
      return;
    case "mediaUnavailable":
      // A file already here stays.
      writer
        .update(media)
        .set({ state: "unavailable", reason: item.reason })
        .where(and(eq(media.id, item.mediaId), ne(media.state, "stored")))
        .run();
  }
}

// Contacts

/** The conversation with a contact, by the id it has now or one it had; undefined when there is none. */
export function findConversation(writer: Writer, contactId: string) {
  const current = writer
    .select()
    .from(conversation)
    .where(eq(conversation.contactId, contactId))
    .get();
  return (
    current ??
    writer
      .select({ conversation })
      .from(contactAlias)
      .innerJoin(conversation, eq(conversation.id, contactAlias.conversationId))
      .where(eq(contactAlias.contactId, contactId))
      .get()?.conversation
  );
}

function addConversation(writer: Writer, contactId: string) {
  return writer.insert(conversation).values({ contactId }).returning().get();
}

function meetContact(writer: Writer, item: Extract<IntakeItem, { type: "contact" }>) {
  const { contactId, phone, name } = item;
  const replaces = item.replaces.filter((id) => id !== contactId);
  // An old id that comes as a contact's own is someone else's by now.
  writer.delete(contactAlias).where(eq(contactAlias.contactId, contactId)).run();
  const own = (id: string) =>
    writer.select().from(conversation).where(eq(conversation.contactId, id)).get();

  let target = own(contactId);
  for (const oldId of replaces) {
    // Only a conversation still under that id is this contact's. An alias of another's
    // is a phone that changed hands: what was said stays with whom it was said to.
    const old = own(oldId);
    if (old && target) {
      mergeConversation(writer, target.id, old);
    } else if (old) {
      // The conversation keeps its own id, so a page open on it stays there.
      writer.update(conversation).set({ contactId }).where(eq(conversation.id, old.id)).run();
      target = old;
    }
  }
  target ??= addConversation(writer, contactId);
  for (const oldId of replaces) {
    writer
      .insert(contactAlias)
      .values({ contactId: oldId, conversationId: target.id })
      .onConflictDoUpdate({
        target: contactAlias.contactId,
        set: { conversationId: target.id },
      })
      .run();
  }
  if (phone !== null) {
    // A phone is one contact's at a time: a reply by phone must reach nobody else.
    writer
      .update(conversation)
      .set({ phone: null })
      .where(and(eq(conversation.phone, phone), ne(conversation.id, target.id)))
      .run();
  }
  writer
    .update(conversation)
    .set({ phone, name: name ?? target.name, linkedPhone: linkedPhone(writer) })
    .where(eq(conversation.id, target.id))
    .run();
}

/** The business's number whose messages are coming in. */
function linkedPhone(writer: Writer) {
  return writer.select({ phone: whatsappLink.phone }).from(whatsappLink).get()?.phone ?? null;
}

/** Moves all of `old` into the conversation `targetId`, the same contact's, and removes it. */
function mergeConversation(
  writer: Writer,
  targetId: string,
  old: typeof conversation.$inferSelect,
) {
  const moving = writer.select().from(message).where(eq(message.conversationId, old.id)).all();
  for (const row of moving) {
    const twin = writer
      .select()
      .from(message)
      .where(
        and(
          eq(message.conversationId, targetId),
          eq(message.fromMe, row.fromMe),
          eq(message.messageId, row.messageId),
        ),
      )
      .get();
    if (twin) {
      // Of the two, the one that holds the message itself stays.
      const [kept, dropped] = twin.kind === null ? [row, twin] : [twin, row];
      absorb(writer, kept, dropped);
    }
  }
  writer
    .update(message)
    .set({ conversationId: targetId })
    .where(eq(message.conversationId, old.id))
    .run();
  writer
    .update(contactAlias)
    .set({ conversationId: targetId })
    .where(eq(contactAlias.conversationId, old.id))
    .run();
  const target = writer
    .select({ customerId: conversation.customerId })
    .from(conversation)
    .where(eq(conversation.id, targetId))
    .get();
  if (old.customerId !== null && (target?.customerId ?? old.customerId) !== old.customerId) {
    // The other conversation is somebody else's: these quotes stay with whom they were for.
    writer
      .update(quote)
      .set({ customerId: old.customerId })
      .where(and(eq(quote.conversationId, old.id), isNull(quote.customerId)))
      .run();
  }
  writer
    .update(quote)
    .set({ conversationId: targetId })
    .where(eq(quote.conversationId, old.id))
    .run();
  mergeLeads(writer, targetId, old);
  if (old.customerId !== null) {
    writer
      .update(conversation)
      .set({ customerId: old.customerId })
      .where(and(eq(conversation.id, targetId), isNull(conversation.customerId)))
      .run();
  }
  seeAnswered(writer, targetId);
  // What staff chose for the contact holds under its new id: of two choices, the one that shows less.
  const showLess = visibilityNames.slice(0, visibilityNames.indexOf(old.visibility));
  writer
    .update(conversation)
    .set({ visibility: old.visibility })
    .where(and(eq(conversation.id, targetId), inArray(conversation.visibility, showLess)))
    .run();
  writer.delete(conversation).where(eq(conversation.id, old.id)).run();
}

/** Adds to `kept` what only `dropped` knows of the same message, and removes `dropped`. */
function absorb(writer: Writer, kept: MessageRow, dropped: MessageRow) {
  writer
    .update(sendAttempt)
    .set({ messageId: kept.id })
    .where(eq(sendAttempt.messageId, dropped.id))
    .run();
  writer.update(quote).set({ messageId: kept.id }).where(eq(quote.messageId, dropped.id)).run();
  writer.delete(message).where(eq(message.id, dropped.id)).run();
  if (kept.kind === "unsupported" && dropped.kind !== null) {
    change(writer, kept, contentOf(dropped));
  }
  edit(writer, kept, dropped);
  react(writer, kept, { byMe: true, emoji: dropped.ourReaction, at: dropped.ourReactionAt });
  react(writer, kept, { byMe: false, emoji: dropped.theirReaction, at: dropped.theirReactionAt });
  if (dropped.status !== null) {
    raiseStatus(writer, kept, dropped.status);
  }
  change(writer, kept, {
    deletedAt: kept.deletedAt ?? dropped.deletedAt,
    seenAt: kept.seenAt ?? dropped.seenAt,
    receiptPending: kept.receiptPending || dropped.receiptPending,
  });
}

// Messages

/** The row of a message, made without the message itself when it has not come yet. */
function messageRow(writer: Writer, { contactId, fromMe, messageId }: MessageRef): MessageRow {
  const { id: conversationId } =
    findConversation(writer, contactId) ?? addConversation(writer, contactId);
  const found = writer
    .select()
    .from(message)
    .where(
      and(
        eq(message.conversationId, conversationId),
        eq(message.fromMe, fromMe),
        eq(message.messageId, messageId),
      ),
    )
    .get();
  return (
    found ??
    writer
      .insert(message)
      .values({ conversationId, fromMe, messageId, at: 0, sortAt: 0 })
      .returning()
      .get()
  );
}

function change(writer: Writer, row: MessageRow, values: Partial<MessageRow>) {
  writer.update(message).set(values).where(eq(message.id, row.id)).run();
}

function contentOf(
  from: Omit<MessageContent, "media" | "kind"> & Pick<MessageRow, "kind" | "mediaId">,
) {
  const { kind, text, truncated, fileName, seconds, reason, mediaId } = from;
  return { kind, text, truncated, fileName, seconds, reason, mediaId };
}

function storeMessage(writer: Writer, item: Extract<IntakeItem, { type: "message" }>) {
  const { at, history, content } = item;
  let row = messageRow(writer, item.ref);
  if (content.media) {
    writer.insert(media).values(content.media).onConflictDoNothing().run();
  }
  const shown = contentOf({ ...content, mediaId: content.media?.id ?? null });
  if (row.kind === null) {
    // A new row: messages of the same instant show in the order they came, whatever was said of them before.
    writer.delete(message).where(eq(message.id, row.id)).run();
    row = writer
      .insert(message)
      .values({ ...row, ...shown, id: undefined, at, sortAt: at, history })
      .returning()
      .get();
    if (!item.ref.fromMe && !history) {
      customerWrote(writer, row.conversationId, at);
    }
  } else if (row.kind === "unsupported" && content.kind !== "unsupported") {
    // The same message, now one that can be shown.
    change(writer, row, shown);
  }
  writer
    .update(conversation)
    .set({ linkedPhone: linkedPhone(writer) })
    .where(eq(conversation.id, row.conversationId))
    .run();
  if (item.ref.fromMe) {
    raiseStatus(writer, row, "sent");
  }
  if (!history) {
    seeAnswered(writer, row.conversationId);
  }
}

/** What the business answered on another device was read there, whichever of the two came first. */
function seeAnswered(writer: Writer, conversationId: string) {
  const answer = writer
    .select({ at: message.at })
    .from(message)
    .where(
      and(
        eq(message.conversationId, conversationId),
        eq(message.fromMe, true),
        eq(message.history, false),
        isNotNull(message.kind),
        isNull(message.sentBy),
      ),
    )
    .orderBy(desc(message.sortAt))
    .limit(1)
    .get();
  if (answer) {
    writer
      .update(message)
      .set({ seenAt: Date.now() })
      .where(
        and(
          eq(message.conversationId, conversationId),
          eq(message.fromMe, false),
          isNotNull(message.kind),
          isNull(message.seenAt),
          lte(message.at, answer.at),
        ),
      )
      .run();
  }
}

/** Whether something said at `at`, if ever, is newer than what was said at `last`. */
function isNewer(at: number | null, last: number | null): at is number {
  return at !== null && (last === null || at > last);
}

function edit(
  writer: Writer,
  row: MessageRow,
  latest: Pick<MessageRow, "editedText" | "editedTruncated" | "editedAt">,
) {
  const { editedText, editedTruncated, editedAt } = latest;
  if (isNewer(editedAt, row.editedAt)) {
    change(writer, row, { editedText, editedTruncated, editedAt });
  }
}

function react(
  writer: Writer,
  row: MessageRow,
  reaction: { byMe: boolean; emoji: string | null; at: number | null },
) {
  const { byMe, emoji, at } = reaction;
  if (isNewer(at, byMe ? row.ourReactionAt : row.theirReactionAt)) {
    change(
      writer,
      row,
      byMe
        ? { ourReaction: emoji, ourReactionAt: at }
        : { theirReaction: emoji, theirReactionAt: at },
    );
  }
}

/** Moves a message of the business's forward to `status`, never back; says whether it moved. */
export function raiseStatus(
  writer: Writer,
  row: Pick<MessageRow, "id" | "status">,
  status: MessageStatus,
): boolean {
  const rank = (one: MessageStatus | null) => (one === null ? -1 : messageStatuses.indexOf(one));
  if (rank(status) <= rank(row.status)) {
    return false;
  }
  writer
    .update(message)
    // Out of the queue, it shows when it was written until its own time is known.
    .set({ status, error: null, sortAt: sql`min(${message.sortAt}, ${message.at})` })
    .where(eq(message.id, row.id))
    .run();
  return true;
}

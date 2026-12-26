import { randomBytes } from "node:crypto";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import * as z from "zod";

import { longestText } from "#/lib/conversations.ts";
import type { MessageStatus } from "#/lib/conversations.ts";
import { replyKind } from "#/lib/media-files.ts";

import type { Database, Writer } from "#/organization/database.ts";
import { raiseStatus } from "#/organization/intake.ts";
import type { Acting } from "#/organization/members.ts";
import { conversation, media, message, sendAttempt, whatsappLink } from "#/organization/schema.ts";

// The replies staff write, and their way out: one at a time, in the order they were
// written, each under a message id chosen before it goes, so that one whose fate is not
// known is asked about again and never sent twice.

/** Where a reply waiting to go shows: after every message with a time of its own. */
const lastPlace = Number.MAX_SAFE_INTEGER;

const replySchema = z.object({
  conversationId: z.string(),
  /** The browser's own name for this reply, the same when it tries again. */
  replyId: z.uuid(),
  /** The reply, or the caption of its file. */
  text: z.string().trim().max(longestText).default(""),
  /** A file uploaded before (`addMedia`). */
  media: z
    .object({
      id: z.string(),
      fileName: z.string().trim().min(1).max(255).nullable().default(null),
      seconds: z.number().int().nonnegative().nullable().default(null),
    })
    .nullable()
    .default(null),
});

export type ReplyInput = z.input<typeof replySchema>;

/** Puts a member's reply at the end of the queue. The same `replyId` again changes nothing. */
export function queueReply(
  database: Database,
  acting: Acting,
  input: ReplyInput,
): { ok: true } | { ok: false; reason: "invalidInput" | "notFound" } {
  const parsed = replySchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, reason: "invalidInput" };
  }
  const { conversationId, replyId } = parsed.data;
  return database.transaction((tx) => {
    const found = tx
      .select({ id: conversation.id })
      .from(conversation)
      .where(eq(conversation.id, conversationId))
      .get();
    if (!found) {
      return { ok: false, reason: "notFound" } as const;
    }
    const content = contentOf(tx, parsed.data);
    if (!content) {
      return { ok: false, reason: "invalidInput" } as const;
    }
    const isQueued = tx
      .select({ id: message.id })
      .from(message)
      .where(eq(message.replyId, replyId))
      .get();
    if (!isQueued) {
      addToQueue(tx, acting, { conversationId, replyId, ...content });
    }
    return { ok: true } as const;
  });
}

type Outgoing = Pick<typeof message.$inferInsert, "conversationId" | "replyId"> & Content;

/** Writes a message at the end of the queue, and returns its id. */
export function addToQueue(writer: Writer, acting: Acting, outgoing: Outgoing) {
  return writer
    .insert(message)
    .values({
      ...outgoing,
      fromMe: true,
      messageId: `3EB0${randomBytes(9).toString("hex").toUpperCase()}`,
      at: Date.now(),
      sortAt: lastPlace,
      status: "waiting",
      sentBy: acting.userId,
    })
    .returning({ id: message.id })
    .get().id;
}

type Content = Pick<
  typeof message.$inferInsert,
  "kind" | "text" | "mediaId" | "fileName" | "seconds"
>;

/** What a reply says, by the file it carries; null when it says nothing, or its file is not here. */
function contentOf(
  writer: Writer,
  { text, media: file }: z.output<typeof replySchema>,
): Content | null {
  if (!file) {
    return text === "" ? null : { kind: "text", text };
  }
  const stored = writer
    .select({ mime: media.mime })
    .from(media)
    .where(and(eq(media.id, file.id), eq(media.state, "stored")))
    .get();
  const kind = stored && replyKind(stored.mime);
  const caption = text === "" ? null : text;
  switch (kind) {
    case "image":
      return { kind, mediaId: file.id, text: caption };
    case "document":
      return { kind, mediaId: file.id, text: caption, fileName: file.fileName ?? "archivo.pdf" };
    case "voice":
      return { kind, mediaId: file.id, seconds: file.seconds ?? 0 };
    case undefined:
    case null:
      return null;
  }
}

/** What was last said of the business's WhatsApp. */
export interface LinkStatus {
  state: string;
  reason: string | null;
  linkId: string | null;
  receive: boolean | null;
  phone: string | null;
  historyProgress: number | null;
}

export function linkStatus(writer: Writer) {
  return writer.select().from(whatsappLink).get();
}

/**
 * Keeps the latest status, and settles what it decides: a reply that was going out under
 * another link may have gone, and one written for another number never goes to this one.
 */
export function updateLink(database: Database, status: LinkStatus) {
  database.transaction((tx) => {
    const lastPhone = linkStatus(tx)?.phone ?? null;
    const row = { ...status, id: 1, phone: status.phone ?? lastPhone };
    tx.insert(whatsappLink)
      .values(row)
      .onConflictDoUpdate({ target: whatsappLink.id, set: row })
      .run();
    const attempt = tx.select().from(sendAttempt).get();
    if (attempt && attempt.linkId !== status.linkId) {
      settle(tx, attempt.messageId, { status: "unknown" });
    }
    if (lastPhone !== null && row.phone !== lastPhone) {
      tx.update(message)
        .set({ status: "failed", error: "anotherNumber", sortAt: message.at })
        .where(eq(message.status, "waiting"))
        .run();
    }
  });
}

function outgoing(writer: Writer) {
  return (
    writer
      .select({ attempt: sendAttempt, message, media })
      .from(sendAttempt)
      .innerJoin(message, eq(message.id, sendAttempt.messageId))
      .leftJoin(media, eq(media.id, message.mediaId))
      .get() ?? null
  );
}

/** A reply as it is handed over: the message, its file, and the link and contact it goes under. */
export type OutgoingReply = NonNullable<ReturnType<typeof outgoing>>;

/** The reply with no answer yet, to hand over again unchanged after a lost connection; null when there is none. */
export function repeatReply(database: Database): OutgoingReply | null {
  return database.transaction((tx) => {
    tx.update(sendAttempt).set({ repeated: true }).run();
    return outgoing(tx);
  });
}

/** The next reply to hand over; null while one has no answer yet, or none can go. */
export function nextReply(database: Database): OutgoingReply | null {
  return database.transaction((tx) => {
    const link = linkStatus(tx);
    if (link?.state !== "connected" || link.linkId === null) {
      return null;
    }
    if (tx.select().from(sendAttempt).get()) {
      return null;
    }
    const waiting = tx
      .select({
        id: message.id,
        contactId: conversation.contactId,
        phone: conversation.phone,
        linkedPhone: conversation.linkedPhone,
      })
      .from(message)
      .innerJoin(conversation, eq(conversation.id, message.conversationId))
      .where(eq(message.status, "waiting"))
      .orderBy(asc(message.id))
      .all();
    for (const next of waiting) {
      const to = link.receive === false ? byPhone(next, link.phone) : { contactId: next.contactId };
      if ("contactId" in to) {
        tx.insert(sendAttempt)
          .values({ messageId: next.id, linkId: link.linkId, contactId: to.contactId })
          .run();
        tx.update(message).set({ status: "sending" }).where(eq(message.id, next.id)).run();
        return outgoing(tx);
      }
      tx.update(message)
        .set({ status: "failed", error: to.error, sortAt: message.at })
        .where(eq(message.id, next.id))
        .run();
    }
    return null;
  });
}

/**
 * Whom a reply goes to with receiving off, when the computer knows no contacts: it takes any
 * phone, so that the chat exists on the number linked now is checked here.
 */
function byPhone(
  { phone, linkedPhone }: Pick<typeof conversation.$inferSelect, "phone" | "linkedPhone">,
  businessPhone: string | null,
): { contactId: string } | { error: string } {
  if (phone === null) {
    return { error: "noPhone" };
  }
  return linkedPhone !== null && linkedPhone === businessPhone
    ? { contactId: `pn:${phone}` }
    : { error: "anotherNumber" };
}

interface SendResult {
  messageId: string;
  status: "sent" | "failed" | "unknown";
  error: string | null;
  at: number | null;
}

/** Records what became of the reply being sent. A result for any other changes nothing. */
export function recordResult(database: Database, result: SendResult) {
  database.transaction((tx) => {
    const attempt = tx
      .select({ messageId: sendAttempt.messageId, repeated: sendAttempt.repeated })
      .from(sendAttempt)
      .innerJoin(message, eq(message.id, sendAttempt.messageId))
      .where(eq(message.messageId, result.messageId))
      .get();
    if (!attempt) {
      return;
    }
    // Sent again under a link that has ended, its first try may have gone out.
    const mayHaveGone = attempt.repeated && result.error === "stale_link";
    settle(tx, attempt.messageId, mayHaveGone ? { ...result, status: "unknown" } : result);
  });
}

/** Ends the attempt, with its message at the time it went, unless a receipt already said more. */
function settle(
  writer: Writer,
  id: number,
  outcome: { status: MessageStatus; error?: string | null; at?: number | null },
) {
  writer.delete(sendAttempt).run();
  const row = writer.select().from(message).where(eq(message.id, id)).get();
  if (!row) {
    return;
  }
  const at = outcome.status === "sent" ? (outcome.at ?? row.at) : row.at;
  writer.update(message).set({ at, sortAt: at }).where(eq(message.id, id)).run();
  if (raiseStatus(writer, row, outcome.status) && outcome.status === "failed") {
    writer.update(message).set({ error: outcome.error }).where(eq(message.id, id)).run();
  }
}

/** How many replies have not gone out yet. */
export function waitingReplies(database: Database) {
  const { count } = database
    .select({ count: sql<number>`count(*)` })
    .from(message)
    .where(inArray(message.status, ["waiting", "sending"]))
    .get() ?? { count: 0 };
  return count;
}

const readBatch = 256;

interface ReadReceipts {
  contactId: string;
  messageIds: string[];
}

/** What WhatsApp is still to be told was read, by contact, in as many batches as it takes. */
export function pendingReads(database: Database, conversationId?: string): ReadReceipts[] {
  const rows = database
    .select({
      contactId: conversation.contactId,
      messageIds: sql<string>`json_group_array(${message.messageId})`,
    })
    .from(message)
    .innerJoin(conversation, eq(conversation.id, message.conversationId))
    .where(
      and(
        eq(message.receiptPending, true),
        conversationId === undefined ? undefined : eq(conversation.id, conversationId),
      ),
    )
    .groupBy(conversation.id)
    .all();
  return rows.flatMap(({ contactId, messageIds }) => {
    const ids = z.array(z.string()).parse(JSON.parse(messageIds));
    return Array.from({ length: Math.ceil(ids.length / readBatch) }, (_, batch) => ({
      contactId,
      messageIds: ids.slice(batch * readBatch, (batch + 1) * readBatch),
    }));
  });
}

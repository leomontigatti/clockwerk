import {
  and,
  asc,
  desc,
  eq,
  gt,
  inArray,
  isNotNull,
  isNull,
  ne,
  notExists,
  sql,
} from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import * as z from "zod";

import { isOpen, leadFields, leadStatuses, openStatuses } from "#/lib/leads.ts";
import type { LeadStatus, MoveCause, MoverName } from "#/lib/leads.ts";

import type { Database, Writer } from "#/organization/database.ts";
import type { Acting } from "#/organization/members.ts";
import {
  conversation,
  customer,
  lead,
  leadMove,
  member,
  message,
  organization,
  quote,
} from "#/organization/schema.ts";

// The purchase enquiries, and the one door their status changes through, whoever moves them.

type Lead = typeof lead.$inferSelect;

type Mover =
  | { by: "member"; memberId: string }
  /** `memberId` is whose act the move follows, when it is somebody's. */
  | { by: "code"; memberId: string | null }
  | { by: "assistant" };

/** Where each may move a lead. Only a member opens, closes or reopens one that is over. */
const destinations: Record<MoverName, readonly LeadStatus[]> = {
  member: leadStatuses,
  code: ["quoted", "noResponse"],
  assistant: ["new", "missingVin", "quoting", "unavailable"],
};

interface Move {
  leadId: string;
  to: LeadStatus;
  cause: MoveCause;
  quoteId?: string;
}

/**
 * The one door: moves a lead and logs it. `moveId` is null when it was there already. The
 * assistant leaves alone what a member moved, until the customer writes again.
 */
export function moveLead(writer: Writer, mover: Mover, { leadId, to, cause, quoteId }: Move) {
  const found = writer.select().from(lead).where(eq(lead.id, leadId)).get();
  if (!found) {
    return { ok: false, reason: "notFound" } as const;
  }
  if (found.status === to) {
    return { ok: true, moveId: null } as const;
  }
  const isTheirs = mover.by === "member" || isOpen(found.status);
  if (!isTheirs || !destinations[mover.by].includes(to)) {
    return { ok: false, reason: "notAllowed" } as const;
  }
  if (mover.by === "assistant" && isHeld(writer, found)) {
    return { ok: false, reason: "movedByMember" } as const;
  }
  return change(writer, mover, found, { to, cause, quoteId });
}

/** Changes the status with its line in the log, unless its conversation would have two open leads. */
function change(
  writer: Writer,
  mover: Mover,
  { id: leadId, status: from, conversationId }: Lead,
  move: Omit<Move, "leadId"> & { undoes?: number },
) {
  if (
    isOpen(move.to) &&
    !isOpen(from) &&
    conversationId !== null &&
    openLeadOf(writer, conversationId)
  ) {
    return { ok: false, reason: "anotherOpenLead" } as const;
  }
  writer.update(lead).set({ status: move.to }).where(eq(lead.id, leadId)).run();
  return { ok: true, moveId: logMove(writer, mover, { ...move, leadId, from }) } as const;
}

function logMove(
  writer: Writer,
  mover: Mover,
  move: Move & { from: LeadStatus | null; undoes?: number },
) {
  const memberId = mover.by === "assistant" ? null : mover.memberId;
  return writer
    .insert(leadMove)
    .values({ ...move, mover: mover.by, memberId, at: Date.now() })
    .returning({ id: leadMove.id })
    .get().id;
}

/** Whether a member moved it and its customer has not written since. */
function isHeld(writer: Writer, { id, conversationId }: Lead) {
  const last = writer
    .select({ at: leadMove.at })
    .from(leadMove)
    .where(
      and(eq(leadMove.leadId, id), eq(leadMove.mover, "member"), ne(leadMove.cause, "created")),
    )
    .orderBy(desc(leadMove.id))
    .limit(1)
    .get();
  return (
    last !== undefined && (conversationId === null || !hasWritten(writer, conversationId, last.at))
  );
}

const isCustomers = and(
  eq(message.fromMe, false),
  eq(message.history, false),
  isNotNull(message.kind),
);

function hasWritten(writer: Writer, conversationId: string, since: number) {
  return (
    writer
      .select({ id: message.id })
      .from(message)
      .where(and(eq(message.conversationId, conversationId), isCustomers, gt(message.at, since)))
      .limit(1)
      .get() !== undefined
  );
}

const memberMover = (acting: Acting): Mover => ({ by: "member", memberId: acting.userId });

function openLeadOf(writer: Writer, conversationId: string) {
  return writer
    .select()
    .from(lead)
    .where(and(eq(lead.conversationId, conversationId), inArray(lead.status, openStatuses)))
    .get();
}

// What a member does

const newLeadSchema = leadFields.extend({
  /** Where it was asked for, and by whom, when either is known. */
  conversationId: z.string().nullable().default(null),
  customerId: z.string().nullable().default(null),
  status: z.enum(leadStatuses).refine(isOpen).default("new"),
});

export type NewLeadInput = z.input<typeof newLeadSchema>;

export function createLead(database: Database, acting: Acting, input: NewLeadInput) {
  const parsed = newLeadSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, reason: "invalidInput" } as const;
  }
  const { conversationId, customerId, status } = parsed.data;
  return database.transaction((tx) => {
    const chat =
      conversationId === null
        ? undefined
        : tx.select().from(conversation).where(eq(conversation.id, conversationId)).get();
    const buyer =
      customerId === null
        ? undefined
        : tx.select().from(customer).where(eq(customer.id, customerId)).get();
    if ((conversationId !== null && !chat) || (customerId !== null && !buyer)) {
      return { ok: false, reason: "notFound" } as const;
    }
    if (customerId !== null && (chat?.customerId ?? customerId) !== customerId) {
      return { ok: false, reason: "anotherCustomer" } as const;
    }
    if (conversationId !== null && openLeadOf(tx, conversationId)) {
      return { ok: false, reason: "anotherOpenLead" } as const;
    }
    const { id: leadId } = tx
      .insert(lead)
      .values({ ...parsed.data, quotedAt: status === "quoted" ? Date.now() : null })
      .returning({ id: lead.id })
      .get();
    logMove(tx, memberMover(acting), { leadId, from: null, to: status, cause: "created" });
    return { ok: true, leadId } as const;
  });
}

const moveSchema = z.object({ leadId: z.string(), to: z.enum(leadStatuses) });

export type LeadMoveInput = z.input<typeof moveSchema>;

/** A member moves a lead anywhere. Said to be quoted, it waits for an answer from now. */
export function moveLeadByHand(database: Database, acting: Acting, input: LeadMoveInput) {
  const parsed = moveSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, reason: "invalidInput" } as const;
  }
  return database.transaction((tx) => {
    const moved = moveLead(tx, memberMover(acting), { ...parsed.data, cause: "hand" });
    if (moved.ok && moved.moveId !== null && parsed.data.to === "quoted") {
      awaitAnswer(tx, parsed.data.leadId, Date.now());
    }
    return moved;
  });
}

const undoSchema = z.object({
  leadId: z.string(),
  /** The move the member saw as the last: one made since is not what they mean to undo. */
  moveId: z.number().int(),
});

export type UndoMoveInput = z.input<typeof undoSchema>;

/** Takes a lead back to where it was before its last move, or before the last not undone yet. */
export function undoLeadMove(database: Database, acting: Acting, input: UndoMoveInput) {
  const parsed = undoSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, reason: "invalidInput" } as const;
  }
  const { leadId, moveId } = parsed.data;
  return database.transaction((tx) => {
    const found = tx.select().from(lead).where(eq(lead.id, leadId)).get();
    if (!found) {
      return { ok: false, reason: "notFound" } as const;
    }
    const last = undoableMove(tx, leadId);
    return last?.id === moveId
      ? undo(tx, acting, found, last)
      : ({ ok: false, reason: "notLast" } as const);
  });
}

type StandingMove = NonNullable<ReturnType<typeof undoableMove>>;

function undo(writer: Writer, acting: Acting, found: Lead, { id, from, cause }: StandingMove) {
  const undone = change(writer, memberMover(acting), found, {
    to: from,
    cause: "undo",
    undoes: id,
  });
  if (undone.ok && cause === "silence") {
    // Otherwise it would be silent again at once.
    awaitAnswer(writer, found.id, Date.now());
  }
  return undone;
}

/** The last move that still stands; null when only the creation does. */
function undoableMove(writer: Writer, leadId: string) {
  const undoing = alias(leadMove, "undoing");
  const last = writer
    .select()
    .from(leadMove)
    .where(
      and(
        eq(leadMove.leadId, leadId),
        isNull(leadMove.undoes),
        notExists(
          writer.select({ id: undoing.id }).from(undoing).where(eq(undoing.undoes, leadMove.id)),
        ),
      ),
    )
    .orderBy(desc(leadMove.id))
    .limit(1)
    .get();
  return last && last.from !== null ? { ...last, from: last.from } : null;
}

const awaitAnswer = (writer: Writer, leadId: string, quotedAt: number) =>
  writer.update(lead).set({ quotedAt }).where(eq(lead.id, leadId)).run();

// What its quotes do to it

/**
 * The open lead a quote is for: the one it names, unless that is another conversation's or
 * customer's, or its conversation's; null when there is none.
 */
export function leadForQuote(
  writer: Writer,
  of: { leadId: string | null; conversationId: string | null; customerId: string | null },
) {
  const named =
    of.leadId === null ? undefined : writer.select().from(lead).where(eq(lead.id, of.leadId)).get();
  const agree = (one: string | null, other: string | null) =>
    one === null || other === null || one === other;
  if (
    named &&
    isOpen(named.status) &&
    agree(named.conversationId, of.conversationId) &&
    agree(named.customerId, of.customerId)
  ) {
    return named.id;
  }
  return of.conversationId === null ? null : (openLeadOf(writer, of.conversationId)?.id ?? null);
}

/** A quote went out to a conversation: its lead is quoted, and is that conversation's when it had none. */
export function leadQuoted(
  writer: Writer,
  acting: Acting,
  sent: { leadId: string; quoteId: string; conversationId: string; sentAt: number },
) {
  const { leadId, quoteId, conversationId, sentAt } = sent;
  if (!openLeadOf(writer, conversationId)) {
    writer
      .update(lead)
      .set({ conversationId })
      .where(and(eq(lead.id, leadId), isNull(lead.conversationId)))
      .run();
  }
  awaitAnswer(writer, leadId, sentAt);
  const mover = { by: "code", memberId: acting.userId } as const;
  moveLead(writer, mover, { leadId, to: "quoted", cause: "quoteSent", quoteId });
}

/** A member said the customer accepted a quote: that wins its lead. */
export function leadWon(writer: Writer, acting: Acting, leadId: string, quoteId: string) {
  moveLead(writer, memberMover(acting), { leadId, to: "won", cause: "quoteAccepted", quoteId });
}

/** The acceptance was a mistake: its lead goes back, unless it was moved since or another took its place. */
export function leadNotWon(writer: Writer, acting: Acting, leadId: string, quoteId: string) {
  const found = writer.select().from(lead).where(eq(lead.id, leadId)).get();
  const last = undoableMove(writer, leadId);
  if (found && last?.cause === "quoteAccepted" && last.quoteId === quoteId) {
    undo(writer, acting, found, last);
  }
}

// Silence

/**
 * Since when a lead waits for an answer: from when its quote reached WhatsApp, which is later
 * than when it was sent if the office computer was off.
 */
const since = sql<number>`max(${lead.quotedAt}, coalesce(${message.at}, 0))`.mapWith(Number);

/** The leads with this status that wait for an answer to a quote that went out, or may have. */
function waitingLeads(writer: Writer, status: LeadStatus) {
  return writer
    .select({ leadId: lead.id, conversationId: lead.conversationId, since })
    .from(lead)
    .leftJoin(quote, and(eq(quote.leadId, lead.id), eq(quote.sentAt, lead.quotedAt)))
    .leftJoin(message, eq(message.id, quote.messageId))
    .where(
      and(
        eq(lead.status, status),
        isNotNull(lead.quotedAt),
        isNotNull(lead.conversationId),
        sql`coalesce(${message.status}, '') not in ('waiting', 'sending', 'failed')`,
      ),
    )
    .all();
}

/** The quoted leads nobody answered, with when each becomes `noResponse`. */
function silences(writer: Writer) {
  const days = writer.select({ days: organization.silenceDays }).from(organization).get()?.days;
  return days === undefined
    ? []
    : waitingLeads(writer, "quoted").flatMap((waiting) =>
        waiting.conversationId === null || hasWritten(writer, waiting.conversationId, waiting.since)
          ? []
          : { leadId: waiting.leadId, dueAt: waiting.since + days * dayMs },
      );
}

const dayMs = 24 * 60 * 60_000;

/** When the next lead becomes `noResponse`; null when none is waiting. */
export function nextSilenceAt(database: Database) {
  const due = silences(database).map(({ dueAt }) => dueAt);
  return due.length === 0 ? null : Math.min(...due);
}

/** Moves to `noResponse` each lead whose quote waited long enough. */
export function moveSilentLeads(database: Database) {
  database.transaction((tx) => {
    for (const { leadId, dueAt } of silences(tx)) {
      if (dueAt <= Date.now()) {
        const mover = { by: "code", memberId: null } as const;
        moveLead(tx, mover, { leadId, to: "noResponse", cause: "silence" });
      }
    }
  });
}

/** The customer wrote at `at`: a lead given up as silent is quoted again, unless it is old news. */
export function customerWrote(writer: Writer, conversationId: string, at: number) {
  const found = openLeadOf(writer, conversationId);
  if (found?.status !== "noResponse") {
    return;
  }
  const waiting = waitingLeads(writer, "noResponse").find(({ leadId }) => leadId === found.id);
  if (at > (waiting?.since ?? 0)) {
    const mover = { by: "code", memberId: null } as const;
    moveLead(writer, mover, { leadId: found.id, to: "quoted", cause: "reply" });
  }
}

/**
 * Two conversations turned out to be one: the leads of `old` are `targetId`'s. When both have
 * an open one, the old one's stays open with no conversation, since nothing closes a lead by itself.
 */
export function mergeLeads(
  writer: Writer,
  targetId: string,
  old: typeof conversation.$inferSelect,
) {
  const target = writer
    .select({ customerId: conversation.customerId })
    .from(conversation)
    .where(eq(conversation.id, targetId))
    .get();
  if (old.customerId !== null && (target?.customerId ?? old.customerId) !== old.customerId) {
    // The other conversation is somebody else's: these leads stay with whom they were of.
    keepCustomer(writer, old.id, old.customerId);
  }
  const extra = openLeadOf(writer, targetId) && openLeadOf(writer, old.id);
  if (extra) {
    const customerId = extra.customerId ?? old.customerId ?? target?.customerId ?? null;
    writer
      .update(lead)
      .set({ conversationId: null, customerId })
      .where(eq(lead.id, extra.id))
      .run();
  }
  writer
    .update(lead)
    .set({ conversationId: targetId })
    .where(eq(lead.conversationId, old.id))
    .run();
}

const keepCustomer = (writer: Writer, conversationId: string, customerId: string) =>
  writer
    .update(lead)
    .set({ customerId })
    .where(and(eq(lead.conversationId, conversationId), isNull(lead.customerId)))
    .run();

// What staff read

const listSchema = z.object({
  status: z
    .array(z.enum(leadStatuses))
    .min(1)
    .default([...leadStatuses]),
  conversationId: z.string().optional(),
  customerId: z.string().optional(),
});

export type LeadListInput = z.input<typeof listSchema>;

/** The leads asked for, the last one moved first. */
export function listLeads(database: Database, input: LeadListInput) {
  const parsed = listSchema.safeParse(input);
  return parsed.success
    ? ({ ok: true, leads: leadRows(database, parsed.data) } as const)
    : ({ ok: false, reason: "invalidInput" } as const);
}

/** A lead with every move, the last first, and which of them can be undone now, if any. */
export function readLead(database: Database, leadId: string) {
  const [found] = leadRows(database, { leadId });
  if (!found) {
    return { ok: false, reason: "notFound" } as const;
  }
  const moves = database
    .select({
      id: leadMove.id,
      from: leadMove.from,
      to: leadMove.to,
      at: leadMove.at,
      mover: leadMove.mover,
      member: member.name,
      cause: leadMove.cause,
      quoteNumber: quote.number,
      undoes: leadMove.undoes,
    })
    .from(leadMove)
    .leftJoin(member, eq(member.userId, leadMove.memberId))
    .leftJoin(quote, eq(quote.id, leadMove.quoteId))
    .where(eq(leadMove.leadId, leadId))
    .orderBy(desc(leadMove.id))
    .all();
  return {
    ok: true,
    lead: found,
    moves,
    undoable: undoableMove(database, leadId)?.id ?? null,
  } as const;
}

function leadRows(
  database: Database,
  asked: { leadId?: string; status?: LeadStatus[]; conversationId?: string; customerId?: string },
) {
  const { leadId, status, conversationId, customerId } = asked;
  const movedAt = sql<number>`(${database
    .select({ at: sql`max(${leadMove.at})` })
    .from(leadMove)
    .where(eq(leadMove.leadId, lead.id))})`;
  return database
    .select({
      id: lead.id,
      wanted: lead.wanted,
      status: lead.status,
      createdAt: lead.createdAt,
      /** Since when it is where it is. */
      movedAt,
      customer: { id: customer.id, name: customer.name },
      conversation: { id: conversation.id, name: conversation.name, phone: conversation.phone },
    })
    .from(lead)
    .leftJoin(conversation, eq(conversation.id, lead.conversationId))
    .leftJoin(
      customer,
      sql`${customer.id} = coalesce(${lead.customerId}, ${conversation.customerId})`,
    )
    .where(
      and(
        leadId === undefined ? undefined : eq(lead.id, leadId),
        status === undefined ? undefined : inArray(lead.status, status),
        conversationId === undefined ? undefined : eq(lead.conversationId, conversationId),
        customerId === undefined ? undefined : eq(customer.id, customerId),
      ),
    )
    .orderBy(desc(movedAt), asc(lead.id))
    .all();
}

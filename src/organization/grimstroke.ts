import { createHash, randomBytes, randomInt } from "node:crypto";
import { gt, sql } from "drizzle-orm";
import * as z from "zod";

import { errorClass, log } from "#/lib/log.ts";

import { banRisk } from "#/organization/ban-risk.ts";
import { settleReads } from "#/organization/conversations.ts";
import type { Database, Writer } from "#/organization/database.ts";
import { readFrame, readItem, sendFrame } from "#/organization/grimstroke-frames.ts";
import { takeIn } from "#/organization/intake.ts";
import {
  linkStatus,
  nextReply,
  pendingReads,
  recordResult,
  repeatReply,
  updateLink,
  waitingReplies,
} from "#/organization/outbox.ts";
import type { LinkStatus, OutgoingReply } from "#/organization/outbox.ts";
import type { Acting } from "#/organization/members.ts";
import {
  grimstrokePairing,
  lastHandover,
  pairingCode,
  setAsideItem,
} from "#/organization/schema.ts";

// grimstroke's connection to the organization: the business's WhatsApp, through a
// program on the office computer (docs/adr/0002). clockwerk's side of
// https://github.com/leomontigatti/grimstroke/blob/main/docs/contract.md, version 1:
// grimstroke opens every connection, and clockwerk only answers.

const codeLifeMs = 10 * 60_000;
const maxWrongGuesses = 10;
/** Letters and digits nobody mistakes for one another when typing them from a screen. */
const codeAlphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const codeLength = 8;

/** Creates the code an admin types into grimstroke, in place of any earlier one. */
export function createPairingCode(database: Database) {
  const code = Array.from(
    { length: codeLength },
    () => codeAlphabet[randomInt(codeAlphabet.length)],
  ).join("");
  const expiresAt = Date.now() + codeLifeMs;
  database.transaction((tx) => {
    tx.delete(pairingCode).run();
    tx.insert(pairingCode).values({ code, expiresAt }).run();
  });
  return { ok: true as const, code, expiresAt };
}

function hashOf(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

/**
 * Trades the code for a new token, whose hash is all that is kept: the code is
 * spent, and an earlier computer's token stops working. A wrong guess counts
 * against the code, which dies after `maxWrongGuesses`.
 */
export function pairGrimstroke(
  database: Database,
  typed: string,
): { ok: true; token: string } | { ok: false; reason: "invalidCode" } {
  const code = typed.replaceAll(/[\s-]/g, "").toUpperCase();
  const token = randomBytes(32).toString("base64url");
  return database.transaction((tx) => {
    const current = tx
      .select()
      .from(pairingCode)
      .where(gt(pairingCode.expiresAt, Date.now()))
      .get();
    if (!current || current.wrongGuesses >= maxWrongGuesses) {
      return { ok: false, reason: "invalidCode" } as const;
    }
    if (current.code !== code) {
      tx.update(pairingCode)
        .set({ wrongGuesses: sql`${pairingCode.wrongGuesses} + 1` })
        .run();
      return { ok: false, reason: "invalidCode" } as const;
    }
    tx.delete(pairingCode).run();
    tx.delete(grimstrokePairing).run();
    tx.insert(grimstrokePairing)
      .values({ tokenHash: hashOf(token) })
      .run();
    return { ok: true, token } as const;
  });
}

/** The token of a request of grimstroke's; empty when it carries none. */
export function bearerToken(request: Request) {
  const [scheme, token] = request.headers.get("authorization")?.split(" ") ?? [];
  return scheme === "Bearer" && token ? token : "";
}

/** Whether `token` is the paired computer's. */
export function isPairedToken(database: Database, token: string) {
  const pairing = database.select().from(grimstrokePairing).get();
  return token !== "" && pairing?.tokenHash === hashOf(token);
}

const protocol = "grimstroke.v1";
const socketTag = "grimstroke";
/** Closes a connection whose token another pairing revoked; any other close, grimstroke reopens. */
const revokedCode = 4003;
const replacedCode = 1000;
/** grimstroke pings every 30 seconds: a connection silent for this long is lost, though still open here. */
const silenceMs = 90_000;

/** The connection failed here: grimstroke opens another, and hands over again what was not acknowledged. */
const failedCode = 1011;

const attachmentSchema = z.object({
  connectedAt: z.number(),
  /** The link of the last status; absent until the first, before which nothing is sent. */
  linkId: z.string().nullable().optional(),
  /** The QR of the last status: kept only here, so it goes with the next one or the connection. */
  qr: z.string().nullable().optional(),
});

/**
 * Stores a handover's items in one transaction; one that cannot be read or stored is set
 * aside, and holds up no other. What comes again after a lost connection is skipped: an old
 * id can have passed to another contact since, and would be taken for theirs.
 */
function takeInHandover(database: Database, items: unknown[]) {
  database.transaction((tx) => {
    const last = tx.select().from(lastHandover).get();
    const read = items.map((raw) => ({ raw, json: JSON.stringify(raw) }));
    const hashes = read.map(({ json }) => hashOf(json));
    const expected = last ? last.hashes.slice(last.hashes.length - last.awaited) : [];
    const overlap = Math.min(hashes.length, expected.length);
    // A new `chat` can equal an old one, so one equal item does not make a repeat: all must be.
    const repeats = hashes.slice(0, overlap).every((hash, index) => hash === expected[index]);
    const awaited = repeats ? expected.slice(overlap) : [];
    for (const { raw, json } of repeats ? read.slice(overlap) : read) {
      const item = readItem(raw);
      if (item !== "unknown" && !tryTakeIn(tx, item)) {
        tx.insert(setAsideItem).values({ item: json }).run();
      }
    }
    const row = { id: 1, hashes: [...hashes, ...awaited], awaited: awaited.length };
    tx.insert(lastHandover)
      .values(row)
      .onConflictDoUpdate({ target: lastHandover.id, set: row })
      .run();
  });
}

/** Stores one item, all of it or nothing; says whether it could. */
function tryTakeIn(writer: Writer, item: Exclude<ReturnType<typeof readItem>, "unknown">) {
  if (item === "malformed") {
    log.error("grimstroke", "set aside an item that could not be read");
    return false;
  }
  try {
    writer.transaction((tx) => takeIn(tx, item));
    return true;
  } catch (error) {
    log.error("grimstroke", "set aside an item that could not be stored", {
      item: item.type,
      error: errorClass(error),
    });
    return false;
  }
}

/** What the office computer says of the business's WhatsApp. */
interface WhatsappState {
  state: string;
  reason: string | null;
  historyProgress: number | null;
}

interface GrimstrokeState {
  connection: "unpaired" | "disconnected" | "connected";
  pairedAt: number | null;
  whatsapp: WhatsappState | null;
  waitingReplies: number;
}

/** The WebSocket grimstroke holds with the object. It hibernates between messages. */
export class GrimstrokeConnection {
  readonly #ctx: DurableObjectState;
  readonly #database: Database;

  constructor(ctx: DurableObjectState, database: Database) {
    this.#ctx = ctx;
    this.#database = database;
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
  }

  /** Accepts grimstroke's WebSocket, in place of the one it had. */
  accept(request: Request): Response {
    if (request.headers.get("upgrade") !== "websocket") {
      return new Response(null, { status: 426 });
    }
    if (!isPairedToken(this.#database, bearerToken(request))) {
      return new Response(null, { status: 401 });
    }
    const offered = request.headers.get("sec-websocket-protocol")?.split(",") ?? [];
    if (!offered.some((name) => name.trim() === protocol)) {
      return new Response(null, { status: 400 });
    }
    this.#close(replacedCode, "replaced by a new connection");
    const { 0: client, 1: server } = new WebSocketPair();
    this.#ctx.acceptWebSocket(server, [socketTag]);
    server.serializeAttachment({ connectedAt: Date.now() });
    this.#database
      .update(lastHandover)
      .set({ awaited: sql`json_array_length(${lastHandover.hashes})` })
      .run();
    return new Response(null, {
      status: 101,
      webSocket: client,
      headers: { "sec-websocket-protocol": protocol },
    });
  }

  /** Whether `socket` is grimstroke's, and not a browser's (`LiveChannel`). */
  owns(socket: WebSocket) {
    return this.#ctx.getTags(socket).includes(socketTag);
  }

  /** Ends the connection of a computer whose token no longer works. */
  revoke() {
    this.#close(revokedCode, "token revoked");
  }

  /**
   * Takes a frame of grimstroke's. When one cannot be stored the connection ends, with
   * nothing acknowledged: a thrown error would reach the logs with what it was storing.
   */
  receive(socket: WebSocket, data: string | ArrayBuffer) {
    const frame = typeof data === "string" ? readFrame(data) : null;
    if (!frame || socket.readyState !== WebSocket.OPEN) {
      return;
    }
    try {
      switch (frame.type) {
        case "status":
          return this.#onStatus(socket, frame.status, frame.qr);
        case "handover":
          takeInHandover(this.#database, frame.items);
          return socket.send(JSON.stringify({ type: "handover_ack", seq: frame.seq }));
        case "send_result":
          recordResult(this.#database, frame.result);
          return this.sendNext();
        case "read_done":
          return settleReads(this.#database, frame.chat_id, frame.message_ids);
      }
    } catch (error) {
      log.error("grimstroke", "a frame could not be taken in", {
        frame: frame.type,
        error: errorClass(error),
      });
      socket.close(failedCode, "could not be stored");
    }
  }

  #onStatus(socket: WebSocket, status: LinkStatus, qr: string | null) {
    updateLink(this.#database, status);
    const attachment = attachmentSchema.parse(socket.deserializeAttachment());
    socket.serializeAttachment({ ...attachment, linkId: status.linkId, qr });
    if (attachment.linkId === undefined) {
      const unanswered = repeatReply(this.#database);
      if (unanswered) {
        this.#sendReply(socket, unanswered);
      }
    }
    if (attachment.linkId !== status.linkId) {
      this.sendReads();
    }
    this.sendNext();
  }

  /** Hands over the next reply, when there is one and it can go now. */
  sendNext() {
    const socket = this.#ready();
    const reply = socket && nextReply(this.#database);
    if (reply) {
      this.#sendReply(socket, reply);
    }
  }

  /** Tells WhatsApp what was read, in one conversation or in all. */
  sendReads(conversationId?: string) {
    const socket = this.#ready();
    const link = linkStatus(this.#database);
    if (!socket || !link?.linkId || link.receive !== true) {
      return;
    }
    for (const { contactId, messageIds } of pendingReads(this.#database, conversationId)) {
      const read = { chat_id: contactId, message_ids: messageIds };
      socket.send(JSON.stringify({ type: "read", link_id: link.linkId, ...read }));
    }
  }

  /**
   * Asks for a link, which grimstroke answers with a QR in its status. Only one source reads
   * the number (ADR-0002), and it is this one, so it always receives.
   */
  link(): { ok: true } | { ok: false; reason: "riskNotAccepted" | "notConnected" | "notUnlinked" } {
    if (!banRisk(this.#database)) {
      return { ok: false, reason: "riskNotAccepted" };
    }
    const told = this.#told();
    if (!told) {
      return { ok: false, reason: "notConnected" };
    }
    if (told.link.state !== "unlinked") {
      return { ok: false, reason: "notUnlinked" };
    }
    told.socket.send(JSON.stringify({ type: "link", receive: true }));
    return { ok: true };
  }

  /** Asks to unlink the number. It is done once the status says `unlinked`. */
  unlink(): { ok: true } | { ok: false; reason: "notConnected" | "notLinked" } {
    const told = this.#told();
    if (!told) {
      return { ok: false, reason: "notConnected" };
    }
    if (told.link.state !== "connected" && told.link.state !== "connecting") {
      return { ok: false, reason: "notLinked" };
    }
    told.socket.send(JSON.stringify({ type: "unlink" }));
    return { ok: true };
  }

  #sendReply(socket: WebSocket, reply: OutgoingReply) {
    socket.send(JSON.stringify(sendFrame(reply)));
  }

  /** The connection, once it has told its status. */
  #ready() {
    return this.#sockets().find(
      (socket) => attachmentSchema.parse(socket.deserializeAttachment()).linkId !== undefined,
    );
  }

  /**
   * What members see: whether a computer is paired and since when, whether it is connected
   * now, what it says of WhatsApp while it is, and how many replies have not gone out.
   */
  state(): GrimstrokeState {
    const { connection, pairedAt } = this.#connection();
    const link = this.#told()?.link;
    return {
      connection,
      pairedAt,
      whatsapp: link
        ? { state: link.state, reason: link.reason, historyProgress: link.historyProgress }
        : null,
      waitingReplies: waitingReplies(this.#database),
    };
  }

  /**
   * The business's number as its page shows it: what the computer says of it while it is
   * connected, and the QR to link it, for an admin alone and once the ban risk is accepted.
   */
  numberFor({ role }: Acting) {
    const told = this.#told();
    const riskAccepted = banRisk(this.#database);
    const qr = told && attachmentSchema.parse(told.socket.deserializeAttachment()).qr;
    return {
      ok: true as const,
      riskAccepted,
      waitingReplies: waitingReplies(this.#database),
      number: told
        ? {
            state: told.link.state,
            reason: told.link.reason,
            phone: told.link.phone,
            historyProgress: told.link.historyProgress,
            qr: role === "admin" && riskAccepted ? (qr ?? null) : null,
          }
        : null,
    };
  }

  /** The connection and what it last said of WhatsApp; null unless it is alive and has said it. */
  #told() {
    const socket = this.#connection().connection === "connected" ? this.#ready() : undefined;
    const link = socket && linkStatus(this.#database);
    return socket && link ? { socket, link } : null;
  }

  #connection() {
    const pairing = this.#pairing();
    if (!pairing) {
      return { connection: "unpaired" as const, pairedAt: null };
    }
    const alive = this.#sockets().some((socket) => Date.now() - this.#heardAt(socket) < silenceMs);
    return {
      connection: alive ? ("connected" as const) : ("disconnected" as const),
      pairedAt: pairing.createdAt,
    };
  }

  #pairing() {
    return this.#database.select().from(grimstrokePairing).get();
  }

  #sockets() {
    return this.#ctx
      .getWebSockets(socketTag)
      .filter((socket) => socket.readyState === WebSocket.OPEN);
  }

  /** When grimstroke last pinged, or connected. */
  #heardAt(socket: WebSocket) {
    const { connectedAt } = attachmentSchema.parse(socket.deserializeAttachment());
    return this.#ctx.getWebSocketAutoResponseTimestamp(socket)?.getTime() ?? connectedAt;
  }

  #close(code: number, reason: string) {
    for (const socket of this.#sockets()) {
      socket.close(code, reason);
    }
  }
}

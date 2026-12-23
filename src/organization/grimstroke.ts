import { createHash, randomBytes, randomInt } from "node:crypto";
import { gt, sql } from "drizzle-orm";
import * as z from "zod";

import type { Database } from "#/organization/database.ts";
import { grimstrokePairing, pairingCode } from "#/organization/schema.ts";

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

const protocol = "grimstroke.v1";
const socketTag = "grimstroke";
/** Closes a connection whose token another pairing revoked; any other close, grimstroke reopens. */
const revokedCode = 4003;
const replacedCode = 1000;
/** grimstroke pings every 30 seconds: a connection silent for this long is lost, though still open here. */
const silenceMs = 90_000;

const attachmentSchema = z.object({ connectedAt: z.number() });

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
    const [scheme, token] = request.headers.get("authorization")?.split(" ") ?? [];
    if (scheme !== "Bearer" || !token || this.#pairing()?.tokenHash !== hashOf(token)) {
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
    return new Response(null, {
      status: 101,
      webSocket: client,
      headers: { "sec-websocket-protocol": protocol },
    });
  }

  /** Ends the connection of a computer whose token no longer works. */
  revoke() {
    this.#close(revokedCode, "token revoked");
  }

  /** What members see: whether a computer is paired and since when, and whether it is connected now. */
  state() {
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

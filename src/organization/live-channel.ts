import type { Database } from "#/organization/database.ts";
import { authorize } from "#/organization/members.ts";

/**
 * The header that carries the member's user id from the Worker, which verified the
 * session, to the object. The Worker sets it itself (`src/server/live-socket.ts`).
 */
export const liveCallerHeader = "x-clockwerk-live-user";

const socketTag = "member";

/**
 * The WebSockets members' browsers hold (docs/adr/0003-live-updates-by-signal.md). A
 * signal says that something changed and never what: each browser reads its own view
 * again through the server functions, which authorize as they always do.
 */
export class LiveChannel {
  readonly #ctx: DurableObjectState;
  readonly #database: Database;

  constructor(ctx: DurableObjectState, database: Database) {
    this.#ctx = ctx;
    this.#database = database;
  }

  /** Accepts the browser of an active member. */
  accept(request: Request): Response {
    if (request.headers.get("upgrade") !== "websocket") {
      return new Response(null, { status: 426 });
    }
    const userId = request.headers.get(liveCallerHeader);
    if (!userId || !authorize(this.#database, { userId }, "any").ok) {
      return new Response(null, { status: 401 });
    }
    const { 0: client, 1: server } = new WebSocketPair();
    this.#ctx.acceptWebSocket(server, [socketTag]);
    return new Response(null, { status: 101, webSocket: client });
  }

  /** Tells every browser that something it may show changed. */
  signal() {
    for (const socket of this.#ctx.getWebSockets(socketTag)) {
      if (socket.readyState === WebSocket.OPEN) {
        socket.send("changed");
      }
    }
  }
}

import { DurableObject } from "cloudflare:workers";

import { migrateDatabase, openDatabase } from "#/organization/database.ts";
import type { Database } from "#/organization/database.ts";
import {
  GrimstrokeConnection,
  createPairingCode,
  pairGrimstroke,
} from "#/organization/grimstroke.ts";
import {
  authorize,
  insertMember,
  listActiveMembers,
  setUpOrganization,
  viewerOf,
} from "#/organization/members.ts";
import type {
  Acting,
  Caller,
  MemberInput,
  OrganizationSetup,
  Refusal,
  Requirement,
} from "#/organization/members.ts";

/**
 * One organization's data, in its own SQLite-backed Durable Object (ADR-0001):
 * the tenant boundary. The Worker reaches it only through the organization id
 * of a verified session (`src/server/caller.ts`).
 *
 * One RPC method per operation the app performs. Each takes the caller and the
 * input, authorizes the caller against the member table, and returns a result:
 * a refusal is `{ ok: false, reason }`, never a throw. The logic lives in one
 * module per area beside this file, whose checks and writes are synchronous, so
 * a check holds until its write.
 */
export class Organization extends DurableObject {
  readonly #database: Database;
  readonly #grimstroke: GrimstrokeConnection;

  constructor(ctx: DurableObjectState, env: Cloudflare.Env) {
    super(ctx, env);
    this.#database = openDatabase(ctx.storage);
    this.#grimstroke = new GrimstrokeConnection(ctx, this.#database);
    void ctx.blockConcurrencyWhile(() => migrateDatabase(this.#database));
  }

  /** Authorizes `caller` for `requirement`, then runs `work` as them. */
  protected as<T>(
    caller: Caller,
    requirement: Requirement,
    work: (acting: Acting) => T,
  ): T | { ok: false; reason: Refusal } {
    const authorized = authorize(this.#database, caller, requirement);
    return authorized.ok ? work(authorized.acting) : authorized;
  }

  // Setup and sign-in: called by the Worker before any member is signed in,
  // never with input from the browser.

  setUp(input: OrganizationSetup) {
    return setUpOrganization(this.#database, input);
  }

  activeMembers() {
    return listActiveMembers(this.#database);
  }

  // grimstroke, which proves itself with a one-time code or its token, not a session
  // (`src/server/grimstroke-route.ts`).

  /** Trades the code for a token, and drops the connection of the computer paired before. */
  pairGrimstroke(code: string) {
    const paired = pairGrimstroke(this.#database, code);
    if (paired.ok) {
      this.#grimstroke.revoke();
    }
    return paired;
  }

  /** grimstroke's WebSocket: the one request forwarded to the object. */
  override fetch(request: Request) {
    return this.#grimstroke.accept(request);
  }

  /** Nothing reads a frame yet. A handover goes unacknowledged, so grimstroke keeps its messages. */
  override webSocketMessage() {}

  // The WhatsApp link

  createPairingCode(caller: Caller) {
    return this.as(caller, "admin", () => createPairingCode(this.#database));
  }

  grimstroke(caller: Caller) {
    return this.as(caller, "any", () => ({
      ok: true as const,
      connection: this.#grimstroke.state(),
    }));
  }

  // Members

  viewer(caller: Caller) {
    return this.as(caller, "any", (acting) => ({
      ok: true as const,
      viewer: viewerOf(this.#database, acting),
    }));
  }

  addMember(caller: Caller, input: MemberInput) {
    return this.as(caller, "admin", () =>
      this.#database.transaction((tx) => insertMember(tx, input)),
    );
  }
}

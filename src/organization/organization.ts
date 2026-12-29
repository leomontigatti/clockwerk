import { DurableObject } from "cloudflare:workers";

import {
  listConversations,
  markRead,
  readConversation,
  setVisibility,
} from "#/organization/conversations.ts";
import type {
  ConversationInput,
  ConversationListInput,
  MarkReadInput,
  VisibilityInput,
} from "#/organization/conversations.ts";
import {
  createCustomer,
  linkConversation,
  listCustomers,
  readCustomer,
  similarCustomers,
  updateCustomer,
} from "#/organization/customers.ts";
import type {
  CustomerInput,
  LinkConversationInput,
  ListInput,
  NewCustomerInput,
  SimilarCustomersInput,
} from "#/organization/customers.ts";
import { livePath } from "#/lib/live-updates.ts";
import { migrateDatabase, openDatabase } from "#/organization/database.ts";
import type { Database } from "#/organization/database.ts";
import {
  GrimstrokeConnection,
  createPairingCode,
  isPairedToken,
  pairGrimstroke,
} from "#/organization/grimstroke.ts";
import {
  createLead,
  listLeads,
  moveLeadByHand,
  moveSilentLeads,
  nextSilenceAt,
  readLead,
  undoLeadMove,
} from "#/organization/leads.ts";
import type {
  LeadListInput,
  LeadMoveInput,
  NewLeadInput,
  UndoMoveInput,
} from "#/organization/leads.ts";
import { LiveChannel } from "#/organization/live-channel.ts";
import { addMedia, expectedMedia, markStored, messageMedia } from "#/organization/media.ts";
import type { MediaInput } from "#/organization/media.ts";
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
import { queueReply } from "#/organization/outbox.ts";
import type { ReplyInput } from "#/organization/outbox.ts";
import {
  answerQuote,
  createQuote,
  deleteQuote,
  duplicateQuote,
  listQuotes,
  readQuote,
  sendQuote,
  updateQuote,
} from "#/organization/quotes.ts";
import type {
  NewQuoteInput,
  QuoteAnswerInput,
  QuoteInput,
  QuoteListInput,
  SendQuoteInput,
} from "#/organization/quotes.ts";
import {
  createVehicle,
  listVehicles,
  readVehicle,
  updateVehicle,
} from "#/organization/vehicles.ts";
import type { NewVehicleInput, VehicleInput } from "#/organization/vehicles.ts";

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
  readonly #live: LiveChannel;

  constructor(ctx: DurableObjectState, env: Cloudflare.Env) {
    super(ctx, env);
    this.#database = openDatabase(ctx.storage);
    this.#grimstroke = new GrimstrokeConnection(ctx, this.#database);
    this.#live = new LiveChannel(ctx, this.#database);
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

  /** Wakes the object when the next lead turns silent (`alarm`). */
  #awaitSilence() {
    const at = nextSilenceAt(this.#database);
    if (at !== null) {
      void this.ctx.storage.setAlarm(at);
    }
  }

  /** Tells every open browser of a change, unless it was refused, and gives its result back. */
  #told<T extends { ok: boolean }>(result: T): T {
    if (result.ok) {
      this.#awaitSilence();
      this.#live.signal();
    }
    return result;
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

  /** A file grimstroke brings: whether its token is good, and a message carries that file. */
  expectedMedia(token: string, mediaId: string) {
    return isPairedToken(this.#database, token)
      ? expectedMedia(this.#database, mediaId)
      : ({ ok: false, reason: "unauthenticated" } as const);
  }

  /** The Worker has stored a file grimstroke brought. */
  mediaStored(mediaId: string) {
    markStored(this.#database, mediaId);
    this.#live.signal();
  }

  /** The two WebSockets the Worker forwards: a member's browser's, and grimstroke's. */
  override fetch(request: Request) {
    return new URL(request.url).pathname === livePath
      ? this.#live.accept(request)
      : this.#grimstroke.accept(request);
  }

  /** Only grimstroke is heard: a browser has nothing to say on its socket. */
  override webSocketMessage(socket: WebSocket, data: string | ArrayBuffer) {
    if (this.#grimstroke.owns(socket)) {
      this.#grimstroke.receive(socket, data);
      this.#awaitSilence();
      this.#live.signal();
    }
  }

  /** Set for when a lead turns silent. One that comes for nothing, since it was answered, is harmless. */
  override alarm() {
    moveSilentLeads(this.#database);
    this.#awaitSilence();
    this.#live.signal();
  }

  // The WhatsApp link

  createPairingCode(caller: Caller) {
    return this.as(caller, "admin", () => createPairingCode(this.#database));
  }

  grimstroke(caller: Caller) {
    return this.as(caller, "any", () => ({
      ok: true as const,
      ...this.#grimstroke.state(),
    }));
  }

  // The inbox

  conversations(caller: Caller, input: ConversationListInput) {
    return this.as(caller, "any", () => listConversations(this.#database, input));
  }

  conversation(caller: Caller, input: ConversationInput) {
    return this.as(caller, "any", () => readConversation(this.#database, input));
  }

  setVisibility(caller: Caller, input: VisibilityInput) {
    return this.as(caller, "any", () => {
      const set = setVisibility(this.#database, input);
      this.#live.signal();
      return set;
    });
  }

  /** Queues a reply, which goes out at once when it can. */
  reply(caller: Caller, input: ReplyInput) {
    return this.as(caller, "any", (acting) => {
      const queued = queueReply(this.#database, acting, input);
      this.#grimstroke.sendNext();
      this.#live.signal();
      return queued;
    });
  }

  /** Records a file the Worker stored, for a reply to carry. */
  addMedia(caller: Caller, file: MediaInput) {
    return this.as(caller, "any", () => addMedia(this.#database, file));
  }

  /** The file a message shows, by the message's id. */
  messageMedia(caller: Caller, messageId: number) {
    return this.as(caller, "any", () => messageMedia(this.#database, messageId));
  }

  markRead(caller: Caller, input: MarkReadInput) {
    return this.as(caller, "any", () => {
      const marked = markRead(this.#database, input);
      if (marked.ok) {
        this.#grimstroke.sendReads(input.conversationId);
        this.#live.signal();
      }
      return marked;
    });
  }

  // Customers and vehicles

  customers(caller: Caller, input: ListInput) {
    return this.as(caller, "any", () => listCustomers(this.#database, input));
  }

  customer(caller: Caller, customerId: string) {
    return this.as(caller, "any", () => readCustomer(this.#database, customerId));
  }

  /** Who already has this phone or tax id: to warn of, never to refuse. */
  similarCustomers(caller: Caller, input: SimilarCustomersInput) {
    return this.as(caller, "any", () => similarCustomers(this.#database, input));
  }

  createCustomer(caller: Caller, input: NewCustomerInput) {
    return this.as(caller, "any", () => this.#told(createCustomer(this.#database, input)));
  }

  updateCustomer(caller: Caller, input: CustomerInput) {
    return this.as(caller, "any", () => this.#told(updateCustomer(this.#database, input)));
  }

  vehicles(caller: Caller, input: ListInput) {
    return this.as(caller, "any", () => listVehicles(this.#database, input));
  }

  vehicle(caller: Caller, vehicleId: string) {
    return this.as(caller, "any", () => readVehicle(this.#database, vehicleId));
  }

  createVehicle(caller: Caller, input: NewVehicleInput) {
    return this.as(caller, "any", () => this.#told(createVehicle(this.#database, input)));
  }

  updateVehicle(caller: Caller, input: VehicleInput) {
    return this.as(caller, "any", () => this.#told(updateVehicle(this.#database, input)));
  }

  linkConversation(caller: Caller, input: LinkConversationInput) {
    return this.as(caller, "any", () => this.#told(linkConversation(this.#database, input)));
  }

  // Quotes

  quotes(caller: Caller, input: QuoteListInput) {
    return this.as(caller, "any", () => listQuotes(this.#database, input));
  }

  quote(caller: Caller, quoteId: string) {
    return this.as(caller, "any", () => readQuote(this.#database, quoteId));
  }

  createQuote(caller: Caller, input: NewQuoteInput) {
    return this.as(caller, "any", (acting) =>
      this.#told(createQuote(this.#database, acting, input)),
    );
  }

  updateQuote(caller: Caller, input: QuoteInput) {
    return this.as(caller, "any", () => this.#told(updateQuote(this.#database, input)));
  }

  deleteQuote(caller: Caller, quoteId: string) {
    return this.as(caller, "any", () => this.#told(deleteQuote(this.#database, quoteId)));
  }

  duplicateQuote(caller: Caller, quoteId: string) {
    return this.as(caller, "any", (acting) =>
      this.#told(duplicateQuote(this.#database, acting, quoteId)),
    );
  }

  /** Queues a quote as a message, which goes out at once when it can. */
  sendQuote(caller: Caller, input: SendQuoteInput) {
    return this.as(caller, "any", (acting) => {
      const sent = sendQuote(this.#database, acting, input);
      this.#grimstroke.sendNext();
      return this.#told(sent);
    });
  }

  answerQuote(caller: Caller, input: QuoteAnswerInput) {
    return this.as(caller, "any", (acting) =>
      this.#told(answerQuote(this.#database, acting, input)),
    );
  }

  // Leads

  leads(caller: Caller, input: LeadListInput) {
    return this.as(caller, "any", () => listLeads(this.#database, input));
  }

  lead(caller: Caller, leadId: string) {
    return this.as(caller, "any", () => readLead(this.#database, leadId));
  }

  createLead(caller: Caller, input: NewLeadInput) {
    return this.as(caller, "any", (acting) =>
      this.#told(createLead(this.#database, acting, input)),
    );
  }

  moveLead(caller: Caller, input: LeadMoveInput) {
    return this.as(caller, "any", (acting) =>
      this.#told(moveLeadByHand(this.#database, acting, input)),
    );
  }

  undoLeadMove(caller: Caller, input: UndoMoveInput) {
    return this.as(caller, "any", (acting) =>
      this.#told(undoLeadMove(this.#database, acting, input)),
    );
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

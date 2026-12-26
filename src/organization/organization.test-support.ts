import { env, runInDurableObject } from "cloudflare:test";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/durable-sqlite";
import { expect, vi } from "vite-plus/test";

import { connect, pair } from "#/dev/fake-grimstroke.ts";
import type { FakeStatus, Network } from "#/dev/fake-grimstroke.ts";
import type { Organization } from "#/organization/organization.ts";
import { member } from "#/organization/schema.ts";
import type { WorkerEnv } from "#/server/caller.ts";
import { serveGrimstroke } from "#/server/grimstroke-route.ts";

// Fixtures for the organization object's tests (`*.workers.test.ts`): a fresh
// object per call, set up with its first admin.

const bindings: WorkerEnv = env;

type OrganizationStub = DurableObjectStub<Organization>;

export const adminCaller = { userId: "user-admin" };
export const staffCaller = { userId: "user-staff" };

/** A new organization's object, never used by another test. */
export function freshOrganization() {
  const organizationId = `test-${crypto.randomUUID()}`;
  return {
    organizationId,
    organization: bindings.ORGANIZATION.get(bindings.ORGANIZATION.idFromName(organizationId)),
  };
}

/** A fresh organization with `adminCaller` as its admin and `staffCaller` as its staff. */
export async function setUpTestOrganization(): Promise<OrganizationStub> {
  const { organization, organizationId } = freshOrganization();
  const setUp = await organization.setUp({
    organizationId,
    name: "Repuestos Prueba",
    admin: { ...adminCaller, name: "Ana Admin", email: "ana@example.com" },
  });
  const added = await organization.addMember(adminCaller, {
    ...staffCaller,
    name: "Bruno Personal",
    email: "bruno@example.com",
    role: "staff",
  });
  if (!setUp.ok || !added.ok) {
    throw new Error("the test organization was refused");
  }
  return organization;
}

/** Deactivates a member behind the object's methods: none does it yet. */
export function deactivate(organization: OrganizationStub, userId: string) {
  return runInDurableObject(organization, (_instance, state) => {
    drizzle(state.storage)
      .update(member)
      .set({ active: false })
      .where(eq(member.userId, userId))
      .run();
  });
}

/** Makes the object's storage refuse one message, by WhatsApp's id. */
export function refuseMessage(organization: OrganizationStub, messageId: string) {
  return runInDurableObject(organization, (_instance, state) => {
    state.storage.sql.exec(
      `create trigger refused before insert on message when new.message_id = '${messageId}'
       begin select raise(abort, 'refused'); end`,
    );
  });
}

const origin = "https://clockwerk.test";

/** The fake grimstroke's network, straight into the Worker's route to `organization`. */
export function networkTo(organization: OrganizationStub) {
  const send = async (request: Request) => {
    const response = await serveGrimstroke(request, () => Promise.resolve(organization));
    return response ?? new Response(null, { status: 404 });
  };
  const network: Network = {
    media: (url, init) => send(new Request(url, init)),
    post: (url, body) => send(new Request(url, { method: "POST", body })),
    async open(url, token, protocols) {
      const response = await send(
        new Request(url, {
          headers: {
            upgrade: "websocket",
            authorization: `Bearer ${token}`,
            "sec-websocket-protocol": protocols.join(", "),
          },
        }),
      );
      const socket = response.webSocket;
      if (!socket) {
        return { ok: false, status: response.status };
      }
      socket.accept();
      return { ok: true, protocol: response.headers.get("sec-websocket-protocol"), socket };
    },
  };
  return { network, address: `${origin}/grimstroke/an-organization` };
}

/** A fresh organization whose office computer is paired; `connect` opens its connection. */
export async function setUpPairedOrganization() {
  const organization = await setUpTestOrganization();
  const { network, address } = networkTo(organization);
  const created = await organization.createPairingCode(adminCaller);
  const pairing = created.ok ? await pair(network, address, created.code) : null;
  if (!pairing) {
    throw new Error("the test organization was not paired");
  }
  return {
    organization,
    network,
    pairing,
    async connect(status?: FakeStatus) {
      const connection = await connect(network, pairing, undefined, status);
      if (!connection.ok) {
        throw new Error(`the connection was refused: ${connection.status}`);
      }
      return connection;
    },
  };
}

/** Adds a customer, and returns their id. */
export async function addCustomer(
  organization: OrganizationStub,
  input: Parameters<OrganizationStub["createCustomer"]>[1],
) {
  const created = await organization.createCustomer(staffCaller, input);
  if (!created.ok) {
    throw new Error(created.reason);
  }
  return created.customerId;
}

/** Has the contact `lid:<name>` write "Hola", and returns the conversation's id. */
export async function bringChat(
  at: Awaited<ReturnType<typeof setUpPairedOrganization>>,
  name: string,
) {
  const chatId = `lid:${name}`;
  const computer = await at.connect();
  const taken = computer.handOver([
    { type: "chat", chat_id: chatId, phone: null, name, replaces: [] },
    {
      type: "message",
      chat_id: chatId,
      message_id: "M1",
      from_me: false,
      at: 1000,
      history: false,
      kind: "text",
      text: "Hola",
    },
  ]);
  await vi.waitFor(() => expect(taken()).toBe(true));
  const read = await at.organization.conversations(adminCaller, {
    visibility: ["active"],
    search: name,
  });
  const [conversation] = read.ok ? read.conversations : [];
  if (!conversation) {
    throw new Error("the conversation was not brought");
  }
  return conversation.id;
}

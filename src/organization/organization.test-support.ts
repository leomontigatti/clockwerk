import { env, runInDurableObject } from "cloudflare:test";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/durable-sqlite";

import type { Organization } from "#/organization/organization.ts";
import { member } from "#/organization/schema.ts";
import type { WorkerEnv } from "#/server/caller.ts";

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

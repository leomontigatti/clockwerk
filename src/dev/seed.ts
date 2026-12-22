import { devOrganizationName, devPassword, devPeople } from "#/dev/world.ts";
import type { Organization } from "#/organization/organization.ts";
import { createCredentialUser } from "#/server/auth.ts";
import { devOrganizationId } from "#/server/caller.ts";
import type { WorkerEnv } from "#/server/caller.ts";

/**
 * Fills the dev organization's object with `src/dev/world.ts`, through the
 * object's own methods, and returns its members. Each call adds only what is
 * missing, so a seed cut short is finished by the next page load.
 */
export async function seedDevOrganization(organization: DurableObjectStub<Organization>) {
  const { admin, staff } = devPeople;
  await organization.setUp({ organizationId: devOrganizationId, name: devOrganizationName, admin });
  await organization.addMember({ userId: admin.userId }, { ...staff, role: "staff" });
  return organization.activeMembers();
}

/**
 * Gives each dev member a Better Auth user with their user id, who signs in with
 * `devPassword`. A member who already has one keeps it.
 */
export async function seedDevAccounts(env: WorkerEnv) {
  for (const { userId, name, email } of Object.values(devPeople)) {
    await createCredentialUser(env, {
      id: userId,
      name,
      email,
      password: devPassword,
      organizationId: devOrganizationId,
    });
  }
}

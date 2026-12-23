import { hasUsers } from "#/server/auth.ts";
import { devOrganizationId, organizationObject } from "#/server/caller.ts";
import type { AuthMode, WorkerEnv } from "#/server/caller.ts";

/**
 * The object of an organization named by a request with no session, or null when
 * there is none by that id. Calling an object creates it, so without this anyone
 * could create one per made-up id.
 */
export async function knownOrganization(env: WorkerEnv, mode: AuthMode, organizationId: string) {
  const known =
    mode === "dev" ? organizationId === devOrganizationId : await hasUsers(env, organizationId);
  return known ? organizationObject(env, organizationId) : null;
}

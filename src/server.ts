import handler from "@tanstack/react-start/server-entry";

import { authMode } from "#/server/caller.ts";
import type { WorkerEnv } from "#/server/caller.ts";
import { serveGrimstroke } from "#/server/grimstroke-route.ts";
import { knownOrganization } from "#/server/known-organization.ts";

export { Organization } from "#/organization/organization.ts";

// The Worker: grimstroke's requests, then Start's handler, behind the check that
// refuses to serve a deployed Worker with no Better Auth secret (`authMode`).
export default {
  async fetch(request: Request, env: WorkerEnv) {
    const mode = authMode(env, import.meta.env.DEV);
    const answer = await serveGrimstroke(request, (id) => knownOrganization(env, mode, id));
    return answer ?? handler.fetch(request);
  },
} satisfies ExportedHandler<WorkerEnv>;

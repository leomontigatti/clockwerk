import { liveCallerHeader } from "#/organization/live-channel.ts";
import { resolveCaller } from "#/server/caller.ts";
import type { AuthMode, VerifySession, WorkerEnv } from "#/server/caller.ts";

/**
 * A member's browser opening its live channel: the caller comes from the verified
 * session, as for every server function, and the object authorizes it. A page of
 * another site, whose upgrade the browser would send with the member's cookies, is refused.
 */
export async function serveLiveSocket(
  request: Request,
  env: WorkerEnv,
  mode: AuthMode,
  verifySession: VerifySession,
): Promise<Response> {
  if (request.headers.get("origin") !== new URL(request.url).origin) {
    return new Response(null, { status: 403 });
  }
  const resolved = await resolveCaller(request, env, mode, verifySession);
  if (!resolved.ok) {
    return new Response(null, { status: 401 });
  }
  const headers = new Headers(request.headers);
  headers.set(liveCallerHeader, resolved.caller.userId);
  return resolved.organization.fetch(new Request(request, { headers }));
}

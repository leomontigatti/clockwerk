import * as z from "zod";

import type { Organization } from "#/organization/organization.ts";

// What grimstroke calls: `POST <address>/pair` and `GET <address>/connect`
// (https://github.com/leomontigatti/grimstroke/blob/main/docs/contract.md). It has no
// session: the address names the organization, and its object checks the code or the token.

const paths = new URLPattern({ pathname: "/grimstroke/:organizationId/:action(pair|connect)" });

const pairSchema = z.object({ contract: z.literal(1), code: z.string().max(64) });

/** The address staff type into grimstroke, which is also its inbox's URL. */
function grimstrokeAddress(origin: string, organizationId: string) {
  return `${origin}/grimstroke/${encodeURIComponent(organizationId)}`;
}

/**
 * Serves a request of grimstroke's; null when the path is not one. `find` gives
 * the organization's object, or null when there is no such organization: an
 * object is created by calling it, so a made-up address must reach none.
 */
export async function serveGrimstroke(
  request: Request,
  find: (organizationId: string) => Promise<DurableObjectStub<Organization> | null>,
): Promise<Response | null> {
  const groups = paths.exec(request.url)?.pathname.groups;
  if (!groups?.organizationId) {
    return null;
  }
  const organizationId = decodeURIComponent(groups.organizationId);
  const organization = await find(organizationId);
  if (!organization) {
    return new Response(null, { status: 404 });
  }
  if (groups.action === "connect") {
    return organization.fetch(request);
  }
  if (request.method !== "POST") {
    return new Response(null, { status: 405 });
  }
  const body = pairSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    return new Response(null, { status: 400 });
  }
  const paired = await organization.pairGrimstroke(body.data.code);
  return paired.ok
    ? Response.json({
        url: grimstrokeAddress(new URL(request.url).origin, organizationId),
        token: paired.token,
      })
    : new Response(null, { status: 403 });
}

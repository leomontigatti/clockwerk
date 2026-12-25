import * as z from "zod";

import type { Organization } from "#/organization/organization.ts";
import { grimstrokeAddress } from "#/server/grimstroke-address.ts";
import { exchangeMedia } from "#/server/media-store.ts";

// What grimstroke calls: `POST <address>/pair`, `GET <address>/connect` and
// `<address>/media/<media_id>`
// (https://github.com/leomontigatti/grimstroke/blob/main/docs/contract.md). It has no
// session: the address names the organization, and its object checks the code or the token.

const paths = new URLPattern({
  pathname: "/grimstroke/:organizationId([\\w\\-]+)/:action(pair|connect)",
});
const mediaPaths = new URLPattern({
  pathname: "/grimstroke/:organizationId([\\w\\-]+)/media/:mediaId([0-9a-f]{64})",
});

const pairSchema = z.object({ contract: z.literal(1), code: z.string() });

/**
 * Serves a request of grimstroke's; null when the path is not one. `find` gives
 * the organization's object, or null when there is no such organization: an
 * object is created by calling it, so a made-up address must reach none, and is
 * refused as a wrong code or token is.
 */
export async function serveGrimstroke(
  request: Request,
  find: (organizationId: string) => Promise<DurableObjectStub<Organization> | null>,
): Promise<Response | null> {
  const media = mediaPaths.exec(request.url)?.pathname.groups;
  if (media?.organizationId && media.mediaId) {
    const { organizationId, mediaId } = media;
    const organization = await find(organizationId);
    return organization
      ? await exchangeMedia(request, { organizationId, organization }, mediaId)
      : new Response(null, { status: 401 });
  }
  const groups = paths.exec(request.url)?.pathname.groups;
  if (!groups?.organizationId) {
    return null;
  }
  const { organizationId } = groups;
  const organization = await find(organizationId);
  if (groups.action === "connect") {
    return organization ? organization.fetch(request) : new Response(null, { status: 401 });
  }
  if (request.method !== "POST") {
    return new Response(null, { status: 405 });
  }
  const body = pairSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    return new Response(null, { status: 400 });
  }
  const paired = await organization?.pairGrimstroke(body.data.code);
  return paired?.ok
    ? Response.json({
        url: grimstrokeAddress(new URL(request.url).origin, organizationId),
        token: paired.token,
      })
    : new Response(null, { status: 403 });
}

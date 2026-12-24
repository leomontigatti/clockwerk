import { createFileRoute } from "@tanstack/react-router";

import { serveMessageMedia } from "#/server/media-store.ts";
import { withOrganization } from "#/server/with-organization.ts";

// A message's photo, file or voice note, for a member's browser.
export const Route = createFileRoute("/api/mensajes/$messageId/archivo")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const answer = await withOrganization((organization, caller, organizationId) =>
          serveMessageMedia(
            request,
            { organization, organizationId },
            caller,
            Number(params.messageId),
          ),
        );
        return answer instanceof Response ? answer : new Response(null, { status: 401 });
      },
    },
  },
});

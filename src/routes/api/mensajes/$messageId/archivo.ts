import { createFileRoute } from "@tanstack/react-router";

import { betterAuthSession } from "#/server/auth.ts";
import { resolveCaller } from "#/server/caller.ts";
import { serveMessageMedia } from "#/server/media-store.ts";
import { currentAuthMode, forwardCookies, workerEnv } from "#/server/with-organization.ts";

// A message's photo, file or voice note, for a member's browser.
export const Route = createFileRoute("/api/mensajes/$messageId/archivo")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const resolved = await resolveCaller(
          request,
          workerEnv,
          currentAuthMode(),
          betterAuthSession(workerEnv, forwardCookies),
        );
        return resolved.ok
          ? serveMessageMedia(request, resolved, resolved.caller, Number(params.messageId))
          : new Response(null, { status: 401 });
      },
    },
  },
});

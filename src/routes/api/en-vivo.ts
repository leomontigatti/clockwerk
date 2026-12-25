import { createFileRoute } from "@tanstack/react-router";

import { betterAuthSession } from "#/server/auth.ts";
import { serveLiveSocket } from "#/server/live-socket.ts";
import { currentAuthMode, workerEnv } from "#/server/with-organization.ts";

// The live channel's WebSocket. A renewed session cookie is not passed on: Start would
// rebuild the 101 response to carry it, and lose its socket. The next call renews it.
export const Route = createFileRoute("/api/en-vivo")({
  server: {
    handlers: {
      GET: ({ request }) =>
        serveLiveSocket(request, workerEnv, currentAuthMode(), betterAuthSession(workerEnv)),
    },
  },
});

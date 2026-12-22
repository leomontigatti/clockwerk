import type { Network } from "#/dev/fake-grimstroke.ts";
import type { Organization } from "#/organization/organization.ts";
import { serveGrimstroke } from "#/server/grimstroke-route.ts";

const origin = "https://clockwerk.test";

/** The fake grimstroke's network, straight into the Worker's route to `organization`. */
export function networkTo(organization: DurableObjectStub<Organization>) {
  const send = async (request: Request) => {
    const response = await serveGrimstroke(request, () => Promise.resolve(organization));
    return response ?? new Response(null, { status: 404 });
  };
  const network: Network = {
    post: (url, body) => send(new Request(url, { method: "POST", body })),
    async open(url, token, protocols) {
      const response = await send(
        new Request(url, {
          headers: {
            upgrade: "websocket",
            authorization: `Bearer ${token}`,
            "sec-websocket-protocol": protocols.join(", "),
          },
        }),
      );
      const socket = response.webSocket;
      if (!socket) {
        return { ok: false, status: response.status };
      }
      socket.accept();
      return { ok: true, protocol: response.headers.get("sec-websocket-protocol"), socket };
    },
  };
  return { network, address: `${origin}/grimstroke/an-organization` };
}

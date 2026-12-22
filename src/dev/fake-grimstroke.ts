// grimstroke's side of the contract between the two
// (https://github.com/leomontigatti/grimstroke/blob/main/docs/contract.md), with no
// WhatsApp behind it: for the tests, and for local work (`pnpm grimstroke:fake`).

/** What pairing gives grimstroke: the inbox's URL, and the token of every later request. */
export interface Pairing {
  url: string;
  token: string;
}

/** The part of a WebSocket the fake uses. */
interface Socket {
  send(text: string): void;
  close(): void;
  addEventListener(type: "message", listener: (event: { data: unknown }) => void): void;
  addEventListener(type: "close", listener: (event: { code: number }) => void): void;
}

type Opened<T> = { ok: true; protocol: string | null; socket: T } | { ok: false; status: number };

/** How the fake reaches clockwerk: over a real network, or straight into it in a test. */
export interface Network {
  post(url: string, body: string): Promise<Response>;
  open(url: string, token: string, protocols: string[]): Promise<Opened<Socket>>;
}

/** Trades a one-time code for a pairing; null when the code is refused. */
export async function pair(
  network: Network,
  address: string,
  code: string,
): Promise<Pairing | null> {
  const answer = await network.post(`${address}/pair`, JSON.stringify({ contract: 1, code }));
  if (answer.status === 403) {
    return null;
  }
  if (!answer.ok) {
    throw new Error(`pairing answered ${answer.status}`);
  }
  return answer.json<Pairing>();
}

/** A computer whose number is linked and receiving. */
const linked = {
  type: "status",
  whatsapp: "connected",
  reason: null,
  link_id: "made-up-link",
  receive: true,
  phone: "5491100000000",
  qr: null,
  history_progress: null,
  agent_version: "0.0.0-fake",
};

/** Opens the connection and tells its status, as grimstroke does first on every one. */
export async function connect(
  network: Network,
  { url, token }: Pairing,
  protocols = ["grimstroke.v1"],
) {
  const opened = await network.open(`${url}/connect`, token, protocols);
  if (!opened.ok) {
    return opened;
  }
  const { socket } = opened;
  const closed = new Promise<number>((resolve) => {
    socket.addEventListener("close", ({ code }) => resolve(code));
  });
  socket.send(JSON.stringify(linked));
  return {
    ...opened,
    /** The code clockwerk closed it with. */
    closed,
    /** The keepalive, and what answered it. */
    ping() {
      return new Promise((resolve) => {
        socket.addEventListener("message", ({ data }) => resolve(data));
        socket.send("ping");
      });
    },
  };
}

// grimstroke's side of the contract between the two
// (https://github.com/leomontigatti/grimstroke/blob/main/docs/contract.md), with no
// WhatsApp behind it: for the tests, and for local work (`pnpm grimstroke:fake`).

import * as z from "zod";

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
  /** A `PUT` or a `GET` of a file. */
  media(url: string, init: RequestInit): Promise<Response>;
  open(url: string, token: string, protocols: string[]): Promise<Opened<Socket>>;
}

/** Brings a file to clockwerk, under the id a message named it by. */
export function putMedia(
  network: Network,
  { url, token }: Pairing,
  mediaId: string,
  body: Uint8Array<ArrayBuffer>,
) {
  const headers = { authorization: `Bearer ${token}` };
  return network.media(`${url}/media/${mediaId}`, { method: "PUT", headers, body });
}

/** Takes the file of a reply from clockwerk. */
export function getMedia(network: Network, { url, token }: Pairing, mediaId: string) {
  const headers = { authorization: `Bearer ${token}` };
  return network.media(`${url}/media/${mediaId}`, { headers });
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

const askedSchema = z.object({
  type: z.enum(["send", "read"]),
  link_id: z.string(),
  chat_id: z.string(),
  /** Of a `send`. */
  message_id: z.string().default(""),
  kind: z.string().default(""),
  text: z.string().nullable().default(null),
  media: z.object({ media_id: z.string(), mime: z.string(), size: z.number() }).optional(),
  file_name: z.string().optional(),
  seconds: z.number().optional(),
  /** Of a `read`. */
  message_ids: z.array(z.string()).default([]),
});

/** A `send` or a `read` clockwerk sent. */
type Asked = z.infer<typeof askedSchema>;

const heardSchema = z.union([
  askedSchema,
  z.object({ type: z.literal("handover_ack"), seq: z.number() }),
  z.object({ type: z.literal("link"), receive: z.boolean() }),
  z.object({ type: z.literal("unlink") }),
]);

/** What clockwerk asked of the number's link. */
type LinkAsked = Extract<z.infer<typeof heardSchema>, { type: "link" | "unlink" }>;

type Json = string | number | boolean | null | undefined | Json[] | JsonObject;

/** A frame, or an item of one. */
export interface JsonObject {
  [key: string]: Json;
}

/** The fields of a `status` a test or a person changes. */
export interface FakeStatus {
  whatsapp?: string;
  reason?: string | null;
  link_id?: string | null;
  receive?: boolean | null;
  phone?: string | null;
  history_progress?: number | null;
  qr?: { code: string; expires_at: number } | null;
}

/** What grimstroke says of its WhatsApp: here, a number that is linked and receiving. */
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

/** The status of a computer with no number, or on its way to one: change it as `FakeStatus`. */
export const noNumber = { whatsapp: "unlinked", link_id: null, receive: null, phone: null };

/** Opens the connection and tells its status, as grimstroke does first on every one. */
export async function connect(
  network: Network,
  { url, token }: Pairing,
  protocols = ["grimstroke.v1"],
  status: FakeStatus = {},
) {
  const opened = await network.open(`${url}/connect`, token, protocols);
  if (!opened.ok) {
    return opened;
  }
  const { socket } = opened;
  const closed = new Promise<number>((resolve) => {
    socket.addEventListener("close", ({ code }) => resolve(code));
  });
  const asked: Asked[] = [];
  const linkAsked: LinkAsked[] = [];
  const acknowledged = new Set<number>();
  let onAsked: (frame: Asked) => void = () => {};
  let onLinkAsked: (frame: LinkAsked) => void = () => {};
  socket.addEventListener("message", ({ data }) => {
    if (typeof data !== "string" || data === "pong") {
      return;
    }
    const frame = heardSchema.parse(JSON.parse(data));
    if (frame.type === "handover_ack") {
      acknowledged.add(frame.seq);
    } else if (frame.type === "link" || frame.type === "unlink") {
      linkAsked.push(frame);
      onLinkAsked(frame);
    } else {
      asked.push(frame);
      onAsked(frame);
    }
  });
  let seq = 0;
  const say = (frame: JsonObject) => socket.send(JSON.stringify(frame));
  say({ ...linked, ...status });
  return {
    ...opened,
    /** The code clockwerk closed it with. */
    closed,
    /** What clockwerk asked for, in order: replies to send, and messages to mark as read. */
    asked,
    /** Each `link` and `unlink` clockwerk asked for, in order. */
    linkAsked,
    listenLink(listener: (frame: LinkAsked) => void) {
      onLinkAsked = listener;
    },
    /** Hears each thing clockwerk asks for from now on. */
    listen(listener: (frame: Asked) => void) {
      onAsked = listener;
    },
    status: (change: FakeStatus) => say({ ...linked, ...change }),
    /** Hands items over as one batch; says whether it has been acknowledged. */
    handOver(items: JsonObject[]) {
      seq += 1;
      const batch = seq;
      say({ type: "handover", seq: batch, items });
      return () => acknowledged.has(batch);
    },
    /** What became of a reply. */
    answer: (messageId: string, result: JsonObject = { status: "sent", at: Date.now() }) =>
      say({ type: "send_result", message_id: messageId, ...result }),
    /** WhatsApp was told of a `read`. */
    readDone: (read: Asked) => say({ ...read, type: "read_done" }),
    /** The keepalive, and what answered it. */
    ping() {
      return new Promise((resolve) => {
        socket.addEventListener("message", ({ data }) => resolve(data));
        socket.send("ping");
      });
    },
  };
}

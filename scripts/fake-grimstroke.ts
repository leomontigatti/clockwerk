import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { setTimeout as delay } from "node:timers/promises";
import { WebSocket } from "ws";
import * as z from "zod";

import { connect, pair, putMedia } from "../src/dev/fake-grimstroke.ts";
import type { Network, Pairing } from "../src/dev/fake-grimstroke.ts";
import { sampleChats } from "../src/dev/sample-chats.ts";

// The office computer's grimstroke, faked: pairs with the app and stays connected
// until Ctrl+C, so the app can be worked on with no WhatsApp and no number. It brings
// made-up chats, and each contact reads and answers what it is sent.
//
// Usage: pnpm grimstroke:fake <address> <code> pairs, then connects. With no
// arguments it connects with the last pairing, kept in `.cloudflare/`.

const saved = path.join(".cloudflare", "fake-grimstroke.json");
const pingMs = 30_000;
const retryMs = 2000;
const revokedCode = 4003;

const network: Network = {
  post: (url, body) => fetch(url, { method: "POST", body, redirect: "manual" }),
  media: (url, init) => fetch(url, init),
  open: (url, token, protocols) =>
    new Promise((resolve, reject) => {
      const socket = new WebSocket(url.replace(/^http/, "ws"), protocols, {
        headers: { authorization: `Bearer ${token}` },
      });
      socket.on("open", () => resolve({ ok: true, protocol: socket.protocol, socket }));
      socket.on("unexpected-response", (request, response) => {
        request.destroy();
        resolve({ ok: false, status: response.statusCode ?? 0 });
      });
      socket.on("error", reject);
    }),
};

function lastPairing(): Pairing | null {
  try {
    return z
      .object({ url: z.string(), token: z.string() })
      .parse(JSON.parse(readFileSync(saved, "utf8")));
  } catch {
    return null;
  }
}

async function newPairing(address: string, code: string) {
  const pairing = await pair(network, address.replace(/\/$/, ""), code);
  if (pairing) {
    mkdirSync(path.dirname(saved), { recursive: true });
    writeFileSync(saved, JSON.stringify(pairing), { mode: 0o600 });
  }
  return pairing;
}

type Connected = Extract<Awaited<ReturnType<typeof connect>>, { ok: true }>;

const startedAt = Date.now();
const answerMs = 700;

/** Brings the made-up chats, then their files. */
async function bringChats(connected: Connected, pairing: Pairing) {
  const { items, files } = sampleChats(startedAt);
  const isTaken = connected.handOver(items);
  while (!isTaken()) {
    await delay(50);
  }
  for (const { id, bytes } of files) {
    await putMedia(network, pairing, id, bytes);
  }
}

/** Sends each reply, which its contact then receives, reads and answers. */
function answerReplies(connected: Connected) {
  connected.listen((asked) => {
    void (async () => {
      if (asked.type === "read") {
        connected.readDone(asked);
        return;
      }
      const { chat_id, message_id } = asked;
      const receipt = { type: "receipt", chat_id, message_ids: [message_id], at: Date.now() };
      await delay(answerMs);
      connected.answer(message_id);
      await delay(answerMs);
      connected.handOver([{ ...receipt, status: "delivered" }]);
      await delay(answerMs);
      connected.handOver([
        { ...receipt, status: "read" },
        {
          type: "message",
          chat_id,
          message_id: `A${message_id}`,
          from_me: false,
          at: Date.now(),
          history: false,
          kind: "text",
          text: asked.kind === "text" ? `Recibí: ${asked.text ?? ""}` : "Recibí el archivo",
        },
      ]);
    })();
  });
}

/** Holds one connection until it ends; false once the pairing no longer works. */
async function hold(pairing: Pairing): Promise<boolean> {
  const connected = await connect(network, pairing);
  if (!connected.ok) {
    console.error(`refused: ${connected.status}`);
    return connected.status !== 401;
  }
  console.log("connected; Ctrl+C disconnects");
  answerReplies(connected);
  void bringChats(connected, pairing);
  const pings = setInterval(() => connected.socket.send("ping"), pingMs);
  const code = await connected.closed;
  clearInterval(pings);
  console.log(`closed: ${code}`);
  return code !== revokedCode;
}

const [address, code] = process.argv.slice(2);
const pairing = address && code ? await newPairing(address, code) : lastPairing();
if (!pairing) {
  console.error(
    code
      ? "the code is wrong, used or expired"
      : "not paired yet: pnpm grimstroke:fake <address> <code>",
  );
  process.exit(1);
}
while (
  await hold(pairing).catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : "no connection");
    return true;
  })
) {
  await delay(retryMs);
}
console.error("this pairing no longer works: pair again with a new code");
process.exit(1);

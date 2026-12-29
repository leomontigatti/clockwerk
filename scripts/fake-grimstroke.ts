import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { createInterface } from "node:readline";
import { setTimeout as delay } from "node:timers/promises";
import { WebSocket } from "ws";
import * as z from "zod";

import { connect, noNumber, pair, putMedia } from "../src/dev/fake-grimstroke.ts";
import type { FakeStatus, Network, Pairing } from "../src/dev/fake-grimstroke.ts";
import { sampleChats } from "../src/dev/sample-chats.ts";

// The office computer's grimstroke, faked: pairs with the app and stays connected
// until Ctrl+C, so the app can be worked on with no WhatsApp and no number. It brings
// made-up chats, and each contact reads and answers what it is sent.
//
// Usage: pnpm grimstroke:fake <address> <code> pairs, then connects. With no
// arguments it connects with the last pairing, kept in `.cloudflare/`.
//
// Its number starts linked. Unlinked from the app and linked again, it shows a made-up QR
// that changes until a line typed here says what the phone did (`phoneDid`).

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

const unlinkMs = 3000;
const qrMs = 20_000;

/** What the number's link is now: it outlives a connection. */
let current: FakeStatus = {};
let steps = new AbortController();
let tell: (status: FakeStatus) => void = () => {};

/** What a typed line does to the link, as the phone or WhatsApp would. */
const phoneDid = new Map<string, FakeStatus>([
  ["scan", {}],
  ["expire", { ...noNumber, reason: "qr_expired" }],
  ["passkey", { ...noNumber, reason: "passkey_required" }],
  ["fail", { ...noNumber, reason: "link_failed" }],
  ["logout", { ...noNumber, reason: "logged_out" }],
  ["offline", { whatsapp: "connecting" }],
  ["history", { history_progress: 40 }],
  ["stop", { whatsapp: "stopped", reason: "made_up_signal" }],
]);

/** Changes the link's status, and drops what the one before still had to do. */
function become(status: FakeStatus) {
  steps.abort();
  steps = new AbortController();
  current = status;
  tell(status);
}

function onTyped(line: string) {
  const status = phoneDid.get(line.trim());
  if (status) {
    become(status);
  } else {
    console.log(`type one of: ${[...phoneDid.keys()].join(", ")}`);
  }
}

/** Shows one made-up QR after another, until something else happens to the link. */
async function showQrs() {
  become({ ...noNumber, whatsapp: "linking" });
  const { signal } = steps;
  for (let count = 1; !signal.aborted; count += 1) {
    const code = `2@made-up-${count}-${"nobody-can-scan-this-".repeat(9)}`;
    current = { ...noNumber, whatsapp: "linking", qr: { code, expires_at: Date.now() + qrMs } };
    tell(current);
    await delay(qrMs, undefined, { signal }).catch(() => {});
  }
}

/** Does what clockwerk asks of the link, taking a while to unlink. */
function answerLinking(connected: Connected) {
  tell = connected.status;
  connected.listenLink(({ type }) => {
    if (type === "link") {
      void showQrs();
      return;
    }
    become({ whatsapp: "unlinking" });
    const { signal } = steps;
    void delay(unlinkMs, undefined, { signal }).then(
      () => become(noNumber),
      () => {},
    );
  });
}

/** Holds one connection until it ends; false once the pairing no longer works. */
async function hold(pairing: Pairing): Promise<boolean> {
  const connected = await connect(network, pairing, undefined, current);
  if (!connected.ok) {
    console.error(`refused: ${connected.status}`);
    return connected.status !== 401;
  }
  console.log("connected; Ctrl+C disconnects");
  answerReplies(connected);
  answerLinking(connected);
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
createInterface({ input: process.stdin }).on("line", onTyped);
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

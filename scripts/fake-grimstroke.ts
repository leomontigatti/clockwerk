import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { setTimeout as delay } from "node:timers/promises";
import { WebSocket } from "ws";
import * as z from "zod";

import { connect, pair } from "../src/dev/fake-grimstroke.ts";
import type { Network, Pairing } from "../src/dev/fake-grimstroke.ts";

// The office computer's grimstroke, faked: pairs with the app and stays connected
// until Ctrl+C, so the app can be worked on with no WhatsApp and no number.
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

/** Holds one connection until it ends; false once the pairing no longer works. */
async function hold(pairing: Pairing): Promise<boolean> {
  const connected = await connect(network, pairing);
  if (!connected.ok) {
    console.error(`refused: ${connected.status}`);
    return connected.status !== 401;
  }
  console.log("connected; Ctrl+C disconnects");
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

import { execFileSync } from "node:child_process";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import * as z from "zod";

import { readLiveCopy } from "./live-copy.ts";

// `pnpm live <cf arguments>`: the only way a command reaches the live copy
// (docs/operations/deploy.md § The live copy). Its login reaches more than one account, so
// each run names the account and first checks that it is the one holding the address's zone.

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const cf = path.join(root, "node_modules/.bin/cf");

/** Ways to name another login, account or zone that would outrank the live copy's. */
const outranking = [
  "CLOUDFLARE_API_TOKEN",
  "CLOUDFLARE_API_KEY",
  "CLOUDFLARE_EMAIL",
  "CLOUDFLARE_AUTH_PROFILE",
  "CLOUDFLARE_ZONE_ID",
];

const zonesSchema = z.array(z.object({ name: z.string(), account: z.object({ id: z.string() }) }));

type Env = NodeJS.ProcessEnv;

/** How `cf` is run: `zones` gives back what it printed, `command` shows it to the person. */
interface Runner {
  zones: (args: string[], env: Env) => string;
  command: (args: string[], env: Env) => void;
}

const realRunner: Runner = {
  zones: (args, env) => execFileSync(cf, args, { cwd: root, env, encoding: "utf8" }),
  command: (args, env) => {
    execFileSync(cf, args, { cwd: root, env, stdio: "inherit" });
  },
};

export function runLive(args: string[], runner: Runner = realRunner) {
  const chosen = args.find((argument) => /^(--mode|--profile|-m)(=|$)/.test(argument));
  if (chosen) {
    throw new Error(`leave ${chosen} out: pnpm live chooses the login and the mode`);
  }
  const { profile, accountId, zone } = readLiveCopy();
  const env: Env = { ...process.env, CLOUDFLARE_ACCOUNT_ID: accountId };
  for (const name of outranking) {
    delete env[name];
  }

  const login = ["--profile", profile];
  const zones = zonesSchema.parse(
    JSON.parse(runner.zones(["zones", "list", "--name", zone, ...login], env)),
  );
  const holder = zones.find(({ name }) => name === zone);
  if (holder?.account.id !== accountId) {
    throw new Error("nothing was run: the live file's account does not hold its zone");
  }

  const mode = args[0] === "deploy" ? ["--mode", "live"] : [];
  runner.command([...args, ...login, ...mode], env);
}

if (fileURLToPath(import.meta.url) === path.resolve(process.argv[1] ?? "")) {
  try {
    runLive(process.argv.slice(2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}

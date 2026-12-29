import { execFileSync } from "node:child_process";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import * as z from "zod";

import { readLiveCopy } from "./live-copy.ts";

// `pnpm live <cf arguments>`: the only way a command reaches the live copy
// (docs/operations/deploy.md § The live copy). Its login reaches more than one account, so
// each run names the account, first checks that it holds the address's zone, and reaches no other.

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const cf = path.join(root, "node_modules/.bin/cf");

/**
 * Other logins, which `cf` takes before a profile. Empty and not removed: `cf` fills a missing
 * name from the checkout's `.env`.
 */
const noOtherLogin = {
  CLOUDFLARE_API_TOKEN: "",
  CLOUDFLARE_API_KEY: "",
  CLOUDFLARE_EMAIL: "",
  CF_API_TOKEN: "",
  CF_API_KEY: "",
  CF_EMAIL: "",
  CLOUDFLARE_API_HEADERS: "",
};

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

/** Refuses an argument that names a login, a copy, an account or a zone other than `zone`. */
function refuseAnotherTarget(args: string[], zone: string) {
  const [command] = args;
  if (command === undefined || command.startsWith("-")) {
    throw new Error("the cf command comes first: pnpm live <command> <options>");
  }
  // Its body names the account, and the live zone exists already.
  if (command === "zones" && args.includes("create")) {
    throw new Error("pnpm live creates no zone");
  }
  for (const [index, argument] of args.entries()) {
    if (argument === "--zone" && args[index + 1] === zone) {
      continue;
    }
    if (/^(--$|--(m|mode|profile|z|zone|account-?id)\b|-[^-]*[mz])/i.test(argument)) {
      throw new Error(
        `leave ${argument} out: pnpm live chooses the login, account and copy, and takes only \`--zone <the live zone>\``,
      );
    }
  }
}

export function runLive(args: string[], runner: Runner = realRunner) {
  const { profile, accountId, zone } = readLiveCopy();
  refuseAnotherTarget(args, zone);
  const env: Env = {
    ...process.env,
    ...noOtherLogin,
    CLOUDFLARE_ACCOUNT_ID: accountId,
    // The zone also serves the business's website and mail: a command names it or stops.
    CLOUDFLARE_ZONE_ID: "",
  };

  const target = ["--profile", profile, "--mode", "live"];
  const zones = zonesSchema.parse(
    JSON.parse(runner.zones(["zones", "list", "--name", zone, ...target], env)),
  );
  if (!zones.some(({ name, account }) => name === zone && account.id === accountId)) {
    throw new Error("nothing was changed: the live file's account does not hold its zone");
  }
  runner.command([...args, ...target], env);
}

if (fileURLToPath(import.meta.url) === path.resolve(process.argv[1] ?? "")) {
  try {
    runLive(process.argv.slice(2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}

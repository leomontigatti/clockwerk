import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import config from "../cloudflare.config.ts";
import { runLive } from "./live.ts";

const live = {
  profile: "the-live-login",
  accountId: "a".repeat(32),
  zone: "example.com",
  domain: "crm.example.com",
  authDatabaseId: "11111111-1111-4111-8111-111111111111",
};
const otherAccount = "b".repeat(32);

let folder = "";

beforeEach(() => {
  folder = mkdtempSync(path.join(tmpdir(), "live-copy-"));
  vi.stubEnv("CLOCKWERK_LIVE_FILE", path.join(folder, "live.json"));
});

afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(folder, { recursive: true, force: true });
});

function liveFile(content: Partial<typeof live>) {
  writeFileSync(path.join(folder, "live.json"), JSON.stringify(content));
}

/** The configuration a deploy in `mode` reads. */
const configured = (mode: string) => config({ mode, isPreview: false });

/** Runs the wrapper over a `cf` that says `zoneAccount` holds the zone, and gives what it ran. */
function runWith(args: string[], zoneAccount?: string) {
  const ran: { args: string[]; env: NodeJS.ProcessEnv }[] = [];
  const run = () => {
    runLive(args, {
      zones: () =>
        JSON.stringify(zoneAccount ? [{ name: live.zone, account: { id: zoneAccount } }] : []),
      command: (commandArgs, env) => {
        ran.push({ args: commandArgs, env });
      },
    });
  };
  return { run, ran };
}

describe("the configuration", () => {
  it("shares no address, Worker, database or bucket between the two copies", () => {
    liveFile(live);

    const test = configured("production");
    const real = configured("live");

    expect(test.worker).toMatchObject({
      name: "clockwerk",
      domains: ["clockwerk.underthing.dev"],
      env: {
        ORGANIZATION: { worker: "clockwerk" },
        AUTH_DB: { id: "d96db937-84fb-4ff9-a9c8-a8700e53c03c", name: "clockwerk-auth" },
        MEDIA: { name: "clockwerk-media" },
      },
    });
    expect(real).toMatchObject({
      accountId: live.accountId,
      worker: {
        name: "clockwerk-live",
        domains: [live.domain],
        env: {
          ORGANIZATION: { worker: "clockwerk-live" },
          AUTH_DB: { id: live.authDatabaseId, name: "clockwerk-live-auth" },
          MEDIA: { name: "clockwerk-live-media", jurisdiction: "us" },
        },
      },
    });
  });

  it("requires the live file for the live copy alone", () => {
    expect(() => configured("production")).not.toThrow();
    expect(() => configured("live")).toThrow(/missing/);
  });

  it("refuses a live build before its database exists", () => {
    const { authDatabaseId: _, ...withoutDatabase } = live;
    liveFile(withoutDatabase);

    expect(() => configured("live")).toThrow(/authDatabaseId/);
  });

  it("never carries the dev sign-in or the setup into the live copy", () => {
    liveFile(live);

    const { env } = configured("live").worker;

    expect(env).toHaveProperty("BETTER_AUTH_SECRET");
    expect(env).not.toHaveProperty("DEV_SIGN_IN");
    expect(env).not.toHaveProperty("SETUP_SECRET");
  });
});

describe("pnpm live", () => {
  it("runs cf as the live login on the live account, whatever the shell has set", () => {
    liveFile(live);
    vi.stubEnv("CLOUDFLARE_ACCOUNT_ID", otherAccount);
    vi.stubEnv("CLOUDFLARE_API_TOKEN", "another-login");
    const { run, ran } = runWith(["d1", "list"], live.accountId);

    run();

    expect(ran).toHaveLength(1);
    expect(ran[0]?.args).toEqual(["d1", "list", "--profile", live.profile]);
    expect(ran[0]?.env.CLOUDFLARE_ACCOUNT_ID).toBe(live.accountId);
    expect(ran[0]?.env.CLOUDFLARE_API_TOKEN).toBeUndefined();
  });

  it.each([
    ["another account holds the zone", otherAccount],
    ["the login sees no such zone", undefined],
  ])("runs nothing when %s", (_, zoneAccount) => {
    liveFile(live);
    const { run, ran } = runWith(["d1", "list"], zoneAccount);

    expect(run).toThrow(/account/);
    expect(ran).toEqual([]);
  });

  it("deploys only a build made for the live copy", () => {
    liveFile(live);
    const { run, ran } = runWith(["deploy", "--prebuilt", "--dry-run"], live.accountId);

    run();

    expect(ran[0]?.args).toEqual([
      "deploy",
      "--prebuilt",
      "--dry-run",
      "--profile",
      live.profile,
      "--mode",
      "live",
    ]);
  });

  it.each(["--mode", "--mode=production", "-m", "--profile", "--profile=default"])(
    "refuses %s, which would choose another copy or login",
    (flag) => {
      liveFile(live);
      const { run, ran } = runWith(["deploy", "--prebuilt", flag, "x"], live.accountId);

      expect(run).toThrow(/pnpm live chooses/);
      expect(ran).toEqual([]);
    },
  );
});

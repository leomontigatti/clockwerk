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

    expect(test).toMatchObject({
      worker: {
        name: "clockwerk",
        domains: ["clockwerk.underthing.dev"],
        env: {
          ORGANIZATION: { worker: "clockwerk" },
          AUTH_DB: { id: "d96db937-84fb-4ff9-a9c8-a8700e53c03c", name: "clockwerk-auth" },
          MEDIA: { name: "clockwerk-media" },
        },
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

  it("names the live account and no Worker while the file has no database", () => {
    const { authDatabaseId: _, ...withoutDatabase } = live;
    liveFile(withoutDatabase);

    expect(configured("live")).toEqual({ accountId: live.accountId });
  });

  it("declares neither the dev sign-in nor the setup secret for the live copy", () => {
    liveFile(live);

    const real = configured("live");

    expect(real).toHaveProperty("worker.env.BETTER_AUTH_SECRET");
    expect(real).not.toHaveProperty("worker.env.DEV_SIGN_IN");
    expect(real).not.toHaveProperty("worker.env.SETUP_SECRET");
  });
});

describe("pnpm live", () => {
  const target = ["--profile", live.profile, "--mode", "live"];

  it("names the live login, account and copy on every command", () => {
    liveFile(live);
    vi.stubEnv("CLOUDFLARE_ACCOUNT_ID", otherAccount);
    const { run, ran } = runWith(["deploy", "--prebuilt"], live.accountId);

    run();

    expect(ran).toHaveLength(1);
    expect(ran[0]?.args).toEqual(["deploy", "--prebuilt", ...target]);
    expect(ran[0]?.env.CLOUDFLARE_ACCOUNT_ID).toBe(live.accountId);
  });

  it.each([
    "CLOUDFLARE_API_TOKEN",
    "CF_API_TOKEN",
    "CLOUDFLARE_API_KEY",
    "CF_API_KEY",
    "CLOUDFLARE_API_HEADERS",
    "CLOUDFLARE_ZONE_ID",
  ])("empties the shell's %s, which would choose the login or the zone", (name) => {
    liveFile(live);
    vi.stubEnv(name, "another-login");
    const { run, ran } = runWith(["d1", "list"], live.accountId);

    run();

    expect(ran[0]?.env[name]).toBe("");
  });

  it.each([
    ["another account holds the zone", otherAccount],
    ["the login sees no such zone", undefined],
  ])("does not run the command when %s", (_, zoneAccount) => {
    liveFile(live);
    const { run, ran } = runWith(["d1", "list"], zoneAccount);

    expect(run).toThrow(/does not hold its zone/);
    expect(ran).toEqual([]);
  });

  it("takes the live zone by name", () => {
    liveFile(live);
    const args = ["dns", "records", "list", "--zone", live.zone];
    const { run, ran } = runWith(args, live.accountId);

    run();

    expect(ran[0]?.args).toEqual([...args, ...target]);
  });

  it.each([
    [["dns", "records", "list", "--zone", otherAccount]],
    [["dns", "records", "list", `--zone=${otherAccount}`]],
    [["dns", "records", "list", "-z", otherAccount]],
    [["dns", "records", "list", `-qz${otherAccount}`]],
    [["dns", "records", "list", "--z", otherAccount]],
    [["dns", "records", "list", "--", "-q"]],
    [["zones", "create", "--body", `{"account":{"id":"${otherAccount}"}}`]],
    [["zones", "list", "--account-id", otherAccount]],
    [["zones", "list", "--accountId", otherAccount]],
    [["deploy", "--mode", "production"]],
    [["deploy", "--mode=production"]],
    [["deploy", "-m", "production"]],
    [["deploy", "--profile", "default"]],
    [["--quiet", "deploy"]],
  ])("refuses %j", (args) => {
    liveFile(live);
    const { run, ran } = runWith(args, live.accountId);

    expect(run).toThrow(/pnpm live/);
    expect(ran).toEqual([]);
  });
});

import process from "node:process";

import { defineConfig } from "@playwright/test";

import { localSecretNames } from "./cloudflare.config.ts";
import { devPort } from "./scripts/worktree-port.ts";

// The browser suite (tests/e2e/). `pnpm test:e2e` builds the app in the `e2e` mode, then runs
// this: the built Worker served with the dev sign-in, whose seed needs no keys, driven in the
// headless Chromium this version of Playwright pins.

// Beside this worktree's dev server, so both can run at once.
const port = devPort(process.cwd()) + 2000;
const url = `http://localhost:${port}`;
const state = ".cloudflare/e2e-state";

/** `env` with every name the `e2e` build reads unset, before the server sets its own. */
const withoutLocalSecrets = ["env", ...localSecretNames.map((name) => `-u ${name}`)].join(" ");

export default defineConfig({
  testDir: "tests/e2e",
  outputDir: "test-results/e2e",
  forbidOnly: Boolean(process.env.CI),
  // A pass on a second try is a flake to fix.
  retries: 0,
  reporter: "list",
  timeout: 45_000,
  // Above the 5 s between the page's checks of the office computer.
  expect: { timeout: 15_000 },
  use: {
    baseURL: url,
    // A step that cannot happen fails here instead of using up the whole test's time.
    actionTimeout: 15_000,
    viewport: { width: 1440, height: 900 },
    trace: "retain-on-failure",
  },
  webServer: {
    // Each run starts from a fresh seed. `CLOCKWERK_E2E_STATE` also keeps the server off any
    // `.env` (vite.config.ts), so no auth secret can switch the suite off the dev sign-in.
    command: [
      `rm -rf ${state} && ${withoutLocalSecrets}`,
      `CLOCKWERK_E2E_STATE=${state}`,
      "DEV_SIGN_IN=true",
      `pnpm exec vp preview --port ${port} --strictPort`,
    ].join(" "),
    url: `${url}/ingresar`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});

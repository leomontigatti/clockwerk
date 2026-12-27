import process from "node:process";

import { defineConfig } from "@playwright/test";

import { devPort } from "./scripts/worktree-port.ts";

// The browser suite (`pnpm test:e2e`, tests/e2e/): the dev server, whose sign-in and seed
// need no keys, driven in the headless Chromium this version of Playwright pins.

// Beside this worktree's dev server, so both can run at once.
const port = devPort(process.cwd()) + 2000;
const url = `http://localhost:${port}`;
const state = ".cloudflare/e2e-state";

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
    // Each run starts from a fresh seed.
    command: `rm -rf ${state} && pnpm exec vp dev --port ${port} --strictPort`,
    env: { CLOCKWERK_E2E_STATE: state },
    url: `${url}/ingresar`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});

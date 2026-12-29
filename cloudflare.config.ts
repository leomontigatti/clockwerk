import { bindings, defineConfig, exports } from "cf/config";

import { readLiveCopy } from "./scripts/live-copy.ts";
import type { LiveCopy } from "./scripts/live-copy.ts";

/**
 * The test copy's `AUTH_DB`, by its id: `cf d1` takes no name. Local databases are named by
 * it too (`pnpm auth:migrate`).
 */
export const authDatabaseId = "d96db937-84fb-4ff9-a9c8-a8700e53c03c";

/**
 * The secrets a deployed Worker cannot run without: Better Auth's, which signs its
 * cookies and picks its sign-in, and its URL, the app's full address. A declared
 * secret is required, so a deploy that lacks one fails.
 */
const required = {
  BETTER_AUTH_SECRET: bindings.secret(),
  BETTER_AUTH_URL: bindings.secret(),
};

/**
 * What only a local mode passes to the Worker, since locally a name reaches it only when
 * declared. A production build declares none of them, so it can never carry the dev sign-in.
 */
const localOnly = {
  // Lets `pnpm setup:organization` create an organization. A deployed Worker is given it
  // only while a setup is pending (docs/operations/deploy.md).
  SETUP_SECRET: bindings.secret(),
  // "true" serves the dev sign-in from a build, for the browser suite.
  DEV_SIGN_IN: bindings.secret(),
};

/** Every name a local mode reads from the environment: the browser suite clears them. */
export const localSecretNames = [...Object.keys(required), ...Object.keys(localOnly)];

/** The dev server, and the browser suite's build (`--mode e2e`). */
const localModes = new Set(["development", "e2e"]);

/**
 * The two deployed copies (docs/operations/deploy.md). No name is used twice, so a command
 * for one finds nothing to act on in the other's account.
 */
const testCopy = {
  settings: {},
  name: "clockwerk",
  domain: "clockwerk.underthing.dev",
  authDatabase: { id: authDatabaseId, name: "clockwerk-auth" },
  media: { name: "clockwerk-media" },
};

function liveCopy({ accountId, domain }: LiveCopy, id: string) {
  return {
    // A deploy fails when the shell names another account.
    settings: { accountId },
    name: "clockwerk-live",
    domain,
    authDatabase: { id, name: "clockwerk-live-auth" },
    // The files stay in the United States, as the business is told. The bucket is created so.
    media: { name: "clockwerk-live-media", jurisdiction: "us" as const },
  };
}

/** The Worker: its build and the Workers tests read this file. */
export default defineConfig(({ mode }) => {
  // The Workers tests (the `test` mode) declare no secret: each test sets what it
  // needs, and nothing in a developer's `.env` reaches them.
  const local = mode !== undefined && localModes.has(mode) ? localOnly : {};
  const secrets = mode === "test" ? {} : { ...required, ...local };
  const live = mode === "live" ? readLiveCopy() : null;
  if (live && live.authDatabaseId === undefined) {
    // What creates the database runs in this mode too. With no Worker, a build fails.
    return { accountId: live.accountId };
  }
  const copy = live?.authDatabaseId ? liveCopy(live, live.authDatabaseId) : testCopy;
  return {
    ...copy.settings,
    worker: {
      name: copy.name,
      compatibilityDate: "2026-10-20",
      compatibilityFlags: ["nodejs_compat"],
      // A custom entry, so the Durable Object class is exported beside Start's handler.
      entrypoint: "./src/server.ts",
      observability: { enabled: true },
      // Its only address, in a zone whose rule limits sign-in attempts: a workers.dev one
      // would go around it (docs/operations/deploy.md).
      domains: [copy.domain],
      workersDev: false,
      previewUrls: false,
      // One SQLite-backed object per organization, holding all its data (ADR-0001).
      exports: {
        Organization: exports.durableObject({ storage: "sqlite" }),
      },
      env: {
        ORGANIZATION: bindings.durableObject({ worker: copy.name, exportName: "Organization" }),
        // Better Auth's users, accounts and sessions (src/server/auth.ts), with the
        // migrations `pnpm auth:generate` writes to src/server/auth-migrations.
        // Locally `pnpm auth:migrate` applies them.
        AUTH_DB: bindings.d1(copy.authDatabase),
        // The photos, files and voice notes of the conversations, each under its
        // organization's id (src/server/media-store.ts).
        MEDIA: bindings.r2(copy.media),
        ...secrets,
      },
    },
  };
});

import { bindings, defineConfig, exports } from "cf/config";

/**
 * `AUTH_DB`'s database: `cf d1` names one by its id alone (`pnpm auth:migrate`).
 * A made-up id, which only names the local database: nothing is deployed yet, and
 * the first deploy replaces it with the real one's.
 */
export const authDatabaseId = "00000000-0000-4000-8000-000000000000";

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
 * Lets `pnpm setup:organization` create an organization. A deployed Worker is given it only
 * while a setup is pending (docs/operations/deploy.md), so the build does not require it;
 * locally a name reaches the Worker only when declared.
 */
const localOnly = { SETUP_SECRET: bindings.secret() };

/** The Worker: its build and the Workers tests read this file. */
export default defineConfig(({ mode }) => {
  // The Workers tests (the `test` mode) declare no secret: each test sets what it
  // needs, and nothing in a developer's `.env` reaches them.
  const local = mode === "development" ? localOnly : {};
  const secrets = mode === "test" ? {} : { ...required, ...local };
  return {
    worker: {
      name: "clockwerk",
      compatibilityDate: "2026-10-20",
      compatibilityFlags: ["nodejs_compat"],
      // A custom entry, so the Durable Object class is exported beside Start's handler.
      entrypoint: "./src/server.ts",
      observability: { enabled: true },
      // Its only address, in a zone whose rule limits sign-in attempts: a workers.dev one
      // would go around it (docs/operations/deploy.md).
      domains: ["clockwerk.underthing.dev"],
      workersDev: false,
      previewUrls: false,
      // One SQLite-backed object per organization, holding all its data (ADR-0001).
      exports: {
        Organization: exports.durableObject({ storage: "sqlite" }),
      },
      env: {
        ORGANIZATION: bindings.durableObject({ worker: "clockwerk", exportName: "Organization" }),
        // Better Auth's users, accounts and sessions (src/server/auth.ts), with the
        // migrations `pnpm auth:generate` writes to src/server/auth-migrations.
        // Locally `pnpm auth:migrate` applies them.
        AUTH_DB: bindings.d1({ id: authDatabaseId, name: "clockwerk-auth" }),
        // The photos, files and voice notes of the conversations, each under its
        // organization's id (src/server/media-store.ts).
        MEDIA: bindings.r2({ name: "clockwerk-media" }),
        ...secrets,
      },
    },
  };
});

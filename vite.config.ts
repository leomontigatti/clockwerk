import { cloudflare } from "@cloudflare/vite-plugin";
import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig } from "vite-plus";
import type { Plugin } from "vite-plus";

import {
  copiedUiFiles,
  copiedUiRules,
  ruleSourceFiles,
  ruleSourceRules,
  sharedRules,
  testFiles,
  testRules,
  uiRules,
  untypedFiles,
  untypedRules,
} from "./scripts/lint-rules.ts";
import { productionBuild } from "./scripts/production-build.ts";
import typeAssertionAllowlist from "./scripts/type-assertion-allowlist.json" with { type: "json" };
import { devPort } from "./scripts/worktree-port.ts";

// A worktree's `.env.local` (`scripts/worktree-port.ts`) holds its own PORT. Strict, so
// a port another server holds fails loudly instead of drifting to the next one.
const port = devPort(process.cwd());

// Set by the browser suite (playwright.config.ts) to the folder of its own local
// data. Its server also reads no `.env`, whose auth secret would change the sign-in.
const e2eState = process.env.CLOCKWERK_E2E_STATE;

const generated = [
  "src/routeTree.gen.ts",
  "src/organization/migrations/**",
  "src/server/auth-migrations/**",
  "worker-configuration.d.ts",
];
// Agent guides copied from dependencies (`skills-lock.json`), and Claude Code's links
// to them: theirs, kept as published.
const vendoredSkills = [".agents/skills/**", ".claude/skills/**"];

const effectImports = {
  name: "react",
  importNames: ["useEffect", "useLayoutEffect", "useInsertionEffect", "default"],
  message:
    "An effect hides a transition: put it in an event handler, in derived state, in a loader, or in a named hook in src/hooks (docs/agents/coding-standards.md#react).",
};
// The organization's data is reached only through the object's methods: outside the
// object, nothing imports its database, its schema or drizzle, by alias or relative path.
const objectStorageMessage =
  "The organization's data is read and written only by the object's methods: a route, a server function or a component calls one through withOrganization() (src/server/with-organization.ts), and never imports the object's database, its schema or drizzle (docs/agents/coding-standards.md#clockwerk-rules).";
const objectTables = [
  "**/organization/database",
  "**/organization/database.*",
  "**/organization/*schema*",
  "**/organization/migrations/*",
];
const objectStorageImports = {
  group: ["drizzle-orm", "drizzle-orm/*", ...objectTables],
  message: objectStorageMessage,
};
const objectTableImports = { group: objectTables, message: objectStorageMessage };
// Where a network call belongs, for the ban on the global `fetch` below.
const fetchBan =
  "A network call goes through the module that owns its boundary, which tests inject a fetcher into. A new external service gets a module of its own, added to this rule's override in vite.config.ts.";
const fetchProperties = ["globalThis", "window", "self"].map((object) => ({
  object,
  property: "fetch",
  message: fetchBan,
}));

// The organization object's migrations are `.sql` files its generated index
// imports (`src/organization/migrations/migrations.js`): each loads as its text.
const sqlAsText: Plugin = {
  name: "clockwerk:sql-as-text",
  transform(code, id) {
    return id.endsWith(".sql")
      ? { code: `export default ${JSON.stringify(code)};`, map: null }
      : null;
  },
};

/** The Workers tests' timeout, above Vitest's 5 s: each file starts a workerd of its own. */
const workersTestTimeout = 15_000;

const testAuthMigrations = await readD1Migrations("./src/server/auth-migrations");

/**
 * The Workers runtime of the organization object's tests: each test file gets
 * real SQLite storage of its own.
 */
function workersRuntime() {
  return [
    sqlAsText,
    cloudflareTest({
      main: "./src/organization/test-worker.ts",
      // The Worker as cloudflare.config.ts declares it, in its `test` mode.
      config: true,
      remoteBindings: false,
      // Better Auth's migrations, which a test applies to `AUTH_DB`
      // (`src/test-support/better-auth.ts`).
      miniflare: { bindings: { TEST_AUTH_MIGRATIONS: testAuthMigrations } },
    }),
  ];
}

// The modules that own a system boundary, the only ones a test mocks. A screen's test has
// no server: its server functions are the network, with the modules they pull in from the
// Worker's runtime, and the page's load, its styles and the recorder are the browser's.
const boundaryModules = {
  modules: [
    "#/lib/session-change.ts",
    "#/lib/voice-note.ts",
    "#/server/account.functions.ts",
    "#/server/customers.functions.ts",
    "#/server/grimstroke.functions.ts",
    "#/server/inbox.functions.ts",
    "#/server/media-store.ts",
    "#/server/quotes.functions.ts",
    "#/server/sign-in.functions.ts",
    "#/server/with-organization.ts",
    "#/styles.css?url",
  ],
};

export default defineConfig({
  resolve: { tsconfigPaths: true },
  envDir: e2eState === undefined ? undefined : false,
  server: { port, strictPort: true },
  // No app plugins under Vitest: the Worker and Start only serve and build, and
  // in a test run they warn on every file and keep the process from exiting.
  // The Worker runs in workerd (Miniflare in dev), its `ssr` environment.
  plugins: process.env.VITEST
    ? []
    : [
        productionBuild(),
        sqlAsText,
        cloudflare({
          viteEnvironment: { name: "ssr" },
          remoteBindings: false,
          persistState: e2eState === undefined ? true : { path: e2eState },
        }),
        tailwindcss(),
        tanstackStart(),
        viteReact(),
      ],

  lint: {
    ignorePatterns: ["dist/**", ".cloudflare/**", ".tanstack/**", ...vendoredSkills, ...generated],
    plugins: ["react", "import", "typescript", "unicorn", "oxc", "promise", "jsx-a11y", "vitest"],
    categories: { correctness: "off" },
    jsPlugins: [
      "./scripts/oxlint-object-plugin.mjs",
      "./scripts/oxlint-tests-plugin.mjs",
      "./scripts/oxlint-ui-rules.mjs",
      "@nkzw/oxlint-config/quality/index.js",
    ],
    options: { typeAware: true, typeCheck: true, reportUnusedDisableDirectives: "error" },
    rules: {
      ...sharedRules,
      ...uiRules,
      "no-restricted-imports": [
        "error",
        { paths: [effectImports], patterns: [objectStorageImports] },
      ],
      // The assistant sees only UI SDK's parts, and so does the test that every control
      // has a name (src/control-names.test.tsx).
      "react/forbid-elements": [
        "error",
        {
          forbid: ["button", "input", "select", "textarea"].map((element) => ({
            element,
            message: "use the UI SDK component in src/components/ui/",
          })),
        },
      ],
      "no-restricted-globals": ["error", { name: "fetch", message: fetchBan }],
      "no-restricted-properties": ["error", ...fetchProperties],
    },
    overrides: [
      {
        // shadcn.io's components, copied in and kept close to its own code, so that a new
        // version can be read against ours (docs/adr/0001-mirana-stack-with-ui-sdk.md). They
        // hand plain elements to UI SDK's parts, and hold their own effects and assertions.
        files: ["src/components/ui/**"],
        rules: {
          "react/forbid-elements": "off",
          "no-restricted-imports": ["error", { patterns: [objectStorageImports] }],
          "typescript/consistent-type-assertions": "off",
          "typescript/unbound-method": "off",
          "quality/no-unknown-returns": "off",
          "quality/no-unsafe-dictionary-type": "off",
          "quality/no-known-value-widening": "off",
          "react/set-state-in-effect": "off",
          "react/refs": "off",
          "react/immutability": "off",
          "quality/no-array-filter-map": "off",
          "react-hooks/exhaustive-deps": "off",
        },
      },
      {
        // The files a type assertion is allowed in, each for a type a library leaves
        // open (docs/agents/coding-standards.md#type-assertions).
        files: [
          ...Object.keys(typeAssertionAllowlist.sharedUtilities),
          ...Object.keys(typeAssertionAllowlist.files),
        ],
        rules: { "typescript/consistent-type-assertions": "off" },
      },
      { files: untypedFiles, rules: untypedRules },
      { files: copiedUiFiles, rules: copiedUiRules },
      { files: ruleSourceFiles, rules: ruleSourceRules },
      {
        // The one place a date is written for a person.
        files: ["src/lib/dates.ts"],
        rules: { "ui/no-raw-date-format": "off" },
      },
      {
        // The browser submits the sign-in form, so its fields hold their own values.
        files: ["src/components/sign-in-forms.tsx"],
        rules: { "ui/no-uncontrolled-input": "off" },
      },
      {
        // The one place the app logs, and the command-line programs, whose output is
        // what they print.
        files: ["src/lib/log.ts", "scripts/**"],
        rules: { "no-console": "off" },
      },
      {
        // The modules that own a network boundary, and the operator's scripts.
        files: ["src/lib/password-sign-in.ts", "scripts/**"],
        rules: { "no-restricted-globals": "off", "no-restricted-properties": "off" },
      },
      {
        // Better Auth's own tables on D1: drizzle, but not the object's tables.
        files: ["src/server/auth.ts", "src/server/auth-schema.ts"],
        rules: {
          "no-restricted-imports": [
            "error",
            { paths: [effectImports], patterns: [objectTableImports] },
          ],
        },
      },
      {
        // Storage: the object itself, and test code, which reads rows the way the
        // object stores them.
        files: [
          "src/organization/**",
          "**/*.test.{ts,tsx}",
          "**/*.test-support.ts",
          "src/test-support/**",
        ],
        rules: { "no-restricted-imports": ["error", { paths: [effectImports] }] },
      },
      {
        // The one home of an effect: a hook with a name.
        files: ["src/hooks/**"],
        rules: { "no-restricted-imports": ["error", { patterns: [objectStorageImports] }] },
      },
      {
        // The organization object's class. The entry points that take no caller, so
        // `this.as` cannot authorize them: the setup and the dev sign-in's member list,
        // which the Worker calls before anyone signs in (src/dev/seed.ts,
        // src/server/sign-in.functions.ts); and grimstroke's, whose code or token the
        // object checks itself (src/server/grimstroke-route.ts), with the note that a file
        // it brought is stored, which the Worker leaves after that check. `alarm` is the
        // runtime's.
        files: ["src/organization/organization*.ts"],
        rules: {
          "object/authorized-methods": [
            "error",
            {
              unauthorized: [
                "setUp",
                "activeMembers",
                "pairGrimstroke",
                "expectedMedia",
                "mediaStored",
                "fetch",
                "webSocketMessage",
                "alarm",
              ],
            },
          ],
        },
      },
      {
        files: testFiles,
        rules: { ...testRules, "tests/mock-only-boundaries": ["error", boundaryModules] },
      },
      {
        // The browser suite loads a page only once it has hydrated.
        files: ["tests/e2e/**"],
        rules: { "tests/no-bare-goto": "error" },
      },
      {
        // The tests' shared support files: the mock rule, and the type rules of source code kept.
        files: ["src/test-support/**"],
        rules: { "tests/mock-only-boundaries": ["error", boundaryModules] },
      },
    ],
  },

  fmt: {
    ignorePatterns: ["pnpm-lock.yaml", ".claude/worktrees/**", ...vendoredSkills, ...generated],
    semi: true,
    trailingComma: "all",
    sortPackageJson: false,
  },

  staged: {
    "*": "vp check --fix",
  },

  test: {
    // Vitest's defaults, plus Better Auth's migrations: the tests read them from disk
    // (`testAuthMigrations`), so `--changed` cannot reach them through imports.
    forceRerunTriggers: [
      "**/package.json",
      "**/{vitest,vite}.config.*",
      "**/src/server/auth-migrations/**",
    ],
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          include: ["src/**/*.test.{ts,tsx}", "scripts/**/*.test.ts", "tests/lint/**/*.test.ts"],
          exclude: ["**/*.workers.test.ts", "node_modules/**"],
          environment: "node",
        },
      },
      {
        extends: true,
        plugins: workersRuntime(),
        test: {
          name: "workers",
          testTimeout: workersTestTimeout,
          include: ["src/**/*.workers.test.ts"],
          exclude: ["node_modules/**"],
        },
      },
    ],
  },
});

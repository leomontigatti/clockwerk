import { cloudflare } from "@cloudflare/vite-plugin";
import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig } from "vite-plus";
import type { Plugin } from "vite-plus";

import { devPort } from "./scripts/worktree-port.ts";

// A worktree's `.env.local` (`scripts/worktree-port.ts`) holds its own PORT. Strict, so
// a port another server holds fails loudly instead of drifting to the next one.
const port = devPort(process.cwd());

// Set by the browser smoke test (playwright.config.ts) to the folder of its own local
// data. Its server also reads no `.env`, whose auth secret would change the sign-in.
const smokeState = process.env.CLOCKWERK_SMOKE_STATE;

// Oxlint's correctness category, pinned rule by rule as errors: an Oxlint upgrade
// adds a rule only through this list, and no rule sits as a warning nobody reads.
// All but `unicorn/no-useless-spread`, which flags spreads that group values on purpose.
const correctness = [
  "constructor-super",
  "for-direction",
  "getter-return",
  "no-async-promise-executor",
  "no-caller",
  "no-class-assign",
  "no-compare-neg-zero",
  "no-cond-assign",
  "no-const-assign",
  "no-constant-binary-expression",
  "no-constant-condition",
  "no-control-regex",
  "no-debugger",
  "no-delete-var",
  "no-dupe-class-members",
  "no-dupe-else-if",
  "no-dupe-keys",
  "no-duplicate-case",
  "no-empty-character-class",
  "no-empty-pattern",
  "no-empty-static-block",
  "no-eval",
  "no-ex-assign",
  "no-extra-boolean-cast",
  "no-func-assign",
  "no-global-assign",
  "no-import-assign",
  "no-invalid-regexp",
  "no-irregular-whitespace",
  "no-iterator",
  "no-loss-of-precision",
  "no-misleading-character-class",
  "no-new-native-nonconstructor",
  "no-nonoctal-decimal-escape",
  "no-obj-calls",
  "no-self-assign",
  "no-setter-return",
  "no-shadow-restricted-names",
  "no-sparse-arrays",
  "no-this-before-super",
  "no-unassigned-vars",
  "no-unreachable",
  "no-unsafe-finally",
  "no-unsafe-negation",
  "no-unsafe-optional-chaining",
  "no-unused-expressions",
  "no-unused-labels",
  "no-unused-private-class-members",
  "no-unused-vars",
  "no-useless-backreference",
  "no-useless-catch",
  "no-useless-escape",
  "no-useless-rename",
  "no-with",
  "require-yield",
  "use-isnan",
  "valid-typeof",
  "import/default",
  "import/namespace",
  "react/error-boundaries",
  "react/forward-ref-uses-ref",
  "react/globals",
  "react/immutability",
  "react/incompatible-library",
  "react/jsx-key",
  "react/jsx-no-duplicate-props",
  "react/jsx-no-undef",
  "react/jsx-props-no-spread-multi",
  "react/no-children-prop",
  "react/no-danger-with-children",
  "react/no-did-mount-set-state",
  "react/no-did-update-set-state",
  "react/no-direct-mutation-state",
  "react/no-find-dom-node",
  "react/no-is-mounted",
  "react/no-render-return-value",
  "react/no-string-refs",
  "react/no-this-in-sfc",
  "react/no-unsafe",
  "react/no-will-update-set-state",
  "react/preserve-manual-memoization",
  "react/purity",
  "react/refs",
  "react/set-state-in-effect",
  "react/set-state-in-render",
  "react/static-components",
  "react/use-memo",
  "react/void-dom-elements-no-children",
  "react/void-use-memo",
  "typescript/await-thenable",
  "typescript/no-array-delete",
  "typescript/no-base-to-string",
  "typescript/no-duplicate-enum-values",
  "typescript/no-duplicate-type-constituents",
  "typescript/no-extra-non-null-assertion",
  "typescript/no-for-in-array",
  "typescript/no-implied-eval",
  "typescript/no-meaningless-void-operator",
  "typescript/no-misused-new",
  "typescript/no-misused-spread",
  "typescript/no-non-null-asserted-optional-chain",
  "typescript/no-redundant-type-constituents",
  "typescript/no-this-alias",
  "typescript/no-unnecessary-parameter-property-assignment",
  "typescript/no-unsafe-declaration-merging",
  "typescript/no-unsafe-unary-minus",
  "typescript/no-useless-default-assignment",
  "typescript/no-useless-empty-export",
  "typescript/no-wrapper-object-types",
  "typescript/prefer-as-const",
  "typescript/prefer-namespace-keyword",
  "typescript/require-array-sort-compare",
  "typescript/restrict-template-expressions",
  "typescript/triple-slash-reference",
  "typescript/unbound-method",
  "unicorn/no-await-in-promise-methods",
  "unicorn/no-empty-file",
  "unicorn/no-invalid-fetch-options",
  "unicorn/no-invalid-remove-event-listener",
  "unicorn/no-new-array",
  "unicorn/no-single-promise-in-promise-methods",
  "unicorn/no-thenable",
  "unicorn/no-unnecessary-await",
  "unicorn/no-useless-fallback-in-spread",
  "unicorn/no-useless-length-check",
  "unicorn/prefer-set-size",
  "unicorn/prefer-string-starts-ends-with",
  "oxc/bad-array-method-on-arguments",
  "oxc/bad-char-at-comparison",
  "oxc/bad-comparison-sequence",
  "oxc/bad-match-all-arg",
  "oxc/bad-min-max-func",
  "oxc/bad-object-literal-comparison",
  "oxc/bad-replace-all-arg",
  "oxc/const-comparisons",
  "oxc/double-comparisons",
  "oxc/erasing-op",
  "oxc/missing-throw",
  "oxc/number-arg-out-of-range",
  "oxc/only-used-in-recursion",
  "oxc/uninvoked-array-callback",
  "promise/no-callback-in-promise",
  "promise/no-new-statics",
  "promise/valid-params",
];

const generated = [
  "src/routeTree.gen.ts",
  "src/organization/migrations/**",
  "src/server/auth-migrations/**",
  "worker-configuration.d.ts",
];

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

export default defineConfig({
  resolve: { tsconfigPaths: true },
  envDir: smokeState === undefined ? undefined : false,
  server: { port, strictPort: true },
  // No app plugins under Vitest: the Worker and Start only serve and build, and
  // in a test run they warn on every file and keep the process from exiting.
  // The Worker runs in workerd (Miniflare in dev), its `ssr` environment.
  plugins: process.env.VITEST
    ? []
    : [
        sqlAsText,
        cloudflare({
          viteEnvironment: { name: "ssr" },
          remoteBindings: false,
          persistState: smokeState === undefined ? true : { path: smokeState },
        }),
        tailwindcss(),
        tanstackStart(),
        viteReact(),
      ],

  lint: {
    ignorePatterns: ["dist/**", ".cloudflare/**", ".tanstack/**", ...generated],
    plugins: ["react", "import", "typescript", "unicorn", "oxc", "promise", "jsx-a11y", "vitest"],
    categories: { correctness: "off" },
    jsPlugins: ["./scripts/oxlint-object-plugin.mjs", "@nkzw/oxlint-config/quality/index.js"],
    options: { typeAware: true, typeCheck: true, reportUnusedDisableDirectives: "error" },
    rules: {
      ...Object.fromEntries(correctness.map((rule) => [rule, "error" as const])),
      "quality/no-unknown-returns": "error",
      "quality/no-widen-then-assert": "error",
      "quality/no-chained-type-assertions": "error",
      "quality/no-object-parameters": "error",
      "quality/no-reduce-accumulator-copy": "error",
      "quality/no-reflect-apply": "error",
      "quality/no-reflect-get": "error",
      "quality/no-unknown-type-aliases": "error",
      "oxc/no-accumulating-spread": "error",
      "quality/no-unsafe-dictionary-type": "error",
      "quality/no-known-value-widening": "error",
      "quality/no-array-filter-map": "error",
      "quality/no-conditional-empty-object-spread": "error",
      "object/no-await-in-transaction": "error",
      "no-restricted-imports": [
        "error",
        { paths: [effectImports], patterns: [objectStorageImports] },
      ],
      "typescript/consistent-type-assertions": ["error", { assertionStyle: "never" }],
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "error",
      "import/no-cycle": "error",
      "typescript/no-floating-promises": ["error", { checkThenables: true }],
      "typescript/no-misused-promises": ["error", { checksVoidReturn: { attributes: false } }],
      "typescript/no-unsafe-argument": "error",
      "typescript/no-unsafe-assignment": "error",
      "typescript/no-unsafe-call": "error",
      "typescript/no-unsafe-member-access": "error",
      "typescript/no-unsafe-return": "error",
      "typescript/no-unnecessary-type-assertion": "error",
      "typescript/no-non-null-assertion": "error",
      "typescript/ban-ts-comment": "error",
      "unicorn/no-abusive-eslint-disable": "error",
      // TanStack Router's redirect and not-found are thrown, as its loaders expect.
      "typescript/only-throw-error": [
        "error",
        {
          allow: [
            {
              from: "package",
              package: "@tanstack/router-core",
              name: ["Redirect", "NotFoundError"],
            },
          ],
        },
      ],
      "preserve-caught-error": "error",
      "no-empty": "error",
      "no-promise-executor-return": "error",
      "prefer-promise-reject-errors": "error",
      "no-warning-comments": "error",
      "typescript/switch-exhaustiveness-check": [
        "error",
        { allowDefaultCaseForExhaustiveSwitch: true, considerDefaultExhaustiveForUnions: false },
      ],
      "no-console": "error",
      "array-callback-return": "error",
      "no-case-declarations": "error",
      "no-extra-bind": "error",
      "no-fallthrough": "error",
      "no-new-wrappers": "error",
      "no-self-compare": "error",
      "no-unexpected-multiline": "error",
      "no-useless-assignment": "error",
      "no-var": "error",
      "prefer-const": "error",
      "import/no-self-import": "error",
      "oxc/approx-constant": "error",
      "oxc/bad-bitwise-operator": "error",
      "oxc/misrefactored-assign-op": "error",
      "promise/no-multiple-resolved": "error",
      "promise/no-return-in-finally": "error",
      "react/checked-requires-onchange-or-readonly": "error",
      "react/jsx-no-comment-textnodes": "error",
      "react/jsx-no-script-url": "error",
      "react/jsx-no-target-blank": "error",
      "react/no-unknown-property": "error",
      "typescript/no-explicit-any": "error",
      "typescript/no-non-null-asserted-nullish-coalescing": "error",
      "typescript/no-unnecessary-type-constraint": "error",
      "typescript/no-unsafe-function-type": "error",
      "typescript/use-unknown-in-catch-callback-variable": "error",
      "unicorn/no-useless-promise-resolve-reject": "error",
      "no-prototype-builtins": "error",
      "prefer-object-has-own": "error",
      "no-array-constructor": "error",
      "no-regex-spaces": "error",
      "typescript/no-import-type-side-effects": "error",
      "typescript/no-require-imports": "error",
      "import/export": "error",
      "react/button-has-type": "error",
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
      "react/unsupported-syntax": "error",
      "jsx-a11y/alt-text": "error",
      "typescript/return-await": ["error", "error-handling-correctness-only"],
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
        files: ["src/server/with-organization.ts", "scripts/dev-stop.ts"],
        rules: { "typescript/consistent-type-assertions": "off" },
      },
      {
        // JavaScript declares no types, so the type-aware checks read each value as `any`.
        files: ["**/*.{js,jsx,mjs,cjs}"],
        rules: {
          "typescript/no-unsafe-argument": "off",
          "typescript/no-unsafe-assignment": "off",
          "typescript/no-unsafe-call": "off",
          "typescript/no-unsafe-member-access": "off",
          "typescript/no-unsafe-return": "off",
        },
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
        // it brought is stored, which the Worker leaves after that check.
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
              ],
            },
          ],
        },
      },
      {
        files: ["**/*.test.{ts,tsx}", "**/*.test-support.ts"],
        rules: {
          "object/authorized-methods": "off",
          "vitest/require-awaited-expect-poll": "error",
          // Matchers such as `expect.any` are typed `any`.
          "typescript/no-unsafe-argument": "off",
          "typescript/no-unsafe-assignment": "off",
          "typescript/no-unsafe-member-access": "off",
          "typescript/no-non-null-assertion": "off",
        },
      },
    ],
  },

  fmt: {
    ignorePatterns: ["pnpm-lock.yaml", ".claude/worktrees/**", ...generated],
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

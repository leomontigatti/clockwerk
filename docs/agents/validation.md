# Validation

What a session runs before it commits. CI is the merge gate.

## Before committing

With `origin/main` fetched:

```sh
pnpm check             # formatting, lint and types; `pnpm check:fix` writes what it can
pnpm check:pre-push    # worker types, frozen migrations, and the tests the change reaches
pnpm build
python3 -I ~/.agents/workflow/skills/domain-modeling/scripts/anchors.py   # ADR anchors and glossary terms are in the code
```

Never pipe `pnpm check` into `tail` or `head`: it hides the failure. The pre-commit hook also runs
gitleaks, fallow and the whole-tree checks (`check:comment-language`, `check:labels`,
`check:file-tokens`, `check:type-assertions`); never commit with `--no-verify`.

Run Vitest, builds and the browser suite through their `pnpm` scripts, never `vp test`, `vp build` or
`playwright test`: they queue on one machine-wide lock (`scripts/test-lock.sh`), so sessions do not
starve each other, and each starts only with enough memory free. One that has waited 15 minutes exits
75 without running: run it again.

## As you go

```sh
pnpm typecheck
pnpm test:unit <path>       # or `pnpm test:workers <path>`
pnpm test:e2e               # after a change to sign-in, the app shell or `/whatsapp`; CI always runs it
```

- `*.workers.test.ts` runs in workerd, each file on SQLite storage of its own.
- Every other test runs in Node; one that renders a screen opens with `// @vitest-environment jsdom`
  and imports `src/test-support/jsdom.ts` first. `tests/lint/` tests the repository's own lint rules
  (`scripts/oxlint-*-plugin.mjs`) through `vp lint`.
- `pnpm test:e2e` (`tests/e2e/`, `playwright.config.ts`) is the one test in a browser: it signs in
  and pairs the fake grimstroke, on the production build and local data of its own, in the
  headless Chromium this version of Playwright pins, which it installs when missing. Any uncaught or console error fails it. It stays one path: a screen's states and copy have
  cheaper tests. A failure leaves a trace in `test-results/e2e/`.

## Hooks inside the session

Claude Code and Codex both run `.agents/hooks/`: each edited file is formatted, and a turn cannot end
while lint, types or fallow fail. `SKIP_STOP_CHECKS=1` turns the second off for local work.

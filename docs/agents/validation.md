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
gitleaks and fallow; never commit with `--no-verify`.

Run Vitest through the `pnpm test:*` scripts, never `vp test`: they queue on one machine-wide lock
(`scripts/test-lock.sh`), so sessions do not starve each other's Workers tests.

## As you go

```sh
pnpm typecheck
pnpm test:unit <path>       # or `pnpm test:workers <path>`
```

- `*.workers.test.ts` runs in workerd, each file on SQLite storage of its own.
- Every other test runs in Node; one that renders a screen opens with `// @vitest-environment jsdom`
  and imports `src/test-support/jsdom.ts` first. `tests/lint/` tests the repository's own lint rules
  (`scripts/oxlint-object-plugin.mjs`) through `vp lint`.

## Hooks inside the session

Claude Code and Codex both run `.agents/hooks/`: each edited file is formatted, and a turn cannot end
while lint, types or fallow fail. `SKIP_STOP_CHECKS=1` turns the second off for local work.

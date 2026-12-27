# Dependency updates

A weekly T3 Labs workflow moves the npm packages. Dependabot moves only
the action pins (`.github/dependabot.yml`): any other bump can need an edit beside it (an override,
a code fix), which Dependabot cannot write. This file is the run's procedure; the
workflow only orders it, and its agents' briefs point here.

Four kinds of PR come out of a run:

- **The week's PR**: every minor and patch update. The agent merges it, by the shared merge
  grant the root `AGENTS.md` names, within the limits of step 11.
- **UI SDK's PR**: `@ui-sdk/core` and `@ui-sdk/react`, a beta where any version can break. The owner
  merges it.
- **stack's PR**: a release of stack that brings more than minor and patch versions. The owner merges
  it.
- **A major's PR**, one per npm package. The agent merges it when the shared merge grant allows,
  which it never does for a package of § Kept for the owner; the owner merges the rest.

A **major** here is a higher first number, or, on `0.x`, a higher second one. **Old enough** is
published at least three days ago, the window `minimumReleaseAge` (`pnpm-workspace.yaml`) sets for
npm; the run never adds a `minimumReleaseAgeExclude` entry. A version too new waits for next week.

## Shared versions

The packages `versions.json` of [leomontigatti/stack](https://github.com/leomontigatti/stack) lists
are shared with the sibling projects, and so are Node, pnpm, the Vite+ overrides, and the gitleaks,
actionlint and zizmor CI runs. They move only by a release of stack, never here: `pnpm check:stack`
fails on a version that differs. The run moves this project to the newest release, and leaves
releasing stack to its own repository. A shared package that breaks here stays at its old version
as an exception in `stack.json`, with what breaks and the issue opened for the fix.

## Copied guides

Four agent guides are copies of the ones our dependencies ship, kept as published, so every check
skips them: `react-router` and `router-query` (`@tanstack/react-router`), `react-start`
(`@tanstack/react-start`) and `fallow`. Where one disagrees with this repository's docs, the docs
win. The `skills` CLI writes them to `.agents/skills/`, links them in `.claude/skills/` and records
them in `skills-lock.json`. A copy does not follow its package: each PR that moves one copies them
again, by step 5 of § The week's PR. To add one:
`DISABLE_TELEMETRY=1 pnpm exec skills add ./node_modules/<package> -s <skill> -a codex -a claude-code -y`.

## What a check is

The files that decide what may merge: everything under `.github/`, `.vite-hooks/` and `scripts/`, the
`scripts` of `package.json`, `stack.json`, and the settings of the checks (`vite.config.ts`,
`playwright.config.ts`, `tsconfig.json`, `tsconfig.base.json`, `.fallowrc.json`,
`.gitleaks.toml`, `update` and `audit` in `pnpm-workspace.yaml`). The week's PR changes none of them,
with three exceptions: the stack pin in the workflows, by step 1; an exception of `stack.json` that step 2
drops; and an `update.ignoreDeps` entry that holds a package back, by step 7.

## Every PR of a run

No agent of the run calls the `implement` skill as a whole: the steps below take its place.

- **Start from `origin/main`**: `git fetch origin && git merge --ff-only origin/main`, then
  `pnpm install --frozen-lockfile`. The worktree T3 makes can start a commit behind.
- **Validate the whole tree**, since a bump reaches every suite, one command at a time (the build and
  the worker-types check write the same generated file): `pnpm check:stack`, `pnpm check`,
  `pnpm check:worker-types`, `pnpm test:unit` and `pnpm test:workers` with no paths, `pnpm build`,
  `pnpm test:e2e`, `pnpm check:dependency-audit`, `pnpm check:fallow` and `pnpm check:dupes`.
- **A fix is code like any other**, held to [coding-standards.md](coding-standards.md). One that
  edits or deletes a test on `main` needs the owner's label, so in the week's PR it is a reason to
  hold the package back.
- **Review** by the tier `review.py tier` prints, as the `implement` skill's step 5 says, and write
  the body with the `pr` skill.

## The week's PR

1. **Move to the newest release of stack**, when it is newer than the one the workflows pin:
   `gh release list -R leomontigatti/stack` lists them, and
   `gh api repos/leomontigatti/stack/compare/<pinned>...<release>` what changed in between. When that
   is `versions.json` alone, and no shared version moves by a major, run
   `pnpm stack:sync --to <release>` and `pnpm install`. Otherwise leave stack where it is: the release
   waits for § stack's PR. Name it in the result, or the open PR that already moves stack to it.
2. **Retry each exception** in `stack.json`: remove it, sync, and run what its reason says broke.
   One that still breaks goes back, and so does one whose removal moves what it excepts (a package,
   an override, a tool) by a major: name it in the result, since that move is the owner's.
3. **Update the rest within each range**: `pnpm update`. It moves this project's own caret ranges and
   the transitive dependencies, and never crosses a major. The shared packages are exact, so it
   leaves them.
4. **Move this project's own exact pins**: each dependency `package.json` pins to an exact version,
   except the shared ones, UI SDK and any package in `update.ignoreDeps`. Name the range that stays
   inside the major, `<package>@<major>`, or `<package>@0.<minor>` on `0.x`:
   `pnpm update <package>@<range>` resolves the newest version old enough,
   `pnpm list --depth 0 --json` prints it, and `pnpm add -E <package>@<version>` (`-D` for a dev
   dependency) writes it back exact.
5. **Regenerate what follows a package**:
   - the runtime types, with `pnpm types:generate`, when `cf` or a `@cloudflare/*` package moved:
     they follow the workerd those bring;
   - the copied guides (§ Copied guides), always, with
     `DISABLE_TELEMETRY=1 pnpm exec skills experimental_install --force --no-frozen-lockfile -a codex -a claude-code`.
     It copies every entry of `skills-lock.json` again from `node_modules`; one whose package did
     not move comes out unchanged. Read the diff of each that changed: it is instructions agents
     will follow here.
6. **Leave new skill grants denied.** When `pnpm permissions list` shows a package asking to provide
   skills that `permissions` in `pnpm-workspace.yaml` does not name, add a `skills: false` entry for
   it and name it in the PR.
7. **Validate. Fix what breaks, or hold the package back**: return it to its old version and add it
   to `update.ignoreDeps`, which `pnpm update` skips, under a comment naming what breaks and the
   issue opened for the fix. A package whose fix needs a change to a check is held back too.
   Either way, step 5 runs again.
   When a shared package breaks, in step 1's install or later, the release of stack step 1 moved to
   goes back whole instead: each exception step 2 dropped comes back first, with the version or file
   it held, then `pnpm stack:sync --to <the old one>`, `pnpm install` and step 5 again, the runtime
   types always. The
   release waits for § stack's PR like one step 1 left.
8. **Audit the whole tree**: `pnpm audit --audit-level high`. `check:dependency-audit` fails only on
   what a branch adds, and Dependabot alerts are off, so nothing else reports an advisory against a
   package already on `main`. For each one still open, name the package, its path
   (`pnpm why <package>`) and whether it reaches the Worker or only the tooling; one that reaches
   the Worker also gets an issue, if none tracks it. Adding an `overrides` or `audit.ignore` entry
   for it is the owner's.
9. **List what waits outside this PR.**
   - **Majors**: in `pnpm outdated --format json`, each package whose `latest` is a major above
     `current`. A shared one is stack's to move: leave it out. Any other that no open issue tracks gets an issue
     ([issue-tracker.md](issue-tracker.md)) titled `Update <package> to <version>`, linking its
     release notes. Leave out UI SDK, and a package in `update.ignoreDeps`, which has its own issue.
   - **UI SDK**: the newest version old enough that both packages have, by
     `pnpm view @ui-sdk/react time --json` and the same for `@ui-sdk/core`. It waits when it is
     newer than the pinned one and no open PR moves UI SDK; name an open one in the result.
10. **Open the PR** titled `build(deps): update the dependencies for the week of <date>`, or none
    when `git diff --merge-base origin/main` is empty after step 9. Above `## Review`, list the packages that moved (from, to), the release of stack,
    what was held back, the skill grants denied, each copied guide that changed with any
    new or widened instruction in it, the audit's findings, and the majors waiting with
    their issues. An earlier week's PR still open is replaced: carry over what its review or the
    owner left on it, then close it with a comment linking the new one.
11. **Babysit and merge it** with the `babysit-pr` skill, once it meets every condition of
    the shared merge grant the root `AGENTS.md` names, and these limits: it holds only minor and patch
    updates (on `0.x`, only patch) and no UI SDK, the review left no open finding or **ask**, and it
    merges clean. Read `git diff origin/main...HEAD` on the head you merge: a
    change to a check, outside the three exceptions of § What a check is, leaves the merge to the
    owner, and so does a major of any version: a dependency of `package.json`, an override in
    `pnpm-workspace.yaml`, Node or pnpm. `main`'s ruleset requires the checks by name, and a job it does not name can still fail:
    before merging, read on the PR's head commit that `ci / checks`, `ci / e2e`,
    `ci / actions-gate`, `pr-title / pr-title`, `test-edits / test-edits` and `review-record`, and any other job a workflow in `.github/workflows/` runs on
    pull requests, each reported and passed. One not reported yet is still pending. In the workflow
    this step is `babysit`'s, not `update`'s.

## stack's PR

Once the week's PR has merged, or when there was none, for a release step 1 or 7 left waiting:

1. Branch from `origin/main`, then `pnpm stack:sync --to <release>` and `pnpm install`.
2. Read the release's notes and what changed in between, and fix what breaks here. A shared file is
   never edited here: when one breaks this project, except it in `stack.json` with its reason and an
   issue. Then run steps 5 and 6 of the week's PR, on the versions that stay.
3. Validate. When a shared version moves by a major and reaches the screen, drive the flows in
   [verification.md](verification.md) § Feature map.
4. Open the PR titled `build(deps): update stack to <release>`. Above `## Review`, list the versions
   that moved, each changed check script or workflow and what it changes, the files removed, and each copied
   guide that changed with any new or widened instruction in it. When
   the tree cannot pass, open no PR: leave an issue with what breaks and where.
5. Babysit it to ready, and leave the merge to the owner.

## UI SDK's PR

After stack's PR, or when there was none:

1. Branch from `origin/main`, and `pnpm add -E @ui-sdk/core@<version> @ui-sdk/react@<version>`: both
   packages, always the same version.
2. Read the notes of every release in between, for both packages
   (`gh release view '@ui-sdk/react@<version>' -R vercel-labs/ui`), and check how this repository
   uses it (`grep -rn "@ui-sdk" src`) against the new version's docs in
   `node_modules/@ui-sdk/react/docs/` and, for what they leave open, the source at that tag in
   [vercel-labs/ui](https://github.com/vercel-labs/ui). A beta can break in a release that does not
   say so.
3. Fix what changed, then validate.
4. Drive every flow in [verification.md](verification.md) § Feature map, at both widths: no test
   checks how a component looks or moves.
5. Open the PR titled `build(deps): update UI SDK to <version>`. Above `## Review`, a
   `## Release notes` section lists each change that touches this repository (`file:line`, and the
   fix), and the flows driven. When the tree cannot pass, open no PR: leave an issue with what
   breaks and where, or comment on the one already open for UI SDK.
6. Babysit it to ready, and leave the merge to the owner.

## A major's PR

One PR per npm package, after UI SDK's, so a bad major reverts alone. A package whose issue already
links an open PR is skipped.

1. Branch from `origin/main`, and `pnpm add` the newest version of the new major old enough, with
   `-D` for a dev dependency and `-E` for an exact pin. When none is old enough, skip it until next
   week. Steps 5 and 6 of the week's PR apply here too.
2. Read every release's notes between the two versions against this repository. For each breaking
   change, find where the repository uses what changed, and fix it.
3. Validate. When the package reaches the screen, drive the flows in
   [verification.md](verification.md) § Feature map.
4. Open the PR titled `build(deps): update <package> to <version>`. Above `## Review`, a
   `## Release notes` section lists each breaking change, and where it touches this repository
   (`file:line`, and the fix) or that it does not. The body ends with `Closes #N`. When the tree
   cannot pass, open no PR: comment on the issue with what breaks and where.
5. Babysit it, and merge it when the shared merge grant allows; otherwise leave it ready for the
   owner, and say which line of the grant it fails.

## Kept for the owner

The shared merge grant lets an agent merge a major's PR, but never one that moves these by a
major. They run in production, or are the stack this project chose, so a green tree says too little.

- **Every shared version** (§ Shared versions), which moves only by a release of stack.
- **The runtime stack**: `@tanstack/react-start`, `@tanstack/react-router`,
  `@tanstack/react-router-ssr-query`, `@tanstack/router-cli`; `react`, `react-dom`,
  `@types/react`, `@types/react-dom`; `cf` and every `@cloudflare/*` package; `drizzle-orm`,
  `drizzle-kit`; `better-auth`.
- **The rest of the stack**: `vite-plus`, `vite` and `vitest` (the toolchain); `@tanstack/react-query`
  (client data); `zod`; `tailwindcss`, `@tailwindcss/vite` (the UI).
- **UI SDK**: `@ui-sdk/core`, `@ui-sdk/react`, a beta with a PR of its own (§ UI SDK's PR).

A package added to `package.json` that an ADR names as a stack choice joins the list in the same PR.

## The workflow

- **Where**: `~/.t3/workflows/clockwerk-deps.ts` on the owner's laptop, with T3's Labs → Workflows
  on. Its reviewed copy is
  [clockwerk-deps.ts.txt](../operations/t3-workflows/clockwerk-deps.ts.txt), text so that the type
  check, lint and fallow skip it. A change goes through a PR to the copy, then the copy is installed,
  and `cmp` of the two prints nothing.
- **When**: it ticks every hour while the laptop and T3 are up, and the first free tick from Friday
  09:00 local time through Sunday claims the ISO week, under the store key
  `clockwerk/deps/claimed-week`. A week missed whole is caught up by the next, since every run
  updates to the newest versions.
- **One project at a time**: ringmaster's update is due from Monday 10:00 and mirana's from
  Wednesday 09:00, on the same laptop. A tick is not free while either has a run going, or has not
  claimed the week yet; from Sunday only a run going holds it. The other two do not look at
  clockwerk's, so a run still going on Monday at 10:00 can overlap ringmaster's. When one of the two workflows is
  removed, delete its `<project>/deps/claimed-week` key (`t3 workflow store delete`), or clockwerk's
  run waits for Sunday every week.
- **Order**: `update` opens the week's PR and `babysit` merges it. `stack`, `ui-sdk`, then one
  `major-<package>` at a time, each open a PR in a worktree of its own, which its `-babysit` step
  brings to ready. A major's `-babysit` also merges it when the shared merge grant allows, and
  `major-<package>-merged` looks for that merge on GitHub before the next major starts. A week's PR
  that does not merge stops the run, since the others branch from it. One of the others that fails, a
  reported merge GitHub does not show included, does not stop the next. The result lists what moved,
  what was held back, the audit's findings, the majors merged and the PRs that wait for the owner.
- **Following a run**: `t3 workflow list` and `t3 workflow show <run>`. `t3 workflow resume <run>`
  runs a paused run's failed step again.

# Dependency updates

A weekly T3 Labs workflow moves the npm packages and the tools pinned by hand. Dependabot moves only
the action pins (`.github/dependabot.yml`): any other bump can need an edit beside it (an override,
a checksum, a code fix), which Dependabot cannot write. This file is the run's procedure; the
workflow only orders it, and its agents' briefs point here.

Three kinds of PR come out of a run:

- **The week's PR**: every minor and patch update. The agent merges it, by the exception in the root
  `AGENTS.md`.
- **UI SDK's PR**: `@ui-sdk/core` and `@ui-sdk/react`, a beta where any version can break. The owner
  merges it.
- **A major's PR**, one per npm package. The owner merges it.

A **major** here is a higher first number, or, on `0.x`, a higher second one. **Old enough** is
published at least three days ago, the window `minimumReleaseAge` (`pnpm-workspace.yaml`) sets for
npm; the run applies it to the hand pins too, and never adds a `minimumReleaseAgeExclude` entry. A
version too new waits for next week.

## Every PR of a run

No agent of the run calls the `implement` skill as a whole: the steps below take its place.

- **Start from `origin/main`**: `git fetch origin && git merge --ff-only origin/main`, then
  `pnpm install --frozen-lockfile`. The worktree T3 makes can start a commit behind.
- **Validate the whole tree**, since a bump reaches every suite, one command at a time (the build and
  the worker-types check write the same generated file): `pnpm check`,
  `pnpm check:worker-types`, `pnpm test:unit` and `pnpm test:workers` with no paths, `pnpm build`,
  `pnpm test:smoke`, `pnpm check:dependency-audit`, `pnpm check:fallow` and `pnpm check:dupes`.
- **A fix is code like any other**, held to [coding-standards.md](coding-standards.md). One that
  edits or deletes a test on `main` needs the owner's label, so in the week's PR it is a reason to
  hold the package back.
- **Review** by the tier `review.py tier` prints, as the `implement` skill's step 5 says, and write
  the body with the `pr` skill.

## The week's PR

1. **Update within each range**: `pnpm update`. It moves the caret ranges and the transitive
   dependencies, and never crosses a major.
2. **Move the exact pins**, which `pnpm update` leaves alone: each dependency `package.json` pins to
   an exact version, except UI SDK and any package in `update.ignoreDeps`. Name the range that stays
   inside the major, `<package>@<major>`, or `<package>@0.<minor>` on `0.x`:
   `pnpm update <package>@<range>` resolves the newest version old enough,
   `pnpm list --depth 0 --json` prints it, and `pnpm add -E <package>@<version>` (`-D` for a dev
   dependency) writes it back exact.
3. **Move the Vite+ overrides with `vite-plus`.** When step 1 moved it, set `vite@*` in `overrides`
   (`pnpm-workspace.yaml`) to the alias `pnpm view vite-plus@<version> dependencies.vite` prints and
   `vitest@*` to the version `pnpm exec vp toolchain vitest` prints, then `pnpm install`.
4. **Regenerate the runtime types** with `pnpm types:generate` when `cf` or a `@cloudflare/*`
   package moved: they follow the workerd those bring.
5. **Leave new skill grants denied.** When `pnpm permissions list` shows a package asking to provide
   skills that `permissions` in `pnpm-workspace.yaml` does not name, add a `skills: false` entry for
   it and name it in the PR.
6. **Move the hand pins** (§ Hand pins) to the newest release of the same major that is old enough.
7. **Validate. Fix what breaks, or hold the package back**: return it to its old version and add it
   to `update.ignoreDeps`, which `pnpm update` skips, under a comment naming what breaks and the
   issue opened for the fix. A hand pin that breaks stays at its old version, named in the PR.
8. **Audit the whole tree**: `pnpm audit --audit-level high`. `check:dependency-audit` fails only on
   what a branch adds, and Dependabot alerts are off, so nothing else reports an advisory against a
   package already on `main`. For each one still open, name the package, its path
   (`pnpm why <package>`) and whether it reaches the Worker or only the tooling; one that reaches
   the Worker also gets an issue, if none tracks it. Adding an `overrides` or `audit.ignore` entry
   for it is the owner's.
9. **List what waits outside this PR.**
   - **Majors**: in `pnpm outdated --format json`, each package whose `latest` is a major above
     `current`, and each hand pin with a newer major. One that no open issue tracks gets an issue
     ([issue-tracker.md](issue-tracker.md)) titled `Update <package> to <version>`, linking its
     release notes. Leave out UI SDK, and a package in `update.ignoreDeps`, which has its own issue.
   - **UI SDK**: the newest version old enough that both packages have, by
     `pnpm view @ui-sdk/react time --json` and the same for `@ui-sdk/core`. It waits when it is
     newer than the pinned one and no open PR moves UI SDK; name an open one in the result.
10. **Open the PR** titled `build(deps): update the dependencies for the week of <date>`, or none
    when nothing moved. Above `## Review`, list the packages and hand pins that moved (from, to),
    what was held back, the skill grants denied, the audit's findings, and the majors waiting with
    their issues. An earlier week's PR still open is replaced: carry over what its review or the
    owner left on it, then close it with a comment linking the new one.
11. **Babysit and merge it** with the `babysit-pr` skill, once it meets every condition of the
    exception in the root `AGENTS.md`. `main` has no branch protection, so GitHub refuses nothing:
    before merging, read on the PR's head commit that `checks`, `actions-gate`, `pr-title`,
    `test-edits` and `review-record`, and any other job a workflow in `.github/workflows/` runs on
    pull requests, each reported and passed. One not reported yet is still pending. In the workflow
    this step is `babysit`'s, not `update`'s.

## UI SDK's PR

Once the week's PR has merged, or when there was none:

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
   week. Steps 3 to 5 of the week's PR apply here too.
2. Read every release's notes between the two versions against this repository. For each breaking
   change, find where the repository uses what changed, and fix it.
3. Validate. When the package reaches the screen, drive the flows in
   [verification.md](verification.md) § Feature map.
4. Open the PR titled `build(deps): update <package> to <version>`. Above `## Review`, a
   `## Release notes` section lists each breaking change, and where it touches this repository
   (`file:line`, and the fix) or that it does not. The body ends with `Closes #N`. When the tree
   cannot pass, open no PR: comment on the issue with what breaks and where.
5. Babysit it to ready, and leave the merge to the owner.

## Hand pins

No package manager moves these. A new major of one gets an issue and no PR: a person bumps it.

- **gitleaks, actionlint**: the version and its checksum in `.github/workflows/ci.yml`, together.
  `gh release list -R gitleaks/gitleaks --exclude-drafts --exclude-pre-releases` gives the releases
  and their dates, and the same for `rhysd/actionlint`. The checksum is the line for the asset
  `ci.yml` downloads (`linux_x64` for gitleaks, `linux_amd64` for actionlint) in the release's
  `*_checksums.txt`.
- **zizmor**: `zizmor==<version>` in `ci.yml`. `https://pypi.org/pypi/zizmor/json` gives each
  release's `upload_time`; its keys are not in version order.
- **Node**: `.nvmrc`, and the same version in `engines.node` (`package.json`), which keeps its
  caret. `https://nodejs.org/dist/index.json` gives the releases and their dates.
- **pnpm**: `packageManager` in `package.json`, then `pnpm install`. `pnpm view pnpm time --json`
  gives the releases and their dates.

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
- **Order**: `update` opens the week's PR and `babysit` merges it. `ui-sdk`, then one
  `major-<package>` at a time, each open a PR in a worktree of its own, which its `-babysit` step
  brings to ready. A week's PR that does not merge stops the run, since the others branch from it;
  one of the others that fails does not stop the next. The result lists what moved, what was held
  back, the audit's findings and the PRs that wait for the owner.
- **Following a run**: `t3 workflow list` and `t3 workflow show <run>`. `t3 workflow resume <run>`
  runs a paused run's failed step again.

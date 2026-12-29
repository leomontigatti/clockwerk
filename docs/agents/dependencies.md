# This project's dependencies

What [dependency-updates.md](dependency-updates.md), the procedure every project on stack shares,
leaves to this one.

## Kept for the owner

- **UI SDK**: `@ui-sdk/core`, `@ui-sdk/react` (§ PRs of their own).

## PRs of their own

### UI SDK

`@ui-sdk/core` and `@ui-sdk/react` move together, always at the same version, which stack's
`versions.json` sets for every project. They are a beta, where any version can break, so the weekly
run leaves them alone and every move is the owner's to merge.

1. In a checkout of stack, set both to the newest version old enough that both have. Here, branch from
   `origin/main`, then `STACK_DIR=<that checkout> pnpm stack:sync` and `pnpm install`.
2. Read the notes of every release in between, for both packages
   (`gh release view '@ui-sdk/react@<version>' -R vercel-labs/ui`), and check how this repository
   uses it (`grep -rn "@ui-sdk" src`) against the new version's docs in
   `node_modules/@ui-sdk/react/docs/` and, for what they leave open, the source at that tag in
   [vercel-labs/ui](https://github.com/vercel-labs/ui). A beta can break in a release that does not
   say so.
3. Fix what changed, a shared component in stack, then validate with `STACK_DIR` set.
4. Drive every flow in [verification.md](verification.md) § Feature map, at both widths: no test
   checks how a component looks or moves.
5. Open stack's PR first. Once the owner has released it, `pnpm stack:sync --to <release>` here, copy
   the `ui-sdk` guide again (dependency-updates.md § Copied guides), and open the PR titled
   `build(deps): update UI SDK to <version>`. Above `## Review`, a
   `## Release notes` section lists each change that touches this repository (`file:line`, and the
   fix), and the flows driven. When the tree cannot pass, open no PR: leave an issue with what
   breaks and where, or comment on the one already open for UI SDK.
6. Babysit it to ready, and leave the merge to the owner.

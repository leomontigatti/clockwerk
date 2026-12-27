# Coding standards

Lint holds most of these; the rest are for the reader.

## Code language

Spanish, as spoken in Argentina, for anything staff read, URLs included. English for everything else:
code, comments, docs, commits and issues. Identifiers come from [GLOSSARY.md](../../GLOSSARY.md).
A thrown `Error` is in English; what a person reads is a result the screen turns into copy.

## Testing

Test behaviour through public interfaces, and name the bug each test catches. The seam for an
organization's data is the object's method, on real storage (`*.workers.test.ts`). Mock only at the
edge of the system: a network, a clock. A module may be mocked only when `boundaryModules` in
`vite.config.ts` lists it (`tests/mock-only-boundaries`): add one there only when it owns such an edge.

A test that waits for something the code does awaits a promise resolved on the event, never a timer
polled in a loop (`tests/no-sleep-poll`). A browser spec loads a page with `visit`
(`tests/e2e/visit.test-support.ts`), never `page.goto` (`tests/no-bare-goto`): a click before React
hydrates is lost.

What a screen looks like is checked in a browser, not asserted ([verification.md](verification.md)).

### Test support files

`<name>.test-support.ts` beside the code it builds for, or `src/test-support/` when modules share it.

### Tests on main

A PR never deletes or weakens a test that is on `main`: `pnpm check:test-edits`. The override is the
`allow-test-edits` label, which only the owner adds.

### Shared files

The files under `files/` in [stack](https://github.com/leomontigatti/stack), most of `scripts/` and
its tests among them, are copies, and `pnpm check:stack` fails on one edited here. Change it, or
delete a low-signal test of it, in stack. A test audit leaves them out.

## Type assertions

`value as T` is banned: narrow, or parse with Zod where data comes in. The files allowed one are listed
in `scripts/type-assertion-allowlist.json`, each with its count. `as const` stays.

The list only falls: `pnpm check:type-assertions` fails on a count that differs from its entry, and on an
entry that is new or higher than on `origin/main`. To lower one, remove the assertions and run
`pnpm check:type-assertions --write` in the same change.

## Size and language

- A source file under `src/` stays below about 5,500 tokens (22 KB), and `AGENTS.md`, `GLOSSARY.md` and
  each `docs/agents/*.md` below 20,000 bytes: `pnpm check:file-tokens`. Split at a module boundary.
- Comments, docs, test names and thrown errors are English. Spanish appears there only as data: the
  copy in double quotes in code, in backticks in markdown. `pnpm check:comment-language`.

What each check leaves out here is in `scripts/checks.json`, with the reason.

## Errors and logs

A service that can refuse returns `{ ok: true, … }` or `{ ok: false, reason }`. Log only through
`src/lib/log.ts`, and never customer data: ids, counts, codes, and an error by its class.

## clockwerk rules

- **The organization's object is the boundary.** A server function reaches data only through
  `withOrganization()`, which takes the organization and the caller from the verified session. Three
  exceptions have no session: the dev sign-in, which seeds the dev organization; the setup of a new
  organization (`src/server/organization-setup.ts`), behind its own secret; and grimstroke
  (`src/server/grimstroke-route.ts`), whose address names the organization and whose code or token
  the object checks (`src/organization/grimstroke.ts`).
- **The object authorizes every call** from its own member table: a public method is one
  `return this.as(caller, requirement, (acting) => …)`. The exceptions are named in `vite.config.ts`.
- **Checks and writes are synchronous**, in one `database.transaction`, so nothing comes between them.
- **A migration on `main` is never edited**: `pnpm check:migrations`.
- **A network call goes through the module that owns it**, which takes a fetcher its tests replace.

## Components

- **A control is a UI SDK component** from `src/components/ui/`: the assistant sees no
  other, and lint refuses a plain `<button>`, `<input>`, `<select>` or `<textarea>`. A link is a
  `Button` with the `Link` in `render`; where another part gives the look (`Item`,
  `SidebarMenuButton`, `AttachmentTrigger`), it is UI SDK's bare `Button` inside that part's `render`.
- **`src/components/ui/` holds shadcn.io's components**, copied in (ADR-0001). Look there first,
  then on [shadcn.io](https://www.shadcn.io/llms.txt), before styling a part yourself. Compose
  them in `src/components/`; edit a copy only for its Spanish labels, its tones or a fix.
- **Adding or updating one**: `pnpm dlx shadcn@latest add "https://www.shadcn.io/r/<name>.json?token=…"`.
  The token is the owner's and secret: ask for it, and never print, write or commit it. Before you
  commit, read the diff:
  - put back our edits to any file it overwrote;
  - drop colours and keyframes it added to `src/styles.css`, unless the component uses them;
  - translate the labels it shows or gives a screen reader.
- **Every control has a name**: a `FieldLabel`, its text, or an `aria-label` when it shows only an
  icon. A new screen adds itself to `src/control-names.test.tsx`, which fails until it does.
- **UI SDK is a beta**, pinned exactly (ADR-0001). Read a component's page in
  `node_modules/@ui-sdk/react/docs/components/` before using it, and import it from its own entry.
- **What lint holds for every screen** is the `ui` rules in `scripts/oxlint-ui-rules.mjs`, a copy from
  stack: a date a person reads is written by `src/lib/dates.ts`; no em dash in copy; no key handler of our
  own; a form takes `method="post"` and `noValidate`; a dialog stays mounted and opens with `open`.
- The look is mirana's: its tokens are in `src/styles.css`.

## React

An effect lives in a named hook in `src/hooks/`, never in a component or a route.

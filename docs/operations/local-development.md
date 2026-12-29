# Local development

No keys, no account and no database server: Miniflare runs the Worker and the organization's object
on this machine.

## First run

Needs the Node version in `.nvmrc`, pnpm through Corepack, and gitleaks for the pre-commit hook (it
only warns without it; CI blocks).

```sh
pnpm install      # also installs the git hooks
pnpm dev          # http://localhost:3000, or this worktree's own port
```

`/ingresar` lists the dev organization's members (`src/dev/world.ts`): pick one to sign in. They are
seeded the first time the page loads. Local data lives in `.cloudflare/state/`; with the server
stopped, deleting that folder starts from a fresh seed.

Each worktree gets its own port, written to its `.env.local` the first time. `pnpm dev:url` prints
the address. `pnpm dev:start` runs the server detached from the shell, and `pnpm dev:stop` stops it.

## Signing in with email and password

A deployed Worker uses Better Auth, and refuses to run without `BETTER_AUTH_SECRET`. To try it here,
run `pnpm auth:migrate`, put any `BETTER_AUTH_SECRET` of 32 characters or more in `.env.local`, and
start the server. The dev members sign in with `devPassword` (`src/dev/world.ts`). There is no public
sign-up.

## Running the production build

```sh
pnpm build --mode e2e
CLOCKWERK_E2E_STATE=.cloudflare/preview-state DEV_SIGN_IN=true pnpm exec vp preview
```

This serves the built Worker with the dev sign-in, as the browser suite does. `CLOCKWERK_E2E_STATE`
gives it local data of its own and keeps it off any `.env`: an auth secret turns the dev sign-in off,
so unset one your shell exports. Only a local mode such as `e2e` declares `DEV_SIGN_IN`
(`cloudflare.config.ts`): the build `pnpm build` writes cannot take it, and without an auth secret it
refuses to serve.

## A fake grimstroke

`pnpm grimstroke:fake <address> <code>` stands in for the office computer: it pairs with a one-time
code, then stays connected until Ctrl+C. With no arguments it connects with the last pairing. An
admin finds the address and creates the code on `/whatsapp`. It brings made-up conversations
(`src/dev/sample-chats.ts`), and each contact receives, reads and answers what is sent to it. It speaks
[grimstroke's contract](https://github.com/leomontigatti/grimstroke/blob/main/docs/contract.md),
with no WhatsApp and no number behind it.

Its number starts linked. Unlink it on `/whatsapp` and link it again, and it shows a made-up QR that
changes every 20 seconds. A line typed into it says what happens next: `scan`, `expire`, `passkey`,
`fail`, `logout`, `offline`, `history` or `stop`.

## Schemas

- The organization object's: `src/organization/schema.ts`, then `pnpm organization:generate`. The
  object applies its migrations when it starts.
- Better Auth's, on D1: `src/server/auth-schema.ts`, then `pnpm auth:generate` and
  `pnpm auth:migrate`.

A migration on `main` is never edited: a change adds a new one.

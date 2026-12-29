# Verification

How a session proves a change a person can see. Skip it for tests, tooling, docs and server code
with nothing on screen.

## Launch

`pnpm dev:start` starts this worktree's server and prints its address once it answers. Sign in at
`/ingresar` as the member the screen is for
([local-development.md](../operations/local-development.md)).

## Doctor

- **Port in use**: `pnpm dev:stop` stops this worktree's own server. Another worktree's is not yours.
- **An error from a migration on start**: the branch's to fix. For a fresh seed, stop the server and
  delete this worktree's `.cloudflare/state/`.
- **Email and password instead of the member list**: an `.env` or `.env.local` holds
  `BETTER_AUTH_SECRET`.
- Otherwise read `.cloudflare/dev.log`.

## Drive

Google Chrome through `pnpm exec playwright-cli -s=<name>`: `open <url>`, `resize 1440 900`, then
`click`, `fill`, `press` and `snapshot`. Check 390 wide too. Done when the screen shows no console
error. Click only once the page has settled: before that, a form submits as a plain request.

## Evidence

A reference and an after, same screen, member and size:
`screenshot --filename=.playwright-cli/<what>-after.png`. Embed them by absolute path in the reply for
approval before the PR opens. Never commit them, and never put real data on screen.

## Prototype

The fallow gates skip a `prototype/*` branch, in the Stop hook and before a commit. Lint and types
still run.

## Cleanup

`pnpm dev:stop`, and `pnpm exec playwright-cli -s=<name> close`. Never `pkill -f`.

## Feature map

- **Sign-in and app shell** (`src/routes/ingresar.tsx`, `src/routes/_app.tsx`,
  `src/components/`): open `/conversaciones` signed out, sign in and land back on it, sign out, and
  find `/conversaciones` closed again.
- **The inbox** (`src/routes/_app/conversaciones/`, `src/components/inbox/`,
  `src/hooks/use-live-updates.ts`): with the fake grimstroke connected, open a conversation and see
  it stop being unread; look at the photo in full and play the voice note; send text, a photo or a
  PDF, and a recorded voice note, and see each go from sent to read and the contact's answer arrive
  without a reload; hide it, find it under "Ocultas" and restore it. Stop the fake, see the notice,
  and send a reply that waits; start it again and see the reply go. Recording in a script needs
  Chrome's `--use-fake-device-for-media-stream --use-fake-ui-for-media-stream`.
- **Customers and vehicles** (`src/routes/_app/clientes/`, `src/routes/_app/vehiculos/`,
  `src/components/records/`, `src/components/inbox/conversation-record.tsx`): create a customer and
  one with the same phone, and see the warning; create a vehicle from `/vehiculos` for a customer
  created on the way; search and filter both lists; edit a vehicle to make it another customer's. In
  a conversation, link a customer and unlink them, beside it when wide and under `Ver la ficha` when
  not, and go to the conversation, or link one that is nobody's, from the customer's
  `Acciones`.
- **Quotes** (`src/routes/_app/presupuestos/`, `src/components/quotes/`,
  `src/hooks/use-quote-draft.ts`): with the fake grimstroke connected, create one from
  `/presupuestos`, one from a customer's page and one beside a conversation; write its lines, reload
  and find them saved; see the message, send it, and find it in the conversation and its status on
  the quote; mark the answer and undo it; duplicate it and delete the copy. See why a quote cannot be
  sent when a price is missing, and when its customer has no conversation. Make a draft's vehicle
  another customer's and leave the draft without one. Write in the same draft from two windows, and
  see neither lose what the other wrote. Search the list by a part.
- **The office computer** (`src/routes/_app/whatsapp/`, `src/components/pair-grimstroke.tsx`,
  `src/hooks/use-grimstroke.ts`): as an admin, create a code on `/whatsapp`, pair the fake
  grimstroke with it, and see the page and the sidebar turn to connected without a reload; stop the
  fake and see both turn back. As staff, find no way to pair.

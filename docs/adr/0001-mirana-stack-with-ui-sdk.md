# ADR-0001: mirana's stack, with UI SDK in place of Base UI

Accepted, 2026-12-21.

clockwerk takes [mirana](https://github.com/leomontigatti/mirana)'s stack as it is:
TanStack Start on Cloudflare Workers, one SQLite Durable Object per
organization, Drizzle, Better Auth on D1, TanStack AI, Vite+, a Spanish UI over
English code. It departs in one place: components are built on Vercel's
[UI SDK](https://github.com/vercel-labs/ui) (`@ui-sdk/core`, `@ui-sdk/react`),
not on shadcn/ui over Base UI.

The reason is the assistant. UI SDK's `createAgent` lets a model read the
screen's components and call their actions, so staff can ask the assistant to
work the app for them from a side panel, the last step of v1. mirana turned UI SDK down (its ADR-0001) because it had
no assistant inside the app; clockwerk does.

## Considered options

- **[ReUI](https://reui.io) or shadcn/ui on Base UI**, with the assistant acting
  only through server tools: a ready kanban and data grid and a stable base, but
  the bridge sees only UI SDK's own components. ReUI and mirana stay as visual
  references.
- **Both libraries together**: controls on the other library would be invisible
  to the assistant, with nothing on screen to say which ones.

## Consequences

- UI SDK is a beta (`0.1.0-beta.26`), and its drag and drop between lists is
  marked experimental. Pin it exactly and upgrade on purpose.
- UI SDK's parts have no style. From 2026-12-25 the styled ones came from
  [shadcn.io](https://www.shadcn.io), copied into `src/components/ui/`. Since 2026-12-28 they are
  replaced, a group at a time, by a library of our own that the sibling projects share through
  [stack](https://github.com/leomontigatti/stack): UI SDK's parts (Apache-2.0) with shadcn/ui's looks
  (MIT). shadcn.io's terms contradict each other on commercial use, and a shared copy keeps the
  projects alike. Until the last group lands, the copies that remain keep a few relaxed lint rules
  (`vite.config.ts`).
- The bridge works only in an open browser tab. Whatever must happen with no tab
  open (reading messages, proposals, lead moves) runs on the server.
- Customers' messages reach the model that operates the screen, so sending,
  deleting and closing a lead always ask a person (`data-agent-confirm`).

Governs: `cloudflare.config.ts`, `src/control-names.test.tsx`, `src/organization/organization.ts`, `src/server/auth.ts`

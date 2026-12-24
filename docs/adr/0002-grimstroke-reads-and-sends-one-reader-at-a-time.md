# ADR-0002: WhatsApp through grimstroke, one reader at a time

Accepted, 2026-12-21.

In v1 clockwerk reads and sends the business's WhatsApp through
[grimstroke](https://github.com/leomontigatti/grimstroke), a linked device on the
office computer, as WhatsApp Web would be. It is an unofficial client: the
number can be restricted or banned, and the business accepts that before
linking. The assistant does not reply in v1, so nothing needs the official API.

**Only one source reads a number at a time.** Coexistence (Meta's Cloud API beside
the WhatsApp Business app) is planned for when the assistant replies. It then
becomes the only reader, and grimstroke is relinked with receiving off and only
sends. Coexistence's signup unlinks every device, so that is the switchover.

## Considered options

- **Coexistence from the start**: messages arrive with the office computer off,
  but they are not lost without it, only late. It ties the number to a verified
  Meta app for no gain while the assistant does not reply.
- **Two readers, with duplicates removed**: matching a message across them rests on
  the undocumented format of Meta's `wamid`.
- **A linked device inside clockwerk's own page**, with nothing to install: it
  receives only while a tab is open, and each person's browser would be one more
  unofficial device on the number.
- **grimstroke on a server**: data-centre addresses are reported to get numbers
  banned.

## Consequences

- Messages are stored in clockwerk's own terms, naming no source, and a message
  that arrives twice from one source is stored once.
- While the office computer is off, the inbox stands still and replies wait in
  clockwerk's queue. The app says so.
- After the switch, Meta reports grimstroke's own sends back as echoes, which must
  be recognised. The plan is to match the message id clockwerk chose, which is not
  yet proven on a real number, and to fall back to conversation, text and time.
- The app only replies in existing chats, since starting chats is a known cause
  of bans. New ones start on the phone.

Governs: `src/organization/grimstroke.ts`, `src/organization/intake.ts`, `src/organization/outbox.ts`,
`src/server/grimstroke-route.ts`

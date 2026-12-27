# ADR-0003: Live updates are a signal from the organization's object

Accepted, 2026-12-25.

The inbox has to show a message as it arrives and what became of each reply. The
organization's object holds one WebSocket per open signed-in page, at `/api/en-vivo`, and
says only that something changed. The browser then reads what is on screen again
through the server functions it already uses, with TanStack Query.

This is mirana's design
([its ADR-0016](https://github.com/leomontigatti/mirana/blob/main/docs/adr/0016-live-updates-by-signal.md)),
with less of it:

- **No topics.** Every signed-in screen is live, and every member sees all of it, so
  one signal says enough. The customers' and vehicles' lists are read whole again on
  each one: a shop's fit in one read. A list that no longer does is the reason to add
  topics.
- **No socket is closed when a member loses access.** The signal carries nothing,
  and every read is authorized. No screen deactivates a member yet.

The Worker takes the caller from the session, refuses a page of another site, and
hands the upgrade to the object, which authorizes the member. The object also
holds grimstroke's WebSocket (ADR-0002): sockets are told apart by tag, and what a
browser says on its own is ignored.

A connection can die with neither side told. The browser sends grimstroke's `ping` when its
connection was quiet for 30 seconds, and replaces it when 10 more bring nothing. The object's
automatic answer covers every socket it holds, and does not wake it.

## Considered options

- **Sending the messages themselves**: less to read again, but a second place that
  decides what a member sees.
- **Asking every few seconds**, as the office computer's state does: seconds late,
  and an open tab keeps the object awake all day.

Governs: `src/organization/live-channel.ts`, `src/server/live-socket.ts`, `useLiveUpdates`

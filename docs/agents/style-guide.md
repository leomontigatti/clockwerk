# clockwerk's own style guide

How the interface looks and behaves is in the shared [ui-guide.md](ui-guide.md) and
[ui-forms.md](ui-forms.md). This page holds only clockwerk's names, the component that plays each
part, and where it differs. Here it wins over them; lint wins over all three.

## Names

- **The home page is the inbox**: `/` goes to `/conversaciones`.
- **The menu is five links and no groups**: `Conversaciones`, `Clientes`, `Vehículos`,
  `Presupuestos` and `WhatsApp`. Under them, on every screen, `Computadora` shows whether the office
  computer is connected and opens `/whatsapp`.
- **Badges**: a quote's status (GLOSSARY.md, `quoteStatuses`), `Incompleto` on a record that lacks a
  fact, `Sin enviar`, `Ignorada` and `Oculta` on a conversation, and a `primary` count of unread
  messages. In the menu, `Conversaciones` counts in grey the conversations with something unread.

## Which component plays each part

| Part                         | Component                                         |
| ---------------------------- | ------------------------------------------------- |
| The app's frame              | `AppFrame` in `src/routes/_app.tsx`               |
| Its menu                     | `src/components/app-sidebar.tsx`                  |
| A page's top bar             | `TopBar`, `src/components/ui/top-bar.tsx`         |
| A missing or failed page     | `src/components/ui/page-notice.tsx`               |
| A list                       | `useList` and `DataTable`, `src/components/ui/`   |
| A record's page              | `src/components/records/record-page.tsx`          |
| What it knows, and its links | `Facts` and `RecordRow`, `src/components/ui/`     |
| An empty state               | `EmptyState`, `src/components/ui/empty-state.tsx` |
| A form's fields              | `Field` around a control, `src/components/ui/`    |
| A field that finds a record  | `src/components/records/record-combobox.tsx`      |
| A form over the page         | `Dialog`, `src/components/ui/dialog.tsx`          |
| A question before an action  | `ConfirmDialog`, `src/components/ui/`             |
| A toast                      | `toast`, `src/components/ui/toast.ts`             |
| A long form's steps          | `src/components/records/wizard-steps.tsx`         |
| The inbox                    | `src/components/inbox/`                           |

## Where it differs

- **Every control is a UI SDK part**, a link in the menu included, because the assistant sees no other
  ([coding-standards.md](coding-standards.md#components)).
- **What reaches a customer, deletes or closes says so in `data-agent-confirm`**, so the assistant asks
  a person first (ADR-0001).

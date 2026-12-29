# clockwerk

The domain vocabulary. Each entry is the English identifier the code uses, then `ui:`, the Spanish
word staff read. A term enters with the code that names it.

## People

**`organization`** — ui: the business's own name
The business that uses clockwerk. Its data is its own: nothing of one organization is read or
changed from another.
_Avoid_: tenant, account, company

**`member`** — ui: "Miembro"
A person of the `organization` who signs in. Every member sees everything.
_Avoid_: user, agent, employee

**`admin`** — ui: "Administrador"
A `member` who also manages settings, the other members and the WhatsApp link.
_Avoid_: owner, manager

**`staff`** — ui: "Personal"
The role of a `member` who is not an `admin`.
_Avoid_: seller, operator

## WhatsApp

**`grimstroke`** — ui: "la computadora de la oficina"
The program on the office computer that carries the `organization`'s WhatsApp, over a connection it
opens. Being connected says nothing about WhatsApp itself, which it reports apart.
_Avoid_: agent, bridge, device

**`pairingCode`** — ui: "Código de conexión"
What an `admin` types once into `grimstroke` to connect it to the `organization`. Linking the
number to `grimstroke`, by QR, is another step.
_Avoid_: link code, QR

## Customers

**`customer`** — ui: "Cliente"
A person or company that buys. Has any number of `vehicle`s and `conversation`s.
_Avoid_: client, contact (the other side of a `conversation`, who may be nobody's customer yet)

**`vehicle`** — ui: "Vehículo"
A car or truck parts are bought for. Always one `customer`'s, and a `quote` is only for
a vehicle of its `customer`.
_Avoid_: car

## Quotes

**`quote`** — ui: "Presupuesto"
Prices offered for parts, to a `customer` or in a `conversation`. With no customer of its own, it is
for the conversation's. Its number is its own from the start, as a draft.
_Avoid_: estimate, budget, order

**`quoteStatuses`** — ui: "Borrador", "Enviado", "Aceptado", "Rechazado"
`draft` changes freely, and can be deleted; `sent` never does again, only what the customer
answered: `accepted` or `rejected`.

**`quoteLine`** — ui: "Repuesto"
One part of a `quote`: what it is, how many, and the price of each, in pesos with IVA included. A
draft may lack a price.
_Avoid_: item, product

## Leads

**`lead`** — ui: "Oportunidad"
One purchase enquiry: what somebody asks for, not who they are. Made with a `conversation` or
without one, and a `conversation` has one open `lead` at most.
_Avoid_: deal, opportunity, prospect

**`leadStatuses`** — ui: "Estado"
`new` (`Nuevo`), `missingVin` (`Falta chasis`), `quoting` (`Cotizando`), `quoted` (`Cotizado`),
`noResponse` (`Sin respuesta`), `unavailable` (`No disponible`), `won` (`Ganado`) and `lost`
(`Perdido`). Only a `member` makes one `won` or `lost`, which are closed; the rest are open.
_Avoid_: stage, column

**`leadMove`** — ui: "Movimiento"
A change of a `lead`'s status, with who made it: a `member`, the assistant, or clockwerk itself for
something that happened. Undoing one is another move.

## Inbox

**`conversation`** — ui: "Conversación"
The one-to-one WhatsApp chat with one contact. Belongs to one `customer` at most. A contact WhatsApp
starts naming in another way keeps its conversation.
_Avoid_: chat, thread

**`visibility`** — ui: "Activa", "Ignorada", "Oculta"
What staff chose for a `conversation`: `active`; `ignored`, in the inbox and never read by the
assistant; or `hidden`, out of the inbox and still storing all it receives, until it is restored.
_Avoid_: archived, muted, blocked

**`message`** — ui: "Mensaje"
What the contact or the business wrote in a `conversation`, here, on the phone or on another device.

**`history`** — ui: "Importado del teléfono"
A `message` from before the number was linked, brought in then. It is there to be read, and starts
nothing.
_Avoid_: old, archived

**`reply`** — ui: "Respuesta"
A `message` a `member` writes here. It waits its turn, goes out once, and is never sent again by
itself.
_Avoid_: outgoing message, send

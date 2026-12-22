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

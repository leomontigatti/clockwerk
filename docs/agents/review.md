# Review

What the shared review steps need to know about clockwerk. It holds a business's customers, their
phone numbers and what they wrote.

## Full review

- **Tenancy and access**: how a request becomes a caller and an organization's object, and what the
  object lets that caller do.
- **Auth**: Better Auth, the dev sign-in, every route under `/api`, and grimstroke's
  pairing, connection and files, which have no session.
- **What goes out and what is lost**: the outbox, which decides what a customer is sent and when, and
  the intake, whose acknowledgement makes grimstroke forget a message.
- **The Worker's configuration**, which applies at every deploy.

```review-paths
full tenancy: ^src/server/(caller|with-organization)\.ts$
full tenancy: ^src/organization/(organization|members|database|schema)\.ts$
full auth: ^src/server/(auth|auth-schema|sign-in\.functions|organization-setup|grimstroke-route|known-organization)\.ts$
full auth: ^src/organization/grimstroke\.ts$
full auth: ^src/server/media-store\.ts$
full messages: ^src/organization/(intake|outbox)\.ts$
full auth: ^src/routes/api/
full migration: ^src/(organization/migrations|server/auth-migrations)/
full deploy config: ^cloudflare\.config\.ts$
full deploy config: ^scripts/live(-copy)?\.ts$
full glossary: ^GLOSSARY\.md$
quiet: ^\.fallowrc\.json$
quiet: ^\.vite-hooks/
quiet: ^\.github/(dependabot\.yml|pull_request_template\.md)$
quiet: ^t3\.json$
quiet: ^assets/
quiet: ^\.env\.example$
```

## Always ask

Unless the issue settles it: who may see or do what, and what is sent to a customer or to a model.

## Hotspots

An organization taken from the request instead of the verified session; an object method that does
not authorize through `as()`; an `await` between a check and the write it guards inside the object;
customer data in a log line or an error message; anything that names the real business.

**Who acts concurrently**: two staff members in one organization, and the object's own work. The
object runs one event at a time, so only an `await` lets another in. Not measured: nobody uses it yet.

## Breadth

- **Tenancy.** Every server function reaches data through `withOrganization()`.
- **Public repository.** No name, number or detail of the real business.

## One-way doors

Beside the shared list: a message sent to a customer, and anything that widens who reads customer data.

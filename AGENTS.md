# clockwerk: guide for coding agents

A WhatsApp CRM for auto parts sales. Each rule lives in the file a route names. The skills and
hooks shared by every project are in `~/.agents/workflow`; this repository keeps only its own facts.

## Every task

- **This repository is public.** Never name the business that uses it, its people, a customer or a
  real phone number, nor the live copy's address, account or ids: not in code, tests, docs, commits,
  issues, PRs or a query to an outside service. Test data is made up. Call
  WhatsApp's official route "coexistence", and do not name a channel service behind it.
- **Implementing** (a feature, a fix, any code change): use the `implement` skill before editing.
- **Product and design decisions**: before settling how the inbox, leads, the
  assistant, onboarding or settings should work, check how the projects in
  [docs/references.md](docs/references.md) do it, and say which one the
  decision follows or departs from.
- **Merging** follows the shared merge grant,
  `~/.agents/workflow/skills/babysit-pr/MERGE-GRANT.md`; every other merge is the owner's.
- **Cloudflare**: do not deploy, or create or change anything there, without the owner's go-ahead
  ([deploy.md](docs/operations/deploy.md)).
- **Validation**: [validation.md](docs/agents/validation.md) lists the commands.
- **Coding standards** (code language and test-support files included):
  [coding-standards.md](docs/agents/coding-standards.md).
- **Domain**: identifiers and the words staff read are in [GLOSSARY.md](GLOSSARY.md); decisions are
  in [docs/adr/](docs/adr/).

## When routed

- **Style** (any screen, component or copy): [style-guide.md](docs/agents/style-guide.md), then the
  guide every project shares, [ui-guide.md](docs/agents/ui-guide.md), and for a form, a dialog or
  what follows a submit [ui-forms.md](docs/agents/ui-forms.md).
- **Running it locally**, sign-in and schemas: [local-development.md](docs/operations/local-development.md).
- **Deploying**, secrets, creating an organization, logs and rollback:
  [deploy.md](docs/operations/deploy.md).
- **UI verification**: [verification.md](docs/agents/verification.md).
- **Review** (tiers, always-ask areas, hotspots, one-way doors): [review.md](docs/agents/review.md).
- **Pull requests**: [pull-requests.md](docs/agents/pull-requests.md).
- **Issues**: [issue-tracker.md](docs/agents/issue-tracker.md).
- **Dependencies** (the weekly update, a major, UI SDK, a pinned tool, an advisory):
  [dependency-updates.md](docs/agents/dependency-updates.md).
- **Guides copied from dependencies** (`.agents/skills/`): this repository's docs win over them
  ([dependency-updates.md](docs/agents/dependency-updates.md#copied-guides)).
- **Docs layout**: what an agent needs to work goes in `docs/agents/`, how to run the app in
  `docs/operations/`, a decision and its reason in `docs/adr/`.

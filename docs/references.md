# References

Open-source WhatsApp CRMs to read before deciding how something here should
work. They are examples, not dependencies: say which one a decision follows or
departs from. First read on 2026-12-21; they change often.

| Project                                                                                | What it is                                    | Look here first for                                                                                                                                                                                 |
| -------------------------------------------------------------------------------------- | --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [wacrm](https://github.com/ArnasDon/wacrm) (MIT)                                       | Next.js and Supabase, official API            | The inbox and AI-drafted replies (`src/lib/inbox/`, `src/lib/ai/`), the deals board (`src/components/pipelines/`), contacts and deduplication (`supabase/migrations/`)                              |
| [crm-whatsapp-sin-meta](https://github.com/cuentas-Ailink/crm-whatsapp-sin-meta) (MIT) | A local CRM linked by QR                      | The first-run setup, the QR linking steps and warning, settings on one page, errors that say how to fix them (`README.md`, `lib/`)                                                                  |
| [vocero-crm](https://github.com/kevinrivm/vocero-crm) (MIT)                            | Next.js and Postgres, self-hosted, in Spanish | Leads, stages and the log of stage moves (`src/lib/db/schema.ts`), what an assistant may move (`specs/038-cerebro-mueve-etapa/`), a draft per conversation (`specs/051-borrador-por-conversacion/`) |

None of them has a vehicle or parts-quote module, judging by their file names:
those parts of the model are ours to design.

import { createFileRoute } from "@tanstack/react-router";

import { LeadBoards } from "#/components/prototype/boards.tsx";
import { readVariant } from "#/components/prototype/switcher.tsx";

export const Route = createFileRoute("/_app/oportunidades/")({
  head: () => ({ meta: [{ title: "Oportunidades · clockwerk" }] }),
  validateSearch: readVariant,
  component: LeadBoards,
});

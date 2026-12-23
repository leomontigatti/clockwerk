import { createFileRoute } from "@tanstack/react-router";

import { PrototypeInbox, prototypeSearch } from "#/components/prototype-inbox.tsx";

// PROTOTYPE: see src/components/prototype-inbox.tsx.
export const Route = createFileRoute("/_app/conversaciones/")({
  validateSearch: prototypeSearch,
  component: Conversations,
});

function Conversations() {
  return <PrototypeInbox search={Route.useSearch()} />;
}

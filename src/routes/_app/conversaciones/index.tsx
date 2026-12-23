import { createFileRoute } from "@tanstack/react-router";
import { MessagesSquareIcon } from "lucide-react";

import { EmptyState } from "#/components/empty-state.tsx";
import { PageHeader } from "#/components/page-header.tsx";

export const Route = createFileRoute("/_app/conversaciones/")({
  head: () => ({ meta: [{ title: "Conversaciones · clockwerk" }] }),
  component: Conversations,
});

function Conversations() {
  return (
    <>
      <PageHeader title="Conversaciones" />
      <div className="flex flex-1 p-4">
        <EmptyState
          icon={MessagesSquareIcon}
          title="Todavía no hay conversaciones"
          description="Cuando conectes WhatsApp, los mensajes van a aparecer acá."
        />
      </div>
    </>
  );
}

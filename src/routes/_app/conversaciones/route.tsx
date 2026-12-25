import { Outlet, createFileRoute, useParams } from "@tanstack/react-router";

import { ConversationList } from "#/components/inbox/conversation-list.tsx";
import { useLiveUpdates } from "#/hooks/use-live-updates.ts";
import { conversationsQuery, pageSize } from "#/lib/inbox-queries.ts";

// The inbox: the list, and beside it the conversation that is open. A phone shows one of the two.
export const Route = createFileRoute("/_app/conversaciones")({
  head: () => ({ meta: [{ title: "Conversaciones · clockwerk" }] }),
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(
      conversationsQuery({ filter: "all", search: "", limit: pageSize }),
    ),
  component: Inbox,
});

function Inbox() {
  useLiveUpdates();
  const isOpen = useParams({ strict: false }).conversationId !== undefined;
  return (
    <div className="flex h-svh min-h-0 md:h-[calc(100svh-1rem)]">
      <section
        aria-label="Conversaciones"
        className={`flex w-full flex-col md:w-80 md:shrink-0 md:border-r ${isOpen ? "max-md:hidden" : ""}`}
      >
        <ConversationList />
      </section>
      <section
        aria-label="Conversación"
        className={`flex min-w-0 flex-1 flex-col ${isOpen ? "" : "max-md:hidden"}`}
      >
        <Outlet />
      </section>
    </div>
  );
}

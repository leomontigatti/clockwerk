import { createFileRoute } from "@tanstack/react-router";

import { ConversationThread } from "#/components/inbox/conversation-thread.tsx";
import { conversationQuery } from "#/lib/inbox-queries.ts";

export const Route = createFileRoute("/_app/conversaciones/$conversationId")({
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(conversationQuery(params.conversationId)),
  // The conversation left behind goes at once: a reply written in haste would go to it.
  pendingMs: 0,
  pendingMinMs: 0,
  pendingComponent: () => null,
  component: Conversation,
});

function Conversation() {
  const { conversationId } = Route.useParams();
  // Another conversation starts anew: its own reply box, and its own place in the messages.
  return <ConversationThread key={conversationId} conversationId={conversationId} />;
}

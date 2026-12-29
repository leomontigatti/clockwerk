import { createFileRoute } from "@tanstack/react-router";

import { FailedConversation } from "#/components/inbox/conversation-notice.tsx";
import { OpenConversation } from "#/components/inbox/open-conversation.tsx";
import { readVariant } from "#/components/prototype/switcher.tsx";
import { conversationQuery } from "#/lib/inbox-queries.ts";

export const Route = createFileRoute("/_app/conversaciones/$conversationId")({
  validateSearch: readVariant,
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(conversationQuery(params.conversationId)),
  // The conversation left behind goes at once: a reply written in haste would go to it.
  pendingMs: 0,
  pendingMinMs: 0,
  pendingComponent: () => null,
  errorComponent: FailedConversation,
  component: Conversation,
});

function Conversation() {
  const { conversationId } = Route.useParams();
  // Another conversation starts anew: its own reply box, and its own place in the messages.
  return <OpenConversation key={conversationId} conversationId={conversationId} />;
}

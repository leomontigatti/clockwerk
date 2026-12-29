import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { ConversationHeader } from "#/components/inbox/conversation-header.tsx";
import { MissingConversation } from "#/components/inbox/conversation-notice.tsx";
import { ConversationRecord } from "#/components/inbox/conversation-record.tsx";
import { MessageRun } from "#/components/inbox/message-run.tsx";
import { ReplyBox } from "#/components/inbox/reply-box.tsx";
import { WaitingNotice } from "#/components/inbox/waiting-notice.tsx";
import { LeadStrip, NoLeadToggle } from "#/components/prototype/chat-lead.tsx";
import { PrototypeSwitcher } from "#/components/prototype/switcher.tsx";
import { Button } from "#/components/ui/button.tsx";
import { Chat, ChatItem } from "#/components/ui/chat.tsx";
import { useMarkRead } from "#/hooks/use-mark-read.ts";
import { dayLabel } from "#/lib/dates.ts";
import { conversationQuery, pageSize } from "#/lib/inbox-queries.ts";
import { errorClass, log } from "#/lib/log.ts";
import { daysOf } from "#/lib/message-runs.ts";

/** One conversation: who it is with, what was said, and where to answer. */
export function OpenConversation({ conversationId }: { conversationId: string }) {
  const [limit, setLimit] = useState(pageSize);
  // The first message of each page: it stays put as the one before it comes above.
  const [starts, setStarts] = useState<number[]>([]);
  const [failed, setFailed] = useState(false);
  const queryClient = useQueryClient();
  const { data } = useQuery(conversationQuery(conversationId, limit));
  useMarkRead(conversationId, data?.unreadIds ?? []);

  /** Shows more only once it is here: what is on screen, and what is being written, stays. */
  async function showEarlier() {
    const more = limit + pageSize;
    try {
      await queryClient.fetchQuery(conversationQuery(conversationId, more));
      setLimit(more);
      setStarts([...starts, ...(data?.messages.slice(0, 1) ?? []).map(({ id }) => id)]);
      setFailed(false);
    } catch (error) {
      log.warn("inbox", "could not read earlier messages", { error: errorClass(error) });
      setFailed(true);
    }
  }

  if (!data) {
    return <MissingConversation />;
  }
  return (
    <div className="flex min-h-0 flex-1">
      <div className="flex min-w-0 flex-1 flex-col">
        <ConversationHeader conversation={data.conversation} />
        <LeadStrip conversationId={conversationId} />
        <PrototypeSwitcher
          names={{ A: "En el encabezado", B: "Franja sobre el chat", C: "En la ficha" }}
        >
          <NoLeadToggle />
        </PrototypeSwitcher>
        <Chat
          messages={data.messages}
          before={
            data.hasEarlier && (
              <div className="flex flex-col items-center gap-2">
                <Button variant="outline" size="sm" onClick={showEarlier}>
                  Ver mensajes anteriores
                </Button>
                {failed && (
                  <p role="alert" className="text-sm text-destructive">
                    No pudimos traerlos. Probá de nuevo.
                  </p>
                )}
              </div>
            )
          }
          footer={(scrollToNewest) => (
            <div className="flex flex-col gap-2 p-3 pt-0">
              <WaitingNotice />
              <ReplyBox conversationId={conversationId} onSent={scrollToNewest} />
            </div>
          )}
        >
          {/* A day's name goes with its first messages: the chat keeps the reader's place by what
            was first, so that must outlast the earlier ones coming above it. */}
          {daysOf(data.messages, starts).flatMap(({ at, history, runs }) =>
            runs.map((run, index) => (
              <ChatItem
                key={run[0].id}
                day={
                  index === 0
                    ? `${dayLabel(at, data.readAt)}${history ? " · Importado del teléfono" : ""}`
                    : undefined
                }
              >
                <MessageRun messages={run} />
              </ChatItem>
            )),
          )}
        </Chat>
      </div>
      <ConversationRecord conversation={data.conversation} />
    </div>
  );
}

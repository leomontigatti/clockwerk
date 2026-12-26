import { useQuery, useQueryClient } from "@tanstack/react-query";
import { MessageCircleOffIcon } from "lucide-react";
import { useState } from "react";

import { EmptyState } from "#/components/empty-state.tsx";
import { ConversationHeader } from "#/components/inbox/conversation-header.tsx";
import { MessageRun } from "#/components/inbox/message-run.tsx";
import { ReplyBox } from "#/components/inbox/reply-box.tsx";
import { WaitingNotice } from "#/components/inbox/waiting-notice.tsx";
import { useVariant } from "#/components/prototype/switcher.tsx";
import { BesideA } from "#/components/prototype/variant-a.tsx";
import { BesideB } from "#/components/prototype/variant-b.tsx";
import { StripC } from "#/components/prototype/variant-c.tsx";
import { Button } from "#/components/ui/button.tsx";
import { Marker, MarkerContent } from "#/components/ui/marker.tsx";
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "#/components/ui/message-scroller.tsx";
import { useMarkRead } from "#/hooks/use-mark-read.ts";
import { dayLabel } from "#/lib/dates.ts";
import { contactLabel } from "#/lib/inbox-copy.ts";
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
  const variant = useVariant();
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
    return (
      <div className="flex flex-1 p-4">
        <EmptyState
          icon={MessageCircleOffIcon}
          title="No encontramos esta conversación"
          description="Elegí otra de la lista."
        />
      </div>
    );
  }
  const chat = contactLabel(data.conversation);
  return (
    <div className="flex min-h-0 flex-1">
      <div className="flex min-w-0 flex-1 flex-col">
        <ConversationHeader conversation={data.conversation} />
        {variant === "C" && <StripC key={chat} chat={chat} />}
        <MessageScrollerProvider autoScroll>
          <div className="flex min-h-0 flex-1 flex-col">
            <MessageScroller>
              <MessageScrollerViewport className="[scrollbar-width:none]">
                {/* Outside the messages, whose first is what the scroller keeps the reader's place by. */}
                {data.hasEarlier && (
                  <div className="flex flex-col items-center gap-2 pt-6">
                    <Button variant="outline" size="sm" onClick={() => void showEarlier()}>
                      Ver mensajes anteriores
                    </Button>
                    {failed && (
                      <p role="alert" className="text-destructive text-sm">
                        No pudimos traerlos. Probá de nuevo.
                      </p>
                    )}
                  </div>
                )}
                <MessageScrollerContent className="gap-6 px-4 py-6">
                  {/* A day's name goes with its first messages: the scroller keeps the reader's place
                    by what was first, so that must outlast the earlier ones coming above it. */}
                  {daysOf(data.messages, starts).flatMap(({ at, history, runs }) =>
                    runs.map((run, index) => (
                      <MessageScrollerItem
                        key={run[0].id}
                        messageId={String(run[0].id)}
                        className="flex flex-col gap-6"
                      >
                        {index === 0 && (
                          <Marker variant="separator">
                            <MarkerContent>
                              {dayLabel(at, data.readAt)}
                              {history && " · Importado del teléfono"}
                            </MarkerContent>
                          </Marker>
                        )}
                        <MessageRun messages={run} />
                      </MessageScrollerItem>
                    )),
                  )}
                </MessageScrollerContent>
              </MessageScrollerViewport>
              <MessageScrollerButton />
            </MessageScroller>
          </div>
          <div className="flex flex-col gap-2 p-3 pt-0">
            <WaitingNotice />
            <ReplyBox conversationId={conversationId} />
          </div>
        </MessageScrollerProvider>
      </div>
      {variant === "A" && <BesideA key={chat} chat={chat} />}
      {variant === "B" && <BesideB chat={chat} />}
    </div>
  );
}

import { useQuery } from "@tanstack/react-query";
import { MessageCircleOffIcon } from "lucide-react";
import { useState } from "react";

import { EmptyState } from "#/components/empty-state.tsx";
import { ConversationHeader } from "#/components/inbox/conversation-header.tsx";
import { MessageRun } from "#/components/inbox/message-run.tsx";
import { ReplyBox } from "#/components/inbox/reply-box.tsx";
import { WaitingNotice } from "#/components/inbox/waiting-notice.tsx";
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
import { conversationQuery, pageSize } from "#/lib/inbox-queries.ts";
import { daysOf } from "#/lib/message-runs.ts";

/** One conversation: who it is with, what was said, and where to answer. */
export function ConversationThread({ conversationId }: { conversationId: string }) {
  const [limit, setLimit] = useState(pageSize);
  // The days are named as of when they were read, so the server and the browser agree.
  const { data, dataUpdatedAt } = useQuery(conversationQuery(conversationId, limit));
  const messages = data?.messages ?? [];
  useMarkRead(conversationId, messages);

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
  return (
    <>
      <ConversationHeader conversation={data.conversation} />
      <MessageScrollerProvider autoScroll>
        <div className="flex min-h-0 flex-1 flex-col">
          <MessageScroller>
            <MessageScrollerViewport className="[scrollbar-width:none]">
              <MessageScrollerContent className="gap-6 px-4 py-6">
                {data.hasEarlier && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="self-center"
                    onClick={() => setLimit(limit + pageSize)}
                  >
                    Ver mensajes anteriores
                  </Button>
                )}
                {daysOf(messages).flatMap(({ day, at, history, runs }) => [
                  <MessageScrollerItem
                    key={`${day}${history ? "-history" : ""}-${runs[0]?.[0].id}`}
                  >
                    <Marker variant="separator">
                      <MarkerContent>
                        {dayLabel(at, dataUpdatedAt)}
                        {history && " · Importado del teléfono"}
                      </MarkerContent>
                    </Marker>
                  </MessageScrollerItem>,
                  ...runs.map((run) => (
                    <MessageScrollerItem key={run[0].id} messageId={String(run[0].id)}>
                      <MessageRun messages={run} />
                    </MessageScrollerItem>
                  )),
                ])}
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
    </>
  );
}

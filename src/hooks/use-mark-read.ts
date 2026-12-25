import { useEffect } from "react";

import { errorClass, log } from "#/lib/log.ts";
import type { ShownMessage } from "#/lib/inbox-queries.ts";
import { markMessagesRead } from "#/server/inbox.functions.ts";

/** Marks as read the messages of an open conversation, once the page is in view. */
export function useMarkRead(conversationId: string, messages: ShownMessage[]) {
  const unread = messages.flatMap(({ id, unread: isUnread }) => (isUnread ? [id] : [])).join(",");

  useEffect(() => {
    function mark() {
      if (unread === "" || document.hidden) {
        return;
      }
      markMessagesRead({
        data: { conversationId, messageIds: unread.split(",").map(Number) },
      }).catch((error: unknown) => {
        log.warn("inbox", "could not mark messages as read", { error: errorClass(error) });
      });
    }
    mark();
    document.addEventListener("visibilitychange", mark);
    return () => document.removeEventListener("visibilitychange", mark);
  }, [conversationId, unread]);
}

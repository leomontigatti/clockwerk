import { useEffect } from "react";

import { errorClass, log } from "#/lib/log.ts";
import { markMessagesRead } from "#/server/inbox.functions.ts";

/**
 * Marks as read what is unread in an open conversation, once the page is in view. A try
 * that fails is made again with the next reading (`readAt`), if they are still unread.
 */
export function useMarkRead(conversationId: string, unreadIds: number[], readAt: number) {
  const unread = unreadIds.join(",");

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
  }, [conversationId, unread, readAt]);
}

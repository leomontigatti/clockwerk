import { useEffect } from "react";

import { errorClass, log } from "#/lib/log.ts";
import { markMessagesRead } from "#/server/inbox.functions.ts";

const retryMs = 5000;

/**
 * Marks as read what is unread in an open conversation, once the page is in view, and
 * tries again until it can.
 */
export function useMarkRead(conversationId: string, unreadIds: number[]) {
  const unread = unreadIds.join(",");

  useEffect(() => {
    let stopped = false;
    let retry: ReturnType<typeof setTimeout> | undefined;
    function mark() {
      clearTimeout(retry);
      if (unread === "" || document.hidden) {
        return;
      }
      markMessagesRead({
        data: { conversationId, messageIds: unread.split(",").map(Number) },
      }).catch((error: unknown) => {
        log.warn("inbox", "could not mark messages as read", { error: errorClass(error) });
        if (!stopped) {
          retry = setTimeout(mark, retryMs);
        }
      });
    }
    mark();
    document.addEventListener("visibilitychange", mark);
    return () => {
      stopped = true;
      clearTimeout(retry);
      document.removeEventListener("visibilitychange", mark);
    };
  }, [conversationId, unread]);
}

import { keepPreviousData, queryOptions } from "@tanstack/react-query";

import type { visibilityNames } from "#/lib/conversations.ts";
import { getConversation, getConversations } from "#/server/inbox.functions.ts";

/** What the live channel reads again (`useLiveUpdates`): every query of the inbox starts with it. */
export const inboxKey = ["inbox"];

export const pageSize = 50;

/** Which conversations the list shows. */
export type InboxFilter = "all" | "unread" | "hidden";

const shown: Record<
  InboxFilter,
  { visibility: (typeof visibilityNames)[number][]; onlyUnread?: boolean }
> = {
  all: { visibility: ["active", "ignored"] },
  unread: { visibility: ["active", "ignored"], onlyUnread: true },
  hidden: { visibility: ["hidden"] },
};

export function conversationsQuery(asked: { filter: InboxFilter; search: string; limit: number }) {
  const { filter, search, limit } = asked;
  return queryOptions({
    queryKey: [...inboxKey, "conversations", filter, search, limit],
    queryFn: async ({ signal }) => {
      const read = await getConversations({ data: { ...shown[filter], search, limit }, signal });
      if (!read.ok) {
        throw new Error(`the conversations were refused: ${read.reason}`);
      }
      return read;
    },
    // The list stays while another is on its way.
    placeholderData: keepPreviousData,
  });
}

export type ConversationSummary = Awaited<
  ReturnType<NonNullable<ReturnType<typeof conversationsQuery>["queryFn"]>>
>["conversations"][number];

/** One conversation and its latest `limit` messages; null when there is none. */
export function conversationQuery(conversationId: string, limit = pageSize) {
  return queryOptions({
    queryKey: [...inboxKey, "conversation", conversationId, limit],
    queryFn: async ({ signal }) => {
      const read = await getConversation({ data: { conversationId, limit }, signal });
      if (!read.ok) {
        if (read.reason === "notFound") {
          return null;
        }
        throw new Error(`the conversation was refused: ${read.reason}`);
      }
      return read;
    },
    // What was on screen stays while earlier messages come, but not another conversation's.
    placeholderData: (last) => (last?.conversation.id === conversationId ? last : undefined),
  });
}

type Conversation = NonNullable<
  Awaited<ReturnType<NonNullable<ReturnType<typeof conversationQuery>["queryFn"]>>>
>;
export type ShownMessage = Conversation["messages"][number];

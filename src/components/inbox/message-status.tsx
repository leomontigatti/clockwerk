import { MessageStatus as StatusMark } from "#/components/ui/chat-message.tsx";
import type { MessageState } from "#/components/ui/chat-message.tsx";
import type { MessageStatus } from "#/lib/conversations.ts";
import { statusLabel, unconfirmedHint } from "#/lib/inbox-copy.ts";

const states: Record<MessageStatus, MessageState> = {
  waiting: "waiting",
  sending: "waiting",
  sent: "sent",
  delivered: "delivered",
  read: "read",
  played: "read",
  failed: "failed",
  unknown: "unconfirmed",
};

/** What became of a reply; `isShort` in the list, where nothing is written out. */
export const MessageStatusIcon = (props: {
  status: MessageStatus;
  error: string | null;
  isShort?: boolean;
}) => (
  <StatusMark
    state={states[props.status]}
    label={statusLabel(props.status, props.error)}
    hint={props.status === "unknown" ? unconfirmedHint : undefined}
    isShort={props.isShort}
  />
);

import {
  CheckCheckIcon,
  CheckIcon,
  CircleAlertIcon,
  CircleHelpIcon,
  ClockIcon,
} from "lucide-react";

import type { MessageStatus } from "#/lib/conversations.ts";
import { statusLabel } from "#/lib/inbox-copy.ts";

const looks: Record<MessageStatus, { icon: typeof CheckIcon; tone: string }> = {
  waiting: { icon: ClockIcon, tone: "" },
  sending: { icon: ClockIcon, tone: "" },
  sent: { icon: CheckIcon, tone: "" },
  delivered: { icon: CheckCheckIcon, tone: "" },
  read: { icon: CheckCheckIcon, tone: "text-sky-600 dark:text-sky-400" },
  played: { icon: CheckCheckIcon, tone: "text-sky-600 dark:text-sky-400" },
  failed: { icon: CircleAlertIcon, tone: "text-destructive" },
  unknown: { icon: CircleHelpIcon, tone: "text-warning-foreground" },
};

/** What became of a reply, as an icon; `explained` writes it out when it did not simply go. */
export function MessageStatusIcon(props: {
  status: MessageStatus;
  error: string | null;
  explained?: boolean;
}) {
  const { icon: Icon, tone } = looks[props.status];
  const label = statusLabel(props.status, props.error);
  const isWritten = props.explained && (props.status === "failed" || props.status === "unknown");
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 ${tone}`} title={label}>
      <Icon aria-hidden className="size-3.5" />
      <span className={isWritten ? "" : "sr-only"}>{label}</span>
    </span>
  );
}

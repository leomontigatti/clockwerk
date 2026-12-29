import { useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArchiveRestoreIcon, BellOffIcon, EllipsisVerticalIcon, EyeOffIcon } from "lucide-react";

import { ConversationRecordButton } from "#/components/inbox/conversation-record.tsx";
import { LeadInHeader } from "#/components/prototype/chat-lead.tsx";
import { Badge } from "#/components/ui/badge.tsx";
import { ChatHeader } from "#/components/ui/chat-header.tsx";
import { Button } from "#/components/ui/button.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "#/components/ui/dropdown-menu.tsx";
import { toast } from "#/components/ui/toast.ts";
import type { visibilityNames } from "#/lib/conversations.ts";
import { contactLabel } from "#/lib/inbox-copy.ts";
import { inboxKey } from "#/lib/inbox-queries.ts";
import type { ConversationSummary } from "#/lib/inbox-queries.ts";
import { errorClass, log } from "#/lib/log.ts";
import { changeVisibility } from "#/server/inbox.functions.ts";

type Summary = Pick<ConversationSummary, "id" | "name" | "phone" | "visibility" | "customer">;
type Visibility = (typeof visibilityNames)[number];

export function ConversationHeader({ conversation }: { conversation: Summary }) {
  const { name, visibility } = conversation;
  return (
    <ChatHeader
      back={<Link to="/conversaciones" activeOptions={{ exact: true }} />}
      name={name}
      title={contactLabel(conversation)}
      badge={
        visibility !== "active" && (
          <Badge variant="secondary">{visibility === "ignored" ? "Ignorada" : "Oculta"}</Badge>
        )
      }
      actions={
        <>
          <LeadInHeader conversationId={conversation.id} />
          <ConversationRecordButton conversation={conversation} />
          <VisibilityMenu id={conversation.id} visibility={visibility} />
        </>
      }
    />
  );
}

function VisibilityMenu({ id, visibility }: Pick<Summary, "id" | "visibility">) {
  const queryClient = useQueryClient();

  async function change(next: Visibility) {
    const changed = await changeVisibility({
      data: { conversationId: id, visibility: next },
    }).catch((error: unknown) => {
      log.warn("inbox", "could not change a visibility", { error: errorClass(error) });
      return { ok: false };
    });
    if (!changed.ok) {
      toast.destructive("No pudimos cambiarla. Probá de nuevo.");
    }
    await queryClient.invalidateQueries({ queryKey: inboxKey });
  }

  return (
    <DropdownMenu>
      <Button
        variant="ghost"
        size="icon"
        aria-label="Opciones de la conversación"
        render={<DropdownMenuTrigger />}
      >
        <EllipsisVerticalIcon aria-hidden />
      </Button>
      <DropdownMenuContent align="end">
        {visibility === "active" ? (
          <DropdownMenuItem value="ignore" onClick={() => void change("ignored")}>
            <BellOffIcon aria-hidden /> Ignorar
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem value="restore" onClick={() => void change("active")}>
            <ArchiveRestoreIcon aria-hidden />
            {visibility === "hidden" ? "Restaurar" : "Dejar de ignorar"}
          </DropdownMenuItem>
        )}
        {visibility !== "hidden" && (
          <DropdownMenuItem value="hide" onClick={() => void change("hidden")}>
            <EyeOffIcon aria-hidden /> Ocultar
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

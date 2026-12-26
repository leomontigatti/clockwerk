import { useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  ArchiveRestoreIcon,
  ArrowLeftIcon,
  BellOffIcon,
  EllipsisVerticalIcon,
  EyeOffIcon,
} from "lucide-react";
import { useState } from "react";

import { ContactAvatar } from "#/components/inbox/contact-avatar.tsx";
import { useVariant } from "#/components/prototype/switcher.tsx";
import { HeaderA } from "#/components/prototype/variant-a.tsx";
import { HeaderB } from "#/components/prototype/variant-b.tsx";
import { Badge } from "#/components/ui/badge.tsx";
import { Button } from "#/components/ui/button.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "#/components/ui/dropdown-menu.tsx";
import type { visibilityNames } from "#/lib/conversations.ts";
import { contactLabel } from "#/lib/inbox-copy.ts";
import { inboxKey } from "#/lib/inbox-queries.ts";
import type { ConversationSummary } from "#/lib/inbox-queries.ts";
import { errorClass, log } from "#/lib/log.ts";
import { changeVisibility } from "#/server/inbox.functions.ts";

type Summary = Pick<ConversationSummary, "id" | "name" | "phone" | "visibility">;
type Visibility = (typeof visibilityNames)[number];

export function ConversationHeader({ conversation }: { conversation: Summary }) {
  const { name, visibility } = conversation;
  const variant = useVariant();
  return (
    <header className="flex h-14 shrink-0 items-center gap-3 border-b px-3">
      <Button
        variant="ghost"
        size="icon"
        className="md:hidden"
        aria-label="Volver a las conversaciones"
        render={<Link to="/conversaciones" />}
      >
        <ArrowLeftIcon aria-hidden />
      </Button>
      <ContactAvatar name={name} />
      <h2 className="flex min-w-0 flex-1 items-center gap-2 text-sm font-medium">
        <span className="truncate">{contactLabel(conversation)}</span>
        {visibility !== "active" && (
          <Badge variant="secondary">{visibility === "ignored" ? "Ignorada" : "Oculta"}</Badge>
        )}
      </h2>
      {variant === "A" && <HeaderA chat={contactLabel(conversation)} />}
      {variant === "B" && <HeaderB key={conversation.id} chat={contactLabel(conversation)} />}
      <VisibilityMenu id={conversation.id} visibility={visibility} />
    </header>
  );
}

function VisibilityMenu({ id, visibility }: Pick<Summary, "id" | "visibility">) {
  const queryClient = useQueryClient();
  const [failed, setFailed] = useState(false);

  async function change(next: Visibility) {
    const changed = await changeVisibility({
      data: { conversationId: id, visibility: next },
    }).catch((error: unknown) => {
      log.warn("inbox", "could not change a visibility", { error: errorClass(error) });
      return { ok: false };
    });
    setFailed(!changed.ok);
    await queryClient.invalidateQueries({ queryKey: inboxKey });
  }

  return (
    <>
      {failed && (
        <p role="alert" className="text-destructive text-sm">
          No pudimos cambiarla. Probá de nuevo.
        </p>
      )}
      <DropdownMenu>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Opciones de la conversación"
          render={<DropdownMenuTrigger />}
        >
          <EllipsisVerticalIcon aria-hidden />
        </Button>
        <DropdownMenuContent align="end" className="w-auto">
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
    </>
  );
}

import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Button as ButtonPart } from "@ui-sdk/react/button";
import { MessagesSquareIcon } from "lucide-react";
import { useState } from "react";

import { EmptyState } from "#/components/ui/empty-state.tsx";
import { ContactAvatar } from "#/components/inbox/contact-avatar.tsx";
import { MessageStatusIcon } from "#/components/inbox/message-status.tsx";
import { PageHeader } from "#/components/page-header.tsx";
import { Badge } from "#/components/ui/badge.tsx";
import { Button } from "#/components/ui/button.tsx";
import { SearchInput } from "#/components/ui/search-input.tsx";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "#/components/ui/item.tsx";
import { ToggleGroup, ToggleGroupItem } from "#/components/ui/toggle-group.tsx";
import { useDebounced } from "#/hooks/use-debounced.ts";
import { useHasUnsentReply } from "#/hooks/use-reply-draft.ts";
import { dayLabel, timeOf } from "#/lib/dates.ts";
import { contactLabel, previewOf } from "#/lib/inbox-copy.ts";
import { conversationsQuery, pageSize } from "#/lib/inbox-queries.ts";
import type { ConversationSummary, InboxFilter } from "#/lib/inbox-queries.ts";
import { withoutMarks } from "#/lib/whatsapp-text.ts";

const filters: { value: InboxFilter; label: string }[] = [
  { value: "all", label: "Todas" },
  { value: "unread", label: "Sin leer" },
  { value: "hidden", label: "Ocultas" },
];

const nothing: Record<InboxFilter, { title: string; description: string }> = {
  all: {
    title: "Todavía no hay conversaciones",
    description: "Cuando conectes WhatsApp, los mensajes van a aparecer acá.",
  },
  unread: { title: "Nada sin leer", description: "Los mensajes nuevos aparecen acá." },
  hidden: {
    title: "Ninguna oculta",
    description: "Las que ocultes siguen guardando lo que llega, y se pueden restaurar.",
  },
};

export function ConversationList() {
  const [filter, setFilter] = useState<InboxFilter>("all");
  const [typed, setTyped] = useState("");
  const [limit, setLimit] = useState(pageSize);
  const search = useDebounced(typed.trim(), 250);
  const { data, isError, isPlaceholderData } = useQuery(
    conversationsQuery({ filter, search, limit }),
  );

  // Not while `Ver más` brings the rest of the same answer.
  const isSearching = typed.trim() !== search || (isPlaceholderData && limit === pageSize);

  return (
    <>
      <PageHeader title="Conversaciones" />
      <div className="flex flex-col gap-2 p-3">
        <SearchInput
          label="Buscar conversación"
          placeholder="Buscar por nombre o teléfono"
          value={typed}
          isSearching={isSearching}
          onChange={(value) => {
            setTyped(value);
            setLimit(pageSize);
          }}
        />
        <ToggleGroup
          aria-label="Qué conversaciones ver"
          variant="outline"
          size="sm"
          spacing={1}
          deselectable={false}
          value={[filter]}
          onValueChange={(value) => {
            const next = filters.find((one) => value.includes(one.value));
            if (next) {
              setFilter(next.value);
              setLimit(pageSize);
            }
          }}
        >
          {filters.map(({ value, label }) => {
            const count = value === "all" ? 0 : (data?.counts[value] ?? 0);
            return (
              <ToggleGroupItem key={value} value={value}>
                {label}
                {count > 0 && (
                  <Badge variant={value === "unread" ? "primary" : "secondary"}>{count}</Badge>
                )}
              </ToggleGroupItem>
            );
          })}
        </ToggleGroup>
      </div>
      {isError && (
        <p role="alert" className="text-destructive px-4 pb-2 text-sm">
          No pudimos actualizar las conversaciones.
        </p>
      )}
      {data?.conversations.length === 0 ? (
        <div className="flex flex-1 p-3 pt-0">
          <EmptyState
            icon={MessagesSquareIcon}
            {...(search === ""
              ? nothing[filter]
              : { title: "Ninguna coincide", description: "Probá con otro nombre o teléfono." })}
          />
        </div>
      ) : (
        <ItemGroup className="min-h-0 flex-1 gap-0.5! overflow-y-auto p-2 pt-0">
          {data?.conversations.map((conversation) => (
            <ConversationItem key={conversation.id} conversation={conversation} now={data.readAt} />
          ))}
          {data?.hasMore && (
            <Button
              variant="ghost"
              disabled={isSearching}
              pending={isPlaceholderData && !isSearching}
              onClick={() => setLimit(limit + pageSize)}
            >
              Ver más
            </Button>
          )}
        </ItemGroup>
      )}
    </>
  );
}

function ConversationItem(props: { conversation: ConversationSummary; now: number }) {
  const { conversation } = props;
  const { last, unread } = conversation;
  const hasUnsent = useHasUnsentReply(conversation.id);
  const day = dayLabel(last.at, props.now);
  return (
    <Item
      size="xs"
      className="aria-[current=page]:bg-muted hover:bg-muted flex-nowrap text-start"
      render={
        <ButtonPart
          render={
            <Link
              to="/conversaciones/$conversationId"
              params={{ conversationId: conversation.id }}
            />
          }
        />
      }
    >
      <ItemMedia>
        <ContactAvatar name={conversation.name} />
      </ItemMedia>
      <ItemContent className="min-w-0">
        <ItemTitle className={`block w-full truncate ${unread > 0 ? "font-semibold" : ""}`}>
          {contactLabel(conversation)}
        </ItemTitle>
        <ItemDescription className="flex items-center gap-1.5">
          {last.status && <MessageStatusIcon status={last.status} error={last.error} />}
          <span className="truncate">{withoutMarks(previewOf(last))}</span>
        </ItemDescription>
      </ItemContent>
      <ItemActions className="shrink-0 flex-col items-end gap-1">
        <span className="text-muted-foreground text-xs">
          {day === "Hoy" ? timeOf(last.at) : day}
        </span>
        <span className="flex h-5 items-center gap-1">
          {hasUnsent && <Badge variant="destructive">Sin enviar</Badge>}
          {conversation.visibility === "ignored" && <Badge variant="secondary">Ignorada</Badge>}
          {unread > 0 && (
            <Badge variant="primary" aria-label={`${unread} sin leer`}>
              {unread}
            </Badge>
          )}
        </span>
      </ItemActions>
    </Item>
  );
}

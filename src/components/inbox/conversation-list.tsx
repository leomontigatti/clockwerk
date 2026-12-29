import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { MessagesSquareIcon } from "lucide-react";
import { useState } from "react";

import { EmptyState } from "#/components/ui/empty-state.tsx";
import { MessageStatusIcon } from "#/components/inbox/message-status.tsx";
import { PageHeader } from "#/components/page-header.tsx";
import { Badge } from "#/components/ui/badge.tsx";
import { Button } from "#/components/ui/button.tsx";
import { ConversationRow, ConversationRows } from "#/components/ui/conversation-row.tsx";
import { SearchInput } from "#/components/ui/search-input.tsx";
import { ViewButtons } from "#/components/ui/view-buttons.tsx";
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
        <ViewButtons
          label="Qué conversaciones ver"
          value={filter}
          views={filters.map(({ value, label }) => ({
            value,
            label,
            count: value === "all" ? 0 : (data?.counts[value] ?? 0),
            isUrgent: value === "unread",
          }))}
          onChange={(next) => {
            setFilter(next);
            setLimit(pageSize);
          }}
        />
      </div>
      {isError && (
        <p role="alert" className="text-destructive px-4 pb-2 text-sm">
          No pudimos actualizar las conversaciones.
        </p>
      )}
      {/* What was there before answers another question, so none of it stays to be pressed. */}
      {isSearching ? null : data?.conversations.length === 0 ? (
        <div className="flex flex-1 p-3 pt-0">
          <EmptyState
            icon={MessagesSquareIcon}
            {...(search === ""
              ? nothing[filter]
              : { title: "Sin resultados", description: "Probá con otro nombre o teléfono." })}
          />
        </div>
      ) : (
        <ConversationRows>
          {data?.conversations.map((conversation) => (
            <ConversationItem key={conversation.id} conversation={conversation} now={data.readAt} />
          ))}
          {data?.hasMore && (
            <li className="flex flex-col">
              <Button
                variant="ghost"
                pending={isPlaceholderData}
                onClick={() => setLimit(limit + pageSize)}
              >
                Ver más
              </Button>
            </li>
          )}
        </ConversationRows>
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
    <ConversationRow
      link={
        <Link to="/conversaciones/$conversationId" params={{ conversationId: conversation.id }} />
      }
      name={conversation.name}
      title={contactLabel(conversation)}
      status={last.status && <MessageStatusIcon status={last.status} error={last.error} isShort />}
      preview={withoutMarks(previewOf(last))}
      time={day === "Hoy" ? timeOf(last.at) : day}
      unread={unread}
      badges={
        <>
          {hasUnsent && <Badge variant="destructive">Sin enviar</Badge>}
          {conversation.visibility === "ignored" && <Badge variant="secondary">Ignorada</Badge>}
        </>
      }
    />
  );
}

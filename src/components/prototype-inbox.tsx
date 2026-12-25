// PROTOTYPE for issue 3: three inboxes on `/conversaciones`, by `?variant=`. Made-up data in
// memory: sending, ignoring and hiding work until a reload, nothing reaches the server.
// A: two panes, as WhatsApp Web. B: a full-width list, each conversation its own page.
// C: three panes, the third with the contact and what to do with the conversation.
import { useNavigate } from "@tanstack/react-router";
import { Button as ButtonPart } from "@ui-sdk/react/button";
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/react/segmented-control";
import { Textarea } from "@ui-sdk/react/textarea";
import {
  ArchiveRestoreIcon,
  ArrowLeftIcon,
  BellOffIcon,
  CheckCheckIcon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CircleAlertIcon,
  CircleHelpIcon,
  ClockIcon,
  EllipsisVerticalIcon,
  EyeOffIcon,
  FileTextIcon,
  ImageIcon,
  InfoIcon,
  MessagesSquareIcon,
  MicIcon,
  MonitorOffIcon,
  PaperclipIcon,
  PlayIcon,
  SearchIcon,
  SendHorizontalIcon,
  SmartphoneIcon,
} from "lucide-react";
import { useState } from "react";
import type { ReactNode } from "react";
import * as z from "zod";

import { EmptyState } from "#/components/empty-state.tsx";
import { PageHeader } from "#/components/page-header.tsx";
import { PrototypeComposer, PrototypeThread } from "#/components/prototype-chat.tsx";
import { Alert, AlertDescription, AlertTitle } from "#/components/sio/alert.tsx";
import { Avatar as SioAvatar, AvatarFallback } from "#/components/sio/avatar.tsx";
import { Badge } from "#/components/sio/badge.tsx";
import { InputGroup, InputGroupAddon, InputGroupInput } from "#/components/sio/input-group.tsx";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "#/components/sio/item.tsx";
import { ToggleGroup, ToggleGroupItem } from "#/components/sio/toggle-group.tsx";
import { Button, buttonClass } from "#/components/ui/button.tsx";
import { Drawer, DrawerContent, DrawerTrigger } from "#/components/ui/drawer.tsx";
import { Input } from "#/components/ui/input.tsx";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "#/components/ui/menu.tsx";
import { initialChats, preview } from "#/dev/prototype-inbox-data.ts";
import type { Chat, Msg, Status, Visibility } from "#/dev/prototype-inbox-data.ts";
import { useVariantKeys } from "#/hooks/use-prototype-keys.ts";

const variantNames = { A: "Dos paneles", B: "Lista y página", C: "Tres paneles" };
type Variant = keyof typeof variantNames;
const order: Variant[] = ["A", "B", "C"];

export const prototypeSearch = z.object({
  variant: z.enum(["A", "B", "C"]).default("A").catch("A"),
  computadora: z.enum(["conectada", "apagada"]).default("conectada").catch("conectada"),
  chat: z.string().optional().catch(undefined),
});
type Search = z.infer<typeof prototypeSearch>;

interface Inbox {
  chats: Chat[];
  open: Chat | undefined;
  away: boolean;
  select: (id: string | undefined) => void;
  send: (text: string) => void;
  setVisibility: (id: string, visibility: Visibility) => void;
}

function New() {
  return (
    <span className="bg-info/10 text-info-foreground rounded-full px-1.5 text-xs font-medium">
      nuevo
    </span>
  );
}

// Pieces the three share: what a message says. Where it sits is each variant's.

const statuses: Record<Status, { icon: typeof CheckIcon; label: string; tone: string }> = {
  waiting: { icon: ClockIcon, label: "Esperando para salir", tone: "" },
  sent: { icon: CheckIcon, label: "Enviado", tone: "" },
  delivered: { icon: CheckCheckIcon, label: "Entregado", tone: "" },
  read: { icon: CheckCheckIcon, label: "Leído", tone: "text-sky-600 dark:text-sky-400" },
  failed: { icon: CircleAlertIcon, label: "No salió", tone: "text-destructive" },
  unknown: { icon: CircleHelpIcon, label: "Puede haber salido", tone: "text-warning-foreground" },
};

function StatusIcon({ status, label }: { status: Status | undefined; label?: boolean }) {
  if (!status) return null;
  const { icon: Icon, label: text, tone } = statuses[status];
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 ${tone}`} title={text}>
      <Icon aria-hidden className="size-3.5" />
      <span className={label ? "" : "sr-only"}>{text}</span>
    </span>
  );
}

function MessageBody({ message }: { message: Msg }) {
  if (message.deleted) {
    return <span className="italic opacity-70">Mensaje eliminado</span>;
  }
  return (
    <>
      {message.kind === "image" && (
        <span className="bg-foreground/10 mb-1 flex h-40 w-60 max-w-full items-center justify-center rounded-md">
          <ImageIcon aria-hidden className="size-6 opacity-50" />
        </span>
      )}
      {message.kind === "document" && (
        <span className="bg-foreground/5 mb-1 flex items-center gap-2 rounded-md p-2">
          <FileTextIcon aria-hidden className="size-5 shrink-0" />
          <span className="min-w-0 truncate">{message.fileName}</span>
        </span>
      )}
      {message.kind === "voice" && (
        <span className="flex w-52 items-center gap-2">
          <Button variant="ghost" size="icon" aria-label="Escuchar">
            <PlayIcon aria-hidden />
          </Button>
          <span className="bg-foreground/20 h-1 flex-1 rounded-full" />
          <span className="text-xs">{message.length}</span>
        </span>
      )}
      {message.kind === "unsupported" ? (
        <span className="flex items-center gap-1.5 opacity-80">
          <SmartphoneIcon aria-hidden className="size-4" />
          {message.text}: se ve en el teléfono
        </span>
      ) : (
        message.text
      )}
    </>
  );
}

function Avatar({ name, large }: { name: string; large?: boolean }) {
  const initials = /^[A-Za-zÁ-ú]/.test(name)
    ? name
        .split(" ")
        .slice(0, 2)
        .map((word) => word.charAt(0))
        .join("")
    : "#";
  return (
    <span
      aria-hidden
      className={`bg-muted text-muted-foreground flex shrink-0 items-center justify-center rounded-full font-medium ${large ? "size-16 text-lg" : "size-9 text-xs"}`}
    >
      {initials}
    </span>
  );
}

function Composer(props: { onSend: (text: string) => void }) {
  const [text, setText] = useState("");
  function send() {
    if (text.trim()) {
      props.onSend(text.trim());
      setText("");
    }
  }
  return (
    <div className="border-input focus-within:border-ring focus-within:ring-ring/50 bg-background flex items-end gap-1 rounded-xl border p-1 focus-within:ring-3">
      <Button variant="ghost" size="icon" aria-label="Adjuntar una foto o un PDF">
        <PaperclipIcon aria-hidden />
      </Button>
      <Textarea
        aria-label="Respuesta"
        placeholder="Escribí una respuesta"
        rows={1}
        autoResize
        submitShortcut="enter"
        onSubmit={send}
        value={text}
        onValueChange={setText}
        className="placeholder:text-muted-foreground max-h-40 min-h-8 min-w-0 flex-1 resize-none bg-transparent px-1 py-1.5 text-base outline-none md:text-sm"
      />
      {text.trim() ? (
        <Button size="icon" aria-label="Enviar" onClick={send}>
          <SendHorizontalIcon aria-hidden />
        </Button>
      ) : (
        <Button variant="ghost" size="icon" aria-label="Grabar un mensaje de voz">
          <MicIcon aria-hidden />
        </Button>
      )}
    </div>
  );
}

/** Runs of one day, with the mark where imported history ends. */
function days(messages: Msg[]) {
  const groups: { day: string; history: boolean; messages: Msg[] }[] = [];
  for (const message of messages) {
    const last = groups.at(-1);
    if (last?.day === message.day) last.messages.push(message);
    else groups.push({ day: message.day, history: message.history === true, messages: [message] });
  }
  return groups;
}

function Bubble({ message, children }: { message: Msg; children?: ReactNode }) {
  const side = message.fromMe
    ? "self-end bg-emerald-100 dark:bg-emerald-950"
    : "self-start bg-muted";
  return (
    <div
      className={`relative flex max-w-[85%] flex-col rounded-xl px-3 py-1.5 text-sm md:max-w-[70%] ${side} ${message.reaction ? "mb-3" : ""}`}
    >
      <div className="wrap-anywhere whitespace-pre-wrap">
        <MessageBody message={message} />
      </div>
      {children}
      {message.reaction && (
        <span className="bg-background absolute -bottom-3 left-2 rounded-full border px-1 text-xs">
          {message.reaction}
        </span>
      )}
    </div>
  );
}

function VisibilityMenu(props: { chat: Chat; inbox: Inbox }) {
  const { chat, inbox } = props;
  const set = (visibility: Visibility) => inbox.setVisibility(chat.id, visibility);
  return (
    <Menu>
      <MenuTrigger
        aria-label="Opciones de la conversación"
        className={buttonClass("ghost", "icon")}
      >
        <EllipsisVerticalIcon aria-hidden />
      </MenuTrigger>
      <MenuContent>
        {chat.visibility === "active" ? (
          <MenuItem value="ignore" onClick={() => set("ignored")}>
            <BellOffIcon aria-hidden /> Ignorar
          </MenuItem>
        ) : (
          <MenuItem value="restore" onClick={() => set("active")}>
            <ArchiveRestoreIcon aria-hidden />
            {chat.visibility === "hidden" ? "Restaurar" : "Dejar de ignorar"}
          </MenuItem>
        )}
        {chat.visibility !== "hidden" && (
          <MenuItem value="hide" onClick={() => set("hidden")}>
            <EyeOffIcon aria-hidden /> Ocultar
          </MenuItem>
        )}
      </MenuContent>
    </Menu>
  );
}

function VisibilityMark({ chat }: { chat: Chat }) {
  if (chat.visibility === "active") return null;
  return (
    <span className="bg-muted text-muted-foreground rounded-full px-1.5 text-xs whitespace-nowrap">
      {chat.visibility === "ignored" ? "Ignorada" : "Oculta"}
    </span>
  );
}

function Unread({ count }: { count: number }) {
  return count > 0 ? (
    <span
      aria-label={`${count} sin leer`}
      className="bg-primary text-primary-foreground flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-xs"
    >
      {count}
    </span>
  ) : null;
}

function ChatRow({ chat, inbox }: { chat: Chat; inbox: Inbox }) {
  const last = chat.messages.at(-1);
  const isOpen = inbox.open?.id === chat.id;
  return (
    <Button variant="ghost" size="row" aria-pressed={isOpen} onClick={() => inbox.select(chat.id)}>
      <Avatar name={chat.name} />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex items-center gap-2">
          <span className={`flex-1 truncate ${chat.unread ? "font-semibold" : "font-medium"}`}>
            {chat.name}
          </span>
          <span className="text-muted-foreground text-xs font-normal">
            {last?.day === "Hoy" ? last.time : last?.day}
          </span>
        </span>
        <span className="flex items-center gap-1.5 font-normal">
          {last?.fromMe && <StatusIcon status={last.status} />}
          <span className="text-muted-foreground flex-1 truncate">{preview(last)}</span>
          <VisibilityMark chat={chat} />
          <Unread count={chat.unread} />
        </span>
      </span>
    </Button>
  );
}

function Search() {
  return (
    <div className="relative flex flex-1 items-center">
      <SearchIcon aria-hidden className="text-muted-foreground absolute left-2.5 size-4" />
      <Input aria-label="Buscar conversación" placeholder="      Buscar por nombre o teléfono" />
    </div>
  );
}

function Segments<Key extends string>(props: {
  label: string;
  options: Record<Key, string>;
  value: Key;
  onChange: (value: Key) => void;
}) {
  const keys = Object.keys(props.options).filter((key): key is Key => key in props.options);
  return (
    <SegmentedControl
      aria-label={props.label}
      value={props.value}
      onValueChange={(value) => {
        const key = keys.find((one) => one === value);
        if (key) props.onChange(key);
      }}
      className="bg-muted relative isolate inline-flex rounded-lg p-0.5"
    >
      <SegmentedControlIndicator className="bg-background absolute top-(--segmented-control-indicator-top) left-(--segmented-control-indicator-left) -z-1 h-(--segmented-control-indicator-height) w-(--segmented-control-indicator-width) rounded-md shadow-sm transition-all not-data-visible:hidden" />
      {keys.map((key) => (
        <SegmentedControlItem
          key={key}
          value={key}
          className="data-unchecked:text-muted-foreground flex h-7 items-center justify-center rounded-md px-2.5 text-sm font-medium whitespace-nowrap"
        >
          {props.options[key]}
        </SegmentedControlItem>
      ))}
    </SegmentedControl>
  );
}

const height = "h-svh md:h-[calc(100svh-1rem)]";

function NothingOpen() {
  return (
    <div className="flex flex-1 p-4 max-md:hidden">
      <EmptyState
        icon={MessagesSquareIcon}
        title="Elegí una conversación"
        description="Se abre acá, con todo lo que se escribieron."
      />
    </div>
  );
}

function ThreadHeader(props: { chat: Chat; inbox: Inbox; children?: ReactNode; back?: string }) {
  return (
    <header className="flex h-14 shrink-0 items-center gap-3 border-b px-3">
      <span className={props.back}>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Volver a las conversaciones"
          onClick={() => props.inbox.select(undefined)}
        >
          <ArrowLeftIcon aria-hidden />
        </Button>
      </span>
      <Avatar name={props.chat.name} />
      <div className="min-w-0 flex-1">
        <h2 className="flex items-center gap-2 text-sm font-medium">
          <span className="truncate">{props.chat.name}</span>
          <VisibilityMark chat={props.chat} />
        </h2>
        <p className="text-muted-foreground truncate text-xs">{props.chat.phone}</p>
      </div>
      {props.children}
    </header>
  );
}

function DayMark({ day, history }: { day: string; history: boolean }) {
  return (
    <p className="text-muted-foreground flex items-center justify-center gap-1.5 py-2 text-xs">
      {day}
      {history && " · Importado del teléfono"}
    </p>
  );
}

// A: two panes

function initialsOf(name: string) {
  if (!/^[A-Za-zÁ-ú]/.test(name)) return "#";
  const words = name.split(" ").slice(0, 2);
  return words.map((word) => word.charAt(0)).join("");
}

function ConversationItem({ chat, inbox }: { chat: Chat; inbox: Inbox }) {
  const last = chat.messages.at(-1);
  return (
    <Item
      size="xs"
      className="aria-pressed:bg-muted hover:bg-muted flex-nowrap text-start"
      render={
        <ButtonPart
          aria-pressed={inbox.open?.id === chat.id}
          onClick={() => inbox.select(chat.id)}
        />
      }
    >
      <ItemMedia>
        <SioAvatar aria-hidden>
          <AvatarFallback className="text-xs">{initialsOf(chat.name)}</AvatarFallback>
        </SioAvatar>
      </ItemMedia>
      <ItemContent className="min-w-0">
        <ItemTitle className={`block w-full truncate ${chat.unread ? "font-semibold" : ""}`}>
          {chat.name}
        </ItemTitle>
        <ItemDescription className="flex items-center gap-1.5">
          {last?.fromMe && <StatusIcon status={last.status} />}
          <span className="truncate">{preview(last)}</span>
        </ItemDescription>
      </ItemContent>
      <ItemActions className="shrink-0 flex-col items-end gap-1">
        <span className="text-muted-foreground text-xs">
          {last?.day === "Hoy" ? last.time : last?.day}
        </span>
        <span className="flex h-5 items-center gap-1">
          {chat.visibility === "ignored" && <Badge variant="secondary">Ignorada</Badge>}
          {chat.unread > 0 && (
            <Badge size="sm" aria-label={`${chat.unread} sin leer`}>
              {chat.unread}
            </Badge>
          )}
        </span>
      </ItemActions>
    </Item>
  );
}

const filters = [
  { value: "all", label: "Todas" },
  { value: "unread", label: "Sin leer" },
  { value: "hidden", label: "Ocultas" },
] as const;
type Filter = (typeof filters)[number]["value"];

export function VariantA(inbox: Inbox) {
  const [showing, setShowing] = useState<Filter>("all");
  const matches = (chat: Chat, filter: Filter) =>
    filter === "hidden"
      ? chat.visibility === "hidden"
      : chat.visibility !== "hidden" && (filter === "all" || chat.unread > 0);
  const shown = inbox.chats.filter((chat) => matches(chat, showing));
  const count = (filter: Filter) => inbox.chats.filter((chat) => matches(chat, filter)).length;
  return (
    <div className={`flex min-h-0 ${height}`}>
      <section
        aria-label="Conversaciones"
        className={`flex w-full flex-col md:w-80 md:shrink-0 md:border-r ${inbox.open ? "max-md:hidden" : ""}`}
      >
        <PageHeader title="Conversaciones" />
        <div className="flex flex-col gap-2 p-3">
          <InputGroup>
            <InputGroupInput
              aria-label="Buscar conversación"
              placeholder="Buscar por nombre o teléfono"
            />
            <InputGroupAddon>
              <SearchIcon aria-hidden />
            </InputGroupAddon>
          </InputGroup>
          <ToggleGroup
            aria-label="Qué conversaciones ver"
            variant="outline"
            size="sm"
            spacing={1}
            deselectable={false}
            value={[showing]}
            onValueChange={(value) => {
              const next = filters.find((filter) => value.includes(filter.value));
              if (next) setShowing(next.value);
            }}
          >
            {filters.map(({ value, label }) => (
              <ToggleGroupItem key={value} value={value}>
                {label}
                {value !== "all" && count(value) > 0 && (
                  <Badge size="sm" variant={value === "unread" ? "default" : "secondary"}>
                    {count(value)}
                  </Badge>
                )}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
        <ItemGroup className="min-h-0 flex-1 gap-0.5! overflow-y-auto p-2 pt-0">
          {shown.map((chat) => (
            <ConversationItem key={chat.id} chat={chat} inbox={inbox} />
          ))}
        </ItemGroup>
      </section>
      {inbox.open ? (
        <section aria-label="Conversación" className="flex min-w-0 flex-1 flex-col">
          <ThreadHeader chat={inbox.open} inbox={inbox} back="md:hidden">
            <VisibilityMenu chat={inbox.open} inbox={inbox} />
          </ThreadHeader>
          <PrototypeThread
            days={days(inbox.open.messages)}
            status={(message) => <StatusIcon status={message.status} />}
          />
          <div className="flex flex-col gap-2 p-3 pt-0">
            {inbox.away && (
              <Alert variant="warning" role="status">
                <MonitorOffIcon aria-hidden />
                <AlertTitle>La computadora de la oficina está apagada</AlertTitle>
                <AlertDescription>Tus respuestas salen cuando vuelva.</AlertDescription>
              </Alert>
            )}
            <PrototypeComposer key={inbox.open.id} onSend={inbox.send} />
          </div>
        </section>
      ) : (
        <NothingOpen />
      )}
    </div>
  );
}

// B: a full-width list, and a page per conversation

function WideRow({ chat, inbox }: { chat: Chat; inbox: Inbox }) {
  const last = chat.messages.at(-1);
  const set = (visibility: Visibility) => inbox.setVisibility(chat.id, visibility);
  return (
    <li className="hover:bg-muted/50 flex items-center gap-2 border-b px-3 md:gap-4">
      <Button variant="ghost" size="line" onClick={() => inbox.select(chat.id)}>
        <span className="flex w-6 shrink-0 justify-center">
          <Unread count={chat.unread} />
        </span>
        <span
          className={`truncate max-md:flex-1 md:w-52 ${chat.unread ? "font-semibold" : "font-medium"}`}
        >
          {chat.name}
        </span>
        <span className="text-muted-foreground flex min-w-0 flex-1 items-center gap-1.5 font-normal max-md:hidden">
          {last?.fromMe && <StatusIcon status={last.status} />}
          <span className="truncate">{preview(last)}</span>
        </span>
        <VisibilityMark chat={chat} />
        <span className="text-muted-foreground w-14 text-right text-xs font-normal">
          {last?.day === "Hoy" ? last.time : last?.day}
        </span>
      </Button>
      <span className="flex max-md:hidden">
        {chat.visibility === "active" ? (
          <Button variant="ghost" size="icon" aria-label="Ignorar" onClick={() => set("ignored")}>
            <BellOffIcon aria-hidden />
          </Button>
        ) : (
          <Button variant="ghost" size="icon" aria-label="Restaurar" onClick={() => set("active")}>
            <ArchiveRestoreIcon aria-hidden />
          </Button>
        )}
        {chat.visibility !== "hidden" && (
          <Button variant="ghost" size="icon" aria-label="Ocultar" onClick={() => set("hidden")}>
            <EyeOffIcon aria-hidden />
          </Button>
        )}
      </span>
    </li>
  );
}

function AwayStrip({ inbox }: { inbox: Inbox }) {
  const waiting = inbox.chats
    .flatMap((chat) => chat.messages)
    .filter((message) => message.status === "waiting").length;
  if (!inbox.away) return null;
  return (
    <p className="bg-warning/15 text-warning-foreground flex shrink-0 items-center justify-center gap-2 px-3 py-2 text-sm">
      <MonitorOffIcon aria-hidden className="size-4 shrink-0" />
      La computadora está apagada. Los mensajes llegan más tarde
      {waiting > 0 && ` y ${waiting} ${waiting === 1 ? "respuesta espera" : "respuestas esperan"}`}.
    </p>
  );
}

const sections = {
  pending: "Para responder",
  answered: "Al día",
  ignored: "Ignoradas",
  hidden: "Ocultas",
};

export function VariantB(inbox: Inbox) {
  const [tab, setTab] = useState<keyof typeof sections>("pending");
  const inTab = (chat: Chat, key: keyof typeof sections) => {
    if (chat.visibility !== "active") return chat.visibility === key;
    return (chat.messages.at(-1)?.fromMe ? "answered" : "pending") === key;
  };
  const shown = inbox.chats.filter((chat) => inTab(chat, tab));
  const label = (key: keyof typeof sections) =>
    `${sections[key]} ${inbox.chats.filter((chat) => inTab(chat, key)).length}`;

  if (!inbox.open) {
    return (
      <div className={`flex min-h-0 flex-col ${height}`}>
        <PageHeader title="Conversaciones" />
        <AwayStrip inbox={inbox} />
        <div className="flex flex-wrap items-center gap-3 border-b p-3">
          <span className="flex max-w-full overflow-x-auto">
            <Segments
              label="Qué conversaciones ver"
              options={{
                pending: label("pending"),
                answered: label("answered"),
                ignored: label("ignored"),
                hidden: label("hidden"),
              }}
              value={tab}
              onChange={setTab}
            />
          </span>
          <New />
          <span className="flex max-md:w-full md:ml-auto md:w-72">
            <Search />
          </span>
        </div>
        <ul className="min-h-0 flex-1 overflow-y-auto">
          {shown.map((chat) => (
            <WideRow key={chat.id} chat={chat} inbox={inbox} />
          ))}
        </ul>
      </div>
    );
  }
  const at = shown.findIndex((chat) => chat.id === inbox.open?.id);
  const waiting = inbox.open.messages.filter((message) => message.status === "waiting");
  return (
    <div className={`flex min-h-0 flex-col ${height}`}>
      <ThreadHeader chat={inbox.open} inbox={inbox}>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Conversación anterior"
          disabled={at <= 0}
          onClick={() => inbox.select(shown[at - 1]?.id)}
        >
          <ChevronLeftIcon aria-hidden />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Conversación siguiente"
          disabled={at === -1 || at === shown.length - 1}
          onClick={() => inbox.select(shown[at + 1]?.id)}
        >
          <ChevronRightIcon aria-hidden />
        </Button>
        <VisibilityMenu chat={inbox.open} inbox={inbox} />
      </ThreadHeader>
      <AwayStrip inbox={inbox} />
      <div className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto">
        <div className="mx-auto flex w-full max-w-3xl flex-col p-4">
          {days(inbox.open.messages).map((group) => (
            <div key={group.day}>
              <DayMark day={group.day} history={group.history} />
              {group.messages
                .filter((message) => message.status !== "waiting")
                .map((message) => (
                  <div
                    key={message.id}
                    className={`my-1 flex flex-col gap-0.5 border-l-2 py-1 pl-3 text-sm ${message.fromMe ? "border-emerald-500" : "border-border"}`}
                  >
                    <span className="flex items-center gap-2 text-xs">
                      <span className="font-medium">
                        {message.fromMe ? "Repuestos Prueba" : inbox.open?.name}
                      </span>
                      <span className="text-muted-foreground">
                        {message.time}
                        {message.fromPhone && " · desde el teléfono"}
                        {message.edited && " · editado"}
                      </span>
                      {message.reaction}
                      <span className="text-muted-foreground ml-auto">
                        <StatusIcon status={message.status} label />
                      </span>
                    </span>
                    <div className="wrap-anywhere whitespace-pre-wrap">
                      <MessageBody message={message} />
                    </div>
                  </div>
                ))}
            </div>
          ))}
        </div>
      </div>
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-2 p-4 pt-0">
        {waiting.length > 0 && (
          <div className="rounded-lg border border-dashed p-3 text-sm">
            <p className="text-muted-foreground mb-1 flex items-center gap-1.5 text-xs">
              <ClockIcon aria-hidden className="size-3.5" />
              Salen en este orden cuando vuelva la computadora
            </p>
            <ol className="list-inside list-decimal">
              {waiting.map((message) => (
                <li key={message.id}>{message.text}</li>
              ))}
            </ol>
          </div>
        )}
        <Composer key={inbox.open.id} onSend={inbox.send} />
      </div>
    </div>
  );
}

// C: three panes

const visibilityCopy: Record<Visibility, { label: string; description: string }> = {
  active: { label: "Activa", description: "Está en la bandeja y el asistente la lee." },
  ignored: { label: "Ignorada", description: "Sigue en la bandeja, pero el asistente no la lee." },
  hidden: {
    label: "Oculta",
    description: "Sale de la bandeja. Se sigue guardando todo lo que llegue.",
  },
};

function Details(props: { chat: Chat; inbox: Inbox }) {
  return (
    <aside aria-label="Detalles" className="flex w-72 shrink-0 border-l max-xl:hidden">
      <DetailsBody {...props} />
    </aside>
  );
}

function DetailsBody({ chat, inbox }: { chat: Chat; inbox: Inbox }) {
  const files = chat.messages.filter(({ kind }) => kind === "image" || kind === "document");
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-6 overflow-y-auto p-4 text-sm">
      <div className="flex flex-col items-center gap-2 pt-4 text-center">
        <Avatar name={chat.name} large />
        <h2 className="text-base font-medium">{chat.name}</h2>
        <p className="text-muted-foreground">{chat.phone}</p>
      </div>
      <div className="flex flex-col gap-2">
        <h3 className="flex items-center gap-2 font-medium">
          En la bandeja <New />
        </h3>
        <Segments
          label="En la bandeja"
          options={{
            active: visibilityCopy.active.label,
            ignored: visibilityCopy.ignored.label,
            hidden: visibilityCopy.hidden.label,
          }}
          value={chat.visibility}
          onChange={(visibility) => inbox.setVisibility(chat.id, visibility)}
        />
        <p className="text-muted-foreground text-xs">
          {visibilityCopy[chat.visibility].description}
        </p>
      </div>
      <div className="flex flex-col gap-2">
        <h3 className="font-medium">Fotos y archivos</h3>
        {files.length === 0 && <p className="text-muted-foreground">Todavía no hay.</p>}
        {files.map((file) => (
          <span key={file.id} className="flex items-center gap-2">
            {file.kind === "image" ? (
              <ImageIcon aria-hidden className="size-4 shrink-0" />
            ) : (
              <FileTextIcon aria-hidden className="size-4 shrink-0" />
            )}
            <span className="truncate">{file.fileName ?? "Foto"}</span>
            <span className="text-muted-foreground ml-auto text-xs">{file.day}</span>
          </span>
        ))}
      </div>
      <p className="text-muted-foreground rounded-lg border border-dashed p-3 text-xs">
        Más adelante, acá van el cliente, sus vehículos y la oportunidad.
      </p>
    </div>
  );
}

export function VariantC(inbox: Inbox) {
  const [showing, setShowing] = useState<Visibility>("active");
  const shown = inbox.chats.filter(({ visibility }) => visibility === showing);
  const titles = { active: "Activas", ignored: "Ignoradas", hidden: "Ocultas" };
  return (
    <div className={`flex min-h-0 ${height}`}>
      <section
        aria-label="Conversaciones"
        className={`flex w-full flex-col md:w-72 md:shrink-0 md:border-r ${inbox.open ? "max-md:hidden" : ""}`}
      >
        <PageHeader title="Conversaciones" />
        <div className="flex flex-col gap-2 p-3">
          <Search />
          <Menu>
            <MenuTrigger className={`${buttonClass("ghost")} self-start`}>
              {titles[showing]}
              <ChevronRightIcon aria-hidden className="rotate-90" />
            </MenuTrigger>
            <MenuContent>
              <MenuItem value="active" onClick={() => setShowing("active")}>
                Activas
              </MenuItem>
              <MenuItem value="ignored" onClick={() => setShowing("ignored")}>
                Ignoradas
              </MenuItem>
              <MenuItem value="hidden" onClick={() => setShowing("hidden")}>
                Ocultas
              </MenuItem>
            </MenuContent>
          </Menu>
          {inbox.away && (
            <div className="bg-warning/15 text-warning-foreground rounded-lg p-3 text-sm">
              <p className="flex items-center gap-2 font-medium">
                <MonitorOffIcon aria-hidden className="size-4" /> Computadora apagada
              </p>
              <p>Los mensajes llegan más tarde y las respuestas esperan.</p>
            </div>
          )}
        </div>
        <div className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto p-2 pt-0">
          {shown.map((chat) => (
            <ChatRow key={chat.id} chat={chat} inbox={inbox} />
          ))}
        </div>
      </section>
      {inbox.open ? (
        <>
          <section aria-label="Conversación" className="flex min-w-0 flex-1 flex-col">
            <ThreadHeader chat={inbox.open} inbox={inbox} back="md:hidden">
              <span className="xl:hidden">
                <Drawer side="right">
                  <DrawerTrigger aria-label="Ver detalles" className={buttonClass("ghost", "icon")}>
                    <InfoIcon aria-hidden />
                  </DrawerTrigger>
                  <DrawerContent title="Detalles">
                    <DetailsBody chat={inbox.open} inbox={inbox} />
                  </DrawerContent>
                </Drawer>
              </span>
            </ThreadHeader>
            <div className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto p-4">
              <div className="flex flex-col gap-1">
                {days(inbox.open.messages).map((group) => (
                  <div key={group.day} className="flex flex-col gap-1">
                    <DayMark day={group.day} history={group.history} />
                    {group.messages.map((message, index) => {
                      const next = group.messages[index + 1];
                      const endsRun =
                        next?.fromMe !== message.fromMe || message.status !== next.status;
                      return (
                        <div key={message.id} className="flex flex-col">
                          {message.status === "waiting" ? (
                            <div className="max-w-[70%] self-end rounded-xl border border-dashed px-3 py-1.5 text-sm whitespace-pre-wrap">
                              {message.text}
                            </div>
                          ) : (
                            <Bubble message={message} />
                          )}
                          {(endsRun || message.edited || message.fromPhone) && (
                            <span
                              className={`text-muted-foreground flex items-center gap-1 px-1 pt-0.5 pb-2 text-xs ${message.fromMe ? "self-end" : ""}`}
                            >
                              {message.fromPhone && "Desde el teléfono · "}
                              {message.edited && "Editado · "}
                              {message.time}
                              <StatusIcon status={message.status} label />
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
            <div className="p-3 pt-0">
              <Composer key={inbox.open.id} onSend={inbox.send} />
            </div>
          </section>
          <Details chat={inbox.open} inbox={inbox} />
        </>
      ) : (
        <NothingOpen />
      )}
    </div>
  );
}

export function PrototypeInbox({ search }: { search: Search }) {
  const navigate = useNavigate();
  const [chats, setChats] = useState(initialChats);
  const away = search.computadora === "apagada";
  const go = (change: Partial<Search>) =>
    void navigate({ to: "/conversaciones", search: { ...search, ...change }, replace: true });
  const step = (by: 1 | -1) =>
    go({
      variant: order[(order.indexOf(search.variant) + by + order.length) % order.length] ?? "A",
    });
  useVariantKeys(step);

  const change = (id: string | undefined, to: (chat: Chat) => Chat) =>
    setChats((all) => all.map((chat) => (chat.id === id ? to(chat) : chat)));
  const inbox: Inbox = {
    chats,
    open: chats.find((chat) => chat.id === search.chat),
    away,
    select(id) {
      change(id, (chat) => ({ ...chat, unread: 0 }));
      go({ chat: id });
    },
    send(text) {
      change(search.chat, (chat) => ({
        ...chat,
        messages: [
          ...chat.messages,
          {
            id: crypto.randomUUID(),
            fromMe: true,
            day: "Hoy",
            time: "09:30",
            kind: "text",
            text,
            status: away ? "waiting" : "sent",
          },
        ],
      }));
    },
    setVisibility: (id, visibility) => change(id, (chat) => ({ ...chat, visibility })),
  };

  return (
    <>
      {search.variant === "A" && <VariantA {...inbox} />}
      {search.variant === "B" && <VariantB {...inbox} />}
      {search.variant === "C" && <VariantC {...inbox} />}
      {import.meta.env.DEV && (
        <div className="bg-foreground text-background fixed top-1 left-1/2 z-50 flex -translate-x-1/2 items-center gap-1 rounded-full px-2 py-1 text-xs whitespace-nowrap shadow-lg">
          <Button
            variant="ghost"
            size="icon"
            aria-label="Variante anterior"
            onClick={() => step(-1)}
          >
            <ChevronLeftIcon aria-hidden />
          </Button>
          <span className="font-medium">
            {search.variant} <span className="max-md:hidden">({variantNames[search.variant]})</span>
          </span>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Variante siguiente"
            onClick={() => step(1)}
          >
            <ChevronRightIcon aria-hidden />
          </Button>
          <Button
            variant="ghost"
            onClick={() => go({ computadora: away ? "conectada" : "apagada" })}
          >
            Computadora {search.computadora}
          </Button>
        </div>
      )}
    </>
  );
}

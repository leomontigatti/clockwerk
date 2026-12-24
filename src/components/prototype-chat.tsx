// PROTOTYPE for issue 3, variant A after the owner's pick: the thread drawn with shadcn's
// `message`, `bubble`, `marker` and `input-group` styles, as mirana's inbox does.
import { Textarea } from "@ui-sdk/react/textarea";
import {
  DotIcon,
  FileTextIcon,
  ImageIcon,
  MicIcon,
  PaperclipIcon,
  PlayIcon,
  SendHorizontalIcon,
  SmartphoneIcon,
  UserIcon,
} from "lucide-react";
import { useState } from "react";
import type { ReactNode } from "react";

import { Button } from "#/components/ui/button.tsx";
import type { Msg } from "#/dev/prototype-inbox-data.ts";

const minutes = (time: string) => {
  const [hour = 0, minute = 0] = time.split(":").map(Number);
  return hour * 60 + minute;
};

/** One sender's messages in a row: each less than 5 minutes after the last, in one status. */
function runsOf(messages: Msg[]) {
  const runs: Msg[][] = [];
  for (const message of messages) {
    const last = runs.at(-1)?.at(-1);
    const continues =
      last?.fromMe === message.fromMe &&
      last.status === message.status &&
      last.fromPhone === message.fromPhone &&
      minutes(message.time) - minutes(last.time) < 5;
    if (continues) runs.at(-1)?.push(message);
    else runs.push([message]);
  }
  return runs;
}

function Marker({ children }: { children: ReactNode }) {
  return (
    <div className="text-muted-foreground before:bg-border after:bg-border flex min-h-4 w-full items-center gap-2 text-sm before:mr-1 before:h-px before:flex-1 after:ml-1 after:h-px after:flex-1">
      {children}
    </div>
  );
}

function Said({ message }: { message: Msg }) {
  if (message.deleted) return <span className="text-muted-foreground">Mensaje eliminado</span>;
  switch (message.kind) {
    case "image":
      return (
        <span className="flex flex-col gap-2">
          <span className="bg-foreground/10 flex h-44 w-64 max-w-full items-center justify-center rounded-lg">
            <ImageIcon aria-label="Foto" className="size-6 opacity-50" />
          </span>
          {message.text}
        </span>
      );
    case "document":
      return (
        <span className="flex flex-col gap-2">
          <span className="flex items-center gap-2 rounded-lg border border-current/20 p-2">
            <FileTextIcon aria-hidden className="size-4 shrink-0" />
            <span className="min-w-0 truncate">{message.fileName}</span>
          </span>
          {message.text}
        </span>
      );
    case "voice":
      return (
        <span className="flex w-56 max-w-full items-center gap-2">
          <Button variant="ghost" size="icon" aria-label="Escuchar">
            <PlayIcon aria-hidden />
          </Button>
          <span className="bg-foreground/20 h-1 flex-1 rounded-full" />
          <span className="text-xs tabular-nums">{message.length}</span>
        </span>
      );
    case "unsupported":
      return (
        <span className="text-muted-foreground flex items-center gap-1.5">
          <SmartphoneIcon aria-hidden className="size-4" />
          {message.text}: se ve en el teléfono
        </span>
      );
    case "text":
      return message.text;
  }
}

function bubbleTone(message: Msg) {
  if (message.status === "waiting" || message.deleted) return "border-border bg-background";
  return message.fromMe
    ? "border-transparent bg-primary text-primary-foreground"
    : "border-transparent bg-muted";
}

function Run(props: { messages: Msg[]; status: (message: Msg) => ReactNode }) {
  const last = props.messages.at(-1);
  if (!last) return null;
  const SenderIcon = last.fromPhone ? SmartphoneIcon : UserIcon;
  return (
    <div className={`flex min-w-0 flex-col gap-2 ${last.fromMe ? "items-end" : "items-start"}`}>
      {props.messages.map((message) => (
        <div
          key={message.id}
          className={`relative flex max-w-[80%] flex-col ${message.reaction ? "mb-4" : ""}`}
        >
          <div
            className={`w-fit max-w-full overflow-hidden rounded-xl border px-3 py-2 text-sm leading-relaxed wrap-break-word whitespace-pre-wrap ${bubbleTone(message)}`}
          >
            <Said message={message} />
          </div>
          {message.reaction && (
            <span className="bg-muted ring-background absolute right-3 bottom-0 translate-y-3/4 rounded-full px-1.5 py-0.5 text-sm ring-3">
              {message.reaction}
            </span>
          )}
        </div>
      ))}
      <div className="text-muted-foreground flex max-w-full items-center gap-1 px-3 text-xs font-medium">
        {last.fromMe && (
          <>
            <SenderIcon aria-hidden className="size-4 shrink-0" />
            {last.fromPhone ? "Desde el teléfono" : "Ana Prueba"}
            <DotIcon aria-hidden className="size-4 shrink-0" />
          </>
        )}
        {props.messages.some(({ edited }) => edited) && "Editado "}
        {last.time}
        {props.status(last)}
      </div>
    </div>
  );
}

export function PrototypeThread(props: {
  days: { day: string; history: boolean; messages: Msg[] }[];
  status: (message: Msg) => ReactNode;
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto mask-[linear-gradient(to_bottom,transparent,black_2rem)] px-4 [scrollbar-width:none]">
      <div className="flex flex-col gap-6 py-6">
        {props.days.map((group) => (
          <div key={group.day} className="flex flex-col gap-6">
            <Marker>
              {group.day}
              {group.history && " · Importado del teléfono"}
            </Marker>
            {runsOf(group.messages).map((run) => (
              <Run key={run[0]?.id} messages={run} status={props.status} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function PrototypeComposer(props: { onSend: (text: string) => void }) {
  const [text, setText] = useState("");
  function send() {
    if (text.trim()) {
      props.onSend(text.trim());
      setText("");
    }
  }
  return (
    <div className="flex items-end gap-2">
      <div className="border-input focus-within:border-ring focus-within:ring-ring/50 dark:bg-input/30 flex min-w-0 flex-1 items-end rounded-lg border transition-colors focus-within:ring-3">
        <Textarea
          aria-label="Respuesta"
          placeholder="Escribí una respuesta"
          rows={1}
          autoResize
          submitShortcut="enter"
          onSubmit={send}
          value={text}
          onValueChange={setText}
          className="placeholder:text-muted-foreground max-h-40 min-w-0 flex-1 resize-none bg-transparent px-2.5 py-1.5 text-base outline-none md:text-sm"
        />
        <Button variant="ghost" size="icon" aria-label="Adjuntar una foto o un PDF">
          <PaperclipIcon aria-hidden />
        </Button>
      </div>
      {text.trim() ? (
        <Button size="icon" aria-label="Enviar" onClick={send}>
          <SendHorizontalIcon aria-hidden />
        </Button>
      ) : (
        <Button size="icon" aria-label="Grabar un mensaje de voz">
          <MicIcon aria-hidden />
        </Button>
      )}
    </div>
  );
}

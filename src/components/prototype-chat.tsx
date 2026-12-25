// PROTOTYPE for issue 3, variant A: the thread built from shadcn.io's components on UI SDK
// (`message`, `bubble`, `marker`, `message-scroller`, `input-group`, `attachment`,
// `image-zoom`, `audio-player`), copied into `src/components/sio` by the shadcn CLI.
import {
  ArrowUpIcon,
  DotIcon,
  FileTextIcon,
  MicIcon,
  PaperclipIcon,
  SmartphoneIcon,
  UserIcon,
} from "lucide-react";
import { useState } from "react";
import type { ReactNode } from "react";

import {
  Attachment,
  AttachmentContent,
  AttachmentDescription,
  AttachmentMedia,
  AttachmentTitle,
} from "#/components/sio/attachment.tsx";
import {
  AudioPlayer,
  AudioPlayerControlBar,
  AudioPlayerDurationDisplay,
  AudioPlayerElement,
  AudioPlayerPlayButton,
  AudioPlayerTimeRange,
} from "#/components/sio/audio-player.tsx";
import { Bubble, BubbleContent, BubbleGroup, BubbleReactions } from "#/components/sio/bubble.tsx";
import { ImageZoom } from "#/components/sio/image-zoom.tsx";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupTextarea,
} from "#/components/sio/input-group.tsx";
import { Marker, MarkerContent } from "#/components/sio/marker.tsx";
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "#/components/sio/message-scroller.tsx";
import { Message, MessageContent, MessageFooter } from "#/components/sio/message.tsx";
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

function toneOf(message: Msg) {
  if (message.status === "waiting" || message.deleted) return "outline";
  return message.fromMe ? "default" : "muted";
}

function Text({ message, children }: { message: Msg; children: ReactNode }) {
  return (
    <Bubble align={message.fromMe ? "end" : "start"} variant={toneOf(message)}>
      <BubbleContent className="whitespace-pre-wrap">{children}</BubbleContent>
      {message.reaction && (
        <BubbleReactions role="img" aria-label={`Reacción: ${message.reaction}`}>
          {message.reaction}
        </BubbleReactions>
      )}
    </Bubble>
  );
}

function Said({ message }: { message: Msg }) {
  if (message.deleted) return <Text message={message}>Mensaje eliminado</Text>;
  const caption = message.text && <Text message={message}>{message.text}</Text>;
  switch (message.kind) {
    case "image":
      return (
        <>
          <div className="w-64 max-w-[80%] overflow-hidden rounded-xl">
            <ImageZoom
              src="/prototype/foto.svg"
              alt="Foto"
              width={640}
              height={440}
              triggerLabel="Ampliar"
              closeLabel="Cerrar"
            />
          </div>
          {caption}
        </>
      );
    case "document":
      return (
        <>
          <Attachment className="max-w-[80%]">
            <AttachmentMedia>
              <FileTextIcon aria-hidden />
            </AttachmentMedia>
            <AttachmentContent>
              <AttachmentTitle>{message.fileName}</AttachmentTitle>
              <AttachmentDescription>PDF</AttachmentDescription>
            </AttachmentContent>
          </Attachment>
          {caption}
        </>
      );
    case "voice":
      return (
        <Bubble align={message.fromMe ? "end" : "start"} variant="muted">
          <BubbleContent>
            <AudioPlayer className="w-60 max-w-full">
              <AudioPlayerElement src="/prototype/voz.wav" />
              <AudioPlayerControlBar>
                <AudioPlayerPlayButton variant="outline" />
                <AudioPlayerTimeRange className="**:data-[slot=slider-track]:bg-foreground/20" />
                <AudioPlayerDurationDisplay />
              </AudioPlayerControlBar>
            </AudioPlayer>
          </BubbleContent>
        </Bubble>
      );
    case "unsupported":
      return <Text message={message}>{message.text}: se ve en el teléfono</Text>;
    case "text":
      return <Text message={message}>{message.text}</Text>;
  }
}

function Run(props: { messages: Msg[]; status: (message: Msg) => ReactNode }) {
  const last = props.messages.at(-1);
  if (!last) return null;
  const SenderIcon = last.fromPhone ? SmartphoneIcon : UserIcon;
  return (
    <Message align={last.fromMe ? "end" : "start"}>
      <MessageContent>
        <BubbleGroup className="w-full group-data-[align=end]/message:items-end">
          {props.messages.map((message) => (
            <div
              key={message.id}
              className={`flex w-full flex-col gap-2 ${message.fromMe ? "items-end" : "items-start"} ${message.reaction ? "mb-4" : ""}`}
            >
              <Said message={message} />
            </div>
          ))}
        </BubbleGroup>
        <MessageFooter className="gap-1">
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
        </MessageFooter>
      </MessageContent>
    </Message>
  );
}

export function PrototypeThread(props: {
  days: { day: string; history: boolean; messages: Msg[] }[];
  status: (message: Msg) => ReactNode;
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <MessageScrollerProvider autoScroll>
        <MessageScroller>
          <MessageScrollerViewport className="[scrollbar-width:none]">
            <MessageScrollerContent className="gap-6 px-4 py-6">
              {props.days.flatMap((group) => [
                <MessageScrollerItem key={group.day}>
                  <Marker variant="separator">
                    <MarkerContent>
                      {group.day}
                      {group.history && " · Importado del teléfono"}
                    </MarkerContent>
                  </Marker>
                </MessageScrollerItem>,
                ...runsOf(group.messages).map((run) => (
                  <MessageScrollerItem key={run[0]?.id} messageId={run[0]?.id}>
                    <Run messages={run} status={props.status} />
                  </MessageScrollerItem>
                )),
              ])}
            </MessageScrollerContent>
          </MessageScrollerViewport>
          <MessageScrollerButton />
        </MessageScroller>
      </MessageScrollerProvider>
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
    <InputGroup>
      <InputGroupTextarea
        aria-label="Respuesta"
        placeholder="Escribí una respuesta"
        rows={1}
        autoResize
        submitShortcut="enter"
        onSubmit={send}
        value={text}
        onValueChange={setText}
        className="max-h-40 min-h-0 px-3 pt-2.5 pb-1"
      />
      <InputGroupAddon align="block-end">
        <InputGroupButton size="icon-sm" aria-label="Adjuntar una foto o un PDF">
          <PaperclipIcon aria-hidden />
        </InputGroupButton>
        <InputGroupButton size="icon-sm" aria-label="Grabar un mensaje de voz">
          <MicIcon aria-hidden />
        </InputGroupButton>
        <InputGroupButton
          size="icon-sm"
          variant="default"
          pill
          className="ms-auto"
          aria-label="Enviar"
          disabled={!text.trim()}
          onClick={send}
        >
          <ArrowUpIcon aria-hidden />
        </InputGroupButton>
      </InputGroupAddon>
    </InputGroup>
  );
}

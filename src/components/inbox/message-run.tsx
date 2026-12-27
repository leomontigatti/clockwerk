import { Button as ButtonPart } from "@ui-sdk/react/button";
import { DotIcon, FileTextIcon, SmartphoneIcon, UserIcon } from "lucide-react";
import { useState } from "react";
import type { ReactNode } from "react";

import { MessageStatusIcon } from "#/components/inbox/message-status.tsx";
import {
  Attachment,
  AttachmentContent,
  AttachmentDescription,
  AttachmentMedia,
  AttachmentTitle,
  AttachmentTrigger,
} from "#/components/ui/attachment.tsx";
import {
  AudioPlayer,
  AudioPlayerControlBar,
  AudioPlayerDurationDisplay,
  AudioPlayerElement,
  AudioPlayerPlayButton,
  AudioPlayerTimeRange,
} from "#/components/ui/audio-player.tsx";
import { Bubble, BubbleContent, BubbleGroup, BubbleReactions } from "#/components/ui/bubble.tsx";
import { ImageZoom } from "#/components/ui/image-zoom.tsx";
import { Message, MessageContent, MessageFooter } from "#/components/ui/message.tsx";
import { Skeleton } from "#/components/ui/skeleton.tsx";
import { useElapsed } from "#/hooks/use-elapsed.ts";
import { timeOf } from "#/lib/dates.ts";
import { unsupportedLabel } from "#/lib/inbox-copy.ts";
import type { ShownMessage } from "#/lib/inbox-queries.ts";
import { cn } from "#/lib/utils.ts";

/** Whether it can still not go out: shown lighter than what went. */
const isWaiting = ({ status }: ShownMessage) => status === "waiting" || status === "sending";

function Said({ message, children }: { message: ShownMessage; children: ReactNode }) {
  const isPlain = message.deleted || isWaiting(message);
  const tone = message.fromMe ? "default" : "muted";
  return (
    <Bubble align={message.fromMe ? "end" : "start"} variant={isPlain ? "outline" : tone}>
      <BubbleContent className="wrap-anywhere whitespace-pre-wrap">{children}</BubbleContent>
    </Bubble>
  );
}

function Text({ message }: { message: ShownMessage }) {
  return message.text === null ? null : (
    <Said message={message}>
      {message.text}
      {message.truncated && <span className="opacity-70"> … Sigue en el teléfono</span>}
    </Said>
  );
}

const fileUrl = (message: ShownMessage) => `/api/mensajes/${message.id}/archivo`;

interface FileProps {
  message: ShownMessage;
  /** Its file is still on its way: the same shape, with nothing to open yet. */
  awaited: boolean;
}

function Photo({ message, awaited }: FileProps) {
  // One that was awaited keeps the box until it is drawn, so the chat moves once.
  const [holdsPlace, setHoldsPlace] = useState(awaited);
  const release = () => setHoldsPlace(false);
  return (
    <div
      aria-busy={awaited}
      className={cn(
        "bg-muted w-64 max-w-[80%] overflow-hidden rounded-xl",
        holdsPlace && "aspect-3/2",
      )}
    >
      {awaited ? (
        <Skeleton
          role="img"
          aria-hidden={false}
          aria-label="Foto"
          className="bg-foreground/10 size-full"
        />
      ) : (
        <ImageZoom
          src={fileUrl(message)}
          alt="Foto"
          className="min-h-24"
          triggerLabel="Ampliar"
          closeLabel="Cerrar"
          onLoad={release}
          onError={release}
        />
      )}
    </div>
  );
}

function Document({ message, awaited }: FileProps) {
  const name = message.fileName ?? "Archivo";
  const extension = /\.(\w{1,5})$/.exec(name)?.[1];
  return (
    <Attachment
      aria-busy={awaited}
      state={awaited ? "processing" : "done"}
      className={cn("max-w-[80%]", awaited && "opacity-60")}
    >
      <AttachmentMedia>
        <FileTextIcon aria-hidden />
      </AttachmentMedia>
      <AttachmentContent>
        <AttachmentTitle>{name}</AttachmentTitle>
        <AttachmentDescription>{extension?.toUpperCase() ?? "Archivo"}</AttachmentDescription>
      </AttachmentContent>
      {!awaited && (
        <AttachmentTrigger
          aria-label={`Abrir ${name}`}
          render={
            <ButtonPart render={<a href={fileUrl(message)} target="_blank" rel="noreferrer" />} />
          }
        />
      )}
    </Attachment>
  );
}

function VoiceNote({ message, awaited }: FileProps) {
  return (
    <Bubble align={message.fromMe ? "end" : "start"} variant="muted">
      <BubbleContent aria-busy={awaited}>
        <AudioPlayer className="w-60 max-w-full">
          <AudioPlayerElement src={awaited ? undefined : fileUrl(message)} preload="metadata" />
          <AudioPlayerControlBar>
            <AudioPlayerPlayButton variant="outline" disabled={awaited} focusableWhenDisabled />
            <AudioPlayerTimeRange className="**:data-[slot=slider-track]:bg-foreground/20" />
            <AudioPlayerDurationDisplay />
          </AudioPlayerControlBar>
        </AudioPlayer>
      </BubbleContent>
    </Bubble>
  );
}

/** A file usually follows its message within seconds; from here on, it is said to be late. */
const lateMs = 60_000;

function LateNotice() {
  return (
    useElapsed(lateMs) && <p className="text-muted-foreground px-3 text-xs">Todavía no llegó</p>
  );
}

const files = {
  image: { name: "Foto", show: Photo },
  document: { name: "Archivo", show: Document },
  voice: { name: "Mensaje de voz", show: VoiceNote },
};

function Body({ message }: { message: ShownMessage }) {
  if (message.deleted) {
    return <Said message={message}>Mensaje eliminado</Said>;
  }
  if (message.kind === "unsupported") {
    return <Said message={message}>{unsupportedLabel(message.reason)}: se ve en el teléfono</Said>;
  }
  if (message.kind === "text") {
    return <Text message={message} />;
  }
  const { name, show: File } = files[message.kind];
  const state = message.media?.state;
  const awaited = state === "awaited";
  return (
    <>
      {awaited || state === "stored" ? (
        <File message={message} awaited={awaited} />
      ) : (
        <Said message={message}>{name}: miralo en el teléfono</Said>
      )}
      {awaited && <LateNotice />}
      <Text message={message} />
    </>
  );
}

function Reactions({ message }: { message: ShownMessage }) {
  const reactions = [message.theirReaction, message.ourReaction].filter((one) => one !== null);
  return reactions.length === 0 ? null : (
    // On the edge of whatever it answers: text, a photo or a voice note.
    <BubbleReactions
      role="img"
      aria-label={`Reacción: ${reactions.join(" ")}`}
      className="static mx-3 -mt-4 translate-y-0"
    >
      {reactions.join(" ")}
    </BubbleReactions>
  );
}

/** One sender's messages in a row (`daysOf`), with one line below: who, when, and what became of them. */
export function MessageRun({ messages }: { messages: readonly [ShownMessage, ...ShownMessage[]] }) {
  const last = messages.at(-1) ?? messages[0];
  const SenderIcon = last.sender === null ? SmartphoneIcon : UserIcon;
  return (
    <Message align={last.fromMe ? "end" : "start"}>
      <MessageContent>
        <BubbleGroup className="w-full group-data-[align=end]/message:items-end">
          {messages.map((message) => (
            <div
              key={message.id}
              className={`flex w-full flex-col gap-2 ${message.fromMe ? "items-end" : "items-start"}`}
            >
              <Body message={message} />
              <Reactions message={message} />
            </div>
          ))}
        </BubbleGroup>
        <MessageFooter className="gap-1">
          {last.fromMe && (
            <>
              <SenderIcon aria-hidden className="size-4 shrink-0" />
              {last.sender ?? "Desde el teléfono"}
              <DotIcon aria-hidden className="size-4 shrink-0" />
            </>
          )}
          {last.edited && "Editado "}
          {timeOf(last.at)}
          {last.status && <MessageStatusIcon status={last.status} error={last.error} explained />}
        </MessageFooter>
      </MessageContent>
    </Message>
  );
}

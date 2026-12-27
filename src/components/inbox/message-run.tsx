import { Button as ButtonPart } from "@ui-sdk/react/button";
import { DotIcon, FileTextIcon, SmartphoneIcon, UserIcon } from "lucide-react";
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
import { WhatsAppText } from "#/components/whatsapp-text.tsx";
import { timeOf } from "#/lib/dates.ts";
import { unsupportedLabel } from "#/lib/inbox-copy.ts";
import type { ShownMessage } from "#/lib/inbox-queries.ts";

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
      <WhatsAppText text={message.text} />
      {message.truncated && <span className="opacity-70"> … Sigue en el teléfono</span>}
    </Said>
  );
}

/** A file that is not here: on its way, or never to come. */
function MissingFile({ message, name }: { message: ShownMessage; name: string }) {
  return (
    <Said message={message}>
      {message.media?.state === "awaited"
        ? `${name}: todavía no llegó`
        : `${name}: miralo en el teléfono`}
    </Said>
  );
}

const fileUrl = (message: ShownMessage) => `/api/mensajes/${message.id}/archivo`;

function Photo({ message }: { message: ShownMessage }) {
  return (
    <div className="bg-muted w-64 max-w-[80%] overflow-hidden rounded-xl">
      <ImageZoom
        src={fileUrl(message)}
        alt="Foto"
        className="min-h-24"
        triggerLabel="Ampliar"
        closeLabel="Cerrar"
      />
    </div>
  );
}

function Document({ message }: { message: ShownMessage }) {
  const name = message.fileName ?? "Archivo";
  const extension = /\.(\w{1,5})$/.exec(name)?.[1];
  return (
    <Attachment className="max-w-[80%]">
      <AttachmentMedia>
        <FileTextIcon aria-hidden />
      </AttachmentMedia>
      <AttachmentContent>
        <AttachmentTitle>{name}</AttachmentTitle>
        <AttachmentDescription>{extension?.toUpperCase() ?? "Archivo"}</AttachmentDescription>
      </AttachmentContent>
      <AttachmentTrigger
        aria-label={`Abrir ${name}`}
        render={
          <ButtonPart render={<a href={fileUrl(message)} target="_blank" rel="noreferrer" />} />
        }
      />
    </Attachment>
  );
}

function VoiceNote({ message }: { message: ShownMessage }) {
  return (
    <Bubble align={message.fromMe ? "end" : "start"} variant="muted">
      <BubbleContent>
        <AudioPlayer className="w-60 max-w-full">
          <AudioPlayerElement src={fileUrl(message)} preload="metadata" />
          <AudioPlayerControlBar>
            <AudioPlayerPlayButton variant="outline" />
            <AudioPlayerTimeRange className="**:data-[slot=slider-track]:bg-foreground/20" />
            <AudioPlayerDurationDisplay />
          </AudioPlayerControlBar>
        </AudioPlayer>
      </BubbleContent>
    </Bubble>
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
  return (
    <>
      {message.media?.state === "stored" ? (
        <File message={message} />
      ) : (
        <MissingFile message={message} name={name} />
      )}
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

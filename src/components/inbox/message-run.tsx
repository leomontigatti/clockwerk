import { SmartphoneIcon, UserIcon } from "lucide-react";
import type { ReactNode } from "react";

import {
  AwaitedDocument,
  AwaitedVoiceNote,
  LateNotice,
  Photo,
} from "#/components/inbox/awaited-file.tsx";
import { MessageStatusIcon } from "#/components/inbox/message-status.tsx";
import { ChatFile, VoiceNote } from "#/components/ui/chat-media.tsx";
import {
  Bubble,
  MessageRun as Run,
  Reactions,
  RemovedMessage,
} from "#/components/ui/chat-message.tsx";
import type { Side } from "#/components/ui/chat-message.tsx";
import { ChatMessage } from "#/components/ui/chat.tsx";
import { WhatsAppText } from "#/components/whatsapp-text.tsx";
import { timeOf } from "#/lib/dates.ts";
import { unsupportedLabel } from "#/lib/inbox-copy.ts";
import type { ShownMessage } from "#/lib/inbox-queries.ts";

const sideOf = ({ fromMe }: ShownMessage): Side => (fromMe ? "ours" : "theirs");

const isWaiting = ({ status }: ShownMessage) => status === "waiting" || status === "sending";

const Said = ({ message, children }: { message: ShownMessage; children: ReactNode }) => (
  <Bubble side={sideOf(message)} isWaiting={isWaiting(message)}>
    {children}
  </Bubble>
);

const Text = ({ message }: { message: ShownMessage }) =>
  message.text !== null && (
    <Said message={message}>
      <WhatsAppText text={message.text} />
      {message.truncated && <span className="opacity-70"> … Sigue en el teléfono</span>}
    </Said>
  );

const names = { image: "Foto", document: "Archivo", voice: "Mensaje de voz" };

/** What a message brings, or what to know of one that is on its way or never to come. */
function Media({ message, kind }: { message: ShownMessage; kind: keyof typeof names }) {
  if (message.media?.state === "awaited") {
    switch (kind) {
      case "image":
        return <Photo side={sideOf(message)} src={null} />;
      case "document":
        return <AwaitedDocument name={message.fileName ?? "Archivo"} />;
      case "voice":
        return <AwaitedVoiceNote side={sideOf(message)} seconds={message.seconds} />;
    }
  }
  if (message.media?.state !== "stored") {
    return <Said message={message}>{names[kind]}: miralo en el teléfono</Said>;
  }
  const url = `/api/mensajes/${message.id}/archivo`;
  switch (kind) {
    case "image":
      return <Photo side={sideOf(message)} src={url} />;
    case "document":
      return <ChatFile href={url} name={message.fileName ?? "Archivo"} />;
    case "voice":
      return (
        <VoiceNote
          side={sideOf(message)}
          isWaiting={isWaiting(message)}
          src={url}
          seconds={message.seconds}
        />
      );
  }
}

function Body({ message }: { message: ShownMessage }) {
  if (message.deleted) {
    return <RemovedMessage>Mensaje eliminado</RemovedMessage>;
  }
  const reactions = [message.theirReaction, message.ourReaction].filter((one) => one !== null);
  return (
    <>
      {message.kind === "unsupported" ? (
        <Said message={message}>{unsupportedLabel(message.reason)}: se ve en el teléfono</Said>
      ) : (
        <>
          {message.kind !== "text" && <Media message={message} kind={message.kind} />}
          <Text message={message} />
        </>
      )}
      {reactions.length > 0 && <Reactions emojis={reactions} />}
      {message.media?.state === "awaited" && <LateNotice />}
    </>
  );
}

/** One sender's messages in a row (`daysOf`), with one line below: who, when, and what became of them. */
export function MessageRun({ messages }: { messages: readonly [ShownMessage, ...ShownMessage[]] }) {
  const last = messages.at(-1) ?? messages[0];
  return (
    <Run
      side={sideOf(last)}
      sender={
        last.fromMe
          ? {
              icon: last.sender === null ? SmartphoneIcon : UserIcon,
              name: last.sender ?? "Desde el teléfono",
            }
          : undefined
      }
      isEdited={last.edited}
      time={timeOf(last.at)}
      status={last.status && <MessageStatusIcon status={last.status} error={last.error} />}
    >
      {messages.map((message) => (
        <ChatMessage key={message.id} id={message.id} side={sideOf(message)}>
          <Body message={message} />
        </ChatMessage>
      ))}
    </Run>
  );
}

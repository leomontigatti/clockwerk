import { cn } from "cn";
import { FileTextIcon, PlayIcon } from "lucide-react";
import { useState } from "react";

import { Button } from "#/components/ui/button.tsx";
import { ChatPhoto } from "#/components/ui/chat-media.tsx";
import { bubbleTone } from "#/components/ui/chat-message.tsx";
import type { Side } from "#/components/ui/chat-message.tsx";
import { clockOf } from "#/components/ui/clock.ts";
import { useElapsed } from "#/hooks/use-elapsed.ts";

// A file still on its way, in the shape it will have (`chat-media.tsx`), with nothing to open yet.

const AwaitedPhoto = () => (
  <div
    data-chat-part=""
    role="img"
    aria-label="Foto"
    aria-busy="true"
    className="w-64 max-w-4/5 animate-pulse rounded-xl bg-muted motion-reduce:animate-none"
  />
);

/**
 * A photo, or its shape while `src` is null. One that was awaited keeps its place until the
 * image is drawn or fails: a row that shrank first could take the reader to the end.
 */
export function Photo({ side, src }: { side: Side; src: string | null }) {
  const [holdsPlace, setHoldsPlace] = useState(src === null);
  const release = () => setHoldsPlace(false);
  return (
    <div
      className={cn("flex w-full", side === "ours" && "justify-end", holdsPlace && "min-h-43")}
      onLoadCapture={release}
      onErrorCapture={release}
    >
      {src === null ? <AwaitedPhoto /> : <ChatPhoto src={src} />}
    </div>
  );
}

export const AwaitedDocument = ({ name }: { name: string }) => (
  <div
    data-chat-part=""
    aria-busy="true"
    className="flex max-w-4/5 min-w-0 items-center gap-2.5 rounded-xl border px-2.5 py-2 text-sm opacity-60"
  >
    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted">
      <FileTextIcon aria-hidden="true" className="size-4" />
    </span>
    <span className="flex min-w-0 flex-col">
      <span className="truncate font-medium">{name}</span>
      <span className="text-xs text-muted-foreground">
        {/\.(\w{1,5})$/.exec(name)?.[1]?.toUpperCase() ?? "Archivo"}
      </span>
    </span>
  </div>
);

export const AwaitedVoiceNote = (props: { side: Side; seconds: number | null }) => (
  <div
    data-chat-part=""
    role="group"
    aria-label="Mensaje de voz"
    aria-busy="true"
    className={cn(
      "flex w-64 max-w-4/5 items-center gap-2 rounded-xl border border-transparent py-1.25 pr-3 pl-1.5 text-sm",
      bubbleTone(props.side),
    )}
  >
    <Button variant="ghost" size="icon" aria-label="Escuchar" disabled className="rounded-full">
      <PlayIcon aria-hidden="true" className="fill-current" />
    </Button>
    <span className="h-1 min-w-0 flex-1 rounded-full bg-current/25" />
    <span className="w-9 shrink-0 text-end text-xs">
      {props.seconds === null ? "--:--" : clockOf(props.seconds)}
    </span>
  </div>
);

/** A file usually follows its message within seconds; from here on, it is said to be late. */
const lateMs = 60_000;

export const LateNotice = () =>
  useElapsed(lateMs) && <p className="px-3 text-xs text-muted-foreground">Todavía no llegó</p>;

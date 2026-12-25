import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";

import { inboxKey } from "#/lib/inbox-queries.ts";
import { errorClass, log } from "#/lib/log.ts";
import { sendReply, uploadFile } from "#/server/inbox.functions.ts";

/** What a member is about to send: text, a file, or a file and its caption. */
interface Written {
  text: string;
  file: File | null;
}

type UploadRefusal = Extract<Awaited<ReturnType<typeof uploadFile>>, { ok: false }>["reason"];

const refusals: Partial<Record<UploadRefusal, string>> = {
  tooLarge: "El archivo pesa más de 16 MB.",
  unsupportedFile: "Solo se pueden mandar fotos JPG o PNG y archivos PDF.",
};

const notSent = "No pudimos enviar la respuesta. Probá de nuevo.";

async function upload(file: File) {
  const form = new FormData();
  form.set("file", file);
  return uploadFile({ data: form });
}

/** Sends replies in one conversation, one at a time. */
export function useSendReply(conversationId: string) {
  const queryClient = useQueryClient();
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The same reply tried again keeps its id: its first try may have arrived.
  const lastTry = useRef<(Written & { replyId: string }) | null>(null);

  async function deliver({ text, file }: Written): Promise<string | null> {
    if (lastTry.current?.text !== text || lastTry.current.file !== file) {
      lastTry.current = { text, file, replyId: crypto.randomUUID() };
    }
    const { replyId } = lastTry.current;
    const uploaded = file && (await upload(file));
    if (uploaded && !uploaded.ok) {
      return refusals[uploaded.reason] ?? notSent;
    }
    const media = uploaded && {
      id: uploaded.mediaId,
      fileName: file?.name.slice(-255) ?? null,
      seconds: uploaded.seconds,
    };
    const queued = await sendReply({ data: { conversationId, replyId, text, media } });
    return queued.ok ? null : notSent;
  }

  /** Says whether the reply was taken; `error` says why when it was not. */
  async function send(written: Written) {
    setSending(true);
    const refusal = await deliver(written).catch((thrown: unknown) => {
      log.warn("inbox", "could not send a reply", { error: errorClass(thrown) });
      return notSent;
    });
    setSending(false);
    setError(refusal);
    if (refusal === null) {
      lastTry.current = null;
      void queryClient.invalidateQueries({ queryKey: inboxKey });
    }
    return refusal === null;
  }

  return { send, sending, error, setError };
}

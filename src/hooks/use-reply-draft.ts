import { useQueryClient } from "@tanstack/react-query";
import { createContext, use, useState } from "react";

import { refusedFile } from "#/lib/inbox-copy.ts";
import { inboxKey } from "#/lib/inbox-queries.ts";
import { errorClass, log } from "#/lib/log.ts";
import { toVoiceNote } from "#/lib/voice-note.ts";
import { sendReply, uploadFile } from "#/server/inbox.functions.ts";

/** What a reply is made of: text, a file, or a file and its caption. */
interface Content {
  text: string;
  file: File | null;
}

/** A reply that was tried, with the id it keeps when tried again: the first try may have arrived. */
type Try = Content & { replyId: string };

interface Draft extends Content {
  /** A recording that did not go yet: a reply of its own, apart from what is written. */
  voice: File | null;
  sending: boolean;
  /** Why the last reply did not go. */
  error: string | null;
  /** The last try of each kind, while it has not gone. */
  tries: { written: Try | null; voice: Try | null };
}

const empty: Draft = {
  text: "",
  file: null,
  voice: null,
  sending: false,
  error: null,
  tries: { written: null, voice: null },
};

type Drafts = ReadonlyMap<string, Draft>;
type Change = (draft: Draft) => Partial<Draft>;

interface ReplyDrafts {
  drafts: Drafts;
  change: (conversationId: string, change: Change) => void;
}

/**
 * What a member is writing in each conversation. The app's layout keeps it, so that a reply
 * still on its way, or one that failed, outlives a look at another conversation.
 */
export const ReplyDraftsContext = createContext<ReplyDrafts | null>(null);

export function useKeptReplyDrafts(): ReplyDrafts {
  const [drafts, setDrafts] = useState<Drafts>(new Map());
  return {
    drafts,
    change: (conversationId, change) =>
      setDrafts((last) => {
        const draft = last.get(conversationId) ?? empty;
        return new Map(last).set(conversationId, { ...draft, ...change(draft) });
      }),
  };
}

function useReplyDrafts() {
  const kept = use(ReplyDraftsContext);
  if (!kept) {
    throw new Error("useReplyDrafts: outside the app's layout");
  }
  return kept;
}

/** Whether a reply of the conversation's did not go, and waits for its member. */
export function useHasUnsentReply(conversationId: string) {
  const draft = useReplyDrafts().drafts.get(conversationId);
  if (!draft || draft.sending) {
    return false;
  }
  const { text, file, voice, tries } = draft;
  // One that failed and was then erased waits for nobody.
  return voice !== null || (tries.written !== null && (text.trim() !== "" || file !== null));
}

const notSent = "No pudimos enviar la respuesta. Probá de nuevo.";

/** Uploads the file, if any, and queues the reply; says why it could not. */
async function deliver(conversationId: string, kind: keyof Draft["tries"], reply: Try) {
  const { text, replyId } = reply;
  let { file } = reply;
  if (kind === "voice" && file) {
    try {
      file = await toVoiceNote(file);
    } catch (error) {
      log.warn("inbox", "could not make a voice note", { error: errorClass(error) });
      return "No pudimos preparar el mensaje de voz. Probá de nuevo, o con otro navegador.";
    }
  }
  const form = new FormData();
  if (file) {
    form.set("file", file);
  }
  const uploaded = file && (await uploadFile({ data: form }));
  if (uploaded && !uploaded.ok) {
    return uploaded.reason === "tooLarge" || uploaded.reason === "unsupportedFile"
      ? refusedFile[uploaded.reason]
      : notSent;
  }
  const media = uploaded && {
    id: uploaded.mediaId,
    fileName: file?.name.slice(-255) ?? null,
    seconds: uploaded.seconds,
  };
  const queued = await sendReply({ data: { conversationId, replyId, text, media } });
  return queued.ok ? null : notSent;
}

/** What is being written in one conversation, and sending it, one reply at a time. */
export function useReplyDraft(conversationId: string) {
  const { drafts, change: changeAny } = useReplyDrafts();
  const queryClient = useQueryClient();
  const draft = drafts.get(conversationId) ?? empty;
  const change = (next: Change) => changeAny(conversationId, next);

  /** Says whether the reply was taken; `sent` is what that changes in the draft. */
  async function send(kind: keyof Draft["tries"], { text, file }: Content, sent: Change) {
    const lastTry = draft.tries[kind];
    const isRepeat = lastTry?.text === text && lastTry.file === file;
    // Taken from here on, so nothing else goes until this one is settled.
    const reply = isRepeat ? lastTry : { text, file, replyId: crypto.randomUUID() };
    change(({ tries }) => ({ sending: true, error: null, tries: { ...tries, [kind]: reply } }));
    const error = await deliver(conversationId, kind, reply).catch((thrown: unknown) => {
      log.warn("inbox", "could not send a reply", { error: errorClass(thrown) });
      return notSent;
    });
    change((now) => ({
      sending: false,
      error,
      ...(error === null ? { tries: { ...now.tries, [kind]: null }, ...sent(now) } : null),
    }));
    if (error === null) {
      void queryClient.invalidateQueries({ queryKey: inboxKey });
    }
    return error === null;
  }

  return {
    draft,
    change,
    sendWritten: () => {
      const { text, file } = draft;
      // What was typed or chosen while it was on its way stays.
      return send("written", { text: text.trim(), file }, (now) => ({
        text: now.text.startsWith(text) ? now.text.slice(text.length) : now.text,
        file: now.file === file ? null : now.file,
      }));
    },
    sendVoice: (voice: File) => {
      change(() => ({ voice }));
      return send("voice", { text: "", file: voice }, () => ({ voice: null }));
    },
  };
}

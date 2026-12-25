import {
  FileInput,
  FileInputDropzone,
  FileInputItem,
  FileInputItemRemove,
  FileInputList,
  FileInputTrigger,
} from "@ui-sdk/react/file-input";
import {
  ArrowUpIcon,
  CircleAlertIcon,
  FileTextIcon,
  ImageIcon,
  MicIcon,
  PaperclipIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react";
import { useRef } from "react";

import { Alert, AlertTitle } from "#/components/ui/alert.tsx";
import {
  Attachment,
  AttachmentAction,
  AttachmentContent,
  AttachmentMedia,
  AttachmentTitle,
} from "#/components/ui/attachment.tsx";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupText,
  InputGroupTextarea,
} from "#/components/ui/input-group.tsx";
import { useMessageScroller } from "#/components/ui/message-scroller.tsx";
import { useReplyDraft } from "#/hooks/use-reply-draft.ts";
import { useVoiceRecorder } from "#/hooks/use-voice-recorder.ts";
import { refusedFile } from "#/lib/inbox-copy.ts";
import { errorClass, log } from "#/lib/log.ts";
import { largestUpload } from "#/lib/media-files.ts";

/** The file about to go, with the way to take it out. */
function ChosenFile({ file }: { file: File }) {
  return (
    <Attachment size="xs">
      <AttachmentMedia>
        {file.type === "application/pdf" ? <FileTextIcon aria-hidden /> : <ImageIcon aria-hidden />}
      </AttachmentMedia>
      <AttachmentContent>
        <AttachmentTitle>{file.name}</AttachmentTitle>
      </AttachmentContent>
      <FileInputItemRemove render={<AttachmentAction />} aria-label="Quitar el archivo">
        <XIcon aria-hidden />
      </FileInputItemRemove>
    </Attachment>
  );
}

const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

/** Where a member answers one conversation: text, a photo or a PDF with it, or a voice note. */
export function ReplyBox({ conversationId }: { conversationId: string }) {
  const { draft, change, sendWritten, sendVoice } = useReplyDraft(conversationId);
  const recorder = useVoiceRecorder();
  const { scrollToEnd } = useMessageScroller();
  const isVoice = recorder.seconds !== null || draft.voice !== null;

  async function sendAnd(sent: Promise<boolean>) {
    if (await sent) {
      scrollToEnd();
    }
  }

  async function record() {
    change(() => ({ error: null }));
    try {
      await recorder.start();
    } catch (thrown) {
      log.warn("inbox", "could not start recording", { error: errorClass(thrown) });
      change(() => ({
        error: "No pudimos usar el micrófono. Fijate que el navegador tenga permiso.",
      }));
    }
  }

  async function finishVoice() {
    const recorded = await recorder.finish();
    if (recorded) {
      await sendAnd(sendVoice(recorded));
    }
  }

  return (
    <>
      {draft.error !== null && (
        <Alert variant="destructive">
          <CircleAlertIcon aria-hidden />
          <AlertTitle>{draft.error}</AlertTitle>
        </Alert>
      )}
      {isVoice ? (
        <VoiceReply
          seconds={recorder.seconds}
          cutShort={recorder.cutShort}
          isBusy={recorder.finishing || draft.sending}
          onDiscard={() => {
            recorder.cancel();
            change(() => ({ voice: null, error: null }));
          }}
          onSend={() => void (draft.voice ? sendAnd(sendVoice(draft.voice)) : finishVoice())}
        />
      ) : (
        <WrittenReply
          draft={draft}
          change={change}
          onRecord={() => void record()}
          onSend={() => void sendAnd(sendWritten())}
        />
      )}
    </>
  );
}

/** A voice note being recorded, or on its way; `seconds` is null once it is recorded. */
function VoiceReply(props: {
  seconds: number | null;
  cutShort: boolean;
  isBusy: boolean;
  onDiscard: () => void;
  onSend: () => void;
}) {
  return (
    <InputGroup>
      <InputGroupAddon align="block-end">
        <InputGroupButton
          size="icon-sm"
          aria-label="Descartar el mensaje de voz"
          disabled={props.isBusy}
          onClick={props.onDiscard}
        >
          <Trash2Icon aria-hidden />
        </InputGroupButton>
        <InputGroupText role="status">
          {props.seconds === null ? (
            "Mensaje de voz"
          ) : (
            <>
              {props.cutShort ? (
                "El micrófono se desconectó a los"
              ) : (
                <>
                  <span aria-hidden className="bg-destructive size-2 animate-pulse rounded-full" />
                  Grabando
                </>
              )}{" "}
              <span className="tabular-nums">{clock(props.seconds)}</span>
            </>
          )}
        </InputGroupText>
        <InputGroupButton
          size="icon-sm"
          variant="default"
          pill
          className="ms-auto"
          aria-label="Enviar el mensaje de voz"
          data-agent-confirm="Le manda el mensaje de voz al cliente"
          disabled={props.isBusy}
          onClick={props.onSend}
        >
          <ArrowUpIcon aria-hidden />
        </InputGroupButton>
      </InputGroupAddon>
    </InputGroup>
  );
}

function WrittenReply(
  props: Pick<ReturnType<typeof useReplyDraft>, "draft" | "change"> & {
    onRecord: () => void;
    onSend: () => void;
  },
) {
  const { draft, change } = props;
  const field = useRef<HTMLTextAreaElement>(null);
  const canSend = !draft.sending && (draft.text.trim() !== "" || draft.file !== null);
  return (
    <FileInput
      accept={["image/jpeg", "image/png", "application/pdf"]}
      maxSize={largestUpload}
      value={draft.file ? [draft.file] : []}
      onValueChange={([file = null]) => change(() => ({ file, error: null }))}
      onReject={([rejected]) =>
        change(() => ({
          error: rejected?.reasons.includes("file-type")
            ? refusedFile.unsupportedFile
            : refusedFile.tooLarge,
        }))
      }
    >
      <FileInputDropzone pasteTarget={() => field.current}>
        <InputGroup>
          {draft.file && (
            <InputGroupAddon align="block-start">
              <FileInputList aria-label="Archivo para enviar">
                <FileInputItem>{({ file }) => <ChosenFile file={file} />}</FileInputItem>
              </FileInputList>
            </InputGroupAddon>
          )}
          <InputGroupTextarea
            ref={field}
            aria-label="Respuesta"
            placeholder="Escribí una respuesta"
            rows={1}
            autoResize
            submitShortcut="enter"
            onSubmit={() => {
              if (canSend) {
                props.onSend();
              }
            }}
            value={draft.text}
            onValueChange={(text) => change(() => ({ text }))}
            className="max-h-40 min-h-0 px-3 pt-2.5 pb-1"
          />
          <InputGroupAddon align="block-end">
            <FileInputTrigger
              render={<InputGroupButton size="icon-sm" />}
              aria-label="Adjuntar una foto o un PDF"
            >
              <PaperclipIcon aria-hidden />
            </FileInputTrigger>
            <InputGroupButton
              size="icon-sm"
              aria-label="Grabar un mensaje de voz"
              disabled={draft.sending}
              onClick={props.onRecord}
            >
              <MicIcon aria-hidden />
            </InputGroupButton>
            <InputGroupButton
              size="icon-sm"
              variant="default"
              pill
              className="ms-auto"
              aria-label="Enviar"
              data-agent-confirm="Le manda la respuesta al cliente"
              disabled={!canSend}
              onClick={props.onSend}
            >
              <ArrowUpIcon aria-hidden />
            </InputGroupButton>
          </InputGroupAddon>
        </InputGroup>
      </FileInputDropzone>
    </FileInput>
  );
}

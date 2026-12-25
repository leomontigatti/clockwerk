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
import { useRef, useState } from "react";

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
import { useSendReply } from "#/hooks/use-send-reply.ts";
import { useVoiceRecorder } from "#/hooks/use-voice-recorder.ts";
import { errorClass, log } from "#/lib/log.ts";
import { largestUpload } from "#/lib/media-files.ts";

function FileIcon({ type }: { type: string }) {
  switch (type) {
    case "application/pdf":
      return <FileTextIcon aria-hidden />;
    case "audio/ogg":
      return <MicIcon aria-hidden />;
    default:
      return <ImageIcon aria-hidden />;
  }
}

/** The file about to go, with the way to take it out. */
function ChosenFile({ file }: { file: File }) {
  return (
    <Attachment size="xs">
      <AttachmentMedia>
        <FileIcon type={file.type} />
      </AttachmentMedia>
      <AttachmentContent>
        <AttachmentTitle>
          {file.type === "audio/ogg" ? "Mensaje de voz" : file.name}
        </AttachmentTitle>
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
  const [text, setText] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const field = useRef<HTMLTextAreaElement>(null);
  const { send, sending, error, setError } = useSendReply(conversationId);
  const recorder = useVoiceRecorder();
  const { scrollToEnd } = useMessageScroller();
  const [file = null] = files;
  const isEmpty = text.trim() === "" && file === null;

  async function deliver(chosen: File | null, written: string) {
    if (sending || !(await send({ text: written.trim(), file: chosen }))) {
      return;
    }
    // What was typed while it was on its way stays.
    setText((now) => (now.startsWith(written) ? now.slice(written.length) : now));
    setFiles((now) => (now[0] === chosen ? [] : now));
    scrollToEnd();
  }

  async function record() {
    setError(null);
    try {
      await recorder.start();
    } catch (thrown) {
      log.warn("inbox", "could not start recording", { error: errorClass(thrown) });
      setError("No pudimos usar el micrófono. Fijate que el navegador tenga permiso.");
    }
  }

  async function sendVoice() {
    try {
      const voice = await recorder.finish();
      // It stays chosen until it goes, so one that fails can be sent again.
      setFiles([voice]);
      await deliver(voice, "");
    } catch (thrown) {
      log.warn("inbox", "could not make a voice note", { error: errorClass(thrown) });
      setError("No pudimos preparar el mensaje de voz. Probá con otro navegador.");
    }
  }

  return (
    <>
      {error !== null && (
        <Alert variant="destructive">
          <CircleAlertIcon aria-hidden />
          <AlertTitle>{error}</AlertTitle>
        </Alert>
      )}
      {recorder.seconds === null ? (
        <FileInput
          accept={["image/jpeg", "image/png", "application/pdf"]}
          maxSize={largestUpload}
          value={files}
          onValueChange={(value) => {
            setFiles(value);
            setError(null);
          }}
          onReject={([rejected]) =>
            setError(
              rejected?.reasons.includes("file-type")
                ? "Solo se pueden mandar fotos JPG o PNG y archivos PDF."
                : "El archivo pesa más de 16 MB.",
            )
          }
        >
          <FileInputDropzone pasteTarget={() => field.current}>
            <InputGroup>
              {file && (
                <InputGroupAddon align="block-start">
                  <FileInputList aria-label="Archivo para enviar">
                    <FileInputItem>{({ file: one }) => <ChosenFile file={one} />}</FileInputItem>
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
                onSubmit={() => void (isEmpty || deliver(file, text))}
                value={text}
                onValueChange={setText}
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
                  disabled={sending}
                  onClick={() => void record()}
                >
                  <MicIcon aria-hidden />
                </InputGroupButton>
                <InputGroupButton
                  size="icon-sm"
                  variant="default"
                  pill
                  className="ms-auto"
                  aria-label="Enviar"
                  disabled={isEmpty || sending}
                  onClick={() => void deliver(file, text)}
                >
                  <ArrowUpIcon aria-hidden />
                </InputGroupButton>
              </InputGroupAddon>
            </InputGroup>
          </FileInputDropzone>
        </FileInput>
      ) : (
        <InputGroup>
          <InputGroupAddon align="block-end">
            <InputGroupButton
              size="icon-sm"
              aria-label="Descartar la grabación"
              disabled={recorder.finishing}
              onClick={() => recorder.cancel()}
            >
              <Trash2Icon aria-hidden />
            </InputGroupButton>
            <InputGroupText role="status">
              <span aria-hidden className="bg-destructive size-2 animate-pulse rounded-full" />
              Grabando <span className="tabular-nums">{clock(recorder.seconds)}</span>
            </InputGroupText>
            <InputGroupButton
              size="icon-sm"
              variant="default"
              pill
              className="ms-auto"
              aria-label="Enviar el mensaje de voz"
              disabled={recorder.finishing}
              onClick={() => void sendVoice()}
            >
              <ArrowUpIcon aria-hidden />
            </InputGroupButton>
          </InputGroupAddon>
        </InputGroup>
      )}
    </>
  );
}

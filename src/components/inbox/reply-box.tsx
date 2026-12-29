import { Alert, AlertTitle } from "#/components/ui/alert.tsx";
import { ReplyBox as Box } from "#/components/ui/reply-box.tsx";
import { useReplyDraft } from "#/hooks/use-reply-draft.ts";
import { useVoiceRecorder } from "#/hooks/use-voice-recorder.ts";
import { refusedFile } from "#/lib/inbox-copy.ts";
import { errorClass, log } from "#/lib/log.ts";
import { largestUpload } from "#/lib/media-files.ts";

/** Where a member answers one conversation: text, a photo or a PDF with it, or a voice note. */
export function ReplyBox(props: { conversationId: string; onSent: () => void }) {
  const { draft, change, sendWritten, sendVoice } = useReplyDraft(props.conversationId);
  const recorder = useVoiceRecorder();

  async function sendAnd(sent: Promise<boolean>) {
    if (await sent) {
      props.onSent();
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
          <AlertTitle>{draft.error}</AlertTitle>
        </Alert>
      )}
      <Box
        text={draft.text}
        onTextChange={(text) => change(() => ({ text }))}
        onSend={() => void sendAnd(sendWritten())}
        isSending={draft.sending}
        sendConfirm="Le manda la respuesta al cliente"
        file={{
          label: "Adjuntar una foto o un PDF",
          chosen: draft.file,
          onChange: (file) => change(() => ({ file, error: null })),
          accept: ["image/jpeg", "image/png", "application/pdf"],
          maxSize: largestUpload,
          onReject: ([rejected]) =>
            change(() => ({
              error: rejected?.reasons.includes("file-type")
                ? refusedFile.unsupportedFile
                : refusedFile.tooLarge,
            })),
        }}
        voice={{
          isOpen: recorder.seconds !== null || draft.voice !== null,
          seconds: recorder.seconds,
          isCutShort: recorder.cutShort,
          isBusy: recorder.finishing || draft.sending,
          sendConfirm: "Le manda el mensaje de voz al cliente",
          onRecord: () => void record(),
          onDiscard: () => {
            recorder.cancel();
            change(() => ({ voice: null, error: null }));
          },
          onSend: () => void (draft.voice ? sendAnd(sendVoice(draft.voice)) : finishVoice()),
        }}
      />
    </>
  );
}

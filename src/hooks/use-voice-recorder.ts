import { useEffect, useRef, useState } from "react";

import { toVoiceNote } from "#/lib/voice-note.ts";

/** Records a voice note from the microphone, which is let go of when it ends or its screen closes. */
export function useVoiceRecorder() {
  const [seconds, setSeconds] = useState<number | null>(null);
  const [finishing, setFinishing] = useState(false);
  const recorder = useRef<MediaRecorder | null>(null);
  const closed = useRef(false);

  function release() {
    for (const track of recorder.current?.stream.getTracks() ?? []) {
      track.stop();
    }
    recorder.current = null;
  }

  useEffect(() => {
    closed.current = false;
    return () => {
      closed.current = true;
      release();
    };
  }, []);

  const isRecording = seconds !== null && !finishing;
  useEffect(() => {
    if (!isRecording) {
      return;
    }
    const timer = setInterval(() => setSeconds((last) => (last === null ? null : last + 1)), 1000);
    return () => clearInterval(timer);
  }, [isRecording]);

  return {
    /** How long the recording is so far; null while there is none, and none is being prepared. */
    seconds,
    finishing,
    /** Asks for the microphone and starts; throws when the browser or the person says no. */
    async start() {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1 } });
      recorder.current = new MediaRecorder(stream);
      if (closed.current) {
        release();
        return;
      }
      recorder.current.start();
      setSeconds(0);
    },
    cancel() {
      release();
      setSeconds(null);
    },
    /** Ends the recording and gives it as a voice note. */
    async finish() {
      const ending = recorder.current;
      if (!ending) {
        throw new Error("nothing is being recorded");
      }
      const recorded = new Promise<Blob>((resolve) => {
        ending.addEventListener("dataavailable", ({ data }) => resolve(data), { once: true });
      });
      setFinishing(true);
      try {
        ending.stop();
        const blob = await recorded;
        release();
        return await toVoiceNote(blob);
      } finally {
        setFinishing(false);
        setSeconds(null);
      }
    },
  };
}

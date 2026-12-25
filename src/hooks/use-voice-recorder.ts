import { useEffect, useRef, useState } from "react";

import { toVoiceNote } from "#/lib/voice-note.ts";

interface Recording {
  recorder: MediaRecorder;
  /** What was recorded, once it ends: by `finish`, or by itself when the microphone goes away. */
  recorded: Promise<Blob>;
}

function letGo(recording: Recording | null) {
  for (const track of recording?.recorder.stream.getTracks() ?? []) {
    track.stop();
  }
}

/** Records a voice note from the microphone, which is let go of when it ends or its screen closes. */
export function useVoiceRecorder() {
  const [seconds, setSeconds] = useState<number | null>(null);
  const [finishing, setFinishing] = useState(false);
  const current = useRef<Recording | null>(null);
  const starting = useRef(false);
  const closed = useRef(false);

  useEffect(() => {
    closed.current = false;
    return () => {
      closed.current = true;
      letGo(current.current);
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
      // A second press while the browser asks would open the microphone twice.
      if (starting.current || current.current) {
        return;
      }
      starting.current = true;
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1 } });
        const recorder = new MediaRecorder(stream);
        const recorded = new Promise<Blob>((resolve) => {
          recorder.addEventListener("dataavailable", ({ data }) => resolve(data), { once: true });
        });
        const recording = { recorder, recorded };
        if (closed.current) {
          letGo(recording);
          return;
        }
        current.current = recording;
        recorder.start();
        setSeconds(0);
      } finally {
        starting.current = false;
      }
    },
    cancel() {
      letGo(current.current);
      current.current = null;
      setSeconds(null);
    },
    /** Ends the recording and gives it as a voice note. */
    async finish() {
      const recording = current.current;
      if (!recording) {
        throw new Error("nothing is being recorded");
      }
      setFinishing(true);
      try {
        if (recording.recorder.state !== "inactive") {
          recording.recorder.stop();
        }
        const blob = await recording.recorded;
        letGo(recording);
        return await toVoiceNote(blob);
      } finally {
        current.current = null;
        setFinishing(false);
        setSeconds(null);
      }
    },
  };
}

import { useEffect, useRef, useState } from "react";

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

/** Records from the microphone, which is let go of when it ends or its screen closes. */
export function useVoiceRecorder() {
  const [seconds, setSeconds] = useState<number | null>(null);
  const [cutShort, setCutShort] = useState(false);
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

  const isRecording = seconds !== null && !cutShort;
  useEffect(() => {
    if (!isRecording) {
      return;
    }
    const timer = setInterval(() => setSeconds((last) => (last === null ? null : last + 1)), 1000);
    return () => clearInterval(timer);
  }, [isRecording]);

  return {
    /** How long the recording is so far; null while there is none. */
    seconds,
    /** The microphone went away: what came before is there, and nothing more is recorded. */
    cutShort,
    /** It was asked for, and the browser has not given it yet: too late to cancel. */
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
        // `finish` and `cancel` stop being its owner first: any other end is the microphone's.
        recorder.addEventListener("stop", () => setCutShort(current.current === recording));
        current.current = recording;
        recorder.start();
        setCutShort(false);
        setSeconds(0);
      } finally {
        starting.current = false;
      }
    },
    cancel() {
      const recording = current.current;
      current.current = null;
      letGo(recording);
      setSeconds(null);
    },
    /** Ends the recording and gives it, as the browser made it; null when there is none. */
    async finish() {
      const recording = current.current;
      if (!recording) {
        return null;
      }
      current.current = null;
      setFinishing(true);
      if (recording.recorder.state !== "inactive") {
        recording.recorder.stop();
      }
      const blob = await recording.recorded;
      letGo(recording);
      setFinishing(false);
      setSeconds(null);
      return new File([blob], "voz", { type: blob.type });
    },
  };
}

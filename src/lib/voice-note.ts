/**
 * A recording as the voice note WhatsApp takes, Opus in Ogg with one channel, whatever
 * the browser recorded in (WebM in Chrome, MP4 in Safari). The converter loads only here.
 */
export async function toVoiceNote(recording: Blob) {
  const { ALL_FORMATS, BlobSource, BufferTarget, Conversion, Input, OggOutputFormat, Output } =
    await import("mediabunny");
  const target = new BufferTarget();
  const conversion = await Conversion.init({
    input: new Input({ source: new BlobSource(recording), formats: ALL_FORMATS }),
    output: new Output({ format: new OggOutputFormat(), target }),
    audio: { codec: "opus", numberOfChannels: 1 },
  });
  if (!conversion.isValid) {
    throw new Error("this browser cannot make a voice note of its recording");
  }
  await conversion.execute();
  if (!target.buffer) {
    throw new Error("the voice note came out empty");
  }
  return new File([target.buffer], "mensaje-de-voz.ogg", { type: "audio/ogg" });
}

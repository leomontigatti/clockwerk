// The files a reply can carry, told by their first bytes and never by the name or the type
// a browser gives them: WhatsApp takes a JPEG or a PNG as a photo, and Opus in Ogg, with
// one channel, as a voice note.

/** The largest file staff can send. */
export const largestUpload = 16 * 1024 * 1024;

const voiceMime = "audio/ogg; codecs=opus";

/** What a reply that carries a file of type `mime` is; null when none can. */
export function replyKind(mime: string) {
  switch (mime) {
    case "image/jpeg":
    case "image/png":
      return "image";
    case "application/pdf":
      return "document";
    case voiceMime:
      return "voice";
    default:
      return null;
  }
}

const latin = (bytes: Uint8Array, start: number, length: number) =>
  String.fromCharCode(...bytes.subarray(start, start + length));

/** The type of a file a reply can carry, and a voice note's length; null for any other. */
export function readUpload(bytes: Uint8Array): { mime: string; seconds: number | null } | null {
  if (latin(bytes, 0, 3) === "\u00FF\u00D8\u00FF") {
    return { mime: "image/jpeg", seconds: null };
  }
  if (latin(bytes, 0, 8) === "\u0089PNG\r\n\u001A\n") {
    return { mime: "image/png", seconds: null };
  }
  if (latin(bytes, 0, 5) === "%PDF-") {
    return { mime: "application/pdf", seconds: null };
  }
  const seconds = latin(bytes, 0, 4) === "OggS" ? voiceSeconds(bytes) : null;
  return seconds === null ? null : { mime: voiceMime, seconds };
}

const opusRate = 48_000;

/** How long a one-channel Opus recording in Ogg lasts, by the position its last page ends at; null for any other Ogg. */
function voiceSeconds(bytes: Uint8Array) {
  const firstPacket = 27 + (bytes[26] ?? 0);
  // The packet that opens an Opus recording is 19 bytes long.
  if (bytes.length < firstPacket + 19) {
    return null;
  }
  const isMonoOpus = latin(bytes, firstPacket, 8) === "OpusHead" && bytes[firstPacket + 9] === 1;
  if (!isMonoOpus) {
    return null;
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const skipped = view.getUint16(firstPacket + 10, true);
  let page = bytes.length - 14;
  while (page > 0 && latin(bytes, page, 4) !== "OggS") {
    page -= 1;
  }
  const end = Number(view.getBigUint64(page + 6, true));
  return Math.max(1, Math.round((end - skipped) / opusRate));
}

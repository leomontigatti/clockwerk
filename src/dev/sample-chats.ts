import { createHash } from "node:crypto";
import { deflateSync } from "node:zlib";

import type { JsonObject } from "#/dev/fake-grimstroke.ts";

// Made-up chats for the fake grimstroke to bring: every kind of message, from both sides.

interface SampleFile {
  id: string;
  mime: string;
  bytes: Uint8Array<ArrayBuffer>;
}

function fileOf(mime: string, content: Buffer): SampleFile {
  const bytes = new Uint8Array(content);
  return { id: createHash("sha256").update(bytes).digest("hex"), mime, bytes };
}

function pngChunk(type: string, data: Buffer) {
  const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
  let crc = 0xff_ff_ff_ff;
  for (const byte of body) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = crc & 1 ? (crc >>> 1) ^ 0xed_b8_83_20 : crc >>> 1;
    }
  }
  const chunk = Buffer.alloc(body.length + 8);
  chunk.writeUInt32BE(data.length, 0);
  body.copy(chunk, 4);
  chunk.writeUInt32BE(~crc >>> 0, body.length + 4);
  return chunk;
}

/** A photo of nothing: two greys that fade into each other. */
function photo() {
  const [width, height] = [480, 320];
  const pixels = Buffer.alloc((width + 1) * height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      pixels[y * (width + 1) + x + 1] = 90 + Math.round((x / width + y / height) * 70);
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 0, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from("\u0089PNG\r\n\u001A\n", "latin1"),
    pngChunk("IHDR", header),
    pngChunk("IDAT", deflateSync(pixels)),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

const voiceSeconds = 3;

/** A soft tone, as a WAV file. */
function tone() {
  const rate = 8000;
  const samples = rate * voiceSeconds;
  const wav = Buffer.alloc(44 + samples * 2);
  wav.write("RIFF", 0, "latin1");
  wav.writeUInt32LE(36 + samples * 2, 4);
  wav.write("WAVEfmt ", 8, "latin1");
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(rate, 24);
  wav.writeUInt32LE(rate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36, "latin1");
  wav.writeUInt32LE(samples * 2, 40);
  for (let index = 0; index < samples; index += 1) {
    wav.writeInt16LE(
      Math.round(3000 * Math.sin((index / rate) * 440 * 2 * Math.PI)),
      44 + index * 2,
    );
  }
  return wav;
}

const emptyPdf = `%PDF-1.4
1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj
2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj
3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]>>endobj
trailer<</Root 1 0 R>>
`;

const minute = 60_000;
const day = 24 * 60 * minute;

/** The items to hand over, as if all had been said before `now`, and the files they carry. */
export function sampleChats(now: number) {
  const image = fileOf("image/png", photo());
  const pdf = fileOf("application/pdf", Buffer.from(emptyPdf, "latin1"));
  const voice = fileOf("audio/wav", tone());
  const mediaOf = ({ id, mime, bytes }: SampleFile) => ({ media_id: id, mime, size: bytes.length });

  const chat = (chatId: string, name: string | null, phone: string) => ({
    type: "chat",
    chat_id: chatId,
    phone,
    name,
    replaces: [],
  });
  const says = (chatId: string, id: string, ago: number, content: JsonObject) => ({
    type: "message",
    chat_id: chatId,
    message_id: id,
    from_me: false,
    at: now - ago,
    history: false,
    kind: "text",
    ...content,
  });
  const items: JsonObject[] = [
    chat("lid:9001", "Marcos Ejemplo", "5491100000101"),
    says("lid:9001", "S101", day + 40 * minute, {
      text: "Hola, ¿tenés pastillas de freno para un Corsa?",
      history: true,
    }),
    says("lid:9001", "S102", day + 30 * minute, {
      text: "Sí, delanteras y traseras.",
      from_me: true,
      history: true,
    }),
    says("lid:9001", "S103", 30 * minute, {
      kind: "image",
      media: mediaOf(image),
      text: "Es esta pieza",
    }),
    says("lid:9001", "S104", 28 * minute, {
      kind: "voice",
      media: mediaOf(voice),
      seconds: voiceSeconds,
    }),
    says("lid:9001", "S105", 27 * minute, { text: "Si puede ser con el volante mejor" }),
    {
      type: "reaction",
      chat_id: "lid:9001",
      from_me: false,
      message_id: "S103",
      by_me: true,
      at: now - 26 * minute,
      emoji: "👍",
    },

    chat("lid:9002", "Taller Prueba", "5491100000102"),
    says("lid:9002", "S201", 60 * minute, {
      text: "Necesito 4 bujías y un juego de cables para un Gol Power 1.6",
    }),
    says("lid:9002", "S202", 50 * minute, {
      kind: "document",
      media: mediaOf(pdf),
      file_name: "presupuesto-gol-power.pdf",
      text: "Te paso el detalle",
      from_me: true,
    }),
    says("lid:9002", "S203", 45 * minute, { text: "esto se borró" }),
    {
      type: "delete",
      chat_id: "lid:9002",
      from_me: false,
      message_id: "S203",
      at: now - 44 * minute,
    },
    says("lid:9002", "S204", 44 * minute, { text: "Dale, reservamelo" }),
    {
      type: "edit",
      chat_id: "lid:9002",
      from_me: false,
      message_id: "S204",
      at: now - 43 * minute,
      text: "Dale, reservámelo",
    },

    chat("lid:9003", null, "5491100000103"),
    says("lid:9003", "S301", 90 * minute, { kind: "unsupported", reason: "video" }),
  ];
  return { items, files: [image, pdf, voice] };
}

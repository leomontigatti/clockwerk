import * as z from "zod";

import type { IntakeItem, MessageContent } from "#/organization/intake.ts";
import type { OutgoingReply } from "#/organization/outbox.ts";

// The frames of grimstroke's contract
// (https://github.com/leomontigatti/grimstroke/blob/main/docs/contract.md), read into
// clockwerk's own terms. A field or a frame not known here is ignored, as the contract asks.

const instant = z.number().int().nonnegative();

const status = z
  .object({
    type: z.literal("status"),
    whatsapp: z.string(),
    reason: z.string().nullish(),
    link_id: z.string().nullish(),
    receive: z.boolean().nullish(),
    phone: z.string().nullish(),
    qr: z.object({ code: z.string() }).nullish(),
    history_progress: z.number().int().nullish(),
  })
  .transform((frame) => ({
    type: frame.type,
    status: {
      state: frame.whatsapp,
      reason: frame.reason ?? null,
      linkId: frame.link_id ?? null,
      receive: frame.receive ?? null,
      phone: frame.phone ?? null,
      historyProgress: frame.history_progress ?? null,
    },
    /** What to draw as a QR: whoever scans it gets the number. Its expiry is by that computer's clock. */
    qr: frame.qr?.code ?? null,
  }));

const handover = z.object({
  type: z.literal("handover"),
  seq: z.number(),
  items: z.array(z.unknown()),
});

const sendResult = z
  .object({
    type: z.literal("send_result"),
    message_id: z.string(),
    status: z.enum(["sent", "failed", "unknown"]),
    error: z.string().nullish(),
    at: instant.nullish(),
  })
  .transform((frame) => ({
    type: frame.type,
    result: {
      messageId: frame.message_id,
      status: frame.status,
      error: frame.error ?? null,
      at: frame.at ?? null,
    },
  }));

const readDone = z.object({
  type: z.literal("read_done"),
  chat_id: z.string(),
  message_ids: z.array(z.string()),
});

const frame = z.union([status, handover, sendResult, readDone]);

/** What grimstroke said; null when it is not a frame known here. */
export function readFrame(data: string) {
  let parsed: unknown;
  try {
    parsed = JSON.parse(data);
  } catch {
    return null;
  }
  return frame.safeParse(parsed).data ?? null;
}

/** The frame that sends a reply. */
export function sendFrame({ attempt, message, media }: OutgoingReply) {
  return {
    type: "send",
    link_id: attempt.linkId,
    chat_id: attempt.contactId,
    message_id: message.messageId,
    kind: message.kind,
    text: message.kind === "voice" ? undefined : message.text,
    media: media ? { media_id: media.id, mime: media.mime, size: media.size } : undefined,
    file_name: message.fileName ?? undefined,
    seconds: message.seconds ?? undefined,
  };
}

const reference = {
  chat_id: z.string().min(1),
  from_me: z.boolean(),
  message_id: z.string().min(1),
  at: instant,
};

const refOf = (item: { chat_id: string; from_me: boolean; message_id: string }) => ({
  contactId: item.chat_id,
  fromMe: item.from_me,
  messageId: item.message_id,
});

const mediaFile = z
  .object({
    media_id: z.string().regex(/^[0-9a-f]{64}$/),
    mime: z.string(),
    size: z.number().int().nonnegative(),
  })
  .transform((file) => ({ id: file.media_id, mime: file.mime, size: file.size }));

const captioned = {
  media: mediaFile,
  text: z.string().nullish(),
  truncated: z.boolean().optional(),
};

const content = z
  .discriminatedUnion("kind", [
    z.object({ kind: z.literal("text"), text: z.string(), truncated: z.boolean().optional() }),
    z.object({ kind: z.literal("image"), ...captioned }),
    z.object({ kind: z.literal("document"), ...captioned, file_name: z.string() }),
    z.object({ kind: z.literal("voice"), media: mediaFile, seconds: z.number().int() }),
    z.object({ kind: z.literal("unsupported"), reason: z.string() }),
  ])
  .transform((one): MessageContent => ({
    kind: one.kind,
    text: "text" in one ? (one.text ?? null) : null,
    truncated: "truncated" in one && one.truncated === true,
    fileName: "file_name" in one ? one.file_name : null,
    seconds: "seconds" in one ? one.seconds : null,
    reason: "reason" in one ? one.reason : null,
    media: "media" in one ? one.media : null,
  }));

const messageItem = z
  .object({ type: z.literal("message"), ...reference, history: z.boolean() })
  .loose()
  .transform((item, context): IntakeItem => {
    const read = content.safeParse(item);
    if (!read.success) {
      context.addIssue({ code: "custom", message: "not a message's content" });
      return z.NEVER;
    }
    const { at, history } = item;
    return { type: "message", ref: refOf(item), at, history, content: read.data };
  });

const items = {
  chat: z
    .object({
      chat_id: z.string().min(1),
      phone: z.string().nullish(),
      name: z.string().nullish(),
      replaces: z.array(z.string()).default([]),
    })
    .transform((item): IntakeItem => ({
      type: "contact",
      contactId: item.chat_id,
      phone: item.phone ?? null,
      name: item.name ?? null,
      replaces: item.replaces,
    })),
  message: messageItem,
  edit: z
    .object({ ...reference, text: z.string(), truncated: z.boolean().default(false) })
    .transform((item): IntakeItem => ({
      type: "edit",
      ref: refOf(item),
      at: item.at,
      text: item.text,
      truncated: item.truncated,
    })),
  delete: z
    .object(reference)
    .transform((item): IntakeItem => ({ type: "deletion", ref: refOf(item), at: item.at })),
  reaction: z
    .object({ ...reference, by_me: z.boolean(), emoji: z.string().nullable() })
    .transform((item): IntakeItem => ({
      type: "reaction",
      ref: refOf(item),
      at: item.at,
      byMe: item.by_me,
      emoji: item.emoji,
    })),
  receipt: z
    .object({
      chat_id: z.string().min(1),
      message_ids: z.array(z.string().min(1)),
      status: z.enum(["delivered", "read", "played"]),
    })
    .transform((item): IntakeItem => ({
      type: "receipt",
      contactId: item.chat_id,
      messageIds: item.message_ids,
      status: item.status,
    })),
  media_unavailable: z
    .object({ media_id: z.string(), reason: z.string() })
    .transform((item): IntakeItem => ({
      type: "mediaUnavailable",
      mediaId: item.media_id,
      reason: item.reason,
    })),
};

const itemSchemas = new Map<string, z.ZodType<IntakeItem>>(Object.entries(items));

const typed = z.object({ type: z.string() });

/** One item of a handover: `unknown` to ignore, or `malformed`, one that should have been read and was not. */
export function readItem(item: unknown): IntakeItem | "unknown" | "malformed" {
  const schema = itemSchemas.get(typed.safeParse(item).data?.type ?? "");
  return schema ? (schema.safeParse(item).data ?? "malformed") : "unknown";
}

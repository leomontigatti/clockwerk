import type { MessageStatus } from "#/lib/conversations.ts";
import type { ConversationSummary, ShownMessage } from "#/lib/inbox-queries.ts";

// What the inbox says of a message or a contact, where a screen has to work it out.

/** Why grimstroke could not bring a message, by its contract's `reason`. */
const unsupported = new Map([
  ["video", "Video"],
  ["sticker", "Sticker"],
  ["location", "Ubicación"],
  ["contact", "Contacto"],
]);

export function unsupportedLabel(reason: string | null) {
  return unsupported.get(reason ?? "") ?? "Mensaje";
}

type Summarized = Pick<ShownMessage, "kind" | "text" | "fileName" | "reason" | "deleted">;

/** A message in one line, for the list. */
export function previewOf(message: Summarized) {
  if (message.deleted) {
    return "Mensaje eliminado";
  }
  switch (message.kind) {
    case "text":
      return message.text ?? "";
    case "image":
      return message.text ?? "Foto";
    case "document":
      return message.text ?? message.fileName ?? "Archivo";
    case "voice":
      return "Mensaje de voz";
    case "unsupported":
      return `${unsupportedLabel(message.reason)}: miralo en el teléfono`;
  }
}

/** A phone as it is written in Argentina, or with only its `+` when it is from elsewhere. */
export function phoneLabel(phone: string) {
  const buenosAires = /^549(11)(\d{4})(\d{4})$/.exec(phone);
  return buenosAires ? `+54 9 ${buenosAires.slice(1, 3).join(" ")}-${buenosAires[3]}` : `+${phone}`;
}

export function contactLabel({ name, phone }: Pick<ConversationSummary, "name" | "phone">) {
  return name ?? (phone === null ? "Sin nombre" : phoneLabel(phone));
}

/** What became of a reply, and what to do about one that may not have gone. */
export function statusLabel(status: MessageStatus, error: string | null) {
  switch (status) {
    case "waiting":
      return "Esperando para salir";
    case "sending":
      return "Enviando";
    case "sent":
      return "Enviado";
    case "delivered":
      return "Entregado";
    case "read":
      return "Leído";
    case "played":
      return "Escuchado";
    case "failed":
      return error === "anotherNumber" ? "No salió: era para otro número" : "No salió";
    case "unknown":
      return "Puede haber salido: fijate en el teléfono";
  }
}

/** Why a file cannot be sent, whether the browser or the server says so. */
export const refusedFile = {
  tooLarge: "El archivo pesa más de 16 MB.",
  unsupportedFile: "Solo se pueden mandar fotos JPG o PNG y archivos PDF.",
};

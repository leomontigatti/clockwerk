import { boldParts } from "#/lib/whatsapp-text.ts";

/** A message's text as WhatsApp shows it. */
export const WhatsAppText = ({ text }: { text: string }) =>
  boldParts(text).map((part, place) =>
    // The parts have no id: their place is what names them.
    part.isBold ? <strong key={place}>{part.text}</strong> : part.text,
  );

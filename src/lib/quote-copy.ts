import { contactLabel } from "#/lib/inbox-copy.ts";
import type { OpenQuote, QuoteSummary } from "#/lib/quote-queries.ts";
import { pesos } from "#/lib/quotes.ts";
import type { QuoteStatus } from "#/lib/quotes.ts";
import { vehicleName } from "#/lib/vehicles.ts";

// What the screens say of a quote, where they have to work it out.

export const statusLabels: Record<QuoteStatus, string> = {
  draft: "Borrador",
  sent: "Enviado",
  accepted: "Aceptado",
  rejected: "Rechazado",
};

/** Whom it is for: its customer or, with none, its conversation's contact. */
export function whomOf({
  customer,
  conversation,
}: Pick<QuoteSummary, "customer" | "conversation">) {
  if (customer) {
    return customer.name;
  }
  return conversation ? `${contactLabel(conversation)} (sin cliente)` : "";
}

export const totalLabel = (total: number | null, parts: readonly unknown[]) =>
  total === null || parts.length === 0 ? "Sin precio" : pesos(total);

export const partsLabel = ({ parts }: Pick<QuoteSummary, "parts">) =>
  parts.map(({ description }) => description).join(", ") || "Sin repuestos";

/** Why a draft cannot be sent yet, and what to do about it; null when it can. */
export function whyNotSent({ quote, unready }: Pick<OpenQuote, "quote" | "unready">) {
  switch (unready) {
    case "anotherCustomersVehicle":
      return `El vehículo, ${quote.vehicle ? vehicleName(quote.vehicle) : ""}, ahora es de otro cliente. Elegí otro, o dejalo sin vehículo.`;
    case "noConversation":
      return "Este cliente no tiene ninguna conversación. Cuando te escriba por WhatsApp, vinculala y vas a poder enviarlo.";
    case "noLines":
      return "Agregá al menos un repuesto.";
    case "missingPrice":
      return "Falta un precio.";
    case null:
      return null;
  }
}

import { dateLabel } from "#/lib/dates.ts";
import { pesos, quoteTotal, validUntil } from "#/lib/quotes.ts";
import type { QuoteLine } from "#/lib/quotes.ts";
import { vehicleName } from "#/lib/vehicles.ts";

function lineText({ description, partNumber, quantity, unitPrice }: QuoteLine) {
  const code = partNumber === null ? "" : ` (cód. ${partNumber})`;
  const price = unitPrice ?? 0;
  const each = quantity === 1 ? "" : `${pesos(price)} c/u · `;
  return `${quantity} × ${description}${code}\n${each}${pesos(quantity * price)}`;
}

/** The WhatsApp message a quote goes out as, when it is sent at `sentAt`. */
export function quoteText(quote: {
  number: number;
  vehicle: Parameters<typeof vehicleName>[0] | null;
  lines: QuoteLine[];
  validDays: number;
  sentAt: number;
}) {
  const { number, vehicle, lines, validDays, sentAt } = quote;
  const heading = [`*Presupuesto N° ${number}*`, vehicle && vehicleName(vehicle)];
  return [
    heading.filter(Boolean).join("\n"),
    ...lines.map(lineText),
    [
      `*Total: ${pesos(quoteTotal(lines) ?? 0)}*`,
      "Precios en pesos, IVA incluido.",
      `Válido hasta el ${dateLabel(validUntil(sentAt, validDays))}.`,
    ].join("\n"),
  ].join("\n\n");
}

// The quotes' vocabulary and sums (GLOSSARY.md), shared by the organization's object and the screens.

/** `sent` until staff say what the customer answered. */
export const quoteStatuses = ["draft", "sent", "accepted", "rejected"] as const;

export type QuoteStatus = (typeof quoteStatuses)[number];

export const defaultValidDays = 7;

export interface QuoteLine {
  description: string;
  partNumber: string | null;
  quantity: number;
  /** In centavos, IVA included; null while a draft has no price for it. */
  unitPrice: number | null;
}

/** The sum in centavos; null while a line has no price. */
export function quoteTotal(lines: readonly Pick<QuoteLine, "quantity" | "unitPrice">[]) {
  let total = 0;
  for (const { quantity, unitPrice } of lines) {
    if (unitPrice === null) {
      return null;
    }
    total += quantity * unitPrice;
  }
  return total;
}

const dayMs = 24 * 60 * 60_000;

/** The last day a quote sent at `sentAt` holds, as an instant in it. */
export const validUntil = (sentAt: number, validDays: number) => sentAt + validDays * dayMs;

const currency = new Intl.NumberFormat("es-AR", {
  style: "currency",
  currency: "ARS",
  trailingZeroDisplay: "stripIfInteger",
});

/** Centavos as staff and customers read them: "$ 25.000", "$ 1.250,50". */
export const pesos = (centavos: number) => currency.format(centavos / 100);

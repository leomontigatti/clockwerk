import * as z from "zod";

import { optionalText, requiredText } from "#/lib/input.ts";

// The quotes' vocabulary and sums (GLOSSARY.md), shared by the organization's object and the screens.

/** `sent` until staff say what the customer answered. */
export const quoteStatuses = ["draft", "sent", "accepted", "rejected"] as const;

export type QuoteStatus = (typeof quoteStatuses)[number];

export const defaultValidDays = 7;

const quoteLine = z.object({
  description: requiredText,
  partNumber: optionalText,
  quantity: z.number().int().min(1).max(1000),
  /** In centavos, IVA included; null while a draft has no price for it. */
  unitPrice: z.number().int().min(0).max(10_000_000_000).nullable().default(null),
});

export type QuoteLine = z.output<typeof quoteLine>;

/** What staff write in a quote: the object reads it by this, and the page checks itself by it. */
export const quoteContent = z.object({
  validDays: z.number().int().min(1).max(365).default(defaultValidDays),
  lines: z.array(quoteLine).max(100).default([]),
});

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

const amount = new Intl.NumberFormat("es-AR", {
  minimumFractionDigits: 2,
  trailingZeroDisplay: "stripIfInteger",
});

/** Centavos as a price's field holds them: "25.000", "1.250,50". */
export const priceText = (centavos: number | null) =>
  centavos === null ? "" : amount.format(centavos / 100);

/**
 * The centavos of a price as one writes it here: "25000", "25.000", "$ 1.250,50". A lone point with
 * other than three digits after it is a decimal one. Null when blank, NaN when it is not a price.
 */
export function readPrice(text: string) {
  const written = text.replaceAll(/[\s$]/g, "");
  if (written === "") {
    return null;
  }
  if (/^\d+\.\d{1,2}$/.test(written)) {
    return Math.round(Number(written) * 100);
  }
  if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?$/.test(written)) {
    return Number.NaN;
  }
  return Math.round(Number(written.replaceAll(".", "").replace(",", ".")) * 100);
}

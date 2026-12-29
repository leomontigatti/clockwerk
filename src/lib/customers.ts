import * as z from "zod";

import { optionalText, requiredText } from "#/lib/input.ts";

// The customers' vocabulary (GLOSSARY.md), shared by the organization's object and the screens.

/** How a customer stands before IVA, as an invoice asks for it. */
export const ivaConditions = ["registered", "simplified", "exempt", "finalConsumer"] as const;

type IvaCondition = (typeof ivaConditions)[number];

export const ivaLabels: Record<IvaCondition, string> = {
  registered: "Responsable inscripto",
  simplified: "Monotributista",
  exempt: "Exento",
  finalConsumer: "Consumidor final",
};

/** What is known of a customer: the object reads it by this, and the form checks itself by it. */
export const customerFields = z.object({
  name: requiredText,
  phone: optionalText.refine((phone) => phone === null || /\d/.test(phone)),
  email: z
    .literal("")
    .transform(() => null)
    .or(z.email())
    .nullable()
    .default(null),
  deliveryAddress: optionalText,
  legalName: optionalText,
  taxId: optionalText,
  ivaCondition: z.enum(ivaConditions).nullable().default(null),
  fiscalAddress: optionalText,
});

/** What a customer still needs before parts can be sold and delivered to them. */
export const customerLacks = (customer: {
  phone: string | null;
  deliveryAddress: string | null;
}) => [
  ...(customer.phone === null ? ["el teléfono"] : []),
  ...(customer.deliveryAddress === null ? ["el domicilio de entrega"] : []),
];

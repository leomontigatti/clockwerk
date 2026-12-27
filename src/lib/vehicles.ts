import * as z from "zod";

import { optionalText, requiredText } from "#/lib/input.ts";

// The vehicles' vocabulary (GLOSSARY.md), shared by the organization's object and the screens.

/** What is written on a plate or a chassis, however it was spaced. */
const code = optionalText.transform((text) => text?.replaceAll(/[\s-]/g, "").toUpperCase() || null);

/** What is known of a vehicle: the object reads it by this, and the form checks itself by it. */
export const vehicleFields = z.object({
  /** Whose it is. */
  customerId: z.string(),
  brand: requiredText,
  model: requiredText,
  year: z.number().int().min(1900).max(2100).nullable().default(null),
  vin: code,
  licencePlate: code,
  engine: optionalText,
});

export const vehicleName = (vehicle: { brand: string; model: string; year: number | null }) =>
  [vehicle.brand, vehicle.model, vehicle.year].filter((part) => part !== null).join(" ");

/** What a vehicle still needs before its parts can be looked up. */
export const vehicleLacks = ({ vin }: { vin: string | null }) =>
  vin === null ? ["el VIN o chasis"] : [];

/** Whether `vin` cannot be a VIN: an older chassis number is not one, so it only earns a warning. */
export const isOddVin = (vin: string) => {
  const written = code.safeParse(vin).data ?? "";
  return written !== "" && !/^[A-HJ-NPR-Z0-9]{17}$/.test(written);
};

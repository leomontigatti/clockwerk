import { asc, eq } from "drizzle-orm";
import * as z from "zod";

import { searcher } from "#/lib/search-text.ts";

import { customerExists } from "#/organization/customers.ts";
import type { ListInput } from "#/organization/customers.ts";
import type { Database } from "#/organization/database.ts";
import { listInput, optionalText, requiredText } from "#/organization/input.ts";
import { customer, customerVehicle, vehicle } from "#/organization/schema.ts";

// The cars and trucks parts are bought for.

/** What is written on a plate or a chassis, however it was spaced. */
const code = optionalText.transform((text) => text?.replaceAll(/[\s-]/g, "").toUpperCase() || null);

const fields = z.object({
  brand: requiredText,
  model: requiredText,
  year: z.number().int().min(1900).max(2100).nullable().default(null),
  vin: code,
  licencePlate: code,
  engine: optionalText,
});

const newVehicleSchema = fields.extend({
  /** Whose it is, linked at once. */
  customerId: z.string().nullable().default(null),
});

export type NewVehicleInput = z.input<typeof newVehicleSchema>;

export function createVehicle(database: Database, input: NewVehicleInput) {
  const parsed = newVehicleSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, reason: "invalidInput" } as const;
  }
  const { customerId, ...values } = parsed.data;
  return database.transaction((tx) => {
    if (customerId !== null && !customerExists(tx, customerId)) {
      return { ok: false, reason: "notFound" } as const;
    }
    const { id } = tx.insert(vehicle).values(values).returning({ id: vehicle.id }).get();
    if (customerId !== null) {
      tx.insert(customerVehicle).values({ customerId, vehicleId: id }).run();
    }
    return { ok: true, vehicleId: id } as const;
  });
}

const vehicleSchema = fields.extend({ vehicleId: z.string() });

export type VehicleInput = z.input<typeof vehicleSchema>;

/** Replaces all that is known of a vehicle. */
export function updateVehicle(database: Database, input: VehicleInput) {
  const parsed = vehicleSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, reason: "invalidInput" } as const;
  }
  const { vehicleId, ...values } = parsed.data;
  const changed = database
    .update(vehicle)
    .set(values)
    .where(eq(vehicle.id, vehicleId))
    .returning({ id: vehicle.id })
    .get();
  return changed ? ({ ok: true } as const) : ({ ok: false, reason: "notFound" } as const);
}

/** The vehicles with `search` in what is known of them or in a customer's name, by brand and model. */
export function listVehicles(database: Database, input: ListInput) {
  const parsed = listInput.safeParse(input);
  if (!parsed.success) {
    return { ok: false, reason: "invalidInput" } as const;
  }
  const { search, limit } = parsed.data;
  const holds = searcher(search);
  const customers = new Map<string, { id: string; name: string }[]>();
  for (const { vehicleId, ...one } of database
    .select({ vehicleId: customerVehicle.vehicleId, id: customer.id, name: customer.name })
    .from(customerVehicle)
    .innerJoin(customer, eq(customer.id, customerVehicle.customerId))
    .orderBy(asc(customer.name))
    .all()) {
    customers.set(vehicleId, [...(customers.get(vehicleId) ?? []), one]);
  }
  const found = database
    .select()
    .from(vehicle)
    .orderBy(asc(vehicle.brand), asc(vehicle.model), asc(vehicle.year))
    .all()
    .map((one) => ({
      ...one,
      customers: customers.get(one.id) ?? [],
    }))
    .filter((one) => {
      const { brand, model, year, engine, vin, licencePlate } = one;
      const names = one.customers.map(({ name }) => name);
      return holds({
        texts: [
          brand,
          model,
          year === null ? null : String(year),
          engine,
          vin,
          licencePlate,
          ...names,
        ],
        numbers: [],
      });
    });
  return { ok: true, hasMore: found.length > limit, vehicles: found.slice(0, limit) } as const;
}

/** A vehicle and its customers. Its quotes are `listQuotes`'s. */
export function readVehicle(database: Database, vehicleId: string) {
  const found = database.select().from(vehicle).where(eq(vehicle.id, vehicleId)).get();
  if (!found) {
    return { ok: false, reason: "notFound" } as const;
  }
  return {
    ok: true,
    vehicle: found,
    customers: database
      .select({ id: customer.id, name: customer.name, phone: customer.phone })
      .from(customerVehicle)
      .innerJoin(customer, eq(customer.id, customerVehicle.customerId))
      .where(eq(customerVehicle.vehicleId, vehicleId))
      .orderBy(asc(customer.name))
      .all(),
  } as const;
}

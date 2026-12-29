import { asc, eq } from "drizzle-orm";
import * as z from "zod";

import { listInput } from "#/lib/input.ts";
import { searcher } from "#/lib/search-text.ts";
import { vehicleFields } from "#/lib/vehicles.ts";

import { customerExists } from "#/organization/customers.ts";
import type { ListInput } from "#/organization/customers.ts";
import type { Database } from "#/organization/database.ts";
import { customer, vehicle } from "#/organization/schema.ts";

// The cars and trucks parts are bought for.

export type NewVehicleInput = z.input<typeof vehicleFields>;

export function createVehicle(database: Database, input: NewVehicleInput) {
  const parsed = vehicleFields.safeParse(input);
  if (!parsed.success) {
    return { ok: false, reason: "invalidInput" } as const;
  }
  return database.transaction((tx) => {
    if (!customerExists(tx, parsed.data.customerId)) {
      return { ok: false, reason: "notFound" } as const;
    }
    const { id } = tx.insert(vehicle).values(parsed.data).returning({ id: vehicle.id }).get();
    return { ok: true, vehicleId: id } as const;
  });
}

const vehicleIdSchema = z.object({ vehicleId: z.string() });

export type VehicleInput = z.input<typeof vehicleIdSchema> & Partial<NewVehicleInput>;

/** Changes the fields it is sent, whose it is included, as `updateCustomer` does. */
export function updateVehicle(database: Database, input: VehicleInput) {
  const asked = vehicleIdSchema.safeParse(input);
  if (!asked.success) {
    return { ok: false, reason: "invalidInput" } as const;
  }
  const isAsked = eq(vehicle.id, asked.data.vehicleId);
  return database.transaction((tx) => {
    const stored = tx.select().from(vehicle).where(isAsked).get();
    if (!stored) {
      return { ok: false, reason: "notFound" } as const;
    }
    const parsed = vehicleFields.safeParse({ ...stored, ...input });
    if (!parsed.success) {
      return { ok: false, reason: "invalidInput" } as const;
    }
    if (!customerExists(tx, parsed.data.customerId)) {
      return { ok: false, reason: "notFound" } as const;
    }
    tx.update(vehicle).set(parsed.data).where(isAsked).run();
    return { ok: true } as const;
  });
}

/** The vehicles with `search` in what is known of them, their customer's name included, by brand and model. */
export function listVehicles(database: Database, input: ListInput) {
  const parsed = listInput.safeParse(input);
  if (!parsed.success) {
    return { ok: false, reason: "invalidInput" } as const;
  }
  const { search, limit } = parsed.data;
  const holds = searcher(search);
  const found = database
    .select({ vehicle, customer: { id: customer.id, name: customer.name } })
    .from(vehicle)
    .innerJoin(customer, eq(customer.id, vehicle.customerId))
    .orderBy(asc(vehicle.brand), asc(vehicle.model), asc(vehicle.year))
    .all()
    .map((row) => ({ ...row.vehicle, customer: row.customer }))
    .filter(({ brand, model, year, engine, vin, licencePlate, customer: owner }) =>
      holds({
        texts: [
          brand,
          model,
          year === null ? null : String(year),
          engine,
          vin,
          licencePlate,
          owner.name,
        ],
        numbers: [],
      }),
    );
  return { ok: true, hasMore: found.length > limit, vehicles: found.slice(0, limit) } as const;
}

/** A vehicle and its customer. Its quotes are `listQuotes`'s. */
export function readVehicle(database: Database, vehicleId: string) {
  const found = database
    .select({
      vehicle,
      customer: { id: customer.id, name: customer.name, phone: customer.phone },
    })
    .from(vehicle)
    .innerJoin(customer, eq(customer.id, vehicle.customerId))
    .where(eq(vehicle.id, vehicleId))
    .get();
  return found ? ({ ok: true, ...found } as const) : ({ ok: false, reason: "notFound" } as const);
}

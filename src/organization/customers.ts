import { and, asc, eq, isNotNull, isNull, sql } from "drizzle-orm";
import type { SQL } from "drizzle-orm";
import * as z from "zod";

import { ivaConditions } from "#/lib/customers.ts";
import { digitsOf, phoneKey } from "#/lib/phones.ts";
import { searcher } from "#/lib/search-text.ts";

import type { Database, Writer } from "#/organization/database.ts";
import { listInput, optionalText, requiredText } from "#/organization/input.ts";
import { conversation, customer, customerVehicle, quote, vehicle } from "#/organization/schema.ts";

// Who buys, and what is theirs: their vehicles and their conversations. Unlinking removes
// the link and nothing else.

const fields = z.object({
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

const newCustomerSchema = fields.extend({
  /** What the new customer is made from, linked to them at once. */
  conversationId: z.string().nullable().default(null),
  vehicleId: z.string().nullable().default(null),
});

export type NewCustomerInput = z.input<typeof newCustomerSchema>;

export function createCustomer(database: Database, input: NewCustomerInput) {
  const parsed = newCustomerSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, reason: "invalidInput" } as const;
  }
  const { conversationId, vehicleId, ...values } = parsed.data;
  return database.transaction((tx) => {
    if (
      (conversationId !== null && !conversationExists(tx, conversationId)) ||
      (vehicleId !== null && !vehicleExists(tx, vehicleId))
    ) {
      return { ok: false, reason: "notFound" } as const;
    }
    const { id } = tx.insert(customer).values(values).returning({ id: customer.id }).get();
    if (conversationId !== null) {
      tx.update(conversation)
        .set({ customerId: id })
        .where(eq(conversation.id, conversationId))
        .run();
      linkVehiclesQuotedIn(tx, conversationId);
    }
    if (vehicleId !== null) {
      tx.insert(customerVehicle).values({ customerId: id, vehicleId }).onConflictDoNothing().run();
    }
    return { ok: true, customerId: id } as const;
  });
}

const customerSchema = fields.extend({ customerId: z.string() });

export type CustomerInput = z.input<typeof customerSchema>;

/** Replaces all that is known of a customer. */
export function updateCustomer(database: Database, input: CustomerInput) {
  const parsed = customerSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, reason: "invalidInput" } as const;
  }
  const { customerId, ...values } = parsed.data;
  const changed = database
    .update(customer)
    .set(values)
    .where(eq(customer.id, customerId))
    .returning({ id: customer.id })
    .get();
  return changed ? ({ ok: true } as const) : ({ ok: false, reason: "notFound" } as const);
}

export type ListInput = z.input<typeof listInput>;

/** The customers whose name, phone or tax id holds `search`, by name. */
export function listCustomers(database: Database, input: ListInput) {
  const parsed = listInput.safeParse(input);
  if (!parsed.success) {
    return { ok: false, reason: "invalidInput" } as const;
  }
  const { search, limit } = parsed.data;
  const holds = searcher(search);
  const found = database
    .select({
      id: customer.id,
      name: customer.name,
      phone: customer.phone,
      legalName: customer.legalName,
      taxId: customer.taxId,
      vehicles: database.$count(
        customerVehicle,
        sql`${customerVehicle.customerId} = ${customer.id}`,
      ),
    })
    .from(customer)
    .all()
    .filter(({ name, legalName, phone, taxId }) =>
      holds({ texts: [name, legalName], numbers: [phone, taxId] }),
    )
    .sort((one, other) => one.name.localeCompare(other.name, "es"));
  return {
    ok: true,
    hasMore: found.length > limit,
    customers: found.slice(0, limit),
  } as const;
}

/** A customer, with their vehicles and conversations. Their quotes are `listQuotes`'s. */
export function readCustomer(database: Database, customerId: string) {
  const found = database.select().from(customer).where(eq(customer.id, customerId)).get();
  if (!found) {
    return { ok: false, reason: "notFound" } as const;
  }
  return {
    ok: true,
    customer: found,
    vehicles: database
      .select({ vehicle })
      .from(customerVehicle)
      .innerJoin(vehicle, eq(vehicle.id, customerVehicle.vehicleId))
      .where(eq(customerVehicle.customerId, customerId))
      .orderBy(asc(vehicle.brand), asc(vehicle.model))
      .all()
      .map((row) => row.vehicle),
    conversations: database
      .select({ id: conversation.id, name: conversation.name, phone: conversation.phone })
      .from(conversation)
      .where(eq(conversation.customerId, customerId))
      .orderBy(asc(conversation.createdAt))
      .all(),
  } as const;
}

const similarSchema = z.object({
  phone: z.string().default(""),
  taxId: z.string().default(""),
  /** The customer being edited, who is not their own repeat. */
  exceptId: z.string().nullable().default(null),
});

export type SimilarCustomersInput = z.input<typeof similarSchema>;

/** The customers who already have this phone or tax id, however each was written. */
export function similarCustomers(database: Database, input: SimilarCustomersInput) {
  const parsed = similarSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, reason: "invalidInput" } as const;
  }
  const { exceptId } = parsed.data;
  const phone = phoneKey(parsed.data.phone);
  const taxId = digitsOf(parsed.data.taxId);
  const customers = database
    .select({ id: customer.id, name: customer.name, phone: customer.phone, taxId: customer.taxId })
    .from(customer)
    .all()
    .map(({ id, name, ...row }) => ({
      id,
      name,
      samePhone: phone !== "" && phoneKey(row.phone ?? "") === phone,
      sameTaxId: taxId !== "" && digitsOf(row.taxId ?? "") === taxId,
    }))
    .filter(({ id, samePhone, sameTaxId }) => id !== exceptId && (samePhone || sameTaxId));
  return { ok: true, customers } as const;
}

const linkVehicleSchema = z.object({
  customerId: z.string(),
  vehicleId: z.string(),
  linked: z.boolean(),
});

export type LinkVehicleInput = z.input<typeof linkVehicleSchema>;

export function linkVehicle(database: Database, input: LinkVehicleInput) {
  const parsed = linkVehicleSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, reason: "invalidInput" } as const;
  }
  const { customerId, vehicleId, linked } = parsed.data;
  return database.transaction((tx) => {
    if (!customerExists(tx, customerId) || !vehicleExists(tx, vehicleId)) {
      return { ok: false, reason: "notFound" } as const;
    }
    if (linked) {
      tx.insert(customerVehicle).values({ customerId, vehicleId }).onConflictDoNothing().run();
    } else {
      tx.delete(customerVehicle)
        .where(
          and(eq(customerVehicle.customerId, customerId), eq(customerVehicle.vehicleId, vehicleId)),
        )
        .run();
    }
    return { ok: true } as const;
  });
}

const linkConversationSchema = z.object({
  conversationId: z.string(),
  /** Whose it is, in place of whoever it was; null for nobody's. */
  customerId: z.string().nullable(),
});

export type LinkConversationInput = z.input<typeof linkConversationSchema>;

export function linkConversation(database: Database, input: LinkConversationInput) {
  const parsed = linkConversationSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, reason: "invalidInput" } as const;
  }
  const { conversationId, customerId } = parsed.data;
  return database.transaction((tx) => {
    if (
      !conversationExists(tx, conversationId) ||
      (customerId !== null && !customerExists(tx, customerId))
    ) {
      return { ok: false, reason: "notFound" } as const;
    }
    tx.update(conversation).set({ customerId }).where(eq(conversation.id, conversationId)).run();
    linkVehiclesQuotedIn(tx, conversationId);
    return { ok: true } as const;
  });
}

/** Makes the vehicles of these quotes their customers', of those that have both. */
export function linkQuotedVehicles(writer: Writer, which: SQL | undefined) {
  const customerId = sql<string>`coalesce(${quote.customerId}, ${conversation.customerId})`;
  const links = writer
    .selectDistinct({ customerId, vehicleId: sql<string>`${quote.vehicleId}` })
    .from(quote)
    .leftJoin(conversation, eq(conversation.id, quote.conversationId))
    .where(and(which, isNotNull(customerId), isNotNull(quote.vehicleId)))
    .all();
  for (const link of links) {
    writer.insert(customerVehicle).values(link).onConflictDoNothing().run();
  }
}

/** The same for the quotes that are for whoever the conversation's customer is. */
export function linkVehiclesQuotedIn(writer: Writer, conversationId: string) {
  linkQuotedVehicles(
    writer,
    and(eq(quote.conversationId, conversationId), isNull(quote.customerId)),
  );
}

export function customerExists(writer: Writer, id: string) {
  return (
    writer.select({ id: customer.id }).from(customer).where(eq(customer.id, id)).get() !== undefined
  );
}

export function vehicleExists(writer: Writer, id: string) {
  return (
    writer.select({ id: vehicle.id }).from(vehicle).where(eq(vehicle.id, id)).get() !== undefined
  );
}

function conversationExists(writer: Writer, id: string) {
  return (
    writer
      .select({ id: conversation.id })
      .from(conversation)
      .where(eq(conversation.id, id))
      .get() !== undefined
  );
}

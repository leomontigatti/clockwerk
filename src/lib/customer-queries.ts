import { queryOptions } from "@tanstack/react-query";

import { isAccepted } from "#/lib/answers.ts";
import { liveKey } from "#/lib/live-updates.ts";
import {
  getCustomer,
  getCustomers,
  getSimilarCustomers,
  getVehicle,
  getVehicles,
} from "#/server/customers.functions.ts";

// Customers and vehicles, as the screens read them.

const customersKey = [...liveKey, "customers"];
const vehiclesKey = [...liveKey, "vehicles"];

/** More than a shop has: the tables and the comboboxes search, filter, sort and page all of them. */
const everyOne = { search: "", limit: 100_000 };

/** What was read, or the error a screen's refusal is: these inputs are the app's own. */
function accepted<Read extends { ok: boolean }>(read: Read, what: string) {
  if (!isAccepted(read)) {
    throw new Error(`${what} refused`);
  }
  return read;
}

export const customersQuery = () =>
  queryOptions({
    queryKey: [...customersKey, "all"],
    queryFn: async ({ signal }) =>
      accepted(await getCustomers({ data: everyOne, signal }), "the customers were").customers,
  });

/** A customer, their vehicles and their conversations; null when there is none. */
export const customerQuery = (customerId: string) =>
  queryOptions({
    queryKey: [...customersKey, "one", customerId],
    queryFn: async ({ signal }) => {
      const read = await getCustomer({ data: { customerId }, signal });
      return !read.ok && read.reason === "notFound" ? null : accepted(read, "the customer was");
    },
  });

/** Who else has this phone or tax id, but for the customer being edited. */
export const similarCustomersQuery = (asked: {
  phone: string;
  taxId: string;
  exceptId: string | null;
}) =>
  queryOptions({
    queryKey: [...customersKey, "similar", asked],
    queryFn: async ({ signal }) =>
      accepted(await getSimilarCustomers({ data: asked, signal }), "the similar customers were")
        .customers,
    enabled: asked.phone !== "" || asked.taxId !== "",
  });

export const vehiclesQuery = () =>
  queryOptions({
    queryKey: [...vehiclesKey, "all"],
    queryFn: async ({ signal }) =>
      accepted(await getVehicles({ data: everyOne, signal }), "the vehicles were").vehicles,
  });

/** A vehicle and its customer; null when there is none. */
export const vehicleQuery = (vehicleId: string) =>
  queryOptions({
    queryKey: [...vehiclesKey, "one", vehicleId],
    queryFn: async ({ signal }) => {
      const read = await getVehicle({ data: { vehicleId }, signal });
      return !read.ok && read.reason === "notFound" ? null : accepted(read, "the vehicle was");
    },
  });

export type Customer = Awaited<
  ReturnType<NonNullable<ReturnType<typeof customersQuery>["queryFn"]>>
>[number];
export type Vehicle = Awaited<
  ReturnType<NonNullable<ReturnType<typeof vehiclesQuery>["queryFn"]>>
>[number];

import { createServerFn } from "@tanstack/react-start";

import type {
  CustomerInput,
  LinkConversationInput,
  ListInput,
  NewCustomerInput,
  SimilarCustomersInput,
} from "#/organization/customers.ts";
import type { NewVehicleInput, VehicleInput } from "#/organization/vehicles.ts";
import { withOrganization } from "#/server/with-organization.ts";

// The calls on customers and what is theirs. The object reads each input itself: what a browser
// sends is checked there.

export const getCustomers = createServerFn({ method: "GET" })
  .validator((input: ListInput) => input)
  .handler(({ data }) =>
    withOrganization((organization, caller) => organization.customers(caller, data)),
  );

export const getCustomer = createServerFn({ method: "GET" })
  .validator((input: { customerId: string }) => input)
  .handler(({ data }) =>
    withOrganization((organization, caller) => organization.customer(caller, data.customerId)),
  );

export const getSimilarCustomers = createServerFn({ method: "GET" })
  .validator((input: SimilarCustomersInput) => input)
  .handler(({ data }) =>
    withOrganization((organization, caller) => organization.similarCustomers(caller, data)),
  );

export const saveNewCustomer = createServerFn({ method: "POST" })
  .validator((input: NewCustomerInput) => input)
  .handler(({ data }) =>
    withOrganization((organization, caller) => organization.createCustomer(caller, data)),
  );

export const saveCustomer = createServerFn({ method: "POST" })
  .validator((input: CustomerInput) => input)
  .handler(({ data }) =>
    withOrganization((organization, caller) => organization.updateCustomer(caller, data)),
  );

export const saveConversationCustomer = createServerFn({ method: "POST" })
  .validator((input: LinkConversationInput) => input)
  .handler(({ data }) =>
    withOrganization((organization, caller) => organization.linkConversation(caller, data)),
  );

export const getVehicles = createServerFn({ method: "GET" })
  .validator((input: ListInput) => input)
  .handler(({ data }) =>
    withOrganization((organization, caller) => organization.vehicles(caller, data)),
  );

export const getVehicle = createServerFn({ method: "GET" })
  .validator((input: { vehicleId: string }) => input)
  .handler(({ data }) =>
    withOrganization((organization, caller) => organization.vehicle(caller, data.vehicleId)),
  );

export const saveNewVehicle = createServerFn({ method: "POST" })
  .validator((input: NewVehicleInput) => input)
  .handler(({ data }) =>
    withOrganization((organization, caller) => organization.createVehicle(caller, data)),
  );

export const saveVehicle = createServerFn({ method: "POST" })
  .validator((input: VehicleInput) => input)
  .handler(({ data }) =>
    withOrganization((organization, caller) => organization.updateVehicle(caller, data)),
  );

import { describe, expect, it } from "vite-plus/test";

import {
  addCustomer,
  bringChat,
  setUpPairedOrganization,
  setUpTestOrganization,
  staffCaller,
} from "#/organization/organization.test-support.ts";

type Organization = Awaited<ReturnType<typeof setUpTestOrganization>>;

const ana = { name: "Ana Ejemplo", phone: "11 0000-0101" };
const corsa = { brand: "Chevrolet", model: "Corsa" };

async function addVehicle(
  organization: Organization,
  input: Parameters<Organization["createVehicle"]>[1],
) {
  const created = await organization.createVehicle(staffCaller, input);
  if (!created.ok) {
    throw new Error(created.reason);
  }
  return created.vehicleId;
}

describe("customers", () => {
  it("keeps a blank optional field as unknown, and refuses one with no name or a phone with no digits", async () => {
    const organization = await setUpTestOrganization();
    const customerId = await addCustomer(organization, { ...ana, email: "", taxId: "  " });
    for (const wrong of [{ name: " " }, { phone: "sin teléfono" }]) {
      expect(await organization.createCustomer(staffCaller, { ...ana, ...wrong })).toEqual({
        ok: false,
        reason: "invalidInput",
      });
      expect(
        await organization.updateCustomer(staffCaller, { ...ana, ...wrong, customerId }),
      ).toEqual({ ok: false, reason: "invalidInput" });
    }

    expect(await organization.customers(staffCaller, {})).toMatchObject({
      customers: [{ id: customerId, ...ana }],
    });
    expect(await organization.customer(staffCaller, customerId)).toMatchObject({
      customer: { ...ana, email: null, taxId: null },
    });
  });

  it("can have no phone, and is then like nobody else with none", async () => {
    const organization = await setUpTestOrganization();
    const customerId = await addCustomer(organization, { name: "Nora Ejemplo", phone: " " });
    await addCustomer(organization, { name: "Zoe Ejemplo" });

    expect(await organization.customers(staffCaller, { search: "nora" })).toMatchObject({
      customers: [{ id: customerId, phone: null }],
    });
    expect(await organization.similarCustomers(staffCaller, { phone: "" })).toEqual({
      ok: true,
      customers: [],
    });
    await organization.updateCustomer(staffCaller, { ...ana, customerId });
    await organization.updateCustomer(staffCaller, { name: ana.name, phone: "", customerId });
    expect(await organization.customer(staffCaller, customerId)).toMatchObject({
      customer: { name: ana.name, phone: null },
    });
  });

  it("keeps what an edit does not send, clears what it sends blank, and refuses no name", async () => {
    const organization = await setUpTestOrganization();
    const known = { ...ana, email: "ana@prueba.example.com", ivaCondition: "exempt" } as const;
    const customerId = await addCustomer(organization, known);
    const edit = (change: Omit<Parameters<Organization["updateCustomer"]>[1], "customerId">) =>
      organization.updateCustomer(staffCaller, { ...change, customerId });

    expect(await edit({ phone: "11 0000-0202" })).toEqual({ ok: true });
    expect(await edit({ email: "" })).toEqual({ ok: true });
    expect(await edit({ name: " ", taxId: "20000000019" })).toEqual({
      ok: false,
      reason: "invalidInput",
    });
    expect(await organization.customer(staffCaller, customerId)).toMatchObject({
      customer: { ...known, phone: "11 0000-0202", email: null, taxId: null },
    });
  });

  it("finds a customer by words of the name in any order, by phone and by tax id", async () => {
    const organization = await setUpTestOrganization();
    await addCustomer(organization, {
      name: "Ramón Prueba",
      phone: "+54 9 11 0000-0101",
      taxId: "20-00000001-9",
    });
    await addCustomer(organization, { name: "Zoe Ejemplo", phone: "11 0000-0202" });

    const found = async (search: string) => {
      const read = await organization.customers(staffCaller, { search });
      return read.ok ? read.customers.map(({ name }) => name) : read.reason;
    };
    expect(await found("prueba RAMON")).toEqual(["Ramón Prueba"]);
    expect(await found("00000101")).toEqual(["Ramón Prueba"]);
    expect(await found("011 15 0000-0202")).toEqual(["Zoe Ejemplo"]);
    expect(await found("20000000019")).toEqual(["Ramón Prueba"]);
    expect(await found("ramon ejemplo")).toEqual([]);
    await addCustomer(organization, { name: "Sin ceros", phone: "2211 123456" });
    expect(await found("00")).not.toContain("Sin ceros");
    expect(await found("")).toEqual(["Ramón Prueba", "Sin ceros", "Zoe Ejemplo"]);
  });

  it("tells who has the same phone or tax id written another way, except the one being edited", async () => {
    const organization = await setUpTestOrganization();
    const customerId = await addCustomer(organization, { ...ana, taxId: "20-00000001-9" });
    await addCustomer(organization, { name: "Sin CUIT", phone: "11 0000-0202" });

    const similar = (input: Parameters<Organization["similarCustomers"]>[1]) =>
      organization.similarCustomers(staffCaller, input);
    expect(await similar({ phone: "+54 9 11 0000-0101", taxId: "" })).toEqual({
      ok: true,
      customers: [{ id: customerId, name: ana.name, samePhone: true, sameTaxId: false }],
    });
    expect(await similar({ phone: "", taxId: "20000000019" })).toMatchObject({
      customers: [{ id: customerId, samePhone: false, sameTaxId: true }],
    });
    expect(await similar({ phone: ana.phone, exceptId: customerId })).toMatchObject({
      customers: [],
    });
    expect(await similar({})).toMatchObject({ customers: [] });
  });
});

describe("a customer's vehicles", () => {
  it("is one customer's at a time, and an edit can make it another's", async () => {
    const organization = await setUpTestOrganization();
    const customerId = await addCustomer(organization, ana);
    const otherId = await addCustomer(organization, { ...ana, name: "Beto Ejemplo" });
    const vehicleId = await addVehicle(organization, { ...corsa, customerId });
    expect(await organization.customer(staffCaller, customerId)).toMatchObject({
      vehicles: [{ id: vehicleId }],
    });

    const change = (to: string) =>
      organization.updateVehicle(staffCaller, { ...corsa, vehicleId, year: 2008, customerId: to });
    expect(await change("none")).toEqual({ ok: false, reason: "notFound" });
    expect(await organization.vehicle(staffCaller, vehicleId)).toMatchObject({
      vehicle: { year: null },
      customer: { id: customerId, name: ana.name },
    });

    expect(await change(otherId)).toEqual({ ok: true });
    expect(await organization.vehicle(staffCaller, vehicleId)).toMatchObject({
      vehicle: { year: 2008 },
      customer: { id: otherId, name: "Beto Ejemplo" },
    });
    expect(await organization.customers(staffCaller, {})).toMatchObject({
      customers: [
        { id: customerId, vehicles: 0 },
        { id: otherId, vehicles: 1 },
      ],
    });
  });

  it("keeps what an edit does not send, clears what it sends blank, and refuses no brand", async () => {
    const organization = await setUpTestOrganization();
    const customerId = await addCustomer(organization, ana);
    const known = { ...corsa, year: 2008, licencePlate: "AAA000", engine: "1.6", customerId };
    const vehicleId = await addVehicle(organization, known);
    const edit = (change: Omit<Parameters<Organization["updateVehicle"]>[1], "vehicleId">) =>
      organization.updateVehicle(staffCaller, { ...change, vehicleId });

    expect(await edit({ licencePlate: "bbb 111" })).toEqual({ ok: true });
    expect(await edit({ year: null, engine: "" })).toEqual({ ok: true });
    expect(await edit({ brand: " ", vin: "123" })).toEqual({ ok: false, reason: "invalidInput" });
    expect(await organization.vehicle(staffCaller, vehicleId)).toMatchObject({
      vehicle: { ...known, licencePlate: "BBB111", year: null, engine: null, vin: null },
    });
  });

  it("creates nothing when what it is to be linked to is not there", async () => {
    const organization = await setUpTestOrganization();
    const missing = { ok: false, reason: "notFound" };
    expect(
      await organization.createCustomer(staffCaller, { ...ana, conversationId: "none" }),
    ).toEqual(missing);
    expect(await organization.createVehicle(staffCaller, { ...corsa, customerId: "none" })).toEqual(
      missing,
    );

    expect(await organization.customers(staffCaller, {})).toMatchObject({ customers: [] });
    expect(await organization.vehicles(staffCaller, {})).toMatchObject({ vehicles: [] });
  });

  it("finds a vehicle by its plate, its year or its customer", async () => {
    const organization = await setUpTestOrganization();
    const customerId = await addCustomer(organization, ana);
    await addVehicle(organization, { ...corsa, year: 2008, licencePlate: "aaa 000", customerId });
    const otherId = await addCustomer(organization, { name: "Beto Prueba" });
    await addVehicle(organization, { brand: "Ford", model: "Ka", customerId: otherId });

    for (const search of ["AAA000", "AAA-000", "corsa 2008", "ana corsa"]) {
      expect(await organization.vehicles(staffCaller, { search })).toMatchObject({
        vehicles: [{ model: "Corsa", licencePlate: "AAA000", customer: { id: customerId } }],
      });
    }
  });
});

describe("a customer's conversations", () => {
  it("lists each customer with what a delivery and an invoice need, and whether they have a conversation", async () => {
    const at = await setUpPairedOrganization();
    const conversationId = await bringChat(at, "Ana WhatsApp");
    const known = { deliveryAddress: "Calle Falsa 123", ivaCondition: "exempt" } as const;
    await addCustomer(at.organization, { ...ana, ...known, conversationId });
    await addCustomer(at.organization, { name: "Beto Ejemplo" });

    expect(await at.organization.customers(staffCaller, {})).toMatchObject({
      customers: [
        { ...known, conversations: 1 },
        { deliveryAddress: null, ivaCondition: null, conversations: 0 },
      ],
    });
  });

  it("links a conversation from either side, and unlinking deletes neither", async () => {
    const at = await setUpPairedOrganization();
    const { organization } = at;
    const first = await bringChat(at, "Ana WhatsApp");
    const second = await bringChat(at, "Taller Prueba");
    const customerId = await addCustomer(organization, { ...ana, conversationId: first });
    await organization.linkConversation(staffCaller, { conversationId: second, customerId });

    const linked = await organization.customer(staffCaller, customerId);
    expect(linked.ok && new Set(linked.conversations.map(({ id }) => id))).toEqual(
      new Set([first, second]),
    );
    expect(await organization.conversation(staffCaller, { conversationId: second })).toMatchObject({
      conversation: { customer: { id: customerId, name: ana.name } },
    });

    await organization.linkConversation(staffCaller, { conversationId: first, customerId: null });
    expect(await organization.customer(staffCaller, customerId)).toMatchObject({
      customer: ana,
      conversations: [{ id: second }],
    });
    expect(await organization.conversation(staffCaller, { conversationId: first })).toMatchObject({
      conversation: { name: "Ana WhatsApp", customer: null },
      messages: [{ text: "Hola" }],
    });
  });

  it("finds a conversation by its customer's name", async () => {
    const at = await setUpPairedOrganization();
    const first = await bringChat(at, "Taller");
    await addCustomer(at.organization, { ...ana, conversationId: first });

    expect(
      await at.organization.conversations(staffCaller, {
        visibility: ["active"],
        search: "ejemplo",
      }),
    ).toMatchObject({ conversations: [{ id: first, customer: { name: ana.name } }] });
  });
});

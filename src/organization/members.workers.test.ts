import { describe, expect, it } from "vite-plus/test";

import {
  adminCaller,
  deactivate,
  freshOrganization,
  setUpTestOrganization,
  staffCaller,
} from "#/organization/organization.test-support.ts";

const newMember = {
  userId: "user-new",
  name: "Carla Nueva",
  email: "carla@example.com",
  role: "staff" as const,
};

describe("setting up an organization", () => {
  it("creates it with its first admin, once: a second setup changes nothing", async () => {
    const { organization, organizationId } = freshOrganization();
    const admin = { ...adminCaller, name: "Ana Admin", email: "Ana@Example.com" };

    expect(await organization.setUp({ organizationId, name: "Uno", admin })).toEqual({ ok: true });
    expect(
      await organization.setUp({
        organizationId,
        name: "Dos",
        admin: { userId: "user-other", name: "Otra", email: "otra@example.com" },
      }),
    ).toEqual({ ok: false, reason: "alreadySetUp" });

    expect(await organization.viewer(adminCaller)).toEqual({
      ok: true,
      viewer: {
        userId: adminCaller.userId,
        name: "Ana Admin",
        email: "ana@example.com",
        role: "admin",
        organizationName: "Uno",
      },
    });
    expect(await organization.activeMembers()).toHaveLength(1);
  });

  it("creates nothing when its admin is refused", async () => {
    const { organization, organizationId } = freshOrganization();

    expect(
      await organization.setUp({
        organizationId,
        name: "Uno",
        admin: { ...adminCaller, name: " ", email: "ana@example.com" },
      }),
    ).toEqual({ ok: false, reason: "invalidMember" });
    expect(await organization.activeMembers()).toEqual([]);

    const admin = { ...adminCaller, name: "Ana Admin", email: "ana@example.com" };
    expect(await organization.setUp({ organizationId, name: "Uno", admin })).toEqual({ ok: true });
  });
});

describe("who may call the organization", () => {
  it("refuses someone who is not a member as signed out", async () => {
    const organization = await setUpTestOrganization();

    expect(await organization.viewer({ userId: "user-stranger" })).toEqual({
      ok: false,
      reason: "unauthenticated",
    });
  });

  it("refuses a deactivated member as signed out, and no longer lists them", async () => {
    const organization = await setUpTestOrganization();
    await deactivate(organization, staffCaller.userId);

    expect(await organization.viewer(staffCaller)).toEqual({
      ok: false,
      reason: "unauthenticated",
    });
    expect((await organization.activeMembers()).map(({ userId }) => userId)).toEqual([
      adminCaller.userId,
    ]);
  });

  it("lets only an admin add a member", async () => {
    const organization = await setUpTestOrganization();

    expect(await organization.addMember(staffCaller, newMember)).toEqual({
      ok: false,
      reason: "forbidden",
    });
    expect(await organization.activeMembers()).toHaveLength(2);
    expect(await organization.addMember(adminCaller, newMember)).toEqual({ ok: true });
    expect(await organization.activeMembers()).toHaveLength(3);
  });

  it("refuses a second member with an email already taken, whatever its case", async () => {
    const organization = await setUpTestOrganization();

    expect(
      await organization.addMember(adminCaller, { ...newMember, email: "BRUNO@example.com" }),
    ).toEqual({ ok: false, reason: "memberExists" });
    expect(await organization.activeMembers()).toHaveLength(2);
  });
});

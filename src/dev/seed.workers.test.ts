import { expect, it } from "vite-plus/test";

import { seedDevOrganization } from "#/dev/seed.ts";
import { devOrganizationName, devPeople } from "#/dev/world.ts";
import { freshOrganization } from "#/organization/organization.test-support.ts";

it("finishes a seed that stopped after the admin, and adds nobody twice", async () => {
  const { organization, organizationId } = freshOrganization();
  const { admin, staff } = devPeople;
  await organization.setUp({ organizationId, name: devOrganizationName, admin });

  await seedDevOrganization(organization);
  const members = await seedDevOrganization(organization);

  expect(members.map(({ userId }) => userId)).toEqual([admin.userId, staff.userId]);
});

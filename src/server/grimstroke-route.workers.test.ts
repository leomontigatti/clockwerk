import { beforeAll, describe, expect, it } from "vite-plus/test";

import { devOrganizationId } from "#/server/caller.ts";
import type { AuthMode } from "#/server/caller.ts";
import { serveGrimstroke } from "#/server/grimstroke-route.ts";
import { knownOrganization } from "#/server/known-organization.ts";
import { addUser, applyAuthMigrations, authEnv } from "#/test-support/better-auth.ts";

beforeAll(() => applyAuthMigrations());

async function pairAt(organizationId: string, body: string, mode: AuthMode = "betterAuth") {
  const answer = await serveGrimstroke(
    new Request(`https://clockwerk.test/grimstroke/${organizationId}/pair`, {
      method: "POST",
      body,
    }),
    (id) => knownOrganization(authEnv, mode, id),
  );
  return answer?.status;
}

const wrongCode = JSON.stringify({ contract: 1, code: "WRONG234" });

describe("grimstroke's route", () => {
  it("reaches an organization that has a user, and creates none for a made-up id", async () => {
    const organizationId = crypto.randomUUID();
    await addUser(organizationId);

    expect(await pairAt(organizationId, wrongCode)).toBe(403);
    expect(await pairAt(crypto.randomUUID(), wrongCode)).toBe(404);
  });

  it("reaches only the dev organization with the dev sign-in", async () => {
    expect(await pairAt(devOrganizationId, wrongCode, "dev")).toBe(403);
    expect(await pairAt("another", wrongCode, "dev")).toBe(404);
  });

  it("refuses a body that is not the contract's, or another version of it", async () => {
    expect(await pairAt(devOrganizationId, "not json", "dev")).toBe(400);
    expect(
      await pairAt(devOrganizationId, JSON.stringify({ contract: 2, code: "WRONG234" }), "dev"),
    ).toBe(400);
  });

  it("leaves every other path to the app", async () => {
    const find = () => Promise.reject(new Error("looked for an organization"));

    expect(
      await serveGrimstroke(new Request("https://clockwerk.test/conversaciones"), find),
    ).toBeNull();
  });
});

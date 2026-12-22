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
  it("refuses a made-up organization as it does a wrong code or token, without reaching an object", async () => {
    const organizationId = crypto.randomUUID();
    await addUser(organizationId);

    expect(await pairAt(organizationId, wrongCode)).toBe(403);
    expect(await knownOrganization(authEnv, "betterAuth", organizationId)).not.toBeNull();

    const madeUp = crypto.randomUUID();
    expect(await pairAt(madeUp, wrongCode)).toBe(403);
    expect(await knownOrganization(authEnv, "betterAuth", madeUp)).toBeNull();
    const connecting = await serveGrimstroke(
      new Request(`https://clockwerk.test/grimstroke/${madeUp}/connect`),
      () => Promise.resolve(null),
    );
    expect(connecting?.status).toBe(401);
  });

  it("knows only the dev organization with the dev sign-in", async () => {
    expect(await knownOrganization(authEnv, "dev", devOrganizationId)).not.toBeNull();
    expect(await knownOrganization(authEnv, "dev", "another")).toBeNull();
  });

  it("refuses a body that is not the contract's, or another version of it", async () => {
    expect(await pairAt(devOrganizationId, "not json", "dev")).toBe(400);
    expect(
      await pairAt(devOrganizationId, JSON.stringify({ contract: 2, code: "WRONG234" }), "dev"),
    ).toBe(400);
  });

  it("leaves every other path to the app", async () => {
    const find = () => Promise.reject(new Error("looked for an organization"));

    for (const path of ["conversaciones", "grimstroke/%zz/pair", "grimstroke/an-id/other"]) {
      expect(await serveGrimstroke(new Request(`https://clockwerk.test/${path}`), find)).toBeNull();
    }
  });
});

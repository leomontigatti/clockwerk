import { beforeAll, describe, expect, it } from "vite-plus/test";

import { betterAuthSession, hasUsers } from "#/server/auth.ts";
import { organizationObject, resolveCaller } from "#/server/caller.ts";
import { handleSetupRequest } from "#/server/organization-setup.ts";
import {
  addUser,
  appRequest,
  applyAuthMigrations,
  authEnv,
  postToAuth,
  signIn,
} from "#/test-support/better-auth.ts";

beforeAll(() => applyAuthMigrations());

const setupEnv = { ...authEnv, SETUP_SECRET: "the-setup-secret" };

function anOrganization() {
  const unique = crypto.randomUUID();
  return {
    organizationId: `repuestos-${unique}`,
    organizationName: "Repuestos Prueba",
    adminName: "Ana Prueba",
    adminEmail: `${unique}@example.com`,
    password: "a-starting-password",
  };
}

async function setUp(
  body: Record<string, string>,
  { secret = "the-setup-secret", env = setupEnv }: { secret?: string; env?: typeof authEnv } = {},
) {
  const response = await handleSetupRequest(
    new Request("https://clockwerk.test/api/setup", {
      method: "POST",
      headers: { authorization: `Bearer ${secret}`, "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
    env,
  );
  const answer: unknown = await response.json().catch(() => null);
  return { status: response.status, body: answer };
}

/** The names of whoever the organization's object holds. */
async function membersOf(organizationId: string) {
  const members = await organizationObject(setupEnv, organizationId).activeMembers();
  return members.map(({ name }) => name);
}

/** Who the app sees after signing in with these credentials. */
async function viewerAfterSignIn(credentials: { email: string; password: string }) {
  const resolved = await resolveCaller(
    appRequest(await signIn(credentials)),
    setupEnv,
    "betterAuth",
    betterAuthSession(setupEnv),
  );
  if (!resolved.ok) {
    throw new Error(resolved.reason);
  }
  return resolved.organization.viewer(resolved.caller);
}

describe("the setup endpoint", () => {
  it("creates an organization whose admin signs in with the starting password", async () => {
    const input = anOrganization();

    expect(await setUp(input)).toEqual({ status: 201, body: { ok: true } });

    expect(
      await viewerAfterSignIn({ email: input.adminEmail, password: input.password }),
    ).toMatchObject({
      ok: true,
      viewer: { role: "admin", name: input.adminName, organizationName: input.organizationName },
    });
  });

  it("answers 404 with no setup secret set and 401 to a wrong one, and creates nobody", async () => {
    const input = anOrganization();

    const unset = await setUp(input, { env: authEnv });
    const wrong = await setUp(input, { secret: "another-secret" });
    const empty = await setUp(input, { secret: "" });

    expect([unset.status, wrong.status, empty.status]).toEqual([404, 401, 401]);
    expect(await hasUsers(setupEnv, input.organizationId)).toBe(false);
    expect(await membersOf(input.organizationId)).toEqual([]);
  });

  it.each([
    ["an id grimstroke's address cannot carry", { organizationId: "Repuestos Ñandú" }],
    ["a short password", { password: "short" }],
    ["a password with a line break, which no form can send", { password: "a-password-12\r" }],
  ])("refuses %s, and creates nobody", async (_case, wrong) => {
    const input = { ...anOrganization(), ...wrong };

    expect((await setUp(input)).status).toBe(400);

    expect(await hasUsers(setupEnv, input.organizationId)).toBe(false);
    expect(await membersOf(input.organizationId)).toEqual([]);
  });

  it("changes nothing in an organization that is already set up", async () => {
    const input = anOrganization();
    await setUp(input);
    const intruder = {
      ...input,
      organizationName: "Otra",
      adminName: "Otra",
      adminEmail: `other-${input.adminEmail}`,
    };

    const again = await setUp({ ...input, password: "another-password" });
    const withAnother = await setUp(intruder);

    const refused = { status: 409, body: { ok: false, reason: "alreadySetUp" } };
    expect([again, withAnother]).toEqual([refused, refused]);
    const attempts = [
      { email: input.adminEmail, password: "another-password" },
      { email: intruder.adminEmail, password: intruder.password },
    ];
    for (const attempt of attempts) {
      expect((await postToAuth("sign-in/email", attempt)).status).toBe(401);
    }
    expect(
      await viewerAfterSignIn({ email: input.adminEmail, password: input.password }),
    ).toMatchObject({ ok: true, viewer: { organizationName: input.organizationName } });
    expect(await membersOf(input.organizationId)).toEqual([input.adminName]);
  });

  it("refuses an email another organization uses, and creates nobody", async () => {
    const taken = await addUser(crypto.randomUUID());
    const input = { ...anOrganization(), adminEmail: taken.email };

    expect(await setUp(input)).toEqual({
      status: 409,
      body: { ok: false, reason: "emailTaken" },
    });

    expect(await hasUsers(setupEnv, input.organizationId)).toBe(false);
    expect(await membersOf(input.organizationId)).toEqual([]);
  });

  it("finishes a setup that stopped after the admin's account, with the password given last", async () => {
    const input = anOrganization();
    await addUser(input.organizationId, { email: input.adminEmail, password: "an-earlier-one" });

    expect((await setUp(input)).status).toBe(201);

    expect(
      await viewerAfterSignIn({ email: input.adminEmail, password: input.password }),
    ).toMatchObject({ ok: true, viewer: { role: "admin" } });
  });
});

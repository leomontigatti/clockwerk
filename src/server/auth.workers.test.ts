import { env } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vite-plus/test";

import { handleAuthRequest, signInRateLimit } from "#/server/auth.ts";
import {
  addUser,
  applyAuthMigrations,
  authEnv,
  postToAuth,
  signIn,
} from "#/test-support/better-auth.ts";

beforeAll(() => applyAuthMigrations());

describe("signing in at /api/auth", () => {
  it("refuses a wrong password and an unknown email alike, and sets no session", async () => {
    const user = await addUser("org-a");

    const wrongPassword = await postToAuth("sign-in/email", {
      email: user.email,
      password: "not-the-password",
    });
    const unknownEmail = await postToAuth("sign-in/email", {
      email: "nobody@example.com",
      password: user.password,
    });

    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(await wrongPassword.json()).toEqual(await unknownEmail.json());
    expect(wrongPassword.headers.getSetCookie()).toEqual([]);
    expect(unknownEmail.headers.getSetCookie()).toEqual([]);
  });

  it("sets the session cookie Secure, HttpOnly and SameSite=Lax", async () => {
    const user = await addUser("org-a");

    const response = await postToAuth("sign-in/email", user);

    const session = response.headers
      .getSetCookie()
      .find((cookie) => cookie.includes("session_token="));
    expect(session).toBeDefined();
    const attributes = session?.split(";").map((part) => part.trim().toLowerCase());
    expect(attributes).toEqual(expect.arrayContaining(["secure", "httponly", "samesite=lax"]));
  });

  it("is not open to sign-up", async () => {
    const credentials = { email: "intrusa@example.com", password: "a-password" };

    const response = await postToAuth("sign-up/email", { name: "Intrusa", ...credentials });

    expect(response.ok).toBe(false);
    expect((await postToAuth("sign-in/email", credentials)).status).toBe(401);
    // The email is still free, so no user was left behind either.
    await expect(addUser("org-a", credentials)).resolves.toMatchObject(credentials);
  });

  it("with BETTER_AUTH_URL set, lets in a sign-in from that address and refuses one from another", async () => {
    const user = await addUser("org-a");
    const workerEnv = { ...authEnv, BETTER_AUTH_URL: "https://app.clockwerk.test" };

    const own = await postToAuth(
      "sign-in/email",
      user,
      {},
      { from: "https://app.clockwerk.test", workerEnv },
    );
    const other = await postToAuth(
      "sign-in/email",
      user,
      {},
      { from: "https://elsewhere.test", workerEnv },
    );

    expect(own.status).toBe(200);
    expect(other.status).toBe(403);
    expect(other.headers.getSetCookie()).toEqual([]);
  });
});

describe("creating a user who signs in", () => {
  it("leaves nothing behind when it fails half-way, so a retry works", async () => {
    const user = { email: "ana@example.com", password: "the-password" };
    await env.AUTH_DB.prepare(
      "create trigger refuse_account before insert on account begin select raise(abort, 'refused'); end",
    ).run();
    await expect(addUser("org-a", user)).rejects.toThrow();
    await env.AUTH_DB.prepare("drop trigger refuse_account").run();

    await addUser("org-a", user);

    expect((await postToAuth("sign-in/email", user)).status).toBe(200);
  });
});

describe("the routes /api/auth serves", () => {
  it.each(["change-password", "update-user", "revoke-sessions", "request-password-reset"])(
    "answers 404 to %s, with a valid session too",
    async (path) => {
      const user = await addUser("org-a");
      const cookie = await signIn(user);

      const response = await postToAuth(
        path,
        { currentPassword: user.password, newPassword: "another-password", name: "Eva" },
        { cookie },
      );

      expect(response.status).toBe(404);
    },
  );

  it("answers 404 to a GET of the session", async () => {
    const user = await addUser("org-a");
    const cookie = await signIn(user);

    const response = await handleAuthRequest(
      new Request("https://clockwerk.test/api/auth/get-session", { headers: { cookie } }),
      authEnv,
    );

    expect(response.status).toBe(404);
  });
});

describe("the sign-in rate limit", () => {
  async function spendAttempts(
    email: string,
    headers: (attempt: number) => Record<string, string>,
  ) {
    for (let attempt = 0; attempt < signInRateLimit.max; attempt++) {
      const response = await postToAuth(
        "sign-in/email",
        { email, password: "not-the-password" },
        headers(attempt),
      );
      expect(response.status).toBe(401);
    }
  }

  it("refuses an address over the limit, the right password too, while another address gets in", async () => {
    const user = await addUser("org-a");
    await spendAttempts(user.email, () => ({ "cf-connecting-ip": "203.0.113.7" }));

    const refused = await postToAuth("sign-in/email", user, { "cf-connecting-ip": "203.0.113.7" });

    expect(refused.status).toBe(429);
    expect(refused.headers.getSetCookie()).toEqual([]);
    const elsewhere = await postToAuth("sign-in/email", user, {
      "cf-connecting-ip": "203.0.113.8",
    });
    expect(elsewhere.status).toBe(200);
  });

  it("counts by CF-Connecting-IP, whatever X-Forwarded-For says", async () => {
    const user = await addUser("org-a");
    await spendAttempts(user.email, (attempt) => ({
      "cf-connecting-ip": "203.0.113.9",
      "x-forwarded-for": `198.51.100.${attempt}`,
    }));

    const refused = await postToAuth("sign-in/email", user, {
      "cf-connecting-ip": "203.0.113.9",
      "x-forwarded-for": "198.51.100.200",
    });

    expect(refused.status).toBe(429);
  });
});

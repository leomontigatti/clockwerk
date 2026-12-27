import { betterAuth } from "better-auth/minimal";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { hashPassword } from "better-auth/crypto";
import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";

import * as schema from "#/server/auth-schema.ts";
import type { VerifySession, WorkerEnv } from "#/server/caller.ts";

// Staff sign-in with Better Auth: email and password, with users, accounts and
// sessions in the `AUTH_DB` D1 database (`auth-schema.ts`). It serves
// `/api/auth/*` (`src/routes/api/auth/$.ts`) when BETTER_AUTH_SECRET is set
// (`authMode`). There is no public sign-up. Each user carries their organization, which the session exposes and the
// request-to-caller step reads; nothing the browser sends can set it.

const day = 60 * 60 * 24;

/** Sign-in attempts one client address may make in a minute. */
export const signInRateLimit = { window: 60, max: 10 };

function createAuth(secret: string, database: D1Database, baseURL: string | undefined) {
  return betterAuth({
    secret,
    // Production's address; without it Better Auth takes each request's own (dev, tests).
    baseURL,
    database: drizzleAdapter(drizzle(database), { provider: "sqlite", schema }),
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
    },
    user: {
      additionalFields: {
        organizationId: { type: "string", required: true, input: false },
      },
    },
    // Counted in D1 per client address, which only Cloudflare's
    // `CF-Connecting-IP` names: `X-Forwarded-For` is whatever the client sent.
    rateLimit: {
      enabled: true,
      storage: "database",
      customRules: { "/sign-in/email": signInRateLimit },
    },
    advanced: {
      ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] },
      // The Worker has no NODE_ENV for Better Auth to tell production by.
      // Localhost is a secure context, so the dev server keeps its cookies.
      useSecureCookies: true,
    },
    session: {
      expiresIn: 7 * day,
      updateAge: day,
      // A signed copy of the session in a cookie spares a D1 read for a
      // minute: a session deleted at sign-out is refused once it passes.
      cookieCache: { enabled: true, maxAge: 60 },
    },
  });
}

type Auth = ReturnType<typeof createAuth>;

const built = new WeakMap<WorkerEnv, Auth>();

/** The Worker's Better Auth, built once per environment; it needs the secret. */
export function authFor(env: WorkerEnv): Auth {
  let auth = built.get(env);
  if (!auth) {
    if (!env.BETTER_AUTH_SECRET) {
      throw new Error("Better Auth needs BETTER_AUTH_SECRET");
    }
    auth = createAuth(env.BETTER_AUTH_SECRET, env.AUTH_DB, env.BETTER_AUTH_URL);
    built.set(env, auth);
  }
  return auth;
}

/**
 * The routes of Better Auth's the app uses: the browser's sign-in, and
 * sign-out. Every other one (changing a password, editing a user, revoking
 * sessions) stays closed until a screen needs it.
 */
const servedRoutes = new Set(["/api/auth/sign-in/email", "/api/auth/sign-out"]);

/** Serves `/api/auth/*`: a POST to a route of `servedRoutes`, and 404 to anything else. */
export function handleAuthRequest(request: Request, env: WorkerEnv): Promise<Response> {
  if (request.method !== "POST" || !servedRoutes.has(new URL(request.url).pathname)) {
    return Promise.resolve(new Response(null, { status: 404 }));
  }
  return authFor(env).handler(request);
}

/**
 * Verifies the Better Auth session of a request, from its cookies. A session
 * read past its cookie cache, or renewed, sets new cookies: `forwardCookies`
 * puts them on the response, or the browser keeps the old ones. Without it nothing is renewed.
 */
export function betterAuthSession(
  env: WorkerEnv,
  forwardCookies?: (cookies: string[]) => void,
): VerifySession {
  return async (request) => {
    const { headers, response } = await authFor(env).api.getSession({
      headers: request.headers,
      query: { disableRefresh: forwardCookies === undefined },
      returnHeaders: true,
    });
    forwardCookies?.(headers.getSetCookie());
    return response
      ? { userId: response.user.id, organizationClaim: response.user.organizationId }
      : null;
  };
}

interface CredentialUser {
  id: string;
  name: string;
  email: string;
  password: string;
  organizationId: string;
}

/**
 * Creates a user who signs in with `password`, in `organizationId`; refused
 * when the email already has a user, in any organization.
 */
export async function createCredentialUser(
  env: WorkerEnv,
  input: CredentialUser,
): Promise<{ ok: true } | { ok: false; reason: "emailTaken" }> {
  const { password, ...person } = input;
  const email = person.email.toLowerCase();
  const database = drizzle(env.AUTH_DB);
  const taken = await database
    .select({ id: schema.user.id })
    .from(schema.user)
    .where(eq(schema.user.email, email))
    .get();
  if (taken) {
    return { ok: false, reason: "emailTaken" };
  }
  const now = new Date();
  const stamps = { createdAt: now, updatedAt: now };
  const credential = {
    id: crypto.randomUUID(),
    userId: person.id,
    providerId: "credential",
    accountId: person.id,
    password: await hashPassword(password),
  };
  // One batch, which D1 runs whole or not at all: a user without a password could
  // never sign in, and their email would stay taken.
  await database.batch([
    database.insert(schema.user).values({ ...person, email, ...stamps }),
    database.insert(schema.account).values({ ...credential, ...stamps }),
  ]);
  return { ok: true };
}

/** The id of the organization's user with this email; undefined when it has none. */
export async function userIdByEmail(env: WorkerEnv, organizationId: string, email: string) {
  const found = await drizzle(env.AUTH_DB)
    .select({ id: schema.user.id })
    .from(schema.user)
    .where(
      and(
        eq(schema.user.organizationId, organizationId),
        eq(schema.user.email, email.toLowerCase()),
      ),
    )
    .get();
  return found?.id;
}

/** Replaces the password a user signs in with. */
export async function setPassword(env: WorkerEnv, userId: string, password: string) {
  await drizzle(env.AUTH_DB)
    .update(schema.account)
    .set({ password: await hashPassword(password), updatedAt: new Date() })
    .where(and(eq(schema.account.userId, userId), eq(schema.account.providerId, "credential")));
}

/** Whether any user belongs to the organization: what says that it exists. */
export async function hasUsers(env: WorkerEnv, organizationId: string): Promise<boolean> {
  const found = await drizzle(env.AUTH_DB)
    .select({ id: schema.user.id })
    .from(schema.user)
    .where(eq(schema.user.organizationId, organizationId))
    .get();
  return found !== undefined;
}

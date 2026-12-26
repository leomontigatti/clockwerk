import { timingSafeEqual } from "node:crypto";
import * as z from "zod";

import { createCredentialUser, hasUsers, userIdIn } from "#/server/auth.ts";
import { organizationObject } from "#/server/caller.ts";
import type { WorkerEnv } from "#/server/caller.ts";

// How a deployed app gets an organization and its first admin: there is no public sign-up.
// `pnpm setup:organization` posts here with the Worker's SETUP_SECRET, which is set only
// while a setup is pending (docs/operations/deploy.md). Without it nothing is served.

const setupSchema = z.object({
  /** Part of the address grimstroke pairs with, for good (`serveGrimstroke`). */
  organizationId: z
    .string()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .max(100),
  organizationName: z.string().trim().min(1).max(200),
  adminName: z.string().trim().min(1).max(200),
  adminEmail: z.email(),
  password: z.string().min(12).max(128),
});

async function isSameSecret(given: string, expected: string) {
  const digest = async (value: string) =>
    new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
  return timingSafeEqual(await digest(given), await digest(expected));
}

function refuse(status: number, reason: string) {
  return Response.json({ ok: false, reason }, { status });
}

/** Serves `POST /api/setup`: 201 once the organization exists and its admin can sign in. */
export async function handleSetupRequest(request: Request, env: WorkerEnv): Promise<Response> {
  if (!env.SETUP_SECRET) {
    return new Response(null, { status: 404 });
  }
  const given = request.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  if (!(await isSameSecret(given, env.SETUP_SECRET))) {
    return new Response(null, { status: 401 });
  }
  const parsed = setupSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return refuse(400, "invalidInput");
  }
  const { organizationId, organizationName, adminName, adminEmail, password } = parsed.data;

  // The account and the organization are in two stores. The account goes first, so an email
  // that is taken leaves nothing behind; a run cut short before the second is finished by
  // the next one, which finds the account, its password as first given.
  const isKnown = await hasUsers(env, organizationId);
  const userId = isKnown ? await userIdIn(env, organizationId, adminEmail) : crypto.randomUUID();
  if (!userId) {
    return refuse(409, "alreadySetUp");
  }
  if (!isKnown) {
    const created = await createCredentialUser(env, {
      id: userId,
      name: adminName,
      email: adminEmail,
      password,
      organizationId,
    });
    if (!created.ok) {
      return refuse(409, created.reason);
    }
  }
  const setUp = await organizationObject(env, organizationId).setUp({
    organizationId,
    name: organizationName,
    admin: { userId, name: adminName, email: adminEmail },
  });
  return setUp.ok ? Response.json({ ok: true }, { status: 201 }) : refuse(409, setUp.reason);
}

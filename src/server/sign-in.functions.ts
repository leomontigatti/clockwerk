import { createServerFn } from "@tanstack/react-start";
import { deleteCookie, getRequest, setCookie } from "@tanstack/react-start/server";
import * as z from "zod";

import { seedDevAccounts, seedDevOrganization } from "#/dev/seed.ts";
import { authFor } from "#/server/auth.ts";
import { devOrganizationId, devUserCookie, organizationObject } from "#/server/caller.ts";
import { currentAuthMode, forwardCookies, workerEnv } from "#/server/with-organization.ts";

// Signing in and out. With Better Auth's secret, the member signs in with email
// and password on `/ingresar`, which posts to Better Auth's own route
// (`src/lib/password-sign-in.ts`); without it, the dev sign-in picks a member of
// the dev organization, seeded on its first use (`src/dev/seed.ts`).

async function seededDevMembers() {
  const organization = organizationObject(workerEnv, devOrganizationId);
  const members = await organization.activeMembers();
  if (members.length > 0) {
    return members;
  }
  await seedDevOrganization(organization);
  return organization.activeMembers();
}

/**
 * The sign-in the page shows: the email and password form, or the dev one with
 * the members it offers. The dev server with Better Auth's secret seeds the dev
 * organization and its members' accounts, so they sign in with the dev password.
 */
export const getSignIn = createServerFn({ method: "GET" }).handler(async () => {
  const mode = currentAuthMode();
  if (mode === "dev") {
    return { mode, members: await seededDevMembers() };
  }
  if (import.meta.env.DEV) {
    await seededDevMembers();
    await seedDevAccounts(workerEnv);
  }
  return { mode };
});

/** Signs in as an active member of the dev organization; refused outside dev mode. */
export const signInAsDevMember = createServerFn({ method: "POST" })
  .validator(z.object({ userId: z.string().min(1) }))
  .handler(async ({ data }) => {
    if (currentAuthMode() !== "dev") {
      return { ok: false as const, reason: "notDevMode" as const };
    }
    const members = await seededDevMembers();
    if (!members.some((member) => member.userId === data.userId)) {
      return { ok: false as const, reason: "unknownMember" as const };
    }
    setCookie(devUserCookie, data.userId, { path: "/", httpOnly: true, sameSite: "lax" });
    return { ok: true as const };
  });

/** Ends the session: Better Auth's, on the server and in the browser, or the dev sign-in's. */
export const signOut = createServerFn({ method: "POST" }).handler(async () => {
  if (currentAuthMode() === "dev") {
    deleteCookie(devUserCookie, { path: "/" });
    return;
  }
  const { headers } = await authFor(workerEnv).api.signOut({
    headers: getRequest().headers,
    returnHeaders: true,
  });
  forwardCookies(headers.getSetCookie());
});

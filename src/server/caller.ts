import type { Caller } from "#/organization/members.ts";
import type { Organization } from "#/organization/organization.ts";

// The request-to-caller step: the one place a request becomes a caller and an
// organization's object. The organization comes from the verified session (Better
// Auth's user), or in dev from the fixed dev organization; nothing the browser
// sends (a header, a parameter, a body) can name another.

/**
 * The Worker's bindings, vars and secrets, for the request side and the
 * organization's object alike: `Cloudflare.Env`, the type of every `env`
 * (`src/worker-env.d.ts`). Written by hand: nothing checks it against
 * `cloudflare.config.ts` or the secrets a deploy sets.
 */
export interface WorkerEnv {
  ORGANIZATION: DurableObjectNamespace<Organization>;
  /** Better Auth's users, accounts and sessions (`src/server/auth.ts`). */
  AUTH_DB: D1Database;
  /** The conversations' photos, files and voice notes (`src/server/media-store.ts`). */
  MEDIA: R2Bucket;
  /** A secret: signs Better Auth's cookies; its presence picks the Better Auth sign-in (`authMode`). */
  BETTER_AUTH_SECRET?: string;
  /**
   * The deployed app's full address: Better Auth's base URL, the one origin its
   * check lets a browser sign in from. Unset in dev and tests, where Better Auth
   * takes the request's own (`src/server/auth.ts`).
   */
  BETTER_AUTH_URL?: string;
  /**
   * `"true"` serves the dev sign-in from a build, for the browser suite, which
   * drives the production build with no keys. Never set on a deployed Worker.
   */
  DEV_SIGN_IN?: string;
  /** What `pnpm setup:organization` proves itself with; unset, setup is not served (`organization-setup.ts`). */
  SETUP_SECRET?: string;
}

/**
 * `betterAuth` with Better Auth's secret (`src/server/auth.ts`); `dev`, the
 * sign-in that picks a seeded member, otherwise.
 */
export type AuthMode = "betterAuth" | "dev";

/**
 * Which sign-in the Worker uses. Without a secret it is the dev sign-in, on the
 * dev server or with `DEV_SIGN_IN`; anywhere else, a deployed Worker among
 * them, it throws, so production refuses to run in dev mode.
 */
export function authMode(env: Omit<WorkerEnv, "MEDIA">, devServer: boolean): AuthMode {
  if (env.BETTER_AUTH_SECRET) {
    return "betterAuth";
  }
  if (devServer || env.DEV_SIGN_IN === "true") {
    return "dev";
  }
  throw new Error("BETTER_AUTH_SECRET is required outside dev");
}

/** The organization every dev sign-in belongs to: the dev seed's (`src/dev/seed.ts`). */
export const devOrganizationId = "dev-organization";

/** The dev sign-in's cookie: the signed-in member's user id. */
export const devUserCookie = "clockwerk_dev_user";

/** A verified session's user and its organization, as the session carries it; null when signed out. */
export type VerifySession = (
  request: Request,
) => Promise<{ userId: string; organizationClaim: unknown } | null>;

function cookieOf(request: Request, name: string): string | undefined {
  for (const part of request.headers.get("cookie")?.split(";") ?? []) {
    const [key, ...value] = part.trim().split("=");
    if (key === name) {
      return decodeURIComponent(value.join("="));
    }
  }
  return undefined;
}

/** An organization's object, in South America when Cloudflare first creates it there. */
export function organizationObject(env: WorkerEnv, organizationId: string) {
  return env.ORGANIZATION.get(env.ORGANIZATION.idFromName(organizationId), {
    locationHint: "sam",
  });
}

type ResolvedCaller =
  | {
      ok: true;
      caller: Caller;
      organizationId: string;
      organization: DurableObjectStub<Organization>;
    }
  | { ok: false; reason: "unauthenticated" };

/**
 * The caller of `request` and their organization's object: in `betterAuth` mode
 * from the verified session, in `dev` mode from the dev sign-in's cookie. A
 * request with neither, or a session with no organization, is refused.
 */
export async function resolveCaller(
  request: Request,
  env: WorkerEnv,
  mode: AuthMode,
  verifySession: VerifySession,
): Promise<ResolvedCaller> {
  let userId: string | undefined;
  let organizationId: string | undefined;
  if (mode === "dev") {
    userId = cookieOf(request, devUserCookie) || undefined;
    organizationId = devOrganizationId;
  } else {
    const session = await verifySession(request);
    userId = session?.userId;
    const claim = session?.organizationClaim;
    organizationId = typeof claim === "string" && claim ? claim : undefined;
  }
  if (!userId || !organizationId) {
    return { ok: false, reason: "unauthenticated" };
  }
  return {
    ok: true,
    caller: { userId },
    organizationId,
    organization: organizationObject(env, organizationId),
  };
}

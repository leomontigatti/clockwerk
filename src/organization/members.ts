import { asc, eq, or, sql } from "drizzle-orm";

import type { Role } from "#/lib/access.ts";

import type { Database, Writer } from "#/organization/database.ts";
import { member, organization } from "#/organization/schema.ts";

/**
 * Who calls into the organization's object: the user id the Worker took from a
 * verified session (`src/server/caller.ts`). The object reads that member's role
 * and active flag from its own table on every call, so a change to either applies
 * to the very next one.
 */
export interface Caller {
  userId: string;
}

/** A member the object found active and allowed: what an operation acts as. */
export interface Acting {
  userId: string;
  role: Role;
}

/** What a call needs from its member: to be the admin, or any active member. */
export type Requirement = "any" | "admin";

export type Refusal = "unauthenticated" | "forbidden";

type Authorized = { ok: true; acting: Acting } | { ok: false; reason: Refusal };

/**
 * Authorizes `caller` against the member table: a user who is not a member, or
 * is deactivated, counts as signed out; one who lacks the role is forbidden.
 */
export function authorize(
  database: Database,
  caller: Caller,
  requirement: Requirement,
): Authorized {
  const row = database
    .select({ role: member.role, active: member.active })
    .from(member)
    .where(eq(member.userId, caller.userId))
    .get();
  if (!row?.active) {
    return { ok: false, reason: "unauthenticated" };
  }
  if (requirement === "admin" && row.role !== "admin") {
    return { ok: false, reason: "forbidden" };
  }
  return { ok: true, acting: { userId: caller.userId, role: row.role } };
}

export interface MemberInput {
  userId: string;
  name: string;
  email: string;
  role: Role;
}

/** Who is signed in, and for which organization: what the app shell shows. */
interface Viewer {
  userId: string;
  name: string;
  email: string;
  role: Role;
  organizationName: string;
}

export function viewerOf(database: Database, acting: Acting): Viewer {
  const row = database
    .select({ name: member.name, email: member.email, organizationName: organization.name })
    .from(member)
    .innerJoin(organization, sql`true`)
    .where(eq(member.userId, acting.userId))
    .get();
  if (!row) {
    throw new Error(`viewer ${acting.userId} has no member or organization row`);
  }
  return { ...acting, ...row };
}

type MemberRefusal = "invalidMember" | "memberExists";

/** Adds a member in `writer`'s transaction. Who may add one is the caller's concern. */
export function insertMember(
  writer: Writer,
  input: MemberInput,
): { ok: true } | { ok: false; reason: MemberRefusal } {
  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  if (!input.userId || !name || !email) {
    return { ok: false, reason: "invalidMember" };
  }
  const taken = writer
    .select({ userId: member.userId })
    .from(member)
    .where(or(eq(member.userId, input.userId), sql`lower(${member.email}) = ${email}`))
    .get();
  if (taken) {
    return { ok: false, reason: "memberExists" };
  }
  writer.insert(member).values({ userId: input.userId, name, email, role: input.role }).run();
  return { ok: true };
}

/** What creates an organization: its id and name, and its first admin. */
export interface OrganizationSetup {
  organizationId: string;
  name: string;
  admin: Omit<MemberInput, "role">;
}

/** Creates the organization's row and its first admin, once; a second call changes nothing. */
export function setUpOrganization(
  database: Database,
  input: OrganizationSetup,
): { ok: true } | { ok: false; reason: "alreadySetUp" | "invalidOrganization" | MemberRefusal } {
  const name = input.name.trim();
  if (!input.organizationId || !name) {
    return { ok: false, reason: "invalidOrganization" };
  }
  return database.transaction((tx) => {
    if (tx.select({ id: organization.id }).from(organization).get()) {
      return { ok: false, reason: "alreadySetUp" } as const;
    }
    // The member first: when it is refused, nothing has been written.
    const added = insertMember(tx, { ...input.admin, role: "admin" });
    if (added.ok) {
      tx.insert(organization).values({ id: input.organizationId, name }).run();
    }
    return added;
  });
}

/** The active members, by name: whom the dev sign-in offers. */
export function listActiveMembers(database: Database) {
  return database
    .select({ userId: member.userId, name: member.name, role: member.role })
    .from(member)
    .where(eq(member.active, true))
    .orderBy(asc(member.name))
    .all();
}

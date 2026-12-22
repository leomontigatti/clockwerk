import { sql } from "drizzle-orm";
import { sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

import { roleNames } from "#/lib/access.ts";

import { flag, timestamps } from "#/organization/schema-columns.ts";

// The organization object's SQLite schema (ADR-0001). Everything in it belongs to
// the one organization the object is, so no table carries an organization id.
// Instants are integers, Unix milliseconds UTC. After editing it, run
// `pnpm organization:generate`, which adds a migration; one on `main` is never edited.

/** The organization itself: one row, written by the setup. */
export const organization = sqliteTable("organization", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  createdAt: timestamps.createdAt,
});

/**
 * A member of the organization, keyed by the sign-in provider's user id. The
 * object authorizes every call from this row.
 */
export const member = sqliteTable(
  "member",
  {
    userId: text("user_id").primaryKey(),
    name: text("name").notNull(),
    email: text("email").notNull(),
    role: text("role", { enum: roleNames }).notNull(),
    active: flag("active").notNull().default(true),
    ...timestamps,
  },
  (table) => [uniqueIndex("member_email_unique").on(sql`lower(${table.email})`)],
);

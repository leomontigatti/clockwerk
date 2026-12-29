import { eq } from "drizzle-orm";

import type { Database } from "#/organization/database.ts";
import type { Acting } from "#/organization/members.ts";
import { banRiskAcceptance, member } from "#/organization/schema.ts";

// grimstroke is an unofficial client, so WhatsApp can ban the number it links (ADR-0002):
// nobody links one from here until an admin has accepted that.

/** Records who accepted the risk, and when. The first acceptance stands. */
export function acceptBanRisk(database: Database, acting: Acting) {
  database
    .insert(banRiskAcceptance)
    .values({ id: 1, acceptedBy: acting.userId, acceptedAt: Date.now() })
    .onConflictDoNothing()
    .run();
  return { ok: true as const };
}

/** Who accepted the risk and when; null while nobody has. */
export function banRisk(database: Database): { by: string; at: number } | null {
  return (
    database
      .select({ by: member.name, at: banRiskAcceptance.acceptedAt })
      .from(banRiskAcceptance)
      .innerJoin(member, eq(member.userId, banRiskAcceptance.acceptedBy))
      .get() ?? null
  );
}

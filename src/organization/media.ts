import { and, eq, isNull } from "drizzle-orm";
import * as z from "zod";

import { replyKind } from "#/lib/media-files.ts";

import type { Database } from "#/organization/database.ts";
import { media, message } from "#/organization/schema.ts";

// What the object knows of the conversations' files, which the Worker keeps in their
// bucket (src/server/media-store.ts): each file's type and size, and whether it is there.

/** The file `mediaId` as a message announced it, and whether it is here already. */
export function expectedMedia(database: Database, mediaId: string) {
  const file = database.select().from(media).where(eq(media.id, mediaId)).get();
  return file
    ? ({ ok: true, mime: file.mime, isStored: file.state === "stored" } as const)
    : ({ ok: false, reason: "notFound" } as const);
}

export function markStored(database: Database, mediaId: string) {
  database.update(media).set({ state: "stored", reason: null }).where(eq(media.id, mediaId)).run();
}

const mediaSchema = z.object({
  id: z.string().regex(/^[0-9a-f]{64}$/),
  mime: z.string().refine((mime) => replyKind(mime) !== null),
  size: z.number().int().positive(),
});

export type MediaInput = z.input<typeof mediaSchema>;

/** Records a file a member uploaded, stored by now. */
export function addMedia(database: Database, input: MediaInput) {
  const parsed = mediaSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, reason: "invalidInput" } as const;
  }
  database
    .insert(media)
    .values({ ...parsed.data, state: "stored" })
    // A contact may have sent the same bytes under a vaguer type.
    .onConflictDoUpdate({
      target: media.id,
      set: { ...parsed.data, state: "stored", reason: null },
    })
    .run();
  return { ok: true } as const;
}

/** The file of a message members can see, once it is here: not one that was deleted. */
export function messageMedia(database: Database, messageId: number) {
  const found = database
    .select({ mediaId: media.id, mime: media.mime, fileName: message.fileName })
    .from(message)
    .innerJoin(media, eq(media.id, message.mediaId))
    .where(and(eq(message.id, messageId), isNull(message.deletedAt), eq(media.state, "stored")))
    .get();
  return found ? ({ ok: true, ...found } as const) : ({ ok: false, reason: "notFound" } as const);
}

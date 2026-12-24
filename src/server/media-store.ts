import { env } from "cloudflare:workers";

import { errorClass, log } from "#/lib/log.ts";
import { largestUpload, readUpload } from "#/lib/media-files.ts";
import type { Caller } from "#/organization/members.ts";
import type { Organization } from "#/organization/organization.ts";
import { bearerToken } from "#/organization/grimstroke.ts";

// The conversations' files, in their bucket. The object says who may put or read each
// one, and the bytes go between the bucket and the request without passing through it.
// A file is named by its SHA-256, under its organization.

interface Store {
  organizationId: string;
  organization: DurableObjectStub<Organization>;
}

const keyOf = ({ organizationId }: Store, mediaId: string) => `${organizationId}/${mediaId}`;

const empty = (status: number) => new Response(null, { status });

/** The largest file grimstroke hands over, by its contract. */
const largestMedia = 64 * 1024 * 1024;

/** What R2 calls bytes that are not the file their checksum names. */
const badDigest = /\(10037\)|checksum/i;

/**
 * `PUT` and `GET <url>/media/<media_id>` of grimstroke's contract. A final refusal is a 413
 * or a 422; after any other answer but a 2xx it tries again.
 */
export async function exchangeMedia(request: Request, store: Store, mediaId: string) {
  const file = await store.organization.expectedMedia(bearerToken(request), mediaId);
  if (!file.ok && file.reason === "unauthenticated") {
    return empty(401);
  }
  switch (request.method) {
    case "PUT":
      // A file no message announced is none of ours, and never will be.
      return file.ok ? await takeMedia(request, store, mediaId, file) : empty(422);
    case "GET": {
      const object = file.ok ? await env.MEDIA.get(keyOf(store, mediaId)) : null;
      return file.ok && object
        ? new Response(object.body, {
            headers: { "content-type": file.mime, "content-length": `${object.size}` },
          })
        : empty(404);
    }
    default:
      return empty(405);
  }
}

async function takeMedia(
  request: Request,
  store: Store,
  mediaId: string,
  { isStored }: { isStored: boolean },
) {
  if (isStored) {
    return empty(204);
  }
  if (Number(request.headers.get("content-length")) > largestMedia) {
    return empty(413);
  }
  try {
    // R2 stores nothing when the bytes are not the ones the id names.
    await env.MEDIA.put(keyOf(store, mediaId), request.body, { sha256: mediaId });
  } catch (error) {
    const isWrongFile = error instanceof Error && badDigest.test(error.message);
    log.warn("media", "a file was not stored", { isWrongFile, error: errorClass(error) });
    return empty(isWrongFile ? 422 : 503);
  }
  await store.organization.mediaStored(mediaId);
  return empty(204);
}

/** Stores a file a member is about to send; its id and, for a voice note, its length. */
export async function storeUpload(store: Store, caller: Caller, file: Blob) {
  if (file.size > largestUpload) {
    return { ok: false, reason: "tooLarge" } as const;
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  const read = readUpload(bytes);
  if (!read) {
    return { ok: false, reason: "unsupportedFile" } as const;
  }
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const mediaId = Buffer.from(digest).toString("hex");
  // Whoever is no longer a member stores nothing.
  const allowed = await store.organization.viewer(caller);
  if (!allowed.ok) {
    return { ok: false, reason: allowed.reason } as const;
  }
  await env.MEDIA.put(keyOf(store, mediaId), bytes);
  const added = await store.organization.addMedia(caller, {
    id: mediaId,
    mime: read.mime,
    size: bytes.length,
  });
  return added.ok
    ? ({ ok: true, mediaId, seconds: read.seconds } as const)
    : ({ ok: false, reason: added.reason } as const);
}

/** The types a browser shows in place; anything else, which could run as a page, downloads. */
const shownInPlace =
  /^(image\/(jpeg|png|webp)|audio\/(ogg|mpeg|mp4|aac|amr|wav)|application\/pdf)$/;

/** A message's file for the member's browser, all of it or the range a player asks for. */
export async function serveMessageMedia(
  request: Request,
  store: Store,
  caller: Caller,
  messageId: number,
) {
  const file = await store.organization.messageMedia(caller, messageId);
  if (!file.ok) {
    return empty(file.reason === "unauthenticated" ? 401 : 404);
  }
  const object = await readRange(keyOf(store, file.mediaId), request.headers);
  if (!object) {
    return empty(404);
  }
  const [type = ""] = file.mime.split(";");
  const mime = type.trim().toLowerCase();
  const isShown = shownInPlace.test(mime);
  const name = file.fileName ? `; filename*=UTF-8''${encodeURIComponent(file.fileName)}` : "";
  const headers = new Headers({
    "accept-ranges": "bytes",
    "cache-control": "private, no-store",
    "content-disposition": `${isShown ? "inline" : "attachment"}${name}`,
    "content-type": isShown ? file.mime : "application/octet-stream",
    "x-content-type-options": "nosniff",
  });
  if (mime !== "application/pdf") {
    // The browser's own PDF viewer does not work in a sandbox.
    headers.set("content-security-policy", "default-src 'none'; sandbox");
  }
  const { start, length } = object.part ?? { start: 0, length: object.size };
  headers.set("content-length", `${length}`);
  if (object.part) {
    headers.set("content-range", `bytes ${start}-${start + length - 1}/${object.size}`);
  }
  return new Response(object.body, { status: object.part ? 206 : 200, headers });
}

/** A file, or the part a `Range` of the form `bytes=0-` or `bytes=0-99` names. */
async function readRange(key: string, headers: Headers) {
  const asked = /^bytes=(\d+)-(\d*)$/.exec(headers.get("range") ?? "");
  const size = asked && (await env.MEDIA.head(key))?.size;
  const start = Number(asked?.[1]);
  if (!asked || !size || start >= size) {
    const whole = await env.MEDIA.get(key);
    return whole && { body: whole.body, size: whole.size, part: null };
  }
  const end = asked[2] ? Math.min(Number(asked[2]), size - 1) : size - 1;
  const part = { start, length: Math.max(1, end - start + 1) };
  const object = await env.MEDIA.get(key, { range: { offset: start, length: part.length } });
  return object && { body: object.body, size, part };
}

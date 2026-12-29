import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import process from "node:process";
import * as z from "zod";

// The live copy: a second installation, in another Cloudflare account, with real data. This
// repository is public and that address names the business, so the address, the account and the
// ids stay in a file on the operator's computer, outside every checkout
// (docs/operations/deploy.md § The live copy).

const liveCopySchema = z
  .strictObject({
    /** The `cf` login that reaches the account. */
    profile: z.string().min(1),
    accountId: z.string().regex(/^[0-9a-f]{32}$/),
    zone: z.string().min(1),
    /** The app's address: a host inside the zone. */
    domain: z.string().min(1),
    /** Absent until the database is created. */
    authDatabaseId: z.uuid().optional(),
  })
  .refine(({ domain, zone }) => domain.endsWith(`.${zone}`), {
    path: ["domain"],
    message: "is not inside the zone",
  });

type LiveCopy = z.infer<typeof liveCopySchema>;

/** The live copy's file: `CLOCKWERK_LIVE_FILE`, or its place in the operator's home. */
function liveCopyFile() {
  return process.env.CLOCKWERK_LIVE_FILE || path.join(homedir(), ".config/clockwerk/live.json");
}

/** What the file says. An error names the field that is wrong, never a value. */
export function readLiveCopy(): LiveCopy {
  const file = liveCopyFile();
  let content: unknown;
  try {
    content = JSON.parse(readFileSync(file, "utf8"));
  } catch {
    throw new Error(`${file} is missing or is not JSON: docs/operations/deploy.md § The live copy`);
  }
  const parsed = liveCopySchema.safeParse(content);
  if (!parsed.success) {
    const fields = parsed.error.issues.map((issue) => issue.path.join(".") || issue.message);
    throw new Error(`${file} has a wrong or missing field: ${fields.join(", ")}`);
  }
  return parsed.data;
}

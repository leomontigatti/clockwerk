import { execFileSync, spawnSync } from "node:child_process";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";

import { z } from "zod";

// Migrations on main are frozen.
//
// A migration on `main` has run in deployed databases, the organization objects' and Better Auth's D1. An
// object records the `when` of the newest one applied and run only the entries later than it
// (docs/agents/coding-standards.md#clockwerk-rules). So an edit to one, or a journal
// that does anything but append, leaves deployed objects on a schema the code no
// longer describes. This check compares what is staged with the commit where the branch
// left `origin/main`: every `.sql` there is unchanged here, the journal's entries there
// are the first of its entries here, and each entry after them names the next migration,
// later than the one before, as drizzle reads them.

/** A set of migrations: where drizzle writes it, and the command that adds one. */
export type Source = { directory: string; generate: string };

const sources: Source[] = [
  { directory: "src/organization/migrations", generate: "pnpm organization:generate" },
  { directory: "src/server/auth-migrations", generate: "pnpm auth:generate" },
];
const journalPath = "meta/_journal.json";
const fixFor = (source: Source) => `a schema change adds a new migration (\`${source.generate}\`)`;

/** The migrations' SQL by file name, and the journal's text. */
export type Migrations = { sql: Record<string, string>; journal: string | undefined };

const journalSchema = z.looseObject({ entries: z.unknown() });
// An entry drizzle runs: the SQL it reads by `idx`, run when `when` is newer than
// the last one an object applied.
const entrySchema = z.looseObject({ idx: z.number(), when: z.number() });

function parsed(journal: string | undefined) {
  if (journal === undefined) return undefined;
  try {
    return journalSchema.parse(JSON.parse(journal));
  } catch {
    return undefined;
  }
}

// Whether the entries after `from` each name the next migration, later than the one before.
function appendsInOrder(entries: unknown[], from: number): boolean {
  const read = z.array(entrySchema).safeParse(entries);
  if (!read.success) return false;
  return read.data.every(
    (entry, index) =>
      index < from ||
      (entry.idx === index && entry.when > (read.data[index - 1]?.when ?? -Infinity)),
  );
}

function journalProblem(source: Source, base: Migrations, current: Migrations): string | undefined {
  const where = `${source.directory}/${journalPath}`;
  const before = parsed(base.journal);
  if (!before) return undefined;
  const after = parsed(current.journal);
  if (!after) return `${where}: missing or not JSON. Restore it from origin/main.`;
  const { entries: entriesBefore, ...restBefore } = before;
  const { entries: entriesAfter, ...restAfter } = after;
  const appended =
    Array.isArray(entriesBefore) &&
    Array.isArray(entriesAfter) &&
    isDeepStrictEqual(entriesAfter.slice(0, entriesBefore.length), entriesBefore) &&
    isDeepStrictEqual(restAfter, restBefore);
  if (!appended) {
    return `${where}: changed beyond appending entries to origin/main's. Restore its entries and fields from origin/main; ${fixFor(source)}.`;
  }
  if (!appendsInOrder(entriesAfter, entriesBefore.length)) {
    return `${where}: an appended entry does not name the next migration, later than the last: deployed objects would rerun a frozen one or skip it. Regenerate it with \`${source.generate}\`.`;
  }
  return undefined;
}

export function migrationProblems(source: Source, base: Migrations, current: Migrations): string[] {
  const fix = fixFor(source);
  const sqlProblems = Object.keys(base.sql)
    .sort((left, right) => left.localeCompare(right))
    .flatMap((file) => {
      const where = `${source.directory}/${file}`;
      const now = current.sql[file];
      if (now === undefined) return `${where}: on origin/main, deleted here. Restore it; ${fix}.`;
      if (now !== base.sql[file]) {
        return `${where}: on origin/main, edited here. Deployed objects already ran it: restore it from origin/main; ${fix}.`;
      }
      return [];
    });
  const journal = journalProblem(source, base, current);
  return journal ? [...sqlProblems, journal] : sqlProblems;
}

const git = (args: string[]) => execFileSync("git", args, { encoding: "utf8" });

function migrationsAt(commit: string, { directory }: Source): Migrations {
  const files = git(["ls-tree", "-r", "--name-only", commit, "--", directory])
    .split("\n")
    .filter((file) => file.endsWith(".sql"));
  const journal = `${directory}/${journalPath}`;
  const hasJournal = spawnSync("git", ["cat-file", "-e", `${commit}:${journal}`]).status === 0;
  return {
    sql: Object.fromEntries(
      files.map((file) => [path.basename(file), git(["show", `${commit}:${file}`])]),
    ),
    journal: hasJournal ? git(["show", `${commit}:${journal}`]) : undefined,
  };
}

// The staged version, which is what a commit takes; in CI it is the checkout.
function stagedMigrations({ directory }: Source, base: Migrations): Migrations {
  const read = (file: string) => {
    const at = `:${directory}/${file}`;
    return spawnSync("git", ["cat-file", "-e", at]).status === 0 ? git(["show", at]) : undefined;
  };
  return {
    sql: Object.fromEntries(
      Object.keys(base.sql).flatMap((file) => {
        const text = read(file);
        return text === undefined ? [] : [[file, text]];
      }),
    ),
    journal: read(journalPath),
  };
}

function main(): void {
  if (spawnSync("git", ["rev-parse", "--verify", "--quiet", "origin/main^{commit}"]).status !== 0) {
    console.error(
      "check:migrations: origin/main is missing, so no migration can be checked against it. Run `git fetch origin main` and check again.",
    );
    process.exitCode = 1;
    return;
  }
  // Main as this branch left it: a migration merged there since is not one deleted here.
  const left = git(["merge-base", "origin/main", "HEAD"]).trim();
  const problems = sources.flatMap((source) => {
    const base = migrationsAt(left, source);
    return migrationProblems(source, base, stagedMigrations(source, base));
  });
  if (problems.length === 0) return;
  console.error(
    ["Migrations on origin/main changed:", ...problems.map((p) => `- ${p}`)].join("\n"),
  );
  process.exitCode = 1;
}

if (fileURLToPath(import.meta.url) === path.resolve(process.argv[1] ?? "")) main();

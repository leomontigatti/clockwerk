import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import process from "node:process";

// This project's link to leomontigatti/stack, which holds the versions, scripts and CI its
// sibling projects share. The commit in use is the one the workflows pin
// (`uses: leomontigatti/stack/.github/workflows/…@<commit>`), so there is one pin to move.
//
//   node scripts/stack.mjs               bring this project to the pinned commit
//   node scripts/stack.mjs --check       fail when it differs from the pinned commit
//   node scripts/stack.mjs --to v1.2.0   move the pin to a release, then sync
//
// STACK_DIR reads a local checkout instead, to try a change before it is released. Node's
// builtins only, so CI runs it with no install.

const repository = "https://github.com/leomontigatti/stack";
const workflows = path.join(".github", "workflows");
const pin = /(leomontigatti\/stack\/[\w./-]+)@([0-9a-f]{40})( # \S+)?/g;

const workflowFiles = () =>
  readdirSync(workflows)
    .filter((file) => /\.ya?ml$/.test(file))
    .map((file) => path.join(workflows, file));

function pinnedCommit() {
  const commits = new Set(
    workflowFiles().flatMap((file) =>
      [...readFileSync(file, "utf8").matchAll(pin)].map((match) => match[2]),
    ),
  );
  const [commit] = commits;
  if (commits.size !== 1 || commit === undefined) {
    throw new Error(
      `The workflows pin ${commits.size} commits of stack, not one: run \`pnpm stack:sync --to <release>\`.`,
    );
  }
  return commit;
}

/** @param {string} release */
function releaseCommit(release) {
  const refs = execFileSync(
    "git",
    ["ls-remote", repository, `refs/tags/${release}`, `refs/tags/${release}^{}`],
    { encoding: "utf8" },
  );
  // An annotated tag lists its own object first, then the commit it names.
  const commit = refs.trim().split("\n").at(-1)?.split("\t")[0];
  if (!commit) throw new Error(`stack has no release ${release}.`);
  return commit;
}

/** @param {string} release */
function movePin(release) {
  const commit = releaseCommit(release);
  for (const file of workflowFiles()) {
    const content = readFileSync(file, "utf8");
    const moved = content.replace(pin, (_, target) => `${target}@${commit} # ${release}`);
    if (moved !== content) writeFileSync(file, moved);
  }
}

/** @param {string} directory */
function fetchPinned(directory) {
  const git = (/** @type {string[]} */ ...args) =>
    execFileSync("git", ["-C", directory, ...args], { stdio: ["ignore", "ignore", "inherit"] });
  git("init", "-q");
  git("fetch", "-q", "--depth", "1", repository, pinnedCommit());
  git("checkout", "-q", "FETCH_HEAD");
}

const args = process.argv.slice(2);
const to = args.indexOf("--to");
if (to !== -1) {
  const [, release] = args.splice(to, 2);
  if (!release) throw new Error("--to needs a release, such as v1.2.0.");
  movePin(release);
}
const local = process.env.STACK_DIR;
const directory = local || mkdtempSync(path.join(tmpdir(), "stack-"));
try {
  if (!local) fetchPinned(directory);
  const sync = path.join(directory, "sync.mjs");
  process.exitCode =
    spawnSync(process.execPath, [sync, ".", ...args], { stdio: "inherit" }).status ?? 1;
} finally {
  if (!local) rmSync(directory, { recursive: true, force: true });
}

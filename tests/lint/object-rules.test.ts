import { spawnSync } from "node:child_process";
import { rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import * as z from "zod";

// The rules that keep an organization's data behind its object, tested through
// `vp lint` itself, so each rule and the files it applies to are both exercised.
// The probes break the rules, so they cannot be committed: they are written in the
// folders the rules name for one run, and removed after.

const root = fileURLToPath(new URL("../..", import.meta.url));

const objectProbe = "src/organization/organization-lint-probe.ts";
const routeProbe = "src/lib/route-lint-probe.ts";

const probes = {
  [objectProbe]: `
import { DurableObject } from "cloudflare:workers";
import type { Caller } from "#/organization/members.ts";
import type { Database } from "#/organization/database.ts";

export class Probe extends DurableObject {
  declare private database: Database;
  protected as<T>(_caller: Caller, _requirement: "any", work: () => T) {
    return work();
  }
  open(caller: Caller) {
    return this.as(caller, "any", () => 1);
  }
  leaky() {
    return 1;
  }
  slow(caller: Caller) {
    return this.as(caller, "any", () => this.database.transaction(async () => 1));
  }
}
`,
  [routeProbe]: `
import { member } from "#/organization/schema.ts";
export const probe = member;
`,
};

const report = z.object({
  diagnostics: z.array(
    z.object({
      code: z.string(),
      filename: z.string(),
      labels: z.array(z.object({ span: z.object({ line: z.number() }) })),
    }),
  ),
  number_of_files: z.number(),
});

let found: { code: string; source: string }[] = [];

const remove = () => {
  for (const file of Object.keys(probes)) rmSync(path.join(root, file), { force: true });
};

beforeAll(() => {
  try {
    for (const [file, source] of Object.entries(probes)) {
      writeFileSync(path.join(root, file), source);
    }
    const run = spawnSync(
      "node_modules/.bin/vp",
      ["lint", "--format", "json", ...Object.keys(probes)],
      { cwd: root, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] },
    );
    const { diagnostics, number_of_files: linted } = report.parse(
      JSON.parse(run.stdout.slice(run.stdout.indexOf("{"))),
    );
    // Zero files linted would read as zero findings.
    expect(linted).toBe(2);
    const sources = new Map(Object.entries(probes));
    found = diagnostics.map(({ code, filename, labels }) => ({
      code,
      source: sources.get(filename)?.split("\n")[(labels[0]?.span.line ?? 0) - 1]?.trim() ?? "",
    }));
  } finally {
    remove();
  }
}, 30_000);

afterAll(remove);

const linesOf = (code: string) => found.filter((d) => d.code === code).map((d) => d.source);

describe("the organization object's lint rules", () => {
  it("reject a public method that does not authorize its caller, and no other", () => {
    expect(linesOf("object(authorized-methods)")).toEqual(["leaky() {"]);
  });

  it("reject an async transaction", () => {
    expect(linesOf("object(no-await-in-transaction)")).toEqual([
      'return this.as(caller, "any", () => this.database.transaction(async () => 1));',
    ]);
  });

  it("reject the object's schema outside the object", () => {
    expect(linesOf("eslint(no-restricted-imports)")).toEqual([
      'import { member } from "#/organization/schema.ts";',
    ]);
  });
});

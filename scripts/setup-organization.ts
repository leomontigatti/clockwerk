import process from "node:process";
import { parseArgs } from "node:util";
import * as z from "zod";

// `pnpm setup:organization`: creates an organization and its first admin on a deployed app
// (`src/server/organization-setup.ts`, docs/operations/deploy.md). The two secrets come from the
// environment, never from an argument, which the shell's history and `ps` would show, and
// nothing prints them.

const usage = `usage: SETUP_SECRET=… ADMIN_PASSWORD=… pnpm setup:organization --url <app address> \\
  --id <organization id> --organization <its name> --name <admin's name> --email <admin's email>`;

const { values } = parseArgs({
  options: {
    url: { type: "string" },
    id: { type: "string" },
    organization: { type: "string" },
    name: { type: "string" },
    email: { type: "string" },
  },
});

const answerSchema = z.object({ reason: z.string() });

/** What the app says when it refuses, for the person running this. */
const refusals = new Map([
  [
    "invalidInput",
    "an id is lowercase letters, digits and single dashes, the email is a real one, and the password has 12 to 128 characters and no line break",
  ],
  ["alreadySetUp", "that organization already exists; nothing changed"],
  ["emailTaken", "that email already signs in to another organization; nothing changed"],
]);

/** The answers that carry no reason. */
const statuses = new Map([
  [
    404,
    "the Worker has no SETUP_SECRET, or not yet: after setting it, wait a moment and try again",
  ],
  [401, "the Worker has another SETUP_SECRET"],
]);

async function main() {
  const { url, id, organization, name, email } = values;
  const { SETUP_SECRET: secret, ADMIN_PASSWORD: password } = process.env;
  if (!url || !id || !organization || !name || !email || !secret || !password) {
    throw new Error(usage);
  }
  const address = new URL("/api/setup", url);
  if (address.protocol !== "https:" && address.hostname !== "localhost") {
    throw new Error("the address must be https: the request carries the password");
  }
  const response = await fetch(address, {
    method: "POST",
    redirect: "error",
    headers: { authorization: `Bearer ${secret}`, "content-type": "application/json" },
    body: JSON.stringify({
      organizationId: id,
      organizationName: organization,
      adminName: name,
      adminEmail: email,
      password,
    }),
  });
  if (response.status === 201) {
    console.log(`created "${id}": its admin can sign in at ${new URL("/ingresar", url).href}`);
    return;
  }
  const answer = answerSchema.safeParse(await response.json().catch(() => null));
  const reason = answer.success
    ? (refusals.get(answer.data.reason) ?? answer.data.reason)
    : (statuses.get(response.status) ?? "it may have stopped half-way: run it again");
  throw new Error(`refused (${response.status}): ${reason}`);
}

try {
  await main();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}

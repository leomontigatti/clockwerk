# Deploying

One Cloudflare Worker, `clockwerk` (`cloudflare.config.ts`), at <https://clockwerk.underthing.dev> and
at no other address. That address is for testing, with made-up data: moving the app to another one
means pairing grimstroke again and linking the number again, so the business's own number waits for
the permanent address.

A person decides each deploy: merging to `main` deploys nothing. **An agent creates, changes or
deploys nothing on Cloudflare without the owner's go-ahead for that change.** Commands use the
repository's own `cf` (`pnpm exec cf`, signed in with `cf auth login`).

## What runs there

| Resource                                   | Holds                                                             |
| ------------------------------------------ | ----------------------------------------------------------------- |
| Worker `clockwerk`                         | The app, and the `Organization` Durable Objects with all the data |
| D1 `clockwerk-auth` (`AUTH_DB`)            | Who signs in: users, password hashes, sessions, sign-in counters  |
| R2 `clockwerk-media` (`MEDIA`), not public | Photos, files and voice notes                                     |
| Custom domain `clockwerk.underthing.dev`   | Its DNS record and certificate, made by the deploy                |

## Secrets

`BETTER_AUTH_SECRET` and `BETTER_AUTH_URL` are declared in `cloudflare.config.ts`, so a deploy fails
without them.

- **`BETTER_AUTH_SECRET`** signs the session cookies. Replacing it signs everyone out.
- **`BETTER_AUTH_URL`** is `https://clockwerk.underthing.dev`, scheme included: the one origin a
  browser may sign in from.
- **`SETUP_SECRET`** exists only while an organization is being created (below).

Set one with its value on standard input, never as an argument, which the shell's history keeps:

```sh
pnpm exec cf workers secrets update <NAME> --worker clockwerk --type secret_text < <file>
```

Each change deploys a new version. `cf workers secrets list --worker clockwerk` shows the names.

## The first deploy

1. Create the two stores, and put the id the first command prints in `authDatabaseId`
   (`cloudflare.config.ts`) and in `.gitleaks.toml`, which takes it for a key, through a PR. Local databases are named by that id, so afterwards each
   checkout runs `pnpm auth:migrate` again.

   ```sh
   pnpm exec cf d1 create --name clockwerk-auth
   pnpm exec cf r2 buckets create --name clockwerk-media
   ```

2. From a clean checkout of `main`, after `pnpm install`, apply the sign-in database's migrations:

   ```sh
   pnpm exec cf d1 migrations apply <authDatabaseId> --dir src/server/auth-migrations
   ```

3. Deploy with the two secrets in a file, since none can be set on a Worker that does not exist yet.
   A value in the shell would override the file's, so neither may be set there. § A later deploy says
   why it takes the lock, a build of its own and the mode:

   ```sh
   secrets=$(mktemp)   # readable by its owner alone
   printf '{"BETTER_AUTH_SECRET":"%s","BETTER_AUTH_URL":"https://clockwerk.underthing.dev"}' \
     "$(openssl rand -base64 32)" > "$secrets"
   env -u BETTER_AUTH_SECRET -u BETTER_AUTH_URL sh scripts/test-lock.sh sh -c 'pnpm build &&
     pnpm exec cf deploy --prebuilt --mode production --secrets-file "$1"' sh "$secrets"
   rm "$secrets"
   ```

4. Create the organization (next section), then check the deploy (§ Checking it).

## Creating an organization

There is no sign-up. An organization and its first admin come from `POST /api/setup`
(`src/server/organization-setup.ts`), which answers 404 unless the Worker has a `SETUP_SECRET`. The
dev members' accounts and password (`src/dev/`) never exist on a deployed Worker: only the dev server
creates them. The dev sign-in runs there and in the browser suite's build, with `DEV_SIGN_IN`, which
is **never set on a deployed Worker**: it would let anyone sign in as any dev member.

The admin's password goes in a file of its own, 12 to 128 characters. An agent asks the owner for it
through a private card, never in chat. No screen changes a password yet, so it is the one the admin
keeps using.

```sh
setup=$(mktemp) && openssl rand -hex 32 | tr -d '\n' > "$setup"
pnpm exec cf workers secrets update SETUP_SECRET --worker clockwerk --type secret_text < "$setup"
SETUP_SECRET="$(cat "$setup")" ADMIN_PASSWORD="$(cat <password file>)" pnpm setup:organization \
  --url https://clockwerk.underthing.dev --id <id> --organization "<name>" \
  --name "<admin's name>" --email <admin's email>
```

A new secret takes a moment to reach the Worker. On a 404 or a 401, wait and repeat only the last
command, in the same shell: the whole block again would make another secret.

Then close it, **even when the run failed**. `--force` skips a question that defaults to no:

```sh
pnpm exec cf workers secrets delete SETUP_SECRET --worker clockwerk --force
rm "$setup"
curl -s -o /dev/null -w '%{http_code}\n' -X POST https://clockwerk.underthing.dev/api/setup   # 404
```

Repeat that last line until it prints 404: anything else means setup is still open.

- **The id is for good**: it is in the address grimstroke pairs with. Lowercase letters, digits and
  dashes, and nothing that names the business.
- A run for an organization that exists changes nothing and says so. One that stopped half-way is
  finished by running it again with the same email; the last password given is the one that works.

## A later deploy

From a clean checkout of `main`, after `pnpm install`:

1. `pnpm exec cf workers deployments list --worker clockwerk`: note the version being served, the
   first one's, to go back to.
2. `pnpm exec cf d1 migrations apply <authDatabaseId> --dir src/server/auth-migrations`, which does
   nothing when none is new. The organization's object applies its own when it starts.
3. Build, check, then deploy that build:

   ```sh
   sh scripts/test-lock.sh sh -c 'pnpm build &&
     pnpm exec cf deploy --prebuilt --mode production --dry-run &&
     pnpm exec cf deploy --prebuilt --mode production'
   ```

   A browser run in the same checkout replaces the build. The lock keeps one out until the upload
   ends, and with the mode `cf` refuses a build made for another: never leave either out. The build
   is a step of its own because `cf deploy --mode` cannot run `vp build` itself, and `&&` keeps a
   failed one from uploading an older build.

4. Check it.

`pnpm exec cf durable-objects namespaces list` must show the same id for `clockwerk`'s `Organization`
before and after. Another id means the objects were left behind: stop, and tell the owner.

## Checking it

```sh
app=https://clockwerk.underthing.dev
status() { curl -s -o /dev/null -w '%{http_code}\n' "$@"; }
status $app/ingresar                                                  # 200
status -X POST $app/api/setup                                         # 404: SETUP_SECRET is gone
status -X POST $app/grimstroke/<id>/pair -d '{"contract":1,"code":"WRONG234"}'   # 403
status $app/grimstroke/<id>/media/$(printf %064d 0)                   # 401
status --http1.1 -H 'Connection: Upgrade' -H 'Upgrade: websocket' -H 'Sec-WebSocket-Version: 13' \
  -H "Sec-WebSocket-Key: $(openssl rand -base64 16)" $app/grimstroke/<id>/connect  # 401
```

Then sign in at `/ingresar`, create a code on `/whatsapp`, and pair with it. While the app holds only
test data, `pnpm grimstroke:fake $app/grimstroke/<id> <code>` does it with no WhatsApp: its made-up
chats arrive with their photo and voice note, which proves the connection and the files both.

## Limits on sign-in attempts

- **The app's own**: 10 a minute per client address, counted in `AUTH_DB` (`signInRateLimit` in
  `src/server/auth.ts`). An office behind one router shares them.
- **Cloudflare's**, against floods: the `underthing.dev` zone's rate-limiting rule `Sign-in flood`
  blocks an address for 10 seconds after 20 requests in 10 seconds to `/api/auth/sign-in/email`, on
  every host of the zone. The zone's Free plan
  [has one such rule](https://developers.cloudflare.com/waf/rate-limiting-rules/#availability), so
  clockwerk adds none: **keep that rule, and its path**.

A pairing code has its own limit: 10 wrong guesses and it is dead (`src/organization/grimstroke.ts`).

## What the zone does to grimstroke

grimstroke is not a browser: a challenge page would stop it for good, and its WebSocket request has
no `User-Agent`. On 2026-12-26 its real build got through the zone's Browser Integrity Check to
another Worker there, on `/pair` and `/connect`. Bot Fight Mode is off and the zone has no custom
rule. Turning on Bot Fight Mode or "Under Attack", or adding a rule that challenges, would cut it
off: check `/pair` and `/connect` with the real program after any such change. Files are at most
64 MiB, under the plan's 100 MB per request.

## Logs

```sh
pnpm exec cf observability tail --worker clockwerk
```

The dashboard's Workers Logs keeps the past days. The app logs ids, counts and codes, never customer
data or a password ([coding standards](../agents/coding-standards.md#errors-and-logs)).

## Rolling back

```sh
pnpm exec cf workers deployments list --worker clockwerk   # what was served, newest first
pnpm exec cf workers deployments create --worker clockwerk --strategy percentage \
  --versions '[{"version_id":"<earlier version>","percentage":100}]'
```

- It brings back code, not data. A migration that already ran stays, so go back only past ones that
  added things.
- Each version keeps the secrets it was deployed with. Cloudflare refuses one from before a secret
  changed unless given `--bypass-deployment-checks`. Do not pass that for a version that had
  `SETUP_SECRET`: it opens `/api/setup` again.
- `AUTH_DB` goes back to any minute of the last 30 days with `cf d1 time-travel restore`,
  but never to before its organization was created: nobody could sign in, and setup refuses an
  organization that has members.

## Removing it

This deletes every conversation, for good, and needs the owner's go-ahead for each command:

```sh
pnpm exec cf workers delete clockwerk            # the Worker, its Durable Objects and their data
pnpm exec cf r2 buckets delete clockwerk-media   # only once it is empty
pnpm exec cf d1 delete <authDatabaseId>
pnpm exec cf dns records list --zone underthing.dev          # `clockwerk` should be gone
pnpm exec cf ssl certificate-packs list --zone underthing.dev
```

Cloudflare
[leaves the certificate behind](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/#certificates):
delete the pack that names `clockwerk.underthing.dev`, and no other, with
`cf ssl certificate-packs delete <id> --zone underthing.dev`.

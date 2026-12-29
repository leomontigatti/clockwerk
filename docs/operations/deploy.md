# Deploying

Two separate installations from this one repository (`cloudflare.config.ts`), sharing no data:

- **The test copy**: the Worker `clockwerk`, at <https://clockwerk.underthing.dev> and at no other
  address, with made-up data. Every section but one is about it.
- **The live copy**: for the business's own data, in another Cloudflare account, at an address this
  public repository never names. [Its section](#the-live-copy) says how its commands differ. An
  address is for good: moving means pairing grimstroke and linking the number again.

A person decides each deploy: merging to `main` deploys nothing. **An agent creates, changes or
deploys nothing on Cloudflare without the owner's go-ahead for that change.** Commands use the
repository's own `cf` (`pnpm exec cf`, signed in with `cf auth login`).

## What the test copy is made of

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
- `AUTH_DB` goes back to any minute of the last 30 days (7 on the Workers Free plan) with `cf d1 time-travel restore`,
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

## The live copy

### Its file, and `pnpm live`

What names the business is in `~/.config/clockwerk/live.json` on the operator's computer, outside every
checkout, readable by its owner alone (`chmod 600`). It holds no secret: every value can be read again
from the Cloudflare account.

```json
{
  "profile": "<the cf login that reaches the account>",
  "accountId": "<the account's id>",
  "zone": "example.com",
  "domain": "crm.example.com"
}
```

`"authDatabaseId"` joins them once the database exists: leave it out until then.

**Every command for the live copy is `pnpm live <what would follow cf>`**, never a bare `cf`
(`scripts/live.ts`). It names the login, the account and the mode, refuses an argument that names others, and
runs nothing unless that account holds the zone. The two copies share no Worker, database or bucket name, so a command for one finds nothing in the
other's account.

| In the sections above               | For the live copy                                          |
| ----------------------------------- | ---------------------------------------------------------- |
| `pnpm exec cf …`                    | `pnpm live …`, with no `--mode` and no `--profile`         |
| `pnpm build`                        | `pnpm build:live`                                          |
| Worker `clockwerk`                  | `clockwerk-live`                                           |
| `clockwerk-auth`, `clockwerk-media` | `clockwerk-live-auth`, `clockwerk-live-media`              |
| `<authDatabaseId>`                  | `"$(jq -r .authDatabaseId ~/.config/clockwerk/live.json)"` |
| `https://clockwerk.underthing.dev`  | `"https://$(jq -r .domain ~/.config/clockwerk/live.json)"` |
| `--zone underthing.dev`             | `--zone "$(jq -r .zone ~/.config/clockwerk/live.json)"`    |

Never paste what these commands print into an issue, a PR or a commit: it holds the address. The
address itself is in the [public certificate logs](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/#certificates)
from the first deploy on.

### Its first deploy

Each step needs the owner's go-ahead, and the first two are done in the dashboard by whoever holds the
account's billing.

1. Put the account on [Workers Paid](https://developers.cloudflare.com/workers/platform/pricing/). The
   Free plan allows 10 ms of CPU per request, too little to check a password, and 7 days of the
   sign-in database's history instead of 30.
2. [Turn R2 on](https://developers.cloudflare.com/r2/get-started/).
3. Create the stores, which can be kept to the United States only now, and put the id the first one
   prints in the file:

   ```sh
   pnpm live d1 create --name clockwerk-live-auth --jurisdiction us
   pnpm live r2 buckets create --name clockwerk-live-media --cf-r2-jurisdiction us
   ```

4. Create the zone's one free rate-limiting rule, the same as the test zone's
   (§ Limits on sign-in attempts), first with `--dry-run` added. It matches that path on every host of
   the zone: the Free plan [cannot match a host](https://developers.cloudflare.com/waf/rate-limiting-rules/#availability). When `pnpm live rulesets entrypoint get http_ratelimit --zone …` finds
   one already there, stop: a second does not fit the Free plan, and the owner decides whether to
   widen that rule's expression.

   ```sh
   pnpm live rulesets create --zone "$(jq -r .zone ~/.config/clockwerk/live.json)" \
     --kind zone --phase http_ratelimit --name default --rules '[{"action":"block",
     "description":"Sign-in flood","enabled":true,
     "expression":"(http.request.uri.path eq \"/api/auth/sign-in/email\")",
     "ratelimit":{"characteristics":["ip.src","cf.colo.id"],"period":10,
     "requests_per_period":20,"mitigation_timeout":10}}]'
   ```

5. Apply the migrations and deploy, from a clean checkout of `main`:

   ```sh
   pnpm live d1 migrations apply "$(jq -r .authDatabaseId ~/.config/clockwerk/live.json)" \
     --dir src/server/auth-migrations
   ```

   When that succeeded:

   ```sh
   secrets=$(mktemp)
   printf '{"BETTER_AUTH_SECRET":"%s","BETTER_AUTH_URL":"https://%s"}' "$(openssl rand -base64 32)" \
     "$(jq -r .domain ~/.config/clockwerk/live.json)" > "$secrets"
   env -u BETTER_AUTH_SECRET -u BETTER_AUTH_URL sh scripts/test-lock.sh sh -c 'pnpm build:live &&
     pnpm live deploy --prebuilt --dry-run --secrets-file "$1" &&
     pnpm live deploy --prebuilt --secrets-file "$1"' sh "$secrets" && echo deployed
   rm "$secrets"
   ```

   Without `deployed` at the end, a step failed, and the Worker may be up without its address:
   `pnpm live workers deployments list --worker clockwerk-live` shows it.

On 2026-12-29 its zone had Bot Fight Mode off, no custom rule and Browser Integrity Check on, as the
test zone has: § What the zone does to grimstroke holds here too.

A later deploy is § A later deploy with the table's names, and with neither copy's deploy touching the
other. The zone also serves the business's website and mail: change none of their records or rules.

### Before the real number is linked

- **A way back for the conversations is written and tried.** There is none yet. Cloudflare keeps 30 days
  of each object
  ([point-in-time recovery](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/#pitr-point-in-time-recovery-api)),
  but only the object's own code can restore it. Until then only code (§ Rolling back) and the sign-in
  database ([Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/)) go back. A file
  deleted from R2 is gone, and nothing is copied outside the account: deleting the Worker loses every
  conversation.
- **Every member of the account has two-step verification on.** Each administrator can read all the
  data. `pnpm live accounts members list` shows who has it, and only a Super Administrator can
  [require it](https://developers.cloudflare.com/fundamentals/user-profiles/2fa/).
- **The business has been told** that its customers' data is stored and processed in the United States.
  The two stores are held there. The object is only hinted to South America, which Cloudflare
  [places in Eastern North America](https://developers.cloudflare.com/durable-objects/reference/data-location/):
  holding it to the United States takes a change in `organizationObject` (`src/server/caller.ts`)
  before the organization is created, since it changes the object's id.

# side-dot

## Local development

Install Node.js, pnpm and Docker.

### 1. Install dependencies

```sh
pnpm install
```

### 2. Create env files

The example env files already point to the local database.

```sh
cp apps/sync/.env.example apps/sync/.env
cp apps/web/.env.example apps/web/.env.local
```

Fill in `apps/web/.env.local`:

Generate an encryption key and paste the output into `TOKEN_ENCRYPTION_KEYS`:

```sh
node -e "console.log('1:' + require('crypto').randomBytes(32).toString('base64'))"
```

Create an OAuth app in Linear:

- Callback URL: `http://localhost:3000/api/auth/callback`
- Paste its client ID and secret into `LINEAR_CLIENT_ID` and `LINEAR_CLIENT_SECRET`

Generate a secret and paste it into `SYNC_TOKEN_SECRET` in both `apps/web/.env.local` and `apps/sync/.env`.

```sh
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

### 3. Start the database

```sh
docker compose up -d
```

### 4. Create the tables

Runs the SQL files in `packages/db/migrations` in order.

```sh
pnpm db:migrate
```

### 5. Start the app

```sh
pnpm dev   # web + sync server
```

## Allowed workspaces

Only Linear workspaces listed in `ALLOWED_ORG_IDS` can log in.

```
ALLOWED_ORG_IDS=<id1>,<id2>
```

## Linear webhook

Linear sends issue webhooks to the sync server at `POST /webhooks/linear`.
Set the webhook's signing secret as `LINEAR_WEBHOOK_SECRET`:

```
LINEAR_WEBHOOK_SECRET=<signing secret>
```

Each webhook has its own secret, so production and local use different ones.

### Local (ngrok)

Linear can't reach `localhost`, so locally the webhook goes through an ngrok tunnel. `ngrok-policy.yml` lets only `POST /webhooks/linear` through.

1. Copy `.env.example` to `.env` at the repo root and set `NGROK_DOMAIN` to your ngrok static domain, without `https://`.
2. In Linear (Settings → API → Webhooks), create a webhook for Issues with the URL `https://<NGROK_DOMAIN>/webhooks/linear`, and put its signing secret in `apps/sync/.env`.
3. With the sync server running, run `pnpm tunnel` in another terminal.

## Encryption keys

Linear tokens are stored encrypted. `TOKEN_ENCRYPTION_KEYS` holds the keys as `version:key`, separated by commas:

```
TOKEN_ENCRYPTION_KEYS=1:<key1>,2:<key2>
```

New tokens are encrypted with the highest version.

### Changing the key

Add a new key with a higher version:

```
TOKEN_ENCRYPTION_KEYS=1:<old key>,2:<new key>
```

Do not remove the old key.
Tokens encrypted with it would become unreadable, and those users would have to log in again.

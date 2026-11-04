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

Then generate an encryption key and paste the output into `TOKEN_ENCRYPTION_KEYS` in `apps/web/.env.local`:

```sh
node -e "console.log('1:' + require('crypto').randomBytes(32).toString('base64'))"
```

### 3. Start the database

Postgres runs in Docker.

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

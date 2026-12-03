# DevFlow API (Express + PostgreSQL)

The backend for the React app in `../Admin`. It replaces the PHP/MySQL backend in
`../backend` and keeps the same URLs (including the `.php` paths), so the React app and the
OAuth redirect URLs registered with Google and GitHub keep working.

- **Sign-in:** email + password, Google, GitHub (and "Connect GitHub" for an existing account).
- **Data:** PostgreSQL, with versioned migrations in `db/migrations/`.
- **Sessions:** stored in Postgres (survive restarts and redeploys), checked from memory on most requests. See [Auth and traffic](#auth-and-traffic).
- **Files:** chat attachments and profile photos are stored in Postgres, because Railway wipes the disk on every deploy.

Requires Node.js 24.7 or newer and PostgreSQL 13 or newer.

## Run it locally

```bash
cd server
npm install
cp .env.example .env          # defaults work with a local Postgres
createdb devflow_dev          # once
npm run migrate
npm run dev                   # API on http://localhost:4000, restarts on changes
```

Point the React app at it with `Admin/.env`:

```
VITE_BACKEND_URL=http://localhost:4000
VITE_DEFAULTAUTH=jwt
```

then `cd Admin && npm run dev`. Create an account on the Register page.

### Showcase (sample team, one-click sign-in)

```bash
cd server && npm run showcase
```

This migrates the database, loads the sample team the first time, and starts the API and the
React app together. Sign in with any email and password. Teammates reply to your messages.
`npm run db:seed-demo` reloads the sample data. Demo accounts all end in `@devflow.demo`; real
accounts in the same database are never touched. Both demo switches (`DEMO_LOGIN`,
`SIMULATE_TEAM`) are refused when `NODE_ENV=production`.

## Tests

```bash
createdb devflow_test         # once
npm test
```

The tests run against `devflow_test` (see `.env.test`) and wipe it first. They refuse to run
on a database whose name does not end in `_test`. CI runs them on every push
(`.github/workflows/ci.yml`).

## Scripts

| Command                   | What it does                                                   |
| ------------------------- | -------------------------------------------------------------- |
| `npm start`               | Start the API                                                  |
| `npm run dev`             | Start and restart on file changes                              |
| `npm run migrate`         | Apply new migrations (Railway runs this before each deploy)    |
| `npm test`                | Run the API tests                                              |
| `npm run showcase`        | Local demo: API + React app with sample data                   |
| `npm run db:seed-demo`    | Load or reload the sample data (not in production)             |
| `npm run db:import-mysql` | One-off: copy the old PHP backend's MySQL data into Postgres   |
| `npm run mongo:sync`      | Copy projects and bookmarks into MongoDB (`-- --demo`: and demo data) |

## Deploy: frontend on Vercel, API on Railway

```
browser ──> https://your-app.vercel.app            React app (Vercel, folder Admin)
        └─> https://your-app.vercel.app/backend/*  ──proxy──> https://your-api.up.railway.app/*
                                                              Express API (Railway, folder server)
                                                              └─> Postgres (Railway or Supabase)
```

The browser only ever talks to the Vercel domain: Vercel forwards `/backend/*` to Railway
(`Admin/vercel.json`). That keeps the login cookie first-party. If the browser called
`*.up.railway.app` directly, Safari, Firefox and Brave would block the cookie as third-party and
sign-in would not stick. (With your own domain you can instead use `app.example.com` on Vercel and
`api.example.com` on Railway, set `COOKIE_SAMESITE=lax`, and drop the proxy.)

### 1. Railway: database and API

1. **Postgres:** in a Railway project, add a PostgreSQL database (or use Supabase, see below).
2. **API service:** *New → GitHub repo*, pick this repo, set *Root Directory* to `server`.
   `railway.json` builds it, runs `npm run migrate` before each deploy and checks `/health`.
   *Settings → Networking → Generate Domain* gives you `https://<name>.up.railway.app`.
3. **Variables** on the API service:

   | Variable               | Value                                                                  |
   | ---------------------- | ---------------------------------------------------------------------- |
   | `NODE_ENV`             | `production`                                                           |
   | `DATABASE_URL`         | `${{Postgres.DATABASE_URL}}` (or your Supabase pooler URL)             |
   | `DIRECT_URL`           | only with Supabase: the session pooler URL (port 5432)                 |
   | `PUBLIC_URL`           | `https://your-app.vercel.app/backend` (the address the browser uses)   |
   | `FRONTEND_URL`         | `https://your-app.vercel.app`                                          |
   | `TRUST_PROXY`          | `2` (Vercel proxy, then Railway's proxy)                               |
   | `SESSION_SECRET`       | 64 random hex characters (command below)                               |
   | `TOKEN_ENCRYPTION_KEY` | 64 random hex characters, different from the session secret            |
   | `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | from Google Cloud Console                         |
   | `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` | from a GitHub OAuth App for production            |
   | `GITHUB_WEBHOOK_SECRET`| any random string; the same value goes in the GitHub webhook           |
   | `SMTP_URL`, `MAIL_FROM`| an SMTP provider (Resend, Postmark...) for confirmation and reset emails |

   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```

   The API refuses to start in production if a required value is missing or not `https://`.
   Keep `TOKEN_ENCRYPTION_KEY` safe: if it changes, users have to reconnect GitHub.

### 2. Vercel: frontend

1. In `Admin/vercel.json`, replace `YOUR-API.up.railway.app` with the Railway domain from step 1, and
   push. (Vercel cannot read environment variables inside `vercel.json`.)
2. *Add New → Project*, import this repo, set *Root Directory* to `Admin`. Framework, build command
   and output folder (`build`) come from `vercel.json`.
3. **Environment variables** (Vite bakes them in at build time, so redeploy after changes):
   `VITE_BACKEND_URL=https://your-app.vercel.app/backend`, `VITE_DEFAULTAUTH=jwt`, plus the
   Firebase variables in `Admin/.env.production.example`.
4. Check: `https://your-app.vercel.app/backend/health` should answer `{"ok":true,"database":"up","ip":"..."}`
   with **your own** IP in `ip`. If it shows a Vercel or Railway address instead, adjust `TRUST_PROXY`
   (rate limits would otherwise treat everyone as one visitor).

### 3. Google and GitHub

Use the browser-facing `PUBLIC_URL` (the Vercel address with `/backend`):

- Google Cloud Console → Credentials → OAuth client → *Authorized redirect URIs*:
  `https://your-app.vercel.app/backend/auth/google/callback.php`
  (and *Authorized JavaScript origins*: `https://your-app.vercel.app`).
  If the consent screen is in *Testing*, only listed test users can sign in: publish it for everyone.
- GitHub → Settings → Developer settings → a separate OAuth App for production, callback URL
  `https://your-app.vercel.app/backend/auth/github/callback.php`.
- GitHub repo → Settings → Webhooks (Stack automation): payload URL
  `https://your-api.up.railway.app/api/github/webhook.php` (straight to Railway is fine here: no
  cookies), content type `application/json`, the same secret, events "Pushes" and "Pull requests".

Every pull request gets a Vercel preview URL. Those previews call the production API through the
same proxy, but sign-in redirects always return to `FRONTEND_URL`.

### Moving over from the PHP backend

1. Deploy the api service as above, but keep the PHP service running.
2. Copy the data across (from your machine, with both connection strings from Railway):
   ```bash
   MYSQL_URL="mysql://..." DATABASE_URL="postgresql://..." npm run db:import-mysql
   ```
   This keeps all ids, so `DF-<id>` references keep working. It runs as one transaction and refuses
   to run on a Postgres database that already has users.
3. Point the OAuth redirect URLs and the webhook at the new setup (section 3 above), and deploy
   the frontend on Vercel (section 2).
4. Check sign-in, chats and the Stack board, then remove the PHP service and its MySQL database.

Everyone signs in again once, because PHP sessions are not carried over. GitHub needs
reconnecting, because the PHP backend kept the token in the session.

### MongoDB showcase (optional)

Postgres stays the database the app runs on. MongoDB holds a read-only document copy, for show:

- `projects`: one document per project, with its members, repos and tasks inside it and each
  task's todos inside the task (five Postgres tables, one collection).
- `user_bookmarks`: a straight copy.
- Demo-only collections with fixed sample data: `activity_feed`, `notifications`,
  `project_templates`, `analytics_daily`, `feature_flags` (all tagged `demo: true`).

On Railway, add the MongoDB template to the project, then on the api service set
`MONGO_URL=${{MongoDB.MONGO_URL}}`, `MONGO_SYNC_ON_BOOT=true` and `MONGO_SEED_DEMO=true`.
Each deploy then refreshes the copy in the background. Signed-in endpoints under
`/api/showcase/mongo`: `status`, `sync` (POST), `projects`, `task-summary`, `bookmarks`, `demo`,
`demo/insights`, `demo/<collection>`, `demo/seed` (POST) and `demo` (DELETE).

## Auth and traffic

How a signed-in request is checked (`src/lib/sessions.js`):

1. The cookie (`__Host-devflow_session` in production) holds a random 256-bit token. The database
   stores only its sha256, in `auth_sessions`, with the device's IP and browser.
2. Each server remembers the sessions it has checked for `SESSION_CACHE_SECONDS` (30 s), so most
   requests are authenticated **without a database query**. The user's profile row is only loaded
   by the few routes that need it.
3. The idle expiry (30 days) is extended at most once an hour, not on every request. Sessions also
   end after 90 days whatever happens.
4. Signing out a session (logout, password change, "sign out everywhere") deletes it and sends a
   Postgres `NOTIFY`, so every server drops it from memory at once. If a server misses that, the
   session still stops working there within 30 s. With Supabase's transaction pooler (port 6543)
   set `DIRECT_URL` (port 5432) so the servers can `LISTEN`.

Passwords (`src/lib/crypto.js`): Argon2id with the OWASP settings (19 MiB, 2 passes), using the
`argon2` package, which spreads hashes over libuv threads (`npm start` sets `UV_THREADPOOL_SIZE=8`).
At most `HASH_CONCURRENCY` hashes run at once; beyond a queue the API answers 503 "busy" instead of
slowing every request down. Older scrypt hashes still work and become Argon2id at the next sign-in.

Measured on one server process with a local database (Apple M-series, 10 cores):

|                                    | before (express-session, scrypt) | now |
| ---------------------------------- | -------------------------------- | --- |
| Signed-in request (bookmarks list) | 10,800 req/s, 4 DB queries + 1 write each | 18,800 req/s, 1 DB query, no write |
| Sign-ins, 20 at a time             | 80/s, 195 ms average             | 149/s, 73 ms average |

To handle more traffic, run more replicas on Railway: sessions, lockouts and revocations are shared
through Postgres, so any replica can serve any user. Per-IP rate limits are per replica.

Session API: `GET /api/auth/sessions` (your devices), `DELETE /api/auth/sessions/:id` (sign one out),
`POST /api/auth/sessions/revoke-others` (sign out everywhere else).

## Security

- Passwords: Argon2id (above). Sign-in answers the same way for unknown emails and wrong
  passwords. Changing or resetting a password signs out the user's other devices.
- Brute force: 30 failed sign-ins per 15 minutes per IP, plus a lock on the **account** after 10
  failures (15 minutes), shared by every server. The lock is keyed by the email typed, so it
  reveals nothing about which accounts exist. A password reset lifts it.
- Reset and email-confirmation links are single-use, expire (1 hour / 24 hours), and only their
  hash is stored. New accounts get a confirmation email.
- Session cookies are `HttpOnly`, `Secure` and `__Host-` in production, and every sign-in starts a
  new session (no session fixation). Only a token hash is stored.
- Cookies are cross-site in production (two Railway domains), so every request that changes data
  must come from an allowed origin. This blocks CSRF.
- OAuth `state` is kept in a signed, 10-minute cookie, so opening the sign-in page writes nothing
  to the database. A Google or GitHub account is linked to an existing user by email only when the
  provider has verified that email.
- Account pre-hijacking is blocked: if someone registered your email with a password before you
  signed in with Google/GitHub, that unconfirmed password is removed and its sessions are ended.
- GitHub tokens are encrypted at rest (AES-256-GCM).
- Every route checks ownership: friends for chats, membership for channels and projects, owner
  for repository links, your own bookmarks only.
- Uploads are type-checked from their content (no HTML or SVG) and served with `nosniff` and a
  sandboxing CSP. Message attachments must point at files uploaded here.
- Rate limits: 600 requests per minute per signed-in user (per IP when signed out), 3,000 per
  minute per IP before any session lookup, 20 sign-ups or reset requests per 15 minutes per IP.
- GitHub webhooks are verified with HMAC-SHA256.

## Layout

```
server/
├── db/migrations/       SQL migrations, applied in order
├── src/
│   ├── index.js         starts the server, graceful shutdown
│   ├── app.js           Express app: middleware order, routes, error handling
│   ├── config.js        environment variables and production checks
│   ├── db.js            Postgres pool and transaction helper
│   ├── migrate.js       migration runner
│   ├── middleware.js    CORS, CSRF origin check, sessions, rate limits, sign-in guard
│   ├── seed.js          showcase sample data
│   ├── lib/             users, crypto, social (friends/messages), GitHub, mail, demo team
│   └── routes/          auth, friends, messages, channels, projects, github, account, uploads
├── scripts/             showcase, seed-demo, import-mysql
└── test/                API tests (node:test)
```

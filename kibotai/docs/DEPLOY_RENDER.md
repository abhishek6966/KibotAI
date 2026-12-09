# Deploy KibotAI on Render’s free plan

KibotAI on your PC uses SQLite. A public Render site uses Postgres on Neon, because Render’s free disk is wiped on every restart and Render’s free Postgres shuts down after 30 days. Local `npm run dev` and the Windows app stay on SQLite. The same code picks the database from `DATABASE_URL` when `prisma generate` runs.

## 1. Create a Neon database

1. Sign up at [neon.tech](https://neon.tech) and create a project. The free tier is enough.
2. Open the connection panel and copy both URLs:
   - **Pooled** connection string. It contains `-pooler` in the host. This is `DATABASE_URL`.
   - **Direct** connection string, without `-pooler`. This is `DIRECT_URL`. Prisma uses it for migrations. The app uses the pooled URL.
3. Append these query parameters to the pooled URL if they are not already there: `sslmode=require&pgbouncer=true&connection_limit=1`.
4. The direct URL only needs `sslmode=require`.

Keep both strings private. They contain the database password.

## 2. Push this repo to a Git host Render can see

Render blueprints read `render.yaml` from the repository. Push the KibotAI repo to GitHub or GitLab, then in the Render dashboard choose **New → Blueprint** and select that repo. Render creates a free web service named `kibotai`.

The blueprint sets Node 22, `HOSTED=true`, and signup closed. It generates `AUTH_SECRET` and `ENCRYPTION_SECRET` for you. You still paste the two Neon URLs.

Build command:

```bash
npm install && node scripts/select-db.mjs && npx prisma generate && npx prisma migrate deploy && npx next build
```

Start command: `node scripts/start.mjs`. The process listens on `0.0.0.0` and Render’s `$PORT`. The health check is `GET /api/health` and does not touch the database, so a cold start can answer as soon as the process is up.

## 3. Environment variables

Set these on the Render service. **Save** and let it redeploy.

| Name | Required | What to put |
| --- | --- | --- |
| `HOSTED` | yes | `true` or `1`. Turns off the terminal, desktop helper, and local project folders. |
| `NODE_ENV` | yes | `production`. The blueprint sets this. |
| `NODE_VERSION` | yes | `22`. |
| `DATABASE_URL` | yes | Neon **pooled** URL, with `sslmode=require&pgbouncer=true&connection_limit=1`. |
| `DIRECT_URL` | yes | Neon **direct** URL, with `sslmode=require`. |
| `AUTH_SECRET` | yes | At least 32 random characters. `openssl rand -hex 32` |
| `ENCRYPTION_SECRET` | yes | A different 32+ character string. `openssl rand -hex 32`. Do not rotate it later or saved provider keys will not decrypt. |
| `SIGNUP_ENABLED` | yes | `false` until you want a public signup form. `true` opens `/signup`. |
| `SEED_DEMO` | no | Leave unset. `true` creates the demo user. Refused if the password is still `kibotai-demo`. |
| `DEMO_EMAIL` | no | Only if you seed. Do not use this on a public URL with the default password. |
| `DEMO_PASSWORD` | no | Only if you seed. Must not be `kibotai-demo` when `HOSTED=true`. |
| `S3_ENDPOINT` | no | Cloudflare R2 endpoint, like `https://ACCOUNT.r2.cloudflarestorage.com`. |
| `S3_BUCKET` | no | Bucket name. |
| `S3_ACCESS_KEY_ID` | no | R2 access key. |
| `S3_SECRET_ACCESS_KEY` | no | R2 secret. |
| `S3_REGION` | no | `auto` for R2. |

Generated images are stored in Postgres (`bytea`) when no bucket is set, so they survive a restart. If all four `S3_*` values are set (endpoint, bucket, key, secret), files go to that bucket instead. On your PC, with `HOSTED` unset, files stay in `data/media`.

## 4. First login

The public site does not ship the demo password. With `SIGNUP_ENABLED=false`, open the service URL, and you will see “Signup is closed”.

To create the first account:

1. Set `SIGNUP_ENABLED=true` and redeploy.
2. Open `/signup`, create an account with your own email and a password of at least 8 characters.
3. Set `SIGNUP_ENABLED=false` and redeploy if you do not want more public signups.
4. Sign in at `/login` and add provider keys in Settings. Keys are encrypted with `ENCRYPTION_SECRET`.

Sign-in and signup allow 8 attempts per address per 10 minutes, then return HTTP 429.

## 5. Custom domain

In the Render service, open **Settings → Custom Domains**, add the hostname, and copy the DNS records Render shows into your DNS host. HTTPS is handled by Render. Cookies are `Secure` when `HOSTED=true` or `NODE_ENV=production`.

## 6. Free-tier limits

- The web service **sleeps after about 15 minutes** without traffic. The next visit can take half a minute while Node starts. `/api/health` stays cheap so Render can wake the process without waiting on Neon.
- Neon’s free project sleeps too. The first query after a nap is slower. That is normal.
- The Render free disk is ephemeral. Do not store uploads only on disk. This app uses Neon or R2 for that reason.
- Render’s own free Postgres expires after 30 days. Use Neon, not Render Postgres.
- There is no terminal, desktop helper, or local folder access on the hosted app. Those stay on the Windows app.
- A free instance is one process. The sign-in rate limit lives in that process’s memory and resets on a restart.

## Local and desktop

`npm run dev` still writes `.env`, uses SQLite at `data/kibotai.db`, and seeds Maya when `SEED_DEMO=true` (the generated `.env` sets that). `npm run dist:win` packages that SQLite build. Do not point the desktop app at the Neon URL unless you intend to.

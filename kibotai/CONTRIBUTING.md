# Contributing

Thanks for looking at KibotAI. Issues and pull requests are welcome.

## Setup

Node.js 22. From the repo root:

```bash
npm install
npm run dev
```

Sign in with the seeded account printed on the login screen (`maya@kibotai.app` / `kibotai-demo` unless `.env` says otherwise). Do not commit `.env`, `data/`, or provider keys.

## Checks

```bash
npm test
npm run typecheck
```

`npm test` does not call the public internet. Live provider checks stay in `tests/live/` and are skipped unless `LIVE_PROVIDERS=1`.

## Pull requests

- Keep changes additive. Do not delete handover features to make a diff smaller.
- Desktop stays SQLite. Hosted deploys (`HOSTED=true`) stay on Postgres. `prisma/schema.prisma` in git stays `provider = "sqlite"`.
- New desktop columns need a Prisma field. `desktop/electron/schema.sql` is generated at build time and applied on boot. Do not hand-edit it.
- No secrets in code, fixtures, screenshots, or commit messages.

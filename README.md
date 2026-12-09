<p align="center">
  <img src="docs/assets/banner.svg" alt="KibotAI" width="100%" />
</p>

<p align="center">
  <a href="LICENSE"><img alt="License MIT" src="https://img.shields.io/badge/license-MIT-1c1915" /></a>
  <img alt="Next.js 15" src="https://img.shields.io/badge/Next.js-15-1c1915" />
  <img alt="Electron" src="https://img.shields.io/badge/Electron-desktop-1c1915" />
  <img alt="Prisma" src="https://img.shields.io/badge/Prisma-6-1c1915" />
  <img alt="Windows" src="https://img.shields.io/badge/Windows-NSIS-1c1915" />
  <img alt="Tests" src="https://img.shields.io/badge/tests-166%20passing-0f6b4c" />
</p>

<h1 align="center">KibotAI</h1>

<p align="center">A local-first workspace for chat, agents, images, and presentations.<br/>You bring the provider keys. Northstar routes each task.</p>

KibotAI runs as a Next.js app and as a Windows desktop app. Keys stay encrypted on the machine. Slides, documents, and websites still draft when no key is connected. Unknown numbers in a deck stay marked `[placeholder]`.

## Contents

- [Features](#features)
- [Gallery](#gallery)
- [Architecture](#architecture)
- [Tech stack](#tech-stack)
- [Download](#download)
- [Web quick start](#web-quick-start)
- [Desktop build](#desktop-build)
- [Render and Neon](#render-and-neon)
- [API keys](#api-keys)
- [Project structure](#project-structure)
- [Testing](#testing)
- [Roadmap](#roadmap)
- [Contributing](#contributing)
- [Security](#security)
- [FAQ](#faq)
- [License](#license)

## Features

| | |
| --- | --- |
| Chat | One composer. Northstar picks a model from the keys you saved. History stays on this machine. |
| Agents | A rail of named agents, a wizard, routines, and an approval card before a write or a command. |
| Images | Prompt, style, and seed. The library keeps versions and collections. |
| Presentations | Type a topic. Make the deck. Edit on the canvas. Export PowerPoint and PDF. |
| Desktop | Electron tray app. SQLite under `%APPDATA%\KibotAI`. Boot migrates older databases without dropping rows. |
| Hosted | The same app on Render with Neon Postgres when `HOSTED=true`. |

## Gallery

<p align="center">
  <img src="docs/assets/screenshots/login.png" alt="Sign in" width="48%" />
  <img src="docs/assets/screenshots/dashboard.png" alt="Home" width="48%" />
</p>

## Architecture

```mermaid
flowchart LR
  subgraph clients [Clients]
    Web[Next.js UI]
    Desk[Electron shell]
  end
  Web --> API[Route handlers]
  Desk --> API
  Desk --> Boot[SQLite migrate on boot]
  API --> NS[Northstar router]
  NS --> Keys[Encrypted provider keys]
  NS --> Models[Chat, image, and slide providers]
  API --> DB[(SQLite or Postgres)]
  Desk --> Tray[Tray, splash, local owner session]
```

The desktop process starts a splash, copies a backup when the SQLite file needs new columns, then launches the Next.js server on `127.0.0.1`. Hosted mode uses the same routes with `HOSTED=true` and a Postgres `DATABASE_URL`.

## Tech stack

Next.js 15, React 19, Prisma 6, SQLite locally and Postgres when hosted, Tailwind 4, Vitest, Playwright, Electron and electron-builder for the Windows NSIS installer.

## Download

The Windows installer is about 164 MB, so it is not in git. After a release is published, the file is attached to GitHub Releases.

**Replace `OWNER/REPO` with the GitHub repository before you rely on this link.**

[Download KibotAI Setup 0.1.0](https://github.com/OWNER/REPO/releases/latest/download/KibotAI.Setup.0.1.0.exe)

<details>
<summary>Unsigned build and SmartScreen</summary>

The installer is not code-signed. Windows SmartScreen may say the app is unrecognized. That is expected until a certificate is attached. Steps to upload the exe are in [docs/RELEASING.md](docs/RELEASING.md).

If you installed over an older KibotAI, the first boot updates `%APPDATA%\KibotAI\kibotai.db` and writes a `kibotai.db.bak-…` copy first. It does not delete your chats.

</details>

## Web quick start

Node.js 22.

```bash
npm install
npm run dev
```

Open [http://127.0.0.1:47231](http://127.0.0.1:47231). The login screen shows the seeded account (`maya@kibotai.app` / `kibotai-demo` unless `.env` overrides it).

`npm run dev` writes `.env` if it is missing, generates the Prisma client, pushes the SQLite schema, and seeds the demo user.

<details>
<summary>Environment variables</summary>

Copy `.env.example` to `.env`. Do not commit `.env`.

| Name | Purpose |
| --- | --- |
| `DATABASE_URL` | SQLite URL. Default `file:../data/kibotai.db`. On Render this is the Neon pooled Postgres URL. |
| `DIRECT_URL` | Hosted only. Neon direct URL for Prisma migrations. |
| `AUTH_SECRET` | Signs the session cookie. At least 32 characters. |
| `ENCRYPTION_SECRET` | Encrypts provider keys. At least 32 characters. |
| `DEMO_EMAIL` | Seeded sign-in email. |
| `DEMO_PASSWORD` | Seeded sign-in password. Must not stay `kibotai-demo` when `HOSTED=true`. |
| `SEED_DEMO` | Set `true` only if a hosted deploy should seed the demo user. |
| `HOSTED` | `true` or `1` on Render. Turns off the terminal, desktop helper, and local folders. |
| `KIBOTAI_DESKTOP` | Set by the Electron shell. Do not set this for the website. |
| `KIBOTAI_UPDATE_URL` | Optional generic update feed. Unset means the desktop app does not check for updates. |

</details>

<details>
<summary>npm scripts</summary>

| Script | What it does |
| --- | --- |
| `npm run dev` | Next.js on port 47231, with SQLite setup. |
| `npm run build` | Regenerates `desktop/electron/schema.sql` from Prisma, then `next build`. |
| `npm start` | Production server (`scripts/start.mjs`). |
| `npm test` | Vitest. Live provider tests stay skipped. |
| `npm run typecheck` | `tsc --noEmit`. |
| `npm run desktop:build:win` | Production web build plus the NSIS installer. |

Prisma: `npx prisma generate` after install, and `npx prisma db push` for local SQLite. Hosted deploys use `npx prisma migrate deploy` after `scripts/select-db.mjs` switches the datasource to Postgres. The file committed in git stays SQLite.

</details>

## Desktop build

```bash
npm install
npm run build
cd desktop/electron
node scripts/icon.mjs
npx electron-builder --win nsis --x64 --publish never
```

Output: `desktop/electron/dist/KibotAI Setup 0.1.0.exe` (gitignored). The boot chain (`prepare-data.mjs`, `migrate-sqlite.mjs`, `schema.sql`, and the other shell files) is packed into `resources/app.asar`. `node desktop/electron/scripts/check-boot-pack.mjs --asar desktop/electron/dist/win-unpacked/resources/app.asar` fails if one of those files is missing.

Data lives in `%APPDATA%\KibotAI` on Windows (`~/Library/Application Support/KibotAI` on macOS, `$XDG_DATA_HOME/KibotAI` on Linux). The app signs in the local owner by itself. The login screen is still there for another account, with Remember me.

## Render and Neon

The longer guide is [docs/DEPLOY_RENDER.md](docs/DEPLOY_RENDER.md). Short version:

1. Create a Neon project. Copy the pooled URL (`DATABASE_URL`) and the direct URL (`DIRECT_URL`).
2. Push this repo somewhere Render can read it. New Blueprint from `render.yaml`.
3. Set `HOSTED=true`, both Neon URLs, and secrets of at least 32 characters. Do not use the demo password.
4. Build: `npm install && node scripts/select-db.mjs && npx prisma generate && npx prisma migrate deploy && npx next build`.
5. Start: `node scripts/start.mjs`. Health check: `GET /api/health`.

## API keys

Settings → API keys. A key is stored only after the provider accepts it. The database holds ciphertext. The UI shows the provider and the last four characters.

Chat, agents, and compare need a chat model. Images need an image model. Slides and websites draft locally with no key. Search uses Perplexity or Gemini when those keys exist.

## Project structure

```
app/                 Next.js routes, login, studios, settings
components/          Shell, editors, agent rail, auth
lib/                 Northstar, providers, slides, agents
prisma/              SQLite schema in git, Postgres migrations for Render
desktop/electron/    Electron main process, splash, SQLite boot migrate
tests/               Vitest
docs/                Deploy notes, release steps, screenshots
```

## Testing

```bash
npm test
```

The suite does not call provider APIs. `tests/live/providers.live.test.ts` is skipped unless `LIVE_PROVIDERS=1`. Desktop upgrade tests replay older `schema.sql` files and then create a message and open the chat. `tests/desktop-pack.test.ts` fails if a boot import is left out of the electron-builder file list.

## Roadmap

<details>
<summary>What is next</summary>

- Signed Windows builds so SmartScreen can quiet down.
- A published update URL, still off until `KIBOTAI_UPDATE_URL` is set.
- Richer PDF import for compressed text streams.
- Provider-native image edits. Today’s pixel edits are local.

</details>

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Open an issue or a pull request. Do not commit `.env`, database files, or the installer exe.

## Security

<details>
<summary>How secrets are handled</summary>

- Provider keys are encrypted with `ENCRYPTION_SECRET` before they are written.
- Session cookies are httpOnly. Remember me stores a signed account token in an httpOnly cookie, plus the name and email in the browser. Passwords are not stored in that list.
- The desktop session cookie is not marked Secure, because the shell talks to `http://127.0.0.1`.
- Report a vulnerability privately to the maintainers. Please do not open a public issue with a key or a session token in it.

</details>

## FAQ

<details>
<summary>The desktop app used to open my chats, and now it asks me to sign in.</summary>

Install 0.1.0 or later over the old app. Boot signs in the oldest user in `kibotai.db`. A server error does not clear that session. Remember me on the login screen keeps other accounts on this device without saving a password.

</details>

<details>
<summary>Where is the database, and what is the .bak file?</summary>

Windows: `%APPDATA%\KibotAI\kibotai.db`. Before a schema upgrade the app copies that file to `kibotai.db.bak-<timestamp>` in the same folder. Logs are `%APPDATA%\KibotAI\logs\crash.log`. The splash has Open logs if startup fails.

</details>

<details>
<summary>SmartScreen blocked the installer.</summary>

The build is unsigned. Use More info → Run anyway only if you trust the file you downloaded from this repo’s Releases page. See [docs/RELEASING.md](docs/RELEASING.md).

</details>

<details>
<summary>Make the deck did not call a model.</summary>

With no chat key, the deck is still written locally and unknown figures stay `[placeholder]`. Add a key in Settings to turn on research and, with an image key, generated art. SVG artwork is the fallback.

</details>

## License

[MIT](LICENSE). Copyright 2026 Abhishek Mishra.

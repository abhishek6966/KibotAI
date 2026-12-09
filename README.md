<p align="center">
  <img src="docs/assets/logo-animated.svg" alt="KibotAI" width="180" />
</p>

<p align="center">
  <img src="docs/assets/banner.svg" alt="KibotAI — Every AI model and tool. Your keys, one workspace." width="100%" />
</p>

<p align="center">
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-10b981?style=for-the-badge" /></a>
  <img alt="Next.js 15" src="https://img.shields.io/badge/Next.js-15-000000?style=for-the-badge&logo=nextdotjs&logoColor=white" />
  <img alt="Electron" src="https://img.shields.io/badge/Electron-45-47848F?style=for-the-badge&logo=electron&logoColor=white" />
  <img alt="Prisma 6" src="https://img.shields.io/badge/Prisma-6-2D3748?style=for-the-badge&logo=prisma&logoColor=white" />
  <img alt="Windows" src="https://img.shields.io/badge/Windows-NSIS-0078D6?style=for-the-badge&logo=windows&logoColor=white" />
  <a href="CONTRIBUTING.md"><img alt="PRs welcome" src="https://img.shields.io/badge/PRs-welcome-0ea5e9?style=for-the-badge" /></a>
</p>

<h1 align="center">KibotAI</h1>

<p align="center">
  <strong>A local-first workspace for chat, agents, images, and presentations.</strong><br/>
  You bring the provider keys. <em>Northstar</em> routes each task.
</p>

<p align="center">
  Next.js app · Windows desktop shell · keys encrypted on this machine<br/>
  Slides, documents, and websites still draft when no key is connected.
</p>

<p align="center">
  <img src="docs/assets/divider.svg" alt="" width="100%" />
</p>

<p align="center">
  <a href="#features">Features</a> ·
  <a href="#gallery">Gallery</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#download">Download</a> ·
  <a href="#install">Install</a> ·
  <a href="#desktop">Desktop</a> ·
  <a href="#render-and-neon">Render</a> ·
  <a href="#environment">Environment</a> ·
  <a href="#troubleshooting">Troubleshooting</a> ·
  <a href="#license">License</a>
</p>

<p align="center">
  <img src="docs/assets/divider.svg" alt="" width="100%" />
</p>

<p align="center"><img src="docs/assets/mark.svg" width="22" height="22" alt="" /></p>
<h2 align="center">Features</h2>

<table>
  <tr>
    <td width="33%" valign="top">
      <h3>💬 Chat</h3>
      One composer. Northstar picks a model from the keys you saved. History stays on this machine.
    </td>
    <td width="33%" valign="top">
      <h3>🤖 Agents</h3>
      A rail of named agents, a wizard, routines, and an approval card before a write or a command.
    </td>
    <td width="33%" valign="top">
      <h3>🖼️ Images</h3>
      Prompt, style, and seed. The library keeps versions and collections.
    </td>
  </tr>
  <tr>
    <td width="33%" valign="top">
      <h3>📽️ Presentations</h3>
      Type a topic. Make the deck. Edit on the canvas. Export PowerPoint and PDF. Unknown numbers stay marked <code>[placeholder]</code>.
    </td>
    <td width="33%" valign="top">
      <h3>🖥️ Desktop</h3>
      Electron tray app. SQLite under <code>%APPDATA%\KibotAI</code>. Boot migrates older databases without dropping rows.
    </td>
    <td width="33%" valign="top">
      <h3>☁️ Hosted</h3>
      The same app on Render with Neon Postgres when <code>HOSTED=true</code>.
    </td>
  </tr>
</table>

<p align="center">
  <img src="docs/assets/divider.svg" alt="" width="100%" />
</p>

<p align="center"><img src="docs/assets/mark.svg" width="22" height="22" alt="" /></p>
<h2 align="center">Gallery</h2>

<table>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="docs/assets/screenshots/login.png" alt="Sign in — Remember me and saved accounts" />
      <br/>
      <sub>Sign in · Remember me · saved accounts</sub>
    </td>
    <td width="50%" align="center" valign="top">
      <img src="docs/assets/screenshots/dashboard.png" alt="Home workspace composer" />
      <br/>
      <sub>Home · composer · Northstar</sub>
    </td>
  </tr>
</table>

<p align="center">
  <img src="docs/assets/divider.svg" alt="" width="100%" />
</p>

<p align="center"><img src="docs/assets/mark.svg" width="22" height="22" alt="" /></p>
<h2 align="center">Architecture</h2>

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

<p align="center">
  The desktop process starts a splash, copies a backup when the SQLite file needs new columns, then launches the Next.js server on <code>127.0.0.1</code>. Hosted mode uses the same routes with <code>HOSTED=true</code> and a Postgres <code>DATABASE_URL</code>.
</p>

<p align="center">
  <img src="docs/assets/divider.svg" alt="" width="100%" />
</p>

<p align="center"><img src="docs/assets/mark.svg" width="22" height="22" alt="" /></p>
<h2 align="center">Download</h2>

<p align="center">
  The Windows installer is about 164 MB, so it is not in git. After a release is published, the file is attached to GitHub Releases.<br/>
  <strong>Replace <code>OWNER/REPO</code> with the GitHub repository before you rely on this link.</strong>
</p>

<p align="center">
  <a href="https://github.com/OWNER/REPO/releases/latest/download/KibotAI.Setup.0.1.0.exe"><img alt="Download KibotAI Setup 0.1.0" src="https://img.shields.io/badge/Download-KibotAI%20Setup%200.1.0-111827?style=for-the-badge" /></a>
</p>

The installer is not code-signed. Windows SmartScreen may say the app is unrecognized until a certificate is attached. Upload steps are in [docs/RELEASING.md](docs/RELEASING.md).

If you installed over an older KibotAI, the first boot updates `%APPDATA%\KibotAI\kibotai.db` and writes a `kibotai.db.bak-…` copy first. It does not delete your chats.

<p align="center">
  <img src="docs/assets/divider.svg" alt="" width="100%" />
</p>

<p align="center"><img src="docs/assets/mark.svg" width="22" height="22" alt="" /></p>
<h2 align="center">Install</h2>

<details>
<summary><strong>Web quick start</strong> — Node.js 22, SQLite, seeded login</summary>
<br/>

```bash
npm install
npm run dev
```

Open [http://127.0.0.1:47231](http://127.0.0.1:47231). The login screen shows the seeded account (`maya@kibotai.app` / `kibotai-demo` unless `.env` overrides it).

`npm run dev` writes `.env` if it is missing, generates the Prisma client, pushes the SQLite schema, and seeds the demo user.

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

<details>
<summary><strong>Project layout</strong></summary>
<br/>

```
app/                 Next.js routes, login, studios, settings
components/          Shell, editors, agent rail, auth
lib/                 Northstar, providers, slides, agents
prisma/              SQLite schema in git, Postgres migrations for Render
desktop/electron/    Electron main process, splash, SQLite boot migrate
tests/               Vitest
docs/                Deploy notes, release steps, screenshots
```

**Stack:** Next.js 15, React 19, Prisma 6, SQLite locally and Postgres when hosted, Tailwind 4, Vitest, Playwright, Electron and electron-builder for the Windows NSIS installer.

</details>

<p align="center">
  <img src="docs/assets/divider.svg" alt="" width="100%" />
</p>

<p align="center"><img src="docs/assets/mark.svg" width="22" height="22" alt="" /></p>
<h2 align="center">Desktop</h2>

<details>
<summary><strong>Build the Windows NSIS installer</strong></summary>
<br/>

```bash
npm install
npm run build
cd desktop/electron
node scripts/icon.mjs
npx electron-builder --win nsis --x64 --publish never
```

Output: `desktop/electron/dist/KibotAI Setup 0.1.0.exe` (gitignored). The boot chain (`prepare-data.mjs`, `migrate-sqlite.mjs`, `schema.sql`, and the other shell files) is packed into `resources/app.asar`.

```bash
node desktop/electron/scripts/check-boot-pack.mjs --asar desktop/electron/dist/win-unpacked/resources/app.asar
```

That command fails if a boot file is missing.

| Platform | Data folder |
| --- | --- |
| Windows | `%APPDATA%\KibotAI` |
| macOS | `~/Library/Application Support/KibotAI` |
| Linux | `$XDG_DATA_HOME/KibotAI` |

The app signs in the local owner by itself and opens the workspace, not the marketing page. The login screen is still there for another account, with Remember me.

Longer notes: [docs/DESKTOP.md](docs/DESKTOP.md).

</details>

<p align="center">
  <img src="docs/assets/divider.svg" alt="" width="100%" />
</p>

<p align="center"><img src="docs/assets/mark.svg" width="22" height="22" alt="" /></p>
<h2 align="center">Render and Neon</h2>

<details>
<summary><strong>Hosted deploy</strong> — Render web service + Neon Postgres</summary>
<br/>

The longer guide is [docs/DEPLOY_RENDER.md](docs/DEPLOY_RENDER.md). Short version:

1. Create a Neon project. Copy the pooled URL (`DATABASE_URL`) and the direct URL (`DIRECT_URL`).
2. Push this repo somewhere Render can read it. New Blueprint from `render.yaml`.
3. Set `HOSTED=true`, both Neon URLs, and secrets of at least 32 characters. Do not use the demo password.
4. Build: `npm install && node scripts/select-db.mjs && npx prisma generate && npx prisma migrate deploy && npx next build`.
5. Start: `node scripts/start.mjs`. Health check: `GET /api/health`.

Signup stays closed until `SIGNUP_ENABLED=true`. Create the first account at `/signup`, then set that flag back to `false` if you do not want a public form.

</details>

<p align="center">
  <img src="docs/assets/divider.svg" alt="" width="100%" />
</p>

<p align="center"><img src="docs/assets/mark.svg" width="22" height="22" alt="" /></p>
<h2 align="center">Environment</h2>

<details>
<summary><strong>Environment variables</strong> — copy <code>.env.example</code>, do not commit <code>.env</code></summary>
<br/>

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
| `SIGNUP_ENABLED` | `true` opens `/signup` on a hosted deploy. Blueprint default is `false`. |
| `KIBOTAI_DESKTOP` | Set by the Electron shell. Do not set this for the website. |
| `KIBOTAI_UPDATE_URL` | Optional generic update feed. Unset means the desktop app does not check for updates. |

**API keys:** Settings → API keys. A key is stored only after the provider accepts it. The database holds ciphertext. The UI shows the provider and the last four characters.

Chat, agents, and compare need a chat model. Images need an image model. Slides and websites draft locally with no key. Search uses Perplexity or Gemini when those keys exist.

</details>

<p align="center">
  <img src="docs/assets/divider.svg" alt="" width="100%" />
</p>

<p align="center"><img src="docs/assets/mark.svg" width="22" height="22" alt="" /></p>
<h2 align="center">Troubleshooting</h2>

<details>
<summary>The desktop app used to open my chats, and now it asks me to sign in.</summary>

Install 0.1.0 or later over the old app. Boot signs in the oldest user in `kibotai.db` and opens `/home`. A server error does not clear that session. Remember me on the login screen keeps other accounts on this device without saving a password.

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

<details>
<summary>Login on the landing page did nothing.</summary>

`Login →` is a real `/login` link. If you already have a session it goes to `/home`, never back to the marketing page. The desktop app auto-signs in the local owner and opens the workspace.

</details>

<p align="center">
  <img src="docs/assets/divider.svg" alt="" width="100%" />
</p>

<p align="center"><img src="docs/assets/mark.svg" width="22" height="22" alt="" /></p>
<h2 align="center">Tests</h2>

```bash
npm test
```

The suite does not call provider APIs. `tests/live/providers.live.test.ts` is skipped unless `LIVE_PROVIDERS=1`. Desktop upgrade tests replay older `schema.sql` files and then create a message and open the chat. `tests/desktop-pack.test.ts` fails if a boot import is left out of the electron-builder file list. `tests/auth-navigation.test.ts` checks that Login never returns to the landing page.

<p align="center">
  <img src="docs/assets/divider.svg" alt="" width="100%" />
</p>

<p align="center"><img src="docs/assets/mark.svg" width="22" height="22" alt="" /></p>
<h2 align="center">Contributing</h2>

See [CONTRIBUTING.md](CONTRIBUTING.md). Open an issue or a pull request. Do not commit `.env`, database files, or the installer exe.

<details>
<summary><strong>Security</strong> — how secrets are handled</summary>
<br/>

- Provider keys are encrypted with `ENCRYPTION_SECRET` before they are written.
- Session cookies are httpOnly. Remember me stores a signed account token in an httpOnly cookie, plus the name and email in the browser. Passwords are not stored in that list.
- The desktop session cookie is not marked Secure, because the shell talks to `http://127.0.0.1`.
- Report a vulnerability privately to the maintainers. Please do not open a public issue with a key or a session token in it.

</details>

<details>
<summary><strong>Roadmap</strong></summary>
<br/>

- Signed Windows builds so SmartScreen can quiet down.
- A published update URL, still off until `KIBOTAI_UPDATE_URL` is set.
- Richer PDF import for compressed text streams.
- Provider-native image edits. Today’s pixel edits are local.

</details>

<p align="center">
  <img src="docs/assets/divider.svg" alt="" width="100%" />
</p>

<p align="center"><img src="docs/assets/mark.svg" width="22" height="22" alt="" /></p>
<h2 align="center">License</h2>

<p align="center">
  <a href="LICENSE">MIT</a> · Copyright 2026 Abhishek Mishra
</p>

<p align="center">
  <img src="docs/assets/footer-wave.svg" alt="" width="100%" />
</p>

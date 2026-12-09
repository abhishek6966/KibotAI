# Run KibotAI on Windows

KibotAI is a local Next.js app. The demo account and SQLite database are created on this machine. No cloud computer is required.

## 1. Install Node.js 22

1. Download the Windows installer for Node.js 22 LTS from [https://nodejs.org](https://nodejs.org).
2. Run the installer. Leave "Add to PATH" checked.
3. Open a new PowerShell window and check:

```powershell
node -v
npm -v
```

`node -v` must print `v22.x`. If it prints an older version, close every terminal and install 22 again.

## 2. Unzip

Unzip `kibotai-handover.zip` to a folder whose path has no spaces if you can, for example `C:\kibotai`. Open PowerShell in that folder. You should see `package.json`, `RUN.md`, and `prisma`.

## 3. Install dependencies

```powershell
npm install
```

`postinstall` writes a local `.env` if one is missing and runs `prisma generate`. If `npm install` fails on a native module, install the "Desktop development with C++" workload only if the error names a compiler. Prisma's query engine usually downloads without that.

## 4. Database

The default database is SQLite at `data\kibotai.db`. Create the tables and the demo user:

```powershell
npx prisma generate
npx prisma db push
npx prisma db seed
```

`npm run dev` also runs generate, db push, and seed before the server starts (`predev`). Run the three commands above yourself if you only want the database.

Use the Prisma binary from this project (`npx prisma` after `npm install`, which resolves to Prisma 6). Do not install Prisma 7 or 8 globally for this repo.

## 5. Start the app

```powershell
npm run dev
```

Wait until the terminal prints a local URL. Open [http://127.0.0.1:47231](http://127.0.0.1:47231).

The port is 47231, not 3000. The server binds to all interfaces (`0.0.0.0`) so other devices on the LAN can reach it, but the usual address on this PC is `127.0.0.1`.

## 6. Demo login

| Field | Value |
| --- | --- |
| Email | `maya@kibotai.app` |
| Password | `kibotai-demo` |

Sign in at [http://127.0.0.1:47231/login](http://127.0.0.1:47231/login). The home chat, studios, and the agent rail on the right use this account. Seeded agents include Ada and Juniper.

## 7. Add a model key

1. Open [http://127.0.0.1:47231/settings/keys](http://127.0.0.1:47231/settings/keys).
2. Paste the whole key. KibotAI names the provider from the prefix before it saves.
3. Click **Save key**. The full key is encrypted and is not shown again. You only see a short hint.

| Key shape | Provider | Where to create it |
| --- | --- | --- |
| Starts with `AQ.` or `AIza` | Google Gemini | [https://aistudio.google.com/apikey](https://aistudio.google.com/apikey) |
| Starts with `hf_` | Hugging Face | [https://huggingface.co/settings/tokens](https://huggingface.co/settings/tokens). Chat uses the Inference Providers router at `https://router.huggingface.co/v1`. |
| Starts with `nvapi-` | NVIDIA NIM | [https://build.nvidia.com](https://build.nvidia.com). Base URL `https://integrate.api.nvidia.com/v1`. |
| Starts with `AKIA` | AWS Bedrock | IAM access key. Also fill in the secret access key and region (for example `us-east-1`). |
| You pick Azure | Azure OpenAI | Paste the key and the `https://….openai.azure.com` endpoint. |
| JSON with `"type": "service_account"` | Google Vertex | Paste the service-account JSON. |
| Starts with `sk-` and is not `sk-proj-`, `sk-ant-`, or `sk-or-` | Ambiguous | A provider picker opens. Choose the service that issued the key. Do not expect KibotAI to guess. |

The model browser is [http://127.0.0.1:47231/settings/models](http://127.0.0.1:47231/settings/models). It lists the public OpenRouter catalog and the Hugging Face router list even before you add a key. Rows without a matching key say **Needs key**. Northstar only routes models whose provider key is saved.

When chat has no image model, it asks before using a local Python script to make a simple, stylized PNG. This fallback requires Python 3 on `PATH` and uses only the Python standard library.

A rejected key shows a card with the provider name, what failed, how to fix it, and a link to that provider's key page. It does not show the raw JSON body.

## 8. Make a deck

1. Open [http://127.0.0.1:47231/slides](http://127.0.0.1:47231/slides).
2. Describe the presentation and click **Draft outline**.
3. The editor opens at `/slides/<id>`. Export PPTX from the header link `/api/decks/<id>/pptx`.

The agency presentation engine (locked layouts, theme switch without a model call, deck-chat "new deck" intent) is not finished. See `docs/PRESENTATION_ENGINE_SPEC.md` and `HANDOVER.md`.

## 9. Electron desktop

From the same folder, after `npm install`:

```powershell
npm --prefix desktop/electron install
npm run desktop:dev
```

Packaging (Windows NSIS `.exe` and MSI) must be run on Windows:

```powershell
npm run desktop:build:win
```

Installers are written under `desktop\electron\dist`. Details, tray behavior, and code-signing placeholders are in `docs/DESKTOP.md`.

## 10. Tests

```powershell
npm test
npm run typecheck
npm run e2e
```

`npm test` is Vitest. Playwright uses the running app and system Chrome when `e2e` is configured that way. See `HANDOVER.md`.

## Troubleshooting

| What you see | What to do |
| --- | --- |
| `node` is not recognized | Reopen PowerShell after installing Node 22, or repair the installer with Add to PATH. |
| Port 47231 already in use | Stop the other `node` process, or close the previous `npm run dev` window. |
| Prisma "Environment variable not found: DATABASE_URL" | Run `npm install` again so `scripts/ensure-env.mjs` can write `.env`, or copy `.env.example` to `.env`. |
| `ENCRYPTION_SECRET must be at least 32 characters` | Put a 32+ character secret in `.env`. Do not commit `.env`. |
| Login says the email or password is wrong | Run `npx prisma db seed` again. Use `maya@kibotai.app` / `kibotai-demo`. |
| Settings says the key was rejected | The prefix was recognized but the provider returned 401 or 403. Create a new key and paste the entire value. For `sk-` keys, pick the provider in the list. |
| `npx prisma` tries to use Prisma 7 | Delete a global prisma install and run `npx prisma` inside this folder so npm uses `node_modules`. |
| `npm run build` then the dev server 500s | `next build` replaces `.next`. Stop the dev server first, or start `npm run dev` again after the build. |
| Blank page on `localhost:3000` | The app is on port 47231. |
| Agent says the message could not be saved | Restart `npm run dev` so Prisma Client matches `prisma/schema.prisma` (`npx prisma generate`). |
| Windows installer build fails on NSIS | Build on Windows. This repo's Linux agents cannot run the 32-bit NSIS/WiX tools. `docs/DESKTOP.md` explains signing. |

Do not commit `.env`, `data\kibotai.db`, or `node_modules`.

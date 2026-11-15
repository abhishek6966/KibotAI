# KibotAI

KibotAI is a multi-model workspace. You bring provider keys. KibotAI detects the provider, stores the key encrypted, lists the real models that key can call, and routes each task with **Northstar**.

Rename the product in `lib/brand.ts`.

## Run on Windows

Use Node.js 22. From PowerShell or Command Prompt, in this folder:

```bat
npm install
npm run dev
```

`npm` runs the same `predev` script on Windows. It writes `.env` if needed, creates `data\kibotai.db`, and seeds the demo user. Open http://127.0.0.1:47231 . Sign in with `maya@kibotai.app` / `kibotai-demo`.

Do not install a second gateway. The app talks to providers from Next.js route handlers.

## Run

Sign in with the seeded account printed on the login screen (`maya@kibotai.app` / `kibotai-demo` unless you changed `.env`).

```bash
npm test
npm run typecheck
npm run lint
```

## Environment

| Name | Purpose |
| --- | --- |
| `DATABASE_URL` | SQLite file, default `file:../data/kibotai.db`. If `data/vela.db` already exists and `kibotai.db` does not, the first `npm run dev` copies it. |
| `AUTH_SECRET` | Signs the session cookie. At least 32 characters. |
| `ENCRYPTION_SECRET` | AES-256-GCM key for provider secrets. At least 32 characters. |
| `DEMO_EMAIL` / `DEMO_PASSWORD` | Seeded local account. |

Keys are encrypted before they are written. API responses only include the provider and the last four characters. They are redacted from error text.

## Key detection

| Shape | Provider |
| --- | --- |
| `sk-ant-` | Anthropic |
| `sk-or-` | OpenRouter |
| `gsk_` | Groq |
| `xai-` | xAI |
| `AIza` | Google Gemini |
| `pplx-` | Perplexity |
| `r8_` | Replicate |
| `sk-proj-` | OpenAI |
| `fal-` or `uuid:secret` | Fal |
| other `sk-` | Probed against OpenAI, DeepSeek, Together, Mistral, Groq |

A key is only stored after a live models (or account) call succeeds. Model names in the picker are those returned by the provider. The marketing marquee uses the public OpenRouter catalog and is empty if that catalog cannot be fetched. Chip labels drop the provider prefix and tags such as `(batch)` or `(free)`, and the same cleaned name is shown once.

Provider marks on those chips come from [@lobehub/icons](https://github.com/lobehub/lobe-icons) v6.15.0 (MIT). A provider with no icon in that set uses a neutral letter.

## What needs which key

Chat, compare, debate, documents, and agent replies need a chat model. Images need an image model (OpenAI, Gemini, Fal, Together, Replicate). Video needs a video model such as Gemini Veo or OpenAI Sora; otherwise Video Studio explains that. Slides and websites can draft locally with no key, and use a model when one is connected. Web search uses Perplexity or Gemini. Deep research falls back to public web pages.

Connectors, phone calls, and meeting bots are separate from model keys. They stay off until the server has the matching variable (`GOOGLE_CLIENT_ID`, `SLACK_CLIENT_ID`, `GITHUB_CLIENT_ID`, `TWILIO_AUTH_TOKEN`, `MEETING_BOT_KEY`, and the others in `docs/ASSISTANT.md`). Grants are per agent in Settings → Connectors. Email and Slack stay drafts until Send. Agents use the local PC through the Desktop Helper.

## Agent coordination

Agent-panel runs use the configured Northstar model chain for a bounded Supervisor, Planner, Researcher / Analyst-Coder, Verifier-Critic, and Synthesizer workflow. Results and safe tool errors feed back into the loop; the plan, role activity, agent-to-agent handoffs, approvals, and saved trace are shown in the panel. When the user selects collaborators, they work sequentially: each receives the completed handoff, and an exclusive per-agent run lock prevents overlapping assignments from the panel, Team page, or routine worker.

Agents can search bounded excerpts from the signed-in user's saved conversations, agents and memories, projects/files, documents, decks, websites, routines, facts, skills, jobs, library, and team runs. They can create or edit supported workspace content and delete supported records. Changes ask for approval by default; users can pre-approve management actions, while deletion has a separate permission. Ownership is checked again when an approved action executes. Credentials, account security, billing, other users' data, secret files, arbitrary filesystem access, and unrestricted terminal execution are not exposed through these tools.

Runs are capped at 10 minutes, 100,000 measured/estimated tokens, and a shared 40-tool-call budget; individual agent steps also have an action limit. These limits bound usage but are not a per-run dollar-cost guarantee. Routines keep their existing execution path and do not use the full coordinator or workspace approval flow. The Verifier's status is an AI consistency check, not deterministic proof; run resumption and per-step retry UI are not implemented. See [docs/AGENT-INTEGRATION-NOTES.md](./docs/AGENT-INTEGRATION-NOTES.md).

## Architecture

- Next.js App Router route handlers are the gateway. Adapters cover OpenAI-compatible providers, Anthropic, and Gemini.
- Streams are forwarded as server-sent events without waiting for the full completion. Compare fans out in parallel. A failed model is retried once, then the next saved model for that job is tried.
- Northstar classifies the prompt and prefers a fast model for short chat. Anthropic requests mark the system prefix for prompt caching. The system prompt stays short; skill packs load only when the wording matches.
- Every message is stored. After a chat grows, older turns are folded into tiered summaries (recent turns stay verbatim, and a matching older range can be restored). Full text remains searchable.
- A worker in `instrumentation.ts` runs due agent routines.
- SQLite via Prisma. Sessions are HTTP-only cookies. Passwords are bcrypt hashes.

## Optional pieces not in this build

MuJoCo’s WebAssembly build is not loaded. A physics simulation would be a separate lazy route, and it was left out so the studios could ship. A Rust streaming sidecar (Topcoat or otherwise) was not added; the TypeScript gateway is the default and the one the app calls.

## Desktop app

Electron packages KibotAI for Windows (NSIS and MSI), macOS (dmg), and Linux (AppImage). The installer starts the Next.js server, stores the database under the user data folder, and keeps agents running from the tray. See `docs/DESKTOP.md`.

```bash
npm run desktop:dev
npm run desktop:build:win
```

Sign in with `maya@kibotai.app` / `kibotai-demo`. Details, signing, and auto-update are in `docs/DESKTOP.md`.

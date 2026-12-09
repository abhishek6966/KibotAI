# Routes and API

Auth is the `kibotai_session` JWT cookie (`lib/auth.ts`, secret `AUTH_SECRET`). Workspace pages call `requireUser()` and redirect to `/login`. API routes call `apiUser()` and return `401 { error, code: "unauthorized" }`.

SSE routes use `sseStream` in `lib/server/http.ts`. Events are `data: <json>\n\n`.

## Pages

| Path | File | What it renders |
| --- | --- | --- |
| `/` | `app/page.tsx` | Marketing landing. Loads `loadPublicModels()` for the model marquee. |
| `/login` `/signup` | `app/login/page.tsx`, `app/signup/page.tsx` | `components/auth/auth-form.tsx`. |
| `/onboarding` | `app/onboarding/page.tsx` | Paste-a-key screen. Uses `detectPrefix`. |
| `/design` | `app/design/page.tsx` | Design-system gallery. Not linked from the product nav. |
| `/home` | `app/(workspace)/home/page.tsx` | `HomeChat`. |
| `/chat/:id` | `app/(workspace)/chat/[id]/page.tsx` | `ChatThread` with messages from Prisma. |
| `/slides` | `app/(workspace)/slides/page.tsx` | `SlidesHome`. |
| `/slides/:id` | `app/(workspace)/slides/[id]/page.tsx` | `DeckEditor`. |
| `/images` `/images/:id` `/images/:id/edit` | matching pages | `ImageStudio`, detail, `image-editor.tsx`. |
| `/videos` `/videos/:id` | matching pages | `VideoStudio`, `video-editor.tsx`. |
| `/websites` `/websites/:id` | matching pages | `WebsiteHome` / builder. |
| `/documents` `/documents/:id` | matching pages | Doc list and editor. |
| `/sheets` | `app/(workspace)/sheets/page.tsx` | Grid. Not a full studio editor. |
| `/research` | `app/(workspace)/research/page.tsx` | Research prompt. |
| `/simulate` | `app/(workspace)/simulate/page.tsx` | MuJoCo stage. Physics runs in `/api/simulate`. |
| `/compare` `/compare/:id` | matching pages | `CompareView`. |
| `/agents/new` `/agents/:id` | matching pages | `AgentWizard`, agent detail. |
| `/team` | `app/(workspace)/team/page.tsx` | Checkbox team run, not a group room. |
| `/experts` `/projects` `/projects/:id` `/library` `/search` `/assistant` | matching pages | Lists and desks. |
| `/settings` `/settings/:tab` | `app/(workspace)/settings/[[...tab]]/page.tsx` | Tabs: profile, keys, models, usage, appearance, skills, permissions, connectors, desktop. |
| `/preview/:id/…` | `app/preview/[id]/[[...path]]/route.ts` | Serves a built site if `awake`. |
| `/s/:slug/…` | `app/s/[slug]/[[...path]]/route.ts` | Published site. |

The shell (`components/shell/shell.tsx`) wraps workspace routes and mounts `AgentDock` on the right.

## API

Shapes below are the happy path. Errors are `{ error: string, code?: string }` unless noted. `fail()` in `lib/server/http.ts` redacts secrets but can still leak a Prisma message; agent chat maps that through `explainSendFailure`.

### Auth and profile

- `POST /api/auth/login` body `{ email, password }` → `{ user }` and sets `kibotai_session`. 401 if wrong.
- `POST /api/auth/signup` body `{ name, email, password }` password min 8 → user. 400 if email taken.
- `POST /api/auth/logout` clears the cookie.
- `GET /api/profile` → `{ user: { id, email, name, plan, allowance, usedTokens, onboarded } }`.
- `PATCH /api/profile` body `{ name?, onboarded?, currentPassword?, nextPassword? }`.

### Keys, models, catalog

- `GET /api/keys` → `{ keys: [{ id, provider, label, hint, status, lastChecked }] }`. Never returns ciphertext.
- `POST /api/keys` body `{ key, label?, provider?, baseUrl?, region?, secret?, probeLikely? }`.
  - 200 `{ provider, label, hint, modelCount, models, assignments }`.
  - 409 `{ code: "choose_provider", error, providers: [{ id, label, keyPage }] }` when the prefix is ambiguous and `provider` was omitted.
  - 4xx `{ code: "invalid_key", error, title, detail, fix, href, provider }` from `keyErrorCard`. No raw provider JSON.
- `DELETE /api/keys/:id` removes that user's key.
- `GET /api/models` → `{ models: [{ ref, provider, modelId, name, capabilities, speed, cost, context }], assignments }`. Only cached models from saved keys.
- `PUT /api/models` body `{ useCase, modelRef }` where `useCase` is one of chat, code, research, images, video, slides, websites, documents, agents. `modelRef` is `auto` or `provider:modelId`.
- `GET /api/catalog` → `{ models: [{ ref, name, provider, context, capabilities, needsKey, source }], counts: { openrouter, huggingface, connected } }`. `source` is `openrouter`, `huggingface`, or `connected`.

### Chat and files

- `POST /api/chat` SSE. Body `{ conversationId?, content, modelRef?, replyToId?, quote?, attachments?: [{ name, mime, data }] }`.
  - Events: `ready`, `delta`, `image`, `file`, `model`, `skills`, `fallback`, `status`, `done { conversationId, userMessageId?, assistantMessageId?, provider?, modelId }`, `error`.
  - `quote` is focused context via `focusUserContent` (`lib/chat/reply.ts`). It is not a replacement for the user's new sentence.
  - File intents (`build doc file for it`, pdf, xlsx, pptx) are intercepted in `app/api/chat/route.ts` by `resolveChatFile`. Referential requests use the previous assistant text. A refusal string never becomes the file.
- `POST /api/files` body `{ content, format: docx|pdf|xlsx|pptx, title? }` → `{ name, href, mime }`.
- `POST /api/messages/:id/reactions` body `{ emoji }` emoji must be in `REACTION_EMOJIS` → `{ reactions: string[] }`.
- `GET /api/media/:id` downloads a library file. Accepts library id or `refId`.

### Compare

- `POST /api/compare` SSE. Body `{ conversationId?, content, modelRefs: string[], debate?, quote? }`.
- `POST /api/compare/consensus` body `{ prompt, columns: [{ name, text }] }` → `{ text }`.

### Decks, docs, sheets, images, video, sites

- `POST /api/decks` body `{ prompt, count?, tone?, theme?, size? }` → `{ id, title, designed, skills }`. Uses the presentation pipeline with local fallback.
- `GET /api/decks/:id` → deck row plus stored outline/design data.
- `PATCH /api/decks/:id` accepts `{ designed?, outline?, theme?, size?, title? }`; `designed` is sanitized before storage, while legacy `outline` arrays remain supported.
- `GET /api/decks/:id/pptx` and `/pdf` attachment bytes.
- `POST /api/decks/:id/build` SSE speaker-note fill and designed-deck persistence.
- `POST /api/documents` creates a markdown doc. `GET /api/documents/:id?format=docx` exports.
- `POST /api/sheets` body `{ rows, note }` → xlsx library item.
- `POST /api/images` body `{ prompt, ratio, count }`. Header `x-kibotai-mock: 1` returns a mock image for tests.
- `POST /api/images/edit` edit/inpaint.
- `POST /api/videos` and `POST /api/videos/export`.
- `POST /api/websites` body `{ brief }` → `{ id }` status clarifying.
- `PATCH /api/websites/:id` answers, awake, files.
- `POST /api/websites/:id/build` generates files.
- `GET /api/websites/:id/zip` site zip.

### Agents

- `GET /api/agents` → `{ templates, agents: [{ id, name, description, instructions, modelRef, tools, permissions, mascot, templateKey, memories, routines }] }`.
- `POST /api/agents` body `{ templateKey?, name?, description?, instructions?, modelRef?, tools?, mascot? }` → `{ id }`. Does not yet accept skills, routines, or a memory on/off flag as first-class fields.
- `GET /api/agents/:id` one agent. `PATCH` supports `{ revoke, revokeAll, memory, … }`. Revoke writes `AgentAudit`.
- `DELETE /api/agents/:id`.
- `GET /api/agents/:id/thread` → `{ conversationId, messages: [{ id, role, content, quote, replyToId, reactions }] }` for the latest `kind: "agent"` conversation of that agent. This is how the dock separates Ada and Juniper.
- `POST /api/agents/:id/chat` SSE. Body `{ content, conversationId?, quote? }`.
  - Creates a conversation with `agentId` when `conversationId` is omitted. The dock must send the id from `ready` or the next message starts a new conversation.
  - Events: `ready { conversationId }`, `ack`, `skills`, `status`, `delta`, `delegation`, `done`, `error`.
  - No model: SSE 200 with text "This agent needs a chat model…", not an HTTP error.
  - Thrown Prisma/provider errors: HTTP 500 `{ error, title, detail, code }` from `explainSendFailure` (`lib/agents/send-error.ts`).
  - **Gap:** "build me a presentation on X" is not intercepted. It goes to the model. Ada's tools are `search`, `document`, `delegate` only, so the slides tool does not run.

### Team, research, search, terminal, desktop, simulate

- `POST /api/team` SSE body `{ goal, agentIds: string[] }`. Events `agent { agentId, name, state, text }` and `done { result }`.
- `POST /api/research`.
- `GET /api/search?q=` full-text over `search_fts` when present.
- `POST /api/terminal` runs an approved command. Policy in `lib/terminal/policy.ts`.
- `POST /api/desktop` helper actions. Approval required for writes and commands.
- `POST /api/simulate` body scene id. Server imports `@mujoco/mujoco` (WASM). Client must not import it (Turbopack breaks on `createRequire`).

### Connectors and OAuth

- `GET /api/connectors?agentId=` grants plus catalog.
- `POST /api/connectors` body `{ agentId?, connectorId, decision, url?, header? }`.
- `POST /api/connectors/setup` saves OAuth client id and encrypted client secret.
- `POST /api/connectors/mcp` calls MCP `tools/list`.
- `GET /api/oauth/start?connector=` redirects to the provider with PKCE S256.
- `GET /api/oauth/callback` exchanges the code, encrypts tokens.
- `POST /api/oauth/revoke` and `POST /api/oauth/test`.

### Library, audit, health

- `GET /api/library`, `POST /api/library`, `DELETE /api/library/:id`.
- `GET /api/audit` → `{ entries }` from `AgentAudit`.
- `GET /api/health` liveness.

### Assistant

- `POST /api/assistant` and `POST /api/assistant/actions`. Draft cards only. Nothing is auto-sent. See `docs/ASSISTANT.md`.

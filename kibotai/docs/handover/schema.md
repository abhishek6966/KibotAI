# Prisma schema

SQLite via `DATABASE_URL`, default `file:../data/kibotai.db` (resolved from the `prisma/` folder, so the file is `data/kibotai.db` at the repo root). Client is Prisma 6.19 (`package.json`). Do not use a floating Prisma 7/8 CLI.

Encryption of keys, OAuth client secrets, OAuth tokens, and vault assets uses AES-256-GCM in `lib/crypto.ts`. The scrypt salt is the literal `vela-key-v1`. **Do not change the salt.** Existing ciphertext will not decrypt.

`npx prisma db push` will try to drop the FTS5 shadow tables (`search_fts*`) because they are not in this schema. They are created at runtime by `ensureSearch()` in `lib/server/memory.ts`. Do not pass `--accept-data-loss` on a database you care about. Add columns with `ALTER TABLE` if push refuses.

## Models

### User

Account. `email` unique. `passwordHash` is bcrypt. `plan` and `allowance` are local token accounting, not a bill. `onboarded` flips true after the first saved key or when onboarding is skipped.

Relations: keys, cached models, assignments, conversations, agents, projects, library items, usage, websites, decks, documents, routines, team runs, user facts, search docs, skills, jobs, worker nodes, vault assets, agent messages, connector grants, OAuth apps, OAuth tokens.

### ApiKey

One row per `(userId, provider)`. `ciphertext` is the encrypted key, or a JSON envelope `{ v:1, key, baseUrl?, region?, secret? }` from `packCredential` when the provider needs an endpoint or AWS secret. `hint` is the last four characters, or an email suffix for a service-account JSON. `status` is `active` or otherwise ignored by `loadKeys`.

### CachedModel

Models returned by the provider at key-save time. `capabilities` is a JSON array. Unique on `(userId, provider, modelId)`. Northstar reads these rows, not the public catalog.

### ModelAssignment

One locked or automatic model per `(userId, useCase)`. `modelRef` is `auto` or `provider:modelId`.

### Conversation

A chat, compare, or agent thread. `kind` is `chat`, `compare`, `debate`, or `agent`. `agentId` is set for agent dock threads and is **not** a foreign key. `modelSet` is JSON. `summary` / `summaryCount` store the folded memory (`lib/memory/fold.ts`).

### Message

`role` is `user` or `assistant`. `turnId` groups the user message with the assistant reply. `attachmentsJson` is a JSON array of file or image descriptors (the agent route sometimes stores an object; treat both). `replyToId` and `quote` are the reply feature. `reactions` is a JSON string array of emoji. The dock only persists a reaction when the message id is a real database id (not a `u-` / `a-` / `e-` temporary id).

### UserFact

Facts extracted from the user's own words (`extractFacts`). Shared across the user's chats, not per agent.

### SearchDoc

Indexed text for memory search. The FTS5 table `search_fts` mirrors it.

### Agent

`instructions` is the system prompt. `tools` is a JSON array of `search | document | image | slides | website | delegate`. `permissionsJson` is a map of permission key → `allow | ask | deny`. `mascot` is JSON (`MascotConfig` in `lib/mascot.ts`). `templateKey` is optional. There is no `skills` column and no memory on/off flag.

Relations: `Memory[]`, `Routine[]`, `AgentJournal[]`, `Job[]`.

### AgentJournal

Append-only notes for an agent. Not shown as the dock transcript.

### Skill

User-owned reusable text. Unique `(userId, name)`. The settings skills panel edits these. They are not yet auto-loaded as the presentation-designer skill.

### Memory

Per-agent string facts. This is the per-agent memory store. Settings does not yet expose edit/delete for every agent in one screen; the agent GET returns the latest eight.

### Routine

`cron` plus `prompt`. `enabled`, `trigger` (`cron` or an event name), `quiet` (stay silent if nothing changed), `watch`, `fingerprint`, `historyJson`. `lib/cron.ts` and `lib/worker.ts` decide when to run. A full "every Monday 9am" UI that the user can pause and delete is only partly wired (routines are returned on `GET /api/agents`).

### Job / WorkerNode

Background job queue fields exist (`state`, `progress`, `result`, `attempts`). The dock does not yet enqueue long work here when the panel closes. `lib/agents/workers.ts` has a small state machine.

### VaultAsset

Encrypted payment or secret material. `name` and `hint` only may be shown to the model. Never put `ciphertext` in a prompt.

### AgentMessage

A row `{ fromName, toName, kind, body }`. The group-room UI does not render this table yet. Handoffs today are in-memory `Delegation` objects inside `runAgentTurn`.

### AgentAudit

`agentName`, `action`, `decision`, `detail`. Written when a permission is revoked and when a connector grant changes. `GET /api/audit` lists them. The permissions matrix reads this.

### OAuthApp / OAuthToken

`OAuthApp.secretCipher` is the user's OAuth client secret. `OAuthToken.accessCipher` and `refreshCipher` are the tokens. Unique per user and provider (app) or connector (token).

### ConnectorGrant

`(userId, agentId, connectorId)` → `allow | deny`. Empty `agentId` means all agents. `configJson` holds MCP URL or header ciphertext.

### Project / ProjectFile

`agentIds` and `rootPath` are strings. `rootPath` is a local folder. The helper must approve any write. `ProjectFile.content` is in-database, not a silent disk write.

### LibraryItem

Points at chats, images, decks, docs, sites. `href` is the in-app URL. `metaJson` can include `{ path, mime, name }` for `/api/media/:id`.

### UsageEvent

Local token counts per provider call. Not an invoice.

### Website

`filesJson` is `{ "index.html": "...", "styles.css": "..." }`. `status` moves `clarifying` → `ready`. `published` exposes `/s/:slug`. `awake` gates `/preview/:id`. `hideBadge` exists because generated sites must not show a "Made with KibotAI" badge.

### Deck

`outlineJson` may be a legacy array of `{ id, title, bullets, notes, elements?, … }` or a designed-deck document containing theme, tier, sources, and locked-layout slides. The slide page restores legacy arrays through the engine fallback before rendering and saving them. New decks use one of the ten engine theme ids. Older rows may still have `theme: "None"` and are normalized to Linen by the engine. `status` is `outline`, `building`, or `ready`.

### Document

`markdown` is the source. Export builds docx/pdf on demand.

### TeamRun

One goal, JSON `agentIds`, `feedJson`, `result`. The team page does not reload history from this table after refresh.

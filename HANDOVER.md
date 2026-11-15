# KibotAI handover

This file is the map for an agent or developer who has no prior chat. Read it, then the linked docs. Do not start the image editor until the priority items in `docs/handover/backlog.md` are done.

| Doc | What it holds |
| --- | --- |
| `RUN.md` | Windows install, dev server, demo login, keys, Electron. |
| `docs/handover/routes.md` | Every page and API route, methods, body, response. |
| `docs/handover/schema.md` | Prisma models and relations. |
| `docs/handover/providers.md` | Key detection, catalog, Northstar, SSE fallback. |
| `docs/handover/oauth-desktop.md` | OAuth PKCE, MCP, Electron, helper approvals. |
| `docs/handover/studios.md` | Slides, sites, images, video, docs, MuJoCo, known editor bugs. |
| `docs/handover/agents.md` | Dock threads, wizard, runtime as it exists today. |
| `docs/handover/backlog.md` | Remaining work with acceptance, files, approach, tests. |
| `docs/PRESENTATION_ENGINE_SPEC.md` | Full presentation spec. The original `uploads/presentation-engine-spec.md` was **not in the repo**. |
| `docs/PRESENTATION_DESIGNER.md` | Designer skill steps. Prompt text is `lib/slides/engine/skill.ts`. |
| `docs/DESKTOP.md` | Installers, tray, signing. |
| `docs/ASSISTANT.md` | Draft-only assistant actions. |
| `docs/LOGOS.md` | Icon licenses. |
| `docs/SKILLS_APPLIED.md` | Distilled skills, not verbatim upstream text. |

Latest committed feature SHA at the time this handover was written is recorded in git log. The handover commit adds these docs and any WIP that still typechecks.

## Standing rules

These came from the product owner. Keep them.

- Northstar is the router name. Do not rename it in the UI.
- Do not invent model ids or statistics. Unknown numbers are `[placeholder]` or a cited source.
- Do not invent a "Made with KibotAI" badge on generated sites. `Website.hideBadge` exists so the badge stays off.
- Cloud computer is cancelled. No Docker, Fly, E2B, or Modal. Agents use this PC only through the Desktop Helper.
- Never write, delete, or send local files, terminal commands, Chrome URLs, email, or chat messages without an explicit approval. Drafts first.
- Permissions are revocable per agent. A deny stays until the user grants it again. The helper still blocks system paths.
- Payment and vault secrets stay encrypted. The model may see a name, never the ciphertext.
- Provider keys are encrypted with AES-256-GCM. The scrypt salt in `lib/crypto.ts` is `vela-key-v1`. Do not change it or old keys will not decrypt.
- Never return a full API key, OAuth token, or client secret in a JSON response or a log line. `lib/redact.ts` strips common key shapes including `AQ.`.
- UI uses the design system in `components/ui` and tokens in `app/globals.css`. Check new screens against `/design`.
- Brand surfaces: page `#F9FAFB`, sidebar `#F3F4F6`, line `#E5E7EB`, charcoal primary buttons, emerald `#10B981`, amber `#F59E0B`. Font is Geist (see `app/layout.tsx`).
- Session cookie name is `kibotai_session`. Theme localStorage key is `kibotai-theme`, with a read fallback to `vela-theme`.
- Database URL is `file:../data/kibotai.db`. Use Prisma 6.19 from `node_modules` (`npx prisma` inside the repo). Do not `npx prisma@latest`.
- `npm run dev` serves `http://127.0.0.1:47231`. `next build` replaces `.next` and breaks a running dev server. Stop dev first, or start dev again after the build.
- Do not commit `.env`, `data/`, `node_modules`, `.next`, `desktop/electron/dist`, `test-results`, or `playwright-report`.
- Demo login is `maya@kibotai.app` / `kibotai-demo`, seeded by `prisma/seed.ts`.
- Messages that would send mail or post to Slack are drafts with Send / Edit / Discard. Nothing auto-sends.

## Stack

Next.js 15.5 App Router, React 19, TypeScript, Tailwind v4, Prisma 6.19 SQLite, Vitest 3, Playwright. UI primitives are Radix + CVA in `components/ui`, not a second component library. Desktop is Electron 45 + electron-builder in `desktop/electron`. MuJoCo is `@mujoco/mujoco` server-only.

`middleware.ts` sends anonymous users from workspace paths to `/login`.

## Folder map

One line per important file. Generated trees (`node_modules`, `.next`, `desktop/electron/dist`, `data/*.db`) are omitted.

### App routes

- `app/layout.tsx` — root layout, Geist, theme boot script.
- `app/globals.css` — tokens, prose, studio collage animation, focus rules.
- `app/page.tsx` — marketing page.
- `app/(workspace)/layout.tsx` — requires a user and mounts the shell.
- `app/(workspace)/home/page.tsx` — main chat home.
- `app/(workspace)/chat/[id]/page.tsx` — thread page, loads messages.
- `app/(workspace)/slides/page.tsx` — deck start.
- `app/(workspace)/slides/[id]/page.tsx` — `DeckEditor`.
- `app/(workspace)/images/page.tsx` — image start.
- `app/(workspace)/images/[id]/edit/page.tsx` — `ImageEditor` (portrait seed is `/images/seed_lib_portrait/edit`).
- `app/(workspace)/videos/page.tsx` — video start.
- `app/(workspace)/websites/page.tsx` — site start.
- `app/(workspace)/websites/[id]/page.tsx` — builder.
- `app/(workspace)/documents/page.tsx` — doc start.
- `app/(workspace)/sheets/page.tsx` — sheet grid.
- `app/(workspace)/simulate/page.tsx` — MuJoCo page.
- `app/(workspace)/agents/new/page.tsx` — wizard.
- `app/(workspace)/team/page.tsx` — one-shot team run, not a group room.
- `app/(workspace)/settings/[[...tab]]/page.tsx` — settings tabs including keys, models, permissions.
- `app/design/page.tsx` — component gallery.
- `app/api/chat/route.ts` — main SSE chat, file intercept, Northstar.
- `app/api/keys/route.ts` — save and list provider keys.
- `app/api/catalog/route.ts` — public model catalog plus connected models.
- `app/api/agents/[id]/chat/route.ts` — agent SSE. Friendly 500 via `explainSendFailure`.
- `app/api/agents/[id]/thread/route.ts` — latest conversation for one agent.
- `app/api/decks/route.ts` — creates an outline with `buildOutline` (old path).
- `app/api/oauth/start/route.ts` — PKCE redirect.
- `app/api/simulate/route.ts` — MuJoCo step on the server.
- `middleware.ts` — auth gate.

The full route table is `docs/handover/routes.md`.

### Libraries

- `lib/brand.ts` — product name KibotAI, router name Northstar.
- `lib/crypto.ts` — AES-GCM, salt `vela-key-v1`, `keyHint`.
- `lib/auth.ts` — session cookie.
- `lib/db.ts` — Prisma client singleton.
- `lib/providers/detect.ts` — prefix → provider, including `AQ.` → google.
- `lib/providers/catalog.ts` — `PROVIDERS` and `authHeaders`.
- `lib/providers/extras.ts` — Hugging Face, NVIDIA, Bedrock, Azure, Vertex, and the rest.
- `lib/providers/keys.ts` — `resolveKey`, `listModels`, `ChooseProviderError`, `keyErrorCard`.
- `lib/providers/chat.ts` — streaming chat per provider kind.
- `lib/providers/router.ts` — `classifyIntent`, `pickModel`.
- `lib/providers/classify.ts` — capability tags from model ids.
- `lib/gateway/stream-turn.ts` — fallback chain across models.
- `lib/server/store.ts` — `loadKeys`, `loadModels`, `chooseModel`.
- `lib/server/memory.ts` — system prompt, facts, FTS.
- `lib/chat/files.ts` — file intent, refusal guard, topic filename.
- `lib/chat/reply.ts` — quote focus text and reaction toggle.
- `lib/agents/dock-state.ts` — per-agent thread map, pause, reactions.
- `lib/agents/send-error.ts` — friendly failure cards.
- `lib/agents/runtime.ts` — one tool or one handoff per turn.
- `lib/agents/permissions.ts` — allow / ask / deny.
- `lib/oauth/flow.ts` — PKCE, state HMAC, token exchange.
- `lib/assistant/mcp.ts` — MCP HTTP and stdio.
- `lib/slides/outline.ts` — current filler outline and 15 legacy themes.
- `lib/slides/engine/themes.ts` — ten theme palettes used by the renderer and export.
- `lib/slides/engine/types.ts` — designed-deck document and nine locked layout ids.
- `lib/slides/engine/local.ts`, `sanitize.ts`, `pipeline.ts`, `storage.ts` — local fallback, two-pass model flow, JSON repair, validation, and persistence.
- `lib/slides/engine/skill.ts` — `PRESENTATION_DESIGNER_PROMPT`.
- `components/studios/slide-renderer.tsx` and `designed-deck-editor.tsx` — scaled renderer and locked-layout editor.
- `lib/slides/pptx.ts` — PPTX export for both legacy outlines and designed decks.
- `lib/docs/export.ts` — markdown to docx and pdf, including tables.
- `lib/terminal/policy.ts` — blocked paths and shell syntax.
- `components/agents/dock.tsx` — right rail. Threads are per agent id.
- `components/studios/designed-deck-editor.tsx` — locked-layout editor used by `/slides/:id`.
- `components/studios/deck-editor.tsx` — legacy freeform editor, no longer mounted by the deck route.
- `components/studios/image-editor.tsx` — brush bugs and the future AI panel.
- `components/studios/hero.tsx` — dark collage. Do not add a heavier black gradient.
- `components/ui/button.tsx` — button variants.
- `components/ui/bits.tsx` — Card, Field, Composer, Badge, inputs.
- `components/ui/status.tsx` — `ErrorBanner`.
- `desktop/helper.mjs` — local files, terminal, Chrome, with approval.
- `desktop/electron/main.js` — window, tray, single instance.
- `prisma/schema.prisma` — SQLite models. Explained in `docs/handover/schema.md`.
- `prisma/seed.ts` — demo user, Ada, Juniper, Harbor Goods deck, portrait library item.

## Design system

Tokens in `app/globals.css`: `--background` near `#F9FAFB`, `--sidebar` `#F3F4F6`, `--line` `#E5E7EB`, `--ink`, `--emerald` `#10B981`, `--amber` `#F59E0B`. Radius and shadow are CSS variables (`--radius-card`, `--radius-control`, `--shadow`).

Use `Button`, `Card`, `Field`, `TextInput`, `TextArea`, `Composer`, `ComposerField`, `Badge`, `Select`, `Dialog`, `Menu`, `ErrorBanner`. Do not invent a second button style. `/design` is the reference page.

Focus: inputs have no outline ring; the composer shell uses an emerald focus-within glow (`components/ui/styles.ts`). Global `:focus-visible` skips `input`, `textarea`, and `select`.

## Tests

| Command | What |
| --- | --- |
| `npm test` | Vitest, all of `tests/*.ts`. |
| `npx vitest run tests/detect.test.ts` | Key prefixes, AQ. does not call Mistral, ambiguous `sk-` throws `ChooseProviderError`. |
| `npx vitest run tests/dock-threads.test.ts` | Two agents, separate turns, pause one, reaction on one message, friendly Prisma error. |
| `npx vitest run tests/chat-files.test.ts` | Doc request, refusal is not file content, topic filename. |
| `npx vitest run tests/agents.test.ts` | Lead/specialist split, needs-input, delegate quote. |
| `npx vitest run tests/oauth.test.ts` | PKCE challenge and state HMAC. |
| `npx vitest run tests/gateway.test.ts` | Fallback chain. |
| `npx vitest run tests/physics.test.ts` | MuJoCo scene names. |
| `npm run typecheck` | `tsc --noEmit`. |
| `npm run e2e` | Playwright (`e2e/ui.spec.ts`, `studios.spec.ts`, `visual.spec.ts`). Needs the app and Chrome. |
| `npm run desktop:smoke` | `tests/desktop.test.ts` plus `node desktop/helper.mjs self-check`. |

Vitest config is `vitest.config.ts`. Playwright config is `playwright.config.ts`.

## What is done

- App shell, auth, demo seed, marketing page, home chat, reply quotes, reactions API, file cards for docx/pdf/xlsx/pptx that refuse to save a model refusal.
- Provider list and prefix detection including `AQ.` Gemini, Hugging Face, NVIDIA, Bedrock, Azure, Vertex, and the longer extras list. Picker instead of silent Mistral probes. Catalog snapshots. Key error cards.
- Per-agent dock thread map, per-agent pause, friendly send-failure copy (`03e4a3d`).
- OAuth PKCE catalog, MCP client, encrypted secrets, connector grants.
- Electron tray, helper policy, approval flag, docs for NSIS/MSI.
- MuJoCo server route. Document and sheet exporters. Basic studios that open and save.

## What is partial

| Area | State | Files |
| --- | --- | --- |
| API keys live path | Done in `0381d92` with mocked fetch. `tests/keys-live.test.ts` checks AQ. `x-goog-api-key`, Hugging Face and NVIDIA base URLs plus a chat completion, Azure `api-key`, Bedrock `AWS4-HMAC-SHA256`, and a Vertex JWT exchange. No production key was pasted. | `lib/providers/keys.ts`, `lib/providers/chat.ts` |
| Send-failure cards | Complete on chat, compare, and the agent dock; retry preserves the original request. | `components/chat/thread.tsx`, `components/agents/dock.tsx` |
| Dock persistence | Transcript refresh/merge and persisted message IDs are wired for reactions. | `components/agents/dock.tsx`, `app/api/agents/[id]/thread/route.ts` |
| Presentation engine | Designed-deck pipeline, sanitizer, locked renderer/editor, chat deck cards, templates, and theme-matched PPTX/PDF are implemented. Legacy arrays restore through the local engine. | `lib/slides/engine/*`, `components/studios/slide-renderer.tsx`, `components/studios/designed-deck-editor.tsx` |
| Studio heroes | Real photos exist. Overlay is still dark and slide SVGs crop. | `components/studios/hero.tsx` |
| Wizard | UI questions may be dirty in the worktree. API does not store skills, routines, or memory on/off. | `components/agents/wizard.tsx`, `app/api/agents/route.ts` |
| Permissions matrix | UI and revoke API exist. Confirm the settings tab renders the matrix plus audit after your commit. | `components/agents/permissions-matrix.tsx` |
| Agent runtime | One tool call, not a loop. No background job when the panel closes. No group room. | `lib/agents/runtime.ts`, `app/(workspace)/team/page.tsx` |
| Image editor | Draws, but strokes are blocky and the AI panel does not exist. | `components/studios/image-editor.tsx` |

## Backlog

Priority order and acceptance criteria: `docs/handover/backlog.md`.

1. Live API key path — done in `0381d92` (`tests/keys-live.test.ts`). Catalog snapshots were already on main. A real pasted key is still a manual check.
2. Failed-send cards on chat and compare, with Retry.
3. Dock thread reload, reactions on the saved message id, pause stays per agent.
4. Presentation engine spec + designer pipeline + new-deck intent + real thumbnails and templates.
5. Bright studio start screens.
6. Right rail status polish.
7. Wizard for any agent type.
8. Agent runtime: ack, task loop, background jobs, memory, skills, routines, handoffs, group room, stop.
9. Permissions matrix with revoke and audit, verified per agent.
10. Studio polish (website, image chrome, slides) after the renderer exists.
11. Windows NSIS/MSI on Windows.
12. Open-source skills repo, later.
13. Image editor, after items 1–4 only. On open, decode the seed portrait once at natural size into one base layer, fit and centre it (keep aspect ratio, honor `devicePixelRatio`), and do not show a second tile or a 50% compare clip. Then brush seams and bead-chain strokes (interpolate, coalesced events, hardness falloff, primary button only, pointer capture, one undo step per stroke), quick mask, labeled controls, top bar ("← Back to Image Studio", name, undo, redo, zoom, export), every right-panel control wired, and a brush ring that shares one pointer mapper with the stroke (correct at 50%, 100%, and 200% zoom and when scrolled). Playwright opens the portrait, compares pixels to the source, clicks each control, and checks a drag versus a right-click. Then the Edit-with-AI chat (local adjustments vs generative inpaint). Details: `docs/handover/backlog.md` item 13 and `docs/handover/studios.md`.

## Env vars

| Name | Purpose |
| --- | --- |
| `DATABASE_URL` | SQLite file. Default `file:../data/kibotai.db`. |
| `AUTH_SECRET` | HMAC for session JWT and OAuth state. At least 32 characters. |
| `ENCRYPTION_SECRET` | AES-GCM key material. At least 32 characters. |
| `DEMO_EMAIL` | Seed user. Default `maya@kibotai.app`. |
| `DEMO_PASSWORD` | Seed password. Default `kibotai-demo`. |

`scripts/ensure-env.mjs` creates `.env` from `.env.example` when it is missing. Provider keys are not env vars. Users paste them in Settings.

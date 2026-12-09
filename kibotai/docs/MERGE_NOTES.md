# Merge notes

The handover working tree (owner commit `8a6d731` plus the uncommitted edits in `kibotai-handover-src.zip`) is the trunk. It was committed on `handover-trunk` directly above import `48b9451`, then `cursor/kibotai-working-prototype-84ed` was merged in. Handover files, APIs, branding, and docs stay. The notes below are the places both sides had already built the same thing, and what this merge did with each one.

## Slide engine

Handover owns `lib/slides/engine/{assistant,local,pipeline,sanitize,storage}.ts`, `components/studios/designed-deck-editor.tsx`, and `components/studios/slide-renderer.tsx`. Deck pages, PDF export, and `POST /api/decks` still call that pipeline (`designDeck` / `generateDeckWithModel` / `restoreDesignedDeck` / `persistDesignedDeck`).

The older branch had a parallel designer (`designDeck(prompt)`, `sanitizeDeckJson`, `switchTheme`, `templateDeck`, `CORE_LAYOUTS`) aimed at the same job. Those entry points were not put back in front of the handover API. Quality helpers in `lib/slides/engine/quality.ts` remain as a side module and do not change the handover deck types. `components/slides/slide-renderer.tsx` stays for the older canvas editor and no longer imports `Frame` or `Treatment` from the handover type file. The live deck page is still `DesignedDeckEditor`.

## Sanitizer

`lib/slides/engine/sanitize.ts` is the handover sanitizer (`parseRepairedDeckJson`, `sanitizeModelDeck`, `restoreDesignedDeck`). The shorter `sanitizeDeckJson` from the older branch was not restored as the public function.

## Orchestrator and the agent loop

`app/api/agents/[id]/chat/route.ts` still runs `runCoordinatedTurn` from `lib/agents/orchestrator.ts`, including approvals, locks, and history. `lib/agents/cycle.ts` (`runAgentCycle`, step cap, `verifyClaim`) is kept and covered by `tests/agent-cycle.test.ts`. It is not the chat route. Each cycle step calls handover `runAgentTurn`, which may call the model several times, so the test checks that the step cap is recorded rather than a fixed model-call count. Stop still aborts the browser stream and also posts to `/api/agents/[id]/jobs`.

## Team room

`app/api/team/route.ts` keeps handover run locks, budgets, and the time limit. The team page keeps its error text and adds the voice-room button on top.

## Send-failure card

Handover `components/chat/send-failure-card.tsx` and the thread / compare wiring stay. The older inline failure cards were not put back.

## Images

`lib/providers/images.ts` keeps the handover Google calls (`x-goog-api-key` header, no key in the query string). Layered on that: `onStatus`, Stability and Hugging Face adapters, Imagen aspect-ratio labels, and `generateImageChecked` (sniff PNG/JPEG/GIF/WEBP, one retry). `POST /api/images` still returns JSON, and also streams status when `stream: true`. Image Studio shows that progress, can cancel, and still shares and deletes library items. The handover local fallback (`lib/chat/image-fallback.ts`, `lib/server/python-image.ts`, `scripts/draw-image.py`) is unchanged.

## Voice, rail, desktop

`voiceJson` was added on `Agent` (Prisma and `desktop/electron/schema.sql`). Create and update accept a voice payload. The dock and team page open `VoiceCall` without replacing handover handoff UI. Rail rings are an inset `border-2` on a 48px button inside a `4.75rem` rail so they are not clipped.

Desktop boot already carried the ESM fix: `prepare-data.mjs` uses `createRequire` for `node:sqlite`, `main.js` shows an error dialog and exits, and `extraResources` copies standalone `node_modules`. Prisma `binaryTargets` is `native` and `windows`.

## Tests kept from both sides

Handover suites stay, including `tests/presentation.test.ts`, `tests/agents.test.ts`, and `tests/dock-threads.test.ts`. Added beside them: `tests/agent-cycle.test.ts`, `tests/dock-merge.test.ts`, `tests/voice.test.ts`, and `tests/media-quality.test.ts`.

## Left for a later run

Render hosting (Postgres rewrite, `render.yaml`, hosted guards) was stashed off this merge and is not in this commit. The content-first deck upgrade is also later, and it has to extend this handover engine rather than replace it.

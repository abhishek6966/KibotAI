# Remaining backlog

Do these in order. Each item lists goal, acceptance, files, approach, and tests. Standing rules are in `HANDOVER.md`.

The API-key detector, catalog snapshots, provider picker, friendly key cards, and per-agent dock thread map **are on main** as of commit `03e4a3d`. Items below are what is still incomplete or unverified end to end. Do not revert that commit.

## 1. API keys, finish the live path — DONE in `0381d92`

Mocked end-to-end path is in `tests/keys-live.test.ts`. It does not call the public internet. A hand-pasted production key is still the only way to see a provider's live 401.

**Goal.** A real `AQ.` Gemini key, `hf_` token, and `nvapi-` key each save, list models, and complete one chat. Bedrock, Azure, and Vertex succeed with the extra fields.

**Acceptance.** Settings shows the provider logo and a hint, not the key. A wrong key shows the card with a link, not JSON. Ambiguous `sk-` does not call Mistral unless the user picks Mistral or clicks Try likely matches. Northstar can select a cached model from that key.

**Files.** `lib/providers/keys.ts`, `catalog.ts`, `extras.ts`, `chat.ts`, `components/settings/keys-panel.tsx`, `app/api/keys/route.ts`.

**Approach.** Restart the dev server after `npx prisma generate` so `Message.quote` exists on the client the server bundled. Then paste keys. If Google returns 401 for all four auth styles, the card is correct. Fix only the auth header that the provider's current docs require.

**Tests.** Extend `tests/detect.test.ts` with a mocked Azure endpoint and a mocked Bedrock 200 that checks `Authorization` starts with `AWS4-HMAC-SHA256`. Do not call the network.

## 2. Failed-send cards on every surface — DONE

**Goal.** Dock, main chat, and compare show the same card: reason, Retry, Open Settings. No reply bar on the failed bubble.

**Acceptance.** HTTP 500 from agent chat with a Prisma message renders "The message could not be saved" and no action icons. Retry resends the last user text to that agent only.

**Files.** `components/agents/dock.tsx`, `components/chat/thread.tsx`, `components/chat/compare-view.tsx`, `components/chat/send-failure-card.tsx`, `lib/agents/send-error.ts`.

**Tests.** `tests/dock-threads.test.ts` verifies the HTTP 500 Prisma failure title, safe detail, and Settings relevance.

## 3. Dock threads, remaining edges — DONE

**Goal.** Two browsers, or a reload during "Working", still show the right transcript. Reactions survive reload. Pause survives reload (already in `localStorage`).

**Acceptance.** Send "only ada" to Ada and "only juniper" to Juniper, reload, and see each sentence on the matching agent. A 👍 on Ada's reply is not on Juniper's.

**Files.** `components/agents/dock.tsx`, `lib/agents/dock-state.ts`, `app/api/agents/[id]/thread/route.ts`, `app/api/agents/[id]/chat/route.ts`.

**Approach.** On `done`, replace optimistic ids with `userMessageId` / `assistantMessageId`. Always refetch the thread when the panel opens, merging by id.

**Tests.** `tests/dock-threads.test.ts` verifies merge-by-id refresh, reaction replacement, and agent isolation.

## 4. Presentation engine and designer skill — DONE

**Goal.** Implement `docs/PRESENTATION_ENGINE_SPEC.md` completely.

**Status.** The scaled renderer, ten themes, locked layouts, sanitizer, two-pass pipeline, legacy restoration, editor, exports, templates, chat file cards, and agent presentation path are wired. Local-browser verification reviewed the Monkeys deck in Meadow, Signal, and Gallery; PPTX and PDF endpoints returned valid files. The temporary visual-check deck was removed.

**Acceptance.**

- `SlideRenderer` at 1920×1080 scaled.
- Ten themes, nine layouts, no consecutive duplicate layout.
- Sanitizer tests: malformed JSON, fences, bad ids, repeated layouts, truncation.
- Theme click does not call a model.
- PPTX uses the same theme colors.
- Deck chat: "bild monkey details ppt" creates a new deck and a file card to `/slides/:id`.
- Templates are real decks (monkeys, investor pitch, QBR), not "Stay calm and concrete."
- Browser screenshots of the Monkeys deck in three themes were reviewed during implementation.

**Files.** `lib/slides/engine/`, `components/studios/slide-renderer.tsx`, `components/studios/designed-deck-editor.tsx`, `components/studios/slides-studio.tsx`, `app/api/decks/`, `app/api/chat/route.ts`, `app/api/agents/[id]/chat/route.ts`, `lib/slides/pptx.ts`, `tests/presentation.test.ts`.

**Approach.** `designDeck(prompt)` performs a storyline pass followed by a slide-JSON pass. The local designer is the fallback; model output is repaired, sanitized, and reviewed. Deck documents preserve legacy outline restoration. The editor uses `SlideRenderer` for the stage and thumbnails, and theme changes only save data.

**Tests.** `tests/presentation.test.ts` covers malformed/fenced/truncated JSON, invalid/repeated layouts, title/bullet bounds, citations, typo-tolerant intent, all nine layouts, two-pass generation, and PPTX archive output. No uncited percentage survives sanitization.

## 5. Bright studio start screens

**Goal.** Every studio hero is bright. Images are full and sharp. Headline sits on a light panel.

**Acceptance.** No `from-black/` overlay. Slide cards show entire sentences. Web, image, doc, and video heroes use real renders or photos at opacity 1. Contrast of the title is at least 4.5:1. Screenshots of slides, websites, images, videos, documents, sheets, research, before and after.

**Files.** `components/studios/hero.tsx`, `app/globals.css` (`.studio-collage`), `lib/studio/frames.ts`, `scripts/render-studio-assets.mjs`.

**Approach.** Render slides with `SlideRenderer` to PNG after item 4 exists. Until then, do not crop SVGs: use `object-contain` and a fixed 16:9 box. Discard any local edit that sets `from-black/55`.

## 6. Right agent rail

**Goal.** A slim icon rail on narrow widths and a slide-over thread, mascots, status rings, per-agent status text.

**Acceptance.** The dock from item 3 plus a visible status (Working / Waiting / Done / Error) that matches `AgentThread.status`. Mobile does not cover the whole composer without a close control.

**Files.** `components/agents/dock.tsx`, `components/shell/shell.tsx`.

## 7. New-agent wizard for any role

**Goal.** Not only templates. The user sets role, instructions, model, skills, tools, connectors, memory on/off, routines, and permissions.

**Acceptance.** `POST /api/agents` persists those choices. A blank agent with custom instructions appears in the rail with its own thread.

**Files.** `components/agents/wizard.tsx`, `app/api/agents/route.ts`, `prisma/schema.prisma` if you add columns (prefer JSON on `Agent` so you do not fight FTS). 

**Tests.** Wizard payload round-trip with a mocked fetch, or an API test with Prisma against a temp `DATABASE_URL`.

## 8. Agent runtime

**Goal.** Agents behave like working assistants.

**Acceptance.**

- First SSE event within a second: "On it, drafting the outline." Work continues if the user switches agents.
- Loop: plan → tool → check → continue until done or `NEEDS INPUT` or a step cap. Dock status updates are short.
- Closing the panel does not abort the job. Completion sets the unread badge and attaches a file or deck card.
- Per-agent memory is list/edit/delete in Settings.
- Skills, including presentation-designer, load by task. Users can edit skill text.
- Routines: "every Monday 9am" and event triggers, list/pause/delete.
- Handoff: Ada can ask Juniper. The user sees both voices. A group room (`/team` or `/agents/room`) lets the user and several agents share one goal.
- Stop cancels in-flight work for **that** agent only.
- Never say done before the tool returned. Errors use the send-failure card.

**Files.** `lib/agents/runtime.ts`, `loop.ts`, `workers.ts`, `components/agents/dock.tsx`, `app/api/agents/[id]/chat/route.ts`, `app/(workspace)/team/page.tsx`, new `app/api/agents/[id]/jobs/route.ts`, settings memory and routine panels.

**Approach.** Keep `runAgentTurn` pure and tested. Put the clock and the job row outside it. Instant ack is the first `send()` before `await complete`. Background work is a `Job` row plus the same function, not a second agent implementation. Group room is a `Conversation` with no single `agentId` and `AgentMessage` rows, or a `TeamRun` that stores each voice. Reuse `splitTasks` for the plan.

**Tests.** Extend `tests/agents.test.ts`: loop stops at the cap, handoff quotes Juniper, pause of Ada does not pause Juniper (already in dock tests), routine next-run calculation in `lib/cron.ts`, memory write does not leak into the other agent id.

**Screenshots.** Group room with Ada and Juniper, two distinct replies, one handoff line, both mascots.

## 9. Permissions matrix and audit

**Goal.** Settings → Permissions is the matrix with Revoke, Revoke all, and the audit list. Revoke stays deny until granted again. The helper still blocks system paths.

**Acceptance.** Revoking terminal for Ada does not revoke it for Juniper. Audit shows agent, action, decision, time.

**Files.** `components/agents/permissions-matrix.tsx`, `app/api/agents/[id]/route.ts`, `app/api/audit/route.ts`, `lib/agents/permissions.ts`.

**Tests.** `revokePermission` unit test. One request with `decision: deny` does not call `execFile`.

## 10. Studio polish

**Goal.** Website builder, image editor, and slides feel like one product: design-system buttons, real previews, no filler.

**Files.** `components/studios/website-studio.tsx`, `image-editor.tsx`, `deck-editor.tsx`.

Do this after the renderer exists so slides are not polished twice.

## 11. Windows exe

**Goal.** On a Windows machine, `npm run desktop:build:win` produces NSIS `.exe` and `.msi` with Start menu and desktop shortcuts.

**Files.** `desktop/electron/package.json`, `docs/DESKTOP.md`, `.github/workflows/desktop.yml`.

**Approach.** Do not fight Wine on Linux. Document the exact command in `RUN.md` (already there).

## 13. Image editor repairs, then Edit with AI

Do this **after** backlog items 1–4 (keys, send errors, dock threads, presentation engine). Do not start it during the handover zip.

### 13a. Brush, mask, chrome

**Goal.** Strokes are smooth round dabs. Mask is a toggleable quick-mask. Controls are labeled. Undo is per stroke.

**Acceptance.**

- Paint, blur, clone, and dodge on `/images/seed_lib_portrait/edit` leave no hard rectangles and no vertical seams on the face or the right shoulder.
- Dabs are interpolated along the pointer path and follow size, hardness, opacity, and flow.
- Mask mode shows a semi-transparent red overlay (Photoshop quick mask). A control hides it without deleting the mask. It is not an opaque red line.
- Every slider shows its name and current number: Size, Hardness, Opacity, Flow, and the adjustment sliders.
- The tool rail uses icons, tooltips, and shortcuts.
- The canvas is centered, fits the pane, and has zoom in, zoom out, and fit.
- The side panel is sectioned: Brush, Colour, Layers, Adjustments, Export.
- Undo and Redo step one stroke at a time, including mask strokes.
- Opening `/images/seed_lib_portrait/edit` shows the whole portrait once, centred, aspect ratio kept, and unsplit. Decode runs once at natural size into a single base layer. The first composite waits until that load finishes. Fit-to-screen uses the pane size and `devicePixelRatio`. `compare` starts at 0 (no `clipPath` revealing a second canvas). Nothing from `kibotai-image-*` localStorage is applied on open. A pixel sample of the fitted canvas matches the source image, not a tinted or doubled tile.
- A top bar contains a button whose accessible name is "Back to Image Studio" (href `/images`), the file name, Undo, Redo, zoom percent, and Export. The bare "Back" text in the side panel is not the only exit.
- Every control in the current right panel changes something visible or exposed to the test: Size, Hardness, Opacity, Flow, the size number input, round/square/soft/textured, colour swatches, eyedropper, blend mode, Adjustment, Text, Shape, Group, Instagram, YouTube thumbnail, LinkedIn, Story, Flip, Mask, Clear mask, Grid, Undo, Redo. Each shows its name and current value.
- The brush cursor ring centre matches the pointer at 50%, 100%, and 200% zoom, and after the editor pane is scrolled. The system cursor is hidden over the canvas. The ring and the dab use one coordinate mapper (`getBoundingClientRect` plus zoom/pan). Moving the pointer, scrolling, resizing, or changing zoom updates the ring without a click.
- A primary-button drag is one continuous stroke, not a chain of outlined discs. Samples are interpolated at about 10–25% of the brush diameter, or drawn as a path with round caps and joins, using `getCoalescedEvents()` when the browser provides them. Hardness is a soft radial falloff. Opacity and flow apply. There is no stroke outline on a dab. Right-click (`button !== 0` / `buttons` without bit 1) does not paint. Pointer capture keeps the stroke going when the pointer leaves the canvas. Undo removes that whole stroke in one step.

**Files.** `components/studios/image-editor.tsx` (`dab`, `pointerMove`, `composite`, `flood`, `snapshot`, `undo`, `redo`), `components/studios/crop-box.tsx`.

**Approach.** Interpolate from the last point to the current point with spacing smaller than the radius. Use a radial gradient for hardness. Turn `imageSmoothingEnabled` on when sampling the photo for clone. Stop using `fillRect` / square `drawImage` for round tools. Keep the mask on its own canvas and blit it at about 0.35 alpha only when the quick-mask toggle is on. Snapshot paint and mask together at pointer-down, restore both on undo.

**Tests.** A node test that a horizontal stroke interpolates more than two dabs and that hardness below 100 does not use `fillRect` for a round tip. A drag from x=0 to x=200 with sparse samples still fills the gaps (continuous coverage, not only the endpoints). A test that the shared pointer mapper puts the ring centre on the pointer at zoom 0.5, 1, and 2, and when the canvas rect is offset by scroll (`rect.left`/`rect.top` not 0). `pointerdown` with `button: 2` or `buttons: 2` does not change paint pixels. Playwright on `/images/seed_lib_portrait/edit`: screenshot on load, assert the bitmap is the full source (centred, unsplit, same aspect, no half-width tint) by sampling pixels against the seed file, click every control listed above and assert a canvas pixel change or a visible state change, then screenshot a primary-button drag (continuous) and a right-click drag (no new paint).

**Screenshots.** Before and after the portrait edit, brush on, mask on, sliders visible.

### 13b. Edit with AI

**Goal.** A chat panel in the image editor. The user types instructions. Simple changes stay local. Generative changes call a connected image model. A painted mask limits the edit to that area.

**Acceptance.**

- The panel accepts: "remove the background", "make the lighting warmer", "remove the red marks", "change shirt to white", "make it a LinkedIn headshot", "add text Hello at top".
- Brightness, contrast, warmth, crop, resize, filters, and text are editable non-destructive layers or adjustments. They do not call a model.
- Remove or replace object, background removal or replacement, inpaint of the current mask, outpaint, style change, and upscale call the user's image model (OpenAI, Gemini, Stability, fal, Replicate, or another connected image provider in `lib/providers/images.ts`).
- If a mask exists, only that region is sent as the inpaint mask.
- The result is a preview with Apply, Try again, and Discard. Apply pushes a new layer onto the undo stack. Discard leaves the previous pixels.
- Suggestion chips sit under the field.
- If no image-capable key is connected, a friendly card says so and links to Settings. No stack trace.

**Files.** `components/studios/image-editor.tsx`, `app/api/images/edit/route.ts`, `lib/providers/images.ts`, `lib/providers/classify.ts` (which models have `image`).

**Approach.** Classify the instruction with a small local matcher first (warmth → temperature layer, text → text layer, crop words → crop box). Only the generative set calls `editImage` / `generateImage`. Pass the mask canvas as PNG when `mask` has non-transparent pixels. Store the returned bitmap as a layer `{ kind: "ai", prompt, provider }` so undo restores the prior composite.

**Tests.** Unit: "make the lighting warmer" does not call fetch. "remove the background" calls the image route. Empty mask sends no mask. Missing key returns the friendly code `no_image_model`.

**Screenshots.** Portrait editor with the panel open, a warmth adjustment applied without a spinner to a model, and the no-key error card.

## 12. Open-source master skills repo

**Goal.** A separate repo of skill markdown the app can import. Not this zip.

**Approach.** After the in-app skill loader works, export `PRESENTATION_DESIGNER_PROMPT` and `lib/skills/library.ts` as files with licenses. Do not copy third-party skill text verbatim. `docs/SKILLS_APPLIED.md` lists what was distilled.

## Known bugs (repro)

| Bug | Repro | Where |
| --- | --- | --- |
| Prisma `Unknown argument quote` on agent send | Old `next dev` process started before `prisma generate`. Send any dock message. | Restart dev. `app/api/agents/[id]/chat/route.ts` `message.create`. Card should now say the message could not be saved, not dump JSON. |
| Deck looks like graph paper | Open seeded Harbor Goods deck. | `DeckEditor` `grid` and `guides` default true. `elementsFromOutline`. |
| "Plan edit" on "bild monkey details ppt" | Deck chat, that sentence, Plan edit. | `ask()` in `deck-editor.tsx` always calls `planSlideEdit`. |
| Studio heroes too dark / cropped type | Open `/slides`. | `hero.tsx` gradient and `object-cover` on SVGs. |
| `prisma db push` wants to drop `search_fts` | Run push on a used DB. | FTS tables are outside `schema.prisma`. |
| `next build` kills dev | Run build while `npm run dev` is up. | Both use `.next`. |
| Compare and main chat still lack the failure card | Force a 500. | `thread.tsx`, `compare-view.tsx`. |
| Presentation tool ignored for Ada | "build me a presentation on monkey" in the dock. | Ada's `tools` omit `slides`, and the route does not special-case the intent. |
| Image brush is blocky | Open `/images/seed_lib_portrait/edit`. Paint, blur, clone, or dodge across the face and the right shoulder. | `ImageEditor.dab` and `pointerMove` in `components/studios/image-editor.tsx`. Clone/smudge `drawImage` a square. `imageSmoothingEnabled` is false. Spacing drops points. |
| Mask is opaque red | Same page, tool `mask`, draw. | `dab` fill `rgba(225,29,72,0.85)` plus `flood`'s `fillRect`. Overlay alpha in `composite` is not a real quick-mask toggle. |
| Sliders unlabeled | Same page, right panel. | Range inputs have no label or numeric value. |
| Undo skips strokes | Paint two strokes, Ctrl+Z once. | `snapshot` stores only `paint` pixels, once per pointer-down, not the mask. |
| Portrait does not open cleanly | Open `/images/seed_lib_portrait/edit` before painting. A hard vertical split: one half blue-tinted or blurred, the other original, like two misaligned copies. The photo is cropped or larger than the pane. | `ImageEditor` image `onload`: draws into both `base` and `original` (`imageSmoothingEnabled = false`). `compare` starts at `50`. `view` uses `clipPath: inset(0 0 0 ${compare}%)` over `original`. CSS width is `min(100%, 960px)` inside `scale(zoom)` from the top left. No `devicePixelRatio`. `composite()` can run before `canvas.width` is set. |
| No real Back control | Same page. The word Back sits in the right column. | `image-editor.tsx` `<Link href="/images">Back</Link>`. Need a top bar: Back to Image Studio, file name, Undo, Redo, zoom, Export. |
| Right panel controls look dead | Move each slider, click each shape, swatch, blend, Adjustment, Text, Shape, Group, each resize preset, Flip, Mask, Clear mask, Grid, Undo, Redo. | Same file. `Range` has no visible label. Eyedropper calls `setTool("wand")`. Flip `drawImage`s the canvas onto itself. Presets call `resizeTo(w/4, h/4)`. Undo restores paint pixels only. |
| Brush cursor is offset | Open `/images/seed_lib_portrait/edit`, move the pointer over the photo, then zoom with the wheel and scroll the pane. The ring is not under the pointer. | `pointerMove` stores `clientX - rect.left` in visual pixels. The ring is `absolute` inside the `scale(zoom)` wrapper (`image-editor.tsx` cursor `span` and `screenRadius`). `point()` maps into bitmap pixels separately, so the stroke and the ring diverge. |
| Brush drag is a bead chain; right-click paints | Primary-drag across the portrait. Discs sit apart with hard edges. Right-click drag also paints. | `ImageEditor.pointerDown` ignores `button`/`buttons`. `pointerMove` stamps one dab when `distance >= step` and does not interpolate or call `getCoalescedEvents`. Default `spacing` is 25 and `hardness` is 80. The ring's CSS border reads as an outline on each dab. |

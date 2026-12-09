# Studios

Shared hero: `components/studios/hero.tsx` `StudioHero`. Frames are URL lists in `lib/studio/frames.ts`. The collage CSS is `.studio-collage` / `studio-pan` in `app/globals.css` (about 70s). The current overlay is `bg-gradient-to-b from-black/10 via-black/25 to-[#F9FAFB]` on a `#0f172a` plate. The user rejected this: it is too dark, and slide SVGs crop into fragments like cut-off words. **Do not darken the photos.** Put the headline on a white or frosted panel (`#111827` on `#FFFFFF` passes WCAG AAA). Show full 16:9 slides and full pages with `object-contain`, not `object-cover` on text.

Asset generator: `scripts/render-studio-assets.mjs`. Photos live in `public/studio/photos/`. Site and doc stills are `public/studio/sites/*.png` and `public/studio/docs/brief.png`. Slide heroes are still SVG (`public/studio/slides/*.svg`) and look cheap when cropped.

## Slides

| Piece | Path |
| --- | --- |
| Start | `components/studios/slides-studio.tsx` `SlidesHome` |
| Editor | `components/studios/designed-deck-editor.tsx` `DesignedDeckEditor` |
| Renderer | `components/studios/slide-renderer.tsx` `SlideRenderer` |
| Old canvas | `components/studios/slide-canvas.tsx` (not the main editor) |
| Legacy outline | `lib/slides/outline.ts` `buildOutline`, `SLIDE_THEMES` (kept for old callers) |
| Engine | `lib/slides/engine/local.ts`, `pipeline.ts`, `sanitize.ts`, `storage.ts`, `themes.ts`, `types.ts`, `skill.ts` |
| PPTX | `lib/slides/pptx.ts` `designedDeckToPptx` and legacy `deckToPptx` |
| Spec | `docs/PRESENTATION_ENGINE_SPEC.md` |

Presentation flow:

1. `POST /api/decks` uses the two-pass presentation pipeline when a connected model is available; local generation is the fallback.
2. The sanitizer repairs and bounds model JSON, enforces layout variety, and marks uncited percentages as placeholders.
3. `/slides/:id` restores legacy outline arrays, then renders and saves the designed-deck document.
4. `SlideRenderer` paints a 1920×1080 stage and scales it for the main view and static thumbnails.
5. Theme selection changes the stored theme and rerenders the same content; it does not call a model.
6. Main chat recognizes new-deck requests such as "bild monkey details ppt" and returns an openable `/slides/:id` card.
7. Templates use engine-rendered sample decks for Monkeys, investor pitches, and QBRs. PPTX and PDF exports read the designed deck.

Legacy `buildOutline`, `DeckEditor`, and absolute canvas export helpers remain for old code and tests, but the `/slides/:id` page uses the designed-deck editor.

`tests/studios-copy.test.ts` expects `buildOutline` first title `Harbor Goods` and `Object.keys(SLIDE_THEMES).length === 15`. If you replace themes, update that test on purpose.

## Websites

| Piece | Path |
| --- | --- |
| Start | `components/studios/website-studio.tsx` `WebsiteHome` |
| Builder | same file, lower component (Monaco, device widths, preview iframe) |
| Generate | `lib/sites/generate.ts` `generateSite`, `questionsFor`, `siteName` |
| API | `app/api/websites/route.ts`, `[id]/route.ts`, `build`, `zip` |

`generateSite` returns an in-memory file map. No "Made with" badge. Preview is `/preview/:id` and requires `awake`. Publish is `/s/:slug`. The hero still uses the dark collage. Screenshots of linen/clinic/saas exist but the hero crops them.

## Images

| Piece | Path |
| --- | --- |
| Start | `components/studios/image-studio.tsx` |
| Editor | `components/studios/image-editor.tsx`, `crop-box.tsx`, `curve-editor.tsx` |
| API | `app/api/images/route.ts`, `edit/route.ts` |
| Providers | `lib/providers/images.ts` |

Generation needs an image-capable cached model and key. `x-kibotai-mock: 1` skips the provider for e2e. The editor is `components/studios/image-editor.tsx` (`dab`, `composite`, `flood`, `snapshot`/`undo`). Hero photos are real (`public/studio/photos`) but the dark overlay and missing edit-chrome overlays are the gap.

Known editor bugs (do not fix until the priority list in `docs/handover/backlog.md` is done):

1. Brush, blur, clone, and dodge strokes look like hard rectangles and vertical seams on the face and right shoulder of `/images/seed_lib_portrait/edit`. `dab` draws spaced arcs; `clone` and `smudge` use `drawImage` of a square (`pointerMove` copies a `size`×`size` rect). `base` is drawn with `imageSmoothingEnabled = false`. Spacing skips short moves (`distance < step`). A soft round dab must interpolate along the pointer path and honor size, hardness, opacity, and flow.
2. Mask mode fills `rgba(225,29,72,0.85)` and `composite` draws that canvas at `globalAlpha` 0.45, which still reads as opaque red lines. Quick-mask should be a toggleable translucent red overlay. `flood` paints a 48×48 `fillRect`, which is one source of blocks.
3. The right-hand sliders (`size`, `hardness`, `opacity`, `flow`, and the adjustment sliders) have no visible name or number. Label each and show the value.
4. `TOOLS` is a row of plain words. Use icons, tooltips, and shortcuts (Photopea-style).
5. The canvas is not fitted or centered. There is no zoom control. Group the side panel into Brush, Colour, Layers, Adjustments, and Export.
6. `snapshot`/`undo` copy only the paint canvas, and only on pointer-down. Redo does not restore the mask. Undo must be one step per stroke, including mask and clone.
7. The portrait does not open cleanly at `/images/seed_lib_portrait/edit`. A hard vertical split shows a blue-tinted or blurred half beside the original, like two copies or tiles that do not line up, and the photo is cropped or oversized instead of fitting the pane. On load, `ImageEditor` decodes `src` in `image.onload`, then if the long edge is under 64 pixels it scales up to 960, otherwise it keeps natural pixels (`scale = 1`). It draws that bitmap into both `base` and `original` with `imageSmoothingEnabled = false`. `compare` starts at `50`. The visible canvas is `view` with `clipPath: inset(0 0 0 ${compare}%)` stacked on `original` (`absolute inset-0`), so half the frame is a different canvas. CSS width is `min(100%, 960px)` inside `transform: scale(zoom)` with origin top left, so the photo is not fitted or centred, and `devicePixelRatio` is ignored. `composite()` also runs from a `useEffect` on `layers` that returns early when `canvas.width` is still 0, so the first paint can happen before the decode finishes. `localStorage` keys `kibotai-image-${title}` and `kibotai-image-versions-${title}` can put a previous session back on screen via Restore. Fix: decode once, draw the full natural image into a single base layer, wait for that load before the first composite, fit and centre on open without changing aspect ratio, account for `devicePixelRatio`, start with compare off and no leftover tile or adjustment. A test opens the seed portrait and checks the whole image is visible, centred, and unsplit by comparing pixels to the source, plus a screenshot.
8. The only back control is the word "Back" inside the right panel (`<Link href="/images">`). There is no top bar. Add a bar with "← Back to Image Studio", the file name, Undo, Redo, zoom, and Export.
9. The user reports every right-panel control does nothing visible: size, hardness, opacity, flow, the size number, round/square/soft/textured, swatches, the eyedropper button (it only calls `setTool("wand")`), blend, Adjustment, Text, Shape, Group, Instagram / YouTube thumbnail / LinkedIn / Story (`resizeTo` divides preset size by 4), Flip (`drawImage` of the canvas onto itself), Mask, Clear mask, Grid, Undo, Redo. `Range` in `components/ui/bits.tsx` exposes `aria-label` and no visible name or number, so the sliders look unlabeled. Audit each handler, label it, and make a canvas or state change that a test can see.
11. A drag paints separate overlapping discs with hard edges instead of one smooth stroke, and a right-click drag paints too. `pointerDown` never checks `event.button === 0` or `event.buttons & 1`, and nothing handles `contextmenu`, so the secondary button still calls `dab`. `pointerMove` computes `step = size * spacing / 100` (default spacing 25) and, once the pointer has moved that far, stamps **one** dab at the new point. It does not walk the segment and it does not use `getCoalescedEvents()`, so a fast drag leaves a bead chain. Default hardness is 80, and the radial falloff only starts at `radius * hardness/100`, so the discs look hard. The cursor ring (`border border-ink`) sits on top of each dab and reads as an outline. `snapshot()` runs once per pointer-down, which is the right undo grain, but the stroke itself is not one continuous path. `setPointerCapture` is called, yet `pointerleave` is not the end of the stroke; keep capture so move events continue off the canvas, and do not paint on `pointerleave`. Fix: primary button only; right-click opens a menu or does nothing; interpolate samples at about 10–25% of the brush diameter (or a path with round caps and joins); coalesced events; no dab outline; hardness, opacity, and flow apply; one undo step per stroke.

10. The brush cursor ring does not sit on the pointer. `pointerMove` stores `clientX - rect.left` and `clientY - rect.top` from the canvas `getBoundingClientRect()` (already post-zoom). The ring is `position: absolute` inside the parent that has `transform: scale(zoom)` and `transformOrigin: top left`, so those visual pixels are interpreted in unscaled local space and then scaled again. `screenRadius` also uses the post-zoom width and is then scaled with the ring. Paint uses `point()`, which maps through `rect.width` into bitmap pixels, so the stroke and the ring do not share one mapping. Scroll and resize do not recompute the ring until the next `pointermove`. Fix: one mapper from `getBoundingClientRect()` plus the current zoom/pan (there is no pan yet) into both bitmap space and ring space; set `cursor: none` on the canvas; update on pointermove, scroll, resize, and zoom. Test the ring centre against the pointer at 50%, 100%, and 200% zoom and after the page is scrolled.

There is no Edit-with-AI chat panel yet. See backlog item 13.

## Video

| Piece | Path |
| --- | --- |
| Start | `components/studios/video-studio.tsx` |
| Editor | `components/studios/video-editor.tsx` |
| Mix | `lib/video/mix.ts` |
| API | `app/api/videos/route.ts`, `export/route.ts` |

Stills are `public/studio/stills/*.webp`. Generation depends on a video model (Veo, and similar ids in `classify.ts`). Export path is the videos export route.

## Documents

Start page `app/(workspace)/documents/page.tsx`. Editor `documents/[id]/page.tsx`. Source markdown on `Document`. Export `lib/docs/export.ts` (`markdownToDocx`, `markdownToPdf`) supports headings, bold, italic, lists, and tables. Chat file cards use `lib/chat/build-file.ts`. Hero doc frame is one brief PNG, cropped by the collage.

## Sheets

`app/(workspace)/sheets/page.tsx` is a small grid plus `POST /api/sheets`. XLSX writer is `lib/sheets/xlsx.ts` (`rowsToXlsx`, `sheetsToXlsx`). Not a full spreadsheet studio.

## Simulate / MuJoCo

`app/(workspace)/simulate/page.tsx` and `components/physics/mujoco-stage.tsx`. The client asks `POST /api/simulate`. The route imports `loadMujoco` from `@mujoco/mujoco` (Apache-2.0, 3.17). `next.config.ts` lists `@mujoco/mujoco` in `serverExternalPackages`. Do not import the package from a client component: Turbopack fails on `createRequire` inside `mujoco.js`. Scenes asked for: humanoid, cart-pole, robotic arm. `tests/physics.test.ts` covers the scene contract. Cart-pole XML can step in Node (`q` changes). The page animates returned frames.

## Research

`app/(workspace)/research/page.tsx` and `app/api/research/route.ts`. Search helper `lib/providers/search.ts`.

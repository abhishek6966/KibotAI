# Presentation engine specification

The file `uploads/presentation-engine-spec.md` was named by the user and was **not present in this workspace** when the handover was written. This document is the full specification as stated in the product requests, so the next agent can implement it without that attachment. Do not invent a different layout set or a different pipeline.

Quality bar: the public UX of gamma.app, pitch.com, and Genspark AI Slides. Not a beige graph-paper canvas with three filler bullets.

## 1. Content and design are separate

- Slide **content** (titles, bullets, notes, chart data, image credits, icon names, layout id) is data.
- Slide **design** (theme colors, fonts, grid, glow, dot grid) comes only from the theme and the locked layout.
- `SlideRenderer` paints a logical canvas of **1920×1080** and scales that stage to the editor width (`transform: scale(containerWidth / 1920)`, origin top left, wrapper aspect-ratio 16/9).
- Thumbnails in the left rail are the same renderer at thumbnail width, not text labels.
- The existing ribbon edits **inside** the locked layout (title, bullets, emphasis). It must not fall back to absolutely positioned filler text on a grid background.

## 2. Ten hardcoded themes

Put them in `lib/slides/engine/themes.ts` (a stub palette file already exists and may be replaced if the missing attachment specified different hex values). Each theme has background, ink, muted, accent, card, display font, body font, and a glow color. Theme switching is a data change only. **No LLM call** when the user picks another theme. The same content re-renders.

Switching must update PPTX export colors to the same theme so export matches the preview as closely as PptxGenJS allows (background, type color, accent bar, title, bullets, chart).

## 3. Nine locked CSS-grid layouts

Layouts, in order, are:

1. `title`
2. `section`
3. `bullets`
4. `split`
5. `kpi`
6. `chart`
7. `timeline`
8. `table`
9. `close`

No freeform graph paper. No same layout on two slides in a row. Every slide has one visual: chart, icon grid, image, KPI, timeline, or table.

## 4. Visual system

- Lucide icons, chosen by name on the content object.
- Recharts for real chart data. If a number is not sourced, the chart is labeled `[placeholder]` and is not a made-up statistic.
- Soft glow and a dot-grid may sit on the theme background. They must not darken a photo into a vignette.
- Framer Motion staggered entrances on the main stage. Thumbnails stay static.
- No blur, no low opacity, no cropped words on template cards.

## 5. Two-pass pipeline and sanitizer

Pass 1: storyline / outline (action titles, one takeaway, ≤75 characters).

Pass 2: JSON slides validated by a sanitizer (`jsonrepair` or an equivalent local repair):

- Strip markdown fences.
- Repair trailing commas and smart quotes.
- Unknown layout ids become a safe layout, not a crash.
- Consecutive duplicate layouts are rewritten so they differ.
- Titles truncate at 75 characters. Bullets truncate at 120 characters, maximum 5.
- Truncated or malformed model output never becomes the visible deck without repair.

Show a model-tier badge: frontier when a frontier model produced the JSON, local when `designDeck` filled it in code.

Tests required: malformed JSON, fenced JSON, bad layout ids, repeated layouts, truncation.

## 6. One-click theme switch and PPTX

- Design ribbon lists the ten themes. Clicking one sets `Deck.theme` and re-renders. It does not call a model.
- `GET /api/decks/:id/pptx` uses the same theme and content as the preview.

## Presentation-designer skill (on top of the engine)

Encode as `lib/slides/engine/skill.ts` (`PRESENTATION_DESIGNER_PROMPT`) and `docs/PRESENTATION_DESIGNER.md`. Deck create, deck chat, templates, and agent "build a presentation" all use it.

1. **Brief.** Infer audience, goal, tone, length. Ask at most one or two clarifying chips, and only when topic or audience is missing.
2. **Research.** Optional web, file, or URL grounding when the user enabled it. Capture sources. Never invent stats. Use `[placeholder]` or a citation.
3. **Storyline.** Hook, problem, insight, evidence, solution, proof, ask/close. Action titles ≤75 characters. The user can edit the outline before build.
4. **Design.** Pick the theme from topic and tone. Pick a layout per slide from the nine, with the variety rule. Data becomes Recharts. Images are real (Unsplash or Pexels) with credit, or a local studio photo with credit. Icons are Lucide.
5. **Writing.** Bullets ≤120 characters, 3–5 per slide, parallel phrasing, sourced numbers only, speaker notes on every slide.
6. **Self-review.** Critique the JSON for overflow, density, contrast, repetition, missing visual, weak titles, and auto-fix before show.
7. The skill works with any connected model. Frontier models are flagged as the best tier. If the model fails review, fall back to the local pipeline. Do not show a refusal or "copy this into PowerPoint" as the deck.

## Deck chat and templates

- Typing `build me a presentation on monkey` or `bild monkey details ppt` (typos tolerated) is a **new deck** intent, not "Plan edit" on the current deck.
- Offer **Create new deck** versus **Edit this deck** when the intent is ambiguous.
- New-deck intent runs the two-pass engine and returns a file card that opens `/slides/:id`.
- Template cards are real sample decks from the engine (for example monkeys facts, startup investor pitch, quarterly business review), rendered with the ten themes and nine layouts. No placeholder copy such as "Stay calm and concrete."

## Editor acceptance

- Harbor Goods and any new deck render through `SlideRenderer`, not a beige grid with a vertical guide and an empty right half.
- Left rail thumbnails are scaled previews.
- Ribbon uses the design-system buttons and is grouped (font, paragraph, drawing, arrange) without a cluttered second visual language.
- Screenshots: a generated Monkeys deck, plus the same content in three themes, all nine layouts represented, and a PPTX export check.

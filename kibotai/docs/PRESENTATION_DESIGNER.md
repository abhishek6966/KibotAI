# Presentation designer

KibotAI designs decks with one skill, whether a frontier model is connected or the local pipeline is filling in.

The prompt the model receives lives in `lib/slides/engine/skill.ts` (`PRESENTATION_DESIGNER_PROMPT`). Model-assisted creation runs two passes in `lib/slides/engine/pipeline.ts`: first a storyline outline, then the designed slide JSON. Deck creation, new-deck chat requests, template creation, and agent presentation requests share this pipeline. If a connected model is unavailable or fails review, `lib/slides/engine/local.ts` fills the deck in code.

The steps are:

1. Brief. Infer audience, goal, tone, and length. Ask at most two questions, and only if the topic or audience is missing.
2. Research. Do not invent statistics. Unknown numbers stay `[placeholder]`. Sourced numeric claims cite a numbered source inline.
3. Storyline. Hook, problem, insight, evidence, solution, proof, close. Titles are action titles of 75 characters or fewer.
4. Design. Infer a fitting theme unless the user chooses one. Select layouts to fit the slide message, vary the sequence, and use a distinct opening and close. Avoid repeating a generic icon panel when a chart, diagram, image, timeline, KPI, or table would explain the point better.
5. Writing. Three to five bullets, 120 characters or fewer, plus speaker notes.
6. Self-review. Overflow, density, contrast, repetition, missing visuals, and weak titles are fixed before the deck is shown.

Switching theme is a deck-data update only; it does not call a model. The same slide content is recolored by `SlideRenderer`, and PPTX export reads the same theme tokens. With Auto selected, local drafts choose a repeatable, topic-based theme and layout sequence. Decks display a `frontier`, `model`, or `local` generation badge.

The designed-deck editor also includes an AI assistant for revising a selected slide or the whole deck. It returns a complete, validated deck update, which the editor autosaves; invalid model output is shown as an error instead of silently replacing the content.

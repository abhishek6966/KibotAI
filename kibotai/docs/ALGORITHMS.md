# Workflows

These are the algorithms the app runs. Each one lists inputs, steps, failures, and outputs. Tests cover the pure steps and do not call the public internet.

## Presentation designer

Inputs: prompt, optional slide count (3–15; otherwise 8, 11, or 14 from depth words), optional tone and theme.

1. Infer subject, audience, goal, and tone from the wording. Investors, classrooms, quarterly reviews, and customers each take a different audience line.
2. Pick one of the ten themes from a hash of subject + audience, and a motif/pattern so a second topic does not reuse both.
3. Choose a layout sequence from the fourteen layouts (the original nine plus quote, cards, full-bleed, process, comparison). Slide 1 is title. The last is close. No layout repeats the one before it.
4. Write an action title (≤75 characters) and at most five bullets (≤120). Known topics (monkeys, investor pitch, QBR) use a written pack of qualitative facts. Other topics use a hook → context → friction → insight → evidence → story → path → risk → close arc.
5. Attach a visual: icon, local studio photo with credit, KPI row, timeline, table, quote, cards, comparison, or a chart whose series is `[placeholder]` and whose values are not presented as measurements.
6. Self-review fixes consecutive layouts, long lines, missing visuals, weak titles, and any `%` that is not marked `[placeholder]` or cited. Theme ink/background contrast is checked at 4.5:1.
7. If a chat key exists, the same prompt is sent to the model. The reply is sanitized (fences, smart quotes, trailing commas, bad layout ids, truncation). If review still fails, the local deck is kept. Tier is `frontier` only when the model JSON passes. Changing theme in the editor writes the theme id and does not call a model.

Output: a deck record, library card, PPTX and PDF painted with the same theme colors.

## Image studio routing

1. The prompt is classified as photo, illustration, text-in-image, or logo. A connected provider that matches that class is chosen. A style or provider picked in the studio overrides the route.
2. Short prompts are expanded. Seed, negative prompt, and aspect ratio, including a custom `w:h`, are sent when that provider supports them. Capability flags say when a control must be hidden.
3. Edit requests are classified by a model when a chat key exists. The same phrases fall back to rules: background, upscale, outpaint, object removal, inpaint, or a general edit. If the provider cannot edit, a local pixel pass removes a near-corner background, scales by nearest neighbor, or expands the canvas.
4. After a file returns, a score checks the words of the prompt against the provider note and retries once when the note mentions a watermark or garbled text. The studio still streams the same progress lines.
5. Each save can point at a parent image. Search matches title, prompt, tags, and collection.

## Presentation data and review

1. A research note can carry figures only when the sentence includes a number and a parenthetical source. A CSV with a header and numeric column becomes a chart and is not marked `[placeholder]`. An empty or non-numeric table stays empty.
2. Layouts now include comparison, process, funnel, matrix, quote, team, roadmap, big-number, and image-led, beside the original nine. Charts can be bar, line, pie, donut, area, scatter, or combo in the renderer and in PPTX.
3. Diagrams are SVG: flow, cycle, org, venn. Without an image key, the deck style SVG is used, and every slide in that deck shares the style seed.
4. Before the deck is shown, titles over 75 characters and bullets over six or 120 characters are shortened. Contrast under 4.5:1 is reported. The report is the list of those fixes.
5. Presenter mode is `/slides/:id/present`: notes, timer, next slide, and arrow keys.

## Content plan, then a unique design

This step sits in front of the handover designer. `POST /api/decks` without `stage` still designs immediately.

1. `draftContentPlan` writes a title, 3–6 bullets, speaker notes, and a suggested visual (chart with placeholder data, image prompt, diagram, or artwork) from the topic. No unsourced percentages.
2. The content-plan editor saves that JSON on `Deck.planJson`. Nothing is designed until **Build the deck**.
3. `uniqueSignature` mixes the topic with a salt: theme family, font pair, accent, art style, chart style, and layout order. If that signature is already stored for the user, the salt changes. The row lives in `DesignSignature`.
4. `designFromApprovedPlan` keeps the approved words and applies that signature on the existing nine layouts. Image slides call the configured image provider and stream progress. If there is no key or the call fails, the slide keeps generated SVG artwork.
5. The designed editor, PPTX, and PDF then use that deck, including the signature colors and any image or SVG.

## Image generation

Inputs: prompt, ratio, count, optional model.

1. Northstar picks a connected model whose capabilities include `image`. If none, the client gets `no_image_model` and a Settings link. No placeholder picture is shown as a result.
2. The studio opens an event stream: reading the prompt, calling the provider, checking the file, saving. The frame is a shimmer at the requested aspect ratio. Cancel aborts the fetch.
3. OpenAI-compatible hosts (OpenAI, xAI, OpenRouter, and others) use `/images/generations`. Gemini and Imagen use the Gemini image APIs with the named aspect ratio. Stability uses the SD3 multipart endpoint. Hugging Face image model ids use the inference router. Fal and Replicate use their existing adapters.
4. The bytes must sniff as PNG, JPEG, GIF, or WebP. Anything else retries once with a tighter prompt, then a failure card.
5. The file is stored and a library row points at `/api/media/:id`.

## Other studios

Websites: `generateSite` writes real HTML from the brief and saves files the preview route serves. Documents: `draftDocument` writes markdown and docx/pdf export. Sheets: the grid posts to `/api/sheets` and exports xlsx with formulas where the sheet builder produced them. Research and compare call the connected chat or search providers and surface provider errors instead of invented citations. Video export runs only when a video-capable model or the local mix graph has a real file; the UI does not pretend a player is the render. Where a provider has no adapter, the screen says so.

## Agent runtime

See `docs/AGENT_ARCHITECTURE.md` for the loop, handoff, memory, skills, routines, permissions, and voice state machine.

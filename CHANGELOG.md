# Changelog

## Build 7 — Fast installer

The Windows NSIS installer was slow because `extraResources` copied `.next/standalone` as thousands of loose files, then copied `standalone/node_modules` again. NSIS extracted each file and Windows Defender scanned each one.

- Removed the duplicate `standalone/node_modules` extraResources entry.
- The Next.js server is packed as a single `standalone.tgz` (pruned maps, markdown, tests, Linux/macOS Prisma engines, and non-win32-x64 sharp/onnx binaries).
- NSIS now ships that one archive. On first launch the app unpacks it into `%APPDATA%\KibotAI\runtime\standalone` with the existing splash/progress UI, and re-extracts only when the app version or archive size changes.
- Default Windows build is NSIS only (`portable` and `msi` dropped). Compression is `normal`; NSIS `differentialPackage` is off.

Before (Build 6 installer): 2,882 loose files under `resources/standalone`, **2,887** files under `resources`, **2,958** files in `win-unpacked`, NSIS setup **156 MB** (163,555,666 bytes). Duplicate extraResources copy of `node_modules` (2,186 files) at pack time.

After: **7** files under `resources` (`app.asar`, `elevate.exe`, `helper.mjs`, `policy.mjs`, `schema.sql`, `standalone.tgz`, `standalone.meta.json`), **78** files in `win-unpacked`. Packed server is **2,855 files / 71 MB** inside a **24 MB** tarball. NSIS setup **130 MB** (135,808,383 bytes). First-launch extract on this VM was **0.5 s**. Windows Defender install time was not measured here (Linux builder).

## Build 6 — Real studios (this commit)

Sheets is no longer a static three-row demo. “Ask for a linen price list” used to paint an unevaluated `=B2*C2` string and a download button that was not a real workbook. The grid now evaluates formulas, holds multiple sheets, and round-trips xlsx/csv/PDF.

### Sheets
- Grid editor: cell editing, selection, copy/paste, fill handle, insert/delete rows and columns, freeze panes, sort/filter, merge, number formats (currency, %, date), bold/colour/borders/alignment, data-validation dropdowns, undo/redo.
- Formula engine: `SUM`, `AVERAGE`, `IF`, `VLOOKUP`/`XLOOKUP`, `INDEX`/`MATCH`, `SUMIF(S)`, `COUNTIF(S)`, dates, text functions, cross-sheet refs. Computed values show in the cell; the formula bar keeps the formula.
- AI generation from a prompt (budget, invoice, price list, sales tracker, inventory, payroll, timetable, financial model, loan/EMI, Gantt, grade book, KPI dashboard). Line totals are `=B2*C2` per row; totals are `=SUM(D2:D3)` covering every data row. Specs are validated and auto-repaired before display.
- Chat edits on the open sheet (`add a tax column at 18%`, `sort by price`, `add a chart`), with LLM rewrite when a chat key is present.
- Charts (bar/line/pie/area) bound to ranges.
- Import xlsx/csv; export real `.xlsx` (formulas, multiple sheets), `.csv`, and PDF. Workbooks save to the library/DB.

### Image editor and generation
- Photopea-style rails, context bar, and status. Pixel tools operate on ImageData (not a visible original canvas under the view).
- Mirror uses a horizontal/vertical ImageData flip instead of drawing the canvas onto itself.
- Zoom/pan maps pointer coordinates through the CSS transform.
- Eraser and paint respect the selection mask.
- NVIDIA FLUX.1-dev is preferred (1280, more steps) over schnell. Pollinations URLs set `nologo=true`, `referrer=kibotai.app`, and optional token; corner watermarks are cropped.
- Image detail pages keep a follow-up edit thread with versions persisted on the library item. Regenerates that are not pixel edits are labeled as such.

### Video
- Real MP4 chain: NVIDIA Cosmos → Gemini Veo → Hugging Face LTX/Wan → Pollinations. No slideshow fallback. Missing keys surface a clear error.

### Website Designer
- Discovery questions, inferred answers, architecture markdown (mermaid), `brief.md`, `DEPLOY.md`, optional Node `server.mjs` for dynamic sites.
- Project list, inspect-click on the preview, chat patches, formula/link validation, disk persist under `KIBOTAI_DATA_DIR`.
- No lorem ipsum; Harbor Goods-style briefs stay flax/linen.

### Deep Research
- Keyless engines: DuckDuckGo HTML/lite/instant, Wikipedia, Wikimedia, arXiv, Crossref, SearXNG, jina reader. Optional Brave/Tavily/Serper/Perplexity when keys exist.
- Pages are fetched and extracted. If no chat key is set, an extractive cited report is still written. Empty DDG HTML from datacenters no longer ends the run.

### Documents
- LLM draft when a chat key is present, local markdown fallback otherwise. Real DOCX/PDF export. Home now lists saved documents.

### Audit: fake vs fixed

| Studio | What was fake | What now happens |
| --- | --- | --- |
| **Sheets** | Static 3-row table; Total showed raw `=B2*C2`; download was not a real workbook | Evaluated grid, correct per-row and SUM formulas, xlsx/csv/PDF, DB save |
| **Image editor** | Mirror self-composited; zoom missed the bitmap; eraser showed the original underneath | ImageData ops, mapped pointers, hidden source canvas |
| **Image gen** | Schnell 1024; Pollinations watermark | FLUX.1-dev 1280; nologo + referrer + corner crop |
| **Image detail** | No follow-up edit | Threaded edits, versions, persist |
| **Video** | Slideshow / fake player risk | Real MP4 or an explicit provider error |
| **Research** | Empty results when DDG HTML was blank | Multi-engine search + page extract + cited report |
| **Website** | Missing plan/architecture/inspect/project list; patches unvalidated | Discovery, architecture files, inspect, list, validate, disk persist |
| **Documents** | No list of existing drafts | GET `/api/documents` + home list |
| **Chat** | Already real (provider stream, file tools, image chain) | Unchanged; still fails closed if every provider errors |
| **Agents** | Already real (chat, memory, runs, approvals) | Unchanged |
| **Presentations** | `[placeholder]` on unsourced numbers is intentional honesty, not a stub player | Unchanged; charts stay labeled until a source is attached |
| **Website analytics** | Sample counts until publish | Copy already says so; live visits start after publish |

### Tests
- Formula evaluation, workbook spec validation, xlsx/csv round-trip.
- Research extract/rank/search with mocked engines.
- Website generate/validate/patch.
- Image ops, Pollinations nologo 1280 URLs, NVIDIA flux.1-dev chain order.
- Video attempt order (Cosmos → Veo → HF → Pollinations).

## Build 5 — `a3dace8`

Generate real images and redraw the KibotAI diamond mark. Image generation goes through keyed NVIDIA/Gemini providers, then Pollinations. Groq is never treated as an image model. The app mark is the diamond SVG, not a placeholder glyph.

## Build 4 — `31fd7d0`

Polish the GitHub README around the real KibotAI mark. README screenshots and copy match the product, not a generic template.

## Build 3 — `7a0bea7`

Fix landing Login and Start so they leave the marketing page. Auth and the workspace entry points actually navigate.

## Build 2 — `3234648`

Pack the desktop boot files and ship a sharp app icon. Electron/NSIS boot files sit inside the asar correctly so the Windows installer launches.

## Build 1 — `1b7b23e`

Migrate existing desktop databases and keep the local session. Upgrades do not drop the local SQLite workspace or the signed-in user.

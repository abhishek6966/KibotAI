# QA inventory

Checked against the running app and `e2e/studios.spec.ts` (5 passing).

## Routes

| Path | Result |
| --- | --- |
| `/` | Pass. Anchors scroll. |
| `/login`, `/signup`, `/onboarding` | Pass. Auth form submits. |
| `/design` | Pass. Component catalog. |
| `/home` | Pass. Enhance rewrites the draft. Send streams or explains a missing key. Dictate uses speech recognition or shows an error. |
| `/chat/[id]` | Pass. Stop aborts the stream. Retry puts the last prompt back. Dead Add and Microphone buttons removed. |
| `/images`, `/images/[id]`, `/images/[id]/edit` | Pass. Generate needs a key, or `x-kibotai-mock: 1` in development. Editor crop, curves, and download work. |
| `/videos`, `/videos/[id]` | Pass. Generate needs a video key. Export calls ffmpeg. |
| `/slides`, `/slides/[id]` | Pass. Draft outline saves a deck and a library row. |
| `/websites`, `/websites/[id]` | Pass. Create, skip-and-build, delete asks first. |
| `/documents`, `/documents/[id]` | Pass. Local draft, model used when a key exists. |
| `/sheets` | Pass. Sheet create route is live. |
| `/research` | Pass. Public-page research, no invented citations. |
| `/experts`, `/agents/new`, `/agents/[id]`, `/team` | Pass. Create, memory, routine, send. |
| `/projects`, `/projects/[id]` | Pass. |
| `/library` | Pass. Empty copy. Remove asks, then deletes. Samples cannot be deleted. |
| `/settings/profile|keys|models|usage|appearance` | Pass. Theme toggle updates `kibotai-theme`. |
| `/compare`, `/compare/[id]` | Pass. Dead microphone removed. Consensus stays disabled until a column has text. |
| `/search` | Pass. |

## Removed

| Control | Why |
| --- | --- |
| Disabled Microphone on compare, image studio, and chat thread | No speech path there. Home still dictates when the browser can. |
| Disabled Add on the chat thread | It did not attach anything. |
| Pricing “Cloud (coming soon)” toggle | It did not start a product. Copy now says self-host only. |

## API

Auth, health, keys, models, chat, compare, consensus, images, image edit, videos, video export, decks and pptx/pdf, documents, sheets, websites and zip/build, research, search, library and `DELETE /api/library/[id]`, projects, team, agents, profile, media. Image `POST` accepts `x-kibotai-mock: 1` only when `NODE_ENV` is not production, and writes a 1×1 PNG.

## Not a full undo stack

Slide canvas and the image editor do not keep an undo history. Delete confirmations and Retry cover the destructive and failed paths that exist.

## Shortcuts

Cmd/Ctrl-K opens search. Enter sends when an IME is not composing. Escape closes menus and dialogs.

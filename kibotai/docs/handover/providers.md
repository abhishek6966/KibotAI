# Provider router and gateway

Northstar is the product name of the router (`lib/brand.ts` `routerName`). Do not rename it in the UI.

## Key detection

`lib/providers/detect.ts` `detectPrefix(raw)`:

| Prefix or shape | Provider id |
| --- | --- |
| `sk-ant-` | anthropic |
| `sk-or-` | openrouter |
| `sk-proj-` | openai |
| `gsk_` | groq |
| `xai-` | xai |
| `AIza` or `AQ.` | google |
| `pplx-` | perplexity |
| `r8_` | replicate |
| `fal-` or `uuid:secret` | fal |
| `hf_` | huggingface |
| `nvapi-` | nvidia |
| `csk-` | cerebras |
| `fw_` | fireworks |
| `AKIA` | bedrock |
| JSON `type: service_account` with `client_email` | vertex |
| `http://127.0.0.1` or `localhost` | ollama |
| anything else, including bare `sk-` | `ambiguous` |

`ambiguous` must open the picker (`ambiguousChoices`). `resolveKey` in `lib/providers/keys.ts` throws `ChooseProviderError` (HTTP 409) instead of probing Mistral, Together, and Fal. That was the AQ. bug: an `AQ.` token used to be `ambiguous` and those probes returned 401.

`probeLikely: true` is the explicit "Try likely matches" button for `sk-` keys. It probes openai, stability, deepseek, together, mistral, groq in parallel with a 6 second timeout. Do not call that automatically.

Provider records live in `lib/providers/catalog.ts` plus `lib/providers/extras.ts`. Kinds: `openai`, `anthropic`, `gemini`, `fal`, `replicate`, `image`, `azure`, `bedrock`, `vertex`. OpenAI-compatible kinds share `streamChat` in `lib/providers/chat.ts`.

Google list and chat try, in order, `x-goog-api-key`, `Authorization: Bearer`, then `?key=` for `AIza`. Vertex JSON signs a JWT (`vertexAccessToken`) and calls the publishers models API. Bedrock signs with SigV4 (`lib/providers/sigv4.ts`) and calls `ListFoundationModels` / Converse. Azure needs `baseUrl` + `api-key`.

Extra fields are packed by `lib/providers/credential.ts` and stored inside the encrypted blob. `loadKeys` (`lib/server/store.ts`) returns the decrypted string. Chat unpacks it.

## Save flow

1. `POST /api/keys` parses the body.
2. `resolveKey` detects or uses the chosen provider and calls `listModels`.
3. `classifyAll` (`lib/providers/assign.ts` + `classify.ts`) tags capabilities.
4. Upsert `ApiKey`, replace `CachedModel` rows, `refreshAssignments`.
5. Response lists models. The raw key is not returned.

Friendly failure copy is `keyErrorCard`. `errorFrom` reads and discards the provider body so it cannot leak into the card.

## Catalog

`GET /api/catalog` merges:

- `lib/catalog/openrouter-snapshot.json` (live fetch was 471 models when the snapshot was saved)
- `lib/catalog/huggingface-snapshot.json` (133 models)
- the user's `CachedModel` rows (`source: "connected"`, `needsKey: false`)

`needsKey` is false for OpenRouter rows only when an `openrouter` key exists, and for Hugging Face rows only when a `huggingface` key exists. Snapshots are the offline catalog. Refreshing them means fetching those public URLs again and replacing the JSON. Do not invent model ids.

`lib/catalog/public-models.ts` `loadPublicModels` is the marketing marquee only (top names, not the settings browser).

## Northstar choose

`chooseModel` in `lib/server/store.ts`:

1. Load cached models and assignments.
2. `classifyIntent` (`lib/providers/router.ts`) maps the prompt to a use case (video, slides, websites, documents, images, code, research, else chat).
3. `pickModel` honors a locked assignment, else `rankModels`.
4. `fallbackModels` returns up to three models.

`streamTurn` (`lib/gateway/stream-turn.ts`) walks that chain. For each model it loads the provider key. Missing key skips. A thrown `ProviderError` with `retryable: false` (401/403) does not retry. Retryable errors try once more, then the next model. A `fallback` SSE event fires between models. If tokens were already streamed, the error is thrown instead of silently switching.

Chat route (`app/api/chat/route.ts`) order:

1. Persist the user message.
2. Image intent → `generateImage` or a "no image model" message.
3. File intent → `resolveChatFile` / `buildChatFile` without asking the model when the user points at an earlier reply.
4. Video, slides, websites, documents intents that are **not** file exports → a link into that studio. This still steals some "make a deck" phrasings before an agent sees them. Agent dock does not use this route.
5. Else `chooseModel` + `contextualize` (`lib/server/memory.ts`) + `streamTurn`.

`contextualize` prepends a system message: KibotAI identity, skill guidance, user facts, folded summary, related notes. It tells the model that KibotAI creates Office files itself.

## SSE shape

`streamChat` yields `{ type: "delta", text }`, `{ type: "usage", usage }`, or throws `ProviderError`. The chat route forwards deltas to the browser and stores the assistant message on `done`.

Client parser: `readEventStream` in `lib/client.ts`. Non-OK responses throw `Error(body.error)`. The dock catches that and uses `explainSendFailure` so the card does not show Prisma JSON.

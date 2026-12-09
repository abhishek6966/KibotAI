# Agent architecture

Each agent is a named worker with its own instructions, model, tools, memory, routines, voice, and permission row. The same loop runs in the dock, on the agent page, in the group room, and on a live call. Closing the panel does not cancel the in-flight job. Stop cancels only that agent.

## Loop

Inputs: agent record, sibling agents, recent messages, the user text, a `complete` function, tool handlers, and budgets. Defaults are 30 steps, a 12-step plan, and 150 tool calls (`lib/agents/budgets.ts`). Callers can pass a smaller budget. A cancel flag still stops only that agent.

1. Emit an acknowledgement before any model call: “On it…”.
2. Build the system prompt from instructions, memory, enabled tools, and the presentation-designer skill when the text asks for a deck.
3. Call the model. Read one `PLAN:` line, one `TOOL:` or `DELEGATE:` line, or `NEEDS INPUT:`.
4. If the line was injected inside an untrusted tool result, drop it.
5. If the agent needs input, stop and mark the thread waiting.
6. If the tool is denied for this agent, write an audit row with `deny` and do not run the tool. A deny stays until Settings grants it again.
7. Run at most one tool or one handoff. Quote the result back inside `<untrusted>` tags.
8. Check the result. If it is empty or the reply claims completion (`done`, `sent`, `published`) without a tool result, artifact, or specialist reply, ask the model once to drop the claim. The user-facing text then says it is not verified.
9. If the model asked for another tool and the cap is not reached, continue. Otherwise stop.
10. Persist the assistant message and any artifact (deck, image, document, site). The dock shows a file card and an unread badge if the panel is closed.

Outputs: text, plan, notes, delegations, artifacts, verified flag, needs-input flag.

Background: the route starts the loop and keeps the promise on `globalThis` while SSE tails the event list. An aborted browser stream stops delivery, not the loop. Stop adds that agent id to an in-memory set the loop checks, and does not pause anyone else.

## Collaboration

`splitTasks` marks the first selected agent as lead and the rest as specialists. A lead may emit `DELEGATE: Name | task`. The specialist runs with no further siblings. Their reply is quoted, not treated as permission. The group room (`/team` and the call on that page) streams each voice, then a handoff line from the lead to the next agent. Agents do not share memory rows.

## Memory, skills, routines, permissions

Memory rows belong to one `agentId`. List, edit, and delete go through `PATCH /api/agents/:id` (`memory`, `memoryUpdate` + `memoryId`, `forget`). A write never selects another agent’s rows.

Skills: the router loads at most three short sections for the studio and prompt. `presentation-designer` loads for deck language. Users edit custom skill text in Settings; the library text is a summary, not a copied upstream file.

Routines store a five-field cron. “every Monday 9am” becomes `0 9 * * 1` via `phraseToCron`. A routine does not grant a tool. Pause and delete are per routine id.

Permissions are a matrix of allow / ask / deny. `revokePermission` writes deny for one key on one agent. Terminal `deny` returns before `execFile`.

## Checkpoints

After every completed plan step the orchestrator can write a snapshot: step number, completed ids, scratchpad, and status. `AgentRun` stores that JSON. Pause, resume, and cancel go through `POST /api/agents/:id/runs`. A process restart reads `resumePoint` and continues after the last completed step instead of starting over. The activity page shows the timeline.

## Tools

`lib/agents/tools/registry.ts` lists search, fetch (HTML stripped to text), code, file read, file write, document, image, slides, and HTTP connectors. Each tool has a risk. High-risk tools ask unless a standing permission is `allow`. A `deny` never runs. File paths must stay inside the workspace root. On a hosted deploy, code runs in a `node:vm` timeout with no child process and no shell. On the desktop, code runs as a short-lived Node process in a temp directory with a memory cap and a timeout.

## Background work

The Electron tray already keeps the Next server up when the window closes. `instrumentation.ts` starts an in-process worker on Node. Every minute it queues routines whose `nextRunAt` has passed, writes an inbox row, and advances the cron. Hosted Render uses the same in-process worker. The inbox is `/agents/activity`.

## Memory

After a run or a call, `extractMemories` pulls decisions and preferences. Recall uses TF-IDF and a MinHash near-duplicate check when no embedding key is configured. A saved embedding vector can replace that score later; the local vector is the fallback. Scope is `agent` or `team`. Team rows are visible to every agent of the user. Forget deletes one row. The call transcript is passed through the same extractor.

## Verification

Before a reply is treated as done, `verifyAgainstGoal` checks that a “code ran” claim has a code-tool result, that cited URLs were fetched, that the text does not assert both directions of the same claim, and that JSON or markdown matches the requested shape. A failure revises the draft up to `verifyRetries` (default 2). After that the run status is `needs-input` and the user gets one specific question.

## Approvals and the audit log

Risky actions pause. The approval card in the agent rail and on `/agents/activity` records approve or deny. `AgentApproval` and `AgentAudit` keep the timeline. Standing per-tool permissions live on the agent. Send, delete, spend, exec, and external writes are high risk.

## Parallel collaboration

`waves` groups plan steps that do not depend on each other. With `parallel: true`, those steps run together. A reviewer pass flags thin answers, unsourced percentages, and results that never mention the goal. Opposite claims (increase/decrease, approve/reject) stay unresolved until a person picks a source. The shared scratchpad is the checkpoint text.

## Voice

Barge-in is a `speech-start` or `barge-in` event while the agent is speaking or thinking. `shouldInterrupt` is true in that case and playback must stop. Tokens append to the live caption. Tool events become a short spoken status. When the call ends, captions are saved as memory.

## Provider tests

`POST /api/providers/test` with `{ "kind": "llm" | "image" | "embeddings" | "tts" | "stt" }` uses the saved key and reports pass or fail. Unit tests mock `fetch`. A real call is opt-in:

```bash
LIVE_PROVIDERS=1 LIVE_PROVIDER_KEY=... LIVE_PROVIDER_URL=https://... LIVE_PROVIDER_KIND=llm npx vitest run tests/live/providers.live.test.ts
```

Without `LIVE_PROVIDERS=1` that file is skipped, so CI does not call the network.

## Voice

See the state machine in `lib/agents/voice-machine.ts`.

Phases: idle → permission → connecting → listening or push-to-talk → thinking → speaking, plus muted, error, ended.

Rules:

- A call asks for the microphone first. Denial stays on an error card. Electron allows `media` and `microphone` in the session permission handler.
- `chooseVoiceMode` picks OpenAI Realtime, Gemini Live, or xAI when that provider is connected. OpenAI gets a short-lived client secret from `/v1/realtime/sessions`. The long-lived key never goes to the browser. If the session call fails, or the provider is Gemini or xAI (their live sockets would expose the key), transport falls back to the pipeline: browser speech recognition, the same agent loop, then provider TTS (`/v1/audio/speech`) or `speechSynthesis`.
- Empty transcripts do not start a turn. A final transcript does.
- Barge-in (speech while speaking or thinking) stops audio and returns to listening.
- Mute remembers the phase and restores it. Hang up ignores later speech.
- Push-to-talk ignores open-mic finals until the button releases.
- Captions are appended in the call and copied into the agent thread.
- The mascot uses listening, thinking, and talking. Talking mouth height follows the audio amplitude.
- Tool work during a call uses the normal chat route, so a spoken “make me a deck” creates a real deck and a file card.

Per-agent `voiceJson` stores voice id, rate (0.7–1.4), and push-to-talk. Settings and the agent page can change it.

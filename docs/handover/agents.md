# Agents, dock, wizard, permissions

## Dock state (fixed on main in `03e4a3d`)

`components/agents/dock.tsx` keeps `ThreadMap` (`lib/agents/dock-state.ts`).

- Key is `agentId`.
- Each thread has `conversationId`, `turns`, `paused`, `draft`, `status` (`ready | working | waiting | done | error`).
- `setPaused(map, id, true)` does not change other ids.
- `reactInThread` toggles an emoji on one message id inside one agent. The same message id on another agent is a different turn.
- Cache key `kibotai-agent-thread:<agentId>` in `localStorage`.
- Whenever the panel opens or changes agents, `GET /api/agents/:id/thread` refreshes the latest 40 messages and merges them by database id, preserving local-only turns and UI fields.
- Send posts `{ content, quote, conversationId }` to `POST /api/agents/:id/chat` and stores `ready.conversationId`.
- `done` returns the persisted user and assistant message ids; the dock replaces optimistic ids so reactions persist across reloads.
- A fresh thread response restores `working` from the active run lock. Pause state remains per-agent in `localStorage`.
- Pause is per thread. Stop aborts that agent's `AbortController` and sets **that** thread paused.
- Rail dot is amber when that agent is paused, emerald otherwise.
- Failed turns (`failed: true`) render a card with Retry and Open Settings (`/settings/keys`) and **no** `ReplyActions`.
- `explainSendFailure` maps missing key, Gemini rejection, rate limit, network, and Prisma dumps. Prisma text must not appear in `detail`.

Tests: `tests/dock-threads.test.ts`.

The persistence/reload edges above are covered by `tests/dock-threads.test.ts`. Different agents retain separate turn arrays even when message ids coincide.

## Wizard

`components/agents/wizard.tsx`, page `app/(workspace)/agents/new/page.tsx`.

Uncommitted work on the branch (if present in your tree) expands the wizard to questions: purpose, jobs, audience, tone, tools, models, memory, access, limitations, approval, questions to ask, schedules, collaborators, success, plus suggested answers and templates from `GET /api/agents`.

Committed `POST /api/agents` only persists name, description, instructions, modelRef, tools, mascot, templateKey. It does **not** persist skills, routines, permissions, or memory on/off. A "blank" agent is allowed (no `templateKey`).

Templates: `lib/agents/templates.ts` (`ada`, `juniper`, `rowan`, `sable`, …). Seed creates Ada (`search`, `document`, `delegate`) and Juniper (`document`, `delegate`).

## Runtime

`lib/agents/runtime.ts` `runAgentTurn`:

1. System prompt from `buildAgentSystem` (name, instructions, memories, tool list, delegate hint, untrusted-fence rule).
2. `complete(messages)` is the model call (`completeChat` in the chat route).
3. If the text contains `NEEDS INPUT:`, return that question. No tool.
4. If it contains `TOOL: name | arg` or `DELEGATE: Name | task`, run one tool or one child turn.
5. Depth stops at 2. Tool output is fenced and a second completion writes the user-facing answer.
6. There is no instant ack, no loop until done, no background job when the panel closes, and no cancel token inside `runAgentTurn` beyond the HTTP abort.

`lib/agents/loop.ts`, `workers.ts`, `approvals.ts`, `messages.ts`, `recall.ts`, `skills.ts` exist as helpers. They are not the dock's main loop.

Permissions: `lib/agents/permissions.ts`. Keys: search, document, image, slides, website, delegate, send, delete, pay, submit, terminal, projectFolders. `send`, `delete`, `pay`, `submit`, `terminal`, `projectFolders` default to `ask`. `revokePermission` sets `deny`. The matrix UI is `components/agents/permissions-matrix.tsx` (wired from settings). Revoke calls `PATCH /api/agents/:id` `{ revoke }` or `{ revokeAll }` and writes `AgentAudit`.

Safety rules that are already true and must stay true:

- Do not send email, Slack, or chat messages without an approval card. Drafts only.
- Do not write or delete local files, run terminal commands, or open Chrome without `approved: true`.
- Do not show vault ciphertext to a model.
- Do not claim a tool finished if the handler threw. Surface `explainSendFailure` and Retry.

## What the user still wants (runtime)

See `docs/handover/backlog.md` items for ack, task loop, background jobs, memory UI, skills, routines, handoff, group room, and stop. The group room is not `/team` today. `/team` is a one-shot SSE feed.

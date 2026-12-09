# Agent integration inventory

## Existing request paths

| UI / feature | Existing implementation | Current behavior |
| --- | --- | --- |
| Centre chat | `components/chat/*` → `POST /api/chat` → `lib/gateway/stream-turn.ts` | Uses Northstar model selection and the configured provider adapters. This route was not changed. |
| Agent panel | `components/agents/dock.tsx` → `POST /api/agents/:id/chat` | Persists the user turn, loads the selected agent and permitted collaborators, acquires exclusive run locks, and uses the configured model chain through `completeTurn` / `completeChat`. |
| Agent history | `GET /api/agents/:id/thread` | Loads saved messages for the selected agent conversation; now also returns saved run trace metadata. |
| Agent model selection | `lib/server/store.ts`, `lib/providers/router.ts`, `lib/providers/chat.ts` | Uses the existing model assignments, stored credentials, and provider fallback chain. No model or provider was added. |
| Agent memory | Prisma `Agent` / `Memory`; `/api/agents` and `/api/agents/:id/chat` | The agent's saved memory is loaded for its run; the Synthesizer receives it as style context, not evidence. |
| User workspace | `lib/agents/workspace.ts`; agent `workspace` tool | Searches bounded, redacted excerpts from the signed-in user's conversations/messages, agents/memories, projects/files, documents, decks, websites, routines, facts, skills, jobs, library, and team runs. |
| Workspace changes | Agent `manage` tool; `POST /api/agents/:id/approvals/:approvalId` | Supports approved create/edit/build/delete actions on owned documents, decks, websites, conversations, memories, and project files. Changes ask by default; manage and delete permissions can be configured separately. |
| Routines | `lib/worker.ts`, `prisma/schema.prisma` `Routine` | A periodic worker runs due routines with per-agent locks, a 10-minute limit, and a 100,000-token measured/estimated budget. It still uses the routine worker path, not the full Supervisor/Planner workflow or workspace approval flow. |
| Team page | `app/(workspace)/team/page.tsx` → `POST /api/team` | Runs selected agents sequentially under exclusive locks, with shared tool, time, and token limits; a busy selection returns an error instead of interrupting another run. |
| Project terminal | `app/api/terminal/route.ts`, `lib/terminal/policy.ts` | Validates commands against the project root and asks for approval for commands classified as requiring it. Not changed. |
| Agent error UI | `lib/agents/send-error.ts`, `components/agents/dock.tsx` | Maps failed sends to a safe error card. Detailed persisted step-level failure recovery is not part of this change. |

## Old → new mapping

| File | Old | New |
| --- | --- | --- |
| `lib/agents/runtime.ts` | One completion, then at most one tool call or delegation. | Bounded tool/result feedback loop, per-agent action cap, shared tool-call budget, repeated-call guard, safe tool-error feedback, chat-history tool support, and trace entries. |
| `lib/agents/orchestrator.ts` | Did not exist. | Adds separate Supervisor, Planner, Researcher / Analyst-Coder, Verifier-Critic, and Synthesizer model stages. The Planner assigns up to four ordered steps; a failed review can trigger one targeted retry. |
| `app/api/agents/[id]/chat/route.ts` | Called the one-pass runtime and persisted only notes/delegations. | Calls the coordinator through the existing Northstar/provider chain, filters tools by the agent permission map, streams plan/progress/approval/team messages, persists the trace, and enforces exclusive locks plus 10-minute / 100,000-token run caps. |
| `lib/agents/workspace.ts` | No shared agent workspace retrieval or mutation layer. | Adds bounded user-scoped workspace search, secret redaction, path/size validation, and typed actions with ownership checks. |
| `app/api/agents/[id]/approvals/[approvalId]/route.ts` | No persisted workspace-action approval flow. | Claims pending decisions once, rechecks ownership and permissions, executes approved actions, and records outcomes. |
| `lib/agents/locks.ts`, `prisma/schema.prisma` | No exclusive assignment lock. | Adds per-agent run locks with stale-lock cleanup, plus persisted approvals and run-grouped team messages. |
| `app/api/team/route.ts`, `lib/worker.ts` | Team and routine execution could overlap with panel assignments. | Claim the participating agents before work, reject/defer busy assignments, enforce run limits, and release locks in `finally`. |
| `app/api/agents/[id]/thread/route.ts` | Returned messages without run metadata. | Returns saved trace and AI-review status for assistant messages. |
| `components/agents/dock.tsx` | Displayed a single answer and ignored coordination progress. | Shows plan acknowledgement and role activity, reduces the buffering indicator to one animated phase word, preserves manual upward scrolling, and offers a compact jump-to-latest button. It also displays expandable run traces and agent handoffs. |
| `lib/agents/dock-state.ts` | Had no run trace or activity fields. | Adds typed trace metadata and transient activity state. |
| `lib/agents/history.ts` | Did not exist. | Detects conversation-count requests, formats unambiguous thread counts, and extracts title/summary search terms. |
| `lib/agents/permissions.ts`, `components/agents/permissions-matrix.tsx` | Had no Chat history or workspace mutation permissions. | Adds read-only history/workspace access, approval-by-default management, separate delete permission, and explicit pre-approval controls. |
| `app/api/agents/route.ts`, `lib/agents/runtime.ts` | Did not expose broad workspace retrieval or typed content actions. | Exposes permission-filtered history, workspace, and manage tools with clear boundaries on secrets and unsupported operations. |
| `tests/agents.test.ts`, `tests/agent-locks.test.ts`, `tests/workspace.test.ts` | Covered one-pass delegation and input requests. | Covers bounded feedback, role coordination, serial handoffs, lock ownership/busy handling, path validation, and approval defaults. |
| `tests/agent-history.test.ts` | Did not exist. | Covers count-query recognition, title-term extraction, count wording, and permission behavior. |
| `README.md` | Described the older coordinator and its missing capabilities. | Documents collaboration, workspace scope, approval defaults, run limits, and remaining boundaries. |
| `docs/CHANGES.md` | Did not record this integration. | Records the behavior changes and final validation results. |
| `docs/AGENT-INTEGRATION-NOTES.md` | Did not contain this inventory. | Records request paths, old-to-new mapping, baseline status, and known gaps. |

## Baseline and verification notes

- The existing handover inventory (`docs/handover/agents.md`) documented the prior one-pass runtime. A pre-change test run and screenshot-flow baseline were not captured in this session.
- Final validation passed: 25 test files / 93 tests, TypeScript typecheck, Prisma validation/generation, and ESLint on changed files.
- The full ESLint run still reports existing errors in `desktop/electron` CommonJS files; no changed file is implicated. No new billable live model request was sent.
- No live Groq or xAI behavior was tested.

## Scope and known gaps

- This remains the existing Next.js app and Northstar provider path. No xAI adapter, model catalog, credentials, or model ids were added.
- The six role prompts are separate calls using the configured model; they are not six separately registered bot records. Existing agent records remain the available specialist roster.
- The `history` tool matches conversation titles/summaries and can return up to 80 messages (capped at 8,000 characters); workspace search separately finds bounded message excerpts and does not load the entire database into a prompt.
- Explicit collaborators are assigned serially with prior results passed as handoffs. Automatic delegation remains bounded by the lead agent's enabled `delegate` permission.
- Verification is an AI consistency review. It is not deterministic recomputation and must not be presented as proof of numerical correctness.
- Each run is capped at 10 minutes, 100,000 measured/estimated tokens, and a shared 40-tool-call budget. Token limits are not dollar-cost guarantees. Runs are not resumable, and per-step retry UI is not implemented.
- Routine scheduling retains its own runtime; routines use the locks and run caps but do not use the full coordinator or workspace-action approval flow. Connector grants and terminal-root enforcement also remain separate.
- Agents cannot access credentials, account-security/billing data, other users' content, arbitrary filesystem paths, or unrestricted terminal execution through the workspace tools.

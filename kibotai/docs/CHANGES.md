# Changes

## Agent coordination

- Replaced the agent-panel runtime's single-action behavior with a bounded feedback loop. Tool results and safe tool errors are returned to the model; identical actions are limited and runs stop at the action/tool-call budget.
- Added role-based Supervisor, Planner, Researcher / Analyst-Coder, Verifier-Critic, and Synthesizer stages to the existing agent chat endpoint.
- Reused the existing selected model, credentials, Northstar fallback chain, and tool handlers. No provider adapter, model catalog, database schema, or center-chat route was changed.
- Filtered agent tools through their existing permission maps. Added a pre-work plan acknowledgement, live role/activity updates, and persisted trace metadata visible when reopening the thread.
- Passed saved agent memory to planning and synthesis as style context, not as evidence.
- Added a permission-controlled, read-only history tool that returns counts or retrieves a title/summary-matched conversation (up to 80 messages) for the signed-in user.
- Replaced the native trace disclosure marker with a styled expandable control.
- Added scroll-to-latest behavior and an accessible animated thinking/activity indicator to the agent conversation panel.
- Added focused tests for iterative tools, failure replanning, repeat limits, specialist assignment, verification retry, and acknowledgement order.
- Verification currently means model consistency review only; it is not deterministic proof. Persistent resume/pause state, cost caps, connector approval unification, and routine integration remain out of scope.

## Validation status

- Full suite: 23 test files, 86 tests passed.
- TypeScript typecheck passed.
- ESLint passed for all changed TypeScript files.
- No live model call was made for validation.

## Agent workspace and collaboration

- Added bounded, redacted search over the signed-in user's saved chats/messages and KibotAI workspace records, plus typed create/edit/build/delete actions for supported content. Secret files, credentials, account-security/billing data, other users' content, and arbitrary filesystem/terminal access are excluded.
- Added persisted approve/deny cards for workspace changes. Management asks by default; delete permission is separate, and ownership and current permissions are rechecked when an approval executes.
- Added sequential collaborator handoffs, persisted agent-to-agent messages, and exclusive per-agent locks across panel, Team-page, and routine runs. Busy agents are rejected/deferred instead of interrupted; locks release when runs finish.
- Added 10-minute, 100,000 measured/estimated token, and 40 shared tool-call run limits. These are usage bounds, not dollar-cost guarantees. Routines use locks and limits but retain their separate runtime.
- Added focused tests for serial handoffs, lock contention/ownership, workspace path limits, and approval defaults.
- Simplified the agent buffering indicator to one animated phase word and added a compact jump-to-latest button that appears when the conversation is scrolled upward.

## Validation status

- Full suite: 25 test files, 93 tests passed.
- TypeScript typecheck and Prisma schema validation/client generation passed.
- ESLint passed for changed files. The full lint command still reports pre-existing CommonJS `require()` errors in `desktop/electron`.
- Prisma's normal `db push` wanted to drop populated SQLite FTS virtual tables, so the local database received only additive schema changes and the existing FTS tables were preserved. No live model request was used for validation.

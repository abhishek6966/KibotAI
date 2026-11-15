# OAuth, MCP, and the desktop helper

## OAuth (PKCE)

Code: `lib/oauth/flow.ts`. Routes: `app/api/oauth/start`, `callback`, `revoke`, `test`. Client setup: `POST /api/connectors/setup`.

Providers in `OAUTH_PROVIDERS`: Gmail, Google Calendar, Drive, Sheets, Notion, Slack, GitHub, Figma, Canva, Outlook. Each row has authorize URL, token URL, optional revoke URL, scopes, a console link, and a test URL. Google rows send `access_type=offline`, `prompt=consent`, and `include_granted_scopes=true`.

Flow:

1. User saves `clientId` and client secret. The secret is encrypted with `encryptSecret` into `OAuthApp.secretCipher`.
2. `GET /api/oauth/start?connector=` builds state `{ userId, connectorId, verifier, exp }` and signs it with HMAC-SHA256 using `AUTH_SECRET` (`signState`). The verifier is a 32-byte base64url random string. The challenge is `BASE64URL(SHA256(verifier))` (`S256`).
3. The browser goes to the provider. Redirect URI is `{origin}/api/oauth/callback`.
4. Callback checks the HMAC and expiry (`readState`), exchanges the code (`exchangeToken`), and stores access and refresh tokens encrypted on `OAuthToken`.
5. `shouldRefresh` is true when `expiresAt` is near. Refresh uses the same token endpoint. Revoke calls the provider revoke URL when one exists, then deletes or marks the row.
6. `POST /api/oauth/test` decrypts the access token, refreshes if needed, and hits `testUrl`.

Grants are separate from tokens. `ConnectorGrant.decision` is `allow` or `deny` per agent. `grantDecision` in `lib/assistant/suite.ts` checks the agent id. A deny stays until the user grants it again.

Messages, email, and calendar writes must stay drafts. The assistant suite (`docs/ASSISTANT.md`) never auto-sends. Payment data lives only in `VaultAsset` and only the name is eligible to be shown.

## MCP

`lib/assistant/mcp.ts` and `parseMcpEndpoint` in `lib/assistant/suite.ts`.

- URL transport: HTTP POST JSON-RPC `tools/list`, Accept JSON or SSE, 8 second timeout. The auth header is stored encrypted on the grant (`headerCipher`), not in the prompt.
- Stdio transport: `spawn(command, args, { shell: false })` with `safeEnv`. One program name, not a shell string. Stdin gets one JSON line. Timeout 8 seconds.
- Tool descriptions are wrapped in `fenceUntrusted` before any model sees them. Treat them as data.

`POST /api/connectors/mcp` is the "test connection" button.

## Desktop Helper and Electron

Read `docs/DESKTOP.md` first. Files:

| File | Role |
| --- | --- |
| `desktop/electron/main.js` | Window, tray, single instance, `kibotai://` links, shortcut, crash log, auto-update placeholder. |
| `desktop/electron/preload.js` | Narrow bridge to the renderer. |
| `desktop/electron/host-server.mjs` | Starts Next on 47231 or attaches if something already listens. |
| `desktop/electron/logic.mjs` | `dataDir()` → `%APPDATA%\KibotAI` on Windows. |
| `desktop/electron/prepare-data.mjs` | Copies standalone server into the package. |
| `desktop/helper.mjs` | File, terminal, and Chrome actions. |
| `desktop/policy.mjs` | Path and command policy shared with `lib/terminal/policy.ts`. |
| `desktop/electron/package.json` | electron-builder NSIS + MSI + dmg + AppImage. `signAndEditExecutable` is false. |

Permission model:

- There is **no pairing code**. Embedded mode skips pairing and still requires `approved: true` for writes, deletes, terminal, and Chrome.
- System paths are blocked (`isSystemPath`).
- Commands use `execFile` with the shell disabled. No pipes, redirects, or `cmd /c`.
- Chrome opens only `http:` and `https:` URLs, and only after Approve once.
- Approvals use the same cards as the web helper (`lib/agents/approvals.ts`). Denials are sticky until the user grants again.
- Audit lines go to `helper/audit.log` in the data dir and to `AgentAudit` when the request came through the app.
- Closing the window hides it. The tray keeps the Node server alive so routines can keep running. Quit from the tray stops everything.
- Launch at startup is opt-in. Global shortcut is Ctrl+Alt+K (Cmd+Alt+K on macOS).
- `kibotai://chat` and `kibotai://settings/desktop` are the only deep links that navigate. Anything else is ignored.
- Auto-update is electron-updater pointed at GitHub owner `kibotai` / repo `kibotai`. That repository placeholder is not the real remote. Signing is documented in `docs/DESKTOP.md` and is off.

Cloud computer (Docker, Fly, E2B, Modal, a hosted browser VM) is **cancelled**. Do not add it back. Agents use this PC through the helper only.

## Build commands

```bash
npm run desktop:dev
npm run desktop:smoke
npm run desktop:build:win    # next build, then electron-builder --win nsis msi
npm run desktop:build:mac
npm run desktop:build:linux
```

Windows NSIS and MSI need Windows (or Wine). CI is `.github/workflows/desktop.yml`, triggered by tags `v*`. A Linux cloud agent can produce `desktop/electron/dist/win-unpacked/KibotAI.exe` and may fail on NSIS/WiX. Do not commit `desktop/electron/dist` (it is large and the unpacked app can contain a generated `.env`).

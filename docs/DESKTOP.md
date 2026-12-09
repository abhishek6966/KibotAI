# KibotAI desktop

The desktop app is Electron. It starts the Next.js server on this machine, stores the SQLite database in the user data folder, and keeps agents and routines running after the window closes. The Desktop Helper is inside the app. There is no pairing code. Writes, deletes, terminal commands, and Chrome still wait for an approval, and the same permission and audit rules apply.

## Scripts

From the repository root, with Node.js 22:

```bash
npm install
npm --prefix desktop/electron install
npm run desktop:dev
```

`desktop:dev` opens the window and starts the local server when port 47231 is free. If a server is already listening, the window attaches to it and the desktop host token is not injected into that process. Quit that server and run `desktop:dev` again to use tray actions.

```bash
npm run dist:win
npm run desktop:build:win
npm run desktop:build:mac
npm run desktop:build:linux
npm run desktop:smoke
```

Windows produces an NSIS installer and a portable `.exe` under `desktop/electron/dist`. On a Windows machine, `npx electron-builder --win msi` also builds an MSI. `npm run dist:win` is the CI-agnostic path (Next standalone, then electron-builder). An unsigned build triggers SmartScreen. macOS produces a `.dmg`. Linux produces an AppImage. Installers add a Start menu shortcut and a desktop shortcut. The taskbar and tray use `desktop/electron/build/icon.png`.

On Linux, NSIS needs 32-bit Wine (`wine32`) as well as `wine64`. `npm run dist:win` builds the NSIS installer and the portable exe. The build is unsigned.

## Where data lives

| Platform | Folder |
| --- | --- |
| Windows | `%APPDATA%\KibotAI` |
| macOS | `~/Library/Application Support/KibotAI` |
| Linux | `$XDG_DATA_HOME/KibotAI` or `~/.local/share/KibotAI` |

That folder holds `kibotai.db`, `secrets.json`, `desktop-settings.json`, `helper/audit.log`, and `logs/crash.log`. Provider keys stay encrypted in the database. `secrets.json` is created on first launch and is not in the installer.

The first database is created from `desktop/electron/schema.sql` and includes the demo account `maya@kibotai.app` / `kibotai-demo`.

## What the tray does

Closing the window hides it. The Next.js process keeps running, so routines started with the server keep their schedule. The tray menu opens KibotAI, starts a chat, shows a notification, turns launch-at-startup on or off, opens the log folder, and quits. Launch at startup is off until someone checks it. The global shortcut is `Ctrl+Alt+K` on Windows and Linux, and `Cmd+Alt+K` on macOS. It focuses the window on the chat page.

`kibotai://chat` and `kibotai://settings/desktop` open those pages. Other protocols and paths outside the known list are ignored. A second launch focuses the existing window.

Chrome opens only an `http` or `https` URL, and only after Approve once. The binary is the system Google Chrome install, not a browser bundled in the app. Terminal commands go through the helper policy: no shell syntax, system paths blocked, destructive commands ask first. A real PTY can be added later with `node-pty` rebuilt for Electron; until then commands use `execFile` with the shell disabled, which is the same rule as the helper.

Crash stacks are appended to `logs/crash.log` on this machine. They are not uploaded.

## Auto-update

Packaged builds check GitHub Releases on launch through `electron-updater` and install on the next quit when a release is available. The placeholder in `desktop/electron/package.json` is owner `kibotai`, repo `kibotai`. Replace those with the GitHub repository that publishes the installers, then build with the repository's `GH_TOKEN` available to electron-builder. A failed check is written to `crash.log` and the app stays on the installed version.

Publish a release by tagging `v*`. The Desktop workflow builds the Windows, macOS, and Linux installers and uploads them as artifacts.

## Code signing

Signing is off in the build config (`signAndEditExecutable` is false) so a build succeeds without a certificate. To sign a Windows installer:

1. Export the code-signing certificate as a `.pfx`.
2. Set `CSC_LINK` to that file (or a base64 copy of it) and `CSC_KEY_PASSWORD` to its password.
3. Set `CSC_IDENTITY_AUTO_DISCOVERY` to `true`.
4. In `desktop/electron/package.json`, set `build.win.signAndEditExecutable` to `true`.
5. Run `npm run desktop:build:win` on Windows.

For macOS, set `CSC_LINK` to the Developer ID application certificate and `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, and `APPLE_TEAM_ID` so the `.dmg` can be notarized. Do not commit the certificate or the passwords.

## Smoke tests

`npm run desktop:smoke` checks deep links, the data-directory path, approval without a pairing code, the local host token, and the helper self-check.

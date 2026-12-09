# Releasing the Windows installer

`KibotAI Setup 0.1.0.exe` is about 164 MB. Do not commit it. GitHub Releases is the download location. Replace `OWNER/REPO` with the GitHub repository, for example `abhishek-mishra/kibotai`.

The build is unsigned. Windows SmartScreen will warn until the file is signed.

## Build

From the repo root, with Node.js 22:

```bash
npm install
npm run build
cd desktop/electron
node scripts/icon.mjs
npx electron-builder --win nsis --x64 --publish never
```

The installer is `desktop/electron/dist/KibotAI Setup 0.1.0.exe`.

Confirm the boot files are inside the archive:

```bash
npx asar list desktop/electron/dist/win-unpacked/resources/app.asar | grep migrate-sqlite
node desktop/electron/scripts/check-boot-pack.mjs --asar desktop/electron/dist/win-unpacked/resources/app.asar
```

## Upload with the GitHub website

1. Open `https://github.com/OWNER/REPO/releases/new`.
2. Choose tag `v0.1.0`. Create the tag on `main` (or the commit you are shipping) when GitHub asks.
3. Title: `KibotAI 0.1.0`.
4. Drag `KibotAI Setup 0.1.0.exe` into the assets box. Wait until the upload finishes.
5. Note in the description that the installer is unsigned and SmartScreen may block the first launch.
6. Publish the release.

The Download section of the README uses:

`https://github.com/OWNER/REPO/releases/latest/download/KibotAI.Setup.0.1.0.exe`

GitHub’s latest-download URL uses the asset file name. If the uploaded name contains spaces, the URL must match that name, percent-encoded (`KibotAI%20Setup%200.1.0.exe`). Renaming the asset to `KibotAI.Setup.0.1.0.exe` on the release page keeps the README link stable.

## Upload with the GitHub CLI

[Install `gh`](https://cli.github.com/) and `gh auth login` as a user who can publish releases on `OWNER/REPO`.

```bash
gh release create v0.1.0 \
  "desktop/electron/dist/KibotAI Setup 0.1.0.exe#KibotAI.Setup.0.1.0.exe" \
  --repo OWNER/REPO \
  --title "KibotAI 0.1.0" \
  --notes "Windows installer. Unsigned build: SmartScreen may warn on first launch."
```

The `#KibotAI.Setup.0.1.0.exe` suffix is the asset name on the release. Check it:

```bash
gh release view v0.1.0 --repo OWNER/REPO
```

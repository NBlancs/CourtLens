---
name: courtlens-release
description: Standard operating procedure and runbook for Semantic Versioning, preflight testing, Expo Android native prebuild/APK compilation, and publishing GitHub Releases with release notes for CourtLens (NBlancs/CourtLens). Use whenever the user asks to create a GitHub release, gh release, bump version, tag a release, build a release APK, or prepare an in-app update for CourtLens.
---

# CourtLens Release & Publishing SOP

Use this skill whenever preparing, versioning, building, and publishing a release for **CourtLens** (`NBlancs/CourtLens`, Android package `com.courtlens.mobile`).

CourtLens's in-app updater (auto-check + **UpdateSheet** modal + **Settings → Check for updates**) fetches `https://api.github.com/repos/NBlancs/CourtLens/releases/latest`, renders the GitHub Release's Markdown body cleanly inside the app (plus a one-time "What's new" sheet after upgrading), verifies the `.apk` asset's SHA-256 digest and signing certificate, downloads it in-app with resumable progress, and invokes Android's native `PackageInstaller` dialog to update in place.

---

## 1. Golden Rules

1. **Version Single Source of Truth (ALL 3 MUST match identically)**:
   - `mobile/package.json` → `"version": "X.Y.Z"`
   - `mobile/app.config.js` → `version: "X.Y.Z"`
   - `mobile/src/update.js` → `const APP_VERSION = "X.Y.Z";`
2. **Increment `android.versionCode` on every Android APK release**:
   - Bump `android.versionCode` in `mobile/app.config.js` (`versionCode + 1`) so Android treats the new `.apk` as an in-place upgrade over previous installs.
3. **Never change `android.package` (`com.courtlens.mobile`)** — changing it creates a duplicate app install and orphans local PickLab slates and bans.
4. **Always write structured GitHub Release notes** (`--notes` or `--notes-file`) — the Settings in-app updater renders the GitHub Release body directly to users.
5. **Never commit `.env`, `.apk`, or generated `mobile/android/` builds** — `.gitignore` excludes them; upload only the `.apk` binary to GitHub Releases.

---

## 2. Semantic Versioning (`MAJOR.MINOR.PATCH`)

| Bump | When to Use | Examples |
| :--- | :--- | :--- |
| **Patch** (`x.y.Z`) | Bug fixes, UI polish, copy/spacing fixes | Fix chart overflow, improve contrast, fix timeout handling |
| **Minor** (`x.Y.0`) | New user-facing features or endpoints | Lucide icons, live Match Schedule, DeepSeek chatbot, GitHub in-app updater |
| **Major** (`X.0.0`) | Breaking backend/API contract or major redesign | Incompatible schema/route changes |

---

## 3. Complete Step-by-Step Release Procedure

### Step 1: Preflight Verification (Mandatory Before Building or Tagging)
Run both complete test suites and the 3-platform Expo export from repository root:

```powershell
python -m unittest discover -s backend -v
Set-Location mobile; npm test; npx expo export --platform android --platform ios --platform web
```

Do **not** proceed if any backend test, mobile test, or Expo export fails.

### Step 2: Bump Version & `versionCode`
Update `X.Y.Z` identically in:
1. `mobile/package.json` (`"version"`)
2. `mobile/app.config.js` (`version` and increment `android.versionCode`)
3. `mobile/src/update.js` (`APP_VERSION`)

Re-run `npm test` in `mobile/` after updating.

### Step 3: Build the Android Release APK
Run native Android prebuild and Gradle release assembly from `mobile/`:

```powershell
Set-Location mobile
npx expo prebuild --platform android --clean
Set-Location android
.\gradlew.bat assembleRelease
```

Copy the compiled APK to `release/CourtLens-vX.Y.Z.apk` (gitignored):

```powershell
New-Item -ItemType Directory -Force ..\..\release | Out-Null
Copy-Item app\build\outputs\apk\release\app-release.apk ..\..\release\CourtLens-vX.Y.Z.apk -Force
```

### Step 4: Commit & Push Annotated Tag
Verify `git status --short` has zero `.env` or `release/` or `mobile/android/` files, then commit, tag, and push:

```powershell
git add -A
git commit -m "Release CourtLens vX.Y.Z"
git tag -a vX.Y.Z -m "CourtLens vX.Y.Z"
git push origin main --follow-tags
```

### Step 5: Publish GitHub Release with Release Notes & APK
Publish via `gh release create` with user-facing Markdown release notes (displayed inside **Settings → Check for updates**) and attach `release/CourtLens-vX.Y.Z.apk`:

```powershell
gh release create vX.Y.Z "release/CourtLens-vX.Y.Z.apk" --title "CourtLens vX.Y.Z — Short Title" --notes "## What's New in vX.Y.Z

### Highlights
- Clear bullet summary of new features, improvements, and fixes"
```

### Step 6: Verify Public Release Endpoint
Confirm the in-app updater endpoint returns the new release, notes, and `.apk` asset:

```powershell
gh release view vX.Y.Z --repo NBlancs/CourtLens --json tagName,name,assets
```

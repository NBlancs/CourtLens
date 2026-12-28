# Verification record • CourtLens v2.0.0 • 28 December 2026

Windows • Node 24.19.0 • Python 3.12.9 • Expo 57.0.12 • React Native 0.86.2 • Android release APK (`com.courtlens.mobile`, `version: 2.0.0`, `versionCode: 9`)

| Check | Result |
| --- | --- |
| `python -m unittest discover -s backend -q` | 47 passed, 0 failed |
| `npm test` (from `mobile`) | 37 passed, 0 failed (includes visual-fidelity token assertions, 4.5:1 contrast checks across Dark and Light, and `spacing`/`radii` import regression guard) |
| `npx expo export --platform android --platform ios --platform web` | Passed (exit code 0; Hermes Android/iOS bundles and static web output generated in `mobile/dist`) |
| Android release APK (`npx expo prebuild --platform android --clean` + `gradlew.bat assembleRelease`) | Passed; incremental rebuild after `Stats.js` `spacing` import fix succeeded in 2m 25s -> `release/CourtLens-v2.0.0.apk` |
| Emulator visual QA (`emulator-5570`, live hosted API) | Passed across **Dark** and **Light** modes: Board (Example, expanded `THEO ELLIS` + Evidence, unclipped `NavDock`), Teams & Boston Celtics Roster (color headshots, aligned `PTS/REB/AST`), Jayson Tatum PlayerProfile (integrated dark olive `#2D3F0E` banner with `← BOSTON CELTICS` in both themes, unclipped monochrome `contain` portrait, jersey `0`, tinted `PTS` column, expanded game splits, `SEND L7 TO PICKLAB` / `ASK DEEPSEEK AI`), and `Research a line` EntrySheet (dimmed profile behind sheet, bordered `UNVERIFIED` badge, prefilled oldest-first L7 log). |

## Issues caught and fixed during QA
- `mobile/src/Stats.js` referenced `spacing.md` without importing `spacing` from `./ui`, causing a runtime `ReferenceError` when opening a team roster. Added a regression test in `mobile/tests/analyst.test.js` covering all JS UI files referencing `spacing.` or `radii.`, imported `spacing` in `Stats.js`, re-ran all tests/exports, rebuilt `CourtLens-v2.0.0.apk`, and verified live roster + profile navigation on `emulator-5570`.

## Notes
- Green outline boxes visible in emulator screenshots (`+ Add prop`, `← BOSTON CELTICS`, `X`) come from Android Accessibility Suite focus highlighting on the emulator, not app styling.
- Research scores remain experimental and do not represent win probabilities.
- Original desktop/early-phase verification notes remain in git history (`21 December 2026`).

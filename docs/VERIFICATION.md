# Verification record • CourtLens v2.1.0 • 28 December 2026

Windows • Node 24.19.0 • Python 3.12.9 • Expo 57.0.12 • React Native 0.86.2 • Android release APK (`com.courtlens.mobile`, `version: 2.1.0`, `versionCode: 10`)

| Check | Result |
| --- | --- |
| `python -m unittest discover -s backend -q` | 47 passed, 0 failed |
| `npm test` (from `mobile`) | 38 passed, 0 failed (includes `boardGames`, `projectedLeaders`, `tabDirection`, `gameDraftPrefill`, `Board`/`PickLabSlate`/`Game` contract checks, 4.5:1 Dark & Light contrast checks, and `spacing`/`radii` import guard) |
| `npx expo export --platform android --platform ios --platform web` | Passed (exit code 0; Hermes Android/iOS bundles and static web output generated in `mobile/dist`) |
| Android release APK (`npx expo prebuild --platform android --clean` + `gradlew.bat assembleRelease`) | Passed in 11m 48s -> `release/CourtLens-v2.1.0.apk` |
| Emulator visual QA (`emulator-5570`) | Verified **Dark** and **Light** modes for redesigned **Board** (clean header with no `Add prop`, distinct loading/error states, non-probability disclaimer, unclipped 5-tab `NavDock`) and **Game** (relocated secondary `+ Add prop` button opening `EntrySheet` over dimmed Game view, single primary `Load NBA stats` button). Hosted `/schedule` verified independently returning `200 OK` with live upcoming games (`NOP @ TOR`, `CLE @ BOS`, `GSW @ PHX`, `MIN @ DEN`) in 2.6s; emulator virtual Wi-Fi showed `!` (offline) during live Board card capture. |

## Notes
- `Board.js` calls `POST /matchup` omitting `tip` so projections stay stats-only with explicit `Availability unknown · Stats-only projection` status and no paid DeepSeek calls on mount.
- Research scores and projections remain experimental and do not represent win probabilities or guaranteed outcomes.
- Previous `v2.0.0` verification details remain in git history.

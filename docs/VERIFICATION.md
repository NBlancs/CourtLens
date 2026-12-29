# Verification record • CourtLens v2.4.0 • 29 December 2026

Windows • Node 24.19.0 • Python 3.12.9 • Expo 57.0.12 • React Native 0.86.2 • Android release APK (`com.courtlens.mobile`, `version: 2.4.0`, `versionCode: 13`)

| Check | Result |
| --- | --- |
| `python -m unittest discover -s backend -q` | 51 passed, 0 failed (includes `app.recent_results` / `espn.completed_games` deduplication, completed-only filtering, zero DeepSeek calls, and `POST /results` route validation tests) |
| `npm test` (from `mobile`) | 42 passed, 0 failed (includes Prediction History capture, settlement by `gameId` and ±1 day fallback, win rate stats, `All`/`Hits`/`Misses` filters, `PredictionHistory.js` UI contracts, `version: 2.4.0` / `versionCode: 13`, 4.5:1 Dark & Light contrast checks, and `spacing`/`radii` import guard) |
| Sequential Expo exports (`npx expo export --platform <web\|ios\|android> --max-workers 1`) | Passed (exit code 0 for web, iOS, and Android; Hermes Android/iOS bundles and static web output generated in `mobile/dist`) |
| Android release APK (`npx expo prebuild --platform android --clean` + `gradlew.bat assembleRelease`) | Passed in 10m 16s -> `release/CourtLens-v2.4.0.apk` (96,044,731 bytes) |

## Notes
- **Zero-DeepSeek-token settlement**: `POST /results` uses ESPN's scoreboard endpoint (`dates=YYYYMMDD`) to settle pending Board projected winners without spending DeepSeek tokens.
- **Settings Prediction History (Option C + Option A)**: Combines the compact 3-tile scoreboard (**WIN RATE**, **HITS**, **MISSES**), accuracy bar, and 3-game recent preview chips inside **Settings** with a scrollable **Full-History** bottom sheet featuring `All` / `Hits` / `Misses` filters.
- Projections and prediction history track experimental research leans and do not represent win probabilities or guaranteed outcomes.

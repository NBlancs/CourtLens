# Verification record • CourtLens v2.5.1 • 30 December 2026

Linux (Ubuntu 24.04) • Node v22.23.5 • Python 3.12.16 • Expo 57.0.12 • React Native 0.86.2 • Android release APK (`com.courtlens.mobile`, `version: 2.5.1`, `versionCode: 15`)

| Check | Result |
| --- | --- |
| `.venv/bin/python -m unittest discover -s backend -q` | 52 passed, 0 failed (includes `espn.nba_slate_date`, ET schedule dates in `espn.league_schedule` and `app.league_schedule`, and UTC-shifted `MIA @ DAL` settlement/deduplication in `espn.completed_games` / `app.recent_results`) |
| `npm test` (from `mobile`) | 44 passed, 0 failed (includes UTC-dated legacy entry settlement, ET slate date derivation, post-tip lock, alias normalization, `completedResultsFromSchedule`, tie-broken history sorting, `<Badge>` `label` prop checks, `App.js` ref-based auto-sync, `version: 2.5.1` / `versionCode: 15`, 4.5:1 Dark & Light contrast checks, and `spacing`/`radii` import guard) |
| Expo export (`EXPO_PUBLIC_API_URL=https://court-lens-nu.vercel.app npx expo export --platform android --platform ios --platform web`) | Passed (exit code 0 for web, iOS, and Android; bundles generated in `mobile/dist`) |
| Android release APK (`npx expo prebuild --platform android --clean` + `./gradlew assembleRelease`) | Passed (8m 30s resumed build) -> `release/CourtLens-v2.5.1.apk` (96,052,199 bytes) |
| APK verification (`apksigner verify --print-certs` + bundle check) | Cert SHA-256 `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c` (matches `v2.5.0`); `assets/index.android.bundle` contains `court-lens-nu.vercel.app` and `2.5.1` |

## Notes
- **UTC vs NBA Eastern (ET) slate date fix**: Evening NBA games (such as `MIA @ DAL`, `gameId: 401910214`, `tipUtc: 2026-12-30T01:00Z`) are indexed by ESPN's scoreboard endpoint on the US Eastern slate date (`2026-12-29`). Both the backend (`espn.nba_slate_date`, `espn.completed_games` querying previous-day fallback) and mobile client (`_nbaSlateDate`, `pendingResultDates` sending ET slate dates up to the 14-date limit, `settlePredictionHistory` matching by ID or normalized matchup + tipUtc) now resolve and settle both new and already-saved UTC-dated pending predictions.
- **Schedule settlement & live auto-sync**: Completed `Final` games returned by `/schedule` settle pending predictions immediately via `Board` and `Stats`, `Stats` records upcoming matchup predictions, and `App.js` uses live refs instead of a one-shot Settings flag (`>=30s` Settings auto-sync, `>=60s` quiet sync on mount and foreground).
- **Badge rendering fix**: Fixed blank pending count and `HIT`/`MISS` badges in `PredictionHistory.js` by passing `label=` props and using valid `tone="push"` styling (with a defensive `children` fallback in `ui.js`).
- Projections and prediction history track experimental research leans and do not represent win probabilities or guaranteed outcomes.


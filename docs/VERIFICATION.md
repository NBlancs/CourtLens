# Verification record • CourtLens v2.2.0 • 28 December 2026

Windows • Node 24.19.0 • Python 3.12.9 • Expo 57.0.12 • React Native 0.86.2 • Android release APK (`com.courtlens.mobile`, `version: 2.2.0`, `versionCode: 11`)

| Check | Result |
| --- | --- |
| `python -m unittest discover -s backend -q` | 49 passed, 0 failed (includes enriched availability fields, rest/suspension/late-scratch/starter/minute-limit validation, `Out`-player exclusion from starters, adjusted strength deltas, and server cache hit/miss/new-game/refresh tests) |
| `npm test` (from `mobile`) | 39 passed, 0 failed (includes slide-removal check, Board cache helpers, availability/starter/strength selectors, 4.5:1 Dark & Light contrast checks, and `spacing`/`radii` import guard) |
| `npx expo export --platform android --platform ios --platform web` | Passed (exit code 0; Hermes Android/iOS bundles and static web output generated in `mobile/dist`) |
| Android release APK (`npx expo prebuild --platform android --clean` + `gradlew.bat assembleRelease`) | Passed in 10m 40s -> `release/CourtLens-v2.2.0.apk` |
| Emulator visual QA (`emulator-5570`) | Verified **Board** (`UPCOMING BOARD`, `Refresh` + `Update reports`, loading/error states, token-saving cache & non-probability disclaimer, unclipped 5-tab `NavDock` at 320dpi override) and instant tab switching (no slide animation). Emulator virtual Wi-Fi remained `!` (offline) during QA. |

## Notes
- Two-layer caching reduces DeepSeek token usage:
  - Server-side: Neon Postgres `court_matchup_cache` table + in-memory cache keyed by `season:home_id:away_id:tip_utc` (24h TTL for verified reports capped at tip; 15m TTL for unverified/stats-only baselines).
  - Client-side: device storage (`courtlens-board-cache.json` / `localStorage["courtlens-board-cache"]`) skips `/matchup` for already-cached games unless a new upcoming game appears or the user taps **Update reports** (`refresh: true`).
- Projections and research scores remain experimental and do not represent win probabilities or guaranteed outcomes.

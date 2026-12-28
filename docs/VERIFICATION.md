# Verification record • CourtLens v2.3.0 • 28 December 2026

Windows • Node 24.19.0 • Python 3.12.9 • Expo 57.0.12 • React Native 0.86.2 • Android release APK (`com.courtlens.mobile`, `version: 2.3.0`, `versionCode: 12`)

| Check | Result |
| --- | --- |
| `python -m unittest discover -s backend -q` | 50 passed, 0 failed (includes Chat UTC/ET live date & `2026-27` season grounding, 24–72h recency & Web-OFF warning, and Suggested Parlay ban/`Out`/distinct-games/caching & `POST /parlay` route tests) |
| `npm test` (from `mobile`) | 41 passed, 0 failed (includes Chat timestamp formatting & Web-OFF warning, Suggested Parlay cache keys & UI contracts, `version: 2.3.0` / `versionCode: 12` assertions, 4.5:1 Dark & Light contrast checks, and `spacing`/`radii` import guard) |
| Sequential Expo exports (`npx expo export --platform <web\|ios\|android> --max-workers 1`) | Passed (exit code 0 for web, iOS, and Android; Hermes Android/iOS bundles and static web output generated in `mobile/dist`) |
| Android release APK (`npx expo prebuild --platform android --clean` + `gradlew.bat assembleRelease`) | Passed in 12m 43s -> `release/CourtLens-v2.3.0.apk` (96,030,043 bytes) |

## Notes
- **Sequential Expo export**: On Windows, running all 3 platforms concurrently hit `EMFILE: too many open files` with ~600 bundled NBA PNG assets; exporting `web`, `ios`, and `android` sequentially with `--max-workers 1` succeeds cleanly.
- **Two-layer caching**:
  - **Board Matchup & Availability cache**: Neon Postgres `court_matchup_cache` + in-memory cache keyed by `season:home_id:away_id:tip_utc`, paired with device cache (`courtlens-board-cache.json` / `localStorage["courtlens-board-cache"]`).
  - **Board Suggested Parlay cache**: Neon Postgres `court_matchup_cache` + in-memory cache (up to earliest tip, max 6h), paired with device cache (`courtlens-parlay-cache.json` / `localStorage["courtlens-parlay-cache"]`). Skips `/parlay` calls unless games/bans change or the user taps **Refresh**.
- **Chat live date grounding**: Every Chat request injects the live UTC timestamp, `America/New_York` (ET) slate date (with `UTC-5` fallback on Windows without tzdata), and `2026-27` NBA season.
- Projections, research scores, and parlay suggestions remain experimental research aids and do not represent win probabilities or guaranteed outcomes.

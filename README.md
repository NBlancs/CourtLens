<p align="center">
  <img src="docs/courtlens-banner.svg" alt="CourtLens — NBA matchup intelligence, availability &amp; PickLab research" width="100%" />
</p>

# CourtLens

React Native / Expo mobile NBA research client (`v2.3.0`) paired with a Python FastAPI backend (local bridge or hosted on **Vercel + Neon Postgres + DeepSeek**). CourtLens helps you review upcoming NBA matchups, injury/lineup availability, player stats, AI-grounded basketball research, and manual PickLab prop slates.

> **Research aid only.** Projections, research scores, and Suggested Parlay drafts are experimental—not win probabilities, guaranteed outcomes, or wagering advice. CourtLens has no sportsbook connection and never places wagers.

---

## Features & Navigation

The app is organized into five tabs via `NavDock`:

- **Board** — Upcoming NBA matchups with projected winners, margins/confidence badges, and enriched availability intel (`Out`, `Doubtful`, `Questionable`, `Probable`, `Available`, `REST`, `SUSPENDED`, `LATE SCRATCH`, minute limits, confirmed starting lineups, and official `nba.com` report links).
  - Expand any matchup for aligned projected `PTS` / `REB` / `AST` columns and tap any player to open their profile.
  - **Suggested Parlay** card powered by `deepseek_web_search` anchored to the live UTC/ET date and `2026-27` NBA season. Enforces PickLab ban lists, excludes `Out` players, deduplicates players, requires distinct games across 2–3 legs, displays collapsible `Sources (N)` links, and lets you **Draft in PickLab** (marked unverified until L7 data is confirmed).
  - **Two-layer caching** (`court_matchup_cache` in Neon Postgres + in-memory + on-device cache) reuses reports and parlays until new games/bans appear or you tap **Update reports** / **Refresh**.
- **Stats** — Live NBA team and player explorer (`nba_api` with ESPN NBA API cloud fallback when `stats.nba.com` is blocked on Vercel).
  - Player profiles feature an olive Arena header, **Recent Games** (with expandable box-score splits), **Season** and **L7 Avg** tabs, and one-tap draft creation into PickLab with oldest-first L7 logs.
- **Game** — Pregame matchup forecasting (**Load NBA stats**, optional paid **Search**, and **Forecast**), **+ Add prop**, and your saved **PickLab** slate.
  - Supports points, rebounds, and assists with seven actual game values (oldest first), average L7 opportunity, stat/opportunity rates, both DvP windows, confirmed lineup boosts, alternate lines, and persistent player bans.
- **Chat** — DeepSeek AI assistant grounded to the live UTC timestamp, `America/New_York` (ET) slate date, and `2026-27` NBA season.
  - Optional web search enforces 24–72 hour recency and displays collapsible source citations.
  - Shows Markdown responses, reply timestamps, active local date in the header, and clear notice when **Web search is OFF**.
  - Keeps composers visible above the soft keyboard on both Android and iOS (`behavior="padding"`, `NavDock` auto-hides while typing).
- **Settings** — Dark & Light theme toggle, backend endpoint/access token configuration, and native **in-app Android APK updater** (`NBlancs/CourtLens` GitHub Releases with SHA-256 verification and What's New modal).

UI colors, typography (`Barlow Condensed` / `Barlow` with tabular numerals), and shared primitives strictly follow [designs.md](designs.md).

---

## Mobile Development

Requires Node 24, npm, and an Expo SDK 57 compatible client. Copy `mobile/.env.example` to `mobile/.env` if connecting to a hosted backend.

```powershell
cd mobile
npm install
npm test
npm start
```

Run `npm run web` for the browser preview (localhost port `8081`). For full 3-platform bundle verification:

```powershell
npx expo export --platform android --platform ios --platform web
```

---

## Local Backend Bridge

From `backend` with Python 3.12:

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m unittest -v
.\.venv\Scripts\python.exe service.py
```

Set `DEEPSEEK_API_KEY` in `backend/.env` (or the server environment) for optional web search, forecasts, Chat, and Suggested Parlay. It uses DeepSeek's native `deepseek_web_search` tool via `https://api.deepseek.com/anthropic/v1/messages` (default model `deepseek-flash`, overridable via `DEEPSEEK_MODEL`). **Never put provider keys or database URLs in Expo `EXPO_PUBLIC_*` variables.**

For Android USB development against the local bridge:

```powershell
adb reverse tcp:8765 tcp:8765
```

---

## Hosted Backend (Vercel + Neon + DeepSeek)

Deploy the `backend/` folder to Vercel as a Python/FastAPI project (`pyproject.toml` sets `entrypoint = "main:app"` and `vercel.json` sets `maxDuration: 60` for DeepSeek web search):

1. Create a **Neon Postgres** project and copy the **pooled** TLS connection string (`-pooler` hostname with `sslmode=verify-full`).
2. Optionally run [backend/schema.sql](backend/schema.sql) once; `store.ensure_schema()` also creates `court_sessions`, `court_requests`, and `court_matchup_cache` idempotently on first request. TLS verification uses `certifi.where()`.
3. Import this repository in Vercel with **Root Directory** set to `backend`.
4. Configure these **server-only** environment variables (see [backend/.env.example](backend/.env.example)):
   - `DATABASE_URL` — Neon pooled Postgres TLS URL
   - `DEEPSEEK_API_KEY` — DeepSeek API key for `deepseek_web_search`, forecasts, Chat, and Suggested Parlay
   - `DEEPSEEK_MODEL` — optional (defaults to `deepseek-flash`)
   - `COURTLENS_ACCESS_TOKEN` — random bearer token (`>= 32` chars; generate with `python -c "import secrets; print(secrets.token_urlsafe(32))"`)
   - `REQUIRE_ACCESS_TOKEN` — optional (`true` / `1` to enforce bearer auth on protected actions)
   - `ENABLE_RATE_LIMIT` — optional (`true` / `1` to enable per-minute Postgres request limits)
   - `WEB_ORIGIN` — optional exact Expo web origin(s) for CORS (comma-separated)
5. Set `EXPO_PUBLIC_API_URL` in [mobile/.env](mobile/.env.example) to your HTTPS Vercel origin (no trailing path).

### API Overview

- `GET /` and `GET /health` — Service health check.
- `POST /{action}` — Supported actions:
  - Public: `teams`, `roster`, `player`, `schedule`, `matchup`
  - Stateless AI: `chat`, `parlay` (require `DEEPSEEK_API_KEY`)
  - Session-based pregame flow: `stats`, `report`, `forecast` (require `DATABASE_URL`; `report` and `forecast` also require `DEEPSEEK_API_KEY`)

---

## Releases & Validation

CourtLens ships signed Android APKs via GitHub Releases (`NBlancs/CourtLens`, package `com.courtlens.mobile`). The in-app updater fetches `releases/latest`, displays the release notes, verifies the `.apk` SHA-256 digest and signing certificate, and invokes Android's native `PackageInstaller`.

- Follow [skills/courtlens-release/SKILL.md](skills/courtlens-release/SKILL.md) for versioning (`mobile/package.json`, `mobile/app.config.js`, `mobile/src/update.js`), `android.versionCode` bumps, preflight tests, APK builds, and `gh release create`.
- Optional Expo Updates (`expo-updates`): set `EAS_PROJECT_ID` and `COURTLENS_CERT` (public certificate path); without them, OTA checks are disabled. Do not use the legacy Python updater for mobile.
- Run both test suites before pushing:
  ```powershell
  python -m unittest discover -s backend -v
  cd mobile; npm test
  ```
- See [docs/PHASES.md](docs/PHASES.md) for remaining gates and [AGENTS.md](AGENTS.md) for design, keyboard, and PickLab research rules.
- Historical forecast validation from `backend`:
  ```powershell
  python validation.py observations.json
  ```
  where `observations.json` is an array of `game`, `mode` (`stats` or `reviewed`), `captured`, `tip`, `final` (offset timestamps), `p` (home probability 0–1), and `home_win` (0 or 1).

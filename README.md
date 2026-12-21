# CourtLens

React Native and Expo mobile research client with a Python NBA and DeepSeek backend (local bridge or hosted on **Vercel + Neon**). Start in `mobile`. The first launch shows a fictional example. **My slate** starts empty. Add actual prop lines manually and verify the source and time. The app keeps the day’s entries and player bans locally. Bans persist across days. No sportsbook connection or wager placement.

## Mobile development

Use Node 24 and npm. Copy `mobile/.env.example` to `mobile/.env` if connecting to a hosted backend. From `mobile`:

~~~powershell
npm install
npm test
npm start
~~~

Use an Expo SDK 57 compatible client. Run `npm run web` for the browser preview. UI colors, typography (`Barlow Condensed` / `Barlow`), and components follow [designs.md](designs.md).

**Add prop** accepts points, rebounds and assists. Provide seven actual game values, oldest first. Use average L7 opportunity per game and total stat divided by total opportunities over the same games. Use per-player positional allowances. Select Boost only if a confirmed lineup change helps the selected direction. Review / alternate copies a candidate. Saving the same player, market, direction and line updates it. A different line creates another candidate. Remove outdated quotes manually. The Game report does not automatically verify a prop.

## Local Game bridge

From `backend` with Python 3.12 run:

~~~powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m unittest -v
.\.venv\Scripts\python.exe service.py
~~~

Set `DEEPSEEK_API_KEY` in `backend/.env` or the server process before launch for optional paid search and estimates (uses DeepSeek's native `deepseek_web_search` tool via `https://api.deepseek.com/anthropic/v1/messages`, default model `deepseek-flash`, overridable via `DEEPSEEK_MODEL`). Never put provider keys in Expo variables. Use the printed pairing code in Game. For Android development connect over USB and run `adb reverse tcp:8765 tcp:8765`. The bridge listens only on loopback. Browser development uses localhost port 8081.

## Hosted backend (Vercel + Neon + DeepSeek)

Deploy the `backend/` folder to Vercel as a Python/FastAPI project (`pyproject.toml` sets `entrypoint = "main:app"` and `vercel.json` sets `maxDuration: 60` for DeepSeek web search):

1. Create a Neon Postgres project and copy the **pooled** TLS connection string (`-pooler` hostname with `sslmode=verify-full`).
2. Optionally run [backend/schema.sql](backend/schema.sql) once; `store.ensure_schema()` also creates `court_sessions` and `court_requests` idempotently on first request. TLS verification uses `certifi.where()` so `psycopg[binary]` validates cleanly on Vercel.
3. Import this private repository in Vercel with **Root Directory** set to `backend`.
4. Set these **server-only** Environment Variables in Vercel (see [backend/.env.example](backend/.env.example)):
   - `DATABASE_URL`: Neon pooled Postgres TLS URL
   - `DEEPSEEK_API_KEY`: DeepSeek API key for `deepseek_web_search` and forecasts
   - `DEEPSEEK_MODEL`: optional (defaults to `deepseek-flash`)
   - `COURTLENS_ACCESS_TOKEN`: random bearer token (`>= 32` chars; generate with `python -c "import secrets; print(secrets.token_urlsafe(32))"`)
   - `WEB_ORIGIN`: optional exact Expo web origin for CORS
5. Set `EXPO_PUBLIC_API_URL` in [mobile/.env](mobile/.env.example) to your HTTPS Vercel deployment origin (no trailing path). Enter your `COURTLENS_ACCESS_TOKEN` in the **Game** tab.

Enter official team abbreviations, season and a future tip with offset within 48 hours. Sessions end after 15 minutes or at tip. Check current rosters, timestamps and both teams yourself. Search and forecasts are separate paid actions. A failed search never silently enables stats-only inference.

## Releases and validation

Use a linked Expo project, set `EAS_PROJECT_ID` and `COURTLENS_CERT` (public certificate path), install `expo-updates` and build a native release with the intended channel. Sign compatible releases with the matching private key outside the repository. Without configuration, checks are disabled. Do not use the legacy Python updater for mobile.

See [docs/PHASES.md](docs/PHASES.md) for remaining gates and [AGENTS.md](AGENTS.md) for design and research rules. The original Windows utility remains in `backend`. Its desktop documentation applies there only. Run `python validation.py observations.json` from `backend` with an array of `game`, `mode` (`stats` or `reviewed`), `captured`, `tip`, `final` (offset timestamps), `p` (home probability 0–1) and `home_win` (0 or 1).

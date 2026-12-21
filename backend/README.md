# CourtLens | NBA pregame analysis

Start here. This is a Python 3.12 desktop development build with a Windows-first workflow. No server, installer, hosted release, bundled keys or trained prediction model is included. Read ../docs/CourtLens-Handoff/PHASES.md in order before promoting a build. The combined source includes all four feature phases so a developer can test the full flow immediately.

## Run from an extracted, writable folder

Use PowerShell with Python 3.12 and Tcl/Tk installed.

~~~powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m unittest -v
.\.venv\Scripts\python.exe launcher.py
~~~

For live analysis, set DEEPSEEK_API_KEY in the launching process via a local secret manager, then reopen. Load stats requires only NBA connectivity. Analyze fetches fresh stats and sends the matchup to DeepSeek for search, then sends stats and any approved report for inference. These calls can incur charges. The key stays in the local environment and request header. Never ship a shared key. For public distribution move provider access behind an authenticated service with quotas.

Select home first, away second. Use the NBA season label and an actual scheduled tip within 48 hours, e.g. 2026-12-22T19:30:00-05:00 (format example only). Use the correct offset for the venue or enter UTC with Z. The app checks a broad October–April window. Confirm the fixture and regular-season classification yourself. It does not look up schedules.

Review the cited sources before accepting a report. Copy links from the review window. Check for player trades, newer reports, game date, time zone and both teams. Skip if uncertain. A season participant may no longer be on the active roster. A missing injury entry does not confirm availability. Stats are per game, with GP, W and L as counts. Fetch time is local receipt expressed in UTC, not the NBA publication time.

The estimate is DeepSeek's subjective assessment. The app derives the opposite percentage from the home estimate. A 50/50 result has no favorite. Outputs can vary across runs and have no measured accuracy. No outcome is guaranteed.

## Files and references

- launcher.py and release.py implement the signed update channel. See UPDATES.md.
- app.py contains the UI, NBA adapters, search review and forecasting logic.
- test_app.py and ../docs/CourtLens-Handoff/TEST-RESULTS.txt contain offline tests and their development run. The Windows workflow runs from the parent project root.
- [nba_api source](https://github.com/swar/nba_api) and [DeepSeek web tools](https://api-docs.deepseek.com/guides/web_tools/) define the integration points. Check provider terms before redistribution.


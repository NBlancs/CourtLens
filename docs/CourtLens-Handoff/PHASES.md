# Implementation handoff and acceptance gates

Work in order. For every new feature add a failing unit test first, implement it, rerun its class and then the whole suite. Include a success case, boundary case and dependency failure where applicable. Add a regression test for each bug. Use fake transports in CI. Record build, OS, dependency versions, command, result and screenshots for each manual gate. Never include keys. Stop promotion on any failure.

## 1 · Desktop shell and in-app updates

Ownership: launcher.py, release.py, app.run / job and offer. Run python -m unittest -v test_app.Updates. Signed bytes, rejection of equal/older builds, incorrect keys, changed payloads, invalid syntax, HTTP refusal and local restore are covered.

Gate: follow UPDATES.md end to end on Windows before adding any live features to a published build. Disconnect during a check, then simulate an unwritable folder in a disposable client. Current build must reopen and the UI must remain usable. Verify labels and version at 100% and 150% display scale.

## 2 · Teams, players and matchup

Ownership: validate, stats, rows, snapshot. Run python -m unittest -v test_app.Stats. Keep numeric team and player IDs. Fetch LeagueDashTeamStats and LeagueDashPlayerStats in PerGame mode for the same season. Sort by minutes. Reject incomplete team pairs, missing participants, zero games and invalid times.

Gate: choose a real upcoming game. Compare GP, W/L, points, rebounds, assists, plus/minus and two players per side against NBA season pages. Check reversed selections, traded players, slow NBA responses and an empty early-season table. Confirm there is no previous forecast under a new request. Before public release add a schedule and current-roster join with postponed-game and trade fixtures.

## 3 · Search and availability

Ownership: ask, evidence, research, confirm. Run python -m unittest -v test_app.Search. Inspect the Messages API response for actual search results and matching NBA-domain citations. If the model skips search, returns mixed domains or fails, require explicit consent for stats only. No invented statuses.

Gate: inspect a real injury report, verify URL, timestamp and game, then compare player status with the review window. Exercise out, questionable, suspended, resting, late scratch, conflicting reports and no published report. Skip stale or ambiguous reports. The code checks URL membership and host only. Human review handles freshness and factual accuracy. Before unattended use require structured per-player evidence, game ID, UTC report time and source conflict tests.

## 4 · DeepSeek win estimates

Ownership: predict, forecast. Run python -m unittest -v test_app.Forecast. Supply home first, away second. Keep one integer probability, derive its complement, reject malformed output, mark ties and show explanation, evidence mode and retrieval time.

Gate: compare accepted-report and stats-only runs. Check both paths show the correct matchup and mode. Cancel the fallback and verify no forecast is produced. Test an expired key, timeout and invalid JSON. Verify the UI remains responsive, results fit and text scrolls. Do not present percentages as calibrated.

## 5 · Validation before public release (pending)

Capture genuine pre-tip snapshots with game ID, tip, retrieval times, approved evidence, prompt version, model, build, mode and probability. Join final outcomes only after games end. Never reconstruct past forecasts from season-end tables. Use chronological validation and a separate untouched later test period. Compare mean (home probability minus home outcome) squared against 0.25 for a 50/50 forecast and a historical home-win baseline fitted on earlier games. Inspect observed win rates by probability band with sample counts. Report stats-only and injury-aware cohorts separately. Add unit tests for perfect predictions, 50/50, duplicate game IDs and post-tip leakage. Keep the experimental label until independent validation supports stronger claims.

## Verification status

Offline Python tests ran on Linux with Python 3.12.16 and cryptography 50.0.0. See TEST-RESULTS.txt. No live NBA or paid DeepSeek requests, hosted upgrade, GUI exercise, Windows CI run or accuracy study was performed. Provider schema and connectivity remain integration risks.

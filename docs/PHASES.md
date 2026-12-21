# CourtLens mobile delivery plan

Original gates remain in CourtLens-Handoff/PHASES.md. Every phase requires failing tests first, then targeted and full offline suites. Record build, OS, dependencies, screenshots and real integration results before promotion. Current code is a development build.

| Phase | Implementation | Outstanding gate |
| --- | --- | --- |
| 1 · Shell and updates | Expo navigation (`Board`, `Stats`, `Game`, `Chat`, `Settings`), `designs.md` theme & Barlow fonts, local slate, explicit check, fetch and restart, fingerprint runtime and signing config | Configure EAS project and certificate. Verify signed newer update, wrong signature, offline restart and recovery on Android and iOS. Check large text. |
| 2 · NBA data | Python bridge + Vercel/Neon FastAPI backend, `nba_api` league teams, team rosters with positions/shooting splits, clickable player Last 7 game logs (`Stats` & `Game`), UTC tip validation | Test trades, postponements, and live device scrolling/accessibility on Android and iOS. |
| 3 · Availability & AI chat | NBA-domain citation checks, manual approval, stats-only opt-in, expiring Neon sessions, DeepSeek research chatbot (`Chat`) with optional `deepseek_web_search` and citations | Verify live report timestamp, starting lineup, and late scratches on real game slates. Automate structured evidence matching before unattended use. |
| 4 · PickLab | Manual market entry (plus L7 prefill from `Stats` keeping `verified: false`), volume, DvP, bans, return holds, ranked and prelim cards, alternate comparisons and slip | Integrate licensed market/odds feeds and automatic slate ingestion. Audit unit consistency and stale lines. |
| 5 · Win estimates | Separate DeepSeek pregame view with explicit evidence mode | Test paid provider under load, timeouts and contradictory reports. Never feed forecast percentages into prop scores. |
| 6 · Validation | Offline Brier score, calibration bins (`validation.evaluate`), and per-market prop hit-rate/ROI evaluator (`validation.evaluate_props`) with duplicate and chronology guards | Collect genuine pre-tip snapshots, join final outcomes, fit historical home baseline on earlier games and test on a later untouched period using closing prices and realized results. |

Keep all experimental labels until independent validation. Never reconstruct historical predictions using end-of-season stats. Retain game ID, tip, retrieval and approval times, model, prompt, build, mode and evidence for future validation. No release is authorized by this checklist.

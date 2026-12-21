# CourtLens mobile delivery plan

Original gates remain in CourtLens-Handoff/PHASES.md. Every phase requires failing tests first, then targeted and full offline suites. Record build, OS, dependencies, screenshots and real integration results before promotion. Current code is a development build.

| Phase | Implementation | Outstanding gate |
| --- | --- | --- |
| 1 · Shell and updates | Expo navigation, local slate, explicit check, fetch and restart, fingerprint runtime and signing config | Configure project and certificate. Verify signed newer update, wrong signature, offline restart and recovery on Android and iOS. Check large text. |
| 2 · NBA data | Python bridge, regular-season team and player stats, UTC tip validation, manual matchup | Compare real stats, add schedule and active roster joins. Test trades and postponements. |
| 3 · Availability | NBA-domain citation checks, manual approval, stats-only opt-in, expiring sessions | Verify live search tool response, report timestamp, both teams, starting lineup and late scratches. Automate structured evidence matching before unattended use. |
| 4 · PickLab | Manual market entry, L7, volume, DvP, bans, return holds, ranked and prelim cards, alternate comparisons and slip | Integrate licensed market and opportunity feeds and automatic slate ingestion. Audit unit consistency and stale lines. |
| 5 · Win estimates | Separate DeepSeek pregame view with explicit evidence mode | Test paid provider, timeouts and contradictory reports. Never feed forecast percentages into prop scores. |
| 6 · Validation | Offline Brier score and calibration bins by mode, duplicate and leakage guards | Collect genuine pre-tip snapshots, join final outcomes, fit historical home baseline on earlier games and test on a later untouched period. Validate prop thresholds separately by market using closing prices, pushes and realized results. |

Keep all experimental labels until independent validation. Never reconstruct historical predictions using end-of-season stats. Retain game ID, tip, retrieval and approval times, model, prompt, build, mode and evidence for future validation. No release is authorized by this checklist.

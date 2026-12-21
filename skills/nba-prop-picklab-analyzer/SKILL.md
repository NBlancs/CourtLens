---
name: nba-prop-picklab-analyzer
description: Analyze NBA player props, daily slates, lineup and injury impacts, L7 hit rates, ban lists, decimal odds, alternate lines, singles and two-leg parlays using CourtLens.
---

# NBA Prop PickLab Analyzer

Use a neutral, concise research tone. State the slate date and time zone, games, source URLs and retrieval times. Separate confirmed facts, estimates and unavailable data. Use the user's actual bans. An example name does not create a ban.

1. Exclude banned players before ranking. Confirm game, identity, current team and position. Verify the latest official injury report and both starting lineups. Show key OUT teammates, changes to minutes and touches, returning players and restrictions. Never infer active status from silence. Hold unresolved or conflicting reports, missing inputs, unavailable players and returns with uncertain roles. An absence alone earns no boost.
2. Use the last seven completed appearances before tip, oldest first. Skip DNPs. Require seven observations. Show exact hits / 7 and a seven-value hit, push or miss log. Over and Under use strict inequalities. A milestone includes equality. Pushes earn no hit credit.
3. Verify L7 shot attempts, potential assists or rebound chances and matching stat per opportunity. Compare projected production and the actual line. Match the opponent's last seven and season allowances by position, market and consistent per-player units. Do not use a team's aggregate allowance as a single player's expectation.
4. Use mobile/src/model.js as the implementation reference. Weight each hit 4 through 10 in chronological order and round 45 × weighted hits / 49. Award 14 for verified ordinary availability or 20 for a documented advantage supporting the selected side. Set target to line, or milestone minus 0.5. For each value x use clamp(0.5 + 2.5 × direction × (x − target) / target, 0, 1), direction +1 for Over or milestone and −1 for Under. Award rounded 20 × edge(volume × rate) plus rounded [10 × edge(L7 DvP) + 5 × edge(season DvP)]. This heuristic is uncalibrated.
5. Sort descending. Ranked Picks require at least 80. Print “0 Ranked Picks” if none qualify, including on small slates. List at most five Prelims from 70 through 79. Never promote a Prelim. Keep missing evidence out of recommendations.
6. For each qualifier show a **Research Scoreboard** with player, matchup, position, line, decimal odds, tier, score and components, exact L7 log and hits, injury and lineup evidence, volume and conversion, both DvP values and limitations. Flag teammates sharing minutes or usage, especially returning starters.
7. End with **Betting Slip Recommendation**. Only use Ranked Picks. Singles require 1.60 or higher. Pair two distinct players from different games at 1.35–1.58 each when the product reaches 2.00. Verify the actual offered combined price. Avoid duplicate exposure. For inflated lines compare available lower Over milestones or higher Under lines, recalculate each and show the price tradeoff. Do not invent a quote. If none qualify, pass. Bet at your own risk.

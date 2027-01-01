const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const read = (name) => fs.readFileSync(require.resolve("../" + name), "utf8");
const { themes } = require("../src/theme");

test("Arena banner uses a single high contrast pair across both appearances", () => {
  for (const { colors } of Object.values(themes)) {
    assert.equal(colors.banner, "#2D3F0E");
    assert.equal(colors.bannerText, "#F4F7F0");
    assert.equal(colors.fieldEdge, colors.textSecondary);
  }
  const profile = read("src/PlayerProfile");
  assert.match(profile, /backgroundColor: colors.banner/);
  assert.match(profile, /onPress=\{onBack\}/);
  assert.match(profile, /useState\("Recent Games"\)/);
  assert.match(read("src/Media"), /grayscale/);
  for (const file of ["Board", "Stats", "Game", "MatchupView"]) {
    assert.match(read("src/" + file), /<PlayerProfile[\s\S]*?onBack=/);
    assert.match(read("src/" + file), /<RosterRow/);
  }
});

test("pick disclosures and the PickLab sheet keep evidence and draft context", () => {
  const slate = read("src/PickLabSlate");
  assert.match(slate, /accessibilityState=\{\{ expanded/);
  assert.match(slate, /p\.season/);
  assert.match(slate, /p\.notes/);
  const app = read("App");
  assert.match(app, /prefill, verified: false/);
  assert.match(app, /<EntrySheet/);
  assert.match(app, /<Board\b/);
  assert.doesNotMatch(app, /Animated\.timing|translateX|tabDirection/);
  assert.doesNotMatch(app, /Add prop/);
  const sheet = read("src/EntrySheet");
  for (const token of [
    'behavior="padding"',
    'keyboardShouldPersistTaps="handled"',
    "onRequestClose",
    "Unverified",
    "focus()",
    "Save to my slate",
  ])
    assert.ok(sheet.includes(token), token);
});

test("Board overview, Game Add prop relocation, and presentation helpers", () => {
  const {
    boardGames,
    projectedLeaders,
    tabDirection,
    gameDraftPrefill,
  } = require("../src/presentation");
  const games = [
    { gameId: "3", isUpcoming: false, status: "Final", tipUtc: "2026-12-28T20:00:00Z", away: { tricode: "AAA" }, home: { tricode: "BBB" } },
    { gameId: "2", isUpcoming: true, status: "7:30 pm ET", tipUtc: "2026-12-29T00:30:00Z", away: { tricode: "NYK" }, home: { tricode: "BOS" } },
    { gameId: "1", isUpcoming: true, status: "7:00 pm ET", tipUtc: "2026-12-28T23:00:00Z", away: { tricode: "MIA" }, home: { tricode: "PHI" } },
    { gameId: "1", isUpcoming: true, status: "7:00 pm ET", tipUtc: "2026-12-28T23:00:00Z", away: { tricode: "MIA" }, home: { tricode: "PHI" } },
  ];
  assert.deepEqual(boardGames(games, 8).map((g) => g.gameId), ["1", "2"]);

  const players = [
    { PLAYER_ID: 1, PLAYER_NAME: "Out Star", MIN: 38, PTS: 30, availability: "Out" },
    { PLAYER_ID: 2, PLAYER_NAME: "Low Min", MIN: 12, PTS: 10 },
    { PLAYER_ID: 3, PLAYER_NAME: "Top Guard", MIN: 34, PTS: 24 },
    { PLAYER_ID: 4, PLAYER_NAME: "Same Min High", MIN: 34, PTS: 28 },
    { PLAYER_ID: 5, PLAYER_NAME: "Wing A", MIN: 28, PTS: 15 },
    { PLAYER_ID: 6, PLAYER_NAME: "Big B", MIN: 24, PTS: 11 },
    { PLAYER_ID: 7, PLAYER_NAME: "Bench C", MIN: 18, PTS: 8 },
  ];
  assert.deepEqual(
    projectedLeaders(players, 5).map((p) => p.PLAYER_ID),
    [4, 3, 5, 6, 7],
  );

  assert.equal(tabDirection("Board", "Stats"), 1);
  assert.equal(tabDirection("Stats", "Settings"), 1);
  assert.equal(tabDirection("Settings", "Board"), -1);
  assert.equal(tabDirection("Chat", "Game"), -1);
  assert.equal(tabDirection("Board", "Board"), 0);

  assert.deepEqual(gameDraftPrefill({ home: "bos", away: "nyk" }), {
    team: "BOS",
    opponent: "NYK",
    verified: false,
  });
  assert.deepEqual(gameDraftPrefill({ home: "BOS", away: "BOS" }), {
    team: "BOS",
    opponent: "",
    verified: false,
  });
  assert.deepEqual(gameDraftPrefill({}), {
    team: "",
    opponent: "",
    verified: false,
  });

  const boardSrc = read("src/Board");
  for (const token of [
    '"schedule"',
    '"matchup"',
    "tip:",
    "readBoardCache",
    "saveBoardCache",
    "uncachedBoardGames",
    "availabilityAlerts",
    "confirmedStarters",
    "strengthAdjustment",
    "Linking.openURL",
    "Availability unknown",
    "no-forecast",
    "<RosterRow",
    "<Headshot",
    "<TeamLogo",
    "<PlayerProfile",
    "not win probabilities",
  ])
    assert.ok(boardSrc.includes(token), `Board.js missing ${token}`);
  assert.doesNotMatch(boardSrc, /sample|Add prop/);

  const gameSrc = read("src/Game");
  assert.match(gameSrc, /Add prop/);
  assert.match(gameSrc, /gameDraftPrefill\(inputs\)/);
  assert.match(gameSrc, /<PickLabSlate\b/);
});

test("Board cache helpers and availability intel selectors", () => {
  const {
    boardCacheKey,
    pruneBoardCache,
    uncachedBoardGames,
    availabilityAlerts,
    confirmedStarters,
    strengthAdjustment,
    projectedLeaders,
  } = require("../src/presentation");

  const now = Date.parse("2026-12-28T18:00:00Z");
  const g1 = { gameId: "101", tipUtc: "2026-12-28T23:00:00Z", away: { tricode: "NYK" }, home: { tricode: "BOS" } };
  const g2 = { gameId: "102", tipUtc: "2026-12-29T01:00:00Z", away: { tricode: "MIA" }, home: { tricode: "PHI" } };
  const old = { gameId: "099", tipUtc: "2026-12-28T10:00:00Z", away: { tricode: "LAL" }, home: { tricode: "GSW" } };
  const k1 = boardCacheKey(g1);
  const kOld = boardCacheKey(old);
  const pruned = pruneBoardCache(
    {
      [k1]: { status: "ready", tipUtc: g1.tipUtc, data: { ok: true } },
      [kOld]: { status: "ready", tipUtc: old.tipUtc, data: { ok: false } },
    },
    now,
  );
  assert.ok(pruned[k1]);
  assert.equal(pruned[kOld], undefined);
  assert.deepEqual(
    uncachedBoardGames([g1, g2], pruned).map((g) => g.gameId),
    ["102"],
  );

  const matchup = {
    home: {
      team: { TEAM_ABBREVIATION: "BOS" },
      players: [
        { PLAYER_ID: 1, PLAYER_NAME: "Star A", MIN: 36, PTS: 30, availability: "Out", availabilityCategory: "rest", availabilityReason: "Load management" },
        { PLAYER_ID: 2, PLAYER_NAME: "Guard B", MIN: 28, PTS: 16, availability: "Available", lineupRole: "Starter", minuteLimit: "24 min limit" },
        { PLAYER_ID: 3, PLAYER_NAME: "Bench C", MIN: 31, PTS: 14, availability: "Questionable" },
      ],
    },
    away: { team: { TEAM_ABBREVIATION: "NYK" }, players: [] },
    prediction: { homeEdgePct: 58, awayEdgePct: 42 },
    availability: {
      baselineHomePct: 68,
      baselineAwayPct: 32,
      adjustedHomePct: 58,
      adjustedAwayPct: 42,
      baselineTop5Pts: { BOS: 60, NYK: 50 },
      adjustedTop5Pts: { BOS: 30, NYK: 50 },
      excludedOut: { BOS: ["Star A"], NYK: [] },
      starters: { BOS: ["Guard B"], NYK: [] },
      alerts: [
        { team: "BOS", player: "Star A", status: "Out", category: "rest", reason: "Load management" },
        { team: "BOS", player: "Guard B", status: "Available", minuteLimit: "24 min limit" },
      ],
    },
  };
  assert.equal(availabilityAlerts(matchup).length, 2);
  assert.deepEqual(confirmedStarters(matchup, "BOS"), ["Guard B"]);
  const adj = strengthAdjustment(matchup, "BOS", "NYK");
  assert.equal(adj.baselineHomePct, 68);
  assert.equal(adj.adjustedHomePct, 58);
  assert.deepEqual(adj.excludedOut.BOS, ["Star A"]);
  // Confirmed starter ranks above non-starter even with fewer minutes; Out is excluded.
  assert.deepEqual(
    projectedLeaders(matchup.home.players, 5).map((p) => p.PLAYER_ID),
    [2, 3],
  );
});

test("draft errors point to the invalid field and prioritize bans", () => {
  const { draftErrors } = require("../src/presentation");
  const draft = {
    player: "Miles Reed",
    team: "HBR",
    position: "G",
    opponent: "SKY",
    games: "26,24,18,27,25,31,28",
    market: "PTS",
    side: "Over",
    line: "21.5",
    odds: "1.74",
    rate: 1.4,
    volume: 19,
    d7: 27,
    season: 26,
    notes: "Both checked",
  };
  assert.deepEqual(draftErrors(draft, []), {});
  assert.deepEqual(
    Object.keys(draftErrors({ ...draft, opponent: "" }, ["miles reed"])),
    ["player"],
  );
  for (const [key, value] of Object.entries({
    team: "sky",
    games: "1 2",
    odds: 1,
    volume: -1,
    season: 0,
    d7: "",
    notes: " ",
    rate: "Infinity",
    position: "",
    line: "abc",
  })) {
    assert.ok(
      draftErrors({ ...draft, [key]: value }, [])[key] ||
        (key === "team" && draftErrors({ ...draft, team: "sky" }, []).opponent),
      key,
    );
  }
  assert.ok(draftErrors({ ...draft, side: "At least" }, []).line);
});

test("recent games show newest first and preserve oldest-first prefill and full history", () => {
  const { recentRows, gameLabel } = require("../src/presentation");
  const games = [{ PTS: 4 }, { PTS: 5 }];
  assert.deepEqual(
    recentRows({ games }).map((x) => x.PTS),
    [5, 4],
  );
  assert.equal(games[0].PTS, 4);
  assert.equal(
    recentRows({ games, recent_games: Array(10).fill({}) }).length,
    10,
  );
  assert.deepEqual(
    gameLabel({ GAME_DATE: "Dec 22, 2026", MATCHUP: "HBR vs. SKY" }),
    ["Dec 22", "SKY"],
  );
  assert.deepEqual(gameLabel({}), ["—", "—"]);
});

test("empty filter, failed request and empty schedule stay distinct", () => {
  const { emptyHint } = require("../src/presentation");
  assert.equal(
    emptyHint("roster", 0, "Reed", false, ""),
    "No matching players",
  );
  assert.equal(emptyHint("games", 0, "", true, ""), "");
  assert.equal(emptyHint("games", 0, "", false, "Network"), "");
  assert.match(emptyHint("games", 0, "", false, ""), /No upcoming/);
  assert.doesNotMatch(
    read("src/Stats"),
    /visiblePlayers.length \? visiblePlayers : players/,
  );
});

test("minimum targets, keyboard, forecast, settings and release sheet feedback", () => {
  for (const path of [
    "src/Board",
    "src/PickLabSlate",
    "src/Chat",
    "src/Stats",
    "src/Game",
    "src/MatchupView",
    "App",
  ])
    assert.doesNotMatch(read(path), /minHeight: (?:3\d|4[0-3])\b/);
  assert.doesNotMatch(read("src/Chat"), /Sparkles/);
  assert.doesNotMatch(read("src/MatchupView"), /Players Playing/);
  assert.match(read("src/Game"), /Game forecast/);
  assert.match(read("App"), /Saved server/);
  assert.match(read("src/UpdateSheet"), /Check your connection/);
});

test("outcome cells and profile actions use semantic tokens and scalable type", () => {
  for (const [mode, theme] of Object.entries(themes)) {
    for (const outcome of ["hit", "push", "miss"]) {
      const cell = theme.logStyles[outcome];
      const preset = theme.statusStyles[outcome];
      assert.equal(
        cell.backgroundColor,
        mode === "Dark" && outcome !== "push"
          ? preset.color
          : preset.backgroundColor,
      );
      assert.equal(
        cell.color,
        mode === "Dark" && outcome !== "push"
          ? theme.colors.canvas
          : preset.color,
      );
    }
  }
  assert.match(read("src/PlayerProfile"), /<Button\s+prominent/);
  assert.match(read("src/ui"), /fontScale/);
  assert.match(read("src/EntrySheet"), /Math.min\(height \* 0.7,/);
});

test("Android measures uppercase text before layout and keeps all tab names accessible", () => {
  const ui = read("src/ui");
  assert.match(ui, /Platform.OS === "android" && uppercase/);
  assert.match(ui, /accessibilityLabel=\{item\}/);
  assert.match(
    read("src/Chat"),
    /disabled=\{busy\}[\s\S]{0,80}setMessages\(\[\]\)/,
  );
  assert.match(read("src/Game"), /<RosterRow\s+disabled=\{!!busy\}/);
});

test("mockup-aligned segmented, dock, portrait, and sheet badge tokens match Dark and Light", () => {
  assert.equal(themes.Dark.colors.segmentBg, "#A6CA43");
  assert.equal(themes.Dark.colors.segmentText, "#0A0C09");
  assert.equal(themes.Light.colors.segmentBg, "#DCE9C5");
  assert.equal(themes.Light.colors.segmentText, "#2D3F0E");
  assert.equal(themes.Dark.colors.dockActiveBg, "#2D3F0E");
  assert.equal(themes.Dark.colors.dockActiveText, "#A6CA43");
  assert.equal(themes.Light.colors.dockActiveBg, "#2D3F0E");
  assert.equal(themes.Light.colors.dockActiveText, "#F4F7F0");
  assert.equal(themes.Dark.colors.evidenceBg, "#141A0E");
  assert.equal(themes.Light.colors.evidenceBg, "#F4F7F0");

  const ui = read("src/ui");
  assert.match(ui, /colors\.segmentBg/);
  assert.match(ui, /colors\.segmentText/);
  assert.match(ui, /colors\.dockActiveBg/);
  assert.match(ui, /colors\.dockActiveText/);

  const media = read("src/Media");
  assert.match(media, /if \(portrait\)[\s\S]*?resizeMode="contain"/);

  const sheet = read("src/EntrySheet");
  assert.match(sheet, /borderRadius: radii\.stripCell[\s\S]*?Unverified/);
});

test("every UI file referencing spacing or radii imports or declares it", () => {
  const path = require("node:path");
  const mobileDir = path.resolve(__dirname, "..");
  const srcFiles = fs
    .readdirSync(path.join(mobileDir, "src"))
    .filter((f) => f.endsWith(".js") && f !== "theme.js")
    .map((f) => "src/" + f);
  for (const rel of ["App.js", ...srcFiles]) {
    const src = fs.readFileSync(path.join(mobileDir, rel), "utf8");
    for (const tok of ["spacing", "radii"]) {
      if (new RegExp(`\\b${tok}\\.`).test(src)) {
        const declared =
          new RegExp(`import\\s*\\{[^}]*\\b${tok}\\b[^}]*\\}`).test(src) ||
          new RegExp(`const\\s+${tok}\\s*=`).test(src);
        assert.ok(declared, `${rel} references ${tok}. without importing or declaring ${tok}`);
      }
    }
  }
});

test("Chat formats timestamps and warns when web search is off", () => {
  const { formatChatTime } = require("../src/presentation");
  assert.equal(formatChatTime(""), "");
  assert.equal(formatChatTime("not-a-date"), "");
  assert.ok(formatChatTime("2026-12-28T08:39:26Z").length > 0);
  const chat = read("src/Chat");
  assert.match(chat, /formatChatTime/);
  assert.match(chat, /m\.received/);
  assert.match(chat, /Web search is OFF/);
});

test("Board Suggested Parlay helpers, cache keys, and UI contracts", () => {
  const {
    parlaySlateKey,
    buildParlayGamesPayload,
  } = require("../src/presentation");
  const g1 = { gameId: "1", tipUtc: "2026-12-29T01:00:00Z", away: { tricode: "CLE" }, home: { tricode: "BOS" }, status: "8:00 PM EST" };
  const g2 = { gameId: "2", tipUtc: "2026-12-29T02:00:00Z", away: { tricode: "GSW" }, home: { tricode: "PHX" }, status: "9:00 PM EST" };
  assert.equal(
    parlaySlateKey([g1, g2], ["Player B", "player a"]),
    parlaySlateKey([g2, g1], ["PLAYER A", "Player B"]),
  );
  assert.notEqual(
    parlaySlateKey([g1, g2], ["Player A"]),
    parlaySlateKey([g1], ["Player A"]),
  );
  assert.notEqual(
    parlaySlateKey([g1], ["Player A"]),
    parlaySlateKey([g1], []),
  );

  const payload = buildParlayGamesPayload([g1], {
    "1": {
      status: "ready",
      data: {
        prediction: { predictedWinner: { tricode: "BOS" } },
        home: {
          players: [
            { PLAYER_NAME: "Out Star", PTS: 30, MIN: 36, availability: "Out" },
            { PLAYER_NAME: "Active Star", PTS: 27, MIN: 35, availability: "Available", lineupRole: "Starter" },
          ],
        },
        away: { players: [{ PLAYER_NAME: "Away Guard", PTS: 22, MIN: 33 }] },
      },
    },
  });
  assert.equal(payload.length, 1);
  assert.deepEqual(payload[0].homePlayers.map((p) => p.name), ["Active Star"]);
  assert.deepEqual(payload[0].awayPlayers.map((p) => p.name), ["Away Guard"]);

  const boardSrc = read("src/Board");
  for (const token of [
    '"parlay"',
    "readParlayCache",
    "saveParlayCache",
    "parlaySlateKey",
    "buildParlayGamesPayload",
    "Suggested Parlay",
    "Draft in PickLab",
    "Sources (",
    "Linking.openURL",
  ])
    assert.ok(boardSrc.includes(token), `Board.js missing ${token}`);
  assert.doesNotMatch(boardSrc, /Sparkles/);
  assert.match(read("App"), /<Board[\s\S]*?bans=\{bans\}/);
});

test("Prediction history helpers track, settle, summarize, filter, and enforce UI contracts", () => {
  const {
    recordPrediction,
    settlePredictionHistory,
    predictionHistoryStats,
    filterPredictionHistory,
    pendingResultDates,
  } = require("../src/presentation");

  // Record upcoming game projection
  const game1 = {
    gameId: "401810001",
    date: "2026-12-28",
    tipUtc: "2026-12-29T01:00:00Z",
    away: { tricode: "BOS" },
    home: { tricode: "LAL" },
  };
  const forecast1 = {
    prediction: {
      predictedWinner: { tricode: "BOS", name: "Boston Celtics" },
      marginEstimate: -5.2,
      confidence: "Moderate Lean",
    },
  };
  let hist = recordPrediction([], game1, forecast1, "2026-12-28T20:00:00Z");
  assert.equal(hist.length, 1);
  assert.equal(hist[0].status, "pending");
  assert.equal(hist[0].predictedWinner, "BOS");

  // Record second game (will be settled via away/home + ±1 day fallback)
  const game2 = {
    gameId: "0022600999",
    date: "2026-12-27",
    tipUtc: "2026-12-28T00:30:00Z",
    away: { tricode: "NYK" },
    home: { tricode: "MIA" },
  };
  const forecast2 = {
    prediction: {
      predictedWinner: { tricode: "NYK", name: "New York Knicks" },
      marginEstimate: 2.1,
      confidence: "Toss-Up",
    },
  };
  hist = recordPrediction(hist, game2, forecast2, "2026-12-27T18:00:00Z");
  assert.equal(hist.length, 2);

  // Pending dates include dates of unsettled games
  const dates = pendingResultDates(hist);
  assert.ok(dates.includes("2026-12-28"));
  assert.ok(dates.includes("2026-12-27"));

  // Pending-only stats show null winRate
  const pendingStats = predictionHistoryStats(hist);
  assert.equal(pendingStats.winRate, null);
  assert.equal(pendingStats.hits, 0);
  assert.equal(pendingStats.misses, 0);
  assert.equal(pendingStats.pending, 2);

  // Empty stats
  assert.deepEqual(predictionHistoryStats([]), {
    total: 0,
    settled: 0,
    hits: 0,
    misses: 0,
    pending: 0,
    winRate: null,
  });

  // Settle game1 by gameId (HIT) and game2 by away/home ±1 day fallback (MISS)
  const settled = settlePredictionHistory(hist, [
    {
      gameId: "401810001",
      date: "2026-12-28",
      away: { tricode: "BOS", score: 114 },
      home: { tricode: "LAL", score: 108 },
      winnerTricode: "BOS",
    },
    {
      gameId: "401810777",
      date: "2026-12-28",
      away: { tricode: "NYK", score: 99 },
      home: { tricode: "MIA", score: 104 },
      winnerTricode: "MIA",
    },
  ]);

  const g1 = settled.find((e) => e.gameId === "401810001");
  const g2 = settled.find((e) => e.gameId === "0022600999");
  assert.equal(g1.status, "hit");
  assert.equal(g1.awayScore, 114);
  assert.equal(g1.homeScore, 108);
  assert.equal(g2.status, "miss");
  assert.equal(g2.actualWinner, "MIA");

  // Re-recording an already settled game preserves its settled result
  const rerecorded = recordPrediction(settled, game1, {
    prediction: { predictedWinner: { tricode: "LAL" } },
  });
  assert.equal(rerecorded.find((e) => e.gameId === "401810001").status, "hit");
  assert.equal(rerecorded.find((e) => e.gameId === "401810001").predictedWinner, "BOS");

  const stats = predictionHistoryStats(settled);
  assert.equal(stats.hits, 1);
  assert.equal(stats.misses, 1);
  assert.equal(stats.settled, 2);
  assert.equal(stats.winRate, 50);

  assert.equal(filterPredictionHistory(settled, "All").length, 2);
  assert.equal(filterPredictionHistory(settled, "Hits").length, 1);
  assert.equal(filterPredictionHistory(settled, "Misses").length, 1);

  // Source contracts for PredictionHistory.js, Board.js, and App.js
  const phSrc = read("src/PredictionHistory");
  for (const token of [
    "useTheme",
    "PREDICTION HISTORY",
    "WIN RATE",
    "HITS",
    "MISSES",
    "View full history",
    "Sync results",
    "All",
    "Hits",
    "Misses",
    "Past accuracy is not a guarantee",
  ])
    assert.ok(phSrc.includes(token), `PredictionHistory.js missing ${token}`);
  assert.doesNotMatch(phSrc, /color:\s*"white"|backgroundColor:\s*"white"/);

  assert.ok(read("src/Board").includes("onRecordPrediction"), "Board.js must invoke onRecordPrediction");
  assert.ok(read("App").includes("PredictionHistoryCard"), "App.js must render PredictionHistoryCard");
  assert.ok(read("App").includes("PredictionHistorySheet"), "App.js must render PredictionHistorySheet");
});

test("Stats Teams conference helpers separate East and West and enforce UI contracts", () => {
  const {
    teamConference,
    filterTeamsByConference,
    groupTeamsByConference,
  } = require("../src/presentation");
  const { teams: rosterTeams } = require("../assets/nba/roster.json");

  assert.equal(rosterTeams.length, 30);
  let eastCount = 0;
  let westCount = 0;
  for (const t of rosterTeams) {
    const byId = teamConference({ TEAM_ID: t.id });
    const byCode = teamConference({ TEAM_ABBREVIATION: t.code });
    const byName = teamConference({ TEAM_NAME: t.name });
    assert.ok(byId === "East" || byId === "West", `Unexpected conference for id ${t.code}: ${byId}`);
    assert.equal(byCode, byId, `Code mismatch for ${t.code}`);
    assert.equal(byName, byId, `Name mismatch for ${t.name}`);
    if (byId === "East") eastCount += 1;
    if (byId === "West") westCount += 1;
  }
  assert.equal(eastCount, 15);
  assert.equal(westCount, 15);

  const expectedEast = ["BOS", "NYK", "MIA", "ATL", "TOR", "WAS", "CLE", "MIL", "PHI", "IND", "CHI", "DET", "ORL", "CHA", "BKN"];
  const expectedWest = ["LAL", "GSW", "DEN", "OKC", "DAL", "PHX", "LAC", "MIN", "NOP", "MEM", "HOU", "SAS", "SAC", "POR", "UTA"];
  for (const code of expectedEast) assert.equal(teamConference({ TEAM_ABBREVIATION: code }), "East", code);
  for (const code of expectedWest) assert.equal(teamConference({ TEAM_ABBREVIATION: code }), "West", code);

  // ESPN short aliases
  assert.equal(teamConference({ TEAM_ABBREVIATION: "GS" }), "West");
  assert.equal(teamConference({ TEAM_ABBREVIATION: "NO" }), "West");
  assert.equal(teamConference({ TEAM_ABBREVIATION: "NY" }), "East");
  assert.equal(teamConference({ TEAM_ABBREVIATION: "SA" }), "West");
  assert.equal(teamConference({ TEAM_ABBREVIATION: "UTAH" }), "West");
  assert.equal(teamConference({ TEAM_ABBREVIATION: "WSH" }), "East");

  // Explicit CONFERENCE / conference overrides
  assert.equal(teamConference({ TEAM_ABBREVIATION: "XXX", CONFERENCE: "Eastern" }), "East");
  assert.equal(teamConference({ conference: "west" }), "West");

  // Unknown teams
  assert.equal(teamConference({ TEAM_ABBREVIATION: "ZZZ" }), "");
  assert.equal(teamConference(null), "");

  // filterTeamsByConference
  const sample = [
    { TEAM_ID: 1, TEAM_ABBREVIATION: "BOS", TEAM_NAME: "Boston Celtics" },
    { TEAM_ID: 2, TEAM_ABBREVIATION: "LAL", TEAM_NAME: "Los Angeles Lakers" },
    { TEAM_ID: 3, TEAM_ABBREVIATION: "NYK", TEAM_NAME: "New York Knicks" },
    { TEAM_ID: 4, TEAM_ABBREVIATION: "LAC", TEAM_NAME: "Los Angeles Clippers" },
  ];
  assert.deepEqual(filterTeamsByConference(sample, "All", "").map((t) => t.TEAM_ABBREVIATION), ["BOS", "LAL", "NYK", "LAC"]);
  assert.deepEqual(filterTeamsByConference(sample, "East", "").map((t) => t.TEAM_ABBREVIATION), ["BOS", "NYK"]);
  assert.deepEqual(filterTeamsByConference(sample, "West", "").map((t) => t.TEAM_ABBREVIATION), ["LAL", "LAC"]);
  assert.deepEqual(filterTeamsByConference(sample, "West", "los").map((t) => t.TEAM_ABBREVIATION), ["LAL", "LAC"]);
  assert.deepEqual(filterTeamsByConference(sample, "East", "los"), []);
  assert.deepEqual(filterTeamsByConference(sample, "East", "nyk").map((t) => t.TEAM_ABBREVIATION), ["NYK"]);

  // groupTeamsByConference
  const grouped = groupTeamsByConference(sample);
  assert.deepEqual(
    grouped.map((g) => ({ key: g.key, title: g.title, codes: g.teams.map((t) => t.TEAM_ABBREVIATION) })),
    [
      { key: "East", title: "Eastern Conference", codes: ["BOS", "NYK"] },
      { key: "West", title: "Western Conference", codes: ["LAL", "LAC"] },
    ],
  );
  const westOnly = groupTeamsByConference([sample[1], sample[3]]);
  assert.deepEqual(westOnly.map((g) => g.key), ["West"]);

  const withUnknown = groupTeamsByConference([
    sample[0],
    { TEAM_ID: 99, TEAM_ABBREVIATION: "ZZZ", TEAM_NAME: "Mystery Squad" },
  ]);
  assert.deepEqual(
    withUnknown.map((g) => ({ key: g.key, title: g.title, codes: g.teams.map((t) => t.TEAM_ABBREVIATION) })),
    [
      { key: "East", title: "Eastern Conference", codes: ["BOS"] },
      { key: "Other", title: "Other Teams", codes: ["ZZZ"] },
    ],
  );

  // Stats.js UI contract
  const statsSrc = read("src/Stats");
  assert.ok(statsSrc.includes("filterTeamsByConference"), "Stats.js must use filterTeamsByConference");
  assert.ok(statsSrc.includes("groupTeamsByConference"), "Stats.js must use groupTeamsByConference");
  assert.match(statsSrc, /<Choice[\s\S]*?variant="segmented"[\s\S]*?\["All",\s*"East",\s*"West"\][\s\S]*?set=\{setConference\}/);
  assert.ok(statsSrc.includes("group.title"), "Stats.js must render group.title");
  assert.ok(statsSrc.includes("group.teams"), "Stats.js must render group.teams");
  assert.ok(statsSrc.includes('conference === "All"'), 'Stats.js must branch on conference === "All"');
});

test("Prediction history settles UTC-dated legacy entries, derives ET slate dates, settles from schedule, and renders Badge labels", () => {
  const {
    recordPrediction,
    settlePredictionHistory,
    pendingResultDates,
    completedResultsFromSchedule,
    filterPredictionHistory,
  } = require("../src/presentation");

  // 1. recordPrediction derives ET slate date from tipUtc, normalizes aliases, and locks after tip-off
  const miaDal = {
    gameId: "401910214",
    date: "2026-12-30",
    tipUtc: "2026-12-30T01:00Z",
    away: { tricode: "MIA" },
    home: { tricode: "DAL" },
  };
  const dalPick = {
    prediction: {
      predictedWinner: { tricode: "DAL", name: "Dallas Mavericks" },
      marginEstimate: 4.5,
      confidence: "Moderate Lean",
    },
  };
  let hist = recordPrediction([], miaDal, dalPick, "2026-12-29T20:00:00Z");
  assert.equal(hist[0].date, "2026-12-29");
  assert.equal(hist[0].predictedWinner, "DAL");

  // Updating before tip-off is allowed
  const updatedPreTip = recordPrediction(
    hist,
    miaDal,
    { prediction: { predictedWinner: { tricode: "MIA", name: "Miami Heat" } } },
    "2026-12-29T22:00:00Z",
  );
  assert.equal(updatedPreTip[0].predictedWinner, "MIA");

  // Updating after tip-off must NOT overwrite locked pre-tip pick
  const lockedPostTip = recordPrediction(
    hist,
    miaDal,
    { prediction: { predictedWinner: { tricode: "MIA", name: "Miami Heat" } } },
    "2026-12-30T02:00:00Z",
  );
  assert.equal(lockedPostTip[0].predictedWinner, "DAL");

  // Alias normalization and deduplication across ESPN vs nba_api gameId
  const nyGs = {
    gameId: "0022600900",
    date: "2026-12-30",
    tipUtc: "2026-12-30T02:00Z",
    away: { tricode: "NY" },
    home: { tricode: "GS" },
  };
  const gsHist = recordPrediction(
    [],
    nyGs,
    { prediction: { predictedWinner: { tricode: "GS" } } },
    "2026-12-29T20:00:00Z",
  );
  assert.equal(gsHist[0].awayTricode, "NYK");
  assert.equal(gsHist[0].homeTricode, "GSW");
  assert.equal(gsHist[0].predictedWinner, "GSW");
  assert.equal(gsHist[0].date, "2026-12-29");

  const dedupedByMatchup = recordPrediction(
    gsHist,
    {
      gameId: "401910900",
      date: "2026-12-29",
      tipUtc: "2026-12-30T02:00Z",
      away: { tricode: "NYK" },
      home: { tricode: "GSW" },
    },
    { prediction: { predictedWinner: { tricode: "GSW" } } },
    "2026-12-29T21:00:00Z",
  );
  assert.equal(dedupedByMatchup.length, 1);

  // 2. pendingResultDates includes ET slate date for legacy UTC-dated entries and handles missing tipUtc
  const legacyEntry = {
    gameId: "401910214",
    date: "2026-12-30",
    tipUtc: "2026-12-30T01:00Z",
    awayTricode: "MIA",
    homeTricode: "DAL",
    predictedWinner: "DAL",
    status: "pending",
  };
  const legacyDates = pendingResultDates([legacyEntry]);
  assert.ok(legacyDates.includes("2026-12-29"), `Expected 2026-12-29 in ${JSON.stringify(legacyDates)}`);
  assert.ok(legacyDates.includes("2026-12-30"), `Expected 2026-12-30 in ${JSON.stringify(legacyDates)}`);

  const noTipDates = pendingResultDates([
    { gameId: "x", date: "2026-12-30", status: "pending" },
  ]);
  assert.ok(noTipDates.includes("2026-12-29"), `Expected 2026-12-29 in ${JSON.stringify(noTipDates)}`);
  assert.ok(noTipDates.includes("2026-12-30"), `Expected 2026-12-30 in ${JSON.stringify(noTipDates)}`);

  const manyPending = Array.from({ length: 20 }, (_, i) => ({
    gameId: String(1000 + i),
    date: `2026-12-${String(i + 1).padStart(2, "0")}`,
    status: "pending",
  }));
  assert.ok(pendingResultDates(manyPending).length <= 14);

  // 3. settlePredictionHistory settles legacy UTC-dated MIA @ DAL entry and normalizes date
  const espnResult = {
    gameId: "401910214",
    date: "2026-12-29",
    tipUtc: "2026-12-30T01:00Z",
    away: { tricode: "MIA", score: 99 },
    home: { tricode: "DAL", score: 115 },
    winnerTricode: "DAL",
  };
  const settledLegacy = settlePredictionHistory([legacyEntry], [espnResult]);
  assert.equal(settledLegacy[0].status, "hit");
  assert.equal(settledLegacy[0].actualWinner, "DAL");
  assert.equal(settledLegacy[0].awayScore, 99);
  assert.equal(settledLegacy[0].homeScore, 115);
  assert.equal(settledLegacy[0].date, "2026-12-29");

  // Unchanged array reference when nothing settles
  assert.equal(settlePredictionHistory(settledLegacy, [espnResult]), settledLegacy);

  // Fallback by normalized away/home + tipUtc when gameId differs or aliases are used
  const fallbackSettled = settlePredictionHistory(
    [
      {
        gameId: "0022600514",
        date: "2026-12-30",
        tipUtc: "2026-12-30T01:00Z",
        awayTricode: "MIA",
        homeTricode: "DAL",
        predictedWinner: "DAL",
        status: "pending",
      },
      {
        gameId: "0022600999",
        date: "2026-12-30",
        tipUtc: "2026-12-30T02:00Z",
        awayTricode: "NY",
        homeTricode: "GS",
        predictedWinner: "GS",
        status: "pending",
      },
    ],
    [
      {
        gameId: "401910214",
        date: "2026-12-29",
        tipUtc: "2026-12-30T01:00Z",
        away: { tricode: "MIA", score: 99 },
        home: { tricode: "DAL", score: 115 },
        winnerTricode: "DAL",
      },
      {
        gameId: "401910888",
        date: "2026-12-29",
        tipUtc: "2026-12-30T02:00Z",
        away: { tricode: "NYK", score: 101 },
        home: { tricode: "GSW", score: 112 },
        winnerTricode: "GSW",
      },
    ],
  );
  assert.equal(fallbackSettled[0].status, "hit");
  assert.equal(fallbackSettled[1].status, "hit");
  assert.equal(fallbackSettled[1].actualWinner, "GSW");

  // 4. completedResultsFromSchedule extracts only Final games with distinct scores
  const schedGames = [
    {
      gameId: "401910214",
      date: "2026-12-30",
      status: "Final",
      tipUtc: "2026-12-30T01:00Z",
      isUpcoming: false,
      away: { tricode: "MIA", score: 99 },
      home: { tricode: "DAL", score: 115 },
    },
    {
      gameId: "401910220",
      date: "2026-12-30",
      status: "Q3 5:12",
      tipUtc: "2026-12-30T03:00Z",
      isUpcoming: true,
      away: { tricode: "LAL", score: 70 },
      home: { tricode: "PHX", score: 68 },
    },
    {
      gameId: "401910221",
      date: "2026-12-30",
      status: "Final",
      tipUtc: "2026-12-30T02:00Z",
      isUpcoming: false,
      away: { tricode: "BOS", score: 0 },
      home: { tricode: "NYK", score: 0 },
    },
  ];
  const fromSched = completedResultsFromSchedule(schedGames);
  assert.equal(fromSched.length, 1);
  assert.equal(fromSched[0].gameId, "401910214");
  assert.equal(fromSched[0].date, "2026-12-29");
  assert.equal(fromSched[0].winnerTricode, "DAL");
  const settledFromSched = settlePredictionHistory([legacyEntry], fromSched);
  assert.equal(settledFromSched[0].status, "hit");

  // filterPredictionHistory sorts newest-first by date, tipUtc, settledAt
  const sorted = filterPredictionHistory([
    { gameId: "a", date: "2026-12-29", tipUtc: "2026-12-30T00:00Z", settledAt: "2026-12-30T02:30:00Z", status: "hit" },
    { gameId: "b", date: "2026-12-29", tipUtc: "2026-12-30T01:00Z", settledAt: "2026-12-30T03:30:00Z", status: "hit" },
    { gameId: "c", date: "2026-12-29", tipUtc: "2026-12-30T01:00Z", settledAt: "2026-12-30T03:45:00Z", status: "miss" },
  ], "All");
  assert.deepEqual(sorted.map((x) => x.gameId), ["c", "b", "a"]);

  // 5. UI & wiring contracts
  const phSrc = read("src/PredictionHistory");
  assert.doesNotMatch(phSrc, /tone="neutral"/);
  const badgeTags = phSrc.match(/<Badge\b[^>]*>/g) || [];
  assert.ok(badgeTags.length >= 2, "Expected at least 2 Badge usages in PredictionHistory.js");
  for (const tag of badgeTags) {
    assert.ok(tag.includes("label="), `Badge missing label prop: ${tag}`);
  }

  const appSrc = read("App");
  assert.doesNotMatch(appSrc, /autoSyncedSettingsRef/);
  assert.ok(appSrc.includes("predictionHistoryRef"), "App.js must read latest history via predictionHistoryRef");
  assert.match(appSrc, /<Board[\s\S]*?onSettlePredictions=/);
  assert.match(appSrc, /<Stats[\s\S]*?onSettlePredictions=/);
  assert.match(appSrc, /<Stats[\s\S]*?onRecordPrediction=/);

  const boardSrc = read("src/Board");
  assert.ok(boardSrc.includes("completedResultsFromSchedule"), "Board.js must use completedResultsFromSchedule");
  assert.ok(boardSrc.includes("onSettlePredictions"), "Board.js must invoke onSettlePredictions");

  const statsSrc = read("src/Stats");
  assert.ok(statsSrc.includes("completedResultsFromSchedule"), "Stats.js must use completedResultsFromSchedule");
  assert.ok(statsSrc.includes("onSettlePredictions"), "Stats.js must invoke onSettlePredictions");
  assert.ok(statsSrc.includes("onRecordPrediction"), "Stats.js must invoke onRecordPrediction");
});

test("Parlay history helpers track, settle, summarize, filter, and enforce UI contracts", () => {
  const {
    recordParlayPrediction,
    settleParlayHistory,
    parlayHistoryStats,
    filterParlayHistory,
    pendingParlayDates,
  } = require("../src/presentation");

  const games = [
    {
      gameId: "401910101",
      tipUtc: "2026-12-30T00:30:00Z",
      away: { tricode: "NY" },
      home: { tricode: "GS" },
    },
    {
      gameId: "401910102",
      tipUtc: "2026-12-30T01:30:00Z",
      away: { tricode: "LAL" },
      home: { tricode: "DAL" },
    },
    {
      gameId: "401910103",
      tipUtc: "2026-12-30T02:00:00Z",
      away: { tricode: "BOS" },
      home: { tricode: "MIA" },
    },
  ];

  // 1. Ignores parlays with fewer than 2 legs
  assert.deepEqual(
    recordParlayPrediction([], { nbaDate: "2026-12-29", legs: [{ player: "Stephen Curry", team: "GS", opponent: "NY", market: "PTS", side: "Over", line: 24.5 }] }, games, "2026-12-29T20:00:00Z"),
    [],
  );

  // 2. Records 2-leg and 3-leg parlays with alias normalization and deterministic deduplication
  const parlay2 = {
    nbaDate: "2026-12-29",
    summary: "Two strong leans across distinct matchups.",
    legs: [
      { player: "Stephen Curry", team: "GS", opponent: "NY", market: "PTS", side: "Over", line: 24.5, confidence: "Strong Lean" },
      { player: "Luka Doncic", team: "DAL", opponent: "LAL", market: "AST", side: "At least", line: 8, confidence: "Moderate Lean" },
    ],
  };
  let hist = recordParlayPrediction([], parlay2, games, "2026-12-29T20:00:00Z");
  assert.equal(hist.length, 1);
  assert.equal(hist[0].date, "2026-12-29");
  assert.equal(hist[0].status, "pending");
  assert.equal(hist[0].legs[0].team, "GSW");
  assert.equal(hist[0].legs[0].opponent, "NYK");
  assert.equal(hist[0].legs[0].gameId, "401910101");
  assert.equal(hist[0].legs[1].gameId, "401910102");

  // Re-recording the exact same parlay deduplicates by parlayId
  const deduped = recordParlayPrediction(hist, parlay2, games, "2026-12-29T20:05:00Z");
  assert.equal(deduped.length, 1);

  // 3-leg parlay on a different date
  const parlay3 = {
    nbaDate: "2026-12-28",
    legs: [
      { player: "P.J. Washington", team: "DAL", opponent: "LAL", market: "REB", side: "Under", line: 8.5 },
      { player: "Jalen Brunson", team: "NYK", opponent: "GSW", market: "PTS", side: "Over", line: 25.5 },
      { player: "Jayson Tatum", team: "BOS", opponent: "MIA", market: "PTS", side: "At least", line: 25 },
    ],
  };
  hist = recordParlayPrediction(hist, parlay3, games, "2026-12-28T20:00:00Z");
  assert.equal(hist.length, 2);

  // pendingParlayDates returns unique sorted dates capped at 14
  const pDates = pendingParlayDates(hist);
  assert.deepEqual(pDates.includes("2026-12-28"), true);
  assert.deepEqual(pDates.includes("2026-12-29"), true);
  assert.ok(pendingParlayDates(Array.from({ length: 20 }, (_, i) => ({
    parlayId: `p${i}`,
    date: `2026-12-${String(i + 1).padStart(2, "0")}`,
    status: "pending",
    legs: [],
  }))).length <= 14);

  // 3. settleParlayHistory handles diacritics, punctuation, Over/Under/At least, push, void/DNP
  const results = [
    {
      gameId: "401910101",
      date: "2026-12-29",
      tipUtc: "2026-12-30T00:30:00Z",
      away: { tricode: "NYK", score: 105 },
      home: { tricode: "GSW", score: 112 },
      players: [
        { name: "Stephen Curry", team: "GSW", PTS: 31, REB: 5, AST: 6, MIN: 33, didNotPlay: false },
        { name: "Jalen Brunson", team: "NYK", PTS: 22, REB: 3, AST: 7, MIN: 34, didNotPlay: false },
      ],
    },
    {
      gameId: "401910102",
      date: "2026-12-29",
      tipUtc: "2026-12-30T01:30:00Z",
      away: { tricode: "LAL", score: 101 },
      home: { tricode: "DAL", score: 110 },
      players: [
        { name: "Luka Dončić", team: "DAL", PTS: 29, REB: 9, AST: 10, MIN: 36, didNotPlay: false },
        { name: "PJ Washington", team: "DAL", PTS: 14, REB: 6, AST: 2, MIN: 28, didNotPlay: false },
      ],
    },
    {
      gameId: "401910103",
      date: "2026-12-28",
      tipUtc: "2026-12-30T02:00:00Z",
      away: { tricode: "BOS", score: 115 },
      home: { tricode: "MIA", score: 102 },
      players: [
        { name: "Jayson Tatum", team: "BOS", PTS: 0, REB: 0, AST: 0, MIN: 0, didNotPlay: true },
      ],
    },
  ];
  const settled = settleParlayHistory(hist, results);
  const byDate = Object.fromEntries(settled.map((p) => [p.date, p]));
  assert.equal(byDate["2026-12-29"].status, "hit");
  assert.equal(byDate["2026-12-29"].legs[0].status, "hit");
  assert.equal(byDate["2026-12-29"].legs[0].actual, 31);
  assert.equal(byDate["2026-12-29"].legs[1].status, "hit");
  assert.equal(byDate["2026-12-29"].legs[1].actual, 10);

  // Jalen Brunson scored 22 < 25.5 so 3-leg parlay misses even with Tatum DNP void
  assert.equal(byDate["2026-12-28"].status, "miss");
  assert.equal(byDate["2026-12-28"].legs[0].status, "hit"); // PJ Washington Under 8.5 REB -> 6
  assert.equal(byDate["2026-12-28"].legs[1].status, "miss"); // Brunson Over 25.5 PTS -> 22
  assert.equal(byDate["2026-12-28"].legs[2].status, "void"); // Tatum DNP

  // Same reference returned when nothing changes
  assert.equal(settleParlayHistory(settled, results), settled);

  // All-void/push parlay settles as "void" and is excluded from winRate denominator
  const allVoidParlay = recordParlayPrediction([], {
    nbaDate: "2026-12-28",
    legs: [
      { player: "Jayson Tatum", team: "BOS", opponent: "MIA", market: "PTS", side: "Over", line: 24.5 },
      { player: "Stephen Curry", team: "GSW", opponent: "NYK", market: "PTS", side: "Over", line: 31 },
    ],
  }, games, "2026-12-28T18:00:00Z");
  const allVoidSettled = settleParlayHistory(allVoidParlay, results);
  assert.equal(allVoidSettled[0].status, "void");
  assert.equal(allVoidSettled[0].legs[0].status, "void");
  assert.equal(allVoidSettled[0].legs[1].status, "push");

  // 4. Stats and filtering
  const combined = [...settled, ...allVoidSettled];
  const stats = parlayHistoryStats(combined);
  assert.equal(stats.hits, 1);
  assert.equal(stats.misses, 1);
  assert.equal(stats.voided, 1);
  assert.equal(stats.pending, 0);
  assert.equal(stats.settled, 2);
  assert.equal(stats.winRate, 50);

  assert.equal(filterParlayHistory(combined, "All").length, 2);
  assert.equal(filterParlayHistory(combined, "Hits").length, 1);
  assert.equal(filterParlayHistory(combined, "Misses").length, 1);
  assert.deepEqual(filterParlayHistory(combined, "All").map((p) => p.date), ["2026-12-29", "2026-12-28"]);

  // 5. Storage & UI contracts
  const storageSrc = read("src/storage");
  const storageWebSrc = read("src/storage.web");
  assert.ok(storageSrc.includes("readParlayHistory"), "storage.js must export readParlayHistory");
  assert.ok(storageSrc.includes("saveParlayHistory"), "storage.js must export saveParlayHistory");
  assert.ok(storageWebSrc.includes("readParlayHistory"), "storage.web.js must export readParlayHistory");
  assert.ok(storageWebSrc.includes("saveParlayHistory"), "storage.web.js must export saveParlayHistory");

  const phSrc = read("src/ParlayHistory");
  assert.doesNotMatch(phSrc, /tone="neutral"/);
  const badgeTags = phSrc.match(/<Badge\b[^>]*>/g) || [];
  assert.ok(badgeTags.length >= 2, "Expected at least 2 Badge usages in ParlayHistory.js");
  for (const tag of badgeTags) {
    assert.ok(tag.includes("label="), `Badge missing label prop: ${tag}`);
  }

  const appSrc = read("App");
  assert.ok(appSrc.includes("ParlayHistoryCard"), "App.js must render ParlayHistoryCard");
  assert.ok(appSrc.includes("ParlayHistorySheet"), "App.js must render ParlayHistorySheet");
  assert.match(appSrc, /<Board[\s\S]*?onRecordParlay=/);

  const boardSrc = read("src/Board");
  assert.ok(boardSrc.includes("onRecordParlay"), "Board.js must invoke onRecordParlay");
});

test("Board preserves scroll position when returning from PlayerProfile", () => {
  const { canRestoreScrollOffset } = require("../src/presentation");

  // Always ready when target is top of screen
  assert.equal(canRestoreScrollOffset(0, 0, 700), true);
  assert.equal(canRestoreScrollOffset(-10, 500, 700), true);

  // Not ready while shorter PlayerProfile content is still laid out
  assert.equal(canRestoreScrollOffset(900, 650, 700), false);
  assert.equal(canRestoreScrollOffset(900, 0, 700), false);

  // Ready once full Board content height is measured
  assert.equal(canRestoreScrollOffset(900, 2200, 700), true);
  assert.equal(canRestoreScrollOffset(1500, 2200, 700), true);
  assert.equal(canRestoreScrollOffset(1504, 2200, 700), true);

  // Handles unknown viewport height (viewportHeight = 0)
  assert.equal(canRestoreScrollOffset(900, 900, 0), false);
  assert.equal(canRestoreScrollOffset(900, 1200, 0), true);

  // App.js wiring
  const appSrc = read("App");
  assert.ok(appSrc.includes("canRestoreScrollOffset"), "App.js must use canRestoreScrollOffset");
  assert.ok(appSrc.includes("pendingScrollY"), "App.js must track pendingScrollY");
  assert.ok(appSrc.includes("onContentSizeChange"), "App.js must handle onContentSizeChange on ScrollView");
  assert.ok(appSrc.includes("onLayout"), "App.js must handle onLayout on ScrollView");
  assert.ok(appSrc.includes("onScrollBeginDrag"), "App.js must handle onScrollBeginDrag on ScrollView");

  // Board.js keeps main Board view mounted while PlayerProfile is open
  const boardSrc = read("src/Board");
  assert.doesNotMatch(boardSrc, /if \(selectedPlayer\)\s*\{\s*return\s*\(\s*<PlayerProfile/);
  assert.ok(
    boardSrc.includes('display: selectedPlayer ? "none" : "flex"'),
    'Board.js must hide (not unmount) the Board View when selectedPlayer is set',
  );
  assert.ok(boardSrc.includes("<PlayerProfile"), "Board.js must still render PlayerProfile");
});

test("Quarter winner projections, Quarter Winners parlay builder, cache upgrade, and Board/MatchupView UI contracts", () => {
  const {
    quarterProjections,
    uncachedBoardGames,
    boardCacheKey,
    buildQuarterParlay,
    buildParlayGamesPayload,
  } = require("../src/presentation");

  const makeQuarters = (defs) =>
    defs.map(([winner, side, homePct, margin, conf], i) => ({
      quarter: i + 1,
      label: `Q${i + 1}`,
      predictedWinner: { side, teamId: side === "home" ? 1 : 2, name: winner, tricode: winner },
      homeEdgePct: homePct,
      awayEdgePct: 100 - homePct,
      marginEstimate: margin,
      confidence: conf,
      basis: `L7 Q${i + 1} basis`,
    }));

  const m1 = {
    prediction: {
      predictedWinner: { side: "home", tricode: "BOS", name: "Boston Celtics" },
      homeEdgePct: 62,
      awayEdgePct: 38,
      quarters: makeQuarters([
        ["BOS", "home", 66, 2.8, "Strong Lean"],
        ["CLE", "away", 44, -1.1, "Moderate Lean"],
        ["BOS", "home", 58, 1.5, "Moderate Lean"],
        ["BOS", "home", 54, 0.8, "Moderate Lean"],
      ]),
    },
  };
  const m2 = {
    prediction: {
      predictedWinner: { side: "away", tricode: "DEN", name: "Denver Nuggets" },
      homeEdgePct: 36,
      awayEdgePct: 64,
      quarters: makeQuarters([
        ["LAL", "home", 52, 0.4, "Toss-Up"],
        ["DEN", "away", 42, -1.6, "Moderate Lean"],
        ["DEN", "away", 31, -3.4, "Strong Lean"],
        ["DEN", "away", 40, -1.8, "Strong Lean"],
      ]),
    },
  };
  const m3 = {
    prediction: {
      predictedWinner: { side: "home", tricode: "OKC", name: "Oklahoma City Thunder" },
      homeEdgePct: 59,
      awayEdgePct: 41,
      quarters: makeQuarters([
        ["OKC", "home", 61, 2.1, "Strong Lean"],
        ["MIA", "away", 46, -0.7, "Moderate Lean"],
        ["OKC", "home", 57, 1.2, "Moderate Lean"],
        ["OKC", "home", 63, 2.5, "Strong Lean"],
      ]),
    },
  };

  // quarterProjections validation & winnerEdgePct
  assert.deepEqual(quarterProjections(null), []);
  assert.deepEqual(quarterProjections({ prediction: { quarters: [{}] } }), []);
  const q1 = quarterProjections(m1);
  assert.equal(q1.length, 4);
  assert.equal(q1[0].winnerEdgePct, 66);
  assert.equal(q1[1].winnerEdgePct, 56);
  assert.equal(q1[1].predictedWinner.tricode, "CLE");

  // uncachedBoardGames upgrades legacy cached prediction lacking quarters, keeps non-prediction cache entries
  const g1 = { gameId: "1", tipUtc: "2027-01-02T00:00Z", away: { tricode: "CLE" }, home: { tricode: "BOS" } };
  const g2 = { gameId: "2", tipUtc: "2027-01-02T01:00Z", away: { tricode: "DEN" }, home: { tricode: "LAL" } };
  const g3 = { gameId: "3", tipUtc: "2027-01-02T02:00Z", away: { tricode: "MIA" }, home: { tricode: "OKC" } };
  const g1Dup = { gameId: "99", tipUtc: "2027-01-02T00:30Z", away: { tricode: "BOS" }, home: { tricode: "CLE" } };
  const cache = {
    [boardCacheKey(g1)]: { status: "ready", data: { ok: true } },
    [boardCacheKey(g2)]: { status: "ready", data: { prediction: { predictedWinner: { tricode: "DEN" } } } },
    [boardCacheKey(g3)]: { status: "ready", data: m3 },
  };
  assert.deepEqual(
    uncachedBoardGames([g1, g2, g3], cache).map((g) => g.gameId),
    ["2"],
  );

  // buildQuarterParlay returns empty legs when fewer than 2 ready games exist
  const few = buildQuarterParlay([g1, g2], { "1": { status: "ready", data: m1 } }, 3);
  assert.equal(few.legs.length, 0);
  assert.equal(few.readyGames, 1);

  // buildQuarterParlay selects 1 highest-conviction quarter leg per distinct game, sorted desc
  const parlay = buildQuarterParlay(
    [g1, g1Dup, g2, g3],
    {
      "1": { status: "ready", data: m1 },
      "99": { status: "ready", data: m1 },
      "2": { status: "ready", data: m2 },
      "3": { status: "ready", data: m3 },
    },
    3,
  );
  assert.equal(parlay.legs.length, 3);
  assert.deepEqual(
    parlay.legs.map((l) => [l.label, l.winner.tricode, l.edgePct]),
    [
      ["Q3", "DEN", 69],
      ["Q1", "BOS", 66],
      ["Q4", "OKC", 63],
    ],
  );
  assert.equal(parlay.legs[0].fullGameWinner, "DEN");
  assert.equal(parlay.legs[0].fullGamePct, 64);
  assert.equal(parlay.legs[0].marginEstimate, -3.4);
  assert.equal(parlay.legs[0].confidence, "Strong Lean");
  assert.equal(parlay.legs[0].basis, "L7 Q3 basis");

  // buildParlayGamesPayload includes quarterWinners when present and omits when absent
  const payload = buildParlayGamesPayload([g1, g2], {
    "1": { status: "ready", data: m1 },
    "2": { status: "ready", data: { prediction: { predictedWinner: { tricode: "DEN" } } } },
  });
  assert.deepEqual(payload[0].quarterWinners, { Q1: "BOS", Q2: "CLE", Q3: "BOS", Q4: "BOS" });
  assert.equal(payload[1].quarterWinners, undefined);

  // UI source contracts
  const boardSrc = read("src/Board");
  for (const token of [
    "quarterProjections",
    "buildQuarterParlay",
    '["Player Props", "Quarter Winners"]',
    "Quarter Winners",
    "Quarter-by-Quarter",
  ]) {
    assert.ok(boardSrc.includes(token), `Board.js missing ${token}`);
  }
  assert.doesNotMatch(boardSrc, /sample|Add prop|Sparkles/);
  assert.doesNotMatch(boardSrc, /minHeight: (?:3\d|4[0-3])\b/);

  const mvSrc = read("src/MatchupView");
  assert.ok(mvSrc.includes("quarterProjections"), "MatchupView.js must use quarterProjections");
  assert.ok(mvSrc.includes("Quarter Winners"), "MatchupView.js must render Quarter Winners");
  assert.match(mvSrc, /import\s*\{[^}]*\bspacing\b[^}]*\}/, "MatchupView.js must import spacing");
});



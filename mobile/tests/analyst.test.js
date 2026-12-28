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

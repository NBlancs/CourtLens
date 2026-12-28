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
  for (const file of ["Stats", "Game", "MatchupView"]) {
    assert.match(read("src/" + file), /<PlayerProfile[\s\S]*?onBack=/);
    assert.match(read("src/" + file), /<RosterRow/);
  }
});

test("pick disclosures and the PickLab sheet keep evidence and draft context", () => {
  const app = read("App");
  assert.match(app, /accessibilityState=\{\{ expanded/);
  assert.match(app, /p\.season/);
  assert.match(app, /p\.notes/);
  assert.match(app, /prefill, verified: false/);
  assert.match(app, /<EntrySheet/);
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

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const mobileDir = path.resolve(__dirname, "..");
const read = (rel) => fs.readFileSync(path.join(mobileDir, rel), "utf8");

test("theme tokens match designs.md palette, typography, and radii", () => {
  const { colors, fonts, radii, tabular } = require("../src/theme");

  assert.equal(colors.canvas, "#0A0C09");
  assert.equal(colors.surface, "#1B1F1A");
  assert.equal(colors.accentMuted, "#2D3F0E");
  assert.equal(colors.accent, "#8CB31D");

  assert.equal(colors.surfaceElevated, "#242922");
  assert.equal(colors.surfaceSlip, "#141A0E");
  assert.equal(colors.borderSubtle, "#2A3027");
  assert.equal(colors.textPrimary, "#F4F7F0");
  assert.equal(colors.textSecondary, "#9BA695");
  assert.equal(colors.textMuted, "#687362");
  assert.equal(colors.textOnAccent, "#0A0C09");

  assert.equal(colors.hitBg, "#2D3F0E");
  assert.equal(colors.hitText, "#8CB31D");
  assert.equal(colors.warnBg, "#332A10");
  assert.equal(colors.warnText, "#E5B84B");
  assert.equal(colors.pushBg, "#242922");
  assert.equal(colors.pushText, "#9BA695");
  assert.equal(colors.missBg, "#361918");
  assert.equal(colors.missText, "#E85D56");

  assert.equal(fonts.displaySemiBold, "BarlowCondensed_600SemiBold");
  assert.equal(fonts.displayBold, "BarlowCondensed_700Bold");
  assert.equal(fonts.displayExtraBold, "BarlowCondensed_800ExtraBold");
  assert.equal(fonts.bodyRegular, "Barlow_400Regular");
  assert.equal(fonts.bodyMedium, "Barlow_500Medium");
  assert.equal(fonts.bodySemiBold, "Barlow_600SemiBold");
  assert.equal(fonts.bodyBold, "Barlow_700Bold");

  assert.deepEqual(tabular, { fontVariant: ["tabular-nums"] });

  assert.equal(radii.card, 20);
  assert.equal(radii.tile, 12);
  assert.equal(radii.stripCell, 8);
  assert.equal(radii.input, 12);
  assert.equal(radii.button, 12);
  assert.equal(radii.pill, 999);
});

test("UI source files contain zero legacy light-theme or off-palette tokens", () => {
  const forbidden = [
    "#F4F6FA",
    "#13233B",
    "#00795F",
    "#BEF466",
    "#DEF6EB",
    "#FFF0CF",
    "#FCE7E2",
    "#D8F5E7",
    "#EDF1F6",
    "#F3F6F9",
    "#DEE4EA",
    "#728093",
    "#CDD7E5",
    "#DFE6EF",
    "#96431F",
    "#AA3122",
    "#A52F23",
    'backgroundColor: "white"',
    'color="white"',
    'color: "white"',
    'barStyle="dark-content"',
  ];

  for (const rel of ["src/ui.js", "App.js", "src/Board.js", "src/PickLabSlate.js", "src/Game.js", "src/Stats.js", "src/Chat.js", "src/PlayerProfile.js", "src/MatchupView.js", "src/UpdateSheet.js", "src/Media.js", "src/Markdown.js"]) {
    const src = read(rel);
    for (const token of forbidden) {
      assert.ok(
        !src.includes(token),
        `${rel} still contains forbidden legacy token: ${token}`,
      );
    }
  }
});

test("App.js and app.config.js adhere to designs.md dark chrome, NBA fonts, and NavDock", () => {
  const appSrc = read("App.js");
  assert.ok(appSrc.includes('barStyle={mode === "Light" ? "dark-content" : "light-content"}'));
  assert.match(appSrc, /ThemeContext.Provider value=\{themes\[mode\]\}/);
  assert.match(appSrc, /stored\.mode === "Light"/);
  assert.match(appSrc, /save\(JSON.stringify\(.*apiUrl, mode/);
  assert.match(appSrc, /useFonts/);
  assert.match(appSrc, /BarlowCondensed_800ExtraBold/);
  assert.match(appSrc, /Barlow_500Medium/);
  assert.match(appSrc, /<NavDock\b/);
  assert.match(appSrc, /\["Board",\s*"Stats",\s*"Game",\s*"Chat",\s*"Settings"\]/);
  assert.match(appSrc, /<Board\b/);
  assert.match(appSrc, /<Stats\b/);
  assert.match(appSrc, /<Chat\b/);
  assert.match(appSrc, /Animated\.timing/);
  assert.match(appSrc, /translateX/);
  assert.match(appSrc, /useNativeDriver/);
  assert.doesNotMatch(appSrc, /Add prop/);

  const configSrc = read("app.config.js");
  assert.match(configSrc, /userInterfaceStyle:\s*"dark"/);
  const cfg = require("../app.config");
  assert.equal(cfg.backgroundColor, "#0A0C09");
  assert.equal(cfg.primaryColor, "#8CB31D");
  assert.equal(cfg.splash.image, "./assets/courtlens-mark.png");
  assert.equal(cfg.splash.backgroundColor, "#0A0C09");
  assert.equal(cfg.web.favicon, "./assets/courtlens-icon.png");
  assert.ok(cfg.plugins.includes("./plugins/withInAppUpdater"), "app.config.js must register ./plugins/withInAppUpdater");
  const splashPlugin = cfg.plugins.find((p) => Array.isArray(p) && p[0] === "expo-splash-screen")[1];
  assert.equal(splashPlugin.dark.image, "./assets/courtlens-mark.png");
  assert.equal(splashPlugin.dark.backgroundColor, "#0A0C09");
  assert.match(configSrc, /version:\s*"2\.1\.0"/);
  assert.equal(cfg.android.versionCode, 10);
  const pkg = JSON.parse(read("package.json"));
  assert.equal(pkg.version, "2.1.0");
  assert.equal(require("../package-lock.json").version, pkg.version);
  assert.equal(cfg.android.package, "com.courtlens.mobile");
  const { APP_VERSION } = require("../src/update");
  assert.equal(APP_VERSION, "2.1.0");
  assert.match(appSrc, /stored\.apiUrl \|\| defaultApiUrl/);
  assert.ok(!appSrc.includes("stored.apiUrl !== undefined"), "Empty stored apiUrl must fall back to EXPO_PUBLIC_API_URL");
});

test("Stats.js, MatchupView.js, Game.js, and Chat.js remove pairing code, show upcoming predictions, and fix Chat", () => {
  const statsSrc = read("src/Stats.js");
  assert.match(statsSrc, /teams/);
  assert.match(statsSrc, /roster/);
  assert.match(statsSrc, /player/);
  assert.match(statsSrc, /schedule/);
  assert.match(statsSrc, /matchup/);
  assert.match(statsSrc, /MatchupView/);
  assert.match(statsSrc, /onPrefillProp/);
  assert.match(statsSrc, /onAskPlayer/);
  assert.ok(!statsSrc.includes("2024-25"), "Stats.js must focus only on this season");

  const matchupSrc = read("src/MatchupView.js");
  assert.match(matchupSrc, /predictedWinner/);
  assert.match(matchupSrc, /criteria/);
  assert.match(matchupSrc, /methodology/);
  assert.match(matchupSrc, /PlayerProfile/);
  assert.match(matchupSrc, /<TeamLogo team=\{pred\.predictedWinner\}/);

  const chatSrc = read("src/Chat.js");
  assert.match(chatSrc, /chat/);
  assert.match(chatSrc, /search/);
  assert.match(chatSrc, /citations/);
  assert.match(chatSrc, /ScrollView/);
  assert.match(chatSrc, /scrollToEnd/);
  assert.match(chatSrc, /response\.text\(\)/);
  assert.match(chatSrc, /<Markdown\b/);
  assert.match(chatSrc, /ChevronDown/);
  assert.match(chatSrc, /openSources/);
  assert.match(chatSrc, /Sources \(/);
  assert.match(chatSrc, /<TeamLogo\b/);
  assert.match(chatSrc, /<Headshot\b/);

  const gameSrc = read("src/Game.js");
  assert.match(gameSrc, /player/);
  assert.match(gameSrc, /onAskPlayer/);
  assert.match(gameSrc, /Add prop/);
  assert.match(gameSrc, /onAddProp/);
  assert.match(gameSrc, /PlayerProfile/);
  assert.match(gameSrc, /<TeamLogo team=\{inputs\.home\}/);
  assert.match(gameSrc, /<TeamLogo team=\{inputs\.away\}/);
  assert.match(statsSrc, /PlayerProfile/);

  const profileSrc = read("src/PlayerProfile.js");
  assert.match(profileSrc, /All Avg Stats/);
  assert.match(profileSrc, /L7 Avg/);
  assert.match(profileSrc, /Recent Games/);
  assert.match(profileSrc, /<TeamLogo team=/);
  for (const field of ["OREB", "DREB", "FG3A", "FTA", "PF", "NBA_FANTASY_PTS", "DD2", "TD3"]) {
    assert.ok(profileSrc.includes(field), `PlayerProfile.js missing stat field: ${field}`);
  }

  for (const rel of ["src/Stats.js", "src/Chat.js", "src/Game.js", "App.js"]) {
    const src = read(rel);
    assert.ok(!src.includes("Pairing code"), `${rel} must not prompt for Pairing code`);
    assert.ok(!src.includes("Access token"), `${rel} must not prompt for Access token`);
  }

  for (const rel of ["src/ui.js", "App.js", "src/Board.js", "src/PickLabSlate.js", "src/Stats.js", "src/Chat.js", "src/Game.js", "src/PlayerProfile.js", "src/MatchupView.js", "src/UpdateSheet.js", "src/Media.js"]) {
    assert.match(read(rel), /lucide-react-native/, `${rel} should use lucide-react-native icons`);
  }
  const appSrc = read("App.js");
  assert.match(appSrc, /appUpdater/);
  assert.match(appSrc, /<UpdateSheet\b/);
  assert.match(appSrc, /courtlens-icon\.png/);
  assert.match(appSrc, /Backend Server/);
  assert.match(appSrc, /behavior="padding"/);
  assert.ok(!appSrc.includes('Platform.OS === "ios" ? "padding" : undefined'), "KeyboardAvoidingView must pad on Android as well as iOS");
  assert.match(appSrc, /Keyboard\.addListener/);
  assert.match(appSrc, /!keyboardVisible && \(\s*<NavDock/);
  assert.match(read("src/Board.js"), /<TeamLogo\b/);
  assert.match(read("src/PickLabSlate.js"), /<TeamLogo\b/);

  const agentsSrc = fs.readFileSync(path.resolve(mobileDir, "..", "AGENTS.md"), "utf8");
  assert.match(agentsSrc, /Mobile Keyboard & Input Visibility/);
  assert.match(agentsSrc, /behavior="padding"/);

  const sheetSrc = read("src/UpdateSheet.js");
  assert.match(sheetSrc, /courtlens-mark\.png/);
  assert.match(sheetSrc, /ReleaseNotes/);

  const withUpdater = require("../plugins/withInAppUpdater");
  assert.equal(typeof withUpdater, "function");
  for (const kt of [
    "plugins/android/CourtLensApkStore.kt",
    "plugins/android/CourtLensApkInstallReceiver.kt",
    "plugins/android/CourtLensUpdaterModule.kt",
    "plugins/android/CourtLensUpdaterPackage.kt",
  ]) {
    assert.ok(fs.existsSync(path.join(mobileDir, kt)), `Missing native updater file: ${kt}`);
  }
});

test("CourtLens uses its logo in the header and holds splash until fonts settle", () => {
  const source = read("App.js");
  assert.ok(source.includes('require("./assets/courtlens-mark.png")'));
  assert.ok(!source.includes("[8, 14, 19]"));
  assert.match(source, /preventAutoHideAsync/);
  assert.match(source, /fontsLoaded \|\| fontError/);
  assert.match(source, /SplashScreen\.hide/);
});

test("launcher and splash use brand assets with mask-safe padding", () => {
  const config = require("../app.config");
  const { colors } = require("../src/theme");
  const { PNG } = require("pngjs");
  const adaptive = config.android.adaptiveIcon;
  const splash = config.plugins.find(([name]) => name === "expo-splash-screen")[1];
  assert.equal(splash.backgroundColor, colors.canvas);
  assert.equal(adaptive.backgroundColor, colors.canvas);
  assert.equal(splash.image, "./assets/courtlens-mark.png");
  for (const file of [config.icon, adaptive.foregroundImage, splash.image]) {
    const bytes = fs.readFileSync(path.join(mobileDir, file));
    const { width, height, data } = PNG.sync.read(bytes);
    assert.equal(width, 1024);
    assert.equal(height, width);
    const opaque = file === config.icon;
    assert.deepEqual([...data.subarray(0, 4)], opaque ? [10, 12, 9, 255] : [0, 0, 0, 0]);
    let area = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (opaque && data[i + 3] !== 255) assert.fail("Launcher has alpha");
      if (data[i + 1] !== 179 || data[i + 3] !== 255) continue;
      area++;
      if (file === adaptive.foregroundImage) {
        const x = (i / 4) % width, y = Math.floor(i / 4 / width);
        if (Math.hypot(x - 511.5, y - 511.5) > width * 33 / 108)
          assert.fail("Foreground extends beyond adaptive icon safe zone");
      }
    }
    assert.ok(area > 120000);
  }
});

test("GitHub Actions workflow installs mobile dependencies before running npm test", () => {
  const wfPath = path.resolve(mobileDir, "..", ".github", "workflows", "tests.yml");
  const wf = fs.readFileSync(wfPath, "utf8");
  const installMatch = /run:\s*npm\s+(install|ci)\b/.exec(wf);
  const testMatch = /run:\s*npm\s+test\b/.exec(wf);
  assert.ok(installMatch, "Workflow must install mobile npm dependencies");
  assert.ok(testMatch, "Workflow must run mobile npm test");
  assert.ok(
    installMatch.index < testMatch.index,
    "npm install must run before npm test in .github/workflows/tests.yml",
  );
});

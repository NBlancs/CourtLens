const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  check,
  install,
  compareVersions,
  parseGitHubRelease,
  checkGitHubRelease,
  parseInline,
  parseReleaseNotes,
  releaseSubtitle,
  SNOOZE_MS,
  AUTO_CHECK_INTERVAL_MS,
  shouldAutoCheck,
  shouldPrompt,
  whatsNewToShow,
  markSeen,
  createUpdateService,
} = require("../src/update");
const { board, grade } = require("../src/model");
const p = {
  player: "A",
  team: "BOS",
  opponent: "NYK",
  position: "G",
  market: "PTS",
  side: "Over",
  line: 20.5,
  odds: 1.6,
  log: [21, 22, 24, 22, 27, 29, 30],
  volume: 20,
  rate: 1.25,
  d7: 26,
  season: 24,
  status: "Active",
  notes: "Starters confirmed",
  verified: true,
};
test("updates disabled, current, available, failure and reload", async () => {
  assert.equal(await check({}), "disabled");
  const api = {
    isEnabled: true,
    checkForUpdateAsync: async () => ({ isAvailable: false }),
  };
  assert.equal(await check(api), "current");
  api.checkForUpdateAsync = async () => ({ isAvailable: true });
  assert.equal(await check(api), "available");
  api.fetchUpdateAsync = async () => ({ isNew: false });
  await assert.rejects(install(api));
  api.fetchUpdateAsync = async () => ({ isNew: true });
  api.reloadAsync = async () => 42;
  assert.equal(await install(api), 42);
  api.checkForUpdateAsync = async () => {
    throw Error();
  };
  await assert.rejects(check(api));
});
test("ban before scoring, missing evidence and restrictions", () => {
  for (const patch of [
    { verified: false },
    { log: [30] },
    { status: "Out" },
    { status: "Returning" },
    { volume: null },
    { season: NaN },
    { notes: "" },
    { odds: 1 },
  ]) {
    assert.equal(board([{ ...p, ...patch }]).ranked.length, 0);
  }
  assert.equal(board([p], [" a "]).ranked.length, 0);
});
test("exact L7, pushes, direction and inclusive milestones", () => {
  const log = [20, 21, 20, 22, 23, 24, 25];
  assert.equal(grade({ ...p, line: 20, log }).hits, 5);
  assert.equal(grade({ ...p, line: 20, side: "At least", log }).hits, 7);
  assert.equal(grade({ ...p, line: 22, side: "Under", log }).hits, 3);
  assert.equal(grade({ ...p, log }).hits, 5);
});
test("thresholds, cap and singles", () => {
  const { tier } = require("../src/model");
  assert.deepEqual([69, 70, 79, 80].map(tier), [
    "Pass",
    "Prelim",
    "Prelim",
    "Ranked",
  ]);
  assert.equal(board([p]).singles.length, 1);
  assert.equal(board([{ ...p, odds: 1.59 }]).singles.length, 0);
  const pool = Array.from({ length: 8 }, (_, i) => ({
    ...p,
    player: "A" + i,
    log: [22, 23, 24, 25, 1, 2, 3],
    status: "Boost",
  }));
  assert.equal(board(pool).prelims.length, 5);
});
test("parlay requires distinct games, price floor and no duplicate player", () => {
  const a = { ...p, odds: 1.35 },
    b = { ...a, player: "B", team: "CHI", opponent: "UTA", odds: 1.58 };
  assert.equal(board([a, b]).pair.length, 2);
  for (const patch of [
    { team: "NYK" },
    { player: "A" },
    { odds: 1.35 },
    { odds: 1.59 },
  ]) {
    assert.equal(board([a, { ...b, ...patch }]).pair.length, 0);
  }
});

test("log parser rejects blanks and trailing commas", () => {
  const { parseLog } = require("../src/model");
  assert.deepEqual(parseLog("0, 1, 2, 3, 4, 5, 6"), [0, 1, 2, 3, 4, 5, 6]);
  for (const s of ["1,2,3,4,5,6,", "1,2,,4,5,6,7", "1 2 3 4 5 6 -1"])
    assert.deepEqual(parseLog(s), []);
});
test("recent hits carry more weight, holds never supply alternate suggestions", () => {
  assert.ok(
    grade({ ...p, log: [1, 2, 3, 22, 23, 24, 25] }).score >
      grade({ ...p, log: [22, 23, 24, 25, 1, 2, 3] }).score,
  );
  const main = { ...p, line: 31.5 };
  const alt = { ...p, side: "At least", line: 21 };
  assert.equal(board([main, alt]).alternates.length, 1);
  assert.equal(board([main, { ...alt, verified: false }]).alternates.length, 0);
  assert.equal(board([main, alt]).singles.length, 1);
});
test("teammate warning includes a returning player and avoids double exposure", () => {
  const b = board([
    p,
    { ...p, line: 19.5 },
    { ...p, player: "B", status: "Returning" },
  ]);
  assert.equal(b.singles.length, 1);
  assert.ok(b.teammates.length);
});

test("GitHub release parser and version comparator work for in-app updates", async () => {
  assert.ok(compareVersions("1.2.0", "1.1.0") > 0);
  assert.equal(compareVersions("1.1.0", "1.1.0"), 0);
  assert.ok(compareVersions("1.0.9", "1.1.0") < 0);

  const parsed = parseGitHubRelease({
    tag_name: "v1.2.0",
    name: "CourtLens v1.2.0",
    body: "## What's Changed\n- Live schedule",
    html_url: "https://github.com/NBlancs/CourtLens/releases/tag/v1.2.0",
    assets: [
      {
        name: "CourtLens-v1.2.0.apk",
        browser_download_url: "https://github.com/NBlancs/CourtLens/releases/download/v1.2.0/CourtLens-v1.2.0.apk",
        size: 25165824,
      },
    ],
  });
  assert.equal(parsed.version, "1.2.0");
  assert.equal(parsed.apkName, "CourtLens-v1.2.0.apk");
  assert.equal(parsed.apkSize, 25165824);

  const avail = await checkGitHubRelease("1.1.0", async () => ({
    ok: true,
    json: async () => ({
      tag_name: "v1.2.0",
      name: "CourtLens v1.2.0",
      body: "Release notes here",
      html_url: "https://github.com/NBlancs/CourtLens/releases/tag/v1.2.0",
      assets: [],
    }),
  }));
  assert.equal(avail.status, "available");
  assert.equal(avail.notes, "Release notes here");

  const current = await checkGitHubRelease("1.2.0", async () => ({
    ok: true,
    json: async () => ({
      tag_name: "v1.2.0",
      name: "CourtLens v1.2.0",
      body: "Release notes here",
      html_url: "https://github.com/NBlancs/CourtLens/releases/tag/v1.2.0",
      assets: [],
    }),
  }));
  assert.equal(current.status, "up-to-date");
});

test("GitHub release digest extraction, Markdown notes parser, and update memory helpers", () => {
  const sha = "a".repeat(64);
  const parsed = parseGitHubRelease({
    tag_name: "v1.3.0",
    name: "CourtLens v1.3.0 — Native In-App Updates",
    body: "## Highlights\n- Faster updates",
    published_at: "2026-12-21T12:00:00Z",
    html_url: "https://github.com/NBlancs/CourtLens/releases/tag/v1.3.0",
    assets: [
      {
        name: "CourtLens-v1.3.0.apk",
        browser_download_url: "https://github.com/NBlancs/CourtLens/releases/download/v1.3.0/CourtLens-v1.3.0.apk",
        size: 83000000,
        digest: `sha256:${sha.toUpperCase()}`,
      },
    ],
  });
  assert.equal(parsed.apkSha256, sha);
  assert.equal(parsed.publishedAt, "2026-12-21T12:00:00Z");

  assert.equal(releaseSubtitle("CourtLens v1.3.0 — Native In-App Updates", "1.3.0"), "Native In-App Updates");
  assert.equal(releaseSubtitle("v1.3.0: Bug fixes", "1.3.0"), "Bug fixes");

  const blocks = parseReleaseNotes(
    "# Title\n## Fixes\n- **Bold** `code` *ital* [Site](https://github.com) <b>raw</b>\n  - Nested item\n1. First step\n> A quote\n---\nPlain paragraph",
  );
  assert.equal(blocks[0].kind, "heading");
  assert.equal(blocks[0].level, 1);
  assert.equal(blocks[2].kind, "bullet");
  assert.equal(blocks[2].depth, 0);
  assert.equal(blocks[3].kind, "bullet");
  assert.equal(blocks[3].depth, 1);
  assert.equal(blocks[4].kind, "numbered");
  assert.equal(blocks[5].kind, "quote");
  assert.equal(blocks[6].kind, "rule");
  assert.equal(blocks[7].kind, "paragraph");
  const spans = parseInline("**Bold** `code` *ital* [Site](https://github.com)");
  assert.ok(spans.some((s) => s.kind === "bold" && s.text === "Bold"));
  assert.ok(spans.some((s) => s.kind === "code" && s.text === "code"));
  assert.ok(spans.some((s) => s.kind === "link" && s.url === "https://github.com"));

  const t0 = 1_700_000_000_000;
  assert.equal(shouldAutoCheck({}, t0), true);
  assert.equal(shouldAutoCheck({ lastAutoCheckAt: t0 - 1000 }, t0), false);
  assert.equal(shouldAutoCheck({ lastAutoCheckAt: t0 - AUTO_CHECK_INTERVAL_MS - 1 }, t0), true);

  assert.equal(shouldPrompt({ phase: "available", version: "1.3.0" }, {}, t0), true);
  assert.equal(shouldPrompt({ phase: "available", version: "1.3.0" }, { snoozedVersion: "1.3.0", snoozedUntil: t0 + SNOOZE_MS }, t0), false);
  assert.equal(shouldPrompt({ phase: "available", version: "1.3.0" }, { snoozedVersion: "1.2.9", snoozedUntil: t0 + SNOOZE_MS }, t0), true);

  const mem = { seenVersion: "1.2.1", whatsNew: { version: "1.3.0", title: "CourtLens v1.3.0", notes: "New!" } };
  assert.deepEqual(whatsNewToShow(mem, "1.3.0"), mem.whatsNew);
  assert.equal(whatsNewToShow(mem, "1.2.1"), null);
  const seen = markSeen(mem, "1.3.0");
  assert.equal(seen.seenVersion, "1.3.0");
  assert.equal(whatsNewToShow(seen, "1.3.0"), null);
});

test("createUpdateService manages native download, progress, permission, install, and web fallback", async () => {
  const sha = "b".repeat(64);
  const listeners = { progress: [], status: [] };
  let canInstall = false;
  let installError = null;
  let readyApkVersion = null;
  const native = {
    getInfo: async () => ({
      nativeVersionCode: 5,
      nativeVersionName: "1.3.0",
      readyApkVersion,
      readyApkSha256: readyApkVersion ? sha : null,
      signerSha256: [],
    }),
    downloadApk: async () => {
      for (const fn of listeners.progress) fn({ received: 50, total: 100 });
      for (const fn of listeners.progress) fn({ received: 100, total: 100 });
      return true;
    },
    cancelDownload: () => {},
    canInstallApks: async () => canInstall,
    openInstallPermissionSettings: async () => true,
    installApk: async () => {
      if (installError) throw installError;
      return true;
    },
    onProgress: (fn) => {
      listeners.progress.push(fn);
      return { remove: () => {} };
    },
    onInstallStatus: (fn) => {
      listeners.status.push(fn);
      return { remove: () => {} };
    },
  };

  const fetchMock = async () => ({
    ok: true,
    status: 200,
    json: async () => ({
      tag_name: "v1.4.0",
      name: "CourtLens v1.4.0 — Faster Stats",
      body: "## Changes\n- Added stuff",
      html_url: "https://github.com/NBlancs/CourtLens/releases/tag/v1.4.0",
      assets: [
        {
          name: "CourtLens-v1.4.0.apk",
          browser_download_url: "https://github.com/NBlancs/CourtLens/releases/download/v1.4.0/CourtLens-v1.4.0.apk",
          size: 40000000,
          digest: `sha256:${sha}`,
        },
      ],
    }),
  });

  const svc = createUpdateService({ currentVersion: "1.3.0", native, fetchImpl: fetchMock });
  let s = await svc.check();
  assert.equal(s.phase, "available");
  assert.equal(s.kind, "apk");
  assert.equal(s.version, "1.4.0");
  assert.equal(s.apkSha256, sha);

  const percents = [];
  svc.subscribe((st) => { if (st.phase === "downloading") percents.push(st.percent); });
  s = await svc.download();
  assert.equal(s.phase, "ready");
  assert.equal(s.percent, 100);
  assert.ok(percents.includes(50));

  assert.equal(await svc.install(), "needs-permission");
  canInstall = true;
  assert.equal(await svc.install(), "installing");

  for (const fn of listeners.status) fn({ status: "confirming", message: null });
  assert.equal(svc.getState().installing, true);
  for (const fn of listeners.status) fn({ status: "cancelled", message: null });
  assert.equal(svc.getState().installing, false);

  installError = Object.assign(new Error("Checksum mismatch"), { code: "E_VERIFY" });
  assert.equal(await svc.install(), "failed");
  assert.equal(svc.getState().phase, "available");

  installError = Object.assign(new Error("Different signer"), { code: "E_SIGNER" });
  s = await svc.download();
  assert.equal(s.phase, "ready");
  assert.equal(await svc.install(), "failed");
  assert.equal(svc.getState().phase, "needs-install");

  // Already-downloaded APK resumes as ready
  readyApkVersion = "1.4.0";
  const svcReady = createUpdateService({ currentVersion: "1.3.0", native, fetchImpl: fetchMock });
  assert.equal((await svcReady.check()).phase, "ready");

  // Web / Expo Go without native module falls back cleanly to needs-install
  const webSvc = createUpdateService({ currentVersion: "1.3.0", native: null, fetchImpl: fetchMock });
  const ws = await webSvc.check();
  assert.equal(ws.phase, "needs-install");
  assert.equal(ws.version, "1.4.0");
});

test("markdownParser parses headings, lists, tables, code blocks, quotes, rules, and inline formatting", () => {
  const { parseMarkdown, parseInline } = require("../src/markdownParser");
  const md = [
    "# Matchup Summary",
    "## Top Picks",
    "### Watchlist",
    "**BOS** vs *NYK* with `L7` & [NBA](https://www.nba.com) <b>raw</b>",
    "- Primary bullet",
    "  - Nested bullet",
    "1. Step one",
    "2. Step two",
    "| Player | PTS | REB |",
    "| :--- | ---: | ---: |",
    "| Jayson Tatum | 27.4 | 7.1 |",
    "| Jaylen Brown | 26.2 | 6.0 |",
    "```text",
    "line 1",
    "line 2",
    "```",
    "> Verify starting lineups before tip.",
    "---",
  ].join("\n");

  const blocks = parseMarkdown(md);
  assert.equal(blocks[0].kind, "heading");
  assert.equal(blocks[0].level, 1);
  assert.equal(blocks[1].level, 2);
  assert.equal(blocks[2].level, 3);
  assert.equal(blocks[3].kind, "paragraph");
  assert.equal(blocks[4].kind, "bullet");
  assert.equal(blocks[5].kind, "bullet");
  assert.equal(blocks[5].depth, 1);
  assert.equal(blocks[6].kind, "numbered");
  const table = blocks.find((b) => b.kind === "table");
  assert.ok(table, "Must parse Markdown tables");
  assert.deepEqual(table.headers, ["Player", "PTS", "REB"]);
  assert.equal(table.rows.length, 2);
  const code = blocks.find((b) => b.kind === "code");
  assert.ok(code && code.text.includes("line 2"), "Must parse fenced code blocks");
  assert.ok(blocks.some((b) => b.kind === "quote"));
  assert.ok(blocks.some((b) => b.kind === "rule"));

  const spans = parseInline("**BOS** *NYK* `L7` [NBA](https://www.nba.com)");
  assert.ok(spans.some((s) => s.kind === "bold" && s.text === "BOS"));
  assert.ok(spans.some((s) => s.kind === "italic" && s.text === "NYK"));
  assert.ok(spans.some((s) => s.kind === "code" && s.text === "L7"));
  assert.ok(spans.some((s) => s.kind === "link" && s.url === "https://www.nba.com"));
});

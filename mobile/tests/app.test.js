const { test } = require("node:test");
const assert = require("node:assert/strict");
const { check, install } = require("../src/update");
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

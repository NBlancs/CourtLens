const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { PNG } = require("pngjs");
const dir = path.join(__dirname, "../assets/nba");
const data = require("../assets/nba/roster.json");
const { playerKey, teamKey } = require("../src/mediaLookup");

test("all teams and both providers use one asset per identity", () => {
  assert.equal(data.teams.length, 30);
  assert.equal(new Set(data.players.map(p => p.id)).size, data.players.length);
  for (const t of data.teams) {
    assert.equal(teamKey({ TEAM_ID: t.id }), t.code);
    assert.equal(teamKey({ tricode: t.code }), t.code);
    assert.ok(data.players.some(p => p.team === t.code));
  }
  for (const p of data.players) {
    assert.equal(playerKey({PLAYER_ID:p.id, PLAYER_NAME:p.name}),p.id);
    if (p.nba) assert.equal(playerKey({PLAYER_ID:p.nba, PLAYER_NAME:p.name}),p.id);
    assert.equal(playerKey(p.name),p.id);
  }
  assert.equal(playerKey("Unknown Player"),undefined);
  assert.equal(teamKey("ABC"),undefined);
});

test("only current, distinct images are bundled with static Expo references", () => {
  const index = fs.readFileSync(path.join(dir, "index.js"),"utf8");
  const seen = new Set();
  const images = data.players.filter(p => p.source);
  assert.ok(images.length > 400);
  for (const p of images) assert.ok(p.modified >= data.season.slice(0,4)+"-07-01");
  for (const [folder, keys] of [["teams",data.teams.map(t=>t.code)],["players",images.map(p=>p.id)]]) {
    assert.deepEqual(fs.readdirSync(path.join(dir,folder)).sort(), keys.map(k=>k+".png").sort());
    for (const k of keys) {
      const file = folder+"/"+k+".png";
      assert.ok(index.includes('require("./'+file+'")'),file);
      const {data:pixels,width,height} = PNG.sync.read(fs.readFileSync(path.join(dir,file)));
      assert.ok(width >= 120 && height >= 100);
      const hash = crypto.createHash("sha256").update(pixels).digest("hex");
      assert.ok(!seen.has(hash),file);
      seen.add(hash);
    }
  }
});
test("the roster, matchup, profile, forecast and pick screens use local images", () => {
  for (const screen of ["Board", "Stats", "Game", "MatchupView", "PlayerProfile"]) {
    const src = fs.readFileSync(path.join(__dirname, "../src", screen + ".js"), "utf8");
    assert.match(src, /<Headshot player=/);
    assert.match(src, /<TeamLogo team=/);
  }
  assert.match(fs.readFileSync(path.join(__dirname, "../src/PickLabSlate.js"),"utf8"), /<Headshot player=\{p.player\}/);
  for (const p of data.players) {
    assert.equal(playerKey({PLAYER_ID: p.id}), p.id);
    if (p.nba) assert.equal(playerKey({PLAYER_ID: p.nba}), p.id);
  }
});

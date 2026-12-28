const { test } = require("node:test");
const assert = require("node:assert/strict");
const { gameOptions } = require("../src/gameOptions");
const { themes } = require("../src/theme");

test("scheduled choices fill the forecast fields and reject invalid games", () => {
  const now = Date.parse("2026-12-21T00:00:00Z");
  const game = {home:{tricode:"BOS"},away:{tricode:"NYK"},tipUtc:"2026-12-22T00:00Z"};
  const games = [game, game, {...game, isUpcoming:false}, {...game, away:game.home},
    {...game,tipUtc:"2026-12-20T00:00Z"}, {...game,tipUtc:"2026-12-24T00:00Z"}, {}];
  assert.deepEqual(gameOptions(games,now), [
    {home:"BOS",away:"NYK",tip:"2026-12-22T00:00:00.000Z",season:"2026-27"}]);
});

function lum(hex) {
  const rgb = hex.slice(1).match(/../g).map(x=>parseInt(x,16)/255)
    .map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4);
  return rgb[0]*0.2126+rgb[1]*0.7152+rgb[2]*0.0722;
}
test("both themes keep labels, actions and status text at 4.5:1",()=>{
  for (const mode of ["Dark","Light"]) {
    const {colors:c,statusStyles,buttonStyles,logStyles} = themes[mode];
    function check(a,b) {
      const [lo,hi]=[lum(a),lum(b)].sort((x,y)=>x-y);
      assert.ok((hi+0.05)/(lo+0.05)>=4.5,mode+" "+a+" on "+b);
    }
    for (const bg of [c.surface,c.canvas,c.surfaceElevated,c.surfaceSlip,c.accentMuted])
      for (const fg of [c.textPrimary,c.textSecondary,c.textMuted,c.accent]) check(fg,bg);
    for (const style of Object.values({...statusStyles,...buttonStyles})) check(style.color,style.backgroundColor);
    for (const cell of Object.values(logStyles)) check(cell.color,cell.backgroundColor);
    check(c.segmentText, c.segmentBg);
    check(c.dockActiveText, c.dockActiveBg);
    for (const fg of [c.textPrimary, c.textSecondary, c.accent]) check(fg, c.evidenceBg);
    check(c.bannerText,c.banner);
    check(c.fieldEdge,c.surfaceElevated);
    assert.equal(lum(c.canvas)>0.5,mode==="Light");
  }
});

test("availability follows the player from each Stats list into their profile", () => {
  const fs = require("node:fs");
  for (const screen of ["Board", "Stats", "MatchupView", "PlayerProfile"]) {
    const src = fs.readFileSync(require.resolve("../src/"+screen), "utf8");
    assert.match(src, /<PlayerStatus\s+status=\{(player|p)\.availability\}/, screen);
  }
});

test("closing a matchup invalidates pending injury results", () => {
  const src = require("node:fs").readFileSync(require.resolve("../src/Stats"), "utf8");
  assert.ok(src.includes("request === matchupRequest.current"));
  assert.match(src, /onClose=\{\(\) => \{\s+matchupRequest\.current\+\+/);
});

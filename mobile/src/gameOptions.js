function gameOptions(games, now = Date.now()) {
  const options = new Map();
  for (const game of games || []) {
    const home = game?.home?.tricode, away = game?.away?.tricode;
    const time = Date.parse(game?.tipUtc);
    if (!/^[A-Z]{3}$/.test(home) || !/^[A-Z]{3}$/.test(away) || home === away ||
        game.isUpcoming === false || /final|postponed|cancelled/i.test(game.status) ||
        !(time > now && time <= now + 48 * 3600000)) continue;
    const date = new Date(time);
    const month = date.getUTCMonth();
    if (month > 3 && month < 9) continue;
    const year = date.getUTCFullYear() - (month < 9 ? 1 : 0);
    const season = year + "-" + String(year + 1).slice(-2);
    const tip = date.toISOString();
    options.set(tip + home + away, {home, away, tip, season});
  }
  return [...options.values()].sort((a, b) => a.tip.localeCompare(b.tip));
}
module.exports = { gameOptions };

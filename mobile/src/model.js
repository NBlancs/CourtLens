const key = (s) =>
  String(s ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
const tier = (n) => (n >= 80 ? "Ranked" : n >= 70 ? "Prelim" : "Pass");
function parseLog(s) {
  const parts = s.trim().split(/\s*,\s*|\s+/);
  return parts.length === 7 && parts.every((x) => /^\d+$/.test(x))
    ? parts.map(Number)
    : [];
}
function grade(p) {
  const { line, log, side, status, volume, rate, d7, season, odds } = p;
  if (
    ![p.player, p.position, p.team, p.opponent, p.notes].every(key) ||
    key(p.team) === key(p.opponent) ||
    !["PTS", "REB", "AST"].includes(p.market) ||
    !["Under", "Over", "At least"].includes(side) ||
    ![line, volume, rate, d7, season, odds].every(
      (x) => Number.isFinite(x) && x > 0,
    ) ||
    odds <= 1 ||
    !Array.isArray(log) ||
    log.length !== 7 ||
    !log.every((x) => Number.isInteger(x) && x >= 0) ||
    (side === "At least" && !Number.isInteger(line))
  )
    return null;
  const target = side === "At least" ? line - 0.5 : line;
  const direction = side === "Under" ? -1 : 1;
  const results = log.map((x) => Math.sign(direction * (x - target)));
  const hits = results.filter((x) => x > 0).length;
  const form = Math.round(
    (45 * results.reduce((n, x, i) => n + (x > 0 ? i + 4 : 0), 0)) / 49,
  );
  const lineup = status === "Boost" ? 20 : status === "Active" ? 14 : 0;
  const edge = (x) =>
    Math.min(1, Math.max(0, 0.5 + ((direction * (x - target)) / target) * 2.5));
  const opportunity = Math.round(20 * edge(volume * rate));
  const matchup = Math.round(10 * edge(d7) + 5 * edge(season));
  const score = form + lineup + opportunity + matchup;
  const eligible = p.verified === true && ["Active", "Boost"].includes(status);
  return {
    ...p,
    hits,
    results,
    form,
    lineup,
    opportunity,
    matchup,
    score,
    tier: eligible ? tier(score) : "Hold",
  };
}
function board(rows, bans = []) {
  const banned = new Set(bans.map(key));
  const all = rows
    .filter((p) => !banned.has(key(p.player)))
    .map(grade)
    .filter(Boolean)
    .sort((a, b) => b.score - a.score);
  const ranked = all.filter((x) => x.tier === "Ranked");
  const prelims = all.filter((x) => x.tier === "Prelim").slice(0, 5);
  const used = new Set();
  const singles = ranked.filter((p) => {
    if (p.odds < 1.6 || used.has(key(p.player))) return false;
    used.add(key(p.player));
    return true;
  });
  const low = ranked.filter(
    (p) => p.odds >= 1.35 && p.odds <= 1.58 && !used.has(key(p.player)),
  );
  let pair = [];
  for (const a of low) {
    const b = low.find(
      (x) =>
        key(x.player) !== key(a.player) &&
        ![x.team, x.opponent].some((t) =>
          [key(a.team), key(a.opponent)].includes(key(t)),
        ) &&
        a.odds * x.odds >= 2,
    );
    if (b) {
      pair = [a, b];
      break;
    }
  }
  const teammates = all.filter((a, i) =>
    all.some(
      (b, j) =>
        i !== j &&
        key(a.team) === key(b.team) &&
        key(a.player) !== key(b.player),
    ),
  );
  const alternates = ranked.filter((a) =>
    all.some(
      (m) =>
        key(a.player) === key(m.player) &&
        key(a.team) === key(m.team) &&
        key(a.opponent) === key(m.opponent) &&
        a.market === m.market &&
        m.tier !== "Hold" &&
        a.score > m.score &&
        ((m.side === "Over" && a.side !== "Under" && a.line < m.line) ||
          (m.side === "Under" && a.side === "Under" && a.line > m.line)),
    ),
  );
  return { ranked, prelims, singles, pair, all, teammates, alternates };
}
module.exports = { board, grade, tier, key, parseLog };

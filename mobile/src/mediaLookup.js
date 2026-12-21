const { teams, players } = require("../assets/nba/roster.json");

const normalize = (name) => String(name ?? "")
  .normalize("NFKD").toLowerCase().replace(/[^a-z0-9]/g, "");

const clubs = new Map();
for (const t of teams) {
  for (const key of [t.id, t.name, t.code]) clubs.set(normalize(key), t.code);
}

function teamKey(team) {
  return clubs.get(normalize(team?.TEAM_ABBREVIATION ?? team?.tricode ?? team?.TEAM_ID ??
    team?.teamId ?? team?.TEAM_NAME ?? team));
}

// IDs can overlap across providers. Use a unique name first and refuse ambiguous IDs.
const names = new Map(), ids = new Map();
function register(map, key, id) {
  if (!key) return;
  map.set(key, map.has(key) && map.get(key) !== id ? undefined : id);
}
for (const p of players) {
  register(names, normalize(p.name), p.id);
  register(ids, p.id, p.id);
  register(ids, p.nba, p.id);
}

function playerKey(player) {
  const name = normalize(player?.PLAYER_NAME ?? player?.player ?? player);
  return names.get(name) ?? ids.get(Number(player?.PLAYER_ID));
}
module.exports = { teamKey, playerKey };

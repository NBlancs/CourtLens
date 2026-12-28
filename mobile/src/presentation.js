const { key, parseLog } = require("./model");

function draftErrors(draft, bans) {
  if (bans.some((name) => key(name) === key(draft.player)))
    return { player: "Player is on your ban list." };
  const errors = {};
  for (const field of ["player", "position", "team", "opponent"]) {
    if (!key(draft[field])) errors[field] = "Enter " + field;
  }
  if (key(draft.team) && key(draft.team) === key(draft.opponent))
    errors.opponent = "Choose a different opponent";
  for (const field of ["line", "odds", "volume", "rate", "d7", "season"]) {
    const n = Number(draft[field]);
    if (!Number.isFinite(n) || n <= 0)
      errors[field] = "Enter a positive number";
  }
  if (!(Number(draft.odds) > 1)) errors.odds = "Enter decimal odds above 1";
  if (draft.side === "At least" && !Number.isInteger(Number(draft.line)))
    errors.line = "Use a whole number for a milestone";
  if (parseLog(draft.games).length !== 7)
    errors.games = "Enter seven whole values, oldest first";
  if (!key(draft.notes)) errors.notes = "Add lineup evidence, source and time";
  return errors;
}

function recentRows(detail) {
  return detail?.recent_games?.length
    ? detail.recent_games
    : [...(detail?.games || [])].reverse();
}
function gameLabel(game) {
  return [
    game.GAME_DATE?.split(",")[0] || "—",
    game.MATCHUP?.trim().split(/\s+/).pop() || "—",
  ];
}
function emptyHint(scope, count, query, loading, error) {
  if (count || loading || error) return "";
  const noun = scope === "roster" ? "players" : scope;
  return query
    ? "No matching " + noun
    : scope === "games"
      ? "No upcoming games. Browse teams instead."
      : "No " + noun + " available";
}
function boardGames(games, limit = 8) {
  const seen = new Set();
  const out = [];
  for (const g of games || []) {
    if (!g || g.isUpcoming === false || /final/i.test(String(g.status || "")))
      continue;
    const id =
      g.gameId || `${g.away?.tricode || ""}@${g.home?.tricode || ""}`;
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(g);
  }
  return out
    .sort(
      (a, b) =>
        (Date.parse(a.tipUtc || "") || Infinity) -
        (Date.parse(b.tipUtc || "") || Infinity),
    )
    .slice(0, limit);
}
function projectedLeaders(players, limit = 5) {
  return (players || [])
    .filter((p) => p && p.availability !== "Out")
    .sort(
      (a, b) =>
        (Number(b.MIN) || 0) - (Number(a.MIN) || 0) ||
        (Number(b.PTS) || 0) - (Number(a.PTS) || 0),
    )
    .slice(0, limit);
}
function tabDirection(
  fromTab,
  toTab,
  order = ["Board", "Stats", "Game", "Chat", "Settings"],
) {
  const from = order.indexOf(fromTab);
  const to = order.indexOf(toTab);
  if (from < 0 || to < 0 || from === to) return 0;
  return to > from ? 1 : -1;
}
function gameDraftPrefill(inputs = {}) {
  const home = String(inputs.home || "")
    .trim()
    .toUpperCase();
  const away = String(inputs.away || "")
    .trim()
    .toUpperCase();
  return {
    team: home || away,
    opponent: home && away && home !== away ? away : "",
    verified: false,
  };
}
module.exports = {
  draftErrors,
  recentRows,
  gameLabel,
  emptyHint,
  boardGames,
  projectedLeaders,
  tabDirection,
  gameDraftPrefill,
};

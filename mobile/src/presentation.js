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
module.exports = { draftErrors, recentRows, gameLabel, emptyHint };

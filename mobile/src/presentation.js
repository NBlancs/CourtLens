const { key, parseLog } = require("./model");
const { teamKey } = require("./mediaLookup");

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
function boardCacheKey(game) {
  const id =
    game?.gameId ||
    `${game?.away?.tricode || "AWAY"}@${game?.home?.tricode || "HOME"}`;
  const tip = game?.tipUtc ? String(game.tipUtc) : "";
  return `${id}:${tip}`;
}
function pruneBoardCache(cache, now = Date.now()) {
  const out = {};
  if (!cache || typeof cache !== "object") return out;
  for (const [k, entry] of Object.entries(cache)) {
    if (!entry || typeof entry !== "object") continue;
    const tipMs = Date.parse(entry.tipUtc || "");
    if (Number.isFinite(tipMs) && tipMs < now - 2 * 3600000) continue;
    out[k] = entry;
  }
  return out;
}
function uncachedBoardGames(games, cache) {
  return (games || []).filter((g) => {
    const entry = cache?.[boardCacheKey(g)];
    return !(entry && entry.status === "ready" && entry.data);
  });
}
function availabilityAlerts(matchup) {
  const report = matchup?.availability;
  if (Array.isArray(report?.alerts)) return report.alerts;
  const out = [];
  for (const side of ["away", "home"]) {
    const code =
      matchup?.[side]?.team?.TEAM_ABBREVIATION || side.toUpperCase();
    for (const p of matchup?.[side]?.players || []) {
      const status = p?.availability;
      const cat = p?.availabilityCategory;
      const limit = p?.minuteLimit;
      if (
        ["Out", "Doubtful", "Questionable", "Probable"].includes(status) ||
        ["rest", "suspension", "late_scratch"].includes(cat) ||
        limit
      ) {
        out.push({
          team: code,
          player: p.PLAYER_NAME,
          status: status || "Unknown",
          category: cat,
          reason: p.availabilityReason,
          minuteLimit: limit,
        });
      }
    }
  }
  return out;
}
function confirmedStarters(matchup, teamCode) {
  const fromReport = matchup?.availability?.starters?.[teamCode];
  if (Array.isArray(fromReport) && fromReport.length) return fromReport;
  const side =
    matchup?.home?.team?.TEAM_ABBREVIATION === teamCode ? "home" : "away";
  return (matchup?.[side]?.players || [])
    .filter((p) => p?.lineupRole === "Starter" && p?.availability !== "Out")
    .map((p) => p.PLAYER_NAME);
}
function strengthAdjustment(matchup, homeCode, awayCode) {
  const report = matchup?.availability;
  const pred = matchup?.prediction;
  if (!report) return null;
  return {
    baselineHomePct: report.baselineHomePct ?? pred?.homeEdgePct,
    baselineAwayPct:
      report.baselineAwayPct ??
      (report.baselineHomePct != null
        ? 100 - report.baselineHomePct
        : pred?.awayEdgePct),
    adjustedHomePct: report.adjustedHomePct ?? pred?.homeEdgePct,
    adjustedAwayPct: report.adjustedAwayPct ?? pred?.awayEdgePct,
    baselineTop5Pts: report.baselineTop5Pts || {},
    adjustedTop5Pts: report.adjustedTop5Pts || {},
    excludedOut: report.excludedOut || {
      [homeCode]: [],
      [awayCode]: [],
    },
  };
}
function projectedLeaders(players, limit = 5) {
  return (players || [])
    .filter((p) => p && p.availability !== "Out")
    .sort(
      (a, b) =>
        (b.lineupRole === "Starter" ? 1 : 0) -
          (a.lineupRole === "Starter" ? 1 : 0) ||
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
function parlaySlateKey(games, bans = []) {
  const gameIds = (games || [])
    .map((g) => boardCacheKey(g))
    .sort()
    .join("|");
  const banIds = (bans || [])
    .map((b) => key(b))
    .filter(Boolean)
    .sort()
    .join("|");
  return `${gameIds}#${banIds}`;
}
function buildParlayGamesPayload(games, forecasts = {}) {
  const compactPlayer = (p) => ({
    name: p.PLAYER_NAME,
    pos: p.POSITION || "",
    min: p.MIN,
    pts: p.PTS,
    reb: p.REB,
    ast: p.AST,
    availability: p.availability || "Unknown",
    ...(p.lineupRole ? { lineupRole: p.lineupRole } : {}),
    ...(p.minuteLimit ? { minuteLimit: p.minuteLimit } : {}),
  });
  return (games || []).slice(0, 8).map((g) => {
    const k =
      g?.gameId ||
      `${g?.away?.tricode || "AWAY"}@${g?.home?.tricode || "HOME"}`;
    const data = forecasts?.[k]?.data;
    return {
      gameId: g.gameId || k,
      away: g.away?.tricode || "",
      home: g.home?.tricode || "",
      tip: g.tipUtc || "",
      status: g.status || "",
      ...(data?.prediction?.predictedWinner?.tricode
        ? { predictedWinner: data.prediction.predictedWinner.tricode }
        : {}),
      awayPlayers: (data?.away?.players || [])
        .filter((p) => p && p.availability !== "Out")
        .slice(0, 6)
        .map(compactPlayer),
      homePlayers: (data?.home?.players || [])
        .filter((p) => p && p.availability !== "Out")
        .slice(0, 6)
        .map(compactPlayer),
    };
  });
}
function formatChatTime(iso) {
  if (!iso) return "";
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return "";
  try {
    return new Date(ms).toLocaleString([], {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}
function _dateStr(value) {
  return String(value || "").slice(0, 10);
}

function _daysApart(a, b) {
  if (!a || !b) return 999;
  const da = Date.parse(_dateStr(a) + "T00:00:00Z");
  const db = Date.parse(_dateStr(b) + "T00:00:00Z");
  if (!Number.isFinite(da) || !Number.isFinite(db)) return 999;
  return Math.abs(da - db) / 86400000;
}

function recordPrediction(history, game, forecast, savedAt) {
  const list = Array.isArray(history) ? history : [];
  const winner = forecast?.prediction?.predictedWinner?.tricode;
  const awayCode = String(game?.away?.tricode || "").toUpperCase();
  const homeCode = String(game?.home?.tricode || "").toUpperCase();
  if (!winner || !awayCode || !homeCode) return list;

  const gameId = String(
    game?.gameId || `${awayCode}@${homeCode}:${_dateStr(game?.date || game?.tipUtc)}`,
  );
  const idx = list.findIndex((e) => String(e.gameId) === gameId);
  if (idx >= 0 && list[idx].status && list[idx].status !== "pending") {
    return list;
  }

  const entry = {
    gameId,
    date: _dateStr(game?.date || game?.tipUtc || savedAt),
    tipUtc: game?.tipUtc || "",
    awayTricode: awayCode,
    homeTricode: homeCode,
    predictedWinner: String(winner).toUpperCase(),
    predictedWinnerName: forecast?.prediction?.predictedWinner?.name || "",
    marginEstimate:
      typeof forecast?.prediction?.marginEstimate === "number"
        ? forecast.prediction.marginEstimate
        : null,
    confidence: forecast?.prediction?.confidence || "",
    savedAt: savedAt || new Date().toISOString(),
    status: "pending",
    actualWinner: null,
    awayScore: null,
    homeScore: null,
    settledAt: null,
  };

  if (idx >= 0) {
    const next = list.slice();
    next[idx] = { ...list[idx], ...entry };
    return next;
  }
  return [entry, ...list].slice(0, 200);
}

function settlePredictionHistory(history, results) {
  const list = Array.isArray(history) ? history : [];
  const completed = Array.isArray(results) ? results : [];
  if (!list.length || !completed.length) return list;

  const byId = new Map();
  for (const r of completed) {
    if (r?.gameId && r?.winnerTricode) {
      byId.set(String(r.gameId), r);
    }
  }

  const nowIso = new Date().toISOString();
  return list.map((entry) => {
    if (entry.status && entry.status !== "pending") return entry;
    let match = byId.get(String(entry.gameId));
    if (!match) {
      match = completed.find((r) => {
        const ra = String(r?.away?.tricode || "").toUpperCase();
        const rh = String(r?.home?.tricode || "").toUpperCase();
        return (
          r?.winnerTricode &&
          ra === String(entry.awayTricode || "").toUpperCase() &&
          rh === String(entry.homeTricode || "").toUpperCase() &&
          _daysApart(r?.date, entry.date) <= 1
        );
      });
    }
    if (!match) return entry;

    const actualWinner = String(match.winnerTricode || "").toUpperCase();
    const isHit = actualWinner === String(entry.predictedWinner || "").toUpperCase();
    return {
      ...entry,
      status: isHit ? "hit" : "miss",
      actualWinner,
      awayScore: Number.isFinite(match?.away?.score) ? match.away.score : null,
      homeScore: Number.isFinite(match?.home?.score) ? match.home.score : null,
      settledAt: nowIso,
    };
  });
}

function predictionHistoryStats(history) {
  const list = Array.isArray(history) ? history : [];
  let hits = 0;
  let misses = 0;
  let pending = 0;
  for (const e of list) {
    if (e?.status === "hit") hits += 1;
    else if (e?.status === "miss") misses += 1;
    else pending += 1;
  }
  const settled = hits + misses;
  return {
    total: list.length,
    settled,
    hits,
    misses,
    pending,
    winRate: settled > 0 ? Math.round((hits / settled) * 1000) / 10 : null,
  };
}

function filterPredictionHistory(history, filter = "All") {
  const settled = (Array.isArray(history) ? history : []).filter(
    (e) => e?.status === "hit" || e?.status === "miss",
  );
  const f = String(filter || "All").toLowerCase();
  const filtered = f.startsWith("hit")
    ? settled.filter((e) => e.status === "hit")
    : f.startsWith("miss")
      ? settled.filter((e) => e.status === "miss")
      : settled;
  return filtered.slice().sort((a, b) => {
    const ad = String(a.date || a.tipUtc || "");
    const bd = String(b.date || b.tipUtc || "");
    return bd.localeCompare(ad);
  });
}

function pendingResultDates(history) {
  const list = Array.isArray(history) ? history : [];
  const seen = new Set();
  for (const e of list) {
    if (!e?.status || e.status === "pending") {
      const ds = _dateStr(e?.date || e?.tipUtc);
      if (ds.length === 10) seen.add(ds);
    }
  }
  return Array.from(seen).sort().slice(-14);
}

const EAST_TEAMS = new Set([
  "ATL",
  "BOS",
  "BKN",
  "CHA",
  "CHI",
  "CLE",
  "DET",
  "IND",
  "MIA",
  "MIL",
  "NYK",
  "ORL",
  "PHI",
  "TOR",
  "WAS",
]);

const WEST_TEAMS = new Set([
  "DAL",
  "DEN",
  "GSW",
  "HOU",
  "LAC",
  "LAL",
  "MEM",
  "MIN",
  "NOP",
  "OKC",
  "PHX",
  "POR",
  "SAC",
  "SAS",
  "UTA",
]);

const TEAM_CODE_ALIASES = {
  GS: "GSW",
  NO: "NOP",
  NY: "NYK",
  SA: "SAS",
  UTAH: "UTA",
  WSH: "WAS",
};

function teamConference(team) {
  const explicit = String(team?.CONFERENCE ?? team?.conference ?? "")
    .trim()
    .toLowerCase();
  if (explicit.startsWith("east")) return "East";
  if (explicit.startsWith("west")) return "West";

  const rawCode =
    teamKey(team) ||
    String(
      team?.TEAM_ABBREVIATION ??
        team?.tricode ??
        (typeof team === "string" ? team : ""),
    )
      .trim()
      .toUpperCase();
  const code = TEAM_CODE_ALIASES[rawCode] || rawCode;
  if (EAST_TEAMS.has(code)) return "East";
  if (WEST_TEAMS.has(code)) return "West";
  return "";
}

function filterTeamsByConference(teams, conference = "All", query = "") {
  const list = Array.isArray(teams) ? teams : [];
  const rawConf = String(conference || "").trim().toLowerCase();
  const conf = rawConf.startsWith("east")
    ? "East"
    : rawConf.startsWith("west")
      ? "West"
      : "All";
  const q = String(query || "").trim().toLowerCase();
  return list.filter((t) => {
    if (conf !== "All" && teamConference(t) !== conf) return false;
    if (!q) return true;
    const name = String(t?.TEAM_NAME || "").toLowerCase();
    const abbr = String(t?.TEAM_ABBREVIATION || "").toLowerCase();
    return name.includes(q) || abbr.includes(q);
  });
}

function groupTeamsByConference(teams) {
  const list = Array.isArray(teams) ? teams : [];
  const east = [];
  const west = [];
  const other = [];
  for (const t of list) {
    const conf = teamConference(t);
    if (conf === "East") east.push(t);
    else if (conf === "West") west.push(t);
    else other.push(t);
  }
  return [
    { key: "East", title: "Eastern Conference", teams: east },
    { key: "West", title: "Western Conference", teams: west },
    { key: "Other", title: "Other Teams", teams: other },
  ].filter((group) => group.teams.length > 0);
}

module.exports = {
  draftErrors,
  recentRows,
  gameLabel,
  emptyHint,
  boardGames,
  boardCacheKey,
  pruneBoardCache,
  uncachedBoardGames,
  availabilityAlerts,
  confirmedStarters,
  strengthAdjustment,
  projectedLeaders,
  tabDirection,
  gameDraftPrefill,
  parlaySlateKey,
  buildParlayGamesPayload,
  formatChatTime,
  recordPrediction,
  settlePredictionHistory,
  predictionHistoryStats,
  filterPredictionHistory,
  pendingResultDates,
  teamConference,
  filterTeamsByConference,
  groupTeamsByConference,
};

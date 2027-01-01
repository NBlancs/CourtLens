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
    if (!(entry && entry.status === "ready" && entry.data)) return true;
    if (
      entry.data.prediction &&
      (!Array.isArray(entry.data.prediction.quarters) ||
        entry.data.prediction.quarters.length !== 4)
    ) {
      return true;
    }
    return false;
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
function quarterProjections(matchup) {
  const raw = matchup?.prediction?.quarters;
  if (!Array.isArray(raw) || raw.length !== 4) return [];
  return raw.map((q, idx) => {
    const homeEdgePct = Number(q?.homeEdgePct) || 50;
    const awayEdgePct = Number(q?.awayEdgePct) || 100 - homeEdgePct;
    const winner = q?.predictedWinner || {};
    const winnerEdgePct = winner.side === "home" ? homeEdgePct : awayEdgePct;
    return {
      quarter: Number(q?.quarter) || idx + 1,
      label: q?.label || `Q${idx + 1}`,
      predictedWinner: winner,
      homeEdgePct,
      awayEdgePct,
      winnerEdgePct,
      marginEstimate:
        typeof q?.marginEstimate === "number" ? q.marginEstimate : 0,
      confidence: q?.confidence || "Toss-Up",
      basis: q?.basis || "",
      homeSplit: q?.homeSplit || null,
      awaySplit: q?.awaySplit || null,
    };
  });
}

function buildQuarterParlay(games, forecasts = {}, limit = 3) {
  const list = Array.isArray(games) ? games : [];
  const totalGames = list.length;
  const seenMatchups = new Set();
  const candidates = [];
  let readyGames = 0;

  for (const g of list) {
    if (!g) continue;
    const away = String(g?.away?.tricode || "").trim().toUpperCase();
    const home = String(g?.home?.tricode || "").trim().toUpperCase();
    const mKey = [away, home].sort().join("@");
    if (!away || !home || seenMatchups.has(mKey)) continue;
    const k = g.gameId || `${away}@${home}`;
    const entry = forecasts?.[k];
    if (entry?.status !== "ready" || !entry?.data) continue;
    const quarters = quarterProjections(entry.data);
    if (quarters.length !== 4) continue;
    seenMatchups.add(mKey);
    readyGames += 1;

    const best = quarters
      .slice()
      .sort(
        (a, b) =>
          b.winnerEdgePct - a.winnerEdgePct ||
          Math.abs(b.marginEstimate) - Math.abs(a.marginEstimate) ||
          a.quarter - b.quarter,
      )[0];
    const pred = entry.data.prediction || {};
    const fullGameWinner = pred?.predictedWinner?.tricode || "";
    const fullGamePct =
      pred?.predictedWinner?.side === "home"
        ? pred?.homeEdgePct
        : pred?.awayEdgePct;

    candidates.push({
      gameId: k,
      away,
      home,
      tipUtc: g.tipUtc || "",
      fullGameWinner,
      fullGamePct,
      quarter: best.quarter,
      label: best.label,
      winner: best.predictedWinner,
      edgePct: best.winnerEdgePct,
      marginEstimate: best.marginEstimate,
      confidence: best.confidence,
      basis: best.basis,
    });
  }

  candidates.sort(
    (a, b) =>
      b.edgePct - a.edgePct ||
      Math.abs(b.marginEstimate) - Math.abs(a.marginEstimate) ||
      a.quarter - b.quarter,
  );

  if (readyGames < 2) {
    return {
      summary: readyGames
        ? "Waiting for at least 2 game projections to build a quarter parlay."
        : "Loading upcoming game projections for quarter winner leans…",
      legs: [],
      readyGames,
      totalGames,
    };
  }

  const maxLegs = Math.min(Math.max(limit || 3, 2), 3);
  return {
    summary:
      "Top quarter winner leans across distinct upcoming games from L7 quarter splits and active rotation depth.",
    legs: candidates.slice(0, maxLegs),
    readyGames,
    totalGames,
  };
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
    const quarters = quarterProjections(data);
    const quarterWinners =
      quarters.length === 4
        ? Object.fromEntries(
            quarters.map((q) => [q.label, q.predictedWinner?.tricode || ""]),
          )
        : null;
    return {
      gameId: g.gameId || k,
      away: g.away?.tricode || "",
      home: g.home?.tricode || "",
      tip: g.tipUtc || "",
      status: g.status || "",
      ...(data?.prediction?.predictedWinner?.tricode
        ? { predictedWinner: data.prediction.predictedWinner.tricode }
        : {}),
      ...(quarterWinners ? { quarterWinners } : {}),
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
const TEAM_CODE_ALIASES = {
  GS: "GSW",
  NO: "NOP",
  NY: "NYK",
  SA: "SAS",
  UTAH: "UTA",
  WSH: "WAS",
};

function _normTeamCode(code) {
  const raw = String(code || "").trim().toUpperCase();
  return TEAM_CODE_ALIASES[raw] || raw;
}

function _dateStr(value) {
  const s = String(value || "").trim().slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : "";
}

function _nbaSlateDate(tipUtc) {
  const ms = Date.parse(tipUtc || "");
  if (!Number.isFinite(ms)) return "";
  // Shift boundary to 06:00 UTC (1:00 AM EST / 2:00 AM EDT) without Intl tz dependency.
  return new Date(ms - 6 * 3600000).toISOString().slice(0, 10);
}

function _shiftDate(dateStr, deltaDays) {
  const ds = _dateStr(dateStr);
  if (!ds) return "";
  const ms = Date.parse(ds + "T12:00:00Z");
  if (!Number.isFinite(ms)) return "";
  return new Date(ms + deltaDays * 86400000).toISOString().slice(0, 10);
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
  const winner = _normTeamCode(forecast?.prediction?.predictedWinner?.tricode);
  const awayCode = _normTeamCode(game?.away?.tricode);
  const homeCode = _normTeamCode(game?.home?.tricode);
  if (!winner || !awayCode || !homeCode) return list;

  const slateDate =
    _nbaSlateDate(game?.tipUtc) || _dateStr(game?.date || savedAt);
  const gameId = String(
    game?.gameId || `${awayCode}@${homeCode}:${slateDate}`,
  );
  let idx = list.findIndex((e) => String(e.gameId) === gameId);
  if (idx < 0 && slateDate) {
    idx = list.findIndex(
      (e) =>
        _normTeamCode(e?.awayTricode) === awayCode &&
        _normTeamCode(e?.homeTricode) === homeCode &&
        _daysApart(_nbaSlateDate(e?.tipUtc) || e?.date, slateDate) === 0,
    );
  }
  if (idx >= 0) {
    const existing = list[idx];
    if (existing.status && existing.status !== "pending") {
      return list;
    }
    const tipMs = Date.parse(game?.tipUtc || existing.tipUtc || "");
    const nowMs = Date.parse(savedAt || new Date().toISOString());
    if (Number.isFinite(tipMs) && Number.isFinite(nowMs) && tipMs <= nowMs) {
      return list;
    }
  }

  const entry = {
    gameId,
    date: slateDate,
    tipUtc: game?.tipUtc || "",
    awayTricode: awayCode,
    homeTricode: homeCode,
    predictedWinner: winner,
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
  let changed = false;
  const next = list.map((entry) => {
    if (entry.status && entry.status !== "pending") return entry;
    let match = byId.get(String(entry.gameId));
    if (!match) {
      const entryAway = _normTeamCode(entry.awayTricode);
      const entryHome = _normTeamCode(entry.homeTricode);
      const entrySlate = _nbaSlateDate(entry.tipUtc);
      const entryTipMs = Date.parse(entry.tipUtc || "");
      match = completed.find((r) => {
        if (!r?.winnerTricode) return false;
        const ra = _normTeamCode(r?.away?.tricode);
        const rh = _normTeamCode(r?.home?.tricode);
        if (ra !== entryAway || rh !== entryHome) return false;
        const resTipMs = Date.parse(r?.tipUtc || "");
        if (Number.isFinite(entryTipMs) && Number.isFinite(resTipMs)) {
          return Math.abs(entryTipMs - resTipMs) <= 18 * 3600000;
        }
        return (
          _daysApart(r?.date, entry.date) <= 1 ||
          (entrySlate && _daysApart(r?.date, entrySlate) <= 1)
        );
      });
    }
    if (!match) return entry;

    changed = true;
    const actualWinner = _normTeamCode(match.winnerTricode);
    const isHit = actualWinner === _normTeamCode(entry.predictedWinner);
    const rawAwayScore = match?.away?.score;
    const rawHomeScore = match?.home?.score;
    const awayScore =
      rawAwayScore === null || rawAwayScore === undefined || rawAwayScore === ""
        ? null
        : Number(rawAwayScore);
    const homeScore =
      rawHomeScore === null || rawHomeScore === undefined || rawHomeScore === ""
        ? null
        : Number(rawHomeScore);
    return {
      ...entry,
      date: _nbaSlateDate(match.tipUtc) || _dateStr(match.date) || entry.date,
      status: isHit ? "hit" : "miss",
      actualWinner,
      awayScore: Number.isFinite(awayScore) ? awayScore : null,
      homeScore: Number.isFinite(homeScore) ? homeScore : null,
      settledAt: nowIso,
    };
  });
  return changed ? next : list;
}

function completedResultsFromSchedule(games) {
  const list = Array.isArray(games) ? games : [];
  const out = [];
  for (const g of list) {
    if (!g) continue;
    const isFinal =
      g.isUpcoming === false || /final/i.test(String(g.status || ""));
    if (!isFinal) continue;
    const awayCode = _normTeamCode(g?.away?.tricode);
    const homeCode = _normTeamCode(g?.home?.tricode);
    const rawAwayScore = g?.away?.score;
    const rawHomeScore = g?.home?.score;
    const awayScore =
      rawAwayScore === null || rawAwayScore === undefined || rawAwayScore === ""
        ? NaN
        : Number(rawAwayScore);
    const homeScore =
      rawHomeScore === null || rawHomeScore === undefined || rawHomeScore === ""
        ? NaN
        : Number(rawHomeScore);
    if (
      !awayCode ||
      !homeCode ||
      !Number.isFinite(awayScore) ||
      !Number.isFinite(homeScore) ||
      awayScore === homeScore
    ) {
      continue;
    }
    const date = _nbaSlateDate(g.tipUtc) || _dateStr(g.date);
    out.push({
      gameId: String(g.gameId || `${awayCode}@${homeCode}:${date}`),
      date,
      tipUtc: g.tipUtc || "",
      status: g.status || "Final",
      away: { tricode: awayCode, score: awayScore },
      home: { tricode: homeCode, score: homeScore },
      winnerTricode: awayScore > homeScore ? awayCode : homeCode,
    });
  }
  return out;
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
    const ad = String(a.date || "");
    const bd = String(b.date || "");
    if (bd !== ad) return bd.localeCompare(ad);
    const at = String(a.tipUtc || "");
    const bt = String(b.tipUtc || "");
    if (bt !== at) return bt.localeCompare(at);
    return String(b.settledAt || "").localeCompare(String(a.settledAt || ""));
  });
}

function pendingResultDates(history) {
  const list = Array.isArray(history) ? history : [];
  const seen = new Set();
  for (const e of list) {
    if (!e?.status || e.status === "pending") {
      const slate = _nbaSlateDate(e?.tipUtc);
      const ds = _dateStr(e?.date || e?.tipUtc);
      if (slate.length === 10) {
        seen.add(slate);
        if (ds.length === 10) seen.add(ds);
      } else if (ds.length === 10) {
        seen.add(ds);
        const prev = _shiftDate(ds, -1);
        if (prev.length === 10) seen.add(prev);
      }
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

function _normPlayerName(name) {
  return String(name || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[.’'"]/g, "")
    .replace(/\b(jr|sr|ii|iii|iv|v)\b\.?/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function _evalParlayLeg(leg, actual, didNotPlay) {
  if (didNotPlay) return "void";
  if (typeof actual !== "number" || !Number.isFinite(actual)) return "pending";
  const line = Number(leg?.line);
  if (!Number.isFinite(line)) return "pending";
  const side = String(leg?.side || "Over");
  if (side === "At least") return actual >= line ? "hit" : "miss";
  if (side === "Under") {
    if (actual < line) return "hit";
    if (actual > line) return "miss";
    return "push";
  }
  if (actual > line) return "hit";
  if (actual < line) return "miss";
  return "push";
}

function recordParlayPrediction(history, parlay, games = [], savedAt) {
  const list = Array.isArray(history) ? history : [];
  const rawLegs = Array.isArray(parlay?.legs) ? parlay.legs : [];
  if (rawLegs.length < 2) return list;

  const gameList = Array.isArray(games) ? games : [];
  const findGame = (team, opponent) =>
    gameList.find((g) => {
      const a = _normTeamCode(g?.away?.tricode);
      const h = _normTeamCode(g?.home?.tricode);
      return (a === team && h === opponent) || (a === opponent && h === team);
    }) || null;

  const legs = rawLegs
    .map((l) => {
      const player = String(l?.player || "").trim();
      const team = _normTeamCode(l?.team);
      const opponent = _normTeamCode(l?.opponent);
      const market = String(l?.market || "").trim().toUpperCase();
      const side = String(l?.side || "").trim();
      const line = Number(l?.line);
      if (!player || !team || !opponent || !market || !side || !Number.isFinite(line)) {
        return null;
      }
      const matchedGame = findGame(team, opponent);
      return {
        player,
        team,
        opponent,
        market,
        side,
        line,
        confidence: String(l?.confidence || "").trim(),
        availability: String(l?.availability || "").trim(),
        reason: String(l?.reason || "").trim(),
        gameId: matchedGame?.gameId ? String(matchedGame.gameId) : "",
        tipUtc: matchedGame?.tipUtc ? String(matchedGame.tipUtc) : "",
        status: "pending",
        actual: null,
      };
    })
    .filter(Boolean);

  if (legs.length < 2) return list;

  const slateDate =
    _dateStr(parlay?.nbaDate) ||
    _nbaSlateDate(legs.find((l) => l.tipUtc)?.tipUtc) ||
    _dateStr(savedAt || new Date().toISOString());

  const legSig = legs
    .map(
      (l) =>
        `${_normPlayerName(l.player)}:${l.market}:${l.side.toLowerCase()}:${l.line}`,
    )
    .sort()
    .join("|");
  const parlayId = `${slateDate}|${legSig}`;

  if (list.some((e) => e?.parlayId === parlayId)) return list;

  const entry = {
    parlayId,
    date: slateDate,
    summary: String(parlay?.summary || "").trim(),
    savedAt: savedAt || new Date().toISOString(),
    status: "pending",
    settledAt: null,
    legs,
  };
  return [entry, ...list].slice(0, 100);
}

function settleParlayHistory(history, results) {
  const list = Array.isArray(history) ? history : [];
  const completed = Array.isArray(results) ? results : [];
  if (!list.length || !completed.length) return list;

  const byId = new Map();
  for (const r of completed) {
    if (r?.gameId && Array.isArray(r?.players) && r.players.length) {
      byId.set(String(r.gameId), r);
    }
  }

  const nowIso = new Date().toISOString();
  let changed = false;
  const next = list.map((parlay) => {
    if (!parlay || (parlay.status && parlay.status !== "pending")) return parlay;
    const legs = Array.isArray(parlay.legs) ? parlay.legs : [];
    if (!legs.length) return parlay;

    let legChanged = false;
    const updatedLegs = legs.map((leg) => {
      if (leg.status && leg.status !== "pending") return leg;
      const legTeam = _normTeamCode(leg.team);
      const legOpp = _normTeamCode(leg.opponent);
      const legSlate = _nbaSlateDate(leg.tipUtc) || _dateStr(parlay.date);
      let game = leg.gameId ? byId.get(String(leg.gameId)) : null;
      if (!game) {
        game = completed.find((r) => {
          if (!Array.isArray(r?.players) || !r.players.length) return false;
          const ra = _normTeamCode(r?.away?.tricode);
          const rh = _normTeamCode(r?.home?.tricode);
          const samePair =
            (ra === legTeam && rh === legOpp) ||
            (ra === legOpp && rh === legTeam);
          if (!samePair) return false;
          const legTipMs = Date.parse(leg.tipUtc || "");
          const resTipMs = Date.parse(r?.tipUtc || "");
          if (Number.isFinite(legTipMs) && Number.isFinite(resTipMs)) {
            return Math.abs(legTipMs - resTipMs) <= 18 * 3600000;
          }
          return legSlate ? _daysApart(r?.date, legSlate) <= 1 : true;
        });
      }
      if (!game || !Array.isArray(game.players)) return leg;

      const targetName = _normPlayerName(leg.player);
      const statRow = game.players.find(
        (p) => _normPlayerName(p?.name) === targetName,
      );
      if (!statRow) return leg;

      const dnp = Boolean(statRow.didNotPlay);
      const rawVal = statRow[String(leg.market || "").toUpperCase()];
      const actual = dnp
        ? null
        : rawVal === null || rawVal === undefined || rawVal === ""
          ? null
          : Number(rawVal);
      const nextStatus = _evalParlayLeg(
        leg,
        Number.isFinite(actual) ? actual : null,
        dnp,
      );
      if (nextStatus === "pending") return leg;

      legChanged = true;
      return {
        ...leg,
        status: nextStatus,
        actual: Number.isFinite(actual) ? actual : null,
      };
    });

    const statuses = updatedLegs.map((l) => l.status || "pending");
    let nextParlayStatus = "pending";
    if (statuses.every((s) => s !== "pending")) {
      if (statuses.includes("miss")) nextParlayStatus = "miss";
      else if (statuses.includes("hit")) nextParlayStatus = "hit";
      else nextParlayStatus = "void";
    }

    if (!legChanged && nextParlayStatus === (parlay.status || "pending")) {
      return parlay;
    }
    changed = true;
    return {
      ...parlay,
      legs: updatedLegs,
      status: nextParlayStatus,
      settledAt: nextParlayStatus !== "pending" ? nowIso : parlay.settledAt,
    };
  });

  return changed ? next : list;
}

function parlayHistoryStats(history) {
  const list = Array.isArray(history) ? history : [];
  let hits = 0;
  let misses = 0;
  let pending = 0;
  let voided = 0;
  for (const e of list) {
    if (e?.status === "hit") hits += 1;
    else if (e?.status === "miss") misses += 1;
    else if (e?.status === "void") voided += 1;
    else pending += 1;
  }
  const settled = hits + misses;
  return {
    total: list.length,
    settled,
    hits,
    misses,
    pending,
    voided,
    winRate: settled > 0 ? Math.round((hits / settled) * 1000) / 10 : null,
  };
}

function filterParlayHistory(history, filter = "All") {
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
    const ad = String(a.date || "");
    const bd = String(b.date || "");
    if (bd !== ad) return bd.localeCompare(ad);
    return String(b.settledAt || b.savedAt || "").localeCompare(
      String(a.settledAt || a.savedAt || ""),
    );
  });
}

function pendingParlayDates(history) {
  const list = Array.isArray(history) ? history : [];
  const seen = new Set();
  for (const e of list) {
    if (!e?.status || e.status === "pending") {
      const ds = _dateStr(e?.date || e?.savedAt);
      if (ds.length === 10) {
        seen.add(ds);
      }
      for (const leg of Array.isArray(e?.legs) ? e.legs : []) {
        const slate = _nbaSlateDate(leg?.tipUtc);
        if (slate.length === 10) seen.add(slate);
      }
    }
  }
  return Array.from(seen).sort().slice(-14);
}

function canRestoreScrollOffset(targetY, contentHeight, viewportHeight = 0) {
  if (!Number.isFinite(targetY) || targetY <= 0) return true;
  if (!Number.isFinite(contentHeight) || contentHeight <= 0) return false;
  const vh =
    Number.isFinite(viewportHeight) && viewportHeight > 0 ? viewportHeight : 0;
  return vh > 0 ? contentHeight >= targetY + vh - 4 : contentHeight > targetY;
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
  quarterProjections,
  buildQuarterParlay,
  buildParlayGamesPayload,
  formatChatTime,
  recordPrediction,
  settlePredictionHistory,
  completedResultsFromSchedule,
  predictionHistoryStats,
  filterPredictionHistory,
  pendingResultDates,
  recordParlayPrediction,
  settleParlayHistory,
  parlayHistoryStats,
  filterParlayHistory,
  pendingParlayDates,
  teamConference,
  filterTeamsByConference,
  groupTeamsByConference,
  canRestoreScrollOffset,
};

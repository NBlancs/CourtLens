import React, { useEffect, useRef, useState } from "react";
import { Linking, Pressable, View } from "react-native";
import {
  Calendar,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Layers,
  RefreshCw,
} from "lucide-react-native";
import { apiBase } from "./api";
import { Headshot, TeamLogo } from "./Media";
import PlayerProfile from "./PlayerProfile";
import {
  availabilityAlerts,
  boardCacheKey,
  boardGames,
  buildParlayGamesPayload,
  buildQuarterParlay,
  completedResultsFromSchedule,
  confirmedStarters,
  formatChatTime,
  parlaySlateKey,
  projectedLeaders,
  pruneBoardCache,
  quarterProjections,
  strengthAdjustment,
  uncachedBoardGames,
} from "./presentation";
import {
  readBoardCache,
  readParlayCache,
  saveBoardCache,
  saveParlayCache,
} from "./storage";
import {
  Badge,
  Button,
  Callout,
  Card,
  Choice,
  PlayerStatus,
  RosterRow,
  T,
  radii,
  row,
  spacing,
  useTheme,
} from "./ui";

function formatTip(tipUtc, status) {
  if (!tipUtc) return status || "Scheduled";
  try {
    const d = new Date(tipUtc);
    const day = d.toLocaleDateString([], { month: "short", day: "numeric" });
    const time = d.toLocaleTimeString([], {
      hour: "numeric",
      minute: "2-digit",
    });
    return status && !String(status).toLowerCase().includes("et")
      ? `${day} · ${status}`
      : `${day} · ${time}`;
  } catch {
    return status || tipUtc;
  }
}

function formatStamp(iso) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString([], {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return String(iso);
  }
}

function gameKey(game) {
  return (
    game?.gameId ||
    `${game?.away?.tricode || "AWAY"}@${game?.home?.tricode || "HOME"}`
  );
}

const ALERT_LABELS = {
  rest: "REST",
  suspension: "SUSPENDED",
  late_scratch: "LATE SCRATCH",
  injury: "INJURY",
};

export default function Board({
  onDepth,
  apiUrl,
  bans = [],
  onPrefillProp,
  onAskPlayer,
  onRecordPrediction,
  onSettlePredictions,
  onRecordParlay,
}) {
  const { colors } = useTheme();
  const base = apiBase(apiUrl ?? process.env.EXPO_PUBLIC_API_URL);
  const hosted = base.startsWith("https://");

  const [scheduleDate, setScheduleDate] = useState("");
  const [games, setGames] = useState([]);
  const [forecasts, setForecasts] = useState({});
  const [expandedKey, setExpandedKey] = useState(undefined);
  const [selectedSide, setSelectedSide] = useState({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [selectedPlayer, setSelectedPlayer] = useState(null);
  const [playerTeamCode, setPlayerTeamCode] = useState("");
  const [detail, setDetail] = useState(null);
  const [loadingPlayer, setLoadingPlayer] = useState(false);
  const [playerError, setPlayerError] = useState("");

  const [parlay, setParlay] = useState(null);
  const [parlayMode, setParlayMode] = useState("Player Props");
  const [parlayBusy, setParlayBusy] = useState(false);
  const [parlayError, setParlayError] = useState("");
  const [parlaySourcesOpen, setParlaySourcesOpen] = useState(false);

  const cacheRef = useRef(pruneBoardCache(readBoardCache()));
  const parlayCacheRef = useRef(readParlayCache());
  const requestRef = useRef(0);
  const parlayRequestRef = useRef(0);
  const playerRequestRef = useRef(0);
  const abortRef = useRef(null);

  async function post(action, payload, signal) {
    const abort = new AbortController();
    const onOuterAbort = () => abort.abort();
    signal?.addEventListener?.("abort", onOuterAbort);
    const timer = setTimeout(
      () => abort.abort(),
      action === "matchup" ? 95000 : 30000,
    );
    try {
      const response = await fetch(base + "/" + action, {
        method: "POST",
        signal: abort.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const raw = await response.text();
      let data = {};
      try {
        data = raw ? JSON.parse(raw) : {};
      } catch {
        data = { error: raw || "Unexpected response from server." };
      }
      if (!response.ok) {
        throw new Error(data.error || "Unable to reach CourtLens API.");
      }
      return data;
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener?.("abort", onOuterAbort);
    }
  }

  function hydrateFromCache(upcoming, cache) {
    const next = {};
    for (const g of upcoming) {
      const k = gameKey(g);
      const saved = cache[boardCacheKey(g)];
      if (saved && saved.status === "ready" && saved.data) {
        next[k] = { status: "ready", data: saved.data, cached: true };
        if (saved.data?.prediction?.predictedWinner?.tricode) {
          onRecordPrediction?.(g, saved.data);
        }
      }
    }
    return next;
  }

  async function loadParlay(upcomingGames, forecastMap, force = false) {
    if (!upcomingGames?.length) {
      setParlay(null);
      setParlayError("");
      setParlayBusy(false);
      return;
    }
    const pKey = parlaySlateKey(upcomingGames, bans);
    const saved = parlayCacheRef.current?.[pKey];
    if (!force && saved?.data) {
      setParlay({ ...saved.data, cached: true });
      setParlayError("");
      setParlayBusy(false);
      if (saved.data?.legs?.length >= 2) {
        onRecordParlay?.(saved.data, upcomingGames);
      }
      return;
    }
    const pReqId = ++parlayRequestRef.current;
    setParlayBusy(true);
    setParlayError("");
    try {
      const payload = {
        games: buildParlayGamesPayload(upcomingGames, forecastMap),
        bans,
      };
      if (force) payload.refresh = true;
      const data = await post("parlay", payload);
      if (pReqId !== parlayRequestRef.current) return;
      const updated = {
        ...parlayCacheRef.current,
        [pKey]: { savedAt: new Date().toISOString(), data },
      };
      parlayCacheRef.current = updated;
      saveParlayCache(updated);
      setParlay(data);
      if (data?.legs?.length >= 2) {
        onRecordParlay?.(data, upcomingGames);
      }
    } catch (e) {
      if (pReqId === parlayRequestRef.current) {
        setParlayError(
          e.message || "Unable to generate parlay suggestions right now.",
        );
      }
    } finally {
      if (pReqId === parlayRequestRef.current) setParlayBusy(false);
    }
  }

  async function loadBoard(forceRefresh = false) {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const reqId = ++requestRef.current;

    const pruned = pruneBoardCache(cacheRef.current);
    cacheRef.current = pruned;
    saveBoardCache(pruned);

    setLoading(true);
    setError("");
    try {
      const [schedRes, teamsRes] = await Promise.allSettled([
        post("schedule", {}, controller.signal),
        post("teams", {}, controller.signal),
      ]);
      if (reqId !== requestRef.current) return;

      if (schedRes.status === "rejected") {
        setError(
          "Upcoming schedule unavailable. Check your connection and refresh.",
        );
        return;
      }

      const sched = schedRes.value || {};
      const finished = completedResultsFromSchedule(sched.games);
      if (finished.length) onSettlePredictions?.(finished);
      const teamList =
        teamsRes.status === "fulfilled" ? teamsRes.value?.teams || [] : [];
      const teamIdByCode = Object.fromEntries(
        teamList.map((t) => [t.TEAM_ABBREVIATION, t.TEAM_ID]),
      );

      const upcoming = boardGames(sched.games, 8);
      setScheduleDate(sched.date || "");
      setGames(upcoming);

      const nextForecasts = hydrateFromCache(upcoming, cacheRef.current);
      const targets = forceRefresh
        ? upcoming
        : uncachedBoardGames(upcoming, cacheRef.current);

      for (const g of targets) {
        const k = gameKey(g);
        const homeId = g.home?.teamId || teamIdByCode[g.home?.tricode];
        const awayId = g.away?.teamId || teamIdByCode[g.away?.tricode];
        if (!homeId || !awayId) {
          nextForecasts[k] = {
            status: "no-forecast",
            message: "Team stats unavailable for this matchup.",
          };
        } else if (!nextForecasts[k]) {
          nextForecasts[k] = { status: "loading" };
        }
      }
      setForecasts(nextForecasts);
      setLoading(false);

      if (!targets.length) {
        void loadParlay(upcoming, nextForecasts, false);
        return;
      }

      const latestForecasts = { ...nextForecasts };

      // Only query new/uncached upcoming games (unless user explicitly taps Update reports).
      const batchSize = 2;
      for (let i = 0; i < targets.length; i += batchSize) {
        if (reqId !== requestRef.current) return;
        const batch = targets.slice(i, i + batchSize);
        await Promise.all(
          batch.map(async (g) => {
            const k = gameKey(g);
            const cKey = boardCacheKey(g);
            const homeId = g.home?.teamId || teamIdByCode[g.home?.tricode];
            const awayId = g.away?.teamId || teamIdByCode[g.away?.tricode];
            if (!homeId || !awayId) return;
            try {
              const payload = {
                home_id: homeId,
                away_id: awayId,
                tip: g.tipUtc || "",
              };
              if (forceRefresh) payload.refresh = true;
              const data = await post("matchup", payload, controller.signal);
              if (reqId !== requestRef.current) return;
              if (data?.prediction?.predictedWinner) {
                const updatedCache = {
                  ...cacheRef.current,
                  [cKey]: {
                    status: "ready",
                    tipUtc: g.tipUtc || "",
                    savedAt: new Date().toISOString(),
                    data,
                  },
                };
                cacheRef.current = updatedCache;
                saveBoardCache(updatedCache);
                onRecordPrediction?.(g, data);
                latestForecasts[k] = {
                  status: "ready",
                  data,
                  cached: Boolean(data.cached || data.availability?.cached),
                };
                setForecasts((prev) => ({
                  ...prev,
                  [k]: latestForecasts[k],
                }));
              } else {
                latestForecasts[k] = {
                  status: "no-forecast",
                  message: "No projection returned for this game.",
                };
                setForecasts((prev) => ({
                  ...prev,
                  [k]: latestForecasts[k],
                }));
              }
            } catch {
              if (reqId !== requestRef.current) return;
              if (latestForecasts[k]?.status !== "ready") {
                latestForecasts[k] = {
                  status: "no-forecast",
                  message: "Projection unavailable right now.",
                };
              }
              setForecasts((prev) =>
                prev[k]?.status === "ready"
                  ? prev
                  : {
                      ...prev,
                      [k]: latestForecasts[k],
                    },
              );
            }
          }),
        );
      }
      if (reqId === requestRef.current) {
        void loadParlay(upcoming, latestForecasts, false);
      }
    } finally {
      if (reqId === requestRef.current) setLoading(false);
    }
  }

  useEffect(() => {
    loadBoard(false);
    return () => {
      abortRef.current?.abort();
    };
  }, [base]);

  async function openPlayer(player, teamCode) {
    const reqId = ++playerRequestRef.current;
    onDepth("profile");
    setSelectedPlayer(player);
    setPlayerTeamCode(teamCode || "");
    setDetail(null);
    setPlayerError("");
    setLoadingPlayer(true);
    try {
      const data = await post("player", { player_id: player.PLAYER_ID });
      if (reqId === playerRequestRef.current) setDetail(data);
    } catch (e) {
      if (reqId === playerRequestRef.current) {
        setPlayerError(e.message || "Unable to load player game logs.");
      }
    } finally {
      if (reqId === playerRequestRef.current) setLoadingPlayer(false);
    }
  }

  function closePlayer() {
    playerRequestRef.current++;
    setSelectedPlayer(null);
    setPlayerTeamCode("");
    setDetail(null);
    setPlayerError("");
    setLoadingPlayer(false);
    onDepth("back");
  }

  const handleAsk = onAskPlayer
    ? (ctx) => {
        const p = ctx?.data?.player;
        const l7 = ctx?.data?.l7?.l7_avg;
        const compact = p
          ? {
              label: ctx.label,
              data: {
                player: p.PLAYER_NAME,
                availability: p.availability || "Unknown",
                team: ctx.data.team,
                pos: p.POSITION,
                gp: p.GP,
                min: p.MIN,
                pts: p.PTS,
                reb: p.REB,
                ast: p.AST,
                fg_pct: p.FG_PCT,
                fg3_pct: p.FG3_PCT,
                l7_avg: l7,
              },
            }
          : ctx;
        onAskPlayer(compact);
      }
    : undefined;

  const activeKey =
    expandedKey === null
      ? null
      : games.find((g) => gameKey(g) === expandedKey)
        ? expandedKey
        : games[0]
          ? gameKey(games[0])
          : null;

  return (
    <>
      {selectedPlayer && (
        <PlayerProfile
          player={selectedPlayer}
          teamLabel={playerTeamCode}
          backLabel="Board"
          onBack={closePlayer}
          error={playerError}
          detail={detail}
          loading={loadingPlayer}
          onPrefillProp={onPrefillProp}
          onAskPlayer={handleAsk}
        />
      )}
      <View
        style={{
          display: selectedPlayer ? "none" : "flex",
          gap: spacing.sm,
        }}
      >
      <View
        style={{
          ...row,
          justifyContent: "space-between",
          flexWrap: "wrap",
        }}
      >
        <View style={{ flex: 1, minWidth: 160, gap: 2 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Calendar size={16} color={colors.accent} />
            <T display uppercase weight="800" size={20}>
              Upcoming Board
            </T>
          </View>
          <T size={12} color={colors.textSecondary}>
            {scheduleDate || "Upcoming"} · {hosted ? "Hosted" : "Local"}
            {games.length ? ` · ${games.length} games · Cached` : ""}
          </T>
        </View>
        <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
          <Button
            icon={RefreshCw}
            disabled={loading}
            onPress={() => loadBoard(false)}
          >
            {loading ? "Loading…" : "Refresh"}
          </Button>
          <Button
            disabled={loading || !games.length}
            onPress={() => loadBoard(true)}
          >
            Update reports
          </Button>
        </View>
      </View>

      {loading && games.length === 0 && (
        <Callout tone="push">
          Loading upcoming games and checking cached NBA reports…
        </Callout>
      )}
      {!!error && <Callout tone="miss">{error}</Callout>}
      {!loading && !error && games.length === 0 && (
        <Callout tone="push">
          No upcoming games available right now. Check Stats or try Refresh
          later.
        </Callout>
      )}

      {games.length > 0 && (() => {
        const quarterParlay = buildQuarterParlay(games, forecasts, 3);
        return (
          <Card variant="slip" style={{ gap: spacing.sm }}>
            <View
              style={{
                ...row,
                justifyContent: "space-between",
                flexWrap: "wrap",
              }}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Layers size={16} color={colors.accent} />
                <T display bold uppercase size={16} color={colors.textPrimary}>
                  Suggested Parlay
                </T>
                {parlayMode === "Player Props" && parlay?.cached && (
                  <Badge
                    label="CACHED"
                    tone="push"
                    style={{ paddingVertical: 2, paddingHorizontal: 6 }}
                  />
                )}
              </View>
              {parlayMode === "Player Props" && (
                <Button
                  icon={RefreshCw}
                  disabled={parlayBusy}
                  onPress={() => loadParlay(games, forecasts, true)}
                >
                  {parlayBusy ? "Searching…" : "Refresh"}
                </Button>
              )}
            </View>

            <Choice
              variant="segmented"
              items={["Player Props", "Quarter Winners"]}
              value={parlayMode}
              set={setParlayMode}
            />

            {parlayMode === "Player Props" ? (
              <>
                {parlayBusy && !parlay && (
                  <Callout tone="push">
                    Checking latest NBA news and lineups with DeepSeek…
                  </Callout>
                )}
                {!!parlayError && <Callout tone="miss">{parlayError}</Callout>}

                {parlay && (
                  <>
                    <T size={12} color={colors.textSecondary}>
                      {[
                        parlay.nbaDate,
                        formatChatTime(parlay.asOf),
                        "DeepSeek Web Search",
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </T>
                    {!!parlay.summary && (
                      <T size={13} color={colors.textPrimary}>
                        {parlay.summary}
                      </T>
                    )}
                    {parlay.legs?.length >= 2 ? (
                      <View style={{ gap: spacing.sm }}>
                        {parlay.legs.map((leg, idx) => {
                          const lineText =
                            leg.side === "At least"
                              ? `${leg.line}+ ${leg.market}`
                              : `${leg.side} ${leg.line} ${leg.market}`;
                          return (
                            <View
                              key={`${leg.player}-${leg.market}-${idx}`}
                              style={{
                                gap: 6,
                                padding: spacing.sm,
                                borderRadius: radii.tile,
                                backgroundColor: colors.surface,
                                borderWidth: 1,
                                borderColor: colors.borderSubtle,
                              }}
                            >
                              <View
                                style={{
                                  flexDirection: "row",
                                  alignItems: "center",
                                  gap: 8,
                                }}
                              >
                                <Headshot player={leg.player} size={36} />
                                <TeamLogo team={leg.team} size={18} optional />
                                <View style={{ flex: 1 }}>
                                  <T display bold uppercase size={15}>
                                    {leg.player}
                                  </T>
                                  <T size={12} color={colors.textSecondary}>
                                    {leg.team} vs {leg.opponent}
                                  </T>
                                </View>
                                <T
                                  display
                                  weight="800"
                                  tabular
                                  uppercase
                                  size={15}
                                  color={colors.accent}
                                >
                                  {lineText}
                                </T>
                              </View>
                              <View
                                style={{
                                  flexDirection: "row",
                                  flexWrap: "wrap",
                                  gap: 6,
                                }}
                              >
                                <Badge
                                  label={String(
                                    leg.confidence || "Moderate Lean",
                                  ).toUpperCase()}
                                  tone={
                                    leg.confidence === "Strong Lean"
                                      ? "hit"
                                      : "warn"
                                  }
                                  style={{
                                    paddingVertical: 2,
                                    paddingHorizontal: 6,
                                  }}
                                />
                                <Badge
                                  label={String(
                                    leg.availability || "Unknown",
                                  ).toUpperCase()}
                                  tone={
                                    leg.availability === "Available"
                                      ? "hit"
                                      : "warn"
                                  }
                                  style={{
                                    paddingVertical: 2,
                                    paddingHorizontal: 6,
                                  }}
                                />
                              </View>
                              <T size={12} color={colors.textPrimary}>
                                {leg.reason}
                              </T>
                              {!!leg.caution && (
                                <T size={11} color={colors.warnText}>
                                  Caution: {leg.caution}
                                </T>
                              )}
                              {onPrefillProp && (
                                <Button
                                  onPress={() =>
                                    onPrefillProp({
                                      player: leg.player,
                                      team: leg.team,
                                      opponent: leg.opponent,
                                      market: leg.market,
                                      side: leg.side,
                                      line: String(leg.line),
                                      notes: leg.reason,
                                      verified: false,
                                    })
                                  }
                                >
                                  Draft in PickLab
                                </Button>
                              )}
                            </View>
                          );
                        })}
                      </View>
                    ) : (
                      <T size={12} color={colors.textSecondary}>
                        No verified 2-leg parlay qualified for this slate.
                      </T>
                    )}

                    {!!parlay.citations?.length && (
                      <View style={{ gap: 6 }}>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityState={{ expanded: parlaySourcesOpen }}
                          onPress={() =>
                            setParlaySourcesOpen(!parlaySourcesOpen)
                          }
                          style={{
                            minHeight: 44,
                            flexDirection: "row",
                            alignItems: "center",
                            justifyContent: "space-between",
                          }}
                        >
                          <T
                            display
                            bold
                            uppercase
                            size={11}
                            letterSpacing={0.7}
                            color={colors.textSecondary}
                          >
                            {`Sources (${parlay.citations.length})`}
                          </T>
                          {parlaySourcesOpen ? (
                            <ChevronUp size={16} color={colors.accent} />
                          ) : (
                            <ChevronDown size={16} color={colors.accent} />
                          )}
                        </Pressable>
                        {parlaySourcesOpen &&
                          parlay.citations.map((url) => (
                            <Pressable
                              key={url}
                              accessibilityRole="link"
                              onPress={() => Linking.openURL(url).catch(() => {})}
                              style={{
                                minHeight: 44,
                                flexDirection: "row",
                                alignItems: "center",
                                gap: 6,
                              }}
                            >
                              <ExternalLink size={12} color={colors.accent} />
                              <T
                                size={12}
                                color={colors.accent}
                                style={{ flex: 1 }}
                              >
                                {url}
                              </T>
                            </Pressable>
                          ))}
                      </View>
                    )}
                  </>
                )}
              </>
            ) : (
              <>
                <T size={12} tabular color={colors.textSecondary}>
                  {`${quarterParlay.readyGames}/${quarterParlay.totalGames} games analyzed · L7 Quarter & Rotation Model`}
                </T>
                <T size={13} color={colors.textPrimary}>
                  {quarterParlay.summary}
                </T>
                {quarterParlay.legs.length >= 2 ? (
                  <View style={{ gap: spacing.sm }}>
                    {quarterParlay.legs.map((leg) => (
                      <View
                        key={`${leg.gameId}-${leg.label}`}
                        style={{
                          gap: 6,
                          padding: spacing.sm,
                          borderRadius: radii.tile,
                          backgroundColor: colors.surface,
                          borderWidth: 1,
                          borderColor: colors.borderSubtle,
                        }}
                      >
                        <View
                          style={{
                            flexDirection: "row",
                            alignItems: "center",
                            gap: 8,
                          }}
                        >
                          <TeamLogo team={leg.winner} size={32} />
                          <View style={{ flex: 1 }}>
                            <T
                              display
                              bold
                              uppercase
                              size={15}
                              color={colors.accent}
                            >
                              {`${leg.label} WINNER · ${leg.winner.tricode}`}
                            </T>
                            <T size={12} tabular color={colors.textSecondary}>
                              {`${leg.away} @ ${leg.home} · Full game: ${leg.fullGameWinner} ${leg.fullGamePct}%`}
                            </T>
                          </View>
                          <View style={{ alignItems: "flex-end", gap: 2 }}>
                            <T
                              display
                              weight="800"
                              tabular
                              size={16}
                              color={colors.textPrimary}
                            >
                              {`${leg.edgePct}%`}
                            </T>
                            <T
                              display
                              bold
                              tabular
                              size={11}
                              color={colors.textSecondary}
                            >
                              {`${leg.winner.tricode} +${Math.abs(leg.marginEstimate)}`}
                            </T>
                          </View>
                        </View>
                        <View
                          style={{
                            flexDirection: "row",
                            flexWrap: "wrap",
                            gap: 6,
                          }}
                        >
                          <Badge
                            label={String(leg.confidence || "Toss-Up").toUpperCase()}
                            tone={leg.confidence === "Toss-Up" ? "warn" : "hit"}
                            style={{ paddingVertical: 2, paddingHorizontal: 6 }}
                          />
                        </View>
                        <T size={12} color={colors.textPrimary}>
                          {leg.basis}
                        </T>
                      </View>
                    ))}
                  </View>
                ) : (
                  <Callout tone="push">
                    {quarterParlay.readyGames
                      ? "Need at least 2 projected games to build a quarter parlay."
                      : "Loading upcoming game projections for quarter winner leans…"}
                  </Callout>
                )}
              </>
            )}

            <T size={11} color={colors.textSecondary}>
              Experimental AI & quarter winner leans — not win probabilities.
              Verify live sportsbook lines, official starting lineups, and odds
              before tip. Bet at your own risk.
            </T>
          </Card>
        );
      })()}

      {games.map((g) => {
        const k = gameKey(g);
        const entry = forecasts[k] || { status: "loading" };
        const matchup = entry.data;
        const pred = matchup?.prediction;
        const report = matchup?.availability;
        const awayCode = g.away?.tricode || "AWAY";
        const homeCode = g.home?.tricode || "HOME";
        const expanded = activeKey === k;
        const Chevron = expanded ? ChevronUp : ChevronDown;
        const side = selectedSide[k] || awayCode;
        const sidePlayers =
          side === homeCode
            ? matchup?.home?.players || []
            : matchup?.away?.players || [];
        const leaders = projectedLeaders(sidePlayers, 5);
        const sideOut = sidePlayers
          .filter((p) => p?.availability === "Out")
          .map((p) => p.PLAYER_NAME);
        const alerts = availabilityAlerts(matchup);
        const adj = strengthAdjustment(matchup, homeCode, awayCode);
        const awayStarters = confirmedStarters(matchup, awayCode);
        const homeStarters = confirmedStarters(matchup, homeCode);
        const quarters = quarterProjections(matchup);
        const winner = pred?.predictedWinner;
        const winnerPct =
          winner?.side === "home" ? pred?.homeEdgePct : pred?.awayEdgePct;
        const marginText = pred
          ? pred.marginEstimate > 0
            ? `${homeCode} +${pred.marginEstimate}`
            : pred.marginEstimate < 0
              ? `${awayCode} +${Math.abs(pred.marginEstimate)}`
              : "Even"
          : "";

        return (
          <Card
            key={k}
            variant={expanded ? "ranked" : "default"}
            style={{ padding: spacing.sm, gap: spacing.sm }}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded }}
              onPress={() => setExpandedKey(expanded ? null : k)}
              style={({ pressed }) => ({
                minHeight: 48,
                gap: spacing.xs,
                opacity: pressed ? 0.85 : 1,
              })}
            >
              <View style={{ ...row, justifyContent: "space-between" }}>
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 6,
                    flexShrink: 1,
                  }}
                >
                  <TeamLogo team={g.away} size={22} />
                  <T display bold uppercase size={15}>
                    {awayCode} @ {homeCode}
                  </T>
                  <TeamLogo team={g.home} size={22} />
                </View>
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 6,
                  }}
                >
                  {entry.cached && (
                    <Badge
                      label="CACHED"
                      tone="push"
                      style={{ paddingVertical: 2, paddingHorizontal: 6 }}
                    />
                  )}
                  <Badge
                    label={formatTip(g.tipUtc, g.status)}
                    tone="push"
                    style={{ paddingVertical: 3, paddingHorizontal: 8 }}
                  />
                  <Chevron size={16} color={colors.textPrimary} />
                </View>
              </View>

              {entry.status === "loading" && (
                <T size={12} color={colors.textSecondary}>
                  Checking official NBA reports and calculating projection…
                </T>
              )}

              {entry.status === "no-forecast" && (
                <T size={12} color={colors.warnText}>
                  {entry.message || "No forecast available for this matchup."}
                </T>
              )}

              {entry.status === "ready" && winner && (
                <View style={{ gap: 4 }}>
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 8,
                    }}
                  >
                    <TeamLogo team={winner} size={28} />
                    <View style={{ flex: 1 }}>
                      <T
                        display
                        uppercase
                        size={11}
                        letterSpacing={0.6}
                        color={colors.textSecondary}
                      >
                        {report
                          ? "Adjusted projected winner"
                          : "Projected winner"}
                      </T>
                      <T display bold size={17} color={colors.accent}>
                        {winner.tricode} · {winner.name}
                      </T>
                    </View>
                    <View style={{ alignItems: "flex-end", gap: 2 }}>
                      <T
                        display
                        weight="800"
                        tabular
                        size={20}
                        color={colors.textPrimary}
                      >
                        {winnerPct}%
                      </T>
                      <Badge
                        label={marginText}
                        sublabel={pred.confidence}
                        tone={pred.confidence === "Toss-Up" ? "warn" : "hit"}
                        style={{ paddingVertical: 2, paddingHorizontal: 8 }}
                      />
                    </View>
                  </View>

                  {adj ? (
                    <View style={{ gap: 2 }}>
                      <T size={11} tabular color={colors.textSecondary}>
                        Adjusted team strength · {homeCode} stats-only{" "}
                        {adj.baselineHomePct}% → {adj.adjustedHomePct}%
                        {adj.baselineTop5Pts?.[homeCode] != null
                          ? ` · Top-5 PTS ${homeCode} ${adj.baselineTop5Pts[homeCode]}→${adj.adjustedTop5Pts[homeCode]}`
                          : ""}
                        {adj.baselineTop5Pts?.[awayCode] != null
                          ? ` / ${awayCode} ${adj.baselineTop5Pts[awayCode]}→${adj.adjustedTop5Pts[awayCode]}`
                          : ""}
                      </T>
                      <T size={11} color={colors.textSecondary}>
                        Verified NBA reports · Checked{" "}
                        {formatStamp(report.retrieved)}
                      </T>
                    </View>
                  ) : (
                    <T size={11} color={colors.textSecondary}>
                      Availability unknown · Stats-only baseline
                    </T>
                  )}

                  {quarters.length === 4 && (
                    <View style={{ gap: 4, paddingTop: 4 }}>
                      <T
                        display
                        bold
                        uppercase
                        size={11}
                        letterSpacing={0.6}
                        color={colors.textSecondary}
                      >
                        Quarter Winners
                      </T>
                      <View style={{ flexDirection: "row", gap: 6 }}>
                        {quarters.map((q) => (
                          <View
                            key={q.label}
                            style={{
                              flex: 1,
                              backgroundColor: colors.surfaceElevated,
                              borderRadius: radii.stripCell,
                              borderWidth: 1,
                              borderColor: colors.borderSubtle,
                              alignItems: "center",
                              paddingVertical: 6,
                              paddingHorizontal: 4,
                              gap: 2,
                            }}
                          >
                            <T
                              display
                              bold
                              size={11}
                              letterSpacing={0.5}
                              color={colors.textSecondary}
                            >
                              {q.label}
                            </T>
                            <TeamLogo team={q.predictedWinner} size={16} />
                            <T
                              display
                              bold
                              size={13}
                              color={
                                q.confidence === "Toss-Up"
                                  ? colors.warnText
                                  : colors.accent
                              }
                            >
                              {q.predictedWinner.tricode}
                            </T>
                            <T
                              display
                              bold
                              tabular
                              size={11}
                              color={colors.textPrimary}
                            >
                              {`${q.winnerEdgePct}%`}
                            </T>
                          </View>
                        ))}
                      </View>
                    </View>
                  )}
                </View>
              )}
            </Pressable>

            {expanded && (
              <View
                style={{
                  gap: spacing.sm,
                  paddingTop: spacing.xs,
                  borderTopWidth: 1,
                  borderColor: colors.borderSubtle,
                }}
              >
                {entry.status === "loading" && (
                  <Callout tone="push">
                    Loading official availability report and projected stats…
                  </Callout>
                )}
                {entry.status === "no-forecast" && (
                  <Callout tone="warn">
                    No forecast data available. Open Game or Stats to check this
                    matchup manually.
                  </Callout>
                )}
                {entry.status === "ready" && (
                  <>
                    {quarters.length === 4 && (
                      <View
                        style={{
                          gap: 6,
                          padding: spacing.sm,
                          borderRadius: radii.tile,
                          backgroundColor: colors.surfaceElevated,
                          borderWidth: 1,
                          borderColor: colors.borderSubtle,
                        }}
                      >
                        <T
                          display
                          bold
                          uppercase
                          size={12}
                          letterSpacing={0.6}
                          color={colors.accent}
                        >
                          Quarter-by-Quarter Projection
                        </T>
                        {quarters.map((q, idx) => {
                          const qMargin =
                            q.marginEstimate > 0
                              ? `${homeCode} +${q.marginEstimate}`
                              : q.marginEstimate < 0
                                ? `${awayCode} +${Math.abs(q.marginEstimate)}`
                                : "Even";
                          return (
                            <View
                              key={q.label}
                              style={{
                                flexDirection: "row",
                                alignItems: "center",
                                gap: spacing.sm,
                                paddingTop: idx === 0 ? 2 : 6,
                                borderTopWidth: idx === 0 ? 0 : 1,
                                borderColor: colors.borderSubtle,
                              }}
                            >
                              <T
                                display
                                bold
                                size={13}
                                color={colors.accent}
                                style={{ width: 24 }}
                              >
                                {q.label}
                              </T>
                              <TeamLogo team={q.predictedWinner} size={20} />
                              <View style={{ flex: 1 }}>
                                <T
                                  display
                                  bold
                                  size={13}
                                  color={colors.textPrimary}
                                >
                                  {`${q.predictedWinner.tricode} · ${q.winnerEdgePct}%`}
                                </T>
                                <T size={11} color={colors.textSecondary}>
                                  {q.basis}
                                </T>
                              </View>
                              <Badge
                                label={qMargin}
                                sublabel={q.confidence}
                                tone={q.confidence === "Toss-Up" ? "warn" : "hit"}
                                style={{
                                  paddingVertical: 2,
                                  paddingHorizontal: 8,
                                }}
                              />
                            </View>
                          );
                        })}
                      </View>
                    )}
                    <View
                      style={{
                        gap: 6,
                        padding: spacing.sm,
                        borderRadius: radii.tile,
                        backgroundColor: colors.surfaceElevated,
                        borderWidth: 1,
                        borderColor: colors.borderSubtle,
                      }}
                    >
                      <T
                        display
                        bold
                        uppercase
                        size={12}
                        letterSpacing={0.6}
                        color={colors.accent}
                      >
                        Availability & Lineups
                      </T>

                      {!report ? (
                        <Callout tone="push">
                          Availability unknown. No verified two-team NBA report
                          from the last 24 hours was returned, so team strength
                          and rotation lists reflect stats-only baselines.
                        </Callout>
                      ) : (
                        <>
                          {alerts.length === 0 ? (
                            <T size={12} color={colors.textSecondary}>
                              No injuries, rest, suspensions, late scratches, or
                              minute limits reported in the verified updates.
                            </T>
                          ) : (
                            <View style={{ gap: 6 }}>
                              {alerts.map((a, idx) => {
                                const tone =
                                  a.status === "Out"
                                    ? "miss"
                                    : a.status === "Available"
                                      ? "hit"
                                      : "warn";
                                const catLabel = ALERT_LABELS[a.category];
                                return (
                                  <View
                                    key={`${a.team}-${a.player}-${idx}`}
                                    style={{ gap: 2 }}
                                  >
                                    <View
                                      style={{
                                        flexDirection: "row",
                                        flexWrap: "wrap",
                                        alignItems: "center",
                                        gap: 6,
                                      }}
                                    >
                                      <T display bold size={13}>
                                        {a.team} · {a.player}
                                      </T>
                                      <Badge
                                        tone={tone}
                                        label={String(
                                          a.status || "UNKNOWN",
                                        ).toUpperCase()}
                                        style={{
                                          paddingVertical: 1,
                                          paddingHorizontal: 6,
                                        }}
                                      />
                                      {!!catLabel && (
                                        <Badge
                                          tone={
                                            a.status === "Out" ? "miss" : "warn"
                                          }
                                          label={catLabel}
                                          style={{
                                            paddingVertical: 1,
                                            paddingHorizontal: 6,
                                          }}
                                        />
                                      )}
                                      {!!a.minuteLimit && (
                                        <Badge
                                          tone="warn"
                                          label={String(
                                            a.minuteLimit,
                                          ).toUpperCase()}
                                          style={{
                                            paddingVertical: 1,
                                            paddingHorizontal: 6,
                                          }}
                                        />
                                      )}
                                    </View>
                                    {!!a.reason && (
                                      <T
                                        size={12}
                                        color={colors.textSecondary}
                                      >
                                        {a.reason}
                                      </T>
                                    )}
                                  </View>
                                );
                              })}
                            </View>
                          )}

                          <View
                            style={{
                              gap: 2,
                              paddingTop: 4,
                              borderTopWidth: 1,
                              borderColor: colors.borderSubtle,
                            }}
                          >
                            <T
                              display
                              uppercase
                              size={11}
                              letterSpacing={0.5}
                              color={colors.textSecondary}
                            >
                              Confirmed starting lineups
                            </T>
                            <T size={12} color={colors.textPrimary}>
                              {awayCode}:{" "}
                              {awayStarters.length
                                ? awayStarters.join(", ")
                                : "Pending"}
                            </T>
                            <T size={12} color={colors.textPrimary}>
                              {homeCode}:{" "}
                              {homeStarters.length
                                ? homeStarters.join(", ")
                                : "Pending"}
                            </T>
                          </View>

                          <View
                            style={{
                              gap: 4,
                              paddingTop: 4,
                              borderTopWidth: 1,
                              borderColor: colors.borderSubtle,
                            }}
                          >
                            <T size={11} color={colors.textSecondary}>
                              Published:{" "}
                              {Object.entries(report.published || {})
                                .map(
                                  ([team, time]) =>
                                    `${team} ${formatStamp(time)}`,
                                )
                                .join(" · ")}
                            </T>
                            <T size={11} color={colors.textSecondary}>
                              Checked: {formatStamp(report.retrieved)}
                            </T>
                            <View
                              style={{
                                flexDirection: "row",
                                flexWrap: "wrap",
                                gap: 6,
                              }}
                            >
                              {(report.sources || []).map((url, idx) => (
                                <Button
                                  key={url}
                                  icon={ExternalLink}
                                  onPress={() =>
                                    Linking.openURL(url).catch(() => {})
                                  }
                                >
                                  NBA report {idx + 1}
                                </Button>
                              ))}
                            </View>
                          </View>
                        </>
                      )}
                    </View>

                    <Choice
                      variant="segmented"
                      items={[awayCode, homeCode]}
                      value={side}
                      set={(next) =>
                        setSelectedSide((prev) => ({ ...prev, [k]: next }))
                      }
                    />
                    <T
                      display
                      uppercase
                      size={12}
                      letterSpacing={0.5}
                      color={colors.textSecondary}
                    >
                      Projected per-game stats ·{" "}
                      {report ? "Active rotation (OUT excluded)" : "Top rotation"}
                    </T>
                    {leaders.length === 0 ? (
                      <T size={13} color={colors.textSecondary}>
                        No active player stats returned for {side}.
                      </T>
                    ) : (
                      <View>
                        <RosterRow />
                        {leaders.map((p) => (
                          <RosterRow
                            key={p.PLAYER_ID}
                            player={p}
                            photo={<Headshot player={p} size={36} />}
                            status={
                              <PlayerStatus
                                status={p.availability}
                                category={p.availabilityCategory}
                                reason={p.availabilityReason}
                                lineupRole={p.lineupRole}
                                minuteLimit={p.minuteLimit}
                              />
                            }
                            onPress={() => openPlayer(p, side)}
                          />
                        ))}
                      </View>
                    )}
                    {sideOut.length > 0 && (
                      <T size={12} color={colors.missText}>
                        Excluded OUT ({side}): {sideOut.join(", ")}
                      </T>
                    )}
                  </>
                )}
              </View>
            )}
          </Card>
        );
      })}

      <View
        style={{
          ...row,
          justifyContent: "space-between",
          paddingTop: spacing.xs,
          borderRadius: radii.stripCell,
        }}
      >
        <T size={12} color={colors.textSecondary} style={{ flex: 1 }}>
          Experimental projections and research scores are not win probabilities
          or guaranteed outcomes. Cached reports save tokens until new upcoming
          games appear or you tap Update reports. Verify official lineups and
          odds before tip. Bet at your own risk.
        </T>
      </View>
    </View>
    </>
  );
}

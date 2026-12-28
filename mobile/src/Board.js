import React, { useEffect, useRef, useState } from "react";
import { Linking, Pressable, View } from "react-native";
import {
  Calendar,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  RefreshCw,
} from "lucide-react-native";
import { apiBase } from "./api";
import { Headshot, TeamLogo } from "./Media";
import PlayerProfile from "./PlayerProfile";
import {
  availabilityAlerts,
  boardCacheKey,
  boardGames,
  confirmedStarters,
  projectedLeaders,
  pruneBoardCache,
  strengthAdjustment,
  uncachedBoardGames,
} from "./presentation";
import { readBoardCache, saveBoardCache } from "./storage";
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

export default function Board({ onDepth, apiUrl, onPrefillProp, onAskPlayer }) {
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

  const cacheRef = useRef(pruneBoardCache(readBoardCache()));
  const requestRef = useRef(0);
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
      }
    }
    return next;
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

      if (!targets.length) return;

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
                setForecasts((prev) => ({
                  ...prev,
                  [k]: {
                    status: "ready",
                    data,
                    cached: Boolean(data.cached || data.availability?.cached),
                  },
                }));
              } else {
                setForecasts((prev) => ({
                  ...prev,
                  [k]: {
                    status: "no-forecast",
                    message: "No projection returned for this game.",
                  },
                }));
              }
            } catch {
              if (reqId !== requestRef.current) return;
              setForecasts((prev) =>
                prev[k]?.status === "ready"
                  ? prev
                  : {
                      ...prev,
                      [k]: {
                        status: "no-forecast",
                        message: "Projection unavailable right now.",
                      },
                    },
              );
            }
          }),
        );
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

  if (selectedPlayer) {
    return (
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
    );
  }

  const activeKey =
    expandedKey === null
      ? null
      : games.find((g) => gameKey(g) === expandedKey)
        ? expandedKey
        : games[0]
          ? gameKey(games[0])
          : null;

  return (
    <View style={{ gap: spacing.sm }}>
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
  );
}

import React, { useEffect, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import {
  Calendar,
  ChevronDown,
  ChevronUp,
  RefreshCw,
} from "lucide-react-native";
import { apiBase } from "./api";
import { Headshot, TeamLogo } from "./Media";
import PlayerProfile from "./PlayerProfile";
import { boardGames, projectedLeaders } from "./presentation";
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

function gameKey(game) {
  return (
    game?.gameId ||
    `${game?.away?.tricode || "AWAY"}@${game?.home?.tricode || "HOME"}`
  );
}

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

  const requestRef = useRef(0);
  const playerRequestRef = useRef(0);
  const abortRef = useRef(null);

  async function post(action, payload, signal) {
    const abort = new AbortController();
    const onOuterAbort = () => abort.abort();
    signal?.addEventListener?.("abort", onOuterAbort);
    const timer = setTimeout(
      () => abort.abort(),
      action === "matchup" ? 45000 : 30000,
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

  async function loadBoard() {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const reqId = ++requestRef.current;

    setLoading(true);
    setError("");
    try {
      const [schedRes, teamsRes] = await Promise.allSettled([
        post("schedule", {}, controller.signal),
        post("teams", {}, controller.signal),
      ]);
      if (reqId !== requestRef.current) return;

      if (schedRes.status === "rejected") {
        setGames([]);
        setForecasts({});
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

      const initialForecasts = {};
      for (const g of upcoming) {
        const k = gameKey(g);
        const homeId = g.home?.teamId || teamIdByCode[g.home?.tricode];
        const awayId = g.away?.teamId || teamIdByCode[g.away?.tricode];
        initialForecasts[k] =
          homeId && awayId
            ? { status: "loading" }
            : {
                status: "no-forecast",
                message: "Team stats unavailable for this matchup.",
              };
      }
      setForecasts(initialForecasts);
      setLoading(false);

      // Fetch stats-only projections (omit `tip` to avoid paid DeepSeek calls on Board).
      const batchSize = 2;
      for (let i = 0; i < upcoming.length; i += batchSize) {
        if (reqId !== requestRef.current) return;
        const batch = upcoming.slice(i, i + batchSize);
        await Promise.all(
          batch.map(async (g) => {
            const k = gameKey(g);
            const homeId = g.home?.teamId || teamIdByCode[g.home?.tricode];
            const awayId = g.away?.teamId || teamIdByCode[g.away?.tricode];
            if (!homeId || !awayId) return;
            try {
              const data = await post(
                "matchup",
                { home_id: homeId, away_id: awayId },
                controller.signal,
              );
              if (reqId !== requestRef.current) return;
              if (data?.prediction?.predictedWinner) {
                setForecasts((prev) => ({
                  ...prev,
                  [k]: { status: "ready", data },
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
              setForecasts((prev) => ({
                ...prev,
                [k]: {
                  status: "no-forecast",
                  message: "Projection unavailable right now.",
                },
              }));
            }
          }),
        );
      }
    } finally {
      if (reqId === requestRef.current) setLoading(false);
    }
  }

  useEffect(() => {
    loadBoard();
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
      : (games.find((g) => gameKey(g) === expandedKey)
          ? expandedKey
          : games[0]
            ? gameKey(games[0])
            : null);

  return (
    <View style={{ gap: spacing.sm }}>
      <View
        style={{
          ...row,
          justifyContent: "space-between",
          flexWrap: "nowrap",
        }}
      >
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Calendar size={16} color={colors.accent} />
            <T display uppercase weight="800" size={20}>
              Upcoming Board
            </T>
          </View>
          <T size={12} color={colors.textSecondary}>
            {scheduleDate || "Upcoming"} · {hosted ? "Hosted" : "Local"}
            {games.length ? ` · ${games.length} games` : ""}
          </T>
        </View>
        <Button icon={RefreshCw} disabled={loading} onPress={loadBoard}>
          {loading ? "Loading…" : "Refresh"}
        </Button>
      </View>

      {loading && games.length === 0 && (
        <Callout tone="push">
          Loading upcoming games and stats-only projections…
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
                  Calculating stats-only projection…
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
                        Projected winner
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
                  <T size={11} color={colors.textSecondary}>
                    {matchup.availability
                      ? `Availability checked · ${new Date(matchup.availability.retrieved).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`
                      : "Availability unknown · Stats-only projection"}
                  </T>
                </View>
              )}
            </Pressable>

            {expanded && (
              <View
                style={{
                  gap: spacing.xs,
                  paddingTop: spacing.xs,
                  borderTopWidth: 1,
                  borderColor: colors.borderSubtle,
                }}
              >
                {entry.status === "loading" && (
                  <Callout tone="push">
                    Loading projected per-game player stats…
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
                      Projected per-game stats · Top rotation
                    </T>
                    {leaders.length === 0 ? (
                      <T size={13} color={colors.textSecondary}>
                        No player stats returned for {side}.
                      </T>
                    ) : (
                      <View>
                        <RosterRow />
                        {leaders.map((p) => (
                          <RosterRow
                            key={p.PLAYER_ID}
                            player={p}
                            photo={<Headshot player={p} size={36} />}
                            status={<PlayerStatus status={p.availability} />}
                            onPress={() => openPlayer(p, side)}
                          />
                        ))}
                      </View>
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
          or guaranteed outcomes. Verify official lineups and odds before tip.
          Bet at your own risk.
        </T>
      </View>
    </View>
  );
}

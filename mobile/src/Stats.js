import { Headshot, TeamLogo } from "./Media";
import {
  completedResultsFromSchedule,
  emptyHint,
  filterTeamsByConference,
  groupTeamsByConference,
} from "./presentation";
import { gameOptions } from "./gameOptions";
import React, { useState, useEffect, useRef } from "react";
import { View, Pressable } from "react-native";
import {
  Calendar,
  ChevronRight,
  MapPin,
  RefreshCw,
  ArrowLeft,
} from "lucide-react-native";
import {
  T,
  Card,
  Field,
  Button,
  Choice,
  Badge,
  AvailabilityNote,
  RosterRow,
  PlayerStatus,
  Callout,
  row,
  useTheme,
  radii,
  spacing,
} from "./ui";
import { apiBase } from "./api";
import PlayerProfile from "./PlayerProfile";
import MatchupView from "./MatchupView";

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

export default function Stats({
  onDepth,
  apiUrl,
  onPrefillProp,
  onAskPlayer,
  onRecordPrediction,
  onSettlePredictions,
}) {
  const { colors } = useTheme();
  const base = apiBase(apiUrl ?? process.env.EXPO_PUBLIC_API_URL);
  const hosted = base.startsWith("https://");

  const [view, setView] = useState("Upcoming");
  const [season, setSeason] = useState("2026-27");
  const [scheduleDate, setScheduleDate] = useState("");
  const [games, setGames] = useState([]);
  const [query, setQuery] = useState("");
  const [conference, setConference] = useState("All");
  const [teams, setTeams] = useState([]);

  const [loadErrors, setLoadErrors] = useState({});
  const playerRequest = useRef(0);
  const [activeGame, setActiveGame] = useState(null);
  const [matchup, setMatchup] = useState(null);

  const [selectedTeam, setSelectedTeam] = useState(null);
  const matchupRequest = useRef(0);
  const rosterRequest = useRef(0);
  const [teamReport, setTeamReport] = useState(null);
  const [players, setPlayers] = useState([]);
  const [selectedPlayer, setSelectedPlayer] = useState(null);
  const [detail, setDetail] = useState(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  async function post(action, payload) {
    const abort = new AbortController();
    const timer = setTimeout(
      () => abort.abort(),
      action === "matchup" ? 105000 : 35000,
    );
    try {
      const response = await fetch(base + "/" + action, {
        method: "POST",
        signal: abort.signal,
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });
      const raw = await response.text();
      let data = {};
      try {
        data = raw ? JSON.parse(raw) : {};
      } catch {
        data = { error: raw || "Unexpected response from stats server." };
      }
      if (!response.ok) {
        throw new Error(data.error || "Unable to reach CourtLens stats API.");
      }
      return data;
    } finally {
      clearTimeout(timer);
    }
  }

  function closePlayer() {
    playerRequest.current++;
    setSelectedPlayer(null);
    setDetail(null);
    setBusy("");
    setError("");
    onDepth("back");
  }

  async function refreshAll() {
    setBusy("loading");
    setError("");
    try {
      const [schedRes, teamsRes] = await Promise.allSettled([
        post("schedule", {}),
        post("teams", {}),
      ]);
      if (schedRes.status === "fulfilled") {
        const schedGames = schedRes.value.games || [];
        setGames(schedGames);
        setScheduleDate(schedRes.value.date || "");
        if (schedRes.value.season) setSeason(schedRes.value.season);
        const finished = completedResultsFromSchedule(schedGames);
        if (finished.length) onSettlePredictions?.(finished);
      }
      if (teamsRes.status === "fulfilled") {
        setTeams(teamsRes.value.teams || []);
        if (teamsRes.value.season) setSeason(teamsRes.value.season);
      }
      setLoadErrors({
        Upcoming:
          schedRes.status === "rejected"
            ? "Schedule unavailable. Check your connection and refresh."
            : "",
        Teams:
          teamsRes.status === "rejected"
            ? "Team stats unavailable. Check your connection and refresh."
            : "",
      });
    } finally {
      setBusy("");
    }
  }

  useEffect(() => {
    refreshAll();
  }, [base]);

  async function openMatchup(game) {
    const request = ++matchupRequest.current;
    onDepth("open");
    setActiveGame(game);
    setMatchup(null);
    setSelectedPlayer(null);
    setDetail(null);
    setBusy("matchup");
    setError("");
    try {
      const homeObj = teams.find(
        (t) => t.TEAM_ABBREVIATION === game.home.tricode,
      );
      const awayObj = teams.find(
        (t) => t.TEAM_ABBREVIATION === game.away.tricode,
      );
      const homeId = game.home.teamId || homeObj?.TEAM_ID;
      const awayId = game.away.teamId || awayObj?.TEAM_ID;
      const data = await post("matchup", {
        home_id: homeId,
        away_id: awayId,
        tip: game.tipUtc || "",
      });
      if (request === matchupRequest.current) {
        setMatchup(data);
        if (
          data?.prediction?.predictedWinner?.tricode &&
          game?.isUpcoming !== false &&
          !/final/i.test(String(game?.status || ""))
        ) {
          onRecordPrediction?.(game, data);
        }
      }
    } catch (e) {
      if (request === matchupRequest.current)
        setError(e.message || "Unable to load matchup preview and prediction.");
    } finally {
      if (request === matchupRequest.current) setBusy("");
    }
  }

  async function selectTeam(team) {
    const resolved = teams.find(
      (t) => t.TEAM_ID === team.TEAM_ID || t.TEAM_ABBREVIATION === team.tricode,
    ) || {
      TEAM_ID: team.teamId || team.TEAM_ID,
      TEAM_NAME: team.name || team.TEAM_NAME || team.tricode,
      TEAM_ABBREVIATION: team.tricode || team.TEAM_ABBREVIATION,
      W: team.wins ?? team.W ?? 0,
      L: team.losses ?? team.L ?? 0,
      PTS: team.PTS ?? "—",
    };
    const request = ++rosterRequest.current;
    setPlayers([]);
    setTeamReport(null);
    setQuery("");
    if (!selectedTeam) onDepth("open");
    setSelectedTeam(resolved);
    setSelectedPlayer(null);
    setDetail(null);
    setBusy("roster");
    setError("");
    try {
      const code = resolved.TEAM_ABBREVIATION;
      const next = gameOptions(games).find(
        (g) => g.home === code || g.away === code,
      );
      const id = (abbr) =>
        teams.find((t) => t.TEAM_ABBREVIATION === abbr)?.TEAM_ID;
      const preview =
        next && id(next.home) && id(next.away)
          ? await post("matchup", {
              home_id: id(next.home),
              away_id: id(next.away),
              tip: next.tip,
            }).catch(() => null)
          : null;
      const roster = preview?.[next?.home === code ? "home" : "away"]?.players;
      const list = roster?.length
        ? roster
        : (await post("roster", { team_id: resolved.TEAM_ID })).players;
      if (request !== rosterRequest.current) return;
      setPlayers(list || []);
      setTeamReport(preview?.availability || null);
    } catch (e) {
      if (request === rosterRequest.current)
        setError(e.message || "Unable to load team roster.");
    } finally {
      if (request === rosterRequest.current) setBusy("");
    }
  }

  async function selectPlayer(player) {
    const request = ++playerRequest.current;
    onDepth("profile");
    setSelectedPlayer(player);
    setDetail(null);
    setBusy("player");
    setError("");
    try {
      const data = await post("player", {
        player_id: player.PLAYER_ID,
      });
      if (request === playerRequest.current) setDetail(data);
    } catch (e) {
      if (request === playerRequest.current)
        setError(e.message || "Unable to load player game logs.");
    } finally {
      if (request === playerRequest.current) setBusy("");
    }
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

  if (activeGame) {
    return (
      <MatchupView
        game={activeGame}
        matchup={matchup}
        loading={busy === "matchup"}
        error={error}
        onClose={() => {
          matchupRequest.current++;
          onDepth("back");
          setBusy("");
          setActiveGame(null);
          setMatchup(null);
          setSelectedPlayer(null);
          setDetail(null);
          setError("");
        }}
        onBack={closePlayer}
        selectedPlayer={selectedPlayer}
        onSelectPlayer={(p) => selectPlayer(p)}
        detail={detail}
        loadingPlayer={busy === "player"}
        onPrefillProp={onPrefillProp}
        onAskPlayer={handleAsk}
      />
    );
  }

  const q = query.trim().toLowerCase();
  const visibleTeams = filterTeamsByConference(teams, conference, q);
  const teamGroups =
    conference === "All" ? groupTeamsByConference(visibleTeams) : null;
  const visibleGames = q
    ? games.filter(
        (g) =>
          g.away.tricode.toLowerCase().includes(q) ||
          g.away.name.toLowerCase().includes(q) ||
          g.home.tricode.toLowerCase().includes(q) ||
          g.home.name.toLowerCase().includes(q),
      )
    : games;
  const visiblePlayers = q
    ? players.filter(
        (p) =>
          p.PLAYER_NAME.toLowerCase().includes(q) ||
          (p.POSITION || "").toLowerCase().includes(q),
      )
    : players;
  if (selectedPlayer)
    return (
      <PlayerProfile
        player={selectedPlayer}
        teamLabel={selectedTeam?.TEAM_ABBREVIATION}
        backLabel={selectedTeam?.TEAM_NAME}
        onBack={closePlayer}
        error={error}
        detail={detail}
        loading={busy === "player"}
        onPrefillProp={onPrefillProp}
        onAskPlayer={handleAsk}
      />
    );
  const roster = selectedTeam && view === "Teams";
  const scope = roster ? "roster" : view === "Upcoming" ? "games" : "teams";
  const problem = error || (!roster && loadErrors[view]);
  const teamFilterActive =
    !roster && view === "Teams" && conference !== "All" && teams.length > 0;
  const hint = emptyHint(
    scope,
    (roster
      ? visiblePlayers
      : view === "Upcoming"
        ? visibleGames
        : visibleTeams
    ).length,
    q || (teamFilterActive ? conference : ""),
    busy,
    problem,
  );
  function leaveTeam() {
    rosterRequest.current++;
    setSelectedTeam(null);
    setPlayers([]);
    setTeamReport(null);
    setError("");
    setBusy("");
    setQuery("");
    onDepth("back");
  }
  function renderTeamRow(t) {
    const active = selectedTeam?.TEAM_ID === t.TEAM_ID;
    return (
      <Pressable
        key={t.TEAM_ID}
        accessibilityRole="button"
        onPress={() => selectTeam(t)}
        style={({ pressed }) => ({
          minHeight: 48,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          backgroundColor: active
            ? colors.accentMuted
            : colors.surfaceElevated,
          borderRadius: radii.tile,
          borderWidth: active ? 1.5 : 1,
          borderColor: active ? colors.accent : colors.borderSubtle,
          paddingHorizontal: 12,
          paddingVertical: 10,
          gap: 10,
          opacity: pressed ? 0.82 : 1,
        })}
      >
        <TeamLogo team={t} size={40} />
        <View style={{ flex: 1 }}>
          <T display bold size={16} color={colors.textPrimary}>
            {t.TEAM_NAME}
          </T>
          <T size={12} tabular color={colors.textSecondary}>
            {t.W}–{t.L} · {t.PTS} PTS · {t.REB} REB · {t.AST} AST
          </T>
        </View>
        <T display bold tabular size={13} color={colors.accent}>
          {t.PLUS_MINUS > 0 ? `+${t.PLUS_MINUS}` : t.PLUS_MINUS}
        </T>
        <ChevronRight size={16} color={colors.textMuted} />
      </Pressable>
    );
  }
  return (
    <>
      <Choice
        variant="segmented"
        items={["Upcoming", "Teams"]}
        value={view}
        set={(next) => {
          if (next !== view) {
            if (roster) leaveTeam();
            setQuery("");
            setView(next);
            setError("");
          }
        }}
      />
      <View style={{ ...row, flexWrap: "nowrap", alignItems: "flex-end" }}>
        <Field
          label={"Filter " + scope}
          value={query}
          set={setQuery}
          placeholder={roster ? "Name or position" : "Team or abbreviation"}
        />
        <Button
          icon={RefreshCw}
          disabled={!!busy}
          onPress={() => (roster ? selectTeam(selectedTeam) : refreshAll())}
        >
          {busy === "loading" ? "Loading…" : "Refresh"}
        </Button>
      </View>
      {!!problem && <Callout tone="miss">{problem}</Callout>}
      {!!hint && <Callout tone="push">{hint}</Callout>}
      {roster && (
        <>
          <Pressable
            accessibilityRole="button"
            onPress={leaveTeam}
            accessibilityLabel="Back to teams"
            style={{
              ...row,
              minHeight: 48,
              backgroundColor: colors.surface,
              padding: spacing.md,
              borderRadius: radii.tile,
              borderWidth: 1,
              borderColor: colors.borderSubtle,
            }}
          >
            <ArrowLeft size={18} color={colors.textPrimary} />
            <TeamLogo team={selectedTeam} size={28} />
            <View style={{ flex: 1 }}>
              <T display uppercase size={18} tabular>
                {selectedTeam.TEAM_NAME} roster · {selectedTeam.W}–
                {selectedTeam.L}
                {selectedTeam.PTS !== "—" && " · " + selectedTeam.PTS + " PPG"}
              </T>
              {!teamReport && !busy && (
                <T size={13} color={colors.textSecondary}>
                  Availability unknown
                </T>
              )}
            </View>
          </Pressable>
          {teamReport && <AvailabilityNote report={teamReport} />}
          {busy === "roster" && (
            <Callout tone="push">Loading {season} roster…</Callout>
          )}
          {!!visiblePlayers.length && (
            <View>
              <RosterRow />
              {visiblePlayers.map((p) => (
                <RosterRow
                  key={p.PLAYER_ID}
                  player={p}
                  photo={<Headshot player={p} />}
                  status={<PlayerStatus status={p.availability} />}
                  onPress={() => selectPlayer(p)}
                />
              ))}
            </View>
          )}
        </>
      )}
      {view === "Upcoming" && (
        <Card>
          <View style={{ ...row, justifyContent: "space-between" }}>
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
            >
              <Calendar size={16} color={colors.accent} />
              <T display bold size={18} color={colors.textPrimary}>
                Upcoming Matches ({visibleGames.length})
              </T>
            </View>
            {!!scheduleDate && (
              <T display bold tabular size={12} color={colors.textSecondary}>
                {scheduleDate}
              </T>
            )}
          </View>
          {busy === "loading" && games.length === 0 && (
            <Callout tone="push">Fetching upcoming NBA schedule…</Callout>
          )}
          <View style={{ gap: 10 }}>
            {visibleGames.map((g) => {
              const isFinal = String(g.status || "")
                .toLowerCase()
                .includes("final");
              const hasScore = g.away.score > 0 || g.home.score > 0;
              return (
                <Pressable
                  key={g.gameId || `${g.away.tricode}-${g.home.tricode}`}
                  accessibilityRole="button"
                  onPress={() => openMatchup(g)}
                  style={({ pressed }) => ({
                    backgroundColor: colors.surfaceElevated,
                    borderRadius: radii.tile,
                    borderWidth: 1,
                    borderColor: colors.borderSubtle,
                    padding: 12,
                    gap: 8,
                    opacity: pressed ? 0.85 : 1,
                  })}
                >
                  <View style={{ ...row, justifyContent: "space-between" }}>
                    <T
                      display
                      bold
                      uppercase
                      size={13}
                      letterSpacing={0.6}
                      color={colors.accent}
                    >
                      {g.away.tricode} @ {g.home.tricode}
                    </T>
                    <Badge
                      label={formatTip(g.tipUtc, g.status)}
                      tone={isFinal ? "push" : "hit"}
                      style={{ paddingVertical: 3, paddingHorizontal: 8 }}
                    />
                  </View>

                  <View style={{ ...row, justifyContent: "space-between" }}>
                    <View style={{ flex: 1 }}>
                      <View style={{ ...row, flexWrap: "nowrap" }}>
                        <TeamLogo team={g.away} size={24} />
                        <T
                          style={{ flex: 1 }}
                          display
                          bold
                          size={16}
                          color={colors.textPrimary}
                        >
                          {g.away.name} ({g.away.wins}–{g.away.losses})
                        </T>
                      </View>
                      <View style={{ ...row, flexWrap: "nowrap" }}>
                        <TeamLogo team={g.home} size={24} />
                        <T
                          style={{ flex: 1 }}
                          display
                          bold
                          size={16}
                          color={colors.textPrimary}
                        >
                          at {g.home.name} ({g.home.wins}–{g.home.losses})
                        </T>
                      </View>
                    </View>
                    {hasScore && (
                      <T display bold tabular size={18} color={colors.accent}>
                        {g.away.score} – {g.home.score}
                      </T>
                    )}
                    <ChevronRight size={18} color={colors.accent} />
                  </View>

                  <View style={{ ...row, justifyContent: "space-between" }}>
                    <View
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 4,
                      }}
                    >
                      <MapPin size={12} color={colors.textMuted} />
                      <T size={11} color={colors.textSecondary}>
                        {g.arena || "NBA Arena"}
                      </T>
                    </View>
                    <T
                      display
                      bold
                      uppercase
                      size={11}
                      letterSpacing={0.5}
                      color={colors.accent}
                    >
                      Matchup
                    </T>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </Card>
      )}

      {!roster && view === "Teams" && (
        <Card>
          <T display bold size={18} color={colors.textPrimary}>
            NBA Teams{conference !== "All" ? ` · ${conference}` : ""} · {season}{" "}
            · {hosted ? "Hosted" : "Local"} ({visibleTeams.length})
          </T>
          <Choice
            variant="segmented"
            items={["All", "East", "West"]}
            value={conference}
            set={setConference}
          />
          {busy === "loading" && teams.length === 0 && (
            <Callout tone="push">Fetching {season} NBA team averages…</Callout>
          )}
          {conference === "All" ? (
            <View style={{ gap: spacing.md }}>
              {teamGroups.map((group) => (
                <View key={group.key} style={{ gap: spacing.sm }}>
                  <T
                    display
                    bold
                    uppercase
                    size={12}
                    letterSpacing={0.6}
                    color={colors.textSecondary}
                  >
                    {`${group.title} (${group.teams.length})`}
                  </T>
                  {group.teams.map(renderTeamRow)}
                </View>
              ))}
            </View>
          ) : (
            <View style={{ gap: spacing.sm }}>
              {visibleTeams.map(renderTeamRow)}
            </View>
          )}
        </Card>
      )}
    </>
  );
}

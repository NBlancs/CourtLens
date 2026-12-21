import React, { useState, useEffect } from "react";
import { View, Pressable } from "react-native";
import {
  Calendar,
  ChevronRight,
  RefreshCw,
  Search,
  Trophy,
} from "lucide-react-native";
import {
  T,
  Card,
  Field,
  Button,
  Choice,
  Badge,
  Callout,
  row,
  colors,
  radii,
} from "./ui";
import { apiBase } from "./api";
import PlayerProfile from "./PlayerProfile";

const base = apiBase(process.env.EXPO_PUBLIC_API_URL);
const hosted = base.startsWith("https://");

function formatTip(tipUtc, status) {
  if (status) return status;
  if (!tipUtc) return "Scheduled";
  try {
    return new Date(tipUtc).toLocaleTimeString([], {
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return tipUtc;
  }
}

export default function Stats({ onPrefillProp, onAskPlayer }) {
  const [view, setView] = useState("Schedule");
  const [season, setSeason] = useState("2026-27");
  const [scheduleDate, setScheduleDate] = useState("");
  const [games, setGames] = useState([]);
  const [query, setQuery] = useState("");
  const [teams, setTeams] = useState([]);
  const [selectedTeam, setSelectedTeam] = useState(null);
  const [players, setPlayers] = useState([]);
  const [selectedPlayer, setSelectedPlayer] = useState(null);
  const [detail, setDetail] = useState(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  async function post(action, payload) {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 30000);
    try {
      const response = await fetch(base + "/" + action, {
        method: "POST",
        signal: abort.signal,
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Unable to reach CourtLens stats API.");
      }
      return data;
    } finally {
      clearTimeout(timer);
    }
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
        setGames(schedRes.value.games || []);
        setScheduleDate(schedRes.value.date || "");
        if (schedRes.value.season) setSeason(schedRes.value.season);
      }
      if (teamsRes.status === "fulfilled") {
        setTeams(teamsRes.value.teams || []);
        if (teamsRes.value.season) setSeason(teamsRes.value.season);
      }
      if (
        schedRes.status === "rejected" &&
        teamsRes.status === "rejected"
      ) {
        setError(
          teamsRes.reason?.message ||
            schedRes.reason?.message ||
            "Unable to load NBA schedule and team stats.",
        );
      }
    } finally {
      setBusy("");
    }
  }

  useEffect(() => {
    refreshAll();
  }, []);

  async function selectTeam(team) {
    const resolved =
      teams.find((t) => t.TEAM_ID === team.TEAM_ID || t.TEAM_ABBREVIATION === team.tricode) ||
      {
        TEAM_ID: team.teamId || team.TEAM_ID,
        TEAM_NAME: team.name || team.TEAM_NAME || team.tricode,
        TEAM_ABBREVIATION: team.tricode || team.TEAM_ABBREVIATION,
        W: team.wins ?? team.W ?? 0,
        L: team.losses ?? team.L ?? 0,
        PTS: team.PTS ?? "—",
      };
    setSelectedTeam(resolved);
    setSelectedPlayer(null);
    setDetail(null);
    setBusy("roster");
    setError("");
    try {
      const data = await post("roster", { team_id: resolved.TEAM_ID });
      setPlayers(data.players || []);
    } catch (e) {
      setError(e.message || "Unable to load team roster.");
    } finally {
      setBusy("");
    }
  }

  async function selectPlayer(player) {
    setSelectedPlayer(player);
    setDetail(null);
    setBusy("player");
    setError("");
    try {
      const data = await post("player", {
        player_id: player.PLAYER_ID,
      });
      setDetail(data);
    } catch (e) {
      setError(e.message || "Unable to load player game logs.");
    } finally {
      setBusy("");
    }
  }

  const q = query.trim().toLowerCase();
  const visibleTeams = q
    ? teams.filter(
        (t) =>
          t.TEAM_NAME.toLowerCase().includes(q) ||
          t.TEAM_ABBREVIATION.toLowerCase().includes(q),
      )
    : teams;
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
  const rosterList = visiblePlayers.length ? visiblePlayers : players;

  return (
    <>
      <Card variant="hero">
        <View style={{ ...row, justifyContent: "space-between" }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Trophy size={14} color={colors.accent} strokeWidth={2.2} />
            <T
              display
              bold
              uppercase
              size={12}
              letterSpacing={1}
              color={colors.accent}
            >
              Season {season} · {hosted ? "Hosted" : "Local"}
            </T>
          </View>
          <Button
            pill
            icon={RefreshCw}
            disabled={!!busy}
            onPress={refreshAll}
            style={{ minHeight: 36, paddingVertical: 6, paddingHorizontal: 12 }}
          >
            {busy === "loading" ? "Loading…" : "Refresh"}
          </Button>
        </View>
        <T display bold size={22} color={colors.textPrimary}>
          Match Schedule & NBA Stats
        </T>
        <T size={13} color={colors.textSecondary}>
          Live {season} scoreboard & season averages. Tap any matchup team or
          player for full stats and recent games.
        </T>
        <Choice
          variant="segmented"
          items={["Schedule", "Teams"]}
          value={view}
          set={setView}
        />
        <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8 }}>
          <View style={{ paddingBottom: 14 }}>
            <Search size={18} color={colors.textSecondary} />
          </View>
          <Field
            label="Filter matchup, team, or player"
            value={query}
            set={setQuery}
            placeholder="BOS, NYK, Tatum..."
          />
        </View>
      </Card>

      {!!error && <Callout tone="miss">{error}</Callout>}

      {selectedPlayer && (
        <PlayerProfile
          player={selectedPlayer}
          teamLabel={selectedTeam?.TEAM_ABBREVIATION}
          detail={detail}
          loading={busy === "player"}
          onPrefillProp={onPrefillProp}
          onAskPlayer={onAskPlayer}
        />
      )}

      {selectedTeam && (
        <Card>
          <View style={{ ...row, justifyContent: "space-between" }}>
            <T display bold size={19} color={colors.textPrimary}>
              {selectedTeam.TEAM_NAME} Roster
            </T>
            <T display bold tabular size={13} color={colors.accent}>
              {selectedTeam.W}–{selectedTeam.L}
              {selectedTeam.PTS !== "—" ? ` · ${selectedTeam.PTS} PPG` : ""}
            </T>
          </View>
          {busy === "roster" && (
            <Callout tone="push">Loading {season} roster stats…</Callout>
          )}
          <View style={{ gap: 8 }}>
            {rosterList.map((p) => {
              const active = selectedPlayer?.PLAYER_ID === p.PLAYER_ID;
              return (
                <Pressable
                  key={p.PLAYER_ID}
                  accessibilityRole="button"
                  onPress={() => selectPlayer(p)}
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
                    gap: 8,
                    opacity: pressed ? 0.82 : 1,
                  })}
                >
                  <View style={{ flex: 1 }}>
                    <T
                      display
                      bold
                      size={16}
                      color={active ? colors.accent : colors.textPrimary}
                    >
                      {p.PLAYER_NAME}
                    </T>
                    <T size={11} tabular color={colors.textSecondary}>
                      {p.NUM ? `#${p.NUM} · ` : ""}
                      {p.POSITION || "NBA"} · {p.GP} GP · {p.MIN} MIN
                    </T>
                  </View>
                  <T display bold tabular size={14} color={colors.accent}>
                    {p.PTS}P · {p.REB}R · {p.AST}A
                  </T>
                  <ChevronRight
                    size={16}
                    color={active ? colors.accent : colors.textMuted}
                  />
                </Pressable>
              );
            })}
          </View>
        </Card>
      )}

      {view === "Schedule" && (
        <Card>
          <View style={{ ...row, justifyContent: "space-between" }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Calendar size={16} color={colors.accent} />
              <T display bold size={18} color={colors.textPrimary}>
                NBA Slate ({visibleGames.length})
              </T>
            </View>
            {!!scheduleDate && (
              <T display bold tabular size={12} color={colors.textSecondary}>
                {scheduleDate}
              </T>
            )}
          </View>
          {busy === "loading" && games.length === 0 && (
            <Callout tone="push">Fetching today’s NBA schedule…</Callout>
          )}
          {!busy && visibleGames.length === 0 && (
            <Callout tone="warn">
              No scheduled games found for this slate. Switch to Teams to browse
              all {season} rosters.
            </Callout>
          )}
          <View style={{ gap: 10 }}>
            {visibleGames.map((g) => {
              const isFinal = String(g.status || "")
                .toLowerCase()
                .includes("final");
              const hasScore = g.away.score > 0 || g.home.score > 0;
              return (
                <View
                  key={g.gameId || `${g.away.tricode}-${g.home.tricode}`}
                  style={{
                    backgroundColor: colors.surfaceElevated,
                    borderRadius: radii.tile,
                    borderWidth: 1,
                    borderColor: colors.borderSubtle,
                    padding: 12,
                    gap: 10,
                  }}
                >
                  <View style={{ ...row, justifyContent: "space-between" }}>
                    <T
                      display
                      bold
                      uppercase
                      size={11}
                      letterSpacing={0.7}
                      color={colors.textMuted}
                    >
                      {g.away.tricode} @ {g.home.tricode}
                    </T>
                    <Badge
                      label={formatTip(g.tipUtc, g.status)}
                      tone={isFinal ? "push" : "hit"}
                      style={{ paddingVertical: 3, paddingHorizontal: 8 }}
                    />
                  </View>

                  {[g.away, g.home].map((side, idx) => {
                    const selected =
                      selectedTeam?.TEAM_ABBREVIATION === side.tricode;
                    return (
                      <Pressable
                        key={side.tricode + idx}
                        accessibilityRole="button"
                        onPress={() => selectTeam(side)}
                        style={({ pressed }) => ({
                          minHeight: 44,
                          flexDirection: "row",
                          alignItems: "center",
                          justifyContent: "space-between",
                          backgroundColor: selected
                            ? colors.accentMuted
                            : colors.surface,
                          borderRadius: radii.stripCell,
                          borderWidth: selected ? 1.5 : 1,
                          borderColor: selected
                            ? colors.accent
                            : colors.borderSubtle,
                          paddingHorizontal: 10,
                          paddingVertical: 8,
                          gap: 8,
                          opacity: pressed ? 0.82 : 1,
                        })}
                      >
                        <View
                          style={{
                            minWidth: 42,
                            alignItems: "center",
                            backgroundColor: colors.surfaceElevated,
                            borderRadius: 6,
                            paddingVertical: 3,
                            paddingHorizontal: 6,
                          }}
                        >
                          <T display bold size={13} color={colors.accent}>
                            {side.tricode}
                          </T>
                        </View>
                        <View style={{ flex: 1 }}>
                          <T display bold size={15} color={colors.textPrimary}>
                            {side.name}
                          </T>
                          <T size={11} tabular color={colors.textSecondary}>
                            {idx === 0 ? "Away" : "Home"} · {side.wins}–
                            {side.losses}
                          </T>
                        </View>
                        {hasScore && (
                          <T display bold tabular size={18} color={colors.textPrimary}>
                            {side.score}
                          </T>
                        )}
                        <ChevronRight size={16} color={colors.textMuted} />
                      </Pressable>
                    );
                  })}
                </View>
              );
            })}
          </View>
        </Card>
      )}

      {view === "Teams" && (
        <Card>
          <T display bold size={18} color={colors.textPrimary}>
            NBA Teams · {season} ({visibleTeams.length})
          </T>
          {busy === "loading" && teams.length === 0 && (
            <Callout tone="push">Fetching {season} NBA team averages…</Callout>
          )}
          <View style={{ gap: 8 }}>
            {visibleTeams.map((t) => {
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
                  <View
                    style={{
                      minWidth: 44,
                      backgroundColor: colors.surface,
                      borderRadius: radii.stripCell,
                      borderWidth: 1,
                      borderColor: colors.borderSubtle,
                      alignItems: "center",
                      paddingVertical: 5,
                      paddingHorizontal: 6,
                    }}
                  >
                    <T display bold size={14} color={colors.accent}>
                      {t.TEAM_ABBREVIATION}
                    </T>
                  </View>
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
            })}
          </View>
        </Card>
      )}
    </>
  );
}

import React, { useState } from "react";
import { View, Pressable } from "react-native";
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
  spacing,
  statusStyles,
} from "./ui";
import { apiBase } from "./api";

const base = apiBase(process.env.EXPO_PUBLIC_API_URL);
const hosted = base.startsWith("https://");
const pct = (v) =>
  v === undefined || v === null ? "—" : `${(Number(v) * 100).toFixed(1)}%`;

export default function Stats({
  code: sharedCode,
  setCode: setSharedCode,
  onPrefillProp,
  onAskPlayer,
}) {
  const [localCode, setLocalCode] = useState("");
  const code = sharedCode !== undefined ? sharedCode : localCode;
  const setCode = setSharedCode || setLocalCode;

  const [season, setSeason] = useState("2025-26");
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
          Authorization: "Bearer " + code.trim(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Request rejected. Check API settings.");
      }
      return data;
    } finally {
      clearTimeout(timer);
    }
  }

  async function loadTeams() {
    setBusy("teams");
    setError("");
    setSelectedPlayer(null);
    setDetail(null);
    try {
      const data = await post("teams", { season });
      setTeams(data.teams || []);
      setPlayers([]);
      setSelectedTeam(null);
    } catch (e) {
      setError(
        e.message || "Unable to load NBA teams. Check service and access code.",
      );
    } finally {
      setBusy("");
    }
  }

  async function selectTeam(team) {
    setSelectedTeam(team);
    setSelectedPlayer(null);
    setDetail(null);
    setBusy("roster");
    setError("");
    try {
      const data = await post("roster", { team_id: team.TEAM_ID, season });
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
        season,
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
        <T
          display
          bold
          uppercase
          size={12}
          letterSpacing={1}
          color={colors.accent}
        >
          Live NBA Stats · nba_api ({hosted ? "Hosted" : "Local Bridge"})
        </T>
        <T display bold size={22} color={colors.textPrimary}>
          Teams & Player Explorer
        </T>
        <T size={13} color={colors.textSecondary}>
          Tap any NBA team to inspect its roster, then tap any player for full
          season splits and Last 7 game logs.
        </T>
        <Choice
          items={["2025-26", "2024-25"]}
          value={season}
          set={(s) => {
            setSeason(s);
            setTeams([]);
            setPlayers([]);
            setSelectedTeam(null);
            setSelectedPlayer(null);
            setDetail(null);
          }}
        />
        <View style={row}>
          <Field
            label={hosted ? "Access token" : "Pairing code"}
            value={code}
            set={setCode}
            secureTextEntry
            autoCapitalize="none"
            placeholder="Paste token"
          />
          <Field
            label="Filter team or player"
            value={query}
            set={setQuery}
            placeholder="BOS, Tatum, PG..."
          />
        </View>
        <Button primary pill disabled={!!busy} onPress={loadTeams}>
          {busy === "teams" ? "Loading NBA Teams…" : "Load NBA Teams"}
        </Button>
      </Card>

      {!!error && <Callout tone="miss">{error}</Callout>}

      {selectedPlayer && (
        <Card variant="ranked">
          <View
            style={{
              ...row,
              justifyContent: "space-between",
              flexWrap: "nowrap",
            }}
          >
            <View style={{ flex: 1, gap: 2 }}>
              <T
                display
                bold
                uppercase
                size={12}
                letterSpacing={0.6}
                color={colors.accent}
              >
                {selectedTeam?.TEAM_ABBREVIATION || "NBA"}
                {selectedPlayer.NUM ? ` · #${selectedPlayer.NUM}` : ""}
                {selectedPlayer.POSITION ? ` · ${selectedPlayer.POSITION}` : ""}
              </T>
              <T display bold size={22} color={colors.textPrimary}>
                {selectedPlayer.PLAYER_NAME}
              </T>
            </View>
            <Badge
              label={`${selectedPlayer.GP} GP`}
              sublabel={`${selectedPlayer.MIN} MIN`}
              tone="hit"
            />
          </View>

          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {[
              ["PTS", selectedPlayer.PTS],
              ["REB", selectedPlayer.REB],
              ["AST", selectedPlayer.AST],
              ["FGA", selectedPlayer.FGA ?? "—"],
              ["FG%", pct(selectedPlayer.FG_PCT)],
              ["3P%", pct(selectedPlayer.FG3_PCT)],
              ["FT%", pct(selectedPlayer.FT_PCT)],
              ["STL", selectedPlayer.STL ?? "—"],
              ["BLK", selectedPlayer.BLK ?? "—"],
              ["TOV", selectedPlayer.TOV ?? "—"],
              ["+/-", selectedPlayer.PLUS_MINUS ?? "—"],
            ].map(([k, v]) => (
              <View
                key={k}
                style={{
                  minWidth: 68,
                  flexGrow: 1,
                  backgroundColor: colors.surfaceElevated,
                  borderRadius: radii.stripCell,
                  borderWidth: 1,
                  borderColor: colors.borderSubtle,
                  alignItems: "center",
                  paddingVertical: 7,
                  paddingHorizontal: 6,
                }}
              >
                <T
                  display
                  uppercase
                  weight="600"
                  size={10}
                  letterSpacing={0.7}
                  color={colors.textMuted}
                >
                  {k}
                </T>
                <T display bold tabular size={15} color={colors.textPrimary}>
                  {v}
                </T>
              </View>
            ))}
          </View>

          {busy === "player" && (
            <Callout tone="push">Loading Last 7 game log…</Callout>
          )}

          {detail && (
            <>
              <View style={{ ...row, justifyContent: "space-between" }}>
                <T
                  display
                  uppercase
                  weight="600"
                  size={11}
                  letterSpacing={0.8}
                  color={colors.textSecondary}
                >
                  Last 7 Games · Oldest to latest
                </T>
                <T display bold tabular size={12} color={colors.accent}>
                  L7 AVG {detail.l7_avg.PTS} PTS · {detail.l7_avg.REB} REB ·{" "}
                  {detail.l7_avg.AST} AST · {detail.l7_avg.FGA} FGA
                </T>
              </View>
              <View style={{ gap: 6 }}>
                {detail.games.map((g, i) => {
                  const win = g.WL === "W";
                  const preset = win ? statusStyles.hit : statusStyles.miss;
                  return (
                    <View
                      key={i}
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        justifyContent: "space-between",
                        backgroundColor: colors.surfaceElevated,
                        borderRadius: radii.stripCell,
                        borderWidth: 1,
                        borderColor: colors.borderSubtle,
                        paddingHorizontal: 10,
                        paddingVertical: 8,
                        gap: 8,
                      }}
                    >
                      <View style={{ flex: 1 }}>
                        <T display bold size={13} color={colors.textPrimary}>
                          {g.MATCHUP}
                        </T>
                        <T size={11} tabular color={colors.textMuted}>
                          {g.GAME_DATE} · {g.MIN} MIN
                        </T>
                      </View>
                      <View
                        style={{
                          backgroundColor: preset.backgroundColor,
                          borderColor: preset.borderColor,
                          borderWidth: 1,
                          borderRadius: 6,
                          paddingHorizontal: 7,
                          paddingVertical: 2,
                        }}
                      >
                        <T display bold size={11} color={preset.color}>
                          {g.WL}
                        </T>
                      </View>
                      <T
                        display
                        bold
                        tabular
                        size={13}
                        color={colors.textPrimary}
                      >
                        {g.PTS}P · {g.REB}R · {g.AST}A · {g.FGA} FGA
                      </T>
                    </View>
                  );
                })}
              </View>
            </>
          )}

          <View style={row}>
            {onPrefillProp && detail && detail.games.length === 7 && (
              <Button
                primary
                pill
                onPress={() =>
                  onPrefillProp({
                    player: selectedPlayer.PLAYER_NAME,
                    team: selectedTeam?.TEAM_ABBREVIATION || "",
                    position: (selectedPlayer.POSITION || "G").split("-")[0],
                    games: detail.games.map((g) => g.PTS).join(", "),
                    volume: String(detail.l7_avg.FGA ?? ""),
                  })
                }
              >
                Send L7 to PickLab
              </Button>
            )}
            {onAskPlayer && (
              <Button
                pill
                onPress={() =>
                  onAskPlayer({
                    label: `${selectedPlayer.PLAYER_NAME} (${selectedTeam?.TEAM_ABBREVIATION || "NBA"})`,
                    data: {
                      team: selectedTeam,
                      player: selectedPlayer,
                      l7: detail,
                    },
                  })
                }
              >
                Ask DeepSeek AI
              </Button>
            )}
          </View>
        </Card>
      )}

      {selectedTeam && (
        <Card>
          <View style={{ ...row, justifyContent: "space-between" }}>
            <T display bold size={19} color={colors.textPrimary}>
              {selectedTeam.TEAM_NAME} Roster
            </T>
            <T display bold tabular size={13} color={colors.accent}>
              {selectedTeam.W}–{selectedTeam.L} · {selectedTeam.PTS} PPG
            </T>
          </View>
          {busy === "roster" && (
            <Callout tone="push">Loading roster stats…</Callout>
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
                </Pressable>
              );
            })}
          </View>
        </Card>
      )}

      {teams.length > 0 && (
        <Card>
          <T display bold size={18} color={colors.textPrimary}>
            NBA Teams ({visibleTeams.length})
          </T>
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
                </Pressable>
              );
            })}
          </View>
        </Card>
      )}
    </>
  );
}

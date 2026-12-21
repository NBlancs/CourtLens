import React, { useState } from "react";
import { View, Pressable } from "react-native";
import {
  T,
  Card,
  Field,
  Button,
  Choice,
  Callout,
  row,
  colors,
  radii,
} from "./ui";
import { apiBase } from "./api";
import PlayerProfile from "./PlayerProfile";

const base = apiBase(process.env.EXPO_PUBLIC_API_URL);
const hosted = base.startsWith("https://");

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
          Tap any NBA team to inspect its roster, then tap any player for all
          season averages, L7 averages, and recent game box scores.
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

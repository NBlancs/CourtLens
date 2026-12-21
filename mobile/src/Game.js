import React, { useState } from "react";
import { View, Pressable } from "react-native";
import {
  T,
  Card,
  Field,
  Button,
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

export default function Game({ code: sharedCode, setCode: setSharedCode, onAskPlayer }) {
  const [inputs, set] = useState({
    home: "",
    away: "",
    season: "2025-26",
    tip: "",
    code: "",
  });
  const code = sharedCode !== undefined ? sharedCode : inputs.code;
  const setCode = setSharedCode || ((v) => set((prev) => ({ ...prev, code: v })));

  const [stats, load] = useState(null),
    [report, review] = useState(null),
    [forecast, show] = useState(null);
  const [selectedPlayer, setSelectedPlayer] = useState(null);
  const [playerDetail, setPlayerDetail] = useState(null);
  const [busy, wait] = useState(""),
    [error, fail] = useState("");

  async function run(action, mode) {
    wait(action);
    fail("");
    show(null);
    if (action !== "forecast") review(null);
    if (action === "stats") {
      load(null);
      setSelectedPlayer(null);
      setPlayerDetail(null);
    }
    const { code: _ignored, ...game } = inputs;
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 85000);
    try {
      const response = await fetch(base + "/" + action, {
        method: "POST",
        signal: abort.signal,
        headers: {
          Authorization: "Bearer " + code.trim(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify(
          action === "stats"
            ? game
            : {
                id: stats.id,
                mode,
                review: mode === "reviewed" ? report.review : undefined,
              },
        ),
      });
      const data = await response.json();
      if (!response.ok)
        fail(data.error || "Request rejected. Check API settings.");
      else ({ stats: load, report: review, forecast: show })[action](data);
    } catch {
      fail(
        "Service unavailable or timed out. Check the API address and connection.",
      );
    } finally {
      clearTimeout(timer);
      wait("");
    }
  }

  async function openPlayer(team, player) {
    if (selectedPlayer?.PLAYER_ID === player.PLAYER_ID) {
      setSelectedPlayer(null);
      setPlayerDetail(null);
      return;
    }
    setSelectedPlayer({ ...player, teamName: team.TEAM_NAME });
    setPlayerDetail(null);
    wait("player");
    fail("");
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 30000);
    try {
      const response = await fetch(base + "/player", {
        method: "POST",
        signal: abort.signal,
        headers: {
          Authorization: "Bearer " + code.trim(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          player_id: player.PLAYER_ID,
          season: inputs.season,
        }),
      });
      const data = await response.json();
      if (!response.ok)
        fail(data.error || "Unable to load player game logs.");
      else setPlayerDetail(data);
    } catch {
      fail("Unable to load player game logs.");
    } finally {
      clearTimeout(timer);
      wait("");
    }
  }

  function field(k, label, placeholder) {
    const val = k === "code" ? code : inputs[k];
    return (
      <Field
        label={label}
        value={val}
        placeholder={placeholder}
        editable={!busy}
        secureTextEntry={k === "code"}
        autoCapitalize="none"
        set={(v) => {
          if (k === "code") {
            setCode(v);
            return;
          }
          set({
            ...inputs,
            [k]: ["home", "away"].includes(k) ? v.toUpperCase() : v,
          });
          load(null);
          review(null);
          show(null);
          setSelectedPlayer(null);
          setPlayerDetail(null);
          fail("");
        }}
      />
    );
  }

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
          {hosted ? "Hosted API · Vercel + Neon" : "Local Python Bridge"}
        </T>
        <T display bold size={22} color={colors.textPrimary}>
          Pregame matchup
        </T>
        <T size={13} color={colors.textSecondary}>
          Regular season · Next 48 hours · Official team abbreviations
        </T>
        <View style={row}>
          {field("home", "Home", "BOS")}
          {field("away", "Away", "NYK")}
        </View>
        <View style={row}>
          {field("season", "Season")}
          {field("code", hosted ? "Access token" : "Pairing code")}
        </View>
        <View style={row}>
          {field("tip", "Tip with UTC offset", "2026-12-22T19:30:00-05:00")}
        </View>
        <Button primary pill disabled={!!busy} onPress={() => run("stats")}>
          Load NBA stats
        </Button>
      </Card>

      {stats && (
        <>
          <Card>
            <T
              display
              bold
              uppercase
              size={14}
              letterSpacing={0.6}
              color={colors.textPrimary}
              tabular
            >
              Season averages · {stats.received}
            </T>
            <T size={12} color={colors.textSecondary}>
              Tap any player row to expand full shooting splits and Last 7 logs.
            </T>
            {stats.data.map(({ team: t, players }) => (
              <View
                key={t.TEAM_ID}
                style={{
                  gap: 6,
                  backgroundColor: colors.surfaceElevated,
                  borderRadius: radii.tile,
                  borderWidth: 1,
                  borderColor: colors.borderSubtle,
                  padding: 12,
                }}
              >
                <T display bold size={19} color={colors.textPrimary} tabular>
                  {t.TEAM_NAME} · {t.W}–{t.L}
                </T>
                <T
                  display
                  bold
                  tabular
                  size={13}
                  letterSpacing={0.4}
                  color={colors.accent}
                >
                  {t.GP} GP · {t.PTS} PTS · {t.REB} REB · {t.AST} AST · ±
                  {t.PLUS_MINUS}
                </T>
                <T
                  display
                  uppercase
                  weight="600"
                  size={11}
                  letterSpacing={0.7}
                  color={colors.textMuted}
                >
                  Player / GP · MIN · PTS · REB · AST
                </T>
                {players.map((p) => {
                  const expanded = selectedPlayer?.PLAYER_ID === p.PLAYER_ID;
                  return (
                    <View key={p.PLAYER_ID} style={{ gap: 6 }}>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => openPlayer(t, p)}
                        style={({ pressed }) => ({
                          minHeight: 44,
                          justifyContent: "center",
                          borderRadius: radii.stripCell,
                          paddingHorizontal: 8,
                          paddingVertical: 6,
                          backgroundColor: expanded
                            ? colors.accentMuted
                            : colors.surface,
                          borderWidth: 1,
                          borderColor: expanded
                            ? colors.accent
                            : colors.borderSubtle,
                          opacity: pressed ? 0.82 : 1,
                        })}
                      >
                        <T
                          size={13}
                          tabular
                          color={expanded ? colors.accent : colors.textPrimary}
                        >
                          {p.PLAYER_NAME} / {p.GP} · {p.MIN} · {p.PTS} ·{" "}
                          {p.REB} · {p.AST}
                        </T>
                      </Pressable>
                      {expanded && (
                        <View
                          style={{
                            gap: 8,
                            backgroundColor: colors.surface,
                            borderRadius: radii.stripCell,
                            borderWidth: 1,
                            borderColor: colors.borderAccent,
                            padding: 10,
                          }}
                        >
                          <T size={12} tabular color={colors.textSecondary}>
                            FGA {p.FGA ?? "—"} · FG {pct(p.FG_PCT)} · 3P{" "}
                            {pct(p.FG3_PCT)} · FT {pct(p.FT_PCT)} · STL{" "}
                            {p.STL ?? "—"} · BLK {p.BLK ?? "—"} · TOV{" "}
                            {p.TOV ?? "—"} · +/- {p.PLUS_MINUS ?? "—"}
                          </T>
                          {playerDetail &&
                            playerDetail.games.map((g, gi) => {
                              const preset =
                                g.WL === "W"
                                  ? statusStyles.hit
                                  : statusStyles.miss;
                              return (
                                <View
                                  key={gi}
                                  style={{
                                    flexDirection: "row",
                                    justifyContent: "space-between",
                                    alignItems: "center",
                                  }}
                                >
                                  <T
                                    size={12}
                                    tabular
                                    color={colors.textSecondary}
                                  >
                                    {g.GAME_DATE} · {g.MATCHUP}
                                  </T>
                                  <T size={12} tabular color={preset.color}>
                                    {g.WL} {g.PTS}P / {g.REB}R / {g.AST}A
                                  </T>
                                </View>
                              );
                            })}
                          {onAskPlayer && (
                            <Button
                              pill
                              onPress={() =>
                                onAskPlayer({
                                  label: `${p.PLAYER_NAME} (${t.TEAM_NAME})`,
                                  data: { team: t, player: p, l7: playerDetail },
                                })
                              }
                            >
                              Ask DeepSeek AI
                            </Button>
                          )}
                        </View>
                      )}
                    </View>
                  );
                })}
              </View>
            ))}
          </Card>

          <Card>
            <T display bold size={20} color={colors.textPrimary}>
              Availability & forecast
            </T>
            <T size={13} color={colors.textSecondary}>
              DeepSeek requests may incur charges. Check both lineups, official
              links and report times before approval.
            </T>
            <Button disabled={!!busy} onPress={() => run("report")}>
              Search NBA reports with DeepSeek
            </Button>

            {report && (
              <View
                style={{
                  gap: spacing.sm,
                  backgroundColor: colors.surfaceElevated,
                  borderRadius: radii.tile,
                  borderWidth: 1,
                  borderColor: colors.borderSubtle,
                  padding: 12,
                }}
              >
                <T selectable size={13} color={colors.textPrimary}>
                  {report.report}
                </T>
                <T size={12} tabular color={colors.textMuted}>
                  Retrieved {report.received}
                </T>
                <Button
                  disabled={!!busy}
                  primary
                  pill
                  onPress={() => run("forecast", "reviewed")}
                >
                  Approve report & estimate
                </Button>
              </View>
            )}

            <Button disabled={!!busy} onPress={() => run("forecast", "stats")}>
              Estimate with stats only
            </Button>

            {forecast && (
              <View
                style={{
                  gap: spacing.sm,
                  backgroundColor: colors.surfaceSlip,
                  borderRadius: radii.tile,
                  borderWidth: 1,
                  borderColor: colors.accentMuted,
                  padding: 12,
                }}
              >
                <View style={{ ...row, justifyContent: "space-between" }}>
                  <Badge
                    label="Experimental"
                    sublabel={forecast.mode}
                    tone="hit"
                  />
                  <T size={11} tabular color={colors.textMuted}>
                    {forecast.received}
                  </T>
                </View>
                <T size={14} tabular color={colors.textPrimary}>
                  {forecast.result}
                </T>
                <T size={12} color={colors.textSecondary}>
                  Uncalibrated estimate
                </T>
              </View>
            )}
          </Card>
        </>
      )}

      {!!busy && <Callout tone="push">Requesting {busy}…</Callout>}
      {!!error && <Callout tone="miss">{error}</Callout>}
    </>
  );
}

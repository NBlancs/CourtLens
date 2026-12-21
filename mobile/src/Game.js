import { Headshot, TeamLogo } from "./Media";
import { gameOptions } from "./gameOptions";
import React, { useState, useEffect } from "react";
import { View, Pressable } from "react-native";
import {
  Activity,
  CheckCircle2,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Search,
  Sparkles,
  Swords,
} from "lucide-react-native";
import {
  T,
  Card,
  Field,
  Button,
  Badge,
  Callout,
  row,
  useTheme,
  radii,
  spacing,
} from "./ui";
import { apiBase } from "./api";
import PlayerProfile from "./PlayerProfile";

export default function Game({ apiUrl, onAskPlayer }) {
  const { colors } = useTheme();
  const base = apiBase(apiUrl ?? process.env.EXPO_PUBLIC_API_URL);
  const hosted = base.startsWith("https://");

  const [inputs, set] = useState({
    home: "",
    away: "",
    season: "",
    tip: "",
  });

  const [stats, load] = useState(null),
    [report, review] = useState(null),
    [forecast, show] = useState(null);
  const [selectedPlayer, setSelectedPlayer] = useState(null);
  const [playerDetail, setPlayerDetail] = useState(null);
  const [busy, wait] = useState(""),
    [error, fail] = useState("");

  const [schedule, setSchedule] = useState(null);
  const [expanded, expand] = useState(false);
  const [refresh, retry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 35000);
    let current = true;
    setSchedule(null);
    fetch(base + "/schedule", {
      method: "POST", signal: controller.signal,
      headers: { "Content-Type": "application/json" }, body: "{}",
    }).then(async (response) => {
      if (!response.ok) throw Error();
      const data = await response.json();
      if (current) setSchedule(data.games || []);
    }).catch(() => {
      if (current) setSchedule([]);
    }).finally(() => clearTimeout(timer));
    return () => { current = false; controller.abort(); clearTimeout(timer); };
  }, [base, refresh]);
  const options = gameOptions(schedule);
  const selected = options.find((g) => g.tip === inputs.tip && g.home === inputs.home &&
    g.away === inputs.away && g.season === inputs.season);
  function chooseGame(game) {
    set(game);
    expand(false);
    load(null);
    review(null);
    show(null);
    setSelectedPlayer(null);
    setPlayerDetail(null);
    fail("");
  }
  function optionLabel(g) {
    return g.away + " @ " + g.home + " - " + new Date(g.tip).toLocaleString([], {
      month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
    });
  }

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
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 85000);
    try {
      const response = await fetch(base + "/" + action, {
        method: "POST",
        signal: abort.signal,
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(
          action === "stats"
            ? inputs
            : {
                id: stats.id,
                mode,
                review: mode === "reviewed" ? report.review : undefined,
              },
        ),
      });
      const raw = await response.text();
      let data = {};
      try {
        data = raw ? JSON.parse(raw) : {};
      } catch {
        data = { error: raw || "Unexpected response from server." };
      }
      if (!response.ok)
        fail(data.error || "Request rejected. Check backend server settings.");
      else ({ stats: load, report: review, forecast: show })[action](data);
    } catch {
      fail(
        "Service unavailable or timed out. Check the backend server address in Settings.",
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

  const handleAsk = onAskPlayer
    ? (ctx) => {
        const p = ctx?.data?.player;
        const l7 = ctx?.data?.l7?.l7_avg;
        const compact = p
          ? {
              label: ctx.label,
              data: {
                player: p.PLAYER_NAME,
                team: ctx.data.team,
                pos: p.POSITION,
                gp: p.GP,
                min: p.MIN,
                pts: p.PTS,
                reb: p.REB,
                ast: p.AST,
                l7_avg: l7,
              },
            }
          : ctx;
        onAskPlayer(compact);
      }
    : undefined;

  function field(k, label, placeholder) {
    return (
      <Field
        label={label}
        value={inputs[k]}
        placeholder={placeholder}
        editable={!busy}
        autoCapitalize="none"
        set={(v) => {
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
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Swords size={14} color={colors.accent} strokeWidth={2.2} />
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
        </View>
        <T display bold size={22} color={colors.textPrimary}>
          Pregame forecast lab
        </T>
        <T size={13} color={colors.textSecondary}>
          Regular season · Next 48 hours · Official team abbreviations
        </T>
        <Button icon={expanded ? ChevronUp : ChevronDown} disabled={!!busy}
          accessibilityState={{ expanded }} onPress={() => expand(!expanded)}>
          {selected ? optionLabel(selected) : "Choose an upcoming game"}
        </Button>
        {expanded && (
          <View style={{ gap: spacing.sm }}>
            <T size={12} color={colors.textSecondary}>
              {schedule === null ? "Loading schedule..." : options.length
                ? "Local tip times. Select a game to fill all four fields."
                : "No eligible games loaded. Retry or enter the game manually."}
            </T>
            {options.map((g) => (
              <Button key={g.tip + g.home + g.away} active={selected === g}
                disabled={!!busy} onPress={() => chooseGame(g)}>
                {optionLabel(g)}
              </Button>
            ))}
            {schedule !== null && <Button disabled={!!busy} onPress={() => retry(refresh + 1)}>Refresh schedule</Button>}
          </View>
        )}
        <View style={row}>
          {field("home", "Home", "BOS")}
          {field("away", "Away", "NYK")}
        </View>
        {!!(inputs.away.trim() || inputs.home.trim()) && (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <TeamLogo team={inputs.away} size={26} optional />
            <T display bold size={13} color={colors.textSecondary}>
              {(inputs.away || "AWAY").toUpperCase()} @{" "}
              {(inputs.home || "HOME").toUpperCase()}
            </T>
            <TeamLogo team={inputs.home} size={26} optional />
          </View>
        )}
        <View style={row}>{field("season", "Season", "2026-27")}</View>
        <View style={row}>
          {field("tip", "Tip with UTC offset", "2026-12-22T19:30:00-05:00")}
        </View>
        <Button
          primary
          pill
          icon={Activity}
          disabled={!!busy}
          onPress={() => run("stats")}
        >
          Load NBA stats
        </Button>
      </Card>

      {stats && (
        <>
          {selectedPlayer && (
            <PlayerProfile
              player={selectedPlayer}
              teamLabel={selectedPlayer.teamName}
              detail={playerDetail}
              loading={busy === "player"}
              onAskPlayer={handleAsk}
            />
          )}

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
              Tap any player row to view all season averages, L7 averages, and
              recent games above.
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
                <View style={{ ...row, flexWrap: "nowrap" }}>
                  <TeamLogo team={t} />
                  <T style={{ flex: 1 }} display bold size={19} color={colors.textPrimary} tabular>
                    {t.TEAM_NAME} · {t.W}–{t.L}
                  </T>
                </View>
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
                    <Pressable
                      key={p.PLAYER_ID}
                      accessibilityRole="button"
                      onPress={() => openPlayer(t, p)}
                      style={({ pressed }) => ({
                        minHeight: 44,
                        flexDirection: "row",
                        gap: spacing.sm,
                        alignItems: "center",
                        justifyContent: "space-between",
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
                      <Headshot player={p} size={32} />
                      <T
                        size={13}
                        tabular
                        color={expanded ? colors.accent : colors.textPrimary}
                        style={{ flex: 1 }}
                      >
                        {p.PLAYER_NAME} / {p.GP} · {p.MIN} · {p.PTS} · {p.REB} ·{" "}
                        {p.AST}
                      </T>
                      <ChevronRight
                        size={15}
                        color={expanded ? colors.accent : colors.textMuted}
                      />
                    </Pressable>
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
            <Button
              icon={Search}
              disabled={!!busy}
              onPress={() => run("report")}
            >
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
                  icon={CheckCircle2}
                  onPress={() => run("forecast", "reviewed")}
                >
                  Approve report & estimate
                </Button>
              </View>
            )}

            <Button
              icon={Sparkles}
              disabled={!!busy}
              onPress={() => run("forecast", "stats")}
            >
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

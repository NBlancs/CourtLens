import { Headshot, TeamLogo } from "./Media";
import React, { useState } from "react";
import { View, Pressable } from "react-native";
import {
  ArrowLeft,
  ChevronRight,
  MapPin,
  Sparkles,
  Trophy,
  Users,
} from "lucide-react-native";
import {
  T,
  Card,
  Choice,
  Badge,
  AvailabilityNote,
  PlayerStatus,
  Button,
  Callout,
  row,
  useTheme,
  radii,
  spacing,
} from "./ui";
import PlayerProfile from "./PlayerProfile";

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

export default function MatchupView({
  game,
  matchup,
  loading,
  error,
  onClose,
  selectedPlayer,
  onSelectPlayer,
  detail,
  loadingPlayer,
  onPrefillProp,
  onAskPlayer,
}) {
  const { colors } = useTheme();
  const [sideTab, setSideTab] = useState("Away");
  const awayTeam = matchup?.away?.team || game?.away;
  const homeTeam = matchup?.home?.team || game?.home;
  const awayCode = awayTeam?.TEAM_ABBREVIATION || awayTeam?.tricode || "AWAY";
  const homeCode = homeTeam?.TEAM_ABBREVIATION || homeTeam?.tricode || "HOME";
  const activeLabel = sideTab === "Away" ? awayCode : homeCode;
  const activePlayers =
    sideTab === "Away"
      ? matchup?.away?.players || []
      : matchup?.home?.players || [];
  const pred = matchup?.prediction;

  const marginLabel = pred
    ? pred.marginEstimate > 0
      ? `${homeCode} +${pred.marginEstimate}`
      : pred.marginEstimate < 0
        ? `${awayCode} +${Math.abs(pred.marginEstimate)}`
        : "Even"
    : "";

  return (
    <>
      <Card variant="hero">
        <View style={{ ...row, justifyContent: "space-between" }}>
          <Button
            pill
            icon={ArrowLeft}
            onPress={onClose}
            style={{ minHeight: 38, paddingVertical: 6, paddingHorizontal: 12 }}
          >
            Upcoming
          </Button>
          <Badge
            label={formatTip(game?.tipUtc, game?.status)}
            tone="hit"
            style={{ paddingVertical: 4 }}
          />
        </View>

        <View style={row}>
          <TeamLogo team={awayTeam} />
          <T display weight="800" size={24} color={colors.textPrimary}>
            {awayCode} @ {homeCode}
          </T>
          <TeamLogo team={homeTeam} />
        </View>
        <T size={13} tabular color={colors.textSecondary}>
          {awayTeam?.TEAM_NAME || game?.away?.name} ({awayTeam?.W ?? game?.away?.wins ?? 0}–
          {awayTeam?.L ?? game?.away?.losses ?? 0}) at{" "}
          {homeTeam?.TEAM_NAME || game?.home?.name} ({homeTeam?.W ?? game?.home?.wins ?? 0}–
          {homeTeam?.L ?? game?.home?.losses ?? 0})
        </T>
        {!!game?.arena && (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <MapPin size={13} color={colors.accent} />
            <T size={12} color={colors.textSecondary}>
              {game.arena}
            </T>
          </View>
        )}
      </Card>

      {loading && <Callout tone="push">Checking both rosters and NBA injury reports…</Callout>}
      {!!error && <Callout tone="miss">{error}</Callout>}

      {pred && (
        <Card variant="ranked">
          <AvailabilityNote report={matchup.availability} home={homeCode} prediction={pred} />
          <View style={{ ...row, justifyContent: "space-between" }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Trophy size={16} color={colors.accent} strokeWidth={2.2} />
              <T
                display
                bold
                uppercase
                size={12}
                letterSpacing={0.8}
                color={colors.accent}
              >
                Match Winner Projection
              </T>
            </View>
            <Badge
              label={pred.confidence}
              sublabel={marginLabel}
              tone={pred.confidence === "Toss-Up" ? "warn" : "hit"}
            />
          </View>

          <View
            style={{
              backgroundColor: colors.surfaceElevated,
              borderRadius: radii.tile,
              borderWidth: 1,
              borderColor: colors.borderAccent,
              padding: 12,
              gap: 10,
            }}
          >
            <View style={{ ...row, justifyContent: "space-between", flexWrap: "nowrap" }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1 }}>
                <TeamLogo team={pred.predictedWinner} size={38} />
                <View style={{ flex: 1 }}>
                  <T
                    display
                    uppercase
                    weight="600"
                    size={11}
                    letterSpacing={0.7}
                    color={colors.textSecondary}
                  >
                    Projected Winner
                  </T>
                  <T display weight="800" size={22} color={colors.accent}>
                    {pred.predictedWinner.tricode} · {pred.predictedWinner.name}
                  </T>
                </View>
              </View>
              <T display bold tabular size={20} color={colors.textPrimary}>
                {pred.predictedWinner.side === "home"
                  ? pred.homeEdgePct
                  : pred.awayEdgePct}
                %
              </T>
            </View>

            <View style={{ gap: 4 }}>
              <View style={{ ...row, justifyContent: "space-between" }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                  <TeamLogo team={awayTeam} size={16} />
                  <T display bold tabular size={12} color={colors.textSecondary}>
                    {awayCode} {pred.awayEdgePct}%
                  </T>
                </View>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                  <T display bold tabular size={12} color={colors.accent}>
                    {homeCode} {pred.homeEdgePct}%
                  </T>
                  <TeamLogo team={homeTeam} size={16} />
                </View>
              </View>
              <View
                style={{
                  height: 8,
                  borderRadius: radii.pill,
                  backgroundColor: colors.surface,
                  borderWidth: 1,
                  borderColor: colors.borderSubtle,
                  overflow: "hidden",
                  flexDirection: "row",
                }}
              >
                <View
                  style={{
                    flex: pred.awayEdgePct,
                    backgroundColor:
                      pred.predictedWinner.side === "away"
                        ? colors.accent
                        : colors.textMuted,
                  }}
                />
                <View
                  style={{
                    flex: pred.homeEdgePct,
                    backgroundColor:
                      pred.predictedWinner.side === "home"
                        ? colors.accent
                        : colors.accentMuted,
                  }}
                />
              </View>
            </View>
          </View>

          <T
            display
            bold
            uppercase
            size={12}
            letterSpacing={0.8}
            color={colors.textSecondary}
          >
            Criteria & Methodology
          </T>
          <View style={{ gap: 8 }}>
            {(pred.criteria || []).map((c) => (
              <View
                key={c.name}
                style={{
                  backgroundColor: colors.surfaceElevated,
                  borderRadius: radii.tile,
                  borderWidth: 1,
                  borderColor: colors.borderSubtle,
                  padding: 10,
                  gap: 4,
                }}
              >
                <View style={{ ...row, justifyContent: "space-between" }}>
                  <T display bold size={14} color={colors.textPrimary}>
                    {c.name} ({c.weight}%)
                  </T>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    {c.favored !== "even" && (
                      <TeamLogo
                        team={c.favored === "home" ? homeTeam : awayTeam}
                        size={16}
                        optional
                      />
                    )}
                    <Badge
                      label={
                        c.favored === "home"
                          ? `${homeCode} edge`
                          : c.favored === "away"
                            ? `${awayCode} edge`
                            : "Even"
                      }
                      tone={c.favored === "even" ? "push" : "hit"}
                      style={{ paddingVertical: 2, paddingHorizontal: 8 }}
                    />
                  </View>
                </View>
                <T size={12} tabular color={colors.accent}>
                  {awayCode}: {c.awayValue} vs {homeCode}: {c.homeValue}
                </T>
                <T size={12} color={colors.textSecondary}>
                  {c.summary}
                </T>
              </View>
            ))}
          </View>

          <T size={12} color={colors.textSecondary}>
            {pred.methodology}
          </T>

          {onAskPlayer && (
            <Button
              pill
              icon={Sparkles}
              onPress={() =>
                onAskPlayer({
                  label: `${awayCode} @ ${homeCode} Matchup`,
                  data: {
                    matchup: `${awayCode} @ ${homeCode}`,
                    awayTeam: awayCode,
                    homeTeam: homeCode,
                    tipUtc: game?.tipUtc,
                    winner: pred.predictedWinner,
                    reports: matchup.availability || "Unknown",
                    out: [...matchup.home.players, ...matchup.away.players]
                      .filter((p) => p.availability === "Out").map((p) => p.PLAYER_NAME),
                    homeEdgePct: pred.homeEdgePct,
                    awayEdgePct: pred.awayEdgePct,
                    marginEstimate: pred.marginEstimate,
                    awayTopPlayers: (matchup?.away?.players || [])
                      .filter((p) => p.availability !== "Out")
                      .slice(0, 6)
                      .map((p) => `${p.PLAYER_NAME} ${p.PTS}P/${p.REB}R/${p.AST}A`),
                    homeTopPlayers: (matchup?.home?.players || [])
                      .filter((p) => p.availability !== "Out")
                      .slice(0, 6)
                      .map((p) => `${p.PLAYER_NAME} ${p.PTS}P/${p.REB}R/${p.AST}A`),
                  },
                })
              }
            >
              Ask DeepSeek AI about this match
            </Button>
          )}
        </Card>
      )}

      {selectedPlayer && (
        <PlayerProfile
          player={selectedPlayer}
          teamLabel={activeLabel}
          detail={detail}
          loading={loadingPlayer}
          onPrefillProp={onPrefillProp}
          onAskPlayer={onAskPlayer}
        />
      )}

      {matchup && (
        <Card>
          <View style={{ ...row, justifyContent: "space-between" }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <TeamLogo
                team={sideTab === "Away" ? awayTeam : homeTeam}
                size={22}
              />
              <Users size={16} color={colors.accent} />
              <T display bold size={18} color={colors.textPrimary}>
                Players Playing ({activePlayers.length})
              </T>
            </View>
            <T size={11} color={colors.textSecondary}>
              Tap any player for full stats
            </T>
          </View>
          <Choice
            variant="segmented"
            items={[`${awayCode} (Away)`, `${homeCode} (Home)`]}
            value={
              sideTab === "Away" ? `${awayCode} (Away)` : `${homeCode} (Home)`
            }
            set={(v) => setSideTab(v.includes("(Away)") ? "Away" : "Home")}
          />
          <View style={{ gap: 8 }}>
            {activePlayers.map((p) => {
              const active = selectedPlayer?.PLAYER_ID === p.PLAYER_ID;
              return (
                <Pressable
                  key={p.PLAYER_ID}
                  accessibilityRole="button"
                  onPress={() => onSelectPlayer(p, activeLabel)}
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
                  <Headshot player={p} />
                  <View style={{ flex: 1 }}>
                    <T
                      display
                      bold
                      size={16}
                      color={active ? colors.accent : colors.textPrimary}
                    >
                      {p.PLAYER_NAME}
                    </T>
                    <PlayerStatus status={p.availability} />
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
    </>
  );
}

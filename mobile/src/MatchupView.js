import { Headshot, TeamLogo } from "./Media";
import React, { useState } from "react";
import { View } from "react-native";
import {
  ArrowLeft,
  MapPin,
  MessageSquare,
  Trophy,
  Users,
} from "lucide-react-native";
import {
  T,
  Card,
  Choice,
  Badge,
  AvailabilityNote,
  RosterRow,
  PlayerStatus,
  Button,
  Callout,
  row,
  useTheme,
  radii,
  spacing,
} from "./ui";
import { quarterProjections } from "./presentation";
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
  onBack,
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
  if (selectedPlayer)
    return (
      <PlayerProfile
        player={selectedPlayer}
        onBack={onBack}
        error={error}
        teamLabel={activeLabel}
        detail={detail}
        loading={loadingPlayer}
        onPrefillProp={onPrefillProp}
        onAskPlayer={onAskPlayer}
      />
    );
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
            style={{ minHeight: 44, paddingVertical: 6, paddingHorizontal: 12 }}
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
          {awayTeam?.TEAM_NAME || game?.away?.name} (
          {awayTeam?.W ?? game?.away?.wins ?? 0}–
          {awayTeam?.L ?? game?.away?.losses ?? 0}) at{" "}
          {homeTeam?.TEAM_NAME || game?.home?.name} (
          {homeTeam?.W ?? game?.home?.wins ?? 0}–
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

      {loading && (
        <Callout tone="push">
          Checking both rosters and NBA injury reports…
        </Callout>
      )}
      {!!error && <Callout tone="miss">{error}</Callout>}

      {pred && (
        <Card variant="ranked">
          <AvailabilityNote
            report={matchup.availability}
            home={homeCode}
            prediction={pred}
          />
          <View style={{ ...row, justifyContent: "space-between" }}>
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
            >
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
            <View
              style={{
                ...row,
                justifyContent: "space-between",
                flexWrap: "nowrap",
              }}
            >
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 10,
                  flex: 1,
                }}
              >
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
                <View
                  style={{ flexDirection: "row", alignItems: "center", gap: 5 }}
                >
                  <TeamLogo team={awayTeam} size={16} />
                  <T
                    display
                    bold
                    tabular
                    size={12}
                    color={colors.textSecondary}
                  >
                    {awayCode} {pred.awayEdgePct}%
                  </T>
                </View>
                <View
                  style={{ flexDirection: "row", alignItems: "center", gap: 5 }}
                >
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

          {(() => {
            const quarters = quarterProjections(matchup);
            if (quarters.length !== 4) return null;
            return (
              <View style={{ gap: spacing.sm }}>
                <T
                  display
                  bold
                  uppercase
                  size={12}
                  letterSpacing={0.8}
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
                      <TeamLogo team={q.predictedWinner} size={18} />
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
                <View style={{ gap: 6 }}>
                  {quarters.map((q) => {
                    const qMargin =
                      q.marginEstimate > 0
                        ? `${homeCode} +${q.marginEstimate}`
                        : q.marginEstimate < 0
                          ? `${awayCode} +${Math.abs(q.marginEstimate)}`
                          : "Even";
                    return (
                      <View
                        key={`${q.label}-row`}
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          gap: spacing.sm,
                          backgroundColor: colors.surfaceElevated,
                          borderRadius: radii.tile,
                          borderWidth: 1,
                          borderColor: colors.borderSubtle,
                          paddingHorizontal: 10,
                          paddingVertical: 8,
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
                          <T display bold size={13} color={colors.textPrimary}>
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
                          style={{ paddingVertical: 2, paddingHorizontal: 8 }}
                        />
                      </View>
                    );
                  })}
                </View>
              </View>
            );
          })()}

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
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 6,
                    }}
                  >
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
              icon={MessageSquare}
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
                      .filter((p) => p.availability === "Out")
                      .map((p) => p.PLAYER_NAME),
                    homeEdgePct: pred.homeEdgePct,
                    awayEdgePct: pred.awayEdgePct,
                    marginEstimate: pred.marginEstimate,
                    awayTopPlayers: (matchup?.away?.players || [])
                      .filter((p) => p.availability !== "Out")
                      .slice(0, 6)
                      .map(
                        (p) => `${p.PLAYER_NAME} ${p.PTS}P/${p.REB}R/${p.AST}A`,
                      ),
                    homeTopPlayers: (matchup?.home?.players || [])
                      .filter((p) => p.availability !== "Out")
                      .slice(0, 6)
                      .map(
                        (p) => `${p.PLAYER_NAME} ${p.PTS}P/${p.REB}R/${p.AST}A`,
                      ),
                  },
                })
              }
            >
              Ask DeepSeek AI about this match
            </Button>
          )}
        </Card>
      )}

      {matchup && (
        <Card>
          <View style={{ ...row, justifyContent: "space-between" }}>
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
            >
              <TeamLogo
                team={sideTab === "Away" ? awayTeam : homeTeam}
                size={22}
              />
              <Users size={16} color={colors.accent} />
              <T display bold size={18} color={colors.textPrimary}>
                Roster ({activePlayers.length})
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
          <View>
            <RosterRow />
            {activePlayers.map((p) => (
              <RosterRow
                key={p.PLAYER_ID}
                player={p}
                photo={<Headshot player={p} size={32} />}
                status={<PlayerStatus status={p.availability} />}
                onPress={() => onSelectPlayer(p, activeLabel)}
              />
            ))}
          </View>
        </Card>
      )}
    </>
  );
}

import { Headshot, TeamLogo } from "./Media";
import React, { useState } from "react";
import { View, Pressable, useWindowDimensions } from "react-native";
import { recentRows, gameLabel } from "./presentation";
import { ArrowLeft, ChevronDown, ChevronRight } from "lucide-react-native";
import {
  T,
  Card,
  Choice,
  PlayerStatus,
  Button,
  Callout,
  useTheme,
  radii,
  spacing,
} from "./ui";

const num = (v) => (v === undefined || v === null || v === "" ? "—" : v);
const pct = (v) =>
  v === undefined || v === null ? "—" : `${(Number(v) * 100).toFixed(1)}%`;

function StatSection({ title, items }) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <T
        display
        bold
        uppercase
        size={11}
        letterSpacing={0.8}
        color={colors.textSecondary}
      >
        {title}
      </T>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        {items.map(([labelText, value]) => (
          <View
            key={labelText}
            style={{
              minWidth: 66,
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
              {labelText}
            </T>
            <T display bold tabular size={15} color={colors.textPrimary}>
              {value}
            </T>
          </View>
        ))}
      </View>
    </View>
  );
}

export default function PlayerProfile({
  player,
  onBack,
  backLabel,
  error,
  teamLabel,
  detail,
  loading = false,
  onPrefillProp,
  onAskPlayer,
}) {
  const { colors, statusStyles } = useTheme();
  const [view, setView] = useState("Recent Games");
  const [open, setOpen] = useState(null);
  const { width, fontScale } = useWindowDimensions();
  const portraitSize = Math.min(190, Math.floor((width - 24) * 0.42));
  if (!player) return null;

  const bio = [
    player.HEIGHT,
    player.WEIGHT ? `${player.WEIGHT} lbs` : "",
    player.AGE ? `Age ${Math.round(Number(player.AGE))}` : "",
    player.EXP ? `${player.EXP} yr` : "",
    player.SCHOOL,
  ]
    .filter(Boolean)
    .join(" · ");

  const recentGames = recentRows(detail);
  const l7 = detail?.l7_avg;
  const name = player.PLAYER_NAME.trim().replace(" ", "\n");
  const compactName = name.length > 17 || width / fontScale < 350;
  const jersey = String(player.NUM ?? "");
  const columns = (values, i) => (
    <>
      {values.map((value, index) => (
        <View
          key={index}
          style={{
            flex: index === 0 ? 1.35 : 1,
            justifyContent: "center",
            backgroundColor:
              index === 2 && i != null ? colors.accentMuted : "transparent",
          }}
        >
          <T
            display
            uppercase
            tabular
            size={i == null ? 13 : 16}
            color={i == null ? colors.textSecondary : colors.textPrimary}
            style={{ textAlign: index < 2 ? "left" : "center" }}
          >
            {value}
          </T>
        </View>
      ))}
      <View style={{ width: 18, justifyContent: "center" }}>
        {i != null &&
          (open === i ? (
            <ChevronDown color={colors.textPrimary} size={16} />
          ) : (
            <ChevronRight color={colors.textPrimary} size={16} />
          ))}
      </View>
    </>
  );
  return (
    <View style={{ gap: spacing.sm }}>
      <View
        style={{
          backgroundColor: colors.banner,
          borderRadius: radii.tile,
          overflow: "hidden",
          minHeight: portraitSize + 32,
        }}
      >
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            bottom: 0,
            right: jersey ? 16 : 0,
            zIndex: 1,
          }}
        >
          <Headshot player={player} size={portraitSize} portrait />
        </View>
        {!!jersey && (
          <T
            display
            weight="800"
            tabular
            color={colors.bannerText}
            size={36}
            style={{ position: "absolute", right: 12, top: 44, zIndex: 2 }}
          >
            {jersey}
          </T>
        )}
        <View
          style={{
            width: "56%",
            paddingHorizontal: spacing.md,
            paddingBottom: spacing.md,
            zIndex: 2,
          }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back to roster"
            onPress={onBack}
            style={({ pressed }) => ({
              minHeight: 44,
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
              opacity: pressed ? 0.82 : 1,
            })}
          >
            <ArrowLeft size={20} color={colors.bannerText} />
            <T
              display
              uppercase
              size={16}
              color={colors.bannerText}
              style={{ flexShrink: 1 }}
            >
              {backLabel || teamLabel || "Roster"}
            </T>
          </Pressable>
          <T
            display
            uppercase
            weight="800"
            size={compactName ? 30 : 40}
            lineHeight={compactName ? 30 : 38}
            color={colors.bannerText}
          >
            {name}
          </T>
          <View style={{ flexDirection: "row", gap: 4, alignItems: "center" }}>
            <TeamLogo team={teamLabel} size={18} optional />
            <T
              display
              tabular
              color={colors.bannerText}
              size={16}
              style={{ flexShrink: 1 }}
            >
              {[teamLabel, jersey && "#" + jersey, player.POSITION]
                .filter(Boolean)
                .join(" · ")}
            </T>
          </View>
          <T display tabular size={15} color={colors.bannerText}>
            {num(player.GP)} GP · {num(player.MIN)} MIN
          </T>
        </View>
      </View>
      <PlayerStatus status={player.availability} />
      {!!error && <Callout tone="miss">{error}</Callout>}
      <Choice
        variant="segmented"
        items={["Season", "L7 Avg", "Recent Games"]}
        value={view}
        set={setView}
      />
      {view === "Season" && !!bio && <T color={colors.textSecondary}>{bio}</T>}

      {/* All Avg Stats */}
      {view === "Season" && (
        <View style={{ gap: spacing.md }}>
          <StatSection
            title="Core & Record"
            items={[
              ["GP", num(player.GP)],
              [
                "W-L",
                player.W !== undefined && player.L !== undefined
                  ? `${player.W}-${player.L}`
                  : "—",
              ],
              ["W%", pct(player.W_PCT)],
              ["MIN", num(player.MIN)],
              ["PTS", num(player.PTS)],
              ["REB", num(player.REB)],
              ["AST", num(player.AST)],
              ["+/-", num(player.PLUS_MINUS)],
            ]}
          />
          <StatSection
            title="Shooting Splits"
            items={[
              ["FGM", num(player.FGM)],
              ["FGA", num(player.FGA)],
              ["FG%", pct(player.FG_PCT)],
              ["3PM", num(player.FG3M)],
              ["3PA", num(player.FG3A)],
              ["3P%", pct(player.FG3_PCT)],
              ["FTM", num(player.FTM)],
              ["FTA", num(player.FTA)],
              ["FT%", pct(player.FT_PCT)],
            ]}
          />
          <StatSection
            title="Boards, Defense & Hustle"
            items={[
              ["OREB", num(player.OREB)],
              ["DREB", num(player.DREB)],
              ["STL", num(player.STL)],
              ["BLK", num(player.BLK)],
              ["BLKA", num(player.BLKA)],
              ["TOV", num(player.TOV)],
              ["PF", num(player.PF)],
              ["PFD", num(player.PFD)],
            ]}
          />
          <StatSection
            title="Fantasy & Milestones"
            items={[
              ["FANTASY", num(player.NBA_FANTASY_PTS)],
              ["DD2", num(player.DD2)],
              ["TD3", num(player.TD3)],
            ]}
          />
        </View>
      )}

      {view === "L7 Avg" && (
        <View style={{ gap: spacing.md }}>
          {loading && <Callout tone="push">Loading Last 7 averages…</Callout>}
          {!loading && !l7 && (
            <Callout tone="warn">No Last 7 game log data available.</Callout>
          )}
          {l7 && (
            <>
              <StatSection
                title="Last 7 Core Averages"
                items={[
                  ["MIN", num(l7.MIN)],
                  ["PTS", num(l7.PTS)],
                  ["REB", num(l7.REB)],
                  ["OREB", num(l7.OREB)],
                  ["DREB", num(l7.DREB)],
                  ["AST", num(l7.AST)],
                  ["STL", num(l7.STL)],
                  ["BLK", num(l7.BLK)],
                  ["TOV", num(l7.TOV)],
                  ["PF", num(l7.PF)],
                  ["+/-", num(l7.PLUS_MINUS)],
                ]}
              />
              <StatSection
                title="Last 7 Shooting Averages"
                items={[
                  ["FGM", num(l7.FGM)],
                  ["FGA", num(l7.FGA)],
                  ["FG%", pct(l7.FG_PCT)],
                  ["3PM", num(l7.FG3M)],
                  ["3PA", num(l7.FG3A)],
                  ["3P%", pct(l7.FG3_PCT)],
                  ["FTM", num(l7.FTM)],
                  ["FTA", num(l7.FTA)],
                  ["FT%", pct(l7.FT_PCT)],
                ]}
              />
            </>
          )}
        </View>
      )}

      {view === "Recent Games" && (
        <View style={{ gap: 8 }}>
          {loading && <Callout tone="push">Loading recent games…</Callout>}
          {!loading && !error && recentGames.length === 0 && (
            <Callout tone="warn">
              No recent games returned for this season.
            </Callout>
          )}
          {recentGames.length > 0 && (
            <View>
              <View
                style={{
                  flexDirection: "row",
                  paddingHorizontal: 8,
                  paddingVertical: 6,
                }}
              >
                {columns(["Date", "Opp", "PTS", "REB", "AST"])}
              </View>
              {recentGames.map((g, i) => (
                <View key={i}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ expanded: open === i }}
                    accessibilityLabel={
                      g.GAME_DATE +
                      " " +
                      g.MATCHUP +
                      ", " +
                      num(g.PTS) +
                      " points, " +
                      num(g.REB) +
                      " rebounds, " +
                      num(g.AST) +
                      " assists"
                    }
                    onPress={() => setOpen(open === i ? null : i)}
                    style={({ pressed }) => ({
                      flexDirection: "row",
                      minHeight: 44,
                      borderTopWidth: 1,
                      borderColor: colors.borderSubtle,
                      paddingHorizontal: 8,
                      backgroundColor: pressed
                        ? colors.surfaceElevated
                        : "transparent",
                    })}
                  >
                    {columns(
                      [...gameLabel(g), num(g.PTS), num(g.REB), num(g.AST)],
                      i,
                    )}
                  </Pressable>
                  {open === i && (
                    <Card>
                      <T bold tabular>
                        {g.MATCHUP} · {g.GAME_DATE} · {num(g.WL)}
                      </T>
                      <T tabular>
                        {num(g.MIN)} MIN · +/- {num(g.PLUS_MINUS)} ·{" "}
                        {num(g.OREB)} OREB · {num(g.DREB)} DREB
                      </T>
                      <T tabular>
                        {num(g.STL)} STL · {num(g.BLK)} BLK · {num(g.TOV)} TOV ·{" "}
                        {num(g.PF)} PF
                      </T>
                      <T tabular>
                        FG {num(g.FGM)}/{num(g.FGA)} ({pct(g.FG_PCT)}) · 3P{" "}
                        {num(g.FG3M)}/{num(g.FG3A)} ({pct(g.FG3_PCT)}) · FT{" "}
                        {num(g.FTM)}/{num(g.FTA)} ({pct(g.FT_PCT)})
                      </T>
                    </Card>
                  )}
                </View>
              ))}
            </View>
          )}
        </View>
      )}

      <View style={{ gap: 8 }}>
        {onPrefillProp && detail && detail.games?.length === 7 && (
          <Button
            prominent
            primary
            style={{ minHeight: 48 }}
            onPress={() =>
              onPrefillProp({
                player: player.PLAYER_NAME,
                team: teamLabel || "",
                position: (player.POSITION || "G").split("-")[0],
                games: detail.games.map((g) => g.PTS).join(", "),
                volume: String(detail.l7_avg?.FGA ?? ""),
              })
            }
          >
            Send L7 to PickLab
          </Button>
        )}
        {onAskPlayer && (
          <Button
            prominent
            style={{
              minHeight: 48,
              backgroundColor: colors.canvas,
              borderColor: colors.fieldEdge,
            }}
            onPress={() =>
              onAskPlayer({
                label: `${player.PLAYER_NAME} (${teamLabel || "NBA"})`,
                data: {
                  team: teamLabel,
                  player,
                  l7: detail,
                },
              })
            }
          >
            Ask DeepSeek AI
          </Button>
        )}
      </View>
    </View>
  );
}

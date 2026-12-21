import { Headshot, TeamLogo } from "./Media";
import React, { useState } from "react";
import { View } from "react-native";
import { ArrowUpRight, Sparkles } from "lucide-react-native";
import {
  T,
  Card,
  Choice,
  Badge,
  PlayerStatus,
  Button,
  Callout,
  row,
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
  teamLabel,
  detail,
  loading = false,
  onPrefillProp,
  onAskPlayer,
}) {
  const { colors, statusStyles } = useTheme();
  const [view, setView] = useState("All Avg Stats");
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

  const recentGames =
    detail?.recent_games?.length > 0
      ? detail.recent_games
      : detail?.games
        ? [...detail.games].reverse()
        : [];
  const l7 = detail?.l7_avg;

  return (
    <Card variant="ranked">
      <View
        style={{
          ...row,
          justifyContent: "space-between",
          flexWrap: "nowrap",
        }}
      >
        <Headshot player={player} size={56} />
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
            <TeamLogo team={teamLabel} size={18} />
            <T
              display
              bold
              uppercase
              size={12}
              letterSpacing={0.6}
              color={colors.accent}
            >
              {teamLabel || "NBA"}
              {player.NUM ? ` · #${player.NUM}` : ""}
              {player.POSITION ? ` · ${player.POSITION}` : ""}
            </T>
          </View>
          <T display bold size={22} color={colors.textPrimary}>
            {player.PLAYER_NAME}
          </T>
          <PlayerStatus status={player.availability} />
          {!!bio && (
            <T size={12} color={colors.textSecondary}>
              {bio}
            </T>
          )}
        </View>
        <Badge
          label={`${num(player.GP)} GP`}
          sublabel={`${num(player.MIN)} MIN`}
          tone="hit"
        />
      </View>

      <Choice
        variant="segmented"
        items={["All Avg Stats", "L7 Avg", "Recent Games"]}
        value={view}
        set={setView}
      />

      {view === "All Avg Stats" && (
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
          {!loading && recentGames.length === 0 && (
            <Callout tone="warn">No recent games returned for this season.</Callout>
          )}
          {recentGames.map((g, i) => {
            const win = g.WL === "W";
            const preset = win ? statusStyles.hit : statusStyles.miss;
            return (
              <View
                key={i}
                style={{
                  backgroundColor: colors.surfaceElevated,
                  borderRadius: radii.tile,
                  borderWidth: 1,
                  borderColor: colors.borderSubtle,
                  padding: 10,
                  gap: 6,
                }}
              >
                <View
                  style={{
                    flexDirection: "row",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 8,
                  }}
                >
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 8,
                      flex: 1,
                    }}
                  >
                    <TeamLogo
                      team={String(g.MATCHUP || "").trim().split(/\s+/).pop()}
                      size={22}
                      optional
                    />
                    <View style={{ flex: 1 }}>
                      <T display bold size={14} color={colors.textPrimary}>
                        {g.MATCHUP}
                      </T>
                      <T size={11} tabular color={colors.textMuted}>
                        {g.GAME_DATE} · {num(g.MIN)} MIN · +/- {num(g.PLUS_MINUS)}
                      </T>
                    </View>
                  </View>
                  <View
                    style={{
                      backgroundColor: preset.backgroundColor,
                      borderColor: preset.borderColor,
                      borderWidth: 1,
                      borderRadius: 6,
                      paddingHorizontal: 8,
                      paddingVertical: 3,
                    }}
                  >
                    <T display bold size={11} color={preset.color}>
                      {g.WL}
                    </T>
                  </View>
                </View>

                <T display bold tabular size={13} color={colors.accent}>
                  {num(g.PTS)} PTS · {num(g.REB)} REB ({num(g.OREB)}/
                  {num(g.DREB)}) · {num(g.AST)} AST · {num(g.STL)} STL ·{" "}
                  {num(g.BLK)} BLK · {num(g.TOV)} TOV · {num(g.PF)} PF
                </T>
                <T size={12} tabular color={colors.textSecondary}>
                  FG {num(g.FGM)}/{num(g.FGA)} ({pct(g.FG_PCT)}) · 3P{" "}
                  {num(g.FG3M)}/{num(g.FG3A)} ({pct(g.FG3_PCT)}) · FT{" "}
                  {num(g.FTM)}/{num(g.FTA)} ({pct(g.FT_PCT)})
                </T>
              </View>
            );
          })}
        </View>
      )}

      <View style={row}>
        {onPrefillProp && detail && detail.games?.length === 7 && (
          <Button
            primary
            pill
            icon={ArrowUpRight}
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
            pill
            icon={Sparkles}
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
    </Card>
  );
}

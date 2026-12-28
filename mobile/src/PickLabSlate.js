import React, { useState } from "react";
import { Pressable, View } from "react-native";
import { ChevronDown, ChevronUp } from "lucide-react-native";
import { Headshot, TeamLogo } from "./Media";
import { grade, key } from "./model";
import { Button, Card, T, radii, row, spacing, useTheme } from "./ui";

const metric = {
  PTS: "shot attempts",
  REB: "rebound chances",
  AST: "potential assists",
};
const line = (p) =>
  p.side === "At least"
    ? p.line + "+ " + p.market
    : p.side + " " + p.line + " " + p.market;
const label = (p) => p.player + " · " + line(p) + " @ " + p.odds.toFixed(2);

function Pick({ p, expanded, toggle }) {
  const { colors, logStyles } = useTheme();
  const [details, show] = useState(false);
  const Chevron = expanded ? ChevronUp : ChevronDown;
  const scoreColor = p.tier === "Ranked" ? colors.hitText : colors.warnText;
  return (
    <Card
      style={{
        padding: spacing.sm,
        gap: spacing.sm,
        backgroundColor:
          expanded && p.tier === "Ranked" ? colors.hitBg : colors.surface,
        borderColor:
          expanded && p.tier === "Ranked"
            ? colors.borderAccent
            : colors.borderSubtle,
        borderWidth: expanded && p.tier === "Ranked" ? 1.5 : 1,
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        onPress={toggle}
        style={({ pressed }) => ({
          flexDirection: "row",
          alignItems: "center",
          minHeight: 48,
          paddingHorizontal: 4,
          gap: 8,
          opacity: pressed ? 0.82 : 1,
        })}
      >
        <Headshot player={p.player} size={40} />
        <View style={{ flex: 1 }}>
          <View style={{ ...row, gap: 4 }}>
            <T display uppercase size={18}>
              {p.player}
            </T>
            <T display size={13} color={colors.textSecondary}>
              {p.team} / {p.opponent}
            </T>
          </View>
          <T display uppercase tabular size={15}>
            {line(p)} · {p.odds.toFixed(2)}
          </T>
        </View>
        <T display tabular weight="800" size={24} color={scoreColor}>
          {p.score}/100
        </T>
        <Chevron color={colors.textPrimary} size={16} />
      </Pressable>
      {expanded && (
        <View
          style={{
            paddingHorizontal: 10,
            paddingVertical: 8,
            gap: 6,
            borderRadius: radii.stripCell,
            backgroundColor: colors.evidenceBg,
            borderWidth: 1,
            borderColor: colors.borderSubtle,
          }}
        >
          <View style={{ ...row, justifyContent: "space-between" }}>
            <T display tabular uppercase size={15}>
              {p.hits}/7 hits
            </T>
            <T size={12} color={colors.textSecondary}>
              Oldest first · {p.position}
            </T>
          </View>
          <View style={{ flexDirection: "row", gap: 4, flexWrap: "wrap" }}>
            {p.log.map((v, i) => {
              const outcome = ["miss", "push", "hit"][p.results[i] + 1];
              const preset = logStyles[outcome];
              return (
                <View
                  key={i}
                  style={{ flexGrow: 1, flexBasis: 32, alignItems: "stretch" }}
                >
                  <T
                    display
                    tabular
                    size={17}
                    color={preset.color}
                    style={{
                      textAlign: "center",
                      borderRadius: radii.stripCell,
                      overflow: "hidden",
                      paddingVertical: 2,
                      backgroundColor: preset.backgroundColor,
                    }}
                  >
                    {v}
                  </T>
                  <T
                    display
                    uppercase
                    size={11}
                    color={
                      outcome === "miss"
                        ? colors.missText
                        : colors.textSecondary
                    }
                    style={{ textAlign: "center" }}
                  >
                    {outcome}
                  </T>
                </View>
              );
            })}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: details }}
            onPress={() => show(!details)}
            style={{ minHeight: 44, justifyContent: "center" }}
          >
            <T display tabular size={15}>
              {p.volume} {metric[p.market]} × {p.rate} ={" "}
              {(p.volume * p.rate).toFixed(1)} {p.market}
            </T>
            <View style={{ ...row, justifyContent: "space-between" }}>
              <T tabular size={13}>
                DvP · L7 {p.d7} Season {p.season}
              </T>
              <T display color={colors.accent}>
                {details ? "Hide evidence" : "Evidence"}
              </T>
            </View>
          </Pressable>
          {details && (
            <>
              <T>
                {p.status} · {p.notes}
              </T>
              <T tabular color={colors.textSecondary}>
                Form {p.form} · Lineup {p.lineup} · Volume {p.opportunity} · DvP{" "}
                {p.matchup}
              </T>
            </>
          )}
        </View>
      )}
    </Card>
  );
}

function SlipBlock({ heading, items, fallback }) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <T
        display
        bold
        uppercase
        size={12}
        letterSpacing={0.8}
        color={colors.accent}
      >
        {heading}
      </T>
      <View
        style={{
          backgroundColor: colors.surface,
          borderRadius: radii.tile,
          borderWidth: 1,
          borderColor: colors.borderSubtle,
          paddingHorizontal: 12,
          paddingVertical: 10,
          gap: 6,
        }}
      >
        {items.length ? (
          items.map((item, idx) => (
            <View
              key={idx}
              style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
            >
              <Headshot player={item.player} size={24} optional />
              <TeamLogo team={item.team} size={16} optional />
              <T
                size={14}
                tabular
                color={colors.textPrimary}
                style={{ flex: 1 }}
              >
                {label(item)}
              </T>
            </View>
          ))
        ) : (
          <T size={14} tabular color={colors.textMuted}>
            {fallback}
          </T>
        )}
      </View>
    </View>
  );
}

export default function PickLabSlate({
  b,
  rows = [],
  bans = [],
  onEdit,
  onRemove,
}) {
  const { colors } = useTheme();
  const [selected, select] = useState(undefined);
  if (!rows.length || !b) return null;

  const picks = [...b.ranked, ...b.prelims];
  const active =
    selected === null
      ? null
      : (picks.find((p) => label(p) === selected) ?? picks[0]);
  const render = (p) => (
    <Pick
      key={label(p)}
      p={p}
      expanded={p === active}
      toggle={() => select(p === active ? null : label(p))}
    />
  );

  return (
    <View style={{ gap: spacing.sm }}>
      <T display uppercase size={18}>
        {b.ranked.length ? "Ranked Picks 80+" : "0 Ranked Picks"}
      </T>
      {b.ranked.length === 0 && (
        <T color={colors.textSecondary}>
          {b.all.some((p) => p.tier === "Hold")
            ? "Review held entries for missing verification or uncertain availability."
            : "No verified line reached 80. Review your lines before tip."}
        </T>
      )}
      {b.ranked.map(render)}
      {!!b.prelims.length && (
        <T display uppercase size={18} style={{ marginTop: spacing.xs }}>
          Prelims 70–79
        </T>
      )}
      {b.prelims.map(render)}

      <Card variant="slip">
        <T display bold size={20} color={colors.textPrimary}>
          Betting Slip Recommendation
        </T>
        {!!b.alternates.length && (
          <SlipBlock
            heading="Lower-risk lines to compare"
            items={b.alternates}
            fallback="None"
          />
        )}
        <SlipBlock heading="Singles" items={b.singles} fallback="None" />
        <SlipBlock
          heading={
            "2-leg parlay" +
            (b.pair.length
              ? " · " +
                (b.pair[0].odds * b.pair[1].odds).toFixed(2) +
                " estimated"
              : "")
          }
          items={b.pair}
          fallback="No eligible pair"
        />
        <T size={12} color={colors.textSecondary}>
          Compare alternate lines separately. Choose only one line per player.
          Scores are experimental. Bet at your own risk.
        </T>
      </Card>

      <Card>
        <T display bold size={18} color={colors.textPrimary}>
          Manage slate
        </T>
        {rows.map((p, i) => (
          <View
            key={i}
            style={{
              gap: spacing.sm,
              backgroundColor: colors.surfaceElevated,
              borderRadius: radii.tile,
              borderWidth: 1,
              borderColor: colors.borderSubtle,
              padding: 12,
            }}
          >
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
              }}
            >
              <Headshot player={p.player} size={30} optional />
              <TeamLogo team={p.team} size={18} optional />
              <T
                size={14}
                tabular
                color={colors.textPrimary}
                style={{ flex: 1 }}
              >
                {label(p)} ·{" "}
                <T
                  display
                  bold
                  uppercase
                  size={12}
                  color={
                    bans.some((n) => key(n) === key(p.player))
                      ? colors.missText
                      : colors.accent
                  }
                >
                  {bans.some((n) => key(n) === key(p.player))
                    ? "Banned"
                    : grade(p)?.tier || "Hold"}
                </T>
              </T>
            </View>
            <View style={row}>
              <Button onPress={() => onEdit?.(p)}>Review / alternate</Button>
              <Button destructive onPress={() => onRemove?.(i)}>
                Remove
              </Button>
            </View>
          </View>
        ))}
      </Card>
    </View>
  );
}

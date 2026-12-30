import React, { useMemo, useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  View,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Check, Layers, RefreshCw, X } from "lucide-react-native";
import {
  filterParlayHistory,
  parlayHistoryStats,
} from "./presentation";
import {
  Badge,
  Button,
  Callout,
  Card,
  Choice,
  T,
  radii,
  row,
  spacing,
  useTheme,
} from "./ui";

function formatShortDate(iso) {
  if (!iso) return "—";
  try {
    const d = new Date(iso.length === 10 ? iso + "T12:00:00Z" : iso);
    return d
      .toLocaleDateString([], { month: "short", day: "numeric" })
      .toUpperCase();
  } catch {
    return String(iso).slice(0, 10).toUpperCase();
  }
}

function formatLegLine(leg) {
  if (!leg) return "";
  return leg.side === "At least"
    ? `${leg.line}+ ${leg.market}`
    : `${leg.side} ${leg.line} ${leg.market}`;
}

function formatLegOutcome(leg) {
  const status = String(leg?.status || "pending").toLowerCase();
  if (status === "void") return "DNP · VOID";
  if (status === "push") {
    return typeof leg?.actual === "number"
      ? `${leg.actual} ${leg.market} · PUSH`
      : "PUSH";
  }
  if (status === "hit" || status === "miss") {
    return typeof leg?.actual === "number"
      ? `${leg.actual} ${leg.market} · ${status.toUpperCase()}`
      : status.toUpperCase();
  }
  return "PENDING";
}

function AccuracyBar({ hits, misses }) {
  const { colors } = useTheme();
  const total = hits + misses;
  const hitPct = total > 0 ? Math.round((hits / total) * 100) : 0;
  return (
    <View
      style={{
        height: 6,
        borderRadius: radii.pill,
        backgroundColor: total > 0 ? colors.missBg : colors.surfaceElevated,
        overflow: "hidden",
        flexDirection: "row",
      }}
    >
      {total > 0 && (
        <>
          <View
            style={{
              width: `${hitPct}%`,
              height: "100%",
              backgroundColor: colors.accent,
            }}
          />
          {misses > 0 && (
            <View
              style={{
                flex: 1,
                height: "100%",
                backgroundColor: colors.missText,
              }}
            />
          )}
        </>
      )}
    </View>
  );
}

export function ParlayHistoryCard({
  history = [],
  syncing = false,
  syncError = "",
  onSync,
  onOpenSheet,
}) {
  const { colors, statusStyles } = useTheme();
  const stats = useMemo(() => parlayHistoryStats(history), [history]);
  const recent = useMemo(
    () => filterParlayHistory(history, "All").slice(0, 3),
    [history],
  );
  const winRateDisplay =
    stats.winRate === null ? "—" : `${Math.round(stats.winRate)}%`;

  return (
    <Card>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Layers size={18} color={colors.accent} strokeWidth={2.2} />
          <T display bold size={20} color={colors.textPrimary}>
            PARLAY PREDICTIONS
          </T>
        </View>
        {stats.pending > 0 && (
          <Badge
            tone="push"
            label={`${stats.pending} PENDING`}
            style={{ paddingVertical: 4, paddingHorizontal: 10 }}
          />
        )}
      </View>

      {/* 3-tile scoreboard */}
      <View style={{ flexDirection: "row", gap: spacing.sm }}>
        <View
          style={{
            flex: 1,
            backgroundColor: colors.surfaceElevated,
            borderRadius: radii.tile,
            borderWidth: 1,
            borderColor: colors.borderSubtle,
            alignItems: "center",
            paddingVertical: spacing.md,
            paddingHorizontal: spacing.xs,
          }}
        >
          <T display bold tabular size={28} color={colors.accent}>
            {winRateDisplay}
          </T>
          <T
            display
            bold
            size={11}
            letterSpacing={0.6}
            color={colors.textSecondary}
          >
            WIN RATE
          </T>
        </View>
        <View
          style={{
            flex: 1,
            backgroundColor: colors.surfaceElevated,
            borderRadius: radii.tile,
            borderWidth: 1,
            borderColor: colors.borderSubtle,
            alignItems: "center",
            paddingVertical: spacing.md,
            paddingHorizontal: spacing.xs,
          }}
        >
          <T display bold tabular size={28} color={colors.hitText}>
            {stats.hits}
          </T>
          <T
            display
            bold
            size={11}
            letterSpacing={0.6}
            color={colors.textSecondary}
          >
            HITS
          </T>
        </View>
        <View
          style={{
            flex: 1,
            backgroundColor: colors.surfaceElevated,
            borderRadius: radii.tile,
            borderWidth: 1,
            borderColor: colors.borderSubtle,
            alignItems: "center",
            paddingVertical: spacing.md,
            paddingHorizontal: spacing.xs,
          }}
        >
          <T display bold tabular size={28} color={colors.missText}>
            {stats.misses}
          </T>
          <T
            display
            bold
            size={11}
            letterSpacing={0.6}
            color={colors.textSecondary}
          >
            MISSES
          </T>
        </View>
      </View>

      <AccuracyBar hits={stats.hits} misses={stats.misses} />

      {recent.length > 0 ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {recent.map((item) => {
            const isHit = item.status === "hit";
            const style = isHit ? statusStyles.hit : statusStyles.miss;
            const legCount = Array.isArray(item.legs) ? item.legs.length : 0;
            return (
              <View
                key={item.parlayId}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 4,
                  paddingHorizontal: 10,
                  paddingVertical: 5,
                  borderRadius: radii.pill,
                  backgroundColor: style.backgroundColor,
                  borderWidth: 1,
                  borderColor: style.borderColor,
                }}
              >
                <T display bold size={12} color={style.color}>
                  {`${formatShortDate(item.date)} · ${legCount}-LEG`}
                </T>
                {isHit ? (
                  <Check size={12} color={style.color} strokeWidth={2.6} />
                ) : (
                  <X size={12} color={style.color} strokeWidth={2.6} />
                )}
              </View>
            );
          })}
        </View>
      ) : (
        <T size={13} color={colors.textSecondary}>
          {stats.pending > 0
            ? `${stats.pending} suggested parlay${stats.pending === 1 ? "" : "s"} awaiting final box scores. Tap Sync results after games finish.`
            : "No settled parlays yet. Board suggested parlays are recorded automatically."}
        </T>
      )}

      {!!syncError && <Callout tone="miss">{syncError}</Callout>}

      <View style={row}>
        <Button primary pill onPress={onOpenSheet} style={{ flex: 1 }}>
          View full history
        </Button>
        <Button
          pill
          icon={RefreshCw}
          disabled={syncing}
          onPress={onSync}
          style={{ flex: 1 }}
        >
          {syncing ? "Syncing…" : "Sync results"}
        </Button>
      </View>

      <T size={11} color={colors.textSecondary}>
        Tracks settled Board suggested parlays. Past accuracy is not a guarantee
        or win probability.
      </T>
    </Card>
  );
}

export function ParlayHistorySheet({
  visible,
  history = [],
  syncing = false,
  onSync,
  onClose,
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [filter, setFilter] = useState("All");

  const stats = useMemo(() => parlayHistoryStats(history), [history]);
  const allLabel = `All (${stats.settled})`;
  const hitsLabel = `Hits (${stats.hits})`;
  const missesLabel = `Misses (${stats.misses})`;

  const activeValue =
    filter === "Hits" ? hitsLabel : filter === "Misses" ? missesLabel : allLabel;

  const items = useMemo(
    () => filterParlayHistory(history, filter),
    [history, filter],
  );

  const sheetMaxHeight = Math.min(height * 0.85, 760);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View
        style={{
          flex: 1,
          backgroundColor: colors.scrim,
          justifyContent: "flex-end",
          alignItems: "center",
        }}
      >
        <Pressable
          accessibilityLabel="Close parlay predictions history"
          onPress={onClose}
          style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }}
        />
        <View
          style={{
            width: "100%",
            maxWidth: 620,
            maxHeight: sheetMaxHeight,
            backgroundColor: colors.surface,
            borderTopLeftRadius: radii.card,
            borderTopRightRadius: radii.card,
            borderWidth: 1,
            borderColor: colors.borderSubtle,
            paddingTop: spacing.md,
            paddingHorizontal: spacing.lg,
            paddingBottom: Math.max(insets.bottom, spacing.lg),
            gap: spacing.md,
          }}
        >
          {/* Sheet handle */}
          <View
            style={{
              alignSelf: "center",
              width: 38,
              height: 4,
              borderRadius: radii.pill,
              backgroundColor: colors.borderSubtle,
            }}
          />

          {/* Header */}
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              gap: spacing.sm,
            }}
          >
            <T display bold size={22} color={colors.textPrimary}>
              PARLAY PREDICTIONS
            </T>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close"
              onPress={onClose}
              style={{
                width: 44,
                height: 44,
                alignItems: "center",
                justifyContent: "center",
                borderRadius: radii.pill,
              }}
            >
              <X size={20} color={colors.textPrimary} strokeWidth={2.2} />
            </Pressable>
          </View>

          {/* Compact summary bar */}
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              backgroundColor: colors.surfaceElevated,
              borderRadius: radii.tile,
              borderWidth: 1,
              borderColor: colors.borderSubtle,
              paddingHorizontal: spacing.md,
              paddingVertical: spacing.sm,
              gap: spacing.sm,
            }}
          >
            <T display bold tabular size={16} color={colors.accent}>
              {stats.winRate === null
                ? "— WIN RATE"
                : `${stats.winRate.toFixed(1)}% WIN RATE`}
            </T>
            <T display bold tabular size={13} color={colors.textSecondary}>
              {`${stats.hits} HITS · ${stats.misses} MISSES`}
            </T>
          </View>

          {/* Segmented filter */}
          <Choice
            items={[allLabel, hitsLabel, missesLabel]}
            value={activeValue}
            set={(picked) => {
              if (picked.startsWith("Hits")) setFilter("Hits");
              else if (picked.startsWith("Misses")) setFilter("Misses");
              else setFilter("All");
            }}
            variant="segmented"
          />

          {/* Scrollable settled parlay list */}
          <ScrollView
            style={{ flexGrow: 0 }}
            contentContainerStyle={{ paddingBottom: spacing.sm }}
          >
            {items.length === 0 ? (
              <View style={{ paddingVertical: spacing.xl, gap: spacing.sm }}>
                <T
                  size={14}
                  color={colors.textSecondary}
                  style={{ textAlign: "center" }}
                >
                  {stats.settled === 0
                    ? "No settled parlays yet. Tap Sync results to check final NBA box scores."
                    : `No ${filter.toLowerCase()} recorded yet.`}
                </T>
                {onSync && (
                  <View style={{ alignSelf: "center" }}>
                    <Button
                      pill
                      icon={RefreshCw}
                      disabled={syncing}
                      onPress={onSync}
                    >
                      {syncing ? "Syncing…" : "Sync results"}
                    </Button>
                  </View>
                )}
              </View>
            ) : (
              items.map((item, idx) => {
                const isHit = item.status === "hit";
                const legs = Array.isArray(item.legs) ? item.legs : [];
                return (
                  <View
                    key={item.parlayId}
                    style={{
                      gap: spacing.xs,
                      paddingVertical: spacing.md,
                      borderTopWidth: idx === 0 ? 0 : 1,
                      borderTopColor: colors.borderSubtle,
                    }}
                  >
                    <View
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: spacing.sm,
                      }}
                    >
                      <View style={{ gap: 2 }}>
                        <T
                          display
                          bold
                          size={11}
                          letterSpacing={0.6}
                          color={colors.textSecondary}
                        >
                          {formatShortDate(item.date)}
                        </T>
                        <T display bold size={16} color={colors.textPrimary}>
                          {`${legs.length}-LEG PARLAY`}
                        </T>
                      </View>
                      <Badge
                        tone={isHit ? "hit" : "miss"}
                        label={isHit ? "HIT" : "MISS"}
                        style={{ paddingVertical: 4, paddingHorizontal: 10 }}
                      />
                    </View>

                    <View
                      style={{
                        backgroundColor: colors.surfaceElevated,
                        borderRadius: radii.tile,
                        borderWidth: 1,
                        borderColor: colors.borderSubtle,
                        paddingHorizontal: spacing.sm,
                        paddingVertical: spacing.xs,
                        gap: 6,
                      }}
                    >
                      {legs.map((leg, legIdx) => {
                        const legStatus = String(
                          leg?.status || "pending",
                        ).toLowerCase();
                        const outcomeColor =
                          legStatus === "hit"
                            ? colors.hitText
                            : legStatus === "miss"
                              ? colors.missText
                              : legStatus === "void" || legStatus === "push"
                                ? colors.warnText
                                : colors.textSecondary;
                        return (
                          <View
                            key={`${item.parlayId}-${leg.player}-${leg.market}-${legIdx}`}
                            style={{
                              flexDirection: "row",
                              alignItems: "center",
                              justifyContent: "space-between",
                              gap: spacing.sm,
                              paddingVertical: 4,
                              borderTopWidth: legIdx === 0 ? 0 : 1,
                              borderTopColor: colors.borderSubtle,
                            }}
                          >
                            <View style={{ flex: 1 }}>
                              <T
                                display
                                bold
                                size={13}
                                color={colors.textPrimary}
                              >
                                {`${leg.player} · ${formatLegLine(leg)}`}
                              </T>
                              <T size={11} color={colors.textSecondary}>
                                {`${leg.team} vs ${leg.opponent}`}
                              </T>
                            </View>
                            <T
                              display
                              bold
                              tabular
                              size={11}
                              color={outcomeColor}
                            >
                              {formatLegOutcome(leg)}
                            </T>
                          </View>
                        );
                      })}
                    </View>
                  </View>
                );
              })
            )}
          </ScrollView>

          {/* Disclaimer footer */}
          <T
            size={11}
            color={colors.textSecondary}
            style={{ textAlign: "center" }}
          >
            Tracks settled Board suggested parlays. Past accuracy is not a
            guarantee or win probability.
          </T>
        </View>
      </View>
    </Modal>
  );
}

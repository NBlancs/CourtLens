import React, { useState } from "react";
import {
  View,
  Text,
  Pressable,
  TextInput,
  Platform,
  Linking,
  useWindowDimensions,
} from "react-native";
import {
  ChevronRight,
  AlertTriangle,
  CheckCircle2,
  Info,
  XCircle,
} from "lucide-react-native";
import { themes, fonts, radii, spacing, tabular, type } from "./theme";

export { themes, fonts, radii, spacing, tabular, type };

export const ThemeContext = React.createContext(themes.Dark);
export const useTheme = () => React.useContext(ThemeContext);

export const row = {
  flexDirection: "row",
  alignItems: "center",
  flexWrap: "wrap",
  gap: spacing.sm,
};

function resolveFont(display, weight, bold) {
  const w = weight ? String(weight) : bold ? "700" : display ? "700" : "500";
  const family = display
    ? w === "800"
      ? fonts.displayExtraBold
      : w === "600"
        ? fonts.displaySemiBold
        : fonts.displayBold
    : w === "700" || w === "800"
      ? fonts.bodyBold
      : w === "600"
        ? fonts.bodySemiBold
        : w === "400"
          ? fonts.bodyRegular
          : fonts.bodyMedium;
  if (Platform.OS === "web") {
    return display
      ? `${family}, "Arial Narrow", "Roboto Condensed", sans-serif`
      : `${family}, system-ui, -apple-system, sans-serif`;
  }
  return family;
}

export function T({
  children,
  size = 14,
  color,
  bold = false,
  display = false,
  weight,
  uppercase = false,
  letterSpacing,
  tabular: useTabular = false,
  lineHeight,
  style,
  selectable = false,
}) {
  const { colors } = useTheme();
  // Android can measure the mixed-case string before transforming its glyphs.
  const preformat = Platform.OS === "android" && uppercase;
  return (
    <Text
      selectable={selectable}
      style={[
        {
          fontFamily: resolveFont(display, weight, bold),
          fontSize: size,
          color: color ?? colors.textPrimary,
          lineHeight: lineHeight ?? Math.ceil(size * (display ? 1.18 : 1.38)),
          letterSpacing:
            letterSpacing !== undefined ? letterSpacing : display ? 0.2 : 0,
          textTransform: uppercase && !preformat ? "uppercase" : "none",
        },
        useTabular ? tabular : null,
        style,
      ]}
    >
      {preformat
        ? React.Children.map(children, child =>
            typeof child === "string" ? child.toUpperCase() : child)
        : children}
    </Text>
  );
}

const cardVariants = (colors) => ({
  default: {
    backgroundColor: colors.surface,
    borderColor: colors.borderSubtle,
    borderWidth: 1,
  },
  hero: {
    backgroundColor: colors.surface,
    borderColor: colors.accentMuted,
    borderWidth: 1.5,
  },
  ranked: {
    backgroundColor: colors.surface,
    borderColor: colors.borderAccent,
    borderWidth: 1.5,
  },
  slip: {
    backgroundColor: colors.surfaceSlip,
    borderColor: colors.accentMuted,
    borderWidth: 1.5,
  },
});

export function Card({ children, variant = "default", dark = false, style }) {
  const { colors } = useTheme();
  const tone = dark ? "slip" : variant;
  const variants = cardVariants(colors);
  const preset = variants[tone] || variants.default;
  return (
    <View
      style={[
        {
          padding: spacing.md,
          borderRadius: radii.tile,
          gap: spacing.sm,
        },
        preset,
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function Button({
  prominent = false,
  children,
  onPress,
  icon: Icon,
  active = false,
  primary = false,
  destructive = false,
  pill = false,
  disabled = false,
  accessibilityState,
  style,
}) {
  const { buttonStyles } = useTheme();
  const preset = primary
    ? buttonStyles.primary
    : destructive
      ? buttonStyles.destructive
      : active
        ? buttonStyles.active
        : buttonStyles.secondary;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ ...accessibilityState, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        {
          minHeight: 44,
          flexDirection: "row",
          justifyContent: "center",
          alignItems: "center",
          gap: 7,
          paddingHorizontal: pill ? 18 : 14,
          paddingVertical: 10,
          borderRadius: pill ? radii.tile : radii.button,
          opacity: disabled ? 0.4 : pressed ? 0.82 : 1,
          backgroundColor: preset.backgroundColor,
          borderColor: preset.borderColor,
          borderWidth: preset.borderWidth,
        },
        style,
      ]}
    >
      {Icon && <Icon size={16} color={preset.color} strokeWidth={2.2} />}
      <T
        display
        bold
        size={prominent ? 19 : 15}
        uppercase={prominent}
        letterSpacing={0.5}
        color={preset.color}
        style={{ textAlign: "center", flexShrink: 1 }}
      >
        {children}
      </T>
    </Pressable>
  );
}

export function Field({
  label,
  value,
  set,
  error,
  inputRef,
  onActivate,
  full = false,
  ...props
}) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: 4, ...(full ? {} : { flexGrow: 1, flexBasis: 120 }) }}>
      <T
        display
        bold
        uppercase
        size={12}
        letterSpacing={0.6}
        color={focused ? colors.accent : colors.textSecondary}
      >
        {label}
      </T>
      <TextInput
        ref={inputRef}
        accessibilityLabel={label}
        accessibilityHint={error}
        value={String(value ?? "")}
        onChangeText={set}
        onFocus={() => {
          setFocused(true);
          onActivate?.();
        }}
        onBlur={() => setFocused(false)}
        placeholderTextColor={colors.textMuted}
        selectionColor={colors.accent}
        style={[
          {
            fontFamily: resolveFont(false, "500", false),
            fontSize: 16,
            color: colors.textPrimary,
            paddingHorizontal: 12,
            paddingVertical: 10,
            borderRadius: radii.input,
            backgroundColor: colors.surfaceElevated,
            borderWidth: focused ? 1.5 : 1,
            borderColor: error
              ? colors.missText
              : focused
                ? colors.accent
                : colors.fieldEdge,
            minHeight: 46,
          },
          props.style,
        ]}
        {...props}
      />
      {!!error && (
        <View accessibilityLiveRegion="polite">
          <T size={13} color={colors.missText}>
            {error}
          </T>
        </View>
      )}
    </View>
  );
}

export function Choice({ items, value, set, variant = "chips" }) {
  const { colors } = useTheme();
  if (variant === "segmented") {
    return (
      <View
        style={{
          flexDirection: "row",
          backgroundColor: colors.surface,
          borderRadius: radii.tile,
          borderWidth: 1,
          borderColor: colors.borderSubtle,
          padding: 2,
          gap: 2,
        }}
      >
        {items.map((x) => {
          const selected = x === value;
          return (
            <Pressable
              key={x}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => set(x)}
              style={({ pressed }) => ({
                flex: 1,
                minHeight: 44,
                borderRadius: radii.tile - 2,
                justifyContent: "center",
                alignItems: "center",
                paddingHorizontal: 4,
                backgroundColor: selected ? colors.segmentBg : "transparent",
                opacity: pressed ? 0.85 : 1,
              })}
            >
              <T
                display
                bold
                size={15}
                style={{ textAlign: "center" }}
                color={selected ? colors.segmentText : colors.textSecondary}
              >
                {x}
              </T>
            </Pressable>
          );
        })}
      </View>
    );
  }
  return (
    <View style={row}>
      {items.map((x) => {
        const selected = x === value;
        return (
          <Pressable
            key={x}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            onPress={() => set(x)}
            style={({ pressed }) => ({
              minHeight: 44,
              paddingHorizontal: 16,
              paddingVertical: 10,
              borderRadius: radii.button,
              justifyContent: "center",
              alignItems: "center",
              backgroundColor: selected ? colors.accentMuted : colors.surface,
              borderWidth: selected ? 1.5 : 1,
              borderColor: selected ? colors.accent : colors.borderSubtle,
              opacity: pressed ? 0.82 : 1,
            })}
          >
            <T
              display
              bold
              uppercase
              size={13}
              letterSpacing={0.5}
              color={selected ? colors.accent : colors.textPrimary}
            >
              {x}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Badge({ label, sublabel, children, tone = "hit", style }) {
  const { statusStyles } = useTheme();
  const preset = statusStyles[tone] || statusStyles.push;
  return (
    <View
      style={[
        {
          backgroundColor: preset.backgroundColor,
          borderColor: preset.borderColor,
          borderWidth: 1,
          borderRadius: radii.tile,
          paddingHorizontal: 10,
          paddingVertical: 7,
          alignItems: "center",
          justifyContent: "center",
        },
        style,
      ]}
    >
      <T display bold tabular size={15} lineHeight={18} color={preset.color}>
        {label ?? children}
      </T>
      {!!sublabel && (
        <T
          display
          uppercase
          weight="600"
          size={11}
          lineHeight={14}
          letterSpacing={0.8}
          color={preset.color}
        >
          {sublabel}
        </T>
      )}
    </View>
  );
}

const calloutIcons = {
  warn: AlertTriangle,
  miss: XCircle,
  hit: CheckCircle2,
  push: Info,
};

export function Callout({ children, tone = "warn", style }) {
  const { statusStyles } = useTheme();
  const preset = statusStyles[tone] || statusStyles.warn;
  const Icon = calloutIcons[tone] || Info;
  return (
    <View
      style={[
        {
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
          backgroundColor: preset.backgroundColor,
          borderColor: preset.borderColor,
          borderWidth: 1,
          borderRadius: radii.tile,
          paddingHorizontal: 12,
          paddingVertical: 10,
        },
        style,
      ]}
    >
      <Icon size={16} color={preset.color} strokeWidth={2.1} />
      <T size={13} color={preset.color} style={{ flex: 1, lineHeight: 19 }}>
        {children}
      </T>
    </View>
  );
}

export function NavDock({ items, value, onChange, icons = {} }) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        paddingHorizontal: spacing.sm,
        paddingTop: spacing.xs,
        paddingBottom: 10,
        backgroundColor: colors.canvas,
      }}
    >
      <View
        style={{
          flexDirection: "row",
          backgroundColor: colors.surface,
          borderRadius: radii.tile,
          borderWidth: 1,
          borderColor: colors.borderSubtle,
          padding: 6,
          gap: 4,
        }}
      >
        {items.map((item) => {
          const active = item === value;
          const Icon = icons[item];
          const color = active ? colors.dockActiveText : colors.textPrimary;
          return (
            <Pressable
              key={item}
              accessibilityRole="tab"
              accessibilityLabel={item}
              accessibilityState={{ selected: active }}
              onPress={() => onChange(item)}
              style={({ pressed }) => ({
                flex: 1,
                minHeight: 44,
                borderRadius: radii.tile,
                alignItems: "center",
                justifyContent: "center",
                paddingHorizontal: 1,
                paddingVertical: 4,
                gap: 2,
                backgroundColor: active ? colors.dockActiveBg : "transparent",
                opacity: pressed ? 0.85 : 1,
              })}
            >
              {Icon && (
                <Icon
                  size={20}
                  color={color}
                  strokeWidth={active ? 2.4 : 1.9}
                />
              )}
              <T
                display
                bold
                uppercase
                size={12}
                style={{ textAlign: "center" }}
                lineHeight={15}
                letterSpacing={0.4}
                color={color}
              >
                {item}
              </T>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function RosterRow({ player, photo, status, onPress, disabled = false }) {
  const { colors } = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const compact = width / fontScale < 345;
  const header = !player;
  const Container = header ? View : Pressable;
  const layout = {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: spacing.sm,
    minHeight: header ? 32 : 60,
    paddingVertical: spacing.xs,
    borderBottomWidth: 1,
    borderColor: colors.borderSubtle,
  };
  return (
    <Container
      accessibilityRole={header ? "header" : "button"}
      disabled={header ? undefined : disabled}
      onPress={onPress}
      style={
        header
          ? layout
          : ({ pressed }) => [
              layout,
              {
                backgroundColor: pressed ? colors.accentMuted : "transparent",
                opacity: disabled ? 0.4 : 1,
              },
            ]
      }
    >
      <View
        style={{
          flex: 1.3,
          flexDirection: "row",
          alignItems: "center",
          gap: spacing.sm,
        }}
      >
        {!compact && photo}
        <View style={{ flex: 1 }}>
          <T
            display
            uppercase
            size={header ? 13 : 17}
            color={header ? colors.textSecondary : colors.textPrimary}
          >
            {player?.PLAYER_NAME ?? "Player"}
          </T>
          {!header && (
            <T size={12} color={colors.textSecondary}>
              {[
                player.POSITION,
                player.GP != null && player.GP + " GP",
                player.MIN != null && player.MIN + " MIN",
              ]
                .filter(Boolean)
                .join(" · ")}
            </T>
          )}
          {status}
        </View>
      </View>
      {["PTS", "REB", "AST"].map((stat) => (
        <T
          key={stat}
          display
          tabular
          size={header ? 13 : 16}
          color={header ? colors.textSecondary : colors.textPrimary}
          style={{ flex: 0.36, textAlign: "right" }}
        >
          {header ? stat : (player[stat] ?? "—")}
        </T>
      ))}
      <View style={{ width: 20, alignItems: "flex-end" }}>
        {!header && <ChevronRight size={16} color={colors.textSecondary} />}
      </View>
    </Container>
  );
}

const CATEGORY_LABELS = {
  rest: "REST",
  suspension: "SUSPENDED",
  late_scratch: "LATE SCRATCH",
};

export function PlayerStatus({
  status,
  category,
  reason,
  lineupRole,
  minuteLimit,
}) {
  const { colors } = useTheme();
  const hasStatus = status && status !== "Unknown";
  const categoryLabel = CATEGORY_LABELS[category];
  if (!hasStatus && !categoryLabel && !lineupRole && !minuteLimit && !reason)
    return null;
  const tone =
    status === "Out" ? "miss" : status === "Available" ? "hit" : "warn";
  return (
    <View style={{ gap: 2, marginTop: 2 }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 4 }}>
        {hasStatus && (
          <Badge
            tone={tone}
            label={status.toUpperCase()}
            style={{ paddingVertical: 2, paddingHorizontal: 6 }}
          />
        )}
        {!!categoryLabel && (
          <Badge
            tone={status === "Out" ? "miss" : "warn"}
            label={categoryLabel}
            style={{ paddingVertical: 2, paddingHorizontal: 6 }}
          />
        )}
        {!!lineupRole && status !== "Out" && (
          <Badge
            tone={lineupRole === "Starter" ? "hit" : "push"}
            label={lineupRole.toUpperCase()}
            style={{ paddingVertical: 2, paddingHorizontal: 6 }}
          />
        )}
        {!!minuteLimit && (
          <Badge
            tone="warn"
            label={String(minuteLimit).toUpperCase()}
            style={{ paddingVertical: 2, paddingHorizontal: 6 }}
          />
        )}
      </View>
      {!!reason && (
        <T size={11} color={colors.textSecondary}>
          {reason}
        </T>
      )}
    </View>
  );
}

export function AvailabilityNote({ report, home, prediction }) {
  const { colors } = useTheme();
  if (!report)
    return (
      <Callout tone="push">
        {prediction ? "Stats only. " : ""}No current two-team report. Player
        availability is unknown.
      </Callout>
    );
  return (
    <View style={{ gap: spacing.xs }}>
      <T bold size={13}>
        NBA reports · {new Date(report.tip).toLocaleString()}
      </T>
      {prediction && (
        <T size={13}>
          {home} · Stats only {report.baselineHomePct}% · With availability{" "}
          {prediction.homeEdgePct}%. Only OUT players are excluded from top-five
          scoring.
        </T>
      )}
      <T size={12} color={colors.textSecondary}>
        {Object.entries(report.published)
          .map(([team, time]) => team + " " + new Date(time).toLocaleString())
          .join(" · ")}
      </T>
      <T size={12} color={colors.textSecondary}>
        Checked {new Date(report.retrieved).toLocaleString()}. Unmarked players
        have unknown status. Verify lineups before tip.
      </T>
      {report.sources.map((url, i) => (
        <Button key={url} onPress={() => Linking.openURL(url).catch(() => {})}>
          Open NBA report {i + 1}
        </Button>
      ))}
    </View>
  );
}

import React, { useRef, useState } from "react";
import {
  Modal,
  KeyboardAvoidingView,
  ScrollView,
  View,
  Pressable,
  Keyboard,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { X } from "lucide-react-native";
import {
  T,
  Field,
  Choice,
  Button,
  Callout,
  useTheme,
  row,
  radii,
  spacing,
} from "./ui";
import { draftErrors } from "./presentation";

const metric = {
  PTS: "shot attempts",
  REB: "rebound chances",
  AST: "potential assists",
};

export function EntrySheet({
  initial,
  bans,
  onClose,
  onSave,
  keyboardVisible,
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { height, width, fontScale } = useWindowDimensions();
  const [draft, edit] = useState(initial);
  const [identity, showIdentity] = useState(!initial.player);
  const [submitted, submit] = useState(false);
  const inputs = useRef({});
  const scroll = useRef(null);
  const active = useRef(null);
  const offsets = useRef({});
  const errors = draftErrors(draft, bans);
  function reveal() {
    const y = offsets.current[active.current];
    if (y != null)
      scroll.current?.scrollTo({ y: Math.max(0, y - 8), animated: false });
  }
  function set(k, v) {
    edit((prev) => ({
      ...prev,
      [k]: v,
      verified: k === "verified" ? v : false,
    }));
  }
  function save() {
    const first = Object.keys(errors)[0];
    if (!first) {
      Keyboard.dismiss();
      onSave(draft);
      return;
    }
    submit(true);
    if (["player", "position", "team"].includes(first)) showIdentity(true);
    requestAnimationFrame(() => {
      inputs.current[first]?.focus();
      active.current = first;
      reveal();
    });
  }
  function fields(...specs) {
    return (
      <View
        style={{ ...row, alignItems: "flex-start" }}
        onLayout={(e) => {
          for (const [k] of specs) offsets.current[k] = e.nativeEvent.layout.y;
        }}
      >
        {specs.map(([k, label, numeric]) => (
          <Field
            key={k}
            inputRef={(node) => {
              inputs.current[k] = node;
            }}
            value={draft[k]}
            label={label}
            set={(v) => set(k, v)}
            error={submitted ? errors[k] : undefined}
            onActivate={() => {
              active.current = k;
              reveal();
            }}
            keyboardType={numeric ? "decimal-pad" : "default"}
            multiline={k === "notes"}
          />
        ))}
      </View>
    );
  }
  function choices(label, k, items) {
    const wide = width / fontScale >= 360;
    return (
      <View style={wide ? { ...row, flexWrap: "nowrap" } : { gap: 4 }}>
        <T uppercase display size={14} style={wide ? { width: 84 } : null}>
          {label}
        </T>
        <View style={wide ? { flex: 1 } : null}>
          <Choice
            variant="segmented"
            items={items}
            value={draft[k]}
            set={(v) => set(k, v)}
          />
        </View>
      </View>
    );
  }
  return (
    <Modal transparent visible animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior="padding"
        style={{
          flex: 1,
          justifyContent: "flex-end",
          backgroundColor: colors.scrim,
          paddingTop: insets.top,
        }}
      >
        <View
          accessibilityViewIsModal
          style={{
            alignSelf: "center",
            width: "100%",
            maxWidth: 620,
            height: keyboardVisible ? "100%" : Math.min(height * 0.7, 760),
            flexShrink: 1,
            paddingHorizontal: spacing.lg,
            paddingTop: spacing.sm,
            paddingBottom: Math.max(insets.bottom, 12),
            backgroundColor: colors.surface,
            borderTopLeftRadius: radii.card,
            borderTopRightRadius: radii.card,
          }}
        >
          <View
            style={{
              alignSelf: "center",
              backgroundColor: colors.textSecondary,
              width: 44,
              height: 4,
              borderRadius: 4,
            }}
          />
          <View style={{ ...row, flexWrap: "nowrap" }}>
            <T display uppercase weight="800" size={24} style={{ flex: 1 }}>
              Research a line
            </T>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close draft"
              onPress={onClose}
              style={{
                width: 44,
                minHeight: 44,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <X size={22} color={colors.textPrimary} />
            </Pressable>
          </View>
          <ScrollView
            ref={scroll}
            keyboardShouldPersistTaps="handled"
            onLayout={() => {
              if (keyboardVisible) reveal();
            }}
            contentContainerStyle={{ gap: 12, paddingBottom: 32 }}
          >
            <View style={{ ...row, justifyContent: "space-between" }}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Edit player, team and position"
                onPress={() => showIdentity(!identity)}
                style={{ minHeight: 44, justifyContent: "center", flex: 1 }}
              >
                <T display size={18}>
                  {[draft.player, draft.team, draft.position]
                    .filter(Boolean)
                    .join(" · ") || "Player details"}
                </T>
                {draft.player !== "" && (
                  <T size={12} color={colors.accent}>
                    {identity ? "Hide details" : "Edit player"}
                  </T>
                )}
              </Pressable>
              <View
                style={{
                  paddingHorizontal: 10,
                  paddingVertical: 4,
                  borderRadius: radii.stripCell,
                  borderWidth: 1,
                  borderColor: draft.verified
                    ? colors.hitBorder
                    : colors.borderSubtle,
                  backgroundColor: draft.verified
                    ? colors.hitBg
                    : colors.surfaceElevated,
                }}
              >
                <T
                  display
                  bold
                  uppercase
                  size={12}
                  letterSpacing={0.6}
                  color={draft.verified ? colors.hitText : colors.textSecondary}
                >
                  {draft.verified ? "Verified" : "Unverified"}
                </T>
              </View>
            </View>
            {identity && fields(["player", "Player"], ["position", "Position"])}
            {identity
              ? fields(["team", "Team"], ["opponent", "Opponent"])
              : fields(["opponent", "Opponent"])}
            {choices("Stat", "market", ["PTS", "REB", "AST"])}
            {choices("Direction", "side", ["Over", "Under", "At least"])}
            {fields(["line", "Line", true], ["odds", "Decimal odds", true])}
            {fields(["games", "Last seven · oldest first"])}
            {fields(
              ["volume", "L7 avg " + metric[draft.market], true],
              ["rate", draft.market + " per opportunity", true],
            )}
            <T display size={17}>
              Opponent allowance for this position
            </T>
            {fields(["d7", "Last 7", true], ["season", "Season", true])}
            <T display size={17}>
              Lineup impact
            </T>
            <T color={colors.textSecondary}>
              Use Boost only for a verified advantage. Uncertain or restricted
              players stay on hold.
            </T>
            <Choice
              items={["Unknown", "Active", "Boost", "Returning", "Out"]}
              value={draft.status}
              set={(v) => set("status", v)}
            />
            {fields([
              "notes",
              "Both lineups, key absences, limits, source & time",
            ])}
            <Button
              active={draft.verified}
              accessibilityState={{ selected: draft.verified }}
              onPress={() => set("verified", !draft.verified)}
            >
              {draft.verified
                ? "Verified"
                : "Confirm both lineups, reports & odds"}
            </Button>
            <T size={13} color={colors.textSecondary}>
              A different line creates a separate candidate. Unverified entries
              stay on hold.
            </T>
            {submitted && !!Object.keys(errors).length && (
              <Callout tone="miss">
                Check the highlighted fields before saving.
              </Callout>
            )}
            <Button primary onPress={save}>
              Save to my slate
            </Button>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

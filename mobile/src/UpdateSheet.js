import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  Image,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  Download,
  ExternalLink,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react-native";
import { T, Button, Callout, useTheme, fonts, radii, spacing } from "./ui";
import { parseReleaseNotes, releaseSubtitle } from "./update";

const markLogo = require("../assets/courtlens-mark.png");

const megabytes = (bytes) =>
  bytes ? `${Math.max(1, Math.round(bytes / 1024 / 1024))} MB` : "";

export function ReleaseNotes({ markdown, emptyText }) {
  const { colors } = useTheme();
  const blocks = useMemo(() => parseReleaseNotes(markdown), [markdown]);

  const openLink = (url) => {
    if (/^https:\/\//.test(url)) {
      Linking.openURL(url).catch(() => {});
    }
  };

  const renderSpans = (spans) =>
    spans.map((span, idx) => {
      if (span.kind === "bold") {
        return (
          <Text
            key={idx}
            style={{ fontFamily: fonts.bodyBold, color: colors.textPrimary }}
          >
            {span.text}
          </Text>
        );
      }
      if (span.kind === "italic") {
        return (
          <Text key={idx} style={{ fontStyle: "italic" }}>
            {span.text}
          </Text>
        );
      }
      if (span.kind === "code") {
        return (
          <Text
            key={idx}
            style={{
              fontFamily: fonts.bodySemiBold,
              fontSize: 12,
              backgroundColor: colors.surface,
              color: colors.accent,
            }}
          >
            {" "}
            {span.text}{" "}
          </Text>
        );
      }
      if (span.kind === "link") {
        return (
          <Text
            key={idx}
            onPress={() => openLink(span.url)}
            style={{
              color: colors.accent,
              textDecorationLine: "underline",
            }}
          >
            {span.text}
          </Text>
        );
      }
      return <React.Fragment key={idx}>{span.text}</React.Fragment>;
    });

  if (!blocks.length) {
    return emptyText ? (
      <T size={13} color={colors.textSecondary}>
        {emptyText}
      </T>
    ) : null;
  }

  return (
    <View style={{ gap: 6 }}>
      {blocks.map((block, idx) => {
        if (block.kind === "heading") {
          const size = block.level === 1 ? 18 : block.level === 2 ? 15 : 14;
          return (
            <T
              key={idx}
              display
              bold
              size={size}
              color={block.level <= 2 ? colors.accent : colors.textPrimary}
              style={{ marginTop: idx === 0 ? 0 : 8 }}
            >
              {renderSpans(block.spans)}
            </T>
          );
        }
        if (block.kind === "bullet" || block.kind === "numbered") {
          const marker =
            block.kind === "bullet"
              ? block.depth > 0
                ? "◦"
                : "•"
              : `${block.number}.`;
          return (
            <View
              key={idx}
              style={{
                flexDirection: "row",
                gap: 8,
                paddingLeft: block.depth * 14,
              }}
            >
              <T size={13} color={colors.accent} style={{ width: 16 }}>
                {marker}
              </T>
              <T
                size={13}
                lineHeight={19}
                color={colors.textPrimary}
                style={{ flex: 1 }}
              >
                {renderSpans(block.spans)}
              </T>
            </View>
          );
        }
        if (block.kind === "quote") {
          return (
            <View
              key={idx}
              style={{
                borderLeftWidth: 3,
                borderLeftColor: colors.borderAccent,
                paddingLeft: 10,
              }}
            >
              <T size={13} lineHeight={19} color={colors.textSecondary}>
                {renderSpans(block.spans)}
              </T>
            </View>
          );
        }
        if (block.kind === "rule") {
          return (
            <View
              key={idx}
              style={{
                height: 1,
                backgroundColor: colors.borderSubtle,
                marginVertical: 4,
              }}
            />
          );
        }
        return (
          <T key={idx} size={13} lineHeight={19} color={colors.textPrimary}>
            {renderSpans(block.spans)}
          </T>
        );
      })}
    </View>
  );
}

export function UpdateSheet({
  visible,
  sheet,
  service,
  state,
  onClose,
  onApplying,
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [needsPermission, setNeedsPermission] = useState(false);
  const [notice, setNotice] = useState("");
  const continueAfterDownload = useRef(false);

  useEffect(() => {
    if (!visible) {
      setNeedsPermission(false);
      setNotice("");
      continueAfterDownload.current = false;
    }
  }, [visible]);

  const triggerInstall = async () => {
    setNotice("");
    onApplying?.(service.getState());
    const outcome = await service.install();
    if (outcome === "needs-permission") {
      setNeedsPermission(true);
    } else if (outcome === "installing") {
      setNeedsPermission(false);
    }
  };

  useEffect(() => {
    if (!visible || state.phase !== "ready" || !continueAfterDownload.current) {
      return;
    }
    continueAfterDownload.current = false;
    void triggerInstall();
  }, [visible, state.phase]);

  useEffect(() => {
    if (!visible || !needsPermission) return;
    const sub = AppState.addEventListener("change", (next) => {
      if (next !== "active") return;
      void service.canInstallApks().then((allowed) => {
        if (allowed) void triggerInstall();
      });
    });
    return () => sub.remove();
  }, [visible, needsPermission, service]);

  if (!sheet) return null;

  const startUpdate = () => {
    continueAfterDownload.current = true;
    void service.download();
  };

  const versionTag = state.version
    ? `CourtLens v${state.version}`
    : "CourtLens";
  let badge = "Updates";
  let heading = "Checking for updates…";
  let subtitle = null;
  let body = null;
  let notes = null;
  let busy = false;
  let primary = null;
  let secondary = null;

  if (sheet.mode === "whats-new") {
    badge = "What's New";
    heading = `CourtLens v${sheet.whatsNew.version} installed`;
    subtitle = releaseSubtitle(sheet.whatsNew.title, sheet.whatsNew.version);
    notes = sheet.whatsNew.notes;
    primary = {
      label: "Got it",
      icon: Sparkles,
      onPress: () => onClose(false),
    };
  } else {
    subtitle = releaseSubtitle(state.title, state.version);
    notes = state.notes;

    switch (state.phase) {
      case "checking":
      case "idle":
        heading = "Checking GitHub Releases…";
        busy = true;
        notes = null;
        secondary = {
          label: "Close",
          icon: X,
          onPress: () => onClose(false),
        };
        break;

      case "up-to-date":
        heading = "You're up to date";
        body = (
          <T size={14} color={colors.textSecondary}>
            CourtLens v{state.currentVersion} is the latest release.
          </T>
        );
        primary = { label: "Done", onPress: () => onClose(false) };
        break;

      case "error":
        badge = "Update Error";
        heading = state.version
          ? `${versionTag} did not finish`
          : "Could not check for updates";
        body = (
          <Callout tone="miss">
            {state.message === "Failed to fetch"
              ? "Check your connection and try again."
              : state.message}
          </Callout>
        );
        primary = {
          label: "Try again",
          icon: RefreshCw,
          onPress: () => void service.retry(),
        };
        secondary = { label: "Close", onPress: () => onClose(false) };
        break;

      case "needs-install":
        badge = state.size
          ? `Update available · ${megabytes(state.size)}`
          : "Update available";
        heading = `${versionTag} is available`;
        body = (
          <T size={14} color={colors.textSecondary}>
            {state.reason ||
              "Download the latest APK directly from the GitHub Release page."}
          </T>
        );
        primary = {
          label: state.apkUrl ? "Download from GitHub" : "Open release page",
          icon: ExternalLink,
          onPress: () =>
            Linking.openURL(state.apkUrl || state.releaseUrl).catch(() => {}),
        };
        secondary = { label: "Later", onPress: () => onClose(true) };
        break;

      case "available":
        badge = state.size
          ? `Update available · ${megabytes(state.size)}`
          : "Update available";
        heading = `${versionTag} is available`;
        body = (
          <T size={14} color={colors.textSecondary}>
            You are on v{state.currentVersion}. CourtLens downloads and verifies
            the release inside the app, then opens Android's update prompt.
          </T>
        );
        primary = {
          label: "Update now",
          icon: Download,
          onPress: startUpdate,
        };
        secondary = { label: "Later", onPress: () => onClose(true) };
        break;

      case "downloading":
        badge = "Downloading";
        heading = `Downloading ${versionTag}`;
        body = (
          <View style={{ gap: 8 }}>
            <View
              style={{
                height: 8,
                borderRadius: radii.pill,
                backgroundColor: colors.surfaceElevated,
                borderWidth: 1,
                borderColor: colors.borderSubtle,
                overflow: "hidden",
              }}
            >
              <View
                style={{
                  height: "100%",
                  width: `${state.percent ?? 0}%`,
                  backgroundColor: colors.accent,
                }}
              />
            </View>
            <T size={12} tabular color={colors.textSecondary}>
              {`${state.percent ?? 0}%${state.size ? ` of ${megabytes(state.size)}` : ""} · verified by SHA-256 · continues if hidden`}
            </T>
          </View>
        );
        primary = { label: "Hide", onPress: () => onClose(false) };
        secondary = {
          label: "Cancel download",
          onPress: () => {
            continueAfterDownload.current = false;
            service.cancel();
          },
        };
        break;

      case "ready":
        badge = "Ready to install";
        heading = `${versionTag} is ready`;
        if (needsPermission) {
          body = (
            <Callout tone="warn">
              Android asks once for apps that update themselves. Enable "Allow
              from this source" for CourtLens, then return here to finish.
            </Callout>
          );
          primary = {
            label: "Open install settings",
            icon: ShieldCheck,
            onPress: () => void service.openInstallPermissionSettings(),
          };
          secondary = { label: "Not now", onPress: () => onClose(true) };
        } else if (state.installing) {
          busy = true;
          body = (
            <Callout tone="hit">
              Confirm the update in Android's dialog. CourtLens will close while
              installing and post a notification when ready.
            </Callout>
          );
          primary = {
            label: "Show prompt again",
            icon: Download,
            onPress: () => void triggerInstall(),
          };
          secondary = { label: "Close", onPress: () => onClose(false) };
        } else {
          body = (
            <T size={14} color={colors.textSecondary}>
              Downloaded and verified. Android will ask you to confirm, and your
              saved slates and bans stay on this device.
            </T>
          );
          primary = {
            label: "Install update",
            icon: Download,
            onPress: () => void triggerInstall(),
          };
          secondary = { label: "Later", onPress: () => onClose(true) };
        }
        break;
    }
  }

  const inlineNotice =
    notice ||
    (sheet.mode === "update" && state.phase !== "error" ? state.message : "");

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={() =>
        onClose(sheet.mode === "update" && state.phase !== "downloading")
      }
    >
      <Pressable
        onPress={() =>
          onClose(sheet.mode === "update" && state.phase !== "downloading")
        }
        style={{
          position: "absolute",
          top: 0,
          right: 0,
          bottom: 0,
          left: 0,
          backgroundColor: colors.scrim,
        }}
      />
      <View
        style={{
          position: "absolute",
          alignSelf: "center",
          width: "100%",
          maxWidth: 620,
          bottom: 0,
          backgroundColor: colors.surface,
          borderTopLeftRadius: radii.card,
          borderTopRightRadius: radii.card,
          borderTopWidth: 1,
          borderColor: colors.borderSubtle,
          paddingHorizontal: spacing.lg,
          paddingTop: spacing.sm,
          paddingBottom: Math.max(insets.bottom, spacing.md) + spacing.sm,
          maxHeight: height * 0.86,
          gap: spacing.sm,
        }}
      >
        <View
          style={{
            alignSelf: "center",
            width: 44,
            height: 4,
            borderRadius: 2,
            backgroundColor: colors.borderSubtle,
            marginBottom: 4,
          }}
        />
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <View
            style={{
              backgroundColor: colors.canvas,
              borderRadius: 8,
              borderWidth: 1,
              borderColor: colors.borderAccent,
              padding: 4,
            }}
          >
            <Image
              source={markLogo}
              resizeMode="contain"
              style={{ width: 22, height: 22 }}
            />
          </View>
          <View style={{ flex: 1 }}>
            <T
              display
              bold
              uppercase
              size={11}
              letterSpacing={0.8}
              color={colors.accent}
            >
              {badge}
            </T>
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
            >
              <T
                display
                bold
                size={21}
                color={colors.textPrimary}
                style={{ flexShrink: 1 }}
              >
                {heading}
              </T>
              {busy && <ActivityIndicator size="small" color={colors.accent} />}
            </View>
          </View>
        </View>

        {!!subtitle && (
          <T size={13} color={colors.textSecondary}>
            {subtitle}
          </T>
        )}

        {body}

        {!!inlineNotice && <Callout tone="miss">{inlineNotice}</Callout>}

        {!!notes && (
          <ScrollView
            style={{
              backgroundColor: colors.canvas,
              borderRadius: radii.tile,
              borderWidth: 1,
              borderColor: colors.borderSubtle,
              flexGrow: 0,
              flexShrink: 1,
            }}
            contentContainerStyle={{ padding: spacing.md }}
          >
            <ReleaseNotes markdown={notes} />
          </ScrollView>
        )}

        <View
          style={{
            flexDirection: "row",
            justifyContent: "flex-end",
            gap: spacing.sm,
            marginTop: 4,
          }}
        >
          {secondary && (
            <Button
              pill
              icon={secondary.icon}
              onPress={secondary.onPress}
              style={{ flex: 1 }}
            >
              {secondary.label}
            </Button>
          )}
          {primary && (
            <Button
              primary
              pill
              icon={primary.icon}
              onPress={primary.onPress}
              style={{ flex: 1 }}
            >
              {primary.label}
            </Button>
          )}
        </View>
      </View>
    </Modal>
  );
}

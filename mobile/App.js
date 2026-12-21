import { Headshot, TeamLogo } from "./src/Media";
import React, { useState, useRef, useEffect } from "react";
import {
  AppState,
  Image,
  Keyboard,
  ScrollView,
  View,
  StatusBar,
  KeyboardAvoidingView,
  Platform,
  Linking,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import {
  BarChart3,
  Download,
  ExternalLink,
  LayoutDashboard,
  MessageSquare,
  Plus,
  RefreshCw,
  RotateCcw,
  Server,
  Settings,
  ShieldBan,
  SlidersHorizontal,
  Swords,
} from "lucide-react-native";
import { useFonts } from "expo-font";
import * as SplashScreen from "expo-splash-screen";
import {
  BarlowCondensed_600SemiBold,
  BarlowCondensed_700Bold,
  BarlowCondensed_800ExtraBold,
} from "@expo-google-fonts/barlow-condensed";
import {
  Barlow_400Regular,
  Barlow_500Medium,
  Barlow_600SemiBold,
  Barlow_700Bold,
} from "@expo-google-fonts/barlow";
import { read, save, readUpdateMemory, saveUpdateMemory } from "./src/storage";
import {
  APP_VERSION,
  RELEASES_PAGE_URL,
  SNOOZE_MS,
  appUpdater,
  markSeen,
  shouldAutoCheck,
  shouldPrompt,
  whatsNewToShow,
} from "./src/update";
import { UpdateSheet } from "./src/UpdateSheet";
import { apiBase } from "./src/api";
import { board, key, grade, parseLog } from "./src/model";
import { sample } from "./src/sample";
import {
  T,
  Button,
  Card,
  Choice,
  Field,
  Badge,
  Callout,
  NavDock,
  row,
  useTheme,
  themes,
  ThemeContext,
  radii,
  spacing,
} from "./src/ui";
import Game from "./src/Game";
import Stats from "./src/Stats";
import Chat from "./src/Chat";

const logo = require("./assets/courtlens-mark.png");
const appIcon = require("./assets/courtlens-icon.png");
SplashScreen.preventAutoHideAsync().catch(() => {});

const empty = {
  player: "",
  team: "",
  opponent: "",
  position: "",
  market: "PTS",
  side: "Over",
  line: "",
  odds: "",
  games: "",
  volume: "",
  rate: "",
  d7: "",
  season: "",
  status: "Unknown",
  notes: "",
  verified: false,
};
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

function Pick({ p }) {
  const { colors, statusStyles } = useTheme();
  const isRanked = p.tier === "Ranked";
  return (
    <Card variant={isRanked ? "ranked" : "default"}>
      <View style={{ ...row, justifyContent: "space-between", flexWrap: "nowrap" }}>
        <Headshot player={p.player} size={44} optional />
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <TeamLogo team={p.team} size={16} optional />
            <T
              display
              bold
              uppercase
              size={12}
              letterSpacing={0.6}
              color={colors.accent}
            >
              {p.team} / {p.opponent} · {p.position}
            </T>
            <TeamLogo team={p.opponent} size={16} optional />
          </View>
          <T display bold size={22} lineHeight={26} color={colors.textPrimary}>
            {p.player}
          </T>
        </View>
        <Badge
          label={`${p.score}/100`}
          sublabel={p.tier}
          tone={isRanked ? "hit" : "warn"}
        />
      </View>

      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "center",
          backgroundColor: colors.surfaceElevated,
          borderRadius: radii.tile,
          borderWidth: 1,
          borderColor: colors.borderSubtle,
          paddingHorizontal: 12,
          paddingVertical: 10,
        }}
      >
        <T display bold tabular size={16} color={colors.textPrimary}>
          {line(p)}
        </T>
        <T display bold tabular size={17} color={colors.accent}>
          {p.odds.toFixed(2)}
        </T>
      </View>

      <View style={{ ...row, justifyContent: "space-between" }}>
        <T
          display
          uppercase
          weight="600"
          size={11}
          letterSpacing={0.8}
          color={colors.textMuted}
        >
          Last 7 · Oldest to latest
        </T>
        <T display bold tabular size={13} color={colors.textPrimary}>
          {p.hits}/7 Hits
        </T>
      </View>

      <View style={{ flexDirection: "row", gap: 4 }}>
        {p.log.map((v, i) => {
          const outcome = ["miss", "push", "hit"][p.results[i] + 1];
          const text = ["Miss", "Push", "Hit"][p.results[i] + 1];
          const preset = statusStyles[outcome];
          return (
            <View
              key={i}
              style={{
                flex: 1,
                backgroundColor: preset.backgroundColor,
                borderColor: preset.borderColor,
                borderWidth: 1,
                borderRadius: radii.stripCell,
                alignItems: "center",
                paddingVertical: 7,
                gap: 1,
              }}
            >
              <T display bold tabular size={15} lineHeight={18} color={preset.color}>
                {v}
              </T>
              <T
                display
                uppercase
                weight="600"
                size={10}
                lineHeight={12}
                letterSpacing={0.6}
                color={preset.color}
              >
                {text}
              </T>
            </View>
          );
        })}
      </View>

      <T size={13} color={colors.textPrimary}>
        <T display bold uppercase size={12} letterSpacing={0.5} color={colors.accent}>
          {p.status}
        </T>
        {"  ·  "}
        {p.notes}
      </T>

      <T size={13} tabular color={colors.textSecondary}>
        {p.volume} {metric[p.market]} × {p.rate} ={" "}
        {(p.volume * p.rate).toFixed(1)} {p.market}
        {"\n"}DvP allowed · L7 {p.d7} / Season {p.season}
      </T>

      <View style={{ flexDirection: "row", gap: 6 }}>
        {[
          ["Form", p.form],
          ["Lineup", p.lineup],
          ["Volume", p.opportunity],
          ["DvP", p.matchup],
        ].map(([name, val]) => (
          <View
            key={name}
            style={{
              flex: 1,
              backgroundColor: colors.surfaceElevated,
              borderRadius: radii.stripCell,
              borderWidth: 1,
              borderColor: colors.borderSubtle,
              alignItems: "center",
              paddingVertical: 6,
              paddingHorizontal: 4,
            }}
          >
            <T
              display
              uppercase
              weight="600"
              size={10}
              lineHeight={12}
              letterSpacing={0.7}
              color={colors.textMuted}
            >
              {name}
            </T>
            <T display bold tabular size={14} lineHeight={17} color={colors.accent}>
              {val}
            </T>
          </View>
        ))}
      </View>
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
              <T size={14} tabular color={colors.textPrimary} style={{ flex: 1 }}>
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

function Slip({ b }) {
  const { colors } = useTheme();
  return (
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
            ? " · " + (b.pair[0].odds * b.pair[1].odds).toFixed(2) + " estimated"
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
  );
}

function useUpdateState(service = appUpdater) {
  const [state, setState] = useState(() => service.getState());
  useEffect(() => {
    setState(service.getState());
    return service.subscribe(setState);
  }, [service]);
  return state;
}

function Update({ state, onOpen }) {
  const { colors } = useTheme();
  const { phase, version, title, size, percent, message, releaseUrl } = state;
  const attention =
    phase === "available" || phase === "ready" || phase === "needs-install";
  const busy = phase === "checking" || phase === "downloading";
  const sizeMb = size
    ? `${Math.max(1, Math.round(size / 1024 / 1024))} MB`
    : "";

  const actionLabel =
    phase === "available"
      ? `Update to v${version}`
      : phase === "downloading"
        ? `Downloading ${percent ?? 0}%`
        : phase === "ready"
          ? `Install v${version}`
          : phase === "needs-install"
            ? `View v${version}`
            : phase === "checking"
              ? "Checking…"
              : "Check for updates";

  return (
    <Card variant={attention ? "ranked" : "default"}>
      <View style={{ ...row, justifyContent: "space-between", flexWrap: "nowrap" }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1 }}>
          <Image
            source={appIcon}
            resizeMode="contain"
            style={{
              width: 36,
              height: 36,
              borderRadius: 10,
              borderWidth: 1,
              borderColor: colors.borderAccent,
            }}
          />
          <View style={{ flex: 1 }}>
            <T display bold size={20} color={colors.textPrimary}>
              CourtLens v{APP_VERSION}
            </T>
            <T size={12} color={colors.textSecondary}>
              In-app updates · NBlancs/CourtLens
            </T>
          </View>
        </View>
        {!!version && phase !== "idle" && (
          <Badge
            label={`v${version}`}
            sublabel={attention ? "Update" : phase === "up-to-date" ? "Latest" : undefined}
            tone={attention ? "hit" : "push"}
            style={{ paddingVertical: 4 }}
          />
        )}
      </View>

      {phase === "idle" && (
        <T size={13} color={colors.textSecondary}>
          Downloads and verifies Android APK releases directly inside CourtLens.
        </T>
      )}
      {phase === "checking" && (
        <Callout tone="push">Checking GitHub Releases…</Callout>
      )}
      {phase === "up-to-date" && (
        <Callout tone="hit">Up to date on v{APP_VERSION}.</Callout>
      )}
      {(phase === "available" || phase === "needs-install") && (
        <Callout tone="hit">
          New release available: {title || `v${version}`}
          {sizeMb ? ` · ${sizeMb}` : ""}
        </Callout>
      )}
      {phase === "downloading" && (
        <View style={{ gap: 6 }}>
          <View
            style={{
              height: 6,
              borderRadius: radii.pill,
              backgroundColor: colors.surfaceElevated,
              overflow: "hidden",
            }}
          >
            <View
              style={{
                height: "100%",
                width: `${percent ?? 0}%`,
                backgroundColor: colors.accent,
              }}
            />
          </View>
          <T size={12} tabular color={colors.textSecondary}>
            Downloading v{version} · {percent ?? 0}%
            {sizeMb ? ` of ${sizeMb}` : ""}
          </T>
        </View>
      )}
      {phase === "ready" && (
        <Callout tone="hit">
          CourtLens v{version} is verified and ready to install.
        </Callout>
      )}
      {phase === "error" && (
        <Callout tone="miss">{message || "Update check failed."}</Callout>
      )}

      <View style={row}>
        <Button
          primary={attention}
          pill
          icon={attention ? Download : RefreshCw}
          onPress={onOpen}
        >
          {busy && phase === "checking" ? "Checking…" : actionLabel}
        </Button>
        <Button
          pill
          icon={ExternalLink}
          onPress={() =>
            Linking.openURL(releaseUrl || RELEASES_PAGE_URL).catch(() => {})
          }
        >
          View on GitHub
        </Button>
      </View>
    </Card>
  );
}

function today() {
  return new Date().toDateString();
}
function initial() {
  try {
    return JSON.parse(read() || "{}");
  } catch {
    return { failed: true };
  }
}

export default function App() {
  const [fontsLoaded, fontError] = useFonts({
    BarlowCondensed_600SemiBold,
    BarlowCondensed_700Bold,
    BarlowCondensed_800ExtraBold,
    Barlow_400Regular,
    Barlow_500Medium,
    Barlow_600SemiBold,
    Barlow_700Bold,
  });
  useEffect(() => {
    if (fontsLoaded || fontError) SplashScreen.hide();
  }, [fontsLoaded, fontError]);

  const [stored] = useState(initial);
  const [mode, setMode] = useState(stored.mode === "Light" ? "Light" : "Dark");
  const { colors } = themes[mode];
  const [tab, select] = useState("Board"),
    [demo, preview] = useState(!stored.date);
  const [rows, change] = useState(stored.date === today() ? stored.rows : []),
    [bans, ban] = useState(stored.bans || []);
  const [name, type] = useState(""),
    [draft, edit] = useState(empty),
    [error, fail] = useState(""),
    [day, date] = useState(today);
  const [storageError, warn] = useState(stored.failed);
  const defaultApiUrl = (process.env.EXPO_PUBLIC_API_URL || "").trim();
  const [apiUrl, setApiUrl] = useState(stored.apiUrl || defaultApiUrl);
  const [apiDraft, setApiDraft] = useState(stored.apiUrl || defaultApiUrl);
  const [apiNotice, setApiNotice] = useState("");
  const [chatContext, setChatContext] = useState(null);
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const updateState = useUpdateState(appUpdater);
  const updateMemory = useRef(null);
  if (updateMemory.current === null) {
    updateMemory.current = readUpdateMemory();
  }
  const [updateSheet, setUpdateSheet] = useState(null);
  const offeredVersion = useRef(null);
  const scroll = useRef();

  const rememberUpdate = (next) => {
    updateMemory.current = next;
    saveUpdateMemory(next);
  };

  useEffect(() => {
    const wn = whatsNewToShow(updateMemory.current, APP_VERSION);
    rememberUpdate(markSeen(updateMemory.current, APP_VERSION));
    if (wn) setUpdateSheet({ mode: "whats-new", whatsNew: wn });

    const autoCheck = (force) => {
      const at = Date.now();
      if (!force && !shouldAutoCheck(updateMemory.current, at)) return;
      rememberUpdate({ ...updateMemory.current, lastAutoCheckAt: at });
      void appUpdater.check({ quiet: true });
    };

    autoCheck(true);
    const sub = AppState.addEventListener("change", (next) => {
      if (next === "active") autoCheck(false);
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (updateSheet || !updateState.version) return;
    const keyTag = `${updateState.version}:${updateState.phase}`;
    if (offeredVersion.current === keyTag) return;
    if (!shouldPrompt(updateState, updateMemory.current)) return;
    offeredVersion.current = keyTag;
    setUpdateSheet({ mode: "update" });
  }, [updateSheet, updateState]);

  const openUpdateSheet = () => {
    const cur = appUpdater.getState();
    if (
      cur.phase === "idle" ||
      cur.phase === "up-to-date" ||
      (cur.phase === "error" && !cur.version)
    ) {
      void appUpdater.check();
    }
    setUpdateSheet({ mode: "update" });
  };

  const closeUpdateSheet = (later) => {
    if (later && updateSheet?.mode === "update" && updateState.version) {
      rememberUpdate({
        ...updateMemory.current,
        snoozedVersion: updateState.version,
        snoozedUntil: Date.now() + SNOOZE_MS,
      });
    }
    setUpdateSheet(null);
  };

  const onApplyingUpdate = (applied) => {
    if (!applied?.version) return;
    rememberUpdate({
      ...updateMemory.current,
      whatsNew: {
        version: applied.version,
        title: applied.title,
        notes: applied.notes,
      },
    });
  };

  useEffect(() => {
    const showEvent =
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent =
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";
    const s1 = Keyboard.addListener(showEvent, () => setKeyboardVisible(true));
    const s2 = Keyboard.addListener(hideEvent, () => setKeyboardVisible(false));
    return () => {
      s1.remove();
      s2.remove();
    };
  }, []);

  useEffect(() => {
    const id = setInterval(() => {
      if (day !== today()) {
        date(today());
        change([]);
        edit(empty);
      }
    }, 30000);
    return () => clearInterval(id);
  }, [day]);

  useEffect(() => {
    if (!stored.failed && (!demo || bans.length || stored.date || apiUrl || mode !== stored.mode))
      try {
        save(JSON.stringify({ rows, bans, date: demo ? stored.date : day, apiUrl, mode }));
        warn(false);
      } catch {
        warn(true);
      }
  }, [rows, bans, demo, day, apiUrl, mode]);

  function go(t) {
    select(t);
    scroll.current?.scrollTo({ y: 0, animated: false });
  }

  const b = board(demo ? sample : rows, bans);

  function set(k, v) {
    edit({ ...draft, [k]: v, verified: k === "verified" ? v : false });
    fail("");
  }

  function field(k, title, placeholder, num = false) {
    return (
      <Field
        label={title}
        value={draft[k]}
        set={(v) => set(k, v)}
        placeholder={placeholder}
        keyboardType={num ? "decimal-pad" : "default"}
      />
    );
  }

  function add() {
    const p = { ...draft, log: parseLog(draft.games) };
    for (const k of ["volume", "rate", "d7", "season", "line", "odds"])
      p[k] = Number(p[k]);
    if (bans.some((n) => key(n) === key(p.player)))
      return fail("Player is on your ban list.");
    if (!grade(p))
      return fail(
        "Check every field. Enter seven whole stats, positive metrics and decimal odds above 1.",
      );
    const same = (x) =>
      key(x.player) === key(p.player) &&
      x.market === p.market &&
      x.side === p.side &&
      x.line === p.line;
    change([...rows.filter((x) => !same(x)), p]);
    edit(empty);
    preview(false);
    go("Board");
  }

  return (
    <ThemeContext.Provider value={themes[mode]}>
    <SafeAreaProvider>
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.canvas }}>
        <StatusBar barStyle={mode === "Light" ? "dark-content" : "light-content"} backgroundColor={colors.canvas} />
        <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
          <View
            style={{
              width: "100%",
              maxWidth: 620,
              alignSelf: "center",
              flex: 1,
            }}
          >
            <View
              style={{
                ...row,
                flexWrap: "nowrap",
                paddingHorizontal: spacing.lg,
                paddingVertical: spacing.md,
              }}
            >
              <View
                style={{
                  backgroundColor: colors.surface,
                  borderColor: colors.borderAccent,
                  borderWidth: 1,
                  borderRadius: 11,
                  padding: 4,
                }}
              >
                <Image
                  source={logo}
                  accessible={false}
                  resizeMode="contain"
                  fadeDuration={0}
                  style={{ width: 28, height: 28 }}
                />
              </View>
              <T
                display
                uppercase
                weight="800"
                size={24}
                letterSpacing={0.6}
                color={colors.textPrimary}
                style={{ flex: 1 }}
              >
                CourtLens
              </T>
              <Button
                primary
                pill
                icon={Plus}
                onPress={() => {
                  edit(empty);
                  fail("");
                  go("Entry");
                }}
              >
                Add prop
              </Button>
            </View>

            <ScrollView
              ref={scroll}
              keyboardShouldPersistTaps="handled"
              style={{ display: tab === "Chat" ? "none" : "flex", flex: 1 }}
              contentContainerStyle={{
                padding: spacing.lg,
                gap: spacing.cardGap,
                paddingBottom: keyboardVisible ? spacing.lg : spacing.scrollBottom,
              }}
            >
              {storageError && (
                <Callout tone="warn">
                  Storage unavailable. Changes may be lost.
                </Callout>
              )}

              {tab === "Board" && (
                <>
                  <Choice
                    variant="segmented"
                    items={["My slate", "Example"]}
                    value={demo ? "Example" : "My slate"}
                    set={(v) => preview(v === "Example")}
                  />

                  <Card variant="hero">
                    <T
                      display
                      bold
                      uppercase
                      size={12}
                      letterSpacing={1}
                      color={colors.accent}
                    >
                      {demo
                        ? "Example  /  Fictional Data"
                        : day.toUpperCase() + "  /  Manual"}
                    </T>
                    <T display bold size={22} color={colors.textPrimary}>
                      Research Scoreboard
                    </T>
                    <View style={{ flexDirection: "row", gap: spacing.sm }}>
                      {[
                        [b.ranked.length, "Ranked Picks", colors.accent],
                        [b.prelims.length, "Prelims", colors.warnText],
                        [b.all.length, "Reviewed", colors.textPrimary],
                      ].map(([n, s, accentColor]) => (
                        <View
                          key={s}
                          style={{
                            flex: 1,
                            backgroundColor: colors.surfaceElevated,
                            borderRadius: radii.tile,
                            borderWidth: 1,
                            borderColor: colors.borderSubtle,
                            paddingVertical: 10,
                            paddingHorizontal: 10,
                            gap: 2,
                          }}
                        >
                          <T
                            display
                            weight="800"
                            tabular
                            size={34}
                            lineHeight={38}
                            color={accentColor}
                          >
                            {n}
                          </T>
                          <T
                            display
                            uppercase
                            weight="600"
                            size={11}
                            letterSpacing={0.7}
                            color={colors.textSecondary}
                          >
                            {s}
                          </T>
                        </View>
                      ))}
                    </View>
                  </Card>

                  {!!b.teammates.length && (
                    <Callout tone="warn">
                      Shared minutes and usage risk ·{" "}
                      {Array.from(
                        new Set(b.teammates.map((x) => x.player)),
                      ).join(", ")}
                      . Review returns before combining plays.
                    </Callout>
                  )}

                  <T
                    display
                    bold
                    uppercase
                    size={18}
                    letterSpacing={0.5}
                    color={colors.textPrimary}
                  >
                    {b.ranked.length} Ranked Picks
                  </T>

                  {!b.ranked.length && (
                    <Card>
                      <T color={colors.textSecondary}>
                        No verified line reached 80. Add a prop or compare a
                        lower milestone.
                      </T>
                    </Card>
                  )}

                  {b.ranked.map((p, i) => (
                    <Pick key={i} p={p} />
                  ))}

                  {!!b.prelims.length && (
                    <T
                      display
                      bold
                      uppercase
                      size={18}
                      letterSpacing={0.5}
                      color={colors.warnText}
                    >
                      Prelims · 70–79
                    </T>
                  )}

                  {b.prelims.map((p, i) => (
                    <Pick key={i} p={p} />
                  ))}

                  <Slip b={b} />

                  {!demo && rows.length > 0 && (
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
                          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                            <Headshot player={p.player} size={30} optional />
                            <TeamLogo team={p.team} size={18} optional />
                            <T size={14} tabular color={colors.textPrimary} style={{ flex: 1 }}>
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
                                  : grade(p).tier}
                              </T>
                            </T>
                          </View>
                          <View style={row}>
                            <Button
                              onPress={() => {
                                edit({ ...p, verified: false });
                                fail("");
                                go("Entry");
                              }}
                            >
                              Review / alternate
                            </Button>
                            <Button
                              destructive
                              onPress={() =>
                                change(rows.filter((_, j) => j !== i))
                              }
                            >
                              Remove
                            </Button>
                          </View>
                        </View>
                      ))}
                    </Card>
                  )}
                </>
              )}

              {tab === "Entry" && (
                <Card>
                  <T display bold size={22} color={colors.textPrimary}>
                    Research a line
                  </T>
                  <T color={colors.textSecondary}>
                    Use today’s verified numbers. A different line creates a
                    separate candidate.
                  </T>
                  <View style={row}>
                    {field("player", "Player")}
                    {field("position", "Position", "PG")}
                  </View>
                  <View style={row}>
                    {field("team", "Team", "BOS")}
                    {field("opponent", "Opponent", "NYK")}
                  </View>
                  {(draft.player.trim() ||
                    draft.team.trim() ||
                    draft.opponent.trim()) && (
                    <View
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 8,
                      }}
                    >
                      <Headshot player={draft.player} size={34} optional />
                      <TeamLogo team={draft.team} size={22} optional />
                      <TeamLogo team={draft.opponent} size={22} optional />
                    </View>
                  )}
                  <Choice
                    items={["PTS", "REB", "AST"]}
                    value={draft.market}
                    set={(v) => set("market", v)}
                  />
                  <Choice
                    items={["Over", "Under", "At least"]}
                    value={draft.side}
                    set={(v) => set("side", v)}
                  />
                  <View style={row}>
                    {field("line", "Line", "21.5", true)}
                    {field("odds", "Decimal odds", "1.70", true)}
                  </View>
                  <View style={row}>
                    {field(
                      "games",
                      "Last seven • oldest first",
                      "21, 25, 18, 27, 26, 24, 22",
                    )}
                  </View>
                  <View style={row}>
                    {field(
                      "volume",
                      "L7 avg " + metric[draft.market],
                      null,
                      true,
                    )}
                    {field(
                      "rate",
                      draft.market + " per opportunity",
                      null,
                      true,
                    )}
                  </View>
                  <T
                    display
                    bold
                    uppercase
                    size={12}
                    letterSpacing={0.6}
                    color={colors.textSecondary}
                  >
                    Opponent allowance for this position
                  </T>
                  <View style={row}>
                    {field("d7", "Last 7", null, true)}
                    {field("season", "Season", null, true)}
                  </View>
                  <T display bold size={16} color={colors.textPrimary}>
                    Lineup impact
                  </T>
                  <T size={13} color={colors.textSecondary}>
                    Use Boost only for a verified advantage for this side.
                    Uncertain or restricted players stay on hold.
                  </T>
                  <Choice
                    items={["Unknown", "Active", "Boost", "Returning", "Out"]}
                    value={draft.status}
                    set={(v) => set("status", v)}
                  />
                  <View style={row}>
                    {field(
                      "notes",
                      "Both lineups, key absences, limits, source & time",
                    )}
                  </View>
                  <Button
                    active={draft.verified}
                    onPress={() => set("verified", !draft.verified)}
                  >
                    {draft.verified
                      ? "✓ Verified"
                      : "Confirm both lineups, reports & odds"}
                  </Button>
                  {!!error && <Callout tone="miss">{error}</Callout>}
                  <Button primary pill onPress={add}>
                    Save to my slate
                  </Button>
                </Card>
              )}

              <View
                style={{
                  display: tab === "Stats" ? "flex" : "none",
                  gap: spacing.cardGap,
                }}
              >
                <Stats
                  apiUrl={apiUrl}
                  onPrefillProp={(prefill) => {
                    edit({ ...empty, ...prefill, verified: false });
                    fail("");
                    go("Entry");
                  }}
                  onAskPlayer={(ctx) => {
                    setChatContext(ctx);
                    go("Chat");
                  }}
                />
              </View>

              <View
                style={{
                  display: tab === "Game" ? "flex" : "none",
                  gap: spacing.cardGap,
                }}
              >
                <Game
                  apiUrl={apiUrl}
                  onAskPlayer={(ctx) => {
                    setChatContext(ctx);
                    go("Chat");
                  }}
                />
              </View>

              {tab === "Settings" && (
                <>
                  <Card>
                    <T display bold size={20}>Appearance</T>
                    <Choice items={["Dark", "Light"]} value={mode} set={setMode} variant="segmented" />
                  </Card>
                  <Card>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                      <Server size={18} color={colors.accent} strokeWidth={2.2} />
                      <T display bold size={20} color={colors.textPrimary}>
                        Backend Server
                      </T>
                    </View>
                    <T size={13} color={colors.textSecondary}>
                      Active: {apiBase(apiUrl)}. Leave blank to use the local
                      bridge, or paste your Vercel HTTPS URL.
                    </T>
                    <Field
                      label="HTTPS API Origin (Optional)"
                      value={apiDraft}
                      set={(v) => {
                        setApiDraft(v);
                        setApiNotice("");
                      }}
                      autoCapitalize="none"
                      placeholder="https://your-backend.vercel.app"
                    />
                    {!!apiNotice && (
                      <Callout
                        tone={apiNotice.startsWith("Saved") ? "hit" : "miss"}
                      >
                        {apiNotice}
                      </Callout>
                    )}
                    <View style={row}>
                      <Button
                        primary
                        pill
                        onPress={() => {
                          try {
                            const cleaned = apiBase(apiDraft);
                            const next = apiDraft.trim() ? cleaned : "";
                            setApiUrl(next);
                            setApiDraft(next);
                            setApiNotice(`Saved: ${cleaned}`);
                          } catch (e) {
                            setApiNotice(e.message);
                          }
                        }}
                      >
                        Save URL
                      </Button>
                      <Button
                        pill
                        onPress={() => {
                          setApiUrl("");
                          setApiDraft("");
                          setApiNotice("Saved: http://127.0.0.1:8765");
                        }}
                      >
                        Use Local
                      </Button>
                    </View>
                  </Card>

                  <Card>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                      <ShieldBan size={18} color={colors.accent} strokeWidth={2.2} />
                      <T display bold size={20} color={colors.textPrimary}>
                        Ban list
                      </T>
                    </View>
                    <View style={{ ...row, alignItems: "flex-end" }}>
                      <Field value={name} set={type} label="Player name" />
                      <Button
                        primary
                        pill
                        icon={ShieldBan}
                        onPress={() => {
                          if (
                            key(name) &&
                            !bans.some((n) => key(n) === key(name))
                          )
                            ban([...bans, name.trim()]);
                          type("");
                        }}
                      >
                        Exclude
                      </Button>
                    </View>
                    {bans.map((n) => (
                      <View
                        key={n}
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 8,
                        }}
                      >
                        <Headshot player={n} size={28} optional />
                        <Button
                          icon={RotateCcw}
                          destructive
                          style={{ flex: 1 }}
                          onPress={() => ban(bans.filter((x) => x !== n))}
                        >
                          Restore {n}
                        </Button>
                      </View>
                    ))}
                  </Card>

                  <Update state={updateState} onOpen={openUpdateSheet} />

                  <Card>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                      <SlidersHorizontal size={18} color={colors.accent} strokeWidth={2.2} />
                      <T display bold size={18} color={colors.textPrimary}>
                        Research model
                      </T>
                    </View>
                    <View style={{ flexDirection: "row", gap: 6 }}>
                      {[
                        ["Form", "45"],
                        ["Lineup", "20"],
                        ["Volume", "20"],
                        ["DvP", "15"],
                      ].map(([labelText, pts]) => (
                        <View
                          key={labelText}
                          style={{
                            flex: 1,
                            backgroundColor: colors.surfaceElevated,
                            borderRadius: radii.tile,
                            borderWidth: 1,
                            borderColor: colors.borderSubtle,
                            alignItems: "center",
                            paddingVertical: 8,
                          }}
                        >
                          <T display bold tabular size={18} color={colors.accent}>
                            {pts}
                          </T>
                          <T
                            display
                            uppercase
                            weight="600"
                            size={10}
                            letterSpacing={0.6}
                            color={colors.textMuted}
                          >
                            {labelText}
                          </T>
                        </View>
                      ))}
                    </View>
                    <T size={13} color={colors.textSecondary}>
                      Scores measure research criteria, not win probability.
                      Recheck lines before tip. Manual slates reset at local
                      midnight.
                    </T>
                  </Card>
                </>
              )}
            </ScrollView>

            <View
              style={{
                display: tab === "Chat" ? "flex" : "none",
                flex: 1,
              }}
            >
              <Chat
                apiUrl={apiUrl}
                context={chatContext}
                onClearContext={() => setChatContext(null)}
              />
            </View>

            {!keyboardVisible && (
              <NavDock
                items={["Board", "Stats", "Game", "Chat", "Settings"]}
                value={tab}
                onChange={go}
                icons={{
                  Board: LayoutDashboard,
                  Stats: BarChart3,
                  Game: Swords,
                  Chat: MessageSquare,
                  Settings: Settings,
                }}
              />
            )}

            <UpdateSheet
              visible={!!updateSheet}
              sheet={updateSheet}
              service={appUpdater}
              state={updateState}
              onClose={closeUpdateSheet}
              onApplying={onApplyingUpdate}
            />
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </SafeAreaProvider>
    </ThemeContext.Provider>
  );
}

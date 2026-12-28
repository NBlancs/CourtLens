import { Headshot, TeamLogo } from "./src/Media";
import { EntrySheet } from "./src/EntrySheet";
import React, { useState, useRef, useEffect } from "react";
import {
  Pressable,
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
  ChevronDown,
  ChevronUp,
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

function Picks({ b, emptySlate }) {
  const { colors } = useTheme();
  const [selected, select] = useState(undefined);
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
    <>
      <T display uppercase size={18}>
        {b.ranked.length ? "Ranked Picks 80+" : "0 Ranked Picks"}
      </T>
      {b.ranked.length === 0 && (
        <T color={colors.textSecondary}>
          {emptySlate
            ? "Your slate is empty. Add a prop or send seven games from Stats."
            : b.all.some((p) => p.tier === "Hold")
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
      <View style={{ ...row, justifyContent: "space-between" }}>
        <T display uppercase size={13} color={colors.textSecondary}>
          Experimental scores
        </T>
        <T size={13} color={colors.textSecondary}>
          Bet at your own risk.
        </T>
      </View>
    </>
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

function Update({ state, onOpen, sheetOpen }) {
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
      <View
        style={{ ...row, justifyContent: "space-between", flexWrap: "nowrap" }}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 10,
            flex: 1,
          }}
        >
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
            sublabel={
              attention
                ? "Update"
                : phase === "up-to-date"
                  ? "Latest"
                  : undefined
            }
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
      {phase === "error" && !sheetOpen && (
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
    [draft, edit] = useState(null),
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
        edit(null);
      }
    }, 30000);
    return () => clearInterval(id);
  }, [day]);

  useEffect(() => {
    if (
      !stored.failed &&
      (!demo || bans.length || stored.date || apiUrl || mode !== stored.mode)
    )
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

  const [profiles, setProfiles] = useState({});
  const offsets = useRef({ Stats: [], Game: [] });
  const scrollY = useRef(0);
  function navigateDetail(action) {
    const history = offsets.current[tab];
    let y = 0;
    if (action === "back") y = history.pop() || 0;
    else history.push(scrollY.current);
    setProfiles((prev) => ({ ...prev, [tab]: action === "profile" }));
    requestAnimationFrame(() =>
      scroll.current?.scrollTo({ y, animated: false }),
    );
  }

  function add(draft) {
    const p = { ...draft, log: parseLog(draft.games) };
    for (const k of ["volume", "rate", "d7", "season", "line", "odds"])
      p[k] = Number(p[k]);
    if (bans.some((n) => key(n) === key(p.player)) || !grade(p)) return;
    const same = (x) =>
      key(x.player) === key(p.player) &&
      x.market === p.market &&
      x.side === p.side &&
      x.line === p.line;
    change([...rows.filter((x) => !same(x)), p]);
    edit(null);
    preview(false);
    go("Board");
  }

  return (
    <ThemeContext.Provider value={themes[mode]}>
      <SafeAreaProvider>
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.canvas }}>
          <StatusBar
            barStyle={mode === "Light" ? "dark-content" : "light-content"}
            backgroundColor={colors.canvas}
          />
          <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
            <View
              style={{
                width: "100%",
                maxWidth: 620,
                alignSelf: "center",
                flex: 1,
              }}
            >
              {!profiles[tab] && !(keyboardVisible && tab === "Chat") && (
                <View
                  style={{
                    ...row,
                    flexWrap: "nowrap",
                    paddingHorizontal: spacing.md,
                    paddingVertical: spacing.xs,
                  }}
                >
                  <Image
                    source={logo}
                    accessible={false}
                    resizeMode="contain"
                    fadeDuration={0}
                    style={{ width: 32, height: 32 }}
                  />
                  <T
                    display
                    uppercase
                    weight="800"
                    size={24}
                    letterSpacing={0.6}
                    style={{ flex: 1 }}
                  >
                    CourtLens
                  </T>
                  <Button primary icon={Plus} onPress={() => edit(empty)}>
                    Add prop
                  </Button>
                </View>
              )}

              <ScrollView
                ref={scroll}
                onScroll={(e) => {
                  scrollY.current = e.nativeEvent.contentOffset.y;
                }}
                scrollEventThrottle={32}
                keyboardShouldPersistTaps="handled"
                style={{ display: tab === "Chat" ? "none" : "flex", flex: 1 }}
                contentContainerStyle={{
                  padding: spacing.md,
                  paddingTop: spacing.xs,
                  gap: tab === "Board" ? 6 : spacing.md,
                  paddingBottom: spacing.xxl,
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

                    <T
                      size={12}
                      color={colors.textSecondary}
                      style={{ textAlign: "center" }}
                    >
                      {demo ? "Fictional data" : day + " · Manual"}
                    </T>
                    <Card style={{ gap: 4, paddingVertical: 8 }}>
                      <T display uppercase size={18}>
                        Research Scoreboard
                      </T>
                      <View style={{ flexDirection: "row" }}>
                        {[
                          [b.ranked.length, "Ranked"],
                          [b.prelims.length, "Prelim"],
                          [b.all.length, "Reviewed"],
                        ].map(([n, title], i) => (
                          <View
                            key={title}
                            style={{
                              flex: 1,
                              alignItems: "center",
                              borderLeftWidth: i ? 1 : 0,
                              borderColor: colors.borderSubtle,
                            }}
                          >
                            <T tabular display weight="800" size={28}>
                              {n}
                            </T>
                            <T
                              display
                              uppercase
                              size={13}
                              color={colors.textSecondary}
                            >
                              {title}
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

                    <Picks
                      key={String(demo)}
                      b={b}
                      emptySlate={!demo && !rows.length}
                    />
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
                                    : grade(p).tier}
                                </T>
                              </T>
                            </View>
                            <View style={row}>
                              <Button
                                onPress={() => {
                                  edit({ ...p, verified: false });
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

                <View
                  style={{
                    display: tab === "Stats" ? "flex" : "none",
                    gap: spacing.cardGap,
                  }}
                >
                  <Stats
                    onDepth={navigateDetail}
                    apiUrl={apiUrl}
                    onPrefillProp={(prefill) => {
                      edit({ ...empty, ...prefill, verified: false });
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
                    onDepth={navigateDetail}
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
                      <T display bold size={20}>
                        Appearance
                      </T>
                      <Choice
                        items={["Dark", "Light"]}
                        value={mode}
                        set={setMode}
                        variant="segmented"
                      />
                    </Card>
                    <Card>
                      <View
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 8,
                        }}
                      >
                        <Server
                          size={18}
                          color={colors.accent}
                          strokeWidth={2.2}
                        />
                        <T display bold size={20} color={colors.textPrimary}>
                          Backend Server
                        </T>
                      </View>
                      <T size={13} color={colors.textSecondary}>
                        {apiDraft === apiUrl
                          ? "Leave blank for the local bridge."
                          : "Saved server · " + apiBase(apiUrl)}
                      </T>
                      <Field
                        full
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
                      <View
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 8,
                        }}
                      >
                        <ShieldBan
                          size={18}
                          color={colors.accent}
                          strokeWidth={2.2}
                        />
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

                    <Update
                      sheetOpen={!!updateSheet}
                      state={updateState}
                      onOpen={openUpdateSheet}
                    />

                    <Card>
                      <View
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 8,
                        }}
                      >
                        <SlidersHorizontal
                          size={18}
                          color={colors.accent}
                          strokeWidth={2.2}
                        />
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
                            <T
                              display
                              bold
                              tabular
                              size={18}
                              color={colors.accent}
                            >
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

              {draft && (
                <EntrySheet
                  initial={draft}
                  bans={bans}
                  onSave={add}
                  onClose={() => edit(null)}
                  keyboardVisible={keyboardVisible}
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

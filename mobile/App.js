import { Headshot } from "./src/Media";
import { EntrySheet } from "./src/EntrySheet";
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
import {
  read,
  save,
  readUpdateMemory,
  saveUpdateMemory,
  readPredictionHistory,
  savePredictionHistory,
  readParlayHistory,
  saveParlayHistory,
} from "./src/storage";
import {
  PredictionHistoryCard,
  PredictionHistorySheet,
} from "./src/PredictionHistory";
import {
  ParlayHistoryCard,
  ParlayHistorySheet,
} from "./src/ParlayHistory";
import {
  canRestoreScrollOffset,
  pendingParlayDates,
  pendingResultDates,
  recordParlayPrediction,
  recordPrediction,
  settleParlayHistory,
  settlePredictionHistory,
} from "./src/presentation";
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
import Board from "./src/Board";
import Game from "./src/Game";
import Stats from "./src/Stats";
import Chat from "./src/Chat";

const TABS = ["Board", "Stats", "Game", "Chat", "Settings"];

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
  const [tab, select] = useState("Board");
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
  const [predictionHistory, setPredictionHistory] = useState(() =>
    readPredictionHistory(),
  );
  const [parlayHistory, setParlayHistory] = useState(() =>
    readParlayHistory(),
  );
  const [historySheetOpen, setHistorySheetOpen] = useState(false);
  const [parlaySheetOpen, setParlaySheetOpen] = useState(false);
  const [syncingHistory, setSyncingHistory] = useState(false);
  const [historySyncError, setHistorySyncError] = useState("");
  const predictionHistoryRef = useRef(predictionHistory);
  predictionHistoryRef.current = predictionHistory;
  const parlayHistoryRef = useRef(parlayHistory);
  parlayHistoryRef.current = parlayHistory;
  const apiUrlRef = useRef(apiUrl);
  apiUrlRef.current = apiUrl;
  const lastHistorySyncRef = useRef(0);
  const syncingHistoryRef = useRef(false);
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
      (rows.length || bans.length || stored.date || apiUrl || mode !== stored.mode)
    )
      try {
        save(JSON.stringify({ rows, bans, date: day, apiUrl, mode }));
        warn(false);
      } catch {
        warn(true);
      }
  }, [rows, bans, day, apiUrl, mode]);

  function handleRecordPrediction(game, forecast) {
    setPredictionHistory((prev) => {
      const next = recordPrediction(prev, game, forecast);
      if (next !== prev) {
        predictionHistoryRef.current = next;
        savePredictionHistory(next);
      }
      return next;
    });
  }

  function handleSettlePredictions(results) {
    if (!Array.isArray(results) || !results.length) return;
    setPredictionHistory((prev) => {
      const next = settlePredictionHistory(prev, results);
      if (next !== prev) {
        predictionHistoryRef.current = next;
        savePredictionHistory(next);
      }
      return next;
    });
  }

  function handleRecordParlay(parlay, upcomingGames) {
    setParlayHistory((prev) => {
      const next = recordParlayPrediction(prev, parlay, upcomingGames);
      if (next !== prev) {
        parlayHistoryRef.current = next;
        saveParlayHistory(next);
      }
      return next;
    });
  }

  async function syncPredictionHistory({ quiet = false } = {}) {
    if (syncingHistoryRef.current) return;
    syncingHistoryRef.current = true;
    setSyncingHistory(true);
    if (!quiet) setHistorySyncError("");
    try {
      const base = apiBase(apiUrlRef.current || defaultApiUrl);
      const winnerDates = pendingResultDates(predictionHistoryRef.current);
      const parlayDates = pendingParlayDates(parlayHistoryRef.current);
      const dates = Array.from(new Set([...winnerDates, ...parlayDates]))
        .sort()
        .slice(-14);
      const body = {};
      if (dates.length) body.dates = dates;
      if (parlayDates.length > 0) body.includePlayers = true;
      const res = await fetch(base + "/results", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const raw = await res.text();
      let data = {};
      try {
        data = raw ? JSON.parse(raw) : {};
      } catch {
        data = { error: raw || "Unexpected response from server." };
      }
      if (!res.ok) {
        throw new Error(data.error || "Unable to fetch final NBA results.");
      }
      const results = Array.isArray(data.results) ? data.results : [];
      lastHistorySyncRef.current = Date.now();
      setPredictionHistory((prev) => {
        const next = settlePredictionHistory(prev, results);
        if (next !== prev) {
          predictionHistoryRef.current = next;
          savePredictionHistory(next);
        }
        return next;
      });
      setParlayHistory((prev) => {
        const next = settleParlayHistory(prev, results);
        if (next !== prev) {
          parlayHistoryRef.current = next;
          saveParlayHistory(next);
        }
        return next;
      });
    } catch (e) {
      if (!quiet) {
        setHistorySyncError(
          e.message || "Unable to sync results right now.",
        );
      }
    } finally {
      syncingHistoryRef.current = false;
      setSyncingHistory(false);
    }
  }

  useEffect(() => {
    if (tab !== "Settings") return;
    const hasPending =
      pendingResultDates(predictionHistoryRef.current).length > 0 ||
      pendingParlayDates(parlayHistoryRef.current).length > 0;
    if (hasPending && Date.now() - lastHistorySyncRef.current >= 30000) {
      void syncPredictionHistory({ quiet: false });
    }
  }, [tab]);

  useEffect(() => {
    const maybeQuietSync = () => {
      const hasPending =
        pendingResultDates(predictionHistoryRef.current).length > 0 ||
        pendingParlayDates(parlayHistoryRef.current).length > 0;
      if (hasPending && Date.now() - lastHistorySyncRef.current >= 60000) {
        void syncPredictionHistory({ quiet: true });
      }
    };
    maybeQuietSync();
    const sub = AppState.addEventListener("change", (next) => {
      if (next === "active") maybeQuietSync();
    });
    return () => sub.remove();
  }, []);

  const pendingScrollY = useRef(null);
  const pendingScrollTimer = useRef(null);
  const scrollViewportH = useRef(0);
  const scrollContentH = useRef(0);

  function clearPendingScroll() {
    if (pendingScrollTimer.current) {
      clearTimeout(pendingScrollTimer.current);
      pendingScrollTimer.current = null;
    }
    pendingScrollY.current = null;
  }

  function applyPendingScroll(contentH) {
    const target = pendingScrollY.current;
    if (target === null) return;
    if (!canRestoreScrollOffset(target, contentH, scrollViewportH.current)) {
      return;
    }
    clearPendingScroll();
    scrollY.current = target;
    scroll.current?.scrollTo({ y: target, animated: false });
  }

  useEffect(() => () => clearPendingScroll(), []);

  function go(t) {
    clearPendingScroll();
    select(t);
    scrollY.current = 0;
    scroll.current?.scrollTo({ y: 0, animated: false });
  }

  const b = board(rows, bans);

  const [profiles, setProfiles] = useState({});
  const offsets = useRef({ Board: [], Stats: [], Game: [] });
  const scrollY = useRef(0);
  function navigateDetail(action) {
    const history = offsets.current[tab];
    let y = 0;
    if (action === "back") y = history?.pop() || 0;
    else history?.push(scrollY.current);
    setProfiles((prev) => ({ ...prev, [tab]: action === "profile" }));
    clearPendingScroll();
    pendingScrollY.current = y;
    requestAnimationFrame(() => applyPendingScroll(scrollContentH.current));
    pendingScrollTimer.current = setTimeout(() => {
      if (pendingScrollY.current !== null) {
        const target = pendingScrollY.current;
        clearPendingScroll();
        scrollY.current = target;
        scroll.current?.scrollTo({ y: target, animated: false });
      }
    }, 450);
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
    go("Game");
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
                </View>
              )}

              <ScrollView
                ref={scroll}
                onLayout={(e) => {
                  scrollViewportH.current = e.nativeEvent.layout.height;
                }}
                onContentSizeChange={(_, h) => {
                  scrollContentH.current = h;
                  applyPendingScroll(h);
                }}
                onScrollBeginDrag={clearPendingScroll}
                onScroll={(e) => {
                  if (pendingScrollY.current === null) {
                    scrollY.current = e.nativeEvent.contentOffset.y;
                  }
                }}
                scrollEventThrottle={32}
                keyboardShouldPersistTaps="handled"
                style={{ display: tab === "Chat" ? "none" : "flex", flex: 1 }}
                contentContainerStyle={{
                  padding: spacing.md,
                  paddingTop: spacing.xs,
                  gap: spacing.md,
                  paddingBottom: spacing.xxl,
                }}
              >
                {storageError && (
                  <Callout tone="warn">
                    Storage unavailable. Changes may be lost.
                  </Callout>
                )}

                <View
                  style={{
                    display: tab === "Board" ? "flex" : "none",
                    gap: spacing.cardGap,
                  }}
                >
                  <Board
                    onDepth={navigateDetail}
                    apiUrl={apiUrl}
                    bans={bans}
                    onRecordPrediction={handleRecordPrediction}
                    onSettlePredictions={handleSettlePredictions}
                    onRecordParlay={handleRecordParlay}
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
                    display: tab === "Stats" ? "flex" : "none",
                    gap: spacing.cardGap,
                  }}
                >
                  <Stats
                    onDepth={navigateDetail}
                    apiUrl={apiUrl}
                    onRecordPrediction={handleRecordPrediction}
                    onSettlePredictions={handleSettlePredictions}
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
                    onAddProp={(prefill) => {
                      edit({ ...empty, ...prefill, verified: false });
                    }}
                    pickLabBoard={b}
                    rows={rows}
                    bans={bans}
                    onEditProp={(p) => edit({ ...p, verified: false })}
                    onRemoveProp={(idx) =>
                      change(rows.filter((_, j) => j !== idx))
                    }
                    onAskPlayer={(ctx) => {
                      setChatContext(ctx);
                      go("Chat");
                    }}
                  />
                </View>

                {tab === "Settings" && (
                  <>
                    <PredictionHistoryCard
                      history={predictionHistory}
                      syncing={syncingHistory}
                      syncError={historySyncError}
                      onSync={() => syncPredictionHistory({ quiet: false })}
                      onOpenSheet={() => setHistorySheetOpen(true)}
                    />
                    <ParlayHistoryCard
                      history={parlayHistory}
                      syncing={syncingHistory}
                      syncError={historySyncError}
                      onSync={() => syncPredictionHistory({ quiet: false })}
                      onOpenSheet={() => setParlaySheetOpen(true)}
                    />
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
              <PredictionHistorySheet
                visible={historySheetOpen}
                history={predictionHistory}
                syncing={syncingHistory}
                onSync={() => syncPredictionHistory({ quiet: false })}
                onClose={() => setHistorySheetOpen(false)}
              />
              <ParlayHistorySheet
                visible={parlaySheetOpen}
                history={parlayHistory}
                syncing={syncingHistory}
                onSync={() => syncPredictionHistory({ quiet: false })}
                onClose={() => setParlaySheetOpen(false)}
              />
            </View>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </SafeAreaProvider>
    </ThemeContext.Provider>
  );
}

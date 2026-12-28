import React, { useState, useRef, useEffect } from "react";
import {
  View,
  ScrollView,
  TextInput,
  Linking,
  Pressable,
  Keyboard,
  Platform,
} from "react-native";
import {
  Bot,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Globe,
  Send,
  Trash2,
} from "lucide-react-native";
import {
  T,
  Card,
  Button,
  Badge,
  Callout,
  row,
  useTheme,
  radii,
  spacing,
  fonts,
} from "./ui";
import { apiBase } from "./api";
import { formatChatTime } from "./presentation";
import Markdown from "./Markdown";
import { Headshot, TeamLogo } from "./Media";

const STARTERS = [
  "Today's NBA injury news",
  "Explain PickLab 80+ rules",
  "Key stats for PTS props",
];

function extractMatchupTeams(context) {
  const d = context?.data;
  if (d?.awayTeam || d?.homeTeam) {
    return [d.awayTeam, d.homeTeam].filter(Boolean);
  }
  const text = String(d?.matchup || context?.label || "");
  const m = /\b([A-Z]{2,4})\s*[@vVs.]+\s*([A-Z]{2,4})\b/.exec(text);
  if (m) return [m[1], m[2]];
  return d?.team ? [d.team] : [];
}

export default function Chat({ apiUrl, context, onClearContext }) {
  const { colors } = useTheme();
  const base = apiBase(apiUrl ?? process.env.EXPO_PUBLIC_API_URL);
  const hosted = base.startsWith("https://");

  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [webSearch, setWebSearch] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [openSources, setOpenSources] = useState({});
  const scrollRef = useRef(null);

  useEffect(() => {
    const showEvent =
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const sub = Keyboard.addListener(showEvent, () => {
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
    });
    return () => sub.remove();
  }, []);

  const toggleSources = (idx) => {
    setOpenSources((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  async function send(textOverride) {
    const text = (textOverride ?? draft).trim();
    if (!text || busy) return;
    if (text.length > 4000) {
      setError("Please keep your question under 4000 characters.");
      return;
    }
    setError("");
    const prior = messages;
    setMessages([...prior, { role: "user", content: text }]);
    if (!textOverride) setDraft("");
    setBusy(true);

    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 85000);
    try {
      const response = await fetch(base + "/chat", {
        method: "POST",
        signal: abort.signal,
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          message: text,
          history: prior.slice(-12).map((m) => ({
            role: m.role,
            content: String(m.content || "").slice(0, 8000),
          })),
          context: context?.data || undefined,
          search: webSearch,
        }),
      });
      const raw = await response.text();
      let data = {};
      try {
        data = raw ? JSON.parse(raw) : {};
      } catch {
        data = { error: raw || `Server returned ${response.status}` };
      }
      if (!response.ok || !data.reply) {
        setMessages(prior);
        if (!textOverride) setDraft(text);
        setError(data.error || "Chat request failed. Check backend settings.");
        return;
      }
      setMessages([
        ...prior,
        { role: "user", content: text },
        {
          role: "assistant",
          content: data.reply,
          citations: data.citations || [],
          searched: !!data.searched,
          received: data.received,
          asOf: data.asOf || data.received,
          nbaDate: data.nbaDate,
        },
      ]);
    } catch {
      setMessages(prior);
      if (!textOverride) setDraft(text);
      setError(
        "Chat unavailable or timed out. Verify your backend server in Settings.",
      );
    } finally {
      clearTimeout(timer);
      setBusy(false);
    }
  }

  const contextTeams = extractMatchupTeams(context);
  const contextPlayer = context?.data?.player;
  const todayLabel = new Date().toLocaleDateString([], {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  return (
    <View style={{ flex: 1, paddingHorizontal: spacing.lg, gap: spacing.sm }}>
      <View style={{ gap: 8 }}>
        <View style={{ ...row, justifyContent: "space-between" }}>
          <View>
            <T display uppercase size={17}>
              DeepSeek · {hosted ? "Hosted" : "Local"}
            </T>
            <T size={11} color={colors.textSecondary}>
              {todayLabel}
            </T>
          </View>
          <View style={{ flexDirection: "row", gap: 6 }}>
            <Button
              pill
              icon={Globe}
              active={webSearch}
              onPress={() => setWebSearch(!webSearch)}
              style={{
                minHeight: 44,
                paddingVertical: 5,
                paddingHorizontal: 12,
              }}
            >
              {webSearch ? "Web: ON" : "Web: OFF"}
            </Button>
            {messages.length > 0 && (
              <Button
                pill
                icon={Trash2}
                destructive
                disabled={busy}
                onPress={() => {
                  setMessages([]);
                  setOpenSources({});
                  setError("");
                }}
                style={{
                  minHeight: 44,
                  paddingVertical: 5,
                  paddingHorizontal: 12,
                }}
              >
                Clear
              </Button>
            )}
          </View>
        </View>

        {context && (
          <View style={{ ...row, justifyContent: "space-between" }}>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 6,
                flex: 1,
              }}
            >
              {!!contextPlayer && (
                <Headshot player={contextPlayer} size={28} optional />
              )}
              {contextTeams.map((tc) => (
                <TeamLogo key={String(tc)} team={tc} size={22} optional />
              ))}
              <Badge
                label="Context attached"
                sublabel={context.label || "Matchup / Player"}
                tone="hit"
                style={{ paddingVertical: 4, flexShrink: 1 }}
              />
            </View>
            {onClearContext && (
              <Button
                pill
                onPress={onClearContext}
                style={{
                  minHeight: 44,
                  paddingVertical: 4,
                  paddingHorizontal: 12,
                }}
              >
                Detach
              </Button>
            )}
          </View>
        )}
      </View>

      <ScrollView
        ref={scrollRef}
        style={{ flex: 1 }}
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={() =>
          scrollRef.current?.scrollToEnd({ animated: true })
        }
        contentContainerStyle={{
          gap: spacing.md,
          paddingBottom: spacing.md,
        }}
      >
        {messages.length === 0 && (
          <View style={{ gap: 12, paddingTop: 16 }}>
            <T display bold size={22} color={colors.textPrimary}>
              Ask CourtLens AI
            </T>
            <T size={13} color={colors.textSecondary}>
              Ask about NBA player stats, upcoming matchups, injury updates, or
              PickLab criteria.
            </T>
            <View style={{ gap: 4 }}>
              {STARTERS.map((q) => (
                <Button
                  key={q}
                  style={{
                    justifyContent: "flex-start",
                    backgroundColor: colors.surface,
                  }}
                  disabled={busy}
                  onPress={() => send(q)}
                >
                  {q}
                </Button>
              ))}
            </View>
          </View>
        )}

        {messages.map((m, idx) =>
          m.role === "user" ? (
            <View
              key={idx}
              style={{
                alignSelf: "flex-end",
                maxWidth: "86%",
                backgroundColor: colors.accentMuted,
                borderColor: colors.borderAccent,
                borderWidth: 1,
                borderRadius: radii.card,
                paddingHorizontal: 14,
                paddingVertical: 10,
              }}
            >
              <T size={14} color={colors.textPrimary}>
                {m.content}
              </T>
            </View>
          ) : (
            <Card key={idx}>
              <View style={{ ...row, justifyContent: "space-between" }}>
                <View
                  style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
                >
                  <Bot size={14} color={colors.accent} strokeWidth={2.2} />
                  <T
                    display
                    bold
                    uppercase
                    size={12}
                    letterSpacing={0.8}
                    color={colors.accent}
                  >
                    DeepSeek
                  </T>
                </View>
                <View
                  style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
                >
                  {!!formatChatTime(m.received || m.asOf) && (
                    <T size={11} tabular color={colors.textSecondary}>
                      {formatChatTime(m.received || m.asOf)}
                    </T>
                  )}
                  {m.searched && (
                    <Badge
                      label="Web Search"
                      tone="hit"
                      style={{ paddingVertical: 3 }}
                    />
                  )}
                </View>
              </View>

              <Markdown content={m.content} />

              {!!m.citations?.length && (
                <View
                  style={{
                    backgroundColor: colors.surfaceElevated,
                    borderRadius: radii.tile,
                    borderWidth: 1,
                    borderColor: colors.borderSubtle,
                    overflow: "hidden",
                  }}
                >
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Toggle ${m.citations.length} sources`}
                    accessibilityState={{ expanded: !!openSources[idx] }}
                    onPress={() => toggleSources(idx)}
                    style={({ pressed }) => ({
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                      paddingHorizontal: 12,
                      minHeight: 44,
                      paddingVertical: 9,
                      opacity: pressed ? 0.8 : 1,
                    })}
                  >
                    <View
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 6,
                      }}
                    >
                      <Globe size={13} color={colors.accent} />
                      <T
                        display
                        bold
                        uppercase
                        size={11}
                        letterSpacing={0.7}
                        color={colors.textSecondary}
                      >
                        {`Sources (${m.citations.length})`}
                      </T>
                    </View>
                    {openSources[idx] ? (
                      <ChevronUp size={16} color={colors.accent} />
                    ) : (
                      <ChevronDown size={16} color={colors.accent} />
                    )}
                  </Pressable>

                  {!!openSources[idx] && (
                    <View
                      style={{
                        borderTopWidth: 1,
                        borderColor: colors.borderSubtle,
                        paddingHorizontal: 12,
                        paddingVertical: 10,
                        gap: 8,
                      }}
                    >
                      {m.citations.map((url) => (
                        <Pressable
                          accessibilityRole="link"
                          key={url}
                          onPress={() => Linking.openURL(url).catch(() => {})}
                          style={{
                            flexDirection: "row",
                            minHeight: 44,
                            alignItems: "center",
                            gap: 6,
                          }}
                        >
                          <ExternalLink size={12} color={colors.accent} />
                          <T
                            selectable
                            size={12}
                            color={colors.accent}
                            style={{ flex: 1 }}
                          >
                            {url}
                          </T>
                        </Pressable>
                      ))}
                    </View>
                  )}
                </View>
              )}
            </Card>
          ),
        )}

        {busy && <Callout tone="push">DeepSeek is thinking…</Callout>}
        {!!error && <Callout tone="miss">{error}</Callout>}
      </ScrollView>

      <View
        style={{
          backgroundColor: colors.surface,
          borderRadius: radii.card,
          borderWidth: 1,
          borderColor: colors.borderSubtle,
          padding: 10,
          gap: 6,
          marginBottom: 4,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8 }}>
          <TextInput
            accessibilityLabel="Ask CourtLens AI"
            value={draft}
            onChangeText={setDraft}
            onFocus={() =>
              setTimeout(
                () => scrollRef.current?.scrollToEnd({ animated: true }),
                80,
              )
            }
            multiline
            editable={!busy}
            placeholder="Ask about a player or game"
            placeholderTextColor={colors.textMuted}
            selectionColor={colors.accent}
            style={{
              flex: 1,
              fontFamily: fonts.bodyMedium,
              fontSize: 15,
              color: colors.textPrimary,
              backgroundColor: colors.surfaceElevated,
              borderRadius: radii.input,
              borderWidth: 1,
              borderColor: colors.fieldEdge,
              paddingHorizontal: 12,
              paddingVertical: 10,
              minHeight: 44,
              maxHeight: 110,
            }}
          />
          <Button
            primary
            pill
            icon={Send}
            disabled={busy || !draft.trim()}
            onPress={() => send()}
            style={{ minHeight: 44 }}
          >
            {busy ? "…" : "Send"}
          </Button>
        </View>
        <T size={11} color={colors.textSecondary}>
          {webSearch
            ? "Experimental AI assistant. Verify official lineups and odds before tip."
            : "Web search is OFF — turn Web ON for today's live NBA news."}
        </T>
      </View>
    </View>
  );
}

import React, { useState, useRef } from "react";
import {
  View,
  ScrollView,
  TextInput,
  Linking,
  Pressable,
} from "react-native";
import {
  Bot,
  ExternalLink,
  Globe,
  Send,
  Sparkles,
  Trash2,
} from "lucide-react-native";
import {
  T,
  Card,
  Button,
  Badge,
  Callout,
  row,
  colors,
  radii,
  spacing,
  fonts,
} from "./ui";
import { apiBase } from "./api";

const STARTERS = [
  "Today's NBA injury news",
  "Explain PickLab 80+ rules",
  "Key stats for PTS props",
];

export default function Chat({ apiUrl, context, onClearContext }) {
  const base = apiBase(apiUrl ?? process.env.EXPO_PUBLIC_API_URL);
  const hosted = base.startsWith("https://");

  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [webSearch, setWebSearch] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const scrollRef = useRef(null);

  async function send(textOverride) {
    const text = (textOverride ?? draft).trim();
    if (!text || busy) return;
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
          history: prior.slice(-8).map((m) => ({
            role: m.role,
            content: m.content,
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

  return (
    <View style={{ flex: 1, paddingHorizontal: spacing.lg, gap: spacing.md }}>
      <Card variant="hero" style={{ padding: 14, gap: 10 }}>
        <View style={{ ...row, justifyContent: "space-between" }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Sparkles size={14} color={colors.accent} strokeWidth={2.2} />
            <T
              display
              bold
              uppercase
              size={12}
              letterSpacing={1}
              color={colors.accent}
            >
              DeepSeek AI · {hosted ? "Hosted" : "Local"}
            </T>
          </View>
          <View style={{ flexDirection: "row", gap: 6 }}>
            <Button
              pill
              icon={Globe}
              active={webSearch}
              onPress={() => setWebSearch(!webSearch)}
              style={{ minHeight: 36, paddingVertical: 6, paddingHorizontal: 12 }}
            >
              {webSearch ? "Web: ON" : "Web: OFF"}
            </Button>
            {messages.length > 0 && (
              <Button
                pill
                icon={Trash2}
                destructive
                onPress={() => {
                  setMessages([]);
                  setError("");
                }}
                style={{ minHeight: 36, paddingVertical: 6, paddingHorizontal: 12 }}
              >
                Clear
              </Button>
            )}
          </View>
        </View>

        {context && (
          <View style={{ ...row, justifyContent: "space-between" }}>
            <Badge
              label="Context attached"
              sublabel={context.label || "Matchup / Player"}
              tone="hit"
              style={{ paddingVertical: 4 }}
            />
            {onClearContext && (
              <Button
                pill
                onPress={onClearContext}
                style={{ minHeight: 34, paddingVertical: 4, paddingHorizontal: 12 }}
              >
                Detach
              </Button>
            )}
          </View>
        )}
      </Card>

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
          <Card>
            <T display bold size={19} color={colors.textPrimary}>
              Ask CourtLens AI
            </T>
            <T size={13} color={colors.textSecondary}>
              Ask about NBA player stats, upcoming matchups, injury updates, or
              PickLab criteria.
            </T>
            <View style={row}>
              {STARTERS.map((q) => (
                <Button key={q} pill disabled={busy} onPress={() => send(q)}>
                  {q}
                </Button>
              ))}
            </View>
          </Card>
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
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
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
                {m.searched && (
                  <Badge
                    label="Web Search"
                    tone="hit"
                    style={{ paddingVertical: 3 }}
                  />
                )}
              </View>
              <T selectable size={14} color={colors.textPrimary}>
                {m.content}
              </T>
              {!!m.citations?.length && (
                <View
                  style={{
                    gap: 4,
                    backgroundColor: colors.surfaceElevated,
                    borderRadius: radii.tile,
                    borderWidth: 1,
                    borderColor: colors.borderSubtle,
                    padding: 10,
                  }}
                >
                  <T
                    display
                    uppercase
                    weight="600"
                    size={11}
                    letterSpacing={0.7}
                    color={colors.textSecondary}
                  >
                    Sources
                  </T>
                  {m.citations.map((url) => (
                    <Pressable
                      key={url}
                      onPress={() => Linking.openURL(url).catch(() => {})}
                      style={{
                        flexDirection: "row",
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
          gap: 8,
          marginBottom: 6,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8 }}>
          <TextInput
            accessibilityLabel="Ask CourtLens AI"
            value={draft}
            onChangeText={setDraft}
            multiline
            editable={!busy}
            placeholder="Ask DeepSeek about NBA stats, matchups, or props..."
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
              borderColor: colors.borderSubtle,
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
          Experimental AI assistant. Verify official lineups and odds before tip.
        </T>
      </View>
    </View>
  );
}

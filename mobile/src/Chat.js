import React, { useState } from "react";
import { View, Linking, Pressable } from "react-native";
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
  Field,
  Button,
  Badge,
  Callout,
  row,
  colors,
  radii,
  spacing,
} from "./ui";
import { apiBase } from "./api";

const base = apiBase(process.env.EXPO_PUBLIC_API_URL);
const hosted = base.startsWith("https://");

const STARTERS = [
  "Today's NBA injury news",
  "Explain PickLab 80+ rules",
  "Key stats for PTS props",
];

export default function Chat({
  code: sharedCode,
  setCode: setSharedCode,
  context,
  onClearContext,
}) {
  const [localCode, setLocalCode] = useState("");
  const code = sharedCode !== undefined ? sharedCode : localCode;
  const setCode = setSharedCode || setLocalCode;

  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [webSearch, setWebSearch] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function send(textOverride) {
    const text = (textOverride ?? draft).trim();
    if (!text || busy) return;
    setError("");
    const nextHistory = [...messages, { role: "user", content: text }];
    setMessages(nextHistory);
    if (!textOverride) setDraft("");
    setBusy(true);

    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 85000);
    try {
      const response = await fetch(base + "/chat", {
        method: "POST",
        signal: abort.signal,
        headers: {
          Authorization: "Bearer " + code.trim(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          message: text,
          history: messages.slice(-8).map((m) => ({
            role: m.role,
            content: m.content,
          })),
          context: context?.data || undefined,
          search: webSearch,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error || "Request rejected. Check API settings.");
        return;
      }
      setMessages([
        ...nextHistory,
        {
          role: "assistant",
          content: data.reply,
          citations: data.citations || [],
          searched: !!data.searched,
          received: data.received,
        },
      ]);
    } catch {
      setError(
        "Chat unavailable or timed out. Check the API address and access code.",
      );
    } finally {
      clearTimeout(timer);
      setBusy(false);
    }
  }

  return (
    <>
      <Card variant="hero">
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
            DeepSeek LLM · Research Assistant ({hosted ? "Hosted" : "Local"})
          </T>
        </View>
        <T display bold size={22} color={colors.textPrimary}>
          CourtLens Chat
        </T>
        <T size={13} color={colors.textSecondary}>
          Ask about NBA players, rotations, matchups, or PickLab criteria. Toggle
          live web search for up-to-date news.
        </T>
        <Field
          label={hosted ? "Access token" : "Pairing code"}
          value={code}
          set={setCode}
          secureTextEntry
          autoCapitalize="none"
          placeholder="Paste token"
        />
        <View style={row}>
          <Button
            pill
            icon={Globe}
            active={webSearch}
            onPress={() => setWebSearch(!webSearch)}
          >
            {webSearch ? "Web Search: ON" : "Web Search: OFF"}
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
            >
              Clear
            </Button>
          )}
        </View>
      </Card>

      {context && (
        <Card variant="ranked">
          <View style={{ ...row, justifyContent: "space-between" }}>
            <Badge
              label="Context attached"
              sublabel={context.label || "Player"}
              tone="hit"
            />
            {onClearContext && (
              <Button pill onPress={onClearContext}>
                Clear context
              </Button>
            )}
          </View>
        </Card>
      )}

      {messages.length === 0 && (
        <Card>
          <T
            display
            bold
            uppercase
            size={12}
            letterSpacing={0.7}
            color={colors.textSecondary}
          >
            Quick questions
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
                <Badge label="Web Search" tone="hit" style={{ paddingVertical: 3 }} />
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
                    style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
                  >
                    <ExternalLink size={12} color={colors.accent} />
                    <T selectable size={12} color={colors.accent} style={{ flex: 1 }}>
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

      <Card>
        <Field
          label="Ask CourtLens AI"
          value={draft}
          set={setDraft}
          multiline
          editable={!busy}
          placeholder="Ask DeepSeek about NBA stats, matchups, or props..."
        />
        <Button
          primary
          pill
          icon={Send}
          disabled={busy || !draft.trim()}
          onPress={() => send()}
        >
          {busy ? "Sending…" : "Send"}
        </Button>
        <T size={12} color={colors.textSecondary}>
          Experimental AI assistant. Verify official lineups and odds before tip.
        </T>
      </Card>
    </>
  );
}

import React, { useMemo } from "react";
import { View, Text, ScrollView, Linking } from "react-native";
import { T, useTheme, fonts, radii } from "./ui";
import { parseMarkdown } from "./markdownParser";

function openLink(url) {
  if (/^https?:\/\//i.test(url)) {
    Linking.openURL(url).catch(() => {});
  }
}

function renderSpans(spans, colors) {
  return spans.map((span, idx) => {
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
        <Text key={idx} style={{ fontStyle: "italic", color: colors.textSecondary }}>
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
            backgroundColor: colors.canvas,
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
          style={{ color: colors.accent, textDecorationLine: "underline" }}
        >
          {span.text}
        </Text>
      );
    }
    return <React.Fragment key={idx}>{span.text}</React.Fragment>;
  });
}

export default function Markdown({ content }) {
  const { colors } = useTheme();
  const blocks = useMemo(() => parseMarkdown(content), [content]);
  if (!blocks.length) return null;

  return (
    <View style={{ gap: 8 }}>
      {blocks.map((block, idx) => {
        if (block.kind === "heading") {
          const size = block.level === 1 ? 18 : block.level === 2 ? 16 : 14;
          return (
            <T
              key={idx}
              display
              bold
              size={size}
              color={block.level <= 2 ? colors.accent : colors.textPrimary}
              style={{ marginTop: idx === 0 ? 0 : 4 }}
            >
              {renderSpans(block.spans, colors)}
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
              <T size={13} color={colors.accent} style={{ width: 18 }}>
                {marker}
              </T>
              <T
                selectable
                size={14}
                lineHeight={20}
                color={colors.textPrimary}
                style={{ flex: 1 }}
              >
                {renderSpans(block.spans, colors)}
              </T>
            </View>
          );
        }

        if (block.kind === "table") {
          return (
            <ScrollView
              key={idx}
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{
                borderRadius: radii.tile,
                borderWidth: 1,
                borderColor: colors.borderSubtle,
                backgroundColor: colors.canvas,
              }}
            >
              <View>
                <View
                  style={{
                    flexDirection: "row",
                    backgroundColor: colors.surface,
                    borderBottomWidth: 1,
                    borderColor: colors.borderSubtle,
                  }}
                >
                  {block.headers.map((h, ci) => (
                    <View
                      key={ci}
                      style={{
                        minWidth: 88,
                        paddingHorizontal: 10,
                        paddingVertical: 7,
                      }}
                    >
                      <T
                        display
                        bold
                        uppercase
                        size={11}
                        letterSpacing={0.6}
                        color={colors.accent}
                      >
                        {h}
                      </T>
                    </View>
                  ))}
                </View>
                {block.rows.map((cells, ri) => (
                  <View
                    key={ri}
                    style={{
                      flexDirection: "row",
                      backgroundColor:
                        ri % 2 === 0 ? colors.canvas : colors.surfaceElevated,
                      borderTopWidth: ri === 0 ? 0 : 1,
                      borderColor: colors.borderSubtle,
                    }}
                  >
                    {block.headers.map((_, ci) => (
                      <View
                        key={ci}
                        style={{
                          minWidth: 88,
                          paddingHorizontal: 10,
                          paddingVertical: 7,
                        }}
                      >
                        <T size={12} tabular color={colors.textPrimary}>
                          {cells[ci] ?? "—"}
                        </T>
                      </View>
                    ))}
                  </View>
                ))}
              </View>
            </ScrollView>
          );
        }

        if (block.kind === "code") {
          return (
            <View
              key={idx}
              style={{
                backgroundColor: colors.canvas,
                borderRadius: radii.tile,
                borderWidth: 1,
                borderColor: colors.borderSubtle,
                padding: 10,
              }}
            >
              <T selectable size={12} tabular color={colors.accent}>
                {block.text}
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
              <T selectable size={13} lineHeight={19} color={colors.textSecondary}>
                {renderSpans(block.spans, colors)}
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
                marginVertical: 2,
              }}
            />
          );
        }

        return (
          <T
            key={idx}
            selectable
            size={14}
            lineHeight={20}
            color={colors.textPrimary}
          >
            {renderSpans(block.spans, colors)}
          </T>
        );
      })}
    </View>
  );
}

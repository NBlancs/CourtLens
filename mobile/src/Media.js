import React from "react";
import { Image, View } from "react-native";
import { User, Shield } from "lucide-react-native";
import { useTheme, radii } from "./ui";
import { playerKey, teamKey } from "./mediaLookup";
import { teams, players } from "../assets/nba";

export function TeamLogo({ team, size = 32, optional = false }) {
  const { colors } = useTheme();
  const source = teams[teamKey(team)];
  if (!source && optional) return null;
  return source ? (
    <Image
      accessible={false}
      source={source}
      resizeMode="contain"
      fadeDuration={0}
      style={{ width: size, height: size }}
    />
  ) : (
    <Shield size={size} color={colors.textMuted} />
  );
}

export function Headshot({
  player,
  size = 40,
  optional = false,
  portrait = false,
}) {
  const { colors } = useTheme();
  const source = players[playerKey(player)];
  if (!source && optional) return null;
  if (portrait) {
    return source ? (
      <Image
        accessible={false}
        source={source}
        resizeMode="contain"
        fadeDuration={0}
        style={{
          width: Math.round(size * (260 / 190)),
          height: size,
          filter: "grayscale(1)",
        }}
      />
    ) : (
      <User size={size * 0.75} color={colors.bannerText} />
    );
  }
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: radii.stripCell,
        overflow: "hidden",
        backgroundColor: colors.surface,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {source ? (
        <Image
          accessible={false}
          source={source}
          resizeMode="cover"
          fadeDuration={0}
          style={{ width: size, height: size }}
        />
      ) : (
        <User size={size * 0.6} color={colors.textMuted} />
      )}
    </View>
  );
}

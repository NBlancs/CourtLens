const colors = {
  // Core brand swatches (designs.md)
  canvas: "#0A0C09",
  surface: "#1B1F1A",
  accentMuted: "#2D3F0E",
  accent: "#8CB31D",

  // Derived neutrals (green-black undertone)
  surfaceElevated: "#242922",
  surfaceSlip: "#141A0E",
  borderSubtle: "#2A3027",
  borderAccent: "rgba(140, 179, 29, 0.55)",
  textPrimary: "#F4F7F0",
  textSecondary: "#9BA695",
  textMuted: "#687362",
  textOnAccent: "#0A0C09",

  // Semantic status tokens
  hitBg: "#2D3F0E",
  hitText: "#8CB31D",
  hitBorder: "#8CB31D",
  warnBg: "#332A10",
  warnText: "#E5B84B",
  warnBorder: "rgba(229, 184, 75, 0.45)",
  pushBg: "#242922",
  pushText: "#9BA695",
  pushBorder: "#3A4237",
  missBg: "#361918",
  missText: "#E85D56",
  missBorder: "rgba(232, 93, 86, 0.45)",
};

const fonts = {
  displaySemiBold: "BarlowCondensed_600SemiBold",
  displayBold: "BarlowCondensed_700Bold",
  displayExtraBold: "BarlowCondensed_800ExtraBold",
  bodyRegular: "Barlow_400Regular",
  bodyMedium: "Barlow_500Medium",
  bodySemiBold: "Barlow_600SemiBold",
  bodyBold: "Barlow_700Bold",
};

const radii = {
  card: 20,
  tile: 12,
  stripCell: 8,
  input: 12,
  button: 12,
  pill: 999,
};

const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  cardGap: 14,
  scrollBottom: 96,
};

const tabular = { fontVariant: ["tabular-nums"] };

const type = {
  heroMetric: {
    fontFamily: fonts.displayExtraBold,
    fontSize: 36,
    lineHeight: 40,
    letterSpacing: 0,
    ...tabular,
  },
  screenTitle: {
    fontFamily: fonts.displayExtraBold,
    fontSize: 24,
    lineHeight: 28,
    letterSpacing: 0.4,
  },
  cardTitle: {
    fontFamily: fonts.displayBold,
    fontSize: 20,
    lineHeight: 24,
    letterSpacing: 0.2,
  },
  sectionHeader: {
    fontFamily: fonts.displayBold,
    fontSize: 18,
    lineHeight: 22,
    letterSpacing: 0.4,
  },
  statValue: {
    fontFamily: fonts.displayBold,
    fontSize: 16,
    lineHeight: 20,
    letterSpacing: 0.2,
    ...tabular,
  },
  body: {
    fontFamily: fonts.bodyMedium,
    fontSize: 14,
    lineHeight: 20,
    letterSpacing: 0,
  },
  label: {
    fontFamily: fonts.displayBold,
    fontSize: 13,
    lineHeight: 16,
    letterSpacing: 0.5,
  },
  micro: {
    fontFamily: fonts.displaySemiBold,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 0.8,
  },
};

function makeTheme(palette, brightCells = false) {
  const colors = {
    ...palette,
    banner: "#2D3F0E",
    bannerText: "#F4F7F0",
    segmentBg: brightCells ? palette.accent : palette.hitBg,
    segmentText: brightCells ? palette.textOnAccent : palette.hitText,
    dockActiveBg: "#2D3F0E",
    dockActiveText: brightCells ? palette.hitText : "#F4F7F0",
    evidenceBg: brightCells ? palette.surfaceSlip : palette.surface,
    fieldEdge: palette.textSecondary,
    scrim: "rgba(10, 12, 9, 0.62)",
  };
  const statusStyles = {
    hit: {
      backgroundColor: colors.hitBg,
      borderColor: colors.hitBorder,
      color: colors.hitText,
    },
    warn: {
      backgroundColor: colors.warnBg,
      borderColor: colors.warnBorder,
      color: colors.warnText,
    },
    push: {
      backgroundColor: colors.pushBg,
      borderColor: colors.pushBorder,
      color: colors.pushText,
    },
    miss: {
      backgroundColor: colors.missBg,
      borderColor: colors.missBorder,
      color: colors.missText,
    },
  };

  const buttonStyles = {
    primary: {
      backgroundColor: colors.accent,
      borderColor: colors.accent,
      borderWidth: 0,
      color: colors.textOnAccent,
    },
    secondary: {
      backgroundColor: colors.surfaceElevated,
      borderColor: colors.borderSubtle,
      borderWidth: 1,
      color: colors.textPrimary,
    },
    active: {
      backgroundColor: colors.accentMuted,
      borderColor: colors.accent,
      borderWidth: 1.5,
      color: colors.accent,
    },
    destructive: {
      backgroundColor: colors.missBg,
      borderColor: colors.missBorder,
      borderWidth: 1,
      color: colors.missText,
    },
  };
  const logStyles = { ...statusStyles };
  if (brightCells) {
    for (const outcome of ["hit", "miss"]) {
      logStyles[outcome] = {
        backgroundColor: statusStyles[outcome].color,
        color: colors.canvas,
      };
    }
  }
  return { colors, statusStyles, buttonStyles, logStyles };
}

const themes = {
  Dark: makeTheme({
    ...colors,
    textMuted: colors.textSecondary,
    accent: "#A6CA43",
    hitText: "#A6CA43",
    missText: "#F48079",
  }, true),
  Light: makeTheme({
    ...colors,
    canvas: "#EAF0E5", surface: colors.textPrimary, surfaceElevated: "#E3EBDD",
    surfaceSlip: "#E7EFD8", borderSubtle: "#B6C3AC", borderAccent: colors.accentMuted,
    textPrimary: colors.canvas, textSecondary: "#394634", textMuted: "#485640",
    accent: colors.accentMuted, accentMuted: "#DCE9C5", textOnAccent: colors.textPrimary,
    hitBg: "#DCE9C5", hitText: colors.accentMuted, hitBorder: colors.accentMuted,
    warnBg: "#FAEBC6", warnText: "#694900", warnBorder: "#916918",
    pushBg: "#E3EBDD", pushText: "#394634", pushBorder: "#77886A",
    missBg: "#FBE1DE", missText: "#812C27", missBorder: "#AE514A",
  }),
};
const {statusStyles, buttonStyles} = themes.Dark;

module.exports = {
  themes,
  colors,
  fonts,
  radii,
  spacing,
  tabular,
  type,
  statusStyles,
  buttonStyles,
};

# CourtLens Design System (`designs.md`)

This document is the single source of truth for **CourtLens**'s visual identity, color tokens, typography, spacing, and UI components across React Native / Expo (`mobile`) and web previews. Every feature, screen, button, input, card, badge, and navigation element must follow this specification.

---

## 1. Brand Direction & Visual Language

- **Theme**: Dark-first, high-contrast NBA broadcast & sportsbook-grade research interface.
- **Layout Archetype**: Deep obsidian canvas (`#0A0C09`) with elevated slate cards (`#1B1F1A`), pill segmented toggles, bordered filter chips, dense tabular stat/line tiles, and a floating pill bottom navigation dock.
- **Research-First Clarity**: Visual hierarchy separates **Ranked Picks (80+)**, **Prelims (70–79)**, and the **Betting Slip Recommendation** without sportsbook clutter or wager-placement chrome. Experimental labels and risk reminders remain legible at all times.

---

## 2. Color Palette

### Appearance modes

Settings offers Dark (default) and Light. Use the active theme from `useTheme()` in every screen, sheet and shared primitive. Keep the splash and launcher on the original brand colors. Light uses green-tinted surfaces, obsidian text and Court Olive actions. Dark uses brighter derived accents and secondary text for placeholders. Use the paired foreground and fill from the same semantic token set in `mobile/src/theme.js`. Test normal text, active states and status labels at a minimum contrast ratio of 4.5 to 1. Use a text label for availability in both modes.

### Core Brand Swatches

| Token | Name | Hex | RGB | Primary Usage |
| --- | --- | --- | --- | --- |
| `canvas` | **Obsidian Court** | `#0A0C09` | `rgb(10, 12, 9)` | Primary app background, `SafeAreaView` fill, deep recesses |
| `surface` | **Charcoal Slate** | `#1B1F1A` | `rgb(27, 31, 26)` | Elevated cards, form containers, bottom nav dock, modal sheets |
| `accentMuted` | **Court Olive** | `#2D3F0E` | `rgb(45, 63, 14)` | Active pill fills, Ranked (80+) badge backgrounds, selected chip fills, hero card subtle tint |
| `accent` | **CourtLens Volt** | `#8CB31D` | `rgb(140, 179, 29)` | Primary CTAs (`+ Add prop`, `Save to my slate`, `Load NBA stats`), active toggles, active nav indicator, score highlights, focus borders, basketball C logo |

### Derived Neutrals (Green-Black Undertone)

| Token | Hex | Usage |
| --- | --- | --- |
| `surfaceElevated` | `#242922` | Inner stat/odds tiles, secondary/inactive buttons, text input backgrounds |
| `surfaceSlip` | `#141A0E` | Betting Slip Recommendation dark olive-tinted container |
| `borderSubtle` | `#2A3027` | Default `1px` card, dock, and input outlines |
| `borderAccent` | `rgba(140, 179, 29, 0.55)` | Selected chips, focused inputs, Ranked (80+) card accents |
| `textPrimary` | `#F4F7F0` | Primary text on `#0A0C09` and `#1B1F1A` |
| `textSecondary` | `#9BA695` | Secondary labels, matchup metadata, timestamps, captions |
| `textMuted` | `#687362` | Input placeholders, disabled labels, table/column headers (`L7`, `DVP`, `OPP`) |
| `textOnAccent` | `#0A0C09` | Bold dark text/icons placed on `#8CB31D` primary CTAs |

### Semantic Status Tokens (Dark-Mode Tuned)

| State | Fill | Text / Icon | Border | Usage |
| --- | --- | --- | --- | --- |
| **Hit / Verified / Ranked (80+)** | `#2D3F0E` | `#8CB31D` | `#8CB31D` (or `borderAccent`) | Ranked score badge, L7 hit tile, verified button state |
| **Prelim (70–79) / Warning / Teammate Risk** | `#332A10` | `#E5B84B` | `rgba(229, 184, 75, 0.45)` | Prelim score badge, shared minutes/usage warning |
| **Push / Neutral / Hold** | `#242922` | `#9BA695` | `#3A4237` | L7 push tile, hold/unknown lineup status |
| **Miss / Error / Banned / Out** | `#361918` | `#E85D56` | `rgba(232, 93, 86, 0.45)` | L7 miss tile, validation/bridge errors, ban/remove actions |

---

## 3. Typography (NBA-esque Athletic System)

### Font Families

- **Display / Scoreboard / Jersey Font**: **Barlow Condensed** (`@expo-google-fonts/barlow-condensed` — SemiBold `600`, Bold `700`, ExtraBold `800`).
  - Condensed athletic grotesque geometry inspired by NBA broadcasts, arena scoreboards, and jersey wordmarks.
  - Used for the `COURTLENS` wordmark, screen headers, hero scoreboard counters, player names, team abbreviations (`BOS`, `NYK`), lines/odds values, badge labels, and primary CTA labels.
  - Apply uppercase and slight tracking (`letterSpacing: 0.5` to `1.2`) on section eyebrows, column headers, and pill badges.
- **UI / Body Font**: **Barlow** (`@expo-google-fonts/barlow` — Regular `400`, Medium `500`, SemiBold `600`, Bold `700`).
  - Shares Barlow Condensed's athletic DNA while remaining crisp and legible for scouting notes, availability reports, and multi-line form inputs.
- **Tabular Numerals**: Always apply `fontVariant: ["tabular-nums"]` to all scores, odds, prop lines, L7 game logs, DvP windows, and scoreboard KPIs so numeric columns align vertically.
- **Fallback Stacks** (for web or pre-load states):
  - Display: `"Barlow Condensed", "Arial Narrow", "Roboto Condensed", sans-serif`
  - Body: `"Barlow", system-ui, -apple-system, sans-serif`

### Type Scale

| Role | Font Family | Weight | Size / Line Height | Tracking / Transform | Usage |
| --- | --- | --- | --- | --- | --- |
| **Hero Metric** | Barlow Condensed | `800` | `36 / 40` | `0`, `tabular-nums` | Scoreboard KPI counts |
| **Screen Title** | Barlow Condensed | `800` | `24 / 28` | `0.4`, Uppercase optional | Top wordmark (`COURTLENS`), page titles |
| **Player / Card Title** | Barlow Condensed | `700` | `20 / 24` | `0.2` | Player names, `Research Scoreboard`, `Betting Slip Recommendation` |
| **Section Header** | Barlow Condensed | `700` | `18 / 22` | `0.4` | `Ranked Picks`, `Prelims · 70–79`, card sub-headers |
| **Stat / Line Value** | Barlow Condensed | `700` | `16 / 20` | `0.2`, `tabular-nums` | Prop lines (`Over 21.5 PTS · 1.70`), L7 game log values, inputs |
| **Body** | Barlow | `500` | `14 / 20` | `0` | Notes, availability reports, descriptions, disclaimers |
| **Label / Chip / CTA** | Barlow Condensed | `700` | `13 / 16` | `0.5`, Uppercase on chips/eyebrows | Buttons, filter chips, segmented toggles, field labels |
| **Micro / Column Header** | Barlow Condensed | `600` | `11 / 14` | `0.8`, Uppercase | `L7`, `SEASON`, `RANKED`, `PRELIM`, `HIT / MISS / PUSH` |

---

## 4. Layout, Spacing & Radius

- **Base Grid**: `4px` increments (`4, 8, 12, 16, 20, 24`).
- **Screen Frame**:
  - Background: `#0A0C09` (`StatusBar barStyle="light-content"`).
  - Max content width: `620px` centered (`alignSelf: "center"`).
  - Horizontal screen padding: `16px`; vertical stack gap between cards: `14px`; bottom scroll padding: `96px` (clears the floating pill navigation dock).
- **Border Radii**:
  - **Cards (`Card`, `Pick`, `Slip`)**: `20px`
  - **Inner Stat / L7 / Odds Tiles**: `12px` (or `8px` for compact 7-cell L7 strip)
  - **Text Inputs (`Field`)**: `12px`
  - **Compact Grid Buttons**: `12px`
  - **Pill Controls (Header CTA, Filter Chips, Segmented Track, Floating Bottom Nav)**: `999px`

---

## 5. Component Specifications

### App Icon and Splash Screen

Use the Volt basketball C from `mobile/assets/courtlens-logo.svg`. Run `npm run brand` in `mobile/` to regenerate all PNGs from the SVG.

- **App icon** uses an opaque Obsidian Court background. The Android adaptive foreground keeps the entire mark inside the mask-safe circle.
- **Splash screen** centers the transparent mark at 144 pt on Obsidian Court while the Barlow fonts load.

### Top Header Bar
- **Brand Mark** uses the transparent basketball C at 28 × 28 inside a Charcoal Slate tile with 4 px padding, 11 px corner radius and a 1 px `borderAccent` outline.
- **Wordmark**: `COURTLENS` in Barlow Condensed ExtraBold (`24px`, `#F4F7F0`).
- **Primary Action**: Right-aligned pill button (`+ Add prop`) in `#8CB31D` with `#0A0C09` Barlow Condensed Bold text (`borderRadius: 999`).

### Segmented Toggle (`Choice` for `My slate` / `Example`)
- Outer pill track: `#1B1F1A`, `borderRadius: 999`, `borderWidth: 1`, `borderColor: #2A3027`, `padding: 4`.
- Active segment: `#8CB31D` fill with `#0A0C09` bold text (or `#2D3F0E` fill with `#8CB31D` text for secondary toggles), `borderRadius: 999`.
- Inactive segment: transparent fill, `#9BA695` text.

### Filter & Selector Chips (`PTS` / `REB` / `AST`, `Over` / `Under` / `At least`, Lineup Status)
- Horizontal wrapping row (`gap: 8`).
- Default chip: `#1B1F1A` background, `1px` `#2A3027` border, `#F4F7F0` text, `borderRadius: 999`.
- Active chip: `#2D3F0E` background, `1.5px` `#8CB31D` border, `#8CB31D` bold text.

### Hero Scoreboard Card (`Research Scoreboard`)
- Container: `#1B1F1A` surface, `borderRadius: 20`, `1px` `#2D3F0E` border (optional subtle `#2D3F0E` top accent tint).
- Eyebrow label (`TODAY / MANUAL` or `EXAMPLE / FICTIONAL DATA`): Barlow Condensed Bold `12px`, uppercase, `#8CB31D`.
- Three tabular KPI columns (`Ranked Picks`, `Prelims`, `Reviewed`) using Hero Metric `36/40` `#F4F7F0` values and `#9BA695` micro labels.

### Prop / Pick Card (`Pick`)
- Container: `#1B1F1A`, `borderRadius: 20`, `padding: 16`, `gap: 12`, `borderWidth: 1`, `borderColor: #2A3027` (use `borderAccent` for Ranked `80+` picks).
- **Header Row**:
  - Left: Matchup tag (`BOS / NYK · PG`) in `#8CB31D` `12px` Barlow Condensed Bold + Player Name in `20px` `#F4F7F0` Barlow Condensed Bold.
  - Right: Score badge (`84/100` + `RANKED` or `PRELIM`) using the semantic Hit (`#2D3F0E` / `#8CB31D`) or Warning (`#332A10` / `#E5B84B`) tokens, `borderRadius: 12`.
- **Line & Odds Row**: Condensed tabular stat tile (`#242922`, `borderRadius: 12`, `padding: 10`) displaying `Over 21.5 PTS · 1.70` in `#F4F7F0` with `#8CB31D` odds highlight.
- **L7 Strip**: 7 equal-width flex tiles (`gap: 4`, `borderRadius: 8`, `paddingVertical: 7`) colored by outcome (`Hit`: `#2D3F0E` / `#8CB31D`, `Push`: `#242922` / `#9BA695`, `Miss`: `#361918` / `#E85D56`), tabular numeric value + `HIT` / `PUSH` / `MISS` micro label.
- **Metrics & Notes Footer**: Opportunity projection and both DvP windows (`L7` / `Season`) in `#9BA695`, followed by sub-score breakdown (`Form · Lineup · Volume · DvP`) in `#8CB31D`.

### Betting Slip Recommendation (`Slip`)
- Container: `#141A0E` (`surfaceSlip`), `borderRadius: 20`, `1px` `#2D3F0E` border.
- Section labels (`Lower-risk lines to compare`, `Singles`, `2-leg parlay`) in `#8CB31D` Barlow Condensed Bold.
- Pick lines in `#F4F7F0` tabular text; risk reminder in `#9BA695` `12px` Barlow.

### Buttons (`Button`)
All buttons require `minHeight: 44`, `justifyContent: "center"`, `alignItems: "center"`, pressed `opacity: 0.82`, and disabled `opacity: 0.4`.

| Variant | Background | Text Color | Border | Radius |
| --- | --- | --- | --- | --- |
| **Primary** | `#8CB31D` | `#0A0C09` | None | `999` (pill) or `12` |
| **Secondary / Surface** | `#242922` | `#F4F7F0` | `1px` `#2A3027` | `12` |
| **Active / Toggled** | `#2D3F0E` | `#8CB31D` | `1.5px` `#8CB31D` | `999` or `12` |
| **Destructive** | `#361918` | `#E85D56` | `1px` `rgba(232, 93, 86, 0.45)` | `12` |

### Text Inputs (`Field`)
- Label: Barlow Condensed Bold `12px`, uppercase, `letterSpacing: 0.6`, `#9BA695`.
- Input box: `#242922` background, `1px` `#2A3027` border (`#8CB31D` when focused), `borderRadius: 12`, `minHeight: 46`, `paddingHorizontal: 12`, `#F4F7F0` text (`16px`), `#687362` placeholder.

### Floating Pill Bottom Navigation Bar
- Container: Floating pill dock centered over `#0A0C09` with `marginHorizontal: 16`, `marginBottom: 10`, `backgroundColor: #1B1F1A`, `borderRadius: 999`, `borderWidth: 1`, `borderColor: #2A3027`, `padding: 6`, `gap: 4`.
- Tabs (`Board`, `Game`, `Settings`):
  - Active tab: `#2D3F0E` pill fill (`borderRadius: 999`), `#8CB31D` icon & Barlow Condensed Bold label.
  - Inactive tab: transparent fill, `#9BA695` icon & label.

### Game Bridge & Settings Cards
- Follow the exact `#1B1F1A` card surface, `#242922` stat rows/inputs, `tabular-nums` alignment for player tables (`GP · MIN · PTS · REB · AST`), and the button variant hierarchy above (`Load NBA stats` / `Approve report & estimate` as Primary; `Search NBA reports` / `Estimate with stats only` as Secondary).

---

## 6. Accessibility & Implementation Rules

1. **Centralized Tokens**: All color constants, font families, type presets, spacing, and primitives must live in `mobile/src/ui.js` (or a dedicated `mobile/src/theme.js` re-exported by `mobile/src/ui.js`). Never scatter raw off-palette hex colors or ad-hoc font styles across screens.
2. **Touch Targets**: Every interactive control (buttons, chips, tabs, toggles) must have a minimum hit area of `44 × 44` pt.
3. **Contrast & Large Text**: Preserve high contrast (`#0A0C09` on `#8CB31D`, `#F4F7F0` on `#1B1F1A` / `#242922`). Avoid fixed heights on text containers so accessibility font scaling never clips content.
4. **System Chrome**: Configure `StatusBar` to `barStyle="light-content"` and root containers to `#0A0C09`.

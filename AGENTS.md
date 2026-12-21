# CourtLens • sport-analysis-tool

Work from this root. Follow docs/PHASES.md in order. The archived handoff describes the original desktop gates. The React Native client lives in mobile and the Python bridge in backend. Keep provider keys server-side. Write failing tests before each change, run the affected tests and both complete suites. Do not claim a release gate passed without evidence.

## Design System (`designs.md`)

Every feature, screen, button, input, card, badge, and UI component used in CourtLens MUST adhere strictly to [designs.md](designs.md). Use only the defined color palette (`#0A0C09`, `#1B1F1A`, `#2D3F0E`, `#8CB31D`, and its derived semantic tokens), the NBA-esque typography (`Barlow Condensed` / `Barlow` with tabular numerals), and the shared layout/component primitives in `mobile/src/ui.js`. Do not introduce off-palette colors, unapproved fonts, or ad-hoc component styling.

## Mobile Keyboard & Input Visibility

Every screen containing text inputs (especially `Chat`) MUST keep active input fields and composers clearly visible above the soft keyboard on **both Android and iOS**:
- Always configure the root `KeyboardAvoidingView` with `behavior="padding"` on both iOS and Android (never `Platform.OS === "ios" ? "padding" : undefined`, as Android edge-to-edge mode does not rely on `adjustResize` alone to lift fixed composers).
- Track soft keyboard visibility (`Keyboard.addListener`) and hide the bottom `NavDock` while the keyboard is open so fixed bottom composers sit cleanly above the keyboard without being obscured.
- Set `keyboardShouldPersistTaps="handled"` on `ScrollView`s containing inputs, and scroll active chat threads to the bottom on focus/keyboard show. Keep the automated check in `mobile/tests/design.test.js` passing.

## courtlens-release

Follow [the release skill](skills/courtlens-release/SKILL.md) whenever versioning, building an Android release APK, or publishing a GitHub Release (`gh release`) with release notes for CourtLens's in-app updater.

## nba-prop-picklab-analyzer

Read and apply [the project skill](skills/nba-prop-picklab-analyzer/SKILL.md) on every daily slate, player prop, hit rate, injury, lineup, ban list, odds, milestone, single or parlay request and when editing the research model.

Apply bans first. Verify both teams and record sources before scoring. Anchor on seven appearances, include opportunity and both DvP windows. Publish only 80+ Ranked Picks and up to five 70–79 Prelims. Say “0 Ranked Picks” when appropriate. End with the Betting Slip Recommendation and risk reminder. Never interpret a research score as a win probability or place a wager.

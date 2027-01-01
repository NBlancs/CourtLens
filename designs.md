# CourtLens design system

CourtLens v2 combines the Analyst Board and roster with the Arena player profile. A user should be able to compare scores, inspect evidence and start an unverified draft without losing their place.

This is the design reference for the React Native client. [theme.js](mobile/src/theme.js) defines the tokens. [ui.js](mobile/src/ui.js) provides the shared components. Update the reference, tokens and design tests together. Use the active theme through `useTheme()` in screens, sheets and shared components.

## Color and appearance

Keep the core swatches Obsidian Court `#0A0C09`, surface `#1B1F1A`, Court Olive `#2D3F0E` and Volt `#8CB31D`. The app starts in Dark. Settings saves the selected appearance locally. Use these derived foreground and background pairs at runtime.

| Role | Dark | Light |
| --- | --- | --- |
| Canvas | #0A0C09 | #EAF0E5 |
| Surface / elevated | #1B1F1A / #242922 | #F4F7F0 / #E3EBDD |
| Slip / divider | #141A0E / #2A3027 | #E7EFD8 / #B6C3AC |
| Primary / secondary text | #F4F7F0 / #9BA695 | #0A0C09 / #394634 |
| Placeholder / field edge | #9BA695 / #9BA695 | #485640 / #394634 |
| Primary button text on fill | #0A0C09 on #A6CA43 | #F4F7F0 on #2D3F0E |
| Selected / hit | #A6CA43 on #2D3F0E | #2D3F0E on #DCE9C5 |
| Caution | #E5B84B on #332A10 | #694900 on #FAEBC6 |
| Neutral / push | #9BA695 on #242922 | #394634 on #E3EBDD |
| Error / miss | #F48079 on #361918 | #812C27 on #FBE1DE |
| Active segmented `Choice` | #0A0C09 on #A6CA43 | #2D3F0E on #DCE9C5 |
| Active `NavDock` tab | #A6CA43 on #2D3F0E | #F4F7F0 on #2D3F0E |
| Profile banner text on fill | #F4F7F0 on #2D3F0E | #F4F7F0 on #2D3F0E |

Use `statusStyles`, `buttonStyles` and `logStyles` for state pairs. Dark log cells use dark text on brighter hit and miss fills. Include the outcome in words. Reserve strong color for selection, evidence, actions and player identity. Use subtle borders for decorative separation only. The sheet scrim is the canvas at 62% opacity.

The launcher, adaptive foreground and splash use the original [basketball C](mobile/assets/courtlens-logo.svg). Run `npm run brand` in mobile to regenerate mask-safe 1024 px assets. Keep the transparent splash mark centered at 144 pt on the dark canvas while fonts load. Match status bar foregrounds to the active canvas.

## Type and geometry

Use `T` with Barlow Condensed 600/700/800 for the name, scores, headings, short labels and columns. Use Barlow 400/500/600/700 for prose, forms and notes. Use tabular numerals for scores, odds and statistics. Format uppercase before measuring on Android. Keep explanations and actions in sentence case except the prominent profile actions.

| Use | Size in logical pixels |
| --- | --- |
| Player name | 40 or 30 for long names and compact widths |
| Hero metric / screen title | 36 / 24 |
| Card / section headings | 20 / 18 |
| Profile action / standard action | 19 / 15 |
| Stat / body / input | 16 / 14 / 16 |
| Labels | 11–13, with short abbreviations for table columns |

Use spacing steps of 4, 8, 12, 16, 20 and 24. Use 8 for log cell radii, 12 for rows, cards, fields and buttons, 20 for sheet shoulders and 999 for fully rounded tracks. Let names, notes and translations wrap. Remove optional roster images when width divided by font scale drops below 345. Stack draft labels below 360 effective width. Keep portrait size proportional to the screen and cap it at 190.

## Components and navigation

Center the content column at up to 620 logical pixels with 12-pixel side padding. Separate levels with the surface and elevated fills. Avoid decorative shadows. Use the native slide transition for the draft and immediate feedback for selection, expansion and validation. Restore list position without animating through unrelated rows.

- **Shell.** Keep Board, Stats, Game, Chat and Settings in that order. `NavDock` uses Lucide icons and persistent text. Expose the active tab through its selected state. Tab switches happen immediately without sliding animations. Keep content within safe area insets. Profiles replace the app heading with their own back action.
- **Board.** Streamlined overview of upcoming games with a cached **Suggested Parlay** card (`variant="slip"`, segmented `Choice` toggling between **Player Props** — DeepSeek web search anchored to the current date/season, excluding banned and `Out` players across distinct games, collapsible sources, **Draft in PickLab** prefill — and **Quarter Winners** — highest-conviction Q1–Q4 winner leans across distinct games from L7 ESPN quarter linescores and active rotation depth, with non-probability disclaimer), projected winner, compact Q1–Q4 **Quarter Winners** strip, adjusted team strength (`stats-only → adjusted` percentages and top-5 PTS excluding `Out` stars), margin/confidence badge, and expandable **Quarter-by-Quarter Projection** breakdown plus verified **Availability & Lineups** (injury statuses, rest/load management, suspensions, late scratches, confirmed starting lineups, minute restrictions, official NBA report links & timestamps) and projected per-game player stats aligned with `RosterRow` and tabular numerals. Uses two-layer caching (server-side Postgres/in-memory cache + device cache) so DeepSeek tokens are only spent when a new upcoming game appears, bans change, or when the user taps **Update reports** / **Refresh**. Differentiate loading, error, empty and per-game no-forecast states, keep unknown availability explicit, include the experimental non-probability disclaimer, and open `PlayerProfile` on player tap.
- **Stats and Game.** Use segmented `Choice` for Upcoming and Teams in `Stats`, and segmented `Choice` for `All`, `East` and `West` inside `Teams` (grouping teams under Eastern Conference and Western Conference headings when `All` is selected). Scope roster filters to the selected team. `RosterRow` aligns player identity with PTS, REB and AST in team, matchup, board and forecast views. Keep status in text and unknown availability explicit. Differentiate pending, failed, empty and filtered-out results. `Game` houses the **Add prop** action (secondary button opening `EntrySheet` with the selected matchup context while keeping `Load NBA stats` as the single primary action) and renders any saved manual PickLab slate (preserving exclusion, verification, alternate lines, hold and slip rules). Keep the separate stats-only and user-approved forecast paths.
- **PlayerProfile.** In both modes, put the back arrow, team, name, jersey, position, appearances, minutes and portrait inside one olive header. Use the local headshot and the player placeholder when unavailable. Preserve jersey zero. Keep the body themed. Open Recent Games first, newest first, with highlighted PTS and expandable splits. Keep Season and L7 Avg available. Offer Send L7 to PickLab as the primary action and Ask DeepSeek AI second. Restore the originating list position on return.
- **EntrySheet.** Open Research a line over the current view. Start at 70% of the viewport, capped at 760 high and 620 wide. Expand into the usable area with a keyboard. Show player identity, verification, opponent, stat, direction, line, decimal odds, oldest-first log, opportunity, allowances and sources. Label every field. Show errors beside their fields and focus the first problem. Edits reset verification. Check bans before other errors. Closing discards the draft.
- **Chat.** Show the context and detach action together. Keep the Web setting, expandable sources, clearing and send actions discoverable. Prevent conflicting actions during a request. Keep the composer visible.
- **Settings and updates.** Group **Prediction History** (Option C + Option A 3-tile Win Rate / Hits / Misses scoreboard, accuracy bar, 3-game recent chips, **Sync results** zero-DeepSeek-token settlement, and **View full history** bottom sheet with `All` / `Hits` / `Misses` segmented filter and non-probability disclaimer), appearance, exclusions, backend configuration and update actions. Distinguish saved values from drafts. Show checking, progress, verification, errors and release notes using `UpdateSheet`. Preserve existing updater checks.
- **Shared controls.** Use `Card` for grouped content, dividers within lists, `Choice` for exclusive options, `Field` for visible labels and validation, `Button` for actions, `Badge` for status and `Callout` for contextual feedback. Keep one visually dominant action per task. Avoid repeating the same content in summary cards and detail rows.

## Accessibility and verification

Give interactive controls at least 44 logical pixels of target height. Give icon controls accessible names. Expose expanded, selected and disabled states. Pair color with text or an icon. Target at least 4.5 to 1 for ordinary text and 3 to 1 for essential control boundaries and focus indicators. Verify both themes, narrow widths, text scaling, long names, missing values and focus order.

Use `KeyboardAvoidingView` with `behavior="padding"` on both Android and iOS. Listen for keyboard visibility, hide the dock while typing, set `keyboardShouldPersistTaps="handled"` on input scroll views and scroll Chat to the end on focus and keyboard show. Check the last field, the first validation error and the composer with a real soft keyboard. Recheck system bar insets after dismissal.

Run the mobile and backend suites and Expo exports for Android, iOS and web. Compare captures of Board, roster, profile and draft in both themes against the approved references. Verify secondary screens, update states, form completion and navigation back to the same record.

## Design references

[Meta Astryx](https://github.com/meta/astryx) (MIT) informed the table, list, segmented control, field status and bottom sheet patterns. Its [web package](https://github.com/meta/astryx/blob/main/packages/core/package.json) depends on React DOM and StyleX. CourtLens implements the interactions with React Native primitives. No Astryx runtime components are imported.

Guidance adapted from [Unslop by Damir Sokolovsky](https://github.com/heydamir/unslop/blob/main/skills/unslop/SKILL.md) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The adaptation uses CourtLens type, colors and native controls. It replaces decorative AI symbols and repeated containers with task names, aligned numbers, short labels and progressive disclosure.

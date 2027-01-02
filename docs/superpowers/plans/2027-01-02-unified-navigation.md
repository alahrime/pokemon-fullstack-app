# Unified Navigation Implementation Plan

**Goal:** Replace the section bar and section rail with one grouped list of screens.
**Architecture:** `SideNav` and `TabBar` both read `lib/screens.ts`; CSS alone decides which one shows.
**Spec:** `docs/superpowers/specs/2027-01-02-unified-navigation-design.md`

## Constraints
- No new dependencies. Design tokens only. `npm run check` stays green.
- Breakpoints: phone is `(max-width: 767px), (max-height: 500px)`; wide is `min-width: 1200px`.

## Tasks
- [x] `ScreenIcon({ id, size })`: a drawn icon for every launchable screen; test that each has a distinct one.
- [x] `SideNav({ screen, badges, onGo })`: all sections and screens, `.nav-tab[data-screen]`; replaces `SectionRail`.
- [x] `TabBar({ screen, badges, onGo })`: four shortcuts from `TAB_SCREENS`, and the Menu sheet.
- [x] `CommandNav`: tools only; the launcher stays.
- [x] Shell grid, CSS, dock and toast offsets; delete the old rules.
- [x] Measure at 360, 390, 820, 1024, 1200 and 1440: no sideways overflow, every destination inside its container.

## Review focus
- Match lights Matches and Player lights Records, in both the sidebar and the sheet.
- The Menu tab is lit when the current screen is not one of the four shortcuts.
- Badges on screens behind Menu show on Menu.
- Escape returns focus to Menu.
- Short windows: the sidebar scrolls and brings the current screen into view.

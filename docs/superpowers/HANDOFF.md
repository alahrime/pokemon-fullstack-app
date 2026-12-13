# Handoff — paragon-iv platform build

**Written:** 2026-09-01. **Last updated:** 2026-12-11 (twenty-first session: a Daydream Destinations team-search experiment, shipped as a Diagnostics tab and then removed along with the whole Diagnostics screen; the user starts a new feature in the next session; twentieth session: Around-your-roll stat floor grows level and CP minimums and a LVL column, the four floor sliders redrawn, ranking panel no longer slides over the floor chart; the user refines this in the next session; nineteenth session: lit species hero on both Report pages, ranking window holds still, lit Report/Analysis + Rank/Breakpoints/Bulkpoints tabs, powered-up search, light-theme contrast, edge-reveal nav on narrow desktop windows; nothing outstanding; eighteenth: nav and section rail tuck to an edge strip and reveal on hover; seventeenth: Report screen split into Report and Analysis pages; plus GBL team-search research in `research/gbl-teams/`; see "Start here"). **Branch:** `main`, pushed and up to date
with `origin/main`. Start at **"Start here — next session"** directly below the milestone table, then
the newest "Where this session left off" — those are the only parts of this document that are
about *right now*; everything under them is standing reference.

Read this, then `docs/superpowers/specs/2026-08-31-paragon-platform-design.md`. The spec is the
design authority; the plans argue from it.

---

## Where the work is

| Milestone | State |
|---|---|
| **M0** — format rules engine + builder, offline | **Merged to main** (`00b0441`) |
| **M0b** — builder UI controls (type chips, set view, per-species X) | **Merged to main** |
| **M1a** — accounts and identity | **Merged to main** (`42c6d27`) and **deployed to production** — see below. |
| **M1b** — user-owned saves | **Merged, pushed, and verified in production** — four tables exist, anonymous writes refused `42501`. Two guarantees still unproven there; see below. |
| **M2a** — matchmaking: queue, live offers, scheduled offers | **Queue, public board and coordinator removed 2026-10-15** (`20261015020000`; tables kept for a revisit; challenges still use `match_offers`). Before that: **Merged and deployed** 2026-09-04 18:01Z (`9fca5b9`). Verified in production: all tables `200`, anonymous INSERT refused `42501` RLS, anonymous UPDATE refused `42501` **permission denied** — the revoke that closes the two Criticals. The two Vault secrets were created 2026-09-04, but **whether the coordinator tick actually works was never proven** (it verifies public-board offers; challenges no longer need it) — see "Open, in the order they block things". |
| **Friend codes** — the account screen collects one | **Merged, deployed, verified** (`996be91`). Migration confirmed present in production's own schema dump; the field renders on the deployed site. |
| **M2b** — reporting and adjudication | **Merged, pushed and deployed** (its four `20260905124*` migrations are applied in production). Roundtrip 11/11. Plan: `docs/superpowers/plans/2026-09-05-m2b-reporting-and-adjudication.md` |
| **M3a** — friendships and blocks | **Built, reviewed, merged and pushed** 2026-09-06. Gates 1233/1233 and 180/180; roundtrips 9/9 and 11/11. |
| **M3b** — channels: DMs, groups, match channel | **Built, reviewed, merged and pushed** 2026-09-06. Gates 1256/1256 and 212/212; roundtrips 11/11, 9/9, 13/13. |
| **M4a** — ratings, seasons, leaderboard | **Removed 2026-09-30** at the user's direction (no rating across users): `20260930001000_drop_ratings.sql`, Ranked screen gone. Recoverable from git history. |
| **M4b** — records (win rate, unique opponents, history, calendar, CSV) | **Built, merged and pushed** 2026-09-30. One migration (`20260930000400_records.sql`, a view). `npm run check` 1763/1763. Spec `specs/2026-09-30-m4b-records-design.md`, plan `plans/2026-09-30-m4b-records.md`. |
| **M6** — records and profiles | **Built 2026-09-30.** `20260930001100_public_records.sql`: `my_match_records` carries both teams (IVs stripped), tournament rosters public to signed-in users once closed. Client: `PlayerScreen` (`#/play/players/<id>`), Pokémon fold on Records rows, "View profile" on the tournament Players tab. Spec `specs/2026-09-30-records-and-profiles-design.md`. `npm run check` 1789/1789; `check:db` 286/291, the 5 reds are the environmental `social.test.ts` ones. Measured in the browser at 1440 and 375. Verified in production after the push: both migrations applied; anonymous `ratings`/`seasons` -> `PGRST205`, anonymous `my_match_records` -> `42501 permission denied`. A signed-in stranger reading rosters was later verified in the browser too. |
| **Friends, challenges, match screen** | **Built, pushed and live 2026-10-13** (`0876885..` on `main`). Three migrations (`20261013010000_friend_record`, `20261013020000_rosters_without_ivs`, `20261013030000_offer_matches_carry_their_league`), all applied in production. See "Start here". |
| **Profile showcase** | **Built and pushed 2026-10-13** (`72edcfa..fc62461`); all deployed and confirmed live. One migration (`20261013000000_profile_showcase.sql`), confirmed applied in production. Plan `plans/2026-10-13-profile-showcase.md`. See "Start here". |
| M4c — grit | **Deferred by the user (2026-09-30): a nice-to-have for the end of major development, not a consideration now.** It was built and shipped, then removed the same day (`20260930000510_drop_grit.sql`). The design and working code are in commit `f96d750` (`feat(grit)`) if it is wanted back. |
| **M5** — tournament channels | **Built 2026-09-30.** One migration (`20260930000600_tournament_channels.sql`); scope per the user is tournament channels only (communities, announcements, pins, post restrictions are out). `npm run check` 1768/1768; `check:db` 290/295, the 5 reds are the environmental `social.test.ts` ones. Spec `specs/2026-09-30-m5-tournament-channels-design.md`, plan `plans/2026-09-30-m5-tournament-channels.md`. Measured in the browser 2026-09-30 (see "Browser verification of M4/M5"). |
| **M5b** — tournament announcements | **Built 2026-09-30.** One migration (`20260930000700_announcements.sql`): organisers and judges post `kind='announcement'` messages; shown tagged in the channel and as a panel on the tournament page. No separate bell notice (the existing unread-channel notice covers it). Remaining M5 leftovers: pinned messages, announce-only rooms, persistent communities. Spec `specs/2026-09-30-m5b-announcements-design.md`. |
| **M5c** — tournament pins | **Built 2026-09-30.** One migration (`20260930000800_tournament_pins.sql`): in a tournament channel only the organiser and judges pin or unpin (pins skip the 7-day sweep, so open pinning would let anyone keep messages forever); other channel kinds keep the any-member rule. Client: `listPins`/`pinMessage`/`unpinMessage`, a Pinned strip and Pin/Unpin in the pane. No pin cap, no realtime pin updates. Remaining M5 leftovers: announce-only rooms, persistent communities. |
| **M5d** — announce-only tournament channels | **Built 2026-09-30.** One migration (`20260930000900_announce_only.sql`): `channels.announce_only` (tournament channels only, default off), organiser-only `set_announce_only`, caller-scoped `is_tournament_organiser`, and a clause in the message INSERT policy so plain text in an announce-only channel needs `can_announce`. Pane: organiser toggle, read-only notice for everyone else. No realtime flag update. Remaining M5 leftover: persistent communities (deferred by the user). Known flake (fixed 2026-09-30, see Start here): the `screen-leaves.test.tsx` CoresScreen test. |
| **Shell** (plan A) | **Built, reviewed, merged and pushed** 2026-09-29 (`421f5d3`). Spec: `docs/superpowers/specs/2026-09-29-shell-challenges-tournaments-design.md`. |
| **Challenges and chat** (plan B) | **Built, reviewed, merged, pushed and deployed** 2026-09-29 (`0637e5a`); its two migrations are applied in production. `npm run check` green; roundtrip `tools/m4-challenges-roundtrip.ts` 14/14; `check:db` 5 environmental reds, see below. Plan: `docs/superpowers/plans/2026-09-29-b-challenges-and-chat.md` |
| **Tournaments** (plan C) | **Built, reviewed, merged and pushed** 2026-09-30 (11 tasks + a final fix wave; `0fc3432..` on `main`). `npm run check` green (1744/1744); roundtrip `tools/m5-tournament-roundtrip.ts` 26/26; `check:db` 270/275 — the 5 reds are the environmental `social.test.ts` ones. **Five migrations, applied to production by the push (verify — see "Start here").** Plan: `docs/superpowers/plans/2026-09-29-c-tournaments.md` |
| **Battle Tracker** — a GBL notebook (25/50/100 a day, Elo per set, meta, ladder, up to 2 alt accounts, saved teams) | **Built, pushed and live 2026-10-26/27** (`8e24924`, `78e4d3c`, `4fe2064`, `85a9e19`, `4f5fde1`, `1b510a6`). Three migrations (`20261026000000_battle_tracker`, `20261026010000_gbl_alt_accounts`, `20261027000000_gbl_teams`), all applied in production. Kept apart from Show 6 match records. See "Start here". |

---

## Start here — next session

**Twenty-first session, 2026-11-30 → 12-11: Daydream Destinations team search, then the Diagnostics screen removed (merged to `main` through PRs #11 and #12; NO migrations).** The user starts a **new feature** in the next session: ask what it is. Nothing from this session is outstanding in the app.

**Net effect on `main`:**
- **The Diagnostics screen is gone** (PR #12). That covers all three views (Ranking fit, GL team search, Daydream Destinations), `gbl-team-search.json`, `daydream-search.json`, `btComparison`, `btCyclicByTier`, the `diag-*`/`ts-*` CSS block and the tests that drove them.
  - Analyze is now Report, Battle, Moves, Rankings, and `section-rail.test` expects 4 tabs.
  - `'diagnostics'` is no longer a `Screen`. An old `#/analyze/diagnostics` link falls back to the landing page (`screenFromHash`; checked in the browser).
  - `.diag`, `.diag-error` and `.diag-warn` stay, because `PoolPreview` (format builder) builds `diag-${level}` dynamically.
- `npm run check` 2071/2071 locally.

**Left in place, now without a reader (candidates for a cleanup, ask first):**
- `btFitFor` and the Bradley-Terry fit in the rankings artefact (`scripts/bradley-terry.ts`). `verify-data` still asserts it, but nothing in the UI reads it any more.
- `research/gbl-teams/` (the earlier GBL team-search research). Its `scripts/export-app.py` writes `app/src/data/gbl-team-search.json`, which no longer exists or has a reader.

**Needs the user (cannot be done from a session):** 46 `claude/dd-*` branches on GitHub hold raw sweep output. Deleting them was refused (HTTP 403: sessions may only push their own branch). From a clone:
`git push origin --delete $(git ls-remote origin 'refs/heads/claude/dd-*' | awk '{sub("refs/heads/","",$2); print $2}')`

**What the experiment was, in case it comes back:**
- The aim was an exhaustive Great League team-of-3 search for the Daydream Destinations season (PvPoke's `preview-december-2026` branch; Play! Pokémon rules: no Megas, Minior banned, Mimikyu legal).
- It was a double oracle over all 566,916 legal teams of 152 Pokémon, played in full 3v3 games on every lead. The work was fanned out to up to 26 cloud worker sessions.
- Three sweeps ran (rounds 0–2, ~199M games). It was stopped after round 2, short of convergence: the best team scored 52.5% against the mix, and 20 teams were above the 51.5% stop line. The user judged it too expensive for what it showed.
- The code is recoverable from the pre-squash history of branch `claude/vibrant-ritchie-p5ncz2` (commits before `aa77fd1`).

**Lessons for any future cloud fan-out:**
- A worker session's container pauses whenever the session is idle. A `nohup` job only advances while a harness-tracked background task (`run_in_background`) keeps the session awake.
- Workers refuse new jobs sent by another session (they ask the user), and a minority of launches were blocked by their safety classifier. Put the job in the session's initial prompt.
- `git stash` around a merge swaps out files that running processes are appending to, so the appended rows are lost silently. Never stash a working tree with live outputs.
- Resume from the content of an output file, not from its line count.
- Worker usage adds up fast. The user hit a usage limit mid-run; check with them before scaling out.

**Twentieth session, 2026-11-16/17: the stat floor (pushed straight to `main`; NO migrations).** The user continues in a new session to **refine this work**: start here, ask what they want changed, then measure, gate and push.

Commits: `5f6d54d`, `4a69c12`, `7377e22`, `166b9cb`, `e62bc53`, plus a final commit with this entry and the phone layout fix below.

*Not recorded by any earlier entry.* Commits `864c799`, `a83d525`, `9a4445d`, `bfde5d9`, `40544df`, `b67a429` and `8b73226` came from sessions that wrote no handoff. From their messages only (not reviewed here), they added:
- shareable Analyze links;
- the original Atk/Def stat floor and a CP column on Around your roll;
- the Diagnostics GL team-search view (the whole Diagnostics screen was removed in the twenty-first session);
- GBL team search v4 (`research/gbl-teams/`);
- "What your floor buys" (`FloorThresholds.tsx`), with your roll marked on every row.

**What exists now** (all in `HeatmapKey`, `screens/detail/HeatmapView.tsx`):
- **Four floors, every one a minimum:** Atk, Def, Lvl, CP. `FLOORS` lists them. `useStatFloors` filters on `tenth(statAtk) >= atk && tenth(statDef) >= def && lvl >= lvl && cp >= cp`. Switching the floor on starts every slider at the bottom of the species' range, so nothing is filtered yet.
  - The level was a ceiling for one commit. The user flipped it to a minimum for consistency with Atk/Def, which are breakpoint/bulkpoint minimums. Do not flip it back.
- **State and links:** `statFloor` is `{ atk, def, lvl, cp } | null` in `AppState`, cleared on species change. The link writes `&atk=&def=&lvl=&cp=`. A link missing `lvl`/`cp` reads them as 1/0, i.e. unfiltered (`route.ts`, tested).
- **LVL column** between IV and CP. The table is now eight columns.
- **`components/FloorSlider.tsx`** is the new control: a native `<input type=range>` at opacity 0, stretched over a drawn rail, so keyboard, pointer and assistive tech are the browser's own.
  - Drawn parts: a ruled rail, hatched below the thumb (`.fs-cut`) and lit above it (`.fs-keep`, the stretch the floor keeps); a pointed thumb whose drawn position is computed with the native thumb's own formula (`--fs-x`, 14px thumb); your roll's notch (`.fs-mark`, hollow once the floor passes it); a "≥ value" tag while held (`.fs-bubble`, digits roll); and one light sweep on release (`.fs-lock`, keyed per release).
  - Rows slide in staggered when the floor is switched on. `useChanged` is now exported from `IVAdjuster.tsx` and shared.
  - It is deliberately **not** the appraisal bar's vocabulary: no blocks, no green→red, no spinning bubble, no sparkle. The user asked for appraisal-level motion that stays distinct from it.
- **Colours** (CSS block "stat-floor sliders" in `components.css`): fixed hues, atk red 25°, def blue 240°, lvl violet 305°, each `color-mix(in oklab, oklch(0.64 C h) 72%, var(--color-text))`; CP is neutral.
  - Why fixed: the first cut followed the theme's accents, and Light's two accents are both red, so atk and def collided at ΔE 0.056.
  - **Measured across all 12 picker themes:** closest pair 0.118 apart in OKLab; faintest label 4.71:1 against `--surface-1` (Light). Mixing less than 72% fails AA on the light themes.
  - Not measured: the custom theme.
- **Sticky overlap fix** (`e62bc53`). At ≥821px `.hv-key` was `position: sticky`, and sticky is bounded by the whole `.report-side` grid. So the panel rode down over the full-width `.ftc` in row 2: 687px of overlap at 1440×900.
  - Now `.hv-key` is `align-self: stretch`, and the `.panel` inside it is what sticks, so it is bounded by row 1. Measured overlap 0 across 0–2400px of scroll.
  - Trade-off: it now sticks for only ~280px of scroll at 1440×900.
- **Phones, floor on** (final commit). The 340px `.hv-key` left the table 104px with four sliders in it. Under ≤820px, `.hv-key:has(.hv-filter)` is now `height: auto`, with the scroller pinned at 233px (what it gets with the floor off). Measured 233px both ways at 375 and 320; no page overflow at either.

**Open, for the refine session (measured, not fixed):**
- **The table scrolls sideways on phones.** Eight columns at the existing ≤420px 2px gutters total 279px:

  | Width | Table | Box | Sideways scroll |
  |---|---|---|---|
  | 375 | 279px | 257px | 23px |
  | 320 | — | — | 78px |

  LVL (30px) tipped 375 over. Padding is already minimal, so the fix is a design choice: hide a column on phones (HP or SP %), or let the scroller bleed to the panel edges (gains ~26px).
- **The slider rails are short on phones:** 139px at 375 and 84px at 320, because the label (5ch) and value (6ch) columns take the rest. A stacked label-over-rail layout under ~420px would roughly double the rail.
- **Not seen in motion.** The pane runs no animations, so the arrive, draw, sweep and tag motion were checked only as preconditions: classes and keys appear and clear, plus the jsdom test `floors the ranking on attack, defense, level and CP` in `report-wiring.test.tsx`.
- **Live deploy not checked** for any of this session's commits.

**Measuring gotchas hit this session:**
- `requestAnimationFrame` never fires in the hidden pane. A script awaiting it times out at 45s; use `setTimeout`.
- `data-theme` attribute swaps were enough for computed colours here. The earlier note about localStorage `paragon.theme` applies to full-page theming.
- Read the background colour from `var(--surface-1)` via a probe element, not from the panel's `backgroundColor`, which reads wrong on the light themes.
- The gate took more than 5 minutes once. Run it in the background.

**GBL team search (research, not app code) — 2026-11-13.** The user ran a long chat-only analysis: which Great League team of 3 is most consistent into their 105 logged opponent teams and the wider meta, with full 3v3 games (HP/energy/shields carried, blind lead solved as a mixed strategy, double-oracle equilibrium). Scripts, data, findings and the **next-session scope** are in `research/gbl-teams/README.md` — read it before touching that work. Headline: Mimikyu / S. Talonflame / Rillaboom (61% vs the equilibrium, 82% vs the log); the user's Clodsire / S. Hydreigon / Dondozo sits in the equilibrium (#30). Next: moveset variants only where they flip meaningful matchups, a far larger candidate set (thousands of proposals per oracle round), and deduplicated scoring so repeated wins over look-alike teams count once. Also see the user's memory note `pvp-team-building-approach`.

**Nineteenth session, 2026-11-13 (pushed straight to `main` and live; code commit `74143c4`; `npm run check` 2065/2065 locally; NO migrations).** The user liked the result ("it looks amazing") and wants the same treatment carried further.

**Status at end of session: nothing outstanding; everything pushed and live (last code commit `bef9ad5`, live CSS `index-CQz8TdB5.css`; gate green, tests 2065/2065 with `npx vitest run --maxWorkers=2`).** Next session: ask the user what they want next.

**Last fix of the session — nav on narrow desktop windows (`bef9ad5`).** The user reported the nav/header unreachable at ~40-50% screen width. Below 821px a *mouse* desktop got the phone layout: the full nav scrolled away (measured top -536px at scroll 600) and only `.nav-slim`'s league tabs stayed pinned. The edge-reveal block is now `@media (hover: hover)` with no width floor (components.css and hud.css), the phone block is `(max-width: 820px) and (hover: none)`, the edge block re-asserts `.section-rail { flex-direction: column }` and full-width tabs (the <=767px row strip leaked in), and the emblem-only header league tabs run `max-width: 1023px`. Measured at 780 mouse: closed nav -70→6, revealed 0→76 in one row (theme ends 764), rail 0→176 column, overflow 0. **Pane caveat:** `resize_window` below 768px emulates a touch phone (`hover: none`, Pixel UA), so a narrow *mouse* window cannot be measured there; 768-820 is the only band that exercises it. Live CSS confirmed carrying both new queries.

**Later the same session — tabs, search, contrast, outlines (`7794b1b`, `0a0fd21`, `d33c889`, `c88a1ce`, `331d8fe`):**
- **Lit segmented controls, `.seg-lit`** (end of `components.css`; replaced the old `.rs-page-tabs` block). `SegGroup` takes a `className`. Used by Report | Analysis (`seg-lit rs-page-tabs`) and Rank / Breakpoints / Bulkpoints (`MetricTabs`, `seg-lit metric-tabs`). Other `SegGroup`s are unchanged. Look: chamfered plate in `--t1`/`--t2`, mono labels, CSS-counter index (generated content, so tests still match `textContent === 'Analysis'`; hidden when the button has an icon), marker drawn as a lit slab.
- **Drawn outline, not a border.** A border under `clip-path` is cut at the chamfers and smears at fractional DPR. The group's background is the edge colour (`--tab-edge`, `--tab-a` mixed 55% with `--color-text`); `::before` lays the fill 1px inside, with a chamfer of `calc(var(--cut) - 0.41px)`. Correct by construction; real fractional-DPR rendering cannot be checked in the pane.
- **No scrollbar flash on click.** The sweep `::after` on the last button counted as scrollable overflow (clip-path hides it but does not stop it scrolling): +56 to +104px. `.seg-btn, .chip-btn { overflow: clip }` fixed it; measured 0.
- **Phones** (≤820 / ≤420px): no index, tighter tracking, 40px min height; metric tabs fill the row with `flex: 1 1 auto` (equal thirds clipped "Breakpoints" at 320px) and drop their icons at ≤420. Measured at 320: 9px clear each side, marker exact, extra scroll 0. Report tabs 135px, pinned search 152px.
- **Search, every instance** (`SpeciesSearch.tsx` + "Search, powered up" in `components.css`). `--fx` is `--spot` on Report/landing and the accent elsewhere.
  - Focus: the `.search-fx` layer draws reticle brackets, a foot rail and one scan pass.
  - Dropdown: clip wipe (follows `is-up`), lit edge, and a `.search-status` strip (count or "random draw"; kbd hints hidden on `hover: none`).
  - Rows: one travelling `.search-cursor` (`activeIndex * ROW_H`), and `highlight()` marks the match on plain-name queries. Rows get no entrance animation because they are windowed.
  - Tests now find the scroll box as `.search-scroll`. `MODAL_LIST_H` went 328 → 300 to make room for the strip.
- **Light-theme contrast** (modernist, paper, steel, ice). `--spot` is pinned light (L 0.84), so text using it needs a darker mix.
  - Text: `--fx-ink` (`--fx` mixed 40% with `--color-text`). Status and kbd text are mixed toward `--color-text`. Lowest measured is 4.62:1.
  - Search outline: `--spot-edge` (55% mix), measured 3.31–4.2:1 (was 1.4–1.8).
  - Tabs: edge 6.3–10.1:1, labels 7.08–9.4:1.
- **Hero reticle vs dex chip:** `.hero-stage` padding-top is `space-6 + space-4` (also in the ≤420 container query); measured 5px clear at 1400 and 375.
- **Measuring tips:**
  - Switch themes by setting localStorage `paragon.theme` and reloading. Setting `data-theme` only partly applies.
  - Inject `*{transition:none!important;animation:none!important}` before measuring.
  - Measure label contrast against the `::before` fill, not the group background, which is the outline colour.
- **Gate flakes:** another session's `meta4.mjs` research run hogged CPU and made `waitFor` tests time out. Running vitest with `--maxWorkers=2` was green.

**Done this session:**
- **Species hero restyle** (`styles/leagues.css`, block "hero, lit" at the end; `components/SpeciesHero.tsx` sets `--cap` per meter). Chamfered plate (`clip-path`, cut edges drawn by `::after`), top rail in `--t1`/`--t2` (shadow purple when Shadow), targeting reticle on the sprite (`.hero-subject::before`), lit pad under it, segmented masked meter fills with a bright cap that rides the leading edge, gradient name, mono vitals, verdict as a railed readout line. All entrance motion runs once on mount; `SpeciesHero` is keyed on `speciesId`, so a new species replays it and an IV change does not.
- **Hero on Analysis too.** `ReportScreen` builds the hero once (`const hero`) and renders it on both pages. `.rs-analysis` copies `.report-side`'s padding and 1fr/1fr split; the `Board` wrapper is `display: contents` (`.rs-analysis-board`), so the first board panel sits beside the card and the rest span full width. Measured at 1400×1000: hero box 46,50 644×396 on both pages (delta 0); one column ≤820px; no horizontal overflow at 375.
- **"Around your roll" no longer replays its cascade on row select** (`HeatmapKey` in `screens/detail/HeatmapView.tsx`). Cause: picking a row moved the roll → window re-centred → `<tbody key={from}>` remounted every row. Now it re-centres only when the roll leaves the window, the ranking changes (`all` identity — `getTable` is cached, so stable), or the window resizes. "your roll" shows only when the roll is off the window. The adjuster test was updated to the new rule and a row-click test added (same `tbody` element asserted).

**Eighteenth session, 2026-11-13 (pushed straight to `main`; code commits `ef79300`, `5ef310f`; `npm run check` 2064/2064 locally; NO migrations; CSS only).** The user moves to an unrelated task in a new session.

**Done this session — hover-reveal shell (`styles/components.css`, end of the SHELL block; `styles/hud.css`):**
- Under `@media (hover: hover)` (any width since `bef9ad5`; it was `and (min-width: 821px)`), `.nav` and `.section-rail` are `position: fixed` overlays translated off-screen except a `--edge-peek` (6px) strip at the top and left edges. `:hover` (and `:has(:focus-visible)`, so keyboard users get them without a click leaving them pinned open) slides them in; leaving waits 180ms (transition-delay) so a slip off the edge does not snap them shut. Reduced motion drops the transition.
- `--nav-h` becomes the strip there, so every `top: var(--nav-h)` sticky (Report ranking window, Board drag auto-scroll's `navBottom()`) now pins under the strip with no other edit. `.shell.has-rail` drops its rail grid column and goes back to `--shell-max`.
- Theme/bell menus are descendants of `.nav` (not portaled), so `:hover` holds while using them. If a nav menu is ever moved to a portal it will collapse the nav as the pointer leaves — keep them inside.
- The HUD theme's glass nav is made solid (`--surface-1`, no backdrop-filter) in that media query, at the user's request: the revealed nav overlays page content. Phones (≤820px) and touch devices are unchanged, including the glass pinned bar.
- **Measured** at 1440×900 (transitions disabled, since the pane runs none): collapsed nav −70→6px, rail −170→6px, content 24→1416px from y=32 (was ~100 with ~200px given to the rail); hovered nav 0→76px, rail 0→176px; no horizontal overflow; all 12 themes give `.nav` an opaque background and `backdrop-filter: none`. Live CSS confirmed carrying `--edge-peek` for `ef79300`; `5ef310f` was still building when this was written.

**Seventeenth session, 2026-11-13 (pushed straight to `main` and live; last code commit `4b5506b`; `npm run check` 2064/2064 locally; NO migrations).** The user is refining the Report screen interactively and continues in a new session: ask what they want next, then measure, gate, push.

**Done this session (Analyze → Report, `app/src/screens/ReportScreen.tsx`):**
- **Two pages** (`726dc45`, `543d4b0`): `reportPage: 'report' | 'analysis'` in AppState. A `pageTabs` SegGroup sits in the top `.rs-bar` (desktop, with the species search and, on Analysis, `BoardControls`) and in the sticky `.report-search-bar` on phones (≤820px). Analysis = the `Board` (loadout, metric, opponents, visualisation) full width. Tests reach it with `OnAnalysis` from `src/test/render.tsx`.
- **Report page layout** (`8f1ffd1`): `.report-side` is a two-column grid. Left `.rs-col`: hero, Adjust roll, Every league, evolution line, Master note, Shadow damage. Right: `HeatmapKey` ("Around your roll"), `position: sticky` under the nav (`top: nav-h + space-5`, `height: 100dvh − nav-h − 2·space-5`, only ≥821px), so each IV bump shows its rank without scrolling. The table fits its row count to its height (`useRowsThatFit`) and centres on the roll.
- **Phones:** `.rs-col { display: contents }` plus `order` gives hero → roll → ranking window (fixed 340px) → leagues → line → rest. Picking from the pinned search scrolls so the roll and the whole window are on screen; it now measures against the bar's *pinned* position (`getComputedStyle(bar).top + height`). The bar is not stuck at scroll 0, which used to throw the landing ~260px off.
- **Compact hero** (`4b5506b`, `components/SpeciesHero.tsx`, CSS in `styles/leagues.css`): the stage is a grid with the sprite (`.hero-subject`) on the left and the ATK/DEF/HP meters on the right. `.hero-head` holds name + types (`.hero-id`), then CP/Level/Rank (`.hero-vitals`, inline, hairline-split, bold labels), then the `aside` slot holding the Shadow/Best Buddy (or Mega Level 4) switches. The switches' explanations moved into their `title`. `flex-wrap` drops pieces to new lines when they do not fit; on phones that is three short lines. `.hero` is a size container: under 420px of card the sprite is 72px, gaps tighten and the % column hides, so the bars stay ~100px at 900 wide (column ~294px) and on phones.
- **Meter colours follow the theme** (`styles/types.css`): `--meter-atk` = `--color-accent`, `--meter-def` = `--color-accent-2`, `--meter-hp` = their oklch midpoint, each mixed 82% with `--color-text`. **Gotcha:** `styles/futuristic.css` had `.hero-meter-fill` in its single-accent meter rule, which repainted all three bars one colour whatever `--meter-*` said (why they were all orange). Removed it, and a test now guards against it coming back. In warm themes (HUD) attack sits near the appraisal red; the labels separate them.
- **Measured** with `getBoundingClientRect` at 1440×900, 900×900 and 375×812: no horizontal page overflow; hero 324px at 1440, 343 at 900 (was 425), 327 at 375 (was 392); roll top at 1440 637 → 526px.

**Deploy note:** `8f1ffd1`'s Workers Build failed in the Deploying step with no log output after a clean install; "Retry build" in the Cloudflare dashboard (paragon2 → Deployments → the build) deployed it. Check `gh api repos/{owner}/{repo}/commits/<sha>/check-runs` for "Workers Builds: paragon2" to tell failed from slow. `4b5506b` deployed normally (~140s).

**Also on `main` since the sixteenth session, from other sessions and not written up here:** Top 100 quick fill in the Battle Matrix (`700ae10`, `599273d`, `6f5bd6b`); Mega Level toggle, PvPoke CP multipliers and Plus-move bonus (`b31ea9d`, `9cf2bb0`); evolution-line ranking with Mega scaling and Purified (`5b5c4ae`); Minior form change, four species and a PvPoke refresh (`a4d5ff7`); limited cups from PvPoke's dropdown (`5b37288`); a News section, added then reverted (`70b9955`..`d4fbcd0`).

### Previous session (sixteenth)

**Sixteenth session, 2026-10-29 (pushed straight to `main` and live; last code commit `7ee13b8`; `npm run check` 2036/2036 locally; NO migrations).**

**Done this session:**
- **Matrix duplicate icon is clearer** (`screens/MatrixBattle.tsx`, `MatrixCard`): the user didn't know each card could be duplicated. The existing top-right copy button (`aria-label="Duplicate <name>"`, inserts a copy right after the card on the same side) now draws a copy-plus glyph, 16px instead of 14px. Same behaviour, same label. I asked what was missing (copy to the other side, ×N copies, a labelled button); the user said the in-place duplicate is enough, so none of those were built.
- Checked in the pane by cloning the button large into the page corner (scrolled screenshots come back blank), and by grepping the live lazy chunk `assets/MatrixBattle-*.js` for the new path. The icon lives in that lazy chunk, not in a script the index links directly, so grepping only the index's scripts never finds it.

### Previous session (fifteenth)

**Fifteenth session, 2026-10-28 (merged and live; `main` == `origin/main`, last code commit `2f199da`, PR #8 squash-merged once CI `check` was green; `npm run check` 2028/2028 locally; NO migrations; the user confirmed it live).**

**Done this session:**
- **Heatmap opens on 3D on desktop** (`screens/detail/HeatmapView.tsx`, the Analyze/report "Visualisation" panel): the 2D/3D toggle's starting state is `phone ? '2d' : '3d'` from `usePhone()` (the 820px breakpoint). Phones keep the flat grid because the terrain is heavy for a phone's GPU and battery; the toggle is still there. Width only seeds the initial state, so crossing the breakpoint later doesn't override a pick. No WebGL: unchanged (no toggle, grid only). A terrain that throws still falls back to the grid with the reason. Cost: on desktop the lazy three.js chunk (~1.1MB) now loads on first visit to the Report screen rather than on the first 3D click.
- **De-flaked** `components/__tests__/gated.test.tsx` "a terrain that cannot be drawn … falls back to the flat grid": its `findByRole('alert')` used the 1s default and failed once under a full `npm run check` (1155ms). Now `{ timeout: 10000 }`, like `combo-stress`/`team-builder`. Assertions unchanged.
- Tests for the new default in the same file: the WebGL view opens on the terrain, goes to the grid and back; on a phone-width `matchMedia` (spied to match `(max-width: 820px)`) it opens on the grid and 3D is one tap away. The fallback test no longer clicks 3D first.
- Measured in headless Chromium with SwiftShader WebGL (`--use-gl=swiftshader --enable-unsafe-swiftshader`) at `#/analyze/report`: 375×812 grid with 2D active; 1280×900 terrain with a canvas and 3D active, no alert.

**Gotcha:** jsdom has no WebGL, so `HeatmapView` tests only see the toggle through the gated file's `pretendWebGL()`; every other test still renders the 2D grid.

### Previous session (fourteenth)

**Fourteenth session, 2026-10-27/28 (all merged; `main` == `origin/main`, last code commit `3e764c5`; `npm run check` green in CI on both PRs (1987/1987 locally before the two new tests; the new tests and touched suites green locally); NO migrations; the user saw it live on paragon2 and signed off on the look).** Work now goes through a branch + PR, merged once CI `check` is green: PR #3 (`55fe2c4`) and PR #4 (`3e764c5`).

**Done this session:**
- **IV slider drag bubble** (`IVAdjuster.tsx`, shared by the Analyze/report screen, the Add Pokémon modal and the Battle screen): while a tick is held, `.iv-drag-bubble` rides above it showing the value. It slides tick to tick (transition on `left`, from tick centres measured once on pointerdown, `measure()`), and the digit rolls in on each change (`.iv-drag-num` keyed on the value). A conic-gradient border spins via a registered `@property --iv-spin` (1.1s/turn), only while the pointer is down: the one deliberate exception to "animation never idles".
- **Release sparkle**: on pointerup after a drag, `.iv-burst` throws 8 points from the selected tick (the shiny star's `shiny-spark` keyframes, in the tick's `ivColor` alternating with the shiny cyan/pink; white vanished on the light theme). Nothing when the press cleared the stat to 0, or on pointercancel. Hidden under reduced motion / `data-motion='off'`; the bubble stays but goes static.
- Tuned once at the user's request (PR #4): spin 1.4s to 1.1s, bubble 28×24 to 32×27 with `--text-md` digit, sparkle reach 24/17px to 34/25px. The user is happy with it as is.
- Two tests in `screens/__tests__/report-wiring.test.tsx` (bubble value follows the drag and leaves on release; sparkle only on a real selection). Measured in Chromium: bubble centre vs held tick centre delta −0.008px.

**Known limits:** on the Attack row the bubble overlaps the "max →" chip above it while dragging (transient, accepted).

**Gotchas from this session:**
- `npm run verify` OOMs at node's default heap in the cloud container; `NODE_OPTIONS=--max-old-space-size=8192` and it passes. CI is unaffected.
- The Vite dev server needs `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` set (dummies are fine for UI work) or the app throws at load. The Analyze screen is `#/analyze/report`, not `#/report`.
- `document.elementFromPoint` skips `pointer-events: none` elements, so it cannot tell whether an overlay like the bubble is visible; it always reports what is under it.
- After a squash-merge, reusing the branch name needs a force-push, which the auto-mode classifier refuses. Use a fresh branch name for follow-ups.
- The frontend host (paragon2) posts no status on commits, so a deploy cannot be confirmed from the session; the user confirms it on the live site.

### Previous session (thirteenth)

**Thirteenth session, 2026-10-27 (all pushed; `main` == `origin/main`, last code commit `c6e828f`; `npm run check` 1979/1979; ONE new migration, `20261027000000_gbl_teams`, applied in production by the user (`supabase migration list --linked` shows it remote; anon REST on `gbl_teams` moved from `PGRST205` to `42501`); the tracker changes confirmed live on paragon2 by grepping `BattleTrackerScreen-*.js` for `gbl_teams` and `gt-size-warn`).**

**The user is testing these features on their phone after today's league rotation.** Start the next session by asking what they found; their play-based reports have been right every time.

**Done this session:**
- **Saved teams of three** (`85a9e19`): in the logging modal, a full "Your team" shows "＋ Save team"; saved teams sit under it as three-sprite chips (tap fills the team, ✕ forgets it). New table `gbl_teams (user_id, team text[3])`, owner-only RLS, unique on `(user_id, team)`: order matters, lead first. Per player, shared by their alts. **Not** the Team Builder's `teams` table: its rows need IVs and moves the tracker never records, so a tracker save would have invented them. `listGblTeams` / `saveGblTeam` / `deleteGblTeam` in `lib/gbl.ts`.
- **25 / 50 / 100 battles a day** (`85a9e19`): a toggle in the day table's header (GO Battle Thursday 50, GO Battle Week 100). `daySize(played, picked)` in `lib/gbl.ts` is the one rule: the size picked, raised to the smallest of 25/50/100 that holds what is logged, so 36/50 and 69/100 read right on any device. The pick is localStorage `gbl-tracker-day-size`, keyed `account:YYYY-MM-DD` (`main` for the main account). It drives the + row, empty rows, the modal's "Battle n of N", and the calendar (`DayPicker` `limitOf`).
- **Lock warning** (`1b510a6`): a size below what is logged is `aria-disabled`; picking it shows a warning naming how many to undo ("delete the last 25 with ↶ Undo — or keep these and log the rest on another day from the calendar"). The count drops with each undo and the warning clears when the day fits. `BattleTable` is keyed by day so the warning does not follow you to another day. The user asked for "start a new battle day log" as the other way out; it is worded as logging on another day from the calendar, since days are calendar days.
- **Edge cases found by automated probes, fixed** (`4f5fde1`, tests in `battle-tracker-edges.test.tsx`): a stored size of `null` crashed the Log view; "Save team" was offered for the same Pokémon twice; backlogging into a day played past ~23:57 stacked battles on one 23:59 timestamp, leaving set order and Elo chain to chance on reload (`backdatedAt` now steps a second apart past 23:59).
- **Delete any battle, with Restore** (after the handoff was first written): an opened row has "Delete battle"; a notice "Set n, battle k deleted. Restore ✕" puts it back with its result, note, moves and original time. `removeBattle` / `restoreBattle` in `lib/gbl.ts` renumber the set around the gap (`unique (set_id, idx)`, idx 1..5): later battles move up in order on delete and back down from the end on restore, tested against a fake that enforces the unique rule (`gbl-renumber.test.ts`) and measured on the local DB. A set left empty is deleted and Restore rebuilds it (start time, Elo start and end). The Restore is dropped by the next log, ↶ Undo, or a day change. Several requests, not one transaction: a failure part-way says "reload to see the day as saved". No migration.
- **Saved teams can be deleted everywhere they are managed**: Team Builder (3 and 6) and the Battle Tracker already could; the challenge sheet's team picker (`ChallengeTeam`) now has a Delete beside the dropdown once a team is picked, with the Team Builder's confirm. The tournament roster form's "import a saved six" is left without one: picking imports and closes, and it never saves. Not seen in the browser (the local account has no friends, and the handoff says not to touch friendship rows); `challenge-team-delete.test.tsx` covers it.
- **Flaky test** (`c6e828f`): `combo-stress.test.tsx`'s `pick` waited 1s for a search row and failed twice under a full `npm run check` (passed alone and under plain `vitest run`, also on the previous commit). Now 10s, like `team-builder.test.tsx`.

**Known limits (reported, not fixed):**
- ~~The day-size pick is per browser.~~ **Fixed 2026-10-28:** saved per account and day in `gbl_day_sizes` (migration `20261028000000_gbl_day_sizes`; `listDaySizes` / `setDaySize` in `lib/gbl.ts`). localStorage stays as this browser's copy until the saved sizes load.
- ~~Backlogging more than ~60 battles after 23:59 rolls into the next day.~~ **Fixed 2026-10-28:** `backdatedAt` steps 1ms apart past 23:59, so all 100 a day fit.
- ~~The duplicate guard on "Save team" compares exact refs.~~ **Fixed 2026-10-28:** it compares Pokédex numbers, so a Shadow and a plain one (or two forms) of a species cannot be saved together. Logging (not saving) a team with duplicates is still allowed, as before.
- ~~Saved teams are not filtered by cup legality.~~ **Fixed 2026-10-28:** in a cup, only saved teams it allows are shown (`cupLegal`); the rest reappear in an open league.
- Still from the twelfth session: `CURRENT_SEASON` is a constant. ("Today" now rolls over at local midnight: `useLocalDay` in `BattleTrackerScreen.tsx`, fixed 2026-10-28.)

**Gotchas from this session:**
- Production `supabase db push` is refused by the auto-mode classifier: the user runs `cd app && npx supabase db push --linked --workdir ..` and must answer **Yes** at its prompt (the first attempt sat unanswered). Run from the repo root it fails with "Cannot find project ref" (wrong `--workdir`). Commit locally and hold the push until the migration is confirmed, or the live UI shows a feature whose table does not exist.
- A background task's "exit code 0" is its LAST command's. `npm run check > log; echo exit=$? >> log` reported 0 for a red gate and a push went out before it was caught. Read the `exit=` line, or `rc=$?` in the foreground.
- Seeding the user's local tracker: their local user id is `d55d3c75-aaf7-4a89-84a6-e9dcfa222812`; tag seeded sets with a format like `ui-seed-size` and delete by it afterwards.

### Previous session (twelfth)

**Twelfth session, 2026-10-21 to 10-27 (all pushed; `main` == `origin/main`, last code commit `4fe2064`; `npm run check` 1964/1964; TWO new migrations, `20261026000000_battle_tracker` and `20261026010000_gbl_alt_accounts`, both confirmed applied in production by anon REST probes; every frontend change confirmed live on paragon2 by grepping the live chunk).** The user picks the next item each request and will add new tasks in a new session.

**Done this session:**
- **Battle screen, one view** (`57ff812`): both sides at once, PvPoke-style — CP, IVs, rank, moves, shields, Shadow, and options (starting HP, starting energy stepped by one fast move, baiting per side, stat stages). The timeline is scrubbable: hover/scrub/pin updates HP bars, energy and charge bubbles (full HP and 0 energy before the first turn). Bait modes and stat stages are a literal port of PvPoke's ActionLogic gates, checked cell by cell against PvPoke's own `Battle` class on pvpoke.com. Fits 1440x900 and 375x812 without scrolling.
- **Double knockout reads as a tie** (`9027cce`): the Shadow Sableye mirror showed a win. Shields also clear their charge circle on the timeline.
- **Shadows use PvPoke's Shadow moveset** (`446d065`): before, every Shadow used its base form's moveset, which was why the Sableye mirror had no final Shadow Claw. `build-data.mjs` now emits `shadowMoves` (119 rows across 96 species); `movesFor(species, league, shadow)` checks it first. `verify-data` checks every ranked Shadow fields its PvPoke moveset. Rankings regenerated (the ~3h data run completed).
- **Battle Tracker** (`8e24924`): a GBL notebook at `#/play/tracker`. Five battles a set, 25 a day, Elo written per set; opponents' moves (only what was seen; rated default otherwise); a note per battle (owner-only, never returned by a shared function); a backlog calendar to log missed days; season stats, Elo chart, meta (recorded move %), and a ladder of friends plus opted-in players (`profiles.gbl_public`). Never feeds Show 6 records.
- **Alt accounts** (`78e4d3c`): up to two alts (three accounts in all), not named like the main `go_username` (trigger `gbl_accounts_guard`). Each account has its own season and ladder row; deleting an alt cascades to its sets.
- **Day log as a table** (`4fe2064`): no season stepper (fixed at `CURRENT_SEASON = 28` in `lib/gbl.ts`); the Log is a 25-row table of the day; a "+" row opens the logging panel as a portal modal (W/T/L keys only while it is open); Undo on the last row. Measured: modal 1080x689 at 1440x900, 343px wide at 375, actions pinned.

**Eleventh session (another session, 2026-10-16 to 10-21; not written up there, summarised from its commits):** provider sign-up refreshes the session before the profile insert (`ce4c47d`); Discord sign-in lands on Account (`26f3096`); trainer cards on Friends and Matches, Messenger-style chat (`573c1dd`); root `package-lock.json` removed, it broke the Cloudflare build (`f318ce0`); chat presence dots, typing, Seen receipts, unread counts (`0e5ec37`); team sprites keep an even shape (`019e760`).

**Open — needs the user (carried over):**
- Scheduled challenges still need the proposer's confirm — a decision not yet given.
- Custom SMTP for sign-up email (outsiders cannot sign up; steps in "Tenth session").
- Optional dashboard cleanup: the inert Vault secrets `coordinator_url` / `coordinator_service_role_key` and the deployed `coordinator` function.

**Known limits of the Battle Tracker (reported, not fixed):**
- The season is a constant: bump `CURRENT_SEASON` when season 29 starts, or switch it on a start date.
- "Today" does not roll over at midnight without a reload.
- Not seen with two real accounts (friends' seasons, ladder, meta across users): DB tests only (`supabase/tests/battle-tracker.test.ts`, 14).

**Candidates (none started, none promised):**
- The Report screen's own-Pokémon default moves ignore league and Shadow form (found while fixing Shadow movesets).
- Realtime and the tournament round panel still unseen live between two accounts (from the tenth session).

**How to verify (added this session):**
- Engine parity: on pvpoke.com, PvPoke's own `new Battle()` / `Pokemon` run in the page (in-browser harness); compare per battle.
- Deploy: Cloudflare's Git trigger is unreliable; POST the deploy hook (the user has it), then grep the live lazy chunk (e.g. `BattleTrackerScreen-*.js`) — the index alone is not proof. A build can sit queued during a Cloudflare incident; the user retries it in the dashboard.
- Production migrations: an anon REST call to a new function/table changing from `PGRST202`/`PGRST205` to `42501` proves it applied.
- DB suite: `npx vitest run --config vitest.db.config.ts` (local Supabase in Docker). Two pre-existing local friendship rows make some `social` tests fail locally; environmental, left alone. Each tracker test run uses its own format key so reruns do not collide.
- A portalled modal sits outside `.gt`: CSS variables it needs must be defined on the modal class too (`.gt-modal`).

### Previous session (tenth)

**Tenth session, 2026-10-15 to 10-16 (all pushed; `main` == `origin/main`, last code commit `dca9de8`; `npm run check` 1911/1911; CI green; TWO new migrations, `20261015020000_remove_coordinator` and `20261015030000_start_round_waits_for_timer`, both confirmed applied in production; every frontend change confirmed live on paragon2).** The user picks the next item each request; details of each change are in "Tenth session — details" just below.

**Done this session:**
- **Removed the blind queue, the open offer board and the coordinator** (user's decision; revisit after tournaments and challenges settle). The expiry sweeps now run as plain pg_cron jobs; in production that deleted 11 expired messages on the first run (user approved). Closes old item 2.
- **Tournaments:** the round panel ("View your matchup") uses the Match screen's versus layout, all 12 on one screen at 1440/1280/1024/375/360; forcing the next round is refused before the round timer ends (DB + host button with reason). Show 6 only was already enforced. Judges kept.
- **Shedinja** as a showcase-only species: profile favourites, home and Report searches, a Report card with a "can't be used in Trainer Battles" notice; out of every league, pool and picker.
- **Crash hardening:** error boundaries around each screen and the shell; a screen-switching sweep test. The user's Account <-> Play blank page was a local dev hot-reload artefact, not reproducible on production.
- **Phone:** challenge/roster sheets scroll as one piece with the page locked behind (user confirmed on their phone); 44px confirm buttons; full-roster hint visible on phone Teams; Report leagues panel fits 360x780 after a pick.
- **Layout:** signed-in header stays one row from 821px up (glyph-only Account <1180, emblem-only league tabs 821-1023); profile card stacks on its own width; chat list starts collapsed where it would cover the page; Analyze opens on a random species.
- **Measured and closed without code:** Rankings 100-row page change (no fix beats the noise).

**Open — needs the user:**
3. **Scheduled challenges still need the proposer's confirm** — a decision the user has not given.
1. **Custom SMTP for sign-up email** (moved to the end by the user): built-in SMTP reaches team addresses only, so outsiders cannot sign up. Steps were given in the tenth session (Resend with an owned domain, or a Gmail app password; Auth -> SMTP Settings; raise the email rate limit; Site URL/redirects on paragon2; test with an outside address).
- Optional cleanup the user may do in the dashboard: delete the inert Vault secrets `coordinator_url` / `coordinator_service_role_key` and the deployed `coordinator` function.

**Candidates (none started, none promised):**
- Realtime (bell, badges, chat list) has not been seen live between two accounts; only unit tests and deploy checks.
- The tournament round panel and timer rule have not been seen in a real running tournament (harness and tests only).
- The chat list's collapsed/open choice is not remembered across reloads (user said leave it).

**How to verify here (learned over the last two sessions):**
- The pane's dev server is stopped between turns: `preview_start` again. The pane may refuse localhost while a site check is pending; retry.
- The pane never runs animations: `.screen-enter`'s `rise-in` sits at t=0 with an 8px offset, so finish it (`getAnimations().forEach(a => a.finish())`) before measuring pinned positions.
- Signed-in screens: the user's local account is `lahrimea@gmail.com` ("polymathematics"), signed in in **their Chrome** (Claude in Chrome, localhost:5174 or 5173 share it). The Chrome window would not resize; a same-origin `<iframe>` of 375x812 appended to the page shares the session and measures as a phone (remove it afterwards). The permission classifier refused resetting a local test password even with the user's OK; do not retry.
- Local sign-up mail never leaves the machine: Mailpit at http://127.0.0.1:54324 (API `/api/v1/messages`).
- Performance: the shell cannot reach the pane's dev server. Headless Chrome over raw CDP (no puppeteer) against `vite build --base ./` output in the scratchpad loaded by `file://`, or against paragon2, with `Emulation.setCPUThrottlingRate` 4 and the `Profiler` domain, found the Rankings cause in one profile.
- Layout of a component needing data you do not have (a 6v6 match): a temporary `app/harness.html` + `app/src/__harness.tsx` built with a config that overrides `rollupOptions.input`, measured in headless Chrome, then deleted (Tailwind only sees classes inside `app/`).
- Production signed in: the user's Chrome is signed in to paragon2 as **HabibiEX** (alahrime@gmail.com), with two real Great League matches against Azitis (Show 6 and 3v3). Read-only checks only: never submit reports, accept, decline or save. Hash routes reach every Play screen (`#/play/matchmaking|friends|chat|tournaments|records`, `#/account`, `#/play/players/<uuid>`); an open match is in memory only, reached by "Open match" on Matches.
- A same-origin `<iframe>` of the wanted size, appended to the page in Chrome, measures any width signed in (remove it afterwards). The pane's `screenshot` is only reliable at scroll 0: clone the element into a `position:fixed` overlay at the top to look at something further down.
- `gh` works (`gh run list`, `gh run view <id> --log-failed`, `gh run watch <id> --exit-status`). A deploy is confirmed by grepping every chunk the live `index-*.js` names (`LC_ALL=C grep -a`), not just the index.
- The pane runs no `requestAnimationFrame` (it reports hidden): code that measures after a commit uses `flushSync`, and a measurement script must not wait on rAF.
- A blank local page after an edit, with `must be used within ...Provider`, is Vite hot reload re-evaluating a context module; reload the page. Production never does this; the error boundaries now show a Reload button instead of a blank page.
- To lay out a component with data you do not have, a temporary `app/harness.html` + `src/__harness.tsx` served by the running dev server works (`/harness.html?w=<content width>`), measured at the real content widths (`.screen-enter`: 1192 at 1440, 1032 at 1280, 776 at 1024, 327 at 375); delete both before committing.
- Migrations: push the migration alone first when the client depends on it, confirm with `npx supabase migration list --linked --workdir .`, then ship the client. `match_offers` grants SELECT column by column (`20261013020000`): a new column needs its own `grant select (col)`.
- Data: `npm run data`'s teams step takes ~3h. If `rankings.json`/`matrix.json` come out byte-identical and `teams.json` cannot mention what changed, stop it (`pkill -f cache/teams.mjs`). A species-list change makes `verify:coordinator-bundle` fail: run `npm run build:coordinator` and commit the bundle (no redeploy needed, it only uses `rulesHash`).
- Local DB: `docker exec supabase_db_paragon-iv psql -U postgres -tAc "..."`; apply new migrations with `npx supabase migration up --local` (never `db reset`: it wipes the user's local account). The full DB suite's only failures are the 5 environmental `social.test.ts` ones.
- `src/test/setup.ts` stubs `lib/realtime` globally; a test that needs it calls `vi.unmock` or mocks it itself.

### Tenth session — details

- Coordinator removal: **Resolved by removal (user's decision, tenth session):** the blind queue, the open offer board and the coordinator are gone; revisit once tournaments and challenges are settled. Migration `20261015020000_remove_coordinator.sql` unschedules `coordinator-tick`, drops `coordinator_tick()`, and runs `sweep_expired`/`sweep_matches`/`sweep_messages` as three plain pg_cron jobs (no Vault, no Edge Function). Kept for a revisit: the tables, `pair_queue_entries`, `accept_offer`'s verified branch, `verified_hash`. Removed: `supabase/functions/coordinator`, `build:coordinator`/`verify:coordinator-bundle`, `tools/m2a-roundtrip.ts`, `tools/opponents.ts`, `supabase/tests/coordinator-tick.test.ts`, the queue/board UI (Matches is now just your match list) and `joinQueue`/`leaveQueue`/`myQueueEntry`/`listOpenOffers`/`createOffer`. Left for the user: the Vault secrets `coordinator_url`/`coordinator_service_role_key` and the deployed `coordinator` function (inert). Shipped (`d52fd09`) with the user's OK; migration applied, the three sweep jobs ran `succeeded` in production, `coordinator_tick` gone, messages 21 -> 10, new Matches screen live. Counted before shipping: 11 of 21 messages past their 7-day expiry deleted, 1 expired offer lapsed, 0 matches changed (the two open ones were ~7h old; they turn `unverified` 48h after creation if unreported).
- ~~Rankings 100-row page change~~ **Measured and closed (tenth session):** 200-400ms at 4x CPU in headless Chrome (375x812, `vite build --base ./` served locally), almost all style/layout/paint of 100 rich rows; `useSlidingMarker` only moves that layout earlier, it does not add any. A/B by injected CSS, two runs each: `table-layout: fixed`, `contain: layout style` on cells, no animations, `content-visibility` on rows — none beat the run-to-run noise (baseline itself ranged 210-345ms). No fix worth the code; 25-row pages are ~85ms.
- ConfirmDialog buttons are 44px tall at <=820px (were 35px); measured at 375.
- Teams on a phone: the full-roster Suggest hint now renders under the roster in the panel instead of hidden inside the pinned dock (test in `team-builder.test.tsx` "on a phone", fails on the old placement).
- Profile card stacks on its own width (`@container profile (max-width: 720px)` on `.profile-screen`), not the viewport's: beside the Play rail an 800px window gave a 552px card, the six in a 194px column with 59px tiles; now stacked there with 167px tiles. 1024: side by side, 418px + 300px, tiles 134px. 375: stacked, 2-across, 143px. Measured with mock card markup in the pane (signed out), not on a real profile.
- Report at 360x780, closed: picking from the pinned search now scrolls so the every-league panel's last row is in view (`ReportScreen`, `flushSync` the species patch, then scroll to the card or further, never past the card's height); phone seams tightened (side gap 12px, hero-body bottom 8px, verdict margin 4px). Measured: Azumarill/Registeel/Charizard end at 769 with the card whole; Medicham 772, Galarian Stunfisk/Darmanitan (two-line names) 780 with 13-36px of the card top under the bar. The pane runs no `requestAnimationFrame`, hence `flushSync`. A fresh load still opens with the header on the first screen (unchanged).
- Analyze opens on a random species each page load (user request): the provider's initial `species` is `openingA`, the Battle screen's random left side (`randomMatchup('great')`); `INITIAL_STATE.species` stays `azumarill` for tests. `report-wiring.test.tsx` reads the rendered species instead of assuming Azumarill.
- Match at 1024x768, closed: the signed-in header wrapped because the bell joined a row with no spare width. Below 1180px Account is glyph-only (`.nav-account-label` hidden, `aria-label="Account"` keeps its name). Measured in production signed in (HabibiEX, 1024x768 iframe, read-only): nav 76px (was ~120); Versus panel 701px, so with it scrolled under the nav the sixth pair ends at 768, exactly the fold (3v3 ends at 474 rel.). At 1181 the label is back and the row still fits with a stand-in bell. 821-1023px: closed the same session — there the header's league tabs show emblems only (`leagues.css`, `aria-label` = the league name on each tab), so the signed-in header needs 799px; measured one row (76px) at 821, 900, 1023 and 1024 with a stand-in bell, no overflow, tabs 46x44.
- Chat dock, closed: the open list (17rem, up to 70vh) covered the page's right edge at every width under ~2168px (the shell is 1640px at most), not only at 1180. `ChatDock` now starts the list collapsed under `(max-width: 2167px)`; the collapsed bar keeps the unread badge and the toggle opens it. Not remembered across reloads. jsdom's matchMedia stub reports false, so the old tests still see it open; new test in `chat-dock.test.tsx`. Measured in production at 1180x800 on HabibiEX's Match screen: collapsed bar 58px tall at the bottom-right (was 351px, six rows); expand/collapse works.
- Tournaments (user's spec, tenth session): Show 6 only was already enforced (host sheet lists size-6 formats; `create_tournament` refuses others). **Round panel:** `MatchupPanel` now renders the Match screen's `MatchTeams` (rosters mapped to `PublicMember`, both profiles loaded, opponent code from the tournament friend-code policy, banners open profiles via `onProfile`); `MatchTeams` gained `hideMine` (dashed "Hidden" slots) and a "Their team" fallback title. Measured in a temporary harness at the real content widths: Versus panel 578px at 1440x900 and 1280x720 (room 824/644), 701px at 1024x768 (room 692: the sixth pair ends exactly at the fold, as on the Match screen), 703px at 375x812 and 360x780 (room 748/716); no overflow. **Rounds:** organiser and judges (kept, user's choice) advance; `20261015030000_start_round_waits_for_timer.sql` refuses a forced start before `round_ends_at` (reported games count by themselves after it), and the host button is disabled with the reason and time left until then. DB test `tournament_rounds` 3 and the reach test updated; `m5-tournament-roundtrip` 6a ends the timer by admin before forcing.
- Shedinja (user request, tenth session): PvPoke marks it `released: false` (banned from Trainer Battles). `build-data.mjs` has a `SHOWCASE_ONLY` allow-list that lets it in with no league membership and `showcaseOnly: true`; species.json diff was exactly that one row (every other species byte-identical; `dataRev` changed, as with any data edit). App: `SHOWCASE_IDS` makes `isSimulated` false (out of ROSTER, pickers, `everyRefFor`, opponents, formats, the move catalogue) without naming it in the held-out note; `SpeciesSearch includeShowcase` (profile favourites, both Report searches, the home page search) offers it. `ReportScreen` is now a wrapper: a showcase species gets `ShowcaseReport` (sprite, types, base stats, moves, a notice) instead of the full report, keyed so hooks never change order. Test `showcase-species.test.tsx`. Seen in the pane at 1024 and 375; normal and shiny pokemondb sprites both 200. To add another such species: add its id to `SHOWCASE_ONLY` and run `node scripts/build-data.mjs && npm run best-spreads` (not `npm run data`, whose teams step is ~3h).
- Crash switching Account <-> Play (user, local dev, blank page): not reproducible on production (desktop and 375 iframe, signed in, slow and rapid switching, every Play screen, an open match, a profile, back/forward) nor in a jsdom sweep. The only crash seen was dev-only: after a hot update the shell threw `useNotificationsContext must be used within NotificationsProvider` (a re-evaluated context module). Added `components/ErrorBoundary.tsx`, used around each screen (inside the `key={state.screen}` div, so navigating clears it; "Try again") and around the shell ("Reload"); before, any render error blanked the whole app. Sweep `screen-switching.test.tsx`: every rail screen <-> Account <-> section <-> home, signed in and out, waits out lazy screens, asserts the address landed, the shell survived and nothing logged an error; plus Account/Play x5 and back/forward.
- Phone: accepting a challenge, the team picker's bottom and Accept were unreachable. The sheet scrolled an inner box inside a fixed backdrop (phone swipes scrolled the page behind instead). Now `.challenge-sheet-backdrop` is the scroll container (`overflow-y: auto`, `overscroll-behavior: contain`, `place-items: safe center`, safe-area bottom padding), the page is locked while any sheet/modal is open (`:root:has(...)`), and `.modal-panel` sizes use `dvh` with a `vh` fallback. Measured at 375x667 with a 1,400px sheet: starts at 16px, scrolls to Accept at 630. Confirmed on the user's phone (they scrolled to the bottom and accepted). Guard tests in `responsive.test.tsx`.

### Previous session (ninth)

**Ninth session, 2026-10-15 (all pushed; `main` == `origin/main`, last code commit `ff8da92`; `npm run check` 1960/1960; CI green — it had been red on half its runs, see below; TWO new migrations, `20261015000000_counter_links_original` and `20261015010000_realtime_bell`, both confirmed applied in production; every frontend change confirmed live on paragon2).** The user works down the list below, one item per request; details of each change are in "Ninth session — details" just below.

**Done this session:** list items 4 (closed: no crash), 5 (signed-in production check), 6 (phone checks), 8 (counter-challenge link), 9 (Realtime for bell, badges, chat list); costume Pikachus removed; GO artwork for 11 Megas; Match paired layout below 1280px; IV bars in thirds (ticks at 5 and 10) with a green-yellow-red fill; two profile fixes (duplicate "Unique opponents" label, giant favourite tiles at 481-760px); a real ConfirmDialog focus race; CI's 5s test timeout raised to 30s.

### Ninth session — details

5. **Done 2026-10-15 (ninth session), read-only, in the user's Chrome signed in as HabibiEX:** Matches, Friends, Chat, Tournaments, Records, Account, a friend's profile (Azitis), the profile editor (opened, cancelled) and both open matches (Great Show 6 and Great 3v3) all render production data; no console errors, no 4xx/5xx resources. Only Great League matches existed, so Ultra/Master Match is unseen. One fix: the profile's Show 6 row said "Unique opponents" a second time, now "Show 6 opponents". Noted, not changed: the expanded chat dock covers the right edge of Match and profile at 1179px wide (it collapses).
6. **Done 2026-10-15 (ninth session)**, measured in the user's Chrome through same-origin iframes (production for the editor and dialog, read-only; localhost for the fix). Profile editor at 360x640 and 375x812: fits, the body scrolls (`.modal-body`) with Cancel/Save pinned, favourites end above the footer, the trainer picker opens inline 4-across, no overflow. Confirm dialog (Delete team, cancelled) at 360 and 375: centred, nothing clipped, focus on Cancel; its buttons are 35px tall (under the 44px touch guideline, not changed). **Fixed:** at 481-760px the stacked profile showed the six favourites 2-across as squares, 275-335px each, 850-1000px tall; now 3-across there (270-449px tall), still 2-across at <=480. Not changed: at 761-~900px the six sit in a ~194px column beside the trainer, so filled tiles are ~59px wide.
8. **Done 2026-10-15 (ninth session).** Migration `20261015000000_counter_links_original` (applied in production before the client shipped): `match_offers.counter_of` (server-written, column-granted to `authenticated`), and `create_challenge` takes an optional `p_counter_of`, which must be an open, unexpired challenge the target sent the caller, and declines it in the same transaction (the client no longer calls `decline_challenge` after; "counter sent but couldn't decline theirs" is gone). Reads embed both directions (`counter_of`, `countered:match_offers!counter_of(id)`). Cards: a counter is labelled "Counter" with "Your counter to their challenge" / "Their counter to your challenge"; the original reads "Declined — countered". DB tests in `challenges.test.ts` (link readable by both, atomic decline, bad counters refused with nothing written, no client write). Not seen in a browser with two accounts.
9. **Done 2026-10-15 (ninth session), not yet seen live between two accounts.** `lib/realtime.ts` `subscribeToTables`: one Realtime channel per consumer, table-wide (RLS filters delivery), 300ms debounce. Chat list listens to `messages`; bell to `match_offers, friendships, tournaments, tournament_pairings`; badges to `match_offers, friendships`. Polls kept as a 60s fallback. Migration `20261015010000_realtime_bell` publishes friendships/tournaments/tournament_pairings (check it applied: `npx supabase migration list --linked`). Stubbed globally in `src/test/setup.ts`.
- **Also 2026-10-15:** costume Pikachus dropped in `build-data.mjs` (only `pikachu` remains; rankings/matrix/teams unchanged, so the 3h teams step was stopped); a saved team holding one loads with that slot empty and a notice. 11 Megas with no pokemondb render (Raichu X/Y, Victreebel, Starmie, Dragonite, Skarmory, Staraptor, Chesnaught, Delphox, Greninja, Malamar) now use PokeMiners `Pokemon - 256x256` GO icons (`GO_MEGAS` in `lib/data.ts`), all 22 URLs 200.
- **Done 2026-10-15:** Match below 1280px now uses the paired rows phones use (`useMedia('(max-width: 1279px)')`); before, a 1024 side was one card across, six deep. Measured on the user's real Show 6 match in production at 1024x768: rows 95px, cells 376px, nothing clipped; the nav wraps to two rows (~120px) there, so the sixth pair ends ~90px below the fold. 1280 unchanged (596px).
- **Done 2026-10-15 (user request):** IV bars (`IVAdjuster`, used by Report, Battle, Add Pokémon) are split in thirds like GO, gaps after 5 and 10 (was 4/8/12). The gaps are 1px spacer columns derived from `GROUP` (a margin used to shrink the tick before it). The lit fill blends green (to 5) → yellow (8) → red (12+) in OKLCH, per-tick gradients sharing edge colours (`ivColor`). Measured: 15 ticks all 11.3px, thirds 60.3px each.
- **CI was red on 15 of the last 30 runs (2026-10-13 to 10-15)**: 14 were vitest's 5s per-test timeout, a different screen test each time (combo-stress, interactions, …; 1-3s locally, over 5s on the runner). `vitest.config.ts` now sets `testTimeout: 30_000` (ninth session). `confirm-dialog.test.tsx` ("starts on Cancel") failed CI on `7c13c58`: a real race, not load — `ConfirmDialog` moved focus in a passive `useEffect`, so the dialog was in the DOM with focus still on `<body>` (proved with a MutationObserver probe, old code fails every time). Now `useLayoutEffect`, and the test reads focus at first sight of the dialog.
- `confirm-dialog.test.tsx` "starts on Cancel" was a real race, not load: focus moved in a passive `useEffect`, so the dialog was in the DOM with focus on `<body>`. Now `useLayoutEffect`; the test reads focus at first sight of the dialog (MutationObserver) and fails every time on the old code.

### Previous session (eighth)

**Eighth session, 2026-10-13 to 10-15 (all pushed; `main` == `origin/main`, last code commit `c99e037`; `npm run check` 1952/1952; ONE new migration, `20261014000000_pinned_trophies`, confirmed applied in production before its UI shipped; every frontend change confirmed live on paragon2).** The user works down the list below, one item per request; the details of each change are in the sections that follow this one.

**Done this session:** list items 10 (cups in the Matchmaking queue), 11 (full-roster Suggest hint), 12 (pinned trophies); the mobile revision (Report pinned search + every-league panel, Battle versus strip, Teams, Matches, Match — all below); Show 6 Match with all twelve on one desktop screen; Rankings page changes 4-5x faster (`defaultSpreadFor` index); the account page clearing stale signed-out messages; `.claude/launch.json` pins the dev server to 5174 (`--strictPort`; Vite ignored the assigned port and the pane could not open it).

### Previous session (seventh)

**Seventh session, 2026-10-13 (all pushed; `main` == `origin/main`; `npm run check` 1932/1932; `check:db` 303/308, the 5 reds are the environmental `social.test.ts` ones; THREE new migrations, all confirmed applied in production, and every frontend change confirmed live on paragon2 by grepping the deployed bundle).** The user asked for friend profiles (favourites and records), fuller challenge sending/accepting, a battle screen with both trainers, IVs hidden in matches, the league shown once, and a cleanup pass.

**Mobile revision (user's request 2026-10-14: "usable for users when they're out playing the game"), three steps in order:**
1. **Done:** pinned search on phones (<=820px, the Report's one-column breakpoint; touch only — `and (hover: none)` — since `bef9ad5`). The full nav (231px at 375) is no longer pinned there (`position: relative`, keeps z-index for its menus); a `.nav-slim` bar with only the league tabs is (user chose a slim pinned bar with league tabs over letting it all scroll away). `--nav-h` is 64px there and is the slim bar's own height. The Report has a phone-only `.report-search-bar` pinned under it; picking scrolls to the top (card and IVs). Measured at 375: 121px pinned in total (was 231), bar flush under the slim bar at scroll 2000 and 3500, no horizontal overflow, dropdown on top; 1024 unchanged (nav sticky 76px, z 50). The pane froze `.screen-enter`'s `rise-in` at t=0 (8px offset); finish the animation before measuring pinned positions.
2. **Done:** every league at once (user chose this over a compact current-league verdict). `leagueVerdicts(ref, iv, bestBuddy)` in `lib/engine.ts` reads rank, % of rank-1 stat product, CP and level from the same `getEntry` tables as the Report; `components/LeagueVerdicts.tsx` renders a row per league under the IV steppers (all widths), the current one pressed, a tap switches league via `leaguePatch`. Phones (<=820): card, roll and leagues lead the column (CSS `order: -1`), the card's sprite is 88px (inline-sized, hence `!important`), the league name is hidden in the rows (emblem + full `aria-label`), cells `nowrap` with content-sized columns. Picking from the pinned search scrolls the card to just under the pinned bars (measured from the bar, not hard-coded). Measured: 375x812 the panel ends at 793 for Medicham, Azumarill, Registeel, Mewtwo; **360x780 it ends at 809, ~30px (half the Master row) below the fold**; no clipping or overlap at 360 or 375; 1024 unchanged except the new panel. "Over the cap at level 1" was dropped: every species is under 1500 at level 1. Cost: two more tables per species switch, ~20-35ms each on this machine. `combo-stress` timed out twice inside `npm run check` and passed in 2 plain `vitest run`s and the next gate; it never opens the Report.
3. **Done:** both battling Pokémon in one phone view. Below 680px (where `.bt-pair` already stacks, not 820) the Battle screen gets a `.bt-versus` strip pinned under the slim nav (user chose pinned): each side a button (`VersusMon`) with sprite, name (two lines, so a form like "(Galarian)" is never cut), CP, IVs and an HP-left bar, the winner tagged "Wins"; the middle shows the margin and the shields. It reads `matrix[shieldsA][shieldsB]`, the same result as the outcome panel. A `.bt-edit-switch` and `.bt-pair.is-editing-a|b` show one side's editor at a time; tapping a strip card opens that side and scrolls its editor under the strip (target from the strip's sticky `top` + height, since it is not yet pinned when tapped). Measured at 375: strip 98-112px, pinned at 64 after 1,200-1,500px of scroll, live update on an IV change matched the outcome (28%), no clipping at 360 or 375, no overflow; result moved from 2,993px down to 1,981px; desktop shows neither strip nor switch. Strip rules are their own 680px block: `responsive.test.tsx` reads the first 400 characters after the first `max-width: 680px` for the pair's stacking rule.

**Rankings page-change freeze — fixed 2026-10-15.** The hang was the page change, not the scroll (scrolling measured smooth). Cause: `defaultSpreadFor` built a 4096-roll table per new species just to print the row's spread. Now `scripts/build-best-spreads.ts` records `defaultIv`/`defaultIvBB` (`[roll key, rank]` per league, BB only where it differs) from an uncached `buildTable` + `defaultFromTable`, and `defaultSpreadFor` rebuilds the entry with one `bestAt` (getTable's construction: Shadow multipliers, `statAtk/statDef`, `formsAt`, stored rank), cached, falling back to the table when absent. Exhaustive check at the time: 4,726/4,726 (species, Shadow, league, BB) identical; `verify-data` re-checks every 40th species and failed on a one-rank corruption. Headless Chrome, 375x812, CPU x4: next page 404 -> 80-92ms (25 rows), 1,542 -> 299-359ms (100 rows). What remains is layout of the new rows (forced early by `useSlidingMarker`'s layout effect). Every other `defaultSpreadFor` caller (PokemonCard, Cores, Matchmaking, AddPokemonModal, monFor, Battle) gets the same speedup. `species.json` changed only by the new fields; `rules.bundle.js` was rebuilt for it (data only, no coordinator redeploy needed). The pane's site check got stuck this session; measuring used `vite build --base ./` into the scratchpad loaded from `file://` in headless Chrome over CDP.

**Match screen, Show 6: all twelve in one screen — done 2026-10-15 (user request with screenshots).** `MatchTeams` cards go two columns from a 24rem side (was 40rem, so a ~530px side showed one column and three cards per screen) and are compacter (sprite box 80px/72px sprite, move rows `min-h-7`, name `text-base`); each card is an `@container` and below 14rem (a ~1280px screen) the sprite box drops to 56px, the move icon hides (the row tint still carries the type) and the name goes `text-sm` so form names do not wrap and push rows apart. Measured in headless Chrome against a temporary harness (MatchTeams with the user's two teams inside the real shell markup, built with `vite build` into the scratchpad, files removed): Versus panel 586px at 1536x765 and 1440x800, 596px at 1280x720, all inside the viewport below the 76px nav; 2 columns x 3 rows per side, row tops identical across sides, nothing clipped or overflowing. 1024 stays one column per side (sides are ~280px) and phones one column: not addressed. Not checked against a real signed-in match.

**Mobile pass, part 2.** **Teams done 2026-10-15** (design approved): below 820px (`usePhone`, a `useSyncExternalStore` over `matchMedia` in `TeamBuilderScreen`; jsdom's stub reports false, so desktop behaviour is what the old tests see) a roster member is a compact `PokemonCard` row (`.team-slot-phone`: types, level and move counts hidden, the set as one-line chips) that a tap opens into the full card, with its own ✕ (a tap no longer removes on phones). The search and Analyse/Suggest render once, either in the panel or pinned in `.team-dock` under the slim nav (the full-roster hint is hidden inside the dock; `aria-describedby` still points at it). `.mx-rowhead` is 120px wide on phones. Measured at 375 (Show 6, six members): rows 67px (six = 462px, was ~950 compact / ~1,600 full), dock 100px pinned at 64 after 2,500px of scroll (164px pinned in all), nothing clipped (the roll needed the ✕ reserve cut to 40px), ✕ 5px clear of the chips, tap expands to 255px and back; matrix shows 3 member columns beside the opponent column (was ~1); 1024 unchanged and the switch is live on resize. Tests: `team-builder.test.tsx` "on a phone" (2). **Matches and Match done 2026-10-15** (design approved; `usePhone` now lives in `lib/usePhone.ts`, shared by Teams, Matches and MatchTeams). Matches on a phone: the format is one `LeagueSelect` (`.format-select`, ~44px instead of six wrapping buttons at 228), roster members are the Teams compact rows (tap opens, ✕ removes) and every empty slot collapses into one `.team-slot-add-row` ("Add (n of size)"), and the search plus Join/Leave queue render once in a pinned `.team-dock` (Post an offer stays on the board: it opens its own options). Measured signed in (the user's local account in their Chrome, through Claude in Chrome, in a 375x812 same-origin iframe since the window would not shrink): dock 108px pinned at 64 after 1,200px, Join at 511px on load and enabled with three members, rows 67px, board at 1,046px (was 1,348), page 1,482px (was 1,784), nothing clipped, no overflow; desktop at 1512 unchanged. Match on a phone: `MatchTeams` renders `PairedTeams` — a slim header with both trainers and codes, VS and the format on one line, then six rows pairing your n-th with theirs (mirrored), each cell sprite + name + all three moves; a tap opens the full `Card` under the row. Measured in the headless-Chrome harness (the user approved a stand-in match): Versus panel 707px, so all 12 Pokémon and 36 moves fit below the 64px slim bar at 375x812 (42px spare), 360x780 (10px) and 390x844 (74px); rows level, nothing clipped. The account the user made locally is `lahrimea@gmail.com` ("polymathematics"); local sign-up mail lands in Mailpit at 127.0.0.1:54324, never a real inbox. Its Account page said "Email not confirmed" under "Signed in as": **fixed 2026-10-15** — not a stale session but two leftover screen messages (the sign-up "check your email" notice and Supabase's sign-in error from an attempt before confirming) that nothing cleared when the session arrived from the confirmation link in another tab. `SignInScreen` now clears `notice` and `message` when a user id appears, except a Discord error read off the URL (`keepMessage`), which has nowhere else to live. Tests in `sign-in.test.tsx` (the reported sequence, and the Discord error surviving; the latter fails without the exception). **Pooler (user note 2026-10-15):** nothing in the repo opens a direct Postgres connection to the hosted project (the app and the coordinator use supabase-js over HTTP); only `supabase/tests` connect directly, to the local stack on 54322. Port 6543 applies if a server-side direct client is ever added.

**The original list, with the detail behind each item (superseded by "Open" above, which keeps its numbers):**
1. Sign-up confirmation emails are not delivered on the hosted project (only team addresses, a couple an hour), so outsiders cannot sign up. Fix is the user's (custom SMTP in the dashboard); offer exact steps.
2. ~~Prove the coordinator tick works in production.~~ **Checked 2026-10-13: it does NOT work.** `cron.job_run_details`: 1,440 `succeeded` runs in the last day, but `net._http_response` (6h retention): 358 of 360 calls answered `401 {"code":"UNAUTHORIZED_INVALID_JWT_FORMAT","message":"Auth header is not 'Bearer {token}'"}`, 0 answered 200. So in production nothing is ever verified, paired or swept (offer board, queue, offer lapsing, `mismatch` matches, message expiry). The function relies on the gateway's `verify_jwt` and reads no header itself, so the gateway is rejecting the Vault value `coordinator_service_role_key` as not JWT-shaped: most likely a new-style `sb_secret_…` key, or a pasted newline/space, rather than the legacy `service_role` JWT (`eyJ…`). Reading the secret was refused by the permission classifier, rightly. **Fix is the user's:** `select vault.update_secret((select id from vault.secrets where name = 'coordinator_service_role_key'), '<legacy service_role JWT>');` then re-run `select status_code, count(*) from net._http_response where created > now() - interval '5 minutes' group by 1;` via `npx supabase db query --linked` and expect 200s.
3. Scheduled challenges still need the proposer's confirm; the user was asked in session five whether to drop it and never answered.
4. "Rankings crashes when changing pages after toggling shiny": reported, never reproduced; needs steps or the error text.
5. The production check signed in (friend profiles, challenges, Match screen across leagues, profile editor). **Waiting on the user**: the assistant does not sign in to the live site; the user signs in in the browser pane and the assistant drives the rest, asking for the second account's sign-in when needed.
6. Phone-width checks never done: profile editor, confirm dialog, the profile at 640–760px.
7. ~~Move the remaining `window.confirm`s to `confirmDialog`, plus a focus trap.~~ **Done 2026-10-13 (`fc4e2de`):** no `window.confirm` left in `app/src`; Tab/Shift+Tab cycle the dialog's buttons (test fails without the trap; measured in the pane); Cancel tournament's way back is "Keep it". Danger token still not added (optional, never asked for).
8. A visible link between a counter-challenge and the original.
9. Realtime instead of polls for the bell, badges and chat list.
10. ~~Limited cups in the Matchmaking queue and tournament format pickers.~~ **Done 2026-10-14:** the tournament host sheet already had them (session four). The queue picker (`MatchmakingScreen`) now lists the league's standard formats (plain league, then its cups) before your own; your saved copy of a standard one is hidden and found by rules hash. Default: your first own format, else the plain league, so "no saved format, nothing to queue with" is gone. A standard format is saved on first Join/Post through `versionFor` (then formats are re-read, so it is not saved twice). A cup's pool restricts the search and the "+" and drops members it bans. Tests in `matchmaking.test.tsx`. **Not verified in the browser signed in** (reading the local test password was refused by the permission classifier); the picker row is `.format-choices`, which wraps.
11. ~~A hint or swap suggestions when "Suggest next pick" is disabled on a full roster.~~ **Done 2026-10-13:** a hint beside the button on a full roster ("Analyse lists swaps, or clear a slot…"), tied by `aria-describedby`; swaps already come from Analyse, so no new engine work. `.team-actions` buttons no longer shrink; the hint wraps under them on phones (measured at 1024 and 375, no overflow).
12. ~~Pinning favourite trophies on the profile.~~ **Done 2026-10-14:** `profiles.pinned_trophies uuid[]` (at most 3, `20261014000000_pinned_trophies.sql`, refusal case in `profile-showcase.test.ts`). On your own profile each trophy has a "☆ Pin" toggle that saves at once (`saveNow`, which replaced `setFavorites`); pinned trophies lead the case in pin order (`pinFirst` in `lib/profile.ts`) with a medal-coloured border, and visitors see "★ Pinned" with no control. The 4th pin is disabled with a title. The migration was pushed alone and confirmed applied before the UI push, since `getProfile` selects the column. **Not looked at in the browser signed in.**

**Cleanup done at the end of the session (13 and 14 on that list):**
- Deleted the unused cup-filter `allow` plumbing: `topThreats`, `alternativesFor`, `completionsFor` (`lib/matchupMatrix.ts`), `sampleFieldTeams`, `completionPool`, `analyseTeam`, `analyseShow6`, `weaknessesAgainst`, `suggestSwaps`, `suggestCompletions` options (`lib/teambuild.ts`), and the `MatchupMatrix` prop; no screen passed it since the header cup control was removed. `cupLegal` stays (Rankings uses it). Its one test went with it.
- Records' Profile view no longer reads the match history it does not show (it used to fire `listMyRecords` + `listPlayerGames` on open, doubling the profile's own `listPlayerGames`); the history loads when its tab is opened. Test in `records-screen.test.tsx` fails on the old code.
- This table: M2b marked deployed, the stale "M3b planned" row removed, M2a's Vault note corrected.

- **Friend records** (`20261013010000_friend_record.sql`, DB test `supabase/tests/friend-record.test.ts` 4/4): `friend_record(p_user)` is SECURITY DEFINER and returns free-match totals only (wins, losses, unique opponents; confirmed matches; a loss is "not more rounds won", the same rule as `my_match_records.won`) to the player themself and accepted, unblocked friends. Anyone else, including past opponents, gets no row. The user chose this over keeping free matches fully private. Client: `friendRecord` in `lib/profile.ts`.
- **Profiles** (`PlayerScreen`): a "Free matches" stat strip (yourself and friends); for a friend, their friend code, a "Challenge <name>" button (opens `ChallengeSheet`) and their live challenges with you as `ChallengeCard`s. "Friend" is inferred from `friend_record` returning a row for someone else (its contract). "← Records" became "← Back" (`history.back()`, Records when there is no history), since profiles now open from Friends and the Match screen too.
- **Friends** (`FriendsScreen`): names open the profile (`View <name>'s profile`). A **Challenges** panel at the top lists every live challenge both ways (`myChallenges` + `isLiveChallenge`), "From/To <name>" over the existing `ChallengeCard` (accept, counter, decline, confirm, withdraw, auto-open the match). New challenges are found by a 15s poll; each card follows its own row by realtime. A failing challenges read no longer blanks the screen. The bell's challenge and confirm notices now go to Friends instead of the DM.
- **Match screen, first pass** (superseded by the layout below): both trainers' Showdown sprites (initial as fallback) with names that open the profile; both names are buttons on purpose, so the two captions share one box model and stay level.
- **Measured in the browser** (local stack, showcase-a signed in, seeded friendship/match/challenge, all deleted afterwards): versus sides 553px each and VS centred at 1440, sprites level (delta 0 after the box-model fix; it was 9px), no page overflow at 1440 or 375 on Match, profile and Friends; Decline from the panel showed "Declined", then the poll removed it.
- **Production:** migration `20261013010000` applied (remote column in `migration list --linked`) and the deployed Friends chunk contains the new panel, both confirmed 16:24 local.
- **End to end, in the browser, two accounts (showcase-b sends, showcase-a accepts):** send from Friends with a saved team -> "To tommydubya · Waiting for them"; the target's panel shows Accept/Counter/Decline; Accept with a saved team converts the offer (DB: offer `converted`, match `paired`, bo3, both rosters) and lands the accepter on the Match screen; each side sees itself left, its own team first, its own round buttons; reports W-L-W and L-W-L confirm, and each side reads the mirrored adjudicated result. All rows deleted afterwards.
- **Bug found and fixed in that run:** in a `reported` match the player who had NOT reported was told "Reported. Waiting for your opponent." The headline now checks `myReport`: "Your opponent has reported. Report your result." Two tests in `match-screen.test.tsx`; verified in the browser from both sides.
- **IVs never leave the server** (`20261013020000_rosters_without_ivs.sql`, DB test `supabase/tests/rosters-without-ivs.test.ts` 3/3), at the user's request ("an unfair advantage"). Every roster column gets a generated twin through `_team_public` (drops `iv_*`, `level`, `best_buddy`; non-object members pass through): `matches.team_a_public/team_b_public`, `match_offers.team_public/accepted_team_public`. `authenticated` lost SELECT on `team_a`, `team_b`, `team`, `accepted_team` (column grants; anon untouched, since RLS already gives it no rows and a revoke would turn empty reads into errors). `my_match_records` reads the twins. SECURITY DEFINER functions and the service-role coordinator/tools still see full spreads. **Any new column on `matches` or `match_offers` must be added to the column grant or signed-in clients cannot read it.** Client type: `PublicMember` in `lib/teamCodec.ts`; `lib/matches.ts`, `lib/challenges.ts`, `lib/matchmaking.ts` read the twins; the offer board's `readMember` no longer goes through `decodeMember`.
- **Match screen layout** (`components/MatchTeams.tsx`, styled after a broadcast roster the user sent): one "Versus" panel, each side a banner (avatar, YOU/OPPONENT tag, name, friend code) over its cards; a card is a name bar with type icons, three move rows tinted by move type with type icons, and a framed sprite box; the opponent's cards are mirrored (sprite on the outside edge). Sides sit side by side from `lg` (1024px; at 768 they were 208px and every move wrapped), sharing two rows through `grid-rows-subgrid` so banners and VS share one centre line. The card grid's container query lives on a wrapper div: `@container` implies layout containment, which silently disables subgrid on the same element. Names use Archivo Narrow 700 (added to the Google Fonts import).
- **Measured, 6 v 6 end to end (Show 6 challenge sent and accepted through the UI):** a signed-in player reading `team`/`team_a` gets `permission denied`; the public twins carry no `iv_`/`level`/`best_buddy`; no spread on screen; 1440: sides 544px mirrored about the centre, card rows level across sides, VS/banner centres equal; 1024: sides 336px, nothing wraps; 768 and 375: stacked, no overflow, no wrapped moves. Reports confirmed and mirrored; Records still lists the match with both teams.
- **League shown once:** `challengeFormatLabel` (`lib/challenges.ts`) is the one place a challenge's format and league become a label (ChallengeCard, OpponentPanel, Match screen): a format named after its league keeps its name plus the cap ("Ultra League · 2500", "Master League · Show 6 · no cap"); a cup keeps the full league ("Retro Cup · Great League · 1500").
- **Bug fixed: offer/challenge matches had no league.** Only `pair_queue_entries` wrote `matches.league`; `accept_offer`/`confirm_offer` never did, so every challenge match had `league = null` (Records too). `20261013030000_offer_matches_carry_their_league.sql`: an AFTER INSERT/UPDATE OF match_id trigger on `match_offers` copies the offer's league onto its match when the match has none, plus a backfill. DB test `offer-match-league.test.ts` 2/2. Applied locally by psql (the CLI's `migration up` hung after applying the previous one) and recorded in `schema_migrations`.
- **Match screen shows the league:** `Match` gained `league` and `formatName` (embedded `format_versions(formats(name))`); the middle column shows the league emblem, VS and the label.
- **Local end to end across leagues (UI-driven, two accounts):** Ultra 3v3, Master Show 6 6v6, Retro Cup 3v3 sent, accepted, reported from both sides and confirmed; each Match screen showed the right sizes, emblem and label, middle column centred on the banners; Records listed ultra/master/great.
- **Production:** `20261013020000` confirmed applied and live 16:50; `20261013030000` (with its backfill) and the league label 17:08.
- **Not verified:** anything on paragon2 signed in (item 5 above). The roundtrip tools in `app/tools/` read rosters only through the service-role client, so the column revoke does not touch them, but none was re-run.

### Previous session (sixth)

**Sixth session, 2026-10-13 (all pushed; `main` == `origin/main`, last commit `fc62461`; `npm run check` 1915/1915; ONE new migration, applied in production).** Nine commits, `72edcfa..fc62461`. Plan: `plans/2026-10-13-profile-showcase.md` (the original brief; the layout moved on from it, as below).

**Deploys:** every commit through `fc62461` was confirmed live on paragon2 by fetching the deployed bundle. Most appeared within a few minutes; `fc62461` took noticeably longer, so poll before concluding a deploy failed (`gh` is not installed on this machine).

**Data** (`20261013000000_profile_showcase.sql`, DB test `supabase/tests/profile-showcase.test.ts` 8/8)
- `profiles` gains `avatar` (a Showdown trainer slug; the URL is built client-side by `trainerUrl`, CHECK `^[a-z0-9-]{1,40}$`), `region`, `trainer_level` (1-80), `xp`, `favorite_pokemon text[]` (<=6), `favorite_league`, `faction`, `specialty`. All optional, all self-declared, written through the existing owner-only UPDATE policy, readable by any signed-in user.
- `app/src/data/trainers.json`: the 1,500 slugs at play.pokemonshowdown.com/sprites/trainers/, lazy-loaded by the editor (`loadTrainers`).
- Arena numbers are **not stored**. `lib/profile.ts` `showcase()` computes them client-side from public pairings.

**Profile** (`screens/PlayerScreen.tsx`, `lib/profile.ts`, `components/ProfileEditor.tsx`)
- Trainer card: the favourite six as a 3x2 grid on the **left** (CSS `order: -1`; the DOM keeps identity first, so phones and screen readers get the trainer first), the trainer on the right. The trainer sprite is frameless at 140px (96px on phones), centred in the space above the identity. Its contact shadow is the img's own background, so it follows the sprite. Below the sprite, bottom-left: tier · role, name (h3 size; ~14 chars fit on one line), region, level/XP, "Trainer since". The username tag under the sprite was removed at the user's request.
- Favourite tiles are lit by the species' types (`--t1`/`--t2`, the MonTile/PokemonCard pair) and fall back to the favourite-league tint. The sprite is 70% of the tile; the name is Archivo 800 at 14px (12px on phones) on a solid band, wrapping to two lines rather than truncating. Phones use 2 columns.
- **Favourites are species only** (user's rule): the owner's "+" tile opens `FavoritePicker` (a SpeciesSearch with no Shadow rows, no moves) and x removes; both save at once and show an alert on failure. `speciesOnly` reads any stored `_shadow` favourite as its species and rewrites it on the next save. The editor overlay has the same species-only search plus avatar, area, level, XP, faction, role (datalist of `SPECIALTIES`) and favourite league.
- Show 6 arena, **Show 6 only** (games whose format's `composition.size === 6`): unique opponents, ranked tournaments, record, trophies, tier meter, faction/role/favourite-league record, trophy case (1st-3rd in completed tournaments, via `listPlacements`/`placeIn` over Swiss standings), per-tournament bouts with the six used and the games folded. Tier = Wilson lower bound of your own Show 6 games (`tierFor`, 5-game floor, Initiate -> Legend), never persisted, since ratings stay removed.
- **Skipped on purpose:** global/national rank (needs ratings), grit (deferred), spice index, season-ending tier, pinning favourite trophies.

**Records** (`screens/RecordsScreen.tsx`, `lib/records.ts`)
- **Records opens on your profile** (user's request): a Profile | Match history switch, Profile by default and not remembered, rendering `<PlayerScreen playerId={me} embedded />` (embedded drops "← Records").
- **Bug fixed:** Records read only `my_match_records` (the `matches` table), so a tournament-only player saw "No confirmed matches here yet". It now merges `listPlayerGames(me)` via `tournamentRows`/`mergeRecords` (source `tournament`, counted as ranked). `PlayerGame` gained `playedAt`. An empty Records on paragon2 means the account has no finished games; the user's own account was in that state.

**Team-removal safeguards** (`components/ConfirmDialog.tsx`)
- `confirmDialog({ title, body, confirmLabel })` is an in-app alertdialog in its own React root on `<body>`. Focus starts on Cancel. Escape, Cancel and a click outside resolve false; it answers only once.
- It guards: deleting a saved team and replacing one on save (TeamBuilder), Clear all (ChallengeTeam, previously unguarded), Withdraw (TournamentScreen), and a host's Remove player (PlayersTab, which holds its ref across the question so a double click cannot stack two dialogs).
- The other `window.confirm`s (formats, leave queue, block, disputes, cancel tournament, drop out, start a round early, double loss) are unchanged; the user was offered the switch. There is no focus trap: Tab can leave the dialog.
- The project has no danger colour token, so the destructive button is `btn-primary` with the action as its label.

**Test seams added:** `player-screen.test.tsx` mocks `SpeciesSearch` (it records props, to assert no `includeShadow`). `records-screen.test.tsx` mocks `PlayerScreen`. The team-saves, tournament-screen and players-tab tests mock `ConfirmDialog` (`confirmDialog.mockResolvedValue(...)`; the question is `calls[0][0].body`). `confirm-dialog.test.tsx` covers the real dialog.

**Flakes seen under full-suite load:** `combo-stress.test.tsx` ("save a team, chat, go to rankings…") and once `team-builder.test.tsx` ("takes a suggested completion"). Both pass alone and on a re-run. These are timing problems, not regressions.

**Local stack state:** three seeded users, `showcase-a/b/c@example.test` (a = "tommydubya", the profile used throughout), with two completed Show 6 "Bout" tournaments and the profile filled in. The seed's password was generated into a session scratchpad and is gone; to sign in, set a new one: `update auth.users set encrypted_password = crypt('<pw>', gen_salt('bf')) where email = 'showcase-a@example.test'` via `docker exec -i supabase_db_paragon-iv psql -U postgres`. Sign in from the pane with `(await import('/src/lib/supabase.ts')).supabase.auth.signInWithPassword(...)`. Team slots in `team_members` are 1-based.

**Not verified:** the profile and the modal on paragon2 while signed in (no account there); trophies and arena numbers against real production data (only the seed); the editor overlay and the confirm modal at phone width; the profile at tablet widths between 640 and 760px.

**Open candidates, none started:** move the remaining `window.confirm`s to `confirmDialog`; a focus trap for the dialogs; a danger token if destructive buttons should look different; batch `listPlacements` (one pairings read per finished tournament, marked `ponytail:`); Records' Profile view also loads the match history it is not showing (a double `listPlayerGames`); pinning favourite trophies.

### Previous session (fifth)

**Fifth session, 2026-10-02 (all pushed; `main` == `origin/main`, last commit `382e290`; `npm run check` 1889/1889; ONE new migration).**

- **Zacian / Zamazenta sprites** (`lib/data.ts` `GO_ONLY_SPRITES`): Hero and Crowned forms of both use the Pokémon GO renders from PokeMiners `pogo_assets` (`pm888.fHERO`, `pm888.fCROWNED_SWORD`, `pm889.fHERO`, `pm889.fCROWNED_SHIELD`), with shiny `.s` variants stored under the key `<slug>:shiny`. `spriteUrl` picks the shiny key only when one exists (Armored Mewtwo still has none). Seen in the sprite audit (`/?audit=sprites`) locally and in production. The pane's lazy loader did not fire for Zamazenta until `loading='eager'` was forced; Zacian loaded unaided; a pane quirk, unconfirmed in a normal browser. Changing `lib/data.ts` changes `supabase/functions/coordinator/rules.bundle.js` (the rules bundle imports it): re-run `npm run build:coordinator` or `verify:coordinator-bundle` fails. The rules hash itself does not depend on sprites.
- **Challenges need no verification** (migration `20261002000000_challenges_need_no_verification.sql`, **applies to production on push; confirm it did**: `npx supabase migration list --linked`). `accept_offer` skips the `verified_hash` check when `target_id is not null` (public-board offers are still verified) and `accept_offer`/`confirm_offer` write `coalesce(verified_hash, claimed_hash)` as the match's `rules_hash`. `challengeView` (`lib/challenges.ts`) now gives the target Accept/Counter/Decline immediately and the proposer "Waiting for them"; the "Verifying the format…" state is gone. A live challenge becomes a match on accept; **scheduled challenges still need the proposer's confirm** (user was asked whether to drop that; no answer yet).
- **Auto-open the match** (`components/ChallengeCard.tsx`): when a card it is watching goes from a non-converted state to `converted` it calls `openMatch()`, so both players land on the Match screen (the accepter after the accept, the proposer via realtime/poll).
- **Match screen shows both teams and friend codes** (`components/MatchTeams.tsx`, `screens/MatchScreen.tsx`, `lib/matches.ts`): `Match` gained optional `myTeam`/`oppTeam` (from `team_a`/`team_b` in `COLUMNS`, flipped by `mySide`); codes from `myFriendCode()` and `opponentFriendCode()`; opponent name from `resolveDisplayNames`. `.match-teams` grid in `components.css` (uses `min(260px,100%)` because `responsive.test.tsx` demands it). League is passed as `'great'` to `movesForChoice` since `Match` carries none; harmless because stored rosters always carry moves.
- **Not verified:** the Match screen with real data (only the unit test); the migration against a real database; `tools/m4-challenges-roundtrip.ts` check 3 was rewritten to assert accept-converts-immediately but not run (needs the live stack); `supabase/tests/challenges.test.ts` was not re-run and may still assume the old unverified-refusal, so check it with `npm run check:db`. The earlier "challenge shows only Decline" report was most likely the unverified state; with verification removed it should be gone, but the user has not re-tested on a phone.
- **Reported but not reproduced:** "Rankings crashes when selecting between pages after toggling shiny". Tried paging, page size, categories, leagues, Individual/Teams views, shiny toggles and screen changes on dev and production: no error. Ask for the exact steps or the error text.

### Previous session (fourth)

**Fourth session, 2026-10-01 (all pushed; `main` == `origin/main`; `npm run check` 1886/1886; no migrations).** Cosmetic and UX work, in the order the user asked for it. By area:

**Shiny sprites** (`state/ThemeContext.tsx`, `components/Sprite.tsx`, `ShinyStar.tsx`, `ShinyBurst.tsx`, `lib/data.ts`)
- One app-wide preference, stored like theme/motion: `localStorage['paragon.shiny']` ('1'/'0'), mirrored to `data-sprites="shiny|normal"` on `<html>`; `useTheme().shiny/toggleShiny`, and `useShiny()` (false outside a provider, so a bare `Sprite` still renders). `spriteUrl(sprite, shiny)` -> pokemondb `home/shiny/<slug>.png` (same slugs as normal); `spriteFallbackUrl(dex, shiny)` -> PokeAPI `pokemon/shiny/<dex>.png`. GO-only art (Armored Mewtwo) has no shiny and stays as is. `Sprite` takes `shiny` (forces it; the mascots) and `sparkle`.
- **The only control is the star** in the header, left of "Analyze" (`ShinyStar`, between the brand and the section nav): five-point clip-path star, no visible label, no tooltip, `aria-label="Shiny sprites"`. The user removed every other toggle (theme menu, Analyze switch, landing switch); do not re-add them.
- **Sparkle** (`ShinyBurst`: 8 four-point sparks, plays once each time shiny turns ON while mounted, never on off, never for a sprite that is `shiny`-forced, dropped under `data-motion='off'` / reduced motion). Opt-in per big single sprite via `<Sprite sparkle>` / `<PokemonCard sparkle>`: header star, Analyze hero (`SpeciesHero`), Battle sprites, Team slots and **Suggest-next-pick cards**, the Cores "Score pair" result, the build-picker preview. **Deliberately not** on lists of small sprites (Rankings rows, search rows, opponent grids, matrix, Cores pairs list). Sparks scale with `size` (spark 0.2x, reach 0.65x). `sparkleKey` replays it while shiny is on when the value changes: Battle passes its league, so switching leagues (which deals a new pair) re-triggers both sprites.

**Porygon2 mascots** (`screens/LandingScreen.tsx`, CSS under "Six Porygon2…" in `components.css`)
- 22 shiny Shadow Porygon2 flank the landing title, 11 a side as columns of 3,3,3,2 (left group is `row-reverse` so column 0 is nearest the title). Each has its own tone (`hue-rotate` + `saturate` + `brightness`, so whites/blacks/browns exist too; shiny Porygon2 is hue ~215, `tone(hue, sat, bright)` does the offset); the Shadow aura is drawn after the filter so it stays violet. Alternate ones are mirrored (`--mascot-flip`). Size follows the viewport (`--m: clamp(56px, (100vw-760px)/8-14px, 116px)`, `!important` beats the inline sprite size); columns show at >=1000px (12) and >=1280px (22), a phone shows 6 as rows above and below the title. Each opens Porygon2's report.

**Limited cups** (`components/CupSelect.tsx`, `lib/presetFormats.ts`: `LIMITED_CUPS`, `cupLegal(key)`; `state.cup` + `leaguePatch(id, cup)` in `AppState.tsx`)
- A cup is a preset other than the three plain leagues. **It is selectable only in Rankings** (a "Limited cup" dropdown on the Pokémon view; Rankings rows are filtered by `cupLegal`), **challenges** (already in the format dropdown) and the **tournament host sheet** (new: the format field is a `LeagueSelect`, cups as Show 6 formats above your saved six-formats, saved on first use through `versionFor`). The league tabs clear it. The user explicitly removed the header dropdown; do not put it back.
- The cup-aware `allow` option still exists in `lib/matchupMatrix.ts` (`topThreats`, `alternativesFor`, `completionsFor`) and `lib/teambuild.ts` (`analyseTeam`, `analyseShow6`, `weaknessesAgainst`, `suggestSwaps`, `suggestCompletions`, `completionPool`, `sampleFieldTeams`), and `MatchupMatrix` has an `allow` prop, but **no screen passes it now** (Report, Team Builder and the matrix were unfiltered again once the header control went). Tested in `matchup-matrix.test.ts`. Delete it or wire it to a control, whichever the user prefers.
- `leaguePatch` is the one place a league switch re-rolls the battle pair and spreads (it used to be inline in `App.tsx`).

**Chat, header and search** (`ChatPane.tsx`, `App.tsx`, `components.css`)
- Chat: Enter sends (Shift+Enter newline), transcript scrolls to the newest, time on each message, **own messages right-aligned in the accent, others left in neutral slate** (`.chat-transcript .chat-message(.is-own)`, announcements keep the accent rail). Checked by a probe element only; signed out there is no chat to look at.
- **Bug fixed:** the theme panel's lower swatches were unclickable under an open chat dock (nav `z-20` under the dock's `z-40`); nav is now `z-50`. Measured: all 12 swatches blocked before, none after.
- Analyze/landing search bars (`.report-search`, `.landing-search-input`) are drawn in the complement of the theme accent (`oklch(from var(--color-accent) .84 .16 calc(h + 180))`, amber fallback).
- Matches (Play) roster: empty slots are the same "+" button and build modal as the team builder; a Pokémon added through it carries its moves/IVs into the posted offer (search-added ones still use the default build).

**Gate notes added this session**
- `utility-extraction.test.ts` forbids a Tailwind utility glued to a `${…}` in a template literal (`mb-10${x}`): put a space or move the margin to CSS.
- `responsive.test.tsx` forbids a bare `min-width: >=200px`; use `min()`/`clamp()`.
- One full-suite run failed once with no failure text and never reproduced (two clean full runs after). If it recurs, run `npx vitest run` and look for the failing file; I suspect a timing test under CPU load.
- `sed -i` on macOS needs `-i ''`.

**Not verified:** none of the CSS motion (the browser pane runs no transitions: sparkle, mascot hover); only that the elements mount, carry the animation name and end at opacity 0. Whether a Team card's chamfer or the build-picker's overflow clips the outer sparks. The tournament host sheet creating a tournament from a cup end to end (typed and covered by the existing tests, not run against a real server). The Matches "+" slot flow signed in.

**Open candidates, none started:** the cup in the Matchmaking queue format picker; deleting or wiring the unused `allow` plumbing; a Team builder cup control if the user wants cup-aware suggestions after all; a shiny preference per species rather than global (currently global by the user's choice).


(The third session's account follows and is still accurate for what it covers.)

**Third session, 2026-10-01 (all pushed; `main` == `origin/main`, last commit `2ab1302`; `npm run check` 1881/1881; one migration, applied locally and in production).** Nine commits since `1ba0f88`. What exists now, by area:

**Challenge sheet and accept flow** (`components/ChallengeSheet.tsx`, `ChallengeTeam.tsx`, `ChallengeAcceptSheet.tsx`, `AddPokemonModal.tsx`)
- One ~1040px two-column sheet. Left: Format (`LeagueSelect`), Team size toggle (GBL · 3 / Show 6 · 6), Start. Right: the team builder (N slots, Edit/Remove, a "Saved team" dropdown that loads into the slots, "Save team" under a name; saving under the loaded team's name updates it). The format starts on the plain league, so a team can be built with no format chosen.
- Accept opens the same builder in `ChallengeAcceptSheet`; **Accept stays disabled until every slot is filled** (nothing auto-selected). The accept builder is not restricted to the format pool (the challenge row has no format).
- Team size changes the rules, so a resized format is a different format: `withTeamSize` (Show 6 = size 6, bring 3) and saved on send under "<name> · Show 6" / "· GBL" (`versionFor` in `lib/presetFormats.ts`, matched by rules hash, so it is saved once).
- `AddPokemonModal` gained: `initial` (edit in place), Normal/Shadow switch, Best Buddy (`buddy` prop, challenge teams only), Return only on a shadow-eligible non-Shadow. **Focus bug fixed:** its focus effect re-ran on every parent render (callers pass `onClose` inline), pulling focus out of the search box and collapsing the list; it now runs once. Escape in an open `SpeciesSearch` list closes only the list (`stopPropagation`); a press on the dropdown panel no longer blurs the input. Three tests in `search-focus.test.tsx` fail on the old code.
- **Best Buddy persists:** migration `20261001000000_team_members_best_buddy.sql` (column default false), `StoredMember.best_buddy?`, `saveTeam` writes exactly the table's columns (`column()` in `lib/saves.ts`). Applied to production (confirmed in `migration list --linked` and by querying `information_schema`) **and to the local stack with `supabase migration up --local --workdir ..`** (the dev app talks to `127.0.0.1:54321`; production having it does not give you the column locally).

**Standard formats** (`lib/presetFormats.ts`, PvPoke's dropdown order, written the way PvPoke writes cups: include/exclude of types, tags, ids; `toFormat` turns one into rules)
- Great/Ultra/Master, Mega Great/Ultra/Master, Mega Color, Retro, LAIC 2027, Battle Frontier Spectral/Cauldron/Master. Nobody seeds them: choosing one saves it to the user's own formats on first send (`versionFor`). Each cup's legal pool is tested against an independent statement of PvPoke's rule (`preset-formats.test.ts`).
- New rules pieces: `=ref` selector (exactly one ref; `=forretress` is the base, `=forretress_shadow` its Shadow; bare words name the species and so reach both); `PoolStart` `'every'` (every species buildable under the base's cap: level-1 CP within it, ranked or not, Megas included; `everyRefFor` in `lib/data.ts`, `baseRefs` in `rules/pool.ts`). Existing formats' meaning is unchanged. **A bare `mega` selector also matches Meganium; do not use it.** Plain leagues enforce no pool (anything from `pickableFor`, no Megas); a cup (`pool.length>0` or `start !== 'league'`) binds the team and blocks Send with the reason.
- **Data fix:** PvPoke tags Megas `shadoweligible`; `scripts/build-data.mjs` now sets Mega/Primal `shadowEligible=false` and gives them no Return (`species.json` changed only those 43 flags). A full `npm run data` was run to completion afterwards: matrix, teams and summary came out byte-identical.
- Formats screen: "Standard formats" list (loads a cup into the builder, to read or fork) and its League select is a `LeagueSelect`. **Not added:** the cups are not options in the Matchmaking queue or Tournament format pickers (they need a saved `format_versions.id`); the user may want that.
- `components/LeagueSelect.tsx`: a custom listbox (emblem + per-option colour; a native `<select>` cannot draw either). Cups of types wear a gradient of those types' colours, plain leagues their ball colours, Mega/Retro/LAIC explicit palettes; a cup wears the emblem of the league whose cap it plays under.

**Team builders** (`screens/TeamBuilderScreen.tsx`, `components/MatchupMatrix.tsx`, `lib/matchupMatrix.ts`, `lib/monFor.ts`)
- **Why "Analyse"/"Suggest" looked dead:** results rendered ~15,000px below the button, under the Best teams list. Results now sit under the buttons and are scrolled into view after a run.
- **Best teams moved to Rankings:** a "Ranking of" dropdown (Individual / Teams of 3 / Teams of 6); `BestTeams` unchanged; its Load hands the team to the builder through `lib/teamHandoff.ts` (module-level, read once by the builder that mounts next, same size only).
- **Matchup matrix** under each roster, live (debounced 250ms): the 20 opponents pressing the roster hardest x each member, every cell three bars for **0-0, 1-1, 2-2 shields only** (uneven shields were excluded by the user); rating 0-1000 = 500 + 500 x (HP fraction left, mine less theirs); orange-to-blue scale (colour-blind safe), numbers in tooltip/aria-label; "overall" column, threat score, "no answer" tag; "Who would answer them" = candidates ranked by weighted rating against those threats, `+` adds, a search adds any Pokémon as a "compared" row. No PvPoke icons or logos (user instruction).
- **One scoring everywhere** (`2ab1302`): `pressure` = (half the roster's mean rating, half its best answer) x likelihood (top of the pool counts more). `weaknessesAgainst`, the swaps' "answers" test, the chain report's Greatest threats and **Suggest next pick** (`completionsFor`: roster threat score with the candidate in the line, lowest first, gain = points removed; metric `'threat'`) all read it. Empty roster => no suggestions. Caveat: candidates are scored against the threats of the *current* roster, not re-chosen per candidate.
- 3D heatmap: `TerrainBoundary` makes a failing terrain fall back to the flat grid with the reason instead of unmounting the screen. **The original crash was not reproduced** (the terrain drew fine in the pane); if it recurs, the notice text names the cause.

**Gate notes learned the hard way**
- **`npx tsc --noEmit -p .` checks nothing here** (project references). Use `npx tsc -b` (what `npm run check` runs).
- `build:coordinator` must be re-run whenever `src/rules` or what it imports (e.g. `lib/data.ts`) changes, or `verify:coordinator-bundle` fails. The coordinator only uses `rulesHash`, so the selector/`every` changes needed no redeploy.
- A long `npm run data` (teams step ~3h) saturates the CPU and makes the suite time out. Pause it for the gate: `for p in $(pgrep -f "teams.mjs"); do kill -STOP $p; done` ... `kill -CONT`. Do not chain the pids into one quoted string (zsh).
- `team-saves.test.tsx` mocks `MatchupMatrix` out: it resets modules per test, so the matrix would pay a cold simulation each time. `team-builder.test.tsx`'s `pick` waits up to 10s for the same reason.
- Browser pane: `document.visibilityState` is `hidden`, so `requestAnimationFrame` may never fire (the 3D canvas, which mounts after a rAF, can stay absent); a throwaway harness (`app/__h.html` + `src/__h.tsx` mounting a component inside `ThemeProvider/AppStateProvider/ChatDockRequestProvider`) worked for viewing the sheet without signing in. Delete it before committing.

**Not verified:** a real challenge send/accept end to end in the browser (the harness stubs the session; saved-team load and "Save team" were exercised only by tests); the Mega cups' recommended movesets in leagues that do not rank the Mega (PvPoke's own hand-kept Great League ineligible list is not reproduced; "eligible" is the level-1 CP floor); the matrix at Ultra/Master and with a full six in the browser (6-member compute measured 100-200ms warm in the browser pane, not looked at rendered); Show 6 suggestions after the scoring change beyond the unit/screen tests.

**Open candidates, none started:** cups as options in the queue/tournament format pickers; re-choosing the threat set per candidate in `completionsFor`; an explanatory hint (or swap suggestions) when "Suggest next pick" is disabled on a full roster; whether `SpeciesSearch` elsewhere should hide Mega Shadow rows (now gone, since the data no longer marks Megas shadow-eligible).


(Everything below this line in "Start here" is the second session's account and still accurate for what it covers.)


**State (2026-10-01, end of second session; superseded by the third-session block above):** `main` is pushed and equals `origin/main`; `npm run check` 1806/1806; `check:db` 291 tests with the 5 known reds (the environmental `social.test.ts` ones — the user's one real friendship row is bot1↔bot2, never delete it). Every migration through `20260930001200` is applied to production (verify with `cd app && npx supabase migration list --linked --workdir ..`; hosted publication `supabase_realtime` lists `match_offers` and `messages`).

**This session (all pushed):** M4/M5 UI measured in the browser (see the block below); the Chat filter clip fixed; the user dropped Elo, so **M4a ratings were removed and M6 records and profiles replaced them** (`…1000`, `…1100`; spec `specs/2026-09-30-records-and-profiles-design.md`: records carry both teams with IVs stripped, tournament rosters public to signed-in users once closed, `PlayerScreen` at `#/play/players/<id>`); Midnight bracket-mark contrast and the CoresScreen test timeout fixed; **realtime offer state** (`…1200`, `subscribeToOffer`), the **Counter** action on challenge cards and **open challenges in the opponent panel** shipped (no migration for the last two). A signed-in stranger reading a closed tournament's rosters (and none before close) was verified in the browser. The "Ranked" screen mentioned in the verification block below no longer exists.

**M7 (UI pass, no migration) shipped and verified 2026-10-01; last commit `38ab2db`, all pushed.** What exists now:
- `components/MonTile.tsx` (Tailwind utilities, no CSS): a sprite on a plate lit by its own typing (`--t1/--t2`). Draws every roster: offer board tiles 22px -> ~62px (`MatchmakingScreen` `OfferRoster`, keeps the `.offer-roster-name` class the tests read), tournament/record roster cards 48px -> 76px (`tournament/RosterCard.tsx`).
- `styles/futuristic.css`, imported last in `index.css`: glass panels with a corner tick, button sheen, focus glow, list rows as lit-rail cells, queue status readout, section-rail lit bar, tournament cards/chips, records plates, chat cells, meters with glow, table header micro-labels, battle verdict readout, report frame tick, one-shot `tile-in` arrival. Tokens only, reduced-motion respected. It stays CSS because it restyles existing classes and uses pseudo-elements/keyframes; **the user asked for Tailwind over CSS wherever possible**, so new per-element styling goes in utilities on the markup (the guard `src/styles/__tests__/utility-extraction.test.ts` fails a utility glued to a `${...}` interpolation: put a space before it).
- Audit log (`tournament/AuditLog.tsx`): `max-h-80 overflow-y-auto`, keyboard-focusable, "Showing the newest 50 entries." when full; `AUDIT_LIMIT` exported from `lib/tournaments.ts`. The notice is true at exactly 50 whether or not older rows exist (the reader does not fetch 51).
- Overflow fixes found by measuring: Report header row wraps and `Pager` group scrolls at 1024; offer roster top-aligned; host-panel `.field`s capped at their row (`JudgePanel`, `NeedsAttention`); chat rail titles wrap (`ChatScreen`, `ChatDock`); Friends rows and the Standings player cell use `[overflow-wrap:anywhere]`. **Root cause for the last four: display names are unbounded** (no constraint in `profiles` or the signup form), and a name with no spaces cannot break. Any new place that prints a name should wrap it. Bounding names at signup would be the structural fix (a DB and signup change, not done).

**Verified (measured in the browser, never by screenshot: the Browser pane is permanently "hidden" and `screenshot` times out):** zero page-level horizontal overflow on all 14 screens at 375, 1024 and 1440; tournament roster cards and the matchup panel at 375/1024/1440 with seeded data; the full score flow through the real UI with two accounts (report, correct, cancel, confirm, dispute) and the organiser flow (Award either player, Double loss with the confirm, exact result + note, audit row with the prior state, "you cannot settle your own game" in UI and server); the audit log at every row count around the 320px cap (0, 1..16, 49, 50, 60) at 375/1024/1440, with long wrapping entries; long display names (68, 120 and 63 characters) at 768/1024/1440/1920 for both the organiser and a player across tournament, host panel, audit, Bracket, Standings, Players, matchup, Chat, Friends, Records, Matchmaking.
**Not verified:** nothing has been looked at rendered; Friends at 375 with long names (same rule, not re-measured); Records history rows with long opponent names (no match records seeded); the card/tile look itself. A human glance at the Matchmaking offer board, a tournament roster and the Report screen is worth a minute.

**Seeding method that worked (reuse it):** local DB is the docker container `supabase_db_paragon-iv` (`docker exec -i supabase_db_paragon-iv psql -U postgres -d postgres -At`; there is no host `psql`). A running tournament needs `tournaments` (format version `82220cff-b2d1-428c-a973-b721c3ec80bb`, size 6), `tournament_entrants`, `tournament_rosters` (members are `{ref, fast, charges, cp, bestBuddy}` with real move ids from `species.json`'s `moves` table), `tournament_pairings`, and optionally `tournament_audit`. Tag the title `ui-seed-…` and `delete from tournaments where title like 'ui-seed-%'` afterwards (rows cascade). The organiser cannot be a player in the game they settle, so use a third profile as the second player. To rename fixtures for a name test, restore `TEST OPPONENT 1` / `TEST OPPONENT 2` / `CA_b84f8aa4` after. In the pane, lazy images do not load: set `loading='eager'` before measuring sprites; `window.confirm` blocks, so override it; after `resize_window` always reload; if `innerWidth` reads wider than the emulated width the page itself overflowed (the layout viewport grows to fit it), which is a bug, not a pane glitch.

**No plan leftover beyond M7.** Open candidates, none started (plus the Not-verified list above): persistent communities (the "Slack-shaped" layer, deferred by the user), grit (deferred to the end of major development, recoverable from `f96d750`), a visible link between a counter and the challenge it answers, and non-poll realtime for the bell, badges and chat list (15–30s polls today). Ask the user which is next; do not assume.

**Working-style notes from this session:** the second signed-in account runs in the same `localhost` tab by swapping sessions (`signOut` then `signInWithPassword` for `test-opponent-1/2@example.test`, passwords `Test-Opponent-N-fixture`), because navigating to `127.0.0.1` was refused once mid-session; a tournament needs a format whose `rules.composition.size` is 6 (insert one directly); seeded rows are tagged and deleted afterwards (`seed like 'ui-seed-%'`, titles `ui-…`); when a card or panel appears twice (Chat screen and the Friends dock both render "Open chat with …"), scope the selector to `.chat-inbox` or `.chat-screen`; `check` can show one unrelated timeout under load (Report screen, Cores) that passes alone and on a clean rerun.

**Browser verification of M4/M5 (2026-09-30, local stack, bots `test-opponent-1/2`).** Measured, not eyeballed:
- No horizontal overflow at 1440 or 375 (`scrollWidth == clientWidth`) on Records, Ranked, Chat, Tournaments, a tournament page and an open tournament chat.
- **Fixed:** the Chat filter strip (`.seg-group`, 260px column, 365px of content) hid "Tournaments" past its scroll edge. `.chat-inbox > .seg-group` now wraps (two rows; all five buttons inside the column). Pushed.
- **Records**, with 40 seeded confirmed matches: win rate, games, rounds and opponents matched a direct SQL query (24–16, 48–32, 10; Ranked 16–16); calendar totals matched once matches outside the shown month were accounted for; CSV carries the UTF-8 BOM and one row per shown match; 375 clean. With 20 matches the Wilson interval showed `60% (39%–78%)` (hand-computed the same); at 60 the interval is gone and "Show more" appears at 50 rows and reveals the rest.
- **Tournament chat:** the announcement panel, Open chat button, Pinned strip, tagged announcement and the Pin/Unpin and Announce-only controls render for the organiser.
- **Announce-only, second account:** a non-host entrant sees a textarea before the toggle; with it on, no textarea, no host controls, "Only the hosts can post here.", and both a plain post and an announcement are refused by RLS; with it turned off the textarea returns (after a reload — there is no realtime flag update) and a post is accepted.
- Not checked: Chat/Tournaments views with real-time updates, a populated Ranked screen, light theme.
- **Method notes:** the second account ran in the same `localhost` tab by swapping sessions (`signOut` then `signInWithPassword`), because navigating to `127.0.0.1` was refused mid-session; a `tournament` needs a format whose `rules.composition.size` is 6 (insert one directly under the bot's account); seed rows were tagged `seed like 'ui-seed-%'` and every fixture was deleted afterwards.

**Working style that held this session:** brainstorm briefly, present the design in chat, get a "yes", then spec + plan + build inline in one commit, run `npm run check`, push `main`, verify the migration in production. The user has authorised shipping finished, gate-green work without asking again.

**Known flake (fixed 2026-09-30):** the CoresScreen "switches between a varied list…" test in `screen-leaves.test.tsx` took ~5s against the 5s default; it now has a 20s timeout.

**Done this session (all pushed):** tournaments deploy verified in production (all five migrations applied, RLS on for the six tables, `anon`/`authenticated` privilege checks correct, friend-code policy present, deployed site serves Play → Tournaments); forged-offer hole closed (`20260930000200`: the owner INSERT policy requires `offer_format_allowed(format_version_id)`, plus indexes on `match_offers(format_version_id)` / `(accepted_by)`); dropped entrants cannot report, confirm or dispute (`20260930000210`); light-theme bracket ✓/✗ darkened to ~5:1; `useTournament` re-renders at the next registration close / round end / report finality; the open audit log refetches when a pairing changes; judges can be appointed from any profile (`JudgePanel` "Find anyone by name", `searchProfilesByName` in `lib/channels.ts`). Skipped on purpose: Chat/Challenge buttons on the Players tab (DMs/challenges are server-refused unless friends or a live match, i.e. only your current opponent, already covered by the matchup panel) and manual pairing edits (override tick plus server validation covers the organiser; build only if an organiser asks).

**Open, in the order they bite:**
- **Two checks only the user can do.** (a) Dashboard → API settings → Max rows >= 512 (paged reads use 500-row pages; `listEntrants`/`listRosters` are unpaged and can reach 512; unmeasurable from here — the role config carries no `pgrst` setting, so it should be the default 1000). (b) Sign in on the deployed site and open Play → Tournaments: it must list (empty) without an error; only the signed-out view was seen.
- **Confirmation emails are not delivered on the hosted project** (reported 2026-09-29, unresolved). Local dev is fine (Mailpit at `http://localhost:54324`). The hosted project uses Supabase's built-in SMTP: it only delivers to organisation team addresses and is rate-limited to a couple per hour; `supabase config diff` showed no custom SMTP. Fix is the user's: Dashboard → Authentication → Emails → SMTP Settings (e.g. Resend with a verified domain), or confirm accounts by hand in Authentication → Users. Do **not** `supabase config push` (it would revert ~16 hosted settings; see item 2 of the 2026-09-25 section). Until fixed, outsiders cannot sign up, so tournaments and challenges cannot be exercised in production by anyone but the team.
- **M4a was shipped and later removed (see M6); the next lines are history.** Rulings: rating pass is SQL (`sweep_ratings()`, scheduled directly by `pg_cron` job `sweep-ratings` every minute — no Vault, no coordinator, so it is live in production the moment the migrations apply); one-game Glicko-2 updates in `settled_at` order; calendar-month UTC seasons with a hard reset; leaderboard gated at 5 games and RD <= 110 (`rating_constants()`); eligibility re-derived (`source='queue'`, confirmed, league in great/ultra/master), never read from `rating_counted`. `matches.league` is new and set only by `pair_queue_entries()`; earlier queue matches have `league null` and are never rated. `ratings` is readable by its owner always and by others only past the gate. Deferred: soft reset, leaderboard opt-out, rating history chart, a "counts toward rating" chip on the Match screen, a separate roundtrip tool (the DB suite drives the real `submit_report` path instead).
- **M4b shipped (records).** Rulings: own records only; confirmed `matches` only (tournament games excluded); Ranked/All switch where ranked = `source='queue'` and league great/ultra/master; `my_match_records` is a `security_invoker` view, aggregation is pure client code (`lib/records.ts`); win rate shows a Wilson interval under 30 games; **days use the browser's timezone** because nothing in the app sets `profiles.timezone` (a setting that writes it is deferred, as are public profiles, a collusion flag/admin view, tournament games and charts over time). Gotcha for seeding: the `matches_stamp_settled` trigger overwrites an explicit `settled_at` set in the same UPDATE that confirms the match; set it in a second statement.
- **M4c (grit) is deferred** — see the milestone table. Nothing in M4 depends on it. Its design (across-match post-loss win rate from `tournament_pairings`, gated on a median sample and two tournaments) is recoverable from `f96d750`.
- **Realtime offer state shipped 2026-09-30** (`20260930001200_offers_realtime.sql` adds `match_offers` to `supabase_realtime`; `subscribeToOffer` in `lib/challenges.ts`; `ChallengeCard` refetches when its row changes and polls only every 60s as a fallback for a dropped socket). Measured locally: a card went from "Verifying the format…" to "Waiting for them" 232ms after the database update (it was up to 10s). Realtime applies the subscriber's own RLS; the card ignores the payload and refetches. Not realtime: the notification bell, badges and the chat list (still 15–30s polls).
- **Counter shipped 2026-10-01** (no migration). The target of a verified, open challenge gets Accept / **Counter** / Decline. Counter opens `ChallengeSheet` aimed back at the proposer (`counterOf`, league prefilled) and sends a new challenge, then declines the original: create first, so a refused counter leaves theirs open; if the decline fails after the counter went out the sheet says so and cannot send twice. A counter is an ordinary challenge, so the same friend/live-match rule, one-hour expiry and format rules apply, and the original reads Declined. Verified locally with two accounts through the real UI (original `declined`, new open offer from the other side, both cards correct). Not built: a visible link between the counter and the original.
- **Open challenges in the opponent panel shipped 2026-10-01** (no migration). A DM's `OpponentPanel` lists the live challenges between you (open or accepted, not expired, either direction) as "You/They challenged · format · league · when — status for you", read-only (the cards carry the actions); `liveChallengesWith` / `isLiveChallenge` in `lib/challenges.ts`; reloads on mount and every 15s (not realtime; the card already is). Only challenges (offers with a `target_id`) count, not public-board offers. The panel is hidden on phones by the existing layout, so this is not visible at 375. Measured locally with two accounts: both directions listed with the right status, a lapsed one left the list within the poll.
- **Plan B leftovers: none.**
- **Remaining tournament nits** are in the "Known issues / deferred" list of the tournaments section below.
- **Housekeeping:** the git worktrees used for these builds were removed after merging; the `.superpowers/` scratch is git-ignored and was deleted with them. Everything that mattered is in this document and in `git log`.

**How these three plans were executed (so the next session can repeat it):** subagent-driven development — a fresh implementer per task on a model matched to the task, one senior (opus) reviewer per task, fix rounds resumed with the same implementer, a scoped re-review after every fix, then one whole-branch review on the most capable model and ONE final fix wave. Every SQL task was reviewed for RLS/lock-order/secrecy and applied to the *running local stack* non-destructively (`npx supabase migration up --local --workdir ..`), never `db:reset`, because the user's local database holds their own accounts (and one real friendship that makes 5 `social.test.ts` tests fail — environmental, never delete it).

## Where this session left off — 2026-09-29 (tournaments)

Plan C is built, reviewed, merged and pushed (2026-09-30).

- **Shipped:** Play → Tournaments (browse with All/Open/Live/Finished, Host a tournament) and one tournament page at `#/play/tournaments/<id>` (Share copies that link). Six-slot roster form (pick in `AddPokemonModal` or import a saved six, then CP + Best Buddy per slot; `checkRoster` gates Save), Register / Edit roster (per-slot Replace) / Withdraw. Bracket (one column per round, ✓/✗ as text, a sentence per table as its `aria-label`), Standings (match wins, OMW, GWP; pure `tournament/swiss.ts`), Players tab. Your matchup: both sixes, the opponent's friend code, Message (opens the DM), I won/lost buttons, Confirm/Dispute/Correct, final-at time. Host panel: open/close registration, Start round with a pairing preview (rematch/repeat-bye counts, override tick), forced progress, Needs attention after the round deadline (award a win, double loss, exact result, note), judges, remove player, audit log, finish, cancel. Notices: "Round N: you play <name>", "reported", "N pairings need attention" in the bell and toasts; a Tournaments rail badge.
- **Plan rulings (verbatim):**
  1. **Pairings are computed by the organiser's client and validated by `start_round`,** not by an Edge Function. The organiser is the root of trust (platform spec) and can override anything, audited; server validation guarantees structural soundness (every active entrant exactly once, no self-pair, no rematch, one bye), not Swiss optimality. Avoids a second bundled runtime and a manual function deploy.
  2. **Pairings do not create `matches` rows.** `matches` is coupled to score adjudication and mismatch sweeps, which the platform spec says must not run inside a bracket. Instead `share_a_live_match` and the friend-code policy learn about live tournament pairings, so DMs, challenges and friend codes work between opponents.
  3. **Time is derived, not swept.** Registration close and score finality are evaluated when read (`tournament_is_closed`, `final_at <= now()`); no coordinator change.
  4. **Standings are computed client-side** from pairings (pure module, unit-tested), not stored.
  5. **No tournament group channel and no spectators in v1.** Members are entrants, judges, organiser; the bracket and standings are visible to every signed-in user, rosters to every signed-in user after close (changed in M6; was members only).
- **Later rulings (ledger):**
  - `tournament_is_closed` does **not** include `cancelled`: closed = closed | running | complete, or registration past `registration_closes_at`. Otherwise an organiser could cancel during registration and read every roster. Cost: a tournament cancelled after it closed stops showing rosters.
  - `settle_pairing` refuses when the caller is one of the two players ("you cannot settle your own game") — a lone organiser who also plays needs a judge for their own games. It also refuses once the tournament is complete or cancelled; earlier rounds of a running one stay settleable.
  - Forfeit on drop/removal settles **pending and disputed** pairings as 0–2 against the leaver, **keeps a reported one** (that report stands and finalises by the counting rule) and never touches a bye.
  - Signed-out users see "Sign in to see and host tournaments" (and "Sign in to see this tournament" on a deep link); browse makes no query. Tournament data is authenticated-only — no public preview.
  - The per-slot roster action is **Replace** (the shared picker has no initial choice); CP / Best Buddy are prefilled.
  - "View your matchup" shows whenever you have a pairing in the current round (byes and settled included) and toggles to "Hide your matchup"; the panel does not auto-collapse.
  - Report/confirm/dispute are refused once `final_at` has passed ("that result is final"), when the round is over, or when the tournament is not running. Scores are always stored oriented to `player_a`/`player_b`, whoever reports.
  - In an odd field where a fresh pairing needs a repeat bye, `pairSwiss` prefers rematches + a fresh bye; either needs the host's override (audited). The host panel passes every existing pairing as `alsoPlayed`, because the server refuses a rematch of any non-bye pairing in any state.
  - `start_round` needs the **raw** state `closed`/`running`: a lapsed registration deadline reads as closed but still needs Close registration first (the host panel offers it).
- **Roster legality is client-side.** `checkRoster`/`validateTeam` run in the browser; the server checks only the shape (exactly six members, exactly the five keys `ref, fast, charges, cp, bestBuddy` — no IVs — bounded strings, CP 10–6000). An illegal roster that bypasses the client is the organiser's call: the host or a judge can remove the entrant, and the removal is audited.
- **Migrations and deploy:** `20260930000000_tournaments.sql`, `20260930000010_tournament_hardening.sql`, `20260930000100_tournament_rounds.sql`, `20260930000110_tournament_rounds_hardening.sql`, `20260930000120_settle_lock_order.sql`. Pushing to main makes the GitHub app apply all **five** to the **production** database; all are additive (new tables/functions/policies; `plays_format*`, `share_a_live_match`, `_roster_shape_ok` replaced in place). The coordinator needs **no redeploy**. The frontend must not go live before the migrations apply — the app reads the new tables. **Deploy check:** `listPairings` pages 500 rows at a time; the hosted project's API "Max rows" must be **>= 500** (local `config.toml` has `max_rows = 1000`; the hosted value could not be read from here).
- **Verified:** `tools/m5-tournament-roundtrip.ts` 26/26 against the local stack, census identical before/after (7 throwaway bots; admin used only to time-travel one `final_at`, to verify, and to clean up). It covers secrecy before/after close, byes, rematch and repeat-bye refusals, both score orientations, time-travelled finality, dispute → host settle with the prior score in the audit, judge grant/settle/cannot-grant, own-game settle refused, forced round audited, drop-out forfeit, standings vs a hand tally, anon refused, `listTournaments`' entrant-count embed filter (0 / 1 dropped + 1 active / all dropped → 0, 1, 0, parent rows all listed), `.range` paging (inclusive; a page at the exact end is `[]`, no error), and `myTournamentActivity` scoping (own current-round pairing only; organiser sees all current-round pairings; nothing across tournaments, for drafts, or for a finished event). Browser, bots in two origins: create → Browse; register through the form (import + one Replace through the picker; CP 1600 / 9 disable "Add to slot" and Save); Withdraw and re-register; secrecy read from the DOM (host 0 cards, entrant own 6 only; after close 24 cards each); preview → bracket; reports as viewer_b (stored 1–2) and viewer_a (stored 0–2) confirmed by the other side; a dispute appeared in Needs attention 9.4s after `round_ends_at` was moved into the past (admin, psql) and was settled with the prior 2–0 in the audit; double loss and exact result; toast "Round 2: you play …" (`role=status`, `aria-live=polite`); bell and rail badge; Hide Pokémon hides your six in the roster section, Players tab and matchup panel; Share copied exactly `location.href`; a fresh load of the deep link opens the tournament. Layout: at 1440 no overlap among the tabs, the 3 bracket columns (389px each) and their tables, or the 24 roster cards; at 375 `scrollWidth == clientWidth == 375` on Browse, the tournament page, Bracket (3 rounds; its own scroll region 744/327), Players, Standings, audit open, matchup panel, host panel, host dialog and roster form.
- **Fixed during verification:** the Host-a-tournament dialog, the roster form and the pairing preview were `position: fixed` inside the screen wrapper, whose finished `rise-in` animation leaves an identity transform — so they were confined to the wrapper's box (the host dialog measured 420×93 with 683px of content at 1024×768). They are portalled to `<body>` now, like `AddPokemonModal`; its scrim moved to z-index 120 so the picker sits above the roster form.
- **Final review fix wave (after the per-task reviews):** Needs attention now lists **every open (un-counted, non-bye) game up to the current round** labelled "Round R · Table T" and shows when the round is overdue, an older round still has an open game, or a game is disputed — before this, a game left open by "Progress anyway" could never be settled from the UI; the pairing preview's override tick now resets when the proposal changes (the preview is keyed by it); players get a **Drop out** button while a tournament runs (confirm; an unfinished game this round is lost 0–2); a failing tournaments read no longer blanks challenge/friend notices or badges; banner reads "Teams visible"; `ChallengeSheet` (plan B) is portalled to `<body>` like the tournament dialogs. Final gates: `npm run check` 1744/1744.
- **Known issues / deferred:**
  - ~~Win/loss tint contrast~~ **Fixed 2026-09-30, measured on rendered elements in every theme:** light themes ✓/✗ 5.4/5.16 (modernist) and 5.5/5.26 (paper), Midnight 5.05/5.17 (it was 4.26/4.47 raw; lightened 12%), HUD 5.06/5.31, Contrast 4.94/5.19.
  - The friend-code policy has no block clause: a blocked current opponent can still read your code (DMs are refused both ways).
  - From the ledger: `update_tournament` can set `max_players` below the entrant count or a close time in the past with < 2 entrants (only cancel gets out); `league` is an unchecked string; `unique(tournament_id, seed)` is not deferrable; the format stays readable while a tournament is cancelled/complete; `share_a_live_match` and the friend-code policy treat a final `reported` pairing as live until the round advances; `listPairings` stops at 20 pages (10,000 rows; the real ceiling is ~3,072) silently; `myTournamentActivity`'s entrant/role/organiser lookups are not filtered by state;  Needs attention and a report's finality appear on the next poll/render, not exactly at the deadline; the audit log does not refresh while open; the remove reason is fixed ("Removed by a host"); nav-bar navigation does not clear `activeTournamentId` (the rail does); no free profile search for judges (chosen from entrants).
  - From the plan: single/double elimination and round robin; an announcement channel; spectators; Glicko/grit from tournament results; manual pairing edits (the preview is read-only); search/filters beyond state; web push.
- **`check:db` caveat:** the 5 `social.test.ts` failures (requester-accepts-own, decline deletes, block tears down, either side removes, stranger refused) come from the user's one real `friendships` row. Do not delete it. The db suite also leaves its own fixture accounts behind (profiles 506 → 541, formats 329 → 352 over one run here) — pre-existing, not this branch.

## Where this session left off — 2026-09-29 (challenges and chat)

Plan B is built on `feat/challenges`.

- **Shipped:** a challenge is a `match_offers` row aimed at one person (`target_id`), created with its DM card by `create_challenge`; `decline_challenge`; `accept_offer` admits the target. Live `ChallengeCard` in the DM; `ChallengeSheet` from a friend row, a DM header or the opponent panel; one shared `ChannelListContext` poll; Play → Chat screen (inbox, conversation, opponent panel); notification bell and toasts.
- **Rulings:** challenge friends, or anyone you share a live match with (the DM rule), never across a block — one refusal sentence for every reason. Expiry 1h for "now", until the play time for a scheduled one. Formats: a challenge is played on a format **you own (private is fine) or a public one** — anyone else's private format is refused ("a challenge needs a format you own or a public one"). The target (and the taker) can read the challenged format through `plays_format_version` / `plays_format`, and keep read access to that one format version as long as an offer row on it exists whose **proposer owns that format** (offers are rarely deleted), and only that format — nothing is published. The rule is that strict because `match_offers`' owner INSERT policy does not check the format (see Known issues): counting any offer would let a forged offer expose someone else's private format. The card polls every 10s. Up to a minute of "Verifying the format…" is expected (the coordinator's tick). The bell counts unread channels + challenges awaiting you + friend requests + scheduled challenges awaiting your confirm; in-app only.
- **Deferred:** realtime on offer state (the card polls), "record vs you", a user-level Report in the opponent panel, the card's Counter action, open offers between you in the opponent panel, web push, typing indicators, read receipts, attachments.
- **Deploy:** push to main makes the GitHub-app deploy apply `20260929000000_challenges.sql` and `20260929000100_challenge_formats.sql` to the **production** database (both in one push). The coordinator needs **no redeploy** — it already verifies every unverified offer, challenges included.
- **Formats list:** `listServerFormats` now filters `owner_id` = the signed-in user (signed out → `[]`, no query). Before, it listed every format RLS let you read — others' public formats, and under the new policies a challenger's private one — as yours.
- **Bell:** renders nothing signed out; the Toaster is inert signed out (no reads, no fresh notices).
- **Verified:** m4 roundtrip (now 14/14: also the target reads the private format's name, sees none of the proposer's other formats, and someone else's private format is refused; no admin writes stand in for the client) against the local stack (create → card, private to the pair, refused before verification, converted after a forced tick, decline, withdraw leaves the card with `offer_id` null, anon refused both RPCs, blocked pair refused). Browser, two accounts in two origins: card in the target's DM 1.8s after send, toast for a new challenge appears and clears after 6.0s, bell count = notice count, a challenge notice lands on Chat with the DM selected, no column overlap at 1440, no horizontal scroll at 375, dock absent only on Chat.
- **Styles:** the new CSS uses no `--radius` / `border-radius` (chamfers only).
- **`check:db` is not fully green on this machine, for an environmental reason:** 5 tests in `supabase/tests/social.test.ts` (requester-accepts-own, decline deletes, block tears down, either side removes, stranger refused) count every `friendships` row, and the local DB holds one real friendship of the user's. Not caused by this branch; do not delete that row to make it pass.
- **Known issues:**
  - *Pre-existing:* the `match_offers` owner INSERT policy never checks that the poster owns (or may read) `format_version_id`, so a forged public-board offer can name someone else's private version. Under the new read rule that exposes nothing (only the format owner's own offers count), but such an offer could still be verified and accepted. Suggested fix: add to the policy's `with check` "the version's format is owned by the caller or public".
  - *Perf, cheap:* no index on `match_offers(format_version_id)` or `match_offers(accepted_by)`, both now used by the read-policy functions.
  - Still no UI to make a format public; not needed for challenges any more (own private formats work).

## Where this session left off — 2026-09-29 (shell)

Plan A of the shell redesign is built (`1716b3e..2a5e161`, plus the "fix(shell): review fixes" commit).

- **Sections and rail:** the flat nav is three section buttons (Analyze, Teams, Play) plus Account; each section shows a per-section rail (vertical from md up, a scrolling strip on phones). Grouping lives in `SCREEN_DEFS` / the sections table.
- **Hash routes:** the screen mirrors into the URL (`#/analyze/rankings`, `#/teams/formats`, `#/play/matchmaking`, `#/play/friends`, `#/account`); back/forward and fresh deep links work. The `match` screen shares Matches' address.
- **Badges:** `useBadges` feeds rail badges: incoming friend requests, and offers awaiting your confirm.
- **Deferred (from the top of the plan):** the notification bell, Chat/Tournaments rail items, and the merged account menu.
- **Width and stickiness:** at a 1440 viewport the content column is 200px narrower than baseline because the rail sits inside `--shell-max` (equal only at viewports >= 1640); the rail is non-sticky under 1000px, where the nav wraps and `--nav-h` no longer matches.
- **For plans B/C:** to add a screen, add its id to `Screen`, a `SCREEN_DEFS` entry and the section's `screens`; a badge adds a key in `computeBadges`.

## Where this session left off — 2026-09-25 (PvPoke parity: engine and rankings)

**Done, gate-green (`npm run check` 1285/1285, `ALL CHECKS PASSED`) and pushed.** Not platform
work: this session made the battle engine and the rankings match PvPoke, which is now the source
of truth for both. Engine rev **17**; all artefacts (`rankings`, `matrix`, `teams`, `summary`) were
regenerated on it.

**Engine (option B is the app's engine).** `battle()` in `app/src/lib/engine.ts` now carries
PvPoke's float32 damage multipliers, form changes (Aegislash, Morpeko, Mimikyu's Disguise,
Cramorant's Gulp Missile), the chance-effect meter, CMP ties, and PvPoke's whole decision layer
(move timing, charged-move preferences and self-debuffs, shielding, the decideAction planner).
PvPoke's own engine is vendored unmodified as option A (`app/vendor/pvpoke`, `src/lib/pvpoke.ts`)
and is the reference: `npm run parity` (inside `npm run check`) replays 3,675 top-50 Great battles
against a checksummed PvPoke sweep. A must stay 100%; B stands at **93.6% exact end HP / 97.7% same
winner**, and that is its floor — raise it as the port improves, never lower it. Decision record
and remaining gaps: `docs/superpowers/plans/2026-09-24-pvpoke-parity-engine.md`.

**Rating.** Our `rating()`/`teamRating()` are now PvPoke's shape only: HP kept + damage dealt,
+100 per shield forced/kept on a win, soft cap above 700, curve below 300. The energy-kept bonus
(rev 16) and the energy-debt penalty (rev 17) are gone. Optimised move timing is the default.

**Rankings are PvPoke's ranking method on our battles** (`app/scripts/pvpoke-method.ts`, used by
`build-matrix.ts`): five scenarios against PvPoke's ranked field, one re-weighting pass with
PvPoke's override weights (`data-src/overrides-*.json`), categories 0–100 of the best, Overall as
its weighted geometric mean with consistency. `npm run rank:pvpoke [league] [--engine=pvpoke]`
checks the port — on PvPoke's engine it reproduces PvPoke's computed order exactly. Top-100 rank
correlation with PvPoke's computed order: **Great 0.869, Ultra 0.931, Master 0.951** (old method
0.499 / 0.525 / 0.820). Against PvPoke's *published* order Great is only ~0.44, and that is
expected, not a bug: PvPoke's editors set 75% of the published score for most of the Great head.
Rankings UI lost its tier selector, the Even/Graded (d1/d2) toggle and the Pressure category
(user rulings — do not reinstate); loadouts are kept and scored by the same method. Teams keep
their own opponent-depth tiers (`TIERS` in `build-teams.ts`) and d1/d2/syn passes. Return is
taught where PvPoke teaches it (purifiable, level-25 CP within the cap).

**Regenerating.** `npm run data` is the full rebuild; matrix + rankings take ~25 min, teams
1–3 h on a quiet machine (11 h once under load). Run it plugged in, under `caffeinate`. If only
rating/engine code changed, `npm run matrix && npm run teams && npm run summary` is enough, and
bump `ENGINE_REV` in `build-matrix.ts` with a changelog line. After any change reaching
`src/rules`, run `npm run build:coordinator` or the gate fails on a stale bundle.

**Hosted Supabase, touched this session (details in item 2 of "Open" below).** Site URL and
Redirect URLs are fixed. Twilio SMS and the OAuth server were switched off in the dashboard by the
user on 2026-09-24 so two-account login testing works; the user later reported toggling the OAuth
server again, and its current state was **not re-measured** — check the dashboard before relying on
it. Still never `supabase config push`.

**Known, not fixed.** B's remaining parity gap is mostly Thievul and a few shadows (see `npm run
parity`'s "most winner flips"). `npm run rank:pvpoke` prints any PvPoke-ranked species it has
to skip for a move we do not model; teaching Return cleared the last known ones. The app gate still times
out under load — see "This machine can no longer run `npm run check` reliably"; rerun the failing
files alone before believing a red.

---

## Where this session left off — 2026-09-06 (M3b)

**M3b (channels: DMs, group chats, the match channel) is complete, reviewed and PUSHED.** Gates on a
quiet machine: `npm run check` 1256/1256, `npm run check:db` 212/212. All three roundtrips green
against the real stack through the shipping client modules — m2b 11/11, m3a 9/9, m3b 13/13.

**DEPLOY ORDER MATTERS. Do the coordinator step, and do it after the push, not before.**
Pushing applies the migrations but does NOT deploy the Edge Function — that is still a manual
`npx supabase functions deploy coordinator`. Until you run it, the deployed coordinator is the
pre-M3b build that never calls `sweep_messages`, so **messages accumulate and never expire**. That
is a retention-policy gap, not just a missing cron. Sequence: push → confirm all five migrations
applied (`npx supabase migration list --linked`) → deploy the coordinator → confirm one tick answers
`{"verified":0,"paired":0,"swept":0,"matches":0,"messages":0}`. Deploying the function FIRST would
make every tick 500 on a missing RPC — loud rather than dangerous, but avoidable.

**What M3b delivers.** One `channels` table with kind `dm | group | match`, so the match channel and
DMs are one subsystem rather than two that drift. Membership is the only visibility rule. A DM opens
with an accepted friend OR someone you share a live match with; a group is seeded and extended only
from the adder's OWN friends, which is what makes it a mutual-friend group. Every match gets a
channel by trigger, not by editing the pairing functions, because `matches` has two writers today and
will have more. Messages carry a 7-day `expires_at`; a pin or an open report are the only two things
that extend it, and `sweep_messages` expresses all three rules in one delete so they cannot disagree.

**Two product rulings were taken this milestone. Do not re-litigate them from the spec.**
- **Blocks may be detectable by a participant.** The spec's stricter wording overstated this. What
  remains in force is that a signed-in user must never PROBE ARBITRARY STRANGERS' relationships —
  which is why `blocked_between`, `are_friends` and `share_a_live_match` are all ungranted to
  `authenticated`. The caller-scoped `blocked_with_me` and `i_blocked` are granted precisely because
  they derive one side from `auth.uid()` and can only answer about a pair the caller is in.
- **A block is SYMMETRIC IN A DM; it has NO effect on posting in a group or match channel.** Once
  either party has blocked the other, neither can post into that DM. The milestone originally
  shipped this "directional" elsewhere (the blocker could still post, the blocked party could not),
  on the reasoning that a symmetric rule would mute a blocker to every other person in the room —
  true, but it missed that the directional version had the mirror-image bug: it muted the BLOCKED
  party to the whole room too, not just to whoever blocked them, which is worse in a large group,
  not better. Corrected in `20260908000000_group_and_match_blocks_stop_muting_the_whole_room.sql`
  (2026-09-08 cleanup pass): RLS cannot scope an INSERT's refusal to just the blocking pair, and the
  SELECT policy already shows every member's messages to every other member with no block clause at
  all, so a block in a group or match channel now does nothing to posting at all — it still bites in
  a DM (above) and in matchmaking (`pair_queue_entries`'s `blocked_between` exclusion and
  `accept_offer_blocked_guard`, both untouched).

**The defect class that produced most of this session's findings, so the next milestone can look for
it first:** a `WITH CHECK` that pins WHO but not WHERE or FOR HOW LONG. The `messages` UPDATE policy
checked only `author_id`, and with no column grants anywhere in this repo that left `channel_id` and
`expires_at` freely writable — so a blocked user could post to a solo group and then `UPDATE
messages SET channel_id` into the DM they were blocked from. Reproduced, then fixed with an
immutability trigger plus a widened WITH CHECK. The same shape appeared on `channel_members`, where
it let you rejoin a channel you had left. Both are closed and pinned by tests that fail without them.

**Every ruling, with what each costs if wrong, is in**
`.superpowers/sdd/2026-09-05-m3b-channels-dms-and-groups/progress.md`. The M2b and M3a ledgers sit
beside it. Read them before reopening any of this.

**Known operational quirk:** `npm run db:reset` restarts the realtime container, and a subscription
opened too soon afterwards fails. Give it a minute before running `m3b-roundtrip`, or check 3 fails
spuriously — though this is now much less likely to bite: `subscribeToChannel` surfaces its join
status through an optional `onStatus` callback, and check 3 awaits an actual `SUBSCRIBED` (with its
own 10s timeout) before bot1 sends, rather than sleeping 1500ms and hoping. The wait is now for a
real signal, not a guess, but the realtime container can still take longer than that to come back
up right after a reset.

---

## Where this session left off — 2026-09-06 (M3a)

**M3a (friendships and blocks) is complete, reviewed and PUSHED.** Both gates green on a quiet
machine — `npm run check` 1233/1233 (87 files), `npm run check:db` 180/180 — and both two-account
roundtrips pass against the real stack through the shipping client modules: `m3a-roundtrip` 9/9 and
`m2b-roundtrip` 11/11. That second one matters: M3a rewrote `pair_queue_entries()` and added a
trigger to `match_offers`, so M2b was the most likely thing to regress and did not.

**What M3a delivers.** `friendships` as ONE row per canonically ordered pair — not one per
direction, which makes two contradictory rows about one friendship unrepresentable. `blocks`
one-directional and invisible to the blocked: no policy at all for that side, not a narrowed one.
Four `security definer` RPCs are the only way a friendship changes, serialized per pair by
`pg_advisory_xact_lock`. `friend_codes` widens to accepted friends. Blocks bite in the blind queue
and on the offer board. Plus a client data layer, a Friends screen, and the roundtrip.

**Three traps this milestone hit, all of the same shape, all now closed.** Each was invisible to
`db:reset` and to every SQL-level test, and would have failed only for a real signed-in user:
- An RLS policy expression is evaluated with the QUERYING role's privileges — `security definer`
  does not apply to it. The `friend_codes` policy calls `pair_lo`/`pair_hi`, so `authenticated`
  needs EXECUTE on them. It now has it.
- A trigger function without `security definer` runs as the invoking user. `accept_offer_blocked_guard`
  calls `blocked_between`, so it had to become `security definer` rather than the function being
  granted. **Do not grant `blocked_between` to `authenticated`** — it is `security definer` and
  answers for ANY pair, so a grant would let a signed-in user probe whether two strangers have
  blocked each other, which is the detectability the whole design exists to prevent.
- Postgres auto-grants EXECUTE to PUBLIC on a new function. Every new function needs
  `revoke ... from public, anon` BEFORE its grant. This bit the project three times across M2b and M3a.

**The invariant is NARROWED, not achieved — do not sign it off as verified.** "A blocked user must
never be able to detect the block" holds on every surface the roundtrip measures. But the Friends
screen's own search box reads `profiles`, which is `using (true)` with no block clause, so a user
can confirm a target exists before pressing Send. `request_friendship`'s single uninformative
sentence collapses {blocked, no such profile, yourself} — and the search removes two of those three,
leaving an equivalence class of one. Every fix is a design change, not a string change, and the
spec's own framing (section 3) is SILENCE — `NOT EXISTS` clauses in policies — rather than refusal.
That trade deserves a deliberate ruling in M3b.

**Two deferred items worth knowing.** ~~The coordinator still swallows `pair_queue_entries`'s
error~~ — **fixed in M3b.** `coordinator/index.ts` now surfaces `pair_queue_entries`'s error as a
500 too, the same as `sweep_expired`, `sweep_matches` and `sweep_messages` — see "Deploying M2a"
below, which names all four. And the Friends screen renders raw uuids as identity where a display
name was available, with an N+1 on `friend_codes` — this one is still outstanding.

**Every ruling, with what each costs if wrong, is in**
`.superpowers/sdd/2026-09-05-m3a-friendships-and-blocks/progress.md` — 17 rulings and the deferred
minors, triaged by the whole-branch review. Read it before reopening any of this. The M2b ledger
sits beside it.

**M3b (channels: DMs, group chats, the match channel) is planned and not started** —
`docs/superpowers/plans/2026-09-05-m3b-channels-dms-and-groups.md`. Its `refusal()` defect is
already corrected; expect more of the same class, since seven defects were found in this session's
own plan text and every one was in a passage that rewrote an existing function.

---

## Where this session left off — 2026-09-05 (later)

**M2b is merged to `main` locally and NOT yet pushed.** 21 commits ahead of `origin/main`.
Both gates green on the merged tree — `npm run check` 1220/1220 (85 files), `npm run check:db`
159/159 (9 files) — and `app/tools/m2b-roundtrip.ts` passes 11/11 against the local stack
through the shipping client module.

**Pushing `main` deploys five migrations to production.** That is safe on its own: it creates
`sweep_matches`, but the DEPLOYED coordinator (v1) does not call it, and `git push` does not
deploy Edge Functions. The risk arrives when the coordinator is redeployed.

**The backlog risk was real and is now MEASURED AWAY — the coordinator can be redeployed with
no triage step.** The concern was that the first tick running `sweep_matches` would sweep every
pre-existing `paired` match older than 48 hours to `unverified`, irreversibly, for matches
created before reporting existed. Measured against production on 2026-09-05 via
`supabase db dump --linked --data-only`: **`public.matches` holds zero rows** — there is not a
single INSERT for it in the dump — so the first sweep moves nothing.

Note the method, because the first attempt at it was wrong and read as a false all-clear: the
dump writes rows as `INSERT`, not `COPY`, so an awk over `COPY` blocks returns 0 for every table
whether or not it has data. Count `INSERT INTO "public"."<table>"` instead.

**A correction this measurement forced.** This document said "production has no accounts at all".
It has one: one `auth.users` row and one `public.profiles` row. It came through the email path,
not Discord — a provider signup gets no profile from the trigger, by design — so the profile's
existence is itself evidence of which route was used.

**One thing was shipped to production separately, and is already verified there.** Commit
`996be91` had rewritten `handle_confirmed_user()` and dropped the three-way null guard that
`20260901225208` added — silently re-breaking Discord OAuth signup at the database level, the
exact defect this document describes under "A defect Task 6 found in Task 4's schema". Five
tests had been failing on `main` since 2026-09-04 saying so. Restored by `20260905123000`,
cherry-picked and pushed 2026-09-05 14:37Z, and confirmed in production's OWN schema dump
(`supabase db dump --linked`, guard present at lines 255-260) rather than from a check run.
`check:db` on `main` went from 8 failing to green.

**What M2b delivers.** `match_reports` (what each side claimed) and `match_rounds` (adjudicated
truth) as two tables, with impossible scorelines rejected by a check constraint. `submit_report`
adjudicates synchronously under a `for update` row lock — agreement confirms and writes the
rounds in one transaction; disagreement opens a single amend window that repeated amends cannot
re-arm. `sweep_matches` handles only the clock: a lapsed amend window becomes `disputed`, and a
match nobody reported inside 48 hours becomes `unverified`. The ladder stops at `disputed` —
journal evidence is M2c.

**Two things worth knowing before touching this code:**
- `matches.play_after` exists because `created_at` is the wrong clock for a scheduled match: the
  row is created at handshake confirmation, not at the agreed play time, so a match arranged
  four days out was being killed before it was played. The sweep uses
  `coalesce(play_after, created_at)`.
- `rating_counted` is `(source = 'queue')`, which is only HALF the spec's predicate. `matches`
  carries no `league` column, so canonical-league eligibility is not derivable from the row.
  The rating pass in M4 must re-derive eligibility rather than trust this flag.

**Every ruling taken during the build, with what each costs if wrong, is in**
`.superpowers/sdd/2026-09-05-m2b-reporting-and-adjudication/progress.md` — 26 rulings and 13
deferred minors, triaged by the whole-branch review. Read it before reopening any of this.

**Known local-state consequence:** the repeated `db:reset` runs M2b needed wiped the seeded
fixtures. `test-opponent-{1,2}@example.test`, `friendcode-proof@example.test`, the six offers and
both bots' rosters are gone; re-run `app/tools/opponents.ts` to get them back.

**Two signed-in accounts at once**, for anything two-sided: `http://localhost:5173` and
`http://127.0.0.1:5173` are different origins and hold independent sessions. Details below under
"Local stack state".

---

## Where the previous session left off — 2026-09-05 (earlier)

**The one thing to do first: prove the coordinator actually ticks.** The two Vault secrets were
created on 2026-09-04 at ~23:53Z (both `create_secret` calls returned ids), but the check that
would prove they WORK was never run. `cron.job_run_details` showing `succeeded` proves nothing —
an unconfigured tick is recorded `succeeded` too, by design (see "Deploying M2a"). The three runs
observed (23:51, 23:52, 23:53) may all predate the secrets. Run this in the SQL editor:

```sql
select id, status_code, left(content, 200) as content, created
  from net._http_response order by id desc limit 3;
select name, created_at from vault.secrets order by name;
```

A row in `net._http_response` is the proof: `net.http_request_queue` never gains one on the
unconfigured path. Expect `200` with `{"verified":0,"paired":0,"swept":0,"matches":0,"messages":0}` — the zeros are right,
production's board is empty. `401` means the value stored under
`coordinator_service_role_key` is not the service-role key; `404` means `coordinator_url` is
wrong; empty, with both names present and a tick newer than them, means a misspelled name. A `500`
with a plain-text body means one of the tick's four RPCs itself errored — `pair_queue_entries`,
`sweep_expired`, `sweep_matches` or `sweep_messages` (see "Deploying M2a" below, which names all
four and why each one's error is surfaced rather than swallowed) — the coordinator surfaces that
rather than reporting a zero for the field that RPC would have filled in, since `0` also means
"nothing to do".

**Why this matters:** until it is proven, "matchmaking works in production" is unverified, and the
failure mode is silence in every surface — no error in the app, none in the dashboard.

### What was done, and how it was checked

| Change | Evidence it landed |
|---|---|
| Friend-code UI + `20260904190000` migration (`996be91`) | Registered an account through the real browser with `9876-5432-1098`; signup metadata and the `friend_codes` row both read `9876 5432 1098`. Changing it to `555566667777` from the signed-in view stored `5555 6666 7777`. Constraint rejects `12345678` (`23514`). Metadata reading `nonsense` still confirms, with no code. |
| Migration reached production | `supabase db dump --linked` — the constraint at line 377 of the dump, and `handle_confirmed_user` carrying the `friend_code` block. `migration list`: nothing out of sync. |
| Coordinator Edge Function deployed | `functions list` → slug `coordinator`, `ACTIVE`, v1, `verify_jwt: true`. Unauthenticated `POST` → `401`. Platform injects `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` (`secrets list`), so no function secret is set by hand. |
| Frontend live | The friend-code field renders past the age gate on `paragon2.alahrime.workers.dev`. No account was created there. |

### Open, in the order they block things

1. **Prove the tick** — above.
2. ~~Site URL is still `http://localhost:5173`~~ **Fixed** — measured 2026-09-24:
   `GET /auth/v1/verify?token=invalid&type=signup` now `303`s to
   `https://paragon2.alahrime.workers.dev/#error=…otp_expired`. Production is covered whatever
   the Redirect URLs list holds: the app asks for `window.location.origin`, which there *is* the
   Site URL, and a disallowed `redirect_to` falls back to it anyway. Redirect URLs, read off
   Dashboard → Authentication → URL Configuration on 2026-09-24: `http://localhost:5173`,
   `http://localhost:5173/**`, `https://paragon2.alahrime.workers.dev/**`, and
   `http://127.0.0.1:5173/**` (added the same day), so a local build against the hosted project
   returns locally from either origin, including the two-origin, two-account setup. Change these in the dashboard, **not** via
   `supabase config push`, which pushes the whole auth block from `config.toml` and could clobber
   the Discord provider settings. `npx supabase config diff --project-ref kgfxzjgpjsiaxvlneufz`
   (read-only; the CLI is logged in as of 2026-09-24) confirmed both lists and found 16 hosted
   settings `config.toml` does not match, all of which a push would revert: site URL back to
   localhost, the redirect list back to the two bare localhost entries, `otp_length` 8 -> 6
   (harmless: the app uses links, never typed codes), email `max_frequency` 1m -> 1s, TOTP MFA
   enroll/verify, the OAuth server, Twilio SMS and storage analytics all on -> off, and the pooler
   sizes. Discord is remote-only, so a push leaves it alone, contrary to the old warning — but
   the rest is reason enough never to push.
3. **The production account cannot post an offer** and this is not a bug: the Post control is not
   rendered without a saved format for that league (`MatchmakingScreen.tsx:621`). Author one on
   the Formats screen and save it.
4. **Testing Accept on production needs a second account.** You cannot accept your own offer, and
   `app/tools/opponents.ts` refuses any URL that is not localhost, by design — it creates accounts.

### Local stack state, so it is not rediscovered

- Two bot accounts with friend codes `1111 2222 3333` / `4444 5555 6666`, now written by the
  seeder itself rather than by hand.
- Six seeded offers — live and scheduled across all three leagues — **expiring 2026-09-09**.
  Re-run the seeder after that and they come back fresh.
- A throwaway `FriendCodeProof` account from the end-to-end proof. It has no offers and no queue
  entry; delete it or ignore it.
- The database password was rotated on 2026-09-05. Re-run
  `npx supabase link --project-ref kgfxzjgpjsiaxvlneufz` once, or CLI commands carry a stale one.
- **Two signed-in accounts at once, for anything two-sided** (reporting, Accept, DMs). One dev
  server, two origins: `http://localhost:5173` and `http://127.0.0.1:5173`. A different port or
  host is a different *origin*, and `localStorage` — where `supabase-js` keeps the session under
  `sb-127-auth-token` — is partitioned per origin, so the two windows hold independent sessions.
  Both hostnames are already in `additional_redirect_urls` (`config.toml:169`), so email
  confirmation works from either. **Measured, not assumed**: a `probe` key written on one origin
  reads `null` on the other, and two different accounts survived a reload side by side.
  Sign the second one in as a bot — `test-opponent-{1,2}@example.test` /
  `Test-Opponent-{1,2}-fixture` (`app/tools/opponents.ts:119`), already confirmed, with profiles,
  friend codes, formats and rosters. Under the Vite dev server you can skip the sign-in screen:
  `const m = await import('/src/lib/supabase.ts'); await m.supabase.auth.signInWithPassword({…})`
  from the console writes the session into that origin exactly as the app would.
  **This does not work on production**, which is a single origin — use a second browser profile
  or an incognito window there. That is the answer to open item 4.
- `app/.env.local.bak` is untracked and harmless. `app/.env.local` points at the LOCAL stack;
  the commented block at its top is how you point it at production, and Vite reads it only at
  startup.

---

Plans: `docs/superpowers/plans/`. Ledgers with every ruling: `.superpowers/sdd/<plan-name>/progress.md`
— read them, they carry the reasoning behind decisions that will otherwise look arbitrary.

**They are tracked, and this paragraph used to say otherwise.** It claimed
`.superpowers/sdd/.gitignore` was `*` and that the rulings never left the machine that wrote
them. That was true until `26bb6a3` ("chore: track the decision ledgers, which were only ever
local"), which committed 25 files across both milestones and rewrote that `.gitignore` to ignore
only `*.diff` — the review diffs, which `git diff A..B` regenerates from commits this repository
already has. `git ls-files .superpowers` is the check. The decision the paragraph said had not
been taken was taken.

---

## This machine can no longer run `npm run check` reliably — read this before trusting a red gate

The app suite uses a 5-second per-test timeout, and with the 12-container Supabase stack up (plus
anything else running) this box starves it. Symptoms, all observed repeatedly on 2026-09-06:

- Every failure is `Test timed out in 5000ms`, and every failing test's own reported duration is
  ABOVE 5000ms. Zero assertion failures.
- **The failing SET moves between runs.** One run hit `SpriteAudit`/`pairLookup`/`AddPokemonModal`;
  the next hit `CoresScreen`/`TeamBuilder`/`team-saves`. A deterministic bug does not wander.
- A variant that looks different but is not: `no Azumarill` / `no search result for "azumarill"`.
  That is the LAZY DATA LOAD failing to resolve under thrash, which surfaces as a FAST failure
  rather than a timeout. `azumarill` IS in `species.json` — 3 occurrences. Do not go hunting a data
  bug.
- The same files pass in isolation. `npx vitest run <the failing files>` → green.

**How to get a real measurement:** run `npm run check` with NOTHING else running — no agent, no
second suite, no `db:reset` in flight — or run the specific files in isolation. Counts observed on a
quiet machine: 1262/1262 green; on a loaded one, anywhere from 4 to 73 spurious failures.

**Do not "fix" a timeout, and do not raise the timeout to make the gate pass.** The gate is correct;
the hardware is the problem. `npm run check:db` is unaffected — it talks to Postgres directly and has
been green throughout.

## Do this first

```bash
colima start                      # the Docker runtime; Supabase local needs it
cd app && npm run db:start        # 12 containers, PostgreSQL 17.6
npm run check:db                  # 63 database tests
npm run check                     # 1209 app tests, Docker-free
cd app && npm run db:stop         # ALWAYS stop it when done
```

**Two gates, deliberately separate.** `npm run check` is the everyday one and needs no Docker.
`npm run check:db` runs the RLS assertion and policy tests against the local stack, and is
**required before merging anything touching a migration or a policy**. The spec asked for these
in one gate; splitting them was a deliberate ruling — a gate people skip protects nothing.

---

## What M1a delivered

All six tasks. `app/src/lib/supabase.ts` (the browser client, refusing to start without its env),
`app/src/state/SessionContext.tsx` (`useSession()`), `app/src/lib/age.ts` (the 13-year rule
against an injectable clock), `app/src/screens/SignInScreen.tsx`, and `app/public/terms.html`.
The screen is registered as the `account` destination in the nav and on the landing page, and
`SessionProvider` is mounted at the root of `App`.

**The three things the previous handoff flagged are all resolved.** The `sb_publishable_…` key
format is accepted by `@supabase/supabase-js` 2.112.4 (proven against the stack: a wrong password
returns `400 invalid_credentials`, not `401 Invalid API key`). `site_url` now points at
`localhost:5173`, with both 5173 hostnames in `additional_redirect_urls`. "Confirmed account with
no profile" is handled — it is the screen's complete-your-profile form.

### A defect Task 6 found in Task 4's schema

**OAuth signup was impossible at the database level**, and would have failed the moment a provider
was enabled. GoTrue inserts a provider account *already confirmed*, so `handle_confirmed_user()`
fired on the INSERT with `raw_user_meta_data` holding only Discord's own fields — no
`display_name`, `go_username` or `birth_date`, all three `NOT NULL`. The resulting
`not_null_violation` is **not** the `unique_violation` the handler forgives, so it propagated and
took the entire `auth.users` INSERT with it.

Migration `20260901225208` skips profile creation when any of the three is absent. The account is
left confirmed with no profile — the same state a lost `display_name` race already produces, and
the one the screen already had to handle. Six database tests cover it; five of them failed against
the pre-migration schema for exactly this reason.

**Consequence worth knowing:** provider accounts never get a profile from the trigger, so terms
acceptance is collected on the complete-your-profile form rather than only in front of the
provider button. That is the only arrangement where `tos_accepted_at` is true for every account.

### Two deviations from the plan, both deliberate

- **Registration collects five things, not the plan's four.** `display_name` is `NOT NULL` and
  unique and the trigger reads it from metadata; omitting it would have produced the same
  `not_null_violation` lockout on the *email* path.
- **The provider button says Discord, not Google.** One constant (`OAUTH_PROVIDER` in
  `SignInScreen.tsx`) plus a dashboard toggle. Google was abandoned over Google Cloud billing.

## M1a is deployed — what was verified, and how

Merged to `main` as a fast-forward at `42c6d27`. The Supabase GitHub integration watches `main`
with "Deploy to production" on, so the merge applied all seven migrations to the production
database. Everything below was **measured against the hosted project**, not read off a dashboard.

| Thing | How it was proven |
|---|---|
| Confirm email on | `/auth/v1/settings` → `mailer_autoconfirm: false` |
| Discord enabled | `/auth/v1/settings` → `"discord": true`; `/auth/v1/authorize?provider=discord` 302s to Discord, which accepts the client_id and callback |
| Site URL correct | `/auth/v1/verify` with an invalid token bounces to `http://localhost:5173/#error=…` |
| Migrations applied | `/rest/v1/profiles` went from `PGRST205` (no such table) to `200` about 45s after the push |
| Schema shape correct | selecting all seven columns returns `200`, not `column does not exist` |
| **RLS enforcing** | an anonymous INSERT is refused `42501 new row violates row-level security policy`, and creates nothing |

That last row is the one worth repeating. An empty table returns `[]` whether RLS is on or off, so
"the table is there and returns nothing" proves nothing about protection. Only a **refused write**
distinguishes them. Any future check of a deployed policy should attempt the thing that must fail.

## M1b — done, pushed, and verified in production

**Correction to this file's previous state.** It said fifteen commits were unpushed and deliberately
held. They were pushed at **2026-09-02 07:37:34 -0700** — 88 seconds after the commit that wrote
that sentence (`0c4441b`, the same SHA that reached `origin/main`). Both gates were green on the
merged tree before the push (1066 app, 63 database).

The hosted project is **`https://kgfxzjgpjsiaxvlneufz.supabase.co`**. The ref is in no file here;
it came from the Supabase GitHub App's check run, which is public on a public repo:

```bash
curl -s https://api.github.com/repos/alahrime/pokemon-fullstack-app/commits/main/check-runs \
  | python3 -c "import json,sys; [print(c['name'],c['conclusion'],c['details_url']) for c in json.load(sys.stdin)['check_runs']]"
```

That check reported **success** at `14:38:12Z`, 38 seconds after the push. **It is a report, not a
measurement** — it says the integration ran and was happy, and nothing about whether a table exists
or a policy refuses a write. It is also named "Supabase Preview", the name the integration uses for
preview branches. What follows is the measurement.

### Measured against the hosted project, 2026-09-02

`$KEY` is the **publishable** key from
`https://supabase.com/dashboard/project/kgfxzjgpjsiaxvlneufz/settings/api-keys`. Never the
service-role key: it bypasses every policy in `supabase/migrations`, so check 2 run with it returns
`201` and writes a junk row to production instead of proving anything.

| Thing | How it was proven |
|---|---|
| The four migrations applied | `GET /rest/v1/{teams,team_members,formats,format_versions}` → `200`, not `PGRST205`. `profiles` and `friend_codes` still `200`, so M1a did not regress. |
| **RLS enforcing on all four** | anonymous `POST` to each → `401` / **`42501 new row violates row-level security policy`**, on `teams`, `team_members`, `formats`, `format_versions` and `profiles` alike. Nothing was created; a `42501` inserts no row. |
| It is RLS, not a missing GRANT | the message is the **policy** one. `permission denied for table …` — also `42501` — would mean `anon` was never granted the table, which protects the same rows for a different reason and would stop protecting them the moment a grant was added. |
| The refusal is not a constraint confound | `owner_id` is `not null default auth.uid()`, which is NULL for `anon`, so an omitted `owner_id` could fail on the NOT NULL alone. Forcing `owner_id` to a nonexistent uuid — a row that would otherwise die on the FK — returns the **same** `42501`. RLS is evaluated ahead of both. |
| Signup config unchanged | `/auth/v1/settings` → `mailer_autoconfirm: false`, `discord: true`, `disable_signup: false`. |

**Two guarantees this could NOT prove, and why.** `format_versions` being undeletable and the
immutability trigger both need a **signed-in owner** to exercise. Anonymous `UPDATE`/`DELETE` are
filtered to zero rows by the SELECT policy and return `204` whether or not the guarantee holds —
the same trap as an empty `SELECT`. Proving them needs a confirmed account, which production does
not yet have. They have since been driven **locally** through the real client as a signed-in
owner — the UPDATE came back `a format version is immutable; append a new version instead`, the
DELETE removed nothing of the three, and deleting the parent format still cascaded them away —
which is stronger than `check:db`'s SQL and still not production.

**`profiles` returns `[]` because production has no accounts at all**, not because a policy hid
them. An empty table proves nothing either way — that is the whole reason check 2 exists.

**What it delivered.** `teams`/`team_members` and `formats`/`format_versions` behind owner-scoped
policies; `format_versions` immutable by trigger, with UPDATE reaching the trigger (loud error) and
DELETE denied by RLS (the parent cascade still works, because a cascade runs as the table owner).
`app/src/lib/teamCodec.ts` converts between the builder's fast-move INDEX and the stored move ID —
`species.json` is generated, so a stored index would silently repoint after a rebuild.
`app/src/lib/saves.ts` is the data layer; the team builder saves and loads rosters; and
`app/src/state/useFormats.ts` migrates localStorage formats to the server on first sign-in while
leaving the signed-out path completely offline.

### The bug that matters more than the feature

Task 5 passed its review with 1056 green tests. Then the real end-to-end migration against Postgres
turned two local formats into **four** server rows.

React StrictMode mounts an effect, tears it down, and mounts it again. The migration's `live` flag
guarded `setState` and not the upload loop, so the first run's uploads kept going after teardown
while the second run read `MIGRATED_KEY` before the first had written to it. Both uploaded
everything. **This is not a StrictMode artifact** — navigating away from Formats and back
mid-migration reproduces it in production.

Every unit test missed it because they all mount the hook once. The guard now lives in a
module-scoped in-flight promise keyed by user id, because the thing that breaks is precisely the
remount that React state does not survive. The test that pins it mounts twice concurrently and
asserts the CALL COUNT.

**The general lesson, worth more than the fix:** a suite that mounts a hook once cannot see a
remount race, and no amount of green in it is evidence about one.

## Follow-ups M1b deliberately left

None block the deploy. Triaged by the whole-branch review.

- ~~**`saveTeam`'s update path is unreachable from the UI.**~~ **Done.** Saving under a name the
  load list already holds now asks `Replace "X"…?` and takes the update path on yes; declining
  writes nothing rather than answering "don't replace it" with a duplicate. Matching is trimmed and
  case-insensitive, and the prompt names both leagues when they differ, because the update path
  rewrites `league` along with the members. Two gaps stay open, both deliberate:
  - ~~**It cannot close the two-tab race.**~~ **Closed by migration `20260902163500`** —
    `teams_owner_name_uniq`, a unique index on `(owner_id, lower(btrim(name)))`. The expression
    matches the client's own `name.trim().toLowerCase()`; an index on bare `name` would accept
    `"  gl squad  "` after the prompt had already called it taken, which is two rules disagreeing
    about what a duplicate is. `saveTeam` maps that `23505` to a sentence naming the roster and
    passes every other write error through untouched. **Pushed and deployed** 2026-09-02 18:50Z
    (`6d82156`); the integration reported success in six seconds and the five tables still answer
    `200` with anonymous writes still refused `42501`. **The index itself is NOT measured in
    production** — an anonymous INSERT is stopped by RLS long before it reaches a unique index, so
    proving it needs a signed-in owner, exactly like the immutability trigger. It is proven
    locally: four database tests, plus two concurrent `saveTeam` calls on one account where one
    won, one came back with the sentence, and one row existed.
  - ~~**The update path has never run against real Postgres.**~~ **It has now.** `saves.test.ts`
    mocks the Supabase client, so `upsert(…, { onConflict: 'team_id,slot' })` and the
    `gt('slot', n)` delete had only ever been checked against a mock builder that agrees with
    whatever it is told — trap #7's exact shape. A throwaway script bundled the **real**
    `saves.ts` through esbuild (`--define:import.meta.env=…` supplies what Vite normally
    replaces) and ran it against the local stack as a real confirmed account, created through
    the real signup-and-mailbox path rather than an admin shortcut, so `handle_confirmed_user()`
    made the profile that `teams.owner_id` references. Nine checks, all passing: the insert wrote
    three members in slot order; the update returned the same id, left exactly one row, replaced
    both members and the league, and left `team_members` holding slots 1 and 2 — the shrink from
    three to two is what exercises the delete; and saving the same name **without** an id still
    produced a second row, which is the duplicate the prompt above now stands in front of.
- ~~**`saveServerFormat`'s version lookup is untestable in the current harness.**~~ **Answered by
  measurement, not by a new mock.** The mock's `order` and `limit` still do not reorder rows, so
  that harness still cannot judge this function — the fix was to stop asking it. Three saves
  against the local stack through the real module: the third appended `version = 3` instead of
  colliding on `unique (format_id, version)`, the table held `[1, 2, 3]`, and `listServerFormats`
  returned version 3 with the newest rules — which also exercises the `referencedTable` ordering
  against real PostgREST for the first time. Same throwaway-script recipe as the `saveTeam` one.
  The harness gap is real and remains: a regression here would still pass `npm run check`.
- **An `act()` warning about `SessionProvider`** is latent for every screen test using
  `test/render.tsx`, which now mounts the provider. Console noise, not correctness; settle it in
  the helper when someone is next in there.
- **`rules_hash` stores a canonical serialization, not a hash** (`canonicalize()` returns a string).
  The spec says so, but M2 partitions and indexes on that column — a `sha256` at the write site
  would cost nothing now.
- ~~**`teamCodec` records `level` via `getEntry(..., league)` without `bestBuddy`.**~~ **Fixed.**
  It was a real off-by-a-level, not a theoretical one: every roster stored a level derived from a
  table its IVs were never chosen against — Great League medicham `50` where the builder said
  `50.5`, Ultra a full level out at `50` against `51`. `encodeMember` now passes `true`, matching
  `defaultSpreadFor(ref, league, true)` in the builder and the add modal and
  `bestSpreadFor(ref, league, true)` beside them; `getTable` applies eligibility itself, which is
  why none of those callers guards it. Two `it.each` cases pin it and failed first at exactly
  those numbers. Rows written before this carry the old baseline — harmless while `decodeMember`
  ignores `level`, and worth knowing if anything ever starts reading it.

## When M2 arrives

- **The `matches` FK to `format_versions` must be chosen deliberately — RESTRICT, not CASCADE.**
  Owners can no longer delete a version, but that guarantee is only end-to-end if the FK cooperates.
- **`rules_hash` becomes a trust boundary.** It is computed on the client today, which is fine while
  nothing depends on it being honest. The moment the queue partitions by it, the coordinator must
  recompute it rather than believe a client.

## Deploying M2a — two mandatory operator steps, or matchmaking is inert

M2a adds a `pg_cron` job, `coordinator-tick`, that fires once a minute and POSTs to the
`coordinator` Edge Function. That tick is the only thing in the system that verifies a claimed
rules hash, pairs the queue, and expires stale offers.

**Step 1: deploy the Edge Function.** `supabase db push` does not deploy functions, and this
section originally did not say so — which is how production ended up with every migration applied,
the frontend live, and `supabase functions list` returning `{"functions":[]}`. The symptom is
indistinguishable from the Vault one below: no offer is ever verified, so every offer on the board
reads "Being checked — acceptable once verified" forever and no Accept control is rendered.

```sql
-- not SQL; run it in the repo root, once per environment
-- npx supabase functions deploy coordinator
```

Done on production 2026-09-04: slug `coordinator`, status `ACTIVE`, version 1, `verify_jwt: true`.
An unauthenticated `POST` to it answers `401`, which is the wanted state — the cron job carries the
service-role bearer. `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`, the only two variables
`functions/coordinator/index.ts` reads, are injected by the platform; `supabase secrets list`
shows both, so no function secret has to be set by hand.

**Step 2: the two Vault secrets.** The tick **reads its target and its bearer token from Supabase
Vault, and the migrations deliberately create neither.** Nothing else in the deploy supplies them,
so this is a step a human does, once, per environment.

Run this on the production database (SQL editor, as `postgres`), **after the migrations land**:

```sql
select vault.create_secret(
  '<the project service-role key, from Settings → API>',
  'coordinator_service_role_key',
  'Bearer token the per-minute coordinator-tick cron job sends to the coordinator Edge Function'
);

select vault.create_secret(
  'https://<project-ref>.supabase.co/functions/v1/coordinator',
  'coordinator_url',
  'Target of the per-minute coordinator-tick cron job'
);
```

Then confirm, on the next whole minute:

```sql
select status, return_message, start_time
  from cron.job_run_details order by runid desc limit 3;   -- expect 'succeeded'
select status_code, content from net._http_response order by id desc limit 1;  -- expect 200
```

A healthy tick answers `200` with `{"verified":N,"paired":N,"swept":N,"matches":N,"messages":N}`. A `500` with a
plain-text body instead means `pair_queue_entries`, `sweep_expired`, `sweep_matches` or
`sweep_messages` failed — four calls in this tick whose error is NOT swallowed, because each is the
only thing that ever pairs a queued entry, expires a stale queue entry or lapses an offer, moves a
match out of `mismatch`, or hard-deletes an expired message, and a silent failure in any one of them
would otherwise look identical to a healthy tick that simply had nothing to do.

**Names, spelled exactly.** `coordinator_url` and `coordinator_service_role_key`, underscores
throughout. A typo here is not a failure, it is silence — see the symptom below. To change either
value later use `vault.update_secret(id, …)`, **not** `create_secret` again: `vault.secrets.name`
carries a unique index and the second call raises.

**The symptom if you skip this step, or misspell a name.** Nothing errors. Anywhere. The cron job
runs every minute and is recorded `succeeded`; `net.http_request_queue` never gains a row; the app
throws nothing and logs nothing. Users queue and simply never match — offers sit `open` forever,
scheduled proposals never lapse, `verified_hash` stays null on every row, and the Matches screen
is permanently empty for everybody. The only evidence is a `NOTICE` in the Postgres log
(`coordinator-tick: not configured (vault secret coordinator_url missing, …) - skipping`) and the
absence of rows in `net._http_response`. **If matchmaking "doesn't work" and nothing is on fire,
check Vault first.**

That silence is a deliberate trade, made in
`20260904174517_coordinator_tick_reads_vault_and_no_ops_unconfigured.sql`. The alternative was
what M2a originally shipped on the branch: an unguarded `net.http_post` whose NULL url hit a NOT
NULL constraint and **raised on every tick, forever** — 91 failed runs and zero successes on the
local stack, ~1,440 unpurged failure rows a day in production, and matchmaking equally dead the
whole time. A quiet no-op is not better because it is quieter; it is better because it is the
state an unconfigured deployment should be in. It is documented loudly here precisely because it
is quiet there.

**Do not try to configure this with `alter database postgres set app.coordinator_url = …`**, which
is what the superseded migration `20260903030000` told you to do. It cannot work: `postgres` is not
a superuser on Supabase (`select usesuper from pg_user where usename = current_user` → `f`), and
Postgres refuses `ALTER DATABASE/ROLE … SET` on a custom placeholder GUC to non-superusers —
measured on the local stack, which mirrors hosted in this respect:
`ERROR: permission denied to set parameter "app.coordinator_url"`. Vault is where these live
because Vault is the per-environment store the operator can actually write.

## Still outstanding

- [x] **AT DEPLOY TIME (M2a): deploy the coordinator Edge Function** — done on production
      2026-09-04, after the user reported that no offer could be accepted or posted there. See
      "Deploying M2a" above; `db push` does not carry functions.
- [~] **AT DEPLOY TIME (M2a): create the two Vault secrets** — created on production 2026-09-04
      ~23:53Z, both `create_secret` calls returning ids. **Not yet proven to work**: the
      `net._http_response` check was never run, and `succeeded` in `cron.job_run_details` is what
      the unconfigured path produces too. See "Where this session left off". Until proven,
      matchmaking may still be silently and permanently inert: every tick succeeds, no request is
      ever sent, nobody ever pairs, and no error surfaces in the app or the dashboard.
- [ ] **`cron.job_run_details` is still never purged.** The M2a fix changes the rows from `failed`
      to `succeeded`; it does not change that there are ~1,440 of them a day and nothing deletes
      them. Not urgent and not a correctness problem, but it is a table that only grows. A second
      cron job pruning rows older than a few days is the usual answer.
- [x] **AT DEPLOY TIME: change the hosted Site URL to the real domain.** Done — measured
      2026-09-24, now `https://paragon2.alahrime.workers.dev` (see open item 2). History: was `http://localhost:5173`
      — re-measured 2026-09-04, not assumed: `GET /auth/v1/verify?token=invalid&type=signup` on the
      hosted project `303`s to `http://localhost:5173/#error=access_denied&error_code=otp_expired`.
      The database is now live ahead of any frontend, so this gap is open from here on. Forgotten,
      it sends every confirmation link and OAuth return for real users to a laptop. The accounts
      still confirm — the token is verified at Supabase before the redirect — so it fails as a dead
      page rather than a failed signup, which is exactly the shape of a problem that survives a
      launch.
- [ ] The Supabase GitHub App is granted `pokemon-fullstack-app` and deploys on every push to
      `main`. **Merging to `main` is now a production database deploy, every time.** Treat any
      future migration as an outward-facing change.

---

## Identity model — settled, with reasons

Do not re-litigate these without reading the ledger; each cost discussion.

- **Email is the identity anchor** (`auth.users.email`), verified by the provider, survives renames.
  Deliberately **not** copied into `profiles` — a second copy would drift.
- **`display_name`** — Paragon-specific, unique, **changeable**. It was immutable via trigger; the
  owner reversed that. Uniqueness prevents two people holding a name at once, not sequentially, so
  impersonation-by-rename is now possible. If that bites, the answer is a rename cooldown plus
  visible history, not re-freezing.
- **`go_username`** — the in-game trainer name. **Mutable and deliberately NOT unique.** No public
  GO API can prove ownership, and a unique constraint on unverifiable mutable data collides the
  moment someone renames into a freed name. Duplicates do not harm dispute adjudication: a match
  names its participants by id.
- **`friend_codes`** — a **separate table**, because Postgres RLS is row-level, not column-level: a
  friend code needs different visibility from the rest of a profile and two rules cannot share a
  row. `code` is **user-editable** — trainers can regenerate codes in Pokémon GO. (The spec
  originally claimed otherwise and was corrected; see its "Correction to an earlier draft".)
- **`tos_accepted_at`** — timestamp, terms a placeholder. Consent nobody recorded cannot be
  backfilled.
- **Under-13 registration is refused outright.** Verifiable parental consent is its own compliance
  apparatus, and a restricted-minor tier would mean a permission system across every social surface.

---

## Traps this codebase has actually sprung

Every one of these produced a real false result during the build.

1. **Piped exit codes lie.** `cmd | tail` reports *tail's* status. This produced **three** false
   "success" readings, including one where a nonexistent command reported exit 0. Always
   `cmd > out.log 2>&1; echo "EXIT=$?"`.
2. **`azumarill` is not Shadow-eligible.** It broke test fixtures twice. `registeel` is.
3. **A dev server left running poisons the suite.** One stray vite process turned a 44-second gate
   into a 68-minute run with 20 spurious timeout failures. Always stop what you start.
4. **Nested `begin`/`rollback` text against the test harness's own transaction silently commits.**
   `supabase/tests/helpers.ts` uses a single shared connection. Use plain autocommitting statements
   for fixtures.
5. **jsdom applies no stylesheet.** A component test asserting computed layout asserts nothing.
6. **`app/src/rules/` must import no React and no browser API.** A server will run it. Guarded by
   `isolation.test.ts` *and* `npm run rules:node`, which bundles and executes it under Node — the
   text scan alone cannot see transitive imports, which is how a Vite-only `import.meta.env`
   dependency slipped in once.
7. **A test suite that mounts once cannot see a remount race.** M1b's format migration duplicated
   every format under StrictMode's mount/unmount/mount, and 1056 green tests plus a full task
   review missed it — the bug only exists across two overlapping mounts, which nothing in the suite
   created. It was found by running the real thing against the real database.
8. **A schema can be complete and still untested against a path nobody ran.** The profile
   trigger passed 26 tests and was still incapable of accepting an OAuth signup, because every
   test drove the email path. When a code path is gated behind a config toggle nobody has turned
   on yet, its first real exercise is production.
9. **Vite reads env from `app/`, not the repo root.** `supabase/` is at the repo root; the Vite
   project root is `app/`. Hence `--workdir ..` on the db scripts and `.` as the integration's
   working directory.

---

## Working agreement that produced good results

Subagent per task, review between, fix loops where reviews find something. Reviews caught real
defects repeatedly — including several in the *plans* rather than the implementations. Notably:
a satisfiability search walking permutations instead of combinations; a tautological test that
re-derived production logic instead of calling it; a picker that silently offered a control that
could never work; and an account-lockout path.

Ask reviewers a *specific* question about the thing most likely to be silently wrong. Generic
review prompts found generic issues; pointed ones found the real bugs.

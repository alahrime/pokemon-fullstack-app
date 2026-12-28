import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  BASE_ROSTER,
  ROSTER,
  SHOWCASE_ROSTER,
  SPECIES,
  SPECIES_BY_ID,
  UNSIMULATED_IDS,
  displayName,
  type RosterEntry,
} from '../lib/data';
import { compileQuery } from '../lib/query';
import { SearchHelp } from './SearchHelp';
import { HeldOutNote } from './HeldOutNote';
import { Sprite } from './Sprite';
import { TypeIcon } from './TypeBadge';

/**
 * Plain <li> rows, no virtualisation, inside a scroll box — 250 is comfortably
 * within what the DOM handles and deep enough that scrolling replaces
 * re-typing. The old 40 truncated common searches: "shadow" alone matches
 * hundreds.
 */
const RESULT_LIMIT = 250;

/**
 * Windowing constants for the results grid.
 *
 * Results are tiles in a grid whose column count follows the panel's width,
 * so the window is arithmetic over *rows*: every grid row is exactly ROW_PITCH
 * tall (a TILE_H tile and a TILE_GAP below it), and the slice rendered is
 * whole rows times the column count. A tile that grew by a pixel would
 * desynchronise the scrollbar from the list, so the heights are set from these
 * constants rather than left to the stylesheet.
 *
 * OVERSCAN rows are rendered beyond each edge so a fast scroll or a held arrow
 * key does not reach blank space before React re-renders.
 */
export const TILE_H = 128;
export const TILE_GAP = 8;
export const ROW_PITCH = TILE_H + TILE_GAP;
/** Inset of the grid inside its scroll box, on every side. */
export const GRID_PAD = 10;
/** Narrowest a tile may be before the grid drops a column. */
const TILE_MIN_W = 112;
/** The brief: up to ten across. Past that the panel just grows margins. */
const MAX_COLS = 10;
/** Below three across a grid stops being one; tiles shrink instead. */
const MIN_COLS = 3;
/** Ten tiles at their minimum plus gaps and inset, rounded up. */
const PANEL_MAX_W = MAX_COLS * (TILE_MIN_W + 8) + 2 * GRID_PAD + 20;
/** Room kept between the panel and the window's (or clip box's) side edges. */
const PANEL_EDGE_GAP = 12;
/** Four full rows: the default view is a 3–4 × 8–10 board of 24–40 tiles. */
export const LIST_H = GRID_PAD * 2 + ROW_PITCH * 4 - TILE_GAP;
const OVERSCAN = 2;
/** Breathing room between the bottom of the list and the bottom of the window. */
const LIST_EDGE_GAP = 16;
/** A row and a half. Below this the grid stops being usable, so it overhangs instead. */
export const MIN_LIST_H = GRID_PAD + Math.round(ROW_PITCH * 1.5);
/**
 * How long the opening stagger may run before tiles are left still: the
 * longest delay plus the tile animation (--dur-4, 460ms) and a frame of
 * slack. A flat 700ms removed the class while the last row was mid-fade, and
 * it snapped to full opacity (measured: tile 29 at 0.5, tile 36 at 0).
 */
const STAGGER_MS = 14;
const STAGGER_CAP = 36;
const ENTER_MS = STAGGER_CAP * STAGGER_MS + 460 + 60;
const DEBOUNCE_MS = 120;

/**
 * Ranked match over the full ~1100-entry roster.
 *
 * A plain `includes` was fine for 139 curated names but is bad at this size:
 * typing "mar" put "Altamarine"-style substring hits above "Marowak". So hits
 * are scored - exact, then prefix, then word-start, then substring - and a
 * bare number matches the Pokédex entry, which is how people search forms
 * ("105" surfaces both Marowaks side by side).
 */
/** Best rank this species holds in any league; unranked sorts last. */
function bestRankOf(e: RosterEntry): number {
  const r = e.species.leagueRank;
  const ranks = [r.great, r.ultra, r.master].filter((n): n is number => n !== undefined);
  return ranks.length ? Math.min(...ranks) : Number.MAX_SAFE_INTEGER;
}

/**
 * The nearest ancestor that would clip an overlay, if any.
 *
 * Anything other than `visible` on either axis establishes a clip, and CSS
 * computes a non-visible value on one axis to non-visible on the other — so
 * checking one is enough.
 */
function clippingAncestor(from: HTMLElement): HTMLElement | null {
  let n = from.parentElement;
  while (n && n !== document.body) {
    if (getComputedStyle(n).overflowY !== 'visible') return n;
    n = n.parentElement;
  }
  return null;
}

function score(entry: RosterEntry, q: string): number {
  const name = entry.name.toLowerCase();
  if (name === q) return 0;
  if (name.startsWith(q)) return 1;
  // word-start, e.g. "alolan" matching "Marowak (Alolan)"
  if (new RegExp(`\\b${q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(name)) return 2;
  if (name.includes(q)) return 3;
  if (String(entry.species.dex) === q) return 1;
  return -1;
}

/**
 * The name with the typed text marked, when the query reads as a name. A
 * structural query ("water", "@counter", "gen1&!legendary") matches on
 * properties, not on the name, so a stray hit inside one would mark nothing
 * meaningful — those pass through untouched.
 */
function highlight(name: string, query: string) {
  const q = query.trim().toLowerCase();
  if (!q || /[^a-z0-9 .'-]/.test(q)) return name;
  const at = name.toLowerCase().indexOf(q);
  if (at < 0) return name;
  return (
    <>
      {name.slice(0, at)}
      <mark className="search-hit">{name.slice(at, at + q.length)}</mark>
      {name.slice(at + q.length)}
    </>
  );
}

/**
 * The ordered results for a query. Pure, so the Enter handler can run it on
 * the text as typed when the debounce has not caught up yet.
 */
function rankResults(raw: string, pool: RosterEntry[], defaults: RosterEntry[]): RosterEntry[] {
  const q = raw.trim().toLowerCase();
  if (!q) return defaults;
  const term = compileQuery(q, SPECIES);
  if (!term) return defaults;

  // Filter by the query, then order by name relevance where the query reads
  // as a name and by league rank otherwise. A structural query ("water",
  // "@counter") has no meaningful name score, so ranking it by how well the
  // text matched would be noise — what you want there is the best matches
  // first.
  const scored: { e: RosterEntry; s: number; r: number }[] = [];
  for (const e of pool) {
    if (!term(e.species)) continue;
    const nameScore = score(e, q);
    scored.push({ e, s: nameScore >= 0 ? nameScore : 9, r: bestRankOf(e) });
  }
  scored.sort((a, b) => a.s - b.s || a.r - b.r || a.e.species.dex - b.e.species.dex || a.e.name.localeCompare(b.e.name));
  return scored.slice(0, RESULT_LIMIT).map((x) => x.e);
}

/** One result. Memoised: moving the highlight changes two tiles, and typing changes none until the new list is in. */
const SearchTile = memo(function SearchTile({ r, i, optionId, active, query, delay, onPick, onHover }: {
  r: RosterEntry;
  /** Position in the whole result list. */
  i: number;
  optionId: string;
  active: boolean;
  query: string;
  /** Entrance delay, ms. */
  delay: number;
  onPick: (ref: string) => void;
  onHover: (i: number) => void;
}) {
  const rank = bestRankOf(r);
  const [t1, t2 = t1] = r.species.types;
  return (
    <li
      id={optionId}
      role="option"
      aria-selected={active}
      // Named name-first. The tile reads dex and rank before the name,
      // so left to its text a screen reader would open on "#0227".
      aria-label={`${r.name}, ${r.species.types.join(' / ')}${rank !== Number.MAX_SAFE_INTEGER ? `, rank ${rank}` : ''}, #${r.species.dex}`}
      onMouseDown={(e) => {
        e.preventDefault();
        onPick(r.ref);
      }}
      onMouseEnter={() => onHover(i)}
      className={`group/tile search-row search-tile${active ? ' is-active' : ''}${r.shadow ? ' is-shadow' : ''}`}
      // Height is the one value that must agree with the windowing
      // arithmetic, so it comes from the same constant. The stagger
      // runs along the reading order, capped so a long board does not
      // keep you waiting for its last row.
      style={{
        height: TILE_H,
        ['--t1' as string]: `var(--type-${t1}, var(--color-accent))`,
        ['--t2' as string]: `var(--type-${t2}, var(--color-accent))`,
        ['--stagger' as string]: `${delay}ms`,
      }}
    >
      <span className="search-tile-head">
        {/* The Pokédex number, which is what a bare # should mean. */}
        <span className="numeric search-row-dex">{String(r.species.dex).padStart(4, '0')}</span>
        {/* Best rank in any league, labelled so it cannot be read as
            a second dex number. */}
        {rank !== Number.MAX_SAFE_INTEGER && (
          <span className="numeric search-row-rank">
            {/* The label goes first when tiles get narrow; the chip's
                tint still separates it from the dex number. */}
            <i className="@max-[560px]/board:hidden">rk</i>
            {rank}
          </span>
        )}
      </span>
      <span className="search-tile-art">
        <span className="search-tile-halo" aria-hidden />
        <Sprite
          sprite={r.species.sprite}
          dex={r.species.dex}
          size={54}
          shadow={r.shadow}
          className="search-tile-sprite"
        />
      </span>
      {/* Base name, then the form on a line of its own. The form is what
          tells near-identical tiles apart — Gourgeist (Average) from
          (Small), a Shadow from its base — and on one ellipsised line
          it was the first thing cut. The text stays the full name, so
          a search for it still reads as one string. */}
      <span className="search-row-name group-aria-selected/tile:text-ink" title={r.name}>
        {(() => {
          const m = /^(.*?) (\(.+\))$/.exec(r.name);
          if (!m) return <span className="search-row-base">{highlight(r.name, query)}</span>;
          return (
            <>
              <span className="search-row-base">{highlight(m[1], query)}</span>
              <span className="search-row-form"> {highlight(m[2], query)}</span>
            </>
          );
        })()}
      </span>
      {/* Typing is the fastest way to tell near-identical forms apart
          while scanning; icons carry it without stealing name width. */}
      <span className="search-row-meta">
        {r.species.types.map((t, ti) => (
          <span
            key={t}
            // Chips pop on engage, the second a beat after the first.
            className="search-tile-type transition-transform duration-(--dur-2) ease-spring delay-(--chip-delay) group-aria-selected/tile:-translate-y-px group-aria-selected/tile:scale-110 motion-reduce:transition-none motion-reduce:group-aria-selected/tile:translate-none motion-reduce:group-aria-selected/tile:scale-none"
            style={{ ['--type' as string]: `var(--type-${t})`, ['--chip-delay' as string]: `${ti * 40}ms` }}
          >
            <TypeIcon type={t} size={14} />
          </span>
        ))}
      </span>
    </li>
  );
});

export function SpeciesSearch({
  value,
  onChange,
  placeholder = 'Search species…',
  className,
  id,
  style,
  /** Include Shadow variants as their own rows (battle screen picks sides). */
  includeShadow = false,
  includeShowcase = false,
  /**
   * Limit selectable refs. The team builders pass their league's candidate
   * pool: offering Zacian in Great is not a filter preference, it is an answer
   * to a question nobody asked.
   */
  restrictTo,
  /**
   * Start empty and return to empty, rather than showing the current
   * selection.
   *
   * The landing page's search is a starting point, not a readout: arriving
   * home to find "Azumarill" already typed means clearing it before you can
   * search, and it makes the page look like it is mid-task when it is not.
   * The screen remounts on navigation, so going home genuinely resets it.
   *
   * The nav's copy keeps the old behaviour, where showing the current species
   * is the whole point.
   */
  startEmpty = false,
  /**
   * How tall the results list may be, in px.
   *
   * One number, because it drives two things that must agree: the box's own
   * max-height and the arithmetic deciding which rows to render. Set the box
   * taller than the window believes and the rows past it are simply never
   * mounted — blank space at the bottom of a list that says it has 250 results.
   * Callers with room to spare raise it; the add-to-team modal does.
   */
  listHeight = LIST_H,
}: {
  value: string;
  onChange: (ref: string) => void;
  placeholder?: string;
  id: string;
  style?: CSSProperties;
  className?: string;
  includeShadow?: boolean;
  /** Also offer the showcase-only species (Shedinja): the Report and profile favourites, never a team. */
  includeShowcase?: boolean;
  restrictTo?: ReadonlySet<string>;
  startEmpty?: boolean;
  listHeight?: number;
}) {
  const base = useMemo(
    () => [...(includeShadow ? ROSTER : BASE_ROSTER), ...(includeShowcase ? SHOWCASE_ROSTER : [])],
    [includeShadow, includeShowcase],
  );
  const pool = useMemo(
    () => (restrictTo ? base.filter((r) => restrictTo.has(r.ref)) : base),
    [base, restrictTo],
  );
  const selectedName = displayName(value);
  // What the box shows when it is not being edited.
  const resting = startEmpty ? '' : selectedName;
  const [text, setText] = useState(resting);
  const [debounced, setDebounced] = useState(resting);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [helpOpen, setHelpOpen] = useState(false);
  /** Bumped each time the box is opened, to re-draw the blank-query list. */
  const [shuffleKey, setShuffleKey] = useState(0);
  const timerRef = useRef<number | undefined>(undefined);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  /** The field itself — the stable anchor the dropdown is measured against. */
  const wrapRef = useRef<HTMLDivElement>(null);
  const listboxId = `${id}-listbox`;

  useEffect(() => {
    if (!open) setText(resting);
  }, [resting, open]);

  useEffect(() => {
    window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setDebounced(text), DEBOUNCE_MS);
    return () => window.clearTimeout(timerRef.current);
  }, [text]);

  /**
   * What to show before anything is typed.
   *
   * Was pool.slice(0, 40) — the roster is dex-ordered, so opening the box
   * offered Bulbasaur through Wigglytuff and nothing else. Dex number says
   * nothing about whether a species is worth picking.
   *
   * Ordered by best league rank instead, so the list opens on Pokemon that are
   * actually played, best first, with unranked forms after them. Sorted once at
   * module scope rather than per keystroke.
   */
  /**
   * What an empty box offers: a random draw, not the top of the rankings.
   *
   * Sorted by rank it was the same list every time, headed by whatever sits at
   * rank 1 — so the field read as "defaulting to Azumarill" rather than as an
   * invitation to look around. Drawn only from species that have a league rank
   * at all, because a uniform draw over the whole roster is mostly Pokemon
   * nobody can field.
   *
   * Reshuffled per opening rather than per render: a list that reordered while
   * you were reading it would be unusable.
   */
  const defaults = useMemo(() => {
    const ranked = pool.filter((e) => bestRankOf(e) !== Number.MAX_SAFE_INTEGER);
    const from = ranked.length >= RESULT_LIMIT ? ranked : pool;
    // Fisher-Yates over a copy, then take the window.
    const shuffled = from.slice();
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled.slice(0, RESULT_LIMIT);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pool, shuffleKey]);

  const results = useMemo(() => rankResults(debounced, pool, defaults), [debounced, pool, defaults]);
  /**
   * The highlighted index, clamped to what exists. The stored index can run
   * past the list: an arrow pressed during the debounce steps through the old
   * 250-tile draw, and then the query lands with one match. Unclamped, the
   * cursor sat over empty space and Enter did nothing despite a single hit.
   * -1 when there are no results, so nothing reads as active.
   */
  const active = results.length ? Math.min(Math.max(activeIndex, 0), results.length - 1) : -1;

  /**
   * The panel's footprint across the page: how wide it is, where it sits
   * relative to the field, and so how many tiles fit in a row.
   *
   * The field is often narrow (a nav box, one of a pair) while ten tiles want
   * ~1200px, so the panel is not tied to the field's width. It is centred on
   * the field and then clamped inside the window — or inside the nearest
   * clipping ancestor, the add-to-team modal being the case that matters —
   * so it never hangs off either side. Measured in the fit effect below,
   * alongside the vertical fit, from the same anchor.
   */
  const [panel, setPanel] = useState<{ left: number; width: number; cols: number }>(() => ({
    left: 0,
    width: PANEL_MAX_W,
    cols: MAX_COLS,
  }));
  const cols = panel.cols;
  const rowCount = Math.ceil(results.length / cols);

  // Only the rows on screen are rendered. "water" matches 153 species and the
  // board shows forty, so the rest were mounting three images each purely to
  // be scrolled past. Grid rows are a fixed pitch, so the window is arithmetic
  // rather than measurement, and the scrollbar stays honest because the list
  // keeps its full height in padding.
  const [scrollTop, setScrollTop] = useState(0);
  const [boxH, setBoxH] = useState(listHeight);

  /**
   * How much of a new board has been dealt: a row a frame until the visible
   * ones are down, then the overscan once they have finished arriving.
   *
   * Sixty tiles in one commit held the page for as long as a slow phone takes
   * to lay them out, on every opening and every letter typed. The tiles arrive
   * staggered anyway, so spreading the work behind the stagger does not show.
   *
   * Held with the results it belongs to, so the first render of a new list is
   * already back to one row, and cleared on closing so a reopening deals again.
   */
  const [deal, setDeal] = useState<{ of: RosterEntry[]; rows: number } | null>(null);
  const dealtRows = open && deal?.of === results ? deal.rows : 1;
  const rowsInView = Math.max(1, Math.ceil((boxH - GRID_PAD * 2 + TILE_GAP) / ROW_PITCH));
  /**
   * Whether tiles should play their entrance.
   *
   * On for a moment after the box opens or the results change, then off —
   * otherwise every row mounted by scrolling would replay it, and the board
   * would shimmer on every wheel tick. Animation fires on a state change and
   * rests; it never idles.
   */
  const entering = dealtRows !== Infinity;
  useEffect(() => {
    if (!open) {
      setDeal(null);
      return;
    }
    if (dealtRows === Infinity) return;
    if (dealtRows < rowsInView) {
      const id = requestAnimationFrame(() => setDeal({ of: results, rows: dealtRows + 1 }));
      return () => cancelAnimationFrame(id);
    }
    // Counted from the last row down, which is the last to finish.
    const id = window.setTimeout(() => setDeal({ of: results, rows: Infinity }), ENTER_MS);
    return () => window.clearTimeout(id);
  }, [open, results, dealtRows, rowsInView]);

  const firstRow = Math.max(0, Math.floor((scrollTop - GRID_PAD) / ROW_PITCH) - OVERSCAN);
  const fullLastRow = Math.min(rowCount, Math.ceil((scrollTop + listHeight) / ROW_PITCH) + OVERSCAN);
  // Scrolling before the deal is over needs every row it can reach, now.
  const lastRow = scrollTop > 0 ? fullLastRow : Math.min(fullLastRow, dealtRows);
  const first = firstRow * cols;
  const last = Math.min(results.length, lastRow * cols);
  const windowed = results.slice(first, last);

  /**
   * Left/Right drive the board only once Up/Down have taken you into it.
   * Before that they belong to the text — fixing a typo in "azumarlil" must
   * move the caret, not the highlight. Typing hands them back.
   */
  const [onBoard, setOnBoard] = useState(false);

  /**
   * Which held-out species this query was reaching for, if any.
   *
   * The note at the foot of the list exists to explain an absence you actually
   * hit. Rendering it unconditionally — which is what it used to do — meant an
   * exact match on a present species still came with a paragraph about three
   * unrelated ones. Matched the same way the roster is matched, so "mimi",
   * "778" and "Mimikyu" all count.
   */
  const heldOutHits = useMemo(() => {
    const q = debounced.trim().toLowerCase();
    if (!q) return [];
    return [...UNSIMULATED_IDS].filter((id) => {
      const sp = SPECIES_BY_ID.get(id);
      if (!sp) return false;
      return sp.name.toLowerCase().includes(q) || String(sp.dex) === q;
    });
  }, [debounced]);

  // A new query resets the scroll, or the window would open part-way down a
  // list that no longer has those rows. A layout effect, so the reset lands in
  // the same commit as the new rows: as a passive effect it could be deferred
  // past their paint, and a scroll in that gap was undone when it flushed.
  useLayoutEffect(() => {
    setScrollTop(0);
    if (listRef.current) listRef.current.scrollTop = 0;
    // Also on each opening and each redraw. The list remounts at DOM
    // scrollTop 0, but this state kept the old offset, so a board reopened
    // after scrolling rendered rows ~11 onward into a viewport showing row 0:
    // a blank board, with the active option not in the DOM.
  }, [debounced, open, shuffleKey]);

  // Keep the highlighted row in view when arrowing through a long list.
  // Computed from the index rather than found in the DOM: the element may not
  // be rendered yet, which is exactly when it needs scrolling to.
  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    if (active < 0) return;
    const row = Math.floor(active / cols);
    // The first and last rows bring the grid's inset with them, so arrowing
    // to either end shows the edge rather than stopping a few px short.
    const top = row === 0 ? 0 : GRID_PAD + row * ROW_PITCH;
    const bottom = GRID_PAD + row * ROW_PITCH + TILE_H + (row === rowCount - 1 ? GRID_PAD : TILE_GAP);
    let next = el.scrollTop;
    if (top < next) next = top;
    else if (bottom > next + el.clientHeight) next = bottom - el.clientHeight;
    if (next === el.scrollTop) return;
    el.scrollTop = next;
    // Update the window here rather than waiting for the scroll event to come
    // back. Arrowing past the edge moved the box but left the state behind, so
    // the active row scrolled into view without ever being rendered — the
    // listbox reported an active option that was not in the DOM.
    setScrollTop(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, cols]);

  /**
   * The list, fitted to the room actually below it.
   *
   * `listHeight` is a ceiling, not a height. How much of it the box may use
   * depends on where the input sits on the page and how tall the window is,
   * and CSS cannot see the first of those — so a flat 420px box hung 252px
   * below the fold of a 560px-tall window, with twelve of its rows off screen
   * and unreachable. Measured on open, and again while it is open, because a
   * resize or a scroll moves the anchor under it.
   *
   * Never above `listHeight`: the windowing arithmetic renders rows for that
   * ceiling, so a taller box would end in blank space. Never below
   * `MIN_LIST_H` either — a two-row list is worse than one that overhangs.
   */
  const [dropUp, setDropUp] = useState(false);
  useEffect(() => {
    if (!open) return;
    const fit = () => {
      // Measured from the field, not from the list. The list's own top moves
      // when it flips, which would make this chase itself; the field does not.
      const wrap = wrapRef.current;
      if (!wrap) return;
      const r = wrap.getBoundingClientRect();
      // The panel is taller than its list: borders, and the held-out note when
      // a query hits one. Measured rather than assumed, because that note is
      // conditional — unaccounted for, a flipped panel started 31px above the
      // top of the window.
      const list = listRef.current;
      const chrome = list?.parentElement ? list.parentElement.offsetHeight - list.offsetHeight : 0;
      // The window is not always the edge that matters. Inside the add-to-team
      // modal the panel is: fitted to the window instead, the list cleared the
      // bottom of the screen and still sat 64px over the Cancel/Add buttons.
      // The nearest ancestor that clips is the honest boundary, and on a plain
      // page there is none, so this falls back to the viewport.
      const clip = clippingAncestor(wrap);
      const cb = clip ? clip.getBoundingClientRect() : null;
      const floor = Math.min(cb ? cb.bottom : Infinity, window.innerHeight);
      const ceiling = Math.max(cb ? cb.top : 0, 0);
      const below = floor - r.bottom - LIST_EDGE_GAP - chrome;
      const above = r.top - ceiling - LIST_EDGE_GAP - chrome;
      // With the field near the bottom of a short window there is no honest
      // way to show a list underneath it — at 1280x560 the team picker had
      // 63px of room and hung 95px below the fold. Open upward instead, which
      // is what every other combobox does and what the space allows.
      // A board wants rows, not just a sliver: when the full board does not
      // fit below and the room above holds at least one more row of it, open
      // upward. The landing hero sits low enough that downward gave two rows
      // of a four-row board with five hundred px free above it.
      const flip = (below < MIN_LIST_H && above > below) || (below < listHeight && above - below >= ROW_PITCH);
      setDropUp(flip);
      setBoxH(Math.max(MIN_LIST_H, Math.min(listHeight, flip ? above : below)));

      // Across: centred on the field, clamped inside the same boundary.
      const minX = Math.max(cb ? cb.left : 0, 0) + PANEL_EDGE_GAP;
      // The page's own width, not `innerWidth`: a phone widens that to fit whatever overflows, so the panel's
      // first, unfitted render set the size it was then fitted to. (0 in jsdom, which lays nothing out.)
      const maxX = Math.min(cb ? cb.right : Infinity, document.documentElement.clientWidth || window.innerWidth) - PANEL_EDGE_GAP;
      const room = Math.max(0, maxX - minX);
      const width = Math.max(Math.min(PANEL_MAX_W, room), Math.min(r.width, room));
      const centred = r.left + r.width / 2 - width / 2;
      const x = Math.min(Math.max(centred, minX), Math.max(minX, maxX - width));
      // Columns from the width the tiles actually get: the panel less its
      // inset, its border and a scrollbar's worth that may or may not appear.
      const inner = width - GRID_PAD * 2 - 2 - 12;
      const fitCols = Math.floor((inner + TILE_GAP) / (TILE_MIN_W + TILE_GAP));
      const nextCols = Math.min(MAX_COLS, Math.max(MIN_COLS, fitCols));
      const left = Math.round(x - r.left);
      setPanel((p) =>
        p.left === left && p.width === Math.round(width) && p.cols === nextCols
          ? p
          : { left, width: Math.round(width), cols: nextCols },
      );
    };
    fit();
    // Again after the browser has settled. Opening the box can move the field
    // under it — focus scrolls a partly-visible input into view, and the list
    // changes the page's height — and neither of those arrives as a scroll or
    // resize event, so a single measurement at open read a position the field
    // had already left by 70px.
    const raf = requestAnimationFrame(fit);
    window.addEventListener('resize', fit);
    // Capture: the anchor moves when any scroller between it and the page
    // scrolls, not only the page.
    window.addEventListener('scroll', fit, true);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', fit);
      window.removeEventListener('scroll', fit, true);
    };
    // `debounced` and the result count are in here because a new query changes
    // the panel's own chrome — the held-out note appears and disappears — and
    // the field above it can grow or shrink with it.
  }, [open, listHeight, debounced, results.length]);

  const commit = (ref: string) => {
    onChange(ref);
    setOpen(false);
    setText(startEmpty ? '' : displayName(ref));
  };
  // One identity for the life of the box, so a new `onChange` from the caller does not re-render every tile.
  const latestCommit = useRef(commit);
  useLayoutEffect(() => { latestCommit.current = commit; });
  const pick = useCallback((ref: string) => latestCommit.current(ref), []);

  return (
    // `species-search` is the stable hook every variant is styled from, so the
    // field does not depend on whichever class the caller happened to pass.
    <div ref={wrapRef} className={`species-search${className ? ' ' + className : ''}`} style={{ position: 'relative', ...style }}>
      {/* Reticle, rail and a scan pass, all keyed off :focus-within in CSS:
          the field powers up when it is entered, once, and never idles. */}
      <span className="search-fx" aria-hidden />
      <span className="nav-search-glyph" aria-hidden>
        ⌕
      </span>
      <input
        ref={inputRef}
        className="input"
        role="combobox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-autocomplete="list"
        aria-label={placeholder}
        // Only while that option is mounted. A wheel scroll moves the window
        // without moving the highlight, and an id that references nothing
        // leaves a screen reader with no active option at all.
        aria-activedescendant={open && active >= first && active < last ? `${id}-opt-${results[active].ref}` : undefined}
        placeholder={placeholder}
        value={text}
        onFocus={() => {
          setOpen(true);
          setOnBoard(false);
          setActiveIndex(0);
          setShuffleKey((k) => k + 1);
          inputRef.current?.select();
        }}
        onChange={(e) => {
          setText(e.target.value);
          setOpen(true);
          setOnBoard(false);
          setActiveIndex(0);
        }}
        onKeyDown={(e) => {
          // Mid-composition (IME) the keys belong to the input method: Enter
          // confirms a candidate and the arrows move through them.
          if (e.nativeEvent.isComposing) return;
          // A grid, so Up/Down step a whole row. Down from a short last row
          // lands on the final tile rather than doing nothing. Steps start from
          // the clamped index, never from a stale one past the list's end.
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            if (!open) {
              // Reopening after Escape starts at the top, not where it left off.
              setOpen(true);
              setOnBoard(true);
              setActiveIndex(0);
              return;
            }
            if (results.length === 0) return;
            setOnBoard(true);
            setActiveIndex(Math.min(results.length - 1, active + cols));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            if (results.length === 0) return;
            setOnBoard(true);
            setActiveIndex(active - cols >= 0 ? active - cols : 0);
          } else if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && open && onBoard && results.length > 0) {
            e.preventDefault();
            const step = e.key === 'ArrowRight' ? 1 : -1;
            setActiveIndex(Math.min(results.length - 1, Math.max(0, active + step)));
          } else if (e.key === 'Enter') {
            e.preventDefault();
            if (!open) return;
            // The board can lag the text by the debounce. Enter on a query
            // typed or pasted in the last 120ms used to commit the first tile
            // of the *previous* list — a random species — so rank what was
            // actually typed, and take its best match.
            if (text !== debounced) {
              const fresh = rankResults(text, pool, defaults);
              if (fresh[0]) commit(fresh[0].ref);
              return;
            }
            if (active >= 0) commit(results[active].ref);
          } else if (e.key === 'Escape') {
            // Escape dismisses the list first. Left to propagate it also reached the Escape listener of a dialog
            // around the box and closed the whole dialog, build and all, while the list was still up.
            if (open) e.stopPropagation();
            setOpen(false);
            setText(resting);
          }
        }}
        onBlur={() => {
          setOpen(false);
          setText(resting);
        }}
      />
      {/* One positioned panel holding the list and the held-out note. The note
          used to sit outside it in normal flow, which put it directly under the
          input and *above* the absolutely-positioned list — reading as a header
          rather than a footnote. Inside the panel it sits at the foot of the
          surface it annotates. */}
      {/* Opens for results, and *also* for a query that found nothing — an
          empty box that simply vanishes leaves you unable to tell a typo from
          a species we hold out. That was the real defect behind the stray
          note: it lived inside a panel gated on `results.length > 0`, so
          searching Mimikyu returned nothing, closed the panel, and took the
          one explanation that mattered with it. The note could only ever
          appear alongside results it had nothing to do with. */}
      {open && (results.length > 0 || debounced.trim().length > 0) && (
        // A press anywhere on the panel (its scrollbar, the padding between rows, the empty-result note) must not
        // blur the input: blur closes the list, which dropped it under the cursor before a pick was made.
        <div
          // A named container: tiles and the status strip adapt to the board's own
          // width, which is what they live in, rather than to the window's — the
          // add-to-team modal is a narrow board inside a wide window.
          // (Kept apart from the interpolation: glued to `${…}` the class is not
          // a token Tailwind's scanner recognises, and silently never generates.)
          className={`search-dropdown @container/board ${dropUp ? 'is-up' : ''}`.trim()}
          onMouseDown={(e) => e.preventDefault()}
          // Its own width and offset, not the field's: see `panel` above.
          style={{ left: panel.left, width: panel.width, right: 'auto' }}
        >
        {/* A readout of what the board is: how many matched, or that an empty
            box is a random draw. Keyboard hints ride on the right (hidden on
            touch, where there are no keys). Its height is panel chrome, which
            the fit above measures rather than assumes. */}
        <div className="search-status" aria-hidden>
          <span className="search-status-count numeric">
            <span className="search-status-led" />
            {debounced.trim() ? (
              <>
                <b>{results.length}</b>
                {results.length === RESULT_LIMIT ? '+' : ''} {results.length === 1 ? 'match' : 'matches'}
              </>
            ) : (
              <>random draw · <b>{results.length}</b></>
            )}
            <span className="search-status-grid @max-[520px]/board:hidden">
              {cols}×{Math.max(1, Math.min(rowCount, Math.floor((boxH - GRID_PAD + TILE_GAP) / ROW_PITCH)))} view
            </span>
          </span>
          <span className="search-status-keys @max-[640px]/board:hidden">
            <kbd>↑↓</kbd>
            <kbd>←→</kbd> move <kbd>↵</kbd> pick <kbd>esc</kbd> close
          </span>
        </div>
        {/* The scroll box is this wrapper, not the list. Padding on the list
            would sit outside its own max-height and the box would grow to the
            full height of every row instead of clipping at `listHeight`. */}
        <div
          ref={listRef}
          onScroll={(e) => setScrollTop((e.target as HTMLDivElement).scrollTop)}
          className="search-scroll"
          style={{ maxHeight: boxH, overflowY: 'auto' }}
        >
        {/* One highlight that glides between tiles instead of a background
            switched off one tile and on to the next. Placed from the index by
            the same pitch arithmetic as the windowing, so it is right for
            tiles not yet rendered too; its width is a share of the row in CSS,
            so the column step is a multiple of its own width plus the gap. */}
        {results.length > 0 && (
          <span
            className="search-cursor"
            aria-hidden
            style={{
              height: TILE_H,
              ['--cols' as string]: cols,
              transform: `translate(calc(${Math.max(active, 0) % cols} * (100% + ${TILE_GAP}px)), ${
                GRID_PAD + Math.floor(Math.max(active, 0) / cols) * ROW_PITCH
              }px)`,
            }}
          />
        )}
        {/* One sweep across the board each time the result set changes. */}
        <span key={`${debounced}|${shuffleKey}`} className="search-sweep" aria-hidden />
        <ul
          id={listboxId}
          role="listbox"
          className={`search-listbox search-grid${entering ? ' is-entering' : ''}`}
          // The rows not rendered still occupy their space, so the scrollbar
          // and scroll position match the full result set. The trailing gap
          // of the last row stands in for part of the bottom inset.
          style={{
            ['--cols' as string]: cols,
            gridAutoRows: ROW_PITCH,
            columnGap: TILE_GAP,
            paddingTop: GRID_PAD + firstRow * ROW_PITCH,
            paddingBottom: GRID_PAD - TILE_GAP + Math.max(0, rowCount - lastRow) * ROW_PITCH,
            paddingLeft: GRID_PAD,
            paddingRight: GRID_PAD,
          }}
        >
          {windowed.map((r, wi) => (
            <SearchTile
              key={r.ref}
              r={r}
              i={first + wi}
              optionId={`${id}-opt-${r.ref}`}
              active={first + wi === active}
              query={debounced}
              // By place in the list, not in the window, so scrolling does not change it and re-render the tile.
              delay={Math.min(first + wi, STAGGER_CAP) * STAGGER_MS}
              onPick={pick}
              onHover={setActiveIndex}
            />
          ))}
        </ul>
        </div>
        {/* Nothing matched. Say so, and name the species we hold out if that
            is what was being reached for — those are different problems and
            silence looked identical for both. */}
        {results.length === 0 && (
          <p className="search-empty">
            No match for <strong>{debounced.trim()}</strong>
            {heldOutHits.length === 0 && (
              <span className="search-empty-hint">
                Try a type, a generation, or a move — <code>water</code>, <code>gen1</code>,{' '}
                <code>@counter</code>
              </span>
            )}
          </p>
        )}
        {/* Only when the query was actually reaching for a held-out species. */}
        {heldOutHits.length > 0 && <HeldOutNote only={heldOutHits} />}
        </div>
      )}
      <button
        type="button"
        className="search-help-btn"
        aria-label="Search syntax"
        aria-expanded={helpOpen}
        title="Search syntax"
        onClick={() => {
          setHelpOpen((v) => !v);
          setOpen(false);
        }}
      >
        ?
      </button>
      <SearchHelp open={helpOpen} onClose={() => setHelpOpen(false)} />
    </div>
  );
}

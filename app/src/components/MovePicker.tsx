import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { isPokemonType, typeIconUrl, moveTypeStyle } from '../lib/pokemonTypes';
import type { ChargeMove, FastMove } from '../lib/types';

type Move = FastMove | ChargeMove;

/** Widest the overlay grows: four ~170px tiles and the board's inset. */
export const PANEL_MAX_W = 720;
/** Kept clear between the panel and the window (or clipping card) edge. */
const PANEL_EDGE_GAP = 8;
/**
 * Long enough for the staggered entrance to finish; then it is idle. Derived
 * from the longest stagger and the tile animation's own duration (--dur-4,
 * 460ms) with a frame of slack: a flat 700ms cut the last tiles' entrance
 * short and they snapped in.
 */
const STAGGER_MS = 16;
const STAGGER_CAP = 24;
const ENTER_MS = STAGGER_CAP * STAGGER_MS + 460 + 60;

const isFast = (m: Move): m is FastMove => 'energyGain' in m;

/**
 * Column count of a CSS grid, read from its resolved track list.
 *
 * The columns are chosen by container queries on the panel, not by JS, so the
 * keyboard asks the browser how many there are rather than repeating the
 * breakpoints. Resolved tracks are lengths ("172px 172px 172px"); anything
 * else (no layout, as in jsdom) counts as a single column, which keeps
 * Up/Down meaningful as a one-dimensional list.
 */
export function gridColumns(el: Element | null): number {
  if (!el) return 1;
  const tracks = getComputedStyle(el).gridTemplateColumns.trim().split(/\s+/);
  return tracks.length > 0 && tracks.every((t) => /^\d+(\.\d+)?px$/.test(t)) ? tracks.length : 1;
}

/** Nearest ancestor that clips horizontally: the honest right/left boundary. */
function clippingAncestor(from: HTMLElement): HTMLElement | null {
  let n = from.parentElement;
  while (n && n !== document.body) {
    if (getComputedStyle(n).overflowX !== 'visible') return n;
    n = n.parentElement;
  }
  return null;
}

/**
 * Searchable move list, rendered over the panel rather than inside it.
 *
 * Filters on name and type, so "fire" finds every Fire move and "punch" every
 * punching one. Results are a board of tiles whose column count follows the
 * panel's own width (container queries); the panel is sized from the room
 * around the picker, not from the column it sits in, so a half-width moves
 * column still gets a four-across board on a desktop.
 *
 * Keyboard: the field keeps focus throughout. Down enters the board (then
 * steps a row), Up steps a row and leaves the board from the top row,
 * Left/Right step one tile only once the board is entered — before that they
 * still move the caret in the text — and Enter picks the tile under the
 * cursor (or the only match). Escape closes.
 */
export function MovePicker({
  count,
  moves,
  isActive,
  onPick,
}: {
  count: number;
  moves: Move[];
  isActive: (m: Move) => boolean;
  onPick: (m: Move) => void;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  /** Tile under the cursor (keyboard or pointer); -1 for none. */
  const [cursor, setCursor] = useState(-1);
  /** Whether the keyboard has entered the board, so Left/Right step tiles. */
  const [onBoard, setOnBoard] = useState(false);
  const [entering, setEntering] = useState(false);
  const [place, setPlace] = useState<{ left: number; width: number } | null>(null);
  const [frame, setFrame] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const grid = useRef<HTMLUListElement>(null);
  /** Set by a key press so only keyboard moves scroll the cursor into view. */
  const byKey = useRef(false);
  /** The trigger, which takes focus back when Escape closes the panel. */
  const trigger = useRef<HTMLButtonElement>(null);
  const uid = useId();

  useEffect(() => {
    if (!open) return;
    // Escape closes, and hands focus back to the trigger: the focused filter
    // unmounts with the panel, which otherwise dropped focus to <body> and a
    // keyboard user had to tab in again from the top of the page.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.isComposing) return;
      setOpen(false);
      trigger.current?.focus();
    };
    const onDown = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    const t = window.setTimeout(() => document.addEventListener('mousedown', onDown), 0);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onDown);
      window.clearTimeout(t);
    };
  }, [open]);

  // A fresh board each opening: no cursor, entrance armed, then idle.
  useEffect(() => {
    if (!open) return;
    setCursor(-1);
    setOnBoard(false);
    setEntering(true);
    const t = window.setTimeout(() => setEntering(false), ENTER_MS);
    return () => window.clearTimeout(t);
  }, [open]);

  // Across: as wide as the room allows up to PANEL_MAX_W, never narrower than
  // the picker, starting at the picker's left edge and shifted left only as
  // far as it must to stay inside the window (or a clipping card).
  useLayoutEffect(() => {
    if (!open) return;
    const fit = () => {
      const el = box.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const clip = clippingAncestor(el);
      const cb = clip ? clip.getBoundingClientRect() : null;
      const docW = document.documentElement.clientWidth || window.innerWidth;
      const minX = Math.max(cb ? cb.left : 0, 0) + PANEL_EDGE_GAP;
      const maxX = Math.min(cb ? cb.right : Infinity, docW) - PANEL_EDGE_GAP;
      const room = Math.max(0, maxX - minX);
      const width = Math.round(Math.min(room, Math.max(r.width, PANEL_MAX_W)));
      const x = Math.min(Math.max(r.left, minX), Math.max(minX, maxX - width));
      const left = Math.round(x - r.left);
      setPlace((p) => (p && p.left === left && p.width === width ? p : { left, width }));
    };
    fit();
    const raf = requestAnimationFrame(fit);
    window.addEventListener('resize', fit);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', fit);
    };
  }, [open]);

  const needle = q.trim().toLowerCase();
  const shown = needle
    ? moves.filter((m) => m.name.toLowerCase().includes(needle) || m.type?.toLowerCase().includes(needle))
    : moves;
  const picked = moves.filter(isActive).length;
  const live = cursor >= 0 && cursor < shown.length ? cursor : -1;
  const optId = (m: Move) => `${uid}-mv-${m.id}`;

  // The gliding frame follows the engaged tile's own box, so it is exact at
  // every column count the container queries pick, and keyboard moves bring
  // the tile into view.
  useLayoutEffect(() => {
    if (live < 0) return setFrame(null);
    const el = grid.current?.children[live]?.firstElementChild as HTMLElement | null | undefined;
    if (!el) return setFrame(null);
    setFrame({ x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight });
    if (byKey.current) el.scrollIntoView?.({ block: 'nearest' });
    byKey.current = false;
  }, [live, place, q]);

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    // Mid-composition the keys belong to the input method.
    if (e.nativeEvent.isComposing) return;
    const cols = gridColumns(grid.current);
    const last = shown.length - 1;
    if (e.key === 'ArrowDown') {
      if (last < 0) return;
      e.preventDefault();
      byKey.current = true;
      setOnBoard(true);
      // Entering lands on the first tile; after that Down steps a row, and from
      // a short last row lands on the final tile rather than doing nothing.
      setCursor((i) => (!onBoard || i < 0 ? 0 : Math.min(last, i + cols)));
    } else if (e.key === 'ArrowUp') {
      if (!onBoard) return;
      e.preventDefault();
      byKey.current = true;
      if (live - cols < 0) {
        // Up from the top row hands the keys back to the text.
        setOnBoard(false);
        setCursor(-1);
      } else setCursor(live - cols);
    } else if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && onBoard && last >= 0) {
      e.preventDefault();
      byKey.current = true;
      const step = e.key === 'ArrowRight' ? 1 : -1;
      setCursor((i) => Math.min(last, Math.max(0, i + step)));
    } else if (e.key === 'Enter') {
      const m = live >= 0 ? shown[live] : shown.length === 1 ? shown[0] : undefined;
      if (m) {
        e.preventDefault();
        onPick(m);
      }
    }
  };

  const panelStyle: CSSProperties | undefined = place ? { left: place.left, width: place.width, right: 'auto' } : undefined;

  return (
    <div className="move-picker" ref={box}>
      <button
        ref={trigger}
        type="button"
        className="move-picker-btn"
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((v) => !v)}
      >
        <span>{open ? 'Close' : `Browse all ${count}`}</span>
        <span aria-hidden className="transition-[rotate] duration-(--dur-2) ease-out in-aria-expanded:rotate-180">
          ▾
        </span>
      </button>

      {open && (
        <div
          className="move-picker-panel @container/mp flex flex-col transition-[opacity,translate] duration-(--dur-3) ease-out starting:-translate-y-1.5 starting:opacity-0 motion-reduce:transition-none"
          role="dialog"
          aria-label="Choose a move"
          style={panelStyle}
          // Presses on the board must not take focus from the field, which owns
          // the keyboard; a press in the field itself still places the caret.
          onMouseDown={(e) => {
            if (!(e.target instanceof HTMLInputElement)) e.preventDefault();
          }}
        >
          <div className="move-picker-field relative [--rail:0] has-[input:focus]:[--rail:1]">
            <input
              className="input move-picker-input"
              autoFocus
              role="combobox"
              aria-expanded
              aria-controls={`${uid}-list`}
              aria-autocomplete="list"
              aria-activedescendant={live >= 0 ? optId(shown[live]) : undefined}
              value={q}
              placeholder="Filter by name or type…"
              onChange={(e) => {
                setQ(e.target.value);
                setCursor(-1);
                setOnBoard(false);
              }}
              onKeyDown={onKeyDown}
            />
          </div>

          {/* What the board is, and the keys that drive it (not on touch). */}
          <div className="move-picker-status" aria-hidden>
            <span className="inline-flex items-center gap-1.5 numeric">
              <span className="move-picker-led" />
              {needle ? (
                <>
                  <b>{shown.length}</b> of {count} moves
                </>
              ) : (
                <>
                  full movepool · <b>{count}</b>
                </>
              )}
              {picked > 0 && (
                <span className="move-picker-status-sub">
                  <b>{picked}</b> equipped
                </span>
              )}
            </span>
            <span className="move-picker-keys inline-flex items-center gap-1 @max-md/mp:hidden [@media(hover:none)]:hidden">
              <kbd>↑↓</kbd>
              <kbd>←→</kbd> move <kbd>↵</kbd> pick <kbd>esc</kbd> close
            </span>
          </div>

          <div className="move-picker-scroll relative max-h-[min(20rem,55vh)] overflow-y-auto overscroll-contain">
            {shown.length > 0 && (
              <span
                className="move-picker-cursor"
                aria-hidden
                data-state={frame ? 'on' : 'off'}
                style={{
                  ...moveTypeStyle(live >= 0 ? shown[live].type ?? '' : ''),
                  width: frame?.w ?? 0,
                  height: frame?.h ?? 0,
                  translate: frame ? `${frame.x}px ${frame.y}px` : undefined,
                }}
              />
            )}
            <ul
              ref={grid}
              id={`${uid}-list`}
              role="listbox"
              aria-label="Moves"
              aria-multiselectable={moves.some((m) => !isFast(m)) || undefined}
              data-state={entering ? 'opening' : 'idle'}
              className="move-picker-grid group/grid relative z-1 m-0 grid list-none grid-cols-1 gap-2 p-2.5 @3xs/mp:grid-cols-2 @lg/mp:grid-cols-3 @2xl/mp:grid-cols-4"
            >
              {shown.map((m, i) => {
                const on = isActive(m);
                const fast = isFast(m);
                return (
                  <li key={m.id} role="presentation" className="min-w-0">
                    <button
                      type="button"
                      tabIndex={-1}
                      id={optId(m)}
                      role="option"
                      aria-selected={on}
                      data-cursor={i === live}
                      className={`move-picker-row move-picker-tile group chamfer-9 grid h-16 w-full grid-rows-[auto_auto] content-center gap-2 px-2.5 text-left transition-[translate,scale,background-color,box-shadow] duration-(--dur-2) ease-out motion-safe:data-[cursor=true]:-translate-y-0.5 motion-safe:active:scale-[0.98] motion-reduce:transition-none ${on ? 'is-active' : ''}`}
                      style={{ ...moveTypeStyle(m.type ?? ''), ['--stagger' as string]: `${Math.min(i, STAGGER_CAP) * STAGGER_MS}ms` }}
                      onMouseEnter={() => setCursor(i)}
                      onClick={() => onPick(m)}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="move-picker-glyph grid size-5 flex-none place-items-center chamfer-4">
                          {isPokemonType(m.type) && <img src={typeIconUrl(m.type)} alt="" width={13} height={13} />}
                        </span>
                        <span className="move-picker-name min-w-0 flex-1 truncate">{m.name}</span>
                        <span
                          aria-hidden
                          className={`move-picker-mark flex-none chamfer-2 ${fast ? 'is-radio' : 'is-check'}`}
                        />
                      </span>
                      <span className="move-picker-stats flex items-center gap-2.5 numeric">
                        <span>
                          <i>pwr</i>
                          <b className="move-picker-stat">{m.power}</b>
                        </span>
                        {fast ? (
                          <>
                            <span>
                              <i>nrg</i>+{m.energyGain}
                            </span>
                            <span>
                              <i>turns</i>
                              {m.turns}
                            </span>
                          </>
                        ) : (
                          <span>
                            <i>nrg</i>
                            {m.energy}
                          </span>
                        )}
                        {m.stab > 1 && <span className="move-picker-stab ml-auto">STAB</span>}
                      </span>
                    </button>
                  </li>
                );
              })}
              {!shown.length && (
                <li role="presentation" className="move-picker-empty col-span-full">
                  No move matches “{q}”.
                </li>
              )}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}

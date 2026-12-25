import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { displayName, parseRef, speciesOf } from '../../lib/data';
import { hasPair, pairRatings, ratingAt, type ShieldView } from '../../lib/meta';
import { toneOf, type Tone } from '../../lib/matchupMatrix';
import type { LeagueId } from '../../lib/types';
import { Sprite } from '../Sprite';

const LEGEND: [Tone, string][] = [['rout', 'Loses big'], ['lose', 'Loses'], ['close', 'Close'], ['win', 'Wins'], ['crush', 'Wins big']];
const NAMES_W = 168;

/**
 * The cell size that fits `n` across `width`, and the headers that go with it.
 *
 * Rows keep their names while they are tall enough to read. Under that the
 * headers are sprites alone, and once a cell is narrower than a sprite they
 * stagger over `tiers` lines so that every one stays 20px. Only when a cell
 * would be too small to point at does the grid scroll instead of shrinking.
 */
export function fitMatrix(width: number, n: number, touch: boolean) {
  const named = (width - NAMES_W) / n;
  if (named >= 16) return { cell: Math.min(56, named), sprite: Math.min(34, Math.floor(named) - 2), tiers: 1, head: NAMES_W };
  for (let tiers = 1; ; tiers++) {
    const head = tiers * 20 + 6;
    // Fourteen spare, seven a side: the last column's sprite is wider than its cell.
    const cell = Math.min(24, Math.max(touch ? 20 : 6, (width - head - 14) / n));
    if (cell * tiers >= 20) return { cell, sprite: 20, tiers, head };
  }
}
type Fit = ReturnType<typeof fitMatrix>;

/** Memoised apart from the cursor, so moving over the cells re-renders none of up to 400 sprites. */
const Heads = memo(function Heads({ refs, fit, axis, onOpen }: { refs: readonly string[]; fit: Fit; axis: 'row' | 'col'; onOpen: (ref: string) => void }) {
  const { cell, sprite, tiers, head } = fit;
  const named = axis === 'row' && head === NAMES_W;
  const deep = named ? NAMES_W : tiers * sprite + 6;
  const long = refs.length * cell;
  return (
    <div className={`mm-heads is-${axis}`} style={axis === 'row' ? { width: deep, height: long } : { width: long, height: deep }}>
      {refs.map((r, i) => {
        const sp = speciesOf(r)!;
        const along = (i + 0.5) * cell - sprite / 2;
        // Tier 0 sits against the cells, and later ones step away from them.
        const away = 4 + (i % tiers) * sprite;
        const at: CSSProperties = named ? { top: along, left: 0, width: deep } : axis === 'row' ? { top: along, right: away } : { left: along, bottom: away };
        return (
          // Out of the tab order: the grid itself is one stop, and Enter there opens the row.
          <button key={r} type="button" tabIndex={-1} className="mm-head" style={at} title={`#${i + 1} ${displayName(r)}`} aria-label={displayName(r)} onClick={() => onOpen(r)}>
            <Sprite sprite={sp.sprite} dex={sp.dex} size={sprite} shadow={parseRef(r).shadow} />
            {named && <span className="mm-rowname">{displayName(r)}</span>}
          </button>
        );
      })}
    </div>
  );
});

/**
 * The head of the meta against itself: rows attack, columns defend, each cell
 * the row's rating at the chosen shield view.
 *
 * The cells are one canvas, since 200 Pokémon make 40,000 of them. The cursor
 * is a single element laid over it, which carries the matchup tooltip.
 */
export function MetaMatrix({
  league,
  refs,
  shields,
  done,
  onOpen,
}: {
  league: LeagueId;
  refs: readonly string[];
  shields: ShieldView;
  /** Cells simulated so far; a change re-reads the cache. */
  done: number;
  onOpen: (ref: string) => void;
}) {
  const n = refs.length;
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [width, setWidth] = useState(0);
  const [cursor, setCursor] = useState<[number, number] | null>(null);
  const cur = cursor && cursor[0] < n && cursor[1] < n ? cursor : null;

  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const read = () => setWidth(el.clientWidth);
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const fit = useMemo(() => fitMatrix(width || 1100, n, typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches), [width, n]);
  const { cell } = fit;
  const side = n * cell;

  useEffect(() => {
    const cv = canvas.current;
    const cx = cv?.getContext('2d');
    if (!cv || !cx) return;
    // Phones cap a canvas at about 16 million pixels, so a big grid gives up some sharpness.
    const k = Math.min(window.devicePixelRatio || 1, 4000 / side);
    cv.width = cv.height = Math.round(side * k);
    const css = getComputedStyle(cv);
    const fill = Object.fromEntries(LEGEND.map(([t]) => [t, css.getPropertyValue(`--mt-${t}`).trim()]));
    const gap = cell >= 16 ? 2 * k : cell >= 10 ? k : 0;
    const values = cell >= 26;
    cx.font = `600 ${Math.min(14, cell * 0.32) * k}px ${css.fontFamily}`;
    cx.textAlign = 'center';
    cx.textBaseline = 'middle';
    // Snapped to whole pixels, so fractional cells leave no seams between them.
    const edge = (i: number) => Math.round(i * cell * k);
    const put = (r: number, c: number, v: number) => {
      const t = toneOf(v);
      const x = edge(c);
      const y = edge(r);
      cx.fillStyle = fill[t];
      cx.fillRect(x, y, edge(c + 1) - x - gap, edge(r + 1) - y - gap);
      if (!values) return;
      cx.fillStyle = t === 'rout' || t === 'crush' ? '#fff' : '#0b0e14';
      cx.fillText(String(v), (x + edge(c + 1) - gap) / 2, (y + edge(r + 1) - gap) / 2);
    };
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (!hasPair(league, refs[i], refs[j])) continue;
        put(i, j, ratingAt(pairRatings(league, refs[i], refs[j]), shields));
        put(j, i, ratingAt(pairRatings(league, refs[j], refs[i]), shields));
      }
    }
  }, [league, refs, shields, done, n, cell, side]);

  const point = (e: PointerEvent) => {
    const box = canvas.current!.getBoundingClientRect();
    const at = (v: number) => Math.min(n - 1, Math.max(0, Math.floor(v / cell)));
    const r = at(e.clientY - box.top);
    const c = at(e.clientX - box.left);
    setCursor((p) => (p && p[0] === r && p[1] === c ? p : [r, c]));
  };
  const key = (e: KeyboardEvent) => {
    const [r, c] = cur ?? [0, 0];
    const step = ({ ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] } as Record<string, [number, number]>)[e.key];
    if (step) {
      e.preventDefault();
      setCursor(cur ? [Math.min(n - 1, Math.max(0, r + step[0])), Math.min(n - 1, Math.max(0, c + step[1]))] : [0, 0]);
    } else if (e.key === 'Enter' && cur) onOpen(refs[r]);
  };
  const spot = useRef<HTMLSpanElement>(null);
  const byKey = useRef(false);
  useEffect(() => {
    if (byKey.current) spot.current?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [cursor]);

  const [a, b] = cur ? [refs[cur[0]], refs[cur[1]]] : [];
  const rs = a && b && a !== b && hasPair(league, a, b) ? pairRatings(league, a, b) : null;
  return (
    <div className="mm" ref={wrap}>
      <div className="mm-scroll">
        <div className="mm-grid">
          <span className="mm-corner hud-label" aria-hidden="true">{fit.head === NAMES_W && 'vs'}</span>
          <Heads refs={refs} fit={fit} axis="col" onOpen={onOpen} />
          <Heads refs={refs} fit={fit} axis="row" onOpen={onOpen} />
          <div
            className="mm-stage"
            style={{ width: side, height: side }}
            tabIndex={0}
            role="application"
            aria-label={`Matchup matrix, top ${n} against each other. Arrow keys move between cells; Enter opens the row's Pokémon.`}
            onPointerMove={(e) => { byKey.current = false; point(e); }}
            onPointerDown={(e) => { byKey.current = false; point(e); }}
            onPointerLeave={(e) => { if (e.pointerType === 'mouse') setCursor(null); }}
            onKeyDown={(e) => { byKey.current = true; key(e); }}
          >
            <canvas ref={canvas} style={{ width: side, height: side }} />
            {cur && (
              <>
                <span className="mm-line" style={{ top: cur[0] * cell, height: cell, left: 0, right: 0 }} />
                <span className="mm-line" style={{ left: cur[1] * cell, width: cell, top: 0, bottom: 0 }} />
                <span
                  ref={spot}
                  key={`${a}|${b}`}
                  className="mm-spot"
                  style={{ top: cur[0] * cell, left: cur[1] * cell, width: cell, height: cell }}
                  data-tip={rs ? `match|${a}|${b}|named` : undefined}
                />
              </>
            )}
          </div>
        </div>
      </div>
      {/* Stuck to the foot of the window, so it is in view wherever the cursor is on a tall grid. */}
      <div className="mm-readout" aria-live="polite">
        {rs ? (
          <>
            <b>{displayName(a!)}</b>
            <span className={`mm-chip is-${toneOf(ratingAt(rs, shields))} numeric`}>{ratingAt(rs, shields)}</span>
            <span className="text-muted">vs</span>
            <b>{displayName(b!)}</b>
            <span className="numeric text-muted">· 0S {rs[0]} · 1S {rs[1]} · 2S {rs[2]}</span>
          </>
        ) : (
          <>
            <span className="text-muted">Rows attack, columns defend.</span>
            {LEGEND.map(([t, label]) => <span key={t} className={`mm-chip is-${t}`}>{label}</span>)}
          </>
        )}
      </div>
    </div>
  );
}

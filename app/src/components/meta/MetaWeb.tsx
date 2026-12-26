import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { displayName, speciesOf, spriteFallbackUrl, spriteUrl } from '../../lib/data';
import { hasPair, pairRatings, ratingAt, type ShieldView } from '../../lib/meta';
import type { LeagueId } from '../../lib/types';
import { useShiny } from '../../state/ThemeContext';
import { askRemove } from './WebConsole';

const RING = 272;

/**
 * Where `n` nodes go. Up to 32 share one ring; past that they stagger outward
 * over as many as four, still clockwise in rank order, so sprites stay large
 * enough to recognise and the middle stays clear for the chords.
 */
export function layoutWeb(n: number) {
  const rings = n > 120 ? 4 : n > 72 ? 3 : n > 32 ? 2 : 1;
  const node = Math.min(22, (Math.PI * RING) / Math.ceil(n / rings) - 4);
  // A rank label fits under each node on one or two rings; beyond that the centre names whatever is pointed at.
  const labels = rings < 3;
  const gap = node * 2 + (labels ? 14 : 5);
  // Whole turns of the stagger, or the last node would land against #1 on the same ring.
  const slots = Math.ceil(n / rings) * rings;
  const c = RING + (rings - 1) * gap + node + 24;
  const at = Array.from({ length: n }, (_, i): [number, number] => {
    const a = -Math.PI / 2 + (i * Math.PI * 2) / slots;
    const rad = RING + (i % rings) * gap;
    return [c + Math.cos(a) * rad, c + Math.sin(a) * rad];
  });
  return { rings, node, gap, c, at, labels };
}

interface Edge {
  from: string;
  to: string;
  /** How far past a draw, 0..500. */
  margin: number;
  kind: 'win' | 'loss' | 'counter';
}

/** A sprite inside the SVG, falling back to the dex-numbered image the way `Sprite` does. */
function NodeImage({ sprite, dex, shiny, r }: { sprite: string; dex: number; shiny: boolean; r: number }) {
  const [fallback, setFallback] = useState(false);
  return (
    <image
      href={fallback ? spriteFallbackUrl(dex, shiny) : spriteUrl(sprite, shiny)}
      x={-r} y={-r} width={r * 2} height={r * 2}
      clipPath="url(#mw-clip)"
      onError={() => setFallback(true)}
    />
  );
}

/**
 * The meta as a web of counters.
 *
 * Its members sit on a ring in rank order, the highest at the top. At rest
 * each Pokémon is joined to the one that beats it hardest, so the picture is
 * the format's counter structure: who answers whom, and which few names most
 * of the arrows point back to. Point at a node and the ring re-wires around it
 * — green to everything it beats, red to everything that beats it, line weight
 * by margin — and carries a button to take it out (Delete, from the keyboard).
 */
export function MetaWeb({
  league,
  refs,
  shields,
  done,
  onOpen,
  rank,
  fresh,
  leaving,
  onRemove,
}: {
  league: LeagueId;
  refs: readonly string[];
  shields: ShieldView;
  done: number;
  onOpen: (ref: string) => void;
  /** Overall rank by ref; a pick from off the ranking has none. */
  rank: ReadonlyMap<string, number>;
  /** Just added: locks on once. */
  fresh: string | null;
  /** On its way out: dissolves. */
  leaving: string | null;
  onRemove: (ref: string) => void;
}) {
  const shiny = useShiny();
  const [focused, setFocus] = useState<string | null>(null);
  // Shrinking the field can drop the one in focus.
  const focus = focused && refs.includes(focused) ? focused : null;
  const nodes = useRef<(SVGGElement | null)[]>([]);
  const { rings, node, gap, c, at: spots, labels } = useMemo(() => layoutWeb(refs.length), [refs.length]);
  const pos = useMemo(() => new Map(refs.map((r, i) => [r, spots[i]])), [refs, spots]);

  const edges = useMemo((): Edge[] => {
    void done;
    const at = (a: string, b: string) => (hasPair(league, a, b) ? ratingAt(pairRatings(league, a, b), shields) : null);
    if (focus) {
      return refs
        .filter((r) => r !== focus)
        .flatMap((r): Edge[] => {
          const v = at(focus, r);
          if (v === null || v === 500) return [];
          return v > 500
            ? [{ from: focus, to: r, margin: v - 500, kind: 'win' }]
            : [{ from: r, to: focus, margin: 500 - v, kind: 'loss' }];
        });
    }
    return refs.flatMap((r): Edge[] => {
      let worst: string | null = null;
      let low = 500;
      for (const o of refs) {
        if (o === r) continue;
        const v = at(r, o);
        if (v !== null && v < low) { low = v; worst = o; }
      }
      return worst ? [{ from: worst, to: r, margin: 500 - low, kind: 'counter' }] : [];
    });
  }, [focus, refs, league, shields, done]);

  const counts = useMemo(() => {
    if (!focus) return null;
    return { wins: edges.filter((e) => e.kind === 'win').length, losses: edges.filter((e) => e.kind === 'loss').length };
  }, [edges, focus]);

  // Deleted from the keyboard: the next node round takes the focus.
  const gone = useRef<{ ref: string; at: number } | null>(null);
  useLayoutEffect(() => {
    if (!gone.current || refs.includes(gone.current.ref)) return;
    nodes.current[Math.min(gone.current.at, refs.length - 1)]?.focus();
    gone.current = null;
  }, [refs]);
  const tag = (r: string) => (rank.has(r) ? `#${rank.get(r)}` : 'Unranked');

  const path = (e: Edge) => {
    const [x1, y1] = pos.get(e.from)!;
    const [x2, y2] = pos.get(e.to)!;
    // Bowed toward the centre so chords between neighbours do not lie on the ring.
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;
    const qx = mx + (c - mx) * 0.55;
    const qy = my + (c - my) * 0.55;
    // Stops at the rim: run to the centre, the arrowhead was hidden under the sprite.
    const d = Math.hypot(x2 - qx, y2 - qy) || 1;
    const back = (node + 5) / d;
    return `M${x1},${y1} Q${qx},${qy} ${x2 + (qx - x2) * back},${y2 + (qy - y2) * back}`;
  };

  return (
    <div className="mw">
      <svg viewBox={`0 0 ${c * 2} ${c * 2}`} className="mw-svg" style={{ ['--w' as string]: `${Math.round(c * 2.24)}px` }} role="group" aria-label="Counter web of the meta" onPointerLeave={() => setFocus(null)}>
        <defs>
          {/* One head per kind: context-stroke would inherit the edge colour, but not in every engine. */}
          {(['win', 'loss', 'counter'] as const).map((k) => (
            <marker key={k} id={`mw-head-${k}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="4" markerHeight="4" orient="auto">
              <path d="M0,0 L10,5 L0,10 z" className={`mw-head is-${k}`} />
            </marker>
          ))}
          <clipPath id="mw-clip"><circle r={node} cx={0} cy={0} /></clipPath>
        </defs>
        {Array.from({ length: rings }, (_, i) => <circle key={i} className="mw-ring" cx={c} cy={c} r={RING + i * gap} />)}
        <circle className="mw-ring is-inner" cx={c} cy={c} r={RING * 0.5} />
        <g className="mw-edges" style={{ ['--calm' as string]: focus ? 1 : Math.max(0.32, Math.min(1, 32 / refs.length)) }}>
          {edges.map((e) => (
            <path
              key={`${e.from}-${e.to}-${e.kind}`}
              d={path(e)}
              className={`mw-edge is-${e.kind}`}
              style={{ strokeWidth: 0.6 + (e.margin / 500) * (e.kind === 'counter' ? 3 : 4.5) * (rings > 1 ? 0.6 : 1) }}
              markerEnd={`url(#mw-head-${e.kind})`}
            />
          ))}
        </g>
        {refs.map((r, i) => {
          const sp = speciesOf(r)!;
          const [x, y] = pos.get(r)!;
          const dim = focus && focus !== r && !edges.some((e) => e.from === r || e.to === r);
          return (
            <g
              key={r}
              className={`mw-node${focus === r ? ' is-focus' : ''}${dim ? ' is-dim' : ''}${leaving === r ? ' is-leaving' : ''}`}
              transform={`translate(${x},${y})`}
              style={{ ['--t1' as string]: `var(--type-${sp.types[0]})` }}
              onPointerEnter={() => setFocus(r)}
              onFocus={() => setFocus(r)}
              onClick={() => onOpen(r)}
              onKeyDown={(e) => {
                // One tab stop for the ring; the arrows walk it in rank order.
                const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
                if (step) { e.preventDefault(); nodes.current[(i + step + refs.length) % refs.length]?.focus(); }
                if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(r); }
                if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); void askRemove(r, (x) => { gone.current = { ref: r, at: i }; onRemove(x); }); }
              }}
              ref={(el) => { nodes.current[i] = el; }}
              tabIndex={r === (focus ?? refs[0]) ? 0 : -1}
              role="button"
              aria-label={`${tag(r)} ${displayName(r)}`}
              aria-keyshortcuts="Delete"
            >
              <circle r={node + (node > 18 ? 3 : 1.5)} className="mw-node-ring" />
              <circle r={node} className="mw-node-bg" />
              <NodeImage key={`${sp.sprite}-${shiny}`} sprite={sp.sprite} dex={sp.dex} shiny={shiny} r={node} />
              {labels && <text y={node + 14} textAnchor="middle" className="mw-label">{rank.has(r) ? tag(r) : '–'}</text>}
              {fresh === r && <circle r={node + 3} className="mw-ping" />}
            </g>
          );
        })}
        {/* A sibling, not a child, of the node: a button cannot hold another. The keyboard has Delete, and the tray a button each. */}
        {focus && leaving !== focus && (() => {
          const [x, y] = pos.get(focus)!;
          const off = (node + 3) * Math.SQRT1_2;
          return (
            <g key={focus} className="mw-cut" transform={`translate(${x + off},${y - off})`} onClick={() => void askRemove(focus, onRemove)} aria-hidden="true">
              <title>Remove {displayName(focus)}</title>
              <circle r={11} />
              <path d="M-3.5,-3.5 3.5,3.5M3.5,-3.5 -3.5,3.5" />
            </g>
          );
        })()}
        <g className="mw-center" transform={`translate(${c},${c})`}>
          {focus ? (
            <>
              <text textAnchor="middle" y={-14} className="mw-center-name">{displayName(focus)}</text>
              <text textAnchor="middle" y={12} className="mw-center-tally">
                <tspan className="is-win">{counts!.wins}W</tspan>
                <tspan dx="10" className="is-loss">{counts!.losses}L</tspan>
              </text>
              <text textAnchor="middle" y={32} className="mw-center-hint">{tag(focus)} · tap to open</text>
            </>
          ) : (
            <>
              <text textAnchor="middle" y={-4} className="mw-center-name">Counter web</text>
              <text textAnchor="middle" y={18} className="mw-center-hint">{refs.length ? 'arrow = hardest counter' : 'empty: add a Pokémon above'}</text>
            </>
          )}
        </g>
      </svg>
    </div>
  );
}

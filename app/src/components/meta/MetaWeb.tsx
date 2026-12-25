import { useMemo, useState } from 'react';
import { displayName, speciesOf, spriteFallbackUrl, spriteUrl } from '../../lib/data';
import { hasPair, pairRatings, ratingAt, type ShieldView } from '../../lib/meta';
import type { LeagueId } from '../../lib/types';
import { useShiny } from '../../state/ThemeContext';

const SIZE = 680;
const C = SIZE / 2;
const RING = SIZE * 0.4;
const NODE = 22;

interface Edge {
  from: string;
  to: string;
  /** How far past a draw, 0..500. */
  margin: number;
  kind: 'win' | 'loss' | 'counter';
}

/** A sprite inside the SVG, falling back to the dex-numbered image the way `Sprite` does. */
function NodeImage({ sprite, dex, shiny }: { sprite: string; dex: number; shiny: boolean }) {
  const [fallback, setFallback] = useState(false);
  return (
    <image
      href={fallback ? spriteFallbackUrl(dex, shiny) : spriteUrl(sprite, shiny)}
      x={-NODE} y={-NODE} width={NODE * 2} height={NODE * 2}
      clipPath="url(#mw-clip)"
      onError={() => setFallback(true)}
    />
  );
}

/**
 * The meta as a web of counters.
 *
 * The head of the league sits on a ring in rank order, #1 at the top. At rest
 * each Pokémon is joined to the one that beats it hardest, so the picture is
 * the format's counter structure: who answers whom, and which few names most
 * of the arrows point back to. Point at a node and the ring re-wires around it
 * — green to everything it beats, red to everything that beats it, line weight
 * by margin.
 */
export function MetaWeb({
  league,
  refs,
  shields,
  done,
  onOpen,
}: {
  league: LeagueId;
  refs: readonly string[];
  shields: ShieldView;
  done: number;
  onOpen: (ref: string) => void;
}) {
  const shiny = useShiny();
  const [focus, setFocus] = useState<string | null>(null);
  const pos = useMemo(() => {
    const m = new Map<string, [number, number]>();
    refs.forEach((r, i) => {
      const a = -Math.PI / 2 + (i * Math.PI * 2) / refs.length;
      m.set(r, [C + Math.cos(a) * RING, C + Math.sin(a) * RING]);
    });
    return m;
  }, [refs]);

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

  const path = (e: Edge) => {
    const [x1, y1] = pos.get(e.from)!;
    const [x2, y2] = pos.get(e.to)!;
    // Bowed toward the centre so chords between neighbours do not lie on the ring.
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;
    const qx = mx + (C - mx) * 0.55;
    const qy = my + (C - my) * 0.55;
    return `M${x1},${y1} Q${qx},${qy} ${x2},${y2}`;
  };

  return (
    <div className="mw">
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="mw-svg" role="img" aria-label="Counter web of the meta" onPointerLeave={() => setFocus(null)}>
        <defs>
          {/* One head per kind: context-stroke would inherit the edge colour, but not in every engine. */}
          {(['win', 'loss', 'counter'] as const).map((k) => (
            <marker key={k} id={`mw-head-${k}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="4" markerHeight="4" orient="auto">
              <path d="M0,0 L10,5 L0,10 z" className={`mw-head is-${k}`} />
            </marker>
          ))}
          <clipPath id="mw-clip"><circle r={NODE} cx={0} cy={0} /></clipPath>
        </defs>
        <circle className="mw-ring" cx={C} cy={C} r={RING} />
        <circle className="mw-ring is-inner" cx={C} cy={C} r={RING * 0.5} />
        <g className="mw-edges">
          {edges.map((e) => (
            <path
              key={`${e.from}-${e.to}-${e.kind}`}
              d={path(e)}
              className={`mw-edge is-${e.kind}`}
              style={{ strokeWidth: 0.6 + (e.margin / 500) * (e.kind === 'counter' ? 3 : 4.5) }}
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
              className={`mw-node${focus === r ? ' is-focus' : ''}${dim ? ' is-dim' : ''}`}
              transform={`translate(${x},${y})`}
              style={{ ['--t1' as string]: `var(--type-${sp.types[0]})` }}
              onPointerEnter={() => setFocus(r)}
              onFocus={() => setFocus(r)}
              onClick={() => onOpen(r)}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(r); } }}
              tabIndex={0}
              role="button"
              aria-label={`#${i + 1} ${displayName(r)}`}
            >
              <circle r={NODE + 3} className="mw-node-ring" />
              <circle r={NODE} className="mw-node-bg" />
              <NodeImage key={`${sp.sprite}-${shiny}`} sprite={sp.sprite} dex={sp.dex} shiny={shiny} />
              <text y={NODE + 14} textAnchor="middle" className="mw-label">#{i + 1}</text>
            </g>
          );
        })}
        <g className="mw-center" transform={`translate(${C},${C})`}>
          {focus ? (
            <>
              <text textAnchor="middle" y={-14} className="mw-center-name">{displayName(focus)}</text>
              <text textAnchor="middle" y={12} className="mw-center-tally">
                <tspan className="is-win">{counts!.wins}W</tspan>
                <tspan dx="10" className="is-loss">{counts!.losses}L</tspan>
              </text>
              <text textAnchor="middle" y={32} className="mw-center-hint">tap to open</text>
            </>
          ) : (
            <>
              <text textAnchor="middle" y={-4} className="mw-center-name">Counter web</text>
              <text textAnchor="middle" y={18} className="mw-center-hint">arrow = hardest counter</text>
            </>
          )}
        </g>
      </svg>
    </div>
  );
}

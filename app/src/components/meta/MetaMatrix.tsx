import { memo, useMemo, useState } from 'react';
import { displayName, parseRef, speciesOf } from '../../lib/data';
import { hasPair, pairRatings, ratingAt, type ShieldView } from '../../lib/meta';
import { toneOf } from '../../lib/matchupMatrix';
import type { LeagueId } from '../../lib/types';
import { Sprite } from '../Sprite';

/**
 * The head of the meta against itself: rows attack, columns defend, each cell
 * the row's rating at the chosen shield view.
 *
 * The grid itself is memoised apart from the hover readout, so pointing at a
 * cell re-renders one line of text rather than every cell of the board.
 */
const Grid = memo(function Grid({
  league,
  refs,
  shields,
  done,
  onOpen,
  onHover,
}: {
  league: LeagueId;
  refs: readonly string[];
  shields: ShieldView;
  /** Cells simulated so far; a change re-reads the cache. */
  done: number;
  onOpen: (ref: string) => void;
  onHover: (cell: [string, string] | null) => void;
}) {
  void done;
  const head = (r: string) => {
    const sp = speciesOf(r)!;
    return <Sprite sprite={sp.sprite} dex={sp.dex} size={30} shadow={parseRef(r).shadow} />;
  };
  return (
    <div className="mm-grid" style={{ ['--n' as string]: refs.length }} onPointerLeave={() => onHover(null)}>
      <span className="mm-corner hud-label" aria-hidden="true">vs</span>
      {refs.map((c) => (
        <button key={`c-${c}`} type="button" className="mm-colhead" title={displayName(c)} onClick={() => onOpen(c)}>{head(c)}</button>
      ))}
      {refs.map((r) => (
        <div key={r} className="mm-row">
          <button type="button" className="mm-rowhead" title={displayName(r)} onClick={() => onOpen(r)}>
            {head(r)}
            <span className="mm-rowname">{displayName(r)}</span>
          </button>
          {refs.map((c) => {
            if (r === c) return <span key={c} className="mm-cell is-self" aria-hidden="true" />;
            if (!hasPair(league, r, c)) return <span key={c} className="mm-cell is-pending" aria-hidden="true" />;
            const v = ratingAt(pairRatings(league, r, c), shields);
            return (
              <span
                key={c}
                className={`mm-cell is-${toneOf(v)}`}
                onPointerEnter={() => onHover([r, c])}
                title={`${displayName(r)} vs ${displayName(c)}: ${v}`}
              >
                <span className="numeric">{v}</span>
              </span>
            );
          })}
        </div>
      ))}
    </div>
  );
});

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
  done: number;
  onOpen: (ref: string) => void;
}) {
  const [hover, setHover] = useState<[string, string] | null>(null);
  const readout = useMemo(() => {
    if (!hover) return null;
    const [r, c] = hover;
    const rs = pairRatings(league, r, c);
    return { r, c, rs, v: ratingAt(rs, shields) };
  }, [hover, league, shields]);
  return (
    <div className="mm">
      <div className="mm-readout" aria-live="polite">
        {readout ? (
          <>
            <b>{displayName(readout.r)}</b>
            <span className={`mm-chip is-${toneOf(readout.v)} numeric`}>{readout.v}</span>
            <span className="text-faint">vs</span>
            <b>{displayName(readout.c)}</b>
            <span className="numeric text-faint">· 0S {readout.rs[0]} · 1S {readout.rs[1]} · 2S {readout.rs[2]}</span>
          </>
        ) : (
          <span className="text-faint">Rows attack, columns defend. Point at a cell for the three shield counts; tap a sprite to open it.</span>
        )}
      </div>
      <div className="mm-scroll">
        <Grid league={league} refs={refs} shields={shields} done={done} onOpen={onOpen} onHover={setHover} />
      </div>
    </div>
  );
}

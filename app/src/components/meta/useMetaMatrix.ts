import { useEffect, useState } from 'react';
import { hasPair, pairRatings } from '../../lib/meta';
import type { LeagueId } from '../../lib/types';

/** Time one slice may hold the main thread before yielding to input and paint. */
const SLICE_MS = 12;
/** How often progress is reported. A report redraws the whole matrix, up to 40,000 cells, so not on every slice. */
const REPORT_MS = 120;

/**
 * Fights every row against every column, a slice at a time, and reports progress.
 *
 * A 36 × 36 field is ~630 battles at three shield counts — a few hundred
 * milliseconds, which is too long to block the first paint of the page a
 * visitor lands on. So the cards render at once from the rankings, and the
 * matchup readouts fill in as the slices land. Results live in lib/meta's
 * cache, so a league visited once is instant afterwards and the dossier, the
 * matrix and the web all read the same cells.
 */
export function useMetaMatrix(lg: LeagueId, rows: readonly string[], cols: readonly string[]) {
  const key = `${lg}|${rows.join(',')}|${cols.join(',')}`;
  const total = rows.length * cols.length;
  const count = () => {
    let n = 0;
    for (const r of rows) for (const c of cols) if (hasPair(lg, r, c)) n++;
    return n;
  };
  const [state, setState] = useState(() => ({ key, done: count() }));
  const done = state.key === key ? state.done : count();

  useEffect(() => {
    let cancelled = false;
    const todo: [string, string][] = [];
    for (const r of rows) for (const c of cols) if (!hasPair(lg, r, c)) todo.push([r, c]);
    if (!todo.length) {
      setState({ key, done: total });
      return;
    }
    let i = 0;
    let told = 0;
    const step = () => {
      if (cancelled) return;
      const t0 = performance.now();
      while (i < todo.length && performance.now() - t0 < SLICE_MS) {
        const [r, c] = todo[i++];
        pairRatings(lg, r, c);
      }
      if (i === todo.length || t0 - told > REPORT_MS) {
        told = t0;
        setState({ key, done: total - (todo.length - i) });
      }
      if (i < todo.length) setTimeout(step, 0);
    };
    const id = setTimeout(step, 0);
    return () => {
      cancelled = true;
      clearTimeout(id);
    };
    // `key` carries lg, rows and cols.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return { done, total, ready: done >= total, progress: total ? done / total : 1 };
}

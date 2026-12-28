import { useEffect, useState } from 'react';
import { hasPair, pairRatings } from '../../lib/meta';
import { timeSlice } from '../../lib/timeSlice';
import type { LeagueId } from '../../lib/types';

/** How often progress is reported. A report redraws the whole counter web, so not on every slice. */
const REPORT_MS = 120;

/**
 * Fights every row against every column, a slice at a time, and reports progress.
 *
 * A 36 × 36 field is ~630 battles at three shield counts — a few hundred
 * milliseconds, which is too long to block the first paint of the page a
 * visitor lands on. So the cards render at once from the rankings, and the
 * matchup readouts fill in as the slices land. Results live in lib/meta's
 * cache, so a league visited once is instant afterwards and the dossier
 * and the web both read the same cells.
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
    const todo: [string, string][] = [];
    for (const r of rows) for (const c of cols) if (!hasPair(lg, r, c)) todo.push([r, c]);
    if (!todo.length) {
      setState({ key, done: total });
      return;
    }
    let i = 0;
    let told = 0;
    return timeSlice(
      () => {
        const [r, c] = todo[i++];
        pairRatings(lg, r, c);
        return i === todo.length;
      },
      (finished) => {
        const now = performance.now();
        if (!finished && now - told <= REPORT_MS) return;
        told = now;
        setState({ key, done: total - (todo.length - i) });
      },
    );
    // `key` carries lg, rows and cols.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return { done, total, ready: done >= total, progress: total ? done / total : 1 };
}

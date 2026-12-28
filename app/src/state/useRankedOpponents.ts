import { useEffect, useReducer } from 'react';
import { cachedOpponents, scanOpponents, type OpponentRelevance, type RelevanceKind } from '../lib/engine';
import { timeSlice } from '../lib/timeSlice';
import type { LeagueId } from '../lib/types';

const NONE: OpponentRelevance[] = [];

/**
 * Twice the default slice. Every yield lets a frame draw, and at 12ms those
 * frames took longer than the battles: the first list for a Pokémon landed in
 * 1.7s, against 1.1s at 24ms and no better at 40ms.
 */
const SCAN_SLICE_MS = 24;

/**
 * Every opponent whose matchup turns on the roll, scanned without blocking.
 *
 * The scan is thousands of battles. Run during render it froze the page for as
 * long as it took, on every visit to the report and every change of species,
 * league or move. Here the report draws at once and the list follows; the
 * engine caches each finished scan, so a combination seen before is there on
 * the first render.
 */
export function useRankedOpponents(
  ref: string, league: LeagueId, moveIdx: number, kind: RelevanceKind, chargeIds: string[], bestBuddy: boolean,
): { relevance: OpponentRelevance[]; scanning: boolean } {
  const [, landed] = useReducer((n: number) => n + 1, 0);
  const hit = cachedOpponents(ref, league, moveIdx, kind, Infinity, chargeIds, bestBuddy);

  useEffect(() => {
    if (cachedOpponents(ref, league, moveIdx, kind, Infinity, chargeIds, bestBuddy)) return;
    const scan = scanOpponents(ref, league, moveIdx, kind, Infinity, chargeIds, bestBuddy);
    return timeSlice(() => !!scan.next().done, (done) => { if (done) landed(); }, SCAN_SLICE_MS);
  }, [ref, league, moveIdx, kind, chargeIds, bestBuddy]);

  return { relevance: hit ?? NONE, scanning: !hit };
}

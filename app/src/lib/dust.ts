import { bestAt } from './engine';
import { LEAGUE_BY_ID, movesFor, parseRef, speciesOf } from './data';
import type { LeagueId } from './types';

/**
 * Stardust for one power-up (half a level), by the level it starts from. The
 * price steps up every two levels, on the odd ones: 200 from level 1, 400 from
 * level 3, and so on. It comes to 270,000 for level 40 and 520,000 for level 50.
 */
const PRICE = [
  200, 400, 600, 800, 1000, 1300, 1600, 1900, 2200, 2500, 3000, 3500, 4000, 4500, 5000, 6000, 7000, 8000, 9000, 10000,
  11000, 12000, 13000, 14000, 15000,
];

/** Shadows cost a fifth more, power-ups and moves alike. */
const SHADOW = 1.2;

/** Stardust to power up from level 1 to `level`. A Best Buddy's level 51 is free, so nothing is charged past 50. */
export function dustToLevel(level: number, shadow = false): number {
  let sum = 0;
  for (let l = 1; l < Math.min(level, 50); l += 0.5) sum += PRICE[Math.floor((l - 1) / 2)] * (shadow ? SHADOW : 1);
  return Math.round(sum);
}

export interface BuildDust {
  /** Cheapest and dearest, second charged move included. */
  min: number;
  max: number;
  /** The levels those stop at: 15/15/15 hits a CP cap soonest, 0/0/0 last. */
  minLevel: number;
  maxLevel: number;
  secondMove: number;
}

/** What it costs to build a ranked Pokémon for a league, across every IV spread. */
export function buildDust(ref: string, leagueId: LeagueId): BuildDust {
  const sp = speciesOf(ref)!;
  const { shadow } = parseRef(ref);
  const league = LEAGUE_BY_ID.get(leagueId)!;
  const minLevel = bestAt(sp, { a: 15, d: 15, s: 15 }, league).lvl;
  const maxLevel = bestAt(sp, { a: 0, d: 0, s: 0 }, league).lvl;
  const secondMove = movesFor(sp, leagueId, shadow).charges.length > 1 ? (sp.moveDust ?? 50) * 1000 * (shadow ? SHADOW : 1) : 0;
  return { min: dustToLevel(minLevel, shadow) + secondMove, max: dustToLevel(maxLevel, shadow) + secondMove, minLevel, maxLevel, secondMove };
}

/** "129k–147k", or one figure when every spread costs the same. */
export function dustLabel({ min, max }: Pick<BuildDust, 'min' | 'max'>): string {
  const k = (n: number) => Math.round(n / 1000);
  return k(min) === k(max) ? `${k(min)}k` : `${k(min)}–${k(max)}k`;
}

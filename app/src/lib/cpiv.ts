import { CPM, LVL } from './cpm';
import type { IV } from './types';

/**
 * CP → IV: work an IV roll backwards from what the game shows.
 *
 * Two readings pin a roll far better than one: the CP and HP it had when you
 * got it (at an unknown level), and the CP it reached once powered all the way
 * up to 40 or 50. Every one of the 4096 rolls is tried at every half level up
 * to that ceiling, and kept when it reproduces both readings.
 *
 * The level-40 and level-50 indices into `CPM` are written out rather than
 * derived from `MAX_LEVEL_IDX`, because 40 is a ceiling of its own here (the
 * XL-candy line), not "the normal ceiling minus something".
 */
export const MAX_LEVELS = [40, 50] as const;
export type MaxLevel = (typeof MAX_LEVELS)[number];

const IDX_OF_LEVEL = (level: number): number => Math.round((level - 1) * 2);

/** Base stats only: a `Species` passes as one. */
export interface BaseStats {
  atk: number;
  def: number;
  hp: number;
}

export type Stat = 'a' | 'd' | 's';

export const cpAt = (b: BaseStats, iv: IV, cpm: number): number =>
  Math.max(10, Math.floor(((b.atk + iv.a) * Math.sqrt(b.def + iv.d) * Math.sqrt(b.hp + iv.s) * cpm * cpm) / 10));

export const hpAt = (b: BaseStats, iv: IV, cpm: number): number => Math.max(10, Math.floor((b.hp + iv.s) * cpm));

/** The in-game appraisal's stars: 4 for a perfect roll, then 37+, 30+, 23+ points. */
export const starsOf = (iv: IV): number => {
  const t = iv.a + iv.d + iv.s;
  return t === 45 ? 4 : t >= 37 ? 3 : t >= 30 ? 2 : t >= 23 ? 1 : 0;
};

export const ivPercent = (iv: IV): number => Math.round(((iv.a + iv.d + iv.s) / 45) * 100);

/** The stats the appraisal highlights: every one tied for the highest IV. */
export const bestStatsOf = (iv: IV): Stat[] => {
  const top = Math.max(iv.a, iv.d, iv.s);
  return (['a', 'd', 's'] as const).filter((k) => iv[k] === top);
};

/** How the Pokémon was obtained sets the lowest IV it can have. */
export const IV_FLOORS: { value: number; label: string }[] = [
  { value: 0, label: 'Wild catch' },
  { value: 1, label: 'Trade, good friend' },
  { value: 2, label: 'Trade, great friend' },
  { value: 3, label: 'Trade, ultra friend' },
  { value: 4, label: 'Weather boosted' },
  { value: 5, label: 'Trade, best friend' },
  { value: 10, label: 'Raid, research or egg' },
  { value: 12, label: 'Lucky' },
];

export interface CpIvQuery {
  base: BaseStats;
  cp0: number;
  hp0: number;
  maxLevel: MaxLevel;
  cp1: number;
  /** HP at `maxLevel`, when known. */
  hp1?: number | null;
  /** Lowest IV possible in every stat. */
  floor?: number;
  /** The appraisal's highlighted stats; empty or absent means not given. */
  best?: readonly Stat[];
  /** The starting level, when known. */
  startLevel?: number | null;
}

export interface CpIvMatch {
  iv: IV;
  /** Every level that gives the starting CP and HP. More than one is rare. */
  startLevels: number[];
  hpAtMax: number;
  cp40: number;
  cp50: number;
  percent: number;
  stars: number;
}

export interface CpIvResult {
  matches: CpIvMatch[];
  /** Rolls that fit the starting CP and HP alone, before the final CP and the filters. */
  startFits: number;
}

export function solveCpIv(q: CpIvQuery): CpIvResult {
  const floor = q.floor ?? 0;
  const best = q.best ?? [];
  const top = IDX_OF_LEVEL(q.maxLevel);
  const cpmMax = CPM[top];
  const cpm40 = CPM[IDX_OF_LEVEL(40)];
  const cpm50 = CPM[IDX_OF_LEVEL(50)];
  const matches: CpIvMatch[] = [];
  let startFits = 0;
  for (let a = floor; a < 16; a++) {
    for (let d = floor; d < 16; d++) {
      for (let s = floor; s < 16; s++) {
        const iv = { a, d, s };
        const startLevels: number[] = [];
        for (let i = 0; i <= top; i++) {
          if (q.startLevel != null && LVL(i) !== q.startLevel) continue;
          if (cpAt(q.base, iv, CPM[i]) === q.cp0 && hpAt(q.base, iv, CPM[i]) === q.hp0) startLevels.push(LVL(i));
        }
        if (!startLevels.length) continue;
        startFits++;
        if (cpAt(q.base, iv, cpmMax) !== q.cp1) continue;
        const hpAtMax = hpAt(q.base, iv, cpmMax);
        if (q.hp1 != null && hpAtMax !== q.hp1) continue;
        if (best.length) {
          const got = bestStatsOf(iv);
          if (got.length !== best.length || got.some((k) => !best.includes(k))) continue;
        }
        matches.push({
          iv,
          startLevels,
          hpAtMax,
          cp40: cpAt(q.base, iv, cpm40),
          cp50: cpAt(q.base, iv, cpm50),
          percent: ivPercent(iv),
          stars: starsOf(iv),
        });
      }
    }
  }
  const sum = (m: CpIvMatch) => m.iv.a + m.iv.d + m.iv.s;
  matches.sort((x, y) => sum(y) - sum(x) || y.iv.a - x.iv.a || y.iv.d - x.iv.d);
  return { matches, startFits };
}

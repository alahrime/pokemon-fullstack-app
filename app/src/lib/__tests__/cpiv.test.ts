import { describe, it, expect } from 'vitest';
import { bestStatsOf, cpAt, hpAt, solveCpIv, starsOf } from '../cpiv';
import { CPM } from '../cpm';
import { SPECIES_BY_ID } from '../data';

const meltan = SPECIES_BY_ID.get('meltan')!;
const ivs = (r: ReturnType<typeof solveCpIv>) => r.matches.map((m) => `${m.iv.a}/${m.iv.d}/${m.iv.s}`);

describe('solveCpIv', () => {
  it('finds every roll for a Meltan seen at 42 CP / 22 HP that reaches 967 CP at 40', () => {
    const r = solveCpIv({ base: meltan, cp0: 42, hp0: 22, maxLevel: 40, cp1: 967 });
    expect(ivs(r).sort()).toEqual(
      ['6/15/7', '6/14/8', '7/14/6', '7/13/7', '8/13/5', '10/8/7', '9/12/4', '11/7/6', '13/3/7', '12/7/4', '15/0/7', '14/3/5', '15/3/3'].sort(),
    );
    for (const m of r.matches) {
      expect(m.startLevels).toEqual([2]);
      expect(m.cp40).toBe(967);
    }
    // Sorted best first.
    expect(r.matches[0].percent).toBe(62);
    expect(r.startFits).toBeGreaterThan(r.matches.length);
  });

  it('narrows by final HP, appraisal, floor and starting level', () => {
    const q = { base: meltan, cp0: 42, hp0: 22, maxLevel: 40, cp1: 967 } as const;
    expect(ivs(solveCpIv({ ...q, hp1: 107 }))).toEqual(['7/14/6', '11/7/6']);
    expect(ivs(solveCpIv({ ...q, best: ['a'] }))).toEqual(['10/8/7', '11/7/6', '13/3/7', '12/7/4', '15/0/7', '14/3/5', '15/3/3']);
    expect(solveCpIv({ ...q, floor: 10 }).matches).toEqual([]);
    expect(solveCpIv({ ...q, startLevel: 3 }).matches).toEqual([]);
  });

  it('round-trips any roll at any start level, at 50 too', () => {
    const base = SPECIES_BY_ID.get('azumarill')!;
    const iv = { a: 3, d: 14, s: 11 };
    const i = 30; // level 16
    const r = solveCpIv({ base, cp0: cpAt(base, iv, CPM[i]), hp0: hpAt(base, iv, CPM[i]), maxLevel: 50, cp1: cpAt(base, iv, CPM[98]), hp1: hpAt(base, iv, CPM[98]) });
    expect(r.matches.some((m) => m.iv.a === 3 && m.iv.d === 14 && m.iv.s === 11 && m.startLevels.includes(16))).toBe(true);
  });

  it('reports no fit at all when the starting numbers are impossible', () => {
    const r = solveCpIv({ base: meltan, cp0: 5000, hp0: 22, maxLevel: 40, cp1: 967 });
    expect(r).toEqual({ matches: [], startFits: 0 });
  });
});

describe('appraisal helpers', () => {
  it('counts stars like the game', () => {
    expect(starsOf({ a: 15, d: 15, s: 15 })).toBe(4);
    expect(starsOf({ a: 15, d: 15, s: 7 })).toBe(3);
    expect(starsOf({ a: 10, d: 10, s: 10 })).toBe(2);
    expect(starsOf({ a: 8, d: 8, s: 7 })).toBe(1);
    expect(starsOf({ a: 15, d: 0, s: 7 })).toBe(0);
  });
  it('highlights every stat tied for best', () => {
    expect(bestStatsOf({ a: 5, d: 9, s: 9 })).toEqual(['d', 's']);
  });
});

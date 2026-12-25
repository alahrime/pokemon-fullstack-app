import rankingsRaw from '../data/rankings.json';
import matrixRaw from '../data/matrix.json';
import megasRaw from '../data/megas.json';
import { CATEGORIES, PVPOKE_SCORE_COLUMNS, type CategoryId } from './scenarios';
import type { LeagueId } from './types';
import { leagueArtefact } from './artefact';

/**
 * Reader for what scripts/build-matrix.ts emits.
 *
 * Scores travel as bare arrays in CATEGORIES order rather than keyed objects —
 * the seven category names repeated ten times per species were outweighing the
 * numbers two to one. Everything is zipped back to names here, once, so no
 * component has to know the wire format.
 */

/** [label, overall score at the default tier]. Index 0 is the rated set. */
export type RawLoadout = [string, number];

interface RawTier {
  /** Scores for the league's rated loadout — the comparable basis. */
  rec: number[];
  /** Scores for the strongest swept loadout, and which one that was. */
  best: number[];
  set: number;
}

interface RawEntry {
  ref: string;
  name: string;
  loadouts: RawLoadout[];
  tiers: Record<string, RawTier>;
  pvpoke: { score: number; scores: number[] } | null;
  /** Latent strength per tier from the Bradley-Terry fit, log-odds. See btFit.
   *  null where the ref is outside that tier. */
  bt?: Record<string, number | null>;
}

/**
 * How well a single number can describe the format at all.
 *
 * Emitted by the Bradley-Terry fit in scripts/bradley-terry.ts. `cyclicPct` is
 * the load-bearing figure: 0% would mean a perfectly transitive format where a
 * ranking is a complete description, and 25% is what independent coin flips
 * would produce. See BACKLOG §1n.
 */
export interface BTFitSummary {
  r2: number;
  rmse: number;
  cyclicPct: number;
  total: number;
  /** Refs inside this tier — the population the fit was run over. */
  n: number;
  worst: { a: string; b: string; observed: number; predicted: number }[];
}

interface RawLeague {
  engineRev: number;
  tiers: string[];
  defaultTier: string;
  categories: CategoryId[];
  entries: RawEntry[];
  btFit?: Record<string, BTFitSummary>;
}

const RANKINGS = leagueArtefact<RawLeague>(
  rankingsRaw, 'rankings.json',
  ['engineRev', 'tiers', 'defaultTier', 'categories', 'entries'],
  'npm run matrix',
);
const MATRIX = leagueArtefact<{ engineRev: number; refs: string[] }>(
  matrixRaw, 'matrix.json', ['engineRev', 'refs'], 'npm run matrix',
);

/** Megas and Primals, scored by the same method on the same scale (`npm run megas`). Apart, because nothing else reads them. */
const MEGAS = leagueArtefact<Pick<RawLeague, 'engineRev' | 'entries'>>(megasRaw, 'megas.json', ['engineRev', 'entries'], 'npm run megas');
export const MEGA_REV = (lg: LeagueId): number => MEGAS[lg].engineRev;
const entriesOf = (lg: LeagueId, megas: boolean) => (megas ? [...RANKINGS[lg].entries, ...MEGAS[lg].entries] : RANKINGS[lg].entries);

export const TIERS = (lg: LeagueId): string[] => RANKINGS[lg].tiers;
export const DEFAULT_TIER = (lg: LeagueId): string => RANKINGS[lg].defaultTier;
export const ENGINE_REV = (lg: LeagueId): number => RANKINGS[lg].engineRev;

/** The Bradley-Terry fit for a league and tier, if the build emitted it (checked by verify-data). */
export const btFitFor = (lg: LeagueId, tier: string): BTFitSummary | undefined =>
  RANKINGS[lg].btFit?.[tier];

/** The team-builder candidate pool: top N by Overall at the default tier. */
export function teamPool(lg: LeagueId): string[] {
  return MATRIX[lg].refs;
}

/**
 * Top `n` by Overall at a tier — the opponent field coverage is measured over.
 *
 * `teamPool` is the top 100 and is the right pool to *build from*; it is the
 * wrong field to measure coverage *against*, because a core is frequently two
 * mid-ladder Pokemon answering things a hundred-strong field never contains.
 * Kept here so the live pair checker and the offline core build ask the same
 * question of the same opponents.
 */
export function fieldPool(lg: LeagueId, tier: string, n: number): string[] {
  const league = RANKINGS[lg];
  const ci = CAT_INDEX.get('overall')!;
  const at = (e: RawEntry) => (e.tiers[tier] ?? e.tiers[league.defaultTier]).rec[ci];
  return [...league.entries].sort((a, b) => at(b) - at(a)).slice(0, n).map((e) => e.ref);
}

/** One species' Overall at a tier — the relevance weight cores are graded by. */
export function overallOf(lg: LeagueId, tier: string, ref: string): number {
  const league = RANKINGS[lg];
  const e = league.entries.find((x) => x.ref === ref);
  if (!e) return 0;
  return (e.tiers[tier] ?? e.tiers[league.defaultTier]).rec[CAT_INDEX.get('overall')!];
}

export interface RankRow {
  ref: string;
  name: string;
  /** Our score for the requested category, on the 0–1000 rating scale. */
  score: number;
  /** Same category with the strongest swept loadout instead of the rated one. */
  bestScore: number;
  /** Label of that strongest loadout, and whether it is the rated one. */
  bestLoadout: string;
  bestIsRecommended: boolean;
  loadouts: RawLoadout[];
  /** Our position in this ordering, 1-based. */
  rank: number;
  /**
   * PvPoke's position in the same ordering, over the same set of species.
   *
   * Our scores are PvPoke's own method on our battles, on the same 0-100 axis.
   * A rank is still what is shown: their published Overall blends in editor
   * scores (75% of the number for most of the Great League head), which no
   * simulation reproduces.
   *
   * Null for anything PvPoke does not rank.
   */
  pvpokeRank: number | null;
  /** Their rank minus ours: positive means we rate it higher than they do. */
  delta: number | null;
}

const CAT_INDEX = new Map(CATEGORIES.map((c, i) => [c.id, i]));

/**
 * PvPoke publishes Overall as `score` and the other six in `scores`, on the
 * 0-100 scale ours use. See RankRow.pvpokeRank on why positions are compared.
 */
function pvpokeRaw(entry: RawEntry, cat: CategoryId): number | null {
  if (!entry.pvpoke) return null;
  if (cat === 'overall') return entry.pvpoke.score;
  const col = PVPOKE_SCORE_COLUMNS.indexOf(cat);
  const v = entry.pvpoke.scores[col];
  return v === undefined ? null : v;
}

/**
 * Sorted rankings are memoised per (league, tier, category, Megas or not).
 *
 * The screen re-derives a view on every control click. The underlying numbers are a
 * build artefact and never change at runtime, so a view computed once is
 * correct forever — the cache has no invalidation because it has nothing to
 * invalidate.
 */
const viewCache = new Map<string, RankRow[]>();

export function rankingsFor(
  lg: LeagueId,
  tier: string,
  cat: CategoryId,
  megas = false,
): RankRow[] {
  const key = `${lg}|${tier}|${cat}|${megas}`;
  const hit = viewCache.get(key);
  if (hit) return hit;
  const out = computeRankings(lg, tier, cat, megas);
  viewCache.set(key, out);
  return out;
}

/** What the numbers in the export mean. Ships inside the JSON export. */
export const OVERALL_SCALE_NOTE = [
  "PvPoke's ranking method (Ranker.js, RankerOverall.js) run on our battles.",
  "Each category is 0-100 of the best in it: a mean battle rating against PvPoke's field, each",
  "opponent weighted by its own score and PvPoke's override weights, blowouts above 700 softened",
  'and losses below 300 curved. Overall is the weighted geometric mean of the sorted categories',
  '(12/6/4/2, Switches and Chargers sharing a slot) and Consistency (2), as PvPoke computes it.',
].join(' ');

/**
 * The whole league as one nested object, for export.
 *
 * Kept nested rather than flattened: the same species appears in 84 strata, so
 * a rectangle would repeat every name and loadout list 84 times to say what the
 * structure says once. The per-view CSV export is the flat counterpart, and
 * between them a reader gets whichever shape their tool wants.
 */
export function exportAll(lg: LeagueId, megas = false) {
  const league = RANKINGS[lg];
  return {
    league: lg,
    engineRev: league.engineRev,
    tiers: league.tiers,
    defaultTier: league.defaultTier,
    categories: league.categories,
    scale: OVERALL_SCALE_NOTE,
    species: entriesOf(lg, megas).map((e) => ({
      ref: e.ref,
      name: e.name,
      pvpoke: e.pvpoke,
      loadouts: e.loadouts.map(([label, score]) => ({ label, score })),
      // Scores zipped back to their category names — the wire format is a bare
      // array in CATEGORIES order and nothing outside this module should have
      // to know that.
      tiers: Object.fromEntries(
        Object.entries(e.tiers).map(([t, v]) => [
          t,
          {
            rec: Object.fromEntries(league.categories.map((c, i) => [c, v.rec[i]])),
            best: Object.fromEntries(league.categories.map((c, i) => [c, v.best[i]])),
            bestSet: v.set,
          },
        ]),
      ),
    })),
  };
}

function computeRankings(lg: LeagueId, tier: string, cat: CategoryId, megas: boolean): RankRow[] {
  const league = RANKINGS[lg];
  const ci = CAT_INDEX.get(cat)!;
  const scoreOf = (e: RawEntry) => (e.tiers[tier] ?? e.tiers[league.defaultTier]).rec[ci];

  // Their ranking is built over only the species they publish, so ours has to
  // be too or the two positions would be counting different populations and
  // every Shadow in our list would silently shift their column down.
  const rated = league.entries.filter((e) => pvpokeRaw(e, cat) !== null);
  const theirOrder = [...rated].sort((a, b) => pvpokeRaw(b, cat)! - pvpokeRaw(a, cat)!);
  const theirRank = new Map(theirOrder.map((e, i) => [e.ref, i + 1]));
  const ourOrder = [...rated].sort((a, b) => scoreOf(b) - scoreOf(a));
  const ourRankAmongRated = new Map(ourOrder.map((e, i) => [e.ref, i + 1]));

  const rows = entriesOf(lg, megas).map((e): RankRow => {
    const t = e.tiers[tier] ?? e.tiers[league.defaultTier];
    const their = theirRank.get(e.ref) ?? null;
    const ours = ourRankAmongRated.get(e.ref);
    return {
      ref: e.ref,
      name: e.name,
      score: scoreOf(e),
      bestScore: t.best[ci],
      bestLoadout: e.loadouts[t.set]?.[0] ?? e.loadouts[0]?.[0] ?? '',
      bestIsRecommended: t.set === 0,
      loadouts: e.loadouts,
      rank: 0,
      pvpokeRank: their,
      delta: their === null || ours === undefined ? null : their - ours,
    };
  });
  rows.sort((a, b) => b.score - a.score);
  rows.forEach((r, i) => { r.rank = i + 1; });
  return rows;
}


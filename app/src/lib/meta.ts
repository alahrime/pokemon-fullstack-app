import { CATEGORIES, type CategoryId } from './scenarios';
import { DEFAULT_TIER, rankingsFor, type RankRow } from './rankings';
import { duel, type Ratings } from './matchupMatrix';
import { monFor } from './monFor';
import { SPECIES, displayName, isSimulated, parseRef, speciesOf } from './data';
import { compileQuery, isStructured } from './query';
import type { LeagueId } from './types';

/**
 * The landing board's model of "the meta": the head of a league's Overall
 * ranking, and how its members fare against one another.
 *
 * Rankings come from the build artefact (lib/rankings). Matchups are fought
 * live with the same `duel` the team matrix uses — 0, 1 and 2 shields each, a
 * rating of 0-1000 where 500 is a draw — at the rated set and default roll
 * (`monFor`), so a cell here means the same thing it means on the team screens.
 *
 * This module imports `lib/rankings`, which carries rankings.json; it must only
 * be reached from a lazily loaded chunk (see LandingScreen).
 */

/** How many of the head make the field everything is measured against. */
export const META_N = 36;

/** The six roles the radar draws, in the order PvPoke's hexagon reads them. */
export const ROLE_IDS: readonly CategoryId[] = ['leads', 'switches', 'chargers', 'closers', 'attackers', 'consistency'];

export function metaRows(lg: LeagueId, cat: CategoryId, megas = false): RankRow[] {
  return rankingsFor(lg, DEFAULT_TIER(lg), cat, megas).filter((r) => isSimulated(r.ref));
}

export interface RankedRow extends RankRow {
  /** 1-based position in the whole ranking, which a filter does not change. */
  rank: number;
}

/**
 * The rows a search leaves, in ranking order and at their true ranks.
 *
 * The roster's query language, asked of a card rather than of a species: a
 * Shadow is its own card, so `shadow` finds the Shadows, not every species that
 * has one. A plain name matches word by word, because the game says "Mega
 * Falinks" where the data says "Falinks (Mega)".
 */
export function searchRows(rows: readonly RankRow[], query: string): RankedRow[] {
  const ranked = rows.map((r, i) => ({ ...r, rank: i + 1 }));
  const term = compileQuery(query, SPECIES);
  if (!term) return ranked;
  const words = isStructured(query) ? [] : query.trim().toLowerCase().split(/\s+/);
  return ranked.filter(({ ref }) => {
    const sp = speciesOf(ref);
    if (!sp) return false;
    const name = displayName(ref);
    if (words.length > 1 && words.every((w) => name.toLowerCase().includes(w))) return true;
    return term({ ...sp, name, shadowEligible: parseRef(ref).shadow });
  });
}

/** The top `META_N` by Overall: the field key wins, losses, the matrix and the web are all measured over. */
export function metaField(lg: LeagueId, n = META_N, megas = false): string[] {
  return metaRows(lg, 'overall', megas).slice(0, n).map((r) => r.ref);
}

export interface RoleScore {
  score: number;
  /** 1-based position in that role's ordering. */
  rank: number;
}

const profileCache = new Map<string, Record<CategoryId, RoleScore>>();

/** A species' score and position in every category, read off the same orderings the Rankings screen shows. */
export function roleProfile(lg: LeagueId, ref: string, megas = false): Record<CategoryId, RoleScore> {
  const key = `${lg}|${ref}|${megas}`;
  const hit = profileCache.get(key);
  if (hit) return hit;
  const out = {} as Record<CategoryId, RoleScore>;
  for (const c of CATEGORIES) {
    const rows = metaRows(lg, c.id, megas);
    const i = rows.findIndex((r) => r.ref === ref);
    out[c.id] = i < 0 ? { score: 0, rank: rows.length + 1 } : { score: rows[i].score, rank: i + 1 };
  }
  profileCache.set(key, out);
  return out;
}

/** Roles a species is elite in: within the top `cut` of that category. */
export function eliteRoles(lg: LeagueId, ref: string, megas = false, cut = 25): CategoryId[] {
  const p = roleProfile(lg, ref, megas);
  return ROLE_IDS.filter((id) => p[id].rank <= cut);
}

const pairCache = new Map<string, Ratings>();
const flip = (r: Ratings): Ratings => [1000 - r[0], 1000 - r[1], 1000 - r[2]];

export const hasPair = (lg: LeagueId, a: string, b: string) => a === b || pairCache.has(`${lg}|${a}|${b}`);

/**
 * `a` against `b` at 0, 1 and 2 shields, from `a`'s side.
 *
 * The rating is 500 + 500 × (hpA − hpB), so the reverse fight is its mirror
 * and one battle fills both cells. A mirror match is a draw by definition.
 */
export function pairRatings(lg: LeagueId, a: string, b: string): Ratings {
  if (a === b) return [500, 500, 500];
  const key = `${lg}|${a}|${b}`;
  const hit = pairCache.get(key);
  if (hit) return hit;
  const r = duel(monFor(a, lg), monFor(b, lg));
  pairCache.set(key, r);
  pairCache.set(`${lg}|${b}|${a}`, flip(r));
  return r;
}

export type ShieldView = 'avg' | 0 | 1 | 2;
export const SHIELD_VIEWS: readonly ShieldView[] = ['avg', 0, 1, 2];
export const shieldLabel = (v: ShieldView) => (v === 'avg' ? 'All' : `${v}S`);

/** One number for a cell at the chosen shield view. */
export function ratingAt(r: Ratings, view: ShieldView): number {
  return view === 'avg' ? Math.round((r[0] + r[1] + r[2]) / 3) : r[view];
}

export interface KeyMatchup {
  ref: string;
  ratings: Ratings;
  rating: number;
  /** The opponent's Overall rank — how likely it is to be met. */
  metaRank: number;
}

/**
 * Every member of the field a species beats, and every one it loses to, at a shield view.
 *
 * Wins are ordered by margin then by how high the opponent sits in the meta —
 * a clean win over the #2 matters more than one over the #30 — and losses the
 * same way from the other end. A draw (exactly 500) is neither.
 */
export function keyMatchups(lg: LeagueId, ref: string, field: readonly string[], view: ShieldView) {
  const all: KeyMatchup[] = field
    .filter((f) => f !== ref)
    .map((f) => {
      const ratings = pairRatings(lg, ref, f);
      return { ref: f, ratings, rating: ratingAt(ratings, view), metaRank: field.indexOf(f) + 1 };
    });
  const weight = (m: KeyMatchup) => Math.abs(m.rating - 500) * (1.4 - m.metaRank / (field.length * 2));
  const wins = all.filter((m) => m.rating > 500).sort((a, b) => weight(b) - weight(a));
  const losses = all.filter((m) => m.rating < 500).sort((a, b) => weight(b) - weight(a));
  return { wins, losses, draws: all.length - wins.length - losses.length };
}

/** Types across the field, weighted toward the top: what the meta is made of. */
export function typeShare(refs: readonly string[], typesOf: (ref: string) => readonly string[]) {
  const tally = new Map<string, number>();
  refs.forEach((r, i) => {
    const ts = typesOf(r);
    const w = (1 / ts.length) * (1 - i / (refs.length * 2));
    for (const t of ts) tally.set(t, (tally.get(t) ?? 0) + w);
  });
  const total = [...tally.values()].reduce((a, b) => a + b, 0) || 1;
  return [...tally.entries()]
    .map(([type, w]) => ({ type, share: w / total }))
    .sort((a, b) => b.share - a.share);
}

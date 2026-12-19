#!/usr/bin/env node
/**
 * Builds src/data/species.json + opponents.json from PvPoke's game master.
 *
 *   node scripts/build-data.mjs
 *
 * Inputs (see data-src/README.md for where to get them):
 *   ../data-src/pokemon.json           every species/form/shadow entry
 *   ../data-src/moves.json             move stats, keyed by move id
 *   ../data-src/rankings-1500.json     PvPoke overall rankings per league
 *   ../data-src/rankings-2500.json
 *   ../data-src/rankings-10000.json
 *
 * Why a script and not hand-maintained JSON: the previous species.json was a
 * frozen 139-entry snapshot, which is why regional forms and shadows were
 * missing. Re-run this after a game update and everything refreshes.
 *
 * MOVE TABLE. Move objects are interned rather than embedded. The same
 * BODY_SLAM appeared in every species that learns it - 7730 embedded objects
 * across the roster, but only 567 distinct ones. species.json now ships a
 * `moves` table and each species references keys into it, which cuts the file
 * from 1.48MB to 0.56MB. lib/data.ts rehydrates it once at load, so the
 * in-memory shape - and every consumer - is unchanged.
 *
 * SHADOWS. Shadow variants are not emitted as separate rows. A shadow shares
 * its base form's stats, typing and movepool exactly, so it is represented as
 * `shadowEligible` plus a separate rank set, and the engine derives the
 * variant by applying the multipliers. That keeps the file ~1100 rows instead
 * of ~1600 and makes shadow a toggle rather than a parallel roster.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.resolve(HERE, '../../data-src');
const OUT = path.resolve(HERE, '../src/data');

const LEAGUES = [
  { id: 'great', cp: 1500, file: 'rankings-1500.json' },
  { id: 'ultra', cp: 2500, file: 'rankings-2500.json' },
  { id: 'master', cp: 10000, file: 'rankings-10000.json' },
];

/**
 * League membership is presence in that league's PvPoke ranking.
 *
 * Two earlier rules were both wrong, in opposite directions. Capping at each
 * league's top 300 hid anything niche, and niche is exactly where breakpoints
 * live. Replacing it with a max-CP floor (great 1100 / ultra 2200 / master
 * 2500) over-corrected: a CP ceiling is a maximum, not a minimum, so the floor
 * threw out species that are ranked and played. Aegislash (Shield) tops out at
 * 1746 and is Ultra rank 478; Umbreon maxes at 2416 and is Master rank 393;
 * Morpeko, Wigglytuff and Marowak all sit just under the Ultra floor. In the
 * other direction the floor admitted every Mega and Primal, none of which is
 * ever an opponent.
 *
 * The ranking already encodes both judgements, so it is the membership test.
 * Anything it gets wrong is handled by data-src/pool-exclusions.json.
 */
/**
 * Master alone keeps a CP floor, and it is a floor on *raw power*.
 *
 * Great and Ultra are capped, so a low ceiling is no handicap - you underlevel
 * into the cap either way, and Aegislash (Shield) at 1746 is a real Ultra
 * threat. Master has no cap, so every point of CP a species cannot reach is a
 * point it simply gives away: a 2766 Registeel is outclassed by definition,
 * not by matchup. PvPoke still rates these (they occupy Master ranks 191+),
 * but they are not opponents anyone plans around, and each one costs a full
 * relevance scan.
 */
const MASTER_MIN_MAX_CP = 3000;
/**
 * Kept in Master despite sitting under the floor.
 *
 * Both miss by under 15 CP and are rated far above the forms the floor is
 * aimed at — Lapras is Master rank 191 at 2985, Kingdra 217 at 2986, where the
 * next species down the CP list run to ranks 363-395. Lowering the floor to
 * admit them by CP alone would drag those in too, so they are named instead.
 */
const MASTER_FLOOR_EXEMPT = new Set(['lapras', 'kingdra']);
/** How many per league become the default opponent chips. */
const CURATED_PER_LEAGUE = 24;

const read = (f) => JSON.parse(fs.readFileSync(path.join(SRC, f), 'utf8'));

// ── CP multipliers ─────────────────────────────────────────────────────────
// Lifted from src/lib/cpm.ts rather than duplicated, so the generator and the
// engine can't disagree about what level 50 means.
const CPM = (() => {
  const src = fs.readFileSync(path.resolve(HERE, '../src/lib/cpm.ts'), 'utf8');
  // Anchored on the assignment, not the first bracket — `number[]` in the type
  // annotation comes first and yields an empty match.
  const m = src.match(/CPM\s*:\s*number\[\]\s*=\s*\[([\s\S]*?)\]/);
  if (!m) throw new Error('could not locate the CPM array in src/lib/cpm.ts');
  const nums = m[1].match(/[\d.]+/g).map(Number);
  if (nums.length < 90) throw new Error(`cpm.ts parse produced only ${nums.length} multipliers`);
  return nums;
})();
/**
 * Level 50, not the end of the table.
 *
 * The table carries two Best Buddy entries past 50. maxCP has to stay the
 * ceiling a species reaches *unaided* — it decides Master's 3000 floor, and
 * silently reading level 51 here would lift every maxCP by ~1.5% and quietly
 * change who qualifies.
 */
const LEVEL_50_IDX = 98;
const MAX_CPM = CPM[LEVEL_50_IDX];
if (Math.abs(MAX_CPM - 0.84029999) > 1e-6) {
  throw new Error(`CPM[${LEVEL_50_IDX}] is ${MAX_CPM}, expected the level-50 multiplier`);
}

/**
 * CP at max level with perfect IVs — the ceiling a species can ever reach.
 *
 * Shadow status does not enter this: the ×6/5 attack and ×5/6 defense are
 * combat multipliers, applied in the battle engine, not to the CP formula. A
 * Shadow and its base form share a CP at the same level and IVs, so both are
 * measured against the league floor with the same number.
 */
function maxCP(base) {
  const a = (base.atk + 15) * MAX_CPM;
  const d = (base.def + 15) * MAX_CPM;
  const h = (base.hp + 15) * MAX_CPM;
  return Math.max(10, Math.floor((a * Math.sqrt(d) * Math.sqrt(h)) / 10));
}

// ── manual pool exclusions ─────────────────────────────────────────────────
const exclusions = read('pool-exclusions.json');
const excludedFor = (league) =>
  new Set([...(exclusions.all ?? []), ...(exclusions[league] ?? [])]);

// ── sprite slugs ───────────────────────────────────────────────────────────
// PvPoke species ids are almost exactly pokemondb slugs with underscores, so
// the default transform is underscore → hyphen. These are the cases where
// that guess is wrong. Anything not covered here still renders: Sprite.tsx
// falls back to the dex-numbered PokeAPI image, which is what the whole app
// used before, so a miss degrades to the old behaviour rather than a hole.
const SPRITE_EXCEPTIONS = {
  nidoran_female: 'nidoran-f',
  nidoran_male: 'nidoran-m',
  darmanitan_standard: 'darmanitan',
  darmanitan_galarian_standard: 'darmanitan-galarian',
  deoxys_normal: 'deoxys',
  zacian_hero: 'zacian-hero-of-many-battles',
  zamazenta_hero: 'zamazenta-hero-of-many-battles',
  basculin_red_striped: 'basculin',
  mimikyu_busted: 'mimikyu',
  mimikyu_disguised: 'mimikyu',
  eiscue_ice: 'eiscue',
  morpeko_full_belly: 'morpeko',
  toxtricity_amped: 'toxtricity',
  wishiwashi_solo: 'wishiwashi',
  meloetta_aria: 'meloetta',
  keldeo_ordinary: 'keldeo',
  giratina_altered: 'giratina',
  shaymin_land: 'shaymin',
  aegislash_shield: 'aegislash',
  pumpkaboo_average: 'pumpkaboo',
  gourgeist_average: 'gourgeist',
  indeedee_male: 'indeedee',
  oinkologne_male: 'oinkologne',
  urshifu_single_strike: 'urshifu',
  enamorus_incarnate: 'enamorus',
  tornadus_incarnate: 'tornadus',
  thundurus_incarnate: 'thundurus',
  landorus_incarnate: 'landorus',
};

function spriteSlug(speciesId) {
  if (SPRITE_EXCEPTIONS[speciesId]) return SPRITE_EXCEPTIONS[speciesId];
  return speciesId.replace(/_/g, '-');
}

// ── load ───────────────────────────────────────────────────────────────────
const pokemon = read('pokemon.json');
const moves = read('moves.json');

const MOVE_BY_ID = new Map(moves.map((m) => [m.moveId, m]));

/** Rank + recommended moveset per league, for both base and shadow ids. */
const rankByLeague = new Map(); // leagueId -> Map<speciesId, {rank, moveset}>
for (const lg of LEAGUES) {
  const rows = read(lg.file);
  const m = new Map();
  rows.forEach((r, i) => m.set(r.speciesId, { rank: i + 1, moveset: r.moveset ?? null }));
  rankByLeague.set(lg.id, m);
}

// ── move resolution ────────────────────────────────────────────────────────
const missingMoves = new Set();

function fastMove(id, types) {
  const m = MOVE_BY_ID.get(id);
  if (!m) return missingMoves.add(id), null;
  return {
    id,
    name: m.name,
    // Move type drives the icon and colour in the UI; archetype is PvPoke's
    // own label ("Spam/Bait", "Nuke") and is what players already talk in.
    type: m.type,
    archetype: m.archetype ?? null,
    power: m.power,
    // PvPoke stores cooldown in ms; turns is the 500ms-tick count the sim uses.
    turns: m.turns ?? Math.max(1, Math.round((m.cooldown ?? 500) / 500)),
    energyGain: m.energyGain ?? 0,
    stab: types.includes(m.type) ? 1.2 : 1.0,
  };
}

/**
 * Stat-stage effect carried by a charged move, from the upstream gamemaster.
 *
 * Upstream shape is `buffs: [atkStages, defStages]` with `buffTarget` and
 * `buffApplyChance` alongside it — 91 of 334 moves carry one. Normalised here
 * into a named object so the engine reads fields rather than array indices.
 *
 * This lives in the generator rather than being written into species.json by
 * hand, which is how it arrived on the branch this came from. species.json is
 * generated: hand-edits survive exactly until the next `npm run data`, and
 * then vanish silently with no test to catch it.
 */
function moveBuffs(m) {
  const pair = m.buffs;
  if (!Array.isArray(pair) || pair.length < 2) return undefined;
  const atkStage = Number(pair[0]) || 0;
  const defStage = Number(pair[1]) || 0;
  if (!atkStage && !defStage) return undefined;
  const chance = m.buffApplyChance === undefined ? 1 : Number(m.buffApplyChance);
  return {
    atkStage,
    defStage,
    target: m.buffTarget === 'self' ? 'self' : 'opponent',
    // Upstream ships this as a string ("1", ".1"); a NaN here would silently
    // disable the buff, so fall back to always-on rather than never.
    chance: Number.isFinite(chance) ? chance : 1,
  };
}

// PvPoke's DamageMultiplier.MEGA_BONUS, float32, indexed by Mega Level - 1. The engine reads its own copy.
const MEGA_BONUS = [1, 1.1, 1.2, 1.3].map(Math.fround);

/** `megaLevel`: the Mega Level the holder starts at, which sets a Plus move's bonus (PvPoke's DamageCalculator). */
function chargeMove(id, types, megaLevel = 0) {
  const m = MOVE_BY_ID.get(id);
  if (!m) return missingMoves.add(id), null;
  const buffs = moveBuffs(m);
  return {
    id,
    name: m.name,
    type: m.type,
    archetype: m.archetype ?? null,
    power: m.power,
    energy: m.energy,
    stab: types.includes(m.type) ? 1.2 : 1.0,
    // Omitted entirely when the move has no effect, so the interning key and
    // the emitted JSON stay unchanged for the ~73% of moves without one.
    ...(buffs ? { buffs } : {}),
    ...(m.isMegaMove && megaLevel ? { mega: MEGA_BONUS[megaLevel - 1] } : {}),
  };
}

// ── move interning ─────────────────────────────────────────────────────────
// Keyed by id *and* STAB: the same move is a different object for a species
// that gets same-type bonus and one that doesn't.
const moveTable = {};
const intern = (m) => {
  if (!m) return null;
  const key = `${m.id}|${m.stab}${m.mega ? `|${m.mega}` : ''}`;
  if (!moveTable[key]) moveTable[key] = m;
  return key;
};

// ── form changes ───────────────────────────────────────────────────────────
// Aegislash, Morpeko, Mimikyu, Cramorant and Minior change form mid-battle. PvPoke
// keeps each alternate form as its own (unreleased) entry, so the base species
// carries the forms it can reach, each with the rule that leaves it. The rule
// is PvPoke's `formChange`, trimmed to what the engine reads.
const POKEMON_BY_ID = new Map(pokemon.map((p) => [p.speciesId, p]));
const formRule = (fc) => fc && fc.trigger !== 'none'
  ? {
      trigger: fc.trigger,
      to: fc.alternativeFormId,
      moves: fc.moveIDs ?? (fc.moveId ? [fc.moveId] : ['ANY']),
      ...(fc.amount ? { amount: fc.amount } : {}),
    }
  : null;
function formsOf(p) {
  const forms = {};
  const todo = [p.speciesId];
  while (todo.length) {
    const f = POKEMON_BY_ID.get(todo.pop());
    const rule = formRule(f.formChange);
    const types = (f.types ?? []).filter((t) => t && t !== 'none');
    forms[f.speciesId] = {
      atk: f.baseStats.atk,
      def: f.baseStats.def,
      types,
      fastMoves: (f.fastMoves ?? []).map((id) => intern(fastMove(id, types))),
      chargeMoves: [...(f.chargedMoves ?? []), ...(f.extraChargedMoves ?? [])].map((id) => intern(chargeMove(id, types, (f.tags ?? []).includes('supermega') ? 4 : 3))),
      rule,
      // Stat stages a form arrives with: Mimikyu Busted is -1 Defense.
      ...(f.nativeStatBuffs?.some(Boolean) ? { stages: { atk: f.nativeStatBuffs[0], def: f.nativeStatBuffs[1] } } : {}),
    };
    // Cramorant's "variable" resolves at runtime to whichever of these fits.
    const next = rule?.to === 'variable' ? [`${p.speciesId}_gulping`, `${p.speciesId}_gorging`] : [rule?.to];
    for (const id of next) if (id && POKEMON_BY_ID.has(id) && !(id in forms)) todo.push(id);
  }
  // Morpeko's formChange says `toggle`, but PvPoke never reads that: Hangry has
  // no rule of its own, so once Hangry it stays Hangry. We follow PvPoke.
  return forms;
}

// ── build ──────────────────────────────────────────────────────────────────
// Costume Pikachus (Libre, Pop Star, …) are dropped outright at the user's request: only the base form is kept.
// Species PvPoke leaves unreleased because GO bars them from Trainer Battles, kept anyway so they can be shown
// (a profile favourite, a Report card with a notice). They join no league: membership is presence in a league's
// rankings, which they never have, and the app holds them out of every picker and pool by `showcaseOnly`.
const SHOWCASE_ONLY = new Set(['shedinja']);
// And species a cup ranks before PvPoke marks them released (Hisuian Goodra in Battle Frontier Master): the cup's
// population is its ranking (`npm run cups`), so a ranked entry is one somebody can bring.
const CUP_RANKED = new Set(JSON.parse(fs.readFileSync(path.resolve(HERE, '../src/data/cup-pools.json'), 'utf8')).flatMap((c) => c.ids));
// PvPoke's `duplicate`-tagged entries (Swalot as `swalotm`) are copies of a species it keeps for one cup's rules;
// the species itself is already on the roster, so shipping the copy would list it twice.
const isDuplicate = (p) => (p.tags ?? []).includes('duplicate');
const released = pokemon.filter((p) => (p.released || SHOWCASE_ONLY.has(p.speciesId) || CUP_RANKED.has(p.speciesId)) && !/^pikachu_/.test(p.speciesId) && !isDuplicate(p));
const shadowIds = new Set(released.filter((p) => (p.tags ?? []).includes('shadow')).map((p) => p.speciesId));
const bases = released.filter((p) => !(p.tags ?? []).includes('shadow'));

const species = [];
const skipped = [];

for (const p of bases) {
  const types = (p.types ?? []).filter((t) => t && t !== 'none');
  const fasts = (p.fastMoves ?? []).map((id) => fastMove(id, types)).filter(Boolean);
  // A Mega's extra charged move (its Plus move) is part of its movepool. Other extras, Cramorant's Gulp Missile, are
  // form-change effects rather than picks. PvPoke starts a Super Mega at Mega Level 4.
  const megaLevel = (p.tags ?? []).includes('supermega') ? 4 : 3;
  const plus = (p.extraChargedMoves ?? []).filter((id) => MOVE_BY_ID.get(id)?.isMegaMove);
  const charges = [...(p.chargedMoves ?? []), ...plus].map((id) => chargeMove(id, types, megaLevel)).filter(Boolean);
  // PvPoke's Pokemon.js: a shadow-eligible species can be purified, which
  // teaches Return - in a league whose cap its level-25 CP fits under. The
  // league half of that is applied where movesets are chosen, off level25CP.
  // PvPoke tags a Mega with its base form's `shadoweligible`, but a Shadow cannot Mega Evolve and a Mega is
  // never a Shadow, so neither is eligible nor purifiable here.
  const isMegaForm = /_mega|_primal/.test(p.speciesId);
  const purifiable = !isMegaForm && (p.tags ?? []).includes('shadoweligible') && !charges.some((c) => c.id === 'RETURN');
  if (purifiable) charges.push(chargeMove('RETURN', types));

  // A mon with no usable moveset can't be simulated; drop it rather than ship
  // a row that crashes the battle engine.
  if (!fasts.length || !charges.length) {
    skipped.push(p.speciesId);
    continue;
  }

  const leagueRank = {};
  const shadowRank = {};
  const leagues = [];
  const shadowLeagues = [];
  const cap = maxCP(p.baseStats);
  const isShadowEligible = !isMegaForm && ((p.tags ?? []).includes('shadoweligible') || shadowIds.has(`${p.speciesId}_shadow`));
  let recommended = null;
  const shadowByLeague = {};
  /**
   * PvPoke publishes a recommended set per league, and they genuinely differ:
   * of 787 species ranked in both Great and Ultra, 166 get different charged
   * moves and 49 a different fast move. Collecting only the first league's set
   * meant Ultra and Master were simulated with Great League loadouts.
   */
  const recommendedByLeague = {};

  for (const lg of LEAGUES) {
    const table = rankByLeague.get(lg.id);
    const hit = table.get(p.speciesId);
    if (hit) {
      leagueRank[lg.id] = hit.rank;
      if (hit.moveset) {
        recommendedByLeague[lg.id] = hit.moveset;
        if (!recommended) recommended = hit.moveset;
      }
    }
    // Membership is the ranking itself — `hit` is exactly "PvPoke rates this
    // form in this league" — plus Master's raw-power floor. Shadow shares the
    // floor because Shadow does not change CP.
    const dropped = excludedFor(lg.id);
    const meetsFloor =
      lg.id !== 'master' || cap >= MASTER_MIN_MAX_CP || MASTER_FLOOR_EXEMPT.has(p.speciesId);
    if (hit && meetsFloor && !dropped.has(p.speciesId)) {
      leagues.push(lg.id);
    }
    const sHit = table.get(`${p.speciesId}_shadow`);
    if (sHit) shadowRank[lg.id] = sHit.rank;
    if (sHit?.moveset) shadowByLeague[lg.id] = sHit.moveset;
    // A Shadow is a distinct opponent — ×6/5 attack and ×5/6 defense move its
    // breakpoints and bulkpoints away from the base form's, so it earns its own
    // membership rather than riding along on `leagues`, and its own exclusion
    // ref. Shadow Palkia is Great-ranked where plain Palkia is not.
    if (sHit && isShadowEligible && meetsFloor && !dropped.has(`${p.speciesId}_shadow`)) {
      shadowLeagues.push(lg.id);
    }
  }

  // Default loadout: PvPoke's recommended moveset where we have one (it's the
  // set the community actually runs), otherwise first fast + two cheapest charges.
  const byId = new Map(charges.map((c) => [c.id, c]));
  let defFast = fasts[0];
  let defCharges = [...charges].sort((a, b) => a.energy - b.energy).slice(0, 2);

  if (recommended) {
    const [rf, ...rc] = recommended;
    defFast = fasts.find((f) => f.id === rf) ?? defFast;
    const picked = rc.map((id) => byId.get(id)).filter(Boolean);
    if (picked.length) defCharges = picked.slice(0, 2);
  }

  // Recommended fast move first, so moveIdx 0 is the sensible default.
  const orderedFasts = [defFast, ...fasts.filter((f) => f.id !== defFast.id)];

  // Per-league loadouts, emitted only where a league actually differs from the
  // default pair above. Most species run the same set everywhere, so storing
  // the exceptions keeps species.json from growing a third moveset per row.
  const leagueMoves = {};
  for (const [lgId, set] of Object.entries(recommendedByLeague)) {
    const [rf, ...rc] = set;
    const f = fasts.find((x) => x.id === rf) ?? defFast;
    const cs = rc.map((id) => byId.get(id)).filter(Boolean).slice(0, 2);
    if (!cs.length) continue;
    const same =
      f.id === defFast.id &&
      cs.length === defCharges.length &&
      cs.every((c, i) => c.id === defCharges[i].id);
    if (same) continue;
    leagueMoves[lgId] = {
      fast: intern(f),
      charge: intern(cs[0]),
      charge2: intern(cs[1] ?? null),
    };
  }

  // A Shadow's recommended set is PvPoke's own row for `<id>_shadow`, and it
  // is not always the base form's: Shadow Sableye runs Drain Punch where plain
  // Sableye runs Power Gem, and 116 league rows differ like that. Stored only
  // where it differs from what the base form runs in that league.
  const shadowMoves = {};
  for (const [lgId, set] of Object.entries(shadowByLeague)) {
    const [rf, ...rc] = set;
    const f = fasts.find((x) => x.id === rf) ?? defFast;
    const cs = rc.map((id) => byId.get(id)).filter(Boolean).slice(0, 2);
    if (!cs.length) continue;
    const m = { fast: intern(f), charge: intern(cs[0]), charge2: intern(cs[1] ?? null) };
    const base = leagueMoves[lgId] ?? { fast: intern(defFast), charge: intern(defCharges[0]), charge2: intern(defCharges[1] ?? null) };
    if (m.fast === base.fast && m.charge === base.charge && m.charge2 === base.charge2) continue;
    shadowMoves[lgId] = m;
  }

  species.push({
    id: p.speciesId,
    dex: p.dex,
    name: p.speciesName,
    sprite: spriteSlug(p.speciesId),
    types,
    atk: p.baseStats.atk,
    def: p.baseStats.def,
    hp: p.baseStats.hp,
    maxCP: cap,
    // Widened for search: the regional-form tags and shadoweligible are how
    // people actually filter, and they cost a few bytes each.
    tags: (p.tags ?? []).filter((t) =>
      ['legendary', 'mythical', 'mega', 'regional', 'ultrabeast', 'starter',
       'alolan', 'galarian', 'hisuian', 'paldean', 'shadoweligible', 'supermega'].includes(t)),
    /** Evolution family id, so a search can pull a whole line together. */
    family: p.family?.id ?? null,
    shadowEligible: isShadowEligible,
    fastMoves: orderedFasts.map(intern),
    chargeMoves: charges.map(intern),
    ...(purifiable ? { level25CP: p.level25CP } : {}),
    // Kept for the existing engine/UI shape: the recommended pair.
    chargeMove: intern(defCharges[0]),
    chargeMove2: intern(defCharges[1] ?? null),
    ...(Object.keys(leagueMoves).length ? { leagueMoves } : {}),
    ...(Object.keys(shadowMoves).length ? { shadowMoves } : {}),
    leagues,
    shadowLeagues,
    leagueRank,
    shadowLeagueRank: shadowRank,
    ...(formRule(p.formChange) ? { forms: formsOf(p) } : {}),
    ...(SHOWCASE_ONLY.has(p.speciesId) ? { showcaseOnly: true } : {}),
  });
}

species.sort((a, b) => a.dex - b.dex || a.id.localeCompare(b.id));

// Evolution lines. `family` is too coarse for "what can this catch become": Alolan Vulpix shares FAMILY_VULPIX but
// never becomes Kantonian Ninetales. So walk PvPoke's parent/evolutions links, over every entry so a form we don't
// ship still connects its neighbours (Spewpa, Cosmoem). Most Megas carry no links, hence the suffix.
{
  const root = new Map();
  const find = (x) => {
    if (!root.has(x)) root.set(x, x);
    while (root.get(x) !== x) x = root.get(x);
    return x;
  };
  const join = (a, b) => root.set(find(a), find(b));
  // A link between two different named families is an upstream typo, not an evolution: PvPoke lists Carkol's parent
  // as Boltund, which merged Yamper and Boltund into Coalossal's line. `family` is too coarse to build lines from,
  // but it is still a reliable veto. Entries with no family id (Gastrodon, Phione, Silvally) still link.
  const familyOf = new Map(pokemon.map((p) => [p.speciesId, p.family?.id]));
  const link = (a, b) => {
    const fa = familyOf.get(a);
    const fb = familyOf.get(b);
    if (fa && fb && fa !== fb) return;
    join(a, b);
  };
  for (const p of pokemon) {
    if (p.speciesId.endsWith('_shadow')) continue;
    if (p.family?.parent) link(p.speciesId, p.family.parent);
    for (const e of p.family?.evolutions ?? []) link(p.speciesId, e);
    const base = p.speciesId.replace(/_(mega(_[xy])?|primal)$/, '');
    if (base !== p.speciesId) join(p.speciesId, base);
  }
  const sizes = new Map();
  for (const s of species) sizes.set(find(s.id), (sizes.get(find(s.id)) ?? 0) + 1);
  for (const s of species) if (sizes.get(find(s.id)) > 1) s.line = find(s.id);
}

// Curated default opponents per league: the top of each ranking that's in our roster.
const byId = new Map(species.map((s) => [s.id, s]));
const opponents = {};
for (const lg of LEAGUES) {
  const table = rankByLeague.get(lg.id);
  opponents[lg.id] = [...table.entries()]
    .filter(([id]) => byId.has(id))
    .sort((a, b) => a[1].rank - b[1].rank)
    .slice(0, CURATED_PER_LEAGUE)
    .map(([id]) => id);
}

const out = { moves: moveTable, species };

// A stable identity for this data build. Taken over the payload with the key
// order the writer already fixes, so regenerating unchanged inputs yields the
// same rev — `verify-data` asserts species.json is byte-identical across
// rebuilds and this must not be what breaks it.
const payload = JSON.stringify({ moves: out.moves, species: out.species });
out.dataRev = createHash('sha256').update(payload).digest('hex').slice(0, 16);

fs.writeFileSync(path.join(OUT, 'species.json'), JSON.stringify(out));
fs.writeFileSync(path.join(OUT, 'opponents.json'), JSON.stringify(opponents, null, 2));

// ── report ─────────────────────────────────────────────────────────────────
const shadowCount = species.filter((s) => s.shadowEligible).length;
const formCount = species.filter((s) => s.id.includes('_')).length;
const embedded = species.reduce((n, s) => n + s.fastMoves.length + s.chargeMoves.length, 0);
console.log(`species.json    ${species.length} entries (${formCount} alternate forms, ${shadowCount} shadow-eligible)`);
console.log(`  moves         ${Object.keys(moveTable).length} interned, ${embedded} references`);
for (const lg of LEAGUES) {
  const n = species.filter((s) => s.leagues.includes(lg.id)).length;
  const sn = species.filter((s) => s.shadowLeagues.includes(lg.id)).length;
  console.log(`  ${lg.id.padEnd(7)} ${String(n + sn).padStart(4)} opponents (${n} base + ${sn} shadow), ${opponents[lg.id].length} curated`);
}
{
  // Exclusion ids are refs: `palkia` drops the base form, `palkia_shadow` the
  // Shadow. Resolve through the suffix before checking an id is real, or every
  // Shadow ref reads as a typo.
  const ids = new Set(species.map((s) => s.id));
  const known = (ref) =>
    ids.has(ref) || (ref.endsWith('_shadow') && ids.has(ref.slice(0, -'_shadow'.length)));
  const listed = [...new Set([...(exclusions.all ?? []), ...LEAGUES.flatMap((l) => exclusions[l.id] ?? [])])];
  const dropped = listed.filter(known);
  const unknown = listed.filter((ref) => !known(ref));
  if (dropped.length) console.log(`manual exclusions: ${dropped.length} applied`);
  if (unknown.length) console.log(`WARNING exclusions matching no species: ${unknown.join(', ')}`);
}
if (skipped.length) console.log(`skipped ${skipped.length} with no usable moveset: ${skipped.slice(0, 8).join(', ')}${skipped.length > 8 ? ' …' : ''}`);
if (missingMoves.size) console.log(`WARNING unresolved move ids: ${[...missingMoves].join(', ')}`);

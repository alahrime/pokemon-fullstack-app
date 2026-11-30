// Daydream Destinations: every meta piece vs every other on PvPoke's preview moveset, 7 shield/energy scenarios.
// Same matrix as universe2.ts; pieces come from the preview Great League ranking instead of matrix4.json.
// Format: Play! Pokemon Championship Series = no Megas, Minior banned (PvPoke's championshipseries cup), Mimikyu now legal.
import { readFileSync, writeFileSync } from 'node:fs';
import { speciesOf } from '../../../app/src/lib/data';
import { battle, bestSpreadFor, mkBattleMon } from '../../../app/src/lib/engine';
import { rating, startingEnergy } from '../../../app/src/lib/scenarios';
const lg = 'great' as const;
const S = process.env.S!, TOP = +(process.env.TOP ?? 130);
const RANK = JSON.parse(readFileSync(`${S}/rankings-1500-preview.json`, 'utf8')) as { speciesId: string; moveset: string[] }[];
const OLD = JSON.parse(readFileSync(`${S}/rankings-1500-current.json`, 'utf8')) as { speciesId: string; moveset: string[] }[];
const logged = readFileSync(`${S}/log-nomega.txt`, 'utf8').split(/\s+/).filter(Boolean);
const ms = Object.fromEntries(RANK.map((r) => [r.speciesId, r.moveset]));
const extra = (process.env.EXTRA ?? '').split(',').filter(Boolean);
const U = [...new Set([...RANK.slice(0, TOP).map((r) => r.speciesId), ...logged, ...extra, 'dunsparce#ASTONISH', 'dunsparce#ROLLOUT'])]
  .filter((r) => { const id = r.split('#')[0]; const ok = !!speciesOf(id) && !!ms[id]; if (!ok) console.log('skip', r); return ok; })
  .filter((r) => r !== 'dunsparce' && !/_mega|_primal|^minior/.test(r));
const mon = (ref: string) => {
  const [id, fo] = ref.split('#'); const sp = speciesOf(id)!;
  const [f, ...c] = ms[id];
  const fast = sp.fastMoves.find((x) => x.id === (fo ?? f))!;
  // super megas list a third (Plus) move; the engine and PvPoke's 3v3 both run two charged moves, so keep the best two PvPoke lists first
  const charges = c.slice(0, 2).map((n) => sp.chargeMoves.find((x) => x.id === n)!);
  if (!fast || charges.some((x) => !x)) throw new Error(`moves missing for ${ref}: ${ms[id]}`);
  return { m: mkBattleMon(bestSpreadFor(id, lg, true), fast, charges, sp.types), names: [fast, ...charges].map((x) => x.name), ids: [fast, ...charges].map((x) => x.id), dex: sp.dex, mega: /_mega|_primal/.test(id) };
};
const M = U.map(mon);
const one = (A: any, B: any, sa: number, sb: number, ka = 0, kb = 0) => { let s = 0; for (const pol of ['always', 'read'] as const)
  s += rating(battle(A, B, sa, sb, startingEnergy(A, ka), startingEnergy(B, kb), false, true, undefined, undefined, pol, pol), sa, sb); return s / 2; };
const SC: Record<string, [number, number, number, number]> = { s00: [0, 0, 0, 0], s01: [0, 1, 0, 0], s11: [1, 1, 0, 0], s22: [2, 2, 0, 0], sw: [1, 1, 0, 1], ch: [1, 1, 1, 0], c0e: [0, 0, 1, 0] };
const R: Record<string, number[][]> = {}; const t0 = Date.now();
for (const [k, [sa, sb, ka, kb]] of Object.entries(SC)) R[k] = M.map((a) => M.map((b) => Math.round(one(a.m, b.m, sa, sb, ka, kb))));
const rankOf = (L: any[], u: string) => L.findIndex((r) => r.speciesId === u.split('#')[0]) + 1;
writeFileSync(`${S}/universe-dd.json`, JSON.stringify({ U, moves: M.map((x) => x.names), ids: M.map((x) => x.ids), dex: M.map((x) => x.dex), mega: M.map((x) => x.mega), R,
  rank: U.map((u) => rankOf(RANK, u)), oldRank: U.map((u) => rankOf(OLD, u)) }));
console.log(U.length, 'pieces,', U.length ** 2 * 14, 'battles in', ((Date.now() - t0) / 1000).toFixed(0), 's');

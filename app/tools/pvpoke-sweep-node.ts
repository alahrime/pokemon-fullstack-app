/**
 * Re-record data-src/pvpoke-sweep-1500.json on the vendored PvPoke engine.
 *
 * The Node counterpart of pvpoke-sweep.js (which runs in a pvpoke.com page):
 * the same loop over the top 50 of data-src/rankings-1500.json, every pair at
 * 0, 1 and 2 shields, PvPoke's default IVs and levels and its recommended
 * movesets, but driven through app/vendor/pvpoke and the trimmed gamemaster
 * the app ships - exactly what `npm run parity` scores as option A. Run it
 * after refreshing either:
 *
 *   cd app && ./node_modules/.bin/esbuild tools/pvpoke-sweep-node.ts --bundle \
 *     --platform=node --format=esm --outfile=node_modules/.cache/sweep.mjs \
 *     --log-level=warning && node node_modules/.cache/sweep.mjs
 *
 * Writes the fixture in place, checksum included; `npm run parity` verifies it.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PVPOKE_FILES, loadPvPoke } from '../src/lib/pvpoke';

const root = resolve(process.cwd(), '..');
const read = (p: string) => readFileSync(resolve(root, p), 'utf8');

const pvpoke = loadPvPoke(
  Object.fromEntries(PVPOKE_FILES.map((f) => [f, read(`app/vendor/pvpoke/${f}.js`)])) as never,
  JSON.parse(read('app/src/data/pvpoke-gamemaster.json')),
);
const rankings = JSON.parse(read('data-src/rankings-1500.json')) as { speciesId: string; moveset: string[] }[];
const TOP = rankings.slice(0, 50).map((r) => [r.speciesId, ...r.moveset.slice(0, 3)]);

const ivs: Record<string, number[]> = {};
const rs = [0, 1, 2].map((sh) => {
  const out: string[] = [];
  for (let i = 0; i < TOP.length; i++)
    for (let j = i + 1; j < TOP.length; j++) {
      const b = new pvpoke.Battle();
      b.setCP(1500);
      const mk = (t: string[], k: number) => {
        const p = new pvpoke.Pokemon(t[0], k, b);
        p.initialize(1500);
        p.selectMove('fast', t[1]);
        p.selectMove('charged', t[2], 0);
        p.selectMove('charged', t[3], 1);
        p.setShields(sh);
        return p;
      };
      const A = mk(TOP[i], 0), B = mk(TOP[j], 1);
      b.setNewPokemon(A, 0);
      b.setNewPokemon(B, 1);
      b.simulate();
      ivs[TOP[i][0]] = [A.level, A.ivs.atk, A.ivs.def, A.ivs.hp];
      ivs[TOP[j][0]] = [B.level, B.ivs.atk, B.ivs.def, B.ivs.hp];
      out.push(`${A.hp} ${B.hp}`);
    }
  return out;
});
let ck = 0, k = 0;
for (const r of rs) for (const x of r) {
  const [a, b] = x.split(' ').map(Number);
  ck = (ck + ++k * (a * 1000 + b)) % 1000000007;
}

const commit = /at commit `([0-9a-f]+)`/.exec(read('app/vendor/pvpoke/README.md'))?.[1] ?? '?';
const fixture = {
  _readme: [
    `PvPoke's own battle engine (app/vendor/pvpoke at ${commit}), run with app/tools/pvpoke-sweep-node.ts,`,
    "over the top 50 of rankings-1500.json: every pair at 0, 1 and 2 shields, PvPoke's",
    'default IVs and levels, recommended movesets, optimised move timing (its default).',
    "r[shields] lists 'hpA hpB' per pair in loop order (i < j). ck is the checksum of r.",
    'Scored by: cd app && npm run parity. Regenerate when data-src or the vendored engine is refreshed.',
  ],
  generated: new Date().toISOString().slice(0, 10),
  league: 1500,
  top: TOP,
  ivs,
  ck,
  r: rs.map((r) => r.join(',')),
};
writeFileSync(resolve(root, 'data-src/pvpoke-sweep-1500.json'), JSON.stringify(fixture));
console.log(`pvpoke-sweep-1500.json  ${TOP.length} species, ${k} battles, ck ${ck}`);

/**
 * Re-records data-src/pvpoke-sweep-1500.json in node, for when pvpoke.com is out of reach.
 *
 * It is tools/pvpoke-sweep.js's loop run on the vendored engine (app/vendor/pvpoke) and the app's trimmed
 * gamemaster, through the same loader the app uses. That is PvPoke's own code on PvPoke's own data, so it records
 * what the site would — provided vendor/pvpoke is a fresh, unmodified copy of upstream (see its README). Refresh
 * the vendored engine first, or this records the old engine's results against new data.
 *
 *   cd app && ./node_modules/.bin/esbuild tools/pvpoke-sweep-node.ts --bundle --platform=node --format=esm \
 *     --outfile=node_modules/.cache/sweep.mjs --log-level=warning && node node_modules/.cache/sweep.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PVPOKE_FILES, loadPvPoke } from '../src/lib/pvpoke';

const root = resolve(process.cwd(), '..');
const pvpoke = loadPvPoke(
  Object.fromEntries(PVPOKE_FILES.map((f) => [f, readFileSync(resolve(root, 'app/vendor/pvpoke', f + '.js'), 'utf8')])) as never,
  JSON.parse(readFileSync(resolve(root, 'app/src/data/pvpoke-gamemaster.json'), 'utf8')),
);
const rankings = JSON.parse(readFileSync(resolve(root, 'data-src/rankings-1500.json'), 'utf8')) as { speciesId: string; moveset: string[] }[];
const TOP = rankings.slice(0, 50).map((r) => [r.speciesId, ...r.moveset]);

const ivs: Record<string, number[]> = {};
const run = (sh: number) => {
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
};
const rs = [0, 1, 2].map(run);
let ck = 0, k = 0;
for (const r of rs) for (const x of r) { const [a, b] = x.split(' ').map(Number); k++; ck = (ck + k * (a * 1000 + b)) % 1000000007; }

const file = resolve(root, 'data-src/pvpoke-sweep-1500.json');
const prev = JSON.parse(readFileSync(file, 'utf8')) as { _readme: string[] };
const _readme = [
  "PvPoke's own battle engine (app/vendor/pvpoke, the commit its README pins) on the app's trimmed gamemaster,",
  'recorded with app/tools/pvpoke-sweep-node.ts (or on pvpoke.com with app/tools/pvpoke-sweep.js when the vendored',
  "copy is current), over the top 50 of rankings-1500.json: every pair at 0, 1 and 2 shields, PvPoke's",
  ...prev._readme.slice(prev._readme.findIndex((l) => l.startsWith('default IVs'))),
];
const out = { _readme, generated: new Date().toISOString().slice(0, 10), league: 1500, top: TOP, ivs, ck, r: rs.map((r) => r.join(',')) };
writeFileSync(file, JSON.stringify(out));
console.log(`wrote ${file}: ${TOP.length} species, ${k} battles, ck ${ck}`);

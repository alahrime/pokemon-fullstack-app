// Daydream Destinations EXHAUSTIVE sweep: every legal team of 3 in universe-dd.json, on each of its three leads, plays a full
// 3v3 game (g3m.ts = g3.ts + an exact fight memo) against every strategy in field-dd.json.
// Legal = three distinct Pokedex numbers (Alolan/Kanto, Shadow/plain collide); the universe holds no Megas and no Minior.
// Teams are enumerated i<j<k over the universe and cut into NSHARD contiguous blocks (one per cloud session), each block
// into NSUB contiguous sub-blocks (one per process). Output, appended so a killed run resumes where it stopped:
//   <OUT>/out-<shard>-<sub>.tsv   i j k <TAB> lead0 values <TAB> lead1 values <TAB> lead2 values   (values x1000 vs each field strategy)
import { readFileSync, appendFileSync, existsSync, mkdirSync } from 'node:fs';
import { game } from './g3m';
const S = process.env.S!, shard = +process.env.SHARD!, nsh = +process.env.NSHARD!, sub = +(process.env.SUB ?? 0), nsub = +(process.env.NSUB ?? 1);
const uni = JSON.parse(readFileSync(`${S}/universe-dd.json`, 'utf8'));
// FIELD: the columns to play (default field-dd.json, round 0); a list of {A, w} or of bare strategies. OUT: output dir.
const field: { A: string[] }[] = JSON.parse(readFileSync(`${S}/${process.env.FIELD ?? 'field-dd.json'}`, 'utf8')).map((f: any) => (Array.isArray(f) ? { A: f } : f));
const OUTD = `${S}/${process.env.OUT ?? 'sweep'}`;
const U: string[] = uni.U, dex: number[] = uni.dex, N = U.length;
const all: [number, number, number][] = [];
for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) for (let k = j + 1; k < N; k++)
  if (dex[i] !== dex[j] && dex[i] !== dex[k] && dex[j] !== dex[k]) all.push([i, j, k]);
const cut = (n: number, p: number, q: number) => [Math.floor((n * p) / q), Math.floor((n * (p + 1)) / q)];
const [s0, s1] = cut(all.length, shard, nsh); const blk = all.slice(s0, s1);
const [b0, b1] = cut(blk.length, sub, nsub); const subblk = blk.slice(b0, b1);
// PART/NPART cut the sub-block again: a work unit for dd-daemon.sh (shard x sub x part), small enough to steal late in a round.
const part = +(process.env.PART ?? 0), npart = +(process.env.NPART ?? 1);
const [p0, p1] = cut(subblk.length, part, npart); const mine = subblk.slice(p0, p1);
mkdirSync(OUTD, { recursive: true });
const out = npart > 1 ? `${OUTD}/out-${shard}-${sub}-${part}.tsv` : `${OUTD}/out-${shard}-${sub}.tsv`;
// Resume by the teams present, not by line count: a file can hold duplicated rows and still miss teams in the middle
// (an output replaced under a running unit did exactly that), and counting lines would then skip the gap for ever.
const present = new Set(existsSync(out) ? readFileSync(out, 'utf8').split('\n').filter((l) => l.split('\t').length === 4).map((l) => l.split('\t')[0]) : []);
const todo = mine.filter(([i, j, k]) => !present.has(`${i} ${j} ${k}`));
console.log(`shard ${shard}/${nsh} sub ${sub}/${nsub} part ${part}/${npart}: ${mine.length} of ${all.length} teams, ${mine.length - todo.length} already done, field ${field.length}`);
const t0 = Date.now(); let buf = '';
for (let q = 0; q < todo.length; q++) {
  const [i, j, k] = todo[q], T = [U[i], U[j], U[k]];
  const leads = [[T[0], T[1], T[2]], [T[1], T[0], T[2]], [T[2], T[0], T[1]]];
  buf += `${i} ${j} ${k}\t` + leads.map((A) => field.map((f) => Math.round(game(A, f.A).v * 1000)).join(' ')).join('\t') + '\n';
  if ((q + 1) % 25 === 0 || q === todo.length - 1) { appendFileSync(out, buf); buf = '';
    const r = (q + 1) / ((Date.now() - t0) / 1000); if ((q + 1) % 500 === 0 || q === todo.length - 1) console.log(`  ${q + 1}/${todo.length} teams, ${r.toFixed(2)} teams/s, eta ${((todo.length - q - 1) / r / 3600).toFixed(2)} h`); }
}
console.log('DONE', out);

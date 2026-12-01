// Exhaustive double oracle, one round (Daydream Destinations). Reads the pool and adds challengers from the last sweep,
// plays every new pool pair in full 3v3 (g3m, worker threads), solves the pool's equilibrium, and writes the new field.
//   S=<daydream dir> ROUND=<r> NW=4 NADD=200 node dd-round.mjs
// Inputs:  rounds/pool.json            [strategy, ...]  strategy = [lead, back, back]
//          rounds/pay.tsv              "A|B<TAB>v" game memo (A's value), grows every round
//          rounds/columns.json         every strategy ever swept as a column, in sweep order
//          rounds/challengers-<r>.json strategies to add this round (written by dd-rank.py from the sweep)
// Outputs: rounds/field-<r>.json       equilibrium support [{A, w}] (share > 0.2%)
//          rounds/new-columns-<r>.json field strategies that still need a sweep column
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { readFileSync, writeFileSync, appendFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { game } from './g3m';
const S = process.env.S!, R = +process.env.ROUND!, D = `${S}/rounds`;
if (!isMainThread) {
  parentPort!.on('message', (jobs: [string[], string[]][]) => parentPort!.postMessage(jobs.map(([a, b]) => game(a, b).v)));
} else {
  const NW = +(process.env.NW ?? 4);
  const k = (A: string[]) => A.join(',');
  const pool: string[][] = JSON.parse(readFileSync(`${D}/pool.json`, 'utf8'));
  const seen = new Set(pool.map(k));
  const ch: string[][] = existsSync(`${D}/challengers-${R}.json`) ? JSON.parse(readFileSync(`${D}/challengers-${R}.json`, 'utf8')) : [];
  for (const A of ch) if (!seen.has(k(A))) { seen.add(k(A)); pool.push(A); }
  const pay = new Map<string, number>();
  if (existsSync(`${D}/pay.tsv`)) for (const l of readFileSync(`${D}/pay.tsv`, 'utf8').split('\n')) { const [p, v] = l.split('\t'); if (p) pay.set(p, +v); }
  const jobs: [string[], string[]][] = [];
  for (let i = 0; i < pool.length; i++) for (let j = i + 1; j < pool.length; j++) if (!pay.has(`${k(pool[i])}|${k(pool[j])}`) && !pay.has(`${k(pool[j])}|${k(pool[i])}`)) jobs.push([pool[i], pool[j]]);
  console.log(`round ${R}: pool ${pool.length} (+${ch.length} challengers), ${jobs.length} new games`);
  const workers = Array.from({ length: NW }, () => new Worker(fileURLToPath(import.meta.url), { env: process.env }));
  const t0 = Date.now(); let next = 0, done = 0;
  await Promise.all(workers.map((w) => new Promise<void>((res) => {
    const go = () => { if (next >= jobs.length) return res(); const s = next; next += 50; const part = jobs.slice(s, s + 50);
      w.once('message', (r: number[]) => { let buf = ''; r.forEach((v, q) => { const p = `${k(part[q][0])}|${k(part[q][1])}`; pay.set(p, v); buf += `${p}\t${v.toFixed(4)}\n`; });
        appendFileSync(`${D}/pay.tsv`, buf); done += r.length; if (done % 5000 < 50) console.log(`  ${done}/${jobs.length} games, ${((Date.now() - t0) / 1000).toFixed(0)}s`); go(); });
      w.postMessage(part); };
    go();
  })));
  workers.forEach((w) => w.terminate());
  const n = pool.length, P = pool.map((a) => pool.map((b) => { if (a === b) return 0.5; const x = pay.get(`${k(a)}|${k(b)}`); return x !== undefined ? x : 1 - pay.get(`${k(b)}|${k(a)}`)!; }));
  // fictitious play
  const cum = new Float64Array(n), cnt = new Float64Array(n); let c = 0, T = 0;
  for (let it = 0; it < 200000; it++) { cnt[c]++; T++; for (let i = 0; i < n; i++) cum[i] += P[i][c]; let b = 0; for (let i = 1; i < n; i++) if (cum[i] > cum[b]) b = i; c = b; }
  const x = Array.from(cnt, (v) => v / T), edge = Math.max(...cum) / T - 0.5;
  const field = pool.map((A, i) => ({ A, w: x[i] })).filter((f) => f.w > 0.002).sort((a, b) => b.w - a.w);
  const cols: string[][] = JSON.parse(readFileSync(`${D}/columns.json`, 'utf8')); const have = new Set(cols.map(k));
  const fresh = field.filter((f) => !have.has(k(f.A))).map((f) => f.A);
  writeFileSync(`${D}/pool.json`, JSON.stringify(pool));
  writeFileSync(`${D}/field-${R}.json`, JSON.stringify(field, null, 0));
  writeFileSync(`${D}/new-columns-${R}.json`, JSON.stringify(fresh));
  console.log(`round ${R}: equilibrium support ${field.length} (share ${(field.reduce((a, f) => a + f.w, 0) * 100).toFixed(1)}%), in-pool edge ${(edge * 100).toFixed(2)}%, ${fresh.length} new columns to sweep`);
  field.forEach((f) => console.log(`  ${(f.w * 100).toFixed(1)}%  ${f.A.join(' / ')}${have.has(k(f.A)) ? '' : '  [new]'}`));
}

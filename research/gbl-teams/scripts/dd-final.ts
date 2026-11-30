// Daydream Destinations final scoring (g3run3.ts on the dd files). Every candidate team, on EACH of its three leads,
// plays the equilibrium of meta-dd-out.json (92% of share) and the logged non-Mega teams; the best line is kept.
// Shards: SHARD=0..N-1 NSHARD=N S=<daydream dir> UNI=universe-dd.json NCAND=<teams>. Writes final-dd-<shard>.json.
import { readFileSync, writeFileSync } from 'node:fs';
import { game, line } from './g3';
const S = process.env.S!, shard = +process.env.SHARD!, nsh = +process.env.NSHARD!, NC = +(process.env.NCAND ?? 120);
const m = JSON.parse(readFileSync(`${S}/meta-dd-out.json`, 'utf8'));
const eq = m.strat.map((A: string[], i: number) => ({ A, share: m.share[i] })).filter((t: any) => t.share > 0.003).sort((a: any, b: any) => b.share - a.share);
let cum = 0; const eqTop = eq.filter((t: any) => (cum += t.share) <= 0.92 || cum - t.share < 0.92);
const uni = JSON.parse(readFileSync(`${S}/universe-dd.json`, 'utf8'));
const LOG = readFileSync(`${S}/log-nomega.txt`, 'utf8').trim().split('\n').map((l) => l.trim().split(/\s+/).map((x) => (x === 'dunsparce' ? 'dunsparce#ROLLOUT' : x)))
  .filter((t) => t.length === 3 && t.every((x) => uni.U.includes(x)));
const key = (t: string[]) => t.slice().sort().join();
const best = new Map<string, { A: string[]; f: number }>();
m.strat.forEach((A: string[], i: number) => { const k = key(A); if (!best.has(k) || best.get(k)!.f < m.fitEq[i]) best.set(k, { A, f: m.fitEq[i] }); });
const extra: string[][] = (process.env.EXTRA_TEAMS ?? '').split(';').filter(Boolean).map((t) => t.split(','));
const teams: string[][] = [...[...best.values()].sort((a, b) => b.f - a.f).slice(0, NC).map((x) => x.A), ...extra];
const leads = (t: string[]) => [0, 1, 2].map((L) => [t[L], ...t.filter((_, i) => i !== L)]);
const res: any[] = [];
teams.forEach((T, ci) => {
  if (ci % nsh !== shard) return;
  const byLead = leads(T).map((A) => {
    const vs = (B: string[]) => { const g: any = game(A, B, true);
      const ia = g.xA.indexOf(Math.max(...g.xA)), ib = g.xB.indexOf(Math.max(...g.xB));
      const ln = line(A, B, g.OA[ia], g.OB[ib]);
      return { B, v: g.v, plan: g.OA.map((o: any, i: number) => [o.join(':'), g.xA[i]]).filter((x: any) => x[1] > 0.02), win: ln.win }; };
    return { A, eq: eqTop.map((t: any) => ({ ...vs(t.A), w: t.share })), log: LOG.map(vs) };
  });
  res.push({ team: T, byLead });
  console.log('shard', shard, res.length);
});
writeFileSync(`${S}/final-dd-${shard}.json`, JSON.stringify(res));
console.log('shard', shard, 'done', res.length, 'of', teams.length, 'eq teams', eqTop.length, 'log teams', LOG.length);

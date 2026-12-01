# Exhaustive double oracle, ranking step: every legal team of 3 vs the round's equilibrium field, from all sweep columns.
#   python3 dd-rank.py <round> [NADD]      (run from the daydream dir)
# Columns: round 0 = field-dd.json (sweep/out-*.tsv); round r>0 = rounds/new-columns-<r>.json (sweep-r<r>/out-*.tsv).
# Every team line holds its three leads' values vs that round's columns; rounds/columns.json is their concatenation.
# Writes rounds/rank-<r>.tsv.gz (all teams), rounds/summary-<r>.json (for the app), rounds/challengers-<r+1>.json, and prints
# the convergence check: the best any legal team does against the mix (an equilibrium holds every team to ~0.50).
import glob, gzip, json, os, sys
import numpy as np
R = int(sys.argv[1]); NADD = int(sys.argv[2]) if len(sys.argv) > 2 else 200
uni = json.load(open('universe-dd.json')); U = uni['U']; MV = dict(zip(U, uni['moves']))
cols = json.load(open('rounds/columns.json')); ck = {','.join(c): i for i, c in enumerate(cols)}
def load(r):
    cache = f'rounds/vals-{r}.npz'
    if os.path.exists(cache): z = np.load(cache); return z['ijk'], z['v']
    d = 'sweep' if r == 0 else f'sweep-r{r}'
    rows = {}
    for f in sorted(glob.glob(f'{d}/out-*.tsv')):
        for line in open(f):
            p = line.rstrip('\n').split('\t')
            if len(p) != 4: continue
            rows[p[0]] = [np.array(s.split(), dtype=np.int16) for s in p[1:]]
    keys = sorted(rows, key=lambda s: tuple(map(int, s.split())))
    ijk = np.array([list(map(int, s.split())) for s in keys], dtype=np.int16)
    v = np.stack([np.stack(rows[s]) for s in keys])          # teams x 3 leads x columns-of-round
    np.savez_compressed(cache, ijk=ijk, v=v); return ijk, v
parts = []; ijk0 = None; r = 0
while r == 0 or os.path.exists(f'rounds/new-columns-{r}.json'):
    if r > 0 and not json.load(open(f'rounds/new-columns-{r}.json')): r += 1; continue
    if r > 0 and not glob.glob(f'sweep-r{r}/out-*.tsv') and not os.path.exists(f'rounds/vals-{r}.npz'): break
    ijk, v = load(r)
    if ijk0 is None: ijk0 = ijk
    assert len(ijk) == len(ijk0) and (ijk == ijk0).all(), f'round {r} sweep does not cover the same teams'
    parts.append(v); r += 1
V = np.concatenate(parts, axis=2); assert V.shape[2] == len(cols), (V.shape, len(cols))
field = json.load(open(f'rounds/field-{R}.json'))
idx = [ck[','.join(f['A'])] for f in field]; w = np.array([f['w'] for f in field]); w /= w.sum()
F = V[:, :, idx].astype(np.float32) / 1000                    # teams x leads x field
val = F @ w; win = (F > 0.5).astype(np.float32) @ w; worst = F.min(axis=2)
bl = val.argmax(axis=1); t = np.arange(len(val))
bv, bw, bwo = val[t, bl], win[t, bl], worst[t, bl]
order = np.argsort(-bv)
def team(n): i, j, k = map(int, ijk0[n]); L = [(i, j, k), (j, i, k), (k, i, j)][bl[n]]; return [U[x] for x in L]
with gzip.open(f'rounds/rank-{R}.tsv.gz', 'wt') as o:
    o.write('rank\tlead\tback1\tback2\tvalue\twin\tworst\n')
    for q, n in enumerate(order, 1): o.write(f'{q}\t' + '\t'.join(team(n)) + f'\t{bv[n]:.4f}\t{bw[n]:.4f}\t{bwo[n]:.3f}\n')
pool = {','.join(A) for A in json.load(open('rounds/pool.json'))}
ch = [team(n) for n in order if ','.join(team(n)) not in pool][:NADD]
json.dump(ch, open(f'rounds/challengers-{R + 1}.json', 'w'))
best = float(bv[order[0]]); above = int((bv > 0.515).sum()); above52 = int((bv > 0.52).sum())
summary = {'round': R, 'teams': int(len(bv)), 'columns': len(cols),
           'field': [{'team': f['A'], 'share': round(f['w'], 4)} for f in field],
           'bestValue': round(best, 4), 'above515': above, 'above52': above52, 'converged': best <= 0.515,
           'top': [{'team': team(n), 'value': round(float(bv[n]), 4), 'win': round(float(bw[n]), 4), 'worst': round(float(bwo[n]), 3)} for n in order[:50]],
           'moves': {u: MV[u] for n in order[:50] for u in team(n)} | {u: MV[u] for f in field for u in f['A']}}
json.dump(summary, open(f'rounds/summary-{R}.json', 'w'))
print(f'round {R}: {len(bv)} teams x {V.shape[2]} columns; best response value {best:.4f} ({" / ".join(team(order[0]))}); '
      f'{above} teams > 0.515, {above52} > 0.52 -> {"CONVERGED" if best <= 0.515 else "not converged"}; {len(ch)} challengers written')
for n in order[:15]: print(f'  {bv[n]:.4f} win {bw[n]*100:5.1f}% worst {bwo[n]:.2f}  ' + ' / '.join(team(n)))

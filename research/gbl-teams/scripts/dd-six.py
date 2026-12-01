# Show 6 / Pick 3 building block, from the exhaustive sweep. Run from the daydream dir after dd-rank.py <round>.
#
# In Show 6 you see the opponent's six, then bring 3 of yours (and a lead). The sweep holds, for EVERY legal team of 3 on
# EVERY lead, its full 3v3 value vs each field strategy. So a six S answers field strategy f with its best member:
#     pick(S, f) = max over the 20 triples T of S, and T's 3 leads, of value(T, f)
# Two scores per six, both field-weighted:
#     pick-win   share of the field some triple in S beats            (coverage: "do I always have an answer?")
#     pick-value mean of pick(S, f)                                   (margin)
# and two robustness checks: worst  = min over f of pick(S, f), and depth = how many field strategies S beats with >= 2
# DIFFERENT triples (an answer that survives the opponent anticipating your obvious pick).
# This is optimistic about information (it assumes you read their exact 3 and lead from their six), so it ranks sixes by how
# completely they cover the meta; the next step plays shortlisted sixes against meta sixes in full 20x20 pick games.
#
# Search: every legal six formed from two disjoint triples among the top TOPT triples (by field win), then a hill-climb
# that swaps single members against the whole 152-piece universe until no swap improves pick-win (then pick-value).
import glob, json, itertools, os, sys
import numpy as np
# Usage: python3 dd-six.py <round> [TOPT]   (after dd-rank.py <round>, which caches every round's columns in rounds/vals-*.npz)
R = int(sys.argv[1]); TOPT = int(sys.argv[2]) if len(sys.argv) > 2 else 400
uni = json.load(open('universe-dd.json')); U = uni['U']; dex = uni['dex']; N = len(U)
cols = json.load(open('rounds/columns.json')); ck = {','.join(c): i for i, c in enumerate(cols)}
field = json.load(open(f'rounds/field-{R}.json')); w = np.array([f['w'] for f in field]); w /= w.sum(); F = len(field)
nm = lambda u: u.replace('_shadow', ' (S)').replace('#ROLLOUT', ' (Rollout)').replace('#ASTONISH', ' (Astonish)')
parts, r = [], 0
while os.path.exists(f'rounds/vals-{r}.npz') or (r > 0 and os.path.exists(f'rounds/new-columns-{r}.json')):
    if os.path.exists(f'rounds/vals-{r}.npz'): z = np.load(f'rounds/vals-{r}.npz'); ijk = z['ijk']; parts.append(z['v'])
    r += 1
Vall = np.concatenate(parts, axis=2); assert Vall.shape[2] == len(cols)
idx = [ck[','.join(f['A'])] for f in field]
V = Vall[:, :, idx].max(axis=1)                               # best lead per field strategy (you pick after seeing their six)
tid = {tuple(map(int, t)): n for n, t in enumerate(ijk)}
print(f'{len(V)} triples x {F} field strategies (round {R})')
key = lambda a, b, c: tuple(sorted((a, b, c)))
def score(six):
    rows = [tid[key(*t)] for t in itertools.combinations(six, 3) if key(*t) in tid]
    if len(rows) < 20: return None
    M = V[rows]; best = M.max(axis=0); wins = (M > 500).sum(axis=0)
    return (float(w @ (best > 500)), float(w @ best) / 1000, int(best.min()) / 1000, int(((wins >= 2) * 1).sum()))
legal = lambda six: len({dex[x] for x in six}) == 6
fw = (V > 500).astype(np.float32) @ w; order = np.argsort(-fw)
inv = {v: k for k, v in tid.items()}; top = [inv[i] for i in order[:TOPT]]
seen = {}
for a, b in itertools.combinations(top, 2):
    six = tuple(sorted(set(a) | set(b)))
    if len(six) == 6 and legal(six) and six not in seen: seen[six] = score(six)
print(f'{len(seen)} candidate sixes from the top {TOPT} triples')
best = sorted(((s, x) for x, s in seen.items() if s), key=lambda r: (-r[0][0], -r[0][1]))
# hill-climb the best 200 seeds over the full universe
final = {}
for s0, six in best[:200]:
    cur, cs = list(six), s0
    while True:
        imp = None
        for i in range(6):
            for x in range(N):
                if x in cur: continue
                cand = tuple(sorted(cur[:i] + [x] + cur[i + 1:]))
                if not legal(cand): continue
                sc = seen.get(cand) or score(cand); seen[cand] = sc
                if sc and (sc[0], sc[1]) > ((imp or (cs, 0))[0][0], (imp or (cs, 0))[0][1]): imp = (sc, cand)
        if not imp: break
        cs, cur = imp[0], list(imp[1])
    final[tuple(sorted(cur))] = cs
rank = sorted(final.items(), key=lambda r: (-r[1][0], -r[1][1]))
out = ['# Show 6 building block: sixes that cover the Daydream Destinations meta', '',
       'pick-win = field share some triple of the six beats (you choose 3 after seeing their 6); depth = field strategies beaten by >= 2 different triples.', '',
       '| # | Six | Pick-win | Pick-value | Worst | Depth (of %d) | Best triples inside |' % F, '|---|---|---|---|---|---|---|']
for n, (six, (pw, pv, wo, dp)) in enumerate(rank[:40], 1):
    tri = sorted(((fw[tid[key(*t)]], t) for t in itertools.combinations(six, 3)), reverse=True)[:3]
    out.append(f"| {n} | {' / '.join(nm(U[x]) for x in six)} | {pw*100:.1f}% | {pv*100:.1f} | {wo*100:.0f} | {dp} | " +
               '; '.join(' / '.join(nm(U[x]) for x in t) + f' ({f*100:.0f}%)' for f, t in tri) + ' |')
open(f'rounds/six-{R}.md', 'w').write('\n'.join(out) + '\n'); print('\n'.join(out[:30]))
json.dump([{'six': [U[x] for x in six], 'pickWin': round(pw, 4), 'pickValue': round(pv, 4), 'worst': wo, 'depth': dp,
            'triples': [{'team': [U[x] for x in t], 'win': round(float(fw[tid[key(*t)]]), 4)}
                        for _, t in sorted(((fw[tid[key(*t)]], t) for t in itertools.combinations(six, 3)), reverse=True)[:3]]}
           for six, (pw, pv, wo, dp) in rank[:25]], open(f'rounds/six-{R}.json', 'w'))

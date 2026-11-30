# Merge the exhaustive sweep (sweep/out-*.tsv) into a ranking of EVERY legal team of 3. Run from the daydream dir.
# Per team and lead: field-weighted win rate (game value > 0.5), field-weighted value, and worst field matchup.
# A team's blind pick is its best lead. Writes sweep-rank.tsv (all teams) and top-sweep.md; prints coverage.
import glob, json, itertools, sys
uni = json.load(open('universe-dd.json')); U = uni['U']; dex = uni['dex']; MV = dict(zip(U, uni['moves']))
field = json.load(open('field-dd.json')); W = [f['w'] for f in field]; TW = sum(W); W = [w / TW for w in W]
expect = sum(1 for i, j, k in itertools.combinations(range(len(U)), 3) if len({dex[i], dex[j], dex[k]}) == 3)
nm = lambda u: u.replace('_shadow', ' (S)').replace('#ROLLOUT', ' (Rollout)').replace('#ASTONISH', ' (Astonish)')
rows, seen = [], set()
for f in sorted(glob.glob('sweep/out-*.tsv')):
    for line in open(f):
        p = line.rstrip('\n').split('\t')
        if len(p) != 4: continue
        ijk = tuple(map(int, p[0].split()))
        if ijk in seen: continue
        seen.add(ijk); i, j, k = ijk
        leads = [(i, j, k), (j, i, k), (k, i, j)]; best = None
        for L, s in zip(leads, p[1:]):
            v = [int(x) / 1000 for x in s.split()]
            win = sum(w for w, x in zip(W, v) if x > 0.5); val = sum(w * x for w, x in zip(W, v)); worst = min(v)
            c = (win, val, worst, L)
            if best is None or c[:2] > best[:2]: best = c
        rows.append(best)
print(f'coverage: {len(seen)} of {expect} legal teams ({100 * len(seen) / expect:.2f}%)')
rows.sort(key=lambda r: (-r[0], -r[1]))
with open('sweep-rank.tsv', 'w') as o:
    o.write('rank\tlead\tback1\tback2\tfield_win\tfield_value\tworst\n')
    for n, (win, val, worst, L) in enumerate(rows, 1): o.write(f'{n}\t' + '\t'.join(U[x] for x in L) + f'\t{win:.4f}\t{val:.4f}\t{worst:.3f}\n')
out = ['# Exhaustive sweep: every legal team of 3 (Daydream Destinations, Play! Pokemon rules)', '',
       f'{len(seen):,} of {expect:,} legal teams scored, each on all 3 leads, in full 3v3 games vs {len(field)} field strategies (the 3v3 equilibrium).', '',
       '## Field', '', '| Weight | Lead / back |', '|---|---|'] + [f"| {w*100:.1f}% | {' / '.join(map(nm, f['A']))} |" for w, f in zip(W, field)]
out += ['', '## Top 100', '', '| # | Lead / back | Field win | Field value | Worst |', '|---|---|---|---|---|']
out += [f"| {n} | {' / '.join(nm(U[x]) for x in L)} | {win*100:.1f}% | {val*100:.1f} | {worst*100:.0f} |" for n, (win, val, worst, L) in enumerate(rows[:100], 1)]
out += ['', '## Movesets', ''] + [f'- {nm(u)}: {" / ".join(MV[u])}' for u in sorted({U[x] for r in rows[:100] for x in r[3]})]
open('top-sweep.md', 'w').write('\n'.join(out) + '\n')
print('\n'.join(out[:60]))

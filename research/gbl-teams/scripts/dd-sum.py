# Daydream Destinations: final-dd-*.json -> top-dd.md and ranking-dd.json. Run from the daydream dir.
# Score per team = its best lead by 0.75 x equilibrium win rate + 0.25 x win rate vs the logged (non-Mega) teams.
import json, glob, collections
uni = json.load(open('universe-dd.json')); MV = dict(zip(uni['U'], uni['moves']))
meta = json.load(open('meta-dd-out.json'))
R = [r for f in sorted(glob.glob('final-dd-*.json')) for r in json.load(open(f))]
nm = lambda u: u.replace('_shadow', ' (S)').replace('#ROLLOUT', ' (Rollout)').replace('#ASTONISH', ' (Astonish)')
def lab(p):
    k, t, pol = p.split(':'); return ('stay' if k == 'stay' else ('swap now' if k == 'now' else 'swap after 1st charged') + f' -> slot {int(t)+1}') + (' (save shields)' if pol == 'save' else '')
rows = []
for r in R:
    leads = []
    for L in r['byLead']:
        W = sum(g['w'] for g in L['eq'])
        eqw = sum(g['w'] * (g['v'] > 0.5) for g in L['eq']) / W
        eqv = sum(g['w'] * g['v'] for g in L['eq']) / W
        lw = sum(g['v'] > 0.5 for g in L['log']) / max(1, len(L['log']))
        losses = collections.Counter()
        for g in L['eq']:
            if g['v'] <= 0.5: losses[' / '.join(map(nm, g['B']))] += g['w'] / W
        plan = collections.Counter()
        for g in L['eq']:
            for p, x in g['plan']: plan[p] += x * g['w'] / W
        leads.append(dict(A=L['A'], eqw=eqw, eqv=eqv, logw=lw, score=0.75 * eqw + 0.25 * lw, losses=losses.most_common(4), plan=plan.most_common(3)))
    leads.sort(key=lambda x: -x['score']); b = leads[0]
    rows.append(dict(team=r['team'], best=b, leads=leads))
rows.sort(key=lambda r: -r['best']['score'])
json.dump(rows, open('ranking-dd.json', 'w'))
eq = sorted([(s, A) for A, s in zip(meta['strat'], meta['share']) if s > 0.01], reverse=True)
out = ['# Daydream Destinations: best Great League teams of 3 (Play! Pokemon rules: no Megas, Minior banned, Mimikyu legal)', '',
       'Score = best lead by 0.75 x win rate vs the 3v3 equilibrium + 0.25 x win rate vs the logged teams (Megas removed).', '',
       '## Equilibrium (what the meta converges to), shares > 1%', '', '| Share | Lead / back | ', '|---|---|']
out += [f'| {s*100:.1f}% | {" / ".join(map(nm, A))} |' for s, A in eq[:20]]
out += ['', '## Top teams', '', '| # | Team (best lead first) | Score | Eq win | Eq value | Log win | Other leads (score) |', '|---|---|---|---|---|---|---|']
for i, r in enumerate(rows[:40], 1):
    b = r['best']; o = ', '.join(f"{nm(l['A'][0])} {l['score']*100:.0f}" for l in r['leads'][1:])
    out.append(f"| {i} | **{' / '.join(map(nm, b['A']))}** | {b['score']*100:.1f} | {b['eqw']*100:.0f}% | {b['eqv']*100:.1f} | {b['logw']*100:.0f}% | {o} |")
out += ['', '## Top 15 in detail', '']
for i, r in enumerate(rows[:15], 1):
    b = r['best']
    out.append(f"### {i}. {' / '.join(map(nm, b['A']))}")
    for u in b['A']: out.append(f"- {nm(u)}: {' / '.join(MV[u])}")
    out.append('- Lead plan mix: ' + '; '.join(f'{lab(p)} {x*100:.0f}%' for p, x in b['plan']))
    out.append('- Main equilibrium losses: ' + ('; '.join(f'{t} ({w*100:.1f}%)' for t, w in b['losses']) or 'none'))
    out.append('')
open('top-dd.md', 'w').write('\n'.join(out) + '\n')
print('\n'.join(out[:80]))

# Writes app/src/data/daydream-search.json (the Diagnostics "Daydream Destinations" tab) from the committed research
# outputs in research/gbl-teams/daydream/. Nothing on that tab is typed by hand: rerun this after each round.
#   python3 research/gbl-teams/scripts/dd-export-app.py          (from the repo root)
import json, os, glob, re
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
D = f'{ROOT}/research/gbl-teams/daydream'; RD = f'{D}/rounds'
load = lambda p: json.load(open(p))
uni = load(f'{D}/universe-dd.json')
# what the season changed: move stats and learnsets, current gamemaster -> PvPoke's preview
old_m = {m['moveId']: m for m in load(f'{ROOT}/data-src/moves.json')}; new_m = {m['moveId']: m for m in load(f'{D}/data-src-preview/moves.json')}
moves = []
for k in sorted(new_m):
    a, b = old_m.get(k), new_m[k]
    if a is None: continue
    ch = [f'{f} {a.get(f)}→{b.get(f)}' for f in ('power', 'energy', 'energyGain', 'cooldown') if a.get(f) != b.get(f)]
    if ch: moves.append({'move': b['name'], 'type': b['type'], 'changes': ch, 'fast': b.get('energyGain', 0) > 0})
old_p = {p['speciesId']: p for p in load(f'{ROOT}/data-src/pokemon.json')}; new_p = {p['speciesId']: p for p in load(f'{D}/data-src-preview/pokemon.json')}
name = {k: m['name'] for k, m in new_m.items()}; inU = {u.split('#')[0] for u in uni['U']}
learn = []
for k, b in new_p.items():
    a = old_p.get(k)
    if not a or k.endswith('_mega') or '_mega_' in k: continue
    add = sorted({*b.get('fastMoves', []), *b.get('chargedMoves', [])} - {*a.get('fastMoves', []), *a.get('chargedMoves', [])})
    if add: learn.append({'species': k, 'moves': [name.get(m, m) for m in add], 'inPool': k in inU})
learn.sort(key=lambda x: (not x['inPool'], x['species']))
cur = [r['speciesId'] for r in load(f'{D}/rankings-1500-current.json')]; pre = load(f'{D}/rankings-1500-preview.json')
cpos = {s: i + 1 for i, s in enumerate(cur)}
movers = sorted(({'species': r['speciesId'], 'from': cpos.get(r['speciesId'], 9999), 'to': i + 1} for i, r in enumerate(pre[:60])), key=lambda x: x['to'] - x['from'])[:12]
rounds = []
for f in sorted(glob.glob(f'{RD}/summary-*.json'), key=lambda p: int(re.findall(r'(\d+)\.json', p)[0])):
    s = load(f); r = s['round']
    nc = load(f'{RD}/new-columns-{r}.json') if os.path.exists(f'{RD}/new-columns-{r}.json') else None
    six = load(f'{RD}/six-{r}.json') if os.path.exists(f'{RD}/six-{r}.json') else []
    info = load(f'{RD}/info-{r}.json') if os.path.exists(f'{RD}/info-{r}.json') else {}
    rounds.append({'round': r, 'columns': s['columns'], 'newColumns': len(nc) if nc is not None else s['columns'], 'field': s['field'],
                   'bestValue': s['bestValue'], 'above515': s['above515'], 'above52': s['above52'], 'converged': s['converged'],
                   'poolTeams': info.get('poolStrategies'), 'poolGames': info.get('poolGames'), 'edge': info.get('edge'),
                   'top': s['top'][:30], 'sixes': six[:15]})
mv = {}
for f in glob.glob(f'{RD}/summary-*.json'): mv.update(load(f)['moves'])
for r in rounds:
    for x in r['sixes']:
        for u in x['six']: mv[u] = dict(zip(uni['U'], uni['moves']))[u]
games = sum(r['newColumns'] * 3 * 566916 + (r['poolGames'] or 0) for r in rounds)
out = {'meta': {'season': 'Daydream Destinations', 'source': "PvPoke's preview gamemaster (branch preview-december-2026); energy values are PvPoke's estimates until the season starts",
                'rules': ['Great League (1500 CP)', 'No Mega Evolutions', 'Minior banned; Mimikyu legal', 'One per Pokédex number: Alolan/Kanto, Shadow/plain collide'],
                'pieces': len(uni['U']), 'teams': 566916, 'games': games, 'stop': 0.515},
       'moveChanges': moves, 'learnsets': learn, 'movers': movers, 'rounds': rounds, 'moves': mv}
p = f'{ROOT}/app/src/data/daydream-search.json'
json.dump(out, open(p, 'w'), separators=(',', ':')); print(p, os.path.getsize(p), 'bytes,', len(rounds), 'rounds')

# Units of round R whose teams the merge did not find although some worker marked them done (rows lost, e.g. a unit's
# output replaced under it). Writes their "shard sub part" lines to <out>; dd-daemon.sh treats them as unfinished.
#   python3 dd-redo.py <round> <src_dir_glob_root> <claims/done refs dir is read via git> <out>
import glob, itertools, json, subprocess, sys
R, SRC, G, OUT = int(sys.argv[1]), sys.argv[2], sys.argv[3], sys.argv[4]
uni = json.load(open('universe-dd.json')); dex = uni['dex']; N = len(dex)
teams = [t for t in itertools.combinations(range(N), 3) if len({dex[t[0]], dex[t[1]], dex[t[2]]}) == 3]
cut = lambda n, p, q: (n * p // q, n * (p + 1) // q)
unit = {}
for s in range(13):
    a, b = cut(len(teams), s, 13); blk = teams[a:b]
    for q in range(4):
        c, d = cut(len(blk), q, 4); sb = blk[c:d]
        for p in range(8):
            e, f = cut(len(sb), p, 8)
            for t in sb[e:f]: unit[t] = (s, q, p)
have = set()
for f in glob.glob(f'{SRC}/*/out-*.tsv'):
    for l in open(f):
        k = l.split('\t', 1)[0]
        if k: have.add(tuple(map(int, k.split())))
incomplete = {unit[t] for t in teams if t not in have}
done = set()
for r in subprocess.run(['git', '-C', G, 'for-each-ref', '--format=%(refname)', 'refs/remotes/origin/dd/'], capture_output=True, text=True).stdout.split():
    out = subprocess.run(['git', '-C', G, 'show', f'{r}:research/gbl-teams/daydream/work/done-r{R}.txt'], capture_output=True, text=True).stdout
    done |= {tuple(map(int, l.split())) for l in out.split('\n') if l.strip()}
redo = sorted(incomplete & done)
open(OUT, 'w').write(''.join(f'{s} {q} {p}\n' for s, q, p in redo))
print(f'round {R}: {len(incomplete)} units incomplete, {len(redo)} of them marked done -> redo')

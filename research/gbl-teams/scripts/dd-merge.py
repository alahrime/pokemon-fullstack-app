# Merge one round's sweep output from every place it may live, keeping exactly one row per team.
#   python3 dd-merge.py <round> <out_dir> <src_dir> [<src_dir> ...]      (each src holds out-*.tsv files)
# Sources can overlap (a shard run twice, by a replacement worker and by the original): rows are keyed by team (i j k).
# A duplicate must be identical, since the engine is deterministic; any disagreement is reported and the run fails.
# Coverage must be exactly every legal team in universe-dd.json, or the run fails, so a gap is never ranked.
import glob, itertools, json, os, sys
R, OUT, SRCS = int(sys.argv[1]), sys.argv[2], sys.argv[3:]
uni = json.load(open('universe-dd.json')); dex = uni['dex']; N = len(dex)
legal = {f'{i} {j} {k}' for i, j, k in itertools.combinations(range(N), 3) if len({dex[i], dex[j], dex[k]}) == 3}
rows, dup, bad, ncols = {}, 0, [], None
for src in SRCS:
    for f in sorted(glob.glob(f'{src}/out-*.tsv')):
        for line in open(f):
            p = line.rstrip('\n').split('\t')
            if len(p) != 4: continue                                    # a line cut off by a kill mid-write
            c = len(p[1].split()); ncols = ncols or c
            if c != ncols or any(len(x.split()) != c for x in p[2:]): bad.append(f'{f}: {p[0]} has {c} columns, expected {ncols}'); continue
            row = '\t'.join(p[1:])
            if p[0] in rows:
                dup += 1
                if rows[p[0]] != row: bad.append(f'{f}: {p[0]} disagrees with an earlier copy')
            else: rows[p[0]] = row
missing, extra = legal - rows.keys(), rows.keys() - legal
print(f'round {R}: {len(rows)} unique teams from {len(SRCS)} sources, {dup} duplicate rows dropped, '
      f'{len(missing)} missing, {len(extra)} not legal, {len(bad)} problems, {ncols} columns')
for b in bad[:10]: print('  ', b)
if bad or missing or extra: sys.exit(1)
os.makedirs(OUT, exist_ok=True)
for f in glob.glob(f'{OUT}/out-*.tsv'): os.remove(f)
with open(f'{OUT}/out-merged.tsv', 'w') as o:
    for k in sorted(rows, key=lambda s: tuple(map(int, s.split()))): o.write(f'{k}\t{rows[k]}\n')
print(f'wrote {OUT}/out-merged.tsv')

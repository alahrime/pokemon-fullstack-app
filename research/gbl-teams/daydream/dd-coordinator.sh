#!/usr/bin/env bash
# Coordinator for the Daydream Destinations exhaustive double oracle (runs on the parent session, next to the pool).
#   [STOP_AFTER=<r>] dd-coordinator.sh auto <WORK_DIR>        (or an explicit round number instead of auto)
# STOP_AFTER ends the search once round r is ranked and published, converged or not (to cap compute).
# Resumable at any point: "auto" reads the published round files to find the round and step (a round with columns and no
# complete marker is being swept; with every round complete and no convergence, the next round's pool is due). Pool games
# resume from the pay.tsv memo and every publish is one commit, so the process may be killed and restarted freely.
# WORK_DIR holds the large state: universe-dd.json, field-dd.json, sweep/ (round 0), rounds/ (pool.json, pay.tsv,
# columns.json, field-*, vals-*.npz). Every 5 min it collects round R's sweep from every worker branch (fixed shards
# claude/dd-shard-*, claude/dd-rR-shard-*, and the daemons' claude/dd-w-*) plus local outputs, merges them one row per
# team (dd-merge.py fails until every legal team is covered), and when the round is covered:
#   rank it (dd-rank.py), build its Show 6 shortlist (dd-six.py), export the app's Diagnostics data, mark it complete,
#   and either declare convergence or play the next round's pool (dd-round.ts) and publish its new columns.
# Every result is committed to the research branch, so the daemons follow it and the app tab updates each round.
set -o pipefail
R=$1; M=$2; REPO=$(cd "$(dirname "$0")/../../.." && pwd); RD=$REPO/research/gbl-teams/daydream/rounds
SC=$REPO/research/gbl-teams/scripts; G=/tmp/claude-0/sweepgit
WT=/tmp/claude-0/-home-user-pokemon-fullstack-app/549078d1-24e2-5429-8c05-af316dcd4bee/scratchpad/wt
LOCAL=/tmp/claude-0/-home-user-pokemon-fullstack-app/549078d1-24e2-5429-8c05-af316dcd4bee/scratchpad/shard12/research/gbl-teams/daydream
log() { echo "$(date -u +%H:%M:%S) $*"; }
publish() {                                  # commit only the round files and the app data, then push
  cd $REPO && git add $RD app/src/data/daydream-search.json && \
    git commit -q -m "$1

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01T8YrfdwuBWQHvSy7tYzoMY" -- $RD app/src/data/daydream-search.json
  for i in 1 2 3 4; do git -C $REPO push -q origin claude/vibrant-ritchie-p5ncz2 && return 0; sleep $((i * 5)); done; log "push failed"
}
collect() {                                  # every branch's sweep-rR plus local outputs, into $M/src-rR/<source>/
  local src=$M/src-r$R; rm -rf $src; mkdir -p $src
  git -C $G fetch -q --prune origin '+refs/heads/claude/dd-*:refs/remotes/origin/dd/*' 2>/dev/null
  for ref in $(git -C $G for-each-ref --format='%(refname)' refs/remotes/origin/dd/); do
    [ -n "$(git -C $G ls-tree $ref research/gbl-teams/daydream/sweep-r$R/ 2>/dev/null)" ] || continue
    local d=$src/$(basename $ref); mkdir -p $d
    git -C $G archive $ref research/gbl-teams/daydream/sweep-r$R | tar -x -C $d --strip-components=4 2>/dev/null
  done
  [ -d $LOCAL/sweep-r$R ] && { mkdir -p $src/local; cp $LOCAL/sweep-r$R/out-*.tsv $src/local/ 2>/dev/null; }
  ls -d $src/*/ 2>/dev/null
}
detect() {                                   # R and STEP from the published files
  local r=1; while [ -f $RD/new-columns-$r.json ]; do [ -f $RD/complete-$r ] || { R=$r; STEP=sweep; return; }; r=$((r + 1)); done
  R=$((r - 1)); STEP=next
}
play_next() {                                # play round R+1's pool from round R's challengers and publish its columns
  local N=$((R + 1)); log "round $N: playing the pool"
  (cd $WT/app && S=$M ROUND=$N NW=4 node --max-old-space-size=8192 node_modules/.cache/dd-round.mjs > $M/rounds/round-$N.log 2>&1) || { log "dd-round failed"; exit 1; }
  python3 - "$M" "$N" <<'E2'
import json, re, sys
M, N = sys.argv[1], int(sys.argv[2]); L = open(f'{M}/rounds/round-{N}.log').read()
c = json.load(open(f'{M}/rounds/columns.json')); n = json.load(open(f'{M}/rounds/new-columns-{N}.json'))
have = {','.join(x) for x in c}; c += [x for x in n if ','.join(x) not in have]; json.dump(c, open(f'{M}/rounds/columns.json', 'w'))
pool = int(re.search(r'pool (\d+)', L).group(1)); games = int(re.search(r'(\d+) new games', L).group(1))
edge = float(re.search(r'in-pool edge ([\d.]+)%', L).group(1)) / 100
info = f'{M}/rounds/info-{N}.json'
try: old = json.load(open(info)); games = max(games, old['poolGames'])   # a resumed run only plays what was left
except Exception: pass
json.dump({'poolStrategies': pool, 'poolGames': games, 'edge': edge}, open(info, 'w'))
print(f'round {N}: pool {pool}, {games} games, edge {edge:.4f}, {len(n)} new columns, {len(c)} columns in all')
E2
  cd $M && cp rounds/columns.json rounds/field-$N.json rounds/new-columns-$N.json rounds/info-$N.json rounds/pool.json rounds/round-$N.log $RD/
  (cd $REPO && python3 $SC/dd-export-app.py >/dev/null)
  publish "research: Daydream round $N equilibrium ($(python3 -c "import json;print(len(json.load(open('$M/rounds/field-$N.json'))))") strategies, $(python3 -c "import json;print(len(json.load(open('$M/rounds/new-columns-$N.json'))))") new sweep columns)"
  log "round $N columns published"
}
[ "$R" = auto ] && detect || STEP=sweep
log "coordinator: round $R, step $STEP"
while true; do
  [ -f $RD/converged ] && { log "converged"; exit 0; }
  if [ "$STEP" = next ]; then play_next; detect; continue; fi
  cd $M
  covered=0
  if [ "$(python3 -c "import json;print(len(json.load(open('rounds/new-columns-$R.json'))))")" = 0 ]; then
    log "round $R has no new columns: nothing to sweep"; covered=1
  else
    srcs=$(collect | tr '\n' ' ')
    out=$(python3 $SC/dd-merge.py $R sweep-r$R $srcs 2>&1); rc=$?
    log "$(echo "$out" | head -1)"
    if [ $rc = 0 ]; then covered=1
    else                                     # units marked done but missing rows: publish them for the daemons to redo
      python3 $SC/dd-redo.py $R $M/src-r$R $G $RD/redo-r$R.txt
      (cd $REPO && git add $RD/redo-r$R.txt && ! git diff --cached --quiet -- $RD/redo-r$R.txt) && publish "research: Daydream round $R redo list ($(wc -l < $RD/redo-r$R.txt) units)"
    fi
  fi
  if [ $covered = 1 ]; then
    cd $M; log "round $R covered: ranking"
    python3 $SC/dd-rank.py $R 200 | tee rounds/rank-$R.log | head -3
    python3 $SC/dd-six.py $R 400 > rounds/six-$R.log 2>&1
    cp rounds/summary-$R.json rounds/six-$R.json rounds/six-$R.md rounds/challengers-$((R + 1)).json $RD/
    touch $RD/complete-$R
    conv=$(python3 -c "import json;print(int(json.load(open('rounds/summary-$R.json'))['converged']))")
    [ $conv = 1 ] && touch $RD/converged
    (cd $REPO && python3 $SC/dd-export-app.py)
    best=$(python3 -c "import json;s=json.load(open('$M/rounds/summary-$R.json'));print(f\"{s['bestValue']:.4f}, {s['above515']} teams above 0.515\")")
    publish "research: Daydream round $R swept and ranked (best team vs the mix $best)"
    log "round $R published: best $best"
    [ $conv = 1 ] && { log "CONVERGED after round $R"; exit 0; }
    [ -n "$STOP_AFTER" ] && [ "$R" -ge "$STOP_AFTER" ] && { log "STOPPED after round $R (STOP_AFTER)"; exit 0; }
    STEP=next; continue
  fi
  sleep 300
done

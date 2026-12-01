#!/usr/bin/env bash
# Work-stealing worker for the Daydream Destinations exhaustive double oracle. One per cloud session, all rounds:
#   nohup research/gbl-teams/daydream/dd-daemon.sh <W> > /tmp/daemon.log 2>&1 &       (from the repo root)
#
# Each round's sweep is cut into 13 x 4 x 8 = 416 units (shard x sub x part, as dd-sweep.ts cuts it), about 20 min of
# one core each. The daemon keeps one unit per core running: it claims a unit nobody has claimed (claims are files on
# every worker's branch, claude/dd-w-*), sweeps it, and pushes the output to its own branch, claude/dd-w-<W>.
# Two workers may claim the same unit in the same minute; the coordinator's merge keeps one row per team, so that only
# costs time. Round 1 was started on fixed blocks that run forward, so in round 1 units are taken from the end of each
# block first. The coordinator (on the parent session) marks a round complete in rounds/complete-<r> once the union of
# all outputs covers every legal team, publishes the next round's columns, and writes rounds/converged at the end;
# the daemon follows the research branch and exits on converged.
set -o pipefail
W=$1; ROOT=$(cd "$(dirname "$0")/../../.." && pwd); cd "$ROOT"
D=research/gbl-teams/daydream; BR=${BR:-claude/dd-w-$W}; NS=13; NQ=4; NP=8; NC=$(nproc)
G="git -c user.name=dd-worker -c user.email=noreply@anthropic.com"
log() { echo "$(date -u +%H:%M:%S) $*"; }

# one-time setup: the preview data and the bundled sweep (data-src/ and app/src/data/ stay uncommitted)
git checkout -q -B "$BR"
cp $D/data-src-preview/*.json data-src/
(cd app && { [ -d node_modules ] || npm ci --no-audit --no-fund >/dev/null; } && node scripts/build-data.mjs >/dev/null && npm run -s best-spreads >/dev/null)
bundle() { (cd app && ./node_modules/.bin/esbuild ../research/gbl-teams/scripts/dd-sweep.ts --bundle --platform=node --format=esm \
  --outfile=node_modules/.cache/dd-sweep.mjs --log-level=warning); }
bundle                                     # re-run on every (re)start, so a dd-sweep.ts fix reaches running workers
mkdir -p $D/work
declare -A PID UNIT                        # running unit per slot
sync_research() {                          # follow the research branch (new columns, complete / converged markers)
  # no stash: it would swap out the sweep output files that running units are still appending to (their later rows were
  # lost that way). The research branch never touches files a worker changes, so a plain merge is safe.
  git fetch -q origin claude/vibrant-ritchie-p5ncz2 && $G merge -q --no-edit -X theirs FETCH_HEAD >/dev/null 2>&1; true
}
push() { [ -n "${NOPUSH:-}" ] && return 0; git add $D/work $D/sweep-r* 2>/dev/null; $G commit -q -m "worker $W: $1" >/dev/null 2>&1 || true
  for i in 1 2 3; do git push -q -u origin "$BR" 2>/dev/null && return 0; sleep $((i * 3)); done; log "push failed"; }
claimed() {                                # every unit any worker has claimed for round $1, one "s q p" per line
  git fetch -q origin '+refs/heads/claude/dd-w*:refs/remotes/origin/ddw/dd-w*' 2>/dev/null
  { for ref in $(git for-each-ref --format='%(refname)' refs/remotes/origin/ddw/); do
      git show "$ref:$D/work/claims-r$1.txt" 2>/dev/null; done
    cat $D/work/claims-r$1.txt 2>/dev/null; } | sort -u
}
finished_units() {                         # every unit any worker has finished for round $1 (reads the refs claimed() fetched),
  # minus the coordinator's redo list: units marked done whose rows the merge did not find
  local redo=$D/rounds/redo-r$1.txt; [ -s $redo ] || redo=/dev/null
  { for ref in $(git for-each-ref --format='%(refname)' refs/remotes/origin/ddw/); do
      git show "$ref:$D/work/done-r$1.txt" 2>/dev/null; done
    cat $D/work/done-r$1.txt 2>/dev/null; } | sort -u | grep -vxF -f $redo
}
current_round() {                          # lowest round with columns published and no complete marker
  local r=1; while [ -f $D/rounds/new-columns-$r.json ]; do
    [ -f $D/rounds/complete-$r ] || { echo $r; return; }; r=$((r + 1)); done; echo 0
}
units() {                                  # all units of round $1 in preference order
  if [ "$1" = 1 ]; then for p in $(seq $((NP - 1)) -1 0); do for s in $(seq 0 $((NS - 1))); do for q in $(seq 0 $((NQ - 1))); do echo "$s $q $p"; done; done \
    | awk -v w=$W -v p=$p 'BEGIN{srand(w * 101 + p)} {print rand() "\t" $0}' | sort -n | cut -f2; done
  else for s in $(seq 0 $((NS - 1))); do for q in $(seq 0 $((NQ - 1))); do for p in $(seq 0 $((NP - 1))); do echo "$s $q $p"; done; done; done \
    | awk -v w=$W 'BEGIN{srand(w)} {print rand() "\t" $0}' | sort -n | cut -f2; fi
}
shuffle() { awk -v w=$W 'BEGIN{srand(w * 7919 + systime())} {print rand() "\t" $0}' | sort -n | cut -f2; }
SELF=$(git hash-object "$0"); sleep $((W * 7 % 60))   # stagger the first claims across workers
ROUND=0
while true; do
  sync_research
  if [ "$(git hash-object "$0")" != "$SELF" ]; then      # the research branch changed this script: restart on it
    log "script updated; restarting"; for k in "${!PID[@]}"; do kill ${PID[$k]} 2>/dev/null; done; push "restart"; exec "$0" "$W"
  fi
  [ -f $D/rounds/converged ] && { log "converged; exiting"; for k in "${!PID[@]}"; do kill ${PID[$k]} 2>/dev/null; done; push "final"; exit 0; }
  R=$(current_round)
  if [ "$R" != "$ROUND" ]; then           # round changed: drop units of the finished round
    for k in "${!PID[@]}"; do kill ${PID[$k]} 2>/dev/null; unset "PID[$k]" "UNIT[$k]"; done
    ROUND=$R; [ "$R" != 0 ] && { log "round $R"; bundle; }
  fi
  if [ "$R" = 0 ]; then sleep 60; continue; fi
  finished=0
  for k in "${!PID[@]}"; do kill -0 ${PID[$k]} 2>/dev/null && continue
    if wait ${PID[$k]}; then log "done unit ${UNIT[$k]}"; echo "${UNIT[$k]}" >> $D/work/done-r$R.txt; finished=1
    else log "unit ${UNIT[$k]} failed; it will be retried"; fi
    unset "PID[$k]" "UNIT[$k]"; done
  fin=$(claimed $R >/dev/null; finished_units $R)
  for k in "${!PID[@]}"; do grep -qxF "${UNIT[$k]}" <<< "$fin" || continue
    kill ${PID[$k]} 2>/dev/null; wait ${PID[$k]} 2>/dev/null; log "unit ${UNIT[$k]} finished elsewhere; dropped"; unset "PID[$k]" "UNIT[$k]"; done
  free=$((NC - ${#PID[@]}))
  if [ $free -gt 0 ]; then
    taken=$(claimed $R); fin=$(finished_units $R); running=$(printf '%s\n' "${UNIT[@]}")
    mine=$(sort -u $D/work/claims-r$R.txt 2>/dev/null)
    # order: my own claims not yet done (a restart), then units nobody claimed, then units claimed elsewhere but not
    # done anywhere (the round's tail: a spare core duplicates the slowest units, or covers a worker that died)
    queue=$( { comm -23 <(echo "$mine") <(echo "$fin") ; units $R | grep -vxF -f <(echo "$taken") ; comm -23 <(echo "$taken") <(echo "$fin") | shuffle; } \
      | grep -v '^$' | awk '!seen[$0]++' )
    while IFS= read -r uu; do
      [ $free -gt 0 ] || break
      [ -n "$uu" ] || continue
      grep -qxF "$uu" <<< "$running" && continue
      grep -qxF "$uu" <<< "$fin" && continue
      grep -qxF "$uu" <<< "$mine" || echo "$uu" >> $D/work/claims-r$R.txt
      running+=$'\n'"$uu"
      set -- $uu; mkdir -p $D/sweep-r$R
      S=$ROOT/$D FIELD=rounds/new-columns-$R.json OUT=sweep-r$R SHARD=$1 NSHARD=$NS SUB=$2 NSUB=$NQ PART=$3 NPART=$NP \
        node --max-old-space-size=2500 app/node_modules/.cache/dd-sweep.mjs >> $D/work/log-$W.txt 2>&1 &
      slot=$1-$2-$3; PID[$slot]=$!; UNIT[$slot]="$uu"; free=$((free - 1)); log "running unit $uu"
    done <<< "$queue"
    push "round $R claims"
  fi
  [ $finished = 1 ] && push "round $R units done"
  [ ${#PID[@]} = 0 ] && log "nothing left to claim in round $R; waiting for the coordinator"
  sleep 60
done

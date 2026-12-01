#!/usr/bin/env bash
# Round r of the exhaustive double oracle for one shard. Works in a worker that ran shard-job.sh (on claude/dd-shard-K) or
# in a fresh clone of the research branch with BR set (e.g. BR=claude/dd-r1-shard-K); BR defaults to claude/dd-shard-K.
# Pulls the round's new columns from the research branch, sweeps them for this shard, and pushes sweep-r<r>/ to
# claude/dd-shard-K every 15 min and at the end. Usage from the repo root:
#   nohup research/gbl-teams/daydream/round-job.sh <ROUND> <SHARD> <NSHARD> > /tmp/round.log 2>&1 &
set -uo pipefail
ROUND=$1; SHARD=$2; NSHARD=$3; ROOT=$(cd "$(dirname "$0")/../../.." && pwd); cd "$ROOT"
BR=${BR:-claude/dd-shard-$SHARD}; D=research/gbl-teams/daydream; OUT=$D/sweep-r$ROUND
G="git -c user.name=dd-shard -c user.email=noreply@anthropic.com"
git stash -q || true                                  # the rebuilt data files; restored below
git fetch -q origin claude/vibrant-ritchie-p5ncz2 && $G merge -q --no-edit FETCH_HEAD
git stash pop -q || true
[ "$(git branch --show-current)" = "$BR" ] || git checkout -q -B "$BR"
push() { git add $OUT; $G commit -q -m "round $ROUND shard $SHARD/$NSHARD: $1" || true
  for i in 1 2 3 4; do git push -q -u origin "$BR" && return 0; sleep $((i * 5)); done; echo "push failed"; }
research/gbl-teams/daydream/run-shard.sh "$SHARD" "$NSHARD" "$ROUND" &
JOB=$!
while kill -0 $JOB 2>/dev/null; do
  for _ in $(seq 90); do kill -0 $JOB 2>/dev/null || break; sleep 10; done
  push progress; tail -qn1 $OUT/log-$SHARD-*.txt 2>/dev/null
done
wait $JOB; RC=$?
push "complete (exit $RC)"
wc -l $OUT/out-$SHARD-*.tsv
echo "JOB FINISHED rc=$RC"

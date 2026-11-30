#!/usr/bin/env bash
# Cloud-session entry point: run shard SHARD of NSHARD and push its output to branch claude/dd-shard-SHARD every 15 min
# and at the end. Only research/gbl-teams/daydream/sweep/ is committed; the rebuilt data-src/ and app/src/data/ stay local.
# Usage from the repo root: nohup research/gbl-teams/daydream/shard-job.sh <SHARD> <NSHARD> > /tmp/shard.log 2>&1 &
set -uo pipefail
SHARD=$1; NSHARD=$2; ROOT=$(cd "$(dirname "$0")/../../.." && pwd); cd "$ROOT"
BR=claude/dd-shard-$SHARD
git checkout -q -B "$BR"
push() {
  git add research/gbl-teams/daydream/sweep
  git -c user.name="dd-shard" -c user.email="noreply@anthropic.com" commit -q -m "sweep shard $SHARD/$NSHARD: $1" || true
  for i in 1 2 3 4; do git push -q -u origin "$BR" && return 0; sleep $((i * 5)); done
  echo "push failed"
}
research/gbl-teams/daydream/run-shard.sh "$SHARD" "$NSHARD" &
JOB=$!
while kill -0 $JOB 2>/dev/null; do
  for _ in $(seq 90); do kill -0 $JOB 2>/dev/null || break; sleep 10; done
  push progress; tail -qn1 research/gbl-teams/daydream/sweep/log-$SHARD-*.txt 2>/dev/null
done
wait $JOB; RC=$?
push "complete (exit $RC)"
wc -l research/gbl-teams/daydream/sweep/out-$SHARD-*.tsv
echo "JOB FINISHED rc=$RC"

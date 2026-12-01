#!/usr/bin/env bash
# One cloud session = one shard. Usage (from the repo root): research/gbl-teams/daydream/run-shard.sh <SHARD> <NSHARD>
# 1. rebuilds the app's species data from the Daydream Destinations PvPoke preview (data-src-preview/), in place;
# 2. runs NSUB=$(nproc) sweep processes over this shard's block of teams; output in research/gbl-teams/daydream/sweep/.
set -euo pipefail
SHARD=$1; NSHARD=$2; ROUND=${3:-0}
if [ "$ROUND" = 0 ]; then FIELD=field-dd.json; OUT=sweep; else FIELD=rounds/new-columns-$ROUND.json; OUT=sweep-r$ROUND; fi
 ROOT=$(cd "$(dirname "$0")/../../.." && pwd); D=$ROOT/research/gbl-teams/daydream
cp $D/data-src-preview/*.json $ROOT/data-src/
cd $ROOT/app
[ -d node_modules ] || npm ci --no-audit --no-fund
node scripts/build-data.mjs > /dev/null && npm run -s best-spreads > /dev/null
./node_modules/.bin/esbuild ../research/gbl-teams/scripts/dd-sweep.ts --bundle --platform=node --format=esm --outfile=node_modules/.cache/dd-sweep.mjs --log-level=warning
mkdir -p $D/$OUT; NSUB=$(nproc); pids=()
for ((s = 0; s < NSUB; s++)); do
  S=$D UNI=universe-dd.json FIELD=$FIELD OUT=$OUT SHARD=$SHARD NSHARD=$NSHARD SUB=$s NSUB=$NSUB node --max-old-space-size=3000 node_modules/.cache/dd-sweep.mjs >> $D/$OUT/log-$SHARD-$s.txt 2>&1 &
  pids+=($!)
done
for p in "${pids[@]}"; do wait $p; done
echo "SHARD $SHARD COMPLETE"

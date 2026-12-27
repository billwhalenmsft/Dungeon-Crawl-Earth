#!/bin/bash
# tools/runs.sh OUTDIR "job job job" ["extra bot options"] : bot playthroughs side by side
mkdir -p "$1"; export W=640 H=360 NOSHOT=1; P=""
for j in $2; do (timeout 105 node tools/play.mjs "$1/$j" "startGame(game,{job:'$j'}); return await runBot(game,{wall:65000,max:1300$3})" > "$1/$j.txt" 2>&1) & P="$P $!"; done; wait $P
for j in $2; do echo "== $j"; cut -c1-2600 "$1/$j.txt"; done

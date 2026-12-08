#!/bin/bash
# Runs every proof pour (repeats, noise seeds, doubled noise, iPhone sign convention, camera conditions, controls) and writes proof/results.txt.
# Needs Node with Playwright and its Chromium. Usage: tools/proof.sh [output-dir-for-pictures]
cd "$(dirname "$0")/.." || exit 1
OUT=${1:-/tmp/drypour-proof}; mkdir -p "$OUT"; export OUT
run() { set -- $1; f=$1; tag=$2; shift 2; node tools/play.js proof/pours/$f.json $OUT/${f}_$tag dsf=1 clip=1 log=99 tail=3 "$@" | grep -E "RESULT|ERRORS" | sed "s/^/$tag /"; }
export -f run
xargs -P 4 -I{} bash -c 'run "{}"' < tools/proof-jobs.txt | sort > proof/results.txt
python3 tools/sheet.py "$OUT" proof/results.txt proof/all-pours.png   # needs Pillow

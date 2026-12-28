#!/bin/bash
# every stage's missions, careless shots and walks, two browsers at a time: tests/all.sh   (logs in shots/lead/log, about 15 minutes)
cd "$(dirname "$0")/.." || exit 1; L=shots/lead/log; mkdir -p $L; rm -f $L/*.txt
run(){ local o=$1; shift; node "$@" > $L/$o.txt 2>&1; echo "exit $?" >> $L/$o.txt; }
a(){ for s in street hipster food sports; do run $s-missions tests/play-$s.mjs missions; run $s-careless tests/play-$s.mjs careless walk; done; }
b(){ run hand tests/hand.mjs; run react tests/react.mjs; for s in reporter event; do run $s-missions tests/play-$s.mjs missions; run $s-careless tests/play-$s.mjs careless walk; done; for i in 1 2 3; do run wildlife-$i tests/play-wildlife.mjs --part $i; done; run nature tests/play-nature.mjs; }
a & b & wait; for f in $L/*.txt; do echo "$(basename $f .txt): $(grep -v '^$' $f | tail -2 | tr '\n' ' ' | cut -c1-220)"; done

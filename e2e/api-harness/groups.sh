#!/bin/bash
# usage: groups.sh <page> <suite> <MODE> <group...>   -> runs each group in a fresh page, prints non-OK rows + totals
H=$(cd "$(dirname "$0")" && pwd); PAGE=$1; SUITE=$2; MODE=$3; shift 3
TOT=0; BAD=0
for G in "$@"; do
  OUT=$($H/t.sh "$PAGE" "$SUITE" "$G" "$MODE")
  echo "$OUT" | grep -vE "^OK |^== total|^console:|^  " || true
  T=$(echo "$OUT" | sed -n 's/^== total \([0-9]*\) notOk \([0-9]*\)/\1/p'); N=$(echo "$OUT" | sed -n 's/^== total \([0-9]*\) notOk \([0-9]*\)/\2/p')
  [ -z "$T" ] && { echo "!! group $G produced no result"; echo "$OUT" | head -5; continue; }
  TOT=$((TOT+T)); BAD=$((BAD+N))
  echo "$OUT" | grep -E "^console:|^  " | grep -vE "minwords|noteCard" | sed "s/^/[$G] /" | head -4
done
echo "### $SUITE MODE=$MODE total=$TOT notOk=$BAD"

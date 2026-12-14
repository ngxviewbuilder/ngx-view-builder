#!/bin/bash
# usage: t.sh <page> <suite> [GROUP] [MODE] [fails]
H=$(cd "$(dirname "$0")" && pwd)
PRE="const GROUP='${3:-}'; const MODE='${4:-inner}';"
node $H/run.mjs "http://localhost:4421/$1" <(cat $H/suites/_helpers.js $H/suites/$2) "$PRE" 2>&1 | node $H/fmt.cjs ${5:-}

#!/bin/bash
# fresh-start designer suite: the builder opens empty, then a view is loaded into it
H=$(cd "$(dirname "$0")" && pwd)
node $H/run.mjs "http://localhost:4421/builder?fresh=1" <(cat $H/suites/_helpers.js $H/suites/_builder.js $H/suites/fresh.js) "const GROUP='';const MODE='';" 2>&1 | node $H/fmt.cjs ${1:-}

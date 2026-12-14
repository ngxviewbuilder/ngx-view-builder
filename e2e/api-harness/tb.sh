#!/bin/bash
# designer suite runner: tb.sh [GROUP]
H=$(cd "$(dirname "$0")" && pwd)
node $H/run.mjs http://localhost:4421/builder <(cat $H/suites/_helpers.js $H/suites/_builder.js $H/suites/builder.js) "const GROUP='${1:-}';const MODE='';" 2>&1 | node $H/fmt.cjs ${2:-}

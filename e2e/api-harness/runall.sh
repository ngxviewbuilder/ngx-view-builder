#!/bin/bash
# Runs every suite: runtime API (inner + root, per group), events, standalone, validator, designer.
H=$(cd "$(dirname "$0")" && pwd); cd $H; source groups.env
./groups.sh runtime api.js inner $APIGROUPS | tail -${TAILN:-6}
./groups.sh runtime api.js root $APIGROUPS | tail -${TAILN:-6}
echo "### events";      ./t.sh runtime events.js "" inner fails | tail -${TAILN:-6}
echo "### standalone";  ./t.sh standalone standalone.js "" inner fails | tail -4
echo "### validator";   ./t.sh validator validator.js "" inner fails | tail -4
echo "### designer";    ./tb.sh "" fails | tail -${TAILN:-12}
echo "### designer fresh start"; ./tf.sh fails | tail -8

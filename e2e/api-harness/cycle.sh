#!/bin/bash
# usage: cycle.sh [libs]  rebuild libs if "libs", copy dist into the app, build it, restart server + headless chrome
set -e
H=$(cd "$(dirname "$0")" && pwd); REPO=$(cd $H/../.. && pwd)
APP=${APP:-${XDG_CACHE_HOME:-$HOME/.cache}/nvb-api-harness/nvb-clean}
LOG=$(dirname $APP)
if [ "$1" = "libs" ]; then
  cd $REPO && npm run build:ngx-view-builder-plugin-templates > $LOG/libbuild.log 2>&1 || { grep -E "ERROR|error TS|✘" -A6 $LOG/libbuild.log | head -40; exit 1; }
fi
node $H/mkfull.mjs > /dev/null; mkdir -p $APP/public; cp -r $H/public/* $APP/public/; cp $H/app-src/*.ts $APP/src/app/
mkdir -p $APP/node_modules/@ngxviewbuilder
for p in runtime designer plugin-templates; do rm -rf $APP/node_modules/@ngxviewbuilder/$p; cp -r $REPO/dist/ngxviewbuilder/$p $APP/node_modules/@ngxviewbuilder/$p; done
rm -rf $APP/.angular/cache
cd $APP && npx ng build --configuration development > $LOG/appbuild.log 2>&1 || { grep -E "ERROR|TS[0-9]" -A6 $LOG/appbuild.log | head -40; exit 1; }
for p in $(ps -eo pid,args | grep -E "[a]pi-harness/serve.mjs|[r]emote-debugging-port=9333 --user" | awk '{print $1}'); do kill $p 2>/dev/null || true; done
sleep 1
(node $H/serve.mjs $APP/dist/$(basename $APP)/browser 4421 > $LOG/serve.log 2>&1 &)
(google-chrome --headless=new --remote-debugging-port=9333 --user-data-dir=$LOG/chrome about:blank > $LOG/chrome.log 2>&1 &)
sleep 2; echo CYCLE_OK

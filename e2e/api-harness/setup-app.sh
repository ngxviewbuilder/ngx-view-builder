#!/bin/bash
# Creates a fresh Angular app in $APP and wires the harness sources into it.
set -e
H=$(cd "$(dirname "$0")" && pwd)
APP=${APP:-${XDG_CACHE_HOME:-$HOME/.cache}/nvb-api-harness/nvb-clean}
mkdir -p "$(dirname $APP)"
if [ ! -d "$APP/node_modules/@angular/core" ]; then
  cd "$(dirname $APP)" && rm -rf "$APP" && npx -y @angular/cli@22 new "$(basename $APP)" --defaults --style=css --routing --ssr=false --skip-git --zoneless > /dev/null
  cd $APP && npm i @angular/cdk@22 @angular/forms@22 @ngxviewbuilder/runtime @ngxviewbuilder/designer @ngxviewbuilder/plugin-templates > /dev/null 2>&1
fi
cd $APP
cp $H/app-src/*.ts src/app/; cp $H/app-src/app.html src/app/app.html; cp $H/app-src/styles.css src/styles.css; cp $H/app-src/layers.css src/layers.css
rm -f src/app/app.spec.ts
mkdir -p public; cp -r $H/public/* public/
node -e '
const f="angular.json";const j=require("./"+f);const p=Object.values(j.projects)[0];const o=p.architect.build.options;
o.styles=["src/layers.css","src/styles.css"];o.allowedCommonJsDependencies=["jexl"];
p.architect.build.configurations.production.budgets=[{type:"initial",maximumWarning:"8mb",maximumError:"10mb"}];
require("fs").writeFileSync(f,JSON.stringify(j,null,2));'
echo SETUP_OK

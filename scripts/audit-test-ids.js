// Tikrina, kad kiekvienas elemento test id butu unikalus per elemento instancija.
//
// Playwright dirba strict mode: jei `getByTestId('x')` randa du mazgus, krenta
// visas testas, o ne pasirenka pirma. Todel statinis id sablone (pvz.
// data-testid="select-element-trigger") yra klaida: dvi tos pacios rusies
// elementai vienoje formoje duoda du vienodus id. Unikalumui naudojamas
// `dataPath` (pirma  jis jau nesa repeaterio eilute) arba `name`.
//
// Leisti: node scripts/audit-test-ids.js
// Grazina exit 1, jei randa statiniu id  tinka CI zingsniui.

const fs = require('fs');
const path = require('path');

const ELEMENTS_DIR = path.join(
  __dirname,
  '..',
  'projects/ngx-view-builder-runtime/src/lib/core/shared/elements',
);

/** Israiskos, kurios jau nesa instancijos zeta. */
const INSTANCE_AWARE = [
  /\btid\(/, // bendras helperis: createElementTestId
  /\bresolve[A-Za-z]*TestId\(/, // elemento savas helperis (option, cell, row)
  /\binstanceToken\(\)/, // progress-bar label / description
  /\btestId\(\)/, // element-wrapper
];

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (entry.name.endsWith('.html')) out.push(full);
  }
  return out;
}

const findings = [];

for (const file of walk(ELEMENTS_DIR)) {
  const source = fs.readFileSync(file, 'utf8');
  const lines = source.split('\n');

  lines.forEach((line, index) => {
    // 1. Visiskai statinis id.
    const staticMatch = line.match(/\sdata-testid="([^"{]+)"/);
    if (staticMatch) {
      findings.push({
        file,
        line: index + 1,
        id: staticMatch[1],
        why: 'static id: every instance of this element renders the same value',
      });
      return;
    }

    // 2. Surista israiska  tikrinam, ar joje yra instancijos zetas. Israiska
    //    gali persilieti per kelias eilutes, tad ziurim i atributo bloka.
    if (!/\[attr\.data-testid\]="/.test(line)) return;

    const rest = lines.slice(index, index + 6).join(' ');
    if (INSTANCE_AWARE.some((pattern) => pattern.test(rest))) return;
    if (/model\(\)\??\.?(dataPath|name)/.test(rest)) {
      // Naudoja name/dataPath tiesiogiai  praleidziam, bet pazymim jei tik name.
      if (!/dataPath/.test(rest)) {
        findings.push({
          file,
          line: index + 1,
          id: rest.slice(0, 80).trim(),
          why: 'keys off name only: two repeater rows share the name, only dataPath differs',
        });
      }
      return;
    }

    findings.push({
      file,
      line: index + 1,
      id: rest.slice(0, 80).trim(),
      why: 'no instance token found in the expression',
    });
  });
}

const root = path.join(__dirname, '..');
for (const finding of findings) {
  const relative = path.relative(root, finding.file);
  console.log(`${relative}:${finding.line}\n    ${finding.id}\n    -> ${finding.why}\n`);
}

console.log(
  findings.length === 0
    ? 'OK: every element test id carries a dataPath or name token.'
    : `${findings.length} test id(s) are not unique per element instance.`,
);

process.exit(findings.length === 0 ? 0 : 1);

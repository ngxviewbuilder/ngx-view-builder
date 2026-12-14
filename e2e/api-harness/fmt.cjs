let s = require('fs').readFileSync(0, 'utf8'); const i = s.indexOf('--- console'); let o;
try { o = JSON.parse(s.slice(0, i)); } catch { console.log(s.slice(0, 2000)); process.exit(); }
if (!o || !o.rows) { console.log(s.slice(0, 4000)); process.exit(); }
const only = process.argv[2] === 'fails';
(o.rows || []).forEach(([g, n, st, d]) => { if (!only || st !== 'OK') console.log(st.padEnd(5), g.padEnd(12), n.slice(0, 62).padEnd(62), (d || '').slice(0, 130)); });
console.log(`== total ${o.total} notOk ${o.notOk}`);
const c = s.slice(i).split('\n').filter(l => !/^--- console/.test(l) && l.trim()); if (c.length) console.log('console:', c.slice(0, 10).join('\n  '));

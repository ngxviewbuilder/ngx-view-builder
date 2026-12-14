const R = {}; const wait = (ms) => new Promise(r => setTimeout(r, ms));
const all = (r, sel, acc = []) => { r.querySelectorAll(sel).forEach(e => acc.push(e)); r.querySelectorAll('*').forEach(e => e.shadowRoot && all(e.shadowRoot, sel, acc)); return acc; };
const q = (tid) => { const m = all(document, `[data-testid="${tid}"]`); return m.find(visible) ?? m[0]; };
const textOn = (re) => all(document, '*').some(e => e.childElementCount === 0 && re.test((e.textContent || '').trim()));
const visible = (el) => !!el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
const click = async (el, count = 1) => { if (!el) return false; el.scrollIntoView({ block: 'center' }); await wait(120); const r = el.getBoundingClientRect(); cdpType(JSON.stringify({ click: [r.x + Math.min(r.width / 2, 30), r.y + r.height / 2], count })); await wait(450); return true; };
const hover = async (el) => { el.scrollIntoView({ block: 'center' }); await wait(100); const r = el.getBoundingClientRect(); cdpType(JSON.stringify({ hover: [r.x + r.width / 2, r.y + r.height / 2] })); await wait(400); };
const typeText = async (text) => { cdpType(JSON.stringify({ text })); await wait(300); };
const key = async (k, vk) => { cdpType(JSON.stringify({ key: k, vk })); await wait(300); };
const ctrl = async (k, shift = false) => { cdpType(JSON.stringify({ mods: { key: k, code: 'Key' + k.toUpperCase(), m: shift ? 10 : 2, vk: k.toUpperCase().charCodeAt(0) } })); await wait(600); };
const S = (x) => { try { return JSON.parse(JSON.stringify(x)); } catch { return String(x); } };
const OUT = [];
const ok = (cond, detail) => ({ pass: !!cond, detail });
const ONLY = (typeof GROUP !== 'undefined' && GROUP) ? GROUP : '';
async function t(group, name, fn) {
  if (ONLY && !ONLY.split(',').includes(group)) return;
  try { const r = await fn(); OUT.push([group, name, r?.pass ? 'OK' : 'FAIL', r?.detail === undefined ? '' : JSON.stringify(r.detail)?.slice(0, 200)]); }
  catch (e) { OUT.push([group, name, 'THROW', String(e?.message || e).slice(0, 200)]); }
}
const report = () => ({ total: OUT.length, notOk: OUT.filter(r => r[2] !== 'OK').length, rows: OUT });

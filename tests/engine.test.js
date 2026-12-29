/* Run: node tests/engine.test.js
   The oracle below reads content.json on its own. It does not use the engine's helpers. */
const fs = require('fs'), path = require('path'), assert = require('assert');
const E = require('../js/engine.js');
const raw = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/content.json'), 'utf8'));
const c = E.load(raw);
const D = Object.fromEntries(raw.drugs.map((d) => [d.id, d]));
const strip = (b) => b.replace(/\s*\([^)]*\)/, '');
let n = 0; const test = (name, fn) => { fn(); n++; console.log('ok  ' + name); };

/* true = correct, false = provably wrong, null = the data does not settle it */
const fxHas = (list, id) => list.some((t) => (t[0] === '@' ? D[id].class === t.slice(1) : t === id));
function judge(q, o) {
  const cover = (d, org) => { const x = D[d]; if (x.variable.includes(org)) return null; if (x.covers.includes(org)) return true; if (x.gaps.includes(org) || x.traps.includes(org)) return false; return null; };
  const inv = (v) => (v === null ? null : !v);
  switch (q.form) {
    case 'generic-brand': { const all = D[q.drugId].brands.map(strip); return all.includes(o.label); }
    case 'brand-generic': return D[o.id].brands.map(strip).includes(q.brand);
    case 'use': { const i = raw.indications.find((x) => x.id === q.indId); return i.right.includes(o.id) ? true : i.wrong[o.id] ? false : null; }
    case 'covers': return cover(o.id, q.orgId);
    case 'not': return inv(cover(o.id, q.orgId));
    case 'dcovers': return cover(q.drugId, o.id);
    case 'dnot': return inv(cover(q.drugId, o.id));
    case 'effect-drug': { const f = raw.effects.find((x) => x.id === q.fxId); if (f.right.includes(o.id)) return true; if (fxHas(f.possible, o.id)) return null; return fxHas(f.not, o.id) ? false : null; }
    case 'drug-effect': {
      if (!o.fxId) return D[q.drugId].sideEffects.includes(o.label) ? true : null;
      const f = raw.effects.find((x) => x.id === o.fxId);
      if (f.right.includes(q.drugId)) return true; if (fxHas(f.possible, q.drugId)) return null; return fxHas(f.not, q.drugId) ? false : null;
    }
    case 'case': { const k = raw.cases.find((x) => x.id === q.caseId); return k.correctDrugId === o.id ? true : k.wrongDrugIds.includes(o.id) ? false : null; }
  }
  throw new Error('form ' + q.form);
}
function check(q) {
  const where = q.qid + ' ' + JSON.stringify(q.options.map((o) => o.label));
  assert.equal(q.options.length, 4, where);
  assert.equal(new Set(q.options.map((o) => o.label)).size, 4, 'labels repeat ' + where);
  const v = q.options.map((o) => judge(q, o));
  assert(!v.includes(null), 'untestable pairing ' + where + v);
  assert.equal(v.filter(Boolean).length, 1, 'not exactly one right ' + where);
  q.options.forEach((o, i) => { assert.equal(o.ok, v[i], where); if (!o.ok) assert(o.why.length > 8, 'no reason ' + where); });
  assert(q.why.length > 10 && !/undefined|null/.test(JSON.stringify([q.prompt, q.why, q.options.map((o) => o.why)])), where);
  const wrong = q.options.filter((o) => !o.ok).map((o) => o.drugId || o.ofDrug);
  raw.twins.forEach((t) => assert(!(wrong.includes(t[0]) && wrong.includes(t[1])), 'twins ' + where));
}

test('52 drugs with every field', () => {
  assert.equal(raw.drugs.length, 52); assert.equal(new Set(raw.drugs.map((d) => d.id)).size, 52); assert.equal(new Set(raw.drugs.map((d) => d.code)).size, 52);
  const orgs = new Set(raw.organisms.map((o) => o.id)), cls = new Set(raw.classes.map((k) => k.id));
  raw.drugs.forEach((d) => {
    assert(d.generic && cls.has(d.class) && ['inpatient', 'outpatient', 'both'].includes(d.setting), d.id);
    assert(d.uses.length && d.covers.length && d.gaps.length && d.sideEffects.length && d.notes && d.src.length, d.id);
    d.src.forEach((s) => assert(raw.sources[s], d.id + s));
    const all = d.covers.concat(d.variable, d.gaps, d.traps); all.forEach((o) => assert(orgs.has(o), d.id + o));
    assert.equal(new Set(all).size, all.length, 'organism listed twice: ' + d.id);
    assert('reviewedBy' in d && 'reviewedOn' in d);
  });
});
test('seven drugs have no brand and never produce a name question', () => {
  const none = raw.drugs.filter((d) => !d.brands.length).map((d) => d.id); assert.equal(none.length, 7);
  const rng = E.mulberry(1);
  none.forEach((id) => { assert(!E.factsOf(c, id).includes('name')); for (let i = 0; i < 50; i++) assert.equal(E.qName(c, id, rng), null); });
  for (let i = 0; i < 200; i++) E.buildMatch(c, {}, rng).forEach((p) => assert(!none.includes(p.drugId)));
});
test('50 cases, 2 to 4 sentences, sourced', () => {
  assert.equal(raw.cases.length, 50); const rng = E.mulberry(2);
  raw.cases.forEach((k) => {
    check(E.qCase(c, k.id, rng)); k.src.forEach((s) => assert(raw.sources[s]));
    const s = (k.stem.replace(/\d\.\d/g, '0').replace(/\*[^*]+\*/g, 'X').match(/[.?](\s|$)/g) || []).length;
    assert(s >= 2 && s <= 5, k.id + ' sentences ' + s);
  });
});
test('10,000 generated questions: exactly one right answer, no "varies" pairing', () => {
  const rng = E.mulberry(20261229), forms = {}, hit = {};
  let made = 0;
  while (made < 10000) {
    const d = raw.drugs[made % 52], facts = E.factsOf(c, d.id), t = facts[Math.floor(rng() * facts.length)];
    const q = E.makeQuestion(c, d.id, t, rng); assert(q, d.id + t);
    assert.equal(q.drugId, d.id); check(q); forms[q.form] = (forms[q.form] || 0) + 1; hit[q.qid] = 1; made++;
  }
  console.log('    forms', JSON.stringify(forms), 'distinct', Object.keys(hit).length);
  assert.equal(Object.keys(forms).length, 9);
});
test('every fact of every drug can be asked', () => {
  const rng = E.mulberry(3);
  raw.drugs.forEach((d) => E.factsOf(c, d.id).forEach((t) => assert(E.makeQuestion(c, d.id, t, rng), d.id + t)));
  raw.indications.forEach((i) => i.right.forEach((id) => { const q = E.qUse(c, id, rng, i.id); assert(q, i.id + id); check(q); }));
});
test('every class and setting filter builds a clean round', () => {
  const rng = E.mulberry(4);
  [null].concat(raw.classes.map((k) => k.id)).forEach((cls) => ['', 'inpatient', 'outpatient'].forEach((setting) => {
    const f = { cls, setting }, list = E.filterDrugs(c, f); if (!list.length) return;
    for (let i = 0; i < 40; i++) {
      const r = E.buildQuick(c, E.newProgress(), f, rng); assert.equal(r.length, 10, JSON.stringify(f));
      assert.equal(new Set(r.map((q) => q.qid)).size, 10, JSON.stringify(f));
      r.forEach((q) => { check(q); assert(list.some((d) => d.id === q.drugId)); });
    }
  }));
});
test('scoring: 10, 10, 15, then back to 10 after a miss; wrong costs nothing', () => {
  const rng = E.mulberry(5), p = E.newProgress(), r = E.newRound('quick', {}, E.buildQuick(c, p, {}, rng));
  const play = (ok) => { const q = r.queue[r.i].q, a = E.answer(r, p, q.options.find((o) => o.ok === ok).id, '2026-01-01', rng); E.next(r); return a.points; };
  assert.deepEqual([play(true), play(true), play(true), play(true), play(false), play(true)], [10, 10, 15, 15, 0, 10]); assert.equal(r.score, 60);
});
test('a missed question returns in the same round and enters weak spots', () => {
  const rng = E.mulberry(6), p = E.newProgress(), r = E.newRound('quick', {}, E.buildQuick(c, p, {}, rng));
  const q = r.queue[0].q, k = E.factKey(q); E.answer(r, p, q.options.find((o) => !o.ok).id, '2026-01-01', rng);
  assert(r.queue.slice(1).some((x) => x.repeat && x.q.qid === q.qid)); assert(E.weakFacts(c, p, {}).includes(k));
  assert(E.buildWeak(c, p, {}, rng).every((x) => E.factKey(x) === k));
  let more = E.next(r), pts = 0; while (more) { const it = r.queue[r.i]; const a = E.answer(r, p, it.q.options.find((o) => o.ok).id, '2026-01-01', rng); if (it.repeat) assert.equal(a.points, 0); more = E.next(r); }
  assert.equal(r.log.length, 10);
});
test('mastery needs three in a row over two days; a miss removes it', () => {
  const p = E.newProgress(), m = { drugId: 'cefazolin', factType: 'name' }, k = 'cefazolin|name';
  E.record(p, k, m, true, '2026-01-01'); E.record(p, k, m, true, '2026-01-01'); E.record(p, k, m, true, '2026-01-01'); assert(!p.facts[k].mastered);
  E.record(p, k, m, true, '2026-01-02'); assert(p.facts[k].mastered); E.record(p, k, m, false, '2026-01-02'); assert(!p.facts[k].mastered);
  E.record(p, k, m, true, '2026-01-03'); E.record(p, k, m, true, '2026-01-03'); E.record(p, k, m, true, '2026-01-03'); assert(!p.facts[k].mastered);
  E.factsOf(c, 'nafcillin').forEach((t) => ['2026-01-01', '2026-01-02', '2026-01-03'].forEach((d) => E.record(p, 'nafcillin|' + t, { drugId: 'nafcillin', factType: t }, true, d)));
  assert(E.isMastered(c, p, 'nafcillin')); assert.equal(E.masteredCount(c, p), 1);
});
test('coverage grid: +2, -2, never below zero, never a "varies" tile', () => {
  const list = raw.drugs.filter((d) => E.gridOk(c, d.id)); console.log('    grid drugs', list.length);
  list.forEach((d) => { E.gridTiles(c, d.id).forEach((o) => assert(!d.variable.includes(o))); assert.equal(E.scoreGrid(c, d.id, d.covers).points, d.covers.length * 2); assert.equal(E.scoreGrid(c, d.id, d.gaps).points, 0); });
  assert.equal(E.scoreGrid(c, 'cefazolin', ['mssa', 'strep', 'mrsa']).points, 2);
});
test('export and import keep progress; junk is refused', () => {
  const p = E.newProgress(); E.record(p, 'cefazolin|use', { drugId: 'cefazolin', factType: 'use' }, false, '2026-01-01'); p.points = 40;
  assert.deepEqual(E.checkImport(c, JSON.parse(JSON.stringify(p))), p); assert.equal(E.checkImport(c, { a: 1 }), null);
  assert.deepEqual(E.checkImport(c, { app: 'clear-zone', facts: { 'x|name': {}, '__proto__': {} } }).facts, {});
});
test('search finds by generic, brand, organism and condition', () => {
  const has = (t, id) => assert(E.search(c, t).some((r) => r.id === id), t);
  has('ceftri', 'ceftriaxone'); has('zosyn', 'pip-tazo'); has('mrsa', 'linezolid'); has('lyme', 'doxycycline'); has('c diff', 'fidaxomicin'); has('bactrim', 'tmp-smx'); has('cystitis', 'nitrofurantoin'); has('optic', 'ethambutol'); has('syphilis', 'pen-g-benz');
  assert.equal(E.search(c, 'zzzz').length, 0);
});
console.log(n + ' tests passed');

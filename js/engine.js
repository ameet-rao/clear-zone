/* Clear Zone engine. Pure logic: no DOM, runs in the browser and in Node.
   Every wrong option comes from a field that marks it wrong. Anything listed
   as "variable" or "possible" is never used in a question. */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.CZEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const ROUND = 10;
  const FACTS = ['name', 'use', 'coverage', 'side'];
  // Labels too qualified to read well as "Which drug covers ...?"
  const ORG_AS_PROMPT_SKIP = new Set(['rifampin|mssa', 'amikacin|mac']);
  const ORG_AS_WRONG_SKIP = new Set(['rifampin|mssa', 'amikacin|mac', 'fosfomycin|esbl']);
  const SAME_NAME = [['vanc-iv', 'vanc-po']];

  function mulberry(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffle(list, rng) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  const pick = (list, rng) => list[Math.floor(rng() * list.length)];
  function weighted(list, weight, rng) {
    let total = 0;
    const w = list.map((x) => { const v = weight(x); total += v; return v; });
    let r = rng() * total;
    for (let i = 0; i < list.length; i++) { r -= w[i]; if (r <= 0) return list[i]; }
    return list[list.length - 1];
  }

  /* ---------- content ---------- */
  function load(raw) {
    const c = {
      raw, version: raw.version, sources: raw.sources, tips: raw.organismTips, twins: raw.twins,
      classes: raw.classes, classById: {}, orgs: raw.organisms, org: {},
      drugs: raw.drugs, drug: {}, inds: raw.indications, ind: {}, fx: [], fxById: {},
      cases: raw.cases, caseById: {}
    };
    raw.classes.forEach((k) => (c.classById[k.id] = k));
    raw.organisms.forEach((o) => (c.org[o.id] = o));
    raw.drugs.forEach((d) => (c.drug[d.id] = d));
    raw.indications.forEach((i) => (c.ind[i.id] = i));
    raw.cases.forEach((k) => (c.caseById[k.id] = k));
    c.fx = raw.effects.map((f) => {
      const not = new Set();
      f.not.forEach((t) => {
        if (t[0] === '@') raw.drugs.filter((d) => d.class === t.slice(1)).forEach((d) => not.add(d.id));
        else not.add(t);
      });
      const possible = new Set();
      f.possible.forEach((t) => {
        if (t[0] === '@') raw.drugs.filter((d) => d.class === t.slice(1)).forEach((d) => possible.add(d.id));
        else possible.add(t);
      });
      f.right.concat([...possible]).forEach((id) => not.delete(id));
      const g = Object.assign({}, f, { not, possible });
      c.fxById[f.id] = g;
      return g;
    });
    // brand index, without notes such as "(oral)"
    c.brands = {};
    raw.drugs.forEach((d) => (c.brands[d.id] = [...new Set(d.brands.map(plainBrand))]));
    c.byRight = {}; c.fxRight = {}; c.fxNot = {};
    raw.drugs.forEach((d) => {
      c.byRight[d.id] = c.inds.filter((i) => i.right.includes(d.id));
      c.fxRight[d.id] = c.fx.filter((f) => f.right.includes(d.id));
      c.fxNot[d.id] = c.fx.filter((f) => f.rev && f.not.has(d.id));
    });
    return c;
  }
  const plainBrand = (b) => b.replace(/\s*\([^)]*\)/, '');
  const lower = (name) => name[0].toLowerCase() + name.slice(1);
  const nameOf = (c, id) => c.drug[id].generic;
  const orgLabel = (c, d, o) => (d && d.as && d.as[o]) || c.org[o].name;
  // Lower-case the first letter only for plain English labels.
  function midSentence(label) {
    if (/^(\*|[A-Z]{2,}|[A-Z]\.|AmpC)/.test(label)) return label;
    return lower(label);
  }

  function factsOf(c, id) {
    return FACTS.filter((f) => f !== 'name' || c.brands[id].length > 0);
  }
  const gridTiles = (c, id) => {
    const d = c.drug[id];
    return d.covers.concat(d.gaps).filter((o) => !c.org[o].site);
  };
  const gridOk = (c, id) => gridTiles(c, id).length >= 6;

  function filterDrugs(c, filter) {
    filter = filter || {};
    return c.drugs.filter((d) =>
      (!filter.cls || d.class === filter.cls) &&
      (!filter.setting || d.setting === 'both' || d.setting === filter.setting));
  }

  /* ---------- distractors ---------- */
  function twinConflict(c, a, b) {
    return a !== b && c.twins.concat(SAME_NAME).some((t) => t.includes(a) && t.includes(b));
  }
  // Same class first, then same setting, then chance. Never two twins as wrong options.
  function pickWrong(c, right, pool, n, rng) {
    const R = c.drug[right];
    const ranked = pool
      .filter((id) => id !== right)
      .map((id) => {
        const d = c.drug[id];
        let s = rng() * 2.2;
        if (R && d.class === R.class) s += 1.5;
        if (R && (d.setting === R.setting || d.setting === 'both' || R.setting === 'both')) s += 0.7;
        return { id, s };
      })
      .sort((a, b) => b.s - a.s);
    const out = [];
    for (const { id } of ranked) {
      if (out.some((x) => twinConflict(c, x, id))) continue;
      out.push(id);
      if (out.length === n) break;
    }
    return out;
  }
  const finish = (q, rng) => { q.options = shuffle(q.options, rng); return q; };
  const drugOpt = (c, id, ok, why) => ({ id, label: nameOf(c, id), drugId: id, ok, why: why || '' });

  /* ---------- question makers ---------- */
  function qName(c, id, rng) {
    const own = c.brands[id];
    if (!own.length) return null;
    const d = c.drug[id];
    const same = (SAME_NAME.find((g) => g.includes(id)) || [id]);
    const others = c.drugs.map((x) => x.id).filter((x) => !same.includes(x) && c.brands[x].length);
    const brand = pick(own, rng);
    if (rng() < 0.5) {
      const wrong = pickWrong(c, id, others, 3, rng);
      return finish({
        qid: 'name:gb:' + id, form: 'generic-brand', factType: 'name', drugId: id,
        prompt: `Which is a brand name for ${lower(d.generic)}?`,
        options: [{ id: brand, label: brand, ok: true, why: '' }].concat(wrong.map((w) => {
          const b = pick(c.brands[w], rng);
          return { id: b, label: b, ok: false, ofDrug: w, why: `${b} is ${lower(nameOf(c, w))}.` };
        })),
        why: `${brand} is ${lower(d.generic)}.` + (own.length > 1 ? ` It is also sold as ${own.filter((b) => b !== brand).join(' and ')}.` : '')
      }, rng);
    }
    const wrong = pickWrong(c, id, c.drugs.map((x) => x.id).filter((x) => !same.includes(x)), 3, rng);
    return finish({
      qid: 'name:bg:' + id, form: 'brand-generic', factType: 'name', drugId: id, brand,
      prompt: `What is the generic name of ${brand}?`,
      options: [drugOpt(c, id, true)].concat(wrong.map((w) => drugOpt(c, w, false,
        c.brands[w].length ? `${nameOf(c, w)} is sold as ${c.brands[w][0]}.` : `${nameOf(c, w)} is known by its generic name.`))),
      why: `${brand} is the brand name of ${lower(d.generic)}.`
    }, rng);
  }

  function qUse(c, id, rng, indId) {
    const pool = indId ? [c.ind[indId]] : c.byRight[id];
    if (!pool.length) return null;
    const i = pick(pool, rng);
    const wrong = pickWrong(c, id, Object.keys(i.wrong), 3, rng);
    if (wrong.length < 3) return null;
    return finish({
      qid: 'use:' + i.id + ':' + id, form: 'use', factType: 'use', drugId: id, indId: i.id, orgId: i.organism,
      prompt: i.q,
      options: [drugOpt(c, id, true)].concat(wrong.map((w) => drugOpt(c, w, false, i.wrong[w]))),
      why: i.why
    }, rng);
  }

  const marks = (d, o) => d.gaps.includes(o) || d.traps.includes(o);
  function qCoverage(c, id, rng, wantForm) {
    const d = c.drug[id];
    const forms = shuffle(wantForm ? [wantForm] : ['covers', 'covers', 'not', 'dcovers', 'dnot'], rng);
    for (const form of forms) {
      const q = { covers: covA, not: covB, dcovers: covC, dnot: covD }[form](c, d, rng);
      if (q) return finish(q, rng);
    }
    return null;
  }
  const NEG = new Set(['hflu', 'enteric', 'esbl', 'pseud', 'ampc', 'steno', 'acin', 'proteus', 'ecoli', 'etec', 'mening', 'gono', 'pert', 'campy', 'hpyl']);
  const POS = new Set(['strep', 'pneumo', 'mssa', 'mrsa', 'efaec', 'vre', 'listeria', 'sapro']);
  const BETA = new Set(['penicillins', 'cephalosporins', 'carbapenems']);
  /* Why a drug misses an organism, in one sentence. Falls back to '' when there is no short, true reason. */
  function gapReason(c, id, o) {
    const d = c.drug[id], k = d.class, beta = BETA.has(k), azt = id === 'aztreonam';
    const staphPen = ['nafcillin', 'oxacillin', 'dicloxacillin'].includes(id);
    const amino = ['gentamicin', 'tobramycin', 'amikacin'].includes(id);
    if (id === 'metronidazole' && !['cdiff', 'mac'].includes(o)) return 'Metronidazole works on anaerobes and some protozoa, not on aerobic bacteria.';
    if (['isoniazid', 'pyrazinamide', 'ethambutol'].includes(id) && o !== 'mac') return 'It works only on mycobacteria.';
    if (o === 'mac' && (id === 'isoniazid' || id === 'pyrazinamide')) return 'MAC is naturally resistant to it, unlike *M. tuberculosis*.';
    if (azt && (POS.has(o) || o === 'anaer' || o === 'oral')) return 'Aztreonam works only on aerobic gram-negatives.';
    if (beta && (o === 'atyp' || o === 'ctrach' || o === 'rick')) return 'Beta-lactams attack the cell wall, and these organisms lack a usable cell wall target.';
    if (beta && o === 'mrsa') return 'MRSA has an altered binding protein (PBP2a) that blocks every beta-lactam except ceftaroline.';
    if (o === 'mssa' && k === 'penicillins') return 'Most staph make penicillinase, which destroys it.';
    if (k === 'cephalosporins' && (o === 'efaec' || o === 'vre')) return 'Enterococci are naturally resistant to cephalosporins.';
    if (k === 'cephalosporins' && o === 'listeria') return '*Listeria* is naturally resistant to cephalosporins.';
    if (staphPen && (o === 'efaec' || o === 'vre')) return 'Antistaphylococcal penicillins miss enterococci.';
    if (id === 'ertapenem' && ['efaec', 'pseud', 'acin'].includes(o)) return 'Ertapenem is the carbapenem that misses *Pseudomonas*, *Acinetobacter* and enterococci.';
    if (o === 'vre' && k === 'penicillins') return 'Most VRE is *E. faecium*, which is usually resistant to penicillins too.';
    if (o === 'vre' && id === 'vanc-iv') return 'VRE changes the cell wall target that vancomycin binds.';
    if (o === 'steno' && k === 'carbapenems') return '*Stenotrophomonas* makes an enzyme that destroys carbapenems.';
    if (o === 'esbl' && beta) return 'ESBL enzymes break it down.';
    if (o === 'ampc' && beta) return 'AmpC enzymes break it down, and their production can rise during treatment.';
    if (staphPen && NEG.has(o)) return 'Antistaphylococcal penicillins do not cover gram-negatives.';
    if (NEG.has(o) && ['vanc-iv', 'daptomycin'].includes(id)) return 'It cannot cross the outer membrane of gram-negatives.';
    if (NEG.has(o) && id === 'linezolid') return 'Gram-negatives pump it out.';
    if (id === 'clindamycin' && NEG.has(o)) return 'Clindamycin does not cover aerobic gram-negatives.';
    if (id === 'clindamycin' && (o === 'efaec' || o === 'vre')) return 'Enterococci are naturally resistant to clindamycin.';
    if (amino && (o === 'anaer' || o === 'oral')) return 'Aminoglycosides need oxygen to enter bacteria, so anaerobes escape.';
    if (amino && POS.has(o)) return 'Used alone, aminoglycosides are not reliable for gram-positives.';
    if (o === 'pseud') {
      if (k === 'cephalosporins') return 'Of the common cephalosporins, only ceftazidime and cefepime cover *Pseudomonas*.';
      if (k === 'penicillins') return 'Of the common penicillins, only piperacillin-tazobactam covers *Pseudomonas*.';
      if (id === 'moxifloxacin') return 'Moxifloxacin is the fluoroquinolone that misses *Pseudomonas*.';
    }
    if (o === 'anaer' && k === 'cephalosporins') return 'Of the common cephalosporins, only cefoxitin covers gut anaerobes.';
    if (o === 'anaer' && k === 'penicillins') return '*B. fragilis* makes beta-lactamase, so a penicillin needs an inhibitor to work.';
    if (o === 'proteus') return '*Proteus* is naturally resistant to it.';
    if (o === 'cdiff' && id === 'vanc-iv') return 'IV vancomycin does not reach the colon.';
    if (o === 'cdiff' && !azt) return 'It is a known trigger of *C. difficile* infection, not a treatment.';
    return '';
  }
  const gapFact = (c, id, o, name) => `${nameOf(c, id)} does not cover ${midSentence(name)}.`;
  const gapWhy = (c, id, o, name) => gapReason(c, id, o) || gapFact(c, id, o, name);
  const LIST_TIP = new Set(['mrsa', 'pseud', 'vre', 'esbl', 'anaer', 'atyp', 'listeria', 'mtb', 'mac', 'cdiff']);
  function coverMore(c, d, o) { // a second sentence for "D covers X"
    if (LIST_TIP.has(o) && c.tips[o]) return ' ' + c.tips[o];
    const rest = d.covers.filter((x) => x !== o).slice(0, 3).map((x) => midSentence(orgLabel(c, d, x)));
    return rest.length ? ` It also covers ${listText(rest)}.` : '';
  }

  const joinWhy = (a, b) => (b ? a + ' ' + b : a);
  function covA(c, d, rng) { // Which drug covers X?
    for (const o of shuffle(d.covers, rng)) {
      if (c.org[o].site || ORG_AS_PROMPT_SKIP.has(d.id + '|' + o)) continue;
      const wrong = pickWrong(c, d.id, c.drugs.filter((x) => marks(x, o)).map((x) => x.id), 3, rng);
      if (wrong.length < 3) continue;
      const label = midSentence(orgLabel(c, d, o));
      return {
        qid: 'cov:A:' + o + ':' + d.id, form: 'covers', factType: 'coverage', drugId: d.id, orgId: o,
        prompt: `Which drug covers ${label}?`,
        options: [drugOpt(c, d.id, true)].concat(wrong.map((w) => drugOpt(c, w, false, gapWhy(c, w, o, orgLabel(c, d, o))))),
        why: `${d.generic} covers ${label}.` + coverMore(c, d, o)
      };
    }
    return null;
  }
  function covB(c, d, rng) { // Which drug does NOT cover X?
    for (const o of shuffle(d.gaps, rng)) {
      if (c.org[o].site) continue;
      const pool = c.drugs.filter((x) => x.covers.includes(o) && !ORG_AS_WRONG_SKIP.has(x.id + '|' + o)).map((x) => x.id);
      const wrong = pickWrong(c, d.id, pool, 3, rng);
      if (wrong.length < 3) continue;
      const label = midSentence(c.org[o].name);
      return {
        qid: 'cov:B:' + o + ':' + d.id, form: 'not', factType: 'coverage', drugId: d.id, orgId: o, negative: true,
        prompt: `Which drug does *not* cover ${label}?`,
        options: [drugOpt(c, d.id, true)].concat(wrong.map((w) => drugOpt(c, w, false,
          `${nameOf(c, w)} does cover ${midSentence(orgLabel(c, c.drug[w], o))}.`))),
        why: joinWhy(gapFact(c, d.id, o, c.org[o].name), gapReason(c, d.id, o)) + (gapReason(c, d.id, o) || !LIST_TIP.has(o) ? '' : ' ' + c.tips[o])
      };
    }
    return null;
  }
  const orgOpt = (c, d, o, ok, why) => ({ id: o, label: orgLabel(c, d, o), orgId: o, ok, why: why || '' });
  const verb = (c, list) => (list.some((o) => c.org[o].site) ? 'treat' : 'cover');
  function covC(c, d, rng) { // Which does D cover?
    const gaps = shuffle([...new Set(d.gaps.concat(d.traps))], rng);
    if (!d.covers.length || gaps.length < 3) return null;
    const o = pick(d.covers, rng), wrong = gaps.slice(0, 3), v = verb(c, wrong);
    return {
      qid: 'cov:C:' + o + ':' + d.id, form: 'dcovers', factType: 'coverage', drugId: d.id, orgId: o,
      prompt: `Which of these does ${lower(d.generic)} ${v}?`,
      options: [orgOpt(c, d, o, true)].concat(wrong.map((w) => orgOpt(c, d, w, false, gapReason(c, d.id, w) || `${d.generic} does not ${v} ${midSentence(orgLabel(c, d, w))}.`))),
      why: `${d.generic} ${v}s ${midSentence(orgLabel(c, d, o))}.` + coverMore(c, d, o)
    };
  }
  function covD(c, d, rng) { // Which does D NOT cover?
    if (d.covers.length < 3 || !d.gaps.length) return null;
    const o = pick(d.gaps, rng), wrong = shuffle(d.covers, rng).slice(0, 3), v = verb(c, [o]);
    return {
      qid: 'cov:D:' + o + ':' + d.id, form: 'dnot', factType: 'coverage', drugId: d.id, orgId: o, negative: true,
      prompt: `Which of these does ${lower(d.generic)} *not* ${v}?`,
      options: [orgOpt(c, d, o, true)].concat(wrong.map((w) => orgOpt(c, d, w, false, `${d.generic} does cover ${midSentence(orgLabel(c, d, w))}.`))),
      why: joinWhy(`${d.generic} does not ${v} ${midSentence(orgLabel(c, d, o))}.`, gapReason(c, d.id, o))
    };
  }

  function qSide(c, id, rng, want) {
    const d = c.drug[id];
    const fwd = c.fxRight[id].map((f) => () => {
      const wrong = pickWrong(c, id, [...f.not], 3, rng);
      if (wrong.length < 3) return null;
      return {
        qid: 'side:F:' + f.id + ':' + id, form: 'effect-drug', factType: 'side', drugId: id, fxId: f.id,
        prompt: f.q,
        options: [drugOpt(c, id, true)].concat(wrong.map((w) => drugOpt(c, w, false,
          `Its main side effects are ${listText(c.drug[w].sideEffects.slice(0, 2).map(midSentence))}.`))),
        why: f.why
      };
    });
    const rev = () => {
      const own = pick(d.sideEffects, rng);
      const seen = new Set();
      const labels = shuffle(c.fxNot[id], rng).filter((f) => !seen.has(f.rev) && seen.add(f.rev)).slice(0, 3);
      if (labels.length < 3) return null;
      const match = c.fxRight[id].find((f) => f.label === own || f.rev === own);
      return {
        qid: 'side:R:' + own + ':' + id, form: 'drug-effect', factType: 'side', drugId: id, own,
        prompt: `Which is a main side effect of ${lower(d.generic)}?`,
        options: [{ id: own, label: own, ok: true, why: '' }].concat(labels.map((f) => ({
          id: 'fx:' + f.id, label: f.rev, fxId: f.id, ok: false,
          why: `That points to ${listText(f.right.slice(0, 3).map((x) => lower(nameOf(c, x))), 'or')}.`
        }))),
        why: match ? match.why : `Main side effects of ${lower(d.generic)}: ${listText(d.sideEffects.map(midSentence))}.`
      };
    };
    const order = want === 'F' ? fwd : want === 'R' ? [rev] : (rng() < 0.62 ? shuffle(fwd, rng).concat(rev) : [rev].concat(fwd));
    for (const make of order) { const q = make(); if (q) return finish(q, rng); }
    return null;
  }
  function listText(a, word) {
    word = word || 'and';
    if (a.length < 2) return a.join('');
    return a.slice(0, -1).join(', ') + ` ${word} ` + a[a.length - 1];
  }

  function qCase(c, caseId, rng) {
    const k = c.caseById[caseId];
    return finish({
      qid: 'case:' + k.id, form: 'case', factType: 'case', drugId: k.correctDrugId, caseId: k.id,
      stem: k.stem, prompt: k.ask, tag: k.tag,
      options: [drugOpt(c, k.correctDrugId, true)].concat(k.wrongDrugIds.map((w) => drugOpt(c, w, false, k.wrongReasons[w]))),
      why: k.explanation
    }, rng);
  }
  function makeQuestion(c, id, factType, rng) {
    return { name: qName, use: qUse, coverage: qCoverage, side: qSide }[factType](c, id, rng);
  }

  /* ---------- progress ---------- */
  const factKey = (q) => (q.factType === 'case' ? 'case:' + q.caseId : q.drugId + '|' + q.factType);
  function newProgress() {
    return { app: 'clear-zone', v: 1, facts: {}, best: {}, rounds: 0, points: 0 };
  }
  // Local calendar date, so "two days" means the player's days.
  function dayOf(date) {
    const d = date || new Date(), p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }
  function record(prog, key, meta, ok, day) {
    let f = prog.facts[key];
    if (!f) f = prog.facts[key] = { drugId: meta.drugId, factType: meta.factType, correctStreak: 0, lastCorrectDates: [], missCount: 0, mastered: false, weak: false };
    if (ok) {
      f.correctStreak++;
      if (!f.lastCorrectDates.includes(day)) f.lastCorrectDates = f.lastCorrectDates.concat(day).slice(-3);
      if (f.correctStreak >= 3 && f.lastCorrectDates.length >= 2) f.mastered = true;
      if (f.weak && f.correctStreak >= 2) f.weak = false;
    } else {
      f.correctStreak = 0; f.lastCorrectDates = []; f.mastered = false; f.missCount++; f.weak = true;
    }
    return f;
  }
  const isMastered = (c, prog, id) => factsOf(c, id).every((t) => (prog.facts[id + '|' + t] || {}).mastered);
  function drugLevel(c, prog, id) { // 0..1, how large the drug's clear zone is
    const fs = factsOf(c, id);
    return fs.reduce((s, t) => {
      const f = prog.facts[id + '|' + t];
      return s + (!f ? 0 : f.mastered ? 1 : Math.min(f.correctStreak, 3) * 0.28);
    }, 0) / fs.length;
  }
  const masteredCount = (c, prog) => c.drugs.filter((d) => isMastered(c, prog, d.id)).length;
  function weakFacts(c, prog, filter) {
    const ok = new Set(filterDrugs(c, filter).map((d) => d.id));
    return Object.keys(prog.facts).filter((k) => prog.facts[k].weak && ok.has(prog.facts[k].drugId) &&
      (k.startsWith('case:') ? c.caseById[k.slice(5)] : c.drug[prog.facts[k].drugId]));
  }
  function weightOf(prog, key) {
    const f = prog.facts[key];
    if (!f) return 2;
    if (f.weak) return 3;
    if (f.mastered) return 0.3;
    return 1.6 / (1 + f.correctStreak * 0.4);
  }

  /* ---------- rounds ---------- */
  function buildQuick(c, prog, filter, rng) {
    const ids = filterDrugs(c, filter).map((d) => d.id);
    const plan = shuffle(['name', 'name', 'use', 'use', 'use', 'coverage', 'coverage', 'coverage', 'side', 'side'], rng);
    const out = [], used = {}, qids = new Set(), keys = new Set();
    const tryOne = (types, strict) => {
      const minUse = Math.min(...ids.map((id) => used[id] || 0));
      let cand = [];
      ids.forEach((id) => factsOf(c, id).forEach((t) => {
        if (!types.includes(t)) return;
        if (strict && ((used[id] || 0) > minUse || keys.has(id + '|' + t))) return;
        cand.push([id, t]);
      }));
      for (let n = 0; n < 12 && cand.length; n++) {
        const pickd = weighted(cand, (x) => weightOf(prog, x[0] + '|' + x[1]), rng);
        const q = makeQuestion(c, pickd[0], pickd[1], rng);
        if (q && !qids.has(q.qid)) {
          qids.add(q.qid); keys.add(factKey(q)); used[q.drugId] = (used[q.drugId] || 0) + 1; out.push(q); return true;
        }
      }
      return false;
    };
    plan.forEach((t) => { tryOne([t], true) || tryOne(FACTS, true) || tryOne(FACTS, false); });
    return out;
  }
  function casePool(c, filter) {
    const ok = new Set(filterDrugs(c, filter).map((d) => d.id));
    return c.cases.filter((k) => ok.has(k.correctDrugId));
  }
  function buildBoards(c, prog, filter, rng) {
    // Unseen first, then missed, then the rest.
    const rank = (k) => { const f = prog.facts['case:' + k.id]; return !f ? 0 : f.weak ? 1 : f.mastered ? 3 : 2; };
    return shuffle(casePool(c, filter), rng).sort((a, b) => rank(a) - rank(b)).slice(0, ROUND).map((k) => qCase(c, k.id, rng));
  }
  function questionForKey(c, key, prog, rng) {
    if (key.startsWith('case:')) return qCase(c, key.slice(5), rng);
    const [id, t] = key.split('|');
    return makeQuestion(c, id, t, rng);
  }
  function buildWeak(c, prog, filter, rng) {
    return shuffle(weakFacts(c, prog, filter), rng)
      .sort((a, b) => prog.facts[b].missCount - prog.facts[a].missCount)
      .slice(0, ROUND).map((k) => questionForKey(c, k, prog, rng)).filter(Boolean);
  }
  function buildGrid(c, prog, filter, rng, n) {
    const ids = filterDrugs(c, filter).map((d) => d.id).filter((id) => gridOk(c, id));
    const out = []; let pool = ids.slice();
    while (out.length < (n || 5) && pool.length) {
      const id = weighted(pool, (x) => weightOf(prog, x + '|coverage'), rng);
      pool = pool.filter((x) => x !== id); out.push(id);
    }
    return out;
  }
  // Pairs for Name match. Drugs that share a brand never meet on one board.
  function buildMatch(c, filter, rng) {
    const has = (id) => c.brands[id].length > 0;
    const own = shuffle(filterDrugs(c, filter).map((d) => d.id).filter(has), rng);
    const rest = shuffle(c.drugs.map((d) => d.id).filter((id) => has(id) && !own.includes(id)), rng);
    const seen = new Set();
    return own.concat(rest).filter((id) => {
      const g = SAME_NAME.find((s) => s.includes(id));
      if (g) { if (seen.has(g)) return false; seen.add(g); }
      return true;
    }).map((id) => ({ drugId: id, brand: id === 'vanc-po' ? 'Firvanq' : pick(c.brands[id], rng), extra: !own.includes(id) }));
  }

  function newRound(mode, filter, questions) {
    return {
      mode, filter: filter || {}, queue: questions.map((q) => ({ q, repeat: 0 })), i: 0,
      total: questions.length, score: 0, streak: 0, bestStreak: 0, log: [], answered: null, missed: []
    };
  }
  /* Answer the current question. First tries score; repeats teach but earn nothing. */
  function answer(round, prog, optionId, day, rng) {
    const item = round.queue[round.i];
    if (!item || round.answered) return null;
    const opt = item.q.options.find((o) => o.id === optionId);
    const ok = !!opt.ok;
    let points = 0;
    if (!item.repeat) {
      if (ok) { round.streak++; points = round.streak >= 3 ? 15 : 10; round.score += points; round.bestStreak = Math.max(round.bestStreak, round.streak); }
      else { round.streak = 0; round.missed.push(factKey(item.q)); }
      round.log.push({ key: factKey(item.q), drugId: item.q.drugId, ok });
    } else if (!ok) round.streak = 0;
    const fact = record(prog, factKey(item.q), item.q, ok, day);
    if (!ok && item.repeat < 2) {
      const again = Object.assign({}, item.q, { options: shuffle(item.q.options, rng) });
      round.queue.splice(Math.min(round.i + 3, round.queue.length), 0, { q: again, repeat: item.repeat + 1 });
    }
    round.answered = { optionId, ok, points, nowMastered: fact.mastered };
    return round.answered;
  }
  function next(round) { round.answered = null; round.i++; return round.i < round.queue.length; }

  function scoreGrid(c, id, picked) {
    const d = c.drug[id];
    const hit = picked.filter((o) => d.covers.includes(o)), bad = picked.filter((o) => d.gaps.includes(o));
    const missed = d.covers.filter((o) => !picked.includes(o));
    return { hit, bad, missed, points: Math.max(0, hit.length * 2 - bad.length * 2), max: d.covers.length * 2, perfect: !bad.length && !missed.length };
  }

  /* ---------- library search ---------- */
  const ALIAS = {
    mrsa: 'methicillin resistant staphylococcus aureus staph', mssa: 'methicillin susceptible staphylococcus aureus staph',
    strep: 'streptococcus group a strep', pneumo: 'streptococcus pneumoniae strep pneumo', efaec: 'enterococcus enterococci', vre: 'vancomycin resistant enterococcus enterococci',
    hflu: 'haemophilus h flu', enteric: 'gram negative e coli klebsiella enterobacterales', esbl: 'extended spectrum beta lactamase', pseud: 'pseudomonas aeruginosa',
    anaer: 'anaerobe bacteroides', atyp: 'mycoplasma legionella chlamydophila atypical', cdiff: 'c diff clostridioides clostridium', trep: 'syphilis', borr: 'lyme',
    rick: 'rocky mountain spotted fever rmsf', gono: 'gonorrhea neisseria', mening: 'neisseria meningitidis', ctrach: 'chlamydia', pert: 'whooping cough', mtb: 'tuberculosis tb',
    mac: 'mai avium', pjp: 'pcp jirovecii', trich: 'trichomoniasis', hpyl: 'helicobacter', oral: 'mouth anaerobe', sapro: 'staphylococcus saprophyticus', ampc: 'enterobacter', campy: 'campylobacter'
  };
  const norm = (s) => s.toLowerCase().replace(/[*().,]/g, '').replace(/[-/]/g, ' ').replace(/\s+/g, ' ').trim();
  function search(c, text) {
    const q = norm(text);
    if (!q) return c.drugs.map((d) => ({ id: d.id, why: '' }));
    const words = q.split(' ');
    const hit = (s) => { const t = ' ' + norm(s); return words.every((w) => t.includes(' ' + w) || (w.length > 3 && t.includes(w))); };
    const out = [];
    c.drugs.forEach((d) => {
      let rank = 9, why = '';
      const use = (r, w) => { if (r < rank) { rank = r; why = w; } };
      if (norm(d.generic).startsWith(q)) use(0, '');
      else if (hit(d.generic)) use(1, '');
      const b = d.brands.find((x) => norm(x).startsWith(q)); if (b) use(0, `Brand: ${b}`);
      if (d.code.toLowerCase() === q || (d.id === 'tmp-smx' && /^(tmp|smx|smz|cotrim)/.test(q))) use(1, '');
      const o = d.covers.find((x) => hit(c.org[x].name + ' ' + (ALIAS[x] || ''))); if (o) use(2, `Covers ${midSentence(orgLabel(c, d, o))}`);
      const v = d.variable.find((x) => hit(c.org[x].name + ' ' + (ALIAS[x] || ''))); if (v) use(6, `Varies for ${midSentence(c.org[v].name)}`);
      const u = d.uses.find(hit); if (u) use(3, `Used for ${midSentence(u)}`);
      const ind = c.byRight[d.id].find((i) => hit(i.for)); if (ind) use(4, `Used for ${ind.for}`);
      const s = d.sideEffects.find(hit); if (s) use(5, `Can cause ${midSentence(s)}`);
      if (hit(c.classById[d.class].name)) use(5, c.classById[d.class].name);
      if (rank < 9) out.push({ id: d.id, why, rank });
    });
    return out.sort((a, b) => a.rank - b.rank);
  }

  /* ---------- backup files ---------- */
  function checkImport(c, data) {
    if (!data || data.app !== 'clear-zone' || typeof data.facts !== 'object' || !data.facts) return null;
    const p = newProgress();
    const int = (n) => (Number.isFinite(n) && n > 0 ? Math.floor(n) : 0);
    p.rounds = int(data.rounds); p.points = int(data.points);
    if (data.best && typeof data.best === 'object') Object.keys(data.best).forEach((k) => { if (/^[a-z]+$/.test(k)) p.best[k] = int(data.best[k]); });
    Object.keys(data.facts).forEach((k) => {
      const f = data.facts[k]; if (!f) return;
      const cs = k.startsWith('case:') && c.caseById[k.slice(5)];
      const [id, t] = k.split('|');
      if (!cs && !(c.drug[id] && factsOf(c, id).includes(t))) return;
      p.facts[k] = {
        drugId: cs ? cs.correctDrugId : id, factType: cs ? 'case' : t, correctStreak: int(f.correctStreak),
        lastCorrectDates: (Array.isArray(f.lastCorrectDates) ? f.lastCorrectDates : []).filter((x) => /^\d{4}-\d\d-\d\d$/.test(x)).slice(-3),
        missCount: int(f.missCount), mastered: f.mastered === true, weak: f.weak === true
      };
    });
    return p;
  }

  return {
    ROUND, FACTS, load, mulberry, shuffle, pick, factsOf, gapReason, filterDrugs, gridTiles, gridOk, lower, midSentence, orgLabel, listText,
    qName, qUse, qCoverage, qSide, qCase, makeQuestion, factKey, newProgress, dayOf, record, isMastered, masteredCount, drugLevel,
    weakFacts, buildQuick, buildBoards, buildWeak, buildGrid, buildMatch, questionForKey, casePool, newRound, answer, next, scoreGrid, search, checkImport, plainBrand
  };
});

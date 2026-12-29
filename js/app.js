/* Clear Zone interface. Screens are drawn from state; the engine decides everything medical. */
(function () {
  'use strict';
  const E = CZEngine, { sprite, scope } = CZSprites, A = CZAudio, P = CZPlate;
  const app = document.getElementById('app'), live = document.getElementById('live');
  const $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const esc = (s) => String(s).replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  const fmt = (s) => esc(s).replace(/\*([^*]+)\*/g, '<i>$1</i>');
  // Allowed break points for long names on small tiles.
  const soft = (html) => html.replace(/(Stenotropho|Pseudo)(?=monas)|(Acineto|Entero|Campylo)(?=bacter)|(neumo|eningo)(?=cocc)|(ulfa)(?=methox)|(sapro)(?=phyt)/g, '$&\u00AD');
  const plain = (s) => String(s).replace(/\*/g, '');
  const cap = (s) => s[0].toUpperCase() + s.slice(1);
  const rng = Math.random, plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const isCovQ = (f) => f === 'not' || f === 'dnot';

  /* ---------- storage ---------- */
  const store = {
    get(k, d) { try { const v = localStorage.getItem('clearzone.' + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('clearzone.' + k, JSON.stringify(v)); } catch (e) { /* private mode: play without saving */ } },
    del(k) { try { localStorage.removeItem('clearzone.' + k); } catch (e) { /* nothing saved */ } }
  };
  let C, prog, round, set = Object.assign({ sound: true, timer: true }, store.get('set', {}));
  let filter = Object.assign({ cls: '', setting: '' }, store.get('filter', {})), lastMode = store.get('mode', 'quick');
  let match = null, timer = 0, lib = { q: '', view: 'list' }, back = '', deckAt = {};
  const save = () => { store.set('progress', prog); if (round) store.set('round', round); else store.del('round'); };
  const say = (t) => { live.textContent = ''; setTimeout(() => (live.textContent = plain(t)), 40); };

  /* ---------- icons and shared pieces ---------- */
  const ico = {
    ok: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 12.8l5 5L19.8 6.6"/></svg>',
    no: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    half: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12c3-5 5-5 8 0s5 5 8 0"/></svg>',
    back: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
    next: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>',
    book: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/></svg>',
    gear: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h9M18 7h2M4 17h2M11 17h9"/><circle cx="15.5" cy="7" r="2.4"/><circle cx="8.5" cy="17" r="2.4"/></svg>'
  };
  const col = (d) => C.classById[d.class].color;
  const disk = (d, cls) => `<span class="disk ${cls || ''}" style="--c:${col(d)}" aria-hidden="true">${esc(d.code)}</span>`;
  const SETTING = { inpatient: 'Inpatient', outpatient: 'Outpatient', both: 'Inpatient and outpatient' };
  const orgs = (d, list, mark, cls) => list.map((o) => `<li class="${cls}">${sprite(C.org[o])}<span>${soft(fmt(cap1(E.orgLabel(C, d, o))))}</span>${mark}</li>`).join('');
  const cap1 = (s) => (s[0] === '*' ? s : cap(s));
  function drugCard(d, opts) {
    opts = opts || {};
    const by = d.reviewedBy ? `Reviewed by ${esc(d.reviewedBy)}, ${esc(d.reviewedOn)}` : `Checked against its sources on ${esc(d.sourceCheckedOn)}. Awaiting clinician sign-off.`;
    const h = opts.h || 'h3', s = opts.h === 'h1' ? 'h2' : 'h4';
    return `<article class="drug" style="--c:${col(d)}">
      <header>${disk(d, 'mid')}<div><${h}${opts.h === 'h1' ? ' tabindex="-1" data-focus' : ''}>${esc(d.generic)}</${h}>
        <p>${d.brands.length ? esc(d.brands.join(', ')) : 'No brand name to learn'}</p></div></header>
      <p class="tags"><span>${esc(C.classById[d.class].name)}</span><span>${SETTING[d.setting]}</span></p>
      <${s}>Uses</${s}><ul class="plainlist">${d.uses.map((u) => `<li>${fmt(u)}</li>`).join('')}</ul>
      <${s}>Covers</${s}><ul class="orgs">${orgs(d, d.covers, ico.ok, 'yes')}</ul>
      <${s}>Does not cover</${s}><ul class="orgs">${orgs(d, d.gaps, ico.no, 'no')}</ul>
      ${d.gapNote ? `<p class="small">${fmt(d.gapNote)}</p>` : ''}
      ${d.variable.length ? `<${s}>Varies <span>(never tested here)</span></${s}><ul class="orgs">${orgs(d, d.variable, ico.half, 'var')}</ul>` : ''}
      <${s}>Side effects</${s}><ul class="plainlist">${d.sideEffects.map((u) => `<li>${fmt(u)}</li>`).join('')}</ul>
      ${(d.limits || []).map((l) => `<p class="limit">${fmt(l)}</p>`).join('')}
      <p class="note">${fmt(d.notes)}</p>
      <details><summary>Sources</summary><ul>${d.src.map((k) => `<li><a href="${esc(C.sources[k][1])}" target="_blank" rel="noopener">${esc(C.sources[k][0])}</a></li>`).join('')}</ul><p class="small">${by}</p></details>
    </article>`;
  }
  const bar = (title, right) => `<header class="bar"><a class="round" href="#home" aria-label="Back to home">${ico.back}</a><h1 tabindex="-1" data-focus>${title}</h1>${right || '<span class="round ghost"></span>'}</header>`;

  /* ---------- drawing ---------- */
  let screen = '';
  function draw(name, html, keepScroll) {
    screen = name; app.className = 's-' + name; app.innerHTML = html; document.body.dataset.screen = name;
    if (!keepScroll) { scrollTo(0, 0); const f = $('[data-focus]', app); if (f) f.focus({ preventScroll: true }); }
  }

  /* ---------- home ---------- */
  const MODES = [
    ['learn', 'Learn', 'Flip cards, class by class', () => `<span class="disk" style="--c:#b3203a">AMX</span><b class="cardlet"></b>`],
    ['quick', 'Quick round', '10 mixed questions', () => [0, 1, 2, 3, 4, 5].map((i) => `<b class="dot" style="--i:${i}"></b>`).join('')],
    ['match', 'Name match', 'Pair generic and brand in 60 seconds', () => '<b class="half l"></b><b class="half r"></b>'],
    ['grid', 'Coverage grid', 'Tap every organism a drug covers', () => ['mssa', 'pseud', 'mrsa', 'atyp'].map((o) => sprite(C.org[o])).join('')],
    ['boards', 'Boards mode', '50 short cases, untimed', () => '<svg viewBox="0 0 64 40" aria-hidden="true"><path d="M2 22h13l5-13 9 26 7-19 4 6h22"/></svg>'],
    ['weak', 'Weak spots', 'Only what you missed', () => `${[0, 1, 2, 3, 4, 5, 6].map((i) => `<b class="colony" style="--i:${i}"></b>`).join('')}<span class="disk">?</span>`]
  ];
  const modeName = (m) => (MODES.find((x) => x[0] === m) || [0, m === 'missed' ? 'Replay missed' : 'Quick round'])[1];
  function modeCount(m) {
    const n = E.filterDrugs(C, filter);
    if (m === 'weak') return E.weakFacts(C, prog, filter).length;
    if (m === 'boards') return E.casePool(C, filter).length;
    if (m === 'grid') return n.filter((d) => E.gridOk(C, d.id)).length;
    if (m === 'match') return n.filter((d) => C.brands[d.id].length).length;
    return n.length;
  }
  function modeSub(m, sub) {
    const n = modeCount(m);
    if (m === 'weak') return n ? `${plural(n, 'fact')} to fix` : 'Nothing missed yet';
    if (m === 'match' && !set.timer) return 'Pair generic and brand, no clock';
    if (!n) return 'None in this filter';
    if (m === 'boards') { const s = E.casePool(C, filter).filter((k) => prog.facts['case:' + k.id]).length; return s ? `${s} of ${plural(n, 'case')} seen` : `${n} short ${n === 1 ? 'case' : 'cases'}, untimed`; }
    return sub;
  }
  function home() {
    const m = E.masteredCount(C, prog), live = round && round.i < round.queue.length;
    const at = live ? Math.min(round.log.length + (round.answered ? 0 : 1), round.total) : 0;
    const cont = live ? `${modeName(round.mode)}, ${round.mode === 'grid' ? 'drug' : 'question'} ${at} of ${round.total}` : `Start a ${lastMode === 'boards' ? 'boards round' : 'quick round'}`;
    const n = E.filterDrugs(C, filter).length;
    draw('home', `
      <header class="top"><h1 tabindex="-1" data-focus>Clear Zone</h1><nav aria-label="Tools"><a class="round" href="#library" aria-label="Drug library">${ico.book}</a><a class="round" href="#options" aria-label="Settings">${ico.gear}</a></nav></header>
      <section class="hero"><div id="plate"></div>
        <div class="lead"><p class="count"><b>${m}</b> of 52 mastered</p>
        <p class="hint">${m ? 'Each clear zone is a drug you are learning. Tap a disk to see its card.' : 'Learn a drug and its disk clears the bacteria around it. Tap a disk to see its card.'}</p>
        <button class="go" id="cont" type="button"><span>Continue</span><small>${esc(cont)}</small>${ico.next}</button></div></section>
      <section class="play" aria-label="Game modes">
        <div class="filters"><label for="fcls">Class</label><select id="fcls"><option value="">All classes</option>${C.classes.map((k) => `<option value="${k.id}"${filter.cls === k.id ? ' selected' : ''}>${esc(k.name)}</option>`).join('')}</select>
          <div class="seg" role="group" aria-label="Setting">${[['', 'All'], ['inpatient', 'Inpatient'], ['outpatient', 'Outpatient']].map(([v, t]) => `<button type="button" id="fs-${v || 'all'}" data-set="${v}" aria-pressed="${filter.setting === v}">${t}</button>`).join('')}</div>
          <p aria-live="polite">${n === 52 ? 'All 52 drugs in play' : `${plural(n, 'drug')} in play`}</p></div>
        <div class="modes">${MODES.map(([id, t, sub, art], i) => `<button type="button" class="mode m-${id}" id="m-${id}" data-mode="${id}" style="--i:${i}"${modeCount(id) ? '' : ' aria-disabled="true"'}><span class="art" aria-hidden="true">${art()}</span><strong>${t}</strong><small>${esc(modeSub(id, sub))}</small></button>`).join('')}</div>
      </section>`);
    P.mount($('#plate'), C.drugs.map((d) => {
      const lv = E.drugLevel(C, prog, d.id), done = E.isMastered(C, prog, d.id);
      return { code: d.code, color: col(d), level: lv, done, label: `${d.generic}, ${done ? 'mastered' : lv ? Math.round(lv * 100) + '% learned' : 'not started'}` };
    }), { onPick: (i) => { A.play('tap'); location.hash = 'drug-' + C.drugs[i].id; }, still: home.seen });
    home.seen = true;
    $('#cont').onclick = () => { if (live) go(round.mode === 'grid' ? 'grid' : 'play'); else start(lastMode === 'boards' ? 'boards' : 'quick'); };
    $('#fcls').onchange = (e) => { filter.cls = e.target.value; refilter('#fcls'); };
    $$('[data-set]').forEach((b) => (b.onclick = () => { filter.setting = b.dataset.set; A.play('tap'); refilter('#' + b.id); }));
    $$('[data-mode]').forEach((b) => (b.onclick = () => (b.getAttribute('aria-disabled') ? say(b.lastChild.textContent) : start(b.dataset.mode))));
  }
  function refilter(focus) {
    store.set('filter', filter); const y = scrollY; home(); scrollTo(0, y); app.classList.add('calm'); $(focus).focus({ preventScroll: true });
  }

  /* ---------- starting rounds ---------- */
  const go = (h) => { if (location.hash === '#' + h) route(); else location.hash = h; };
  function start(mode, missed) {
    A.play('tap');
    if (mode === 'learn') return go(filter.cls ? 'learn-' + filter.cls : 'learn');
    if (mode === 'match') { match = null; return go('match'); }
    const f = Object.assign({}, filter);
    if (mode === 'grid') {
      const ids = missed ? missed.map((k) => k.split('|')[0]) : E.buildGrid(C, prog, f, rng);
      round = { mode: 'grid', filter: f, queue: ids.map((id) => ({ id, repeat: 0 })), i: 0, total: ids.length, score: 0, log: [], missed: [], answered: null, picks: [] };
    } else {
      const qs = missed ? missed.map((k) => E.questionForKey(C, k, prog, rng)) : mode === 'boards' ? E.buildBoards(C, prog, f, rng) : mode === 'weak' ? E.buildWeak(C, prog, f, rng) : E.buildQuick(C, prog, f, rng);
      if (!qs.length) return go('home');
      round = E.newRound(missed ? 'missed' : mode, f, qs);
    }
    if (mode === 'quick' || mode === 'boards') { lastMode = mode; store.set('mode', mode); }
    save(); go(mode === 'grid' ? 'grid' : 'play');
  }

  /* ---------- question and answer ---------- */
  function pips() {
    const now = round.queue[round.i], cur = now && !now.repeat && !round.answered ? round.log.length : -1;
    return `<div class="pips" role="img" aria-label="${round.log.length} of ${round.total} answered">${Array.from({ length: round.total }, (_, i) => {
      const l = round.log[i]; return `<i class="${l ? (l.ok ? 'ok' : 'no') : i === cur ? 'cur' : ''}">${l ? (l.ok ? ico.ok : ico.no) : ''}</i>`;
    }).join('')}</div>`;
  }
  const playBar = (extra) => `<header class="pbar"><a class="round" href="#home" aria-label="Leave the round. It is saved.">${ico.no}</a>${pips()}<p class="score"><b id="score">${round.score}</b><small>points</small></p></header>${extra || ''}`;
  const streakTag = (n) => (n >= 1 ? `<p class="streak${n >= 3 ? ' hot' : ''}"><span aria-hidden="true">${'<i></i>'.repeat(Math.min(n, 5))}</span>${n} in a row${n >= 2 ? ', 15 points each' : ''}</p>` : '<p class="streak none">Three in a row earns 15 each</p>');
  function qArt(q) {
    if (q.factType === 'case') return '';
    if (q.orgId && ['covers', 'not', 'use'].includes(q.form)) return scope(C.org[q.orgId], 'qart');
    if (['dcovers', 'dnot', 'drug-effect', 'generic-brand'].includes(q.form)) return `<span class="qart onagar" aria-hidden="true">${disk(C.drug[q.drugId], 'mid')}</span>`;
    return '';
  }
  function play() {
    if (!round || round.mode === 'grid' || round.i >= round.queue.length) return go('home');
    const it = round.queue[round.i], q = it.q, a = round.answered;
    draw('play', `${playBar()}
      <div class="stage${a ? ' done' : ''}"><section class="qcard">
        <div class="qhead">${it.repeat ? '<p class="again">You missed this one. Try again, no points this time.</p>' : streakTag(round.streak)}</div>
        ${q.stem ? `<p class="stem">${fmt(q.stem)}</p>` : ''}
        <div class="ask"><h1 tabindex="-1" data-focus>${soft(fmt(q.prompt))}</h1>${qArt(q)}</div>
        <ol class="opts">${q.options.map((o, i) => `<li><button type="button" class="opt" data-id="${esc(o.id)}" style="--i:${i}"><span class="disk key" aria-hidden="true">${'ABCD'[i]}</span><span class="txt">${o.orgId ? sprite(C.org[o.orgId]) : ''}<span>${soft(fmt(o.label))}</span></span><span class="mark"></span></button></li>`).join('')}</ol>
        <p class="keys" aria-hidden="true">Keys 1 to 4 answer. Enter moves on.</p>
      </section><section class="reveal" aria-label="Answer"></section></div>`);
    $$('.opt').forEach((b) => (b.onclick = () => choose(b.dataset.id)));
    if (a) reveal(true);
  }
  function choose(id) {
    if (round.answered) return;
    const before = round.score, a = E.answer(round, prog, id, E.dayOf(), rng);
    save(); A.play(a.ok ? 'right' : 'wrong', round.streak);
    reveal(false);
    const p = $('.pips'); if (p) p.outerHTML = pips();
    if (a.points) countTo($('#score'), before, round.score);
  }
  function reveal(quiet) {
    const q = round.queue[round.i].q, a = round.answered, pick = q.options.find((o) => o.id === a.optionId), right = q.options.find((o) => o.ok), d = C.drug[q.drugId];
    $$('.opt').forEach((b) => {
      const o = q.options.find((x) => x.id === b.dataset.id), mine = o === pick; b.setAttribute('aria-disabled', 'true');
      if (o.ok) { b.classList.add('is-right'); $('.mark', b).innerHTML = `${ico.ok}<span>${mine ? 'Right' : 'Right answer'}</span>`; if (mine && a.points && !quiet) b.insertAdjacentHTML('beforeend', `<span class="fly" aria-hidden="true">+${a.points}</span>`); }
      else if (mine) { b.classList.add('is-wrong'); $('.mark', b).innerHTML = `${ico.no}<span>Your answer</span>`; }
      else b.classList.add('is-dim');
    });
    if (a.ok && !quiet) $$('.scope.qart').forEach((s) => { if (!q.negative) s.classList.add('lyse'); });
    const last = round.i + 1 >= round.queue.length;
    const others = q.factType === 'case' || q.form === 'use' ? q.options.filter((o) => !o.ok && o !== pick) : [];
    $('.stage').classList.add('done');
    $('.reveal').innerHTML = `<div class="verdict ${a.ok ? 'ok' : 'no'}"><h2 tabindex="-1">${a.ok ? ico.ok + 'Right' : ico.no + 'Not this one'}${a.points ? `<span>+${a.points}</span>` : ''}</h2>
        ${q.tag ? `<p class="tagline">${fmt(q.tag)}</p>` : ''}
        ${a.ok ? '' : `<p><b>${fmt(cap1(right.label))}</b> is the answer.</p>`}<p>${fmt(q.why)}</p>
        ${a.ok ? '' : `<p class="yours"><b>Why not ${fmt(E.midSentence(pick.label))}?</b> ${fmt(pick.why)}</p>`}
        ${others.length ? `<details${q.factType === 'case' ? ' open' : ''}><summary>The other options</summary><ul>${others.map((o) => `<li><b>${fmt(o.label)}.</b> ${fmt(o.why)}</li>`).join('')}</ul></details>` : ''}
        ${a.ok ? '' : '<p class="small">Saved to Weak spots. It comes back later in this round.</p>'}</div>
        ${drugCard(d)}
        <div class="nextbar"><button type="button" class="go" id="next"><span>${last ? 'See results' : 'Next'}</span>${ico.next}</button></div>`;
    $('#next').onclick = advance;
    const h = $('.verdict h2');
    if (!quiet) {
      h.focus({ preventScroll: true }); say(`${a.ok ? 'Right.' : `Not this one. The answer is ${right.label}.`} ${q.why} ${a.ok ? '' : pick.why}`);
      if (innerWidth < 900) setTimeout(() => { const v = $('.verdict'); if (v) { const y = v.getBoundingClientRect(), room = innerHeight - 90; if (y.bottom > room) scrollBy({ top: Math.min(y.top - 76, y.bottom - room + 8), behavior: P.calm() ? 'auto' : 'smooth' }); } }, P.calm() ? 0 : 420);
    }
  }
  function advance() {
    A.play('tap'); const more = E.next(round);
    if (more) { save(); play(); } else finish();
  }
  function countTo(el, a, b) {
    if (!el) return; if (P.calm() || a === b) { el.textContent = b; return; }
    const t0 = performance.now(), run = (t) => { const k = Math.min(1, (t - t0) / 500); el.textContent = Math.round(a + (b - a) * k); if (k < 1 && el.isConnected) requestAnimationFrame(run); else el.textContent = b; };
    requestAnimationFrame(run);
  }

  /* ---------- results ---------- */
  let result = null;
  function finish() {
    const key = round.mode, best = prog.best[key] || 0;
    result = { mode: round.mode, score: round.score, log: round.log, missed: round.missed.slice(), best: Math.max(best, round.score), isBest: round.score > best && key !== 'missed' && key !== 'weak', bestStreak: round.bestStreak || 0, from: round.from };
    prog.best[key] = result.best; prog.rounds++; prog.points += round.score; round = null; save(); A.play('end'); go('results');
  }
  const FACT = { name: 'Brand name', use: 'Use', coverage: 'Coverage', side: 'Side effect', case: 'Case' };
  function results() {
    if (!result) return go('home');
    const r = result, right = r.log.filter((l) => l.ok).length, n = r.log.length;
    const miss = [...new Set(r.missed)], drugs = r.log.slice(0, 10);
    const head = !n ? 'No pairs this time' : right === n ? 'A clean plate' : right / n >= 0.7 ? 'Good clearing' : 'More to clear';
    draw('results', `${bar('Results')}
      <section class="res"><div id="rplate"></div><div class="sum"><h2>${head}</h2><p class="big"><b id="rs">0</b> points</p>
        <p>${r.mode === 'match' ? `${plural(right, 'pair')} matched first time${n - right ? `, ${n - right} missed` : ''}.` : `${right} of ${n} right first time.`}${r.bestStreak >= 3 ? ` Best streak ${r.bestStreak}.` : ''} ${r.isBest ? 'New best score.' : r.best ? `Best score ${r.best}.` : ''}</p>
        ${miss.length ? `<button type="button" class="go" id="replay"><span>Replay missed</span><small>${plural(miss.length, 'question')}</small>${ico.next}</button>` : ''}
        <div class="two"><button type="button" class="alt${miss.length ? '' : ' first'}" id="againb">${r.mode === 'missed' || r.mode === 'weak' ? 'Quick round' : 'New round'}</button><a class="alt" href="#home">Home</a></div></div></section>
      ${miss.length ? `<section class="paper"><h2>Missed drugs</h2><ul class="rows">${miss.map((k) => { const cs = k.startsWith('case:') && C.caseById[k.slice(5)], d = C.drug[cs ? cs.correctDrugId : k.split('|')[0]]; return row(d, cs ? `Case: ${plain(cs.tag)}` : FACT[k.split('|')[1]]); }).join('')}</ul></section>` : ''}`);
    P.mount($('#rplate'), drugs.map((l) => ({ code: C.drug[l.drugId].code, color: col(C.drug[l.drugId]), level: l.ok ? 1 : 0, miss: !l.ok, done: l.ok })), { small: true });
    countTo($('#rs'), 0, r.score); if (r.score === 0) $('#rs').textContent = 0;
    if ($('#replay')) $('#replay').onclick = () => start(r.mode === 'grid' ? 'grid' : 'missed', miss);
    $('#againb').onclick = () => start(r.mode === 'missed' || r.mode === 'weak' ? 'quick' : r.mode);
    back = 'results';
  }
  const row = (d, sub) => `<li><a class="row" href="#drug-${d.id}">${disk(d)}<span><b>${esc(d.generic)}</b><small>${fmt(sub)}</small></span>${ico.next}</a></li>`;

  /* ---------- coverage grid ---------- */
  function grid() {
    if (!round || round.mode !== 'grid' || round.i >= round.queue.length) return go('home');
    const it = round.queue[round.i], d = C.drug[it.id], a = round.answered;
    if (!it.tiles) { it.tiles = E.shuffle(E.gridTiles(C, d.id), rng); save(); }
    draw('grid', `${playBar()}
      <div class="stage${a ? ' done' : ''}"><section class="qcard"><div class="gdrug"><span class="drop">${disk(d, 'mid')}</span><div><h1 tabindex="-1" data-focus>What does ${soft(esc(E.lower(d.generic)))} cover?</h1>
        <p>${it.repeat ? 'You missed this one. No points this time.' : 'Tap every group it covers. Right taps add 2, wrong taps take 2.'}</p></div></div>
        <div class="tiles" role="group" aria-label="Organisms">${it.tiles.map((o, i) => `<button type="button" class="tile" id="t-${o}" data-o="${o}" aria-pressed="${round.picks.includes(o)}" style="--i:${i}">${sprite(C.org[o])}<span>${soft(fmt(cap1(E.orgLabel(C, d, o))))}</span><em></em></button>`).join('')}</div>
        <div class="nextbar gridbar"><button type="button" class="go" id="check"><span>Check</span><small id="npick"></small></button></div>
      </section><section class="reveal" aria-label="Answer"></section></div>`);
    const count = () => { $('#npick').textContent = round.picks.length ? `${round.picks.length} chosen` : 'Choose at least one'; $('#check').setAttribute('aria-disabled', round.picks.length ? 'false' : 'true'); };
    $$('.tile').forEach((b) => (b.onclick = () => {
      if (round.answered) return; const o = b.dataset.o, on = !round.picks.includes(o);
      round.picks = on ? round.picks.concat(o) : round.picks.filter((x) => x !== o); b.setAttribute('aria-pressed', on); A.play(on ? 'pop' : 'tap', round.picks.length); count(); save();
    }));
    if (a) return gridReveal(true);
    count();
    $('#check').onclick = () => {
      if (!round.picks.length) return say('Choose at least one organism.');
      const s = E.scoreGrid(C, d.id, round.picks), before = round.score, key = d.id + '|coverage';
      if (!it.repeat) { round.score += s.points; round.log.push({ key, drugId: d.id, ok: s.perfect }); if (!s.perfect) round.missed.push(key); }
      E.record(prog, key, { drugId: d.id, factType: 'coverage' }, s.perfect, E.dayOf());
      if (!s.perfect && !it.repeat) round.queue.splice(Math.min(round.i + 3, round.queue.length), 0, { id: d.id, repeat: 1 });
      round.answered = { ok: s.perfect, points: it.repeat ? 0 : s.points }; save(); A.play(s.perfect ? 'right' : 'wrong', s.perfect ? 3 : 0);
      gridReveal(false); const p = $('.pips'); if (p) p.outerHTML = pips(); countTo($('#score'), before, round.score);
    };
  }
  function gridReveal(quiet) {
    const it = round.queue[round.i], d = C.drug[it.id], s = E.scoreGrid(C, d.id, round.picks), last = round.i + 1 >= round.queue.length;
    $$('.tile').forEach((b) => {
      const o = b.dataset.o, cov = d.covers.includes(o), got = round.picks.includes(o), em = $('em', b); b.setAttribute('aria-disabled', 'true');
      b.classList.add(cov ? (got ? 't-hit' : 't-miss') : got ? 't-bad' : 't-skip');
      em.innerHTML = cov ? (got ? ico.ok + 'Covered' : ico.ok + 'Covered, missed') : got ? ico.no + 'Not covered' : ico.no + 'Not covered';
      if (!quiet && cov && got) b.classList.add('lyse'); if (!quiet && !cov && got) b.classList.add('grow');
    });
    $('.stage').classList.add('done'); $('.gridbar').remove();
    const why = s.bad.map((o) => [o, E.gapReason(C, d.id, o)]).filter((x) => x[1]);
    $('.reveal').innerHTML = `<div class="verdict ${s.perfect ? 'ok' : 'no'}"><h2 tabindex="-1">${s.perfect ? ico.ok + 'Every one' : ico.no + `${s.hit.length} of ${d.covers.length} found${s.bad.length ? `, ${s.bad.length} wrong` : ''}`}${round.answered.points ? `<span>+${round.answered.points}</span>` : ''}</h2>
      ${s.missed.length ? `<p><b>Missed:</b> ${fmt(E.listText(s.missed.map((o) => E.midSentence(E.orgLabel(C, d, o)))))}.</p>` : ''}
      ${s.bad.length ? `<p><b>Not covered:</b> ${fmt(E.listText(s.bad.map((o) => E.midSentence(E.orgLabel(C, d, o)))))}.</p>` : ''}
      ${why.length ? `<ul>${why.map((x) => `<li><b>${fmt(cap1(E.orgLabel(C, d, x[0])))}.</b> ${fmt(x[1])}</li>`).join('')}</ul>` : ''}
      ${s.perfect ? `<p>${esc(d.generic)} covers ${fmt(E.listText(d.covers.map((o) => E.midSentence(E.orgLabel(C, d, o)))))}.</p>` : `<p class="small">Saved to Weak spots.${it.repeat ? '' : ' It comes back later in this round.'}</p>`}</div>${drugCard(d)}
      <div class="nextbar"><button type="button" class="go" id="next"><span>${last ? 'See results' : 'Next drug'}</span>${ico.next}</button></div>`;
    $('#next').onclick = () => { A.play('tap'); round.answered = null; round.picks = []; round.i++; if (round.i < round.queue.length) { save(); grid(); } else finish(); };
    if (!quiet) { $('.verdict h2').focus({ preventScroll: true }); say($('.verdict').textContent); if (innerWidth < 900) setTimeout(() => { const v = $('.verdict'); if (v) v.scrollIntoView({ block: 'nearest', behavior: P.calm() ? 'auto' : 'smooth' }); }, P.calm() ? 0 : 900); }
  }

  /* ---------- name match ---------- */
  const SLOTS = 5, SECONDS = 60, UNTIMED = 15;
  function matchScreen() {
    clearInterval(timer);
    const f = Object.assign({}, filter), deck = E.buildMatch(C, f, rng);
    match = { deck, slots: { g: Array(SLOTS).fill(null), b: Array(SLOTS).fill(null) }, sel: { g: null, b: null }, left: SECONDS, timed: set.timer, score: 0, streak: 0, best: 0, log: [], missed: [], bad: new Set(), again: [], seen: 0, over: false, busy: 0 };
    draw('match', `<header class="pbar"><a class="round" href="#home" aria-label="Leave the round">${ico.no}</a>
        ${match.timed ? `<div class="clock"><svg viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="19"/><circle id="ring" cx="22" cy="22" r="19" pathLength="100"/></svg><b id="secs" role="timer" aria-label="Seconds left">${SECONDS}</b></div>` : `<p class="clock untimed"><b id="secs">0</b> of ${UNTIMED}</p>`}
        <p class="score"><b id="score">0</b><small>points</small></p></header>
      <section class="mt"><h1 tabindex="-1" data-focus>Match each generic to its brand</h1><div id="mstreak">${streakTag(0)}</div>
      <div class="cols"><div role="group" aria-label="Generic names">${slot('g')}</div><div role="group" aria-label="Brand names">${slot('b')}</div></div></section>`);
    fill(); $$('.half-tile').forEach((b) => (b.onclick = () => tapTile(b)));
    if (match.timed) timer = setInterval(() => {
      if (document.hidden || !match || screen !== 'match') return;
      match.left--; const s = $('#secs'); if (s) s.textContent = match.left; const r = $('#ring'); if (r) r.style.strokeDashoffset = 100 - (match.left / SECONDS) * 100;
      if (match.left <= 5 && match.left > 0) { A.play('tick'); $('.clock').classList.add('low'); } if (match.left === 10) say('10 seconds left');
      if (match.left <= 0) endMatch();
    }, 1000);
  }
  const slot = (s) => Array.from({ length: SLOTS }, (_, i) => `<button type="button" class="half-tile ${s}" id="${s}${i}" data-s="${s}" data-i="${i}" aria-pressed="false"></button>`).join('');
  function fill() {
    const m = match, freeG = [], freeB = [];
    for (let i = 0; i < SLOTS; i++) { if (!m.slots.g[i]) freeG.push(i); if (!m.slots.b[i]) freeB.push(i); }
    const onBoard = m.slots.g.filter(Boolean).map((p) => p.drugId), take = [];
    while (take.length < freeG.length) {
      const limit = m.timed ? Infinity : UNTIMED;
      let p = m.again.length && m.again[0].wait <= 0 && !onBoard.includes(m.again[0].drugId) ? m.again.shift() : m.seen < limit ? (m.seen++, m.deck.shift()) : m.again.shift();
      if (!p) break; if (!m.deck.length && m.timed) m.deck = E.buildMatch(C, filter, rng).filter((x) => !onBoard.includes(x.drugId) && !take.some((t) => t.drugId === x.drugId));
      take.push(p);
    }
    const bs = E.shuffle(freeB, rng);
    take.forEach((p, k) => { m.slots.g[freeG[k]] = p; m.slots.b[bs[k]] = p; });
    paintTiles(freeG, freeB);
  }
  function paintTiles(gs, bs) {
    const set1 = (s, i) => {
      const b = $(`#${s}${i}`), p = match.slots[s][i]; if (!b) return; b.className = 'half-tile ' + s + (p ? ' in' : ' empty'); b.style.setProperty('--i', i);
      b.setAttribute('aria-pressed', 'false'); if (p) b.removeAttribute('aria-disabled'); else b.setAttribute('aria-disabled', 'true');
      b.innerHTML = p ? (s === 'g' ? `${disk(C.drug[p.drugId])}<span>${soft(esc(C.drug[p.drugId].generic))}</span>` : `<span>${esc(p.brand)}</span>`) : '<span class="sr">Matched</span>';
    };
    gs.forEach((i) => set1('g', i)); bs.forEach((i) => set1('b', i));
  }
  function tapTile(b) {
    const m = match, s = b.dataset.s, i = +b.dataset.i; if (m.over || !m.slots[s][i] || b.classList.contains('hit')) return;
    if (m.sel[s] === i) { m.sel[s] = null; b.setAttribute('aria-pressed', 'false'); return; }
    if (m.sel[s] !== null) $(`#${s}${m.sel[s]}`).setAttribute('aria-pressed', 'false');
    m.sel[s] = i; b.setAttribute('aria-pressed', 'true');
    if (m.sel.g === null || m.sel.b === null) return A.play('tap');
    const g = m.sel.g, x = m.sel.b, p = m.slots.g[g], q = m.slots.b[x], els = [$('#g' + g), $('#b' + x)]; m.sel = { g: null, b: null };
    els.forEach((e) => e.setAttribute('aria-pressed', 'false'));
    if (p === q) {
      const first = !m.bad.has(p) && !p.repeat; let pts = 0;
      if (first) { m.streak++; pts = m.streak >= 3 ? 15 : 10; m.score += pts; m.best = Math.max(m.best, m.streak); m.log.push({ key: p.drugId + '|name', drugId: p.drugId, ok: true }); }
      E.record(prog, p.drugId + '|name', { drugId: p.drugId, factType: 'name' }, true, E.dayOf()); store.set('progress', prog);
      A.play('right', m.streak); say(`${C.drug[p.drugId].generic} is ${p.brand}. Right.`); $('#score').textContent = m.score; $('#mstreak').innerHTML = streakTag(m.streak);
      els.forEach((e) => { e.classList.add('hit'); e.insertAdjacentHTML('beforeend', ico.ok); }); if (pts) els[1].insertAdjacentHTML('beforeend', `<span class="fly" aria-hidden="true">+${pts}</span>`);
      m.again.forEach((a) => a.wait--); m.busy++;
      setTimeout(() => {
        m.busy--; if (m !== match || m.over || screen !== 'match') return; m.slots.g[g] = m.slots.b[x] = null; paintTiles([g], [x]);
        if (m.slots.g.filter((z) => !z).length >= 2 && !m.busy) fill();
        if (!m.timed) { $('#secs').textContent = m.log.length; if (!m.slots.g.some(Boolean)) endMatch(); }
      }, P.calm() ? 250 : 520);
    } else {
      A.play('wrong'); m.streak = 0; $('#mstreak').innerHTML = streakTag(0);
      if (!m.bad.has(p)) {
        m.bad.add(p); if (!p.repeat) { m.log.push({ key: p.drugId + '|name', drugId: p.drugId, ok: false }); m.missed.push(p.drugId + '|name'); }
        E.record(prog, p.drugId + '|name', { drugId: p.drugId, factType: 'name' }, false, E.dayOf()); store.set('progress', prog);
        if (!p.repeat) m.again.push({ drugId: p.drugId, brand: p.brand, repeat: 1, wait: 3 });
      }
      say(`${q.brand} is not ${C.drug[p.drugId].generic}. Try again.`);
      els.forEach((e) => { e.classList.remove('bad'); void e.offsetWidth; e.classList.add('bad'); if (!$('.ico', e)) e.insertAdjacentHTML('beforeend', ico.no); setTimeout(() => { e.classList.remove('bad'); const n = e.querySelector(':scope > .ico'); if (n && !e.classList.contains('hit')) n.remove(); }, 620); });
    }
  }
  function endMatch() {
    clearInterval(timer); const m = match; if (!m || m.over) return; m.over = true;
    round = { mode: 'match', score: m.score, log: m.log, missed: m.missed, bestStreak: m.best }; match = null; finish();
  }

  /* ---------- learn ---------- */
  function learn(cls) {
    const list = E.filterDrugs(C, { setting: filter.setting });
    if (!cls) {
      return draw('learn', `${bar('Learn')}<p class="intro">Pick a class. Each card shows the drug first and the four facts when you flip it.${filter.setting ? ` Showing ${filter.setting} drugs only.` : ''}</p>
        <ul class="classes">${C.classes.map((k, i) => { const ds = list.filter((d) => d.class === k.id); return ds.length ? `<li style="--i:${i};--c:${k.color}"><a href="#learn-${k.id}"><span class="stack" aria-hidden="true">${ds.slice(0, 4).map((d, j) => `<span class="disk" style="--c:${k.color};--j:${j}">${j === Math.min(ds.length, 4) - 1 ? d.code : ''}</span>`).join('')}</span><strong>${esc(k.name)}</strong><small>${plural(ds.length, 'card')}</small></a></li>` : ''; }).join('')}</ul>`);
    }
    const ds = list.filter((d) => d.class === cls), k = C.classById[cls]; if (!k || !ds.length) return go('learn');
    let at = Math.min(deckAt[cls] || 0, ds.length - 1), flipped = false;
    draw('deck', `<header class="bar"><a class="round" href="#learn" aria-label="Back to classes">${ico.back}</a><h1 tabindex="-1" data-focus>${esc(k.name)}</h1><span class="round ghost"></span></header>
      <div class="deck"><div class="flip" id="flip"><div class="face front"></div><div class="face backside" tabindex="-1"></div></div>
      <div class="deckbar"><button type="button" class="round" id="prev" aria-label="Previous card">${ico.back}</button><button type="button" class="go" id="turn"><span>Show the answer</span></button><button type="button" class="round" id="nxt" aria-label="Next card">${ico.next}</button></div>
      <p class="small center" id="pos"></p></div>`);
    const flip = $('#flip'), front = $('.front'), bk = $('.backside');
    const show = (dir) => {
      const d = ds[at]; deckAt[cls] = at; flipped = false; flip.className = 'flip'; if (dir) { void flip.offsetWidth; flip.classList.add(dir > 0 ? 'from-r' : 'from-l'); }
      front.innerHTML = `<div class="solo"></div><h2>${esc(d.generic)}</h2><p>Brand, uses, coverage, side effects. Say them, then flip.</p>`;
      P.mount($('.solo'), [{ code: d.code, color: k.color, level: 0.62 }], { small: true, one: true }); bk.innerHTML = drugCard(d); sync(); $('#pos').textContent = `Card ${at + 1} of ${ds.length}`; if (dir) say(`${d.generic}. Card ${at + 1} of ${ds.length}`);
    };
    const sync = () => { bk.inert = !flipped; front.inert = flipped; flip.classList.toggle('on', flipped); $('#turn span').textContent = flipped ? 'Hide the answer' : 'Show the answer'; };
    const turn = () => { flipped = !flipped; A.play('flip'); sync(); if (flipped) { bk.focus({ preventScroll: true }); say(plain(bk.innerText)); } scrollTo({ top: 0, behavior: P.calm() ? 'auto' : 'smooth' }); };
    const move = (n) => { at = (at + n + ds.length) % ds.length; A.play('tap'); show(n); scrollTo(0, 0); };
    $('#turn').onclick = turn; front.onclick = turn; $('#prev').onclick = () => move(-1); $('#nxt').onclick = () => move(1);
    learn.key = (e) => { if (e.key === 'ArrowRight') move(1); else if (e.key === 'ArrowLeft') move(-1); else if (e.key === ' ' && !/BUTTON|A|SUMMARY/.test(document.activeElement.tagName)) turn(); else return; e.preventDefault(); };
    let x0 = null, y0 = 0; flip.ontouchstart = (e) => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; };
    flip.ontouchend = (e) => { if (x0 === null) return; const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0; x0 = null; if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 2) move(dx < 0 ? 1 : -1); };
    show(0);
  }

  /* ---------- library ---------- */
  function library() {
    draw('library', `${bar('Drug library')}
      <div class="find"><label class="sr" for="q">Search drugs</label><input id="q" type="search" autocomplete="off" spellcheck="false" placeholder="Drug, brand, organism or condition" value="${esc(lib.q)}">
      <div class="seg" role="group" aria-label="View"><button type="button" id="v-list" data-v="list" aria-pressed="${lib.view === 'list'}">List</button><button type="button" id="v-chart" data-v="chart" aria-pressed="${lib.view === 'chart'}">Spectrum chart</button></div></div>
      <div id="out"></div>`);
    const out = $('#out');
    const list = () => {
      const r = E.search(C, lib.q).map((x) => Object.assign({ d: C.drug[x.id] }, x));
      if (!r.length) { out.innerHTML = `<div class="paper empty"><h2>No match for “${esc(lib.q)}”</h2><p>Try a generic or brand name, an organism such as MRSA, or a condition such as cystitis.</p></div>`; return; }
      if (lib.view === 'chart') return chart(r.map((x) => x.d));
      out.innerHTML = lib.q ? `<section class="paper"><h2>${plural(r.length, 'drug')}</h2><ul class="rows">${r.map((x) => row(x.d, x.why || x.d.brands.join(', ') || 'No brand name to learn')).join('')}</ul></section>`
        : C.classes.map((k) => `<section class="paper"><h2>${esc(k.name)}</h2><ul class="rows">${C.drugs.filter((d) => d.class === k.id).map((d) => row(d, d.brands.join(', ') || 'No brand name to learn')).join('')}</ul></section>`).join('');
      out.className = lib.q ? '' : 'shelves';
    };
    const chart = (ds) => {
      const cols = C.orgs.filter((o) => o.chartCol); out.className = '';
      const mk = (d, o) => (d.covers.includes(o) ? ['c', 'Covers'] : d.variable.includes(o) ? ['v', 'Varies'] : d.gaps.includes(o) ? ['g', 'Does not cover'] : ['u', 'Not listed']);
      out.innerHTML = `<section class="paper"><p class="legend"><span><i class="c"></i>Covers</span><span><i class="v"></i>Varies</span><span><i class="g"></i>Does not cover</span><span><i class="u"></i>Not listed</span></p>
        <div class="scroll" tabindex="0" role="region" aria-label="Spectrum chart, scrolls sideways"><table><thead><tr><th scope="col">Drug</th>${cols.map((o) => `<th scope="col"><span>${esc(o.chart)}</span></th>`).join('')}</tr></thead>
        <tbody>${ds.map((d) => `<tr><th scope="row"><a href="#drug-${d.id}">${esc(d.generic)}</a></th>${cols.map((o) => { const m = mk(d, o.id); return `<td><i class="${m[0]}"></i><span class="sr">${m[1]}</span></td>`; }).join('')}</tr>`).join('')}</tbody></table></div></section>`;
    };
    $('#q').oninput = (e) => { lib.q = e.target.value; list(); clearTimeout(library.t); library.t = setTimeout(() => say($$('.row, tbody tr', out).length + ' drugs found'), 500); };
    $$('[data-v]').forEach((b) => (b.onclick = () => { lib.view = b.dataset.v; A.play('tap'); $$('[data-v]').forEach((x) => x.setAttribute('aria-pressed', x === b)); list(); }));
    list(); back = 'library';
  }
  function drugPage(id) {
    const d = C.drug[id]; if (!d) return go('library');
    const fs = E.factsOf(C, id), st = (t) => { const f = prog.facts[id + '|' + t]; return !f ? 'Not started' : f.mastered ? 'Mastered' : f.weak ? 'Weak spot' : `${Math.min(f.correctStreak, 3)} of 3 in a row`; };
    const seen = (n) => (back && n === back) || (!back && n === 'home'), to = back || 'home';
    draw('drug', `<header class="bar"><a class="round" href="#${to}" aria-label="Back">${ico.back}</a><p class="barname">${seen('results') ? 'Results' : to === 'library' ? 'Drug library' : 'Plate'}</p><span class="round ghost"></span></header>
      <div class="paper dpage">${drugCard(d, { h: 'h1' })}<section class="facts"><h2>Your progress</h2><ul>${fs.map((t) => `<li><span>${FACT[t]}</span><b class="${st(t) === 'Mastered' ? 'ok' : st(t) === 'Weak spot' ? 'no' : ''}">${st(t) === 'Mastered' ? ico.ok : st(t) === 'Weak spot' ? ico.no : ''}${st(t)}</b></li>`).join('')}</ul><p class="small">A fact is mastered after three right answers in a row across at least two days.</p></section></div>`);
  }

  /* ---------- settings ---------- */
  function options() {
    const sw = (id, t, sub) => `<li><button type="button" role="switch" class="switch" id="${id}" aria-checked="${set[id]}"><span><b>${t}</b><small>${sub}</small></span><i aria-hidden="true"></i></button></li>`;
    draw('options', `${bar('Settings')}
      <section class="paper"><ul class="switches">${sw('sound', 'Sound', 'Short tones for right and wrong')}${sw('timer', 'Timer', 'The 60-second clock in Name match')}</ul></section>
      <section class="paper"><h2>Your progress</h2><p>Progress is saved in this browser only. Save a copy to move it to another device.</p>
        <div class="two"><button type="button" class="alt first" id="exp">Save a copy</button><button type="button" class="alt" id="impb">Load a copy</button><input type="file" id="imp" accept="application/json,.json" hidden></div>
        <p id="msg" role="status"></p><textarea id="dump" readonly hidden aria-label="Progress data"></textarea>
        <div id="resetbox"><button type="button" class="alt danger" id="reset">Reset progress</button></div></section>
      <section class="paper"><h2>How scoring works</h2><ul class="dots"><li>A right answer earns 10 points. From the third in a row, each earns 15 until a miss.</li><li>A wrong answer costs nothing. It returns later in the round and goes to Weak spots until you get it right twice in a row.</li><li>In the coverage grid, right taps add 2 and wrong taps take 2, never below zero.</li><li>A fact is mastered after three right answers in a row across at least two days. A later miss undoes it. A drug is mastered when all its facts are.</li></ul></section>
      <section class="paper"><h2>About the content</h2><p>52 antibiotics, ${C.inds.length} uses, ${C.fx.length} side effect facts and 50 cases, checked against guidelines and FDA labels on ${esc(C.raw.sourceCheckedOn)}. No clinician has signed off on it yet. Pairings that vary by region or strain are marked “varies” and never tested.</p>
        <p>Infectious disease is 9% of the ABIM internal medicine exam, and this game covers only the antibiotics within it. MKSAP is a paid product, so it was not compared line by line. Not affiliated with ABIM or ACP.</p>
        <details><summary>All ${Object.keys(C.sources).length} sources</summary><ul>${Object.values(C.sources).map((s) => `<li><a href="${esc(s[1])}" target="_blank" rel="noopener">${esc(s[0])}</a></li>`).join('')}</ul></details></section>`);
    ['sound', 'timer'].forEach((k) => ($('#' + k).onclick = (e) => { set[k] = !set[k]; store.set('set', set); A.set(set.sound); e.currentTarget.setAttribute('aria-checked', set[k]); A.play('tap'); }));
    const msg = (t) => ($('#msg').textContent = t);
    $('#exp').onclick = async () => {
      const data = JSON.stringify(Object.assign({}, prog, { savedOn: E.dayOf() }), null, 1), filename = `clear-zone-progress-${E.dayOf()}.json`;
      const dump = () => { const t = $('#dump'); t.hidden = false; t.value = data; t.focus(); t.select(); msg('Copy this text and keep it in a file ending in .json.'); };
      if (window.claude && window.claude.use) {
        try { const dl = await Promise.race([window.claude.use('downloads'), new Promise((r) => setTimeout(() => r(null), 4000))]); if (!dl) return dump(); await dl.save({ filename, data }); msg('Copy saved.'); } catch (e) { dump(); }
        return;
      }
      try { const u = URL.createObjectURL(new Blob([data], { type: 'application/json' })), a = document.createElement('a'); a.href = u; a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(u), 4000); msg('Copy saved to your downloads.'); } catch (e) { dump(); }
    };
    $('#impb').onclick = () => $('#imp').click();
    $('#imp').onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return; let p = null; try { p = E.checkImport(C, JSON.parse(await f.text())); } catch (x) { p = null; }
      if (!p) msg('That file is not a Clear Zone copy. Your progress is unchanged.'); else { prog = p; round = null; save(); msg(`Loaded. ${plural(Object.keys(p.facts).length, 'fact')} restored.`); } e.target.value = '';
    };
    $('#reset').onclick = () => {
      $('#resetbox').innerHTML = '<p><b>Erase all progress in this browser?</b> This cannot be undone.</p><div class="two"><button type="button" class="alt danger" id="yes">Erase progress</button><button type="button" class="alt" id="nope">Keep it</button></div>';
      $('#nope').focus(); $('#nope').onclick = () => { options(); $('#reset').focus(); };
      $('#yes').onclick = () => { prog = E.newProgress(); round = null; result = null; store.del('round'); save(); options(); $('#msg').textContent = 'Progress erased.'; $('#reset').focus(); };
    };
  }

  /* ---------- routing and keys ---------- */
  function route() {
    const h = location.hash.slice(1) || 'home'; clearInterval(timer); if (h !== 'match') match = null; learn.key = null;
    if (h === 'home') { back = ''; home(); } else if (h === 'play') play(); else if (h === 'grid') grid(); else if (h === 'match') matchScreen(); else if (h === 'results') results();
    else if (h === 'library') library(); else if (h === 'options') options(); else if (h === 'learn') learn(); else if (h.startsWith('learn-')) learn(h.slice(6)); else if (h.startsWith('drug-')) drugPage(h.slice(5)); else home();
  }
  addEventListener('hashchange', route);
  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
    if (screen === 'deck' && learn.key) return learn.key(e);
    if (screen !== 'play' && screen !== 'grid') return;
    const n = '1234'.indexOf(e.key);
    if (screen === 'play' && n >= 0 && e.key && !round.answered) { const b = $$('.opt')[n]; if (b) { e.preventDefault(); b.click(); } } 
    else if ((e.key === 'Enter' || e.key === 'ArrowRight') && round && round.answered && !/BUTTON|A|SUMMARY/.test(e.target.tagName) | (e.target.classList.contains('opt') || e.target.classList.contains('tile'))) { e.preventDefault(); $('#next').click(); }
  });

  /* ---------- start ---------- */
  function begin(saved) {
    const p = E.checkImport(C, store.get('progress', null)); prog = p || (saved && E.checkImport(C, saved.prog)) || E.newProgress();
    const r = store.get('round', null) || (saved && saved.round);
    // A saved round must still fit the content file.
    const fits = r && Array.isArray(r.queue) && r.i < r.queue.length && r.queue.every((x) => (r.mode === 'grid' ? C.drug[x.id] : x.q && C.drug[x.q.drugId] && x.q.options.length === 4 && (!x.q.caseId || C.caseById[x.q.caseId])));
    round = fits ? r : null; if (filter.cls && !C.classById[filter.cls]) filter.cls = '';
    A.set(set.sound); route();
  }
  async function boot() {
    try {
      const inline = document.getElementById('content-data');
      const raw = inline ? JSON.parse(inline.textContent) : await (await fetch('data/content.json')).json();
      C = E.load(raw);
    } catch (e) {
      app.innerHTML = '<div class="boot"><h1>The drug list did not load</h1><p>Check your connection and reload the page. If you opened this from a folder, use the single-file version instead.</p></div>'; return;
    }
    const hot = window.claude && window.claude.hot;
    if (hot && hot.snapshot) hot.snapshot(() => ({ prog, round }));
    if (hot && hot.ready) hot.ready((d) => begin(d)); else begin(null);
    if ('serviceWorker' in navigator && window.top === window && !window.claude && /^https?:$/.test(location.protocol) && !document.getElementById('content-data')) navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  boot();
})();

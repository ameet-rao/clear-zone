/* Run: node tools/build.js && node tests/browser.test.js   (needs Playwright with Chromium) */
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '../dist/site'), T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const AXE = process.env.AXE && fs.readFileSync(process.env.AXE, 'utf8');
const srv = http.createServer((q, r) => { const f = path.join(root, q.url.split('?')[0].replace(/\/$/, '/index.html')); fs.readFile(f, (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': T[path.extname(f)] || 'text/plain' }); r.end(b); }); });
const right = (p) => p.evaluate(() => { const r = JSON.parse(localStorage['clearzone.round']); return r.queue[r.i].q.options.findIndex((o) => o.ok); });
const LS = (p, k) => p.evaluate((x) => JSON.parse(localStorage['clearzone.' + x] || 'null'), k);
const tests = {
  async 'keyboard only: quick round, weak spots, replay missed'(b, url) {
    const p = await page(b, { viewport: { width: 375, height: 800 }, reducedMotion: 'reduce' }); await p.goto(url); await p.waitForSelector('#m-quick'); await tabTo(p, 'm-quick'); await p.keyboard.press('Enter'); await p.waitForSelector('.opt');
    const wrong = [1, 4]; let first = 0, repeats = 0;
    for (let n = 0; n < 30 && await p.$('.opt'); n++) {
      const rep = !!(await p.$('.again')); if (!rep) first++; else repeats++; const ok = await right(p), miss = !rep && wrong.includes(first);
      const i = miss ? (ok + 1) % 4 : ok;
      if (n === 2) { for (let k = 0; k < 25; k++) { await p.keyboard.press('Tab'); if (await p.evaluate((x) => document.activeElement === document.querySelectorAll('.opt')[x], i)) break; } await p.keyboard.press('Space'); } else await p.keyboard.press(String(i + 1));
      await p.waitForSelector('#next'); assert.equal(await p.textContent('.verdict h2').then((t) => /^Right/.test(t)), !miss); assert(await p.$('.reveal .drug'), 'full card shown');
      await p.keyboard.press('Enter'); await p.waitForSelector('#rs, .opt:not([aria-disabled])');
    }
    await p.waitForSelector('#replay'); assert.equal(first, 10); assert.equal(repeats, 2, 'each miss came back');
    const g = await LS(p, 'progress'); assert.equal(Object.values(g.facts).filter((f) => f.missCount).length, 2);
    await tabTo(p, 'replay'); await p.keyboard.press('Enter'); await p.waitForSelector('.opt'); assert.equal((await LS(p, 'round')).total, 2); await p.done();
  },
  async 'weak spots holds the missed fact and progress survives a reload'(b, url) {
    const p = await page(b, {}); await p.goto(url); await p.click('#m-quick'); await p.waitForSelector('.opt'); const ok = await right(p); await p.keyboard.press(String(((ok + 1) % 4) + 1)); await p.waitForSelector('#next');
    const key = (await LS(p, 'round')).missed[0]; await p.goto('about:blank'); await p.goto(url); await p.waitForSelector('#m-weak'); assert.match(await p.textContent('#m-weak small'), /1 fact/); assert.match(await p.textContent('#cont small'), /question 1 of 10/);
    await p.click('#cont'); await p.waitForSelector('#next'); await p.click('#next'); await p.waitForSelector('.opt:not([aria-disabled])'); await p.goto(url + '#home'); await p.click('#m-weak'); await p.waitForSelector('.opt');
    const r = await LS(p, 'round'); assert.equal(r.mode, 'weak'); assert.equal(r.queue.length, 1); const q = r.queue[0].q; assert.equal(`${q.drugId}|${q.factType}`, key); await p.done();
  },
  async 'mastery shows after days and survives a reload'(b, url) {
    const p = await page(b, {}); const facts = {}; ['use', 'coverage', 'side'].forEach((t) => (facts['nafcillin|' + t] = { drugId: 'nafcillin', factType: t, correctStreak: 3, lastCorrectDates: ['2026-01-01', '2026-01-02'], missCount: 0, mastered: true, weak: false }));
    await p.goto(url); await p.waitForSelector('.modes'); await p.evaluate((f) => (localStorage['clearzone.progress'] = JSON.stringify({ app: 'clear-zone', v: 1, facts: f, best: { quick: 90 }, rounds: 3, points: 200 })), facts);
    for (let i = 0; i < 2; i++) { await p.reload(); await p.waitForSelector('.count'); assert.match(await p.textContent('.count'), /1 of 52/); } await p.done();
  },
  async 'coverage grid by keyboard, exact scoring'(b, url) {
    const p = await page(b, { reducedMotion: 'reduce' }), D = JSON.parse(fs.readFileSync(path.join(root, 'data/content.json'))).drugs; await p.goto(url); await p.click('#m-grid'); let pts = 0;
    for (let n = 0; n < 8 && await p.$('.tile'); n++) {
      const r = await LS(p, 'round'); if (!r) break; const it = r.queue[r.i], d = D.find((x) => x.id === it.id), bad = n === 1; assert(!it.tiles.some((o) => d.variable.includes(o)));
      for (const o of bad ? d.covers.concat(d.gaps[0]) : d.covers) { await p.focus('#t-' + o); await p.keyboard.press('Space'); }
      await p.focus('#check'); await p.keyboard.press('Enter'); await p.waitForSelector('#next'); if (!it.repeat) pts += d.covers.length * 2 - (bad ? 2 : 0); assert.equal((await LS(p, 'round')).score, pts); await p.keyboard.press('Enter'); await p.waitForTimeout(20);
    }
    await p.waitForSelector('#rs'); await p.done();
  },
  async 'name match: pairs, a miss, scoring, no brandless drug, clock ends the round'(b, url) {
    const p = await page(b, {}); await p.clock.install(); await p.goto(url); await p.waitForSelector('#m-match'); await p.click('#m-match'); await p.waitForSelector('#g0.in');
    const D = JSON.parse(fs.readFileSync(path.join(root, 'data/content.json'))).drugs, brand = Object.fromEntries(D.map((d) => [d.generic, d.brands.map((x) => x.replace(/\s*\(.*/, ''))]));
    const board = () => p.evaluate(() => ({ g: [...document.querySelectorAll('.half-tile.g')].map((e) => (e.matches('.in:not(.hit)') ? e.querySelector('span:not(.disk)').textContent.replace(/\u00AD/g, '') : '')), b: [...document.querySelectorAll('.half-tile.b')].map((e) => (e.matches('.in:not(.hit)') ? e.querySelector('span').textContent : '')) }));
    let s = await board(); const i0 = s.g.findIndex(Boolean), w = s.b.findIndex((x) => x && !brand[s.g[i0]].includes(x)); await p.click('#g' + i0); await p.click('#b' + w); assert.equal(await p.textContent('#score'), '0');
    for (let n = 0; n < 12; n++) { await p.clock.runFor(1200); s = await board(); const g = s.g.findIndex((x) => x); const j = s.b.findIndex((x) => x && brand[s.g[g]].includes(x)); assert(j >= 0, 'pair on board ' + JSON.stringify(s)); assert(brand[s.g[g]].length); await p.focus('#g' + g); await p.keyboard.press('Enter'); await p.focus('#b' + j); await p.keyboard.press('Enter'); }
    assert(+(await p.textContent('#score')) >= 100); await p.clock.runFor(61000); await p.waitForSelector('#rs'); assert.match(await p.textContent('.sum'), /1 missed/); await p.done();
  },
  async 'timer off removes the clock and the round still ends'(b, url) {
    const p = await page(b, { reducedMotion: 'reduce' }), D = JSON.parse(fs.readFileSync(path.join(root, 'data/content.json'))).drugs, brand = Object.fromEntries(D.map((d) => [d.generic, d.brands.map((x) => x.replace(/\s*\(.*/, ''))]));
    await p.goto(url + '#options'); await p.click('#timer'); assert.equal(await p.getAttribute('#timer', 'aria-checked'), 'false'); await p.goto(url + '#match'); await p.waitForSelector('#g0.in'); assert(!(await p.$('#ring')));
    for (let n = 0; n < 40 && !(await p.$('#rs')); n++) { const m = await p.evaluate(() => { const t = (c) => [...document.querySelectorAll('.half-tile.' + c)].map((e) => (e.matches('.in:not(.hit)') ? e.querySelector('span:not(.disk)').textContent.replace(/\u00AD/g, '') : '')); return { g: t('g'), b: t('b') }; }); const g = m.g.findIndex(Boolean); if (g >= 0) { const j = m.b.findIndex((x) => x && brand[m.g[g]].includes(x)); await p.click('#g' + g); await p.click('#b' + j); } await p.waitForTimeout(290); }
    await p.waitForSelector('#rs'); assert.match(await p.textContent('.sum'), /15 pairs/); await p.done();
  },
  async 'filters, search, chart, copy out, copy in and reset'(b, url) {
    const p = await page(b, { acceptDownloads: true }); await p.goto(url); await p.selectOption('#fcls', 'tb'); assert.match(await p.textContent('.filters p'), /4 drugs/); await p.click('#m-quick'); await p.waitForSelector('.opt'); const r = await LS(p, 'round'); assert(r.queue.every((x) => ['rifampin', 'isoniazid', 'pyrazinamide', 'ethambutol'].includes(x.q.drugId))); await p.keyboard.press('1'); await p.waitForSelector('#next');
    await p.goto(url + '#library'); await p.fill('#q', 'mrsa'); assert.match(await p.textContent('#out'), /Linezolid/); await p.fill('#q', '<img src=x onerror=alert(1)>'); assert.equal(await p.$('#out img'), null); await p.fill('#q', ''); assert.equal(await p.locator('.row').count(), 52); await p.click('#v-chart'); assert.equal(await p.locator('tbody tr').count(), 52);
    await p.goto(url + '#options'); const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#exp')]); const f = await dl.path(), before = (await LS(p, 'progress')).facts;
    await p.click('#reset'); await p.click('#yes'); assert.deepEqual((await LS(p, 'progress')).facts, {}); await p.setInputFiles('#imp', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"no":1}') }); await p.waitForFunction(() => /not a Clear Zone/.test(document.querySelector('#msg').textContent));
    await p.setInputFiles('#imp', { name: 'c.json', mimeType: 'application/json', buffer: fs.readFileSync(f) }); await p.waitForFunction(() => /Loaded/.test(document.querySelector('#msg').textContent)); assert.deepEqual((await LS(p, 'progress')).facts, before); await p.done();
  },
  async 'offline: hosted copy after the first visit, and the single file with no network at all'(b, url) {
    const p = await page(b, {}); await p.goto(url); await p.waitForSelector('.modes'); await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForTimeout(400); await p.context().setOffline(true); await p.reload(); await p.waitForSelector('.modes'); await p.click('#m-boards'); await p.waitForSelector('.stem'); await p.done();
    const q = await page(b, {}); const asked = []; await q.context().setOffline(true); q.on('request', (r) => /^http/.test(r.url()) && asked.push(r.url())); await q.goto('file://' + path.join(root, '../clear-zone.html')); await q.waitForSelector('.modes'); await q.click('#m-quick'); await q.waitForSelector('.opt'); assert.deepEqual(asked, []); await q.done();
  },
  async 'every screen shows the study-only line; blocked storage still plays'(b, url) {
    const p = await page(b, {}); await p.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } })); await p.goto(url); await p.waitForSelector('.modes'); for (const h of ['learn', 'library', 'options', 'home']) { await p.goto(url + '#' + h); assert.match(await p.textContent('.legal'), /For exam study only\. Not for patient care\./); }
    await p.click('#m-quick'); await p.waitForSelector('.opt'); await p.keyboard.press('1'); await p.waitForSelector('#next'); await p.done();
  }
};
for (const w of [320, 375, 720, 1280]) tests[`layout at ${w} px: no sideways scroll, no tiny text, 44 px targets`] = async (b, url) => {
      const p = await page(b, { viewport: { width: w, height: 800 } });
      const look = async (n) => {
        await p.waitForTimeout(450);
        const r = await p.evaluate(() => {
          const bad = []; if (document.documentElement.scrollWidth > innerWidth + 1) bad.push('scroll ' + document.documentElement.scrollWidth);
          document.querySelectorAll('#app *').forEach((e) => {
            if (!e.getClientRects().length || e.closest('.sr,[inert]')) return; const s = getComputedStyle(e);
            if ([...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && parseFloat(s.fontSize) < 13) bad.push('tiny ' + e.className + ' ' + s.fontSize);
            if (/^(BUTTON|SELECT|INPUT|SUMMARY)$/.test(e.tagName) && !e.classList.contains('pd')) { const q = e.getBoundingClientRect(); if (q.height < 43.5 || q.width < 43.5) bad.push(`small target ${e.id || e.className} ${q.width | 0}x${q.height | 0}`); }
            if (!e.closest('.scroll,.plate,.scope,.art,.stack,svg') && !e.matches('.hero,.res,.solo,.front') && e.scrollWidth > e.clientWidth + 2 && s.display !== 'inline' && e.clientWidth && !/hidden|clip/.test(s.overflowX)) bad.push(`overflow ${e.tagName}.${e.className} "${e.textContent.slice(0, 24)}"`);
          }); return [...new Set(bad)];
        }); assert(!r.length, `${w}px ${n}: ${r.join(' ; ')}`);
      };
      await p.goto(url); await p.waitForSelector('.modes'); await look('home');
      await p.click('#m-quick'); await look('question'); await p.keyboard.press('2'); await look('answer');
      await p.goto(url + '#home'); await p.click('#m-boards'); await look('case'); await p.keyboard.press('2'); await look('case answer');
      await p.goto(url + '#home'); await p.click('#m-grid'); await look('grid'); await p.click('.tile'); await p.click('#check'); await p.waitForTimeout(500); await look('grid answer');
      await p.goto(url + '#home'); await p.click('#m-match'); await look('match'); const long = await p.evaluate(async () => { const D = (await (await fetch('data/content.json')).json()).drugs, g = document.querySelector('#g0 span:not(.disk)'), b = document.querySelector('#b0 span'), out = []; const t = (e, x) => { e.textContent = x.replace('sulfa', 'sulfa\u00AD'); const h = e.parentNode; if (e.scrollWidth > e.clientWidth + 1 || h.scrollHeight > h.clientHeight + 1) out.push(x); }; D.filter((d) => d.brands.length).forEach((d) => { t(g, d.generic); d.brands.forEach((x) => t(b, x.replace(/ \(.*/, ''))); }); return out; }); assert(!long.length, `${w}px names do not fit: ${long}`);
      for (const h of ['learn', 'learn-penicillins', 'library', 'options', 'drug-meropenem', 'drug-amox-clav']) { await p.goto(url + '#' + h); await look(h); }
      await p.goto(url + '#learn-other'); await p.waitForTimeout(200); for (let i = 0; i < 6; i++) { await p.click('#turn'); await p.waitForTimeout(500); await look('card ' + i); await p.click('#nxt'); }
      for (const id of ['ertapenem', 'cefepime', 'tmp-smx', 'metronidazole', 'nitrofurantoin', 'pen-g-iv', 'ceftriaxone']) { for (const m of [0, 1]) { await p.evaluate(([d, a]) => { localStorage['clearzone.round'] = JSON.stringify({ mode: 'grid', filter: {}, queue: [{ id: d, repeat: 0 }], i: 0, total: 1, score: 0, log: [], missed: [], answered: a ? { ok: false, points: 0 } : null, picks: ['mssa'] }); }, [id, m]); await p.goto('about:blank'); await p.goto(url + '#grid'); await p.waitForSelector('.tile'); await look(`grid ${id} ${m}`); } }
      await p.goto(url + '#library'); await p.click('#v-chart'); await look('chart'); await p.done();
};
if (AXE) for (const scheme of ['light', 'dark']) tests['accessibility scan, ' + scheme] = async (b, url) => {
  const p = await page(b, { colorScheme: scheme, reducedMotion: 'reduce', viewport: { width: 375, height: 800 } }), bad = [];
  const scan = async (n) => { await p.waitForTimeout(150); await p.evaluate(AXE); const r = await p.evaluate(() => axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'best-practice'] })); r.violations.forEach((v) => bad.push(`${n}: ${v.id} ${v.nodes.slice(0, 3).map((x) => x.target + ' ' + (x.any[0] ? x.any[0].message : '')).join(' | ')}`)); };
  await p.goto(url); await p.waitForSelector('.modes'); await scan('home'); await p.click('#m-quick'); await scan('q'); const ok = await right(p); await p.keyboard.press(String(((ok + 1) % 4) + 1)); await scan('a'); await p.goto(url + '#home'); await p.click('#m-grid'); await p.click('.tile'); await scan('grid'); await p.click('#check'); await scan('grid a'); await p.goto(url + '#match'); await scan('match');
  for (const h of ['learn', 'learn-tb', 'library', 'options', 'drug-daptomycin']) { await p.goto(url + '#' + h); await scan(h); } await p.click('.round'); await p.goto(url + '#library'); await p.click('#v-chart'); await scan('chart'); assert(!bad.length, bad.join('\n')); await p.done();
};
async function page(b, o) { const c = await b.newContext(o), p = await c.newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text())); p.done = async () => { assert.deepEqual(errs, [], 'console errors'); await c.close(); }; return p; }
async function tabTo(p, id) { for (let i = 0; i < 90; i++) { if (await p.evaluate((x) => document.activeElement.id === x, id)) return; await p.keyboard.press('Tab'); } throw new Error('cannot reach ' + id + ' by Tab'); }
srv.listen(0, async () => {
  const url = `http://localhost:${srv.address().port}/`, b = await chromium.launch(), want = process.argv[2]; let fail = 0;
  await Promise.all(Object.entries(tests).filter(([n]) => !want || n.includes(want)).map(async ([n, f]) => { try { await f(b, url); console.log('ok   ' + n); } catch (e) { fail++; console.log('FAIL ' + n + '\n     ' + (e.message || e).slice(0, 1500)); } }));
  await b.close(); srv.close(); process.exit(fail ? 1 : 0);
});

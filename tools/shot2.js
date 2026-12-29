// Home and results with progress already made
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), out = process.argv[2], T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const E = require('../js/engine.js'), c = E.load(require('../data/content.json'));
const p0 = E.newProgress(), r = E.mulberry(5);
c.drugs.forEach((d) => { const m = r() < 0.3, s = r() < 0.6; E.factsOf(c, d.id).forEach((t) => { const n = m ? 3 : s ? Math.floor(r() * 4) : 0; for (let i = 0; i < n; i++) E.record(p0, d.id + '|' + t, { drugId: d.id, factType: t }, true, '2026-12-2' + i); if (!m && r() < 0.05) E.record(p0, d.id + '|' + t, { drugId: d.id, factType: t }, false, '2026-12-25'); }); });
const srv = http.createServer((q, s) => { const f = path.join(root, q.url.split('?')[0].replace(/\/$/, '/index.html')); fs.readFile(f, (e, b) => { s.writeHead(e ? 404 : 200, { 'content-type': T[path.extname(f)] || 'text/plain' }); s.end(b); }); }).listen(0, async () => {
  const url = `http://localhost:${srv.address().port}/`, b = await chromium.launch();
  await Promise.all([['phone', 375, 812], ['desk', 1280, 860]].map(async ([tag, w, h]) => {
    const x = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: tag === 'phone' ? 2 : 1 }), p = await x.newPage(); p.on('pageerror', (e) => console.log('ERR', e.message));
    await p.addInitScript((s) => { if (!localStorage.getItem('clearzone.progress')) localStorage.setItem('clearzone.progress', s); }, JSON.stringify(p0));
    await p.goto(url); await p.waitForTimeout(1900); await p.screenshot({ path: `${out}/${tag}-prog.png` });
    await p.click('#m-quick'); await p.waitForTimeout(200);
    for (let i = 0; i < 40 && (await p.$('.opt')); i++) {
      const ok = await p.evaluate(() => { const r = JSON.parse(localStorage.getItem('clearzone.round')); const it = r.queue[r.i]; return it.q.options.findIndex((o) => o.ok); });
      await p.keyboard.press(String((i % 4 === 3 ? (ok + 1) % 4 : ok) + 1)); if (i === 4) { await p.waitForTimeout(250); await p.screenshot({ path: `${out}/${tag}-right.png` }); } await p.waitForSelector('#next'); await p.keyboard.press('Enter'); await p.waitForTimeout(60);
    }
    await p.waitForTimeout(1700); await p.screenshot({ path: `${out}/${tag}-res.png` });
    await p.goto(url + '#learn-tb'); await p.waitForTimeout(1300); await p.screenshot({ path: `${out}/${tag}-tb.png` }); await p.goto(url + '#learn'); await p.waitForTimeout(800); await p.screenshot({ path: `${out}/${tag}-cls.png` }); await p.goto(url + '#drug-meropenem'); await p.waitForTimeout(500); await p.screenshot({ path: `${out}/${tag}-drug.png`, fullPage: true });
  })); await b.close(); srv.close();
});

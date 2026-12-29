// Screenshots for a visual check: node tools/shot.js <out dir>
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), out = process.argv[2];
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const srv = http.createServer((q, r) => { const f = path.join(root, q.url.split('?')[0].replace(/\/$/, '/index.html')); fs.readFile(f, (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': T[path.extname(f)] || 'text/plain' }); r.end(b); }); }).listen(0, async () => {
  const url = `http://localhost:${srv.address().port}/`, b = await chromium.launch();
  const run = async (tag, w, h, scheme) => {
    const p = await b.newPage({ viewport: { width: w, height: h }, colorScheme: scheme }); p.on('pageerror', (e) => console.log(tag, 'ERR', e.message)); p.on('console', (m) => m.type() === 'error' && console.log(tag, m.text()));
    const s = (n, full) => p.screenshot({ path: `${out}/${tag}-${n}.png`, fullPage: !!full });
    await p.goto(url); await p.waitForSelector('.plate'); await p.waitForTimeout(1900); await s('home', true);
    await p.click('#m-quick'); await p.waitForTimeout(700); await s('q'); await p.click('.opt >> nth=1'); await p.waitForTimeout(1100); await s('a', w > 900 ? false : true);
    await p.goto(url + '#home'); await p.click('#m-boards'); await p.waitForTimeout(700); await s('case'); await p.keyboard.press('1'); await p.waitForTimeout(1100); await s('casea', true);
    await p.goto(url + '#home'); await p.click('#m-grid'); await p.waitForTimeout(800); for (const i of [0, 2, 4]) await p.click(`.tile >> nth=${i}`); await s('grid'); await p.click('#check'); await p.waitForTimeout(1500); await s('grida', true);
    await p.goto(url + '#home'); await p.click('#m-match'); await p.waitForTimeout(700); await p.click('#g1'); await s('match');
    await p.goto(url + '#learn'); await p.waitForTimeout(600); await s('learn'); await p.goto(url + '#learn-cephalosporins'); await p.waitForTimeout(500); await s('card'); await p.click('#turn'); await p.waitForTimeout(900); await s('cardb', true);
    await p.goto(url + '#library'); await p.waitForTimeout(400); await s('lib'); await p.click('#v-chart'); await p.waitForTimeout(200); await s('chart'); await p.goto(url + '#options'); await p.waitForTimeout(300); await s('set', true);
    await p.close();
  };
  const jobs = { phone: ['phone', 375, 812, 'light'], dark: ['dark', 375, 812, 'dark'], desk: ['desk', 1280, 860, 'light'], pane: ['pane', 720, 900, 'light'] };
  await Promise.all((process.argv[3] || 'phone,dark,desk,pane').split(',').map((k) => run(...jobs[k]))); await b.close(); srv.close();
});

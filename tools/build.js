// node tools/build.js
// dist/site: the files to host anywhere (offline after the first visit). dist/clear-zone.html: one file that opens by double click.
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..'), rd = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const out = path.join(root, 'dist'), site = path.join(out, 'site');
fs.mkdirSync(out, { recursive: true });
let html = rd('index.html');
['css', 'js', 'data'].forEach((d) => fs.cpSync(path.join(root, d), path.join(site, d), { recursive: true }));
['sw.js', 'icon.svg', 'manifest.webmanifest'].forEach((f) => fs.copyFileSync(path.join(root, f), path.join(site, f)));
fs.writeFileSync(path.join(site, 'index.html'), html);
html = html.replace(/<link rel="(?:manifest|icon)"[^>]*>\n/g, '').replace(/<link rel="stylesheet" href="([^"]+)">/g, (m, f) => `<style>\n${rd(f)}</style>`)
  .replace('<script src="js/engine.js">', () => `<script type="application/json" id="content-data">${rd('data/content.json').replace(/</g, '\\u003c')}</script>\n<script src="js/engine.js">`)
  .replace(/<script src="([^"]+)"><\/script>/g, (m, f) => `<script>\n${rd(f)}</script>`);
fs.writeFileSync(path.join(out, 'clear-zone.html'), html);
console.log('built', Math.round(html.length / 1024) + ' KB single file');

/* The blood-agar plate. A canvas paints agar, bacterial lawn and clear zones;
   the paper disks on top are real buttons so they work by touch, keyboard and screen reader. */
(function (root) {
  'use strict';
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  function rings(counts, radii) { // unit positions, centre 0,0
    const out = [];
    counts.forEach((n, k) => { for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + (i / n) * Math.PI * 2 + (k % 2 ? Math.PI / n : 0); out.push([Math.cos(a) * radii[k], Math.sin(a) * radii[k], k]); } });
    return out;
  }
  const LAYOUT52 = rings([22, 16, 10, 4], [0.862, 0.63, 0.398, 0.165]);
  const LAYOUT10 = rings([7, 3], [0.7, 0.27]);
  let lawnCache = {};
  function lawn(px) { // speckled growth, painted once per size
    if (lawnCache[px]) return lawnCache[px];
    const c = document.createElement('canvas'); c.width = c.height = px;
    const g = c.getContext('2d'), rng = root.CZEngine.mulberry(52), R = px / 2;
    const base = g.createRadialGradient(R * 0.8, R * 0.7, R * 0.1, R, R, R);
    base.addColorStop(0, 'rgba(244,214,196,.9)'); base.addColorStop(0.75, 'rgba(232,190,174,.86)'); base.addColorStop(1, 'rgba(212,158,148,.84)');
    g.fillStyle = base; g.beginPath(); g.arc(R, R, R, 0, 7); g.fill();
    const n = Math.min(5200, Math.round(px * 5));
    for (let i = 0; i < n; i++) {
      const a = rng() * 6.2832, d = Math.sqrt(rng()) * R * 0.985, s = (0.5 + rng() * rng() * 2) * px / 640;
      g.fillStyle = rng() < 0.62 ? `rgba(255,240,228,${0.16 + rng() * 0.34})` : `rgba(142,50,58,${0.07 + rng() * 0.15})`;
      g.beginPath(); g.arc(R + Math.cos(a) * d, R + Math.sin(a) * d, s, 0, 7); g.fill();
    }
    lawnCache = {}; return (lawnCache[px] = c);
  }
  /* items: [{code,color,label,level(0..1),miss,done}] */
  function mount(host, items, opts) {
    opts = opts || {};
    const pos = opts.one ? [[0, 0, 0]] : opts.small ? LAYOUT10 : LAYOUT52, diskR = opts.one ? 0.23 : opts.small ? 0.18 : 0.083;
    host.classList.add('plate');
    host.innerHTML = '<canvas aria-hidden="true"></canvas><div class="disks"></div><span class="glass" aria-hidden="true"></span>';
    const cv = host.firstChild, g = cv.getContext('2d'), box = host.children[1];
    const btns = items.map((it, i) => {
      const b = document.createElement(opts.onPick ? 'button' : 'span');
      if (opts.onPick) { b.type = 'button'; b.tabIndex = i ? -1 : 0; b.setAttribute('aria-label', it.label); b.onclick = () => opts.onPick(i); }
      b.className = 'disk pd' + (it.done ? ' done' : '') + (it.miss ? ' miss' : '');
      b.style.cssText = `--c:${it.color};left:${50 + pos[i][0] * 50}%;top:${50 + pos[i][1] * 50}%;--i:${i}`;
      b.textContent = it.code; box.appendChild(b); return b;
    });
    if (opts.onPick) {
      box.setAttribute('role', 'group'); box.setAttribute('aria-label', opts.label || 'Drugs on the plate. Use the arrow keys to move.');
      box.onkeydown = (e) => {
        const i = btns.indexOf(document.activeElement), step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
        if (i < 0 || (!step && e.key !== 'Home' && e.key !== 'End')) return;
        e.preventDefault();
        const j = e.key === 'Home' ? 0 : e.key === 'End' ? btns.length - 1 : (i + step + btns.length) % btns.length;
        btns[i].tabIndex = -1; btns[j].tabIndex = 0; btns[j].focus();
      };
    }
    let raf = 0, px = 0, layer = null, born = performance.now();
    const target = (it) => (it.miss ? 0 : diskR * (opts.small ? 1.5 + it.level * 1.05 : 1.3 + it.level * 0.95));
    const ease = (t) => 1 - Math.pow(1 - t, 3);
    function paint(now) {
      if (!cv.isConnected || !layer) return;
      const R = px / 2; let busy = false;
      const still = calm() || opts.still;
      g.clearRect(0, 0, px, px); g.save(); g.beginPath(); g.arc(R, R, R - 1, 0, 7); g.clip();
      const agar = g.createRadialGradient(R * 0.75, R * 0.6, R * 0.1, R, R, R * 1.05);
      agar.addColorStop(0, '#d4233f'); agar.addColorStop(0.6, '#a81430'); agar.addColorStop(1, '#6d0a1b');
      g.fillStyle = agar; g.fillRect(0, 0, px, px);
      const l = layer.getContext('2d');
      l.globalCompositeOperation = 'source-over'; l.clearRect(0, 0, px, px); l.drawImage(lawn(px), 0, 0);
      const zs = items.map((it, i) => {
        const wait = still ? 0 : 160 + pos[i][2] * 130 + (i % 11) * 26, t = still ? 1 : Math.max(0, Math.min(1, (now - born - wait) / 950));
        if (t < 1) busy = true;
        return [R + pos[i][0] * R, R + pos[i][1] * R, target(it) * R * ease(t)];
      });
      l.globalCompositeOperation = 'destination-out';
      zs.forEach(([x, y, r]) => { if (r < 1) return; const z = l.createRadialGradient(x, y, r * 0.86, x, y, r); z.addColorStop(0, 'rgba(0,0,0,1)'); z.addColorStop(0.7, 'rgba(0,0,0,.95)'); z.addColorStop(1, 'rgba(0,0,0,0)'); l.fillStyle = z; l.beginPath(); l.arc(x, y, r, 0, 7); l.fill(); });
      zs.forEach(([x, y, r]) => { if (r < 1) return; const z = g.createRadialGradient(x, y, 0, x, y, r); z.addColorStop(0, 'rgba(255,96,84,.5)'); z.addColorStop(1, 'rgba(255,60,66,.22)'); g.fillStyle = z; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); });
      g.drawImage(layer, 0, 0);
      const edge = g.createRadialGradient(R, R, R * 0.86, R, R, R); edge.addColorStop(0, 'rgba(60,0,12,0)'); edge.addColorStop(1, 'rgba(60,0,12,.5)');
      g.fillStyle = edge; g.fillRect(0, 0, px, px); g.restore();
      if (busy) raf = requestAnimationFrame(paint);
    }
    function size() {
      const w = Math.round(host.clientWidth * Math.min(2, devicePixelRatio || 1)); if (w < 24 || w === px) return;
      px = cv.width = cv.height = w; layer = document.createElement('canvas'); layer.width = layer.height = w;
      cancelAnimationFrame(raf); raf = requestAnimationFrame(paint);
    }
    const ro = new ResizeObserver(size); ro.observe(host); size();
  }
  root.CZPlate = { mount, calm };
})(globalThis);

/* Microbes drawn from their real shape and stain: violet gram-positive cocci,
   pink gram-negative rods, and so on. Resistant strains wear a dashed coat. */
(function (root) {
  'use strict';
  const cell = (s, i) => `<g class="cell" style="--i:${i}">${s}</g>`;
  const ball = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" class="b"/><circle cx="${x - r * 0.32}" cy="${y - r * 0.34}" r="${r * 0.28}" class="h"/>`;
  const rod = (x, y, w, h, a) => `<g transform="rotate(${a} ${x} ${y})"><rect x="${x - w / 2}" y="${y - h / 2}" width="${w}" height="${h}" rx="${h / 2}" class="b"/><rect x="${x - w / 2 + h * 0.3}" y="${y - h * 0.3}" width="${w * 0.5}" height="${h * 0.2}" rx="${h * 0.1}" class="h"/></g>`;
  const line = (d, w) => `<path d="${d}" class="l" style="stroke-width:${w}"/>`;
  const ART = {
    chain: () => [[8, 30], [15.5, 24], [23.5, 20], [32, 21], [39.5, 26]].map((p, i) => cell(ball(p[0], p[1], 4.9), i)),
    diplo: () => [[14, 17, 20, 20], [28, 29, 34, 32]].map((p, i) => cell(`<g transform="rotate(28 ${(p[0] + p[2]) / 2} ${(p[1] + p[3]) / 2})">${ball(p[0], p[1] + 1, 5)}${ball(p[2] + 2, p[3] - 2, 5)}</g>`, i)),
    cluster: () => [[17, 16], [26, 14], [13, 25], [22, 24], [31, 22], [18, 33], [27.5, 32], [36, 30]].map((p, i) => cell(ball(p[0], p[1], 4.9), i)),
    rod: () => [cell(rod(17, 16, 18, 7.4, -24), 0), cell(rod(32, 25, 18, 7.4, 38), 1), cell(rod(16, 34, 18, 7.4, 8), 2)],
    flag: () => [cell(line('M31 20c3-4 5 1 8-2s4 0 5-2M31 24c3 0 4 4 8 2s4 1 6 1', 1.5) + rod(21, 21, 21, 8.6, 8), 0), cell(line('M12 35c-3 1-4-2-6 0s-2 0-3 1', 1.5) + rod(20, 36, 17, 7.4, -8), 1)],
    coccobac: () => [[14, 15, -20], [27, 13, 30], [35, 24, -50], [21, 26, 10], [12, 34, 60], [29, 36, -12]].map((p, i) => cell(rod(p[0], p[1], 9.6, 6.6, p[2]), i)),
    blob: () => [cell('<path class="b" d="M12 17c3-7 13-7 16-2 3 4-1 6 1 10s-4 8-9 6-11-6-8-14z"/><circle cx="19" cy="20" r="2.6" class="h"/>', 0), cell('<path class="b" d="M31 27c4-3 10 0 9 6s-7 7-11 4-2-7 2-10z"/><circle cx="34" cy="31" r="1.9" class="h"/>', 1), cell(ball(13, 38, 3.4), 2)],
    spiral: () => [cell(line('M7 15c3-6 6 6 9 0s6 6 9 0 6 6 9 0 5 5 7 1', 3), 0), cell(line('M9 33c3-6 6 6 9 0s6 6 9 0 6 6 9 0 3 3 4 1', 3), 1)],
    curve: () => [cell(line('M10 13c5-3 11 0 11 6', 5.6), 0), cell(line('M25 24c1-6 7-9 13-6', 5.6), 1), cell(line('M12 37c4 3 10 2 12-4', 5.6), 2), cell(line('M31 37c5 1 9-3 8-8', 5.6), 3)],
    spore: () => [[17, 16, -20], [32, 27, 34], [17, 36, 6]].map((p, i) => cell(`<g transform="rotate(${p[2]} ${p[0]} ${p[1]})"><rect x="${p[0] - 11}" y="${p[1] - 3}" width="17" height="6" rx="3" class="b"/><ellipse cx="${p[0] + 7}" cy="${p[1]}" rx="5.4" ry="4.6" class="b"/><ellipse cx="${p[0] + 7}" cy="${p[1]}" rx="3" ry="2.4" class="h o"/></g>`, i)),
    tricho: () => [cell(line('M22 15c-5-4-6-8-11-8M25 14c-1-5 2-8 0-11M29 15c3-4 7-4 9-8', 1.5) + '<path class="b" d="M16 22c0-7 18-8 18 0 0 8-6 11-8 20-3-8-10-12-10-20z"/><circle cx="25" cy="21" r="3" class="h o"/>' + line('M33 18c4 2 2 5 5 7s0 5 3 7', 1.7), 0)],
    branch: () => [cell(line('M7 38c8-3 10-10 17-14s11-10 16-15', 3.4), 0), cell(line('M17 30c5 1 8 6 14 6s6 4 9 4', 3.2), 1), cell(line('M24 24c-3-5-9-5-11-12', 3), 2), cell(line('M32 18c4 2 5 6 10 6', 2.8), 3)],
    beaded: () => [[17, 15, -18], [31, 23, 26], [16, 30, 12], [30, 38, -14]].map((p, i) => cell(`<g transform="rotate(${p[2]} ${p[0]} ${p[1]})"><rect x="${p[0] - 10}" y="${p[1] - 2.2}" width="20" height="4.4" rx="2.2" class="b"/>${[-6, -1, 4].map((x) => `<circle cx="${p[0] + x + 1}" cy="${p[1]}" r="1.3" class="h o"/>`).join('')}</g>`, i)),
    site: () => [cell('<path class="b" d="M29 9c8 0 12 7 11 15s-6 15-12 15c-5 0-4-5-6-8s-6-3-6-9c0-7 6-13 13-13z"/><path class="l h2" style="stroke-width:2.4" d="M22 24c4 0 6-3 6-7M22 24c4 1 6 4 6 8"/>', 0)]
  };
  function sprite(org, extra) {
    const coat = org.armor ? '<circle cx="24" cy="24" r="21.6" class="coat"/>' : '';
    return `<svg viewBox="0 0 48 48" class="bug ${org.stain} ${extra || ''}" aria-hidden="true" focusable="false">${coat}${ART[org.shape]().join('')}</svg>`;
  }
  // A microscope field: the same microbe scattered over a pale round slide.
  function scope(org, cls) {
    const at = [[50, 44, 1, 0], [18, 22, 0.62, 40], [79, 20, 0.56, -70], [22, 76, 0.58, 110], [77, 76, 0.66, 20]];
    return `<span class="scope ${cls || ''}" aria-hidden="true">${at.map((p, i) => `<i style="left:${p[0]}%;top:${p[1]}%;--s:${p[2]};--r:${p[3]}deg;--d:${i}">${sprite(org)}</i>`).join('')}</span>`;
  }
  root.CZSprites = { sprite, scope };
})(globalThis);

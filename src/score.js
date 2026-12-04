/* ───────────── scoring ───────────── */
const HEART = (() => {            // heart with its point toward the far side of the cup, as it lands while pouring
  const pts = []; for (let i = 0; i < 160; i++) { const t = i / 160 * Math.PI * 2, s = Math.sin(t);
    pts.push([16 * s * s * s / 17, (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 17]); }
  const N = 128, K = 46, OY = 6.5, cv = document.createElement('canvas'); cv.width = cv.height = N;
  const c = cv.getContext('2d'); c.beginPath(); pts.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](N / 2 + K * p[0], N / 2 + OY + K * p[1])); c.fill();
  const im = c.getImageData(0, 0, N, N).data, m = new Uint8Array(N * N); let area = 0, cy = 0;
  for (let i = 0; i < N * N; i++) if (im[i * 4 + 3] > 127) { m[i] = 1; area++; cy += (i / N | 0); }
  return { pts, m, N, K, OY, area: area / (K * K), cy: (cy / area - N / 2 - OY) / K };
})();

function analyse() {
  const n = 72, q = ND / n, W = new Uint8Array(n * n), M = new Uint8Array(n * n);
  let cup = 0, wa = 0, mx = 0, my = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = (i + .5) / n, y = (j + .5) / n; if (Math.hypot(x - CX, y - CY) > CR - .01) continue;
    M[j * n + i] = 1; cup++;
    let s = 0; for (let b = 0; b < q; b++) for (let a = 0; a < q; a++) s += D[(j * q + b) * ND + i * q + a];
    if (s / (q * q) > .5) { W[j * n + i] = 1; wa++; mx += x; my += y; }
  }
  const cover = wa / cup;
  if (wa < 12) return { n, W, cover, empty: true };
  mx /= wa; my /= wa;
  // left/right symmetry about the pattern's own axis
  let inter = 0, uni = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const a = W[j * n + i], mi = Math.round(2 * mx * n - 1 - i), b = mi >= 0 && mi < n ? W[j * n + mi] : 0;
    if (a && b) inter++; if (a || b) uni++;
  }
  const sym = inter / uni;
  // heart template: best overlap over a small search of size and position
  let iou = 0;
  const k0 = Math.sqrt(wa / (n * n) / HEART.area);
  for (let ks = .8; ks <= 1.21; ks += .1) for (let oy = -.06; oy <= .061; oy += .03) for (let ox = -.03; ox <= .031; ox += .03) {
    const k = k0 * ks, ccx = mx + ox, ccy = my - HEART.cy * k + oy; let it = 0, un = 0;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      if (!M[j * n + i]) continue;
      const hx = Math.round(HEART.N / 2 + HEART.K * ((i + .5) / n - ccx) / k), hy = Math.round(HEART.N / 2 + HEART.OY + HEART.K * ((j + .5) / n - ccy) / k);
      const t = hx >= 0 && hy >= 0 && hx < HEART.N && hy < HEART.N ? HEART.m[hy * HEART.N + hx] : 0, w = W[j * n + i];
      if (t && w) it++; if (t || w) un++;
    }
    if (it / un > iou) iou = it / un;
  }
  // rosetta layers: bands of foam crossed on the way down either side of the stem
  let layers = 0;
  for (const off of [-.07, .07, -.12, .12]) {
    const i = Math.round((mx + off) * n - .5); let runs = 0, prev = 0;
    for (let j = 0; j < n; j++) { const w = i >= 0 && i < n ? W[j * n + i] : 0; if (w && !prev) runs++; prev = w; }
    layers += runs / 4;
  }
  // heart features, measured directly: the cleft on the jug side (how far the middle sits below the two lobes) and the taper
  // to a point on the far side (how narrow the pattern is near its far end), both relative to the pattern's own size
  let j0 = n, j1 = -1, wmax = 0; const wid = new Int16Array(n), top = new Int16Array(n).fill(-1);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (W[j * n + i]) { wid[j]++; if (j < j0) j0 = j; if (j > j1) j1 = j; if (j > top[i]) top[i] = j; }
  for (let j = j0; j <= j1; j++) if (wid[j] > wmax) wmax = wid[j];
  const hgt = j1 - j0 + 1, ia = Math.round(mx * n - .5); let tl = -1, tr = -1, ta = -1;
  ta = n; for (let i = 0; i < n; i++) { if (i < ia - 4) tl = Math.max(tl, top[i]); else if (i > ia + 4) tr = Math.max(tr, top[i]); else if (top[i] >= 0) ta = Math.min(ta, top[i]); }
  const cleft = tl < 0 || tr < 0 || ta === n ? 0 : (Math.min(tl, tr) - ta) / hgt;
  let wp = 0, np = 0; for (let j = j0 + Math.round(.08 * hgt); j <= j0 + Math.round(.2 * hgt); j++) { wp += wid[j]; np++; }
  const taper = np ? wp / np / wmax : 1;
  // outline symmetry: how evenly the pattern reaches out either side of its own axis, row by row (fine layers do not count against it)
  let smin = 0, smax = 0;
  for (let j = j0; j <= j1; j++) { let a0 = -1, a1 = -1; for (let i = 0; i < n; i++) if (W[j * n + i]) { if (a0 < 0) a0 = i; a1 = i; }
    if (a0 < 0) continue; const l = Math.max(0, mx * n - a0), r = Math.max(0, a1 + 1 - mx * n); smin += Math.min(l, r); smax += Math.max(l, r); }
  const symO = smax ? smin / smax : 0;
  return { n, W, cover, sym, symO, iou, layers, cleft, taper, off: Math.hypot(mx - CX, my - CY) / CR };
}
const band = (v, lo0, lo1, hi1, hi0) => v < lo1 ? clamp((v - lo0) / (lo1 - lo0), 0, 1) : v > hi1 ? clamp((hi0 - v) / (hi0 - hi1), 0, 1) : 1;
function scorePour(p) {
  const a = analyse();
  if (a.empty) return { total: 0, rows: [['No foam on the surface', 0, 100]], a };
  const sym = p === 'rosetta' ? clamp((a.symO - .5) / .38, 0, 1) : clamp((a.sym - .5) / .42, 0, 1), cen = clamp(1 - a.off / .4, 0, 1);
  let rows;
  if (p === 'heart') rows = [['Shape vs heart', clamp((a.iou - .72) / .14, 0, 1), 35], ['Cleft between the lobes', clamp(a.cleft / .16, 0, 1), 12], ['Drawn to a point', clamp((.72 - a.taper) / .3, 0, 1), 12],
    ['Symmetry', sym, 18], ['Foam coverage', band(a.cover, .06, .2, .45, .7), 10], ['Centred in cup', cen, 13]];
  else if (p === 'rosetta') rows = [['Layers (' + a.layers.toFixed(1) + ' crossed)', clamp((a.layers - 1.5) / 3.5, 0, 1), 40], ['Symmetry', sym, 30], ['Foam coverage', band(a.cover, .06, .18, .45, .7), 15], ['Centred in cup', cen, 15]];
  else rows = [['Symmetry', sym, 45], ['Foam coverage', band(a.cover, .05, .15, .5, .75), 30], ['Centred in cup', cen, 25]];
  rows = rows.map(r => [r[0], Math.round(r[1] * r[2]), r[2]]);
  return { total: rows.reduce((s, r) => s + r[1], 0), rows, a };
}

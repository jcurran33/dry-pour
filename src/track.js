/* ───────────── where the phone is, from what its back camera sees ─────────────
   While you pour, the back of the phone faces the bench (or floor) under it. That surface does not move, so how its picture moves
   says how the phone moved. The tracker follows a hundred or so small patches of the picture from frame to frame. Using the phone's
   measured orientation, each patch is turned into a direction from the camera and then into the spot where that direction meets a
   level surface below, in units of the camera's height. For a surface that stays put, those spots can only change in two ways:
   slide together (the phone moved sideways or forward) or spread and shrink about the point under the camera (it moved down or up).
   Fitting that to all the patches gives the phone's movement in three directions as a fraction of its starting height.
   Patches that disagree with the rest (things standing up off the surface, anything moving) are dropped. */
const TK = { f: 0, prev: null, pts: [], map: false, z: [1, 0], b: [0, 0], Z0: [1, 0], B0: [0, 0], A: 1, Bt: [0, 0], rot: 0, n: 0, rms: 0, frames: 0, maps: 0, ang: 0, zl: null, bl: null, ko: null, kn: 0, kz: null, kb: null, J: [0, 0, 0, 0, 0, 0, 0], Jn: 0, fk0: 0, scr: 0, off: 0, Ja: [0, 0, 0, 0], Jan: 0, Jl: [0, 0, 0, 0, 0], Jln: 0, lateFit: null, alt: null, palt: null, po: null, swap: false, blk: [], mf: 0, tn: 1, prov: 0 };
function tkReset() { TK.prev = null; TK.pts = []; TK.map = false; TK.z = [1, 0]; TK.b = [0, 0]; TK.Z0 = [1, 0]; TK.B0 = [0, 0]; TK.A = 1; TK.Bt = [0, 0]; TK.rot = 0; TK.n = 0; TK.frames = 0; TK.maps = 0; TK.zl = TK.bl = null; TK.ko = null; TK.po = null; TK.swap = false; TK.blk = []; TK.prov = 0; TK.mf = 0; }
function tkPyr(g, w, h) {
  const L = [{ d: g, w, h }];
  for (let k = 0; k < 2; k++) {
    const a = L[k], w2 = a.w >> 1, h2 = a.h >> 1, d = new Float32Array(w2 * h2), s = a.d, aw = a.w;
    for (let y = 0; y < h2; y++) for (let x = 0, i = 2 * y * aw; x < w2; x++, i += 2) d[y * w2 + x] = (s[i] + s[i + 1] + s[i + aw] + s[i + aw + 1]) * .25;
    L.push({ d, w: w2, h: h2 });
  }
  return L;
}
const tkS = new Float32Array(121), tkT = new Float32Array(81), tkIX = new Float32Array(81), tkIY = new Float32Array(81);
// follow one patch from the last picture to this one, coarse to fine, starting the search g0 pixels from where it was; returns its
// new place and how well it still matches
function tkLK(P0, P1, x, y, g0x, g0y) {
  let gx = g0x / 4, gy = g0y / 4, err = 99;
  for (let L = 2; L >= 0; L--) {
    const a = P0[L], c = P1[L], s = 1 / (1 << L), px = x * s, py = y * s, aw = a.w, ad = a.d, cw = c.w, cd = c.d;
    if (px < 7 || py < 7 || px > aw - 8 || py > a.h - 8) { if (!L) return null; gx *= 2; gy *= 2; continue; }
    { const x0 = Math.floor(px), y0 = Math.floor(py), fx = px - x0, fy = py - y0, w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy), w01 = (1 - fx) * fy, w11 = fx * fy;
      for (let j = 0, k = 0; j < 11; j++) for (let i = 0, q = (y0 + j - 5) * aw + x0 - 5; i < 11; i++, q++, k++) tkS[k] = ad[q] * w00 + ad[q + 1] * w10 + ad[q + aw] * w01 + ad[q + aw + 1] * w11; }
    let hxx = 0, hxy = 0, hyy = 0, sx = 0, sy = 0, st = 0;
    for (let j = 0, k = 0; j < 9; j++) for (let i = 0; i < 9; i++, k++) { const q = (j + 1) * 11 + i + 1, ix = (tkS[q + 1] - tkS[q - 1]) * .5, iy = (tkS[q + 11] - tkS[q - 11]) * .5;
      tkT[k] = tkS[q]; tkIX[k] = ix; tkIY[k] = iy; hxx += ix * ix; hxy += ix * iy; hyy += iy * iy; sx += ix; sy += iy; st += tkS[q]; }
    hxx -= sx * sx / 81; hxy -= sx * sy / 81; hyy -= sy * sy / 81;                      // brightness may change between pictures, so only the pattern is matched
    const det = hxx * hyy - hxy * hxy;
    if (det < 1 || det < 1e-4 * (hxx + hyy) * (hxx + hyy)) { if (!L) return null; gx *= 2; gy *= 2; continue; }
    for (let it = 0; it < 8; it++) {
      const qx = px + gx, qy = py + gy;
      if (qx < 5 || qy < 5 || qx > cw - 6 || qy > c.h - 6) return null;
      const x0 = Math.floor(qx), y0 = Math.floor(qy), fx = qx - x0, fy = qy - y0, w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy), w01 = (1 - fx) * fy, w11 = fx * fy;
      let ex = 0, ey = 0, se = 0, ae = 0;
      for (let j = 0, k = 0; j < 9; j++) for (let i = 0, q = (y0 + j - 4) * cw + x0 - 4; i < 9; i++, q++, k++) {
        const e = cd[q] * w00 + cd[q + 1] * w10 + cd[q + cw] * w01 + cd[q + cw + 1] * w11 - tkT[k]; ex += e * tkIX[k]; ey += e * tkIY[k]; se += e; }
      const me = se / 81; ex -= me * sx; ey -= me * sy;
      const ux = (hyy * ex - hxy * ey) / det, uy = (hxx * ey - hxy * ex) / det; gx -= ux; gy -= uy;
      if (!L) { for (let j = 0, k = 0; j < 9; j++) for (let i = 0, q = (y0 + j - 4) * cw + x0 - 4; i < 9; i++, q++, k++) ae += Math.abs(cd[q] * w00 + cd[q + 1] * w10 + cd[q + cw] * w01 + cd[q + cw + 1] * w11 - tkT[k] - me); err = ae / 81; }
      if (ux * ux + uy * uy < .0009) break;
    }
    if (L) { gx *= 2; gy *= 2; }
  }
  return [x + gx, y + gy, err];
}
// find fresh patches worth following (corners: detail in two directions) in the parts of the picture that have none
function tkDetect(P, pts, max) {
  const a = P[1], w = a.w, h = a.h, d = a.d, cs = 10, cw = Math.ceil(w / cs), ch = Math.ceil(h / cs), occ = new Uint8Array(cw * ch), W1 = w + 1;
  for (const p of pts) { const i = Math.min(cw - 1, p.x / 2 / cs | 0), j = Math.min(ch - 1, p.y / 2 / cs | 0); if (i >= 0 && j >= 0) occ[j * cw + i] = 1; }
  TK.blk = TK.blk.filter(k => k[2] > TK.frames);            // places where something that was not on the surface was just thrown out: leave them alone for a moment
  for (const k of TK.blk) { const i = Math.min(cw - 1, k[0] / 2 / cs | 0), j = Math.min(ch - 1, k[1] / 2 / cs | 0); if (i >= 0 && j >= 0) occ[j * cw + i] = 1; }
  const ixx = new Float64Array(W1 * (h + 1)), ixy = new Float64Array(W1 * (h + 1)), iyy = new Float64Array(W1 * (h + 1));
  for (let y = 0; y < h; y++) { let rxx = 0, rxy = 0, ryy = 0;
    for (let x = 0; x < w; x++) { let gx = 0, gy = 0; if (x > 0 && y > 0 && x < w - 1 && y < h - 1) { const q = y * w + x; gx = (d[q + 1] - d[q - 1]) * .5; gy = (d[q + w] - d[q - w]) * .5; }
      rxx += gx * gx; rxy += gx * gy; ryy += gy * gy; const k = (y + 1) * W1 + x + 1; ixx[k] = ixx[k - W1] + rxx; ixy[k] = ixy[k - W1] + rxy; iyy[k] = iyy[k - W1] + ryy; } }
  const box = (I, x, y) => I[(y + 3) * W1 + x + 3] - I[(y - 2) * W1 + x + 3] - I[(y + 3) * W1 + x - 2] + I[(y - 2) * W1 + x - 2];
  const best = new Float32Array(cw * ch), bx = new Int16Array(cw * ch), by = new Int16Array(cw * ch); let top = 0;
  for (let y = 5; y < h - 5; y++) for (let x = 5; x < w - 5; x++) {
    const c = (y / cs | 0) * cw + (x / cs | 0); if (occ[c]) continue;
    const sxx = box(ixx, x, y), syy = box(iyy, x, y), sxy = box(ixy, x, y), m = (sxx + syy) / 2 - Math.sqrt((sxx - syy) * (sxx - syy) / 4 + sxy * sxy);
    if (m > best[c]) { best[c] = m; bx[c] = x; by[c] = y; if (m > top) top = m; }
  }
  const thr = Math.max(60, .02 * top), add = [];
  for (let c = 0; c < cw * ch; c++) if (best[c] > thr) add.push(c);
  add.sort((p, q) => best[q] - best[p]);
  for (const c of add) { if (pts.length >= max) break; pts.push({ x: bx[c] * 2 + 1, y: by[c] * 2 + 1, q: null, n: null, wt: 0, bad: 0, kx: null, ky: null, t: false, z0: 1, b0: null }); }
}
// picture directions (right, up) to the phone's own (toward its right edge, toward its top edge) and back, for a picture that arrives
// turned by a quarter turns
const tkDir = (a, sx, sy) => a === 90 ? [sy, -sx] : a === 270 ? [-sy, sx] : a === 180 ? [-sx, -sy] : [sx, sy];
const tkScr = (a, dx, dy) => a === 90 ? [-dy, dx] : a === 270 ? [dy, -dx] : a === 180 ? [-dx, -dy] : [dx, dy];
/* Which way up do the pictures arrive? Browsers turn the camera's picture to suit the screen, and not all in the same way. It can be
   checked: when the phone turns, the gyroscope says exactly how everything in the picture should shift. That shift is predicted for
   each of the four possible ways up and compared with how the patches really moved. The way that keeps predicting best is the truth. */
function tkTurnReset() { TK.off = 0; TK.Ja = [0, 0, 0, 0]; TK.Jan = 0; TK.scr = 0; TK.ang = 0; TK.Jl = [0, 0, 0, 0, 0]; TK.Jln = 0; TK.lateFit = null; TK.alt = TK.palt = null; }
function tkVote(x0, y0, x1, y1, po, o, f, cx, cy) {
  const sx = (x0 - cx) / f, sy = -(y0 - cy) / f;
  for (let k = 0; k < 4; k++) { const a = (TK.scr + 90 * k) % 360, d = tkDir(a, sx, sy);
    const w0 = po.X[0] * d[0] + po.Y[0] * d[1] - po.Zc[0], w1 = po.X[1] * d[0] + po.Y[1] * d[1] - po.Zc[1], w2 = po.X[2] * d[0] + po.Y[2] * d[1] - po.Zc[2];
    const ez = -(w0 * o.Zc[0] + w1 * o.Zc[1] + w2 * o.Zc[2]); let e2 = 400;
    if (ez > .1) { const s = tkScr(a, (w0 * o.X[0] + w1 * o.X[1] + w2 * o.X[2]) / ez, (w0 * o.Y[0] + w1 * o.Y[1] + w2 * o.Y[2]) / ez), ux = cx + s[0] * f - x1, uy = cy - s[1] * f - y1; e2 = Math.min(400, ux * ux + uy * uy); }
    TK.Ja[k] += e2; }
  TK.Jan++;
}
/* How old are the pictures? The same test answers it. If a picture is matched to the way the phone was pointing a few hundredths
   of a second too early or too late, the predicted shift is wrong whenever the phone is speeding up or slowing its turn. So the
   prediction is also made for a few other ages, the misfit of each is added up, and the age the pictures are taken to have is
   moved towards the one that fits best. (On an iPhone the browser's own figure turned out to be when the frame arrived, not when
   it was taken.) */
const TLATE = [-.09, -.06, -.03, 0, .03];
function tkLate(x0, y0, x1, y1, f, cx, cy) {
  const sx = (x0 - cx) / f, sy = -(y0 - cy) / f, a = TK.ang, d = tkDir(a, sx, sy);
  for (let k = 0; k < TLATE.length; k++) { const po = TK.palt[k], o = TK.alt[k];
    const w0 = po.X[0] * d[0] + po.Y[0] * d[1] - po.Zc[0], w1 = po.X[1] * d[0] + po.Y[1] * d[1] - po.Zc[1], w2 = po.X[2] * d[0] + po.Y[2] * d[1] - po.Zc[2];
    const ez = -(w0 * o.Zc[0] + w1 * o.Zc[1] + w2 * o.Zc[2]); let e2 = 100;
    if (ez > .1) { const s = tkScr(a, (w0 * o.X[0] + w1 * o.X[1] + w2 * o.X[2]) / ez, (w0 * o.Y[0] + w1 * o.Y[1] + w2 * o.Y[2]) / ez), ux = cx + s[0] * f - x1, uy = cy - s[1] * f - y1; e2 = Math.min(100, ux * ux + uy * uy); }
    TK.Jl[k] += e2; }
  TK.Jln++;
}
function tkLateFit() {
  if (TK.Jln < 2000 || fus.xA) return;
  const J = TK.Jl; let m = 0; for (let k = 1; k < J.length; k++) if (J[k] < J[m]) m = k;
  let d = TLATE[m]; if (m > 0 && m < J.length - 1) { const a = J[m - 1], b = J[m], c = J[m + 1], cv = a - 2 * b + c; if (cv > 1e-9) d += .03 * .5 * (a - c) / cv; }
  TK.lateFit = J.map(v => Math.round(v / TK.Jln * 100) / 100);
  // Only act on a clear answer: at least 25 ms away, and fitting 1% better than the present age. In simulation the tracking is no worse for being
  // 30 ms out either way and this measure reads about 12 ms long, so smaller differences are left alone. camSight decides when the change is taken up.
  if (Math.abs(d) >= .025 && J[m] < J[3] * .99) { cam.lateT = clamp((cam.lateT || 0) - (m > 0 && m < J.length - 1 ? .7 : 1) * d, -.07, .2); cam.lateN = (cam.lateN || 0) + 1; }
  TK.Jl = TLATE.map(() => 0); TK.Jln = 0;
}
function tkTurn() {
  if (TK.Jan < 300) return;
  let m = 0; for (let k = 1; k < 4; k++) if (TK.Ja[k] < TK.Ja[m]) m = k;
  const cur = TK.off / 90;
  if (m !== cur && TK.Ja[m] < .5 * TK.Ja[cur]) { TK.off = m * 90; TK.ang = (TK.scr + TK.off) % 360; TK.swap = true; }
  if (TK.Jan > 3000) { for (let k = 0; k < 4; k++) TK.Ja[k] *= .5; TK.Jan *= .5; }
}
// where in the picture a spot on the surface shows up (the reverse of the step in tkFrame that turns patches into spots)
function tkPix(o, n0, n1, f, cx, cy) {
  const dz = -(o.Zc[0] * n0 + o.Zc[1] * n1 - o.Zc[2]); if (dz < .05) return null;
  const s = tkScr(TK.ang, (o.X[0] * n0 + o.X[1] * n1 - o.X[2]) / dz, (o.Y[0] * n0 + o.Y[1] * n1 - o.Y[2]) / dz);
  return [cx + s[0] * f, cy - s[1] * f];
}
function tkKey(o) { TK.ko = o; TK.kn = TK.frames; TK.kz = TK.z.slice(); TK.kb = TK.b.slice(); for (const p of TK.pts) { p.kx = p.x; p.ky = p.y; } }
// after the surface was lost and found again: carry on from where the rest of the app worked out the phone had got to meanwhile
function tkAnchor(A, Bx, By) {
  const s = Math.max(.05, A) / (TK.A || 1); TK.Z0 = [TK.Z0[0] * s, TK.Z0[1] * s];
  TK.B0 = [Bx - (TK.Z0[0] * TK.b[0] - TK.Z0[1] * TK.b[1]), By - (TK.Z0[1] * TK.b[0] + TK.Z0[0] * TK.b[1])]; TK.A *= s; TK.Bt = [Bx, By];
}
// a place in the picture as a spot on a level surface one unit below the camera, for a lens of focal length f
function tkRay(x, y, o, f, cx, cy) {
  const d = tkDir(TK.ang, (x - cx) / f, -(y - cy) / f), dx = d[0], dy = d[1];
  const wx = o.X[0] * dx + o.Y[0] * dy - o.Zc[0], wy = o.X[1] * dx + o.Y[1] * dy - o.Zc[1], wz = o.X[2] * dx + o.Y[2] * dy - o.Zc[2], c = -wz / Math.hypot(wx, wy, wz);
  return c > .5 ? [-wx / wz, -wy / wz, c * c] : null;      // anything nearer the horizon is no use
}
/* How wide the lens sees differs from phone to phone, and the app is not told. It can be worked out: only with the right figure do
   the patches keep fitting a flat, still surface as the phone tips and drops. Every so often the patches' places now are compared
   with their places a third of a second ago under seven candidate figures, and the misfit of each is added up. The best one is used.
   On a real phone the tally is kept between visits, so this is learned once. */
const TKC = [-.18, -.12, -.06, 0, .06, .12, .18];
function tkCalLoad() { tkCalReset(); try { const d = JSON.parse(localStorage.getItem('drypour.lens3') || 'null'); if (d && d.J && d.J.length === 7 && d.fk > .5 && d.fk < 1) { TK.J = d.J; TK.Jn = d.Jn; CAMK.fk = d.fk; } } catch (e) {} }
function tkCalSave() { try { localStorage.setItem('drypour.lens3', JSON.stringify({ J: TK.J.map(v => Math.round(v)), Jn: Math.round(TK.Jn), fk: Math.round(CAMK.fk * 1e4) / 1e4 })); } catch (e) {} }
function tkCalReset() { TK.J = [0, 0, 0, 0, 0, 0, 0]; TK.Jn = 0; TK.fk0 = CAMK.fk0; CAMK.fk = CAMK.fk0; TK.ko = null; }
function tkCal(o, w, h) {
  // (every candidate is judged on the same patches: those in usable view under all seven. Otherwise a figure that pushes the awkward
  // far-off patches out of view would look better only because it was marked on fewer of them.)
  const cx = w / 2, cy = h / 2, L = Math.max(w, h), pts = TK.pts.filter(p => { if (p.kx == null || !(p.w > 0)) return false;
    for (let k = 0; k < 7; k++) { const f = TK.fk0 * (1 + TKC[k]) * L; if (!tkRay(p.kx, p.ky, TK.ko, f, cx, cy) || !tkRay(p.x, p.y, o, f, cx, cy)) return false; } return true; });
  if (pts.length < 20) return false;
  const J = []; let used = 0;
  for (let k = 0; k < 7; k++) { const f = TK.fk0 * (1 + TKC[k]) * L, A = []; let sw = 0, ax = 0, ay = 0, bx = 0, by = 0;
    for (const p of pts) { const u = tkRay(p.kx, p.ky, TK.ko, f, cx, cy), v = tkRay(p.x, p.y, o, f, cx, cy); if (!u || !v) continue; const wt = u[2] * v[2]; A.push([u, v, wt]); sw += wt; ax += wt * v[0]; ay += wt * v[1]; bx += wt * u[0]; by += wt * u[1]; }
    if (A.length < 20) return false; ax /= sw; ay /= sw; bx /= sw; by /= sw; let re = 0, im = 0, den = 0;
    for (const [u, v, wt] of A) { const px = v[0] - ax, py = v[1] - ay, qx = u[0] - bx, qy = u[1] - by; re += wt * (qx * px + qy * py); im += wt * (qy * px - qx * py); den += wt * (px * px + py * py); }
    if (den < 1e-9) return false; const zr = re / den, zi = im / den, zm = Math.hypot(zr, zi); let ss = 0;
    for (const [u, v, wt] of A) { const px = v[0] - ax, py = v[1] - ay, rx = u[0] - bx - (zr * px - zi * py), ry = u[1] - by - (zi * px + zr * py), r2 = (rx * rx + ry * ry) * f * f * u[2] * u[2]; ss += Math.min(r2, 16); }
    J.push(ss); used = A.length; }
  for (let k = 0; k < 7; k++) TK.J[k] += J[k]; TK.Jn += used;
  if (TK.Jn > 30000) { for (let k = 0; k < 7; k++) TK.J[k] *= .5; TK.Jn *= .5; }
  if (TK.Jn < 250) return false;
  let m = 0; for (let k = 1; k < 7; k++) if (TK.J[k] < TK.J[m]) m = k;
  let off = TKC[m]; if (m > 0 && m < 6) { const a = TK.J[m - 1], b = TK.J[m], c = TK.J[m + 1], cv = a - 2 * b + c; if (cv > 1e-9) off += .06 * .5 * (a - c) / cv; }
  const fk = TK.fk0 * (1 + off), was = CAMK.fk; CAMK.fk += (fk - CAMK.fk) * .5;
  return Math.abs(CAMK.fk / was - 1) > .003;
}
// let go of the surface: start again from here when it is next seen, carrying on from the last known position
function tkLose() {
  TK.Z0 = [TK.Z0[0] * TK.z[0] - TK.Z0[1] * TK.z[1], TK.Z0[1] * TK.z[0] + TK.Z0[0] * TK.z[1]]; TK.B0 = TK.Bt.slice(); TK.z = [1, 0]; TK.b = [0, 0]; TK.map = false; TK.prov = 0; TK.n = 0; TK.ko = null; TK.zl = TK.bl = null;
  for (const p of TK.pts) { p.q = null; p.bad = 0; p.t = false; }
}
// one picture: g = brightness of each pixel, o = the phone's orientation when it was taken. Returns true while the surface is being followed.
function tkFrame(g, w, h, o) {
  if (TK.swap) { tkReset(); tkCalReset(); }                  // the pictures turned out to arrive another way up: start afresh with that
  const f = TK.f = CAMK.fk * Math.max(w, h), cx = w / 2, cy = h / 2, P = tkPyr(g, w, h); TK.frames++;
  TK.tn = 1;
  if (TK.prev && TK.prev[0].w === w && TK.prev[0].h === h) {
    // Where should each patch be now? The phone's turning is known exactly from its sensors, and its travel is assumed to carry on as
    // in the last frame. Starting the search there is what keeps hold of the surface through a fast drop or a quick tip of the jug.
    const keep = [], z0 = TK.map ? TK.z : [1, 0], b0 = TK.map ? TK.b : [0, 0], go = TK.map && TK.zl;
    const z1 = go ? [2 * z0[0] - TK.zl[0], 2 * z0[1] - TK.zl[1]] : z0, b1 = go ? [2 * b0[0] - TK.bl[0], 2 * b0[1] - TK.bl[1]] : b0, m1 = z1[0] * z1[0] + z1[1] * z1[1] || 1;
    // how far the phone turned since the last picture: between about half a degree and four is a clean test of which way up pictures arrive
    const po = TK.po, tn = TK.tn = po ? Math.max(1 - (o.Zc[0] * po.Zc[0] + o.Zc[1] * po.Zc[1] + o.Zc[2] * po.Zc[2]), 1 - (o.Y[0] * po.Y[0] + o.Y[1] * po.Y[1] + o.Y[2] * po.Y[2])) : 0, vote = tn > 5.5e-5 && tn < 2.5e-3; let nvt = 0;
    for (const p of TK.pts) {
      let g0x = 0, g0y = 0; const x0 = p.x, y0 = p.y;
      if (p.n) { const qx = z0[0] * p.n[0] - z0[1] * p.n[1] + b0[0] - b1[0], qy = z0[1] * p.n[0] + z0[0] * p.n[1] + b0[1] - b1[1], e = tkPix(o, (qx * z1[0] + qy * z1[1]) / m1, (qy * z1[0] - qx * z1[1]) / m1, f, cx, cy);
        if (e) { g0x = Math.max(-48, Math.min(48, e[0] - p.x)); g0y = Math.max(-48, Math.min(48, e[1] - p.y)); } }
      const r = tkLK(TK.prev, P, p.x, p.y, g0x, g0y); if (r && r[2] < 16 && r[0] > 8 && r[1] > 8 && r[0] < w - 9 && r[1] < h - 9) { p.x = r[0]; p.y = r[1]; keep.push(p); if (vote && nvt < 40) { nvt++; tkVote(x0, y0, r[0], r[1], po, o, f, cx, cy); if (TK.alt && TK.palt) tkLate(x0, y0, r[0], r[1], f, cx, cy); } } }
    TK.pts = keep; if (nvt) { tkTurn(); tkLateFit(); }
  } else TK.pts = [];
  // each patch as a direction in the world, then as the spot where it meets a level surface one unit below the camera
  let nv = 0;
  for (const p of TK.pts) { const u = tkRay(p.x, p.y, o, f, cx, cy); if (u) { p.n = u; p.wt = u[2]; nv++; } else p.n = null; }
  // Tipped back to within 35 degrees of upright, the camera is looking across the room rather than down. What little of the surface
  // is still in view is far off and seen edge-on, which measures badly, so the camera lets go until the phone is tipped over again.
  if (TK.map && o.Zc[2] < CAMK.up) tkLose();
  if (!TK.map) {
    // The surface is only picked up while the camera looks down at what is under the phone (tipped forward 40 degrees or more).
    // Held upright it faces a wall or the room, and nothing there may be mistaken for the surface.
    // Even then only what is close to straight below (within 40 degrees) is believed at once: further out, a wall behind the bench
    // would be in the picture too, so everything out there starts on probation like any patch that turns up later.
    let nn = 0; for (const p of TK.pts) if (p.n && p.n[2] > CAMK.near) nn++;
    // If the phone is still swinging over fast at that moment, this first layout is provisional: a picture matched to an orientation a
    // hundredth of a second out lays the surface out slightly stretched. It is laid out afresh at the first moment the phone turns
    // slowly (see below), keeping the position the provisional one had reached.
    if (nn >= 12 && o.Zc[2] > CAMK.down) { TK.prov = TK.tn < 6e-5 ? 0 : 1; for (const p of TK.pts) { p.q = p.n ? p.n.slice() : null; p.t = !!p.n && p.n[2] > CAMK.near; p.bad = 0; p.z0 = 1; p.b0 = [0, 0]; } TK.mf = TK.frames; TK.z = [1, 0]; TK.b = [0, 0]; TK.zl = TK.bl = null; TK.map = true; TK.maps++; TK.n = nn; }
  } else {
    // start from where the phone was expected to be, and be forgiving at first: after a fast move every patch is some way off
    let z = TK.z, b = TK.b, n = 0, rs = 0, ok = true;
    if (TK.zl) { z = [2 * z[0] - TK.zl[0], 2 * z[1] - TK.zl[1]]; b = [2 * b[0] - TK.bl[0], 2 * b[1] - TK.bl[1]]; }
    for (let it = 0; it < 5; it++) { const cut = it === 0 ? 24 : it === 1 ? 10 : 4;
      let sw = 0, nx = 0, ny = 0, qx = 0, qy = 0; n = 0; rs = 0; const zm = Math.hypot(z[0], z[1]);
      for (const p of TK.pts) { if (!p.q || !p.n || !p.t) { p.w = 0; continue; }
        const rx = p.q[0] - (z[0] * p.n[0] - z[1] * p.n[1] + b[0]), ry = p.q[1] - (z[1] * p.n[0] + z[0] * p.n[1] + b[1]), r = Math.hypot(rx, ry) * f * p.wt / zm, u = r / cut;   // misfit in pixels
        p.r = r; p.w = u < 1 ? p.wt * (1 - u * u) * (1 - u * u) : 0; if (u < 1) { n++; rs += r * r; }
        sw += p.w; nx += p.w * p.n[0]; ny += p.w * p.n[1]; qx += p.w * p.q[0]; qy += p.w * p.q[1]; }
      if (n < 8 || sw <= 0) { ok = false; break; }
      nx /= sw; ny /= sw; qx /= sw; qy /= sw; let re = 0, im = 0, den = 0;
      for (const p of TK.pts) { if (!p.w) continue; const ax = p.n[0] - nx, ay = p.n[1] - ny, bx = p.q[0] - qx, by = p.q[1] - qy; re += p.w * (bx * ax + by * ay); im += p.w * (by * ax - bx * ay); den += p.w * (ax * ax + ay * ay); }
      if (den < 1e-6) { ok = false; break; }
      z = [re / den, im / den]; b = [qx - (z[0] * nx - z[1] * ny), qy - (z[1] * nx + z[0] * ny)];
    }
    TK.zl = ok ? TK.z : null; TK.bl = ok ? TK.b : null;
    if (!ok) tkLose();
    else {
      TK.z = z; TK.b = b; TK.n = n; TK.rms = Math.sqrt(rs / n);
      // A patch that comes into view later is not believed straight away. It is placed on the surface where it would be if it were
      // part of it, and watched. Once the phone has moved a little (a twentieth of its height) a patch that really is on the surface
      // is still where it was placed; something standing up off it, or a wall behind it, has slid away and is dropped.
      // (For the first half second after the surface is picked up everything in view is taken on trust, as the first patches were:
      // the phone is still being tipped over, and most of the surface has only just come into view.)
      const zm = Math.hypot(z[0], z[1]);
      if (TK.prov && (TK.tn < 6e-5 || ++TK.prov > 20)) {     // the provisional layout is replaced: every patch goes back on the surface where it is seen now
        for (const p of TK.pts) if (p.q) { p.q = p.n ? [z[0] * p.n[0] - z[1] * p.n[1] + b[0], z[1] * p.n[0] + z[0] * p.n[1] + b[1]] : null; p.z0 = zm; p.b0 = [b[0], b[1]]; }
        TK.prov = 0; TK.mf = TK.frames; TK.ko = null; }
      const keep = [], found = TK.frames - TK.mf < 15;
      for (const p of TK.pts) {
        if (p.n && !p.q) { p.q = [z[0] * p.n[0] - z[1] * p.n[1] + b[0], z[1] * p.n[0] + z[0] * p.n[1] + b[1]]; p.t = found && p.n[2] > CAMK.near; p.bad = 0; p.z0 = zm; p.b0 = [b[0], b[1]]; }
        else if (p.q && p.n && !p.t) {
          const r = Math.hypot(p.q[0] - (z[0] * p.n[0] - z[1] * p.n[1] + b[0]), p.q[1] - (z[1] * p.n[0] + z[0] * p.n[1] + b[1])) * f * p.wt / zm; p.r = r;
          if (r > 4) { TK.blk.push([p.x, p.y, TK.frames + 20]); continue; }
          if (r < 2 && (Math.hypot(b[0] - p.b0[0], b[1] - p.b0[1]) > .05 * zm || Math.abs(zm / p.z0 - 1) > .05)) { p.t = true; p.bad = 0; } }
        else if (p.q && p.n) { p.bad = p.r > 4 ? p.bad + 1 : 0; if (p.bad >= 3) { TK.blk.push([p.x, p.y, TK.frames + 20]); continue; } }
        keep.push(p); }
      TK.pts = keep;
      // lens check: compare with a frame from a moment ago once the phone has turned, dropped or travelled enough to tell lenses apart
      // (only between two moments when the phone is turning slowly: while it turns fast, a picture matched to an orientation a
      // hundredth of a second out would be blamed on the lens)
      if (TK.prov || TK.tn > 1.5e-4) { if (TK.ko && TK.frames - TK.kn > 45) TK.ko = null; }
      else if (!TK.ko || TK.frames - TK.kn > 45) tkKey(o);
      else if (TK.frames - TK.kn >= 8) {
        const dot = o.Zc[0] * TK.ko.Zc[0] + o.Zc[1] * TK.ko.Zc[1] + o.Zc[2] * TK.ko.Zc[2], zr = Math.hypot(z[0], z[1]) / Math.hypot(TK.kz[0], TK.kz[1]);
        // (a camera looking straight down learns nothing about its lens from being moved: the picture only slides and grows, whatever
        // the lens. Held like that it has to wait until the phone is tipped.)
        const slant = Math.min(o.Zc[2], TK.ko.Zc[2]) < .966;
        if (dot < .9976 || (slant && (Math.abs(zr - 1) > .08 || Math.hypot(b[0] - TK.kb[0], b[1] - TK.kb[1]) > .1 * Math.hypot(z[0], z[1])))) {
          if (tkCal(o, w, h)) { const f2 = CAMK.fk * Math.max(w, h); TK.f = f2;       // the lens figure moved: put every patch back on the surface with the new one
            for (const p of TK.pts) { const u = tkRay(p.x, p.y, o, f2, cx, cy); p.n = u; p.wt = u ? u[2] : 0; if (p.q) p.q = u ? [z[0] * u[0] - z[1] * u[1] + b[0], z[1] * u[0] + z[0] * u[1] + b[1]] : null; p.z0 = zm; p.b0 = [b[0], b[1]]; } }
          tkKey(o); }
      }
    }
  }
  const Zt = [TK.Z0[0] * TK.z[0] - TK.Z0[1] * TK.z[1], TK.Z0[1] * TK.z[0] + TK.Z0[0] * TK.z[1]];
  TK.A = Math.hypot(Zt[0], Zt[1]); TK.rot = Math.atan2(Zt[1], Zt[0]); TK.Bt = [TK.B0[0] + TK.Z0[0] * TK.b[0] - TK.Z0[1] * TK.b[1], TK.B0[1] + TK.Z0[1] * TK.b[0] + TK.Z0[0] * TK.b[1]];
  if (TK.frames % 3 === 1 || TK.pts.length < 50) tkDetect(P, TK.pts, 130);
  TK.prev = P; TK.po = o; TK.palt = TK.alt;
  return !TK.swap && TK.map && TK.n >= 8;
}

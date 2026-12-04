/* ───────────── fluid: MAC-grid stable fluids, top-down view of the cup surface ───────────── */
const NV = 96, ND = 288, H = 1 / NV, H2 = H * H, CX = .5, CY = .5, CR = .48, RIN = CR - .6 / ND;
const PRM = { S: .12, fwd: 6, dragSink: .7, dragFloat: .3, dragRate: 28, damp: 2, iters: 24, ks: .2, sref: .0015, rw0: .012, rw1: .02, dsig: .05, foldAmp: .016, foldBand: .7, pivot: .5, sinkPush: .25 };

const fluid = new Uint8Array(NV * NV);
let U = new Float32Array((NV + 1) * NV), U2 = new Float32Array((NV + 1) * NV);
let V = new Float32Array(NV * (NV + 1)), V2 = new Float32Array(NV * (NV + 1));
const P = new Float32Array(NV * NV), RHS = new Float32Array(NV * NV), SRC = new Float32Array(NV * NV);
const UC = new Float32Array(NV * NV), VC = new Float32Array(NV * NV);
let D = new Float32Array(ND * ND), D2 = new Float32Array(ND * ND);
let C = new Float32Array(ND * ND), C2 = new Float32Array(ND * ND);
let fluidList, uList, vList, dyeList, dyeX, dyeY, nbMask;

(function buildMasks() {
  const fl = [], ul = [], vl = [], dl = [];
  for (let j = 0; j < NV; j++) for (let i = 0; i < NV; i++) {
    const dx = (i + .5) * H - CX, dy = (j + .5) * H - CY;
    if (dx * dx + dy * dy < CR * CR) { fluid[j * NV + i] = 1; fl.push(j * NV + i); }
  }
  for (let j = 0; j < NV; j++) for (let i = 1; i < NV; i++)
    if (fluid[j * NV + i] && fluid[j * NV + i - 1]) ul.push(j * (NV + 1) + i);
  for (let j = 1; j < NV; j++) for (let i = 0; i < NV; i++)
    if (fluid[j * NV + i] && fluid[(j - 1) * NV + i]) vl.push(j * NV + i);
  for (let j = 0; j < ND; j++) for (let i = 0; i < ND; i++) {
    const dx = (i + .5) / ND - CX, dy = (j + .5) / ND - CY;
    if (dx * dx + dy * dy < CR * CR) dl.push(j * ND + i);
  }
  fluidList = Int32Array.from(fl); uList = Int32Array.from(ul); vList = Int32Array.from(vl); dyeList = Int32Array.from(dl);
  nbMask = new Uint8Array(NV * NV);
  for (const k of fluidList) nbMask[k] = (fluid[k - 1] ? 1 : 0) | (fluid[k + 1] ? 2 : 0) | (fluid[k - NV] ? 4 : 0) | (fluid[k + NV] ? 8 : 0);
  dyeX = new Float32Array(dl.length); dyeY = new Float32Array(dl.length);
  dl.forEach((k, n) => { dyeX[n] = (k % ND + .5) / ND; dyeY[n] = ((k / ND | 0) + .5) / ND; });
})();

function sU(x, y) {
  let gx = x * NV, gy = y * NV - .5;
  gx = gx < 0 ? 0 : gx > NV - 1e-3 ? NV - 1e-3 : gx; gy = gy < 0 ? 0 : gy > NV - 1.001 ? NV - 1.001 : gy;
  const i = gx | 0, j = gy | 0, fx = gx - i, fy = gy - j, k = j * (NV + 1) + i;
  return (U[k] * (1 - fx) + U[k + 1] * fx) * (1 - fy) + (U[k + NV + 1] * (1 - fx) + U[k + NV + 2] * fx) * fy;
}
function sV(x, y) {
  let gx = x * NV - .5, gy = y * NV;
  gx = gx < 0 ? 0 : gx > NV - 1.001 ? NV - 1.001 : gx; gy = gy < 0 ? 0 : gy > NV - 1e-3 ? NV - 1e-3 : gy;
  const i = gx | 0, j = gy | 0, fx = gx - i, fy = gy - j, k = j * NV + i;
  return (V[k] * (1 - fx) + V[k + 1] * fx) * (1 - fy) + (V[k + NV] * (1 - fx) + V[k + NV + 1] * fx) * fy;
}

let simEnergy = 0, fcx = .5, fcy = .5, wamp = 0, surfK = 1;      // surfK: the same millilitres cover more of a small surface than a large one
function simStep(dt, x, y, vx, vy, flow, fa, wf) {
  // the foam lands at the centre of the wiggle; each sideways sweep through that centre folds a line of crema in
  const kcen = 1 - Math.exp(-dt / .2); fcx += (x - fcx) * kcen; fcy += (y - fcy) * kcen;
  const dev = Math.abs(x - fcx); wamp = Math.max(wamp * Math.exp(-dt / .5), dev);
  const fold = fa > 0 && vx > 0 && wamp > PRM.foldAmp && dev < PRM.foldBand * wamp;
  // 1. the stream pushes the surface: forward (away from the barista) and along its own travel
  if (flow > 0) {
    const sig = PRM.dsig, r = sig * 2.6, is2 = 1 / (sig * sig);
    const sp = Math.hypot(vx, vy);
    const drag = fa > 0 ? PRM.dragFloat + (PRM.dragSink - PRM.dragFloat) * (1 - fa) : PRM.dragSink;
    // the stream's sideways momentum reaches the surface layer in proportion to the share of it that stays at the surface (wf);
    // the share that dives carries its momentum down into the cup, and moves the surface only through what it entrains
    const push = PRM.sinkPush + (1 - PRM.sinkPush) * wf;
    const rate = PRM.dragRate * push * Math.min(1, sp * sp / .36) * Math.min(1, flow / .25) * dt;   // a slow reposition barely disturbs the surface, a quick stroke drags it
    const i0 = Math.max(1, Math.floor((x - r) * NV)), i1 = Math.min(NV - 1, Math.ceil((x + r) * NV));
    const j0 = Math.max(1, Math.floor((y - r) * NV)), j1 = Math.min(NV - 1, Math.ceil((y + r) * NV));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      let k = j * (NV + 1) + i;
      if (fluid[j * NV + i] && fluid[j * NV + i - 1]) {
        const dx = i * H - x, dy = (j + .5) * H - y, w = Math.exp(-(dx * dx + dy * dy) * is2);
        U[k] += (drag * vx - U[k]) * Math.min(1, w * rate);
      }
      k = j * NV + i;
      if (fluid[k] && fluid[k - NV]) {
        const dx = (i + .5) * H - x, dy = j * H - y, w = Math.exp(-(dx * dx + dy * dy) * is2);
        V[k] += (drag * vy - V[k]) * Math.min(1, w * rate) - PRM.fwd * push * flow * w * dt;
      }
    }
  }
  // 2. advect velocity (semi-Lagrangian) with viscous damping
  const damp = Math.exp(-PRM.damp * dt);
  for (let n = 0; n < uList.length; n++) {
    const k = uList[n], i = k % (NV + 1), j = (k / (NV + 1)) | 0, px = i * H, py = (j + .5) * H;
    U2[k] = sU(px - U[k] * dt, py - sV(px, py) * dt) * damp;
  }
  for (let n = 0; n < vList.length; n++) {
    const k = vList[n], i = k % NV, j = (k / NV) | 0, px = (i + .5) * H, py = j * H;
    V2[k] = sV(px - sU(px, py) * dt, py - V[k] * dt) * damp;
  }
  let t = U; U = U2; U2 = t; t = V; V = V2; V2 = t;
  // 3. floating foam is a surface source; the rising level is a uniform sink
  let srcBox = null, mean = 0;
  if (fa > 0) { x = fcx; y = fcy; }
  if (fa > 0) {
    const sig = .03, r = sig * 2.6, is2 = 1 / (sig * sig);
    const i0 = Math.max(0, Math.floor((x - r) * NV)), i1 = Math.min(NV - 1, Math.ceil((x + r) * NV));
    const j0 = Math.max(0, Math.floor((y - r) * NV)), j1 = Math.min(NV - 1, Math.ceil((y + r) * NV));
    let sum = 0;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const k = j * NV + i; if (!fluid[k]) continue;
      const dx = (i + .5) * H - x, dy = (j + .5) * H - y, w = Math.exp(-(dx * dx + dy * dy) * is2);
      SRC[k] = w; sum += w;
    }
    if (sum > 0) {
      const sc = PRM.S * surfK * fa / (sum * H2);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) SRC[j * NV + i] *= sc;
      mean = PRM.S * surfK * fa / (fluidList.length * H2);
    }
    srcBox = [i0, i1, j0, j1];
  }
  // 4. pressure projection (SOR, warm-started)
  for (let n = 0; n < fluidList.length; n++) {
    const k = fluidList[n], i = k % NV, j = (k / NV) | 0, ku = j * (NV + 1) + i;
    RHS[k] = ((U[ku + 1] - U[ku] + V[k + NV] - V[k]) / H - SRC[k] + mean) * H2;
  }
  if (srcBox) for (let j = srcBox[2]; j <= srcBox[3]; j++) for (let i = srcBox[0]; i <= srcBox[1]; i++) SRC[j * NV + i] = 0;
  for (let it = 0; it < PRM.iters; it++) {
    const L = fluidList.length, rev = it & 1;                 // alternate sweep direction so the solve has no left/right bias
    for (let q = 0; q < L; q++) {
      const k = fluidList[rev ? L - 1 - q : q], m = nbMask[k]; let s = 0, c = 0;
      if (m & 1) { s += P[k - 1]; c++; } if (m & 2) { s += P[k + 1]; c++; }
      if (m & 4) { s += P[k - NV]; c++; } if (m & 8) { s += P[k + NV]; c++; }
      if (c) P[k] += 1.75 * ((s - RHS[k]) / c - P[k]);
    }
  }
  for (let n = 0; n < uList.length; n++) { const k = uList[n], i = k % (NV + 1), j = (k / (NV + 1)) | 0, kc = j * NV + i; U[k] -= (P[kc] - P[kc - 1]) / H; }
  for (let n = 0; n < vList.length; n++) { const k = vList[n]; V[k] -= (P[k] - P[k - NV]) / H; }
  let e = 0;
  for (let n = 0; n < fluidList.length; n++) {
    const k = fluidList[n], i = k % NV, j = (k / NV) | 0, ku = j * (NV + 1) + i;
    const a = .5 * (U[ku] + U[ku + 1]), b = .5 * (V[k] + V[k + NV]);
    UC[k] = a; VC[k] = b; const q = a * a + b * b; if (q > e) e = q;
  }
  simEnergy = e;
  // 5. carry foam (D) and crema tone (C) with the flow
  const ks = PRM.ks, isref = 1 / PRM.sref, R2 = RIN * RIN;
  for (let n = 0; n < dyeList.length; n++) {
    const k = dyeList[n], px = dyeX[n], py = dyeY[n];
    const gx = px * NV - .5, gy = py * NV - .5, i0 = gx | 0, j0 = gy | 0, fx = gx - i0, fy = gy - j0, kk = j0 * NV + i0;
    const w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy), w01 = (1 - fx) * fy, w11 = fx * fy;
    const ux = UC[kk] * w00 + UC[kk + 1] * w10 + UC[kk + NV] * w01 + UC[kk + NV + 1] * w11;
    const uy = VC[kk] * w00 + VC[kk + 1] * w10 + VC[kk + NV] * w01 + VC[kk + NV + 1] * w11;
    const sp = ux * ux + uy * uy;
    if (sp < 1e-10) { D2[k] = D[k]; C2[k] = C[k]; continue; }
    let bx = px - ux * dt, by = py - uy * dt;
    const rx = bx - CX, ry = by - CY, rr = rx * rx + ry * ry;
    if (rr > R2) { const s = RIN / Math.sqrt(rr); bx = CX + rx * s; by = CY + ry * s; }
    const hx = bx * ND - .5, hy = by * ND - .5, a0 = hx | 0, b0 = hy | 0, ax = hx - a0, ay = hy - b0, q = b0 * ND + a0;
    const v00 = (1 - ax) * (1 - ay), v10 = ax * (1 - ay), v01 = (1 - ax) * ay, v11 = ax * ay;
    // foam uses clamped Catmull-Rom so thin lines of crema survive being carried around
    const ax2 = ax * ax, ax3 = ax2 * ax, ay2 = ay * ay, ay3 = ay2 * ay;
    const x0 = (-ax3 + 2 * ax2 - ax) * .5, x1 = (3 * ax3 - 5 * ax2 + 2) * .5, x2 = (-3 * ax3 + 4 * ax2 + ax) * .5, x3 = (ax3 - ax2) * .5;
    const y0 = (-ay3 + 2 * ay2 - ay) * .5, y1 = (3 * ay3 - 5 * ay2 + 2) * .5, y2 = (-3 * ay3 + 4 * ay2 + ay) * .5, y3 = (ay3 - ay2) * .5;
    const qa = q - ND, qc = q + ND, qd = q + 2 * ND, c00 = D[q], c10 = D[q + 1], c01 = D[qc], c11 = D[qc + 1];
    let d = (D[qa - 1] * x0 + D[qa] * x1 + D[qa + 1] * x2 + D[qa + 2] * x3) * y0 + (D[q - 1] * x0 + c00 * x1 + c10 * x2 + D[q + 2] * x3) * y1
          + (D[qc - 1] * x0 + c01 * x1 + c11 * x2 + D[qc + 2] * x3) * y2 + (D[qd - 1] * x0 + D[qd] * x1 + D[qd + 1] * x2 + D[qd + 2] * x3) * y3;
    const lo = Math.min(c00, c10, c01, c11), hi = Math.max(c00, c10, c01, c11); d = d < lo ? lo : d > hi ? hi : d;
    const s = ks * Math.min(1, sp * isref);
    d += s * (d - PRM.pivot) * d * (1 - d) * 4;                      // keeps foam edges crisp against numerical blur
    D2[k] = d;
    C2[k] = C[q] * v00 + C[q + 1] * v10 + C[q + ND] * v01 + C[q + ND + 1] * v11;
  }
  t = D; D = D2; D2 = t; t = C; C = C2; C2 = t;
  // 6. what lands this step
  if (flow > 0) {
    const rw = PRM.rw0 + PRM.rw1 * fa, rc = .05, r = Math.max(rw, rc);
    const i0 = Math.max(0, Math.floor((x - r) * ND)), i1 = Math.min(ND - 1, Math.ceil((x + r) * ND));
    const j0 = Math.max(0, Math.floor((y - r) * ND)), j1 = Math.min(ND - 1, Math.ceil((y + r) * ND));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const dx = (i + .5) / ND - x, dy = (j + .5) / ND - y, dist = Math.sqrt(dx * dx + dy * dy), k = j * ND + i;
      if (fa > 0 && dist < rw) { const w = 1 - sstep(.55 * rw, rw, dist); if (fold) { if (1 - w < D[k]) D[k] = 1 - w; } else if (w > D[k]) D[k] = w; }
      if (dist < rc) C[k] += (.78 - C[k]) * (1 - dist / rc) * flow * 1.6 * dt;
    }
  }
}

function resetCup() {
  U.fill(0); V.fill(0); U2.fill(0); V2.fill(0); P.fill(0); D.fill(0); D2.fill(0);
  // crema: mottled, a little lighter toward the wall
  const G = 14, g1 = new Float32Array((G + 1) * (G + 1)), g2 = new Float32Array((2 * G + 1) * (2 * G + 1));
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < g1.length; i++) g1[i] = rnd(); for (let i = 0; i < g2.length; i++) g2[i] = rnd();
  const samp = (g, n, x, y) => { const fx = x * n, fy = y * n, i = Math.min(n - 1, fx | 0), j = Math.min(n - 1, fy | 0), a = fx - i, b = fy - j, k = j * (n + 1) + i;
    return (g[k] * (1 - a) + g[k + 1] * a) * (1 - b) + (g[k + n + 1] * (1 - a) + g[k + n + 2] * a) * b; };
  for (let j = 0; j < ND; j++) for (let i = 0; i < ND; i++) {
    const x = (i + .5) / ND, y = (j + .5) / ND, r = Math.hypot(x - CX, y - CY) / CR;
    C[j * ND + i] = clamp(.28 + .38 * samp(g1, G, x, y) + .2 * samp(g2, 2 * G, x, y) + .16 * r * r, 0, 1);
  }
  C2.set(C);
  simEnergy = 0; wamp = 0; fcx = fcy = .5;
}

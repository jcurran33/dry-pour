/* ───────────── input: touch / mouse ───────────── */
const ptr = { x: 0, y: -.4 };                 // where you are aiming on the surface, cm from the cup's centre
let touchTilt = 0, touchZ = 8;
function cupPoint(e) {
  const r = scene.getBoundingClientRect(), lift = e.pointerType === 'touch' ? 54 : 0;
  let x = (e.clientX - r.left - VU.cx) / VU.s, y = ((VU.cy - (e.clientY - r.top - lift)) / VU.s - SF.zs * CE) / SE;
  const d = Math.hypot(x, y), m = SF.a - .3; if (d > m) { x *= m / d; y *= m / d; }
  ptr.x = x; ptr.y = y; dirty = true;
}
scene.addEventListener('pointerdown', e => { if (mode !== 'touch') return; scene.setPointerCapture(e.pointerId); cupPoint(e); });
scene.addEventListener('pointermove', e => { if (mode === 'touch' && (e.pointerType === 'mouse' || e.buttons || e.pressure > 0)) cupPoint(e); });
function slider(el, lo, hi, set) {
  const at = e => { const r = el.getBoundingClientRect(); set(clamp(lo + (1 - (e.clientY - r.top) / r.height) * (hi - lo), lo, hi)); };
  el.addEventListener('pointerdown', e => { if (mode !== 'touch') return; el.setPointerCapture(e.pointerId); at(e); });
  el.addEventListener('pointermove', e => { if (mode === 'touch' && (e.buttons || e.pointerType === 'touch')) at(e); });
}
slider(gTilt, 0, 90, v => { touchTilt = v; }); slider(gZ, -1.5, 12, v => { touchZ = v; });
window.addEventListener('wheel', e => { if (mode !== 'touch') return; if (e.shiftKey) touchZ = clamp(touchZ - Math.sign(e.deltaY || e.deltaX) * .5, -1.5, 12); else touchTilt = clamp(touchTilt - Math.sign(e.deltaY) * 1.5, 0, 90); }, { passive: true });
window.addEventListener('keydown', e => {
  if (mode !== 'touch' || e.target.tagName === 'INPUT') return;
  const k = e.key.toLowerCase();
  if (k === 'arrowup') touchTilt = clamp(touchTilt + 1.5, 0, 90); else if (k === 'arrowdown') touchTilt = clamp(touchTilt - 1.5, 0, 90);
  else if (k === 'w') touchZ = clamp(touchZ + .5, -1.5, 12); else if (k === 's') touchZ = clamp(touchZ - .5, -1.5, 12); else return;
  e.preventDefault();
});

/* ───────────── input: the phone as the jug ─────────────
   The top edge of the phone is the spout. Orientation is measured directly and does not drift: the angle of the long axis from
   vertical is the jug's tilt, and because the spout sits a lever arm from the middle of the phone, tipping and twisting the wrist
   carry it forward, down and sideways exactly as they would on a jug.
   Where the phone is in space has to be worked out. Without the camera it comes from the accelerometer (below), which can follow
   a deliberate move or a wiggle but not a slow drift. With the back camera following the bench (cam), position is measured. */
function makeAxis(o) { return { o, b: 0, lp: 0, v: 0, p: 0, on: false, calm: 0, T: 0, fix: 0, buf: new Float32Array(18), bi: 0 }; }
// One axis, integrated move by move. A hand move starts and ends at rest, so: learn the sensor's bias while it is still, notice a move
// as soon as acceleration appears (keeping the last 0.3 s so its beginning is not lost), integrate while it lasts, and when it stops
// take out whatever speed is left over, because a hand at rest has none. That leftover is drift, and removing it corrects the distance.
function strokeStep(A, a, dt) {
  const o = A.o, N = A.buf.length;
  A.lp += (a - A.b - A.lp) * (1 - Math.exp(-dt / o.lp));
  const m = Math.abs(A.lp);
  A.calm = m < o.off ? A.calm + dt : 0;
  if (!A.on) {
    A.buf[A.bi] = A.lp * dt; A.bi = (A.bi + 1) % N;
    if (m > o.on) {
      A.on = true; A.T = N * dt; let v = 0;
      for (let i = 0; i < N; i++) { v += A.buf[(A.bi + i) % N]; A.p += v * dt; }
      A.v = v;
    } else A.b += (a - A.b) * (1 - Math.exp(-dt / o.tb));
  } else {
    A.v += A.lp * dt; A.p += A.v * dt; A.T += dt;
    if (A.calm > o.hold || A.T > 1.8) { A.fix -= A.v * A.T / 2; A.v = 0; A.on = false; A.buf.fill(0); }
  }
  const f = A.fix * (1 - Math.exp(-dt / .08)); A.p += f; A.fix -= f;
}
const TAUX = .22;
function makeTracker() {
  return { hv: 0, hp: 0, hb: 0, ylp: 0,
    up: makeAxis({ lp: .045, on: .16, off: .08, hold: .22, tb: .6 }) };
}
function trackStep(T, a, gyro, dt) {
  // sideways: only the quick part of the motion is taken from the accelerometer, because the phone's small error in knowing which way
  // is down leaks gravity into this axis and would otherwise wander by centimetres
  T.hb += (a[0] - T.hb) * (1 - Math.exp(-dt / 2.5));
  const ac = a[0] - T.hb, k = Math.exp(-dt / TAUX);
  T.hv = (T.hv + ac * dt) * k; T.hp = clamp((T.hp + T.hv * dt) * k, -.07, .07);
  T.ylp += (spoutAxis(rot())[0] - T.ylp) * (1 - k);
  // forward and back is not taken from the accelerometer at all: the same gravity leak swamps a slow push or retreat (see readInput)
  strokeStep(T.up, a[2], dt);
}
const mo = { on: false, seen: 0, a: 0, b: 90, g: 0, sgn: 1, sgnAcc: 0, F0: [0, 1], raw0: [0, 0, 0], tr: null, acc: [0, 0, 0], dv: [0, 0, 0], gyro: 0, hz: 60 };
const off = { x: 0, y: 0, z: 0 }, cam = { on: false, ok: false, sim: false, run: 0, vw: 0, vh: 0, fps: 0, cap: false, log: [], p: [0, 0, 0], ref: null, F: null, u0: null, c0: null, t0: 0, l0: null, H: 25, tcap: 0, seen: -9, n: 0, frames: 0, err: '' };
const ohist = [];                             // the last half second of orientation readings, so a camera frame can be matched to the pose it was taken in
const fus = { e: [0, 0, 0], r: [0, 0, 0], l: [0, 0, 0], h: [], buf: [], S: null, a0: [0, 0, 0], camT: 0, lastT: 0, T: .15, kv: 1 };   // the blended estimate of spout travel since first flow
const rec = { on: false, done: false, rows: [], t0: 0, n: 0 };
let autoZ = 8, eased = 0, strike = false;
const std = { lp: [0, 0], bk: [0, 0] };
const rot = () => rotOf(mo.a, mo.b, mo.g);
function rotOf(al, be, ga) {
  const d = Math.PI / 180, ca = Math.cos(al * d), sa = Math.sin(al * d), cb = Math.cos(be * d), sb = Math.sin(be * d), cg = Math.cos(ga * d), sg = Math.sin(ga * d);
  const X = [ca * cg - sa * sb * sg, sa * cg + ca * sb * sg, -cb * sg], Y = [-sa * cb, ca * cb, sb], Zc = [ca * sg + sa * sb * cg, sa * sg - ca * sb * cg, cb * cg];
  let fx = Y[0] - Zc[0], fy = Y[1] - Zc[1]; const n = Math.hypot(fx, fy) || 1;      // which way the jug faces, well defined from upright to flat
  return { X, Y, Zc, F: [fx / n, fy / n] };
}
const readTilt = () => { const o = rot(); return clamp(Math.atan2(o.Zc[2], o.Y[2]) * 180 / Math.PI, 0, 100); };
// the phone's long axis (toward the spout) in the user's frame: right, away, up
const spoutAxis = o => [(o.Y[0] * mo.F0[1] - o.Y[1] * mo.F0[0]) * (cfg.invX ? -1 : 1), o.Y[0] * mo.F0[0] + o.Y[1] * mo.F0[1], o.Y[2]];
function onOrient(e) { if (e.beta == null || (replay && e.isTrusted)) return; mo.a = e.alpha || 0; mo.b = e.beta; mo.g = e.gamma || 0; mo.seen++;
  ohist.push({ t: tNow(), a: mo.a, b: mo.b, g: mo.g }); if (ohist.length > 40) ohist.shift(); }
function onMotion(e) {
  if (replay && e.isTrusted) return;
  const a = e.acceleration, gI = e.accelerationIncludingGravity, o = rot(), up = [o.X[2], o.Y[2], o.Zc[2]];
  let ax, ay, az;
  if (a && a.x != null) {
    // Browsers disagree on sign. Gravity tells us which convention this one uses: its reading either points up (standard) or down (inverted).
    if (gI && gI.x != null) { mo.sgnAcc = clamp(mo.sgnAcc + ((gI.x - a.x) * up[0] + (gI.y - a.y) * up[1] + (gI.z - a.z) * up[2]) * .01, -20, 20); mo.sgn = mo.sgnAcc < -1 ? -1 : 1; }
    ax = a.x * mo.sgn; ay = a.y * mo.sgn; az = a.z * mo.sgn;
  } else if (gI && gI.x != null) {
    const s0 = up[0] * gI.x + up[1] * gI.y + up[2] * gI.z < 0 ? -1 : 1; mo.sgn = s0;
    ax = s0 * gI.x - 9.81 * up[0]; ay = s0 * gI.y - 9.81 * up[1]; az = s0 * gI.z - 9.81 * up[2];
  } else return;
  let dt = e.interval; if (dt > 1) dt /= 1000; if (!(dt > .002 && dt < .1)) dt = 1 / 60;
  mo.hz += (1 / dt - mo.hz) * .05;
  const rr = e.rotationRate; mo.gyro = rr && rr.alpha != null ? Math.hypot(rr.alpha, rr.beta, rr.gamma) : 0;
  const wE = o.X[0] * ax + o.Y[0] * ay + o.Zc[0] * az, wN = o.X[1] * ax + o.Y[1] * ay + o.Zc[1] * az, wU = up[0] * ax + up[1] * ay + up[2] * az;
  const k = dt / 20; let f0x = mo.F0[0] + (o.F[0] - mo.F0[0]) * k, f0y = mo.F0[1] + (o.F[1] - mo.F0[1]) * k; const n = Math.hypot(f0x, f0y) || 1; mo.F0 = [f0x / n, f0y / n];
  const lat = (wE * mo.F0[1] - wN * mo.F0[0]) * (cfg.invX ? -1 : 1), fwd = (wE * mo.F0[0] + wN * mo.F0[1]) * (cfg.invY ? -1 : 1), upA = wU * (cfg.invZ ? -1 : 1);
  mo.acc = [lat, fwd, upA];
  for (let i = 0; i < 3; i++) mo.dv[i] += mo.acc[i] * cfg.scale * dt;
  if (cam.on) sclMotion([wE, wN, wU], o, dt);
  if (mo.tr && (state === 'pouring' || state === 'test')) trackStep(mo.tr, [lat * cfg.scale, fwd * cfg.scale, upA * cfg.scale], mo.gyro, dt);
  if (rec.on && (rec.n++ & 1) && rec.rows.length < 900) {
    const r2 = v => Math.round(v * 100) / 100, r1 = v => Math.round(v * 10) / 10;
    rec.rows.push([Math.round(performance.now() - rec.t0), r1(mo.a), r1(mo.b), r1(mo.g), r2(a && a.x != null ? a.x : 0), r2(a && a.x != null ? a.y : 0), r2(a && a.x != null ? a.z : 0),
      r2(gI ? gI.x : 0), r2(gI ? gI.y : 0), r2(gI ? gI.z : 0), Math.round(mo.gyro), Math.round(tilt), Math.round(tip.x * 10), Math.round(tip.y * 10), Math.round(tip.z * 10), Math.round(ST.Q), cam.on ? TK.n : -1, Math.round(cam.H), Math.round(cam.p[1] * 10), Math.round(cam.p[2] * 10)]);
  }
}
function listen() { if (!mo.on) { window.addEventListener('deviceorientation', onOrient); window.addEventListener('devicemotion', onMotion); mo.on = true; } }
async function startMotion() {
  // ask where the browser has a permission prompt; whatever it answers, the test that counts is whether readings then arrive
  for (const E of [window.DeviceOrientationEvent, window.DeviceMotionEvent])
    try { if (E && typeof E.requestPermission === 'function') await E.requestPermission(); } catch (e) {}
  listen();
  const before = mo.seen;
  await new Promise(r => setTimeout(r, 700));
  return mo.seen > before;
}
// the first drop over the lip fixes where the cup is: wherever you are holding the jug at that moment is 8 cm above its centre
function rawSpout(o) {
  const tr = mo.tr, Yu = spoutAxis(o);
  // sideways: the lever arm from the middle of the phone to its top edge, plus the middle's own travel. Quick travel (a wiggle) comes
  // from the accelerometer; slow travel cannot, so it is taken from the swing of the phone about the hand that holds its lower end.
  return [tr.hp * 100 + JUG.L * (Yu[0] + tr.ylp), JUG.L * Yu[1], tr.up.p * 100 + JUG.L * Yu[2]];
}
function onFirstFlow() {
  if (mode !== 'tilt' || !mo.tr) return;
  mo.raw0 = rawSpout(rot()); off.x = off.y = off.z = 0; eased = 0; strike = false; autoZ = HOME.z;
  fus.e = [0, 0, 0]; fus.r = mo.raw0.slice(); fus.l = spoutAxis(rot()).map(v => JUG.L * v); std.lp = [0, 0]; std.bk = [0, 0]; fus.S = null; fus.a0 = [0, 0, 0]; fus.buf = []; fus.h = []; cam.ref = null; cam.u0 = null; cam.c0 = null; cam.seen = -9; cam.tFlow = tNow();
}
// Blend. While the camera can see the bench, the estimate is built the way a navigation filter builds one. The motion sensors'
// acceleration is added up into speed and travel from moment to moment: quick, but it wanders within a second. Every camera
// sighting corrects the travel, the speed and the sensors' slow lean: exact, but a tenth of a second old by the time it has been
// measured. So the correction is made to where the phone was when the frame was taken, and the sensors' record of the tenth of a
// second since is replayed on top to get to now. Without the camera, the estimate is what motion sensors alone can give.
const camLive = () => cam.on && cam.ok && camAge() < 1.2;
function fusRun(S, t1) {          // carry a state forward through the recorded sensor readings up to time t1
  for (const q of fus.buf) { if (q.t <= S.t) continue; if (q.t > t1) break;
    for (let i = 0; i < 3; i++) { S.v[i] = clamp(S.v[i] + q.dv[i] - S.a[i] * q.dt, -150, 150); S.p[i] += S.v[i] * q.dt + q.dl[i]; } S.t = q.t; }
}
function fuse(o, dt) {
  const r = rawSpout(o), e = fus.e, t = tNow(), seen = cam.on && cam.ok && camAge() < .35, Yu = spoutAxis(o), lev = [JUG.L * Yu[0], JUG.L * Yu[1], JUG.L * Yu[2]];
  // the sensors sit in the middle of the phone; the spout is its top edge, so its travel is the middle's plus the swing of the top about it
  fus.buf.push({ t, dt, dv: mo.dv.map(v => v * 100), dl: [lev[0] - fus.l[0], lev[1] - fus.l[1], lev[2] - fus.l[2]] }); mo.dv = [0, 0, 0]; if (fus.buf.length > 40) fus.buf.shift();
  let S = fus.S;
  if (seen && cam.tcap !== fus.camT) {
    fus.camT = cam.tcap;
    let h = null; for (let i = fus.h.length - 1; i >= 0; i--) if (fus.h[i].t <= cam.tcap) { h = fus.h[i]; break; }
    if (h) {
      // The camera's zero: where it says the phone was, against where the estimate was, at the start of the pour.
      // (the camera has been counting since its starting point, a moment before it was believed: line it up with the estimate as of then)
      const first = !cam.ref || !S;       // the first sighting of the pour, or the first after the camera had let go
      // (If the camera's first look came within a second of the milk starting, the spout is taken not to have moved in between. The
      // sensors' own guess for that moment is no better: it is thrown about by the jug having just been swung over.)
      // (After the camera had let go and picked the surface up again, its zero stays as it was: it was already lined up with the
      // estimate at that first look back.)
      if (!cam.ref) { if (cam.t0 - cam.tFlow < 1) cam.ref = [0, 0, 0];
        else { let h0 = fus.h[0]; for (let i = fus.h.length - 1; i >= 0; i--) if (fus.h[i].t <= cam.t0) { h0 = fus.h[i]; break; } cam.ref = [-h0.e[0], -h0.e[1], -h0.e[2]]; } }
      if (!S) S = fus.S = { t: h.t, p: h.e.slice(), v: [0, 0, 0], a: fus.a0.slice() };
      fusRun(S, cam.tcap);
      const d = clamp(cam.tcap - fus.lastT, .01, .1), T = fus.T, wg = 1 / (1 + mo.gyro * mo.gyro / 6400), kp = wg * Math.min(.8, 3 * d / T), kv = wg * 3 * d / (T * T), ka = wg * fus.kv * d / (T * T * T);     // trusted less while the phone turns fast
      // the first sighting simply sets where the phone is (a small step); after that, sightings correct it
      if (first) for (let i = 0; i < 3; i++) S.p[i] = cam.p[i] - cam.ref[i];
      else for (let i = 0; i < 3; i++) { const er = cam.p[i] - cam.ref[i] - S.p[i]; S.p[i] += kp * er; S.v[i] += kv * er; S.a[i] = clamp(S.a[i] - ka * er, -80, 80); }
      if (mo.gyro < 60) for (let i = 0; i < 3; i++) fus.a0[i] += (S.a[i] - fus.a0[i]) * Math.min(1, d);       // the sensors' lean, remembered from calm moments for after a gap
      fus.lastT = cam.tcap;
    }
  }
  if (!seen && S) S = fus.S = null;
  if (S) { const N = { t: S.t, p: S.p.slice(), v: S.v.slice(), a: S.a }; fusRun(N, t); for (let i = 0; i < 3; i++) e[i] = N.p[i]; }
  // sensors alone: quick sideways travel and whole up-and-down moves are measured, the rest is a guess from how the phone is tipped
  // (for the first second of a pour with the camera on, while it is still finding the bench, the spout is held where the pour began:
  // the jug has only just been swung over, and the sensors' reading of that swing is not worth passing on)
  else if (!(cam.on && !cam.ref && t - cam.tFlow < 1)) for (let i = 0; i < 3; i++) e[i] += r[i] - fus.r[i];
  for (let i = 0; i < 3; i++) { fus.r[i] = r[i]; fus.l[i] = lev[i]; }
  return keep(e, t);
}
function keep(e, t) { fus.h.push({ t, e: e.slice() }); if (fus.h.length > 60) fus.h.shift(); return e; }
function readInput(dt) {
  if (mode !== 'tilt') {
    tilt = touchTilt; tip.x = ptr.x; tip.y = ptr.y + ST.thr; tip.z = Math.max(tipFloor(), touchZ); return;
  }
  const o = rot(), tr = mo.tr; tilt = readTilt();
  if (state !== 'pouring' || !tr || !flowed) { tip.x = HOME.x; tip.y = HOME.y; tip.z = HOME.z; return; }
  const e = fuse(o, dt);
  if (!(isFinite(e[0]) && isFinite(e[1]) && isFinite(e[2]))) { fus.e = [0, 0, 0]; fus.S = null; fus.a0 = [0, 0, 0]; fus.buf = []; fus.h = []; mo.dv = [0, 0, 0]; cam.ref = null; cam.u0 = null; cam.ok = false; e[0] = e[1] = e[2] = 0; }
  let dx = e[0], dy = e[1], dz = e[2];
  // A steady hand. Nobody can hold a phone in the air as still as a jug resting near a cup: it drifts a few millimetres without the
  // pourer meaning it to. Slow sideways and forward drift of under 3 mm is therefore not passed on to the spout. Quick movement
  // (a wiggle) and anything larger go through.
  if (cfg.steady) { const k = 1 - Math.exp(-dt / .4), W = .3, s = [dx, dy];
    for (let i = 0; i < 2; i++) { std.lp[i] += (s[i] - std.lp[i]) * k; std.bk[i] = clamp(std.bk[i], std.lp[i] - W, std.lp[i] + W); s[i] += std.bk[i] - std.lp[i]; }
    dx = s[0]; dy = s[1]; }
  if (!camLive()) {
    // Without the camera, motion sensors cannot measure the arm sliding forward or back, so the app does that part of the travel:
    // it eases the jug back while a rosetta is being laid, and carries it forward through the pattern once you lift to finish.
    if (cfg.ease) {
      if (!strike && ST.fa > .3) { if (pattern === 'rosetta') { if (eased > -2.8) eased -= 1.0 * dt; } else if (eased > -1.7) eased -= 2.5 * dt; }
      if (artT > 1 && ST.Q > 0 && ST.fall > 2.2) strike = true;
      if (strike && tip.y - ST.thr > -.66 * SF.a) eased += 7 * dt;
    }
  }
  dy += eased;
  if (cfg.auto) { const t = fillNow() < .5 ? 7 : artT > .5 && ST.Q < 9 ? 4 : -1.5; autoZ += (t - autoZ) * (1 - Math.exp(-dt / .2)); dz = autoZ - HOME.z - off.z; }
  // like a cursor at the edge of a screen: push past a limit and the limit moves with you, so coming back responds at once
  let x = HOME.x + dx + off.x, y = HOME.y - dy + off.y, z = HOME.z + dz + off.z;
  const bx = CUP.Rr + .5; if (x < -bx) { off.x += -bx - x; x = -bx; } else if (x > bx) { off.x += bx - x; x = bx; }
  if (y < -CUP.Rr) { off.y += -CUP.Rr - y; y = -CUP.Rr; } else if (y > CUP.Rr + 3.5) { off.y += CUP.Rr + 3.5 - y; y = CUP.Rr + 3.5; }
  tip.x = x; tip.y = y;
  // The spout cannot go into the milk. Pressing on down is taken up as slack (up to 2 cm) rather than thrown away, so that small
  // wobbles in the measured height do not lift a jug you are holding firmly down at the surface.
  const zf = tipFloor(); if (z < zf) { if (z < zf - 2) off.z += zf - 2 - z; z = zf; } else if (z > 13) { off.z += 13 - z; z = 13; }
  tip.z = z;
}

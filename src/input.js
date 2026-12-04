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
   Where the phone is in space has to be worked out. Without a camera fix it comes from the accelerometer (below), which can follow
   a deliberate move or a wiggle but not a slow drift. With a camera fix (cam), position is measured and simply used. */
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
const mo = { on: false, seen: 0, a: 0, b: 90, g: 0, sgn: 1, sgnAcc: 0, F0: [0, 1], raw0: [0, 0, 0], tr: null, acc: [0, 0, 0], gyro: 0, hz: 60 };
const off = { x: 0, y: 0, z: 0 }, cam = { on: false, ok: false, sim: false, p: [0, 0, 0], ref: null, F: null, tcap: 0, seen: -9, n: 0, frames: 0, err: '', dist: 0 };
const ohist = [];                             // the last half second of orientation readings, so a camera frame can be matched to the pose it was taken in
const fus = { e: [0, 0, 0], r: [0, 0, 0], l: [0, 0, 0], h: [], camT: 0, nref: 0 };   // the blended estimate of spout travel since first flow
const rec = { on: false, done: false, rows: [], t0: 0, n: 0 };
let autoZ = 8, eased = 0, strike = false;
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
  if (mo.tr && state === 'pouring') trackStep(mo.tr, [lat * cfg.scale, fwd * cfg.scale, upA * cfg.scale], mo.gyro, dt);
  if (rec.on && (rec.n++ & 1) && rec.rows.length < 900) {
    const r2 = v => Math.round(v * 100) / 100, r1 = v => Math.round(v * 10) / 10;
    rec.rows.push([Math.round(performance.now() - rec.t0), r1(mo.a), r1(mo.b), r1(mo.g), r2(a && a.x != null ? a.x : 0), r2(a && a.x != null ? a.y : 0), r2(a && a.x != null ? a.z : 0),
      r2(gI ? gI.x : 0), r2(gI ? gI.y : 0), r2(gI ? gI.z : 0), Math.round(mo.gyro), Math.round(tilt), Math.round(tip.x * 10), Math.round(tip.y * 10), Math.round(tip.z * 10), Math.round(ST.Q)]);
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
  fus.e = [0, 0, 0]; fus.r = mo.raw0.slice(); fus.l = [0, JUG.L * spoutAxis(rot())[1], JUG.L * spoutAxis(rot())[2]]; fus.h = []; fus.nref = 0; cam.ref = null; cam.F = mo.F0.slice(); cam.seen = -9;
}
// Blend: follow the motion sensors from moment to moment (they are quick), and keep pulling the result onto the camera's measurement
// (it is slower but does not drift). Each camera sighting is compared with where the estimate was when that frame was taken.
const camLive = () => cam.on && cam.ok && camAge() < 1.2;
function fuse(o, dt) {
  const r = rawSpout(o), e = fus.e, t = tNow(), fresh = cam.on && cam.ok && camAge() < .35;
  // Without the camera the app has to guess how tipping the phone moves its top edge (it assumes the phone turns about its middle).
  // With the camera that guess is dropped for forward and height: the camera sits at the top edge and sees where it really went,
  // so a jug tipped about its spout, as a barista tips one, stays where it is.
  const lev = [0, JUG.L * spoutAxis(o)[1], JUG.L * spoutAxis(o)[2]];
  for (let i = 0; i < 3; i++) { e[i] += r[i] - fus.r[i] - (fresh ? lev[i] - fus.l[i] : 0); fus.r[i] = r[i]; fus.l[i] = lev[i]; }
  if (fresh) {
    let h = null; for (let i = fus.h.length - 1; i >= 0; i--) if (fus.h[i].t <= cam.tcap) { h = fus.h[i]; break; }
    if (!h) return keep(e, t);                                   // a frame from before the pour began
    const was = h.e;
    // The camera's zero is settled over its first dozen sightings, not taken from one: a single frame is too jittery to anchor to.
    if (cam.tcap !== fus.camT && fus.nref < 12) {
      fus.nref++; if (!cam.ref) cam.ref = [0, 0, 0];
      for (let i = 0; i < 3; i++) cam.ref[i] += (cam.p[i] - was[i] - cam.ref[i]) / fus.nref;
    }
    fus.camT = cam.tcap;
    // A disagreement of a few millimetres is mostly the camera's jitter and your head moving, not the jug, and is all but ignored,
    // so a jug held still stays still. A larger one is real movement and is taken up quickly, the faster the larger it is.
    const tau = [1, 1, .4], dead = [.5, .5, .6], sig = [.6, .6, 1.5];
    for (let i = 0; i < 3; i++) {
      const er = cam.p[i] - cam.ref[i] - was[i], e2 = er * er, c = er * Math.min(.5, (1 - Math.exp(-dt / tau[i])) * e2 / (e2 + dead[i] * dead[i]) * (1 + e2 / (sig[i] * sig[i])));
      e[i] += c; for (const q of fus.h) q.e[i] += c;
    }
  }
  return keep(e, t);
}
function keep(e, t) { fus.h.push({ t, e: e.slice() }); if (fus.h.length > 24) fus.h.shift(); return e; }
function readInput(dt) {
  if (mode !== 'tilt') {
    tilt = touchTilt; tip.x = ptr.x; tip.y = ptr.y + ST.thr; tip.z = Math.max(tipFloor(), touchZ); return;
  }
  const o = rot(), tr = mo.tr; tilt = readTilt();
  if (state !== 'pouring' || !tr || !flowed) { tip.x = HOME.x; tip.y = HOME.y; tip.z = HOME.z; return; }
  const e = fuse(o, dt); let dx = e[0], dy = e[1], dz = e[2];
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

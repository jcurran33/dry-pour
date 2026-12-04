/* ───────────── a simulated phone, moved like a hand moves one ─────────────
   Used for "Watch Claude pour" and for testing. It does not touch the jug, the milk or the cup. It holds a rigid phone in space,
   moves its top edge (the spout) through a list of hand movements, works out what that phone's motion sensors would read
   (orientation, acceleration with and without gravity, with sensor noise, bias, attitude error and hand tremor), and delivers those
   readings as ordinary deviceorientation / devicemotion events. The app then has to track them exactly as it would a real phone.
   A movement is { d: seconds, x, y, z: where to bring the spout, in cm (right, away from you, up) from where the phone started,
   tilt: degrees from upright, wig: [amplitude cm, Hz] side-to-side wiggle, circ: [radius cm, Hz] }. Moves are minimum-jerk, as arms move.
   aim: [x, y] makes the hand steer by eye instead: it looks at where the app is drawing the spout over the cup (a quarter of a second
   late, as a person would) and drifts the hand until the spout is drawn at that spot. It never sees anything but the screen. */
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function makeVPhone(cmds, opt) {
  opt = Object.assign({ seed: 1, heading: 35, ios: false, noise: 1, dom: true, wrist: .8 }, opt || {});
  const rnd = mulberry(opt.seed), gauss = () => { let u = 0; for (let i = 0; i < 6; i++) u += rnd(); return (u - 3) * 1.414; };
  const segs = []; let cur = { x: 0, y: 0, z: 0, tilt: 0, yaw: 0, roll: 0, wig: [0, 3], circ: [0, 1] }, T = 0;
  for (const c of cmds) { const nx = Object.assign({}, cur, c); segs.push({ t0: T, d: c.d, a: cur, b: nx }); cur = nx; T += c.d; }
  const mj = u => u <= 0 ? 0 : u >= 1 ? 1 : u * u * u * (10 - 15 * u + 6 * u * u);
  // hand tremor (8-12 Hz) and slow postural sway, per axis; bias and attitude error of the sensors
  const N = opt.noise, trem = [], sway = [];
  for (let i = 0; i < 3; i++) { trem.push([0, 1, 2].map(j => ({ w: TAU * (8 + 4 * rnd()), ph: TAU * rnd(), A: N * .05 * (.6 + .8 * rnd()) }))); sway.push([0, 1].map(j => ({ w: TAU * (.25 + .5 * rnd()), ph: TAU * rnd(), A: N * .12 * (.5 + rnd()) }))); }
  const bias = [0, 1, 2].map(() => N * .06 * (2 * rnd() - 1)), att = [0, 0];
  const hd = opt.heading * Math.PI / 180, F = [-Math.sin(hd), Math.cos(hd)], R0 = [Math.cos(hd), Math.sin(hd)], D2R = Math.PI / 180;
  let t = 0, ph = 0, cph = 0, seg = 0;
  const fb = { p: [0, 0], a: [0, 0], b: [0, 0], v: [0, 0], seen: [] };       // steering by eye: hand offset before, now, next; its speed; what the eye saw
  // The simulated phone's front camera. The simulated person's head stays (nearly) where it is while the phone moves; each frame the
  // camera reports where the eyes appear, as a face detector would: a little noisy, a little late, sometimes missing, and with a lens
  // that is not quite what the app assumes. head = where the eyes are from the phone's starting spout (right, away, up), cm.
  // The head wanders a few millimetres on its own (sway: 1 would be a head swaying as freely as the hand, but both ride on one body).
  const C = opt.cam ? Object.assign({ head: [0, -18, 40], fm: 1.08, ipd: 6.5, delay: .09, tErr: .02, drop: .04, fps: 30, sway: .5 }, opt.cam === true ? {} : opt.cam) : null;
  const rnc = mulberry(opt.seed + 7919), gsc = () => { let u = 0; for (let i = 0; i < 6; i++) u += rnc(); return (u - 3) * 1.414; };      // its own dice, so the motion sensors' noise is the same with or without it
  const camQ = [], hsw = [0, 1, 2].map(() => [0, 1].map(() => ({ w: TAU * (.12 + .3 * rnc()), ph: TAU * rnc(), A: N * (C ? C.sway : 0) * .35 * (.5 + rnc()) }))); let camNext = 0;
  function camFrame(q, A) {
    const H = C.head.map((v, i) => v + hsw[i][0].A * Math.sin(hsw[i][0].w * t + hsw[i][0].ph) + hsw[i][1].A * Math.sin(hsw[i][1].w * t + hsw[i][1].ph));
    const W = [R0[0] * (H[0] - q.p[0]) + F[0] * (H[1] - q.p[1]), R0[1] * (H[0] - q.p[0]) + F[1] * (H[1] - q.p[1]), H[2] - q.p[2]];
    const fd = [A.X, A.Y, A.Z].map(ax => ax[0] * W[0] + ax[1] * W[1] + ax[2] * W[2]);
    me.camSeen = false;
    if (fd[2] < 8) return;
    const tx = -fd[0] / fd[2], ty = -fd[1] / fd[2];
    if (Math.abs(tx) > .43 || Math.abs(ty) > .58 || rnc() < C.drop) return;                 // out of the picture, or a missed detection
    me.camSeen = true;
    camQ.push({ due: t + C.delay * (.8 + .4 * rnc()), tcap: t + C.tErr, tx: (tx + N * .004 * gsc()) * C.fm, ty: (ty + N * .004 * gsc()) * C.fm, s: C.ipd / fd[2] * C.fm * (1 + N * .025 * gsc()) });
  }
  function at(tt, dph, dcph) {
    let i = seg; while (i < segs.length - 1 && tt >= segs[i].t0 + segs[i].d) i++; while (i > 0 && tt < segs[i].t0) i--;
    const S = segs[i], u = mj((tt - S.t0) / S.d), L = (k) => S.a[k] + (S.b[k] - S.a[k]) * u, r = clamp((tt - S.t0) / .3, 0, 1);
    const wa = S.a.wig[0] + (S.b.wig[0] - S.a.wig[0]) * r, ca = S.a.circ[0] + (S.b.circ[0] - S.a.circ[0]) * r;
    const p = [L('x') + wa * Math.sin(ph + dph) + ca * Math.cos(cph + dcph), L('y') + ca * Math.sin(cph + dcph), L('z')];
    const f = dph < 0 || tt < t ? fb.a : dph > 0 || tt > t ? fb.b : fb.p; p[0] += f[0]; p[1] += f[1];
    for (let a = 0; a < 3; a++) {
      for (const q of trem[a]) p[a] += q.A * 100 / (q.w * q.w) * Math.sin(q.w * tt + q.ph);      // A is an acceleration amplitude, m/s^2
      for (const q of sway[a]) p[a] += q.A * Math.sin(q.w * tt + q.ph);
    }
    // a hand moves the spout sideways mostly by swinging the jug about the wrist, not by sliding the whole forearm: opt.wrist is that share
    const tl = L('tilt'), sw = -Math.asin(clamp(opt.wrist * p[0] / (2 * JUG.L * Math.max(.35, Math.sin(tl * Math.PI / 180))), -.6, .6)) * 180 / Math.PI;
    return { p, tilt: tl, yaw: L('yaw') + sw, roll: L('roll'), hz: S.b.wig[1], chz: S.b.circ[1] };
  }
  function axes(q) {
    const a = (opt.heading + q.yaw) * D2R, b = (90 - q.tilt) * D2R, g = q.roll * D2R;
    const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cg = Math.cos(g), sg = Math.sin(g);
    return { X: [ca * cg - sa * sb * sg, sa * cg + ca * sb * sg, -cb * sg], Y: [-sa * cb, ca * cb, sb], Z: [ca * sg + sa * sb * cg, sa * sg - ca * sb * cg, cb * cg] };
  }
  // centre of the phone in the world (m): the spout is at the top edge, JUG.L from the middle
  function centre(q, A) { return [0, 1, 2].map(i => ((i < 2 ? R0[i] * q.p[0] + F[i] * q.p[1] : q.p[2]) - JUG.L * A.Y[i]) / 100); }
  function emit(type, init) {
    if (opt.dom) { try { const E = type === 'devicemotion' ? DeviceMotionEvent : DeviceOrientationEvent, ev = new E(type, init); if (type === 'devicemotion' ? ev.acceleration && ev.acceleration.x === init.acceleration.x : ev.beta === init.beta) { window.dispatchEvent(ev); return; } } catch (e) {} opt.dom = false; }
    (type === 'devicemotion' ? onMotion : onOrient)(init);
  }
  const me = { T, opt, truth: null, camSeen: false, get t() { return t; }, get done() { return t >= T; },
    step(dt) {
      // the eye: where the app drew the spout a quarter of a second ago; the hand drifts to put it where it is wanted
      fb.seen.push([tip.x, tip.y]); if (fb.seen.length > 16) fb.seen.shift();
      { let i = seg; while (i < segs.length - 1 && t >= segs[i].t0 + segs[i].d) i++; const aim = segs[i].b.aim, see = fb.seen[0];
        const want = aim && flowed ? [aim[0] == null ? 0 : clamp(1.2 * (aim[0] - see[0]), -8, 8), aim[1] == null ? 0 : clamp(-1.2 * (aim[1] - see[1]), -8, 8)] : [0, 0];
        for (let k = 0; k < 2; k++) { fb.v[k] += (want[k] - fb.v[k]) * dt / .15; fb.b[k] = fb.p[k] + fb.v[k] * dt; } }
      const q = at(t, 0, 0), w = TAU * q.hz * dt, cw = TAU * q.chz * dt;
      const q0 = at(t - dt, -w, -cw), q1 = at(t + dt, w, cw), A = axes(q), c0 = centre(q0, axes(q0)), c = centre(q, A), c1 = centre(q1, axes(q1));
      ph += w; cph += cw;
      const aw = [0, 1, 2].map(i => (c1[i] - 2 * c[i] + c0[i]) / (dt * dt));
      for (let i = 0; i < 2; i++) att[i] += -att[i] * dt / 4 + N * .007 * Math.sqrt(2 * dt / 4) * gauss();       // the phone's own idea of "down" wanders by a fraction of a degree
      const lin = [aw[0] + 9.81 * att[0], aw[1] + 9.81 * att[1], aw[2]], gr = [aw[0], aw[1], aw[2] + 9.81];
      const dev = v => [A.X, A.Y, A.Z].map((ax, i) => ax[0] * v[0] + ax[1] * v[1] + ax[2] * v[2]);
      const sg = opt.ios ? -1 : 1, n = () => N * .02 * gauss();
      const a = dev(lin).map(v => sg * (v + n())), g = dev(gr).map((v, i) => sg * (v + bias[i] + n()));
      const o = { alpha: ((opt.heading + q.yaw) % 360 + 360) % 360, beta: 90 - q.tilt + att[1] * 57.3 + N * .05 * gauss(), gamma: q.roll + att[0] * 57.3 + N * .05 * gauss() };
      emit('deviceorientation', o);
      emit('devicemotion', { acceleration: { x: a[0], y: a[1], z: a[2] }, accelerationIncludingGravity: { x: g[0], y: g[1], z: g[2] },
        rotationRate: { alpha: (q1.yaw - q0.yaw) / (2 * dt), beta: -(q1.tilt - q0.tilt) / (2 * dt), gamma: (q1.roll - q0.roll) / (2 * dt) }, interval: dt * 1000 });
      if (C) { if (t >= camNext) { camNext += 1 / C.fps; camFrame(q, A); } while (camQ.length && camQ[0].due <= t) { const f = camQ.shift(); camObserve(f.tx, f.ty, f.s, f.tcap); } }
      me.truth = { t, x: q.p[0], y: q.p[1], z: q.p[2], tilt: q.tilt };
      t += dt; fb.a = fb.p.slice(); fb.p = fb.b.slice();
    } };
  return me;
}

/* ───────────── a simulated phone, moved like a hand moves one ─────────────
   Used for "Watch Claude pour" and for testing. It does not touch the jug, the milk or the cup. It holds a rigid phone in space,
   moves its top edge (the spout) through a list of hand movements, works out what that phone's motion sensors would read
   (orientation, acceleration with and without gravity, with sensor noise, bias, attitude error and hand tremor), and delivers those
   readings as ordinary deviceorientation / devicemotion events. The app then has to track them exactly as it would a real phone.
   A movement is { d: seconds, x, y, z: where to bring the spout, in cm (right, away from you, up) from where the phone started,
   tilt: degrees from upright, wig: [amplitude cm, Hz] side-to-side wiggle, circ: [radius cm, Hz] }. Moves are minimum-jerk, as arms move. */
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
  function at(tt, dph, dcph) {
    let i = seg; while (i < segs.length - 1 && tt >= segs[i].t0 + segs[i].d) i++; while (i > 0 && tt < segs[i].t0) i--;
    const S = segs[i], u = mj((tt - S.t0) / S.d), L = (k) => S.a[k] + (S.b[k] - S.a[k]) * u, r = clamp((tt - S.t0) / .3, 0, 1);
    const wa = S.a.wig[0] + (S.b.wig[0] - S.a.wig[0]) * r, ca = S.a.circ[0] + (S.b.circ[0] - S.a.circ[0]) * r;
    const p = [L('x') + wa * Math.sin(ph + dph) + ca * Math.cos(cph + dcph), L('y') + ca * Math.sin(cph + dcph), L('z')];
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
  const me = { T, opt, truth: null, get t() { return t; }, get done() { return t >= T; },
    step(dt) {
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
      me.truth = { t, x: q.p[0], y: q.p[1], z: q.p[2], tilt: q.tilt };
      t += dt;
    } };
  return me;
}

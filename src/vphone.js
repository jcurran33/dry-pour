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
  // The simulated phone's back camera. Under the phone is a level bench with a pattern on it (opt.cam.tex: 'bench' = an ordinary busy
  // surface, 'plain' = nearly featureless). Thirty times a second the true position and orientation of the phone are used to draw what
  // a camera at its top edge would see, with a lens a little different from what the app assumes, grain, blur when it moves fast, a delay, and the odd lost frame.
  // The app is handed only that picture. h = how far the bench is below where the spout starts, cm.
  // The room around the bench can be put in too, because a real camera sees it: wall = a patterned wall that many cm in front of
  // where the phone starts (what the camera faces while the phone is upright); edge = the bench stops that many cm behind the start
  // and past it is the floor, 90 cm lower; box = things standing on the bench (their tops are 6 to 14 cm above it).
  const C = opt.cam ? Object.assign({ h: 22, fm: 1.06, delay: .07, tErr: .015, drop: .02, fps: 30, tex: 'bench', grain: 2, blur: 1, turn: 0, shade: 0, wall: 0, edge: 0, box: 0 }, opt.cam === true ? {} : opt.cam) : null;
  const rnc = mulberry(opt.seed + 7919);      // its own dice, so the motion sensors' noise is the same with or without it
  const camQ = []; let camNext = 0, tex = null; const TN = 512, TS = C && C.h > 60 ? .5 : .125;      // pattern tile: 512 x 512, cm per cell
  if (C) {
    tex = new Float32Array(TN * TN).fill(150); const plain = C.tex === 'plain';
    for (let k = 0; k < (plain ? 5 : 300); k++) { const cx = rnc() * TN, cy = rnc() * TN, r = 3 + 34 * rnc() * rnc(), a = (rnc() - .5) * (plain ? 24 : 110), hard = rnc() < .5, box = rnc() < .3;
      for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) { const d2 = ((x - cx) * (x - cx) + (y - cy) * (y - cy)) / (r * r);
        if (box || d2 < 1) tex[(y & 511) * TN + (x & 511)] += a * (hard || box ? 1 : 1 - d2); } }
    for (let i = 0; i < TN * TN; i++) tex[i] = clamp(tex[i] + (rnc() - .5) * (plain ? 3 : 22), 15, 240);
  }
  let camPrev = null;
  const boxes = C && C.box ? [[14, 26, -16, -4, 9], [10, 20, 6, 18, 14], [-8, 2, 12, 22, 6], [22, 34, -2, 8, 11]] : [];     // forward from, to; right from, to; height, cm
  function camShot(q, A) {
    if (rnc() < C.drop) return;
    const side = C.turn === 90 || C.turn === 270, W = side ? 240 : 180, H = side ? 180 : 240, f = CAMK.fk0 * 240 * C.fm, g = new Float32Array(W * H), o = CAMK.off, lum = 1 + .04 * Math.sin(t * 1.7);      // the exposure breathes a little
    // the shutter is open for a moment (C.blur of a sixtieth of a second), so a fast move smears the picture: three exposures are averaged
    const taps = C.blur > 0 && camPrev ? 3 : 1, P = [], room = C.wall || C.edge || C.box;
    for (let k = 0; k < taps; k++) { const u = taps > 1 ? 1 - C.blur * k / 2 : 1, mix = (a, b) => a.map((v, i) => b[i] + (v - b[i]) * u), B = camPrev || { p: q.p, X: A.X, Y: A.Y, Z: A.Z };
      const p = mix(q.p, B.p), X = mix(A.X, B.X), Y = mix(A.Y, B.Y), Z = mix(A.Z, B.Z);
      P.push({ X, Y, Z, c: [R0[0] * p[0] + F[0] * p[1] + X[0] * o[0] + Y[0] * o[1], R0[1] * p[0] + F[1] * p[1] + X[1] * o[0] + Y[1] * o[1], p[2] + C.h + X[2] * o[0] + Y[2] * o[1]] }); }
    for (let v = 0, i = 0; v < H; v++) for (let u = 0; u < W; u++, i++) {
      const dd = tkDir(C.turn, (u + .5 - W / 2) / f, -(v + .5 - H / 2) / f), dx = dd[0], dy = dd[1]; let sum = 0;
      for (const T of P) { const wz = T.X[2] * dx + T.Y[2] * dy - T.Z[2]; let val = 118;
        if (!room) { if (wz < -.03) { const s = T.c[2] / -wz;
          if (s < 500) { const X = (T.c[0] + s * (T.X[0] * dx + T.Y[0] * dy - T.Z[0])) / TS, Y = (T.c[1] + s * (T.X[1] * dx + T.Y[1] * dy - T.Z[1])) / TS, x0 = Math.floor(X), y0 = Math.floor(Y), fx = X - x0, fy = Y - y0, r0 = (y0 & 511) * TN, r1 = ((y0 + 1) & 511) * TN, a0 = x0 & 511, a1 = (x0 + 1) & 511;
            val = (tex[r0 + a0] * (1 - fx) + tex[r0 + a1] * fx) * (1 - fy) + (tex[r1 + a0] * (1 - fx) + tex[r1 + a1] * fx) * fy; } } }
        else { // with a room: the nearest thing along this line of sight, out of bench, floor past its edge, tops of things on it, and the wall
          const wx = T.X[0] * dx + T.Y[0] * dy - T.Z[0], wy = T.X[1] * dx + T.Y[1] * dy - T.Z[1], wf = wx * F[0] + wy * F[1], wr = wx * R0[0] + wy * R0[1], cf = T.c[0] * F[0] + T.c[1] * F[1], cr = T.c[0] * R0[0] + T.c[1] * R0[1];
          let s = 1e9, tx = 0, ty = 0, sc = TS;
          if (wz < -.03) { s = T.c[2] / -wz; tx = T.c[0] + s * wx; ty = T.c[1] + s * wy;
            if (C.edge && cf + s * wf < -C.edge) { s = (T.c[2] + 90) / -wz; tx = T.c[0] + s * wx + 37; ty = T.c[1] + s * wy + 11; sc = .5; }
            for (const b of boxes) { const sb = (T.c[2] - b[4]) / -wz, pf = cf + sb * wf, pr = cr + sb * wr; if (sb > 0 && sb < s && pf > b[0] && pf < b[1] && pr > b[2] && pr < b[3]) { s = sb; tx = pf * 1.3 + b[4] * 7; ty = pr * 1.3 + b[0]; sc = TS; } } }
          if (C.wall && wf > 1e-3) { const sw = (C.wall - cf) / wf; if (sw > 0 && sw < s) { s = sw; tx = cr + sw * wr + 300; ty = T.c[2] + sw * wz + 200; sc = TS * 2; } }
          if (s < 900) { const X = tx / sc, Y = ty / sc, x0 = Math.floor(X), y0 = Math.floor(Y), fx = X - x0, fy = Y - y0, r0 = (y0 & 511) * TN, r1 = ((y0 + 1) & 511) * TN, a0 = x0 & 511, a1 = (x0 + 1) & 511;
            val = (tex[r0 + a0] * (1 - fx) + tex[r0 + a1] * fx) * (1 - fy) + (tex[r1 + a0] * (1 - fx) + tex[r1 + a1] * fx) * fy; } }
        sum += val; }
      // the phone's own shadow under a ceiling light: a dark patch that stays put in the picture however the phone moves
      const sh = C.shade ? 1 - .45 * C.shade / (1 + Math.exp((Math.hypot(u - W * .5, v - H * .78) - H * .2) / 1.5)) : 1;
      g[i] = sum / taps * lum * sh + (rnc() + rnc() - 1) * 1.7 * C.grain * N;
    }
    camQ.push({ due: t + C.delay * (.8 + .4 * rnc()), tcap: t + C.tErr, g, w: W, h: H });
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
  const me = { T, opt, truth: null, get t() { return t; }, get done() { return t >= T; },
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
      if (C) { if (t >= camNext) { camNext += 1 / C.fps; camShot(q, A); } camPrev = { p: q.p.slice(), X: A.X, Y: A.Y, Z: A.Z }; while (camQ.length && camQ[0].due <= t) { const f = camQ.shift(); camSight(f.g, f.w, f.h, f.tcap); } }
      me.truth = { t, x: q.p[0], y: q.p[1], z: q.p[2], tilt: q.tilt };
      t += dt; fb.a = fb.p.slice(); fb.p = fb.b.slice();
    } };
  return me;
}

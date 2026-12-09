/* ───────────── input: where the phone is, measured by its back camera ─────────────
   Motion sensors cannot tell a phone being lowered slowly from their own drift. The back camera can: tipped forward to pour, it looks
   down at the bench under the phone, and track.js turns how that picture moves into how the phone moved, as a fraction of its height
   above the bench. To turn fractions into centimetres the app needs that height. It gets it by comparing the two measurements whenever
   the phone moves briskly in any direction (circling, a wiggle, the drop to the surface): the motion sensors feel that in real
   units, the camera sees the same move as a fraction.
   The picture never leaves the phone and is never kept: each frame is shrunk, measured and thrown away. */
const CAMK = { fk: .72, fk0: .72, lat: .07, off: [2.2, -1.5], h0: 25, gx: .08, down: .64, up: .574, near: .59 };     // gx: how fast the camera must see the phone move, in heights per second, for the moment to count towards the height (see sclSight); focal length as a share of the frame's long side (first guess: an iPhone's main camera; refined in track.js); assumed capture delay, s; camera's place from the middle of the top edge, cm (right, up the phone); first guess at the height above the bench, cm
const tNow = () => replay ? replay.t : performance.now() / 1000, camAge = () => tNow() - cam.seen;
const scl = { v: [0, 0, 0], gl: [0, 0, 0], hp: [0, 0, 0], dg: [0, 0, 0], ys: [0, 0, 0], yl: [0, 0, 0], hist: [], on: false, xl: [0, 0, 1], xh: [0, 0, 0], dx: [0, 0, 0], dxl: [0, 0, 0], xn: [0, 0, 0], ax: [], fast: 0, t: 0, maps: 0, Sxx: 0, Sxy: [], lag: 5 };
// how late the camera's pictures might really be against the time the app assumes, in seconds: each is tried (see sclSight)
const SLAG = [-.15, -.12, -.09, -.06, -.03, 0, .03, .06];
function sclReset() {
  for (const k of ['v', 'dg', 'ys', 'yl', 'xh', 'dx', 'dxl']) scl[k] = [0, 0, 0]; scl.hist = []; scl.on = false; scl.t = 0; scl.maps = -1; scl.w = [0, 0, 0];
  let h0 = CAMK.h0; if (!replay) try { const v = +localStorage.getItem('drypour.bench1'); if (v > 12 && v < 90) h0 = v; } catch (e) {}      // people hold the phone at much the same height each time: start from last time's figure
  const s0 = .0064; scl.Sxx = s0; scl.Sxy = SLAG.map(() => s0 * h0); scl.lag = 5; cam.H = h0; scl.resets = 0; scl.fast = 0;
  scl.ax = [0, 1, 2].map(() => ({ xx: 0, xy: SLAG.map(() => 0) }));         // the same sums kept per direction and never faded, for the movement test's report       // to begin with: 25 cm, held about as firmly as a third of a second of movement would
}
// called with every motion-sensor reading (a = acceleration east, north, up, m/s^2): the camera's speed in each direction as the
// motion sensors feel it (cm/s), with slow drift removed. Only brisk movement survives, which is the part these sensors get right.
function sclMotion(a, o, dt) {
  const T1 = .5, T2 = 1.5, r0 = CAMK.off[0], r1 = JUG.L + CAMK.off[1], y = [0, 0, 0];
  for (let i = 0; i < 3; i++) {
    const g = o.X[i] * r0 + o.Y[i] * r1;                                 // the camera's place relative to the middle of the phone
    if (!scl.on) { scl.gl[i] = g; scl.hp[i] = 0; }
    scl.v[i] += a[i] * 100 * dt - scl.v[i] * dt / T1;
    scl.gl[i] += (g - scl.gl[i]) * dt / T1; const hp = g - scl.gl[i], d = (hp - scl.hp[i]) / dt; scl.hp[i] = hp;
    scl.ys[i] += (scl.v[i] + d - scl.ys[i]) * Math.min(1, dt / .04); scl.yl[i] += (scl.ys[i] - scl.yl[i]) * dt / T2; y[i] = scl.ys[i] - scl.yl[i];
  }
  scl.on = true; scl.hist.push({ t: tNow(), y }); if (scl.hist.length > 90) scl.hist.shift();
}
// called with every camera sighting: the same speeds as the camera sees them (in heights per second); the ratio of the two is the height in cm
function sclSight(X, tcap) {
  const T1 = .5, T2 = 1.5, dt = tcap - scl.t; scl.t = tcap;
  if (scl.maps !== TK.maps || !(dt > .005 && dt < .25)) { scl.maps = TK.maps; scl.xl = X.slice(); scl.xh = [0, 0, 0]; scl.dx = [0, 0, 0]; scl.dxl = [0, 0, 0]; scl.w = [0, 0, 0]; scl.skip = 6; scl.resets = (scl.resets || 0) + 1; return; }
  // the sensors' speeds at the moment the picture was taken, and at a few moments either side in case the pictures are older or newer
  // than assumed
  const ys = SLAG.map(L => { for (let i = scl.hist.length - 1; i >= 0; i--) if (scl.hist[i].t <= tcap + L) return scl.hist[i].y; return null; }), have = !ys.some(v => !v);
  // (The bench does not move, so what has been learned is kept for minutes, not seconds: on a real phone single moves gave figures
  // anywhere from 24 to 45 cm, and only their average is worth having.)
  const k = Math.exp(-dt / 300), kw = Math.exp(-dt / .5); let fast = false;
  for (let i = 0; i < 3; i++) {
    scl.xl[i] += (X[i] - scl.xl[i]) * dt / T1; const hp = X[i] - scl.xl[i]; scl.dx[i] += ((hp - scl.xh[i]) / dt - scl.dx[i]) * Math.min(1, dt / .04); scl.xh[i] = hp;
    scl.dxl[i] += (scl.dx[i] - scl.dxl[i]) * dt / T2; const x = scl.dx[i] - scl.dxl[i];
    if (Math.abs(x) > .9) fast = true;
    scl.xn[i] = x; }
  // (frames in a move faster than nine tenths of the height per second are only counted, for the test report. Leaving them out was tried:
  // the first quick move then taught the distance from its slow ends alone, and a 10 cm drop read 17 until the next move.)
  if (fast) scl.fast++;
  for (let i = 0; i < 3; i++) { const x = scl.xn[i];
    if (!have || scl.skip) continue;
    scl.ax[i].xx += x * x * dt; for (let j = 0; j < SLAG.length; j++) scl.ax[i].xy[j] += x * ys[j][i] * dt;
    // A moment counts when the CAMERA saw clear movement over the last half second (a twelfth of the height per second or more).
    // The choice is made on the camera's side alone because that is the clean measurement. Choosing moments by what the sensors
    // felt, or by how well the two agreed, picks out the moments when the sensors' noise happened to point the same way as the
    // movement, and that made slow or small movements read up to twice their size.
    scl.w[i] = scl.w[i] * kw + x * x * dt;
    if (scl.w[i] > CAMK.gx * CAMK.gx * .5) { scl.Sxx = scl.Sxx * k + x * x * dt; for (let j = 0; j < SLAG.length; j++) scl.Sxy[j] = scl.Sxy[j] * k + x * ys[j][i] * dt; }
  }
  if (scl.skip) scl.skip--;
  // The height is how much sensor speed goes with each unit of camera speed. The sensors' side is the noisy one, and noise there
  // averages out of this ratio. It is worked out for each possible lateness of the pictures and the best match is used.
  let m = 5; for (let j = 0; j < SLAG.length; j++) if (scl.Sxy[j] > scl.Sxy[m] * 1.02) m = j; scl.lag = m;
  if (scl.Sxy[m] > 0) cam.H += (clamp(scl.Sxy[m] / scl.Sxx, 8, 250) - cam.H) * Math.min(1, dt / .25);
}
// One picture from the back camera: g = its brightness, w x h pixels, taken at time tcap.
// the way the phone was pointing at time t: between the two orientation readings either side of it
function oAt(t) {
  const n = ohist.length; if (!n) return null;
  let i = n - 1; while (i > 0 && ohist[i].t > t) i--;
  const a = ohist[i], b = ohist[i + 1], A = a.o || (a.o = rotOf(a.a, a.b, a.g));
  if (!b || !(t > a.t)) return A;
  const B = b.o || (b.o = rotOf(b.a, b.b, b.g)), k = clamp((t - a.t) / (b.t - a.t), 0, 1), mix = (u, v) => [u[0] + (v[0] - u[0]) * k, u[1] + (v[1] - u[1]) * k, u[2] + (v[2] - u[2]) * k];
  const X = mix(A.X, B.X), Y = mix(A.Y, B.Y), Zc = mix(A.Zc, B.Zc), fx = Y[0] - Zc[0], fy = Y[1] - Zc[1], m = Math.hypot(fx, fy) || 1;
  return { X, Y, Zc, F: [fx / m, fy / m] };
}
function camSight(g, w, h, tcap) {
  // How old the pictures really are is learned from the pictures (track.js, tkLate) and taken off here.
  if (cam.lateT != null && cam.late !== cam.lateT) { const gap = cam.lateT - (cam.late || 0);
    // A new figure is taken up when the bench is not being followed, so that nothing shifts under a pour. Only a big error (28 ms or more) is put right at once, eased in.
    if (!TK.map) { cam.late = cam.lateT; cam.slew = false; }
    else { if (Math.abs(gap) >= .028) cam.slew = true; if (cam.slew) { cam.late = (cam.late || 0) + clamp(gap, -.0004, .0004); if (Math.abs(cam.lateT - cam.late) < .001) { cam.late = cam.lateT; cam.slew = false; } } } }
  tcap -= cam.late || 0;
  // the orientation the phone had when the frame was taken, not the one it has now
  const o = oAt(tcap);
  if (!o) return;
  cam.frames++;
  // the same for a few moments either side, to test whether the pictures are older or newer than they are being taken to be
  TK.alt = ohist[ohist.length - 1].t >= tcap + TLATE[TLATE.length - 1] ? TLATE.map(d => oAt(tcap + d)) : null;
  // the surface has to be followed for a third of a second on end before the camera is believed: a lock that comes and goes is worse than none
  if (!tkFrame(g, w, h, o) || TK.n < 12) { cam.ok = false; cam.run = 0; return; }
  const r = CAMK.off, lev = [o.X[0] * r[0] + o.Y[0] * r[1], o.X[1] * r[0] + o.Y[1] * r[1], o.X[2] * r[0] + o.Y[2] * r[1]];     // from the spout to the camera, cm
  const sx = (cfg.invX ? -1 : 1) * cfg.scale, sy = (cfg.invY ? -1 : 1) * cfg.scale, sz = (cfg.invZ ? -1 : 1) * cfg.scale;
  if (cam.u0 && cam.maps !== TK.maps) {
    // The surface was lost for a moment (a very fast move blurs the picture) and has been found again (this is done at the first look, before the camera is believed again). The camera cannot know how far
    // the phone travelled in between; the motion sensors can, and fast moves are what they are good at. So the camera carries on
    // from where the blended estimate had got to when this frame was taken.
    cam.maps = TK.maps;
    if (!cam.ref) cam.u0 = null;
    else { let w = fus.e; for (let i = fus.h.length - 1; i >= 0; i--) if (fus.h[i].t <= tcap) { w = fus.h[i].e; break; }
      const p0 = (w[0] + cam.ref[0]) / sx, p1 = (w[1] + cam.ref[1]) / sy, U = (w[2] + cam.ref[2]) / sz, F = cam.F, H = cam.H, E = p0 * F[1] + p1 * F[0], N = -p0 * F[0] + p1 * F[1];
      tkAnchor(cam.u0[2] + (U + lev[2] - cam.l0[2]) / H, cam.u0[0] + (E + lev[0] - cam.l0[0]) / H, cam.u0[1] + (N + lev[1] - cam.l0[1]) / H); }
  }
  // The camera's starting point is noted at the first good look at the surface after milk starts to flow and the jug has stopped being
  // tipped quickly (while it turns fast, a frame matched to an orientation even a hundredth of a second out is a poor measurement).
  // It is only used once the camera is believed, a third of a second later, but it counts from this moment.
  if (cam.c0 && cam.c0.maps !== TK.maps) cam.c0 = null;
  if (!cam.u0 && !cam.c0 && flowed && !TK.prov && !(mo.gyro > 25 && tNow() - cam.tFlow < .7)) { const F = mo.F0, c = Math.cos(TK.rot), s = Math.sin(TK.rot); cam.c0 = { maps: TK.maps, u0: [TK.Bt[0], TK.Bt[1], TK.A], l0: lev, F: [F[0] * c - F[1] * s, F[0] * s + F[1] * c], t: tcap }; }
  if (++cam.run < 10) return;
  sclSight([TK.Bt[0], TK.Bt[1], TK.A], tcap);
  if (!cam.u0) { if (!cam.c0) return; cam.maps = TK.maps; cam.u0 = cam.c0.u0; cam.l0 = cam.c0.l0; cam.F = cam.c0.F; cam.t0 = cam.c0.t; cam.c0 = null; }
  const H = cam.H, E = H * (TK.Bt[0] - cam.u0[0]) - (lev[0] - cam.l0[0]), N = H * (TK.Bt[1] - cam.u0[1]) - (lev[1] - cam.l0[1]), U = H * (TK.A - cam.u0[2]) - (lev[2] - cam.l0[2]), F = cam.F;
  const p = [(E * F[1] - N * F[0]) * sx, (E * F[0] + N * F[1]) * sy, U * sz];
  if (!(isFinite(p[0]) && isFinite(p[1]) && isFinite(p[2]))) { cam.ok = false; cam.run = 0; cam.u0 = null; tkReset(); sclReset(); return; }
  cam.p = p;
  cam.tcap = tcap; cam.seen = tNow(); cam.ok = true; cam.n++;
}
async function startCamera() {
  if (cam.on) return true;
  if (cam.starting) return cam.starting;
  cam.err = '';
  return cam.starting = (async () => {
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('no camera access here');
      let stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } } });
      // Newer iPhones offer a combined back camera that swaps lenses when something is close, which makes the picture jump. If that is
      // what was handed over and the plain main camera is on offer too, use that instead.
      try { const lab = (stream.getVideoTracks()[0] || {}).label || '', odd = /dual|triple|ultra|tele/i;
        if (odd.test(lab)) { const d = (await navigator.mediaDevices.enumerateDevices()).find(d => d.kind === 'videoinput' && /back|rear/i.test(d.label) && !odd.test(d.label));
          if (d) { const s2 = await navigator.mediaDevices.getUserMedia({ audio: false, video: { deviceId: { exact: d.deviceId }, width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } } }); stream.getTracks().forEach(t => t.stop()); stream = s2; } }
      } catch (e) {}
      cam.stream = stream; cam.label = ((stream.getVideoTracks()[0] || {}).label || '').slice(0, 40);
      // In dim light (and a phone held over a bench shades it) the camera slows to about 20 frames a second with long, blurred
      // exposures. Ask it not to go below 30. If it will not have that, carry on as it is.
      try { const tr = stream.getVideoTracks()[0]; await tr.applyConstraints({ frameRate: { min: 30, ideal: 60 } }); } catch (e) { cam.fpsAsk = String(e && (e.name || e.message) || e).slice(0, 40); }
      try { const st = stream.getVideoTracks()[0].getSettings(); cam.set = [st.width, st.height, Math.round(st.frameRate || 0)]; } catch (e) {}
      const v = cam.video = document.createElement('video'); v.playsInline = true; v.muted = true; v.autoplay = true; v.setAttribute('playsinline', ''); v.setAttribute('muted', '');
      // kept on the page (but out of sight): some phones stop feeding a video that is not part of the page
      v.style.cssText = 'position:fixed;left:0;bottom:0;width:2px;height:2px;opacity:0;pointer-events:none'; document.body.appendChild(v);
      v.srcObject = stream; await v.play();
      if (cam.stream !== stream) return false;
      cam.cv = document.createElement('canvas'); cam.cx = cam.cv.getContext('2d', { willReadFrequently: true });
      tkReset(); tkCalLoad(); sclReset(); clkReset(); cam.late = 0; cam.lateN = 0; try { const v = +localStorage.getItem('drypour.age1'); if (v > -70 && v < 200) cam.late = v / 1000; } catch (e) {} cam.lateT = cam.late; cam.on = true; cam.ok = false; cam.u0 = null; cam.n = cam.frames = 0; camLoop(); return true;
    } catch (e) { cam.err = e && (e.name === 'NotAllowedError' ? 'camera permission was not given' : e.message || e.name) || 'failed'; stopCamera(); return false; }
    finally { cam.starting = null; }
  })();
}
function stopCamera() {
  if (cam.on && !cam.sim && TK.Jn > 250) tkCalSave();
  if (cam.on && !cam.sim && cam.lateN > 0) try { localStorage.setItem('drypour.age1', String(Math.round(cam.lateT * 1000))); } catch (e) {}
  if (cam.on && !cam.sim && scl.Sxx > .15) try { localStorage.setItem('drypour.bench1', String(Math.round(cam.H * 10) / 10)); } catch (e) {}
  cam.on = cam.ok = false; cam.seen = -9;
  if (cam.stream) { cam.stream.getTracks().forEach(t => t.stop()); cam.stream = null; }
  if (cam.video) { try { cam.video.srcObject = null; cam.video.remove(); } catch (e) {} }
  cam.video = null;
}
/* When was this picture taken? Everything downstream depends on the answer: a picture is matched to the way the phone was pointing
   at that moment, and to what the motion sensors felt then. Some browsers report it with each frame. That report is used only when
   it is believable (a little before now, on the same clock). On an iPhone the first real run showed it cannot be relied on: the
   bench distance was never learned and the lens figure was dragged off, both signs of pictures being given wrong or repeated times.
   Otherwise the picture is taken to be 70 ms old. And no two pictures are ever given the same time, or times that run backwards.
   (Second real run: the iPhone's reports turned out to be on the right clock but only about 19 ms old on average, which is
   when the frame reached the browser, not when the lens saw it. Matching against the motion sensors put the true age nearer
   60 ms. So a report is used for the frame-to-frame rhythm it gives, and the age is made up to 70 ms on average.) */
const clk = { lat: null, n: 0, cb: 0, tm: 0, capN: 0, capOk: 0, lo: 1e9, hi: -1e9, odd: [], fix: 0, lastNow: 0, lastT: 0, gap: 0 };
function clkReset() { Object.assign(clk, { lat: null, n: 0, cb: 0, tm: 0, capN: 0, capOk: 0, lo: 1e9, hi: -1e9, odd: [], fix: 0, lastNow: 0, lastT: 0, gap: 0 }); }
function frameTime(now, cap) {          // both in ms on the page's clock; returns seconds
  clk.n++;
  const AGE = CAMK.lat * 1000; let t = now - AGE;
  if (cap != null && isFinite(cap)) {
    const late = now - cap; clk.capN++; if (late < clk.lo) clk.lo = late; if (late > clk.hi) clk.hi = late;
    if (late > -5 && late < 300) { clk.capOk++; clk.lat = clk.lat == null ? late : clk.lat + (late - clk.lat) * (clk.capOk < 10 ? .3 : .05); t = cap - Math.max(0, AGE - clk.lat); }
    else if (clk.odd.length < 6) clk.odd.push(Math.round(late));
  }
  if (clk.lastNow) { clk.gap += (now - clk.lastNow - clk.gap) * .05;
    if (!(t - clk.lastT > 4)) { t = clk.lastT + clamp(now - clk.lastNow, 5, 250); clk.fix++; } }
  clk.lastNow = now; clk.lastT = t; return t / 1000;
}
function camLoop() {
  const v = cam.video; let last = -1, fpsT = performance.now(), fpsN = 0, cbAt = -1e9;
  const take = (now, cap, viaCb) => {
    const vw = v.videoWidth, vh = v.videoHeight;
    if (!vw || !vh || v.readyState < 2) return;
    cam.vw = vw; cam.vh = vh; if (++fpsN && now - fpsT > 1000) { cam.fps = Math.round(fpsN * 1000 / (now - fpsT)); fpsT = now; fpsN = 0; }
    if (cap != null) cam.cap = true; if (viaCb) clk.cb++; else clk.tm++;
    try {
      // shrink to a small grey picture: 240 pixels on the long side is plenty, and keeps this quick
      const k = 240 / Math.max(vw, vh), w = Math.round(vw * k), h = Math.round(vh * k), cv = cam.cv;
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
      cam.cx.drawImage(v, 0, 0, w, h);
      const d = cam.cx.getImageData(0, 0, w, h).data, g = new Float32Array(w * h);
      for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = d[j] * .3 + d[j + 1] * .59 + d[j + 2] * .11;
      TK.scr = (screen.orientation && screen.orientation.angle) || 0; TK.ang = (TK.scr + TK.off) % 360;        // the picture follows the way the screen is turned; the motion sensors do not (track.js checks this against the gyroscope)
      camSight(g, w, h, frameTime(now, cap));
    } catch (e) { cam.err = String(e && e.message || e).slice(0, 80); }
  };
  // Where the browser announces each new frame, the frame is measured there and then, once. Where it does not (or stops), a timer
  // watches for the picture changing.
  if (v.requestVideoFrameCallback) { const cb = (now, meta) => { if (cam.video !== v || !cam.on) return; v.requestVideoFrameCallback(cb);
      const pn = performance.now(); if (!(Math.abs(pn - now) < 200)) now = pn;
      cbAt = pn; last = v.currentTime; take(now, meta && meta.captureTime != null ? meta.captureTime : null, true); }; v.requestVideoFrameCallback(cb); }
  const tick = () => {
    if (cam.video !== v || !cam.on) return;
    setTimeout(tick, 25);
    const now = performance.now();
    if (now - cbAt < 150 || v.currentTime === last) return;
    last = v.currentTime; take(now, null, false);
  };
  tick();
}
// a small live view of what the camera is following, so you can see that it is tracking: a dot on every patch it is using
function drawCamView(cv) {
  const src = cam.cv, c = cv.getContext('2d'), W = cv.width, H = cv.height;
  c.fillStyle = '#06161a'; c.fillRect(0, 0, W, H);
  if (!src || !src.width) return;
  const s = Math.max(W / src.width, H / src.height), dw = src.width * s, dh = src.height * s, ox = (W - dw) / 2, oy = (H - dh) / 2;
  c.globalAlpha = .8; c.drawImage(src, ox, oy, dw, dh); c.globalAlpha = 1;
  for (const p of TK.pts) { if (!p.q || !p.n) continue; c.fillStyle = p.w > 0 ? '#ffb240' : '#7a8a8c'; c.fillRect(ox + p.x * s - 1, oy + p.y * s - 1, 2, 2); }
}
document.addEventListener('visibilitychange', () => { if (document.hidden && cam.on && !cam.sim) stopCamera(); });

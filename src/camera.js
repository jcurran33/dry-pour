/* ───────────── input: where the phone is, measured by its back camera ─────────────
   Motion sensors cannot tell a phone being lowered slowly from their own drift. The back camera can: tipped forward to pour, it looks
   down at the bench under the phone, and track.js turns how that picture moves into how the phone moved, as a fraction of its height
   above the bench. To turn fractions into centimetres the app needs that height. It gets it by comparing the two measurements whenever
   the phone moves briskly in any direction (circling, a wiggle, the drop to the surface): the motion sensors feel that in real
   units, the camera sees the same move as a fraction.
   The picture never leaves the phone and is never kept: each frame is shrunk, measured and thrown away. */
const CAMK = { fk: .72, fk0: .72, lat: .07, off: [2.2, -1.5], h0: 25, gx: .08, down: .64, up: .574, near: .59 };     // gx: how fast the camera must see the phone move, in heights per second, for the moment to count towards the height (see sclSight); focal length as a share of the frame's long side (first guess: an iPhone's main camera; refined in track.js); assumed capture delay, s; camera's place from the middle of the top edge, cm (right, up the phone); first guess at the height above the bench, cm
const tNow = () => replay ? replay.t : performance.now() / 1000, camAge = () => tNow() - cam.seen;
const scl = { v: [0, 0, 0], gl: [0, 0, 0], hp: [0, 0, 0], dg: [0, 0, 0], ys: [0, 0, 0], yl: [0, 0, 0], hist: [], on: false, xl: [0, 0, 1], xh: [0, 0, 0], dx: [0, 0, 0], dxl: [0, 0, 0], t: 0, maps: 0, Sxx: 0, Sxy: [], lag: 5 };
// how late the camera's pictures might really be against the time the app assumes, in seconds: each is tried (see sclSight)
const SLAG = [-.15, -.12, -.09, -.06, -.03, 0, .03, .06];
function sclReset() {
  for (const k of ['v', 'dg', 'ys', 'yl', 'xh', 'dx', 'dxl']) scl[k] = [0, 0, 0]; scl.hist = []; scl.on = false; scl.t = 0; scl.maps = -1; scl.w = [0, 0, 0];
  const s0 = .0064; scl.Sxx = s0; scl.Sxy = SLAG.map(() => s0 * CAMK.h0); scl.lag = 5; cam.H = CAMK.h0;       // to begin with: 25 cm, held about as firmly as a third of a second of movement would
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
  const k = Math.exp(-dt / 40), kw = Math.exp(-dt / .5);
  for (let i = 0; i < 3; i++) {
    scl.xl[i] += (X[i] - scl.xl[i]) * dt / T1; const hp = X[i] - scl.xl[i]; scl.dx[i] += ((hp - scl.xh[i]) / dt - scl.dx[i]) * Math.min(1, dt / .04); scl.xh[i] = hp;
    scl.dxl[i] += (scl.dx[i] - scl.dxl[i]) * dt / T2; const x = scl.dx[i] - scl.dxl[i];
    if (!have || scl.skip) continue;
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
function camSight(g, w, h, tcap) {
  // the orientation the phone had when the frame was taken, not the one it has now
  let q = null; for (let i = ohist.length - 1; i >= 0; i--) { q = ohist[i]; if (q.t <= tcap) break; }
  if (!q) return;
  const o = rotOf(q.a, q.b, q.g); cam.frames++;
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
      const v = cam.video = document.createElement('video'); v.playsInline = true; v.muted = true; v.autoplay = true; v.setAttribute('playsinline', ''); v.setAttribute('muted', '');
      // kept on the page (but out of sight): some phones stop feeding a video that is not part of the page
      v.style.cssText = 'position:fixed;left:0;bottom:0;width:2px;height:2px;opacity:0;pointer-events:none'; document.body.appendChild(v);
      v.srcObject = stream; await v.play();
      if (cam.stream !== stream) return false;
      cam.cv = document.createElement('canvas'); cam.cx = cam.cv.getContext('2d', { willReadFrequently: true });
      tkReset(); tkCalLoad(); sclReset(); clkReset(); cam.on = true; cam.ok = false; cam.u0 = null; cam.n = cam.frames = 0; camLoop(); return true;
    } catch (e) { cam.err = e && (e.name === 'NotAllowedError' ? 'camera permission was not given' : e.message || e.name) || 'failed'; stopCamera(); return false; }
    finally { cam.starting = null; }
  })();
}
function stopCamera() {
  if (cam.on && !cam.sim && TK.Jn > 250) tkCalSave();
  cam.on = cam.ok = false; cam.seen = -9;
  if (cam.stream) { cam.stream.getTracks().forEach(t => t.stop()); cam.stream = null; }
  if (cam.video) { try { cam.video.srcObject = null; cam.video.remove(); } catch (e) {} }
  cam.video = null;
}
/* When was this picture taken? Everything downstream depends on the answer: a picture is matched to the way the phone was pointing
   at that moment, and to what the motion sensors felt then. Some browsers report it with each frame. That report is used only when
   it is believable (a little before now, on the same clock). On an iPhone the first real run showed it cannot be relied on: the
   bench distance was never learned and the lens figure was dragged off, both signs of pictures being given wrong or repeated times.
   Otherwise the picture is taken to be as old as believable reports have been running, or 70 ms. And no two pictures are ever
   given the same time, or times that run backwards. */
const clk = { lat: 70, n: 0, cb: 0, tm: 0, capN: 0, capOk: 0, lo: 1e9, hi: -1e9, odd: [], fix: 0, lastNow: 0, lastT: 0, gap: 0 };
function clkReset() { Object.assign(clk, { lat: CAMK.lat * 1000, n: 0, cb: 0, tm: 0, capN: 0, capOk: 0, lo: 1e9, hi: -1e9, odd: [], fix: 0, lastNow: 0, lastT: 0, gap: 0 }); }
function frameTime(now, cap) {          // both in ms on the page's clock; returns seconds
  clk.n++;
  let t = now - clk.lat;
  if (cap != null && isFinite(cap)) {
    const late = now - cap; clk.capN++; if (late < clk.lo) clk.lo = late; if (late > clk.hi) clk.hi = late;
    if (late > 5 && late < 300) { clk.capOk++; clk.lat += (late - clk.lat) * (clk.capOk < 10 ? .3 : .05); t = cap; }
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

/* ───────────── input: where the phone is, measured by its front camera ─────────────
   Motion sensors cannot tell a phone being lowered slowly from their own drift. The front camera can: while you look at the screen it
   sees your face. Your eyes are a known distance apart, so how far apart they appear gives the distance to your head, and where they
   appear gives the direction. Turned by the phone's measured orientation, that is where the top of the phone (the camera sits at the
   spout) is relative to your head: up, sideways and forward, in centimetres, with nothing to drift.
   The picture never leaves the phone: it is read frame by frame here and thrown away. */
const CAMK = { ipd: 6.3, fk: .75, lat: .07 };          // eye spacing, cm; focal length as a share of the frame's long side; capture delay assumed when the browser does not report it, s
const tNow = () => replay ? replay.t : performance.now() / 1000, camAge = () => tNow() - cam.seen;
// One sighting of the face: tx, ty = where the midpoint of the eyes is in the picture (right and down positive, in units of focal
// length), s = eye spacing in the same units, tcap = when the frame was taken.
function camObserve(tx, ty, s, tcap) {
  if (!(s > .02 && s < 1.2)) return;
  // the orientation the phone had when the frame was taken, not the one it has now
  let h = null; for (let i = ohist.length - 1; i >= 0; i--) { h = ohist[i]; if (h.t <= tcap) break; }
  if (!h) return;
  const o = rotOf(h.a, h.b, h.g), Z = CAMK.ipd / s, fx = -tx * Z, fy = -ty * Z, fz = Z;             // the face in the phone's own axes
  const E = -(o.X[0] * fx + o.Y[0] * fy + o.Zc[0] * fz), N = -(o.X[1] * fx + o.Y[1] * fy + o.Zc[1] * fz), U = -(o.X[2] * fx + o.Y[2] * fy + o.Zc[2] * fz);
  const F = cam.F || mo.F0, k = cfg.scale;
  cam.p = [(E * F[1] - N * F[0]) * (cfg.invX ? -1 : 1) * k, (E * F[0] + N * F[1]) * (cfg.invY ? -1 : 1) * k, U * (cfg.invZ ? -1 : 1) * k];
  cam.tcap = tcap; cam.seen = tNow(); cam.ok = true; cam.n++; cam.dist = Z;
}
// the face detector (about 15 MB the first time, then cached by the browser); fetched as soon as Phone mode is chosen
function loadDetector() {
  return cam.loading || (cam.loading = (async () => {
    const base = p => new URL('vendor/mediapipe/' + p, document.baseURI).href;
    const vis = await import(base('vision_bundle.mjs')), files = await vis.FilesetResolver.forVisionTasks(base('wasm'));
    return vis.FaceDetector.createFromOptions(files, { baseOptions: { modelAssetPath: base('blaze_face_short_range.tflite'), delegate: 'CPU' }, runningMode: 'VIDEO', minDetectionConfidence: .5 });
  })().catch(e => { cam.loading = null; throw e; }));
}
async function startCamera() {
  if (cam.on) return true;
  if (cam.starting) return cam.starting;
  cam.err = '';
  return cam.starting = (async () => {
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('no camera access here');
      const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: 480 }, height: { ideal: 640 }, frameRate: { ideal: 30 } } });
      cam.stream = stream;
      const v = cam.video = document.createElement('video'); v.playsInline = true; v.muted = true; v.autoplay = true; v.setAttribute('playsinline', ''); v.setAttribute('muted', '');
      // kept on the page (but out of sight): some phones stop feeding a video that is not part of the page
      v.style.cssText = 'position:fixed;left:0;bottom:0;width:2px;height:2px;opacity:0;pointer-events:none'; document.body.appendChild(v);
      v.srcObject = stream; await v.play();
      cam.det = await loadDetector();
      if (cam.stream !== stream) return false;                                   // switched off while the detector was loading
      cam.on = true; cam.ok = false; cam.n = cam.frames = 0; camLoop(); return true;
    } catch (e) { cam.err = e && (e.name === 'NotAllowedError' ? 'camera permission was not given' : e.message || e.name) || 'failed'; stopCamera(); return false; }
    finally { cam.starting = null; }
  })();
}
function stopCamera() {
  cam.on = cam.ok = false; cam.seen = -9;
  if (cam.stream) { cam.stream.getTracks().forEach(t => t.stop()); cam.stream = null; }
  cam.det = null;
  if (cam.video) { try { cam.video.srcObject = null; cam.video.remove(); } catch (e) {} }
  cam.video = null; cam.kp = null;
}
function camLoop() {
  const v = cam.video; let last = -1, fresh = null;
  // where the browser reports exactly when each frame was taken, use that; everywhere else assume the usual delay
  if (v.requestVideoFrameCallback) { const cb = (now, meta) => { if (cam.video !== v) return; fresh = { now, cap: meta && meta.captureTime }; v.requestVideoFrameCallback(cb); }; v.requestVideoFrameCallback(cb); }
  const tick = () => {
    if (cam.video !== v || !cam.on) return;
    setTimeout(tick, 30);
    const w = v.videoWidth, h = v.videoHeight, now = performance.now();
    if (!w || !h || v.readyState < 2 || v.currentTime === last) return;
    last = v.currentTime;
    try {
      const r = cam.det.detectForVideo(v, now), d = r.detections && r.detections[0]; cam.frames++;
      if (d && d.keypoints && d.keypoints.length > 1) {
        const f = CAMK.fk * Math.max(w, h), re = d.keypoints[0], le = d.keypoints[1];
        cam.kp = d.keypoints; cam.kpT = now;
        let tx = ((re.x + le.x) / 2 * w - w / 2) / f, ty = ((re.y + le.y) / 2 * h - h / 2) / f;
        // the picture follows the way the screen is turned; the motion sensors do not, so turn the sighting back to the phone's own axes
        const ang = (screen.orientation && screen.orientation.angle) || 0;
        if (ang === 90) [tx, ty] = [ty, -tx]; else if (ang === 270) [tx, ty] = [-ty, tx]; else if (ang === 180) [tx, ty] = [-tx, -ty];
        camObserve(tx, ty, Math.hypot((re.x - le.x) * w, (re.y - le.y) * h) / f, (fresh && fresh.cap && now - fresh.now < 50 ? fresh.cap : now - CAMK.lat * 1000) / 1000);
      } else if (now - (cam.kpT || 0) > 400) cam.kp = null;
    } catch (e) { cam.err = String(e && e.message || e).slice(0, 80); }
  };
  tick();
}
// a small live view of what the camera has locked on to, so you can see that it is tracking you
function drawCamView(cv) {
  const v = cam.video, c = cv.getContext('2d'), W = cv.width, H = cv.height;
  c.fillStyle = '#06161a'; c.fillRect(0, 0, W, H);
  if (!v || !v.videoWidth) return;
  c.save(); c.translate(W, 0); c.scale(-1, 1);                                  // mirrored, like a selfie preview
  const s = Math.max(W / v.videoWidth, H / v.videoHeight), dw = v.videoWidth * s, dh = v.videoHeight * s, ox = (W - dw) / 2, oy = (H - dh) / 2;
  c.globalAlpha = .75; c.drawImage(v, ox, oy, dw, dh); c.globalAlpha = 1;
  if (cam.kp && camAge() < .5) { c.fillStyle = '#ffb240'; for (let i = 0; i < 2; i++) { c.beginPath(); c.arc(ox + cam.kp[i].x * dw, oy + cam.kp[i].y * dh, 2.5, 0, 7); c.fill(); } }
  c.restore();
}
document.addEventListener('visibilitychange', () => { if (document.hidden && cam.on && !cam.sim) stopCamera(); });

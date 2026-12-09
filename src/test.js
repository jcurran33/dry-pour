/* ───────────── movement test ─────────────
   A way to check the tracking on its own, with no milk. The phone is tipped over the bench as when pouring, the app asks for one plain
   move at a time by a known distance (10 cm), and shows what it measured. Nothing is smoothed or helped along here: what is shown is
   the raw estimate the jug is placed from. The results, and a five-times-a-second record of what the camera and the motion sensors each
   said, can be copied as numbers and pasted to Claude. */
const TD = 10;
const TSTEPS = [
  { k: 'right', ask: TD + ' cm right', say: 'Move the phone <b>' + TD + ' cm to the right</b> and hold it still.', want: [TD, 0, 0] },
  { k: 'right, back', ask: 'back to the start', say: 'Bring it <b>back to where it started</b> and hold it still.' },
  { k: 'away', ask: TD + ' cm away', say: 'Push it <b>' + TD + ' cm away from you</b> and hold it still.', want: [0, TD, 0] },
  { k: 'away, back', ask: 'back to the start', say: 'Bring it <b>back to where it started</b> and hold it still.' },
  { k: 'down', ask: TD + ' cm down', say: '<b>Lower it ' + TD + ' cm</b> and hold it still.', want: [0, 0, -TD] },
  { k: 'down, back', ask: 'back to the start', say: 'Lift it <b>back up to where it started</b> and hold it still.' },
  { k: 'wiggle', ask: 'wiggle', say: '<b>Wiggle it side to side</b>, about 1 cm each way, and keep going for five seconds, until it flashes.', wig: true } ];
const tst = { i: -9, t: 0, st: 0, ready: 0, e0: [0, 0, 0], s0: [0, 0, 0], p: [0, 0, 0], eh: [], moved: false, still: 0, act: 0, sp: 0, liveT: 0, liveAll: 0, tAll: 0,
  res: [], log: [], logT: 0, trail: [], wig: [], wt: 0, tap: false, flash: 0 };
let actx = null, wake = null;
function beepInit() { try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume(); } catch (e) {} }
function beep(f) {
  tst.flash = .35; if (!actx || replay) return;
  try { const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime; o.frequency.value = f || 880; g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.25, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + .18); o.connect(g); g.connect(actx.destination); o.start(); o.stop(t + .2); } catch (e) {}
}
// keep the screen from dimming and locking while the phone is being held as a jug and not touched
async function keepAwake() { try { if (navigator.wakeLock && !wake) { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => { wake = null; }); } } catch (e) {} }
const r1 = v => Math.round(v * 10) / 10, r1v = v => v.map(r1);

// The camera is what measures where the phone is. If it has been switched off, say so before testing instead of failing quietly.
function testAsk() {
  sens.hidden = true; $('#sheet').hidden = true;
  $('#testVerdict').textContent = 'The back camera is switched off.'; $('#testRows').innerHTML = '';
  $('#testNote').textContent = 'Without it the app has only the motion sensors. They cannot see a slow move, or a move toward or away from you, so most of this test would fail and so would a pour. The camera watches the bench under the phone to measure how the phone moves. The picture stays on this phone.';
  $('#testPreRow').hidden = false; $('#testSensOnly').hidden = false; $('#testDoneRow').hidden = true; $('#testSheet').hidden = false;
}
async function startTest(sensOnly) {
  if (!cfg.cam && sensOnly !== true) return testAsk();
  beepInit(); sens.hidden = true; $('#sheet').hidden = true; $('#testSheet').hidden = true;
  if (mode !== 'tilt') setMode('tilt'); else { stopAll(); refreshUI(); }
  go.disabled = true;
  const ok = await startMotion();
  if (!ok) { refreshUI(); coach('The motion sensors are not available here, so there is nothing to test. <em>On a phone, open the page at its own https address and allow motion access.</em>'); return; }
  if (cfg.cam && !cam.on) { coach('Starting the back camera, which measures where the phone is. <em>The picture stays on this phone.</em>'); await Promise.race([startCamera(), new Promise(r => setTimeout(r, 9000))]); }
  keepAwake(); beginTest();
}
function beginTest() {
  newCup(); mo.tr = makeTracker(); mo.F0 = rot().F.slice(); viewOnly = false; setTag('');
  Object.assign(tst, { i: -2, t: 0, st: 0, ready: 0, e0: [0, 0, 0], s0: [0, 0, 0], p: [0, 0, 0], eh: [], moved: false, still: 0, act: 0, sp: 0, liveT: 0, liveAll: 0, tAll: 0, res: [], log: [], logT: 0, trail: [], wig: [], wt: 0, tap: false, flash: 0 });
  state = 'test'; refreshUI();
}
// the test driven by the simulated phone instead of a real one (for checking the test itself)
function simTest(cmds, opt) {
  stopAll(); modeBefore = mode; mode = 'tilt'; listen(); mo.sgnAcc = 0; mo.sgn = 1; mo.a = 0; mo.b = 90; mo.g = 0; mo.gyro = 0;
  if (cam.on && !cam.sim) stopCamera();
  replay = makeVPhone(cmds, opt); replay.label = 'Test'; ohist.length = 0;
  if (opt && opt.cam) { if (!opt.cam.keep) { cam.late = cam.lateT = 0; cam.lateN = 0; } cam.slew = false; cam.sim = cam.on = true; cam.ok = false; cam.seen = -9; cam.u0 = null; tkReset(); if (!opt.cam.keep) { tkCalReset(); tkTurnReset(); } sclReset(); }
  beginTest();
}
function testNext() {
  tst.i++; tst.st = 0; tst.still = 0; tst.moved = false; tst.liveT = 0; tst.tap = false; tst.s0 = fus.e.slice(); tst.wig = []; tst.wt = 0; tst.ax0 = sclSnap();
  if (tst.i >= TSTEPS.length) testShow();
}
const sclSnap = () => scl.ax && scl.ax.length ? scl.ax.map(a => [a.xx].concat(a.xy)) : null;
function testDone() {
  const S = TSTEPS[tst.i], n = Math.min(18, tst.trail.length), a = [0, 0, 0];
  for (let i = tst.trail.length - n; i < tst.trail.length; i++) for (let k = 0; k < 3; k++) a[k] += tst.trail[i][k] / n;      // where it settled: the last third of a second
  const r = { k: S.k, T: r1(tst.st), live: Math.round(100 * tst.liveT / Math.max(.01, tst.st)), moved: tst.moved, tapped: tst.tap, bench: r1(cam.H) };
  // what this step alone taught about the bench distance, per direction: [camera speed squared, then camera x sensor at each lateness tried]
  const ax1 = sclSnap(); if (cam.on && ax1 && tst.ax0) r.fit = ax1.map((a, i) => a.map((v, j) => Math.round((v - tst.ax0[i][j]) * (j ? 100 : 1e4)) / (j ? 100 : 1e4)));
  if (S.wig) { const w = wigStats(tst.wig); r.moved = w.swings > 0; r.swings = w.swings; r.amp = Math.round(w.amp * 100) / 100; r.ok = w.swings >= 3 && w.amp >= .4 && w.amp <= 3.5; }
  else {
    r.at = r1v(a); r.d = r1v(a.map((v, k) => v - (tst.s0[k] - tst.e0[k])));
    if (S.want) { const L = Math.hypot(S.want[0], S.want[1], S.want[2]), u = S.want.map(v => v / L), al = r.d[0] * u[0] + r.d[1] * u[1] + r.d[2] * u[2];
      r.want = S.want; r.along = r1(al); r.offLine = r1(Math.hypot(r.d[0] - al * u[0], r.d[1] - al * u[1], r.d[2] - al * u[2])); r.ok = al >= .4 * L && r.offLine <= Math.max(.35 * L, .3 * al); }
    else { r.out = r1(Math.hypot(a[0], a[1], a[2])); r.ok = r.out <= 2.5; }
  }
  tst.res.push(r); beep(S.wig ? 1320 : 880); testNext();
}
// side-to-side swings in a run of sideways positions: turn-rounds counted once the phone has come back 3 mm from an extreme
function wigStats(xs) {
  if (!xs.length) return { swings: 0, amp: 0 };
  let dir = 0, hi = xs[0], lo = xs[0], ext = xs[0], last = xs[0], n = 0, sum = 0;
  for (const x of xs) {
    if (dir === 0) { if (x > hi) hi = x; if (x < lo) lo = x; if (hi - x > .3) { dir = -1; last = hi; ext = x; } else if (x - lo > .3) { dir = 1; last = lo; ext = x; } }
    else if (dir > 0) { if (x > ext) ext = x; else if (ext - x > .3) { sum += Math.abs(ext - last); n++; last = ext; dir = -1; ext = x; } }
    else if (x < ext) ext = x; else if (x - ext > .3) { sum += Math.abs(ext - last); n++; last = ext; dir = 1; ext = x; }
  }
  return { swings: Math.floor(n / 2), amp: n ? sum / n / 2 : 0 };
}
function testStep(dt) {
  const o = rot(); tilt = readTilt(); tst.t += dt; if (tst.flash > 0) tst.flash -= dt;
  // how still the phone is, judged from the sensors alone, so that a step can end even where the tracking has missed the move
  tst.act += (Math.hypot(mo.acc[0], mo.acc[1], mo.acc[2]) - tst.act) * (1 - Math.exp(-dt / .15));
  const calm = tst.act < .6 && mo.gyro < 20;
  if (tst.i === -2) {
    tst.ready = tilt >= 40 && tilt <= 88 && calm ? tst.ready + dt : 0;
    coach('Movement test. Lay a ruler or tape measure on the bench if you have one. ' + (tilt < 40 ? '<b>Tip the phone forward as if pouring</b> (it is at ' + Math.round(tilt / 5) * 5 + '° now; 55° to 70° is good) and hold it still over the bench.' : '<b>Hold it still</b> over the bench…'));
    if (tst.ready > .7 || (tst.tap && tilt >= 40)) { mo.tr = makeTracker(); mo.F0 = o.F.slice(); flowed = true; onFirstFlow(); tst.i = -1; tst.st = 0; tst.still = 0; tst.tap = false; tst.eh = []; }
    testLog(dt, [0, 0, 0]); return;
  }
  if (tst.i >= TSTEPS.length) return;
  const e = fuse(o, dt), live = camLive();
  if (!(isFinite(e[0]) && isFinite(e[1]) && isFinite(e[2]))) { fus.e = [0, 0, 0]; fus.S = null; fus.a0 = [0, 0, 0]; fus.buf = []; fus.h = []; mo.dv = [0, 0, 0]; cam.ref = null; cam.u0 = null; cam.ok = false; e[0] = e[1] = e[2] = 0; }
  // ...and from the estimate not having gone anywhere in the last half second (under 12 mm: a hand holding a phone in the air sways by a few)
  tst.eh.push(e.slice()); if (tst.eh.length > 30) tst.eh.shift(); tst.sp = Math.hypot(e[0] - tst.eh[0][0], e[1] - tst.eh[0][1], e[2] - tst.eh[0][2]);
  tst.still = calm && tst.sp < 1.2 ? tst.still + dt : 0; tst.st += dt;
  const p = tst.p = [e[0] - tst.e0[0], e[1] - tst.e0[1], e[2] - tst.e0[2]];
  if (tst.i === -1) {
    // the starting point has been taken; give the camera a moment to pick the bench up, then begin
    coach(cam.on ? (live ? 'The camera has the bench. <b>Hold still…</b>' : '<b>Hold still</b> while the camera finds the bench… <em>It needs something with detail under it: a tea towel, a chopping board, a newspaper.</em>') : '<b>Hold still…</b> <em>The camera is off, so this tests the motion sensors alone.</em>');
    if (tst.st > 1.2 && ((tst.still > .6 && (live || !cam.on || tst.st > 4)) || tst.st > 8 || tst.tap)) { tst.e0 = e.slice(); tst.p = [0, 0, 0]; tst.trail = []; beep(660); testNext(); }
    testLog(dt, e); return;
  }
  tst.trail.push(p); if (tst.trail.length > 150) tst.trail.shift();
  tst.tAll += dt; if (live) { tst.liveAll += dt; tst.liveT += dt; }
  const S = TSTEPS[tst.i];
  if (Math.hypot(e[0] - tst.s0[0], e[1] - tst.s0[1], e[2] - tst.s0[2]) > 3) tst.moved = true;      // a move counts once the estimate has gone 3 cm; if it never does, the step times out and says so
  coach('Step ' + (tst.i + 1) + ' of ' + TSTEPS.length + '. ' + S.say + ' <em>It flashes and beeps when the reading is taken. If it does not, tap the picture.</em>');
  if (S.wig) { if (!tst.wt && Math.abs(p[0] - (tst.s0[0] - tst.e0[0])) > .5) tst.wt = tst.st; if (tst.wt) tst.wig.push(p[0]); if ((tst.wt && tst.st - tst.wt > 5) || tst.st > 12 || tst.tap) testDone(); }
  else if ((tst.moved && tst.still > .8 && tst.st > 1.5) || tst.st > 12 || tst.tap) testDone();
  testLog(dt, e);
}
// five times a second: the blended estimate, what the camera alone and the motion sensors alone said, and what the camera could see
function testLog(dt, e) {
  tst.logT += dt; if (tst.logT < .2 || tst.log.length >= 900) return; tst.logT = 0;
  const c = cam.ref ? cam.p.map((v, i) => r1(v - cam.ref[i])) : [null, null, null], s = mo.raw0 && tst.i > -2 ? fus.r.map((v, i) => r1(v - mo.raw0[i])) : [null, null, null];
  tst.log.push([r1(tst.t), tst.i, Math.round(tilt), Math.round(mo.gyro), Math.round(tst.act * 100) / 100, r1(e[0]), r1(e[1]), r1(e[2]), c[0], c[1], c[2], s[0], s[1], s[2],
    camLive() ? 1 : 0, TK.n, TK.pts.length, Math.round(TK.A * 1000) / 1000, TK.maps, r1(cam.H), Math.round(CAMK.fk * 1000) / 1000, r1(TK.rms || 0)]);
}
function testShow() {
  const pct = Math.round(100 * tst.liveAll / Math.max(.01, tst.tAll)), ok = tst.res.filter(r => r.ok).length;
  $('#testVerdict').textContent = ok + ' of ' + tst.res.length + ' checks passed. ' + (!cam.on ? (cfg.cam && !replay ? 'The camera did not start' + (cam.err ? ' (' + cam.err + ')' : '') + ', so this was motion sensors only.' : 'The camera was switched off, so this was motion sensors only.') : pct >= 80 ? 'The camera followed the bench for ' + pct + '% of the test.' : 'The camera followed the bench for only ' + pct + '% of the test.');
  $('#testRows').innerHTML = tst.res.map((r, i) => '<li><span>' + TSTEPS[i].ask + '</span><span>' + (r.swings != null ? 'read ' + r.swings + ' swings of ±' + r.amp.toFixed(1) + ' cm' : r.want ? 'read ' + r.along.toFixed(1) + ' cm<i>, ' + r.offLine.toFixed(1) + ' off line</i>' : 'read ' + r.out.toFixed(1) + ' cm out')
    + (r.ok ? ' ✓' : ' ✗') + (!r.moved ? '<i> (no move noticed)</i>' : '') + '</span></li>').join('');
  $('#testNote').textContent = 'A tick means: the move was seen, in the right direction; the return came back within 2.5 cm; three or more swings were counted. The centimetres are for you to compare with a ruler: they are only as good as the app\'s figure for how far the bench is below the phone' + (cam.on ? ', which it now puts at ' + Math.round(cam.H * (TK.A || 1)) + ' cm' : '') + '. Copy the results (numbers only, no pictures) and paste them into the chat with Claude.';
  $('#testPreRow').hidden = !!cfg.cam; $('#testSensOnly').hidden = true; $('#testDoneRow').hidden = false; $('#testSheet').hidden = false; coach('Test finished.'); refreshUI();
}
function testReport() {
  return JSON.stringify({ v: 3, what: 'movement test', ua: navigator.userAgent, asked_cm: TD, cfg, sgn: mo.sgn, hz: Math.round(mo.hz),
    camera: { on: cam.on, err: cam.err, label: cam.label || '', video: [cam.vw, cam.vh], fps: cam.fps, stamp: cam.cap, lens: Math.round(CAMK.fk * 1000) / 1000, bench: r1(cam.H), lateness: SLAG[scl.lag], turn: [TK.scr, TK.off], turnTest: TK.Ja.map(v => Math.round(v)).concat(Math.round(TK.Jan)), followed_pct: Math.round(100 * tst.liveAll / Math.max(.01, tst.tAll)) },
    clock: { frames: clk.n, announced: clk.cb, polled: clk.tm, stamped: clk.capN, stamp_used: clk.capOk, stamp_late_ms: clk.capN ? [Math.round(clk.lo), Math.round(clk.hi)] : null, stamp_odd: clk.odd, stamp_age_ms: clk.lat == null ? null : Math.round(clk.lat), gap_ms: Math.round(clk.gap), retimed: clk.fix },
    scale: { resets: scl.resets || 0, too_fast: scl.fast || 0, sxx: Math.round(scl.Sxx * 1e4) / 1e4, sxy: scl.Sxy.map(v => Math.round(v * 100) / 100), lags_s: SLAG },
    asked_fps: cam.fpsAsk || 'ok', settings: cam.set || null, age: { taken_off_ms: Math.round((cam.lateT || 0) * 1000), changes: cam.lateN || 0, misfit_by_age: TK.lateFit, in_hand: [Math.round(TK.Jln), TK.Jl.map(v => Math.round(v / Math.max(1, TK.Jln) * 100) / 100)], ages_s: TLATE },
    steps: tst.res, cols: 't_s,step,tilt,gyro,accel,x,y,z,cam_x,cam_y,cam_z,sens_x,sens_y,sens_z,following,agree,points,height_ratio,restarts,bench_cm,lens,misfit_px', rows: tst.log });
}
// the picture during the test: the bench seen from above (where the spout has moved to, in cm from the start) and a height scale beside it
function drawTest(c) {
  c.clearRect(0, 0, VW, VH);
  const R = 16, top = 130, bw = 44, sq = Math.max(120, Math.min(VW - bw - 34, VH - top - 14)), s = sq / (2 * R), x0 = 10, cx = x0 + sq / 2, cy = top + sq / 2, P = tst.p, S = TSTEPS[tst.i];
  const mono = (px, w) => (w || 500) + ' ' + px + 'px "IBM Plex Mono", ui-monospace, Menlo, monospace', run = tst.i >= 0 && tst.i < TSTEPS.length;
  // the readings, large
  c.textAlign = 'right'; c.textBaseline = 'alphabetic';
  const rows = [['Right', P[0]], ['Away', P[1]], ['Up', P[2]]];
  rows.forEach((r, i) => { const y = 54 + i * 27; c.font = mono(11); c.fillStyle = '#7d989e'; c.fillText(r[0].toUpperCase(), VW - 150, y - 3); c.font = mono(24); c.fillStyle = '#f6eedf'; c.fillText((tst.i >= -1 ? (r[1] >= 0 ? '+' : '−') + Math.abs(r[1]).toFixed(1) : '–') + ' cm', VW - 10, y); });
  c.font = mono(11); c.fillStyle = '#7d989e'; c.fillText((camLive() ? 'BENCH ' + Math.round(cam.H * (TK.A || 1)) + ' CM · ' : '') + 'TILT ' + Math.round(tilt) + '°', VW - 10, 22);
  // the bench from above
  c.fillStyle = 'rgba(6,22,26,.5)'; c.fillRect(x0, top, sq, sq);
  c.lineWidth = 1; c.font = mono(9); c.textAlign = 'left';
  for (let g = -15; g <= 15; g += 5) { c.strokeStyle = g ? 'rgba(198,209,212,.16)' : 'rgba(198,209,212,.4)'; c.beginPath(); c.moveTo(cx + g * s, top); c.lineTo(cx + g * s, top + sq); c.moveTo(x0, cy - g * s); c.lineTo(x0 + sq, cy - g * s); c.stroke();
    if (g > 0) { c.fillStyle = '#7d989e'; c.fillText(g, cx + g * s + 3, cy + 11); } }
  c.fillStyle = '#7d989e'; c.textAlign = 'center'; c.fillText('AWAY ↑', cx, top + 11); c.textAlign = 'right'; c.fillText('RIGHT →', x0 + sq - 4, cy - 5);
  const inb = v => clamp(v, -R, R), tgt = run && !S.wig ? (S.want ? S.want.map((v, k) => v + tst.s0[k] - tst.e0[k]) : [0, 0, 0]) : null;
  if (tgt) { c.strokeStyle = '#ffb347'; c.lineWidth = 2; c.setLineDash([5, 4]); c.beginPath(); c.arc(cx + inb(tgt[0]) * s, cy - inb(tgt[1]) * s, 1.5 * s, 0, 7); c.stroke(); c.setLineDash([]); }
  if (tst.trail.length > 1) { c.strokeStyle = 'rgba(246,238,223,.35)'; c.lineWidth = 1.5; c.beginPath(); tst.trail.forEach((q, i) => { const X = cx + inb(q[0]) * s, Y = cy - inb(q[1]) * s; if (i) c.lineTo(X, Y); else c.moveTo(X, Y); }); c.stroke(); }
  if (tst.i >= -1) { c.fillStyle = '#f6eedf'; c.beginPath(); c.arc(cx + inb(P[0]) * s, cy - inb(P[1]) * s, 7, 0, 7); c.fill(); c.strokeStyle = '#1b1410'; c.lineWidth = 1.5; c.stroke(); }
  // the height scale
  const hx = x0 + sq + 12; c.fillStyle = 'rgba(6,22,26,.5)'; c.fillRect(hx, top, bw, sq);
  for (let g = -15; g <= 15; g += 5) { c.strokeStyle = g ? 'rgba(198,209,212,.16)' : 'rgba(198,209,212,.4)'; c.lineWidth = 1; c.beginPath(); c.moveTo(hx, cy - g * s); c.lineTo(hx + bw, cy - g * s); c.stroke(); }
  c.fillStyle = '#7d989e'; c.textAlign = 'center'; c.fillText('UP ↑', hx + bw / 2, top + 11);
  if (tgt) { c.strokeStyle = '#ffb347'; c.lineWidth = 2; c.setLineDash([5, 4]); c.strokeRect(hx + 4, cy - inb(tgt[2]) * s - 1.5 * s, bw - 8, 3 * s); c.setLineDash([]); }
  if (tst.i >= -1) { c.fillStyle = '#f6eedf'; c.fillRect(hx + 2, cy - inb(P[2]) * s - 3, bw - 4, 6); }
  if (tst.i === -2) { c.fillStyle = '#f6eedf'; c.font = '600 15px "Bricolage Grotesque", sans-serif'; c.textAlign = 'center'; c.fillText(tilt < 40 ? 'Tip the phone forward' : 'Hold still…', cx, cy - 24); }
  if (tst.flash > 0) { c.fillStyle = 'rgba(255,179,71,' + Math.min(.55, tst.flash * 2) + ')'; c.fillRect(0, 0, VW, VH); }
}
scene.addEventListener('pointerdown', () => { if (state === 'test' && tst.i < TSTEPS.length) tst.tap = true; });
$('#testBtn').addEventListener('click', startTest);
$('#testAgain').addEventListener('click', () => { $('#testSheet').hidden = true; if (replay) return; startTest(true); });
$('#testCamOn').addEventListener('click', () => { cfg.cam = true; saveCfg(); $('#cfgCam').checked = true; startTest(); });
$('#testSensOnly').addEventListener('click', () => startTest(true));
$('#testClose').addEventListener('click', () => { $('#testSheet').hidden = true; stopAll(); refreshUI(); });
$('#testCopy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(testReport()); $('#testNote').textContent = 'Copied the test results (' + tst.res.length + ' steps and ' + tst.log.length + ' lines of numbers, no pictures). Paste them into the chat with Claude.'; }
  catch (e) { $('#testNote').textContent = 'Copy was blocked by the browser. Open the page at its own address and try again.'; }
});

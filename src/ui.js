/* ───────────── score sheet ───────────── */
let lastScore = null;
function hashD() { let h = 2166136261; for (let i = 0; i < D.length; i++) { h ^= Math.round(D[i] * 255); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16); }
function showScore() {
  state = 'scored';
  const r = scorePour(pattern), name = { heart: 'Heart', rosetta: 'Rosetta', free: 'Free pour' }[pattern];
  lastScore = r; r.hash = hashD();
  if (replay) { const who = replay.label || 'Replay'; replay = null; mode = modeBefore; if (cam.sim) { cam.sim = cam.on = cam.ok = false; } state = 'idle'; setTag(who + ' · ' + r.total + '/100'); viewOnly = true; refreshUI(); return; }
  const prev = best[pattern] || 0, isBest = r.total > prev;
  if (isBest) { best[pattern] = r.total; try { localStorage.setItem('drypour.best3', JSON.stringify(best)); } catch (e) {} }
  $('#sheetTitle').textContent = 'Score sheet · ' + name;
  $('#total').firstChild.nodeValue = r.total;
  $('#verdict').textContent = r.total >= 90 ? 'Throwdown ready.' : r.total >= 75 ? 'Café quality.' : r.total >= 55 ? 'Recognisable. Keep going.' : r.total >= 30 ? 'Abstract.' : 'That one is a flat white.';
  $('#rows').innerHTML = r.rows.map(x => `<li><span>${x[0]}</span><span>${x[1]}<i> / ${x[2]}</i></span></li>`).join('');
  $('#note').textContent = (isBest ? 'New personal best. ' : 'Personal best ' + prev + '. ') + 'Poured ' + Math.round(vol - ESP_ML) + ' ml in ' + pourTime.toFixed(1) + ' s.';
  drawServed($('#served'));
  $('#sheet').hidden = false; refreshUI();
}

/* ───────────── HUD and controls ───────────── */
const go = $('#go');
let lastHud = '', viewOnly = false, modeBefore = 'touch';
// what the camera chip says: 0 touch, 1 no camera, 2 camera on and waiting (upright it faces the wall, which is normal), 3 following the bench, 4 tipped over the bench but not following it
const camChip = () => mode !== 'tilt' ? 0 : !cam.on ? 1 : camLive() ? 3 : camWait > 1.5 ? 4 : 2;
function hud() {
  const key = [tilt.toFixed(0), ST.fall.toFixed(1), ST.Q.toFixed(0), Math.round(fillNow() * 100), Math.round(jug), mode, state, ST.Q > 0 ? (ST.w >= .5 ? 1 : 0) : 2, camChip(), state === 'ready' && tilt >= 28, !!replay].join();
  if (key === lastHud) return; lastHud = key;
  $('#sTilt').textContent = Math.round(tilt) + '°'; $('#sZ').textContent = ST.fall.toFixed(1) + ' cm'; $('#sQ').textContent = Math.round(ST.Q) + ' ml/s';
  const fo = $('#foam'); fo.className = 'chip' + (ST.Q > 0 ? (ST.w >= .5 ? ' floats' : ' sinks') : ''); fo.textContent = ST.Q > 0 ? (ST.w >= .5 ? 'Foam floats' : 'Milk dives under') : 'No flow';
  $('#rCup').textContent = Math.round(fillNow() * 100) + '%'; $('#rJug').textContent = Math.round(jug) + ' ml';
  const cc = camChip();
  $('#track').textContent = (replay ? 'Simulated · ' : '') + ['Touch', 'Motion sensors only', 'Camera on', 'Camera tracking', 'Camera: no bench'][cc];
  $('#track').className = 'chip' + (cc === 3 ? ' lock' : cc === 4 ? ' warn' : '');
  gTilt.querySelector('.needle').style.bottom = (clamp(touchTilt, 0, 90) / 90 * 100) + '%'; gTilt.querySelector('.val').textContent = Math.round(touchTilt) + '°'; gTilt.setAttribute('aria-valuenow', Math.round(touchTilt));
  gZ.querySelector('.needle').style.bottom = (clamp((touchZ + 1.5) / 13.5, 0, 1) * 100) + '%'; gZ.querySelector('.val').textContent = ST.fall.toFixed(0); gZ.setAttribute('aria-valuenow', touchZ.toFixed(1));
  if (state === 'ready' && !replay && mode === 'tilt') coach(tilt >= 28
    ? 'Stand the phone upright to begin: it is tipped ' + Math.round(tilt / 5) * 5 + '° now, and a full jug held like that would already be pouring. <em>The camera ignores whatever it faces while the phone is upright (a wall, the room). It picks up the bench when you tip forward to pour.</em>'
    : 'Hold the phone upright, like a full jug standing over the cup. The pour starts when it is steady.' + (cfg.cam && !cam.on ? ' <em>The camera did not start' + (cam.err ? ' (' + cam.err + ')' : '') + ', so only the motion sensors are tracking and height will be rough.</em>' : ''));
  if (state === 'pouring' && !replay) {
    const f = fillNow(), ph = mode === 'tilt', help = ph && cfg.ease && !camLive();
    coach(ph && camWait > 1.5 ? 'The camera cannot follow the surface under the phone, so the jug\'s position is being guessed from the motion sensors. You can keep pouring. <em>It needs something with detail under it: a tea towel, a chopping board, a newspaper.</em>'
      : ST.Q <= 0 && pourTime < .2 ? (ph ? 'Tip the top of the phone forward until the milk reaches the spout.' : 'Raise the tilt slider until the milk reaches the spout.')
      : f < .5 ? (ST.w >= .5 ? 'Too close for the base. Lift the jug so the milk dives under the crema.' : 'Base: thin stream from up high, small circles to mix it in.')
      : f < .88 && artT < .3 ? (ST.w < .5 ? 'Now bring the spout right down to the surface and tip harder.' : 'Foam is floating. Keep the flow up.')
      : f < .88 ? (pattern === 'rosetta' ? (help ? 'Wiggle side to side. The jug eases back on its own.' : 'Wiggle side to side and ease the jug back toward you.') : 'Hold steady and let the foam spread.')
      : (help ? 'Lift to thin the stream; it is carried through the pattern.' : 'Lift, thin the stream, and push straight through.') + (ph ? ' Then stand the phone upright and press Finish.' : ''));
  }
}
function coach(html) { const el = $('#coach'); if (el.dataset.t !== html) { el.dataset.t = html; el.innerHTML = html; } }
function setTag(t) { const el = $('#tag'); el.hidden = !t; el.textContent = t || ''; }
function refreshUI() {
  document.body.classList.toggle('phone', mode === 'tilt' || !!replay);
  document.body.classList.toggle('view', viewOnly); document.body.classList.toggle('test', state === 'test');
  $('#watch').hidden = !(state === 'idle') || pattern === 'free';
  if (state === 'test') { go.disabled = false; go.textContent = 'Stop test'; }
  else if (replay) { go.disabled = false; go.textContent = 'Stop'; coach('Claude is pouring this one by moving a simulated phone. The jug you see is only what the app worked out from that phone\'s ' + (cam.sim ? 'back camera and motion sensors.' : 'motion sensors.')); }
  else if (state === 'idle') {
    go.disabled = false; go.textContent = 'Start pour';
    coach(mode === 'tilt' ? (cfg.cam ? 'Your phone is the jug and its top edge is the spout. Stand at a bench or table and pour over it. Tipped forward, the back camera looks down at the bench and measures how the phone moves, so lower it, bring it forward and back, and move it side to side just as you would a jug. <em>Start with the phone upright. Whatever the camera faces then (a wall, the room) is ignored; it starts measuring from the bench once you tip forward. Pour over something with detail on it, not a bare white top. Lock screen rotation. The picture never leaves your phone. To check the tracking on its own, open Sensors and run the movement test.</em>'
        : 'Your phone is the jug and its top edge is the spout. Stand, hold it upright, tip the top forward to pour. Lower it in one clear move to bring the jug down; swing the top left and right to aim; wiggle for layers. <em>The back camera is switched off, so only the motion sensors are tracking: slow moves and moves toward or away from you are not picked up. Turn it on in Sensors. Lock screen rotation.</em>')
      : 'Drag on the cup to aim. Left slider tips the jug, right slider sets its height. High and thin dives under; low and full floats foam. <em>Keys: arrows tilt, W and S height.</em>');
  } else if (state === 'ready') { go.disabled = false; go.textContent = 'Cancel'; if (replay || mode !== 'tilt') coach('Hold the phone upright, like a full jug standing over the cup. The pour starts when it is steady.'); }
  else if (state === 'pouring') { go.disabled = false; go.textContent = 'Finish'; setTag(''); }
  else { go.disabled = true; go.textContent = 'Judging…'; if (state === 'settling') coach('Letting the surface settle.'); }
  lastHud = ''; dirty = true; layout();
}
document.querySelectorAll('#patterns button').forEach(b => b.addEventListener('click', () => {
  pattern = b.dataset.p; document.querySelectorAll('#patterns button').forEach(x => x.setAttribute('aria-pressed', x === b));
  $('#sheet').hidden = true; stopAll(); refreshUI();
}));
document.querySelectorAll('#modes button').forEach(b => b.addEventListener('click', () => setMode(b.dataset.m)));
function stopAll() { $('#testSheet').hidden = true; if (wake) { try { wake.release(); } catch (e) {} } if (replay) { replay = null; mode = modeBefore; } if (cam.sim) { cam.sim = cam.on = cam.ok = false; } state = 'idle'; viewOnly = false; setTag(''); newCup(); }
function setMode(m) {
  stopAll(); mode = m; if (m !== 'tilt' && cam.on) stopCamera(); document.querySelectorAll('#modes button').forEach(x => x.setAttribute('aria-pressed', x.dataset.m === m));
  refreshUI();
}
go.addEventListener('click', async () => {
  if (replay || state === 'test') { stopAll(); return refreshUI(); }
  if (state === 'pouring') return finish();
  if (state === 'ready') { stopAll(); return refreshUI(); }
  if (state !== 'idle') return;
  $('#sheet').hidden = true; viewOnly = false; setTag('');
  if (mode === 'tilt') {
    go.disabled = true; keepAwake();
    const ok = await startMotion();
    if (!ok) { setMode('touch'); coach('The motion sensors are not available here, so the phone cannot act as the jug. Touch controls still work. <em>On a phone, open the page at its own https address and allow motion access.</em>'); return; }
    if (cfg.cam && !cam.on) {      // the camera is what measures where the phone is; if it cannot start, the motion sensors carry on alone
      coach('Starting the back camera, which measures where the phone is. <em>The picture stays on this phone.</em>');
      await Promise.race([startCamera(), new Promise(r => setTimeout(r, 9000))]);
    }
    newCup(); state = 'ready'; uprightT = 0; return refreshUI();
  }
  newCup(); touchTilt = 0; touchZ = 8; state = 'pouring'; refreshUI();
});
function beginPour() {
  mo.tr = makeTracker(); mo.F0 = rot().F.slice(); restT = 0;
  rec.on = cfg.rec && !replay; rec.done = false; if (rec.on) { rec.rows = []; rec.t0 = performance.now(); cfg.rec = false; $('#cfgRec').checked = false; }
  state = 'pouring'; refreshUI();
}
// "Watch Claude pour": a simulated phone is moved through Claude's recorded hand movements; the app tracks its sensors like any phone
function startReplay(cmds, opt, label) {
  stopAll(); $('#sheet').hidden = true; modeBefore = mode; mode = 'tilt'; listen();
  mo.sgnAcc = 0; mo.sgn = 1; mo.a = 0; mo.b = 90; mo.g = 0; mo.gyro = 0;
  if (cam.on && !cam.sim) stopCamera();
  replay = makeVPhone(cmds, opt); replay.label = label || 'Replay'; ohist.length = 0; if (opt && opt.cam) { if (!opt.cam.keep) { cam.late = cam.lateT = 0; cam.lateN = 0; } cam.slew = false; cam.sim = cam.on = true; cam.ok = false; cam.seen = -9; cam.u0 = null; tkReset(); if (!opt.cam.keep) { tkCalReset(); tkTurnReset(); } sclReset(); } newCup(); state = 'ready'; uprightT = 0; refreshUI();
}
$('#watch').addEventListener('click', () => { const p = POURS[pattern]; if (p) startReplay(p.cmds, p.opt, 'Claude\'s pour'); });
$('#again').addEventListener('click', () => { $('#sheet').hidden = true; stopAll(); refreshUI(); go.click(); });
$('#look').addEventListener('click', () => { $('#sheet').hidden = true; state = 'idle'; viewOnly = true; setTag('Your pour'); refreshUI(); });

/* sensor panel: live readings, direction flips, and a recorder for tuning */
const sens = $('#sens');
$('#sensBtn').addEventListener('click', async () => { sens.hidden = false; syncCfg(); if (!mo.on) await startMotion(); });
$('#sensClose').addEventListener('click', () => { sens.hidden = true; });
function syncCfg() {
  $('#cfgScale').value = Math.round(cfg.scale * 100); $('#scaleVal').textContent = Math.round(cfg.scale * 100) + '%';
  $('#cfgCam').checked = cfg.cam; $('#cfgAuto').checked = cfg.auto; $('#cfgEase').checked = cfg.ease; $('#cfgSteady').checked = cfg.steady; $('#cfgInvX').checked = cfg.invX; $('#cfgInvY').checked = cfg.invY; $('#cfgInvZ').checked = cfg.invZ; $('#cfgRec').checked = cfg.rec;
  $('#copyLog').disabled = !rec.done;
}
$('#cfgScale').addEventListener('input', e => { cfg.scale = e.target.value / 100; $('#scaleVal').textContent = e.target.value + '%'; saveCfg(); });
$('#cfgCam').addEventListener('change', e => { if (!e.target.checked && cam.on && !cam.sim) stopCamera(); });
for (const [id, k] of [['cfgCam', 'cam'], ['cfgAuto', 'auto'], ['cfgEase', 'ease'], ['cfgSteady', 'steady'], ['cfgInvX', 'invX'], ['cfgInvY', 'invY'], ['cfgInvZ', 'invZ'], ['cfgRec', 'rec']])
  $('#' + id).addEventListener('change', e => { cfg[k] = e.target.checked; saveCfg(); });
$('#copyLog').addEventListener('click', async () => {
  const txt = JSON.stringify({ v: 3, ua: navigator.userAgent, sgn: mo.sgn, hz: Math.round(mo.hz), cfg, cols: 't_ms,alpha,beta,gamma,ax,ay,az,gx,gy,gz,gyro,tilt,x_mm,y_mm,z_mm,Q', rows: rec.rows });
  try { await navigator.clipboard.writeText(txt); $('#sensNote').textContent = 'Copied ' + rec.rows.length + ' samples. Paste them into the chat with Claude.'; }
  catch (e) { $('#sensNote').textContent = 'Copy was blocked by the browser. Open the page at its own address and try again.'; }
});
$('#copyCam').addEventListener('click', async () => {
  const txt = JSON.stringify({ v: 6, what: 'camera report', ua: navigator.userAgent, video: [cam.vw, cam.vh], label: cam.label || '', turn: [TK.scr, TK.off], turnTest: TK.Ja.map(v => Math.round(v)).concat(Math.round(TK.Jan)), fps: cam.fps, stamp: cam.cap, pictures: cam.frames, err: cam.err, lens: Math.round(CAMK.fk * 1000) / 1000, bench: Math.round(cam.H * 10) / 10, lateness: SLAG[scl.lag], sgn: mo.sgn, hz: Math.round(mo.hz),
    asked_fps: cam.fpsAsk || 'ok', settings: cam.set, clock: { frames: clk.n, stamped: clk.capN, stamp_used: clk.capOk, stamp_age_ms: clk.lat == null ? null : Math.round(clk.lat), gap_ms: Math.round(clk.gap), retimed: clk.fix },
    age: { taken_off_ms: Math.round((cam.lateT || 0) * 1000), changes: cam.lateN || 0, misfit_by_age: TK.lateFit }, scale: { resets: scl.resets, too_fast: scl.fast, sxx: Math.round(scl.Sxx * 1e4) / 1e4 },
    cols: 't_s,state,tilt,beta,gyro,points,agree,misfit_px,restarts,run,ok,live,Q,spout_x,spout_y,spout_z,cam_x,cam_y,cam_z,sens_x,sens_y,sens_z,height_ratio,bench_cm,age_ms', rows: cam.log });
  try { await navigator.clipboard.writeText(txt); $('#sensNote').textContent = 'Copied the camera report (' + cam.log.length + ' lines of numbers, no pictures). Paste it into the chat with Claude.'; }
  catch (e) { $('#sensNote').textContent = 'Copy was blocked by the browser. Open the page at its own address and try again.'; }
});
let sensT = 0, camLogT = 0;
// while the real camera is on, five times a second during a pour and twice a second otherwise: what it could see, whether it was following, and where
// the app put the spout, next to what the camera alone and the motion sensors alone said (numbers only; kept for about the last minute and a half)
function camLog(now) {
  if (!cam.on || cam.sim || now - camLogT < (state === 'pouring' ? 200 : 500)) return; camLogT = now;
  const r1 = v => Math.round(v * 10) / 10, c = cam.ref ? cam.p.map((v, i) => r1(v - cam.ref[i])) : [null, null, null], s = mo.raw0 && fus.r ? fus.r.map((v, i) => r1(v - mo.raw0[i])) : [null, null, null];
  cam.log.push([Math.round(now / 100) / 10, state[0], Math.round(readTilt()), Math.round(mo.b), Math.round(mo.gyro), TK.pts.length, TK.n, Math.round(TK.rms * 10) / 10, TK.maps, cam.run, cam.ok ? 1 : 0, camLive() ? 1 : 0, Math.round(ST.Q),
    r1(tip.x), r1(tip.y), r1(tip.z), c[0], c[1], c[2], s[0], s[1], s[2], Math.round((TK.A || 1) * 1000) / 1000, r1(cam.H), Math.round((cam.late || 0) * 1000)]);
  if (cam.log.length > 400) cam.log.shift();
}
function sensPanel(now) {
  if (sens.hidden || now - sensT < 150) return; sensT = now;
  const f = v => (v >= 0 ? '+' : '') + v.toFixed(2), tr = mo.tr, row = (a, b) => '<li><span>' + a + '</span><span>' + b + '</span></li>';
  $('#sensRows').innerHTML = !mo.on || !mo.seen ? row('Sensors', mo.on ? 'no data yet' : 'not started')
    : row('Jug tilt', Math.round(readTilt()) + '°') + row('Spout right / back / up', tip.x.toFixed(1) + ' / ' + tip.y.toFixed(1) + ' / ' + tip.z.toFixed(1) + ' cm' + (tr && tr.up.on ? ' · moving' : ''))
    + row('Back camera', cam.on ? (camLive() ? 'following ' + TK.n + ' points, bench about ' + Math.round(cam.H * TK.A) + ' cm below, lens ' + CAMK.fk.toFixed(2) : !cam.frames ? 'on, waiting for pictures' : readTilt() < 40 ? 'on. Upright it faces the wall; it looks for the bench once the phone is tipped forward' : 'on, but cannot follow the surface (' + TK.pts.length + ' points)') + (cam.label && !cam.sim ? ' [' + cam.label + ']' : '') + (cam.err ? ' (' + cam.err + ')' : '') : cam.err ? 'off: ' + cam.err : cam.starting ? 'starting' : 'off')
    + (cam.on && !cam.sim ? row('Camera detail', cam.vw + '×' + cam.vh + ', ' + cam.fps + ' pictures/s, ' + TK.pts.length + ' points seen, ' + TK.n + ' agree, ' + TK.maps + ' restarts') : '')
    + row('Accel side, fwd, up', f(mo.acc[0]) + ' ' + f(mo.acc[1]) + ' ' + f(mo.acc[2])) + row('Sign convention', mo.sgn < 0 ? 'inverted (iOS style)' : 'standard') + row('Sample rate', Math.round(mo.hz) + ' Hz');
  $('#copyLog').disabled = !rec.done;
}

/* ───────────── loop ───────────── */
let last = 0, acc = 0, camDrawT = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const el = Math.min(.1, (now - last) / 1000 || 0); last = now;
  acc += el; let n = 0; while (acc >= DT && n < 3) { advance(DT); acc -= DT; n++; } if (n === 3) acc = 0;
  if (state === 'idle' && !viewOnly) { if (mode === 'touch') readInput(el); else { tilt = mo.on && !replay ? readTilt() : 0; tip.x = HOME.x; tip.y = HOME.y; tip.z = HOME.z; } surfUpdate(); streamPhysics(false); lx = .5 + tip.x / SF.unit; ly = .5 + (tip.y - ST.thr) / SF.unit; }
  frameView(el); hud(); sensPanel(now); camLog(now);
  const cvw = $('#camview'), showCam = cam.on && !cam.sim && mode === 'tilt'; if (cvw.hidden === showCam) cvw.hidden = !showCam;
  if (showCam && now - camDrawT > 66) { camDrawT = now; drawCamView(cvw); }
  if (dirty) paintLiquid();
  dirty = false;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (state === 'test') drawTest(ctx); else drawScene(ctx, { guide: state !== 'scored' && state !== 'settling' && !viewOnly, live: state !== 'scored' && !viewOnly });
}
function start(saved) {
  if (saved && (saved.pattern === 'heart' || saved.pattern === 'rosetta' || saved.pattern === 'free')) { pattern = saved.pattern; document.querySelectorAll('#patterns button').forEach(x => x.setAttribute('aria-pressed', x.dataset.p === pattern)); }
  syncCfg(); newCup(); layout(); window.addEventListener('resize', layout);
  if (window.ResizeObserver) new ResizeObserver(layout).observe($('#stage'));
  refreshUI(); requestAnimationFrame(frame);
}
window.__dp = { camLog, PRM, ST, SF, tip, cfg, mo, cam, TK, scl, fus, CAMK, clk, camLoop, frameTime, clkReset, ohist, startCamera, stopCamera, startReplay, simTest, tst, testReport, makeVPhone, scorePour, get replay() { return replay; }, get state() { return state; }, get D() { return D; }, ND,
  setPattern(p) { pattern = p; document.querySelectorAll('#patterns button').forEach(x => x.setAttribute('aria-pressed', x.dataset.p === p)); stopAll(); refreshUI(); },
  get score() { return lastScore; },
  hash: hashD,
  pose: () => ({ est: mo.tr && mo.raw0 && flowed && replay ? fus.e.slice() : null, cam: cam.on ? (camLive() ? 2 : 1) : 0, camp: cam.ref ? cam.p.map((v, i) => v - cam.ref[i]) : null, raw: mo.raw0 && fus.r.map((v, i) => v - mo.raw0[i]), trk: mo.tr && [mo.tr.hp * 100, 0, mo.tr.up.p * 100], state, tilt, x: tip.x, y: tip.y, z: tip.z, fall: ST.fall, vol, jug, Q: ST.Q, w: ST.w, fa: ST.fa, Fr: ST.Fr, r: ST.r, vz: ST.vz, thr: ST.thr, depth: ST.depth, h: SF.h, a: SF.a, fill: fillNow(), t: clock, truth: replay && replay.truth }) };
try { window.claude?.hot?.snapshot?.(() => ({ pattern })); } catch (e) {}
if (window.claude?.hot?.ready) window.claude.hot.ready(start); else start(window.claude?.hot?.data ?? {});

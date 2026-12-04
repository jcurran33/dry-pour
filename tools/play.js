// Deterministic player: moves the simulated phone through a list of hand movements and records what the app does.
// node play.js <pour.json> <out-prefix> [key=value ...]   keys: cam=1|0|{json}  sway=X lens=X drop=X camfps=N (simulated camera: head sway, lens mismatch, missed frames, frame rate)  shots=t1,t2,..  frames=dir  fps=15  tail=2.5  log=0.5  seed=N  noise=X  ios=1  ease=0|1
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const [file, out, ...rest] = process.argv.slice(2);
  const kv = Object.fromEntries(rest.map(s => s.split('=')));
  const pour = JSON.parse(fs.readFileSync(file, 'utf8'));
  const opt = Object.assign({}, pour.opt || {});
  if (kv.cam) opt.cam = kv.cam === '1' ? (opt.cam || true) : kv.cam === '0' ? false : JSON.parse(kv.cam); if (kv.seed) opt.seed = +kv.seed;
  for (const [k, o] of [['sway', 'sway'], ['lens', 'fm'], ['drop', 'drop'], ['camfps', 'fps']]) if (kv[k] && opt.cam) opt.cam = Object.assign({}, opt.cam === true ? {} : opt.cam, { [o]: +kv[k] }); if (kv.noise) opt.noise = +kv.noise; if (kv.ios) opt.ios = true;
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 390, height: 780 }, deviceScaleFactor: kv.dsf ? +kv.dsf : 2 });
  const errs = []; p.on('pageerror', e => errs.push(String(e))); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.clock.install({ time: 0 });
  await p.goto(kv.url || 'file://' + require('path').resolve(__dirname, '..', 'index.html'));
  await p.clock.runFor(200);
  if (kv.prm) await p.evaluate(o => Object.assign(__dp.PRM, o), JSON.parse(kv.prm));
  const clip = kv.clip ? { x: 50, y: 262, width: 310, height: 280 } : undefined;
  const T = await p.evaluate(([pt, cmds, o, ease]) => { if (ease != null) __dp.cfg.ease = ease === '1'; __dp.setPattern(pt); __dp.startReplay(cmds, o, 'Claude'); return __dp.replay.T; }, [pour.pattern, pour.cmds, opt, kv.ease]);
  const shots = (kv.shots || '').split(',').filter(Boolean).map(Number), tail = kv.tail ? +kv.tail : 0, logEvery = kv.log ? +kv.log : .5;
  const fdir = kv.frames, fstep = 1000 / (kv.fps ? +kv.fps : 15); if (fdir) fs.mkdirSync(fdir, { recursive: true });
  let ref = null, mass = 0; let nl = 0; const e = { z: 0, x: 0, y: 0, t: 0, zm: 0, xm: 0 }; let t = 0, nf = 0, nextLog = 0, nextFrame = 0, err2 = 0, n2 = 0, scored = null; const rows = [];
  const end = (T + tail) * 1000;
  while (t < end + 6000) {
    await p.clock.runFor(50); t += 50;
    const s = await p.evaluate(() => { const q = __dp.pose(); q.score = __dp.replay ? null : __dp.score; q.rt = __dp.replay ? __dp.replay.t : null; return q; });
    if (s.truth && s.est && s.state === 'pouring') { if (!ref) ref = s.truth; n2++; const ez = s.est[2] - (s.truth.z - ref.z), ex = s.est[0] - (s.truth.x - ref.x), et = s.tilt - s.truth.tilt;
      const ey = s.est[1] - (s.truth.y - ref.y); if (s.cam === 2) nl++; e.y += ey * ey; e.z += ez * ez; e.x += ex * ex; e.t += et * et; e.zm = Math.max(e.zm, Math.abs(ez)); e.xm = Math.max(e.xm, Math.abs(ex)); }
    mass = Math.max(mass, Math.abs(s.vol + s.jug - 275));
    if (t / 1000 >= nextLog) { nextLog += logEvery; rows.push(s);
      console.log(`t=${(t / 1000).toFixed(1)} ${s.state} tilt=${s.tilt.toFixed(0)} tip=(${s.x.toFixed(1)},${s.y.toFixed(1)},${s.z.toFixed(1)}) fall=${s.fall.toFixed(1)} Q=${s.Q.toFixed(1)} w=${s.w.toFixed(2)} fill=${(s.fill * 100).toFixed(0)}% jug=${s.jug.toFixed(0)}` + (s.truth ? ` trk=${s.trk ? s.trk.map(v => v.toFixed(1)) : "-"} | hand x=${s.truth.x.toFixed(1)} y=${s.truth.y.toFixed(1)} z=${s.truth.z.toFixed(1)} tilt=${s.truth.tilt.toFixed(0)}` : '')); }
    if (fdir && t >= nextFrame) { nextFrame += fstep; await p.screenshot({ path: `${fdir}/f${String(nf++).padStart(4, '0')}.png` }); }
    while (shots.length && t / 1000 >= shots[0]) { const q = shots.shift(); await p.screenshot({ path: `${out}_${q}.png`, clip }); }
    if (s.score) { scored = s.score; break; }
    if (!tail && t >= T * 1000) break;
  }
  await p.clock.runFor(100);
  await p.screenshot({ path: `${out}_end.png`, clip });
  if (scored) console.log('SCORE', scored.total, JSON.stringify(scored.rows), 'cover', scored.a.cover && scored.a.cover.toFixed(3), 'iou', scored.a.iou && scored.a.iou.toFixed(3), 'sym', scored.a.sym && scored.a.sym.toFixed(3), 'symO', scored.a.symO && scored.a.symO.toFixed(3), 'layers', scored.a.layers, 'cleft', scored.a.cleft && scored.a.cleft.toFixed(3), 'taper', scored.a.taper && scored.a.taper.toFixed(3));
  const hash = scored && scored.hash;   // fingerprint of every pixel of the foam picture at the moment it was scored
  console.log('RESULT', JSON.stringify({ file, seed: opt.seed || 1, noise: opt.noise || 1, ios: !!opt.ios, ease: kv.ease || '', score: scored && scored.total, hash, rmsTilt: +Math.sqrt(e.t / n2).toFixed(2), rmsZ: +Math.sqrt(e.z / n2).toFixed(2), maxZ: +e.zm.toFixed(2), rmsX: +Math.sqrt(e.x / n2).toFixed(2), maxX: +e.xm.toFixed(2), rmsY: +Math.sqrt(e.y / n2).toFixed(2), cam: !!opt.cam, camLock: +(nl / Math.max(1, n2)).toFixed(2), massErr: +mass.toFixed(4), cover: scored && +scored.a.cover.toFixed(3) }));
  if (errs.length) console.log('ERRORS', errs.slice(0, 5));
  await b.close();
})();

// Runs the app's own movement test with the simulated phone doing what the test asks, and prints what the test reported.
// node tools/movetest.js [out-dir] [key=value ...]   keys: cam=0 (camera off)  camk={json} (tracker settings)  seed=N  wall=cm bench=cm  scale=X (hand moves X times the asked distance)  slow=1 (each move takes 3 s)  tilt=deg (how far the phone is tipped, 60 unless given)
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
(async () => {
  const args = process.argv.slice(2), out = args[0] && !args[0].includes('=') ? args.shift() : null, kv = Object.fromEntries(args.map(s => s.split('=')));
  const k = kv.scale ? +kv.scale : 1, D = 10 * k, mv = kv.slow ? 3 : 1, hold = 5;
  const camOpt = kv.cam === '0' ? false : Object.assign({}, kv.wall ? { wall: +kv.wall } : {}, kv.bench ? { h: +kv.bench } : {});
  const opt = { seed: kv.seed ? +kv.seed : 1, cam: camOpt === false ? false : (Object.keys(camOpt).length ? camOpt : true) };
  const cmds = [{ d: 1 }, { d: .9, tilt: kv.tilt ? +kv.tilt : 60 }, { d: 5 },
    { d: mv, x: D }, { d: hold }, { d: mv, x: 0 }, { d: hold },
    { d: mv, y: D }, { d: hold }, { d: mv, y: 0 }, { d: hold },
    { d: mv, z: -D }, { d: hold }, { d: mv, z: 0 }, { d: 2.5 },
    { d: 7, wig: [1, 2.5] }, { d: .3, wig: [0, 2.5] }, { d: 3 }];
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 2 });
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.clock.install({ time: 0 }); await p.goto('file://' + path.resolve(__dirname, '..', 'index.html')); await p.clock.pauseAt(5000); await p.clock.runFor(300);
  if (kv.camk) await p.evaluate(o => Object.assign(__dp.CAMK, o), JSON.parse(kv.camk));
  await p.evaluate(([c, o]) => __dp.simTest(c, o), [cmds, opt]);
  if (out) fs.mkdirSync(out, { recursive: true });
  let shot = 0, last = -9;
  for (let t = 0; t < 100000; t += 100) {
    await p.clock.runFor(100);
    const s = await p.evaluate(() => ({ i: __dp.tst.i, p: __dp.tst.p, n: __dp.tst.res.length, truth: __dp.replay && __dp.replay.truth, coach: document.querySelector('#coach').textContent }));
    if (s.i !== last) { last = s.i; console.log(`t=${(t / 1000).toFixed(1)} step ${s.i}: ${s.coach.slice(0, 90)}`); if (out) await p.screenshot({ path: path.join(out, `step${String(shot++).padStart(2, '0')}.png`) }); }
    if (out && s.i === 0 && Math.abs(t - 0) % 100 === 0 && s.truth && Math.abs(s.truth.x - D) < .3 && !fs.existsSync(path.join(out, 'mid.png'))) await p.screenshot({ path: path.join(out, 'mid.png') });
    if (s.i >= 7) break;
  }
  await p.clock.runFor(600);
  const r = await p.evaluate(() => ({ res: __dp.tst.res, verdict: document.querySelector('#testVerdict').textContent, rows: [...document.querySelectorAll('#testRows li')].map(l => l.textContent), rep: __dp.testReport().length, lines: __dp.tst.log.length, hidden: document.querySelector('#testSheet').hidden }));
  console.log('hand moved', D, 'cm each time; the test reported:');
  for (const x of r.rows) console.log('  ' + x);
  console.log('VERDICT', r.verdict, '| sheet shown', !r.hidden, '| report', r.rep, 'bytes,', r.lines, 'lines');
  console.log('learned: bench', await p.evaluate(() => __dp.cam.H.toFixed(1) + ' cm, lens ' + __dp.CAMK.fk.toFixed(3)));
  console.log('STEPS', JSON.stringify(r.res));
  if (out) await p.screenshot({ path: path.join(out, 'result.png') });
  if (errs.length) console.log('ERRORS', errs.slice(0, 5));
  await b.close();
})();

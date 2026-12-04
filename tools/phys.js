// Checks the app's physics against the same laws worked out separately here, at every 50 ms sample of a full pour.
const { chromium } = require('playwright'); const fs = require('fs');
const g = 981, gp = 216, Rs = 4.35, KV = 16.9, JW = 7.4, JB = 5.8, JH = 9.2;
(async () => {
  const pour = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 390, height: 780 } });
  await p.clock.install({ time: 0 }); await p.goto('file://' + require('path').resolve(__dirname, '..', 'index.html')); await p.clock.runFor(200);
  await p.evaluate(([pt, cmds, o]) => { __dp.setPattern(pt); __dp.startReplay(cmds, o, 'Claude'); }, [pour.pattern, pour.cmds, pour.opt]);
  const mx = {}; const upd = (k, app, ref) => { const e = Math.abs(app - ref) / Math.max(1e-9, Math.abs(ref)); if (!(mx[k] >= e)) mx[k] = e; };
  let n = 0; const rows = [];
  for (let t = 0; t < 14000; t += 50) { await p.clock.runFor(50);
    const s = await p.evaluate(() => Object.assign({}, __dp.pose(), { ST: Object.assign({}, __dp.ST), SF: Object.assign({}, __dp.SF) }));
    // cup: volume of a spherical cap of depth h, and the radius of its surface
    upd('cup level: volume of the liquid from its depth', Math.PI * s.SF.h ** 2 * (3 * Rs - s.SF.h) / 3, s.vol);
    upd('cup level: surface radius from depth', s.SF.a, Math.sqrt(s.SF.h * (2 * Rs - s.SF.h)));
    upd('milk conserved: cup + jug', s.vol + s.jug, 275);
    if (!(s.ST.Q > 0)) continue; n++;
    const T = s.tilt * Math.PI / 180, tn = Math.tan(T), d0 = s.jug / (JB * JW), ds = d0 >= JW / 2 * tn ? d0 + JW / 2 * tn : Math.sqrt(2 * s.jug / JB * tn), head = (ds - JH) * Math.cos(T);
    // the sample is read after the step drained the jug, so compare flow at the jug volume the step used
    upd('weir: head from tilt and milk left', s.ST.head, head, 1);
    upd('weir: flow = K head^2.5', s.ST.Q, KV * s.ST.head ** 2.5);
    upd('fall: speed gained (energy)', s.ST.vz ** 2, s.ST.v0z ** 2 + 2 * g * s.ST.fall);
    const tf = (-s.ST.v0z + Math.sqrt(s.ST.v0z ** 2 + 2 * g * s.ST.fall)) / g;
    upd('fall: forward throw = horizontal speed x time of flight', s.ST.thr, s.ST.v0h * tf);
    upd('stream thins by continuity: Q = pi r^2 v', Math.PI * s.ST.r ** 2 * Math.hypot(s.ST.vz, s.ST.v0h), s.ST.Q);
    upd('Froude number at entry', s.ST.Fr, s.ST.vz / Math.sqrt(gp * s.ST.r));
    upd('share of the stream that floats', s.ST.w, 1 / (1 + (s.ST.Fr / 8) ** 4));
    if (t % 1000 === 0) rows.push([t / 1000, s.tilt, s.jug, s.ST.Q, s.ST.fall, s.ST.vz, s.ST.r * 20, s.ST.Fr, s.ST.w, s.SF.h, s.fill * 100]);
  }
  console.log('samples with milk flowing:', n);
  for (const k in mx) console.log((mx[k] * 100).toExponential(1).padStart(9) + ' %  max difference  ' + k);
  console.log('\n t(s) tilt  jug(ml) flow(ml/s) fall(cm) entry(cm/s) stream dia(mm) Froude floats  depth(cm) cup%');
  for (const r of rows) console.log(r.map((v, i) => v.toFixed([0, 0, 0, 1, 1, 0, 1, 1, 2, 2, 0][i]).padStart(8)).join(' '));
  await b.close();
})();

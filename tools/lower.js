// The "getting low" test. The simulated hand tips the phone to pour, then lowers it 10 cm at different speeds and holds it there.
// For each speed the app's reading of how far the jug came down is compared with the truth, once with the simulated front camera
// and once with motion sensors alone, over several noise seeds.   node tools/lower.js [seeds=4]
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const seeds = +((process.argv[2] || '').split('=')[1] || 4), drop = 10;
  const b = await chromium.launch(); const rows = [];
  for (const T of [0.5, 1.5, 3, 6]) for (const camOn of [true, false]) {
    const end = [], held = [];
    for (let seed = 1; seed <= seeds; seed++) {
      const p = await b.newPage({ viewport: { width: 390, height: 780 } });
      await p.clock.install({ time: 0 }); await p.goto('file://' + path.resolve(__dirname, '..', 'index.html')); await p.clock.pauseAt(1000); await p.clock.runFor(200);
      const cmds = [{ d: 1 }, { d: .9, tilt: 55 }, { d: 1.5, tilt: 60 }, { d: T, z: -drop, tilt: 61 }, { d: 2 }, { d: .8, tilt: 0 }];
      await p.evaluate(([cmds, o]) => { __dp.setPattern('free'); __dp.startReplay(cmds, o, 'test'); }, [cmds, { seed, cam: camOn }]);
      let ref = null, eRef = null, atEnd = null, atHold = null;
      for (let t = 0; t < (T + 9) * 1000; t += 50) { await p.clock.runFor(50);
        const s = await p.evaluate(() => { const q = __dp.pose(); q.rt = __dp.replay ? __dp.replay.t : null; return q; });
        if (s.rt == null || !s.truth || !s.est) continue;
        if (s.rt < 3.35) { if (s.Q > 0) { ref = s.truth.z; eRef = s.est[2]; } continue; }      // just before the hand starts down
        if (ref == null) continue;
        if (atEnd == null && s.rt >= 3.4 + T) atEnd = s.est[2] - eRef;
        if (atHold == null && s.rt >= 3.4 + T + 1.5) { atHold = s.est[2] - eRef; break; } }
      end.push(atEnd); held.push(atHold); await p.close();
    }
    const f = a => a.map(v => v == null ? '  -  ' : v.toFixed(1).padStart(5)).join(' '), m = a => (a.reduce((x, y) => x + y, 0) / a.length).toFixed(1);
    console.log(`lower ${drop} cm in ${String(T).padEnd(3)} s | ${camOn ? 'camera + sensors' : 'sensors alone   '} | app reads, as the hand stops: ${f(end)} (mean ${m(end)}) | 1.5 s later: ${f(held)} (mean ${m(held)})`);
  }
  await b.close();
})();

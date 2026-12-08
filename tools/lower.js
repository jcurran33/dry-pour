// The "getting low" test, and its sideways and forward equivalents. The simulated hand tips the phone to pour, then lowers it 10 cm at different speeds and holds it there.
// For each speed the app's reading of how far the jug came down is compared with the truth, once with the simulated back camera
// and once with motion sensors alone, over several noise seeds.
// The same is then done for a slide to the right and a push away from you.   node tools/lower.js [seeds=4] [only=x|y|z]
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const seeds = +((process.argv[2] || '').split('=')[1] || 4), drop = 10;
  const b = await chromium.launch(); const rows = [];
  // each move: which way (app's axes: 0 right, 1 away, 2 up), how far in cm, and what to call it
  const moves = [['lower', 2, -10, 'z'], ['slide right', 0, 4, 'x'], ['push away', 1, 4, 'y']];
  const only = (process.argv[3] || '').split('=')[1];
  for (const [name, ax, dist, key] of moves) { if (only && only !== key) continue;
   for (const T of ax === 2 ? [0.5, 1.5, 3, 6] : [0.5, 3]) for (const camOn of [true, false]) {
    const end = [], held = [];
    for (let seed = 1; seed <= seeds; seed++) {
      const p = await b.newPage({ viewport: { width: 390, height: 780 } });
      await p.clock.install({ time: 0 }); await p.goto('file://' + path.resolve(__dirname, '..', 'index.html')); await p.clock.pauseAt(5000); await p.clock.runFor(200);
      const cmds = [{ d: 1 }, { d: .9, tilt: 55 }, { d: 1.5, tilt: 60 }, { d: T, [key]: dist, tilt: 61 }, { d: 2 }, { d: .8, tilt: 0 }];
      // the app's own help with forward and back and its steady-hand allowance are switched off, so what is read is what was measured
      await p.evaluate(([cmds, o]) => { __dp.cfg.ease = false; __dp.cfg.steady = false; __dp.setPattern('free'); __dp.startReplay(cmds, o, 'test'); }, [cmds, { seed, cam: camOn }]);
      let ref = null, eRef = null, atEnd = null, atHold = null;
      for (let t = 0; t < (T + 9) * 1000; t += 50) { await p.clock.runFor(50);
        const s = await p.evaluate(() => { const q = __dp.pose(); q.rt = __dp.replay ? __dp.replay.t : null; return q; });
        if (s.rt == null || !s.truth || !s.est) continue;
        if (s.rt < 3.35) { if (s.Q > 0) { ref = s.truth[key]; eRef = s.est[ax]; } continue; }      // just before the hand starts to move
        if (ref == null) continue;
        if (atEnd == null && s.rt >= 3.4 + T) atEnd = s.est[ax] - eRef;
        if (atHold == null && s.rt >= 3.4 + T + 1.5) { atHold = s.est[ax] - eRef; break; } }
      end.push(atEnd); held.push(atHold); await p.close();
    }
    const f = a => a.map(v => v == null ? '  -  ' : v.toFixed(1).padStart(5)).join(' '), m = a => (a.reduce((x, y) => x + y, 0) / a.length).toFixed(1);
    console.log(`${name.padEnd(11)} ${String(Math.abs(dist)).padStart(2)} cm in ${String(T).padEnd(3)} s | ${camOn ? 'camera + sensors' : 'sensors alone   '} | app reads, as the hand stops: ${f(end)} (mean ${m(end)}) | 1.5 s later: ${f(held)} (mean ${m(held)})`);
   } }
  await b.close();
})();

// Records "Watch Claude pour" exactly as the app shows it: presses the real buttons, steps the clock, saves every frame.
// node rec.js <heart|rosetta> <frames-dir> [fps=20]
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
(async () => {
  const [pat, dir, fpsArg] = process.argv.slice(2), fps = +(fpsArg || 20), step = 1000 / fps;
  fs.mkdirSync(dir, { recursive: true });
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 2 });
  await p.clock.install({ time: 0 }); await p.goto('file://' + require('path').resolve(__dirname, '..', 'index.html')); await p.clock.pauseAt(5000); await p.clock.runFor(300);
  await p.click(`#patterns button[data-p="${pat}"]`); await p.clock.runFor(100);
  await p.click('#watch');
  let n = 0, done = 0;
  for (let t = 0; t < 20000 && done < fps * 2.5; t += step) {
    await p.clock.runFor(step); await p.screenshot({ path: path.join(dir, 'f' + String(n++).padStart(4, '0') + '.png') });
    const s = await p.evaluate(() => ({ sc: __dp.score, rp: !!__dp.replay })); if (!s.rp) done++;
  }
  const sc = await p.evaluate(() => __dp.score && ({ total: __dp.score.total, rows: __dp.score.rows, hash: __dp.score.hash }));
  console.log(pat, 'frames', n, JSON.stringify(sc));
  await p.screenshot({ path: path.join(dir, 'final.png'), clip: { x: 40, y: 250, width: 320, height: 300 } });
  await b.close();
})();

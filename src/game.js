/* ───────────── cup, jug, stream and plunge physics (cm, ml, s) ─────────────
   Cup: a round bowl (spherical inside), so the surface is a disc whose radius and height follow from the volume poured.
   Jug: a 350 ml pitcher. Milk spills once its level surface reaches the spout lip; the spout is a V-notch weir, so flow
        grows with head^2.5 and depends on tilt and on how much milk is left. You have to keep tipping as it empties.
   Stream: leaves the lip at the weir's critical speed, then it is a projectile: it speeds up as it falls, thins by
        continuity (r = sqrt(Q / pi v)), and lands ahead of the spout by its horizontal speed times its time of flight.
   Plunge: microfoam is lighter than coffee, so the stream entering the cup is a fountain in the fluid-mechanics sense.
        Its vertical Froude number Fr = vz / sqrt(g' r) sets how deep it dives (Turner: depth = 2.46 r Fr when forced).
        A fast thin stream from height dives and mixes into the coffee; a slow full stream laid on from close to the
        surface turns round at once and its foam floats, which is what draws the pattern. */
const GR = 981, GP = 216, FRC = 8, QREF = 20, DT = 1 / 60;
const ESP_ML = 45, CUP_ML = 180, JUG_ML = 230;
const CUP = { Rs: 4.35, H: 4.9, wall: .3 }; CUP.Rr = Math.sqrt(CUP.H * (2 * CUP.Rs - CUP.H));
const JUG = { w: 7.4, h: 9.2, b: 5.8, L: 7.5, Rt: 3.45, Rb: 3.85, sp: 1.0, KV: 16.9 };
const capVol = h => Math.PI * h * h * (3 * CUP.Rs - h) / 3;
const levelOf = ml => { let lo = 0, hi = CUP.H; for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2; if (capVol(m) < ml) lo = m; else hi = m; } return (lo + hi) / 2; };
const rad = d => clamp(d, 0, 89) * Math.PI / 180;
const jugDs = (tilt, ml) => { const tn = Math.tan(rad(tilt)), d0 = ml / (JUG.b * JUG.w); return d0 >= JUG.w / 2 * tn ? d0 + JUG.w / 2 * tn : Math.sqrt(2 * ml / JUG.b * tn); };
const jugHead = (tilt, ml) => (jugDs(tilt, ml) - JUG.h) * Math.cos(rad(tilt));
const fountain = Fr => Fr >= 3 ? 2.46 * Fr : Fr >= 1 ? .82 * Fr * Fr : .81 * Math.pow(Fr, 2 / 3);     // penetration depth over source radius

/* ───────────── game state ───────────── */
let pattern = 'heart', mode = 'touch', state = 'idle';
let vol = ESP_ML, jug = JUG_ML, tilt = 0, clock = 0, restT = 0, downT = 0, uprightT = 0, pourTime = 0, artT = 0, flowed = false;
const HOME = { x: 0, y: 2.2, z: 8 };
const tip = { x: 0, y: 2.2, z: 8 };                       // spout tip: x right, y toward the jug (the stream is thrown toward -y), z above the rim
const SF = { h: 0, zs: 0, a: 1, unit: 9 };                // liquid surface: depth, height relative to the rim, radius, cm per sim unit
let lx = .5, ly = .5, svx = 0, svy = 0, dirty = true, replay = null, camWait = 0;
const ST = { Q: 0, head: 0, v0h: 0, v0z: 0, fall: 0, tf: 0, thr: 0, vz: 0, v: 0, r: 0, Fr: 0, w: 0, fa: 0, depth: 0 };
const best = {}, cfg = { scale: 1, auto: false, invX: false, invY: false, invZ: false, rec: false, ease: true, cam: true, steady: true };
try { Object.assign(best, JSON.parse(localStorage.getItem('drypour.best3') || '{}')); Object.assign(cfg, JSON.parse(localStorage.getItem('drypour.cfg3') || '{}')); cfg.rec = false; } catch (e) {}
const saveCfg = () => { try { localStorage.setItem('drypour.cfg3', JSON.stringify(cfg)); } catch (e) {} };

const fillNow = () => vol / CUP_ML;
const mixNow = () => sstep(0, .72, (vol - ESP_ML) / vol);
function surfUpdate() { SF.h = levelOf(vol); SF.zs = SF.h - CUP.H; SF.a = Math.sqrt(SF.h * (2 * CUP.Rs - SF.h)); SF.unit = SF.a / CR; }
// lowest the spout can go: it can dip a little way into the mouth of the cup, but never into the liquid
const tipFloor = () => Math.hypot(tip.x, tip.y) < CUP.Rr - .5 ? Math.max(-1.5, SF.zs + .3) : .3;

function streamPhysics(pouring) {
  let Q = 0, hd = 0;
  if (pouring && jug > 4) { hd = jugHead(tilt, jug); if (hd > 0) Q = Math.min(60, JUG.KV * Math.pow(hd, 2.5)); }
  const v0 = Q > 0 ? Math.max(12, 24 * Math.sqrt(hd)) : 16, phi = clamp((tilt - 45) * .9, 0, 45) * Math.PI / 180;
  ST.Q = Q; ST.head = hd; ST.v0h = v0 * Math.cos(phi); ST.v0z = v0 * Math.sin(phi);
  ST.fall = Math.max(.05, tip.z - SF.zs);
  ST.tf = (-ST.v0z + Math.sqrt(ST.v0z * ST.v0z + 2 * GR * ST.fall)) / GR;
  ST.thr = ST.v0h * ST.tf; ST.vz = ST.v0z + GR * ST.tf; ST.v = Math.hypot(ST.vz, ST.v0h);
  if (Q <= 0) { ST.fa = ST.w = ST.depth = ST.r = ST.Fr = 0; return; }
  ST.r = Math.sqrt(Q / (Math.PI * ST.v)); ST.Fr = ST.vz / Math.sqrt(GP * ST.r);
  ST.w = 1 / (1 + Math.pow(ST.Fr / FRC, 4));
  ST.depth = Math.min(SF.h - .15, fountain(ST.Fr) * ST.r);
  ST.fa = sstep(.3, .7, ST.w) * clamp(Q / QREF, 0, 1.2);
}
// highest spout height (above the rim) at which this much flow still floats its foam
function floatCeiling(Q) {
  let z = null;
  for (let f = .1; f <= 9; f += .2) { const vz = Math.sqrt(2 * GR * f), r = Math.sqrt(Q / (Math.PI * Math.hypot(vz, 20))); if (1 / (1 + Math.pow(vz / Math.sqrt(GP * r) / FRC, 4)) >= .5) z = f + SF.zs; else break; }
  return z;
}

function advance(dt) {
  if (replay) replay.step(dt);
  if (state === 'test') testStep(dt);
  if (state === 'pouring' || state === 'ready') readInput(dt);
  surfUpdate();
  const pouring = state === 'pouring';
  streamPhysics(pouring);
  if (pouring && ST.Q > 0 && !flowed) { flowed = true; onFirstFlow(); }
  let tx = .5 + tip.x / SF.unit, ty = .5 + (tip.y - ST.thr) / SF.unit;
  const dd = Math.hypot(tx - .5, ty - .5), m = CR - .03; if (dd > m) { tx = .5 + (tx - .5) * m / dd; ty = .5 + (ty - .5) * m / dd; }
  const k = 1 - Math.exp(-dt / .035), nx = lx + (tx - lx) * k, ny = ly + (ty - ly) * k;
  svx = clamp((nx - lx) / dt, -3, 3); svy = clamp((ny - ly) / dt, -3, 3); lx = nx; ly = ny;
  const flowN = clamp(ST.Q / QREF, 0, 1.25);
  surfK = 81 / (SF.unit * SF.unit);
  if (flowN > 0 || simEnergy > 1e-9) { simStep(dt, lx, ly, svx, svy, flowN, ST.fa, ST.w); dirty = true; }
  if (ST.Q > 0) { vol = Math.min(CUP_ML, vol + ST.Q * dt); jug = Math.max(0, jug - ST.Q * dt); pourTime += dt; if (ST.fa > .4) artT += dt; }
  clock += dt;
  // upright, the back camera faces the wall and has nothing to follow; that is normal. It only counts as lost once the phone has been
  // tipped over the bench for a while and the camera still has not picked the surface up.
  camWait = (state === 'pouring' || state === 'test') && mode === 'tilt' && cam.on && !camLive() && tilt >= 40 ? camWait + dt : 0;
  if (state === 'ready') { uprightT = tilt < 28 && mo.gyro < 90 ? uprightT + dt : 0; if (uprightT > .6) beginPour(); }
  else if (state === 'pouring') {
    restT = ST.Q > 0 ? 0 : restT + dt;
    downT = flowed && tilt < 12 ? downT + dt : 0;
    // The pour ends when the cup is full or the jug is empty, or when you press Finish. Easing off or pausing never ends it. The one
    // shortcut: with the cup nearly full already, standing the jug upright for four seconds counts as putting it down.
    if (vol >= CUP_ML - .5 || jug <= 4 || (downT > 4 && fillNow() > .85) || (replay && replay.done && downT > 1)) finish();
  } else if (state === 'settling') { restT += dt; if (restT > .9) showScore(); }
}

function newCup() {
  resetCup(); vol = ESP_ML; jug = JUG_ML; tilt = 0; tip.x = HOME.x; tip.y = HOME.y; tip.z = HOME.z; lx = .5; ly = .5; svx = svy = 0; flowed = false;
  clock = restT = downT = uprightT = pourTime = artT = camWait = 0; ST.Q = ST.fa = ST.w = ST.depth = 0; surfUpdate(); dirty = true;
}
function finish() { state = 'settling'; restT = 0; if (rec.on) { rec.on = false; rec.done = true; } refreshUI(); }

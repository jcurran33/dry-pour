/* ───────────── drawing: the cup seen from across the bench, the jug coming in from the top ─────────────
   One oblique view, like a camera looking down at the cup from the far side. The jug enters from the top of the screen with its
   spout toward you, so the spout tip is the single point you aim with. Raise the phone and the jug rises and the stream lengthens;
   the cup is a real bowl, so you see the liquid climb the wall as it fills. Everything is drawn in centimetres through one projection. */
const scene = $('#scene'), ctx = scene.getContext('2d');
const liq = document.createElement('canvas'); liq.width = liq.height = ND;
const lctx = liq.getContext('2d'), limg = lctx.createImageData(ND, ND);
const EL = 50 * Math.PI / 180, SE = Math.sin(EL), CE = Math.cos(EL), TAU = Math.PI * 2;
let VW = 360, VH = 480, dpr = 1, zoomZ = 8;
const VU = { s: 24, cx: 180, cy: 280 };
const PX = X => VU.cx + VU.s * X, PY = (Y, Z) => VU.cy - VU.s * (Y * SE + Z * CE);

function paintLiquid() {
  const px = limg.data, mix = mixNow();
  const d0r = 70 + 62 * mix, d0g = 33 + 50 * mix, d0b = 14 + 36 * mix;       // dark crema → latte tan as milk mixes in
  const d1r = 186 + 26 * mix, d1g = 114 + 44 * mix, d1b = 52 + 52 * mix;
  for (let n = 0; n < dyeList.length; n++) {
    const k = dyeList[n], d = D[k], c = C[k], t = d <= .3 ? 0 : d >= .7 ? 1 : (d - .3) * 2.5, w = t * t * (3 - 2 * t), o = k * 4;
    let sh = .94 + .06 * d + .55 * (d - D[k + ND]) + .25 * (c - C[k + ND]);    // foam stands a little proud of the crema: light it from the far side
    sh = sh < .8 ? .8 : sh > 1.06 ? 1.06 : sh;
    px[o] = Math.min(255, ((d0r + (d1r - d0r) * c) * (1 - w) + 250 * w) * sh);
    px[o + 1] = Math.min(255, ((d0g + (d1g - d0g) * c) * (1 - w) + 241 * w) * sh);
    px[o + 2] = Math.min(255, ((d0b + (d1b - d0b) * c) * (1 - w) + 226 * w) * sh);
    px[o + 3] = 255;
  }
  lctx.putImageData(limg, 0, 0);
}

const ell = (c, x, y, rx, ry) => { c.beginPath(); c.ellipse(x, y, Math.max(.01, rx), Math.max(.01, ry), 0, 0, TAU); };
function steel(c, x0, x1) {
  const g = c.createLinearGradient(x0, 0, x1, 0);
  g.addColorStop(0, '#50656c'); g.addColorStop(.12, '#8fa3a9'); g.addColorStop(.3, '#eef3f4'); g.addColorStop(.42, '#b9c7cb'); g.addColorStop(.72, '#84989e'); g.addColorStop(.9, '#aab9bd'); g.addColorStop(1, '#4a5d63');
  return g;
}

function drawCup(c, o) {
  const s = VU.s, cx = VU.cx, cy = VU.cy, Rr = CUP.Rr, Ro = Rr + CUP.wall, zc = CUP.Rs - CUP.H, Rso = CUP.Rs + CUP.wall;
  const scy = PY(0, zc), zt = -CUP.H - .5, sy0 = PY(0, zt);
  let g;
  if (!o.served) {
    // saucer and the shadow the cup throws on it
    g = c.createRadialGradient(cx - 2 * s, sy0 - 2 * s, s, cx, sy0, 6.6 * s);
    g.addColorStop(0, '#f4efe4'); g.addColorStop(.75, '#e2dacb'); g.addColorStop(1, '#bdb4a3');
    c.save(); c.translate(0, sy0); c.scale(1, SE); c.translate(0, -sy0);
    c.fillStyle = 'rgba(2,12,14,.45)'; ell(c, cx + .5 * s, sy0 + .9 * s, 6.9 * s, 6.9 * s); c.fill();
    c.fillStyle = g; ell(c, cx, sy0, 6.5 * s, 6.5 * s); c.fill();
    c.strokeStyle = 'rgba(120,108,90,.35)'; c.lineWidth = .08 * s; ell(c, cx, sy0, 4.3 * s, 4.3 * s); c.stroke();
    g = c.createRadialGradient(cx + .6 * s, sy0 + 1.2 * s, 2 * s, cx + .6 * s, sy0 + 1.2 * s, 5.6 * s);
    g.addColorStop(0, 'rgba(40,30,18,.5)'); g.addColorStop(1, 'rgba(40,30,18,0)'); c.fillStyle = g; ell(c, cx + .6 * s, sy0 + 1.2 * s, 5.6 * s, 5.6 * s); c.fill();
    c.restore();
  }
  // handle, then the bowl
  c.lineCap = 'round'; c.strokeStyle = '#d8d0c1'; c.lineWidth = .8 * s;
  c.beginPath(); c.ellipse(cx + (Rso + .5) * s, PY(0, -2.2), 1.5 * s, 1.7 * s * CE + .5 * s, 0, -Math.PI * .55, Math.PI * .55); c.stroke();
  c.strokeStyle = 'rgba(255,255,255,.5)'; c.lineWidth = .16 * s;
  c.beginPath(); c.ellipse(cx + (Rso + .5) * s, PY(0, -2.2) - .1 * s, 1.5 * s, 1.7 * s * CE + .5 * s, 0, -Math.PI * .45, -Math.PI * .1); c.stroke();
  g = c.createRadialGradient(cx - 2.2 * s, scy + .5 * s, .5 * s, cx - .6 * s, scy, Rso * s * 1.05);
  g.addColorStop(0, '#fffdf6'); g.addColorStop(.45, '#eee7da'); g.addColorStop(.85, '#cfc6b5'); g.addColorStop(1, '#a89e8c');
  c.fillStyle = g; c.beginPath(); c.ellipse(cx, cy, Ro * s, Ro * s * SE, 0, Math.PI, TAU); c.arc(cx, scy, Rso * s, 0, Math.PI); c.closePath(); c.fill();
  // inside wall, lit on the far side
  c.save(); ell(c, cx, cy, Rr * s, Rr * s * SE); c.clip();
  g = c.createLinearGradient(0, cy - Rr * s * SE, 0, cy + Rr * s * SE);
  g.addColorStop(0, '#f3ecdf'); g.addColorStop(.55, '#d9d0bf'); g.addColorStop(1, '#a79c89'); c.fillStyle = g; c.fillRect(cx - Rr * s, cy - Rr * s, 2 * Rr * s, 2 * Rr * s);
  const lcy = PY(0, SF.zs), la = SF.a * s, un = SF.unit * s;
  g = c.createRadialGradient(cx, lcy, la * .9, cx, lcy, la * 1.25); g.addColorStop(0, 'rgba(70,52,30,.5)'); g.addColorStop(1, 'rgba(70,52,30,0)');
  c.save(); c.translate(0, lcy); c.scale(1, SE); c.translate(0, -lcy); c.fillStyle = g; ell(c, cx, lcy, la * 1.25, la * 1.25); c.fill(); c.restore();
  // the liquid surface: the simulation's own picture, laid flat at the current level
  c.save(); ell(c, cx, lcy, la, la * SE); c.clip();
  c.save(); c.translate(cx - un / 2, lcy + un * SE / 2); c.scale(un / ND, -un * SE / ND);
  c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high'; c.drawImage(liq, 0, 0);
  if (o.guide && pattern !== 'free') {
    const u = x => x * ND;
    c.setLineDash([4, 5]); c.lineWidth = 1.5; c.strokeStyle = 'rgba(255,255,255,.5)'; c.beginPath();
    if (pattern === 'heart') HEART.pts.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](u(.5 + .31 * p[0]), u(.53 + .31 * p[1])));
    else { c.moveTo(u(.5), u(.83));
      c.bezierCurveTo(u(.36), u(.7), u(.2), u(.44), u(.33), u(.24)); c.bezierCurveTo(u(.4), u(.14), u(.6), u(.14), u(.67), u(.24));
      c.bezierCurveTo(u(.8), u(.44), u(.64), u(.7), u(.5), u(.83));
      for (let i = 0; i < 4; i++) { const y = .36 + i * .1, w = .19 - i * .035; c.moveTo(u(.5 - w), u(y + .05)); c.quadraticCurveTo(u(.5), u(y - .07), u(.5 + w), u(y + .05)); } }
    c.stroke(); c.setLineDash([]);
  }
  c.restore();
  // gloss, meniscus, and the shade of the near wall when the cup is still low
  c.save(); c.translate(0, lcy); c.scale(1, SE); c.translate(0, -lcy);
  g = c.createRadialGradient(cx, lcy, la * .78, cx, lcy, la); g.addColorStop(0, 'rgba(40,16,4,0)'); g.addColorStop(1, 'rgba(40,16,4,.4)'); c.fillStyle = g; ell(c, cx, lcy, la, la); c.fill();
  g = c.createRadialGradient(cx - la * .35, lcy + la * .5, 0, cx - la * .35, lcy + la * .5, la * .7); g.addColorStop(0, 'rgba(255,255,255,.13)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; ell(c, cx, lcy, la, la); c.fill();
  c.restore();
  const deep = clamp(-SF.zs / 3, 0, 1);
  g = c.createLinearGradient(0, cy + Rr * s * SE, 0, cy + Rr * s * SE - (.5 + 2.9 * deep) * s); g.addColorStop(0, 'rgba(20,10,4,' + (.06 + .6 * deep) + ')'); g.addColorStop(1, 'rgba(20,10,4,0)');
  c.fillStyle = g; c.fillRect(cx - la, lcy - la, 2 * la, 2 * la + 4 * s);
  if (!o.served) drawOnSurface(c, o, lcy);
  c.restore();
  c.restore();
  // rim
  g = c.createLinearGradient(cx - Ro * s, cy - Ro * s, cx + Ro * s, cy + Ro * s); g.addColorStop(0, '#fffdf7'); g.addColorStop(.6, '#ebe4d6'); g.addColorStop(1, '#c9c0af');
  c.fillStyle = g; c.beginPath(); c.ellipse(cx, cy, Ro * s, Ro * s * SE, 0, 0, TAU); c.ellipse(cx, cy, Rr * s, Rr * s * SE, 0, 0, TAU); c.fill('evenodd');
  c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = .09 * s; c.beginPath(); c.ellipse(cx, cy, (Rr + .16) * s, (Rr + .16) * s * SE, 0, Math.PI * 1.05, Math.PI * 1.45); c.stroke();
}

// things lying on the liquid: the jug's shadow, where the stream goes in, and the aiming ring
function drawOnSurface(c, o, lcy) {
  const s = VU.s, live = o.live;
  if (!live) return;
  const fx = PX(tip.x), fy = PY(tip.y + 1.6, SF.zs), k = 1 / (1 + ST.fall / 5);
  let g = c.createRadialGradient(fx, fy, 0, fx, fy, (2.4 + .12 * ST.fall) * s); g.addColorStop(0, 'rgba(15,8,2,' + (.38 * k) + ')'); g.addColorStop(1, 'rgba(15,8,2,0)');
  c.save(); c.translate(0, fy); c.scale(1, SE); c.translate(0, -fy); c.fillStyle = g; ell(c, fx, fy, 4 * s, 4 * s); c.fill(); c.restore();
  const x = PX((lx - .5) * SF.unit), y = PY((ly - .5) * SF.unit, SF.zs);
  if (ST.Q > 0) {
    const r = Math.max(1.5, ST.r * s);
    if (ST.w < .5) {                       // diving: a dark dimple with ripples running out
      c.fillStyle = 'rgba(30,14,4,.45)'; ell(c, x, y, r * 2.1, r * 2.1 * SE); c.fill();
      c.strokeStyle = 'rgba(255,244,225,.3)'; c.lineWidth = 1.2;
      for (let i = 0; i < 2; i++) { const q = (clock * 2.4 + i * .5) % 1; c.globalAlpha = 1 - q; ell(c, x, y, r * (2.2 + 5 * q), r * (2.2 + 5 * q) * SE); c.stroke(); } c.globalAlpha = 1;
    } else { c.fillStyle = 'rgba(255,252,244,.9)'; ell(c, x, y, r * 1.5, r * 1.5 * SE); c.fill(); }
  } else if (state !== 'settling' && state !== 'scored') {
    c.strokeStyle = 'rgba(255,179,71,.95)'; c.lineWidth = 2; ell(c, x, y, .5 * s, .5 * s * SE); c.stroke();
    c.beginPath(); c.moveTo(x - .9 * s, y); c.lineTo(x - .25 * s, y); c.moveTo(x + .25 * s, y); c.lineTo(x + .9 * s, y); c.stroke();
  }
}

function drawStream(c) {
  if (ST.Q <= 0) return;
  const s = VU.s, n = 14, L = [], Rt = [];
  for (let i = 0; i <= n; i++) {
    const t = ST.tf * i / n, vz = ST.v0z + GR * t, v = Math.hypot(vz, ST.v0h);
    const x = PX(tip.x), y = PY(tip.y - ST.v0h * t, tip.z - ST.v0z * t - .5 * GR * t * t);
    const w = Math.max(.9, Math.max(Math.sqrt(ST.Q / (Math.PI * v)), i === 0 ? .32 : 0) * s);
    L.push([x - w, y]); Rt.push([x + w, y]);
  }
  c.save(); c.beginPath(); c.rect(0, 0, VW, VU.cy); c.ellipse(VU.cx, VU.cy, CUP.Rr * s, CUP.Rr * s * SE, 0, 0, TAU); c.clip();
  const g = c.createLinearGradient(L[0][0], 0, Rt[0][0], 0); g.addColorStop(0, '#fffaf0'); g.addColorStop(.6, '#f6eedf'); g.addColorStop(1, '#d9ccb4');
  c.fillStyle = g; c.beginPath(); L.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](p[0], p[1])); for (let i = n; i >= 0; i--) c.lineTo(Rt[i][0], Rt[i][1]); c.closePath(); c.fill();
  c.restore();
}

function drawJug(c) {
  const s = VU.s, th = rad(tilt), sn = Math.sin(th), cs = Math.cos(th);
  const a = [0, -sn, cs], d = [0, -cs, -sn];                      // jug axis (base to rim) and the direction the spout points
  const k = Math.sin(th + EL), off = JUG.Rt + JUG.sp;
  const rim = [tip.x - d[0] * off, tip.y - d[1] * off, tip.z - d[2] * off], base = [rim[0] - a[0] * JUG.h, rim[1] - a[1] * JUG.h, rim[2] - a[2] * JUG.h];
  const rx = PX(rim[0]), ry = PY(rim[1], rim[2]), bx = PX(base[0]), by = PY(base[1], base[2]), Rt = JUG.Rt * s, Rb = JUG.Rb * s;
  const pt = (o, al, r, t) => { const c0 = Math.cos(al) * r, s0 = Math.sin(al) * r; return [PX(o[0] + s0 + a[0] * t), PY(o[1] + c0 * d[1] + a[1] * t, o[2] + c0 * d[2] + a[2] * t)]; };
  // handle (far side), then the body
  const h0 = pt(rim, Math.PI, JUG.Rt, -1.3), h1 = pt(base, Math.PI, JUG.Rb, 2.6), hm = pt(rim, Math.PI, JUG.Rt + 5.2, -JUG.h * .45);
  c.lineCap = 'round'; c.strokeStyle = '#6f858c'; c.lineWidth = .95 * s; c.beginPath(); c.moveTo(h0[0], h0[1]); c.quadraticCurveTo(hm[0], hm[1], h1[0], h1[1]); c.stroke();
  c.strokeStyle = '#c3d0d3'; c.lineWidth = .3 * s; c.beginPath(); c.moveTo(h0[0], h0[1]); c.quadraticCurveTo(hm[0], hm[1], h1[0], h1[1]); c.stroke();
  c.fillStyle = steel(c, bx - Rb, bx + Rb);
  c.beginPath(); c.moveTo(rx - Rt, ry); c.lineTo(rx + Rt, ry); c.lineTo(bx + Rb, by); c.lineTo(bx - Rb, by); c.closePath(); c.fill();
  ell(c, bx, by, Rb, Rb * Math.abs(k)); c.fill(); ell(c, rx, ry, Rt, Rt * Math.abs(k)); c.fill();
  // spout lip
  const pl = pt(rim, -.55, JUG.Rt, 0), pr = pt(rim, .55, JUG.Rt, 0), tp = [PX(tip.x), PY(tip.y, tip.z)];
  c.fillStyle = steel(c, pl[0], pr[0]); c.beginPath(); c.moveTo(pl[0], pl[1]); c.quadraticCurveTo(tp[0] - .25 * s, tp[1], tp[0], tp[1] + .12 * s); c.quadraticCurveTo(tp[0] + .25 * s, tp[1], pr[0], pr[1]); c.closePath(); c.fill();
  // the mouth: inside wall and the milk lying level in it
  c.save(); ell(c, rx, ry, Rt * .95, Rt * .95 * Math.abs(k)); c.clip();
  let g = c.createLinearGradient(0, ry - Rt, 0, ry + Rt); g.addColorStop(0, '#93a6ac'); g.addColorStop(1, '#3c4d53'); c.fillStyle = g; c.fillRect(rx - Rt, ry - Rt, 2 * Rt, 2 * Rt);
  const ds = Math.min(jugDs(tilt, jug), JUG.h + .5), tw = ds / JUG.h, Zm = base[2] + d[2] * (JUG.Rb + (JUG.Rt - JUG.Rb) * tw) + a[2] * ds, P = [];
  for (let i = 0; i < 32; i++) {
    const al = i / 32 * TAU, cphi = Math.cos(al), den = a[2] * JUG.h + cphi * d[2] * (JUG.Rt - JUG.Rb); if (Math.abs(den) < 1e-3) continue;
    let t = (Zm - base[2] - cphi * d[2] * JUG.Rb) / den; if (t < 0) continue; if (t > 1) t = 1;
    P.push(pt(base, al, JUG.Rb + (JUG.Rt - JUG.Rb) * t, t * JUG.h));
  }
  if (P.length > 2 && jug > 1) {
    g = c.createLinearGradient(0, ry - Rt, 0, ry + Rt); g.addColorStop(0, '#fffaf0'); g.addColorStop(1, '#e6dcc8'); c.fillStyle = g;
    c.beginPath(); P.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](p[0], p[1])); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(120,100,70,.35)'; c.lineWidth = 1; c.stroke();
  }
  c.restore();
  c.strokeStyle = '#f2f6f7'; c.lineWidth = .13 * s; ell(c, rx, ry, Rt * .97, Rt * .97 * Math.abs(k)); c.stroke();
  if (ST.Q > 0) { c.fillStyle = '#fbf5e8'; c.beginPath(); c.moveTo(rx - .5 * s, ry + (Rt * k) * .8); c.lineTo(tp[0] - .3 * s, tp[1]); c.lineTo(tp[0] + .3 * s, tp[1]); c.lineTo(rx + .5 * s, ry + (Rt * k) * .8); c.closePath(); c.fill(); }
  return tp;
}

function drawScene(c, o) {
  c.clearRect(0, 0, VW, VH);
  drawCup(c, o);
  if (o.served || !o.live) return;
  // plumb line from the spout to the surface, so height reads at a glance
  const tx = PX(tip.x), ty = PY(tip.y, tip.z), sy = PY(tip.y, SF.zs);
  drawJug(c);
  if (ST.Q <= 0) { c.strokeStyle = 'rgba(255,179,71,.8)'; c.setLineDash([3, 4]); c.lineWidth = 1.5; c.beginPath(); c.moveTo(tx, ty); c.lineTo(tx, sy); c.stroke(); c.setLineDash([]); }
  drawStream(c);
  c.fillStyle = '#ffb347'; c.strokeStyle = 'rgba(0,0,0,.5)'; c.lineWidth = 1; ell(c, tx, ty + .05 * VU.s, 3.2, 3.2); c.fill(); c.stroke();
  c.font = '500 11px ' + getComputedStyle(document.body).getPropertyValue('--mono'); c.textBaseline = 'middle';
  const lab = ST.fall.toFixed(1) + ' cm', lx0 = tx + 10, ly0 = (ty + sy) / 2, wd = c.measureText(lab).width + 10;
  c.fillStyle = 'rgba(6,22,26,.72)'; c.beginPath(); c.roundRect ? c.roundRect(lx0, ly0 - 9, wd, 18, 4) : c.rect(lx0, ly0 - 9, wd, 18); c.fill();
  c.fillStyle = ST.Q > 0 ? (ST.w >= .5 ? '#f6eedf' : '#e8a763') : '#ffb347'; c.fillText(lab, lx0 + 5, ly0 + .5);
}

function layout() {
  const st = $('#stage'), w = st.clientWidth, h = st.clientHeight; if (!w || !h) return;
  dpr = Math.min(2.5, window.devicePixelRatio || 1); VW = w; VH = h;
  scene.width = Math.round(w * dpr); scene.height = Math.round(h * dpr); scene.style.width = w + 'px'; scene.style.height = h + 'px';
  dirty = true;
}
// frame the shot: push in on the cup as the jug comes down to it
function frameView(dt) {
  zoomZ += (clamp(tip.z, 0, 9) - zoomZ) * (1 - Math.exp(-dt / .5));
  VU.s = Math.min(VW / (13.4 + .25 * zoomZ), VH / (17.5 + .6 * zoomZ)); VU.cx = VW * .47; VU.cy = VH - 8.9 * VU.s;
  if (VU.cy < VH * .52) VU.cy = VH * .52;
}
function drawServed(cv) {
  const c = cv.getContext('2d'), keep = [VU.s, VU.cx, VU.cy, VW, VH];
  VW = cv.width; VH = cv.height; VU.s = cv.width / 9.8; VU.cx = cv.width * .46; VU.cy = cv.height * .43;
  c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, VW, VH); drawCup(c, { served: true });
  [VU.s, VU.cx, VU.cy, VW, VH] = keep;
}

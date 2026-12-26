{
  const S = Splash, $ = i => document.getElementById(i), clamp = S.clamp, TAU = Math.PI * 2;
  const vi = (v, d = 0) => v.toLocaleString('vi-VN', { minimumFractionDigits: d, maximumFractionDigits: d });
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const KEY = 'splash-sim-v1';
  let P = S.applyPreset(S.DEFAULTS, 'nuoc'), preset = 'nuoc', speed = 1, zoom = false, paused = calm, sim, seed = 7;

  // ---------- Màu theo giao diện ----------
  const LIGHT = { tile: '#1f63b0', tile2: '#2a70bf', grout: '#17508f', edge: '#4b8fd8', floor: '#e8eef4', floorL: '#c4d0dd', base: '#f7fafc', wall: '#0f3766', p1: '#ffffff', p2: '#e6edf4', p3: '#bccad9', cav1: '#aec3d8', cav2: '#7f9dbd', ink: '#0d2340', cloth: '#dccfb4', cloth2: '#c3b492', cloth3: '#a6966f', stain: '#a87400' };
  const DARK = { tile: '#143f73', tile2: '#184a86', grout: '#0e3059', edge: '#2c659f', floor: '#8fa3b8', floorL: '#6f859d', base: '#a9bbcd', wall: '#081d38', p1: '#e9f0f7', p2: '#c3d0de', p3: '#8ea2b8', cav1: '#7d97b3', cav2: '#56728f', ink: '#04101f', cloth: '#b5a88c', cloth2: '#978a6d', cloth3: '#786c50', stain: '#7a5200' };
  let C = LIGHT;
  function theme() {
    const t = document.documentElement.dataset.theme;
    C = (t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches) ? DARK : LIGHT;
    bgKey = ''; mapDirty = true;
  }

  // ---------- Vết ố, màng nước, sóng ----------
  let stains = [], mapDirty = true, films = [], crowns = [], bubbles = [], flushing = 0;
  const W = 72, wave = new Float32Array(W), wv = new Float32Array(W);
  const dia = ml => Math.cbrt(6 * ml * 1e-6 / Math.PI);
  function stain(h, ml) {
    if (h.zone === 'bowl') return;
    const s = { zone: h.zone, x: h.x, y: h.y, z: h.z, r: dia(ml) * 1.9, up: h.n[1] > .5, rx: h.x - S.nozzle(P).x };
    if (stains.length > 2600) stains[Math.random() * 2600 | 0] = s; else stains.push(s);
    mapDirty = true;
  }
  function pool() { return S.at(S.IN, P.water / 100); }
  function poke(x, v) {
    const p = pool(), i = clamp(Math.round((x - p[0]) / (p[1] - p[0]) * (W - 1)), 1, W - 2);
    wv[i] -= v; wv[i - 1] -= v * .5; wv[i + 1] -= v * .5;
  }
  function hooks() {
    sim.hook.hit = (h, p, U) => {
      if (h.zone !== 'bowl') return stain(h, p.ml);
      if (h.kind === 'water') {
        poke(h.x, .10 * U * (P.paper ? .2 : 1));
        crowns.push({ x: h.x, z: h.z, a: 0, r: p.D * 1.6 }); if (crowns.length > 14) crowns.shift();
        if (Math.random() < .3 && bubbles.length < 90) bubbles.push({ x: h.x + (Math.random() - .5) * .05, z: -Math.abs(h.z + (Math.random() - .5) * .07), r: .0015 + Math.random() * .0035, a: 0, l: .6 + Math.random() * 2.2, v: (Math.random() - .5) * .05 });
      } else if (h.kind === 'solid') {
        const s = S.at(S.IN, h.y), a = (s[1] - s[0]) / 2, c = (s[0] + s[1]) / 2;
        films.push({ y: h.y, f: Math.atan2(-Math.abs(h.z) / s[2], (h.x - c) / a), a: 0 }); if (films.length > 46) films.shift();
      }
    };
    sim.hook.land = (h, p) => { if (h.zone !== 'bowl') stain(h, p.ml); else if (h.kind === 'water') poke(h.x, .004 * p.D * 1e3); };
  }

  // ---------- Khung nhìn ----------
  const cv = $('c'), g = cv.getContext('2d'), bg = document.createElement('canvas'), b = bg.getContext('2d');
  let cw = 0, ch = 0, dpr = 1, cam = null, bgKey = '';
  const OB = .22;
  function goal() {
    const head = $('c').parentNode.querySelector('h1').offsetHeight + 34;
    if (zoom) { const k = Math.min(cw / .66, (ch - 20) / .50); return { k, ox: cw / 2 - .25 * k, oy: ch - .02 * ch + .05 * k }; }
    const x0 = -Math.max(.40, P.dist / 100 + .25), k = Math.min(cw / (.80 - x0), (ch - head) / 1.16);
    return { k, ox: cw - .80 * k - Math.max(0, cw - (.80 - x0) * k) * .1, oy: ch - .135 * k };
  }
  const X = x => cam.ox + x * cam.k, Y = (y, z = 0) => cam.oy - y * cam.k + z * OB * cam.k;
  const wx = px => (px - cam.ox) / cam.k, wy = py => (cam.oy - py) / cam.k;

  function profile(c, t, side, y0, y1, n = 46) { for (let i = 0; i <= n; i++) { const y = y0 + (y1 - y0) * i / n; c.lineTo(X(S.at(t, y)[side]), Y(y)); } }
  function half(c, t, y, dir, shrink = 0) {                       // nửa vành phía xa, dir=1: từ trước ra sau
    const s = S.at(t, y), a = (s[1] - s[0]) / 2 - shrink, m = (s[0] + s[1]) / 2;
    for (let i = 0; i <= 30; i++) { const f = Math.PI * (dir > 0 ? 1 - i / 30 : i / 30); c.lineTo(X(m + a * Math.cos(f)), Y(y, -(s[2] - shrink) * Math.sin(f))); }
  }
  function lin(c, x0, y0, x1, y1, ...st) { const q = c.createLinearGradient(x0, y0, x1, y1); st.forEach((s, i) => q.addColorStop(i / (st.length - 1), s)); return q; }
  function rr(c, x, y, w, h, r) { c.beginPath(); c.roundRect(x, y, w, h, r); }

  function trap(c) {
    const yw = P.water / 100; c.beginPath(); c.moveTo(X(.345), Y(.112)); c.bezierCurveTo(X(.42), Y(.045), X(.445), Y(.10), X(.468), Y(yw - .02));
    c.bezierCurveTo(X(.49), Y(yw + .055), X(.555), Y(yw + .05), X(.562), Y(yw - .07)); c.lineTo(X(.565), Y(-.002));
  }

  function drawBg() {
    const key = [cw, ch, cam.k.toFixed(2), cam.ox.toFixed(1), cam.oy.toFixed(1), P.water, P.seat, P.posture, C.tile].join();
    if (key === bgKey) return; bgKey = key;
    const k = cam.k, c = b, t = .1 * k, o = Math.max(1, .0035 * k);
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    // tường gạch
    const fy = Y(0, -.5);
    c.fillStyle = C.grout; c.fillRect(0, 0, cw, ch);
    const i0 = Math.floor(wx(0) / .1), i1 = Math.ceil(wx(cw) / .1);
    for (let j = 0; fy - j * t > -t; j++) for (let i = i0; i < i1; i++) {
      const x = X(i * .1), y = fy - (j + 1) * t, h = Math.abs(Math.sin(i * 12.9 + j * 78.2) * 43758.5) % 1;
      c.fillStyle = h > .72 ? C.tile2 : C.tile; c.fillRect(x + o * .5, y + o * .5, t - o, t - o);
      c.fillStyle = C.edge; c.globalAlpha = .5; c.fillRect(x + o * .5, y + o * .5, t - o, o * .7); c.fillRect(x + o * .5, y + o * .5, o * .7, t - o); c.globalAlpha = 1;
    }
    const gl = c.createRadialGradient(cw * .3, ch * .1, 0, cw * .3, ch * .1, Math.max(cw, ch));
    gl.addColorStop(0, 'rgba(255,255,255,.16)'); gl.addColorStop(.55, 'rgba(255,255,255,0)'); gl.addColorStop(1, 'rgba(0,10,30,.34)');
    c.fillStyle = gl; c.fillRect(0, 0, cw, ch);
    // sàn
    c.fillStyle = C.floor; c.fillRect(0, fy, cw, ch - fy);
    c.strokeStyle = C.floorL; c.lineWidth = Math.max(1, .003 * k); c.beginPath();
    for (let z = -.5; z < .8; z += .15) { const y = Y(0, z); c.moveTo(0, y); c.lineTo(cw, y); }
    for (let i = Math.floor(wx(0) / .15); i < wx(cw) / .15; i++) { c.moveTo(X(i * .15), fy); c.lineTo(X(i * .15), ch); }
    c.stroke();
    c.fillStyle = C.base; c.fillRect(0, fy - .035 * k, cw, .035 * k); c.fillStyle = 'rgba(5,25,55,.22)'; c.fillRect(0, fy, cw, .008 * k);
    // tường sau két, cắt ngang
    c.fillStyle = C.wall; c.fillRect(X(S.WALL_X + .012), 0, cw, ch); c.fillStyle = C.base; c.fillRect(X(S.WALL_X), 0, .012 * k, Y(0));
    // bóng bồn
    c.fillStyle = 'rgba(8,30,60,.26)'; c.beginPath(); c.ellipse(X(.42), Y(0, .03), .33 * k, .045 * k, 0, 0, TAU); c.fill();

    // ống xả ra tường và két nước
    const ink = (w = 1) => { c.strokeStyle = C.ink; c.lineWidth = Math.max(1.4, .0055 * k * w); c.lineJoin = 'round'; };
    c.fillStyle = lin(c, X(S.TANK.x), 0, X(.71), 0, C.p1, C.p2, C.p3);
    c.beginPath(); c.roundRect(X(S.TANK.x), Y(.785), .175 * k, .365 * k, [.012 * k, .012 * k, .03 * k, .03 * k]); c.fill(); ink(); c.stroke();
    c.fillStyle = C.p1; rr(c, X(S.TANK.x - .012), Y(.812), .2 * k, .034 * k, .012 * k); c.fill(); c.stroke();
    c.fillStyle = C.p3; rr(c, X(.595), Y(.824), .05 * k, .013 * k, .005 * k); c.fill(); c.stroke();
    // nắp và bệ dựng
    const down = P.seat || P.posture === 'sit';
    c.fillStyle = lin(c, X(.505), 0, X(.525), 0, C.p1, C.p3); rr(c, X(.506), Y(.84), .017 * k, .42 * k, .008 * k); c.fill(); c.stroke();
    if (!down) { c.fillStyle = C.p2; rr(c, X(.486), Y(.815), .016 * k, .395 * k, .007 * k); c.fill(); c.stroke(); }
    // vành phía xa
    c.beginPath(); half(c, S.OUT, .40, 1); c.closePath(); c.fillStyle = C.p2; c.fill(); c.stroke();
    c.beginPath(); half(c, S.IN, .40, 1); profile(c, S.IN, 1, .40, S.BOTTOM); profile(c, S.IN, 0, S.BOTTOM, .40); c.closePath();
    c.fillStyle = lin(c, X(.05), Y(.42), X(.42), Y(.1), C.cav2, C.cav1, C.cav2); c.fill();
    // thân sứ ở mặt cắt
    c.beginPath(); c.moveTo(X(0), Y(.40)); profile(c, S.OUT, 0, .40, 0); c.lineTo(X(.62), Y(0));
    c.bezierCurveTo(X(.61), Y(.16), X(.64), Y(.25), X(.712), Y(.30)); c.lineTo(X(.712), Y(.40)); c.lineTo(X(S.at(S.IN, .40)[1]), Y(.40));
    profile(c, S.IN, 1, .40, S.BOTTOM); profile(c, S.IN, 0, S.BOTTOM, .40); c.closePath();
    c.fillStyle = lin(c, X(.02), Y(.4), X(.62), Y(.02), C.p1, C.p1, C.p2, C.p3); c.fill();
    ink(1.1); c.stroke();
    // xi-phông
    c.lineCap = 'butt'; c.strokeStyle = C.ink; c.lineWidth = .05 * k + Math.max(2.6, .011 * k); trap(c); c.stroke();
    c.strokeStyle = C.cav2; c.lineWidth = .05 * k; trap(c); c.stroke(); ink();
    // bệ hạ
    if (down) {
      c.beginPath(); half(c, S.OUT, .40, 1); half(c, S.IN, .40, -1, .014); c.closePath(); c.save(); c.translate(0, -.02 * k); c.fillStyle = C.p2; c.fill(); ink(); c.stroke(); c.restore();
      c.fillStyle = C.p1; rr(c, X(-.002), Y(.42), .066 * k, .02 * k, .008 * k); c.fill(); c.stroke(); rr(c, X(.456), Y(.42), .054 * k, .02 * k, .008 * k); c.fill(); c.stroke();
    }
  }

  const mix = (a, c, t) => a.map((v, i) => Math.round(v + (c[i] - v) * t));
  function drawWater() {
    const k = cam.k, yw = P.water / 100, s = pool(), t = 1 - Math.exp(-sim.bowlMl / 260);
    const via = (a, m, z) => t < .3 ? mix(a, m, t / .3) : mix(m, z, (t - .3) / .7), top = via([208, 238, 245], [250, 241, 190], [255, 224, 92]), bot = via([120, 186, 210], [226, 208, 132], [222, 168, 22]);
    const m = (s[0] + s[1]) / 2, a = (s[1] - s[0]) / 2;
    g.save(); g.beginPath(); g.rect(X(.30), Y(yw), .212 * k, yw * k); g.clip(); g.strokeStyle = `rgb(${mix(top, bot, .7)})`; g.lineWidth = .05 * k; g.lineCap = 'butt'; trap(g); g.stroke(); g.restore();
    g.beginPath(); half(g, S.IN, yw, 1); g.closePath(); g.fillStyle = `rgb(${top})`; g.fill();
    // giấy lót
    if (P.paper) {
      g.fillStyle = '#fff'; g.strokeStyle = '#b9c6d4'; g.lineWidth = 1; g.beginPath();
      for (let i = 0; i <= 26; i++) { const f = Math.PI * i / 26, r = .84 + .07 * Math.sin(i * 2.7); g.lineTo(X(m - a * r * Math.cos(f)), Y(yw, -s[2] * r * Math.sin(f)) + wave[clamp(Math.round((1 - r * Math.cos(f)) / 2 * (W - 1)), 0, W - 1)] * -k * .4); }
      g.closePath(); g.fill(); g.stroke();
    }
    for (const u of bubbles) { g.beginPath(); g.arc(X(u.x), Y(yw, u.z), Math.max(1, u.r * k), 0, TAU); g.fillStyle = 'rgba(255,255,255,.6)'; g.fill(); g.strokeStyle = 'rgba(140,105,10,.55)'; g.lineWidth = .8; g.stroke(); }
    g.beginPath();
    for (let i = 0; i < W; i++) g.lineTo(X(s[0] + (s[1] - s[0]) * i / (W - 1)), Y(yw + wave[i]));
    profile(g, S.IN, 1, yw, S.BOTTOM, 30); profile(g, S.IN, 0, S.BOTTOM, yw, 30); g.closePath();
    g.fillStyle = lin(g, 0, Y(yw), 0, Y(S.BOTTOM), `rgb(${mix(top, bot, .35)})`, `rgb(${mix(top, bot, .85)})`); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = Math.max(1, .003 * k); g.beginPath();
    for (let i = 0; i < W; i++) g.lineTo(X(s[0] + (s[1] - s[0]) * i / (W - 1)), Y(yw + wave[i])); g.stroke();
    for (const q of crowns) {
      const f = q.a / .07; if (f > 1) continue;
      const r = (q.r * (.8 + 1.6 * f)) * k, h = Math.sin(f * Math.PI) * .022 * k, x = X(q.x), y = Y(yw, Math.min(0, q.z));
      g.strokeStyle = `rgba(255,236,150,${.9 * (1 - f)})`; g.lineWidth = Math.max(1, .0022 * k); g.beginPath();
      g.moveTo(x - r * 1.25, y - h); g.lineTo(x - r, y); g.ellipse(x, y, r, r * .3, 0, Math.PI, 0, true); g.lineTo(x + r * 1.25, y - h); g.moveTo(x - r * .4, y - h * 1.1); g.lineTo(x - r * .35, y + r * .25); g.moveTo(x + r * .4, y - h * 1.1); g.lineTo(x + r * .35, y + r * .25); g.stroke();
    }
  }
  function drawFilms() {
    const yw = P.water / 100, k = cam.k; g.lineCap = 'round'; g.lineJoin = 'round';
    for (const f of films) {
      if (f.y <= yw) continue;
      const l = Math.max(0, 1 - f.a / 1.4), reach = Math.min(1, .15 + f.a * 6);
      g.strokeStyle = `rgba(255,208,40,${.26 * l})`; g.lineWidth = (.010 + .012 * Math.min(1, f.a * 5)) * k; g.beginPath();
      for (let i = 0; i <= 9; i++) { const y = f.y + (yw - f.y) * reach * i / 9, s = S.at(S.IN, y); g.lineTo(X((s[0] + s[1]) / 2 + (s[1] - s[0]) / 2 * Math.cos(f.f)), Y(y, s[2] * Math.sin(f.f))); }
      g.stroke();
    }
  }

  function leg(cx, h, dark) {
    const k = cam.k, d = dark ? -.092 * OB : .092 * OB, x = v => X(cx + v + (dark ? .012 : 0)), y = v => Y(v) + d * k * (dark ? 1 : 1), top = h + (dark ? .14 : .2);
    g.beginPath(); g.moveTo(x(-.084), y(top)); g.bezierCurveTo(x(-.108), y(h + .02), x(-.09), y(h - .12), x(-.07), y(.40));
    g.bezierCurveTo(x(-.066), y(.28), x(-.074), y(.16), x(-.066), y(.045)); g.lineTo(x(.062), y(.045));
    g.bezierCurveTo(x(.062), y(.2), x(.056), y(.30), x(.066), y(.42)); g.bezierCurveTo(x(.078), y(.58), x(.088), y(h - .1), x(.082), y(top)); g.closePath();
    g.fillStyle = dark ? C.cloth3 : lin(g, x(-.09), 0, x(.09), 0, C.cloth2, C.cloth, C.cloth); g.fill();
    g.strokeStyle = C.ink; g.lineWidth = Math.max(1.3, .0045 * k); g.stroke();
    // giày
    g.beginPath(); g.moveTo(x(-.078), y(.012)); g.lineTo(x(-.08), y(.062)); g.quadraticCurveTo(x(0), y(.085), x(.05), y(.072)); g.quadraticCurveTo(x(.1), y(.058), x(.145), y(.046)); g.quadraticCurveTo(x(.178), y(.036), x(.174), y(.012)); g.closePath();
    g.fillStyle = dark ? '#0a1a30' : '#17345c'; g.fill(); g.stroke();
    g.fillStyle = '#fff'; rr(g, x(-.082), y(.016), .26 * k, .016 * k, .006 * k); g.fill(); g.stroke();
  }
  function drawBody() {
    const k = cam.k, o = S.nozzle(P);
    if (P.posture === 'sit') {
      g.fillStyle = lin(g, 0, Y(.64), 0, Y(.42), C.cloth, C.cloth2); g.beginPath();
      g.roundRect(X(-.03), Y(.64), .515 * k, .213 * k, [.09 * k, .07 * k, .05 * k, .05 * k]); g.fill(); g.strokeStyle = C.ink; g.lineWidth = Math.max(1.4, .005 * k); g.stroke();
      g.strokeStyle = C.cloth3; g.lineWidth = Math.max(1, .0035 * k); g.setLineDash([.012 * k, .009 * k]); g.beginPath(); g.moveTo(X(-.02), Y(.455)); g.lineTo(X(.475), Y(.455)); g.moveTo(X(-.005), Y(.60)); g.lineTo(X(.47), Y(.60)); g.stroke(); g.setLineDash([]);
      text('Đệm thay người ngồi', X(.228), Y(.52), 'center', C.ink, null, clamp(.032 * k, 13, 17));
      return;
    }
    const cx = o.x - .115;
    leg(cx, o.y, true); leg(cx, o.y, false);
    // cạp quần, thắt lưng, túi, nếp gấp
    const y = v => Y(v) + .092 * OB * k, top = o.y + .2; g.strokeStyle = C.ink; g.lineWidth = Math.max(1.3, .0045 * k);
    g.fillStyle = C.cloth3; g.beginPath(); g.ellipse(X(cx), y(top), .084 * k, .014 * k, 0, 0, TAU); g.fill(); g.stroke();
    g.fillStyle = '#17345c'; g.beginPath(); g.moveTo(X(cx - .086), y(top - .012)); g.quadraticCurveTo(X(cx), y(top - .032), X(cx + .083), y(top - .012)); g.lineTo(X(cx + .085), y(top - .042)); g.quadraticCurveTo(X(cx), y(top - .062), X(cx - .09), y(top - .042)); g.closePath(); g.fill();
    g.strokeStyle = C.cloth3; g.beginPath(); g.moveTo(X(cx - .005), y(top - .06)); g.quadraticCurveTo(X(cx + .02), y(top - .12), X(cx + .078), y(top - .15)); g.moveTo(X(cx), y(.5)); g.lineTo(X(cx - .002), y(.06)); g.stroke();
  }
  function drawNozzle() {
    const k = cam.k, o = S.nozzle(P), a = (sim.aim + sim.wob.a) * S.DEG, sit = P.posture === 'sit', R = sit ? .02 : .034, L = R + .012;
    const px = X(o.x - Math.cos(a) * L), py = Y(o.y - Math.sin(a) * L), r = R * k;
    if (!sit) { g.fillStyle = '#8fa1b5'; g.strokeStyle = C.ink; g.lineWidth = Math.max(1.2, .004 * k); rr(g, X(o.x - .115), py - .009 * k, px - X(o.x - .115), .018 * k, .004 * k); g.fill(); g.stroke(); }
    g.save(); g.translate(px, py); g.rotate(-a);
    g.fillStyle = lin(g, 0, -r * .5, 0, r * .5, '#f4f7fa', '#9aabbd'); g.strokeStyle = C.ink; g.lineWidth = Math.max(1.2, .004 * k);
    g.beginPath(); g.moveTo(r * .5, -r * .42); g.lineTo(L * k, -.0065 * k); g.lineTo(L * k, .0065 * k); g.lineTo(r * .5, r * .42); g.closePath(); g.fill(); g.stroke(); g.restore();
    g.strokeStyle = C.ink; g.lineWidth = Math.max(1.2, .004 * k); g.fillStyle = '#fff'; g.beginPath(); g.arc(px, py, r, 0, TAU); g.fill(); g.stroke();
    g.beginPath(); for (let i = 0; i < 24; i++) { const f = i * Math.PI / 12, q = i % 6 ? .84 : .7; g.moveTo(px + Math.cos(f) * r * .94, py + Math.sin(f) * r * .94); g.lineTo(px + Math.cos(f) * r * q, py + Math.sin(f) * r * q); } g.lineWidth = Math.max(.8, .0022 * k); g.stroke();
    g.strokeStyle = '#d4321c'; g.lineWidth = Math.max(1.6, .006 * k); g.lineCap = 'round'; g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(a) * r * .66, py - Math.sin(a) * r * .66); g.stroke();
    g.fillStyle = C.ink; g.beginPath(); g.arc(px, py, r * .15, 0, TAU); g.fill();
    return [px, py];
  }

  function drawStream() {
    const k = cam.k, m = sim.main, o = S.nozzle(P), segs = [], round = [];
    let prev = null;
    for (const p of m) { if (!p.broke) { if (prev && p.id === prev.id + 1) segs.push([prev, p]); prev = p; } else round.push(p); }
    if (prev && sim.Q > .2 && sim.running) segs.push([prev, { x: o.x, y: o.y, z: 0, s: 0, L: prev.L, d: sim.d, tip: 1 }]);
    const thin = Math.max(k, 330);
    const pass = (col, add, ww) => {
      g.strokeStyle = col; g.fillStyle = col; g.lineCap = 'round';
      for (const [a, q] of segs) for (let i = 0; i < 4; i++) {
        const f = i / 4, h = (i + 1) / 4, u = (f + h) / 2, s = a.s + (q.s - a.s) * u, A = Math.min(1, Math.pow(s / a.L, 2.4)) * .85;
        g.lineWidth = Math.max(.6, a.d * thin * (1 + A * Math.cos(TAU * u)) * ww) + add; g.beginPath();
        g.moveTo(X(a.x + (q.x - a.x) * f), Y(a.y + (q.y - a.y) * f, a.z + (q.z - a.z) * f)); g.lineTo(X(a.x + (q.x - a.x) * h), Y(a.y + (q.y - a.y) * h, a.z + (q.z - a.z) * h)); g.stroke();
      }
      for (const p of round) {
        const e = .2 * Math.exp(-(p.s - p.L) * 2.5) * Math.sin(sim.t * 126 + p.id * 1.7), r = p.D / 2 * thin * ww + add / 2;
        g.beginPath(); g.ellipse(X(p.x), Y(p.y, p.z), Math.max(.5, r * (1 + e)), Math.max(.5, r * (1 - e)), Math.atan2(-p.vy, p.vx), 0, TAU); g.fill();
      }
    };
    pass('rgba(120,78,0,.75)', Math.max(1.4, .003 * k), 1); pass('#ffd21f', 0, 1);
    g.fillStyle = 'rgba(255,255,255,.85)'; for (const p of round) { const r = p.D / 2 * thin; g.beginPath(); g.arc(X(p.x) - r * .3, Y(p.y, p.z) - r * .32, r * .26, 0, TAU); g.fill(); }
    g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = Math.max(.7, .0008 * k); g.beginPath(); for (const [a, q] of segs) { g.moveTo(X(a.x), Y(a.y, a.z) - a.d * thin * .18); g.lineTo(X(q.x), Y(q.y, q.z) - a.d * thin * .18); } g.stroke();
  }
  function drawDrops() {
    const k = cam.k, bin = [[], [], []]; for (const p of sim.drops) bin[p.D < .0008 ? 0 : p.D < .0014 ? 1 : 2].push(p);
    g.lineCap = 'round';
    for (const [col, add] of [['rgba(110,72,0,.6)', 1.2], ['#ffe16a', 0]]) bin.forEach((l, i) => {
      g.strokeStyle = col; g.lineWidth = Math.max([1.3, 1.9, 2.6][i], [.0008, .0014, .0022][i] * k * 1.25) + add; g.beginPath();
      for (const p of l) { const x = X(p.x), y = Y(p.y, p.z); g.moveTo(x, y); g.lineTo(x - p.vx * .0035 * k, y + p.vy * .0035 * k - p.vz * .0035 * OB * k + .01); } g.stroke();
    });
  }
  function drawStains(zone) {
    const k = cam.k, nx = S.nozzle(P).x; g.fillStyle = C.stain; g.globalAlpha = .62; g.beginPath();
    for (const s of stains) {
      if (!zone.includes(s.zone)) continue;
      const r = Math.max(.9, s.r * k), x = X(s.zone === 'body' && P.posture !== 'sit' ? nx + s.rx : s.x), y = Y(s.y, s.z), rx = s.up || s.zone === 'body' ? r : r * .4, ry = s.up ? r * .4 : r;
      g.moveTo(x + rx, y); g.ellipse(x, y, rx, ry, 0, 0, TAU);
    }
    g.fill(); g.globalAlpha = 1;
  }

  function text(t, x, y, al, col, halo, size, w = 700) {
    g.font = `${w} ${size}px "Be Vietnam Pro",sans-serif`; g.textAlign = al; g.textBaseline = 'middle';
    if (halo) { g.strokeStyle = halo; g.lineWidth = 4; g.lineJoin = 'round'; g.strokeText(t, x, y); }
    g.fillStyle = col; g.fillText(t, x, y);
  }
  function drawNotes() {
    const k = cam.k, H = sim.hit, ink = '#0d2340';
    // điểm ngắm
    const T = sim.target; if (T) { const x = X(T.x), y = Y(T.y, T.z), r = drag ? 15 : 11; g.strokeStyle = '#fff'; g.lineWidth = 2; g.setLineDash([5, 4]); g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke(); g.setLineDash([]); }
    if (!(sim.main.length > 4)) return;
    // chỗ tia vỡ
    const q = sim.main.find((p, i, a) => p.broke && a[i + 1] && !a[i + 1].broke);
    if (q && P.posture !== 'sit') {
      const x = X(q.x), y = Y(q.y, q.z), lx = x + 34, ly = y - 30, s = `Vỡ thành giọt sau ${vi(H.brk * 100)} cm`;
      g.font = '500 14px "Be Vietnam Pro",sans-serif'; const w = g.measureText(s).width, L = Math.min(lx, cw - w - 26);
      g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x + 5, y - 5); g.lineTo(L, ly); g.stroke();
      g.fillStyle = '#fff'; rr(g, L - 4, ly - 25, w + 18, 27, 6); g.fill(); text(s, L + 5, ly - 11, 'left', ink, null, 14, 500);
    }
    // góc chạm
    if (H.n > 3 && H.on !== 'floor') {
      const x = X(H.x), y = Y(H.y, sim.target ? sim.target.z : 0);
      if (Math.abs(P.side) < 3) {
        const ia = Math.atan2(H.uy, -H.ux), n = Math.atan2(-H.ny, H.nx); let t1 = n - Math.PI / 2, t2 = n + Math.PI / 2;
        const df = (a, c) => Math.abs(Math.atan2(Math.sin(a - c), Math.cos(a - c))), ta = df(t1, ia) < df(t2, ia) ? t1 : t2, r = clamp(.055 * k, 22, 46), dd = Math.atan2(Math.sin(ta - ia), Math.cos(ta - ia));
        g.fillStyle = 'rgba(212,50,28,.9)'; g.globalAlpha = .55; g.beginPath(); g.moveTo(x, y); g.arc(x, y, r, ia, ia + dd, dd < 0); g.closePath(); g.fill(); g.globalAlpha = 1;
        g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(ta) * r * 1.35, y + Math.sin(ta) * r * 1.35); g.stroke();
        const md = ia + dd / 2; text(`${vi(H.theta)}°`, x + Math.cos(md) * (r + 19), y + Math.sin(md) * (r + 13), 'center', '#fff', ink, 17);
      } else text(`${vi(H.theta)}°`, x + 30, y - 16, 'center', '#fff', ink, 17);
    }
  }

  // ---------- Bản đồ nhìn từ trên ----------
  const mc = $('map'), mg = mc.getContext('2d');
  function drawMap() {
    if (!mapDirty) return; mapDirty = false;
    const w = mc.clientWidth, h = mc.clientHeight; if (!w) return;
    if (mc.width !== Math.round(w * dpr)) { mc.width = Math.round(w * dpr); mc.height = Math.round(h * dpr); }
    const c = mg, k = w / 1.78, x = v => (v + .98) * k, z = v => h / 2 + v * k; c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = C.floor; c.fillRect(0, 0, w, h); c.strokeStyle = C.floorL; c.lineWidth = 1; c.beginPath();
    for (let i = -7; i < 7; i++) { c.moveTo(x(i * .15), 0); c.lineTo(x(i * .15), h); c.moveTo(0, z(i * .15)); c.lineTo(w, z(i * .15)); } c.stroke();
    c.fillStyle = C.wall; c.fillRect(x(S.WALL_X), 0, w, h);
    c.strokeStyle = C.ink; c.lineWidth = Math.max(1.5, .005 * k);
    const el = (t, y, f) => { const s = S.at(t, y); c.beginPath(); c.ellipse(x((s[0] + s[1]) / 2), z(0), (s[1] - s[0]) / 2 * k, s[2] * k, 0, 0, TAU); c.fillStyle = f; c.fill(); c.stroke(); };
    c.fillStyle = 'rgba(8,30,60,.18)'; c.beginPath(); c.ellipse(x(.27), z(.02), .28 * k, .2 * k, 0, 0, TAU); c.fill();
    c.fillStyle = C.p2; c.beginPath(); c.roundRect(x(.40), z(-.14), .2 * k, .28 * k, .03 * k); c.fill(); c.stroke();
    c.fillStyle = C.p1; c.beginPath(); c.roundRect(x(S.TANK.x), z(-S.TANK.z), .175 * k, S.TANK.z * 2 * k, .02 * k); c.fill(); c.stroke();
    el(S.OUT, .40, C.p1); el(S.IN, .40, C.cav1); el(S.IN, P.water / 100, '#ffe27a');
    if (P.posture !== 'sit') for (const s of [-1, 1]) {
      const cx = S.nozzle(P).x - .115; c.fillStyle = '#17345c'; c.beginPath(); c.roundRect(x(cx - .09), z(s * .092 - .046), .265 * k, .092 * k, [.03 * k, .046 * k, .046 * k, .03 * k]); c.fill(); c.stroke();
      c.fillStyle = C.cloth; c.beginPath(); c.arc(x(cx), z(s * .092), .06 * k, 0, TAU); c.fill(); c.stroke();
    }
    c.fillStyle = C.stain; c.globalAlpha = .7; c.beginPath();
    for (const s of stains) { const r = Math.max(1, s.r * k), px = x(s.zone === 'body' && P.posture !== 'sit' ? S.nozzle(P).x + s.rx : s.x), pz = z(s.z); c.moveTo(px + r, pz); c.arc(px, pz, r, 0, TAU); }
    c.fill(); c.globalAlpha = 1;
    c.strokeStyle = '#0d2340'; c.fillStyle = '#0d2340'; c.lineWidth = 2; const x0 = 16, y0 = h - 16; c.beginPath(); c.moveTo(x0, y0 - 6); c.lineTo(x0, y0); c.lineTo(x0 + .5 * k, y0); c.lineTo(x0 + .5 * k, y0 - 6); c.stroke();
    c.font = '500 14px "Be Vietnam Pro",sans-serif'; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillText('50 cm', x0 + 8, y0 - 7);
  }

  // ---------- Bảng số ----------
  const ZN = [['seat', 'Vành và bệ ngồi'], ['floor', 'Sàn nhà'], ['body', 'Quần và giày'], ['wall', 'Nắp, két, tường']];
  $('zones').innerHTML = ZN.map(([i, n]) => `<div class="zone"><span id="zn-${i}">${n}</span><span id="zv-${i}">0 mL</span><i><b id="zb-${i}"></b></i></div>`).join('');
  let lastUi = 0;
  function ui(now) {
    if (now - lastUi < 120) return; lastUi = now;
    const H = sim.hit, z = sim.zone, out = z.seat + z.floor + z.body + z.wall, f = sim.outside() * 100;
    $('nA').textContent = `${vi(H.theta)}°`;
    $('nU').innerHTML = `${vi(H.U, 1)} <span>m/s</span>`;
    $('nO').innerHTML = `${vi(out, 1)} <span>mL</span>`;
    const mx = Math.max(2, ...ZN.map(([i]) => z[i]));
    for (const [i] of ZN) { $('zv-' + i).textContent = `${vi(z[i], z[i] < 10 ? 2 : 1)} mL`; $('zb-' + i).style.width = z[i] / mx * 100 + '%'; }
    $('zn-body').textContent = P.posture === 'sit' ? 'Người ngồi' : 'Quần và giày';
    $('left').textContent = sim.done ? 'Bàng quang đã cạn' : `Bàng quang còn ${vi(sim.left)} mL`; $('leftb').style.width = sim.left / P.volume * 100 + '%';
    $('go').textContent = paused || !sim.running ? sim.done ? 'Tè lại' : 'Tè tiếp' : 'Nín lại';
    $('verdict').textContent = f < .25 ? 'Sạch bong, khỏi lau' : f < .8 ? 'Ổn, lau vành là xong' : f < 2.5 ? 'Nên lau quanh bồn' : f < 6 ? 'Lấy cây lau nhà đi' : 'Lau cả phòng luôn đi';
    $('why').textContent = `${sim.idle ? 'Hết lượt' : 'Tới lúc này'}: ${vi(sim.out)} mL đã chảy, ${vi(f, 1)}% nằm ngoài lòng bồn. Giọt văng chiếm ${vi(sim.spl, 1)} mL, tia rơi trượt ${vi(sim.miss, 1)} mL.`;
    dot();
  }

  // ---------- Biểu đồ góc ----------
  const sv = $('ang'); let A = null, hov = null;
  function chart() {
    const w = sv.clientWidth || 500, h = 320, l = 46, r = 14, t = 40, bt = 46; sv.setAttribute('viewBox', `0 0 ${w} ${h}`);
    const x = d => l + d / 90 * (w - l - r), y = v => h - bt - v * (h - bt - t); A = { x, y, w, h, l, r, t, bt };
    let d = ''; for (let i = 0; i <= 90; i++) d += (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(S.angleFactor(i * S.DEG)).toFixed(1);
    sv.innerHTML = [0, .5, 1].map(v => `<line x1="${l}" x2="${w - r}" y1="${y(v)}" y2="${y(v)}" style="stroke:var(--line)"/><text x="${l - 8}" y="${y(v) + 5}" text-anchor="end">${v * 100}%</text>`).join('') +
      `<rect x="${x(0)}" y="${t}" width="${x(30) - x(0)}" height="${h - bt - t}" style="fill:var(--pee);opacity:.28"/><text x="${x(0) + 8}" y="${t + 20}">Vùng êm</text>` +
      [0, 30, 60, 90].map(v => `<text x="${x(v)}" y="${h - bt + 20}" text-anchor="${v === 90 ? 'end' : 'middle'}">${v}°</text>`).join('') +
      `<text x="${(l + w - r) / 2}" y="${h - 4}" text-anchor="middle">Góc chạm vào mặt sứ</text><text x="0" y="16">Lượng bắn so với khi đâm vuông góc</text>` +
      `<path d="${d}" style="fill:none;stroke:var(--bar);stroke-width:3;stroke-linejoin:round"/>` +
      `<g id="dot"><line id="dl" y1="${t}" y2="${h - bt}" style="stroke:var(--ink);stroke-dasharray:4 4"/><circle id="dc" r="8" style="fill:var(--pee);stroke:var(--ink);stroke-width:2.5"/><text id="dt" style="font-weight:700"></text></g>`;
    dot();
  }
  function dot() {
    if (!A) return; const a = hov ?? sim.hit.theta, v = S.angleFactor(a * S.DEG), px = A.x(a), left = a > 45;
    $('dl').setAttribute('x1', px); $('dl').setAttribute('x2', px); $('dc').setAttribute('cx', px); $('dc').setAttribute('cy', A.y(v));
    const t = $('dt'); t.textContent = hov == null ? `Tia của bạn: ${vi(a)}°, ${vi(v * 100)}%` : `${vi(a)}°: ${vi(v * 100)}%`; t.setAttribute('text-anchor', left ? 'end' : 'start'); t.setAttribute('x', px + (left ? -14 : 14)); t.setAttribute('y', clamp(A.y(v) - 8, A.t + 44, A.h - A.bt - 12));
  }
  sv.addEventListener('pointermove', e => { const q = sv.getBoundingClientRect(); hov = clamp(Math.round((e.clientX - q.left - A.l) / (A.w - A.l - A.r) * 90), 0, 90); dot(); });
  sv.addEventListener('pointerleave', () => { hov = null; dot(); });

  // ---------- Bảng xếp hạng ----------
  let rankRun = 0;
  function rank(base) {
    const my = ++rankRun, res = {}; const el = $('rk');
    const paint = () => {
      const l = S.PRESETS.slice().sort((a, c) => (res[a.id] ? res[a.id][0] + res[a.id][1] : 1e9) - (res[c.id] ? res[c.id][0] + res[c.id][1] : 1e9)), mx = Math.max(1, ...Object.values(res).map(v => v[0] + v[1]));
      el.innerHTML = l.map(s => { const v = res[s.id]; return `<button data-p="${s.id}" title="${v ? `Văng ${vi(v[0], 1)} mL, trượt ${vi(v[1], 1)} mL` : ''}"><span>${s.name}</span><i>${v ? `<b style="width:${v[0] / mx * 100}%"></b><b style="width:${v[1] / mx * 100}%"></b>` : ''}</i><em>${v ? vi(v[0] + v[1], 1) + ' mL' : 'đang chạy'}</em></button>`; }).join('');
    };
    paint(); let i = 0, s = null;
    const work = () => {
      if (my !== rankRun) return; const t0 = performance.now();
      while (performance.now() - t0 < 7) {
        if (!s) s = new S.Sim(S.applyPreset(base, S.PRESETS[i].id), 11);
        for (let n = 0; n < 40; n++) s.step(1 / 480);
        if (s.idle || s.t > 140) { res[S.PRESETS[i].id] = [s.spl, s.miss]; s = null; i++; paint(); if (i >= S.PRESETS.length) return; }
      }
      setTimeout(work, 9);
    };
    setTimeout(work, 60);
  }
  $('rk').addEventListener('click', e => { const q = e.target.closest('button'); if (q) { pick(q.dataset.p); $('c').scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' }); } });
  $('again').addEventListener('click', () => rank({ ...S.DEFAULTS, flow: P.flow, volume: P.volume, water: P.water, seat: P.seat, auto: P.auto }));

  // ---------- Điều khiển ----------
  const SL = [['height', 'Độ cao vòi', 65, 95, 1, ' cm'], ['dist', 'Cách bồn', 5, 60, 1, ' cm'], ['angle', 'Góc tia', -85, 60, .5, '°'], ['side', 'Lệch ngang', -20, 20, .5, '°'], ['flow', 'Lưu lượng', 8, 35, 1, ' mL/s'], ['volume', 'Bàng quang', 100, 700, 10, ' mL'], ['shake', 'Rung tay', 0, 100, 1, '%'], ['water', 'Mực nước', 14, 28, .5, ' cm']];
  $('sl').innerHTML = SL.map(([i, n, a, z, s]) => `<label for="s-${i}">${n}<output id="o-${i}"></output><input type="range" id="s-${i}" min="${a}" max="${z}" step="${s}"></label>`).join('');
  $('pre').innerHTML = S.PRESETS.map(s => `<button data-p="${s.id}">${s.name}</button>`).join('');
  $('spd').innerHTML = [[1, '1×'], [.25, '¼×'], [.0625, '1/16×']].map(([v, n]) => `<button data-v="${v}">${n}</button>`).join('');
  function sync() {
    for (const [i, , , , st, u] of SL) { const v = P[i]; $('s-' + i).value = v; $('o-' + i).textContent = vi(v, st < 1 && v % 1 ? 1 : 0) + u; }
    for (const i of ['height', 'dist']) $('s-' + i).disabled = P.posture === 'sit';
    for (const i of ['seat', 'paper', 'auto']) $(i).checked = P[i];
    document.querySelectorAll('#pre button').forEach(q => q.setAttribute('aria-pressed', q.dataset.p === preset));
    document.querySelectorAll('#spd button').forEach(q => q.setAttribute('aria-pressed', +q.dataset.v === speed));
    $('zoom').setAttribute('aria-pressed', zoom); document.querySelector('h1').classList.toggle('off', zoom);
    try { localStorage.setItem(KEY, JSON.stringify(state())); } catch { }
  }
  const state = () => ({ P, preset, speed, zoom });
  function fresh(warm = 0) {
    sim = new S.Sim(P, seed++); stains = []; films = []; crowns = []; bubbles = []; wave.fill(0); wv.fill(0); mapDirty = true; hooks();
    for (let i = 0; i < warm * 480; i++) { sim.step(1 / 480); if (i % 8 === 0) fx(1 / 60); }
  }
  function set(o, keep) { Object.assign(P, o); sim.set(P); if (!keep) preset = ''; mapDirty = true; sync(); }
  function pick(id) { P = S.applyPreset(P, id); preset = id; paused = false; fresh(); sync(); }
  $('pre').addEventListener('click', e => { const q = e.target.closest('button'); if (q) pick(q.dataset.p); });
  $('sl').addEventListener('input', e => {
    const i = e.target.id.slice(2), v = +e.target.value, o = { [i]: v };
    if ((i === 'flow' || i === 'height' || i === 'dist') && sim.target) { const n = { ...P, ...o }, q = S.nozzle(n), T = sim.target; if (T.x > q.x + .02) o.angle = Math.round(S.solveAngle(Math.hypot(T.x - q.x, T.z), T.y - q.y, S.speedAt(n.flow), P.angle) * 2) / 2; }
    if (i === 'volume') sim.left = Math.min(v, Math.max(0, v - sim.out));
    set(o, ['volume', 'flow', 'water', 'shake'].includes(i));
  });
  $('sl').addEventListener('change', () => { if (sim.done) fresh(); });
  for (const i of ['seat', 'paper', 'auto']) $(i).addEventListener('change', e => { set({ [i]: e.target.checked }, i !== 'paper'); if (sim.done) fresh(); });
  $('spd').addEventListener('click', e => { const q = e.target.closest('button'); if (q) { speed = +q.dataset.v; sync(); } });
  $('zoom').addEventListener('click', () => { zoom = !zoom; sync(); });
  $('go').addEventListener('click', () => { if (sim.done) { paused = false; fresh(); } else if (paused) { paused = false; sim.running = true; } else sim.running = !sim.running; lastUi = 0; });
  $('new').addEventListener('click', () => { paused = false; fresh(); lastUi = 0; });
  $('flush').addEventListener('click', () => { flushing = 2.4; paused = false; films = []; bubbles = []; whoosh(); });

  let drag = null;
  cv.addEventListener('pointerdown', e => {
    const q = cv.getBoundingClientRect(), x = e.clientX - q.left, y = e.clientY - q.top, o = S.nozzle(P);
    drag = P.posture !== 'sit' && Math.hypot(x - X(o.x - .03), y - Y(o.y)) < 40 ? 'move' : 'aim'; cv.setPointerCapture(e.pointerId); move(e);
  });
  function move(e) {
    if (!drag) return; const q = cv.getBoundingClientRect(), x = wx(e.clientX - q.left), y = wy(e.clientY - q.top);
    if (drag === 'move') { const T = sim.target, n = { ...P, dist: clamp(Math.round(-(x + .02) * 100), 5, 60), height: clamp(Math.round(y * 100), 65, 95) }, o = S.nozzle(n); set({ dist: n.dist, height: n.height, angle: T && T.x > o.x + .02 ? Math.round(S.solveAngle(Math.hypot(T.x - o.x, T.z), T.y - o.y, S.speedAt(P.flow), P.angle) * 2) / 2 : P.angle }); }
    else { const o = S.nozzle(P); if (x > o.x + .02) set({ angle: Math.round(S.aimAt(P, x, y, P.angle) * 2) / 2 }); }
  }
  cv.addEventListener('pointermove', move);
  for (const t of ['pointerup', 'pointercancel']) cv.addEventListener(t, () => { if (drag && sim.done) fresh(); drag = null; });

  // ---------- Tiếng ----------
  let au = null;
  $('snd').addEventListener('click', () => {
    try {
      if (!au) {
        const x = new AudioContext(), n = x.createBuffer(1, x.sampleRate * 2, x.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        const s = x.createBufferSource(), f = x.createBiquadFilter(), v = x.createGain(), m = x.createGain(); s.buffer = n; s.loop = true; f.type = 'bandpass'; f.Q.value = .9; v.gain.value = 0; s.connect(f).connect(v).connect(m).connect(x.destination); s.start(); au = { x, f, v, m, on: false };
      }
      au.on = !au.on; au.x.resume(); au.m.gain.value = au.on ? 1 : 0; $('snd').setAttribute('aria-pressed', au.on);
    } catch { $('snd').disabled = true; }
  });
  function sound() {
    if (!au || !au.on) return; const w = sim.hit.on === 'water', t = au.x.currentTime, on = !paused && sim.main.length > 2;
    au.f.frequency.setTargetAtTime(w ? 620 : 2400, t, .08); au.v.gain.setTargetAtTime(flushing > 0 ? .3 : on ? clamp(sim.Q / 20, .1, 1.5) * (w ? .13 : .05) : 0, t, .06);
    if (on && w && Math.random() < .28) { const o = au.x.createOscillator(), a = au.x.createGain(), f = 380 + Math.random() * 700; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 1.7, t + .06); a.gain.setValueAtTime(.05, t); a.gain.exponentialRampToValueAtTime(.001, t + .07); o.connect(a).connect(au.m); o.start(t); o.stop(t + .08); }
  }
  function whoosh() { if (au && au.on) au.f.frequency.setTargetAtTime(900, au.x.currentTime, .1); }

  // ---------- Vòng lặp ----------
  function fx(dt) {
    const n = Math.max(1, Math.ceil(dt / .004)), h = dt / n;
    for (let s = 0; s < n; s++) {
      for (let i = 1; i < W - 1; i++) wv[i] += ((wave[i - 1] + wave[i + 1] - 2 * wave[i]) * 9000 - wave[i] * 160 - wv[i] * 5) * h;
      for (let i = 1; i < W - 1; i++) wave[i] = clamp(wave[i] + wv[i] * h, -.02, .02); wave[0] = wave[1]; wave[W - 1] = wave[W - 2];
    }
    for (const l of [films, crowns, bubbles]) for (const q of l) q.a += dt;
    for (const q of bubbles) { const p = pool(); q.x = clamp(q.x + q.v * dt, p[0] + .02, p[1] - .02); }
    films = films.filter(q => q.a < 1.4); crowns = crowns.filter(q => q.a < .07); bubbles = bubbles.filter(q => q.a < q.l);
    if (flushing > 0) { flushing -= dt; sim.bowlMl *= Math.exp(-2.6 * dt); for (let i = 0; i < 3; i++) wv[1 + Math.random() * (W - 2) | 0] += (Math.random() - .5) * 1.1; }
  }
  let last = 0;
  function frame(now) {
    const real = Math.min(.034, (now - last) / 1000 || 0); last = now;
    if (!paused) { const dt = real * speed, n = Math.max(1, Math.ceil(dt * 480)); if (dt > 0) { for (let i = 0; i < n; i++) sim.step(dt / n); fx(dt); } }
    const G = goal(); if (!cam || calm) cam = G; else { const f = 1 - Math.exp(-real * 9); for (const i of ['k', 'ox', 'oy']) cam[i] = Math.abs(G[i] - cam[i]) < .3 ? G[i] : cam[i] + (G[i] - cam[i]) * f; }
    drawBg(); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.drawImage(bg, 0, 0, cw, ch);
    drawStains(['floor']); drawWater(); drawFilms(); drawStains(['wall', 'seat']); drawBody(); drawStains(['body']); drawStream(); drawNozzle(); drawDrops(); drawNotes(); drawMap(); ui(now); sound();
    requestAnimationFrame(frame);
  }
  function size() {
    const r = cv.parentNode.getBoundingClientRect(); dpr = Math.min(2, devicePixelRatio || 1); cw = r.width; ch = r.height;
    for (const q of [cv, bg]) { q.width = Math.round(cw * dpr); q.height = Math.round(ch * dpr); } bgKey = ''; cam = null; mapDirty = true;
  }

  function start(d) {
    let s = d && d.P ? d : null; if (!s) try { s = JSON.parse(localStorage.getItem(KEY)); } catch { }
    if (s && s.P) { for (const i in S.DEFAULTS) if (typeof s.P[i] === typeof S.DEFAULTS[i]) P[i] = s.P[i]; preset = s.preset ?? ''; speed = [1, .25, .0625].includes(s.speed) ? s.speed : 1; zoom = !!s.zoom; }
    theme(); size(); fresh(4); sync(); chart(); rank(S.DEFAULTS);
    const ro = new ResizeObserver(size); ro.observe(cv.parentNode); const rc = new ResizeObserver(chart); rc.observe(sv); const rm = new ResizeObserver(() => { mapDirty = true; }); rm.observe(mc);
    const mo = new MutationObserver(theme); mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] }); matchMedia('(prefers-color-scheme: dark)').addEventListener('change', theme);
    requestAnimationFrame(frame);
  }
  const hot = window.claude?.hot; hot?.snapshot?.(state);
  if (hot?.ready) hot.ready(start); else start(hot?.data ?? {});
  window.__splash = { get sim() { return sim; } };
}

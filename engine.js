/* Lõi vật lý: không đụng tới DOM, chạy được cả trong trình duyệt lẫn Node.
   Đơn vị: mét, giây, mL (riêng thể tích). Trục x: từ người tới két nước, y: lên trên, z: sang ngang. */
(function (root) {
  const G = 9.81, RHO = 1000, SIGMA = 0.065, RHO_AIR = 1.2, NU_AIR = 1.5e-5;
  const RIM = 0.40, SEAT = 0.42, LID_X = 0.50, WALL_X = 0.74, TANK = { x: 0.53, y0: 0.42, y1: 0.80, z: 0.19 };
  const DEG = Math.PI / 180;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

  // ---------- Hình học bồn: mỗi hàng là [y, mép trước, mép sau, nửa bề ngang] ----------
  const INNER = [[.40, .050, .470, .142], [.36, .046, .474, .147], [.32, .058, .470, .146], [.28, .090, .455, .136],
    [.24, .137, .436, .118], [.20, .186, .420, .098], [.16, .230, .405, .078], [.12, .268, .388, .058], [.09, .300, .368, .034]];
  const OUTER = [[.40, .000, .510, .185], [.36, .000, .512, .187], [.30, .020, .530, .180], [.22, .066, .560, .155],
    [.14, .105, .590, .130], [.06, .122, .610, .122], [.00, .112, .620, .128]];
  const N = 160;
  function table(rows) {
    const t = [];
    for (let i = 0; i <= N; i++) {
      const y = RIM * i / N;
      let k = rows.length - 2;
      while (k > 0 && rows[k][0] < y) k--;
      const p1 = rows[k + 1], p2 = rows[k], p0 = rows[Math.min(k + 2, rows.length - 1)], p3 = rows[Math.max(k - 1, 0)];
      const u = clamp((y - p1[0]) / (p2[0] - p1[0]), 0, 1);
      const cr = j => {
        const m1 = (p2[j] - p0[j]) / Math.max(1e-6, p2[0] - p0[0]) * (p2[0] - p1[0]);
        const m2 = (p3[j] - p1[j]) / Math.max(1e-6, p3[0] - p1[0]) * (p2[0] - p1[0]);
        const u2 = u * u, u3 = u2 * u;
        return (2 * u3 - 3 * u2 + 1) * p1[j] + (u3 - 2 * u2 + u) * m1 + (-2 * u3 + 3 * u2) * p2[j] + (u3 - u2) * m2;
      };
      t.push([cr(1), cr(2), cr(3)]);
    }
    return t;
  }
  const IN = table(INNER), OUT = table(OUTER), BOTTOM = 0.09;
  function at(t, y) {
    const f = clamp(y / RIM, 0, 1) * N, i = Math.min(N - 1, f | 0), u = f - i, a = t[i], b = t[i + 1];
    return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
  }
  // < 1: nằm trong tiết diện ở độ cao y
  function ell(t, x, y, z, shrink) {
    const s = at(t, y), a = (s[1] - s[0]) / 2 - (shrink || 0), c = (s[0] + s[1]) / 2, b = s[2] - (shrink || 0);
    const dx = (x - c) / a, dz = z / b;
    return dx * dx + dz * dz;
  }
  function inner(x, y, z) { return y >= BOTTOM && ell(IN, x, y, z, 0) < 1; }

  // ---------- Tia nước ----------
  function speedAt(Q) { return 2.2 * Math.pow(Math.max(Q, .3) / 20, 0.6); }            // m/s, Q tính bằng mL/s
  function jetDia(Q, v) { return Math.sqrt(4 * Q * 1e-6 / (Math.PI * v)); }              // m
  function breakup(d, v) { return 2.7 * d * Math.sqrt(RHO * v * v * d / SIGMA); }        // m, hiệu chỉnh ra ~15 cm
  const DROP = 1.89;                                                                     // Rayleigh: D = 1,89 d

  // Góc bắn (độ) để tia đi qua điểm (dx, dy) với tốc độ v, chọn nghiệm gần góc đang cầm
  function solveAngle(dx, dy, v, near) {
    if (Math.abs(dx) < .004) return -85;
    if (dx < 0) return clamp(Math.atan2(dy, dx) / DEG, -85, -85);
    const v2 = v * v, disc = v2 * v2 - G * (G * dx * dx + 2 * dy * v2);
    if (disc < 0) return clamp(Math.atan(v2 / (G * dx)) / DEG, -85, 45);
    const r = Math.sqrt(disc), a = Math.atan((v2 - r) / (G * dx)) / DEG, b = Math.atan((v2 + r) / (G * dx)) / DEG;
    return clamp(near == null || Math.abs(a - near) <= Math.abs(b - near) ? a : b, -85, 75);
  }

  // Tỉ lệ bắn so với khi chạm vuông góc: còn 5% ở 30°, khớp với thí nghiệm PNAS Nexus 2025
  const S0 = Math.sin(20 * DEG) ** 2;
  function angleFactor(theta) {
    const s = Math.sin(theta) ** 2;
    return s <= S0 ? 0 : Math.pow((s - S0) / (1 - S0), 1.58);
  }

  function rng(seed) {
    let a = seed >>> 0;
    return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }

  const DEFAULTS = { posture: 'stand', height: 80, dist: 15, angle: -34, side: 0, flow: 20, volume: 400, shake: 12, water: 22, paper: false, seat: false, auto: true };

  function nozzle(P) {
    return P.posture === 'sit' ? { x: 0.205, y: 0.375 } : { x: -P.dist / 100, y: P.height / 100 };
  }

  class Sim {
    constructor(P, seed) {
      this.P = Object.assign({}, DEFAULTS, P);
      this.r = rng(seed || 1);
      this.hook = {};
      this.reset();
    }
    reset() {
      this.t = 0; this.left = this.P.volume; this.out = 0; this.running = true; this.done = false;
      this.main = []; this.drops = []; this.debt = 0; this.wob = { a: 0, z: 0, va: 0, vz: 0 };
      this.zone = { bowl: 0, seat: 0, floor: 0, body: 0, wall: 0 };
      this.hit = { theta: 0, U: 0, x: 0, y: 0, n: 0, on: '', brk: 0, intact: false };
      this.Q = 0; this.v = 0; this.d = .003; this.aim = this.P.angle; this.target = null; this.bowlMl = 0; this.miss = 0; this.spl = 0;
      this.retarget();
    }
    set(p) { Object.assign(this.P, p); this.retarget(); }
    retarget() { this.target = this.predict(this.P.angle, speedAt(this.P.flow), this.P.side); }

    // Điểm chạm dự kiến khi tay không rung
    predict(angle, v, side) {
      const o = nozzle(this.P), a = angle * DEG, b = (side || 0) * DEG;
      let x = o.x, y = o.y, z = 0, vx = v * Math.cos(a) * Math.cos(b), vy = v * Math.sin(a), vz = v * Math.cos(a) * Math.sin(b);
      for (let i = 0; i < 1500; i++) {
        const q = { x, y, z };
        x += vx / 600; vy -= G / 600; y += vy / 600; z += vz / 600;
        const h = this.collide(q, { x, y, z }, true);
        if (h) return { x: h.x, y: h.y, z: h.z, r: Math.hypot(h.x - o.x, h.z) };
      }
      return { x, y: 0, z, r: Math.hypot(x - o.x, z) };
    }

    flowNow() {
      const P = this.P, r = this.left / P.volume;
      let q = P.flow * Math.min(1, .12 + this.t / 1.1);
      if (r < .22) q *= Math.max(.07, Math.pow(r / .22, .62));
      if (this.left < 5) q *= Math.sin(this.t * 9) > .1 ? 1.5 : 0;   // mấy cú vẩy cuối
      return q;
    }

    // ---------- Va chạm: trả về {x,y,z, n:[..], zone, kind} ----------
    solidAt(x, y, z) {
      const top = this.P.seat || this.P.posture === 'sit' ? SEAT : RIM;
      if (y > top || y < 0) return false;
      if (y > RIM) return ell(OUT, x, RIM, z, 0) < 1 && ell(IN, x, RIM, z, .014) >= 1;
      return ell(OUT, x, y, z, 0) < 1 && !inner(x, y, z);
    }
    collide(p, q, aimOnly) {
      const P = this.P, yw = P.water / 100, sit = P.posture === 'sit', top = P.seat || sit ? SEAT : RIM;
      const mix = f => ({ x: p.x + (q.x - p.x) * f, y: p.y + (q.y - p.y) * f, z: p.z + (q.z - p.z) * f });
      // mặt nước
      if (q.y <= yw && p.y > yw && inner(q.x, yw, q.z)) {
        const h = mix((p.y - yw) / (p.y - q.y)); h.y = yw;
        return Object.assign(h, { n: [0, 1, 0], zone: 'bowl', kind: P.paper ? 'paper' : 'water' });
      }
      if (q.y <= yw && inner(q.x, q.y, q.z)) return Object.assign({}, q, { n: [0, 1, 0], zone: 'bowl', kind: 'water' });
      // sứ và bệ ngồi
      if (this.solidAt(q.x, q.y, q.z)) {
        let lo = 0, hi = 1;
        for (let i = 0; i < 6; i++) { const m = (lo + hi) / 2, h = mix(m); if (this.solidAt(h.x, h.y, h.z)) hi = m; else lo = m; }
        const h = mix(lo);
        if (p.y >= top - .0005) return Object.assign(h, { y: top, n: [0, 1, 0], zone: 'seat', kind: 'solid' });
        const isIn = ell(IN, h.x, Math.min(h.y, RIM), h.z, 0) < 1.02 && h.y > BOTTOM, T = isIn ? IN : OUT, e = .004;
        const yy = clamp(h.y, e, RIM - e), g = [ell(T, h.x + e, yy, h.z) - ell(T, h.x - e, yy, h.z), ell(T, h.x, yy + e, h.z) - ell(T, h.x, yy - e, h.z), ell(T, h.x, yy, h.z + e) - ell(T, h.x, yy, h.z - e)];
        const L = Math.hypot(g[0], g[1], g[2]) || 1, s = isIn ? -1 : 1;
        return Object.assign(h, { n: [s * g[0] / L, s * g[1] / L, s * g[2] / L], zone: isIn ? 'bowl' : 'floor', kind: 'solid', side: isIn ? 'in' : 'out' });
      }
      if (q.y <= 0) { const h = mix(p.y / Math.max(1e-9, p.y - q.y)); h.y = 0; return Object.assign(h, { n: [0, 1, 0], zone: 'floor', kind: 'solid' }); }
      // nắp dựng, két, tường
      const lid = q.x >= LID_X && p.x < LID_X && q.y > top && q.y < .84 && Math.abs(q.z) < .18;
      const tank = q.x >= TANK.x && q.y > TANK.y0 && q.y < TANK.y1 && Math.abs(q.z) < TANK.z;
      if (lid || tank || q.x >= WALL_X) {
        const h = Object.assign({}, q), topHit = tank && p.y >= TANK.y1 && !lid;
        if (lid) h.x = LID_X; else if (tank && !topHit) h.x = Math.min(q.x, Math.max(p.x, TANK.x)); else if (topHit) h.y = TANK.y1; else h.x = WALL_X;
        return Object.assign(h, { n: topHit ? [0, 1, 0] : [-1, 0, 0], zone: 'wall', kind: 'solid' });
      }
      if (aimOnly) return null;
      // người: đứng thì là hai ống quần và giày, ngồi thì là phần che miệng bồn
      if (sit) {
        if (q.y >= SEAT + .004 && p.y <= SEAT + .02 && ell(OUT, q.x, RIM, q.z, 0) < 1) return Object.assign({}, q, { n: [0, -1, 0], zone: 'body', kind: 'soft' });
      } else {
        const o = nozzle(P), cx = o.x - .115, az = Math.abs(q.z) - .092;
        const R = .062 + .022 * clamp(q.y / o.y, 0, 1);
        const leg = q.y > .05 && q.y < o.y + .25 && ((q.x - cx) ** 2 + az * az < R * R || (q.y > o.y - .06 && Math.abs(q.z) < .15 && Math.abs(q.x - cx) < R));
        const shoe = q.y < .075 && q.x > cx - .09 && q.x < cx + .175 && Math.abs(az) < .046 && q.y < .075 - clamp(q.x - cx - .07, 0, .1) * .32;
        if (leg || shoe) return Object.assign({}, q, { n: shoe ? [0, 1, 0] : [1, 0, 0], zone: 'body', kind: 'soft', rx: q.x - o.x });
      }
      return null;
    }

    // ---------- Một cú chạm của dòng chính ----------
    impact(p, h) {
      const r = this.r, U = Math.hypot(p.vx, p.vy, p.vz), D = p.D, ux = p.vx / U, uy = p.vy / U, uz = p.vz / U, n = h.n;
      const sn = clamp(-(ux * n[0] + uy * n[1] + uz * n[2]), 0.02, 1), theta = Math.asin(sn);
      const We = RHO * U * U * D / SIGMA, whole = p.s < p.L;
      const H = this.hit, k = H.n ? .06 : 1;
      H.theta += (theta / DEG - H.theta) * k; H.U += (U - H.U) * k; H.x += (h.x - H.x) * k; H.y += (h.y - H.y) * k; H.nx = n[0]; H.ny = n[1];
      H.ux = ux; H.uy = uy; H.n++; H.on = h.zone === 'bowl' ? h.kind === 'solid' ? 'bowl' : h.kind : h.zone; H.intact = whole;
      // phần nước văng lại
      const weK = clamp((We - 60) / 900, 0, 1.6);
      let q;
      if (h.kind === 'soft') q = .015 * weK * angleFactor(theta);
      else if (h.kind === 'paper') q = .010 * weK * (.3 + .7 * angleFactor(theta));
      else if (h.kind === 'water') q = .085 * weK * (.25 + .75 * angleFactor(theta));
      else q = .060 * weK * angleFactor(theta);
      if (whole) q *= .3;                                      // tia còn liền ít bắn hơn chuỗi giọt
      const vol = p.ml, cut = q * vol;
      this.zone[h.zone] += vol - cut; if (h.zone === 'bowl') this.bowlMl += vol; else this.miss += vol - cut;
      if (this.hook.hit) this.hook.hit(h, p, U, theta, cut);
      if (cut <= 0) return;
      this.debt += cut;
      const N0 = 5, made = []; let sum = 0;
      const wetK = h.kind === 'water' || h.kind === 'paper';
      while (made.length < N0 && (sum < this.debt || made.length === 0)) {
        if (this.debt < 2e-5) break;
        const jet = wetK && r() < .10;
        const dd = D * (jet ? .22 + .16 * r() : clamp(.07 + .15 * Math.pow(r(), 1.8), .06, .3));
        const m = Math.PI / 6 * dd ** 3 * 1e6;
        made.push({ dd, m, jet }); sum += m;
      }
      if (!made.length) return;
      const w = this.debt / sum; this.debt = 0;
      // hệ trục trên bề mặt: t1 theo chiều tia trượt đi, t2 vuông góc
      let tx = ux + sn * n[0], ty = uy + sn * n[1], tz = uz + sn * n[2], L = Math.hypot(tx, ty, tz);
      if (L < 1e-3) { tx = Math.abs(n[1]) > .5 ? 1 : 0; ty = tx ? 0 : 1; tz = 0; L = 1; }
      tx /= L; ty /= L; tz /= L;
      const bx = n[1] * tz - n[2] * ty, by = n[2] * tx - n[0] * tz, bz = n[0] * ty - n[1] * tx, cosT = Math.cos(theta);
      for (const f of made) {
        const a0 = r() * 2 * Math.PI, az = Math.atan2(Math.sin(a0), Math.cos(a0) + (wetK ? .9 : 2.4) * cosT);
        let el, sp;
        if (f.jet) { el = (78 + 12 * r()) * DEG; sp = U * (.30 + .24 * r()); }
        else if (wetK) { el = (42 + 40 * r()) * DEG; sp = U * (.20 + .85 * Math.pow(r(), 1.5)) * Math.sqrt(sn) * clamp(1.25 - f.dd / D * 2, .6, 1.12); }
        else { el = (6 + 46 * Math.pow(r(), 1.6)) * DEG; sp = U * (.25 + .85 * Math.pow(r(), 1.4)) * clamp(1.25 - f.dd / D * 2, .6, 1.12); }
        if (h.kind === 'paper') sp *= .55;
        const c = Math.cos(el) * sp, s = Math.sin(el) * sp, c1 = c * Math.cos(az), c2 = c * Math.sin(az), e = .0015;
        this.drops.push({ x: h.x + n[0] * e, y: h.y + n[1] * e, z: h.z + n[2] * e, vx: c1 * tx + c2 * bx + s * n[0], vy: c1 * ty + c2 * by + s * n[1], vz: c1 * tz + c2 * bz + s * n[2], D: f.dd, ml: f.m * w, age: 0 });
      }
    }

    fly(p, dt) {
      const V = Math.hypot(p.vx, p.vy, p.vz), Re = Math.max(1, V * p.D / NU_AIR), Cd = 24 / Re * (1 + .15 * Math.pow(Re, .687)) + .3;
      const k = .75 * Cd * RHO_AIR / RHO * V / p.D * dt;
      p.vx -= p.vx * k; p.vy -= p.vy * k + G * dt; p.vz -= p.vz * k;
      return { x: p.x + p.vx * dt, y: p.y + p.vy * dt, z: p.z + p.vz * dt };
    }

    step(dt) {
      const P = this.P, r = this.r, w = this.wob;
      this.t += dt;
      // tay rung: dao động ngẫu nhiên có tắt dần
      const amp = P.shake / 100, kick = Math.sqrt(dt) * amp;
      w.va += (-22 * w.a - 3.2 * w.va) * dt + (r() + r() + r() - 1.5) * 95 * kick; w.a += w.va * dt;
      w.vz += (-22 * w.z - 3.2 * w.vz) * dt + (r() + r() + r() - 1.5) * 120 * kick; w.z += w.vz * dt;
      this.Q = 0;
      if (this.running && !this.done) {
        const o = nozzle(P), Q = this.flowNow();
        this.Q = Q;
        if (Q > .2) {
          const v = this.v = speedAt(Q), d = this.d = jetDia(Q, v), L = breakup(d, v), D = d * DROP, ml = Math.PI / 6 * D ** 3 * 1e6;
          let want = P.angle;
          if (P.auto && this.target) want = solveAngle(this.target.r, this.target.y - o.y, v, this.aim);
          this.aim += clamp(want - this.aim, -160 * dt, 160 * dt);
          this.owe = (this.owe || 0) + Q * dt;
          while (this.owe >= ml && this.left > 0) {
            this.owe -= ml; this.left -= ml; this.out += ml;
            const a = (this.aim + w.a) * DEG, z = (P.side + w.z) * DEG, f = this.owe / Q;
            const vx = v * Math.cos(a) * Math.cos(z), vy = v * Math.sin(a), vz = v * Math.cos(a) * Math.sin(z);
            this.main.push({ x: o.x + vx * f, y: o.y + vy * f, z: vz * f, vx, vy, vz, D, d, ml, s: v * f, L: L * (.9 + .2 * r()), id: this.seq = (this.seq || 0) + 1, broke: false });
          }
          this.hit.brk += (L - this.hit.brk) * .02;
        }
        if (this.Q <= .2) this.v = 0;
        if (this.left <= 0) { this.left = 0; this.running = false; this.done = true; }
      }
      // dòng chính
      let j = 0;
      for (const p of this.main) {
        if (p.s > p.L && !p.broke) { p.broke = true; p.vx += (r() - .5) * .07; p.vy += (r() - .5) * .07; p.vz += (r() - .5) * .07; }
        const q = p.broke ? this.fly(p, dt) : (p.vy -= G * dt, { x: p.x + p.vx * dt, y: p.y + p.vy * dt, z: p.z + p.vz * dt });
        const h = this.collide(p, q);
        if (h) { this.impact(p, h); continue; }
        p.s += Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z); p.x = q.x; p.y = q.y; p.z = q.z;
        this.main[j++] = p;
      }
      this.main.length = j;
      // giọt văng
      j = 0;
      const n = this.drops.length;
      for (let i = 0; i < n; i++) {
        const p = this.drops[i], q = this.fly(p, dt), h = this.collide(p, q);
        p.age += dt;
        if (h) { this.zone[h.zone] += p.ml; if (h.zone !== 'bowl') this.spl += p.ml; if (this.hook.land) this.hook.land(h, p); continue; }
        if (Math.abs(q.x) > 3 || q.y > 4) { this.zone.floor += p.ml; this.spl += p.ml; continue; }
        p.x = q.x; p.y = q.y; p.z = q.z;
        this.drops[j++] = p;
      }
      this.drops.length = j;
    }

    get idle() { return this.done && !this.main.length && !this.drops.length; }
    outside() { const z = this.zone, o = z.seat + z.floor + z.body + z.wall, t = o + z.bowl; return t ? o / t : 0; }
  }

  // Góc sao cho tia ở lưu lượng đỉnh đi qua một điểm
  function aimAt(P, x, y, near, z) { const o = nozzle(P); return solveAngle((x - o.x) / Math.cos(Math.atan2(z || 0, Math.max(.01, x - o.x))), y - o.y, speedAt(P.flow), near); }

  const PRESETS = [
    { id: 'nuoc', name: 'Đứng, nhắm giữa hố nước', p: { posture: 'stand', height: 80, dist: 15, shake: 12, paper: false }, aim: [.30, .22] },
    { id: 'thanh', name: 'Đứng, lia vào thành sứ phía sau', p: { posture: 'stand', height: 80, dist: 15, shake: 12, paper: false }, aim: [.462, .30] },
    { id: 'ben', name: 'Đứng, lia vào thành sứ bên hông', p: { posture: 'stand', height: 80, dist: 15, shake: 12, paper: false }, aim: [.27, .29], z: -.135 },
    { id: 'sat', name: 'Đứng sát, nhắm dốc sứ phía trước', p: { posture: 'stand', height: 80, dist: 6, shake: 12, paper: false }, aim: [.105, .267] },
    { id: 'giay', name: 'Lót giấy lên mặt nước rồi tè', p: { posture: 'stand', height: 80, dist: 15, shake: 12, paper: true }, aim: [.30, .22] },
    { id: 'cauvong', name: 'Đứng xa bắn cầu vồng', p: { posture: 'stand', height: 80, dist: 45, shake: 20, paper: false }, aim: [.30, .22], arc: 30 },
    { id: 'dem', name: 'Nửa đêm mắt nhắm mắt mở', p: { posture: 'stand', height: 80, dist: 28, shake: 85, paper: false }, aim: [.30, .22] },
    { id: 'ngoi', name: 'Ngồi xuống', p: { posture: 'sit', shake: 8, paper: false }, aim: [.255, .22] }
  ];
  function applyPreset(P, id) {
    const s = PRESETS.find(q => q.id === id), n = Object.assign({}, P, s.p), o = nozzle(n);
    n.side = s.z ? Math.round(Math.atan2(s.z, s.aim[0] - o.x) / DEG * 10) / 10 : 0;
    n.angle = Math.round(aimAt(n, s.aim[0], s.aim[1], s.arc, s.z) * 10) / 10;
    return n;
  }

  root.Splash = { Sim, PRESETS, applyPreset, aimAt, nozzle, solveAngle, speedAt, jetDia, breakup, angleFactor, at, IN, OUT, N, RIM, SEAT, LID_X, WALL_X, TANK, BOTTOM, DEFAULTS, DROP, DEG, G, clamp };
  if (typeof module !== 'undefined') module.exports = root.Splash;
})(typeof self !== 'undefined' ? self : globalThis);

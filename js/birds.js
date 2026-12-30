// 宫里的鸟：pigeon（灰色的）、麻雀（冷宫是乌鸦）。几只一群落在空地上，低头吃食、小跳、转身；
// 人走近（主角 1.8 米、别的人 1.0 米）就一只接一只飞起来，飞到另一片空地落下，或者飞出宫墙，过一阵再飞回来。
// 每群隔一两分钟也会自己起飞换个地方。夜里都回窝（不显示）；减弱动态时只在地上慢慢走，不飞。
// 用法：const birds = createBirds(T, scene, { onSound(kind, x, z, n) }); 换图后 birds.setMap(id, bounds, blocked, groundY, low)；
// 每帧 birds.update(dt, now, nightK, reduced, active, ents)（dt 单位秒；ents：Map，值里有 x、z、hidden、root）。

// s：体型（比真鸟放大一些，Q 版人物旁边才看得清）；fear：人走到多近就飞（乘以主角 1.8 米 / 别人 1.0 米）
const KINDS = {
  pigeon: { s: 1.25, fear: 1.15, body: '#a3a8b2', back: '#8e939e', neck: '#5f7a78', head: '#8b909b', wing: '#9aa0aa', bar: '#3f434c', tail: '#7b808b', tip: '#2f3238', beak: '#3a3536', cere: '#e9e4dc', eye: '#e3902e', leg: '#c8665e', breast: '#a9a4ae' },
  sparrow: { s: 0.9, fear: 0.95, body: '#9a7652', back: '#7d5a3a', neck: '#c9b597', head: '#7a5134', wing: '#8a6644', bar: '#f0e6d6', tail: '#5f4430', tip: '#3d2c20', beak: '#2e2a26', eye: '#1a1410', leg: '#b49072', breast: '#d6c6aa' },
  crow: { s: 1.4, fear: 1.4, body: '#26262c', back: '#1d1d22', neck: '#2c2c34', head: '#222228', wing: '#24242a', bar: '#33333c', tail: '#1c1c21', tip: '#141417', beak: '#18181b', eye: '#3a3020', leg: '#2a2a2e', breast: '#2a2a30' },
};
// 每张图放哪几种、各几只（low 画质减半）
const PLAN = {
  hougong: [['pigeon', 7], ['sparrow', 6]],
  xuanxiu: [['sparrow', 6], ['pigeon', 5]],
  yingtai: [['sparrow', 7]],
  taiyi: [['sparrow', 6], ['pigeon', 3]],
  cining: [['pigeon', 5], ['sparrow', 5]],
  yongshou: [['sparrow', 6], ['pigeon', 4]],
  yangxin: [['pigeon', 6], ['sparrow', 4]],
  taihe: [['pigeon', 12]],
  lenggong: [['crow', 4], ['sparrow', 3]],
  yuanming: [['pigeon', 6], ['sparrow', 4]],
};

export function createBirds(T, scene, opts = {}) {
  const root = new T.Group();
  root.name = 'birds';
  scene.add(root);
  const geoCache = new Map();
  let sets = [], flocks = [], map = null, hidden = false;
  const m4 = new T.Matrix4(), m5 = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(0, 0, 0, 'YXZ'), v = new T.Vector3(), sc = new T.Vector3();
  const rnd = (() => { let s = 1234567; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
  const drop = (arr, x) => { const i = arr.indexOf(x); if (i >= 0) arr.splice(i, 1); };
  // 右翅收起时的姿势：顺着背往后下方贴着身子侧面，翼尖略往里收、搭在尾巴上（左翅用镜像）；收起来比张开短一点
  const FOLD = (() => { const sp = new T.Vector3(-0.05, -0.3, -1).normalize(), th = new T.Vector3(-sp.z, 0, sp.x).normalize(), ch = new T.Vector3().crossVectors(sp, th); return new T.Matrix4().makeBasis(sp.multiplyScalar(0.86), th, ch).setPosition(0.041, 0.118, 0.028); })();
  const mL = new T.Matrix4(), mirror = m => { const a = mL.copy(m).elements; for (const i of [1, 2, 3, 4, 8, 12]) a[i] = -a[i]; return mL; };

  // ---- 几何：鸟身（朝 +z，脚底在原点）和左右两只翅（以肩为轴，翅往 +x / -x 伸）----
  function part(list, g, col, m) { g = g.index ? g.toNonIndexed() : g.clone(); g.applyMatrix4(m); const c = new T.Color(col), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new T.BufferAttribute(a, 3)); g.deleteAttribute('uv'); list.push(g); }
  function merge(list) {
    let n = 0; for (const g of list) n += g.attributes.position.count;
    const P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3);
    let o = 0;
    for (const g of list) { P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3); C.set(g.attributes.color.array, o * 3); o += g.attributes.position.count; }
    const out = new T.BufferGeometry();
    out.setAttribute('position', new T.BufferAttribute(P, 3)); out.setAttribute('normal', new T.BufferAttribute(N, 3)); out.setAttribute('color', new T.BufferAttribute(C, 3));
    return out;
  }
  const X = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), new T.Vector3(sx, sy, sz));
  function bodyGeo(k, low) {
    const key = 'b' + k + low;
    if (geoCache.has(key)) return geoCache.get(key);
    const P = KINDS[k], L = [], S = new T.SphereGeometry(1, low ? 8 : 12, low ? 6 : 9), C = new T.ConeGeometry(1, 1, 6), Y = new T.CylinderGeometry(1, 1, 1, 5);
    // 站姿：胸口挺起、往前上方，尾巴顺着身子往后下方斜
    part(L, S, P.body, X(0, 0.085, -0.01, -0.3, 0, 0, 0.05, 0.05, 0.085));
    part(L, S, P.back, X(0, 0.108, -0.025, -0.26, 0, 0, 0.041, 0.03, 0.066));
    part(L, S, P.breast, X(0, 0.092, 0.038, 0, 0, 0, 0.045, 0.05, 0.046));
    part(L, S, P.neck, X(0, 0.128, 0.05, -0.4, 0, 0, 0.032, 0.046, 0.032));
    part(L, S, P.head, X(0, 0.166, 0.066, 0, 0, 0, 0.028, 0.027, 0.031));
    part(L, C, P.beak, X(0, 0.161, 0.101, Math.PI / 2, 0, 0, 0.0075, 0.024, 0.0075));
    part(L, S, P.cere || P.beak, X(0, 0.166, 0.092, 0, 0, 0, 0.0065, 0.005, 0.008));
    for (const sd of [-1, 1]) {
      part(L, S, P.eye, X(sd * 0.021, 0.171, 0.078, 0, 0, 0, 0.0062));
      part(L, Y, P.leg, X(sd * 0.016, 0.022, 0.006, 0.12, 0, 0, 0.0045, 0.044, 0.0045));
      part(L, S, P.leg, X(sd * 0.016, 0.003, 0.018, 0, 0, 0, 0.007, 0.003, 0.016));
    }
    // 尾巴：扁的、往后张开成扇形，末端一道深色
    const F = new T.CylinderGeometry(1, 0.6, 1, low ? 8 : 12);
    part(L, F, P.tail, X(0, 0.062, -0.122, -Math.PI / 2 - 0.22, 0, 0, 0.028, 0.08, 0.006));
    part(L, F, P.tip, X(0, 0.0544, -0.156, -Math.PI / 2 - 0.22, 0, 0, 0.0288, 0.024, 0.0068));
    const g = merge(L);
    geoCache.set(key, g);
    return g;
  }
  function wingGeo(k, side, low) {
    const key = 'w' + k + side + low;
    if (geoCache.has(key)) return geoCache.get(key);
    const P = KINDS[k], L = [], S = new T.SphereGeometry(1, low ? 8 : 10, low ? 5 : 7);
    part(L, S, P.wing, X(0.06, 0, -0.012, 0, 0, 0, 0.062, 0.009, 0.036));
    part(L, S, P.bar, X(0.05, 0.004, -0.022, 0, 0.12, 0, 0.04, 0.006, 0.007));
    part(L, S, P.bar, X(0.062, 0.004, -0.036, 0, 0.12, 0, 0.042, 0.006, 0.006));
    part(L, S, P.tip, X(0.118, 0, -0.03, 0, 0.35, 0, 0.05, 0.007, 0.022));
    const g = merge(L);
    if (side < 0) { // 镜像：x 取反，三角形顶点顺序翻过来
      const p = g.attributes.position, n = g.attributes.normal;
      for (let i = 0; i < p.count; i++) { p.setX(i, -p.getX(i)); n.setX(i, -n.getX(i)); }
      for (const name of ['position', 'normal', 'color']) { const a = g.attributes[name].array; for (let t = 0; t < a.length; t += 9) for (let c = 0; c < 3; c++) { const tmp = a[t + 3 + c]; a[t + 3 + c] = a[t + 6 + c]; a[t + 6 + c] = tmp; } }
    }
    geoCache.set(key, g);
    return g;
  }
  const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0 });

  function clear() {
    for (const s of sets) for (const m of [s.body, s.wl, s.wr]) { root.remove(m); m.dispose(); }
    sets = []; flocks = [];
  }

  // ---- 换图 ----
  function setMap(id, bounds, blocked, groundY, low) {
    clear();
    map = null;
    const plan = id && PLAN[id];
    if (!plan || !bounds || !blocked) return;
    const b = bounds, open = (x, z, r) => { if (blocked(x, z)) return false; for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; if (blocked(x + Math.cos(a) * r, z + Math.sin(a) * r)) return false; } return true; };
    // 找几片空地当落脚点：彼此隔开 3.5 米以上。先挑四周宽敞、朝镜头那边（+z）4 米内没有遮挡的地方，
    // 免得鸟躲在殿后面谁也看不见；挑不够再放宽
    const spots = [];
    const seen = (x, z) => { for (let d = 1; d <= 4; d++) if (blocked(x, z + d) || blocked(x - 0.6, z + d) || blocked(x + 0.6, z + d)) return false; return true; };
    for (const strict of [true, false]) {
      for (let tries = 0; tries < 700 && spots.length < (strict ? 9 : 4); tries++) {
        const x = b.x0 + 1.5 + rnd() * (b.x1 - b.x0 - 3), z = b.z0 + 1.5 + rnd() * (b.z1 - b.z0 - 3);
        if (!open(x, z, 0.45) || !open(x, z, 0.9) || (strict && (!open(x, z, 1.5) || !seen(x, z)))) continue;
        if (spots.some(s => Math.hypot(s.x - x, s.z - z) < 3.5)) continue;
        spots.push({ x, z, y: groundY(x, z) });
      }
    }
    if (spots.length < 2) return;
    map = { id, b, blocked, groundY, spots, low };
    let fi = 0;
    for (const [k, n0] of plan) {
      const n = low ? Math.max(2, Math.ceil(n0 / 2)) : n0, P = KINDS[k];
      const body = new T.InstancedMesh(bodyGeo(k, low), mat, n), wl = new T.InstancedMesh(wingGeo(k, -1, low), mat, n), wr = new T.InstancedMesh(wingGeo(k, 1, low), mat, n);
      for (const m of [body, wl, wr]) { m.frustumCulled = false; m.castShadow = true; m.receiveShadow = false; m.instanceMatrix.setUsage(T.DynamicDrawUsage); root.add(m); }
      // 每只深浅略有不同；灰色那种里偶尔有一只特别深或特别浅的
      const tint = new T.Color();
      for (let i = 0; i < n; i++) {
        const r = rnd(), lv = k === 'pigeon' && r < 0.12 ? 0.62 : k === 'pigeon' && r > 0.9 ? 1.22 : 0.9 + rnd() * 0.18;
        tint.setRGB(lv, lv * (0.98 + rnd() * 0.04), lv * (0.97 + rnd() * 0.06));
        for (const m of [body, wl, wr]) m.setColorAt(i, tint);
      }
      const birds = [];
      // 一种鸟分成一两群，各占一个落脚点
      const groups = n >= 6 ? 2 : 1;
      for (let gi = 0; gi < groups; gi++) {
        const sp = spots[fi++ % spots.length], cnt = Math.round(n / groups) + (gi === 0 ? n - Math.round(n / groups) * groups : 0);
        const fl = { spot: sp, timer: 50 + rnd() * 90, birds: [] };
        flocks.push(fl);
        for (let i = 0; i < cnt && birds.length < n; i++) {
          const a = rnd() * Math.PI * 2, d = 0.15 + rnd() * 0.6;
          const bd = { k, s: P.s * (0.92 + rnd() * 0.16), fear: P.fear, x: sp.x + Math.cos(a) * d, z: sp.z + Math.sin(a) * d, y: sp.y, a: rnd() * Math.PI * 2, pitch: 0, st: 'ground', act: 'idle', t: rnd() * 1.5, u: 0, fl, flap: rnd() * 6, wing: 0 };
          bd.y = groundY(bd.x, bd.z);
          fl.birds.push(bd); birds.push(bd);
        }
      }
      sets.push({ k, body, wl, wr, birds });
    }
  }

  // ---- 起飞：整群选同一个去处（另一片没人的空地，或者飞出宫墙，过一阵再回来），一只接一只飞 ----
  let lastThreats = [];
  const nearPeople = (s, r) => lastThreats.some(t => Math.hypot(s.x - t.x, s.z - t.z) < r);
  const flockAt = s => flocks.find(f => f.spot === s) || (() => { const f = { spot: s, timer: 60 + rnd() * 90, birds: [] }; flocks.push(f); return f; })();
  function flockOff(fl, from) {
    const M = map, ground = fl.birds.filter(b => b.st === 'ground');
    if (!ground.length) return;
    let cx = 0, cz = 0;
    for (const b of ground) { cx += b.x / ground.length; cz += b.z / ground.length; }
    let best = null, bestS = -1e9;
    for (const s of M.spots) {
      if (s === fl.spot || nearPeople(s, 2.5) || (from && Math.hypot(s.x - from.x, s.z - from.z) < 5)) continue;
      const score = rnd() * 3 - Math.abs(Math.hypot(s.x - cx, s.z - cz) - 9) * 0.3 + (from ? Math.hypot(s.x - from.x, s.z - from.z) * 0.4 : 0);
      if (score > bestS) { bestS = score; best = s; }
    }
    const away = !best || rnd() < 0.22, ang = from ? Math.atan2(cz - from.z, cx - from.x) : rnd() * Math.PI * 2;
    const nf = away ? null : flockAt(best);
    ground.forEach((bd, i) => launch(bd, away ? ang + (rnd() - 0.5) * 0.8 : 0, nf, from && i === 0 ? 0 : (from ? 0.05 : 0.1) * i + rnd() * 0.25));
    if (opts.onSound) opts.onSound(ground.filter(b => b.k === 'sparrow').length * 2 > ground.length ? 'flitter' : 'flutter', cx, cz, ground.length);
  }
  function launch(bd, ang, nf, delay) {
    const M = map;
    let tx, tz, ty;
    if (!nf) { tx = bd.x + Math.cos(ang) * 22; tz = bd.z + Math.sin(ang) * 22; ty = 7 + rnd() * 3; }
    else { const a = rnd() * Math.PI * 2, d = 0.15 + rnd() * 0.6; tx = nf.spot.x + Math.cos(a) * d; tz = nf.spot.z + Math.sin(a) * d; ty = M.groundY(tx, tz); }
    const dist = Math.hypot(tx - bd.x, tz - bd.z);
    bd.st = 'fly'; bd.wait = delay; bd.u = 0; bd.away = !nf;
    bd.f = { x0: bd.x, y0: bd.y, z0: bd.z, x1: tx, y1: ty, z1: tz, h: Math.min(3.6, 1.1 + dist * 0.14), T: 0.7 + dist / 3.4 };
    if (nf && nf !== bd.fl) { drop(bd.fl.birds, bd); nf.birds.push(bd); bd.fl = nf; }
  }
  function comeBack(bd) { // 从天边飞回来：多半回原来那片空地，那里有人就换一片
    const M = map, free = M.spots.filter(s => !nearPeople(s, 3));
    if (!free.length) { bd.t = 6 + rnd() * 8; return; }
    const s = free.includes(bd.fl.spot) && rnd() < 0.65 ? bd.fl.spot : free[Math.floor(rnd() * free.length)], a = rnd() * Math.PI * 2;
    bd.x = s.x + Math.cos(a) * 20; bd.z = s.z + Math.sin(a) * 20; bd.y = 8;
    const tx = s.x + (rnd() - 0.5) * 1.0, tz = s.z + (rnd() - 0.5) * 1.0;
    bd.st = 'fly'; bd.away = false; bd.u = 0; bd.wait = 0;
    bd.f = { x0: bd.x, y0: bd.y, z0: bd.z, x1: tx, y1: M.groundY(tx, tz), z1: tz, h: 0.6, T: 0.7 + 20 / 3.4 };
    const nf = flockAt(s);
    if (nf !== bd.fl) { drop(bd.fl.birds, bd); nf.birds.push(bd); bd.fl = nf; }
  }

  function stepGround(bd, dt, reduced) {
    const M = map;
    if (bd.act === 'idle') {
      bd.t -= dt;
      bd.pitch += (0 - bd.pitch) * Math.min(1, dt * 10);
      if (bd.t > 0) return;
      const r = rnd(), far = Math.hypot(bd.x - bd.fl.spot.x, bd.z - bd.fl.spot.z) > 1.1;
      if (far && r < 0.5) { bd.act = 'turn'; bd.a0 = bd.a; bd.a1 = Math.atan2(bd.fl.spot.x - bd.x, bd.fl.spot.z - bd.z); bd.dur = 0.22; }
      else if (r < 0.45) { bd.act = 'peck'; bd.dur = reduced ? 0.6 : 0.3; }
      else if (r < 0.8) {
        const d = (0.06 + rnd() * 0.08) * bd.s, tx = bd.x + Math.sin(bd.a) * d, tz = bd.z + Math.cos(bd.a) * d;
        if (M.blocked(tx, tz)) { bd.act = 'turn'; bd.a0 = bd.a; bd.a1 = bd.a + Math.PI * (0.6 + rnd() * 0.6); bd.dur = 0.25; }
        else { bd.act = 'hop'; bd.hx0 = bd.x; bd.hz0 = bd.z; bd.hx = tx; bd.hz = tz; bd.dur = reduced ? 0.4 : 0.17; }
      } else { bd.act = 'turn'; bd.a0 = bd.a; bd.a1 = bd.a + (rnd() < 0.5 ? -1 : 1) * (0.4 + rnd() * 1.1); bd.dur = 0.2; }
      bd.u = 0;
      return;
    }
    bd.u = Math.min(1, bd.u + dt / bd.dur);
    const u = bd.u;
    if (bd.act === 'peck') bd.pitch = Math.sin(u * Math.PI) * 0.75;
    else if (bd.act === 'hop') { bd.x = bd.hx0 + (bd.hx - bd.hx0) * u; bd.z = bd.hz0 + (bd.hz - bd.hz0) * u; bd.y = M.groundY(bd.x, bd.z) + Math.sin(u * Math.PI) * 0.035 * bd.s; }
    else if (bd.act === 'turn') { let d = bd.a1 - bd.a0; d = Math.atan2(Math.sin(d), Math.cos(d)); bd.a = bd.a0 + d * u; }
    if (u >= 1) { if (bd.act === 'hop') bd.y = M.groundY(bd.x, bd.z); bd.act = 'idle'; bd.t = 0.15 + rnd() * (reduced ? 2.2 : 1.0); }
  }
  function stepFly(bd, dt) {
    if (bd.wait > 0) { bd.wait -= dt; return; }
    const f = bd.f;
    bd.u = Math.min(1, bd.u + dt / f.T);
    const u = bd.u, k = u * u * (3 - 2 * u), px = bd.x, py = bd.y, pz = bd.z;
    bd.x = f.x0 + (f.x1 - f.x0) * k; bd.z = f.z0 + (f.z1 - f.z0) * k;
    bd.y = f.y0 + (f.y1 - f.y0) * k + f.h * Math.sin(Math.PI * u);
    const vx = bd.x - px, vz = bd.z - pz, vy = bd.y - py, vh = Math.hypot(vx, vz);
    if (vh > 1e-5) { let d = Math.atan2(vx, vz) - bd.a; d = Math.atan2(Math.sin(d), Math.cos(d)); bd.a += d * Math.min(1, dt * 8); }
    bd.pitch += (0.26 + Math.max(-0.6, Math.min(0.5, -Math.atan2(vy, vh + 1e-4) * 0.6)) - bd.pitch) * Math.min(1, dt * 6);
    const glide = u > 0.55 && u < 0.85 && !bd.away;
    bd.flap += dt * (glide ? 4 : 13) * Math.PI * 2 * (0.9 + 0.2 * Math.sin(bd.s * 9));
    bd.wing = u > 0.9 && !bd.away ? 1.15 : glide ? 0.25 + 0.15 * Math.sin(bd.flap) : 0.15 + 0.95 * Math.sin(bd.flap);
    if (u >= 1) {
      if (bd.away) { bd.st = 'gone'; bd.t = 18 + rnd() * 30; return; }
      bd.st = 'ground'; bd.act = 'idle'; bd.t = 0.3 + rnd(); bd.y = f.y1;
    }
  }

  let callT = 3;
  function update(dt, now, nightK, reduced, active, ents) {
    const show = active && !!map && nightK < 0.55;
    if (show !== !hidden) { hidden = !show; root.visible = show; }
    if (!show) return;
    dt = Math.min(dt, 0.05);
    // 隔几秒挑一群在地上的叫一声（乌鸦叫得少）
    if ((callT -= dt) <= 0) {
      callT = 2.5 + rnd() * 5;
      const g = flocks.filter(f => f.birds.some(b => b.st === 'ground'));
      if (g.length && opts.onSound) { const b = g[Math.floor(rnd() * g.length)].birds.find(o => o.st === 'ground'); if (b.k !== 'crow' || rnd() < 0.45) opts.onSound(b.k === 'pigeon' ? 'coo' : b.k === 'crow' ? 'caw' : 'chirp', b.x, b.z, 1); }
    }
    // 谁离得近：主角半径大一点
    const threats = [];
    if (ents) for (const [k, en] of ents) if (en && !en.hidden && en.root && en.root.visible !== false && Number.isFinite(en.x)) threats.push({ x: en.x, z: en.z, r: k === 'me' ? 1.8 : 1.0 });
    lastThreats = threats;
    for (const fl of flocks) { // 每群隔一阵自己起飞换地方
      fl.timer -= dt;
      if (fl.timer <= 0) { fl.timer = 60 + rnd() * 100; if (!reduced) flockOff(fl, null); }
    }
    for (const s of sets) {
      const n = s.birds.length;
      for (let i = 0; i < n; i++) {
        const bd = s.birds[i];
        if (bd.st === 'ground') {
          if (!reduced) for (const t of threats) { if (Math.hypot(t.x - bd.x, t.z - bd.z) < t.r * bd.fear) { flockOff(bd.fl, t); break; } }
          if (bd.st === 'ground') stepGround(bd, dt, reduced);
        }
        if (bd.st === 'fly') stepFly(bd, dt);
        else if (bd.st === 'gone') { bd.t -= dt; if (bd.t <= 0) comeBack(bd); }
        // 写矩阵
        const vis = bd.st !== 'gone';
        e.set(bd.pitch, bd.a, 0, 'YXZ'); q.setFromEuler(e);
        m4.compose(v.set(bd.x, bd.y, bd.z), q, sc.set(vis ? bd.s : 0, vis ? bd.s : 0, vis ? bd.s : 0));
        s.body.setMatrixAt(i, m4);
        const flying = bd.st === 'fly' && bd.wait <= 0;
        // 收着：翅贴身往后折；飞：往两边张开，绕身体前后轴上下扇。先算右翅，左翅取镜像
        const wr = flying ? m5.compose(v.set(0.03, 0.118, 0.02), q.setFromEuler(e.set(0, 0, bd.wing, 'XYZ')), sc.set(1, 1, 1)) : m5.copy(FOLD);
        s.wl.setMatrixAt(i, mirror(wr).premultiply(m4));
        s.wr.setMatrixAt(i, wr.premultiply(m4));
      }
      s.body.instanceMatrix.needsUpdate = true; s.wl.instanceMatrix.needsUpdate = true; s.wr.instanceMatrix.needsUpdate = true;
    }
  }

  return { setMap, update, clear, root };
}

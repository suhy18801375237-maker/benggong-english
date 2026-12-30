// 池塘锦鲤（俯视）：画布画四种花色（红白、大正三色、黄金、昭和三色），扁平的鱼身贴在水面上，
// 颜色往水色里压一点、身下斜着一块淡影子，看着像在水下游；身子和尾巴按游速左右摆，转弯时身子弯过去。
// 水域用 waterfx.js 算好的水面图（B.waterMap：离岸多远、离插在水里的东西多远、属于哪片水）：
// 鱼只在自己那片水里、离岸 0.38 米、离桥墩船身之类 0.32 米以上的地方游；前面不是好水就掉头另找去处。
// 停下来歇着时偶尔顶一下水面，冒一圈小涟漪。减弱动态时只慢慢漂，不摆尾。

const CELL_W = 64, CELL_H = 256, KINDS = 4;

// 一条鱼的俯视图：鱼头朝画布下方（贴到平面上正好朝 +z，也就是鱼的前方）
function drawKoi(g, ox, kind, rnd) {
  const cx = ox + CELL_W / 2;
  const body = () => {
    g.beginPath();
    g.moveTo(cx, 250);
    g.bezierCurveTo(cx + 15, 248, cx + 22, 222, cx + 21, 196);
    g.bezierCurveTo(cx + 20, 160, cx + 11, 120, cx + 5, 96);
    g.lineTo(cx - 5, 96);
    g.bezierCurveTo(cx - 11, 120, cx - 20, 160, cx - 21, 196);
    g.bezierCurveTo(cx - 22, 222, cx - 15, 248, cx, 250);
    g.closePath();
  };
  // 尾鳍：半透明，像薄纱，中间一道小缺口，几道鳍条
  g.save();
  g.globalAlpha = 0.62;
  g.fillStyle = kind === 2 ? '#f6c46a' : kind === 3 ? '#3a3236' : '#f4eee6';
  g.beginPath();
  g.moveTo(cx - 5, 104);
  g.bezierCurveTo(cx - 18, 72, cx - 30, 40, cx - 26, 8);
  g.bezierCurveTo(cx - 14, 22, cx - 5, 34, cx, 44);
  g.bezierCurveTo(cx + 5, 34, cx + 14, 22, cx + 26, 8);
  g.bezierCurveTo(cx + 30, 40, cx + 18, 72, cx + 5, 104);
  g.closePath();
  g.fill();
  g.globalAlpha = 0.25;
  g.strokeStyle = '#ffffff';
  g.lineWidth = 1.2;
  for (const sd of [-1, 1]) for (let k = 1; k <= 3; k++) { g.beginPath(); g.moveTo(cx + sd * 2, 100); g.quadraticCurveTo(cx + sd * (6 + k * 4), 60, cx + sd * (6 + k * 6), 16 + k * 4); g.stroke(); }
  g.restore();
  // 胸鳍
  g.save();
  g.globalAlpha = 0.55;
  g.fillStyle = kind === 3 ? '#2a2427' : '#fbf6ee';
  for (const sd of [-1, 1]) { g.beginPath(); g.ellipse(cx + sd * 22, 198, 6, 13, sd * 0.7, 0, Math.PI * 2); g.fill(); }
  g.restore();
  // 身子：底色 + 花斑（剪在身子轮廓里）
  const base = ['#f7f2ea', '#f7f2ea', '#f2a53a', '#25211f'][kind];
  g.save();
  body();
  g.clip();
  g.fillStyle = base;
  g.fillRect(ox, 0, CELL_W, CELL_H);
  const blob = (x, y, rx, ry, col) => { g.fillStyle = col; g.beginPath(); g.ellipse(x, y, rx, ry, (rnd() - 0.5) * 0.8, 0, Math.PI * 2); g.fill(); };
  if (kind === 0 || kind === 1 || kind === 3) {
    const red = kind === 3 ? '#d4472c' : '#e2482b';
    blob(cx + (rnd() - 0.5) * 6, 222, 11, 13, red); // 头顶一块红
    for (let k = 0; k < 3; k++) blob(cx + (rnd() - 0.5) * 22, 120 + k * 30 + rnd() * 10, 9 + rnd() * 8, 10 + rnd() * 9, red);
  }
  if (kind === 1) for (let k = 0; k < 5; k++) blob(cx + (rnd() - 0.5) * 26, 110 + rnd() * 100, 2.5 + rnd() * 3, 2.5 + rnd() * 3, '#1d1a1c');
  if (kind === 3) { for (let k = 0; k < 3; k++) blob(cx + (rnd() - 0.5) * 24, 110 + rnd() * 110, 6 + rnd() * 6, 7 + rnd() * 8, '#f3eee5'); }
  if (kind === 2) { // 黄金：一道亮脊
    const gr = g.createLinearGradient(cx - 20, 0, cx + 20, 0);
    gr.addColorStop(0, 'rgba(160,80,10,0.5)'); gr.addColorStop(0.5, 'rgba(255,240,180,0.55)'); gr.addColorStop(1, 'rgba(160,80,10,0.5)');
    g.fillStyle = gr; g.fillRect(ox, 0, CELL_W, CELL_H);
  }
  // 圆润感：边上暗一点、脊上亮一点
  const sh = g.createLinearGradient(cx - 22, 0, cx + 22, 0);
  sh.addColorStop(0, 'rgba(40,20,10,0.32)'); sh.addColorStop(0.35, 'rgba(255,255,255,0.05)'); sh.addColorStop(0.5, 'rgba(255,255,255,0.22)');
  sh.addColorStop(0.65, 'rgba(255,255,255,0.05)'); sh.addColorStop(1, 'rgba(40,20,10,0.32)');
  g.fillStyle = sh;
  g.fillRect(ox, 0, CELL_W, CELL_H);
  g.restore();
  // 眼睛
  g.fillStyle = '#141014';
  for (const sd of [-1, 1]) { g.beginPath(); g.arc(cx + sd * 8, 236, 2.2, 0, Math.PI * 2); g.fill(); }
}

export function createKoi(T, parent) {
  const MAX = 14;
  const cv = document.createElement('canvas');
  cv.width = CELL_W * KINDS; cv.height = CELL_H;
  const g = cv.getContext('2d');
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  for (let k = 0; k < KINDS; k++) drawKoi(g, k * CELL_W, k, rnd);
  const tex = new T.CanvasTexture(cv);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;

  // 鱼身：宽 0.27、长 1 的平面（贴图格子是 64×256），沿长度切 16 段好弯
  const geo = new T.PlaneGeometry(0.27, 1, 1, 16).rotateX(-Math.PI / 2);
  const aKoi = new T.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); // 花色、相位、摆幅、弯度
  aKoi.setUsage(T.DynamicDrawUsage);
  geo.setAttribute('aKoi', aKoi);
  const U = { uTime: { value: 0 }, uLight: { value: 1 }, uWater: { value: new T.Color('#2a6577') } };
  const mk = shadow => {
    const m = new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: shadow ? 0.2 : 0.95, color: shadow ? '#000000' : '#ffffff' });
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec4 aKoi;\nuniform float uTime;')
        .replace('#include <begin_vertex>', `vec3 transformed = vec3(position);
          float sK = 0.5 - position.z; // 0 鱼头 → 1 尾梢
          transformed.x += sin(uTime * 7.5 + aKoi.y - sK * 5.2) * (0.012 + 0.11 * sK * sK) * aKoi.z + 0.16 * sK * sK * aKoi.w;
          #ifdef USE_MAP
          vMapUv.x = (aKoi.x + vMapUv.x) * ${(1 / KINDS).toFixed(4)};
          #endif`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uLight;\nuniform vec3 uWater;')
        .replace('#include <map_fragment>', shadow ? '#include <map_fragment>\ndiffuseColor.rgb = vec3(0.0);' : '#include <map_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, uWater, 0.2) * uLight;');
    };
    m.customProgramCacheKey = () => (shadow ? 'koi-sh' : 'koi');
    return m;
  };
  const fishMesh = new T.InstancedMesh(geo, mk(false), MAX);
  const shadowMesh = new T.InstancedMesh(geo, mk(true), MAX);
  for (const [m, ro] of [[shadowMesh, 3], [fishMesh, 4]]) { m.count = 0; m.renderOrder = ro; m.frustumCulled = false; m.castShadow = m.receiveShadow = false; parent.add(m); }

  // 冒泡的小涟漪
  const ringGeo = new T.RingGeometry(0.8, 1, 28).rotateX(-Math.PI / 2);
  const rings = [0, 1, 2].map(() => { const r = new T.Mesh(ringGeo, new T.MeshBasicMaterial({ color: '#eefaff', transparent: true, depthWrite: false, opacity: 0 })); r.visible = false; r.renderOrder = 5; parent.add(r); return { r, t0: 0 }; });

  let wm = null, fish = [], pts = [];
  const mtx = new T.Matrix4(), q = new T.Quaternion(), sc = new T.Vector3(), pos = new T.Vector3(), up = new T.Vector3(0, 1, 0);
  function cell(x, z) {
    if (!wm) return -1;
    const i = Math.floor((x - wm.X0) * wm.ppu), j = Math.floor((z - wm.Z0) * wm.ppu);
    if (i < 0 || j < 0 || i >= wm.W || j >= wm.H) return -1;
    return j * wm.W + i;
  }
  // 这一格是不是鱼能去的好水，是的话返回属于哪片水
  function goodAt(x, z) {
    const k = cell(x, z);
    if (k < 0 || wm.body[k] < 0) return -1;
    const shore = (wm.data[k * 4] / 255) * wm.RMAX, obj = (wm.data[k * 4 + 1] / 255) * wm.DMAX;
    return shore > 0.38 && obj > 0.32 ? wm.body[k] : -1;
  }
  function pick(f) {
    const list = pts[f.b];
    if (!list || !list.length) return;
    for (let n = 0; n < 6; n++) {
      const p = list[Math.floor(Math.random() * list.length)];
      if (Math.hypot(p[0] - f.x, p[1] - f.z) > 0.8 || n === 5) { f.tx = p[0]; f.tz = p[1]; break; }
    }
    f.retarget = performance.now() + 6000 + Math.random() * 8000;
  }

  return {
    // 换图后、水面图算好时调一次；n 上限按画质
    setMap(map, low) {
      wm = map;
      fish = []; pts = [];
      if (!wm) { fishMesh.count = shadowMesh.count = 0; return; }
      const step = Math.max(1, Math.round(wm.ppu * 0.25)); // 约每 0.25 米取一个点
      for (let j = 0; j < wm.H; j += step) for (let i = 0; i < wm.W; i += step) {
        const x = wm.X0 + (i + 0.5) / wm.ppu, z = wm.Z0 + (j + 0.5) / wm.ppu, b = goodAt(x, z);
        if (b >= 0) (pts[b] || (pts[b] = [])).push([x, z]);
      }
      const cap = low ? 6 : MAX, area = step * step / (wm.ppu * wm.ppu);
      for (let b = 0; b < pts.length && fish.length < cap; b++) {
        const list = pts[b];
        if (!list) continue;
        const n = Math.min(cap - fish.length, Math.max(0, Math.min(8, Math.round((list.length * area) / 2.2))));
        for (let k = 0; k < n; k++) {
          const p = list[Math.floor(Math.random() * list.length)];
          const f = { b, x: p[0], z: p[1], h: Math.random() * Math.PI * 2, v: 0, cruise: 0.16 + Math.random() * 0.14, tx: p[0], tz: p[1], retarget: 0, idleUntil: 0, nextIdle: performance.now() + 3000 + Math.random() * 9000, curv: 0, kind: fish.length % KINDS, ph: Math.random() * 6.28, len: 0.3 + Math.random() * 0.12, y: wm.ys[b] ?? 0.045, bubbleAt: 0 };
          pick(f);
          fish.push(f);
        }
      }
      fishMesh.count = shadowMesh.count = fish.length;
    },
    update(dt, now, nightK, still, on) {
      fishMesh.visible = shadowMesh.visible = on && fish.length > 0;
      if (!fishMesh.visible) { for (const r of rings) r.r.visible = false; return; }
      U.uTime.value = now / 1000;
      U.uLight.value = 1 - 0.62 * nightK;
      dt = Math.min(dt, 0.05);
      fish.forEach((f, i) => {
        const idle = now < f.idleUntil;
        if (!idle && now > f.nextIdle) { f.idleUntil = now + 1500 + Math.random() * 3500; f.nextIdle = f.idleUntil + 5000 + Math.random() * 12000; }
        if (Math.hypot(f.tx - f.x, f.tz - f.z) < 0.3 || now > f.retarget) pick(f);
        // 前面不是好水：换个去处，转快一点
        const look = 0.25 + f.len, ax = f.x + Math.sin(f.h) * look, az = f.z + Math.cos(f.h) * look;
        let boost = 0;
        if (goodAt(ax, az) !== f.b) { if (!f.blocked) pick(f); f.blocked = true; boost = 1.6; } else f.blocked = false;
        let da = Math.atan2(f.tx - f.x, f.tz - f.z) - f.h;
        da = Math.atan2(Math.sin(da), Math.cos(da));
        const turn = Math.max(-1, Math.min(1, da)) * (0.9 + boost) * dt * (still ? 0.5 : 1);
        f.h += turn;
        f.curv += (Math.max(-1, Math.min(1, -turn / Math.max(dt, 1e-3) * 0.6)) - f.curv) * Math.min(1, dt * 4);
        const vt = (idle ? 0.025 : f.cruise) * (f.blocked ? 0.45 : 1) * (still ? 0.5 : 1);
        f.v += (vt - f.v) * Math.min(1, dt * 1.6);
        const nx = f.x + Math.sin(f.h) * f.v * dt, nz = f.z + Math.cos(f.h) * f.v * dt;
        if (goodAt(nx, nz) === f.b || goodAt(f.x, f.z) !== f.b) { f.x = nx; f.z = nz; }
        // 歇着时偶尔顶一下水面
        if (idle && !still && now > f.bubbleAt) {
          f.bubbleAt = now + 4000 + Math.random() * 6000;
          const r = rings.find(o => !o.r.visible);
          if (r) { r.r.position.set(f.x + Math.sin(f.h) * f.len * 0.45, f.y + 0.008, f.z + Math.cos(f.h) * f.len * 0.45); r.t0 = now; r.r.visible = true; }
        }
        q.setFromAxisAngle(up, f.h);
        sc.setScalar(f.len);
        mtx.compose(pos.set(f.x, f.y + 0.004, f.z), q, sc);
        fishMesh.setMatrixAt(i, mtx);
        mtx.compose(pos.set(f.x + 0.035, f.y + 0.002, f.z + 0.045), q, sc);
        shadowMesh.setMatrixAt(i, mtx);
        const amp = still ? 0 : 0.35 + 0.65 * Math.min(1, f.v / 0.25);
        aKoi.setXYZW(i, f.kind, f.ph, amp, still ? 0 : f.curv);
      });
      fishMesh.instanceMatrix.needsUpdate = shadowMesh.instanceMatrix.needsUpdate = true;
      aKoi.needsUpdate = true;
      for (const r of rings) {
        if (!r.r.visible) continue;
        const k = (now - r.t0) / 1400;
        if (k >= 1) { r.r.visible = false; continue; }
        r.r.scale.setScalar(0.04 + 0.16 * k);
        r.r.material.opacity = 0.45 * (1 - k) * (1 - 0.6 * nightK);
      }
    },
    dispose() {
      for (const m of [fishMesh, shadowMesh]) { m.parent && m.parent.remove(m); m.material.dispose(); }
      for (const r of rings) { r.r.parent && r.r.parent.remove(r.r); r.r.material.dispose(); }
      geo.dispose(); ringGeo.dispose(); tex.dispose();
    },
  };
}

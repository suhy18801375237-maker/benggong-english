// 地面画布用的草地画法（scenery.js / scenery2.js 的 groundPainter 共用）：
// 底色 → 两层平滑值噪声（大片深浅、偏黄偏青，没有硬边）→ 细短草叶笔触（明暗两色，略带斜度，
// 镜头从南往北看，画布上的竖纹就是屏幕上的竖纹）→ 零星小花（带一点影子）。

function hash(i, j, o, seed) {
  let n = (i * 374761393 + j * 668265263 + o * 1442695041 + seed) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}
const sm = t => t * t * (3 - 2 * t);
function vnoise(x, z, o, seed) {
  const i = Math.floor(x), j = Math.floor(z), fx = sm(x - i), fz = sm(z - j);
  const a = hash(i, j, o, seed), b = hash(i + 1, j, o, seed), c = hash(i, j + 1, o, seed), d = hash(i + 1, j + 1, o, seed);
  const top = a + (b - a) * fx, bot = c + (d - c) * fx;
  return top + (bot - top) * fz;
}

export function bboxOf(s) {
  if (s.rect) return s.rect;
  if (s.ell) return [s.ell[0] - s.ell[2], s.ell[1] - s.ell[3], s.ell[0] + s.ell[2], s.ell[1] + s.ell[3]];
  const xs = s.poly.map(p => p[0]), zs = s.poly.map(p => p[1]);
  return [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
}

// 平滑噪声片区：在 1/4 分辨率上逐像素算，再放大盖上去（双线性放大后仍是软边）
export function softNoise(G, bb, { cell = 3, a = 0.25, dark = [48, 88, 38], light = [222, 236, 168], seed = 1 } = {}) {
  const { g, X, Z, U, ppu } = G, q = 4;
  const w = Math.max(2, Math.ceil(U(bb[2] - bb[0]) / q) + 2), h = Math.max(2, Math.ceil(U(bb[3] - bb[1]) / q) + 2);
  const nc = document.createElement('canvas');
  nc.width = w; nc.height = h;
  const ng = nc.getContext('2d'), id = ng.createImageData(w, h), D = id.data, sd = Math.floor(seed * 1e9);
  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      const x = bb[0] + (px * q) / ppu, z = bb[1] + (py * q) / ppu;
      const v = (vnoise(x / cell, z / cell, 0, sd) * 0.66 + vnoise(x / (cell * 0.37), z / (cell * 0.37), 1, sd) * 0.34 - 0.5) * 2;
      const c = v < 0 ? dark : light, k = (py * w + px) * 4;
      D[k] = c[0]; D[k + 1] = c[1]; D[k + 2] = c[2]; D[k + 3] = Math.round(Math.min(1, Math.abs(v) * 1.7) * a * 255);
    }
  }
  ng.putImageData(id, 0, 0);
  g.save();
  g.imageSmoothingEnabled = true;
  g.drawImage(nc, X(bb[0]), Z(bb[1]), w * q, h * q);
  g.restore();
}

export function paintGrass(G, s, { col = '#8fb86a', n = 1, flowers = 0, tufts = true } = {}) {
  const { g, X, Z, U, r, ppu } = G;
  if (tufts) (G.tuftShapes || (G.tuftShapes = [])).push(s); // 收尾时在这些片区里撒 3D 草丛
  const bb = bboxOf(s), area = (bb[2] - bb[0]) * (bb[3] - bb[1]);
  G.clip(s, () => {
    G.fill(s, col);
    softNoise(G, bb, { cell: 3.4, a: 0.32, dark: [44, 84, 40], light: [226, 238, 166], seed: r() });
    softNoise(G, bb, { cell: 0.95, a: 0.17, dark: [58, 100, 46], light: [206, 228, 150], seed: r() });
    // 草叶：两遍（暗、亮），每遍一条大路径，画得快
    const lw = Math.max(1, U(0.016)), N = Math.round(area * 150 * n * Math.min(1, ppu / 44));
    g.save();
    g.lineCap = 'round';
    g.lineWidth = lw;
    for (let pass = 0; pass < 2; pass++) {
      g.strokeStyle = pass ? 'rgba(234,246,192,0.4)' : 'rgba(38,78,32,0.38)';
      g.beginPath();
      for (let i = 0; i < N / 2; i++) {
        const x = bb[0] + r() * (bb[2] - bb[0]), z = bb[1] + r() * (bb[3] - bb[1]);
        const L = U(0.045 + r() * 0.07), t = (r() - 0.5) * 0.9;
        g.moveTo(X(x), Z(z));
        g.lineTo(X(x) + Math.sin(t) * L, Z(z) - Math.cos(t) * L);
      }
      g.stroke();
    }
    g.restore();
    // 小花：先一点影子，再花朵，大一点的有个亮心
    const cols = ['#f7b6c8', '#fff4d6', '#ffffff', '#f49ab0', '#ffe28a', '#c9b6f0'];
    for (let i = 0; i < area * flowers; i++) {
      const x = bb[0] + r() * (bb[2] - bb[0]), z = bb[1] + r() * (bb[3] - bb[1]), R = U(0.028 + r() * 0.03);
      g.fillStyle = 'rgba(30,60,25,0.25)';
      g.beginPath(); g.arc(X(x) + R * 0.35, Z(z) + R * 0.45, R, 0, Math.PI * 2); g.fill();
      g.fillStyle = cols[i % cols.length];
      g.beginPath(); g.arc(X(x), Z(z), R, 0, Math.PI * 2); g.fill();
      if (R > U(0.045)) { g.fillStyle = 'rgba(255,236,150,0.9)'; g.beginPath(); g.arc(X(x), Z(z), R * 0.32, 0, Math.PI * 2); g.fill(); }
    }
  });
}

// ---------- 地上的 3D 草丛 ----------
// 只撒在 grass() 画过的片区里，并且画布上那一点确实是草色（避开后来铺的石子路、泥地、建筑阴影）；
// 噪声让它一片密一片疏，大小、朝向、颜色都有变化；随风轻摆（材质 grass 带 wind），不投影。低画质不撒。
export const GRASS_MS = { grass: { r: 0.92, wind: 1 } };
const tuftCache = new WeakMap();
// 三种草丛：每丛 6–8 片折叶（中间一道棱，任何角度看都有厚度），根部挤在一起、往外斜、叶尖弯
export function tuftGeos(T) {
  if (tuftCache.has(T)) return tuftCache.get(T);
  const out = [];
  for (let v = 0; v < 3; v++) {
    let s = 4801 + v * 97;
    const r = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
    const pos = [], col = [];
    const nb = 6 + v;
    for (let b = 0; b < nb; b++) {
      const a = (b / nb) * Math.PI * 2 + r() * 0.8, lean = 0.25 + r() * 0.5, H = 0.6 + r() * 0.45, W = 0.07 + r() * 0.04;
      const ox = Math.cos(a) * 0.08 * r(), oz = Math.sin(a) * 0.08 * r(), dx = Math.cos(a), dz = Math.sin(a), px = -dz, pz = dx;
      const shade = 0.85 + r() * 0.3, yel = r() < 0.25 ? 1.08 : 1;
      const rows = [];
      for (let k = 0; k <= 2; k++) {
        const t = k / 2, w = W * (1 - t * 0.92), out2 = lean * H * t * t, y = H * t;
        const cx = ox + dx * out2, cz = oz + dz * out2;
        rows.push([[cx - px * w, y, cz - pz * w], [cx + dx * w * 0.5, y + w * 0.3, cz + dz * w * 0.5], [cx + px * w, y, cz + pz * w]]);
      }
      rows.push([[ox + dx * lean * H * 1.15, H * 1.08, oz + dz * lean * H * 1.15]]); // 叶尖
      for (let k = 0; k < 3; k++) {
        const A = rows[k], B = rows[k + 1];
        const tri = (p, q, w2) => { pos.push(...p, ...q, ...w2); for (let i = 0; i < 3; i++) col.push(shade * yel, shade, shade * (yel > 1 ? 0.9 : 1)); };
        if (B.length === 1) { tri(A[0], A[1], B[0]); tri(A[1], A[2], B[0]); }
        else { tri(A[0], A[1], B[0]); tri(B[0], A[1], B[1]); tri(A[1], A[2], B[1]); tri(B[1], A[2], B[2]); }
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    // 法线往上掰：草丛和草地受光一致，不会一丛丛发黑
    const N = g.attributes.normal;
    for (let i = 0; i < N.count; i++) {
      let x = N.getX(i) * 0.35, y = N.getY(i) * 0.35 + 0.65, z = N.getZ(i) * 0.35;
      const l = Math.hypot(x, y, z) || 1; N.setXYZ(i, x / l, y / l, z / l);
    }
    out.push(g);
  }
  tuftCache.set(T, out);
  return out;
}
function inShape(s, x, z) {
  if (s.rect) return x >= s.rect[0] && x <= s.rect[2] && z >= s.rect[1] && z <= s.rect[3];
  if (s.ell) { const u = (x - s.ell[0]) / s.ell[2], v = (z - s.ell[1]) / s.ell[3]; return u * u + v * v <= 1; }
  let ins = false;
  for (let i = 0, j = s.poly.length - 1; i < s.poly.length; j = i++) {
    const [xi, zi] = s.poly[i], [xj, zj] = s.poly[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) ins = !ins;
  }
  return ins;
}
// G：groundPainter 的画笔（记着 tuftShapes）；cv：地面画布；base：地面高度
export function scatterTufts(B, G, cv, base = 0, { density = 16, cap = 1200 } = {}) {
  const shapes = G.tuftShapes;
  if (B.low || !shapes || !shapes.length) return 0;
  const T = B.T, geos = tuftGeos(T), r = G.r, { X0, Z0, ppu } = G;
  const img = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
  const hex = (x, z) => {
    const px = Math.round((x - X0) * ppu), pz = Math.round((z - Z0) * ppu);
    if (px < 0 || pz < 0 || px >= cv.width || pz >= cv.height) return null;
    const i = (pz * cv.width + px) * 4, R = img[i], Gc = img[i + 1], Bc = img[i + 2];
    if (img[i + 3] < 200 || !(Gc > R * 1.04 && Gc > Bc * 1.12)) return null; // 不是草色：路、泥、石头、挖空的水面
    const f = v => Math.min(255, Math.round(v * 1.06)).toString(16).padStart(2, '0');
    return `#${f(R)}${f(Gc)}${f(Bc * 0.92)}`;
  };
  let n = 0;
  for (const s of shapes) {
    const bb = bboxOf(s), area = (bb[2] - bb[0]) * (bb[3] - bb[1]), tries = Math.round(area * density);
    for (let i = 0; i < tries && n < cap; i++) {
      const x = bb[0] + r() * (bb[2] - bb[0]), z = bb[1] + r() * (bb[3] - bb[1]);
      if (vnoise(x * 0.55, z * 0.55, 7, 31) < 0.22 + r() * 0.4) continue; // 一片密一片疏
      if (!inShape(s, x, z)) continue;
      const c = hex(x, z);
      if (!c) continue;
      const sc = 0.13 + r() * 0.1, sy = sc * (0.8 + r() * 0.6);
      B.p('grass', geos[n % 3], c, x, base, z, sc, sy, sc, 0, r() * Math.PI * 2, 0, { w: 0.55, wy: 1, vy: [0.5, 1.18], cs: false, ao: false });
      n++;
    }
  }
  return n;
}

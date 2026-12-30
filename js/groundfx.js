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

export function paintGrass(G, s, { col = '#8fb86a', n = 1, flowers = 0 } = {}) {
  const { g, X, Z, U, r, ppu } = G;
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

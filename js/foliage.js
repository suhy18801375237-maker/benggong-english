// 蓬松树冠：每团树冠外面再插一圈带透明的「叶片卡」（花树用花瓣卡）。卡片在着色器里始终正对镜头
// （所有顶点存卡心，四角偏移 corner 在视空间里展开；投影时正对灯光，地上的影子也是一片片叶子），
// 法线按球面朝外再往四角弯一点，远看是一团软软的树冠，边缘却是一片片叶子；跟原来的树冠团一样随风轻摆。
// scenery.js / scenery2.js 共用：makeKit 里调 foliageKit，MS 里并入 FOLIAGE_MS，
// mergeParts 写 corner、makeMat/cloneMat 用 billify、assemble 给卡片网格挂 cardDepth，blob() 里调 canopyCards。

function rng(seed) { let s = (seed >>> 0) % 2147483647 || 1; return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646; }

export const FOLIAGE_MS = {
  leafcard: { r: 0.86, map: 'cardLeaf', at: 0.42, ds: 1, wind: 1, own: 1, bill: 1 },
  flowercard: { r: 0.8, map: 'cardBloom', at: 0.4, ds: 1, wind: 1, own: 1, bill: 1 },
};

// 叶片图：一簇密密的杏仁形小叶，从簇心往外放射，越靠外越亮（簇心被自己挡着，暗一点），
// 叶片之间留一道暗缝、中脉一道浅线；灰白，靠顶点色上色
function drawLeaves(g, N, r) {
  const leaves = [];
  for (let i = 0; i < 64; i++) {
    const a = r() * Math.PI * 2, k = Math.pow(r(), 0.7), d = k * N * 0.3;
    leaves.push({ x: N / 2 + Math.cos(a) * d, y: N / 2 + Math.sin(a) * d, L: N * (0.15 + r() * 0.09), rot: a + (r() - 0.5) * 0.9, v: 0.5 + k * 0.36 + r() * 0.14, wk: 0.38 + r() * 0.1 });
  }
  leaves.sort((p, q) => p.v - q.v);
  for (const f of leaves) {
    const W = f.L * f.wk, c = Math.round(Math.min(1, f.v) * 255), c2 = Math.round(Math.min(1, f.v) * 205);
    g.save(); g.translate(f.x, f.y); g.rotate(f.rot);
    g.beginPath(); g.moveTo(-f.L / 2, 0); g.quadraticCurveTo(-f.L * 0.05, -W, f.L / 2, 0); g.quadraticCurveTo(-f.L * 0.05, W, -f.L / 2, 0); g.closePath();
    const gr = g.createLinearGradient(-f.L / 2, 0, f.L / 2, 0);
    gr.addColorStop(0, `rgb(${c2},${c2},${c2})`); gr.addColorStop(1, `rgb(${c},${c},${c})`);
    g.fillStyle = gr; g.fill();
    g.strokeStyle = 'rgba(40,40,40,0.35)'; g.lineWidth = Math.max(1, N / 256); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.3)'; g.lineWidth = Math.max(1, N / 220);
    g.beginPath(); g.moveTo(-f.L * 0.38, 0); g.lineTo(f.L * 0.4, 0); g.stroke();
    g.restore();
  }
}
// 花瓣图：一簇五瓣小花（近白，靠顶点色染成粉、白、紫），花心淡黄，夹几颗花苞
function drawBlooms(g, N, r) {
  const fl = [];
  for (let i = 0; i < 22; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * N * 0.33;
    fl.push({ x: N / 2 + Math.cos(a) * d, y: N / 2 + Math.sin(a) * d, R: N * (0.055 + r() * 0.035), rot: r() * 6.28, v: 0.8 + r() * 0.2, bud: r() < 0.18 });
  }
  fl.sort((p, q) => p.v - q.v);
  for (const f of fl) {
    const c = Math.round(f.v * 255);
    g.save(); g.translate(f.x, f.y); g.rotate(f.rot);
    if (f.bud) { g.fillStyle = `rgb(${c},${Math.round(c * 0.9)},${Math.round(c * 0.93)})`; g.beginPath(); g.ellipse(0, 0, f.R * 0.45, f.R * 0.62, 0, 0, Math.PI * 2); g.fill(); g.restore(); continue; }
    for (let k = 0; k < 5; k++) {
      g.rotate((Math.PI * 2) / 5);
      const gr = g.createRadialGradient(0, -f.R * 0.55, 0, 0, -f.R * 0.55, f.R * 0.62);
      gr.addColorStop(0, `rgb(${c},${c},${c})`); gr.addColorStop(1, `rgb(${Math.round(c * 0.93)},${Math.round(c * 0.88)},${Math.round(c * 0.9)})`);
      g.fillStyle = gr; g.beginPath(); g.ellipse(0, -f.R * 0.55, f.R * 0.42, f.R * 0.6, 0, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = 'rgb(255,236,180)'; g.beginPath(); g.arc(0, 0, f.R * 0.2, 0, Math.PI * 2); g.fill();
    g.restore();
  }
}

// 单位球上的一组卡片：方向用斐波那契球面 + 抖动，底部少放（镜头从上往下看）。
// 六个顶点都放在卡心，corner 是卡片在视平面里的四角偏移（已按 roll 转好），着色器里展开
function cardCluster(T, n, seed) {
  const r = rng(seed), pos = [], nor = [], uv = [], cor = [];
  const d = new T.Vector3();
  const corners = [[-1, -1, 0, 0], [1, -1, 1, 0], [1, 1, 1, 1], [-1, -1, 0, 0], [1, 1, 1, 1], [-1, 1, 0, 1]];
  for (let i = 0; i < n; i++) {
    const yy = 1 - ((i + 0.5) / n) * 1.6, rad = Math.sqrt(Math.max(0, 1 - yy * yy)), th = i * 2.39996 + r() * 0.5;
    d.set(Math.cos(th) * rad + (r() - 0.5) * 0.3, yy + (r() - 0.5) * 0.2, Math.sin(th) * rad + (r() - 0.5) * 0.3).normalize();
    const rc = 0.8 + r() * 0.2, hs = 0.46 + r() * 0.14, roll = r() * Math.PI * 2, cs = Math.cos(roll), sn = Math.sin(roll);
    for (const [a, b, s, t] of corners) {
      pos.push(d.x * rc, d.y * rc, d.z * rc);
      nor.push(d.x, d.y, d.z);
      cor.push((a * cs - b * sn) * hs, (a * sn + b * cs) * hs);
      uv.push(s, t);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setAttribute('corner', new T.Float32BufferAttribute(cor, 2));
  g.computeBoundingBox();
  g.userData.shared = true;
  return g;
}

// 卡片材质的顶点着色：先跟树冠一样随风摆，再沿视平面（阴影里是灯光平面）展开四角；
// 合并后的场景网格模型矩阵是单位阵，偏移直接加在世界坐标上
const WIND_GLSL = `
        float ph = position.x * 0.8 + position.z * 0.6;
        transformed.x += wind * (sin(uTime * 1.6 + ph) * 0.045 + sin(uTime * 3.3 + ph * 1.7) * 0.015);
        transformed.z += wind * (cos(uTime * 1.25 + ph * 1.2) * 0.035);
        transformed.y += wind * sin(uTime * 2.1 + ph) * 0.01;`;
const BB_AXES = `vec3 bbR = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
        vec3 bbU = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);`;
// glow：叶子透光 + 天光的一点自亮（白天 0.16，夜里 0.03），树冠背光面不至于发黑
export function billify(m, uTime, depth, glow) {
  m.onBeforeCompile = sh => {
    sh.uniforms.uTime = uTime;
    if (glow && !depth) {
      sh.uniforms.uLeafGlow = glow;
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uLeafGlow;')
        .replace('#include <opaque_fragment>', 'outgoingLight += diffuseColor.rgb * uLeafGlow;\n#include <opaque_fragment>');
    }
    let v = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float wind;\nattribute vec2 corner;\nuniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>${WIND_GLSL}
        { ${BB_AXES}
          transformed += bbR * corner.x + bbU * corner.y; }`);
    if (!depth) v = v.replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        { ${BB_AXES}
          vec2 cn = corner / max(length(corner), 1e-4);
          objectNormal = normalize(objectNormal + (bbR * cn.x + bbU * cn.y) * 0.55); }`);
    sh.vertexShader = v;
  };
  m.customProgramCacheKey = () => (depth ? 'scenery-card-depth' : 'scenery-card');
}
// 卡片投影用的深度材质（按材质缓存）：同样展开四角、按贴图透明度镂空
export function cardDepth(B, key, spec) {
  const T = B.T, c = B._cardDepth || (B._cardDepth = {});
  if (c[key]) return c[key];
  const m = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, map: B.K[spec.map], alphaTest: spec.at || 0.4 });
  billify(m, B.uTime, true);
  return (c[key] = m);
}
// mergeParts 用：每个零件的 corner 按零件缩放放大，写进合并网格
export function mergeCorners(T, parts, K, n) {
  const out = new Float32Array(n * 2);
  let o = 0, mx = 0;
  for (const p of parts) {
    const g = K.nonIdx(p.g), C = g.attributes.corner ? g.attributes.corner.array : null, cnt = g.attributes.position.count;
    const sc = Math.cbrt(Math.abs(p.m.determinant()));
    if (C) for (let i = 0; i < cnt; i++) {
      const a = C[i * 2] * sc, b = C[i * 2 + 1] * sc;
      out[(o + i) * 2] = a; out[(o + i) * 2 + 1] = b;
      mx = Math.max(mx, Math.abs(a), Math.abs(b));
    }
    o += cnt;
  }
  return { attr: new T.BufferAttribute(out, 2), pad: mx * 1.42 };
}

export function foliageKit(T, K, low, cvs, tex) {
  const N = low ? 128 : 256;
  const mk = (draw, seed) => { const cv = cvs(N), g = cv.getContext('2d'); g.clearRect(0, 0, N, N); draw(g, N, rng(seed)); return tex(cv, true, false); };
  K.cardLeaf = mk(drawLeaves, 301);
  K.cardBloom = mk(drawBlooms, 307);
  const n = low ? 8 : 16;
  K.CARDS = [0, 1, 2, 3, 4, 5].map(i => cardCluster(T, n, 911 + i * 37));
  K.leafGlow = { value: LEAF_GLOW[0] };
}

const LEAF_GLOW = [0.16, 0.03]; // 白天、夜里
const _hsl = {};
function isBloom(T, col) {
  const c = new T.Color(col); c.getHSL(_hsl);
  const h = _hsl.h * 360, s = _hsl.s, l = _hsl.l;
  return (l > 0.62 && s > 0.25 && (h >= 290 || h <= 12)) || (l > 0.8 && s < 0.35);
}
// 给一团树冠（中心 x,y,z、半径 sx,sy,sz）插叶片卡
export function canopyCards(B, x, y, z, sx, sy, sz, col, w, ry) {
  const K = B.K;
  if (!K.CARDS) return;
  if (!B._leafNight) { B._leafNight = 1; K.leafGlow.value = LEAF_GLOW[0]; B.onNight(n => { K.leafGlow.value = LEAF_GLOW[n ? 1 : 0]; }); }
  const i = Math.abs(Math.round(x * 13.7 + y * 7.1 + z * 5.3)) % K.CARDS.length;
  B.p(isBloom(B.T, col) ? 'flowercard' : 'leafcard', K.CARDS[i], col, x, y, z, sx, sy, sz, 0, ry || 0, 0, { w, wy: 1, vy: [0.84, 1.26] });
}

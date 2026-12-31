// 场景（C 线）：圆明园 · 西洋楼（yuanming）。程序化建模，不下载任何素材。
// 用法同 scenery.js：const mb = await buildMap(T, 'yuanming', { quality: 'high', night: false, reduceMotion: false });
// T 就是 three.js 的命名空间（本文件不 import three，避免出现两份 three）。返回的契约与 scenery.js 的 buildMap 相同。
// 状态：setState('fountain', true / false) 大水法喷 / 停（默认停）；setState('fireworks', true) 放一场约 9 秒的烟火，放完自己停。
// 坐标约定同 maps.js：x 向东，z 向南（朝镜头）。
// 通用的搭建工具（贴图、合并、寻路形状、屋顶、树……）抄自 scenery.js 的一个早期版本，这里独立维护，不 import 它。
import { MAPS } from './maps.js';
import { foliageKit, FOLIAGE_MS, canopyCards, billify, cardDepth, mergeCorners, willowTwig, willowArc, alphaDepth } from './foliage.js';
import { paintGrass, scatterTufts, GRASS_MS } from './groundfx.js';
import { lakeMaterial, noteWater, noteLakeMesh } from './waterfx.js';

// 已完成、并通过站位检查的地图（只会列 yuanming）
export const SCENERY_MAPS = ['yuanming'];

// ---------- 光照预设（只放本文件用到的）----------
export const LIGHTS = {
  autumn_dusk: { sun: { dir: [-0.72, 0.36, 0.6], color: '#ffb27a', intensity: 2.3 }, sky: { top: '#6d78b8', bottom: '#ffb98a', fog: [30, 74], fogColor: '#e9b394' }, hemi: { sky: '#d4c2e6', ground: '#b08a74', intensity: 1.05 }, exposure: 1.08 },
  night: { sun: { dir: [-0.3, 0.8, 0.5], color: '#9fb4ff', intensity: 0.55 }, sky: { top: '#0e1630', bottom: '#2b2f55', fog: [26, 70], fogColor: '#1b2140' }, hemi: { sky: '#7d8fc9', ground: '#3a3550', intensity: 0.55 }, exposure: 0.98 },
};

function mapInfo(id) {
  const m = MAPS[id];
  if (!m) throw new Error(`scenery: 未知地图 ${id}`);
  const [x0, x1, z0, z1] = m.bounds;
  return { m, bounds: { x0, x1, z0, z1 }, light: LIGHTS[m.light] || LIGHTS.autumn_dusk };
}

export async function buildMap(T, id, ctx = {}) {
  const info = mapInfo(id);
  ctx = { quality: 'high', night: false, ...ctx };
  let mb;
  if (BUILDERS[id]) {
    const B = new Builder(T, ctx, info, id);
    BUILDERS[id](B);
    mb = assemble(B);
    mb.blooms = B.blooms;
    mb.perches = B.perches || null;
    mb.puddles = B.lakeRefl || null; // the lake mirrors the world on high quality
    // 个别 fadeable 的触发盒要收窄（例：机房只在人走进屋里时才淡，站门口不淡）
    if (B.fadeClip) for (const f of mb.fadeables) if (f.box && B.fadeClip[f.name]) B.fadeClip[f.name](f.box);
  } else mb = placeholder(T, id, ctx, info);
  if (ctx.night) mb.setNight(true);
  return mb;
}

// 收尾：统一补全契约字段
function finish(T, id, info, o) {
  const { bounds, light } = info;
  const root = o.root;
  root.name = `map:${id}`;
  return {
    id, root, bounds,
    blocked: o.blocked,
    heightAt: o.heightAt || (() => 0),
    margin: 0.28,
    fadeables: o.fadeables || [],
    water: o.water || [],
    waterMap: o.waterMap || (() => null),
    lanterns: o.lanterns || [],
    places: o.places || [],
    sun: light.sun, sky: light.sky, hemi: light.hemi, exposure: light.exposure, night: LIGHTS.night,
    update: o.update || (() => {}),
    setNight: o.setNight || (() => {}),
    setState: o.setState || (() => {}),
    dispose() {
      if (o.dispose) o.dispose();
      root.traverse(ob => {
        if (ob.geometry && !ob.geometry.userData.shared) ob.geometry.dispose();
        const ms = ob.material ? (Array.isArray(ob.material) ? ob.material : [ob.material]) : [];
        for (const mm of ms) {
          if (mm.userData.shared) continue;
          for (const k of ['map', 'emissiveMap']) if (mm[k] && !mm[k].userData.shared) mm[k].dispose();
          mm.dispose();
        }
      });
      root.removeFromParent();
    },
  };
}

// ---------- 占位：带名字的平地（bounds 正确，只挡边界）----------
function placeholder(T, id, ctx, info) {
  const { m, bounds: b } = info;
  const root = new T.Group();
  const w = b.x1 - b.x0, d = b.z1 - b.z0, cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
  const cv = document.createElement('canvas');
  cv.width = 1024; cv.height = Math.round(1024 * d / w);
  const g = cv.getContext('2d');
  g.fillStyle = '#d8c9a6'; g.fillRect(0, 0, cv.width, cv.height);
  g.strokeStyle = 'rgba(100,70,38,0.18)'; g.lineWidth = 2;
  const ppu = cv.width / w;
  for (let x = 0; x <= w; x++) { g.beginPath(); g.moveTo(x * ppu, 0); g.lineTo(x * ppu, cv.height); g.stroke(); }
  for (let z = 0; z <= d; z++) { g.beginPath(); g.moveTo(0, z * ppu); g.lineTo(cv.width, z * ppu); g.stroke(); }
  g.fillStyle = 'rgba(90,40,30,0.55)'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `${Math.round(ppu * 2)}px "Ma Shan Zheng", "STKaiti", "KaiTi", serif`;
  g.fillText(m.n, cv.width / 2, cv.height / 2);
  const tex = new T.CanvasTexture(cv);
  tex.colorSpace = T.SRGBColorSpace;
  const ground = new T.Mesh(new T.PlaneGeometry(w, d), new T.MeshStandardMaterial({ map: tex, roughness: 0.9 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(cx, 0, cz);
  ground.receiveShadow = true;
  const slab = new T.Mesh(new T.BoxGeometry(w + 0.6, 0.8, d + 0.6), new T.MeshStandardMaterial({ color: '#b49b74', roughness: 0.95 }));
  slab.position.set(cx, -0.401, cz);
  slab.receiveShadow = true;
  root.add(ground, slab);
  const blocked = (x, z) => x < b.x0 || x > b.x1 || z < b.z0 || z > b.z1;
  return finish(T, id, info, { root, blocked });
}

// ======================================================================

// ======================================================================
// 通用搭建工具
// ======================================================================
const KITS = new WeakMap();
function kitOf(T, low) {
  let byQ = KITS.get(T);
  if (!byQ) KITS.set(T, (byQ = {}));
  const k = low ? 'low' : 'high';
  return byQ[k] || (byQ[k] = makeKit(T, low));
}
function rng(seed) { let s = (seed >>> 0) % 2147483647 || 1; return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646; }
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const RS = Math.SQRT1_2;
// 可平铺的值噪声（周期 P 格）
function noiseFn(seed, P) {
  const r = rng(seed), g = new Float32Array(P * P);
  for (let i = 0; i < P * P; i++) g[i] = r();
  const at = (x, y) => g[(((y % P) + P) % P) * P + (((x % P) + P) % P)];
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    let fx = x - xi, fy = y - yi;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
}
function fbm(n, x, y, oct = 4) { let s = 0, a = 0.5, f = 1, t = 0; for (let i = 0; i < oct; i++) { s += a * n(x * f, y * f); t += a; a *= 0.5; f *= 2; } return s / t; }

function makeKit(T, low) {
  const K = { T, low };
  const shared = o => { o.userData.shared = true; return o; };
  const cvs = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h || w; return c; };
  const tex = (cv, srgb = true, rep = true) => {
    const t = new T.CanvasTexture(cv);
    if (srgb) t.colorSpace = T.SRGBColorSpace;
    if (rep) t.wrapS = t.wrapT = T.RepeatWrapping;
    t.anisotropy = low ? 2 : 8;
    return shared(t);
  };
  K.cvs = cvs; K.tex = tex;
  // 灰度高度场 → 法线贴图（OpenGL 约定，画布 y 向下 = v 减小）
  const normalTex = (N, H, s) => {
    const cv = cvs(N), g = cv.getContext('2d'), img = g.createImageData(N, N), d = img.data;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const hx = H[y * N + ((x + 1) % N)] - H[y * N + ((x - 1 + N) % N)];
      const hy = H[((y - 1 + N) % N) * N + x] - H[((y + 1) % N) * N + x];
      let nx = -hx * s, ny = -hy * s, nz = 1;
      const l = Math.hypot(nx, ny, nz);
      const i = (y * N + x) * 4;
      d[i] = (nx / l * 0.5 + 0.5) * 255; d[i + 1] = (ny / l * 0.5 + 0.5) * 255; d[i + 2] = (nz / l * 0.5 + 0.5) * 255; d[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    return tex(cv, false);
  };
  const grayTex = (N, f) => {
    const cv = cvs(N), g = cv.getContext('2d'), img = g.createImageData(N, N), d = img.data;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const c = f(x, y), i = (y * N + x) * 4;
      if (Array.isArray(c)) { d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; } else { d[i] = d[i + 1] = d[i + 2] = c; }
      d[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    return tex(cv);
  };

  // ---- 琉璃瓦：4 垄筒瓦 × 4 层，一垄 64 像素；高度场做法线 ----
  {
    const N = 256, H = new Float32Array(N * N), r = rng(7);
    const tint = []; for (let i = 0; i < 16; i++) tint.push(0.93 + r() * 0.1);
    K.tile = grayTex(N, (x, y) => {
      const u = (x % 64) / 64, row = Math.floor(y / 64), v = (y % 64) / 64, du = Math.abs(u - 0.5);
      let h, a;
      if (du < 0.29) { const s = du / 0.29, c = Math.sqrt(1 - s * s); h = 0.25 + 0.75 * c; a = 0.78 + 0.27 * c; }
      else { const s = (du - 0.29) / 0.21; h = 0.12 - 0.1 * Math.sin(s * Math.PI * 0.5); a = 0.56 + 0.08 * s; }
      h += 0.22 * v; a *= 0.86 + 0.14 * v;          // 每片瓦下端压在下一片上：越往下越厚
      if (v > 0.94) { h -= 0.25; a *= 0.7; }        // 瓦层交接的暗缝
      a *= tint[(Math.floor(x / 64) + row * 4) % 16];
      H[y * N + x] = h;
      return Math.min(255, a * 232);
    });
    K.tileN = normalTex(N, H, 2.2);
  }
  // ---- 檐口：上半瓦当滴水（随瓦色），下半飞椽/檐椽头（彩画色，不染色）----
  {
    const cv = cvs(256, 128), g = cv.getContext('2d');
    g.fillStyle = '#3a2a22'; g.fillRect(0, 0, 256, 64);
    for (let i = 0; i < 4; i++) {
      const cx = i * 64 + 32;
      g.fillStyle = '#d9d2c4'; g.beginPath(); g.moveTo(cx - 32, 40); g.lineTo(cx + 32, 40); g.lineTo(cx + 32, 50); g.lineTo(cx, 64); g.lineTo(cx - 32, 50); g.fill(); // 滴水
      g.fillStyle = '#f4efe4'; g.beginPath(); g.arc(cx, 26, 19, 0, Math.PI * 2); g.fill();              // 瓦当
      g.strokeStyle = '#9b9284'; g.lineWidth = 3; g.beginPath(); g.arc(cx, 26, 14, 0, Math.PI * 2); g.stroke();
      g.fillStyle = '#b9b0a0'; g.beginPath(); g.arc(cx, 26, 5, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = '#5b1d17'; g.fillRect(0, 64, 256, 64);
    for (let i = 0; i < 8; i++) {
      const cx = i * 32 + 16;
      g.fillStyle = '#2f7d5b'; g.fillRect(cx - 11, 67, 22, 22);       // 飞椽头：绿底金万字
      g.strokeStyle = '#e9c35a'; g.lineWidth = 2.5; g.strokeRect(cx - 7, 71, 14, 14);
      g.beginPath(); g.moveTo(cx, 71); g.lineTo(cx, 85); g.moveTo(cx - 7, 78); g.lineTo(cx + 7, 78); g.stroke();
      g.fillStyle = '#2b5c8c'; g.beginPath(); g.arc(cx, 108, 12, 0, Math.PI * 2); g.fill(); // 檐椽头：青底白圈
      g.strokeStyle = '#eef2f4'; g.lineWidth = 2.5; g.beginPath(); g.arc(cx, 108, 7.5, 0, Math.PI * 2); g.stroke();
      g.fillStyle = '#eef2f4'; g.beginPath(); g.arc(cx, 108, 2.6, 0, Math.PI * 2); g.fill();
    }
    K.eave = tex(cv); K.eave.wrapT = T.ClampToEdgeWrapping;
  }
  // ---- 彩画图集（512×256，自带 UV 用 uvr 取区域）：
  //   A 行(v .75–1)：青色旋子彩画；B 行(v .5–.75)：绿色旋子彩画；C 行(v .25–.5)：苏式包袱；D 行(v 0–.25)：左白块 / 朱红块 / 金块 / 青块
  {
    const cv = cvs(512, 256), g = cv.getContext('2d');
    const beam = (y0, h, main, alt) => {
      g.fillStyle = main; g.fillRect(0, y0, 512, h);
      // 箍头
      for (const x of [0, 494]) { g.fillStyle = alt; g.fillRect(x, y0, 18, h); g.fillStyle = '#e9c35a'; g.fillRect(x + (x ? 0 : 15), y0, 3, h); }
      // 藻头：旋子花
      for (const cx of [70, 442]) {
        for (const [dx, rr] of [[-26, 20], [0, 26], [26, 20]]) {
          g.fillStyle = alt; g.beginPath(); g.arc(cx + dx, y0 + h / 2, rr * h / 64, 0, Math.PI * 2); g.fill();
          g.strokeStyle = '#f1efe6'; g.lineWidth = 2; g.stroke();
          g.fillStyle = '#e9c35a'; g.beginPath(); g.arc(cx + dx, y0 + h / 2, rr * h / 64 * 0.3, 0, Math.PI * 2); g.fill();
        }
      }
      // 枋心：长六边形，金线勾边
      g.fillStyle = alt; g.beginPath();
      g.moveTo(118, y0 + h / 2); g.lineTo(140, y0 + 6); g.lineTo(372, y0 + 6); g.lineTo(394, y0 + h / 2); g.lineTo(372, y0 + h - 6); g.lineTo(140, y0 + h - 6); g.closePath(); g.fill();
      g.strokeStyle = '#e9c35a'; g.lineWidth = 3; g.stroke();
      g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(150, y0 + h / 2); g.lineTo(362, y0 + h / 2); g.stroke();
      g.fillStyle = '#e9c35a'; g.fillRect(0, y0, 512, 2); g.fillRect(0, y0 + h - 2, 512, 2);
    };
    beam(0, 64, '#2b5f86', '#2f8a6a');
    beam(64, 64, '#2f8a6a', '#2b5f86');
    // 苏式：两头青绿，中间白底包袱，画几笔山水花草
    g.fillStyle = '#2b5f86'; g.fillRect(0, 128, 512, 64);
    g.fillStyle = '#2f8a6a'; g.fillRect(0, 128, 60, 64); g.fillRect(452, 128, 60, 64);
    g.fillStyle = '#f3ead6'; g.beginPath(); g.ellipse(256, 128, 150, 60, 0, 0, Math.PI); g.fill();
    g.strokeStyle = '#e9c35a'; g.lineWidth = 4; g.stroke();
    for (const [x, y, c, rr] of [[200, 150, '#7aa87a', 14], [230, 146, '#5f8f6a', 18], [300, 152, '#d9849a', 8], [318, 146, '#e9a8b8', 6], [270, 160, '#8fb0c8', 10]]) { g.fillStyle = c; g.beginPath(); g.arc(x, y, rr, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = '#e9c35a'; g.fillRect(0, 128, 512, 2); g.fillRect(0, 190, 512, 2);
    // D 行：纯色块
    for (const [i, c] of [[0, '#ffffff'], [1, '#a3271c'], [2, '#e9b43c'], [3, '#2b5f86']]) { g.fillStyle = c; g.fillRect(i * 128, 192, 128, 64); }
    K.caihua = tex(cv, true, false);
  }
  // ---- 门窗图集：隔扇 | 槛窗 | 门钉大门 | 朱漆；另一张是窗纸发光遮罩 ----
  {
    const cv = cvs(512, 256), g = cv.getContext('2d'), ev = cvs(512, 256), e = ev.getContext('2d');
    e.fillStyle = '#000'; e.fillRect(0, 0, 512, 256);
    const red = '#9e2a1e', dark = '#5e1712', paper = '#f2e3bf';
    const lattice = (x0, y0, w, h) => {
      g.fillStyle = paper; g.fillRect(x0, y0, w, h);
      e.fillStyle = '#ffd9a0'; e.fillRect(x0, y0, w, h);
      g.strokeStyle = dark; g.lineWidth = 3; e.strokeStyle = '#000'; e.lineWidth = 3;
      for (const c of [g, e]) {
        c.save(); c.beginPath(); c.rect(x0, y0, w, h); c.clip(); c.beginPath();
        for (let k = -h; k < w + h; k += 14) { c.moveTo(x0 + k, y0); c.lineTo(x0 + k + h * 0.58, y0 + h); c.moveTo(x0 + k, y0); c.lineTo(x0 + k - h * 0.58, y0 + h); }
        for (let y = y0 + 12; y < y0 + h; y += 24) { c.moveTo(x0, y); c.lineTo(x0 + w, y); }
        c.stroke(); c.restore();
      }
    };
    // 隔扇：格心 + 绦环板 + 裙板
    g.fillStyle = red; g.fillRect(0, 0, 128, 256);
    lattice(12, 12, 104, 136);
    g.fillStyle = dark; g.fillRect(12, 156, 104, 14);
    g.fillStyle = '#c9963a'; g.fillRect(24, 159, 80, 8);
    g.fillStyle = '#8a2219'; g.fillRect(14, 178, 100, 64);
    g.strokeStyle = '#d7a640'; g.lineWidth = 3; g.strokeRect(24, 186, 80, 48);
    g.beginPath(); g.ellipse(64, 210, 22, 14, 0, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = '#3b0f0b'; g.lineWidth = 4; g.strokeRect(2, 2, 124, 252);
    // 槛窗
    g.fillStyle = red; g.fillRect(128, 0, 128, 256);
    lattice(140, 12, 104, 232);
    g.strokeStyle = '#3b0f0b'; g.lineWidth = 4; g.strokeRect(130, 2, 124, 252);
    // 门钉大门
    g.fillStyle = '#a32a1d'; g.fillRect(256, 0, 128, 256);
    for (let j = 0; j < 7; j++) for (let i = 0; i < 5; i++) {
      const cx = 256 + 18 + i * 23, cy = 22 + j * 33;
      const gr = g.createRadialGradient(cx - 2, cy - 2, 1, cx, cy, 8);
      gr.addColorStop(0, '#fff1b0'); gr.addColorStop(0.5, '#e2b03c'); gr.addColorStop(1, '#7a5214');
      g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, 7.5, 0, Math.PI * 2); g.fill();
    }
    g.strokeStyle = '#d9a83a'; g.lineWidth = 3; g.beginPath(); g.arc(256 + 118, 140, 12, 0, Math.PI * 2); g.stroke();
    g.fillStyle = '#4a1410'; g.fillRect(256 + 124, 0, 4, 256);
    // 朱漆、白
    g.fillStyle = red; g.fillRect(384, 0, 128, 128);
    g.fillStyle = '#ffffff'; g.fillRect(384, 128, 128, 128);
    K.door = tex(cv, true, false);
    K.doorE = tex(ev, true, false);
  }
  // ---- 红墙：斑驳灰泥 ----
  {
    const n = noiseFn(11, 16), n2 = noiseFn(12, 64);
    K.plaster = grayTex(256, (x, y) => {
      const a = fbm(n, x / 16, y / 16, 4), b = n2(x / 4, y / 4);
      let v = 0.86 + 0.12 * a + 0.05 * b;
      if (a > 0.66) v += 0.06;
      return Math.min(255, v * 238);
    });
  }
  // ---- 汉白玉：淡纹 + 石缝 ----
  {
    const n = noiseFn(21, 16), r = rng(23), tint = []; for (let i = 0; i < 16; i++) tint.push(0.955 + r() * 0.06);
    K.marble = grayTex(256, (x, y) => {
      const w = fbm(n, x / 32, y / 32, 4);
      let v = (0.92 + 0.05 * Math.sin((x + y) / 18 + w * 9) * w) * tint[(x >> 6) + (y >> 6) * 4];
      v -= 0.035 * fbm(n, x / 6, y / 6, 2);
      const sx = x % 64, sy = y % 64;
      if (sx < 2 || sy < 2) v -= 0.2; else if (sx < 4 || sy < 4) v += 0.03;
      return Math.max(0, Math.min(255, v * 246));
    });
  }
  // ---- 城砖（灰）：错缝砖 + 灰缝 ----
  {
    const r = rng(31), tint = []; for (let i = 0; i < 128; i++) tint.push(0.84 + r() * 0.2);
    const n = noiseFn(32, 32);
    K.brick = grayTex(256, (x, y) => {
      const row = Math.floor(y / 32), off = (row & 1) * 32, col = Math.floor((x + off) / 64) % 4;
      const bx = (x + off) % 64, by = y % 32;
      if (bx < 3 || by < 3) return 200;
      return Math.min(255, tint[(row * 4 + col) % 128] * (0.92 + 0.08 * n(x / 8, y / 8)) * 220);
    });
  }
  // ---- 假山石：噪声 + 裂纹 ----
  {
    const n = noiseFn(41, 16);
    K.stone = grayTex(128, (x, y) => {
      const a = fbm(n, x / 16, y / 16, 5), c = Math.abs(Math.sin((x * 0.7 + y * 0.3) / 9 + a * 6));
      return Math.min(255, (0.72 + 0.3 * a - (c < 0.08 ? 0.2 : 0)) * 240);
    });
  }
  // ---- 树皮：竖纹 ----
  {
    const n = noiseFn(51, 16);
    K.bark = grayTex(128, (x, y) => Math.min(255, (0.62 + 0.38 * fbm(n, x / 5, y / 28, 4)) * 230));
  }
  // ---- 木器：顺纹 ----
  {
    const n = noiseFn(55, 16);
    K.wood = grayTex(128, (x, y) => Math.min(255, (0.8 + 0.2 * Math.sin(y / 3 + fbm(n, x / 16, y / 16, 3) * 8)) * 235));
  }
  // ---- 树叶团：一簇簇小叶的明暗与法线 ----
  {
    const N = 128, H = new Float32Array(N * N), r = rng(61);
    const blobs = []; for (let i = 0; i < 90; i++) blobs.push([r() * N, r() * N, 5 + r() * 7]);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      let h = 0;
      for (const [bx, by, br] of blobs) {
        let dx = Math.abs(x - bx), dy = Math.abs(y - by);
        dx = Math.min(dx, N - dx); dy = Math.min(dy, N - dy);
        const d = (dx * dx + dy * dy) / (br * br);
        if (d < 1) h = Math.max(h, Math.sqrt(1 - d) * (0.6 + br / 25));
      }
      H[y * N + x] = h;
    }
    K.leafA = grayTex(N, (x, y) => Math.min(255, (0.55 + 0.5 * H[y * N + x]) * 235));
    K.leafN = normalTex(N, H, 3.2);
  }
  foliageKit(T, K, low, cvs, tex); // 蓬松树冠的叶片卡、花瓣卡（foliage.js）
  // ---- 水面法线：几道正弦叠加，可平铺 ----
  {
    const N = 256, H = new Float32Array(N * N), r = rng(71), waves = [];
    for (let i = 0; i < 9; i++) waves.push([1 + Math.floor(r() * 5), Math.floor(r() * 7) - 3, r() * 6.28, 0.3 + r() * 0.7]);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      let h = 0;
      for (const [kx, ky, ph, a] of waves) h += a * Math.sin(((kx * x + ky * y) / N) * Math.PI * 2 + ph);
      H[y * N + x] = h * 0.25;
    }
    K.waterN = normalTex(N, H, 1.6);
  }
  // ---- 光点贴图：光晕、花瓣、烟、雪 ----
  const sprite = (draw, n = 64) => { const cv = cvs(n), g = cv.getContext('2d'); draw(g, n); const t = tex(cv, true, false); return t; };
  K.halo = sprite((g, n) => { const gr = g.createRadialGradient(n / 2, n / 2, 1, n / 2, n / 2, n / 2); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, n, n); });
  K.petal = sprite((g, n) => { g.fillStyle = '#fff'; g.beginPath(); g.ellipse(n / 2, n / 2, n * 0.42, n * 0.24, 0.6, 0, Math.PI * 2); g.fill(); });
  K.leafSp = sprite((g, n) => { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(n / 2, n * 0.92); g.quadraticCurveTo(n * 0.02, n * 0.3, n * 0.3, n * 0.12); g.quadraticCurveTo(n / 2, n * 0.3, n * 0.7, n * 0.12); g.quadraticCurveTo(n * 0.98, n * 0.3, n / 2, n * 0.92); g.fill(); });
  K.puff = sprite((g, n) => { const gr = g.createRadialGradient(n / 2, n / 2, 1, n / 2, n / 2, n / 2); gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.55, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, n, n); });
  K.flake = sprite((g, n) => { const gr = g.createRadialGradient(n / 2, n / 2, 1, n / 2, n / 2, n * 0.4); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.6, 'rgba(255,255,255,0.7)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, n, n); }, 32);

  // ---- 共享几何 ----
  const geo = g => shared(g);
  K.BOX = geo(new T.BoxGeometry(1, 1, 1));
  K.ICO = geo(new T.IcosahedronGeometry(1, 1));   // 树冠团（80 面）
  K.ICO1 = geo(new T.IcosahedronGeometry(1, 1));
  K.ICO0 = geo(new T.IcosahedronGeometry(1, 0));   // 小花团
  K.SPH = geo(new T.SphereGeometry(1, low ? 8 : 10, low ? 6 : 7));
  K.CIRC = geo(new T.CircleGeometry(1, low ? 16 : 28).rotateX(-Math.PI / 2));
  const cyls = new Map();
  K.cyl = (rt, rb, seg = 10, open = false) => { const k = `${rt}|${rb}|${seg}|${open}`; if (!cyls.has(k)) cyls.set(k, geo(new T.CylinderGeometry(rt, rb, 1, low ? Math.max(5, Math.round(seg * 0.6)) : seg, 1, open))); return cyls.get(k); };
  K.COL = K.cyl(1, 1.04, 14);
  const cones = new Map();
  K.cone = (seg = 8) => { if (!cones.has(seg)) cones.set(seg, geo(new T.ConeGeometry(1, 1, seg))); return cones.get(seg); };
  // 楔形（雀替）
  {
    const g = new T.BufferGeometry();
    const p = [0, 0, -0.5, 1, 0, -0.5, 0, -1, -0.5, 0, 0, 0.5, 0, -1, 0.5, 1, 0, 0.5];
    const ix = [0, 2, 1, 3, 5, 4, 0, 1, 5, 0, 5, 3, 0, 3, 4, 0, 4, 2, 2, 4, 5, 2, 5, 1];
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    g.setIndex(ix);
    K.WEDGE = geo(g.toNonIndexed());
    K.WEDGE.computeVertexNormals();
  }
  K.TORUS = geo(new T.TorusGeometry(1, 0.28, 6, 12, Math.PI * 1.25));
  // 非索引版本与包围盒缓存（合并用）
  const ni = new WeakMap(), bbs = new WeakMap();
  K.nonIdx = g => {
    let o = ni.get(g);
    if (!o) {
      o = g.index ? g.toNonIndexed() : g;
      if (!o.attributes.normal) o.computeVertexNormals();
      ni.set(g, o);
    }
    return o;
  };
  K.bbox = g => { let b = bbs.get(g); if (!b) { g.computeBoundingBox(); b = g.boundingBox; bbs.set(g, b); } return b; };
  return K;
}

// ---------- 材质模板 ----------
// r 粗糙度、m 金属度、cc 清漆、map/nmap/emap 贴图名、uvs 盒投影每多少米一张、own 用自带 UV、
// ao 按离地高度压暗脚部、wind 树叶风动、glow 发光色（夜里 nightI）
const MS = {
  matte: { r: 0.82, ao: 1 },
  wall: { r: 0.93, map: 'plaster', uvs: 2.4, ao: 1 },
  brick: { r: 0.9, map: 'brick', uvs: 1.0, ao: 1 },
  marble: { r: 0.52, map: 'marble', uvs: 2.6, ao: 1 },
  stone: { r: 0.86, map: 'stone', uvs: 1.3, ao: 1 },
  lacquer: { r: 0.38, cc: 0.6, ao: 1 },
  paint: { r: 0.6, map: 'caihua', own: 1, uvf: [0.125, 0.125] },
  tile: { r: 0.32, map: 'tile', nmap: 'tileN', own: 1, ns: 0.9, uvf: [0.125, 0.5] },
  eave: { r: 0.45, map: 'eave', own: 1 },
  door: { r: 0.46, cc: 0.35, map: 'door', emap: 'doorE', own: 1, uvf: [0.875, 0.25], glow: '#ffb468', dayI: 0, nightI: 2.2 },
  gold: { r: 0.3, m: 0.85 },
  bronze: { r: 0.38, m: 0.86 },
  wood: { r: 0.62, map: 'wood', uvs: 0.45 },
  bark: { r: 0.94, map: 'bark', uvs: 0.7 },
  leaf: { r: 0.78, map: 'leafA', nmap: 'leafN', uvs: 0.5, wind: 1, ns: 0.8 },
  cloth: { r: 0.85 },
  lamp: { r: 0.5, glow: '#ff7430', dayI: 0.22, nightI: 2.8 },
  snow: { r: 0.88 },
  iron: { r: 0.5, m: 0.62, ao: 1 },
  // C 线：镂空花墙（alpha 挖孔、双面）、西洋窗（自带 UV、玻璃夜里发光）
  fwall: { r: 0.88, map: 'fwall', gen: 'fwall', uvs: 2.0, at: 0.32, ds: 1, ao: 1 },
  xwin: { r: 0.34, map: 'xwin', gen: 'xwin', emap: 'xwinE', own: 1, at: 0.5, glow: '#ffbb73', dayI: 0, nightI: 1.7 },
};
Object.assign(MS, FOLIAGE_MS, GRASS_MS);

// 每张图可以覆盖材质的发光强度：B.dayGlow / B.nightGlow = { lamp: 1.1, ... }
const glowDay = (B, k) => (B.dayGlow && B.dayGlow[k] != null ? B.dayGlow[k] : (MS[k] && MS[k].dayI) || 0);
const glowNight = (B, k) => (B.nightGlow && B.nightGlow[k] != null ? B.nightGlow[k] : (MS[k] && MS[k].nightI) || 0);

// ======================================================================
// 搭建器：零件按「组 × 材质」收集，最后合并成少量网格；同时记录寻路、站立高度、灯、水
// ======================================================================
const MARGIN = 0.28;
class Builder {
  constructor(T, ctx, info, id) {
    this.T = T; this.ctx = ctx; this.info = info; this.id = id;
    this.low = ctx.quality === 'low';
    this.K = kitOf(T, this.low);
    this.M = new T.Matrix4(); this.stack = [];
    this.groups = []; this.cur = this.newGroup('static', false);
    this.hard = []; this.soft = []; this.carve = []; this.heights = [];
    this.lanterns = []; this.water = []; this.updaters = []; this.nightFns = []; this.stateFns = {}; this.disposers = [];
    this.base = 0; this.nocast = false; this.places = []; this.blooms = [];
    this.rnd = rng(9001);
    this.uTime = { value: 0 };
    this.root = new T.Group();
    this._m = new T.Matrix4(); this._q = new T.Quaternion(); this._e = new T.Euler(); this._v = new T.Vector3(); this._s = new T.Vector3();
    this.glowMats = [];
  }
  newGroup(name, fade) { const g = { name, fade, buckets: new Map(), extra: [] }; this.groups.push(g); return g; }
  // 在一个新组里搭东西；fade = true 时它会进 fadeables
  group(name, fn, fade = true, min) { const prev = this.cur; const g = this.newGroup(name, fade); if (min != null) g.min = min; this.cur = g; fn(); this.cur = prev; return g; }
  // a free-standing tree: shared 'trees' fade group with one box per tree (same as scenery.js)
  tree(fn) {
    if (this.cur !== this.groups[0]) return fn();
    let g = this._trees;
    if (!g) { g = this._trees = this.newGroup('trees', true); g.boxes = []; }
    const before = new Map();
    for (const [k, a] of g.buckets) before.set(k, a.length);
    const prev = this.cur; this.cur = g;
    let out;
    try { out = fn(); } finally { this.cur = prev; }
    const T = this.T, box = new T.Box3(), bb = new T.Box3();
    for (const [k, a] of g.buckets) for (let i = before.get(k) || 0; i < a.length; i++) {
      const p = a[i];
      if (!p.g.boundingBox) p.g.computeBoundingBox();
      bb.copy(p.g.boundingBox).applyMatrix4(p.m); box.union(bb);
    }
    if (!box.isEmpty()) g.boxes.push(box);
    return out;
  }
  // 局部坐标：(x, y, z) 平移 + 绕 y 旋转 ry
  at(x, y, z, ry, fn) {
    this.stack.push(this.M.clone());
    const m = new this.T.Matrix4().makeRotationY(ry || 0); m.setPosition(x, y, z);
    this.M.multiply(m);
    fn();
    this.M = this.stack.pop();
  }
  // 局部点 → 世界 (x, z)
  w(x, z, y = 0) { const v = this._v.set(x, y, z).applyMatrix4(this.M); return [v.x, v.z, v.y]; }
  // 记下一处花（世界坐标）给蝴蝶找：r 花丛半径，h 花的高度（落脚处），h < 0 只在旁边绕、不落
  bloom(x, z, r = 0.4, h = 0.4) { const [wx, wz] = this.w(x, z); this.blooms.push(wx, wz, r, h); }
  // a spot where a dragonfly can settle (a lotus flower or leaf, a reed head): world x, y, z
  perch(x, y, z) { const v = this._v.set(x, y, z).applyMatrix4(this.M); (this.perches || (this.perches = [])).push(v.x, v.y, v.z); }
  mat4(x, y, z, sx, sy, sz, rx, ry, rz) { return new this.T.Matrix4().compose(this._v.set(x, y, z), this._q.setFromEuler(this._e.set(rx, ry, rz)), this._s.set(sx, sy, sz)); }
  // 放一个零件：材质桶、几何、颜色、位置、缩放、旋转、选项（uvm/uvr/vy/w/wy/base/ao）
  p(mk, geo, col, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0, o) {
    return this.pm(mk, geo, col, this.mat4(x, y, z, sx, sy, sz, rx, ry, rz), o);
  }
  pm(mk, geo, col, m, o) {
    const part = { g: geo, c: col, m: new this.T.Matrix4().multiplyMatrices(this.M, m), base: this.base };
    if (o) Object.assign(part, o);
    const key = this.nocast || (o && o.cs === false) ? mk + '~' : mk;
    let b = this.cur.buckets.get(key);
    if (!b) this.cur.buckets.set(key, (b = []));
    b.push(part);
    return part;
  }
  // 方梁：从 a 到 b（局部坐标），截面 t×t2
  beam(mk, a, b, t, col, t2 = t, o) {
    const T = this.T, d = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), len = d.length();
    if (len < 1e-5) return;
    d.divideScalar(len);
    const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d);
    const m = new T.Matrix4().compose(new T.Vector3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), q, new T.Vector3(t, len + t * 0.3, t2));
    this.pm(mk, this.K.BOX, col, m, o);
  }
  // ---- 寻路：形状都按世界坐标存，默认外扩 MARGIN ----
  _shape(list, s) { list.push(s); return s; }
  _rectShape(x0, z0, x1, z1, m) {
    const c = [this.w(x0, z0), this.w(x1, z0), this.w(x1, z1), this.w(x0, z1)];
    const xs = c.map(p => p[0]), zs = c.map(p => p[1]);
    const ax = Math.abs(c[0][1] - c[1][1]) < 1e-6 || Math.abs(c[0][0] - c[1][0]) < 1e-6;
    if (ax) {
      const X0 = Math.min(...xs) - m, X1 = Math.max(...xs) + m, Z0 = Math.min(...zs) - m, Z1 = Math.max(...zs) + m;
      return { bb: [X0, Z0, X1, Z1], t: (x, z) => x > X0 && x < X1 && z > Z0 && z < Z1 };
    }
    return polyShape(c.map(p => [p[0], p[1]]), m);
  }
  block(x0, z0, x1, z1, m = MARGIN) { return this._shape(this.hard, this._rectShape(Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1), m)); }
  blockSoft(x0, z0, x1, z1, m = MARGIN) { return this._shape(this.soft, this._rectShape(Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1), m)); }
  carveRect(x0, z0, x1, z1, m = -MARGIN) { return this._shape(this.carve, this._rectShape(Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1), m)); }
  circ(x, z, r, m = MARGIN, list = this.hard) { const [X, Z] = this.w(x, z), R = r + m; return this._shape(list, { bb: [X - R, Z - R, X + R, Z + R], t: (a, b) => (a - X) ** 2 + (b - Z) ** 2 < R * R }); }
  ell(x, z, a, b, m = MARGIN, list = this.soft) { const [X, Z] = this.w(x, z), A = a + m, B = b + m; return this._shape(list, { bb: [X - A, Z - B, X + A, Z + B], t: (p, q) => ((p - X) / A) ** 2 + ((q - Z) / B) ** 2 < 1 }); }
  seg(ax, az, bx, bz, hw, m = MARGIN, list = this.hard) {
    const [X0, Z0] = this.w(ax, az), [X1, Z1] = this.w(bx, bz), R = hw + m;
    const dx = X1 - X0, dz = Z1 - Z0, L2 = dx * dx + dz * dz || 1e-9;
    return this._shape(list, { bb: [Math.min(X0, X1) - R, Math.min(Z0, Z1) - R, Math.max(X0, X1) + R, Math.max(Z0, Z1) + R], t: (x, z) => { const t = Math.max(0, Math.min(1, ((x - X0) * dx + (z - Z0) * dz) / L2)); return (x - X0 - dx * t) ** 2 + (z - Z0 - dz * t) ** 2 < R * R; } });
  }
  poly(pts, m = MARGIN, list = this.soft) { return this._shape(list, polyShape(pts.map(([x, z]) => this.w(x, z)), m)); }
  // 多边形以外（以及离边不到 m 的一圈）都算挡：湖心岛的水
  outside(pts, m = MARGIN, list = this.soft) {
    const sd = polySD(pts.map(([x, z]) => this.w(x, z))), b = this.info.bounds;
    return this._shape(list, { bb: [b.x0 - 2, b.z0 - 2, b.x1 + 2, b.z1 + 2], t: (x, z) => sd(x, z) < m });
  }
  // ---- 站立高度：台面（常数）、台阶（坡）----
  raise(x0, z0, x1, z1, h) {
    const a = this.w(x0, z0, h), b = this.w(x1, z1, h);
    const X0 = Math.min(a[0], b[0]), X1 = Math.max(a[0], b[0]), Z0 = Math.min(a[1], b[1]), Z1 = Math.max(a[1], b[1]), H = a[2];
    this.heights.push({ bb: [X0, Z0, X1, Z1], h: (x, z) => (x >= X0 && x <= X1 && z >= Z0 && z <= Z1 ? H : -1) });
  }
  raisePoly(pts, h) {
    const P = pts.map(([x, z]) => this.w(x, z, h)), H = P[0][2], sd = polySD(P.map(q => [q[0], q[1]]));
    const xs = P.map(q => q[0]), zs = P.map(q => q[1]);
    this.heights.push({ bb: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)], h: (x, z) => (sd(x, z) >= -1e-6 ? H : -1) });
  }
  raiseCirc(x, z, r, h) { const [X, Z, H] = this.w(x, z, h); this.heights.push({ bb: [X - r, Z - r, X + r, Z + r], h: (a, b) => ((a - X) ** 2 + (b - Z) ** 2 <= r * r ? H : -1) }); }
  // 坡：局部矩形，局部 z 从 z0（高 h0）到 z1（高 h1）
  ramp(x0, z0, x1, z1, h0, h1) {
    const inv = this.M.clone().invert(), T = this.T;
    const c = [this.w(x0, z0), this.w(x1, z1)];
    const X0 = Math.min(c[0][0], c[1][0]), X1 = Math.max(c[0][0], c[1][0]), Z0 = Math.min(c[0][1], c[1][1]), Z1 = Math.max(c[0][1], c[1][1]);
    const yb = this.w(0, 0)[2];
    const lx0 = Math.min(x0, x1), lx1 = Math.max(x0, x1), lz0 = Math.min(z0, z1), lz1 = Math.max(z0, z1);
    const v = new T.Vector3();
    this.heights.push({ bb: [X0, Z0, X1, Z1], h: (x, z) => {
      v.set(x, yb, z).applyMatrix4(inv);
      if (v.x < lx0 - 1e-6 || v.x > lx1 + 1e-6 || v.z < lz0 - 1e-6 || v.z > lz1 + 1e-6) return -1;
      const t = (v.z - z0) / (z1 - z0);
      return yb + h0 + (h1 - h0) * Math.max(0, Math.min(1, t));
    } });
  }
  lamp(x, y, z, color = '#ffb065') { const [X, Z, Y] = this.w(x, z, y); this.lanterns.push({ x: X, y: Y, z: Z, color }); }
  onUpdate(f) { this.updaters.push(f); }
  onNight(f) { this.nightFns.push(f); }
  onState(k, f) { this.stateFns[k] = f; }
  add(obj) { obj.applyMatrix4(this.M); this.cur.extra.push(obj); return obj; }
}

// 凸/凹多边形 + 外扩：点在多边形内，或离边的距离 < m
function polyShape(pts, m) {
  const xs = pts.map(p => p[0]), zs = pts.map(p => p[1]);
  const bb = [Math.min(...xs) - m, Math.min(...zs) - m, Math.max(...xs) + m, Math.max(...zs) + m];
  return { bb, t: (x, z) => {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, zi] = pts[i], [xj, zj] = pts[j];
      if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
    }
    if (inside) return m >= 0;
    if (m <= 0) return false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [ax, az] = pts[j], [bx, bz] = pts[i], dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1e-9;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
      if ((x - ax - dx * t) ** 2 + (z - az - dz * t) ** 2 < m * m) return true;
    }
    return false;
  } };
}
// 有符号距离：多边形内为正
function polySD(pts) {
  return (x, z) => {
    let inside = false, d2 = Infinity;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, zi] = pts[i], [xj, zj] = pts[j];
      if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
      const dx = xi - xj, dz = zi - zj, L2 = dx * dx + dz * dz || 1e-9;
      const t = Math.max(0, Math.min(1, ((x - xj) * dx + (z - zj) * dz) / L2));
      const ex = x - xj - dx * t, ez = z - zj - dz * t, e2 = ex * ex + ez * ez;
      if (e2 < d2) d2 = e2;
    }
    return inside ? Math.sqrt(d2) : -Math.sqrt(d2);
  };
}
// 凸多边形柱体（x-z 平面上的多边形，底 y0、顶 y1；y1 可以是逐点数组 = 斜面）
function prismGeo(T, poly, y0, y1) {
  const n = poly.length, top = Array.isArray(y1) ? y1 : poly.map(() => y1);
  let a = 0; for (let i = 0; i < n; i++) { const p = poly[i], q = poly[(i + 1) % n]; a += p[0] * q[1] - q[0] * p[1]; }
  const P = a < 0 ? poly : poly.slice().reverse(), Tp = a < 0 ? top : top.slice().reverse();
  const v = [];
  for (let i = 1; i < n - 1; i++) v.push(P[0][0], Tp[0], P[0][1], P[i][0], Tp[i], P[i][1], P[i + 1][0], Tp[i + 1], P[i + 1][1]);
  for (let i = 1; i < n - 1; i++) v.push(P[0][0], y0, P[0][1], P[i + 1][0], y0, P[i + 1][1], P[i][0], y0, P[i][1]);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, A = P[i], Bq = P[j];
    v.push(A[0], y0, A[1], Bq[0], y0, Bq[1], Bq[0], Tp[j], Bq[1], A[0], y0, A[1], Bq[0], Tp[j], Bq[1], A[0], Tp[i], A[1]);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(v, 3));
  g.computeVertexNormals();
  return g;
}
// 空间索引：2 米一格
function shapeIndex(list) {
  const S = 2, map = new Map();
  for (const s of list) {
    const [x0, z0, x1, z1] = s.bb;
    for (let j = Math.floor(z0 / S); j <= Math.floor(z1 / S); j++) for (let i = Math.floor(x0 / S); i <= Math.floor(x1 / S); i++) {
      const k = i * 4096 + j;
      let a = map.get(k);
      if (!a) map.set(k, (a = []));
      a.push(s);
    }
  }
  return (x, z) => { const a = map.get(Math.floor(x / S) * 4096 + Math.floor(z / S)); if (!a) return false; for (const s of a) if (s.t(x, z)) return true; return false; };
}

// ---------- 合并：零件 → 一个网格（位置/法线/顶点色/UV/风权重）----------
function mergeParts(T, K, parts, spec) {
  let n = 0;
  for (const p of parts) n += K.nonIdx(p.g).attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
  const needUV = !!(spec.map || spec.nmap), uv = needUV ? new Float32Array(n * 2) : null;
  const wind = spec.wind ? new Float32Array(n) : null;
  const nm = new T.Matrix3(), c = new T.Color();
  const us = 1 / (spec.uvs || 1);
  let o = 0;
  for (const p of parts) {
    const g = K.nonIdx(p.g), P = g.attributes.position.array, N = g.attributes.normal.array;
    const U = g.attributes.uv ? g.attributes.uv.array : null, VC = g.attributes.color ? g.attributes.color.array : null;
    const e = p.m.elements;
    nm.getNormalMatrix(p.m);
    const ne = nm.elements, cnt = g.attributes.position.count, bb = (p.vy || p.w) ? K.bbox(p.g) : null;
    c.set(p.c);
    const base = p.base || 0, ao = spec.ao && p.ao !== false;
    for (let i = 0; i < cnt; i++) {
      const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], j = (o + i) * 3;
      const wy = e[1] * x + e[5] * y + e[9] * z + e[13];
      pos[j] = e[0] * x + e[4] * y + e[8] * z + e[12]; pos[j + 1] = wy; pos[j + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
      const nx = N[i * 3], ny = N[i * 3 + 1], nz = N[i * 3 + 2];
      const tx = ne[0] * nx + ne[3] * ny + ne[6] * nz, ty = ne[1] * nx + ne[4] * ny + ne[7] * nz, tz = ne[2] * nx + ne[5] * ny + ne[8] * nz;
      const l = Math.hypot(tx, ty, tz) || 1;
      nor[j] = tx / l; nor[j + 1] = ty / l; nor[j + 2] = tz / l;
      let k = 1, ty01 = 0;
      if (bb) ty01 = (y - bb.min.y) / (bb.max.y - bb.min.y || 1);
      if (p.vy) k *= p.vy[0] + (p.vy[1] - p.vy[0]) * ty01;
      if (ao) k *= 0.58 + 0.42 * smooth(0, 0.7, wy - base);
      if (VC) { col[j] = c.r * k * VC[i * 3]; col[j + 1] = c.g * k * VC[i * 3 + 1]; col[j + 2] = c.b * k * VC[i * 3 + 2]; }
      else { col[j] = c.r * k; col[j + 1] = c.g * k; col[j + 2] = c.b * k; }
      if (wind) wind[o + i] = (p.w || 0) * (p.wy === -1 ? 1 - ty01 : p.wy === 1 ? ty01 : 1);
    }
    if (uv) {
      if ((p.uvm === 'own' || (spec.own && p.uvm !== 'box' && p.uvm !== 'flat')) && U) {
        const r = p.uvr;
        for (let i = 0; i < cnt; i++) {
          let a = U[i * 2], b = U[i * 2 + 1];
          if (r) { a = r[0] + a * (r[2] - r[0]); b = r[1] + b * (r[3] - r[1]); }
          uv[(o + i) * 2] = a; uv[(o + i) * 2 + 1] = b;
        }
      } else if (p.uvm === 'flat' || spec.own) {
        const f = p.uvf || spec.uvf || [0.5, 0.5];
        for (let i = 0; i < cnt; i++) { uv[(o + i) * 2] = f[0]; uv[(o + i) * 2 + 1] = f[1]; }
      } else {
        // 盒投影：按三角面的朝向选平面，世界坐标 / uvs
        const s = us * (p.uvk || 1);
        for (let t = 0; t + 2 < cnt; t += 3) {
          const j0 = (o + t) * 3, j1 = j0 + 3, j2 = j0 + 6;
          const ax = pos[j1] - pos[j0], ay = pos[j1 + 1] - pos[j0 + 1], az = pos[j1 + 2] - pos[j0 + 2];
          const bx = pos[j2] - pos[j0], by = pos[j2 + 1] - pos[j0 + 1], bz = pos[j2 + 2] - pos[j0 + 2];
          const fx = Math.abs(ay * bz - az * by), fy = Math.abs(az * bx - ax * bz), fz = Math.abs(ax * by - ay * bx);
          for (let q = 0; q < 3; q++) {
            const jj = j0 + q * 3, ui = (o + t + q) * 2;
            if (fy >= fx && fy >= fz) { uv[ui] = pos[jj] * s; uv[ui + 1] = pos[jj + 2] * s; }
            else if (fx >= fz) { uv[ui] = pos[jj + 2] * s; uv[ui + 1] = pos[jj + 1] * s; }
            else { uv[ui] = pos[jj] * s; uv[ui + 1] = pos[jj + 1] * s; }
          }
        }
      }
    }
    o += cnt;
  }
  const out = new T.BufferGeometry();
  out.setAttribute('position', new T.BufferAttribute(pos, 3));
  out.setAttribute('normal', new T.BufferAttribute(nor, 3));
  out.setAttribute('color', new T.BufferAttribute(col, 3));
  if (uv) out.setAttribute('uv', new T.BufferAttribute(uv, 2));
  if (wind) out.setAttribute('wind', new T.BufferAttribute(wind, 1));
  out.computeBoundingSphere();
  out.computeBoundingBox();
  if (spec.bill) { const cc = mergeCorners(T, parts, K, n); out.setAttribute('corner', cc.attr); out.boundingSphere.radius += cc.pad; out.boundingBox.expandByScalar(cc.pad); }
  return out;
}

// ---------- 材质实例 ----------
function makeMat(B, key) {
  const T = B.T, K = B.K, s = MS[key] || MS.matte;
  if (s.gen && !K[s.map]) TEXGEN[s.gen](K);
  const o = { vertexColors: true, roughness: s.r, metalness: s.m || 0 };
  if (s.at) o.alphaTest = s.at;
  if (s.ds) o.side = T.DoubleSide;
  if (s.map) o.map = K[s.map];
  if (s.nmap) { o.normalMap = K[s.nmap]; o.normalScale = new T.Vector2(s.ns || 1, s.ns || 1); }
  if (s.glow) { o.emissive = new T.Color(s.glow); o.emissiveIntensity = glowDay(B, key); if (s.emap) o.emissiveMap = K[s.emap]; }
  const phys = s.cc && !B.low;
  const m = phys ? new T.MeshPhysicalMaterial({ ...o, clearcoat: s.cc, clearcoatRoughness: 0.22 }) : new T.MeshStandardMaterial(o);
  m.userData.key = key;
  if (s.bill) billify(m, B.uTime, false, K.leafGlow);
  else if (s.wind) windify(B, m);
  if (s.glow) B.glowMats.push(m);
  return m;
}
function windify(B, m) {
  const u = B.uTime;
  m.onBeforeCompile = sh => {
    sh.uniforms.uTime = u;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float wind;\nuniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float ph = position.x * 0.8 + position.z * 0.6;
        transformed.x += wind * (sin(uTime * 1.6 + ph) * 0.045 + sin(uTime * 3.3 + ph * 1.7) * 0.015);
        transformed.z += wind * (cos(uTime * 1.25 + ph * 1.2) * 0.035);
        transformed.y += wind * sin(uTime * 2.1 + ph) * 0.01;`);
  };
  m.customProgramCacheKey = () => 'scenery-wind';
}
function cloneMat(B, m) {
  const c = m.clone();
  c.userData = { ...m.userData };
  const sp = MS[m.userData.key];
  if (sp && sp.bill) billify(c, B.uTime, false, B.K.leafGlow);
  else if (sp && sp.wind) windify(B, c);
  if (MS[m.userData.key] && MS[m.userData.key].glow) B.glowMats.push(c);
  return c;
}

// ---------- 收尾：合并网格、fadeables、寻路、站立高度 ----------
function assemble(B, extra = {}) {
  const T = B.T, root = B.root, fadeables = [], baseMats = new Map();
  // 不投影的材质：门窗、灯、彩画、金饰、檐椽、布、瓷、玻璃、绸、雪（屋面、墙、台基、柱、树照常投影）
  const NOCAST = new Set(['door', 'lamp', 'paint', 'gold', 'eave', 'cloth', 'matte', 'glass', 'silk', 'snow', 'xwin']);
  // 不淡出的组全部并成一组：同一材质只出一个网格
  const stat = { name: 'static', fade: false, buckets: new Map(), extra: [] }, groups = [stat];
  for (const g of B.groups) {
    if (g.fade) { groups.push(g); continue; }
    for (const [key, parts] of g.buckets) { let a = stat.buckets.get(key); if (!a) stat.buckets.set(key, (a = [])); for (const p of parts) a.push(p); }
    for (const ob of g.extra) stat.extra.push(ob);
  }
  for (const g of groups) {
    if (!g.buckets.size && !g.extra.length) continue;
    const holder = g.fade ? new T.Group() : root;
    const mats = [], clones = new Map();
    for (const [key, parts] of g.buckets) {
      if (!parts.length) continue;
      const mk = key.endsWith('~') ? key.slice(0, -1) : key;
      let mat = baseMats.get(mk);
      if (!mat) baseMats.set(mk, (mat = makeMat(B, mk)));
      if (g.fade) { if (!clones.has(mk)) { const c = cloneMat(B, mat); clones.set(mk, c); mats.push(c); } mat = clones.get(mk); }
      const mesh = new T.Mesh(mergeParts(T, B.K, parts, MS[mk] || MS.matte), mat);
      mesh.castShadow = !key.endsWith('~') && !NOCAST.has(mk);
      mesh.receiveShadow = true;
      if ((MS[mk] || MS.matte).bill) mesh.customDepthMaterial = cardDepth(B, mk, MS[mk]);
      else if ((MS[mk] || MS.matte).ash) mesh.customDepthMaterial = alphaDepth(B, mk, MS[mk]);
      mesh.name = `${g.name}:${key}`;
      holder.add(mesh);
    }
    for (const ob of g.extra) { holder.add(ob); if (g.fade) ob.traverse(o => { if (o.material) mats.push(o.material); }); }
    if (g.fade) {
      holder.name = g.name;
      root.add(holder);
      const box = new T.Box3();
      holder.updateMatrixWorld(true);
      holder.traverse(o => { if (o.isMesh || o.isPoints) { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); const bb = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld); box.union(bb); } });
      const f = { obj: holder, box, mats, name: g.name };
      if (g.min != null) f.min = g.min;
      if (g.boxes && g.boxes.length) f.boxes = g.boxes;
      fadeables.push(f);
    }
  }
  root.traverse(o => { if (o.isMesh && !o.userData.dynamic) { o.matrixAutoUpdate = false; o.updateMatrix(); } });
  const b = B.info.bounds;
  const hard = shapeIndex(B.hard), soft = shapeIndex(B.soft), carve = shapeIndex(B.carve);
  const blocked = (x, z) => x < b.x0 || x > b.x1 || z < b.z0 || z > b.z1 || hard(x, z) || (soft(x, z) && !carve(x, z));
  const hs = B.heights;
  const heightAt = (x, z) => { let h = 0; for (const r of hs) { if (x < r.bb[0] || x > r.bb[2] || z < r.bb[1] || z > r.bb[3]) continue; const v = r.h(x, z); if (v > h) h = v; } return h; };
  let night = false;
  return finish(T, B.id, B.info, {
    root, blocked, heightAt, fadeables, water: B.water, lanterns: B.lanterns, places: B.places,
    waterMap: () => B.waterMap || null, // 水面图（waterfx.js 第一帧才算好），锦鲤用
    update(t, dt) { B.uTime.value = t; for (const f of B.updaters) f(t, dt, night); },
    setNight(on) {
      night = !!on;
      for (const m of B.glowMats) { const k = m.userData.key; if (MS[k]) m.emissiveIntensity = on ? glowNight(B, k) : glowDay(B, k); }
      for (const f of B.nightFns) f(night);
    },
    setState(k, v) { const f = B.stateFns[k]; if (f) f(v); },
    dispose() { for (const f of B.disposers) f(); },
    ...extra,
  });
}

// ======================================================================
// 建筑构件
// ======================================================================
const shadeHex = (T, hex, k) => `#${new T.Color(hex).multiplyScalar(k).getHexString()}`;
// 彩画图集的区域（自带 UV 的零件用）
const UVR = {
  beamA: [0, 0.75, 1, 1], beamB: [0, 0.5, 1, 0.75], su: [0, 0.25, 1, 0.5],
  white: [0, 0, 0.25, 0.25], red: [0.25, 0, 0.5, 0.25], gold: [0.5, 0, 0.75, 0.25], blue: [0.75, 0, 1, 0.25],
  geshan: [0, 0, 0.25, 1], window: [0.25, 0, 0.5, 1], gate: [0.5, 0, 0.75, 1], lacq: [0.75, 0.5, 1, 1],
};
const FLAT = { red: [0.375, 0.125], gold: [0.625, 0.125], blue: [0.875, 0.125], white: [0.125, 0.125] };

// ---------- 屋面：局部坐标，檐口中心在原点（y=0 为檐口），正脊沿 x ----------
// type：wudian 庑殿 | xieshan 歇山 | zanjian 攒尖（n 边，n=4 用 W） | xuanshan 悬山 | juanpeng 卷棚
// vs < 1：只做下半截（重檐的下檐），顶边做围脊
function roof(B, o) {
  const T = B.T, K = B.K, low = B.low;
  const type = o.type || 'xieshan';
  const W = o.W, D = o.D ?? o.W, H = o.H;
  const col = o.color || '#e0a526', dark = shadeHex(T, col, 0.6);
  const gable = type === 'xuanshan' || type === 'juanpeng';
  const sz = Math.min(W, D);
  const lift = o.lift ?? (gable ? 0 : 0.07 + 0.065 * sz);
  const flare = o.flare ?? (gable ? 0 : 0.06 + 0.05 * sz);
  const drop = o.drop ?? (0.07 + 0.016 * sz);
  const pw = o.pw ?? (type === 'juanpeng' ? 1.35 : 1.75);
  const vb = o.vb ?? 0.45, vs = o.vs ?? 1;
  const ov = o.ov ?? 0.5;
  const PU = 0.19 * 4, PV = 0.2 * 4;
  const prof = v => H * Math.pow(v, pw);
  const t = 0.04 + 0.016 * Math.min(1.6, sz);
  const ext = gable ? (o.ext ?? 0.18) : 0.1;
  const faces = [];
  const hw = W / 2, hd = D / 2;
  if (type === 'zanjian') {
    const n = o.n || 4, R = o.n ? (o.R ?? W / 2) : hw * Math.SQRT2;
    const P = [];
    for (let i = 0; i < n; i++) { const a = (o.n ? -Math.PI / 2 : -Math.PI * 0.75) + (i * Math.PI * 2) / n + (o.rot || 0); P.push([Math.cos(a) * R, Math.sin(a) * R]); }
    const apo = R * Math.cos(Math.PI / n);
    for (let i = 0; i < n; i++) {
      const A = P[(i + 1) % n], Bp = P[i]; // 从外面看左→右
      const ex = Bp[0] - A[0], ez = Bp[1] - A[1], el = Math.hypot(ex, ez), mx = (A[0] + Bp[0]) / 2, mz = (A[1] + Bp[1]) / 2;
      const cA = [A[0] / R, A[1] / R], cB = [Bp[0] / R, Bp[1] / R];
      faces.push({
        pt: (u, v) => [(A[0] + ex * u) * (1 - v), (A[1] + ez * u) * (1 - v)],
        uw: (u, v) => (u - 0.5) * el * (1 - v), cA, cB, corners: true, slope: Math.hypot(H, apo), vt: vs, hips: [0],
        n: [mx / apo, mz / apo], inner: (u) => [(A[0] + ex * u) * (1 - ov / apo), (A[1] + ez * u) * (1 - ov / apo)],
      });
    }
  } else {
    const L = v => (type === 'wudian' ? hw - hd * v : gable ? hw + ext : hw - hd * Math.min(v, vb) + ext * smooth(vb, Math.min(1, vb + 0.08), v));
    const sl = Math.hypot(H, hd);
    const fb = (sx) => ({ // 前（sx=1）后（sx=-1）坡
      pt: (u, v) => { const l = L(v); return [sx * (-l + 2 * l * u), sx * hd * (1 - v)]; },
      uw: (u, v) => { const l = L(v); return -l + 2 * l * u; },
      cA: [-sx * RS, sx * RS], cB: [sx * RS, sx * RS], corners: !gable, slope: sl, vt: vs, hips: gable ? [] : [0],
      n: [0, sx], inner: u => [sx * (-(hw - ov) + 2 * (hw - ov) * u), sx * (hd - ov)],
    });
    faces.push(fb(1), fb(-1));
    if (!gable) {
      const vt = type === 'xieshan' ? Math.min(vb, vs) : vs;
      const side = (sx) => ({
        pt: (u, v) => { const m = hd * (1 - v); return [sx * (hw - hd * v), sx * (m - 2 * m * u)]; },
        uw: (u, v) => { const m = hd * (1 - v); return m - 2 * m * u; },
        cA: [sx * RS, sx * RS], cB: [sx * RS, -sx * RS], corners: true, slope: sl, vt, hips: [0],
        n: [sx, 0], inner: u => [sx * (hw - ov), sx * ((hd - ov) - 2 * (hd - ov) * u)],
      });
      faces.push(side(1), side(-1));
    }
  }
  const P = (f, u, v) => {
    const [x, z] = f.pt(u, v);
    if (!f.corners) return [x, prof(v), z];
    const kc = Math.abs(2 * u - 1) ** 3 * (1 - v) ** 2, c = u < 0.5 ? f.cA : f.cB;
    return [x + c[0] * flare * kc, prof(v) + lift * kc, z + c[1] * flare * kc];
  };
  const tileParts = [], eaveA = [], eaveB = [], soff = [];
  for (const f of faces) {
    const E = Math.hypot(...f.pt(1, 0).map((a, i) => a - f.pt(0, 0)[i]));
    const nu = Math.max(4, Math.round(E / (low ? 0.55 : o.coarse ? 0.9 : 0.42))), nv = Math.max(2, Math.round((low ? 4 : o.coarse ? 3 : 6) * f.vt));
    const pos = [], uv = [], idx = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = i / nu, v = (j / nv) * f.vt, p = P(f, u, v);
      pos.push(...p); uv.push(f.uw(u, v) / PU, (v * f.slope) / PV);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; idx.push(a, b, d, a, d, c); }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    // 法线朝上（有的面绕向反了）
    const nn = g.attributes.normal;
    let sy = 0; for (let i = 0; i < nn.count; i++) sy += nn.getY(i);
    if (sy < 0) { for (let i = 0; i < idx.length; i += 3) { const k = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = k; } g.setIndex(idx); g.computeVertexNormals(); }
    tileParts.push(g);
    // 檐口两条带：瓦当（随瓦色）+ 椽头（不染色）；檐下望板
    for (let i = 0; i < nu; i++) {
      const u0 = i / nu, u1 = (i + 1) / nu, a = P(f, u0, 0), b = P(f, u1, 0);
      const ua = f.uw(u0, 0) / PU, ub = f.uw(u1, 0) / PU, nx = f.n[0], nz = f.n[1];
      const o1 = 0.012, o2 = -0.02, dm = drop * 0.5;
      eaveA.push([a[0] + nx * o1, a[1], a[2] + nz * o1, ua, 1], [a[0] + nx * o1, a[1] - dm, a[2] + nz * o1, ua, 0.5], [b[0] + nx * o1, b[1] - dm, b[2] + nz * o1, ub, 0.5], [b[0] + nx * o1, b[1], b[2] + nz * o1, ub, 1]);
      eaveB.push([a[0] + nx * o2, a[1] - dm, a[2] + nz * o2, ua, 0.5], [a[0] + nx * o2, a[1] - drop, a[2] + nz * o2, ua, 0], [b[0] + nx * o2, b[1] - drop, b[2] + nz * o2, ub, 0], [b[0] + nx * o2, b[1] - dm, b[2] + nz * o2, ub, 0.5]);
      const ia = f.inner(u0), ib = f.inner(u1), yi = -drop + Math.min(0.2, ov * 0.25);
      soff.push([a[0], a[1] - drop, a[2]], [b[0], b[1] - drop, b[2]], [ib[0], yi, ib[1]], [ia[0], yi, ia[1]]);
    }
  }
  const quadGeo = (qs, withUV) => {
    const pos = [], uv = [];
    for (let i = 0; i < qs.length; i += 4) {
      const q = [qs[i], qs[i + 1], qs[i + 2], qs[i + 3]];
      for (const k of [0, 1, 2, 0, 2, 3]) { pos.push(q[k][0], q[k][1], q[k][2]); if (withUV) uv.push(q[k][3], q[k][4]); }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    if (withUV) g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    return g;
  };
  const I = new T.Matrix4();
  for (const g of tileParts) B.pm('tile', g, col, I, { uvm: 'own' });
  B.pm('eave', quadGeo(eaveA, true), col, I);
  B.pm('eave', quadGeo(eaveB, true), '#ffffff', I);
  // 望板朝下：反转绕向
  const sg = quadGeo(soff.map(q => q), false);
  { const a = sg.attributes.position.array; for (let i = 0; i < a.length; i += 9) for (let k = 0; k < 3; k++) { const tmp = a[i + 3 + k]; a[i + 3 + k] = a[i + 6 + k]; a[i + 6 + k] = tmp; } sg.computeVertexNormals(); }
  B.pm('matte', sg, '#5a2a22', I, { ao: false });
  // ---- 脊 ----
  const ridge = (pts, th = t) => { for (let j = 0; j < pts.length - 1; j++) B.beam('tile', pts[j], pts[j + 1], th, dark, th * 1.25, { uvm: 'flat' }); };
  const up = (p, k = 0.55) => [p[0], p[1] + t * k, p[2]];
  const nvR = low || o.coarse ? 4 : 6;
  const hipLines = [];
  for (const f of faces) for (const u of f.hips) {
    const pts = []; const vt = f.vt;
    for (let j = 0; j <= nvR; j++) pts.push(up(P(f, u, (j / nvR) * vt)));
    ridge(pts);
    hipLines.push(pts);
  }
  if (type === 'xieshan' && vs >= 1) {
    for (const f of faces.slice(0, 2)) for (const u of [0, 1]) {
      const pts = []; for (let j = 0; j <= nvR; j++) pts.push(up(P(f, u, vb + ((1 - vb) * j) / nvR)));
      ridge(pts);
    }
    // 山花 + 博缝
    const rg = hw - hd * vb + ext * 0.2;
    for (const sx of [-1, 1]) {
      const pts = [];
      for (let j = 0; j <= nvR; j++) { const v = vb + ((1 - vb) * j) / nvR; pts.push([hd * (1 - v), prof(v)]); }
      for (let j = nvR - 1; j >= 0; j--) { const v = vb + ((1 - vb) * j) / nvR; pts.push([-hd * (1 - v), prof(v)]); }
      const pos = [], y0 = prof(vb), x = sx * (rg - 0.02);
      for (let j = 0; j < pts.length - 1; j++) pos.push(x, y0, 0, x, pts[j][1], pts[j][0], x, pts[j + 1][1], pts[j + 1][0]);
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      g.computeVertexNormals();
      const nrm = g.attributes.normal;
      if (nrm.getX(0) * sx < 0) { for (let i = 0; i < pos.length; i += 9) for (let k = 0; k < 3; k++) { const tmp = pos[i + 3 + k]; pos[i + 3 + k] = pos[i + 6 + k]; pos[i + 6 + k] = tmp; } g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); }
      B.pm('paint', g, '#ffffff', I, { uvm: 'flat', uvf: FLAT.red });
      const hgt = H - y0;
      B.p('gold', K.CIRC, '#e9b43c', x + sx * 0.012, y0 + hgt * 0.38, 0, hgt * 0.16, 1, hgt * 0.16, 0, 0, -sx * Math.PI / 2);
      for (const sz2 of [1, -1]) {
        const bp = []; for (let j = 0; j <= nvR; j++) { const v = vb + ((1 - vb) * j) / nvR; bp.push([sx * (rg + 0.01), prof(v) - 0.02, sz2 * hd * (1 - v) + sz2 * 0.02]); }
        for (let j = 0; j < bp.length - 1; j++) B.beam('paint', bp[j], bp[j + 1], 0.03, '#ffffff', 0.09, { uvm: 'flat', uvf: FLAT.red });
      }
    }
  }
  if (gable && !o.noBoards) {
    for (const sx of [-1, 1]) for (const sz2 of [1, -1]) {
      const bp = []; for (let j = 0; j <= nvR; j++) { const v = j / nvR; bp.push([sx * (hw + ext + 0.01), prof(v) - 0.03, sz2 * hd * (1 - v)]); }
      for (let j = 0; j < bp.length - 1; j++) B.beam('paint', bp[j], bp[j + 1], 0.035, '#ffffff', 0.1, { uvm: 'flat', uvf: FLAT.red });
    }
  }
  // 正脊、吻兽 / 宝顶 / 卷棚的圆脊
  const kk = Math.max(0.55, Math.min(1.7, 0.5 + 0.28 * sz));
  if (vs < 1) {
    // 下檐：围脊
    const f0 = faces;
    for (const f of f0) { const a = up(P(f, 0, vs)), b = up(P(f, 1, vs)); B.beam('tile', a, b, t * 1.1, dark, t * 1.4, { uvm: 'flat' }); }
  } else if (type === 'zanjian') {
    B.p('gold', K.cyl(0.6, 1, 10), '#c9952e', 0, H + 0.04 * kk, 0, 0.08 * kk, 0.1 * kk, 0.08 * kk);
    B.p('gold', K.SPH, '#e9b43c', 0, H + 0.15 * kk, 0, 0.075 * kk, 0.09 * kk, 0.075 * kk);
    B.p('gold', K.cone(8), '#e9b43c', 0, H + 0.28 * kk, 0, 0.03 * kk, 0.14 * kk, 0.03 * kk);
  } else {
    const r = type === 'wudian' ? Math.max(0, hw - hd) : type === 'xieshan' ? hw - hd * vb + ext : hw + ext;
    if (type === 'juanpeng') {
      B.p('tile', K.COL, col, 0, H - 0.02, 0, 0.09 * kk, 2 * r, 0.09 * kk, 0, 0, Math.PI / 2, { uvm: 'flat' });
    } else if (r > 0.02) {
      B.p('tile', K.BOX, dark, 0, H + t * 1.0, 0, 2 * r + t, t * 2.4, t * 1.5, 0, 0, 0, { uvm: 'flat' });
      B.p('tile', K.BOX, col, 0, H + t * 2.25, 0, 2 * r + t * 1.2, t * 0.4, t * 1.7, 0, 0, 0, { uvm: 'flat' });
      if (type !== 'xuanshan' || o.wen) for (const sx of [-1, 1]) {
        const x = sx * r;
        B.p('tile', K.BOX, dark, x, H + 0.13 * kk, 0, 0.06 * kk, 0.26 * kk, 0.075 * kk, 0, 0, 0, { uvm: 'flat' });
        B.p('tile', K.TORUS, dark, x - sx * 0.04 * kk, H + 0.26 * kk, 0, 0.065 * kk, 0.065 * kk, 0.09 * kk, 0, sx > 0 ? Math.PI : 0, Math.PI * 0.2, { uvm: 'flat' });
        B.p('tile', K.cone(5), col, x + sx * 0.02 * kk, H + 0.31 * kk, 0, 0.018 * kk, 0.08 * kk, 0.018 * kk, 0, 0, -sx * 0.5, { uvm: 'flat' });
      }
    }
  }
  // 翼角：套兽 + 走兽
  if (!gable) for (const pts of hipLines) {
    const a = pts[0], b = pts[1];
    const dx = a[0] - b[0], dz = a[2] - b[2], l = Math.hypot(dx, dz) || 1;
    B.p('tile', K.BOX, dark, a[0] + (dx / l) * 0.03, a[1] - t * 0.6, a[2] + (dz / l) * 0.03, t * 1.1, t * 1.1, t * 1.1, 0, Math.atan2(dx, dz), 0, { uvm: 'flat' });
    if (!low && vs >= 1) {
      const nb = sz > 2.5 ? 5 : 3;
      for (let k = 0; k < nb; k++) {
        const s = 0.08 + k * 0.045, j = Math.min(pts.length - 1, Math.floor(s * (pts.length - 1) / (type === 'xieshan' ? vb : 1)));
        const q = pts[j];
        B.p('tile', K.SPH, k ? col : '#d8c08a', q[0], q[1] + t * 0.9, q[2], t * 0.5, t * (k ? 0.75 : 1.0), t * 0.5, 0, 0, 0, { uvm: 'flat' });
      }
    }
  }
  return { t, lift, drop, P, faces };
}

// ---------- 匾额：画布字 + 金框 ----------
const BRUSH = '"Ma Shan Zheng", "STKaiti", "KaiTi", serif';
function plaque(B, text, x, y, z, w, o = {}) {
  const T = B.T, cv = document.createElement('canvas');
  cv.width = 512; cv.height = 176;
  const g = cv.getContext('2d');
  const draw = () => {
    const bg = o.bg || '#1f3557';
    g.fillStyle = '#c9952e'; g.fillRect(0, 0, 512, 176);
    g.fillStyle = '#f1cf6a'; g.fillRect(6, 6, 500, 164);
    g.fillStyle = '#a8761f'; g.fillRect(16, 16, 480, 144);
    g.fillStyle = bg; g.fillRect(24, 24, 464, 128);
    g.strokeStyle = 'rgba(241,207,106,0.6)'; g.lineWidth = 2; g.strokeRect(32, 32, 448, 112);
    g.fillStyle = '#f6d46e'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `${text.length > 3 ? 86 : 100}px ${BRUSH}`;
    g.shadowColor = 'rgba(0,0,0,0.45)'; g.shadowBlur = 4; g.shadowOffsetY = 2;
    g.fillText(text, 256, 92);
    g.shadowColor = 'transparent';
  };
  draw();
  const tex = new T.CanvasTexture(cv);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  if (document.fonts) document.fonts.load('100px "Ma Shan Zheng"', text).then(() => { draw(); tex.needsUpdate = true; }).catch(() => {});
  const h = w * 0.34;
  const mat = new T.MeshStandardMaterial({ map: tex, roughness: 0.5, metalness: 0.1, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.32 });
  const m = new T.Mesh(new T.PlaneGeometry(w, h), mat);
  m.position.set(x, y, z);
  m.rotation.set(o.tilt ?? -0.14, o.ry || 0, 0);
  B.add(m);
  // 背板
  B.p('paint', B.K.BOX, '#ffffff', x, y, z - 0.03 * Math.cos(o.ry || 0), w + 0.04, h + 0.04, 0.05, o.tilt ?? -0.14, o.ry || 0, 0, { uvf: FLAT.gold });
  B.onNight(n => { mat.emissiveIntensity = n ? 0.12 : 0.32; });
  return m;
}

// ---------- 斗拱一圈 ----------
function brackets(B, W, D, y, k = 1) {
  const K = B.K, sp = (B.low ? 0.62 : 0.46) * k;
  const C1 = '#2f8a6a', C2 = '#2b5f86', F = { uvf: FLAT.white };
  const sides = [[-W / 2, D / 2, W / 2, D / 2, 0, 1], [W / 2, D / 2, W / 2, -D / 2, 1, 0], [W / 2, -D / 2, -W / 2, -D / 2, 0, -1], [-W / 2, -D / 2, -W / 2, D / 2, -1, 0]];
  for (const [ax, az, bx, bz, nx, nz] of sides) {
    const L = Math.hypot(bx - ax, bz - az), n = Math.max(2, Math.round(L / sp)), ry = Math.atan2(nx, nz);
    // 垫拱板 + 挑檐枋
    B.at((ax + bx) / 2, y, (az + bz) / 2, ry, () => {
      B.p('paint', K.BOX, '#ffffff', 0, 0.07 * k, -0.02, L, 0.13 * k, 0.03, 0, 0, 0, { uvf: FLAT.red });
      B.p('paint', K.BOX, C2, 0, 0.16 * k, 0.2 * k, L + 0.36 * k, 0.04 * k, 0.05 * k, 0, 0, 0, F);
    });
    for (let i = 0; i < n; i++) {
      const t = i / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t;
      B.at(x, y, z, ry, () => {
        B.p('paint', K.BOX, C1, 0, 0.025 * k, 0, 0.085 * k, 0.05 * k, 0.085 * k, 0, 0, 0, F);
        B.p('paint', K.BOX, C2, 0, 0.068 * k, 0.02 * k, 0.24 * k, 0.036 * k, 0.05 * k, 0, 0, 0, F);
        B.p('paint', K.BOX, C1, 0, 0.068 * k, 0.07 * k, 0.05 * k, 0.036 * k, 0.2 * k, 0, 0, 0, F);
        if (!B.low) {
          B.p('paint', K.BOX, C1, 0, 0.11 * k, 0.08 * k, 0.34 * k, 0.036 * k, 0.05 * k, 0, 0, 0, F);
          B.p('paint', K.BOX, C2, 0, 0.115 * k, 0.15 * k, 0.05 * k, 0.04 * k, 0.26 * k, -0.18, 0, 0, F);
        }
      });
    }
  }
  return y + 0.19 * k;
}

// ---------- 殿 ----------
// 局部坐标：柱网中心在原点，正面朝 +z，地面 y=0。
// o: { n 开间, bw 标准开间宽, d 进深（前后檐柱距）, hc 柱高, base 台明高, porch 前廊深, open 敞开,
//      roof: { type, H, color, double }, wall, plaque, plaqueBg, name, fadeBody, fadeRoof, lamps, doorBays }
function hall(B, o) {
  const T = B.T, K = B.K, low = B.low;
  const n = o.n || 5, bw = o.bw || 1.0;
  const bays = [];
  for (let i = 0; i < n; i++) { const dc = Math.abs(i - (n - 1) / 2); bays.push(bw * (dc === 0 ? 1.18 : dc === 1 ? 1.06 : 1)); }
  const W = bays.reduce((a, b) => a + b, 0), d = o.d || 2.4, hc = o.hc || 1.5, base = o.base ?? 0.18;
  const xs = [-W / 2]; for (const b of bays) xs.push(xs[xs.length - 1] + b);
  const rc = o.rc || 0.06 + 0.012 * hc, yf = base, porch = o.porch ?? 0, zw = d / 2 - porch;
  const wallC = o.wall || '#b3402f', tileC = (o.roof && o.roof.color) || '#e0a526';
  const k = o.k || Math.max(0.8, Math.min(1.3, hc / 1.5));
  const name = o.name || 'hall';
  const pm = base > 0 ? 0.34 : 0.08;
  const body = () => {
    // 台明
    if (base > 0) {
      B.p('marble', K.BOX, '#e8e2d6', 0, base / 2, 0, W + 0.68, base, d + 0.68);
      B.p('marble', K.BOX, '#f1ece2', 0, base - 0.015, 0, W + 0.74, 0.03, d + 0.74);
      if (o.steps !== false) {
        const sw = bays[(n - 1) >> 1] * 1.1, ns = Math.max(2, Math.round(base / 0.08));
        for (let s = 0; s < ns; s++) B.p('marble', K.BOX, '#e4ddd0', 0, (base * (s + 0.5)) / ns, d / 2 + 0.34 + 0.13 * (ns - s) / 2, sw, base / ns, 0.13 * (ns - s));
      }
    }
    if (o.open || (o.openBays ?? -1) >= 0) B.p('stone', K.BOX, '#4f4a45', 0, yf + 0.006, -porch / 2, W - 0.04, 0.012, d - porch - 0.04, 0, 0, 0, { ao: false });
    // 柱
    const colAt = (x, z) => {
      B.p('lacquer', K.COL, '#a3271c', x, yf + hc / 2, z, rc, hc, rc);
      if (!low) B.p('marble', K.cyl(1, 1.12, 12), '#ebe5d9', x, yf + 0.03, z, rc * 1.55, 0.06, rc * 1.55);
    };
    for (const x of xs) { colAt(x, d / 2); colAt(x, -d / 2); if (porch > 0.05) colAt(x, zw); }
    for (const sx of [-1, 1]) colAt(sx * W / 2, (zw - d / 2) / 2);
    // 墙：后墙、山墙（下碱灰砖）
    const wh = hc - 0.26;
    const wallBox = (x, z, w, dd) => {
      B.p('wall', K.BOX, wallC, x, yf + wh / 2, z, w, wh, dd);
      B.p('brick', K.BOX, '#9b958c', x, yf + 0.17, z, w + (w > dd ? 0 : 0.05), 0.34, dd + (w > dd ? 0.05 : 0));
    };
    wallBox(0, -d / 2, W, 0.22);
    for (const sx of [-1, 1]) wallBox(sx * W / 2, (zw - d / 2) / 2, 0.22, zw + d / 2);
    // 前檐：隔扇门 / 槛墙槛窗；敞开的殿不做
    if (!o.open) {
      const db = o.doorBays ?? (n >= 5 ? 1 : 0);
      for (let i = 0; i < n; i++) {
        const x0 = xs[i] + rc, x1 = xs[i + 1] - rc, bwid = x1 - x0, cx = (x0 + x1) / 2;
        const isDoor = Math.abs(i - (n - 1) / 2) <= db, isOpen = Math.abs(i - (n - 1) / 2) <= (o.openBays ?? -1);
        const top = yf + hc - 0.3;
        if (isDoor) {
          const lh = (top - yf - 0.06) * 0.86, lw = bwid / 4;
          if (isOpen) {
            // 门扇向内折开：两边各两扇贴着柱子
            for (const [hx, sg] of [[x0, 1], [x1, -1]]) for (const [q, a] of [[0, 1.5], [1, 1.28]]) B.at(hx + sg * 0.03 * q, 0, zw - 0.02, sg * a, () => B.p('door', K.BOX, '#ffffff', sg * lw / 2, yf + 0.06 + lh / 2, 0, lw - 0.008, lh, 0.04, 0, 0, 0, { uvr: UVR.geshan }));
          } else for (let q = 0; q < 4; q++) B.p('door', K.BOX, '#ffffff', x0 + lw * (q + 0.5), yf + 0.06 + lh / 2, zw, lw - 0.008, lh, 0.04, 0, 0, 0, { uvr: UVR.geshan });
          const th = top - yf - 0.06 - lh;
          B.p('door', K.BOX, '#ffffff', cx, yf + 0.06 + lh + th / 2, zw, bwid, th, 0.035, 0, 0, 0, { uvr: [0.25, 0.55, 0.5, 0.75] });
          B.p('paint', K.BOX, '#ffffff', cx, yf + 0.03, zw, bwid, 0.06, 0.08, 0, 0, 0, { uvf: FLAT.red });
        } else {
          const kh = 0.44;
          B.p('brick', K.BOX, '#9b958c', cx, yf + kh / 2, zw, bwid, kh, 0.16);
          B.p('marble', K.BOX, '#ece6da', cx, yf + kh + 0.015, zw, bwid, 0.03, 0.2);
          const lh = top - yf - kh - 0.03, lw = bwid / 4;
          for (let q = 0; q < 4; q++) B.p('door', K.BOX, '#ffffff', x0 + lw * (q + 0.5), yf + kh + 0.03 + lh / 2, zw, lw - 0.008, lh, 0.035, 0, 0, 0, { uvr: [0.25, 0.1, 0.5, 0.9] });
        }
        B.p('paint', K.BOX, '#ffffff', cx, top + 0.02, zw, bwid, 0.04, 0.1, 0, 0, 0, { uvf: FLAT.red });
      }
    }
    // 额枋（大额枋 + 垫板 + 小额枋）、雀替
    const bh = 0.13 * k;
    const beamsAt = (z, ry, rows = 2) => {
      for (let i = 0; i < n; i++) {
        const cx = (xs[i] + xs[i + 1]) / 2, bl = xs[i + 1] - xs[i] - rc * 1.4;
        B.at(cx, 0, z, ry, () => {
          B.p('paint', K.BOX, '#ffffff', 0, yf + hc - bh / 2, 0, bl, bh, 0.12 * k, 0, 0, 0, { uvr: i % 2 ? UVR.beamB : UVR.beamA });
          if (rows > 1) {
            B.p('paint', K.BOX, '#ffffff', 0, yf + hc - bh - 0.025 * k, 0, bl, 0.05 * k, 0.08 * k, 0, 0, 0, { uvf: FLAT.red });
            B.p('paint', K.BOX, '#ffffff', 0, yf + hc - bh - 0.05 * k - 0.045 * k, 0, bl, 0.09 * k, 0.1 * k, 0, 0, 0, { uvr: i % 2 ? UVR.beamA : UVR.beamB });
            if (!low) for (const sx of [-1, 1]) B.p('paint', K.WEDGE, '#2f8a6a', sx * bl / 2, yf + hc - bh - 0.1 * k, 0, -sx * 0.22 * k, 0.11 * k, 0.04, 0, 0, 0, { uvf: FLAT.white });
          }
        });
      }
    };
    beamsAt(d / 2, 0, 2);
    if (!low) beamsAt(-d / 2, Math.PI, 1);
    for (const sx of [-1, 1]) B.at(sx * W / 2, 0, 0, sx * Math.PI / 2, () => B.p('paint', K.BOX, '#ffffff', 0, yf + hc - bh / 2, 0, d, bh, 0.12 * k, 0, 0, 0, { uvr: UVR.beamB }));
    if (o.plaque) { const pw = Math.min(1.5, bays[(n - 1) >> 1] * 0.92) * (o.plaqueK || 1); plaque(B, o.plaque, 0, yf + hc - bh - 0.14 - pw * 0.17, d / 2 + 0.09, pw, { bg: o.plaqueBg, tilt: -0.08 }); }
    // 檐下宫灯
    if (o.lamps) for (const x of [xs[(n - 1) >> 1], xs[((n - 1) >> 1) + 1]]) hangLamp(B, x, yf + hc - bh - 0.32, d / 2 + 0.02, 0.85 * k);
  };
  const top = () => {
    // 平板枋 + 斗拱 + 屋顶（重檐时再起一层）
    B.p('paint', K.BOX, '#ffffff', 0, yf + hc + 0.02, 0, W + 0.12, 0.04, d + 0.12, 0, 0, 0, { uvf: FLAT.blue });
    const ye = brackets(B, W, d, yf + hc + 0.04, k);
    const ov = o.ov ?? 0.3 + 0.07 * hc;
    const R = o.roof || {};
    const Wr = W + 2 * ov, Dr = d + 2 * ov;
    if (R.double) {
      const vs = 0.4, H1 = R.H1 ?? 0.34 * Dr;
      B.at(0, ye, 0, 0, () => roof(B, { type: 'wudian', W: Wr, D: Dr, H: H1, color: tileC, vs, ov }));
      const pw = 1.75, yTop = ye + H1 * Math.pow(vs, pw);
      const W2 = Wr - Dr * vs - 0.1, D2 = Dr * (1 - vs) - 0.1, hu = R.hu ?? 0.62 * k;
      B.p('wall', K.BOX, wallC, 0, yTop + hu / 2 - 0.05, 0, W2, hu + 0.1, D2);
      const nb = Math.max(3, Math.round(W2 / 0.9));
      for (let i = 0; i < nb; i++) {
        const bl = W2 / nb, cx = -W2 / 2 + bl * (i + 0.5);
        B.p('door', K.BOX, '#ffffff', cx, yTop + hu * 0.45, D2 / 2 + 0.01, bl * 0.86, hu * 0.6, 0.03, 0, 0, 0, { uvr: [0.25, 0.3, 0.5, 0.7] });
        B.p('paint', K.BOX, '#ffffff', cx, yTop + hu - 0.06 * k, D2 / 2 + 0.02, bl, 0.12 * k, 0.06, 0, 0, 0, { uvr: i % 2 ? UVR.beamB : UVR.beamA });
      }
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.p('lacquer', K.COL, '#a3271c', sx * W2 / 2, yTop + hu / 2, sz * D2 / 2, rc * 0.9, hu, rc * 0.9);
      if (R.storey) for (let i = 1; i < nb; i++) B.p('lacquer', K.COL, '#a3271c', -W2 / 2 + (W2 / nb) * i, yTop + hu / 2, D2 / 2 + 0.03, rc * 0.85, hu, rc * 0.85);
      if (R.balcony) {
        // 平座：压在下檐顶上的一圈木平台 + 朱漆栏杆
        const bx = W2 / 2 + 0.34, bz = D2 / 2 + 0.34;
        B.p('wood', K.BOX, '#7a4a32', 0, yTop - 0.02, 0, bx * 2, 0.08, bz * 2);
        B.p('paint', K.BOX, '#ffffff', 0, yTop - 0.09, 0, bx * 2 + 0.02, 0.07, bz * 2 + 0.02, 0, 0, 0, { uvf: FLAT.blue });
        const c = [[-bx, bz], [bx, bz], [bx, -bz], [-bx, -bz]];
        for (let i = 0; i < 4; i++) woodRail(B, c[i], c[(i + 1) % 4], yTop + 0.02, 0.3);
      }
      if (o.plaque2) plaque(B, o.plaque2, 0, yTop + hu * 0.5, D2 / 2 + 0.06, Math.min(1.6, W2 * 0.3), { bg: o.plaqueBg, tilt: -0.1 });
      const ye2 = brackets(B, W2, D2, yTop + hu, k * 0.9);
      const ov2 = ov * 0.9;
      B.at(0, ye2, 0, 0, () => roof(B, { type: R.type || 'wudian', W: W2 + 2 * ov2, D: D2 + 2 * ov2, H: R.H ?? 0.36 * (D2 + 2 * ov2), color: tileC, ov: ov2 }));
    } else {
      B.at(0, ye, 0, 0, () => roof(B, { type: R.type || 'xieshan', W: Wr, D: Dr, H: R.H ?? 0.34 * Dr + 0.15, color: tileC, ov, vb: R.vb }));
    }
  };
  if (o.fadeBody) B.group(name + ':body', body); else body();
  if (o.fadeRoof === false) top(); else B.group(name + ':roof', top);
  if (o.walkIn) {
    // 可进人的殿：台明面可走（高 base），后墙、山墙、关着的门窗、柱子挡住；正中台阶下地
    const hx = W / 2 + 0.34, hz = d / 2 + 0.34, sw = (bays[(n - 1) >> 1] * 1.1) / 2, ob = o.openBays ?? -1;
    if (base > 0) B.raise(-hx, -hz, hx, hz, yf);
    B.seg(-W / 2, -d / 2, W / 2, -d / 2, 0.11);
    for (const sx of [-1, 1]) B.seg(sx * W / 2, -d / 2, sx * W / 2, zw, 0.11);
    for (let i = 0; i < n; i++) if (Math.abs(i - (n - 1) / 2) > ob) B.seg(xs[i], zw, xs[i + 1], zw, 0.08);
    for (const x of xs) { B.circ(x, d / 2, rc); if (porch > 0.05) B.circ(x, zw, rc); }
    if (base > 0.1) {
      B.seg(-hx, -hz, hx, -hz, 0.04); B.seg(-hx, -hz, -hx, hz, 0.04); B.seg(hx, -hz, hx, hz, 0.04);
      B.seg(-hx, hz, -sw, hz, 0.04); B.seg(sw, hz, hx, hz, 0.04);
    }
    if (base > 0) { const ns = Math.max(2, Math.round(base / 0.08)); B.ramp(-sw, hz, sw, hz + 0.13 * ns, yf, 0); }
  } else if (o.block !== false) B.block(-W / 2 - pm, -d / 2 - pm, W / 2 + pm, d / 2 + pm, o.blockM ?? MARGIN);
  return { W, d, xs, bays, yf, hc, zw };
}

// ---------- 台基（须弥座）、汉白玉栏杆、台阶 ----------
// 局部矩形 x0..x1 × z0..z1，高 h；stairs: [{ side: 's'|'n'|'e'|'w', c: 中心, w: 宽, run: 进深, yulu }]
function terrace(B, x0, z0, x1, z1, h, o = {}) {
  const K = B.K, low = B.low;
  const W = x1 - x0, D = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const layers = h > 0.5
    ? [[0, 0.13, 0.06, '#ddd6c8'], [0.13, 0.24, 0.025, '#e6e0d3'], [0.24, 0.66, -0.035, '#e2dbcd'], [0.66, 0.8, 0.025, '#e9e3d7'], [0.8, 1, 0.05, '#efe9de']]
    : [[0, 0.55, 0.02, '#e2dbcd'], [0.55, 1, 0.05, '#ece6da']];
  for (const [a, b, out, c] of layers) B.p('marble', K.BOX, c, cx, h * (a + b) / 2, cz, W + 2 * out, h * (b - a), D + 2 * out);
  if (!low && h > 0.5) for (const sx of [x0, x1]) for (const sz of [z0, z1]) B.p('marble', K.BOX, '#e3dccf', sx + Math.sign(sx - cx) * 0.12, h * 0.85, sz + Math.sign(sz - cz) * 0.12, 0.14, 0.1, 0.14, 0, Math.PI / 4, 0);
  const stairs = o.stairs || [];
  const edges = { s: [[x0, z1], [x1, z1]], n: [[x1, z0], [x0, z0]], e: [[x1, z1], [x1, z0]], w: [[x0, z0], [x0, z1]] };
  for (const side of ['s', 'n', 'e', 'w']) {
    const [a, b] = edges[side];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L;
    // 这条边上台阶的开口（沿边的参数区间）
    const gaps = stairs.filter(s => s.side === side).map(s => {
      const c = side === 's' || side === 'n' ? s.c : s.c;
      const t = side === 's' ? c - x0 : side === 'n' ? x1 - c : side === 'e' ? z1 - c : c - z0;
      return [t - s.w / 2, t + s.w / 2];
    }).sort((p, q) => p[0] - q[0]);
    const runs = [];
    let t0 = 0;
    for (const [g0, g1] of gaps) { if (g0 > t0 + 0.05) runs.push([t0, g0]); t0 = Math.max(t0, g1); }
    if (L > t0 + 0.05) runs.push([t0, L]);
    for (const [r0, r1] of runs) {
      const p0 = [a[0] + dx * r0, a[1] + dz * r0], p1 = [a[0] + dx * r1, a[1] + dz * r1];
      if (o.walk !== false) B.seg(p0[0], p0[1], p1[0], p1[1], 0.1);
      if (o.rail !== false) railing(B, p0, p1, h, o.railH);
    }
  }
  if (o.walk !== false) B.raise(x0, z0, x1, z1, h);
  for (const s of stairs) stair(B, x0, z0, x1, z1, h, s);
}
// head of a railing post: a collar, a tapered drum and (high quality) a small pearl on top
function railHead(B, x, hh, z) {
  const K = B.K;
  if (B.low) { B.p('marble', K.BOX, '#f4efe6', x, hh + 0.035, z, 0.05, 0.05, 0.05); return; }
  B.p('marble', K.BOX, '#f6f1e8', x, hh + 0.012, z, 0.085, 0.024, 0.085);
  B.p('marble', K.cyl(0.62, 1, 6), '#f4efe6', x, hh + 0.058, z, 0.044, 0.07, 0.044);
  B.p('marble', K.ICO0, '#f8f4ec', x, hh + 0.104, z, 0.03, 0.032, 0.03);
}
// 栏杆：望柱 + 栏板 + 地栿（局部坐标两点，台面高 y）
function railing(B, p0, p1, y, hh = 0.36) {
  const K = B.K, low = B.low;
  const L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
  if (L < 0.05) return;
  const ry = Math.atan2(p1[0] - p0[0], p1[1] - p0[1]) - Math.PI / 2;
  const sp = low ? 0.9 : 0.5, n = Math.max(1, Math.round(L / sp));
  B.at((p0[0] + p1[0]) / 2, y, (p0[1] + p1[1]) / 2, ry, () => {
    B.p('marble', K.BOX, '#e9e3d7', 0, 0.025, 0, L, 0.05, 0.11);
    for (let i = 0; i <= n; i++) {
      const x = -L / 2 + (L * i) / n;
      B.p('marble', K.BOX, '#f2ede3', x, hh / 2, 0, 0.07, hh, 0.07);
      railHead(B, x, hh, 0);
      if (i < n) {
        // panel low down, an open band above it on two small vase supports, the handrail on top
        const gw = L / n - 0.07, cx = x + L / n / 2;
        B.p('marble', K.BOX, '#ebe5d9', cx, hh * 0.3, 0, gw, hh * 0.46, 0.035);
        B.p('marble', K.BOX, '#f2ede3', cx, hh * 0.8, 0, gw, 0.035, 0.05);
        if (!low) B.p('marble', K.BOX, '#ddd5c7', cx, hh * 0.3, 0, gw * 0.7, hh * 0.26, 0.045);
        for (const f of low ? [0] : [-0.25, 0.25]) B.p('marble', low ? K.BOX : K.cyl(0.62, 1, 5), '#efe9de', cx + f * gw, hh * 0.655, 0, 0.026, hh * 0.25, 0.026);
      }
    }
  });
}
// 台阶：向台外伸出 run，宽 w；yulu = 正中御路石
function stair(B, x0, z0, x1, z1, h, s) {
  const K = B.K;
  const run = s.run ?? Math.max(0.5, h * 1.05), w = s.w;
  const P = { s: [s.c, z1, 0], n: [s.c, z0, Math.PI], e: [x1, s.c, Math.PI / 2], w: [x0, s.c, -Math.PI / 2] }[s.side];
  B.at(P[0], 0, P[1], P[2], () => {
    const ns = Math.max(2, Math.round(h / 0.085));
    for (let k = 0; k < ns; k++) {
      const top = (h * (k + 1)) / ns, dz = (run * (ns - k)) / ns;
      B.p('marble', K.BOX, k % 2 ? '#e7e1d5' : '#eee8dd', 0, top - h / ns / 2, dz / 2, w, h / ns, dz);
    }
    for (const sx of [-1, 1]) {
      B.beam('marble', [sx * (w / 2 + 0.08), h + 0.03, 0], [sx * (w / 2 + 0.08), 0.05, run], 0.16, '#efe9de', 0.1);
      B.p('marble', K.BOX, '#e3dccf', sx * (w / 2 + 0.08), h / 2, run * 0.28, 0.14, h, run * 0.56);
      if (h > 0.5) B.seg(sx * (w / 2 + 0.08), 0, sx * (w / 2 + 0.08), run * (1 - 0.5 / h), 0.08);
    }
    if (s.yulu) {
      const yw = Math.min(w * 0.36, 1.4);
      B.beam('marble', [0, h + 0.02, 0.02], [0, 0.04, run], 0.06, '#e6e0d4', yw);
      if (!B.low) for (let i = 0; i < 6; i++) {
        const t = (i + 0.5) / 6;
        B.p('marble', K.SPH, '#dcd5c8', (i % 2 ? 0.18 : -0.18) * yw, h * (1 - t) + 0.07, run * t, yw * 0.22, 0.035, run * 0.06, -Math.atan2(h, run), 0, 0);
      }
    }
    B.ramp(-w / 2, 0, w / 2, run, h, 0);
  });
}

// ---------- 宫墙：沿折线（局部坐标），下碱灰砖、红墙身、冰盘檐、瓦顶 ----------
function wall(B, pts, o = {}) {
  const K = B.K, h = o.h ?? 1.3, th = o.th ?? 0.3, cap = o.cap || '#e0a526', col = o.color || '#b3402f';
  const fade = o.fade, name = o.name || 'wall';
  const build = () => {
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L < 0.01) continue;
      const ry = Math.atan2(b[0] - a[0], b[1] - a[1]) - Math.PI / 2;
      B.at((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2, ry, () => {
        const bh = Math.min(0.42, h * 0.3);
        B.p('brick', K.BOX, o.baseColor || '#9b958c', 0, bh / 2, 0, L + th * 0.15, bh, th + 0.05);
        B.p('wall', K.BOX, col, 0, (h + bh) / 2, 0, L, h - bh, th);
        B.p('brick', K.BOX, '#8e877d', 0, h + 0.03, 0, L + 0.06, 0.06, th + 0.1);
        B.at(0, h + 0.06, 0, 0, () => roof(B, { type: 'xuanshan', W: L + 0.04, D: th + 0.34, H: 0.17, color: cap, ext: 0.02, ov: 0.12, drop: 0.045, noBoards: true, coarse: true }));
      });
      if (o.block !== false) B.seg(a[0], a[1], b[0], b[1], th / 2);
    }
    for (let i = 1; i < pts.length - 1; i++) B.p('wall', K.BOX, col, pts[i][0], h / 2, pts[i][1], th + 0.02, h, th + 0.02);
  };
  if (fade) B.group(name, build); else build();
}

// ---------- 宫门（门殿）：中间一间开门（门钉大门），两侧实墙 ----------
function gateHall(B, o) {
  const K = B.K, n = o.n || 3, bw = o.bw || 1.2, d = o.d || 1.6, hc = o.hc || 1.55, base = o.base ?? 0.3;
  const name = o.name || 'gate';
  B.group(name + ':body', () => {
    const info = hall(B, { n, bw, d, hc, base, open: true, roof: o.roof || { type: 'xieshan', color: o.tile }, plaque: o.plaque, plaqueBg: o.plaqueBg, name, block: false, steps: false, k: o.k });
    const { xs, W } = info, c = (n - 1) >> 1;
    // 两侧实墙（在中线上）
    for (let i = 0; i < n; i++) {
      const x0 = xs[i], x1 = xs[i + 1];
      if (i === c) continue;
      B.p('wall', K.BOX, o.wall || '#b3402f', (x0 + x1) / 2, base + (hc - 0.2) / 2, 0, x1 - x0, hc - 0.2, 0.3);
    }
    // 大门：两扇门钉门，开着向内
    const x0 = xs[c] + 0.08, x1 = xs[c + 1] - 0.08, lw = (x1 - x0) / 2, lh = hc - 0.32;
    const ang = o.closed ? 0 : 1.35;
    for (const sx of [-1, 1]) {
      const hx = sx < 0 ? x0 : x1;
      B.at(hx, base, 0, sx * ang, () => B.p('door', K.BOX, '#ffffff', -sx * lw / 2, lh / 2 + 0.04, -0.02, lw, lh, 0.05, 0, 0, 0, { uvr: UVR.gate }));
    }
    B.p('marble', K.BOX, '#e2dbcd', (x0 + x1) / 2, base + 0.04, 0, x1 - x0, 0.08, 0.32);
    // 前后台阶（中间一间）
    for (const sz of [1, -1]) {
      const ns = Math.max(2, Math.round(base / 0.08)), sw = xs[c + 1] - xs[c] + 0.3;
      for (let s = 0; s < ns; s++) B.p('marble', K.BOX, '#e4ddd0', (x0 + x1) / 2, (base * (s + 0.5)) / ns, sz * (d / 2 + 0.34 + 0.15 * (ns - s) / 2), sw, base / ns, 0.15 * (ns - s));
    }
    // 门两边的门墩
    if (!B.low) for (const sx of [-1, 1]) B.p('marble', K.BOX, '#ddd5c6', (sx < 0 ? x0 : x1) + sx * 0.12, base + 0.15, 0.25, 0.14, 0.3, 0.4);
    // 寻路：两侧实墙挡住，中间一间可过（关着就挡）
    const pm = 0.34;
    B.block(-W / 2 - pm, -d / 2 - pm, xs[c] - 0.02, d / 2 + pm);
    B.block(xs[c + 1] + 0.02, -d / 2 - pm, W / 2 + pm, d / 2 + pm);
    if (o.closed) B.block(xs[c], -0.2, xs[c + 1], 0.2);
    B.raise(xs[c] + 0.1, -d / 2 - 0.34, xs[c + 1] - 0.1, d / 2 + 0.34, base);
    for (const sz of [1, -1]) B.at(0, 0, 0, sz > 0 ? 0 : Math.PI, () => B.ramp(xs[c] + 0.1, d / 2 + 0.34, xs[c + 1] - 0.1, d / 2 + 0.34 + 0.15 * Math.max(2, Math.round(base / 0.08)), base, 0));
  });
}


// ======================================================================
// 植物、山石、水
// ======================================================================
// 树干/枝：从 a 到 b 的收分圆柱
function limb(B, a, b, r, col = '#6b4a34', taper = 0.72) {
  const T = B.T, d = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), len = d.length();
  if (len < 1e-4) return;
  d.divideScalar(len);
  const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d);
  B.pm('bark', B.K.cyl(taper, 1, 7), col, new T.Matrix4().compose(new T.Vector3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), q, new T.Vector3(r, len + r * 0.4, r)));
}
// 树冠团：里面一个略小的叶团打底，外面插一圈叶片卡（花树是花瓣卡），边缘才蓬松
const blob = (B, x, y, z, sx, sy, sz, col, w = 0.6, ry = 0, geo) => {
  B.p('leaf', geo || B.K.ICO, col, x, y, z, sx * 0.8, sy * 0.8, sz * 0.8, 0, ry, 0, { vy: [0.62, 1.06], w, wy: 1 });
  canopyCards(B, x, y, z, sx, sy, sz, col, w, ry);
};
function vary(T, hex, r, k = 0.12) { const c = new T.Color(hex); const f = 1 + (r() - 0.5) * 2 * k; c.multiplyScalar(f); return `#${c.getHexString()}`; }

// 松：曲干、平伸的枝，枝头一团团云片状针叶
function pine(B, ...a) { return B.tree(() => pineM(B, ...a)); }
function pineM(B, x, z, s = 1, o = {}) {
  const r = rng(Math.round(x * 131 + z * 71) + 7), T = B.T, y0 = o.y || 0;
  const pts = [[x, y0, z], [x + 0.06 * s, y0 + 0.7 * s, z + 0.02 * s], [x - 0.05 * s, y0 + 1.35 * s, z + 0.04 * s], [x + 0.03 * s, y0 + 1.9 * s, z]];
  for (let i = 0; i < 3; i++) limb(B, pts[i], pts[i + 1], (0.1 - i * 0.025) * s, '#6b4a34');
  const nb = B.low ? 3 : 5;
  for (let i = 0; i < nb; i++) {
    const h = 0.75 + (i / nb) * 1.0, a = i * 2.4 + r() * 0.6, L = (0.62 - i * 0.07 + r() * 0.12) * s;
    const t0 = Math.min(2, Math.floor(h / 0.65)), base = pts[t0];
    const bx = base[0], bz = base[2], by = y0 + h * s;
    const ex = bx + Math.cos(a) * L, ez = bz + Math.sin(a) * L, ey = by + 0.12 * s;
    limb(B, [bx, by, bz], [ex, ey, ez], 0.035 * s, '#5e4230');
    blob(B, ex, ey + 0.06 * s, ez, 0.44 * s, 0.15 * s, 0.38 * s, vary(T, '#3a6a46', r), 0.35, a);
    if (!B.low) blob(B, ex - Math.cos(a) * 0.1 * s, ey + 0.16 * s, ez - Math.sin(a) * 0.1 * s, 0.28 * s, 0.11 * s, 0.25 * s, vary(T, '#4f8a5c', r), 0.35, a);
  }
  blob(B, pts[3][0], y0 + 2.0 * s, pts[3][2], 0.42 * s, 0.2 * s, 0.4 * s, '#3d6e4a', 0.4);
  if (!B.low) blob(B, pts[3][0] + 0.05 * s, y0 + 2.14 * s, pts[3][2], 0.26 * s, 0.12 * s, 0.24 * s, '#467a52', 0.4);
  if (o.block !== false) B.circ(x, z, 0.12 * s);
}
// 垂柳

function ginkgo(B, ...a) { return B.tree(() => ginkgoM(B, ...a)); }
function ginkgoM(B, x, z, s = 1, o = {}) {
  const r = rng(Math.round(x * 59 + z * 83) + 5), T = B.T;
  limb(B, [x, 0, z], [x, 2.3 * s, z], 0.13 * s, '#5a4535', 0.55);
  const cols = ['#e6b43a', '#f0cb52', '#d99a2a', '#f2d46a'];
  const nb = B.low ? 8 : 15;
  for (let i = 0; i < nb; i++) {
    const t = i / nb, h = (1.2 + t * 1.6) * s, rad = Math.sin(Math.PI * (0.15 + t * 0.8)) * 0.75 * s, a = i * 2.39;
    blob(B, x + Math.cos(a) * rad * 0.7, h, z + Math.sin(a) * rad * 0.7, (0.36 + r() * 0.12) * s, (0.3 + r() * 0.08) * s, (0.36 + r() * 0.12) * s, vary(T, cols[i % 4], r, 0.05), 0.5);
  }
  if (o.block !== false) B.circ(x, z, 0.16 * s);
}
// 老槐：歪干、宽冠

function bareTree(B, ...a) { return B.tree(() => bareTreeM(B, ...a)); }
function bareTreeM(B, x, z, s = 1, o = {}) {
  const r = rng(Math.round(x * 7 + z * 11) + 23);
  const grow = (a, dir, len, rad, depth) => {
    const b = [a[0] + dir[0] * len, a[1] + dir[1] * len, a[2] + dir[2] * len];
    limb(B, a, b, rad, '#4a3c33', 0.7);
    if (depth <= 0) return;
    const nb = depth > 1 ? 3 : 2;
    for (let i = 0; i < nb; i++) {
      const th = r() * Math.PI * 2, sp = 0.45 + r() * 0.4;
      const d = [dir[0] + Math.cos(th) * sp, dir[1] * 0.75 + 0.15, dir[2] + Math.sin(th) * sp], l = Math.hypot(...d);
      grow(b, d.map(v => v / l), len * (0.62 + r() * 0.12), rad * 0.62, depth - 1);
    }
  };
  grow([x, 0, z], [0.08, 1, 0.03], 1.0 * s, 0.13 * s, B.low ? 2 : 3);
  if (o.block !== false) B.circ(x, z, 0.16 * s);
}
function shrub(B, x, z, s = 1, col = '#4f8a4a', y = 0) {
  const r = rng(Math.round(x * 31 + z * 17) + 29), T = B.T;
  for (let i = 0; i < 3; i++) blob(B, x + (r() - 0.5) * 0.3 * s, y + (0.18 + r() * 0.1) * s, z + (r() - 0.5) * 0.3 * s, 0.24 * s, 0.2 * s, 0.24 * s, vary(T, col, r), 0.2);
}
// 花丛（小花点）
function flowers(B, x0, z0, x1, z1, n, cols = ['#f49ab0', '#fff4d6', '#ffe28a', '#f7b6c8', '#ffffff'], seed = 1) {
  const r = rng(seed), K = B.K, T = B.T;
  B.bloom((x0 + x1) / 2, (z0 + z1) / 2, Math.min(2.2, Math.hypot(x1 - x0, z1 - z0) / 2), 0.2);
  // planted in drifts: a few patch centres, each with its own colour; a plant mostly takes the colour of the nearest patch
  const nd = Math.max(2, Math.min(cols.length + 2, Math.round(n / 7))), drifts = [];
  for (let i = 0; i < nd; i++) drifts.push([x0 + r() * (x1 - x0), z0 + r() * (z1 - z0), cols[i % cols.length]]);
  for (let i = 0; i < n; i++) {
    const x = x0 + r() * (x1 - x0), z = z0 + r() * (z1 - z0), s = 0.9 + r() * 0.65;
    let best = drifts[0], bd = 1e9;
    for (const d of drifts) { const dd = (d[0] - x) ** 2 + (d[1] - z) ** 2; if (dd < bd) { bd = dd; best = d; } }
    const col = r() < 0.86 ? best[2] : cols[Math.floor(r() * cols.length)];
    // a low leafy cushion (leaf cards round its edge) ...
    blob(B, x, 0.075 * s, z, 0.14 * s, 0.085 * s, 0.14 * s, vary(T, i % 3 ? '#5b8f45' : '#4f8240', r, 0.1), 0.12, r() * 6, K.ICO0);
    // ... with a crown of small flowers on top (flower cards, tinted by the vertex colour)
    if (K.CARDS) B.p('flowercard', K.CARDS[i % K.CARDS.length], vary(T, col, r, 0.05), x + (r() - 0.5) * 0.04, 0.155 * s, z + (r() - 0.5) * 0.04, 0.115 * s, 0.06 * s, 0.115 * s, 0, r() * 6, 0, { w: 0.2, wy: 1, vy: [0.92, 1.12] });
    else B.p('leaf', K.ICO1, col, x + 0.02, 0.14 * s, z, 0.06 * s, 0.04 * s, 0.06 * s, 0, 0, 0, { w: 0.15 });
  }
}
// 山石：几块变形的石头
// 法线按位置合并：非索引几何里同一位置的顶点共用面积加权的平均法线（光滑，没有接缝）
function weldNormals(T, g) {
  const P = g.attributes.position, n = P.count, acc = new Map(), keys = new Array(n);
  const key = i => `${Math.round(P.getX(i) * 1e4)},${Math.round(P.getY(i) * 1e4)},${Math.round(P.getZ(i) * 1e4)}`;
  for (let t = 0; t + 2 < n; t += 3) {
    const ax = P.getX(t), ay = P.getY(t), az = P.getZ(t);
    const ux = P.getX(t + 1) - ax, uy = P.getY(t + 1) - ay, uz = P.getZ(t + 1) - az, vx = P.getX(t + 2) - ax, vy = P.getY(t + 2) - ay, vz = P.getZ(t + 2) - az;
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (let q = 0; q < 3; q++) { const k = (keys[t + q] = key(t + q)), a = acc.get(k); if (a) { a[0] += nx; a[1] += ny; a[2] += nz; } else acc.set(k, [nx, ny, nz]); }
  }
  const N = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const a = acc.get(keys[i]), l = Math.hypot(a[0], a[1], a[2]) || 1; N[i * 3] = a[0] / l; N[i * 3 + 1] = a[1] / l; N[i * 3 + 2] = a[2] / l; }
  g.setAttribute('normal', new T.BufferAttribute(N, 3));
  return g;
}
function rockGeo(B, seed) {
  const K = B.K, T = B.T;
  K.rocks = K.rocks || [];
  if (!K.rocks[seed]) {
    const g = new T.IcosahedronGeometry(1, B.low ? 1 : 2), P = g.attributes.position, n = noiseFn(100 + seed, 8), n2 = noiseFn(150 + seed, 8), col = new Float32Array(P.count * 3);
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
      const a = n(x * 2 + 4, z * 2 + y * 1.3 + 4), b = n2(x * 5 + 1, y * 5 + z * 3 + 2);
      const k = 0.72 + 0.5 * a + 0.14 * (b - 0.5) - (y < -0.3 ? 0.25 * (-0.3 - y) : 0);
      P.setXYZ(i, x * k, y * k * 0.85, z * k);
      const c = Math.max(0.62, Math.min(1.08, 0.7 + 0.42 * a + 0.3 * (b - 0.5)));
      col.set([c, c, c], i * 3);
    }
    g.setAttribute('color', new T.BufferAttribute(col, 3));
    weldNormals(T, g);
    g.userData.shared = true;
    K.rocks[seed] = g;
  }
  return K.rocks[seed];
}
function rock(B, x, y, z, s, col = '#9a978c', ry = 0, seed = 0) { B.p('stone', rockGeo(B, seed % 5), col, x, y, z, s, s, s, 0, ry, 0, { ao: y < 0.4, cs: s >= 0.45 }); }
// 假山：一堆太湖石（中间有个洞的感觉），可在顶上种棵小松
function rockery(B, x, z, s = 1, o = {}) {
  const r = rng(Math.round(x * 13 + z * 7) + 31), T = B.T;
  const n = B.low ? 5 : 9;
  for (let i = 0; i < n; i++) {
    const a = i * 2.2 + r(), d = (i < 4 ? 0.55 : 0.25) * s * (0.6 + r() * 0.5), h = (i < 4 ? 0.3 : 0.75 + (i - 4) * 0.18) * s;
    rock(B, x + Math.cos(a) * d, h, z + Math.sin(a) * d * 0.8, (0.32 + r() * 0.2) * s * (i < 4 ? 1.1 : 0.8), vary(T, '#a19e94', r, 0.1), r() * 6, i);
  }
  if (o.pine) pine(B, x + 0.1 * s, z - 0.1 * s, 0.55 * s, { y: 1.2 * s, block: false });
  if (o.block !== false) B.circ(x, z, 0.75 * s);
}
// 荷叶荷花（池面上）

// 宫灯（立杆六角灯）：方石座，朱漆灯杆三道金箍，金托盘上一盏六角灯——六根金框、上下金边，
// 六角伞盖角尖朝上，每个角下挂一缕红穗，顶上金宝珠
function palaceLamp(B, x, z, s = 1, y = 0) {
  const K = B.K;
  const S = (mk, g, col, px, py, pz, sx, sy, sz, rx = 0, ry = 0, rz = 0, o) => B.p(mk, g, col, x + px * s, y + py * s, z + pz * s, sx * s, sy * s, sz * s, rx, ry, rz, o);
  S('marble', K.BOX, '#e4ddd0', 0, 0.04, 0, 0.24, 0.08, 0.24);
  S('marble', K.BOX, '#d6cebf', 0, 0.1, 0, 0.18, 0.04, 0.18);
  S('marble', K.BOX, '#ece6da', 0, 0.135, 0, 0.21, 0.03, 0.21);
  S('lacquer', K.cyl(0.8, 1, 8), '#5a1c16', 0, 0.52, 0, 0.032, 0.76, 0.032);
  for (const yy of [0.19, 0.6, 0.84]) S('gold', K.cyl(1, 1, 8), '#c9952e', 0, yy, 0, 0.037, 0.02, 0.037);
  S('gold', K.cyl(1, 0.45, 6), '#c9952e', 0, 0.915, 0, 0.11, 0.05, 0.11);
  S('lamp', K.cyl(1, 1, 6), '#e2442f', 0, 1.04, 0, 0.105, 0.2, 0.105);
  for (const yy of [0.94, 1.14]) S('gold', K.cyl(1, 1, 6), '#d9a83a', 0, yy, 0, 0.118, 0.022, 0.118);
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3, sa = Math.sin(a), ca = Math.cos(a);
    S('gold', K.BOX, '#b8862a', sa * 0.107, 1.04, ca * 0.107, 0.014, 0.2, 0.014, 0, a, 0);
    if (B.low) continue;
    B.at(x + sa * 0.155 * s, y + 1.172 * s, z + ca * 0.155 * s, a, () => B.p('gold', K.cone(5), '#d9a83a', 0, 0.016 * s, 0, 0.012 * s, 0.05 * s, 0.012 * s, 0.8, 0, 0));
    S('gold', K.SPH, '#e9b43c', sa * 0.158, 1.15, ca * 0.158, 0.012, 0.012, 0.012);
    S('cloth', K.cyl(0.35, 1, 5), '#c8302a', sa * 0.158, 1.09, ca * 0.158, 0.015, 0.1, 0.015);
  }
  S('gold', K.cyl(1, 1, 6), '#b8862a', 0, 1.163, 0, 0.158, 0.012, 0.158);
  S('gold', K.cone(6), '#c9952e', 0, 1.205, 0, 0.16, 0.08, 0.16);
  S('gold', K.SPH, '#e9b43c', 0, 1.262, 0, 0.028, 0.032, 0.028);
  S('gold', K.cone(6), '#e9b43c', 0, 1.31, 0, 0.012, 0.05, 0.012);
  B.lamp(x, y + 1.04 * s, z);
  B.circ(x, z, 0.1 * s);
}
// 檐下挂的圆灯笼
function hangLamp(B, x, y, z, s = 1) {
  const K = B.K;
  B.p('matte', K.BOX, '#3a2a22', x, y + 0.22 * s, z, 0.01, 0.16 * s, 0.01);
  B.p('gold', K.cyl(1, 1, 8), '#c9952e', x, y + 0.14 * s, z, 0.07 * s, 0.03 * s, 0.07 * s);
  B.p('lamp', K.SPH, '#e0392b', x, y, z, 0.13 * s, 0.13 * s, 0.13 * s);
  B.p('gold', K.cyl(1, 1, 8), '#c9952e', x, y - 0.13 * s, z, 0.06 * s, 0.03 * s, 0.06 * s);
  B.p('matte', K.BOX, '#d9a83a', x, y - 0.22 * s, z, 0.02 * s, 0.14 * s, 0.02 * s);
  B.lamp(x, y, z, '#ff9a55');
}
// 铜缸（吉祥缸）
function vat(B, x, z, s = 1, o = {}) {
  const K = B.K;
  B.p('marble', K.cyl(1, 1.08, 12), '#e4ddd0', x, 0.06 * s, z, 0.34 * s, 0.12 * s, 0.34 * s);
  B.p('bronze', K.cyl(1, 0.72, 18), '#8a6a3a', x, 0.36 * s, z, 0.33 * s, 0.48 * s, 0.33 * s);
  B.p('bronze', K.cyl(1, 1, 18), '#a8823f', x, 0.61 * s, z, 0.345 * s, 0.04 * s, 0.345 * s);
  B.p('matte', K.CIRC, o.water || '#2f5f66', x, 0.6 * s, z, 0.31 * s, 1, 0.31 * s, 0, 0, 0, { ao: false });
  for (const sx of [-1, 1]) B.p('bronze', K.TORUS, '#a8823f', x + sx * 0.33 * s, 0.45 * s, z, 0.06 * s, 0.06 * s, 0.06 * s, 0, Math.PI / 2, 0);
  if (o.fish) for (let i = 0; i < 3; i++) B.p('matte', K.SPH, i % 2 ? '#f08a3a' : '#f5c04a', x + Math.cos(i * 2) * 0.14 * s, 0.6 * s, z + Math.sin(i * 2) * 0.14 * s, 0.04 * s, 0.012, 0.018 * s, 0, i * 2, 0, { ao: false });
  B.circ(x, z, 0.34 * s);
}
// 大香炉（三足鼎 + 盖顶）
function burner(B, x, z, s = 1) {
  const K = B.K;
  B.p('marble', K.BOX, '#e4ddd0', x, 0.09 * s, z, 1.0 * s, 0.18 * s, 1.0 * s);
  B.p('marble', K.BOX, '#ece6da', x, 0.22 * s, z, 0.8 * s, 0.08 * s, 0.8 * s);
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + Math.PI / 2; B.p('bronze', K.cyl(0.7, 1, 8), '#7d5f34', x + Math.cos(a) * 0.22 * s, 0.38 * s, z + Math.sin(a) * 0.22 * s, 0.05 * s, 0.32 * s, 0.05 * s); }
  B.p('bronze', K.SPH, '#8a6a3a', x, 0.68 * s, z, 0.34 * s, 0.26 * s, 0.34 * s);
  B.p('bronze', K.cyl(1, 1, 16), '#a8823f', x, 0.86 * s, z, 0.3 * s, 0.04 * s, 0.3 * s);
  for (const sx of [-1, 1]) B.p('bronze', K.TORUS, '#a8823f', x + sx * 0.26 * s, 0.98 * s, z, 0.09 * s, 0.09 * s, 0.09 * s, 0, 0, sx > 0 ? -0.3 : Math.PI + 0.3);
  B.p('bronze', K.cone(8), '#8a6a3a', x, 1.02 * s, z, 0.26 * s, 0.24 * s, 0.26 * s);
  B.p('bronze', K.cyl(1, 1, 8), '#a8823f', x, 1.16 * s, z, 0.06 * s, 0.08 * s, 0.06 * s);
  B.p('gold', K.SPH, '#c9952e', x, 1.24 * s, z, 0.06 * s, 0.07 * s, 0.06 * s);
  B.block(x - 0.5 * s, z - 0.5 * s, x + 0.5 * s, z + 0.5 * s);
}
// 铜鹤
function crane(B, x, z, s = 1, ry = 0) {
  const K = B.K, c = '#7f6337';
  B.at(x, 0, z, ry, () => {
    B.p('marble', K.cyl(1, 1.1, 10), '#e4ddd0', 0, 0.08 * s, 0, 0.26 * s, 0.16 * s, 0.26 * s);
    for (const sx of [-1, 1]) B.p('bronze', K.cyl(1, 1, 5), c, sx * 0.05 * s, 0.38 * s, 0, 0.015 * s, 0.44 * s, 0.015 * s);
    B.p('bronze', K.SPH, c, 0, 0.68 * s, -0.02 * s, 0.11 * s, 0.13 * s, 0.2 * s, 0.25, 0, 0);
    B.p('bronze', K.BOX, '#6d5530', 0, 0.68 * s, -0.22 * s, 0.1 * s, 0.03 * s, 0.14 * s, -0.4, 0, 0);
    B.beam('bronze', [0, 0.74 * s, 0.12 * s], [0, 0.98 * s, 0.17 * s], 0.025 * s, c);
    B.beam('bronze', [0, 0.98 * s, 0.17 * s], [0, 1.1 * s, 0.12 * s], 0.022 * s, c);
    B.p('bronze', K.SPH, c, 0, 1.12 * s, 0.12 * s, 0.035 * s, 0.035 * s, 0.045 * s);
    B.p('bronze', K.cone(5), '#6d5530', 0, 1.12 * s, 0.2 * s, 0.012 * s, 0.1 * s, 0.012 * s, Math.PI / 2, 0, 0);
  });
  B.circ(x, z, 0.26 * s);
}
// 铜龟
function turtle(B, x, z, s = 1, ry = 0) {
  const K = B.K, c = '#7f6337';
  B.at(x, 0, z, ry, () => {
    B.p('marble', K.BOX, '#e4ddd0', 0, 0.08 * s, 0, 0.6 * s, 0.16 * s, 0.6 * s);
    B.p('bronze', K.SPH, c, 0, 0.3 * s, 0, 0.24 * s, 0.13 * s, 0.28 * s);
    B.p('bronze', K.SPH, '#6d5530', 0, 0.34 * s, 0, 0.2 * s, 0.11 * s, 0.24 * s);
    B.p('bronze', K.SPH, c, 0, 0.36 * s, 0.32 * s, 0.07 * s, 0.07 * s, 0.09 * s);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.p('bronze', K.SPH, c, sx * 0.18 * s, 0.22 * s, sz * 0.18 * s, 0.05 * s, 0.05 * s, 0.07 * s);
  });
  B.circ(x, z, 0.32 * s);
}
// 日晷
function sundial(B, x, z, s = 1) {
  const K = B.K;
  B.p('marble', K.BOX, '#e4ddd0', x, 0.12 * s, z, 0.5 * s, 0.24 * s, 0.5 * s);
  B.p('marble', K.cyl(0.8, 1, 10), '#ece6da', x, 0.42 * s, z, 0.12 * s, 0.36 * s, 0.12 * s);
  B.p('marble', K.cyl(1, 1, 24), '#f1ece2', x, 0.72 * s, z, 0.3 * s, 0.05 * s, 0.3 * s, -0.7, 0, 0);
  B.p('bronze', K.cyl(1, 1, 5), '#a8823f', x, 0.72 * s, z, 0.012 * s, 0.5 * s, 0.012 * s, -0.7 + Math.PI / 2, 0, 0);
  B.circ(x, z, 0.28 * s);
}
// 嘉量（小石亭里一件铜量器）
function jialiang(B, x, z, s = 1) {
  const K = B.K;
  B.p('marble', K.BOX, '#e4ddd0', x, 0.18 * s, z, 0.5 * s, 0.36 * s, 0.5 * s);
  B.p('bronze', K.cyl(1, 1, 12), '#8a6a3a', x, 0.5 * s, z, 0.14 * s, 0.22 * s, 0.14 * s);
  B.p('marble', K.BOX, '#ece6da', x, 0.66 * s, z, 0.46 * s, 0.05 * s, 0.46 * s);
  B.p('marble', K.cone(4), '#ece6da', x, 0.78 * s, z, 0.34 * s, 0.18 * s, 0.34 * s, 0, Math.PI / 4, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.p('marble', K.BOX, '#ece6da', x + sx * 0.18 * s, 0.5 * s, z + sz * 0.18 * s, 0.05 * s, 0.28 * s, 0.05 * s);
  B.circ(x, z, 0.28 * s);
}
// 石狮
function lion(B, x, z, ry = 0, flip = 1, s = 1) {
  const K = B.K, st = '#b9b2a4', st2 = '#a49c8f';
  B.at(x, 0, z, ry, () => {
    B.p('marble', K.BOX, '#ddd5c6', 0, 0.12 * s, 0, 0.42 * s, 0.24 * s, 0.56 * s);
    B.p('marble', K.BOX, '#cfc6b6', 0, 0.25 * s, 0, 0.46 * s, 0.03 * s, 0.6 * s);
    B.p('stone', K.SPH, st, 0, 0.4 * s, -0.06 * s, 0.15 * s, 0.14 * s, 0.2 * s);
    B.p('stone', K.SPH, st2, 0, 0.58 * s, 0.05 * s, 0.17 * s, 0.16 * s, 0.15 * s);
    B.p('stone', K.SPH, st, 0, 0.57 * s, 0.15 * s, 0.11 * s, 0.1 * s, 0.08 * s);
    for (const sx of [-1, 1]) {
      B.p('matte', K.SPH, '#3d362f', sx * 0.05 * s, 0.6 * s, 0.205 * s, 0.018 * s, 0.02 * s, 0.012 * s);
      B.p('stone', K.cyl(0.85, 1, 7), st, sx * 0.08 * s, 0.37 * s, 0.12 * s, 0.04 * s, 0.2 * s, 0.04 * s);
      B.p('stone', K.SPH, st2, sx * 0.11 * s, 0.71 * s, 0.04 * s, 0.045 * s, 0.055 * s, 0.045 * s);
    }
    B.p('stone', K.SPH, st2, flip * 0.14 * s, 0.33 * s, 0.21 * s, 0.07 * s, 0.065 * s, 0.07 * s);
  });
  B.circ(x, z, 0.32 * s);
}
// 青花花盆
function pot(B, x, z, flower = '#f4a9bd', s = 1.3) {
  const K = B.K;
  B.bloom(x, z, 0.16 * s, 0.4 * s);
  B.p('matte', K.cyl(1, 0.7, 12), '#eef1f6', x, 0.1 * s, z, 0.15 * s, 0.2 * s, 0.15 * s);
  B.p('matte', K.cyl(1, 1, 12), '#3b5ba5', x, 0.15 * s, z, 0.152 * s, 0.05 * s, 0.152 * s);
  B.p('matte', K.cyl(1, 1, 12), '#3b5ba5', x, 0.205 * s, z, 0.16 * s, 0.025 * s, 0.16 * s);
  B.p('leaf', K.ICO, '#4f8a4a', x, 0.3 * s, z, 0.17 * s, 0.13 * s, 0.17 * s, 0, 0, 0, { w: 0.2 });
  for (let i = 0; i < 7; i++) { const a = i * 0.9; B.p('leaf', K.ICO1, flower, x + Math.cos(a) * 0.1 * s, (0.36 + (i % 2) * 0.03) * s, z + Math.sin(a) * 0.1 * s, 0.055 * s, 0.045 * s, 0.055 * s, 0, 0, 0, { w: 0.25 }); }
  B.circ(x, z, 0.18 * s);
}
// 屏风（五扇）

function throne(B, x, z, s = 1, y = 0) {
  const K = B.K;
  B.at(x, y, z, 0, () => {
    B.p('lacquer', K.BOX, '#8e2a1e', 0, 0.06 * s, 0, 0.9 * s, 0.12 * s, 0.7 * s);
    B.p('gold', K.BOX, '#c9952e', 0, 0.14 * s, 0, 0.82 * s, 0.04 * s, 0.62 * s);
    B.p('gold', K.BOX, '#d9a83a', 0, 0.3 * s, -0.02 * s, 0.62 * s, 0.28 * s, 0.44 * s);
    B.p('cloth', K.BOX, '#e6c04a', 0, 0.46 * s, 0.02 * s, 0.56 * s, 0.05 * s, 0.38 * s);
    B.p('gold', K.BOX, '#c9952e', 0, 0.78 * s, -0.22 * s, 0.6 * s, 0.6 * s, 0.06 * s);
    B.p('gold', K.cyl(1, 1, 16), '#e9b43c', 0, 1.06 * s, -0.22 * s, 0.24 * s, 0.07 * s, 0.24 * s, Math.PI / 2, 0, 0);
    B.p('lacquer', K.BOX, '#a3271c', 0, 0.78 * s, -0.19 * s, 0.44 * s, 0.44 * s, 0.02 * s);
    for (const sx of [-1, 1]) {
      B.p('gold', K.BOX, '#c9952e', sx * 0.3 * s, 0.6 * s, 0, 0.05 * s, 0.26 * s, 0.4 * s);
      B.p('gold', K.cyl(1, 1, 10), '#e9b43c', sx * 0.3 * s, 0.74 * s, 0.03 * s, 0.035 * s, 0.4 * s, 0.035 * s, Math.PI / 2, 0, 0);
      B.p('gold', K.SPH, '#e9b43c', sx * 0.33 * s, 1.02 * s, -0.22 * s, 0.05 * s, 0.07 * s, 0.05 * s);
    }
    // 脚踏
    B.p('lacquer', K.BOX, '#8e2a1e', 0, 0.05 * s, 0.5 * s, 0.6 * s, 0.1 * s, 0.24 * s);
    B.p('gold', K.BOX, '#c9952e', 0, 0.105 * s, 0.5 * s, 0.56 * s, 0.012 * s, 0.2 * s);
  });
}
// 椅子（官帽椅）
function chair(B, x, z, ry = 0, s = 1, y = 0, col = '#6e4330') {
  const K = B.K;
  B.at(x, y, z, ry, () => {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.p('wood', K.BOX, col, sx * 0.17 * s, 0.2 * s, sz * 0.15 * s, 0.035 * s, 0.4 * s, 0.035 * s);
    B.p('wood', K.BOX, col, 0, 0.41 * s, 0, 0.42 * s, 0.04 * s, 0.36 * s);
    B.p('cloth', K.BOX, '#b8453a', 0, 0.44 * s, 0.01 * s, 0.36 * s, 0.025 * s, 0.3 * s);
    B.p('wood', K.BOX, col, 0, 0.7 * s, -0.16 * s, 0.3 * s, 0.5 * s, 0.03 * s);
    B.p('wood', K.BOX, col, 0, 0.96 * s, -0.16 * s, 0.48 * s, 0.03 * s, 0.04 * s);
    for (const sx of [-1, 1]) B.p('wood', K.BOX, col, sx * 0.19 * s, 0.6 * s, 0, 0.03 * s, 0.03 * s, 0.34 * s);
  });
}
// 茶桌 + 茶具

function well(B, x, z, s = 1) {
  const K = B.K;
  B.p('stone', K.cyl(1, 1.05, 16), '#8e8a83', x, 0.22 * s, z, 0.42 * s, 0.44 * s, 0.42 * s);
  B.p('matte', K.CIRC, '#1b2224', x, 0.43 * s, z, 0.3 * s, 1, 0.3 * s, 0, 0, 0, { ao: false });
  B.p('stone', K.cyl(1, 1, 16), '#9c978e', x, 0.45 * s, z, 0.44 * s, 0.04 * s, 0.44 * s);
  for (const sx of [-1, 1]) B.p('wood', K.BOX, '#5a4232', x + sx * 0.46 * s, 0.6 * s, z, 0.06 * s, 1.2 * s, 0.06 * s);
  B.p('wood', K.cyl(1, 1, 8), '#6a4e3a', x, 1.0 * s, z, 0.05 * s, 0.9 * s, 0.05 * s, 0, 0, Math.PI / 2);
  B.p('wood', K.BOX, '#4a3628', x, 0.75 * s, z, 0.01, 0.5 * s, 0.01);
  B.p('wood', K.cyl(1, 0.85, 8), '#6a4e3a', x, 0.5 * s, z, 0.07 * s, 0.1 * s, 0.07 * s);
  B.circ(x, z, 0.46 * s);
}

// ======================================================================
// 粒子（落花、落叶、雪、烟、喷泉、烟火）、水面、地面
// ======================================================================
const PVS = `attribute float size; attribute float rot; attribute vec4 pcol; varying vec4 vC; varying float vR; uniform float uScale;
void main() { vC = pcol; vR = rot; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = size * uScale / max(0.1, -mv.z); gl_Position = projectionMatrix * mv; }`;
// uTumble = 1（落花落叶）：转着转着翻面——沿自身一根轴压扁、背光那面暗一点，像在空中打旋
const PFS = `uniform sampler2D map; uniform float uTumble; varying vec4 vC; varying float vR;
void main() { vec2 p = gl_PointCoord - 0.5; float c = cos(vR), s = sin(vR); p = vec2(c * p.x - s * p.y, s * p.x + c * p.y);
  float tb = cos(vR * 1.37 + 0.6);
  p.x /= mix(1.0, max(abs(tb), 0.14), uTumble); p += 0.5;
  if (p.x < 0.0 || p.x > 1.0) discard;
  vec4 t = texture2D(map, p); gl_FragColor = vec4(vC.rgb * t.rgb * mix(1.0, 0.8 + 0.28 * tb, uTumble), vC.a * t.a); if (gl_FragColor.a < 0.004) discard;
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
function particleSystem(B, n, tex, add = false) {
  const T = B.T, geo = new T.BufferGeometry();
  const P = { n, pos: new Float32Array(n * 3), col: new Float32Array(n * 4), size: new Float32Array(n), rot: new Float32Array(n) };
  geo.setAttribute('position', new T.BufferAttribute(P.pos, 3));
  geo.setAttribute('pcol', new T.BufferAttribute(P.col, 4));
  geo.setAttribute('size', new T.BufferAttribute(P.size, 1));
  geo.setAttribute('rot', new T.BufferAttribute(P.rot, 1));
  const mat = new T.ShaderMaterial({ uniforms: { map: { value: tex }, uScale: { value: 500 }, uTumble: { value: 0 } }, vertexShader: PVS, fragmentShader: PFS, transparent: true, depthWrite: false, blending: add ? T.AdditiveBlending : T.NormalBlending });
  const pts = new T.Points(geo, mat);
  pts.frustumCulled = false;
  pts.userData.dynamic = true;
  const v2 = new T.Vector2();
  pts.onBeforeRender = (r, s, cam) => { r.getDrawingBufferSize(v2); mat.uniforms.uScale.value = v2.y / (2 * Math.tan(((cam.fov || 40) * Math.PI) / 360)); };
  B.root.add(pts);
  P.pts = pts;
  P.flush = () => { for (const k of ['position', 'pcol', 'size', 'rot']) geo.attributes[k].needsUpdate = true; };
  return P;
}
// 飘落：petal / leaf / snow，区域 [x0,z0,x1,z1]
function fallers(B, area, n, kind = 'petal', cols) {
  const K = B.K, T = B.T, tex = kind === 'snow' ? K.flake : kind === 'leaf' ? K.leafSp : K.petal;
  const P = particleSystem(B, B.low ? Math.ceil(n / 2) : n, tex);
  if (kind !== 'snow') P.pts.material.uniforms.uTumble.value = 1;
  const r = rng(n * 7 + 1), c = new T.Color(), cl = cols || (kind === 'snow' ? ['#ffffff'] : kind === 'leaf' ? ['#f0c24a', '#e6a832', '#f5d66a'] : ['#ffb7c8', '#ffd1dc', '#ffffff']);
  const st = [];
  const [x0, z0, x1, z1] = area, top = kind === 'snow' ? 7 : 3.2;
  const spawn = (i, first) => {
    st[i] = { vy: kind === 'snow' ? 0.5 + r() * 0.5 : 0.25 + r() * 0.3, ph: r() * 6.28, sw: 0.2 + r() * 0.4, rs: (r() - 0.5) * 3, land: 0 };
    P.pos[i * 3] = x0 + r() * (x1 - x0); P.pos[i * 3 + 1] = first ? r() * top : top; P.pos[i * 3 + 2] = z0 + r() * (z1 - z0);
    c.set(cl[i % cl.length]);
    P.col.set([c.r, c.g, c.b, kind === 'snow' ? 0.85 : 0.95], i * 4);
    P.size[i] = kind === 'snow' ? 0.07 + r() * 0.06 : 0.1 + r() * 0.06;
  };
  for (let i = 0; i < P.n; i++) spawn(i, true);
  B.onUpdate((t, dt) => {
    for (let i = 0; i < P.n; i++) {
      const s = st[i];
      if (P.pos[i * 3 + 1] <= 0.02) { s.land += dt; P.col[i * 4 + 3] = Math.max(0, 0.95 - s.land * 0.3); if (s.land > 3) spawn(i, false); continue; }
      P.pos[i * 3 + 1] -= s.vy * dt;
      P.pos[i * 3] += Math.sin(t * 1.3 + s.ph) * s.sw * dt + 0.08 * dt;
      P.pos[i * 3 + 2] += Math.cos(t * 0.9 + s.ph) * s.sw * 0.6 * dt;
      P.rot[i] += s.rs * dt;
    }
    P.flush();
  });
  return P;
}
// 烟：一缕缕上升、变大、变淡；可开关
function smoke(B, x, y, z, o = {}) {
  const K = B.K, T = B.T, n = o.n || 26, P = particleSystem(B, n, K.puff), r = rng(Math.round(x * 3 + z * 7) + 5);
  const life = o.life || 4.5, c = new T.Color(o.color || '#e8e4de');
  const st = [];
  let on = o.on !== false, acc = 0, next = 0;
  for (let i = 0; i < n; i++) { st[i] = { age: 99 }; P.col[i * 4 + 3] = 0; }
  B.onUpdate((t, dt) => {
    acc += dt;
    if (on && acc > next) { acc = 0; next = life / n; const i = st.findIndex(s => s.age >= life); if (i >= 0) { st[i] = { age: 0, dx: (r() - 0.5) * 0.1, dz: (r() - 0.5) * 0.1, ph: r() * 6 }; P.pos.set([x, y, z], i * 3); P.rot[i] = r() * 6; } }
    for (let i = 0; i < n; i++) {
      const s = st[i];
      if (s.age >= life) { P.col[i * 4 + 3] = 0; continue; }
      s.age += dt;
      const k = s.age / life;
      P.pos[i * 3] += (s.dx + Math.sin(t + s.ph) * 0.05 + (o.drift || 0.06)) * dt;
      P.pos[i * 3 + 1] += (o.rise || 0.32) * dt * (1 - k * 0.4);
      P.pos[i * 3 + 2] += s.dz * dt;
      P.size[i] = (o.s0 || 0.25) + k * (o.s1 || 1.0);
      P.col.set([c.r, c.g, c.b, (o.alpha || 0.42) * Math.sin(Math.PI * Math.min(1, k * 1.4 + 0.05)) * (1 - k)], i * 4);
      P.rot[i] += dt * 0.3;
    }
    P.flush();
  });
  return { set(v) { on = !!v; } };
}
// 湖底：深处暗青，岛岸一圈浅（模糊的岛影）

function woodRail(B, p0, p1, y, hh = 0.32, col = '#a3271c') {
  const K = B.K, L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
  if (L < 0.05) return;
  const ry = Math.atan2(p1[0] - p0[0], p1[1] - p0[1]) - Math.PI / 2, n = Math.max(1, Math.round(L / 0.55));
  B.at((p0[0] + p1[0]) / 2, y, (p0[1] + p1[1]) / 2, ry, () => {
    for (let i = 0; i <= n; i++) B.p('lacquer', K.BOX, col, -L / 2 + (L * i) / n, hh / 2 + 0.02, 0, 0.05, hh + 0.04, 0.05);
    B.p('lacquer', K.BOX, col, 0, hh, 0, L, 0.035, 0.05);
    B.p('lacquer', K.BOX, col, 0, 0.05, 0, L, 0.035, 0.04);
    B.p('lacquer', K.BOX, col, 0, hh * 0.55, 0, L, 0.025, 0.03);
    if (!B.low) { const m = Math.round(L / 0.11); for (let i = 1; i < m; i++) B.p('lacquer', K.BOX, col, -L / 2 + (L * i) / m, hh * 0.3, 0, 0.018, hh * 0.45, 0.018); }
  });
}
// 码头：石台（局部矩形）面高 h；四角拴船石；可走

function stool(B, x, z, s = 1, y = 0, col = '#3f7a9a') {
  const K = B.K;
  B.p('matte', K.cyl(0.82, 0.82, 14), '#f1ede4', x, y + 0.2 * s, z, 0.17 * s, 0.34 * s, 0.17 * s);
  B.p('matte', K.SPH, '#f1ede4', x, y + 0.2 * s, z, 0.19 * s, 0.17 * s, 0.19 * s);
  for (const yy of [0.06, 0.34]) B.p('matte', K.cyl(1, 1, 14), col, x, y + yy * s, z, 0.165 * s, 0.035 * s, 0.165 * s);
  B.p('cloth', K.cyl(1, 1, 14), '#c0473a', x, y + 0.385 * s, z, 0.15 * s, 0.03 * s, 0.15 * s);
}
// 随墙门：墙上开的门洞（两边墙垛 + 门楼小顶 + 两扇开着的门）。局部 x 沿墙，门洞宽 w

function jar(B, x, z, s = 1, col = '#6e4a34', lid = true, y = 0) {
  const K = B.K;
  B.p('matte', K.SPH, col, x, y + 0.2 * s, z, 0.17 * s, 0.2 * s, 0.17 * s);
  B.p('matte', K.cyl(1, 1, 10), shadeHex(B.T, col, 0.8), x, y + 0.38 * s, z, 0.09 * s, 0.06 * s, 0.09 * s);
  if (lid) B.p('cloth', K.cyl(1, 0.9, 10), '#c9b07a', x, y + 0.42 * s, z, 0.1 * s, 0.03 * s, 0.1 * s);
}
// 竹匾（簸箕）放在矮凳上，晒着药材

function waterMesh(B, shape, o = {}) {
  const T = B.T, K = B.K;
  const lake = !o.color; // 指定了颜色的是地上的水洼，仍用老的平面水；其余是湖、池：风格化湖水（waterfx.js）
  if (lake) { noteWater(B, shape, o); if (!B.lakeMat) B.lakeMat = lakeMaterial(B, o); }
  else if (!B.waterMat) {
    const nm = K.waterN.clone();
    nm.repeat.set(0.35, 0.35);
    nm.wrapS = nm.wrapT = T.RepeatWrapping;
    B.waterMat = new T.MeshStandardMaterial({ color: o.color || '#3d7f8f', roughness: 0.07, metalness: 0.08, normalMap: nm, normalScale: new T.Vector2(0.32, 0.32), transparent: true, opacity: o.opacity ?? 0.84, envMapIntensity: 1.35 });
    B.onUpdate(t => { nm.offset.set(t * 0.012, t * 0.008); });
    B.disposers.push(() => nm.dispose());
  }
  let g;
  if (shape.kind === 'ellipse') { g = new T.CircleGeometry(1, 48); g.scale(shape.a, shape.b, 1); g.translate(shape.x, -shape.z, 0); }
  else if (shape.kind === 'rect') { g = new T.PlaneGeometry(shape.x1 - shape.x0, shape.z1 - shape.z0); g.translate((shape.x0 + shape.x1) / 2, -(shape.z0 + shape.z1) / 2, 0); }
  else { const sh = new T.Shape(shape.pts.map(([x, z]) => new T.Vector2(x, -z))); g = new T.ShapeGeometry(sh, 24); }
  g.rotateX(-Math.PI / 2);
  // 世界坐标做 UV（法线贴图按米平铺）
  const p = g.attributes.position, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { uv[i * 2] = p.getX(i); uv[i * 2 + 1] = p.getZ(i); }
  g.setAttribute('uv', new T.BufferAttribute(uv, 2));
  const m = new T.Mesh(g, lake ? B.lakeMat : B.waterMat);
  m.position.y = o.y ?? 0.045;
  if (lake) noteLakeMesh(B, m);
  m.receiveShadow = true;
  m.name = 'water';
  B.root.add(m);
  if (o.list !== false) B.water.push(shape.kind === 'poly' ? { kind: 'rect', x0: Math.min(...shape.pts.map(q => q[0])), x1: Math.max(...shape.pts.map(q => q[0])), z0: Math.min(...shape.pts.map(q => q[1])), z1: Math.max(...shape.pts.map(q => q[1])) } : shape);
  return m;
}

// ---------- 地面画布：砖、石板、草、土、水底、柔和阴影 ----------
function groundPainter(B, o = {}) {
  const T = B.T, b = B.info.bounds, pad = o.pad ?? 1.4;
  const X0 = b.x0 - pad, X1 = b.x1 + pad, Z0 = b.z0 - pad, Z1 = b.z1 + pad;
  const ppu = o.ppu || (B.low ? 24 : 44);
  const W = X1 - X0, D = Z1 - Z0;
  const cv = document.createElement('canvas');
  cv.width = Math.round(W * ppu); cv.height = Math.round(D * ppu);
  const g = cv.getContext('2d');
  const X = x => (x - X0) * ppu, Z = z => (z - Z0) * ppu, U = v => v * ppu;
  const r = rng(o.seed || 77);
  const c = new T.Color();
  const tint = (hex, k) => { c.set(hex); const f = 1 + k; return `rgb(${Math.min(255, Math.round(c.r ** (1 / 2.2) * 255 * f))},${Math.min(255, Math.round(c.g ** (1 / 2.2) * 255 * f))},${Math.min(255, Math.round(c.b ** (1 / 2.2) * 255 * f))})`; };
  const G = {
    g, X, Z, U, r, X0, Z0, X1, Z1, ppu,
    shapePath(s) {
      g.beginPath();
      if (s.rect) g.rect(X(s.rect[0]), Z(s.rect[1]), U(s.rect[2] - s.rect[0]), U(s.rect[3] - s.rect[1]));
      else if (s.ell) g.ellipse(X(s.ell[0]), Z(s.ell[1]), U(s.ell[2]), U(s.ell[3]), 0, 0, Math.PI * 2);
      else if (s.poly) { s.poly.forEach(([x, z], i) => (i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z)))); g.closePath(); }
    },
    clip(s, fn) { g.save(); G.shapePath(s); g.clip(); fn(); g.restore(); },
    fill(s, col) { g.fillStyle = col; G.shapePath(s); g.fill(); },
    // 方砖：每块深浅不一，砖缝 + 一点斜光倒角
    bricks(s, { size = 0.9, col = '#cdbf9f', v = 0.1, seam = 'rgba(92,72,48,0.32)', stagger = true, bevel = true, wet = 0 } = {}) {
      const bb = s.rect || [X0, Z0, X1, Z1];
      G.clip(s, () => {
        const sz = U(size), lw = Math.max(1, sz * 0.05);
        for (let z = Math.floor(bb[1] / size) * size; z < bb[3]; z += size) {
          const off = stagger && Math.round(z / size) % 2 ? size / 2 : 0;
          for (let x = Math.floor(bb[0] / size) * size - off; x < bb[2]; x += size) {
            g.fillStyle = tint(col, (r() - 0.5) * 2 * v);
            g.fillRect(X(x), Z(z), sz, sz);
            if (bevel) {
              g.fillStyle = 'rgba(255,250,235,0.16)'; g.fillRect(X(x), Z(z) + sz - lw * 1.6, sz, lw * 1.2); g.fillRect(X(x) + sz - lw * 1.6, Z(z), lw * 1.2, sz);
              g.fillStyle = 'rgba(60,45,30,0.12)'; g.fillRect(X(x), Z(z) + lw * 0.4, sz, lw); g.fillRect(X(x) + lw * 0.4, Z(z), lw, sz);
            }
            if (wet && r() < wet) { g.fillStyle = 'rgba(70,80,90,0.16)'; g.beginPath(); g.ellipse(X(x + size * (0.2 + r() * 0.6)), Z(z + size * (0.2 + r() * 0.6)), sz * (0.2 + r() * 0.4), sz * (0.12 + r() * 0.2), r() * 3, 0, Math.PI * 2); g.fill(); }
          }
        }
        g.strokeStyle = seam; g.lineWidth = lw; g.beginPath();
        for (let z = Math.floor(bb[1] / size) * size; z <= bb[3]; z += size) {
          g.moveTo(X(bb[0]), Z(z)); g.lineTo(X(bb[2]), Z(z));
          const off = stagger && Math.round(z / size) % 2 ? size / 2 : 0;
          for (let x = Math.floor(bb[0] / size) * size - off; x <= bb[2]; x += size) { g.moveTo(X(x), Z(z)); g.lineTo(X(x), Z(z + size)); }
        }
        g.stroke();
      });
    },
    // 大石板（御路、甬道）
    slabs(s, { w = 1.2, h = 0.7, col = '#e3dac6', v = 0.06, seam = 'rgba(120,100,70,0.35)' } = {}) {
      G.bricks(s, { size: 1, col, v, seam, stagger: false, bevel: true });
      void w; void h;
    },
    // 草地：平滑深浅片区 + 草叶笔触 + 小花（groundfx.js）
    grass(s, o = {}) { paintGrass(G, s, o); },
    dirt(s, col = '#b59c76') { G.clip(s, () => { G.fill(s, col); for (let i = 0; i < 3000; i++) { g.fillStyle = i % 2 ? 'rgba(90,70,45,0.12)' : 'rgba(240,225,190,0.12)'; g.beginPath(); g.arc(r() * cv.width, r() * cv.height, U(0.04 + r() * 0.12), 0, 7); g.fill(); } }); },
    // 水底：中间深、岸边浅
    bed(s, deep = '#2f6c78', shallow = '#9bb7a0') {
      G.clip(s, () => {
        const cx = s.ell ? s.ell[0] : (s.rect ? (s.rect[0] + s.rect[2]) / 2 : s.poly.reduce((a, p) => a + p[0], 0) / s.poly.length);
        const cz = s.ell ? s.ell[1] : (s.rect ? (s.rect[1] + s.rect[3]) / 2 : s.poly.reduce((a, p) => a + p[1], 0) / s.poly.length);
        const rr = s.ell ? Math.max(s.ell[2], s.ell[3]) : 8;
        const gr = g.createRadialGradient(X(cx), Z(cz), U(rr * 0.15), X(cx), Z(cz), U(rr));
        gr.addColorStop(0, deep); gr.addColorStop(0.75, '#4f8a88'); gr.addColorStop(1, shallow);
        g.fillStyle = gr; G.shapePath(s); g.fill();
      });
      g.save(); g.strokeStyle = 'rgba(120,110,90,0.55)'; g.lineWidth = U(0.12); G.shapePath(s); g.stroke(); g.restore();
    },
    // 小路：一串踏步石
    steps(pts, w = 0.5, col = '#e4dccb') {
      g.fillStyle = col;
      for (let i = 0; i < pts.length - 1; i++) {
        const [ax, az] = pts[i], [bx, bz] = pts[i + 1], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / 0.7));
        for (let k = 0; k < n; k++) { const t = (k + 0.5) / n; g.beginPath(); g.ellipse(X(ax + (bx - ax) * t), Z(az + (bz - az) * t), U(w * 0.55), U(w * 0.4), r(), 0, Math.PI * 2); g.fill(); }
      }
    },
    // 只留多边形以内（岛），其余挖空成透明（露出下面的湖底和水面）
    cutOutside(pts) {
      g.save(); g.globalCompositeOperation = 'destination-in'; g.fillStyle = '#000';
      G.shapePath({ poly: pts }); g.fill(); g.restore();
    },
    // 落地阴影：建筑、墙脚压一圈柔和暗影
    ao(rects, blur = 0.5, alpha = 0.45) {
      g.save();
      g.shadowColor = `rgba(50,35,20,${alpha})`; g.shadowBlur = U(blur);
      g.fillStyle = `rgba(50,35,20,${alpha})`;
      for (const q of rects) {
        if (q.length === 3) { g.beginPath(); g.arc(X(q[0]), Z(q[1]), U(q[2]), 0, Math.PI * 2); g.fill(); }
        else g.fillRect(X(q[0]), Z(q[1]), U(q[2] - q[0]), U(q[3] - q[1]));
      }
      g.restore();
    },
    // 收尾：地面网格 + 台座（分层土石 + 倒悬的岩基）
    finish(fo = {}) {
      scatterTufts(B, G, cv, fo.base || 0);
      const tex = new T.CanvasTexture(cv);
      tex.colorSpace = T.SRGBColorSpace;
      tex.anisotropy = B.low ? 4 : (B.ctx.maxAniso || 8);
      const mat = new T.MeshStandardMaterial({ map: tex, roughness: fo.rough ?? 0.9, metalness: 0, envMapIntensity: fo.env ?? 1, alphaTest: fo.alpha ? 0.5 : 0 });
      const m = new T.Mesh(new T.PlaneGeometry(W, D), mat);
      m.rotation.x = -Math.PI / 2;
      m.position.set((X0 + X1) / 2, 0, (Z0 + Z1) / 2);
      m.receiveShadow = true;
      m.name = 'ground';
      B.root.add(m);
      const K = B.K, cx = (X0 + X1) / 2, cz = (Z0 + Z1) / 2;
      const y0 = fo.base || 0;
      const layers = [[y0 - 0.14, y0 - 0.004, fo.edge || '#9c8a68'], [y0 - 0.5, y0 - 0.14, '#b4a284'], [y0 - 0.9, y0 - 0.5, '#8d7a62']];
      for (const [a, bb, col] of layers) B.p('stone', K.BOX, col, cx, (a + bb) / 2, cz, W + 0.02, bb - a, D + 0.02, 0, 0, 0, { ao: false, uvk: 0.6 });
      if (fo.island !== false) {
        const geo = new T.CylinderGeometry(1, 0.22, 1, 4, 4, true).toNonIndexed();
        geo.rotateY(Math.PI / 4);
        const P = geo.attributes.position, n = noiseFn(91, 8);
        for (let i = 0; i < P.count; i++) {
          const y = P.getY(i);
          if (y < 0.49) { const k = 1 + (n(P.getX(i) * 3 + 8, P.getZ(i) * 3 + y * 4 + 8) - 0.5) * 0.25; P.setX(i, P.getX(i) * k); P.setZ(i, P.getZ(i) * k); }
        }
        geo.computeVertexNormals();
        B.p('stone', geo, '#7d6c5a', cx, y0 - 0.9 - 2.6, cz, W * 0.707 * 1.0, 5.2, D * 0.707 * 1.0, 0, 0, 0, { ao: false, uvk: 0.5, vy: [0.55, 1.05] });
      }
      return { tex, mat, mesh: m };
    },
  };
  G.fill({ rect: [X0, Z0, X1, Z1] }, o.base || '#d8c9a6');
  return G;
}


function noCast(f) { return function (B, ...a) { const p = B.nocast; B.nocast = true; try { return f(B, ...a); } finally { B.nocast = p; } }; }

// ---------- 额外抄来的花木、陈设 ----------
// weeping willow: a stout, leaning trunk forks low into limbs that arch up and out; a low, wide dome sits on
// their tips; twigs fan over the dome, fall from its rim in a long curtain that flares outward, and a short
// inner ring fills the gap under it (old blocky strips only if the kit has no twig cards)
// weeping willow: a stout, leaning trunk forks low into limbs that arch up and out under a low, wide crown made
// of twigs alone: sprays arch over the top and shoulders, a long curtain falls from the rim and flares outward, a
// short inner ring fills the gap under it. A small dull mass inside keeps the crown from being see-through
function willow(B, ...a) { return B.tree(() => willowM(B, ...a)); }
function willowM(B, x, z, s = 1, o = {}) {
  const r = rng(Math.round(x * 97 + z * 53) + 3), T = B.T, K = B.K;
  const ln = r() * Math.PI * 2, lx = Math.cos(ln) * 0.17 * s, lz = Math.sin(ln) * 0.17 * s;
  const knee = [x + lx * 0.4, 0.5 * s, z + lz * 0.4], fork = [x + lx, 0.98 * s, z + lz];
  limb(B, [x, 0, z], knee, 0.14 * s, '#5f4a36', 0.88);
  limb(B, knee, fork, 0.12 * s, '#665039', 0.8);
  if (!B.low) for (let i = 0; i < 3; i++) { const a = ln + 1.2 + i * 2.1 + r() * 0.4; limb(B, [x, 0.2 * s, z], [x + Math.cos(a) * 0.25 * s, 0, z + Math.sin(a) * 0.25 * s], 0.06 * s, '#5f4a36', 0.6); }
  const cx = fork[0] + lx * 0.4, cz = fork[2] + lz * 0.4, nl = B.low ? 3 : 5;
  for (let i = 0; i < nl; i++) {
    const a = ln + (i / nl) * Math.PI * 2 + (r() - 0.5) * 0.5, R = (0.5 + r() * 0.2) * s;
    const mid = [fork[0] + Math.cos(a) * R * 0.42, (1.45 + r() * 0.12) * s, fork[2] + Math.sin(a) * R * 0.42];
    const tip = [cx + Math.cos(a) * R, (1.78 + r() * 0.14) * s, cz + Math.sin(a) * R];
    limb(B, fork, mid, 0.06 * s, '#665039'); limb(B, mid, tip, 0.036 * s, '#6b5440');
  }
  B.p('leaf', K.ICO, '#5b8642', cx, 1.84 * s, cz, 0.34 * s, 0.13 * s, 0.34 * s, 0, 0, 0, { vy: [0.62, 1.0], w: 0.45, wy: 1 });
  const twig = (px, py, pz, L, phi, tilt, col, cell, wk, deep) => {
    if (willowArc(B, px, py, pz, L, -phi, col, cell, tilt, wk, deep)) return;
    if (!willowTwig(B, px, py, pz, L * 0.27, L, -phi, col, cell, tilt, wk) && tilt < 0.6)
      B.p('leaf', K.BOX, col, px, py - L / 2, pz, 0.05 * s, L, 0.02 * s, 0, phi, 0, { w: 1.4, wy: -1, vy: [1.05, 0.85] });
  };
  const n1 = B.low ? 6 : 13, n2 = B.low ? 7 : 18, nc = B.low ? 14 : 34, ni = B.low ? 4 : 10;
  for (let i = 0; i < n1; i++) {
    const phi = (i / n1) * Math.PI * 2 + r() * 0.4, rr = (0.03 + r() * 0.16) * s;
    twig(cx + Math.cos(phi) * rr, (2.1 + r() * 0.06) * s, cz + Math.sin(phi) * rr, (0.66 + r() * 0.2) * s, phi, 0.75 + r() * 0.25, vary(T, '#b4d680', r, 0.06), i % 4, 0.6, true);
  }
  for (let i = 0; i < n2; i++) {
    const phi = (i / n2) * Math.PI * 2 + r() * 0.35, rr = (0.26 + r() * 0.2) * s;
    twig(cx + Math.cos(phi) * rr, (1.98 + r() * 0.08) * s, cz + Math.sin(phi) * rr, (0.72 + r() * 0.24) * s, phi, 0.4 + r() * 0.25, vary(T, i % 2 ? '#a9d077' : '#9ac46b', r, 0.06), (i + 1) % 4, 0.9, true);
  }
  for (let i = 0; i < nc; i++) {
    const phi = (i / nc) * Math.PI * 2 + r() * 0.22, rr = (0.6 + r() * 0.28) * s;
    twig(cx + Math.cos(phi) * rr, (1.82 + r() * 0.16) * s, cz + Math.sin(phi) * rr, (1.05 + r() * 0.55) * s, phi, 0.02 + r() * 0.1, vary(T, i % 2 ? '#a3cc74' : '#86b85f', r, 0.06), i % 4, 1.4);
  }
  for (let i = 0; i < ni; i++) {
    const phi = (i / ni) * Math.PI * 2 + r() * 0.5, rr = (0.28 + r() * 0.2) * s;
    twig(cx + Math.cos(phi) * rr, 1.86 * s, cz + Math.sin(phi) * rr, (0.7 + r() * 0.3) * s, phi, 0.1 + r() * 0.15, vary(T, '#7fae58', r, 0.06), (i + 2) % 4, 1.2);
  }
  if (o.block !== false) B.circ(x, z, 0.13 * s);
}
// 花树（海棠、桃、玉兰）：枝头花团，夹几团绿叶
function screen(B, x, z, w = 2.4, h = 1.6, ry = 0) {
  const K = B.K;
  B.at(x, 0, z, ry, () => {
    B.p('lacquer', K.BOX, '#7a2219', 0, 0.06, 0, w + 0.1, 0.12, 0.3);
    const n = 5, pw = w / n;
    for (let i = 0; i < n; i++) {
      const cx = -w / 2 + pw * (i + 0.5), hh = h * (i === 2 ? 1 : i === 1 || i === 3 ? 0.92 : 0.84);
      B.p('gold', K.BOX, '#c9952e', cx, 0.12 + hh / 2, 0, pw - 0.02, hh, 0.06);
      B.p('paint', K.BOX, '#ffffff', cx, 0.12 + hh * 0.52, 0.01, pw - 0.1, hh * 0.78, 0.06, 0, 0, 0, { uvr: [0.33, 0.25, 0.67, 0.5] });
      B.p('gold', K.BOX, '#e9b43c', cx, 0.12 + hh + 0.04, 0, pw - 0.04, 0.08, 0.07);
    }
  });
}

// ======================================================================
// C 线新增：按需生成的贴图（花墙、西洋窗、水流）
// ======================================================================
const rgbK = (hex, k = 1, a = 1) => { const n = parseInt(hex.slice(1), 16); return `rgba(${Math.min(255, Math.round((n >> 16) * k))},${Math.min(255, Math.round(((n >> 8) & 255) * k))},${Math.min(255, Math.round((n & 255) * k))},${a})`; };
const TEXGEN = {
  // 镂空花墙立面：一张图 = 2×2 米墙面，按世界坐标投影（u 横向重复，v = 离地高度 / 2）
  // 0–0.40 下碱灰砖 | 0.40–0.50 石腰线 | 0.50–1.45 套环花格（镂空） | 1.45–1.60 石带 | 1.60–1.84 砖檐带 | 1.84 以上被压顶盖住
  fwall(K) {
    const N = 512, cv = K.cvs(N), g = cv.getContext('2d'), r = rng(808);
    const Y = y => (1 - y / 2) * N, X = x => (x / 2) * N, U = v => (v / 2) * N;
    const courses = (y0, y1, ch, col, vr = 0.14) => {
      g.fillStyle = rgbK(col, 0.72); g.fillRect(0, Y(y1), N, Y(y0) - Y(y1));
      let row = 0;
      for (let y = y0; y < y1 - 1e-4; y += ch, row++) {
        const top = Math.min(y + ch, y1), off = row % 2 ? 0.12 : 0;
        for (let x = -off; x < 2; x += 0.24) {
          g.fillStyle = rgbK(col, 1 - vr / 2 + r() * vr);
          g.fillRect(X(x) + 1.5, Y(top) + 1.5, X(0.24) - 3, Y(y) - Y(top) - 3);
        }
      }
    };
    courses(0, 0.4, 0.08, '#8f8a82');
    g.fillStyle = '#d8d2c6'; g.fillRect(0, Y(0.5), N, U(0.1));
    g.fillStyle = 'rgba(60,50,40,0.35)'; g.fillRect(0, Y(0.4) - 3, N, 3);
    g.fillStyle = 'rgba(255,255,250,0.45)'; g.fillRect(0, Y(0.5), N, 2);
    g.fillStyle = '#dad4c8'; g.fillRect(0, Y(1.6), N, U(0.15));
    g.fillStyle = 'rgba(255,255,250,0.5)'; g.fillRect(0, Y(1.6), N, 2);
    g.fillStyle = 'rgba(60,50,40,0.3)'; g.fillRect(0, Y(1.45) - 3, N, 3);
    courses(1.6, 1.84, 0.08, '#a29c92', 0.1);
    for (let x = 0.125; x < 2; x += 0.25) {           // 砖檐带上的小团花
      g.fillStyle = '#d3ccbf'; g.beginPath(); g.arc(X(x), Y(1.72), U(0.045), 0, 7); g.fill();
      g.strokeStyle = 'rgba(70,60,50,0.5)'; g.lineWidth = 2; g.stroke();
    }
    g.fillStyle = '#7a7570'; g.fillRect(0, 0, N, Y(1.84));
    // 花格：先整段挖空，再画实心的套环、竖档、中心四瓣花
    g.clearRect(0, Y(1.45), N, Y(0.5) - Y(1.45));
    const solid = (dx, dy, c, w) => {
      g.strokeStyle = c; g.fillStyle = c; g.lineWidth = U(w);
      g.beginPath();
      for (let x = 0; x <= 2.001; x += 0.5) { g.moveTo(X(x) + dx, Y(0.5)); g.lineTo(X(x) + dx, Y(1.45)); }
      g.moveTo(0, Y(0.515) + dy); g.lineTo(N, Y(0.515) + dy); g.moveTo(0, Y(1.435) + dy); g.lineTo(N, Y(1.435) + dy);
      for (let i = 0; i < 8; i++) {
        const cx = 0.125 + i * 0.25;
        for (let j = 0; j < 4; j++) {
          const cy = 0.5 + 0.2375 * (j + 0.5);
          g.moveTo(X(cx + 0.093) + dx, Y(cy) + dy); g.arc(X(cx) + dx, Y(cy) + dy, U(0.093), 0, Math.PI * 2);
          g.moveTo(X(cx - 0.125) + dx, Y(cy) + dy); g.lineTo(X(cx - 0.093) + dx, Y(cy) + dy);
          g.moveTo(X(cx + 0.093) + dx, Y(cy) + dy); g.lineTo(X(cx + 0.125) + dx, Y(cy) + dy);
          g.moveTo(X(cx) + dx, Y(cy - 0.119) + dy); g.lineTo(X(cx) + dx, Y(cy - 0.093) + dy);
          g.moveTo(X(cx) + dx, Y(cy + 0.093) + dy); g.lineTo(X(cx) + dx, Y(cy + 0.119) + dy);
        }
      }
      g.stroke();
      for (let i = 0; i < 8; i++) for (let j = 0; j < 4; j++) {
        const cx = 0.125 + i * 0.25, cy = 0.5 + 0.2375 * (j + 0.5);
        for (let q = 0; q < 4; q++) { const a = q * Math.PI / 2 + Math.PI / 4; g.beginPath(); g.arc(X(cx + Math.cos(a) * 0.028) + dx, Y(cy + Math.sin(a) * 0.028) + dy, U(0.025), 0, 7); g.fill(); }
      }
    };
    solid(2, 2, 'rgba(52,46,40,0.9)', 0.042);
    solid(0, 0, '#c3bdb1', 0.036);
    g.strokeStyle = 'rgba(255,255,248,0.4)'; g.lineWidth = 1.5;
    for (let i = 0; i < 8; i++) for (let j = 0; j < 4; j++) { const cx = 0.125 + i * 0.25, cy = 0.5 + 0.2375 * (j + 0.5); g.beginPath(); g.arc(X(cx) - 1, Y(cy) - 1, U(0.093), Math.PI * 0.9, Math.PI * 1.6); g.stroke(); }
    K.fwall = K.tex(cv);
  },
  // 西洋窗图集（512×256，四块 128 宽）：拱窗 | 拱门 | 圆窗 | 钟面；另一张发光遮罩（玻璃亮，窗棂暗）
  xwin(K) {
    const cv = K.cvs(512, 256), g = cv.getContext('2d'), ev = K.cvs(512, 256), e = ev.getContext('2d');
    e.fillStyle = '#000'; e.fillRect(0, 0, 512, 256);
    const stone = '#efe9de', glass = '#33424c';
    const archPath = (c, x0, y0, w, h) => { const rr = w / 2; c.beginPath(); c.moveTo(x0, y0 + h); c.lineTo(x0, y0 + rr); c.arc(x0 + rr, y0 + rr, rr, Math.PI, 0); c.lineTo(x0 + w, y0 + h); c.closePath(); };
    const panes = (x0, y0, w, h, cols, rows, lw) => {
      archPath(g, x0, y0, w, h); g.fillStyle = glass; g.fill();
      archPath(e, x0, y0, w, h); e.fillStyle = '#ffd59a'; e.fill();
      const gr = g.createLinearGradient(x0, y0, x0 + w, y0 + h); gr.addColorStop(0, 'rgba(200,225,240,0.32)'); gr.addColorStop(0.5, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(160,190,210,0.18)');
      archPath(g, x0, y0, w, h); g.fillStyle = gr; g.fill();
      for (const c of [g, e]) {
        c.save(); archPath(c, x0, y0, w, h); c.clip();
        c.strokeStyle = c === g ? '#e9e2d4' : '#000'; c.lineWidth = lw; c.beginPath();
        for (let i = 1; i < cols; i++) { c.moveTo(x0 + (w * i) / cols, y0 + w / 2); c.lineTo(x0 + (w * i) / cols, y0 + h); }
        for (let j = 1; j < rows; j++) { const y = y0 + w / 2 + ((h - w / 2) * j) / rows; c.moveTo(x0, y); c.lineTo(x0 + w, y); }
        for (let k = 1; k < 4; k++) { const a = Math.PI + (Math.PI * k) / 4; c.moveTo(x0 + w / 2, y0 + w / 2); c.lineTo(x0 + w / 2 + Math.cos(a) * w, y0 + w / 2 + Math.sin(a) * w); }
        c.moveTo(x0, y0 + w / 2); c.lineTo(x0 + w, y0 + w / 2);
        c.stroke(); c.restore();
      }
    };
    // ① 高拱窗：石券、拱心石、窗台
    archPath(g, 8, 6, 112, 240); g.fillStyle = stone; g.fill();
    g.strokeStyle = 'rgba(120,105,85,0.55)'; g.lineWidth = 2; g.stroke();
    panes(22, 22, 84, 214, 3, 5, 4);
    g.fillStyle = '#f7f2ea'; g.fillRect(54, 4, 20, 24); g.strokeStyle = 'rgba(120,105,85,0.5)'; g.strokeRect(54, 4, 20, 24);
    g.fillStyle = '#e2dacb'; g.fillRect(4, 238, 120, 16);
    // ② 拱门：上半玻璃，下半木板（米白漆）
    archPath(g, 132, 4, 120, 252); g.fillStyle = stone; g.fill();
    panes(146, 18, 92, 150, 4, 3, 4);
    g.fillStyle = '#e8dcc4'; g.fillRect(146, 168, 92, 84);
    g.strokeStyle = '#b9a98c'; g.lineWidth = 3; g.strokeRect(152, 176, 36, 68); g.strokeRect(196, 176, 36, 68);
    g.fillStyle = '#c9a24a'; g.fillRect(189, 196, 6, 18);
    g.strokeStyle = '#d9cfbe'; g.lineWidth = 4; g.beginPath(); g.moveTo(192, 64); g.lineTo(192, 252); g.stroke();
    e.fillStyle = '#000'; e.fillRect(146, 168, 92, 84); e.fillRect(190, 64, 4, 104);
    // ③ 圆窗（牛眼窗）：石圈 + 四块拱心石
    g.fillStyle = stone; g.beginPath(); g.arc(320, 128, 58, 0, Math.PI * 2); g.fill();
    for (let k = 0; k < 4; k++) { const a = (k * Math.PI) / 2; g.save(); g.translate(320 + Math.cos(a) * 52, 128 + Math.sin(a) * 52); g.rotate(a); g.fillStyle = '#f8f3ea'; g.fillRect(-9, -11, 18, 22); g.restore(); }
    g.fillStyle = glass; g.beginPath(); g.arc(320, 128, 42, 0, Math.PI * 2); g.fill();
    e.fillStyle = '#ffd59a'; e.beginPath(); e.arc(320, 128, 42, 0, Math.PI * 2); e.fill();
    for (const c of [g, e]) { c.strokeStyle = c === g ? '#e9e2d4' : '#000'; c.lineWidth = 4; c.beginPath(); for (let k = 0; k < 4; k++) { const a = (k * Math.PI) / 4; c.moveTo(320 - Math.cos(a) * 42, 128 - Math.sin(a) * 42); c.lineTo(320 + Math.cos(a) * 42, 128 + Math.sin(a) * 42); } c.stroke(); c.beginPath(); c.arc(320, 128, 18, 0, Math.PI * 2); c.stroke(); }
    // ④ 钟面：白珐琅、金圈、刻度、两根指针
    g.fillStyle = '#c9952e'; g.beginPath(); g.arc(448, 128, 60, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#f1cf6a'; g.beginPath(); g.arc(448, 128, 54, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fbf8f0'; g.beginPath(); g.arc(448, 128, 47, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#2b2a33'; for (let k = 0; k < 12; k++) { const a = (k * Math.PI) / 6; g.lineWidth = k % 3 ? 2 : 4; g.beginPath(); g.moveTo(448 + Math.cos(a) * 36, 128 + Math.sin(a) * 36); g.lineTo(448 + Math.cos(a) * 44, 128 + Math.sin(a) * 44); g.stroke(); }
    g.lineWidth = 4; g.beginPath(); g.moveTo(448, 128); g.lineTo(448 + 20, 128 - 14); g.stroke();
    g.lineWidth = 2.5; g.beginPath(); g.moveTo(448, 128); g.lineTo(448 - 6, 128 - 34); g.stroke();
    g.fillStyle = '#c9952e'; g.beginPath(); g.arc(448, 128, 4, 0, Math.PI * 2); g.fill();
    K.xwin = K.tex(cv, true, false);
    K.xwinE = K.tex(ev, true, false);
  },
  // 水柱的流动纹（alphaMap）：竖向深浅不一的条纹，可平铺
  streak(K) {
    const cv = K.cvs(64, 256), g = cv.getContext('2d'), r = rng(313);
    g.fillStyle = '#5a5a5a'; g.fillRect(0, 0, 64, 256);
    for (let i = 0; i < 70; i++) { const x = r() * 64, w = 1 + r() * 4, y = r() * 256, h = 40 + r() * 140, a = 0.3 + r() * 0.6; g.fillStyle = `rgba(255,255,255,${a})`; g.fillRect(x, y, w, h); g.fillRect(x, y - 256, w, h); }
    K.streak = K.tex(cv, false, true);
  },
  // 烟火火星：紧凑的亮点 + 一圈很淡的光晕
  spark(K) {
    const n = 32, cv = K.cvs(n), g = cv.getContext('2d');
    const gr = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,0.92)'); gr.addColorStop(0.55, 'rgba(255,255,255,0.4)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, n, n);
    K.spark = K.tex(cv, true, false);
  },
};

// 共享的小几何：平面、宝瓶栏杆柱、石瓶、半球、半穹（内凹、带瓦楞的贝壳）、半圆盆、三棱
function kgeo(B, name) {
  const K = B.K, T = B.T;
  if (K[name]) return K[name];
  let g;
  const lathe = (pts, seg) => new T.LatheGeometry(pts.map(([r, y]) => new T.Vector2(r, y)), seg);
  if (name === 'PLANE') g = new T.PlaneGeometry(1, 1);
  else if (name === 'BALU') g = lathe([[0.5, 0], [0.5, 0.08], [0.28, 0.16], [0.56, 0.42], [0.6, 0.52], [0.4, 0.68], [0.24, 0.8], [0.46, 0.9], [0.46, 1]], 6); // 上下两头压在扶手、地栿里，不封口
  else if (name === 'URN') g = lathe([[0.42, 0], [0.42, 0.06], [0.22, 0.12], [0.2, 0.2], [0.5, 0.34], [0.62, 0.5], [0.56, 0.66], [0.34, 0.76], [0.3, 0.82], [0.46, 0.86], [0.46, 0.9], [0.12, 0.94], [0.1, 1], [0.001, 1]], B.low ? 7 : 8);
  else if (name === 'HEMI') g = new T.SphereGeometry(1, B.low ? 12 : 18, B.low ? 5 : 8, 0, Math.PI * 2, 0, Math.PI / 2);
  else if (name === 'SHELL') {
    // 半穹：z ≤ 0 的四分之一球，翻成朝里（从正面看得见凹面），放射状瓦楞
    g = new T.SphereGeometry(1, B.low ? 12 : 20, B.low ? 5 : 8, Math.PI, Math.PI, 0, Math.PI / 2);
    const P = g.attributes.position;
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i), rr = Math.hypot(x, z), ph = Math.atan2(-z, x);
      const f = 1 - 0.1 * Math.pow(Math.abs(Math.sin(ph * 4.5)), 0.7) * Math.min(1, rr * 1.6);
      P.setXYZ(i, -x * f, y, z * f);
    }
    g.computeVertexNormals();
  }
  else if (name === 'HCYL') g = new T.CylinderGeometry(1, 0.8, 1, B.low ? 8 : 14, 1, false, -Math.PI / 2, Math.PI);
  else if (name === 'RIDGE') {
    g = new T.BufferGeometry();
    const p = [-0.5, 0, -0.5, -0.5, 0, 0.5, -0.5, 1, 0, 0.5, 0, -0.5, 0.5, 1, 0, 0.5, 0, 0.5];
    const ix = [0, 1, 2, 3, 4, 5, 0, 2, 4, 0, 4, 3, 1, 5, 4, 1, 4, 2, 0, 3, 5, 0, 5, 1];
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix);
    g = g.toNonIndexed(); g.computeVertexNormals();
  }
  g.userData.shared = true;
  return (K[name] = g);
}
// 拱券板：外框矩形（宽 2·ow，高 top）中间挖半圆拱洞（半径 hw），沿 z 挤出 depth；拱脚在 y=0
function archGeo(B, hw, ow, top, depth) {
  const T = B.T, K = B.K, key = `ARCH|${hw}|${ow}|${top}|${depth}|${B.low}`;
  if (K[key]) return K[key];
  const s = new T.Shape();
  s.moveTo(-ow, 0); s.lineTo(-hw, 0); s.absarc(0, 0, hw, Math.PI, 0, true); s.lineTo(ow, 0); s.lineTo(ow, top); s.lineTo(-ow, top); s.lineTo(-ow, 0);
  const g = new T.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: B.low ? 8 : 14 });
  g.translate(0, 0, -depth / 2);
  g.userData.shared = true;
  return (K[key] = g);
}
// 拱圈（券石带）：内半径 r0、外半径 r1 的半环
function archRingGeo(B, r0, r1, depth) {
  const T = B.T, K = B.K, key = `RING|${r0}|${r1}|${depth}|${B.low}`;
  if (K[key]) return K[key];
  const s = new T.Shape();
  s.moveTo(-r1, 0); s.absarc(0, 0, r1, Math.PI, 0, true); s.lineTo(r0, 0); s.absarc(0, 0, r0, 0, Math.PI, false); s.lineTo(-r1, 0);
  const g = new T.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: B.low ? 8 : 14 });
  g.translate(0, 0, -depth / 2);
  g.userData.shared = true;
  return (K[key] = g);
}
// 弓形山花（弧顶三角楣）：底宽 2·w，拱高 h，挤出 depth
function pedimentGeo(B, w, h, depth) {
  const T = B.T, K = B.K, key = `PED|${w}|${h}|${depth}`;
  if (K[key]) return K[key];
  const R = (w * w + h * h) / (2 * h), cy = h - R, a = Math.asin(w / R);
  const s = new T.Shape();
  s.moveTo(-w, 0); s.lineTo(w, 0); s.absarc(0, cy, R, Math.PI / 2 - a, Math.PI / 2 + a, false); s.lineTo(-w, 0);
  const g = new T.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 10 });
  g.translate(0, 0, -depth / 2);
  g.userData.shared = true;
  return (K[key] = g);
}
// 沿折线扫一个截面：pts 折线（世界 x,z），nrm 每点向外的法向，prof 截面 [[外移 d, 高 y], ...]
function sweepGeo(T, pts, nrm, prof) {
  const pos = [];
  for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < prof.length - 1; j++) {
    const P = (k, q) => [pts[k][0] + nrm[k][0] * prof[q][0], prof[q][1], pts[k][1] + nrm[k][1] * prof[q][0]];
    const a = P(i, j), b = P(i + 1, j), c = P(i + 1, j + 1), d = P(i, j + 1);
    pos.push(...a, ...c, ...b, ...a, ...d, ...c);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}
// 几何合并（同属性的几何拼成一个，自带 UV）
function mergeGeos(T, list) {
  let n = 0; for (const g of list) n += (g.index ? g.index.count : g.attributes.position.count);
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2);
  let o = 0;
  for (const g0 of list) { const g = g0.index ? g0.toNonIndexed() : g0; const c = g.attributes.position.count; pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); if (g.attributes.uv) uv.set(g.attributes.uv.array, o * 2); o += c; g.dispose(); if (g !== g0) g0.dispose(); }
  const out = new T.BufferGeometry();
  out.setAttribute('position', new T.BufferAttribute(pos, 3)); out.setAttribute('normal', new T.BufferAttribute(nor, 3)); out.setAttribute('uv', new T.BufferAttribute(uv, 2));
  out.computeBoundingSphere();
  return out;
}
// 贴在墙面上的一块图（自带 UV 的平面，朝 +z 再绕 y 转 ry）
function panel(B, mk, x, y, z, w, h, ry, uvr, col = '#ffffff') { B.p(mk, kgeo(B, 'PLANE'), col, x, y, z, w, h, 1, 0, ry || 0, 0, { uvr, ao: false }); }
const XW = { arch: [0, 0, 0.25, 1], door: [0.25, 0, 0.5, 1], round: [0.5, 0.25, 0.75, 0.75], clock: [0.75, 0.25, 1, 0.75] };
const FL = uvf => ({ uvm: 'flat', uvf });

// 圆亭的琉璃攒尖顶：凹曲面（车削），檐口瓦当一圈，望板，八道脊
function roundRoof(B, R, H, o = {}) {
  const T = B.T, K = B.K, low = B.low, seg = low ? 14 : 24, col = o.color || '#3a6f9a', dark = shadeHex(T, col, 0.62), n = low ? 5 : 8;
  const rad = v => Math.max(0.05, R * Math.pow(1 - v, 1.55));
  const key = `RROOF|${R}|${H}|${seg}`;
  if (!K[key]) { const pts = []; for (let i = 0; i <= n; i++) { const v = i / n; pts.push(new T.Vector2(rad(v), H * v)); } K[key] = new T.LatheGeometry(pts, seg); K[key].userData.shared = true; }
  B.p('tile', K[key], col, 0, 0, 0, 1, 1, 1, 0, 0, 0, { uvm: 'own', uvr: [0, 0, Math.round(R * 6), 1.5] });
  B.p('eave', K.cyl(1, 1, seg, true), col, 0, -0.05, 0, R + 0.004, 0.1, R + 0.004, 0, 0, 0, { uvm: 'own', uvr: [0, 0.5, Math.round(R * 10), 1] });
  B.p('matte', K.CIRC, '#4a3a52', 0, -0.1, 0, R, 1, R, Math.PI, 0, 0, { ao: false });
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + Math.PI / 8, P = v => [Math.cos(a) * (rad(v) + 0.02), H * v + 0.03, Math.sin(a) * (rad(v) + 0.02)];
    for (let j = 0; j < 4; j++) B.beam('tile', P(j / 4.4), P((j + 1) / 4.4), 0.04, dark, 0.05, FL([0.125, 0.5]));
  }
}

// ---------- 镂空花墙（万花阵） ----------
// 两点 a→b，墙身一块 fwall 盒子 + 砖压顶 + 三角瓦脊；每隔约 1.8 一个砖垛
function flowerWall(B, a, b, o = {}) {
  const K = B.K, h = o.h ?? 1.84, th = o.th ?? 0.26;
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (L < 0.05) return;
  const ry = Math.atan2(b[0] - a[0], b[1] - a[1]) - Math.PI / 2;
  B.at((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2, ry, () => {
    B.p('fwall', K.BOX, '#ffffff', 0, h / 2, 0, L, h, th);
    B.p('brick', K.BOX, '#77736d', 0, h + 0.035, 0, L + 0.08, 0.07, th + 0.16, 0, 0, 0, { ao: false });
    B.p('brick', kgeo(B, 'RIDGE'), '#5f5c58', 0, h + 0.07, 0, L + 0.04, 0.13, th + 0.1, 0, 0, 0, { ao: false });
    const n = Math.max(1, Math.round(L / 1.8));
    for (let i = 0; i <= n; i++) {
      const x = -L / 2 + (L * i) / n;
      B.p('brick', K.BOX, '#a39d93', x, (h + 0.1) / 2, 0, 0.3, h + 0.1, th + 0.1);
      B.p('brick', K.BOX, '#6f6b66', x, h + 0.13, 0, 0.38, 0.06, th + 0.18, 0, 0, 0, { ao: false });
      if (!B.low) B.p('stone', K.ICO0, '#bcb5a8', x, h + 0.22, 0, 0.09, 0.1, 0.09, 0, 0, 0, { ao: false });
    }
  });
}

// ---------- 西式宝瓶栏杆（汉白玉）：两头方柱、上下扶手 ----------
function balustrade(B, p0, p1, y = 0, o = {}) {
  const K = B.K, low = B.low, hh = o.h ?? 0.42;
  const L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
  if (L < 0.12) return;
  const ry = Math.atan2(p1[0] - p0[0], p1[1] - p0[1]) - Math.PI / 2, sp = low ? 0.4 : 0.28;
  B.at((p0[0] + p1[0]) / 2, y, (p0[1] + p1[1]) / 2, ry, () => {
    B.p('marble', K.BOX, '#e4ded1', 0, 0.045, 0, L, 0.09, 0.2);
    B.p('marble', K.BOX, '#f4efe7', 0, hh - 0.035, 0, L + 0.02, 0.07, 0.19);
    const n = Math.max(1, Math.round((L - 0.2) / sp));
    for (let i = 0; i < n; i++) {
      const x = -L / 2 + 0.1 + ((L - 0.2) * (i + 0.5)) / n;
      if (low) B.p('marble', K.BOX, '#efe9df', x, (hh - 0.16) / 2 + 0.09, 0, 0.07, hh - 0.16, 0.07);
      else B.p('marble', kgeo(B, 'BALU'), '#efe9df', x, 0.09, 0, 0.13, hh - 0.16, 0.13);
    }
    if (o.posts !== false) for (const sx of [-1, 1]) {
      B.p('marble', K.BOX, '#ebe5d9', sx * L / 2, (hh + 0.04) / 2, 0, 0.17, hh + 0.04, 0.23);
      B.p('marble', K.BOX, '#f6f1e9', sx * L / 2, hh + 0.05, 0, 0.21, 0.04, 0.27);
    }
  });
}
// 石瓶（带座），可插花
function urn(B, x, z, s = 1, y = 0, flower) {
  const K = B.K;
  if (flower) B.bloom(x, z, 0.2 * s, y + 0.78 * s);
  B.p('marble', K.BOX, '#e7e1d5', x, y + 0.08 * s, z, 0.3 * s, 0.16 * s, 0.3 * s);
  B.p('marble', kgeo(B, 'URN'), '#f1ebe1', x, y + 0.16 * s, z, 0.34 * s, 0.5 * s, 0.34 * s);
  if (flower) { B.p('leaf', K.ICO0, '#4f7a3c', x, y + 0.7 * s, z, 0.2 * s, 0.14 * s, 0.2 * s, 0, 0, 0, { w: 0.2 }); for (let i = 0; i < 5; i++) { const a = i * 1.26; B.p('leaf', K.ICO0, flower, x + Math.cos(a) * 0.1 * s, y + (0.78 + (i % 2) * 0.04) * s, z + Math.sin(a) * 0.1 * s, 0.06 * s, 0.05 * s, 0.06 * s, 0, a, 0, { w: 0.25 }); } }
}

// ---------- 花木 ----------
// 菊花丛：一团叶 + 几朵花
function mum(B, x, z, s, r, cols) {
  const K = B.K, T = B.T;
  B.bloom(x, z, 0.22 * s, 0.3 * s);
  B.p('leaf', K.ICO0, vary(T, '#4c7638', r, 0.12), x, 0.15 * s, z, 0.23 * s, 0.16 * s, 0.23 * s, 0, r() * 6, 0, { w: 0.22 });
  const n = 2 + (r() < 0.55 ? 1 : 0);
  for (let i = 0; i < n; i++) B.p('leaf', K.ICO0, vary(T, cols[(i + Math.floor(r() * 2)) % cols.length], r, 0.06), x + (r() - 0.5) * 0.26 * s, (0.28 + r() * 0.08) * s, z + (r() - 0.5) * 0.26 * s, 0.075 * s, 0.05 * s, 0.075 * s, 0, r() * 6, 0, { w: 0.32 });
}
// 桂花：圆冠深绿，枝间点点金黄
function osmanthus(B, x, z, s = 1, o = {}) {
  const r = rng(Math.round(x * 71 + z * 37) + 3), T = B.T, K = B.K, y0 = o.y || 0;
  limb(B, [x, y0, z], [x + 0.04 * s, y0 + 0.62 * s, z], 0.08 * s, '#5b4535');
  const nb = o.nb || (B.low ? 5 : 8);
  for (let i = 0; i < nb; i++) {
    const a = i * 2.39 + r(), d = (i ? 0.28 + r() * 0.12 : 0) * s, h = y0 + (0.95 + (i % 3) * 0.2 + r() * 0.1) * s;
    blob(B, x + Math.cos(a) * d, h, z + Math.sin(a) * d, (0.36 + r() * 0.1) * s, (0.3 + r() * 0.06) * s, (0.36 + r() * 0.1) * s, vary(T, i % 2 ? '#35603a' : '#40703f', r), 0.35, 0, o.nb ? K.ICO0 : undefined);
  }
  const nf = o.nb ? 5 : B.low ? 0 : 12;
  for (let i = 0; i < nf; i++) { const a = r() * 6.28, d = (0.2 + r() * 0.36) * s; B.p('leaf', K.ICO0, i % 3 ? '#f2c94c' : '#f7dd7a', x + Math.cos(a) * d, y0 + (0.9 + r() * 0.55) * s, z + Math.sin(a) * d, 0.045 * s, 0.04 * s, 0.045 * s, 0, 0, 0, { w: 0.35 }); }
  if (o.block !== false) B.circ(x, z, 0.14 * s);
}
// 红枫：斜干分枝，枝头红橙叶团
function maple(B, ...a) { return B.tree(() => mapleM(B, ...a)); }
function mapleM(B, x, z, s = 1, o = {}) {
  const r = rng(Math.round(x * 53 + z * 29) + 17), T = B.T;
  const t1 = [x + 0.08 * s, 0.9 * s, z - 0.03 * s];
  limb(B, [x, 0, z], t1, 0.09 * s, '#4e3b30');
  const cols = ['#c8432c', '#e0662e', '#b8332a', '#ec8a3a', '#d4552c'], nb = B.low ? 3 : 5;
  for (let i = 0; i < nb; i++) {
    const a = i * (Math.PI * 2 / nb) + r() * 0.5, L = (0.45 + r() * 0.2) * s;
    const e = [t1[0] + Math.cos(a) * L, (1.4 + r() * 0.35) * s, t1[2] + Math.sin(a) * L];
    limb(B, t1, e, 0.045 * s, '#4e3b30');
    blob(B, e[0], e[1], e[2], (0.34 + r() * 0.1) * s, (0.26 + r() * 0.06) * s, (0.34 + r() * 0.1) * s, vary(T, cols[i % 5], r, 0.06), 0.45);
    if (!B.low) blob(B, e[0] - Math.cos(a) * 0.2 * s, e[1] + 0.12 * s, e[2] - Math.sin(a) * 0.2 * s, 0.24 * s, 0.2 * s, 0.24 * s, vary(T, cols[(i + 2) % 5], r, 0.06), 0.45, 0, B.K.ICO0);
  }
  blob(B, t1[0], 1.82 * s, t1[2], 0.32 * s, 0.24 * s, 0.32 * s, '#d0502c', 0.45);
  if (o.block !== false) B.circ(x, z, 0.12 * s);
}
// 修剪成圆锥 / 圆球的紫杉（西洋花园）
// clipped box hedge along a circle arc from angle a0 to a1 (world angle: x = cos, z = sin), rounded ends
function hedgeArc(B, cx, cz, R, a0, a1, col = '#3f6b3a', w = 0.22, h = 0.27) {
  const T = B.T, K = B.K, seg = Math.max(6, Math.round((a1 - a0) * R * (B.low ? 6 : 12)));
  const g = new T.TorusGeometry(R, w / 2, B.low ? 5 : 8, seg, a1 - a0);
  g.rotateX(-Math.PI / 2);
  B.p('leaf', g, col, cx, h / 2, cz, 1, h / w, 1, 0, -a1, 0, { w: 0.03, vy: [0.72, 1.06] });
  for (const a of [a0, a1]) B.p('leaf', K.SPH, col, cx + Math.cos(a) * R, h / 2, cz + Math.sin(a) * R, w / 2, h / 2, w / 2, 0, 0, 0, { w: 0.03, vy: [0.72, 1.06] });
}
// flower cushions planted in a ring sector, two loose rows
function ringFlowers(B, cx, cz, r0, r1, a0, a1, n, cols, seed) {
  const r = rng(seed), K = B.K, T = B.T;
  for (let i = 0; i < n; i++) {
    const a = a0 + ((i + 0.5) / n) * (a1 - a0) + (r() - 0.5) * 0.08, d = (i % 2 ? r0 + 0.08 : r1 - 0.08) + (r() - 0.5) * 0.1;
    const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, s = 0.95 + r() * 0.45, col = cols[(i >> 1) % cols.length];
    blob(B, x, 0.075 * s, z, 0.14 * s, 0.085 * s, 0.14 * s, vary(T, i % 3 ? '#5b8f45' : '#4f8240', r, 0.1), 0.12, r() * 6, K.ICO0);
    if (K.CARDS) B.p('flowercard', K.CARDS[i % K.CARDS.length], vary(T, col, r, 0.05), x, 0.155 * s, z, 0.115 * s, 0.06 * s, 0.115 * s, 0, r() * 6, 0, { w: 0.2, wy: 1, vy: [0.92, 1.12] });
  }
}
function topiary(B, x, z, s = 1, ball = false) {
  const K = B.K;
  B.p('marble', K.cyl(1, 0.8, 8), '#e2dccf', x, 0.14 * s, z, 0.24 * s, 0.28 * s, 0.24 * s);
  if (ball) B.p('leaf', K.ICO, '#3c6638', x, 0.62 * s, z, 0.34 * s, 0.34 * s, 0.34 * s, 0, 0, 0, { w: 0.08 });
  else B.p('leaf', K.cone(9), '#35603a', x, 0.85 * s, z, 0.3 * s, 1.15 * s, 0.3 * s, 0, 0, 0, { w: 0.1, wy: 1 });
  B.circ(x, z, 0.24 * s);
}

// ---------- 宫灯杆、灯串、餐桌 ----------
// 高杆挂灯：汉白玉座、朱漆杆、挑杆、圆灯笼
function lampPole(B, x, z, y0 = 0, h = 2.25, dir = 0) {
  const K = B.K;
  B.p('marble', K.BOX, '#e4ded2', x, y0 + 0.08, z, 0.26, 0.16, 0.26);
  B.p('lacquer', K.cyl(0.8, 1, 7), '#8e2a1e', x, y0 + h / 2, z, 0.035, h, 0.035);
  B.p('gold', K.SPH, '#e0b040', x, y0 + h + 0.03, z, 0.05, 0.05, 0.05);
  const ax = Math.cos(dir) * 0.3, az = Math.sin(dir) * 0.3;
  B.beam('lacquer', [x, y0 + h - 0.12, z], [x + ax, y0 + h - 0.08, z + az], 0.025, '#8e2a1e');
  hangLamp(B, x + ax, y0 + h - 0.42, z + az, 0.95);
  B.circ(x, z, 0.1);
}
// 两点间一条垂下的灯串（小圆灯笼，红黄相间）
function lanternString(B, a, b, n, sag = 0.3) {
  const K = B.K, seg = 8, P = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t];
  for (let i = 0; i < seg; i++) B.beam('matte', P(i / seg), P((i + 1) / seg), 0.012, '#3a2a22');
  for (let i = 0; i < n; i++) {
    const [x, y, z] = P((i + 0.5) / n), c = i % 3 === 1 ? '#f2b630' : '#e0392b';
    B.p('matte', K.BOX, '#3a2a22', x, y - 0.06, z, 0.008, 0.1, 0.008);
    B.p('gold', K.cyl(1, 1, 6), '#c9952e', x, y - 0.12, z, 0.04, 0.02, 0.04);
    B.p('lamp', K.SPH, c, x, y - 0.21, z, 0.085, 0.095, 0.085);
    B.p('gold', K.cyl(1, 1, 6), '#c9952e', x, y - 0.3, z, 0.035, 0.018, 0.035);
    B.p('matte', K.BOX, '#d9a83a', x, y - 0.36, z, 0.012, 0.08, 0.012);
  }
}
// 宴桌：桌面 + 桌布（四边垂下）+ 中间一条锦带；杯盘、月饼、果品、烛台
function banquetTable(B, x0, x1, z0, z1, y, o = {}) {
  const K = B.K, W = x1 - x0, D = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, th = 0.5, along = W > D;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.p('wood', K.BOX, '#4a2c1e', cx + sx * (W / 2 - 0.08), y + th / 2, cz + sz * (D / 2 - 0.08), 0.05, th, 0.05);
  B.p('wood', K.BOX, '#5a3524', cx, y + th - 0.02, cz, W, 0.04, D);
  const cl = o.cloth || '#f4f0e6';
  B.p('cloth', K.BOX, cl, cx, y + th + 0.006, cz, W + 0.06, 0.016, D + 0.06);
  for (const s of [-1, 1]) {
    B.p('cloth', K.BOX, shadeHex(B.T, cl, 0.93), cx, y + th - 0.16, cz + s * (D / 2 + 0.03), W + 0.06, 0.32, 0.012);
    B.p('cloth', K.BOX, shadeHex(B.T, cl, 0.93), cx + s * (W / 2 + 0.03), y + th - 0.16, cz, 0.012, 0.32, D + 0.06);
  }
  if (o.runner) B.p('cloth', K.BOX, o.runner, cx, y + th + 0.017, cz, along ? W + 0.07 : 0.22, 0.008, along ? 0.22 : D + 0.07);
  const L = along ? W : D, n = Math.max(2, Math.round(L / 0.42)), yt = y + th + 0.02;
  const at = (t, off) => (along ? [x0 + t, cz + off] : [cx + off, z0 + t]);
  const r = rng(Math.round(x0 * 13 + z0 * 7) + 99);
  for (let i = 0; i < n; i++) {
    const t = (L * (i + 0.5)) / n;
    for (const s of [-1, 1]) {
      if (o.oneSide && s !== o.oneSide) continue;
      const [px, pz] = at(t, s * (along ? D : W) * 0.27);
      B.p('matte', K.cyl(1, 0.85, 10), '#fbfaf6', px, yt + 0.008, pz, 0.085, 0.016, 0.085);
      B.p('matte', K.cyl(1, 1, 10), '#3b5ba5', px, yt + 0.017, pz, 0.072, 0.003, 0.072);
      const k = (i * 2 + (s > 0 ? 1 : 0)) % 4;
      if (k === 0) for (let q = 0; q < 3; q++) B.p('matte', K.cyl(1, 1, 8), q === 2 ? '#d9a050' : '#c98b3c', px, yt + 0.03 + q * 0.026, pz, 0.05, 0.024, 0.05);
      else if (k === 1) { for (let q = 0; q < 4; q++) B.p('matte', K.ICO0, q % 2 ? '#c0392b' : '#e8742c', px + Math.cos(q * 1.6) * 0.035, yt + 0.045 + (q === 3 ? 0.03 : 0), pz + Math.sin(q * 1.6) * 0.035, 0.035, 0.032, 0.035); }
      else if (k === 2) { for (let q = 0; q < 5; q++) B.p('matte', K.ICO0, '#6b3a7a', px + (r() - 0.5) * 0.06, yt + 0.035 + (q > 2 ? 0.025 : 0), pz + (r() - 0.5) * 0.06, 0.022, 0.022, 0.022); }
      else B.p('matte', K.SPH, '#f1d9a0', px, yt + 0.035, pz, 0.06, 0.03, 0.06);
      const [gx, gz] = at(Math.min(L - 0.05, t + 0.14), s * (along ? D : W) * 0.4);
      B.p('gold', K.cyl(1, 0.7, 7), '#e3b748', gx, yt + 0.03, gz, 0.022, 0.05, 0.022);
    }
  }
  // 烛台：金座 + 三根白蜡 + 火苗
  const nc = Math.max(1, Math.round(L / 1.1));
  for (let i = 0; i < nc; i++) {
    const [px, pz] = at((L * (i + 0.5)) / nc, 0);
    B.p('gold', K.cyl(0.5, 1, 8), '#d4a63a', px, yt + 0.02, pz, 0.06, 0.04, 0.06);
    B.p('gold', K.cyl(1, 1, 6), '#d4a63a', px, yt + 0.14, pz, 0.012, 0.24, 0.012);
    for (const d of [-0.08, 0, 0.08]) {
      const cxx = along ? px + d : px, czz = along ? pz : pz + d, hy = d ? 0.24 : 0.28;
      if (d) B.beam('gold', [px, yt + 0.22, pz], [cxx, yt + hy, czz], 0.012, '#d4a63a');
      B.p('cloth', K.cyl(1, 1, 6), '#fbf6ea', cxx, yt + hy + 0.05, czz, 0.012, 0.1, 0.012);
      B.p('lamp', K.cone(5), '#ffd080', cxx, yt + hy + 0.12, czz, 0.012, 0.04, 0.012);
    }
  }
  if (o.block !== false) B.block(x0, z0, x1, z1);
}

// ======================================================================
// 圆明园 · 西洋楼（yuanming）
// ======================================================================
// 万花阵：可走的通道（矩形并集；人离墙至少 MARGIN）。北为 -z。
const MAZE = { x0: -14.66, x1: -2.24, z0: -10.3, z1: 7.26 };
const MAZE_CORR = [
  [-5.8, -1.0, 3.2, 5.1],     // 入口通道：入口(-2.2,4) → j1(-5,4)，往东伸出阵外过门
  [-5.8, -4.2, -5.4, 7.0],    // 南北长通道：dead2(-5,-4.6) — j2(-5,-0.5) — j1 — dead1(-5,6.6)
  [-14.4, -4.2, -1.3, 0.3],   // 东西通道：j2 → j3(-11,-0.5) → 西头(-13.6,-0.5)
  [-11.8, -10.2, -1.8, -1.2], // 阵心广场的西南口（sentry）
  [-11.8, -6.2, -6.2, -1.7],  // 阵心广场
  [-14.4, -12.8, -1.3, 7.0],  // 西南长路 → j4(-13.6,5.8)
];
const inMazeCorr = (x, z) => { for (const r of MAZE_CORR) if (x >= r[0] && x <= r[1] && z >= r[2] && z <= r[3]) return true; return false; };
const OCT = [[1, 0], [-1, 0], [0, 1], [0, -1], [RS, RS], [RS, -RS], [-RS, RS], [-RS, -RS]];
function mazeBlocked(x, z) {
  const m = MARGIN;
  if (x < MAZE.x0 - m || x > MAZE.x1 + m || z < MAZE.z0 - m || z > MAZE.z1 + m) return false;
  if (!inMazeCorr(x, z)) return true;
  for (const [dx, dz] of OCT) if (!inMazeCorr(x + dx * m, z + dz * m)) return true;
  return false;
}
// 墙：[x0, z0, x1, z1, 厚, 组名(会淡出)]；组名为空 = 静态。高 1.84（+压顶约 2.05）
const MAZE_WALLS = [
  [-14.53, -10.3, -14.53, 7.26, 0.26],
  [-14.66, -10.17, -2.24, -10.17, 0.26],
  [-2.37, -10.3, -2.37, 2.74, 0.26],
  [-2.37, 5.56, -2.37, 7.26, 0.26],
  [-14.66, 7.13, -2.24, 7.13, 0.26, 'maze:south'],
  [-4.07, 3.07, -2.5, 3.07, 0.26],
  [-4.2, 5.23, -2.5, 5.23, 0.26, 'maze:entry'],
  [-4.07, -5.66, -4.07, 3.2, 0.26],
  [-4.07, 5.1, -4.07, 7.0, 0.26],
  [-5.93, 0.3, -5.93, 7.0, 0.26],
  [-6.2, -5.53, -3.94, -5.53, 0.26],
  [-6.0, -6.46, -6.0, -1.3, 0.4],
  [-12.06, -6.33, -5.8, -6.33, 0.26],
  [-11.93, -6.46, -11.93, -1.3, 0.26],
  [-10.2, -1.5, -6.2, -1.5, 0.4, 'maze:plaza'],
  [-14.4, -1.43, -11.8, -1.43, 0.26],
  [-12.8, 0.43, -5.8, 0.43, 0.26, 'maze:long'],
  [-12.67, 0.56, -12.67, 7.0, 0.26],
];
// 实心花墙块里的矮装饰墙（围出一格格花圃，远看像更多的路）
const MAZE_DECOY = [
  [-12.54, 2.3, -8.2, 2.3], [-8.2, 2.3, -8.2, 5.4], [-10.9, 5.4, -6.06, 5.4], [-10.9, 3.85, -10.9, 7.0], [-10.9, 3.85, -9.55, 3.85], [-7.1, 0.56, -7.1, 1.4], [-7.1, 3.6, -7.1, 4.4],
  [-13.25, -9.2, -13.25, -2.6], [-14.4, -5.6, -13.25, -5.6], [-13.25, -7.7, -12.06, -7.7], [-13.25, -3.7, -12.06, -3.7],
  [-11.2, -8.3, -6.9, -8.3], [-9.0, -10.04, -9.0, -8.3], [-6.9, -8.3, -6.9, -7.3],
  [-5.6, -7.9, -3.0, -7.9], [-4.4, -7.9, -4.4, -6.5], [-3.94, -2.6, -3.1, -2.6], [-3.3, 0.6, -2.5, 0.6],
];
// 花圃（实心块内部）[x0, x1, z0, z1]，每块一组主色
const MAZE_BEDS = [
  [[-12.54, -6.06, 0.56, 7.0], ['#f2c43c', '#f6efe0', '#e88a3a']],
  [[-14.4, -12.06, -10.04, -1.56], ['#c66fb0', '#f6efe0', '#f2c43c']],
  [[-12.06, -5.8, -10.04, -6.46], ['#d9473a', '#f2c43c', '#f3e070']],
  [[-6.2, -2.5, -10.04, -5.66], ['#f6efe0', '#c66fb0', '#f3e070']],
  [[-3.94, -2.5, -5.53, 2.94], ['#e88a3a', '#f2c43c', '#d9473a']],
  [[-3.94, -2.5, 5.36, 7.0], ['#f6efe0', '#f2c43c']],
];
const nearWall = (x, z, walls) => {
  for (const w of walls) {
    const [ax, az, bx, bz] = w, t = w[4] || 0.26, dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1e-9;
    const k = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
    if (Math.hypot(x - ax - dx * k, z - az - dz * k) < t / 2 + 0.2) return true;
  }
  return false;
};

function buildYuanming(B) {
  const K = B.K, low = B.low;
  B.dayGlow = { lamp: 1.1, xwin: 0.45 };
  B.nightGlow = { lamp: 2.9, xwin: 1.7 };
  const SHELL = { x: 4, z: -6.1 };
  const shellR = th => 2.06 + 0.15 * Math.pow(Math.abs(Math.cos(8 * th)), 0.8);
  const shellPts = []; { const n = low ? 40 : 72; for (let i = 0; i <= n; i++) { const th = (i / n) * Math.PI, r = shellR(th); shellPts.push([SHELL.x + Math.cos(th) * r, SHELL.z + Math.sin(th) * r]); } }
  const LAKE = { x: -8.6, z: 9.95, a: 5.8, b: 1.55 };
  const PAR = { x0: -1.85, x1: 0.8, z0: -6.2, z1: 1.7 };
  const PT = { x: 9.7, z: 8.7, r: 1.85, hw: 0.19 }; // round parterre on the south-east lawn (hw: half width of its walks)

  // ================= 地面 =================
  const G = groundPainter(B, { pad: 3.0, seed: 5150, base: '#8ea35d' });
  const g = G.g;
  G.grass({ rect: [G.X0, G.Z0, G.X1, G.Z1] }, { col: '#8da35c', flowers: 0.25 });
  // 东南草坪：修剪过的条纹
  G.grass({ rect: [3.4, 4.7, G.X1, G.Z1] }, { col: '#98b367', flowers: 0.12, n: 0.6 });
  G.clip({ rect: [3.4, 4.7, G.X1, G.Z1] }, () => { for (let k = -12; k < 24; k++) { g.fillStyle = k % 2 ? 'rgba(255,255,215,0.075)' : 'rgba(40,70,25,0.06)'; g.beginPath(); g.moveTo(G.X(3.4 + k * 0.9), G.Z(4.7)); g.lineTo(G.X(4.3 + k * 0.9), G.Z(4.7)); g.lineTo(G.X(4.3 + k * 0.9 + 4), G.Z(G.Z1)); g.lineTo(G.X(3.4 + k * 0.9 + 4), G.Z(G.Z1)); g.fill(); } });
  // round parterre on the lawn: a gravel disc, soil for its four quarter beds
  {
    const { x: px, z: pz, r: pr } = PT, s = { ell: [px, pz, pr + 0.45, pr + 0.45] };
    G.clip(s, () => {
      G.fill(s, '#d9ccae');
      for (let i = 0; i < (low ? 900 : 2400); i++) { const a = G.r() * Math.PI * 2, d = Math.sqrt(G.r()) * (pr + 0.45); g.fillStyle = i % 2 ? 'rgba(120,100,70,0.22)' : 'rgba(255,248,230,0.35)'; g.beginPath(); g.arc(G.X(px + Math.cos(a) * d), G.Z(pz + Math.sin(a) * d), G.U(0.012 + G.r() * 0.02), 0, Math.PI * 2); g.fill(); }
      g.fillStyle = '#5d4a35'; g.beginPath(); g.arc(G.X(px), G.Z(pz), G.U(pr - 0.05), 0, Math.PI * 2); g.arc(G.X(px), G.Z(pz), G.U(0.66), Math.PI * 2, 0, true); g.fill();
      for (let i = 0; i < (low ? 300 : 800); i++) { const a = G.r() * Math.PI * 2, d = 0.66 + G.r() * (pr - 0.71); g.fillStyle = i % 2 ? 'rgba(70,110,52,0.85)' : 'rgba(40,30,20,0.35)'; g.beginPath(); g.arc(G.X(px + Math.cos(a) * d), G.Z(pz + Math.sin(a) * d), G.U(0.03 + G.r() * 0.05), 0, Math.PI * 2); g.fill(); }
      // the four walks across the beds, gravel again
      g.fillStyle = '#d9ccae'; g.fillRect(G.X(px - PT.hw), G.Z(pz - pr), G.U(PT.hw * 2), G.U(pr * 2)); g.fillRect(G.X(px - pr), G.Z(pz - PT.hw), G.U(pr * 2), G.U(PT.hw * 2));
    });
    g.strokeStyle = 'rgba(60,80,40,0.28)'; g.lineWidth = G.U(0.05); g.beginPath(); g.arc(G.X(px), G.Z(pz), G.U(pr + 0.45), 0, Math.PI * 2); g.stroke();
  }
  // 东半：楼前石板广场（水法、机房前）
  G.bricks({ rect: [0.9, -8.4, 13.0, -1.35] }, { size: 0.72, col: '#ddd5c3', v: 0.05, stagger: false });
  g.strokeStyle = 'rgba(150,120,80,0.35)'; g.lineWidth = G.U(0.08); g.strokeRect(G.X(1.0), G.Z(-8.3), G.U(11.9), G.U(6.85));
  // 水池外一圈卵石
  const shellPath = () => { g.beginPath(); shellPts.forEach(([x, z], i) => (i ? g.lineTo(G.X(x), G.Z(z)) : g.moveTo(G.X(x), G.Z(z)))); };
  g.save(); g.strokeStyle = '#cdbfa4'; g.lineWidth = G.U(0.62); shellPath(); g.stroke(); g.restore();
  // 池底：深青，从后沿放射的贝壳纹
  g.save(); shellPath(); g.closePath(); g.clip();
  { const gr = g.createRadialGradient(G.X(SHELL.x), G.Z(SHELL.z), G.U(0.3), G.X(SHELL.x), G.Z(SHELL.z), G.U(2.3)); gr.addColorStop(0, '#24545e'); gr.addColorStop(1, '#5f9a96'); g.fillStyle = gr; g.fillRect(G.X(1.5), G.Z(-6.3), G.U(5), G.U(2.8)); }
  g.strokeStyle = 'rgba(220,240,235,0.22)'; g.lineWidth = G.U(0.05); for (let k = 1; k < 16; k++) { const a = (k / 16) * Math.PI; g.beginPath(); g.moveTo(G.X(SHELL.x), G.Z(SHELL.z)); g.lineTo(G.X(SHELL.x + Math.cos(a) * 2.4), G.Z(SHELL.z + Math.sin(a) * 2.4)); g.stroke(); }
  g.restore();
  // 机房里：大石板
  G.bricks({ rect: [9.6, -7.25, 12.5, -4.8] }, { size: 0.5, col: '#a9a294', v: 0.08 });
  // 碎石路：草坪 → 西 → 万花阵门前；台南、机房前
  const gravel = (s, col = '#d8cbad') => G.clip(s, () => { G.fill(s, col); const bb = s.rect; const n = Math.round((bb[2] - bb[0]) * (bb[3] - bb[1]) * 90); for (let i = 0; i < n; i++) { const x = bb[0] + G.r() * (bb[2] - bb[0]), z = bb[1] + G.r() * (bb[3] - bb[1]); g.fillStyle = i % 3 ? 'rgba(120,100,70,0.22)' : 'rgba(255,250,235,0.35)'; g.fillRect(G.X(x), G.Z(z), Math.max(1, G.U(0.035)), Math.max(1, G.U(0.035))); } });
  gravel({ rect: [-1.0, 4.35, 9.2, 5.75] });
  gravel({ rect: [4.6, 3.9, 9.0, 5.0] });
  gravel({ rect: [10.7, -1.35, 12.2, 4.6] });
  // 万花阵门前小院：方砖
  G.bricks({ rect: [-2.25, 2.75, 1.4, 6.25] }, { size: 0.42, col: '#d3c6ab', v: 0.07 });
  // 西洋花坛底：浅色碎石
  gravel({ rect: [PAR.x0 + 0.1, PAR.z0 - 0.2, PAR.x1 + 0.15, PAR.z1 + 0.2] }, '#d6c9ab');
  // 万花阵：通道砖、广场同心圆、花圃
  for (const r of MAZE_CORR) { const x1 = Math.min(r[1], -2.24); G.bricks({ rect: [r[0], r[2], x1, r[3]] }, { size: 0.36, col: '#c3baa6', v: 0.08 }); }
  G.clip({ rect: [-11.8, -6.2, -6.2, -1.7] }, () => {
    for (let k = 12; k >= 0; k--) { g.fillStyle = k % 2 ? '#cbc2ae' : '#b9af99'; g.beginPath(); g.arc(G.X(-9), G.Z(-4.4), G.U(1.45 + k * 0.32), 0, Math.PI * 2); g.fill(); }
    g.strokeStyle = 'rgba(90,70,50,0.25)'; g.lineWidth = 1; for (let k = 0; k < 24; k++) { const a = (k / 24) * Math.PI * 2; g.beginPath(); g.moveTo(G.X(-9 + Math.cos(a) * 1.45), G.Z(-4.4 + Math.sin(a) * 1.45)); g.lineTo(G.X(-9 + Math.cos(a) * 6), G.Z(-4.4 + Math.sin(a) * 6)); g.stroke(); }
  });
  for (const [[x0, x1, z0, z1], cols] of MAZE_BEDS) G.clip({ rect: [x0, z0, x1, z1] }, () => {
    G.fill({ rect: [x0, z0, x1, z1] }, '#5b4834');
    const n = Math.round((x1 - x0) * (z1 - z0) * (low ? 30 : 60));
    for (let i = 0; i < n; i++) { const x = x0 + G.r() * (x1 - x0), z = z0 + G.r() * (z1 - z0); g.fillStyle = i % 3 ? 'rgba(70,110,52,0.9)' : rgbK(cols[i % cols.length], 1, 0.95); g.beginPath(); g.arc(G.X(x), G.Z(z), G.U(i % 3 ? 0.08 + G.r() * 0.06 : 0.04 + G.r() * 0.03), 0, 7); g.fill(); }
  });
  // 西南湖
  G.bed({ ell: [LAKE.x, LAKE.z, LAKE.a + 0.3, LAKE.b + 0.3] });
  // 墙脚、楼脚的柔影
  const aoR = [];
  for (const w of [...MAZE_WALLS, ...MAZE_DECOY]) { const t = (w[4] || 0.26) / 2 + 0.1; aoR.push([Math.min(w[0], w[2]) - t, Math.min(w[1], w[3]) - t, Math.max(w[0], w[2]) + t, Math.max(w[1], w[3]) + t]); }
  aoR.push([1.4, -11.3, 6.6, -7.7], [6.3, -10.8, 9.8, -8.0], [9.5, -7.35, 12.6, -4.7], [2.3, -6.8, 5.7, -6.1], [1.45, -1.75, 10.75, -1.45]);
  G.ao(aoR, 0.32, 0.34);
  G.finish({ edge: '#9c8a68' });

  // ================= 万花阵 =================
  B.hard.push({ bb: [MAZE.x0 - 0.4, MAZE.z0 - 0.4, MAZE.x1 + 0.4, MAZE.z1 + 0.4], t: mazeBlocked });
  const groups = {};
  for (const w of MAZE_WALLS) (groups[w[5] || ''] = groups[w[5] || ''] || []).push(w);
  for (const [name, ws] of Object.entries(groups)) {
    const make = () => { for (const w of ws) flowerWall(B, [w[0], w[1]], [w[2], w[3]], { th: w[4] }); };
    if (name) B.group(name, make, true, 0.28); else make();
  }
  for (const w of MAZE_DECOY) flowerWall(B, [w[0], w[1]], [w[2], w[3]], { h: 1.5, th: 0.22 });
  // 花圃里的菊花、小桂树
  {
    const allW = [...MAZE_WALLS, ...MAZE_DECOY.map(d => [...d, 0.22])];
    const sp = low ? 1.0 : 0.8;
    B.nocast = true;
    MAZE_BEDS.forEach(([[x0, x1, z0, z1], cols], bi) => {
      const r = rng(4400 + bi * 17);
      for (let z = z0 + sp / 2; z < z1; z += sp) for (let x = x0 + sp / 2; x < x1; x += sp) {
        const px = x + (r() - 0.5) * sp * 0.6, pz = z + (r() - 0.5) * sp * 0.6;
        if (nearWall(px, pz, allW)) continue;
        if (r() < 0.06) osmanthus(B, px, pz, 0.55, { block: false, nb: 4 });
        else mum(B, px, pz, 1 + r() * 0.25, r, cols);
      }
    });
    B.nocast = false;
  }
  // 阵心小圆亭：台高 0.6、南面台阶；六根白石柱、蓝琉璃尖顶、高高的金刹
  B.at(-9, 0, -4.4, 0, () => rotunda(B, { R0: 1.25, hb: 0.6, rc: 1.08, hc: 1.55 }));
  for (const [x, z] of [[-11.2, -5.7], [-6.8, -5.7], [-6.8, -2.3]]) { urn(B, x, z, 1.1, 0, '#f2c43c'); B.circ(x, z, 0.17); }
  // 阵门：白石拱门，匾「万花阵」朝东；门前院里再立一块朝南的名碑（默认镜头朝北，看得见）
  mazeGate(B);
  nameStele(B, -0.45, 2.95, '万花阵');

  // ================= 门前小院、西洋花坛 =================
  for (const [x, z] of [[-1.85, 2.62], [-1.85, 5.72]]) palaceLamp(B, x, z, 1.0);
  for (const [x, z, c] of [[0.95, 2.95, '#f2c43c'], [0.95, 6.0, '#f6efe0']]) { urn(B, x, z, 1.0, 0, c); B.circ(x, z, 0.17); }
  {
    const hedge = (a, b) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), ry = Math.atan2(b[0] - a[0], b[1] - a[1]) - Math.PI / 2; B.p('leaf', K.BOX, '#3f6b3a', (a[0] + b[0]) / 2, 0.15, (a[1] + b[1]) / 2, L + 0.12, 0.3, 0.24, 0, ry, 0, { w: 0.03 }); };
    const { x0: X0, x1: X1, z0: Z0, z1: Z1 } = PAR, cx = (X0 + X1) / 2;
    B.nocast = true;
    hedge([X0, Z0], [X1, Z0]); hedge([X0, Z1], [X1, Z1]); hedge([X0, Z0], [X0, Z1]); hedge([X1, Z0], [X1, Z1]);
    for (const zc of [-4.25, -0.25]) {
      const n = low ? 10 : 14;
      for (let i = 0; i < n; i++) { const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2; hedge([cx + Math.cos(a0) * 0.85, zc + Math.sin(a0) * 0.85], [cx + Math.cos(a1) * 0.85, zc + Math.sin(a1) * 0.85]); }
      hedge([X0 + 0.25, zc - 1.6], [cx - 0.6, zc - 0.6]); hedge([X1 - 0.25, zc - 1.6], [cx + 0.6, zc - 0.6]);
      hedge([X0 + 0.25, zc + 1.6], [cx - 0.6, zc + 0.6]); hedge([X1 - 0.25, zc + 1.6], [cx + 0.6, zc + 0.6]);
      urn(B, cx, zc, 0.9, 0, zc < -2 ? '#e88a3a' : '#c66fb0');
      flowers(B, cx - 0.55, zc - 0.55, cx + 0.55, zc + 0.55, low ? 6 : 10, ['#f2c43c', '#f6efe0', '#e88a3a', '#c66fb0'], Math.round(zc * 10 + 77));
    }
    B.nocast = false;
    for (const [x, z] of [[X0, Z0], [X1, Z0], [X0, Z1], [X1, Z1]]) topiary(B, x, z, 0.85);
    B.block(X0, Z0, X1, Z1, 0.2);
  }

  // ================= 西洋楼、大水法、机房、宴会平台 =================
  xiyangHall(B);
  const fountain = dashuifa(B, SHELL, shellPts, shellR);
  B.block(1.5, -7.8, 6.5, -6.4);   // 楼与水法之间的窄缝：不让人钻进去
  const flywheel = machineRoom(B);
  banquetTerrace(B);

  // ================= 草坪、花木、湖 =================
  // marble garden benches: seat with a rounded lip, scroll-console legs, a railed back with small balusters
  for (const [x, z, ry] of [[5.6, 8.8, 0], [12.6, 8.4, -0.3]]) {
    B.at(x, 0, z, ry, () => {
      B.p('marble', K.BOX, '#ece6da', 0, 0.37, 0.0, 1.2, 0.06, 0.38);
      B.p('marble', K.cyl(1, 1, 10), '#f1ebe1', 0, 0.37, 0.19, 0.034, 1.2, 0.034, 0, 0, Math.PI / 2);
      for (const sx of [-0.46, 0.46]) {
        B.p('marble', K.BOX, '#d8d0c1', sx, 0.025, 0.0, 0.17, 0.05, 0.36);
        B.p('marble', K.BOX, '#ddd5c6', sx, 0.19, -0.04, 0.11, 0.3, 0.2);
        B.p('marble', K.cyl(1, 1, 10), '#e6dfd2', sx, 0.27, 0.09, 0.065, 0.13, 0.065, 0, 0, Math.PI / 2);
        B.p('marble', K.cyl(1, 1, 10), '#e6dfd2', sx, 0.1, 0.1, 0.048, 0.13, 0.048, 0, 0, Math.PI / 2);
      }
      B.p('marble', K.BOX, '#e8e2d6', 0, 0.44, -0.16, 1.2, 0.05, 0.07);
      B.p('marble', K.BOX, '#efe9de', 0, 0.8, -0.165, 1.28, 0.07, 0.1);
      for (const sx of [-0.6, 0.6]) B.p('marble', K.BOX, '#e4ddd0', sx, 0.6, -0.165, 0.08, 0.42, 0.08);
      const balu = kgeo(B, 'BALU');
      for (let i = 0; i < 6; i++) B.p('marble', balu, '#ece6da', -0.45 + i * 0.18, 0.465, -0.165, 0.075, 0.3, 0.075);
      B.block(-0.62, -0.22, 0.62, 0.2);
    });
  }
  // round parterre: arcs of low clipped box hedge round four flower beds, an urn on a plinth in the middle
  {
    const { x: px, z: pz, r: pr, hw } = PT, R1 = pr - 0.12, R0 = 0.74;
    B.nocast = true;
    for (let k = 0; k < 4; k++) {
      const q0 = k * Math.PI / 2, q1 = q0 + Math.PI / 2;
      hedgeArc(B, px, pz, R1, q0 + (hw + 0.13) / R1, q1 - (hw + 0.13) / R1);
      hedgeArc(B, px, pz, R0, q0 + (hw + 0.13) / R0, q1 - (hw + 0.13) / R0);
      ringFlowers(B, px, pz, R0 + 0.22, R1 - 0.22, q0 + (hw + 0.16) / 1.15, q1 - (hw + 0.16) / 1.15, low ? 6 : 11, k % 2 ? ['#f6efe0', '#c66fb0', '#f3e070'] : ['#f2c43c', '#e88a3a', '#f6efe0'], 6100 + k * 7);
    }
    B.p('marble', K.cyl(1, 1.06, low ? 10 : 16), '#e7e1d5', px, 0.07, pz, 0.36, 0.14, 0.36);
    urn(B, px, pz, 1.05, 0.14, '#d9473a');
    B.nocast = false;
    B.bloom(px, pz, pr, 0.2);
    B.circ(px, pz, pr + 0.05);
  }
  for (const [x, z] of [[5.0, 7.6], [12.4, 7.0]]) lampPole(B, x, z, 0, 2.0, Math.PI);
  for (const [x, z, b] of [[4.2, 6.2, 1], [13.6, 6.4, 1], [6.4, 10.2, 0], [11.2, 10.6, 0]]) topiary(B, x, z, 0.95, !!b);
  // 草坪东南角：一架烟火筒
  B.at(14.2, 0, 8.6, -0.5, () => {
    B.p('wood', K.BOX, '#6e4a32', 0, 0.12, 0, 0.9, 0.06, 0.5);
    for (let i = 0; i < 6; i++) B.p('lacquer', K.cyl(1, 1, 7), i % 2 ? '#c8392b' : '#e0b040', -0.35 + (i % 3) * 0.35, 0.36, (i < 3 ? -0.11 : 0.11), 0.06, 0.42, 0.06, 0.12 * (i < 3 ? -1 : 1), 0, 0);
    B.block(-0.5, -0.3, 0.5, 0.3);
  });
  for (const [x, z, s] of [[-0.6, -11.1, 1.15], [11.0, -11.3, 1.0], [13.8, -10.7, 1.15], [-11.4, -11.3, 1.05], [-6.4, -11.2, 1.1]]) pine(B, x, z, s);
  for (const [x, z, s] of [[15.0, -8.0, 1.0], [14.4, 2.4, 1.05], [13.9, 10.4, 1.0]]) ginkgo(B, x, z, s);
  for (const [x, z, s] of [[14.0, -5.0, 1.0], [15.1, 5.6, 0.95], [6.9, 11.3, 1.05], [-0.7, 8.6, 0.95], [1.8, 11.0, 0.9]]) maple(B, x, z, s);
  for (const [x, z, s] of [[14.7, -1.4, 0.95], [4.6, 10.9, 1.0], [12.2, 11.4, 0.95], [1.9, 7.6, 0.85], [-15.3, 8.0, 0.9]]) osmanthus(B, x, z, s);
  // 湖：岸石、残荷、垂柳
  waterMesh(B, { kind: 'ellipse', x: LAKE.x, z: LAKE.z, a: LAKE.a + 0.05, b: LAKE.b + 0.05 });
  B.ell(LAKE.x, LAKE.z, LAKE.a, LAKE.b, MARGIN, B.hard);
  { const nr = low ? 18 : 30, rr = rng(4242); for (let i = 0; i < nr; i++) { // shore stones: flat-ish, mixed sizes, cool greys (some with a hint of moss)
    const a = (i / nr) * Math.PI * 2 + (rr() - 0.5) * 0.12, sz = 0.15 + rr() * 0.17, cols = ['#97a1a6', '#858f91', '#a6abaa', '#88937f'];
    B.p('stone', rockGeo(B, i % 5), vary(B.T, cols[Math.floor(rr() * 4)], rr, 0.06), LAKE.x + Math.cos(a) * (LAKE.a + 0.1 + rr() * 0.06), 0.005, LAKE.z + Math.sin(a) * (LAKE.b + 0.1 + rr() * 0.06), sz * (1.05 + rr() * 0.3), sz * (0.55 + rr() * 0.25), sz * (0.9 + rr() * 0.2), 0, a + rr(), 0, { ao: true, cs: sz >= 0.3 }); } }
  for (const [x, z, s] of [[-12.0, 10.0, 0.9], [-10.6, 9.4, 0.7], [-6.4, 10.4, 0.8], [-5.0, 9.6, 0.65], [-8.4, 9.2, 0.75]]) {
    B.p('leaf', K.cyl(1, 1, low ? 8 : 12), '#7d8a4a', x, 0.06, z, 0.24 * s, 0.015, 0.24 * s, 0.08, 0, 0.05, { w: 0.1 });
    B.p('leaf', K.cyl(1, 1, 5), '#6b6a3a', x + 0.15 * s, 0.2, z, 0.01, 0.3, 0.01, 0, 0, 0.2, { w: 0.2 });
    B.p('leaf', K.ICO0, '#8a6a42', x + 0.18 * s, 0.36, z, 0.04, 0.03, 0.04, 0, 0, 0, { w: 0.2 });
  }
  for (const [x, z, s] of [[-12.8, 11.75, 1.0], [-7.4, 11.85, 0.95], [-2.6, 11.5, 0.9], [-14.9, 10.2, 0.95]]) willow(B, x, z, s);
  rockery(B, -1.3, 10.9, 0.8);

  // ================= 状态：喷泉、烟火 =================
  B.onState('fountain', v => fountain.set(!!v));
  B.onUpdate((t, dt) => { if (flywheel) flywheel.rotation.x -= Math.min(dt, 0.1) * 2.4 * fountain.p(); });
  const fw = fireworks(B);
  B.onState('fireworks', v => (v ? fw.start() : fw.stop()));
}

// ---------- 阵心小圆亭 ----------
function rotunda(B, o) {
  const K = B.K, low = B.low, R0 = o.R0, hb = o.hb, rc = o.rc, hc = o.hc, seg = low ? 14 : 24;
  const k = hb / 0.6;
  for (const [a, b, out, c] of [[0, 0.1, 0.07, '#ddd6c8'], [0.1, 0.16, 0.025, '#e7e1d4'], [0.16, 0.48, -0.05, '#e3dccf'], [0.48, 0.54, 0.02, '#ebe5d9'], [0.54, 0.6, 0.05, '#f2ede4']]) B.p('marble', K.cyl(1, 1, seg), c, 0, k * (a + b) / 2, 0, R0 + out, k * (b - a), R0 + out);
  // 南面台阶 + 垂带
  // 台阶收得陡一点（0.5 深），垂带只挡高的那一截：台阶脚下 center 两侧的人站得下，sentry → center 直线走得通
  const ns = 4, run = 0.5, sw = 1.1;
  B.at(0, 0, R0 - 0.06, 0, () => {
    for (let s = 0; s < ns; s++) { const top = (hb * (s + 1)) / ns, dz = (run * (ns - s)) / ns; B.p('marble', K.BOX, s % 2 ? '#e7e1d5' : '#eee8dd', 0, top - hb / ns / 2, (dz - 0.2) / 2, sw, hb / ns, dz + 0.2); }
    for (const sx of [-1, 1]) { B.beam('marble', [sx * (sw / 2 + 0.07), hb + 0.03, -0.05], [sx * (sw / 2 + 0.07), 0.05, run], 0.14, '#efe9de', 0.12); B.seg(sx * (sw / 2 + 0.07), -0.05, sx * (sw / 2 + 0.07), 0.36, 0.06, 0.14); }
    B.ramp(-sw / 2, 0, sw / 2, run + 0.02, hb, 0);
  });
  B.raiseCirc(0, 0, R0 - 0.04, hb);
  // 台沿宝瓶栏杆（南面留口）
  const gap = 0.52, rr = R0 - 0.1, na = low ? 10 : 16;
  for (let i = 0; i < na; i++) {
    const a0 = Math.PI / 2 + gap + ((Math.PI * 2 - 2 * gap) * i) / na, a1 = Math.PI / 2 + gap + ((Math.PI * 2 - 2 * gap) * (i + 1)) / na;
    balustrade(B, [Math.cos(a0) * rr, Math.sin(a0) * rr], [Math.cos(a1) * rr, Math.sin(a1) * rr], hb, { h: 0.34, posts: i === 0 || i === na - 1 });
    B.seg(Math.cos(a0) * R0, Math.sin(a0) * R0, Math.cos(a1) * R0, Math.sin(a1) * R0, 0.05, 0.2);
  }
  // 六根白石柱（南面正中留门）
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3, x = Math.cos(a) * rc, z = Math.sin(a) * rc;
    B.p('marble', K.cyl(1, 1.1, 10), '#e9e3d7', x, hb + 0.05, z, 0.1, 0.1, 0.1);
    B.p('marble', K.cyl(0.88, 1, 12), '#f5f0e8', x, hb + 0.1 + (hc - 0.22) / 2, z, 0.068, hc - 0.22, 0.068);
    B.p('marble', K.BOX, '#f1ebe1', x, hb + hc - 0.08, z, 0.2, 0.07, 0.2, 0, -a, 0);
    if (!low) for (const s of [-1, 1]) B.p('marble', K.TORUS, '#ece6da', x - Math.sin(a) * s * 0.085, hb + hc - 0.13, z + Math.cos(a) * s * 0.085, 0.04, 0.04, 0.05, 0, -a + Math.PI / 2, 0);
    B.circ(x, z, 0.07, 0.2);
  }
  hangLamp(B, 0, hb + hc - 0.42, 0, 0.9);
  B.group('pavilion:roof', () => {
    B.p('marble', K.cyl(1, 1, seg, true), '#f3eee6', 0, hb + hc + 0.07, 0, rc + 0.12, 0.16, rc + 0.12);
    B.p('paint', K.cyl(1, 1, seg, true), '#ffffff', 0, hb + hc - 0.04, 0, rc + 0.11, 0.07, rc + 0.11, 0, 0, 0, FL(FLAT.blue));
    B.p('marble', K.cyl(1, 1, seg), '#eee8dd', 0, hb + hc + 0.17, 0, rc + 0.2, 0.05, rc + 0.2);
    const R = rc + 0.5, H = 1.5, y = hb + hc + 0.3;
    B.at(0, y, 0, 0, () => roundRoof(B, R, H, { color: '#3a6f9a' }));
    const yt = y + H;
    B.p('gold', K.cyl(0.55, 1, 10), '#d9a83a', 0, yt + 0.06, 0, 0.12, 0.2, 0.12);
    B.p('gold', K.SPH, '#f0c24a', 0, yt + 0.26, 0, 0.12, 0.13, 0.12);
    B.p('gold', K.cone(8), '#e9b43c', 0, yt + 0.72, 0, 0.055, 0.8, 0.055);
    B.p('gold', K.SPH, '#f6d56a', 0, yt + 0.66, 0, 0.065, 0.065, 0.065);
    B.p('gold', K.SPH, '#f6d56a', 0, yt + 1.16, 0, 0.035, 0.035, 0.035);
  }, true, 0.3);
}

// ---------- 万花阵阵门：白石拱门，拱上一块「万花阵」匾（朝东，迎着来人）----------
function mazeGate(B) {
  const K = B.K, hw = 0.97, pw = 0.44, sp = 2.0, top = 1.5;
  B.group('maze:gate', () => B.at(-2.37, 0, 4.15, Math.PI / 2, () => {
    for (const sx of [-1, 1]) {
      const px = sx * (hw + pw / 2);
      B.p('marble', K.BOX, '#e6e0d3', px, 0.19, 0, pw + 0.1, 0.38, 0.62);
      B.p('marble', K.BOX, '#ede7dc', px, sp / 2, 0, pw, sp, 0.52);
      for (const fz of [-1, 1]) {
        B.p('marble', K.BOX, '#f6f1e9', px, 0.4 + (sp - 0.55) / 2, fz * 0.275, pw * 0.62, sp - 0.55, 0.04);
        B.p('marble', K.BOX, '#ddd5c6', px, 0.4 + (sp - 0.55) * 0.5, fz * 0.3, pw * 0.36, 0.5, 0.02);
      }
      B.p('marble', K.BOX, '#f3eee6', px, sp + 0.04, 0, pw + 0.08, 0.08, 0.6);
      B.block(px - pw / 2, -0.26, px + pw / 2, 0.26);
    }
    B.pm('marble', archGeo(B, hw, hw + pw, top, 0.5), '#ebe5d9', B.mat4(0, sp + 0.08, 0, 1, 1, 1, 0, 0, 0));
    B.pm('marble', archRingGeo(B, hw, hw + 0.12, 0.56), '#f6f2ea', B.mat4(0, sp + 0.08, 0, 1, 1, 1, 0, 0, 0));
    B.p('marble', K.BOX, '#f2ede4', 0, sp + top + 0.15, 0, 2 * (hw + pw) + 0.16, 0.14, 0.62);
    B.pm('marble', pedimentGeo(B, hw + 0.25, 0.42, 0.46), '#efe9de', B.mat4(0, sp + top + 0.22, 0, 1, 1, 1, 0, 0, 0));
    for (const sx of [-1, 1]) urn(B, sx * (hw + pw / 2), 0, 0.75, sp + top + 0.22);
    urn(B, 0, 0, 0.6, sp + top + 0.62);
    plaque(B, '万花阵', 0, sp + top - 0.22, 0.27, 1.0, { bg: '#24425e', tilt: 0 });
    B.p('paint', K.BOX, '#ffffff', 0, sp + top - 0.22, -0.27, 1.02, 0.36, 0.04, 0, 0, 0, FL(FLAT.gold));
  }));
}

// ---------- 名碑：西洋式小碑，碑身嵌蓝底金字匾，弓形碑头、两侧卷涡、顶上小瓶（朝南）----------
function nameStele(B, x, z, text) {
  const K = B.K;
  B.at(x, 0, z, 0, () => {
    B.p('stone', K.BOX, '#cfc7b8', 0, 0.08, 0, 1.2, 0.16, 0.44);
    B.p('marble', K.BOX, '#e9e3d7', 0, 0.21, 0, 1.08, 0.1, 0.36);
    B.p('marble', K.BOX, '#f1ece3', 0, 0.69, 0, 0.94, 0.86, 0.22);
    for (const s of [-1, 1]) {
      B.p('marble', K.BOX, '#e4ddd0', s * 0.52, 0.5, 0, 0.12, 0.5, 0.18);
      B.p('marble', K.TORUS, '#ece6da', s * 0.53, 0.78, 0, 0.11, 0.11, 0.16, 0, 0, s > 0 ? Math.PI * 0.85 : Math.PI * 0.15 - 0.3);
    }
    B.p('marble', K.BOX, '#f6f2ea', 0, 1.155, 0, 1.04, 0.07, 0.28);
    B.pm('marble', pedimentGeo(B, 0.5, 0.22, 0.24), '#efe9de', B.mat4(0, 1.19, 0, 1, 1, 1, 0, 0, 0));
    urn(B, 0, 0, 0.42, 1.41);
    plaque(B, text, 0, 0.74, 0.116, 0.78, { bg: '#24425e', tilt: 0 });
  });
  B.block(x - 0.62, z - 0.22, x + 0.62, z + 0.22);
}

// ---------- 西洋楼：主楼两层 + 穹顶（中轴对着大水法），东翼一层平顶 ----------
function xiyangHall(B) {
  const K = B.K, low = B.low;
  const cx = 4, cz = -9.5, W = 4.8, D = 3.2, zf = cz + D / 2;
  const bays = [-1.92, -0.96, 0, 0.96, 1.92], pil = [-2.4, -1.44, -0.48, 0.48, 1.44, 2.4];
  B.p('stone', K.BOX, '#cdc4b4', cx, 0.225, cz, W + 0.36, 0.45, D + 0.36);
  B.p('marble', K.BOX, '#e9e2d5', cx, 0.47, cz, W + 0.44, 0.05, D + 0.44);
  B.p('marble', K.BOX, '#efe9de', cx, 1.47, cz, W, 2.0, D);
  B.p('marble', K.BOX, '#f4efe6', cx, 2.53, cz, W + 0.24, 0.16, D + 0.24);
  B.p('paint', K.BOX, '#ffffff', cx, 2.4, zf + 0.012, W - 0.04, 0.1, 0.02, 0, 0, 0, FL(FLAT.blue));
  B.p('marble', K.BOX, '#eee8dc', cx, 3.31, cz, W - 0.08, 1.4, D - 0.08);
  B.p('marble', K.BOX, '#f6f1e9', cx, 4.1, cz, W + 0.36, 0.2, D + 0.36);
  B.p('marble', K.BOX, '#e8e1d4', cx, 3.97, cz, W + 0.1, 0.06, D + 0.1);
  for (const x of pil) {
    for (const [y0, h, zz] of [[0.47, 1.92, zf], [2.61, 1.32, zf - 0.04]]) {
      B.p('marble', K.BOX, '#f7f3ec', cx + x, y0 + h / 2, zz + 0.03, 0.22, h, 0.07);
      B.p('marble', K.BOX, '#f9f6f0', cx + x, y0 + h - 0.05, zz + 0.05, 0.3, 0.09, 0.11);
      B.p('marble', K.BOX, '#e9e3d8', cx + x, y0 + 0.06, zz + 0.05, 0.28, 0.12, 0.11);
    }
  }
  for (const x of bays) {
    if (x === 0) panel(B, 'xwin', cx, 1.42, zf + 0.012, 0.72, 1.78, 0, XW.door);
    else panel(B, 'xwin', cx + x, 1.5, zf + 0.012, 0.6, 1.36, 0, XW.arch);
    if (x === 0) panel(B, 'xwin', cx, 3.3, zf - 0.028, 0.66, 0.66, 0, XW.round);
    else panel(B, 'xwin', cx + x, 3.28, zf - 0.028, 0.48, 0.98, 0, XW.arch);
  }
  for (const z of [-0.9, 0.9]) { panel(B, 'xwin', cx - W / 2 - 0.012, 1.5, cz + z, 0.6, 1.36, -Math.PI / 2, XW.arch); panel(B, 'xwin', cx - W / 2 + 0.028, 3.28, cz + z, 0.48, 0.98, -Math.PI / 2, XW.arch); }
  // 中间山花：弓形楣 + 钟 + 两侧卷涡 + 顶上石瓶
  B.pm('marble', pedimentGeo(B, 1.0, 0.62, 0.24), '#f3eee6', B.mat4(cx, 4.2, zf + 0.02, 1, 1, 1, 0, 0, 0));
  panel(B, 'xwin', cx, 4.47, zf + 0.15, 0.44, 0.44, 0, XW.clock);
  if (!low) for (const s of [-1, 1]) B.p('marble', K.TORUS, '#ece6da', cx + s * 1.05, 4.33, zf + 0.05, 0.14, 0.14, 0.2, 0, 0, s > 0 ? -0.6 : Math.PI + 0.6);
  urn(B, cx, zf + 0.02, 0.7, 4.82);
  for (const sx of [-1, 1]) urn(B, cx + sx * (W / 2 + 0.05), zf + 0.05, 0.72, 4.2);
  // 琉璃庑殿顶 + 金穹顶
  B.at(cx, 4.2, cz, 0, () => roof(B, { type: 'wudian', W: W + 0.9, D: D + 0.9, H: 1.28, color: '#2f7f73', ov: 0.42 }));
  const yd = 5.22;
  B.p('marble', K.cyl(1, 1, 8), '#efe9de', cx, yd + 0.3, cz, 0.66, 0.6, 0.66, 0, Math.PI / 8, 0);
  B.p('marble', K.cyl(1, 1, 8), '#f6f1e9', cx, yd + 0.63, cz, 0.74, 0.08, 0.74, 0, Math.PI / 8, 0);
  for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2; panel(B, 'xwin', cx + Math.sin(a) * 0.62, yd + 0.32, cz + Math.cos(a) * 0.62, 0.34, 0.34, a, XW.round); }
  B.p('tile', kgeo(B, 'HEMI'), '#e2a72e', cx, yd + 0.66, cz, 0.68, 0.78, 0.68, 0, 0, 0, { uvm: 'own', uvr: [0, 0, 12, 2.4] });
  if (!low) for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; B.p('gold', K.TORUS, '#d9a83a', cx, yd + 0.66, cz, 0.7, 0.8, 0.035, 0, a + Math.PI / 2, 0); }
  B.p('marble', K.cyl(1, 1, 8), '#f3eee6', cx, yd + 1.57, cz, 0.15, 0.3, 0.15);
  B.p('gold', K.cone(8), '#d9a83a', cx, yd + 1.82, cz, 0.2, 0.22, 0.2);
  B.p('gold', K.SPH, '#f0c24a', cx, yd + 2.0, cz, 0.08, 0.08, 0.08);
  B.p('gold', K.cone(6), '#e9b43c', cx, yd + 2.3, cz, 0.025, 0.5, 0.025);
  B.block(cx - W / 2 - 0.2, cz - D / 2 - 0.2, cx + W / 2 + 0.2, cz + D / 2 + 0.2);

  // 东翼：x∈[6.4,9.6]，一层，平顶栏杆 + 石瓶，门廊两柱
  const ex = 8.0, ez = -9.35, EW = 3.2, ED = 2.5, ef = ez + ED / 2;
  B.p('stone', K.BOX, '#cdc4b4', ex, 0.225, ez, EW + 0.2, 0.45, ED + 0.3);
  B.p('marble', K.BOX, '#efe9de', ex, 1.4, ez, EW, 1.9, ED);
  B.p('marble', K.BOX, '#f4efe6', ex, 2.42, ez, EW + 0.26, 0.15, ED + 0.26);
  B.p('marble', K.BOX, '#e9e3d6', ex, 2.53, ez, EW + 0.1, 0.07, ED + 0.1);
  for (const x of [-1.5, -0.55, 0.55, 1.5]) {
    B.p('marble', K.BOX, '#f7f3ec', ex + x, 1.4, ef + 0.03, 0.2, 1.9, 0.07);
    B.p('marble', K.BOX, '#f9f6f0', ex + x, 2.3, ef + 0.05, 0.28, 0.08, 0.1);
  }
  for (const x of [-1.02, 1.02]) panel(B, 'xwin', ex + x, 1.42, ef + 0.012, 0.6, 1.5, 0, XW.door);
  panel(B, 'xwin', ex, 1.4, ef + 0.012, 0.66, 1.62, 0, XW.door);
  for (const z of [-0.55, 0.55]) panel(B, 'xwin', ex + EW / 2 + 0.012, 1.45, ez + z, 0.56, 1.3, Math.PI / 2, XW.arch);
  for (const sx of [-1, 1]) {
    B.p('marble', K.cyl(1, 1.08, 10), '#e9e3d7', ex + sx * 0.46, 0.5, ef + 0.42, 0.09, 0.1, 0.09);
    B.p('marble', K.cyl(0.88, 1, 12), '#f6f2ea', ex + sx * 0.46, 1.38, ef + 0.42, 0.065, 1.7, 0.065);
    B.p('marble', K.BOX, '#f2ede4', ex + sx * 0.46, 2.27, ef + 0.42, 0.18, 0.08, 0.18);
  }
  B.p('marble', K.BOX, '#f4efe6', ex, 2.36, ef + 0.24, 1.18, 0.14, 0.5);
  B.pm('marble', pedimentGeo(B, 0.62, 0.34, 0.46), '#f1ebe1', B.mat4(ex, 2.43, ef + 0.24, 1, 1, 1, 0, 0, 0));
  for (let s = 0; s < 3; s++) B.p('marble', K.BOX, '#e6dfd2', ex, 0.075 + s * 0.15, ef + 0.62 - s * 0.12, 1.3, 0.15, 0.24);
  for (const sx of [-1, 1]) hangLamp(B, ex + sx * 0.46, 1.98, ef + 0.5, 0.8);
  const bx0 = ex - EW / 2 + 0.08, bx1 = ex + EW / 2 - 0.08, bz0 = ez - ED / 2 + 0.08, bz1 = ef - 0.08;
  balustrade(B, [bx0, bz1], [bx1, bz1], 2.56, { h: 0.4 });
  balustrade(B, [bx1, bz1], [bx1, bz0], 2.56, { h: 0.4 });
  for (const [x, z] of [[bx0, bz1], [bx1, bz1], [bx1, bz0]]) urn(B, x, z, 0.62, 2.98);
  B.block(ex - EW / 2 - 0.1, ez - ED / 2 - 0.15, ex + EW / 2 + 0.1, ef + 0.75);
}

// ---------- 大水法：石龛、贝壳形水池、铜鲤、喷泉（默认停）----------
function dashuifa(B, C, pts, shellR) {
  const K = B.K, T = B.T, low = B.low;
  // 池沿：沿扇贝形轮廓扫一圈截面
  const nrm = pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)]; let nx = b[1] - a[1], nz = -(b[0] - a[0]); const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l; if (nx * (p[0] - C.x) + nz * (p[1] - C.z) < 0) { nx = -nx; nz = -nz; } return [nx, nz]; });
  const prof = [[-0.02, 0.22], [0.0, 0.4], [0.05, 0.44], [0.2, 0.44], [0.25, 0.4], [0.26, 0.3], [0.24, 0.08], [0.3, 0.0]];
  const rim = sweepGeo(T, pts, nrm, prof);
  { const n = rim.attributes.normal; let up = 0; for (let i = 0; i < n.count; i++) up += n.getY(i); if (up < 0) { const p = rim.attributes.position.array; for (let i = 0; i < p.length; i += 9) for (let k = 0; k < 3; k++) { const t = p[i + 3 + k]; p[i + 3 + k] = p[i + 6 + k]; p[i + 6 + k] = t; } rim.computeVertexNormals(); } }
  B.pm('marble', rim, '#ece6da', new T.Matrix4());
  // 后沿两段矮墙（石龛两侧）
  for (const [x0, x1] of [[C.x - 2.3, C.x - 1.6], [C.x + 1.6, C.x + 2.3]]) B.p('marble', K.BOX, '#e6e0d3', (x0 + x1) / 2, 0.22, C.z - 0.12, x1 - x0, 0.44, 0.26);
  waterMesh(B, { kind: 'poly', pts: pts.slice() }, { y: 0.31, list: false });
  B.water.push({ kind: 'ellipse', x: C.x, z: C.z + 1.1, a: 1.5, b: 0.75, y: 0.31 });
  const outer = pts.map((p, i) => [p[0] + nrm[i][0] * 0.28, p[1] + nrm[i][1] * 0.28]);
  B.poly(outer.concat([[C.x - 2.5, C.z - 0.3], [C.x + 2.5, C.z - 0.3]]), MARGIN, B.hard);
  // 石龛：基座、两侧翼墙 + 卷涡、中间拱龛（半穹贝壳）、檐、弓形山花、顶瓶
  const zN = C.z - 0.36;
  B.p('stone', K.BOX, '#d3cbbd', C.x, 0.21, zN, 3.3, 0.42, 0.56);
  for (const s of [-1, 1]) {
    const wx = C.x + s * 1.2;
    B.p('marble', K.BOX, '#ebe5d9', wx, 0.42 + 0.8, zN - 0.02, 0.76, 1.6, 0.4);
    B.p('marble', K.BOX, '#f4efe6', wx, 2.06, zN - 0.02, 0.86, 0.1, 0.48);
    B.p('marble', K.BOX, '#ddd5c6', wx, 1.2, zN + 0.19, 0.46, 0.9, 0.02);
    B.p('marble', K.TORUS, '#efe9df', wx - s * 0.12, 2.32, zN, 0.24, 0.24, 0.36, 0, 0, s > 0 ? Math.PI * 0.85 : Math.PI * 0.15 - 0.3);
    urn(B, C.x + s * 1.48, zN - 0.02, 0.62, 2.11);
    const px = C.x + s * 0.86;
    B.p('marble', K.BOX, '#efe9de', px, 0.42 + 1.24, zN, 0.34, 2.48, 0.46);
    B.p('marble', K.BOX, '#f8f4ec', px, 0.42 + 1.24, zN + 0.24, 0.2, 2.3, 0.04);
    B.p('marble', K.BOX, '#f9f6f0', px, 2.86, zN + 0.02, 0.42, 0.1, 0.52);
  }
  B.p('marble', K.BOX, '#e2dbcd', C.x, 1.21, zN - 0.16, 1.4, 1.58, 0.14); // 龛背墙只到起拱处，上面露出半穹贝壳
  B.pm('marble', archGeo(B, 0.69, 0.69, 0.9, 0.44), '#ece6da', B.mat4(C.x, 2.0, zN, 1, 1, 1, 0, 0, 0));
  B.pm('marble', archRingGeo(B, 0.69, 0.8, 0.48), '#f6f2ea', B.mat4(C.x, 2.0, zN, 1, 1, 1, 0, 0, 0));
  B.p('marble', kgeo(B, 'SHELL'), '#f1ece2', C.x, 2.0, zN - 0.08, 0.68, 0.66, 0.3);
  B.p('marble', K.BOX, '#f6f1e9', C.x, 2.98, zN, 2.08, 0.18, 0.56);
  B.pm('marble', pedimentGeo(B, 1.04, 0.42, 0.4), '#f1ebe1', B.mat4(C.x, 3.07, zN, 1, 1, 1, 0, 0, 0));
  urn(B, C.x, zN, 0.72, 3.48);
  // 龛里的铜面具出水口，下面承水的半圆石盆
  B.p('bronze', K.SPH, '#6f7f5f', C.x, 1.25, zN + 0.1, 0.15, 0.17, 0.08);
  B.p('bronze', K.SPH, '#5f6f50', C.x, 1.17, zN + 0.16, 0.06, 0.05, 0.06);
  for (const s of [-1, 1]) B.p('bronze', K.SPH, '#7a8a66', C.x + s * 0.13, 1.33, zN + 0.1, 0.06, 0.06, 0.04);
  B.p('marble', kgeo(B, 'HCYL'), '#ece6da', C.x, 0.52, zN + 0.3, 0.46, 0.2, 0.46);
  B.p('stone', K.cyl(0.8, 1, 10), '#cfc7b8', C.x, 0.32, zN + 0.3, 0.16, 0.24, 0.16);
  B.block(C.x - 1.68, zN - 0.32, C.x + 1.68, zN + 0.3);
  // 铜鲤：六尾，跃在池沿上，嘴朝池心的喷口
  const J = [C.x, 0.32, C.z + 1.1];
  const carps = [];
  for (const deg of [22.5, 45, 67.5, 112.5, 135, 157.5]) {
    const th = (deg * Math.PI) / 180, r = shellR(th) + 0.11, x = C.x + Math.cos(th) * r, z = C.z + Math.sin(th) * r;
    const ry = Math.atan2(J[0] - x, J[2] - z);
    B.at(x, 0.44, z, ry, () => {
      B.p('stone', rockGeo(B, 2), '#b9b3a6', 0, 0.02, 0, 0.13, 0.1, 0.13, 0, 0, 0, { ao: false });
      B.p('bronze', K.SPH, '#5e7d62', 0, 0.2, 0.02, 0.07, 0.085, 0.19, -0.75, 0, 0);
      B.p('bronze', K.SPH, '#6d8a66', 0, 0.3, 0.13, 0.055, 0.06, 0.07, -0.9, 0, 0);
      B.p('bronze', K.cone(4), '#4f6a52', 0, 0.09, -0.1, 0.1, 0.14, 0.025, 2.4, 0, 0);
      for (const s of [-1, 1]) B.p('bronze', K.BOX, '#4f6a52', s * 0.07, 0.18, 0.02, 0.06, 0.012, 0.07, 0, 0, s * 0.5);
    });
    carps.push([x + Math.sin(ry) * 0.17, 0.44 + 0.36, z + Math.cos(ry) * 0.17]);
  }
  rock(B, J[0], 0.2, J[2], 0.16, '#a9a395', 0, 3);
  B.p('bronze', K.cyl(0.7, 1, 8), '#6f7f5f', J[0], 0.36, J[2], 0.05, 0.12, 0.05);

  // ---------- 喷泉：粒子 + 水柱芯 + 水花圈 ----------
  const g6 = 6.0, tf = 0.95;
  const jets = [{ o: [J[0], 0.42, J[2]], v: [0, 5.3, 0], sp: 0.36, rate: low ? 44 : 92, sz: 0.12 }];
  for (const m of carps) { const v = [(J[0] - m[0]) / tf, (0.34 - m[1]) / tf + 0.5 * g6 * tf, (J[2] - m[2]) / tf]; jets.push({ o: m, v, sp: 0.08, rate: low ? 12 : 26, sz: 0.095 }); }
  jets.push({ o: [C.x, 1.17, zN + 0.22], v: [0, -0.1, 0.42], sp: 0.04, rate: low ? 10 : 18, sz: 0.08, low: 0.56 });
  const NP = low ? 260 : 520;
  const P = particleSystem(B, NP, K.flake, false);
  P.pts.visible = false; P.pts.name = 'fountain';
  const vel = new Float32Array(NP * 3), floor = new Float32Array(NP), alive = new Uint8Array(NP), acc = jets.map(() => 0);
  const rr = rng(4242), c = new T.Color('#eef8ff');
  let ptr = 0, nAlive = 0;
  if (!K.streak) TEXGEN.streak(K);
  const mkJetMat = (rx, ry) => { const am = K.streak.clone(); am.needsUpdate = true; am.wrapS = am.wrapT = T.RepeatWrapping; am.repeat.set(rx, ry); B.disposers.push(() => am.dispose()); return [new T.MeshStandardMaterial({ color: '#e8f6ff', emissive: '#9cc4d8', emissiveIntensity: 0.3, roughness: 0.12, metalness: 0, transparent: true, opacity: 0, alphaMap: am, depthWrite: false }), am]; };
  const [cMat, cMap] = mkJetMat(2, 1.5);
  const core = new T.Mesh(new T.CylinderGeometry(0.045, 0.075, 1, 8, 1, true).translate(0, 0.5, 0), cMat);
  core.position.set(J[0], 0.36, J[2]); core.visible = false; core.userData.dynamic = true; core.name = 'jet';
  B.root.add(core);
  const tubes = [];
  for (const m of carps) {
    const v = [(J[0] - m[0]) / tf, (0.34 - m[1]) / tf + 0.5 * g6 * tf, (J[2] - m[2]) / tf], ps = [];
    for (let i = 0; i <= 10; i++) { const t = (i / 10) * tf * 0.96; ps.push(new T.Vector3(m[0] + v[0] * t, m[1] + v[1] * t - 0.5 * g6 * t * t, m[2] + v[2] * t)); }
    tubes.push(new T.TubeGeometry(new T.CatmullRomCurve3(ps), 12, 0.034, 6, false));
  }
  const [aMat, aMap] = mkJetMat(3, 1);
  const arcs = new T.Mesh(mergeGeos(T, tubes), aMat);
  arcs.visible = false; arcs.userData.dynamic = true; arcs.name = 'jet-arcs';
  B.root.add(arcs);
  const foam = new T.Mesh(new T.RingGeometry(0.06, 0.42, 20).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: K.puff, color: '#ffffff', transparent: true, opacity: 0, depthWrite: false }));
  foam.position.set(J[0], 0.325, J[2]); foam.visible = false; foam.userData.dynamic = true; foam.name = 'jet-foam';
  B.root.add(foam);
  let p = 0, target = 0;
  B.onUpdate((t, dt) => {
    dt = Math.min(dt, 0.1);
    p += (target - p) * (1 - Math.exp(-dt * (target > p ? 1.5 : 2.2)));
    if (target === 0 && p < 0.004) p = 0;
    const on = p > 0.01;
    if (on) jets.forEach((j, k) => {
      acc[k] += j.rate * p * dt;
      while (acc[k] >= 1) {
        acc[k] -= 1;
        let i = -1; for (let q = 0; q < NP; q++) { const ii = (ptr + q) % NP; if (!alive[ii]) { i = ii; break; } }
        if (i < 0) { acc[k] = 0; break; }
        ptr = (i + 1) % NP; alive[i] = 1; nAlive++;
        const s = 0.55 + 0.45 * p, jx = (rr() - 0.5) * j.sp, jz = (rr() - 0.5) * j.sp;
        P.pos[i * 3] = j.o[0] + jx * 0.2; P.pos[i * 3 + 1] = j.o[1]; P.pos[i * 3 + 2] = j.o[2] + jz * 0.2;
        vel[i * 3] = j.v[0] * s + jx; vel[i * 3 + 1] = j.v[1] * (k === 0 ? Math.sqrt(p) : s) * (0.94 + rr() * 0.08); vel[i * 3 + 2] = j.v[2] * s + jz;
        floor[i] = j.low || 0.32;
        P.size[i] = j.sz * (0.8 + rr() * 0.5); P.rot[i] = rr() * 6;
        P.col.set([c.r, c.g, c.b, 0.0], i * 4);
      }
    });
    if (nAlive) {
      for (let i = 0; i < NP; i++) {
        if (!alive[i]) continue;
        vel[i * 3 + 1] -= g6 * dt;
        P.pos[i * 3] += vel[i * 3] * dt; P.pos[i * 3 + 1] += vel[i * 3 + 1] * dt; P.pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
        P.col[i * 4 + 3] = Math.min(0.78, P.col[i * 4 + 3] + dt * 6);
        if (P.pos[i * 3 + 1] < floor[i] && vel[i * 3 + 1] < 0) { alive[i] = 0; nAlive--; P.col[i * 4 + 3] = 0; }
      }
      P.flush();
    }
    P.pts.visible = nAlive > 0;
    const k = Math.min(1, p * 1.25);
    core.visible = arcs.visible = foam.visible = on;
    if (on) {
      core.scale.set(1, 0.15 + 2.05 * k * k, 1);
      cMat.opacity = 0.55 * k; aMat.opacity = 0.56 * k * k; foam.material.opacity = 0.6 * k;
      cMap.offset.y -= dt * 1.6; aMap.offset.x -= dt * 1.2;
      foam.rotation.y += dt * 0.6; foam.scale.setScalar(1 + 0.12 * Math.sin(t * 5));
    }
  });
  return { set(v) { target = v ? 1 : 0; }, p: () => p };
}

// ---------- 机房：石砌小屋，南面大拱门，里面两只阀门（A 红、B 蓝）、飞轮水泵 ----------
function machineRoom(B) {
  const K = B.K, T = B.T, low = B.low;
  const x0 = 9.6, x1 = 12.5, z0 = -7.25, z1 = -4.8, wt = 0.24, H = 2.35, dc = 10.6, hw = 0.75, spr = 1.45;
  const cxm = (x0 + x1) / 2, czm = (z0 + z1) / 2, st = '#b9b1a3';
  // 门口的人（valve 一带）在前墙外面，不该让整间屋子淡掉：触发盒只到前墙里皮
  (B.fadeClip = B.fadeClip || {})['machine:shell'] = box => { box.max.z = Math.min(box.max.z, z1 - wt / 2 - 0.02); };
  B.group('machine:shell', () => {
    B.p('stone', K.BOX, st, cxm, H / 2, z0 + wt / 2, x1 - x0, H, wt);
    B.p('stone', K.BOX, st, x0 + wt / 2, H / 2, czm, wt, H, z1 - z0);
    B.p('stone', K.BOX, st, x1 - wt / 2, H / 2, czm, wt, H, z1 - z0);
    B.p('stone', K.BOX, st, (x0 + dc - hw) / 2, H / 2, z1 - wt / 2, dc - hw - x0, H, wt);
    B.p('stone', K.BOX, st, (dc + hw + x1) / 2, H / 2, z1 - wt / 2, x1 - dc - hw, H, wt);
    B.pm('stone', archGeo(B, hw, hw, H - spr, wt), st, B.mat4(dc, spr, z1 - wt / 2, 1, 1, 1, 0, 0, 0));
    B.pm('stone', archRingGeo(B, hw, hw + 0.16, wt + 0.05), '#ddd6c8', B.mat4(dc, spr, z1 - wt / 2, 1, 1, 1, 0, 0, 0));
    B.p('stone', K.BOX, '#e7e1d6', dc, spr + hw + 0.08, z1 + 0.02, 0.18, 0.26, wt + 0.06);
    for (const [x, z] of [[x0, z1], [x1, z1], [x0, z0], [x1, z0]]) for (let i = 0; i < 5; i++) B.p('stone', K.BOX, '#d6cfc1', x + (x < cxm ? 0.1 : -0.1) * (i % 2), 0.24 + i * 0.47, z + (z < czm ? 0.1 : -0.1) * ((i + 1) % 2), 0.3 + 0.12 * (i % 2), 0.42, 0.3 + 0.12 * ((i + 1) % 2));
    B.p('stone', K.BOX, '#c9c1b2', cxm, H + 0.04, czm, x1 - x0 + 0.12, 0.08, z1 - z0 + 0.12);
    // 两坡石板顶（脊沿 x）+ 山尖 + 烟囱
    const hd = (z1 - z0) / 2 + 0.22, Hr = 0.62, a = Math.atan2(Hr, hd), Ls = Math.hypot(Hr, hd);
    for (const s of [-1, 1]) B.p('stone', K.BOX, '#5f5d5a', cxm, H + 0.08 + Hr / 2, czm + s * hd / 2, x1 - x0 + 0.3, 0.07, Ls + 0.04, s * a, 0, 0, { ao: false });
    for (const x of [x0 + wt / 2, x1 - wt / 2]) B.p('stone', kgeo(B, 'RIDGE'), st, x, H + 0.08, czm, wt, Hr, 2 * (hd - 0.22));
    B.p('stone', K.BOX, '#4f4d4a', cxm, H + 0.1 + Hr, czm, x1 - x0 + 0.34, 0.08, 0.12, 0, 0, 0, { ao: false });
    B.p('brick', K.BOX, '#8a5a48', 12.05, H + 0.75, -6.6, 0.32, 0.9, 0.32);
    B.p('stone', K.BOX, '#5f5d5a', 12.05, H + 1.22, -6.6, 0.4, 0.06, 0.4, 0, 0, 0, { ao: false });
  }, true, 0.3);
  B.block(x0, z0, x1, z0 + wt); B.block(x0, z0, x0 + wt, z1); B.block(x1 - wt, z0, x1, z1);
  B.block(x0, z1 - wt, dc - hw, z1); B.block(dc + hw, z1 - wt, x1, z1);
  hangLamp(B, dc, spr + 0.38, z1 - wt - 0.12, 0.8);
  // 管道：屋里一根横管，两只阀门立在门里；往西穿墙，一直通到水池后沿
  const iron = '#3c3f44', zp = -5.62;
  B.p('iron', K.cyl(1, 1, 8), iron, (6.3 + 12.2) / 2, 0.14, zp, 0.06, 12.2 - 6.3, 0.06, 0, 0, Math.PI / 2);
  for (let x = 6.6; x < 12.2; x += 0.9) B.p('iron', K.cyl(1, 1, 8), '#2f3236', x, 0.14, zp, 0.085, 0.05, 0.085, 0, 0, Math.PI / 2);
  B.p('iron', K.SPH, iron, 6.3, 0.14, zp, 0.08, 0.08, 0.08);
  B.p('iron', K.cyl(1, 1, 8), iron, 6.3, 0.14, (zp - 6.05) / 2, 0.06, 6.05 + zp, 0.06, Math.PI / 2, 0, 0);
  for (const [vx, col, lab] of [[10.2, '#a3271c', 'A'], [11.0, '#2b5f86', 'B']]) {
    const vz = -5.42;
    B.p('iron', K.cyl(1, 1, 8), iron, vx, 0.45, vz, 0.055, 0.62, 0.055);
    B.p('iron', K.cyl(1, 1, 8), iron, vx, 0.3, (vz + zp) / 2, 0.05, vz - zp, 0.05, Math.PI / 2, 0, 0);
    B.p('iron', K.BOX, '#2f3236', vx, 0.8, vz, 0.14, 0.12, 0.14);
    B.p('iron', K.cyl(1, 1, 6), iron, vx, 0.86, vz + 0.1, 0.02, 0.2, 0.02, Math.PI / 2, 0, 0);
    B.p('lacquer', K.TORUS, col, vx, 0.86, vz + 0.2, 0.2, 0.2, 0.2);
    B.p('lacquer', K.TORUS, col, vx, 0.86, vz + 0.2, 0.2, 0.2, 0.2, 0, 0, Math.PI * 1.25);
    for (let k = 0; k < 4; k++) B.p('iron', K.BOX, '#2f3236', vx, 0.86, vz + 0.2, 0.36, 0.025, 0.025, 0, 0, (k * Math.PI) / 4);
    B.p('lacquer', K.cyl(1, 1, 8), col, vx, 0.86, vz + 0.21, 0.04, 0.04, 0.04, Math.PI / 2, 0, 0);
    B.p('matte', K.BOX, '#efe6d2', vx, 0.42, vz + 0.06, 0.12, 0.14, 0.01);
    B.p('matte', K.BOX, col, vx + (lab === 'A' ? -0.02 : 0.02), 0.42, vz + 0.066, 0.035, 0.08, 0.004);
    B.circ(vx, vz, 0.1, 0.18);
  }
  // 飞轮水泵：铁架、转轴、飞轮（会转）、泵缸
  const fx = 11.45, fy = 0.82, fz = -6.45;
  for (const s of [-1, 1]) { B.beam('iron', [fx + s * 0.32, 0.05, fz - 0.4], [fx + s * 0.32, fy, fz], 0.06, '#34373b'); B.beam('iron', [fx + s * 0.32, 0.05, fz + 0.4], [fx + s * 0.32, fy, fz], 0.06, '#34373b'); }
  B.p('iron', K.cyl(1, 1, 8), '#55585d', fx, fy, fz, 0.04, 0.82, 0.04, 0, 0, Math.PI / 2);
  B.p('iron', K.cyl(1, 1, 12), '#4a4d52', 12.0, 0.45, fz, 0.16, 0.8, 0.16);
  B.p('bronze', K.cyl(1, 1, 12), '#8a6a3a', 12.0, 0.87, fz, 0.18, 0.05, 0.18);
  B.beam('iron', [11.82, fy, fz + 0.16], [12.0, 0.95, fz], 0.035, '#55585d');
  B.block(11.0, fz - 0.55, 12.3, fz + 0.5);
  let wheel = null;
  {
    const parts = [], add = (g, c, x, y, z, sx, sy, sz, rx, ry, rz) => parts.push({ g, c, m: B.mat4(x, y, z, sx, sy, sz, rx, ry, rz), ao: false });
    add(K.TORUS, '#3a3d42', 0, 0, 0, 0.52, 0.52, 0.42, 0, Math.PI / 2, 0);
    add(K.TORUS, '#3a3d42', 0, 0, 0, 0.52, 0.52, 0.42, Math.PI * 1.25, Math.PI / 2, 0);
    for (let k = 0; k < 6; k++) add(K.BOX, '#46494e', 0, 0, 0, 0.04, 1.0, 0.04, (k * Math.PI) / 6, 0, 0);
    add(K.cyl(1, 1, 10), '#8a6a3a', 0, 0, 0, 0.09, 0.12, 0.09, 0, 0, Math.PI / 2);
    wheel = new T.Mesh(mergeParts(T, K, parts, MS.iron), makeMat(B, 'iron'));
    wheel.position.set(fx - 0.2, fy, fz);
    wheel.castShadow = !low; wheel.receiveShadow = true; wheel.userData.dynamic = true; wheel.name = 'flywheel';
    B.root.add(wheel);
  }
  // 工作台、木箱、绳、水桶
  B.p('wood', K.BOX, '#6e4a32', 9.98, 0.42, -6.6, 0.5, 0.05, 1.0);
  for (const sz of [-0.42, 0.42]) B.p('wood', K.BOX, '#5a3c28', 9.98, 0.2, -6.6 + sz, 0.44, 0.4, 0.05);
  B.p('iron', K.BOX, '#55585d', 9.95, 0.47, -6.85, 0.2, 0.04, 0.05, 0, 0.4, 0);
  B.p('iron', K.cyl(1, 1, 6), '#55585d', 10.02, 0.47, -6.4, 0.015, 0.25, 0.015, 0, 0, Math.PI / 2);
  B.p('matte', K.cyl(1, 1, 8), '#6e5a3a', 9.96, 0.5, -6.2, 0.06, 0.12, 0.06);
  B.block(9.7, -7.15, 10.28, -6.05, 0.2);
  for (const [x, z, s] of [[12.1, -5.35, 0.32], [11.8, -5.3, 0.26]]) { B.p('wood', K.BOX, '#7a5536', x, s / 2, z, s, s, s); B.p('wood', K.BOX, '#5f4128', x, s / 2, z, s + 0.01, 0.04, s + 0.01); }
  B.block(11.6, -5.52, 12.3, -5.1, 0.2);
  B.p('matte', K.TORUS, '#a8885a', 10.95, 0.04, -6.95, 0.2, 0.2, 0.2, Math.PI / 2, 0, 0);
  B.p('wood', K.cyl(1, 0.86, 10), '#7a5536', 10.5, 0.15, -6.95, 0.13, 0.3, 0.13);
  return wheel;
}

// ---------- 宴会平台（低汉白玉台，宝瓶栏杆；御席 + 东西两席；灯杆、灯串）----------
function banquetTerrace(B) {
  const K = B.K, low = B.low, h = 0.22;
  const X0 = 1.6, X1 = 10.6, Z0 = -1.6, Z1 = 3.9;
  B.p('marble', K.BOX, '#e2dbcd', (X0 + X1) / 2, 0.08, (Z0 + Z1) / 2, X1 - X0 + 0.12, 0.16, Z1 - Z0 + 0.12);
  B.p('marble', K.BOX, '#efe9de', (X0 + X1) / 2, 0.19, (Z0 + Z1) / 2, X1 - X0 + 0.04, 0.06, Z1 - Z0 + 0.04);
  B.raise(X0, Z0, X1, Z1, h);
  // 开口：北 x∈[3.1,4.9]（对水法）、东 z∈[-1.2,0.4]（去机房）、南 x∈[5.0,8.6]（去草坪）、西 z∈[2.4,3.7]（去万花阵）
  const edges = [
    [[X0, Z0], [3.1, Z0]], [[4.9, Z0], [X1, Z0]],
    [[X1, Z0], [X1, -1.2]], [[X1, 0.4], [X1, Z1]],
    [[X0, Z1], [5.0, Z1]], [[8.6, Z1], [X1, Z1]],
    [[X0, Z0], [X0, 2.4]], [[X0, 3.7], [X0, Z1]],
  ];
  const inset = p => [p[0] + (p[0] === X0 ? 0.1 : p[0] === X1 ? -0.1 : 0), p[1] + (p[1] === Z0 ? 0.1 : p[1] === Z1 ? -0.1 : 0)];
  for (const [a, b] of edges) {
    balustrade(B, inset(a), inset(b), h, { h: 0.44 });
    B.seg(a[0], a[1], b[0], b[1], 0.06);
  }
  // 台阶（两级）
  const steps = (x0, z0, x1, z1, dir) => {
    const ns = 2, run = 0.42;
    for (let s = 0; s < ns; s++) {
      const top = (h * (ns - s)) / ns, d = (run * (s + 1)) / ns, col = s ? '#e7e1d5' : '#eee8dd';
      if (dir === 's') B.p('marble', K.BOX, col, (x0 + x1) / 2, top / 2, Z1 + d / 2, x1 - x0, top, d);
      if (dir === 'n') B.p('marble', K.BOX, col, (x0 + x1) / 2, top / 2, Z0 - d / 2, x1 - x0, top, d);
      if (dir === 'e') B.p('marble', K.BOX, col, X1 + d / 2, top / 2, (z0 + z1) / 2, d, top, z1 - z0);
      if (dir === 'w') B.p('marble', K.BOX, col, X0 - d / 2, top / 2, (z0 + z1) / 2, d, top, z1 - z0);
    }
    if (dir === 's') B.ramp(x0, Z1, x1, Z1 + run, h, 0);
    if (dir === 'n') B.ramp(x0, Z0, x1, Z0 - run, h, 0);
    if (dir === 'e') B.at(X1, 0, (z0 + z1) / 2, Math.PI / 2, () => B.ramp(-(z1 - z0) / 2, 0, (z1 - z0) / 2, run, h, 0));
    if (dir === 'w') B.at(X0, 0, (z0 + z1) / 2, -Math.PI / 2, () => B.ramp(-(z1 - z0) / 2, 0, (z1 - z0) / 2, run, h, 0));
  };
  steps(5.0, 0, 8.6, 0, 's'); steps(3.1, 0, 4.9, 0, 'n'); steps(0, -1.2, 0, 0.4, 'e'); steps(0, 2.4, 0, 3.7, 'w');
  // 地毯：御席前一块红毯
  B.p('cloth', K.BOX, '#9e2a22', 6.0, h + 0.006, 0.6, 2.4, 0.012, 3.2, 0, 0, 0, { ao: false });
  B.p('cloth', K.BOX, '#d9a83a', 6.0, h + 0.008, 0.6, 2.2, 0.012, 3.0, 0, 0, 0, { ao: false });
  B.p('cloth', K.BOX, '#b2322a', 6.0, h + 0.01, 0.6, 2.04, 0.012, 2.84, 0, 0, 0, { ao: false });
  // 御席：屏风、宝座、黄锦桌
  B.at(0, h, 0, 0, () => screen(B, 6.0, -1.33, 2.6, 1.45));
  B.block(4.65, -1.48, 7.35, -1.18);
  chair(B, 6.0, -0.95, 0, 1.18, h, '#7a3a1e');
  B.p('gold', K.BOX, '#d9a83a', 6.0, h + 1.15, -1.14, 0.62, 0.06, 0.05);
  B.block(5.72, -1.18, 6.28, -0.78, 0.08);
  banquetTable(B, 5.3, 6.7, 0.05, 0.55, h, { cloth: '#e6b43a', runner: '#a3271c', oneSide: 1 });
  // 东西两席（白桌布、金烛台）
  banquetTable(B, 2.0, 2.7, 0.8, 2.6, h, { runner: '#c9952e' });
  banquetTable(B, 9.4, 10.1, 0.8, 2.6, h, { runner: '#c9952e' });
  for (const z of [1.3, 2.1]) { chair(B, 2.95, z, -Math.PI / 2, 1.0, h); chair(B, 9.15, z, Math.PI / 2, 1.0, h); B.circ(2.95, z, 0.12); B.circ(9.15, z, 0.12); }
  // 南口两侧桂花盆景（青花大盆）
  for (const [x, z] of [[4.2, 3.55], [9.4, 3.55]]) { // set out from the opening (centre x 6.8) so the pots never hide people standing by the steps
    B.p('matte', K.cyl(1, 0.75, 12), '#eef1f6', x, h + 0.2, z, 0.24, 0.4, 0.24);
    B.p('matte', K.cyl(1, 1, 12), '#3b5ba5', x, h + 0.3, z, 0.245, 0.08, 0.245);
    osmanthus(B, x, z, 0.62, { y: h + 0.36, block: false });
    B.circ(x, z, 0.25);
  }
  // 灯杆：四角；灯串沿北沿、东西两沿
  const ix0 = X0 + 0.25, ix1 = X1 - 0.25, iz0 = Z0 + 0.25, iz1 = Z1 - 0.25;
  for (const [x, z] of [[ix0, iz0], [ix1, iz0], [ix0, iz1], [ix1, iz1]]) lampPole(B, x, z, h, 2.25, x < 6 ? 0 : Math.PI);
  lanternString(B, [ix0, h + 2.2, iz0], [ix1, h + 2.2, iz0], low ? 9 : 14, 0.38);
  lanternString(B, [ix0, h + 2.2, iz1], [ix0, h + 2.2, iz0], low ? 3 : 5, 0.25);
  lanternString(B, [ix1, h + 2.2, iz1], [ix1, h + 2.2, iz0], low ? 3 : 5, 0.25);
  // 小香几、花瓶
  for (const [x, z] of [[4.4, -1.15], [7.6, -1.15]]) { B.p('wood', K.cyl(1, 1, 8), '#5a3524', x, h + 0.3, z, 0.17, 0.04, 0.17); B.p('wood', K.cyl(0.6, 1, 8), '#4a2c1e', x, h + 0.15, z, 0.05, 0.3, 0.05); B.p('matte', kgeo(B, 'URN'), '#eef1f6', x, h + 0.32, z, 0.12, 0.26, 0.12); B.p('leaf', K.ICO0, '#f2c43c', x, h + 0.62, z, 0.08, 0.06, 0.08, 0, 0, 0, { w: 0.2 }); B.circ(x, z, 0.12); }
}

// ---------- 烟火：一次性的一场（约 9 秒，自己停）；炸点跟着镜头，永远在画面上半部 ----------
// 所有尺寸按「炸点到镜头的距离 d」缩放，所以远景、对话近景里看起来一样大；颜色柔和、没有频闪；
// ctx.reduceMotion：只放 4 发、慢一些、暗一些，不闪光、不闪烁。
function fireworks(B) {
  const K = B.K, T = B.T, low = B.low, rm = !!B.ctx.reduceMotion;
  const N = low ? 460 : 900;
  if (!K.spark) TEXGEN.spark(K);
  const P = particleSystem(B, N, K.spark, true);
  P.pts.visible = false; P.pts.renderOrder = 4; P.pts.name = 'fireworks';
  let cam = null;
  const obr = P.pts.onBeforeRender;
  P.pts.onBeforeRender = function (r, s, c, ...a) { cam = c; obr.call(this, r, s, c, ...a); };
  const vel = new Float32Array(N * 3), age = new Float32Array(N).fill(9), life = new Float32Array(N).fill(1), grav = new Float32Array(N), drag = new Float32Array(N), s0 = new Float32Array(N), kind = new Uint8Array(N), a0 = new Float32Array(N), twk = new Uint8Array(N);
  const r = rng(2024), white = new T.Color('#ffffff');
  const PAL = [['#ffc94a', '#fff0b0'], ['#ff5544', '#ffbe55'], ['#ff6fc4', '#ffe0f1'], ['#3dffbd', '#d6fff0'], ['#a184ff', '#ffc6ee'], ['#4fb2ff', '#e0f3ff'], ['#ff9536', '#ffe08a']];
  let ptr = 0, live = 0;
  const alloc = () => { for (let q = 0; q < N; q++) { const i = (ptr + q) % N; if (age[i] >= life[i]) { ptr = (i + 1) % N; return i; } } return -1; };
  const spawn = (x, y, z, vx, vy, vz, lf, gr, dr, sz, c, k, a, tw = 0) => {
    const i = alloc(); if (i < 0) return -1;
    P.pos[i * 3] = x; P.pos[i * 3 + 1] = y; P.pos[i * 3 + 2] = z;
    vel[i * 3] = vx; vel[i * 3 + 1] = vy; vel[i * 3 + 2] = vz;
    age[i] = 0; life[i] = lf; grav[i] = gr; drag[i] = dr; s0[i] = sz; kind[i] = k; a0[i] = a; twk[i] = tw;
    P.size[i] = sz; P.rot[i] = r() * 6; P.col.set([c.r, c.g, c.b, 0], i * 4);
    return i;
  };
  // 炸点：画面上半部的一条视线上，取到地面距离的五到六成半；d = 到镜头的距离（尺寸都按它缩放）
  const pick = (idx) => {
    const sx = (((idx * 2) % 3) - 1) * 0.42 + (r() - 0.5) * 0.36, sy = 0.16 + r() * 0.46; // 左中右轮着放
    if (cam && cam.isCamera) {
      const v = new T.Vector3(sx, sy, 0.5).unproject(cam).sub(cam.position).normalize();
      const D = v.y < -0.06 ? cam.position.y / -v.y : 26;
      const p = cam.position.clone().addScaledVector(v, Math.min(26, D * (0.5 + r() * 0.15)));
      p.y = Math.max(2.4, p.y);
      return { p, d: Math.max(3, p.distanceTo(cam.position)) };
    }
    return { p: new T.Vector3(3 + r() * 6, 4.2 + r() * 1.6, -6.5 + r() * 3), d: 12 };
  };
  const SCHED = rm ? [0.3, 2.2, 4.1, 6.0] : low ? [0.2, 1.2, 2.2, 3.2, 4.2, 5.2, 6.0] : [0.2, 0.95, 1.6, 2.3, 2.9, 3.5, 4.2, 4.8, 5.4, 6.0, 6.3, 6.55];
  let show = null;
  const rockets = [];
  const c1 = new T.Color(), c2 = new T.Color();
  const burst = (R) => {
    const { p, d, idx } = R;
    const pal = PAL[(idx * 3 + Math.floor(r() * 2)) % PAL.length];
    const type = rm ? 0 : idx % 4 === 3 ? 1 : idx % 3 === 2 ? 2 : idx % 5 === 4 ? 3 : 0;
    const bright = rm ? 0.72 : 1.05, kn = (low ? 0.56 : 1) * (rm ? 0.55 : 1), sl = rm ? 0.75 : 1;
    c1.set(type === 1 ? '#ffc65a' : pal[0]).multiplyScalar(bright); c2.set(type === 1 ? '#fff2c8' : pal[1]).multiplyScalar(bright);
    const sz = d * (low ? 0.017 : 0.0145);
    let ex = null, ey = null;
    if (type === 2 && cam) { const f = new T.Vector3(); cam.getWorldDirection(f); ex = new T.Vector3().crossVectors(f, new T.Vector3(0, 1, 0)).normalize(); ey = new T.Vector3().crossVectors(ex, f).normalize(); }
    const shell = (n, v0, dr, gr, lf, cA, cB, tw, ring) => {
      for (let i = 0; i < n; i++) {
        let dx, dy, dz;
        if (ring) { const a = (i / n) * Math.PI * 2 + r() * 0.05; dx = ex.x * Math.cos(a) + ey.x * Math.sin(a); dy = ex.y * Math.cos(a) + ey.y * Math.sin(a); dz = ex.z * Math.cos(a) + ey.z * Math.sin(a); }
        else { const u = r() * 2 - 1, a = r() * Math.PI * 2, s = Math.sqrt(1 - u * u); dx = s * Math.cos(a); dy = u; dz = s * Math.sin(a); }
        const v = v0 * (0.86 + r() * 0.24);
        spawn(p.x, p.y, p.z, dx * v, dy * v + 0.04 * d, dz * v, lf * (0.85 + r() * 0.3), gr, dr, sz * (0.85 + r() * 0.3), i % 3 ? cA : cB, 1, 1, tw);
      }
    };
    if (type === 1) shell(Math.round(70 * kn), 0.25 * d * sl, 2.2, 0.15 * d, 2.4, c1, c2, rm ? 0 : 1, false); // 金柳：慢慢垂下
    else if (type === 2) { shell(Math.round(54 * kn), 0.3 * d, 1.9, 0.05 * d, 1.6, c1, c1, 0, true); shell(Math.round(22 * kn), 0.12 * d, 1.9, 0.05 * d, 1.3, c2, c2, 0, false); } // 环 + 花心
    else if (type === 3) { shell(Math.round(60 * kn), 0.33 * d, 1.85, 0.07 * d, 1.65, c1, c1, 0, false); shell(Math.round(26 * kn), 0.15 * d, 1.85, 0.07 * d, 1.4, c2, c2, 0, false); } // 双层菊
    else shell(Math.round(84 * kn), 0.32 * d * sl, 1.8, 0.07 * d, 1.6 / sl, c1, c2, 0, false); // 牡丹
    if (!rm) spawn(p.x, p.y, p.z, 0, 0, 0, 0.45, 0, 0, 0.15 * d, c1.clone().lerp(white, 0.5).multiplyScalar(0.7), 2, 0.26);
  };
  B.onUpdate((t, dt) => {
    dt = Math.min(dt, 0.1);
    if (show) {
      show.t += dt;
      while (show.k < SCHED.length && show.t >= SCHED[show.k]) {
        const { p, d } = pick(show.k), rise = 0.3 * d * (0.9 + r() * 0.2), dur = (0.62 + r() * 0.14) * (rm ? 1.3 : 1);
        const i = spawn(p.x, p.y - rise, p.z, 0, 0, 0, dur, 0, 0, d * 0.015, new T.Color('#ffe2b0').multiplyScalar(rm ? 0.8 : 1.15), 3, 1);
        rockets.push({ i, p, d, dur, rise, idx: show.k, trail: 0 });
        show.k++;
      }
      if (show.k >= SCHED.length && !rockets.length && live === 0) show = null;
    }
    for (let q = rockets.length - 1; q >= 0; q--) {
      const R = rockets[q], i = R.i;
      if (i < 0 || kind[i] !== 3) { rockets.splice(q, 1); continue; }
      const k = Math.min(1, age[i] / R.dur), e = 1 - (1 - k) * (1 - k);
      P.pos[i * 3] = R.p.x; P.pos[i * 3 + 1] = R.p.y - R.rise * (1 - e); P.pos[i * 3 + 2] = R.p.z;
      R.trail += dt;
      if (R.trail > 0.035) { R.trail = 0; spawn(R.p.x + (r() - 0.5) * 0.004 * R.d, P.pos[i * 3 + 1] - 0.006 * R.d, R.p.z, 0, -0.02 * R.d, 0, 0.4, 0.03 * R.d, 0.5, R.d * 0.011, new T.Color('#ffbf70').multiplyScalar(0.9), 4, 0.55); }
      if (age[i] + dt >= life[i]) { burst(R); age[i] = life[i]; kind[i] = 0; P.col[i * 4 + 3] = 0; rockets.splice(q, 1); }
    }
    live = 0;
    for (let i = 0; i < N; i++) {
      if (age[i] >= life[i]) { if (P.col[i * 4 + 3] !== 0) P.col[i * 4 + 3] = 0; continue; }
      live++;
      age[i] += dt;
      const k = Math.min(1, age[i] / life[i]);
      if (kind[i] === 3) { P.col[i * 4 + 3] = Math.min(1, age[i] * 8); continue; }
      const f = Math.exp(-drag[i] * dt);
      vel[i * 3] *= f; vel[i * 3 + 1] = vel[i * 3 + 1] * f - grav[i] * dt; vel[i * 3 + 2] *= f;
      P.pos[i * 3] += vel[i * 3] * dt; P.pos[i * 3 + 1] += vel[i * 3 + 1] * dt; P.pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
      let a;
      if (kind[i] === 2) { a = a0[i] * (1 - k) * (1 - k) * Math.min(1, age[i] * 12); P.size[i] = s0[i] * (0.7 + 0.3 * k); }
      else { a = a0[i] * Math.pow(1 - k, 1.3) * Math.min(1, age[i] * 14); if (twk[i]) a *= 0.8 + 0.2 * Math.sin(age[i] * 10 + i); P.size[i] = s0[i] * (1 - 0.4 * k); }
      P.col[i * 4 + 3] = a;
    }
    if (live || show) P.flush();
    P.pts.visible = !!(live || show);
  });
  return {
    start() { show = { t: 0, k: 0 }; P.pts.visible = true; },
    stop() { show = null; rockets.length = 0; for (let i = 0; i < N; i++) { age[i] = life[i]; kind[i] = 0; P.col[i * 4 + 3] = 0; } P.flush(); P.pts.visible = false; },
  };
}

palaceLamp = noCast(palaceLamp); hangLamp = noCast(hangLamp); pot = noCast(pot); railing = noCast(railing); woodRail = noCast(woodRail);
flowers = noCast(flowers); stool = noCast(stool); jar = noCast(jar); chair = noCast(chair); shrub = noCast(shrub); screen = noCast(screen);
balustrade = noCast(balustrade); urn = noCast(urn); banquetTable = noCast(banquetTable); lanternString = noCast(lanternString); lampPole = noCast(lampPole); topiary = noCast(topiary);

const BUILDERS = { yuanming: buildYuanming };

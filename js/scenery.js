// 场景与地图（B 线）：全部地图的静态场景，程序化建模，不下载任何素材。
// 用法：const mb = await buildMap(T, 'yingtai', { quality: 'high', night: false });
// T 就是 three.js 的命名空间（本文件不 import three，避免出现两份 three）。
// 返回 { id, root, bounds, blocked, fadeables, water, lanterns, sun, sky, update, setNight, setState, dispose }，
// 另附：heightAt(x,z) 站立高度、hemi/exposure/night 光照补充、margin（blocked 已含的人物半径余量）。
// 坐标约定同 maps.js：x 向东，z 向南（朝镜头）；殿的正面朝 +z。
import { MAPS } from './maps.js';
import { foliageKit, FOLIAGE_MS, canopyCards, billify, cardDepth, mergeCorners, willowTwig, willowArc, alphaDepth } from './foliage.js';
import { paintGrass, scatterTufts, GRASS_MS, tuftGeos } from './groundfx.js';
import { puddleMaterial, puddleEdge } from './puddles.js';
import { bannerKit, BANNER_MS, bannerCell, bannerUV, WAVE_GLSL } from './banners.js';
import { lakeMaterial, noteWater, noteLakeMesh } from './waterfx.js';

// 已完成（按 brief 搭好）的地图
export const SCENERY_MAPS = ['hougong', 'xuanxiu', 'yingtai', 'taiyi', 'yongshou', 'cining', 'yangxin', 'taihe', 'lenggong'];

// ---------- 光照预设（按 maps.js 的 light 取）----------
// sun.dir：从地面指向太阳的方向（A 线把太阳放在 target + dir * 距离）
// sky：天顶色/地平色/雾；hemi：半球光；exposure：建议曝光
export const LIGHTS = {
  spring_morning: { sun: { dir: [0.55, 0.6, 0.58], color: '#ffe2bc', intensity: 2.6 }, sky: { top: '#8fc3e8', bottom: '#f6e7d4', fog: [34, 80], fogColor: '#efe3d2' }, hemi: { sky: '#eaf2ff', ground: '#c9a98a', intensity: 1.1 }, exposure: 1.05 },
  spring_day: { sun: { dir: [0.42, 0.8, 0.43], color: '#ffe9c9', intensity: 2.8 }, sky: { top: '#7fb8e6', bottom: '#f3ead9', fog: [36, 86], fogColor: '#efe6d6' }, hemi: { sky: '#f2f6ff', ground: '#c9a98a', intensity: 1.1 }, exposure: 1.05 },
  summer_noon: { sun: { dir: [0.28, 0.9, 0.33], color: '#fff1d6', intensity: 3.0 }, sky: { top: '#5aa8e6', bottom: '#e8f1ee', fog: [38, 90], fogColor: '#e3eeec' }, hemi: { sky: '#eef6ff', ground: '#c9a98a', intensity: 1.15 }, exposure: 1.0 },
  summer_overcast: { sun: { dir: [0.3, 0.85, 0.42], color: '#e9ecef', intensity: 1.35 }, sky: { top: '#a7b3bd', bottom: '#d9ddd9', fog: [26, 66], fogColor: '#c9cfd1' }, hemi: { sky: '#e6ecf2', ground: '#a99c8c', intensity: 1.7 }, exposure: 1.08 },
  autumn_day: { sun: { dir: [0.5, 0.7, 0.5], color: '#ffdcae', intensity: 2.7 }, sky: { top: '#79acd9', bottom: '#f2e2c6', fog: [34, 84], fogColor: '#eddcc0' }, hemi: { sky: '#f4efe6', ground: '#c9a98a', intensity: 1.1 }, exposure: 1.05 },
  spring_after_rain: { sun: { dir: [0.45, 0.75, 0.48], color: '#f4ead8', intensity: 2.0 }, sky: { top: '#9cbccf', bottom: '#e6ece6', fog: [28, 70], fogColor: '#dde4e0' }, hemi: { sky: '#e8f0f4', ground: '#a9a092', intensity: 1.35 }, exposure: 1.06 },
  autumn_dusk: { sun: { dir: [-0.72, 0.36, 0.6], color: '#ffb27a', intensity: 2.3 }, sky: { top: '#6d78b8', bottom: '#ffb98a', fog: [30, 74], fogColor: '#e9b394' }, hemi: { sky: '#d4c2e6', ground: '#b08a74', intensity: 1.05 }, exposure: 1.08 },
  autumn_morning: { sun: { dir: [0.62, 0.52, 0.58], color: '#ffd9a8', intensity: 2.6 }, sky: { top: '#86b4dc', bottom: '#f5dfc0', fog: [40, 96], fogColor: '#efdcc2' }, hemi: { sky: '#f4efe6', ground: '#c9a98a', intensity: 1.1 }, exposure: 1.05 },
  winter_dusk: { sun: { dir: [-0.6, 0.38, 0.7], color: '#cfd0ee', intensity: 1.2 }, sky: { top: '#59628c', bottom: '#c9b6c4', fog: [18, 52], fogColor: '#b9b3c6' }, hemi: { sky: '#c8d0ec', ground: '#8f8a9a', intensity: 1.2 }, exposure: 1.1 },
  // 夜（所有地图通用）：月光 + 宫灯
  night: { sun: { dir: [-0.3, 0.8, 0.5], color: '#9fb4ff', intensity: 0.55 }, sky: { top: '#0e1630', bottom: '#2b2f55', fog: [26, 70], fogColor: '#1b2140' }, hemi: { sky: '#7d8fc9', ground: '#3a3550', intensity: 0.55 }, exposure: 0.98 },
};

// 对决台四周的院子（不是能走的地图，world3d 进对决时单独搭一份）
const ARENA = { n: '对决台', bounds: [-17, 17, -16, 14], light: 'spring_day' };
const PROPS = { n: '道具陈列', bounds: [-14, 14, -6, 6], light: 'spring_day' }; // 只给 lab-props.html 用
function mapInfo(id) {
  const m = id === 'arena' ? ARENA : id === '_props' ? PROPS : MAPS[id];
  if (!m) throw new Error(`scenery: 未知地图 ${id}`);
  const [x0, x1, z0, z1] = m.bounds;
  return { m, bounds: { x0, x1, z0, z1 }, light: LIGHTS[m.light] || LIGHTS.spring_day };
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
    mb.puddles = B.puddles || B.lakeRefl || null; // whatever water on this map mirrors the world (one plane)
    mb.perches = B.perches || null;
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
    places: o.places && o.places.length ? o.places : undefined, // [{ n, name, x, y, z }]；没有就不给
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
// 构件库（kit）：共享几何、程序化贴图、材质模板。按 T 与档位缓存，不随地图释放。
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
  bannerKit(T, K, low, cvs, tex); // painted pennant cloth (banners.js)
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
  // falling water: a thin streak with a bright head and a cool grey rim, so it reads on pale stone too
  K.drop = sprite((g, n) => {
    const x = n / 2, gr = g.createLinearGradient(0, n * 0.04, 0, n * 0.96);
    gr.addColorStop(0, 'rgba(120,138,156,0)'); gr.addColorStop(0.55, 'rgba(120,138,156,0.55)'); gr.addColorStop(1, 'rgba(96,114,134,0.95)');
    g.fillStyle = gr; g.beginPath(); g.moveTo(x, n * 0.04); g.quadraticCurveTo(x + n * 0.07, n * 0.7, x + n * 0.075, n * 0.86); g.arc(x, n * 0.86, n * 0.075, 0, Math.PI); g.quadraticCurveTo(x - n * 0.07, n * 0.7, x, n * 0.04); g.fill();
    const gc = g.createLinearGradient(0, n * 0.1, 0, n * 0.92);
    gc.addColorStop(0, 'rgba(255,255,255,0)'); gc.addColorStop(0.7, 'rgba(240,248,255,0.8)'); gc.addColorStop(1, 'rgba(255,255,255,1)');
    g.fillStyle = gc; g.beginPath(); g.moveTo(x, n * 0.1); g.quadraticCurveTo(x + n * 0.03, n * 0.72, x + n * 0.035, n * 0.85); g.arc(x, n * 0.85, n * 0.035, 0, Math.PI); g.quadraticCurveTo(x - n * 0.03, n * 0.72, x, n * 0.1); g.fill();
  });
  // a ripple seen from the play camera's height: a flattened ring, bright rim over a faint dark trough
  K.ripple = sprite((g, n) => {
    g.lineWidth = n * 0.05; g.strokeStyle = 'rgba(70,86,104,0.45)'; g.beginPath(); g.ellipse(n / 2, n / 2 + n * 0.02, n * 0.4, n * 0.2, 0, 0, Math.PI * 2); g.stroke();
    g.lineWidth = n * 0.035; g.strokeStyle = 'rgba(255,255,255,0.95)'; g.beginPath(); g.ellipse(n / 2, n / 2, n * 0.42, n * 0.21, 0, 0, Math.PI * 2); g.stroke();
  });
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
  // 车削体（[半径, 高] 列表绕 y 轴转一圈），按名字缓存
  const lathes = new Map();
  K.lathe = (name, pts, seg = 24) => { if (!lathes.has(name)) lathes.set(name, geo(new T.LatheGeometry(pts.map(([r, y]) => new T.Vector2(r, y)), low ? Math.max(8, Math.round(seg * 0.6)) : seg))); return lathes.get(name); };
  // 整圈圆环（在 xy 平面，轴朝 z），tube 是相对半径的粗细
  const rings = new Map();
  K.ring = (tube = 0.1, seg = 24) => { const k = tube + '|' + seg; if (!rings.has(k)) rings.set(k, geo(new T.TorusGeometry(1, tube, 6, low ? Math.max(10, seg >> 1) : seg))); return rings.get(k); };
  // 粗细渐变的弯管：pts 是中心线控制点 [x, y, z]，半径 r0 → r1，按名字缓存
  const tubes = new Map();
  K.tube = (name, pts, r0, r1, seg = 16, rad = 8) => {
    if (!tubes.has(name)) {
      const c = new T.CatmullRomCurve3(pts.map(p => new T.Vector3(p[0], p[1], p[2])));
      const ts = low ? Math.max(6, seg >> 1) : seg, rs = low ? Math.max(5, rad - 2) : rad;
      const g = new T.TubeGeometry(c, ts, 1, rs, false), P = g.attributes.position, v = new T.Vector3(), q = new T.Vector3();
      for (let i = 0; i <= ts; i++) {
        c.getPointAt(i / ts, q);
        const r = r0 + (r1 - r0) * (i / ts);
        for (let j = 0; j <= rs; j++) { const k = i * (rs + 1) + j; v.fromBufferAttribute(P, k).sub(q).multiplyScalar(r).add(q); P.setXYZ(k, v.x, v.y, v.z); }
      }
      g.computeVertexNormals();
      tubes.set(name, geo(g));
    }
    return tubes.get(name);
  };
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
};
Object.assign(MS, FOLIAGE_MS, GRASS_MS);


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
  // a free-standing tree: its parts go into one shared fade group ('trees') that keeps a box per tree,
  // so a canopy between the camera and a person opens the see-through window without a draw call per tree.
  // Trees built inside an explicit group (named fade groups, 'trees-out' and the like) stay where they are.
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
  const o = { vertexColors: true, roughness: s.r, metalness: s.m || 0 };
  if (s.map) o.map = K[s.map];
  if (s.at) o.alphaTest = s.at;
  if (s.ds) o.side = T.DoubleSide;
  if (s.nmap) { o.normalMap = K[s.nmap]; o.normalScale = new T.Vector2(s.ns || 1, s.ns || 1); }
  if (s.glow) { o.emissive = new T.Color(s.glow); o.emissiveIntensity = s.dayI || 0; if (s.emap) o.emissiveMap = K[s.emap]; }
  const phys = s.cc && !B.low;
  const m = phys ? new T.MeshPhysicalMaterial({ ...o, clearcoat: s.cc, clearcoatRoughness: 0.22 }) : new T.MeshStandardMaterial(o);
  m.userData.key = key;
  if (s.bill) billify(m, B.uTime, false, K.leafGlow);
  else if (s.wind) windify(B, m, s.glsl);
  if (s.glow) B.glowMats.push(m);
  return m;
}
function windify(B, m, glsl) {
  const u = B.uTime;
  m.onBeforeCompile = sh => {
    sh.uniforms.uTime = u;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float wind;\nuniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>${glsl || `
        float ph = position.x * 0.8 + position.z * 0.6;
        transformed.x += wind * (sin(uTime * 1.6 + ph) * 0.045 + sin(uTime * 3.3 + ph * 1.7) * 0.015);
        transformed.z += wind * (cos(uTime * 1.25 + ph * 1.2) * 0.035);
        transformed.y += wind * sin(uTime * 2.1 + ph) * 0.01;`}`);
  };
  m.customProgramCacheKey = () => (glsl ? 'scenery-wind-cloth' : 'scenery-wind');
}
function cloneMat(B, m) {
  const c = m.clone();
  c.userData = { ...m.userData };
  const sp = MS[m.userData.key];
  if (sp && sp.bill) billify(c, B.uTime, false, B.K.leafGlow);
  else if (sp && sp.wind) windify(B, c, sp.glsl);
  if (MS[m.userData.key] && MS[m.userData.key].glow) B.glowMats.push(c);
  return c;
}

// ---------- 收尾：合并网格、fadeables、寻路、站立高度 ----------
function assemble(B, extra = {}) {
  const T = B.T, root = B.root, fadeables = [], baseMats = new Map();
  // 不投影的材质：门窗、灯、彩画、金饰、檐椽、布、瓷、玻璃、绸、雪（屋面、墙、台基、柱、树照常投影）
  const NOCAST = new Set(['door', 'lamp', 'paint', 'gold', 'eave', 'cloth', 'matte', 'glass', 'silk', 'snow']);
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
      for (const m of B.glowMats) { const s = MS[m.userData.key]; if (s) m.emissiveIntensity = on ? s.nightI : s.dayI || 0; }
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
    if (!o.gate) wallBox(0, -d / 2, W, 0.22);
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
  // a tall terrace is a carved xumi base: big dragon-head spouts at the four corners (the small ones go under the rail posts below)
  const carve = h > 0.5 && o.carve !== false;
  if (carve) for (const sx of [x0, x1]) for (const sz of [z0, z1]) {
    const nx = Math.sign(sx - cx), nz = Math.sign(sz - cz);
    chiHead(B, sx + nx * 0.035, h * 0.9, sz + nz * 0.035, Math.atan2(nx, nz), Math.min(2.0, h * 2.4));
  }
  const stairs = o.stairs || [];
  const edges = { s: [[x0, z1], [x1, z1]], n: [[x1, z0], [x0, z0]], e: [[x1, z1], [x1, z0]], w: [[x0, z0], [x0, z1]] };
  const NRM = { s: [0, 1], n: [0, -1], e: [1, 0], w: [-1, 0] };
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
      // the back (north) face sits behind the hall and is never seen
      if (carve && side !== 'n') xumiDress(B, p0, p1, h, NRM[side]);
    }
  }
  if (o.walk !== false) B.raise(x0, z0, x1, z1, h);
  for (const s of stairs) stair(B, x0, z0, x1, z1, h, s);
}
// Dress one straight run of a tall terrace's face (local points p0 -> p1, outward normal n):
// carved panels on the recessed waist (a flower knot with two ribbons on high quality) and a dragon-head spout
// under every other rail post, skipping the run's two ends (a corner or the side slab of a stair).
// The layer offsets match terrace(): waist 0.24h..0.66h set back 0.035, top rim 0.8h..h standing out 0.05.
function xumiDress(B, p0, p1, h, n) {
  const K = B.K, low = B.low, L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
  if (L < 0.3) return;
  const ry = Math.atan2(n[0], n[1]), dx = (p1[0] - p0[0]) / L, dz = (p1[1] - p0[1]) / L;
  const np = Math.max(1, Math.round(L / 0.75)), pw = (L / np) * 0.8, ph = h * 0.29, yc = h * 0.45;
  for (let i = 0; i < np; i++) {
    const t = ((i + 0.5) * L) / np, px = p0[0] + dx * t, pz = p0[1] + dz * t;
    B.at(px, 0, pz, ry, () => {
      B.p('marble', K.BOX, '#d3cbbb', 0, yc, -0.03, pw, ph, 0.03);
      if (low) return;
      B.p('marble', K.SPH, '#efe9de', 0, yc, -0.016, Math.min(0.07, pw * 0.12), ph * 0.26, 0.022);
      for (const s of [-1, 1]) {
        B.p('marble', K.BOX, '#e8e1d4', s * pw * 0.2, yc - ph * 0.05, -0.016, pw * 0.26, ph * 0.1, 0.012, 0, 0, s * 0.16);
        B.p('marble', K.SPH, '#e6dfd2', s * pw * 0.36, yc - ph * 0.2, -0.016, pw * 0.07, ph * 0.12, 0.01);
      }
    });
  }
  // the rail posts sit every L/nr along the run (railing() uses the same spacing); spouts go under every other one
  const nr = Math.max(1, Math.round(L / (low ? 0.9 : 0.5))), step = low ? 1 : 2;
  for (let i = step; i <= nr - step; i += step) {
    const t = (L * i) / nr;
    chiHead(B, p0[0] + dx * t + n[0] * 0.05, h * 0.9, p0[1] + dz * t + n[1] * 0.05, ry, Math.min(1.4, h * 1.6));
  }
}
// Dragon-head spout (chishou) sticking out of a terrace rim: local +z points outward from (x, y, z).
// A root block, the round head with brow bumps and swept-back horns, an open jaw with a dark spout hole.
function chiHead(B, x, y, z, ry, s = 1) {
  const K = B.K;
  B.at(x, y, z, ry, () => {
    B.p('marble', K.BOX, '#e4ddd0', 0, 0, 0.05 * s, 0.1 * s, 0.075 * s, 0.14 * s);
    if (B.low) { B.p('marble', K.BOX, '#dbd3c5', 0, -0.012 * s, 0.17 * s, 0.07 * s, 0.055 * s, 0.12 * s, 0.25, 0, 0); return; }
    B.p('marble', K.SPH, '#e9e2d6', 0, 0.006 * s, 0.15 * s, 0.058 * s, 0.048 * s, 0.07 * s);
    B.p('marble', K.BOX, '#dfd7c9', 0, -0.01 * s, 0.225 * s, 0.054 * s, 0.034 * s, 0.09 * s, 0.32, 0, 0);
    B.p('marble', K.BOX, '#d5cdbe', 0, -0.04 * s, 0.205 * s, 0.048 * s, 0.02 * s, 0.07 * s, -0.14, 0, 0);
    B.p('matte', K.cyl(1, 1, 8), '#5f584e', 0, -0.026 * s, 0.268 * s, 0.013 * s, 0.012 * s, 0.013 * s, Math.PI / 2 - 0.3, 0, 0, { cs: false });
    for (const sx of [-1, 1]) {
      B.p('marble', K.BOX, '#efe9de', sx * 0.024 * s, 0.05 * s, 0.11 * s, 0.013 * s, 0.013 * s, 0.075 * s, -0.75, sx * 0.3, 0);
      B.p('marble', K.SPH, '#d3cbbc', sx * 0.028 * s, 0.024 * s, 0.185 * s, 0.014 * s, 0.013 * s, 0.014 * s);
    }
  });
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
      // 御路石：斜铺在踏步正中，面比踏步口高一点；底面贴着踏步内角，上端齐台面、下端齐地面
      const yw = Math.min(w * 0.36, 1.4), L = Math.hypot(h, run), a = Math.atan2(h, run);
      const st = h / ns, T = ((st + 0.03) * run) / L, z0 = run / ns;
      B.p('marble', K.BOX, '#e6e0d4', 0, h / 2 + 0.03 - (T / 2) * (run / L), z0 + run / 2 - (T / 2) * (h / L), yw, T, L, a, 0, 0);
      // 浮雕云纹：左右交错的扁圆，贴着御路面
      if (!B.low) for (let i = 0; i < 6; i++) {
        const t = (i + 0.5) / 6;
        B.p('marble', K.SPH, '#d6cfc2', (i % 2 ? 0.2 : -0.2) * yw, h * (1 - t) + 0.04, z0 + run * t, yw * 0.13, 0.02, L * 0.05, a, 0, 0);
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
    const info = hall(B, { n, bw, d, hc, base, open: true, gate: true, roof: o.roof || { type: 'xieshan', color: o.tile }, plaque: o.plaque, plaqueBg: o.plaqueBg, name, block: false, steps: false, k: o.k });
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
    // 寻路：两侧实墙挡住，中间一间可过（关着就挡）；walk = 前后廊下也能站人
    const pm = 0.34;
    if (o.walk) {
      B.raise(-W / 2 - pm, -d / 2 - pm, W / 2 + pm, d / 2 + pm, base);
      for (let i = 0; i < n; i++) if (i !== c) B.block(i < c ? xs[i] : xs[i] + 0.02, -0.15, i < c ? xs[i + 1] - 0.02 : xs[i + 1], 0.15);
      for (const sx of [-1, 1]) B.seg(sx * W / 2, -d / 2, sx * W / 2, d / 2, 0.11);
      for (const x of xs) for (const sz of [-1, 1]) B.circ(x, sz * d / 2, 0.08);
    } else {
      B.block(-W / 2 - pm, -d / 2 - pm, xs[c] - 0.02, d / 2 + pm);
      B.block(xs[c + 1] + 0.02, -d / 2 - pm, W / 2 + pm, d / 2 + pm);
      B.raise(xs[c] + 0.1, -d / 2 - 0.34, xs[c + 1] - 0.1, d / 2 + 0.34, base);
    }
    if (o.closed) B.block(xs[c], -0.2, xs[c + 1], 0.2);
    for (const sz of [1, -1]) B.at(0, 0, 0, sz > 0 ? 0 : Math.PI, () => B.ramp(xs[c] + 0.1, d / 2 + 0.34, xs[c + 1] - 0.1, d / 2 + 0.34 + 0.15 * Math.max(2, Math.round(base / 0.08)), base, 0));
  });
}

// ---------- 垂花门：前檐两根垂柱，一殿一卷，门洞可过 ----------
function chuihuamen(B, o = {}) {
  const K = B.K, W = o.W || 2.4, hc = o.hc || 1.75, cap = o.cap || '#2f7d5b';
  const nm = o.name || 'chuihua';
  B.group(nm + ':roof', () => {
    B.at(0, hc + 0.24, 0.42, 0, () => roof(B, { type: 'xuanshan', W: W + 0.2, D: 1.3, H: 0.42, color: cap, ext: 0.22, ov: 0.3, wen: true }));
    B.at(0, hc + 0.16, -0.5, 0, () => roof(B, { type: 'juanpeng', W: W + 0.2, D: 1.0, H: 0.3, color: cap, ext: 0.22, ov: 0.25 }));
  });
  B.group(nm + ':body', () => {
    B.p('marble', K.BOX, '#e4ddd0', 0, 0.07, 0, W + 0.5, 0.14, 2.0);
    for (const sz of [1, -1]) B.p('marble', K.BOX, '#ddd5c6', 0, 0.04, sz * 1.15, 1.4, 0.08, 0.3);
    for (const sx of [-1, 1]) {
      B.p('lacquer', K.COL, '#2f6f5a', sx * W / 2, hc / 2 + 0.14, -0.35, 0.07, hc, 0.07);
      B.p('lacquer', K.COL, '#2f6f5a', sx * W / 2, hc / 2 + 0.14, 0.35, 0.07, hc, 0.07);
      // 垂柱 + 垂莲
      B.p('lacquer', K.COL, '#a3271c', sx * W / 2, hc + 0.02, 0.85, 0.055, 0.4, 0.055);
      B.p('gold', K.SPH, '#e9b43c', sx * W / 2, hc - 0.2, 0.85, 0.07, 0.09, 0.07);
      B.p('paint', K.BOX, '#2f8a6a', sx * W / 2, hc + 0.17, 0.6, 0.08, 0.08, 0.6, 0, 0, 0, { uvf: FLAT.white });
      // 门墩石
      if (!B.low) B.p('marble', K.BOX, '#d9d1c2', sx * 0.62, 0.3, 0.05, 0.16, 0.32, 0.5);
    }
    // 门框与两扇屏门（开着）
    B.p('paint', K.BOX, '#ffffff', 0, hc + 0.05, 0.85, W, 0.14, 0.08, 0, 0, 0, { uvr: UVR.su });
    B.p('paint', K.BOX, '#ffffff', 0, hc - 0.1, 0.85, W - 0.1, 0.16, 0.03, 0, 0, 0, { uvr: [0.25, 0.4, 0.5, 0.6] });
    B.p('paint', K.BOX, '#ffffff', 0, hc + 0.05, -0.35, W, 0.14, 0.08, 0, 0, 0, { uvr: UVR.su });
    B.p('lacquer', K.BOX, '#a3271c', 0, hc - 0.25, 0.35, W - 0.1, 0.1, 0.08);
    for (const sx of [-1, 1]) {
      B.p('lacquer', K.BOX, '#a3271c', sx * 0.66, (hc - 0.25) / 2 + 0.14, 0.35, 0.08, hc - 0.3, 0.1);
      B.at(sx * 0.62, 0.14, 0.35, -sx * 1.3, () => B.p('door', K.BOX, '#ffffff', -sx * 0.3, (hc - 0.45) / 2 + 0.02, 0, 0.6, hc - 0.45, 0.04, 0, 0, 0, { uvr: UVR.gate }));
      B.p('wall', K.BOX, o.wallC || '#b3402f', sx * (W / 2 - 0.42), (hc - 0.3) / 2 + 0.14, 0.35, 0.84 - 0.1, hc - 0.3, 0.16);
    }
    if (o.plaque) plaque(B, o.plaque, 0, hc + 0.12, 0.92, 0.8, { bg: o.plaqueBg || '#23463e' });
  });
  // 门洞两侧的墙（门框在 ±0.66）：中间留出可走的口子
  for (const sx of [-1, 1]) B.block(sx * 0.66, 0.2, sx * (W / 2), 0.5);
  for (const sx of [-1, 1]) B.circ(sx * W / 2, -0.35, 0.07, MARGIN);
}

// ---------- 游廊：沿 a→b，卷棚顶，外侧坐凳栏杆 ----------
function gallery(B, a, b, o = {}) {
  const K = B.K, w = o.w ?? 1.3, hc = o.hc ?? 1.45, cap = o.cap || '#2f7d5b';
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), ry = Math.atan2(b[0] - a[0], b[1] - a[1]) - Math.PI / 2;
  const n = Math.max(1, Math.round(L / 1.1)), bl = L / n;
  const nm = o.name || 'gallery';
  {
    B.at((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2, ry, () => {
      B.p('marble', K.BOX, '#ddd6c8', 0, 0.06, 0, L + 0.3, 0.12, w + 0.3);
      for (let i = 0; i <= n; i++) for (const sz of [-1, 1]) {
        const x = -L / 2 + bl * i;
        B.p('lacquer', K.COL, o.colC || '#a3271c', x, 0.12 + hc / 2, sz * w / 2, 0.05, hc, 0.05);
      }
      for (let i = 0; i < n; i++) {
        const x = -L / 2 + bl * (i + 0.5);
        for (const sz of [-1, 1]) {
          B.p('paint', K.BOX, '#ffffff', x, 0.12 + hc - 0.05, sz * w / 2, bl - 0.08, 0.1, 0.07, 0, 0, 0, { uvr: UVR.su });
          B.p('door', K.BOX, '#ffffff', x, 0.12 + hc - 0.19, sz * w / 2, bl - 0.12, 0.16, 0.02, 0, 0, 0, { uvr: [0.25, 0.4, 0.5, 0.6] });
        }
        const sz = o.benchSide ?? -1;
        B.p('lacquer', K.BOX, '#8e2a1e', x, 0.44, sz * w / 2, bl - 0.1, 0.05, 0.24);
        B.p('lacquer', K.BOX, '#7a2219', x, 0.28, sz * w / 2, bl - 0.1, 0.3, 0.04);
      }
      B.group(nm + ':roof', () => {
        B.p('paint', K.BOX, '#ffffff', 0, 0.12 + hc + 0.04, 0, L + 0.1, 0.06, w + 0.1, 0, 0, 0, { uvf: FLAT.blue });
        B.at(0, 0.12 + hc + 0.07, 0, 0, () => roof(B, { type: 'juanpeng', W: L + 0.1, D: w + 0.6, H: 0.36, color: cap, ext: 0.12, ov: 0.3 }));
      });
    });
  }
  if (o.walk) B.at((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2, ry, () => {
    B.raise(-L / 2 - 0.15, -w / 2 - 0.15, L / 2 + 0.15, w / 2 + 0.15, 0.12);
    for (let i = 0; i <= n; i++) for (const sz of [-1, 1]) B.circ(-L / 2 + bl * i, sz * w / 2, 0.05);
    const sz = o.benchSide ?? -1;
    B.seg(-L / 2, sz * w / 2, L / 2, sz * w / 2, 0.14);
  });
  else if (o.block !== false) B.at((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2, ry, () => B.block(-L / 2 - 0.15, -w / 2 - 0.15, L / 2 + 0.15, w / 2 + 0.15));
}

// ---------- 亭：n 边（4/6/8）或圆（n=0），攒尖；可进人（台面高 base，台阶朝 +z 或 stepAng）----------
function pavilion(B, o = {}) {
  const K = B.K, n = o.n ?? 4, r = o.r ?? 1.1, hc = o.hc ?? 1.5, base = o.base ?? 0.18, cap = o.cap || '#2f7d5b';
  const round = n === 0, nn = round ? 12 : n;
  const a0 = n === 4 ? Math.PI / 4 : -Math.PI / 2;
  const cols = []; for (let i = 0; i < nn; i++) { const a = a0 + (i * Math.PI * 2) / nn; cols.push([Math.cos(a) * r, Math.sin(a) * r]); }
  const R0 = r + 0.42;
  const stepA = o.stepAng ?? Math.PI / 2; // 台阶方向（+z）
  const name = o.name || 'pavilion';
  const body = () => {
    if (round || n !== 4) {
      B.p('marble', K.cyl(1, 1.04, round ? 24 : n), '#e6e0d3', 0, base / 2, 0, R0, base, R0, 0, n === 4 ? 0 : Math.PI / nn, 0);
      B.p('marble', K.cyl(1, 1, round ? 24 : n), '#efe9de', 0, base - 0.02, 0, R0 + 0.05, 0.04, R0 + 0.05, 0, n === 4 ? 0 : Math.PI / nn, 0);
    } else {
      B.p('marble', K.BOX, '#e6e0d3', 0, base / 2, 0, (r * RS + 0.42) * 2, base, (r * RS + 0.42) * 2);
    }
    for (const [x, z] of cols) {
      B.p('lacquer', K.COL, o.colC || '#a3271c', x, base + hc / 2, z, 0.06, hc, 0.06);
      if (!B.low) B.p('marble', K.cyl(1, 1.1, 10), '#ece6da', x, base + 0.03, z, 0.09, 0.06, 0.09);
    }
    for (let i = 0; i < nn; i++) {
      const p = cols[i], q = cols[(i + 1) % nn], mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2, L = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const ry = Math.atan2(q[0] - p[0], q[1] - p[1]) - Math.PI / 2;
      const ang = Math.atan2(mz, mx), entry = Math.abs(((ang - stepA + Math.PI * 3) % (Math.PI * 2)) - Math.PI) < Math.PI / nn + 0.01;
      B.at(mx, base, mz, ry, () => {
        B.p('paint', K.BOX, '#ffffff', 0, hc - 0.05, 0, L - 0.06, 0.1, 0.07, 0, 0, 0, { uvr: UVR.su });
        B.p('door', K.BOX, '#ffffff', 0, hc - 0.18, 0, L - 0.1, 0.14, 0.02, 0, 0, 0, { uvr: [0.25, 0.4, 0.5, 0.6] });
        if (o.bench !== false && !entry) {
          B.p('lacquer', K.BOX, '#8e2a1e', 0, 0.4, 0, L - 0.08, 0.05, 0.22);
          B.p('lacquer', K.BOX, '#7a2219', 0, 0.24, 0, L - 0.08, 0.3, 0.04);
          if (!B.low) B.p('lacquer', K.BOX, '#8e2a1e', 0, 0.58, 0.14, L - 0.08, 0.3, 0.03, 0.35, 0, 0);
        }
      });
    }
    if (o.plaque) B.at(0, 0, 0, Math.PI / 2 - stepA, () => plaque(B, o.plaque, 0, base + hc - 0.3, (n === 4 ? r * RS : r * Math.cos(Math.PI / nn)) + 0.06, o.plaqueW || 0.75, { bg: o.plaqueBg, tilt: -0.06 }));
    {
      const ns = Math.max(2, Math.round(base / 0.08)), SD = (n === 4 ? r * RS + 0.42 : R0) - 0.02;
      B.at(Math.cos(stepA) * SD, 0, Math.sin(stepA) * SD, Math.PI / 2 - stepA, () => {
        for (let s = 0; s < ns; s++) B.p('marble', K.BOX, '#e4ddd0', 0, (base * (s + 0.5)) / ns, 0.15 * (ns - s) / 2, 1.2, base / ns, 0.15 * (ns - s));
        B.ramp(-0.55, 0, 0.55, 0.15 * ns + 0.02, base, 0);
      });
    }
  };
  const top = () => {
    B.p('paint', K.BOX, '#ffffff', 0, base + hc + 0.03, 0, 0.01, 0.01, 0.01, 0, 0, 0, { uvf: FLAT.blue });
    const ov = o.ov ?? 0.45;
    B.at(0, base + hc + 0.05, 0, 0, () => roof(B, round
      ? { type: 'zanjian', W: 2 * (r + ov), n: 16, R: r + ov, H: o.H ?? 0.9 * (r + ov), color: cap, lift: 0.02, flare: 0.02, ov }
      : n === 4 ? { type: 'zanjian', W: 2 * (r * RS + ov), H: o.H ?? 0.85 * (r * RS + ov) + 0.2, color: cap, ov }
        : { type: 'zanjian', W: 2 * (r + ov), n, R: r + ov / Math.cos(Math.PI / n), H: o.H ?? 0.85 * (r + ov) + 0.2, color: cap, ov }));
  };
  if (o.fadeBody) B.group(name + ':body', body); else body();
  B.group(name + ':roof', top);
  // 寻路：柱子、台沿（台阶处留口）
  for (const [x, z] of cols) B.circ(x, z, 0.07);
  if (o.walk !== false && n === 4) {
    // 方亭：方台面；台沿四边挡住，台阶那一边留口
    const hq = r * RS + 0.42;
    B.raise(-hq + 0.04, -hq + 0.04, hq - 0.04, hq - 0.04, base);
    if (base > 0.12) for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2, cx = Math.cos(a), cz = Math.sin(a), tx = -cz, tz = cx;
      const gap = Math.abs(((a - stepA + Math.PI * 3) % (Math.PI * 2)) - Math.PI) < 0.1;
      const P = t => [cx * hq + tx * t, cz * hq + tz * t];
      if (gap) { B.seg(...P(-hq), ...P(-0.62), 0.05); B.seg(...P(0.62), ...P(hq), 0.05); } else B.seg(...P(-hq), ...P(hq), 0.05);
    }
  } else if (o.walk !== false) {
    B.raiseCirc(0, 0, R0 - 0.05, base);
    if (base > 0.12) for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2, d = Math.abs(((a - stepA + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
      if (d < 0.36) continue;
      const a2 = a + Math.PI / 12;
      B.seg(Math.cos(a) * R0, Math.sin(a) * R0, Math.cos(a2) * R0, Math.sin(a2) * R0, 0.05);
    }
  } else B.circ(0, 0, R0 - 0.1);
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
function blossomTree(B, ...a) { return B.tree(() => blossomTreeM(B, ...a)); }
function blossomTreeM(B, x, z, s = 1, o = {}) {
  const r = rng(Math.round(x * 113 + z * 37) + 11), T = B.T;
  B.bloom(x, z, 1.0 * s, -1);
  const c1 = o.c1 || '#f4a9bd', c2 = o.c2 || '#fbd3de', lf = o.leaf || '#6f9e52';
  const t1 = [x + 0.04 * s, 0.95 * s, z];
  limb(B, [x, 0, z], t1, 0.08 * s, '#5e4436');
  const nb = B.low ? 3 : 4;
  for (let i = 0; i < nb; i++) {
    const a = i * (Math.PI * 2 / nb) + r() * 0.5, L = (0.42 + r() * 0.2) * s;
    const e = [t1[0] + Math.cos(a) * L, (1.35 + r() * 0.35) * s, t1[2] + Math.sin(a) * L];
    limb(B, t1, e, 0.045 * s, '#5e4436');
    const nk = B.low ? 2 : 3;
    for (let k = 0; k < nk; k++) {
      const ox = (r() - 0.5) * 0.3 * s, oy = (r() - 0.3) * 0.22 * s, oz = (r() - 0.5) * 0.3 * s, rr = (0.22 + r() * 0.12) * s;
      blob(B, e[0] + ox, e[1] + oy, e[2] + oz, rr, rr * 0.85, rr, vary(T, k % 2 ? c2 : c1, r, 0.06), 0.45, 0, k ? B.K.ICO0 : null);
    }
    if (!B.low) blob(B, e[0] - Math.cos(a) * 0.15 * s, e[1] - 0.12 * s, e[2] - Math.sin(a) * 0.15 * s, 0.16 * s, 0.12 * s, 0.16 * s, vary(T, lf, r), 0.45);
  }
  blob(B, t1[0], 1.75 * s, t1[2], 0.3 * s, 0.25 * s, 0.3 * s, c1, 0.45);
  if (o.block !== false) B.circ(x, z, 0.12 * s);
}
// 银杏：直干，卵形金黄树冠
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
function locust(B, ...a) { return B.tree(() => locustM(B, ...a)); }
function locustM(B, x, z, s = 1, o = {}) {
  const r = rng(Math.round(x * 41 + z * 29) + 13), T = B.T;
  const p1 = [x + 0.1 * s, 0.9 * s, z + 0.05 * s], p2 = [x - 0.05 * s, 1.5 * s, z];
  limb(B, [x, 0, z], p1, 0.17 * s, '#4f3f33'); limb(B, p1, p2, 0.13 * s, '#4f3f33');
  const nb = B.low ? 8 : 14;
  for (let i = 0; i < nb; i++) {
    const a = i * 2.39 + r() * 0.3, rad = (0.4 + r() * 0.55) * s, h = (1.7 + r() * 0.6) * s;
    if (i < 5) limb(B, p2, [x + Math.cos(a) * rad, h - 0.1 * s, z + Math.sin(a) * rad], 0.06 * s, '#4f3f33');
    blob(B, x + Math.cos(a) * rad, h, z + Math.sin(a) * rad, (0.38 + r() * 0.15) * s, (0.28 + r() * 0.08) * s, (0.38 + r() * 0.15) * s, vary(T, i % 2 ? '#4d7a3e' : '#5c8a46', r), 0.45);
  }
  if (o.block !== false) B.circ(x, z, 0.2 * s);
}
// 竹丛
function bamboo(B, x, z, n = 7, s = 1, o = {}) {
  const r = rng(Math.round(x * 17 + z * 23) + 19), K = B.K, T = B.T;
  for (let i = 0; i < (B.low ? Math.ceil(n / 2) : n); i++) {
    const a = r() * Math.PI * 2, d = r() * 0.35 * s, bx = x + Math.cos(a) * d, bz = z + Math.sin(a) * d, h = (1.8 + r() * 0.8) * s;
    const lx = (r() - 0.5) * 0.25 * s, lz = (r() - 0.5) * 0.25 * s;
    B.p('leaf', K.cyl(0.85, 1, 6), '#6f9e4a', bx + lx / 2, h / 2, bz + lz / 2, 0.026 * s, h, 0.026 * s, lz / h, 0, -lx / h, { w: 0.5, wy: 1, vy: [0.9, 1.1] });
    for (let k = 0; k < 5; k++) {
      const t = 0.5 + k * 0.11, aa = r() * Math.PI * 2;
      B.p('leaf', K.ICO1, vary(T, '#5f9a48', r), bx + lx * t + Math.cos(aa) * 0.12 * s, h * t, bz + lz * t + Math.sin(aa) * 0.12 * s, 0.2 * s, 0.035 * s, 0.07 * s, r() * 0.4, aa, 0.3, { w: 0.9 });
    }
  }
  if (o.block !== false) B.circ(x, z, 0.35 * s);
}
// 枯树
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
// 太湖石：带洞的竖长石块（圆环加噪声起伏、横向皱纹，压薄拉高），凹处和洞里用顶点色压暗
function taihuGeo(B, seed) {
  const K = B.K, T = B.T;
  K.taihu = K.taihu || [];
  if (!K.taihu[seed]) {
    const g = new T.TorusGeometry(0.5, 0.27, B.low ? 8 : 12, B.low ? 16 : 28);
    const P = g.attributes.position, N = g.attributes.normal, n1 = noiseFn(300 + seed, 8), n2 = noiseFn(400 + seed, 8), n3 = noiseFn(500 + seed, 8), col = new Float32Array(P.count * 3);
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i), nx = N.getX(i), ny = N.getY(i), nz = N.getZ(i);
      const u = Math.atan2(y, x), cx = 0.5 * Math.cos(u), cy = 0.5 * Math.sin(u); // 管子中心线上的点
      const cu = Math.cos(u), su = Math.sin(u), tf = 0.55 + 0.9 * n3(cu * 1.6 + 6, su * 1.6 + seed * 3.1), wob = (n3(cu * 1.2 + 2, su * 1.2 + 7 + seed) - 0.5) * 0.35; // 粗细、中心线沿圈变化（首尾相接）
      const a = 0.5 * n1(x * 2.6 + 4, y * 2.6 + z * 1.7 + 4) + 0.5 * n2(y * 4.1 + 9, z * 4.1 + x * 2.3 + 9);
      const d = (a - 0.5) * 0.42 + 0.018 * Math.sin(y * 21 + a * 7);
      const r = Math.hypot(x, y) || 1, inner = Math.max(0, -(nx * x + ny * y) / r);
      const qx = cx * (1 + wob) + (x - cx) * tf + nx * d, qy = cy * (1 + wob) + (y - cy) * tf + ny * d, qz = z * tf + nz * d;
      P.setXYZ(i, qx * (0.95 + 0.1 * Math.sin(y * 3 + seed)), qy * 1.45, qz * 0.62);
      const k = Math.max(0.42, Math.min(1.08, 0.62 + 0.75 * a - 0.35 * inner));
      col.set([k, k, k * 1.02], i * 3);
    }
    g.setAttribute('color', new T.BufferAttribute(col, 3));
    const f = weldNormals(T, g.toNonIndexed());
    f.userData.shared = true;
    K.taihu[seed] = f;
  }
  return K.taihu[seed];
}
// 假山：脚下一圈小石块，中间两三块带洞的太湖石叠起来（上细下粗、略斜），顶上一块尖石；o.pine 顶上种棵小松
function rockery(B, x, z, s = 1, o = {}) {
  const r = rng(Math.round(x * 13 + z * 7) + 31), T = B.T;
  for (let i = 0, n = B.low ? 3 : 5; i < n; i++) {
    const a = i * 2.4 + r(), d = 0.5 * s * (0.7 + r() * 0.4);
    rock(B, x + Math.cos(a) * d, 0.16 * s, z + Math.sin(a) * d * 0.8, (0.26 + r() * 0.12) * s, vary(T, '#a19e94', r, 0.1), r() * 6, i);
  }
  const tilt = (r() - 0.5) * 0.3, sd = r() < 0.5 ? -1 : 1;
  const ring = (px, py, pz, sc, rz, ry, seed) => B.p('stone', taihuGeo(B, seed), vary(T, '#b4b2a8', r, 0.06), x + px * s, py * s, z + pz * s, sc * s, sc * s, sc * s, 0, ry, rz);
  ring(0, 0.62, 0, 0.52, tilt, (r() - 0.5) * 0.6, 0);
  ring(sd * 0.12, 1.28, 0.02, 0.4, -tilt * 1.5 + sd * 0.25, (r() - 0.5) * 0.8, 1);
  if (!B.low) ring(-sd * 0.32, 0.6, 0.14, 0.3, sd * 0.7, 0.4, 2);
  B.p('stone', rockGeo(B, 3), vary(T, '#b4b2a8', r, 0.06), x + sd * 0.2 * s, 1.78 * s, z, 0.16 * s, 0.26 * s, 0.13 * s, 0, r() * 6, sd * 0.3);
  if (o.pine) pine(B, x - sd * 0.12 * s, z - 0.06 * s, 0.55 * s, { y: 1.62 * s, block: false });
  if (o.block !== false) B.circ(x, z, 0.75 * s);
}
// 荷叶荷花（池面上）
function lotus(B, x, z, s = 1, flower = false) {
  const K = B.K;
  if (!K.LILY) { K.LILY = new B.T.CylinderGeometry(1, 1, 0.02, B.low ? 10 : 16, 1, false, 0.3, Math.PI * 2 - 0.6); K.LILY.userData.shared = true; }
  B.p('leaf', K.LILY, '#4f9a50', x, 0.06, z, 0.26 * s, 1, 0.26 * s, 0, (x * 7 + z * 3) % 6.28, 0, { w: 0.15, vy: [0.8, 1.1] });
  if (!flower && (Math.round(x * 13 + z * 7) & 3) === 0) B.perch(x + 0.12 * s, 0.075, z - 0.05 * s);
  if (flower) {
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; B.p('leaf', K.cone(5), i % 2 ? '#f6a9bf' : '#f08aa6', x + Math.cos(a) * 0.05 * s, 0.2, z + Math.sin(a) * 0.05 * s, 0.045 * s, 0.14 * s, 0.03 * s, Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6, { w: 0.2 }); }
    B.p('leaf', K.ICO1, '#f3d35a', x, 0.2, z, 0.035 * s, 0.03 * s, 0.035 * s, 0, 0, 0, { w: 0.2 });
    B.p('leaf', K.cyl(1, 1, 5), '#4f8a46', x, 0.12, z, 0.012, 0.16, 0.012, 0, 0, 0, { w: 0.2 });
    B.perch(x + 0.09 * s, 0.2 + 0.062 * s, z);
  }
}
// reed clump: tall arching blades (the grass tuft shapes stretched up) round a few cattails, a thin stem with a
// brown velvet head and a pale spike on top
function reeds(B, x, z, n = 9, s = 1) {
  const r = rng(Math.round(x * 3 + z * 5) + 41), K = B.K, T = B.T, geos = tuftGeos(T);
  const nt = Math.max(2, Math.round(n / 3));
  for (let i = 0; i < nt; i++) {
    const a = r() * 6.28, d = r() * 0.28 * s, k = (0.85 + r() * 0.4) * s;
    B.p('grass', geos[i % 3], vary(T, i % 2 ? '#7f9a4c' : '#93a95c', r, 0.08), x + Math.cos(a) * d, 0, z + Math.sin(a) * d, 0.34 * k, 1.0 * k, 0.34 * k, 0, r() * 6.28, 0, { w: 0.9, wy: 1, vy: [0.62, 1.12], ao: false });
  }
  const nc = Math.max(1, Math.round(n / 3));
  for (let i = 0; i < nc; i++) {
    const a = r() * 6.28, d = r() * 0.3 * s, h = (0.85 + r() * 0.45) * s, lx = (r() - 0.5) * 0.16, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
    const tx = px - Math.sin(lx) * h, ty = Math.cos(lx) * h;
    B.p('grass', K.cyl(0.7, 1, 5), '#7d8f4a', px - Math.sin(lx) * h / 2, ty / 2, pz, 0.009 * s, h, 0.009 * s, 0, 0, lx, { w: 1.0, wy: 1 });
    B.p('grass', K.cyl(1, 1, 8), vary(T, '#6e4a2c', r, 0.08), tx - Math.sin(lx) * 0.05 * s, ty + 0.05 * s, pz, 0.024 * s, 0.11 * s, 0.024 * s, 0, 0, lx, { w: 1.0, ao: false });
    B.p('grass', K.SPH, '#6e4a2c', tx - Math.sin(lx) * 0.105 * s, ty + 0.105 * s, pz, 0.024 * s, 0.014 * s, 0.024 * s, 0, 0, lx, { w: 1.0, ao: false });
    B.p('grass', K.SPH, '#6e4a2c', tx + Math.sin(lx) * 0.005 * s, ty - 0.005 * s, pz, 0.024 * s, 0.014 * s, 0.024 * s, 0, 0, lx, { w: 1.0, ao: false });
    B.p('grass', K.cone(4), '#b7ad7a', tx - Math.sin(lx) * 0.15 * s, ty + 0.15 * s, pz, 0.006 * s, 0.08 * s, 0.006 * s, 0, 0, lx, { w: 1.0 });
    if (i === 0) B.perch(tx - Math.sin(lx) * 0.19 * s, ty + 0.19 * s, pz);
  }
}

// ======================================================================
// 陈设
// ======================================================================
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
// 铜缸（吉祥缸）：汉白玉圆座（上下枋夹束腰）上一口圆身铜缸——口沿外翻、缸身两道凸弦纹、
// 两肩各一只兽面，口中挂环；o.gilt 鎏金（大殿前），o.fish 养几尾金鱼，o.water 水色
function vat(B, x, z, s = 1, o = {}) {
  const K = B.K;
  const body = o.gilt ? '#c79c45' : '#7d6036', hi = o.gilt ? '#e0b857' : '#9c7a40', dk = o.gilt ? '#6e5224' : '#3d2e1c';
  const S = (mk, g, col, px, py, pz, sx, sy, sz, rx = 0, ry = 0, rz = 0, op) => B.p(mk, g, col, x + px * s, py * s, z + pz * s, sx * s, sy * s, sz * s, rx, ry, rz, op);
  S('marble', K.lathe('vatBase', [[0, 0], [0.352, 0], [0.356, 0.045], [0.338, 0.058], [0.31, 0.068], [0.31, 0.098], [0.334, 0.108], [0.344, 0.128], [0, 0.128]], 28), '#e6dfd2', 0, 0, 0, 1, 1, 1);
  const Y = 0.128;
  S('bronze', K.lathe('vatBody', [[0, 0], [0.19, 0], [0.235, 0.025], [0.285, 0.1], [0.318, 0.2], [0.33, 0.28], [0.326, 0.35], [0.312, 0.41], [0.3, 0.44], [0.304, 0.455], [0.338, 0.468], [0.346, 0.484], [0.332, 0.494], [0.298, 0.49], [0.292, 0.46]], 32), body, 0, Y, 0, 1, 1, 1);
  for (const [yy, r] of [[0.12, 0.298], [0.385, 0.3235]]) S('bronze', K.cyl(1, 1, 32), hi, 0, Y + yy, 0, r, 0.014, r);
  S('lacquer', K.CIRC, o.water || '#203f43', 0, Y + 0.47, 0, 0.296, 1, 0.296, 0, 0, 0, { ao: false });
  for (const sx of [-1, 1]) {
    S('bronze', K.SPH, hi, sx * 0.316, Y + 0.405, 0, 0.022, 0.048, 0.056);
    if (!B.low) {
      for (const sz of [-1, 1]) {
        S('bronze', K.SPH, hi, sx * 0.326, Y + 0.438, sz * 0.03, 0.012, 0.014, 0.016);
        S('bronze', K.SPH, dk, sx * 0.334, Y + 0.414, sz * 0.02, 0.007, 0.008, 0.008);
      }
      S('bronze', K.SPH, hi, sx * 0.336, Y + 0.39, 0, 0.012, 0.013, 0.016);
    }
    S('bronze', K.ring(0.13, 20), hi, sx * 0.334, Y + 0.345, 0, 0.046, 0.046, 0.046, -Math.PI / 2, sx * (Math.PI / 2 - 0.22), 0);
  }
  if (o.fish) for (let i = 0; i < 3; i++) S('matte', K.SPH, i % 2 ? '#f08a3a' : '#f5c04a', Math.cos(i * 2) * 0.14, Y + 0.476, Math.sin(i * 2) * 0.14, 0.04, 0.012, 0.018, 0, i * 2, 0, { ao: false });
  B.circ(x, z, 0.34 * s);
}
// 亭式三足香炉：汉白玉须弥座上，三只兽面足（足尖外撇）托着圆鼓的炉身，口沿两只立耳，炉身两道弦纹、一圈小圆钉；
// 炉盖是矮穹顶，上面立一座六角小亭（六根小柱、六角攒尖顶、角往上卷），顶上两颗圆珠叠成的宝珠。烟另用 incense() 从小亭顶上放
function burner(B, x, z, s = 1) {
  const K = B.K, c = '#7d5f34', c2 = '#8a6a3a', hi = '#a8823f', dk = '#3a2c18', gd = '#c9952e';
  const S = (mk, g, col, px, py, pz, sx, sy, sz, rx = 0, ry = 0, rz = 0) => B.p(mk, g, col, x + px * s, py * s, z + pz * s, sx * s, sy * s, sz * s, rx, ry, rz);
  const limb = (a, b, r, g, col = c) => { const dx = a[0] - b[0], dy = a[1] - b[1], dz = a[2] - b[2], L = Math.hypot(dx, dy, dz); S('bronze', g, col, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, r, L, r, Math.atan2(dz, dy), 0, -Math.asin(dx / L)); };
  // 须弥座：底板、收进去的束腰、台面
  S('marble', K.BOX, '#e4ddd0', 0, 0.06, 0, 1.0, 0.12, 1.0);
  S('marble', K.BOX, '#d3cbbb', 0, 0.15, 0, 0.84, 0.06, 0.84);
  S('marble', K.BOX, '#ece6da', 0, 0.205, 0, 0.92, 0.05, 0.92);
  const Y0 = 0.23, YB = Y0 + 0.22;
  // 三足：一只在后、两只在前；足顶兽面，膝下往外撇，足底兽爪
  for (let i = 0; i < 3; i++) {
    const a = i * 2.0944 - Math.PI / 2, ca = Math.cos(a), sa = Math.sin(a);
    const top = [ca * 0.245, Y0 + 0.27, sa * 0.245], knee = [ca * 0.238, Y0 + 0.14, sa * 0.238], foot = [ca * 0.282, Y0 + 0.035, sa * 0.282];
    limb(top, knee, 0.046, K.cyl(1, 0.85, 10));
    limb(knee, foot, 0.039, K.cyl(1, 0.8, 10));
    S('bronze', K.SPH, c, knee[0], knee[1], knee[2], 0.04, 0.04, 0.04);
    S('bronze', K.SPH, c2, ca * 0.292, Y0 + 0.02, sa * 0.292, 0.052, 0.026, 0.052);
    // 足顶兽面：鼓在炉身外面，两只眼、一个鼻头
    S('bronze', K.SPH, hi, ca * 0.287, Y0 + 0.29, sa * 0.287, 0.058, 0.052, 0.058);
    if (!B.low) {
      for (const e of [-1, 1]) S('bronze', K.SPH, dk, ca * 0.336 - sa * e * 0.022, Y0 + 0.305, sa * 0.336 + ca * e * 0.022, 0.011, 0.011, 0.011);
      S('bronze', K.SPH, c2, ca * 0.343, Y0 + 0.278, sa * 0.343, 0.02, 0.016, 0.02);
    }
  }
  // 圆鼓的炉身（车床旋出来的轮廓）
  S('bronze', K.lathe('burnerBody', [[0, 0], [0.12, 0], [0.24, 0.04], [0.31, 0.1], [0.34, 0.17], [0.336, 0.24], [0.302, 0.3], [0.272, 0.34], [0.276, 0.36], [0.304, 0.374], [0.304, 0.394], [0, 0.394]], 32), c, 0, YB, 0, 1, 1, 1);
  S('bronze', K.ring(0.05, 32), hi, 0, YB + 0.262, 0, 0.322, 0.322, 0.322, Math.PI / 2);
  S('bronze', K.ring(0.05, 32), hi, 0, YB + 0.06, 0, 0.266, 0.266, 0.266, Math.PI / 2);
  if (!B.low) for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2 + 0.26; S('bronze', K.SPH, hi, Math.cos(a) * 0.338, YB + 0.17, Math.sin(a) * 0.338, 0.019, 0.019, 0.019); }
  // 立耳
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) S('bronze', K.BOX, hi, sx * 0.302, YB + 0.452, sz * 0.056, 0.034, 0.13, 0.026);
    S('bronze', K.BOX, hi, sx * 0.302, YB + 0.52, 0, 0.034, 0.03, 0.138);
  }
  // 炉盖：矮穹顶，镶一道金边
  S('bronze', K.lathe('burnerLid', [[0.31, 0], [0.305, 0.022], [0.272, 0.058], [0.212, 0.098], [0.142, 0.122], [0.11, 0.128], [0, 0.128]], 32), c2, 0, YB + 0.39, 0, 1, 1, 1);
  S('gold', K.ring(0.06, 32), gd, 0, YB + 0.394, 0, 0.306, 0.306, 0.306, Math.PI / 2);
  // 六角小亭：台、六根小柱、里面暗、檐枋、攒尖顶、往上卷的角、宝珠
  const YL = YB + 0.515;
  S('bronze', K.cyl(1, 1, 6), hi, 0, YL + 0.01, 0, 0.13, 0.02, 0.13);
  S('bronze', K.cyl(1, 1, 6), dk, 0, YL + 0.075, 0, 0.072, 0.11, 0.072);
  for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3 + Math.PI / 6; S('bronze', K.cyl(1, 1, 6), c, Math.cos(a) * 0.098, YL + 0.075, Math.sin(a) * 0.098, 0.011, 0.11, 0.011); }
  S('bronze', K.cyl(1, 1, 6), hi, 0, YL + 0.136, 0, 0.118, 0.016, 0.118);
  S('bronze', K.cone(6), c2, 0, YL + 0.19, 0, 0.17, 0.1, 0.17);
  if (!B.low) for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3 + Math.PI / 6; S('bronze', K.cone(5), hi, Math.cos(a) * 0.17, YL + 0.148, Math.sin(a) * 0.17, 0.014, 0.05, 0.014, 0, -a, -Math.PI / 2 + 0.55); }
  S('gold', K.SPH, gd, 0, YL + 0.255, 0, 0.034, 0.034, 0.034);
  S('gold', K.SPH, gd, 0, YL + 0.298, 0, 0.022, 0.024, 0.022);
  S('gold', K.cone(6), gd, 0, YL + 0.334, 0, 0.008, 0.04, 0.008);
  B.block(x - 0.5 * s, z - 0.5 * s, x + 0.5 * s, z + 0.5 * s);
}
// 铜鹤：汉白玉圆座、铜做的山石上立一只抬头的仙鹤——S 形长颈、尖嘴朝天、双翼收起、尾羽下垂、细长腿
function crane(B, x, z, s = 1, ry = 0) {
  const K = B.K, c = '#7f6337', c2 = '#665030', c3 = '#987a48';
  B.at(x, 0, z, ry, () => {
    const S = (mk, g, col, px, py, pz, sx, sy, sz, rx = 0, ryy = 0, rz = 0, op) => B.p(mk, g, col, px * s, py * s, pz * s, sx * s, sy * s, sz * s, rx, ryy, rz, op);
    const limb = (a, b, r, col = c) => { const dx = a[0] - b[0], dy = a[1] - b[1], dz = a[2] - b[2], L = Math.hypot(dx, dy, dz); S('bronze', K.cyl(1, 1, 6), col, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, r, L, r, Math.atan2(dz, dy), 0, -Math.asin(dx / L)); };
    S('marble', K.lathe('craneBase', [[0, 0], [0.27, 0], [0.275, 0.05], [0.252, 0.064], [0.228, 0.074], [0.228, 0.1], [0.25, 0.11], [0.262, 0.13], [0, 0.13]], 24), '#e6dfd2', 0, 0, 0, 1, 1, 1);
    S('bronze', rockGeo(B, 3), c2, 0.01, 0.17, 0, 0.19, 0.085, 0.16, 0, 0.6, 0);
    for (const sx of [-1, 1]) {
      const foot = [sx * 0.045, 0.235, 0.025], knee = [sx * 0.042, 0.43, -0.005], hip = [sx * 0.036, 0.6, -0.03];
      limb(foot, knee, 0.011); limb(knee, hip, 0.014);
      S('bronze', K.SPH, c, knee[0], knee[1], knee[2], 0.017, 0.02, 0.017);
      for (const t of [-0.55, 0, 0.55]) S('bronze', K.BOX, c2, foot[0] + Math.sin(t) * 0.035, 0.238, foot[2] + Math.cos(t) * 0.035, 0.01, 0.008, 0.075, 0, t, 0);
      S('bronze', K.BOX, c2, foot[0], 0.238, foot[2] - 0.025, 0.008, 0.008, 0.04);
    }
    S('bronze', K.lathe('craneBody', [[0, -0.21], [0.034, -0.19], [0.07, -0.13], [0.097, -0.05], [0.107, 0.02], [0.1, 0.08], [0.074, 0.12], [0.034, 0.142], [0, 0.147]], 18), c, 0, 0.665, -0.03, 0.86, 1, 1, Math.PI / 2 - 0.28, 0, 0);
    for (const sx of [-1, 1]) {
      S('bronze', K.SPH, c2, sx * 0.07, 0.69, -0.06, 0.03, 0.078, 0.19, -0.28, -sx * 0.08, 0);
      S('bronze', K.SPH, c3, sx * 0.076, 0.712, 0.0, 0.024, 0.05, 0.1, -0.34, -sx * 0.06, 0);
    }
    for (let i = -2; i <= 2; i++) {
      const rz = i * 0.16, rx = -2.0, L = 0.15, d = [-Math.sin(rz), Math.cos(rz) * Math.cos(rx), Math.cos(rz) * Math.sin(rx)];
      S('bronze', K.cone(4), c2, i * 0.014 + d[0] * L / 2, 0.64 + d[1] * L / 2, -0.17 + d[2] * L / 2, 0.028, L, 0.01, rx, 0, rz);
    }
    S('bronze', K.tube('craneNeck', [[0, 0.69, 0.07], [0, 0.78, 0.13], [0, 0.89, 0.15], [0, 0.98, 0.115], [0, 1.06, 0.1], [0, 1.12, 0.13]], 0.034, 0.019, 20, 8), c, 0, 0, 0, 1, 1, 1);
    S('bronze', K.SPH, c3, 0, 1.135, 0.145, 0.03, 0.028, 0.042, 0.2, 0, 0);
    S('bronze', K.cone(6), c2, 0, 1.165, 0.223, 0.011, 0.12, 0.011, 1.1, 0, 0);
    for (const sx of [-1, 1]) S('bronze', K.SPH, '#2a2016', sx * 0.026, 1.142, 0.16, 0.006, 0.006, 0.006);
  });
  B.circ(x, z, 0.26 * s);
}
// 铜龟（龙首龟）：须弥座上一只抬头的龙头龟——龟壳上凸起一圈圈六角甲片，四足带爪，龙头生角、鼓眼、张口
function turtle(B, x, z, s = 1, ry = 0) {
  const K = B.K, T = B.T, c = '#7a5f35', c2 = '#5f4a2b', c3 = '#97784a', dk = '#2a1f13';
  B.at(x, 0, z, ry, () => {
    const S = (mk, g, col, px, py, pz, sx, sy, sz, rx = 0, ryy = 0, rz = 0, op) => B.p(mk, g, col, px * s, py * s, pz * s, sx * s, sy * s, sz * s, rx, ryy, rz, op);
    S('marble', K.BOX, '#e4ddd0', 0, 0.04, 0, 0.62, 0.08, 0.68);
    S('marble', K.BOX, '#d6cebf', 0, 0.105, 0, 0.52, 0.05, 0.58);
    S('marble', K.BOX, '#ece6da', 0, 0.15, 0, 0.58, 0.04, 0.64);
    const Y = 0.17, A = 0.24, H = 0.17, C = 0.29, y0 = Y + 0.055;
    S('bronze', K.SPH, c2, 0, Y + 0.06, 0, 0.21, 0.05, 0.26);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const fx = sx * 0.2, fz = sz * 0.17;
      S('bronze', K.SPH, c, fx, Y + 0.045, fz, 0.07, 0.05, 0.085, 0, sx * sz * 0.5, 0);
      if (!B.low) for (const t of [-0.45, 0, 0.45]) { const a = Math.atan2(sx, sz) + t; S('bronze', K.cone(5), c3, fx + Math.sin(a) * 0.075, Y + 0.014, fz + Math.cos(a) * 0.075, 0.012, 0.04, 0.012, 0, a - Math.PI / 2, -Math.PI / 2); }
    }
    S('bronze', K.lathe('turtleShell', [[0, 0], [0.94, 0], [1, 0.07], [0.97, 0.22], [0.87, 0.48], [0.67, 0.76], [0.38, 0.94], [0, 1]], 28), c, 0, y0, 0, A, H, C);
    if (!B.low) {
      const q = new T.Quaternion(), e = new T.Euler(), up = new T.Vector3(0, 1, 0), n = new T.Vector3();
      const plate = (phi, th, r) => {
        const ux = Math.sin(phi) * Math.sin(th), uy = Math.cos(phi), uz = Math.sin(phi) * Math.cos(th);
        n.set(ux / A, uy / H, uz / C).normalize();
        e.setFromQuaternion(q.setFromUnitVectors(up, n));
        S('bronze', K.cyl(0.84, 1, 6), c3, ux * A, y0 + uy * H, uz * C, r, 0.022, r, e.x, e.y, e.z);
      };
      plate(0, 0, 0.068);
      for (const th of [0, Math.PI]) plate(0.62, th, 0.064);
      for (const th of [1.05, -1.05, 2.09, -2.09]) plate(0.78, th, 0.07);
      for (let i = 0; i < 14; i++) plate(1.28, (i / 14) * Math.PI * 2 + 0.22, 0.04);
    }
    S('bronze', K.tube('turtleNeck', [[0, 0.24, 0.18], [0, 0.31, 0.3], [0, 0.42, 0.37], [0, 0.5, 0.4]], 0.058, 0.044, 12, 10), c, 0, 0, 0, 1, 1, 1);
    S('bronze', K.SPH, c, 0, 0.535, 0.425, 0.058, 0.052, 0.07, 0.25, 0, 0);
    S('bronze', K.SPH, c, 0, 0.515, 0.49, 0.042, 0.032, 0.06, 0.3, 0, 0);
    S('bronze', K.SPH, c3, 0, 0.528, 0.535, 0.03, 0.02, 0.022);
    S('bronze', K.SPH, c, 0, 0.465, 0.47, 0.036, 0.016, 0.055, 0.35, 0, 0);
    S('bronze', K.SPH, dk, 0, 0.485, 0.488, 0.03, 0.012, 0.045, 0.3, 0, 0);
    for (const sx of [-1, 1]) {
      S('bronze', K.SPH, c3, sx * 0.042, 0.56, 0.455, 0.018, 0.018, 0.018);
      S('bronze', K.SPH, dk, sx * 0.05, 0.562, 0.466, 0.009, 0.009, 0.009);
      S('bronze', K.BOX, c2, sx * 0.04, 0.58, 0.45, 0.03, 0.012, 0.04, 0.3, 0, 0);
      S('bronze', K.tube(sx > 0 ? 'turtleHornR' : 'turtleHornL', [[sx * 0.025, 0.572, 0.41], [sx * 0.04, 0.605, 0.385], [sx * 0.052, 0.63, 0.35], [sx * 0.056, 0.64, 0.315]], 0.013, 0.005, 8, 6), c3, 0, 0, 0, 1, 1, 1);
      if (!B.low) S('bronze', K.tube(sx > 0 ? 'turtleWhiskR' : 'turtleWhiskL', [[sx * 0.035, 0.505, 0.52], [sx * 0.08, 0.5, 0.49], [sx * 0.11, 0.47, 0.42], [sx * 0.12, 0.44, 0.36]], 0.007, 0.003, 8, 5), c3, 0, 0, 0, 1, 1, 1);
    }
    for (let i = 0; i < 3; i++) S('bronze', K.cone(5), c2, 0, 0.565 - i * 0.045, 0.37 - i * 0.04, 0.022, 0.07, 0.012, -1.25 + i * 0.1, 0, 0);
    S('bronze', K.cone(5), c, 0, Y + 0.07, -0.33, 0.035, 0.1, 0.03, -1.75, 0, 0);
  });
  B.circ(x, z, 0.32 * s);
}
// 日晷：须弥座上立石墩、斜托，托一块斜放的汉白玉圆盘，盘心穿铜晷针，两面刻一圈刻度
function sundial(B, x, z, s = 1) {
  const K = B.K;
  const S = (mk, g, col, px, py, pz, sx, sy, sz, rx = 0, ry = 0, rz = 0, op) => B.p(mk, g, col, x + px * s, py * s, z + pz * s, sx * s, sy * s, sz * s, rx, ry, rz, op);
  S('marble', K.BOX, '#e4ddd0', 0, 0.05, 0, 0.56, 0.1, 0.56);
  S('marble', K.BOX, '#d6cebf', 0, 0.135, 0, 0.46, 0.07, 0.46);
  S('marble', K.BOX, '#ece6da', 0, 0.195, 0, 0.52, 0.05, 0.52);
  S('marble', K.BOX, '#ece6da', 0, 0.235, 0, 0.26, 0.03, 0.22);
  S('marble', K.BOX, '#e8e1d4', 0, 0.4, 0, 0.2, 0.36, 0.16);
  const a = -0.873, ca = Math.cos(a), sa = Math.sin(a), cy = 0.74;
  const P = (lx, ly, lz) => [lx, cy + ly * ca - lz * sa, ly * sa + lz * ca];
  S('marble', K.BOX, '#e2dbcd', ...P(0, -0.06, -0.14), 0.16, 0.08, 0.2, a, 0, 0);
  S('marble', K.cyl(1, 1, 36), '#f3eee5', 0, cy, 0, 0.3, 0.05, 0.3, a, 0, 0);
  S('bronze', K.cyl(1, 1, 6), '#a8823f', 0, cy, 0, 0.009, 0.52, 0.009, a, 0, 0);
  for (const f of [1, -1]) {
    S('bronze', K.cyl(1, 1, 10), '#a8823f', ...P(0, f * 0.027, 0), 0.028, 0.006, 0.028, a, 0, 0);
    if (B.low) continue;
    S('matte', K.ring(0.03, 40), '#8f877a', ...P(0, f * 0.0255, 0), 0.272, 0.272, 0.272, a + Math.PI / 2, 0, 0, { ao: false });
    for (let i = 0; i < 12; i++) { const t = (i / 12) * Math.PI * 2; S('matte', K.BOX, '#8f877a', ...P(Math.sin(t) * 0.215, f * 0.0255, Math.cos(t) * 0.215), 0.006, 0.003, i % 3 ? 0.07 : 0.1, a, t, 0, { ao: false }); }
  }
  B.circ(x, z, 0.28 * s);
}
// 嘉量：须弥座上一座四柱小石亭（四角攒尖顶、角尖朝上、宝顶），亭中铜量器——圆斛带口沿，两侧各一只小升做耳
function jialiang(B, x, z, s = 1) {
  const K = B.K;
  const S = (mk, g, col, px, py, pz, sx, sy, sz, rx = 0, ry = 0, rz = 0, op) => B.p(mk, g, col, x + px * s, py * s, z + pz * s, sx * s, sy * s, sz * s, rx, ry, rz, op);
  const bar = (a, b, r, g, col) => { const dx = a[0] - b[0], dy = a[1] - b[1], dz = a[2] - b[2], L = Math.hypot(dx, dy, dz); S('marble', g, col, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, r, L, r, Math.atan2(dz, dy), 0, -Math.asin(dx / L)); };
  S('marble', K.BOX, '#e4ddd0', 0, 0.05, 0, 0.56, 0.1, 0.56);
  S('marble', K.BOX, '#d6cebf', 0, 0.135, 0, 0.46, 0.07, 0.46);
  S('marble', K.BOX, '#ece6da', 0, 0.195, 0, 0.52, 0.05, 0.52);
  const Y = 0.22, R = 0.185;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    S('marble', K.cyl(1, 1, 10), '#ddd6c8', sx * R, Y + 0.015, sz * R, 0.042, 0.03, 0.042);
    S('marble', K.cyl(0.9, 1, 10), '#f1ece2', sx * R, Y + 0.215, sz * R, 0.027, 0.4, 0.027);
  }
  for (const [px, pz, w, d] of [[0, R, 0.42, 0.036], [0, -R, 0.42, 0.036], [R, 0, 0.036, 0.42], [-R, 0, 0.036, 0.42]]) S('marble', K.BOX, '#e6dfd2', px, Y + 0.4, pz, w, 0.045, d);
  S('marble', K.BOX, '#ece6da', 0, Y + 0.44, 0, 0.5, 0.035, 0.5);
  S('marble', K.cone(4), '#e9e3d7', 0, Y + 0.555, 0, 0.36, 0.2, 0.36, 0, Math.PI / 4, 0);
  if (!B.low) for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    bar([0, Y + 0.655, 0], [sx * 0.25, Y + 0.458, sz * 0.25], 0.012, K.cyl(1, 1, 6), '#f6f2ea');
    bar([sx * 0.305, Y + 0.5, sz * 0.305], [sx * 0.245, Y + 0.458, sz * 0.245], 0.016, K.cyl(0.35, 1, 6), '#f6f2ea');
  }
  S('marble', K.SPH, '#efe9de', 0, Y + 0.67, 0, 0.04, 0.035, 0.04);
  S('marble', K.SPH, '#efe9de', 0, Y + 0.715, 0, 0.026, 0.03, 0.026);
  S('bronze', K.BOX, '#6a5230', 0, Y + 0.02, 0, 0.18, 0.04, 0.18);
  S('bronze', K.lathe('jlHu', [[0, 0], [0.072, 0], [0.078, 0.012], [0.078, 0.13], [0.09, 0.14], [0.09, 0.152], [0.072, 0.152], [0.07, 0.14]], 20), '#8a6a3a', 0, Y + 0.04, 0, 1, 1, 1);
  for (const sx of [-1, 1]) {
    S('bronze', K.cyl(1, 1, 10), '#9c7a42', sx * 0.108, Y + 0.13, 0, 0.026, 0.045, 0.026);
    S('bronze', K.BOX, '#9c7a42', sx * 0.088, Y + 0.12, 0, 0.03, 0.012, 0.014);
  }
  B.circ(x, z, 0.28 * s);
}
// 石狮：须弥座（底座、上下枭、束腰）上铺锦垫，狮子坐着——大头、鼓眼、张口露牙、满头螺旋卷毛、颈下挂圆坠；
// flip 那一侧的前爪：flip > 0 雄狮按绣球，flip < 0 雌狮护着仰躺的小狮。o.mat：stone（默认）/ bronze 铜狮 / gilt 鎏金
function lion(B, x, z, ry = 0, flip = 1, s = 1, o = {}) {
  const K = B.K, metal = o.mat === 'bronze' || o.mat === 'gilt', mk = metal ? 'bronze' : 'stone';
  const st = o.mat === 'gilt' ? '#d2ab4c' : o.mat === 'bronze' ? '#7d6238' : '#c2bbad';
  const st2 = o.mat === 'gilt' ? '#a8823f' : o.mat === 'bronze' ? '#5f4a2b' : '#a9a193';
  const dk = metal ? '#2e2214' : '#5a5046';
  const S = (m, g, col, px, py, pz, sx, sy, sz, rx = 0, ryy = 0, rz = 0) => B.p(m, g, col, px * s, py * s, pz * s, sx * s, sy * s, sz * s, rx, ryy, rz);
  const curl = (px, py, pz, r = 0.03, col = st2) => S(mk, K.ICO0, col, px, py, pz, r, r, r, px * 7, py * 5, pz * 3);
  const limb = (a, b, r, col = st) => { const dx = a[0] - b[0], dy = a[1] - b[1], dz = a[2] - b[2], L = Math.hypot(dx, dy, dz); S(mk, K.cyl(1, 0.86, 8), col, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, r, L, r, Math.atan2(dz, dy), 0, -Math.asin(dx / L)); };
  B.at(x, 0, z, ry, () => {
    S('marble', K.BOX, '#ddd5c6', 0, 0.035, 0, 0.5, 0.07, 0.66);
    S('marble', K.BOX, '#e6dfd2', 0, 0.0875, 0, 0.46, 0.035, 0.62);
    S('marble', K.BOX, '#cbc2b2', 0, 0.145, 0, 0.4, 0.08, 0.56);
    S('marble', K.BOX, '#e6dfd2', 0, 0.2025, 0, 0.46, 0.035, 0.62);
    S('marble', K.BOX, '#ddd5c6', 0, 0.245, 0, 0.48, 0.05, 0.64);
    S(mk, K.BOX, st2, 0, 0.276, 0, 0.4, 0.012, 0.52); // 锦垫
    for (const sx of [-1, 1]) S(mk, K.BOX, st2, sx * 0.2, 0.25, 0, 0.012, 0.06, 0.4);
    B.at(0, 0.282 * s, 0, 0, () => {
      // 身子：后身斜卧的椭球 + 挺起的前胸 + 两边后腿
      S(mk, K.SPH, st, 0, 0.14, -0.07, 0.15, 0.13, 0.17, -0.45);
      S(mk, K.SPH, st, 0, 0.22, 0.05, 0.13, 0.15, 0.11);
      for (const sx of [-1, 1]) {
        S(mk, K.SPH, st, sx * 0.11, 0.09, -0.13, 0.085, 0.09, 0.14);
        S(mk, K.SPH, st, sx * 0.14, 0.022, -0.03, 0.045, 0.024, 0.065);
        for (const k of [-1, 0, 1]) S(mk, K.SPH, st2, sx * 0.14 + k * 0.02, 0.018, 0.03, 0.012, 0.012, 0.012);
        const hold = sx === Math.sign(flip || 1), py = hold ? (flip > 0 ? 0.16 : 0.115) : 0.024;
        const paw = hold ? [sx * 0.105, py, 0.2] : [sx * 0.078, py, 0.15];
        limb([sx * 0.08, 0.215, 0.085], [paw[0], paw[1] + 0.01, paw[2] - 0.03], 0.043);
        S(mk, K.SPH, st, paw[0], paw[1], paw[2], 0.05, 0.027, 0.064, hold ? 0.2 : 0);
        for (const k of [-1, 0, 1]) S(mk, K.SPH, st2, paw[0] + k * 0.021, paw[1] - 0.004, paw[2] + 0.055, 0.013, 0.013, 0.013);
      }
      // 绣球（雄）/ 仰躺的小狮（雌）
      const bx = Math.sign(flip || 1) * 0.105;
      if (flip > 0) {
        S(mk, K.SPH, st, bx, 0.075, 0.2, 0.07, 0.07, 0.07);
        for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; curl(bx + Math.cos(a) * 0.066, 0.075 + Math.sin(a) * 0.066, 0.2, 0.018); }
        for (const d of [-1, 1]) S(mk, K.SPH, st2, bx + d * 0.06, 0.012, 0.27, 0.05, 0.008, 0.018, 0, d * 0.5, 0); // 球上的带子垂在锦垫上
      } else {
        S(mk, K.SPH, st, bx, 0.045, 0.19, 0.055, 0.04, 0.07);
        S(mk, K.SPH, st, bx + Math.sign(bx) * 0.012, 0.07, 0.255, 0.042, 0.04, 0.04);
        for (const d of [-1, 1]) { S(mk, K.SPH, st, bx + d * 0.035, 0.085, 0.19, 0.014, 0.03, 0.014); curl(bx + d * 0.022, 0.1, 0.245, 0.014); }
        S('matte', K.SPH, dk, bx + Math.sign(bx) * 0.012, 0.072, 0.293, 0.01, 0.008, 0.006);
      }
      // 头
      const hy = 0.42, hz = 0.07;
      S(mk, K.SPH, st, 0, hy, hz, 0.155, 0.15, 0.14);
      S(mk, K.SPH, st, 0, hy - 0.045, hz + 0.115, 0.1, 0.07, 0.065); // 吻部
      S(mk, K.SPH, st2, 0, hy - 0.012, hz + 0.172, 0.044, 0.03, 0.026); // 鼻头
      S('matte', K.SPH, dk, 0, hy - 0.082, hz + 0.135, 0.07, 0.03, 0.045); // 张开的口
      S(mk, K.SPH, st, 0, hy - 0.108, hz + 0.105, 0.085, 0.035, 0.06); // 下巴
      for (const sx of [-1, 1]) {
        S('marble', K.SPH, '#efe9dd', sx * 0.036, hy - 0.072, hz + 0.168, 0.011, 0.018, 0.011); // 尖牙
        S(mk, K.SPH, st, sx * 0.058, hy + 0.03, hz + 0.112, 0.036, 0.034, 0.032); // 鼓眼
        S('matte', K.SPH, dk, sx * 0.061, hy + 0.032, hz + 0.142, 0.016, 0.016, 0.01);
        S(mk, K.SPH, st2, sx * 0.062, hy + 0.074, hz + 0.104, 0.052, 0.02, 0.03, 0, 0, sx * 0.35); // 眉棱
        S(mk, K.SPH, st, sx * 0.15, hy + 0.05, hz - 0.02, 0.04, 0.05, 0.02, 0, sx * 0.6, 0); // 耳
        S(mk, K.SPH, st2, sx * 0.075, hy - 0.04, hz + 0.15, 0.03, 0.022, 0.02); // 腮
      }
      // 螺旋卷毛：头顶、脑后、两腮外沿（脸前空出来）
      const N = 46;
      for (let i = 0; i < N; i++) {
        const yy = 1 - (2 * (i + 0.5)) / N, r = Math.sqrt(1 - yy * yy), a = i * 2.39996;
        const dx = Math.cos(a) * r, dz = Math.sin(a) * r;
        if (yy < -0.3 || (dz > 0.25 && yy < 0.72)) continue;
        curl(dx * 0.155, hy + yy * 0.15, hz + dz * 0.14, 0.032, i % 3 ? st2 : st);
      }
      for (let k = 0; k < 3; k++) curl((k - 1) * 0.034, hy - 0.142, hz + 0.075, 0.026); // 下巴的须
      // 颈后一圈卷毛、背上一串、尾巴一扇
      for (const [yy, rr, n] of [[0.3, 0.15, 11], [0.25, 0.16, 11]]) for (let k = 0; k < n; k++) {
        const a = 0.6 + (k / (n - 1)) * (Math.PI * 2 - 1.2), cx = Math.sin(a) * rr, cz = 0.03 + Math.cos(a) * rr * 0.9;
        curl(cx, yy, cz, 0.034);
      }
      for (const [px, py, pz] of [[0, 0.27, -0.1], [-0.05, 0.25, -0.14], [0.05, 0.25, -0.14], [0, 0.22, -0.19]]) curl(px, py, pz, 0.032);
      for (let k = -2; k <= 2; k++) curl(k * 0.032, 0.24 + (2 - Math.abs(k)) * 0.025, -0.255 + Math.abs(k) * 0.01, 0.034);
      // 颈下的圆坠和带子
      for (let k = -3; k <= 3; k++) S(mk, K.SPH, st2, k * 0.028, 0.305 - Math.abs(k) * 0.004, 0.13 - Math.abs(k) * 0.025, 0.016, 0.012, 0.012);
      S(mk, K.SPH, st, 0, 0.27, 0.165, 0.032, 0.03, 0.03);
      S('matte', K.SPH, dk, 0, 0.255, 0.19, 0.012, 0.006, 0.006);
    });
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
// 宝座：须弥座式台 + 高背 + 扶手 + 坐垫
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
function teaTable(B, x, z, s = 1, y = 0) {
  const K = B.K;
  B.p('wood', K.cyl(1, 1, 20), '#5a3524', x, y + 0.48 * s, z, 0.42 * s, 0.04 * s, 0.42 * s);
  B.p('wood', K.cyl(0.6, 1, 10), '#4a2c1e', x, y + 0.24 * s, z, 0.08 * s, 0.46 * s, 0.08 * s);
  B.p('wood', K.cyl(1, 1, 12), '#4a2c1e', x, y + 0.02 * s, z, 0.26 * s, 0.04 * s, 0.26 * s);
  B.p('matte', K.SPH, '#f2f4f8', x, y + 0.57 * s, z, 0.07 * s, 0.06 * s, 0.07 * s);
  B.p('matte', K.cyl(1, 1, 6), '#3b5ba5', x + 0.07 * s, y + 0.6 * s, z, 0.012 * s, 0.06 * s, 0.012 * s, 0, 0, -0.8);
  for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.5; B.p('matte', K.cyl(1, 0.7, 8), '#eef1f6', x + Math.cos(a) * 0.24 * s, y + 0.53 * s, z + Math.sin(a) * 0.24 * s, 0.035 * s, 0.04 * s, 0.035 * s); }
  B.p('matte', K.cyl(1, 1, 16), '#e8dcc0', x - 0.12 * s, y + 0.505 * s, z + 0.1 * s, 0.1 * s, 0.01, 0.1 * s);
}
// 小方几 + 盖碗；tablets = 托盘里一排绿头牌
function sideTable(B, x, z, s = 1, tablets = false, y = 0) {
  const K = B.K;
  B.at(x, y, z, 0, () => {
    B.p('wood', K.BOX, '#5a3524', 0, 0.46 * s, 0, 0.44 * s, 0.04 * s, 0.38 * s);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.p('wood', K.BOX, '#4a2c1e', sx * 0.19 * s, 0.22 * s, sz * 0.16 * s, 0.035 * s, 0.44 * s, 0.035 * s);
    B.p('wood', K.BOX, '#4a2c1e', 0, 0.07 * s, 0, 0.4 * s, 0.025 * s, 0.34 * s);
    B.p('matte', K.cyl(1, 0.6, 10), '#eef1f6', -0.1 * s, 0.505 * s, 0.04 * s, 0.05 * s, 0.05 * s, 0.05 * s);
    B.p('matte', K.SPH, '#eef1f6', -0.1 * s, 0.535 * s, 0.04 * s, 0.046 * s, 0.018 * s, 0.046 * s);
    if (tablets) {
      B.p('lacquer', K.BOX, '#8e2a1e', 0.06 * s, 0.495 * s, 0, 0.3 * s, 0.03 * s, 0.26 * s);
      for (let i = 0; i < 6; i++) {
        B.p('wood', K.BOX, '#efe6d2', 0.06 * s + (i - 2.5) * 0.045 * s, 0.53 * s, 0.02 * s, 0.035 * s, 0.045 * s, 0.17 * s, -0.2, 0, 0);
        B.p('matte', K.BOX, '#3f8a5a', 0.06 * s + (i - 2.5) * 0.045 * s, 0.548 * s, -0.06 * s, 0.037 * s, 0.03 * s, 0.04 * s, -0.2, 0, 0);
      }
    }
  });
}
// 书案（长桌）+ 奏折/书/笔筒/卷轴
function desk(B, x, z, w = 1.4, ry = 0, o = {}) {
  const K = B.K, y = o.y || 0, col = o.col || '#5a3524';
  B.at(x, y, z, ry, () => {
    B.p('wood', K.BOX, col, 0, 0.5, 0, w, 0.05, 0.52);
    for (const sx of [-1, 1]) { B.p('wood', K.BOX, col, sx * (w / 2 - 0.06), 0.25, 0, 0.06, 0.5, 0.46); B.p('wood', K.BOX, '#4a2c1e', sx * (w / 2 - 0.06), 0.03, 0, 0.1, 0.06, 0.5); }
    if (o.cloth) B.p('cloth', K.BOX, o.cloth, 0, 0.42, 0.27, w * 0.9, 0.18, 0.01);
    const r = rng(Math.round(x * 9 + z * 5) + 3);
    if (o.memorials) for (let i = 0; i < 4; i++) for (let k = 0; k < 3 + (i % 3); k++) B.p('cloth', K.BOX, k % 2 ? '#e8c45a' : '#d9b24a', -w * 0.32 + i * 0.12, 0.54 + k * 0.025, -0.1 + (r() - 0.5) * 0.03, 0.1, 0.022, 0.24);
    if (o.scroll) { B.p('cloth', K.cyl(1, 1, 10), '#f1e8d2', w * 0.12, 0.56, 0.02, 0.028, 0.5, 0.028, 0, 0, Math.PI / 2); B.p('cloth', K.BOX, '#f4ecd8', w * 0.12, 0.528, 0.12, 0.5, 0.005, 0.2); }
    if (o.books !== false) for (let k = 0; k < 3; k++) B.p('cloth', K.BOX, ['#2f4f6f', '#6a2a2a', '#3f5f3f'][k], w * 0.36, 0.54 + k * 0.03, -0.08, 0.2, 0.028, 0.26, 0, r() * 0.2, 0);
    B.p('matte', K.cyl(1, 1, 10), '#3b5ba5', -w * 0.42, 0.6, -0.14, 0.05, 0.16, 0.05);
    for (let k = 0; k < 4; k++) B.p('wood', K.cyl(1, 1, 4), '#3a2a22', -w * 0.42 + (k - 1.5) * 0.015, 0.72, -0.14, 0.008, 0.14, 0.008, 0.1 * (k - 1.5), 0, 0);
    B.p('stone', K.BOX, '#2e2c2a', -w * 0.2, 0.535, 0.1, 0.14, 0.025, 0.1);
  });
}
// 架子床：床板、被褥、四柱、顶、三面帐子
function bed(B, x, z, ry = 0, o = {}) {
  const K = B.K;
  B.at(x, 0, z, ry, () => {
    B.p('wood', K.BOX, '#5a3524', 0, 0.22, 0, 1.6, 0.14, 0.9);
    B.p('wood', K.BOX, '#4a2c1e', 0, 0.08, 0, 1.56, 0.16, 0.86);
    B.p('cloth', K.BOX, '#efe6d2', 0, 0.32, 0, 1.5, 0.08, 0.82);
    B.p('cloth', K.BOX, o.quilt || '#8f5a7a', 0.1, 0.38, 0.05, 1.1, 0.07, 0.74);
    B.p('cloth', K.BOX, '#f3e9d8', -0.62, 0.4, 0, 0.18, 0.08, 0.36);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.p('wood', K.BOX, '#5a3524', sx * 0.78, 0.95, sz * 0.43, 0.05, 1.5, 0.05);
    B.p('wood', K.BOX, '#5a3524', 0, 1.72, 0, 1.64, 0.08, 0.94);
    B.p('cloth', K.BOX, '#d9cbb0', 0, 1.62, 0.46, 1.6, 0.16, 0.01);
    B.p('cloth', K.BOX, o.curtain || '#e8dcc4', 0, 1.0, -0.44, 1.56, 1.32, 0.01);
    for (const sx of [-1, 1]) B.p('cloth', K.BOX, o.curtain || '#e8dcc4', sx * 0.78, 1.0, 0, 0.01, 1.32, 0.86);
    for (const sx of [-1, 1]) B.p('cloth', K.BOX, o.curtain || '#e8dcc4', sx * 0.66, 1.0, 0.45, 0.2, 1.3, 0.03);
  });
}
// 药炉（陶炉 + 药罐）
function stove(B, x, z, s = 1) {
  const K = B.K;
  B.p('stone', K.cyl(1, 1.08, 12), '#8a5a3c', x, 0.22 * s, z, 0.24 * s, 0.44 * s, 0.24 * s);
  B.p('matte', K.BOX, '#2a1a12', x, 0.16 * s, z + 0.2 * s, 0.14 * s, 0.12 * s, 0.1 * s);
  B.p('lamp', K.BOX, '#ff6a2a', x, 0.14 * s, z + 0.24 * s, 0.1 * s, 0.07 * s, 0.02 * s);
  B.p('matte', K.SPH, '#6a4a3a', x, 0.56 * s, z, 0.2 * s, 0.16 * s, 0.2 * s);
  B.p('matte', K.cyl(1, 1, 10), '#5a3a2c', x, 0.7 * s, z, 0.1 * s, 0.06 * s, 0.1 * s);
  B.p('matte', K.cyl(1, 1, 6), '#5a3a2c', x + 0.22 * s, 0.6 * s, z, 0.025 * s, 0.16 * s, 0.025 * s, 0, 0, -1.1);
  B.lamp(x, 0.15 * s, z + 0.25 * s, '#ff7a33');
  B.circ(x, z, 0.26 * s);
}
// 百子柜（一格格小抽屉）
function cabinet(B, x, z, w = 1.6, h = 1.5, ry = 0) {
  const K = B.K;
  B.at(x, 0, z, ry, () => {
    B.p('wood', K.BOX, '#6a3e28', 0, h / 2, 0, w, h, 0.42);
    const nx = B.low ? 4 : 7, ny = B.low ? 4 : 7, dw = (w - 0.1) / nx, dh = (h - 0.2) / ny;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const cx = -w / 2 + 0.05 + dw * (i + 0.5), cy = 0.15 + dh * (j + 0.5);
      B.p('wood', K.BOX, (i + j) % 2 ? '#8a5436' : '#80502f', cx, cy, 0.215, dw - 0.02, dh - 0.02, 0.02);
      if (!B.low) B.p('gold', K.SPH, '#c9952e', cx, cy, 0.23, 0.012, 0.012, 0.012);
    }
    B.p('wood', K.BOX, '#5a3524', 0, h + 0.03, 0, w + 0.06, 0.06, 0.46);
  });
}
// 晾药架：竹匾
function racks(B, x, z, ry = 0, n = 3) {
  const K = B.K, r = rng(Math.round(x * 5 + z * 3) + 1);
  B.at(x, 0, z, ry, () => {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.p('wood', K.cyl(1, 1, 5), '#8a6a42', sx * 0.6, 0.6, sz * 0.32, 0.025, 1.2, 0.025);
    for (let k = 0; k < n; k++) {
      const y = 0.35 + k * 0.32;
      for (const sx of [-0.3, 0.3]) {
        B.p('wood', K.cyl(1, 1, 18), '#c9a86a', sx, y, 0, 0.29, 0.03, 0.29);
        for (let i = 0; i < 7; i++) { const a = r() * 6.28, d = r() * 0.2; B.p('leaf', K.ICO1, ['#7a8a4a', '#8a6a3a', '#a07a4a'][i % 3], sx + Math.cos(a) * d, y + 0.03, Math.sin(a) * d, 0.05, 0.02, 0.05, 0, 0, 0, { w: 0 }); }
      }
    }
  });
}
// 草席（病倒的宫女躺的地方）
function mat(B, x, z, ry = 0, col = '#c9b07a') {
  const K = B.K;
  B.at(x, 0, z, ry, () => {
    B.p('cloth', K.BOX, col, 0, 0.02, 0, 0.7, 0.03, 1.5);
    B.p('cloth', K.BOX, '#efe6d2', 0, 0.06, -0.6, 0.4, 0.06, 0.2);
    B.p('cloth', K.BOX, '#9a8a7a', 0, 0.06, 0.15, 0.62, 0.05, 0.9);
  });
}
// 井：两层方石井台上一圈八角汉白玉井栏（每面一块凹进去的面板、正中一朵浮雕团花，上下各压一圈，井口一道磨圆的内沿），
// 两根木立柱（脚下夹石墩）架着辘轳：横轴中间是绕了几圈井绳的绳筒，一头曲柄；绳上挂着一只刚打上水来的木桶（两道铁箍、提梁、桶里有水）
function well(B, x, z, s = 1) {
  const K = B.K, R = 0.42, H = 0.5, Y0 = 0.095, ap = R * Math.cos(Math.PI / 8), side = 2 * R * Math.sin(Math.PI / 8);
  const PX = 0.56, AY = 1.15, AX = PX + 0.08, BY = 0.83, BZ = 0.085;
  B.at(x, 0, z, 0, () => {
    const S = (mk, g, c, px, py, pz, sx, sy, sz, rx = 0, ry = 0, rz = 0, o) => B.p(mk, g, c, px * s, py * s, pz * s, sx * s, sy * s, sz * s, rx, ry, rz, o);
    // 井台
    S('stone', K.BOX, '#9d978c', 0, 0.035, 0, 1.3, 0.07, 1.24);
    S('stone', K.BOX, '#aaa498', 0, 0.082, 0, 1.16, 0.025, 1.1);
    // 八角井栏（八个平面朝前后左右和四个斜角）、底脚一圈、口沿一圈
    S('marble', K.cyl(1, 1, 8), '#d6d0c2', 0, Y0 + H / 2, 0, R, H, R, 0, Math.PI / 8, 0);
    S('marble', K.cyl(1, 1, 8), '#cbc4b5', 0, Y0 + 0.02, 0, R + 0.025, 0.04, R + 0.025, 0, Math.PI / 8, 0);
    S('marble', K.cyl(1, 1, 8), '#e4ded2', 0, Y0 + H + 0.022, 0, R + 0.025, 0.044, R + 0.025, 0, Math.PI / 8, 0);
    // 井口：黑洞 + 一道磨圆的内沿
    S('matte', K.CIRC, '#101618', 0, Y0 + H + 0.046, 0, 0.27, 1, 0.27, 0, 0, 0, { ao: false });
    S('marble', K.ring(0.09, 28), '#e8e2d6', 0, Y0 + H + 0.045, 0, 0.27, 0.27, 0.27, Math.PI / 2);
    // 每面一块凹进去的面板，正中一朵团花
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4, nx = Math.sin(a), nz = Math.cos(a);
      S('marble', K.BOX, '#c2baab', nx * (ap + 0.004), Y0 + H * 0.5, nz * (ap + 0.004), side * 0.66, H * 0.56, 0.012, 0, a, 0);
      if (!B.low) {
        S('marble', K.ring(0.16, 18), '#e6e0d3', nx * (ap + 0.01), Y0 + H * 0.5, nz * (ap + 0.01), 0.05, 0.05, 0.05, 0, a, 0);
        S('marble', K.SPH, '#e6e0d3', nx * (ap + 0.008), Y0 + H * 0.5, nz * (ap + 0.008), 0.022, 0.022, 0.01, 0, a, 0);
      }
    }
    // 辘轳架：两根立柱（脚下石墩夹着）、柱顶小帽
    for (const sx of [-1, 1]) {
      S('stone', K.BOX, '#9a9488', sx * PX, 0.17, 0, 0.15, 0.2, 0.17);
      S('wood', K.BOX, '#5c4331', sx * PX, (0.1 + AY + 0.08) / 2, 0, 0.075, AY - 0.02, 0.085);
      S('wood', K.BOX, '#4e3829', sx * PX, AY + 0.1, 0, 0.1, 0.04, 0.11);
    }
    // 横轴穿过两根柱子；中间绳筒两头有挡盘，绳子绕了几圈
    S('wood', K.cyl(1, 1, 10), '#6d513c', 0, AY, 0, 0.028, 2 * AX, 0.028, 0, 0, Math.PI / 2);
    S('wood', K.cyl(1, 1, 14), '#7a5c44', 0, AY, 0, 0.085, 0.5, 0.085, 0, 0, Math.PI / 2);
    for (const ex of [-0.25, 0.25]) S('wood', K.cyl(1, 1, 14), '#5a4232', ex, AY, 0, 0.105, 0.025, 0.105, 0, 0, Math.PI / 2);
    if (!B.low) for (let i = 0; i < 12; i++) S('cloth', K.ring(0.15, 16), i % 2 ? '#8f7650' : '#9a8058', -0.176 + i * 0.032, AY, 0, 0.098, 0.098, 0.098, 0, Math.PI / 2, 0);
    // 曲柄：横轴一头往下一根臂，臂底一根把手
    S('wood', K.BOX, '#5c4331', AX + 0.015, AY - 0.09, 0, 0.03, 0.22, 0.045);
    S('wood', K.cyl(1, 1, 8), '#6d513c', AX + 0.075, AY - 0.18, 0, 0.018, 0.12, 0.018, 0, 0, Math.PI / 2);
    // 井绳从绳筒前面垂下来，挂着木桶
    S('cloth', K.cyl(1, 1, 6), '#a88a5e', 0, (BY + 0.185 + AY) / 2, BZ, 0.009, AY - BY - 0.185, 0.009);
    S('wood', K.cyl(1, 0.84, 14), '#8a6646', 0, BY, BZ, 0.1, 0.17, 0.1);
    S('matte', K.CIRC, '#4c6a72', 0, BY + 0.086, BZ, 0.088, 1, 0.088, 0, 0, 0, { ao: false });
    for (const [yy, r] of [[BY - 0.05, 0.091], [BY + 0.055, 0.099]]) S('bronze', K.ring(0.1, 18), '#3b3530', 0, yy, BZ, r, r, r, Math.PI / 2);
    S('bronze', K.ring(0.07, 16), '#3b3530', 0, BY + 0.085, BZ, 0.1, 0.1, 0.1);
  });
  B.circ(x, z, 0.5 * s);
  for (const sx of [-1, 1]) B.circ(x + sx * PX * s, z, 0.1 * s);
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
function lakeBed(B, G, pts, o = {}) {
  const T = B.T, y = o.y ?? -0.5, W = G.X1 - G.X0, D = G.Z1 - G.Z0, ppu = B.low ? 8 : 14;
  const cv = document.createElement('canvas');
  cv.width = Math.round(W * ppu); cv.height = Math.round(D * ppu);
  const g = cv.getContext('2d'), X = x => (x - G.X0) * ppu, Z = z => (z - G.Z0) * ppu;
  g.fillStyle = o.deep || '#1f4c57'; g.fillRect(0, 0, cv.width, cv.height);
  const path = () => { g.beginPath(); pts.forEach(([x, z], i) => (i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z)))); g.closePath(); };
  g.save(); g.shadowColor = o.mid || '#4f8a83'; g.shadowBlur = ppu * 3.5; g.fillStyle = o.mid || '#4f8a83'; path(); g.fill(); g.restore();
  g.save(); g.shadowColor = o.shallow || '#a7b98f'; g.shadowBlur = ppu * 1.1; g.fillStyle = o.shallow || '#a7b98f'; path(); g.fill(); g.restore();
  const r = rng(77);
  for (let i = 0; i < W * D * 1.2; i++) { g.fillStyle = i % 2 ? 'rgba(20,40,40,0.18)' : 'rgba(200,210,170,0.1)'; g.beginPath(); g.ellipse(r() * cv.width, r() * cv.height, ppu * (0.2 + r() * 0.6), ppu * (0.1 + r() * 0.3), r() * 3, 0, Math.PI * 2); g.fill(); }
  const tex = new T.CanvasTexture(cv);
  tex.colorSpace = T.SRGBColorSpace;
  const m = new T.Mesh(new T.PlaneGeometry(W, D), new T.MeshStandardMaterial({ map: tex, roughness: 1, metalness: 0 }));
  m.rotation.x = -Math.PI / 2;
  m.position.set((G.X0 + G.X1) / 2, y, (G.Z0 + G.Z1) / 2);
  m.receiveShadow = true;
  m.name = 'lakebed';
  B.root.add(m);
  // 外圈：池壁（让整块沙盘的侧面连贯）
  const K = B.K, t = 0.18, hgt = (o.top ?? 0.02) - y;
  for (const [x, z, w, d] of [[(G.X0 + G.X1) / 2, G.Z0 + t / 2, W, t], [(G.X0 + G.X1) / 2, G.Z1 - t / 2, W, t], [G.X0 + t / 2, (G.Z0 + G.Z1) / 2, t, D], [G.X1 - t / 2, (G.Z0 + G.Z1) / 2, t, D]])
    B.p('stone', K.BOX, o.rim || '#9c8a68', x, y + hgt / 2, z, w, hgt, d, 0, 0, 0, { ao: false });
}
// 驳岸：沿岛的轮廓一圈石砌岸墙（顶上压一道条石）
function shoreWall(B, pts, o = {}) {
  const K = B.K, y0 = o.y0 ?? -0.5, y1 = o.y1 ?? 0.04, th = o.th ?? 0.16, n = pts.length;
  let a = 0; for (let i = 0; i < n; i++) { const p = pts[i], q = pts[(i + 1) % n]; a += p[0] * q[1] - q[0] * p[1]; }
  const sg = a > 0 ? 1 : -1, r = rng(o.seed || 17);
  for (let i = 0; i < n; i++) {
    const A = pts[i], Bq = pts[(i + 1) % n], dx = Bq[0] - A[0], dz = Bq[1] - A[1], L = Math.hypot(dx, dz);
    if (L < 0.01 || (o.skip && o.skip(A, Bq))) continue;
    const nx = (dz / L) * sg, nz = (-dx / L) * sg, ry = Math.atan2(dx, dz) - Math.PI / 2;
    B.at((A[0] + Bq[0]) / 2 + nx * th * 0.3, 0, (A[1] + Bq[1]) / 2 + nz * th * 0.3, ry, () => {
      B.p('stone', K.BOX, vary(B.T, o.col || '#9d978a', r, 0.06), 0, (y0 + y1) / 2, 0, L + th * 0.6, y1 - y0, th);
      B.p('stone', K.BOX, vary(B.T, o.cap || '#bdb6a6', r, 0.05), 0, y1 + 0.025, 0, L + th * 0.7, 0.05, th + 0.08);
    });
  }
}
// 九曲桥：中线折线 pts（局部），面宽 w、面高 h；最后一段做成下到岸上的坡
function zigBridge(B, pts, o = {}) {
  const K = B.K, T = B.T, w = o.w ?? 1.8, h = o.h ?? 0.2, hw = w / 2, n = pts.length;
  const nor = [];
  for (let i = 0; i < n - 1; i++) { const dx = pts[i + 1][0] - pts[i][0], dz = pts[i + 1][1] - pts[i][1], L = Math.hypot(dx, dz); nor.push([-dz / L, dx / L]); }
  const off = sd => pts.map((p, i) => {
    const a = nor[Math.max(0, i - 1)], b = nor[Math.min(n - 2, i)];
    let mx = a[0] + b[0], mz = a[1] + b[1]; const ml = Math.hypot(mx, mz) || 1; mx /= ml; mz /= ml;
    const k = hw / Math.max(0.35, mx * a[0] + mz * a[1]);
    return [p[0] + mx * k * sd, p[1] + mz * k * sd];
  });
  const Lp = off(1), Rp = off(-1), ramp = o.rampEnd !== false;
  const y0 = o.y0 ?? -0.5;
  for (let i = 0; i < n - 1; i++) {
    const quad = [Lp[i], Lp[i + 1], Rp[i + 1], Rp[i]], last = ramp && i === n - 2;
    const tops = last ? [h, 0.03, 0.03, h] : h;
    B.p('marble', prismGeo(T, quad, h - 0.12, tops), o.top || '#e7e1d5', 0, 0, 0, 1, 1, 1, 0, 0, 0, { ao: false });
    if (!last) {
      const mx = (pts[i][0] + pts[i + 1][0]) / 2, mz = (pts[i][1] + pts[i + 1][1]) / 2;
      B.p('stone', prismGeo(T, quad.map(([x, z]) => [x - (x - mx) * 0.06, z - (z - mz) * 0.06]), h - 0.24, h - 0.12), '#bdb6a8', 0, 0, 0, 1, 1, 1, 0, 0, 0, { ao: false });
      railing(B, Lp[i], Lp[i + 1], h, o.railH ?? 0.3);
      railing(B, Rp[i + 1], Rp[i], h, o.railH ?? 0.3);
      B.seg(Lp[i][0], Lp[i][1], Lp[i + 1][0], Lp[i + 1][1], 0.05);
      B.seg(Rp[i][0], Rp[i][1], Rp[i + 1][0], Rp[i + 1][1], 0.05);
    }
  }
  // 桥墩：转角处方墩
  for (let i = 1; i < n - 1; i++) {
    const a = nor[i - 1], b = nor[i], ry = Math.atan2(a[0] + b[0], a[1] + b[1]);
    B.p('stone', K.BOX, '#a8a294', pts[i][0], (y0 + h - 0.2) / 2, pts[i][1], 0.7, h - 0.2 - y0, 0.7, 0, ry, 0, { ao: false });
  }
  const deck = Lp.concat(Rp.slice().reverse());
  B.poly(deck, 0, B.carve);
  if (ramp) {
    B.raisePoly(Lp.slice(0, n - 1).concat(Rp.slice(0, n - 1).reverse()), h);
    const A = pts[n - 2], Z = pts[n - 1], L = Math.hypot(Z[0] - A[0], Z[1] - A[1]);
    B.at((A[0] + Z[0]) / 2, 0, (A[1] + Z[1]) / 2, Math.atan2(Z[0] - A[0], Z[1] - A[1]), () => B.ramp(-hw, -L / 2, hw, L / 2, h, 0));
  } else B.raisePoly(deck, h);
  return { Lp, Rp, deck };
}
// 木栏杆（朱漆）：望柱 + 寻杖 + 下枋 + 短棂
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
function pier(B, x0, z0, x1, z1, h, o = {}) {
  const K = B.K, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, W = x1 - x0, D = z1 - z0, y0 = o.y0 ?? -0.5;
  B.p('stone', K.BOX, '#a39d90', cx, (y0 + h - 0.08) / 2, cz, W, h - 0.08 - y0, D, 0, 0, 0, { ao: false });
  B.p('marble', K.BOX, o.top || '#d8d1c3', cx, h - 0.04, cz, W + 0.08, 0.08, D + 0.08, 0, 0, 0, { ao: false });
  for (const [x, z] of [[x0 + 0.22, z0 + 0.22], [x1 - 0.22, z0 + 0.22], [x0 + 0.22, z1 - 0.22], [x1 - 0.22, z1 - 0.22]]) {
    B.p('stone', K.cyl(0.8, 1, 10), '#8f897d', x, h + 0.12, z, 0.09, 0.24, 0.09);
    B.p('stone', K.SPH, '#8f897d', x, h + 0.25, z, 0.08, 0.05, 0.08);
  }
  // 南沿下水的台阶
  if (o.steps) for (let k = 0; k < 3; k++) B.p('marble', K.BOX, '#ddd6c8', cx + (o.steps.x || 0), h - 0.1 - k * 0.1, z1 + 0.15 + k * 0.22, o.steps.w || 1.2, 0.1, 0.22 + k * 0.0, 0, 0, 0, { ao: false });
  B.carveRect(x0, z0, x1, z1);
  B.raise(x0, z0, x1, z1, h);
}
// 船舷栏杆（金漆）
function goldRail(B, p0, p1, y, hh = 0.26) {
  const K = B.K, L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
  if (L < 0.05) return;
  const ry = Math.atan2(p1[0] - p0[0], p1[1] - p0[1]) - Math.PI / 2, n = Math.max(1, Math.round(L / 0.45));
  B.at((p0[0] + p1[0]) / 2, y, (p0[1] + p1[1]) / 2, ry, () => {
    for (let i = 0; i <= n; i++) B.p('gold', K.BOX, '#c9952e', -L / 2 + (L * i) / n, hh / 2, 0, 0.04, hh, 0.04);
    B.p('lacquer', K.BOX, '#a3271c', 0, hh, 0, L, 0.04, 0.05);
    B.p('gold', K.BOX, '#d9a83a', 0, hh * 0.5, 0, L, 0.025, 0.03);
  });
}
// boat hull along x (bow +x): full width through the middle, narrowing to a stem at each end, the gunwale rising
// toward both ends; outer skin, inner skin above the deck, the rim between them, a gold band under the rim and
// the deck planks. Indexed, so the skin shades smooth
function hullGeo(T, L, bw, h, o = {}) {
  const N = o.n || 26, t = o.t ?? 0.05, E = o.taper ?? 0.95, rise = o.rise ?? 0.36, dk = o.dk ?? 1, keel = -0.3 * dk, M = o.mid ?? 1.0, fb = o.top ?? 0.06;
  const half = x => { const u = Math.max(0, (Math.abs(x) - (L / 2 - E)) / E); return Math.max(0.025, (bw / 2) * Math.sqrt(Math.max(0, 1 - u * u))); };
  const topY = x => { const u = Math.max(0, (Math.abs(x) - M) / (L / 2 - M)); return h + fb + rise * u * u; };
  const lift = x => { const u = Math.abs(x) / (L / 2); return 1 - 0.6 * u * u * u * u; };
  const prof = [[1, null], [1, 0.02 * dk], [0.9, -0.15 * dk], [0.62, -0.25 * dk], [0.3, -0.29 * dk]];
  const cols = [...prof.map(([f, y]) => [-f, y]), [0, keel], ...prof.slice().reverse().map(([f, y]) => [f, y])], nc = cols.length;
  const X = i => -L / 2 + (L * i) / N;
  const mk = (pos, idx) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; };
  // outer skin
  let pos = [], idx = [];
  for (let i = 0; i <= N; i++) { const x = X(i), w = half(x), ty = topY(x), k = lift(x); for (const [f, y] of cols) pos.push(x, y == null ? ty : y * k, f * w); }
  for (let i = 0; i < N; i++) for (let j = 0; j < nc - 1; j++) { const a = i * nc + j, b = a + 1, c = a + nc, d = c + 1; idx.push(a, c, b, b, c, d); }
  const skin = mk(pos, idx);
  // rim and inner skin above the deck: outer top, inner top, inner at deck, (across) inner at deck, inner top, outer top
  pos = []; idx = [];
  for (let i = 0; i <= N; i++) { const x = X(i), w = half(x), wi = Math.max(0.005, w - t), ty = topY(x); pos.push(x, ty, -w, x, ty, -wi, x, h - 0.02, -wi, x, h - 0.02, wi, x, ty, wi, x, ty, w); }
  for (let i = 0; i < N; i++) for (let j = 0; j < 5; j++) { if (j === 2) continue; const a = i * 6 + j, b = a + 1, c = a + 6, d = c + 1; idx.push(a, b, c, b, d, c); }
  const rim = mk(pos, idx);
  // gold band just under the rim, both sides
  pos = []; idx = [];
  for (const sd of [-1, 1]) { const o0 = pos.length / 3; for (let i = 0; i <= N; i++) { const x = X(i), w = half(x) + 0.006, ty = topY(x); pos.push(x, ty - 0.025, sd * w, x, ty - 0.085, sd * w); }
    for (let i = 0; i < N; i++) { const a = o0 + i * 2, b = a + 1, c = a + 2, d = a + 3; if (sd < 0) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c); } }
  const band = mk(pos, idx);
  // deck: plan outline at deck height
  const poly = [];
  for (let i = 0; i <= N; i++) poly.push([X(i), -Math.max(0.005, half(X(i)) - t)]);
  for (let i = N; i >= 0; i--) poly.push([X(i), Math.max(0.005, half(X(i)) - t)]);
  return { skin, rim, band, poly, topY, half };
}
// a round bar from a to b (radius r at a, r * taper at b), any material
function tube(B, mk, a, b, r, col, taper = 0.75, seg = 8) {
  const T = B.T, d = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), len = d.length();
  if (len < 1e-4) return;
  d.divideScalar(len);
  const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d);
  B.pm(mk, B.K.cyl(taper, 1, seg), col, new T.Matrix4().compose(new T.Vector3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), q, new T.Vector3(r, len + r * 0.3, r)));
}
// 龙舟：沿 x，龙头朝 +x；甲板面高 h，可上人（gap = 北侧留口的半宽）
function dragonBoat(B, x, z, o = {}) {
  const K = B.K, T = B.T, h = o.h ?? 0.22, L = o.L ?? 4.4, bw = o.bw ?? 1.1, gap = o.gap ?? 0.9;
  const H = hullGeo(T, L, bw, h, { n: B.low ? 16 : 26 });
  B.at(x, 0, z, 0, () => {
    B.p('lacquer', H.skin, '#8e2a1e', 0, 0, 0, 1, 1, 1, 0, 0, 0, { ao: false });
    B.p('lacquer', H.rim, '#a3271c', 0, 0, 0, 1, 1, 1, 0, 0, 0, { ao: false });
    B.p('gold', H.band, '#d9a83a', 0, 0, 0, 1, 1, 1, 0, 0, 0, { ao: false });
    B.p('wood', prismGeo(T, H.poly, h - 0.08, h), '#c49a68', 0, 0, 0, 1, 1, 1, 0, 0, 0, { ao: false, uvk: 2.5 });
    for (let i = -7; i <= 7; i++) B.p('wood', K.BOX, '#8a6440', i * 0.26, h + 0.003, 0, 0.012, 0.006, 2 * (H.half(i * 0.26) - 0.06), 0, 0, 0, { ao: false });
    // 船舷：南侧整段，北侧（靠码头）中间留口
    const zz = bw / 2 - 0.06;
    goldRail(B, [-L / 2 + 0.7, zz], [L / 2 - 0.7, zz], h);
    B.seg(-L / 2 + 0.7, zz, L / 2 - 0.7, zz, 0.04);
    for (const [a, b] of [[-L / 2 + 0.7, -gap], [gap, L / 2 - 0.7]]) { goldRail(B, [a, -zz], [b, -zz], h); B.seg(a, -zz, b, -zz, 0.04); }
    // dragon head on an S-curved neck rising from the stem; open jaws round a pearl, horns, flame mane, whiskers
    const hx = L / 2, ty = H.topY(hx - 0.1), gd = '#d9a83a', gd2 = '#c9952e', gn = '#2f7d5b', gn2 = '#3f9a72';
    const neck = [[hx - 0.32, ty - 0.12, 0], [hx - 0.08, ty + 0.12, 0], [hx - 0.02, h + 0.62, 0], [hx + 0.14, h + 0.8, 0]];
    for (let i = 0; i < 3; i++) tube(B, 'gold', neck[i], neck[i + 1], 0.13 - i * 0.022, i % 2 ? gd : gd2, 0.86, 10);
    for (let i = 0; i < 4; i++) B.p('gold', K.SPH, '#e9c25a', neck[1][0] + 0.04 + i * 0.035, ty + 0.18 + i * 0.12, 0, 0.05, 0.03, 0.08, 0, 0, -0.5);
    B.p('gold', K.SPH, gd, hx + 0.25, h + 0.88, 0, 0.27, 0.19, 0.21, 0, 0, -0.12);
    B.p('gold', K.SPH, gd2, hx + 0.48, h + 0.86, 0, 0.19, 0.085, 0.15, 0, 0, -0.08);
    B.p('lacquer', K.SPH, '#b8322a', hx + 0.44, h + 0.79, 0, 0.13, 0.05, 0.11);
    B.p('gold', K.SPH, gd2, hx + 0.41, h + 0.72, 0, 0.17, 0.045, 0.12, 0, 0, -0.32);
    B.p('gold', K.SPH, '#fbf3d6', hx + 0.62, h + 0.78, 0, 0.055, 0.055, 0.055);
    for (const sz of [-1, 1]) {
      B.p('matte', K.SPH, '#f7f1e3', hx + 0.36, h + 0.97, sz * 0.12, 0.05, 0.045, 0.04);
      B.p('matte', K.SPH, '#1f1a14', hx + 0.39, h + 0.975, sz * 0.145, 0.026, 0.026, 0.02);
      B.p('lacquer', K.BOX, '#b8322a', hx + 0.36, h + 1.03, sz * 0.12, 0.12, 0.025, 0.06, 0, sz * 0.2, -0.25);
      tube(B, 'gold', [hx + 0.2, h + 1.02, sz * 0.08], [hx - 0.06, h + 1.24, sz * 0.15], 0.028, '#e9b43c', 0.45, 6);
      tube(B, 'gold', [hx + 0.02, h + 1.15, sz * 0.12], [hx + 0.03, h + 1.27, sz * 0.2], 0.016, '#e9b43c', 0.4, 6);
      B.beam('gold', [hx + 0.58, h + 0.84, sz * 0.08], [hx + 0.8, h + 0.76, sz * 0.27], 0.013, '#e9b43c');
      B.beam('gold', [hx + 0.8, h + 0.76, sz * 0.27], [hx + 0.86, h + 0.66, sz * 0.36], 0.011, '#e9b43c');
    }
    for (let i = 0; i < 5; i++) {
      const px = hx + 0.12 - i * 0.12, py = h + 1.02 - i * 0.1;
      B.p('matte', K.cone(6), i % 2 ? gn : gn2, px, py, 0, 0.05, 0.3 - i * 0.03, 0.03, 0, 0, 0.95 + i * 0.06);
    }
    B.p('matte', K.cone(6), gn, hx + 0.36, h + 0.63, 0, 0.04, 0.16, 0.03, 0, 0, Math.PI - 0.3);
    // tail: curls up from the stern into a fan of flames
    const tx = -L / 2, tt = H.topY(tx + 0.1);
    const tail = [[tx + 0.3, tt - 0.1, 0], [tx + 0.02, tt + 0.12, 0], [tx - 0.1, h + 0.72, 0], [tx - 0.04, h + 0.98, 0], [tx + 0.1, h + 1.06, 0]];
    for (let i = 0; i < 4; i++) tube(B, 'gold', tail[i], tail[i + 1], 0.11 - i * 0.022, i % 2 ? gd : gd2, 0.8, 8);
    for (let i = 0; i < 3; i++) B.p('matte', K.cone(6), i % 2 ? gn2 : gn, tx + 0.12 + i * 0.02, h + 1.1, (i - 1) * 0.07, 0.05, 0.34, 0.03, (i - 1) * 0.5, 0, 0.55 + i * 0.15);
    // 船篷：靠船尾
    const c0 = -L / 2 + 0.75, c1 = c0 + 1.0, cz = bw / 2 - 0.14;
    for (const px of [c0, c1]) for (const sz of [-1, 1]) { B.p('lacquer', K.COL, '#a3271c', px, h + 0.45, sz * cz, 0.035, 0.9, 0.035); B.circ(px, sz * cz, 0.035); }
    B.p('paint', K.BOX, '#ffffff', (c0 + c1) / 2, h + 0.88, 0, c1 - c0 + 0.08, 0.07, cz * 2 + 0.08, 0, 0, 0, { uvf: FLAT.red });
    B.at((c0 + c1) / 2, h + 0.92, 0, 0, () => roof(B, { type: 'juanpeng', W: c1 - c0 + 0.16, D: cz * 2 + 0.5, H: 0.26, color: o.cap || Y.yellow, ext: 0.1, ov: 0.18 }));
    B.p('cloth', K.BOX, '#e9c45a', c0 - 0.02, h + 0.5, 0, 0.02, 0.7, cz * 2 - 0.06);
    for (const sz of [-1, 1]) hangLamp(B, c1 + 0.04, h + 0.62, sz * cz, 0.7);
    // 旗
    for (const [fx, fz] of [[L / 2 - 0.75, bw / 2 - 0.12], [-L / 2 + 0.45, -bw / 2 + 0.12]]) {
      B.p('wood', K.cyl(1, 1, 6), '#5a3524', fx, h + 0.75, fz, 0.022, 1.5, 0.022);
      B.p('cloth', K.BOX, '#e9b43c', fx + 0.2, h + 1.32, fz, 0.38, 0.28, 0.012);
      B.p('cloth', K.BOX, '#b8322a', fx + 0.2, h + 1.17, fz, 0.4, 0.04, 0.014);
    }
    B.block(L / 2 - 0.65, -bw / 2, L / 2 + 0.3, bw / 2);
    B.block(-L / 2 - 0.2, -bw / 2, -L / 2 + 0.65, bw / 2);
    B.carveRect(-L / 2 + 0.6, -bw / 2 + 0.06, L / 2 - 0.6, bw / 2 - 0.06);
    B.raise(-L / 2 + 0.5, -bw / 2, L / 2 - 0.5, bw / 2, h);
  });
}
// a small rowboat moored by a pier: plank hull with a dark rubbing strake, floorboards, two thwarts, a pair of
// oars shipped along the thwarts, thole pins, a coil of rope in the bow and a line to the post. Built in its own
// group so it can rock on the water. (x, z): middle of the boat; ry: heading of the bow (as B.at); y: its waterline
// datum (the floorboards' top); o.post: [x, y, z] in world space where the line is tied
function rowBoat(B, x, z, ry, o = {}) {
  const K = B.K, T = B.T, L = o.L ?? 1.9, bw = o.bw ?? 0.64, y0 = o.y ?? -0.03, name = o.name || 'rowboat';
  const H = hullGeo(T, L, bw, 0, { n: B.low ? 12 : 18, taper: 0.62, rise: 0.1, mid: 0.3, dk: 0.6, top: 0.13, t: 0.035 });
  let bow = null;
  B.group(name, () => {
    B.at(x, y0, z, ry, () => {
      B.p('wood', H.skin, '#7b5a3c', 0, 0, 0, 1, 1, 1, 0, 0, 0, { ao: false });
      B.p('wood', H.rim, '#9a7652', 0, 0, 0, 1, 1, 1, 0, 0, 0, { ao: false });
      B.p('wood', H.band, '#4f3a28', 0, 0, 0, 1, 1, 1, 0, 0, 0, { ao: false });
      B.p('wood', prismGeo(T, H.poly, -0.06, 0), '#a98761', 0, 0, 0, 1, 1, 1, 0, 0, 0, { ao: false, uvk: 2.5 });
      for (const zz of [-0.16, -0.08, 0, 0.08, 0.16]) B.p('wood', K.BOX, '#6e5034', 0, 0.002, zz, 1.0, 0.004, 0.008, 0, 0, 0, { ao: false });
      for (const xi of [-0.42, 0.3]) {
        const w = 2 * (H.half(xi) - 0.03);
        B.p('wood', K.BOX, '#b08b63', xi, 0.08, 0, 0.13, 0.025, w);
        for (const sz of [-1, 1]) B.p('wood', K.BOX, '#7b5a3c', xi, 0.04, sz * (w / 2 - 0.02), 0.06, 0.08, 0.03);
      }
      for (const sz of [-1, 1]) {
        const zz = sz * (H.half(0.02) - 0.02);
        B.p('bronze', K.cyl(1, 1, 6), '#3a3330', 0.02, H.topY(0.02) + 0.03, zz, 0.011, 0.06, 0.011);
        // oar: shaft along the thwarts, blade toward the stern
        tube(B, 'wood', [0.68, 0.11, sz * 0.12], [-0.6, 0.1, sz * 0.1], 0.013, '#a07c55', 1, 6);
        B.p('wood', K.BOX, '#9c7a55', -0.72, 0.1, sz * 0.1, 0.27, 0.012, 0.075, 0, sz * 0.04, 0);
        B.p('wood', K.cyl(1, 1, 6), '#6e5034', 0.72, 0.112, sz * 0.122, 0.016, 0.08, 0.016, 0, 0, Math.PI / 2);
      }
      const bx = L / 2 - 0.3;
      for (let i = 0; i < 3; i++) B.p('cloth', K.ring(0.2, 16), i % 2 ? '#c8b287' : '#b8a27a', bx, 0.012 + i * 0.018, 0, 0.075 - i * 0.01, 0.075 - i * 0.01, 0.075 - i * 0.01, Math.PI / 2, 0, 0, { ao: false });
      B.p('bronze', K.ring(0.25, 12), '#3a3330', L / 2 - 0.13, H.topY(L / 2 - 0.13) - 0.01, 0, 0.022, 0.022, 0.022, 0, 0, 0);
      bow = B.w(L / 2 - 0.13, 0, H.topY(L / 2 - 0.13) - 0.02);
    });
    if (o.post && bow) { // the mooring line, sagging a little
      const a = [bow[0], bow[2], bow[1]], b = o.post, m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 0.05, (a[2] + b[2]) / 2];
      tube(B, 'cloth', a, m, 0.008, '#b8a27a', 1, 5); tube(B, 'cloth', m, b, 0.008, '#b8a27a', 1, 5);
      B.p('cloth', K.ring(0.35, 10), '#b8a27a', b[0], b[1], b[2], 0.05, 0.05, 0.03, Math.PI / 2, 0, 0, { ao: false });
    }
  });
  if (B.ctx.reduceMotion) return;
  // rock gently: a slow roll about the keel, a little pitch, a small bob, all round the middle of the boat
  // (the group holds world-space parts, so it turns by Ry(ry) * local roll and pitch * Ry(-ry) about the boat's middle)
  let hold = null;
  const P = new T.Vector3(x, y0, z), R = new T.Vector3(), eu = new T.Euler(), ql = new T.Quaternion(), Q = new T.Quaternion();
  const qy = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), ry), qyi = qy.clone().invert();
  B.onUpdate(t => {
    if (!hold) { hold = B.root.getObjectByName(name); if (!hold) return; }
    ql.setFromEuler(eu.set(Math.sin(t * 0.83) * 0.03, 0, Math.sin(t * 1.1 + 0.7) * 0.016));
    Q.copy(qy).multiply(ql).multiply(qyi);
    hold.quaternion.copy(Q);
    R.copy(P).applyQuaternion(Q);
    hold.position.set(P.x - R.x, P.y - R.y + Math.sin(t * 1.4) * 0.012, P.z - R.z);
  });
}
// the envoys' gifts just landed on a pier: a slatted crate with a red lacquered, brass-cornered chest on it, an
// iron-bound sea chest beside it and a rolled foreign carpet. (x, z): middle of the pile; y: the pier top
function giftPile(B, x, y, z, ry = 0) {
  const K = B.K;
  B.at(x, y, z, ry, () => {
    B.p('wood', K.BOX, '#b9976a', 0, 0.2, 0, 0.52, 0.4, 0.42);
    for (const yy of [0.07, 0.2, 0.33]) for (const sx of [-1, 1]) B.p('wood', K.BOX, '#8f6f48', sx * 0.262, yy, 0, 0.006, 0.012, 0.43);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.p('wood', K.BOX, '#9c7a50', sx * 0.245, 0.2, sz * 0.195, 0.036, 0.405, 0.036);
    B.p('cloth', K.BOX, '#c9b58c', 0.07, 0.2, 0, 0.026, 0.41, 0.43);
    B.at(-0.02, 0.4, 0.01, 0.2, () => { // red lacquered chest with a domed lid
      B.p('lacquer', K.BOX, '#7c2620', 0, 0.11, 0, 0.44, 0.22, 0.3);
      B.p('lacquer', K.cyl(1, 1, 16), '#8a2c24', 0, 0.22, 0, 0.06, 0.44, 0.15, 0, 0, Math.PI / 2);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) { B.p('gold', K.BOX, '#c9952e', sx * 0.205, 0.11, sz * 0.135, 0.04, 0.226, 0.04); B.p('gold', K.BOX, '#c9952e', sx * 0.205, 0.006, sz * 0.135, 0.045, 0.014, 0.045); }
      for (const sx of [-0.12, 0.12]) B.p('gold', K.cyl(1, 1, 16), '#d9a83a', sx, 0.222, 0, 0.066, 0.025, 0.156, 0, 0, Math.PI / 2);
      B.p('gold', K.BOX, '#d9a83a', 0, 0.18, 0.152, 0.06, 0.07, 0.008);
      B.p('bronze', K.BOX, '#2b2622', 0, 0.172, 0.157, 0.014, 0.022, 0.004);
    });
    B.at(0, 0, 0.66, 0, () => { // iron-bound sea chest, the lock toward the walkway
      B.p('wood', K.BOX, '#4b3122', 0, 0.15, 0, 0.36, 0.3, 0.56);
      B.p('wood', K.BOX, '#563a28', 0, 0.315, 0, 0.37, 0.04, 0.57);
      for (const zz of [-0.2, 0, 0.2]) B.p('bronze', K.BOX, '#2e2b29', 0, 0.168, zz, 0.372, 0.345, 0.026);
      B.p('gold', K.BOX, '#c9952e', -0.184, 0.24, 0.1, 0.008, 0.06, 0.05);
      for (const sz of [-1, 1]) B.p('bronze', K.ring(0.18, 12), '#2e2b29', 0, 0.2, sz * 0.29, 0.04, 0.04, 0.04);
    });
    // rolled carpet: red with a dark spiral end and gold bands
    B.p('cloth', K.cyl(1, 1, 14), '#8e2b2b', -0.02, 0.085, -0.5, 0.085, 0.62, 0.085, 0, 0, Math.PI / 2);
    for (const sx of [-1, 1]) {
      B.p('cloth', K.cyl(1, 1, 14), '#d9b45a', -0.02 + sx * 0.25, 0.085, -0.5, 0.088, 0.04, 0.088, 0, 0, Math.PI / 2);
      B.p('cloth', K.cyl(1, 1, 14), '#4a1a1c', -0.02 + sx * 0.311, 0.085, -0.5, 0.08, 0.004, 0.08, 0, 0, Math.PI / 2);
    }
    B.block(-0.3, -0.62, 0.3, 0.96);
  });
}
// a brass telescope on a wooden tripod (an envoy's gift), pointed out over the water. yaw: where it points
function telescope(B, x, y, z, yaw = 0, s = 1) {
  const K = B.K, A = [0, 0.92 * s, 0];
  B.at(x, y, z, 0, () => {
    for (let i = 0; i < 3; i++) {
      const a = yaw + Math.PI + (i - 1) * 2.0944, f = [Math.sin(a) * 0.3 * s, 0, Math.cos(a) * 0.3 * s];
      tube(B, 'wood', f, A, 0.017 * s, '#5a3a26', 0.7, 6);
      B.p('gold', K.cyl(1, 1, 8), '#a87c34', f[0], 0.02 * s, f[2], 0.021 * s, 0.04 * s, 0.021 * s);
    }
    B.p('gold', K.SPH, '#b98d3e', A[0], A[1], A[2], 0.042 * s, 0.036 * s, 0.042 * s);
    const pt = 0.2, d = [Math.sin(yaw) * Math.cos(pt), Math.sin(pt), Math.cos(yaw) * Math.cos(pt)];
    const at = k => [A[0] + d[0] * k * s, A[1] + 0.045 * s + d[1] * k * s, A[2] + d[2] * k * s];
    tube(B, 'gold', at(-0.5), at(-0.44), 0.018 * s, '#8a6a32', 1, 10);
    tube(B, 'gold', at(-0.44), at(-0.1), 0.026 * s, '#c79a46', 1, 12);
    tube(B, 'gold', at(-0.1), at(0.3), 0.037 * s, '#b98d3e', 1, 12);
    tube(B, 'gold', at(0.3), at(0.56), 0.05 * s, '#c79a46', 1, 12);
    for (const [k, r] of [[-0.1, 0.044], [0.3, 0.058], [0.55, 0.056]]) tube(B, 'gold', at(k - 0.012), at(k + 0.012), r * s, '#8a6a32', 1, 12);
    tube(B, 'matte', at(0.562), at(0.566), 0.044 * s, '#1c2833', 1, 12);
    B.p('gold', K.BOX, '#8a6a32', A[0], A[1] + 0.025 * s, A[2], 0.03 * s, 0.05 * s, 0.03 * s);
    B.circ(0, 0, 0.34 * s);
  });
}
// 石舫：白石船身 + 舱房（卷棚顶）；沿 x，船头朝 +x
function stoneBoat(B, x, z, o = {}) {
  const K = B.K, T = B.T, L = o.L ?? 3.6, bw = o.bw ?? 1.2, h = 0.42;
  const hull = [[-L / 2, -bw / 2], [L / 2 - 0.8, -bw / 2], [L / 2, 0], [L / 2 - 0.8, bw / 2], [-L / 2, bw / 2]];
  B.at(x, 0, z, o.ry || 0, () => {
    B.p('marble', prismGeo(T, hull, -0.5, h), '#e2dbcd', 0, 0, 0, 1, 1, 1, 0, 0, 0, { ao: false });
    B.p('marble', prismGeo(T, hull.map(([a, b]) => [a * 1.015, b * 1.08]), h - 0.05, h + 0.03), '#efe9de', 0, 0, 0, 1, 1, 1, 0, 0, 0, { ao: false });
    const c0 = -L / 2 + 0.25, c1 = L / 2 - 1.05, cz = bw / 2 - 0.12, hc = 0.95, nb = 3, bl = (c1 - c0) / nb;
    for (let i = 0; i <= nb; i++) for (const sz of [-1, 1]) B.p('lacquer', K.COL, '#a3271c', c0 + bl * i, h + hc / 2, sz * cz, 0.04, hc, 0.04);
    for (let i = 0; i < nb; i++) for (const sz of [-1, 1]) {
      const cx = c0 + bl * (i + 0.5);
      B.p('marble', K.BOX, '#e6e0d4', cx, h + 0.15, sz * cz, bl - 0.06, 0.3, 0.08);
      B.p('door', K.BOX, '#ffffff', cx, h + 0.3 + 0.27, sz * cz, bl - 0.1, 0.5, 0.03, 0, 0, 0, { uvr: [0.25, 0.2, 0.5, 0.8] });
      B.p('paint', K.BOX, '#ffffff', cx, h + hc - 0.06, sz * cz, bl, 0.1, 0.07, 0, 0, 0, { uvr: i % 2 ? UVR.beamB : UVR.beamA });
    }
    for (const px of [c0, c1]) B.p('door', K.BOX, '#ffffff', px, h + 0.5, 0, 0.03, 0.85, cz * 2 - 0.1, 0, 0, 0, { uvr: [0.25, 0.2, 0.5, 0.8] });
    B.at((c0 + c1) / 2, h + hc + 0.03, 0, 0, () => roof(B, { type: 'xieshan', W: c1 - c0 + 0.5, D: cz * 2 + 0.55, H: 0.5, color: o.cap || Y.green, ov: 0.25 }));
    railing(B, [c1 + 0.1, -bw / 2 + 0.07], [L / 2 - 0.8, -bw / 2 + 0.07], h + 0.03, 0.22);
    railing(B, [c1 + 0.1, bw / 2 - 0.07], [L / 2 - 0.8, bw / 2 - 0.07], h + 0.03, 0.22);
    B.block(-L / 2, -bw / 2, L / 2, bw / 2);
  });
}
// 绣墩（鼓凳）
function stool(B, x, z, s = 1, y = 0, col = '#3f7a9a') {
  const K = B.K;
  B.p('matte', K.cyl(0.82, 0.82, 14), '#f1ede4', x, y + 0.2 * s, z, 0.17 * s, 0.34 * s, 0.17 * s);
  B.p('matte', K.SPH, '#f1ede4', x, y + 0.2 * s, z, 0.19 * s, 0.17 * s, 0.19 * s);
  for (const yy of [0.06, 0.34]) B.p('matte', K.cyl(1, 1, 14), col, x, y + yy * s, z, 0.165 * s, 0.035 * s, 0.165 * s);
  B.p('cloth', K.cyl(1, 1, 14), '#c0473a', x, y + 0.385 * s, z, 0.15 * s, 0.03 * s, 0.15 * s);
}
// 随墙门：墙上开的门洞（两边墙垛 + 门楼小顶 + 两扇开着的门）。局部 x 沿墙，门洞宽 w
function wallGate(B, o = {}) {
  const K = B.K, w = o.w ?? 1.3, h = o.h ?? 1.5, th = o.th ?? 0.34, cap = o.cap || Y.yellow;
  const nm = o.name || 'wallgate';
  B.group(nm + ':body', () => {
    for (const sx of [-1, 1]) {
      B.p('brick', K.BOX, '#9b958c', sx * (w / 2 + 0.22), 0.21, 0, 0.46, 0.42, th + 0.1);
      B.p('wall', K.BOX, o.color || '#b3402f', sx * (w / 2 + 0.22), (h + 0.36) / 2, 0, 0.42, h + 0.36, th + 0.06);
      B.at(sx * (w / 2 - 0.02), 0, -th / 2 + 0.02, sx * 1.4, () => B.p('door', K.BOX, '#ffffff', -sx * w / 4, (h - 0.06) / 2 + 0.04, 0, w / 2 - 0.02, h - 0.06, 0.05, 0, 0, 0, { uvr: UVR.lacq }));
      if (!B.low) B.p('marble', K.BOX, '#d9d1c2', sx * (w / 2 + 0.06), 0.14, th / 2 + 0.12, 0.14, 0.28, 0.3);
    }
    B.p('marble', K.BOX, '#ddd5c6', 0, 0.04, 0, w, 0.08, th + 0.12);
    B.p('paint', K.BOX, '#ffffff', 0, h + 0.07, 0, w + 0.9, 0.14, th + 0.12, 0, 0, 0, { uvr: UVR.beamA });
    B.p('brick', K.BOX, '#8e877d', 0, h + 0.2, 0, w + 1.0, 0.1, th + 0.2);
  }, o.fade !== false);
  B.group(nm + ':roof', () => B.at(0, h + 0.25, 0, 0, () => roof(B, { type: 'xuanshan', W: w + 1.1, D: th + 0.75, H: 0.32, color: cap, ov: 0.2, ext: 0.08, drop: 0.04 })), o.fade !== false);
  for (const sx of [-1, 1]) B.block(sx * (w / 2 + 0.01), -th / 2, sx * (w / 2 + 0.43), th / 2, 0.2);
}
// 陶罐：车床轮廓（圈足、圆鼓的身子、溜肩、短颈、卷边），表面上了一层亮面；lid=true 时口上蒙一块布、颈上扎一圈绳，
// 大一点的罐子肩上贴一张红纸签；不盖布的罐口是黑的
function jar(B, x, z, s = 1, col = '#6e4a34', lid = true, y = 0) {
  const K = B.K, S = (mk, g, c, px, py, pz, sx, sy, sz, rx = 0, ry = 0, rz = 0, o) => B.p(mk, g, c, x + px * s, y + py * s, z + pz * s, sx * s, sy * s, sz * s, rx, ry, rz, o);
  S('lacquer', K.lathe('jarBody', [[0, 0], [0.1, 0], [0.112, 0.012], [0.106, 0.03], [0.15, 0.09], [0.178, 0.18], [0.172, 0.26], [0.142, 0.32], [0.1, 0.356], [0.088, 0.372], [0.088, 0.388], [0.101, 0.396], [0.102, 0.408], [0.084, 0.414], [0.07, 0.41], [0, 0.41]], 22), col, 0, 0, 0, 1, 1, 1);
  if (lid) {
    S('cloth', K.cyl(0.92, 1.12, 14), '#c9b07a', 0, 0.39, 0, 0.108, 0.05, 0.108);
    S('cloth', K.SPH, '#cfb784', 0, 0.412, 0, 0.104, 0.035, 0.104);
    S('cloth', K.ring(0.12, 16), '#7a3a2a', 0, 0.382, 0, 0.112, 0.112, 0.112, Math.PI / 2);
  } else S('matte', K.CIRC, '#1c1410', 0, 0.411, 0, 0.075, 1, 0.075, 0, 0, 0, { ao: false });
  if (!B.low && s >= 0.5) S('matte', K.BOX, '#b8322a', 0, 0.22, 0.176, 0.06, 0.06, 0.006, -0.1, 0, Math.PI / 4);
}
// 竹匾（簸箕）放在矮凳上，晒着药材
function herbTray(B, x, z, s = 1, cols = ['#8a6a3a', '#a07a4a', '#7a8a4a']) {
  const K = B.K, r = rng(Math.round(x * 13 + z * 7) + 3);
  for (const sx of [-1, 1]) B.p('wood', K.BOX, '#6a4e3a', x + sx * 0.18 * s, 0.14 * s, z, 0.05 * s, 0.28 * s, 0.3 * s);
  B.p('wood', K.cyl(1, 0.94, 18), '#c9a86a', x, 0.3 * s, z, 0.34 * s, 0.035 * s, 0.34 * s);
  for (let i = 0; i < 9; i++) { const a = r() * 6.28, d = r() * 0.24 * s; B.p('leaf', K.ICO1, cols[i % cols.length], x + Math.cos(a) * d, 0.33 * s, z + Math.sin(a) * d, 0.06 * s, 0.02 * s, 0.06 * s, 0, 0, 0, { w: 0 }); }
}
// 药碾子：生铁船形碾槽（中段平、两头往上起、槽头一颗圆钮，槽里一道深沟、沟里一点药末）放在矮木座上，
// 碾轮立在沟里，中间穿一根两头有握把的木轴，推着来回碾
function mortar(B, x, z, s = 1, ry = 0) {
  const K = B.K, ir = '#4a4642', ir2 = '#5e5953';
  B.at(x, 0, z, ry, () => {
    const S = (mk, g, c, px, py, pz, sx, sy, sz, rx = 0, ry2 = 0, rz = 0) => B.p(mk, g, c, px * s, py * s, pz * s, sx * s, sy * s, sz * s, rx, ry2, rz);
    S('matte', K.BOX, '#6a4e3a', 0, 0.04, 0, 0.7, 0.08, 0.26);
    S('bronze', K.BOX, ir, 0, 0.14, 0, 0.42, 0.12, 0.16);
    for (const e of [-1, 1]) {
      S('bronze', K.BOX, ir, e * 0.25, 0.17, 0, 0.14, 0.12, 0.15, 0, 0, e * 0.42);
      S('bronze', K.SPH, ir2, e * 0.3, 0.245, 0, 0.034, 0.03, 0.07);
    }
    S('matte', K.BOX, '#1e1a17', 0, 0.2005, 0, 0.36, 0.012, 0.05);
    if (!B.low) for (const [px, c, w] of [[-0.08, '#b59a6a', 0.05], [0.15, '#a88d5c', 0.035]]) S('matte', K.SPH, c, px, 0.203, 0, w, 0.008, 0.022);
    // 碾轮、轮心、穿心木轴和两头握把
    S('bronze', K.cyl(1, 1, 20), ir2, 0.07, 0.26, 0, 0.1, 0.03, 0.1, Math.PI / 2, 0, 0);
    S('bronze', K.cyl(1, 1, 10), ir, 0.07, 0.26, 0, 0.032, 0.06, 0.032, Math.PI / 2, 0, 0);
    S('wood', K.cyl(1, 1, 8), '#7a5c44', 0.07, 0.26, 0, 0.014, 0.46, 0.014, Math.PI / 2, 0, 0);
    for (const e of [-1, 1]) S('wood', K.cyl(1, 1, 8), '#5a4232', 0.07, 0.26, e * 0.2, 0.022, 0.08, 0.022, Math.PI / 2, 0, 0);
  });
  B.circ(x, z, 0.3 * s);
}
// 晾衣架：两根杆 + 横竿 + 几块布
function laundry(B, x, z, L = 2.0, ry = 0, cols = ['#e8e2d2', '#c9d6dc', '#e6d2c0']) {
  const K = B.K;
  B.at(x, 0, z, ry, () => {
    for (const sx of [-1, 1]) { B.p('wood', K.cyl(1, 1, 6), '#6a4e3a', sx * L / 2, 0.75, 0, 0.03, 1.5, 0.03); B.circ(sx * L / 2, 0, 0.03); }
    B.p('wood', K.cyl(1, 1, 6), '#7a5a42', 0, 1.46, 0, 0.018, L + 0.1, 0.018, 0, 0, Math.PI / 2);
    for (let i = 0; i < 3; i++) B.p('cloth', K.BOX, cols[i % cols.length], -L / 2 + 0.35 + i * (L - 0.7) / 2, 1.18, 0, 0.42, 0.55, 0.012, 0, 0, (i - 1) * 0.03);
  });
}
// 独轮车（鸡公车）：一只带轮条的大木轮在车身正中，上面罩着轮罩；两根长车把往后伸、后面两条支腿着地；
// 轮子两边各一块载货板，各压一只扎了口的麻袋（药材）
function cart(B, x, z, ry = 0) {
  const K = B.K, w = '#7a5a42', w2 = '#5e4432', R = 0.26, CY = 0.27, WZ = 0.05, PIT = 0.118;
  B.at(x, 0, z, ry, () => {
    // 轮圈、轮心、8 根轮条（轮子在 yz 平面里，轴朝 x）
    B.p('matte', K.ring(0.13, 24), w2, 0, CY, WZ, R, R, R, 0, Math.PI / 2, 0);
    B.p('matte', K.cyl(1, 1, 10), w2, 0, CY, WZ, 0.05, 0.1, 0.05, 0, 0, Math.PI / 2);
    for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; B.p('matte', K.BOX, w, 0, CY + Math.sin(a) * R / 2, WZ + Math.cos(a) * R / 2, 0.02, R, 0.02, Math.PI / 2 - a, 0, 0); }
    // 两根车把（前低后高）、三道横撑、后面两条支腿
    const rail = zz => 0.36 + (0.45 - zz) / 1.35 * 0.16;
    for (const sx of [-1, 1]) {
      B.beam('matte', [sx * 0.21, rail(0.45), 0.45], [sx * 0.21, rail(-0.9), -0.9], 0.045, w, 0.032);
      B.beam('matte', [sx * 0.21, rail(-0.5), -0.5], [sx * 0.23, 0.0, -0.54], 0.035, w2, 0.03);
    }
    for (const zz of [0.4, -0.3, -0.62]) B.p('matte', K.BOX, w2, 0, rail(zz) + 0.01, zz, 0.46, 0.035, 0.04, PIT, 0, 0);
    // 轮罩：两块侧板 + 顶上一条脊
    for (const sx of [-1, 1]) B.p('matte', K.BOX, w, sx * 0.055, 0.49, WZ, 0.015, 0.13, 0.58, PIT, 0, 0);
    B.p('matte', K.BOX, w2, 0, 0.56, WZ, 0.13, 0.03, 0.58, PIT, 0, 0);
    // 载货板 + 麻袋（扎口朝后）
    for (const [sx, c] of [[-1, '#bfa77c'], [1, '#a8916a']]) {
      B.p('matte', K.BOX, w, sx * 0.19, rail(0.025) + 0.025, 0.025, 0.2, 0.025, 0.66, PIT, 0, 0);
      B.p('cloth', K.SPH, c, sx * 0.19, rail(0.025) + 0.15, 0.04, 0.11, 0.12, 0.22, PIT, 0, 0);
      if (!B.low) {
        B.p('cloth', K.cone(8), c, sx * 0.19, rail(-0.22) + 0.17, -0.22, 0.045, 0.08, 0.045, -Math.PI / 2 + PIT, 0, 0);
        B.p('cloth', K.ring(0.25, 10), '#7a5a3a', sx * 0.19, rail(-0.17) + 0.165, -0.17, 0.045, 0.045, 0.045, PIT, 0, 0);
      }
    }
  });
  for (const lz of [0.15, -0.55]) B.circ(x + lz * Math.sin(ry), z + lz * Math.cos(ry), 0.34);
}
// Drying silks: two forked posts on stone feet carry a bamboo pole; each sheet hangs over the pole
// (a longer front fall and a shorter back fall) and stirs in the wind from the hem up
function dryLine(B, x, z, L = 2.4, ry = 0, cols = ['#f3d9df', '#cfe3dc', '#f4ead2', '#d6dff0']) {
  const K = B.K, r = rng(Math.round(x * 11 + z * 5) + 7), H = 1.42;
  B.at(x, 0, z, ry, () => {
    for (const sx of [-1, 1]) {
      B.p('stone', K.cyl(0.85, 1, 8), '#9a9488', sx * L / 2, 0.06, 0, 0.1, 0.12, 0.1);
      B.p('wood', K.cyl(0.85, 1, 7), '#6a4e3a', sx * L / 2, H / 2 + 0.06, 0, 0.032, H, 0.032);
      for (const sz of [-1, 1]) B.beam('wood', [sx * L / 2, H - 0.02, 0], [sx * L / 2, H + 0.16, sz * 0.07], 0.022, '#5c4331');
      B.circ(sx * L / 2, 0, 0.06);
    }
    B.p('wood', K.cyl(1, 1, 8), '#b89a5c', 0, H + 0.1, 0, 0.02, L + 0.2, 0.02, 0, 0, Math.PI / 2);
    if (!B.low) for (let i = -2; i <= 2; i++) B.p('wood', K.cyl(1, 1, 8), '#9c7f48', i * L / 5.3, H + 0.1, 0, 0.023, 0.014, 0.023, 0, 0, Math.PI / 2);
    const n = cols.length, w = (L - 0.36) / n;
    for (let i = 0; i < n; i++) {
      const cx = -L / 2 + 0.18 + w * (i + 0.5), hw = w * (0.84 + r() * 0.08), h1 = 0.8 + r() * 0.16, h2 = h1 * (0.5 + r() * 0.2), c = cols[i];
      B.p('drape', K.cyl(1, 1, 10), c, cx, H + 0.1, 0, 0.03, hw, 0.03, 0, 0, Math.PI / 2, { cs: false });
      B.p('drape', K.CLOTH, c, cx, H + 0.1 - h1 / 2, 0.026, hw, h1, 1, 0, 0, 0, { w: 0.9, wy: -1, vy: [0.8, 1] });
      B.p('drape', K.CLOTH, c, cx + 0.01, H + 0.1 - h2 / 2, -0.026, hw * 0.98, h2, 1, 0, Math.PI, 0, { w: 0.7, wy: -1, vy: [0.72, 0.95] });
      if (!B.low) B.p('drape', K.BOX, `#${new B.T.Color(c).multiplyScalar(0.55).getHexString()}`, cx, H + 0.1 - h1 + 0.05, 0.03, hw * 0.98, 0.04, 0.004, 0, 0, 0, { w: 0.9 });
    }
  });
}
// Wash corner: a hooped wooden tub of water with a washboard leaning in it, a bucket and a low stool
// (plain matte wood: the grain texture reads as tree bark at this size; hollow turned bodies so the water shows)
const TUB = [[0, 0], [0.88, 0], [0.92, 0.04], [1, 0.97], [1, 1], [0.93, 1], [0.9, 0.82], [0, 0.82]];
function washTub(B, x, z, ry = 0) {
  const K = B.K, wd = '#a8835a', tub = K.lathe('washTub', TUB, 22);
  B.at(x, 0, z, ry, () => {
    B.p('matte', tub, wd, 0, 0, 0, 0.29, 0.2, 0.29);
    for (const y of [0.04, 0.15]) B.p('bronze', K.cyl(1, 1, 20), '#3d3a35', 0, y, 0, 0.262 + y * 0.18, 0.018, 0.262 + y * 0.18);
    B.p('matte', K.CIRC, '#8fb0b4', 0, 0.168, 0, 0.262, 1, 0.262, 0, 0, 0, { ao: false });
    if (!B.low) for (let i = 0; i < 4; i++) B.p('matte', K.SPH, '#f6f7f3', -0.1 + i * 0.065, 0.172, 0.06 - (i % 2) * 0.09, 0.045, 0.012, 0.035);
    B.p('matte', K.BOX, '#c9a878', 0.05, 0.22, -0.15, 0.18, 0.28, 0.02, -0.3, 0, 0);
    if (!B.low) for (let k = 0; k < 5; k++) B.p('matte', K.BOX, '#ae8d60', 0.05, 0.13 + k * 0.04, -0.15 + 0.012 + k * 0.012, 0.15, 0.01, 0.01, -0.3, 0, 0);
    B.p('matte', tub, wd, 0.45, 0, 0.12, 0.11, 0.27, 0.11);
    for (const y of [0.06, 0.2]) B.p('bronze', K.cyl(1, 1, 14), '#3b3833', 0.45, y, 0.12, 0.1 + y * 0.05, 0.016, 0.1 + y * 0.05);
    B.p('matte', K.CIRC, '#8fb0b4', 0.45, 0.224, 0.12, 0.099, 1, 0.099, 0, 0, 0, { ao: false });
    B.p('matte', K.BOX, wd, -0.44, 0.15, 0.12, 0.26, 0.035, 0.15);
    for (const sx of [-1, 1]) B.p('matte', K.BOX, '#8f6c48', -0.44 + sx * 0.1, 0.067, 0.12, 0.03, 0.134, 0.13);
    B.circ(0, 0, 0.29); B.circ(0.45, 0.12, 0.11); B.circ(-0.44, 0.12, 0.14);
  });
}
// Kitchen prep table: a plank top on splayed legs; a stack of bamboo steamers letting off steam,
// a round chopping block with a cleaver, two napa cabbages and a stack of blue-and-white bowls
function prepTable(B, x, z, ry = 0) {
  const K = B.K, low = B.low, TY = 0.52, SX = 0.25;
  B.at(x, 0, z, ry, () => {
    B.p('wood', K.BOX, '#8a6446', 0, TY - 0.025, 0, 1.02, 0.05, 0.52);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.p('wood', K.BOX, '#6a4a34', sx * 0.42, (TY - 0.05) / 2, sz * 0.18, 0.05, TY - 0.04, 0.05, sz * 0.07, 0, -sx * 0.07);
    for (const sz of [-1, 1]) B.p('wood', K.BOX, '#6a4a34', 0, 0.12, sz * 0.19, 0.86, 0.035, 0.03);
    for (let i = 0; i < 3; i++) {
      const y = TY + 0.036 + i * 0.072;
      B.p('wood', K.cyl(1, 1, 18), '#cfae70', SX, y, 0, 0.16, 0.07, 0.16);
      if (!low) B.p('wood', K.cyl(1, 1, 18), '#a8864c', SX, y + 0.03, 0, 0.164, 0.012, 0.164);
    }
    B.p('wood', K.SPH, '#c9a868', SX, TY + 0.214, 0, 0.158, 0.06, 0.158);
    B.p('wood', K.cyl(1, 1, 8), '#8a6a3a', SX, TY + 0.275, 0, 0.03, 0.02, 0.03);
    B.p('wood', K.cyl(1, 1, 16), '#b98f5e', -0.17, TY + 0.028, 0.05, 0.14, 0.056, 0.14);
    if (!low) B.p('wood', K.CIRC, '#cfa878', -0.17, TY + 0.0565, 0.05, 0.13, 1, 0.13, 0, 0, 0, { ao: false });
    B.p('bronze', K.BOX, '#a3a7ad', -0.16, TY + 0.062, 0.06, 0.13, 0.006, 0.075, 0, 0.5, 0);
    B.beam('wood', [-0.1, TY + 0.062, 0.025], [0.0, TY + 0.062, -0.03], 0.022, '#3a2a20');
    for (const [cx, cz, a] of [[-0.4, -0.13, 0.35], [-0.27, -0.17, -0.45]]) B.at(cx, TY + 0.065, cz, a, () => {
      B.p('matte', K.SPH, '#eef0d6', 0, 0, -0.035, 0.065, 0.062, 0.1);
      B.p('matte', K.SPH, '#9cc46c', 0, 0.006, 0.05, 0.07, 0.064, 0.07);
      if (!low) B.p('matte', K.SPH, '#7aa84e', 0, 0.02, 0.085, 0.05, 0.05, 0.04);
    });
    for (let i = 0; i < 3; i++) {
      B.p('matte', K.cyl(1, 0.62, 14), '#f4f1ea', -0.02, TY + 0.02 + i * 0.022, -0.15, 0.075, 0.034, 0.075);
      if (!low) B.p('matte', K.cyl(1, 1, 14), '#3d5f9a', -0.02, TY + 0.034 + i * 0.022, -0.15, 0.076, 0.006, 0.076);
    }
    B.block(-0.51, -0.26, 0.51, 0.26);
    if (!low) { const [wx, wz] = B.w(SX, 0); incense(B, wx, TY + 0.3, wz, { n: 12, life: 2.2, color: '#ffffff', night: '#2f3450', rise: 0.42, drift: 0.03, s0: 0.1, s1: 0.5, alpha: 0.38 }); }
  });
}
// Firewood stack (split logs in three courses, cut ends showing) for kitchens and outbuildings
function woodpile(B, x, z, L = 1.3, ry = 0) {
  const K = B.K, r = rng(Math.round(x * 7 + z * 13) + 3);
  B.at(x, 0, z, ry, () => {
    for (let k = 0; k < 3; k++) for (let i = 0; i < 4 - k; i++) {
      const xx = (i - (3 - k) / 2) * 0.15, yy = 0.07 + k * 0.125, len = L * (0.9 + r() * 0.12), oz = (r() - 0.5) * 0.08;
      B.p('bark', K.cyl(1, 1, 7), r() < 0.5 ? '#5a4636' : '#6a5242', xx, yy, oz, 0.07, len, 0.07, Math.PI / 2, 0, 0);
      B.p('wood', K.CIRC, r() < 0.5 ? '#b8986c' : '#a88a60', xx, yy, oz + len / 2 + 0.002, 0.062, 1, 0.062, Math.PI / 2, 0, 0, { ao: false });
    }
    B.block(-0.32, -L / 2, 0.32, L / 2, 0.12);
  });
}
// Chopping stump with an axe bitten into its top
function stump(B, x, z) {
  const K = B.K;
  B.p('bark', K.cyl(1, 1.1, 10), '#5e4a3a', x, 0.15, z, 0.17, 0.3, 0.17);
  B.p('wood', K.CIRC, '#b39268', x, 0.302, z, 0.158, 1, 0.158, 0, 0, 0, { ao: false });
  B.p('bronze', K.BOX, '#6a6c70', x + 0.02, 0.325, z + 0.01, 0.11, 0.07, 0.014, 0, 0.35, -0.35);
  B.beam('wood', [x + 0.06, 0.34, z - 0.01], [x + 0.36, 0.5, z - 0.12], 0.024, '#7a5a3a');
  B.circ(x, z, 0.18);
}
// Bonsai stand: a low red-lacquered bench with three blue-and-white trays, each holding a gnarled little pine
// (two or three flat foliage pads) and a scholar's stone
function bonsaiStand(B, x, z, ry = 0) {
  const K = B.K, r = rng(Math.round(x * 3 + z * 17) + 11);
  B.at(x, 0, z, ry, () => {
    B.p('lacquer', K.BOX, '#7a2a20', 0, 0.34, 0, 1.34, 0.05, 0.36);
    for (const sx of [-1, 1]) {
      B.p('lacquer', K.BOX, '#6a2219', sx * 0.6, 0.165, 0, 0.06, 0.31, 0.3);
      B.p('lacquer', K.BOX, '#6a2219', sx * 0.6, 0.02, 0, 0.1, 0.04, 0.34);
    }
    for (let i = 0; i < 3; i++) {
      const px = (i - 1) * 0.43, lean = (r() - 0.5) * 0.5;
      B.p('matte', K.BOX, '#f1ede4', px, 0.4, 0, 0.3, 0.07, 0.19);
      B.p('matte', K.BOX, '#3d5f9a', px, 0.398, 0, 0.304, 0.022, 0.194);
      B.p('matte', K.BOX, '#4e4034', px, 0.437, 0, 0.27, 0.01, 0.16);
      const tx = px + lean * 0.12, ty = 0.62 + r() * 0.06;
      B.beam('bark', [px - 0.04, 0.44, 0], [px + lean * 0.06, 0.53, 0.01], 0.026, '#5a4636');
      B.beam('bark', [px + lean * 0.06, 0.53, 0.01], [tx, ty, -0.01], 0.02, '#5a4636');
      for (const [dx, dy, sc] of [[0, 0.02, 1], [-0.08, -0.05, 0.75], [0.09, -0.07, 0.7]]) B.p('leaf', K.ICO1, '#4f7a3e', tx + dx, ty + dy, (r() - 0.5) * 0.04, 0.09 * sc, 0.035 * sc, 0.07 * sc, 0, r() * 3, 0, { w: 0 });
      B.p('stone', K.ICO1, '#8f8b80', px + 0.09, 0.47, 0.03, 0.035, 0.05, 0.03, r(), r() * 3, r());
    }
    B.block(-0.68, -0.18, 0.68, 0.18);
  });
}
// Selection-day registrar's desk: red felt cover, a lacquer tray of green-headed name tablets (one per candidate),
// an open register written in columns with a brush laid across it, and a plain stool behind for the eunuch who keeps the roll
function registrar(B, x, z, ry = 0) {
  const K = B.K, low = B.low, r = rng(Math.round(x * 7 + z * 13) + 5), W = 1.3, TY = 0.525;
  desk(B, x, z, W, ry, { cloth: '#9e2b23', books: false });
  B.at(x, 0, z, ry, () => {
    B.p('cloth', K.BOX, '#a8322a', 0, TY + 0.003, 0, W + 0.02, 0.006, 0.56, 0, 0, 0, { ao: false });
    // tray of tablets: ivory-coloured slips, the top end of each painted green
    B.p('lacquer', K.BOX, '#5e1712', 0.36, TY + 0.012, -0.02, 0.46, 0.012, 0.32);
    B.p('lacquer', K.BOX, '#7e1d17', 0.36, TY + 0.02, -0.02, 0.43, 0.02, 0.29);
    const nT = low ? 5 : 6;
    for (let row = 0; row < 2; row++) for (let i = 0; i < nT; i++) {
      const tx = 0.18 + i * (0.36 / (nT - 1)), tz = -0.085 + row * 0.13, a = (r() - 0.5) * 0.12;
      B.p('wood', K.BOX, '#ece2c8', tx, TY + 0.036, tz, 0.046, 0.012, 0.115, 0, a, 0);
      B.p('lacquer', K.BOX, '#3f8a5a', tx, TY + 0.037, tz - 0.042, 0.048, 0.013, 0.032, 0, a, 0);
      if (!low) B.p('matte', K.BOX, '#2a2622', tx, TY + 0.043, tz + 0.012, 0.006, 0.002, 0.05, 0, a, 0, { ao: false });
    }
    // open register (behind the ink stone): dark blue cover, two pages rising from the spine, columns of writing
    const RX = -0.2, RZ = -0.09;
    B.p('cloth', K.BOX, '#2f4f6f', RX, TY + 0.007, RZ, 0.37, 0.008, 0.26);
    for (const sx of [-1, 1]) {
      B.p('cloth', K.BOX, '#f3ead6', RX + sx * 0.086, TY + 0.016, RZ, 0.168, 0.012, 0.235, 0, 0, sx * 0.06);
      if (!low) for (let k = 0; k < 4; k++) { const d = 0.03 + k * 0.034; B.p('matte', K.BOX, '#3a3530', RX + sx * d, TY + 0.023 + (d - 0.086) * 0.06, RZ, 0.005, 0.002, 0.18, 0, 0, sx * 0.06, { ao: false }); }
    }
    B.p('wood', K.cyl(1, 1, 6), '#5a3a22', RX + 0.05, TY + 0.034, RZ + 0.02, 0.007, 0.21, 0.007, 0, 0.25, Math.PI / 2);
    B.p('matte', K.cone(6), '#1f1c1a', RX + 0.05 + Math.cos(0.25) * 0.115, TY + 0.034, RZ + 0.02 - Math.sin(0.25) * 0.115, 0.009, 0.03, 0.009, 0, 0.25, -Math.PI / 2);
    // stool behind the desk
    B.p('wood', K.BOX, '#6a4a34', 0, 0.4, -0.5, 0.38, 0.04, 0.3);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.p('wood', K.BOX, '#5a3c2a', sx * 0.16, 0.19, -0.5 + sz * 0.12, 0.035, 0.38, 0.035);
    B.block(-W / 2 - 0.05, -0.68, W / 2 + 0.05, 0.3);
  });
}
// Songbird cage hanging from a gallery beam: a dark lacquer base, bamboo bars under a domed top, a hook on a cord,
// a perch with a little green white-eye, and two blue-and-white seed cups. y = height of the beam it hangs from
const CAGE_BIRDS = { whiteeye: ['#8fae3a', '#d9d24a', '#8fae3a', '#6f8a2e'], hwamei: ['#9a6a3a', '#c09058', '#8a5a2e', '#6e4a28'] };
function birdcage(B, x, z, y, ry = 0, kind = 'whiteeye') {
  const K = B.K, low = B.low, R = 0.085, Y0 = y - 0.48, H = 0.21, nb = low ? 10 : 16, [cb, ct, chd, ctl] = CAGE_BIRDS[kind] || CAGE_BIRDS.whiteeye;
  B.at(x, 0, z, ry, () => {
    B.p('matte', K.cyl(1, 1, 5), '#4a3a2a', 0, y - 0.1, 0, 0.004, 0.2, 0.004, 0, 0, 0, { ao: false });
    B.p('bronze', K.ring(0.18, 12), '#8a6a2a', 0, y - 0.215, 0, 0.018, 0.018, 0.018);
    B.p('lacquer', K.cyl(1, 1, 18), '#3a2418', 0, Y0, 0, R + 0.012, 0.024, R + 0.012);
    B.p('lacquer', K.cyl(1, 1, 18), '#5a3424', 0, Y0 + 0.016, 0, R + 0.004, 0.01, R + 0.004);
    for (let i = 0; i < nb; i++) { const a = (i / nb) * Math.PI * 2; B.p('wood', K.cyl(1, 1, 4), '#d8bf86', Math.cos(a) * R, Y0 + H / 2, Math.sin(a) * R, 0.0035, H, 0.0035, 0, 0, 0, { ao: false }); }
    for (const yy of [Y0 + 0.06, Y0 + H]) B.p('wood', K.ring(0.06, 20), '#c9ad72', 0, yy, 0, R, R, R, Math.PI / 2, 0, 0, { ao: false });
    B.p('wood', K.SPH, '#d8bf86', 0, Y0 + H, 0, R * 0.98, 0.05, R * 0.98);
    B.p('lacquer', K.SPH, '#3a2418', 0, Y0 + H + 0.05, 0, 0.016, 0.016, 0.016);
    B.p('wood', K.cyl(1, 1, 5), '#a98a58', 0, Y0 + 0.09, 0, 0.004, R * 1.9, 0.004, 0, 0, Math.PI / 2);
    // white-eye on the perch: olive-green back, yellow throat, white eye ring
    B.p('matte', K.SPH, cb, 0.01, Y0 + 0.118, 0, 0.026, 0.022, 0.02, 0, 0, -0.3);
    B.p('matte', K.SPH, ct, 0.022, Y0 + 0.112, 0, 0.016, 0.016, 0.015);
    B.p('matte', K.SPH, chd, 0.032, Y0 + 0.14, 0, 0.016, 0.016, 0.015);
    if (!low) for (const sz of [-1, 1]) B.p('matte', K.SPH, '#ffffff', 0.038, Y0 + 0.143, sz * 0.012, 0.006, 0.006, 0.004, 0, 0, 0, { ao: false });
    B.p('matte', K.cone(5), '#2a2622', 0.052, Y0 + 0.139, 0, 0.005, 0.016, 0.005, 0, 0, -Math.PI / 2);
    B.p('matte', K.BOX, ctl, -0.025, Y0 + 0.11, 0, 0.03, 0.006, 0.014, 0, 0, 0.5);
    for (const sx of [-1, 1]) {
      B.p('matte', K.cyl(1, 0.8, 10), '#f4f1ea', sx * 0.05, Y0 + 0.035, 0.04, 0.016, 0.02, 0.016);
      B.p('matte', K.cyl(1, 1, 10), '#3d5f9a', sx * 0.05, Y0 + 0.044, 0.04, 0.017, 0.004, 0.017);
    }
  });
}
// Bird stand for airing a cage outdoors: a turned post on a stone foot, a crossbar with a carved end, the cage hung from it
function cageStand(B, x, z, ry = 0, kind = 'whiteeye') {
  const K = B.K, TOP = 1.42;
  B.at(x, 0, z, ry, () => {
    B.p('stone', K.cyl(1, 1.1, 10), '#a9a397', 0, 0.05, 0, 0.13, 0.1, 0.13);
    B.p('wood', K.cyl(0.8, 1, 8), '#6a4a34', 0, 0.1 + (TOP - 0.1) / 2, 0, 0.032, TOP - 0.1, 0.032);
    B.p('wood', K.BOX, '#6a4a34', 0.16, TOP, 0, 0.42, 0.04, 0.04);
    B.p('wood', K.SPH, '#5a3c2a', 0.37, TOP, 0, 0.026, 0.03, 0.026);
    B.p('wood', K.BOX, '#5a3c2a', 0.05, TOP - 0.09, 0, 0.12, 0.022, 0.022, 0, 0, 0.75);
    B.circ(0, 0, 0.14);
  });
  birdcage(B, x + Math.cos(ry) * 0.27, z - Math.sin(ry) * 0.27, TOP - 0.02, ry, kind); // hung from the crossbar, 0.27 out from the post
}
// Autumn chrysanthemum stand (the palace set out tiers of potted mums every autumn): a three-step red lacquer stand,
// front row lowest, each pot blue-and-white with a crown of yellow, white, purple or bronze flowers. Faces local +z
const MUMS = ['#f2c23c', '#f6f1e4', '#b56ab8', '#e3893a', '#f5dc72', '#d9a0d0'];
function mumStand(B, x, z, ry = 0, L = 2.2) {
  const K = B.K, T = B.T, low = B.low, r = rng(Math.round(x * 13 + z * 7) + 21), n = Math.max(3, Math.round(L / 0.3));
  B.at(x, 0, z, ry, () => {
    for (let t = 0; t < 3; t++) {
      const ty = 0.14 + t * 0.2, tz = -t * 0.3;
      B.p('lacquer', K.BOX, '#8e2a1e', 0, ty, tz, L, 0.035, 0.28);
      for (const sx of [-1, 1]) B.p('lacquer', K.BOX, '#6e1f16', sx * (L / 2 - 0.02), ty / 2, tz, 0.035, ty, 0.26);
      for (let i = 0; i < n; i++) {
        const px = -L / 2 + (i + 0.5) * (L / n) + (r() - 0.5) * 0.03, py = ty + 0.0175, col = MUMS[Math.floor(r() * MUMS.length)], s = 0.85 + r() * 0.2;
        B.p('matte', K.cyl(1, 0.7, 10), '#eef1f6', px, py + 0.06 * s, tz, 0.075 * s, 0.12 * s, 0.075 * s);
        B.p('matte', K.cyl(1, 1, 10), '#3b5ba5', px, py + 0.09 * s, tz, 0.077 * s, 0.03 * s, 0.077 * s);
        B.p('leaf', K.ICO, '#4f7a3a', px, py + 0.17 * s, tz, 0.095 * s, 0.07 * s, 0.095 * s, 0, r() * 6, 0, { w: 0.15 });
        if (K.CARDS && !low) for (let k = 0; k < 3; k++) { const a = k * 2.1 + r(); B.p('flowercard', K.CARDS[k % K.CARDS.length], vary(T, col, r, 0.06), px + Math.cos(a) * 0.04, py + (k ? 0.22 : 0.24) * s, tz + Math.sin(a) * 0.04, 0.075 * s, 0.05 * s, 0.075 * s, 0, r() * 6, 0, { w: 0.2, wy: 1 }); }
        else B.p('leaf', K.ICO1, col, px, py + 0.22 * s, tz, 0.075 * s, 0.05 * s, 0.075 * s, 0, 0, 0, { w: 0.15 });
      }
    }
    B.block(-L / 2 - 0.05, -0.75, L / 2 + 0.05, 0.18);
  });
  B.bloom(x, z - 0.3, L / 2, 0.6);
}
// A swept heap of fallen leaves: a low mound in mixed autumn colours with loose leaves on top
// C: leaf colours (the first tints the mound); strays: loose leaves blown round the heap
function leafPile(B, x, z, s = 1, C = ['#d9a83a', '#c9802a', '#e0b84a', '#a8642a'], strays = 0) {
  const K = B.K, T = B.T, r = rng(Math.round(x * 17 + z * 5) + 9);
  for (let i = 0; i < 4; i++) {
    const a = i * 1.9 + r(), d = i ? (0.13 + r() * 0.07) * s : 0, h = (i ? 0.1 + r() * 0.04 : 0.16) * s;
    B.p('leaf', K.ICO1, vary(T, C[i % C.length], r, 0.06), x + Math.cos(a) * d, h * 0.3, z + Math.sin(a) * d * 0.8, (i ? 0.2 : 0.29) * s, h, (i ? 0.17 : 0.24) * s, 0, r() * 6, 0, { w: 0.05 });
  }
  for (let i = 0; i < (B.low ? strays >> 1 : strays); i++) { const a = r() * 6.28, d = (0.4 + r() * 0.55) * s; B.p('matte', K.BOX, C[i % C.length], x + Math.cos(a) * d, 0.006, z + Math.sin(a) * d * 0.8, 0.05, 0.004, 0.035, 0, r() * 6, 0, { ao: false }); }
  for (let i = 0; i < (B.low ? 4 : 10); i++) {
    const a = r() * Math.PI * 2, d = r() * 0.24; // loose leaves lying on the heap's surface
    B.p('leaf', K.ICO1, vary(T, C[i % C.length], r, 0.08), x + Math.cos(a) * d * s, (0.05 + 0.15 * Math.sqrt(Math.max(0, 1 - (d / 0.29) ** 2))) * s, z + Math.sin(a) * d * 0.8 * s, 0.09 * s, 0.03 * s, 0.07 * s, r() * 0.4, r() * 6, 0, { w: 0.1 });
  }
}
// 水面
function waterMesh(B, shape, o = {}) {
  const T = B.T, K = B.K;
  const lake = !o.color; // 指定了颜色的是地上的水洼，仍用老的平面水；其余是湖、池：风格化湖水（waterfx.js）
  if (lake) { noteWater(B, shape, o); if (!B.lakeMat) B.lakeMat = lakeMaterial(B, o); }
  else if (!B.waterMat) {
    const nm = K.waterN.clone();
    nm.repeat.set(0.35, 0.35);
    nm.wrapS = nm.wrapT = T.RepeatWrapping;
    B.waterMat = puddleMaterial(T, nm, { color: o.color, opacity: o.opacity ?? 0.84 }); // ragged soft edge; mirrors the world when the world turns the mirror on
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
  if (!lake) { if (shape.kind === 'ellipse') puddleEdge(T, g, shape.x, shape.z, shape.a, shape.b); else g.setAttribute('aEdge', new T.BufferAttribute(new Float32Array(g.attributes.position.count), 1)); }
  const m = new T.Mesh(g, lake ? B.lakeMat : B.waterMat);
  m.position.y = o.y ?? 0.045;
  if (lake) noteLakeMesh(B, m);
  if (!lake) (B.puddles || (B.puddles = { meshes: [], y: m.position.y, uniforms: [B.waterMat.userData.puddle] })).meshes.push(m);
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

// ======================================================================
// 地图
// ======================================================================
const Y = { yellow: '#e0a526', green: '#2f7d5b', grey: '#7d7a74', teal: '#3f8a78', blueG: '#3d6f8f' };
// 角楼：方台 + 重檐攒尖
function cornerTower(B, x, z, s = 1) {
  const K = B.K;
  B.at(x, 0, z, 0, () => {
    B.p('brick', K.BOX, '#9b958c', 0, 0.35 * s, 0, 1.5 * s, 0.7 * s, 1.5 * s);
    B.p('wall', K.BOX, '#b3402f', 0, 0.7 * s + 0.45 * s, 0, 1.05 * s, 0.9 * s, 1.05 * s);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.p('lacquer', K.COL, '#a3271c', sx * 0.5 * s, 1.15 * s, sz * 0.5 * s, 0.05 * s, 0.9 * s, 0.05 * s);
    B.p('paint', K.BOX, '#ffffff', 0, 1.62 * s, 0, 1.12 * s, 0.08 * s, 1.12 * s, 0, 0, 0, { uvr: UVR.beamA });
    B.at(0, 1.66 * s, 0, 0, () => roof(B, { type: 'wudian', W: 1.9 * s, D: 1.9 * s, H: 0.45 * s, color: Y.yellow, vs: 0.4, ov: 0.42 * s }));
    B.p('wall', K.BOX, '#b3402f', 0, 1.9 * s, 0, 0.75 * s, 0.36 * s, 0.75 * s);
    B.at(0, 2.08 * s, 0, 0, () => roof(B, { type: 'zanjian', W: 1.3 * s, H: 0.62 * s, color: Y.yellow, ov: 0.3 * s }));
  });
}

function buildHougong(B) {
  const K = B.K, low = B.low;
  const POND = { x: -9.5, z: -7.8, a: 2.7, b: 1.9 };
  // ---- 地面 ----
  const G = groundPainter(B, { pad: 3.0, seed: 611 });
  G.bricks({ rect: [G.X0, G.Z0, G.X1, G.Z1] }, { size: 0.62, col: '#bfae8b', v: 0.1 });
  G.grass({ poly: [[-15.4, -12.4], [-4.4, -12.4], [-4.2, -9.0], [-4.9, -4.9], [-6.2, -3.2], [-15.4, -3.1]] }, { col: '#93bb6c', flowers: 4 });
  for (const [x1, z1, x2, z2] of [[-15.2, 1.4, 15.2, 3.2], [-4.6, -4.9, 14.6, -3.5], [8.3, 3.2, 9.7, 5.4], [-9.7, 3.2, -8.3, 5.4], [8.8, -6.6, 10.2, -4.9], [11.0, -4.9, 12.4, 1.4]]) G.bricks({ rect: [x1, z1, x2, z2] }, { size: 0.36, col: '#d9ccb0', v: 0.06, stagger: true });
  G.bricks({ rect: [-0.9, -5.9, 0.9, 12.6] }, { size: 0.6, col: '#e2d8c2', v: 0.04, stagger: false });
  G.fill({ rect: [-0.34, -5.6, 0.34, 12.4] }, '#d8ccb2');
  for (let z = -5.3; z < 12; z += 1.4) { G.g.strokeStyle = 'rgba(160,130,90,0.35)'; G.g.lineWidth = G.U(0.03); G.g.strokeRect(G.X(-0.26), G.Z(z), G.U(0.52), G.U(1.0)); }
  G.steps([[-4.8, -3.9], [-7.6, -4.6], [-10.6, -4.3], [-13.2, -4.0]], 0.55);
  G.bed({ ell: [POND.x, POND.z, POND.a + 0.25, POND.b + 0.25] });
  G.dirt({ rect: [4.3, -3.45, 7.9, -2.55] }, '#6f5a42'); // soil of the peony terrace (east court)
  for (let i = 0; i < (low ? 34 : 90); i++) { // wear: faint darker and lighter patches so the paving is not one flat colour
    const x = G.X0 + G.r() * (G.X1 - G.X0), z = G.Z0 + G.r() * (G.Z1 - G.Z0);
    softSpot(G, x, z, 0.6 + G.r() * 2.0, G.r() < 0.55 ? 'rgba(84,70,52,0.08)' : 'rgba(255,248,232,0.07)');
  }
  for (const [x, z, R] of [[7.2, -6.4, 1.1], [11.8, -6.4, 1.1], [6.4, 8.8, 1.2], [11.6, 8.8, 1.2], [-6.4, 8.8, 1.2], [-11.6, 8.8, 1.2], [-5.4, -7.3, 1.0]]) litter(G, x + 0.3, z + 0.2, R, low ? 22 : 60, ['#f4a9bd', '#f7c4d2', '#fbe0e8', '#ee9ab0']);
  G.ao([[-3.6, -10.3, 3.6, -5.8], [7.5, -9.2, 11.5, -6.8], [7.1, 5.5, 10.9, 7.7], [-10.9, 5.5, -7.1, 7.7], [12.2, -3.0, 14.4, 0.0], [-16.6, -13.6, 16.6, -12.2], [-16.6, 12.2, 16.6, 13.6], [-16.6, -13.6, -15.2, 13.6], [15.2, -13.6, 16.6, 13.6]], 0.6, 0.42);
  G.finish({ edge: '#a8946e' });
  // ---- 宫墙、角楼、宫门 ----
  const EX = 15.5, EZ = 12.5;
  wall(B, [[-EX, -EZ], [EX, -EZ]], { h: 1.15, block: false });
  wall(B, [[EX, -EZ], [EX, EZ]], { h: 1.15, block: false });
  wall(B, [[-EX, EZ], [-EX, -EZ]], { h: 1.15, block: false });
  wall(B, [[-EX, EZ], [-1.9, EZ]], { h: 0.95, block: false, fade: true, name: 'wall-sw' });
  wall(B, [[1.9, EZ], [EX, EZ]], { h: 0.95, block: false, fade: true, name: 'wall-se' });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) cornerTower(B, sx * EX, sz * EZ, 1);
  B.at(0, 0, EZ, 0, () => gateHall(B, { n: 3, bw: 1.05, d: 1.3, hc: 1.25, base: 0.22, closed: true, plaque: '宫门', name: 'gate', k: 0.9 }));
  // ---- 养心殿：两层汉白玉台 + 重檐 ----
  terrace(B, -3.5, -10.2, 3.5, -5.9, 0.26, { walk: false, rail: false });
  B.at(0, 0.26, 0, 0, () => terrace(B, -3.1, -9.9, 3.1, -6.5, 0.24, { walk: false, rail: !low }));
  for (let i = 0; i < 3; i++) B.p('marble', K.BOX, '#e9e3d7', 0, 0.085 + i * 0.085, -5.62 - i * 0.2, 1.6, 0.17 + i * 0.17, 0.4);
  B.block(-3.5, -10.2, 3.5, -5.9);
  B.at(0, 0.5, -8.3, 0, () => hall(B, { n: 5, bw: 0.8, d: 1.9, hc: 1.15, base: 0.08, porch: 0.35, roof: { double: true, type: 'wudian', color: Y.yellow }, plaque2: '养心殿', name: 'yangxin', block: false, steps: false, lamps: true }));
  for (const sx of [-1, 1]) { vat(B, sx * 2.75, -6.45, 0.8); }
  // ---- 凤仪宫 ----
  B.at(9.5, 0, -8, 0, () => hall(B, { n: 3, bw: 1.0, d: 1.5, hc: 1.12, base: 0.16, porch: 0.3, roof: { type: 'xieshan', color: '#e2a72e' }, plaque: '凤仪宫', plaqueBg: '#5a1f2b', name: 'fengyi' }));
  for (const sx of [7.2, 11.8]) blossomTree(B, sx, -6.4, 1.15, { c1: '#f6a0b8', c2: '#fcd5df' });
  // ---- 储秀宫、习英斋：门朝北，对着长街（整座会挡人，要能淡出）----
  B.at(9, 0, 6.6, Math.PI, () => hall(B, { n: 3, bw: 0.95, d: 1.4, hc: 1.05, base: 0.14, porch: 0.28, roof: { type: 'xieshan', color: Y.yellow }, plaque: '储秀宫', name: 'chuxiu', fadeBody: true }));
  B.at(-9, 0, 6.6, Math.PI, () => hall(B, { n: 3, bw: 0.95, d: 1.4, hc: 1.05, base: 0.14, porch: 0.28, wall: '#a33a2f', roof: { type: 'xieshan', color: Y.teal }, plaque: '习英斋', plaqueBg: '#23463e', name: 'school', fadeBody: true }));
  // ---- 御膳房：门朝西 ----
  B.at(13.3, 0, -1.5, -Math.PI / 2, () => hall(B, { n: 3, bw: 0.75, d: 1.3, hc: 1.0, base: 0.1, wall: '#9b4a2e', roof: { type: 'xuanshan', color: Y.grey, H: 0.55 }, plaque: '御膳房', name: 'kitchen' }));
  // kitchen yard: prep table with steaming steamers by the north end, firewood and a chopping stump at the south end,
  // water and pickle jars along the back, a brick chimney behind the roof with a thin plume of smoke
  prepTable(B, 12.0, -3.3, 0);
  woodpile(B, 14.0, 0.5, 1.3, Math.PI / 2);
  stump(B, 13.05, 1.0);
  for (const [x, z, sc, c] of [[14.95, -2.55, 1.3, '#5a3b2a'], [14.98, -1.95, 1.15, '#6e4a34'], [14.9, 0.05, 1.1, '#4a3a30']]) { jar(B, x, z, sc, c); B.circ(x, z, 0.2 * sc); }
  { // chimney on the back slope of the roof; built into the roof's own group so it fades with the roof
    const rg = B.groups.find(g => g.name === 'kitchen:roof'), prev = B.cur;
    if (rg) B.cur = rg;
    B.p('brick', K.BOX, '#8a6f5a', 13.78, 1.82, -0.9, 0.24, 0.9, 0.24);
    B.p('stone', K.BOX, '#6f6458', 13.78, 2.29, -0.9, 0.31, 0.05, 0.31);
    if (!low) B.p('stone', K.BOX, '#6f6458', 13.78, 2.355, -0.9, 0.2, 0.08, 0.2);
    B.cur = prev;
  }
  incense(B, 13.78, 2.42, -0.9, { n: low ? 12 : 22, life: 6, color: '#c9c4bb', night: '#353a55', rise: 0.3, drift: 0.12, s0: 0.22, s1: 1.25, alpha: 0.4 });
  // ---- 御花园：荷花池、六角亭、假山、花树、垂柳 ----
  for (let i = 0; i < (low ? 16 : 30); i++) {
    const a = (i / (low ? 16 : 30)) * Math.PI * 2;
    rock(B, POND.x + Math.cos(a) * (POND.a + 0.12), 0.04, POND.z + Math.sin(a) * (POND.b + 0.12), 0.2 + (i % 3) * 0.05, i % 3 ? '#a9a497' : '#8f8b80', a, i);
  }
  waterMesh(B, { kind: 'ellipse', x: POND.x, z: POND.z, a: POND.a + 0.05, b: POND.b + 0.05 });
  B.ell(POND.x, POND.z, POND.a, POND.b, MARGIN, B.hard);
  for (const [x, z, s, f] of [[-10.6, -8.4, 1, 1], [-8.4, -7.2, 0.8, 0], [-9.6, -6.9, 0.7, 1], [-11.2, -7.4, 0.9, 0], [-8.0, -8.6, 0.75, 1], [-10.0, -8.9, 0.8, 0], [-8.9, -7.9, 0.6, 0]]) lotus(B, x, z, s, !!f);
  B.at(-5.8, 0, -10.3, 0, () => pavilion(B, { n: 6, r: 0.75, hc: 1.15, base: 0.14, cap: Y.teal, walk: false, name: 'garden-pav' }));
  rockery(B, -13.1, -5.1, 1.05, { pine: true });
  B.group('garden-trees', () => {
    for (const [x, z, s, c1] of [[-6.9, -11.0, 1.2, '#f4a9bd'], [-12.6, -10.2, 1.1, '#f7b8c8'], [-14.0, -8.2, 1.0, '#f4a9bd'], [-5.4, -7.3, 0.95, '#f7b8c8'], [-14.2, -11.4, 0.9, '#f6d2dc']]) blossomTree(B, x, z, s, { c1 });
    willow(B, -11.0, -10.7, 1.05); willow(B, -14.5, -6.1, 0.95);
  });
  // ---- 松树、花树 ----
  for (const [x, z, s] of [[-4.5, -6.3, 1.15], [4.5, -6.3, 1.15], [-4.4, -9.8, 1.0], [4.4, -9.8, 1.0], [13.6, -10.8, 1.0], [6.2, -10.9, 0.95], [13.9, 5.6, 0.95], [-13.9, 5.6, 0.95]]) pine(B, x, z, s);
  B.group('trees-south', () => {
    for (const [x, z, s] of [[-3.4, 10.3, 1.0], [3.4, 10.3, 1.0], [-13.4, 10.6, 1.05], [13.4, 10.6, 1.05], [-6.8, 11.2, 0.85], [6.8, 11.2, 0.85]]) pine(B, x, z, s);
    for (const [x, z] of [[6.4, 8.8], [11.6, 8.8], [-6.4, 8.8], [-11.6, 8.8]]) blossomTree(B, x, z, 1.1);
  });
  // ---- 宫灯 ----
  for (const [x, z] of [[-1.35, 9.5], [1.35, 9.5], [-1.35, 6.4], [1.35, 6.4], [-1.35, -3.0], [1.35, -3.0], [-6.5, 0.95], [6.5, 0.95], [-12.5, 0.95], [12.5, 0.95], [5.0, -5.15], [-3.6, -5.15]]) palaceLamp(B, x, z, 0.95);
  // ---- 石狮、吉祥缸、花盆 ----
  for (const sx of [-1, 1]) {
    lion(B, sx * 1.35, 13.4, 0, -sx, 1);
    for (const x of [6.6, 11.4]) vat(B, sx * x, 6.0, 0.8);
    for (const [x, z, f] of [[3.5, 0.95, '#f4a9bd'], [9.5, 0.95, '#f6d36b'], [5.4, 3.65, '#f6d36b'], [11.2, 3.65, '#f4a9bd']]) pot(B, sx * x, z, f, 1.25);
  }
  // ---- lived-in corners (kept clear of every scripted standing spot and the walkers' routes) ----
  curb(B, 4.3, -3.45, 7.9, -2.55, 0.24, 0.12);
  for (const [dx, dz, c] of [[0.45, 0.3, '#e8558a'], [1.15, 0.62, '#f2f0ea'], [1.85, 0.3, '#c9407a'], [2.55, 0.62, '#f6d36b'], [3.2, 0.32, '#e8558a'], [0.8, 0.66, '#f4c6d6'], [2.2, 0.66, '#e8558a']]) peony(B, 4.3 + dx, -3.45 + dz, 0.95, c);
  rock(B, 6.0, 0.18, -3.0, 0.2, '#a9a497', 0.6, 3);
  dryLine(B, 13.55, 7.35, 2.5, 0, ['#e7a1b2', '#93c4b0', '#f0cd8c', '#a3b9e0']);
  washTub(B, 12.85, 8.25, 0.2);
  stoneTable(B, -11.2, -1.35, 1);
  bamboo(B, -14.7, -2.2, 6, 1.0);
  bamboo(B, -14.75, -0.5, 5, 0.9);
  bonsaiStand(B, -12.9, -2.75, 0);
  // ---- 长街牌坊 ----
  B.at(-12.8, 0, 2.3, Math.PI / 2, () => {
    for (const sx of [-1, 1]) {
      B.p('lacquer', K.COL, '#a3271c', sx * 1.15, 0.9, 0, 0.08, 1.8, 0.08);
      B.p('marble', K.BOX, '#e4ddd0', sx * 1.15, 0.15, 0, 0.28, 0.3, 0.28);
      for (const sz of [-1, 1]) B.beam('marble', [sx * 1.15, 0.3, sz * 0.32], [sx * 1.15, 0.05, sz * 0.5], 0.06, '#ddd5c6');
    }
    B.p('paint', K.BOX, '#ffffff', 0, 1.62, 0, 2.5, 0.16, 0.12, 0, 0, 0, { uvr: UVR.beamA });
    B.p('paint', K.BOX, '#ffffff', 0, 1.4, 0, 2.3, 0.1, 0.1, 0, 0, 0, { uvr: UVR.beamB });
    brackets(B, 2.4, 0.1, 1.7, 0.7);
    B.at(0, 1.84, 0, 0, () => roof(B, { type: 'wudian', W: 2.9, D: 0.7, H: 0.38, color: Y.yellow, ov: 0.3 }));
    plaque(B, '长街', 0, 1.5, 0.08, 0.7, { tilt: 0 });
  });
  B.circ(-12.8, 1.15, 0.1); B.circ(-12.8, 3.45, 0.1);
  // ---- 飘落的花瓣 ----
  fallers(B, [-15, -12, 15, 12], 110, 'petal');
}

// ---------- 储英殿（殿选）----------
// A Beijing covered cart left unhitched outside a gate (candidates and their families came to the palace in these):
// two big spoked wheels with iron tyres, a cloth cabin under a barrel roof that juts forward over the door, the
// door curtain rolled half up, small latticed side windows, and two long shafts resting on a trestle, with a
// stepping stool by the door. Shafts toward local +z
function beijingCart(B, x, z, ry = 0, o = {}) {
  const K = B.K, cloth = o.col || '#2f4a6e', roof = o.roof || '#283d5a', wd = '#5a4030', dk = '#3b2a1e', iron = '#3c3a36', R = 0.56, W = 0.66, by = R + 0.06;
  B.at(x, 0, z, ry, () => {
    for (const sx of [-1, 1]) { // wheels: felloe, iron tyre, hub, spokes
      const wx = sx * W;
      B.p('wood', K.ring(0.11, 36), wd, wx, R, 0, R - 0.04, R - 0.04, 0.55, 0, Math.PI / 2, 0);
      B.p('matte', K.ring(0.05, 36), iron, wx, R, 0, R, R, 1.25, 0, Math.PI / 2, 0);
      B.p('wood', K.cyl(0.8, 1, 12), dk, wx + sx * 0.05, R, 0, 0.1, 0.24, 0.1, 0, 0, -sx * Math.PI / 2); // tapers outward
      B.p('matte', K.cyl(1, 1, 12), iron, wx + sx * 0.16, R, 0, 0.06, 0.03, 0.06, 0, 0, Math.PI / 2);
      for (let i = 0; i < (B.low ? 10 : 16); i++) { const a = (i / (B.low ? 10 : 16)) * Math.PI * 2; B.beam('wood', [wx, R, 0], [wx, R + Math.sin(a) * (R - 0.07), Math.cos(a) * (R - 0.07)], 0.026, wd); }
    }
    B.p('wood', K.cyl(1, 1, 8), dk, 0, R, 0, 0.045, 2 * W + 0.12, 0.045, 0, 0, Math.PI / 2); // axle
    B.p('wood', K.BOX, dk, 0, by, -0.15, 1.0, 0.08, 1.64);                               // bed
    for (const sx of [-1, 1]) B.p('wood', K.cyl(0.6, 1, 8), wd, sx * 0.36, by - 0.03, 0.75, 0.035, 3.3, 0.035, Math.PI / 2, 0, 0); // shafts, out to z 2.4
    B.p('cloth', K.BOX, cloth, 0, by + 0.42, -0.33, 0.92, 0.76, 1.16);                    // cabin
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.p('wood', K.BOX, dk, sx * 0.46, by + 0.42, -0.33 + sz * 0.58, 0.04, 0.78, 0.04);
    B.p('cloth', K.cyl(1, 1, 18), roof, 0, by + 0.8, -0.13, 0.52, 1.66, 0.22, Math.PI / 2, 0, 0); // barrel roof, jutting forward
    B.p('wood', K.BOX, dk, 0, by + 0.8, 0.7, 1.06, 0.04, 0.04);
    // the door: dark doorway, curtain rolled half up, a red cord
    B.p('matte', K.BOX, '#16110d', 0, by + 0.32, 0.255, 0.5, 0.5, 0.01);
    B.p('cloth', K.BOX, roof, 0, by + 0.66, 0.262, 0.54, 0.26, 0.012);
    B.p('cloth', K.cyl(1, 1, 10), roof, 0, by + 0.53, 0.27, 0.035, 0.56, 0.035, 0, 0, Math.PI / 2);
    B.p('cloth', K.BOX, '#b8352a', 0.22, by + 0.48, 0.275, 0.012, 0.12, 0.012, 0, 0, 0, { w: 0.4, wy: -1 });
    for (const sx of [-1, 1]) { // side windows: dark glass-less opening with a wooden lattice
      B.p('matte', K.BOX, '#1c1612', sx * 0.462, by + 0.5, -0.3, 0.01, 0.24, 0.32);
      for (const d of [-0.08, 0, 0.08]) B.p('wood', K.BOX, wd, sx * 0.468, by + 0.5, -0.3 + d, 0.008, 0.24, 0.012);
      B.p('wood', K.BOX, wd, sx * 0.468, by + 0.5, -0.3, 0.008, 0.012, 0.32);
    }
    // trestle under the shaft ends
    B.p('wood', K.BOX, dk, 0, by - 0.1, 2.05, 0.96, 0.06, 0.06);
    for (const sx of [-1, 1]) for (const dz of [-1, 1]) B.p('wood', K.BOX, dk, sx * 0.4, (by - 0.12) / 2, 2.05 + dz * 0.08, 0.05, by - 0.08, 0.05, dz * 0.22, 0, 0);
    // stepping stool by the door
    B.p('wood', K.BOX, '#6b4a34', 0.62, 0.22, 0.6, 0.42, 0.05, 0.26);
    for (const sx of [-1, 1]) B.p('wood', K.BOX, '#5a3c2a', 0.62 + sx * 0.17, 0.1, 0.6, 0.05, 0.2, 0.22);
    B.block(-0.9, -1.0, 0.9, 2.2);
  });
}
function buildXuanxiu(B) {
  const K = B.K, low = B.low, TH = 1.2;
  const EX = 14.3, NZ = -11.3, SZ = 10.3;
  // ---- 地面：院心方砖；御路大石板；站队处浅色细砖；游廊下小砖 ----
  const G = groundPainter(B, { pad: 3.0, seed: 101 });
  G.bricks({ rect: [G.X0, G.Z0, G.X1, G.Z1] }, { size: 0.62, col: '#c2b08c', v: 0.1 });
  for (const sx of [-1, 1]) { G.bricks({ rect: sx < 0 ? [-10.4, -4.1, -1.05, -2.9] : [1.05, -4.1, 10.4, -2.9] }, { size: 0.36, col: '#d6c9ac', v: 0.05 }); G.bricks({ rect: sx < 0 ? [-10.4, -6.4, -9.2, -2.9] : [9.2, -6.4, 10.4, -2.9] }, { size: 0.36, col: '#d6c9ac', v: 0.05 }); }
  for (const sx of [-1, 1]) G.bricks({ rect: sx < 0 ? [-13.4, -5.4, -11.0, 9.9] : [11.0, -5.4, 13.4, 9.9] }, { size: 0.36, col: '#d6c9ac', v: 0.05 });
  G.bricks({ rect: [-1.05, -3.3, 1.05, 10.4] }, { size: 0.7, col: '#e4dac4', v: 0.04, stagger: false });
  G.fill({ rect: [-0.38, -3.2, 0.38, 10.3] }, '#ddd2ba');
  for (let z = -3.0; z < 10; z += 1.25) { G.g.strokeStyle = 'rgba(150,120,80,0.35)'; G.g.lineWidth = G.U(0.03); G.g.strokeRect(G.X(-0.3), G.Z(z), G.U(0.6), G.U(0.95)); }
  for (let i = 0; i < (low ? 30 : 80); i++) { // wear: faint darker and lighter patches so the paving is not one flat colour
    const x = G.X0 + G.r() * (G.X1 - G.X0), z = G.Z0 + G.r() * (G.Z1 - G.Z0);
    softSpot(G, x, z, 0.6 + G.r() * 1.8, G.r() < 0.55 ? 'rgba(84,70,52,0.075)' : 'rgba(255,248,232,0.07)');
  }
  for (let z = -2.6; z < 9.8; z += 1.1) for (const sx of [-1, 1]) softSpot(G, sx * (1.45 + G.r() * 0.3), z, 0.55 + G.r() * 0.3, 'rgba(96,80,58,0.06)'); // footfall beside the imperial way
  for (const sx of [-1, 1]) {
    softSpot(G, sx * 4.5, -2.45, 0.8, 'rgba(70,62,48,0.12)'); // splash ring round each bronze vat
    for (const [x, z] of [[10.0, 3.6], [10.75, 2.4], [8.9, -2.9], [7.8, 6.9]]) softSpot(G, sx * x, z, 1.0, 'rgba(92,110,58,0.1)'); // damp and a little moss
    litter(G, sx * 9.9 + 0.2, 8.4, 1.4, low ? 26 : 70, ['#f6c9d4', '#fbe4ea', '#ffffff', '#f3b6c6']);
    for (const [x, z] of [[7.8, 6.9], [8.9, -2.9]]) litter(G, sx * x, z, 1.0, low ? 10 : 26, ['#8a6a3e', '#9b7b4a', '#6f5a36']);
  }
  G.ao([[-7.3, -10.3, 7.3, -4.25], [-16, -13, 16, NZ + 0.25], [-16, SZ - 0.2, 16, 13], [-16, -13, -EX + 0.25, 13], [EX - 0.25, -13, 16, 13],
    [-13.0, -5.1, -11.6, 9.8], [11.6, -5.1, 13.0, 9.8], [-12.2, -9.6, -10.2, -5.6], [10.2, -9.6, 12.2, -5.6], [-1.45, -4.4, 1.45, -3.2]], 0.7, 0.4);
  G.finish({ edge: '#a8946e' });
  // ---- 院墙与垂花门 ----
  wall(B, [[-EX, NZ], [EX, NZ]], { h: 1.5, block: false });
  wall(B, [[EX, NZ], [EX, SZ]], { h: 1.5, block: false });
  wall(B, [[-EX, SZ], [-EX, NZ]], { h: 1.5, block: false });
  wall(B, [[-EX, SZ], [-1.3, SZ]], { h: 1.25, fade: true, name: 'wall-sw' });
  wall(B, [[1.3, SZ], [EX, SZ]], { h: 1.25, fade: true, name: 'wall-se' });
  B.at(0, 0, SZ, 0, () => chuihuamen(B, { W: 2.5, hc: 1.8, cap: Y.green, plaque: '储英门', name: 'gate' }));
  // ---- 汉白玉台基：正中丹陛（御路），两侧各一道窄阶 ----
  terrace(B, -7, -10, 7, -4.4, TH, { stairs: [{ side: 's', c: 0, w: 3.0, run: 1.2, yulu: true }, { side: 's', c: -5.3, w: 1.3, run: 1.2 }, { side: 's', c: 5.3, w: 1.3, run: 1.2 }] });
  // ---- 储英殿：七开间单檐歇山，正中三间隔扇门向内折开 ----
  const HZ = -8.1, HD = 3.0;
  B.at(0, TH, HZ, 0, () => hall(B, { n: 7, bw: 1.24, d: HD, hc: 2.0, base: 0, openBays: 1, roof: { type: 'xieshan', color: Y.yellow }, plaque: '储英殿', name: 'hall', block: false, lamps: true, steps: false }));
  B.block(-4.6, HZ - HD / 2 - 0.1, 4.6, HZ + HD / 2 - 0.04);
  // ---- 檐下三张座：皇上居中，皇后在东，太后在西；铺一方红毡，座间小几 ----
  B.at(0, TH, 0, 0, () => {
    B.p('cloth', K.BOX, '#d9a83a', 0, 0.004, -5.98, 5.9, 0.008, 1.5, 0, 0, 0, { ao: false });
    B.p('cloth', K.BOX, '#9e2b23', 0, 0.008, -5.98, 5.7, 0.012, 1.34, 0, 0, 0, { ao: false });
    throne(B, 0, -6.17, 1.0);
    for (const sx of [-1, 1]) { throne(B, sx * 1.9, -5.99, 0.8); sideTable(B, sx * 0.98, -6.25, 0.9, sx > 0); }
    for (const sx of [-1, 1]) { burner(B, sx * 4.9, -5.25, 0.5); palaceLamp(B, sx * 6.45, -4.85, 0.95); }
  });
  // ---- 东西配殿 + 抄手游廊 ----
  for (const sx of [-1, 1]) {
    B.at(sx * 11.2, 0, -7.6, -sx * Math.PI / 2, () => hall(B, { n: 3, bw: 1.0, d: 1.7, hc: 1.25, base: 0.16, porch: 0.32, roof: { type: 'xieshan', color: Y.yellow }, name: sx < 0 ? 'side-w' : 'side-e' }));
    gallery(B, [sx * 12.3, 9.5], [sx * 12.3, -5.0], { w: 1.25, hc: 1.4, cap: Y.green, name: sx < 0 ? 'gal-w' : 'gal-e', benchSide: sx });
  }
  // ---- 铜缸、松树、玉兰、宫灯、花盆 ----
  for (const sx of [-1, 1]) {
    vat(B, sx * 4.5, -2.45, 0.95);
    pine(B, sx * 7.8, 6.9, 1.3);
    pine(B, sx * 8.9, -2.9, 1.1);
    blossomTree(B, sx * 9.9, 8.3, 1.15, { c1: '#f6c9d4', c2: '#fbe4ea', leaf: '#7aa35a' });
    for (const z of [7.4, -1.5]) palaceLamp(B, sx * 1.65, z, 1.0);
    pot(B, sx * 2.7, 8.9, sx < 0 ? '#f4a9bd' : '#f6d36b', 1.25);
  }
  // ---- 殿前陈设：台上东日晷、西嘉量，香炉里升起青烟；院里东西两座牡丹台（汉白玉围边）；
  //      廊前一座太湖石配一丛竹；御路两旁四盆青花盆花。剧本站人的地方（秀女两排、主角、艾嬷嬷、小桃）都空着 ----
  B.at(0, TH, 0, 0, () => { sundial(B, 3.75, -4.95, 0.8); jialiang(B, -3.75, -4.95, 0.8); });
  if (!low) for (const sx of [-1, 1]) incense(B, sx * 4.9, TH + 0.62, -5.25, { n: 12, alpha: 0.24 });
  const PEONY = [[0.5, 0.42, '#e8558a'], [1.4, 0.8, '#f2f0ea'], [2.3, 0.45, '#c9407a'], [0.62, 1.2, '#f6d36b'], [1.5, 1.3, '#e8558a'], [2.25, 1.16, '#f4c6d6']];
  for (const sx of [-1, 1]) {
    const x0 = sx < 0 ? -8.9 : 6.1;
    curb(B, x0, -0.7, x0 + 2.8, 0.9, 0.24, 0.12);
    for (const [dx, dz, c] of PEONY) peony(B, sx < 0 ? x0 + dx : x0 + 2.8 - dx, -0.7 + dz, 0.95, c);
    rockery(B, sx * 10.0, 3.6, 0.85);
    bamboo(B, sx * 10.75, 2.4, 6, 0.95);
    for (const [z, c] of [[4.6, '#f6d36b'], [6.0, '#f4a9bd']]) pot(B, sx * 1.75, z, c, 1.2);
  }
  // selection-day registrar's desk at the foot of the terrace, west of the main stair (the herald stands just east of it)
  registrar(B, -3.2, -3.62, 0);
  // bird stands by the rockeries: a white-eye on the west, a hwamei on the east
  cageStand(B, -10.7, 5.5, 0.4, 'whiteeye');
  cageStand(B, 10.7, 5.5, Math.PI - 0.4, 'hwamei');
  // outside the gate: the covered carts the candidates came in, unhitched along the wall, shafts toward the gate
  beijingCart(B, -5.0, 11.6, Math.PI / 2);
  beijingCart(B, 5.4, 11.75, -Math.PI / 2 - 0.1, { col: '#3e5048', roof: '#33433b' });
  // 墙外的树：从北墙、东西墙头探出来，给院子一点纵深
  B.group('trees-out', () => {
    for (const [x, z, s] of [[-9.5, -12.1, 1.2], [-3.2, -12.3, 1.05], [3.6, -12.2, 1.15], [9.8, -12.0, 1.2]]) pine(B, x, z, s, { block: false });
    for (const [x, z] of [[-15.3, -6.5], [15.3, -6.0], [-15.2, 2.5], [15.3, 3.0]]) locust(B, x, z, 0.95, { block: false });
  }, false);
  fallers(B, [-13, -4, 13, 10], 70, 'petal', ['#ffd9e2', '#fbe4ea', '#ffffff']);
  placeTags(B, [['储英殿', 0, HZ, 4.6], ['西配殿', -11.2, -7.6, 2.6], ['东配殿', 11.2, -7.6, 2.6]]);
}

// ---------- 瀛台 · 迎宾阁（湖心岛）----------
const YT_ISLAND = [[-11.0, -10.6], [-7.0, -10.9], [-3.0, -10.7], [1.0, -10.9], [5.0, -10.7], [9.0, -10.8], [11.4, -10.2],
  [12.4, -9.0], [12.6, -7.2], [12.1, -5.9], [10.9, -5.5], [10.0, -5.3], [10.3, -2.9], [11.0, -2.6], [11.5, -1.6], [11.3, 0.4], [10.6, 1.8], [10.7, 3.2],
  [11.6, 4.2], [12.6, 5.0], [12.9, 6.0], [12.3, 6.9], [10.6, 7.3], [8.4, 7.5], [6.2, 7.3], [4.6, 6.8], [3.6, 5.9], [3.2, 4.7], [2.6, 3.7], [1.2, 3.1],
  [-0.2, 2.9], [-1.8, 2.9], [-3.2, 3.2], [-4.3, 3.9], [-5.0, 4.9], [-6.4, 5.5], [-8.6, 5.7], [-10.6, 5.4], [-11.9, 4.6], [-12.5, 3.0], [-12.7, 0.0],
  [-12.6, -3.0], [-12.7, -6.0], [-12.4, -8.6], [-11.9, -9.8]];
function buildYingtai(B) {
  const K = B.K, low = B.low, ISL = YT_ISLAND, LAKE = -0.5, WY = -0.1, H = 0.2;
  // ---- 地面：岛上草地、院心方砖、小路；岛外挖空，露出湖底和水面 ----
  const G = groundPainter(B, { pad: 3.0, seed: 303, base: '#9fbf78' });
  G.grass({ poly: ISL }, { col: '#94b96a', flowers: 3 });
  G.bricks({ rect: [-4.4, -2.6, 4.4, 2.8] }, { size: 0.5, col: '#cdbf9f', v: 0.08 });
  G.bricks({ rect: [-9.4, -0.4, -4.4, 0.9] }, { size: 0.36, col: '#d6c9ac', v: 0.05 });
  G.bricks({ rect: [-4.4, -8.3, 4.4, -2.6] }, { size: 0.5, col: '#cdbf9f', v: 0.08 });
  G.steps([[4.6, 1.3], [6.6, 2.2], [8.5, 3.1], [9.9, 4.2], [11.1, 5.1]], 0.55);
  G.steps([[4.6, -1.2], [6.8, -2.1], [8.8, -2.9]], 0.5);
  G.ao([[-4.2, -8.2, 4.2, -2.2], [-12.4, -9.0, -11.0, 4.0], [-10.3, -3.8, -6.7, -0.2]], 0.6, 0.36);
  G.g.save(); G.g.strokeStyle = 'rgba(96,84,56,0.5)'; G.g.lineWidth = G.U(0.55); G.shapePath({ poly: ISL }); G.g.stroke(); G.g.restore();
  G.cutOutside(ISL);
  G.finish({ edge: '#8d7a62', base: LAKE, alpha: true });
  lakeBed(B, G, ISL, { y: LAKE });
  waterMesh(B, { kind: 'rect', x0: G.X0, x1: G.X1, z0: G.Z0, z1: G.Z1 }, { y: WY, list: false, opacity: 0.8, land: [ISL] });
  for (const w of [[-16.6, 16.6, 7.4, 13.6], [-4.3, 3.4, 2.9, 7.4], [-16.6, 16.6, -13.6, -10.6], [-16.6, -12.5, -10.6, 7.4], [12.4, 16.6, -10.6, 7.4], [10.0, 12.4, -5.5, -2.6]])
    B.water.push({ kind: 'rect', x0: w[0], x1: w[1], z0: w[2], z1: w[3] });
  shoreWall(B, ISL, { y0: LAKE, y1: 0.04 });
  B.outside(ISL);
  // 岸边点缀的湖石
  {
    const r = rng(404);
    for (let i = 0; i < ISL.length; i++) {
      const A = ISL[i], Bq = ISL[(i + 1) % ISL.length];
      if (r() < 0.45 || (A[1] > 2.5 && Math.abs(A[0]) < 4)) continue;
      const t = r(), x = A[0] + (Bq[0] - A[0]) * t, z = A[1] + (Bq[1] - A[1]) * t;
      rock(B, x, 0.02, z, 0.22 + r() * 0.2, vary(B.T, '#a29e92', r, 0.1), r() * 6, i);
    }
  }
  // ---- 南：码头、龙舟、九曲桥、荷花小湾 ----
  pier(B, -1.8, 7.4, 1.8, 10.2, H, { y0: LAKE });
  B.p('wood', K.BOX, '#8a6a42', 0, H + 0.01, 10.26, 1.3, 0.04, 0.36);
  B.carveRect(-0.9, 9.8, 0.9, 10.62, 0);
  B.raise(-0.9, 9.8, 0.9, 10.62, H);
  dragonBoat(B, 0, 10.8, { h: 0.22, gap: 0.9 });
  // a small rowboat tied to the pier's north-west post, and the envoys' gifts just landed on the pier's east side
  rowBoat(B, -2.38, 9.05, -Math.PI / 2, { post: [-1.67, 0.38, 9.98] });
  giftPile(B, 1.22, H, 8.95, 0);
  for (const sx of [-1, 1]) palaceLamp(B, sx * 1.45, 7.78, 0.9, H);
  const br = zigBridge(B, [[0, 7.5], [0, 7.2], [-1.6, 5.6], [0, 4.2], [-1, 3.0], [-1, 2.45]], { w: 1.8, h: H, y0: LAKE });
  {
    const r = rng(505), sd = polySD(br.deck);
    let k = 0;
    for (let i = 0; i < 90 && k < (low ? 16 : 30); i++) {
      const x = -4.0 + r() * 7.0, z = 3.5 + r() * 4.2;
      if (sd(x, z) > -0.45 || polySD(ISL)(x, z) > -0.35 || (Math.abs(x) < 2.1 && z > 7.1)) continue;
      lotus(B, x, z, 0.75 + r() * 0.5, r() < 0.35);
      k++;
    }
  }
  // ---- 北：迎宾阁（两层歇山）+ 月台、茶座 ----
  terrace(B, -3.9, -7.9, 3.9, -2.4, 0.5, { stairs: [{ side: 's', c: 0, w: 2.4, run: 0.6 }], railH: 0.32 });
  B.at(0, 0.5, -6.2, 0, () => hall(B, { n: 5, bw: 1.15, d: 2.6, hc: 1.5, base: 0, roof: { double: true, type: 'xieshan', color: Y.yellow, hu: 1.2, storey: true, balcony: true }, plaque2: '迎宾阁', lamps: true, name: 'yingbin', steps: false }));
  B.at(0, 0.5, 0, 0, () => {
    teaTable(B, 0, -3.6, 1.05);
    chair(B, -1.4, -4.25, 0.35, 1.05); chair(B, 1.4, -4.25, -0.35, 1.05);
    stool(B, -2.9, -3.3, 1.05); stool(B, 0.8, -2.6, 1.05);
    for (const sx of [-1, 1]) palaceLamp(B, sx * 3.55, -2.75, 0.85);
  });
  for (const sx of [-1, 1]) pot(B, sx * 1.85, -1.95, sx < 0 ? '#f4a9bd' : '#f6d36b', 1.25);
  telescope(B, 2.65, 0.5, -3.45, 0.7); // the envoys' brass telescope on the terrace, pointed out over the lake
  // ---- 院心：宫灯、花树 ----
  for (const sx of [-1, 1]) {
    palaceLamp(B, sx * 2.5, 1.2, 1.0);
    blossomTree(B, sx * 5.2, -3.4, 1.1, { c1: '#f6a0b8', c2: '#fcd5df' });
  }
  // ---- 西：比译处方亭 + 书案；沿岸长廊 ----
  B.at(-8.5, 0, -2.0, 0, () => {
    pavilion(B, { n: 4, r: 1.7, hc: 1.45, base: 0.2, cap: Y.green, name: 'biyi', plaque: '比译处', plaqueBg: '#23463e' });
    desk(B, 0, 0.15, 1.2, 0, { y: 0.2, books: true, scroll: true, cloth: '#2f5f7a' });
    chair(B, 0, -0.42, 0, 0.95, 0.2);
  });
  B.at(-8.5, 0, -2.0, 0, () => B.block(-0.6, -0.11, 0.6, 0.41, 0.04));
  gallery(B, [-11.75, 4.0], [-11.75, -8.9], { w: 1.2, hc: 1.35, cap: Y.green, name: 'gal-w', benchSide: -1 });
  for (const [x, z, s] of [[-6.0, 3.9, 1.0], [-9.8, 4.6, 1.05]]) willow(B, x, z, s);
  rockery(B, -5.6, -5.6, 0.85, { pine: true });
  flowers(B, -10.6, 1.6, -6.0, 4.4, low ? 18 : 40, undefined, 31);
  // ---- 东：垂柳、湖石、石舫、去芦苇丛的小路 ----
  stoneBoat(B, 10.0, -4.5, { cap: Y.green });
  for (const [x, z, s] of [[10.8, -7.9, 1.1], [10.4, -1.0, 1.0], [9.6, 1.6, 0.95], [6.7, 6.5, 1.05], [8.7, 6.7, 0.95]]) willow(B, x, z, s);
  rockery(B, 8.2, -6.8, 0.9);
  rockery(B, 4.9, 5.3, 0.7);
  for (const [x, z, n, s] of [[12.4, 5.2, 9, 1.0], [12.6, 6.4, 8, 0.95], [11.7, 7.3, 7, 0.9], [13.0, 4.4, 6, 0.85], [10.4, 7.8, 6, 0.8], [3.0, 6.6, 6, 0.8], [-4.3, 4.6, 6, 0.8]]) reeds(B, x, z, low ? Math.ceil(n / 2) : n, s);
  flowers(B, 5.2, 2.6, 9.6, 5.6, low ? 14 : 30, ['#f7b6c8', '#ffffff', '#ffe28a'], 37);
  // ---- 北岸：松、竹，给主楼当背景 ----
  for (const [x, z, s] of [[-6.4, -9.4, 1.2], [6.2, -9.4, 1.25], [-9.8, -8.6, 1.0], [9.2, -9.4, 1.0], [-2.2, -9.9, 0.95], [2.8, -10.0, 0.9]]) pine(B, x, z, s);
  bamboo(B, -5.2, -8.4, 7, 1.0); bamboo(B, 5.0, -7.6, 7, 1.0);
  placeTags(B, [['迎宾阁', 0, -6.2, 5.0], ['比译处', -8.5, -2.0, 3.0], ['石舫', 10.0, -4.5, 2.2], ['码头', 0, 8.6, 1.4]]);
}

// ---------- 咸福宫 · 太医院 ----------
function buildTaiyi(B) {
  const K = B.K, low = B.low, WX = 14.6, NZ = -11.6, SZ = 10.6;
  // ---- 地面：夹道条砖、两院方砖、北三所土院 ----
  const G = groundPainter(B, { pad: 3.0, seed: 707 });
  G.bricks({ rect: [G.X0, G.Z0, G.X1, G.Z1] }, { size: 0.62, col: '#b9ac90', v: 0.1 });
  G.bricks({ rect: [-1.85, G.Z0, 1.85, G.Z1] }, { size: 0.36, col: '#c4b89c', v: 0.07 });
  G.fill({ rect: [-0.32, NZ, 0.32, SZ] }, 'rgba(120,100,70,0.12)');
  G.dirt({ poly: [[-14.4, 2.8], [-2.2, 2.8], [-2.2, 10.4], [-14.4, 10.4]] }, '#b8a27c');
  G.bricks({ rect: [-10.3, 4.4, -7.7, 7.9] }, { size: 0.42, col: '#bfb090', v: 0.08 });
  G.bricks({ rect: [-8.7, -4.8, -7.3, -0.6] }, { size: 0.5, col: '#cfc3a6', v: 0.05, stagger: false });
  G.bricks({ rect: [7.3, -6.7, 8.7, -0.8] }, { size: 0.5, col: '#cfc3a6', v: 0.05, stagger: false });
  G.ao([[-16, -13.4, 16, NZ + 0.25], [-16, SZ - 0.2, 16, 13.4], [-16, -13.4, -WX + 0.25, 13.4], [WX - 0.25, -13.4, 16, 13.4],
    [-2.35, -13, -1.65, 11], [1.65, -13, 2.35, 11], [-11.0, -8.1, -5.0, -4.6], [5.0, -9.9, 11.0, -6.6], [-12.1, 7.6, -5.9, 9.6], [5.6, 4.0, 9.4, 6.8], [-14.6, 2.4, -6.6, 2.8]], 0.6, 0.4);
  G.finish({ edge: '#a08c6a' });
  // ---- 外墙、夹道墙、门 ----
  wall(B, [[-WX, NZ], [WX, NZ]], { h: 1.5 });
  wall(B, [[WX, NZ], [WX, SZ]], { h: 1.5 });
  wall(B, [[-WX, SZ], [-WX, NZ]], { h: 1.5 });
  wall(B, [[-WX, SZ], [-1.55, SZ]], { h: 1.3, fade: true, name: 'wall-sw' });
  wall(B, [[1.55, SZ], [WX, SZ]], { h: 1.3, fade: true, name: 'wall-se' });
  B.at(0, 0, SZ, 0, () => gateHall(B, { n: 3, bw: 0.95, d: 1.2, hc: 1.25, base: 0.2, roof: { type: 'xieshan', color: Y.yellow }, name: 'gate', k: 0.9 }));
  const GW = 1.3, gh = GW / 2 + 0.44;
  // 西墙（x=-2）：咸福宫门(z=-1.2)、北三所门(z=6.0)
  wall(B, [[-2, NZ], [-2, -1.2 - gh]], { h: 1.4 });
  wall(B, [[-2, -1.2 + gh], [-2, 6.0 - gh]], { h: 1.4 });
  wall(B, [[-2, 6.0 + gh], [-2, SZ]], { h: 1.4 });
  for (const z of [-1.2, 6.0]) B.at(-2, 0, z, Math.PI / 2, () => wallGate(B, { w: GW, name: z < 0 ? 'gate-xianfu' : 'gate-beisuo' }));
  // 东墙（x=2）：太医院门(z=-1.5)；z∈[5.2,8] 是往东凹进去的拐角
  wall(B, [[2, NZ], [2, -1.5 - gh]], { h: 1.4 });
  wall(B, [[2, -1.5 + gh], [2, 5.2], [4.6, 5.2], [4.6, 8.0], [2, 8.0], [2, SZ]], { h: 1.4 });
  B.at(2, 0, -1.5, -Math.PI / 2, () => wallGate(B, { w: GW, name: 'gate-taiyi', cap: Y.green }));
  // 北三所与咸福宫之间的矮墙
  wall(B, [[-WX, 2.6], [-6.8, 2.6]], { h: 1.1 });
  // ---- 咸福宫：正殿敞着门，里面挂帐子的病床（床正好在 sickbed 点上，床面可站，heightAt = 床面）----
  B.at(-8, 0, -6.3, 0, () => {
    hall(B, { n: 5, bw: 1.0, d: 2.4, hc: 1.35, base: 0.24, porch: 0.4, openBays: 1, walkIn: true, roof: { type: 'xieshan', color: Y.yellow }, plaque: '咸福宫', name: 'xianfu', lamps: true });
    B.at(0, 0.24, 0, 0, () => {
      bed(B, 0, -0.3, 0, { quilt: '#7a6a8a', curtain: '#e9e1d0' });
      sideTable(B, 1.15, -0.62, 0.9);
      jar(B, -1.12, -0.85, 0.7, '#5a3a2c');
      screen(B, -1.95, -0.75, 1.1, 1.2, 0.3);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.circ(sx * 0.78, -0.3 + sz * 0.43, 0.03, 0.12);
      B.raise(-0.74, -0.7, 0.74, 0.1, 0.42);
      B.block(0.93, -0.81, 1.37, -0.43, 0.1);
      B.block(-2.5, -1.0, -1.4, -0.5, 0.1);
    });
  });
  // 院里：老槐、药炉（冒热气）、晾衣架、吉祥缸、宫灯
  locust(B, -11.9, -3.8, 1.45);
  stove(B, -5.9, -3.4, 1.15);
  for (const [x, z, sc] of [[-5.15, -3.75, 0.7], [-6.55, -3.95, 0.6]]) jar(B, x, z, sc, '#6e4a34');
  B.circ(-5.15, -3.75, 0.14); B.circ(-6.55, -3.95, 0.12);
  const sm = smoke(B, -5.9, 0.85, -3.4, { n: low ? 16 : 28, life: 4.2, color: '#f1ede6', rise: 0.36, alpha: 0.38 });
  B.onState('smoke', v => sm.set(v));
  laundry(B, -12.0, 0.6, 2.2, 0.2);
  vat(B, -11.7, -4.3, 0.8); vat(B, -4.3, -4.3, 0.8);
  palaceLamp(B, -10.4, -4.3, 0.95); palaceLamp(B, -5.6, -4.4, 0.95);
  pine(B, -12.8, -10.0, 1.1); pine(B, -3.4, -10.1, 1.0);
  // ---- 北三所：一排低矮的宫女房（门朝北），门前席子 ----
  B.at(-9, 0, 8.7, Math.PI, () => hall(B, { n: 6, bw: 0.92, d: 1.4, hc: 0.95, base: 0.06, porch: 0.25, steps: false, wall: '#a2564a', roof: { type: 'xuanshan', color: Y.grey, H: 0.5 }, name: 'beisuo', fadeBody: true, k: 0.85 }));
  for (const [x, c] of [[-11.9, '#c9b07a'], [-10.5, '#a8925e'], [-8.6, '#c9b07a'], [-7.1, '#bfa874']]) mat(B, x, 7.25, Math.PI / 2, c);
  hangLamp(B, -9, 0.95, 7.85, 0.7);
  well(B, -13.0, 4.3, 0.95);
  jar(B, -12.2, 4.9, 0.9, '#5a4a3c', false); B.circ(-12.2, 4.9, 0.16);
  bamboo(B, -13.6, 8.6, 6, 0.9);
  shrub(B, -3.0, 9.6, 1.1); shrub(B, -5.6, 3.3, 0.9);
  // ---- 太医院：正殿挂匾，殿前案几；东厢；晾药架 ----
  B.at(8, 0, -8.3, 0, () => hall(B, { n: 5, bw: 1.0, d: 2.4, hc: 1.35, base: 0.2, porch: 0.45, roof: { type: 'xieshan', color: Y.green }, plaque: '太医院', plaqueBg: '#23463e', name: 'taiyi', block: false, steps: false, lamps: true }));
  B.block(5.3, -9.85, 10.7, -6.8);
  for (let k = 0; k < 2; k++) B.p('marble', K.BOX, '#e4ddd0', 7.8, 0.05 + k * 0.1, -6.64 + 0.09 * (1 - k), 0.7, 0.1, 0.18 + 0.18 * (1 - k));
  desk(B, 8.8, -6.1, 1.2, 0, { books: true, cloth: '#2f5f7a' });
  B.block(8.2, -6.36, 9.4, -5.84, 0.04);
  chair(B, 8.8, -6.58, 0, 0.95);
  B.at(12.8, 0, -3.4, -Math.PI / 2, () => hall(B, { n: 3, bw: 0.9, d: 1.4, hc: 1.1, base: 0.14, porch: 0.28, roof: { type: 'xuanshan', color: Y.green, H: 0.55 }, name: 'taiyi-e', k: 0.85 }));
  B.block(10.0, -1.9, 11.0, -1.1, 0.28); racks(B, 10.5, -1.5, 0, 3);
  B.block(11.7, 0.6, 12.7, 1.4, 0.28); racks(B, 12.2, 1.0, 0.1, 2);
  for (const [x, z] of [[9.2, -2.6], [5.6, -2.2], [6.4, -3.2]]) { herbTray(B, x, z, 1); B.circ(x, z, 0.32); }
  mortar(B, 4.6, -5.6, 1, 0.4);
  for (const [x, z, sc] of [[12.6, -6.4, 0.9], [13.0, -5.9, 0.7], [3.3, -2.6, 0.8]]) { jar(B, x, z, sc, '#7a5a3a'); B.circ(x, z, 0.16 * sc); }
  for (const sx of [-1, 1]) palaceLamp(B, 8 + sx * 2.7, -5.7, 0.95);
  vat(B, 4.2, -8.2, 0.8);
  blossomTree(B, 4.1, -3.9, 1.05, { c1: '#e8553a', c2: '#f39a6a', leaf: '#4f8a46' });
  blossomTree(B, 12.7, 3.0, 1.05, { c1: '#e8553a', c2: '#f39a6a', leaf: '#4f8a46' });
  pine(B, 3.4, -10.2, 1.0); pine(B, 12.9, -10.1, 1.1);
  // ---- 御药房：门朝北，门口柜台，里面百子柜 ----
  B.at(7.5, 0, 5.4, Math.PI, () => {
    hall(B, { n: 3, bw: 1.0, d: 1.8, hc: 1.15, base: 0.1, porch: 0.4, steps: false, roof: { type: 'xieshan', color: Y.green }, plaque: '御药房', plaqueBg: '#23463e', name: 'pharmacy', fadeBody: true });
    B.group('pharmacy:in', () => { cabinet(B, 0, -0.62, 2.2, 1.0, Math.PI); cabinet(B, -1.15, 0.1, 1.0, 0.9, Math.PI / 2); });
  });
  B.p('wood', K.BOX, '#6a3e28', 7.5, 0.29, 3.86, 1.9, 0.58, 0.42);
  B.p('wood', K.BOX, '#5a3524', 7.5, 0.6, 3.86, 2.0, 0.05, 0.5);
  B.p('bronze', K.cyl(1, 1, 10), '#a8823f', 7.0, 0.66, 3.82, 0.1, 0.02, 0.1);
  B.p('bronze', K.BOX, '#8a6a3a', 7.0, 0.74, 3.82, 0.02, 0.16, 0.02);
  for (let i = 0; i < 4; i++) jar(B, 7.6 + i * 0.22, 3.86, 0.32, ['#4f6a8a', '#7a5a3a', '#eef1f6', '#5a3a2c'][i], true, 0.62);
  B.block(6.55, 3.65, 8.45, 4.07, 0.04);
  hangLamp(B, 7.5, 1.0, 4.1, 0.75);
  // ---- 夹道：宫灯；东边拐角堆着杂物 ----
  for (const [x, z] of [[-1.45, -7.0], [1.45, -7.0], [-1.45, 3.2], [1.45, 3.2]]) palaceLamp(B, x, z, 0.9);
  cart(B, 4.05, 7.45, 0.6);
  for (const [x, z, sc] of [[2.45, 5.6, 0.8], [2.85, 5.55, 0.6], [4.2, 5.65, 0.9]]) { jar(B, x, z, sc, '#6e5a44', sc > 0.7); B.circ(x, z, 0.16 * sc); }
  herbTray(B, 4.15, 6.4, 0.8); B.circ(4.15, 6.4, 0.26);
  shrub(B, 2.4, 7.6, 0.8);
  fallers(B, [-14, -11, 14, 10], 36, 'leaf', ['#9ab05a', '#c0b45a', '#8aa04a']);
  placeTags(B, [['咸福宫', -8, -6.3, 3.0], ['北三所', -9, 8.7, 2.2], ['太医院', 8, -8.3, 3.0], ['御药房', 7.5, 5.4, 2.6]]);
}

// ======================================================================
// 永寿宫、慈宁宫、养心殿 用到的小构件
// ======================================================================
// 地名牌：world3d 读 n / x / y / z（同时带 name，方便别处用）
function placeTags(B, list) { B.places = list.map(([name, x, z, y]) => ({ n: name, name, x, z, y })); }
// 拜垫：厚圆垫，金边，顶上一枚金团花
function cushion(B, x, z, col = '#9e2b23', y = 0) {
  const K = B.K;
  B.p('cloth', K.cyl(1, 1, 20), col, x, y + 0.05, z, 0.3, 0.1, 0.26);
  B.p('cloth', K.SPH, col, x, y + 0.1, z, 0.3, 0.035, 0.26);
  B.p('cloth', K.cyl(1, 1, 20), '#d9a83a', x, y + 0.02, z, 0.305, 0.03, 0.265);
  B.p('cloth', K.cyl(1, 1, 16), '#e9b43c', x, y + 0.137, z, 0.15, 0.006, 0.13);
}
// 掌扇：长柄团扇，立在宝座两侧（扇面朝 +z）
function fan(B, x, z, s = 1, y = 0) {
  const K = B.K;
  B.p('marble', K.cyl(1, 1.1, 10), '#e4ddd0', x, y + 0.04 * s, z, 0.1 * s, 0.08 * s, 0.1 * s);
  B.p('lacquer', K.cyl(1, 1, 8), '#7a2219', x, y + 0.8 * s, z, 0.022 * s, 1.5 * s, 0.022 * s);
  B.p('gold', K.cyl(1, 1, 24), '#c9952e', x, y + 1.62 * s, z, 0.3 * s, 0.03 * s, 0.3 * s, Math.PI / 2, 0, 0);
  B.p('cloth', K.cyl(1, 1, 24), '#b8352a', x, y + 1.62 * s, z + 0.018 * s, 0.26 * s, 0.012 * s, 0.26 * s, Math.PI / 2, 0, 0);
  B.p('gold', K.cyl(1, 1, 16), '#e9b43c', x, y + 1.62 * s, z + 0.026 * s, 0.1 * s, 0.01 * s, 0.1 * s, Math.PI / 2, 0, 0);
}
// 地上的落叶 / 花瓣（画在地面画布上）：以 (x,z) 为心、半径 R，越靠里越密
function litter(G, x, z, R, n, cols) {
  const { g, X, Z, U, r } = G;
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2, d = R * Math.pow(r(), 0.7);
    g.globalAlpha = 0.5 + r() * 0.45;
    g.fillStyle = cols[i % cols.length];
    g.beginPath(); g.ellipse(X(x + Math.cos(a) * d), Z(z + Math.sin(a) * d), U(0.045 + r() * 0.04), U(0.03 + r() * 0.02), r() * 3, 0, Math.PI * 2); g.fill();
  }
  g.globalAlpha = 1;
}
// 御路：大石板，正中一溜雕花御路石
function imperialWay(G, x0, x1, z0, z1, o = {}) {
  G.bricks({ rect: [x0, z0, x1, z1] }, { size: o.size || 0.7, col: o.col || '#e4dac4', v: 0.04, stagger: false, wet: o.wet || 0 });
  const cx = (x0 + x1) / 2, w = (x1 - x0) * 0.2, g = G.g;
  G.fill({ rect: [cx - w, z0 + 0.08, cx + w, z1 - 0.08] }, o.mid || '#ddd2ba');
  g.strokeStyle = 'rgba(150,120,80,0.32)'; g.lineWidth = Math.max(1, G.U(0.025));
  for (let z = z0 + 0.25; z < z1 - 1.0; z += 1.3) {
    g.strokeRect(G.X(cx - w * 0.8), G.Z(z), G.U(w * 1.6), G.U(1.0));
    g.beginPath(); g.ellipse(G.X(cx), G.Z(z + 0.5), G.U(w * 0.45), G.U(0.3), 0, 0, Math.PI * 2); g.stroke();
  }
}
// 影壁：须弥座、砖框、抹灰心、中心花与四个岔角、小瓦顶（两面一样）
function yingbi(B, x, z, w = 3.0, h = 1.7, o = {}) {
  const K = B.K, cap = o.cap || Y.green;
  B.group(o.name || 'yingbi', () => B.at(x, 0, z, o.ry || 0, () => {
    B.p('marble', K.BOX, '#e2dbcd', 0, 0.16, 0, w + 0.24, 0.32, 0.52);
    B.p('marble', K.BOX, '#ece6da', 0, 0.335, 0, w + 0.3, 0.03, 0.58);
    const hb = h - 0.62, yc = 0.35 + hb / 2;
    B.p('brick', K.BOX, '#9b958c', 0, yc, 0, w, hb, 0.36);
    for (const sz of [-1, 1]) {
      B.p('wall', K.BOX, '#ebe3d2', 0, yc, sz * 0.18, w - 0.42, hb - 0.3, 0.02);
      B.p('marble', K.cyl(1, 1, 24), '#d6c9ae', 0, yc, sz * 0.19, 0.32, 0.03, 0.24, Math.PI / 2, 0, 0);
      B.p('marble', K.cyl(1, 1, 24), '#e7dcc6', 0, yc, sz * 0.2, 0.2, 0.03, 0.15, Math.PI / 2, 0, 0);
      for (const cx of [-1, 1]) for (const cy of [-1, 1]) B.p('marble', K.BOX, '#d6c9ae', cx * (w / 2 - 0.4), yc + cy * (hb / 2 - 0.3), sz * 0.19, 0.24, 0.24, 0.02, 0, 0, Math.PI / 4);
    }
    B.p('brick', K.BOX, '#8e877d', 0, h - 0.24, 0, w + 0.12, 0.08, 0.46);
    B.at(0, h - 0.2, 0, 0, () => roof(B, { type: 'xuanshan', W: w + 0.34, D: 0.9, H: 0.28, color: cap, ext: 0.06, ov: 0.2, drop: 0.04, noBoards: true }));
  }));
  B.at(x, 0, z, o.ry || 0, () => B.block(-w / 2 - 0.12, -0.26, w / 2 + 0.12, 0.26));
}
// 石桌 + 四只鼓墩
function stoneTable(B, x, z, s = 1) {
  // round top with a rounded, slightly undercut edge on a turned pedestal; four drum stools with nail rows,
  // bands and four carved oval panels
  const K = B.K, S = (mk, g, col, px, py, pz, sx, sy, sz, rx = 0, ry = 0, rz = 0, o) => B.p(mk, g, col, x + px * s, py * s, z + pz * s, sx * s, sy * s, sz * s, rx, ry, rz, o);
  const top = K.lathe('stTop', [[0, 0.515], [0.43, 0.515], [0.462, 0.524], [0.478, 0.54], [0.482, 0.562], [0.476, 0.58], [0.46, 0.592], [0.42, 0.597], [0, 0.598]], 32);
  const ped = K.lathe('stPed', [[0, 0], [0.25, 0], [0.252, 0.03], [0.238, 0.042], [0.205, 0.056], [0.165, 0.095], [0.135, 0.155], [0.122, 0.235], [0.126, 0.315], [0.142, 0.395], [0.172, 0.455], [0.205, 0.495], [0.218, 0.516], [0, 0.516]], 24);
  S('marble', top, '#ded8cb', 0, 0, 0, 1, 1, 1);
  S('marble', ped, '#d0c9bb', 0, 0, 0, 1, 1, 1);
  S('marble', K.ring(0.1, 24), '#c6bfb1', 0, 0.235, 0, 0.124, 0.124, 0.124, Math.PI / 2, 0, 0);
  const drum = K.lathe('stDrum', [[0, 0], [0.132, 0], [0.138, 0.012], [0.134, 0.03], [0.142, 0.045], [0.156, 0.085], [0.168, 0.14], [0.174, 0.21], [0.168, 0.28], [0.156, 0.335], [0.142, 0.375], [0.134, 0.39], [0.14, 0.402], [0.14, 0.418], [0.12, 0.424], [0, 0.426]], 24);
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2, ca = Math.cos(a), sa = Math.sin(a);
    B.at(x + ca * 0.78 * s, 0, z + sa * 0.78 * s, -a, () => {
      const T = (mk, g, col, px, py, pz, sx, sy, sz, rx = 0, ry = 0, rz = 0) => B.p(mk, g, col, px * s, py * s, pz * s, sx * s, sy * s, sz * s, rx, ry, rz);
      T('marble', drum, '#d7d1c4', 0, 0, 0, 1, 1, 1);
      for (const y of [0.052, 0.372]) T('marble', K.ring(0.14, 24), '#cdc6b8', 0, y, 0, 0.141, 0.141, 0.141, Math.PI / 2, 0, 0);
      if (!B.low) {
        for (const [y, rr] of [[0.068, 0.149], [0.356, 0.149]]) for (let k = 0; k < 14; k++) {
          const b = (k / 14) * Math.PI * 2;
          T('marble', K.ICO0, '#e3ddd1', Math.cos(b) * rr, y, Math.sin(b) * rr, 0.009, 0.009, 0.009);
        }
        for (let k = 0; k < 4; k++) { // four oval panels, sunk and framed
          const b = (k / 4) * Math.PI * 2 + Math.PI / 4, cb = Math.cos(b), sb = Math.sin(b);
          T('marble', K.SPH, '#aaa395', cb * 0.163, 0.21, sb * 0.163, 0.05, 0.07, 0.014, 0, Math.PI / 2 - b, 0);
          T('marble', K.ring(0.09, 20), '#e2dccf', cb * 0.172, 0.21, sb * 0.172, 0.054, 0.074, 0.054, 0, Math.PI / 2 - b, 0);
        }
      }
    });
    B.circ(x + ca * 0.78 * s, z + sa * 0.78 * s, 0.17 * s, 0.12);
  }
  B.circ(x, z, 0.48 * s, 0.2);
}
// 花池：汉白玉矮沿圈一方花土（花土在地面画布上先画好）
function curb(B, x0, z0, x1, z1, h = 0.2, t = 0.1) {
  const K = B.K, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, W = x1 - x0, D = z1 - z0;
  for (const z of [z0 + t / 2, z1 - t / 2]) B.p('marble', K.BOX, '#e4ddd0', cx, h / 2, z, W, h, t);
  for (const x of [x0 + t / 2, x1 - t / 2]) B.p('marble', K.BOX, '#e4ddd0', x, h / 2, cz, t, h, D - 2 * t);
  B.block(x0, z0, x1, z1, 0.12);
}
// 牡丹丛：一团绿叶，上面几朵大花
function peony(B, x, z, s = 1, col = '#e8558a') {
  const K = B.K, r = rng(Math.round(x * 37 + z * 19) + 3);
  B.bloom(x, z, 0.25 * s, 0.44 * s);
  shrub(B, x, z, s * 0.9, '#4f7f3e', 0.05);
  for (let i = 0; i < 5; i++) { const a = i * 1.3 + r(), d = (0.08 + r() * 0.14) * s; B.p('leaf', K.ICO1, i % 2 ? col : '#f4c6d6', x + Math.cos(a) * d, (0.36 + r() * 0.08) * s, z + Math.sin(a) * d, 0.08 * s, 0.06 * s, 0.08 * s, 0, r() * 3, 0, { w: 0.2 }); }
}
// 琉璃门：随墙门。两垛红墙身嵌琉璃岔角，绿琉璃额枋，黄琉璃歇山顶；门扇向内开
function liuliGate(B, o = {}) {
  const K = B.K, w = o.w || 1.7, h = o.h || 2.0, th = o.th || 0.7, cap = o.cap || Y.yellow, pw = 0.7, W = w + 2 * pw;
  const nm = o.name || 'gate';
  B.group(nm + ':body', () => {
    for (const sx of [-1, 1]) {
      const cx = sx * (w / 2 + pw / 2);
      B.p('marble', K.BOX, '#e2dbcd', cx, 0.2, 0, pw + 0.08, 0.4, th + 0.1);
      B.p('wall', K.BOX, '#b3402f', cx, 0.4 + (h - 0.4) / 2, 0, pw, h - 0.4, th);
      for (const sz of [-1, 1]) {
        B.p('lacquer', K.BOX, '#2f7d5b', cx, 0.4 + (h - 0.4) * 0.52, sz * (th / 2 + 0.01), 0.34, 0.34, 0.02, 0, 0, Math.PI / 4);
        B.p('lacquer', K.BOX, '#e0a526', cx, 0.4 + (h - 0.4) * 0.52, sz * (th / 2 + 0.022), 0.15, 0.15, 0.02, 0, 0, Math.PI / 4);
      }
      B.at(sx * (w / 2 - 0.02), 0.1, -th / 2 + 0.04, -sx * 1.35, () => B.p('door', K.BOX, '#ffffff', -sx * (w / 4 - 0.01), (h - 0.6) / 2, 0, w / 2 - 0.02, h - 0.6, 0.05, 0, 0, 0, { uvr: UVR.gate }));
      if (!B.low) B.p('marble', K.BOX, '#d9d1c2', sx * (w / 2 + 0.06), 0.16, th / 2 + 0.16, 0.14, 0.32, 0.32);
    }
    B.p('marble', K.BOX, '#ddd5c6', 0, 0.05, 0, w, 0.1, th + 0.1);
    B.p('wall', K.BOX, '#b3402f', 0, h - 0.22, 0, w + 0.02, 0.44, th);
    B.p('lacquer', K.BOX, '#2f7d5b', 0, h + 0.05, 0, W + 0.1, 0.12, th + 0.12);
    B.p('lacquer', K.BOX, '#e0a526', 0, h - 0.025, 0, W + 0.06, 0.04, th + 0.14);
    B.p('lacquer', K.BOX, '#2f7d5b', 0, h + 0.16, 0, W + 0.24, 0.1, th + 0.3);
    if (o.plaque) plaque(B, o.plaque, 0, h - 0.24, th / 2 + 0.05, Math.min(1.0, w * 0.6), { tilt: 0, bg: o.plaqueBg });
  });
  B.group(nm + ':roof', () => B.at(0, h + 0.21, 0, 0, () => roof(B, { type: 'xieshan', W: W + 0.7, D: th + 1.0, H: 0.62, color: cap, ov: 0.3 })));
  for (const sx of [-1, 1]) B.block(sx * (w / 2 + 0.02), -th / 2, sx * (W / 2), th / 2, 0.2);
}

// ---------- 永寿宫（你自己的宫，雨后初晴）----------
// After-rain eave drips: a bead gathers on the eave edge, lets go, falls and ends in a tiny splash.
// lines: [x0, z0, x1, z1, eave height, landing height]
function eaveDrips(B, lines) {
  const r = rng(97), slots = [];
  for (const [x0, z0, x1, z1, top, land] of lines) {
    const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(2, Math.round(L * (B.low ? 0.7 : 1.4)));
    for (let i = 0; i < n; i++) { const k = (i + 0.2 + r() * 0.6) / n; slots.push({ x: x0 + (x1 - x0) * k, z: z0 + (z1 - z0) * k, top, land, st: 0, w: r() * 4, y: top, vy: 0, age: 0 }); }
  }
  // two layers: streaks for the falling drops, flattened rings where they land
  const T = B.T, P = particleSystem(B, slots.length, B.K.drop), Q = particleSystem(B, slots.length, B.K.ripple);
  const day = new T.Color('#ffffff'), nite = new T.Color('#8a96b4'), c = day.clone();
  B.onNight(v => c.copy(v ? nite : day));
  slots.forEach((s, i) => { P.pos.set([s.x, s.top, s.z], i * 3); Q.pos.set([s.x, s.land + 0.015, s.z], i * 3); P.col[i * 4 + 3] = 0; Q.col[i * 4 + 3] = 0; P.size[i] = 0.05; Q.size[i] = 0.1; });
  B.onUpdate((t, dt) => {
    dt = Math.min(dt, 0.05);
    for (let i = 0; i < slots.length; i++) {
      const s = slots[i], j = i * 4;
      if (s.st === 0) { // a bead swelling on the tile end
        s.w -= dt;
        if (s.w < 0.6) { const k = 1 - Math.max(0, s.w) / 0.6; P.pos[i * 3 + 1] = s.top - 0.02 * k; P.size[i] = 0.06 + k * 0.07; P.col.set([c.r, c.g, c.b, 0.55 + 0.4 * k], j); } else P.col[j + 3] = 0;
        if (s.w <= 0) { s.st = 1; s.y = s.top; s.vy = 0.4; }
      } else if (s.st === 1) { // falling: the streak stretches as it speeds up
        s.vy += 8 * dt; s.y -= s.vy * dt;
        if (s.y <= s.land) { s.st = 2; s.age = 0; s.y = s.land; P.col[j + 3] = 0; }
        else { P.pos[i * 3 + 1] = s.y + 0.03; P.size[i] = 0.16 + Math.min(0.26, s.vy * 0.06); P.col.set([c.r, c.g, c.b, 1], j); }
      } else { // ripple: widens and fades
        s.age += dt; const k = Math.min(1, s.age / 0.55);
        Q.size[i] = 0.12 + Math.sqrt(k) * 0.55; Q.col.set([c.r, c.g, c.b, 0.85 * (1 - k) * (1 - k)], j);
        if (k >= 1) { s.st = 0; s.w = 1.0 + r() * 3.0; Q.col[j + 3] = 0; }
      }
    }
    P.flush(); Q.flush();
  });
}
// Coastlines for the study globe, [lon, lat], rough but recognisable; SEA polygons are cut back out of the land
const GLOBE_LAND = [
  [[-9, 39], [-9, 43], [-2, 43.5], [-4.5, 48], [2, 51], [8, 54], [14, 54], [20, 55], [21, 57], [24, 59.5], [29, 60], [32, 64], [34, 66], [40, 66.5], [44, 68], [60, 69], [70, 73], [80, 73], [100, 77], [115, 74], [130, 72], [150, 71], [170, 70], [180, 68], [180, 65], [170, 60], [160, 58], [155, 52], [143, 50], [140, 47], [135, 43], [131, 42.5], [129.5, 41], [129.5, 37.5], [129, 35], [127, 34.5], [126, 35], [126.5, 37.5], [125, 39.5], [122, 40.5], [121, 39], [118, 39], [120, 37.5], [122.5, 37], [119, 35], [121, 32], [122, 30], [120, 26], [116, 23], [110, 21], [108, 17], [109, 12], [105, 9], [103, 1], [101, 3], [100, 7], [98, 10], [98, 16], [94, 17], [92, 22], [88, 22], [80, 15], [78, 8], [76, 10], [73, 17], [72, 21], [67, 25], [61, 25], [57, 26], [56, 27], [52, 29], [48, 30], [50, 25], [56, 24], [59, 22], [55, 17], [45, 13], [43, 15], [39, 21], [35, 28], [34, 31], [36, 36], [30, 36], [26, 38], [26, 40], [22, 37], [21, 40], [19, 42], [13, 45], [12, 44], [16, 41], [18, 40], [15, 38], [15, 40], [12, 42], [10, 43.5], [8, 44], [3, 43], [0, 39], [-2, 36.7], [-6, 36], [-9, 39]],
  [[5, 58], [10, 59], [11, 58.5], [13, 55.5], [17, 57], [19, 60], [17, 62], [21, 64], [24, 65.8], [28, 71], [20, 70], [14, 67], [12, 65], [7, 62.5], [5, 60], [5, 58]],
  [[-17, 21], [-16, 28], [-10, 30], [-6, 35.8], [0, 35.8], [10, 37], [11, 33], [20, 31], [25, 31.5], [32, 31], [34, 28], [36, 22], [39, 16], [43, 12], [51, 11.5], [48, 5], [42, -2], [40, -10], [40, -15], [35, -24], [32, -29], [27, -33], [20, -35], [18, -32], [15, -27], [12, -18], [13, -10], [12, -5], [9, 0], [9, 4], [5, 6], [-2, 5], [-8, 4.5], [-12, 7.5], [-15, 11], [-17, 15], [-17, 21]],
  [[44, -25], [47, -25], [50, -15], [49, -12], [44, -17]],
  [[-168, 66], [-162, 70], [-156, 71], [-140, 70], [-128, 70], [-115, 68], [-95, 68], [-85, 70], [-80, 63], [-90, 57], [-82, 53], [-78, 58], [-70, 60], [-64, 57], [-56, 52], [-60, 47], [-66, 44], [-70, 42], [-74, 40], [-76, 35], [-81, 31], [-80, 25.5], [-82, 27], [-84, 30], [-89, 30], [-94, 29.5], [-97, 26], [-97, 21], [-94, 18.5], [-91, 19], [-87, 21], [-88, 16], [-83, 15], [-83, 10], [-79, 9], [-80, 7.5], [-85, 11], [-87, 13], [-92, 15], [-97, 16], [-105, 20], [-110, 24], [-115, 30], [-117, 32.5], [-120, 34.5], [-124, 40], [-124, 46], [-125, 49], [-130, 54], [-135, 58], [-140, 60], [-147, 61], [-154, 59], [-158, 57], [-162, 55], [-158, 59], [-162, 60], [-165, 62], [-168, 66]],
  [[-80, 8], [-77, 8.5], [-72, 12], [-63, 10.7], [-58, 7], [-52, 5], [-50, 0], [-44, -2.5], [-35, -5], [-35, -9], [-39, -15], [-41, -22], [-48, -26], [-53, -33], [-58, -38], [-62, -39], [-65, -42], [-68, -50], [-69, -55], [-74, -52], [-74, -45], [-73, -37], [-71, -30], [-70, -18], [-76, -14], [-81, -6], [-80, -2], [-80, 1], [-78, 3], [-77, 7], [-80, 8]],
  [[114, -22], [122, -18], [129, -15], [136, -12], [137, -16], [141, -12], [143, -14], [146, -19], [153, -25], [153, -29], [150, -36], [146, -39], [141, -38], [138, -35], [135, -35], [131, -31.5], [124, -34], [118, -35], [115, -33], [114, -27], [114, -22]],
  [[-73, 78], [-60, 82], [-30, 83.5], [-20, 81], [-20, 72], [-26, 68], [-40, 65], [-44, 60], [-50, 62], [-54, 67], [-58, 75], [-73, 78]],
  [[-5, 50], [1.5, 51], [0, 53.5], [-2, 56], [-3, 58.5], [-6, 58], [-5, 55], [-3, 54], [-4.5, 52], [-5, 50]],
  [[-10, 51.5], [-6, 52], [-6, 54.5], [-8, 55], [-10, 54], [-10, 51.5]],
  [[130, 31], [131, 34], [135, 34], [140, 35], [141, 38], [142, 40], [140, 41], [139, 38], [136, 36], [132, 35], [130, 33], [130, 31]],
  [[109, 2], [111, -3], [116, -4], [118, 1], [117, 7], [115, 5], [111, 2], [109, 2]],
  [[95, 5], [98, 4], [104, -2], [106, -6], [102, -4], [96, 2], [95, 5]],
  [[131, -1], [138, -2], [146, -6], [150, -10], [143, -9], [138, -8], [132, -3], [131, -1]],
  [[-24, 64], [-14, 64.5], [-15, 66.3], [-22, 66.4], [-24, 64]],
  [[120, 22], [122, 25], [121.5, 22.5]],
  [[-180, -70], [-120, -73], [-60, -64], [0, -70], [60, -67], [120, -66], [180, -70], [180, -90], [-180, -90]],
];
const GLOBE_SEA = [[[28, 41], [28, 44], [31, 46.5], [36, 45], [39, 47], [41, 42], [36, 41.5], [28, 41]], [[47, 45], [50, 47], [53, 45], [54, 40], [54, 37], [50, 37], [49, 40], [47, 43], [47, 45]]];
function globeTex(T, W) {
  const cv = document.createElement('canvas'); cv.width = W; cv.height = W / 2;
  const g = cv.getContext('2d'), X = lon => ((lon + 180) / 360) * W, Y = lat => ((90 - lat) / 180) * (W / 2);
  const sea = g.createLinearGradient(0, 0, 0, W / 2); sea.addColorStop(0, '#2d6478'); sea.addColorStop(0.5, '#3f8aa0'); sea.addColorStop(1, '#2d6478');
  g.fillStyle = sea; g.fillRect(0, 0, W, W / 2);
  g.strokeStyle = 'rgba(236,214,150,0.4)'; g.lineWidth = Math.max(1, W / 512);
  for (let lon = -180; lon <= 180; lon += 30) { g.beginPath(); g.moveTo(X(lon), 0); g.lineTo(X(lon), W / 2); g.stroke(); }
  for (let lat = -60; lat <= 60; lat += 30) { g.beginPath(); g.moveTo(0, Y(lat)); g.lineTo(W, Y(lat)); g.stroke(); }
  const shape = (poly, fill, line) => { g.beginPath(); poly.forEach(([lo, la], i) => (i ? g.lineTo(X(lo), Y(la)) : g.moveTo(X(lo), Y(la)))); g.closePath(); g.fillStyle = fill; g.fill(); if (line) { g.strokeStyle = line; g.lineWidth = Math.max(1, W / 320); g.stroke(); } };
  for (const p of GLOBE_LAND) shape(p, '#ead9ad', '#8a6438');
  for (const p of GLOBE_SEA) shape(p, '#3f88a0', '#8a6438');
  g.strokeStyle = 'rgba(176,58,40,0.75)'; g.lineWidth = Math.max(1, W / 360); g.beginPath(); g.moveTo(0, Y(0)); g.lineTo(W, Y(0)); g.stroke(); // the equator in red
  const tex = new T.CanvasTexture(cv); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 4;
  return tex;
}
// A European terrestrial globe on a carved rosewood stand (the court kept several): teal seas, parchment continents,
// a gilt horizon ring and a brass meridian ring round a tilted axis. (x, y, z): foot of the stand; y = floor height
function globe(B, x, y, z, ry = 0, s = 1) {
  const K = B.K, T = B.T, R = 0.15 * s, H = 0.56 * s, yaw = 0.75;
  B.at(x, y, z, ry, () => {
    const leg = K.lathe('globeStand', [[0, 0], [0.16, 0], [0.165, 0.02], [0.13, 0.04], [0.06, 0.07], [0.045, 0.12], [0.06, 0.2], [0.045, 0.3], [0.04, 0.36], [0.07, 0.38], [0.075, 0.395], [0, 0.4]], 16);
    B.p('lacquer', leg, '#4a2418', 0, 0, 0, s, s, s);
    for (let i = 0; i < 4; i++) { // four curved arms carry the horizon ring
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4, ca = Math.cos(a), sa = Math.sin(a);
      B.beam('wood', [ca * 0.05 * s, 0.39 * s, sa * 0.05 * s], [ca * (R + 0.02 * s), H - 0.01 * s, sa * (R + 0.02 * s)], 0.009 * s, '#4a2418');
    }
    B.p('gold', K.ring(0.07, 40), '#d8a843', 0, H, 0, R + 0.035 * s, R + 0.035 * s, R + 0.035 * s, Math.PI / 2, 0, 0);
    B.p('gold', K.ring(0.05, 40), '#c9952e', 0, H, 0, R + 0.014 * s, R + 0.014 * s, R + 0.014 * s, 0, yaw, 0);
    B.p('gold', K.SPH, '#d8a843', 0, H + R + 0.03 * s, 0, 0.012 * s, 0.012 * s, 0.012 * s);
    B.circ(0, 0, 0.2 * s);
  });
  const tex = globeTex(T, B.low ? 256 : 512), mat = new T.MeshStandardMaterial({ map: tex, roughness: 0.42, metalness: 0.05 });
  const geo = new T.SphereGeometry(R, 36, 22), pivot = new T.Group(), tilt = new T.Group(), ball = new T.Mesh(geo, mat);
  pivot.position.set(x, y + H, z); pivot.rotation.y = ry + yaw; tilt.rotation.z = 0.41; ball.rotation.y = -2.2; // axis tilted in the meridian ring; Asia and Europe turned toward the room
  ball.castShadow = true; ball.receiveShadow = true; ball.name = 'globe';
  tilt.add(ball); pivot.add(tilt); B.root.add(pivot);
  B.disposers.push(() => { tex.dispose(); geo.dispose(); mat.dispose(); });
}
// Potted pomegranate (a palace favourite, for many sons): a big blue-and-white jar, a gnarled trunk and a rounded
// crown of small leaves dotted with scarlet flowers
function potTree(B, x, z, s = 1, o = {}) {
  const K = B.K, r = rng(Math.round(x * 11 + z * 5) + 3), fl = o.flower || '#e5462a';
  B.bloom(x, z, 0.3 * s, 1.0 * s);
  B.at(x, 0, z, o.ry || 0, () => {
    const jar = K.lathe('potTreeJar', [[0, 0], [0.16, 0], [0.18, 0.02], [0.23, 0.12], [0.245, 0.22], [0.232, 0.3], [0.212, 0.34], [0.228, 0.36], [0.228, 0.385], [0, 0.385]], 22);
    B.p('matte', jar, '#eef1f6', 0, 0, 0, s, s, s);
    for (const [y, h, rr] of [[0.045, 0.03, 0.195], [0.2, 0.05, 0.247], [0.37, 0.02, 0.23]]) B.p('matte', K.cyl(1, 1, 22), '#3b5ba5', 0, y * s, 0, rr * s, h * s, rr * s);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; B.p('matte', K.SPH, '#3b5ba5', Math.cos(a) * 0.236 * s, 0.13 * s, Math.sin(a) * 0.236 * s, 0.03 * s, 0.03 * s, 0.012 * s, 0, -a + Math.PI / 2, 0, { ao: false }); }
    B.p('matte', K.cyl(1, 1, 16), '#4e4034', 0, 0.375 * s, 0, 0.21 * s, 0.02 * s, 0.21 * s);
    const t0 = [0, 0.37 * s, 0], t1 = [0.04 * s, 0.62 * s, 0.02 * s], t2 = [-0.02 * s, 0.84 * s, 0];
    B.beam('bark', t0, t1, 0.036 * s, '#5a4636'); B.beam('bark', t1, t2, 0.028 * s, '#5a4636');
    const C = [0, 1.0 * s, 0];
    for (let i = 0; i < 3; i++) { const a = i * 2.1 + 0.4; B.beam('bark', t2, [Math.cos(a) * 0.17 * s, 0.98 * s, Math.sin(a) * 0.17 * s], 0.016 * s, '#5a4636'); }
    for (let i = 0; i < 11; i++) {
      const a = i * 2.4 + r(), e = (r() - 0.3) * 1.1, d = 0.2 * s, sc = (0.13 + r() * 0.05) * s;
      B.p('leaf', K.ICO1, i % 3 ? '#4e7d3a' : '#5d8c44', C[0] + Math.cos(a) * Math.cos(e) * d, C[1] + Math.sin(e) * d * 0.8, C[2] + Math.sin(a) * Math.cos(e) * d, sc, sc * 0.82, sc, r(), r() * 3, 0, { w: 0.15 });
    }
    for (let i = 0; i < 14; i++) {
      const a = i * 2.2 + r() * 0.5, e = (r() - 0.2) * 1.2, d = 0.3 * s;
      B.p('leaf', K.ICO1, fl, Math.cos(a) * Math.cos(e) * d, C[1] + Math.sin(e) * d * 0.75, Math.sin(a) * Math.cos(e) * d, 0.028 * s, 0.032 * s, 0.028 * s, 0, 0, 0, { w: 0.2 });
    }
    B.circ(0, 0, 0.26 * s);
  });
}
function buildYongshou(B) {
  const K = B.K, low = B.low, EX = 12.2, NZ = -9.4, SZ = 8.6, HZ = -6.7, HD = 2.2, MY = 0.3;
  const HF = HZ + HD / 2, MZ0 = HF + 0.34, MZ1 = -4.2;
  // ---- 地面：冷灰石板，雨后微湿（一块块水渍 + 低粗糙度），几洼积水映着天光 ----
  const G = groundPainter(B, { pad: 3.0, seed: 515 });
  G.bricks({ rect: [G.X0, G.Z0, G.X1, G.Z1] }, { size: 0.62, col: '#a7a399', v: 0.09, wet: 0.25 });
  imperialWay(G, -1.0, 1.0, MZ1 + 0.4, SZ + 1.4, { size: 0.8, col: '#bdb8ac', mid: '#b5b0a4', wet: 0.3 });
  G.bricks({ rect: [-8.1, 2.9, -1.0, 3.7] }, { size: 0.4, col: '#b3aea3', v: 0.05, wet: 0.3 });
  for (const sx of [-1, 1]) G.bricks({ rect: sx < 0 ? [-8.6, -3.0, -6.8, -1.8] : [6.8, -3.0, 8.6, -1.8] }, { size: 0.4, col: '#b3aea3', v: 0.05, wet: 0.3 });
  litter(G, -4, -2, 2.6, low ? 160 : 380, ['#f7b6c8', '#fbd3de', '#ffffff', '#f49ab0']);
  litter(G, 6.2, 5.6, 1.8, low ? 50 : 120, ['#e7b3d6', '#f6e2ee', '#d98cc0']);
  for (const sx of [-1, 1]) G.dirt({ rect: sx < 0 ? [-5.4, 6.1, -3.1, 7.4] : [3.1, 6.1, 5.4, 7.4] }, '#6f5a42');
  G.ao([[-3.7, -8.2, 3.7, -4.2], [-16, -13, 16, NZ + 0.25], [-16, SZ - 0.2, 16, 13], [-16, -13, -EX + 0.25, 13], [EX - 0.25, -13, 16, 13],
    [-10.5, -4.4, -8.1, -0.4], [8.1, -4.4, 10.5, -0.4], [-11.6, -0.4, -10.2, 8.4], [10.2, -0.4, 11.6, 8.4], [-9.1, -0.3, -5.9, 2.9]], 0.6, 0.38);
  // puddles: a darker damp halo soaks the stone round each one before the ground canvas is finished
  const PUD = [[2.4, 3.3, 0.9, 0.5], [-2.8, 0.9, 0.7, 0.38], [3.3, 5.3, 0.6, 0.32], [-5.0, 5.4, 0.8, 0.42], [1.6, -2.9, 0.5, 0.28], [6.2, -0.2, 0.55, 0.3], [-6.2, -3.6, 0.5, 0.26]];
  for (const [x, z, a, b] of PUD) {
    const g = G.g; g.save(); g.translate(G.X(x), G.Z(z)); g.scale(1, b / a);
    const gr = g.createRadialGradient(0, 0, G.U(a * 0.6), 0, 0, G.U(a * 1.45));
    gr.addColorStop(0, 'rgba(48,56,62,0.3)'); gr.addColorStop(1, 'rgba(48,56,62,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, G.U(a * 1.45), 0, Math.PI * 2); g.fill(); g.restore();
  }
  G.finish({ edge: '#8f8a80', rough: 0.55, env: 1.3 });
  for (const [x, z, a, b] of PUD) waterMesh(B, { kind: 'ellipse', x, z, a, b }, { y: 0.012, color: '#62696b', opacity: 0.6, list: false });
  // ---- 院墙、垂花门、门内影壁 ----
  wall(B, [[-EX, NZ], [EX, NZ]], { h: 1.45 });
  wall(B, [[EX, NZ], [EX, SZ]], { h: 1.45 });
  wall(B, [[-EX, SZ], [-EX, NZ]], { h: 1.45 });
  wall(B, [[-EX, SZ], [-1.05, SZ]], { h: 1.3, fade: true, name: 'wall-sw' });
  wall(B, [[1.05, SZ], [EX, SZ]], { h: 1.3, fade: true, name: 'wall-se' });
  B.at(0, 0, SZ, 0, () => chuihuamen(B, { W: 2.0, hc: 1.75, cap: Y.green, plaque: '永寿门', name: 'gate' }));
  for (const sx of [-1, 1]) pot(B, sx * 2.2, 7.2, sx < 0 ? '#f49ab0' : '#f6d36b', 1.25);
  // ---- 正殿：五开间带前廊，台明前接一方矮月台，座就摆在前檐下 ----
  B.at(0, 0, HZ, 0, () => hall(B, { n: 5, bw: 1.15, d: HD, hc: 1.5, base: MY, porch: 0.42, roof: { type: 'xieshan', color: Y.yellow }, plaque: '永寿宫', name: 'hall', block: false, steps: false, lamps: true }));
  B.block(-3.4, HZ - HD / 2 - 0.34, 3.4, HF - 0.1);
  for (const sx of [-1, 1]) B.block(sx * 2.3, HF - 0.1, sx * 3.4, MZ0);
  B.p('marble', K.BOX, '#e6e0d3', 0, MY / 2, (MZ0 + MZ1) / 2, 4.6, MY, MZ1 - MZ0);
  B.p('marble', K.BOX, '#efe9de', 0, MY - 0.015, (MZ0 + MZ1 + 0.03) / 2, 4.66, 0.03, MZ1 - MZ0 + 0.03);
  for (let s = 0; s < 3; s++) B.p('marble', K.BOX, '#e4ddd0', 0, MY * (s + 0.5) / 3, MZ1 + 0.15 * (3 - s) / 2, 1.8, MY / 3, 0.15 * (3 - s));
  B.raise(-2.3, HF - 0.1, 2.3, MZ1, MY);
  B.ramp(-0.9, MZ1, 0.9, MZ1 + 0.45, MY, 0);
  B.seg(-2.3, MZ1, -0.95, MZ1, 0.04); B.seg(0.95, MZ1, 2.3, MZ1, 0.04);
  for (const sx of [-1, 1]) B.seg(sx * 2.3, MZ0, sx * 2.3, MZ1, 0.04);
  B.at(0, MY, 0, 0, () => {
    B.p('cloth', K.BOX, '#7a4a6a', 0, 0.006, -5.05, 2.2, 0.01, 0.9, 0, 0, 0, { ao: false });
    B.p('cloth', K.BOX, '#d9a83a', 0, 0.004, -5.05, 2.3, 0.006, 1.0, 0, 0, 0, { ao: false });
    throne(B, 0, -5.28, 0.74);
    for (const sx of [-1, 1]) { sideTable(B, sx * 0.78, -5.3, 0.85, false); pot(B, sx * 1.95, -4.62, sx < 0 ? '#f4a9bd' : '#ffffff', 1.15); }
  });
  // ---- 东西配殿 + 沿墙游廊 ----
  for (const sx of [-1, 1]) {
    B.at(sx * 9.3, 0, -2.4, -sx * Math.PI / 2, () => hall(B, { n: 3, bw: 1.0, d: 1.6, hc: 1.25, base: 0.16, porch: 0.3, roof: { type: 'xieshan', color: Y.yellow }, name: sx < 0 ? 'side-w' : 'side-e' }));
    gallery(B, [sx * 10.9, 8.0], [sx * 10.9, -0.2], { w: 1.1, hc: 1.35, cap: Y.green, name: sx < 0 ? 'gal-w' : 'gal-e', benchSide: sx });
  }
  // ---- 西南角书房亭：书案朝南，人坐案后（desk 点），study 点在案前 ----
  B.at(-7.5, 0, 1.3, 0, () => {
    pavilion(B, { n: 4, r: 1.55, hc: 1.45, base: 0.12, cap: Y.green, plaque: '书房', plaqueW: 0.66, name: 'study', bench: false });
    desk(B, 0, 0.35, 1.2, 0, { y: 0.12, books: true, cloth: '#3f6f5a', scroll: true });
    B.block(-0.6, 0.09, 0.6, 0.61, 0.04);
    chair(B, 0, -0.12, 0, 0.95, 0.12);
    B.at(0, 0.12, -0.86, 0, () => cabinet(B, 0, 0, 1.1, 0.85, 0));
    B.block(-0.57, -1.08, 0.57, -0.64, 0.04);
  });
  bamboo(B, -9.4, 5.6, 7, 1.0);
  rock(B, -8.7, 0.1, 6.3, 0.42, '#8f8d86', 0.6, 2); rock(B, -9.9, 0.06, 4.6, 0.3, '#9a978c', 1.4, 3);
  // ---- 海棠（盛开、落花）、金鱼缸 ----
  B.group('haitang', () => blossomTree(B, -4, -2, 1.4, { c1: '#f27fa0', c2: '#fbc4d4', leaf: '#6f9e52' }), true);
  vat(B, 4, -2.2, 1.15, { fish: true, water: '#2f5f66' });
  // ---- 玉兰、松、花坛、宫灯 ----
  B.group('yulan', () => blossomTree(B, 6.2, 5.6, 1.2, { c1: '#d98cc0', c2: '#f4dcea', leaf: '#7aa35a' }), true);
  for (const sx of [-1, 1]) {
    const x0 = sx < 0 ? -5.4 : 3.1;
    curb(B, x0, 6.1, x0 + 2.3, 7.4);
    for (const [dx, dz, c] of [[0.5, 0.45, '#e8558a'], [1.15, 0.85, '#f2f0ea'], [1.8, 0.42, '#c9407a'], [0.55, 1.0, '#f6d36b'], [1.75, 0.98, '#e8558a']]) peony(B, x0 + dx, 6.1 + dz, 0.95, c);
  }
  stoneTable(B, 5.8, 2.6, 1.0);
  for (const sx of [-1, 1]) {
    pine(B, sx * 11.2, -7.8, 1.15);
    for (const z of [3.6, 0.6]) palaceLamp(B, sx * 2.3, z, 0.95);
    crane(B, sx * 2.85, -4.75, 0.9, sx * 0.25);
    pot(B, sx * 3.7, -3.7, sx < 0 ? '#e8553a' : '#f6d36b', 1.2);
  }
  B.group('trees-out', () => {
    for (const [x, z, s] of [[-7.6, -10.2, 1.1], [-1.8, -10.4, 1.0], [4.6, -10.3, 1.1], [10.4, -10.1, 1.05]]) pine(B, x, z, s, { block: false });
    for (const [x, z] of [[-13.2, -3.6], [13.2, -3.0], [-13.2, 4.8], [13.2, 5.2]]) willow(B, x, z, 1.0, { block: false });
  }, false);
  fallers(B, [-6.6, -4.6, -1.4, 0.6], 44, 'petal', ['#ffc4d2', '#ffe0e8', '#ffffff']);
  // ---- lived-in touches: potted pomegranates along the way, a globe in the study (she learns the foreign tongue), a thrush by the east walk ----
  for (const sx of [-1, 1]) potTree(B, sx * 1.6, 2.1, 1.0);
  globe(B, -6.6, 0.12, 0.8, 0, 1.0);
  cageStand(B, 9.2, 5.0, Math.PI, 'hwamei');
  // ---- rain still dripping from the eaves ----
  // drip lines sit just outside each roof's lowest eave edge (measured from the built roofs): hall (skipping the throne carpet), gate, side halls, galleries, study
  eaveDrips(B, [[-3.5, -4.95, -2.35, -4.95, 1.82, 0.02], [-2.25, -4.95, -1.25, -4.95, 1.82, MY], [1.25, -4.95, 2.25, -4.95, 1.82, MY], [2.35, -4.95, 3.5, -4.95, 1.82, 0.02], [-1.25, 7.55, 1.25, 7.55, 1.84, 0.08],
    [-7.88, -4.5, -7.88, -0.3, 1.43, 0.02], [7.88, -4.5, 7.88, -0.3, 1.43, 0.02], [-10.0, -0.25, -10.0, 8.0, 1.46, 0.02], [10.0, -0.25, 10.0, 8.0, 1.46, 0.02],
    [-9.1, 3.04, -5.9, 3.04, 1.52, 0.06], [-5.76, -0.3, -5.76, 2.9, 1.52, 0.02]]);
  placeTags(B, [['永寿宫', 0, HZ, 3.4], ['书房', -7.5, 1.3, 3.0], ['西配殿', -9.3, -2.4, 2.6], ['东配殿', 9.3, -2.4, 2.6]]);
}

// ---------- 慈宁宫（太后，秋日）----------
// ---- autumn chrysanthemums ----
// one flower head: a cup of thin outer petals round a tight upright inner tuft and a small centre. (x, y, z): its base
function mumHead(B, x, y, z, s, col, r) {
  const T = B.T, K = B.K, no = B.low ? 7 : 12, ni = B.low ? 0 : 7, c2 = vary(T, col, r, 0.1);
  const petal = (a, el, L, w, c, dy) => B.at(x, y + dy, z, a, () => B.p('leaf', K.BOX, c, 0, Math.sin(el) * L / 2, 0.012 * s + Math.cos(el) * L / 2, w, 0.006 * s, L, -el, 0, 0, { w: 0.3 }));
  for (let i = 0; i < no; i++) petal((i / no) * Math.PI * 2 + r() * 0.3, 0.25 + r() * 0.25, (0.07 + r() * 0.016) * s, 0.02 * s, i % 2 ? col : c2, 0);
  for (let i = 0; i < ni; i++) petal((i / ni) * Math.PI * 2 + 0.45, 0.9 + r() * 0.2, 0.048 * s, 0.018 * s, c2, 0.012 * s);
  B.p('leaf', K.SPH, vary(T, col, r, 0.2), x, y + 0.03 * s, z, 0.024 * s, 0.02 * s, 0.024 * s, 0, 0, 0, { w: 0.3 });
}
// a potted chrysanthemum: glazed pot, a dome of dark lobed leaves on thin stems and three to five heads on top.
// y: what the pot stands on
function mumPot(B, x, y, z, s, cols, r) {
  const T = B.T, K = B.K, glaze = r() < 0.5 ? '#2f5f86' : '#8a4a2e';
  B.bloom(x, z, 0.16 * s, y + 0.5 * s);
  B.p('matte', K.lathe('mumPot', [[0, 0], [0.1, 0], [0.12, 0.02], [0.145, 0.13], [0.152, 0.19], [0.142, 0.205], [0.158, 0.215], [0.158, 0.228], [0, 0.228]], 18), glaze, x, y, z, s, s, s);
  B.p('matte', K.cyl(1, 1, 16), '#3a2c22', x, y + 0.222 * s, z, 0.14 * s, 0.012 * s, 0.14 * s, 0, 0, 0, { ao: false });
  for (let i = 0; i < 5; i++) { const a = i * 1.26 + r(), d = i ? 0.09 * s : 0; B.p('leaf', K.ICO1, vary(T, i % 2 ? '#3f6b34' : '#4a7a3c', r, 0.1), x + Math.cos(a) * d, y + (0.34 + (i ? 0 : 0.04)) * s, z + Math.sin(a) * d, 0.11 * s, 0.085 * s, 0.11 * s, r(), r() * 3, 0, { w: 0.2 }); }
  const n = B.low ? 3 : 3 + Math.floor(r() * 3), col = cols[Math.floor(r() * cols.length)];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + r(), d = (i ? 0.085 : 0.01) * s, hx = x + Math.cos(a) * d, hz = z + Math.sin(a) * d, hy = y + (0.42 + r() * 0.07) * s;
    B.p('leaf', K.cyl(1, 1, 4), '#4a6a32', hx, (y + 0.25 * s + hy) / 2, hz, 0.006 * s, hy - y - 0.25 * s, 0.006 * s, 0, 0, 0, { w: 0.25 });
    mumHead(B, hx, hy, hz, s * 1.3, r() < 0.8 ? col : cols[Math.floor(r() * cols.length)], r);
  }
}
// the autumn chrysanthemum show (a palace custom): a three-step red stand banked with pots. Front faces local +z
function mumShow(B, x, z, ry, seed) {
  const K = B.K, r = rng(seed), cols = ['#f2c230', '#f4efe2', '#b35a9e', '#d0582c', '#f08aa6', '#e9a23b'];
  B.at(x, 0, z, ry, () => {
    for (let k = 0; k < 3; k++) {
      const zz = 0.42 - k * 0.42, h = 0.2 + k * 0.22;
      B.p('lacquer', K.BOX, '#7a2a20', 0, h - 0.02, zz, 2.5, 0.04, 0.44);
      B.p('lacquer', K.BOX, '#5e1f18', 0, (h - 0.04) / 2, zz + 0.2, 2.5, h - 0.04, 0.03);
      for (const sx of [-1, 1]) B.p('lacquer', K.BOX, '#5e1f18', sx * 1.23, (h - 0.04) / 2, zz, 0.04, h - 0.04, 0.44);
      B.p('gold', K.BOX, '#c9952e', 0, h - 0.002, zz + 0.215, 2.5, 0.012, 0.012);
      for (let i = 0; i < 4; i++) mumPot(B, -0.9 + i * 0.6 + (k % 2 ? 0.08 : -0.08), h, zz, 0.9 + r() * 0.15, cols, r);
    }
    B.block(-1.3, -0.66, 1.3, 0.66);
  });
}
// a lady's sedan chair set down outside a palace gate: curtained cabin under a hipped red roof with a gilt finial,
// standing on its own feet; the two long carrying poles are fixed to its sides and stick out level. Door toward +z
function sedan(B, x, z, ry = 0, o = {}) {
  const K = B.K, c = o.col || '#2f5d6a', red = '#8e2a23', gd = '#d9a83a', PY = 0.5;
  B.at(x, 0, z, ry, () => {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.p('wood', K.BOX, '#4e3222', sx * 0.33, 0.04, sz * 0.34, 0.08, 0.08, 0.08); // feet
    B.p('wood', K.BOX, '#4e3222', 0, 0.11, 0, 0.8, 0.07, 0.82);
    B.p('cloth', K.BOX, c, 0, 0.53, 0, 0.74, 0.78, 0.76);
    for (const sy of [0.17, 0.9]) B.p('cloth', K.BOX, red, 0, sy, 0, 0.77, 0.05, 0.79);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.p('lacquer', K.BOX, red, sx * 0.375, 0.53, sz * 0.385, 0.04, 0.8, 0.04);
    for (const sx of [-1, 1]) {
      B.p('wood', K.cyl(1, 1, 8), '#7a5232', sx * 0.45, PY, 0, 0.034, 3.0, 0.034, Math.PI / 2, 0, 0);
      for (const sz of [-1, 1]) B.p('gold', K.cyl(1, 1, 8), gd, sx * 0.45, PY, sz * 1.49, 0.04, 0.04, 0.04, Math.PI / 2, 0, 0); // end caps
      for (const sz of [-1, 1]) B.p('gold', K.BOX, gd, sx * 0.41, PY, sz * 0.26, 0.09, 0.1, 0.06); // brackets
      B.p('lacquer', K.BOX, red, sx * 0.372, 0.61, 0, 0.012, 0.3, 0.34); // side window: dark panel, gilt bars, red frame
      B.p('matte', K.BOX, '#2a2320', sx * 0.376, 0.61, 0, 0.012, 0.24, 0.28);
      for (const d of [-0.07, 0, 0.07]) B.p('gold', K.BOX, gd, sx * 0.38, 0.61 + d, 0, 0.006, 0.01, 0.28);
    }
    B.p('cloth', K.BOX, '#244a55', 0, 0.49, 0.385, 0.46, 0.6, 0.012); // door curtain
    B.p('gold', K.BOX, gd, 0, 0.79, 0.39, 0.48, 0.03, 0.012);
    B.p('gold', K.cyl(1, 1, 10), gd, 0, 0.49, 0.392, 0.07, 0.006, 0.07, Math.PI / 2, 0, 0);
    B.p('lacquer', K.BOX, red, 0, 0.94, 0, 0.92, 0.05, 0.94);
    B.p('gold', K.BOX, gd, 0, 0.915, 0, 0.94, 0.012, 0.96);
    B.p('lacquer', K.cone(4), red, 0, 1.11, 0, 0.66, 0.32, 0.66, 0, Math.PI / 4, 0);
    B.p('gold', K.SPH, gd, 0, 1.28, 0, 0.06, 0.06, 0.06);
    B.p('gold', K.cone(8), gd, 0, 1.36, 0, 0.03, 0.1, 0.03);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.p('cloth', K.BOX, '#c9402a', sx * 0.43, 0.81, sz * 0.44, 0.02, 0.16, 0.02, 0, 0, 0, { w: 0.5, wy: -1 }); // tassels at the eave corners
    B.block(-0.6, -1.55, 0.6, 1.55);
  });
}
function buildCining(B) {
  const K = B.K, low = B.low, TH = 1.3, EX = 13.4, NZ = -10.6, SZ = 9.4, HZ = -8.1, HD = 3.0;
  // ---- 地面：方砖院心、御路、西廊前证人站的一溜浅色条石；两棵银杏底下铺满落叶 ----
  const G = groundPainter(B, { pad: 3.0, seed: 303 });
  G.bricks({ rect: [G.X0, G.Z0, G.X1, G.Z1] }, { size: 0.62, col: '#c0ae8a', v: 0.1 });
  imperialWay(G, -1.1, 1.1, -3.4, SZ + 1.4);
  G.bricks({ rect: [-5.8, -0.7, -3.9, 4.9] }, { size: 0.46, col: '#d8ccb0', v: 0.05, stagger: false });
  for (const sx of [-1, 1]) G.bricks({ rect: sx < 0 ? [-10.0, -2.9, -7.4, -1.1] : [7.4, -2.9, 10.0, -1.1] }, { size: 0.42, col: '#d4c7a9', v: 0.05 });
  for (const sx of [-1, 1]) litter(G, sx * 7, -3, 3.3, low ? 320 : 760, ['#f0c94a', '#e6b03a', '#f5d86a', '#d99a2a']);
  litter(G, 0, -1, 11, low ? 60 : 150, ['#f0c94a', '#e6b03a']);
  G.ao([[-7.6, -10.3, 7.6, -4.5], [-16, -13, 16, NZ + 0.25], [-16, SZ - 0.2, 16, 13], [-16, -13, -EX + 0.25, 13], [EX - 0.25, -13, 16, 13],
    [-7.6, -0.4, -6.2, 5.2], [6.2, -0.4, 7.6, 5.2], [-12.4, -3.8, -10.0, -0.2], [10.0, -3.8, 12.4, -0.2], [-1.9, SZ - 0.9, 1.9, SZ + 0.9]], 0.6, 0.4);
  G.finish({ edge: '#a8946e' });
  // ---- 院墙、慈宁门 ----
  wall(B, [[-EX, NZ], [EX, NZ]], { h: 1.5 });
  wall(B, [[EX, NZ], [EX, SZ]], { h: 1.5 });
  wall(B, [[-EX, SZ], [-EX, NZ]], { h: 1.5 });
  wall(B, [[-EX, SZ], [-1.85, SZ]], { h: 1.3, fade: true, name: 'wall-sw' });
  wall(B, [[1.85, SZ], [EX, SZ]], { h: 1.3, fade: true, name: 'wall-se' });
  B.at(0, 0, SZ, 0, () => gateHall(B, { n: 3, bw: 1.1, d: 1.4, hc: 1.4, base: 0.26, roof: { type: 'xieshan', color: Y.yellow }, plaque: '慈宁门', name: 'gate', k: 0.95, walk: true }));
  for (const sx of [-1, 1]) lion(B, sx * 1.55, 10.45, 0, -sx, 0.95, { mat: 'gilt' });
  // ---- 高台（须弥座 + 栏杆）：正中丹陛带御路，两侧窄阶 ----
  terrace(B, -7.4, -10.1, 7.4, -4.6, TH, { stairs: [{ side: 's', c: 0, w: 3.0, run: 1.2, yulu: true }, { side: 's', c: -5.6, w: 1.2, run: 1.3 }, { side: 's', c: 5.6, w: 1.2, run: 1.3 }] });
  // ---- 慈宁宫：七开间重檐歇山，正中三间门开着；匾挂在上下檐之间 ----
  B.at(0, TH, HZ, 0, () => hall(B, { n: 7, bw: 1.2, d: HD, hc: 1.85, base: 0, openBays: 1, roof: { double: true, type: 'xieshan', color: Y.yellow }, plaque2: '慈宁宫', name: 'hall', block: false, lamps: true, steps: false }));
  B.block(-4.5, HZ - HD / 2 - 0.1, 4.5, HZ + HD / 2 - 0.04);
  // ---- 檐下：太后宝座坐在一方矮台上（比两边高一截），两侧掌扇；皇后在西、皇上在东 ----
  B.at(0, TH, 0, 0, () => {
    B.p('cloth', K.BOX, '#d9a83a', 0, 0.004, -5.9, 6.4, 0.008, 1.3, 0, 0, 0, { ao: false });
    B.p('cloth', K.BOX, '#8e2a23', 0, 0.008, -5.9, 6.2, 0.012, 1.14, 0, 0, 0, { ao: false });
    B.p('lacquer', K.BOX, '#7a2219', 0, 0.07, -6.02, 1.2, 0.14, 1.12);
    B.p('gold', K.BOX, '#c9952e', 0, 0.142, -6.02, 1.24, 0.012, 1.16);
    B.p('lacquer', K.BOX, '#7a2219', 0, 0.035, -5.35, 0.9, 0.07, 0.22);
    B.raise(-0.6, -6.58, 0.6, -5.46, 0.14);
    throne(B, 0, -6.2, 1.0, 0.14);
    for (const sx of [-1, 1]) fan(B, sx * 0.92, -6.45, 1.0);
    for (const sx of [-1, 1]) { throne(B, sx * 2.2, -5.86, 0.85); sideTable(B, sx * 1.45, -6.05, 0.85, false); }
    for (const sx of [-1, 1]) { burner(B, sx * 4.7, -5.75, 0.55); palaceLamp(B, sx * 6.75, -5.5, 0.95); vat(B, sx * 3.5, -6.1, 0.62); }
  });
  // ---- 台阶脚下两个拜垫（正对 me_stand / yi_stand）----
  cushion(B, -1.2, -2.6); cushion(B, 1.8, -2.8);
  // ---- 院心大铜香炉，青烟袅袅（'smoke' 可开关）----
  burner(B, 0, 0.3, 1.05);
  const sm = smoke(B, 0, 1.36, 0.3, { n: low ? 14 : 24, life: 5.2, color: '#e9e5df', rise: 0.3, alpha: 0.32, s0: 0.22, s1: 0.95 });
  B.onState('smoke', v => sm.set(v));
  // ---- 东西配殿 + 院里两道游廊（证人在西廊前站一溜）----
  for (const sx of [-1, 1]) {
    B.at(sx * 11.2, 0, -2.0, -sx * Math.PI / 2, () => hall(B, { n: 3, bw: 1.0, d: 1.7, hc: 1.3, base: 0.16, porch: 0.32, roof: { type: 'xieshan', color: Y.yellow }, name: sx < 0 ? 'side-w' : 'side-e', lamps: true }));
    gallery(B, [sx * 6.9, 5.0], [sx * 6.9, -0.2], { w: 1.3, hc: 1.4, cap: Y.green, name: sx < 0 ? 'gal-w' : 'gal-e', benchSide: sx, walk: true });
    for (const z of [0.9, 3.9]) hangLamp(B, sx * 6.9, 1.28, z, 0.7);
  }
  // ---- 银杏（落金叶）：树冠挡人时淡出 ----
  for (const sx of [-1, 1]) B.group(sx < 0 ? 'ginkgo-w' : 'ginkgo-e', () => ginkgo(B, sx * 7, -3, 1.45), true);
  // ---- 松、枫、缸、宫灯、花盆 ----
  for (const sx of [-1, 1]) {
    pine(B, sx * 11.6, -8.6, 1.2);
    pine(B, sx * 3.6, 6.9, 1.05);
    B.group(sx < 0 ? 'maple-w' : 'maple-e', () => { blossomTree(B, sx * 10.4, 4.6, 1.15, { c1: '#d9532f', c2: '#e8873a', leaf: '#8a6a3a' }); blossomTree(B, sx * 12.2, 7.6, 1.0, { c1: '#e0663a', c2: '#c9402a', leaf: '#8a6a3a' }); }, true);
    vat(B, sx * 9.3, 6.6, 0.85);
    for (const z of [6.6, 2.6]) palaceLamp(B, sx * 1.75, z, 1.0);
    pot(B, sx * 2.9, 8.6, sx < 0 ? '#f6d36b' : '#f2a23a', 1.25);
    palaceLamp(B, sx * 2.6, -3.95, 0.95);
    vat(B, sx * 4.3, -3.85, 0.85);
  }
  B.group('trees-out', () => {
    for (const [x, z, s] of [[-9.0, -11.4, 1.2], [-2.6, -11.6, 1.05], [3.4, -11.5, 1.15], [9.4, -11.3, 1.2]]) pine(B, x, z, s, { block: false });
    for (const [x, z] of [[-14.2, -6.0], [14.2, -5.5], [-14.2, 3.0], [14.2, 2.4]]) ginkgo(B, x, z, 1.1, { block: false });
  }, false);
  // ---- the autumn chrysanthemum show: a tiered stand east of the imperial way (the witnesses' strip is on the west),
  // potted chrysanthemums by the way ----
  mumShow(B, 4.85, 2.2, -Math.PI / 2, 71);
  {
    const r = rng(83), cols = ['#f2c230', '#f4efe2', '#b35a9e', '#d0582c'];
    for (const sx of [-1, 1]) for (const z of [1.5, 4.6]) { mumPot(B, sx * 2.45, 0, z, 1.25, cols, r); B.circ(sx * 2.45, z, 0.22); }
  }
  // ---- outside the gate: a lady's sedan chair set down to wait, and ginkgo leaves swept into a heap by the wall ----
  sedan(B, -5.0, 11.3, 0.12);
  { const G = ['#e9b43c', '#f0c94a', '#d99a2a', '#c98a2a']; leafPile(B, 4.6, 10.5, 1.1, G, 16); leafPile(B, 6.1, 10.9, 0.8, G, 10); B.circ(4.6, 10.5, 0.35); }
  lgBroom(B, 5.35, 9.78, 0, 0.26, -0.08);
  // ---- 落叶 ----
  for (const sx of [-1, 1]) fallers(B, [sx * 7 - 2.6, -5.6, sx * 7 + 2.6, -0.4], 40, 'leaf', ['#f0c94a', '#e6b03a', '#f5d86a']);
  fallers(B, [-13, -9, 13, 9], 20, 'leaf', ['#f0c94a', '#e0663a', '#d99a2a']);
  placeTags(B, [['慈宁宫', 0, HZ, 6.2], ['西配殿', -11.2, -2.0, 2.8], ['东配殿', 11.2, -2.0, 2.8]]);
}

// ---------- 养心殿（皇上批折子的地方，秋日）----------
// A bronze armillary sphere on a marble plinth: a cross base, four legs up to the horizon ring, a vertical meridian
// ring, the equatorial ring tilted to the pole (40 degrees, Beijing), the ecliptic ring, a declination ring turning
// on the polar axis, a sighting tube and a small globe at the centre. The polar axis points north (local -z)
function armillary(B, x, z, s = 1, ry = 0) {
  const K = B.K, T = B.T, BZ = '#7a6a48', HI = '#a8823f', C = 1.15 * s, LAT = 0.698;
  B.at(x, 0, z, ry, () => {
    B.p('marble', K.BOX, '#e4ddd0', 0, 0.06 * s, 0, 1.0 * s, 0.12 * s, 1.0 * s);
    B.p('marble', K.BOX, '#ece6da', 0, 0.15 * s, 0, 0.86 * s, 0.06 * s, 0.86 * s);
    for (const r of [0, Math.PI / 2]) B.p('bronze', K.BOX, BZ, 0, 0.22 * s, 0, 0.86 * s, 0.08 * s, 0.1 * s, 0, r, 0);
    const RH = 0.56 * s;
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2, ca = Math.cos(a), sa = Math.sin(a);
      tube(B, 'bronze', [ca * 0.4 * s, 0.24 * s, sa * 0.4 * s], [ca * 0.47 * s, C * 0.55, sa * 0.47 * s], 0.04 * s, BZ, 0.8);
      tube(B, 'bronze', [ca * 0.47 * s, C * 0.55, sa * 0.47 * s], [ca * RH, C - 0.02 * s, sa * RH], 0.032 * s, BZ, 0.8);
      B.p('gold', K.SPH, HI, ca * RH, C, sa * RH, 0.035 * s, 0.035 * s, 0.035 * s);
    }
    const ring = (R, rx, rY, col, w = 0.9) => B.p('bronze', K.ring(0.055, 48), col, 0, C, 0, R, R, R * w, rx, rY, 0);
    ring(RH, Math.PI / 2, 0, BZ, 1.0);           // horizon
    ring(0.52 * s, 0, Math.PI / 2, BZ);          // meridian (north-south plane)
    ring(0.47 * s, LAT, 0, HI);                  // equator: its axis is the polar axis
    ring(0.47 * s, LAT + 0.41, 0.35, HI);        // ecliptic, 23.5 degrees off the equator
    // declination ring: contains the polar axis, turned 50 degrees about it
    const pole = new T.Vector3(0, Math.sin(LAT), -Math.cos(LAT));
    const q = new T.Quaternion().setFromAxisAngle(pole, 0.87).multiply(new T.Quaternion().setFromEuler(new T.Euler(0, Math.PI / 2, 0)));
    B.pm('bronze', K.ring(0.055, 48), BZ, new T.Matrix4().compose(new T.Vector3(0, C, 0), q, new T.Vector3(0.42 * s, 0.42 * s, 0.38 * s)));
    B.p('bronze', K.cyl(1, 1, 8), HI, 0, C, 0, 0.012 * s, 1.08 * s, 0.012 * s, LAT - Math.PI / 2, 0, 0); // polar axis
    const tq = new T.Quaternion().setFromAxisAngle(pole, 0.87).multiply(new T.Quaternion().setFromEuler(new T.Euler(0.5, 0, 0)));
    B.pm('bronze', K.cyl(1, 1, 10), BZ, new T.Matrix4().compose(new T.Vector3(0, C, 0), tq, new T.Vector3(0.022 * s, 0.78 * s, 0.022 * s))); // sighting tube
    B.p('gold', K.SPH, HI, 0, C, 0, 0.06 * s, 0.06 * s, 0.06 * s);
    B.block(-0.52 * s, -0.52 * s, 0.52 * s, 0.52 * s);
  });
}
// A bronze water clock: three vessels on a red-lacquered stepped stand, each with a lid and a spout that drips into
// the next, and a tall receiving vessel on the ground whose float rod rises through its lid as the hours pass.
// The stand climbs toward local -z; the receiving vessel stands in front (+z)
function waterClock(B, x, z, ry = 0, s = 1) {
  const K = B.K, BZ = '#857552', HI = '#b08a45', RED = '#8e2a1e', GD = '#c9952e';
  B.at(x, 0, z, ry, () => {
    const steps = [[1.24, -0.5], [0.92, -0.08], [0.6, 0.34]]; // [top height, z centre]
    for (const [h, zc] of steps) {
      B.p('lacquer', K.BOX, RED, 0, h / 2, zc * s, 0.78 * s, h, 0.42 * s);
      B.p('gold', K.BOX, GD, 0, h - 0.01 * s, (zc + 0.21) * s, 0.8 * s, 0.025 * s, 0.02 * s);
      for (const sx of [-1, 1]) B.p('gold', K.BOX, GD, sx * 0.39 * s, h / 2, (zc + 0.21) * s, 0.025 * s, h, 0.02 * s);
      // sunk panels with a gilt bead on the riser and both sides, so the stand reads as joinery, not a block
      const ph = h - 0.16 * s, py = h / 2 - 0.01 * s;
      B.p('lacquer', K.BOX, '#6a1c14', 0, py, (zc + 0.212) * s, 0.6 * s, ph, 0.01 * s);
      for (const dy of [-1, 1]) B.p('gold', K.BOX, GD, 0, py + dy * ph / 2, (zc + 0.218) * s, 0.6 * s, 0.012 * s, 0.006 * s);
      for (const sx of [-1, 1]) {
        B.p('lacquer', K.BOX, '#6a1c14', sx * 0.392 * s, py, zc * s, 0.01 * s, ph, 0.3 * s);
        for (const dy of [-1, 1]) B.p('gold', K.BOX, GD, sx * 0.396 * s, py + dy * ph / 2, zc * s, 0.006 * s, 0.012 * s, 0.3 * s);
      }
    }
    B.p('lacquer', K.BOX, '#6e1f16', 0, 0.04 * s, -0.08 * s, 0.84 * s, 0.08 * s, 1.36 * s);
    steps.forEach(([h, zc], i) => {
      const w = (0.42 - i * 0.04) * s, d = (0.3 - i * 0.03) * s, ph = (0.32 - i * 0.04) * s, y0 = h;
      B.p('bronze', K.cyl(0.92, 1, 16), BZ, 0, y0 + ph / 2, zc * s, w / 2, ph, d / 2);
      B.p('bronze', K.cyl(1, 1, 16), HI, 0, y0 + ph + 0.012 * s, zc * s, w / 2 + 0.012 * s, 0.024 * s, d / 2 + 0.012 * s);
      B.p('bronze', K.SPH, HI, 0, y0 + ph + 0.04 * s, zc * s, 0.03 * s, 0.025 * s, 0.03 * s);
      // spout from low on the vessel's front, out over the next one
      const sz = zc * s + d / 2, tip = (zc + 0.3) * s;
      tube(B, 'bronze', [0, y0 + 0.06 * s, sz - 0.02 * s], [0, y0 + 0.02 * s, tip], 0.018 * s, HI, 0.6);
      B.p('bronze', K.SPH, HI, 0, y0 + 0.06 * s, sz, 0.035 * s, 0.035 * s, 0.035 * s); // a small beast-head boss at the spout root
    });
    // receiving vessel on its own plinth, with the float rod and its gilt marks
    const RZ = 0.82 * s;
    B.p('marble', K.BOX, '#e4ddd0', 0, 0.05 * s, RZ, 0.44 * s, 0.1 * s, 0.44 * s);
    B.p('bronze', K.cyl(1, 1.05, 18), BZ, 0, 0.35 * s, RZ, 0.17 * s, 0.5 * s, 0.17 * s); // its mouth sits just under the last spout
    for (const yy of [0.2, 0.42]) B.p('bronze', K.cyl(1, 1, 18), HI, 0, yy * s, RZ, 0.178 * s, 0.03 * s, 0.178 * s);
    B.p('bronze', K.cyl(1, 1, 18), HI, 0, 0.6 * s, RZ, 0.19 * s, 0.03 * s, 0.19 * s);
    B.p('wood', K.BOX, '#d9c49a', 0, 0.84 * s, RZ, 0.03 * s, 0.46 * s, 0.012 * s);
    for (let k = 0; k < 5; k++) B.p('gold', K.BOX, GD, 0, (0.7 + k * 0.07) * s, RZ + 0.007 * s, 0.032 * s, 0.006 * s, 0.004 * s);
    B.block(-0.45 * s, -0.75 * s, 0.45 * s, 1.08 * s);
  });
}
function buildYangxin(B) {
  const K = B.K, low = B.low, TH = 0.65, EX = 13.4, NZ = -10.6, SZ = 9.4, HZ = -8.1, HD = 3.0;
  // ---- 地面：方砖大院，御路，「辩折」处一方浅色石，东西两溜站班的细砖 ----
  const G = groundPainter(B, { pad: 3.0, seed: 404 });
  G.bricks({ rect: [G.X0, G.Z0, G.X1, G.Z1] }, { size: 0.62, col: '#bdae8f', v: 0.1 });
  imperialWay(G, -1.05, 1.05, -3.45, SZ + 1.4);
  G.bricks({ rect: [-2.6, -3.3, 2.6, 0.3] }, { size: 0.55, col: '#d9ceb4', v: 0.05, stagger: false });
  for (const sx of [-1, 1]) G.bricks({ rect: sx < 0 ? [-5.2, -3.4, -3.8, 1.4] : [3.8, -3.4, 5.2, 1.4] }, { size: 0.36, col: '#d2c6ab', v: 0.05 });
  G.bricks({ rect: [9.0, 2.0, 11.2, 7.2] }, { size: 0.42, col: '#c9bc9e', v: 0.06 });
  litter(G, 0, 0, 12, low ? 50 : 120, ['#d9a83a', '#c9802a', '#e0b84a']);
  for (let i = 0; i < (low ? 30 : 80); i++) { // wear: faint darker and lighter patches so the paving is not one flat colour
    const x = G.X0 + G.r() * (G.X1 - G.X0), z = G.Z0 + G.r() * (G.Z1 - G.Z0);
    softSpot(G, x, z, 0.6 + G.r() * 1.8, G.r() < 0.55 ? 'rgba(84,70,52,0.075)' : 'rgba(255,248,232,0.07)');
  }
  for (const sx of [-1, 1]) {
    softSpot(G, sx * 6.6, -3.3, 0.85, 'rgba(70,62,48,0.12)'); // splash ring round each bronze vat
    for (const [x, z] of [[8.4, -1.8], [8.6, 6.6]]) softSpot(G, sx * x, z, 1.0, 'rgba(92,110,58,0.1)'); // damp under the pines
    for (const [x, z, R, n] of [[12.6, 8.6, 1.2, 70], [12.7, -3.6, 1.0, 50], [5.9, -3.85, 0.9, 40], [3.4, 8.8, 1.0, 45]]) litter(G, sx * x, z, R, low ? Math.round(n * 0.4) : n, ['#d9a83a', '#c9802a', '#e0b84a', '#a8642a']); // drifts in the corners and against the walls
  }
  litter(G, -10.0, 2.4, 1.6, low ? 50 : 130, ['#d9a83a', '#c9802a', '#e0b84a', '#a8642a']); // under the old locust, where the sweeper is working
  G.ao([[-6.8, -10.3, 6.8, -4.1], [-16, -13, 16, NZ + 0.25], [-16, SZ - 0.2, 16, 13], [-16, -13, -EX + 0.25, 13], [EX - 0.25, -13, 16, 13],
    [-12.4, -8.2, -10.0, -4.6], [10.0, -8.2, 12.4, -4.6], [11.1, 1.7, 13.3, 7.5], [-2.0, SZ - 0.6, 2.0, SZ + 0.6]], 0.6, 0.4);
  G.finish({ edge: '#a8946e' });
  // ---- 院墙、遵义门（琉璃门）----
  wall(B, [[-EX, NZ], [EX, NZ]], { h: 1.55 });
  wall(B, [[EX, NZ], [EX, SZ]], { h: 1.55 });
  wall(B, [[-EX, SZ], [-EX, NZ]], { h: 1.55 });
  wall(B, [[-EX, SZ], [-1.6, SZ]], { h: 1.4, fade: true, name: 'wall-sw' });
  wall(B, [[1.6, SZ], [EX, SZ]], { h: 1.4, fade: true, name: 'wall-se' });
  B.at(0, 0, SZ, 0, () => liuliGate(B, { w: 1.7, h: 2.0, th: 0.7, plaque: '遵义门', name: 'gate' }));
  // ---- 月台（矮台）：正中台阶带御路，两侧台阶对着两列大臣 ----
  terrace(B, -6.6, -10.1, 6.6, -4.2, TH, { stairs: [{ side: 's', c: 0, w: 2.6, run: 0.75, yulu: true }, { side: 's', c: -4.6, w: 1.1, run: 0.75 }, { side: 's', c: 4.6, w: 1.1, run: 0.75 }] });
  // ---- 养心殿：五开间单檐歇山 + 东西耳房；正中三间门全开 ----
  B.at(0, TH, HZ, 0, () => hall(B, { n: 5, bw: 1.35, d: HD, hc: 1.85, base: 0, openBays: 1, roof: { type: 'xieshan', color: Y.yellow }, plaque: '养心殿', name: 'hall', block: false, lamps: true, steps: false }));
  B.block(-3.7, HZ - HD / 2 - 0.1, 3.7, HZ + HD / 2 - 0.04);
  for (const sx of [-1, 1]) {
    B.at(sx * 5.0, TH, HZ - 0.3, 0, () => hall(B, { n: 2, bw: 1.25, d: 2.4, hc: 1.35, base: 0, porch: 0.3, roof: { type: 'xieshan', color: Y.yellow }, name: sx < 0 ? 'ear-w' : 'ear-e', block: false, steps: false, k: 0.95 }));
    B.block(sx * 3.7, HZ - 0.3 - 1.3, sx * 6.3, HZ - 0.3 + 1.2);
  }
  // ---- 檐下：宝座 + 长御案（奏折、一卷带火漆印的洋文条约）；月台上日晷、嘉量 ----
  B.at(0, TH, 0, 0, () => {
    B.p('cloth', K.BOX, '#d9a83a', 0, 0.004, -5.78, 4.2, 0.008, 1.5, 0, 0, 0, { ao: false });
    B.p('cloth', K.BOX, '#8e2a23', 0, 0.008, -5.78, 4.0, 0.012, 1.34, 0, 0, 0, { ao: false });
    throne(B, 0, -6.2, 0.95);
    desk(B, 0, -5.3, 2.2, 0, { memorials: true, books: false, cloth: '#d9a83a', col: '#6a3a22' });
    B.at(0.62, 0, -5.22, 0.12, () => {
      B.p('cloth', K.BOX, '#efe2c0', 0, 0.531, 0, 0.4, 0.004, 0.3);
      B.p('cloth', K.cyl(1, 1, 10), '#e8d9b0', 0, 0.55, -0.16, 0.022, 0.42, 0.022, 0, 0, Math.PI / 2);
      B.p('lacquer', K.cyl(1, 1, 12), '#9e1f1a', 0.1, 0.536, 0.08, 0.04, 0.01, 0.04);
      B.p('cloth', K.BOX, '#9e1f1a', 0.13, 0.534, 0.13, 0.025, 0.004, 0.12, 0, 0.4, 0);
    });
    for (const sx of [-1, 1]) { burner(B, sx * 1.85, -6.35, 0.42); vat(B, sx * 3.1, -6.3, 0.6); palaceLamp(B, sx * 6.05, -4.6, 0.95); }
    sundial(B, -3.0, -4.95, 1.1);
    jialiang(B, 3.0, -4.95, 1.1);
  });
  B.block(-1.1, -5.56, 1.1, -5.04, 0.04);
  // ---- 东西配殿；东南角一排低矮的值房（门朝西，side 点在门前）----
  for (const sx of [-1, 1]) B.at(sx * 11.2, 0, -6.4, -sx * Math.PI / 2, () => hall(B, { n: 3, bw: 1.0, d: 1.7, hc: 1.25, base: 0.16, porch: 0.3, roof: { type: 'xieshan', color: Y.yellow }, name: sx < 0 ? 'side-w' : 'side-e' }));
  B.at(12.2, 0, 4.6, -Math.PI / 2, () => hall(B, { n: 5, bw: 0.9, d: 1.3, hc: 1.0, base: 0.1, porch: 0.25, wall: '#a3503f', roof: { type: 'xuanshan', color: Y.grey, H: 0.5 }, name: 'zhifang', plaque: '值房', plaqueBg: '#3a3a3a', k: 0.85 }));
  for (const z of [2.9, 6.3]) hangLamp(B, 11.35, 0.92, z, 0.65);
  // ---- 松、缸、宫灯、老槐 ----
  for (const sx of [-1, 1]) {
    pine(B, sx * 8.4, -1.8, 1.2);
    pine(B, sx * 8.6, 6.6, 1.1);
    vat(B, sx * 6.6, -3.3, 0.9);
    for (const z of [6.4, 2.6]) palaceLamp(B, sx * 1.6, z, 1.0);
  }
  // court instruments set out in the south corners: a bronze armillary sphere (west) and a bronze water clock (east)
  armillary(B, -6.7, 5.1, 1.0);
  waterClock(B, 6.75, 5.0, 0, 1.0);
  // autumn chrysanthemum stands flanking the imperial way, facing the gate; a swept heap of leaves under the old locust
  for (const sx of [-1, 1]) mumStand(B, sx * 4.3, 4.6, 0, 2.2);
  leafPile(B, -9.7, 1.75, 1.0);
  locust(B, -10.6, 4.2, 1.3);
  B.group('trees-out', () => {
    for (const [x, z, s] of [[-9.0, -11.4, 1.2], [-2.8, -11.6, 1.05], [3.0, -11.5, 1.1], [9.2, -11.3, 1.2]]) pine(B, x, z, s, { block: false });
    for (const [x, z] of [[-14.2, -2.0], [14.2, -1.4], [-14.2, 6.0]]) locust(B, x, z, 0.95, { block: false });
  }, false);
  fallers(B, [-13, -9, 13, 9], 26, 'leaf', ['#d9a83a', '#c9802a', '#e0b84a']);
  placeTags(B, [['养心殿', 0, HZ, 4.4], ['值房', 12.2, 4.6, 2.2], ['西配殿', -11.2, -6.4, 2.6], ['东配殿', 11.2, -6.4, 2.6]]);
}

// 小件不投影：省阴影里的三角（灯杆、花盆、栏杆、桌椅杂物）
function noCast(f) { return function (B, ...a) { const p = B.nocast; B.nocast = true; try { return f(B, ...a); } finally { B.nocast = p; } }; }
palaceLamp = noCast(palaceLamp); hangLamp = noCast(hangLamp); pot = noCast(pot); railing = noCast(railing); woodRail = noCast(woodRail); goldRail = noCast(goldRail);
flowers = noCast(flowers); stool = noCast(stool); jar = noCast(jar); herbTray = noCast(herbTray); mortar = noCast(mortar); laundry = noCast(laundry); cart = noCast(cart);
reeds = noCast(reeds); lotus = noCast(lotus); sideTable = noCast(sideTable); teaTable = noCast(teaTable); chair = noCast(chair); shrub = noCast(shrub);
sundial = noCast(sundial); jialiang = noCast(jialiang); racks = noCast(racks); mat = noCast(mat); fan = noCast(fan); peony = noCast(peony); stoneTable = noCast(stoneTable);

// ---------- 对决院：圆台（world3d 自己画）摆在正中，北面崇文殿，东西游廊，南面宫门 ----------
// 布景坐标：圆台心在原点，台面比院子地面高 PH；world3d 把整个院子下沉 PH、转个角度对准对决阵型
export const ARENA_PH = 0.52;
function buildArena(B) {
  const K = B.K, low = B.low, PH = ARENA_PH, TH = 1.0, NZ = -16, SZ = 13.6, EX = 16.6, HZ = -12.9;
  const G = groundPainter(B, { pad: 1.2, seed: 515 });
  G.bricks({ rect: [G.X0, G.Z0, G.X1, G.Z1] }, { size: 0.62, col: '#c3b18e', v: 0.1 });
  imperialWay(G, -1.2, 1.2, -10.6, -7.0);
  imperialWay(G, -1.2, 1.2, 7.0, SZ + 1.0);
  G.ao([[-8.4, -15.6, 8.4, -10.4], [-17.5, -16.5, 17.5, NZ + 0.3], [-17.5, SZ - 0.2, 17.5, 15], [-17.5, -16.5, -EX + 0.3, 15], [EX - 0.3, -16.5, 17.5, 15]], 0.6, 0.4);
  // 圆台脚下一圈阴影，台子不像飘着
  G.g.save(); const gr = G.g.createRadialGradient(G.X(0), G.Z(0), G.U(6.6), G.X(0), G.Z(0), G.U(8.6));
  gr.addColorStop(0, 'rgba(50,30,15,0.5)'); gr.addColorStop(1, 'rgba(50,30,15,0)'); G.g.fillStyle = gr; G.g.fillRect(G.X(-9), G.Z(-9), G.U(18), G.U(18)); G.g.restore();
  litter(G, 0, 0, 12, low ? 70 : 180, ['#ffb7c8', '#ffd1dc', '#ffffff']);
  G.finish({ edge: '#a8946e' });
  // 圆台南北两道踏跺（台上的栏杆在这两处留了口）
  for (const sz of [-1, 1]) B.at(0, 0, sz * 7.45, sz > 0 ? 0 : Math.PI, () => {
    for (let k = 0; k < 3; k++) B.p('marble', K.BOX, k % 2 ? '#e2dbcd' : '#e9e3d7', 0, (PH * (3 - k)) / 3 - PH / 6, 0.08 + k * 0.3, 2.4 - k * 0.04, PH / 3, 0.32);
    for (const sx of [-1, 1]) B.p('marble', K.BOX, '#ddd6c8', sx * 1.32, PH / 2 - 0.08, 0.42, 0.18, PH - 0.12, 0.98, 0.42, 0, 0);
  });
  // ---- 院墙、南面宫门 ----
  wall(B, [[-EX, NZ], [EX, NZ]], { h: 1.6, block: false });
  wall(B, [[EX, NZ], [EX, SZ]], { h: 1.6, block: false });
  wall(B, [[-EX, SZ], [-EX, NZ]], { h: 1.6, block: false });
  wall(B, [[-EX, SZ], [-2.0, SZ]], { h: 1.4, block: false });
  wall(B, [[2.0, SZ], [EX, SZ]], { h: 1.4, block: false });
  B.at(0, 0, SZ, 0, () => gateHall(B, { n: 3, bw: 1.15, d: 1.4, hc: 1.45, base: 0.26, roof: { type: 'xieshan', color: Y.yellow }, plaque: '景运门', name: 'gate', k: 0.95, walk: true }));
  for (const sx of [-1, 1]) lion(B, sx * 1.6, SZ + 1.0, 0, -sx, 0.95);
  // ---- 北：高台上的崇文殿（重檐歇山，七开间） ----
  terrace(B, -8.2, -15.4, 8.2, -10.4, TH, { stairs: [{ side: 's', c: 0, w: 3.0, run: 1.1, yulu: true }, { side: 's', c: -5.8, w: 1.2, run: 1.2 }, { side: 's', c: 5.8, w: 1.2, run: 1.2 }] });
  B.at(0, TH, HZ, 0, () => hall(B, { n: 7, bw: 1.2, d: 3.0, hc: 1.9, base: 0, openBays: 1, roof: { double: true, type: 'xieshan', color: Y.yellow }, plaque2: '崇文殿', name: 'hall', block: false, lamps: true, steps: false }));
  B.at(0, TH, 0, 0, () => { for (const sx of [-1, 1]) { burner(B, sx * 4.6, -10.95, 0.6); palaceLamp(B, sx * 7.4, -10.9, 0.95); } });
  // ---- 东西游廊（廊下挂灯），廊后配殿 ----
  for (const sx of [-1, 1]) {
    gallery(B, [sx * 12.6, 9.0], [sx * 12.6, -8.6], { w: 1.4, hc: 1.45, cap: Y.green, name: sx < 0 ? 'gal-w' : 'gal-e', benchSide: sx, walk: false });
    if (!low) for (const z of [-6.0, -1.6, 2.8, 7.0]) hangLamp(B, sx * 12.6, 1.3, z, 0.7);
    B.at(sx * 14.8, 0, 0.2, -sx * Math.PI / 2, () => hall(B, { n: 5, bw: 1.05, d: 1.5, hc: 1.35, base: 0.16, porch: 0.3, roof: { type: 'xieshan', color: Y.yellow }, name: sx < 0 ? 'side-w' : 'side-e', block: false }));
  }
  // ---- 圆台四周：铜鹤、铜缸、宫灯、旗；御路两侧花盆 ----
  for (const sx of [-1, 1]) {
    crane(B, sx * 6.2, -8.4, 1.0, sx * 0.5);
    vat(B, sx * 9.0, -6.2, 0.9);
    vat(B, sx * 9.0, 6.6, 0.9);
    burner(B, sx * 8.2, 0.2, 0.8);
    for (const z of [-4.2, 4.4]) palaceLamp(B, sx * 9.6, z, 1.0);
    for (const z of [8.6, 11.4]) palaceLamp(B, sx * 2.0, z, 0.95);
    banner(B, sx * 5.6, 9.6, 0.9, sx < 0 ? '#e6b43a' : '#c9402a');
    pot(B, sx * 3.2, 12.2, sx < 0 ? '#f6d36b' : '#f4a9bd', 1.2);
  }
  // ---- 树：台前两棵古松，四角海棠，墙外银杏 ----
  for (const sx of [-1, 1]) {
    pine(B, sx * 10.4, -11.4, 1.25);
    blossomTree(B, sx * 10.2, 10.4, 1.15);
    if (!low) blossomTree(B, sx * 14.6, -13.4, 1.0, { c1: '#fbe4ea', c2: '#f4b6c6' });
  }
  B.group('trees-out', () => {
    for (const [x, z, s] of [[-11.0, -17.2, 1.2], [-3.4, -17.4, 1.1], [4.0, -17.3, 1.15], [11.4, -17.1, 1.2]]) pine(B, x, z, s, { block: false });
  }, false);
  fallers(B, [-14, -12, 14, 12], low ? 40 : 90, 'petal');
}

const BUILDERS = { _props: buildProps, arena: buildArena, hougong: buildHougong, xuanxiu: buildXuanxiu, yingtai: buildYingtai, taiyi: buildTaiyi, yongshou: buildYongshou, cining: buildCining, yangxin: buildYangxin, taihe: buildTaihe, lenggong: buildLenggong };

// 道具陈列（只在 lab-props.html 里看，游戏里不用）：常用道具两排摆开，方便逐个对比打磨
function buildProps(B) {
  const K = B.K, X = i => -12 + i * 2.65;
  B.p('marble', K.BOX, '#e9e3d7', 0, -0.05, 0, 30, 0.1, 13, 0, 0, 0, { ao: false });
  [x => lion(B, x, -2.2, 0, 1, 1), x => lion(B, x, -2.2, 0, -1, 1, { mat: 'gilt' }), x => vat(B, x, -2.2, 0.9), x => burner(B, x, -2.2, 0.6), x => ding(B, x, -2.2, 0.8),
    x => crane(B, x, -2.2, 1, 0), x => turtle(B, x, -2.2, 1, 0), x => sundial(B, x, -2.2, 0.9), x => jialiang(B, x, -2.2, 0.9), x => rankStone(B, x, -2.2, 1)].forEach((f, i) => f(X(i)));
  [x => palaceLamp(B, x, 2.2, 0.95), x => pot(B, x, 2.2, '#f4a9bd', 1.25), x => stoneTable(B, x, 2.2, 1), x => well(B, x, 2.2, 1), x => rockery(B, x, 2.2, 0.8),
    x => banner(B, x, 2.2, 1), x => gong(B, x, 2.2, 1), x => jar(B, x, 2.2, 1), x => mortar(B, x, 2.2, 1), x => cart(B, x, 2.2, 0)].forEach((f, i) => f(X(i)));
}

// ======================================================================
// Art-D：太和殿广场（taihe）、冷宫（lenggong）
// ======================================================================
MS.banner = BANNER_MS; // painted pennant cloth, swallowtail cut out by its texture, ripple runs down it
MS.flag = { r: 0.8, wind: 1 };
MS.drape = { r: 0.72, ds: 1, wind: 1, glsl: WAVE_GLSL };   // drying silks: double-sided, the ripple runs down the cloth                        // 幡、华盖垂幔：随风轻摆（下沿动，上沿不动）
MS.peel = { r: 0.95, map: 'peel', uvs: 2.2, ao: 1 };   // 冷宫：起皮、剥落的旧墙（贴图 K.peel 在 buildLenggong 里按需生成）

// 把「不投影」的 ~ 桶并回同材质的桶：同一材质只出一个网格（小件也投一点影，无妨）
function mergeTilde(B) {
  for (const g of B.groups) for (const key of [...g.buckets.keys()]) {
    if (!key.endsWith('~')) continue;
    const mk = key.slice(0, -1), parts = g.buckets.get(key);
    let a = g.buckets.get(mk);
    if (!a) g.buckets.set(mk, (a = []));
    for (const p of parts) a.push(p);
    g.buckets.delete(key);
  }
}
// 在某一层台面上搭：整体抬高 y，脚下压暗（ao）也从这层算起
function onLevel(B, y, fn) { const pb = B.base; B.base = y; try { B.at(0, y, 0, 0, fn); } finally { B.base = pb; } }
const hexRGB = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const rgbS = (c, f, a = 1) => `rgba(${Math.min(255, Math.round(c[0] * f))},${Math.min(255, Math.round(c[1] * f))},${Math.min(255, Math.round(c[2] * f))},${a})`;
const pmod = (a, n) => ((a % n) + n) % n;

// 须弥座：下枋、下枭、束腰、上枭、上枋五层叠涩；sides 里列出的边（s/n/e/w）才出挑、刻束腰浮雕板
function xumi(B, x0, z0, x1, z1, h, sides = 'swe', o = {}) {
  const K = B.K, has = c => sides.includes(c);
  const L = [[0, 0.16, 0.06, '#d8d1c3'], [0.16, 0.29, 0.03, '#e3dccf'], [0.29, 0.69, -0.025, '#d9d1c2'], [0.69, 0.82, 0.03, '#e8e2d6'], [0.82, 1, 0.07, '#f0eadf']];
  for (const [a, b, out, c] of L) {
    const X0 = x0 - (has('w') ? out : 0), X1 = x1 + (has('e') ? out : 0), Z0 = z0 - (has('n') ? out : 0), Z1 = z1 + (has('s') ? out : 0);
    B.p('marble', K.BOX, c, (X0 + X1) / 2, (h * (a + b)) / 2, (Z0 + Z1) / 2, X1 - X0, h * (b - a), Z1 - Z0);
  }
  if (B.low) return;
  const yc = h * 0.49, ph = h * 0.25, gap = o.gap || [0, 0], edges = [];
  if (has('s')) edges.push([x0, z1, x1, z1, 0, 1]);
  if (has('e')) edges.push([x1, z1, x1, z0, 1, 0]);
  if (has('w')) edges.push([x0, z0, x0, z1, -1, 0]);
  for (const [ax, az, bx, bz, nx, nz] of edges) {
    const Lg = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(Lg / 0.72)), ry = Math.atan2(nx, nz);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, px = ax + (bx - ax) * t, pz = az + (bz - az) * t;
      if (nz > 0 && px > gap[0] && px < gap[1]) continue;
      B.p('marble', K.BOX, '#cfc6b5', px - nx * 0.016, yc, pz - nz * 0.016, (Lg / n) * 0.8, ph, 0.03, 0, ry, 0);
    }
  }
}
// 螭首：台沿下一溜挑出的龙头排水口（局部：沿 p0→p1，外法线 nx/nz，台面高 y）
function chiShou(B, p0, p1, y, nx, nz, sp = 1.0) {
  const L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), n = Math.max(1, Math.round(L / (B.low ? sp * 1.6 : sp))), ry = Math.atan2(nx, nz);
  for (let i = 0; i <= n; i++) {
    const t = i / n, x = p0[0] + (p1[0] - p0[0]) * t, z = p0[1] + (p1[1] - p0[1]) * t;
    chiHead(B, x + nx * 0.06, y - 0.075, z + nz * 0.06, ry, 0.9);
  }
}
// 简化栏杆（台侧、一台）：整条栏板 + 扶手，望柱按 sp 排；比 railing 省三角
function railLite(B, p0, p1, y, hh = 0.32, sp = 0.6) {
  const K = B.K, L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
  if (L < 0.05) return;
  const ry = Math.atan2(p1[0] - p0[0], p1[1] - p0[1]) - Math.PI / 2, n = Math.max(1, Math.round(L / (B.low ? 0.9 : sp)));
  B.at((p0[0] + p1[0]) / 2, y, (p0[1] + p1[1]) / 2, ry, () => {
    B.p('marble', K.BOX, '#e9e3d7', 0, 0.025, 0, L, 0.05, 0.11);
    B.p('marble', K.BOX, '#e8e2d6', 0, hh * 0.3, 0, L, hh * 0.46, 0.035);
    B.p('marble', K.BOX, '#f2ede3', 0, hh * 0.8, 0, L, 0.035, 0.055);
    for (let i = 0; i <= n; i++) {
      const x = -L / 2 + (L * i) / n;
      B.p('marble', K.BOX, '#f2ede3', x, hh / 2 + 0.02, 0, 0.07, hh + 0.04, 0.07);
      railHead(B, x, hh + 0.04, 0);
      if (i < n) for (const f of B.low ? [0.5] : [0.3, 0.7]) B.p('marble', B.low ? K.BOX : K.cyl(0.62, 1, 5), '#efe9de', x + (L / n) * f, hh * 0.655, 0, 0.026, hh * 0.25, 0.026);
    }
  });
}
// 斜栏杆（垂带上）：望柱竖直，扶手、栏板、地栿顺坡
function slopeRail(B, x, z0, y0, z1, y1, hh = 0.3) {
  const K = B.K, low = B.low, L = Math.hypot(z1 - z0, y1 - y0), n = Math.max(1, Math.round(L / (low ? 0.9 : 0.45)));
  for (let i = 0; i <= n; i++) {
    const t = i / n, z = z0 + (z1 - z0) * t, y = y0 + (y1 - y0) * t;
    B.p('marble', K.BOX, '#f2ede3', x, y + hh / 2, z, 0.07, hh, 0.07);
    railHead(B, x, y + hh, z);
    if (i < n) for (const f of low ? [0.5] : [0.3, 0.7]) { const tt = (i + f) / n; B.p('marble', low ? K.BOX : K.cyl(0.62, 1, 5), '#efe9de', x, y0 + (y1 - y0) * tt + hh * 0.655, z0 + (z1 - z0) * tt, 0.026, hh * 0.25, 0.026); }
  }
  B.beam('marble', [x, y0 + hh * 0.8, z0], [x, y1 + hh * 0.8, z1], 0.05, '#f2ede3', 0.035);
  B.beam('marble', [x, y0 + hh * 0.3, z0], [x, y1 + hh * 0.3, z1], 0.035, '#ebe5d9', hh * 0.42);
  if (!low) B.beam('marble', [x, y0 + hh * 0.3, z0], [x, y1 + hh * 0.3, z1], 0.045, '#ddd5c7', hh * 0.24);
}
// 丹陛：正中一道雕龙御路石，两边踏跺，两侧垂带、斜栏杆、抱鼓石。局部：上沿在 z=0（贴着上一层台），往 +z 下到 run
function danbi(B, w, h, run, o = {}) {
  const K = B.K, low = B.low, T = B.T, ns = Math.max(2, Math.round(h / 0.08)), st = h / ns, tr = run / ns, I = new T.Matrix4();
  for (let k = 0; k < ns; k++) {
    const top = st * (k + 1), dz = (run * (ns - k)) / ns;
    B.p('marble', K.BOX, k % 2 ? '#e6e0d3' : '#eee8dc', 0, top - st / 2, dz / 2, w, st, dz);
    if (!low) B.p('matte', K.BOX, '#9c917f', 0, top - st + 0.006, dz + 0.003, w - 0.02, 0.012, 0.006, 0, 0, 0, { ao: false });
  }
  // 御路石：斜铺，面比踏步口线高 3cm
  const yw = o.yw ?? Math.min(1.24, w * 0.34), L = Math.hypot(h, run), a = Math.atan2(h, run), Tk = ((st + 0.03) * run) / L;
  const sy = z => h + 0.03 - ((z - tr) * h) / run;
  B.p('marble', K.BOX, '#e7e0d2', 0, h / 2 + 0.03 - (Tk / 2) * (run / L), tr + run / 2 - (Tk / 2) * (h / L), yw, Tk, L, a, 0, 0);
  for (const sx of [-1, 1]) B.beam('marble', [sx * (yw / 2 - 0.035), sy(tr) + 0.01, tr], [sx * (yw / 2 - 0.035), sy(tr + run) + 0.01, tr + run], 0.07, '#f1ebe0', 0.03);
  // 垂带 + 斜栏杆 + 抱鼓石
  for (const sx of [-1, 1]) {
    const cx = sx * (w / 2 + 0.08), x0 = cx - 0.08, x1 = cx + 0.08, yA = h + 0.06, zB = run + 0.08, yB = 0.06 + st - (0.08 * h) / run;
    B.p('marble', K.BOX, '#e9e3d7', cx, yA / 2, (tr - 0.02) / 2, 0.16, yA, tr + 0.02);
    B.pm('marble', prismGeo(T, [[x0, tr], [x1, tr], [x1, zB], [x0, zB]], 0, [yA, yA, yB, yB]), '#e9e3d7', I);
    B.beam('marble', [cx, yA + 0.012, tr], [cx, yB + 0.012, zB], 0.19, '#f1ebe0', 0.028);
    const zr = zB - 0.2, yr = yA - ((zr - tr) * h) / run;
    slopeRail(B, cx, 0, yA, zr, yr, o.hh ?? 0.3);
    B.p('marble', K.BOX, '#e3dccf', cx, yB + 0.035, zB - 0.12, 0.13, 0.07, 0.26);
    B.p('marble', K.cyl(1, 1, low ? 10 : 16), '#ece6da', cx, yB + 0.2, zB - 0.13, 0.13, 0.085, 0.13, 0, 0, Math.PI / 2);
    if (!low) B.p('marble', K.cyl(1, 1, 12), '#ddd5c6', cx + sx * 0.045, yB + 0.2, zB - 0.13, 0.08, 0.01, 0.08, 0, 0, Math.PI / 2);
  }
  // 寻路：坡面可走，垂带挡
  B.ramp(-w / 2, 0, w / 2, run, h, 0);
  for (const sx of [-1, 1]) B.seg(sx * (w / 2 + 0.08), 0, sx * (w / 2 + 0.08), run + 0.22, 0.08);
  // 御路石面上的浮雕贴片（世界坐标四角：左下、右下、右上、左上），画在台面铺地那张画布上
  const dz0 = tr + 0.03, dz1 = tr + run - 0.03, dx = yw / 2 - 0.075;
  return { quad: [[-dx, dz1], [dx, dz1], [dx, dz0], [-dx, dz0]].map(([x, z]) => { const [X, Z, Y] = B.w(x, z, sy(z) + 0.004); return [X, Y, Z]; }) };
}
// 华盖：四柱黄缎宝盖（局部：中心在原点，柱在 (±hw, ±hd)，柱高 H）
function huagai(B, hw, hd, H) {
  const K = B.K, low = B.low;
  if (!K.PYR) { K.PYR = K.cone(4).clone().rotateY(Math.PI / 4); K.PYR.userData.shared = true; }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    B.p('lacquer', K.COL, '#a3271c', sx * hw, H / 2, sz * hd, 0.045, H, 0.045);
    B.p('gold', K.cyl(1, 1.15, 10), '#c9952e', sx * hw, 0.05, sz * hd, 0.075, 0.1, 0.075);
    if (!low) for (const yy of [0.32, 0.64]) B.p('gold', K.cyl(1, 1, 10), '#d9a83a', sx * hw, H * yy, sz * hd, 0.052, 0.03, 0.052);
    B.circ(sx * hw, sz * hd, 0.05);
  }
  for (const sz of [-1, 1]) B.p('paint', K.BOX, '#ffffff', 0, H - 0.05, sz * hd, 2 * hw + 0.12, 0.1, 0.08, 0, 0, 0, { uvr: UVR.beamA });
  for (const sx of [-1, 1]) B.p('paint', K.BOX, '#ffffff', sx * hw, H - 0.05, 0, 0.08, 0.1, 2 * hd + 0.12, 0, 0, 0, { uvr: UVR.beamB });
  // 盖顶两层：下层缓、上层陡（像微微内凹的伞盖），金脊四道、金箍一圈、红缘
  const rw = hw + 0.1, rd = hd + 0.1, k2 = 0.6, yb = H + 0.075, apex = yb + 0.5;
  B.pm('cloth', K.PYR, '#dca434', B.mat4(0, H + 0.1, 0, rw * Math.SQRT2, 0.22, rd * Math.SQRT2, 0, 0, 0));
  B.pm('cloth', K.PYR, '#eab93e', B.mat4(0, yb + 0.25, 0, rw * k2 * Math.SQRT2, 0.5, rd * k2 * Math.SQRT2, 0, 0, 0));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    B.beam('gold', [sx * rw, H, sz * rd], [sx * rw * k2, yb, sz * rd * k2], 0.028, '#d9a83a');
    B.beam('gold', [sx * rw * k2, yb, sz * rd * k2], [0, apex, 0], 0.026, '#d9a83a');
  }
  for (const sz of [-1, 1]) B.p('gold', K.BOX, '#c9952e', 0, yb + 0.005, sz * rd * k2, 2 * rw * k2, 0.035, 0.03);
  for (const sx of [-1, 1]) B.p('gold', K.BOX, '#c9952e', sx * rw * k2, yb + 0.005, 0, 0.03, 0.035, 2 * rd * k2);
  for (const sz of [-1, 1]) B.p('cloth', K.BOX, '#a82c22', 0, H - 0.02, sz * rd, 2 * rw + 0.03, 0.06, 0.02);
  for (const sx of [-1, 1]) B.p('cloth', K.BOX, '#a82c22', sx * rw, H - 0.02, 0, 0.02, 0.06, 2 * rd + 0.03);
  B.p('gold', K.cyl(0.7, 1, 10), '#c9952e', 0, apex + 0.02, 0, 0.06, 0.06, 0.06);
  B.p('gold', K.SPH, '#e9b43c', 0, apex + 0.1, 0, 0.065, 0.08, 0.065);
  B.p('gold', K.SPH, '#e9b43c', 0, apex + 0.2, 0, 0.042, 0.05, 0.042);
  B.p('gold', K.cone(8), '#e9b43c', 0, apex + 0.29, 0, 0.02, 0.1, 0.02);
  // 垂幔：在盖缘外侧垂下，黄缎 + 红边 + 金团花，下沿随风
  for (const sz of [-1, 1]) {
    B.p('flag', K.BOX, '#e8b43c', 0, H - 0.2, sz * (rd + 0.012), 2 * rw, 0.32, 0.01, 0, 0, 0, { w: 0.5, wy: -1 });
    B.p('flag', K.BOX, '#b8352a', 0, H - 0.39, sz * (rd + 0.014), 2 * rw, 0.07, 0.012, 0, 0, 0, { w: 0.5 });
    if (!low) for (const x of [-0.6, 0, 0.6]) B.p('flag', K.cyl(1, 1, 12), '#c9952e', x * rw, H - 0.18, sz * (rd + 0.02), 0.06, 0.004, 0.06, Math.PI / 2, 0, 0, { w: 0.22 });
  }
  for (const sx of [-1, 1]) {
    B.p('flag', K.BOX, '#e8b43c', sx * (rw + 0.012), H - 0.2, 0, 0.01, 0.32, 2 * rd, 0, 0, 0, { w: 0.5, wy: -1 });
    B.p('flag', K.BOX, '#b8352a', sx * (rw + 0.014), H - 0.39, 0, 0.012, 0.07, 2 * rd, 0, 0, 0, { w: 0.5 });
  }
  if (!low) for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.p('flag', K.cone(6), '#b8352a', sx * (rw + 0.02), H - 0.5, sz * (rd + 0.02), 0.035, 0.16, 0.035, Math.PI, 0, 0, { w: 0.7 });
  for (const sx of [-1, 1]) hangLamp(B, sx * (hw - 0.24), H - 0.6, hd - 0.04, 0.7);
}
// 方鼎（鼎式香炉）：汉白玉座上四根柱足（足顶兽面、足底兽蹄），斗形方身上宽下窄，四角和四面正中起竖棱，
// 身上一道兽面纹带（正中竖棱当鼻梁、两边鼓眼），口沿加厚，两短边上立耳；矮盖、盖顶鎏金宝珠
function ding(B, x, z, s = 1) {
  const K = B.K, c = '#6f5532', c2 = '#7d6038', hi = '#9a7a44', dk = '#3e2f1b';
  if (!K.FRU) { K.FRU = K.cyl(1, 0.82, 4).clone().rotateY(Math.PI / 4); K.FRU.userData.shared = true; }
  B.at(x, 0, z, 0.3, () => {
    const S = (mk, g, col, px, py, pz, sx, sy, sz, rx = 0, ry = 0, rz = 0) => B.p(mk, g, col, px * s, py * s, pz * s, sx * s, sy * s, sz * s, rx, ry, rz);
    S('marble', K.BOX, '#e4ddd0', 0, 0.06, 0, 0.64, 0.12, 0.64);
    S('marble', K.BOX, '#ece6da', 0, 0.15, 0, 0.52, 0.06, 0.52);
    const Y = 0.18, W = 0.25, D = 0.19, H = 0.3, YB = Y + 0.24, Q = 0.7071;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      S('bronze', K.cyl(1, 0.8, 10), c, sx * 0.15, Y + 0.13, sz * 0.105, 0.038, 0.24, 0.038);
      S('bronze', K.SPH, c2, sx * 0.153, Y + 0.012, sz * 0.108, 0.047, 0.024, 0.05);
      if (!B.low) S('bronze', K.SPH, hi, sx * 0.15, Y + 0.236, sz * 0.105, 0.046, 0.034, 0.046);
    }
    S('bronze', K.FRU, c2, 0, YB + H / 2, 0, W / Q, H, D / Q);
    S('bronze', K.BOX, hi, 0, YB + H + 0.015, 0, 2 * W + 0.04, 0.03, 2 * D + 0.04);
    S('bronze', K.BOX, c, 0, YB + H - 0.06, 0, 2 * 0.975 * W + 0.014, 0.07, 2 * 0.975 * D + 0.014);
    if (!B.low) {
      // 兽面纹：长边两面各一对鼓眼；四角、四面正中起竖棱
      for (const sz of [-1, 1]) for (const ex of [-1, 1]) {
        S('bronze', K.SPH, c2, ex * 0.066, YB + H - 0.06, sz * (0.975 * D + 0.007), 0.019, 0.012, 0.008);
        S('bronze', K.BOX, hi, ex * 0.07, YB + H - 0.036, sz * (0.975 * D + 0.009), 0.05, 0.008, 0.008, 0, 0, -ex * 0.32);
        S('bronze', K.BOX, hi, ex * 0.118, YB + H - 0.06, sz * (0.975 * D + 0.009), 0.03, 0.008, 0.008, 0, 0, ex * 0.6);
      }
      // 四面下半截一圈 U 形排列的小圆钉（顺着斗形往下收）
      const hw = h => 0.82 + 0.18 * h / H;
      for (const [w, d, ax] of [[W, D, 'z'], [D, W, 'x']]) for (const sd of [-1, 1]) {
        const pts = [];
        for (let i = 0; i < 5; i++) if (i !== 2) pts.push([(-0.68 + i * 0.34) * w, 0.05]); // 正中让给竖棱
        for (const e of [-1, 1]) for (let j = 1; j < 3; j++) pts.push([e * 0.68 * w, 0.05 + j * 0.065]);
        for (const [u, h] of pts) {
          const off = d * hw(h) + 0.006, uu = u * hw(h);
          if (ax === 'z') S('bronze', K.SPH, hi, uu, YB + h, sd * off, 0.013, 0.013, 0.01);
          else S('bronze', K.SPH, hi, sd * off, YB + h, uu, 0.01, 0.013, 0.013);
        }
      }
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) S('bronze', K.BOX, hi, sx * (0.91 * W + 0.016), YB + H / 2, sz * (0.91 * D + 0.016), 0.014, H * 0.92, 0.05, 0, Math.atan2(sx, sz), 0);
      for (const sz of [-1, 1]) S('bronze', K.BOX, hi, 0, YB + H / 2 - 0.01, sz * (0.91 * D + 0.016), 0.016, H * 0.86, 0.034);
      for (const sx of [-1, 1]) S('bronze', K.BOX, hi, sx * (0.91 * W + 0.016), YB + H / 2 - 0.01, 0, 0.034, H * 0.86, 0.016);
    }
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) S('bronze', K.BOX, hi, sx * (W - 0.012), YB + H + 0.1, sz * 0.062, 0.03, 0.15, 0.024);
      S('bronze', K.BOX, hi, sx * (W - 0.012), YB + H + 0.183, 0, 0.03, 0.03, 0.148);
    }
    S('bronze', K.BOX, c, 0, YB + H + 0.045, 0, 2 * W - 0.03, 0.03, 2 * D - 0.03);
    S('bronze', K.FRU, c2, 0, YB + H + 0.085, 0, (W - 0.07) / Q, 0.05, (D - 0.06) / Q, Math.PI);
    S('bronze', K.cyl(0.7, 1, 12), hi, 0, YB + H + 0.13, 0, 0.04, 0.04, 0.04);
    S('gold', K.SPH, '#c9952e', 0, YB + H + 0.18, 0, 0.048, 0.052, 0.048);
  });
  B.circ(x, z, 0.3 * s, 0.2);
}
// 品级山：石座上一座小铜山，前面一块铭牌
function rankStone(B, x, z, s = 1, ry = 0) {
  const K = B.K;
  if (!K.PYR) { K.PYR = K.cone(4).clone().rotateY(Math.PI / 4); K.PYR.userData.shared = true; }
  B.at(x, 0, z, ry, () => {
    B.p('stone', K.BOX, '#aaa08c', 0, 0.03 * s, 0, 0.34 * s, 0.06 * s, 0.24 * s);
    B.p('bronze', K.BOX, '#6f5a3a', 0, 0.15 * s, 0, 0.22 * s, 0.18 * s, 0.08 * s);
    B.pm('bronze', K.PYR, '#7a6440', B.mat4(0, 0.31 * s, 0, 0.09 * s * Math.SQRT2, 0.16 * s, 0.04 * s * Math.SQRT2, 0, 0, 0));
    for (const sx of [-1, 1]) B.pm('bronze', K.PYR, '#6f5a3a', B.mat4(sx * 0.07 * s, 0.28 * s, 0, 0.045 * s * Math.SQRT2, 0.1 * s, 0.035 * s * Math.SQRT2, 0, 0, 0));
    B.p('gold', K.BOX, '#b89a52', 0, 0.15 * s, 0.042 * s, 0.07 * s, 0.11 * s, 0.006);
  });
  B.circ(x, z, 0.15 * s, 0.2);
}
// 仪仗幡：朱漆杆、夹杆石、横杆、长幡（下沿随风）
function banner(B, x, z, s = 1, col = '#e6b43a') {
  const K = B.K, H = 3.1 * s;
  B.at(x, 0, z, 0, () => {
    B.p('marble', K.BOX, '#ddd5c6', 0, 0.09, 0, 0.3, 0.18, 0.3);
    if (!B.low) for (const sx of [-1, 1]) B.p('marble', K.BOX, '#e6dfd2', sx * 0.07, 0.34, 0, 0.06, 0.34, 0.18);
    B.p('lacquer', K.cyl(0.7, 1, 8), '#8e2a1e', 0, H / 2, 0, 0.035, H, 0.035);
    B.p('gold', K.cone(6), '#d9a83a', 0, H + 0.1, 0, 0.05, 0.2, 0.05);
    B.p('gold', K.ICO0, '#d9a83a', 0, H - 0.04, 0, 0.045, 0.05, 0.045);
    B.p('lacquer', K.BOX, '#8e2a1e', 0.16, H - 0.18, 0, 0.42, 0.03, 0.03);
    if (K.CLOTH) { // painted cloth: header, flame border, medallion, sea-wave foot, swallowtail; a red tassel under the spear
      const cell = bannerCell(B.T, col);
      B.p('flag', K.cone(8), '#b8352a', 0, H - 0.135, 0, 0.055, 0.15, 0.055, Math.PI, 0, 0, { w: 0.35 });
      B.p('gold', K.ICO0, '#d9a83a', 0.375, H - 0.18, 0, 0.024, 0.024, 0.024);
      B.p('gold', K.cyl(1, 1, 8), '#c9952e', 0.18, H - 0.207, 0, 0.011, 0.39, 0.011, 0, 0, Math.PI / 2);
      B.p('banner', K.CLOTH, '#ffffff', 0.18, H - 0.99, 0, 0.36, 1.56, 1, 0, 0, 0, { w: 0.9, wy: -1, uvr: bannerUV(cell) });
      if (!B.low) B.p('flag', K.STRIPBOX, cell ? '#e2ab33' : '#b3302a', 0.385, H - 1.06, 0, 0.026, 1.72, 0.005, 0, 0, 0, { w: 1.1, wy: -1 });
    } else {
      B.p('flag', K.BOX, col, 0.18, H - 0.95, 0, 0.34, 1.5, 0.012, 0, 0, 0, { w: 0.9, wy: -1 });
      B.p('flag', K.BOX, '#b8352a', 0.18, H - 1.74, 0, 0.34, 0.08, 0.014, 0, 0, 0, { w: 0.9 });
    }
  });
  B.circ(x, z, 0.15 * s, 0.2);
}
// 金锣：朱漆锣架，挂一面铜锣，旁边斜靠锣槌
function gong(B, x, z, s = 1) {
  const K = B.K;
  B.at(x, 0, z, 0, () => {
    for (const sx of [-1, 1]) {
      B.p('marble', K.BOX, '#e4ddd0', sx * 0.42 * s, 0.07 * s, 0, 0.18 * s, 0.14 * s, 0.26 * s);
      B.p('lacquer', K.BOX, '#8e2a1e', sx * 0.42 * s, 0.76 * s, 0, 0.07 * s, 1.3 * s, 0.07 * s);
      B.p('gold', K.SPH, '#d9a83a', sx * 0.42 * s, 1.45 * s, 0, 0.05 * s, 0.06 * s, 0.05 * s);
    }
    B.p('lacquer', K.BOX, '#8e2a1e', 0, 1.34 * s, 0, 0.98 * s, 0.08 * s, 0.08 * s);
    B.p('gold', K.BOX, '#c9952e', 0, 1.395 * s, 0, 1.0 * s, 0.03 * s, 0.1 * s);
    for (const sx of [-1, 1]) B.p('matte', K.BOX, '#3a2a22', sx * 0.13 * s, 1.2 * s, 0, 0.012, 0.22 * s, 0.012);
    B.p('bronze', K.cyl(1, 1, 24), '#7f6034', 0, 0.82 * s, 0, 0.32 * s, 0.05 * s, 0.32 * s, Math.PI / 2, 0, 0);
    B.p('bronze', K.cyl(1, 1, 24), '#b48d48', 0, 0.82 * s, 0.012, 0.27 * s, 0.05 * s, 0.27 * s, Math.PI / 2, 0, 0);
    B.p('bronze', K.SPH, '#c9a052', 0, 0.82 * s, 0.035, 0.08 * s, 0.08 * s, 0.03 * s);
    B.at(0.33 * s, 0, 0.16 * s, 0, () => {
      B.p('lacquer', K.cyl(1, 1, 6), '#6e2a1e', 0, 0.36 * s, 0, 0.014 * s, 0.7 * s, 0.014 * s, 0, 0, -0.32);
      B.p('cloth', K.SPH, '#b8352a', -0.11 * s, 0.7 * s, 0, 0.05 * s, 0.05 * s, 0.05 * s);
    });
  });
  B.block(x - 0.55 * s, z - 0.15, x + 0.55 * s, z + 0.15, 0.08);
}
// 签约案：朱漆长案、黄缎桌围；中文正本（黄绫折本）、英文本（羊皮纸 + 火漆）、章程匣（夹层）、笔墨与鹅毛笔
function treatyTable(B, x, z) {
  const K = B.K, low = B.low, W = 1.2, D = 0.5, H = 0.6;
  B.at(x, 0, z, 0, () => {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.p('lacquer', K.BOX, '#7a2219', sx * (W / 2 - 0.06), H / 2, sz * (D / 2 - 0.06), 0.06, H, 0.06);
    B.p('lacquer', K.BOX, '#8e2a1e', 0, H - 0.03, 0, W, 0.06, D);
    B.p('cloth', K.BOX, '#e2b13c', 0, H + 0.001, 0, W + 0.04, 0.012, D + 0.04);
    B.p('cloth', K.BOX, '#e2b13c', 0, H / 2 + 0.02, D / 2 + 0.026, W + 0.04, H - 0.02, 0.01);
    B.p('cloth', K.BOX, '#b8352a', 0, H - 0.06, D / 2 + 0.033, W + 0.04, 0.08, 0.008);
    B.p('gold', K.cyl(1, 1, 16), '#c9952e', 0, H * 0.42, D / 2 + 0.034, 0.12, 0.005, 0.12, Math.PI / 2, 0, 0);
    if (!low) B.p('cloth', K.cyl(1, 1, 16), '#b8352a', 0, H * 0.42, D / 2 + 0.037, 0.07, 0.004, 0.07, Math.PI / 2, 0, 0);
    // 中文正本：黄绫面折本 + 白签条
    B.p('cloth', K.BOX, '#d29a2c', -0.34, H + 0.022, 0.02, 0.26, 0.022, 0.34, 0, 0.05, 0);
    B.p('cloth', K.BOX, '#f3ead2', -0.38, H + 0.034, 0.0, 0.05, 0.002, 0.2, 0, 0.05, 0);
    // 英文本：摊开的两页羊皮纸，红丝带 + 火漆印
    B.p('cloth', K.BOX, '#efe2c0', 0.02, H + 0.012, 0.03, 0.34, 0.006, 0.3, 0, -0.08, 0);
    B.p('cloth', K.BOX, '#e8d8b0', 0.03, H + 0.018, 0.04, 0.32, 0.004, 0.28, 0, -0.14, 0);
    if (!low) for (let i = 0; i < 6; i++) B.p('matte', K.BOX, '#6a5a48', 0.03, H + 0.021, -0.06 + i * 0.035, 0.24 - (i % 3) * 0.03, 0.001, 0.008, 0, -0.14, 0, { ao: false });
    B.p('cloth', K.BOX, '#9e1f1a', 0.13, H + 0.022, 0.1, 0.02, 0.003, 0.16, 0, 0.5, 0);
    B.p('lacquer', K.cyl(1, 1, 12), '#9e1f1a', 0.12, H + 0.026, 0.13, 0.035, 0.01, 0.035);
    // 章程匣：朱漆金边，盖子半开（夹层里塞过东西）
    B.at(0.43, H + 0.012, -0.05, -0.12, () => {
      B.p('lacquer', K.BOX, '#8a1f17', 0, 0.06, 0, 0.3, 0.12, 0.22);
      B.p('gold', K.BOX, '#c9952e', 0, 0.12, 0, 0.31, 0.012, 0.23);
      B.p('gold', K.BOX, '#c9952e', 0, 0.015, 0, 0.31, 0.012, 0.23);
      B.at(0, 0.125, -0.11, 0, () => B.p('lacquer', K.BOX, '#9e2a1e', 0, 0.02, 0.11, 0.31, 0.03, 0.23, -0.5, 0, 0));
      B.p('cloth', K.BOX, '#efe2c0', 0, 0.125, 0.02, 0.24, 0.004, 0.15);
      if (!low) B.p('gold', K.cyl(1, 1, 12), '#e9b43c', 0, 0.06, 0.112, 0.035, 0.004, 0.035, Math.PI / 2, 0, 0);
    });
    // 砚台、笔架、毛笔；墨水瓶 + 鹅毛笔
    B.p('stone', K.BOX, '#2e2c2a', -0.12, H + 0.02, -0.16, 0.14, 0.03, 0.09);
    B.p('lacquer', K.cyl(1, 1, 6), '#3a2a22', -0.12, H + 0.04, -0.07, 0.006, 0.2, 0.006, 0, 0, Math.PI / 2);
    B.p('matte', K.cyl(0.8, 1, 10), '#1e2a3a', 0.24, H + 0.035, -0.15, 0.035, 0.06, 0.035);
    B.p('cloth', K.SPH, '#f4f0e6', 0.27, H + 0.15, -0.15, 0.014, 0.11, 0.03, 0, 0, -0.35);
  });
  B.block(x - W / 2, z - D / 2, x + W / 2, z + D / 2, 0.08);
}
// 宣讲台：朱漆矮台、金边、红毡；一侧斜面讲案（正对讲者）
function podium(B, x0, z0, x1, z1) {
  const K = B.K, low = B.low, h = 0.16, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, W = x1 - x0, D = z1 - z0;
  const NA = { ao: false };
  B.p('lacquer', K.BOX, '#9e2a1e', cx, h / 2, cz, W, h, D);
  B.p('gold', K.BOX, '#c9952e', cx, h - 0.012, cz, W + 0.02, 0.024, D + 0.02, 0, 0, 0, NA);
  B.p('gold', K.BOX, '#a8802a', cx, 0.015, cz, W + 0.03, 0.03, D + 0.03);
  B.p('cloth', K.BOX, '#d9a83a', cx, h + 0.003, cz, W - 0.06, 0.006, D - 0.05, 0, 0, 0, NA);
  B.p('cloth', K.BOX, '#b0302a', cx, h + 0.006, cz, W - 0.16, 0.006, D - 0.14, 0, 0, 0, NA);
  if (!low) for (let i = 0; i < 3; i++) B.p('gold', K.cyl(1, 1, 12), '#d9a83a', cx + (i - 1) * W * 0.3, h / 2, z1 + 0.003, 0.045, 0.006, 0.045, Math.PI / 2, 0, 0);
  B.p('lacquer', K.BOX, '#8e2a1e', cx, 0.04, z1 + 0.1, W * 0.5, 0.08, 0.2);
  B.p('gold', K.BOX, '#c9952e', cx, 0.081, z1 + 0.1, W * 0.5 + 0.01, 0.006, 0.21);
  // 讲案：在讲者左前方，案面斜向讲者
  const lx = x1 - 0.3, lz = z1 - 0.13;
  B.at(lx, h, lz, 1.22, () => {
    B.p('lacquer', K.BOX, '#7a2219', 0, 0.02, 0, 0.3, 0.04, 0.24);
    B.p('lacquer', K.cyl(0.75, 1, 8), '#7a2219', 0, 0.44, 0, 0.03, 0.82, 0.03);
    B.p('gold', K.cyl(1, 1, 8), '#c9952e', 0, 0.62, 0, 0.04, 0.03, 0.04);
    B.p('lacquer', K.BOX, '#8e2a1e', 0, 0.88, 0, 0.44, 0.035, 0.32, -0.45, 0, 0);
    B.p('gold', K.BOX, '#c9952e', 0, 0.86, 0, 0.46, 0.02, 0.34, -0.45, 0, 0);
    B.p('cloth', K.BOX, '#f1e6c8', 0, 0.9, 0.005, 0.3, 0.006, 0.22, -0.45, 0, 0);
  });
  B.circ(lx, lz, 0.13, 0.06);
  B.raise(x0, z0, x1, z1, h);
  B.ramp(x0, z1, x1, z1 + 0.22, h, 0);
  B.at(cx, 0, cz, Math.PI / 2, () => { B.ramp(-D / 2, W / 2, D / 2, W / 2 + 0.2, h, 0); });
  B.at(cx, 0, cz, -Math.PI / 2, () => { B.ramp(-D / 2, W / 2, D / 2, W / 2 + 0.2, h, 0); });
}
// 庑房：长条单檐悬山，前檐一排柱，槛墙支摘窗，隔几间一樘隔扇门（局部：沿 x 长 L，正面朝 +z）
function langWu(B, L, o = {}) {
  const K = B.K, d = o.d ?? 1.8, hc = o.hc ?? 1.35, base = 0.24, nb = Math.max(2, Math.round(L / 1.1)), bw = L / nb, zf = d / 2 - 0.3;
  B.p('marble', K.BOX, '#e2dbcd', 0, base / 2, 0, L + 0.4, base, d + 0.4);
  B.p('marble', K.BOX, '#ece6da', 0, base - 0.012, 0, L + 0.44, 0.024, d + 0.44);
  B.p('wall', K.BOX, '#b3402f', 0, base + hc / 2, -d / 2 + 0.14, L, hc, 0.26);
  B.p('brick', K.BOX, '#9b958c', 0, base + 0.17, -d / 2 + 0.14, L + 0.02, 0.34, 0.3);
  for (const sx of [-1, 1]) {
    B.p('wall', K.BOX, '#b3402f', sx * (L / 2 - 0.1), base + hc / 2, -0.15, 0.24, hc, d - 0.3);
    B.p('brick', K.BOX, '#9b958c', sx * (L / 2 - 0.1), base + 0.17, -0.15, 0.28, 0.34, d - 0.26);
  }
  for (let i = 0; i <= nb; i++) B.p('lacquer', K.cyl(1, 1.04, 8, true), '#a3271c', -L / 2 + i * bw, base + hc / 2, zf + 0.14, 0.06, hc, 0.06);   // 柱头柱脚都被压住，不要封口
  for (let i = 0; i < nb; i++) {
    const cx = -L / 2 + (i + 0.5) * bw, iw = bw - 0.12;
    if (i % 3 === 1) {
      for (const q of [-1, 1]) B.p('door', K.BOX, '#ffffff', cx + (q * iw) / 4, base + (hc - 0.3) / 2, zf, iw / 2 - 0.01, hc - 0.3, 0.04, 0, 0, 0, { uvr: UVR.geshan });
    } else {
      B.p('brick', K.BOX, '#9b958c', cx, base + 0.21, zf, iw, 0.42, 0.14);
      B.p('marble', K.BOX, '#ece6da', cx, base + 0.43, zf, iw, 0.025, 0.17);
      B.p('door', K.BOX, '#ffffff', cx, base + 0.44 + (hc - 0.74) / 2, zf, iw, hc - 0.74, 0.035, 0, 0, 0, { uvr: [0.25, 0.1, 0.5, 0.9] });
    }
    B.p('paint', K.BOX, '#ffffff', cx, base + hc - 0.08, zf + 0.14, bw - 0.1, 0.14, 0.1, 0, 0, 0, { uvr: i % 2 ? UVR.beamA : UVR.beamB });
  }
  B.p('paint', K.BOX, '#ffffff', 0, base + hc + 0.03, 0, L + 0.1, 0.06, d, 0, 0, 0, { uvf: FLAT.blue });
  B.at(0, base + hc + 0.06, 0, 0, () => roof(B, { type: 'xuanshan', W: L + 0.2, D: d + 0.7, H: 0.62, color: Y.yellow, ov: 0.35, ext: 0.14, coarse: true }));
  if (o.block !== false) B.block(-L / 2 - 0.2, -d / 2 - 0.2, L / 2 + 0.2, d / 2 + 0.2);
}
// 崇楼：和 cornerTower 一样的身子和下檐；顶上的攒尖不放脊兽（在图角上看不清，省下三千多面），宝顶自己补上
function thCornerTower(B, x, z, s = 1) {
  const K = B.K;
  B.at(x, 0, z, 0, () => {
    B.p('brick', K.BOX, '#9b958c', 0, 0.35 * s, 0, 1.5 * s, 0.7 * s, 1.5 * s);
    B.p('wall', K.BOX, '#b3402f', 0, 0.7 * s + 0.45 * s, 0, 1.05 * s, 0.9 * s, 1.05 * s);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.p('lacquer', K.COL, '#a3271c', sx * 0.5 * s, 1.15 * s, sz * 0.5 * s, 0.05 * s, 0.9 * s, 0.05 * s);
    B.p('paint', K.BOX, '#ffffff', 0, 1.62 * s, 0, 1.12 * s, 0.08 * s, 1.12 * s, 0, 0, 0, { uvr: UVR.beamA });
    B.at(0, 1.66 * s, 0, 0, () => roof(B, { type: 'wudian', W: 1.9 * s, D: 1.9 * s, H: 0.45 * s, color: Y.yellow, vs: 0.4, ov: 0.42 * s }));
    B.p('wall', K.BOX, '#b3402f', 0, 1.9 * s, 0, 0.75 * s, 0.36 * s, 0.75 * s);
    B.at(0, 2.08 * s, 0, 0, () => {
      const W = 1.3 * s, H = 0.62 * s, kk = Math.max(0.55, Math.min(1.7, 0.5 + 0.28 * W)), hc = H * Math.pow(0.97, 1.75);
      roof(B, { type: 'zanjian', W, H, color: Y.yellow, ov: 0.3 * s, vs: 0.97 });
      B.p('gold', K.cyl(0.6, 1, 10), '#c9952e', 0, hc + 0.06 * kk, 0, 0.08 * kk, 0.12 * kk, 0.08 * kk);
      B.p('gold', K.SPH, '#e9b43c', 0, hc + 0.18 * kk, 0, 0.075 * kk, 0.09 * kk, 0.075 * kk);
      B.p('gold', K.cone(8), '#e9b43c', 0, hc + 0.31 * kk, 0, 0.03 * kk, 0.14 * kk, 0.03 * kk);
    });
  });
}
// 太和门：七间重檐歇山，中间三间门（正中一间开着），两侧实墙；连宫墙、角楼。局部：门殿中心在原点
function taiheGate(B) {
  const K = B.K, low = B.low, base = 0.42, n = 7, d = 2.0, hc = 1.7, pm = 0.34;
  const o = { n, bw: 1.05, d, hc, base, open: true, gate: true, block: false, steps: false, fadeRoof: false, k: 1.1, name: 'taihemen', roof: { type: 'xieshan', double: !low, color: Y.yellow } };
  if (low) o.plaque = '太和门'; else o.plaque2 = '太和门';
  const { xs, W } = hall(B, o), c = (n - 1) >> 1;
  for (let i = 0; i < n; i++) {
    const x0 = xs[i], x1 = xs[i + 1], cx = (x0 + x1) / 2, bwid = x1 - x0;
    if (Math.abs(i - c) >= 2) {
      B.p('wall', K.BOX, '#b3402f', cx, base + (hc - 0.22) / 2, 0, bwid, hc - 0.22, 0.32);
      B.p('brick', K.BOX, '#9b958c', cx, base + 0.17, 0, bwid, 0.34, 0.38);
    } else if (i !== c) {
      for (const q of [-1, 1]) B.p('door', K.BOX, '#ffffff', cx + (q * (bwid - 0.16)) / 4, base + (hc - 0.34) / 2 + 0.04, 0, (bwid - 0.16) / 2 - 0.01, hc - 0.34, 0.06, 0, 0, 0, { uvr: UVR.gate });
      B.p('wall', K.BOX, '#b3402f', cx, base + hc - 0.13, 0, bwid, 0.26, 0.26);
      B.p('marble', K.BOX, '#e2dbcd', cx, base + 0.04, 0, bwid - 0.12, 0.08, 0.34);
    }
  }
  const x0 = xs[c] + 0.08, x1 = xs[c + 1] - 0.08, lw = (x1 - x0) / 2, lh = hc - 0.34;
  for (const sx of [-1, 1]) B.at(sx < 0 ? x0 : x1, base, 0, -sx * 1.3, () => B.p('door', K.BOX, '#ffffff', (-sx * lw) / 2, lh / 2 + 0.04, -0.03, lw, lh, 0.06, 0, 0, 0, { uvr: UVR.gate }));
  B.p('wall', K.BOX, '#b3402f', 0, base + hc - 0.13, 0, xs[c + 1] - xs[c], 0.26, 0.26);
  B.p('marble', K.BOX, '#e2dbcd', 0, base + 0.04, 0, x1 - x0, 0.08, 0.34);
  if (!low) for (const sx of [-1, 1]) B.p('marble', K.BOX, '#ddd5c6', sx * (lw + 0.2), base + 0.16, -0.26, 0.14, 0.32, 0.4);
  const ns = Math.max(2, Math.round(base / 0.08)), sw = xs[c + 2] - xs[c - 1] + 0.2;
  for (const sz of [1, -1]) {
    for (let s = 0; s < ns; s++) B.p('marble', K.BOX, s % 2 ? '#e4ddd0' : '#ebe5d9', 0, (base * (s + 0.5)) / ns, sz * (d / 2 + pm + (0.15 * (ns - s)) / 2), sw, base / ns, 0.15 * (ns - s));
    const run = 0.15 * ns, Ls = Math.hypot(base, run), a = Math.atan2(base, run), t = 0.08;
    B.p('marble', K.BOX, '#e7e0d2', 0, base / 2 + 0.025 - (t / 2) * Math.cos(a), sz * (d / 2 + pm + run / 2) - sz * (t / 2) * Math.sin(a), 0.62, t, Ls, sz * a, 0, 0);
  }
  // 寻路：两侧挡住，正中一间可过；北面台阶是坡
  B.block(-W / 2 - pm, -d / 2 - pm, xs[c] - 0.02, d / 2 + pm);
  B.block(xs[c + 1] + 0.02, -d / 2 - pm, W / 2 + pm, d / 2 + pm);
  B.raise(xs[c] + 0.1, -d / 2 - pm, xs[c + 1] - 0.1, d / 2 + pm, base);
  B.ramp(-sw / 2, -(d / 2 + pm), sw / 2, -(d / 2 + pm + 0.15 * ns), base, 0);
  // 宫墙 + 角楼（崇楼）
  for (const sx of [-1, 1]) {
    wall(B, [[sx * (W / 2 + 0.3), 0], [sx * 15.5, 0]], { h: 1.95, th: 0.55 });
    thCornerTower(B, sx * 16.3, 0, 1.15);
    B.block(sx * 16.3 - 0.86, -0.86, sx * 16.3 + 0.86, 0.86, 0.2);
  }
}
// 御路石浮雕（画在画布的一块矩形里，上端 = 台阶顶）：海水江崖、祥云、游龙戏珠；kind 'short' 是短御路（团龙）
function drawYulu(P, x0, z0, x1, z1, kind) {
  const { g, X, Z, U } = P, w = U(x1 - x0), h = U(z1 - z0), s = Math.min(w, h) / 100, r = rng(kind === 'short' ? 77 : 55);
  g.save(); g.translate(X(x0), Z(z0));
  g.fillStyle = '#e5dece'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '150,140,120' : '255,252,244'},0.08)`; g.beginPath(); g.arc(r() * w, r() * h, s * (2 + r() * 6), 0, 7); g.fill(); }
  const path = (f, col, lw, dx = 0, dy = 0) => { g.save(); g.translate(dx, dy); g.strokeStyle = col; g.lineWidth = Math.max(1, lw); g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); f(); g.stroke(); g.restore(); };
  const relief = (f, lw) => { path(f, 'rgba(92,78,58,0.55)', lw, s * 0.9, s * 1.1); path(f, 'rgba(255,253,246,0.95)', lw, -s * 0.5, -s * 0.6); path(f, '#ddd5c4', lw * 0.72); };
  const frame = (i, col, lw) => { g.strokeStyle = col; g.lineWidth = Math.max(1, lw); g.strokeRect(s * i, s * i, w - 2 * s * i, h - 2 * s * i); };
  frame(2.5, 'rgba(100,86,66,0.6)', s * 1.4); frame(4, 'rgba(255,252,244,0.85)', s * 0.9); frame(6.5, 'rgba(120,104,82,0.35)', s * 0.7);
  const cloud = (cx, cy, k) => relief(() => { g.moveTo(cx - 5 * k * s, cy); g.arc(cx - 2.5 * k * s, cy, 2.5 * k * s, Math.PI, 0); g.arc(cx + 1.5 * k * s, cy - 1.2 * k * s, 2 * k * s, Math.PI, Math.PI * 1.9); g.moveTo(cx - 1 * k * s, cy + 2 * k * s); g.quadraticCurveTo(cx + 3 * k * s, cy + 3.5 * k * s, cx + 6 * k * s, cy + 1 * k * s); }, s * 1.6 * k);
  // 海水：底部几层弧线 + 三座山尖
  const wy = h - s * 8;
  for (let row = 0; row < 3; row++) for (let i = -1; i < 8; i++) { const cx = (w * (i + (row % 2) * 0.5)) / 7, cy = wy - row * s * 4.5; relief(() => g.arc(cx, cy, w / 15, Math.PI * 1.05, Math.PI * 1.95), s * 1.4); }
  for (const [cx, k] of [[0.5, 1], [0.24, 0.7], [0.76, 0.7]]) relief(() => { g.moveTo(w * cx - s * 7 * k, wy + s * 2); g.lineTo(w * cx, wy - s * 14 * k); g.lineTo(w * cx + s * 7 * k, wy + s * 2); g.moveTo(w * cx - s * 3 * k, wy - s * 3); g.lineTo(w * cx, wy - s * 9 * k); }, s * 1.5);
  if (kind === 'short') {
    // 团龙：一圈盘龙 + 中间宝珠
    const cx = w / 2, cy = h * 0.42, R = Math.min(w, h) * 0.26;
    relief(() => { g.arc(cx, cy, R, 0.3, Math.PI * 2 - 0.2); }, s * 7);
    path(() => { for (let a = 0.4; a < Math.PI * 2 - 0.3; a += 0.32) { g.moveTo(cx + Math.cos(a) * (R - s * 2), cy + Math.sin(a) * (R - s * 2)); g.arc(cx + Math.cos(a) * R, cy + Math.sin(a) * R, s * 2.2, a + Math.PI, a + Math.PI * 1.8); } }, 'rgba(110,94,72,0.45)', s * 0.8);
    relief(() => { g.ellipse(cx + R * 0.95, cy - R * 0.2, s * 6, s * 4.5, -0.6, 0, 7); }, s * 3);
    relief(() => { g.arc(cx, cy, s * 4.5, 0, 7); }, s * 2);
    for (const [x, y, k] of [[0.18, 0.18, 0.8], [0.8, 0.16, 0.75], [0.15, 0.7, 0.7], [0.86, 0.62, 0.7]]) cloud(w * x, h * y, k);
  } else {
    // 游龙戏珠：S 形龙身（鳞、背鳍、四爪），龙头朝上，前面一颗火珠
    for (const [x, y, k] of [[0.2, 0.15, 0.9], [0.78, 0.2, 0.8], [0.15, 0.52, 0.85], [0.84, 0.5, 0.8], [0.3, 0.74, 0.75], [0.72, 0.76, 0.7]]) cloud(w * x, h * y, k);
    const P0 = [w * 0.76, h * 0.8], C1 = [w * 0.1, h * 0.7], C2 = [w * 0.95, h * 0.42], P1 = [w * 0.4, h * 0.27];
    const bz = t => { const u = 1 - t; return [u * u * u * P0[0] + 3 * u * u * t * C1[0] + 3 * u * t * t * C2[0] + t * t * t * P1[0], u * u * u * P0[1] + 3 * u * u * t * C1[1] + 3 * u * t * t * C2[1] + t * t * t * P1[1]]; };
    const body = () => { g.moveTo(...P0); g.bezierCurveTo(...C1, ...C2, ...P1); };
    relief(body, s * 9);
    path(() => { for (let t = 0.04; t < 0.98; t += 0.035) { const [x, y] = bz(t); g.moveTo(x - s * 1.6, y); g.arc(x, y, s * 1.6, Math.PI, Math.PI * 2); } }, 'rgba(110,94,72,0.5)', s * 0.7);
    path(() => { for (let t = 0.05; t < 0.95; t += 0.05) { const [x, y] = bz(t), [x2, y2] = bz(t + 0.01), nx = -(y2 - y), ny = x2 - x, l = Math.hypot(nx, ny) || 1; g.moveTo(x + (nx / l) * s * 4.5, y + (ny / l) * s * 4.5); g.lineTo(x + (nx / l) * s * 7.5, y + (ny / l) * s * 7.5); } }, 'rgba(255,252,244,0.85)', s * 1.1);
    for (const t of [0.22, 0.42, 0.62, 0.82]) { const [x, y] = bz(t); relief(() => { g.moveTo(x, y); g.lineTo(x + s * (t < 0.5 ? -6 : 6), y + s * 5); g.lineTo(x + s * (t < 0.5 ? -9 : 9), y + s * 4); }, s * 2); }
    const [hx, hy] = P1;
    relief(() => { g.ellipse(hx - s * 2, hy - s * 3, s * 7, s * 5.5, -0.5, 0, 7); }, s * 3.2);
    relief(() => { g.moveTo(hx + s * 1, hy - s * 7); g.quadraticCurveTo(hx + s * 6, hy - s * 13, hx + s * 11, hy - s * 12); g.moveTo(hx - s * 4, hy - s * 8); g.quadraticCurveTo(hx - s * 2, hy - s * 15, hx + s * 3, hy - s * 17); }, s * 1.4);
    relief(() => { g.moveTo(hx - s * 8, hy - s * 2); g.quadraticCurveTo(hx - s * 16, hy + s * 1, hx - s * 20, hy - s * 6); }, s * 1);
    const px = w * 0.62, py = h * 0.13;
    relief(() => g.arc(px, py, s * 4.2, 0, 7), s * 2.4);
    path(() => { for (let a = 0; a < 6.28; a += 0.8) { g.moveTo(px + Math.cos(a) * s * 6, py + Math.sin(a) * s * 6); g.lineTo(px + Math.cos(a + 0.3) * s * 9.5, py + Math.sin(a + 0.3) * s * 9.5); } }, 'rgba(110,94,72,0.45)', s * 1);
  }
  g.restore();
}
// 台面铺地（一张画布贴几块台面）：ext = 画布范围，quads = [[x0,z0,x1,z1,y]]
function paveTop(B, ext, quads, paint, extra = []) {
  const T = B.T, ppu = B.low ? 22 : 40, [X0, Z0, X1, Z1] = ext, W = X1 - X0, D = Z1 - Z0;
  const cv = document.createElement('canvas');
  cv.width = Math.round(W * ppu); cv.height = Math.round(D * ppu);
  const g = cv.getContext('2d');
  paint({ g, X: x => (x - X0) * ppu, Z: z => (z - Z0) * ppu, U: v => v * ppu, r: rng(4321), W, D });
  const pos = [], uv = [], nor = [];
  for (const [x0, z0, x1, z1, y] of quads) {
    const v = [[x0, z1], [x1, z1], [x1, z0], [x0, z0]];
    for (const k of [0, 1, 2, 0, 2, 3]) { const [x, z] = v[k]; pos.push(x, y, z); nor.push(0, 1, 0); uv.push((x - X0) / W, 1 - (z - Z0) / D); }
  }
  for (const { p, c } of extra) {
    const a = [p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]], b = [p[2][0] - p[0][0], p[2][1] - p[0][1], p[2][2] - p[0][2]];
    let n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const l = Math.hypot(...n) || 1; n = n.map(q => q / l);
    if (n[1] < 0) n = n.map(q => -q);
    for (const k of [0, 1, 2, 0, 2, 3]) { pos.push(...p[k]); nor.push(...n); uv.push((c[k][0] - X0) / W, 1 - (c[k][1] - Z0) / D); }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  const tex = new T.CanvasTexture(cv);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = B.low ? 4 : 8;
  const m = new T.Mesh(geo, new T.MeshStandardMaterial({ map: tex, roughness: 0.62, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }));
  m.receiveShadow = true;
  m.name = 'pave';
  B.root.add(m);
  return m;
}
// 画布上铺石板（错缝）：每块深浅不一，缝 + 斜光倒角
function slabs(P, x0, z0, x1, z1, o = {}) {
  const { g, X, Z, U, r } = P, w = o.w || 0.9, h = o.h || 0.6, base = hexRGB(o.col || '#e7e1d4'), v = o.v ?? 0.04, lw = Math.max(1, U(0.02));
  g.save(); g.beginPath(); g.rect(X(x0), Z(z0), U(x1 - x0), U(z1 - z0)); g.clip();
  for (let z = Math.floor(z0 / h) * h; z < z1; z += h) {
    const off = o.stagger === false ? 0 : (pmod(Math.round(z / h), 2) * w) / 2;
    for (let x = Math.floor(x0 / w) * w - off; x < x1; x += w) {
      g.fillStyle = rgbS(base, 1 + (r() - 0.5) * 2 * v); g.fillRect(X(x), Z(z), U(w), U(h));
      g.fillStyle = 'rgba(255,252,240,0.16)'; g.fillRect(X(x), Z(z + h) - lw * 1.6, U(w), lw);
      g.fillStyle = 'rgba(70,60,45,0.10)'; g.fillRect(X(x), Z(z) + lw * 0.4, U(w), lw);
    }
  }
  g.strokeStyle = o.seam || 'rgba(110,98,80,0.38)'; g.lineWidth = lw; g.beginPath();
  for (let z = Math.floor(z0 / h) * h; z <= z1; z += h) {
    g.moveTo(X(x0), Z(z)); g.lineTo(X(x1), Z(z));
    const off = o.stagger === false ? 0 : (pmod(Math.round(z / h), 2) * w) / 2;
    for (let x = Math.floor(x0 / w) * w - off; x <= x1; x += w) { g.moveTo(X(x), Z(z)); g.lineTo(X(x), Z(z + h)); }
  }
  g.stroke(); g.restore();
}
// 软斑：一圈渐隐的圆（地面污渍、积水印、落地阴影）
function softSpot(P, x, z, R, col) {
  const { g, X, Z, U } = P, gr = g.createRadialGradient(X(x), Z(z), 0, X(x), Z(z), U(R));
  gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(X(x - R), Z(z - R), U(2 * R), U(2 * R));
}
// 香烟：细细一缕往上飘，夜里换成暗色（粒子不受光，白烟在夜里会发亮）
function incense(B, x, y, z, o = {}) {
  const K = B.K, T = B.T, n = o.n || 16, P = particleSystem(B, n, K.puff), r = rng(Math.round(x * 5 + z * 9) + 11);
  const life = o.life || 5, day = new T.Color(o.color || '#e4dfd6'), nite = new T.Color(o.night || '#3b4160'), c = day.clone(), st = [];
  for (let i = 0; i < n; i++) { st[i] = { age: (i / n) * life, dx: (r() - 0.5) * 0.06, ph: r() * 6 }; P.pos.set([x, y + (i / n) * 1.2, z], i * 3); P.rot[i] = r() * 6; }
  B.onNight(v => c.copy(v ? nite : day));
  B.onUpdate((t, dt) => {
    for (let i = 0; i < n; i++) {
      const s = st[i];
      s.age += dt;
      if (s.age >= life) { s.age = 0; s.dx = (r() - 0.5) * 0.06; s.ph = r() * 6; P.pos.set([x + (r() - 0.5) * 0.05, y, z + (r() - 0.5) * 0.05], i * 3); P.rot[i] = r() * 6; }
      const k = s.age / life;
      P.pos[i * 3] += (s.dx + Math.sin(t * 0.8 + s.ph + k * 3) * 0.05 + (o.drift ?? 0.04)) * dt;
      P.pos[i * 3 + 1] += (o.rise || 0.28) * dt * (1 - k * 0.5);
      P.pos[i * 3 + 2] += Math.cos(t * 0.6 + s.ph) * 0.03 * dt;
      P.size[i] = (o.s0 || 0.1) + k * (o.s1 || 0.7);
      P.col.set([c.r, c.g, c.b, (o.alpha || 0.3) * Math.sin(Math.PI * Math.min(1, k * 1.5 + 0.04)) * (1 - k)], i * 4);
      P.rot[i] += dt * 0.25;
    }
    P.flush();
  });
}
// 晨雾：贴地的大团薄雾慢慢横移（只在白天）
function groundMist(B, area, n, o = {}) {
  const K = B.K, T = B.T, P = particleSystem(B, n, K.puff), r = rng(n * 13 + 3), c = new T.Color(o.color || '#f4eee4');
  const [x0, z0, x1, z1] = area, st = [];
  for (let i = 0; i < n; i++) {
    st[i] = { vx: 0.05 + r() * 0.07, ph: r() * 6.28, a: (o.alpha || 0.08) * (0.6 + r() * 0.4) };
    P.pos.set([x0 + r() * (x1 - x0), (o.y || 0.3) + r() * (o.dy || 0.5), z0 + r() * (z1 - z0)], i * 3);
    P.size[i] = (o.s || 2.6) * (0.7 + r() * 0.6); P.rot[i] = r() * 6;
    P.col.set([c.r, c.g, c.b, 0], i * 4);
  }
  let night = false;
  B.onNight(v => { night = v; P.pts.visible = !v; });
  B.onUpdate((t, dt) => {
    if (night) return;
    for (let i = 0; i < n; i++) {
      let x = P.pos[i * 3] + st[i].vx * dt;
      if (x > x1) x = x0;
      P.pos[i * 3] = x;
      const e = Math.min(1, Math.min(x - x0, x1 - x) / 2);
      P.col[i * 4 + 3] = st[i].a * e * (0.75 + 0.25 * Math.sin(t * 0.3 + st[i].ph));
      P.rot[i] += dt * 0.02;
    }
    P.flush();
  });
}

// ---------------- 太和殿广场 ----------------
// 三台（T1/T2/T3）：前沿 F1/F2/F3；丹陛 A（广场→二台，宽 4）、B（二台平台→三台，宽 3）；宝座、华盖在三台前沿；
// 讲台在丹陛下；百官、使团站在广场两侧；南面太和门、宫墙、崇楼（一组，挡人时淡出）
// The honour guard's regalia (lubu) stood out along a ceremonial square, each staff in a white marble drum:
// 'san' a parasol (a drum canopy of layered flounces with gilt bands, a fringe and a gilt finial), 'shan' a round
// ceremonial fan, 'gua' a gilt ribbed melon on a staff, 'yue' a gilt axe under a spear point. Fans and axes face local +z
function regalia(B, x, z, kind, col = '#e6b43a', s = 1, ry = 0) {
  const K = B.K, gd = '#d9a83a', red = '#8e2a1e', alt = col === '#e6b43a' ? '#c8402f' : '#e6b43a';
  const H = (kind === 'san' ? 2.45 : kind === 'shan' ? 2.2 : 2.0) * s, cell = bannerCell(B.T, col), c0 = cell * 0.5;
  // painted silk from the banner atlas (banners.js): the navy header band with gold cloud scrolls, and the medallion
  const HEAD = [c0 + 0.003, 0.917, c0 + 0.497, 0.997], MEDAL = [c0 + 0.0547, 0.5635, c0 + 0.4453, 0.8154];
  B.at(x, 0, z, ry, () => {
    B.p('marble', K.cyl(1, 1.1, 10), '#e4ddd0', 0, 0.05 * s, 0, 0.11 * s, 0.1 * s, 0.11 * s);
    B.p('gold', K.cyl(1, 1, 10), gd, 0, 0.115 * s, 0, 0.04 * s, 0.03 * s, 0.04 * s);
    B.p('lacquer', K.cyl(0.8, 1, 8), red, 0, H / 2, 0, 0.022 * s, H, 0.022 * s);
    if (kind === 'san') {
      const y = H, R = 0.3 * s, dh = 0.1 * s;
      B.p('cloth', K.SPH, col, 0, y, 0, R * 0.97, 0.1 * s, R * 0.97);
      for (let i = 0; i < 3; i++) {
        const yy = y - (i + 0.5) * dh, rr = R * (1 + i * 0.05);
        if (i === 1 && K.CLOTH) B.p('banner', K.cyl(1, 1, 18), '#ffffff', 0, yy, 0, rr, dh, rr, 0, 0, 0, { uvr: HEAD });
        else B.p('cloth', K.cyl(1, 1, 18), i === 1 ? alt : col, 0, yy, 0, rr, dh, rr);
        B.p('gold', K.cyl(1, 1, 18), gd, 0, yy - dh / 2, 0, rr + 0.008 * s, 0.014 * s, rr + 0.008 * s);
      }
      B.p('cloth', K.cyl(1, 1.08, 18), '#b8352a', 0, y - 3 * dh - 0.04 * s, 0, R * 1.08, 0.08 * s, R * 1.08, 0, 0, 0, { w: 0.2, wy: -1 });
      B.p('gold', K.SPH, gd, 0, y + 0.1 * s, 0, 0.045 * s, 0.05 * s, 0.045 * s);
      B.p('gold', K.cone(8), gd, 0, y + 0.19 * s, 0, 0.022 * s, 0.11 * s, 0.022 * s);
    } else if (kind === 'shan') {
      const y = H + 0.16 * s;
      // a tall oval of painted silk in a gilt rim
      B.p('gold', K.cyl(1, 1, 24), gd, 0, y, 0, 0.27 * s, 0.03 * s, 0.34 * s, Math.PI / 2, 0, 0);
      // the cap is spun a quarter turn about the staff axis first so the medallion's texture stands upright
      if (K.CLOTH) B.p('banner', K.cyl(1, 1, 24), '#ffffff', 0, y, 0.018 * s, 0.31 * s, 0.012 * s, 0.24 * s, Math.PI / 2, Math.PI / 2, 0, { uvr: MEDAL });
      else { B.p('cloth', K.cyl(1, 1, 24), col, 0, y, 0.018 * s, 0.24 * s, 0.012 * s, 0.31 * s, Math.PI / 2, 0, 0); B.p('gold', K.ICO0, gd, 0, y + 0.01 * s, 0.026 * s, 0.11 * s, 0.12 * s, 0.012 * s, 0, 0, 0.4); }
      B.p('cloth', K.cyl(1, 1, 24), alt, 0, y, -0.018 * s, 0.24 * s, 0.012 * s, 0.31 * s, Math.PI / 2, 0, 0);
      B.p('gold', K.SPH, gd, 0, y + 0.37 * s, 0, 0.03 * s, 0.04 * s, 0.03 * s);
    } else if (kind === 'gua') {
      const y = H + 0.12 * s;
      for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; B.p('gold', K.SPH, gd, Math.cos(a) * 0.04 * s, y, Math.sin(a) * 0.04 * s, 0.05 * s, 0.11 * s, 0.05 * s, 0, -a, 0); }
      B.p('gold', K.cone(8), gd, 0, y - 0.1 * s, 0, 0.06 * s, 0.07 * s, 0.06 * s, Math.PI, 0, 0);
      B.p('gold', K.SPH, gd, 0, y + 0.12 * s, 0, 0.02 * s, 0.03 * s, 0.02 * s);
    } else { // yue
      B.p('gold', K.cone(6), gd, 0, H + 0.18 * s, 0, 0.03 * s, 0.24 * s, 0.03 * s);
      B.p('gold', K.BOX, gd, 0.1 * s, H, 0, 0.18 * s, 0.17 * s, 0.014 * s);
      B.p('gold', K.cyl(1, 1, 16), gd, 0.19 * s, H, 0, 0.1 * s, 0.014 * s, 0.1 * s, Math.PI / 2, 0, 0);
      B.p('cloth', K.cone(8), '#b8352a', 0, H - 0.16 * s, 0, 0.05 * s, 0.12 * s, 0.05 * s, Math.PI, 0, 0, { w: 0.3, wy: -1 });
    }
  });
  B.circ(x, z, 0.14 * s, 0.12);
}
function buildTaihe(B) {
  const K = B.K, low = B.low;
  const T1 = 0.4, T2 = 0.8, T3 = 1.2, F1 = -3.9, F2 = -4.4, F3 = -6.2, NZ = -14.6, X1 = 10, X2 = 9.2, X3 = 8.4;
  const A0 = -3.55, HZ = -11.5, GZ = 13, WA = 4.0, WB = 3.0;
  // ---- 地面：海墁长砖（错缝横铺）、御道、钱眼、污渍与落叶 ----
  const G = groundPainter(B, { pad: 3.0, seed: 919, base: '#c0b5a0' });
  const P0 = { g: G.g, X: G.X, Z: G.Z, U: G.U, r: G.r };
  slabs(P0, G.X0, G.Z0, G.X1, G.Z1, { w: 0.62, h: 0.31, col: '#ab9f88', v: 0.08, seam: 'rgba(70,56,40,0.4)' });
  for (let i = 0; i < (low ? 40 : 110); i++) {
    const x = G.X0 + G.r() * (G.X1 - G.X0), z = G.Z0 + G.r() * (G.Z1 - G.Z0);
    softSpot(P0, x, z, 0.6 + G.r() * 2.2, G.r() < 0.55 ? 'rgba(84,70,52,0.09)' : 'rgba(255,248,232,0.08)');
  }
  imperialWay(G, -1.25, 1.25, A0 + 0.05, GZ + 2.6, { size: 0.84, col: '#e2d8c3', mid: '#dbd0b8' });
  for (const sx of [-1, 1]) G.bricks({ rect: sx < 0 ? [-1.55, A0 + 0.05, -1.25, GZ + 2.6] : [1.25, A0 + 0.05, 1.55, GZ + 2.6] }, { size: 0.3, col: '#b9ad95', v: 0.05, stagger: false, bevel: false });
  // 钱眼（排水口）
  const drain = (x, z) => {
    const { g, X, Z, U } = G;
    g.fillStyle = 'rgba(70,62,52,0.5)'; g.beginPath(); g.arc(X(x), Z(z), U(0.13), 0, 7); g.fill();
    g.fillStyle = '#a49884'; g.beginPath(); g.arc(X(x), Z(z), U(0.105), 0, 7); g.fill();
    g.fillStyle = 'rgba(38,32,26,0.9)'; g.fillRect(X(x) - U(0.035), Z(z) - U(0.035), U(0.07), U(0.07));
  };
  for (const sx of [-1, 1]) for (const z of [-1.4, 2.6, 6.6, 10.4]) { drain(sx * 7.9, z); drain(sx * 12.6, z + 1.2); }
  for (const sx of [-1, 1]) {
    litter(G, sx * 14.7, -6.5, 1.6, low ? 20 : 46, ['#d9a83a', '#c9802a', '#e0b84a', '#9a6a3a']);
    litter(G, sx * 14.9, 9.0, 1.8, low ? 20 : 50, ['#d9a83a', '#c9802a', '#e0b84a', '#9a6a3a']);
    litter(G, sx * 5.5, 12.0, 1.4, low ? 14 : 30, ['#d9a83a', '#c9802a', '#e0b84a']);
    litter(G, sx * 10.6, -4.3, 1.0, low ? 12 : 26, ['#d9a83a', '#c9802a', '#e0b84a']);
  }
  G.ao([[-10.12, -15.6, 10.12, -3.82], [-17.6, -13.8, -15.0, -3.4], [15.0, -13.8, 17.6, -3.4], [-17.6, 2.4, -15.0, 12.4], [15.0, 2.4, 17.6, 12.4],
    [-17.6, -3.9, -14.3, 2.3], [14.3, -3.9, 17.6, 2.3], [-4.4, 11.5, 4.4, 15.6], [-17.6, 12.55, 17.6, 15.6], [-15.4, -15.6, -10.1, -11.8], [10.1, -15.6, 15.4, -11.8]], 0.55, 0.42);
  G.ao([[-2.2, -3.62, 2.2, -3.5], [-0.95, -3.55, 0.95, -2.75]], 0.25, 0.3);
  G.finish({ edge: '#a8946e' });

  // ---- 三台：须弥座、栏杆、螭首 ----
  xumi(B, -X1, NZ, -2.16, F1, T1, 'sw');
  xumi(B, 2.16, NZ, X1, F1, T1, 'se');
  onLevel(B, T1, () => xumi(B, -X2, NZ, X2, F2, T2 - T1, 'swe', { gap: [-2.2, 2.2] }));
  onLevel(B, T2, () => xumi(B, -X3, NZ, X3, F3, T3 - T2, 'swe', { gap: [-1.7, 1.7] }));
  for (const sx of [-1, 1]) {
    railLite(B, [sx * 2.24, F1 - 0.03], [sx * (X1 - 0.03), F1 - 0.03], T1, 0.3, 0.55);
    railLite(B, [sx * (X1 - 0.03), F1 - 0.03], [sx * (X1 - 0.03), NZ + 0.3], T1, 0.3, 0.75);
    railing(B, [sx * 2.24, F2 - 0.03], [sx * (X2 - 0.03), F2 - 0.03], T2, 0.32);
    railLite(B, [sx * (X2 - 0.03), F2 - 0.03], [sx * (X2 - 0.03), NZ + 0.3], T2, 0.32, 0.7);
    railing(B, [sx * 1.74, F3 - 0.03], [sx * (X3 - 0.03), F3 - 0.03], T3, 0.34);
    railLite(B, [sx * (X3 - 0.03), F3 - 0.03], [sx * (X3 - 0.03), NZ + 0.3], T3, 0.34, 0.65);
    chiShou(B, [sx * 2.7, F1], [sx * X1, F1], T1, 0, 1);
    chiShou(B, [sx * 2.7, F2], [sx * X2, F2], T2, 0, 1);
    chiShou(B, [sx * 2.2, F3], [sx * X3, F3], T3, 0, 1);
  }
  // ---- 丹陛：广场→二台（A）、二台平台→三台（B）；平台正中一道御路石 ----
  let qa, qb;
  B.at(0, 0, F2, 0, () => { qa = danbi(B, WA, T2, 0.85, { hh: 0.3 }).quad; });
  B.at(0, T2, F3, 0, () => { qb = danbi(B, WB, T3 - T2, 0.5, { hh: 0.28, yw: 1.0 }).quad; });
  onLevel(B, T2, () => {
    B.p('marble', K.BOX, '#efe9dd', 0, 0.012, (F2 + F3 + 0.5) / 2, 1.24, 0.024, F2 - F3 - 0.5, 0, 0, 0, { ao: false });
    for (const sx of [-1, 1]) B.p('marble', K.BOX, '#f3eee4', sx * 0.6, 0.026, (F2 + F3 + 0.5) / 2, 0.05, 0.01, F2 - F3 - 0.5, 0, 0, 0, { ao: false });
  });
  // 台面铺地：一张画布，三块台面；殿基底下看不见的两块画布用来画两道御路石的浮雕
  const RA = [-5.0, -13.6, -0.6, -9.2], RB = [0.6, -13.6, 4.0, -11.2], cq = R => [[R[0], R[3]], [R[2], R[3]], [R[2], R[1]], [R[0], R[1]]];
  paveTop(B, [-X1 - 0.1, NZ, X1 + 0.1, F1 + 0.08], [[-X1 - 0.07, F2 - 0.05, -2.16, F1 + 0.07, T1 + 0.002], [2.16, F2 - 0.05, X1 + 0.07, F1 + 0.07, T1 + 0.002],
    [-X2 - 0.07, F3 - 0.1, X2 + 0.07, F2 + 0.07, T2 + 0.002], [-X3 - 0.07, NZ, X3 + 0.07, F3 + 0.07, T3 + 0.002]], P => {
    const { g, X, Z, U } = P;
    g.fillStyle = '#ddd6c8'; g.fillRect(0, 0, g.canvas.width, g.canvas.height);
    slabs(P, -X1 - 0.1, F2 - 0.1, X1 + 0.1, F1 + 0.08, { w: 0.5, h: 0.5, col: '#ddd6c8', stagger: false });
    slabs(P, -X2 - 0.1, F3 - 0.1, X2 + 0.1, F2 + 0.08, { w: 0.92, h: 0.6, col: '#dfd8ca', v: 0.05 });
    slabs(P, -X3 - 0.1, NZ, X3 + 0.1, F3 + 0.08, { w: 1.04, h: 0.72, col: '#e0d9cb', v: 0.05 });
    slabs(P, -0.78, -9.3, 0.78, F3 + 0.08, { w: 0.78, h: 0.78, col: '#efe9dd', stagger: false, seam: 'rgba(140,120,90,0.42)' });
    g.strokeStyle = 'rgba(150,130,100,0.35)'; g.lineWidth = Math.max(1, U(0.02));
    for (let z = -9.2; z < F3 - 0.3; z += 0.78) { g.beginPath(); g.ellipse(X(0), Z(z + 0.39), U(0.24), U(0.2), 0, 0, 7); g.stroke(); }
    for (let i = 0; i < (B.low ? 30 : 90); i++) {
      const x = -X1 + P.r() * 2 * X1, z = NZ + P.r() * (F1 - NZ);
      g.strokeStyle = `rgba(150,146,138,${0.08 + P.r() * 0.1})`; g.lineWidth = Math.max(1, U(0.012));
      g.beginPath(); g.moveTo(X(x), Z(z)); g.bezierCurveTo(X(x + 0.3), Z(z + (P.r() - 0.5) * 0.4), X(x + 0.5), Z(z + (P.r() - 0.5) * 0.4), X(x + 0.8 * P.r() + 0.2), Z(z + (P.r() - 0.5) * 0.6)); g.stroke();
    }
    // 栏杆脚、台缘、器物底下的落地暗影
    const band = (x0, z0, x1, z1) => { g.fillStyle = 'rgba(90,78,60,0.16)'; g.fillRect(X(x0), Z(z0), U(x1 - x0), U(z1 - z0)); };
    for (const sx of [-1, 1]) {
      band(sx < 0 ? -X2 : 2.24, F2 - 0.14, sx < 0 ? -2.24 : X2, F2);
      band(sx < 0 ? -X3 : 1.74, F3 - 0.14, sx < 0 ? -1.74 : X3, F3);
      band(sx < 0 ? -X2 : X2 - 0.14, NZ, sx < 0 ? -X2 + 0.14 : X2, F2);
      band(sx < 0 ? -X3 : X3 - 0.14, NZ, sx < 0 ? -X3 + 0.14 : X3, F3);
      for (const [x, z, R] of [[2.9, -7.85, 0.5], [4.4, -7.85, 0.55], [6.0, -7.75, 0.45], [7.65, -8.0, 0.45], [4.8, -5.05, 0.45], [7.0, -5.05, 0.45], [2.2, -5.9, 0.3]]) softSpot(P, sx * x, z, R, 'rgba(80,68,52,0.32)');
      softSpot(P, sx * 3.1, -5.75, 0.7, 'rgba(80,68,52,0.22)');
    }
    g.fillStyle = 'rgba(80,68,52,0.22)'; g.fillRect(X(-6.9), Z(-9.3), U(13.8), U(0.5));
    softSpot(P, 0, -7.65, 1.5, 'rgba(80,68,52,0.22)');
    drawYulu(P, ...RA, 'long');
    drawYulu(P, ...RB, 'short');
  }, [{ p: qa, c: cq(RA) }, { p: qb, c: cq(RB) }]);


  // ---- 寻路：整座三台先挡住，再挖出平台、二台、三台前部；台阶是坡 ----
  B.blockSoft(-X1, NZ, X1, F1);
  B.carveRect(-WA / 2, F2 - 0.05, WA / 2, A0 + 0.25, 0);
  B.carveRect(-X2, F3, X2, F2, 0);
  B.carveRect(-X3, -9.4, X3, F3 + 0.05, 0);
  B.raise(-X2, F3, X2, F2, T2);
  B.raise(-X3, NZ, X3, F3, T3);
  for (const sx of [-1, 1]) {
    B.seg(sx * 2.24, F2 - 0.03, sx * X2, F2 - 0.03, 0.05);
    B.seg(sx * X2, F2, sx * X2, F3, 0.05);
    B.seg(sx * 1.74, F3 - 0.03, sx * X3, F3 - 0.03, 0.05);
    B.seg(sx * X3, F3, sx * X3, -9.6, 0.05);
  }

  // ---- 太和殿：十一间重檐庑殿 ----
  B.at(0, T3, HZ, 0, () => hall(B, { n: 11, bw: 1.08, d: 4.2, hc: 2.2, base: 0.15, doorBays: 2, roof: { type: 'wudian', double: true, color: Y.yellow }, plaque2: '太和殿', name: 'taihe', fadeRoof: false }));

  // ---- 三台前沿：宝座、屏风、掌扇、华盖；铜鹤、铜龟、日晷（东）、嘉量（西）、鎏金铜缸 ----
  onLevel(B, T3, () => {
    const DZ0 = -8.6, DZ1 = -6.7, DW = 1.15, CZ = -7.65;
    const NA = { ao: false };
    B.p('lacquer', K.BOX, '#8e2a1e', 0, 0.06, (DZ0 + DZ1) / 2, 2 * DW, 0.12, DZ1 - DZ0, 0, 0, 0, NA);
    B.p('gold', K.BOX, '#c9952e', 0, 0.11, (DZ0 + DZ1) / 2, 2 * DW + 0.02, 0.02, DZ1 - DZ0 + 0.02, 0, 0, 0, NA);
    B.p('cloth', K.BOX, '#d9a83a', 0, 0.124, (DZ0 + DZ1) / 2 + 0.1, 2 * DW - 0.14, 0.006, DZ1 - DZ0 - 0.32, 0, 0, 0, NA);
    B.p('cloth', K.BOX, '#b8352a', 0, 0.128, (DZ0 + DZ1) / 2 + 0.1, 2 * DW - 0.34, 0.006, DZ1 - DZ0 - 0.5, 0, 0, 0, NA);
    B.p('lacquer', K.BOX, '#8e2a1e', 0, 0.03, DZ1 + 0.1, 1.2, 0.06, 0.2, 0, 0, 0, NA);
    B.p('cloth', K.BOX, '#b8352a', 0, 0.002, -6.45, 1.1, 0.004, 0.42, 0, 0, 0, NA);
    throne(B, 0, -7.95, 1.1, 0.12);
    B.at(0, 0.12, -8.45, 0, () => screen(B, 0, 0, 2.3, 1.6));
    for (const sx of [-1, 1]) { fan(B, sx * 0.74, -8.22, 0.92, 0.12); B.circ(sx * 0.74, -8.22, 0.1, 0.1); }
    B.block(-0.5, -8.3, 0.5, -7.25, 0.05);
    B.block(-1.2, -8.6, 1.2, -8.3, 0.05);
    B.raise(-DW, DZ0, DW, DZ1, 0.12);
    B.ramp(-0.6, DZ1, 0.6, DZ1 + 0.2, 0.12, 0);
    B.at(0, 0.12, CZ, 0, () => huagai(B, 1.05, 0.85, 2.3));
    for (const sx of [-1, 1]) {
      crane(B, sx * 2.9, -7.85, 1.2, -sx * 0.25);
      turtle(B, sx * 4.4, -7.85, 1.15, -sx * 0.2);
      vat(B, sx * 7.65, -8.0, 0.85, { gilt: true });
      if (!low) B.p('gold', K.cyl(1, 1, 18), '#d9a83a', sx * 7.65, 0.61 * 0.85, -8.0, 0.35 * 0.85, 0.05, 0.35 * 0.85);
    }
    sundial(B, 6.0, -7.75, 1.25);
    jialiang(B, -6.0, -7.75, 1.25);
  });
  // ---- 二台：鼎炉、签约案（章程匣）、金锣、两盏立灯 ----
  onLevel(B, T2, () => {
    for (const sx of [-1, 1]) for (const x of [4.8, 7.0]) ding(B, sx * x, -5.05, 0.72);
    treatyTable(B, 3.1, -5.75);
    gong(B, -3.1, -5.75, 0.95);
    for (const sx of [-1, 1]) palaceLamp(B, sx * 2.2, -5.9, 1.05);
  });
  if (!low) for (const sx of [-1, 1]) incense(B, sx * 4.8, T2 + 0.72, -5.05, { n: 14, alpha: 0.26 });

  // ---- 丹陛下：讲台、两盏立灯 ----
  podium(B, -0.85, -3.47, 0.85, -2.87);
  for (const sx of [-1, 1]) palaceLamp(B, sx * 2.65, -3.25, 1.0);

  // ---- 广场：御道两旁宫灯、仪仗幡、品级山；四口吉祥缸 ----
  for (const sx of [-1, 1]) {
    for (const z of [1.0, 5.0, 9.0]) palaceLamp(B, sx * 1.75, z, 1.0);
    for (const z of [3.0, 7.0, 10.9]) banner(B, sx * 2.9, z, 1.0, sx < 0 ? '#e6b43a' : '#c8402f');
    for (let z = -1.6; z <= 9.7; z += 1.6) rankStone(B, sx * 4.4, z, 1.1, sx * -Math.PI / 2);
  }

  // ---- the honour guard's regalia (lubu): two rows of parasols, fans, gilt melons and axes either side of the
  // imperial way in the south half of the square (the officials kneel in the north half) ----
  {
    const A = ['san', 'shan'], Bk = ['gua', 'san', 'yue', 'san'], cols = ['#e6b43a', '#c8402f'];
    for (const sx of [-1, 1]) {
      let i = 0;
      for (let z = 5.0; z <= 10.75; z += low ? 1.9 : 0.95, i++) {
        regalia(B, sx * 6.3, z, A[i % 2], cols[(i >> 1) % 2]);
        if (!low) regalia(B, sx * 7.5, z + 0.47, Bk[i % Bk.length], cols[((i + 1) >> 1) % 2]);
      }
    }
  }
  // ---- 东西庑：两段庑房夹体仁阁（东）、弘义阁（西）；北面接中左门、中右门（随墙门） ----
  for (const sx of [-1, 1]) {
    B.at(sx * 16.3, 0, -8.05, -sx * Math.PI / 2, () => langWu(B, 9.5));
    B.at(sx * 16.3, 0, 6.95, -sx * Math.PI / 2, () => langWu(B, 10.3));
    const po = { n: 3, bw: 1.15, d: 2.2, hc: 1.45, base: 0.5, porch: 0.3, roof: { type: 'xieshan', double: !low, storey: true, color: Y.yellow }, name: sx > 0 ? 'tiren' : 'hongyi', fadeRoof: false, k: 1.15 };
    if (!low) po.plaque2 = sx > 0 ? '体仁阁' : '弘义阁';
    B.at(sx * 16.0, 0, -0.8, -sx * Math.PI / 2, () => hall(B, po));
    wall(B, [[sx * 10.35, -12.2], [sx * 15.35, -12.2]], { h: 1.7, th: 0.45 });
  }

  // ---- 南面：太和门、宫墙、崇楼（一组：挡住人时整组淡出）；门内一对石狮 ----
  B.group('south', () => B.at(0, 0, GZ, 0, () => taiheGate(B)), true);
  for (const sx of [-1, 1]) lion(B, sx * 2.6, 11.0, Math.PI, sx, 1.2, { mat: 'bronze' });

  // ---- 晨雾、标签 ----
  if (!low) groundMist(B, [-17, -3, 17, 12], 14, { alpha: 0.07, s: 3.2, y: 0.25, dy: 0.4 });
  placeTags(B, [['太和殿', 0, HZ, 7.6], ['太和门', 0, GZ, 5.0], ['体仁阁', 16, -0.8, 4.4], ['弘义阁', -16, -0.8, 4.4]]);
  mergeTilde(B);
}

// ---------------- 冷宫 ----------------
// 小院：起皮剥落的旧墙、薄雪、一棵枯树、一口井；北面三间小屋（门 (0,-3.6)），檐下一盏孤灯；门口炭盆冒着潮烟。
// 颜色压低：灰瓦、灰砖、褪成土红的墙皮；只有灯、窗纸、炭火是暖的。
MS.ice = { r: 0.16 };   // 冰挂、井口的冰：亮一点

// 旧墙贴图：褪色的朱红灰皮，一块块剥落露出青砖（断口一圈白灰），竖向水渍；彩色贴图，顶点色用白
function lgPeelTex(B) {
  const T = B.T, N = 256, cv = document.createElement('canvas');
  cv.width = cv.height = N;
  const g = cv.getContext('2d'), img = g.createImageData(N, N), d = img.data;
  const n = noiseFn(331, 8), n2 = noiseFn(332, 8), n3 = noiseFn(333, 16), r = rng(334);
  const M = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) M[y * N + x] = fbm(n, x / 32, y / 32, 4);
  const bt = []; for (let i = 0; i < 256; i++) bt.push(0.8 + r() * 0.3);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = (y * N + x) * 4, m = M[y * N + x];
    const streak = fbm(n2, x / 4, y / 32, 3), mot = fbm(n3, x / 16, y / 16, 4);
    let c;
    if (m > 0.615) {
      const row = y >> 4, off = (row & 1) * 16, bx = (x + off) % 32, by = y % 16;
      if (bx < 2 || by < 2) c = [120, 114, 106];
      else { const k = bt[(row * 8 + (((x + off) >> 5) & 7)) & 255] * (0.88 + 0.14 * mot); c = [96 * k, 90 * k, 85 * k]; }
      if (m < 0.627) c = [168, 158, 146];                                     // 断口：一圈白灰底子
      else if (M[((y - 3 + N) % N) * N + x] <= 0.615) c = c.map(v => v * 0.62); // 上沿灰皮的阴影
    } else {
      const k = 0.84 + 0.26 * mot - 0.22 * smooth(0.55, 0.75, streak);
      c = [156 * k, 90 * k, 77 * k];
      if (m > 0.56) { const e = smooth(0.56, 0.615, m); c = [c[0] + (178 - c[0]) * 0.35 * e, c[1] + (150 - c[1]) * 0.35 * e, c[2] + (136 - c[2]) * 0.35 * e]; } // 快掉的地方起鼓发白
    }
    d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new T.CanvasTexture(cv);
  t.colorSpace = T.SRGBColorSpace;
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.anisotropy = B.low ? 2 : 8;
  t.userData.shared = true;
  return t;
}
// 三角形一律朝外（以 c 为体心翻转绕向），出平面法线
function lgOutward(T, v, c) {
  for (let i = 0; i < v.length; i += 9) {
    const ax = v[i + 3] - v[i], ay = v[i + 4] - v[i + 1], az = v[i + 5] - v[i + 2], bx = v[i + 6] - v[i], by = v[i + 7] - v[i + 1], bz = v[i + 8] - v[i + 2];
    const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
    const mx = (v[i] + v[i + 3] + v[i + 6]) / 3 - c[0], my = (v[i + 1] + v[i + 4] + v[i + 7]) / 3 - c[1], mz = (v[i + 2] + v[i + 5] + v[i + 8]) / 3 - c[2];
    if (nx * mx + ny * my + nz * mz < 0) for (let k = 0; k < 3; k++) { const t = v[i + 3 + k]; v[i + 3 + k] = v[i + 6 + k]; v[i + 6 + k] = t; }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(v, 3));
  g.computeVertexNormals();
  return g;
}
// 跑一段搭建，再改这段新加的零件（褪色、压暗）
function lgTint(B, fn, f) {
  const before = new Map();
  for (const [k, a] of B.cur.buckets) before.set(k, a.length);
  const res = fn();
  for (const [k, a] of B.cur.buckets) for (let i = before.get(k) || 0; i < a.length; i++) f(a[i], k);
  return res;
}
// 旧房子：椽头彩画、博缝的朱红都褪了
const lgDull = (p, k) => { if (k.startsWith('eave') && p.c === '#ffffff') p.c = '#7c7874'; else if (k.startsWith('paint')) p.c = '#8b8078'; };
const lgNorm = v => { const l = Math.hypot(...v); return v.map(a => a / l); };
// 局部坐标里任意旋转（B.at 只转 y）
function lgRot(B, x, y, z, rx, ry, rz, fn) {
  B.stack.push(B.M.clone());
  B.M.multiply(B.mat4(x, y, z, 1, 1, 1, rx, ry, rz));
  try { fn(); } finally { B.M = B.stack.pop(); }
}

// Roof snow: one soft blanket over the slope (the hand-made miniature look), swelling over each row of cover tiles
// and settling a little in the channels between them (row pitch 0.19, in step with the tile texture), the channels
// tinted a cool blue-grey; the lower edge is scalloped per channel and rolls over as a rounded lip short of the eave,
// so a band of dark tiles and the tile ends still frame it; the gable ends taper down to the tiles instead of
// stopping in a cliff; a round roll of snow along the main ridge.
function lgRoofSnow(B, rf, o = {}) {
  const T = B.T, I = new T.Matrix4(), seed = o.seed || 17, n = noiseFn(seed, 16), low = B.low;
  const col = o.col || '#f1f4f8', t0 = o.t ?? 0.04, half = 0.095, nv = low ? Math.min(3, o.nv || 4) : (o.nv || 4) + 1;
  const sub = low ? 1 : 2, step = half / sub, vj = o.vj ?? 0.16, v0 = o.v0 ?? 0.14;
  const cTop = new T.Color('#ffffff'), cDip = new T.Color('#c3cfdf'), tmp = new T.Color();
  // ribs: the blanket sits thicker over each row of cover tiles and sags into the channels, so the rows read in
  // the light as soft ridges (rr = rise of a row over a channel, as a share of the depth); channels tint cooler
  const rr = o.rib ?? 0.5, rb = 0.97 - rr * 0.6, dipK = o.dip ?? 0.42;
  for (let fi = 0; fi < 2; fi++) {
    const f = rf.faces[fi], sx = fi === 0 ? 1 : -1, l = Math.abs(f.pt(1, 0)[0] - f.pt(0, 0)[0]) / 2, sl = f.slope || 1;
    const c0 = Math.ceil((-l + 0.03) / step), c1 = Math.floor((l - 0.03) / step), nc = c1 - c0 + 1;
    if (nc < 2) continue;
    const R = nv + 3, pos = [], cols = [], idx = [];
    for (let c = c0; c <= c1; c++) {
      const x = c * step, u = (sx * x + l) / (2 * l);
      const w = Math.cos((Math.PI * x) / half), swell = (1 - w) / 2; // 1 over a row of cover tiles, 0 in a channel
      const kc = Math.round(x / (2 * half)), hs = Math.sin(kc * 127.1 + fi * 311.7 + seed) * 43758.5453, hh = hs - Math.floor(hs);
      // lower edge: a slow wave, each channel's tongue its own length, the cover rows a little higher
      const vb = Math.max(0.02, v0 + vj * (0.1 + 0.5 * n(x * 1.16 + fi * 7.3, 1.9 + fi)) + vj * 0.6 * (n(x * 3.3 + 11 + fi * 5, 4.2) - 0.5) + vj * 0.1 * swell + vj * 0.12 * (hh - 0.5));
      // gable ends: the last two columns come down onto the tiles
      const endK = c === c0 || c === c1 ? 0 : c === c0 + 1 || c === c1 - 1 ? 0.6 : 1;
      const thAt = v => t0 * (0.5 + 0.5 * smooth(vb, vb + 0.3, v)) * (0.72 + 0.56 * n(x * 2.3 + 2, v * 2.2 + fi * 2));
      const thE = thAt(vb);
      // lip: two rows below the edge that roll the blanket down to the tile surface
      const lip = [[Math.max(0, vb - (thE * 0.95) / sl), -0.004, 0.9], [Math.max(0, vb - (thE * 0.5) / sl), 0.006 + thE * 0.62 * (rb + rr * swell), 0.5]];
      for (const [v, dy, dk] of lip) {
        const p = rf.P(f, u, v);
        pos.push(p[0], p[1] + 0.008 + dy * endK - (1 - endK) * 0.004, p[2]);
        tmp.copy(cTop).lerp(cDip, dk * 0.8); cols.push(tmp.r, tmp.g, tmp.b);
      }
      for (let j = 0; j <= nv; j++) {
        const v = vb + (1 - vb) * Math.pow(j / nv, 0.8), p = rf.P(f, u, v), th = thAt(v);
        // deeper snow higher up fills the channels: ribs fade toward the ridge, and each row differs a little
        const rl = rr * (1.12 - 0.62 * v) * (0.85 + 0.3 * hh), dy = 0.006 + th * (0.97 - rl * 0.6 + rl * swell);
        pos.push(p[0], p[1] + 0.008 + dy * endK - (1 - endK) * 0.004, p[2]);
        tmp.copy(cTop).lerp(cDip, (1 - swell) * dipK * (rl / rr) * (0.6 + 0.4 * (1 - j / nv))); cols.push(tmp.r, tmp.g, tmp.b);
      }
    }
    for (let c = 0; c < nc - 1; c++) for (let j = 0; j < R - 1; j++) { const a = c * R + j, b = a + 1, d = a + R, e = d + 1; idx.push(a, b, e, a, e, d); }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(cols, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const nn = g.attributes.normal; let sy = 0; for (let k = 0; k < nn.count; k++) sy += nn.getY(k);
    if (sy < 0) { for (let k = 0; k < idx.length; k += 3) { const q = idx[k + 1]; idx[k + 1] = idx[k + 2]; idx[k + 2] = q; } g.setIndex(idx); g.computeVertexNormals(); }
    B.pm('snow', g, col, I, { ao: false });
  }
  if (o.H != null && o.L) B.p('snow', B.K.cyl(1, 1, low ? 6 : 10), col, 0, o.H + rf.t * 2.45, 0, rf.t * 0.55, o.L, rf.t * 0.9, 0, 0, Math.PI / 2, { ao: false });
}
// 前檐的冰挂
function lgIcicles(B, rf, n, o = {}) {
  const K = B.K, r = rng(o.seed || 23), f = rf.faces[0];
  for (let i = 0; i < n; i++) {
    const u = 0.05 + (0.9 * (i + 0.2 + r() * 0.6)) / n, p = rf.P(f, u, 0), len = (o.len || 0.16) * (0.3 + r() * r() * 1.4), w = 0.012 + r() * 0.01;
    B.p('ice', K.cone(5), '#dce8f2', p[0], p[1] - rf.drop - len / 2 + 0.005, p[2] - 0.025, w, len, w, Math.PI, 0, 0);
  }
}
// 枝上的雪：顺着枝条、压在上面一条
function lgSnowLimb(B, a, b, r, col = '#eef1f6') {
  const T = B.T, d = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), len = d.length();
  if (len < 1e-4) return;
  d.divideScalar(len);
  const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d);
  B.pm('snow', B.K.cyl(0.7, 1, 6), col, new T.Matrix4().compose(new T.Vector3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + r * 0.74, (a[2] + b[2]) / 2), q, new T.Vector3(r * 0.5, len * 0.88, r * 0.5)), { ao: false });
}
// 雪堆：压扁的球，半埋在地里
function lgDrift(B, x, z, sx, sz, h, ry = 0, y = 0) {
  B.p('snow', B.low ? B.K.ICO0 : B.K.ICO1, '#edf0f5', x, y - h * 0.3, z, sx, h, sz, 0, ry, 0, { ao: false });
}
// 一丛枯草（随风轻摆）
function lgGrass(B, x, z, n = 7, s = 1, y = 0) {
  const K = B.K, r = rng(Math.round(x * 37 + z * 53 + y * 7) + 61), cols = ['#a8946a', '#8f7c58', '#b9a57c', '#7d6c50'];
  for (let i = 0; i < n; i++) {
    const a = r() * 6.28, d = r() * 0.09 * s, h = (0.14 + r() * 0.22) * s, tilt = 0.15 + r() * 0.45;
    B.p('flag', K.cone(3), cols[i % 4], x + Math.cos(a) * d, y + h * 0.45, z + Math.sin(a) * d, 0.012 * s, h, 0.012 * s, Math.cos(a) * tilt, r() * 3, Math.sin(a) * tilt, { w: 0.5, wy: 1 });
  }
}
// 院墙：青砖下碱、起皮的灰皮墙身、灰瓦墙帽，帽上积雪
function lgWall(B, pts, o = {}) {
  const K = B.K, h = o.h ?? 1.95, th = o.th ?? 0.4, cap = o.cap || '#6c6a66', mk = o.mat || 'peel', col = o.color || '#ffffff';
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L < 0.01) continue;
    const ry = Math.atan2(b[0] - a[0], b[1] - a[1]) - Math.PI / 2;
    B.at((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2, ry, () => {
      const bh = 0.46;
      B.p('brick', K.BOX, '#86817a', 0, bh / 2, 0, L + th * 0.15, bh, th + 0.06);
      B.p(mk, K.BOX, col, 0, (h + bh) / 2, 0, L, h - bh, th);
      B.p('brick', K.BOX, '#77726b', 0, h + 0.03, 0, L + 0.06, 0.06, th + 0.1);
      B.at(0, h + 0.06, 0, 0, () => {
        const W = L + 0.04, H = 0.17;
        const rf = lgTint(B, () => roof(B, { type: 'xuanshan', W, D: th + 0.34, H, color: cap, ext: 0.02, ov: 0.12, drop: 0.045, noBoards: true, coarse: true }), lgDull);
        lgRoofSnow(B, rf, { H, L: W + 0.04, t: 0.03, v0: 0.25, vj: 0.35, nv: 2, seed: i * 7 + (o.seed || 3) });
      });
    });
    if (o.block !== false) B.seg(a[0], a[1], b[0], b[1], th / 2);
  }
  for (let i = 1; i < pts.length - 1; i++) B.p(mk, K.BOX, col, pts[i][0], h / 2, pts[i][1], th + 0.02, h, th + 0.02);
}
// 山尖：墙顶顺着屋面曲线（局部 x 处一堵墙，z 从 -zw 到 zw，下沿 y0）
function lgGable(B, x, zw, y0, ye, H, hd, th, mk = 'peel') {
  const T = B.T, roofY = z => ye + H * Math.pow(Math.max(0, 1 - Math.abs(z) / hd), 1.75) - 0.03;
  const n = B.low ? 6 : 10, ring = [[zw, y0]];
  for (let i = 0; i <= n; i++) { const z = zw - (2 * zw * i) / n; ring.push([z, roofY(z)]); }
  ring.push([-zw, y0]);
  const v = [], X0 = x - th / 2, X1 = x + th / 2;
  for (const X of [X0, X1]) for (let i = 0; i < ring.length - 1; i++) v.push(X, y0, 0, X, ring[i][1], ring[i][0], X, ring[i + 1][1], ring[i + 1][0]);
  for (let i = 0; i < ring.length - 1; i++) { const a = ring[i], b = ring[i + 1]; v.push(X0, a[1], a[0], X1, a[1], a[0], X1, b[1], b[0], X0, a[1], a[0], X1, b[1], b[0], X0, b[1], b[0]); }
  B.pm(mk, lgOutward(T, v, [x, (y0 + ye) / 2, 0]), '#ffffff', new T.Matrix4());
}
// 窗纸上的破洞（不规则的黑洞，朝 +z）
function lgTorn(B, x, y, z, w, h, seed) {
  const T = B.T, r = rng(seed), pts = [], n = 9;
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, k = 0.6 + r() * 0.5; pts.push(new T.Vector2((Math.cos(a) * w) / 2 * k, (Math.sin(a) * h) / 2 * k)); }
  B.p('matte', new T.ShapeGeometry(new T.Shape(pts)), '#2a2420', x, y, z, 1, 1, 1, 0, 0, 0, { ao: false });
}

// 院门：两个砖垛、过木、小灰瓦顶；两扇旧板门向外敞着（局部：墙沿 x，+z 是院外）
function lgGate(B) {
  const K = B.K, w = 1.3, h = 1.62, th = 0.46, ph = h + 0.36, px = w / 2 + 0.24;
  for (const sx of [-1, 1]) {
    B.p('brick', K.BOX, '#86817a', sx * px, 0.23, 0, 0.5, 0.46, th + 0.08);
    B.p('peel', K.BOX, '#ffffff', sx * px, (ph + 0.46) / 2, 0, 0.46, ph - 0.46, th + 0.04);
    B.p('stone', K.BOX, '#8c877f', sx * (w / 2 + 0.09), 0.11, th / 2 + 0.13, 0.17, 0.22, 0.26);   // 门枕石
  }
  B.p('wood', K.BOX, '#4a3a2f', 0, h + 0.06, 0, w + 0.16, 0.12, th - 0.06);   // 过木
  B.p('wood', K.BOX, '#55443a', 0, h + 0.2, 0, w + 0.16, 0.16, th - 0.1);     // 走马板
  for (const sx of [-1, 1]) B.p('wood', K.cyl(1, 1, 6), '#3e3128', sx * 0.3, h + 0.07, th / 2 - 0.01, 0.035, 0.08, 0.035, Math.PI / 2, 0, 0);   // 门簪
  B.p('stone', K.BOX, '#8e8981', 0, 0.04, 0, w + 0.02, 0.08, th + 0.12);      // 门槛石
  for (const sx of [-1, 1]) B.at(sx * (w / 2 - 0.02), 0, th / 2 - 0.03, sx * (sx < 0 ? 1.2 : 1.5), () => {
    B.p('wood', K.BOX, sx < 0 ? '#57473b' : '#5d4c3f', -sx * (w / 4 - 0.01), 0.1 + (h - 0.14) / 2, 0.03, w / 2 - 0.03, h - 0.14, 0.05);
    for (const yy of [0.35, 1.25]) B.p('wood', K.BOX, '#4a3b30', -sx * (w / 4 - 0.01), yy, 0.062, w / 2 - 0.08, 0.06, 0.015);
    B.p('bronze', K.TORUS, '#2c2925', -sx * (w / 2 - 0.13), 0.84, 0.065, 0.035, 0.035, 0.03, 0, 0, Math.PI * 0.9);
  });
  B.at(0, ph, 0, 0, () => {
    const W = w + 1.3, H = 0.38, ext = 0.1;
    const rf = lgTint(B, () => roof(B, { type: 'xuanshan', W, D: th + 0.85, H, color: '#6c6a66', ov: 0.24, ext, drop: 0.05 }), lgDull);
    lgRoofSnow(B, rf, { H, L: W + 2 * ext, t: 0.04, v0: 0.12, vj: 0.18, nv: 3, seed: 77 });
    if (!B.low) lgIcicles(B, rf, 7, { len: 0.12, seed: 9 });
  });
  for (const sx of [-1, 1]) B.block(sx * (w / 2 + 0.01), -th / 2, sx * (px + 0.25), th / 2, 0.2);
}

// 小屋：三间悬山，灰瓦；当心间板门（中缝透光），两次间槛墙槛窗（西窗纸破了，东窗打着补丁）
// 局部坐标：屋中心在原点，正面朝 +z；前檐柱中线 z = 1.1，台明前沿 z = 1.65
function lgHut(B) {
  const K = B.K, T = B.T, low = B.low, r = rng(4711);
  const W = 4.6, d = 2.2, hc = 1.62, yf = 0.15, rc = 0.085, zf = d / 2, zb = -d / 2, top = yf + hc;
  const xs = [-2.3, -0.85, 0.85, 2.3], PX = W / 2 + 0.42, PF = zf + 0.55, PB = zb - 0.4;
  const ye = 1.69, H = 1.0, hd = 1.8, Wr = W + 0.4, ext = 0.22, wt = 0.34, zw = zf + 0.16, y0 = yf + 0.5;
  const roofY = z => ye + H * Math.pow(Math.max(0, 1 - Math.abs(z) / hd), 1.75);
  // ---- 台明、阶条石、一级踏跺（裂了一道）----
  B.p('brick', K.BOX, '#7d7871', 0, yf / 2, (PF + PB) / 2, 2 * PX, yf, PF - PB);
  B.p('stone', K.BOX, '#97938b', 0, yf - 0.016, PF - 0.13, 2 * PX + 0.02, 0.04, 0.26);
  for (const sx of [-1, 1]) B.p('stone', K.BOX, '#928d85', sx * (PX - 0.13), yf - 0.016, (PF + PB) / 2 - 0.13, 0.26, 0.04, PF - PB - 0.26);
  B.p('stone', K.BOX, '#8e8981', 0, 0.04, PF + 0.15, 1.3, 0.08, 0.3);
  if (!low) B.p('matte', K.BOX, '#3a3631', 0.2, 0.0815, PF + 0.15, 0.012, 0.004, 0.27, 0, 0.4, 0, { ao: false });
  // ---- 柱、柱础（漆皮掉成了暗土红）----
  for (const x of xs) {
    B.p('wood', K.cyl(1, 1.05, 10), '#7a4538', x, yf + hc / 2, zf, rc, hc, rc);
    B.p('stone', K.cyl(1, 1.18, 10), '#8f8a83', x, yf + 0.035, zf, rc * 1.65, 0.07, rc * 1.65);
  }
  // ---- 后墙、山墙：青砖下碱，上身起皮的旧墙；山尖顺着屋面 ----
  B.p('brick', K.BOX, '#85807a', 0, yf + 0.25, zb, W + wt, 0.5, wt + 0.04);
  { const yt = roofY(Math.abs(zb) + wt / 2) - 0.03; B.p('peel', K.BOX, '#ffffff', 0, (y0 + yt) / 2, zb, W + wt - 0.02, yt - y0, wt); }
  for (const sx of [-1, 1]) {
    B.p('brick', K.BOX, '#85807a', sx * W / 2, yf + 0.25, 0, wt + 0.04, 0.5, 2 * zw + 0.04);
    lgGable(B, sx * W / 2, zw, y0, ye, H, hd, wt);
  }
  // ---- 当心间：板门两扇关着，中缝透出一线光；门框、余塞板、门槛、横披窗 ----
  const x1 = 0.85 - rc, dh = 1.2, lt = yf + dh;
  B.p('wood', K.BOX, '#4f3e32', 0, lt + 0.04, zf, 2 * x1, 0.08, 0.12);
  for (const sx of [-1, 1]) {
    B.p('wood', K.BOX, '#55443a', sx * 0.69, yf + dh / 2, zf, 0.15, dh, 0.06);
    B.p('wood', K.BOX, '#4a3a2f', sx * 0.585, yf + dh / 2, zf + 0.01, 0.07, dh, 0.1);
  }
  B.p('door', K.BOX, '#b0a798', 0, (lt + 0.08 + top - 0.15) / 2, zf, 2 * x1 - 0.04, top - 0.15 - lt - 0.08, 0.04, 0, 0, 0, { uvr: [0.25, 0.3, 0.5, 0.7] });
  B.p('wood', K.BOX, '#4a3a2f', 0, yf + 0.06, zf + 0.045, 1.1, 0.12, 0.07);
  for (const sx of [-1, 1]) {
    B.p('wood', K.BOX, sx < 0 ? '#5b4a3d' : '#564538', sx * 0.279, yf + 0.02 + (dh - 0.04) / 2, zf - 0.01, 0.542, dh - 0.04, 0.05);
    for (const yy of [0.3, 0.95]) B.p('wood', K.BOX, '#4b3c31', sx * 0.279, yf + yy, zf + 0.018, 0.5, 0.05, 0.012);
    B.p('bronze', K.cyl(1, 1, 8), '#34302c', sx * 0.09, yf + 0.66, zf + 0.018, 0.04, 0.008, 0.04, Math.PI / 2, 0, 0);
    B.p('bronze', K.TORUS, '#2c2925', sx * 0.09, yf + 0.6, zf + 0.027, 0.04, 0.04, 0.03, 0, 0, Math.PI * 0.9);
  }
  B.p('lamp', K.BOX, '#3a2a20', 0, yf + 0.04 + (dh - 0.08) / 2, zf - 0.04, 0.014, dh - 0.08, 0.01);
  if (!low) {
    // 褪色的春联（左边那条撕掉了半截，剩一角在风里抖）
    for (const sx of [-1, 1]) {
      const torn = sx < 0, hh = torn ? 0.5 : 0.86, cy = yf + 1.1 - hh / 2;
      B.p('cloth', K.BOX, '#a96a5e', sx * 0.69, cy, zf + 0.034, 0.115, hh, 0.004);
      for (let i = 0; i < (torn ? 4 : 7); i++) B.p('cloth', K.BOX, '#5e3a32', sx * 0.69 + (r() - 0.5) * 0.012, yf + 1.04 - i * 0.118, zf + 0.037, 0.05 + r() * 0.02, 0.05 + r() * 0.02, 0.002);
      if (torn) B.p('flag', K.BOX, '#b17468', sx * 0.69 + 0.02, cy - hh / 2 - 0.07, zf + 0.036, 0.075, 0.14, 0.003, 0, 0, 0.2, { w: 0.5, wy: -1 });
    }
    B.p('cloth', K.BOX, '#b5786b', 0.3, yf + 0.68, zf + 0.018, 0.19, 0.19, 0.004, 0, 0, Math.PI / 4);   // 斗方「福」
    B.p('cloth', K.BOX, '#6a3e35', 0.3, yf + 0.68, zf + 0.021, 0.075, 0.085, 0.002, 0, 0, 0.1);
    B.p('cloth', K.BOX, '#c9a99a', -0.3, yf + 0.68, zf + 0.018, 0.13, 0.11, 0.003, 0, 0, Math.PI / 4 + 0.2);  // 另一扇：只剩一块印子
  }
  // ---- 两次间：槛墙 + 三扇槛窗 ----
  for (const sx of [-1, 1]) {
    const cx = sx * 1.575, bw = 1.45 - 2 * rc, wy0 = yf + 0.53, wy1 = top - 0.27, wh = wy1 - wy0;
    B.p('brick', K.BOX, '#8a857e', cx, yf + 0.25, zf, bw, 0.5, 0.24);
    B.p('stone', K.BOX, '#99948c', cx, yf + 0.515, zf + 0.01, bw + 0.02, 0.03, 0.28);
    for (let q = 0; q < 3; q++) B.p('door', K.BOX, '#b3aa9c', cx - bw / 3 + (q * bw) / 3, wy0 + wh / 2, zf, bw / 3 - 0.01, wh, 0.035, 0, 0, 0, { uvr: [0.25, 0.1, 0.5, 0.9] });
    B.p('wood', K.BOX, '#4c3c31', cx, wy1 + 0.06, zf, bw, 0.12, 0.08);
    for (let q = 0; q < 4; q++) B.p('wood', K.BOX, '#4c3c31', cx - bw / 2 + (q * bw) / 3, wy0 + wh / 2, zf + 0.012, 0.035, wh, 0.05);
  }
  // 西窗：窗纸破洞，纸片在风里抖；东窗：一块块补丁
  const holes = [[-1.98, 1.2, 0.15, 0.12], [-1.5, 0.93, 0.2, 0.16], [-1.17, 1.32, 0.1, 0.08], [-1.62, 1.4, 0.08, 0.06]];
  for (let i = 0; i < (low ? 2 : 4); i++) {
    const [hx, hy, hw, hh] = holes[i];
    lgTorn(B, hx, hy, zf + 0.0205, hw, hh, 91 + i * 13);
    if (!low && i < 3) B.p('flag', K.BOX, '#dacdb2', hx + hw * 0.18, hy + hh * 0.18, zf + 0.026, hw * 0.45, hh * 0.55, 0.002, -0.25, 0, 0.3 - i * 0.25, { w: 0.6, wy: -1 });
  }
  if (!low) for (const [px, py, pw, ph] of [[1.3, 1.1, 0.16, 0.12], [1.86, 0.95, 0.12, 0.16], [1.64, 1.33, 0.2, 0.1], [2.02, 1.36, 0.1, 0.09]]) B.p('cloth', K.BOX, '#ece3cf', px, py, zf + 0.021, pw, ph, 0.003, 0, 0, (r() - 0.5) * 0.2);
  // ---- 额枋（旧彩画褪了色，几处掉皮露木头）、檩 ----
  for (let i = 0; i < 3; i++) {
    const cx = (xs[i] + xs[i + 1]) / 2, bl = xs[i + 1] - xs[i] - rc * 1.4;
    B.p('paint', K.BOX, '#8f8a85', cx, top - 0.075, zf, bl, 0.15, 0.12, 0, 0, 0, { uvr: i % 2 ? UVR.beamB : UVR.beamA });
    if (!low) for (let k = 0; k < 2; k++) B.p('wood', K.BOX, '#6f5f50', cx + (r() - 0.5) * bl * 0.7, top - 0.055 - r() * 0.06, zf + 0.061, 0.08 + r() * 0.1, 0.035 + r() * 0.04, 0.004);
  }
  B.p('wood', K.BOX, '#4b3c31', 0, top + 0.05, zf, W + 0.3, 0.1, 0.14);
  // ---- 屋顶：灰瓦悬山，积雪、冰挂；檐口缺几块瓦，正脊上长着枯草 ----
  B.at(0, ye, 0, 0, () => {
    const rf = lgTint(B, () => roof(B, { type: 'xuanshan', W: Wr, D: 2 * hd, H, color: '#6c6a66', ext, ov: 0.62 }), lgDull);
    lgRoofSnow(B, rf, { H, L: Wr + 2 * ext, t: 0.05, v0: 0.12, vj: 0.2, nv: 5, seed: 41 });
    lgIcicles(B, rf, low ? 8 : 18, { len: 0.2, seed: 5 });
    // 两片滑脱的瓦：一头还搭在檐口，一头耷拉出来
    if (!low) for (const [u, a] of [[0.22, 0.35], [0.71, -0.3]]) {
      const p = rf.P(rf.faces[0], u, 0.03);
      B.p('stone', K.BOX, '#4f4d4a', p[0], p[1] - 0.01, p[2] + 0.09, 0.13, 0.018, 0.24, 0.62, a, a * 0.4);
    }
    if (!low) for (const x of [-1.5, 0.3, 1.8]) lgGrass(B, x, 0, 5, 0.75, H + rf.t * 2.4);
  });
  // ---- 檐下：孤灯、长凳上的书和笔砚、一盆梅、靠着的扫帚 ----
  lgLantern(B, 1.42, 1.18, zf + 0.46, 1, 0.36);
  lgBench(B, 1.62, zf + 0.27, yf, 0);
  lgPlum(B, -1.72, zf + 0.3, yf, 1);
  lgBroom(B, 1.0, zf + 0.2, yf, -0.12, -0.15);
  // ---- 走不进去：整个台明挡住，门前留出踏跺 ----
  B.block(-PX, PB, PX, PF, 0.08);
  B.raise(-0.65, PF, 0.65, PF + 0.3, 0.08);
}

// 老树：歪着的主干、板根、一根断枝（断口发白）、树洞；枝上积雪，枝梢挂着几片残叶，一个旧鸟窝
function lgTree(B, ...a) { return B.tree(() => lgTreeM(B, ...a)); }
function lgTreeM(B, x, z, s = 1) {
  const K = B.K, r = rng(Math.round(x * 13 + z * 29) + 41), low = B.low, bc = '#4a3f38', snowy = [], tips = [];
  const grow = (a, dir, len, rad, depth) => {
    const b = [a[0] + dir[0] * len, a[1] + dir[1] * len, a[2] + dir[2] * len];
    limb(B, a, b, rad, bc, 0.7);
    if (rad > 0.022 * s && dir[1] < 0.82) snowy.push([a, b, rad]);
    if (depth <= 0) { tips.push(b); return; }
    const nb = depth >= 2 ? 3 : 2;
    for (let i = 0; i < nb; i++) {
      const th = r() * Math.PI * 2, sp = 0.5 + r() * 0.45;
      const dd = [dir[0] + Math.cos(th) * sp, dir[1] * 0.7 + 0.2, dir[2] + Math.sin(th) * sp], l = Math.hypot(...dd);
      grow(b, dd.map(v => v / l), len * (0.6 + r() * 0.14), rad * 0.6, depth - 1);
    }
  };
  const P0 = [x, 0, z], P1 = [x + 0.14 * s, 0.8 * s, z + 0.04 * s], P2 = [x + 0.06 * s, 1.4 * s, z - 0.05 * s];
  limb(B, P0, P1, 0.21 * s, bc, 0.82);
  limb(B, P1, P2, 0.17 * s, bc, 0.78);
  for (let i = 0; i < 5; i++) { const a = i * 1.26 + 0.4; limb(B, [x + Math.cos(a) * 0.34 * s, -0.02, z + Math.sin(a) * 0.3 * s], [x + Math.cos(a) * 0.04 * s, 0.34 * s, z + Math.sin(a) * 0.04 * s], 0.075 * s, bc, 0.45); }
  const S0 = [x + 0.1 * s, 0.66 * s, z + 0.02 * s], S1 = [x - 0.32 * s, 0.86 * s, z + 0.16 * s];
  limb(B, S0, S1, 0.075 * s, bc, 0.85);
  B.p('wood', K.SPH, '#a8977e', S1[0], S1[1], S1[2], 0.05 * s, 0.05 * s, 0.05 * s);
  B.p('matte', K.SPH, '#1b1714', x + 0.07 * s, 0.5 * s, z + 0.19 * s, 0.055 * s, 0.1 * s, 0.03 * s, 0.1, 0, 0);
  const D = low ? 1 : 3;
  grow(P2, lgNorm([-0.55, 0.8, 0.2]), 0.78 * s, 0.1 * s, D);
  grow(P2, lgNorm([0.6, 0.75, -0.15]), 0.72 * s, 0.095 * s, D);
  grow(P2, lgNorm([0.05, 1, 0.1]), 0.6 * s, 0.09 * s, D);
  grow(P1, lgNorm([0.35, 0.55, 0.75]), 0.62 * s, 0.075 * s, D);
  // 雪只压在枝条的一段上（深色树皮要露出来），细枝上的雪更短
  for (const [a, b, rad] of snowy) {
    const t0 = r() * 0.35, t1 = Math.min(1, t0 + 0.4 + r() * 0.35), L = (t, i) => a[i] + (b[i] - a[i]) * t;
    if (rad < 0.04 * s && r() < 0.35) continue;
    lgSnowLimb(B, [L(t0, 0), L(t0, 1), L(t0, 2)], [L(t1, 0), L(t1, 1), L(t1, 2)], rad);
  }
  lgSnowLimb(B, S0, S1, 0.075 * s);
  // 鸟窝 + 窝上的雪
  B.p('bark', K.ICO1, '#5b4636', P2[0] + 0.05 * s, P2[1] + 0.06 * s, P2[2] + 0.03 * s, 0.13 * s, 0.06 * s, 0.12 * s);
  B.p('snow', K.ICO0, '#eef1f6', P2[0] + 0.05 * s, P2[1] + 0.1 * s, P2[2] + 0.03 * s, 0.11 * s, 0.035 * s, 0.1 * s, 0, 0, 0, { ao: false });
  if (!low) for (let i = 0; i < 9; i++) { const t = tips[(i * 7) % tips.length]; B.p('flag', K.BOX, ['#7a5230', '#8e6236', '#6a4428'][i % 3], t[0], t[1] - 0.05, t[2], 0.05, 0.075, 0.004, r(), r() * 3, r(), { w: 0.7, wy: -1 }); }
  // 树池：一圈砖沿，压着雪
  for (const [px, pz, w, dd] of [[0, -0.66, 1.42, 0.1], [0, 0.66, 1.42, 0.1], [-0.66, 0, 0.1, 1.22], [0.66, 0, 0.1, 1.22]]) {
    B.p('brick', K.BOX, '#7c776f', x + px * s, 0.045, z + pz * s, w * s, 0.09, dd * s);
    B.p('snow', K.BOX, '#edf0f5', x + px * s, 0.095, z + pz * s, w * s * 0.92, 0.02, dd * s * 0.8, 0, 0, 0, { ao: false });
  }
  B.circ(x, z, 0.21 * s);
}

// 井：八角井圈、木井盖半掩、辘轳；井口结了冰
function lgWell(B, x, z, s = 1) {
  const K = B.K, r = rng(Math.round(x * 5 + z * 17) + 13);
  B.p('stone', K.BOX, '#8b877f', x, 0.025, z, 1.45 * s, 0.05, 1.45 * s);
  B.p('stone', K.cyl(1, 1.07, 8), '#8e8981', x, 0.05 + 0.21 * s, z, 0.45 * s, 0.42 * s, 0.45 * s, 0, Math.PI / 8, 0);
  B.p('stone', K.cyl(1, 1, 8), '#99948c', x, 0.05 + 0.44 * s, z, 0.47 * s, 0.04 * s, 0.47 * s, 0, Math.PI / 8, 0);
  B.p('ice', K.CIRC, '#9fb4c2', x, 0.05 + 0.455 * s, z, 0.33 * s, 1, 0.33 * s, 0, 0, 0, { ao: false });
  B.p('wood', K.BOX, '#5a4a3d', x + 0.12 * s, 0.05 + 0.475 * s, z - 0.06 * s, 0.46 * s, 0.03, 0.62 * s, 0, 0.35, 0.03);
  for (const sx of [-1, 1]) B.p('wood', K.BOX, '#4d3d31', x + sx * 0.53 * s, 0.05 + 0.6 * s, z, 0.07 * s, 1.2 * s, 0.07 * s);
  B.p('wood', K.cyl(1, 1, 8), '#65503f', x, 0.05 + 1.08 * s, z, 0.05 * s, 1.06 * s, 0.05 * s, 0, 0, Math.PI / 2);
  B.p('cloth', K.cyl(1, 1, 10), '#857659', x - 0.05 * s, 0.05 + 1.08 * s, z, 0.075 * s, 0.32 * s, 0.075 * s, 0, 0, Math.PI / 2);
  B.p('cloth', K.BOX, '#776a50', x - 0.05 * s, 0.05 + 0.82 * s, z + 0.07 * s, 0.012, 0.5 * s, 0.012);
  B.p('wood', K.BOX, '#4d3d31', x + 0.6 * s, 0.05 + 1.0 * s, z, 0.03, 0.18 * s, 0.03);
  B.p('wood', K.cyl(1, 1, 6), '#4d3d31', x + 0.6 * s, 0.05 + 0.92 * s, z + 0.05 * s, 0.015, 0.1 * s, 0.015, Math.PI / 2, 0, 0);
  B.p('snow', K.cyl(1, 1, 6), '#eef1f6', x, 0.05 + 1.115 * s, z, 0.03 * s, 0.98 * s, 0.045 * s, 0, 0, Math.PI / 2, { ao: false });
  for (const sx of [-1, 1]) B.p('snow', K.BOX, '#eef1f6', x + sx * 0.53 * s, 0.05 + 1.215 * s, z, 0.08 * s, 0.03, 0.08 * s, 0, 0, 0, { ao: false });
  for (let i = 0; i < 5; i++) { const a = i * 1.3 + r(); lgDrift(B, x + Math.cos(a) * 0.44 * s, z + Math.sin(a) * 0.44 * s, 0.1 * s, 0.08 * s, 0.07, a, 0.05 + 0.46 * s); }
  B.circ(x, z, 0.47 * s);
  B.raise(x - 0.72 * s, z - 0.72 * s, x + 0.72 * s, z + 0.72 * s, 0.05);
}
function lgBucket(B, x, z, s = 1, y = 0) {
  const K = B.K;
  B.p('wood', K.cyl(1, 0.86, 12), '#6b5645', x, y + 0.15 * s, z, 0.14 * s, 0.3 * s, 0.14 * s);
  for (const yy of [0.08, 0.24]) B.p('bronze', K.cyl(1, 1, 12), '#3b3833', x, y + yy * s, z, (0.125 + yy * 0.06) * s, 0.022 * s, (0.125 + yy * 0.06) * s);
  B.p('ice', K.CIRC, '#b9c9d4', x, y + 0.27 * s, z, 0.125 * s, 1, 0.125 * s, 0, 0, 0, { ao: false });
  B.p('wood', K.TORUS, '#4d3d31', x, y + 0.3 * s, z, 0.12 * s, 0.12 * s, 0.1 * s, 0, 0.4, -Math.PI * 0.125);
  B.circ(x, z, 0.14 * s);
}
// 炭盆：三足铜盆，炭是潮的，只有几点火星
function lgBrazier(B, x, z, s = 1) {
  const K = B.K, r = rng(Math.round(x * 11 + z * 3) + 7);
  for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.4; B.p('bronze', K.BOX, '#2b2825', x + Math.cos(a) * 0.21 * s, 0.06 * s, z + Math.sin(a) * 0.21 * s, 0.045 * s, 0.12 * s, 0.045 * s, 0, -a, 0.25); }
  B.p('bronze', K.cyl(1, 0.7, 16), '#463b31', x, 0.19 * s, z, 0.3 * s, 0.15 * s, 0.3 * s);
  B.p('bronze', K.cyl(1, 1, 16), '#5a4b3d', x, 0.27 * s, z, 0.315 * s, 0.025 * s, 0.315 * s);
  for (const sx of [-1, 1]) B.p('bronze', K.TORUS, '#3a322b', x + sx * 0.31 * s, 0.2 * s, z, 0.045 * s, 0.045 * s, 0.045 * s, 0, Math.PI / 2, 0);
  B.p('matte', K.CIRC, '#77726c', x, 0.262 * s, z, 0.28 * s, 1, 0.28 * s, 0, 0, 0, { ao: false });
  for (let i = 0; i < 10; i++) { const a = r() * 6.28, dd = r() * 0.17 * s; B.p('stone', K.BOX, i % 3 ? '#1f1c1a' : '#2c2724', x + Math.cos(a) * dd, 0.285 * s, z + Math.sin(a) * dd, (0.06 + r() * 0.05) * s, 0.04 * s, (0.05 + r() * 0.04) * s, r(), r() * 3, r()); }
  for (let i = 0; i < 5; i++) { const a = r() * 6.28, dd = r() * 0.12 * s; B.p('lamp', K.ICO0, '#ff6a24', x + Math.cos(a) * dd, 0.29 * s, z + Math.sin(a) * dd, 0.022 * s, 0.014 * s, 0.022 * s); }
  B.lamp(x, 0.42 * s, z, '#ff8a3c');
  B.circ(x, z, 0.31 * s);
}
// 火星：从炭盆里蹦出来往上飘，夜里看得见
function lgSparks(B, x, y, z, n = 8) {
  const P = particleSystem(B, n, B.K.flake, true), r = rng(Math.round(x * 17 + z * 5) + 9), st = [];
  const spawn = (i, a0) => { st[i] = { age: a0, life: 0.9 + r() * 1.3, vx: (r() - 0.5) * 0.14, vz: (r() - 0.5) * 0.14, vy: 0.3 + r() * 0.35 }; P.pos.set([x + (r() - 0.5) * 0.2, y, z + (r() - 0.5) * 0.2], i * 3); P.size[i] = 0.035 + r() * 0.03; P.col[i * 4 + 3] = 0; };
  for (let i = 0; i < n; i++) spawn(i, -r() * 2.5);
  let night = false;
  B.onNight(v => { night = v; });
  B.onUpdate((t, dt) => {
    for (let i = 0; i < n; i++) {
      const s = st[i];
      s.age += dt;
      if (s.age >= s.life) { spawn(i, -r() * 1.5); continue; }
      if (s.age < 0) { P.col[i * 4 + 3] = 0; continue; }
      P.pos[i * 3] += (s.vx + Math.sin(t * 3 + i) * 0.06) * dt; P.pos[i * 3 + 1] += s.vy * dt; P.pos[i * 3 + 2] += s.vz * dt;
      const k = s.age / s.life;
      P.col.set([1, 0.55 - 0.25 * k, 0.2, (night ? 1 : 0.5) * (1 - k) * Math.min(1, s.age * 8)], i * 4);
    }
    P.flush();
  });
}
// 风吹起屋脊上的雪粉：一阵一阵的
function lgSpindrift(B, x0, x1, y, z, n = 12) {
  const T = B.T, P = particleSystem(B, n, B.K.flake), r = rng(n * 31 + 7), st = [], day = new T.Color('#f4f6fb'), nite = new T.Color('#59607e'), c = day.clone();
  B.onNight(v => c.copy(v ? nite : day));
  const spawn = (i, a0) => { st[i] = { age: a0, life: 2 + r() * 2.5, vx: 0.35 + r() * 0.4, vy: -0.04 - r() * 0.12, vz: 0.1 + r() * 0.25 }; P.pos.set([x0 + r() * (x1 - x0), y + r() * 0.1, z + (r() - 0.5) * 0.3], i * 3); P.size[i] = 0.05 + r() * 0.06; P.col[i * 4 + 3] = 0; };
  for (let i = 0; i < n; i++) spawn(i, -r() * 4);
  B.onUpdate((t, dt) => {
    const gust = Math.max(0, Math.sin(t * 0.45) * 1.3 - 0.3);
    for (let i = 0; i < n; i++) {
      const s = st[i];
      s.age += dt;
      if (s.age >= s.life) { spawn(i, -r() * 2); continue; }
      if (s.age < 0) { P.col[i * 4 + 3] = 0; continue; }
      P.pos[i * 3] += s.vx * dt; P.pos[i * 3 + 1] += s.vy * dt; P.pos[i * 3 + 2] += s.vz * dt;
      const k = s.age / s.life;
      P.col.set([c.r, c.g, c.b, 0.75 * gust * Math.sin(Math.PI * k)], i * 4);
      P.rot[i] += dt;
    }
    P.flush();
  });
}
// 檐下的纸灯笼：纸都黄了，一截褪色的穗子
function lgLantern(B, x, y, z, s = 1, hang = 0.25) {
  const K = B.K;
  B.p('bronze', K.BOX, '#2c2926', x, y + 0.17 * s + hang / 2, z, 0.008, hang, 0.008);
  B.p('wood', K.cyl(1, 1, 10), '#3b2c22', x, y + 0.155 * s, z, 0.085 * s, 0.03 * s, 0.085 * s);
  B.p('lamp', K.SPH, '#efe3c6', x, y, z, 0.15 * s, 0.17 * s, 0.15 * s);
  B.p('cloth', K.cyl(1, 1, 12), '#9c5a4c', x, y, z, 0.152 * s, 0.035 * s, 0.152 * s);
  B.p('wood', K.cyl(1, 1, 10), '#3b2c22', x, y - 0.155 * s, z, 0.07 * s, 0.03 * s, 0.07 * s);
  B.p('flag', K.BOX, '#9a4a3c', x, y - 0.25 * s, z, 0.03 * s, 0.16 * s, 0.012, 0, 0, 0, { w: 0.6, wy: -1 });
  B.lamp(x, y, z, '#ffb065');
}
// 小木凳（可以翻倒在地上）
function lgStool(B, x, z, s = 1, ry = 0, tipped = false) {
  const K = B.K;
  const body = () => {
    B.p('wood', K.BOX, '#6b5443', 0, 0.36 * s, 0, 0.34 * s, 0.04 * s, 0.26 * s);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.p('wood', K.BOX, '#5c4738', sx * 0.13 * s, 0.17 * s, sz * 0.09 * s, 0.035 * s, 0.34 * s, 0.035 * s, sz * 0.06, 0, -sx * 0.06);
    for (const sx of [-1, 1]) B.p('wood', K.BOX, '#5c4738', sx * 0.13 * s, 0.1 * s, 0, 0.025 * s, 0.025 * s, 0.2 * s);
  };
  B.at(x, 0, z, ry, () => (tipped ? lgRot(B, 0.19 * s, 0.15 * s, 0, 0, 0, Math.PI / 2 * 0.97, body) : body()));
  B.circ(x, z, 0.18 * s);
}
// 竹筐：一筐潮炭
function lgBasket(B, x, z, s = 1) {
  const K = B.K, r = rng(Math.round(x * 19 + z * 7) + 5);
  B.p('wood', K.cyl(1, 0.8, 12), '#7d6844', x, 0.13 * s, z, 0.2 * s, 0.26 * s, 0.2 * s);
  B.p('wood', K.cyl(1, 1, 12), '#6c5a3a', x, 0.26 * s, z, 0.205 * s, 0.025 * s, 0.205 * s);
  B.p('stone', K.ICO1, '#211d1b', x, 0.26 * s, z, 0.17 * s, 0.07 * s, 0.17 * s);
  for (let i = 0; i < 6; i++) { const a = r() * 6.28, dd = r() * 0.12 * s; B.p('stone', K.BOX, '#1c1917', x + Math.cos(a) * dd, 0.31 * s, z + Math.sin(a) * dd, 0.06 * s, 0.04 * s, 0.05 * s, r(), r() * 3, r()); }
  B.circ(x, z, 0.2 * s);
}
// 长凳：两本合着的旧书、一本摊开的，砚台、毛笔、一张写了几行的信纸
function lgBench(B, x, z, y = 0, ry = 0) {
  const K = B.K, low = B.low;
  B.at(x, y, z, ry, () => {
    B.p('wood', K.BOX, '#5f4a3a', 0, 0.36, 0, 0.95, 0.045, 0.3);
    for (const sx of [-1, 1]) { B.p('wood', K.BOX, '#4f3d30', sx * 0.38, 0.17, 0, 0.05, 0.34, 0.24); B.p('wood', K.BOX, '#4f3d30', sx * 0.38, 0.02, 0, 0.06, 0.04, 0.28); }
    B.p('wood', K.BOX, '#4f3d30', 0, 0.28, -0.1, 0.72, 0.04, 0.025);
    const book = (bx, by, bz, w, dd, h, c, a) => B.at(bx, by, bz, a, () => {
      B.p('cloth', K.BOX, '#e2d6bb', 0, h / 2, 0, w, h - 0.008, dd);
      for (const yy of [0.003, h - 0.003]) B.p('cloth', K.BOX, c, 0, yy, 0, w + 0.012, 0.006, dd + 0.01);
      B.p('cloth', K.BOX, c, -w / 2 - 0.004, h / 2, 0, 0.006, h, dd + 0.01);
    });
    book(-0.28, 0.383, 0.0, 0.17, 0.24, 0.035, '#4a5868', 0.1);
    book(-0.27, 0.418, 0.01, 0.16, 0.22, 0.03, '#5b5a4a', -0.06);
    // 摊开的那本
    B.at(0.03, 0.383, 0.02, -0.08, () => {
      B.p('cloth', K.BOX, '#4a5868', 0, 0.003, 0, 0.34, 0.006, 0.24);
      for (const sx of [-1, 1]) {
        B.p('cloth', K.BOX, '#ece2c8', sx * 0.083, 0.014, 0, 0.16, 0.012, 0.225, 0, 0, sx * 0.08);
        if (!low) for (let i = 0; i < 4; i++) B.p('matte', K.BOX, '#4a4038', sx * 0.083, 0.0215, -0.07 + i * 0.045, 0.12, 0.002, 0.008, 0, 0, sx * 0.08, { ao: false });
      }
    });
    // 砚台、墨、笔、信纸
    B.p('stone', K.BOX, '#2f2c2a', 0.31, 0.398, -0.02, 0.11, 0.03, 0.16);
    B.p('matte', K.BOX, '#141210', 0.31, 0.414, -0.06, 0.07, 0.003, 0.05, 0, 0, 0, { ao: false });
    B.p('matte', K.BOX, '#1c1a18', 0.36, 0.392, 0.1, 0.022, 0.018, 0.07, 0, 0.3, 0);
    B.p('wood', K.cyl(1, 1, 6), '#7a6a4a', 0.24, 0.392, 0.1, 0.008, 0.2, 0.008, Math.PI / 2, 0.9, 0);
    B.p('cloth', K.BOX, '#f0e8d6', 0.2, 0.386, -0.09, 0.16, 0.003, 0.11, 0, -0.25, 0);
  });
}
// 一盆梅：老枝几笔，开了几朵红的
function lgPlum(B, x, z, y = 0, s = 1) {
  const K = B.K, r = rng(Math.round(x * 7 + z * 13) + 3);
  B.p('matte', K.cyl(1, 0.75, 12), '#7a4a36', x, y + 0.11 * s, z, 0.13 * s, 0.22 * s, 0.13 * s);
  B.p('matte', K.cyl(1, 1, 12), '#86533e', x, y + 0.225 * s, z, 0.145 * s, 0.025 * s, 0.145 * s);
  B.p('matte', K.CIRC, '#3a302a', x, y + 0.218 * s, z, 0.12 * s, 1, 0.12 * s, 0, 0, 0, { ao: false });
  const br = [[0, 0.2, 0, -0.06, 0.5, 0.03], [-0.06, 0.5, 0.03, -0.2, 0.62, 0.05], [-0.06, 0.5, 0.03, 0.04, 0.78, -0.02], [0.04, 0.78, -0.02, 0.15, 0.86, 0.04], [0, 0.32, 0, 0.16, 0.45, 0.02]];
  for (const [ax, ay, az, bx, by, bz] of br) limb(B, [x + ax * s, y + ay * s, z + az * s], [x + bx * s, y + by * s, z + bz * s], 0.016 * s, '#3d2e28', 0.7);
  for (let i = 0; i < 16; i++) {
    const [ax, ay, az, bx, by, bz] = br[i % br.length], t = 0.3 + r() * 0.7;
    B.p('cloth', K.ICO0, i % 4 ? '#c83a42' : '#f0c8c8', x + (ax + (bx - ax) * t) * s + (r() - 0.5) * 0.03, y + (ay + (by - ay) * t) * s + 0.01, z + (az + (bz - az) * t) * s + (r() - 0.5) * 0.03, 0.02 * s, 0.018 * s, 0.02 * s, r(), r(), 0);
  }
}
// 竹扫帚：靠墙斜着（rx、rz 是往北、往东歪的角度）
function lgBroom(B, x, z, y, rx, rz) {
  const K = B.K;
  lgRot(B, x, y, z, rx, 0, rz, () => {
    B.p('wood', K.cyl(1, 1, 6), '#8a7650', 0, 0.62, 0, 0.012, 0.9, 0.012);
    B.p('flag', K.cone(7), '#a99062', 0, 0.16, 0, 0.13, 0.32, 0.05, 0, 0, 0, { w: 0.08, wy: -1 });
    B.p('cloth', K.cyl(1, 1, 6), '#5a4a3a', 0, 0.3, 0, 0.028, 0.03, 0.028);
  });
}
// 裂了的大水缸：缸里结冰、落雪，地上一块碎片
function lgVat(B, x, z, s = 1) {
  const K = B.K;
  B.p('lacquer', K.cyl(1, 0.72, 16), '#3e3129', x, 0.3 * s, z, 0.38 * s, 0.6 * s, 0.38 * s);
  B.p('lacquer', K.cyl(1, 1, 16, true), '#4c3e33', x, 0.61 * s, z, 0.4 * s, 0.04 * s, 0.4 * s);
  B.p('ice', K.CIRC, '#a9bcc8', x, 0.603 * s, z, 0.37 * s, 1, 0.37 * s, 0, 0, 0, { ao: false });
  B.p('snow', K.ICO1, '#eef1f6', x + 0.06 * s, 0.6 * s, z - 0.05 * s, 0.24 * s, 0.05 * s, 0.2 * s, 0, 0.5, 0, { ao: false });
  for (const [dy, dx, a] of [[0.47, 0.0, 0.5], [0.36, 0.03, -0.4], [0.25, 0.0, 0.3]]) { const rr = 0.38 * (0.72 + 0.28 * ((dy - 0.3) / 0.6 + 0.5)); B.p('matte', K.BOX, '#16120f', x + (dx + 0.02) * s, dy * s, z + (rr + 0.004) * s, 0.012, 0.12 * s, 0.01, 0, 0, a, { ao: false }); }
  B.p('lacquer', K.BOX, '#3e3129', x + 0.5 * s, 0.03, z + 0.28 * s, 0.16 * s, 0.025, 0.11 * s, 0.3, 0.8, 0.2);
  B.circ(x, z, 0.4 * s);
}
// 一摞破花盆：两只扣着，一只倒在地上碎成两半，插着枯枝
function lgPots(B, x, z) {
  const K = B.K, c = '#8a5a42';
  B.p('matte', K.cyl(1, 0.75, 12), c, x, 0.12, z, 0.15, 0.24, 0.15);
  B.p('matte', K.cyl(0.75, 1, 12), '#82543e', x, 0.36, z, 0.15, 0.24, 0.15);
  B.p('snow', K.ICO0, '#eef1f6', x, 0.49, z, 0.11, 0.03, 0.11, 0, 0, 0, { ao: false });
  B.p('matte', K.cyl(1, 0.75, 12), c, x + 0.42, 0.1, z + 0.12, 0.13, 0.2, 0.13, Math.PI / 2, 0.6, 0);
  B.p('matte', K.CIRC, '#2c2521', x + 0.42, 0.1, z + 0.222, 0.115, 1, 0.115, Math.PI / 2, 0, 0, { ao: false });
  B.p('matte', K.BOX, c, x + 0.2, 0.02, z + 0.36, 0.12, 0.02, 0.07, 0.2, 0.4, 0.1);
  B.p('matte', K.BOX, c, x - 0.24, 0.02, z + 0.28, 0.08, 0.02, 0.06, 0.1, -0.5, 0.2);
  B.p('matte', K.cyl(1, 0.75, 12), '#7f513d', x - 0.38, 0.11, z - 0.1, 0.13, 0.22, 0.13);
  B.p('matte', K.CIRC, '#3a302a', x - 0.38, 0.215, z - 0.1, 0.11, 1, 0.11, 0, 0, 0, { ao: false });
  for (const [dx, dz, h] of [[0.02, 0.01, 0.42], [-0.03, 0.02, 0.32], [0.04, -0.03, 0.26]]) limb(B, [x - 0.38 + dx, 0.2, z - 0.1 + dz], [x - 0.38 + dx * 3, 0.2 + h, z - 0.1 + dz * 3], 0.01, '#6b5a45', 0.6);
  B.block(x - 0.55, z - 0.3, x + 0.6, z + 0.3, 0.12);
}
// 柴垛：靠着山墙码的劈柴，顶上积雪（局部：沿 z 码放）
function lgWoodpile(B, x, z, L = 1.5, ry = 0) {
  const K = B.K, r = rng(Math.round(x * 3 + z * 41) + 1);
  B.at(x, 0, z, ry, () => {
    for (let k = 0; k < 3; k++) for (let i = 0; i < 3 - k; i++) {
      const xx = (i - (2 - k) / 2) * 0.17, yy = 0.08 + k * 0.145, len = L * (0.9 + r() * 0.15), oz = (r() - 0.5) * 0.1;
      B.p('bark', K.cyl(1, 1, 7), r() < 0.5 ? '#5a4636' : '#665040', xx, yy, oz, 0.08, len, 0.08, Math.PI / 2, 0, 0);
      B.p('wood', K.CIRC, '#a58a66', xx, yy, oz + len / 2 + 0.002, 0.07, 1, 0.07, Math.PI / 2, 0, 0, { ao: false });
    }
    B.p('snow', K.BOX, '#edf0f5', 0, 0.08 + 2 * 0.145 + 0.075, 0, 0.12, 0.03, L * 0.92, 0, 0, 0, { ao: false });
    lgDrift(B, 0.12, 0, 0.16, L * 0.55, 0.12, 0, 0.27);
  });
  B.block(x - 0.3, z - L / 2, x + 0.3, z + L / 2, 0.12);
}
// 门里一捆草绳扎的炭（有人每年冬天托人送来）
function lgCharcoal(B, x, z) {
  const K = B.K;
  B.p('cloth', K.cyl(1, 1, 10), '#a48c5c', x, 0.16, z, 0.17, 0.46, 0.16, 0, 0.3, Math.PI / 2);
  for (const t of [-0.14, 0.14]) B.p('cloth', K.cyl(1, 1, 10), '#6f5c3a', x + t * Math.cos(0.3), 0.16, z - t * Math.sin(0.3), 0.175, 0.03, 0.165, 0, 0.3, Math.PI / 2);
  B.p('stone', K.ICO0, '#211d1b', x + 0.23 * Math.cos(0.3), 0.17, z - 0.23 * Math.sin(0.3), 0.08, 0.1, 0.1);
  B.p('snow', K.BOX, '#eef1f6', x, 0.33, z, 0.36, 0.025, 0.1, 0, 0.3, 0, { ao: false });
  B.circ(x, z, 0.24);
}
// 院外的旧房：只露个灰瓦顶（屋身、山尖、雪）
function lgShed(B, L, D, h, o = {}) {
  const K = B.K, H = o.H || 0.75, ext = 0.15, Wr = L + 0.2, Dr = D + 0.7, hd = Dr / 2;
  B.p('brick', K.BOX, '#7f7a73', 0, 0.2, 0, L, 0.4, D);
  B.p('peel', K.BOX, '#ffffff', 0, 0.4 + (h - 0.4) / 2, 0, L - 0.02, h - 0.4, D - 0.02);
  for (const sx of [-1, 1]) lgGable(B, sx * (L / 2 - 0.15), D / 2 - 0.01, h, h - 0.02, H, hd, 0.3);
  B.at(0, h - 0.02, 0, 0, () => {
    const rf = lgTint(B, () => roof(B, { type: 'xuanshan', W: Wr, D: Dr, H, color: o.color || '#6c6a66', ext, ov: 0.35, coarse: true }), lgDull);
    lgRoofSnow(B, rf, { H, L: Wr + 2 * ext, t: 0.045, v0: 0.1, vj: 0.16, nv: 3, seed: o.seed || 9 });
  });
}
// 墙头的乌鸦
function lgCrow(B, x, y, z, ry = 0) {
  const K = B.K;
  B.at(x, y, z, ry, () => {
    B.p('matte', K.SPH, '#1d1c20', 0, 0.1, 0, 0.07, 0.065, 0.11, -0.25, 0, 0);
    B.p('matte', K.SPH, '#1d1c20', 0, 0.165, 0.09, 0.045, 0.045, 0.045);
    B.p('matte', K.cone(5), '#2a2a2e', 0, 0.16, 0.15, 0.014, 0.05, 0.014, Math.PI / 2, 0, 0);
    B.p('matte', K.BOX, '#1d1c20', 0, 0.085, -0.13, 0.05, 0.012, 0.11, 0.35, 0, 0);
    for (const sx of [-1, 1]) B.p('matte', K.BOX, '#2b2622', sx * 0.025, 0.025, 0.01, 0.008, 0.05, 0.008);
  });
}
// 墙上的枯藤：贴着墙面往上爬（墙面法线 nx,nz）
function lgVine(B, x, z, nx, nz, h, seed) {
  const r = rng(seed), tx = -nz, tz = nx;
  let p = [x, 0, z];
  for (let i = 0; i < 7; i++) {
    const t = (r() - 0.5) * 0.4, q = [p[0] + tx * t, p[1] + h / 7, p[2] + tz * t];
    limb(B, p, q, 0.016 * (1 - i * 0.08), '#3f3530', 0.8);
    if (i > 1 && r() < 0.7) { const sd = r() < 0.5 ? -1 : 1, e = [q[0] + tx * sd * 0.3, q[1] - 0.12 + r() * 0.2, q[2] + tz * sd * 0.3]; limb(B, q, e, 0.008, '#3f3530', 0.7); if (!B.low) B.p('flag', B.K.BOX, '#7a5432', e[0] + nx * 0.02, e[1] - 0.03, e[2] + nz * 0.02, 0.045, 0.06, 0.004, 0, Math.atan2(nx, nz), r() - 0.5, { w: 0.5, wy: -1 }); }
    p = q;
  }
}

// 石桌：石面上积了一层雪，四个鼓凳只剩三个（一个歪倒）
function lgStoneTable(B, x, z, s = 1) {
  const K = B.K;
  B.p('stone', K.cyl(0.62, 0.9, 12), '#8f8a82', x, 0.25 * s, z, 0.2 * s, 0.5 * s, 0.2 * s);
  B.p('stone', K.cyl(1, 0.96, 18), '#9b968e', x, 0.54 * s, z, 0.48 * s, 0.07 * s, 0.48 * s);
  B.p('snow', K.cyl(1, 1.06, 18), '#e9ecf2', x + 0.02 * s, 0.59 * s, z - 0.01 * s, 0.42 * s, 0.035 * s, 0.42 * s, 0, 0, 0, { ao: false });
  lgDrift(B, x - 0.1 * s, z + 0.06 * s, 0.22 * s, 0.16 * s, 0.07 * s, 0.4, 0.61 * s);
  for (let i = 0; i < 3; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2, sx = x + Math.cos(a) * 0.78 * s, sz = z + Math.sin(a) * 0.78 * s;
    if (i === 2) {
      B.p('stone', K.cyl(1, 1, 12), '#8d8880', sx + 0.1 * s, 0.15 * s, sz + 0.05 * s, 0.15 * s, 0.38 * s, 0.15 * s, 0.1, 0.5, Math.PI / 2);
      lgDrift(B, sx + 0.1 * s, sz + 0.05 * s, 0.16 * s, 0.12 * s, 0.06, 0.5, 0.3 * s);
    } else {
      B.p('stone', K.cyl(1, 1, 12), '#8d8880', sx, 0.19 * s, sz, 0.15 * s, 0.38 * s, 0.15 * s);
      B.p('stone', K.cyl(1, 1, 12), '#97928a', sx, 0.39 * s, sz, 0.14 * s, 0.03 * s, 0.14 * s);
      B.p('snow', K.cyl(1, 1.08, 12), '#e9ecf2', sx, 0.415 * s, sz, 0.12 * s, 0.025 * s, 0.12 * s, 0, 0, 0, { ao: false });
    }
    B.circ(sx, sz, 0.17 * s, 0.12);
  }
  B.circ(x, z, 0.48 * s, 0.2);
}
// 花池：砖沿一圈，土上积雪，几根枯茎、一丛枯草
function lgPlanter(B, x0, z0, x1, z1) {
  const K = B.K, r = rng(Math.round(x0 * 7 + z0 * 3) + 17), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0, h = 0.28;
  for (const [px, pz, sw, sd] of [[cx, z0, w, 0.12], [cx, z1, w, 0.12], [x0, cz, 0.12, d], [x1, cz, 0.12, d]]) {
    B.p('brick', K.BOX, '#7f7a73', px, h / 2, pz, sw + 0.02, h, sd);
    B.p('snow', K.BOX, '#e9ecf2', px, h + 0.012, pz, sw * 0.96, 0.024, sd * 0.85, 0, 0, 0, { ao: false });
  }
  B.p('matte', K.BOX, '#3b332c', cx, h - 0.05, cz, w - 0.12, 0.02, d - 0.12, 0, 0, 0, { ao: false });
  lgDrift(B, cx, cz, (w - 0.14) / 2, (d - 0.14) / 2, 0.08, 0, h - 0.03);
  for (let i = 0; i < 7; i++) {
    const px = x0 + 0.15 + r() * (w - 0.3), pz = z0 + 0.15 + r() * (d - 0.3), hh = 0.3 + r() * 0.35;
    limb(B, [px, h - 0.04, pz], [px + (r() - 0.5) * 0.12, h + hh, pz + (r() - 0.5) * 0.12], 0.012, '#5e5040', 0.6);
    if (r() < 0.6) B.p('cloth', K.ICO0, '#4a3c30', px + (r() - 0.5) * 0.1, h + hh * 0.9, pz, 0.035, 0.03, 0.035);
  }
  if (!B.low) { lgGrass(B, x0 + 0.25, z0 + 0.3, 6, 0.9, h - 0.03); lgGrass(B, x1 - 0.2, z1 - 0.4, 5, 0.8, h - 0.03); }
  B.block(x0, z0, x1, z1, 0.15);
}

// 地面：院里旧方砖（缺砖、裂缝），上面一层薄雪：甬路踩出来、炭盆边化开、檐下扫过、墙根积得厚；
// 雪上有脚印、落叶、断枝、炭灰；院外全是雪
function lgGround(B, EX, NZ, SZ) {
  const G = groundPainter(B, { pad: 3.0, seed: 1213, base: '#cfd3db' }), { g, X, Z, U, r } = G, low = B.low;
  G.bricks({ rect: [-EX, NZ, EX, SZ] }, { size: 0.5, col: '#8a8680', v: 0.16, seam: 'rgba(34,30,27,0.55)', stagger: false });
  for (let i = 0; i < 28; i++) {
    const bx = Math.floor((-EX + r() * 2 * EX) / 0.5) * 0.5, bz = Math.floor((NZ + r() * (SZ - NZ)) / 0.5) * 0.5;
    g.fillStyle = r() < 0.5 ? '#5b5249' : '#675d52'; g.fillRect(X(bx) + 1, Z(bz) + 1, U(0.5) - 2, U(0.5) - 2);
  }
  g.lineCap = 'round';
  for (let i = 0; i < 46; i++) {
    let x = -EX + r() * 2 * EX, z = NZ + r() * (SZ - NZ);
    g.strokeStyle = 'rgba(28,24,20,0.55)'; g.lineWidth = Math.max(1, U(0.014));
    g.beginPath(); g.moveTo(X(x), Z(z));
    for (let k = 0; k < 4; k++) { x += (r() - 0.5) * 0.32; z += (r() - 0.5) * 0.32; g.lineTo(X(x), Z(z)); }
    g.stroke();
  }
  // ---- 雪：按覆盖度算一张低分辨率的透明度图，放大贴上（边缘自然发虚）----
  const pathX = z => 0.2 * Math.sin(z * 0.55 + 0.6), pn = noiseFn(1219, 16);
  // 踩出来的路先压暗：湿砖
  g.save(); g.fillStyle = 'rgba(34,38,46,0.24)'; g.beginPath();
  for (let z = SZ + 0.3; z > -3.7; z -= 0.25) g.lineTo(X(pathX(z) - 0.62), Z(z));
  for (let z = -3.7; z < SZ + 0.3; z += 0.25) g.lineTo(X(pathX(z) + 0.62), Z(z));
  g.fill(); g.restore();
  softSpot(G, 0.3, -2.6, 1.6, 'rgba(34,38,46,0.2)');
  const segD = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - ax - dx * t, z - az - dz * t); };
  const cover = (x, z) => {
    if (x < -EX || x > EX || z < NZ || z > SZ) {
      let c = 1.0;
      if (z > SZ) c -= 0.42 * (1 - smooth(0.25, 0.7, Math.abs(x - pathX(z))));
      if (x > EX) c -= 0.3 * (1 - smooth(0.2, 0.6, Math.abs(x - 8.3 - 0.3 * Math.sin(z * 0.4))));
      return c;
    }
    const dw = Math.min(x + EX, EX - x, z - NZ, SZ - z);
    let c = 0.78 + 0.4 * (1 - smooth(0, 1.1, dw));
    if (z > -3.9) { const e = 0.5 + 0.22 * (pn(z * 1.4, 0.5) - 0.5); c -= 0.62 * (1 - smooth(0.2, e, Math.abs(x - pathX(z) + 0.15 * (pn(z * 2.3, 3.5) - 0.5)))); }
    c -= 0.42 * (1 - smooth(0.45, 1.0, Math.hypot((x - 0.3) / 1.6, (z + 2.6) / 0.85)));
    c -= 0.45 * (1 - smooth(0.15, 0.45, Math.min(segD(x, z, 0.15, 1.78, 1.3, 1.42), segD(x, z, 1.3, 1.42, 2.55, 1.52))));
    c -= 0.3 * (1 - smooth(0.6, 1.3, Math.hypot(x - 3.2, z - 0.8)));
    c -= 0.85 * (1 - smooth(0.3, 0.9, Math.hypot(x + 1.45, z + 3.1)));
    c -= 0.35 * (1 - smooth(0.4, 1.4, Math.hypot(x + 3.5, z + 1.0)));
    if (Math.abs(x) < 2.8 && z < -3.45) c -= 0.9 * smooth(-3.45, -3.7, z);
    return c;
  };
  {
    const k = low ? 0.26 : 0.34, cw = Math.round(g.canvas.width * k), ch = Math.round(g.canvas.height * k);
    const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
    const c2 = cv.getContext('2d'), img = c2.createImageData(cw, ch), d = img.data, n = noiseFn(1217, 32), n2 = noiseFn(1218, 32);
    for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) {
      const x = G.X0 + ((i + 0.5) / cw) * (G.X1 - G.X0), z = G.Z0 + ((j + 0.5) / ch) * (G.Z1 - G.Z0);
      const c = cover(x, z) + (fbm(n, x * 0.8, z * 0.8, 3) - 0.5) * 0.55 + (n2(x * 5, z * 5) - 0.5) * 0.14;
      // 起伏（大块明暗）+ 风吹出的细纹；暗处偏蓝
      const sh = 0.87 + 0.15 * fbm(n, x * 0.45 + 3, z * 0.45, 3) + 0.03 * (n2(x * 7, z * 7) - 0.5) + 0.012 * Math.sin((x * 0.8 + z * 0.55) * 7 + fbm(n2, x * 0.6, z * 0.6, 2) * 5);
      // 扫过的路上残着薄雪一块一块；路边堆起的雪沿亮一点
      let a = smooth(0.36, 0.64, c);
      if (a < 0.5 && z > -3.3 && Math.hypot(x + 1.45, z + 3.1) > 1.0) a = Math.max(a, 0.4 * smooth(0.52, 0.8, n2(x * 1.7 + 7, z * 1.7)));
      const shr = sh + 0.07 * smooth(0.42, 0.56, c) * (1 - smooth(0.62, 0.85, c)), bl = Math.max(0, 1 - shr), q = (j * cw + i) * 4;
      d[q] = 242 * shr - 40 * bl; d[q + 1] = 244 * shr - 18 * bl; d[q + 2] = 250 * shr + 12 * bl; d[q + 3] = 255 * a;
    }
    c2.putImageData(img, 0, 0);
    g.save(); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(cv, 0, 0, g.canvas.width, g.canvas.height); g.restore();
    // 路面砖缝里塞着雪：一段一段，不是整齐的网格
    g.save(); g.beginPath();
    for (let z = SZ + 0.2; z > -3.4; z -= 0.25) g.lineTo(X(pathX(z) - 0.5), Z(z));
    for (let z = -3.4; z < SZ + 0.2; z += 0.25) g.lineTo(X(pathX(z) + 0.5), Z(z));
    g.clip(); g.lineCap = 'round'; g.lineWidth = Math.max(1, U(0.028));
    for (let z = Math.ceil(-3.4 / 0.5) * 0.5; z < SZ; z += 0.5) for (let x = -1.0; x < 1.0; x += 0.5) {
      if (r() < 0.62) { g.strokeStyle = `rgba(226,231,240,${0.25 + r() * 0.4})`; const a0 = r() * 0.2, a1 = 0.3 + r() * 0.2; g.beginPath(); g.moveTo(X(x + a0), Z(z)); g.lineTo(X(x + a1 + 0.2), Z(z)); g.stroke(); }
      if (r() < 0.45) { g.strokeStyle = `rgba(226,231,240,${0.2 + r() * 0.35})`; const a0 = r() * 0.2; g.beginPath(); g.moveTo(X(x), Z(z + a0)); g.lineTo(X(x), Z(z + a0 + 0.2 + r() * 0.25)); g.stroke(); }
    }
    g.restore();
    // 雪面上的亮点
    for (let i = 0; i < (low ? 500 : 1400); i++) {
      const x = G.X0 + r() * (G.X1 - G.X0), z = G.Z0 + r() * (G.Z1 - G.Z0);
      if (cover(x, z) < 0.7) continue;
      g.fillStyle = `rgba(255,255,255,${0.35 + r() * 0.5})`; g.fillRect(X(x), Z(z), Math.max(1, U(0.012)), Math.max(1, U(0.012)));
    }
  }
  // ---- 脚印：门外进来一行，去井边一行；树下几个鸟爪印 ----
  const step = (x, z, ang, a) => { g.save(); g.translate(X(x), Z(z)); g.rotate(ang); g.fillStyle = `rgba(84,88,100,${a})`; g.beginPath(); g.ellipse(0, 0, U(0.045), U(0.085), 0, 0, Math.PI * 2); g.fill(); g.restore(); };
  for (let z = SZ + 1.5, k = 0; z > -2.9; z -= 0.3, k++) step(pathX(z) + 0.42 + (k % 2 ? 0.09 : -0.09) + (r() - 0.5) * 0.03, z, (r() - 0.5) * 0.25, 0.16 + r() * 0.1);
  for (let t = 0, k = 0; t <= 1; t += 0.12, k++) { const x = 0.3 + 2.2 * t, pz = x < 1.3 ? 1.78 - 0.36 * (x - 0.15) / 1.15 : 1.42 + 0.1 * (x - 1.3) / 1.25, z = pz + 0.1 + (k % 2 ? 0.08 : -0.08); step(x, z, Math.PI / 2 + (r() - 0.5) * 0.2, 0.18); }
  for (let z = -9.2, k = 0; z < 9.2; z += 0.34, k++) step(8.3 + 0.3 * Math.sin(z * 0.4) + (k % 2 ? 0.08 : -0.08), z, (r() - 0.5) * 0.2, 0.13);
  g.strokeStyle = 'rgba(70,66,64,0.45)'; g.lineWidth = Math.max(1, U(0.01));
  for (let i = 0; i < 14; i++) {
    const x = -2.6 + i * 0.16 + (r() - 0.5) * 0.05, z = 0.6 + Math.sin(i * 0.9) * 0.25, a = (r() - 0.5) * 0.6;
    g.save(); g.translate(X(x), Z(z)); g.rotate(a); g.beginPath();
    for (const t of [-0.5, 0, 0.5]) { g.moveTo(0, 0); g.lineTo(U(0.05 * Math.sin(t)), U(-0.05 * Math.cos(t))); }
    g.moveTo(0, 0); g.lineTo(0, U(0.03)); g.stroke(); g.restore();
  }
  // ---- 落叶、断枝 ----
  const leaf = (x, z, s, ang, col) => {
    g.save(); g.translate(X(x), Z(z)); g.rotate(ang);
    g.fillStyle = col; g.beginPath(); g.ellipse(0, 0, U(0.05 * s), U(0.022 * s), 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(40,25,15,0.5)'; g.lineWidth = Math.max(1, U(0.005)); g.beginPath(); g.moveTo(U(-0.06 * s), 0); g.lineTo(U(0.05 * s), 0); g.stroke();
    g.restore();
  };
  const LC = ['#6e4b2e', '#8a5e34', '#5a3e28', '#9b6b3a'];
  for (let i = 0; i < (low ? 60 : 110); i++) { const a = r() * 6.28, dd = Math.sqrt(r()) * 2.8; leaf(-3.5 + Math.cos(a) * dd * 1.2, -1 + Math.sin(a) * dd * 0.9, 0.8 + r() * 0.6, r() * 6.28, LC[i % 4]); }
  for (const [cx, cz] of [[-5.7, -6.6], [5.7, -6.6], [-5.7, 6.5], [5.7, 6.5], [-1.8, 6.4], [4.8, -3.2]]) for (let i = 0; i < 12; i++) leaf(cx + (r() - 0.5) * 1.1, cz + (r() - 0.5) * 0.8, 0.8 + r() * 0.5, r() * 6.28, LC[i % 4]);
  for (let i = 0; i < 40; i++) leaf(-EX + r() * 2 * EX, NZ + r() * (SZ - NZ), 0.7 + r() * 0.5, r() * 6.28, LC[i % 4]);
  g.strokeStyle = 'rgba(52,42,36,0.75)';
  for (let i = 0; i < 16; i++) {
    const a = r() * 6.28, dd = 0.6 + r() * 1.8, x = -3.5 + Math.cos(a) * dd, z = -1 + Math.sin(a) * dd * 0.8, b = r() * 6.28, L = 0.12 + r() * 0.25;
    g.lineWidth = Math.max(1, U(0.012)); g.beginPath(); g.moveTo(X(x), Z(z)); g.lineTo(X(x + Math.cos(b) * L), Z(z + Math.sin(b) * L));
    g.lineTo(X(x + Math.cos(b) * L + Math.cos(b + 0.7) * L * 0.4), Z(z + Math.sin(b) * L + Math.sin(b + 0.7) * L * 0.4)); g.stroke();
  }
  // ---- 炭盆边：化开的湿地、炭灰、碎炭；井边结冰；碎瓦 ----
  softSpot(G, -1.45, -3.1, 0.95, 'rgba(40,42,48,0.28)');
  softSpot(G, -1.45, -3.1, 0.5, 'rgba(96,92,88,0.55)');
  for (let i = 0; i < 26; i++) { const a = r() * 6.28, dd = 0.3 + r() * 0.45; g.fillStyle = i % 3 ? '#1e1b19' : '#3a3633'; g.fillRect(X(-1.45 + Math.cos(a) * dd), Z(-3.1 + Math.sin(a) * dd), U(0.03 + r() * 0.03), U(0.025 + r() * 0.02)); }
  g.save(); g.strokeStyle = 'rgba(205,218,232,0.55)'; g.lineWidth = U(0.16); g.beginPath(); g.ellipse(X(3.2), Z(0.8), U(0.62), U(0.62), 0, 0, Math.PI * 2); g.stroke(); g.restore();
  g.fillStyle = 'rgba(60,58,56,0.85)';
  for (const [x, z, a] of [[-2.62, -3.35, 0.4], [-2.78, -3.22, 1.2], [1.9, -3.3, 2.2], [2.25, -3.42, 0.3], [0.9, -3.3, 1.7]]) { g.save(); g.translate(X(x), Z(z)); g.rotate(a); g.fillRect(-U(0.06), -U(0.03), U(0.12), U(0.06)); g.restore(); }
  // ---- 落地阴影 ----
  G.ao([[-EX - 0.25, NZ - 0.25, EX + 0.25, NZ + 0.35], [-EX - 0.25, NZ, -EX + 0.35, SZ], [EX - 0.35, NZ, EX + 0.25, SZ], [-EX, SZ - 0.35, EX, SZ + 0.25],
    [-2.75, -6.9, 2.75, -3.7], [-4.95, -5.85, -4.45, -5.35], [2.8, -6.3, 3.45, -4.5], [3.2, 0.8, 0.6], [-3.5, -1.0, 0.45], [-1.45, -3.1, 0.35]], 0.55, 0.32);
  G.finish({ edge: '#c3c6ce' });
}

function buildLenggong(B) {
  const K = B.K, low = B.low;
  if (!K.peel) K.peel = lgPeelTex(B);
  const EX = 6.2, NZ = -7.1, SZ = 7.0, HZ = -5.4, WH = 1.95;
  lgGround(B, EX, NZ, SZ);
  // ---- 院墙：西、北、东（一条折线），南墙和院门一组（挡人时淡出）----
  lgWall(B, [[-EX, SZ], [-EX, NZ], [EX, NZ], [EX, SZ]], { h: WH });
  B.group('south', () => {
    lgWall(B, [[EX, SZ], [1.12, SZ]], { h: WH, seed: 11 });
    lgWall(B, [[-1.12, SZ], [-EX, SZ]], { h: WH, seed: 19 });
    for (const sx of [-1, 1]) B.p('peel', K.BOX, '#ffffff', sx * EX, WH / 2, SZ, 0.42, WH, 0.42);
    B.at(0, 0, SZ, 0, () => lgGate(B));
    for (const [x, sx2, sz2] of [[-3.6, 1.1, 0.32], [2.9, 0.8, 0.28], [5.2, 0.6, 0.3], [-1.6, 0.4, 0.22]]) lgDrift(B, x, SZ + 0.42, sx2, sz2, 0.2);
    if (!low) for (const x of [-4.8, -2.2, 3.8, 1.9]) lgGrass(B, x, SZ + 0.3, 6, 0.9);
  }, true);
  // ---- 小屋 ----
  B.at(0, 0, HZ, 0, () => lgHut(B));
  if (!low) lgSpindrift(B, -2.4, 2.2, 2.85, HZ, 12);
  // ---- 枯树（西）、井（东）、井边的桶 ----
  lgTree(B, -3.5, -1.0, 1.1);
  lgWell(B, 3.2, 0.8, 0.95);
  lgBucket(B, 3.7, 0.3, 1, 0.05);
  // ---- 门口：炭盆（潮炭，冒烟、蹦火星）、小凳和蒲扇、一筐炭 ----
  lgBrazier(B, -1.45, -3.1, 1);
  incense(B, -1.45, 0.32, -3.1, { n: 18, life: 5.5, rise: 0.34, drift: 0.07, s0: 0.18, s1: 1.15, alpha: 0.3, color: '#c4c0bb', night: '#3a3f52' });
  lgSparks(B, -1.45, 0.3, -3.1, low ? 5 : 9);
  lgStool(B, -2.25, -2.7, 1, 0.4);
  B.p('cloth', K.CIRC, '#b49a62', -2.24, 0.385, -2.71, 0.13, 1, 0.11, 0, 0.6, 0, { ao: false });
  B.p('wood', K.BOX, '#7a6440', -2.08, 0.388, -2.62, 0.16, 0.012, 0.018, 0, 0.6, 0);
  lgBasket(B, -2.05, -3.42, 1);
  // ---- 杂物：翻倒的小凳、裂缸、破花盆、柴垛、门里一捆炭、碎瓦 ----
  lgStool(B, -2.55, 0.45, 1, 1.1, true);
  lgVat(B, -4.7, -5.6, 1);
  lgPots(B, 5.15, -5.0);
  lgWoodpile(B, 3.12, -5.4, 1.6);
  lgCharcoal(B, -1.75, 6.2);
  lgStoneTable(B, 3.0, 4.3, 0.9);
  lgPlanter(B, -5.95, 3.5, -5.25, 5.7);
  for (const [x, z, a] of [[-2.6, -3.3, 0.5], [1.95, -3.28, 2.0], [2.3, -3.4, 0.2]]) B.p('stone', K.BOX, '#55524e', x, 0.012, z, 0.11, 0.022, 0.08, 0.05, a, 0.1);
  // ---- 雪堆：墙角、墙根、台明两侧 ----
  for (const [x, z, sx, sz, h] of [[-5.75, -6.65, 0.7, 0.5, 0.24], [5.75, -6.65, 0.7, 0.5, 0.24], [-5.75, 6.55, 0.65, 0.45, 0.22], [5.75, 6.55, 0.65, 0.45, 0.22],
    [-5.88, 2.4, 0.32, 1.0, 0.18], [5.88, -1.4, 0.3, 1.1, 0.16], [-3.4, -6.75, 0.9, 0.3, 0.16], [3.9, -6.78, 0.7, 0.28, 0.15],
    [-2.95, -4.7, 0.28, 0.9, 0.14], [5.88, 3.8, 0.3, 0.9, 0.15], [-5.9, -3.6, 0.28, 0.8, 0.14]]) lgDrift(B, x, z, sx, sz, h);
  // ---- 枯草：墙根、石缝、墙头 ----
  const tufts = [[-5.85, 1.2], [-5.9, -5.0], [5.85, 0.4], [5.9, -3.0], [4.4, -6.75], [-4.6, -6.8], [-5.85, 5.4], [5.85, 5.6], [-2.9, -0.6], [-4.1, -1.5], [3.9, 1.5], [2.5, 0.25], [1.8, 4.3], [-2.2, 3.1], [-0.9, -3.62], [2.95, -3.7]];
  for (let i = 0; i < (low ? 8 : tufts.length); i++) lgGrass(B, tufts[i][0], tufts[i][1], low ? 5 : 7, 1);
  if (!low) for (const [x, z] of [[-6.2, -2.6], [6.2, 2.4], [2.4, NZ]]) lgGrass(B, x, z, 5, 0.8, WH + 0.35);
  if (!low) { lgVine(B, -EX + 0.22, -2.4, 1, 0, 1.55, 3); lgVine(B, -EX + 0.22, 4.6, 1, 0, 1.3, 7); lgVine(B, 4.6, NZ + 0.22, 0, 1, 1.45, 11); }
  lgCrow(B, -4.4, WH + 0.375, NZ, 0.5);
  // ---- 院外：北边一排旧房、西边一溜厢房，东边夹道外一堵高大的红墙；几棵光秃秃的树 ----
  B.group('out', () => {
    B.at(-4.4, 0, -8.7, 0, () => lgShed(B, 6.4, 1.3, 1.45, { seed: 21 }));
    B.at(4.6, 0, -8.75, 0, () => lgShed(B, 4.6, 1.2, 1.65, { H: 0.68, seed: 23 }));
    B.at(-8.85, 0, -1.2, Math.PI / 2, () => lgShed(B, 8.2, 1.6, 1.4, { seed: 25 }));
    lgWall(B, [[10.75, -9.5], [10.75, 9.5]], { h: 2.7, th: 0.6, mat: 'wall', color: '#a8463a', cap: Y.yellow, block: false, seed: 31 });
    for (const [x, z, s] of [[8.2, -6.0, 1.25], [8.7, 0.9, 1.1], [7.9, 5.8, 1.2], [-8.9, 5.6, 1.1], [1.9, -8.9, 1.05], [-10.1, -7.6, 0.95]]) bareTree(B, x, z, s, { block: false });
    for (const [x, z, sx, sz, h] of [[10.2, -4.0, 0.4, 1.8, 0.24], [10.2, 4.5, 0.4, 1.4, 0.22], [6.75, -2.0, 0.3, 1.4, 0.18], [-6.75, 2.0, 0.3, 1.6, 0.18]]) lgDrift(B, x, z, sx, sz, h);
  }, false);
  placeTags(B, [['冷宫', 0, HZ, 3.4]]);
  mergeTilde(B);
}

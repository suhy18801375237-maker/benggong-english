// 风格化湖水（scenery.js / scenery2.js 的 waterMesh 共用）：
// 浅处透亮偏青绿、看得见湖底，深处沉成蓝绿；岸边和一切插进水里的东西（船身、桥墩、码头、湖石、岸墙）
// 贴着吃水线一圈白浪花，外面再有一道细浪一圈圈往外推；水面零星闪光。
// 浪花的位置不靠手画：地图建好后，把场景里每个网格的三角面和水面那一层（y = 水位）求交，
// 交线就是真实的吃水线，画进一张俯视小图，再做精确距离变换（Felzenszwalb）：
//   R = 离岸（水面形状的边、陆地多边形）多远，管深浅；G = 离最近的吃水线多远，管浪花。
// 贴图在第一帧才算，那时整张图的网格都已经拼好了。

function polyTest(pts) {
  return (x, z) => {
    let c = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, zi] = pts[i], [xj, zj] = pts[j];
      if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
    }
    return c;
  };
}
function shapeTest(s) {
  if (s.kind === 'ellipse') return (x, z) => ((x - s.x) / s.a) ** 2 + ((z - s.z) / s.b) ** 2 < 1;
  if (s.kind === 'rect') return (x, z) => x >= s.x0 && x <= s.x1 && z >= s.z0 && z <= s.z1;
  return polyTest(s.pts);
}

// 精确的直线距离变换：src 里 1 = 实心；返回每格到最近实心格的距离（格）
function edt(src, W, H) {
  const INF = 1e20, N = Math.max(W, H), f = new Float64Array(N), d = new Float64Array(N), v = new Int32Array(N), z = new Float64Array(N + 1);
  const g = new Float64Array(W * H);
  const pass = n => {
    let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
    for (let q = 1; q < n; q++) {
      let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      while (s <= z[k]) { k--; s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); }
      k++; v[k] = q; z[k] = s; z[k + 1] = INF;
    }
    k = 0;
    for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; d[q] = (q - v[k]) * (q - v[k]) + f[v[k]]; }
  };
  for (let i = 0; i < W; i++) {
    for (let j = 0; j < H; j++) f[j] = src[j * W + i] ? 0 : INF;
    pass(H);
    for (let j = 0; j < H; j++) g[j * W + i] = d[j];
  }
  const out = new Float32Array(W * H);
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) f[i] = g[j * W + i];
    pass(W);
    for (let i = 0; i < W; i++) out[j * W + i] = Math.sqrt(d[i]);
  }
  return out;
}

// Lake meshes for the planar mirror (puddles.js createMirror): one plane per map, the level holding the most water.
// Every lake mesh is hidden while the reflection renders; only fragments on the chosen level sample it.
export function noteLakeMesh(B, m) {
  const U = B.lakeMat && B.lakeMat.userData.puddle;
  if (!U) return;
  const R = B.lakeRefl || (B.lakeRefl = { meshes: [], y: m.position.y, uniforms: [U], area: {} });
  R.meshes.push(m);
  m.geometry.computeBoundingBox();
  const bb = m.geometry.boundingBox, key = m.position.y.toFixed(3);
  R.area[key] = (R.area[key] || 0) + (bb.max.x - bb.min.x) * (bb.max.z - bb.min.z);
  const best = Object.keys(R.area).reduce((a, b) => (R.area[a] >= R.area[b] ? a : b));
  R.y = +best; U.uReflY.value = +best;
}
export function noteWater(B, shape, o = {}) { (B._wShapes || (B._wShapes = [])).push({ shape, land: o.land || [], y: o.y ?? 0.045 }); }

// 不参与吃水线的网格：水面本身、湖底、地面画布、植物（荷叶、芦苇、树叶卡片会在水里点出一堆白点）
const SKIP_NAMES = new Set(['water', 'lakebed', 'ground', 'pave']);
const SKIP_MATS = new Set(['leaf', 'leafcard', 'flowercard']);
function skipMesh(o, B) {
  if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || !o.visible || o.userData.dynamic) return true;
  if (o.material === B.lakeMat || SKIP_NAMES.has(o.name)) return true;
  const key = (o.name.split(':')[1] || '').replace('~', '');
  return SKIP_MATS.has(key);
}

// 把 root 里所有网格和水平面 y = L 求交，交线段交给 mark(x0, z0, x1, z1)
function waterline(B, L, mark) {
  const box = new B.T.Box3();
  B.root.updateMatrixWorld(true);
  B.root.traverse(o => {
    if (skipMesh(o, B)) return;
    const g = o.geometry, pos = g && g.attributes.position;
    if (!pos || pos.itemSize !== 3) return;
    if (!g.boundingBox) g.computeBoundingBox();
    box.copy(g.boundingBox).applyMatrix4(o.matrixWorld);
    if (box.min.y > L || box.max.y < L) return;
    const e = o.matrixWorld.elements, n = pos.count, P = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      P[i * 3] = e[0] * x + e[4] * y + e[8] * z + e[12];
      P[i * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13] - L;
      P[i * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
      if (P[i * 3 + 1] === 0) P[i * 3 + 1] = 1e-5;
    }
    const idx = g.index ? g.index.array : null, tri = idx ? idx.length / 3 : n / 3;
    const pt = [0, 0, 0, 0];
    for (let t = 0; t < tri; t++) {
      const a = idx ? idx[t * 3] : t * 3, b = idx ? idx[t * 3 + 1] : t * 3 + 1, c = idx ? idx[t * 3 + 2] : t * 3 + 2;
      const da = P[a * 3 + 1], db = P[b * 3 + 1], dc = P[c * 3 + 1];
      if ((da > 0 && db > 0 && dc > 0) || (da < 0 && db < 0 && dc < 0)) continue;
      let k = 0;
      for (const [u, w, du, dw] of [[a, b, da, db], [b, c, db, dc], [c, a, dc, da]]) {
        if ((du > 0) === (dw > 0) || k > 2) continue;
        const s = du / (du - dw);
        pt[k++] = P[u * 3] + (P[w * 3] - P[u * 3]) * s;
        pt[k++] = P[u * 3 + 2] + (P[w * 3 + 2] - P[u * 3 + 2]) * s;
      }
      if (k === 4) mark(pt[0], pt[1], pt[2], pt[3]);
    }
  });
}

const DMAX = 1.2, RMAX = 4; // G 通道存 0..1.2 米，R 通道存 0..4 米
function buildMask(B, U) {
  const T = B.T, b = B.info.bounds, pad = 2;
  const X0 = b.x0 - pad, Z0 = b.z0 - pad, X1 = b.x1 + pad, Z1 = b.z1 + pad;
  const ppu = Math.min(B.low ? 6 : 10, 1024 / Math.max(X1 - X0, Z1 - Z0));
  const W = Math.ceil((X1 - X0) * ppu), H = Math.ceil((Z1 - Z0) * ppu), N = W * H;
  const bodies = (B._wShapes || []).map(s => ({ t: shapeTest(s.shape), land: s.land.map(polyTest), y: s.y }));
  // 1) 水面形状减去陆地：哪些格子是水、属于哪一片水（各片水位可以不同）
  const body = new Int16Array(N).fill(-1);
  for (let j = 0; j < H; j++) {
    const z = Z0 + (j + 0.5) / ppu;
    for (let i = 0; i < W; i++) {
      const x = X0 + (i + 0.5) / ppu;
      for (let k = 0; k < bodies.length; k++) if (bodies[k].t(x, z) && !bodies[k].land.some(f => f(x, z))) { body[j * W + i] = k; break; }
    }
  }
  const shore = new Uint8Array(N), solid = new Uint8Array(N);
  for (let k = 0; k < N; k++) shore[k] = solid[k] = body[k] < 0 ? 1 : 0;
  // 2) 吃水线：按每片水的水位和场景求交，只画在这片水里
  const levels = [...new Set(bodies.map(s => s.y))];
  for (const L of levels) {
    waterline(B, L, (xa, za, xb, zb) => {
      const ia = (xa - X0) * ppu, ja = (za - Z0) * ppu, ib = (xb - X0) * ppu, jb = (zb - Z0) * ppu;
      const n = Math.ceil(Math.max(Math.abs(ib - ia), Math.abs(jb - ja)) * 2) + 1;
      for (let s = 0; s <= n; s++) {
        const i = Math.floor(ia + ((ib - ia) * s) / n), j = Math.floor(ja + ((jb - ja) * s) / n);
        if (i < 0 || j < 0 || i >= W || j >= H) continue;
        const k = j * W + i;
        if (body[k] >= 0 && bodies[body[k]].y === L) solid[k] = 1;
      }
    });
  }
  const dS = edt(shore, W, H), dF = edt(solid, W, H);
  const data = new Uint8Array(N * 4);
  for (let k = 0; k < N; k++) {
    data[k * 4] = Math.round(Math.min(1, dS[k] / ppu / RMAX) * 255);
    data[k * 4 + 1] = Math.round(Math.min(1, dF[k] / ppu / DMAX) * 255);
    data[k * 4 + 2] = shore[k] ? 0 : 255; data[k * 4 + 3] = 255;
  }
  // 留一份给锦鲤（koi.js）：哪片水、离岸多远、离插在水里的东西多远
  B.waterMap = { data, body, ys: bodies.map(s => s.y), W, H, X0, Z0, ppu, RMAX, DMAX };
  const tex = new T.DataTexture(data, W, H, T.RGBAFormat);
  tex.magFilter = T.LinearFilter; tex.minFilter = T.LinearFilter; tex.needsUpdate = true;
  U.uMask.value = tex;
  U.uMin.value.set(X0, Z0);
  U.uSize.value.set(W / ppu, H / ppu);
  B.disposers.push(() => tex.dispose());
}

const GLSL_COMMON = `
uniform sampler2D uMask;
uniform vec2 uMin, uSize;
uniform float uTime, uDay, uOpacity;
uniform vec3 uShallow, uDeep;
uniform sampler2D tReflect;
uniform mat4 uReflM;
uniform float uReflK, uReflY;
varying vec3 vWPos;
float wh21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float wvn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(wh21(i), wh21(i + vec2(1.0, 0.0)), f.x), mix(wh21(i + vec2(0.0, 1.0)), wh21(i + vec2(1.0, 1.0)), f.x), f.y); }
// Caustic web: thin bright lines where two drifting Worley cells meet (F2 - F1 close to 0)
float cWeb(vec2 p, float t) {
  vec2 i = floor(p), f = fract(p);
  float d1 = 9.0, d2 = 9.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(float(x), float(y)), c = i + g;
    vec2 o = g + 0.5 + 0.36 * sin(t + 6.2831 * vec2(wh21(c), wh21(c + 17.3))) - f;
    float d = dot(o, o);
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
  }
  return 1.0 - smoothstep(0.0, 0.16, sqrt(d2) - sqrt(d1));
}`;

export function lakeMaterial(B, o = {}) {
  const T = B.T, K = B.K;
  const nm = K.waterN.clone();
  nm.repeat.set(0.35, 0.35);
  nm.wrapS = nm.wrapT = T.RepeatWrapping;
  const mat = new T.MeshStandardMaterial({ color: '#ffffff', roughness: 0.08, metalness: 0.05, normalMap: nm, normalScale: new T.Vector2(0.3, 0.3), transparent: true, opacity: 1, envMapIntensity: 1.25 });
  const blank = new T.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, T.RGBAFormat);
  blank.needsUpdate = true;
  const U = {
    uMask: { value: blank }, uMin: { value: new T.Vector2(-1000, -1000) }, uSize: { value: new T.Vector2(2000, 2000) },
    uTime: B.uTime, uDay: { value: 1 }, uOpacity: { value: o.opacity ?? 0.86 },
    uShallow: { value: new T.Color(o.shallow || '#86cbbb') }, uDeep: { value: new T.Color(o.deep || '#2a6577') },
    // planar reflection (puddles.js createMirror fills these on high quality; uReflK stays 0 otherwise)
    tReflect: { value: blank }, uReflM: { value: new T.Matrix4() }, uReflK: { value: 0 }, uReflY: { value: o.y ?? 0.045 },
  };
  if (B.low) mat.defines = { LAKE_LOW: '' };
  mat.userData.puddle = U;
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>${GLSL_COMMON}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec4 mk = texture2D(uMask, (vWPos.xz - uMin) / uSize);
        float dShore = mk.r * ${RMAX.toFixed(1)}, dF = mk.g * ${DMAX.toFixed(2)};
        float n0 = wvn(vWPos.xz * 0.9 + vec2(uTime * 0.05, -uTime * 0.04));
        float deepK = smoothstep(0.0, 1.35, dShore + 0.25 * (n0 - 0.5));
        float n1 = wvn(vWPos.xz * 2.1 + vec2(uTime * 0.13, uTime * 0.09));
        float n2 = wvn(vWPos.xz * 6.5 - vec2(uTime * 0.21, -uTime * 0.16));
        // 贴着吃水线的一圈浪花：宽窄随噪声起伏、一涨一退，边缘是硬的
        float fw = 0.055 + 0.07 * n1 + 0.025 * sin(uTime * 1.3 + n0 * 9.0);
        float foam = 1.0 - smoothstep(fw - 0.012, fw + 0.012, dF);
        // 外面一道细浪：从岸边生出来往外推，越远越淡，被噪声打断成一段段
        float ph = fract(uTime * 0.2 + n0 * 0.7);
        float rr = 0.1 + ph * 0.5, lw = 0.024 * (1.0 - 0.5 * ph);
        float ring = (1.0 - smoothstep(lw * 0.45, lw, abs(dF - rr))) * (1.0 - ph) * smoothstep(0.32, 0.5, n2);
        foam = max(foam, ring * 0.85);
        float wet = 1.0 - smoothstep(0.0, 0.45, dF);       // 吃水线附近的水更亮、更透
        // a second, slower fall-off: the middle of a wide lake sinks to a darker, bluer green
        float deep2 = smoothstep(1.1, 3.7, dShore + 0.55 * (n0 - 0.5));
        // broad, slow wind patches: some stretches a shade lighter and glassier, others duller
        float wind = wvn(vWPos.xz * 0.13 + vec2(uTime * 0.018, -uTime * 0.011));
        vec3 wc = mix(uShallow, uDeep, deepK * (1.0 - 0.45 * wet));
        wc = mix(wc, uDeep * vec3(0.6, 0.73, 0.86), deep2 * 0.8);
        diffuseColor.rgb = wc * (0.94 + 0.12 * n1) * (0.92 + 0.16 * wind);
        diffuseColor.a = mix(0.48, uOpacity, deepK) * (1.0 - 0.25 * wet);
        diffuseColor.a = max(diffuseColor.a, foam * 0.94);
        vec2 gp = vWPos.xz * 3.0, ci = floor(gp), cf = fract(gp);
        float rnd = wh21(ci);
        float tw = smoothstep(0.93, 1.0, sin(uTime * 1.7 + rnd * 40.0));
        float spark = tw * step(0.5, rnd) * smoothstep(0.13, 0.0, length(cf - vec2(wh21(ci + 7.1), wh21(ci + 3.7)))) * deepK * (1.0 - foam);
        // sunlight caustics rippling over the shallows (skipped on low quality)
        float caus = 0.0;
        #ifndef LAKE_LOW
        float shal = (1.0 - smoothstep(0.25, 1.8, dShore)) * smoothstep(0.03, 0.22, dF) * (1.0 - foam);
        if (shal > 0.003) {
          vec2 cp = vWPos.xz * 1.35 + 0.35 * vec2(n1, n2);
          caus = pow(min(1.0, 0.62 * (cWeb(cp, uTime * 0.9) + cWeb(cp * 1.43 + 5.7, -uTime * 0.75 + 2.0))), 1.7) * shal * (1.0 - 0.55 * deepK);
        }
        #endif`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor * (0.7 + 0.8 * wind), 0.85, foam);')
      .replace('#include <opaque_fragment>', `outgoingLight += vec3(0.88, 1.0, 0.86) * caus * 0.24 * mix(0.1, 1.0, uDay);
        diffuseColor.a = min(1.0, diffuseColor.a + caus * 0.18);
        if (uReflK > 0.0) {
          // the world mirrored in the lake: rippled by the normal map, stronger in deep water and at grazing angles
          float onP = 1.0 - smoothstep(0.015, 0.04, abs(vWPos.y - uReflY));
          vec4 rc = uReflM * vec4(vWPos, 1.0);
          vec3 refl = texture2D(tReflect, rc.xy / rc.w + normal.xy * 0.045).rgb;
          float rl = dot(refl, vec3(0.3, 0.59, 0.11));
          refl = mix(refl, vec3(rl), 0.2) * mix(vec3(1.0), uShallow * 1.25, 0.22);
          float fr = 0.34 + 0.66 * pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 4.0);
          float rk = uReflK * fr * onP * (1.0 - foam) * (0.5 + 0.5 * deepK);
          outgoingLight = mix(outgoingLight, refl, rk);
          diffuseColor.a = mix(diffuseColor.a, 0.97, rk);
        }
        outgoingLight = mix(outgoingLight, vec3(0.95, 0.98, 1.0) * mix(0.3, 1.0, uDay), foam * 0.92);
        outgoingLight += vec3(1.0, 0.95, 0.8) * spark * 1.6 * mix(0.25, 1.0, uDay);
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => (B.low ? 'lake-v3-low' : 'lake-v3');
  B.onUpdate(t => { nm.offset.set(t * 0.012, t * 0.008); });
  let built = false;
  B.onUpdate(() => { if (!built) { built = true; buildMask(B, U); } });
  B.onNight(n => { U.uDay.value = n ? 0 : 1; });
  B.disposers.push(() => { nm.dispose(); blank.dispose(); });
  return mat;
}

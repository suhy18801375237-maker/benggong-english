// 后期（高档才用）：场景先画进一张带深度的 HDR 图（4× 多重采样），再依次做
// AO（半分辨率，从深度重建位置与法线）→ 泛光（软阈值 + 逐级降采样再升采样）→ 景深 / 移轴（四分之一分辨率模糊图按深度和屏幕高度混入）
// → ACES 色调映射 → 调色（饱和、对比、暗部偏青、亮部偏暖）→ 暗角 → 抖动，最后一遍画到屏幕上。
// 只用传进来的 THREE（T），不再加载 three 的 addons，保证页面里只有一份 THREE。
// 低档不走这里：直接画到屏幕（渲染器自带 ACES），省掉所有全屏 pass。

const VS = `varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

// 交错梯度噪声：给 AO 采样角度和最后的抖动用
const IGN = `float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }`;

const DEPTH = `uniform vec2 uCam; // near, far
float viewDist(float d) { return (uCam.x * uCam.y) / (uCam.y - (uCam.y - uCam.x) * d); }`;

// AO：12 个螺旋采样，SAO 的距离衰减；法线取左右/上下里深度更接近的一侧，边缘不发黑
const AO_FS = `${IGN}
${DEPTH}
uniform sampler2D tDepth;
uniform vec2 uTex;     // 深度图一个像素的 uv 大小
uniform vec2 uTan;     // tan(半视场角) 的 x、y
uniform float uRadius, uBias, uPower; // 半径（世界单位）、角度偏置、强度
varying vec2 vUv;
vec3 vpos(vec2 uv) {
  float z = viewDist(texture2D(tDepth, uv).x);
  return vec3((uv * 2.0 - 1.0) * uTan * z, -z);
}
void main() {
  float d0 = texture2D(tDepth, vUv).x;
  if (d0 >= 0.99999) { gl_FragColor = vec4(1.0, 1.0, 0.0, 1.0); return; }
  vec3 P = vpos(vUv);
  vec3 px1 = vpos(vUv + vec2(uTex.x, 0.0)), px0 = vpos(vUv - vec2(uTex.x, 0.0));
  vec3 py1 = vpos(vUv + vec2(0.0, uTex.y)), py0 = vpos(vUv - vec2(0.0, uTex.y));
  vec3 dx = abs(px1.z - P.z) < abs(P.z - px0.z) ? px1 - P : P - px0;
  vec3 dy = abs(py1.z - P.z) < abs(P.z - py0.z) ? py1 - P : P - py0;
  vec3 N = normalize(cross(dx, dy));
  float rUv = uRadius / (-P.z * 2.0 * uTan.y);           // 世界半径 → 占屏幕高度的比例
  vec2 rr = vec2(rUv * uTan.y / uTan.x, rUv);
  float a0 = ign(gl_FragCoord.xy) * 6.2831853;
  float occ = 0.0;
  const int NS = 12;
  for (int i = 0; i < NS; i++) {
    float a = (float(i) + 0.5) / float(NS);
    float th = a * 6.2831853 * 3.0 + a0;
    vec3 v = vpos(vUv + vec2(cos(th), sin(th)) * rr * a) - P;
    float len = length(v);
    float w = 1.0 - smoothstep(uRadius * 0.6, uRadius * 1.2, len);
    occ += max(0.0, dot(N, v) / max(len, 1e-4) - uBias) * w;
  }
  occ = clamp(1.0 - occ / float(NS) * uPower, 0.0, 1.0);
  gl_FragColor = vec4(occ, -P.z / uCam.y, 0.0, 1.0);
}`;

// AO 双边模糊（按深度加权，人物边缘不糊到背景上）
const AOBLUR_FS = `uniform sampler2D tSrc;
uniform vec2 uDir;
varying vec2 vUv;
void main() {
  vec4 c0 = texture2D(tSrc, vUv);
  float z0 = c0.g, sum = c0.r, wsum = 1.0;
  for (int i = 1; i <= 3; i++) {
    float fi = float(i), g = exp(-fi * fi / 8.0);
    vec4 a = texture2D(tSrc, vUv + uDir * fi), b = texture2D(tSrc, vUv - uDir * fi);
    float wa = g * max(0.0, 1.0 - abs(a.g - z0) / (z0 * 0.06 + 1e-4));
    float wb = g * max(0.0, 1.0 - abs(b.g - z0) / (z0 * 0.06 + 1e-4));
    sum += a.r * wa + b.r * wb; wsum += wa + wb;
  }
  gl_FragColor = vec4(sum / wsum, z0, 0.0, 1.0);
}`;

// 13 点降采样（抗闪烁）；PREFILTER 时带软阈值，只留亮处做泛光
const DOWN_FS = `uniform sampler2D tSrc;
uniform vec2 uTex;
uniform float uThresh, uKnee;
varying vec2 vUv;
vec3 s(float x, float y) { return texture2D(tSrc, vUv + vec2(x, y) * uTex).rgb; }
void main() {
  vec3 c = s(0.0, 0.0) * 0.125
    + (s(-2.0, 2.0) + s(2.0, 2.0) + s(-2.0, -2.0) + s(2.0, -2.0)) * 0.03125
    + (s(0.0, 2.0) + s(-2.0, 0.0) + s(2.0, 0.0) + s(0.0, -2.0)) * 0.0625
    + (s(-1.0, 1.0) + s(1.0, 1.0) + s(-1.0, -1.0) + s(1.0, -1.0)) * 0.125;
#ifdef PREFILTER
  float br = max(c.r, max(c.g, c.b));
  float rq = clamp(br - uThresh + uKnee, 0.0, 2.0 * uKnee);
  rq = rq * rq / (4.0 * uKnee + 1e-4);
  c *= max(rq, br - uThresh) / max(br, 1e-4);
  c = min(c, vec3(16.0));
#endif
  gl_FragColor = vec4(c, 1.0);
}`;

// 3×3 帐篷升采样，叠加到上一级（加法混合）
const UP_FS = `uniform sampler2D tSrc;
uniform vec2 uTex;
uniform float uScale;
varying vec2 vUv;
vec3 s(float x, float y) { return texture2D(tSrc, vUv + vec2(x, y) * uTex).rgb; }
void main() {
  vec3 c = (s(-1.0, 1.0) + s(1.0, 1.0) + s(-1.0, -1.0) + s(1.0, -1.0)
    + 2.0 * (s(0.0, 1.0) + s(-1.0, 0.0) + s(1.0, 0.0) + s(0.0, -1.0)) + 4.0 * s(0.0, 0.0)) / 16.0;
  gl_FragColor = vec4(c * uScale, 1.0);
}`;

const FINAL_FS = `${IGN}
${DEPTH}
uniform sampler2D tScene, tDepth, tAO, tBloom, tBlur, tBlur2;
uniform vec2 uRes, uBlurTex, uBlurTex2;
uniform float uExposure, uBloom, uAO, uSat, uContrast, uVig, uTime;
uniform vec3 uWarm, uTeal;
uniform vec4 uTilt; // 强度、清晰带中心（屏幕 y）、清晰带半宽、过渡宽
uniform vec4 uDof;  // 强度、对焦距离、清晰深度范围、过渡
varying vec2 vUv;
vec3 rrtOdt(vec3 v) {
  vec3 a = v * (v + 0.0245786) - 0.000090537;
  vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
  return a / b;
}
vec3 aces(vec3 c) { // 与 three 的 ACESFilmicToneMapping 一致，高低两档亮度对得上
  const mat3 IN = mat3(vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777));
  const mat3 OUT = mat3(vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602));
  c = IN * (c / 0.6);
  c = rrtOdt(c);
  return clamp(OUT * c, 0.0, 1.0);
}
vec3 toSRGB(vec3 c) { return mix(pow(c, vec3(1.0 / 2.4)) * 1.055 - 0.055, c * 12.92, vec3(lessThanEqual(c, vec3(0.0031308)))); }
vec3 blurAt(sampler2D tb, vec2 t, vec2 uv) {
  return (texture2D(tb, uv + vec2(-t.x, t.y)).rgb + texture2D(tb, uv + vec2(t.x, t.y)).rgb
    + texture2D(tb, uv + vec2(-t.x, -t.y)).rgb + texture2D(tb, uv + vec2(t.x, -t.y)).rgb
    + 2.0 * (texture2D(tb, uv + vec2(0.0, t.y)).rgb + texture2D(tb, uv + vec2(0.0, -t.y)).rgb
    + texture2D(tb, uv + vec2(t.x, 0.0)).rgb + texture2D(tb, uv + vec2(-t.x, 0.0)).rgb)
    + 4.0 * texture2D(tb, uv).rgb) / 16.0;
}
void main() {
  vec3 col = texture2D(tScene, vUv).rgb;
  float ao = 1.0;
#ifdef USE_AO
  ao = mix(1.0, texture2D(tAO, vUv).r, uAO);
  col *= ao;
#endif
#ifdef USE_BLUR
  float k = uTilt.x * smoothstep(uTilt.z, uTilt.z + uTilt.w, abs(vUv.y - uTilt.y)), far = 0.0;
  if (uDof.x > 0.0) {
    float ad = abs(viewDist(texture2D(tDepth, vUv).x) - uDof.y);
    k = max(k, uDof.x * smoothstep(uDof.z, uDof.z + uDof.w, ad));
    far = smoothstep(uDof.z + uDof.w, uDof.z + uDof.w * 2.0, ad); // well behind the focus: from the level below, softer still
  }
  if (k > 0.003) {
    vec3 b = blurAt(tBlur, uBlurTex, vUv);
    if (far > 0.003) b = mix(b, blurAt(tBlur2, uBlurTex2, vUv), far);
    col = mix(col, b * ao, k);
  }
#endif
#ifdef USE_BLOOM
  col += texture2D(tBloom, vUv).rgb * uBloom;
#endif
  vec3 c = toSRGB(aces(col * uExposure));
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(l), c, uSat);
  c = (c - 0.5) * uContrast + 0.5;
  c += uTeal * (1.0 - smoothstep(0.0, 0.55, l));
  c *= mix(vec3(1.0), uWarm, smoothstep(0.35, 1.0, l));
  vec2 q = (vUv - 0.5) * vec2(uRes.x / uRes.y, 1.0);
  c *= 1.0 - uVig * smoothstep(0.38, 1.05, length(q));
  c += (ign(gl_FragCoord.xy + uTime) - 0.5) / 255.0;
  gl_FragColor = vec4(c, 1.0);
}`;

export function createPost(T, renderer, cfg = {}) {
  const msaa = cfg.msaa ?? 4;
  // 一个盖满屏幕的大三角形
  const tri = new T.BufferGeometry();
  tri.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  tri.setAttribute('uv', new T.BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2));
  const quad = new T.Mesh(tri);
  quad.frustumCulled = false;
  const qScene = new T.Scene();
  qScene.add(quad);
  const qCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const mk = (fs, uniforms, defines = {}, extra = {}) => new T.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms, defines, depthTest: false, depthWrite: false, toneMapped: false, ...extra });

  const color = (o = {}) => ({ type: T.HalfFloatType, format: T.RGBAFormat, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false, stencilBuffer: false, generateMipmaps: false, ...o });
  const depthTex = new T.DepthTexture(1, 1);
  depthTex.type = T.UnsignedIntType;
  depthTex.minFilter = depthTex.magFilter = T.NearestFilter;
  const rtScene = new T.WebGLRenderTarget(1, 1, color({ samples: msaa, depthBuffer: true, depthTexture: depthTex }));
  const rtAO = new T.WebGLRenderTarget(1, 1, color());
  const rtAO2 = new T.WebGLRenderTarget(1, 1, color());
  const rtHalf = new T.WebGLRenderTarget(1, 1, color());
  const rtBlur = new T.WebGLRenderTarget(1, 1, color());
  const rtBlur8 = new T.WebGLRenderTarget(1, 1, color()); // depth of field: one and two more halvings (see render)
  const rtBlur16 = new T.WebGLRenderTarget(1, 1, color());
  const blooms = [0, 1, 2, 3, 4].map(() => new T.WebGLRenderTarget(1, 1, color()));
  const all = [rtScene, rtAO, rtAO2, rtHalf, rtBlur, rtBlur8, rtBlur16, ...blooms];

  const near = cfg.camera ? cfg.camera.near : 0.5, far = cfg.camera ? cfg.camera.far : 400;
  const cam2 = { value: new T.Vector2(near, far) };
  const aoMat = mk(AO_FS, { tDepth: { value: depthTex }, uTex: { value: new T.Vector2() }, uTan: { value: new T.Vector2(1, 1) }, uRadius: { value: 0.6 }, uBias: { value: 0.12 }, uPower: { value: 1.6 }, uCam: cam2 });
  const aoBlur = mk(AOBLUR_FS, { tSrc: { value: null }, uDir: { value: new T.Vector2() } });
  const down = mk(DOWN_FS, { tSrc: { value: null }, uTex: { value: new T.Vector2() }, uThresh: { value: 1 }, uKnee: { value: 0.5 } });
  const downPre = mk(DOWN_FS, { tSrc: { value: null }, uTex: { value: new T.Vector2() }, uThresh: { value: 1 }, uKnee: { value: 0.5 } }, { PREFILTER: '' });
  const up = mk(UP_FS, { tSrc: { value: null }, uTex: { value: new T.Vector2() }, uScale: { value: 1 } }, {}, { blending: T.AdditiveBlending, transparent: true });
  const finU = {
    tScene: { value: rtScene.texture }, tDepth: { value: depthTex }, tAO: { value: rtAO.texture }, tBloom: { value: blooms[0].texture }, tBlur: { value: rtBlur.texture }, tBlur2: { value: rtBlur8.texture },
    uRes: { value: new T.Vector2(1, 1) }, uBlurTex: { value: new T.Vector2() }, uBlurTex2: { value: new T.Vector2() }, uCam: cam2,
    uExposure: { value: 1 }, uBloom: { value: 0.3 }, uAO: { value: 0.7 }, uSat: { value: 1.08 }, uContrast: { value: 1.04 }, uVig: { value: 0.28 }, uTime: { value: 0 },
    uWarm: { value: new T.Color(1, 0.97, 0.92) }, uTeal: { value: new T.Color(0.0, 0.03, 0.05) },
    uTilt: { value: new T.Vector4(0.6, 0.55, 0.3, 0.25) }, uDof: { value: new T.Vector4(0, 10, 1.5, 3) },
  };
  const finals = new Map(); // 按开关组合各编一份（AO / 泛光 / 模糊）
  const finalMat = (ao, bloom, blur) => {
    const k = `${+ao}${+bloom}${+blur}`;
    if (!finals.has(k)) {
      const d = {};
      if (ao) d.USE_AO = '';
      if (bloom) d.USE_BLOOM = '';
      if (blur) d.USE_BLUR = '';
      finals.set(k, mk(FINAL_FS, finU, d));
    }
    return finals.get(k);
  };

  let W = 1, H = 1;
  function setSize(w, h) {
    W = Math.max(1, Math.round(w)); H = Math.max(1, Math.round(h));
    rtScene.setSize(W, H);
    const hw = Math.max(1, W >> 1), hh = Math.max(1, H >> 1);
    rtAO.setSize(hw, hh); rtAO2.setSize(hw, hh); rtHalf.setSize(hw, hh);
    rtBlur.setSize(Math.max(1, W >> 2), Math.max(1, H >> 2));
    rtBlur8.setSize(Math.max(1, W >> 3), Math.max(1, H >> 3));
    rtBlur16.setSize(Math.max(1, W >> 4), Math.max(1, H >> 4));
    blooms.forEach((rt, i) => rt.setSize(Math.max(1, W >> (i + 2)), Math.max(1, H >> (i + 2))));
    finU.uRes.value.set(W, H);
    finU.uBlurTex.value.set(1 / Math.max(1, W >> 2), 1 / Math.max(1, H >> 2));
  }
  function pass(mat, target) {
    quad.material = mat;
    renderer.setRenderTarget(target);
    renderer.render(qScene, qCam);
  }
  const texel = rt => new T.Vector2(1 / rt.width, 1 / rt.height);
  let sceneCalls = 0, sceneTris = 0;

  // P：{ ao, bloom, thresh, exposure, sat, contrast, vig, warm(Color), teal(Color), tilt:[强度,中心,半宽,过渡], dof:[强度,对焦,范围,过渡], time }
  function render(scene, camera, P) {
    const autoClear = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(rtScene);
    renderer.clear(true, true, true);
    renderer.render(scene, camera);
    sceneCalls = renderer.info.render.calls; sceneTris = renderer.info.render.triangles;
    const useAO = P.ao > 0.01, useBloom = P.bloom > 0.005;
    const useBlur = (P.tilt && P.tilt[0] > 0.01) || (P.dof && P.dof[0] > 0.01);
    cam2.value.set(camera.near, camera.far);
    if (useAO) {
      const ty = Math.tan((camera.fov * Math.PI) / 360);
      aoMat.uniforms.uTan.value.set(ty * camera.aspect, ty);
      aoMat.uniforms.uTex.value.set(2 / W, 2 / H);
      if (P.aoRadius) aoMat.uniforms.uRadius.value = P.aoRadius;
      pass(aoMat, rtAO);
      aoBlur.uniforms.tSrc.value = rtAO.texture; aoBlur.uniforms.uDir.value.set(1 / rtAO.width, 0);
      pass(aoBlur, rtAO2);
      aoBlur.uniforms.tSrc.value = rtAO2.texture; aoBlur.uniforms.uDir.value.set(0, 1 / rtAO.height);
      pass(aoBlur, rtAO);
    }
    if (useBloom || useBlur) {
      down.uniforms.tSrc.value = rtScene.texture; down.uniforms.uTex.value.copy(texel(rtScene));
      pass(down, rtHalf);
    }
    if (useBlur) {
      down.uniforms.tSrc.value = rtHalf.texture; down.uniforms.uTex.value.copy(texel(rtHalf));
      pass(down, rtBlur);
    }
    // Depth of field. The blur reaches a few texels of its own texture, so it shrinks as the frame grows: a big frame
    // (a desktop, a tablet) blurs from one level lower, to go as soft as a phone; the far background, well behind the
    // focus, fades into the level below that, softer still, the way a lens melts what is far behind its subject.
    const dof = useBlur && P.dof && P.dof[0] > 0.01, big = Math.min(W, H) >= 1000;
    if (dof) {
      down.uniforms.tSrc.value = rtBlur.texture; down.uniforms.uTex.value.copy(texel(rtBlur)); pass(down, rtBlur8);
      if (big) { down.uniforms.tSrc.value = rtBlur8.texture; down.uniforms.uTex.value.copy(texel(rtBlur8)); pass(down, rtBlur16); }
    }
    const b1 = dof && big ? rtBlur8 : rtBlur, b2 = big ? rtBlur16 : rtBlur8;
    finU.tBlur.value = b1.texture; finU.uBlurTex.value.copy(texel(b1));
    finU.tBlur2.value = b2.texture; finU.uBlurTex2.value.copy(texel(b2));
    if (useBloom) {
      downPre.uniforms.tSrc.value = rtHalf.texture; downPre.uniforms.uTex.value.copy(texel(rtHalf));
      downPre.uniforms.uThresh.value = P.thresh ?? 1.0;
      downPre.uniforms.uKnee.value = (P.thresh ?? 1.0) * 0.5;
      pass(downPre, blooms[0]);
      for (let i = 1; i < blooms.length; i++) {
        down.uniforms.tSrc.value = blooms[i - 1].texture; down.uniforms.uTex.value.copy(texel(blooms[i - 1]));
        pass(down, blooms[i]);
      }
      for (let i = blooms.length - 1; i > 0; i--) {
        up.uniforms.tSrc.value = blooms[i].texture; up.uniforms.uTex.value.copy(texel(blooms[i]));
        up.uniforms.uScale.value = 1;
        pass(up, blooms[i - 1]);
      }
    }
    finU.uExposure.value = P.exposure ?? 1;
    finU.uBloom.value = P.bloom || 0;
    finU.uAO.value = P.ao || 0;
    finU.uSat.value = P.sat ?? 1.08;
    finU.uContrast.value = P.contrast ?? 1.04;
    finU.uVig.value = P.vig ?? 0.28;
    finU.uTime.value = (P.time || 0) % 64;
    if (P.warm) finU.uWarm.value.copy(P.warm);
    if (P.teal) finU.uTeal.value.copy(P.teal);
    if (P.tilt) finU.uTilt.value.set(...P.tilt);
    finU.uDof.value.set(...(P.dof || [0, 10, 1.5, 3]));
    pass(finalMat(useAO, useBloom, useBlur), null);
    renderer.autoClear = autoClear;
  }
  function dispose() {
    for (const rt of all) rt.dispose();
    depthTex.dispose();
    tri.dispose();
    for (const m of [aoMat, aoBlur, down, downPre, up, ...finals.values()]) m.dispose();
  }
  return { setSize, render, dispose, stats: () => ({ sceneCalls, sceneTris }) };
}

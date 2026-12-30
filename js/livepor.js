// 活立绘：对话框里的 AI 立绘在 WebGL2 里动起来——呼吸、轻轻晃头、随机眨眼、说话时张嘴。
// 做法同 Live2D 的思路（网格形变），只是不用手工绑：脸、眼睛、嘴的位置由 tools/gen/face_parts.py 自动找好，
// 记在 portraits_data.js（face、eyes、mouth、skin）。同一时间只有一张对话立绘，所以全游戏共用一个画布。
// 不支持 WebGL2、用户选了“减少动态”、或画布出错时，保持原来的静态图。
import { POR } from './portraits_data.js';

const MARGIN = 0.04; // 画布四周留白（相对立绘高），晃头时头饰不被裁掉
const GX = 24, GY = 40; // 网格
let gl = null, cv = null, prog = null, vao = null, nIdx = 0, U = {}, failed = false;
const texCache = new Map();
let cur = null, raf = 0;
// 本机调试：把眨眼、张嘴、晃头定格（>= 0 时生效），截图检查用
export const LIVE_DBG = { blink: -1, talk: -1, tilt: null, exk: -1 };

const VS = `#version 300 es
in vec2 a_uv;
uniform float u_ar, u_m, u_tilt, u_breath, u_sway;
uniform vec3 u_face;
out vec2 v_uv;
void main() {
  v_uv = a_uv;
  vec2 p = vec2(a_uv.x * u_ar, a_uv.y);
  float fr = u_face.z;
  vec2 piv = vec2(u_face.x * u_ar, u_face.y + fr * 0.95);
  float wH = 1.0 - smoothstep(piv.y - 0.35 * fr, piv.y + 0.3 * fr, p.y);
  float a = u_tilt * wH, c = cos(a), s = sin(a);
  vec2 d = p - piv;
  p = piv + vec2(c * d.x - s * d.y, s * d.x + c * d.y);
  float wB = smoothstep(piv.y, piv.y + 0.5 * fr, p.y) * (1.0 - smoothstep(piv.y + 1.5 * fr, piv.y + 3.2 * fr, p.y));
  p.x = piv.x + (p.x - piv.x) * (1.0 + 0.011 * u_breath * wB);
  p.y = 1.0 - (1.0 - p.y) * (1.0 + 0.005 * u_breath);
  p.x += u_sway * (1.0 - p.y);
  vec2 q = p + vec2(u_m);
  gl_Position = vec4(q.x / (u_ar + 2.0 * u_m) * 2.0 - 1.0, 1.0 - q.y / (1.0 + 2.0 * u_m) * 2.0, 0.0, 1.0);
}`;
const FS = `#version 300 es
precision highp float;
uniform sampler2D u_tex;
uniform vec4 u_eL, u_eR, u_mo;
uniform float u_blink, u_talk, u_ar, u_fr, u_parts, u_exk;
uniform int u_mode; // 表情：0 平常 1 开心 2 吃惊 3 难过 4 担心 5 生气 6 冷脸 7 得意
uniform vec3 u_skin;
in vec2 v_uv;
out vec4 o;
const vec3 LASH = vec3(0.21, 0.12, 0.1);
float lum(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
// 眼皮的颜色：取眼睛正上方、正下方的皮肤按高低过渡（取到眉毛、睫毛这种深色就退回平均肤色）
vec3 lidSkin(vec2 uv, vec4 e, vec2 d, float r) {
  vec4 ta = texture(u_tex, vec2(uv.x, e.y - e.w * 1.4)), tb = texture(u_tex, vec2(uv.x, e.y + e.w * 1.6));
  vec3 up = ta.rgb / max(ta.a, 0.01), dn = tb.rgb / max(tb.a, 0.01);
  float ls = lum(u_skin);
  up = mix(up, u_skin, smoothstep(0.04, 0.14, ls - lum(up)));
  dn = mix(dn, u_skin, smoothstep(0.04, 0.14, ls - lum(dn)));
  return mix(mix(up, dn, smoothstep(-0.9, 0.9, d.y)), u_skin, 0.15) * (0.975 + 0.025 * (1.0 - r));
}
// 眼皮：眨眼 u_blink（0 睁 1 闭）叠在表情压下来的眼皮上；slant 内眼角抬高(+)/压低(-)；side 画面左边那只眼 +1、右边 -1
vec3 eyeLid(vec3 col, vec2 uv, vec4 e, float side) {
  vec2 d = (uv - e.xy) / (e.zw * vec2(1.26, 1.34));
  float r = length(d);
  if (r > 1.0) return col;
  if (u_mode == 1 && u_exk > 0.01) { // 开心：眼睛笑成弯弯的 ^^
    col = mix(col, lidSkin(uv, e, d, r), smoothstep(1.0, 0.8, r) * u_exk);
    float ay = 0.32 - 0.78 * (1.0 - d.x * d.x);
    float ln = (1.0 - smoothstep(0.07, 0.15, abs(d.y - ay))) * smoothstep(0.95, 0.7, abs(d.x));
    return mix(col, LASH, ln * u_exk);
  }
  float lid = 0.0, slant = 0.0;
  if (u_mode == 3) { lid = 0.3; slant = 0.38; }
  else if (u_mode == 4) { lid = 0.2; slant = 0.3; }
  else if (u_mode == 5) { lid = 0.3; slant = -0.5; }
  else if (u_mode == 6) { lid = 0.24; }
  else if (u_mode == 7) { lid = 0.36; slant = -0.12; }
  lid *= u_exk; slant *= u_exk;
  float b = max(u_blink, lid);
  if (b < 0.002) return col;
  float edge = mix(-1.12, 0.5, b) + 0.24 * u_blink * (1.0 - d.x * d.x) - slant * d.x * side * (1.0 - u_blink);
  float cover = smoothstep(edge + 0.06, edge - 0.06, d.y) * smoothstep(1.0, 0.8, r);
  col = mix(col, lidSkin(uv, e, d, r), cover);
  float lw = mix(0.09, 0.15, b);
  float line = (1.0 - smoothstep(lw * 0.45, lw, abs(d.y - edge))) * smoothstep(1.0, 0.78, abs(d.x)) * smoothstep(0.08, 0.3, b);
  return mix(col, LASH, line);
}
// 吃惊：眼睛里的内容放大一点
vec2 bulge(vec2 uv, vec4 e, float k) {
  vec2 d = (uv - e.xy) / (e.zw * vec2(1.15, 1.2));
  float w = smoothstep(1.0, 0.45, length(d));
  return e.xy + (uv - e.xy) / (1.0 + k * w);
}
// 嘴形：先用上下的皮肤把原来的嘴（多半是微笑）盖掉，再画一条向下弯（frown=1）或一字（frown=0）的抿嘴
vec3 mouthShape(vec3 col, vec2 uv, float frown) {
  vec2 p = vec2(uv.x * u_ar, uv.y);
  vec2 c = vec2(u_mo.x * u_ar, u_mo.y);
  vec2 cr = vec2(max(u_mo.z * u_ar * 1.45, u_fr * 0.1), max(u_mo.w * 2.8, u_fr * 0.05));
  vec2 d = (p - c) / cr;
  float r = length(d);
  if (r > 1.0) return col;
  vec4 ta = texture(u_tex, vec2(uv.x, u_mo.y - cr.y * 1.3)), tb = texture(u_tex, vec2(uv.x, u_mo.y + cr.y * 1.3));
  vec3 sk = mix(ta.rgb / max(ta.a, 0.01), tb.rgb / max(tb.a, 0.01), smoothstep(-0.9, 0.9, d.y));
  col = mix(col, sk, smoothstep(1.0, 0.7, r) * u_exk);
  float w = max(u_mo.z * u_ar, u_fr * 0.07) * mix(0.72, 0.85, frown);
  float u = (p.x - c.x) / w;
  float y = c.y - frown * u_fr * 0.035 * (1.0 - u * u);
  float th = u_fr * 0.016;
  float ln = (1.0 - smoothstep(th * 0.5, th, abs(p.y - y))) * (1.0 - smoothstep(0.85, 1.05, abs(u)));
  return mix(col, vec3(0.52, 0.24, 0.24), ln * u_exk);
}
vec3 mouthOpen(vec3 col, vec2 uv) {
  vec2 p = vec2(uv.x * u_ar, uv.y);
  vec2 c = vec2(u_mo.x * u_ar, u_mo.y + u_fr * 0.01);
  vec2 rr = vec2(max(u_mo.z * u_ar * 0.9, u_fr * 0.08), max(u_fr * 0.11 * u_talk, 1e-4));
  vec2 d = (p - c) / rr;
  float r = length(d);
  float a = 1.0 - smoothstep(0.8, 1.0, r);
  vec3 inner = mix(vec3(0.4, 0.12, 0.13), vec3(0.82, 0.38, 0.38), smoothstep(0.15, 0.95, d.y));
  inner = mix(inner, vec3(0.28, 0.08, 0.09), smoothstep(0.62, 0.95, r));
  return mix(col, inner, a * smoothstep(0.02, 0.12, u_talk));
}
void main() {
  vec2 uv = v_uv;
  if (u_parts > 0.5 && u_mode == 2 && u_exk > 0.01) { uv = bulge(uv, u_eL, 0.16 * u_exk); uv = bulge(uv, u_eR, 0.16 * u_exk); }
  vec4 t = texture(u_tex, uv);
  if (t.a < 0.003) { o = vec4(0.0); return; }
  vec3 col = t.rgb / t.a;
  if (u_parts > 0.5) {
    col = eyeLid(col, v_uv, u_eL, 1.0);
    col = eyeLid(col, v_uv, u_eR, -1.0);
    if (u_exk > 0.01 && u_mode >= 3 && u_mode <= 6) col = mouthShape(col, v_uv, (u_mode == 3 || u_mode == 5) ? 1.0 : 0.0);
    if (u_talk > 0.001) col = mouthOpen(col, v_uv);
  }
  o = vec4(col * t.a, t.a);
}`;

function init() {
  if (gl) return true;
  if (failed) return false;
  try {
    cv = document.createElement('canvas');
    cv.className = 'plive';
    gl = cv.getContext('webgl2', { premultipliedAlpha: true, alpha: true, antialias: true });
    if (!gl) throw new Error('no webgl2');
    const sh = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    };
    prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    for (const n of ['u_ar', 'u_m', 'u_tilt', 'u_breath', 'u_sway', 'u_face', 'u_tex', 'u_eL', 'u_eR', 'u_mo', 'u_blink', 'u_talk', 'u_fr', 'u_parts', 'u_skin', 'u_mode', 'u_exk']) U[n] = gl.getUniformLocation(prog, n);
    const uv = [], idx = [];
    for (let j = 0; j <= GY; j++) for (let i = 0; i <= GX; i++) uv.push(i / GX, j / GY);
    for (let j = 0; j < GY; j++) for (let i = 0; i < GX; i++) {
      const a = j * (GX + 1) + i, b = a + 1, c = a + GX + 1, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    nIdx = idx.length;
    vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const vb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vb);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(uv), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'a_uv');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const ib = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
    cv.addEventListener('webglcontextlost', e => { e.preventDefault(); stopLive(); failed = true; gl = null; });
    addEventListener('resize', () => cur && layout(cur));
    return true;
  } catch (err) {
    console.warn('活立绘用不了，保持静态图', err);
    failed = true;
    gl = null;
    return false;
  }
}

function texFor(src) {
  if (!texCache.has(src)) {
    texCache.set(src, new Promise((res, rej) => {
      const im = new Image();
      im.decoding = 'async';
      im.onload = () => {
        if (!gl) return rej(new Error('no gl'));
        const t = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        res(t);
      };
      im.onerror = rej;
      im.src = src;
    }));
  }
  return texCache.get(src);
}

// 画布摆在原图的位置上（四周多留 MARGIN），大小跟着窗口变
function layout(c) {
  const img = c.img, H = img.offsetHeight;
  if (!H) return;
  const W = H * c.ar, m = MARGIN * H;
  Object.assign(cv.style, { left: `${img.offsetLeft - m}px`, top: `${img.offsetTop - m}px`, width: `${W + 2 * m}px`, height: `${H + 2 * m}px` });
  const dpr = Math.min(2, devicePixelRatio || 1);
  cv.width = Math.round((W + 2 * m) * dpr);
  cv.height = Math.round((H + 2 * m) * dpr);
}

function stopLive() {
  if (raf) cancelAnimationFrame(raf);
  raf = 0;
  if (cur && cur.span) cur.span.classList.remove('live');
  if (cv && cv.parentNode) cv.remove();
  cur = null;
}

// span：portrait() 生成的 .pimg（带 data-k）
export function livePor(span) {
  if (!span || failed || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const k = span.dataset.k, p = POR[k];
  if (!p || !p.face || !init()) return;
  const img = span.querySelector('img.pex') || span.querySelector('img');
  if (!img) return;
  const src = img.getAttribute('src');
  const keep = cur && cur.k === k ? cur : null; // 同一人接着说：呼吸、眨眼的节奏接上，不重来
  // bust renders (portraits3d_data.js) carry whole blink / talk frames instead of eye and mouth positions
  const frames = !span.classList.contains('has-ex');
  const opt = s2 => (frames && s2 ? texFor(s2).catch(() => null) : null);
  Promise.all([texFor(src), opt(p.blink), opt(p.talk)]).then(([tex, tb, tt]) => {
    if (!span.isConnected || failed) return;
    if (cur && cur.span !== span) cur.span.classList.remove('live');
    const now = performance.now();
    const ex = (/\bex-(\w+)/.exec(span.className) || [])[1];
    cur = {
      k, p, span, img, tex, tb, tt, ar: p.w / p.h, dlg: span.closest('.k-dlg'),
      mode: span.classList.contains('has-ex') ? 0 : MODE[ex] || 0, ex0: now, // 有 AI 表情图就不用画的表情
      t0: keep ? keep.t0 : now - Math.random() * 4000, blinkAt: keep ? keep.blinkAt : now + 900 + Math.random() * 2500, blinkT: -1, dbl: false, talk: 0,
    };
    span.insertBefore(cv, span.querySelector('.pmark'));
    layout(cur);
    span.classList.add('live');
    if (!raf) raf = requestAnimationFrame(frame);
  }, () => {});
}

const MODE = { happy: 1, surprised: 2, sad: 3, worried: 4, angry: 5, stern: 6, smug: 7 };
// 表情的力度随时间：开心的 ^^ 只亮约 1.6 秒再睁眼；吃惊先睁大、张嘴，1 秒后收一点；其余渐入后保持
function exEnvelope(mode, s) {
  const up = (a, d) => Math.min(1, Math.max(0, (s - a) / d));
  if (mode === 1) return up(0, 0.15) * (1 - up(1.6, 0.4));
  if (mode === 2) return up(0, 0.1) * (1 - 0.65 * up(1.0, 0.5));
  return up(0, 0.25);
}
const TAU = Math.PI * 2;
let last = 0;
function frame(now) {
  raf = 0;
  const c = cur;
  if (!c || !cv.isConnected || !c.span.isConnected) { stopLive(); return; }
  if (!cv.width) layout(c);
  const dt = Math.min(0.1, (now - (last || now)) / 1000);
  last = now;
  const t = (now - c.t0) / 1000;
  // 眨眼：每 2–5.5 秒一次，偶尔连眨两下；一次约 170 毫秒
  let blink = 0;
  if (c.blinkT < 0 && now >= c.blinkAt) { c.blinkT = now; c.dbl = Math.random() < 0.18; }
  if (c.blinkT >= 0) {
    const e = now - c.blinkT;
    blink = e < 70 ? e / 70 : e < 100 ? 1 : e < 175 ? 1 - (e - 100) / 75 : 0;
    blink = blink * blink * (3 - 2 * blink);
    if (e >= 175) {
      c.blinkT = -1;
      c.blinkAt = c.dbl ? now + 140 : now + 2000 + Math.random() * 3500;
      c.dbl = false;
    }
  }
  // 说话：对话框还在逐字显现时嘴一张一合，带一点点点头
  const talking = c.dlg && c.dlg.classList.contains('typing');
  const syl = Math.max(0, Math.sin(t * TAU * 5.6 + 1.6 * Math.sin(t * 2.3))) * (0.7 + 0.3 * Math.sin(t * 1.7));
  c.talk += ((talking ? syl : 0) - c.talk) * Math.min(1, dt * 22);
  const tilt = (1.3 * Math.sin(t * TAU / 4.4) + 0.45 * Math.sin(t * TAU / 2.15 + 1)) * Math.PI / 180 + c.talk * 0.012;
  const breath = Math.sin(t * TAU / 3.7);
  const sway = 0.0035 * Math.sin(t * TAU / 6.3 + 0.5);
  if (LIVE_DBG.blink >= 0) blink = LIVE_DBG.blink;
  const exk = LIVE_DBG.exk >= 0 ? LIVE_DBG.exk : exEnvelope(c.mode, (now - c.ex0) / 1000);
  if (c.mode === 1 && exk > 0.5) blink = 0; // 笑眯眼的时候不眨眼
  let talkNow = LIVE_DBG.talk >= 0 ? LIVE_DBG.talk : c.talk;
  if (c.mode === 2) talkNow = Math.max(talkNow, 0.6 * exk); // 吃惊：嘴张成 o
  const p = c.p, has = p.eyes && p.mouth ? 1 : 0;
  gl.viewport(0, 0, cv.width, cv.height);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.useProgram(prog);
  gl.bindVertexArray(vao);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, c.tb && blink > 0.5 ? c.tb : c.tt && talkNow > 0.32 ? c.tt : c.tex);
  gl.uniform1i(U.u_tex, 0);
  gl.uniform1f(U.u_ar, c.ar);
  gl.uniform1f(U.u_m, MARGIN);
  gl.uniform1f(U.u_tilt, LIVE_DBG.tilt ?? tilt);
  gl.uniform1f(U.u_breath, breath);
  gl.uniform1f(U.u_sway, sway);
  gl.uniform3f(U.u_face, p.face[0], p.face[1], p.face[2]);
  gl.uniform1f(U.u_fr, p.face[2]);
  gl.uniform1f(U.u_parts, has);
  if (has) {
    gl.uniform4f(U.u_eL, ...p.eyes[0]);
    gl.uniform4f(U.u_eR, ...p.eyes[1]);
    gl.uniform4f(U.u_mo, ...p.mouth);
    const s = p.skin || '#f3d2c2';
    gl.uniform3f(U.u_skin, parseInt(s.slice(1, 3), 16) / 255, parseInt(s.slice(3, 5), 16) / 255, parseInt(s.slice(5, 7), 16) / 255);
  }
  gl.uniform1f(U.u_blink, blink);
  gl.uniform1f(U.u_talk, talkNow);
  gl.uniform1i(U.u_mode, has ? c.mode : 0);
  gl.uniform1f(U.u_exk, exk);
  gl.drawElements(gl.TRIANGLES, nIdx, gl.UNSIGNED_SHORT, 0);
  raf = requestAnimationFrame(frame);
}

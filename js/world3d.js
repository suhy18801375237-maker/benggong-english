// 宫城大地图（新版渲染）：Q 版人物 × 精致的「微缩模型」宫城，浮在云海上。点地面寻路走动，点人物说话；NPC 头顶有任务标记。
// 地图由 scenery.js 搭（loadMap 换图）；这里管渲染（PBR 材质、环境反射、柔和阴影、分档后期）、人物、镜头、寻路和对决台演出。
// 另有一座「对决台」：进战斗时宫城隐去，镜头切到对决台，双方 Q 版小人隔台相对。
// 只管画面与操作，剧情、战斗规则都在别处。
import { MAPS, spotXZ } from './maps.js';
import { createKoi } from './koi.js';
import { createBirds } from './birds.js';
import { createCats } from './cats.js';
import { createButterflies } from './butterflies.js';
import { createWaterLife } from './waterlife.js';
import { createMirror } from './puddles.js';

// three.js r187 随游戏打包在 vendor/three（国内打不开 jsDelivr）；index.html 的 importmap 把 'three' 指过去
const THREE_URL = 'three';
let THREE = null;
export function loadThree() {
  if (!THREE) THREE = import(THREE_URL).then(m => (THREE = m));
  return Promise.resolve(THREE);
}
// opts：onGround、onEnt、onUnit、reduceMotion、calm（同旧版），另可选 map（默认 hougong）、night、quality（'high'|'low'|'auto'）
export async function createWorld(el, opts = {}) {
  const T = await Promise.race([loadThree(), new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 25000))]);
  const probe = document.createElement('canvas');
  if (!(probe.getContext('webgl2') || probe.getContext('webgl'))) throw new Error('no-webgl');
  const w = world3d(T, el, opts);
  await w.loadMap(opts.map || 'hougong', { night: !!opts.night });
  return w;
}

const C = { gold: '#e9b43c', goldD: '#c58a1e', wood: '#6e4330', skin: '#fcd3bc', hair: '#1f1a24', red: '#b3342b' };
// 后宫的地名牌（旧坐标，第一章剧本用）；别的图可由 scenery 返回 places
export const PLACES = {
  home: { n: '储秀宫', x: 9, z: 6.6, y: 2.3, door: [9, 4.4] },
  school: { n: '习英斋', x: -9, z: 6.6, y: 2.3, door: [-9, 4.4] },
  hall: { n: '养心殿', x: 0, z: -8, y: 3.6, door: [0, -5.2] },
  phoenix: { n: '凤仪宫', x: 9.5, z: -8, y: 2.5, door: [9.5, -5.6] },
  kitchen: { n: '御膳房', x: 13.2, z: -1.5, y: 2.0, door: [11.4, -1.5] },
  street: { n: '长街', x: -4, z: 2.3, y: 1.4, door: [-4, 2.3] },
  garden: { n: '御花园', x: -9.5, z: -5.2, y: 1.6, door: [-6.5, -4.2] },
  pond: { n: '荷花池', x: -9.5, z: -7.8, y: 0.8, door: [-7.6, -5.4], hide: true },
};
export const POND = { x: -9.5, z: -7.8, a: 2.7, b: 1.9 };
const ease = {
  inOut: t => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2),
  out: t => 1 - (1 - t) ** 3,
  back: t => { const c1 = 1.9, c3 = c1 + 1; return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2; },
  lin: t => t,
  bounce: t => { const n = 7.5625, d = 2.75; if (t < 1 / d) return n * t * t; if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75; if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375; return n * (t -= 2.625 / d) * t + 0.984375; },
};

// 光照预设（maps.js 的 light 字段）。sun：[颜色, 强度, 指向太阳的方向]；hemi：[天, 地, 强度]；sky：[天顶, 地平线, 云海]；
// fog：[颜色, 近, 远]；exp 曝光；sat/warm/teal 调色（饱和、亮部暖色、暗部青色）；season 决定飘的是花瓣、落叶还是雪
const LIGHTS = {
  spring_morning: { sun: ['#ffe4c2', 2.9, [0.62, 0.55, 0.56]], hemi: ['#e6efff', '#c9a98a', 0.55], sky: ['#8cc0ee', '#fbe7d6', '#f6dccd'], fog: ['#f4e4d8', 44, 125], exp: 1.02, sat: 1.08, warm: '#fff1de', teal: '#0d2a33', season: 'spring' },
  spring_day: { sun: ['#ffe2bc', 3.1, [0.5, 0.74, 0.45]], hemi: ['#edf4ff', '#c9a98a', 0.58], sky: ['#74b2ec', '#f6ecdf', '#efe0d4'], fog: ['#efe6dc', 46, 128], exp: 1.0, sat: 1.08, warm: '#fff2e0', teal: '#0c2a33', season: 'spring' },
  summer_noon: { sun: ['#fff3dc', 3.4, [0.32, 0.88, 0.35]], hemi: ['#e8f3ff', '#c4a585', 0.62], sky: ['#5ba3ea', '#e8f1f4', '#e4ebea'], fog: ['#e6eef0', 48, 132], exp: 0.98, sat: 1.1, warm: '#fff6e6', teal: '#08303a', season: 'summer' },
  summer_overcast: { sun: ['#e9eef2', 1.4, [0.25, 0.9, 0.35]], hemi: ['#dfe6ec', '#a99c8c', 1.05], sky: ['#a7b6c2', '#dfe3e3', '#d8dad6'], fog: ['#d9dedf', 32, 105], exp: 1.06, sat: 0.96, warm: '#fbf6ef', teal: '#0a2430', season: 'summer' },
  autumn_day: { sun: ['#ffd9a6', 3.0, [0.55, 0.7, 0.46]], hemi: ['#eef1f8', '#c9a17a', 0.56], sky: ['#7eade0', '#f6e3c8', '#efdcc6'], fog: ['#efe0cc', 45, 128], exp: 1.0, sat: 1.1, warm: '#fff0da', teal: '#0d2830', season: 'autumn' },
  spring_after_rain: { sun: ['#fff1de', 2.2, [0.45, 0.72, 0.5]], hemi: ['#e3eef2', '#a9a08f', 0.78], sky: ['#9ac5df', '#eef2ec', '#e2e8e2'], fog: ['#e4ebe6', 36, 115], exp: 1.03, sat: 1.04, warm: '#fbf5ea', teal: '#0a2a30', season: 'rain' },
  autumn_dusk: { sun: ['#ff9d5e', 2.6, [-0.72, 0.36, 0.5]], hemi: ['#b9b6d8', '#c08a6a', 0.6], sky: ['#55689c', '#f4b27e', '#eaa080'], fog: ['#e8b493', 38, 118], exp: 1.05, sat: 1.12, warm: '#ffe0c2', teal: '#14203a', season: 'autumn' },
  autumn_morning: { sun: ['#ffd6a0', 2.8, [0.68, 0.48, 0.52]], hemi: ['#e8eefa', '#c49b78', 0.56], sky: ['#92bce6', '#fbe3c6', '#f3dac4'], fog: ['#f2dfca', 46, 130], exp: 1.02, sat: 1.08, warm: '#fff0dc', teal: '#0c2832', season: 'autumn' },
  winter_dusk: { sun: ['#ffb48c', 1.7, [-0.7, 0.3, 0.55]], hemi: ['#a9b4d8', '#8c8a9a', 0.72], sky: ['#3d4c78', '#d5a6a0', '#c8a8ae'], fog: ['#b9a9b8', 30, 100], exp: 1.07, sat: 0.95, warm: '#ffe6d6', teal: '#101c3a', season: 'winter' },
};
// 夜：月光弱、偏蓝，宫灯成为主光源
const NIGHT = { sun: ['#9fb4ff', 0.6, [-0.45, 0.8, 0.4]], hemi: ['#5a6aa8', '#2a2430', 0.34], sky: ['#060b20', '#1c2750', '#2c2950'], fog: ['#151b38', 42, 125], exp: 0.98, sat: 1.02, warm: '#ffe2c0', teal: '#08163a' };

// 人物种类：脸、袍式、鞋、袖、头发、头饰。rk：按位分档穿戴（lady 取 spawn 的 rank；颐贵妃、皇后、太后固定在 6、8、9 档）
const KIND = {
  lady: { face: 'girl', robe: 'qi', shoe: 'pot', sleeve: 'wide', scarf: 1, hair: 'qing', rk: 'rank', pose: 'fold' },
  consort: { face: 'noble', robe: 'qi', shoe: 'pot', sleeve: 'wide', scarf: 1, hair: 'qing', rk: 6, nails: 1, pose: 'fold' },
  queen: { face: 'noble', robe: 'qi', shoe: 'pot', sleeve: 'wide', hair: 'qing', rk: 8, pose: 'fold' },
  dowager: { face: 'dowager', robe: 'qi', shoe: 'pot', sleeve: 'wide', hair: 'qing', hairCol: '#8a8790', rk: 9, muted: 1, pose: 'fold' },
  emperor: { face: 'emperor', robe: 'dragon', shoe: 'boot', sleeve: 'hoof', pi: 1, belt: 1, beads: 'amber', hair: 'queue', head: 'jifu', male: 1, pose: 'back' },
  maid: { face: 'maid', robe: 'plain', shoe: 'flat', sleeve: 'narrow', hair: 'qing', head: 'bun', lvl: 0, pose: 'fold' },
  eunuch: { face: 'man', robe: 'plain', shoe: 'boot', sleeve: 'narrow', hair: 'queue', head: 'skull', whisk: 1, male: 1, pose: 'side' },
  guard: { face: 'man', robe: 'short', shoe: 'boot', sleeve: 'hoof', belt: 1, hair: 'queue', head: 'liang', spear: 1, male: 1, pose: 'spear' },
  elder: { face: 'elder', robe: 'plain', shoe: 'flat', sleeve: 'narrow', hair: 'smooth', hairCol: '#a4a4ab', head: 'nanny', glasses: 1, gcol: '#d9a73e', ggold: 1, gt: 0.0095, gr: 0.058, trim: '#8c6b4b', bangle: '#8fd1b4', pose: 'fold' },
  official: { face: 'man', robe: 'buzi', shoe: 'boot', sleeve: 'hoof', beads: 1, hair: 'queue', head: 'nuan', male: 1, pose: 'side' },
  west_lady: { face: 'west_w', robe: 'gown', shoe: 'west', sleeve: 'puff', hair: 'curls', hairCol: '#9a6a3e', head: 'bonnet', pose: 'fold' },
  west_man: { face: 'west_m', robe: 'coat', shoe: 'west', sleeve: 'coat', hair: 'wig', hairCol: '#e6e2da', head: 'tricorn', male: 1, pose: 'side' },
  west_girl: { face: 'child', robe: 'frock', shoe: 'mary', sleeve: 'puff', hair: 'girl', hairCol: '#efc874', head: 'bow', child: 1, pose: 'side' },
  dummy: { face: 'dummy' },
  ghost: { face: 'ghost' },
};
// 主角位分档（对齐 design/notes-artP.md「主角位分档」）：头饰、袍面纹样、镶边、披领、领约、朝珠
// head：bun 小两把头 / lachi 大拉翅 / dianzi 鎏金钿子；tas：大拉翅左右各几串流苏；crest：7、8 档大拉翅正中换成金凤冠饰（对齐立绘）
const LADY = [
  { head: 'bun', lvl: 0, mask: 'plain', trim: '#f3efe6' },
  { head: 'bun', lvl: 1, mask: 'qi' },
  { head: 'lachi', lvl: 2, mask: 'qi', bs: 0.86, tas: [1, 0] }, // the portraits show a small satin board from rank 2
  { head: 'lachi', lvl: 3, mask: 'qi', bs: 0.9, tas: [1, 0] },
  { head: 'lachi', lvl: 4, mask: 'rich', tas: [1, 0] },
  { head: 'lachi', lvl: 5, mask: 'rich', tas: [2, 0] },
  { head: 'lachi', lvl: 6, mask: 'rich', tas: [2, 1], trim: '#2f4f7a', ear3: 1 },
  { head: 'lachi', lvl: 7, mask: 'phoenix', yue: 1, crest: 1, tas: [0, 0] },
  { head: 'lachi', lvl: 8, mask: 'phoenix', pi: '#2f4f7a', yue: 1, crest: 2, tas: [0, 0] },
  { head: 'lachi', lvl: 9, mask: 'shou', trim: '#1d1b33', yue: 1, beads: 'pearl', crest: 'dow', tas: [0, 0] }, // as in the dowager's portrait: black board, gold-and-jade crown, pearl clusters
];

function world3d(T, el, opts) {
  const motionOff = () => (opts.reduceMotion ? opts.reduceMotion() : false);
  // 「减弱震屏与闪光」：震屏只留三成、闪白换成淡暖色、不推镜头
  const calm = () => motionOff() || (opts.calm ? opts.calm() : false);
  const isTouch = matchMedia('(pointer: coarse)').matches;

  // ---------- 档位：高（桌面：后期全开、动态人物阴影、宫灯点光）/ 低（手机：直出、静态阴影、无点光） ----------
  function autoQuality() {
    const small = Math.min(screen.width, screen.height) < 700;
    const weak = (navigator.deviceMemory && navigator.deviceMemory <= 4) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4);
    return isTouch || small || weak ? 'low' : 'high';
  }
  let quality = opts.quality === 'high' || opts.quality === 'low' ? opts.quality : autoQuality();

  // ---------- 渲染器 ----------
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
  {
    const gl = renderer.getContext(), dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const gpu = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
    if (/swiftshader|llvmpipe|software|basic render/i.test(gpu) && !opts.quality) quality = 'low';
  }
  const DPR = window.devicePixelRatio || 1;
  const prFor = q => Math.min(DPR, q === 'high' ? 1.6 : 1.5);
  // Phones run the low tier, but most can afford the post chain without its AO pass: grading, vignette, a light bloom and the
  // tilt-shift that gives the diorama look. On when the tier was picked automatically and the GPU can render to half-float
  // targets; the frame-time check below turns it off first if the phone cannot keep up.
  const canPost = () => !!(renderer.capabilities.isWebGL2 && (renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float')));
  let postLite = quality === 'low' && !(opts.quality === 'high' || opts.quality === 'low') && !(navigator.deviceMemory && navigator.deviceMemory <= 2) && canPost();
  {
    const gl = renderer.getContext(), dbg = gl.getExtension('WEBGL_debug_renderer_info');
    if (dbg && /swiftshader|llvmpipe|software|basic render/i.test(String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)))) postLite = false;
  }
  const postOn = () => quality === 'high' || postLite;
  renderer.setPixelRatio(prFor(quality));
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap; // r0.187 起 PCFSoft 已并进 PCF（再写 Soft 会每帧报警告）
  renderer.shadowMap.autoUpdate = false;
  el.append(renderer.domElement);
  renderer.domElement.className = 'w-canvas';
  const labels = document.createElement('div');
  labels.className = 'w-labels';
  el.append(labels);
  // 低档没有后期暗角，用一层 CSS 径向渐变代替（不占 GPU）
  const vignette = document.createElement('div');
  Object.assign(vignette.style, { position: 'absolute', inset: '0', pointerEvents: 'none', background: 'radial-gradient(ellipse at 50% 46%, rgba(0,0,0,0) 58%, rgba(30,14,10,0.28) 100%)' });
  el.insertBefore(vignette, labels);
  vignette.style.display = postOn() ? 'none' : '';
  let post = null, postLoading = null;
  // 后期管线按需加载；像素比高时 2 倍多重采样就够，省一半带宽
  function ensurePost() {
    if (post || postLoading) return;
    postLoading = import('./post.js').then(m => { postLoading = null; if (!postOn() || post) return; post = m.createPost(T, renderer, { msaa: renderer.getPixelRatio() >= 1.5 ? 2 : 4, camera }); resize(); }).catch(err => { console.warn('post.js 加载失败，改用直出', err); });
  }
  function dropPost() { if (post) { try { post.dispose(); } catch { /* 已释放 */ } post = null; } }

  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(40, 1, 0.5, 260);
  const hemi = new T.HemisphereLight('#edf4ff', '#c9a98a', 0.5);
  const sun = new T.DirectionalLight('#ffe2bc', 3);
  sun.castShadow = true;
  const shadowSize = q => (q === 'high' ? 2048 : 1024);
  sun.shadow.mapSize.set(shadowSize(quality), shadowSize(quality));
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  sun.shadow.radius = 4;
  const fill = new T.DirectionalLight('#ffd6e0', 0.35); // 背光侧的一点暖粉补光，人物暗面不死黑
  scene.add(hemi, sun, sun.target, fill);
  let shadowDirty = true, sunDir = new T.Vector3(0.5, 0.74, 0.45).normalize();
  const shadowBox = { cx: 0, cz: 0, hx: 16, hz: 13, hy: 7 };
  // 阴影相机按地图范围收紧：把台面八个角换到光源空间，取最小包围
  function fitShadow() {
    const { cx, cz, hx, hz, hy } = shadowBox;
    sun.target.position.set(cx, 0, cz);
    sun.position.set(cx + sunDir.x * 40, sunDir.y * 40, cz + sunDir.z * 40);
    sun.updateMatrixWorld(); sun.target.updateMatrixWorld();
    const m = new T.Matrix4().lookAt(sun.position, sun.target.position, new T.Vector3(0, 1, 0)).setPosition(sun.position).invert();
    const v = new T.Vector3();
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (const sx of [-1, 1]) for (const sy of [-1.5, 1]) for (const sz of [-1, 1]) {
      v.set(cx + sx * hx, sy > 0 ? hy : -1.5, cz + sz * hz).applyMatrix4(m);
      x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); z0 = Math.min(z0, v.z); z1 = Math.max(z1, v.z);
    }
    Object.assign(sun.shadow.camera, { left: x0, right: x1, bottom: y0, top: y1, near: Math.max(0.5, -z1 - 1), far: -z0 + 1 });
    sun.shadow.camera.updateProjectionMatrix();
    shadowDirty = true;
  }

  // ---------- 天空：渐变穹顶（白天有日晕，夜里有星） ----------
  const SKY_VS = `varying vec3 vDir;
void main() { vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`;
  const SKY_FS = `uniform vec3 top, hor, bot, sunDir, sunCol;
uniform float nightK, time, stars;
varying vec3 vDir;
float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  vec3 c = h > 0.0 ? mix(hor, top, pow(clamp(h, 0.0, 1.0), 0.55)) : mix(hor, bot, smoothstep(0.0, -0.22, h));
  float sd = max(dot(d, sunDir), 0.0);
  c += sunCol * (pow(sd, 6.0) * 0.22 + pow(sd, 48.0) * 0.35 + pow(sd, 900.0) * 3.0);
  if (stars > 0.5 && nightK > 0.01 && h > 0.04) {
    vec3 g = floor(d * 180.0);
    float s = hash(g);
    c += vec3(step(0.9965, s)) * (0.55 + 0.45 * sin(time * 2.3 + s * 60.0)) * nightK * smoothstep(0.04, 0.3, h) * 1.4;
  }
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
  const skyU = () => ({ top: { value: new T.Color() }, hor: { value: new T.Color() }, bot: { value: new T.Color() }, sunDir: { value: new T.Vector3(0, 1, 0) }, sunCol: { value: new T.Color() }, nightK: { value: 0 }, time: { value: 0 }, stars: { value: 1 } });
  const skyMat = new T.ShaderMaterial({ uniforms: skyU(), vertexShader: SKY_VS, fragmentShader: SKY_FS, side: T.BackSide, depthWrite: false, fog: false });
  const sky = new T.Mesh(new T.SphereGeometry(200, 32, 16), skyMat);
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  scene.add(sky);
  // 环境反射：同一套天空（不带星）加一块暖色地面，做成 PMREM，琉璃瓦、漆面、金饰、铜器才有反光
  const pmrem = new T.PMREMGenerator(renderer);
  const envU = skyU();
  envU.stars.value = 0;
  const envScene = new T.Scene();
  envScene.add(new T.Mesh(new T.SphereGeometry(10, 32, 16), new T.ShaderMaterial({ uniforms: envU, vertexShader: SKY_VS, fragmentShader: SKY_FS, side: T.BackSide, depthWrite: false })));
  let envDay = null, envNight = null;
  function makeEnv(sk, sunC, sunD, ground) {
    envU.top.value.copy(sk[0]); envU.hor.value.copy(sk[1]); envU.bot.value.copy(ground);
    envU.sunCol.value.copy(sunC); envU.sunDir.value.copy(sunD);
    return pmrem.fromScene(envScene, 0.03);
  }

  // ---------- 云海：脚下一整片会慢慢流动的云，外加环绕台面的云团 ----------
  const SEA_FS = `uniform vec3 cLo, cHi, cFar, sunCol;
uniform float time, nightK;
varying vec3 vW;
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * n2(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }
void main() {
  vec2 p = vW.xz * 0.045;
  float n = fbm(p + vec2(time * 0.012, time * 0.006)), m = fbm(p * 2.2 - vec2(time * 0.02, 0.0));
  float k = smoothstep(0.32, 0.78, n * 0.75 + m * 0.35);
  vec3 c = mix(cLo, cHi, k) + sunCol * pow(k, 3.0) * 0.12 * (1.0 - nightK);
  float dist = length(vW.xz);
  c = mix(c, cFar, smoothstep(40.0, 170.0, dist));
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
  const seaU = { cLo: { value: new T.Color() }, cHi: { value: new T.Color() }, cFar: { value: new T.Color() }, sunCol: { value: new T.Color() }, time: { value: 0 }, nightK: { value: 0 } };
  const sea = new T.Mesh(new T.PlaneGeometry(420, 420).rotateX(-Math.PI / 2), new T.ShaderMaterial({ uniforms: seaU, fog: false,
    vertexShader: 'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: SEA_FS }));
  sea.position.y = -5.2;
  sea.renderOrder = -9;
  scene.add(sea);
  const puffMat = new T.MeshStandardMaterial({ color: '#fff8f2', roughness: 1, metalness: 0, emissive: '#ffe9e0', emissiveIntensity: 0.25 });
  const PUFFS = 46;
  const puffs = new T.InstancedMesh(new T.SphereGeometry(1, 18, 12), puffMat, PUFFS);
  puffs.frustumCulled = false;
  scene.add(puffs);
  function layoutPuffs(b) {
    const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, rx = (b.x1 - b.x0) / 2 + 5, rz = (b.z1 - b.z0) / 2 + 5;
    const m = new T.Matrix4(), q = new T.Quaternion(), s = new T.Vector3(), p = new T.Vector3();
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < PUFFS; i++) {
      const a = (i / PUFFS) * Math.PI * 2 + rnd() * 0.2, r = 1 + rnd() * 0.45;
      p.set(cx + Math.sin(a) * rx * r, -3.2 - rnd() * 2.2, cz + Math.cos(a) * rz * r);
      const sc = 1.6 + rnd() * 2.2;
      s.set(sc * (1.2 + rnd() * 0.6), sc * (0.55 + rnd() * 0.25), sc);
      m.compose(p, q.setFromAxisAngle(new T.Vector3(0, 1, 0), rnd() * 3), s);
      puffs.setMatrixAt(i, m);
    }
    puffs.instanceMatrix.needsUpdate = true;
  }

  // ---------- 通用材质（对决台、占位地面、宫灯等自己搭的东西用）：平滑着色 + PBR ----------
  const M = {
    matte: new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0 }),
    stone: new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0 }),
    glaze: new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.36, metalness: 0.02 }),
    gold: new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.92 }),
    lacquer: new T.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.42, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.22 }),
    lamp: new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, emissive: '#ff6a2a', emissiveIntensity: 0.15 }),
  };
  const cylCache = new Map();
  const cyl = (rt, rb, h, seg = 16) => { const k = `${rt}|${rb}|${h}|${seg}`; if (!cylCache.has(k)) cylCache.set(k, new T.CylinderGeometry(rt, rb, h, seg)); return cylCache.get(k); };
  const SPH = new T.SphereGeometry(1, 20, 14);
  // 光晕贴图：宫灯夜里的光晕与地上的光池、对决里的法球
  const haloCv = document.createElement('canvas');
  haloCv.width = haloCv.height = 64;
  { const g = haloCv.getContext('2d'); const gr = g.createRadialGradient(32, 32, 2, 32, 32, 31); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }
  const haloTex = new T.CanvasTexture(haloCv);
  const glowMat = new T.SpriteMaterial({ map: haloTex, color: '#ffb065', transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0, fog: false });
  const poolMat = new T.MeshBasicMaterial({ map: haloTex, color: '#ff9a4a', transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0 });
  glowMat.visible = poolMat.visible = false;
  const poolGeo = new T.PlaneGeometry(1.8, 1.8).rotateX(-Math.PI / 2);
  // 健忘鬼身边绕着飞的三点鬼火、脚下一圈青光（所有鬼共用材质）
  const wispMat = new T.SpriteMaterial({ map: haloTex, color: '#6fc8ff', transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 1, fog: false });
  const ghostPoolMat = new T.MeshBasicMaterial({ map: haloTex, color: '#6fb4ff', transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0.3 });
  function addGlows(parent, list, gy = groundY) {
    for (const g of list) {
      const [x, y, z] = Array.isArray(g) ? g : [g.x, g.y, g.z];
      const s = new T.Sprite(glowMat);
      s.position.set(x, y, z);
      s.scale.setScalar(0.95);
      const p = new T.Mesh(poolGeo, poolMat);
      p.position.set(x, gy(x, z) + 0.03, z);
      parent.add(s, p);
    }
  }

  // ---------- 拼装：许多零件合成一个网格（静态陈设用，顶点色） ----------
  const _q = new T.Quaternion(), _e = new T.Euler(), _v = new T.Vector3(), _s = new T.Vector3();
  function part(arr, geo, color, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) {
    arr.push({ g: geo, c: color, m: new T.Matrix4().compose(_v.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(sx, sy, sz)) });
  }
  function merge(arr) {
    let n = 0;
    const list = arr.map(p => {
      const g = p.g.index ? p.g.toNonIndexed() : p.g.clone();
      g.applyMatrix4(p.m);
      if (!g.attributes.normal) g.computeVertexNormals();
      n += g.attributes.position.count;
      return [g, p.c];
    });
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
    const c = new T.Color();
    let o = 0;
    for (const [g, hex] of list) {
      const cnt = g.attributes.position.count;
      pos.set(g.attributes.position.array, o * 3);
      nor.set(g.attributes.normal.array, o * 3);
      c.set(hex);
      for (let i = 0; i < cnt; i++) { const j = (o + i) * 3; col[j] = c.r; col[j + 1] = c.g; col[j + 2] = c.b; }
      o += cnt;
      g.dispose();
    }
    const out = new T.BufferGeometry();
    out.setAttribute('position', new T.BufferAttribute(pos, 3));
    out.setAttribute('normal', new T.BufferAttribute(nor, 3));
    out.setAttribute('color', new T.BufferAttribute(col, 3));
    out.computeBoundingSphere();
    return out;
  }
  function meshOf(arr, mat, cast = true) {
    const m = new T.Mesh(merge(arr), mat);
    m.castShadow = cast;
    m.receiveShadow = true;
    return m;
  }
  // 宫灯：木杆、铜托、红纱灯笼（夜里发光）、金顶、流苏
  function lantern(mt, gd, lm, x, z, y = 0, glows) {
    part(mt, cyl(0.026, 0.034, 0.62, 10), C.wood, x, y + 0.31, z);
    part(gd, cyl(0.075, 0.055, 0.03, 16), C.goldD, x, y + 0.62, z);
    part(lm, SPH, '#e2442f', x, y + 0.72, z, 0.11, 0.1, 0.11);
    for (const yy of [0.63, 0.81]) part(gd, cyl(0.07, 0.07, 0.018, 16), C.goldD, x, y + yy, z);
    part(gd, new T.ConeGeometry(0.06, 0.05, 16), C.goldD, x, y + 0.845, z);
    part(gd, SPH, C.gold, x, y + 0.88, z, 0.02, 0.024, 0.02);
    part(lm, cyl(0.012, 0.02, 0.09, 8), '#d23a2a', x, y + 0.585, z);
    if (glows) glows.push([x, y + 0.72, z]);
  }

  // ---------- 场景层级 ----------
  const worldRoot = new T.Group();   // 地图 + 人物；进对决时整个隐去
  scene.add(worldRoot);
  const mapRoot = new T.Group();
  worldRoot.add(mapRoot);
  const fxRoot = new T.Group();      // 每张图的涟漪、宫灯光晕等，换图时清空
  worldRoot.add(fxRoot);

  // ---------- 寻路网格（随地图重建，0.5 格） ----------
  const CS = 0.5;
  let GX0 = -15, GZ0 = -12, NX = 60, NZ = 48;
  let blocked = new Uint8Array(NX * NZ);
  let bounds = { x0: -15, x1: 15, z0: -12, z1: 12 };
  let groundY = () => 0; // 地面高度（scenery 可选给 height(x, z)：台基、桥上的人站得上去）
  const cxOf = i => GX0 + (i + 0.5) * CS, czOf = j => GZ0 + (j + 0.5) * CS;
  const ciOf = x => Math.max(0, Math.min(NX - 1, Math.floor((x - GX0) / CS)));
  const cjOf = z => Math.max(0, Math.min(NZ - 1, Math.floor((z - GZ0) / CS)));
  const free = (i, j) => i >= 0 && j >= 0 && i < NX && j < NZ && !blocked[j * NX + i];
  // 一格算「走得通」：格心和周围 8 个点（半径 0.26，人的半个身位）都不被挡。
  // pad：scenery 的 blocked 已经外扩过的余量（hougong 等给 margin 0.28），已含人物半径时只看格心
  function buildGrid(b, isBlocked, pad = 0) {
    bounds = b;
    GX0 = b.x0; GZ0 = b.z0;
    NX = Math.max(2, Math.round((b.x1 - b.x0) / CS)); NZ = Math.max(2, Math.round((b.z1 - b.z0) / CS));
    blocked = new Uint8Array(NX * NZ);
    const r = Math.max(0, 0.26 - pad), d = r * 0.7071;
    const offs = r < 0.01 ? [[0, 0]] : [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r], [d, d], [-d, d], [d, -d], [-d, -d]];
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
      const x = cxOf(i), z = czOf(j);
      if (i === 0 || j === 0 || i === NX - 1 || j === NZ - 1) { blocked[j * NX + i] = 1; continue; }
      for (const [dx, dz] of offs) { let hit = false; try { hit = isBlocked(x + dx, z + dz); } catch { hit = false; } if (hit) { blocked[j * NX + i] = 1; break; } }
    }
  }

  // ---------- Cloud shadows: soft patches drifting across the grounds (sunlight only, world mode, daytime) ----------
  // A tileable fbm made once on the CPU and projected along the sun onto every lit surface (ground, roofs, walls, people).
  // The sun is directional light 0 (shadow casters sort first), so only it is dimmed; the fill and the sky light stay.
  const CLOUD_TILE = 40; // world units per texture tile: patches of about 6 to 12 units, one or two in view at a time
  const cloudTex = (() => {
    const N = 256, out = new Uint8Array(N * N * 4);
    const rnd = (i, j, sd) => { let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(sd, 1442695041)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
    const sm = t => t * t * (3 - 2 * t);
    const val = (x, y, L, sd) => {
      const fx = x * L, fy = y * L, i0 = Math.floor(fx), j0 = Math.floor(fy), tx = sm(fx - i0), ty = sm(fy - j0);
      const g = (i, j) => rnd(((i % L) + L) % L, ((j % L) + L) % L, sd);
      const a = g(i0, j0), b = g(i0 + 1, j0), c = g(i0, j0 + 1), d = g(i0 + 1, j0 + 1);
      return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
    };
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const u = x / N, v = y / N, f = 0.5 * val(u, v, 4, 1) + 0.25 * val(u, v, 8, 2) + 0.15 * val(u, v, 16, 3) + 0.1 * val(u, v, 32, 4);
      const k = (y * N + x) * 4;
      out[k] = out[k + 1] = out[k + 2] = Math.round(Math.max(0, Math.min(1, f)) * 255); out[k + 3] = 255;
    }
    const t = new T.DataTexture(out, N, N, T.RGBAFormat);
    t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
    return t;
  })();
  const CLOUD_U = { uCloudTex: { value: cloudTex }, uCloud: { value: new T.Vector4(0.31, 0.17, 1 / CLOUD_TILE, 0) }, uCloudSun: { value: new T.Vector3() } };
  const CLOUD_GLSL = `uniform sampler2D uCloudTex;
uniform vec4 uCloud;   // xy drift (uv), z uv per world unit, w strength
uniform vec3 uCloudSun; // sun direction xz over its height: slides each point along its sunbeam down to y = 0
float chCloud(vec3 vp) {
  if (uCloud.w <= 0.0) return 1.0;
  vec3 wp = transpose(mat3(viewMatrix)) * (vp - viewMatrix[3].xyz);
  float c = texture2D(uCloudTex, (wp.xz - wp.y * uCloudSun.xz) * uCloud.z + uCloud.xy).r;
  return max(0.0, 1.0 - uCloud.w * smoothstep(0.44, 0.62, c));
}`;
  const LIGHTS_CLOUD = T.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight );\n\t\tif ( UNROLLED_LOOP_INDEX == 0 ) directLight.color *= chCloud( geometryPosition );');
  const cloudOk = LIGHTS_CLOUD !== T.ShaderChunk.lights_fragment_begin;
  function cloudify(sh) {
    if (!cloudOk || !sh.fragmentShader.includes('#include <lights_fragment_begin>')) return;
    Object.assign(sh.uniforms, CLOUD_U);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${CLOUD_GLSL}`).replace('#include <lights_fragment_begin>', LIGHTS_CLOUD);
  }
  const clouded = new WeakSet();
  let cloudN = 0;
  function cloudMat(m) {
    if (!m || clouded.has(m) || !(m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial || m.isMeshToonMaterial)) return;
    clouded.add(m); cloudN++;
    // keep the material's own program key: by default three.js keys a program on the onBeforeCompile source, which this wrapper replaces
    const own = k => Object.prototype.hasOwnProperty.call(m, k);
    const prev = own('onBeforeCompile') ? m.onBeforeCompile : null, prevKey = own('customProgramCacheKey') ? m.customProgramCacheKey : null, prevSrc = prev ? String(prev) : '';
    m.onBeforeCompile = function (sh, r) { if (prev) prev.call(this, sh, r); cloudify(sh); };
    m.customProgramCacheKey = function () { return (prevKey ? prevKey.call(this) : prevSrc) + '|cloud'; };
    m.needsUpdate = true;
  }
  const cloudMap = root => root.traverse(o => { if (o.material) for (const m of Array.isArray(o.material) ? o.material : [o.material]) cloudMat(m); });
  let cloudSky = 1;
  function cloudStep(dt) {
    const u = CLOUD_U.uCloud.value, want = mode === 'world' && !motionOff() ? 0.4 * (1 - nightK) * cloudSky : 0;
    u.w += (want - u.w) * Math.min(1, dt * 1.5);
    if (want === 0 && u.w < 0.003) u.w = 0;
    u.x = (u.x + dt * 0.0058) % 1; u.y = (u.y + dt * 0.0041) % 1; // about 0.37 world units a second
    const sy = Math.max(sunDir.y, 0.3);
    CLOUD_U.uCloudSun.value.set(sunDir.x / sy, 0, sunDir.z / sy);
  }

  // ---------- 遮挡透视：挡在镜头和人物之间的屋檐、廊子、树冠，在人物周围开一扇柔边圆窗 ----------
  // 不再把整座房子打成网点：只在人物（主角、对话对象、镜头附近的人）身后的屏幕圆圈里镂空，圈心全透、圈边 4×4 抖动渐隐；
  // 只挖比人更靠近镜头的那部分（人身后的墙、地面照常画），屋子照样投影。人走进屋里时圆窗放大。
  let fades = [];
  const HOLES = 4;
  const uHole = { value: Array.from({ length: HOLES }, () => new T.Vector4(0, 0, 0, 0)) };
  const DITHER = `uniform float uFade;
uniform vec4 uHole[${HOLES}];
float chBayer2(vec2 a) { a = floor(a); return fract(dot(a, vec2(0.5, a.y * 0.75))); }
float chHole() {
  float m = 0.0;
  for (int i = 0; i < ${HOLES}; i++) {
    vec4 h = uHole[i];
    if (h.z > 0.0 && gl_FragCoord.z < h.w) {
      vec2 d = gl_FragCoord.xy - h.xy;
      d.y *= 0.82;
      // clear window with a fixed few-pixel stippled edge: a rim that grows with the window (30+ px on phones) reads as noise
      float rim = min(h.z * 0.14, 8.0);
      m = max(m, 1.0 - smoothstep(h.z - rim, h.z, length(d)));
    }
  }
  return m;
}`;
  function ditherize(m) {
    if (m.userData.fade) return m.userData.fade;
    const u = { value: 1 }, prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey;
    m.onBeforeCompile = function (sh, r) {
      if (prev) prev.call(this, sh, r);
      sh.uniforms.uFade = u;
      sh.uniforms.uHole = uHole;
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${DITHER}`)
        .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (uFade < 0.995) { float chKeep = 1.0 - chHole() * (1.0 - uFade); if (chBayer2(0.5 * gl_FragCoord.xy) * 0.25 + chBayer2(gl_FragCoord.xy) >= chKeep) discard; }');
    };
    m.customProgramCacheKey = function () { return (prevKey ? prevKey.call(this) : '') + '|hole'; };
    m.needsUpdate = true;
    m.userData.fade = u;
    return u;
  }
  function setFadeables(list) {
    fades = [];
    for (const f of list || []) {
      if (!f || !f.obj) continue;
      const us = [];
      if (f.mats) for (const m of f.mats) us.push(ditherize(m)); // scenery 已给每个 fadeable 独享的材质
      else f.obj.traverse(o => {
        if (!o.material) return;
        const one = m => { const c = m.clone(); us.push(ditherize(c)); return c; };
        o.material = Array.isArray(o.material) ? o.material.map(one) : one(o.material);
      });
      let box = f.box;
      if (!box) { box = new T.Box3().setFromObject(f.obj); }
      // min：圆窗中心留下多少像素（0 = 全透；树冠之类可以留一点影子）
      // boxes: a shared group of separate pieces (the trees) tests each piece; it never widens the window (that is for walking into a house)
      fades.push({ us, box, boxes: f.boxes || null, obj: f.obj, k: 1, min: Math.min(0.3, (f.min ?? 0) * 0.5) });
    }
  }
  const _ray = new T.Ray(), _pt = new T.Vector3(), _hit = new T.Vector3(), _hv = new T.Vector3(), _hb = new T.Vector2();
  // 把一个人投到屏幕上，算圆窗：中心（缓冲区像素）、半径（约等于人在屏幕上的高度）、深度门槛（比人再靠近镜头 0.45）
  function holeFor(h, p, big) {
    const gy = groundY(p.x, p.z), ht = (p.top || 1.1) * (p.root ? p.root.scale.y : 1);
    renderer.getDrawingBufferSize(_hb);
    _hv.set(p.x, gy + ht * 0.5, p.z).project(camera);
    if (_hv.z > 1 || _hv.z < -1) { h.set(0, 0, 0, 0); return; }
    const cx = (_hv.x * 0.5 + 0.5) * _hb.x, cy = (_hv.y * 0.5 + 0.5) * _hb.y;
    _hv.set(p.x, gy + ht, p.z).project(camera);
    const ty = (_hv.y * 0.5 + 0.5) * _hb.y;
    _hv.set(p.x, gy, p.z).project(camera);
    const by = (_hv.y * 0.5 + 0.5) * _hb.y;
    const hpx = Math.abs(ty - by);
    const r = Math.min(_hb.y * 0.46, Math.max(_hb.y * 0.07, hpx * (big ? 2.2 : 1.15) + _hb.y * 0.03));
    _pt.set(p.x, gy + ht * 0.5, p.z);
    _hv.copy(camera.position).sub(_pt).normalize().multiplyScalar(0.45).add(_pt).project(camera);
    h.set(cx, cy, r, _hv.z * 0.5 + 0.5);
  }
  let fadeTick = 0, fadeMs = 0, fadeSum = 0, fadeCnt = 0;
  // five heights: a thin beam or lintel can cross her chest or knees and miss the feet, waist and head
  const _frc = new T.Raycaster(), FADE_HY = [0.12, 0.31, 0.5, 0.7, 0.92], FADE_MID = [0.5];
  function rayTo(x, y, z) {
    _ray.origin.copy(camera.position);
    _ray.direction.set(x, y, z).sub(camera.position);
    const len = _ray.direction.length();
    _ray.direction.divideScalar(len);
    return len;
  }
  function updateFades(dt) {
    if (!fades.length) return;
    fadeTick++;
    const pts = [];
    const me = ents.get('me');
    if (me && !me.hidden) pts.push(me);
    if (lookAt) pts.push(lookAt);
    const near = [];
    for (const e of ents.values()) if (e !== me && !e.hidden && Math.hypot(e.x - cam.tx, e.z - cam.tz) < 3.5) near.push(e);
    near.sort((a, b) => Math.hypot(a.x - cam.tx, a.z - cam.tz) - Math.hypot(b.x - cam.tx, b.z - cam.tz));
    for (const e of near) pts.push(e);
    const kk = 1 - Math.exp(-dt * 8);
    let any = false, inside = false;
    const turn = fadeTick % fades.length; // one occluder per frame gets its mesh check redone (spreads the cost)
    for (let fi = 0; fi < fades.length; fi++) {
      const f = fades[fi];
      let hit = false;
      if (f.boxes) {
        for (const p of pts) {
          const len = rayTo(p.x, groundY(p.x, p.z) + 0.75, p.z);
          for (const bx of f.boxes) if (_ray.intersectBox(bx, _hit) && _hit.distanceTo(camera.position) < len - 0.15) { hit = true; break; }
          if (hit) break;
        }
      } else {
        // feet to head of the heroine and whoever she talks to (waist only for others nearby); the box is a quick
        // reject only (a roof's box stands at ridge height right out to the eaves), so a box hit is confirmed on the real
        // meshes, redone for one occluder per frame - and at once on the frame its box starts being hit, so a roof that
        // slides in front of someone opens its window without waiting for its turn
        let boxHit = false, meshHit = false;
        const test = fi === turn || f.mh == null || !f.obj || !f.bh;
        for (const p of pts) {
          const gy = groundY(p.x, p.z), ht = (p.top || 1.1) * (p.root ? p.root.scale.y : 1);
          for (const hy of p === me || p === lookAt ? FADE_HY : FADE_MID) {
            const len = rayTo(p.x, gy + ht * hy, p.z);
            if (!_ray.intersectBox(f.box, _hit) || _hit.distanceTo(camera.position) >= len - 0.15) continue;
            boxHit = true;
            if (!f.obj) { meshHit = true; break; }
            if (!test) break;
            _frc.set(_ray.origin, _ray.direction); _frc.far = len - 0.15;
            if (_frc.intersectObject(f.obj, true).length) { meshHit = true; break; }
          }
          if (meshHit || (boxHit && !test)) break;
        }
        if (test) f.mh = meshHit;
        f.bh = boxHit;
        hit = boxHit && f.mh;
        if (hit && me && me.x > f.box.min.x && me.x < f.box.max.x && me.z > f.box.min.z && me.z < f.box.max.z) inside = true;
      }
      // ease toward the target and land on it exactly: a value stalled just above 0 keeps 1 pixel in 16 and reads as speckle
      const k0 = f.k, goal = hit ? f.min : 1;
      f.k += (goal - f.k) * kk;
      if (Math.abs(f.k - goal) < 0.01) f.k = goal;
      if (f.k < 0.995) any = true;
      if (f.k !== k0) for (const u of f.us) u.value = f.k;
    }
    if (!any) return;
    // 圆窗：最多 4 个人（主角、对话对象/镜头焦点、镜头附近最近的人）
    const hs = uHole.value;
    let n = 0;
    for (const p of pts) {
      if (n >= HOLES) break;
      if (p.x == null || p.z == null) continue;
      holeFor(hs[n], p, p === me && inside);
      n++;
    }
    for (; n < HOLES; n++) hs[n].set(0, 0, 0, 0);
  }

  // ---------- 水面涟漪（scenery 的 water）、园中蝴蝶（白天才有） ----------
  let waters = [];
  const rippleGeo = new T.RingGeometry(0.86, 1, 40).rotateX(-Math.PI / 2);
  const ripples = [0, 1, 2, 3].map(() => {
    const m = new T.Mesh(rippleGeo, new T.MeshBasicMaterial({ color: '#eefaff', transparent: true, depthWrite: false, opacity: 0 }));
    m.visible = false;
    scene.add(m);
    return { m, t0: 0, dur: 1 };
  });
  let rippleAt = 0;
  // 池塘锦鲤（koi.js）：水面图算好后才撒鱼
  const koi = createKoi(T, scene);
  let koiSet = false;
  // 空地上的鸟（birds.js）：吃食、被人惊飞、换个地方落下；夜里不出来
  // 鸟叫、扑翅的声音：离主角越远越轻（15 米外听不见），按在屏幕上的左右分声道；交给 app.js 的音效
  const _bv = new T.Vector3();
  const butterflies = createButterflies(T, scene); // 花丛边的蝴蝶（花的位置由 scenery 的 B.bloom 记下）
  const wlife = createWaterLife(T, scene); // mandarin ducks on open water, dragonflies over lotus and reeds (spots from B.perch)
  const mirror = createMirror(T, renderer, scene); // puddles that mirror the world (high quality only)
  const birds = createBirds(T, scene, { onSound: (kind, x, z, n) => {
    if (!opts.onSound || mode !== 'world') return;
    const me = ents.get('me'), cx = me ? me.x : want.tx, cz = me ? me.z : want.tz, v = 1 - Math.hypot(x - cx, z - cz) / 15;
    if (v <= 0.05) return;
    _bv.set(x, groundY(x, z), z).project(camera);
    if (_bv.z > 1) return;
    opts.onSound(kind, v * v, Math.max(-1, Math.min(1, _bv.x)) * 0.7, n);
  } });
  // palace cats (cats.js): loafing or asleep beside walls and steps; a tap gets a meow and a heart
  const cats = createCats(T, scene, {
    onSound: (kind, x, z) => {
      if (!opts.onSound || mode !== 'world') return;
      const me = ents.get('me'), cx = me ? me.x : want.tx, cz = me ? me.z : want.tz, v = Math.max(0.45, 1 - Math.hypot(x - cx, z - cz) / 15);
      _bv.set(x, groundY(x, z), z).project(camera);
      opts.onSound(kind, v, Math.max(-1, Math.min(1, _bv.x)) * 0.7, 1);
    },
    onHeart: (x, y, z) => floatAt(new T.Vector3(x, y, z), 'Meow~', 'meow'),
  });
  function waterPoint(w) {
    if (w.kind === 'rect') return [w.x0 + Math.random() * (w.x1 - w.x0), w.z0 + Math.random() * (w.z1 - w.z0)];
    const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * 0.75;
    return [w.x + Math.cos(a) * d * w.a, w.z + Math.sin(a) * d * w.b];
  }
  const wingCv = document.createElement('canvas');
  wingCv.width = wingCv.height = 64;
  {
    const g = wingCv.getContext('2d');
    g.fillStyle = '#fff';
    g.beginPath(); g.ellipse(30, 22, 26, 18, -0.5, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(22, 46, 16, 13, 0.4, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(60,40,40,0.35)';
    g.beginPath(); g.ellipse(42, 15, 8, 6, -0.5, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(26, 50, 4, 0, Math.PI * 2); g.fill();
  }
  const wingTex = new T.CanvasTexture(wingCv);
  wingTex.colorSpace = T.SRGBColorSpace;
  const wingGeo = new T.PlaneGeometry(0.17, 0.17).rotateX(Math.PI / 2).translate(0.085, 0, 0);
  const flies = ['#fff2a8', '#ffffff', '#ffc2d6', '#b9dcff', '#ffd27a'].map((col, i) => {
    const mat = new T.MeshBasicMaterial({ map: wingTex, color: col, side: T.DoubleSide, transparent: true, alphaTest: 0.4, depthWrite: false });
    const grp = new T.Group(), L = new T.Mesh(wingGeo, mat), R = new T.Mesh(wingGeo, mat);
    L.scale.x = -1;
    grp.add(L, R);
    grp.visible = false;
    scene.add(grp);
    return { grp, L, R, cx: 0, cz: 0, ax: 1.3 + (i % 2) * 0.9, az: 0.9 + (i % 3) * 0.45, fx: 0.33 + i * 0.05, fz: 0.47 + i * 0.04, p: i * 1.7 };
  });
  let fliesOn = false;
  function placeFlies() {
    fliesOn = (season === 'spring' || season === 'summer' || season === 'rain');
    const spots = waters.length ? waters.map(w => (w.kind === 'rect' ? [(w.x0 + w.x1) / 2, (w.z0 + w.z1) / 2 + 1.2] : [w.x, w.z + w.b + 0.8])) : [[(bounds.x0 + bounds.x1) / 2 - 4, (bounds.z0 + bounds.z1) / 2 + 2]];
    flies.forEach((f, i) => { const s = spots[i % spots.length]; f.cx = s[0] + ((i % 3) - 1) * 1.6; f.cz = s[1] + (Math.floor(i / 3) - 0.5) * 1.8; });
  }
  function ambience(now) {
    const t = now / 1000, still = motionOff();
    for (const f of flies) {
      f.grp.visible = fliesOn && nightK < 0.5 && mode === 'world';
      if (!f.grp.visible) continue;
      const a1 = t * f.fx + f.p, a2 = t * f.fz * 1.3 + f.p * 0.7;
      const x = f.cx + f.ax * Math.sin(a1), z = f.cz + f.az * Math.sin(a2);
      f.grp.position.set(x, groundY(x, z) + 0.6 + 0.25 * Math.sin(t * 1.9 + f.p), z);
      f.grp.rotation.y = Math.atan2(f.ax * f.fx * Math.cos(a1), f.az * f.fz * 1.3 * Math.cos(a2));
      const fl = still ? 0.5 : 0.25 + 0.95 * Math.abs(Math.sin(t * 13 + f.p));
      f.R.rotation.z = fl; f.L.rotation.z = -fl;
    }
    if (!still && waters.length && now > rippleAt && mode === 'world') {
      rippleAt = now + 700 + Math.random() * 1300;
      const r = ripples.find(q => !q.m.visible);
      if (r) {
        const w = waters[Math.floor(Math.random() * waters.length)];
        const [x, z] = waterPoint(w);
        r.m.position.set(x, (w.y ?? 0.035) + 0.012, z);
        r.t0 = now; r.dur = 1600 + Math.random() * 700; r.m.visible = true;
      }
    }
    for (const r of ripples) {
      if (!r.m.visible) continue;
      const k = (now - r.t0) / r.dur;
      if (k >= 1 || mode !== 'world') { r.m.visible = false; continue; }
      r.m.scale.setScalar(0.08 + k * 0.55);
      r.m.material.opacity = 0.55 * (1 - k);
    }
  }

  // ---------- 飘落物：春花瓣、秋落叶、冬雪；夜里变萤火（雪照下） ----------
  let season = 'spring';
  const flakeTex = {};
  function flake(kind) {
    if (flakeTex[kind]) return flakeTex[kind];
    const cv = document.createElement('canvas');
    cv.width = cv.height = 64;
    const g = cv.getContext('2d');
    g.fillStyle = '#fff';
    if (kind === 'leaf') { g.beginPath(); g.moveTo(32, 6); g.quadraticCurveTo(58, 30, 32, 58); g.quadraticCurveTo(6, 30, 32, 6); g.fill(); }
    else if (kind === 'snow' || kind === 'fly') { const gr = g.createRadialGradient(32, 32, 1, 32, 32, 30); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(kind === 'fly' ? 0.25 : 0.5, 'rgba(255,255,255,0.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }
    else { g.beginPath(); g.ellipse(32, 32, 26, 15, 0.6, 0, Math.PI * 2); g.fill(); }
    const t = new T.CanvasTexture(cv);
    flakeTex[kind] = t;
    return t;
  }
  const PN = 150; // 低档只画前 70 片
  const petalPos = new Float32Array(PN * 3), petalSeed = new Float32Array(PN);
  for (let i = 0; i < PN; i++) { petalPos.set([(Math.random() - 0.5) * 34, Math.random() * 10, (Math.random() - 0.5) * 28], i * 3); petalSeed[i] = Math.random() * 10; }
  const petalGeo = new T.BufferGeometry();
  petalGeo.setAttribute('position', new T.BufferAttribute(petalPos, 3));
  petalGeo.setAttribute('seed', new T.BufferAttribute(petalSeed, 1));
  const petalMat = new T.PointsMaterial({ map: flake('petal'), color: '#ffb7c8', size: 0.2, transparent: true, depthWrite: false, opacity: 0.9 });
  // 花瓣、落叶在空中打旋：每片自己的转速，转着转着翻面（压扁 + 背光那面暗一点），大小也不一；雪和萤火不翻
  const petalU = { uT: { value: 0 }, uTumble: { value: 1 } };
  petalMat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, petalU);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float seed; uniform float uT; varying float vRot, vTum;')
      .replace('#include <logdepthbuf_vertex>', `gl_PointSize *= 0.7 + 0.6 * fract(seed * 13.17);
  float sp = (0.7 + fract(seed * 3.71) * 1.4) * (fract(seed * 5.3) > 0.5 ? 1.0 : -1.0);
  vRot = seed * 6.283 + uT * sp; vTum = cos(uT * (1.2 + fract(seed * 7.13) * 1.8) + seed * 4.0);
  #include <logdepthbuf_vertex>`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uTumble; varying float vRot, vTum;')
      .replace('#include <map_particle_fragment>', `vec2 pc = gl_PointCoord - 0.5; float cr = cos(vRot), sr = sin(vRot);
  pc = vec2(cr * pc.x - sr * pc.y, sr * pc.x + cr * pc.y);
  pc.x /= mix(1.0, max(abs(vTum), 0.14), uTumble); pc += 0.5;
  if (pc.x < 0.0 || pc.x > 1.0 || pc.y < 0.0 || pc.y > 1.0) discard;
  diffuseColor *= texture2D(map, vec2(pc.x, 1.0 - pc.y));
  diffuseColor.rgb *= mix(1.0, 0.8 + 0.28 * vTum, uTumble);`);
  };
  petalMat.customProgramCacheKey = () => 'petal-tumble';
  petalGeo.setDrawRange(0, quality === 'high' ? PN : 70);
  const petals = new T.Points(petalGeo, petalMat);
  petals.frustumCulled = false;
  worldRoot.add(petals);
  const SEASON = { spring: ['petal', '#ffb7c8', 0.2], summer: ['petal', '#fff2f6', 0.14], rain: ['petal', '#ffc9d6', 0.16], autumn: ['leaf', '#f0b43c', 0.22], winter: ['snow', '#ffffff', 0.17] };

  // ---------- 宫灯点光（高档）：跟着镜头挑最近的几盏，夜里才亮 ----------
  const NPL = 4;
  const plights = [];
  for (let i = 0; i < NPL; i++) { const l = new T.PointLight('#ffa860', 0, 7, 2); l.visible = quality === 'high'; scene.add(l); plights.push(l); }
  let lampList = [], lampAt = 0, lampCarrier = null;
  function updateLamps(now) {
    if (quality !== 'high' || nightK < 0.02 || mode !== 'world') { for (const l of plights) l.intensity = 0; return; }
    // a lantern someone carries (within 10 m of the shot) takes the last light and follows its carrier every frame
    let lc = null, ld = 100;
    for (const e of ents.values()) if (e.K.carry === 'lantern' && e.root.visible) { const d = (e.x - cam.tx) ** 2 + (e.z - cam.tz) ** 2; if (d < ld) { ld = d; lc = e; } }
    const nS = lc ? NPL - 1 : NPL;
    if (now > lampAt || lc !== lampCarrier) {
      lampAt = now + 400; lampCarrier = lc;
      const tx = cam.tx, tz = cam.tz;
      const near = lampList.map(p => [p, (p.x - tx) ** 2 + (p.z - tz) ** 2]).sort((a, b) => a[1] - b[1]).slice(0, nS);
      plights.forEach((l, i) => { const p = i < nS && near[i] && near[i][0]; if (p) { l.position.set(p.x, p.y, p.z); l.color.set(p.color || '#ffa860'); l.userData.on = 5.5; } else l.userData.on = 0; });
    }
    // (a hand light sits right by faces: with the inverse-square falloff it needs a fraction of a post lamp's power)
    if (lc) { const l = plights[NPL - 1], s = lc.s || 1, f = lc.root.rotation.y; l.position.set(lc.x + Math.sin(f) * 0.5 * s, (lc.gy ?? 0) + 0.6 * s, lc.z + Math.cos(f) * 0.5 * s); l.color.set('#ffb070'); l.userData.on = 0.7; }
    for (const l of plights) l.intensity = (l.userData.on || 0) * nightK;
  }

  // =====================================================================
  // Q 版人物
  // 材质：MeshPhysical（丝绸有 sheen），每个顶点自带「粗糙/金属/丝光/自发光」参数（pbr），一块网格里绸缎、金饰、珍珠、皮肤各是各的质感。
  // 衣服的镶边、织金、团花由一张遮罩图决定：R = 镶边（换成镶边色 c2），G = 金线（金色、金属），B = 织纹明暗。
  // 脸是另一张画布图集（眼睛 5 种 × 嘴 4 种），换表情只挪贴图偏移。
  // 描边：同一块网格里多带一层沿平滑法线外扩、绕序反转的「壳」，着色器里直接出同色系深色，不多占绘制次数。
  // 动作：手臂、脚、下摆、流苏在顶点着色器里按每人一组 uniform 摆动；头单独一块网格，点头、歪头靠它。
  // =====================================================================
  const seg = (n, min = 6) => Math.max(min, Math.round(n * (quality === 'high' ? 0.8 : 0.5))); // 人物细分随档位（平滑法线兜底，轮廓靠描边壳）
  // uHairL / uHairC：太阳在镜头空间里的方向和光色（头发高光用，每帧更新一次，所有人共用）
  const G_U = { uGold: { value: new T.Color('#f0c25a') }, uRim: { value: new T.Color(0.2, 0.17, 0.15) }, uOlK: { value: 1 }, uGlowK: { value: 1 }, uHairL: { value: new T.Vector3(0, 1, 0) }, uHairC: { value: new T.Color(0, 0, 0) } };
  const CH_V_DECL = `
attribute vec3 c2;
attribute vec4 pbr;
attribute vec4 rig;
attribute vec3 sn;
uniform vec4 uArm;  // 左臂前后、左臂外展、右臂前后、右臂外展
uniform vec2 uFeet; // 左右脚前后
uniform vec3 uHem;  // 下摆摆动 x、z，外扩
uniform vec3 uTas;  // 流苏、辫子摆动
uniform vec4 uSh;   // 肩点 x、y、z，描边宽
uniform vec2 uFace; // 脸图帧：眼睛列、嘴行
#ifndef CH_DEPTH
varying vec3 vC2;
varying vec4 vPbr;
varying float vOl;
#ifdef CH_FACE
varying vec3 vHT; // 发丝走向（从头顶往下），镜头空间
#endif
#endif
vec3 chRot(vec3 q, float sd, vec2 a) {
  float cb = cos(a.x), sb = sin(a.x);
  q = vec3(q.x, q.y * cb + q.z * sb, -q.y * sb + q.z * cb);
  float r = a.y * sd, cr = cos(r), sr = sin(r);
  return vec3(q.x * cr - q.y * sr, q.x * sr + q.y * cr, q.z);
}`;
  const CH_V_NORMAL = `vec3 objectNormal = vec3(normal);
{ float sd = abs(rig.x) > 0.5 && abs(rig.x) < 1.5 ? sign(rig.x) : 0.0;
  if (sd != 0.0) objectNormal = chRot(objectNormal, sd, sd > 0.0 ? uArm.xy : uArm.zw); }`;
  const CH_V_BEGIN = `vec3 transformed = vec3(position);
#ifndef CH_DEPTH
if (rig.w > 0.5) { vec4 chMv = modelViewMatrix * vec4(position, 1.0); transformed += normalize(sn) * uSh.w * clamp(-chMv.z / 11.0, 0.6, 2.2) * (rig.w * 2.0 - 1.0); }
vC2 = c2; vPbr = pbr; vOl = rig.w;
#ifdef CH_FACE
vHT = normalMatrix * (vec3(0.0, 1.0, 0.0) - objectNormal * objectNormal.y);
#endif
#else
if (rig.w > 0.5) transformed = vec3(0.0); // 投影里不要描边壳
#endif
{ float sd = abs(rig.x) > 0.5 && abs(rig.x) < 1.5 ? sign(rig.x) : 0.0;
  if (sd != 0.0) { vec3 pv = vec3(sd * uSh.x, uSh.y, uSh.z); transformed = chRot(transformed - pv, sd, sd > 0.0 ? uArm.xy : uArm.zw) + pv; }
  else if (abs(rig.x) > 1.5) transformed.z += rig.x > 0.0 ? uFeet.x : uFeet.y; }
transformed.xz += uHem.xy * rig.y;
transformed.xz *= 1.0 + uHem.z * rig.y;
transformed += uTas * rig.z;`;
  const CH_F_DECL = `
varying vec3 vC2;
varying vec4 vPbr;
varying float vOl;
uniform vec3 uGold, uRim, uHairL, uHairC;
uniform float uOlK, uGlowK;
uniform vec2 uFace;
#ifdef CH_EMB
uniform sampler2D uEmb;
#endif
float chGold = 0.0;
#ifdef CH_FACE
varying vec3 vHT;
float chHair = 0.0, chHu = 0.0, chHv = 0.0; // 头发：u 绕头一圈 0–1，v 从头顶往下
// Hair locks: L counts locks from the front parting (0) to the back (8 broad clumps per side, mirrored, like the sculpted hair of the portraits), with a gentle S-wave;
// chLD is the slope of each lock's rounded cross-section, used to bend the normal (see normal_fragment_maps)
float chLD = 0.0, chLx = 0.0, chLy = 0.0;
float chLock(vec2 hu) { float c = abs(hu.x - 2.5) * 2.0; return c * 8.0 - 3.1 * hu.y + 0.3 * sin(3.1416 * c) * sin(9.0 * c + 7.0 * hu.y); } // -3.1v: locks sweep back from the parting
#else
// 衣褶：袍身（u 0–0.75）和袖子（右上角）上按 u 绕一圈起伏的竖褶，越近下摆、袖口越深；用表面梯度扰动法线，不加顶点
float chDss(float e0, float e1, float x) { float t = clamp((x - e0) / (e1 - e0), 0.0, 1.0); return 6.0 * t * (1.0 - t) / (e1 - e0); } // smoothstep 的导数
vec3 chFold(vec3 n, vec2 cu) {
  vec2 gx = dFdx(cu), gy = dFdy(cu); // 导数放在分支前面取（分支里取导数不可靠）
  vec3 p = -vViewPosition, dpx = dFdx(p), dpy = dFdy(p);
  float fu, fv, nF, A, a, b, da, db;
  if (cu.x < 0.75) {
    fu = cu.x / 0.75; fv = cu.y; nF = 11.0; A = 0.0068; gx.x /= 0.75; gy.x /= 0.75;
    a = smoothstep(0.22, 0.29, fv); da = chDss(0.22, 0.29, fv);
    b = 1.0 - smoothstep(0.36, 0.7, fv); db = -chDss(0.36, 0.7, fv);
  } else if (cu.y > 0.5) {
    fu = (cu.x - 0.75) * 4.0; fv = (cu.y - 0.5) * 2.0; nF = 5.0; A = 0.0035; gx *= vec2(4.0, 2.0); gy *= vec2(4.0, 2.0);
    a = smoothstep(0.18, 0.26, fv); da = chDss(0.18, 0.26, fv);
    b = 1.0 - smoothstep(0.4, 0.85, fv); db = -chDss(0.4, 0.85, fv);
  } else return n;
  if (abs(gx.x) > 0.5 || abs(gy.x) > 0.5) return n; // 跨过接缝的那一圈像素不扰动
  float w = a * b, dw = da * b + a * db;
  float t = 6.2832 * 3.0 * fu, ph = 6.2832 * (nF * fu + 0.35 * sin(t));
  float dhdu = A * w * cos(ph) * 6.2832 * (nF + 0.35 * 6.2832 * 3.0 * cos(t)), dhdv = A * sin(ph) * dw;
  float dhx = dhdu * gx.x + dhdv * gx.y, dhy = dhdu * gy.x + dhdv * gy.y;
  vec3 r1 = cross(dpy, n), r2 = cross(n, dpx);
  float det = dot(dpx, r1);
  return abs(det) > 1e-12 ? normalize(n - (dhx * r1 + dhy * r2) / det) : n;
}
#endif`;
  const CH_F_OUTLINE = `#include <clipping_planes_fragment>
if (vOl > 0.5) {
  gl_FragColor = vec4(vec3(vColor) * uOlK, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
  return;
}`;
  const CH_F_MAP = `#ifdef USE_MAP
  #ifdef CH_FACE
    vec4 chT = texture2D(map, (clamp(vMapUv, 0.004, 0.996) + vec2(uFace.x, 3.0 - uFace.y)) * vec2(0.2, 0.25)); // 一格脸图：眼睛列 × 嘴行
    chT.a *= step(vMapUv.x, 1.5);
    diffuseColor.rgb *= mix(vec3(vColor), chT.rgb, chT.a);
    float chL = chLock(vMapUv); chLx = dFdx(chL); chLy = dFdy(chL); // derivatives taken outside the branch
    if (vMapUv.x > 1.5 && vMapUv.x < 3.5) { // 头发（uv 记在 2–3）：一丝一丝的明暗，远了自动淡掉免得闪
      chHair = 1.0; chHu = vMapUv.x - 2.0; chHv = vMapUv.y;
      float hk = smoothstep(0.03, 0.2, chHv);
      { float f = fract(chL), pk = 4.0 * f * (1.0 - f);
        float lk = smoothstep(0.07, 0.22, chHv) * (1.0 - smoothstep(0.2, 0.5, fwidth(chL))) * smoothstep(0.02, 0.09, abs(chHu - 0.5) * 2.0); // none at the crown or on the parting; fade when tiny on screen
        diffuseColor.rgb *= 1.0 - lk * 0.26 * pow(1.0 - pk, 4.0); // dark groove between locks
        chLD = lk * 0.038 * (1.0 - 2.0 * f) * sin(3.1416 * chHv); }
      float ha = chHu * 34.0 + 0.3 * sin(chHu * 31.416) + chHv * 0.8, hb = chHu * 91.0 + 0.6 * sin(chHu * 81.68 + 1.3);
      float fa = 1.0 - smoothstep(0.18, 0.42, fwidth(ha)), fb = 1.0 - smoothstep(0.18, 0.42, fwidth(hb));
      diffuseColor.rgb *= 1.0 - hk * (0.045 * fa * (0.5 - 0.5 * sin(ha * 6.2832)) + 0.02 * fb * (0.5 - 0.5 * sin(hb * 6.2832))); // only a whisper of strands: the portraits' hair is smooth sculpted clumps
    }
  #else
    vec4 chT = texture2D(map, vMapUv);
    vec3 chC = vec3(vColor) * (0.6 + 0.5 * chT.b);
    chC = mix(chC, vC2, chT.r);
    chC = mix(chC, mix(chC, vec3(1.0, 0.985, 0.96), 0.8), smoothstep(0.92, 0.99, chT.b)); // B 满：浅色的绣花和白边（带一点底下的颜色）
    #ifdef CH_EMB
    vec4 chE = texture2D(uEmb, vMapUv); // 彩绣层（预乘透明度）
    chC = chC * (1.0 - chE.a) + chE.rgb;
    #endif
    chGold = chT.g;
    diffuseColor.rgb *= mix(chC, uGold, chGold);
  #endif
#else
  diffuseColor.rgb *= vec3(vColor);
#endif`;
  function chInject(sh, depth) {
    sh.vertexShader = (depth ? '#define CH_DEPTH\n' : '') + sh.vertexShader
      .replace('#include <common>', `#include <common>\n${CH_V_DECL}`)
      .replace('#include <begin_vertex>', CH_V_BEGIN);
    if (depth) return;
    sh.vertexShader = sh.vertexShader.replace('#include <beginnormal_vertex>', CH_V_NORMAL)
      ;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${CH_F_DECL}`)
      .replace('#include <clipping_planes_fragment>', CH_F_OUTLINE)
      .replace('#include <map_fragment>', CH_F_MAP)
      .replace('#include <color_fragment>', '')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(vPbr.x, 0.3, chGold);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(vPbr.y, 0.85, chGold);')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_SHEEN\nmaterial.sheenColor *= vPbr.z * (1.0 - chGold) * mix(vec3(1.0), diffuseColor.rgb, 0.6);\n#endif')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
#if defined(USE_MAP) && !defined(CH_FACE)
normal = chFold(normal, vMapUv);
#endif
#if defined(USE_MAP) && defined(CH_FACE)
{ vec3 p = -vViewPosition, dpx = dFdx(p), dpy = dFdy(p); // bend the normal across each hair lock (surface gradient)
  if (chLD != 0.0 && abs(chLx) < 2.0 && abs(chLy) < 2.0) {
    vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx);
    float det = dot(dpx, r1);
    if (abs(det) > 1e-12) normal = normalize(normal - (chLD * chLx * r1 + chLD * chLy * r2) / det);
  } }
#endif`)
      .replace('#include <opaque_fragment>', `{ float chNv = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
  outgoingLight += uRim * pow(1.0 - chNv, 3.0) * (1.0 - 0.5 * chGold);
  outgoingLight += diffuseColor.rgb * vPbr.w * uGlowK;
  if (vPbr.w > 0.1 && vPbr.w < 0.13) outgoingLight += diffuseColor.rgb * vec3(1.0, 0.42, 0.3) * pow(1.0 - chNv, 1.6) * 0.2 * uGlowK; // 皮肤：边缘透一点暖红，像手办的软质感
  if (vPbr.w > 0.4 && vPbr.w < 0.6) outgoingLight += vec3(0.4, 0.72, 1.0) * pow(1.0 - chNv, 2.0) * 1.25 * uGlowK; } // 鬼：边缘一圈青光
#ifdef CH_FACE
if (chHair > 0.5) { // 头发高光：沿发丝方向的各向异性高光（Kajiya-Kay），是一圈随光和视角移动、边缘带一排小齿的「天使环」
  vec3 chV = normalize(vViewPosition), chTn = vHT - normal * dot(vHT, normal);
  float chTl = length(chTn);
  if (chTl > 1e-4) {
    vec3 chHh = normalize(uHairL + chV);
    float jag = 0.012 * abs(fract(chHu * 31.0) * 2.0 - 1.0) + 0.005 * sin(chHu * 383.3 + 2.0); // 边缘一点点小齿
    float d = abs(dot(chTn / chTl, chHh) - 0.04 + jag);
    float band = 1.0 - smoothstep(0.015, 0.085, d), soft = 1.0 - smoothstep(0.0, 0.26, d);
    float lit = smoothstep(-0.1, 0.45, dot(normal, uHairL)) * smoothstep(0.06, 0.2, chHv);
    vec3 ringC = mix(diffuseColor.rgb * 3.0 + 0.12, vec3(0.86, 0.9, 1.0), 0.5);
    outgoingLight += ringC * uHairC * lit * (band * 0.05 + soft * 0.012);
  }
}
#endif
#include <opaque_fragment>`);
  }
  function charMat(U, tex, face) {
    const m = new T.MeshPhysicalMaterial({ vertexColors: true, map: tex, roughness: 1, metalness: 1, sheen: 1, sheenRoughness: 0.42, sheenColor: '#ffffff' });
    const emb = !face && tex && tex.userData && tex.userData.emb;
    if (face) m.defines = { CH_FACE: '' };
    else if (emb) m.defines = { ...m.defines, CH_EMB: '' };
    m.onBeforeCompile = sh => { Object.assign(sh.uniforms, U, G_U); if (emb) sh.uniforms.uEmb = { value: emb }; chInject(sh, false); cloudify(sh); };
    m.customProgramCacheKey = () => `ch3${face ? 'F' : emb ? 'BE' : 'B'}c`;
    return m;
  }
  function charDepth(U) {
    const m = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking });
    m.onBeforeCompile = sh => { Object.assign(sh.uniforms, U); chInject(sh, true); };
    m.customProgramCacheKey = () => 'ch3D';
    return m;
  }

  // ---------- 零件 → 网格 ----------
  // 每个零件：{ g 几何, m 矩阵, col 颜色（或按顶点算颜色的函数）, c2 镶边色, pbr, arm（±1 左右臂 / ±2 左右脚）,
  //             hem [不摆的高度, 摆满的高度], tas [挂点高度, 长度]（流苏权重）, uv 'body'|'slv'|'face'|'raw'|空, ol 描边, olc 描边色 }
  const PBR = {
    silk: [0.55, 0, 0.6, 0], satin: [0.4, 0, 0.9, 0], cotton: [0.82, 0, 0.3, 0], skin: [0.58, 0, 0.1, 0.115], hair: [0.64, 0, 0.32, 0], hairM: [0.66, 0, 0.06, 0],
    gold: [0.28, 0.92, 0, 0], silver: [0.26, 0.9, 0, 0], pearl: [0.2, 0.06, 0.6, 0.06], jewel: [0.12, 0.1, 0, 0.08], enamel: [0.24, 0.2, 0, 0.03],
    leather: [0.5, 0, 0.2, 0], felt: [0.9, 0, 0.55, 0], fur: [0.95, 0, 1, 0], straw: [0.82, 0, 0.2, 0], wood: [0.72, 0, 0, 0], ghost: [0.42, 0, 0.4, 0.42], lace: [0.7, 0, 0.5, 0.04],
  };
  const PLAIN_UV = [0.875, 0.25];
  const ID4 = new T.Matrix4();
  const _c = new T.Color();
  const lin = hex => { _c.set(hex); return [_c.r, _c.g, _c.b]; };
  const hsl = hex => { const o = {}; new T.Color(hex).getHSL(o, T.SRGBColorSpace); return o; };
  const hslHex = (h, s, l) => `#${new T.Color().setHSL(((h % 1) + 1) % 1, Math.max(0, Math.min(1, s)), Math.max(0, Math.min(1, l)), T.SRGBColorSpace).getHexString(T.SRGBColorSpace)}`;
  const mixHex = (a, b, k) => `#${new T.Color(a).lerp(new T.Color(b), k).getHexString()}`;
  const olOf = hex => { const o = hsl(hex); return lin(hslHex(o.h, o.s * 0.9 + 0.08, o.l * 0.34)); };
  const lvlOf = K => K.lvl ?? 0;
  const HEAD_S = 1.14; // head scale for every grown-up figure (portrait proportions); children already have big heads
  const xf = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => new T.Matrix4().compose(_v.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(sx, sy, sz));
  // 脸贴图在头上的投影：头局部单位球方向 d → 一格脸图的 uv（宽 2·FW、高 2·FH 个半径，中心下移 FY）
  const FW = 0.98, FH = 0.735, FY = -0.085;
  function bake(items, defUv = PLAIN_UV) {
    let nv = 0, ni = 0;
    for (const p of items) { const c = p.g.attributes.position.count, k = p.g.index ? p.g.index.count : c, o = p.ol === false ? 1 : 2; nv += c * o; ni += k * o; }
    const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), UV = new Float32Array(nv * 2), CO = new Float32Array(nv * 3), C2 = new Float32Array(nv * 3), PB = new Float32Array(nv * 4), RG = new Float32Array(nv * 4), SN = new Float32Array(nv * 3);
    const I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    const v = new T.Vector3(), n = new T.Vector3(), nm = new T.Matrix3();
    let vo = 0, io = 0;
    for (const p of items) {
      const g = p.g, pos = g.attributes.position, nor = g.attributes.normal, uva = g.attributes.uv, cnt = pos.count;
      const idx = g.index ? g.index.array : null, ic = idx ? idx.length : cnt;
      const m = p.m || ID4;
      nm.getNormalMatrix(m);
      const c2 = lin(p.c2 || '#ffffff'), pb = p.pbr || PBR.silk, arm = p.arm || 0;
      const cf = typeof p.col === 'function' ? p.col : null, cc = cf ? null : lin(p.col || '#ffffff');
      const oc = p.olc ? lin(p.olc) : cf ? null : olOf(p.col || '#ffffff');
      const olw = p.olw == null ? 1 : 0.5 + 0.5 * p.olw; // outline width share, kept above 0.5 so the shell still reads as outline
      const base = vo;
      for (let i = 0; i < cnt; i++) {
        v.fromBufferAttribute(pos, i);
        const lx = v.x, ly = v.y, lz = v.z;
        v.applyMatrix4(m);
        n.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize();
        const k = base + i;
        P[k * 3] = v.x; P[k * 3 + 1] = v.y; P[k * 3 + 2] = v.z;
        N[k * 3] = n.x; N[k * 3 + 1] = n.y; N[k * 3 + 2] = n.z;
        let u0 = defUv[0], v0 = defUv[1];
        if (p.uv === 'body') { u0 = uva.getX(i) * 0.75; v0 = uva.getY(i); }
        else if (p.uv === 'slv') { u0 = 0.75 + uva.getX(i) * 0.25; v0 = 0.5 + uva.getY(i) * 0.5; }
        else if (p.uv === 'raw') { u0 = uva.getX(i); v0 = uva.getY(i); }
        else if (p.uv === 'face') {
          const l = Math.hypot(lx, ly, lz) || 1, dx = lx / l, dy = ly / l, dz = lz / l;
          u0 = 0.5 + (dx * 0.5) / FW; v0 = 0.5 + ((dy - FY) * 0.5) / FH;
          if (dz <= 0.05) u0 += 4; // 背面：片元里 u > 1.5 一律不贴脸
        } else if (p.uv === 'hair') { // 头发：u 用网格自己的一圈（2–3，脸图不贴），v 是离头顶的角度
          const l = Math.hypot(lx, ly, lz) || 1;
          u0 = 2 + uva.getX(i); v0 = Math.acos(Math.max(-1, Math.min(1, ly / l))) / Math.PI;
        } else if (p.uv === 'none') { u0 = 0.02; v0 = 0.02; }
        UV[k * 2] = u0; UV[k * 2 + 1] = v0;
        const cv = cf ? cf(lx, ly, lz, v) : cc;
        CO[k * 3] = cv[0]; CO[k * 3 + 1] = cv[1]; CO[k * 3 + 2] = cv[2];
        C2[k * 3] = c2[0]; C2[k * 3 + 1] = c2[1]; C2[k * 3 + 2] = c2[2];
        PB[k * 4] = pb[0]; PB[k * 4 + 1] = pb[1]; PB[k * 4 + 2] = pb[2]; PB[k * 4 + 3] = pb[3];
        const hw = p.hem ? Math.max(0, Math.min(1, (p.hem[0] - v.y) / (p.hem[0] - p.hem[1]))) ** 1.4 : p.hemW || 0;
        const tw = p.tas ? Math.max(0, Math.min(1, (p.tas[0] - v.y) / p.tas[1])) ** 1.2 : p.tasW || 0;
        RG[k * 4] = arm; RG[k * 4 + 1] = hw; RG[k * 4 + 2] = tw; RG[k * 4 + 3] = 0;
      }
      for (let t = 0; t < ic; t++) I[io + t] = base + (idx ? idx[t] : t);
      io += ic; vo += cnt;
      if (p.ol === false) { for (let i = 0; i < cnt; i++) { const k = (base + i) * 3; SN[k] = N[k]; SN[k + 1] = N[k + 1]; SN[k + 2] = N[k + 2]; } continue; }
      // 描边壳：同位置的法线取平均（硬边不开裂），绕序反转，颜色取同色系深色
      const acc = new Map(), keys = new Array(cnt);
      for (let i = 0; i < cnt; i++) {
        const k = (base + i) * 3, key = `${Math.round(P[k] * 4e3)},${Math.round(P[k + 1] * 4e3)},${Math.round(P[k + 2] * 4e3)}`;
        keys[i] = key;
        let a = acc.get(key);
        if (!a) acc.set(key, (a = [0, 0, 0]));
        a[0] += N[k]; a[1] += N[k + 1]; a[2] += N[k + 2];
      }
      for (let i = 0; i < cnt; i++) {
        const a = acc.get(keys[i]), l = Math.hypot(a[0], a[1], a[2]) || 1, s = (base + i) * 3, d = (vo + i) * 3;
        SN[s] = SN[d] = a[0] / l; SN[s + 1] = SN[d + 1] = a[1] / l; SN[s + 2] = SN[d + 2] = a[2] / l;
        P[d] = P[s]; P[d + 1] = P[s + 1]; P[d + 2] = P[s + 2];
        N[d] = N[s]; N[d + 1] = N[s + 1]; N[d + 2] = N[s + 2];
        UV[(vo + i) * 2] = UV[(base + i) * 2]; UV[(vo + i) * 2 + 1] = UV[(base + i) * 2 + 1];
        const o = oc || [CO[s] * 0.1, CO[s + 1] * 0.1, CO[s + 2] * 0.1];
        CO[d] = o[0]; CO[d + 1] = o[1]; CO[d + 2] = o[2];
        C2[d] = C2[s]; C2[d + 1] = C2[s + 1]; C2[d + 2] = C2[s + 2];
        for (let q = 0; q < 4; q++) { PB[(vo + i) * 4 + q] = PB[(base + i) * 4 + q]; RG[(vo + i) * 4 + q] = RG[(base + i) * 4 + q]; }
        RG[(vo + i) * 4 + 3] = olw;
      }
      for (let t = 0; t < ic; t += 3) {
        const a = idx ? idx[t] : t, b = idx ? idx[t + 1] : t + 1, c = idx ? idx[t + 2] : t + 2;
        I[io + t] = vo + a; I[io + t + 1] = vo + c; I[io + t + 2] = vo + b;
      }
      io += ic; vo += cnt;
    }
    const out = new T.BufferGeometry();
    out.setAttribute('position', new T.BufferAttribute(P, 3));
    out.setAttribute('normal', new T.BufferAttribute(N, 3));
    out.setAttribute('uv', new T.BufferAttribute(UV, 2));
    out.setAttribute('color', new T.BufferAttribute(CO, 3));
    out.setAttribute('c2', new T.BufferAttribute(C2, 3));
    out.setAttribute('pbr', new T.BufferAttribute(PB, 4));
    out.setAttribute('rig', new T.BufferAttribute(RG, 4));
    out.setAttribute('sn', new T.BufferAttribute(SN, 3));
    out.setIndex(new T.BufferAttribute(I, 1));
    out.computeBoundingBox();
    out.computeBoundingSphere();
    return out;
  }

  // ---------- 几何小工具 ----------
  const gcache = new Map();
  const cached = (k, f) => { k = quality + k; if (!gcache.has(k)) gcache.set(k, f()); return gcache.get(k); };
  const sphG = (w = 16, h = 12) => cached(`s${w}|${h}`, () => new T.SphereGeometry(1, seg(w, 6), seg(h, 4)));
  const cylG = (rt, rb, h, s = 16, open = false) => cached(`c${rt}|${rb}|${h}|${s}|${open}`, () => new T.CylinderGeometry(rt, rb, h, seg(s, 6), 1, open));
  const coneG = (r, h, s = 12) => cached(`k${r}|${h}|${s}`, () => new T.ConeGeometry(r, h, seg(s, 5)));
  const torG = (r, t, rs = 8, ts = 24, arc = Math.PI * 2) => cached(`t${r}|${t}|${rs}|${ts}|${arc}`, () => new T.TorusGeometry(r, t, seg(rs, 4), seg(ts, 8), arc));
  const capG = (r, l, s = 10) => cached(`p${r}|${l}|${s}`, () => new T.CapsuleGeometry(r, l, 3, seg(s, 6)));
  // 轮廓 → 车削体：按弧长均匀取样（v 沿弧长 0→1），phi 从背后起，u=0.5 是正前方
  function latheG(pts, segs = 32, n = 24) {
    return cached(`l${segs}|${n}|${pts.join(';')}`, () => {
      const sp = new T.SplineCurve(pts.map(([r, y]) => new T.Vector2(Math.max(r, 0.0005), y))).getSpacedPoints(seg(n, 8));
      return new T.LatheGeometry(sp, seg(segs, 12), Math.PI, Math.PI * 2);
    });
  }
  // 袍身：车削体的下摆加一圈竖褶，和着色器里画的衣褶同一相位（只有高档起伏轮廓，低档只靠着色）
  function robeG(prof, n) {
    if (quality !== 'high') return latheG(prof, 32, n);
    return cached(`r${n}|${prof.join(';')}`, () => {
      const g = latheG(prof, 64, n).clone(), p = g.attributes.position, uv = g.attributes.uv;
      const ss = (e0, e1, x) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
      for (let i = 0; i < p.count; i++) {
        const u = uv.getX(i), v = uv.getY(i), w = ss(0.22, 0.29, v) * (1 - ss(0.36, 0.7, v)), x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z);
        if (w <= 0 || r < 1e-3) continue;
        const k = 1 + (0.0075 * w * Math.sin(2 * Math.PI * (11 * u + 0.35 * Math.sin(2 * Math.PI * 3 * u)))) / r;
        p.setX(i, x * k); p.setZ(i, z * k);
      }
      return g;
    });
  }
  // 按函数生成网格面（u、v ∈ [0,1]），two：正反两面都要
  function gridG(nu, nv, fn, two = false) {
    nu = seg(nu, 4); nv = Math.max(2, nv);
    const pos = [], uv = [], idx = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { pos.push(...fn(i / nu, j / nv)); uv.push(i / nu, j / nv); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    if (two) { const n0 = idx.length; for (let t = 0; t < n0; t += 3) idx.push(idx[t], idx[t + 2], idx[t + 1]); }
    g.setIndex(idx);
    g.computeVertexNormals();
    if (two) { const g2 = g.toNonIndexed(); g2.computeVertexNormals(); return g2; }
    return g;
  }
  // 同一位置的顶点（车削体的接缝）法线取平均，免得接缝处一道折线
  function weldNormals(g) {
    const p = g.attributes.position, n = g.attributes.normal, acc = new Map();
    const key = i => `${Math.round(p.getX(i) * 1e4)},${Math.round(p.getY(i) * 1e4)},${Math.round(p.getZ(i) * 1e4)}`;
    for (let i = 0; i < p.count; i++) { const k = key(i); const a = acc.get(k) || [0, 0, 0]; a[0] += n.getX(i); a[1] += n.getY(i); a[2] += n.getZ(i); acc.set(k, a); }
    for (let i = 0; i < p.count; i++) { const a = acc.get(key(i)), l = Math.hypot(a[0], a[1], a[2]) || 1; n.setXYZ(i, a[0] / l, a[1] / l, a[2] / l); }
  }
  // 粗细渐变的管子（凤尾、辫梢）
  function taperG(pts, r0, r1, ts = 10, rs = 6) {
    const curve = new T.CatmullRomCurve3(pts.map(p => new T.Vector3(...p)));
    const g = new T.TubeGeometry(curve, seg(ts, 4), 1, seg(rs, 4), false);
    const pos = g.attributes.position, c = new T.Vector3(), q = new T.Vector3();
    const rsN = seg(rs, 4) + 1, tsN = seg(ts, 4);
    for (let i = 0; i <= tsN; i++) {
      curve.getPointAt(i / tsN, c);
      const r = r0 + (r1 - r0) * (i / tsN);
      for (let j = 0; j < rsN; j++) { const k = i * rsN + j; q.fromBufferAttribute(pos, k).sub(c).multiplyScalar(r).add(c); pos.setXYZ(k, q.x, q.y, q.z); }
    }
    g.computeVertexNormals();
    return g;
  }

  // ---------- 遮罩图：袍身（u 0–0.75）、袖子（右上角）、素色块（右下角） ----------
  const PROF = {
    qi: [[0.001, 0.065], [0.258, 0.065], [0.27, 0.086], [0.262, 0.14], [0.24, 0.26], [0.218, 0.38], [0.205, 0.48], [0.205, 0.57], [0.203, 0.64], [0.19, 0.7], [0.16, 0.75], [0.11, 0.786], [0.074, 0.806]],
    man: [[0.001, 0.06], [0.25, 0.06], [0.258, 0.08], [0.252, 0.14], [0.236, 0.28], [0.218, 0.4], [0.21, 0.5], [0.214, 0.6], [0.21, 0.66], [0.195, 0.71], [0.16, 0.755], [0.11, 0.79], [0.078, 0.806]],
    short: [[0.001, 0.2], [0.238, 0.2], [0.246, 0.22], [0.238, 0.28], [0.222, 0.38], [0.21, 0.48], [0.214, 0.6], [0.21, 0.66], [0.195, 0.71], [0.16, 0.755], [0.11, 0.79], [0.078, 0.806]],
    surcoat: [[0.224, 0.27], [0.234, 0.285], [0.228, 0.36], [0.223, 0.46], [0.226, 0.56], [0.224, 0.64], [0.212, 0.7], [0.176, 0.75], [0.122, 0.79], [0.086, 0.81]],
    gown: [[0.001, 0.04], [0.3, 0.04], [0.306, 0.07], [0.288, 0.16], [0.252, 0.3], [0.21, 0.44], [0.176, 0.56], [0.164, 0.6], [0.168, 0.64], [0.165, 0.69], [0.15, 0.74], [0.11, 0.78], [0.074, 0.805]],
    coat: [[0.001, 0.2], [0.245, 0.2], [0.252, 0.22], [0.24, 0.32], [0.222, 0.44], [0.212, 0.54], [0.215, 0.62], [0.21, 0.68], [0.19, 0.72], [0.15, 0.76], [0.1, 0.79], [0.076, 0.806]],
    frock: [[0.001, 0.2], [0.29, 0.2], [0.3, 0.225], [0.275, 0.29], [0.225, 0.39], [0.172, 0.46], [0.158, 0.5], [0.16, 0.55], [0.15, 0.6], [0.12, 0.64], [0.072, 0.665]],
  };
  const maskCache = new Map();
  // 轮廓的弧长参数：高度 y → v（从下往上第一次越过 y 的位置）、该高度的半径、总弧长（画团花时换算比例）
  function profInfo(prof) {
    const cu = new T.SplineCurve(prof.map(([r, y]) => new T.Vector2(r, y))), sp = cu.getSpacedPoints(200), L = cu.getLength();
    const at = y => {
      for (let j = 1; j < sp.length; j++) if (sp[j].y >= y && sp[j - 1].y < y) return [j - 1 + (y - sp[j - 1].y) / (sp[j].y - sp[j - 1].y), j];
      return y <= sp[0].y ? [0, 0] : [sp.length - 1, sp.length - 1];
    };
    return { L, vAt: y => at(y)[0] / (sp.length - 1), rAt: y => Math.max(0.1, sp[at(y)[1]].x) };
  }
  function maskTex(style, profName) {
    const key = quality + style + profName;
    if (maskCache.has(key)) return maskCache.get(key);
    const S = quality === 'high' ? 1024 : 512, BW = S * 0.75, cv = document.createElement('canvas');
    cv.width = cv.height = S;
    let g = cv.getContext('2d'); // 画彩绣层时临时换成另一张画布
    const { vAt, rAt, L } = profInfo(PROF[profName]);
    const X = u => u * BW, Y = v => (1 - v) * S, YH = y => Y(vAt(y));
    const BASE = '#0000c8', TRIM = '#ff00c8', GOLD = '#00ffc8';
    g.fillStyle = BASE; g.fillRect(0, 0, S, S);
    g.lineCap = g.lineJoin = 'round';
    // 织纹：小团花点点（B 通道明暗）
    const weave = (lite, dark, step) => {
      for (let y = step / 2; y < S; y += step) for (let x = step / 2 + ((y / step) % 2) * step / 2; x < BW; x += step) {
        g.fillStyle = lite;
        for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2 + 0.6; g.beginPath(); g.arc(x + Math.cos(a) * step * 0.09, y + Math.sin(a) * step * 0.09, step * 0.07, 0, 7); g.fill(); }
        g.fillStyle = dark; g.beginPath(); g.arc(x, y, step * 0.04, 0, 7); g.fill();
      }
    };
    const EMB = '#0000ff', EMBT = '#ff00ff'; // 浅色绣线：B 满（底色上用 EMB，镶边上用 EMBT）
    const petals = (x, y, r, c) => { // 五瓣小花，金色花心
      g.fillStyle = c;
      for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2 - Math.PI / 2; g.beginPath(); g.arc(x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.6, r * 0.48, 0, 7); g.fill(); }
      g.fillStyle = GOLD; g.beginPath(); g.arc(x, y, r * 0.26, 0, 7); g.fill();
    };
    const band = (y0, y1, gold = true, meander = false) => { // 一道横镶边（袍底、袖口），金线（或白线）压边，可带回纹或一排小花
      const a = YH(y1), b = y0 <= 0.07 ? S : YH(y0);
      g.fillStyle = TRIM; g.fillRect(0, a, BW, b - a);
      if (!gold) return;
      g.strokeStyle = gold === 'w' ? EMBT : GOLD; g.lineWidth = S * (gold === 'w' ? 0.005 : 0.004);
      for (const yy of [a + S * 0.006, b - S * 0.006]) { g.beginPath(); g.moveTo(0, yy); g.lineTo(BW, yy); g.stroke(); }
      if (meander === 'flower') {
        const ym = (y0 + y1) / 2, n = 22;
        for (let k = 0; k < n; k++) roundel((k + 0.5) / n, ym, 0.021, () => petals(0, 0, 1, EMBT));
      } else if (meander) {
        const h = (b - a) * 0.42, cy = (a + b) / 2, st = h * 1.4;
        g.lineWidth = S * 0.003;
        for (let x = 0; x < BW; x += st) { g.beginPath(); g.moveTo(x, cy + h / 2); g.lineTo(x, cy - h / 2); g.lineTo(x + st * 0.7, cy - h / 2); g.lineTo(x + st * 0.7, cy + h * 0.1); g.lineTo(x + st * 0.3, cy + h * 0.1); g.lineTo(x + st * 0.3, cy - h * 0.15); g.stroke(); }
      }
    };
    const lapel = (w, gold) => { // 大襟：从领口正中弯到右腋下，再顺右侧直下到底摆
      const path = () => { g.beginPath(); g.moveTo(X(0.5), YH(0.83)); g.bezierCurveTo(X(0.47), YH(0.72), X(0.36), YH(0.7), X(0.3), YH(0.64)); g.lineTo(X(0.292), YH(0.06)); };
      if (gold) { g.strokeStyle = gold === 'w' ? EMB : GOLD; g.lineWidth = w + S * 0.012; path(); g.stroke(); }
      g.strokeStyle = TRIM; g.lineWidth = w; path(); g.stroke();
    };
    const collar = () => { g.fillStyle = TRIM; g.fillRect(0, 0, BW, YH(0.79)); };
    const roundel = (u, y, r, draw) => { // 团花 / 龙纹：按袍面真实比例画圆
      const kx = BW / (Math.PI * 2 * rAt(y)), ky = S / L;
      g.save(); g.translate(X(u), YH(y)); g.scale(kx * r, ky * r); draw(); g.restore();
    };
    const flowerMed = () => { // 团花：外圈 + 八瓣
      g.strokeStyle = GOLD; g.lineWidth = 0.09; g.beginPath(); g.arc(0, 0, 0.92, 0, 7); g.stroke();
      g.fillStyle = GOLD;
      for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; g.beginPath(); g.ellipse(Math.cos(a) * 0.45, Math.sin(a) * 0.45, 0.26, 0.13, a, 0, 7); g.fill(); }
      g.beginPath(); g.arc(0, 0, 0.18, 0, 7); g.fill();
    };
    const plum = flip => () => { // 折枝梅：一根弯枝（比底色深一点）、两根小枝、五朵花、三个花苞
      g.save(); g.scale(flip ? -1 : 1, 1);
      g.strokeStyle = '#000064'; g.lineCap = 'round';
      g.lineWidth = 0.075; g.beginPath(); g.moveTo(-0.9, 0.8); g.bezierCurveTo(-0.45, 0.45, -0.05, 0.15, 0.55, -0.6); g.stroke();
      g.lineWidth = 0.05; g.beginPath(); g.moveTo(-0.35, 0.35); g.quadraticCurveTo(-0.2, -0.1, -0.42, -0.5); g.stroke();
      g.beginPath(); g.moveTo(0.12, -0.08); g.quadraticCurveTo(0.42, 0.06, 0.72, 0.02); g.stroke();
      for (const [x, y, k] of [[0.55, -0.6, 1], [-0.42, -0.5, 0.85], [0.72, 0.02, 0.8], [-0.02, 0.1, 0.95], [-0.66, 0.6, 0.72]]) petals(x, y, 0.21 * k, EMB);
      g.fillStyle = EMB;
      for (const [x, y] of [[0.3, -0.4], [-0.55, 0.12], [0.45, 0.16]]) { g.beginPath(); g.arc(x, y, 0.065, 0, 7); g.fill(); }
      g.restore();
    };
    const phoenixRing = () => { // 团凤的金圈（凤本身在彩绣层）
      g.strokeStyle = GOLD; g.lineWidth = 0.07;
      g.beginPath(); g.arc(0, 0, 0.95, 0, 7); g.stroke();
    };
    // 团纹位置 [u, 高度, 半径（米）]：前后各一个大的，两侧中间各一个（右侧让开大襟），下面一排小的
    const PH_SPOTS = [[0.5, 0.6, 0.1], [0, 0.6, 0.1], [1, 0.6, 0.1], [0.21, 0.46, 0.075], [0.77, 0.46, 0.075], [0.5, 0.33, 0.07], [0, 0.33, 0.07], [1, 0.33, 0.07]];
    const DR_SPOTS = [[0.5, 0.58, 0.1], [0, 0.58, 0.1], [1, 0.58, 0.1], [0.21, 0.42, 0.072], [0.77, 0.42, 0.072]];
    const dragonColor = () => { // 彩绣团龙：金身盘一圈、正面龙头在当中、额前一颗红火珠、身上几簇红火苗、四只爪
      const coil = () => { g.beginPath(); g.moveTo(0.5, 0.62); g.bezierCurveTo(0.95, 0.1, 0.55, -0.62, 0.02, -0.64); g.bezierCurveTo(-0.6, -0.64, -0.8, 0.05, -0.42, 0.44); g.bezierCurveTo(-0.15, 0.72, 0.28, 0.58, 0.2, 0.22); g.bezierCurveTo(0.15, 0.06, 0.02, 0.02, 0, 0.05); };
      const flame = (x, y, a, s) => { g.save(); g.translate(x, y); g.rotate(a); g.scale(s, s); g.fillStyle = '#d8482f'; g.beginPath(); g.moveTo(-0.1, 0.05); g.quadraticCurveTo(-0.06, -0.1, 0, -0.2); g.quadraticCurveTo(0.02, -0.08, 0.06, -0.12); g.quadraticCurveTo(0.08, -0.02, 0.1, 0.05); g.closePath(); g.fill(); g.restore(); };
      for (const [x, y, a] of [[0.8, -0.32, 0.9], [0.32, -0.78, 0.2], [-0.4, -0.74, -0.3], [-0.8, -0.1, -1.2], [-0.6, 0.56, -2.3], [0.72, 0.38, 2.0]]) flame(x, y, a, 1.1);
      g.strokeStyle = '#7a4c10'; g.lineWidth = 0.21; coil(); g.stroke();
      g.strokeStyle = '#efbf3e'; g.lineWidth = 0.155; coil(); g.stroke();
      g.strokeStyle = '#c4861c'; g.lineWidth = 0.04; g.setLineDash([0.045, 0.05]); coil(); g.stroke(); g.setLineDash([]);
      for (const [x, y, a] of [[0.72, -0.12, 0.3], [-0.66, 0.02, 2.8], [0.32, 0.62, 1.6], [-0.22, -0.66, -1.4]]) { // 爪：三个尖
        g.save(); g.translate(x, y); g.rotate(a); g.strokeStyle = '#7a4c10'; g.lineWidth = 0.05;
        for (const k of [-1, 0, 1]) { g.beginPath(); g.moveTo(0, 0); g.lineTo(0.14, k * 0.07); g.stroke(); }
        g.strokeStyle = '#efbf3e'; g.lineWidth = 0.028; for (const k of [-1, 0, 1]) { g.beginPath(); g.moveTo(0, 0); g.lineTo(0.13, k * 0.065); g.stroke(); }
        g.restore();
      }
      g.fillStyle = '#d23a2e'; g.beginPath(); g.arc(0, -0.38, 0.09, 0, 7); g.fill(); // 火珠
      g.fillStyle = '#f6c24a'; g.beginPath(); g.arc(-0.03, -0.41, 0.03, 0, 7); g.fill();
      flame(0.1, -0.4, 0.9, 0.7); flame(-0.1, -0.4, -0.9, 0.7);
      for (const sd of [-1, 1]) { // 龙角、两边的火苗
        g.strokeStyle = '#7a4c10'; g.lineWidth = 0.07; g.beginPath(); g.moveTo(sd * 0.08, -0.1); g.quadraticCurveTo(sd * 0.18, -0.2, sd * 0.24, -0.32); g.stroke();
        g.strokeStyle = '#efbf3e'; g.lineWidth = 0.04; g.beginPath(); g.moveTo(sd * 0.08, -0.1); g.quadraticCurveTo(sd * 0.18, -0.2, sd * 0.24, -0.32); g.stroke();
        flame(sd * 0.25, 0.02, sd * 1.6, 0.9);
      }
      g.fillStyle = '#7a4c10'; g.beginPath(); g.ellipse(0, 0.02, 0.21, 0.18, 0, 0, 7); g.fill(); // 龙头
      g.fillStyle = '#efbf3e'; g.beginPath(); g.ellipse(0, 0.02, 0.18, 0.15, 0, 0, 7); g.fill();
      g.fillStyle = '#d23a2e'; g.beginPath(); g.ellipse(0, 0.11, 0.1, 0.045, 0, 0, 7); g.fill();
      for (const sd of [-1, 1]) {
        g.fillStyle = '#ffffff'; g.beginPath(); g.arc(sd * 0.075, -0.02, 0.045, 0, 7); g.fill();
        g.fillStyle = '#16131a'; g.beginPath(); g.arc(sd * 0.075, -0.015, 0.024, 0, 7); g.fill();
        g.strokeStyle = '#7a4c10'; g.lineWidth = 0.022; g.beginPath(); g.moveTo(sd * 0.12, 0.09); g.bezierCurveTo(sd * 0.3, 0.12, sd * 0.36, 0.26, sd * 0.48, 0.2); g.stroke(); // 龙须
      }
    };
    // 以下几个 …Color 只在彩绣层上画，用真颜色
    const phoenixColor = () => { // 彩绣团凤：红身金胸、红绿蓝三层翅、三根带翎眼的长尾、回首、金冠
      const feather = (x, y, len, wid, ang, c, tip) => {
        g.save(); g.translate(x, y); g.rotate(ang);
        g.fillStyle = c; g.beginPath(); g.moveTo(0, -wid); g.quadraticCurveTo(len * 0.6, -wid * 1.3, len, 0); g.quadraticCurveTo(len * 0.6, wid * 1.3, 0, wid); g.closePath(); g.fill();
        if (tip) { g.fillStyle = tip; g.beginPath(); g.moveTo(len * 0.64, -wid * 0.95); g.quadraticCurveTo(len * 0.86, -wid * 0.62, len, 0); g.quadraticCurveTo(len * 0.86, wid * 0.62, len * 0.64, wid * 0.95); g.closePath(); g.fill(); }
        g.restore();
      };
      for (const [ex, ey, c] of [[0.66, 0.5, '#2f6fb3'], [0.22, 0.8, '#c8402f'], [-0.3, 0.7, '#3a8f66']]) { // 尾翎：白芯，末端翎眼
        const path = () => { g.beginPath(); g.moveTo(0.1, 0.08); g.bezierCurveTo(0.42, 0.18, ex + 0.05, ey - 0.42, ex, ey); };
        g.strokeStyle = c; g.lineWidth = 0.13; path(); g.stroke();
        g.strokeStyle = '#f4efe4'; g.lineWidth = 0.035; path(); g.stroke();
        g.fillStyle = '#e9b545'; g.beginPath(); g.ellipse(ex, ey, 0.14, 0.11, 0.5, 0, 7); g.fill();
        g.fillStyle = c; g.beginPath(); g.ellipse(ex, ey, 0.095, 0.07, 0.5, 0, 7); g.fill();
        g.fillStyle = '#1e2847'; g.beginPath(); g.arc(ex, ey, 0.04, 0, 7); g.fill();
      }
      for (const [sd, sc] of [[1, 1], [-1, 0.72]]) { // 右上一扇大翅、左边一扇小翅：外红、中绿、里蓝，羽尖白
        for (const [c, l, tip] of [['#c8402f', 0.66, '#f4efe4'], ['#3a8f66', 0.52, '#f4efe4'], ['#2f6fb3', 0.38, null]]) {
          for (let k = 0; k < 4; k++) feather(0.08 * sd, -0.08, l * sc, 0.075 * sc, sd > 0 ? -1.35 + k * 0.28 : Math.PI + 1.35 - k * 0.28, c, tip);
        }
      }
      g.fillStyle = '#c8372d'; g.beginPath(); g.ellipse(0.04, 0.02, 0.21, 0.15, -0.5, 0, 7); g.fill();
      g.fillStyle = '#efb43c'; g.beginPath(); g.ellipse(-0.04, 0.05, 0.11, 0.08, -0.5, 0, 7); g.fill();
      g.strokeStyle = '#c8372d'; g.lineWidth = 0.13; g.beginPath(); g.moveTo(-0.02, -0.02); g.bezierCurveTo(-0.12, -0.3, -0.42, -0.25, -0.42, -0.5); g.stroke();
      g.fillStyle = '#c8372d'; g.beginPath(); g.arc(-0.44, -0.54, 0.12, 0, 7); g.fill();
      g.fillStyle = '#efb43c'; g.beginPath(); g.moveTo(-0.54, -0.58); g.lineTo(-0.72, -0.52); g.lineTo(-0.54, -0.49); g.closePath(); g.fill();
      for (let k = 0; k < 3; k++) { g.beginPath(); g.arc(-0.42 + k * 0.09, -0.72 - k * 0.025, 0.05, 0, 7); g.fill(); }
      g.fillStyle = '#f4efe4'; g.beginPath(); g.arc(-0.47, -0.56, 0.04, 0, 7); g.fill();
      g.fillStyle = '#1e2847'; g.beginPath(); g.arc(-0.48, -0.56, 0.022, 0, 7); g.fill();
    };
    const cloudColor = c => () => { // 五彩祥云：三团云头、一道云尾，浅色勾出云卷
      g.fillStyle = c;
      for (const [x, y, r] of [[-0.38, 0.08, 0.3], [0.02, -0.12, 0.38], [0.42, 0.06, 0.3]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
      g.beginPath(); g.moveTo(-0.62, 0.22); g.quadraticCurveTo(0, 0.48, 0.66, 0.2); g.lineTo(0.62, 0.32); g.quadraticCurveTo(0, 0.62, -0.64, 0.34); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(255,250,240,0.85)'; g.lineWidth = 0.07;
      for (const [x, y, r] of [[-0.38, 0.08, 0.15], [0.02, -0.12, 0.2], [0.42, 0.06, 0.15]]) { g.beginPath(); g.arc(x, y, r, Math.PI * 0.9, Math.PI * 2.4); g.stroke(); }
    };
    const CLOUD_C = ['#c8402f', '#2f6fb3', '#3a8f66', '#e2a93a', '#7a4f8e'];
    const shouAt = (u, y, r) => { // 团寿：圆框里一个「寿」字（按袍面比例压扁）
      const rx = (BW / (Math.PI * 2 * rAt(y))) * r, ry = (S / L) * r, cx = X(u), cy = YH(y);
      g.strokeStyle = GOLD; g.fillStyle = GOLD; g.lineWidth = Math.max(2, ry * 0.08);
      g.beginPath(); g.ellipse(cx, cy, rx * 0.95, ry * 0.95, 0, 0, 7); g.stroke();
      g.save(); g.translate(cx, cy); g.scale(rx / ry, 1);
      g.font = `900 ${Math.round(ry * 1.3)}px "STKaiti", "KaiTi", "Kaiti SC", "PingFang SC", "Noto Serif SC", serif`;
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('寿', 0, ry * 0.06);
      g.restore();
    };
    // 海水江崖的版式（遮罩、彩绣层共用）。袍子的贴图一直画到袍底中心，看得见的只有 a（镶边上沿）到 e（底摆边）这一截：
    // 上面四成是浪（平水），下面是斜着的立水；石峰从立水里拔起，高过浪头。横向一像素比竖向长，圆和斜度都按真实比例折算
    const seaGeo = top => {
      const a = YH(top), e = YH(0.07), Hv = e - a, kx = BW / (Math.PI * 2 * rAt(0.12)), ky = S / L, w = a + Hv * 0.42;
      const wr = Hv * 0.13, wx = wr * kx / ky, n = Math.max(8, Math.round(BW / (wx * 2.1)));
      return { a, e, Hv, w, kx, st: BW / 42, sl: (e - w) * (kx / ky) * 0.9, wr, wx, n, ws: BW / n };
    };
    const spire = (cx, base, ap, hw) => { // 一座石峰：两边微凹、峰顶圆一点
      const hgt = base - ap;
      g.beginPath();
      g.moveTo(cx - hw, base);
      g.quadraticCurveTo(cx - hw * 0.3, base - hgt * 0.45, cx - hw * 0.14, ap + hgt * 0.07);
      g.quadraticCurveTo(cx, ap - hgt * 0.03, cx + hw * 0.14, ap + hgt * 0.07);
      g.quadraticCurveTo(cx + hw * 0.3, base - hgt * 0.45, cx + hw, base);
      g.closePath();
    };
    const peakSet = (G, draw) => { // 前后左右五组，每组两座矮的在后、一座高的在前
      const base = G.a + G.Hv * 0.86;
      for (const u of [0, 0.25, 0.5, 0.75, 1]) {
        const big = u !== 0.25 && u !== 0.75, cx = X(u), hw = (big ? 0.028 : 0.02) * G.kx;
        for (const [dx, ap, k] of [[-1.05, G.a + G.Hv * 0.12, 0.6], [1.05, G.a + G.Hv * 0.22, 0.56], [0, G.a - G.Hv * (big ? 0.4 : 0.12), 1]]) {
          spire(cx + dx * hw, base, ap, hw * k);
          draw(cx + dx * hw, base, ap, hw * k);
        }
      }
    };
    const seaLines = (G, x) => { g.beginPath(); g.moveTo(x, S); g.lineTo(x, G.e); g.lineTo(x + G.sl, G.w); };
    const sea = (top) => { // 海水江崖（遮罩）：整片镶边色，金线勾出立水、浪头和石峰；颜色在彩绣层
      const G = seaGeo(top);
      g.fillStyle = TRIM; g.fillRect(0, G.a, BW, S - G.a);
      g.strokeStyle = GOLD; g.lineWidth = S * 0.0032;
      for (let k = -12; k < 54; k++) { seaLines(G, k * G.st); g.stroke(); }
      g.fillStyle = TRIM; g.fillRect(0, G.a, BW, G.w - G.a);
      g.lineWidth = S * 0.003;
      for (let row = 0; row < 2; row++) for (let k = -1; k <= G.n; k++) { g.beginPath(); g.ellipse(k * G.ws + row * G.ws / 2, G.a + G.Hv * (0.16 + row * 0.17), G.wx, G.wr, 0, Math.PI, 0); g.stroke(); }
      g.lineWidth = S * 0.004;
      for (const yy of [G.a + 2, G.w]) { g.beginPath(); g.moveTo(0, yy); g.lineTo(BW, yy); g.stroke(); }
      peakSet(G, () => { g.fillStyle = TRIM; g.fill(); g.strokeStyle = GOLD; g.lineWidth = S * 0.0032; g.stroke(); });
    };
    const seaColor = (top) => { // 海水江崖（彩绣层）：立水一道道换色，浪是深浅蓝加白浪花，石峰青绿带白色层理
      const G = seaGeo(top), PAL = ['#2a5aa0', '#7eb2dc', '#f3eee2', '#e5b444', '#c4402f', '#3b8b63'];
      for (let k = -12; k < 54; k++) {
        const x = k * G.st;
        g.fillStyle = PAL[((k % 6) + 6) % 6];
        g.beginPath(); g.moveTo(x, S); g.lineTo(x + G.st, S); g.lineTo(x + G.st, G.e); g.lineTo(x + G.st + G.sl, G.w); g.lineTo(x + G.sl, G.w); g.lineTo(x, G.e); g.closePath(); g.fill();
      }
      g.fillStyle = '#21497f'; g.fillRect(0, G.a, BW, G.w - G.a);
      for (let row = 0; row < 2; row++) for (let k = -1; k <= G.n; k++) {
        const cx = k * G.ws + row * G.ws / 2, cy = G.a + G.Hv * (0.16 + row * 0.17);
        g.fillStyle = row ? '#4f86c0' : '#86b9e0';
        g.beginPath(); g.ellipse(cx, cy, G.wx * 0.96, G.wr * 0.96, 0, Math.PI, 0); g.lineTo(cx + G.wx * 0.96, cy + G.wr * 0.55); g.lineTo(cx - G.wx * 0.96, cy + G.wr * 0.55); g.closePath(); g.fill();
        g.fillStyle = '#f4f8fb'; g.beginPath(); g.ellipse(cx - G.wx * 0.3, cy - G.wr * 0.5, G.wx * 0.2, G.wr * 0.18, 0, 0, 7); g.fill();
      }
      peakSet(G, (x, base, ap, hw) => {
        const gr = g.createLinearGradient(0, ap, 0, base);
        gr.addColorStop(0, '#62b08c'); gr.addColorStop(0.5, '#2f8078'); gr.addColorStop(1, '#264f8e');
        g.fillStyle = gr; g.fill();
        g.save(); g.clip();
        g.strokeStyle = 'rgba(236,246,240,0.7)'; g.lineWidth = Math.max(1, S * 0.0022);
        for (let k = 1; k < 4; k++) { const yy = ap + (base - ap) * (0.2 + k * 0.2); g.beginPath(); g.moveTo(x - hw, yy); g.quadraticCurveTo(x, yy - (base - ap) * 0.05, x + hw, yy); g.stroke(); }
        g.fillStyle = 'rgba(255,255,255,0.32)'; g.beginPath(); g.ellipse(x - hw * 0.38, ap * 0.6 + base * 0.4, hw * 0.16, (base - ap) * 0.3, 0.12, 0, 7); g.fill();
        g.restore();
      });
    };
    const badgeColor = u => { // 补子（彩绣层）：深蓝底、红日、彩云、白鹤立在石上、脚下三排浪
      const kx = BW / (Math.PI * 2 * rAt(0.6)), ky = S / L, w = 0.15 * kx, h = 0.15 * ky;
      const x = X(u) - w / 2 + w * 0.08, y = YH(0.6) - h / 2 + h * 0.08, iw = w * 0.84, ih = h * 0.84, P = (fx, fy) => [x + iw * fx, y + ih * fy];
      g.save(); g.beginPath(); g.rect(x, y, iw, ih); g.clip();
      g.fillStyle = '#1d2a4c'; g.fillRect(x, y, iw, ih);
      for (let row = 0; row < 3; row++) for (let k = -1; k < 8; k++) { g.fillStyle = ['#2f6fb3', '#5d93c9', '#9cc7e8'][row]; const [cx, cy] = P((k + (row % 2) * 0.5) / 6, 0.8 + row * 0.07); g.beginPath(); g.ellipse(cx, cy, iw * 0.09, ih * 0.06, 0, Math.PI, 0); g.lineTo(cx + iw * 0.09, cy + ih * 0.04); g.lineTo(cx - iw * 0.09, cy + ih * 0.04); g.fill(); }
      g.fillStyle = '#3a8f66'; { const [cx, cy] = P(0.42, 0.82); g.beginPath(); g.ellipse(cx, cy, iw * 0.17, ih * 0.09, 0, Math.PI, 0); g.fill(); }
      { const [cx, cy] = P(0.78, 0.2); g.fillStyle = '#e9b545'; g.beginPath(); g.ellipse(cx, cy, iw * 0.11, ih * 0.11, 0, 0, 7); g.fill(); g.fillStyle = '#d23a2e'; g.beginPath(); g.ellipse(cx, cy, iw * 0.085, ih * 0.085, 0, 0, 7); g.fill(); }
      for (const [fx, fy, c] of [[0.2, 0.16, '#c8402f'], [0.52, 0.1, '#3a8f66'], [0.88, 0.48, '#e2a93a']]) {
        const [cx, cy] = P(fx, fy);
        g.fillStyle = c;
        for (const [dx, dy, r] of [[-0.05, 0.01, 0.04], [0, -0.015, 0.05], [0.05, 0.01, 0.04]]) { g.beginPath(); g.ellipse(cx + iw * dx, cy + ih * dy, iw * r, ih * r, 0, 0, 7); g.fill(); }
      }
      const pt = (fx, fy) => { const [a, b] = P(fx, fy); return [a, b]; };
      g.strokeStyle = '#3a2a2a'; g.lineWidth = Math.max(1, iw * 0.018);
      g.beginPath(); g.moveTo(...pt(0.47, 0.66)); g.lineTo(...pt(0.45, 0.8)); g.stroke(); // 鹤腿
      g.fillStyle = '#1e1a1c'; { const [cx, cy] = pt(0.64, 0.62); g.beginPath(); g.ellipse(cx, cy, iw * 0.09, ih * 0.05, 0.4, 0, 7); g.fill(); } // 黑尾
      g.fillStyle = '#f6f2ea'; { const [cx, cy] = pt(0.47, 0.58); g.beginPath(); g.ellipse(cx, cy, iw * 0.19, ih * 0.1, -0.25, 0, 7); g.fill(); } // 身子
      { const [cx, cy] = pt(0.56, 0.44); g.beginPath(); g.ellipse(cx, cy, iw * 0.16, ih * 0.08, -0.9, 0, 7); g.fill(); g.fillStyle = '#1e1a1c'; g.beginPath(); g.ellipse(cx + iw * 0.09, cy - ih * 0.1, iw * 0.06, ih * 0.035, -0.9, 0, 7); g.fill(); } // 扬起的翅，翅尖黑
      g.strokeStyle = '#f6f2ea'; g.lineWidth = Math.max(1.5, iw * 0.035);
      g.beginPath(); g.moveTo(...pt(0.36, 0.55)); g.quadraticCurveTo(...pt(0.24, 0.42), ...pt(0.3, 0.3)); g.stroke(); // 长颈
      g.fillStyle = '#f6f2ea'; { const [cx, cy] = pt(0.3, 0.28); g.beginPath(); g.ellipse(cx, cy, iw * 0.045, ih * 0.04, 0, 0, 7); g.fill(); g.fillStyle = '#d23a2e'; g.beginPath(); g.ellipse(cx + iw * 0.01, cy - ih * 0.03, iw * 0.022, ih * 0.018, 0, 0, 7); g.fill(); }
      g.strokeStyle = '#5a4a3a'; g.lineWidth = Math.max(1, iw * 0.015); g.beginPath(); g.moveTo(...pt(0.27, 0.29)); g.lineTo(...pt(0.15, 0.33)); g.stroke(); // 鹤嘴
      g.restore();
    };
    // 袖子区（右上角）：u 0.75–1、v 0.5–1；袖口在下（v=0.5）
    const SX = u => BW + u * (S - BW), SY = v => (0.5 - 0.5 * v) * S;
    const cuff = (h, gold, lines = 2) => {
      g.fillStyle = TRIM; g.fillRect(BW, SY(h), S - BW, SY(0) - SY(h));
      if (!gold) return;
      g.strokeStyle = gold === 'w' ? EMBT : GOLD; g.lineWidth = S * 0.004;
      for (let k = 0; k < lines; k++) { const yy = SY(h * (0.2 + (0.65 * k) / Math.max(1, lines - 1))); g.beginPath(); g.moveTo(BW, yy); g.lineTo(S, yy); g.stroke(); }
    };
    if (style === 'qi' || style === 'rich') {
      weave('#0000e8', '#0000a8', S * 0.05);
      if (style === 'rich') {
        for (let row = 0; row < 3; row++) for (let k = 0; k < 6; k++) roundel((k + (row % 2) * 0.5) / 6 + 0.04, 0.3 + row * 0.17, 0.05, flowerMed);
        band(0.06, 0.2, true, true);
        lapel(S * 0.028, true);
        collar();
        cuff(0.3, true, 3);
      } else { // 1–3 档：撞色镶边压白线，袍面散绣几枝梅花，底边一排小花
        g.save(); g.beginPath(); g.rect(0, 0, BW, S); g.clip();
        for (const [u, y, r, f] of [[0.4, 0.3, 0.085, 0], [0.6, 0.25, 0.08, 1], [0.63, 0.46, 0.075, 1], [0.15, 0.45, 0.08, 1], [0.86, 0.29, 0.085, 0], [0.06, 0.25, 0.07, 0], [0.94, 0.52, 0.07, 1], [0.74, 0.62, 0.06, 0]]) roundel(u, y, r, plum(f));
        g.restore();
        band(0.06, 0.17, 'w', 'flower');
        lapel(S * 0.03, 'w');
        collar();
        cuff(0.3, 'w', 2);
      }
    } else if (style === 'dragon') {
      weave('#0000dc', '#0000b0', S * 0.06);
      for (const [u, y, r] of DR_SPOTS) roundel(u, y, r, phoenixRing); // 金圈；龙在彩绣层
      g.fillStyle = GOLD;
      for (let k = 0; k < 26; k++) { const u = (k * 0.381) % 1, y = 0.25 + ((k * 0.617) % 1) * 0.5; g.beginPath(); g.arc(X(u), YH(y), S * 0.006, 0, 7); g.fill(); }
      sea(0.22);
      lapel(S * 0.024, true);
      collar();
      cuff(0.22, true, 2);
    } else if (style === 'phoenix' || style === 'shou') { // 7–8 档团凤、9 档团寿：满身团纹、金点、海水江崖
      weave('#0000e0', '#0000b0', S * 0.055);
      for (const [u, y, r] of PH_SPOTS) style === 'phoenix' ? roundel(u, y, r, phoenixRing) : shouAt(u, y, r);
      g.fillStyle = GOLD;
      for (let k = 0; k < 30; k++) { const u = (k * 0.381) % 1, y = 0.26 + ((k * 0.617) % 1) * 0.48; g.beginPath(); g.arc(X(u), YH(y), S * 0.005, 0, 7); g.fill(); }
      sea(0.2);
      lapel(S * 0.026, true);
      collar();
      cuff(0.26, true, 3);
    } else if (style === 'buzi') { // 补服：对襟深色外褂，前后各一块补子
      weave('#0000d4', '#0000b8', S * 0.07);
      const sq = (u) => {
        const kx = BW / (Math.PI * 2 * rAt(0.6)), ky = S / L, w = 0.15 * kx, h = 0.15 * ky, x = X(u) - w / 2, y = YH(0.6) - h / 2;
        g.fillStyle = TRIM; g.fillRect(x, y, w, h);
        g.strokeStyle = GOLD; g.lineWidth = S * 0.006; g.strokeRect(x + w * 0.06, y + h * 0.06, w * 0.88, h * 0.88); // 金框；里面的日、鹤、云、浪在彩绣层
      };
      sq(0.5); sq(0.0); sq(1.0);
      g.strokeStyle = '#000060'; g.lineWidth = S * 0.006; g.beginPath(); g.moveTo(X(0.5), 0); g.lineTo(X(0.5), S); g.stroke();
      g.fillStyle = GOLD; for (const y of [0.74, 0.47, 0.37]) { g.beginPath(); g.arc(X(0.5), YH(y), S * 0.007, 0, 7); g.fill(); }
      g.fillStyle = TRIM; g.fillRect(0, YH(0.3), BW, S - YH(0.3));
      collar();
      cuff(0.22, true, 1);
    } else if (style === 'plain') {
      weave('#0000d8', '#0000b4', S * 0.06);
      band(0.06, 0.11, false);
      lapel(S * 0.02, false);
      collar();
      cuff(0.16, false);
    } else if (style === 'gown' || style === 'frock') {
      const kid = style === 'frock';
      for (let y = 0; y < S; y += S * 0.03) for (let x = (y / (S * 0.03)) % 2 ? S * 0.015 : 0; x < BW; x += S * 0.03) { g.fillStyle = kid ? '#0000f4' : '#0000dc'; g.beginPath(); g.arc(x, y, S * (kid ? 0.007 : 0.004), 0, 7); g.fill(); }
      const wy = kid ? [0.455, 0.505] : [0.585, 0.628];
      g.fillStyle = TRIM; g.fillRect(0, YH(wy[1]), BW, YH(wy[0]) - YH(wy[1]));
      const hy = kid ? 0.28 : 0.13, a = YH(hy);
      g.fillStyle = TRIM; g.fillRect(0, a, BW, S - a);
      g.fillStyle = BASE; for (let x = 0; x < BW; x += S * 0.025) { g.beginPath(); g.arc(x + S * 0.0125, a, S * 0.0125, 0, Math.PI); g.fill(); }
      g.fillStyle = '#ff00ff'; for (let x = 0; x < BW; x += S * 0.02) { g.beginPath(); g.arc(x, a + (S - a) * 0.5, S * 0.004, 0, 7); g.fill(); }
      g.fillStyle = TRIM; g.fillRect(0, 0, BW, YH(kid ? 0.635 : 0.77));
      cuff(0.2, false);
    } else if (style === 'coat' || style === 'redcoat') { // 洋式长外套：前襟露出马甲，金扣，金边，口袋盖
      const rc = style === 'redcoat'; // the redcoat: cuffs and pocket flaps in a darker shade of the coat, no gold edging
      weave('#0000d0', '#0000b8', S * 0.08);
      g.fillStyle = TRIM; g.beginPath();
      g.moveTo(X(0.47), 0); g.lineTo(X(0.53), 0); g.lineTo(X(0.545), YH(0.45)); g.lineTo(X(0.6), S); g.lineTo(X(0.4), S); g.lineTo(X(0.455), YH(0.45)); g.closePath(); g.fill();
      g.strokeStyle = GOLD; g.lineWidth = S * 0.005;
      if (!rc) { for (const sd of [-1, 1]) { g.beginPath(); g.moveTo(X(0.5 + sd * 0.03), 0); g.lineTo(X(0.5 + sd * 0.045), YH(0.45)); g.lineTo(X(0.5 + sd * 0.1), S); g.stroke(); }
      g.beginPath(); g.moveTo(0, S - S * 0.012); g.lineTo(BW, S - S * 0.012); g.stroke(); }
      g.fillStyle = GOLD;
      for (const sd of [-1, 1]) for (let k = 0; k < 6; k++) { g.beginPath(); g.arc(X(0.5 + sd * (0.06 + k * 0.004)), YH(0.72 - k * 0.07), S * 0.007, 0, 7); g.fill(); }
      for (const sd of [-1, 1]) { const x = X(0.5 + sd * 0.13), y = YH(0.4); g.fillStyle = rc ? '#0000a4' : TRIM; g.fillRect(x - S * 0.035, y, S * 0.07, S * 0.025); if (!rc) { g.strokeStyle = GOLD; g.strokeRect(x - S * 0.035, y, S * 0.07, S * 0.025); } }
      collar();
      g.fillStyle = rc ? '#0000a4' : TRIM; g.fillRect(BW, SY(0.32), S - BW, SY(0) - SY(0.32));
      g.strokeStyle = GOLD; g.lineWidth = S * 0.004; if (!rc) g.strokeRect(BW + 2, SY(0.32), S - BW - 4, SY(0) - SY(0.32) - 2);
      g.fillStyle = GOLD; for (let k = 0; k < 3; k++) { g.beginPath(); g.arc(SX(0.5), SY(0.08 + k * 0.08), S * 0.006, 0, 7); g.fill(); }
    }
    g.fillStyle = BASE; g.fillRect(BW + 2, S * 0.5 + 2, S - BW - 4, S * 0.5 - 4); // 素色块
    // ---------- 彩绣层：遮罩只能分出底色、镶边、金线三样，五彩的团凤、海水江崖、祥云、补子另画一张真颜色的图，
    // 着色时盖在底色上（预乘透明度，远处缩小时边缘不发黑），金线仍压在最上面 ----------
    let emb = null;
    if (style === 'phoenix' || style === 'shou' || style === 'dragon' || style === 'buzi') {
      const ce = document.createElement('canvas');
      ce.width = ce.height = S;
      const gm = g;
      g = ce.getContext('2d');
      g.lineCap = g.lineJoin = 'round';
      g.save(); g.beginPath(); g.rect(0, 0, BW, S); g.clip(); // 只画袍身，袖子和素色块留空
      if (style === 'buzi') for (const u of [0.5, 0, 1]) badgeColor(u);
      else {
        seaColor(style === 'dragon' ? 0.22 : 0.2);
        if (style === 'phoenix') for (const [u, y, r] of PH_SPOTS) roundel(u, y, r * 0.9, phoenixColor);
        if (style === 'dragon') for (const [u, y, r] of DR_SPOTS) roundel(u, y, r * 0.9, dragonColor);
        const CL = style === 'dragon'
          ? [[0.36, 0.45], [0.64, 0.45], [0.11, 0.4], [0.89, 0.4], [0.36, 0.29], [0.64, 0.29], [0.5, 0.37], [0.12, 0.74], [0.64, 0.74], [0.88, 0.74]]
          : [[0.36, 0.46], [0.64, 0.46], [0.11, 0.42], [0.89, 0.42], [0.36, 0.27], [0.64, 0.27], [0.12, 0.76], [0.64, 0.74], [0.88, 0.76]];
        CL.forEach(([u, y], k) => roundel(u, y, 0.045, cloudColor(CLOUD_C[k % CLOUD_C.length])));
      }
      g.restore();
      g = gm;
      emb = new T.CanvasTexture(ce);
      emb.colorSpace = T.SRGBColorSpace;
      emb.premultiplyAlpha = true;
      emb.anisotropy = 4;
      emb.wrapS = emb.wrapT = T.ClampToEdgeWrapping;
    }
    const tex = new T.CanvasTexture(cv);
    tex.anisotropy = 4;
    tex.wrapS = tex.wrapT = T.ClampToEdgeWrapping;
    tex.userData.emb = emb;
    maskCache.set(key, tex);
    return tex;
  }

  // ---------- 脸：画布图集，5 列眼睛（睁/眨/笑/闭紧/瞪圆）× 4 行嘴（抿笑/小张/大张/撇嘴） ----------
  const FACE = {
    girl: { ew: 0.2, eh: 0.33, ey: 0.44, bh: 1.3, irx: 0.84, br: 27, by: 0.31, bx: 0.285, my: 0.24, low: 0, crease: 0.4, iris: ['#1c0e0b', '#4a2a1e', '#a0704c'], lash: '#2a1a1e', lw: 1, flick: 1, brow: '#6a4436', bw: 0.8, blush: 0.6, mouth: '#a8434a' },
    maid: { ew: 0.19, eh: 0.31, ey: 0.44, bh: 1.32, irx: 0.82, br: 26, by: 0.31, bx: 0.285, my: 0.24, low: 0, crease: 0.5, iris: ['#2a1810', '#7a4a2c', '#d8a466'], lash: '#2e1e1e', lw: 0.9, flick: 0.6, brow: '#7a5040', bw: 0.85, blush: 0.6, mouth: '#b04a4e' },
    noble: { ew: 0.195, eh: 0.29, ey: 0.45, bh: 1.34, irx: 0.78, br: 25, by: 0.315, bx: 0.285, my: 0.245, iris: ['#1c0c14', '#5a2840', '#b0708a'], lash: '#1e1018', lw: 1.2, flick: 1.8, brow: '#3c2630', bw: 0.75, blush: 0.38, mouth: '#a8343e', lip: '#c8323f' },
    dowager: { ew: 0.165, eh: 0.215, lid: 0.32, iris: ['#160c0c', '#3e2620', '#7a5a46'], lash: '#22161a', lw: 1, flick: 1.1, brow: '#4a3e40', bw: 0.75, blush: 0.18, mouth: '#8a3a46', lip: '#a33848', lines: 1 },
    elder: { ew: 0.175, eh: 0.27, ey: 0.47, bh: 1.18, irx: 0.8, sly: 0.12, stern: 1, slant: 0.04, iris: ['#160e0c', '#3a2620', '#6a4a3a'], lash: '#2a1e1c', lw: 1.1, flick: 0, brow: '#4a4448', bw: 2.9, barch: 0.1, bfill: 1, hatch: 0, blush: 0.22, mouth: '#8a4448', frown: 1, lines: 1 },
    man: { ew: 0.186, eh: 0.312, ey: 0.45, bh: 1.12, irx: 0.8, br: 24, by: 0.315, bx: 0.29, iris: ['#1a0f0c', '#4a2e22', '#8a6044'], lash: '#1c1414', lw: 1.05, flick: 0.12, brow: '#221714', bw: 3.2, barch: 0.14, bfill: 1, hatch: 0, blush: 0.26, mouth: '#8a4a42' },
    emperor: { ew: 0.19, eh: 0.318, ey: 0.45, bh: 1.1, irx: 0.8, br: 24, by: 0.315, bx: 0.29, iris: ['#170c08', '#5a3418', '#b67e3e'], lash: '#1a100e', lw: 1.12, flick: 0.25, brow: '#1a1210', bw: 4.1, barch: 0.07, bfill: 1, hatch: 0, blush: 0.24, mouth: '#8a4440' }, // thick level brows as in his portrait
    lord: { ew: 0.18, eh: 0.285, ey: 0.45, bh: 1.1, irx: 0.78, lid: 0.32, iris: ['#160c0c', '#3a2418', '#6e4a32'], lash: '#1e1414', lw: 1.05, flick: 0, brow: '#1e1614', bw: 3.35, barch: 0.1, bfill: 1, hatch: 0, stern: 1, blush: 0.14, mouth: '#7e4440' },
    sly: { ew: 0.19, eh: 0.3, ey: 0.45, bh: 1.1, irx: 0.8, br: 24, by: 0.315, bx: 0.29, sly: 0.1, stern: 1, slant: 0.3, iris: ['#160c0a', '#3e2418', '#7a5236'], lash: '#141010', lw: 1.25, flick: 0, brow: '#141012', bw: 4.1, barch: 0, bfill: 1, hatch: 0, blush: 0.2, mouth: '#8a4a42' },
    doctor: { ew: 0.17, eh: 0.255, ey: 0.45, bh: 1.18, lid: 0.4, iris: ['#1a1010', '#4a3022', '#7a5a40'], lash: '#2a1e1a', lw: 0.95, flick: 0, brow: '#7e7e88', bw: 3.7, barch: 0.16, bfill: 1, hatch: 0, blush: 0.18, mouth: '#8a4a42', lines: 1 },
    oldman: { ew: 0.15, eh: 0.205, lid: 0.3, iris: ['#1a1010', '#3a2a22', '#6a5040'], lash: '#3a2e2a', lw: 0.85, flick: 0, brow: '#b4aea4', bw: 2.9, barch: 0.14, bfill: 1, hatch: 0, blush: 0.14, mouth: '#7a4440', lines: 1 },
    west_w: { ew: 0.19, eh: 0.31, ey: 0.44, bh: 1.32, irx: 0.8, br: 26, by: 0.31, bx: 0.285, my: 0.24, iris: ['#14213a', '#3a6aa8', '#9ccbee'], lash: '#2e1e1a', lw: 1.05, flick: 1.2, brow: '#8a5a3a', bw: 0.8, blush: 0.42, mouth: '#b8505c', lip: '#d0606c' },
    west_m: { ew: 0.18, eh: 0.3, ey: 0.45, bh: 1.15, irx: 0.8, br: 24, by: 0.315, bx: 0.29, iris: ['#16202e', '#3f5f80', '#8fb0c8'], lash: '#2a2220', lw: 1, flick: 0.1, brow: '#8a7a68', bw: 2.85, barch: 0.16, bfill: 1, hatch: 0, blush: 0.24, mouth: '#9a5048' },
    child: { ew: 0.205, eh: 0.34, ey: 0.44, bh: 1.28, irx: 0.8, br: 27, by: 0.31, bx: 0.29, my: 0.235, iris: ['#13243c', '#3d76b8', '#a6d4f4'], lash: '#3a2818', lw: 0.85, flick: 0.5, brow: '#c89a50', bw: 0.8, blush: 0.62, mouth: '#c0505a', freckles: 1 },
    ghost: { ghost: 1, ew: 0.23, eh: 0.36, ex: 0.2, ey: 0.56, by: 0.41, bx: 0.31, my: 0.36, blush: 0.85, mouth: '#4a3a5a' },
    dummy: { dummy: 1, ew: 0.1, eh: 0.1, blush: 0, mouth: '#3a2416' },
  };
  FACE.west_d = { ...FACE.west_m, iris: ['#100b0a', '#3a2a24', '#6e564a'], brow: '#231c1a', bw: 3.1 }; // dark eyes and brows (the redcoat and the gardener, as in their portraits)
  const faceCache = new Map();
  function paintFace(g, st, eyes, mouth) {
    const P = FACE[st];
    const U = u => u * 256, V = v => (1 - v) * 192;
    g.lineCap = g.lineJoin = 'round';
    // 腮红、雀斑、细纹、鼻尖
    if (P.blush > 0) for (const sx of [-1, 1]) {
      const br = P.br || 22, cx = U(0.5 + sx * (P.bx || 0.27)), cy = V(P.by || 0.335), gr = g.createRadialGradient(cx, cy, 1, cx, cy, br);
      gr.addColorStop(0, `rgba(246,116,128,${P.blush})`); gr.addColorStop(1, 'rgba(246,116,128,0)');
      g.fillStyle = gr; g.fillRect(cx - br - 2, cy - br - 2, br * 2 + 4, br * 2 + 4);
      if (P.ghost || P.hatch === 0) continue;
      g.strokeStyle = `rgba(255,255,255,${P.blush * 0.5})`; g.lineWidth = 1.5;
      for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(cx - 8 + k * 6, cy + 3); g.lineTo(cx - 5 + k * 6, cy - 3); g.stroke(); }
    }
    if (P.freckles) { g.fillStyle = 'rgba(170,100,70,0.45)'; for (const sx of [-1, 1]) for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(U(0.5 + sx * (0.2 + (k % 3) * 0.035)), V(0.365 - (k % 2) * 0.03), 1.4, 0, 7); g.fill(); } }
    if (P.lines) { g.strokeStyle = 'rgba(150,90,80,0.32)'; g.lineWidth = 1.6; for (const sx of [-1, 1]) { g.beginPath(); g.moveTo(U(0.5 + sx * 0.27), V(0.38)); g.quadraticCurveTo(U(0.5 + sx * 0.19), V(0.36), U(0.5 + sx * 0.12), V(0.375)); g.stroke(); g.beginPath(); g.moveTo(U(0.5 + sx * 0.1), V(0.33)); g.quadraticCurveTo(U(0.5 + sx * 0.12), V(0.27), U(0.5 + sx * 0.1), V(0.22)); g.stroke(); } }
    if (!P.ghost && !P.dummy) { g.fillStyle = 'rgba(200,118,104,0.4)'; g.beginPath(); g.ellipse(U(0.5), V(0.36), 2.2, 1.6, 0, 0, 7); g.fill(); }
    // 眼睛
    for (const sx of [-1, 1]) {
      const EK = P.ghost || P.dummy ? 1 : 1.12; // a touch bigger and wider-set than first tuned, closer to the AI portraits' eyes
      const cx = U(0.5 + sx * (P.ex || 0.19) * (EK > 1 ? 1.04 : 1)), cy = V(P.ey || 0.47), w = P.ew * 128 * EK, h = P.eh * 96 * EK;
      const ix = cx - sx * w, ox = cx + sx * w;
      // 眉毛：睁眼时自然弯，闭紧时皱眉，瞪圆时扬起
      if (!P.ghost) {
        const raise = eyes === 4 ? -h * 0.35 : 0, knit = eyes === 3 || P.stern ? h * 0.3 : 0;
        g.strokeStyle = P.brow; g.lineWidth = 3.2 * P.bw;
        const bh = P.bh || 1.45;
        const bix = cx - sx * w * 0.85, biy = cy - h * bh + raise + knit, bcx = cx + sx * w * 0.05, bcy = cy - h * (bh + (P.barch ?? 0.35)) + raise, box = cx + sx * w * 1.05, boy = cy - h * (bh - 0.1 + (P.slant || 0)) + raise - knit * 0.3; // slant: outer end climbs (a scheming look)
        if (P.bfill) { // tapered brush-stroke brow: full width at the inner end, a fine tip at the outer end
          const T = 3.2 * P.bw;
          g.fillStyle = P.brow; g.beginPath(); g.moveTo(bix, biy - T * 0.5);
          g.quadraticCurveTo(bcx, bcy - T * 0.55, box, boy - T * 0.08); g.quadraticCurveTo(bcx, bcy + T * 0.42, bix, biy + T * 0.5);
          g.quadraticCurveTo(bix - sx * T * 0.42, biy, bix, biy - T * 0.5); g.fill();
        } else { g.beginPath(); g.moveTo(bix, biy); g.quadraticCurveTo(bcx, bcy, box, boy); g.stroke(); }
      }
      if (P.dummy) { g.fillStyle = '#2a1a10'; g.beginPath(); g.arc(cx, cy, eyes === 1 || eyes === 3 ? 2 : 7, 0, 7); g.fill(); continue; }
      if (eyes === 1 || (eyes === 0 && P.closedIdle)) { // 眨眼：一道下弯的弧，眼尾带两根睫毛
        g.strokeStyle = P.lash || '#2a2040'; g.lineWidth = h * 0.16 * (P.lw || 1);
        g.beginPath(); g.moveTo(ix, cy + h * 0.05); g.quadraticCurveTo(cx, cy + h * 0.5, ox, cy - h * 0.05); g.stroke();
        if (P.flick) { g.lineWidth = h * 0.09; g.beginPath(); g.moveTo(ox, cy - h * 0.05); g.lineTo(ox + sx * w * 0.25, cy - h * 0.3); g.stroke(); }
        continue;
      }
      if (eyes === 2) { // 笑眼 ∩
        g.strokeStyle = P.lash || '#2a2040'; g.lineWidth = h * 0.17 * (P.lw || 1);
        g.beginPath(); g.moveTo(ix, cy + h * 0.25); g.quadraticCurveTo(cx, cy - h * 0.6, ox, cy + h * 0.25); g.stroke();
        continue;
      }
      if (eyes === 3) { // 闭紧 > <
        g.strokeStyle = P.lash || '#2a2040'; g.lineWidth = h * 0.15 * (P.lw || 1);
        g.beginPath(); g.moveTo(cx + sx * w * 0.6, cy - h * 0.45); g.lineTo(cx - sx * w * 0.5, cy); g.lineTo(cx + sx * w * 0.6, cy + h * 0.42); g.stroke();
        continue;
      }
      const wide = eyes === 4, hh = h * (wide ? 1.12 : 1);
      if (P.ghost) { // 小鬼：又大又亮的黑眼睛，眼底一抹青光，两点高光
        const rx = w * (wide ? 0.66 : 0.56), ry = hh * (wide ? 0.84 : 0.76);
        const eg = g.createLinearGradient(0, cy - ry, 0, cy + ry);
        eg.addColorStop(0, '#1b1630'); eg.addColorStop(0.6, '#2d2a56'); eg.addColorStop(1, '#5a8cc4');
        g.fillStyle = eg; g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, 7); g.fill();
        g.fillStyle = '#fff';
        g.beginPath(); g.ellipse(cx - rx * 0.28, cy - ry * 0.36, rx * 0.38, ry * 0.3, -0.3, 0, 7); g.fill();
        g.beginPath(); g.arc(cx + rx * 0.34, cy + ry * 0.32, Math.max(1.2, rx * 0.15), 0, 7); g.fill();
        continue;
      }
      // 眼白
      const eye = () => { g.beginPath(); g.moveTo(ix, cy - hh * 0.08); g.quadraticCurveTo(cx - sx * w * 0.15, cy - hh * 1.28, ox, cy - hh * 0.38); g.quadraticCurveTo(cx + sx * w * 0.2, cy + hh * 1.18, ix, cy - hh * 0.08); g.closePath(); };
      eye();
      const wg = g.createLinearGradient(0, cy - hh, 0, cy + hh);
      wg.addColorStop(0, '#e3d6d8'); wg.addColorStop(0.45, '#fffaf6'); wg.addColorStop(1, '#fffdfb');
      g.fillStyle = wg; g.fill();
      g.save(); eye(); g.clip();
      // 虹膜：上深下浅的渐变、深色外圈、瞳孔、底部一抹反光
      const icx = cx + sx * w * 0.02, icy = cy + hh * 0.12, irx = w * (wide ? 0.5 : P.irx || 0.72), iry = hh * (wide ? 0.62 : 0.92);
      const ig = g.createLinearGradient(0, icy - iry, 0, icy + iry);
      ig.addColorStop(0, P.iris[0]); ig.addColorStop(0.5, P.iris[1]); ig.addColorStop(1, P.iris[2]);
      g.fillStyle = ig; g.beginPath(); g.ellipse(icx, icy, irx, iry, 0, 0, 7); g.fill();
      g.strokeStyle = P.iris[0]; g.lineWidth = Math.max(1.5, w * 0.08); g.stroke();
      g.fillStyle = P.iris[0]; g.beginPath(); g.ellipse(icx, icy - iry * 0.05, irx * 0.42, iry * 0.45, 0, 0, 7); g.fill();
      const lg = g.createRadialGradient(icx, icy + iry * 0.6, 1, icx, icy + iry * 0.6, irx * 0.9);
      lg.addColorStop(0, 'rgba(255,240,220,0.55)'); lg.addColorStop(1, 'rgba(255,240,220,0)');
      g.fillStyle = lg; g.beginPath(); g.ellipse(icx, icy, irx, iry, 0, 0, 7); g.fill();
      if (P.lid) { g.fillStyle = 'rgba(200,150,140,0.9)'; g.fillRect(cx - w * 1.4, cy - hh * 1.6, w * 2.8, hh * (1.6 - 1.25 + P.lid * 2)); } // 年长：上眼睑压低
      const sg = g.createLinearGradient(0, cy - hh, 0, cy - hh * 0.2); // 上眼睑投下的阴影
      sg.addColorStop(0, 'rgba(60,24,36,0.45)'); sg.addColorStop(1, 'rgba(60,24,36,0)');
      g.fillStyle = sg; g.fillRect(cx - w * 1.4, cy - hh * 1.4, w * 2.8, hh * 1.2);
      g.restore();
      // 高光：左上一大一小，右下一点
      g.fillStyle = '#fff';
      g.beginPath(); g.ellipse(cx - sx * w * 0.0 - w * 0.22, cy - hh * 0.22, w * (wide ? 0.16 : 0.24), hh * (wide ? 0.14 : 0.2), -0.3, 0, 7); g.fill();
      g.beginPath(); g.arc(cx + w * 0.26, cy + hh * 0.42, Math.max(1.5, w * 0.1), 0, 7); g.fill();
      g.globalAlpha = 0.7; g.beginPath(); g.arc(cx - w * 0.42, cy + hh * 0.05, Math.max(1, w * 0.055), 0, 7); g.fill(); g.globalAlpha = 1;
      // 上睫毛线（眼尾更粗），眼尾上挑，下睫毛一小笔，双眼皮一道
      g.strokeStyle = P.lash; g.lineWidth = hh * 0.2 * P.lw;
      if (P.sly != null && eyes === 0) { // heavy flat upper lid (a sly, half-lidded look): skin over the top of the eye and its highlights, lash line along the lid edge
        const lid = () => { g.moveTo(ix, cy - hh * 0.04); g.quadraticCurveTo(cx - sx * w * 0.1, cy - hh * (0.42 + P.sly), ox, cy - hh * 0.36); };
        g.save(); eye(); g.clip();
        g.fillStyle = '#efc8b6'; g.beginPath(); lid(); g.lineTo(ox, cy - hh * 2); g.lineTo(ix, cy - hh * 2); g.closePath(); g.fill();
        g.restore();
        g.beginPath(); lid(); g.stroke();
      } else { g.beginPath(); g.moveTo(ix, cy - hh * 0.08); g.quadraticCurveTo(cx - sx * w * 0.15, cy - hh * 1.28, ox, cy - hh * 0.38); g.stroke(); }
      if (P.flick) { g.lineWidth = hh * 0.13 * P.lw; g.beginPath(); g.moveTo(ox - sx * w * 0.15, cy - hh * 0.55); g.quadraticCurveTo(ox + sx * w * 0.1, cy - hh * 0.5, ox + sx * w * 0.25 * P.flick, cy - hh * (0.55 + 0.15 * P.flick)); g.stroke(); }
      g.lineWidth = Math.max(1.2, hh * 0.06); g.globalAlpha = 0.75 * (P.low ?? 1); // lower lash (left out on the young faces: the portraits have none)
      if (P.low !== 0) { g.beginPath(); g.moveTo(cx + sx * w * 0.25, cy + hh * 0.78); g.quadraticCurveTo(cx + sx * w * 0.7, cy + hh * 0.6, ox, cy - hh * 0.25); g.stroke(); }
      g.globalAlpha = 0.35 * (P.crease ?? 1); g.lineWidth = Math.max(1, hh * 0.05);
      g.beginPath(); g.moveTo(cx - sx * w * 0.5, cy - hh * 1.0); g.quadraticCurveTo(cx, cy - hh * 1.42, ox - sx * w * 0.05, cy - hh * 0.72); g.stroke();
      g.globalAlpha = 1;
    }
    // 嘴
    const mx = U(0.5), my = V(P.my || 0.255), mw = 9;
    g.strokeStyle = P.mouth; g.fillStyle = P.mouth;
    if (mouth === 0) {
      if (P.lip) { g.fillStyle = P.lip; g.beginPath(); g.ellipse(mx, my + 1, 5.5, 3.2, 0, 0, 7); g.fill(); g.strokeStyle = 'rgba(90,20,30,0.6)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(mx - 5, my + 0.5); g.quadraticCurveTo(mx, my + 2.5, mx + 5, my + 0.5); g.stroke(); }
      else if (P.ghost) { g.lineWidth = 2.6; g.beginPath(); g.moveTo(mx - 7, my); g.quadraticCurveTo(mx - 3.5, my + 5, mx, my); g.quadraticCurveTo(mx + 3.5, my + 5, mx + 7, my); g.stroke(); }
      else if (P.frown) { g.lineWidth = 2.6; g.beginPath(); g.moveTo(mx - mw * 0.5, my + 2.2); g.quadraticCurveTo(mx, my - mw * 0.3, mx + mw * 0.5, my + 2.2); g.stroke(); } // a small downturned mouth (the stern nanny)
      else { g.lineWidth = 2.8; g.beginPath(); g.moveTo(mx - mw * 0.75, my - 1); g.quadraticCurveTo(mx, my + mw * 0.55, mx + mw * 0.75, my - 1); g.stroke(); }
    } else if (mouth === 1 || mouth === 2) {
      const k = mouth === 2 ? 1.5 : 1;
      g.fillStyle = '#5a1c24';
      g.beginPath(); g.moveTo(mx - mw * 0.7 * k, my - 2); g.quadraticCurveTo(mx, my - 0.5, mx + mw * 0.7 * k, my - 2); g.quadraticCurveTo(mx + mw * 0.55 * k, my + mw * 1.1 * k, mx, my + mw * 1.15 * k); g.quadraticCurveTo(mx - mw * 0.55 * k, my + mw * 1.1 * k, mx - mw * 0.7 * k, my - 2); g.fill();
      g.save(); g.clip();
      g.fillStyle = '#e8737f'; g.beginPath(); g.ellipse(mx, my + mw * 1.05 * k, mw * 0.5 * k, mw * 0.45 * k, 0, 0, 7); g.fill();
      if (mouth === 2) { g.fillStyle = '#fff'; g.fillRect(mx - mw, my - 3, mw * 2, 3.2); }
      g.restore();
    } else {
      g.lineWidth = 2.6; g.beginPath(); g.moveTo(mx - mw * 0.7, my + 3); g.quadraticCurveTo(mx, my - mw * 0.45, mx + mw * 0.7, my + 3); g.stroke();
    }
  }
  function faceTex(st) {
    const key = quality + st, FCW = quality === 'high' ? 256 : 128, FCH = FCW * 0.75;
    if (!faceCache.has(key)) {
      const cv = document.createElement('canvas');
      cv.width = FCW * 5; cv.height = FCH * 4;
      const g = cv.getContext('2d');
      for (let mo = 0; mo < 4; mo++) for (let ey = 0; ey < 5; ey++) {
        g.save(); g.translate(ey * FCW, mo * FCH); g.beginPath(); g.rect(6 * FCW / 256, 6 * FCW / 256, FCW - 12 * FCW / 256, FCH - 12 * FCW / 256); g.clip();
        g.scale(FCW / 256, FCW / 256); paintFace(g, st, ey, mo); g.restore();
      }
      const tex = new T.CanvasTexture(cv);
      tex.colorSpace = T.SRGBColorSpace;
      tex.anisotropy = 4;
      faceCache.set(key, tex);
    }
    return faceCache.get(key);
  }

  // ---------- 头发：单位球按发际线收进头里；高光是一圈「天使环」 ----------
  // 发际线阈值 thr(方位角)：前额 / 耳上 / 耳后 / 后颈。d.y 高于阈值的部分是头发
  // qing 写成 [方位, 阈值] 的点：正中分缝处略高，两边额角往下盖一点，再到耳上、耳后、后颈
  // Behind the ears the hairline drops at once to the earlobe and then runs down to the nape, so the back of the head is
  // all hair down to the swallow-tail knot (it used to stop at the ear line and leave bare scalp behind the ears)
  const NAPE = [[0.62, -0.3], [0.75, -0.55], [1, -0.7]];
  const HAIRLINE = { qing: [[0, 0.43], [0.05, 0.34], [0.15, 0.21], [0.3, 0.17], [0.5, 0.13], [0.55, 0.1], ...NAPE], fringe: [[0, 0.31], [0.035, 0.235], [0.1, 0.2], [0.3, 0.16], [0.5, 0.13], [0.55, 0.1], ...NAPE], smooth: [[0, 0.47], [0.1, 0.4], [0.2, 0.26], [0.32, 0.1], [0.5, 0.02], [0.55, 0], ...NAPE], queue: [[0, 0.95], [0.2, 0.9], [0.33, 0.34], [0.5, 0.17], [0.75, -0.12], [1, -0.45]], curls: [0.3, -0.05, -0.3, -0.62], wig: [0.3, 0.02, -0.25, -0.55], girl: [0.18, -0.25, -0.5, -0.75], bang: [[0, 0.15], [0.14, 0.15], [0.22, 0.08], [0.32, 0.0], [0.5, -0.04], [0.55, -0.08], ...NAPE], none: [2, 2, 2, 2] };
  function hairCol(base, ringK = 0.35) {
    const c0 = lin(base), o = hsl(base), hi = lin(hslHex(o.h, o.s * 0.6, Math.min(0.92, o.l + 0.22))), part = lin(hslHex(o.h, o.s, o.l * 0.7));
    return (x, y, z) => {
      const l = Math.hypot(x, y, z) || 1, dy = y / l, dx = x / l, dz = z / l;
      const ring = Math.exp(-(((dy - 0.5) / 0.08) ** 2)) * (0.55 + 0.45 * Math.sin(Math.atan2(dx, dz) * 14));
      const pt = dz > 0.15 && Math.abs(dx) < 0.035 && dy > 0.3 ? 1 : 0;
      return [0, 1, 2].map(i => (c0[i] + (hi[i] - c0[i]) * ring * ringK) * (1 - pt) + part[i] * pt);
    };
  }
  // 发片：从头顶一直铺到发际线为止（发际线是网格的真实边缘，不是把球面压进头里，所以边缘是一条顺滑的弧线）
  function hairG(style, R) {
    return cached(`h${style}|${R}`, () => {
      const H = HAIRLINE[style], sm = (a, b, t) => { const k = Math.max(0, Math.min(1, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
      const thrAt = Array.isArray(H[0])
        ? ph => { let k = 1; while (k < H.length - 1 && H[k][0] < ph) k++; const [p0, t0] = H[k - 1], [p1, t1] = H[k]; return t0 + (t1 - t0) * sm(p0, p1, ph); }
        : ph => (ph < 0.5 ? H[0] + (H[1] - H[0]) * sm(0, 0.5, ph) : ph < 0.75 ? H[1] + (H[2] - H[1]) * sm(0.5, 0.75, ph) : H[2] + (H[3] - H[2]) * sm(0.75, 1, ph));
      // Lock tips: the hairline rises a little at each groove between the locks the shader draws (chLock, same formula), so the edge reads as pointed locks
      const tips = style === 'qing' || style === 'fringe', nu = tips ? (quality === 'high' ? 156 : 78) : seg(style === 'bang' ? 96 : 40, style === 'bang' ? 40 : 18), nv = seg(16, 8), pos = [], nor = [], uv = [], idx = [];
      const tipCut = ph => { const v = Math.acos(Math.max(-1, Math.min(1, thrAt(ph)))) / Math.PI, L = ph * 8 - 3.1 * v + 0.3 * Math.sin(Math.PI * ph) * Math.sin(9 * ph + 7 * v), f = L - Math.floor(L); return 0.07 * sm(0.3, 0.55, ph) * (1 - 4 * f * (1 - f)) ** 2; }; // smooth combed hairline in front, tips from the ears back
      for (let j = 0; j <= nv + 1; j++) for (let i = 0; i <= nu; i++) { // 多出的最后一圈：沿发际线直直插进头皮，交线干净
        const a = -Math.PI + (i / nu) * Math.PI * 2, ph = Math.abs(a) / Math.PI; // 接缝在脑后；ph 0 前额 → 1 后颈
        const cut = style === 'bang' && ph < 0.26 ? 0.07 * (0.5 + 0.5 * Math.cos(a * 11)) ** 3 * (1 - ph / 0.26) : tips ? tipCut(ph) : 0; // 刘海分成几束，束间往上收
        const v = Math.min(1, j / nv), th = Math.acos(Math.max(-0.97, Math.min(0.97, thrAt(ph) + cut))) * v; // 头顶 → 发际线
        const r = (j > nv ? 0.95 : 1.06 - 0.025 * sm(0.75, 1, v)) * R;
        const dx = Math.sin(th) * Math.sin(a), dy = Math.cos(th), dz = Math.sin(th) * Math.cos(a);
        pos.push(dx * r, dy * r * 0.97, dz * r * 0.97); nor.push(dx, dy, dz); uv.push(i / nu, v);
      }
      for (let j = 0; j <= nv; j++) for (let i = 0; i < nu; i++) {
        const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
      g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      return g;
    });
  }

  // 头：下半边两腮鼓一点（包子脸）、下巴收一点。顺着方向推，脸图的位置不变
  const headG = () => cached('head', () => {
    const g = sphG(32, 24).clone(), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const ch = Math.exp(-(((y + 0.42) / 0.24) ** 2)) * Math.min(1, Math.abs(x) * 1.7) * Math.max(0, Math.min(1, 1 + (z + 0.3) * 2.5));
      const k = 1 + 0.055 * ch - (y < -0.8 ? (0.3 * (-0.8 - y)) : 0);
      p.setXYZ(i, x * k, y * k, z * k);
    }
    g.computeVertexNormals(); weldNormals(g);
    return g;
  });
  // 小两把头的发板：两头圆、中间略收的横板，倒角圆润，往后弯
  const bunBoard = () => cached('bunB', () => {
    const s = new T.Shape();
    s.moveTo(0, -0.045);
    s.bezierCurveTo(0.08, -0.06, 0.17, -0.072, 0.23, -0.05);
    s.bezierCurveTo(0.275, -0.032, 0.275, 0.042, 0.23, 0.058);
    s.bezierCurveTo(0.17, 0.075, 0.08, 0.062, 0, 0.042);
    s.bezierCurveTo(-0.08, 0.062, -0.17, 0.075, -0.23, 0.058);
    s.bezierCurveTo(-0.275, 0.042, -0.275, -0.032, -0.23, -0.05);
    s.bezierCurveTo(-0.17, -0.072, -0.08, -0.06, 0, -0.045);
    const g = new T.ExtrudeGeometry(s, { depth: 0.04, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.022, bevelSegments: seg(4, 2), curveSegments: seg(12, 4) });
    g.translate(0, 0, -0.02);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) - 0.3 * p.getX(i) ** 2);
    g.computeVertexNormals(); weldNormals(g);
    return g;
  });

  // ---------- 饰物零件 ----------
  function flower(K, m, size, col, mid, n = 5, layers = 1) {
    const c1 = mixHex(col, '#ffffff', 0.35);
    for (let L = 0; L < layers; L++) for (let i = 0; i < n; i++) {
      const a = ((i + L * 0.5) / n) * Math.PI * 2, r = 0.022 * size * (1 - L * 0.3);
      K.push({ g: sphG(6, 4), m: m.clone().multiply(xf(Math.cos(a) * r, Math.sin(a) * r, 0.004 * L * size, 0, 0, a, 0.026 * size * (1 - L * 0.25), 0.016 * size * (1 - L * 0.25), 0.007 * size)), col: L ? c1 : col, pbr: PBR.silk, ol: false });
    }
    K.push({ g: sphG(6, 4), m: m.clone().multiply(xf(0, 0, 0.008 * size, 0, 0, 0, 0.01 * size)), col: mid, pbr: PBR.gold, ol: false });
  }
  // 一串珠子（流苏、珠串）：从 p0 往下挂，tas 权重越往下越大
  function strand(K, x, y, z, n, step, r, cols, endCol, len) {
    for (let k = 0; k < n; k++) K.push({ g: sphG(6, 4), m: xf(x, y - k * step, z, 0, 0, 0, r), col: cols[k % cols.length], pbr: cols[k % cols.length] === '#f6f0e4' ? PBR.pearl : PBR.jewel, tas: [y + 0.01, len], ol: false });
    if (endCol) K.push({ g: coneG(r * 1.3, r * 3.2, 8), m: xf(x, y - n * step - r, z), col: endCol, pbr: PBR.silk, tas: [y + 0.01, len], ol: false });
  }
  function phoenix(K, m, s, gold, blue, bp = PBR.gold) { // bp：身子的质感（点翠小鸟传 enamel）
    const P = (g, x, y, z, rx, ry, rz, sx, sy, sz, col, pbr) => K.push({ g, m: m.clone().multiply(xf(x * s, y * s, z * s, rx, ry, rz, sx * s, sy * s, sz * s)), col, pbr, ol: false });
    P(sphG(10, 8), 0, 0, 0, 0, 0, 0, 0.03, 0.026, 0.046, gold, bp);
    P(sphG(6, 4), 0, 0.034, 0.042, 0, 0, 0, 0.019, 0.019, 0.019, gold, bp);
    P(coneG(0.007, 0.024, 6), 0, 0.034, 0.068, Math.PI / 2, 0, 0, 1, 1, 1, C.gold, PBR.gold);
    for (const sd of [-1, 1]) P(sphG(10, 6), sd * 0.04, 0.022, -0.004, 0, 0, sd * 0.75, 0.052, 0.011, 0.03, blue, PBR.enamel);
    for (const sd of [-1, 0, 1]) K.push({ g: taperG([[0, 0, -0.03], [sd * 0.03, 0.02, -0.08], [sd * 0.06, 0.07, -0.12]].map(p => p.map(v => v * s)), 0.01 * s, 0.003 * s, 8, 5), m, col: sd ? blue : gold, pbr: sd ? PBR.enamel : bp, ol: false });
  }

  // ---------- 拼一个人 ----------
  const geoCache = new Map();
  // 个别人物的小改动（cast.js 的 mods，逗号分隔）：glasses 戴眼镜、gent 不戴三角帽的棕发洋人、apron 白围裙
  // doctor：何太医（对上立绘）——黑方巾正中一颗松石、灰白山羊胡、青布袍白袖口、腰带挂药囊，不戴朝珠
  // headmaid：掌事宫女——宫女也用扁横板小两把头，两侧蓝花、正中一颗蓝宝石，左边垂一条金穗子，戴白领巾
  // lord：穆国舅——横眉、两撇黑八字胡、白珍珠朝珠、深红披领
  // herald：传旨太监——红缨暖帽、蓝顶珠，不插花翎
  // sunhat：艾希沃思夫人——草帽往后仰着戴（蓝缎带、粉花），红棕头发编两条辫子，白围裙
  // masked: the night thieves - a dark cloth tied over the lower face, knotted behind the head with two short tails
  const MODS = { glasses: { glasses: 1, gcol: '#1e1b1f', btn: '#e6f0f6', plume: 0 }, gent: { head: null, hairCol: '#5e4230', boots: '#8a8a92', part: 1 }, apron: { apron: 1 }, doctor: { face: 'doctor', robe: 'plain', sleeve: 'wide', head: 'scholar', trim: '#eef0ea', belt: 1, pouch: 1, beads: 0, beard: '#9a9aa2', hairCol: '#8e8e96' },
    headmaid: { head: 'lachi', lvl: 3, bs: 0.84, fl3: ['#5b8fd6', null, '#5b8fd6'], cj: '#4f86d0', tas: [1, 0], scarf: 1, trim: '#2b3f6b' },
    ying: { head: 'lachi', lvl: 4, mask: 'rich', bs: 0.95, fl3: ['#d0313f', '#d0313f', '#d0313f'], tasc: ['#c8203a'], tase: '#c8203a', tas: [1, 0] },
    tang: { fl3: ['#f2a7b8', '#f08aa8', '#f2a7b8'], tasc: ['#f6f0e4', '#f6f0e4', '#f2a5b8'], tase: '#e0728e', tas: [1, 1] }, lord: { face: 'lord', beads: 'pearl', pi: '#6e1f2a', mst: '#1d1a1e', plume: 1 }, herald: { head: 'nuan', plume: 0 },
    qin: { head: 'nuan', plume: 0, btn: '#e2b448', face: 'sly', trim: '#c9a24a', belt: 1 },
    sunhat: { head: 'straw', hairCol: '#b0552e', braids: 1, apron: 1 },
    tray: { carry: 'tray' }, basket: { carry: 'basket' }, broom: { carry: 'broom', pose: 'fold', whisk: 0 }, lantern: { carry: 'lantern', pose: 'fold', whisk: 0 },
    taobun: { twin: '#f08cb0', hair: 'bang', trim: '#f6efdc', sash: '#f6efdc' },
    masked: { veil: '#25232b', plume: 0, carry: null, whisk: 0 },
    student: { robe: 'plain', sleeve: 'wide', head: 'skull', beads: 0, belt: 0, sash: '#2a3350', trim: '#eef0ea' }, // the interpreters' college student, as in his portrait: plain blue robe, white collar and cuffs, navy sash, black skullcap
    // redcoat: the English attendant, as in his portrait - black hair under the gold-edged tricorn, dark eyes, red coat with red cuffs over a white waistcoat,
    // white crossbelts, white breeches and tall black boots
    redcoat: { mask: 'redcoat', face: 'west_d', hair: 'bang', hairCol: '#1f1a1d', curls: 0, tri: 1.16, trim: '#f3f0e8', boots: '#efebe2', xbelt: '#f7f5ef' },
    // garden: the western gardener - level straw hat with a brown band, black hair, white smock, green bib apron with brass buttons and a pocket,
    // brown trousers and brown boots
    garden: { face: 'west_d', hair: 'bang', hairCol: '#221c1e', head: 'straw', robe: 'short', sleeve: 'narrow', trim: '#ece8de', apron: '#5c8a4a', bib: 1, boots: '#6a4a34', bootc: '#4b2f20' } };
  function charBuild(kind, col, rank, old, mods = '') {
    const key = `${quality}|${kind}|${col}|${rank}|${old ? 1 : 0}|${mods}`;
    if (geoCache.has(key)) return geoCache.get(key);
    let K = KIND[kind] || KIND.lady;
    if (K.rk != null) { const rk = K.rk === 'rank' ? Math.max(0, Math.min(9, rank ?? 2)) : K.rk; K = { ...K, ...LADY[rk], rk }; }
    if (kind === 'lady' && K.hair === 'qing' && (K.lvl ?? 0) <= 7) K = { ...K, hair: 'fringe' }; // the young ladies' portraits wear bangs to the brows; consorts, the empress and the dowager keep the smooth parted hair
    if (mods) for (const m of mods.split(',')) if (MODS[m]) K = { ...K, ...MODS[m] };
    const B = [], H = []; // 身体零件、头部零件（头部坐标以脖子为原点）
    const child = !!K.child;
    const neck = child ? 0.665 : 0.806, R = child ? 0.262 : 0.255, hc = 0.215;
    const sh = child ? [0.14, 0.585, 0] : [0.165, 0.705, 0];
    const skin = C.skin, hair = K.hairCol || (old ? '#85828a' : C.hair); // old men go grey
    const o = hsl(col);
    let trim = '#24324f', shoe = '#7a2a3a', inner = col;
    if (K.robe === 'qi') { // 旗装：1–3 档撞色镶边（粉红配湖蓝、浅蓝配深蓝、绿配浅粉、黄配石青，深色袍子配浅色）；团花以上的礼服一律深色镶边
      const h = o.h, lt = o.l > 0.5;
      trim = h >= 0.88 || h < 0.06 ? (lt ? '#7ba7db' : '#2b4a78') : h < 0.2 ? '#2f4f7a' : h < 0.46 ? (lt ? '#d9809a' : '#f0d8c8') : h < 0.72 ? (lt ? '#2f4a7a' : '#f2d7df') : lt ? '#43568f' : '#ead6e8';
      if (K.mask === 'rich' || K.mask === 'phoenix' || K.mask === 'shou') trim = kind === 'dowager' ? '#1c1820' : o.l > 0.45 ? '#24324f' : hslHex(o.h, 0.4, 0.14);
    }
    else if (K.robe === 'plain') trim = kind === 'maid' ? hslHex(o.h, o.s * 0.55, 0.86) : hslHex(o.h, o.s * 0.7, Math.min(0.62, o.l + 0.2));
    else if (K.robe === 'short') trim = hslHex(o.h, o.s * 0.6, Math.min(0.6, o.l + 0.2));
    else if (K.robe === 'buzi') { trim = '#efe0bf'; inner = hslHex(o.h, o.s * 0.75, Math.min(0.58, o.l + 0.22)); }
    else if (K.robe === 'gown' || K.robe === 'frock') trim = '#fbf5ea';
    else if (K.robe === 'coat') trim = '#eadbb0';
    if (K.trim) trim = K.trim;
    if (K.robe === 'qi') shoe = trim;
    const robeStyle = K.mask || { qi: 'qi', dragon: 'dragon', plain: 'plain', short: 'plain', buzi: 'buzi', gown: 'gown', coat: 'coat', frock: 'frock' }[K.robe];
    const profName = { qi: 'qi', dragon: 'man', plain: K.male ? 'man' : 'qi', short: 'short', buzi: 'surcoat', gown: 'gown', coat: 'coat', frock: 'frock' }[K.robe];
    const hemTop = child ? 0.42 : 0.46, hemBot = child ? 0.2 : 0.06;
    let tex = null, face = K.face, topY = 0;

    if (kind === 'dummy') { // 习礼木人：木桩、横臂、草绳、靶心，头是缠了布的草球
      B.push({ g: cylG(0.3, 0.32, 0.08, 20), m: xf(0, 0.04, 0), col: '#5b3a26', pbr: PBR.wood });
      B.push({ g: cylG(0.06, 0.075, 0.78, 14), m: xf(0, 0.43, 0), col: '#a77b52', pbr: PBR.wood });
      B.push({ g: capG(0.04, 0.62, 10), m: xf(0, 0.6, 0, 0, 0, Math.PI / 2), col: '#a77b52', pbr: PBR.wood });
      for (const y of [0.3, 0.52, 0.68]) B.push({ g: torG(0.075, 0.016, 6, 20), m: xf(0, y, 0, Math.PI / 2), col: '#d9c08a', pbr: PBR.straw, ol: false });
      B.push({ g: cylG(0.1, 0.1, 0.012, 24), m: xf(0, 0.45, 0.07, Math.PI / 2), col: '#c0392b', pbr: PBR.cotton, ol: false });
      B.push({ g: cylG(0.055, 0.055, 0.014, 20), m: xf(0, 0.45, 0.072, Math.PI / 2), col: '#fff4e0', pbr: PBR.cotton, ol: false });
      H.push({ g: sphG(22, 16), m: xf(0, 0.14, 0, 0, 0, 0, 0.17, 0.165, 0.165), col: '#d8c08a', pbr: PBR.straw, uv: 'face' });
      H.push({ g: torG(0.168, 0.012, 6, 24), m: xf(0, 0.2, 0, Math.PI / 2 - 0.2), col: '#8a5a3a', pbr: PBR.cotton, ol: false });
      const r = finish(B, H, 0.66, null, 'dummy', [0.3, 0.6, 0]);
      geoCache.set(key, r);
      return r;
    }
    if (kind === 'ghost') { // 健忘鬼：落第书生变的。发光的软身子（上白下青），尾巴往后飘；歪戴一顶小乌纱，手里提着一张打满红叉的考卷
      const top = lin('#f3f5ff'), low = lin(mixHex(col, '#86c4ff', 0.7));
      const tint = (x, y) => { const k = Math.max(0, Math.min(1, (0.06 - y) / 0.5)); return [0, 1, 2].map(i => top[i] + (low[i] - top[i]) * k); };
      const prof = [[0.001, 0.98], [0.15, 0.95], [0.27, 0.82], [0.31, 0.64], [0.29, 0.45], [0.27, 0.3], [0.28, 0.2]].reverse();
      const g = latheG(prof, 32, 20).clone();
      const pos = g.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), z = pos.getZ(i), y = pos.getY(i), k = Math.max(0, (0.5 - y) / 0.3);
        if (y < 0.26) pos.setY(i, y + 0.04 * Math.sin(Math.atan2(x, z) * 5)); // 五个飘尖
        pos.setZ(i, z - 0.13 * k * k); pos.setX(i, x + 0.035 * k * k); // 下半身往后、往一边飘
      }
      g.computeVertexNormals();
      weldNormals(g);
      g.translate(0, -0.67, 0); // 原点挪到头的中心：脸图按方向直接贴在身子上（以前单独一个脸球整个埋在身子里，看不见脸）
      H.push({ g, m: xf(0, 0.12, 0), col: tint, pbr: PBR.ghost, uv: 'face', olc: '#45578f', tasW: 0 });
      for (const sd of [-1, 1]) H.push({ g: sphG(10, 8), m: xf(sd * 0.3, -0.12, 0.06, 0, 0, sd * 0.4, 0.06, 0.075, 0.055), col: '#eef2ff', pbr: PBR.ghost, arm: sd, ol: false });
      // 小乌纱：圆顶 + 后山 + 两只椭圆帽翅（帽翅跟着晃）
      const hm = xf(0.04, 0.355, -0.01, -0.1, 0, -0.3), hat = '#1d1b27';
      const HT = (g2, m2, c, pbr, ex = {}) => H.push({ g: g2, m: hm.clone().multiply(m2), col: c, pbr, ...ex });
      HT(latheG([[0.13, 0], [0.138, 0.03], [0.124, 0.062], [0.07, 0.082], [0.001, 0.088]], 24, 8), xf(0, 0, 0.012), hat, PBR.satin, { olc: '#05050a' });
      HT(sphG(14, 10), xf(0, 0.07, -0.07, 0, 0, 0, 0.118, 0.088, 0.058), hat, PBR.satin, { olc: '#05050a' });
      HT(torG(0.133, 0.007, 5, 24), xf(0, 0.012, 0.012, Math.PI / 2), '#b8913a', PBR.gold, { ol: false });
      for (const sd of [-1, 1]) {
        HT(cylG(0.005, 0.005, 0.1, 6), xf(sd * 0.15, 0.085, -0.085, 0, 0, Math.PI / 2), hat, PBR.satin, { ol: false });
        HT(sphG(12, 8), xf(sd * 0.225, 0.088, -0.085, 0, 0, sd * 0.12, 0.068, 0.034, 0.007), hat, PBR.satin, { olc: '#05050a', tasW: 0.5 });
      }
      // 考卷：右手提着，一根轴、一张纸，纸上两道红叉、几行字（跟着手摆，纸角跟着甩）
      const RP = (g2, x, y, z, rx, ry, rz, sx, sy, sz, c, pbr, ex = {}) => H.push({ g: g2, m: xf(x, y, z, rx, ry, rz, sx, sy, sz), col: c, pbr, arm: -1, ol: false, tas: [-0.16, 0.3], ...ex });
      const BX = cached('ghbox', () => new T.BoxGeometry(1, 1, 1));
      RP(cylG(0.014, 0.014, 0.19, 8), -0.31, -0.165, 0.12, 0, 0, Math.PI / 2, 1, 1, 1, '#8a5a36', PBR.wood);
      RP(BX, -0.31, -0.28, 0.122, 0.12, 0, 0, 0.16, 0.22, 0.004, '#f6efdc', PBR.cotton);
      for (const [dx, dy] of [[-0.035, -0.235], [0.03, -0.31]]) for (const sg of [-1, 1]) RP(BX, -0.31 + dx, dy, 0.126 + (dy + 0.28) * 0.12, 0.12, 0, sg * 0.75, 0.055, 0.011, 0.003, '#d0302c', PBR.cotton);
      for (let k = 0; k < 3; k++) RP(BX, -0.315, -0.33 - k * 0.022, 0.1205 - k * 0.0027, 0.12, 0, 0, 0.11, 0.006, 0.003, '#8d8578', PBR.cotton);
      const r = finish(B, H, 0.55, null, 'ghost', [0.22, -0.06, 0.04]);
      geoCache.set(key, r);
      return r;
    }

    // ===== 身子 =====
    tex = maskTex(robeStyle, profName);
    if (K.robe === 'buzi') { // 官员：里面一件长袍（素色），外面补服
      B.push({ g: latheG(PROF.man, 30, 22), m: xf(0, 0, 0, 0, 0, 0, 1, 1, 0.9), col: inner, pbr: PBR.silk, hem: [hemTop, hemBot] });
      B.push({ g: robeG(PROF.surcoat, 18), m: xf(0, 0, 0, 0, 0, 0, 1, 1, 0.9), col, c2: trim, pbr: PBR.satin, uv: 'body', hem: [hemTop, 0.27] });
      B.push({ g: torG(0.227, 0.009, 6, 30), m: xf(0, 0.272, 0, Math.PI / 2, 0, 0, 1, 0.9, 1), col: hslHex(o.h, o.s, o.l * 0.7), pbr: PBR.satin, ol: false, hem: [hemTop, 0.27] });
    } else {
      B.push({ g: robeG(PROF[profName], 24), m: xf(0, 0, 0, 0, 0, 0, 1, 1, K.robe === 'gown' || K.robe === 'frock' ? 0.94 : 0.88), col, c2: trim, pbr: robeStyle === 'plain' ? PBR.cotton : PBR.silk, uv: 'body', hem: [hemTop, hemBot] });
    }
    // 腿脚
    const foot = (g, x, y, z, sx, sy, sz, c, pbr, sd) => B.push({ g, m: xf(sd * x, y, z, 0, 0, 0, sx, sy, sz), col: c, pbr, arm: sd * 2, ol: false });
    for (const sd of [-1, 1]) {
      if (K.shoe === 'pot') { // embroidered cloth shoes as in every lady's portrait: an upper a shade deeper than the robe on a thin white sole (the old flowerpot platforms read as white mushrooms)
        const up = hslHex(o.h, Math.min(0.62, o.s * 1.1 + 0.06), Math.max(0.17, o.l * 0.72));
        foot(sphG(14, 10), 0.072, 0.04, 0.2, 0.05, 0.033, 0.088, up, PBR.satin, sd);
        foot(sphG(12, 8), 0.072, 0.011, 0.2, 0.054, 0.011, 0.093, '#f3eee4', PBR.cotton, sd);
        if (lvlOf(K) >= 4) foot(sphG(8, 6), 0.072, 0.058, 0.262, 0.014, 0.009, 0.012, C.gold, PBR.gold, sd); // a gold bead on the toe from rank 4
      } else if (K.shoe === 'flat') {
        foot(sphG(14, 10), 0.075, 0.034, 0.2, 0.052, 0.034, 0.09, '#2c2a32', PBR.cotton, sd);
      } else if (K.shoe === 'boot') {
        if (K.robe === 'short') foot(cylG(0.05, 0.054, 0.2, 12), 0.075, 0.12, 0.02, 1, 1, 1, '#2a2a34', PBR.cotton, sd);
        foot(sphG(14, 10), 0.075, 0.05, 0.19, 0.057, 0.05, 0.096, '#1d1d24', PBR.leather, sd);
        foot(sphG(12, 8), 0.075, 0.012, 0.19, 0.06, 0.012, 0.1, '#f2efe8', PBR.cotton, sd);
      } else if (K.shoe === 'west') {
        if (kind === 'west_man' && K.boots) { // tall riding boots under grey trousers
          foot(cylG(0.05, 0.047, 0.08, 12), 0.075, 0.2, 0.02, 1, 1, 1, K.boots, PBR.cotton, sd);
          foot(cylG(0.049, 0.045, 0.13, 14), 0.075, 0.095, 0.02, 1, 1, 1, K.bootc || '#1b1a20', PBR.leather, sd);
          foot(cylG(0.053, 0.051, 0.022, 14), 0.075, 0.152, 0.02, 1, 1, 1, K.bootc ? mixHex(K.bootc, '#ffffff', 0.1) : '#24222a', PBR.leather, sd);
        } else if (kind === 'west_man') { foot(cylG(0.042, 0.04, 0.1, 12), 0.075, 0.09, 0.02, 1, 1, 1, '#f4f2ee', PBR.cotton, sd); foot(cylG(0.05, 0.046, 0.08, 12), 0.075, 0.18, 0.02, 1, 1, 1, trim, PBR.silk, sd); }
        foot(sphG(14, 10), 0.075, 0.03, 0.18, 0.05, 0.032, 0.092, K.bootc || '#1b1a20', PBR.leather, sd);
        if (!K.boots) foot(sphG(6, 4), 0.075, 0.056, 0.24, 0.02, 0.008, 0.016, C.gold, PBR.gold, sd); // shoe buckle (boots have none)
      } else if (K.shoe === 'mary') {
        foot(cylG(0.036, 0.034, 0.18, 12), 0.07, 0.11, 0.02, 1, 1, 1, '#fbf8f2', PBR.cotton, sd);
        foot(sphG(14, 10), 0.07, 0.028, 0.1, 0.045, 0.03, 0.078, '#1b1a20', PBR.leather, sd);
      }
    }
    // 脖子、立领
    B.push({ g: cylG(0.056, 0.06, 0.1, 14), m: xf(0, neck - 0.02, 0), col: skin, pbr: PBR.skin, ol: false });
    if (K.robe !== 'gown' && K.robe !== 'frock') {
      B.push({ g: cylG(0.074, 0.08, 0.04, 22, true), m: xf(0, neck - 0.012, 0, 0, 0, 0, 1, 1, 0.95), col: trim, pbr: PBR.satin });
      if (K.robe !== 'plain' && K.robe !== 'short') B.push({ g: torG(0.075, 0.005, 5, 24), m: xf(0, neck + 0.008, 0, Math.PI / 2), col: C.gold, pbr: PBR.gold, ol: false });
    } else {
      B.push({ g: torG(child ? 0.075 : 0.085, 0.014, 6, 24), m: xf(0, neck - 0.025, 0.004, Math.PI / 2 + 0.1), col: '#fbf7f0', pbr: PBR.lace, ol: false });
    }
    // 领巾（女装）
    if (K.scarf) { // white collar scarf, as in the portraits: a knot at the collar and two tails lying on the robe down to mid-chest
      const P = PROF[profName] || PROF.qi, zb = K.robe === 'gown' || K.robe === 'frock' ? 0.94 : 0.88;
      const sz = y => { for (let i = 1; i < P.length; i++) { const [r0, y0] = P[i - 1], [r1, y1] = P[i]; if (y >= Math.min(y0, y1) && y <= Math.max(y0, y1) && y1 !== y0) return (r0 + (r1 - r0) * (y - y0) / (y1 - y0)) * zb; } return 0.1; };
      const kn = neck - 0.032;
      B.push({ g: sphG(12, 8), m: xf(-0.012, kn, sz(kn) + 0.012, 0, 0, 0.3, 0.03, 0.024, 0.016), col: '#f7f1e8', pbr: PBR.satin, olc: '#8a8478' });
      for (const [sd, len, rz] of [[-1, 0.082, 0.1], [1, 0.07, -0.16]]) {
        const yc = kn - 0.012 - len, slope = (sz(yc + 0.03) - sz(yc - 0.03)) / 0.06;
        B.push({ g: sphG(12, 8), m: xf(-0.012 + sd * 0.02, yc, sz(yc) + 0.009, -Math.atan(slope), 0, rz, 0.024, len, 0.008), col: '#f7f1e8', pbr: PBR.satin, olc: '#8a8478', hemW: 0.25 });
      }
    }
    // 披领（皇后、皇上）：轮廓从底面里圈往外再从上面收回来，车削出来的法线才朝外
    if (K.pi) {
      B.push({ g: latheG([[0.078, neck - 0.012], [0.14, neck - 0.035], [0.205, neck - 0.07], [0.245, neck - 0.096], [0.243, neck - 0.106], [0.2, neck - 0.086], [0.135, neck - 0.052], [0.076, neck - 0.026]].reverse(), 30, 10), col: typeof K.pi === 'string' ? K.pi : trim, pbr: PBR.satin });
      B.push({ g: torG(0.243, 0.007, 5, 32), m: xf(0, neck - 0.1, 0, Math.PI / 2), col: C.gold, pbr: PBR.gold, ol: false });
    }
    if (K.yue) { // 领约：领口一圈金箍，前面三颗宝石
      B.push({ g: torG(0.094, 0.0105, 6, 30), m: xf(0, neck - 0.014, 0.004, Math.PI / 2 + 0.16, 0, 0, 1, 1, 0.94), col: C.gold, pbr: PBR.gold, ol: false });
      for (const a of [-0.45, 0, 0.45]) B.push({ g: sphG(6, 4), m: xf(Math.sin(a) * 0.094, neck - 0.022 - (a ? 0 : 0.006), Math.cos(a) * 0.09 + 0.008, 0, 0, 0, a ? 0.012 : 0.016), col: a ? '#2f7fb8' : '#c8203a', pbr: PBR.jewel, ol: false });
    }
    if (K.fur) B.push({ g: torG(0.1, 0.036, 8, 24), m: xf(0, neck - 0.03, 0, Math.PI / 2, 0, 0, 1, 0.95, 1), col: '#b9ab98', pbr: PBR.fur });
    if (K.belt) {
      const emp = kind === 'emperor';
      B.push({ g: torG(0.212, 0.017, 6, 30), m: xf(0, 0.46, 0, Math.PI / 2, 0, 0, 1, 0.9, 1), col: emp ? '#e6b03a' : '#3a2a20', pbr: emp ? PBR.satin : PBR.leather });
      for (const sd of emp ? [-1, 0, 1] : [0]) B.push({ g: sphG(10, 6), m: xf(sd * 0.07, 0.46, 0.19 - Math.abs(sd) * 0.015, 0, 0, 0, 0.028, 0.022, 0.01), col: emp ? '#cfe6d0' : '#c9a24a', pbr: emp ? PBR.jewel : PBR.gold, ol: false });
    }
    if (K.sash) B.push({ g: torG(0.206, 0.02, 6, 30), m: xf(0, 0.47, 0, Math.PI / 2, 0, 0, 1, 0.9, 1), col: K.sash, pbr: PBR.silk, olc: '#8a8270' }); // 腰上一道布带（小桃）
    if (K.pouch) { // 药囊：腰带上垂一根细带，挂一只扁布囊，囊口一颗扣
      B.push({ g: cylG(0.006, 0.006, 0.07, 5), m: xf(-0.118, 0.43, 0.192), col: '#5a4434', pbr: PBR.cotton, ol: false });
      B.push({ g: sphG(12, 10), m: xf(-0.12, 0.36, 0.2, 0.12, 0.5, 0, 0.048, 0.066, 0.024), col: '#7a5a44', pbr: PBR.cotton, olc: '#3a2a20' });
      B.push({ g: sphG(6, 4), m: xf(-0.11, 0.39, 0.224, 0, 0, 0, 0.011), col: '#3fb6c8', pbr: PBR.jewel, ol: false });
    }
    if (K.apron) { // 白围裙（御膳房）：贴着袍子的轮廓，下摆略往外张，腰上一道系带
      const P = PROF[profName] || PROF.man;
      const rAt = y => { y = Math.max(y, P[1][1]); for (let i = 1; i < P.length; i++) if (P[i][1] >= y && P[i][1] > P[i - 1][1]) { const [r0, y0] = P[i - 1], [r1, y1] = P[i]; return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0); } return P[P.length - 1][0]; }; // below the hem, use the hem radius (the first profile step is flat)
      const ya = 0.47, yb = 0.15;
      const ac = typeof K.apron === 'string' ? K.apron : '#f6f2ea', aol = typeof K.apron === 'string' ? mixHex(K.apron, '#000000', 0.6) : '#8a8276';
      B.push({ g: gridG(16, 8, (u, v) => { const y = ya + (yb - ya) * v, a = (u - 0.5) * (1.45 + 0.35 * v), r = rAt(y) + 0.014 + 0.012 * v; return [Math.sin(a) * r, y, Math.cos(a) * r]; }), m: xf(0, 0, 0), col: ac, pbr: PBR.cotton, olc: aol });
      B.push({ g: torG(0.216, 0.011, 6, 30), m: xf(0, ya, 0, Math.PI / 2, 0, 0, 1, 0.9, 1), col: ac, pbr: PBR.cotton, ol: false });
      if (K.bib) { // a bib up to the chest on two straps that cross the shoulders to the back of the waist, brass buttons, and a patch pocket on the skirt
        const yt = 0.655, zs = 0.9, sx = 0.1, sw = 0.034;
        B.push({ g: gridG(10, 6, (u, v) => { const y = yt + (ya - yt) * v, a = (u - 0.5) * (0.62 + 0.1 * v), r = rAt(y) + 0.016; return [Math.sin(a) * r, y, Math.cos(a) * r * zs]; }), m: xf(0, 0, 0), col: ac, pbr: PBR.cotton, olc: aol });
        let ytop = yt; while (ytop < 0.83 && rAt(ytop + 0.004) + 0.014 > sx + sw * 0.5) ytop += 0.004;
        for (const sd of [-1, 1]) {
          // v runs from the back of the waist up over the shoulder and down to the bib, so the strip faces outwards all the way
          B.push({ g: gridG(2, 24, (u, v) => { const x = sd * sx + (u - 0.5) * sw, front = v > 0.5, y = front ? ytop - (ytop - yt + 0.01) * (v - 0.5) * 2 : ya + (ytop - ya) * v * 2, R2 = rAt(y) + 0.014; return [x, y, (front ? 1 : -1) * Math.sqrt(Math.max(0, R2 * R2 - x * x)) * zs]; }), m: xf(0, 0, 0), col: ac, pbr: PBR.cotton, ol: false });
          const by = yt - 0.022, bz = Math.sqrt(Math.max(0, (rAt(by) + 0.016) ** 2 - sx * sx)) * zs + 0.006;
          B.push({ g: sphG(10, 8), m: xf(sd * sx * 0.98, by, bz, 0, 0, 0, 0.016, 0.016, 0.008), col: '#d8b25a', pbr: PBR.gold, ol: false });
        }
        const pv = y => (ya - y) / (ya - yb), pr = y => rAt(y) + 0.014 + 0.012 * pv(y) + 0.004;
        B.push({ g: gridG(8, 4, (u, v) => { const y = 0.415 + (0.3 - 0.415) * v, a = (u - 0.5) * 0.62; return [Math.sin(a) * pr(y), y, Math.cos(a) * pr(y)]; }), m: xf(0, 0, 0), col: mixHex(ac, '#000000', 0.1), pbr: PBR.cotton, olc: aol });
      }
    }
    if (K.xbelt) { // two white crossbelts, each a tilted loop from one shoulder across the chest to the other hip and round the back, crossing front and back
      const P = PROF[profName] || PROF.man;
      const rAt = y => { y = Math.max(y, P[1][1]); for (let i = 1; i < P.length; i++) if (P[i][1] >= y && P[i][1] > P[i - 1][1]) { const [r0, y0] = P[i - 1], [r1, y1] = P[i]; return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0); } return P[P.length - 1][0]; }; // below the hem, use the hem radius (the first profile step is flat)
      for (const sd of [-1, 1]) B.push({ g: gridG(40, 2, (u, v) => { const a = -Math.PI + u * Math.PI * 2, y = 0.585 + 0.172 * Math.cos(a - sd * 1.15) + 0.017 * (1 - 2 * v), r = rAt(y) + 0.009 + (sd > 0 ? 0.004 : 0); return [Math.sin(a) * r, y, Math.cos(a) * r * 0.885]; }), m: xf(0, 0, 0), col: K.xbelt, pbr: PBR.cotton, ol: false });
    }
    if (K.beads) { // 朝珠（'pearl'：白珍珠串、红隔珠，珠子大一圈）
      // Court beads: a loop around the neck that rests on the cape (if any) and hangs down the chest on the robe's surface,
      // so every bead sits just outside the cloth instead of passing through it.
      const pearl = K.beads === 'pearl', amber = K.beads === 'amber';
      const prof = PROF[profName] || PROF.man, zs = K.robe === 'buzi' ? 0.9 : 0.88;
      const profR = y => { for (let i = 1; i < prof.length; i++) { const [r0, y0] = prof[i - 1], [r1, y1] = prof[i]; if (y >= Math.min(y0, y1) && y <= Math.max(y0, y1) && y1 !== y0) return r0 + (r1 - r0) * (y - y0) / (y1 - y0); } return 0.08; };
      const CAPE = [[0.078, -0.012], [0.14, -0.035], [0.205, -0.07], [0.245, -0.096]];
      const capeR = h => { if (h >= CAPE[0][1]) return CAPE[0][0]; for (let i = 1; i < CAPE.length; i++) if (h >= CAPE[i][1]) { const [r0, h0] = CAPE[i - 1], [r1, h1] = CAPE[i]; return r0 + (r1 - r0) * (h - h0) / (h1 - h0); } return CAPE[CAPE.length - 1][0]; };
      const NB = quality === 'high' ? 52 : 34, BIG = NB === 52 ? 13 : 9; // four larger divider beads
      for (let k = 0; k < NB; k++) {
        const t = (k / NB) * Math.PI * 2, fz = Math.cos(t), fr = Math.max(0, fz), big = k % BIG === 0;
        const br = (big ? 0.017 : 0.012) * (pearl ? 1.18 : amber ? 1.14 : 1), y = neck - 0.02 - 0.27 * fr ** 1.5, dx = Math.sin(t), dz = fz;
        const rr = Math.max(0.06, profR(y));
        let r = 1 / Math.sqrt((dx / rr) ** 2 + (dz / (zs * rr)) ** 2) + br * 0.8;
        if (K.pi) { // on top of the cape, then falling off its rim
          const h = y - neck;
          if (h > -0.1) r = Math.max(r, capeR(h - br) + 0.004);
          else if (h > -0.18) r = Math.max(r, 0.245 + br - (-0.1 - h) * 0.7);
        } else r = Math.max(r, 0.09 + br);
        B.push({ g: sphG(6, 4), m: xf(dx * r, y, dz * r, 0, 0, 0, br), col: big ? (pearl ? '#c0392b' : amber ? '#5e1c10' : '#3f8a6a') : pearl ? '#f4efe4' : amber ? '#a8461a' : '#7a3a2a', pbr: pearl && !big ? PBR.pearl : PBR.jewel, ol: false, hemW: 0.12 * fr });
      }
    }
    // 两条胳膊：袖子、袖口、手（绕肩点摆动）
    const SLV = {
      wide: [[0.001, -0.285], [0.092, -0.285], [0.097, -0.265], [0.088, -0.2], [0.077, -0.12], [0.067, -0.04], [0.055, 0.0], [0.001, 0.025]],
      narrow: [[0.001, -0.27], [0.066, -0.27], [0.07, -0.25], [0.066, -0.16], [0.061, -0.06], [0.052, 0.0], [0.001, 0.025]],
      hoof: [[0.001, -0.28], [0.082, -0.28], [0.086, -0.262], [0.07, -0.22], [0.064, -0.15], [0.06, -0.06], [0.052, 0], [0.001, 0.025]],
      coat: [[0.001, -0.27], [0.082, -0.27], [0.085, -0.25], [0.08, -0.19], [0.062, -0.16], [0.06, -0.06], [0.052, 0], [0.001, 0.025]],
    };
    const armLen = child ? 0.22 : 0.29;
    const handAt = [];
    for (const sd of [-1, 1]) {
      const am = xf(sd * sh[0], sh[1], sh[2], 0, 0, sd * 0.12);
      const A = (g, m, c, pbr, extra = {}) => B.push({ g, m: am.clone().multiply(m), col: c, pbr, arm: sd, ...extra });
      if (K.sleeve === 'puff') {
        A(sphG(16, 12), xf(0, -0.02, 0, 0, 0, 0, 0.085, 0.075, 0.085), col, PBR.silk, { c2: trim });
        A(torG(0.06, 0.012, 6, 20), xf(0, -0.085, 0, Math.PI / 2), '#fbf7f0', PBR.lace, { ol: false });
        A(capG(0.036, armLen - 0.1, 10), xf(0, -armLen * 0.6, 0.0), child ? skin : '#fbf8f2', child ? PBR.skin : PBR.cotton);
      } else {
        A(latheG(SLV[K.sleeve] || SLV.narrow, 18, 10), xf(0, 0, 0, 0, 0, 0, 1, armLen / 0.285, 1), K.robe === 'buzi' ? inner : col, K.robe === 'plain' || K.robe === 'short' ? PBR.cotton : PBR.silk, { uv: 'slv', c2: trim });
        if (K.sleeve === 'coat') A(torG(0.05, 0.016, 6, 18), xf(0, -armLen - 0.005, 0, Math.PI / 2), '#fbf7f0', PBR.lace, { ol: false });
      }
      const hy = -armLen - 0.035;
      const gl = K.sleeve === 'puff' && !child, hcol = gl ? '#fbf8f2' : skin, hp = gl ? PBR.cotton : PBR.skin;
      // Hand: a flattened mitten (fingers together) with a thumb standing off its front-inner side. Both get a fine, warm
      // outline instead of the heavy dark ring, so the pair reads as hands rather than two balls under the cuffs.
      const hol = { olc: mixHex(hcol, '#7a3a2a', 0.5), olw: 0.5 };
      A(sphG(14, 10), xf(0, hy, 0.01, 0, 0, 0, 0.039, 0.05, 0.032), hcol, hp, hol);
      A(sphG(10, 8), xf(-sd * 0.027, hy + 0.008, 0.034, 0.35, 0, -sd * 0.62, 0.016, 0.027, 0.016), hcol, hp, { ...hol, olw: 0.35 });
      if (K.bangle && sd === 1) A(torG(0.047, 0.011, 6, 20), xf(0, hy + 0.045, 0.012, Math.PI / 2, 0, 0), K.bangle, PBR.jewel, { ol: false }); // jade bangle (the nanny)
      handAt.push([sd, am.clone().multiply(xf(0, hy, 0.012))]);
    }
    const right = handAt.find(h => h[0] === -1)[1];
    const RH = (g, m, c, pbr, extra = {}) => B.push({ g, m: right.clone().multiply(m), col: c, pbr, arm: -1, ...extra });
    if (K.spear) { // 长枪：枪杆、枪头、红缨
      RH(cylG(0.012, 0.012, 1.5, 8), xf(0, 0.55, 0.02), C.wood, PBR.wood);
      RH(coneG(0.026, 0.15, 10), xf(0, 1.37, 0.02), '#d0d4da', PBR.silver);
      RH(sphG(10, 8), xf(0, 1.25, 0.02, 0, 0, 0, 0.045, 0.06, 0.045), '#c0262d', PBR.silk, { ol: false });
    }
    if (K.whisk) { // 拂尘: red-lacquered handle with gold ends; a bundle of white horsehair springs from the top, arcs forward and falls
      const hf = xf(0, 0, 0.03, 0.45, 0, 0), HW = (g, m, c, pbr) => RH(g, hf.clone().multiply(m), c, pbr, { ol: false });
      HW(cylG(0.0085, 0.0105, 0.26, 10), xf(0, 0.06, 0), '#7a2a22', PBR.enamel);
      HW(cylG(0.015, 0.012, 0.03, 12), xf(0, 0.2, 0), C.gold, PBR.gold);
      HW(sphG(10, 8), xf(0, -0.072, 0, 0, 0, 0, 0.0135), C.gold, PBR.gold);
      const r0 = [0, 0.215 * Math.cos(0.45), 0.03 + 0.215 * Math.sin(0.45)], ry = new T.Vector3(...r0).applyMatrix4(right).y;
      const tones = ['#f7f4ee', '#ece5d8', '#fbf9f4', '#e6dfd0'];
      for (let k = 0; k < 12; k++) { // strands fan out a little and differ in length, so the tuft reads as hair, not a cone
        const dx = ((k / 11) * 2 - 1) * 0.026, dz = ((k % 3) - 1) * 0.011, L = 0.33 + ((k * 37) % 7) * 0.009;
        const P = [[0, 0, 0], [dx * 0.4, 0.025, 0.035 + dz], [dx * 0.8, 0, 0.075 + dz], [dx * 1.1, -0.1, 0.095 + dz], [dx * 1.3, -L * 0.62, 0.085 + dz], [dx * 1.45, -L, 0.07 + dz]].map(([x, y, z]) => [r0[0] + x, r0[1] + y, r0[2] + z]);
        RH(taperG(P, 0.0135, 0.004, 14, 6), xf(0, 0, 0), tones[k % 4], PBR.silk, { ol: false, tas: [ry, 0.34] });
      }
    }
    if (K.nails) for (const dx of [-0.012, 0.012]) RH(coneG(0.007, 0.075, 8), xf(dx, -0.045, 0.03, Math.PI - 0.5, 0, 0), C.gold, PBR.gold, { ol: false });
    // Carried things for palace walkers (mods tray / basket). Both rest where the folded hands meet in front of the
    // body (fold pose: hands at about x ±0.09, y 0.49, z 0.24), so they hang on the body, not on one swinging arm
    if (K.carry === 'tray') { // round red-lacquer tray: a blue-and-white teapot and two cups
      const ty = 0.528, tz = 0.25;
      B.push({ g: cylG(1, 0.92, 1, 28), m: xf(0, ty, tz, 0, 0, 0, 0.135, 0.022, 0.135), col: '#9e2a22', pbr: PBR.enamel });
      B.push({ g: torG(1, 0.08, 6, 28), m: xf(0, ty + 0.012, tz, Math.PI / 2, 0, 0, 0.13, 0.13, 0.13), col: '#7e1d17', pbr: PBR.enamel, ol: false });
      B.push({ g: sphG(14, 10), m: xf(-0.04, ty + 0.045, tz, 0, 0, 0, 0.044, 0.038, 0.044), col: '#f4f1ea', pbr: PBR.enamel, ol: false });
      B.push({ g: cylG(1, 1, 1, 14), m: xf(-0.04, ty + 0.048, tz, 0, 0, 0, 0.0455, 0.012, 0.0455), col: '#3d5f9a', pbr: PBR.enamel, ol: false });
      B.push({ g: sphG(8, 6), m: xf(-0.04, ty + 0.087, tz, 0, 0, 0, 0.012, 0.01, 0.012), col: '#3d5f9a', pbr: PBR.enamel, ol: false });
      B.push({ g: coneG(1, 1, 8), m: xf(-0.09, ty + 0.055, tz + 0.012, 0, 0, 0.95, 0.01, 0.045, 0.01), col: '#f4f1ea', pbr: PBR.enamel, ol: false });
      for (const dz of [-0.035, 0.035]) {
        B.push({ g: cylG(1, 0.7, 1, 12), m: xf(0.055, ty + 0.023, tz + dz, 0, 0, 0, 0.02, 0.024, 0.02), col: '#f4f1ea', pbr: PBR.enamel, ol: false });
        B.push({ g: cylG(1, 1, 1, 12), m: xf(0.055, ty + 0.03, tz + dz, 0, 0, 0, 0.0205, 0.005, 0.0205), col: '#3d5f9a', pbr: PBR.enamel, ol: false });
      }
    }
    if (K.carry === 'basket') { // bamboo basket on a bail handle, heaped with cut flowers
      const by = 0.385, bz = 0.25;
      B.push({ g: cylG(1, 0.78, 1, 20), m: xf(0, by, bz, 0, 0, 0, 0.1, 0.075, 0.1), col: '#c9a25e', pbr: PBR.straw });
      B.push({ g: torG(1, 0.07, 6, 22), m: xf(0, by + 0.036, bz, Math.PI / 2, 0, 0, 0.1, 0.1, 0.1), col: '#a8803e', pbr: PBR.straw, ol: false });
      B.push({ g: torG(1, 0.05, 5, 20, Math.PI), m: xf(0, by + 0.035, bz, 0, 0, 0, 0.1, 0.115, 0.1), col: '#a8803e', pbr: PBR.straw, ol: false });
      const FL = [[-0.04, 0.02, '#f4a9bd'], [0.035, 0.03, '#f6d36b'], [0.0, -0.04, '#ffffff'], [0.05, -0.03, '#e8558a'], [-0.05, -0.03, '#f7c4d2']];
      B.push({ g: sphG(10, 8), m: xf(0, by + 0.04, bz, 0, 0, 0, 0.085, 0.03, 0.085), col: '#5f8f4a', pbr: PBR.silk, ol: false });
      for (const [dx, dz, c] of FL) B.push({ g: sphG(10, 8), m: xf(dx, by + 0.06, bz + dz, 0, 0, 0, 0.03, 0.022, 0.03), col: c, pbr: PBR.silk, ol: false });
    }

    if (K.carry === 'broom') { // bamboo broom held across the body: the handle runs through both folded hands, the bristles sweep by the right foot
      const a = 0.546, b = -0.2445; // rz then rx turn the y axis onto the handle direction (-0.52, 0.83, -0.21)
      B.push({ g: cylG(1, 1, 1, 8), m: xf(0, 0.5, 0.27, b, 0, a, 0.011, 0.8, 0.011), col: '#c9b27a', pbr: PBR.wood, ol: false });
      B.push({ g: cylG(1, 1, 1, 8), m: xf(0.2, 0.18, 0.35, b, 0, a, 0.02, 0.03, 0.02), col: '#5a4a3a', pbr: PBR.cotton, ol: false });
      B.push({ g: coneG(1, 1, 10), m: xf(0.27, 0.1, 0.378, b, 0, a, 0.11, 0.24, 0.035), col: '#b39a62', pbr: PBR.straw, ol: false });
    }
    if (K.carry === 'lantern') { // night hand lantern: a lacquered stick from the folded hands, a round red gauze lantern hanging off its tip
      // the gauze is self-lit (glow channel 0.85, above the ghost band, so no cyan rim); the lantern and its cord swing on the tassel spring
      const lx = 0, lz = 0.46, ly = 0.545, sw = { tas: [0.66, 0.2] };
      B.push({ g: cylG(1, 1, 1, 8), m: xf(0, 0.58, 0.355, 0.92, 0, 0, 0.0075, 0.265, 0.0075), col: '#5b2318', pbr: PBR.wood, ol: false });
      B.push({ g: sphG(8, 6), m: xf(lx, 0.662, lz, 0, 0, 0, 0.011), col: C.gold, pbr: PBR.gold, ol: false });
      B.push({ g: cylG(1, 1, 1, 6), m: xf(lx, 0.637, lz, 0, 0, 0, 0.003, 0.045, 0.003), col: '#3a1a12', pbr: PBR.cotton, ol: false, ...sw });
      B.push({ g: cylG(1, 1, 1, 14), m: xf(lx, 0.609, lz, 0, 0, 0, 0.032, 0.014, 0.032), col: C.gold, pbr: PBR.gold, ol: false, ...sw });
      B.push({ g: sphG(18, 14), m: xf(lx, ly, lz, 0, 0, 0, 0.068, 0.062, 0.068), col: '#f2643c', pbr: [0.6, 0, 0.2, 0.85], ol: false, ...sw });
      for (let k = 0; k < 3; k++) B.push({ g: torG(1, 0.035, 4, 28), m: xf(lx, ly, lz, 0, (k * Math.PI) / 3, 0, 0.0695, 0.0635, 0.0695), col: '#9e2418', pbr: PBR.silk, ol: false, ...sw });
      B.push({ g: cylG(1, 1, 1, 14), m: xf(lx, 0.481, lz, 0, 0, 0, 0.03, 0.012, 0.03), col: C.gold, pbr: PBR.gold, ol: false, ...sw });
      B.push({ g: sphG(8, 6), m: xf(lx, 0.472, lz, 0, 0, 0, 0.008), col: C.gold, pbr: PBR.gold, ol: false, ...sw });
      B.push({ g: cylG(0.004, 0.016, 0.07, 8), m: xf(lx, 0.432, lz), col: '#c8203a', pbr: PBR.silk, ol: false, ...sw });
    }
    // ===== 头 =====
    H.push({ g: headG(), m: xf(0, hc, 0, 0, 0, 0, R, R * 0.96, R * 0.95), col: skin, pbr: PBR.skin, uv: 'face' });
    if (K.hair !== 'girl' && K.hair !== 'curls') for (const sd of [-1, 1]) { // ears: a thin outlined disc turned a little forward, with a darker hollow, so they read from the front
      const em = xf(sd * (R * 0.97 + 0.006), hc - 0.02, -0.01, 0, -sd * 0.55, sd * 0.12);
      H.push({ g: sphG(12, 10), m: em.clone().multiply(xf(0, 0, 0, 0, 0, 0, 0.016, 0.05, 0.036)), col: skin, pbr: PBR.skin, olc: mixHex(skin, '#7a3a2a', 0.55) });
      H.push({ g: sphG(10, 8), m: em.clone().multiply(xf(sd * 0.009, -0.004, 0.002, 0, 0, 0, 0.007, 0.032, 0.021)), col: mixHex(skin, '#c0705a', 0.35), pbr: PBR.skin, ol: false });
    }
    const hc0 = hairCol(hair, K.hair === 'queue' ? 0.1 : 0.35); // queue: the side hair sits right where the static ring would be, so keep it dark
    if (K.hair !== 'none') H.push({ g: hairG(K.hair || 'qing', 1), m: xf(0, hc, 0, 0, 0, 0, R, R * 0.96, R * 0.95), col: hc0, pbr: K.hair === 'queue' ? PBR.hairM : PBR.hair, uv: 'hair', olc: hslHex(hsl(hair).h, 0.3, 0.06) });
    const TOP = hc + R * 0.95;
    const HP = (g, m, c, pbr, extra = {}) => H.push({ g, m, col: c, pbr, ...extra });
    // 旗头的燕尾（脑后扁髻）
    if ((K.hair === 'qing' || K.hair === 'fringe') && K.head !== 'knot') HP(sphG(16, 10), xf(0, hc - R * 0.72, -R * 0.74, 0.55, 0, 0, 0.15, 0.058, 0.085), hc0, PBR.hair, { uv: 'hair', olc: '#120e14' });
    // 两缕垂发：从额角顺着脸边垂到腮边，盖住一点发际线，不像戴了顶帽子
    if (K.male && K.hair === 'bang') for (const sd of [-1, 1]) HP(sphG(8, 6), xf(sd * R * 0.93, hc - 0.012, 0.055, 0, 0, 0, 0.024, 0.07, 0.034), hc0, PBR.hair, { ol: false }); // short sideburns in front of the ears
    if ((K.hair === 'qing' || K.hair === 'fringe' || K.hair === 'bang') && !K.male) for (const sd of [-1, 1]) {
      const pt = (deg, dy, r) => { const a = (deg * Math.PI) / 180, h = Math.sqrt(1 - dy * dy); return [sd * h * Math.sin(a) * R * r, hc + dy * R * 0.96 * r, h * Math.cos(a) * R * 0.95 * r]; };
      HP(taperG([pt(58, 0.3, 1.02), pt(66, 0.06, 1.07), pt(71, -0.2, 1.09), pt(71, -0.46, 1.08), pt(67, -0.66, 1.05)], 0.03, 0.011, 12, 8), null, hair, PBR.hair, { olc: '#120e14', tas: [hc + 0.1 * R, R * 1.6] }); // sculpted locks hanging straight down in front of the ears to the jaw, as in the portraits; the free ends swing a little with the tassel spring (about 0.4 of its travel at the tip, so they never swing into the jaw)
    }
    // 男子辫子
    if (K.hair === 'queue') {
      for (let k = 0; k < 8; k++) HP(sphG(6, 4), xf(0, hc - 0.06 - k * 0.055, -R * 0.93 - k * 0.006, 0.15, 0, k % 2 ? 0.35 : -0.35, 0.032 - k * 0.002, 0.04, 0.026), hair, PBR.hair, { tas: [hc - 0.04, 0.45], ol: false });
      HP(coneG(0.022, 0.07, 8), xf(0, hc - 0.53, -R * 0.98, Math.PI), '#16141c', PBR.silk, { tas: [hc - 0.04, 0.45], ol: false });
    }
    if (K.part) { // side-parted hair with some lift on top, and short sideburns (Sir Edmund, matching his portrait)
      const olc = hslHex(hsl(hair).h, 0.3, 0.08);
      HP(sphG(18, 12), xf(-0.02, hc + R * 0.76, R * 0.32, -0.38, 0, 0.12, 0.215, 0.058, 0.165), hc0, PBR.hair, { uv: 'hair', olc });
      HP(sphG(14, 10), xf(0.085, hc + R * 0.6, R * 0.6, -0.75, 0.3, -0.38, 0.13, 0.042, 0.1), hc0, PBR.hair, { uv: 'hair', olc });
      for (const sd of [-1, 1]) HP(sphG(8, 6), xf(sd * R * 0.925, hc - 0.02, 0.06, 0, 0, 0, 0.022, 0.065, 0.032), hc0, PBR.hair, { ol: false });
    }
    // 耳坠
    if (!K.male && kind !== 'west_girl' && kind !== 'maid') for (const sd of [-1, 1]) {
      if (K.ear3) { for (let k = 0; k < 3; k++) HP(sphG(6, 4), xf(sd * (R * 0.975 + 0.004), hc - 0.045 - k * 0.022, -0.008 + k * 0.004, 0, 0, 0, 0.0105), '#f6f0e4', PBR.pearl, { ol: false }); continue; } // 一耳三钳
      if (kind === 'dowager') { for (const [y, r] of [[0.07, 0.01], [0.093, 0.012], [0.122, 0.017]]) HP(sphG(8, 6), xf(sd * R * 0.97, hc - y, -0.006, 0, 0, 0, r), C.gold, PBR.gold, { ol: false, tas: [hc - 0.06, 0.08] }); continue; } // gold gourd earrings
      HP(sphG(6, 4), xf(sd * R * 0.97, hc - 0.07, -0.006, 0, 0, 0, 0.012), C.gold, PBR.gold, { ol: false });
      HP(sphG(6, 4), xf(sd * R * 0.97, hc - 0.1, -0.006, 0, 0, 0, 0.015, 0.018, 0.015), kind === 'west_lady' ? '#f6f0e4' : '#2f9a7a', kind === 'west_lady' ? PBR.pearl : PBR.jewel, { ol: false, tas: [hc - 0.06, 0.08] });
    }
    // 头饰
    const head = K.head, lvl = K.lvl ?? 0, muted = !!K.muted;
    const hairBase = () => HP(sphG(16, 10), xf(0, TOP - 0.03, -0.03, 0, 0, 0, 0.17, 0.11, 0.16), hc0, PBR.hair, { uv: 'hair', olc: '#120e14' });
    if (head === 'bun') { // 小两把头：宫女是小横髻；主角 0 档红头绳一朵花、1 档两朵花（青白玉簪）、2 档金簪三朵花加穗子、3 档髻最大
      const maid = kind === 'maid' && !K.board, bw = 0.16;
      if (K.twin) for (const sd of [-1, 1]) { // 两个圆髻（小桃）：髻上一道箍，髻下前侧扎一只蝴蝶结，两条带子垂下来
        const a = 0.82, r = R + 0.03, cx = sd * Math.sin(a) * r, cy = hc + Math.cos(a) * r * 0.96;
        HP(sphG(18, 12), xf(cx, cy, -0.03, 0, 0, -sd * 0.5, 0.088, 0.084, 0.086), hc0, PBR.hair, { uv: 'hair', olc: '#120e14' });
        HP(torG(0.062, 0.013, 6, 20), xf(cx - sd * Math.sin(a) * 0.045, cy - Math.cos(a) * 0.045, -0.03, -Math.PI / 2, sd * a, 0), mixHex(hair, '#000000', 0.25), PBR.hair, { ol: false });
        const bm = xf(sd * 0.236, hc + 0.1, 0.09, 0, sd * 0.95, -sd * 0.4), at = m => bm.clone().multiply(m), bc = K.twin;
        for (const k of [-1, 1]) {
          HP(sphG(12, 8), at(xf(k * 0.056, 0.006, 0, 0, 0, -k * 0.25, 0.06, 0.04, 0.02)), bc, PBR.satin, { olc: '#7a3a52' });
          HP(sphG(10, 6), at(xf(k * 0.024, -0.07, -0.004, 0, 0, k * 0.22, 0.02, 0.066, 0.008)), bc, PBR.satin, { ol: false, tasW: 0.35 });
        }
        HP(sphG(10, 8), at(xf(0, 0, 0.01, 0, 0, 0, 0.025, 0.025, 0.02)), mixHex(bc, '#ffffff', 0.2), PBR.satin, { ol: false });
      }
      else if (maid) {
        HP(sphG(18, 12), xf(0, TOP - 0.012, -0.05, -0.25, 0, 0, bw, 0.06, 0.075), hc0, PBR.hair, { uv: 'hair', olc: '#120e14' });
        flower(H, xf(-bw * 0.62, TOP + 0.02, 0.0, -0.3, -0.4, 0), 0.72, '#f7c6d3', C.gold);
        HP(torG(0.045, 0.009, 5, 16), xf(bw * 0.55, TOP + 0.004, -0.03, 0, 0.5, 0), mixHex(col, '#ffffff', 0.45), PBR.silk, { ol: false });
      } else if (lvl <= 1 && !K.flw) { // rank 0-1, as in the starting portrait and the 秀女 portrait: a round wound bun on the crown, a white silk flower on its left, a jade pin and a pink flower at rank 1
        const bz = -0.05, by = TOP + 0.028, tilt = -0.32;
        const bunC = mixHex(hair, '#000000', 0.08);
        HP(sphG(20, 14), xf(0, by, bz, tilt, 0, 0, 0.1, 0.08, 0.094), bunC, PBR.hair, { olc: '#120e14' });
        for (let i = 0; i < 7; i++) { // wound rolls: plump lobes around the bun (sculpted like the portrait's), not strand texture
          const a = (i / 7) * Math.PI * 2 + 0.2;
          HP(sphG(12, 10), xf(Math.sin(a) * 0.062, by + 0.006, bz + Math.cos(a) * 0.058, tilt, a, 0, 0.04, 0.074, 0.05), bunC, PBR.hair, { ol: false });
        }
        HP(torG(0.084, 0.009, 5, 24), xf(0, by - 0.05, bz + 0.012, tilt + Math.PI / 2, 0, 0), lvl === 0 ? mixHex(col, '#ffffff', 0.55) : '#cfe6da', lvl === 0 ? PBR.silk : PBR.jewel, { ol: false }); // tie at the base
        const fm = xf(-0.092, by + 0.03, bz + 0.07, -0.25, -0.55, 0.2);
        for (const [x, y, rz] of [[-0.05, -0.032, 0.6], [0.05, -0.04, -0.5]]) H.push({ g: sphG(8, 6), m: fm.clone().multiply(xf(x, y, -0.008, 0, 0, rz, 0.04, 0.017, 0.006)), col: '#6f9e6a', pbr: PBR.silk, ol: false });
        flower(H, fm, 1.75, '#ffffff', '#f2c94c', 5, 2);
        if (lvl === 1) {
          flower(H, xf(0.094, by + 0.012, bz + 0.06, -0.25, 0.6, -0.2), 1.15, '#f4a9bd', C.gold, 5, 1);
          HP(cylG(0.0075, 0.0075, 0.24, 8), xf(0.01, by + 0.012, bz - 0.01, 0, 0, Math.PI / 2 - 0.2), '#cfe6da', PBR.jewel, { ol: false });
          for (const sd of [-1, 1]) HP(sphG(8, 6), xf(0.01 + sd * 0.117, by + 0.012 - sd * 0.024, bz - 0.01, 0, 0, 0, 0.013), '#cfe6da', PBR.jewel, { ol: false });
        }
      } else { // 秀女到贵人：头发盘成一块扁横板（中间略收，往后弯），扁方横穿露出两头；正面插花带叶，2 档起两边垂珍珠穗子
        const k = lvl <= 1 ? 0.84 : lvl === 2 ? 0.92 : 1; // 位分越高髻越大
        const bm = xf(0, TOP + 0.012, -0.055, -0.3, 0, 0, k, k, k), at = (x, y, z) => bm.clone().multiply(xf(x, y, z - 0.3 * x * x));
        const a = lin(hair), b = lin(mixHex(hair, '#8a7f99', 0.22));
        HP(bunBoard(), bm, (x, y) => { const t = 0.5 + 0.5 * Math.sin(y * 230 + Math.sin(x * 22) * 1.6); return [0, 1, 2].map(i => a[i] + (b[i] - a[i]) * t * t); }, PBR.hair, { olc: '#120e14' }); // 一圈圈盘起来的发丝
        const jade = lvl <= 1, pc = jade ? '#cfe6da' : C.gold, pp = jade ? PBR.jewel : PBR.gold;
        for (const sd of [-1, 1]) { // 扁方两头
          HP(cylG(0.011, 0.011, 0.07, 8), at(sd * 0.285, -0.01, 0).multiply(xf(0, 0, 0, 0, 0, Math.PI / 2)), pc, pp, { ol: false });
          HP(sphG(8, 6), at(sd * 0.322, -0.01, 0).multiply(xf(0, 0, 0, 0, 0, 0, 0.019)), pc, pp, { ol: false });
        }
        if (lvl === 0) HP(torG(0.05, 0.01, 5, 18), xf(0, TOP - 0.03, -0.085, 0.3, 0, 0, 1.25, 1, 0.75), '#c8323a', PBR.silk, { ol: false }); // 红头绳
        const leaf = (x, y, rz) => H.push({ g: sphG(8, 6), m: at(x, y, 0.035).multiply(xf(0, 0, 0, 0, 0, rz, 0.036, 0.015, 0.006)), col: '#5f9a6a', pbr: PBR.silk, ol: false });
        const fl = K.flw ? [[-0.17, 0.045, K.flw, 1.25, 2], [0.17, 0.045, K.flw, 1.25, 2]] : [[-0.17, 0.045, '#f4a9bd', 1.3, 2], [0.17, 0.045, '#ffffff', 1.15, 2], [0, 0.07, '#e98aa8', 1.5, 2]];
        const n = Math.min(fl.length, lvl === 0 ? 1 : lvl === 1 ? 2 : 3);
        for (let i = 0; i < n; i++) {
          const [x, y, c, sz, ly] = fl[i];
          leaf(x - 0.045, y - 0.03, 0.5); leaf(x + 0.05, y - 0.028, -0.4);
          flower(H, at(x, y, 0.05).multiply(xf(0, 0, 0, -0.1, x * 1.2, 0)), sz, c, C.gold, 6, ly);
        }
        if (K.flw) { // 正中一颗蓝宝石、两颗金珠；左边垂一条金穗子
          HP(sphG(12, 10), at(0, 0.055, 0.05).multiply(xf(0, 0, 0, 0, 0, 0, 0.034, 0.024, 0.02)), K.flw, PBR.jewel, { ol: false });
          for (const sd of [-1, 1]) HP(sphG(8, 6), at(sd * 0.05, 0.05, 0.045).multiply(xf(0, 0, 0, 0, 0, 0, 0.014)), C.gold, PBR.gold, { ol: false });
          const c = new T.Vector3(-0.235, -0.05, 0.02 - 0.3 * 0.055).applyMatrix4(bm);
          strand(H, c.x, c.y, c.z, 3, 0.024, 0.01, [C.gold, C.gold, K.flw], C.gold, 0.2);
        } else if (lvl >= 2) for (const sd of [-1, 1]) { // 珍珠穗子
          const c = new T.Vector3(sd * 0.24, -0.05, 0.02 - 0.3 * 0.0576).applyMatrix4(bm);
          strand(H, c.x, c.y, c.z, lvl >= 3 ? 6 : 4, 0.022, 0.0095, ['#f6f0e4', '#f6f0e4', '#f2a5b8'], '#e0728e', 0.2);
        }
      }
    } else if (head === 'lachi') { // 大拉翅：缎面扇板 + 头座 + 扁方 + 大花；流苏 4 档一串、5 档同侧两串、6 档两侧三串
      const bs = (K.bs || 1) * 1.08, by = K.by ?? -0.075; // board scale (smaller for the lower ranks), and its base height against the crown
      HP(cylG(0.12, 0.14, 0.075, 20), xf(0, TOP + by - 0.03, -0.06, -0.2), '#1d2034', PBR.satin);
      const shp = new T.Shape();
      shp.moveTo(-0.15, 0); shp.lineTo(0.15, 0); shp.lineTo(0.31, 0.2); shp.quadraticCurveTo(0.35, 0.26, 0.29, 0.27); shp.quadraticCurveTo(0, 0.295, -0.29, 0.27); shp.quadraticCurveTo(-0.35, 0.26, -0.31, 0.2); shp.closePath();
      const bg = cached('lachi', () => {
        const g = new T.ExtrudeGeometry(shp, { depth: 0.036, bevelEnabled: true, bevelSize: 0.007, bevelThickness: 0.007, bevelSegments: 2, curveSegments: seg(8, 3) });
        g.translate(0, 0, -0.018);
        const p = g.attributes.position;
        for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) - 0.22 * p.getX(i) ** 2);
        g.computeVertexNormals();
        return g;
      });
      const bm = xf(0, TOP + by, -0.03, -0.16, 0, 0, bs, bs, bs);
      HP(bg, bm, muted ? '#1a1a24' : '#1d2034', PBR.satin, { olc: '#07070c' });
      const at = (x, y, z) => bm.clone().multiply(xf(x, y, z));
      const crest = K.crest || 0, dow = crest === 'dow';
      HP(cylG(0.009, 0.009, 0.56, 8), at(0, 0.055, 0.03).multiply(xf(0, 0, 0, 0, 0, Math.PI / 2)), muted && !dow ? '#d8dde6' : C.gold, muted && !dow ? PBR.silver : PBR.gold, { ol: false });
      if (!crest) { // flowers left / centre / right: silk flowers below rank 4, gold flowers with pearl hearts at rank 4, then red ones (as in the portraits)
        const big = muted ? '#3a5a8c' : kind === 'consort' ? '#d23848' : ['#f08aa8', '#e0506e', '#d23c4f'][Math.max(0, Math.min(2, lvl - 4))]; // Consort Yi: crimson peonies, as in her portrait
        const gold4 = !muted && !K.fl3 && kind !== 'consort' && lvl === 4;
        const fl3 = K.fl3 || (muted ? ['#4f9a86', big, '#4f9a86'] : lvl <= 3 && kind !== 'consort' ? ['#86b8ea', '#f2a7b8', '#f08aa8'] : gold4 ? ['#e6b84c', '#e6b84c', '#e6b84c'] : kind === 'consort' ? [big, big, big] : [big, big, '#ffffff']);
        const mid = gold4 ? '#f6f0e4' : C.gold;
        if (fl3[1]) flower(H, at(0, 0.13, 0.045).multiply(xf(0, 0, 0, -0.1)), 1.85 + 0.15 * Math.max(0, lvl - 4), fl3[1], mid, 6, 2);
        else { // head maid: a blue jewel and two gold beads instead of the centre flower
          HP(sphG(12, 10), at(0, 0.11, 0.05).multiply(xf(0, 0, 0, 0, 0, 0, 0.038, 0.026, 0.02)), K.cj || '#4f86d0', PBR.jewel, { ol: false });
          for (const sd of [-1, 1]) HP(sphG(8, 6), at(sd * 0.055, 0.108, 0.045).multiply(xf(0, 0, 0, 0, 0, 0, 0.015)), C.gold, PBR.gold, { ol: false });
        }
        for (const sd of [-1, 1]) flower(H, at(sd * 0.2, 0.11, 0.04).multiply(xf(0, 0, 0, -0.1, sd * 0.25)), 1.4, fl3[sd < 0 ? 0 : 2], mid, 5, 1);
        for (const sd of [-1, 1]) HP(sphG(10, 8), at(sd * 0.3, 0.238, 0.004).multiply(xf(0, 0, 0, 0, 0, sd * -0.5, 0.03, 0.036, 0.026)), muted ? '#d8dde6' : C.gold, muted ? PBR.silver : PBR.gold, { olc: '#4a3008' }); // gilt corner caps
      }
      if (lvl >= 5 && !dow) for (let k = 0; k < 9; k++) HP(sphG(6, 4), at(-0.2 + k * 0.05, 0.022, 0.034).multiply(xf(0, 0, 0, 0, 0, 0, 0.011)), '#f6f0e4', PBR.pearl, { ol: false });
      if (lvl >= 6 && !crest) phoenix(H, at(0.24, 0.17, 0.05).multiply(xf(0, 0, 0, 0.2, -0.6, 0.3)), 0.8, C.gold, '#2f7fb8');
      if (dow) { // gold filigree crown with two jade cabochons and a ruby at the centre, pearl clusters on gold rosettes at both sides, gold knobs on the top corners, a gold tassel on the left
        const PL = '#f8f4ea', JD = '#5fbf9a', fz = 0.05, sz = x => fz - 0.22 * x * x;
        for (let i = 0; i < 5; i++) { const a = (i / 4 - 0.5) * Math.PI * 0.85; HP(sphG(8, 6), at(Math.sin(a) * 0.085, 0.1 + Math.cos(a) * 0.05, sz(Math.sin(a) * 0.085)).multiply(xf(0, 0, 0, 0, 0, -a, 0.032, 0.02, 0.009)), C.gold, PBR.gold, { ol: false }); }
        HP(cylG(0.01, 0.01, 0.2, 10), at(0, 0.088, fz + 0.004).multiply(xf(0, 0, 0, 0, 0, Math.PI / 2)), C.gold, PBR.gold, { ol: false });
        HP(sphG(14, 10), at(0, 0.178, fz + 0.016).multiply(xf(0, 0, 0, 0, 0, 0, 0.03, 0.044, 0.02)), JD, PBR.jewel, { ol: false });
        HP(torG(0.037, 0.007, 6, 22), at(0, 0.178, fz + 0.012).multiply(xf(0, 0, 0, 0, 0, 0, 0.92, 1.3, 1)), C.gold, PBR.gold, { ol: false });
        HP(sphG(12, 8), at(0, 0.118, fz + 0.022).multiply(xf(0, 0, 0, 0, 0, 0, 0.022, 0.026, 0.015)), JD, PBR.jewel, { ol: false });
        HP(sphG(8, 6), at(0, 0.088, fz + 0.022).multiply(xf(0, 0, 0, 0, 0, 0, 0.013)), '#c8203a', PBR.jewel, { ol: false });
        for (const sd of [-1, 1]) {
          const cx = sd * 0.2, cy = 0.14, cz = sz(cx);
          HP(cylG(0.036, 0.036, 0.008, 18), at(cx, cy, cz - 0.004).multiply(xf(0, 0, 0, Math.PI / 2, sd * 0.3, 0)), C.gold, PBR.gold, { ol: false });
          HP(sphG(12, 8), at(cx, cy, cz + 0.012).multiply(xf(0, 0, 0, 0, 0, 0, 0.023)), PL, PBR.pearl, { ol: false });
          for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; HP(sphG(8, 6), at(cx + Math.cos(a) * 0.044, cy + Math.sin(a) * 0.044, cz + 0.004).multiply(xf(0, 0, 0, 0, 0, 0, 0.015)), PL, PBR.pearl, { ol: false }); }
          HP(sphG(10, 8), at(sd * 0.3, 0.238, 0.004).multiply(xf(0, 0, 0, 0, 0, sd * -0.5, 0.034, 0.042, 0.03)), C.gold, PBR.gold, { olc: '#4a3008' });
        }
        const tp = new T.Vector3(-0.255, 0.075, 0.04).applyMatrix4(bm), tw = [tp.y + 0.01, 0.22];
        for (let k = 0; k < 3; k++) H.push({ g: sphG(8, 6), m: xf(tp.x, tp.y - k * 0.027, tp.z, 0, 0, 0, k === 1 ? 0.016 : 0.011), col: k === 1 ? PL : C.gold, pbr: k === 1 ? PBR.pearl : PBR.gold, tas: tw, ol: false });
        H.push({ g: coneG(0.018, 0.1, 10), m: xf(tp.x, tp.y - 0.115, tp.z), col: C.gold, pbr: PBR.gold, tas: tw, ol: false });
      } else if (crest) { // 7、8 档：正中金凤立在一排金羽前，下托金梁三颗珠；左边一簇珍珠垂金穗；右边 7 档金花，8 档两边各一只点翠小鸟；扇板上角包金
        const PL = '#f8f4ea', fz = 0.05, n = crest > 1 ? 9 : 7, fr = crest > 1 ? 0.09 : 0.075;
        for (let i = 0; i < n; i++) { // 金羽扇
          const a = (i / (n - 1) - 0.5) * Math.PI * 0.9;
          HP(sphG(8, 6), at(Math.sin(a) * fr * 0.55, 0.15 + Math.cos(a) * fr * 0.55, fz - 0.006).multiply(xf(0, 0, 0, 0, 0, -a, 0.022, fr * 0.62, 0.006)), C.gold, PBR.gold, { ol: false });
        }
        phoenix(H, at(0, 0.165, fz + 0.025).multiply(xf(0, 0, 0, 0.8, 0, 0)), crest > 1 ? 1.4 : 1.2, C.gold, crest > 1 ? '#2a8fd0' : C.gold);
        HP(cylG(0.011, 0.011, 0.2, 10), at(0, 0.112, fz + 0.012).multiply(xf(0, 0, 0, 0, 0, Math.PI / 2)), C.gold, PBR.gold, { ol: false }); // 金梁
        for (const [x, r] of [[-0.1, 0.017], [0, 0.021], [0.1, 0.017]]) HP(sphG(10, 8), at(x, 0.112, fz + 0.028).multiply(xf(0, 0, 0, 0, 0, 0, r)), PL, PBR.pearl, { ol: false });
        if (crest > 1) HP(sphG(10, 8), at(0, 0.272, fz - 0.004).multiply(xf(0, 0, 0, 0, 0, 0, 0.019)), PL, PBR.pearl, { ol: false }); // 顶珠
        for (const sd of [-1, 1]) HP(sphG(10, 8), at(sd * 0.3, 0.238, 0.004).multiply(xf(0, 0, 0, 0, 0, sd * -0.5, 0.034, 0.042, 0.03)), C.gold, PBR.gold, { olc: '#4a3008' }); // 上角包金
        for (const [x, y, r] of [[-0.215, 0.15, 0.021], [-0.178, 0.128, 0.016], [-0.248, 0.122, 0.015], [-0.208, 0.103, 0.014], [-0.172, 0.165, 0.012]]) HP(sphG(10, 8), at(x, y, 0.046).multiply(xf(0, 0, 0, 0, 0, 0, r)), PL, PBR.pearl, { ol: false });
        const tp = new T.Vector3(-0.255, 0.075, 0.04).applyMatrix4(bm), tw = [tp.y + 0.01, 0.22]; // 金穗：三颗金珠 + 一束金流苏
        for (let k = 0; k < 3; k++) H.push({ g: sphG(8, 6), m: xf(tp.x, tp.y - k * 0.027, tp.z, 0, 0, 0, k === 1 ? 0.016 : 0.011), col: C.gold, pbr: PBR.gold, tas: tw, ol: false });
        H.push({ g: coneG(0.018, crest > 1 ? 0.1 : 0.085, 10), m: xf(tp.x, tp.y - 0.115, tp.z), col: C.gold, pbr: PBR.gold, tas: tw, ol: false });
        if (crest > 1) for (const sd of [-1, 1]) { // 点翠小鸟 + 三颗珠
          phoenix(H, at(sd * 0.205, 0.15, 0.06).multiply(xf(0, 0, 0, 0.7, sd * 0.45, 0)), 0.72, '#35a3d6', '#1f6fb0', PBR.enamel);
          for (const [x, y, r] of [[0.05, -0.035, 0.014], [-0.045, -0.03, 0.013], [0.0, -0.055, 0.012]]) HP(sphG(8, 6), at(sd * 0.205 + x, 0.15 + y, 0.055).multiply(xf(0, 0, 0, 0, 0, 0, r)), PL, PBR.pearl, { ol: false });
        } else { // 右边一朵金花，花心一颗珠，两片金叶
          const gf = at(0.215, 0.13, 0.046);
          for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2 + Math.PI / 2; H.push({ g: sphG(8, 6), m: gf.clone().multiply(xf(Math.cos(a) * 0.022, Math.sin(a) * 0.022, 0, 0, 0, a, 0.023, 0.014, 0.006)), col: C.gold, pbr: PBR.gold, ol: false }); }
          for (const sd of [-1, 1]) H.push({ g: sphG(8, 6), m: gf.clone().multiply(xf(sd * 0.04, -0.03, -0.003, 0, 0, sd * 0.6, 0.026, 0.011, 0.005)), col: C.goldD, pbr: PBR.gold, ol: false });
          H.push({ g: sphG(8, 6), m: gf.clone().multiply(xf(0, 0, 0.007, 0, 0, 0, 0.012)), col: PL, pbr: PBR.pearl, ol: false });
        }
      }
      const [nl, nr] = K.tas || [1, 0];
      const tc = K.tasc || (muted ? ['#4f9a86', '#f6f0e4'] : lvl <= 4 ? [C.gold, C.gold, '#f6f0e4'] : ['#f6f0e4']), te = K.tase || (muted ? '#2a4a6a' : C.gold); // gold beads below rank 5, pearls above
      for (const [sd, cnt] of [[-1, nl], [1, nr]]) for (let k = 0; k < cnt; k++) {
        const c = new T.Vector3(sd * (0.3 - k * 0.04), 0.035, 0.03 - k * 0.012).applyMatrix4(bm);
        strand(H, c.x, c.y, c.z, lvl <= 3 ? 5 : 8, 0.026, 0.0115, tc, te, 0.24);
      }
    } else if (head === 'dianzi') { // 鎏金钿子（9 档）：后高前低的金框冠，满缀珠翠，正中一朵大花，两侧珠串
      hairBase();
      const dzg = cached('dianzi', () => {
        const s = new T.Shape();
        s.moveTo(-0.24, 0); s.lineTo(0.24, 0); s.lineTo(0.3, 0.26); s.quadraticCurveTo(0, 0.31, -0.3, 0.26); s.closePath();
        const g = new T.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 2, curveSegments: seg(8, 3) });
        g.translate(0, 0, -0.015);
        const p = g.attributes.position;
        for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) - 0.2 * p.getX(i) ** 2);
        g.computeVertexNormals();
        return g;
      });
      const bm = xf(0, TOP - 0.1, -0.04, -0.62);
      HP(dzg, bm, '#d9a53a', PBR.gold, { olc: '#4a3008' });
      for (let j = 0; j < 3; j++) for (let i = -3; i <= 3; i++) {
        const x = i * 0.068 * (1 + j * 0.08), y = 0.05 + j * 0.075, z = 0.024 - 0.2 * x * x;
        const red = (i + j) % 2 !== 0, c = red ? (muted ? '#5fae8f' : '#c8203a') : (muted ? '#f6f0e4' : '#2f7fb8');
        HP(sphG(6, 4), bm.clone().multiply(xf(x, y, z, 0, 0, 0, 0.017)), c, c === '#f6f0e4' ? PBR.pearl : PBR.jewel, { ol: false });
      }
      flower(H, bm.clone().multiply(xf(0, 0.15, 0.05)), 1.45, muted ? '#5fae8f' : '#d23c4f', C.gold, 6, 2);
      for (const sd of [-1, 1]) for (let k = 0; k < 2; k++) strand(H, sd * (0.205 + k * 0.022), TOP - 0.1, 0.06 - k * 0.07, 7, 0.025, 0.0105, ['#f6f0e4', '#f6f0e4', muted ? '#5fae8f' : '#c8203a'], muted ? '#2a4a6a' : '#c0262d', 0.2);
    } else if (head === 'jifu') { // emperor's summer court hat, as in his portrait: dark rim band, flared crown of red fringe, gold front plaque with three pearls, tiered gold finial
      const hm = xf(0, TOP - 0.125, -0.01, -0.1);
      HP(latheG([[0.232, 0], [0.272, 0.0], [0.29, 0.028], [0.293, 0.052], [0.272, 0.06], [0.24, 0.06]], 40, 8), hm, '#1b1a20', PBR.satin, { olc: '#050508' }); // flared dark brim band
      HP(torG(0.272, 0.0065, 6, 48), hm.clone().multiply(xf(0, 0.003, 0, Math.PI / 2, 0, 0)), C.gold, PBR.gold, { ol: false }); // gold edge
      const crown = cached('fringeCrown2', () => { // a flared drum of red fringe with a softly domed top, like the portrait's lampshade crown
        const g = latheG([[0.262, 0.045], [0.28, 0.075], [0.29, 0.11], [0.289, 0.15], [0.274, 0.188], [0.242, 0.222], [0.188, 0.25], [0.11, 0.27], [0.001, 0.278]], 64, 16).clone();
        const p = g.attributes.position;
        for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + 0.022 * Math.min(1, y / 0.06) * Math.sin(Math.atan2(x, z) * 72); p.setX(i, x * k); p.setZ(i, z * k); }
        g.computeVertexNormals();
        return g;
      });
      const red = lin('#d6322f'), redD = lin('#7a1216');
      HP(crown, hm, (x, y, z) => { const k = 0.5 + 0.5 * Math.sin(Math.atan2(x, z) * 72); return [0, 1, 2].map(i => red[i] + (redD[i] - red[i]) * k * 0.7); }, [0.7, 0, 0.9, 0], { olc: '#3a0a0c' });
      const pm = hm.clone().multiply(xf(0, 0.115, 0.296, -0.12));
      HP(capG(0.5, 0.9), pm.clone().multiply(xf(0, 0, 0, 0, 0, 0, 0.056, 0.05, 0.02)), C.gold, PBR.gold, { olc: '#6a4a10' });
      for (const dy of [-0.024, 0, 0.024]) HP(sphG(8, 6), pm.clone().multiply(xf(0, dy, 0.011, 0, 0, 0, 0.0085)), '#f6efe2', PBR.pearl, { ol: false });
      const tm = hm.clone().multiply(xf(0, 0.272, 0));
      HP(cylG(0.03, 0.038, 0.026, 14), tm.clone().multiply(xf(0, 0.012, 0)), C.gold, PBR.gold, { ol: false });
      HP(sphG(10, 8), tm.clone().multiply(xf(0, 0.042, 0, 0, 0, 0, 0.024)), C.gold, PBR.gold, { ol: false });
      HP(cylG(0.032, 0.032, 0.008, 14), tm.clone().multiply(xf(0, 0.066, 0)), C.gold, PBR.gold, { ol: false });
      HP(sphG(10, 8), tm.clone().multiply(xf(0, 0.09, 0, 0, 0, 0, 0.02)), C.gold, PBR.gold, { ol: false });
      HP(coneG(0.012, 0.045, 8), tm.clone().multiply(xf(0, 0.126, 0)), C.gold, PBR.gold, { ol: false });
    } else if (head === 'nuan') { // 暖帽：上翻帽檐、红缨帽顶、顶珠（官员加花翎）
      const hm = xf(0, TOP - 0.13, -0.01, -0.1);
      HP(latheG([[0.218, 0], [0.24, 0.0], [0.268, 0.045], [0.296, 0.12], [0.312, 0.17], [0.31, 0.182], [0.294, 0.18], [0.282, 0.13], [0.256, 0.06], [0.23, 0.016], [0.219, 0.001]], 36, 14), hm, '#17161a', PBR.fur, { olc: '#050506' });
      const dome = cached('dome3', () => { // tall flared brim (as in the portraits); only a low fringed crown shows above it
        const g = latheG([[0.222, 0.0], [0.24, 0.05], [0.262, 0.11], [0.278, 0.16], [0.27, 0.19], [0.24, 0.215], [0.18, 0.238], [0.1, 0.252], [0.001, 0.258]], 48, 14).clone();
        const p = g.attributes.position;
        for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), k = 1 + 0.02 * Math.sin(Math.atan2(x, z) * 40); p.setX(i, x * k); p.setZ(i, z * k); }
        g.computeVertexNormals();
        return g;
      });
      const red = lin('#c0262d'), redD = lin('#7e1418');
      HP(dome, hm, (x, y, z) => { const k = 0.5 + 0.5 * Math.sin(Math.atan2(x, z) * 40); return [0, 1, 2].map(i => red[i] + (redD[i] - red[i]) * k * 0.6); }, [0.72, 0, 0.9, 0], { olc: '#3a0a0c' });
      const tm = hm.clone().multiply(xf(0, 0.255, 0));
      HP(cylG(0.026, 0.034, 0.03, 12), tm.clone().multiply(xf(0, 0.012, 0)), C.gold, PBR.gold, { ol: false });
      {
        const btn = K.btn || (old || /2f3560/i.test(col) ? '#c0392b' : '#2f5fa8'); // rank button: ruby for the top ranks, crystal for the interpreter
        HP(sphG(12, 10), tm.clone().multiply(xf(0, 0.05, 0, 0, 0, 0, 0.028)), btn, PBR.jewel, { ol: false });
        if (K.plume ?? old) { // peacock feather only for those granted one (Lord Mu, the old Grand Secretary)
        const fm = tm.clone().multiply(xf(0, 0.02, -0.03, 0.85, 0, -0.3)); // stands up behind the crown and leans aside, so it reads from the front
        const g0 = lin('#6a7d58'), g1 = lin('#2f8a5e'), eye = lin('#1d2f6b'), ring = lin('#c9a640');
        HP(sphG(14, 10), fm.clone().multiply(xf(0, 0.145, 0, 0, 0, 0, 0.034, 0.155, 0.006)), (x, y) => { const t = (y + 1) / 2; if (t > 0.86) return eye; if (t > 0.8) return ring; return [0, 1, 2].map(i => g0[i] + (g1[i] - g0[i]) * t); }, PBR.satin, { ol: false, tasW: 0.4 });
        }
      }
    } else if (head === 'scholar') { // 太医黑方巾：下沿一圈厚边，上面略收的高筒、前半圈几道竖褶，平顶；正前一颗松石
      const hm = xf(0, TOP - 0.135, -0.012, -0.08);
      // soft felt pleats pressed into the crown itself (18 folds that fade out toward the centre of the top),
      // instead of thin rods that caught the light as white lines
      const crown = cached('scholarCrown', () => {
        const g = latheG([[0.236, 0], [0.252, 0.03], [0.254, 0.072], [0.242, 0.098], [0.216, 0.108], [0.212, 0.2], [0.202, 0.3], [0.182, 0.33], [0.001, 0.336]], 72, 16).clone(), p = g.attributes.position;
        for (let i = 0; i < p.count; i++) {
          const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = Math.hypot(x, z);
          if (y < 0.112 || r < 0.01) continue;
          const w = Math.min(1, (y - 0.112) / 0.03) * Math.min(1, r / 0.13), k = 1 - (0.015 * w * (1 - Math.abs(Math.sin(Math.atan2(x, z) * 9)))) / r;
          p.setX(i, x * k); p.setZ(i, z * k);
        }
        g.computeVertexNormals();
        return g;
      });
      HP(crown, hm, '#44444c', PBR.cotton, { olc: '#0c0c10' });
      HP(sphG(12, 10), hm.clone().multiply(xf(0, 0.062, 0.252, 0, 0, 0, 0.042, 0.042, 0.022)), '#3fb6c8', PBR.jewel, { ol: false });
      HP(torG(0.046, 0.007, 5, 18), hm.clone().multiply(xf(0, 0.062, 0.25)), '#44444c', PBR.cotton, { ol: false });
    } else if (head === 'liang') { // 侍卫红缨凉帽
      const hm = xf(0, TOP - 0.1, 0, -0.08);
      const straw = lin('#e2cd96'), strawD = lin('#c4ab70');
      HP(latheG([[0.001, 0.165], [0.04, 0.162], [0.12, 0.122], [0.22, 0.055], [0.296, 0.008], [0.302, 0.0], [0.29, -0.004], [0.2, 0.04], [0.1, 0.1], [0.001, 0.13]].reverse(), 36, 14), hm, (x, y, z) => { const k = 0.5 + 0.5 * Math.sin(Math.atan2(x, z) * 36); return [0, 1, 2].map(i => straw[i] + (strawD[i] - straw[i]) * k * 0.5); }, PBR.straw, { olc: '#4a3a18' });
      HP(latheG([[0.202, 0.066], [0.13, 0.126], [0.05, 0.17], [0.001, 0.182]], 36, 10), hm, '#c0262d', [0.72, 0, 0.9, 0], { ol: false });
      HP(sphG(10, 8), hm.clone().multiply(xf(0, 0.19, 0, 0, 0, 0, 0.022)), '#c9a24a', PBR.gold, { ol: false });
    } else if (head === 'skull') { // 太监瓜皮帽
      const seamC = lin('#3a3644'), capC = lin('#1c1a22');
      const capT = 0.41; // the cap's lower edge sits just above the brows, so the eyes and brows stay clear
      HP(cached('skull2', () => new T.SphereGeometry(1, seg(28, 12), seg(10, 5), 0, Math.PI * 2, 0, Math.PI * capT)), xf(0, hc, 0, 0, 0, 0, R * 1.06, R * 1.02, R * 1.01), (x, y, z) => { const a = Math.atan2(x, z) * 3 / Math.PI; return Math.abs(a - Math.round(a)) < 0.06 ? seamC : capC; }, PBR.satin, { olc: '#050508' });
      HP(cylG(0.262, 0.262, 0.034, 28, true), xf(0, hc + R * 0.96 * Math.cos(Math.PI * capT) - 0.01, 0), '#2a2830', PBR.satin);
      HP(sphG(10, 8), xf(0, hc + R * 1.02 + 0.012, 0, 0, 0, 0, 0.024), '#c0262d', PBR.silk, { ol: false });
    } else if (head === 'nanny') { // the nanny's black two-wing board (as in her portrait): a navy knot in front, a jade pin on the left wing
      const bm = xf(0, TOP - 0.03, -0.075, -0.28, 0, 0, 1.0, 0.92, 1.0), at = (x, y, z) => bm.clone().multiply(xf(x, y, z - 0.3 * x * x));
      HP(bunBoard(), bm, '#242227', PBR.hair, { olc: '#08070a' });
      HP(sphG(16, 12), at(0, 0.004, 0.045).multiply(xf(0, 0, 0, 0, 0, 0, 0.07, 0.048, 0.05)), '#2f3f66', PBR.satin, { olc: '#121828' });
      HP(cylG(0.038, 0.038, 0.012, 18), at(-0.17, 0.012, 0.048).multiply(xf(0, 0, 0, Math.PI / 2, 0, 0)), '#93d3b7', PBR.jewel, { olc: '#3f7a62' });
      HP(sphG(10, 8), at(-0.17, 0.012, 0.058).multiply(xf(0, 0, 0, 0, 0, 0, 0.016)), '#2e9a6a', PBR.jewel, { ol: false });
      HP(cylG(0.008, 0.008, 0.07, 8), at(-0.115, 0.035, 0.05).multiply(xf(0, 0, 0, 0, 0, -1.1)), '#93d3b7', PBR.jewel, { ol: false });
    } else if (head === 'knot') { // 嬷嬷圆髻 + 玉簪
      HP(sphG(16, 12), xf(0, hc + 0.12, -0.19, 0, 0, 0, 0.1, 0.095, 0.095), hc0, PBR.hair, { uv: 'hair', olc: '#120e14' });
      HP(cylG(0.007, 0.007, 0.28, 8), xf(0, hc + 0.13, -0.19, 0, 0, Math.PI / 2 - 0.2), '#5fae8f', PBR.jewel, { ol: false });
      flower(H, xf(0.07, hc + 0.18, -0.13, -0.6, 0.5, 0), 0.6, '#e4e6ea', '#5fae8f');
    } else if (head === 'bonnet') { // 洋夫人软帽：后脑帽身、框脸的帽檐、缎带、下巴的蝴蝶结
      const bc = mixHex(col, '#f4ecd8', 0.55);
      HP(cached('bon', () => new T.SphereGeometry(1, seg(24, 10), seg(14, 6), Math.PI * 0.9, Math.PI * 1.2, 0, Math.PI * 0.62)), xf(0, hc + 0.01, -0.02, 0, 0, 0, R * 1.13, R * 1.1, R * 1.12), bc, PBR.cotton);
      HP(cached('bon2', () => new T.SphereGeometry(1, seg(24, 10), seg(8, 4), 0, Math.PI * 2, 0, Math.PI * 0.36)), xf(0, hc + 0.012, -0.02, -0.42, 0, 0, R * 1.14, R * 1.11, R * 1.13), bc, PBR.cotton); // 帽顶整圈罩住，前沿往后掀，露出额前的头发
      const brim = cached('brim', () => gridG(26, 3, (u, v) => { const a = (u - 0.5) * Math.PI * 1.3, r = 0.27 + v * 0.06; return [Math.sin(a) * r, Math.cos(a) * r * 0.95 + 0.02, 0.04 + v * 0.1 - Math.abs(Math.sin(a)) * 0.05]; }, true));
      HP(brim, xf(0, hc, 0.02, -0.25), bc, PBR.cotton);
      HP(torG(R * 1.1, 0.014, 6, 30, Math.PI * 1.25), xf(0, hc + 0.03, -0.03, Math.PI / 2 - 0.25, 0, Math.PI * 0.125 + Math.PI / 2), trim, PBR.satin, { ol: false });
      for (const sd of [-1, 1]) {
        HP(sphG(10, 8), xf(sd * 0.035, hc - 0.23, 0.13, 0, 0, sd * 0.5, 0.035, 0.022, 0.012), col, PBR.satin, { ol: false });
        HP(sphG(10, 8), xf(sd * 0.02, hc - 0.29, 0.14, 0.2, 0, sd * 0.2, 0.012, 0.05, 0.006), col, PBR.satin, { ol: false, hemW: 0, tasW: 0.3 });
        for (let k = 0; k < 3; k++) HP(sphG(10, 8), xf(sd * (0.21 - k * 0.006), hc - 0.03 - k * 0.055, 0.06, 0, 0, 0, 0.034 - k * 0.003), hc0, PBR.hair, { ol: false, tas: [hc, 0.2] });
      }
    } else if (head === 'straw') { // 洋夫人草帽：往后仰着戴，露出刘海；帽面一圈圈编纹，蓝缎带在脑后打结，左边别两朵粉花
      const flat = !!K.male; // the gardener wears his level, with a plain brown band and no ribbon or flowers
      const hm = flat ? xf(0, TOP - 0.062, -0.005, -0.08) : xf(0, TOP - 0.13, -0.09, -0.85);
      const st0 = lin('#ecd8a4'), st1 = lin('#c9ab6a');
      const weave = (x, y, z) => { const k = 0.5 + 0.5 * Math.sin(Math.atan2(x, z) * 56) * Math.sin(Math.hypot(x, z) * 170 + y * 120); return [0, 1, 2].map(i => st0[i] + (st1[i] - st0[i]) * k * 0.6); };
      HP(cached('strawB', () => latheG([[0.2, -0.004], [0.29, -0.014], [0.37, -0.044], [0.378, -0.036], [0.36, -0.022], [0.29, 0.0], [0.2, 0.012]], 40, 10)), hm, weave, PBR.straw, { olc: '#6a5426' });
      HP(cached('strawC', () => latheG([[0.2, 0.0], [0.206, 0.06], [0.19, 0.11], [0.12, 0.138], [0.001, 0.142]], 36, 10)), hm, weave, PBR.straw, { olc: '#6a5426' });
      HP(torG(0.204, flat ? 0.024 : 0.017, 6, 32), hm.clone().multiply(xf(0, flat ? 0.034 : 0.028, 0, Math.PI / 2, 0, 0, 1, 1, flat ? 1.25 : 1)), flat ? '#9a5844' : '#5a8ad0', flat ? PBR.cotton : PBR.satin, { ol: false });
      if (!flat) { for (const sd of [-1, 1]) HP(sphG(10, 8), hm.clone().multiply(xf(sd * 0.045, -0.03, -0.205, 0.35, 0, sd * 0.35, 0.02, 0.085, 0.006)), '#5a8ad0', PBR.satin, { ol: false, tasW: 0.35 });
      flower(H, xf(-0.2, hc + 0.165, 0.1, -0.25, -0.6, 0), 1.05, '#f39ab9', '#fff1a8'); // 花别在左边帽檐下、额角上
      flower(H, xf(-0.236, hc + 0.09, 0.07, -0.1, -0.9, 0), 0.8, '#f8c8d8', '#fff1a8'); }
    } else if (head === 'tricorn') { // 洋使臣：三角帽、白色假发卷、脑后黑缎结
      const ts = K.tri || 1, hm = xf(0, TOP - 0.075 - 0.16 * (ts - 1), -0.01, -0.12, 0, 0, ts); // K.tri: a bigger hat worn lower (the redcoat's portrait)
      HP(latheG([[0.17, 0], [0.165, 0.08], [0.14, 0.11], [0.001, 0.115]], 28, 8), hm, '#1c1b20', PBR.felt);
      const brim = (w0, w1) => gridG(48, 4, (u, v) => { const a = u * Math.PI * 2, w = w0 + (w1 - w0) * v, up = 0.5 - 0.5 * Math.cos(3 * a), r = 0.16 + w * (0.14 + 0.025 * Math.cos(3 * a)); return [Math.sin(a) * r, w * w * 0.13 * up + w * 0.012, Math.cos(a) * r]; }, true);
      HP(cached('tri0', () => brim(0, 0.86)), hm, '#1c1b20', PBR.felt);
      HP(cached('tri1', () => brim(0.86, 1)), hm, C.gold, PBR.gold, { ol: false });
      if (K.curls !== 0) for (const sd of [-1, 1]) for (const [dy, dz] of [[-0.02, -0.02], [-0.09, -0.035]]) HP(capG(0.03, 0.07, 10), xf(sd * 0.235, hc + dy, dz, Math.PI / 2, 0, 0), hc0, PBR.hair, { olc: '#6a6660' });
      HP(sphG(10, 8), xf(0, hc - 0.16, -0.235, 0, 0, 0, 0.04, 0.03, 0.02), '#16141c', PBR.satin, { ol: false });
      HP(capG(0.022, 0.08, 8), xf(0, hc - 0.24, -0.24), hc0, PBR.hair, { ol: false, tas: [hc - 0.16, 0.15] });
    } else if (head === 'bow') { // 洋女孩：大蝴蝶结、刘海、两边长卷发
      const bc = '#f39ab9';
      for (const sd of [-1, 1]) {
        HP(sphG(14, 10), xf(sd * 0.085, TOP + 0.0, -0.06, -0.3, 0, sd * 0.5, 0.085, 0.06, 0.03), bc, PBR.satin);
        HP(sphG(10, 8), xf(sd * 0.04, TOP - 0.11, -0.16, 0.3, 0, sd * 0.25, 0.022, 0.08, 0.01), bc, PBR.satin, { ol: false, tasW: 0.35 });
        for (let k = 0; k < 5; k++) HP(sphG(10, 8), xf(sd * (0.205 + (k % 2) * 0.012), hc - 0.06 - k * 0.058, 0.02 - k * 0.012, 0, 0, 0, 0.043 - k * 0.004), hc0, PBR.hair, { ol: k < 2, olc: '#7a5a20', tas: [hc - 0.03, 0.3] });
      }
      HP(sphG(12, 10), xf(0, TOP + 0.0, -0.06, 0, 0, 0, 0.032), bc, PBR.satin, { ol: false });
      HP(sphG(20, 14), xf(0, hc - 0.13, -0.12, 0.25, 0, 0, 0.23, 0.2, 0.12), hc0, PBR.hair, { uv: 'hair', olc: '#7a5a20' });
    }
    // the thieves' face cloth: a band of dark cotton from the bridge of the nose to under the chin, a little proud of the
    // face so the mouth texture is hidden; a knot at the back of the head and two short tails that swing with the head
    if (K.veil) {
      const vc = K.veil, vo = mixHex(vc, '#000000', 0.55);
      HP(cached('veil', () => new T.SphereGeometry(1, seg(28, 12), seg(9, 4), 0, Math.PI * 2, Math.PI * 0.585, Math.PI * 0.3)), xf(0, hc, 0.004, 0, 0, 0, R * 1.05, R * 1.0, R * 1.0), vc, PBR.cotton, { olc: vo });
      HP(sphG(10, 8), xf(0, hc - 0.085, -R * 0.99, 0, 0, 0, 0.034, 0.027, 0.022), vc, PBR.cotton, { olc: vo });
      for (const sd of [-1, 1]) HP(taperG([[0, 0, 0], [sd * 0.016, -0.05, -0.012], [sd * 0.03, -0.1, -0.006]], 0.016, 0.009, 8, 5), xf(sd * 0.012, hc - 0.09, -R * 1.0), vc, PBR.cotton, { olc: vo, tas: [hc - 0.09, 0.45] });
    }
    // 眼镜（嬷嬷）、白须（老臣）
    if (K.glasses) { // 嬷嬷用老位置；别的脸（冯通事）按那张脸的眼睛位置
      const fp = face === 'elder' ? {} : FACE[face] || {};
      const ey = hc + (FY + ((fp.ey ?? 0.47) - 0.5) * 2 * FH) * R * 0.96, ex = (fp.ew ?? 0.19) * 2 * FW * R;
      const gc = K.gcol || '#8a6a3a', gp = K.gcol && !K.ggold ? PBR.jewel : PBR.gold, gt = K.gt || (K.gcol ? 0.0085 : 0.0055), gr = K.gr || 0.05; // black horn rims for the interpreter, thick gold ones for the nanny
      for (const sd of [-1, 1]) HP(torG(gr, gt, 6, 24), xf(sd * ex, ey, R * 0.95 * 0.93 + 0.02), gc, gp, { ol: false });
      HP(cylG(gt * 0.75, gt * 0.75, ex * 2 - gr * 2, 6), xf(0, ey + 0.012, R * 0.95 * 0.93 + 0.024, 0, 0, Math.PI / 2), gc, gp, { ol: false });
      for (const sd of [-1, 1]) HP(cylG(gt * 0.6, gt * 0.6, 0.2, 6), xf(sd * (ex + gr), ey + 0.01, 0.12, Math.PI / 2, 0, 0), gc, gp, { ol: false });
    }
    if (K.braids) for (const sd of [-1, 1]) { // 两条辫子：耳后起编，往前垂到肩前，辫梢扎红头绳，露出一点发尾
      for (let k = 0; k < 6; k++) HP(sphG(8, 6), xf(sd * (0.236 - k * 0.012), hc - 0.1 - k * 0.047, -0.03 + k * 0.026, 0, 0, k % 2 ? 0.4 : -0.4, 0.038 - k * 0.002, 0.034, 0.032 - k * 0.002), hc0, PBR.hair, { tas: [hc - 0.08, 0.3], ol: k === 0, olc: '#4a1e10' });
      HP(torG(0.02, 0.008, 5, 14), xf(sd * 0.168, hc - 0.385, 0.128, Math.PI / 2 - 0.3), '#e05a78', PBR.satin, { ol: false, tas: [hc - 0.08, 0.3] });
      HP(coneG(0.022, 0.05, 8), xf(sd * 0.165, hc - 0.415, 0.134, Math.PI - 0.3), hc0, PBR.hair, { ol: false, tas: [hc - 0.08, 0.3] });
    }
    if (K.mst) { // 两撇八字胡：人中往外、梢往下垂；正中一颗小球把两撇接上
      for (const sd of [-1, 1]) HP(taperG([[-sd * 0.004, 0, 0.004], [sd * 0.04, -0.008, 0], [sd * 0.068, -0.04, -0.016]], 0.012, 0.003, 8, 6), xf(0, hc - 0.118, 0.214), K.mst, [0.85, 0, 0.6, 0.05], { ol: false });
      HP(sphG(8, 6), xf(0, hc - 0.118, 0.218, 0, 0, 0, 0.016, 0.012, 0.01), K.mst, [0.85, 0, 0.6, 0.05], { ol: false });
    }
    const beard = old ? '#f3f1ec' : K.beard;
    if (beard) {
      // sculpted goatee (as in the portraits): five tapered locks from just under the mouth (texture mouth sits at
      // about hc - 0.109) that hang down in front of the chest and meet in one point, the middle one longest and a
      // shade lighter; their outlines draw the grooves between them. A thick moustache starts under the nose
      // and droops past both mouth corners into the outer locks, leaving the mouth itself clear.
      const bol = mixHex(beard, '#000000', 0.5), bhi = mixHex(beard, '#ffffff', 0.18), blo = mixHex(beard, '#000000', 0.1), bp = [0.85, 0, 0.6, 0.05], bt = { tas: [hc - 0.15, 0.25], olc: bol };
      const o = y => hc + y;
      HP(taperG([[0, o(-0.128), 0.208], [0, o(-0.18), 0.205], [0, o(-0.24), 0.212], [0, o(-0.3), 0.222]], 0.03, 0.006, 12, 10), null, bhi, bp, bt);
      for (const sd of [-1, 1]) {
        HP(taperG([[sd * 0.03, o(-0.124), 0.205], [sd * 0.034, o(-0.17), 0.198], [sd * 0.022, o(-0.225), 0.204], [sd * 0.008, o(-0.275), 0.214]], 0.026, 0.006, 12, 8), null, beard, bp, bt);
        HP(taperG([[sd * 0.056, o(-0.118), 0.195], [sd * 0.06, o(-0.155), 0.183], [sd * 0.044, o(-0.2), 0.19], [sd * 0.022, o(-0.24), 0.2]], 0.022, 0.006, 10, 8), null, blo, bp, bt);
        HP(taperG([[sd * 0.004, o(-0.094), 0.226], [sd * 0.04, o(-0.1), 0.218], [sd * 0.062, o(-0.125), 0.206], [sd * 0.07, o(-0.16), 0.18]], 0.017, 0.008, 10, 8), null, beard, bp, { olc: bol });
      }
    }
    if (K.male && kind !== 'west_man' && !old && face === 'man') { /* 年轻男子不加胡须 */ }
    const faceStyle = old ? 'oldman' : face;
    const r = finish(B, H, neck, tex, faceStyle, sh, child ? 1.04 : HEAD_S);
    geoCache.set(key, r);
    return r;
  }
  // 头部零件以脖子为原点；人物总高（名牌、气泡的高度）取头部包围盒顶
  // hs: the head (with its hair, hats and ornaments) is drawn this much larger than it is built, for the portraits' big-headed chibi proportions
  function finish(B, H, neck, tex, faceStyle, sh, hs = 1) {
    const body = B.length ? bake(B) : null;
    const head = bake(H, [0.02, 0.02]); // 头上除了脸，其余零件取脸图里透明的角

    const top = neck + head.boundingBox.max.y * hs, top0 = neck + head.boundingBox.max.y;
    return { body, head, neck, tex, faceStyle, sh, top, top0, hs };
  }

  // ---------- 脚下的软影：一个 InstancedMesh 画所有人（高档另有真实投影，这层只补脚下的接触暗部） ----------
  const blobCv = document.createElement('canvas');
  blobCv.width = blobCv.height = 64;
  { const g = blobCv.getContext('2d'), gr = g.createRadialGradient(32, 32, 1, 32, 32, 31); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.55, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }
  const blobMat = new T.MeshBasicMaterial({ map: new T.CanvasTexture(blobCv), color: '#2a1c24', transparent: true, depthWrite: false, opacity: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const BLOBS = 64;
  const blobs = new T.InstancedMesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), blobMat, BLOBS);
  blobs.frustumCulled = false;
  blobs.renderOrder = 1;
  blobs.count = 0;
  scene.add(blobs);
  // ---------- Silhouette shadows on the low tier (phones) ----------
  // The high tier redraws a real shadow map with the people in it every other frame; phones keep a static map of the
  // scenery, so people only had the soft blob and looked like they floated. Here the people alone (layer SIL) are drawn
  // white-on-black from the sun into a small mask with the same framing as the sun's shadow camera, and a decal under each
  // person, stretched away from the sun, darkens the ground where the mask says the sun is blocked: a real silhouette
  // shadow for two cheap draws (the people again, flat white; then one instanced quad per person).
  const SIL = 3, SILN = 1024;
  const silRT = new T.WebGLRenderTarget(SILN, SILN, { depthBuffer: false, stencilBuffer: false, generateMipmaps: false });
  const silCam = new T.OrthographicCamera(-1, 1, 1, -1, 0.5, 100);
  silCam.layers.set(SIL);
  const silMat = new T.MeshBasicMaterial({ color: '#ffffff', side: T.DoubleSide, fog: false });
  const silU = { tSil: { value: silRT.texture }, uVP: { value: new T.Matrix4() }, uK: { value: 0.58 }, uColor: { value: new T.Color('#2a1c24') }, uTexel: { value: new T.Vector2(1.6 / SILN, 1.6 / SILN) } };
  const silDec = new T.InstancedMesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new T.ShaderMaterial({
    uniforms: silU, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
    vertexShader: `uniform mat4 uVP;
varying vec4 vS;
varying vec2 vUv;
void main() {
  vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vS = uVP * w; vUv = uv;
  gl_Position = projectionMatrix * viewMatrix * w;
}`,
    fragmentShader: `uniform sampler2D tSil;
uniform vec2 uTexel;
uniform float uK;
uniform vec3 uColor;
varying vec4 vS;
varying vec2 vUv;
void main() {
  vec2 p = vS.xy / vS.w * 0.5 + 0.5;
  if (p.x <= 0.0 || p.y <= 0.0 || p.x >= 1.0 || p.y >= 1.0) discard;
  float s = texture2D(tSil, p).r * 0.36 + (texture2D(tSil, p + vec2(uTexel.x, 0.0)).r + texture2D(tSil, p - vec2(uTexel.x, 0.0)).r
    + texture2D(tSil, p + vec2(0.0, uTexel.y)).r + texture2D(tSil, p - vec2(0.0, uTexel.y)).r) * 0.16;
  float edge = smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.88, vUv.x) * smoothstep(0.0, 0.08, vUv.y) * smoothstep(1.0, 0.9, vUv.y);
  float a = s * edge * uK;
  if (a < 0.004) discard;
  gl_FragColor = vec4(uColor, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  }), BLOBS);
  silDec.frustumCulled = false;
  silDec.renderOrder = 1;
  silDec.count = 0;
  scene.add(silDec);
  const silOn = () => quality !== 'high' && mode === 'world' && nightK < 0.97;
  const _silC = new T.Color();
  function renderSil() {
    const sc = sun.shadow.camera;
    Object.assign(silCam, { left: sc.left, right: sc.right, top: sc.top, bottom: sc.bottom, near: sc.near, far: sc.far });
    silCam.updateProjectionMatrix();
    silCam.position.copy(sun.position); silCam.up.set(0, 1, 0); silCam.lookAt(sun.target.position); silCam.updateMatrixWorld();
    silU.uVP.value.multiplyMatrices(silCam.projectionMatrix, silCam.matrixWorldInverse);
    const ov = scene.overrideMaterial, bg = scene.background, ca = renderer.getClearAlpha(), ac = renderer.autoClear;
    renderer.getClearColor(_silC);
    scene.overrideMaterial = silMat; scene.background = null; renderer.autoClear = false;
    renderer.setRenderTarget(silRT); renderer.setClearColor(0x000000, 1); renderer.clear(true, false, false);
    renderer.render(scene, silCam);
    scene.overrideMaterial = ov; scene.background = bg; renderer.autoClear = ac;
    renderer.setClearColor(_silC, ca); renderer.setRenderTarget(null);
  }
  const _bm = new T.Matrix4(), _bq = new T.Quaternion(), _bs = new T.Vector3(), _bp = new T.Vector3(), _up = new T.Vector3(0, 1, 0);
  function layoutBlobs(list) {
    let n = 0, m = 0;
    const lx = -sunDir.x, lz = -sunDir.z, ll = Math.hypot(lx, lz) || 1, ang = Math.atan2(lx, lz);
    const k = Math.min(0.35, (1 - sunDir.y) * 0.5) * (1 - nightK);
    // silhouette decals: from just behind the feet out to the tip of the shadow (longer when the sun is low)
    const sil = silOn(), L = Math.min(2.6, 1.3 * Math.hypot(sunDir.x, sunDir.z) / Math.max(0.25, sunDir.y));
    _bq.setFromAxisAngle(_up, ang);
    for (const e of list) {
      if (n >= BLOBS || e.hidden || !e.root.visible || e.kind === 'ghost') continue;
      const s = e.s * (e.kind === 'dummy' ? 0.85 : 1), up = Math.max(0, e.y + e.body.position.y), shr = 1 / (1 + up * 1.6);
      _bp.set(e.root.position.x + (lx / ll) * k * 0.25 * s, e.root.position.y - up + 0.012, e.root.position.z + (lz / ll) * k * 0.25 * s);
      _bs.set(0.66 * s * shr, 1, (0.66 + k * 0.5) * s * shr);
      blobs.setMatrixAt(n++, _bm.compose(_bp, _bq, _bs));
      if (!sil) continue;
      const along = (L + 0.75) * e.s, back = 0.4 * e.s;
      _bp.set(e.root.position.x + (lx / ll) * (along / 2 - back), e.root.position.y - up + 0.016, e.root.position.z + (lz / ll) * (along / 2 - back));
      _bs.set(1.15 * e.s, 1, along);
      silDec.setMatrixAt(m++, _bm.compose(_bp, _bq, _bs));
    }
    blobs.count = n;
    blobs.instanceMatrix.needsUpdate = true;
    silDec.count = m;
    silDec.instanceMatrix.needsUpdate = true;
  }

  // ---------- 人物实体 ----------
  // 一个人物 = 根节点（位置、朝向）→ 身体组（颠、晃、前倾、压扁拉长；旧接口里的 e.body）→ 身体网格 + 脖子处的头组（点头、歪头）→ 头网格
  // 手臂、脚、衣摆、流苏的摆动在着色器里，由每人一组 uniform 驱动
  const ents = new Map();
  const entRoot = new T.Group();
  worldRoot.add(entRoot);
  const POSE = { fold: [0.78, -0.5, 0.78, -0.5], side: [0.1, 0.06, 0.1, 0.06], spear: [0.1, 0.06, 0.42, 0.1], back: [-0.32, -0.2, -0.32, -0.2], none: [0, 0, 0, 0] };
  const OL_W = 0.011;
  function makeEnt(id, o, parent, inBattle) {
    const kind = KIND[o.kind] ? o.kind : 'lady';
    let K = KIND[kind];
    if (o.mods) for (const m of String(o.mods).split(',')) if (MODS[m]) K = { ...K, ...MODS[m] }; // a mod may change the pose (broom: hands in front)
    const col = o.col || '#7fa8c9';
    const rank = kind === 'lady' ? Math.max(0, Math.min(9, o.rank ?? 2)) : null;
    const r = charBuild(kind, col, rank, !!o.old, o.mods || '');
    const U = { uArm: { value: new T.Vector4() }, uFeet: { value: new T.Vector2() }, uHem: { value: new T.Vector3() }, uTas: { value: new T.Vector3() }, uSh: { value: new T.Vector4(r.sh[0], r.sh[1], r.sh[2], OL_W) }, uFace: { value: new T.Vector2() } };
    const bodyMat = r.body ? charMat(U, r.tex, false) : null;
    const headMat = charMat(U, faceTex(r.faceStyle), true);
    const root = new T.Group(), body = new T.Group(), headPivot = new T.Group();
    headPivot.position.y = r.neck;
    body.add(headPivot);
    root.add(body);
    const meshes = [];
    if (r.body) { const m = new T.Mesh(r.body, bodyMat); body.add(m); meshes.push(m); }
    const hm = new T.Mesh(r.head, headMat);
    hm.scale.setScalar(r.hs || 1);
    headPivot.add(hm);
    meshes.push(hm);
    const depth = charDepth(U);
    for (const m of meshes) { m.customDepthMaterial = depth; m.receiveShadow = !inBattle; m.castShadow = quality === 'high' && kind !== 'ghost'; if (kind !== 'ghost') m.layers.enable(SIL); }
    let wisp = null;
    if (kind === 'ghost') {
      wisp = new T.Group();
      for (let i = 0; i < 3; i++) { const sp = new T.Sprite(wispMat), a = (i / 3) * Math.PI * 2; sp.position.set(Math.cos(a) * 0.46, 0.5 + 0.14 * Math.sin(a * 2 + 1), Math.sin(a) * 0.46); sp.userData.y0 = sp.position.y; wisp.add(sp); }
      const pool = new T.Mesh(poolGeo, ghostPoolMat);
      pool.position.y = 0.02; pool.scale.setScalar(0.6); pool.renderOrder = 1;
      root.add(wisp, pool);
    }
    if (K.carry === 'lantern') { const halo = new T.Sprite(glowMat); halo.position.set(0, 0.545, 0.46); halo.scale.setScalar(0.28); body.add(halo); }
    const s = o.scale || 1;
    root.scale.setScalar(s);
    parent.add(root);
    const tag = document.createElement('div');
    tag.className = `w-tag ${o.cls || ''}`;
    const nm = document.createElement('span');
    nm.className = 'w-name';
    nm.textContent = o.name || '';
    const mark = document.createElement('b');
    mark.className = 'w-mark';
    tag.append(mark, nm);
    labels.append(tag);
    const now = performance.now();
    const e = {
      id, o, q: quality, root, body, headPivot, meshes, wisp, mats: [bodyMat, headMat].filter(Boolean), depth, U, top: r.top, top0: r.top0 || r.top, neck: r.neck,
      tag, nm, mark, kind, K, pose: POSE[K.pose] || POSE.none, rank,
      x: o.x || 0, z: o.z || 0, y: 0, face: o.face || 0, want: o.face || 0, path: [], speed: o.speed || 3.4, moving: false, done: null,
      seed: Math.random() * 10, s, hidden: false, wander: o.wander || null, route: routeOf(o), idleAt: 0, inBattle,
      eyes: 0, mouth: 0, blinkAt: now + 800 + Math.random() * 4000, blinkEnd: 0, eyeOver: null, talkUntil: 0, emo: null,
      walkPh: 0, walkK: 0, armOver: null, hemP: [0, 0], hemV: [0, 0], tasP: new T.Vector3(), tasV: new T.Vector3(), pvx: 0, pvz: 0, px: o.x || 0, pz: o.z || 0, nod: 0,
    };
    setMark(e, o.mark);
    if (o.model) { e.modelKey = o.model; loadGlb(o.model).then(g => g && glbLib.then(([, SU]) => attachGlb(e, g, SU))); }
    return e;
  }
  // 来回走的路线（群演）：从随机一站起，走到一站停 wait[0]+随机 wait[1] 毫秒
  const routeOf = o => (o.route && o.route.length ? { pts: o.route, i: Math.floor(Math.random() * o.route.length), wait: o.wait || [1400, 2600] } : null);
  function setMark(e, m) { e.mark.textContent = m || ''; e.mark.className = `w-mark${m ? ' on' : ''}${m === '?' ? ' q' : ''}`; }
  function killEnt(e) {
    e.dead = true;
    if (e.glb) e.glb.mixer.stopAllAction();
    e.root.parent && e.root.parent.remove(e.root);
    e.tag.remove();
    if (e.bubble) e.bubble.remove();
    if (e.emoEl) e.emoEl.remove();
    if (e.done) e.done(false);
    for (const m of e.mats) m.dispose();
    e.depth.dispose();
  }
  // ---------- Bust renders for dialogue portraits (tools/gen/por3d.mjs saves them as files) ----------
  // Same geometry and materials as the walking figure, lit like a figurine product shot, rendered offscreen
  // with a transparent background. frames: face-sheet cell [eyes, mouth] plus a small head pose per expression.
  const POR_FR = {
    calm: { f: [0, 0] }, blink: { f: [1, 0] }, talk: { f: [0, 1] },
    happy: { f: [2, 2], roll: 0.07 }, smug: { f: [2, 0], roll: -0.05, pitch: -0.03 },
    surprised: { f: [4, 1], pitch: -0.06 }, angry: { f: [3, 3], pitch: 0.07 }, frown: { f: [0, 3], pitch: 0.05, roll: -0.03 },
  };
  let porRig = null;
  function makePorRig() {
    const scene = new T.Scene();
    const cam = new T.PerspectiveCamera(20, 1, 0.5, 40);
    const L = (c, i) => { const l = new T.DirectionalLight(c, i); scene.add(l, l.target); return l; };
    const rig = { scene, cam, hemi: new T.HemisphereLight('#fff4e6', '#6a5246', 0.5), key: L('#fff0dc', 2.4), fill: L('#dce6ff', 0.55), rimA: L('#fff2dc', 2.3), rimB: L('#cddcff', 1.4) };
    scene.add(rig.hemi);
    const quad = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
      uniforms: { tSrc: { value: null }, uExp: { value: 1 } }, depthTest: false, depthWrite: false, blending: T.NoBlending,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `uniform sampler2D tSrc; uniform float uExp; varying vec2 vUv;
vec3 rrt(vec3 v) { vec3 a = v * (v + 0.0245786) - 0.000090537; vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081; return a / b; }
void main() {
  vec4 c = texture2D(tSrc, vUv);
  float a = clamp(c.a, 0.0, 1.0);
  vec3 col = a > 0.0001 ? c.rgb / a : vec3(0.0);
  col *= uExp / 0.6;
  col = mat3(vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777)) * col;
  col = rrt(col);
  col = clamp(mat3(vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602)) * col, 0.0, 1.0);
  col = mix(pow(col, vec3(0.41666)) * 1.055 - 0.055, col * 12.92, vec3(lessThanEqual(col, vec3(0.0031308))));
  gl_FragColor = vec4(col, a);
}`,
    }));
    quad.frustumCulled = false;
    rig.quadScene = new T.Scene();
    rig.quadScene.add(quad);
    rig.quad = quad;
    return rig;
  }
  // o: { kind, col, rank, old, mods }; opt: { px (image height), az (camera yaw, negative = figure faces screen-right), el, frames }
  // Returns { w, h, face: [fx, fy, fr], shots: { frame: canvas } }; face is relative to width / height / height like portraits_data.js.
  function portraitShot(o, opt = {}) {
    const kind = KIND[o.kind] ? o.kind : 'lady', K = KIND[kind];
    const rank = kind === 'lady' ? Math.max(0, Math.min(9, o.rank ?? 2)) : null;
    const r = charBuild(kind, o.col || '#7fa8c9', rank, !!o.old, o.mods || '');
    const U = { uArm: { value: new T.Vector4() }, uFeet: { value: new T.Vector2() }, uHem: { value: new T.Vector3() }, uTas: { value: new T.Vector3() }, uSh: { value: new T.Vector4(r.sh[0], r.sh[1], r.sh[2], opt.ol ?? OL_W * 0.3) }, uFace: { value: new T.Vector2() } };
    const P = POSE[K.pose] || POSE.none;
    U.uArm.value.set(P[0], P[1], P[2], P[3]);
    const mats = [r.body ? charMat(U, r.tex, false) : null, charMat(U, faceTex(r.faceStyle), true)];
    const fig = new T.Group(), headPivot = new T.Group();
    headPivot.position.y = r.neck;
    fig.add(headPivot);
    if (r.body) fig.add(new T.Mesh(r.body, mats[0]));
    const hm = new T.Mesh(r.head, mats[1]);
    hm.scale.setScalar(r.hs || 1);
    headPivot.add(hm);
    porRig = porRig || makePorRig();
    const { scene: ps, cam } = porRig;
    ps.add(fig);
    if (envDay) { ps.environment = envDay.texture; ps.environmentIntensity = opt.env ?? 0.35; }
    // framing in head radii: 3.0 above the face centre, 4.4 below, 2.4 to each side
    const hs = r.hs || 1, Rh = (K.child ? 0.262 : 0.255) * hs, fc = new T.Vector3(0, r.neck + 0.215 * hs, 0);
    const UP = opt.up ?? 3.0, DN = opt.dn ?? 4.4, SIDE = opt.side ?? 2.4;
    const Hh = (UP + DN) * Rh, Ww = SIDE * 2 * Rh, fov = 20, d = Hh / 2 / Math.tan(fov * Math.PI / 360);
    const az = opt.az ?? -0.3, el = opt.el ?? 0.1;
    const tgt = new T.Vector3(0, fc.y - (DN - UP) / 2 * Rh, 0);
    cam.fov = fov; cam.aspect = Ww / Hh; cam.near = d * 0.5; cam.far = d * 2;
    cam.position.set(Math.sin(az) * Math.cos(el) * d, tgt.y + Math.sin(el) * d, Math.cos(az) * Math.cos(el) * d);
    cam.lookAt(tgt);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    // lights placed in the camera's frame around the subject: key upper-left front, fill right, two rims behind
    const right = new T.Vector3().setFromMatrixColumn(cam.matrixWorld, 0), up = new T.Vector3().setFromMatrixColumn(cam.matrixWorld, 1), back = new T.Vector3().setFromMatrixColumn(cam.matrixWorld, 2);
    const put = (l, x, y, z) => { l.position.copy(fc).addScaledVector(right, x).addScaledVector(up, y).addScaledVector(back, z); l.target.position.copy(fc); l.target.updateMatrixWorld(); };
    put(porRig.key, -1.7, 2.0, 2.0); put(porRig.fill, 2.4, 0.2, 1.4); put(porRig.rimA, 1.5, 1.6, -2.2); put(porRig.rimB, -2.0, 0.6, -1.8);
    const li = { hemi: 0.32, key: 1.8, fill: 0.35, rimA: 2.0, rimB: 1.1, ...(opt.li || {}) };
    for (const k in li) if (porRig[k]) porRig[k].intensity = li[k];
    // project the face centre and one head radius up the screen
    const pc = fc.clone().project(cam), pu = fc.clone().addScaledVector(up, Rh).project(cam);
    const face = [+(pc.x * 0.5 + 0.5).toFixed(4), +(0.5 - pc.y * 0.5).toFixed(4), +(Math.abs(pu.y - pc.y) * 0.5).toFixed(4)];
    const hp = opt.px || 640, wp = Math.round(hp * Ww / Hh);
    const rt = new T.WebGLRenderTarget(wp, hp, { type: T.HalfFloatType, samples: 4 }), out = new T.WebGLRenderTarget(wp, hp);
    const buf = new Uint8Array(wp * hp * 4);
    // shared uniforms: daylight values for the rim / glow / gold, hair highlight follows the key light
    const keep = { rim: G_U.uRim.value.clone(), glow: G_U.uGlowK.value, olk: G_U.uOlK.value, hl: G_U.uHairL.value.clone(), hc: G_U.uHairC.value.clone() };
    G_U.uRim.value.setRGB(0.2, 0.17, 0.15); G_U.uGlowK.value = 1; G_U.uOlK.value = 1;
    G_U.uHairL.value.copy(porRig.key.position).sub(fc).normalize().transformDirection(cam.matrixWorldInverse);
    G_U.uHairC.value.copy(porRig.key.color).multiplyScalar(porRig.key.intensity);
    const prevRT = renderer.getRenderTarget(), prevC = renderer.getClearColor(new T.Color()), prevA = renderer.getClearAlpha();
    const shots = {};
    try {
      for (const name of opt.frames || Object.keys(POR_FR)) {
        const fr = POR_FR[name] || POR_FR.calm;
        U.uFace.value.set(fr.f[0], fr.f[1]);
        headPivot.rotation.set(fr.pitch || 0, (opt.turn ?? 0.1) * Math.sign(-az), fr.roll || 0);
        renderer.setRenderTarget(rt);
        renderer.setClearColor(0x000000, 0);
        renderer.clear();
        renderer.render(ps, cam);
        porRig.quad.material.uniforms.tSrc.value = rt.texture;
        porRig.quad.material.uniforms.uExp.value = opt.exposure ?? 1.08;
        renderer.setRenderTarget(out);
        renderer.render(porRig.quadScene, cam);
        renderer.readRenderTargetPixels(out, 0, 0, wp, hp, buf);
        const cv = document.createElement('canvas');
        cv.width = wp; cv.height = hp;
        const g = cv.getContext('2d'), im = g.createImageData(wp, hp);
        for (let y = 0; y < hp; y++) im.data.set(buf.subarray((hp - 1 - y) * wp * 4, (hp - y) * wp * 4), y * wp * 4);
        g.putImageData(im, 0, 0);
        shots[name] = cv;
      }
    } finally {
      renderer.setRenderTarget(prevRT);
      renderer.setClearColor(prevC, prevA);
      G_U.uRim.value.copy(keep.rim); G_U.uGlowK.value = keep.glow; G_U.uOlK.value = keep.olk; G_U.uHairL.value.copy(keep.hl); G_U.uHairC.value.copy(keep.hc);
      ps.remove(fig);
      for (const m of mats) if (m) m.dispose();
      rt.dispose(); out.dispose();
    }
    return { w: wp, h: hp, face, shots };
  }
  // ---------- 3D 模型人物（GLB）：AI 生成后在 Blender 里绑好骨骼、做好动作（tools/blender/chibi_rig.py）----------
  // 先按程序化小人生成，模型载好后换上（同一套根节点、身体组、名牌、气泡、战斗演出照用）；没登记模型的人物不变
  let glbLib = null;
  const glbCache = new Map();
  function loadGlb(url) {
    if (!glbCache.has(url)) {
      glbLib = glbLib || Promise.all([import('three/addons/loaders/GLTFLoader.js'), import('three/addons/utils/SkeletonUtils.js')]);
      glbCache.set(url, glbLib.then(([{ GLTFLoader }]) => new GLTFLoader().loadAsync(url)).catch(err => { console.warn('人物模型没载上', url, err); return null; }));
    }
    return glbCache.get(url);
  }
  const OUTLINE_W = 0.0065; // 描边宽（模型身高 = 1）
  const outlineMat = new T.MeshBasicMaterial({ color: '#3a2521', side: T.BackSide });
  outlineMat.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <skinning_vertex>', `#include <skinning_vertex>
  transformed += normalize(objectNormal) * ${OUTLINE_W.toFixed(4)};`);
  };
  const EMO_CLIP = { '!': 'surprised', '♪': 'happy', '♥': 'happy', '💢': 'angry', '💧': 'sad', '…': 'sad' };
  function attachGlb(e, gltf, SU) {
    if (!gltf || e.dead) return;
    const inst = SU.clone(gltf.scene);
    const mats = [], meshes = [], skinned = [];
    inst.traverse(m => {
      if (!m.isMesh) return;
      const mt = (m.material = m.material.clone());
      mt.metalness = 0;
      mt.roughness = Math.max(0.42, mt.roughness ?? 0.6);
      mt.envMapIntensity = 0.9;
      if (mt.map) { mt.map.colorSpace = T.SRGBColorSpace; mt.map.anisotropy = 4; }
      m.castShadow = quality === 'high';
      m.layers.enable(SIL);
      m.receiveShadow = !e.inBattle;
      m.frustumCulled = false;
      mats.push(mt); meshes.push(m);
      if (m.isSkinnedMesh) skinned.push(m);
    });
    for (const m of skinned) { // 描边壳：同一份网格和骨骼，背面朝外撑开一点
      const ol = new T.SkinnedMesh(m.geometry, outlineMat);
      ol.bind(m.skeleton, m.bindMatrix);
      ol.position.copy(m.position); ol.quaternion.copy(m.quaternion); ol.scale.copy(m.scale);
      ol.frustumCulled = false;
      m.parent.add(ol);
    }
    inst.scale.setScalar((e.top0 || e.top) * 1.02);
    for (const m of e.meshes) m.parent && m.parent.remove(m);
    for (const m of e.mats) m.dispose();
    e.body.add(inst);
    const mixer = new T.AnimationMixer(inst), acts = {};
    for (const c of gltf.animations) acts[c.name] = mixer.clipAction(c);
    for (const n of ['idle', 'walk', 'talk']) if (acts[n]) { acts[n].play(); acts[n].setEffectiveWeight(n === 'idle' ? 1 : 0); }
    if (acts.idle) acts.idle.time = Math.random() * acts.idle.getClip().duration;
    e.glb = { inst, mixer, acts, head: inst.getObjectByName('head'), armL: inst.getObjectByName('upper_armL'), armR: inst.getObjectByName('upper_armR'), one: null, oneHold: false, oneLoop: false, fading: false, emoT: 0, emoUntil: 0, talkW: 0, koOn: false, happyOn: false, rootQ: new T.Quaternion() };
    e.mats = mats; e.meshes = meshes;
  }
  function glbOnce(e, name, { fade = 0.12, hold = false, loop = false } = {}) {
    const G = e.glb, a = G && G.acts[name];
    if (!a) return;
    if (G.one && G.one !== a) G.one.fadeOut(fade);
    a.reset();
    a.setLoop(loop ? T.LoopRepeat : T.LoopOnce, loop ? Infinity : 1);
    a.clampWhenFinished = hold;
    a.setEffectiveWeight(1);
    a.fadeIn(fade);
    a.play();
    Object.assign(G, { one: a, oneHold: hold, oneLoop: loop, fading: false });
  }
  const _gq = new T.Quaternion(), _grq = new T.Quaternion(), _giq = new T.Quaternion();
  const AX = new T.Vector3(1, 0, 0), AY = new T.Vector3(0, 1, 0), AZ = new T.Vector3(0, 0, 1);
  // 绕模型自己的坐标轴（面朝 +Z、左手在 +X）转一根骨头，叠在动作之上
  function rotBone(G, bone, ax, ang) {
    if (!bone || !ang) return;
    bone.parent.getWorldQuaternion(_gq);
    _grq.setFromAxisAngle(ax, ang).premultiply(G.rootQ).multiply(_giq.copy(G.rootQ).invert());
    _grq.premultiply(_giq.copy(_gq).invert()).multiply(_gq);
    bone.quaternion.premultiply(_grq);
  }
  function glbStep(e, dt, now, wk, still) {
    const G = e.glb, A = G.acts;
    if (e.ko && !G.koOn) { G.koOn = true; glbOnce(e, 'ko', { hold: true, fade: 0.08 }); }
    if (!e.ko && G.koOn) { G.koOn = false; if (G.one) { G.one.stop(); G.one = null; } }
    if (e.happy && !G.happyOn && !e.ko) { G.happyOn = true; glbOnce(e, 'happy', { loop: true }); }
    if (!e.happy && G.happyOn) { G.happyOn = false; if (G.one) { G.one.fadeOut(0.25); G.oneLoop = false; } }
    if (e.emo && e.emo.t0 > G.emoT && !e.ko && !e.happy && !still) {
      G.emoT = e.emo.t0;
      const n = EMO_CLIP[e.emo.icon];
      if (n) { glbOnce(e, n, { loop: n === 'sad' || n === 'angry' }); G.emoUntil = e.emo.until; }
    }
    if (G.one && G.oneLoop && !e.happy && G.emoUntil && now > G.emoUntil) { G.one.fadeOut(0.3); G.oneLoop = false; G.emoUntil = 0; G.fading = true; }
    let ow = 0;
    if (G.one) {
      const a = G.one, dur = a.getClip().duration;
      if (!a.isRunning() && !G.oneHold) { a.stop(); G.one = null; }
      else {
        if (!G.oneHold && !G.oneLoop && !G.fading && a.time > dur - 0.16) { a.fadeOut(0.16); G.fading = true; }
        ow = a.getEffectiveWeight();
      }
    }
    const talking = now < e.talkUntil && !e.moving;
    G.talkW += ((talking ? 1 : 0) - G.talkW) * Math.min(1, dt * 6);
    const base = Math.max(0, 1 - ow), walkW = still ? 0 : wk;
    if (A.walk) { A.walk.setEffectiveWeight(base * walkW); A.walk.timeScale = 0.75 + e.speed * 0.13; }
    if (A.talk) A.talk.setEffectiveWeight(base * (1 - walkW) * G.talkW);
    if (A.idle) A.idle.setEffectiveWeight(base * (1 - walkW) * (1 - G.talkW));
    G.mixer.update(dt);
    G.inst.updateMatrixWorld(true);
    G.inst.getWorldQuaternion(G.rootQ);
    if (e.armOver && e.armOver.k > 0.001) {
      const o = e.armOver.a, k = e.armOver.k;
      rotBone(G, G.armL, AX, -o[0] * k); rotBone(G, G.armL, AZ, o[1] * k);
      rotBone(G, G.armR, AX, -o[2] * k); rotBone(G, G.armR, AZ, -o[3] * k);
    }
    const hp = e.headPivot.rotation;
    rotBone(G, G.head, AX, hp.x); rotBone(G, G.head, AZ, hp.z); rotBone(G, G.head, AY, hp.y);
  }
  // 眼睛：0 睁 / 1 眨 / 2 笑 / 3 闭紧 / 4 瞪圆；嘴：0 抿 / 1 小张 / 2 大张 / 3 撇
  // squint：挨打眯眼（眯得久一点）；表情泡、对决会临时盖住眼神
  function squint(e, ms, now = performance.now()) { if (!e.ko) e.eyeOver = { v: 3, until: now + ms }; }
  const EMO = {
    '!': { eyes: 4, mouth: 1, hop: 1 }, '?': { eyes: 0, mouth: 0, tilt: 1 }, '…': { eyes: 1, mouth: 0, droop: 0.5 },
    '♪': { eyes: 2, mouth: 1, sway: 1 }, '♥': { eyes: 2, mouth: 0, hop: 0.6 }, '💢': { eyes: 3, mouth: 3, shake: 1 }, '💧': { eyes: 0, mouth: 3, droop: 1 },
  };
  // A spoken line's feeling on the speaker's 3D face for as long as the line is up (the dialogue portrait shows the same e):
  // stages of [eyes, mouth, ms]; the last stage holds. Eye frames: 0 open, 2 smiling arcs, 3 squeezed with knit brows,
  // 4 wide with raised brows; mouths: 0 smile, 1 small o, 2 laugh, 3 turned down. Head: droop (looks down), tilt (to one side).
  const MOOD = {
    happy: { st: [[2, 2, 900], [0, 0]], tilt: 0.12, beat: 'bounce' }, smug: { st: [[2, 0, 700], [0, 0]], tilt: 0.16, up: 0.06, beat: 'lift' },
    surprised: { st: [[4, 1]], up: 0.08, beat: 'start' }, angry: { st: [[3, 3, 1300], [0, 3]], beat: 'stamp' },
    sad: { st: [[0, 3]], droop: 0.6 }, worried: { st: [[0, 3]], droop: 0.3, tilt: -0.1 }, stern: { st: [[0, 3]] },
    warm: { st: [[2, 0, 1300], [0, 0]] }, // a listener's answering smile
  };
  function moodFrame(e, now) {
    const m = e.mood || (e.listen && e.listen.mood);
    if (!m) return null;
    let t = now - m.t0;
    for (const s of m.M.st) { if (s[2] == null || t < s[2]) return s; t -= s[2]; }
    return m.M.st[m.M.st.length - 1];
  }
  function emoteEl(e) {
    if (e.emoEl) return e.emoEl;
    const d = document.createElement('div');
    d.className = 'w-emote';
    Object.assign(d.style, {
      position: 'absolute', left: '0', top: '0', pointerEvents: 'none', zIndex: '4', display: 'none',
      minWidth: '34px', height: '34px', padding: '0 8px', boxSizing: 'border-box', borderRadius: '17px',
      alignItems: 'center', justifyContent: 'center',
      font: '800 20px/1 "PingFang SC", "Noto Sans SC", system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif',
      color: '#7a2b22', background: 'linear-gradient(#fffdf7, #f7ead2)', border: '2px solid #b98a4a',
      boxShadow: '0 3px 0 rgba(90,50,20,0.28)', transformOrigin: '50% 115%', willChange: 'transform, opacity',
    });
    labels.append(d);
    e.emoEl = d;
    return d;
  }

  // ---------- 寻路 ----------
  function nearestFree(i, j) {
    if (free(i, j)) return [i, j];
    for (let r = 1; r < 14; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
      if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
      if (free(i + di, j + dj)) return [i + di, j + dj];
    }
    return [i, j];
  }
  // 从起点走得到的格子（从起点一圈圈往外找）：鸟只落在这些地方，免得落进屋里、墙外
  function reachMask(x, z) {
    const m = new Uint8Array(NX * NZ), [i0, j0] = nearestFree(ciOf(x), cjOf(z));
    if (!free(i0, j0)) return m;
    const st = [j0 * NX + i0];
    m[st[0]] = 1;
    while (st.length) {
      const c = st.pop(), i = c % NX, j = (c - i) / NX;
      for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) if (free(a, b) && !m[b * NX + a]) { m[b * NX + a] = 1; st.push(b * NX + a); }
    }
    return m;
  }
  function astar(si, sj, ti, tj) {
    const N = NX * NZ, g = new Float32Array(N).fill(1e9), came = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
    const heap = [];
    const push = (f, k) => { heap.push([f, k]); let c = heap.length - 1; while (c > 0) { const p = (c - 1) >> 1; if (heap[p][0] <= heap[c][0]) break; [heap[p], heap[c]] = [heap[c], heap[p]]; c = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let c = 0; for (;;) { const l = c * 2 + 1, r = l + 1; let m = c; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === c) break; [heap[m], heap[c]] = [heap[c], heap[m]]; c = m; } } return top; };
    const hh = (i, j) => { const dx = Math.abs(i - ti), dz = Math.abs(j - tj); return dx + dz + (1.414 - 2) * Math.min(dx, dz); };
    const s = sj * NX + si, t = tj * NX + ti;
    g[s] = 0;
    push(hh(si, sj), s);
    while (heap.length) {
      const [, k] = pop();
      if (k === t) break;
      if (closed[k]) continue;
      closed[k] = 1;
      const i = k % NX, j = (k - i) / NX;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const ni = i + di, nj = j + dj;
        if (!free(ni, nj)) continue;
        if (di && dj && (!free(i + di, j) || !free(i, j + dj))) continue;
        const nk = nj * NX + ni, ng = g[k] + (di && dj ? 1.414 : 1);
        if (ng < g[nk]) { g[nk] = ng; came[nk] = k; push(ng + hh(ni, nj), nk); }
      }
    }
    if (came[t] < 0 && s !== t) return null;
    const out = [];
    for (let k = t; k !== -1; k = came[k]) out.push(k);
    return out.reverse();
  }
  function los(ax, az, bx, bz) {
    const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 0.2);
    for (let k = 1; k < n; k++) { const x = ax + ((bx - ax) * k) / n, z = az + ((bz - az) * k) / n; if (!free(ciOf(x), cjOf(z))) return false; }
    return true;
  }
  function findPath(ax, az, bx, bz) {
    const [si, sj] = nearestFree(ciOf(ax), cjOf(az));
    const [ti, tj] = nearestFree(ciOf(bx), cjOf(bz));
    const cells = astar(si, sj, ti, tj);
    if (!cells) return null;
    const pts = cells.map(k => [cxOf(k % NX), czOf(Math.floor(k / NX))]);
    const endFree = free(ciOf(bx), cjOf(bz));
    pts[pts.length - 1] = endFree ? [bx, bz] : pts[pts.length - 1];
    pts.unshift([ax, az]);
    const out = [pts[0]];
    let k = 0;
    while (k < pts.length - 1) {
      let j = pts.length - 1;
      while (j > k + 1 && !los(pts[k][0], pts[k][1], pts[j][0], pts[j][1])) j--;
      out.push(pts[j]);
      k = j;
    }
    out.shift();
    return out;
  }
  function go(e, x, z, near = 0) {
    if (e.done) { const r = e.done; e.done = null; r(false); }
    if (near > 0) {
      const d = Math.hypot(x - e.x, z - e.z);
      if (d <= near + 0.05) { e.path = []; e.want = Math.atan2(x - e.x, z - e.z); return Promise.resolve(true); }
      x += ((e.x - x) / d) * near; z += ((e.z - z) / d) * near;
    }
    const p = findPath(e.x, e.z, x, z);
    if (!p || !p.length) { e.path = []; return Promise.resolve(false); }
    e.path = p;
    return new Promise(res => { e.done = res; });
  }

  // ---------- 补间、浮字、震屏、粒子 ----------
  const tweens = new Set();
  function tween(dur, fn, e = ease.inOut) {
    if (motionOff()) dur = Math.min(dur, 120);
    return new Promise(res => { tweens.add({ t0: performance.now(), dur, fn, e, res }); });
  }
  const floats = new Set();
  function floatAt(pos, text, cls = '') {
    const d = document.createElement('div');
    d.className = `w-float ${cls}`;
    d.textContent = text;
    labels.append(d);
    const num = /\b(dmg|crit|heal)\b/.test(cls) && !/skill/.test(cls);
    const f = { d, pos: pos.clone(), t0: performance.now(), dx: num ? (Math.random() * 2 - 1) * 22 : 0, big: num && /crit/.test(cls) ? 1.3 : 1 };
    floats.add(f);
    setTimeout(() => { floats.delete(f); d.remove(); }, 1500);
  }
  let trauma = 0, freezeUntil = 0;
  const shake = (a = 0.4) => { if (!motionOff()) trauma = Math.min(1, trauma + a * (calm() ? 0.35 : 1)); };
  // 顿帧：全局只有一个截止时刻，连着几下共用它，不会提前解冻；减弱动效时不顿
  const hitStop = ms => { if (ms > 0 && !motionOff()) freezeUntil = Math.max(freezeUntil, performance.now() + ms); };
  const puffGeo = new T.IcosahedronGeometry(0.09, 0);
  const pool = [];
  function spark(x, y, z, { n = 6, col = '#fffaf0', spread = 0.6, rise = 0.25, dur = 560, add = false } = {}) {
    if (motionOff()) return;
    for (let i = 0; i < n; i++) {
      let p = pool.find(q => !q.on);
      if (!p) { if (pool.length > 60) return; p = { m: new T.Mesh(puffGeo, new T.MeshBasicMaterial({ transparent: true, depthWrite: false })), on: false }; scene.add(p.m); pool.push(p); }
      p.on = true;
      p.m.visible = true;
      p.m.material.color.set(col);
      p.m.material.blending = add ? T.AdditiveBlending : T.NormalBlending;
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.5, sp = spread * (0.5 + Math.random() * 0.6);
      tween(dur + Math.random() * 200, k => {
        p.m.position.set(x + Math.cos(a) * sp * k, y + rise * k * (add ? 3 : 1) + 0.05, z + Math.sin(a) * sp * k);
        p.m.scale.setScalar(0.6 + k * (add ? 0.4 : 1.3));
        p.m.material.opacity = 0.8 * (1 - k);
      }, ease.out).then(() => { p.m.visible = false; p.on = false; });
    }
  }
  const tapRing = new T.Mesh(new T.RingGeometry(0.22, 0.3, 28), new T.MeshBasicMaterial({ color: '#ffe08a', transparent: true, depthWrite: false }));
  tapRing.rotation.x = -Math.PI / 2;
  tapRing.visible = false;
  scene.add(tapRing);
  function tapFx(x, z) {
    tapRing.visible = true;
    tapRing.position.set(x, groundY(x, z) + 0.03, z);
    tween(520, k => { tapRing.scale.setScalar(1 + k * 0.8); tapRing.material.opacity = 1 - k; }, ease.out).then(() => { tapRing.visible = false; });
  }
  // 人物动作计数：几段动作叠在一起时，最后一段结束才把身体交还给待机动作
  function animE(e, ms, fn, ez = ease.lin) {
    e.anim = (e.anim || 0) + 1;
    return tween(ms, fn, ez).then(() => { e.anim = Math.max(0, e.anim - 1); });
  }
  // 挨打闪白（减弱模式只泛一点暖色）。每人一份材质，互不影响
  function flash(e, k = 1) {
    const ms = e.mats;
    if (!ms || !ms.length) return;
    const soft = calm(), c0 = new T.Color(soft ? '#ffc2a8' : '#ffffff'), i0 = (soft ? 0.3 : 0.9) * k;
    for (const m of ms) { m.emissive.copy(c0); m.emissiveIntensity = i0; }
    tween(200, t => { for (const m of ms) m.emissiveIntensity = i0 * (1 - t); }, ease.out);
  }
  // 地面冲击环
  const shockGeo = new T.RingGeometry(0.42, 0.56, 40).rotateX(-Math.PI / 2);
  const shocks = [];
  function shock(x, z, col = '#fff1c9', size = 1, dur = 380, y = 0) {
    if (motionOff()) return;
    let s = shocks.find(q => !q.on);
    if (!s) {
      if (shocks.length >= 8) return;
      s = { m: new T.Mesh(shockGeo, new T.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending })), on: false };
      scene.add(s.m);
      shocks.push(s);
    }
    s.on = true;
    s.m.visible = true;
    s.m.material.color.set(col);
    s.m.position.set(x, y + 0.06, z);
    s.m.scale.setScalar(0.3 * size);
    tween(dur, k => { s.m.scale.setScalar(size * (0.3 + 1.5 * k)); s.m.material.opacity = 0.9 * (1 - k); }, ease.out).then(() => { s.m.visible = false; s.on = false; });
  }
  // 一次反馈 = 一个档位：小（擦过）、中（普通一击）、大（速答暴击）。档位之间保持比例
  const TIERS = { small: { tr: 0.12, stop: 0, n: 4 }, medium: { tr: 0.3, stop: 55, n: 9 }, large: { tr: 0.6, stop: 115, n: 16 } };
  function feedback(tier, e, col = '#fff3d8') {
    const t = TIERS[tier];
    shake(t.tr);
    hitStop(t.stop);
    spark(e.x, 0.5 * e.s, e.z, { n: t.n, col, spread: 0.75 });
    if (tier === 'small') return;
    flash(e, tier === 'large' ? 1 : 0.8);
    shock(e.x, e.z, tier === 'large' ? '#ffd76a' : '#fff1c9', (tier === 'large' ? 1.5 : 1) * e.s);
    if (tier === 'large' && !calm()) cam.dist *= 0.92;
  }

  const BRUSH = '"Ma Shan Zheng", "STKaiti", "KaiTi", serif';
  const bents = new Map();
  const selRing = new T.RingGeometry(0.36, 0.46, 28);
  selRing.rotateX(-Math.PI / 2);
  const selMat = new T.MeshBasicMaterial({ color: '#ffe27a', transparent: true, depthWrite: false, opacity: 0.8 });
  const orbGeo = new T.SphereGeometry(0.13, 12, 8);
  const orbs = [];
  // 招式化成一枚书法印飞过去：言（巧言）礼（以礼服人）典（引经据典）辩（舌战群芳）驳（当众驳斥）哼（对手出招）
  const glyphCache = new Map();
  function glyphTex(ch, col) {
    const key = ch + col;
    if (glyphCache.has(key)) return glyphCache.get(key);
    const cv = document.createElement('canvas');
    cv.width = cv.height = 128;
    const g = cv.getContext('2d');
    const tex = new T.CanvasTexture(cv);
    tex.colorSpace = T.SRGBColorSpace;
    const draw = () => {
      g.clearRect(0, 0, 128, 128);
      g.globalAlpha = 0.92; g.fillStyle = col;
      g.beginPath(); g.arc(64, 64, 52, 0, Math.PI * 2); g.fill();
      g.globalAlpha = 1; g.strokeStyle = '#fff6dc'; g.lineWidth = 5;
      g.beginPath(); g.arc(64, 64, 45, 0, Math.PI * 2); g.stroke();
      g.font = `80px ${BRUSH}`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineJoin = 'round'; g.lineWidth = 9; g.strokeStyle = 'rgba(40,20,15,0.5)'; g.strokeText(ch, 64, 68);
      g.fillStyle = '#fffaf0'; g.fillText(ch, 64, 68);
      tex.needsUpdate = true;
    };
    draw();
    document.fonts && document.fonts.load('80px "Ma Shan Zheng"', ch).then(draw).catch(() => {});
    glyphCache.set(key, tex);
    return tex;
  }
  function orb(from, to, col, dur = 430, glyph = null) {
    let o = orbs.find(q => !q.on);
    if (!o) {
      const core = new T.Mesh(orbGeo, new T.MeshBasicMaterial({ color: '#ffffff' }));
      const halo = new T.Sprite(new T.SpriteMaterial({ map: haloTex, color: col, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
      halo.scale.setScalar(0.9);
      const seal = new T.Sprite(new T.SpriteMaterial({ map: glyphTex('言', '#c0392b'), transparent: true, depthWrite: false }));
      seal.renderOrder = 2;
      core.add(halo, seal);
      o = { m: core, halo, seal, on: false };
      scene.add(core);
      orbs.push(o);
    }
    o.on = true;
    o.m.visible = true;
    o.halo.material.color.set(col);
    o.m.material.visible = !glyph;
    o.seal.visible = !!glyph;
    if (glyph) o.seal.material.map = glyphTex(glyph, col);
    return tween(dur, k => {
      o.m.position.set(from.x + (to.x - from.x) * k, from.y + (to.y - from.y) * k + Math.sin(Math.PI * k) * 0.9, from.z + (to.z - from.z) * k);
      if (glyph) { o.seal.material.rotation = Math.sin(k * Math.PI * 2) * 0.35; o.seal.scale.setScalar(0.44 + 0.18 * Math.sin(Math.PI * k)); }
      if (k > 0.2) spark(o.m.position.x, o.m.position.y, o.m.position.z, { n: 1, col, spread: 0.1, rise: 0.05, dur: 260, add: true });
    }, ease.inOut).then(() => {
      o.m.visible = false; o.on = false;
      spark(to.x, to.y, to.z, { n: 8, col, spread: 0.45, rise: 0.12, dur: 380, add: true });
    });
  }
  const chest = (e, out = new T.Vector3()) => out.set(e.root.position.x, e.root.position.y + 0.6 * e.s, e.root.position.z);

  // 镜头：世界里跟着自己走；对决时固定斜看对决台
  const WEL = 0.8, TAU = Math.PI * 2, CEL = 0.64; // 世界里的默认俯角（约 46°，看得到脸）；近景再低一些（约 37°）
  const cam = { tx: 0, ty: 0, tz: 0, dist: 34, el: 0.95, az: 0 };
  const want = { tx: 0, ty: 0, tz: 0, dist: 34, el: WEL, az: 0 };
  let camLift = 0; // 测试页看头饰特写：镜头注视点抬高多少
  let hadMe = false, savedView = null;
  let bshot = null, bhome = false; // a battle shot over the command view: { tx, ty, tz, az, el, dist } (battleCam); bhome: cut back to it
  let insets = null; // the screen's safe-area insets in px { t, b }, measured once a battle (battleTy)
  let mode = 'world', lookAt = null, zoom = 1;
  let shot = null, shotSnap = false; // title key art: a fixed cinematic framing that overrides the follow camera
  const fov = () => (camera.aspect < 1 ? 52 : 40);
  // The two-shot of an ordinary conversation ({ near } from the dialogue camera): on an upright phone near enough that
  // the pair fill about a quarter of the screen's height (it stood as far back as a staged group scene, the two small in
  // a field of floor); a wider screen keeps its distance, which already frames them that size.
  const TALK_NEAR = 6.2, talkBase = () => (camera.aspect < 0.8 ? TALK_NEAR : 11 * 0.74);
  // the near shot aims a little higher on an upright phone, which sets the pair lower in the picture: someone standing
  // behind the heroine otherwise rises into the top bar with her name tag
  const talkLift = () => (camera.aspect < 0.8 ? 0.3 : 0);
  // battle: far enough back that both sides fit the screen's width (a narrow phone needs 15.2; a tablet held upright
  // fits them at the desktop distance, where a fixed 15.2 left the fighters small)
  const baseDist = () => (mode === 'battle' ? Math.min(15.2, Math.max(10.8, 7.02 / camera.aspect)) : (camera.aspect < 0.8 ? 13.5 : 11));
  // The map is a diorama on the cloud sea. While following someone, slide the camera target so the ground under the bottom
  // edge of the frame (it fills a phone held upright) stays on the slab; never slide so far that the player drops toward
  // the bottom of the screen (MAXS: how far the target may move toward the camera's side of the player).
  const SLAB = 2.8, MAXS = 3.0; // ground slabs reach 3.0 past the walkable bounds (pad in scenery groundPainter)
  function keepFrameOnSlab(px, pz, az = want.az) {
    const vf = (camera.fov * Math.PI) / 180, el = want.el, a = el + vf / 2;
    if (a >= Math.PI / 2 - 0.02) return;
    const h = Math.sin(el) * want.dist, s = Math.cos(el) * want.dist - h / Math.tan(a); // target -> bottom-centre ground point, toward the camera
    const hw = (h / Math.sin(a)) * Math.sin(vf / 2) * camera.aspect; // half-width of the frame on the ground along its bottom edge
    const sx = Math.sin(az), sz = Math.cos(az), rx = sz, rz = -sx;
    const bx = want.tx + sx * s, bz = want.tz + sz * s;
    const xs = [bx - rx * hw, bx + rx * hw], zs = [bz - rz * hw, bz + rz * hw];
    const fit = (v, b0, b1) => { const lo = Math.min(...v), hi = Math.max(...v); return hi - lo > b1 - b0 ? (b0 + b1) / 2 - (lo + hi) / 2 : lo < b0 ? b0 - lo : hi > b1 ? b1 - hi : 0; };
    let dx = fit(xs, bounds.x0 - SLAB, bounds.x1 + SLAB), dz = fit(zs, bounds.z0 - SLAB, bounds.z1 + SLAB);
    // limit how far the shift pushes the player toward the camera side of the frame
    const ahead = (want.tx + dx - px) * sx + (want.tz + dz - pz) * sz; // > 0: target sits between player and camera... < 0: player is nearer the camera
    if (-ahead > MAXS) { const k = (-ahead - MAXS); dx += sx * k; dz += sz * k; }
    want.tx += dx; want.tz += dz;
  }

  // Talk camera clear shot: when a building stands between the close camera and the people talking, first crane up over
  // the roof or turn a little (at most ~35 degrees, so people standing side by side do not line up behind each other);
  // if no framing is clear, keep the usual one and let the roof fade. Trees are left to fade.
  const _cr = new T.Ray(), _cp = new T.Vector3(), _ch = new T.Vector3(), _rc = new T.Raycaster();
  function blockedFrom(ax, ay, az, pts) {
    for (const p of pts) for (const hy of [0.08, 0.5, 1.05]) { // feet to the top of the head
      _cp.set(p[0], groundY(p[0], p[1]) + hy, p[1]);
      _cr.origin.set(ax, ay, az);
      _cr.direction.copy(_cp).sub(_cr.origin);
      const len = _cr.direction.length();
      _cr.direction.divideScalar(len);
      for (const f of fades) {
        if (f.boxes || !f.box) continue;
        if (!_cr.intersectBox(f.box, _ch) || _ch.distanceTo(_cr.origin) >= len - 0.2) continue;
        if (!f.obj) return true;
        // the box is only a quick reject: a roof's box reaches ridge height right out to the eaves, so test the real meshes
        _rc.set(_cr.origin, _cr.direction); _rc.far = len - 0.2;
        if (_rc.intersectObject(f.obj, true).length) return true;
      }
    }
    return false;
  }
  // People standing between the close camera and the two talking (a line of waiting girls, a passer-by) block the view
  // too: a framing that clears both buildings and people is taken first, else the first one clear of buildings.
  function peopleBlock(ax, ay, az, pts) {
    for (const e of ents.values()) {
      if (e.hidden || !e.root.visible || e.id === 'me') continue;
      const px = e.root.position.x, pz = e.root.position.z;
      if (pts.some(q => Math.hypot(q[0] - px, q[1] - pz) < 0.35)) continue; // one of the two talking
      const top = e.root.position.y + (e.top + e.body.position.y) * e.s;
      for (const q of pts) {
        const hy = groundY(q[0], q[1]) + 1.0, dx = q[0] - ax, dz = q[1] - az, dd = dx * dx + dz * dz; // the line to a talker's face
        if (dd < 1e-6) continue;
        const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / dd));
        if (t > 0.93) continue; // standing behind the talker, not in front
        const qx = ax + dx * t - px, qz = az + dz * t - pz;
        if (qx * qx + qz * qz < 0.36 * 0.36 && ay + (hy - ay) * t < top) return true;
      }
    }
    return false;
  }
  // the last few look from the far side: two standing at the door of a hall that faces away from the usual view (its own
  // roof is in the way from every angle in front) are seen against its facade instead
  const SHOTS = [[0, CEL], [-0.3, CEL], [0.3, CEL], [0, 0.8], [-0.3, 0.8], [0.3, 0.8], [-0.6, 0.8], [0.6, 0.8], [0, 0.98], [-0.3, 0.98], [0.3, 0.98], [-0.95, 0.8], [0.95, 0.8], [-1.3, 0.8], [1.3, 0.8],
    [Math.PI, CEL], [Math.PI - 0.5, CEL], [Math.PI + 0.5, CEL], [Math.PI, 0.8], [Math.PI - 0.5, 0.8], [Math.PI + 0.5, 0.8]];
  function clearShot(x, z, prev, k = 1, solo = false, near = false) {
    const me = ents.get('me'), none = { daz: 0, el: CEL };
    if (!me) return none;
    // the talk point is the middle of the heroine and the speaker; a solo shot (someone far off) frames just that point
    const pts = solo ? [[x, z]] : [[me.x, me.z], [2 * x - me.x, 2 * z - me.z]];
    const [hx, hz] = pts[0];
    // the near two-shot stands back as a staged scene does (above the roofs) where it has no room: kf is its widening then
    const kf = near ? Math.max(1, (k * talkBase()) / (13.5 * 0.74)) : k, back = s => (near ? { ...s, far: true, k: kf } : s);
    // inside a house (or a walled courtyard): no angle helps. Its box reaches out to the eaves, so standing at the door
    // under them (EAVE in from the box) is not inside: there the search looks for an angle, from the far side if need be.
    const EAVE = 0.6;
    for (const f of fades) if (!f.boxes && f.box && hx > f.box.min.x + EAVE && hx < f.box.max.x - EAVE && hz > f.box.min.z + EAVE && hz < f.box.max.z - EAVE) return back(none);
    const ty = groundY(x, z) + 0.35 + camLift + (near ? talkLift() : 0);
    const gx = solo ? 0 : pts[1][0] - pts[0][0], gz = solo ? 0 : pts[1][1] - pts[0][1], gap = Math.hypot(gx, gz);
    // one search with the camera `dist` back (as far as the shot will stand); `strict` (the near two-shot) also wants the
    // ground in front of the pair in view, so no roof or wall stands across the bottom of the frame right in front of the
    // lens (it fades to a dark slab)
    const search = (dist, strict) => {
      let fallback = null;
      for (const [d, el] of prev ? [[prev.daz, prev.el], ...SHOTS] : SHOTS) {
        const a = want.az + d, ce = Math.cos(el), tx = x + Math.sin(a) * 0.6, tz = z + Math.cos(a) * 0.6;
        if (d && gap > 0.6 && Math.abs(gx * Math.cos(a) - gz * Math.sin(a)) < Math.min(0.55, gap * 0.8)) continue; // the two would hide each other
        const cx = tx + Math.sin(a) * ce * dist, cy = ty + Math.sin(el) * dist, cz = tz + Math.cos(a) * ce * dist;
        if (blockedFrom(cx, cy, cz, pts)) continue;
        if (strict && blockedFrom(cx, cy, cz, [1.3, 2.6].map(t => [x + Math.sin(a) * t, z + Math.cos(a) * t]))) continue;
        // the framing already held in this conversation stays even if someone walks in front: no jump between lines
        if ((prev && d === prev.daz && el === prev.el) || !peopleBlock(cx, cy, cz, pts)) return { daz: d, el };
        if (!fallback) fallback = { daz: d, el };
      }
      return fallback;
    };
    // the near two-shot where an angle has room for it; else the conversation stands back as a staged scene does, above
    // the roofs (and stays back for its later lines: no jump in and out between them)
    if (near && !(prev && prev.far)) { const s = search(talkBase() * zoom * k, true); if (s) return s; }
    return back(search((kf !== 1 ? 13.5 : baseDist()) * 0.74 * zoom * kf, false) || none);
  }

  function slotPos(side, k, n) {
    const az = 0.62, r = [Math.cos(az), 0, -Math.sin(az)], d = [Math.sin(az), 0, Math.cos(az)];
    const c = side === 'a' ? [d[0] * 2.3 + r[0] * 0.7, d[2] * 2.3 + r[2] * 0.7] : [-d[0] * 2.1 - r[0] * 0.7, -d[2] * 2.1 - r[2] * 0.7];
    const off = (k - (n - 1) / 2) * 1.6;
    return [c[0] + r[0] * off, c[1] + r[2] * off];
  }
  // Height of the battle overview. The command panel and the question card cover the bottom of the screen (a narrow
  // screen stacks the four answers, so its card is taller), so the view looks just low enough that our side's feet stand
  // clear of the card, and never so low that the far side's name tags run under the round banner at the top; where both
  // cannot fit, the far side's tags win and our side's feet go behind the card. A window with room to spare keeps the old
  // height (0.3).
  function battleTy(w) {
    const H = renderer.domElement.clientHeight || innerHeight, wide = (renderer.domElement.clientWidth || innerWidth) > 560;
    if (!insets) {
      const p = document.createElement('div');
      p.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px);visibility:hidden;pointer-events:none';
      document.body.append(p);
      const cs = getComputedStyle(p);
      insets = { t: parseFloat(cs.height) || 0, b: parseFloat(cs.paddingBottom) || 0 };
      p.remove();
    }
    const card = (wide ? 270 : 375) + 18 + insets.b, top = 50 + insets.t; // a card with a two-line question, its gap, a margin
    const t = Math.tan(camera.fov * Math.PI / 360), se = Math.sin(w.el), ce = Math.cos(w.el), sa = Math.sin(w.az), ca = Math.cos(w.az);
    const cx = w.tx + sa * ce * w.dist, cy = se * w.dist, cz = w.tz + ca * ce * w.dist; // the camera, with the target at height 0
    // the target height that puts the point (x, y, z) at sy px from the top of the screen; a higher target moves it down
    const at = (x, y, z, sy) => {
      const Y = 1 - 2 * sy / H, dx = x - cx, dy = y - cy, dz = z - cz;
      const up = -sa * se * dx + ce * dy - ca * se * dz, fwd = -sa * ce * dx - se * dy - ca * ce * dz;
      return (up - Y * t * fwd) / (ce + Y * t * se);
    };
    let feet = Infinity, tags = -Infinity;
    for (const e of bents.values()) {
      const [x, z] = e.home || [e.root.position.x, e.root.position.z];
      if (e.side === 'a') feet = Math.min(feet, at(x, 0, z, H - card));
      else tags = Math.max(tags, at(x, ((e.top || 1.5) + 0.05) * (e.s || 1), z, top + (e.tagH || 35) + 6));
    }
    if (!isFinite(feet)) return 0.3;
    return Math.max(tags, Math.min(0.3, feet));
  }

  // ---------- 输入 ----------
  const ptrs = new Map();
  let pinch = 0;
  const cv = renderer.domElement;
  cv.style.touchAction = 'none';
  cv.addEventListener('pointerdown', e => { try { cv.setPointerCapture(e.pointerId); } catch (_) { /* a pointer the browser no longer tracks: the tap still counts */ } ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), moved: false }); if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); } });
  cv.addEventListener('pointermove', e => {
    const p = ptrs.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (Math.hypot(p.x - p.x0, p.y - p.y0) > 9) p.moved = true;
    if (ptrs.size === 2) {
      const [a, b] = [...ptrs.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch) zoom = Math.min(1.7, Math.max(0.6, zoom * (pinch / d)));
      pinch = d;
    } else if (p.moved && mode === 'world') {
      want.az -= dx * 0.006;
      want.el = Math.min(1.3, Math.max(0.55, want.el + dy * 0.004));
    }
  });
  const up = e => {
    const p = ptrs.get(e.pointerId);
    ptrs.delete(e.pointerId);
    if (ptrs.size < 2) pinch = 0;
    if (p && !p.moved && ptrs.size === 0 && performance.now() - p.t < 600) tap(e.clientX, e.clientY);
  };
  cv.addEventListener('pointerup', up);
  cv.addEventListener('pointercancel', e => { ptrs.delete(e.pointerId); });
  cv.addEventListener('wheel', e => { e.preventDefault(); zoom = Math.min(1.7, Math.max(0.6, zoom * (1 + Math.sign(e.deltaY) * 0.08))); }, { passive: false });
  const ray = new T.Raycaster(), ndc = new T.Vector2(), plane = new T.Plane(new T.Vector3(0, 1, 0), 0), hit = new T.Vector3();
  const tmp = new T.Vector3(), scr = { x: 0, y: 0, vis: false };
  let W = 1, H = 1;
  function project(v, out) {
    tmp.copy(v).project(camera);
    out.x = (tmp.x * 0.5 + 0.5) * W;
    out.y = (-tmp.y * 0.5 + 0.5) * H;
    out.vis = tmp.z < 1 && tmp.z > -1;
    return out;
  }
  function tap(cx, cy) {
    const r = cv.getBoundingClientRect();
    const x = cx - r.left, y = cy - r.top;
    const list = mode === 'battle' ? bents : ents;
    let best = null, bd = isTouch ? 58 : 48;
    for (const e of list.values()) {
      if (e.hidden || e.id === 'me' || !e.root.visible) continue;
      tmp.set(e.root.position.x, e.root.position.y + 0.6 * e.s, e.root.position.z);
      project(tmp, scr);
      const d = Math.hypot(scr.x - x, (scr.y - y) * 0.8);
      if (scr.vis && d < bd) { bd = d; best = e; }
    }
    if (best) { (mode === 'battle' ? opts.onUnit : opts.onEnt)?.(best.id); return; }
    if (mode !== 'world') return;
    const cat = cats.pick(project, x, y);
    if (cat) {
      cats.poke(cat);
      const me = ents.get('me');
      if (me && !me.path.length) me.want = Math.atan2(cat.x - me.x, cat.z - me.z);
      return;
    }
    ndc.set((x / r.width) * 2 - 1, -(y / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    // 地面有高低（台基、桥）：先按 y=0 求交，再按那一点的地面高度重求两次
    plane.constant = 0;
    if (!ray.ray.intersectPlane(plane, hit)) return;
    for (let k = 0; k < 2; k++) { plane.constant = -groundY(hit.x, hit.z); if (!ray.ray.intersectPlane(plane, hit)) return; }
    if (hit.x < bounds.x0 - 0.2 || hit.x > bounds.x1 + 0.2 || hit.z < bounds.z0 - 0.2 || hit.z > bounds.z1 + 0.2) return;
    opts.onGround && opts.onGround(hit.x, hit.z);
  }

  // ---------- 对决台：汉白玉圆台、织金红毯、望柱栏杆、八盏宫灯、两面旗 ----------
  const BOX = new T.BoxGeometry(1, 1, 1);
  // 对决镜头停稳后的方位角（和 slotPos 的阵型轴一样）；院子按它转，崇文殿正好在镜头正对面
  const ARENA_AZ = 0.62, ARENA_GAP = Math.PI / 2 - ARENA_AZ;
  const arena = new T.Group();
  arena.visible = false;
  scene.add(arena);
  {
    const S = quality === 'high' ? 1024 : 512, cv = document.createElement('canvas');
    cv.width = cv.height = S;
    const g = cv.getContext('2d'), c = S / 2, TAU = Math.PI * 2;
    // A palace rug: red pile with a tone-on-tone lattice, a navy medallion holding a gold lotus (baoxiang flower),
    // eight ruyi cloud heads, a pearl ring, and a navy border band with a gold key-fret running round it.
    const GOLD = '#e8b13d', GOLD_D = '#a8741f', CREAM = '#f4e4bf', NAVY = '#243a63', RED_D = '#8a231e';
    const gr = g.createRadialGradient(c, c, S * 0.04, c, c, S * 0.5);
    gr.addColorStop(0, '#c4402f'); gr.addColorStop(0.7, '#a82e27'); gr.addColorStop(1, '#83221d');
    g.fillStyle = gr; g.fillRect(0, 0, S, S);
    for (let i = 0; i < S * 6; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(255,214,170,0.045)' : 'rgba(50,8,8,0.06)'; g.fillRect(Math.random() * S, Math.random() * S, 1.5, 1.5); } // velvet pile
    const ring = (r, w, col = GOLD) => { g.strokeStyle = col; g.lineWidth = S * w; g.beginPath(); g.arc(c, c, S * r, 0, TAU); g.stroke(); };
    const dot = (x, y, r, col) => { g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
    // tone-on-tone quatrefoil lattice in the field
    const pitch = S * 0.04;
    for (let y = pitch / 2; y < S; y += pitch) for (let x = pitch / 2; x < S; x += pitch) {
      const r = Math.hypot(x - c, y - c) / S;
      if (r < 0.225 || r > 0.428) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) dot(x + dx * S * 0.0062, y + dy * S * 0.0062, S * 0.0048, 'rgba(112,22,20,0.42)');
      dot(x, y, S * 0.0026, 'rgba(232,177,61,0.28)');
    }
    // border band with a running key-fret
    const r0 = 0.443, r1 = 0.483;
    ring((r0 + r1) / 2, r1 - r0, NAVY);
    ring(r0 - 0.003, 0.005); ring(r1 + 0.003, 0.005);
    {
      const N = 72, da = TAU / N, a0 = r0 + 0.007, a1 = r1 - 0.007;
      const pt = (u, v, k) => { const a = (k + u) * da, r = (a0 + v * (a1 - a0)) * S; return [c + Math.cos(a) * r, c + Math.sin(a) * r]; };
      const hook = [[0, 0], [0, 1], [0.78, 1], [0.78, 0.28], [0.3, 0.28], [0.3, 0.66], [0.54, 0.66]];
      g.strokeStyle = GOLD; g.lineWidth = S * 0.0034; g.lineJoin = 'miter'; g.lineCap = 'square';
      for (let k = 0; k < N; k++) {
        g.beginPath();
        hook.forEach(([u, v], i) => { const [x, y] = pt(u, v, k); if (i) g.lineTo(x, y); else g.moveTo(x, y); });
        g.stroke();
        g.beginPath(); for (let s = 0; s <= 4; s++) { const [x, y] = pt(s / 4, 0, k); if (s) g.lineTo(x, y); else g.moveTo(x, y); } g.stroke(); // baseline joins the hooks
      }
    }
    for (let k = 0; k < 48; k++) { const a = (k / 48) * TAU; dot(c + Math.cos(a) * S * 0.493, c + Math.sin(a) * S * 0.493, S * 0.0042, GOLD); }
    // eight ruyi cloud heads pointing outward, with a little star between each pair
    const ruyi = (k, flip) => {
      g.beginPath();
      g.moveTo(0, 0.78 * k);
      g.bezierCurveTo(-0.55 * k, 0.38 * k, -1.0 * k, -0.02 * k, -0.64 * k, -0.46 * k);
      g.bezierCurveTo(-0.4 * k, -0.74 * k, -0.06 * k, -0.62 * k, 0, -0.34 * k);
      g.bezierCurveTo(0.06 * k, -0.62 * k, 0.4 * k, -0.74 * k, 0.64 * k, -0.46 * k);
      g.bezierCurveTo(1.0 * k, -0.02 * k, 0.55 * k, 0.38 * k, 0, 0.78 * k);
      g.closePath();
      const sg = g.createRadialGradient(0, -0.15 * k, 0.08 * k, 0, 0, 1.0 * k); // satin stitch catches light in the middle
      sg.addColorStop(0, '#f7d57a'); sg.addColorStop(0.55, GOLD); sg.addColorStop(1, '#c88f27');
      g.fillStyle = sg; g.fill();
      g.strokeStyle = GOLD_D; g.lineWidth = 0.07 * k; g.stroke();
      for (const sx of [-1, 1]) { // a curl in each lobe
        g.beginPath();
        for (let s = 0; s <= 36; s++) { const t = s / 36, ang = sx * (t * 2.6 * Math.PI) + (sx < 0 ? Math.PI * 0.1 : Math.PI * 0.9), rr = (0.04 + 0.22 * t) * k; const x = sx * 0.4 * k + Math.cos(ang) * rr, y = -0.3 * k + Math.sin(ang) * rr; if (s) g.lineTo(x, y); else g.moveTo(x, y); }
        g.strokeStyle = RED_D; g.lineWidth = 0.08 * k; g.lineCap = 'round'; g.stroke();
      }
      g.beginPath(); g.moveTo(0, 0.5 * k); g.quadraticCurveTo(-0.16 * k, 0.24 * k, 0, 0.02 * k); g.quadraticCurveTo(0.16 * k, 0.24 * k, 0, 0.5 * k); g.fillStyle = CREAM; g.fill(); // jewel
      g.beginPath(); g.moveTo(0, 0.76 * k); g.bezierCurveTo(flip * 0.3 * k, 1.05 * k, flip * 0.72 * k, 1.0 * k, flip * 0.62 * k, 1.32 * k); // trailing wisp
      g.strokeStyle = GOLD; g.lineWidth = 0.09 * k; g.lineCap = 'round'; g.stroke();
    };
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + Math.PI / 8;
      g.save(); g.translate(c + Math.cos(a) * S * 0.335, c + Math.sin(a) * S * 0.335); g.rotate(a + Math.PI / 2); ruyi(S * 0.052, i % 2 ? 1 : -1); g.restore();
      const b = (i / 8) * TAU, x = c + Math.cos(b) * S * 0.345, y = c + Math.sin(b) * S * 0.345, q = S * 0.022;
      g.save(); g.translate(x, y); g.rotate(b);
      g.beginPath(); g.moveTo(0, -q); g.quadraticCurveTo(q * 0.18, -q * 0.18, q, 0); g.quadraticCurveTo(q * 0.18, q * 0.18, 0, q); g.quadraticCurveTo(-q * 0.18, q * 0.18, -q, 0); g.quadraticCurveTo(-q * 0.18, -q * 0.18, 0, -q);
      g.fillStyle = GOLD; g.fill(); dot(0, 0, q * 0.22, CREAM); g.restore();
    }
    // the central medallion: a scalloped navy disc ringed with pearls
    for (let k = 0; k < 48; k++) { const a = (k / 48) * TAU; dot(c + Math.cos(a) * S * 0.207, c + Math.sin(a) * S * 0.207, S * 0.0046, GOLD); }
    g.beginPath();
    for (let s = 0; s <= 320; s++) { const a = (s / 320) * TAU, r = S * (0.176 + 0.016 * Math.pow(Math.abs(Math.cos(a * 8)), 0.6)); const x = c + Math.cos(a) * r, y = c + Math.sin(a) * r; if (s) g.lineTo(x, y); else g.moveTo(x, y); }
    g.closePath(); g.fillStyle = NAVY; g.fill(); g.strokeStyle = GOLD; g.lineWidth = S * 0.006; g.stroke();
    ring(0.158, 0.0025);
    const petal = (a, rin, rout, w, fill, edge, vein) => {
      g.save(); g.translate(c, c); g.rotate(a);
      const R0 = rin * S, R1 = rout * S, Wd = w * S;
      g.beginPath(); g.moveTo(R0, 0);
      g.bezierCurveTo(R0 + (R1 - R0) * 0.15, -Wd * 1.25, R0 + (R1 - R0) * 0.75, -Wd * 1.05, R1, 0);
      g.bezierCurveTo(R0 + (R1 - R0) * 0.75, Wd * 1.05, R0 + (R1 - R0) * 0.15, Wd * 1.25, R0, 0);
      let fs = fill;
      if (fill === GOLD) { fs = g.createLinearGradient(R0, 0, R1, 0); fs.addColorStop(0, '#c88f27'); fs.addColorStop(0.5, '#efc154'); fs.addColorStop(1, '#f7d57a'); }
      g.fillStyle = fs; g.fill(); g.strokeStyle = edge; g.lineWidth = S * 0.0035; g.stroke();
      if (vein) { g.beginPath(); g.moveTo(R0 + (R1 - R0) * 0.22, 0); g.bezierCurveTo(R0 + (R1 - R0) * 0.35, -Wd * 0.5, R0 + (R1 - R0) * 0.7, -Wd * 0.4, R0 + (R1 - R0) * 0.86, 0); g.bezierCurveTo(R0 + (R1 - R0) * 0.7, Wd * 0.4, R0 + (R1 - R0) * 0.35, Wd * 0.5, R0 + (R1 - R0) * 0.22, 0); g.fillStyle = vein; g.fill(); }
      g.restore();
    };
    for (let i = 0; i < 8; i++) petal((i / 8) * TAU + Math.PI / 8, 0.05, 0.128, 0.03, CREAM, GOLD, null);
    for (let i = 0; i < 8; i++) petal((i / 8) * TAU, 0.045, 0.15, 0.036, GOLD, GOLD_D, '#c44a33');
    dot(c, c, S * 0.058, '#b8352b'); ring(0.058, 0.004);
    for (let k = 0; k < 12; k++) { const a = (k / 12) * TAU; dot(c + Math.cos(a) * S * 0.04, c + Math.sin(a) * S * 0.04, S * 0.0052, GOLD); }
    dot(c, c, S * 0.021, GOLD); dot(c, c, S * 0.009, CREAM);
    const tex = new T.CanvasTexture(cv);
    tex.colorSpace = T.SRGBColorSpace;
    tex.anisotropy = 8;
    // One data texture for the embroidery: R = height (bump), G = roughness, B = metalness. Gold thread stands
    // proud of the pile, catches light, and is a little metallic; cream silk is raised but matte; pile stays soft.
    const dc = document.createElement('canvas');
    dc.width = dc.height = S;
    const src = g.getImageData(0, 0, S, S).data, dg = dc.getContext('2d'), out = dg.createImageData(S, S), od = out.data;
    const hgt = new Float32Array(S * S), sm = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
    for (let i = 0, p = 0; i < S * S; i++, p += 4) {
      const R = src[p], G = src[p + 1], B = src[p + 2], gm = sm(200, 320, R + G - B), goldOnly = gm * (1 - sm(110, 170, B));
      hgt[i] = 0.25 + 0.75 * gm;
      od[p + 1] = 255 * (0.93 - 0.5 * goldOnly - 0.12 * gm);
      od[p + 2] = 255 * 0.6 * goldOnly;
      od[p + 3] = 255;
    }
    const tmp = new Float32Array(S * S);
    for (let pass = 0; pass < 2; pass++) { // soften the emboss edges with a small separable box blur
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = y * S + x; tmp[i] = (hgt[i - (x > 0)] + hgt[i] + hgt[i + (x < S - 1)]) / 3; }
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = y * S + x; hgt[i] = (tmp[i - (y > 0) * S] + tmp[i] + tmp[i + (y < S - 1) * S]) / 3; }
    }
    for (let i = 0, p = 0; i < S * S; i++, p += 4) od[p] = 255 * hgt[i];
    dg.putImageData(out, 0, 0);
    const dtex = new T.CanvasTexture(dc);
    dtex.anisotropy = 8;
    const carpet = new T.Mesh(new T.CircleGeometry(5.6, 72).rotateX(-Math.PI / 2), new T.MeshPhysicalMaterial({ map: tex, bumpMap: dtex, bumpScale: 1.4, roughnessMap: dtex, roughness: 1, metalnessMap: dtex, metalness: 1, sheen: 0.6, sheenRoughness: 0.5, sheenColor: '#ffb08a' }));
    carpet.position.y = 0.012;
    carpet.receiveShadow = true;
    const st = [], mt = [], gd = [], lm = [], glows = [];
    part(st, cyl(7.25, 7.1, 0.5, 64), '#ece6da', 0, -0.25, 0);
    part(st, cyl(7.1, 6.5, 0.36, 64), '#d8d0c2', 0, -0.68, 0);
    part(st, cyl(6.5, 4.6, 3.0, 40), '#8c8276', 0, -2.36, 0);
    part(gd, cyl(5.68, 5.68, 0.02, 72), C.gold, 0, -0.004, 0); // 金边：顶面低于地毯，只露出外圈一道
    for (let i = 0; i < 36; i++) { // 望柱、栏板（正南、正北各留一个口子）
      const a = (i / 36) * Math.PI * 2, x = Math.cos(a) * 6.95, z = Math.sin(a) * 6.95;
      if (Math.abs(Math.sin(a - ARENA_GAP)) < 0.06) continue; // 两个口子正对院子里南北两道踏跺
      part(st, BOX, '#f1ece2', x, 0.24, z, 0.13, 0.48, 0.13, 0, -a, 0);
      part(st, SPH, '#f6f2ea', x, 0.52, z, 0.075, 0.09, 0.075);
      const a2 = a + Math.PI / 36, x2 = Math.cos(a2) * 6.95, z2 = Math.sin(a2) * 6.95;
      if (Math.abs(Math.sin(a2 - ARENA_GAP)) > 0.06 && Math.abs(Math.sin(a + Math.PI / 18 - ARENA_GAP)) > 0.06) part(st, BOX, '#e9e3d6', x2, 0.2, z2, 0.07, 0.3, 1.12, 0, -a2, 0);
    }
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + Math.PI / 8; lantern(mt, gd, lm, Math.cos(a) * 6.45, Math.sin(a) * 6.45, 0, glows); }
    for (const [x, z, ry] of [[-5.4, -3.9, 0.5], [3.6, -5.6, -0.3]]) {
      part(mt, cyl(0.05, 0.06, 2.8, 10), C.wood, x, 1.4, z);
      part(gd, SPH, C.gold, x, 2.84, z, 0.07, 0.09, 0.07);
      part(lm, BOX, '#b3342b', x + 0.42 * Math.cos(ry), 2.0, z - 0.42 * Math.sin(ry), 0.76, 1.2, 0.03, 0, ry, 0);
      part(gd, BOX, C.gold, x + 0.42 * Math.cos(ry), 2.62, z - 0.42 * Math.sin(ry), 0.8, 0.05, 0.05, 0, ry, 0);
    }
    const stone = meshOf(st, M.stone, false), wood = meshOf(mt, M.lacquer, false), gold = meshOf(gd, M.gold, false), lamp = meshOf(lm, M.lamp, false);
    arena.add(carpet, stone, wood, gold, lamp);
    addGlows(arena, glows, () => 0);
  }
  const arenaBox = { cx: 0, cz: 0, hx: 11.5, hz: 11.5, hy: 4.5 };
  // 对决台四周的院子（scenery.js 的 'arena'）：第一次对决时搭，换画质时拆掉下次重搭
  let arenaSet = null, arenaBusy = null;
  function ensureArenaSet() {
    if (arenaSet || arenaBusy) return arenaBusy;
    const q = quality;
    arenaBusy = (async () => {
      try {
        if (sceneryMod === undefined) sceneryMod = await import('./scenery.js').catch(() => null);
        if (!sceneryMod || !sceneryMod.buildMap) return;
        const set = await sceneryMod.buildMap(T, 'arena', { quality, night: nightK > 0.5, reduceMotion: motionOff() });
        if (q !== quality) { set.dispose(); return; }
        set.root.position.y = -(sceneryMod.ARENA_PH || 0.52);
        set.root.rotation.y = ARENA_AZ; // 院子的北（崇文殿）转到镜头正对面
        arena.add(set.root);
        arenaSet = set;
      } catch (err) { console.warn('[对决] 院子没搭成，只用圆台', err); }
      finally { arenaBusy = null; }
    })();
    return arenaBusy;
  }
  function dropArenaSet() { if (arenaSet) { try { arenaSet.dispose(); } catch { /* 已拆 */ } arenaSet = null; } }
  let mapBox = { cx: 0, cz: 0, hx: 16, hz: 13, hy: 7 };

  // ---------- 尺寸 ----------
  function resize() {
    const r = el.getBoundingClientRect();
    W = Math.max(1, r.width); H = Math.max(1, r.height);
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    camera.fov = fov();
    camera.updateProjectionMatrix();
    if (post) { const pr = renderer.getPixelRatio(); post.setSize(Math.round(W * pr), Math.round(H * pr)); }
  }
  const ro = new ResizeObserver(resize);
  ro.observe(el);
  resize();
  if (postOn()) ensurePost();

  // ---------- 光照：每张图按 maps.js 的 light 预设（scenery 给的太阳方向、天色、雾优先），夜里统一换月光 ----------
  scene.fog = new T.Fog('#efe6dc', 46, 128);
  const rawCol = hex => new T.Color().setHex(parseInt(String(hex).slice(1), 16), T.LinearSRGBColorSpace); // 调色用：不做色彩空间换算
  // 白天：太阳更亮、天光和环境反射压低，阴影才有层次（原来环境光太满，整片发灰发平）
  const DAY_SUN_K = 1.18, DAY_HEMI_K = 0.72, ENV_DAY = 0.55;
  function lightOf(P, mb) {
    const dk = P === NIGHT ? 0 : 1;
    const sunD = mb && mb.sun && Array.isArray(mb.sun.dir) ? mb.sun.dir : P.sun[2];
    const sk = (mb && mb.sky) || {};
    const fogNF = Array.isArray(sk.fog) ? [Math.max(sk.fog[0], 30), Math.max(sk.fog[1], 80)] : [P.fog[1], P.fog[2]];
    return {
      sunC: new T.Color((mb && mb.sun && mb.sun.color) || P.sun[0]), sunI: P.sun[1] * (dk ? DAY_SUN_K : 1), dir: new T.Vector3(...sunD).normalize(),
      hemiS: new T.Color((mb && mb.hemi && mb.hemi.sky) || P.hemi[0]), hemiG: new T.Color((mb && mb.hemi && mb.hemi.ground) || P.hemi[1]), hemiI: P.hemi[2] * (dk ? DAY_HEMI_K : 1),
      top: new T.Color(sk.top || P.sky[0]), hor: new T.Color(sk.bottom || P.sky[1]), sea: new T.Color(P.sky[2]),
      fogC: new T.Color(sk.fogColor || P.fog[0]), fogN: fogNF[0], fogF: fogNF[1],
      exp: P.exp, sat: P.sat, warm: rawCol(P.warm), teal: rawCol(P.teal).multiplyScalar(0.3),
    };
  }
  const NIGHT_L = lightOf(NIGHT, null);
  NIGHT_L.sea.set('#232445');
  let dayL = lightOf(LIGHTS.spring_day, null);
  const gradeLite = {};
  const grade = { ao: 0.85, aoRadius: 0.6, bloom: 0.2, thresh: 1.6, exposure: 1, sat: 1.08, contrast: 1.04, vig: 0.3, warm: new T.Color(1, 1, 1), teal: new T.Color(0, 0, 0), tilt: [0.55, 0.5, 0.3, 0.28], dof: [0, 10, 2.5, 2.5], time: 0 };
  function rebuildEnv() {
    if (envDay) envDay.dispose();
    if (envNight) envNight.dispose();
    envDay = makeEnv([dayL.top, dayL.hor], dayL.sunC.clone().multiplyScalar(0.9), dayL.dir, dayL.hemiG.clone().multiplyScalar(0.8));
    envNight = makeEnv([NIGHT_L.top, NIGHT_L.hor], NIGHT_L.sunC.clone().multiplyScalar(0.25), NIGHT_L.dir, new T.Color('#1c1820'));
  }
  let nightK = 0;
  const dayPetal = new T.Color('#ffb7c8'), nightPetal = new T.Color('#ffd27a'), _ld = new T.Vector3(), _lc = new T.Color();
  const lerpN = (a, b, k) => a + (b - a) * k;
  function applyNight(k) {
    nightK = k;
    const D = dayL, N = NIGHT_L;
    sun.color.copy(D.sunC).lerp(N.sunC, k);
    sun.intensity = lerpN(D.sunI, N.sunI, k);
    _ld.copy(D.dir).lerp(N.dir, k).normalize();
    if (_ld.distanceTo(sunDir) > 1e-4) { sunDir.copy(_ld); fitShadow(); }
    hemi.color.copy(D.hemiS).lerp(N.hemiS, k);
    hemi.groundColor.copy(D.hemiG).lerp(N.hemiG, k);
    hemi.intensity = lerpN(D.hemiI, N.hemiI, k);
    fill.color.copy(_lc.set('#ffd6e0')).lerp(N.hemiS, k);
    fill.intensity = lerpN(0.35, 0.16, k);
    fill.position.set(-sunDir.x * 30, 18, -sunDir.z * 30 + 10);
    const su = skyMat.uniforms;
    su.top.value.copy(D.top).lerp(N.top, k);
    su.hor.value.copy(D.hor).lerp(N.hor, k);
    su.bot.value.copy(D.sea).lerp(N.sea, k);
    su.sunDir.value.copy(sunDir);
    su.sunCol.value.copy(sun.color).multiplyScalar(lerpN(1, 0.35, k));
    su.nightK.value = k;
    scene.fog.color.copy(D.fogC).lerp(N.fogC, k);
    scene.fog.near = lerpN(D.fogN, N.fogN, k);
    scene.fog.far = lerpN(D.fogF, N.fogF, k);
    seaU.cLo.value.copy(D.sea).multiplyScalar(0.86).lerp(N.sea, k);
    seaU.cHi.value.copy(_lc.set('#fffaf4')).lerp(_lc.copy(N.hor).multiplyScalar(1.5), k);
    seaU.cFar.value.copy(D.hor).lerp(N.hor, k);
    seaU.sunCol.value.copy(sun.color);
    seaU.nightK.value = k;
    puffMat.color.copy(_lc.set('#fff8f2')).lerp(_lc.set('#3a3f66'), k);
    puffMat.emissive.copy(_lc.set('#ffe9e0')).lerp(_lc.set('#1a1c38'), k);
    // 环境反射：昼夜两张，过渡时先压暗再换，避免跳
    if (envDay) { scene.environment = k < 0.5 ? envDay.texture : envNight.texture; scene.environmentIntensity = k < 0.5 ? 0.15 + (ENV_DAY - 0.15) * (1 - 2 * k) : 0.15 + (k - 0.5) * 1.3; }
    glowMat.opacity = 0.9 * k;
    poolMat.opacity = 0.5 * k;
    glowMat.visible = poolMat.visible = k > 0.01;
    M.lamp.emissiveIntensity = 0.15 + 2.6 * k;
    const fk = (SEASON[season] || SEASON.spring)[0], fly = k > 0.5 && fk !== 'snow';
    petalMat.color.copy(dayPetal).lerp(fk === 'snow' ? dayPetal : nightPetal, k);
    if (petalMat.map !== flake(fly ? 'fly' : fk)) { petalMat.map = flake(fly ? 'fly' : fk); petalMat.needsUpdate = true; }
    petalMat.blending = fly ? T.AdditiveBlending : T.NormalBlending;
    petalU.uTumble.value = fly || fk === 'snow' ? 0 : 1;
    G_U.uRim.value.setRGB(lerpN(0.2, 0.07, k), lerpN(0.17, 0.09, k), lerpN(0.15, 0.17, k));
    G_U.uGlowK.value = lerpN(1, 0.75, k);
    // 调色与曝光（高档在后期里做，低档只用渲染器曝光）
    grade.exposure = lerpN(D.exp, N.exp, k);
    grade.sat = lerpN(D.sat, N.sat, k);
    grade.warm.copy(D.warm).lerp(N.warm, k);
    grade.teal.copy(D.teal).lerp(N.teal, k);
    grade.bloom = lerpN(0.2, 0.75, k);
    grade.thresh = lerpN(1.6, 0.85, k);
    renderer.toneMappingExposure = grade.exposure;
    blobMat.opacity = (quality === 'high' ? 0.38 : 0.5) * lerpN(1, 0.7, k);
    silU.uK.value = 0.58 * lerpN(1, 0, k);
  }
  function seasonParticles() {
    const [fk, col, size] = SEASON[season] || SEASON.spring;
    petalMat.map = flake(fk);
    petalMat.size = size;
    petalU.uTumble.value = fk === 'snow' ? 0 : 1;
    petalMat.needsUpdate = true;
    dayPetal.set(col);
    for (let i = 0; i < PN; i++) petalPos.set([bounds.x0 + Math.random() * (bounds.x1 - bounds.x0), Math.random() * 10, bounds.z0 + Math.random() * (bounds.z1 - bounds.z0)], i * 3);
    petalGeo.attributes.position.needsUpdate = true;
  }

  // ---------- 每帧：人物 ----------
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const TALK = [1, 2, 1, 0, 2, 1, 0, 1, 2, 0];
  // Greeting in passing, per kind: [body pitch, knee dip, head nod]. Maids dip in a curtsy, eunuchs bow from the waist,
  // everyone else nods. Guards are left out: a patrol does not stop for anyone.
  const GREET = { maid: [0.07, 0.045, 0.3], eunuch: [0.2, 0.012, 0.22], lady: [0.02, 0, 0.18], other: [0.03, 0, 0.24] };
  const SMILERS = new Set(['maid', 'lady', 'elder', 'west_girl', 'west_lady']); // kinds that sometimes smile when they notice the player
  function faceFrame(e, now) {
    let eyes = 0, mouth = 0;
    if (e.blinkEnd) { if (now > e.blinkEnd) e.blinkEnd = 0; else eyes = 1; }
    else if (now > e.blinkAt) { e.blinkEnd = now + 130; e.blinkAt = now + 2200 + Math.random() * 3200; eyes = 1; }
    const talking = now < e.talkUntil;
    if (talking) mouth = TALK[Math.floor((now - e.talkT0) / 95) % TALK.length];
    const em = e.emo && now < e.emo.until ? EMO[e.emo.icon] : null;
    const md = em ? null : moodFrame(e, now);
    if (md) { if (!(eyes === 1 && md[0] === 0)) eyes = md[0]; if (!talking) mouth = md[1]; }
    if (em) { if (!(eyes === 1 && em.eyes === 0)) eyes = em.eyes; if (!talking) mouth = em.mouth; }
    if (e.eyeOver) { if (now < e.eyeOver.until) eyes = e.eyeOver.v; else e.eyeOver = null; }
    if (e.happy) { eyes = 2; mouth = 2; }
    if (e.ko) { eyes = 3; mouth = 3; }
    e.U.uFace.value.set(eyes, mouth);
  }
  function spring2(p, v, tx, tz, k, c, dt) {
    v[0] += ((tx - p[0]) * k - v[0] * c) * dt; v[1] += ((tz - p[1]) * k - v[1] * c) * dt;
    p[0] += v[0] * dt; p[1] += v[1] * dt;
  }
  const _tt = new T.Vector3();
  // Ambient walkers keep a little personal space instead of walking through people: someone up to 1.4 ahead or
  // beside them makes them veer to the side away from that person, someone pressed closer than 0.6 also pushes
  // them straight apart. The path still pulls them back once past. A step off the walkable grid is not taken.
  function sidestep(e, ux, uz, dt) {
    let ax = 0, az = 0;
    for (const o of ents.values()) {
      if (o === e || o.hidden || o.inBattle) continue;
      const ox = e.x - o.x, oz = e.z - o.z, d = Math.hypot(ox, oz);
      if (d > 1.4 || d < 1e-4 || ox * ux + oz * uz > 0.15) continue; // out of reach, or already behind
      const s = ox * -uz + oz * ux >= 0 ? 1 : -1, w = (1.4 - d) / 1.4;
      ax += -uz * s * w; az += ux * s * w;
      if (d < 0.6) { ax += (ox / d) * (0.6 - d) * 2; az += (oz / d) * (0.6 - d) * 2; }
    }
    if (!ax && !az) return;
    const k = 1.1 * e.speed * dt, nx = e.x + ax * k, nz = e.z + az * k;
    if (free(ciOf(nx), cjOf(nz))) { e.x = nx; e.z = nz; }
  }
  function stepEnt(e, dt, now) {
    const talking = !!(lookAt && lookAt.close && mode === 'world');
    if (e.path.length) {
      const [tx, tz] = e.path[0];
      const dx = tx - e.x, dz = tz - e.z, d = Math.hypot(dx, dz), sp = e.speed * dt;
      if (d > 0.001) e.want = Math.atan2(dx, dz);
      if (d <= sp) { e.x = tx; e.z = tz; e.path.shift(); } else { e.x += (dx / d) * sp; e.z += (dz / d) * sp; }
      e.moving = true;
      if ((e.route || e.wander) && !e.inBattle && d > 0.001) sidestep(e, dx / d, dz / d, dt);
      if (!e.path.length) { e.moving = false; if (e.route) e.idleAt = now + e.route.wait[0] + Math.random() * e.route.wait[1]; const r = e.done; e.done = null; r && r(true); }
    } else {
      e.moving = false;
      if (e.wander && now > e.idleAt) {
        e.idleAt = now + 2500 + Math.random() * 4000;
        const a = Math.random() * Math.PI * 2, r = Math.random() * e.wander.r;
        go(e, e.wander.x + Math.cos(a) * r, e.wander.z + Math.sin(a) * r);
      } else if (e.route && (now > e.idleAt || (talking && now > (e.shoo || 0) && Math.hypot(e.x - lookAt.x, e.z - lookAt.z) < 2.2))) {
        // a walker idling inside a conversation's shot moves on to its next stop at once
        e.shoo = now + 700;
        const p = e.route.pts[e.route.i++ % e.route.pts.length];
        e.idleAt = now + 900; // 走不到就过一会儿换下一站
        go(e, p[0], p[1]);
      }
    }
    // Ambient walkers (route or wander) greet the player in passing: stop, turn to her, then bow; once every 25-35 s each.
    // Not while she is in a conversation: they would stop right in the shot.
    if ((e.route || e.wander) && !talking && !e.inBattle && e.kind !== 'guard' && e.kind !== 'ghost' && now > (e.greetNext || 0)) {
      const me = ents.get('me');
      if (me && !me.hidden && me !== e) {
        const dx = me.x - e.x, dz = me.z - e.z;
        if (dx * dx + dz * dz < 2.6) {
          e.greetNext = now + 25000 + Math.random() * 10000;
          if (e.path.length) { e.path = []; e.moving = false; if (e.done) { const r = e.done; e.done = null; r(false); } }
          e.idleAt = Math.max(e.idleAt, now + 2400);
          e.want = Math.atan2(dx, dz);
          e.peekUntil = 0;
          e.greetT0 = now + 280; // bow once roughly turned
        }
      }
    }
    let da = e.want - e.face;
    da = Math.atan2(Math.sin(da), Math.cos(da));
    e.face += da * Math.min(1, dt * 10);
    // 闲着的 NPC 隔一会儿左右张望一下
    if (!e.inBattle && e.id !== 'me' && e.kind !== 'ghost' && e.kind !== 'dummy' && !e.moving) {
      if (!e.peekAt) e.peekAt = now + 3000 + Math.random() * 5000;
      if (now > e.peekAt) { e.peekUntil = now + 1300; e.peekDir = (Math.random() < 0.5 ? -1 : 1) * (0.35 + Math.random() * 0.3); e.peekAt = now + 4500 + Math.random() * 5000; }
    }
    const pk = now < (e.peekUntil || 0) && !e.moving ? e.peekDir : 0;
    e.peek = (e.peek || 0) + (pk - (e.peek || 0)) * Math.min(1, dt * 4);
    e.lean = (e.lean || 0) + ((e.moving ? 0.1 : 0) - (e.lean || 0)) * Math.min(1, dt * 10);
    e.snkK = motionOff() ? e.snk || 0 : (e.snkK || 0) + ((e.moving ? 0 : e.snk || 0) - (e.snkK || 0)) * Math.min(1, dt * 6);
    const gy = e.inBattle ? 0 : groundY(e.x, e.z);
    e.gy = e.gy == null || Math.abs(gy - e.gy) > 1.5 ? gy : e.gy + (gy - e.gy) * Math.min(1, dt * 14); // 上下台阶平滑一点
    e.root.position.set(e.x, e.gy + e.y, e.z);
    e.root.rotation.y = e.face + e.peek;
    faceFrame(e, now);
    // 世界速度换到人物自己的坐标里（衣摆、流苏往反方向甩）
    const ivd = 1 / Math.max(dt, 1e-3), vwx = (e.x - e.px) * ivd, vwz = (e.z - e.pz) * ivd;
    e.px = e.x; e.pz = e.z;
    const th = e.root.rotation.y, cth = Math.cos(th), sth = Math.sin(th);
    const lvx = clamp(vwx * cth - vwz * sth, -6, 6), lvz = clamp(vwx * sth + vwz * cth, -6, 6);
    e.walkK += ((e.moving ? 1 : 0) - e.walkK) * Math.min(1, dt * 7);
    if (e.moving) e.walkPh += dt * (6.5 + e.speed * 1.4);
    const U = e.U, t = now / 1000 + e.seed, b = e.body, still = motionOff();
    // greeting bow: 0 -> 1 -> 0 over 1.15 s, holding a moment at the bottom
    const gk = e.greetT0 ? (now - e.greetT0) / 1150 : -1;
    if (gk >= 1) e.greetT0 = 0;
    const bw = gk > 0 && gk < 1 && !still ? Math.pow(Math.sin(Math.PI * gk), 0.6) : 0, GB = GREET[e.kind] || GREET.other;
    const wk = still ? 0 : e.walkK, sw = Math.sin(e.walkPh), br = still ? 0 : Math.sin(t * 2.2);
    // 手臂：站姿 + 走路摆臂 + 呼吸；出招、挨打、胜利时由 armOver 接管
    const P = e.pose, ps = e.K.pose, amp = ps === 'fold' ? 0.09 : ps === 'back' ? 0.06 : 0.4;
    let a0 = P[0] - sw * amp * wk + br * 0.012, r0 = P[1], a1 = P[2] + sw * amp * wk + br * 0.012, r1 = P[3];
    if (ps === 'spear') a1 = P[2] + br * 0.01;
    if (e.kind === 'ghost') { a0 = 0.3 + Math.sin(t * 2.6) * (still ? 0 : 0.3); a1 = 0.3 - Math.sin(t * 2.6) * (still ? 0 : 0.3); r0 = r1 = 0.25; }
    if (wk > 0.05 && e.armOver && e.armOver.a === e.gestA) e.armOver.k *= Math.max(0, 1 - dt * 6); // a talking gesture gives way to the walk
    if (e.armOver && e.armOver.k > 0.001) { const o = e.armOver.a, k = e.armOver.k; a0 += (o[0] - a0) * k; r0 += (o[1] - r0) * k; a1 += (o[2] - a1) * k; r1 += (o[3] - r1) * k; }
    U.uArm.value.set(a0, r0, a1, r1);
    U.uFeet.value.set(sw * 0.055 * wk, -sw * 0.055 * wk);
    // 衣摆：弹簧追目标（走路时往后飘、随步左右轻摆、微微张开）
    if (still) { e.hemP[0] = e.hemP[1] = 0; e.hemV[0] = e.hemV[1] = 0; }
    else spring2(e.hemP, e.hemV, -lvx * 0.01 + Math.cos(e.walkPh) * 0.012 * wk, -lvz * 0.011, 80, 11, dt);
    U.uHem.value.set(e.hemP[0], e.hemP[1], 0.035 * wk + 0.005 * br);
    // 流苏、辫子：欠阻尼弹簧，跟着速度、身子的晃动甩
    if (still) { e.tasP.set(0, 0, 0); e.tasV.set(0, 0, 0); }
    else {
      _tt.set(-lvx * 0.016 - b.rotation.z * 0.3, 0, -lvz * 0.02 - e.lean * 0.15 - (e.headPivot.rotation.x || 0) * 0.08);
      e.tasV.addScaledVector(_tt.sub(e.tasP).multiplyScalar(55).addScaledVector(e.tasV, -4.5), dt);
      e.tasP.addScaledVector(e.tasV, dt);
    }
    U.uTas.value.copy(e.tasP);
    // 身体：走路颠、晃、前倾；站着呼吸。对决动作（anim）进行时不碰
    if (e.kind === 'ghost') {
      b.position.y = 0.15 + (still ? 0 : Math.sin(t * 2.2) * 0.08); if (!e.anim && !e.ko) b.rotation.z = still ? 0 : Math.sin(t * 1.3) * 0.08;
      if (e.wisp) {
        e.wisp.rotation.y = still ? 0 : t * 1.3; e.wisp.position.y = b.position.y - 0.15; e.wisp.visible = !e.ko;
        e.wisp.children.forEach((sp, i) => { sp.scale.setScalar((0.09 + i * 0.015) * (still ? 1 : 0.82 + 0.3 * Math.sin(t * 7 + i * 2.1) * Math.sin(t * 3.1 + i))); sp.position.y = sp.userData.y0 + (still ? 0 : 0.05 * Math.sin(t * 2.4 + i * 1.7)); });
      }
    }
    else if (!e.anim && !e.ko && e.glb) { b.position.y = 0; b.rotation.z = 0; b.rotation.x = e.lean * 0.6; b.scale.set(1, 1, 1); }
    else if (!e.anim && !e.ko) {
      if (wk > 0.02) {
        b.position.y = Math.abs(sw) * 0.045 * wk;
        b.rotation.z = sw * 0.045 * wk;
        b.rotation.x = e.lean;
        b.rotation.y = sw * 0.07 * wk; // hips turn with each step; the head turns back below so the gaze stays put
        b.scale.set(1, 1 + Math.sin(e.walkPh * 2) * 0.018 * wk, 1);
      } else {
        b.position.y = 0;
        const sk = e.snkK || 0, ak = Math.abs(sk); // sneaking: out to one side (+1 her right), forward, knees bent
        b.rotation.z = (still || e.kind === 'dummy' ? 0 : Math.sin(t * 0.8) * 0.012) + sk * 0.17;
        const sweep = e.K.carry === 'broom' && !still && !bw; // sweeping: the body turns side to side and leans in a little
        b.rotation.y = sweep ? Math.sin(t * 2.6) * 0.22 : 0;
        b.rotation.x = e.lean + bw * GB[0] + (sweep ? 0.07 : 0) + ak * 0.13;
        const dip = bw * GB[1] + ak * 0.07; // knees bend: shorter and a touch wider, feet stay on the ground
        b.scale.set(1 + dip * 0.4, e.kind === 'dummy' ? 1 : 1 + br * 0.01 - dip, 1 + dip * 0.4);
      }
    }
    if (e.id === 'me' && e.moving && !still) { // 自己走路时脚下扬一点点尘
      const stp = Math.floor(e.walkPh / Math.PI);
      if (stp !== e.stepN) {
        e.stepN = stp;
        spark(e.x - Math.sin(e.face) * 0.12, e.gy + 0.03, e.z - Math.cos(e.face) * 0.12, { n: 2, col: '#e9dcc2', spread: 0.18, rise: 0.04, dur: 420 });
        // footstep: platform shoes knock on stone, cloth soles scuff, snow crunches (n: +1 platform shoe, +2 snow, +4 left foot)
        if (opts.onSound && mode === 'world') opts.onSound('step', 1, 0, (e.K.shoe === 'pot' ? 1 : 0) + (season === 'winter' || mapId === 'lenggong' ? 2 : 0) + (stp & 1 ? 4 : 0));
      }
    }
    // People standing about notice each other: an NPC's head turns to follow the player when she comes close, and the
    // player, standing still, looks at the nearest person beside her (a blink as the head turns, sometimes a smile); after
    // a few seconds of nothing happening they look away for a while. Staged conversations, the title shot and fights are left alone.
    let lkOn = false;
    if (!e.inBattle && !talking && !shot && !still && !e.moving && !e.anim && !e.ko && mode === 'world' && e.kind !== 'ghost' && e.kind !== 'dummy') {
      let lt = null;
      if (e.id !== 'me') { const pl = ents.get('me'); if (pl && !pl.hidden) lt = pl; }
      else {
        let bd = 2.6 * 2.6;
        for (const o of ents.values()) {
          if (o === e || o.hidden || o.kind === 'dummy' || !o.root.visible) continue;
          const d2 = (o.x - e.x) ** 2 + (o.z - e.z) ** 2;
          if (d2 < bd) { bd = d2; lt = o; }
        }
      }
      if (lt) {
        const dx = lt.x - e.x, dz = lt.z - e.z;
        let rel = Math.atan2(dx, dz) - (e.face + e.peek);
        rel = Math.atan2(Math.sin(rel), Math.cos(rel));
        lkOn = dx * dx + dz * dz < 3.2 * 3.2 && Math.abs(rel) < (e.id === 'me' ? 1.7 : 2.0) && now > (e.lookCool || 0);
        if (lkOn) {
          e.lookRel = Math.max(-1.05, Math.min(1.05, rel));
          e.peekUntil = 0;
          if (!e.lookT0 || e.lookAt !== lt.id) {
            e.lookT0 = now; e.lookAt = lt.id;
            if (!e.blinkEnd) e.blinkEnd = now + 130;
            if (SMILERS.has(e.kind) && Math.random() < 0.45) e.eyeOver = { v: 2, until: now + 900 };
          } else if (now - e.lookT0 > 4000 + e.seed * 300 && !lt.moving) { e.lookCool = now + 2500 + Math.random() * 2500; e.lookT0 = 0; lkOn = false; }
        }
      }
    }
    if (!lkOn) e.lookT0 = 0;
    e.lookK = (e.lookK || 0) + ((lkOn ? 1 : 0) - (e.lookK || 0)) * Math.min(1, dt * 5);
    // 头：呼吸、说话点头、表情（歪头、低头、摇头）
    let hx = br * 0.014 + bw * GB[2], hy = e.anim || e.ko || e.kind === 'ghost' ? 0 : -b.rotation.y * 0.75, hz = 0;
    if (now < e.talkUntil && !still) { const k = (now - e.talkT0) / 1000; hx += 0.03 + Math.sin(k * 9) * 0.045; hz += Math.sin(k * 4.3) * 0.03; }
    if (e.lookK > 0.002) hy += (e.lookRel || 0) * e.lookK;
    const em = e.emo && now < e.emo.until ? EMO[e.emo.icon] : null;
    if (em && !still) {
      const k = Math.min(1, (now - e.emo.t0) / 220) * Math.min(1, (e.emo.until - now) / 300);
      if (em.tilt) hz += 0.3 * k;
      if (em.droop) hx += 0.24 * em.droop * k;
      if (em.sway) hz += Math.sin(t * 6) * 0.12 * k;
      if (em.shake) hy += Math.sin(t * 28) * 0.07 * k;
    }
    if (e.mood && !em && !still && !e.ko) {
      const M = e.mood.M, k = Math.min(1, (now - e.mood.t0) / 300);
      hx += (0.24 * (M.droop || 0) - (M.up || 0)) * k; hz += (M.tilt || 0) * e.mood.side * k;
    }
    // listening while someone else speaks: an attentive tilt, a reaction face, and a nod now and then (sometimes two)
    if (e.listen && !em && !still && !e.ko && !e.moving && now >= e.talkUntil) {
      const L = e.listen, k = Math.min(1, (now - L.t0) / 400), sp = get(L.at);
      hz += 0.06 * L.side * k;
      if (L.mood && !e.mood) hx += 0.24 * (L.mood.M.droop || 0) * k;
      if (now > L.nodAt && sp && now < sp.talkUntil + 900) { L.nodT0 = now; L.nodN = Math.random() < 0.35 ? 2 : 1; L.nodAt = now + 1700 + Math.random() * 2300; }
      const p = (now - L.nodT0) / (360 * L.nodN);
      if (p >= 0 && p < 1) hx += 0.17 * Math.abs(Math.sin(Math.PI * L.nodN * p));
    }
    if (e.ko) { hx = -0.25; hy = 0; hz = 0; }
    const hp = e.headPivot.rotation, hk = Math.min(1, dt * 12);
    hp.x += (hx - hp.x) * hk; hp.y += (hy - hp.y) * hk; hp.z += (hz - hp.z) * hk;
    if (e.glb) glbStep(e, dt, now, wk, still);
  }
  // 名牌、说话气泡、表情泡跟着人走。先算每个人头顶在屏幕上的位置（tagPre），再按「自己 → 正说话的 → 头上有任务标记的 → 离镜头近的」
  // 依次摆（placeTag）：名牌压在匾额上就往上让；和前面已经摆好的名牌叠在一起就淡下去（人挤在一起时只留看得清的）
  const tagQ = [], tagRects = [];
  // HUD panels (the heroine's card, the quest box; selector from the UI layer): name tags and place names under a panel
  // fade out so they never print through its text, and when someone actually stands behind a panel it turns see-through
  // (.w-shy, a thinner backing in the style sheet) so the figure shows while the panel's text keeps reading
  let shySel = '', shyN = 0;
  const hudRects = [];
  function hudScan() {
    hudRects.length = 0;
    const els = shySel ? document.querySelectorAll(shySel) : [];
    if (!els.length) return;
    const lr = labels.getBoundingClientRect();
    for (const el of els) {
      let hit = false;
      const r = el.getBoundingClientRect();
      if (mode === 'world' && r.width) {
        const x0 = r.left - lr.left, y0 = r.top - lr.top, x1 = x0 + r.width, y1 = y0 + r.height;
        hudRects.push(x0, y0, x1, y1);
        for (const e of ents.values()) {
          if (e.hidden || !e.svis || !e.root.visible || e.kind === 'dummy') continue;
          if (e.sx > x0 - 6 && e.sx < x1 + 6 && e.sy + 50 > y0 && e.sy < y1) { hit = true; break; } // head and shoulders, just under the tag point
        }
      }
      if (el._shy !== hit) { el.classList.toggle('w-shy', hit); el._shy = hit; }
    }
  }
  function tagPre(e, show) {
    if (!show || e.hidden || !e.root.visible) {
      e.tag.style.display = 'none';
      if (e.bubble) e.bubble.style.display = 'none';
      if (e.emoEl) e.emoEl.style.display = 'none';
      return;
    }
    tmp.set(e.root.position.x, e.root.position.y + (e.top + 0.05 + e.body.position.y) * e.s, e.root.position.z);
    e.sd = camera.position.distanceToSquared(tmp);
    project(tmp, scr);
    e.sx = scr.x; e.sy = scr.y;
    e.svis = scr.vis && scr.x > -40 && scr.x < W + 40 && scr.y > -40 && scr.y < H + 40;
    e.sp = e.id === 'me' ? 0 : e.bubble && e.bubble.classList.contains('on') ? 1 : e.mark.classList.contains('on') ? 2 : 3;
    tagQ.push(e);
  }
  function placeTag(e, now, declutter) {
    const vis = e.svis, sx = e.sx;
    // A tag that would hang off the side of the screen slides inward, over its person (in a fight too: the reverse-angle
    // shot cuts the one in front at the edge); a person who is off the side altogether shows none (no floating tag
    // without a body). While a scene is framed (the talk camera or a scripted shot) only the people in it keep their
    // tags: those of far-off passers-by fade out.
    const hw0 = vis ? (e.tagW || (e.tagW = e.tag.offsetWidth) || 44) / 2 : 22;
    let tx = vis ? Math.min(Math.max(sx, hw0 + 4), Math.max(hw0 + 4, W - hw0 - 4)) : sx; // the tag's x
    const offSide = vis && (e.sx < 2 || e.sx > W - 2);
    const far = vis && mode === 'world' && e.id !== 'me' && lookAt && lookAt.close && Math.hypot(e.x - lookAt.x, e.z - lookAt.z) > 6.5;
    e.tag.style.display = vis ? '' : 'none';
    const hw = vis ? (e.tagW || (e.tagW = e.tag.offsetWidth) || 44) / 2 : 22, th = e.mark.classList.contains('on') ? 42 : 19;
    // 名牌压在匾额上（坐在殿门前的皇上、太后）：往上让到匾的上沿，匾上的字和人脸都露着
    let lift = 0;
    if (vis && plaqueRects.length) {
      let y = e.sy;
      for (let pass = 0; pass < 3; pass++) {
        let moved = false;
        for (let i = 0; i < plaqueRects.length; i += 4) {
          // only a tag that really sits on the board (over much of its height) steps up: one grazing its edge stays over its person
          const ox = Math.min(tx + hw, plaqueRects[i + 2]) - Math.max(tx - hw, plaqueRects[i]), oy = Math.min(y, plaqueRects[i + 3]) - Math.max(y - th, plaqueRects[i + 1]);
          if (ox > 10 && oy > Math.max(8, 0.4 * (plaqueRects[i + 3] - plaqueRects[i + 1]))) { y = plaqueRects[i + 1]; moved = true; }
        }
        if (!moved) break;
      }
      lift = e.sy - y;
    }
    // In the world a tag that would cover one already placed slides sideways a little, still over its person's head, or
    // else steps up just above the other by at most one tag height, so a crowded scene keeps everyone's name next to
    // them; one that cannot get clear that way fades as before.
    if (vis && mode === 'world' && declutter && tagRects.length) {
      const hit = (x, y) => { for (let i = 0; i < tagRects.length; i += 4) if (x + hw - 3 > tagRects[i] && x - hw + 3 < tagRects[i + 2] && y - 3 > tagRects[i + 1] && y - th + 3 < tagRects[i + 3]) return i; return -1; };
      const y0 = e.sy - lift;
      if (hit(tx, y0) >= 0) {
        let done = false;
        for (let d = 6; d <= Math.min(40, hw * 0.8) && !done; d += 6) for (const sg of [1, -1]) {
          const x = tx + sg * d;
          if (x - hw >= 2 && x + hw <= W - 2 && hit(x, y0) < 0) { tx = x; done = true; break; }
        }
        if (!done) { const i = hit(tx, y0), y = tagRects[i + 1] - 4; if (y0 - y <= th + 6 && hit(tx, y) < 0) lift = e.sy - y; }
      }
    }
    // 对决台上名牌（带血条）挨得太近时不淡掉，往上错开一层；近的人先占位，远的往上让
    if (vis && mode === 'battle') {
      const bh = e.tagH || (e.tagH = e.tag.offsetHeight) || 30;
      let y = e.sy - lift;
      for (let pass = 0; pass < 4; pass++) {
        let moved = false;
        for (let i = 0; i < tagRects.length; i += 4) {
          if (tx + hw - 2 > tagRects[i] && tx - hw + 2 < tagRects[i + 2] && y > tagRects[i + 1] && y - bh < tagRects[i + 3]) { y = tagRects[i + 1] - 1; moved = true; }
        }
        if (!moved) break;
      }
      lift = e.sy - y;
      tagRects.push(tx - hw, y - bh, tx + hw, y);
    }
    const k = e.liftT ? Math.min(1, (now - e.liftT) / 110) : 1; // 挪动、淡入淡出都有个缓动，不跳
    e.lift = e.lift == null ? lift : e.lift + (lift - e.lift) * k;
    if (mode === 'world') { const dx = tx - sx; e.tagDx = e.tagDx == null ? dx : e.tagDx + (dx - e.tagDx) * k; tx = sx + e.tagDx; } // the sideways slide eases too
    e.liftT = now;
    const ty = e.sy - e.lift;
    let over = false, underHud = false;
    if (vis) {
      e.tag.style.transform = `translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px) translate(-50%, -100%)`;
      if (declutter) {
        const x0 = tx - hw + 3, x1 = tx + hw - 3, y0 = ty - th + 3, y1 = ty - 3;
        for (let i = 0; i < hudRects.length && !underHud; i += 4) underHud = x1 > hudRects[i] && x0 < hudRects[i + 2] && y1 > hudRects[i + 1] && y0 < hudRects[i + 3];
        over = underHud;
        for (let i = 0; i < tagRects.length && !over; i += 4) over = x1 > tagRects[i] && x0 < tagRects[i + 2] && y1 > tagRects[i + 1] && y0 < tagRects[i + 3];
        if (!over) tagRects.push(x0, y0, x1, y1);
      }
    }
    // 战斗里不淡（.ko 的半透明归样式表管）
    const ta = underHud || offSide || far ? 0 : over ? 0.1 : 1;
    e.tagA = e.tagA == null ? ta : e.tagA + (ta - e.tagA) * k;
    const op = e.tagA > 0.99 ? '' : e.tagA.toFixed(2);
    if (e.tagOp !== op) { e.tag.style.opacity = op; e.tagOp = op; }
    const bubOn = e.bubble && e.bubble.classList.contains('on');
    if (e.bubble) {
      e.bubble.style.display = vis ? '' : 'none';
      // keep the whole bubble on screen: someone at the edge of a phone screen speaks with the bubble slid inward
      const hb = (e.bubW || 0) / 2, bx = hb ? clamp(sx, hb + 6, W - hb - 6) : sx;
      if (vis) {
        e.bubble.style.transform = `translate(${bx.toFixed(1)}px, ${(ty - 26).toFixed(1)}px) translate(-50%, -100%)`;
        // the tail keeps pointing at the speaker when the bubble is slid inward
        const tl = (hb ? clamp(sx - bx, -hb + 14, hb - 14) : 0).toFixed(0);
        if (e.bubTail !== tl) { e.bubTail = tl; e.bubble.style.setProperty('--tail', `${tl}px`); }
      }
    }
    if (e.emoEl) {
      const em = e.emo;
      if (vis && em && now < em.until) {
        const q = (now - em.t0) / em.dur, pop = q < 0.16 ? 0.35 + 0.65 * ease.back(q / 0.16) : 1, fade = Math.min(1, (1 - q) / 0.18);
        const y = ty - (bubOn ? 78 : 30) - Math.sin(Math.min(1, q * 2.5) * Math.PI) * 6;
        e.emoEl.style.display = 'flex';
        e.emoEl.style.opacity = fade.toFixed(3);
        e.emoEl.style.transform = `translate(${sx.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%) scale(${pop.toFixed(3)})`;
      } else e.emoEl.style.display = 'none';
    }
  }
  // 匾额（scenery 的 plaque：512×176 画布字的平面）：每帧算出屏幕上的框，名牌碰上了就往上让
  let plaques = [];
  const plaqueRects = [], _pq = new T.Vector3(), _ps = { x: 0, y: 0, vis: false };
  function findPlaques(root) {
    plaques = [];
    root.traverse(o => {
      const im = o.isMesh && o.geometry && o.geometry.type === 'PlaneGeometry' && o.material && o.material.map && o.material.map.image;
      if (im && im.width === 512 && im.height === 176) plaques.push(o);
    });
  }
  function plaqueRect(m) {
    for (let o = m; o; o = o.parent) if (!o.visible) return;
    const g = m.geometry.parameters, hw = g.width / 2, hh = g.height / 2;
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (let i = 0; i < 4; i++) {
      _pq.set(i & 1 ? hw : -hw, i & 2 ? hh : -hh, 0).applyMatrix4(m.matrixWorld);
      project(_pq, _ps);
      if (!_ps.vis) return;
      x0 = Math.min(x0, _ps.x); x1 = Math.max(x1, _ps.x); y0 = Math.min(y0, _ps.y); y1 = Math.max(y1, _ps.y);
    }
    if (x1 < 0 || x0 > W || y1 < 0 || y0 > H || x1 - x0 < 14) return; // 远景里的小匾不用让
    plaqueRects.push(x0 - 3, y0 - 3, x1 + 3, y1 + 3);
  }
  let placeTags = [], curPlaces = PLACES;
  function setPlaces(places) {
    for (const p of placeTags) p.d.remove();
    curPlaces = places || {};
    placeTags = Object.entries(curPlaces).filter(([, p]) => p && !p.hide && p.n).map(([, p]) => {
      const d = document.createElement('div');
      d.className = 'w-place';
      d.textContent = p.n;
      labels.append(d);
      return { d, v: new T.Vector3(p.x, p.y ?? 2, p.z), g: new T.Vector3(p.x, 0, p.z) };
    });
  }

  // ---------- 换图 ----------
  let mb = null, mapId = null, loadSeq = 0, sceneryMod, sceneryMod2, prefetch2 = 0, sceneStates = {}; // sceneStates：sceneState 设过的布景状态，换档重建布景后补回
  // scenery 没有或出错时的占位：石板广场、汉白玉台沿、四周矮墙
  function flatMap(id) {
    const m = MAPS[id];
    const [x0, x1, z0, z1] = m ? m.bounds : [-15, 15, -12, 12];
    const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const root = new T.Group();
    const cv = document.createElement('canvas');
    cv.width = cv.height = 256;
    const g = cv.getContext('2d');
    g.fillStyle = '#7e786f'; g.fillRect(0, 0, 256, 256);
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
      const v = 160 + Math.random() * 30, off = (j % 2) * 32;
      g.fillStyle = `rgb(${v + 12},${v + 6},${v - 6})`;
      g.fillRect(((i * 64 + off) % 256) + 2, j * 64 + 2, 60, 60);
      if (i === 3 && off) g.fillRect(2 - 32 + 0, j * 64 + 2, 28, 60);
    }
    const tex = new T.CanvasTexture(cv);
    tex.colorSpace = T.SRGBColorSpace;
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.repeat.set(w / 2.5, d / 2.5);
    tex.anisotropy = 8;
    const ground = new T.Mesh(new T.PlaneGeometry(w, d).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ map: tex, roughness: 0.86 }));
    ground.position.set(cx, 0, cz);
    ground.receiveShadow = true;
    const st = [], wl = [], tl = [];
    part(st, BOX, '#ece6da', cx, -0.3, cz, w + 0.8, 0.6, d + 0.8);
    part(st, BOX, '#8c8276', cx, -2.2, cz, w - 1, 3.2, d - 1);
    for (const [x, z, sx, sz] of [[cx, z0 + 0.15, w, 0.3], [cx, z1 - 0.15, w, 0.3], [x0 + 0.15, cz, 0.3, d], [x1 - 0.15, cz, 0.3, d]]) {
      part(wl, BOX, '#b3402f', x, 0.45, z, sx, 0.9, sz);
      part(tl, BOX, '#e0a526', x, 0.95, z, sx + 0.16, 0.12, sz + 0.16);
    }
    root.add(ground, meshOf(st, M.stone, false), meshOf(wl, M.matte), meshOf(tl, M.glaze));
    const label = m ? m.n : id;
    return {
      id, root, bounds: { x0, x1, z0, z1 }, flat: label,
      blocked: (x, z) => x < x0 + 0.7 || x > x1 - 0.7 || z < z0 + 0.7 || z > z1 - 0.7,
      fadeables: [], water: [], lanterns: [], update() {}, setNight() {}, setState() {},
      dispose() { root.traverse(o => { if (o.geometry && o.geometry !== BOX) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); if (!Object.values(M).includes(o.material)) o.material.dispose(); } }); root.removeFromParent(); },
    };
  }
  async function loadMap(id, o = {}) {
    if (!MAPS[id]) id = 'hougong';
    const seq = ++loadSeq;
    if (sceneryMod === undefined) sceneryMod = await import('./scenery.js').catch(err => { console.warn('scenery.js 加载失败，用平地占位', err); return null; });
    // 第二个布景模块（圆明园）：只有主模块不认得的图才去加载它，首屏不用等这 200 KB；
    // 首张图搭好后再趁空闲悄悄预取（见下面 prefetch2），到第五章时就不用再等
    const inMain = !!(sceneryMod && (sceneryMod.SCENERY_MAPS || []).includes(id));
    if (!inMain && sceneryMod2 === undefined) sceneryMod2 = await import('./scenery2.js').catch(() => null);
    const night = o.night ?? nightK > 0.5;
    const smod = !inMain && sceneryMod2 && sceneryMod2.buildMap && (sceneryMod2.SCENERY_MAPS || []).includes(id) ? sceneryMod2 : sceneryMod;
    let nb = null;
    if (smod && smod.buildMap) {
      try { nb = await smod.buildMap(T, id, { quality, night, reduceMotion: motionOff() }); } catch (err) { console.warn('[scenery] buildMap 出错，用平地占位', id, err); nb = null; }
    }
    if (seq !== loadSeq) { if (nb && nb.dispose) try { nb.dispose(); } catch { /* 已经换别的图了 */ } return; }
    if (!nb || !nb.root) nb = flatMap(id);
    if (sceneryMod2 === undefined && !prefetch2) prefetch2 = setTimeout(() => { if (sceneryMod2 === undefined) import('./scenery2.js').then(m => { if (sceneryMod2 === undefined) sceneryMod2 = m; }, () => {}); }, 6000);
    // 拆旧图、清掉除自己以外的人（keep：只是换档重建布景，人和镜头都不动）
    if (mb) { try { if (mb.dispose) mb.dispose(); } catch (err) { console.warn(err); } if (mb.root && mb.root.parent) mb.root.parent.remove(mb.root); }
    if (!o.keep) { for (const [k, e] of ents) if (k !== 'me') { killEnt(e); ents.delete(k); } sceneStates = {}; }
    while (fxRoot.children.length) fxRoot.remove(fxRoot.children[0]);
    mb = nb; mapId = id;
    koi.setMap(null); koiSet = false;
    mapRoot.add(mb.root);
    findPlaques(mb.root);
    let b = mb.bounds;
    if (Array.isArray(b)) b = { x0: b[0], x1: b[1], z0: b[2], z1: b[3] };
    if (!b) { const mm = MAPS[id].bounds; b = { x0: mm[0], x1: mm[1], z0: mm[2], z1: mm[3] }; }
    const hf = typeof mb.heightAt === 'function' ? mb.heightAt : typeof mb.height === 'function' ? mb.height : null;
    groundY = hf ? (x, z) => { const h = +hf(x, z); return Number.isFinite(h) ? h : 0; } : () => 0;
    buildGrid(b, typeof mb.blocked === 'function' ? mb.blocked : () => false, mb.margin || 0);
    try {
      const st = spotXZ(id, MAPS[id].start) || [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2], rm = reachMask(st[0], st[1]);
      const mbB = typeof mb.blocked === 'function' ? mb.blocked : () => false;
      birds.setMap(id, b, (x, z) => !rm[cjOf(z) * NX + ciOf(x)] || mbB(x, z), groundY, quality === 'low');
      try {
        // cats keep off every spot the story stands people on; the cell a cat sits in is taken out of the walk grid
        const taken = cats.setMap(id, b, (x, z) => !rm[cjOf(z) * NX + ciOf(x)] || mbB(x, z), groundY, quality === 'low', Object.values(MAPS[id].spots || {}));
        for (const [x, z] of taken) blocked[cjOf(z) * NX + ciOf(x)] = 1;
      } catch (err) { console.warn('[cats]', err); cats.clear(); }
    } catch (err) { console.warn('[birds]', err); birds.clear(); }
    try { butterflies.setMap(id, mb.blooms, groundY, quality === 'low'); } catch (err) { console.warn('[butterflies]', err); butterflies.clear(); }
    try { wlife.setMap(id, mb.perches, quality === 'low', { bounds: b, anchor: spotXZ(id, MAPS[id].start) }); } catch (err) { console.warn('[waterlife]', err); wlife.clear(); }
    try { const pd = mb.puddles; if (quality === 'high' && pd) mirror.set(pd.meshes, pd.y, pd.uniforms); else mirror.clear(); } catch (err) { console.warn('[mirror]', err); mirror.clear(); }
    setFadeables(mb.fadeables);
    waters = (mb.water || []).filter(Boolean);
    const lamps = (mb.lanterns || []).map(l => (Array.isArray(l) ? { x: l[0], y: l[1], z: l[2] } : l)).filter(l => l && Number.isFinite(l.x));
    addGlows(fxRoot, lamps);
    lampList = lamps;
    setPlaces(mb.places || (id === 'hougong' ? PLACES : null));
    // scenery 一个投影都没标的话，全部打开
    let anyCast = false;
    mb.root.traverse(m => { if (m.isMesh && m.castShadow) anyCast = true; });
    if (!anyCast) mb.root.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
    cloudMap(mb.root);
    // 光照、环境反射、阴影范围、云团、飘落物、蝴蝶
    const P = LIGHTS[MAPS[id].light] || LIGHTS.spring_day;
    cloudSky = P.cloud ?? (P.season === 'rain' ? 0.4 : 1);
    dayL = lightOf(P, mb);
    season = P.season || 'spring';
    rebuildEnv();
    mapBox = { cx: (b.x0 + b.x1) / 2, cz: (b.z0 + b.z1) / 2, hx: (b.x1 - b.x0) / 2 + 0.5, hz: (b.z1 - b.z0) / 2 + 0.5, hy: 7 };
    if (mode !== 'battle') Object.assign(shadowBox, mapBox);
    layoutPuffs(b);
    seasonParticles();
    placeFlies();
    // 自己摆到 at，镜头直接切过去
    const me = ents.get('me');
    const at = o.keep ? null : o.at != null ? spotXZ(id, o.at) : spotXZ(id, MAPS[id].start);
    if (me && at) {
      if (me.done) { const r = me.done; me.done = null; r(false); }
      me.path = []; me.x = me.px = at[0]; me.z = me.pz = at[1]; me.gy = null;
      if (o.face != null) me.face = me.want = o.face;
    }
    if (!o.keep) {
      const fx = me ? me.x : (b.x0 + b.x1) / 2, fz = me ? me.z : (b.z0 + b.z1) / 2;
      lookAt = null;
      Object.assign(want, { tx: fx, tz: fz + 0.5, ty: groundY(fx, fz) + 0.35, dist: me ? baseDist() * zoom : baseDist() * 2.3 });
      Object.assign(cam, { tx: want.tx, ty: want.ty, tz: want.tz, dist: want.dist, el: want.el, az: want.az });
    }
    el.classList.toggle('night', !!night);
    try { if (mb.setNight) mb.setNight(!!night); } catch (err) { console.warn(err); }
    for (const k in sceneStates) try { if (mb.setState) mb.setState(k, sceneStates[k]); } catch (err) { console.warn('[scenery] setState', k, err); } // 换档重建后把布景状态补回去
    applyNight(night ? 1 : 0);
    fitShadow();
    shadowDirty = true;
    if (renderer.compileAsync) renderer.compileAsync(scene, camera).catch(() => {});
  }

  // ---------- 主循环 ----------
  let last = performance.now(), running = true, frames = 0, slowSum = 0, degraded = false, autoQ = !(opts.quality === 'high' || opts.quality === 'low');
  let fpsT = last, fpsN = 0, fps = 60, frameMs = 16.7, shadowTick = 0;
  const info = { calls: 0, tris: 0 };
  function loop(now) {
    if (!running) return;
    requestAnimationFrame(loop);
    const raw = (now - last) / 1000;
    const dt = Math.min(0.1, raw);
    const stepMs = now - last;
    last = now;
    fpsN += 1;
    if (now - fpsT > 500) { fps = (fpsN * 1000) / (now - fpsT); fpsN = 0; fpsT = now; }
    frameMs += (Math.min(stepMs, 250) - frameMs) * 0.08;
    // 自动降档：开头 150 帧平均慢于 30ms——高档先降到低档再测；低档还慢就降像素比、关阴影
    if (!degraded && raw < 0.25 && !document.hidden) {
      frames += 1; slowSum += raw;
      if (frames === 150) {
        if (slowSum / frames > 0.03) {
          if (quality === 'high' && autoQ) { setQuality('low', true); frames = 0; slowSum = 0; }
          else if (postLite) { postLite = false; dropPost(); vignette.style.display = ''; resize(); frames = 0; slowSum = 0; }
          else { degraded = true; renderer.setPixelRatio(1); renderer.shadowMap.enabled = false; sun.castShadow = false; resize(); }
        } else degraded = true;
      }
    }
    const frozen = now < freezeUntil;
    if (frozen) for (const tw of tweens) tw.t0 += stepMs;
    else for (const tw of tweens) {
      const k = Math.min(1, (now - tw.t0) / tw.dur);
      tw.fn(tw.e(k), k);
      if (k >= 1) { tweens.delete(tw); tw.res(); }
    }
    const list = mode === 'battle' ? bents : ents;
    if (!frozen) for (const e of list.values()) stepEnt(e, dt, now);
    if (mb && mb.update && mode === 'world') { try { mb.update(now / 1000, dt); } catch (err) { console.warn(err); mb.update = null; } }
    if (!koiSet && mb && mb.waterMap) { const wmap = mb.waterMap(); if (wmap) { koi.setMap(wmap, quality === 'low'); try { wlife.setWater(wmap); } catch (err) { console.warn('[waterlife]', err); } koiSet = true; } }
    koi.update(dt, now, nightK, motionOff(), mode === 'world');
    birds.update(dt, now, nightK, motionOff(), mode === 'world', ents);
    cats.update(dt, now, nightK, motionOff(), mode === 'world', ents);
    butterflies.update(dt, now, nightK, motionOff(), mode === 'world', ents);
    wlife.update(dt, now, nightK, motionOff(), mode === 'world', ents);
    if (arenaSet && arenaSet.update && mode === 'battle') { try { arenaSet.update(now / 1000, dt); } catch (err) { console.warn(err); arenaSet.update = null; } }
    // 镜头
    let drA = 0, drE = 0; // conversation drift (azimuth, elevation), added to the goal below so it never accumulates
    if (mode === 'world' && shot) {
      // slow handheld drift around the framing (a few degrees), none with reduced motion
      // same breakpoints as the title layout in rpg.css: upright framing up to 11:10 (5:4 when narrower than 860 px)
      const t = now / 1000, still = motionOff(), por = camera.aspect <= 1.1 || (camera.aspect <= 1.25 && cv.clientWidth < 860);
      want.tx = shot.tx + (por ? shot.ptx || 0 : 0); want.ty = shot.ty + (por ? shot.pty || 0 : 0); want.tz = shot.tz;
      want.dist = shot.dist * (por ? shot.pk || 1 : 1) * (still ? 1 : 1 + Math.sin(t * 0.07) * 0.025);
      want.el = shot.el; want.az = shot.az + (still ? 0 : Math.sin(t * 0.09) * (shot.sway ?? 0.08));
      // wide screens keep the menu on the left: slide the target so the subject sits lx of the frame width right of centre
      if (shot.lx && camera.aspect > 1.1 && cv.clientWidth >= 860) {
        want.dist *= Math.max(1, 1.6 / camera.aspect); // a less wide screen: step back so the whole cast stays right of the menu
        const off = shot.lx * 2 * want.dist * Math.tan((camera.fov * Math.PI) / 360) * camera.aspect;
        want.tx -= Math.cos(shot.az) * off; want.tz += Math.sin(shot.az) * off;
      }
      if (shotSnap) { shotSnap = false; for (const key of ['tx', 'ty', 'tz', 'dist', 'el', 'az']) cam[key] = want[key]; }
    } else if (mode === 'world') {
      const me = ents.get('me');
      // the heroine has just come on (a map loaded, the title shot ended): back to the default orbit, unless a conversation
      // has framed her already (continuing on the title's own map has no fade): its angle was picked from the orbit as it
      // stands, and its own low elevation holds (it used to be lifted to the overhead view, all hair and floor)
      if (me && !hadMe && !(lookAt && lookAt.close)) { want.az = Math.round(want.az / TAU) * TAU; want.el = WEL; }
      hadMe = !!me;
      if (lookAt) { const a = want.az + (lookAt.daz || 0); want.tx = lookAt.x + Math.sin(a) * 0.6; want.tz = lookAt.z + Math.cos(a) * 0.6; want.ty = groundY(lookAt.x, lookAt.z) + 0.35 + camLift + (lookAt.near ? talkLift() : 0); }
      else if (me) { want.tx = me.x; want.tz = me.z + 0.5; want.ty = (me.gy ?? 0) + 0.35 + camLift; }
      else { want.tx = (bounds.x0 + bounds.x1) / 2; want.tz = (bounds.z0 + bounds.z1) / 2 + 0.5; want.ty = 0.3; want.az += dt * 0.04; }
      want.tx = clamp(want.tx, bounds.x0 + 1.5, bounds.x1 - 1.5);
      want.tz = clamp(want.tz, bounds.z0 + 1.5, bounds.z1 + 0.5);
      // a scripted cutscene framing keeps the upright-screen distance on every screen: its people stand at different depths
      // and heights, so the height of the view decides what fits, and wide screens show more at the sides
      const talkD = !(lookAt && lookAt.close) ? 0 : (lookAt.near ? talkBase() : (lookAt.k ? 13.5 : baseDist()) * 0.74) * (lookAt.k || 1);
      want.dist = me ? (talkD || baseDist()) * zoom : baseDist() * 2.3;
      if (lookAt && lookAt.close && me && !motionOff()) {
        // conversation camera: a slow push-in (about a tenth over twelve seconds, then it holds) and a faint handheld drift
        const t = now / 1000, k = Math.min(1, (now - (lookAt.t0 || now)) / 12000);
        want.dist *= 1 - 0.1 * k * k * (3 - 2 * k);
        drA = Math.sin(t * 0.21) * 0.022 + Math.sin(t * 0.13 + 1.3) * 0.012; drE = Math.sin(t * 0.17 + 0.7) * 0.01;
      }
      if (lookAt) keepFrameOnSlab(lookAt.x, lookAt.z, want.az + (lookAt.daz || 0)); else if (me) keepFrameOnSlab(me.x, me.z);
    } else if (bshot && !motionOff()) {
      Object.assign(want, { tx: bshot.tx, ty: bshot.ty, tz: bshot.tz, az: bshot.az, el: bshot.el, dist: bshot.dist });
      if (bshot.snap) { bshot.snap = false; for (const key of ['tx', 'ty', 'tz', 'dist', 'el', 'az']) cam[key] = want[key]; } // a cut, not a swing
    } else {
      const sh = camera.aspect < 0.8 ? 0.5 : 0; // 竖屏：我方阵型偏右，镜头跟着往右挪一点，最右那位不出画
      want.tx = Math.cos(ARENA_AZ) * sh; want.tz = -Math.sin(ARENA_AZ) * sh; want.az = ARENA_AZ; want.el = 0.58; want.dist = baseDist() * Math.min(1.25, Math.max(0.85, zoom));
      want.ty = battleTy(want); // our side stands above the bottom panel (it used to hide them up to their heads on a phone)
      if (bhome) { bhome = false; for (const key of ['tx', 'ty', 'tz', 'dist', 'el', 'az']) cam[key] = want[key]; }
    }
    const kk = 1 - Math.exp(-dt * 5);
    const azGoal = want.az + (mode === 'world' && !shot && lookAt ? (lookAt.daz || 0) + drA : 0);
    for (const key of ['tx', 'ty', 'tz', 'dist', 'el']) cam[key] += (want[key] + (key === 'el' ? drE : 0) - cam[key]) * kk;
    cam.az += (azGoal - cam.az) * kk * (lookAt && lookAt.daz ? 0.55 : 1); // a slower, deliberate swing into a clear shot
    const ce = Math.cos(cam.el);
    camera.position.set(cam.tx + Math.sin(cam.az) * ce * cam.dist, cam.ty + Math.sin(cam.el) * cam.dist, cam.tz + Math.cos(cam.az) * ce * cam.dist);
    camera.lookAt(cam.tx, cam.ty, cam.tz);
    if (trauma > 0) {
      const s2 = trauma * trauma, t = now / 1000;
      camera.position.x += Math.sin(t * 41) * 0.3 * s2;
      camera.position.y += Math.sin(t * 53 + 1) * 0.22 * s2;
      trauma = Math.max(0, trauma - Math.min(1, raw) * 1.5); // 按真实时间衰减：掉帧或顿帧时也会按时停
    }
    sky.position.copy(camera.position);
    skyMat.uniforms.time.value = now / 1000;
    seaU.time.value = now / 1000;
    cloudStep(dt);
    if (mode === 'world') { const t0 = performance.now(); updateFades(dt); const ms = performance.now() - t0; fadeMs = Math.max(ms, fadeMs); fadeSum += ms; fadeCnt++; ambience(now); }
    // 飘落物：围着镜头落；夜里变萤火（冬天照样下雪）
    const PP = petalGeo.attributes.position, fk = (SEASON[season] || SEASON.spring)[0], hover = nightK > 0.5 && fk !== 'snow';
    petalU.uT.value = now / 1000;
    const n = petalGeo.drawRange.count === Infinity ? PN : Math.min(PN, petalGeo.drawRange.count);
    for (let i = 0; i < n; i++) {
      const fall = hover ? Math.sin(now / 700 + petalSeed[i]) * 0.3 : -(fk === 'snow' ? 0.5 : 0.35) - (petalSeed[i] % 1) * 0.3;
      let y = PP.getY(i) + dt * fall;
      let x = PP.getX(i) + Math.sin(now / 900 + petalSeed[i]) * dt * 0.4;
      let z = PP.getZ(i);
      if (y < -1 || y > 11 || Math.abs(x - cam.tx) > 16 || Math.abs(z - cam.tz) > 13) {
        y = hover ? 0.5 + Math.random() * 3 : 8 + Math.random() * 2;
        x = cam.tx + (Math.random() - 0.5) * 30; z = cam.tz + (Math.random() - 0.5) * 24;
        PP.setZ(i, z);
      }
      PP.setY(i, y); PP.setX(i, x);
    }
    PP.needsUpdate = true;
    updateLamps(now);
    layoutBlobs(list.values());
    selMat.opacity = 0.5 + Math.sin(now / 180) * 0.35;
    // 阴影范围跟着镜头走：只罩看得见的一片（影子更清楚；画阴影时远处的房子、树也不用画）
    if (mode === 'world') {
      const kz = Math.max(1, zoom), hx = Math.min(mapBox.hx, 11 * kz), hz = Math.min(mapBox.hz, 11 * kz);
      const fx = cam.tx - Math.sin(cam.az) * 2.5, fz = cam.tz - Math.cos(cam.az) * 2.5; // 镜头朝前看得更远，范围往前挪一点
      const cx = clamp(fx, mapBox.cx - mapBox.hx + hx, mapBox.cx + mapBox.hx - hx), cz = clamp(fz, mapBox.cz - mapBox.hz + hz, mapBox.cz + mapBox.hz - hz);
      if (Math.abs(cx - shadowBox.cx) > 1.5 || Math.abs(cz - shadowBox.cz) > 1.5 || hx !== shadowBox.hx || hz !== shadowBox.hz) { Object.assign(shadowBox, { cx: Math.round(cx * 2) / 2, cz: Math.round(cz * 2) / 2, hx, hz }); fitShadow(); } // 走出 1.5 格才挪，免得来回跳
    }
    // 阴影：高档人物有真实投影，每两帧重画一次；低档只在场景、太阳变了时重画
    if (renderer.shadowMap.enabled) {
      const dyn = quality === 'high' && list.size > 0;
      if (shadowDirty || (dyn && (shadowTick++ & 1) === 0)) { renderer.shadowMap.needsUpdate = true; shadowDirty = false; }
    }
    // 头发高光用的太阳方向（镜头空间）和光色
    camera.updateMatrixWorld();
    G_U.uHairL.value.copy(sunDir).transformDirection(camera.matrixWorldInverse);
    G_U.uHairC.value.copy(sun.color).multiplyScalar(sun.intensity);
    // 画
    if (silDec.count) renderSil();
    if (mode === 'world') mirror.render(camera, 0.72);
    if (post && postOn()) {
      grade.time = now / 16;
      if (mode === 'battle') { grade.tilt = [0.4, 0.5, 0.32, 0.28]; grade.dof[0] = 0; }
      // the title key art: the cast in focus and the hall behind them soft, like a photo of figurines on a desk
      else if (shot) { grade.tilt = [0.3, 0.5, 0.34, 0.3]; grade.dof = [0.95, cam.dist, 1.3, 3.4]; }
      else if (lookAt && lookAt.close) { grade.tilt = [0.25, 0.5, 0.3, 0.28]; grade.dof = [0.85, cam.dist, 2.2, 2.6]; }
      else { grade.tilt = [0.55, 0.5, 0.3, 0.28]; grade.dof[0] = 0; }
      if (quality !== 'high') { Object.assign(gradeLite, grade); gradeLite.ao = 0; }
      post.render(scene, camera, quality === 'high' ? grade : gradeLite);
      const st = post.stats();
      info.calls = st.sceneCalls; info.tris = st.sceneTris;
    } else {
      renderer.render(scene, camera);
      info.calls = renderer.info.render.calls; info.tris = renderer.info.render.triangles;
    }
    // 名牌、地名、浮字（近景对话时地名收起来，只在走动、远景里给人认路）
    plaqueRects.length = 0;
    if (mode === 'world') for (const m of plaques) plaqueRect(m);
    tagQ.length = 0; tagRects.length = 0;
    for (const e of ents.values()) tagPre(e, mode === 'world');
    for (const e of bents.values()) tagPre(e, mode === 'battle');
    if (shySel && (++shyN & 7) === 1) hudScan();
    tagQ.sort((a, b) => a.sp - b.sp || a.sd - b.sd);
    for (const e of tagQ) placeTag(e, now, mode === 'world');
    // 地名：建筑本身（地面那一点）在画面里才标，镜头从屋顶上方往前看时那屋的地名不会飘到别处；
    // 压着主角或谁的名牌时先淡掉（主角站在屋子正前方、屋子挡在镜头和人之间的时候）
    const placesOn = mode === 'world' && !(lookAt && lookAt.close), me = ents.get('me');
    let mx0 = 0, mx1 = -1, my0 = 0, my1 = -1;
    if (placesOn && me && me.svis && !me.hidden && me.root.visible) { project(me.root.position, scr); mx0 = me.sx - 30; mx1 = me.sx + 30; my0 = me.sy - 24; my1 = scr.y + 4; }
    for (const p of placeTags) {
      project(p.g, scr);
      const onGround = scr.vis && scr.x > -40 && scr.x < W + 40 && scr.y > -40 && scr.y < H + 10;
      project(p.v, scr);
      const vis = placesOn && onGround && scr.vis && scr.x > -60 && scr.x < W + 60 && scr.y > -30 && scr.y < H + 30;
      let cover = false;
      if (vis) {
        const hw = p.hw || (p.hw = p.d.textContent.length * 9 + 6), x0 = scr.x - hw, x1 = scr.x + hw, y0 = scr.y - 20, y1 = scr.y;
        cover = x1 > mx0 && x0 < mx1 && y1 > my0 && y0 < my1;
        for (let i = 0; !cover && i < tagRects.length; i += 4) cover = x1 > tagRects[i] && x0 < tagRects[i + 2] && y1 > tagRects[i + 1] && y0 < tagRects[i + 3];
        for (let i = 0; !cover && i < hudRects.length; i += 4) cover = x1 > hudRects[i] && x0 < hudRects[i + 2] && y1 > hudRects[i + 1] && y0 < hudRects[i + 3];
        p.d.style.transform = `translate(${scr.x.toFixed(1)}px, ${scr.y.toFixed(1)}px) translate(-50%, -100%)`;
      }
      p.d.style.display = vis ? '' : 'none';
      const op = cover ? '0' : '';
      if (p.op !== op) { p.d.style.opacity = op; p.op = op; }
    }
    for (const f of floats) {
      project(f.pos, scr);
      const k = Math.min(1, (now - f.t0) / 1500), kp = Math.min(1, k / 0.16);
      const sc = f.big * (k < 0.16 ? 0.35 + 0.65 * ease.back(kp) : 1);
      if (!f.hw) f.hw = (f.d.offsetWidth / 2) * f.big + 4; // move names and numbers stay on screen too
      const fx = clamp(scr.x + f.dx * ease.out(Math.min(1, k * 1.6)), f.hw, W - f.hw);
      f.d.style.transform = `translate(${fx.toFixed(1)}px, ${(scr.y - 64 * ease.out(k)).toFixed(1)}px) translate(-50%, -50%) scale(${sc.toFixed(3)})`;
      f.d.style.opacity = String(Math.min(1, 3 - k * 3));
    }
  }
  // 档位切换（app 设置里的「高画质」、lab 页的 q=）；auto 按设备重新判断
  function setQuality(q, fromAuto = false) {
    if (q === 'auto') { autoQ = true; q = autoQuality(); }
    else if (!fromAuto) autoQ = false;
    if (q !== 'high' && q !== 'low') return;
    const lite = q === 'low' && autoQ && !fromAuto && canPost();
    if (q === quality && lite === postLite) return;
    postLite = q === 'low' && (fromAuto ? false : lite);
    if (q === quality) { if (postOn()) ensurePost(); else dropPost(); vignette.style.display = postOn() ? 'none' : ''; resize(); return; }
    quality = q;
    renderer.setPixelRatio(prFor(q));
    sun.shadow.mapSize.set(shadowSize(q), shadowSize(q));
    if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    for (const l of plights) { l.visible = q === 'high'; l.intensity = 0; }
    vignette.style.display = postOn() ? 'none' : '';
    petalGeo.setDrawRange(0, q === 'high' ? PN : 70);
    for (const e of [...ents.values(), ...bents.values()]) for (const m of e.meshes) m.castShadow = q === 'high' && e.kind !== 'ghost';
    if (postOn()) ensurePost(); else dropPost();
    applyNight(nightK);
    resize();
    shadowDirty = true;
    // 人物和布景按新档位重建（细分、投影都跟档位走）；站位、朝向、名字、标记、显隐照旧
    for (const [id, e] of [...ents]) {
      const { mark, ...o } = e.o || {}, hid = e.hidden;
      api.spawn(id, { ...o, x: e.x, z: e.z, face: e.face, name: e.nm.textContent });
      if (hid) api.show(id, false);
    }
    if (mapId) loadMap(mapId, { keep: true, night: nightK > 0.5 });
    dropArenaSet();
    if (mode === 'battle') ensureArenaSet();
  }
  requestAnimationFrame(loop);

  // ---------- 对外接口 ----------
  const get = id => ents.get(id) || bents.get(id);
  const headTop = (e, extra = 0.12) => e.root.position.y + (e.top + extra) * e.s;
  // 出招、挨打、胜利时的手臂：armOver 从 0 渐到 1 再回 0
  function armTo(e, a, ms, hold = 0) {
    if (!e.armOver) e.armOver = { a: [0, 0, 0, 0], k: 0 };
    const o = e.armOver, from = o.k;
    o.a = a;
    return tween(ms, k => { o.k = from + (1 - from) * k; }, ease.out).then(() => (hold ? new Promise(r => setTimeout(r, hold)) : null));
  }
  function armBack(e, ms = 260) {
    const o = e.armOver;
    if (!o) return Promise.resolve();
    const from = o.k;
    return tween(ms, k => { o.k = from * (1 - k); }, ease.inOut);
  }
  // Talking hands: on a longer line the speaker gestures once (an open palm, a raised hand, a hand to the chest),
  // chosen by stance, so folded hands mostly stay folded and spears stay put. Skipped mid-walk, in fights, or when carrying
  const GEST = {
    side: [[0.1, 0.06, 0.8, 0.22], [0.5, 0.38, 0.5, 0.38], [0.1, 0.06, 1.15, -0.05]],
    fold: [[0.96, -0.56, 0.96, -0.56], [0.78, -0.5, 0.62, 0.12], [0.78, -0.5, 1.25, -0.8]],
    back: [[-0.32, -0.2, 0.62, 0.12]],
  };
  function gesture(e, ms, force) {
    const set = GEST[e.K.pose];
    if (!set || mode !== 'world' || e.anim || e.ko || e.moving || e.K.carry || ms < 1500) return;
    if (e.armOver && e.armOver.k > 0.05) return;
    const now = performance.now();
    if (force == null && (now - (e.gestAt || 0) < 2600 || Math.random() < 0.3)) return;
    e.gestAt = now;
    let i = force ?? Math.floor(Math.random() * set.length);
    if (force == null && set.length > 1 && i === e.gestI) i = (i + 1) % set.length;
    e.gestI = i;
    const a = set[i % set.length], hold = Math.min(1100, ms * 0.4);
    e.gestA = a;
    armTo(e, a, 380).then(() => new Promise(r => setTimeout(r, hold))).then(() => { if (e.armOver && e.armOver.a === a) armBack(e, 520); });
  }
  // A line's feeling moves the speaker's whole body once, when the feeling changes (not on every line): a start back for
  // surprise, a stamp for anger, a little bounce for joy, rising onto the toes for smugness; sorrow, worry and sternness keep
  // to the face and head. Arm gestures run beside it; walking, battle moves and reduced motion skip it.
  function moodBeat(e, kind) {
    if (motionOff() || mode !== 'world' || e.ko || e.anim || e.moving || e.kind === 'ghost' || e.kind === 'dummy') return;
    const now = performance.now();
    if (now - (e.beatAt || 0) < 2500) return;
    e.beatAt = now;
    const b = e.body, lean = e.lean || 0;
    const rest = () => { b.position.y = 0; b.rotation.x = lean; b.scale.set(1, 1, 1); };
    if (kind === 'start') animE(e, 440, k => { const p = Math.sin(Math.PI * k); b.position.y = 0.07 * p; b.rotation.x = lean - 0.11 * p; b.scale.set(1 - 0.03 * p, 1 + 0.05 * p, 1 - 0.03 * p); }, ease.out).then(rest);
    else if (kind === 'stamp') animE(e, 420, k => {
      const up = Math.sin(Math.PI * Math.min(1, k / 0.55)), q = k < 0.55 ? 0 : Math.sin(Math.PI * (k - 0.55) / 0.45);
      b.position.y = 0.035 * up; b.rotation.x = lean + 0.09 * up; b.scale.set(1 + 0.07 * q, 1 - 0.08 * q + 0.03 * up, 1 + 0.07 * q);
    }).then(rest);
    else if (kind === 'bounce') animE(e, 560, k => { const p = Math.abs(Math.sin(2 * Math.PI * k)) * (1 - 0.45 * k); b.position.y = 0.05 * p; b.scale.set(1 - 0.02 * p, 1 + 0.035 * p, 1 - 0.02 * p); }).then(rest);
    else if (kind === 'lift') animE(e, 620, k => { const p = Math.sin(Math.PI * k); b.position.y = 0.025 * p; b.rotation.x = lean - 0.05 * p; b.scale.set(1 - 0.012 * p, 1 + 0.03 * p, 1 - 0.012 * p); }, ease.inOut).then(rest);
  }
  // 晋位：身边一圈金光
  function promoteFx(e) {
    const y = e.gy ?? groundY(e.x, e.z);
    spark(e.x, y + 0.9, e.z, { n: 16, col: '#ffe08a', spread: 0.7, rise: 0.6, dur: 900, add: true });
    shock(e.x, e.z, '#ffd76a', 1.3 * e.s, 700, y);
  }
  const api = {
    get places() { return curPlaces; },
    // 哪些 HUD 面板在挡住名牌时要调淡（CSS 选择器）；传空串关掉
    shyHud(sel) { shySel = sel || ''; hudRects.length = 0; if (!shySel) for (const el of document.querySelectorAll('.w-shy')) { el.classList.remove('w-shy'); el._shy = false; } },
    // o：kind、col、name、x、z、face、mark、cls、speed、wander、rank（lady 的位分 0–9，换头饰与袍面）、old（老者白须）、mods（个别人物的小改动）、scale
    spawn(id, o) {
      const old = ents.get(id);
      const kind = KIND[o.kind] ? o.kind : 'lady';
      const rk = kind === 'lady' ? Math.max(0, Math.min(9, o.rank ?? 2)) : null;
      if (old && old.q === quality && old.kind === kind && old.colKey === o.col && old.rank === rk && old.oldKey === !!o.old && old.modsKey === (o.mods || '') && old.s === (o.scale || 1) && (old.modelKey || null) === (o.model || null)) {
        if (o.name != null && old.nm.textContent !== o.name) { old.nm.textContent = o.name; old.tagW = 0; }
        if (o.x != null) { old.x = old.px = o.x; old.z = old.pz = o.z; old.path = []; old.gy = null; }
        if (o.face != null) old.face = old.want = o.face;
        if ('mark' in o) setMark(old, o.mark);
        if (o.cls != null) old.tag.className = `w-tag ${o.cls}`;
        old.wander = o.wander || null;
        old.route = routeOf(o);
        api.show(id, true);
        return;
      }
      // 换装（位分、衣色变了）：重建模型，站位、朝向、标记照旧
      let keep = null;
      if (old) { keep = { x: old.x, z: old.z, face: old.face, mark: old.mark.textContent, rank: old.rank, name: old.nm.textContent }; killEnt(old); ents.delete(id); }
      const e = makeEnt(id, { ...o, x: o.x ?? (keep && keep.x), z: o.z ?? (keep && keep.z), face: o.face ?? (keep && keep.face), name: o.name ?? (keep && keep.name) }, entRoot, false);
      e.colKey = o.col;
      e.oldKey = !!o.old;
      e.modsKey = o.mods || '';
      if (keep && !('mark' in o)) setMark(e, keep.mark);
      ents.set(id, e);
      if (keep && keep.rank != null && rk != null && rk > keep.rank) promoteFx(e);
    },
    remove(id) { const e = ents.get(id); if (e) { killEnt(e); ents.delete(id); } },
    has: id => ents.has(id),
    show(id, on) { const e = ents.get(id); if (e) { e.hidden = !on; e.root.visible = !!on; } },
    mark(id, m) { const e = ents.get(id); if (e) setMark(e, m); },
    pos(id) { const e = get(id); return e ? { x: e.x, z: e.z } : null; },
    // 人物在屏幕上的位置（腰部），给提示箭头和测试用
    screen(id) { const e = get(id); if (!e) return null; tmp.set(e.root.position.x, e.root.position.y + 0.6 * e.s, e.root.position.z); project(tmp, scr); const r = cv.getBoundingClientRect(); return { x: r.left + scr.x, y: r.top + scr.y, vis: scr.vis }; },
    // for tests: where a person's name tag is anchored and how far it has been moved, plus the hall boards it avoids
    ids: () => [...ents.keys()], // for tests: everyone on the map now
    tagInfo(id) {
      const e = get(id);
      if (!e) return null;
      _pq.set(e.root.position.x, e.root.position.y, e.root.position.z); project(_pq, _ps); // the feet, for the figure's height on screen
      return { sx: e.sx, sy: e.sy, fx: _ps.x, fy: _ps.y, sd: e.sd, vis: !!e.svis && !e.hidden && e.root.visible, op: e.tagA, lift: e.lift, dx: e.tagDx, plaques: plaqueRects.slice() };
    },
    face(id, x, z) { const e = get(id); if (e) { e.want = Math.atan2(x - e.x, z - e.z); e.peekUntil = 0; } },
    // A conversation under the fixed camera: turn to the partner but cheat out toward the lens, as actors do on a stage,
    // so whoever stands nearer the camera shows a three-quarter face or a profile instead of the back of the head.
    // Half of the angle between "at the partner" and "at the camera", at most 85 degrees.
    faceTalk(id, x, z) {
      const e = get(id);
      if (!e) return;
      const f0 = Math.atan2(x - e.x, z - e.z);
      const fc = want.az + (mode === 'world' && !shot && lookAt ? lookAt.daz || 0 : 0);
      let d = fc - f0;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      e.want = f0 + Math.sign(d) * Math.min(Math.abs(d) * 0.5, 1.48);
      e.peekUntil = 0;
    },
    // the feeling of the line being spoken (calm, happy, smug, surprised, angry, sad, worried, stern) on this person's
    // face and head until it is cleared with null or replaced by the next line
    mood(id, m) {
      const e = get(id); if (!e) return;
      const M = MOOD[m], was = e.mood && e.mood.name;
      e.mood = M ? { M, name: m, t0: performance.now(), side: Math.random() < 0.5 ? -1 : 1 } : null;
      if (M && M.beat && m !== was) moodBeat(e, M.beat);
    },
    listen(id, at, react) { const e = get(id); if (!e) return; const now = performance.now(), M = MOOD[react]; e.listen = at ? { at, t0: now, side: Math.random() < 0.5 ? -1 : 1, nodAt: now + 450 + Math.random() * 600, nodT0: -1e9, nodN: 1, mood: M ? { M, t0: now } : null } : null; }, // at: the speaker's id; falsy clears
    // mouth moves and the head bobs for ms, with no bubble (the dialogue box carries the words)
    talk(id, ms = 1600) { const e = get(id); if (!e || e.ko) return; const now = performance.now(); e.talkT0 = now; e.talkUntil = now + ms; gesture(e, ms); },
    gest(id, i = 0, ms = 2600) { const e = get(id); if (e) gesture(e, ms, i); }, // lab: play one talking gesture
    sneak(id, side = 1) { const e = get(id); if (e) e.snk = side ? Math.sign(side) : 0; }, // hide-and-peek stance; 0 stands up again
    sneaking: id => { const e = get(id); return !!(e && e.snk); },
    place(id, x, z, face) { const e = get(id); if (!e) return; if (e.done) { const r = e.done; e.done = null; r(false); } e.path = []; e.x = e.px = x; e.z = e.pz = z; e.gy = null; if (face != null) e.face = e.want = face; },
    go(id, x, z, near = 0, speed) { const e = ents.get(id); if (!e) return Promise.resolve(false); if (speed) e.speed = speed; return go(e, x, z, near); },
    canStand: (x, z) => free(Math.floor((x - GX0) / CS), Math.floor((z - GZ0) / CS)), // a spot of the walk grid someone can stand on
    stop(id) { const e = ents.get(id); if (e) { e.path = []; if (e.done) { const r = e.done; e.done = null; r(false); } } },
    // 让来回走、转悠的人停下 ms 毫秒（被点了要说话）
    hold(id, ms = 4000) { const e = ents.get(id); if (!e) return; e.path = []; if (e.done) { const r = e.done; e.done = null; r(false); } e.idleAt = performance.now() + ms; },
    tapFx,
    say(id, text, ms = 2600) {
      const e = get(id);
      if (!e) return;
      if (!e.bubble) { e.bubble = document.createElement('div'); e.bubble.className = 'w-bubble'; labels.append(e.bubble); }
      e.bubble.textContent = text;
      e.bubble.classList.add('on');
      e.bubW = e.bubble.offsetWidth;
      const now = performance.now();
      e.talkT0 = now;
      e.talkUntil = now + clamp(String(text).length * 70, 500, Math.min(2200, ms));
      if (!e.ko && !e.moving && !e.anim && !motionOff()) animE(e, 280, k => { const p = Math.sin(Math.PI * k); e.body.scale.set(1 - 0.03 * p, 1 + 0.06 * p, 1 - 0.03 * p); }).then(() => e.body.scale.set(1, 1, 1)); // 开口时身子一挺
      clearTimeout(e.bubbleT);
      e.bubbleT = setTimeout(() => e.bubble && e.bubble.classList.remove('on'), ms);
    },
    // 表情泡：! ? … ♪ ♥ 💢 💧，约 1.4 秒；脸和身子跟着变（瞪眼、歪头、笑眼、皱眉……）
    emote(id, icon = '!', ms = 1400) {
      const e = get(id);
      if (!e) return;
      const now = performance.now();
      e.emo = { icon, t0: now, until: now + ms, dur: ms };
      emoteEl(e).textContent = icon;
      const E = EMO[icon];
      if (!E || motionOff() || e.ko || e.anim) return;
      if (E.hop) animE(e, 360, k => { e.body.position.y = Math.sin(Math.PI * k) * 0.13 * E.hop; e.body.scale.set(1 - 0.04 * Math.sin(Math.PI * k), 1 + 0.06 * Math.sin(Math.PI * k), 1); }, ease.out).then(() => { e.body.position.y = 0; e.body.scale.set(1, 1, 1); });
      if (E.shake) animE(e, 460, k => { e.body.rotation.z = Math.sin(k * Math.PI * 6) * 0.07 * (1 - k); }).then(() => { e.body.rotation.z = 0; });
    },
    // title key art: hold the camera on { tx, ty, tz, dist, el, az, sway, ptx, pty, pk (portrait offsets and distance factor) }; null gives it back
    shot(o, snap = false) { shot = o || null; shotSnap = !!(o && snap); if (!o) { want.el = WEL; hadMe = false; } },
    shotNow: () => (lookAt ? { at: [lookAt.x, lookAt.z], shot: lookAt.shot || null } : null), // debug: the talk camera's chosen framing
    talkHW: () => talkBase() * Math.tan((camera.fov * Math.PI) / 360) * camera.aspect, // half the width a conversation two-shot shows at k = 1
    talkNear: TALK_NEAR, // the two-shot's distance on an upright phone (staging that must fit the narrowest screen)
    camNow: () => ({ cam: { ...cam }, want: { ...want }, t0: lookAt ? lookAt.t0 : null, close: lookAt ? lookAt.close : null, now: performance.now() }), // debug: the camera rig
    // o: a scripted framing { el, az (absolute azimuth), k (distance factor) } for a cutscene, used as given instead of the clear-shot search;
    // { k } alone widens a conversation shot (two people standing far apart) and still lets the clear-shot search pick the angle;
    // { solo: true } frames the point alone (a speaker calling from far off), not as the middle of the heroine and a speaker;
    // { near: true } is an ordinary conversation's two-shot, framed nearer on an upright phone (talkBase)
    look(x, z, close = true, o = null) {
      const prev = lookAt && lookAt.close && lookAt.shot ? lookAt.shot : null;
      // the slow conversation push-in keeps going from line to line (a new speaker only pans); it starts over once the talk ends
      const same = lookAt && lookAt.close && close && x != null;
      lookAt = x == null ? null : { x, z, close, t0: same ? lookAt.t0 : performance.now() };
      const scripted = !!(o && (o.az != null || o.el != null));
      if (lookAt && close && scripted) {
        const daz = o.az == null ? 0 : Math.atan2(Math.sin(o.az - want.az), Math.cos(o.az - want.az)); // the shorter way round from the current orbit
        lookAt.shot = { daz, el: o.el ?? CEL }; lookAt.daz = daz; lookAt.k = o.k || 1;
      } else if (lookAt && close && mode === 'world' && !shot) {
        const k = o && o.k > 1 ? o.k : 1;
        lookAt.near = !!(o && o.near);
        lookAt.shot = clearShot(x, z, prev, k, !!(o && o.solo), lookAt.near); lookAt.daz = lookAt.shot.daz;
        if (k > 1) lookAt.k = k;
        if (lookAt.shot.far) { lookAt.near = false; lookAt.k = lookAt.shot.k > 1 ? lookAt.shot.k : undefined; } // no room up close: stood back
      }
      want.el = lookAt && close ? (lookAt.shot ? lookAt.shot.el : CEL) : WEL;
    },
    setNight(on, instant) {
      const from = nightK, to = on ? 1 : 0;
      el.classList.toggle('night', !!on);
      try { if (mb && mb.setNight) mb.setNight(!!on); } catch (err) { console.warn(err); }
      try { if (arenaSet && arenaSet.setNight) arenaSet.setNight(!!on); } catch (err) { console.warn(err); }
      if (instant) { applyNight(to); return Promise.resolve(); }
      return tween(1400, k => applyNight(from + (to - from) * k));
    },
    shake,
    get mode() { return mode; },
    // ---- 地图 ----
    loadMap,
    get mapId() { return mapId; },
    // 地图上的可动布景（喷泉、烟火、药炉冒烟……），由 scenery 的 setState 实现
    sceneState(key, value) { sceneStates[key] = value; try { if (mb && mb.setState) mb.setState(key, value); } catch (err) { console.warn('[scenery] setState', key, err); } },
    setQuality,
    get quality() { return quality; },
    // ---- 对决 ----
    battleStart(units, bo = {}) {
      if (mode !== 'battle') savedView = { el: want.el, az: want.az };
      bshot = null; bhome = false; insets = null;
      for (const e of bents.values()) killEnt(e);
      bents.clear();
      const bySide = { a: units.filter(u => u.side === 'a'), e: units.filter(u => u.side === 'e') };
      for (const side of ['a', 'e']) bySide[side].forEach((u, k) => {
        const [x, z] = slotPos(side, k, bySide[side].length);
        const e = makeEnt(u.id, { ...u, x, z, cls: `b-${side}${u.isMe ? ' me' : ''}` }, arena, true);
        const [ox, oz] = slotPos(side === 'a' ? 'e' : 'a', 0, 1);
        e.face = e.want = Math.atan2(ox - x, oz - z);
        e.home = [x, z];
        e.side = side;
        e.ring = new T.Mesh(selRing, selMat);
        e.ring.visible = false;
        e.ring.position.y = 0.04;
        e.root.add(e.ring);
        const bars = document.createElement('div');
        bars.className = 'b-bars';
        bars.innerHTML = `<i class="hp"><b></b></i>${side === 'a' ? '<i class="mp"><b></b></i>' : ''}`;
        e.tag.append(bars);
        e.hpBar = bars.querySelector('.hp b');
        e.mpBar = bars.querySelector('.mp b');
        bents.set(u.id, e);
      });
      mode = 'battle';
      worldRoot.visible = false;
      arena.visible = true;
      ensureArenaSet();
      if (arenaSet && arenaSet.setNight) try { arenaSet.setNight(nightK > 0.5); } catch { /* 无妨 */ }
      Object.assign(shadowBox, arenaBox);
      fitShadow();
      Object.assign(cam, { tx: 0, ty: 0.3, tz: 0, az: ARENA_AZ + 0.5, el: 0.9, dist: baseDist() * 1.4 });
      void bo;
    },
    battleEnd() {
      bshot = null; bhome = false;
      for (const e of bents.values()) killEnt(e);
      bents.clear();
      freezeUntil = 0;
      trauma = 0;
      mode = 'world';
      worldRoot.visible = true;
      arena.visible = false;
      Object.assign(shadowBox, mapBox);
      fitShadow();
      const me = ents.get('me');
      if (me) Object.assign(cam, { tx: me.x, tz: me.z, dist: baseDist() * 1.3 });
      if (savedView) { want.el = savedView.el; want.az = savedView.az; savedView = null; }
      cam.az += Math.round((want.az - cam.az) / TAU) * TAU;
      shadowDirty = true;
    },
    // Battle shots over the command view, as cuts. 'act': the reverse angle from behind the one being hit, onto the one who
    // acts (her face, coming at the camera), a little off the line so the one in front does not cover her; 'win': low in
    // front of our side for the victory pose; null: back to the command view. Reduced motion keeps the command view.
    battleCam(kind, id, tid) {
      const prev = bshot;
      bshot = null;
      if (mode !== 'battle' || motionOff()) return;
      if (!kind) { if (prev) bhome = true; return; } // back to the command view as a cut too
      if (typeof kind === 'object') { bshot = { ...kind }; return; } // a framing given outright (the test page tunes shots with it)
      const home = e => e.home || [e.x, e.z];
      if (kind === 'win') {
        const us = [...bents.values()].filter(e => e.side === 'a' && !e.ko && e.root.visible);
        if (!us.length) return;
        const R = [Math.cos(ARENA_AZ), -Math.sin(ARENA_AZ)], lat = us.map(e => e.x * R[0] + e.z * R[1]);
        const cx = us.reduce((s, e) => s + e.x, 0) / us.length, cz = us.reduce((s, e) => s + e.z, 0) / us.length;
        // the whole line across an upright phone, with a body's width to spare at each end
        const half = (Math.max(...lat) - Math.min(...lat)) / 2 + 0.75, tf = Math.tan((camera.fov * Math.PI) / 360);
        const dist = clamp(half / (tf * Math.min(1, camera.aspect)), 6.5, 11);
        // look a little below them, so the line stands in the upper half of the picture, clear of the results card; high
        // enough that the foot of the frame stays on the arena's paving (lower, its dark rim and the grass beyond show)
        // ('mid': no card coming, so the line stands mid-screen, between the title at the top and the button at the foot;
        // a wide screen comes in so close that the line reaches the title, so it stands a little lower there)
        bshot = { tx: cx, tz: cz, ty: id === 'mid' ? 0.65 : -0.2 * dist / 10.4 + (camera.aspect > 1 ? 0.5 : 0), az: ARENA_AZ, el: 0.34, dist, snap: true };
        return;
      }
      const a = bents.get(id), t = tid ? bents.get(tid) : null;
      if (!a || !t || a === t) return;
      const [ax, az0] = home(a), [bx, bz] = home(t), dx = bx - ax, dz = bz - az0, L = Math.hypot(dx, dz) || 1;
      const ang = Math.atan2(dx / L, dz / L) + (a.side === 'a' ? 0.35 : -0.35);
      // about two units either side of the action across the screen: an upright phone stands back, a wide window comes closer
      const dist = clamp(2.1 / (Math.tan((camera.fov * Math.PI) / 360) * Math.min(1, camera.aspect)), 6.5, 9.5);
      bshot = { tx: ax + dx * 0.4, tz: az0 + dz * 0.4, ty: 1.2, az: ang, el: 0.3, dist, snap: !prev || prev.az !== ang };
    },
    bars(id, hp, mhp, mp, mmp) {
      const e = bents.get(id);
      if (!e) return;
      e.hpBar.style.width = `${Math.max(0, Math.min(100, (hp / mhp) * 100))}%`;
      e.hpBar.parentElement.classList.toggle('low', hp / mhp < 0.3);
      if (e.mpBar && mmp) e.mpBar.style.width = `${Math.max(0, Math.min(100, (mp / mmp) * 100))}%`;
    },
    selectable(ids) { for (const e of bents.values()) e.ring.visible = !!ids && ids.includes(e.id); },
    // 冲上前出招：预备（压低、右手后撤）→ 出手（腾身前冲、右手前推）→ 落地；返回「回位」函数
    async dash(id, tid) {
      const e = bents.get(id), t = bents.get(tid);
      if (!e || !t) return;
      const [hx, hz] = e.home;
      const tx = hx + (t.x - hx) * 0.55, tz = hz + (t.z - hz) * 0.55;
      const b = e.body;
      armTo(e, [-0.55, 0.25, -0.75, 0.3], 110);
      await animE(e, 110, k => b.scale.set(1 + 0.14 * k, 1 - 0.16 * k, 1 + 0.14 * k), ease.out); // 蓄力：先压低
      armTo(e, [0.35, 0.15, 1.65, 0.1], 160);
      await animE(e, 210, k => { // 冲出：拉长、腾空
        e.x = hx + (tx - hx) * k; e.z = hz + (tz - hz) * k; e.y = Math.sin(Math.PI * k) * 0.28;
        const st = Math.sin(Math.PI * k), c = (1 - k) ** 4;
        b.scale.set(1 - 0.08 * st + 0.14 * c, 1 + 0.18 * st - 0.16 * c, 1 - 0.08 * st + 0.14 * c);
      }, ease.inOut);
      e.y = 0;
      animE(e, 200, k => { const r = ease.back(k); b.scale.set(1.12 - 0.12 * r, 0.88 + 0.12 * r, 1.12 - 0.12 * r); }).then(() => b.scale.set(1, 1, 1)); // 落地一压
      return () => { armBack(e, 300); return animE(e, 280, k => { e.x = tx + (hx - tx) * k; e.z = tz + (hz - tz) * k; e.y = Math.sin(Math.PI * k) * 0.14; }, ease.out).then(() => { e.y = 0; }); };
    },
    // 发一枚书法印：施法的人抬手一推
    orb(id, tid, col, glyph) {
      const e = bents.get(id), t = bents.get(tid);
      if (!e || !t) return Promise.resolve();
      if (e.glb) glbOnce(e, 'cast');
      else armTo(e, [0.2, 0.2, 1.45, 0.25], 140).then(() => setTimeout(() => armBack(e, 320), 260));
      return orb(chest(e), chest(t), col, 430, glyph);
    },
    hit(tid, n, { crit = false, ko = false } = {}) {
      const e = bents.get(tid);
      if (!e) return;
      squint(e, crit ? 420 : 300);
      floatAt(chest(e, new T.Vector3()).setY(headTop(e, 0.05)), crit ? `${n}!` : String(n), crit ? 'crit' : 'dmg');
      feedback(crit ? 'large' : 'medium', e);
      const b = e.body, kb = crit ? 0.32 : 0.22;
      b.scale.set(1.16, 0.84, 1.16);
      if (e.glb) glbOnce(e, 'hit', { fade: 0.05 });
      else armTo(e, [-0.5, 0.75, -0.5, 0.75], 90).then(() => armBack(e, 300));
      animE(e, crit ? 380 : 300, k => {
        const sn = Math.sin(Math.PI * k), r = ease.back(Math.min(1, k * 1.25));
        b.position.z = -sn * kb;
        b.rotation.x = -sn * 0.28;
        b.scale.set(1.16 - 0.16 * r, 0.84 + 0.16 * r, 1.16 - 0.16 * r);
      }).then(() => { b.position.z = 0; b.rotation.x = 0; b.scale.set(1, 1, 1); if (ko) api.ko(tid); });
    },
    heal(tid, n, text) {
      const e = bents.get(tid);
      if (!e) return;
      floatAt(chest(e, new T.Vector3()).setY(headTop(e, 0.05)), text || `+${n}`, 'heal');
      spark(e.x, 0.2, e.z, { n: 12, col: '#9ff0b4', spread: 0.45, rise: 0.5, dur: 850, add: true });
      shock(e.x, e.z, '#8ff0b0', 1.1 * e.s, 520);
      if (e.ko) return;
      const b = e.body;
      e.eyeOver = { v: 2, until: performance.now() + 600 };
      animE(e, 360, k => { const p = Math.sin(Math.PI * k); b.scale.set(1 - 0.06 * p, 1 + 0.1 * p, 1 - 0.06 * p); e.y = p * 0.12; }).then(() => { b.scale.set(1, 1, 1); e.y = 0; });
    },
    text(id, text, cls = 'miss') { const e = bents.get(id); if (e) floatAt(chest(e, new T.Vector3()).setY(headTop(e, 0.1)), text, cls); },
    guard(id) {
      const e = bents.get(id);
      if (!e) return;
      spark(e.x, 0.4, e.z, { n: 12, col: '#ffe08a', spread: 0.55, rise: 0.15, dur: 650, add: true });
      shock(e.x, e.z, '#ffd76a', 0.9 * e.s, 600);
      const b = e.body;
      armTo(e, [1.25, -0.75, 1.25, -0.75], 120).then(() => setTimeout(() => armBack(e, 320), 260)); // 双手交叉护在身前
      animE(e, 420, k => { const p = Math.sin(Math.PI * Math.min(1, k * 2)) * (1 - k); b.scale.set(1 + 0.1 * p, 1 - 0.08 * p, 1 + 0.1 * p); }).then(() => b.scale.set(1, 1, 1));
    },
    wobble(id) {
      const e = bents.get(id);
      if (!e) return;
      squint(e, 500);
      animE(e, 520, k => { e.body.rotation.z = Math.sin(k * Math.PI * 4) * 0.25 * (1 - k); }).then(() => { e.body.rotation.z = 0; });
    },
    // 闪过：往旁边一让
    dodge(id) {
      const e = bents.get(id);
      if (!e) return;
      const sd = Math.random() < 0.5 ? -1 : 1;
      animE(e, 360, k => { const p = Math.sin(Math.PI * k); e.body.position.x = sd * p * 0.35; e.body.rotation.z = -sd * p * 0.18; }, ease.out).then(() => { e.body.position.x = 0; e.body.rotation.z = 0; });
    },
    // 胜方原地蹦两下，面朝镜头，举手笑
    victory(side) {
      let i = 0;
      for (const e of bents.values()) {
        if (e.side !== side || e.ko || !e.root.visible) continue;
        // face where the camera is going (a victory shot cuts in as they turn), not where it was
        const v = bshot || want, ce = Math.cos(v.el), px = v.tx + Math.sin(v.az) * ce * v.dist, pz = v.tz + Math.cos(v.az) * ce * v.dist;
        e.want = Math.atan2(px - e.x, pz - e.z);
        e.happy = true;
        setTimeout(() => {
          if (!bents.has(e.id) || motionOff()) return;
          spark(e.x, 0.9 * e.s, e.z, { n: 10, col: '#ffe08a', spread: 0.6, rise: 0.4, dur: 800, add: true });
          armTo(e, [2.5, 0.35, 2.5, 0.35], 160);
          animE(e, 950, k => {
            const ph = (k * 2) % 1, hop = Math.sin(Math.PI * ph), land = Math.max(0, 1 - ph * 6) + Math.max(0, (ph - 0.85) * 6.6);
            e.y = hop * 0.32;
            e.body.scale.set(1 + 0.1 * land - 0.06 * hop, 1 - 0.12 * land + 0.1 * hop, 1 + 0.1 * land - 0.06 * hop);
          }).then(() => { e.y = 0; e.body.scale.set(1, 1, 1); armBack(e, 400); });
        }, i++ * 90);
      }
    },
    ko(id) {
      const e = bents.get(id);
      if (!e || e.ko) return;
      e.ko = true;
      shake(0.3);
      hitStop(70);
      shock(e.x, e.z, '#ffffff', 1.3 * e.s, 520);
      const b = e.body;
      if (e.kind === 'ghost') { // 打散：转着圈升起、缩没
        spark(e.x, 0.6, e.z, { n: 18, col: '#dfe6ff', spread: 0.9, rise: 0.5, dur: 800, add: true });
        tween(560, k => { b.scale.setScalar(1 - k); b.rotation.y = k * Math.PI * 3; b.position.y = 0.15 + k * 0.7; }, ease.inOut).then(() => { e.root.visible = false; });
      } else { // 仰面倒下，弹两下，扬起一点尘
        armTo(e, [0.35, 0.95, 0.35, 0.95], 300);
        tween(680, k => { b.rotation.x = -k * 1.35; b.position.y = -k * 0.08; b.position.z = -k * 0.1; }, ease.bounce)
          .then(() => spark(e.x, 0.05, e.z, { n: 8, col: '#e6d8bd', spread: 0.6, rise: 0.08, dur: 500 }));
      }
      e.tag.classList.add('ko');
    },
    revive(id) {
      const e = bents.get(id);
      if (!e) return;
      e.ko = false;
      e.happy = false;
      e.eyeOver = null;
      if (e.armOver) e.armOver.k = 0;
      e.root.visible = true;
      e.body.rotation.set(0, 0, 0); e.body.position.set(0, 0, 0); e.body.scale.setScalar(1);
      e.tag.classList.remove('ko');
      spark(e.x, 0.3, e.z, { n: 10, col: '#9ff0b4', spread: 0.4, rise: 0.5, dur: 700, add: true });
    },
    // 测试用：看反馈是否都回到了静止值
    cloudStat: (k, tile) => { const u = CLOUD_U.uCloud.value; if (k != null) cloudSky = k; if (tile) u.z = 1 / tile; return { ok: cloudOk, mats: cloudN, w: +u.w.toFixed(3), sky: cloudSky, x: +u.x.toFixed(3), y: +u.y.toFixed(3), tile: +(1 / u.z).toFixed(1) }; }, // debug: cloud shadow state; k sets the sky factor
    fadeStat: () => { const r = { max: +fadeMs.toFixed(3), avg: +(fadeSum / Math.max(1, fadeCnt)).toFixed(3), n: fadeCnt }; fadeMs = fadeSum = fadeCnt = 0; return r; }, // debug: cost of the occluder fades since the last read
    fx: () => ({ fadeN: fades.length, fadeTris: fades.reduce((n, f) => { let t = 0; if (f.obj) f.obj.traverse(o => { if (o.isMesh && o.geometry) t += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1); }); return n + t; }, 0), trauma: +trauma.toFixed(3), frozen: performance.now() < freezeUntil, tweens: tweens.size, cam: { az: +cam.az.toFixed(3), el: +cam.el.toFixed(3), waz: +want.az.toFixed(3), wel: +want.el.toFixed(3) }, units: [...bents.values()].map(e => ({ id: e.id, anim: e.anim || 0, ko: !!e.ko, sc: e.body.scale.toArray().map(v => +v.toFixed(3)), y: +e.y.toFixed(3), em: e.mats[0].emissiveIntensity })), world: [...ents.values()].map(e => ({ id: e.id, mv: e.moving, anim: e.anim || 0, lean: +(e.lean || 0).toFixed(3), peek: +(e.peek || 0).toFixed(3), rx: +e.body.rotation.x.toFixed(3), sy: +e.body.scale.y.toFixed(3) })), puffs: pool.filter(p => p.on).length }),
    unitScreen(id) { const e = bents.get(id) || ents.get(id); if (!e) return null; tmp.set(e.root.position.x, e.root.position.y + 0.6 * e.s, e.root.position.z); project(tmp, scr); return { x: scr.x, y: scr.y }; },
    pause() { running = false; },
    resume() { if (!running) { running = true; last = performance.now(); requestAnimationFrame(loop); } },
    // debug: while paused, run n frames of ms each on a synthetic clock (a hidden, throttled tab can still be filmed frame by frame);
    // each() is called right after every frame is drawn, while the canvas still holds it
    step(n = 1, ms = 1000 / 30, each) {
      if (running) return false;
      const raf = window.requestAnimationFrame;
      running = true; window.requestAnimationFrame = () => 0;
      try { let t = last; for (let i = 0; i < n; i++) { t += ms; loop(t); if (each) each(i, renderer.domElement); } }
      finally { window.requestAnimationFrame = raf; running = false; }
      return true;
    },
    // 测试页用：帧率、绘制次数、三角数等；镜头档（far 远景 / mid 平常 / near 近景）
    stats: () => ({ fps: +fps.toFixed(1), ms: +frameMs.toFixed(2), calls: info.calls, tris: info.tris, quality, post: !!post, lite: postLite, map: mapId, ents: ents.size + bents.size, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, programs: renderer.info.programs ? renderer.info.programs.length : 0, pr: renderer.getPixelRatio() }),
    view(v) {
      camLift = 0;
      if (v === 'far') { lookAt = null; zoom = 1.7; want.el = 1.05; }
      else if (v === 'near') { const me = ents.get('me'); zoom = 1; if (me) lookAt = { x: me.x, z: me.z, close: true }; want.el = me ? CEL : WEL; }
      else { lookAt = null; zoom = 1; want.el = WEL; }
    },
    orbit(daz = 0, del = 0, kz = 1, lift) { want.az += daz; want.el = clamp(want.el + del, 0.3, 1.3); zoom = clamp(zoom * kz, 0.25, 2.2); if (lift != null) camLift = lift; }, // kz：推拉；lift：注视点抬高（测试页看特写）
    // 测试页查问题用
    debug: () => ({ scene, renderer, camera, ents, bents, mapRoot, mb, post, grade, sun }),
    portraitShot, // tools/gen/por3d.mjs: bust renders for dialogue portraits
    // 离 (x, z) 最近的可走点（测试页摆人用）
    freeNear(x, z) { const [i, j] = nearestFree(ciOf(x), cjOf(z)); return [cxOf(i), czOf(j)]; },
  };
  applyNight(0);
  return api;
}

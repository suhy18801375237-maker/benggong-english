// Water life: mandarin ducks paddling in pairs on open water, and dragonflies darting over lotus and reeds.
// Ducks: the drake leads and the duck keeps a little behind and beside him. They cruise between points of open
// water (from the water map that waterfx.js builds: distance to the shore and to anything standing in the water),
// drift and look around, now and then tip forward to dabble (a ring spreads where the bill went in), pull a soft
// V wake, and paddle off when the player comes to the water's edge right next to them.
// Drake: red bill, white crescent behind the eye, green crown, a blue-green crest with a copper tip, orange cheek
// ruff, purple breast with a white and a black bar, buff flanks and the two orange sail feathers on the back.
// Duck: grey-brown and speckled, a white ring round the eye and a white stripe behind it.
// Dragonflies (red and blue): hover, dart, hover again, settle on a lotus flower, a lotus leaf or a reed head
// (spots recorded by the scenery builders via B.perch) with the wings held out flat, and dart off when someone
// comes close. Ducks and dragonflies are out in the daytime only.
// Usage: const wl = createWaterLife(T, scene); after a map loads wl.setMap(id, perches, low, { bounds, anchor }); once
// the water map is ready wl.setWater(map); every frame wl.update(dt, now, nightK, reduced, active, ents)
// (dt in seconds, now in ms; ents is the world's Map of people, values with x, z, hidden, root; key 'me' is the player)
const TAU = Math.PI * 2;
const NONE = new Set(['lenggong']); // the cold palace has no pond life
const PAIRS = { yingtai: 2, yuanming: 1, hougong: 1 }; // duck pairs per map (low quality: one pair at most)
const FLIES = { yingtai: 6, hougong: 3 }; // dragonflies per map; any other map with perches gets two
const SD = 1.15, SF = 1.25; // duck and dragonfly size (a little bigger than life, to read next to the chibi people)

// one vertex-coloured geometry from many parts: [geometry, colour, x, y, z, sx, sy, sz, rx, ry, rz]
function bake(T, parts) {
  const P = [], N = [], C = [], m = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), v = new T.Vector3(), s = new T.Vector3(), col = new T.Color();
  for (const [geo, hex, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0] of parts) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.applyMatrix4(m.compose(v.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), s.set(sx, sy, sz)));
    col.set(hex);
    const p = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(n.getX(i), n.getY(i), n.getZ(i)); C.push(col.r, col.g, col.b); }
    g.dispose();
  }
  const out = new T.BufferGeometry();
  out.setAttribute('position', new T.Float32BufferAttribute(P, 3));
  out.setAttribute('normal', new T.Float32BufferAttribute(N, 3));
  out.setAttribute('color', new T.Float32BufferAttribute(C, 3));
  out.computeBoundingSphere();
  return out;
}
// small dots on an ellipsoid's surface (both sides): centre c, radii r, azimuth and elevation ranges
function dots(S, list, col, c, r, n, a0, a1, e0, e1, size, seed) {
  let k = seed;
  const rnd = () => ((k = (k * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < n; i++) {
    const a = a0 + (a1 - a0) * rnd(), el = e0 + (e1 - e0) * rnd();
    for (const sx of [-1, 1]) list.push([S, col, sx * r[0] * Math.cos(el) * Math.cos(a) * 1.01, c[1] + r[1] * Math.sin(el) * 1.01, c[2] + r[2] * Math.cos(el) * Math.sin(a) * 1.01, size, size * 0.8, size]);
  }
}

// ---- duck models: facing +z, waterline at y = 0; the head is its own mesh, hinged at the top of the neck ----
const NECK = [0, 0.165, 0.11];
function drake(S, C) {
  const body = [
    [S, '#c99a60', 0, 0.055, -0.02, 0.1, 0.07, 0.175], // buff flanks
    [S, '#4b473a', 0, 0.093, -0.055, 0.074, 0.042, 0.145], // dark back
    [S, '#5a3551', 0, 0.078, 0.09, 0.08, 0.077, 0.085], // purple breast
    [S, '#f3efe6', 0.066, 0.083, 0.05, 0.016, 0.052, 0.02, 0, 0, -0.12], // a white bar and a black bar each side of the breast
    [S, '#f3efe6', -0.066, 0.083, 0.05, 0.016, 0.052, 0.02, 0, 0, 0.12],
    [S, '#1d1a1c', 0.073, 0.082, 0.028, 0.013, 0.05, 0.012, 0, 0, -0.12],
    [S, '#1d1a1c', -0.073, 0.082, 0.028, 0.013, 0.05, 0.012, 0, 0, 0.12],
    [S, '#efe8da', 0, 0.045, -0.165, 0.06, 0.04, 0.05], // white under the tail
    [C, '#3a372f', 0, 0.09, -0.215, 0.045, 0.1, 0.02, -Math.PI / 2 + 0.25, 0, 0], // flat tail fan, tilted up
    [S, '#e2742a', 0.046, 0.148, -0.07, 0.011, 0.062, 0.05, -0.3, 0, -0.3], // the orange sails
    [S, '#e2742a', -0.046, 0.148, -0.07, 0.011, 0.062, 0.05, -0.3, 0, 0.3],
    [S, '#b9561e', 0.05, 0.13, -0.075, 0.012, 0.04, 0.044, -0.3, 0, -0.3],
    [S, '#b9561e', -0.05, 0.13, -0.075, 0.012, 0.04, 0.044, -0.3, 0, 0.3],
    [S, '#d76a28', 0, 0.135, 0.1, 0.05, 0.062, 0.05], // orange neck ruff
  ];
  const head = [
    [S, '#e08a3c', 0, 0.04, 0.025, 0.056, 0.055, 0.062], // orange face and cheeks
    [S, '#2b5946', 0, 0.066, 0.016, 0.052, 0.036, 0.062], // green crown
    [S, '#2d4c66', 0, 0.058, -0.05, 0.036, 0.044, 0.06, -0.55, 0, 0], // crest sweeping back and down
    [S, '#b3442b', 0, 0.035, -0.092, 0.026, 0.03, 0.034, -0.4, 0, 0], // its copper tip
    [S, '#fbf8f1', 0.04, 0.058, -0.004, 0.02, 0.025, 0.056, -0.15, 0.22, 0], // white crescent behind each eye
    [S, '#fbf8f1', -0.04, 0.058, -0.004, 0.02, 0.025, 0.056, -0.15, -0.22, 0],
    [S, '#16110f', 0.047, 0.053, 0.046, 0.011, 0.011, 0.011], // eyes
    [S, '#16110f', -0.047, 0.053, 0.046, 0.011, 0.011, 0.011],
    [C, '#d43b32', 0, 0.033, 0.1, 0.02, 0.058, 0.014, Math.PI / 2, 0, 0], // red bill
    [S, '#f1e3d3', 0, 0.031, 0.128, 0.009, 0.007, 0.009], // pale nail at its tip
  ];
  return { body, head };
}
function hen(S, C) {
  const body = [
    [S, '#8e7b65', 0, 0.055, -0.02, 0.098, 0.068, 0.17],
    [S, '#6b5b4a', 0, 0.09, -0.055, 0.072, 0.04, 0.14],
    [S, '#9d8a73', 0, 0.074, 0.088, 0.078, 0.074, 0.082],
    [S, '#ece5d8', 0, 0.045, -0.16, 0.058, 0.038, 0.048],
    [C, '#574b3f', 0, 0.085, -0.21, 0.042, 0.09, 0.018, -Math.PI / 2 + 0.25, 0, 0],
    [S, '#8f8a84', 0, 0.133, 0.1, 0.047, 0.06, 0.048], // grey neck
  ];
  dots(S, body, '#dccfb9', [0, 0.055, -0.02], [0.098, 0.068, 0.17], 9, -0.9, 0.7, 0.05, 0.75, 0.009, 7);
  dots(S, body, '#d3c4ab', [0, 0.074, 0.088], [0.078, 0.074, 0.082], 5, 0.4, 1.3, -0.1, 0.6, 0.008, 19);
  const head = [
    [S, '#8f8a85', 0, 0.04, 0.025, 0.054, 0.053, 0.06],
    [S, '#6f6a66', 0, 0.064, 0.012, 0.05, 0.033, 0.058],
    [S, '#6f6a66', 0, 0.045, -0.04, 0.026, 0.03, 0.04, -0.6, 0, 0], // short crest
    [S, '#ece6dc', 0, 0.012, 0.045, 0.034, 0.026, 0.034], // pale throat
    [S, '#f6f3ec', 0.047, 0.054, 0.043, 0.011, 0.012, 0.012], // white ring round each eye
    [S, '#f6f3ec', -0.047, 0.054, 0.043, 0.011, 0.012, 0.012],
    [S, '#f6f3ec', 0.047, 0.053, 0.008, 0.007, 0.006, 0.032, 0, 0.15, 0], // and the thin stripe behind it
    [S, '#f6f3ec', -0.047, 0.053, 0.008, 0.007, 0.006, 0.032, 0, -0.15, 0],
    [S, '#16110f', 0.053, 0.054, 0.046, 0.009, 0.009, 0.009],
    [S, '#16110f', -0.053, 0.054, 0.046, 0.009, 0.009, 0.009],
    [C, '#6d6560', 0, 0.033, 0.098, 0.018, 0.054, 0.013, Math.PI / 2, 0, 0],
    [S, '#d9a39a', 0, 0.031, 0.124, 0.008, 0.006, 0.008],
  ];
  return { body, head };
}
// dragonfly body, facing +z, origin at the middle of the thorax
function flyParts(S, thx, abd, eye) {
  const p = [
    [S, thx, 0, 0, 0, 0.016, 0.017, 0.026], // thorax
    [S, eye, 0.0105, 0.004, 0.031, 0.0125, 0.0125, 0.012], // big eyes
    [S, eye, -0.0105, 0.004, 0.031, 0.0125, 0.0125, 0.012],
    [S, thx, 0, -0.003, 0.027, 0.011, 0.01, 0.01], // face
    [S, abd, 0, -0.002, -0.078, 0.0068, 0.0068, 0.062], // long thin abdomen
    [S, '#1c1a1a', 0, -0.002, -0.137, 0.0056, 0.0056, 0.012], // dark tip
  ];
  for (const z of [-0.035, -0.06, -0.085, -0.11]) p.push([S, '#2a1d1a', 0, -0.002, z, 0.0072, 0.0072, 0.0035]); // segment rings
  return p;
}
// the wake: a soft V of small curved crests spreading back from the duck's breast and fading within a body length
// or two, over a faint blurred arm, with a little bow wave at the apex (bottom middle of the canvas = the breast)
function wakeTex(T) {
  const cv = document.createElement('canvas');
  cv.width = 128; cv.height = 256;
  const g = cv.getContext('2d'), AX = 64, AY = 226;
  g.lineCap = 'round';
  g.filter = 'blur(3px)';
  for (const sd of [-1, 1]) {
    const gr = g.createLinearGradient(0, AY, 0, AY - 190);
    gr.addColorStop(0, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.strokeStyle = gr; g.lineWidth = 7;
    g.beginPath(); g.moveTo(AX, AY); g.quadraticCurveTo(AX + sd * 22, AY - 110, AX + sd * 52, AY - 190); g.stroke();
  }
  g.filter = 'blur(1.4px)';
  for (const sd of [-1, 1]) for (let i = 0; i < 9; i++) {
    const t = (i + 0.6) / 9, a = 0.75 * Math.pow(1 - t, 1.6);
    const x = AX + sd * (6 + 46 * t * (0.55 + 0.45 * t)), y = AY - 190 * t, L = 6 + 12 * t;
    g.strokeStyle = `rgba(255,255,255,${(a * 0.8).toFixed(3)})`; g.lineWidth = 3 - 1.2 * t;
    g.beginPath(); g.moveTo(x - sd * L * 0.25, y - L * 0.55); g.quadraticCurveTo(x + sd * L * 0.35, y, x - sd * L * 0.1, y + L * 0.6); g.stroke();
  }
  g.filter = 'blur(2px)';
  const rg = g.createRadialGradient(AX, AY, 1, AX, AY, 18);
  rg.addColorStop(0, 'rgba(255,255,255,0.6)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = rg; g.beginPath(); g.arc(AX, AY, 18, 0, TAU); g.fill();
  const t = new T.CanvasTexture(cv);
  t.colorSpace = T.SRGBColorSpace;
  return t;
}
// a dragonfly wing seen from above: clear membrane, dark leading edge, fine veins, a dark spot near the tip.
// u runs from the root (0) to the tip (1), v from the trailing edge (0) to the leading edge (1)
function wingTex(T) {
  const cv = document.createElement('canvas');
  cv.width = 128; cv.height = 32;
  const g = cv.getContext('2d');
  const outline = () => { g.beginPath(); g.moveTo(2, 9); g.lineTo(118, 7); g.quadraticCurveTo(127, 9, 124, 16); g.quadraticCurveTo(76, 30, 2, 22); g.closePath(); };
  outline();
  const gr = g.createLinearGradient(0, 0, 128, 0);
  gr.addColorStop(0, 'rgba(214,232,250,0.55)'); gr.addColorStop(0.6, 'rgba(236,244,255,0.36)'); gr.addColorStop(1, 'rgba(250,246,236,0.3)');
  g.fillStyle = gr; g.fill();
  g.save(); outline(); g.clip();
  g.strokeStyle = 'rgba(70,78,88,0.4)'; g.lineWidth = 0.8;
  for (const y of [11, 14.5, 18, 21]) { g.beginPath(); g.moveTo(2, y); g.quadraticCurveTo(64, y + 1.5, 124, 10 + (y - 11) * 0.45); g.stroke(); }
  for (let x = 10; x < 120; x += 7) { g.beginPath(); g.moveTo(x, 7); g.lineTo(x + 2, 26); g.stroke(); }
  g.restore();
  g.strokeStyle = 'rgba(48,52,60,0.9)'; g.lineWidth = 1.6;
  g.beginPath(); g.moveTo(2, 9); g.lineTo(118, 7); g.stroke();
  g.fillStyle = 'rgba(40,30,28,0.92)'; g.fillRect(103, 6.5, 9, 3.5); // pterostigma
  const t = new T.CanvasTexture(cv);
  t.colorSpace = T.SRGBColorSpace;
  return t;
}
// one side's pair of wings, flat in xz: from x 0 (the hinge) to x 1 (the tip), forewing in front, hindwing behind
function wingGeo(T, side) {
  const P = [], U = [], I = [];
  const quad = (z0, z1) => { const b = P.length / 3; P.push(0, 0, z0, side, 0, z0, side, 0, z1, 0, 0, z1); U.push(0, 0, 1, 0, 1, 1, 0, 1); I.push(b, b + 1, b + 2, b, b + 2, b + 3); };
  quad(-0.02, 0.2); quad(-0.27, -0.03);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(P, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(U, 2));
  g.setIndex(I);
  g.computeVertexNormals();
  return g;
}

export function createWaterLife(T, scene) {
  const root = new T.Group();
  root.name = 'waterlife';
  scene.add(root);
  const S = new T.SphereGeometry(1, 12, 9), C = new T.ConeGeometry(1, 1, 10);
  const MAXD = 6, MAXF = 8;
  const duckMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0 });
  const models = [drake(S, C), hen(S, C)].map(m => ({ body: bake(T, m.body), head: bake(T, m.head) }));
  const dBody = models.map(m => new T.InstancedMesh(m.body, duckMat, MAXD));
  const dHead = models.map(m => new T.InstancedMesh(m.head, duckMat, MAXD));
  const wTex = wakeTex(T), wGeo = new T.PlaneGeometry(0.7, 1.1).rotateX(-Math.PI / 2).translate(0, 0, -0.29);
  const wake = new T.InstancedMesh(wGeo, new T.MeshBasicMaterial({ map: wTex, transparent: true, depthWrite: false, blending: T.AdditiveBlending }), MAXD);
  wake.renderOrder = 6;
  const ringGeo = new T.RingGeometry(0.8, 1, 28).rotateX(-Math.PI / 2);
  const rings = [0, 1, 2, 3].map(() => { const r = new T.Mesh(ringGeo, new T.MeshBasicMaterial({ color: '#eefaff', transparent: true, depthWrite: false, opacity: 0 })); r.visible = false; r.renderOrder = 6; root.add(r); return { r, t0: 0 }; });
  const flyMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.25 });
  const fBody = [bake(T, flyParts(S, '#9c3a2a', '#d8392b', '#8a2418')), bake(T, flyParts(S, '#3f7f45', '#2c78b8', '#2f6f8f'))].map(g => new T.InstancedMesh(g, flyMat, MAXF));
  const fwTex = wingTex(T), fwMat = new T.MeshBasicMaterial({ map: fwTex, transparent: true, depthWrite: false, side: T.DoubleSide });
  const fwR = new T.InstancedMesh(wingGeo(T, 1), fwMat, MAXF), fwL = new T.InstancedMesh(wingGeo(T, -1), fwMat, MAXF);
  const all = [...dBody, ...dHead, wake, ...fBody, fwR, fwL];
  for (const m of all) { m.frustumCulled = false; m.count = 0; m.castShadow = false; m.receiveShadow = false; root.add(m); }
  wake.setColorAt(0, new T.Color(0, 0, 0));

  const rnd = Math.random;
  let ducks = [], flies = [], perches = [], wm = null, mapId = '', low = false, area = null;
  const mB = new T.Matrix4(), mH = new T.Matrix4(), mR = new T.Matrix4(), mW = new T.Matrix4(), mS = new T.Matrix4();
  const q = new T.Quaternion(), e = new T.Euler(0, 0, 0, 'YXZ'), e2 = new T.Euler(0, 0, 0, 'YXZ'), p = new T.Vector3(), sv = new T.Vector3(), v3 = new T.Vector3(), col = new T.Color();

  // ---- the water map: which body of water a cell belongs to, how far it is from the shore and from things in it ----
  function cell(x, z) {
    if (!wm) return -1;
    const i = Math.floor((x - wm.X0) * wm.ppu), j = Math.floor((z - wm.Z0) * wm.ppu);
    if (i < 0 || j < 0 || i >= wm.W || j >= wm.H) return -1;
    return j * wm.W + i;
  }
  function good(x, z, b) {
    const k = cell(x, z);
    if (k < 0 || wm.body[k] !== b) return false;
    return (wm.data[k * 4] / 255) * wm.RMAX > 0.55 && (wm.data[k * 4 + 1] / 255) * wm.DMAX > 0.45;
  }
  let pts = [];
  function pickWater(d) {
    const list = pts[d.b];
    if (!list || !list.length) return;
    for (let n = 0; n < 8; n++) {
      const q2 = list[Math.floor(rnd() * list.length)], dd = Math.hypot(q2[0] - d.x, q2[1] - d.z);
      if ((dd > 1.2 && dd < 6) || n === 7) { d.tx = q2[0]; d.tz = q2[1]; break; }
    }
    d.retarget = performance.now() + 9000 + rnd() * 9000;
  }

  function clear() {
    ducks = []; flies = []; perches = []; pts = []; wm = null;
    for (const m of all) m.count = 0;
    for (const r of rings) r.r.visible = false;
  }
  // o.bounds {x0, x1, z0, z1}: the walkable map; o.anchor [x, z]: where play starts. On a big lake the ducks keep to
  // the water within 9 m of the anchor, where the camera will see them, and never leave the map's bounds
  function setMap(id, pr, lw, o = {}) {
    clear();
    mapId = id; low = !!lw; area = o;
    if (NONE.has(id) || !pr || pr.length < 3) return;
    for (let i = 0; i + 2 < pr.length; i += 3) perches.push({ x: pr[i], y: pr[i + 1], z: pr[i + 2], busy: false });
    let n = FLIES[id] ?? (perches.length >= 3 ? 2 : 0);
    if (low) n = Math.ceil(n / 2);
    n = Math.min(n, MAXF, perches.length);
    for (let i = 0; i < n; i++) {
      const home = Math.floor(rnd() * perches.length), h = perches[home];
      const f = { kind: i % 3 === 1 ? 1 : 0, home, x: h.x, y: h.y + 0.4, z: h.z, yaw: rnd() * TAU, pitch: 0, st: 'hover', t: rnd() * 2, tgt: null, darts: 2, ph: rnd() * TAU, perch: -1, vx: 0, vy: 0, vz: 0 };
      f.tgt = hoverPoint(f); f.x = f.tgt.x; f.y = f.tgt.y; f.z = f.tgt.z;
      if (!h.busy && rnd() < 0.5) { f.perch = home; h.busy = true; f.st = 'perch'; f.t = 2 + rnd() * 6; f.x = h.x; f.y = h.y; f.z = h.z; }
      flies.push(f);
    }
  }
  function setWater(map) {
    wm = map; ducks = []; pts = [];
    if (!wm || NONE.has(mapId)) return;
    const want = Math.min(low ? 1 : 2, PAIRS[mapId] || 0);
    if (!want) return;
    const step = Math.max(1, Math.round(wm.ppu * 0.3));
    for (let j = 0; j < wm.H; j += step) for (let i = 0; i < wm.W; i += step) {
      const k = j * wm.W + i, b = wm.body[k];
      if (b < 0) continue;
      const x = wm.X0 + (i + 0.5) / wm.ppu, z = wm.Z0 + (j + 0.5) / wm.ppu;
      const bd = area && area.bounds;
      if (bd && (x < bd.x0 + 0.3 || x > bd.x1 - 0.3 || z < bd.z0 + 0.3 || z > bd.z1 - 0.3)) continue;
      if (good(x, z, b)) (pts[b] || (pts[b] = [])).push([x, z]);
    }
    const cellA = (step * step) / (wm.ppu * wm.ppu), an = area && area.anchor;
    if (an) pts = pts.map(l => (l && l.length * cellA > 60 ? l.filter(q2 => Math.hypot(q2[0] - an[0], q2[1] - an[1]) < 9) : l));
    const bodies = pts.map((l, b) => ({ b, a: l ? l.length * cellA : 0 })).filter(o => o.a > 5).sort((a, b) => b.a - a.a);
    if (!bodies.length) return;
    for (let k = 0; k < want; k++) {
      const bo = bodies[k % bodies.length];
      if (k > 0 && bo.a < 30 * k) break; // a second pair only on a big lake
      const list = pts[bo.b], y = wm.ys[bo.b];
      let s0 = list[Math.floor(rnd() * list.length)];
      for (let n = 0; n < 20 && ducks.some(o => Math.hypot(o.x - s0[0], o.z - s0[1]) < 3.5); n++) s0 = list[Math.floor(rnd() * list.length)];
      const h = rnd() * TAU;
      const mk = (kind, lead, dx, dz) => ({ kind, b: bo.b, x: s0[0] + dx, z: s0[1] + dz, y, h, v: 0, cruise: 0.11 + rnd() * 0.05, tx: s0[0], tz: s0[1], retarget: 0, lead, side: rnd() < 0.5 ? -1 : 1,
        ph: rnd() * TAU, idleUntil: 0, nextIdle: performance.now() + 2000 + rnd() * 6000, look: 0, lookTo: 0, lookT: 0, dab: -1, nextDab: performance.now() + 3000 + rnd() * 8000, ring: false, flee: 0, turn: 0 });
      const m = mk(0, null, 0, 0);
      pickWater(m);
      const f = mk(1, m, -Math.sin(h) * 0.6, -Math.cos(h) * 0.6);
      if (!good(f.x, f.z, f.b)) { f.x = m.x; f.z = m.z - 0.3; }
      ducks.push(m, f);
    }
  }

  // ---- dragonflies ----
  function hoverPoint(f) {
    const h = perches[f.home], a = rnd() * TAU, d = 0.3 + rnd() * 1.2;
    return { x: h.x + Math.cos(a) * d, z: h.z + Math.sin(a) * d, y: h.y + 0.2 + rnd() * 0.5 };
  }
  function freePerch(f) {
    const near = [];
    perches.forEach((o, i) => { if (!o.busy && Math.hypot(o.x - f.x, o.z - f.z) < 2.4) near.push(i); });
    if (!near.length) return -1;
    return near[Math.floor(rnd() * near.length)];
  }
  function threat(ents, x, z, rMe, rOther) {
    if (!ents) return null;
    let best = null, bd = 1e9;
    for (const [key, en] of ents) {
      if (!en || en.hidden || !en.root || en.root.visible === false || !Number.isFinite(en.x)) continue;
      const d = Math.hypot(en.x - x, en.z - z);
      if (d < (key === 'me' ? rMe : rOther) && d < bd) { bd = d; best = en; }
    }
    return best;
  }
  function stepFly(f, dt, now, reduced, ents) {
    const thr = threat(ents, f.x, f.z, 1.5, 1.0);
    if (reduced) { // reduced motion: they rest on the plants, wings still
      if (f.st !== 'perch') {
        const i = perches[f.home].busy ? freePerch(f) : f.home;
        if (i >= 0) { const o = perches[i]; o.busy = true; f.perch = i; f.x = o.x; f.y = o.y; f.z = o.z; f.st = 'perch'; f.t = 5; }
      }
      return;
    }
    if (f.st === 'perch') {
      f.t -= dt;
      if (thr || f.t <= 0) {
        perches[f.perch].busy = false; f.perch = -1;
        f.st = 'dart'; f.darts = 2 + Math.floor(rnd() * 4); f.tgt = hoverPoint(f);
        if (thr) { const a = Math.atan2(f.x - thr.x, f.z - thr.z); f.tgt = { x: f.x + Math.sin(a) * 1.6, z: f.z + Math.cos(a) * 1.6, y: f.y + 0.5 + rnd() * 0.4 }; }
        f.vy = 0.8;
      }
      return;
    }
    if (f.st === 'hover') {
      f.t -= dt;
      if (thr) { const a = Math.atan2(f.x - thr.x, f.z - thr.z) + (rnd() - 0.5); f.tgt = { x: f.x + Math.sin(a) * 1.5, z: f.z + Math.cos(a) * 1.5, y: f.y + 0.2 }; f.st = 'dart'; }
      else if (f.t <= 0) {
        if (f.darts > 0) { f.darts--; f.tgt = hoverPoint(f); f.st = 'dart'; }
        else { const i = freePerch(f); if (i >= 0) { f.perch = i; perches[i].busy = true; const o = perches[i]; f.tgt = { x: o.x, y: o.y, z: o.z }; f.st = 'land'; } else { f.darts = 2; f.t = 0.6; } }
      }
    }
    const tg = f.tgt, dx = tg.x - f.x, dy = tg.y - f.y, dz = tg.z - f.z, d = Math.hypot(dx, dy, dz) || 1e-4;
    if (f.st === 'hover') { // hold the spot with a little drift
      const k = Math.min(1, dt * 3);
      f.x += (tg.x + Math.sin(now * 0.0031 + f.ph) * 0.03 - f.x) * k;
      f.y += (tg.y + Math.sin(now * 0.0047 + f.ph * 2) * 0.02 - f.y) * k;
      f.z += (tg.z + Math.cos(now * 0.0027 + f.ph) * 0.03 - f.z) * k;
      f.pitch += (-0.12 - f.pitch) * Math.min(1, dt * 6);
      return;
    }
    // dart or land: fast and straight, braking near the target
    const vmax = f.st === 'land' ? 1.1 : 2.6, sp = Math.min(vmax, d * 4 + 0.15);
    const k = Math.min(1, dt * 9);
    f.vx += ((dx / d) * sp - f.vx) * k; f.vy += ((dy / d) * sp - f.vy) * k; f.vz += ((dz / d) * sp - f.vz) * k;
    f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt;
    const hs = Math.hypot(f.vx, f.vz);
    if (hs > 0.1) { let da = Math.atan2(f.vx, f.vz) - f.yaw; da = Math.atan2(Math.sin(da), Math.cos(da)); f.yaw += da * Math.min(1, dt * 12); }
    f.pitch += (Math.min(0.25, hs * 0.08) - f.pitch) * Math.min(1, dt * 8);
    if (d < 0.03) {
      f.vx = f.vy = f.vz = 0;
      if (f.st === 'land') { f.st = 'perch'; f.t = 3 + rnd() * 7; f.x = tg.x; f.y = tg.y; f.z = tg.z; f.pitch = 0; }
      else { f.st = 'hover'; f.t = 0.4 + rnd() * 1.6; }
    }
  }

  // ---- ducks ----
  function stepDuck(d, dt, now, reduced, ents) {
    const L = d.lead;
    const idle = L ? now < L.idleUntil : now < d.idleUntil;
    if (!L) {
      if (!idle && now > d.nextIdle) { d.idleUntil = now + 3000 + rnd() * 5000; d.nextIdle = d.idleUntil + 7000 + rnd() * 12000; }
      if (now > d.retarget || Math.hypot(d.tx - d.x, d.tz - d.z) < 0.3) pickWater(d);
      const thr = threat(ents, d.x, d.z, 1.7, 0); // the player at the water's edge right by them: paddle away
      if (thr && now > d.flee) {
        const a = Math.atan2(d.x - thr.x, d.z - thr.z), list = pts[d.b] || [];
        let best = null, bs = -1e9;
        for (let n = 0; n < 12 && list.length; n++) { const o = list[Math.floor(rnd() * list.length)], s = Math.cos(Math.atan2(o[0] - d.x, o[1] - d.z) - a) * 2 - Math.abs(Math.hypot(o[0] - d.x, o[1] - d.z) - 2.5); if (s > bs) { bs = s; best = o; } }
        if (best) { d.tx = best[0]; d.tz = best[1]; d.retarget = now + 8000; }
        d.flee = now + 2500; d.idleUntil = 0;
      }
    }
    let tx = d.tx, tz = d.tz, want;
    if (L) { // the duck keeps behind and beside the drake, never closer than a body length
      tx = L.x - Math.sin(L.h) * 0.6 + Math.cos(L.h) * 0.28 * d.side; tz = L.z - Math.cos(L.h) * 0.6 - Math.sin(L.h) * 0.28 * d.side;
      if (!good(tx, tz, d.b)) { tx = L.x; tz = L.z; }
      const gap = Math.hypot(tx - d.x, tz - d.z), near = Math.hypot(L.x - d.x, L.z - d.z);
      want = idle && gap < 0.4 ? 0.015 : Math.min(0.3, gap * 0.7);
      if (near < 0.55) { want = Math.min(want, 0.03); if (near < 0.45) { const a = Math.atan2(d.x - L.x, d.z - L.z); tx = d.x + Math.sin(a); tz = d.z + Math.cos(a); want = 0.06; } }
    } else want = now < d.flee ? 0.3 : idle ? 0.015 : d.cruise;
    if (reduced) want *= 0.5;
    const ax = d.x + Math.sin(d.h) * 0.32, az = d.z + Math.cos(d.h) * 0.32;
    let boost = 0;
    if (!good(ax, az, d.b)) { if (!L && !d.blocked) pickWater(d); d.blocked = true; boost = 1.4; want *= 0.5; } else d.blocked = false;
    let da = Math.atan2(tx - d.x, tz - d.z) - d.h;
    da = Math.atan2(Math.sin(da), Math.cos(da));
    const turn = want > 0.03 || boost ? Math.max(-1, Math.min(1, da)) * (1.3 + boost) * dt : 0;
    d.h += turn;
    d.turn += (turn / Math.max(dt, 1e-3) - d.turn) * Math.min(1, dt * 3);
    d.v += (want - d.v) * Math.min(1, dt * 1.4);
    const nx = d.x + Math.sin(d.h) * d.v * dt, nz = d.z + Math.cos(d.h) * d.v * dt;
    if (good(nx, nz, d.b) || !good(d.x, d.z, d.b)) { d.x = nx; d.z = nz; }
    // looking about, and dabbling when they drift
    if (now > d.lookT) { d.lookTo = idle ? (rnd() - 0.5) * 1.5 : (rnd() - 0.5) * 0.4; d.lookT = now + 700 + rnd() * 1800; }
    d.look += (d.lookTo - d.look) * Math.min(1, dt * 5);
    if (d.dab < 0 && idle && !reduced && now > d.nextDab) { d.dab = 0; d.ring = false; d.lookTo = 0; }
    if (d.dab >= 0) { d.dab += dt / 1.8; if (d.dab >= 1) { d.dab = -1; d.nextDab = now + 2500 + rnd() * 7000; } }
  }
  const ease = k => k * k * (3 - 2 * k);
  function dabK(d) { if (d.dab < 0) return 0; const k = d.dab; return k < 0.25 ? ease(k / 0.25) : k < 0.72 ? 1 : 1 - ease((k - 0.72) / 0.28); }

  function update(dt, now, nightK, reduced, active, ents) {
    const showD = active && ducks.length > 0 && nightK < 0.6, showF = active && flies.length > 0 && nightK < 0.45;
    root.visible = showD || showF;
    if (!root.visible) { for (const r of rings) r.r.visible = false; return; }
    dt = Math.min(dt, 0.05);
    // ducks
    const n = [0, 0];
    if (showD) {
      for (const d of ducks) {
        stepDuck(d, dt, now, reduced, ents);
        const dk = dabK(d), bob = reduced ? 0 : Math.sin(now * 0.0021 + d.ph) * 0.004;
        e.set(dk * 0.35, d.h, Math.sin(now * 0.0017 + d.ph) * 0.03 - Math.max(-0.12, Math.min(0.12, d.turn * 0.12)));
        q.setFromEuler(e);
        mB.compose(p.set(d.x, d.y + bob - dk * 0.01, d.z), q, sv.setScalar(SD));
        dBody[d.kind].setMatrixAt(n[d.kind], mB);
        mH.makeTranslation(NECK[0], NECK[1], NECK[2]);
        mR.makeRotationFromEuler(e2.set(dk * 1.35 + (d.kind ? 0.05 : 0), d.look, 0));
        mH.multiply(mR).premultiply(mB);
        dHead[d.kind].setMatrixAt(n[d.kind], mH);
        if (dk > 0.85 && !d.ring) { // the bill goes in: a ring spreads from there
          d.ring = true;
          v3.set(0, 0.031, 0.128).applyMatrix4(mH);
          const r = rings.find(o => !o.r.visible);
          if (r) { r.r.position.set(v3.x, d.y + 0.006, v3.z); r.t0 = now; r.r.visible = true; }
        }
        const i = ducks.indexOf(d);
        e.set(0, d.h, 0); q.setFromEuler(e);
        mW.compose(p.set(d.x, d.y + 0.005, d.z), q, sv.set(SD * (0.8 + Math.min(0.3, d.v * 1.5)), 1, SD * (0.55 + Math.min(0.5, d.v * 2.5))));
        wake.setMatrixAt(i, mW);
        wake.setColorAt(i, col.setScalar(Math.min(1, d.v / 0.12) * 0.5 * (1 - nightK)));
        n[d.kind]++;
      }
      wake.count = ducks.length;
      wake.instanceMatrix.needsUpdate = true;
      if (wake.instanceColor) wake.instanceColor.needsUpdate = true;
    } else wake.count = 0;
    for (let k = 0; k < 2; k++) { dBody[k].count = dHead[k].count = showD ? n[k] : 0; dBody[k].instanceMatrix.needsUpdate = dHead[k].instanceMatrix.needsUpdate = true; }
    for (const r of rings) {
      if (!r.r.visible) continue;
      const k = (now - r.t0) / 1500;
      if (k >= 1 || !showD) { r.r.visible = false; continue; }
      r.r.scale.setScalar(0.04 + 0.2 * k);
      r.r.material.opacity = 0.5 * (1 - k) * (1 - 0.6 * nightK);
    }
    // dragonflies
    const m = [0, 0];
    if (showF) {
      flies.forEach((f, i) => {
        stepFly(f, dt, now, reduced, ents);
        e.set(f.st === 'perch' ? 0 : f.pitch, f.yaw, 0);
        q.setFromEuler(e);
        const lift = f.st === 'perch' ? 0.014 : 0;
        mB.compose(p.set(f.x, f.y + lift, f.z), q, sv.setScalar(SF));
        fBody[f.kind].setMatrixAt(m[f.kind]++, mB);
        // wings: a blur of fast strokes in the air, held flat (a touch drooped) at rest
        const flying = f.st !== 'perch' && !reduced, a = flying ? 0.42 * Math.sin(now * 0.153 + f.ph) : -0.05;
        mS.makeScale(0.11, 0.11, 0.11);
        mW.makeTranslation(0, 0.012, 0.004).premultiply(mB);
        mH.makeRotationZ(a); mH.premultiply(mW).multiply(mS); fwR.setMatrixAt(i, mH);
        mH.makeRotationZ(-a); mH.premultiply(mW).multiply(mS); fwL.setMatrixAt(i, mH);
      });
      fwR.count = fwL.count = flies.length;
      fwR.instanceMatrix.needsUpdate = fwL.instanceMatrix.needsUpdate = true;
    } else fwR.count = fwL.count = 0;
    for (let k = 0; k < 2; k++) { fBody[k].count = showF ? m[k] : 0; fBody[k].instanceMatrix.needsUpdate = true; }
  }

  function dispose() {
    clear();
    scene.remove(root);
    for (const mm of all) mm.geometry.dispose();
    for (const r of rings) r.r.material.dispose();
    for (const mt of [duckMat, wake.material, flyMat, fwMat]) mt.dispose();
    for (const t of [wTex, fwTex]) t.dispose();
    S.dispose(); C.dispose(); ringGeo.dispose(); wGeo.dispose();
  }
  const api = { setMap, setWater, update, clear, dispose, root, get ducks() { return ducks; }, get flies() { return flies; } };
  root.userData.life = api; // for the test page
  return api;
}

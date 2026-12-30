// Butterflies: in the daytime they flutter around flower beds, potted flowers, peonies and blossom trees
// (spots recorded by the scenery builders via B.bloom), now and then settle on a flower and slowly open and
// close their wings, and fly off when someone walks up. Four kinds: white (dark wing tips), yellow (dark edge),
// black swallowtail (blue-green band, red spot, tails) and orange (dark tips with white dots).
// One 2x2 texture atlas; left wings, right wings and bodies are one InstancedMesh each (3 draw calls), and every
// butterfly picks its cell of the atlas through the per-instance attribute aUvOff.
// Usage: const bf = createButterflies(T, scene); bf.setMap(id, blooms, groundY, low); every frame bf.update(dt, now, nightK, reduced, active, ents)
// (dt in seconds, now in ms; ents is the world's Map of people, values with x, z, hidden, root; key 'me' is the player)
const NONE = new Set(['lenggong']); // the cold palace is bleak: crows only
const TAU = Math.PI * 2;
const KINDS = [ // atlas cell, weight
  { cell: 0, w: 0.34 }, // white
  { cell: 1, w: 0.3 },  // yellow
  { cell: 2, w: 0.14 }, // black swallowtail
  { cell: 3, w: 0.22 }, // orange
];

function drawWing(g, k) {
  // cell is 128x128: x 0 = body, x 128 = wing tip; y 0 = front edge, y 128 = back
  const fore = new Path2D(), hind = new Path2D();
  fore.moveTo(6, 44);
  fore.bezierCurveTo(40, 18, 88, 6, 120, 13);
  fore.bezierCurveTo(126, 30, 121, 46, 108, 57);
  fore.bezierCurveTo(80, 65, 40, 67, 7, 67);
  fore.closePath();
  hind.moveTo(7, 60);
  hind.bezierCurveTo(48, 58, 84, 63, 92, 80);
  hind.bezierCurveTo(98, 100, 82, 118, 58, 117);
  hind.bezierCurveTo(32, 116, 12, 104, 7, 86);
  hind.closePath();
  const base = ['#f8f7f0', '#f7dc3a', '#1d1c22', '#e9692a'][k];
  g.fillStyle = base;
  g.fill(hind); g.fill(fore);
  if (k === 2) { // swallowtail tails
    g.beginPath(); g.moveTo(52, 112); g.quadraticCurveTo(60, 127, 70, 126); g.quadraticCurveTo(70, 116, 66, 110); g.closePath(); g.fill();
  }
  // everything below paints only where the wing already is
  g.globalCompositeOperation = 'source-atop';
  // darker wing roots
  const rg = g.createRadialGradient(4, 62, 2, 4, 62, 70);
  rg.addColorStop(0, k === 2 ? 'rgba(0,0,0,0.5)' : 'rgba(60,45,30,0.42)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = rg; g.fillRect(0, 0, 128, 128);
  // veins
  g.strokeStyle = k === 2 ? 'rgba(255,255,255,0.08)' : 'rgba(70,55,30,0.28)'; g.lineWidth = 1.2;
  for (const [x, y] of [[118, 16], [112, 34], [104, 52], [86, 76], [80, 100], [56, 114], [30, 108]]) { g.beginPath(); g.moveTo(8, 62); g.quadraticCurveTo((8 + x) / 2, (62 + y) / 2 - 6, x, y); g.stroke(); }
  if (k === 0) { // white: dark tip, two spots on the fore wing, one on the hind wing
    g.fillStyle = '#2f2c2a';
    g.beginPath(); g.ellipse(120, 20, 24, 15, -0.4, 0, TAU); g.fill();
    for (const [x, y, r] of [[78, 42, 6], [62, 52, 4], [52, 72, 4.5]]) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
  } else if (k === 1) { // yellow: dark outer edge, small orange spot
    g.strokeStyle = '#3d2f0e'; g.lineWidth = 7;
    g.stroke(fore); g.stroke(hind);
    g.fillStyle = '#e0731a'; g.beginPath(); g.arc(62, 40, 4, 0, TAU); g.fill();
  } else if (k === 2) { // swallowtail: blue-green band, red eye spot, pale dots on the edge
    g.strokeStyle = '#43c6b4'; g.lineWidth = 15; g.lineCap = 'round';
    g.beginPath(); g.moveTo(104, 22); g.quadraticCurveTo(70, 58, 48, 104); g.stroke();
    g.strokeStyle = 'rgba(160,240,220,0.5)'; g.lineWidth = 5;
    g.beginPath(); g.moveTo(104, 22); g.quadraticCurveTo(70, 58, 48, 104); g.stroke();
    g.fillStyle = '#d8352a'; g.beginPath(); g.arc(74, 108, 6, 0, TAU); g.fill();
    g.fillStyle = 'rgba(250,240,220,0.8)';
    for (const [x, y] of [[112, 50], [96, 58], [88, 92], [78, 114], [40, 114]]) { g.beginPath(); g.arc(x, y, 2.4, 0, TAU); g.fill(); }
  } else { // orange: dark tip with white dots, dark edge, dark spots
    g.fillStyle = '#1f1916';
    g.beginPath(); g.ellipse(116, 24, 32, 21, -0.35, 0, TAU); g.fill();
    g.strokeStyle = '#2a1a10'; g.lineWidth = 5; g.stroke(fore); g.stroke(hind);
    g.fillStyle = '#fff6e8';
    for (const [x, y, r] of [[112, 18, 3.4], [102, 30, 3], [116, 36, 2.6]]) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
    g.fillStyle = '#2a1a10';
    for (const [x, y, r] of [[60, 46, 4], [48, 84, 3.6], [70, 92, 3.2]]) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
  }
  g.globalCompositeOperation = 'source-over';
}

function atlas(T) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 256;
  const g = cv.getContext('2d');
  for (let i = 0; i < 4; i++) {
    g.save();
    // 4 px margin so the cells do not bleed into each other in the mip levels
    g.translate((i % 2) * 128 + 4, (i >> 1) * 128 + 4);
    g.scale(120 / 128, 120 / 128);
    drawWing(g, i);
    g.restore();
  }
  const t = new T.CanvasTexture(cv);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function createButterflies(T, scene) {
  const root = new T.Group();
  root.name = 'butterflies';
  scene.add(root);
  const MAX = 12;
  const tex = atlas(T);
  // a wing: flat in xz, from x 0 (body) to x 1 (tip), z -0.55 (back) to +0.55 (front); uv v = 1 at the front
  const wingGeo = side => {
    const g = new T.PlaneGeometry(1, 1.1, 1, 1);
    g.rotateX(Math.PI / 2);
    g.translate(0.5, 0, 0);
    if (side < 0) g.rotateZ(Math.PI); // mirror by a half turn (not scale -1), so normals still match the winding
    g.setAttribute('aUvOff', new T.InstancedBufferAttribute(new Float32Array(MAX * 2), 2));
    return g;
  };
  const mat = new T.MeshStandardMaterial({ map: tex, alphaTest: 0.5, side: T.DoubleSide, roughness: 0.72, metalness: 0 });
  mat.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aUvOff;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\n  vMapUv = vMapUv * 0.5 + aUvOff;\n#endif');
  };
  mat.customProgramCacheKey = () => 'butterfly-atlas';
  const wl = new T.InstancedMesh(wingGeo(1), mat, MAX), wr = new T.InstancedMesh(wingGeo(-1), mat, MAX);
  const bodyGeo = new T.SphereGeometry(1, 6, 4);
  bodyGeo.scale(0.007, 0.007, 0.034);
  const body = new T.InstancedMesh(bodyGeo, new T.MeshStandardMaterial({ color: '#2a2320', roughness: 0.8 }), MAX);
  for (const m of [wl, wr, body]) { m.frustumCulled = false; m.count = 0; root.add(m); }
  root.visible = false;

  const rnd = Math.random;
  let list = [], blooms = [], gY = () => 0, live = false;
  const mB = new T.Matrix4(), mW = new T.Matrix4(), mS = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(0, 0, 0, 'YXZ'), p = new T.Vector3(), one = new T.Vector3(1, 1, 1);

  function clear() {
    list = []; blooms = []; live = false;
    for (const m of [wl, wr, body]) m.count = 0;
    root.visible = false;
  }
  const pickKind = () => { let r = rnd(); for (const k of KINDS) { if ((r -= k.w) <= 0) return k.cell; } return 0; };
  // wander point around the home flower
  function wander(b) {
    const h = b.home, a = rnd() * TAU, tree = h.h < 0;
    // a tree (h < 0, r = crown size): stay just outside the crown, from its lower edge to its middle, so leaves do not hide them
    const d = tree ? h.r * (1.1 + rnd() * 0.55) : h.r * (0.3 + rnd() * 0.9) + 0.25;
    const x = h.x + Math.cos(a) * d, z = h.z + Math.sin(a) * d;
    b.tgt = { x, z, y: gY(x, z) + (tree ? h.r * (0.75 + rnd() * 0.75) : h.h + 0.18 + rnd() * 0.8) };
    b.tT = 0.8 + rnd() * 1.4;
  }
  function landing(b) {
    const h = b.home, a = rnd() * TAU, d = h.r * 0.6 * Math.sqrt(rnd());
    const x = h.x + Math.cos(a) * d, z = h.z + Math.sin(a) * d;
    b.tgt = { x, z, y: gY(x, z) + h.h + 0.015 };
    b.st = 'land';
  }
  function rehome(b) {
    const near = blooms.filter(o => o !== b.home && Math.hypot(o.x - b.x, o.z - b.z) < 9);
    if (near.length) b.home = near[Math.floor(rnd() * near.length)];
  }

  function setMap(id, bl, groundY, low) {
    clear();
    if (NONE.has(id) || !bl || bl.length < 4) return;
    gY = groundY;
    // weight: a big flower bed draws about two butterflies, a blossom tree about one, a single pot a third of one
    for (let i = 0; i + 3 < bl.length; i += 4) {
      const r = bl[i + 2], h = bl[i + 3];
      blooms.push({ x: bl[i], z: bl[i + 1], r, h, w: h < 0 ? 0.8 : Math.min(2, Math.max(0.3, r * 0.9)) });
    }
    const sum = blooms.reduce((a, o) => a + o.w, 0);
    const n = Math.min(low ? 5 : 10, MAX, Math.max(2, Math.round(sum)));
    const pickHome = () => { let r = rnd() * sum; for (const o of blooms) { if ((r -= o.w) <= 0) return o; } return blooms[blooms.length - 1]; };
    for (let i = 0; i < n; i++) {
      const home = pickHome(), cell = pickKind();
      const b = { home, cell, x: 0, z: 0, y: 0, vx: 0, vy: 0, vz: 0, yaw: rnd() * TAU, pitch: 0,
        st: 'fly', t: 2 + rnd() * 8, ph: rnd() * TAU, tgt: null, tT: 0, s: 0.9 + rnd() * 0.25, flap: 9 + rnd() * 4, wing: 0.6, flee: 0, seed: rnd() * 100 };
      wander(b); b.x = b.tgt.x; b.y = b.tgt.y; b.z = b.tgt.z;
      if (home.h >= 0 && rnd() < 0.4) { landing(b); b.x = b.tgt.x; b.y = b.tgt.y; b.z = b.tgt.z; b.st = 'rest'; b.t = 1 + rnd() * 6; }
      list.push(b);
      const u = (cell % 2) * 0.5, v = (cell >> 1) === 0 ? 0.5 : 0;
      for (const m of [wl, wr]) m.geometry.attributes.aUvOff.setXY(i, u, v);
    }
    for (const m of [wl, wr]) m.geometry.attributes.aUvOff.needsUpdate = true;
    for (const m of [wl, wr, body]) m.count = list.length;
    live = list.length > 0;
    root.userData.list = list;
  }

  function update(dt, now, nightK, reduced, active, ents) {
    const show = live && active && nightK < 0.45;
    if (root.visible !== show) root.visible = show;
    if (!show || root.userData.freeze) return;
    dt = Math.min(dt, 0.05);
    list.forEach((b, i) => {
      // someone close by: take off and get away
      let thr = null, td = 1e9;
      if (ents) for (const [key, en] of ents) {
        if (!en || en.hidden || !en.root || en.root.visible === false || !Number.isFinite(en.x)) continue;
        const d = Math.hypot(en.x - b.x, en.z - b.z), r = key === 'me' ? 1.3 : 0.9;
        if (d < r && d < td) { td = d; thr = en; }
      }
      if (reduced) { // reduced motion: they stay on the flowers, wings still
        if (b.st !== 'rest') { if (b.home.h >= 0) { landing(b); b.x = b.tgt.x; b.y = b.tgt.y; b.z = b.tgt.z; } b.st = 'rest'; }
        b.wing = 0.5;
      } else if (b.st === 'rest') {
        b.t -= dt;
        b.wing = 0.82 + 0.68 * Math.sin(now * 0.0024 * b.s + b.ph); // slowly open flat to bask, then fold up
        if (thr || b.t <= 0) {
          b.st = 'fly'; b.t = 4 + rnd() * 9; b.vy = 0.7;
          if (thr) { const a = Math.atan2(b.x - thr.x, b.z - thr.z); b.vx = Math.sin(a) * 1.1; b.vz = Math.cos(a) * 1.1; b.flee = 1.6; }
          if (rnd() < 0.3) rehome(b);
          wander(b);
        }
      } else {
        b.t -= dt; b.tT -= dt;
        if (b.flee > 0) b.flee -= dt;
        if (thr && b.flee <= 0) { // flying and someone walks up: veer away and climb
          const a = Math.atan2(b.x - thr.x, b.z - thr.z);
          b.tgt = { x: b.x + Math.sin(a) * 2.2, z: b.z + Math.cos(a) * 2.2, y: gY(b.x, b.z) + 1.4 + rnd() * 0.6 };
          b.flee = 1.4; b.st = 'fly';
        } else if (b.st === 'fly' && b.t <= 0 && b.flee <= 0) {
          if (b.home.h >= 0) landing(b);
          else { b.t = 4 + rnd() * 8; if (rnd() < 0.4) rehome(b); wander(b); }
        } else if (!b.tgt || (b.st === 'fly' && b.tT <= 0)) wander(b);
        const tg = b.tgt, dx = tg.x - b.x, dy = tg.y - b.y, dz = tg.z - b.z, d = Math.hypot(dx, dy, dz) || 1e-3;
        if (b.st === 'land' && d < 0.035) { b.st = 'rest'; b.t = 2.5 + rnd() * 5; b.vx = b.vy = b.vz = 0; b.x = tg.x; b.y = tg.y; b.z = tg.z; }
        else {
          const sp = b.st === 'land' ? Math.min(0.55, d * 2.2) + 0.04 : b.flee > 0 ? 1.5 : 0.72;
          const wob = b.st === 'land' ? 0.15 : 0.65 * Math.sin(now * 0.0043 * b.s + b.seed);
          const ux = dx / d, uy = dy / d, uz = dz / d, lx = -uz, lz = ux;
          const k = Math.min(1, dt * 3.2);
          b.vx += ((ux + lx * wob) * sp - b.vx) * k;
          b.vz += ((uz + lz * wob) * sp - b.vz) * k;
          b.vy += (uy * sp + (b.st === 'land' ? 0 : Math.sin(now * 0.0061 + b.seed * 2) * 0.28) - b.vy) * k;
          b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
          const gy = gY(b.x, b.z) + 0.1;
          if (b.y < gy) { b.y = gy; if (b.vy < 0) b.vy = -b.vy * 0.5; }
          const hs = Math.hypot(b.vx, b.vz);
          if (hs > 0.04) { let dyaw = Math.atan2(b.vx, b.vz) - b.yaw; dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw)); b.yaw += dyaw * Math.min(1, dt * 7); }
          b.pitch += (-Math.atan2(b.vy, Math.max(0.25, hs)) * 0.45 - b.pitch) * Math.min(1, dt * 5);
        }
        b.ph += dt * b.flap * TAU * (b.st === 'land' && d < 0.2 ? 0.6 : 1);
        b.wing = 0.55 + 0.85 * Math.sin(b.ph); // a full stroke: from a little below flat to nearly touching above
      }
      // matrices: body, then each wing hinged on the body's long axis
      const bob = b.st === 'rest' || reduced ? 0 : Math.sin(b.ph) * 0.01;
      e.set(b.st === 'rest' ? 0 : b.pitch, b.yaw, 0);
      q.setFromEuler(e);
      p.set(b.x, b.y + bob, b.z);
      mB.compose(p, q, one);
      body.setMatrixAt(i, mB);
      const span = 0.1 * b.s;
      mS.makeScale(span, span, span);
      mW.makeRotationZ(b.wing).premultiply(mB).multiply(mS);
      wl.setMatrixAt(i, mW);
      mW.makeRotationZ(-b.wing).premultiply(mB).multiply(mS);
      wr.setMatrixAt(i, mW);
    });
    for (const m of [wl, wr, body]) m.instanceMatrix.needsUpdate = true;
  }

  return { setMap, update, clear, root };
}

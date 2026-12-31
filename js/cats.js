// Palace cats: one or two per map, loafing or asleep in quiet corners beside walls, steps and pots.
// An awake cat watches whoever comes near, blinks slowly, flicks the tip of its tail and now and then looks around;
// a sleeper breathes slowly and lifts its head when someone walks right up. A tapped cat looks up at the player,
// meows (or trills, or purrs when tapped again) and a small heart floats up. At night their eyes catch the lamplight.
// Usage: const cats = createCats(T, scene, { onSound(kind, x, z), onHeart(x, y, z) });
//   after a map is built: const taken = cats.setMap(id, bounds, blocked, groundY, low, avoid)  (taken: [[x, z], ...])
//   every frame: cats.update(dt, now, nightK, reduced, active, ents)
//   on a tap: const c = cats.pick(project, x, y); if (c) cats.poke(c, ents)
// Everything faces +z with the feet at the origin; one cat is about 0.3 tall and 0.5 long, sized to sit beside the chibi cast.

const COATS = {
  ginger: { base: '#e59c57', back: '#cd8040', belly: '#f6eee4', muzzle: '#f8f1e8', paw: '#f6eee4', ear: '#cd8040', earIn: '#f0b3a4', tail: '#d4883f', tip: '#b8702f', cap: '#cd8040', eye: '#d9a12c', nose: '#e7958a', stripe: '#b76a2a' },
  cow: { base: '#f3efe8', back: '#262629', belly: '#f6f2ec', muzzle: '#f8f5f0', paw: '#f6f2ec', ear: '#262629', earIn: '#e7b2a8', tail: '#262629', tip: '#262629', cap: '#262629', eye: '#a9c24c', nose: '#e5a39b' },
  calico: { base: '#f5efe6', back: '#df934d', belly: '#f6f0e8', muzzle: '#f8f2ea', paw: '#f6f0e8', ear: '#2b2826', earIn: '#ebb1a6', tail: '#2b2826', tip: '#df934d', cap: '#2b2826', eye: '#d6a536', nose: '#e8a299' },
  tabby: { base: '#908c85', back: '#6b6863', belly: '#dcd7ce', muzzle: '#efebe4', paw: '#dcd7ce', ear: '#6b6863', earIn: '#d6a69b', tail: '#6b6863', tip: '#3d3b38', cap: '#5b5854', eye: '#9cbf4a', nose: '#c78a80', stripe: '#4c4a46' },
  black: { base: '#252528', back: '#1c1c1f', belly: '#2b2b2f', muzzle: '#2e2e32', paw: '#2b2b2f', ear: '#1e1e21', earIn: '#5c4142', tail: '#1e1e21', tip: '#1e1e21', cap: '#1e1e21', eye: '#e3c443', nose: '#3c3236' },
  white: { base: '#f3f0eb', back: '#ebe6df', belly: '#f8f6f2', muzzle: '#faf8f5', paw: '#f8f6f2', ear: '#ebe6df', earIn: '#efb7ae', tail: '#ebe6df', tip: '#e1dbd2', cap: '#ebe6df', eye: '#7fb3d6', nose: '#eea9a1' },
};
// per map: [coat, pose, size]
const PLAN = {
  hougong: [['ginger', 'loaf', 1.05], ['cow', 'curl', 1]],
  xuanxiu: [['calico', 'loaf', 0.95]],
  taiyi: [['tabby', 'curl', 1]],
  cining: [['white', 'loaf', 1.12]],
  yongshou: [['calico', 'curl', 0.95]],
  yangxin: [['tabby', 'loaf', 1]],
  yuanming: [['ginger', 'curl', 1]],
  taihe: [['cow', 'loaf', 1]],
  lenggong: [['black', 'loaf', 0.9]],
};

export function createCats(T, scene, opts = {}) {
  const root = new T.Group();
  root.name = 'cats';
  scene.add(root);
  let cats = [], map = null, hidden = false;
  const geoCache = new Map();
  const rnd = (() => { let s = 7654321; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
  const v = new T.Vector3(), v2 = new T.Vector3(), m4 = new T.Matrix4();

  // ---- geometry: vertex-coloured parts merged into one buffer per piece ----
  const X = (x, y, z, sx, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0) => new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), new T.Vector3(sx, sy, sz));
  function part(list, g, col, m) {
    g = g.index ? g.toNonIndexed() : g.clone();
    g.applyMatrix4(m);
    const c = new T.Color(col), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new T.BufferAttribute(a, 3));
    g.deleteAttribute('uv');
    list.push(g);
  }
  function merge(list) {
    let n = 0;
    for (const g of list) n += g.attributes.position.count;
    const P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3);
    let o = 0;
    for (const g of list) { P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3); C.set(g.attributes.color.array, o * 3); o += g.attributes.position.count; }
    const out = new T.BufferGeometry();
    out.setAttribute('position', new T.BufferAttribute(P, 3));
    out.setAttribute('normal', new T.BufferAttribute(N, 3));
    out.setAttribute('color', new T.BufferAttribute(C, 3));
    out.computeBoundingSphere();
    return out;
  }
  const shapes = low => ({ S: new T.SphereGeometry(1, low ? 10 : 16, low ? 7 : 12), C: new T.ConeGeometry(1, 1, low ? 6 : 10) });
  // a tail as a chain of spheres along points p (each [x, y, z, r])
  function chain(L, S, pts, col, tipCol, tipFrom = 1) {
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, y0, z0, r0] = pts[i], [x1, y1, z1, r1] = pts[i + 1];
      for (let k = 0; k < 6; k++) {
        const u = k / 6, r = r0 + (r1 - r0) * u;
        part(L, S, i + u >= tipFrom * (pts.length - 1) ? tipCol : col, X(x0 + (x1 - x0) * u, y0 + (y1 - y0) * u, z0 + (z1 - z0) * u, r, r, r));
      }
    }
    const [x, y, z, r] = pts[pts.length - 1];
    part(L, S, tipCol, X(x, y, z, r, r, r));
  }
  // loaf: lying with the paws tucked under the chest, tail curled along the right side
  const LOAF = { neck: [0, 0.185, 0.1], tailJoint: [0.128, 0.026, 0.02] };
  const CURL = { neck: [-0.07, 0.105, 0.075], tailJoint: [0.05, 0.03, 0.15] };
  function bodyGeo(coat, pose, low) {
    const key = `b|${coat}|${pose}|${low}`;
    if (geoCache.has(key)) return geoCache.get(key);
    const P = COATS[coat], L = [], { S } = shapes(low);
    if (pose === 'loaf') {
      part(L, S, P.base, X(0, 0.1, -0.035, 0.108, 0.095, 0.17));
      part(L, S, P.back, X(0, 0.135, -0.055, 0.092, 0.068, 0.152));
      part(L, S, P.belly, X(0, 0.094, 0.095, 0.086, 0.086, 0.072));
      for (const sd of [-1, 1]) {
        part(L, S, P.base, X(sd * 0.076, 0.075, -0.1, 0.056, 0.066, 0.082));
        part(L, S, P.paw, X(sd * 0.04, 0.022, 0.152, 0.032, 0.022, 0.04));
      }
      if (P.stripe) for (let i = 0; i < 3; i++) part(L, S, P.stripe, X(0, 0.172 - i * 0.004, -0.02 - i * 0.055, 0.07 - i * 0.006, 0.02, 0.012, 0.2, 0, 0));
      chain(L, S, [[0.02, 0.04, -0.2, 0.03], [0.1, 0.032, -0.15, 0.029], [0.135, 0.028, -0.06, 0.028], LOAF.tailJoint.concat(0.027)], P.tail, P.tail);
    } else {
      // curled asleep: a round flattened bun, haunch on the right, a paw tucked at the front
      part(L, S, P.base, X(0, 0.075, 0, 0.165, 0.078, 0.145));
      part(L, S, P.back, X(0.02, 0.1, -0.03, 0.135, 0.052, 0.11));
      part(L, S, P.base, X(0.07, 0.078, -0.05, 0.085, 0.064, 0.075));
      part(L, S, P.belly, X(-0.05, 0.06, 0.085, 0.07, 0.05, 0.05));
      part(L, S, P.paw, X(-0.02, 0.03, 0.135, 0.034, 0.022, 0.035));
      if (P.stripe) for (let i = 0; i < 3; i++) part(L, S, P.stripe, X(0.03 + i * 0.03, 0.15 - i * 0.008, -0.07 + i * 0.03, 0.06, 0.012, 0.02, 0, 0.6, 0));
      chain(L, S, [[0.12, 0.04, -0.12, 0.03], [0.17, 0.035, -0.02, 0.029], [0.15, 0.03, 0.09, 0.028], CURL.tailJoint.concat(0.027)], P.tail, P.tail);
    }
    const g = merge(L);
    geoCache.set(key, g);
    return g;
  }
  // tail tip: pivots at its joint (origin here), pointing along +z (loaf) or -x (curl, wrapping the front)
  function tipGeo(coat, pose, low) {
    const key = `t|${coat}|${pose}|${low}`;
    if (geoCache.has(key)) return geoCache.get(key);
    const P = COATS[coat], L = [], { S } = shapes(low);
    if (pose === 'loaf') chain(L, S, [[0, 0, 0, 0.027], [-0.01, 0.002, 0.06, 0.025], [-0.035, 0.004, 0.11, 0.022], [-0.07, 0.006, 0.135, 0.019]], P.tail, P.tip, 0.55);
    else chain(L, S, [[0, 0, 0, 0.027], [-0.06, 0.0, 0.02, 0.025], [-0.12, 0.002, 0.015, 0.022], [-0.165, 0.004, -0.01, 0.019]], P.tail, P.tip, 0.55);
    const g = merge(L);
    geoCache.set(key, g);
    return g;
  }
  // head: pivots at the neck (origin). closed = eyes shut as two little arcs
  function headGeo(coat, closed, low) {
    const key = `h|${coat}|${closed}|${low}`;
    if (geoCache.has(key)) return geoCache.get(key);
    const P = COATS[coat], L = [], { S, C } = shapes(low);
    part(L, S, P.base, X(0, 0.04, 0.03, 0.094, 0.08, 0.082));
    part(L, S, P.cap, X(0, 0.07, 0.016, 0.08, 0.052, 0.07));
    for (const sd of [-1, 1]) {
      part(L, S, P.base, X(sd * 0.047, 0.004, 0.046, 0.045, 0.034, 0.039));
      // ears: a flattened cone with a pink inner cone just in front of it
      part(L, C, P.ear, X(sd * 0.056, 0.116, 0.012, 0.042, 0.078, 0.022, 0.08, 0, -sd * 0.3));
      part(L, C, P.earIn, X(sd * 0.054, 0.11, 0.022, 0.028, 0.056, 0.01, 0.08, 0, -sd * 0.3));
      part(L, S, P.muzzle, X(sd * 0.017, 0.002, 0.1, 0.023, 0.018, 0.017));
      if (closed) part(L, S, '#2a2124', X(sd * 0.037, 0.036, 0.104, 0.022, 0.005, 0.008, 0, sd * 0.38, sd * 0.18));
      else {
        part(L, S, '#1e1a1c', X(sd * 0.037, 0.038, 0.097, 0.027, 0.03, 0.013, 0, sd * 0.38, 0));
        part(L, S, P.eye, X(sd * 0.037, 0.038, 0.1, 0.024, 0.027, 0.012, 0, sd * 0.38, 0));
        part(L, S, '#141114', X(sd * 0.0385, 0.037, 0.106, 0.009, 0.021, 0.008, 0, sd * 0.38, 0));
        part(L, S, '#ffffff', X(sd * 0.031, 0.05, 0.11, 0.0055, 0.0055, 0.003, 0, sd * 0.38, 0));
      }
      if (P.stripe) part(L, S, P.stripe, X(sd * 0.022, 0.1, 0.045, 0.008, 0.02, 0.01, 0.5, 0, sd * 0.25));
    }
    part(L, S, P.muzzle, X(0, -0.016, 0.094, 0.018, 0.012, 0.014));
    part(L, S, P.nose, X(0, 0.017, 0.11, 0.011, 0.0075, 0.0068));
    const g = merge(L);
    geoCache.set(key, g);
    return g;
  }
  const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0 });
  // eyes at night: a separate faint additive glint drawn over the open eyes
  const shineMat = new T.MeshBasicMaterial({ color: '#ffe8a0', transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false });
  const shineGeo = (() => {
    const L = [], S = new T.SphereGeometry(1, 8, 6);
    for (const sd of [-1, 1]) part(L, S, '#ffffff', X(sd * 0.037, 0.038, 0.107, 0.019, 0.022, 0.006, 0, sd * 0.38, 0));
    return merge(L);
  })();

  function clear() {
    for (const c of cats) root.remove(c.g);
    cats = [];
    map = null;
  }

  // ---- placing: quiet spots right beside something (a wall, a step, a pot), in view of the camera, off the
  // walkways the story uses (avoid: [[x, z], ...]); the cat sits with its back to whatever it is next to ----
  function setMap(id, bounds, blocked, groundY, low, avoid = []) {
    clear();
    const plan = id && PLAN[id];
    if (!plan || !bounds || !blocked) return [];
    const b = bounds, open = (x, z, r) => { if (blocked(x, z)) return false; for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; if (blocked(x + Math.cos(a) * r, z + Math.sin(a) * r)) return false; } return true; };
    const seen = (x, z) => { for (let d = 0.6; d <= 3.2; d += 0.4) if (blocked(x, z + d)) return false; return true; };
    const flat = (x, z) => { const y = groundY(x, z); for (const [dx, dz] of [[0.22, 0], [-0.22, 0], [0, 0.22], [0, -0.22]]) if (Math.abs(groundY(x + dx, z + dz) - y) > 0.02) return false; return true; };
    const taken = [];
    map = { id, groundY };
    for (const [coat, pose, size] of plan) {
      let best = null;
      for (let tries = 0; tries < 900 && !best; tries++) {
        const x = b.x0 + 1.2 + rnd() * (b.x1 - b.x0 - 2.4), z = b.z0 + 1.2 + rnd() * (b.z1 - b.z0 - 2.4);
        if (!open(x, z, 0.32) || open(x, z, 0.85) || !seen(x, z) || !flat(x, z)) continue;
        let corridor = false;
        for (let i = 0; i < 8 && !corridor; i++) {
          const a = (i / 8) * Math.PI * 2;
          if (blocked(x + Math.cos(a) * 0.85, z + Math.sin(a) * 0.85) && blocked(x - Math.cos(a) * 1.6, z - Math.sin(a) * 1.6)) corridor = true;
        }
        if (corridor) continue;
        if (avoid.some(([ax, az]) => Math.hypot(ax - x, az - z) < 1.7)) continue;
        if (taken.some(([tx, tz]) => Math.hypot(tx - x, tz - z) < 5)) continue;
        best = [x, z];
      }
      if (!best) continue;
      const [x, z] = best;
      // face the most open direction, leaning toward the camera (+z) so the face shows
      let fa = 0, fs = -1e9;
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        let d = 0;
        while (d < 2 && !blocked(x + Math.sin(a) * (d + 0.3), z + Math.cos(a) * (d + 0.3))) d += 0.2;
        const sc = d + Math.cos(a) * 0.9;
        if (sc > fs) { fs = sc; fa = a; }
      }
      const g = new T.Group(), body = new T.Mesh(bodyGeo(coat, pose, low), mat);
      const P = pose === 'loaf' ? LOAF : CURL;
      const neck = new T.Group(), headO = new T.Mesh(headGeo(coat, false, low), mat), headC = new T.Mesh(headGeo(coat, true, low), mat);
      const shine = new T.Mesh(shineGeo, shineMat);
      neck.position.set(...P.neck);
      neck.rotation.order = 'YXZ';
      neck.add(headO, headC, shine);
      const tail = new T.Mesh(tipGeo(coat, pose, low), mat);
      tail.position.set(...P.tailJoint);
      g.add(body, neck, tail);
      for (const m of [body, headO, headC, tail]) { m.castShadow = true; m.receiveShadow = !low; }
      shine.renderOrder = 3;
      g.position.set(x, groundY(x, z), z);
      g.rotation.y = fa + (rnd() - 0.5) * 0.5;
      g.scale.setScalar(1.06 * size);
      root.add(g);
      const awake = pose === 'loaf';
      cats.push({
        g, body, neck, headO, headC, shine, tail, pose, coat, x, z, s: 1.06 * size, t: rnd() * 10,
        awake, sleepy: !awake, wakeUntil: 0, yaw: 0, pitch: awake ? 0 : 0.5, roll: awake ? 0 : 0.35, ty: 0, tp: 0,
        lookNext: 1 + rnd() * 3, blinkAt: 2 + rnd() * 3, blinkUntil: 0, flickT: 1 + rnd() * 3, flick: 0, twitch: 0, twitchT: 4 + rnd() * 6,
        pokes: 0, pokeAt: -10, happyUntil: 0, soundAt: 0,
      });
      taken.push([x, z]);
    }
    return taken;
  }

  // ---- per frame ----
  const REST_CURL = { yaw: -0.55, pitch: 0.5, roll: 0.35 };
  function update(dt, now, nightK, reduced, active, ents) {
    const show = active && cats.length > 0;
    if (show !== !hidden) { hidden = !show; root.visible = show; }
    if (!show) return;
    dt = Math.min(dt, 0.05);
    const tsec = now / 1000;
    shineMat.opacity = Math.max(0, (nightK - 0.4) * 1.1) * 0.55;
    for (const c of cats) {
      c.t += dt;
      // nearest person (the player counts from a little farther away)
      let near = null, nd = 9;
      if (ents) for (const [k, en] of ents) {
        if (!en || en.hidden || !en.root || en.root.visible === false || !Number.isFinite(en.x)) continue;
        const d = Math.hypot(en.x - c.x, en.z - c.z) * (k === 'me' ? 0.8 : 1);
        if (d < nd) { nd = d; near = en; }
      }
      const happy = tsec < c.happyUntil;
      // a sleeper wakes when someone comes right up (or is tapped) and dozes off again a while after they leave
      if (c.sleepy) {
        if (nd < 1.1 || happy) { c.awake = true; c.wakeUntil = tsec + 6 + rnd() * 4; }
        else if (c.awake && tsec > c.wakeUntil && nd > 1.8) c.awake = false;
      }
      const watch = c.awake && near && nd < 2.6;
      // head target
      if (!c.awake) { c.ty = REST_CURL.yaw; c.tp = REST_CURL.pitch; }
      else if (watch) {
        // look at the person's face: their head is about 0.9 up; work in the cat's own frame
        c.neck.getWorldPosition(v);
        v2.set(near.x, (near.root.position.y || 0) + 0.9, near.z).sub(v);
        const ia = -c.g.rotation.y, lx = v2.x * Math.cos(ia) + v2.z * Math.sin(ia), lz = -v2.x * Math.sin(ia) + v2.z * Math.cos(ia);
        c.ty = Math.max(-1.1, Math.min(1.1, Math.atan2(lx, lz)));
        c.tp = Math.max(-0.55, Math.min(0.3, -Math.atan2(v2.y, Math.hypot(lx, lz))));
        if (Math.abs(Math.atan2(lx, lz)) > 1.4) { c.ty = 0; c.tp = 0; } // behind it: not worth turning for
      } else if ((c.lookNext -= dt) <= 0) {
        c.lookNext = 2.5 + rnd() * 4.5;
        c.ty = (rnd() - 0.5) * 1.2; c.tp = (rnd() - 0.4) * 0.3;
      }
      const roll = c.awake ? 0 : REST_CURL.roll;
      const k = Math.min(1, dt * (reduced ? 2 : 4));
      c.yaw += (c.ty - c.yaw) * k; c.pitch += (c.tp - c.pitch) * k; c.roll += (roll - c.roll) * k;
      // ear twitch: a quick little shake of the head now and then
      if ((c.twitchT -= dt) <= 0) { c.twitchT = 3 + rnd() * 7; c.twitch = 1; }
      c.twitch = Math.max(0, c.twitch - dt * 6);
      const tw = reduced ? 0 : Math.sin(c.twitch * Math.PI * 3) * c.twitch * 0.09;
      c.neck.rotation.set(c.pitch, c.yaw, c.roll + tw);
      // breathing
      const br = c.awake ? Math.sin(c.t * 2.5) * 0.018 : Math.sin(c.t * 1.6) * 0.03;
      c.body.scale.set(1 + br * 0.4, 1 + br, 1);
      c.neck.position.y = (c.pose === 'loaf' ? LOAF.neck[1] : CURL.neck[1]) + br * 0.09;
      // eyes: shut while asleep; awake cats blink, and when someone stays close they give the slow blink
      let shut = !c.awake;
      if (c.awake) {
        if (tsec > c.blinkAt) { const slow = watch && nd < 1.6; c.blinkUntil = tsec + (slow ? 0.7 : 0.13); c.blinkAt = tsec + (slow ? 5 : 2.5) + rnd() * 3.5; }
        if (tsec < c.blinkUntil || happy) shut = true;
      }
      c.headO.visible = !shut; c.headC.visible = shut; c.shine.visible = !shut && shineMat.opacity > 0.01;
      // tail tip: an idle flick every few seconds, a slow sway while watching someone, a happy curl when tapped
      if ((c.flickT -= dt) <= 0) { c.flickT = (watch ? 1.6 : 2.5) + rnd() * 3; c.flick = 1; }
      c.flick = Math.max(0, c.flick - dt * 1.8);
      const fl = reduced ? 0 : Math.sin((1 - c.flick) * Math.PI * 2) * c.flick * 0.6;
      const sway = watch && !reduced ? Math.sin(tsec * 1.4 + c.x) * 0.22 : 0;
      c.tail.rotation.set(happy ? -0.25 : 0, fl + sway, happy ? 0.3 : 0);
    }
  }

  // ---- taps ----
  function pick(project, x, y) {
    let best = null, bd = 46;
    const out = { x: 0, y: 0, vis: false };
    for (const c of cats) {
      if (!root.visible) break;
      c.neck.getWorldPosition(v);
      project(v, out);
      const d = Math.hypot(out.x - x, (out.y - y) * 0.85);
      if (out.vis && d < bd) { bd = d; best = c; }
    }
    return best;
  }
  function poke(c) {
    const tsec = performance.now() / 1000;
    c.pokes = tsec - c.pokeAt < 6 ? c.pokes + 1 : 1;
    c.pokeAt = tsec;
    c.awake = true; c.wakeUntil = tsec + 9; c.happyUntil = tsec + 1.4; c.blinkAt = tsec + 1.6;
    c.flick = 1; c.twitch = 1;
    if (tsec > c.soundAt) {
      c.soundAt = tsec + 0.8;
      const kind = c.pokes >= 3 ? 'purr' : c.pokes === 2 ? 'mrrp' : 'meow';
      if (opts.onSound) opts.onSound(kind, c.x, c.z);
    }
    c.neck.getWorldPosition(v);
    if (opts.onHeart) opts.onHeart(v.x, v.y + 0.18 * c.s, v.z);
  }

  return { setMap, update, clear, pick, poke, root, list: () => cats };
}

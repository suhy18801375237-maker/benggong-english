// Puddles that mirror the world.
// Every puddle on a map lies on one horizontal plane (y = h), so a single reduced-size render of the scene seen
// from below that plane (the mirror camera) serves all of them. The puddle material fades out at a ragged edge
// (per-vertex aEdge: 0 at the centre, 1 at the rim, broken up with value noise) and, while the mirror is on,
// mixes the reflection in, wobbled by its normal map and a little stronger at grazing angles.
// Scenery: puddleMaterial(T, normalMap, { color, opacity }) for the shared puddle material, puddleEdge(g, cx, cz, a, b)
// for an ellipse geometry. World: const mirror = createMirror(T, renderer, scene); mirror.set(meshes, y, uniforms)
// after a map loads, mirror.render(camera, k) every frame before the main render, mirror.clear() when leaving.

const NOISE = `
float pdH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float pdN(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(pdH(i), pdH(i + vec2(1.0, 0.0)), f.x), mix(pdH(i + vec2(0.0, 1.0)), pdH(i + vec2(1.0, 1.0)), f.x), f.y);
}`;

let black = null;
function blackTex(T) {
  if (!black) { black = new T.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); black.needsUpdate = true; }
  return black;
}

export function puddleMaterial(T, nm, o = {}) {
  const U = { tReflect: { value: blackTex(T) }, uReflM: { value: new T.Matrix4() }, uReflK: { value: 0 } };
  const m = new T.MeshStandardMaterial({
    color: o.color || '#6d7c84', roughness: 0.07, metalness: 0.08, normalMap: nm, normalScale: new T.Vector2(0.32, 0.32),
    transparent: true, opacity: o.opacity ?? 0.6, envMapIntensity: 1.35, depthWrite: false,
  });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aEdge;\nvarying float vEdge;\nvarying vec2 vWXZ;\nvarying vec4 vRefl;\nuniform mat4 uReflM;')
      .replace('#include <project_vertex>', '#include <project_vertex>\n  { vec4 wp = modelMatrix * vec4(transformed, 1.0); vWXZ = wp.xz; vRefl = uReflM * wp; vEdge = aEdge; }');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D tReflect;\nuniform float uReflK;\nvarying float vEdge;\nvarying vec2 vWXZ;\nvarying vec4 vRefl;\n' + NOISE)
      .replace('#include <opaque_fragment>', `{
        float rag = pdN(vWXZ * 3.1) * 0.6 + pdN(vWXZ * 9.7) * 0.4;
        float ex = vEdge + (rag - 0.5) * 0.46;
        float edge = smoothstep(0.97, 0.88, ex); // a crisp, ragged waterline (soft edges read as shadows)
        float line = smoothstep(0.8, 0.9, ex) * (1.0 - smoothstep(0.9, 0.97, ex));
        if (uReflK > 0.0) {
          vec2 rq = vRefl.xy / vRefl.w + normal.xy * 0.035;
          vec3 refl = texture2D(tReflect, rq).rgb;
          float rl = dot(refl, vec3(0.3, 0.59, 0.11));
          refl = mix(refl, vec3(rl), 0.4) * (0.62 + 0.38 * smoothstep(0.55, 1.1, rl)); // sky muted a little; bright things (lanterns, white stone) stay bright
          float fr = 0.46 + 0.54 * pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 5.0);
          outgoingLight = mix(outgoingLight, refl, uReflK * fr);
          outgoingLight += refl * line * 0.22 * uReflK; // the thin bright meniscus at the waterline
          diffuseColor.a = mix(diffuseColor.a, 0.95, uReflK);
        }
        diffuseColor.a *= edge;
      }
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'puddle';
  m.userData.puddle = U;
  return m;
}

// aEdge for an ellipse puddle: distance from the centre in units of its radii
export function puddleEdge(T, g, cx, cz, a, b) {
  const P = g.attributes.position, e = new Float32Array(P.count);
  for (let i = 0; i < P.count; i++) e[i] = Math.hypot((P.getX(i) - cx) / a, (P.getZ(i) - cz) / b);
  g.setAttribute('aEdge', new T.BufferAttribute(e, 1));
}

export function createMirror(T, renderer, scene) {
  const rt = new T.WebGLRenderTarget(16, 16, { type: T.HalfFloatType });
  rt.texture.generateMipmaps = false;
  const vcam = new T.PerspectiveCamera();
  const N = new T.Vector3(0, 1, 0), P = new T.Vector3(), C = new T.Vector3(), R = new T.Matrix4(), L = new T.Vector3();
  const tgt = new T.Vector3(), view = new T.Vector3(), sz = new T.Vector2();
  const plane = new T.Plane(), clip = new T.Vector4(), q = new T.Vector4(), texM = new T.Matrix4();
  const bias = new T.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  const fr = new T.Frustum(), pv = new T.Matrix4();
  let h = 0, uniforms = [], meshes = [], on = false, tick = 0, fresh = false;
  const scale = 0.5;

  function set(list, y, us) {
    clear();
    meshes = list || []; h = y || 0; uniforms = us || [];
    on = meshes.length > 0 && uniforms.length > 0; fresh = true;
    for (const U of uniforms) U.tReflect.value = rt.texture;
  }
  function clear() {
    for (const U of uniforms) U.uReflK.value = 0;
    on = false; meshes = []; uniforms = [];
  }
  function render(camera, k = 0.7) {
    if (!on) return;
    // skip when no puddle is on screen; otherwise refresh every other frame (the lookup keeps the matrix it was drawn with)
    pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    fr.setFromProjectionMatrix(pv);
    if (!meshes.some(m => fr.intersectsObject(m))) return;
    if ((tick++ & 1) && !fresh) return;
    fresh = false;
    renderer.getDrawingBufferSize(sz);
    const w = Math.max(16, Math.round(sz.x * scale)), hh = Math.max(16, Math.round(sz.y * scale));
    if (rt.width !== w || rt.height !== hh) rt.setSize(w, hh);
    // mirror camera: the main camera reflected about the plane (as three.js Reflector does it)
    P.set(0, h, 0);
    C.setFromMatrixPosition(camera.matrixWorld);
    R.extractRotation(camera.matrixWorld);
    view.subVectors(P, C);
    if (view.dot(N) > 0) { for (const U of uniforms) U.uReflK.value = 0; return; }
    view.reflect(N).negate().add(P);
    L.set(0, 0, -1).applyMatrix4(R).add(C);
    tgt.subVectors(P, L).reflect(N).negate().add(P);
    vcam.position.copy(view);
    vcam.up.set(0, 1, 0).applyMatrix4(R).reflect(N);
    vcam.lookAt(tgt);
    vcam.far = camera.far; vcam.near = camera.near;
    vcam.updateMatrixWorld();
    vcam.projectionMatrix.copy(camera.projectionMatrix);
    texM.copy(bias).multiply(vcam.projectionMatrix).multiply(vcam.matrixWorldInverse);
    // oblique near plane: nothing below the water plane gets into the reflection
    plane.setFromNormalAndCoplanarPoint(N, P).applyMatrix4(vcam.matrixWorldInverse);
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const pm = vcam.projectionMatrix.elements;
    q.set((Math.sign(clip.x) + pm[8]) / pm[0], (Math.sign(clip.y) + pm[9]) / pm[5], -1, (1 + pm[10]) / pm[14]);
    clip.multiplyScalar(2 / clip.dot(q));
    pm[2] = clip.x; pm[6] = clip.y; pm[10] = clip.z + 1 - 0.003; pm[14] = clip.w;
    vcam.projectionMatrixInverse.copy(vcam.projectionMatrix).invert();
    for (const m of meshes) m.visible = false;
    const prev = renderer.getRenderTarget(), sh = renderer.shadowMap.needsUpdate;
    renderer.shadowMap.needsUpdate = false; // the main render redraws shadows when it needs to
    renderer.setRenderTarget(rt);
    renderer.clear();
    renderer.render(scene, vcam);
    renderer.setRenderTarget(prev);
    renderer.shadowMap.needsUpdate = sh;
    for (const m of meshes) m.visible = true;
    for (const U of uniforms) { U.uReflM.value.copy(texM); U.uReflK.value = k; }
  }
  return { set, clear, render, dispose: () => rt.dispose() };
}

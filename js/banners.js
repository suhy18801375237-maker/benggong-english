// Ceremonial banners (honour-guard pennants on the palace squares and the duel court).
// One painted canvas atlas holds two designs side by side: cell 0 an imperial-yellow field, cell 1 a vermilion field.
// Each has a navy header with gold cloud scrolls, flame-tongue side borders, a pearl-ringed medallion with a rosette,
// a sea-wave-and-cliff band at the foot (the same motif as the robe hems), and a three-tongue swallowtail that the
// texture cuts out (alpha test). The cloth is a rippled plane; its wind shader adds a ripple that runs down the cloth.
// scenery.js: bannerKit(T, K, low, cvs, tex) inside makeKit, MS.banner = BANNER_MS, and banner() uses
// bannerCell(T, col) + bannerUV(cell) to pick a design for its flag.

export const BANNER_MS = { r: 0.74, map: 'bannerTex', at: 0.5, ds: 1, wind: 1, own: 1, ash: 1 }; // glsl (the cloth ripple) is attached below

// 0 = yellow design, 1 = red design (by hue of the colour the scene asked for)
export function bannerCell(T, col) {
  const h = {};
  new T.Color(col).getHSL(h);
  return h.h > 0.07 && h.h < 0.2 ? 0 : 1;
}
export const bannerUV = cell => [cell * 0.5 + 0.003, 0, cell * 0.5 + 0.497, 1];

const PAL = [
  { field: '#e0aa2e', fieldD: '#c98f1c', edge: '#b3302a', core: '#b3302a', coreD: '#8e2420' },
  { field: '#c23a2a', fieldD: '#9f2a1f', edge: '#e2ab33', core: '#e2ab33', coreD: '#c58d1f' },
];
const NAVY = '#1f2d55', GOLD = '#f0cd6a', GOLD_D = '#b8862e', PEARL = '#f5eedb';

function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// design space: 256 wide, 1024 tall (top = 0); the field ends at y 880, the tongues hang below it
const FIELD_END = 880;
function outline(g) {
  const tips = [[42.7, 996], [128, 1018], [213.3, 996]];
  g.beginPath();
  g.moveTo(0, 0); g.lineTo(256, 0); g.lineTo(256, FIELD_END);
  for (let i = 2; i >= 0; i--) {
    const [cx, ty] = tips[i], x0 = cx + 42.7, x1 = cx - 42.7;
    g.quadraticCurveTo(x0 - 6, FIELD_END + (ty - FIELD_END) * 0.55, cx, ty);
    g.quadraticCurveTo(x1 + 6, FIELD_END + (ty - FIELD_END) * 0.55, x1, FIELD_END + (i ? 18 : 0));
    if (i) g.lineTo(x1, FIELD_END + 18);
  }
  g.lineTo(0, FIELD_END);
  g.closePath();
}

// a ruyi cloud scroll: three lobes and a curling tail
function cloud(g, cx, cy, s, fill, line) {
  g.save();
  g.translate(cx, cy); g.scale(s, s);
  g.beginPath();
  g.arc(0, 0, 9, Math.PI * 0.95, Math.PI * 2.05);
  g.arc(10, 6, 7, Math.PI * 1.35, Math.PI * 2.4);
  g.quadraticCurveTo(6, 15, 0, 12);
  g.quadraticCurveTo(-6, 15, -10, 13);
  g.arc(-10, 6, 7, Math.PI * 0.6, Math.PI * 1.65);
  g.closePath();
  g.fillStyle = fill; g.fill();
  g.lineWidth = 2.2 / s * 0.9; g.strokeStyle = line; g.stroke();
  g.beginPath(); g.arc(0, 1, 4, Math.PI * 0.2, Math.PI * 1.6); g.stroke();
  g.beginPath(); g.moveTo(-15, 12); g.quadraticCurveTo(-24, 14, -27, 6); g.stroke();
  g.restore();
}

function design(g, p, r) {
  g.save();
  outline(g);
  g.clip();
  // field, a soft vertical sheen like silk catching light, and a faint weave
  g.fillStyle = p.field; g.fillRect(0, 0, 256, 1024);
  const sh = g.createLinearGradient(0, 0, 256, 0);
  sh.addColorStop(0, 'rgba(0,0,0,0.16)'); sh.addColorStop(0.3, 'rgba(255,255,255,0.08)'); sh.addColorStop(0.55, 'rgba(0,0,0,0.05)'); sh.addColorStop(0.8, 'rgba(255,255,255,0.07)'); sh.addColorStop(1, 'rgba(0,0,0,0.18)');
  g.fillStyle = sh; g.fillRect(0, 0, 256, 1024);
  g.globalAlpha = 0.03;
  for (let y = 0; y < 1024; y += 2) { g.fillStyle = y % 4 ? '#000' : '#fff'; g.fillRect(0, y, 256, 1); }
  g.globalAlpha = 1;

  // tongues: border colour with a gold lining
  g.fillStyle = p.edge; g.fillRect(0, FIELD_END, 256, 1024 - FIELD_END);
  g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(0, FIELD_END, 256, 10);

  // header band
  g.fillStyle = NAVY; g.fillRect(0, 0, 256, 86);
  g.fillStyle = GOLD; g.fillRect(0, 80, 256, 5); g.fillRect(0, 6, 256, 3);
  for (const [x, s] of [[52, 1.15], [128, 1.35], [204, 1.15]]) cloud(g, x, 38, s, '#2f4479', GOLD);

  // flame-tongue side borders
  for (const sd of [0, 1]) {
    const x0 = sd ? 256 - 22 : 0, inner = sd ? 256 - 22 : 22, dir = sd ? -1 : 1;
    g.fillStyle = p.edge; g.fillRect(x0, 86, 22, FIELD_END - 86);
    g.beginPath();
    for (let y = 92; y < FIELD_END - 30; y += 30) {
      g.moveTo(inner, y);
      g.quadraticCurveTo(inner + dir * 16, y + 6, inner + dir * 15, y + 15);
      g.quadraticCurveTo(inner + dir * 7, y + 18, inner, y + 27);
    }
    g.fill();
    g.fillStyle = GOLD; g.fillRect(sd ? 256 - 24 : 22, 86, 2, FIELD_END - 86);
    g.fillStyle = 'rgba(255,240,200,0.35)'; g.fillRect(sd ? 256 - 12 : 9, 86, 2, FIELD_END - 86);
  }
  // foot border above the tongues
  g.fillStyle = p.edge; g.fillRect(0, FIELD_END - 22, 256, 22);
  g.fillStyle = GOLD; g.fillRect(0, FIELD_END - 24, 256, 2); g.fillRect(0, FIELD_END - 3, 256, 3);

  // medallion
  const cx = 128, cy = 318, R = 80;
  g.beginPath(); g.arc(cx, cy + 4, R + 4, 0, Math.PI * 2); g.fillStyle = 'rgba(40,10,0,0.22)'; g.fill();
  g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fillStyle = GOLD; g.fill();
  g.beginPath(); g.arc(cx, cy, R - 7, 0, Math.PI * 2); g.fillStyle = NAVY; g.fill();
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    g.beginPath(); g.arc(cx + Math.cos(a) * (R - 14), cy + Math.sin(a) * (R - 14), 4.2, 0, Math.PI * 2);
    g.fillStyle = PEARL; g.fill();
  }
  g.beginPath(); g.arc(cx, cy, R - 22, 0, Math.PI * 2); g.fillStyle = p.core; g.fill();
  g.lineWidth = 3; g.strokeStyle = GOLD; g.stroke();
  for (let i = 0; i < 8; i++) { // eight-petal rosette
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    g.save(); g.translate(cx + Math.cos(a) * 30, cy + Math.sin(a) * 30); g.rotate(a);
    g.beginPath(); g.ellipse(0, 0, 21, 11, 0, 0, Math.PI * 2);
    g.fillStyle = i % 2 ? GOLD : '#f6dc8c'; g.fill();
    g.lineWidth = 1.6; g.strokeStyle = GOLD_D; g.stroke();
    g.beginPath(); g.ellipse(2, 0, 10, 4.5, 0, 0, Math.PI * 2); g.fillStyle = p.coreD; g.fill();
    g.restore();
  }
  g.beginPath(); g.arc(cx, cy, 13, 0, Math.PI * 2); g.fillStyle = GOLD; g.fill();
  g.beginPath(); g.arc(cx, cy, 6, 0, Math.PI * 2); g.fillStyle = p.coreD; g.fill();

  // drifting clouds in the field
  for (const [x, y, s] of [[84, 482, 1.9], [176, 572, 1.75], [100, 652, 1.3]]) cloud(g, x, y, s, 'rgba(255,236,190,0.16)', GOLD);

  // sea waves and cliffs at the foot of the field
  g.save();
  g.beginPath(); g.rect(22, 742, 212, FIELD_END - 24 - 742); g.clip();
  const stripes = ['#24477a', PEARL, '#3c8a7c', PEARL, '#6aa3c8', PEARL];
  g.save(); g.translate(128, 800); g.rotate(-Math.PI / 4.6);
  for (let i = -30; i < 30; i++) { g.fillStyle = stripes[(i + 300) % stripes.length]; g.fillRect(i * 7, -200, 7, 400); }
  g.restore();
  g.restore();
  // curling wave crests along the top of the band
  for (let x = 22; x < 236; x += 26) {
    g.beginPath(); g.arc(x + 13, 744, 13, Math.PI, 0); g.fillStyle = '#24477a'; g.fill();
    g.lineWidth = 2.4; g.strokeStyle = PEARL; g.stroke();
    g.beginPath(); g.arc(x + 15, 742, 5, Math.PI * 0.9, Math.PI * 2.2); g.stroke();
  }
  // three cliffs rising out of the waves
  for (const [x, w, h] of [[128, 30, 66], [96, 20, 40], [160, 20, 40]]) {
    g.beginPath(); g.moveTo(x - w, 752); g.lineTo(x - w * 0.35, 752 - h * 0.7); g.lineTo(x, 752 - h); g.lineTo(x + w * 0.4, 752 - h * 0.62); g.lineTo(x + w, 752); g.closePath();
    g.fillStyle = '#2f7d6e'; g.fill(); g.lineWidth = 2; g.strokeStyle = GOLD; g.stroke();
    g.beginPath(); g.moveTo(x - w * 0.15, 752 - h * 0.8); g.lineTo(x + w * 0.1, 752 - h * 0.35); g.strokeStyle = 'rgba(255,255,255,0.5)'; g.stroke();
  }

  // speckle of wear so the cloth is not flat paint
  for (let i = 0; i < 900; i++) { g.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.05)'; g.fillRect(r() * 256, r() * 1024, 1 + r() * 2, 1 + r() * 2); }
  g.restore();

  // gold piping along the swallowtail edges
  g.save();
  outline(g);
  g.lineWidth = 3; g.strokeStyle = GOLD; g.stroke();
  g.restore();
}

// rippled cloth plane (unit size, hangs from y 0.5 down to -0.5), waves grow towards the free end
function clothGeo(T, low) {
  const g = new T.PlaneGeometry(1, 1, low ? 3 : 6, low ? 10 : 22);
  const P = g.attributes.position;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), k = 0.35 + 0.65 * (0.5 - y);
    P.setZ(i, (Math.sin(x * Math.PI * 2.3 + y * 2.2) * 0.016 + Math.sin(y * 9.0 + x * 1.5) * 0.008) * k);
  }
  g.computeVertexNormals();
  return g;
}

export function bannerKit(T, K, low, cvs, tex) {
  const CW = low ? 128 : 256, CH = CW * 4;
  const cv = cvs(CW * 2, CH), g = cv.getContext('2d');
  g.clearRect(0, 0, CW * 2, CH);
  for (let c = 0; c < 2; c++) {
    g.save(); g.translate(c * CW, 0); g.scale(CW / 256, CH / 1024);
    design(g, PAL[c], rng(907 + c * 31));
    g.restore();
  }
  K.bannerTex = tex(cv, true, false);
  K.CLOTH = clothGeo(T, low);
  K.STRIPBOX = new T.BoxGeometry(1, 1, 1, 1, low ? 5 : 10, 1);
}

// wind for cloth: the usual sway plus a ripple that travels down the cloth (y phase)
export const WAVE_GLSL = `
        float ph = position.x * 0.8 + position.z * 0.6;
        float rp = sin(uTime * 2.6 - position.y * 3.8 + ph);
        transformed.x += wind * (sin(uTime * 1.6 + ph) * 0.03 + rp * 0.01);
        transformed.z += wind * (cos(uTime * 1.25 + ph * 1.2) * 0.026 + rp * 0.034);
        transformed.y += wind * sin(uTime * 2.1 + ph) * 0.008;`;
BANNER_MS.glsl = WAVE_GLSL;

// 立绘：AI 概念图做成的人物图（tools/gen/por_prep.py 生成 portraits_data.js）。
// 有图的人物用图，没有的仍用 art.js 的 SVG 头像。表情用漫画符号 + 小动作表现（怒筋、汗滴、泪、惊叹线、闪光）。
import { POR } from './portraits_data.js';
import { POR3D } from './portraits3d_data.js';
// Characters with no AI portrait yet use an in-engine bust render instead (tools/gen/por3d_server.mjs); an AI portrait always wins.
for (const k in POR3D) if (!POR[k]) POR[k] = POR3D[k];

// 主角按位分换装：me0（秀女）… me9；找不超过当前位分的最高一档，都没有就借最近的高一档
function keyOf(who, rank) {
  if (who !== 'me') return POR[who] ? who : null;
  const r0 = Math.min(9, Math.max(0, Math.round(rank ?? 0)));
  for (let r = r0; r >= 0; r--) if (POR['me' + r]) return 'me' + r;
  for (let r = r0 + 1; r <= 9; r++) if (POR['me' + r]) return 'me' + r; // 低档的还没画好：先借最近的高一档，免得画风前后不一
  return null;
}
export const hasPor = (who, rank) => !!keyOf(who, rank);

// 表情符号画在脸的右上方（相对脸半径 --R 定位），尺寸 24×24 的小 SVG
const MARK = {
  angry: '<svg viewBox="0 0 24 24"><path d="M9 3q1 5-5 6M15 3q-1 5 5 6M9 21q1-5-5-6M15 21q-1-5 5-6" fill="none" stroke="#d6312b" stroke-width="2.6" stroke-linecap="round"/></svg>',
  worried: '<svg viewBox="0 0 24 24"><path d="M12 2Q4 13 6.5 17.5Q12 23 17.5 17.5Q20 13 12 2Z" fill="#cdeefb" stroke="#4f9cc6" stroke-width="1.6"/><path d="M9 14q-.5 2.5 1.5 3.5" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/></svg>',
  sad: '<svg viewBox="0 0 24 24"><path d="M5 3v9M10 2v12M15 3v8M20 2v10" stroke="#6f86b8" stroke-width="1.8" stroke-linecap="round" opacity=".75"/></svg>',
  surprised: '<svg viewBox="0 0 24 24"><path d="M5 9 2 3M11 7V1M17 9l4-6" stroke="#3b2a22" stroke-width="2.2" stroke-linecap="round"/></svg>',
  happy: '<svg viewBox="0 0 24 24"><path d="M12 2l1.8 5.4L19 9l-5.2 1.6L12 16l-1.8-5.4L5 9l5.2-1.6z" fill="#ffe27a" stroke="#d39b2f" stroke-width="1"/><path d="M19.5 14l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z" fill="#fff3b8"/></svg>',
  smug: '<svg viewBox="0 0 24 24"><path d="M12 4l1.5 4.5L18 10l-4.5 1.5L12 16l-1.5-4.5L6 10l4.5-1.5z" fill="#fff3b0" stroke="#d39b2f" stroke-width="1"/></svg>',
  stern: '<svg viewBox="0 0 24 24"><path d="M4 6h16M6 11h12" stroke="#4a3a52" stroke-width="2" stroke-linecap="round" opacity=".55"/></svg>',
};
const EXPR = new Set(['calm', 'stern', 'happy', 'worried', 'smug', 'sad', 'angry', 'surprised']);
// 有表情变体图时按这个顺序找（没有就用原图 + 漫画符号）
const EX_FALL = { stern: ['stern', 'angry'], worried: ['worried', 'sad'], smug: ['smug'], happy: ['happy'], sad: ['sad', 'worried'], angry: ['angry', 'stern'], surprised: ['surprised'] };
const exSrc = (p, ex) => (p.ex && (EX_FALL[ex] || []).map(k => p.ex[k]).find(Boolean)) || null;

// 返回 HTML 字符串；没有图返回 null。o.crop：圆头像（脸居中）。
export function porImg(who, expr = 'calm', o = {}) {
  const k = keyOf(who, o.rank);
  if (!k) return null;
  const p = POR[k], [fx, fy, fr] = p.face, ar = (p.w / p.h).toFixed(4);
  const vars = `--fx:${fx};--fy:${fy};--fr:${fr};--ar:${ar}`;
  if (o.crop) return `<span class="pcrop" style="${vars}"><img src="${p.src}" alt="" draggable="false" decoding="async"></span>`;
  const ex = EXPR.has(expr) ? expr : 'calm', v = exSrc(p, ex);
  // 变体叠在原图上面：变体还没下载完时先看到原图，不会闪空
  const top = v ? `<img class="pex" src="${v}" alt="" draggable="false" decoding="async">` : '';
  return `<span class="pimg ex-${ex}${v ? ' has-ex' : ''}" data-k="${k}" style="${vars}"><img src="${p.src}" alt="" draggable="false" decoding="async">${top}${MARK[ex] ? `<i class="pmark">${MARK[ex]}</i>` : ''}</span>`;
}
// 某人开口时把他的表情变体预取一遍（每人只做一次）
const warmed = new Set();
export function warmPor(who, rank) {
  const k = keyOf(who, rank);
  if (!k || warmed.has(k) || typeof Image === 'undefined') return;
  warmed.add(k);
  const p = POR[k];
  for (const src of new Set([...Object.values(p.ex || {}), p.blink, p.talk].filter(Boolean))) { const im = new Image(); im.decoding = 'async'; im.src = src; }
}

// 进游戏后空闲时把立绘都预取一遍（每张几十 KB），对话里换人不会先空一下
function preload() { for (const p of Object.values(POR)) { const im = new Image(); im.decoding = 'async'; im.src = p.src; } }
if (typeof window !== 'undefined' && typeof Image !== 'undefined') (window.requestIdleCallback || ((f) => setTimeout(f, 2500)))(preload);
// 画到 Canvas 上用（分享卡）：返回 { src, w, h, face } 或 null
export function porInfo(who, rank) { const k = keyOf(who, rank); return k ? POR[k] : null; }

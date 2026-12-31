// 美术：参数化 SVG（立绘、场景、图标、赏赐）；有 AI 立绘图的人物改用图（portraits.js）
import { porImg } from './portraits.js';

// ---------- 立绘（对话头像） ----------
// portrait(who, expr, { rank, crop }) → SVG 字符串。画布 200×280：脸中线 x=100，双眼 y≈150，光从左上来。
// 每张图的渐变、图案、裁切 id 都带独立前缀，同一页放多张头像也不会串色。
const OUT = '#3b2521';   // 统一描边：暖深棕，不用纯黑
const INK = '#2a1719';   // 眼线、睫毛
const SKIN = '#f8dcc8', SKIN_HI = '#fff1e7', SKIN_SH = '#e5ae96';
const HAIR = '#2a2229';
const LIP = '#cf4842';
const AU = '#e3a92c', AU_HI = '#fbe08e', AU_SH = '#9a6516';    // 金
const PEARL = '#fbf5e8', KING = '#2f86b8', CORAL = '#d4473a';  // 珍珠、点翠、珊瑚

let UID = 0;
const f = n => +n.toFixed(1);
const hx = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const mix = (a, b, t) => { const q = hx(b); return '#' + hx(a).map((v, i) => Math.round(v + (q[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
const lt = (c, t) => mix(c, '#fff8ee', t);
const dk = (c, t) => mix(c, '#170f22', t);
const lum = c => { const [r, g, b] = hx(c); return 0.299 * r + 0.587 * g + 0.114 * b; };
const stops = s => s.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a != null ? ` stop-opacity="${a}"` : ''}/>`).join('');
const lin = (id, s, v = 'x2="0" y2="1"') => `<linearGradient id="${id}" ${v}>${stops(s)}</linearGradient>`;
const rad = (id, s, v = '') => `<radialGradient id="${id}"${v}>${stops(s)}</radialGradient>`;
const so = (w = 1.6, c = OUT) => ` stroke="${c}" stroke-width="${w}"`;
const pa = (d, fill, more = '') => `<path d="${d}" fill="${fill}"${more}/>`;
const ln = (d, w, c = OUT, more = '') => pa(d, 'none', so(w, c) + more);
const dot = (x, y, r, fill, more = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"${more}/>`;
// 珠串：同一条路径画三遍（描边、珠子、高光）；dasharray 为 0 时每一小段都成了一颗圆珠
const beads = (d, r = 1.7, gap = 4.6, col = PEARL) => [[f(r * 2 + 1.2), '#7d6f5e', ''], [f(r * 2), col, ''], [f(r * .8), '#fff', ' transform="translate(-.5 -.5)"']]
  .map(([w, c, t]) => ln(d, w, c, ` stroke-dasharray="0 ${gap}"${t}`)).join('');
const inlay = (d, w, c, dash) => ln(d, w, c, ` stroke-dasharray="${dash}" stroke-linecap="butt"`);

// 人物：col 衣色（取 cast.js 的 col）· trim 织金镶边底色 · band 镶边外圈 · hw 头饰 · fh 前发 · face 脸型 · body 衣型
// 其余：acc 花色 · tassel 流苏档 · pat 衣纹（tuan 团花 / feng 团凤 / shou 团寿）· cape 披领 · collar 领约 · beads 朝珠
//       ear 耳饰（pearl 单珠 / three 一耳三钳）· liner 眼影眼线 · tilt 眼尾上挑 · sly 眯眼 · old 年长 · beard 胡须 · btn 顶戴 · feather 花翎
//       性格底色：hard 眉头压低 · meek 眉头上扬 · smile 平时带笑 · smirk 平时似笑非笑
const Q = { fh: 'qing', face: 'f', body: 'qing', trim: '#ecc770', ear: 'pearl' };   // 旗装女子
const M = { male: true, face: 'm', body: 'robe' };                                     // 男子：前额剃发，帽子压到额前
const WM = { male: true, west: true, face: 'm', fh: 'westm', body: 'westm', trim: '#eadcb2', hair: '#6b4a32', grey: '#b9b0a6', eye: '#4f6f8f' };
const CHAR = {
  me: { ...Q, col: '#7fa8c9', hw: 'bun', acc: ['#f2b8c6', '#fff3d6'], pin: AU },
  tao: { ...Q, col: '#8fb59a', trim: '#f4ecd8', face: 'young', hw: 'buns', acc: ['#f2a7b8'], locks: true, ear: '' },
  cui: { ...Q, col: '#c7848e', trim: '#f4ecd8', face: 'young', hw: 'buns', acc: ['#ffffff'], locks: true, ear: '' },
  gong: { ...Q, col: '#6b7f9a', trim: '#e8dcc0', hw: 'two', acc: ['#cfd8e3'] },
  maid: { ...Q, col: '#7d8fa8', trim: '#e8dcc0', hw: 'two', acc: ['#f2d0d8'], ear: '' },
  ai: { ...Q, col: '#45485c', trim: '#b9a27a', hw: 'bun', acc: ['#7fb3a3'], pin: '#7fb3a3', old: true, hair: '#4a4448', grey: '#b8b1b3', glasses: 'gold', hard: true },
  ying: { ...Q, col: '#a8324a', trim: '#e9c46a', hw: 'dala', acc: ['#e0475b', '#f7d36b', '#ffffff'], tassel: 1, liner: '#b0303c', brooch: true, pat: 'tuan', tilt: 1.2 },
  p_tang: { ...Q, col: '#d98ca0', trim: '#fff3e0', fh: 'bangs', hw: 'dala', acc: ['#ffffff', '#f7a1b5', '#ffffff'], tassel: 1 },
  p_yuan: { ...Q, col: '#5f8fbf', trim: '#f1dc9e', hw: 'bun', acc: ['#cfe3f7'], pin: AU, buyao: true },
  xiunv: { ...Q, col: '#9fb7cf', trim: '#eef0ee', hw: 'bun', acc: ['#f4c7d2'], pin: '#cfe2d0', rope: true },
  p_ling: { ...Q, col: '#a3b86c', trim: '#f4ecd8', fh: 'bangs', face: 'young', hw: 'buns', acc: ['#f2e6a6'], ear: '' },
  p_zheng: { ...Q, col: '#7a4f9a', trim: '#e9c46a', hw: 'dala', acc: ['#e9c46a', '#f2b8c6', '#e9c46a'], tassel: 1, liner: '#7a3a8a', mole: true },
  qh: { ...Q, col: '#cfa437', hw: 'phoenix', pat: 'feng', cape: '#2f4f7a', collar: true, ear: 'three' },
  yi: { ...Q, col: '#6b2d6e', trim: '#e3b04a', hw: 'dala', rich: true, acc: ['#d23a52', '#f7d36b', '#d23a52'], tassel: 3, pat: 'tuan', liner: '#8a2a7a', lips: '#b3203a', ear: 'three', sly: true, tilt: 1.6 },
  dow: { ...Q, col: '#4f3f63', trim: '#d9b25a', hw: 'dian', pat: 'shou', cape: '#2c2740', collar: true, ear: 'three', old: true, hair: '#3a3438', grey: '#cdc7c8', hard: true },
  emp: { ...M, col: '#e2b33c', trim: '#ecc770', band: '#3d5a80', hw: 'emp', body: 'dragon', beads: '#efe4c8' },
  fu: { ...M, col: '#3e5f8a', trim: '#8fa6c4', face: 'round', hw: 'eun', bead: '#c7352b', smile: true },
  herald: { ...M, col: '#2f4a6b', trim: '#8fa6c4', hw: 'eun', bead: '#3f7fbf', hard: true },
  eunuch: { ...M, col: '#4a4a5a', trim: '#9a9aaa', hw: 'eun', bead: '#8a8a9a' },
  qin: { ...M, col: '#3b2f4a', trim: '#c9a24a', hw: 'eun', bead: AU, whisk: true, sly: true, old: true, hard: true, smirk: true },
  guard: { ...M, col: '#2f4a6b', trim: '#8fa6c4', hw: 'guard', strap: true, hard: true },
  feng: { ...M, col: '#4b6a8a', trim: '#9fb4c8', hw: 'off', btn: '#e6f0f6', glasses: 'round', body: 'buzi', meek: true },
  student: { ...M, col: '#5b6f8f', trim: '#a9b6c8', face: 'young', hw: 'cap' },
  official: { ...M, col: '#4a4a6a', trim: '#a8a8c0', hw: 'off', btn: '#3f6fb0', body: 'buzi' },
  mu: { ...M, col: '#2f3560', trim: '#a8a8c8', hw: 'off', btn: CORAL, feather: true, body: 'buzi', beads: '#8a4a30', beard: 'mous', sly: true, hard: true },
  he: { ...M, col: '#5d7a5a', trim: '#b4c4a8', hw: 'off', btn: '#3f6fb0', body: 'buzi', beard: 'goatee', old: true },
  zhang: { ...M, col: '#6b2a2a', trim: '#c9a080', hw: 'off', btn: CORAL, feather: true, body: 'buzi', beads: '#5a7a5a', beard: 'long', old: true, brow: '#eeeae4', hard: true },
  ash: { west: true, fh: 'west', face: 'f', body: 'westf', hw: 'bonnet', col: '#6d8fb8', trim: '#f6f2ea', hair: '#9a5f32', eye: '#3f78a8', ear: 'pearl', smile: true },
  lady: { west: true, fh: 'west', face: 'f', body: 'westf', hw: 'bonnet', col: '#3f6f8f', trim: '#f4f1ea', hair: '#b07a3c', eye: '#3d6e8f', ear: 'pearl' },
  env: { ...WM, col: '#2e3f5c', hw: '', hard: true },
  sailor: { ...WM, col: '#c2362f', hw: 'tricorn', hair: '#1f1a1d', grey: '', eye: '#2e2420' },
  gardener: { ...WM, col: '#5c8a4a', hw: 'straw', hair: '#221c1e', grey: '', eye: '#2e2420' },
  lily: { west: true, fh: 'girl', face: 'child', body: 'girl', hw: 'bow', col: '#e7a3b8', trim: '#ffffff', hair: '#e2b75a', eye: '#4f8fc0', freckle: true, smile: true },
};
// 主角按位分换装（0 秀女 … 9 太后），头饰档位与 3D 一致：0–3 发髻小花，4–6 大拉翅流苏，7 凤钿珠串，8 凤冠明黄，9 钿子
const ME_BY_RANK = [
  { col: '#b4c4d2', trim: '#eef0ee', band: '#8ea2b4', acc: ['#f4c7d2'], pin: '#cfe2d0', rope: true },
  { col: '#9db7c9', trim: '#f3e6c4', acc: ['#f4c7d2', '#fff3d6'], pin: '#cfe2d0' },
  { col: '#7fa8c9', trim: '#f1dc9e', acc: ['#f2b8c6', '#fff3d6'] },
  { col: '#c98a9f', trim: '#f1dc9e', acc: ['#f2b8c6', '#fff3d6', '#f2b8c6'], buyao: true },
  { col: '#4f8a74', trim: '#f1d28a', hw: 'dala', acc: ['#f7d36b', '#ffffff', '#f7d36b'], tassel: 1, pat: 'tuan' },
  { col: '#b8564a', trim: '#f1d28a', hw: 'dala', acc: ['#f7d36b', '#ffd1dc', '#f7d36b'], tassel: 2, pat: 'tuan' },
  { col: '#cf9a2e', trim: '#2f4f7a', hw: 'dala', acc: ['#e0475b', '#ffffff', '#e0475b'], tassel: 3, pat: 'tuan', ear: 'three' },
  { col: '#dcaa2c', trim: '#2f4f7a', hw: 'feng', pat: 'feng', ear: 'three', collar: true },
  { col: '#f2c63a', trim: '#ecc770', hw: 'phoenix', pat: 'feng', ear: 'three', cape: '#2f4f7a', collar: true },
  { col: '#3b3a6a', trim: '#e3b04a', hw: 'dian', gilt: true, pat: 'shou', ear: 'three', cape: '#26254a', collar: true, beads: '#e9d9b0' },
];

const FACE = {
  f: 'M64 138C64 108 82 98 100 98S136 108 136 138C136 161 128 178 113 189Q100 197 87 189C72 178 64 161 64 138Z',
  young: 'M65 141C65 111 82 101 100 101S135 111 135 141C135 163 127 179 113 188Q100 194 87 188C73 179 65 163 65 141Z',
  child: 'M63 143C63 112 81 102 100 102S137 112 137 143C137 166 126 182 112 189Q100 194 88 189C74 182 63 166 63 143Z',
  m: 'M63 136C63 106 82 96 100 96S137 106 137 136C137 160 132 178 118 189Q100 199 82 189C68 178 63 160 63 136Z',
  round: 'M60 138C60 108 80 98 100 98S140 108 140 138C140 166 130 186 112 192Q100 196 88 192C70 186 60 166 60 138Z',
};
const HALF = { f: 36, young: 35, child: 37, m: 37, round: 40 };
const FH = {
  qing: 'M62 152C55 112 76 89 100 89C124 89 145 112 138 152C135 130 124 113 104 109L100 104.5L96 109C76 113 65 130 62 152Z',
  bangs: 'M62 152C55 112 76 89 100 89C124 89 145 112 138 152C136 140 133 132 129 127Q125 131 119 132Q116 124 110 124Q106 130 100 130Q94 130 90 124Q84 124 81 132Q75 131 71 127C67 132 64 140 62 152Z',
  west: 'M58 156C48 112 72 86 100 86C128 86 152 112 142 156C140 134 130 118 113 113Q106 112 100 104Q94 112 87 113C70 118 60 134 58 156Z',
  westm: 'M61 146C52 104 72 82 98 83C104 79 112 80 116 84C136 88 149 108 139 146L133 147C132 134 130 122 124 110C114 112 96 118 80 118C72 124 69 134 68 147Z',
  girl: 'M58 154C48 110 74 86 100 86C126 86 152 110 142 154Q140 132 132 126Q127 134 119 129Q114 120 106 126Q100 132 94 126Q86 120 81 129Q73 134 68 126Q60 132 58 154Z',
};

// 八种表情：眼睛（h 上眼睑高 · b 下眼睑深 · t 内眼角下压 · ir 瞳孔大小 · dx/dy 视线）、眉毛、嘴、腮红
const EYE = {
  calm: { h: 8.5, b: 6 },
  happy: { shut: 1 },
  smug: { h: 4.4, b: 5.2, t: .5, dx: 2.4, dy: 2.2 },
  angry: { h: 6.4, b: 5.6, t: 3.4, ir: .88 },
  worried: { h: 9, b: 6.6, t: -2.6, ir: .86 },
  surprised: { h: 10.6, b: 8.2, ir: .72 },
  stern: { h: 5.8, b: 5.6, t: 1.6 },
  sad: { h: 6, b: 5.6, t: -3.2, dy: 2.4 },
};
const BROW = {   // 左眉：内端 x,y · 弧顶 x,y · 外端 x,y（右眉镜像；smug 单挑右眉）
  calm: [95, 134, 84, 127, 72, 135],
  happy: [95, 132, 84, 124.5, 72, 133],
  smug: [95, 136.5, 84, 132.5, 72, 137],
  angry: [96, 140, 85, 131, 72, 128.5],
  worried: [95, 128.5, 85, 128.5, 73, 136.5],
  surprised: [95, 127, 84, 118.5, 72, 127],
  stern: [96, 137, 85, 132.5, 72, 133.5],
  sad: [95, 127.5, 85, 131, 73, 139],
};
const BLUSH = { calm: .5, happy: .9, smug: .45, angry: .65, worried: .35, surprised: .6, stern: .2, sad: .3 };

const flowerDef = u => `<g id="${u}F"${so(.7)}><g fill="currentColor"><circle cy="-4.6" r="4"/><circle cx="4.4" cy="-1.4" r="4"/><circle cx="2.7" cy="3.7" r="4"/><circle cx="-2.7" cy="3.7" r="4"/><circle cx="-4.4" cy="-1.4" r="4"/></g>${dot(0, 0, 3.4, '#fff', ' opacity=".4" stroke="none"')}${dot(0, 0, 1.9, AU)}</g>`;
const phoenixDef = u => `<g id="${u}P"${so(.8, AU_SH)}><g fill="url(#${u}g)"><path d="M0 0C-2-10-1-20 0-26C1-20 2-10 0 0ZM0 0C-5-8-10-16-16-20C-11-13-7-6 0 0ZM0 0C5-8 10-16 16-20C11-13 7-6 0 0ZM0 2C-8-2-16-6-22-6C-16-2-8 2 0 2ZM0 2C8-2 16-6 22-6C16-2 8 2 0 2Z"/>` +
  `<path d="M-2 3C-8-1-16-2-24 0L-20 3L-24 6L-18 7L-20 10C-12 9-6 7-2 6ZM2 3C8-1 16-2 24 0L20 3L24 6L18 7L20 10C12 9 6 7 2 6Z"/><ellipse cy="4" rx="3.4" ry="4.6"/><circle cy="-1.5" r="2.8"/></g>` +
  `<path d="M-1 .6L0 3.2L1 .6Z" fill="${CORAL}" stroke="none"/><path d="M0-4.2V-8M-1.6-4L-3-7.4M1.6-4L3-7.4" fill="none"/><g stroke="none">${[[0, -24], [-14, -18.5], [14, -18.5], [-20, -5.6], [20, -5.6]].map(([x, y]) => dot(x, y, 1.4, KING)).join('')}</g></g>`;
const fl = (u, x, y, col, s = 1) => `<use href="#${u}F" transform="translate(${x} ${y})${s === 1 ? '' : ` scale(${s})`}" color="${col}"/>`;

function robePattern(c, u) {
  const m = lum(c.col) > 140 ? dk(c.col, .3) : mix(c.col, AU, .6);
  const one = (x, y) => c.pat === 'tuan'
    ? `<circle cx="${x}" cy="${y}" r="4.58" fill="none" stroke-width="2.8" stroke-dasharray="0 3.6"/>${dot(x, y, 1.7, m)}`
    : c.pat === 'feng'
      ? `<circle cx="${x}" cy="${y}" r="6.6" fill="none" stroke-width="1.2"/><circle cx="${x}" cy="${y}" r="3.82" fill="none" stroke-width="2.4" stroke-dasharray="0 3"/>${dot(x, y, 1.5, m)}`
      : `<circle cx="${x}" cy="${y}" r="6.2" fill="none" stroke-width="1.3"/><path d="M${x - 3} ${y - 2.8}h6M${x - 3} ${y}h6M${x - 3} ${y + 2.8}h6M${x} ${y - 4.4}v8.8" fill="none" stroke-width="1.1"/>`;
  return `<pattern id="${u}p" width="36" height="32" patternUnits="userSpaceOnUse"><g stroke="${m}">${one(9, 8)}${one(27, 24)}</g></pattern>`;
}

function defs(c, u, F) {
  const hw = c.hw || '', hair = c.hair || HAIR, ec = c.eye || '#5b3427';
  let d = rad(u + 's', [[0, SKIN_HI], [.5, SKIN], [1, SKIN_SH]], ' cx="88" cy="128" r="84" gradientUnits="userSpaceOnUse"') +
    rad(u + 'b', [[0, '#f2867a', .65], [1, '#f2867a', 0]]) +
    rad(u + 'd', [[0, '#3a1428', .3], [1, '#3a1428', 0]]) +
    lin(u + 'r', [[0, lt(c.col, .3)], [.45, c.col], [1, dk(c.col, .38)]], 'x2=".4" y2="1"') +
    lin(u + 'h', [[0, lt(hair, .22)], [.55, hair], [1, dk(hair, .2)]]) +
    lin(u + 'i', [[0, dk(ec, .55)], [.5, ec], [1, lt(ec, .5)]]) +
    `<clipPath id="${u}f"><path d="${F}"/></clipPath>`;
  if (!c.west) d += `<pattern id="${u}t" width="6" height="6" patternUnits="userSpaceOnUse"><rect width="6" height="6" fill="${c.trim}"/><path d="M0 3L3 0L6 3L3 6Z" fill="none"${so(.7, dk(c.trim, .3))}/>${dot(3, 3, .9, lt(c.trim, .6))}</pattern>`;
  if (c.pat) d += robePattern(c, u);
  if (/dala|feng|emp|off|eun/.test(hw)) d += lin(u + 'k', [[0, '#5a4c5e'], [.5, '#271e2a'], [1, '#110b14']]);
  if (/feng|phoenix|emp|off/.test(hw)) d += lin(u + 'g', [[0, AU_HI], [.5, AU], [1, AU_SH]]);
  if (/guard|straw/.test(hw)) d += lin(u + 'w', [[0, '#eedba8'], [1, '#b39456']]);
  if (/bun|two|dala|dian|bonnet/.test(hw)) d += flowerDef(u);
  if (/feng|phoenix/.test(hw)) d += phoenixDef(u);
  return `<defs>${d}</defs>`;
}

// 脸后面：发髻、燕尾、西洋长发、花翎
function back(c, u) {
  const H = `url(#${u}h)`, hl = lt(c.hair || HAIR, .42);
  let s = '';
  if (c.male && !c.west) s += pa('M61 110C57 132 59 156 68 172H132C141 156 143 132 139 110Z', H, so(1.4));   // 脑后的头发（前额剃净）
  if (c.feather) s += pa('M112 86C132 80 156 86 174 104C162 100 142 96 116 96Z', '#2c6a58', so(1.1)) + ln('M118 90Q146 90 170 102', .9, '#5fa08a') +
    `<g transform="rotate(28 167 100)"><ellipse cx="167" cy="100" rx="7.5" ry="5" fill="${AU}"${so(.8)}/><ellipse cx="167.5" cy="100" rx="4" ry="2.8" fill="#2a8a7a"/>${dot(168, 100, 1.8, '#1f3f8f')}</g>`;
  if (c.hw === 'guard') s += pa('M108 74C126 66 150 72 164 90C146 84 128 82 110 84Z', '#24304a', so(1.1));
  if (c.hw === 'bun') s += `<ellipse cx="100" cy="84" rx="25" ry="17" fill="${H}"${so()}/>` + ln('M83 78Q100 69 117 78', 2.2, hl, ' opacity=".7"');
  if (c.hw === 'buns') s += [70, 130].map(x => dot(x, 90, 16, H, so()) + ln(`M${x - 9} 84Q${x} 77 ${x + 9} 84`, 2, hl, ' opacity=".7"')).join('');
  if (c.fh === 'qing' || c.fh === 'bangs') s += pa('M74 176C77 196 88 205 100 206C112 205 123 196 126 176L132 200C126 213 114 219 100 219C86 219 74 213 68 200Z', H, so());
  if (c.fh === 'west') s += pa('M60 132C46 172 50 204 64 218L84 208C72 190 70 160 74 134ZM140 132C154 172 150 204 136 218L116 208C128 190 130 160 126 134Z', H, so());
  if (c.fh === 'girl') s += pa('M60 128C40 158 42 204 62 222Q72 214 82 220L86 206C70 190 68 160 72 132ZM140 128C160 158 158 204 138 222Q128 214 118 220L114 206C130 190 132 160 128 132Z', H, so());
  return s;
}

// 衣身：渐变底色 + 衣纹 + 褶皱阴影 + 头部投影
const BODY = 'M12 280C16 238 48 216 82 208H118C152 216 184 238 188 280Z';
function body(c, u) {
  const R = `url(#${u}r)`;
  let s = pa(BODY, R, so(2));
  if (c.pat) s += pa(BODY, `url(#${u}p)`, ' opacity=".55"');
  s += ln('M42 280C46 256 56 242 70 236M158 280C154 256 144 242 130 236', 1.4, dk(c.col, .45), ' opacity=".5"') +
    ln('M30 262C35 248 46 236 62 228', 2.4, lt(c.col, .55), ' opacity=".25"');
  if (c.body === 'westf' || c.body === 'girl') s += [1, -1].map(m => `<g${m < 0 ? ' transform="matrix(-1 0 0 1 200 0)"' : ''}>${pa('M14 280C10 254 22 234 44 226C62 230 72 250 68 280Z', R, so(1.8))}${ln('M28 246Q44 236 58 246', 1.2, dk(c.col, .35), ' opacity=".6"')}</g>`).join('');
  if (c.body === 'westm') s += pa('M78 214L81 195Q100 203 119 195L122 214Z', dk(c.col, .25), so(1.6));
  return s + `<ellipse cx="100" cy="214" rx="38" ry="10" fill="url(#${u}d)"/>`;
}

function neck(c, u, w) {
  return [100 - w, 100 + w].map(x => `<ellipse cx="${x}" cy="151" rx="6.2" ry="9.6" fill="url(#${u}s)"${so(1.5)}/>` + ln(`M${x < 100 ? x - 1.6 : x + 1.6} 146q${x < 100 ? -2 : 2} 5 0 10`, 1.2, SKIN_SH)).join('') +
    pa('M89 172V210Q100 216 111 210V172Z', '#f2ccb6', so(1.5)) + pa('M89 178Q100 197 111 178V172H89Z', SKIN_SH, ' opacity=".8"');
}

// 领口、大襟、披领、补子、朝珠……（画在脖子前面）
const band = (d, c, u) => ln(d, 11) + ln(d, 9, c.band || dk(c.col, .5)) + pa(d, 'none', ` stroke="url(#${u}t)" stroke-width="5"`);
function collar(c, u) {
  const b = c.body;
  if (b === 'westf') return pa('M78 209C84 230 116 230 122 209Z', SKIN, so(1.4)) +
    pa('M68 212C78 240 122 240 132 212L138 217C126 252 74 252 62 217Z', c.trim, so(1.4)) + ln('M64 222C76 252 124 252 136 222', 2.4, '#fff', ' stroke-dasharray="0 4"') +
    `<ellipse cx="100" cy="242" rx="6.5" ry="8" fill="#f3e3d0"${so(2.2, AU)}/>` + ln('M99 237q4 2 2 5q3 2 1 5', 1.3, '#b98f72');
  if (b === 'westm') return pa('M86 210L100 280L114 210Z', c.trim, so(1.4)) + beads('M100 240V278', 1.8, 9, AU) +
    pa('M84 208L64 238L82 242L96 280H90L76 248Z', dk(c.col, .12), so(1.5)) + pa('M116 208L136 238L118 242L104 280H110L124 248Z', dk(c.col, .12), so(1.5)) +
    ln('M84 208L64 238M116 208L136 238', 1.5, AU, ' stroke-dasharray="3 2.4"') +
    pa('M86 206Q100 214 114 206L112 222Q106 228 104 236L100 246L96 236Q94 228 88 222Z', '#fbfaf6', so(1.4)) + ln('M95 216Q100 221 105 216M97 229H103', .9, '#c9c2b6');
  if (b === 'girl') return pa('M80 207C70 216 74 230 92 228L100 216L108 228C126 230 130 216 120 207Z', '#fff', so(1.4)) +
    pa('M100 219C94 212 88 214 90 220C92 225 97 222 100 220ZM100 219C106 212 112 214 110 220C108 225 103 222 100 220Z', '#e86f92', so(1)) + dot(100, 219.5, 2.2, '#d65a80', so(.8));
  let s = '';
  if (b === 'buzi') s += ln('M100 216V280', 1.6) + `<rect x="80" y="232" width="40" height="38" fill="#1f2b40"${so(2.2, AU)}/>` + dot(112, 241, 3.4, CORAL) +
    pa('M86 256C90 247 99 244 106 248C101 248 99 251 99 254L111 259L98 258L91 264Z', '#f4f0e6', so(.8)) + ln('M82 266q4-3 8 0t8 0t8 0t8 0t8 0', 1.3, '#79a8cf');
  else if (!c.cape) s += band('M100 220C114 232 134 235 150 231L157 280', c, u);
  if (c.cape) s += pa('M40 242C58 226 76 216 86 209H114C124 216 142 226 160 242C140 256 122 262 100 263C78 262 60 256 40 242Z', c.cape, so(1.8)) +
    ln('M47 241C62 230 78 222 88 215H112C122 222 138 230 153 241', 1.6, AU) + ln('M60 244q4-6 8 0q4-6 8 0M124 244q4-6 8 0q4-6 8 0M92 254q4-6 8 0q4-6 8 0', 1.3, AU, ' opacity=".9"');
  s += band('M83 209C89 221 111 221 117 209', c, u);
  if (b === 'dragon') s += dot(100, 246, 17, lt(c.col, .25), so(1.8, AU_SH)) + dot(100, 246, 13.6, 'none', so(.9, AU_SH) + ' stroke-dasharray="1.6 2.2"') +
    ln('M92 255C86 247 92 239 100 240C108 241 108 250 101 250C96 250 96 245 100 245', 2.6, AU_SH) + dot(104, 237.5, 2.6, AU, so(.8, AU_SH)) + ln('M103 235l-1.4-3M105.4 235.4l1.4-3', 1, AU_SH) +
    dot(108.5, 252.5, 2, CORAL) + ln('M88 238q2.5-2.5 5 0M106 257q2.5-2.5 5 0', 1.1, AU_SH);
  if (c.collar) s += ln('M85 211Q100 224 115 211', 3.6, AU) + [[85, 211], [100, 217.6], [115, 211]].map(([x, y]) => dot(x, y, 2.4, CORAL, so(.6))).join('');
  if (c.beads) s += beads('M80 212C74 248 88 270 100 274C112 270 126 248 120 212', 2.3, 5.4, c.beads) + dot(100, 276, 3.6, CORAL, so(.8));
  if (c.brooch) s += `<ellipse cx="100" cy="230" rx="7" ry="9" fill="#f6ebdc"${so(2.4, AU)}/>` + ln('M98 225q4 2 2 5q3 2 1 5', 1.4, '#b9a58a');
  if (c.whisk) s += ln('M150 280L138 208', 4.4, '#6b3f24') + dot(138, 207, 3.4, AU, so(1)) + pa('M138 207C152 214 160 236 162 266C152 248 144 232 134 218Z', '#f3f0ea', so(1.2)) + ln('M141 214Q152 232 156 254M138 218Q146 234 150 252', .8, '#cfc8bd');
  if (c.strap) s += ln('M60 224L150 280', 10) + ln('M60 224L150 280', 7.6, '#7a5432') + `<rect x="97" y="241" width="10" height="12" rx="1.5" fill="${AU}"${so(1)} transform="rotate(32 102 247)"/>`;
  return s;
}

function face(c, u, ex, w, F) {
  let s = pa(F, `url(#${u}s)`, so(2));
  if (c.ear) s += [100 - w - 1.5, 100 + w + 1.5].map(x => c.ear === 'three'
    ? ln(`M${x} 157V170`, 1, AU) + [158, 163.5, 169].map(y => dot(x, y, 2, PEARL, so(.6))).join('')
    : ln(`M${x} 158V163`, 1.2, AU) + dot(x, 166, 2.7, PEARL, so(.7))).join('');
  s += `<g fill="url(#${u}b)" opacity="${f(BLUSH[ex] * (c.male ? .45 : 1))}"><ellipse cx="77" cy="166" rx="10" ry="5.5"/><ellipse cx="123" cy="166" rx="10" ry="5.5"/></g>`;
  if (ex === 'happy' && !c.male) s += ln('M71 166l2.4-3.4M75.5 167l2.4-3.4M80 166l2.4-3.4M120 166l2.4-3.4M124.5 167l2.4-3.4M129 166l2.4-3.4', 1, '#e0786c', ' opacity=".8"');
  s += ln('M101.5 157Q103.5 161.5 100 163', 1.5, '#d4937c');
  if (c.old) s += ln('M91 167Q88.5 172 91 176.5M109 167Q111.5 172 109 176.5', 1.2, SKIN_SH, ' opacity=".85"');
  if (c.freckle) s += ln('M73 162h.1M77 164h.1M71 166h.1M127 162h.1M123 164h.1M129 166h.1', 1.7, '#d9906e');
  if (c.mole) s += dot(125, 161, 1.6, '#3a2522');
  return s;
}

// 眼睛：眼白 → 虹膜渐变 → 瞳孔 → 下缘反光 → 眼睑投影 → 两点高光（都裁在眼白里）→ 下睫毛、双眼皮、上睫毛
function eye(cx, s, P, c, u, ex) {
  const Y = 150, W = c.face === 'child' ? 11 : c.male ? 9.5 : 10;
  const ec = c.eye || '#5b3427';
  if (P.shut) return ln(`M${cx + s * W} ${Y + 2}Q${cx} ${Y - 9} ${cx - s * W} ${Y + 2}`, 2.8, INK) + (c.male ? '' : ln(`M${cx + s * W} ${Y + 2}l${s * 3.6}-1.2`, 1.8, INK));
  const m = (c.male ? .8 : c.face === 'child' ? 1.12 : c.face === 'young' ? 1.06 : 1) * (c.old ? .86 : 1) * (c.sly ? .86 : 1);
  const h = P.h * m, b = P.b * m, t = P.t || 0, ir = (P.ir || 1) * (c.male ? .84 : 1) * (c.face === 'child' ? 1.08 : 1);
  const ox = cx + s * W, oy = f(Y - t * .4 - (c.tilt || 0)), ix = cx - s * W, iy = Y + t;
  const tx = cx + s * 2, ty = f(Y - 2 * h), by = f(Y + 2 * b);
  const d = `M${ox} ${oy}Q${tx} ${ty} ${ix} ${iy}Q${cx} ${by} ${ox} ${oy}Z`;
  const gx = cx + (P.dx || 0), gy = Y + 1 + (P.dy || 0), id = u + (s < 0 ? 'L' : 'R');
  let r = '';
  if (c.liner) r += `<ellipse cx="${cx + s * 4}" cy="${f(Y - h + 1)}" rx="10" ry="${f(3 + h * .3)}" fill="${c.liner}" opacity=".3"/>`;
  r += `<clipPath id="${id}"><path d="${d}"/></clipPath>` + pa(d, '#fffaf3') +
    `<g clip-path="url(#${id})"><ellipse cx="${gx}" cy="${gy}" rx="${f(7 * ir)}" ry="${f(8.3 * ir)}" fill="url(#${u}i)"${so(.8, dk(ec, .5))}/>` +
    `<ellipse cx="${gx}" cy="${f(gy + .8)}" rx="${f(3.2 * ir)}" ry="${f(4.1 * ir)}" fill="${dk(ec, .7)}"/>` +
    `<ellipse cx="${gx}" cy="${f(gy + 5 * ir)}" rx="${f(4.6 * ir)}" ry="${f(2.4 * ir)}" fill="${lt(ec, .65)}" opacity=".55"/>` +
    ln(`M${ox} ${oy}Q${tx} ${ty} ${ix} ${iy}`, 3, '#b98d86', ' opacity=".3"') +
    dot(f(gx - 2.6 * ir), f(gy - 3.3 * ir), f(2.6 * ir), '#fff') + dot(f(gx + 2.9 * ir), f(gy + 3.4 * ir), f(1.2 * ir), '#fff', ' opacity=".9"') +
    (ex === 'sad' ? ln(`M${cx - 5} ${f(Y + b - .8)}Q${cx} ${f(Y + b + 1)} ${cx + 5} ${f(Y + b - .8)}`, 1.3, '#fff') : '') + '</g>';
  r += ln(`M${ox} ${oy}Q${(ox + cx) / 2} ${f((oy + by) / 2)} ${cx} ${f(.25 * oy + .5 * by + .25 * iy)}`, 1, INK, ' opacity=".55"') +
    ln(`M${ox - s} ${f(oy - 3.2)}Q${tx} ${f(ty - 4.4)} ${ix + s * 3} ${f(iy - 3.6)}`, .9, INK, ' opacity=".35"') +
    pa(`M${f(ox + s * 1.4)} ${f(oy - .8)}Q${tx + s} ${f(ty - 2.6)} ${ix} ${f(iy + .2)}Q${tx} ${f(ty + 2.6)} ${ox} ${f(oy + 1.4)}Z`, INK);
  if (!c.male) r += pa(`M${ox} ${oy}l${f(s * 4.2)}-2.4l${f(-s * .4)} 3Z`, INK, so(.6, INK));
  if (c.liner) r += ln(`M${ox} ${oy}l${f(s * 7.5)}-4.8`, 1.6, INK);
  if (c.old) r += ln(`M${cx - 6} ${f(by + 1.6)}Q${cx} ${f(by + 4.4)} ${cx + 6} ${f(by + 1.6)}`, 1.1, SKIN_SH);
  return r;
}

function brows(ex, c) {
  const k = c.hard && !/surprised|worried|sad/.test(ex) ? 1.8 : c.meek && /calm|stern|happy/.test(ex) ? -2 : 0;
  const L = [...BROW[ex]], R = ex === 'smug' ? [105, 131, 116, 121.5, 128, 129.5] : [200 - L[0], L[1], 200 - L[2], L[3], 200 - L[4], L[5]];
  L[1] += k; R[1] += k;
  const bushy = c.beard === 'long', w = bushy ? 5 : c.male ? 3.8 : 2.6, col = c.brow || dk(c.hair || HAIR, .3);
  const one = ([ix, iy, mx, my, ox, oy]) => pa(`M${ix} ${f(iy - w / 2)}Q${mx} ${f(my - w * .75)} ${ox} ${bushy ? oy + 3 : oy}Q${mx} ${f(my + w * .35)} ${ix} ${f(iy + w / 2)}Z`, col, so(bushy ? .8 : .7, bushy ? '#8f877e' : col));
  return one(L) + one(R);
}

function glasses(c) {
  const gold = c.glasses === 'gold', col = gold ? '#b48a3c' : '#2f2a2e', r = gold ? 12.5 : 10.5;
  return `<g fill="#fff" fill-opacity=".14"${so(gold ? 1.8 : 1.5, col)}>${dot(84, 150, r, '#fff')}${dot(116, 150, r, '#fff')}</g>` +
    ln(`M${100 - 16 + r} 148Q100 145 ${116 - r} 148M${84 - r} 147L63 143M${116 + r} 147L137 143`, 1.6, col) + ln('M77 143l5-3M109 143l5-3', 1.6, '#fff', ' opacity=".7"');
}

function mouth(ex, c) {
  const lip = c.lips || (c.male ? '#a5584b' : LIP);
  if (ex === 'calm' && c.smirk) ex = 'smug';
  if (ex === 'calm' && c.smile) return ln('M94 176Q100 180.5 106 176', 1.9, lip);
  const open = (d, tongue) => pa(d, '#8e2f33', so(1.2)) + pa(tongue, '#e47f76');
  switch (ex) {
    case 'happy': return open('M90 173Q100 176 110 173Q109 186.5 100 187Q91 186.5 90 173Z', 'M94.5 183Q100 179.5 105.5 183Q100 187.5 94.5 183Z');
    case 'surprised': return open('M95.5 178Q95.5 172 100 172Q104.5 172 104.5 178Q104.5 184 100 184Q95.5 184 95.5 178Z', 'M97 182Q100 180 103 182Q100 184 97 182Z');
    case 'smug': return ln('M92 177.5Q101.5 180 109.5 172', 2.2, lip) + ln('M110 171.6q1.6.6 1.6 2.4', .9, lip);
    case 'angry': return pa('M91 174.5Q100 171.5 109 174.5L108 181Q100 183.5 92 181Z', '#fffaf3', so(1.4)) + ln('M92 177.8H108', .8, '#c9b6ae');
    case 'worried': return ln('M93 178Q96.5 175 100 178T107 178', 2, lip);
    case 'stern': return ln('M93 177.5Q100 176.3 107 177.5', 2.2, lip);
    case 'sad': return ln('M94 179.5Q100 174.5 106 179.5', 2, lip);
  }
  return c.male ? ln('M94 177Q100 179.2 106 177', 1.9, lip) : pa('M95 175.6Q97.5 174 100 175.2Q102.5 174 105 175.6Q100 180 95 175.6Z', lip);
}

function beard(c) {
  switch (c.beard) {
    case 'long': return pa('M100 168C94 165 86 168 80 178C88 173 94 172 100 173C106 172 112 173 120 178C114 168 106 165 100 168Z', '#f2efea', so(1, '#8f877e')) +
      pa('M86 184C84 204 92 228 100 246C108 228 116 204 114 184C108 190 92 190 86 184Z', '#f2efea', so(1, '#8f877e')) + ln('M94 196Q96 216 100 236M106 196Q104 216 100 236', 1, '#cfc8bf');
    case 'goatee': return pa('M100 170C96 168 90 170 87 175C92 172 96 172 100 172.5C104 172 108 172 113 175C110 170 104 168 100 170Z', '#5a5254') + pa('M93 186Q100 204 107 186Q100 191 93 186Z', '#5a5254', so(.8));
    case 'mous': return ln('M98.5 170.5C94.5 170 90.5 172 87.5 176.5M101.5 170.5C105.5 170 109.5 172 112.5 176.5', 1.8, '#2a2224') + pa('M98 189L100 198L102 189Z', '#2a2224');
  }
  return '';
}

const curls = (at, H, hl) => at.map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="5.4" ry="8" fill="${H}"${so(1.2)}/>`).join('') + ln(at.map(([x, y]) => `M${x - 2} ${y - 5}q4 2 1.5 6q-2 3 1 5`).join(''), 1.2, hl, ' opacity=".75"');
// 前发：先在额头上投一层发影（裁在脸里），再画头发、发丝高光
function hair(c, u) {
  const k = c.fh, d = FH[k];
  if (!d) return '';
  const H = `url(#${u}h)`, hc = c.hair || HAIR, hl = lt(hc, .5);
  let s = `<g clip-path="url(#${u}f)">${pa(d, SKIN_SH, ' opacity=".38" transform="translate(1 3.2)"')}</g>` + pa(d, H, so(1.6));
  if (k === 'westm') s += (c.grey ? ln('M62.6 128Q62 137 63.6 145M65.8 127Q65.4 136 66.6 144M137.4 128Q138 137 136.4 145M134.2 127Q134.6 136 133.4 144', 1, c.grey, ' opacity=".8"') : '') + pa('M84 100C92 92 106 90 120 93C108 95 96 99 88 106Z', hl, ' opacity=".5"');
  else s += ln('M73 121Q75 114 78.5 109M83 105Q87 101.5 91.5 99.5M108.5 99.5Q113 101.5 117 105M121.5 109Q125 114 127 121', 2.6, hl, ' opacity=".6"');   // 断续的发丝光环
  s += ln(k === 'westm' ? 'M124 110C112 104 92 104 76 116M128 98C116 94 96 96 80 106M130 100C136 108 138 118 138 128' : 'M100 92C88 94 76 103 70 118M100 92C112 94 124 103 130 118', 1, lt(hc, .3), ' opacity=".7"');
  if (c.grey && k !== 'westm') s += ln('M70 128C72 112 84 100 98 95M130 128C128 112 116 100 102 95', 2.4, c.grey, ' opacity=".8"');
  if (c.locks) s += pa('M67 130C62 144 62 160 66 174C68 164 70 150 73 139ZM133 130C138 144 138 160 134 174C132 164 130 150 127 139Z', H, so(1.3));
  if (k === 'west') {
    const at = [[59, 150], [56, 164], [59, 178], [141, 150], [144, 164], [141, 178]];
    s += curls(at, H, hl);
  }
  if (k === 'girl') s += curls([[58, 152], [56, 167], [142, 152], [144, 167]], H, hl);
  return s;
}

// 头饰
function dala(c, u) {   // 大拉翅：缎面扇形板 + 头正大花 + 珍珠边 + 流苏
  const a = c.acc, n = c.tassel || 0;
  let s = pa('M64 102C52 88 38 68 28 50Q100 34 172 50C162 68 148 88 136 102Q100 94 64 102Z', `url(#${u}k)`, so(1.8)) +
    pa('M40 54Q100 40 160 54L155 60Q100 47 45 60Z', '#fff', ' opacity=".12"') + ln('M31 51Q100 35.5 169 51', 1.2, '#8a7a90', ' opacity=".6"') +
    pa('M62 108C60 94 78 86 100 86C122 86 140 94 138 108Q100 98 62 108Z', `url(#${u}h)`, so(1.5)) + beads('M58 97Q100 85 142 97', 1.6, 4.4) +
    pa('M88 70q-10-8-18-2q8 6 18 2ZM112 70q10-8 18-2q-8 6-18 2Z', '#5e9a6c', so(.8)) + fl(u, 70, 75, a[0], 1.15) + fl(u, 130, 75, a[2] || a[0], 1.15);
  if (c.rich) s += beads('M44 70Q100 54 156 70', 1.5, 4.2) + fl(u, 47, 62, a[1], .8) + fl(u, 153, 62, a[1], .8);
  s += fl(u, 100, 64, a[1] || a[0], 1.55);
  if (n) {   // 流苏：右侧一挂，三档以上左右各一挂
    const y = 128 + n * 14, sides = n >= 3 ? [1, -1] : [1], ends = [];
    let d = '';
    for (const m of sides) {
      const X = x => 100 + m * (x - 100);
      d += `M${X(150)} 84Q${X(155)} ${y - 30} ${X(153)} ${y}M${X(156)} 82Q${X(162)} ${y - 34} ${X(160)} ${y - 6}`;
      ends.push([X(153), y], [X(160), y - 6]);
    }
    s += beads(d, 1.5, 4.2) + ends.map(([x, yy]) => dot(x, yy + 1, 2.2, AU, so(.7))).join('') + pa(ends.map(([x, yy]) => `M${x - 2.6} ${yy + 3}h5.2l1.6 9h-8.4Z`).join(''), '#d8413f', so(.8));
  }
  return s;
}
function fengdian(c, u) {   // 凤钿：点翠 + 金凤 + 两侧珠串
  return pa('M58 108C54 82 72 58 100 54C128 58 146 82 142 108Q100 96 58 108Z', `url(#${u}k)`, so(1.8)) +
    inlay('M64 98Q100 72 136 98', 6, KING, '6 2.6') + inlay('M74 80Q100 61 126 80', 5, lt(KING, .3), '5 2.4') +
    ln('M60 104Q100 92 140 104', 2.6, AU) + beads('M62 100Q100 87 138 100', 1.5, 4.2) + `<use href="#${u}P" transform="translate(100 58)"/>` +
    beads([-1, 1].map(m => { const x = 100 + m * 40; return `M${x} 104Q${x + m * 5} 134 ${x + m * 2} 168M${x - m * 6} 106Q${x - m * 2} 132 ${x - m * 3} 158`; }).join(''), 1.5, 4.2) +
    dot(62, 171, 2.6, CORAL, so(.6)) + dot(138, 171, 2.6, CORAL, so(.6));
}
function phoenixCrown(c, u) {   // 凤冠：金架、珊瑚、三只金凤、长珠串
  return pa('M58 106C54 82 72 62 100 60C128 62 146 82 142 106Q100 94 58 106Z', '#2c2034', so(1.8)) + inlay('M66 93Q100 77 134 93', 4.6, KING, '5 2.4') +
    ln('M62 100Q100 86 138 100M68 84Q100 66 132 84', 3, AU) + ln('M82 96L86 70M118 96L114 70M100 92V64', 2, AU) +
    [[100, 79], [80, 87], [120, 87]].map(([x, y]) => dot(x, y, 3.4, CORAL, so(.8, AU_SH)) + dot(x - 1, y - 1, 1, '#fff', ' opacity=".7"')).join('') +
    `<use href="#${u}P" transform="translate(63 76) scale(-.7 .7)"/><use href="#${u}P" transform="translate(137 76) scale(.7)"/><use href="#${u}P" transform="translate(100 47) scale(1.15)"/>` +
    beads('M60 104Q100 90 140 104', 1.7, 4.6) +
    beads([-1, 1].map(m => { const x = 100 + m * 41; return `M${x} 102Q${x + m * 6} 140 ${x + m * 3} 182M${x - m * 6} 105Q${x - m} 138 ${x - m * 2} 172`; }).join(''), 1.5, 4.3) +
    [-1, 1].map(m => dot(100 + m * 44, 185, 2.8, CORAL, so(.6)) + dot(100 + m * 39, 175, 2.4, '#5fae8f', so(.6))).join('');
}
function dianzi(c, u) {   // 钿子：深色底、点翠成行、珍珠、寿字团
  const g = c.gilt;
  return pa('M56 108C52 84 68 60 100 50C132 60 148 84 144 108Q100 96 56 108Z', '#1d2035', so(1.8)) +
    inlay('M62 100Q100 84 138 100', 5, KING, '5 2.2') + inlay('M70 85Q100 67 130 85', 4.4, g ? AU : KING, '4.6 2.2') + inlay('M80 70Q100 57 120 70', 4, lt(KING, .3), '4 2') +
    beads('M64 93Q100 77 136 93', 1.5, 4.2) + beads('M74 78Q100 63 126 78', 1.4, 4) + dot(100, 63, 6.6, AU, so(1, AU_SH)) + dot(100, 63, 3, CORAL) +
    ln('M58 104Q100 92 142 104', 2.4, g ? AU : '#7a7a9a') + fl(u, 63, 98, '#f4d6dc', .75) + fl(u, 137, 98, '#f4d6dc', .75) +
    beads([-1, 1].map(m => `M${100 + m * 42} 104Q${100 + m * 46} 124 ${100 + m * 44} ${g ? 150 : 140}`).join(''), 1.5, 4.2);
}
function warmHat(c, u) {   // 暖帽：红缨帽顶 + 上翻帽檐；皇上东珠帽顶，官员按品级换顶戴
  const s = pa('M62 98C62 72 80 58 100 58C120 58 138 72 138 98Z', '#c7352b', so(1.6)) +
    ln('M100 59L72 96M100 59L81 97M100 59L90 98M100 59V98M100 59L110 98M100 59L119 97M100 59L128 96', 1.1, '#8f1f18', ' opacity=".6"') +
    pa('M54 104Q100 88 146 104L142 115Q100 103 58 115Z', `url(#${u}k)`, so(1.6)) + ln('M58 102Q100 89 142 102', 1.2, '#7a6a80', ' opacity=".7"');
  return s + (c.hw === 'emp'
    ? `<ellipse cx="100" cy="58" rx="7" ry="4" fill="url(#${u}g)"${so(1, AU_SH)}/>` + dot(100, 50, 5, PEARL, so(1)) + ln('M100 45V38', 2.4, AU) + dot(100, 36.5, 2.4, PEARL, so(.7))
    : `<ellipse cx="100" cy="58" rx="5" ry="3" fill="url(#${u}g)"${so(.8, AU_SH)}/>` + dot(100, 51, 5.4, c.btn, so(1)) + dot(98.4, 49.4, 1.6, '#fff', ' opacity=".8"'));
}
function hat(c, u) {
  const s = hatOnly(c, u);
  return c.male && !c.west && s ? `<g transform="translate(0 4)">${s}</g>` : s;   // 男子的帽子压到眉上
}
function hatOnly(c, u) {
  const H = `url(#${u}h)`, a = c.acc || [];
  switch (c.hw) {
    case 'bun': {
      let s = (c.rope ? ln('M77 92Q100 99 123 92', 2.6, '#c8463f') : '') + ln('M68 85L134 74', 3, c.pin || AU) + dot(136, 73.6, 3.6, c.pin || AU, so(.8)) + dot(134.9, 72.4, 1.2, '#fff', ' opacity=".85"');
      const at = [[118, 87, 1], [84, 89, .85], [102, 75, .9]];
      a.slice(0, 3).forEach((col, i) => { s += fl(u, at[i][0], at[i][1], col, at[i][2]); });
      if (c.buyao) s += ln('M136 76L141 104M136 76L131 100M136 76L147 97', 1, AU) + [[141, 106], [131, 102], [147, 99]].map(([x, y]) => dot(x, y, 2.6, a[0], so(.7))).join('');
      return s;
    }
    case 'buns': return pa('M60 104C55 112 53 122 55 133L59 129L62 134C63 122 63 112 64 105ZM140 104C145 112 147 122 145 133L141 129L138 134C137 122 137 112 136 105Z', a[0], so(1)) + [62, 138].map(x => fl(u, x, 100, a[0], .8)).join('');
    case 'two': return pa('M50 98C50 86 72 80 100 82C128 80 150 86 150 98C146 104 136 104 128 100Q100 94 72 100C64 104 54 104 50 98Z', H, so()) + ln('M56 92Q100 86 144 92', 3.6, '#ece7da') +
      ln('M64 88Q100 82 136 88', 1.4, lt(c.hair || HAIR, .45), ' opacity=".6"') + fl(u, 132, 94, a[0], .8);
    case 'dala': return dala(c, u);
    case 'feng': return fengdian(c, u);
    case 'phoenix': return phoenixCrown(c, u);
    case 'dian': return dianzi(c, u);
    case 'emp': case 'off': return warmHat(c, u);
    case 'eun': return pa('M66 100C66 78 82 68 100 68C118 68 134 78 134 100Z', '#2b2937', so(1.6)) + ln('M100 69V98M86 72Q80 84 80 99M114 72Q120 84 120 99', 1, '#4a4858') +
      pa('M60 108Q100 95 140 108L138 99Q100 87 62 99Z', `url(#${u}k)`, so(1.6)) + dot(100, 66, 4.4, c.bead, so(1)) + dot(98.6, 64.6, 1.3, '#fff', ' opacity=".7"');
    case 'guard': return pa('M48 112L100 60L152 112Q100 102 48 112Z', `url(#${u}w)`, so(1.6)) + ln('M64 106Q100 95 136 106M78 92Q100 84 122 92', .9, '#a5884c', ' opacity=".7"') +
      pa('M100 62C88 72 78 88 72 104Q100 96 128 104C122 88 112 72 100 62Z', '#c7352b', so(1.2)) + ln('M100 63L80 101M100 63L90 99M100 63V98M100 63L110 99M100 63L120 101', 1, '#8f1f18', ' opacity=".6"') + dot(100, 60, 4.4, '#e9eef3', so(1));
    case 'cap': return pa('M64 110C64 82 80 68 100 68C120 68 136 82 136 110Q100 100 64 110Z', '#25242d', so(1.6)) + ln('M100 69V102M86 72Q78 86 78 105M114 72Q122 86 122 105', 1, '#45434f') +
      pa('M64 110Q100 100 136 110L135.5 103Q100 93 64.5 103Z', '#3b2a2c', so(1.3)) + `<rect x="96.5" y="98.5" width="7" height="5" rx="1.5" fill="#8fd0b0"${so(.8)}/>` + dot(100, 66.5, 4.4, '#c7352b', so(1));
    case 'bonnet': return `<g transform="rotate(-9 100 88)"><ellipse cx="100" cy="90" rx="54" ry="12" fill="#f3ecdc"${so(1.6)}/>` + pa('M72 90C72 66 86 56 100 56C114 56 128 66 128 90Z', '#f3ecdc', so(1.6)) +
      pa('M72 86Q100 94 128 86V77Q100 85 72 77Z', c.col, so(1.2)) + ln('M47 92Q100 108 153 92', 1.6) + fl(u, 77, 80, '#f2a7b8', 1.1) + fl(u, 88, 75, '#ffffff', .8) +
      pa('M118 76C136 52 160 52 168 66C154 60 140 66 126 82Z', '#ffffff', so(1.2)) + '</g>';
    case 'bow': return `<g transform="translate(120 88) rotate(16)">` + pa('M0 0C-6-14-24-16-24-4C-24 6-10 6 0 0ZM0 0C6-14 24-16 24-4C24 6 10 6 0 0Z', '#f07fa0', so(1.4)) +
      pa('M-2 2L-9 17L-3 14L0 19ZM2 2L9 17L3 14L0 19Z', '#e0607f', so(1.2)) + `<ellipse rx="4.4" ry="4.8" fill="#e0607f"${so(1.2)}/>` + ln('M-18-8Q-12-12-6-6M18-8Q12-12 6-6', 1.4, '#ffd0de') + '</g>';
    case 'tricorn': return pa('M66 96C68 76 82 66 100 66C118 66 132 76 134 96Z', '#262430', so(1.6)) + pa('M50 100Q100 70 150 100Q126 92 100 96Q74 92 50 100Z', '#1f1d24', so(1.6)) + ln('M50 100Q74 92 100 96Q126 92 150 100', 1.6, AU);
    case 'straw': return `<ellipse cx="100" cy="98" rx="56" ry="12" fill="url(#${u}w)"${so(1.6)}/>` + pa('M70 96C70 74 84 64 100 64C116 64 130 74 130 96Z', `url(#${u}w)`, so(1.6)) + pa('M70 92Q100 98 130 92V86Q100 92 70 86Z', '#6b4a2a', so(1));
  }
  return '';
}

function extras(ex) {
  switch (ex) {
    case 'angry': return ln('M127 108q5 1 5 6M137 108q-5 1-5 6M127 120q5-1 5-6M137 120q-5-1-5-6', 2.4, '#d43b3b');
    case 'worried': return pa('M139 119q-5.5 8.5 0 11.5q5.5-3 0-11.5Z', '#c4e8f7', so(1.1, '#5c9fc4')) + ln('M137.6 126q-.8 2 .6 3', 1.1, '#fff');
    case 'sad': return pa('M74.5 158q-3.6 6 0 8.6q3.6-2.6 0-8.6Z', '#d4f0fb', so(.9, '#79b8d8'));
    case 'surprised': return ln('M56 116l-7-3M58 107l-5-6M63 100l-2-7', 1.8);
    case 'smug': return pa('M138 128l1.2 3.4 3.4 1.2-3.4 1.2-1.2 3.4-1.2-3.4-3.4-1.2 3.4-1.2Z', '#fff3b0', so(.7, AU_SH));
  }
  return '';
}

export function portrait(who, expr = 'calm', o = {}) {
  if (!o.svg) { const im = porImg(who, expr, o); if (im) return im; } // o.svg：一定要 SVG（分享卡画到 canvas 上）
  const base = CHAR[who] || CHAR.me;
  const c = who === 'me' && o.rank != null ? { ...base, ...ME_BY_RANK[Math.min(9, Math.max(0, Math.round(o.rank) || 0))] } : base;
  const ex = EYE[expr] ? expr : 'calm', P = EYE[ex];
  const u = 'q' + (++UID).toString(36), w = HALF[c.face] || 36, F = FACE[c.face] || FACE.f;
  return `<svg viewBox="${o.crop ? '36 70 128 128' : '0 0 200 280'}" xmlns="http://www.w3.org/2000/svg" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${defs(c, u, F)}` +
    back(c, u) + body(c, u) + neck(c, u, w) + collar(c, u) + face(c, u, ex, w, F) +
    eye(84, -1, P, c, u, ex) + eye(116, 1, P, c, u, ex) + brows(ex, c) + (c.glasses ? glasses(c) : '') +
    mouth(ex, c) + beard(c) + hair(c, u) + hat(c, u) + extras(ex) + '</svg>';
}
// ---------- 场景 ----------
const GOLD = '#d39b2f';
const WALL = '#8f241b';
function svgScene(body, defs = '') {
  return `<svg viewBox="0 0 400 700" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><defs>${defs}</defs>${body}</svg>`;
}
const grad = (id, stops, x2 = 0, y2 = 1) => `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}">${stops.map(([o, c, op]) => `<stop offset="${o}" stop-color="${c}"${op != null ? ` stop-opacity="${op}"` : ''}/>`).join('')}</linearGradient>`;
function roof(y, x1, x2, h = 40, col = GOLD) {
  const m = (x1 + x2) / 2;
  return `<path d="M${x1 - 20} ${y + h} Q${m} ${y - 10} ${x2 + 20} ${y + h} L${x2} ${y + h + 10} Q${m} ${y + 18} ${x1} ${y + h + 10} Z" fill="${col}" stroke="#5a3a12" stroke-width="2"/>
  <path d="M${x1 + 10} ${y + 16} Q${m} ${y - 2} ${x2 - 10} ${y + 16}" fill="none" stroke="#8a5f17" stroke-width="3"/>`;
}
function lattice(x, y, w, h, col = '#b98a4a', bg = '#5a2a1a') {
  let s = `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${bg}" stroke="${col}" stroke-width="3"/>`;
  for (let i = 1; i < 4; i++) s += `<path d="M${x + (w * i) / 4} ${y} V${y + h}" stroke="${col}" stroke-width="2"/>`;
  for (let j = 1; j < 6; j++) s += `<path d="M${x} ${y + (h * j) / 6} H${x + w}" stroke="${col}" stroke-width="2"/>`;
  return s;
}
function blossoms(cx, cy, n, spread, cols) {
  let s = '';
  let seed = cx * 7 + cy * 13;
  const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  for (let i = 0; i < n; i++) {
    const a = rnd() * Math.PI * 2;
    const r = Math.sqrt(rnd()) * spread;
    s += `<circle cx="${(cx + Math.cos(a) * r).toFixed(1)}" cy="${(cy + Math.sin(a) * r * 0.7).toFixed(1)}" r="${(3 + rnd() * 6).toFixed(1)}" fill="${cols[i % cols.length]}" opacity="${(0.7 + rnd() * 0.3).toFixed(2)}"/>`;
  }
  return s;
}
function stars(n) {
  let s = '';
  let seed = 42;
  const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  for (let i = 0; i < n; i++) s += `<circle cx="${(rnd() * 400).toFixed(0)}" cy="${(rnd() * 300).toFixed(0)}" r="${(0.6 + rnd() * 1.3).toFixed(1)}" fill="#f6efd8" opacity="${(0.3 + rnd() * 0.7).toFixed(2)}"/>`;
  return s;
}
function lantern(x, y, s = 1) {
  return `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0 -40 V-24" stroke="#3a2010" stroke-width="2"/><circle r="34" fill="#ffb347" opacity=".18"/><ellipse rx="18" ry="22" fill="#c8321f" stroke="#3a2010" stroke-width="2"/><path d="M-18 0 H18 M-12 -18 Q0 0 -12 18 M12 -18 Q0 0 12 18" stroke="#e9a23b" stroke-width="1.2" fill="none"/><rect x="-8" y="-26" width="16" height="5" fill="#e3b341"/><rect x="-8" y="21" width="16" height="5" fill="#e3b341"/><path d="M0 26 V44" stroke="#e3b341" stroke-width="2"/></g>`;
}

const SCENES = {
  gate: (o = {}) => svgScene(`
    <rect width="400" height="340" fill="url(#gSky)"/>
    <path d="M0 270 Q60 250 120 262 T240 258 T400 266 V340 H0Z" fill="#3a2326" opacity=".8"/>
    ${o.tower === false ? '' : `<rect x="104" y="232" width="192" height="58" fill="#8f241b" stroke="#4a140e" stroke-width="2"/>
    ${[0, 1, 2, 3, 4, 5].map(i => `<rect x="${110 + i * 36}" y="236" width="8" height="54" fill="#6e1c13"/>`).join('')}
    ${lattice(150, 244, 100, 40, '#c9a24a', '#5a2a1a')}
    <path d="M150 178 H250 C274 200 304 220 346 216 L338 228 C318 234 300 236 290 236 H110 C100 236 82 234 62 228 L54 216 C96 220 126 200 150 178 Z" fill="${GOLD}" stroke="#5a3a12" stroke-width="2.5"/>
    ${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(i => `<path d="M${152 + i * 9.6} 182 L${90 + i * 22} 232" stroke="#a87a26" stroke-width="2"/>`).join('')}
    <path d="M144 178 H256" stroke="#5a3a12" stroke-width="6" stroke-linecap="round"/>
    <path d="M146 176 q-10 -10 -2 -20 q6 -4 8 4" fill="none" stroke="#5a3a12" stroke-width="4" stroke-linecap="round"/>
    <path d="M254 176 q10 -10 2 -20 q-6 -4 -8 4" fill="none" stroke="#5a3a12" stroke-width="4" stroke-linecap="round"/>`}
    <rect x="0" y="300" width="400" height="345" fill="${WALL}"/>
    <rect x="0" y="288" width="400" height="16" fill="${GOLD}" stroke="#5a3a12" stroke-width="2"/>
    <path d="M104 640 V380 Q200 300 296 380 V640 Z" fill="#5c140f"/>
    <path d="M114 640 V384 Q200 312 286 384 V640 Z" fill="#a3271c" stroke="#5a1a12" stroke-width="3"/>
    <path d="M200 330 V640" stroke="#5a1a12" stroke-width="4"/>
    ${(() => { let s = ''; for (let r = 0; r < 7; r++) for (let k = 0; k < 4; k++) { s += `<circle cx="${130 + k * 18}" cy="${410 + r * 32}" r="5.5" fill="url(#gStud)"/><circle cx="${216 + k * 18}" cy="${410 + r * 32}" r="5.5" fill="url(#gStud)"/>`; } return s; })()}
    <circle cx="186" cy="500" r="12" fill="none" stroke="#e3b341" stroke-width="4"/><circle cx="214" cy="500" r="12" fill="none" stroke="#e3b341" stroke-width="4"/>
    <rect x="0" y="640" width="400" height="60" fill="#4c4038"/><path d="M0 652 H400 M0 670 H400" stroke="#3b302a" stroke-width="2"/>
    ${lantern(60, 380, 0.9)}${lantern(340, 380, 0.9)}`,
    grad('gSky', [[0, '#2d1f2c'], [0.55, '#b8644a'], [1, '#f0b57a']]) + `<radialGradient id="gStud"><stop offset="0" stop-color="#fff1b8"/><stop offset=".6" stop-color="#e3b341"/><stop offset="1" stop-color="#8a5f17"/></radialGradient>`),

  court: () => svgScene(`
    <rect width="400" height="700" fill="url(#cSky)"/>
    ${roof(96, 20, 380, 50)}
    <rect x="20" y="160" width="360" height="300" fill="#7a2418"/>
    ${lattice(92, 200, 60, 200)}${lattice(170, 200, 60, 200)}${lattice(248, 200, 60, 200)}
    ${[48, 156, 234, 330].map(x => `<rect x="${x}" y="160" width="22" height="300" fill="#a3271c" stroke="#4a140e" stroke-width="2"/>`).join('')}
    <rect x="10" y="456" width="380" height="18" fill="#cbbfae" stroke="#7d7064" stroke-width="2"/>
    <path d="M0 474 H400 V700 H0Z" fill="#b9ad9f"/>
    ${[0, 1, 2, 3, 4, 5, 6].map(i => `<path d="M${200 + (i - 3) * 30} 474 L${200 + (i - 3) * 140} 700" stroke="#a39686" stroke-width="2"/>`).join('')}
    <path d="M0 540 H400 M0 620 H400" stroke="#a39686" stroke-width="2"/>
    <path d="M40 700 C46 600 30 540 58 470 C70 440 66 400 90 360" fill="none" stroke="#4a2f22" stroke-width="16" stroke-linecap="round"/>
    <path d="M70 420 C100 400 120 380 150 372 M62 470 C40 440 20 430 0 430" fill="none" stroke="#4a2f22" stroke-width="7" stroke-linecap="round"/>
    ${blossoms(80, 360, 70, 90, ['#f4b6c2', '#f8d1d8', '#ee9fb1', '#fff0f3'])}
    ${blossoms(150, 380, 30, 40, ['#f4b6c2', '#f8d1d8'])}
    <rect x="368" y="0" width="40" height="700" fill="#6e1c13" stroke="#3a0d08" stroke-width="2"/>`,
    grad('cSky', [[0, '#c9d8d6'], [0.4, '#ecdccb'], [1, '#e8d8c4']])),

  hall: (o = {}) => svgScene(`
    <rect width="400" height="700" fill="#2a1612"/>
    <ellipse cx="200" cy="260" rx="260" ry="220" fill="url(#hGlow)"/>
    <rect x="110" y="70" width="180" height="46" fill="#1e2f4a" stroke="#d39b2f" stroke-width="4"/>
    <text x="200" y="103" text-anchor="middle" font-size="26" fill="#e9c46a" font-family="serif" letter-spacing="10">${o.sign || '储英殿'}</text>
    <rect x="80" y="170" width="240" height="210" fill="#5a3a1c" stroke="#d39b2f" stroke-width="4"/>
    ${[0, 1, 2, 3, 4].map(i => `<rect x="${88 + i * 46.4}" y="178" width="40" height="194" fill="#7a5426" stroke="#b98a4a" stroke-width="1.5"/>`).join('')}
    <path d="M150 390 V300 Q150 270 170 270 H230 Q250 270 250 300 V390 Z" fill="#c9a24a" stroke="#5a3a12" stroke-width="3"/>
    <rect x="158" y="330" width="84" height="18" fill="#a3271c"/>
    <path d="M60 390 H340 L370 450 H30 Z" fill="#6b4a1e" stroke="#3a2410" stroke-width="2"/>
    <path d="M30 450 H370 L400 470 H0 Z" fill="#5a3d18"/>
    <path d="M0 470 H400 V700 H0Z" fill="#3b3330"/>
    ${[0, 1, 2, 3, 4, 5, 6, 7, 8].map(i => `<path d="M${200 + (i - 4) * 40} 470 L${200 + (i - 4) * 140} 700" stroke="#2a2422" stroke-width="2"/>`).join('')}
    <path d="M0 530 H400 M0 610 H400" stroke="#2a2422" stroke-width="2"/>
    ${[20, 330].map(x => `<rect x="${x}" y="0" width="50" height="700" fill="#9e2b1f" stroke="#4a140e" stroke-width="2"/><path d="M${x} 160 q12 -16 25 0 t25 0 M${x} 200 q12 -16 25 0 t25 0" fill="none" stroke="#e3b341" stroke-width="4"/>`).join('')}`,
    `<radialGradient id="hGlow"><stop offset="0" stop-color="#e3a04a" stop-opacity=".45"/><stop offset="1" stop-color="#2a1612" stop-opacity="0"/></radialGradient>`),

  study: () => svgScene(`
    <rect width="400" height="700" fill="#5e3e27"/>
    <rect width="400" height="700" fill="url(#sShade)"/>
    <circle cx="200" cy="250" r="104" fill="#8a5f3a"/>
    <circle cx="200" cy="250" r="92" fill="url(#sOut)"/>
    ${[150, 185, 222, 252].map((x, i) => `<path d="M${x} 340 C${x + 4} 280 ${x - 6} 220 ${x + 2} 160" stroke="#4f7a4a" stroke-width="${6 - i}" fill="none"/>`).join('')}
    ${[[160, 210], [190, 190], [230, 230], [250, 200], [170, 260]].map(([x, y]) => `<path d="M${x} ${y} q16 -6 26 2 q-14 6 -26 -2z" fill="#5f9156"/>`).join('')}
    <circle cx="200" cy="250" r="92" fill="none" stroke="#c9a24a" stroke-width="5"/>
    <path d="M108 250 H292 M200 158 V342" stroke="#8a5f3a" stroke-width="4"/>
    ${[[0, 120], [330, 120]].map(([x, y]) => `<rect x="${x}" y="${y}" width="70" height="330" fill="#3e2716" stroke="#2a190e" stroke-width="3"/>` + [0, 1, 2, 3].map(r => `<path d="M${x} ${y + 82 * (r + 1)} H${x + 70}" stroke="#2a190e" stroke-width="5"/>` + [0, 1, 2, 3, 4].map(b => `<rect x="${x + 6 + b * 12}" y="${y + 82 * r + 22 + (b % 2) * 8}" width="10" height="${56 - (b % 2) * 8}" fill="${['#8f3a2a', '#2f5d6b', '#c9a24a', '#5a6b3a', '#7a4a6b'][(b + r) % 5]}"/>`).join('')).join('')).join('')}
    <path d="M0 520 H400 V700 H0Z" fill="#3a2416"/>
    <path d="M40 520 H360 L380 560 H20 Z" fill="#6b4226" stroke="#2a190e" stroke-width="2"/>
    <circle cx="96" cy="470" r="34" fill="#3d6f8f" stroke="#2a190e" stroke-width="2"/>
    <path d="M62 470 H130 M96 436 V504 M72 448 Q96 470 72 492 M120 448 Q96 470 120 492" stroke="#e8dcc0" stroke-width="1.5" fill="none"/>
    <path d="M70 440 Q50 470 70 500" fill="none" stroke="#c9a24a" stroke-width="3"/>
    <path d="M96 504 V520 M80 520 H112" stroke="#c9a24a" stroke-width="4"/>
    <rect x="230" y="500" width="110" height="20" fill="#efe4cc" stroke="#2a190e" stroke-width="1.5"/>
    <rect x="300" y="462" width="18" height="38" rx="3" fill="#2a3b3a" stroke="#2a190e" stroke-width="1.5"/>
    <path d="M304 462 L300 430 M310 462 L312 426 M314 462 L322 432" stroke="#7a5426" stroke-width="2.5"/>`,
    grad('sOut', [[0, '#d8e6cf'], [1, '#a9c79a']]) + `<radialGradient id="sShade"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".45"/></radialGradient>`),

  street: () => svgScene(`
    <rect width="400" height="700" fill="url(#stSky)"/>
    <path d="M0 0 L176 330 L176 480 L0 700 Z" fill="${WALL}"/>
    <path d="M400 0 L224 330 L224 480 L400 700 Z" fill="#7a1d15"/>
    <path d="M0 0 L176 322 L176 334 L0 30 Z" fill="${GOLD}" stroke="#5a3a12" stroke-width="2"/>
    <path d="M400 0 L224 322 L224 334 L400 30 Z" fill="#b8862a" stroke="#5a3a12" stroke-width="2"/>
    <path d="M0 700 L176 480 L224 480 L400 700 Z" fill="#a89a8c"/>
    <path d="M150 700 L192 480 L208 480 L250 700 Z" fill="#c2b6a8"/>
    ${[0, 1, 2, 3, 4, 5].map(i => { const y = 480 + Math.pow(i / 5, 1.8) * 220; const w = 24 + Math.pow(i / 5, 1.8) * 176; return `<path d="M${200 - w} ${y} H${200 + w}" stroke="#968878" stroke-width="2"/>`; }).join('')}
    <rect x="176" y="380" width="48" height="100" fill="#5c140f"/><path d="M180 380 Q200 360 220 380" fill="none" stroke="${GOLD}" stroke-width="4"/>
    <path d="M400 0 L224 330 L224 480 L400 700 Z" fill="url(#stShade)"/>`,
    grad('stSky', [[0, '#a9c3cf'], [1, '#efe1cf']]) + grad('stShade', [[0, '#000', 0.35], [1, '#000', 0]], 1, 0)),

  night: () => svgScene(`
    <rect width="400" height="700" fill="url(#nSky)"/>${stars(70)}
    <circle cx="300" cy="120" r="70" fill="#f4e9c8" opacity=".08"/><circle cx="300" cy="120" r="34" fill="#f4e9c8"/>
    <path d="M-20 340 Q200 260 420 340 L400 356 Q200 290 0 356 Z" fill="#0b0f1a"/>
    <rect x="20" y="350" width="360" height="300" fill="#2a1010"/>
    ${lattice(150, 400, 100, 170, '#6b4a2a', '#f2b45c')}
    <rect x="150" y="400" width="100" height="170" fill="url(#nWin)"/>
    ${lantern(80, 420, 1)}${lantern(320, 420, 1)}
    <rect x="0" y="640" width="400" height="60" fill="#120c0c"/>`,
    grad('nSky', [[0, '#0d1424'], [1, '#26344f']]) + `<radialGradient id="nWin"><stop offset="0" stop-color="#fff2c8" stop-opacity=".5"/><stop offset="1" stop-color="#f2b45c" stop-opacity="0"/></radialGradient>`),

  pond: () => svgScene(`
    <rect width="400" height="420" fill="url(#nSky2)"/>${stars(50)}
    <circle cx="270" cy="110" r="60" fill="#f4e9c8" opacity=".08"/><circle cx="270" cy="110" r="28" fill="#f4e9c8"/>
    <path d="M0 380 Q100 360 200 372 T400 366 V420 H0Z" fill="#0c1220"/>
    <rect x="0" y="400" width="400" height="300" fill="url(#pWater)"/>
    <ellipse cx="270" cy="500" rx="16" ry="70" fill="#f4e9c8" opacity=".14"/>
    ${[440, 470, 520, 580].map((y, i) => `<path d="M${240 - i * 8} ${y} H${300 + i * 8}" stroke="#f4e9c8" stroke-width="1.5" opacity=".25"/>`).join('')}
    ${[[90, 520, 30], [160, 600, 36], [320, 610, 40], [250, 660, 30], [60, 640, 34], [360, 520, 24]].map(([x, y, r]) => `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r * 0.42}" fill="#1f4a3a" stroke="#0e2a20" stroke-width="2"/><path d="M${x} ${y} L${x + r * 0.8} ${y - 4}" stroke="#2f6b52" stroke-width="2"/>`).join('')}
    ${[[110, 500], [300, 585], [200, 640]].map(([x, y]) => `<path d="M${x} ${y} V${y - 40}" stroke="#2f5a44" stroke-width="3"/><path d="M${x} ${y - 40} q-10 -14 0 -26 q10 12 0 26z" fill="#e58fa5" stroke="#5a2a3a" stroke-width="1.2"/>`).join('')}
    <path d="M0 260 Q30 220 60 250 Q80 200 120 240 Q150 230 140 290 Q170 320 130 360 Q150 420 90 440 Q40 450 0 430 Z" fill="#3c4048" stroke="#1d2026" stroke-width="3"/>
    <ellipse cx="70" cy="300" rx="12" ry="16" fill="#1d2026"/><ellipse cx="100" cy="370" rx="9" ry="12" fill="#1d2026"/><ellipse cx="40" cy="380" rx="14" ry="10" fill="#1d2026"/>
    ${[300, 320, 340, 360, 380, 400].map((x, i) => `<path d="M${x} 0 C${x - 10} 80 ${x + 6} 160 ${x - 8 - i * 3} ${210 + (i % 3) * 30}" fill="none" stroke="#2f5a44" stroke-width="2" opacity=".85"/>`).join('')}`,
    grad('nSky2', [[0, '#0d1424'], [1, '#22304a']]) + grad('pWater', [[0, '#13243d'], [1, '#081120']])),

  empress: () => svgScene(`
    <rect width="400" height="700" fill="#4e1512"/>
    <ellipse cx="200" cy="300" rx="260" ry="240" fill="url(#eGlow)"/>
    <rect x="50" y="120" width="300" height="300" fill="#d8b66a" stroke="#8a5f17" stroke-width="6"/>
    ${[1, 2, 3].map(i => `<path d="M${50 + i * 75} 120 V420" stroke="#8a5f17" stroke-width="4"/>`).join('')}
    <g transform="translate(200 270)">
      <circle r="112" fill="#f0c56a" opacity=".28"/>
      ${[0, 1, 2, 3, 4, 5, 6, 7].map(i => `<g transform="rotate(${i * 45}) translate(0 -100)"><path d="M-14 6 q-2 -14 10 -14 q8 0 8 8 q0 -6 6 -6 q8 0 6 12 z" fill="#e3b341" stroke="#8a5f17" stroke-width="1.5"/></g>`).join('')}
      <circle r="86" fill="#a3271c" stroke="#e3b341" stroke-width="5"/>
      <circle r="74" fill="none" stroke="#e3b341" stroke-width="1.5" stroke-dasharray="3 5"/>
      <text y="36" text-anchor="middle" font-size="100" fill="#f4d98a" font-family="'Ma Shan Zheng', 'Noto Serif SC', serif">凤</text>
    </g>
    ${[[78, 148, 1], [322, 148, -1], [78, 392, 1], [322, 392, -1]].map(([x, y, s]) => `<path transform="translate(${x} ${y}) scale(${s} 1)" d="M-10 6 q0 -16 14 -16 q10 0 10 10 q0 -7 7 -7 q9 0 7 13" fill="none" stroke="#8a5f17" stroke-width="2.5" stroke-linecap="round"/>`).join('')}
    <path d="M110 430 H290 V480 H110 Z" fill="#a3271c" stroke="#e3b341" stroke-width="4"/>
    <path d="M0 480 H400 V700 H0Z" fill="#6e1c16"/>
    <path d="M40 520 H360 V700 H40Z" fill="#8a241b" stroke="#e3b341" stroke-width="3"/>
    <path d="M60 540 H340 V700" fill="none" stroke="#e3b341" stroke-width="1.5" stroke-dasharray="8 6"/>
    ${lantern(40, 110, 1.1)}${lantern(360, 110, 1.1)}`,
    `<radialGradient id="eGlow"><stop offset="0" stop-color="#f0b35a" stop-opacity=".35"/><stop offset="1" stop-color="#4e1512" stop-opacity="0"/></radialGradient>`),

  room: () => svgScene(`
    <rect width="400" height="700" fill="#5b3a28"/>
    <rect x="236" y="110" width="140" height="250" fill="url(#rLight)"/>
    ${lattice(236, 110, 140, 250, '#3a2416', 'none')}
    <path d="M0 0 H180 C170 120 120 220 0 260 Z" fill="#e8a7b5" opacity=".35"/>
    <path d="M0 0 H120 C110 90 70 160 0 190 Z" fill="#f3c6cf" opacity=".35"/>
    <path d="M0 470 H400 V700 H0Z" fill="#3b2418"/>
    <rect x="40" y="380" width="160" height="100" fill="#6b3f22" stroke="#2a190e" stroke-width="3"/>
    <circle cx="120" cy="330" r="46" fill="#c9a24a" stroke="#2a190e" stroke-width="3"/><circle cx="120" cy="330" r="38" fill="#e8e3d4"/><path d="M98 310 L118 300 M102 330 L130 314" stroke="#fff" stroke-width="3" opacity=".7"/>
    <path d="M300 470 C290 440 296 420 310 410 C324 420 330 440 320 470 Z" fill="#3d6f8f" stroke="#2a190e" stroke-width="2"/>
    <path d="M310 410 C300 360 280 330 260 320 M310 410 C318 370 340 350 356 330" fill="none" stroke="#3a2416" stroke-width="3"/>
    ${blossoms(262, 322, 10, 16, ['#f4f1ea', '#f8d1d8'])}${blossoms(350, 334, 10, 16, ['#f4f1ea', '#f8d1d8'])}`,
    grad('rLight', [[0, '#fbe6b8'], [1, '#e7b979']])),
};
export const scene = (key, opts) => (SCENES[key] || SCENES.court)(opts);

// ---------- 图标（线性，currentColor） ----------
const IC = {
  scroll: '<path d="M6 4h11a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H7"/><path d="M6 4a2 2 0 0 0-2 2v1h4V6a2 2 0 0 0-2-2z"/><path d="M8 9h8M8 13h8M8 17h5"/>',
  incense: '<path d="M8 21V11M12 21V8M16 21V11"/><path d="M5 21h14"/><path d="M12 6c-1.5-1.2 1.5-2.2 0-4"/><path d="M8 9c-1-1 1-1.6 0-3"/>',
  seal: '<rect x="5" y="13" width="14" height="7" rx="1"/><path d="M8 13v-2h8v2"/><path d="M10 11V7a2 2 0 0 1 4 0v4"/>',
  book: '<path d="M4 5a2 2 0 0 1 2-2h12v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5"/><path d="M8 7h6M8 11h6"/>',
  chest: '<rect x="3" y="9" width="18" height="11" rx="1.5"/><path d="M3 13h18"/><path d="M5 9a7 5 0 0 1 14 0"/><rect x="10.5" y="11.5" width="3" height="3"/>',
  podium: '<path d="M3 20h18"/><rect x="9" y="7" width="6" height="13"/><rect x="3" y="12" width="6" height="8"/><rect x="15" y="14" width="6" height="6"/>',
  fate: '<path d="M5 4h10a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M9 10c2-2 3 2 5 0s3-1 3-1"/><path d="M9 14c1.5 1 3 1 4.5 0"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1L7 17M17 7l2.1-2.1"/>',
  speaker: '<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 9a4 4 0 0 1 0 6"/><path d="M18.5 6.5a8 8 0 0 1 0 11"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0"/><path d="M12 18v3"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
  plum: '<circle cx="12" cy="6.5" r="3"/><circle cx="17.2" cy="10.3" r="3"/><circle cx="15.2" cy="16.4" r="3"/><circle cx="8.8" cy="16.4" r="3"/><circle cx="6.8" cy="10.3" r="3"/>',
  pouch: '<path d="M9 4h6l-1 3h-4z"/><path d="M8 7h8"/><path d="M8.5 7C5 10 4 14 6 17.5S18 21 18 17.5 15 10 15.5 7"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  check: '<path d="M5 12l5 5 9-10"/>',
  star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
  share: '<circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="M8.2 10.8l7.6-4.4M8.2 13.2l7.6 4.4"/>',
  download: '<path d="M12 4v11"/><path d="M7 10l5 5 5-5"/><path d="M5 20h14"/>',
  replay: '<path d="M4 12a8 8 0 1 0 3-6.2"/><path d="M4 4v4h4"/>',
  play: '<path d="M8 5l11 7-11 7z"/>',
  clock: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>',
  ear: '<path d="M7 10a5 5 0 1 1 10 0c0 3-3 4-3 7a3 3 0 0 1-6 0"/><path d="M10 10a2 2 0 1 1 4 0"/>',
  flag: '<path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/>',
  trash: '<path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1 13h10l1-13"/><path d="M10 11v6M14 11v6"/>',
  pair: '<circle cx="8" cy="8" r="3"/><circle cx="16" cy="8" r="3"/><path d="M3 20c0-3.3 2.2-6 5-6s5 2.7 5 6"/><path d="M11 20c0-3.3 2.2-6 5-6s5 2.7 5 6"/>',
  next: '<path d="M9 5l7 7-7 7"/>',
  chat: '<path d="M4 5h16v11H9l-5 4z"/>',
};
export const icon = (k, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[k] || ''}</svg>`;

// ---------- 赏赐 ----------
const RW = {
  jade: '<path d="M32 4 V16" stroke="#b3261e" stroke-width="2.5"/><circle cx="32" cy="18" r="3" fill="#b3261e"/><circle cx="32" cy="38" r="18" fill="#e9efe0" stroke="#7d8f76" stroke-width="2"/><circle cx="32" cy="38" r="6" fill="#1b1414" stroke="#7d8f76" stroke-width="2"/><path d="M20 30 q4 -4 8 0 M36 48 q4 4 8 0" stroke="#b7c4ad" stroke-width="2" fill="none"/><path d="M28 56 L26 62 M36 56 L38 62" stroke="#b3261e" stroke-width="2"/>',
  pearls: '<path d="M20 8 q-6 6 0 12 M44 8 q-6 6 0 12" fill="none" stroke="#e3b341" stroke-width="2.5"/><circle cx="20" cy="26" r="3" fill="#e3b341"/><circle cx="44" cy="26" r="3" fill="#e3b341"/><circle cx="20" cy="40" r="10" fill="#f6f1e7" stroke="#b9ad98" stroke-width="1.5"/><circle cx="44" cy="40" r="10" fill="#f6f1e7" stroke="#b9ad98" stroke-width="1.5"/><circle cx="17" cy="36" r="3" fill="#fff"/><circle cx="41" cy="36" r="3" fill="#fff"/>',
  watch: '<path d="M32 4 C20 4 14 10 12 16" fill="none" stroke="#c9a24a" stroke-width="2" stroke-dasharray="3 2"/><rect x="28" y="8" width="8" height="7" rx="2" fill="#c9a24a"/><circle cx="32" cy="36" r="20" fill="#d9ac45" stroke="#7a5a1c" stroke-width="2"/><circle cx="32" cy="36" r="15" fill="#fbf6e9"/><path d="M32 36 V25 M32 36 L40 40" stroke="#2b1b17" stroke-width="2" stroke-linecap="round"/><circle cx="32" cy="36" r="1.8" fill="#2b1b17"/>',
  brocade: '<rect x="8" y="16" width="40" height="32" fill="#b8364a" stroke="#6b1f2a" stroke-width="2"/><path d="M8 26 H48 M8 38 H48" stroke="#e3b341" stroke-width="2"/><circle cx="18" cy="32" r="3" fill="#e3b341"/><circle cx="32" cy="32" r="3" fill="#e3b341"/><ellipse cx="50" cy="32" rx="6" ry="16" fill="#9e2b3d" stroke="#6b1f2a" stroke-width="2"/><ellipse cx="50" cy="32" rx="2" ry="6" fill="#6b1f2a"/>',
  dict: '<path d="M12 10 h30 a4 4 0 0 1 4 4 v38 H16 a4 4 0 0 1 -4 -4z" fill="#2f4f7a" stroke="#1d2f4a" stroke-width="2"/><path d="M16 52 a4 4 0 0 1 0 -8 h30" fill="#efe4cc" stroke="#1d2f4a" stroke-width="2"/><text x="29" y="34" text-anchor="middle" font-size="12" font-family="serif" fill="#e3b341">A·文</text>',
  musicbox: '<path d="M10 28 L20 12 H50 L54 28 Z" fill="#7a4a2a" stroke="#3a2010" stroke-width="2"/><rect x="10" y="28" width="44" height="24" fill="#8f5a32" stroke="#3a2010" stroke-width="2"/><path d="M54 40 H60 M60 34 V46" stroke="#c9a24a" stroke-width="3" stroke-linecap="round"/><circle cx="32" cy="40" r="5" fill="#e3b341"/><path d="M26 10 q2 -6 6 -4 M40 8 v-4" stroke="#c9a24a" stroke-width="2" fill="none"/>',
  telescope: '<path d="M8 40 L48 16 L54 26 L14 50 Z" fill="#c9a24a" stroke="#6b4a1e" stroke-width="2"/><path d="M20 34 L24 42 M34 26 L38 34" stroke="#6b4a1e" stroke-width="2"/><ellipse cx="51" cy="21" rx="4" ry="6" transform="rotate(-30 51 21)" fill="#9fc4d8" stroke="#6b4a1e" stroke-width="1.5"/><path d="M30 38 L22 60 M30 38 L40 60" stroke="#3a2010" stroke-width="2.5"/>',
  clock: '<path d="M18 58 V22 Q32 4 46 22 V58 Z" fill="#c9a24a" stroke="#6b4a1e" stroke-width="2"/><circle cx="32" cy="30" r="10" fill="#fbf6e9" stroke="#6b4a1e" stroke-width="1.5"/><path d="M32 30 V23 M32 30 L37 32" stroke="#2b1b17" stroke-width="1.8"/><rect x="24" y="44" width="16" height="10" fill="#8f3a2a"/>',
  fan: '<circle cx="32" cy="26" r="20" fill="#f3ead8" stroke="#8a6a3a" stroke-width="2"/><path d="M18 30 q6 -10 12 -2 q4 -8 10 -4" fill="none" stroke="#b3261e" stroke-width="2"/><circle cx="40" cy="18" r="3" fill="#e58fa5"/><path d="M32 46 V58" stroke="#6b4a1e" stroke-width="3"/><path d="M32 58 q-4 4 -2 6 M32 58 q4 4 2 6" stroke="#b3261e" stroke-width="2" fill="none"/>',
  tea: '<path d="M14 30 H50 Q48 50 32 52 Q16 50 14 30 Z" fill="#f3f0e8" stroke="#3d5a80" stroke-width="2"/><path d="M12 30 Q32 18 52 30" fill="#e8e3d4" stroke="#3d5a80" stroke-width="2"/><circle cx="32" cy="22" r="3" fill="#3d5a80"/><path d="M20 38 q6 4 12 0 q6 -4 12 0" stroke="#3d5a80" stroke-width="1.5" fill="none"/><path d="M22 56 H42" stroke="#3d5a80" stroke-width="3"/>',
  bangle: '<ellipse cx="32" cy="34" rx="20" ry="16" fill="none" stroke="#3f9f6f" stroke-width="9"/><ellipse cx="32" cy="34" rx="20" ry="16" fill="none" stroke="#7fd3a8" stroke-width="2" stroke-dasharray="6 10" opacity=".8"/>',
  perfume: '<rect x="26" y="8" width="12" height="8" rx="2" fill="#c9a24a"/><path d="M28 16 h8 v6 c10 4 14 12 12 22 c-2 10 -10 14 -16 14 s-14 -4 -16 -14 c-2 -10 2 -18 12 -22z" fill="#f1c6d3" stroke="#8a4a5a" stroke-width="2"/><path d="M22 36 q4 -6 8 -2" stroke="#fff" stroke-width="2.5" fill="none"/>',
};
export const rewardArt = (k, locked = false) => `<svg viewBox="0 0 64 64" class="rw${locked ? ' locked' : ''}" aria-hidden="true">${RW[k] || ''}</svg>`;

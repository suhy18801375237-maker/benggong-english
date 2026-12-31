// 共用常量与小工具（纯数据，不碰 DOM，Node 里也能跑）。
// 位分 = 英语等级：九级位分对上《中国英语能力等级量表》CSE 1–9，下标就是 CSE 等级。

// 三档台词：L(基础, 提高, 熟练)。只写一档时三档通用；基础档写 null 表示这一句在基础档跳过。
export const L = (a, b, c) => ({ 1: a, 2: b === undefined ? a : b, 3: c === undefined ? (b === undefined ? a : b) : c });
export const isTiered = v => !!v && typeof v === 'object' && !Array.isArray(v) && ('1' in v || '2' in v || '3' in v);

export const RANK_N = ['秀女', '答应', '常在', '贵人', '嫔', '妃', '贵妃', '皇贵妃', '皇后', '太后'];
export const RANK_EN = ['Maiden', 'Attendant', 'Lady', 'Noble Lady', 'Consort', 'Imperial Consort', 'Noble Consort', 'Imperial Noble Consort', 'Empress', 'Empress Dowager'];
// 别人用英语怎么称呼你（{ME_EN}）
export const RANK_ADDR_EN = ['Miss', 'Attendant', 'Lady', 'Lady', 'Consort', 'Consort', 'Noble Consort', 'Imperial Noble Consort', 'Your Majesty', 'Your Majesty'];
export const SURNAMES = ['沈', '林', '苏', '顾', '温', '叶', '陆', '江', '宋', '许'];
export const SUR_EN = { 沈: 'Shen', 林: 'Lin', 苏: 'Su', 顾: 'Gu', 温: 'Wen', 叶: 'Ye', 陆: 'Lu', 江: 'Jiang', 宋: 'Song', 许: 'Xu' };
export const ROBES = ['#7fa8c9', '#e58aa5', '#8fbf8a', '#b495d6'];
// 主角袍色随位分变（和对话头像 art.js 的 0–9 档一致）：秀女素白 → 嫔绿 → 妃绛 → 贵妃金 → 皇后明黄 → 太后深青
export const RANK_ROBE = ['#b4c4d2', '#9db7c9', '#7fa8c9', '#c98a9f', '#6eaa8a', '#b8564a', '#cf9a2e', '#dcaa2c', '#f2c63a', '#3b3a6a'];

// 称呼：{ADDR} 宫人对你的称呼；{SELF} 你的自称（嫔以上有了自己的宫，可称「本宫」）
export const addrOf = rank => (rank >= 4 ? '娘娘' : rank >= 1 ? '小主' : '小主');
export const selfOf = rank => (rank >= 4 ? '本宫' : '我');
export const meEn = (rank, sur) => {
  const s = SUR_EN[sur] || 'Shen';
  if (rank >= 8) return 'Your Majesty';
  return `${RANK_ADDR_EN[rank] || 'Lady'} ${s}`;
};

// 台词档位：位分 1–3 基础、4–6 提高、7–9 熟练；能力明显高于位分时上调一档
export function tierOf(rank, thetaAvg) {
  const byRank = rank <= 3 ? 1 : rank <= 6 ? 2 : 3;
  const byAbility = thetaAvg < 3.8 ? 1 : thetaAvg < 5.8 ? 2 : 3;
  return Math.min(3, byRank + (byAbility > byRank ? 1 : 0));
}

// 各章：目标位分、玩家大致等级区间、剧情战斗经验总预算（写战斗时参考）
export const CH_PLAN = {
  pro: { to: 0, lv: [1, 1], exp: 0 },
  ch1: { to: 2, lv: [1, 5], exp: 360 },
  ch2: { to: 3, lv: [5, 8], exp: 600 },
  ch3: { to: 4, lv: [8, 11], exp: 850 },
  ch4: { to: 5, lv: [11, 14], exp: 1100 },
  ch5: { to: 6, lv: [14, 17], exp: 1400 },
  ch6: { to: 7, lv: [17, 20], exp: 1650 },
  fin: { to: 8, lv: [20, 23], exp: 1900 },
};

// 对手属性：按「同等级玩家」的属性打折。role：minion 杂兵 / normal 普通 / elite 精英 / boss 头目
// lv 写成 [最低, 最高]：实际等级 = 玩家等级夹在这个区间里，打不过可以去温书练级，也不会碾压
const P = L2 => ({ mhp: 100 + 14 * (L2 - 1), atk: 24 + 4 * (L2 - 1), def: 10 + 2 * (L2 - 1), spd: 10 + L2 });
const ROLE = {
  minion: { mhp: 0.45, atk: 0.42, def: 0.7, spd: -2 },
  normal: { mhp: 1.0, atk: 0.68, def: 0.9, spd: 0 },
  elite: { mhp: 1.35, atk: 0.74, def: 0.95, spd: 1 },
  boss: { mhp: 2.0, atk: 0.76, def: 1.0, spd: 2 },
};
export function foeStats(lv, role = 'normal') {
  const p = P(Math.max(1, lv)), r = ROLE[role] || ROLE.normal;
  return { mhp: Math.round(p.mhp * r.mhp), atk: Math.round(p.atk * r.atk), def: Math.round(p.def * r.def), spd: p.spd + r.spd, ...(role === 'boss' ? { boss: true, scale: 1.25 } : {}) };
}
export const clampLv = (lv, range) => (Array.isArray(range) ? Math.max(range[0], Math.min(range[1], lv)) : range || lv);

// 条件表达式：'fate=mercy'、'aff.tang>=4|tang6=won'、'rank>=4&harsh<3'。& 优先于 |，不支持括号。
const OPS = ['>=', '<=', '!=', '=', '>', '<'];
export function parseCond(expr) {
  return String(expr).split('|').map(or => or.split('&').map(term => {
    const t = term.trim();
    const op = OPS.find(o => t.includes(o));
    if (!op) return { lhs: t, op: 'truthy', rhs: '' };
    const i = t.indexOf(op);
    return { lhs: t.slice(0, i).trim(), op, rhs: t.slice(i + op.length).trim() };
  }));
}
// get(lhs) 返回当前值（旗标、aff.x、rank……）；没设过返回 undefined
export function evalCond(expr, get) {
  if (expr == null || expr === '') return true;
  return parseCond(expr).some(and => and.every(({ lhs, op, rhs }) => {
    const v = get(lhs);
    if (op === 'truthy') return !!v && v !== '0';
    if (op === '=') return String(v ?? '') === rhs;
    if (op === '!=') return String(v ?? '') !== rhs;
    const a = Number(v ?? 0) || 0, b = Number(rhs) || 0;
    return op === '>=' ? a >= b : op === '<=' ? a <= b : op === '>' ? a > b : a < b;
  }));
}

// 殿选定级：自适应测验（CAT）。纯计算，不碰 DOM，Node 里能跑。
// 模型与战斗出题同一把尺：三参数（猜对率 0.25、区分度 1.7），难度 b 是 CSE 1–9。
// 估计：网格上的 EAP（后验期望），先验来自自报水平。选题：当前估计处信息量最大的题，六类题轮换，前几名里随机挑一道（防止人人同题）。
// 「臣女不知」按「不会」计、不含猜中率——比瞎猜更准：瞎猜有四分之一碰对，会把估计抬高。
import { ITEMS, ITEM_IDS, DOMAIN_ORDER } from './bank.js';

const A = 1.7, C = 0.25;
const GRID = Array.from({ length: 101 }, (_, i) => i * 0.1); // θ 0.0 … 10.0
const p3 = (th, b) => C + (1 - C) / (1 + Math.exp(-A * (th - b)));
function info(th, b) {
  const p = p3(th, b);
  return (A * A * ((p - C) ** 2) / ((1 - C) ** 2)) * ((1 - p) / p);
}
const normal = (x, mu, sd) => Math.exp(-0.5 * ((x - mu) / sd) ** 2);

export function eap(resp, mu = 3.5, sd = 1.6) {
  const w = GRID.map(t => normal(t, mu, sd));
  // 作答 = 会（答对）/ 不会时说「不知」/ 不会时去猜（四分之一猜中）。
  // 猜中率 g 因人而异：越老实说「不知」的人，g 越接近 0。按此人答错与「不知」的比例估计 g（加平滑）。
  // 似然：答对 pk + (1-pk)·g；答错或「不知」都正比于 (1-pk)。
  const wrong = resp.filter(r => !r.ok && !r.dunno).length, dun = resp.filter(r => r.dunno).length;
  const g = C * (wrong + 0.5) / (wrong + dun + 1);
  for (const r of resp) for (let i = 0; i < GRID.length; i++) {
    const pk = 1 / (1 + Math.exp(-A * (GRID[i] - r.b)));
    w[i] *= r.ok ? pk + (1 - pk) * g : 1 - pk;
  }
  const s = w.reduce((a, x) => a + x, 0) || 1;
  const m = GRID.reduce((a, t, i) => a + t * w[i], 0) / s;
  const v = GRID.reduce((a, t, i) => a + (t - m) ** 2 * w[i], 0) / s;
  return { theta: m, se: Math.sqrt(v) };
}

// 自报水平 → 先验均值
export const SELF = [
  { k: 'none', zh: '几乎没学过', sub: '认识字母和几个单词', mu: 1.4 },
  { k: 'basic', zh: '初中水平', sub: '能看懂简单句子', mu: 2.6 },
  { k: 'mid', zh: '高中 / 四级', sub: '读写基本没问题', mu: 4.2 },
  { k: 'high', zh: '六级以上', sub: '长句难句也能啃', mu: 5.6 },
  { k: 'pro', zh: '专八 / 留学', sub: '想挑战最难的', mu: 7 },
];

export function createCAT({ mu = 3.5, canListen = true, min = 12, max = 16, seSTOP = 0.45, rng = Math.random } = {}) {
  const doms = DOMAIN_ORDER.filter(d => d !== 'ting' || canListen);
  const st = { mu, resp: [], used: new Set(), k: 0, est: { theta: mu, se: 1.6 } };
  return {
    get n() { return st.resp.length; },
    get est() { return st.est; },
    get resp() { return st.resp; },
    done() { const n = st.resp.length; return n >= max || (n >= min && st.est.se < seSTOP); },
    next() {
      const d = doms[st.k++ % doms.length];
      const th = st.est.theta;
      const pool = ITEM_IDS.map(id => ITEMS[id]).filter(it => it.d === d && !st.used.has(it.id));
      if (!pool.length) return null;
      const ranked = pool.map(it => ({ it, v: info(th, it.b) + rng() * 0.02 })).sort((a, b) => b.v - a.v);
      const it = ranked[Math.floor(rng() * Math.min(4, ranked.length))].it;
      st.used.add(it.id);
      return it;
    },
    answer(it, ok, dunno = false) {
      st.resp.push({ id: it.id, d: it.d, b: it.b, ok: !!ok, dunno: !!dunno });
      st.est = eap(st.resp, st.mu, 1.6);
      return st.est;
    },
    // 收尾：总体 θ 与各类题的 θ（以总体为先验、只用该类作答，向总体收缩）
    result() {
      const all = eap(st.resp, st.mu, 1.6);
      const dom = {};
      for (const d of DOMAIN_ORDER) {
        const rs = st.resp.filter(r => r.d === d);
        const e = rs.length ? eap(rs, all.theta, 0.9) : { theta: all.theta, se: 0.9 };
        dom[d] = { theta: Math.max(1, Math.min(9.5, e.theta)), n: rs.length, ok: rs.filter(r => r.ok).length };
      }
      const theta = Math.max(0.5, Math.min(9.5, all.theta));
      return { theta, se: all.se, n: st.resp.length, ok: st.resp.filter(r => r.ok).length, dunno: st.resp.filter(r => r.dunno).length, dom, rank0: rankFor(theta) };
    },
  };
}
// 初封位分：θ < 1.8 答应；1.8–2.8 常在；≥ 2.8 贵人（最高到贵人，人人从第一章读起）
export const rankFor = th => (th < 1.8 ? 1 : th < 2.8 ? 2 : 3);
// CSE 等级的一句话描述（殿选评语用）
export const CSE_DESC = {
  1: '认得常用词，能听懂最简单的招呼。',
  2: '能看懂、听懂日常短句，开口还要想一想。',
  3: '能读懂简单的信和说明，能说清一件事。',
  4: '能应付日常交流，读得懂一般文章的大意。',
  5: '读写听说都过得去，长句难句开始不怕了。',
  6: '能读懂较复杂的文章，表达得体、有条理。',
  7: '能处理正式文书和辩论，用词讲究。',
  8: '接近母语的理解力，能做正式口笔译。',
  9: '游刃有余，措辞精到，可为一国通译。',
};

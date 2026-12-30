// FSRS-5 间隔重复（参数为 FSRS-5 公开默认值；正式版应按用户数据重新拟合）
// 评分：1 忘了 / 2 吃力（用了锦囊或很慢）/ 3 记得 / 4 轻松（快速产出）
const W = [0.40255, 1.18385, 3.173, 15.69105, 7.1949, 0.5345, 1.4604, 0.0046, 1.54575, 0.1192, 1.01925, 1.9395, 0.11, 0.29605, 2.2698, 0.2315, 2.9898, 0.51655, 0.6621];
const DECAY = -0.5;
const FACTOR = 19 / 81;
const DAY = 86400000;
export const RETENTION = 0.9;

const clampD = d => Math.min(10, Math.max(1, d));
export const retrievability = (days, s) => Math.pow(1 + FACTOR * days / s, DECAY);
const initS = g => Math.max(0.1, W[g - 1]);
const initD = g => clampD(W[4] - Math.exp(W[5] * (g - 1)) + 1);

function nextD(d, g) {
  const delta = -W[6] * (g - 3);
  const damped = d + delta * (10 - d) / 9;
  return clampD(W[7] * initD(4) + (1 - W[7]) * damped);
}
function recallS(d, s, r, g) {
  const hard = g === 2 ? W[15] : 1;
  const easy = g === 4 ? W[16] : 1;
  return s * (Math.exp(W[8]) * (11 - d) * Math.pow(s, -W[9]) * (Math.exp(W[10] * (1 - r)) - 1) * hard * easy + 1);
}
function forgetS(d, s, r) {
  const sf = W[11] * Math.pow(d, -W[12]) * (Math.pow(s + 1, W[13]) - 1) * Math.exp(W[14] * (1 - r));
  return Math.min(sf, s);
}
const sameDayS = (s, g) => s * Math.exp(W[17] * (g - 3 + W[18]));

export function intervalDays(s) {
  const raw = (s / FACTOR) * (Math.pow(RETENTION, 1 / DECAY) - 1);
  return Math.min(365, Math.max(1, Math.round(raw)));
}

// 新卡：学过但尚未检索，立即到期
export function newCard(now) {
  return { s: 0, d: 0, last: 0, due: now, reps: 0, lapses: 0, added: now };
}

export function review(card, g, now) {
  const c = { ...card };
  if (!c.s) {
    c.s = initS(g);
    c.d = initD(g);
  } else {
    const elapsed = Math.max(0, (now - c.last) / DAY);
    if (elapsed < 0.5) {
      c.s = Math.max(0.1, sameDayS(c.s, g));
    } else {
      const r = retrievability(elapsed, c.s);
      c.s = g === 1 ? forgetS(c.d, c.s, r) : recallS(c.d, c.s, r, g);
    }
    c.d = nextD(c.d, g);
  }
  if (g === 1) c.lapses += 1;
  c.reps += 1;
  c.last = now;
  // 答错的卡当天稍后再见（10 分钟），其余按稳定性排期
  c.due = g === 1 ? now + 10 * 60000 : now + intervalDays(c.s) * DAY;
  return c;
}

export function recallNow(card, now) {
  if (!card.s) return 0;
  return retrievability(Math.max(0, (now - card.last) / DAY), card.s);
}

export function dueList(cards, now) {
  return Object.entries(cards)
    .filter(([, c]) => c.due <= now)
    .sort((a, b) => a[1].due - b[1].due)
    .map(([id]) => id);
}

// 熟练度分档：用于词簿展示
export function mastery(card, now) {
  if (!card || !card.s) return { k: 0, label: '初识' };
  if (card.s >= 21) return { k: 3, label: '烂熟' };
  if (card.s >= 4 && recallNow(card, now) > 0.85) return { k: 2, label: '熟悉' };
  return { k: 1, label: '记住' };
}

// 宫斗对决：回合制战斗引擎（纯数据，可在 Node 里跑）。
// 每回合先下指令，再按身法先后结算。出招要先答一道英语题：答对才打得出去，答得又快又准算「速答」，威力加两成。
// 题目由出招的那一端按自己的水平出、计时、判对错，引擎只管招式结算；组队时由队长一端跑引擎，其他人只发动作。
import { ITEMS, TIMING } from './bank.js';

export const SKILLS = {
  quip: { n: '巧言', d: ['yi', 'jing', 'chu'], mp: 0, pow: 1, tg: 'foe', lv: 1, tip: '词义·语境·产出题；答对一击' },
  grace: { n: '以礼服人', d: ['chu', 'jing'], mp: 8, heal: 0.4, tg: 'ally', lv: 2, tip: '答对：为同伴回复体面' },
  cite: { n: '引经据典', d: ['fa', 'ju'], mp: 10, pow: 1.7, tg: 'foe', lv: 3, tip: '语法·句法题；答对重击' },
  debate: { n: '舌战群芳', d: ['ting'], mp: 14, pow: 0.85, tg: 'all', lv: 4, tip: '听力题；答对打全体' },
};
export const SKILL_ORDER = ['quip', 'grace', 'cite', 'debate'];
export const GOODS = {
  soup: { n: '参汤', tip: '为一位同伴回复一半体面', price: 30 },
  incense: { n: '安神香', tip: '回复 30 点才气', price: 30 },
  tip: { n: '锦囊', tip: '答题时用：划掉两个错误选项', price: 40 },
};
export const GUESS_MS = 1000; // 一秒内作答不算速答，免得乱点也拿加成
export const CRIT = 1.2;

// 等级 → 属性。体面 = 生命，才气 = 法力
export const statsAt = L => ({ mhp: 100 + 14 * (L - 1), mmp: 30 + 5 * (L - 1), atk: 24 + 4 * (L - 1), def: 10 + 2 * (L - 1), spd: 10 + L });
export const expNeed = L => 40 + 30 * (L - 1);

// 一次结算中各事件的播放时长（毫秒）。两端按同一张表播，队友看到的节奏一致
export function evMs(e) {
  const base = { cast: 1250, heal: 1150, miss: 950, atk: 1100, dodge: 800, guard: 600, item: 900, flee: 900, stun: 1000, accuse: 2300, rebut: 1900, sting: 1300 }[e.k] || 800;
  return base + (e.line ? 1100 : 0) + (e.t && e.t.some(x => x.ko) ? 450 : 0);
}

// 种子随机数存在状态里，房主与队员重放时结果一致
const R = B => { B.rs = (Math.imul(B.rs, 1664525) + 1013904223) >>> 0; return B.rs / 4294967296; };
export const unitOf = (B, id) => B.units.find(u => u.id === id);
const alive = (B, side) => B.units.filter(u => !u.ko && u.side === side);
export const humans = B => B.units.filter(u => !u.ko && u.side === 'a' && u.ctl !== 'ai');

export function createBattle({ units, seed = 1, duels = null, review = false, flee = false, relax = false, now = Date.now() }) {
  const B = {
    rs: seed >>> 0, round: 1, phase: 'cmd', over: null, next: null, until: 0, deadline: 0,
    units: units.map(u => ({ mp: u.mmp || 0, mmp: 0, atk: 10, def: 5, spd: 5, ...u, hp: u.hp ?? u.mhp, ko: false, guard: false, stun: false, cmd: null })),
    ev: [], evb: 0, duels, dd: [], duel: null, review, flee, relax,
  };
  startRound(B, now);
  return B;
}

function startRound(B, now) {
  for (const u of B.units) { u.cmd = null; u.guard = false; }
  const i = B.duels ? B.duels.findIndex((d, k) => d.round <= B.round && !B.dd.includes(k)) : -1;
  if (i >= 0 && alive(B, 'e').some(u => u.boss)) {
    B.phase = 'duel';
    B.duel = { i, ans: {}, t0: now };
    B.deadline = now + 60000;
    return;
  }
  B.phase = 'cmd';
  B.deadline = humans(B).length > 1 ? now + 90000 : 0;
}

// 动作：{t:'cast', skill, target, id, ok, ms, hint} | {t:'guard'} | {t:'item', item, target} | {t:'flee'} | {t:'rebut', ok, ms}
export function bact(B, uid, a, now = Date.now()) {
  if (B.over || !a) return false;
  const u = unitOf(B, uid);
  if (!u || u.ko || u.side !== 'a' || u.ctl === 'ai') return false;
  if (B.phase === 'duel') {
    if (a.t !== 'rebut' || B.duel.ans[uid]) return false;
    B.duel.ans[uid] = { ok: !!a.ok, ms: a.ms | 0 };
    if (humans(B).every(x => B.duel.ans[x.id])) resolveDuel(B, now);
    return true;
  }
  if (B.phase !== 'cmd' || u.cmd) return false;
  if (a.t === 'cast') {
    const sk = SKILLS[a.skill];
    if (!sk || u.lv < sk.lv || u.mp < sk.mp) return false;
    const tg = unitOf(B, a.target);
    if (sk.tg === 'foe' && (!tg || tg.side !== 'e')) return false;
    if (sk.tg === 'ally' && (!tg || tg.side !== 'a' || tg.ko)) return false;
    const it = ITEMS[a.id];
    const fast = ((it && TIMING[it.d] ? TIMING[it.d].fast : 6) * 1000) * (B.relax ? 1.5 : 1);
    const ms = a.ms | 0;
    u.cmd = { k: 'cast', skill: a.skill, target: a.target, id: a.id || null, ok: !!a.ok, hint: !!a.hint, ms, crit: !!a.ok && !a.hint && ms >= GUESS_MS && ms <= fast };
  } else if (a.t === 'guard') u.cmd = { k: 'guard' };
  else if (a.t === 'item') {
    if (a.item !== 'soup' && a.item !== 'incense') return false;
    const tg = unitOf(B, a.target) || u;
    if (tg.side !== 'a' || tg.ko) return false;
    u.cmd = { k: 'item', item: a.item, target: tg.id };
  } else if (a.t === 'flee') {
    if (!B.flee) return false;
    u.cmd = { k: 'flee' };
  } else return false;
  if (humans(B).every(x => x.cmd)) resolve(B, now);
  return true;
}

export function btick(B, now = Date.now()) {
  if (B.phase === 'anim' && now >= B.until) {
    if (B.over) { B.phase = 'over'; return true; }
    if (B.next === 'round') B.round += 1;
    startRound(B, now);
    return true;
  }
  // 玩家倒下而电脑姐妹还在时，不等指令，直接让她接着打
  if (B.phase === 'cmd' && (!humans(B).length || (B.deadline && now > B.deadline))) {
    for (const x of humans(B)) if (!x.cmd) x.cmd = { k: 'guard' };
    resolve(B, now);
    return true;
  }
  if (B.phase === 'duel' && (!humans(B).length || now > B.deadline)) {
    for (const x of humans(B)) if (!B.duel.ans[x.id]) B.duel.ans[x.id] = { ok: false, ms: 0 };
    resolveDuel(B, now);
    return true;
  }
  return false;
}

function finish(B, ev, now, next) {
  B.ev = ev;
  B.evb += 1;
  if (!B.over) {
    if (!alive(B, 'e').length) B.over = 'win';
    else if (!alive(B, 'a').length) B.over = 'lose';
  }
  B.phase = 'anim';
  B.until = now + ev.reduce((s, e) => s + evMs(e), 350);
  B.next = next;
}

// ---------- 结算一回合 ----------
function resolve(B, now) {
  const ev = [];
  for (const u of B.units) {
    if (u.ko || u.cmd) continue;
    if (u.side === 'e') u.cmd = u.stun ? { k: 'stun' } : foeCmd(B, u);
    else if (u.ctl === 'ai') u.cmd = mateCmd(B, u);
  }
  for (const u of B.units) if (!u.ko && u.cmd && u.cmd.k === 'guard') u.guard = true;
  const first = k => (k === 'guard' || k === 'item' || k === 'flee' ? 100 : 0);
  const order = B.units.filter(u => !u.ko && u.cmd)
    .map(u => ({ u, s: first(u.cmd.k) + u.spd + R(B) * 4 }))
    .sort((a, b) => b.s - a.s).map(x => x.u);
  for (const u of order) {
    if (u.ko || B.over) continue;
    act(B, u, ev);
    if (!alive(B, 'e').length || !alive(B, 'a').length) break;
  }
  for (const u of B.units) u.stun = false;
  finish(B, ev, now, 'round');
}

function strike(B, u, tg, pow) {
  let n = Math.max(1, Math.round(u.atk * pow * (0.9 + R(B) * 0.2) * 60 / (60 + tg.def)));
  if (tg.guard) n = Math.max(1, Math.round(n * 0.5));
  tg.hp = Math.max(0, tg.hp - n);
  if (!tg.hp) tg.ko = true;
  return { id: tg.id, n, hp: tg.hp, ko: tg.ko };
}
const retarget = (B, id, side) => {
  const t = unitOf(B, id);
  if (t && !t.ko && t.side === side) return t;
  const l = alive(B, side);
  return l.length ? l[Math.floor(R(B) * l.length)] : null;
};

function act(B, u, ev) {
  const c = u.cmd;
  if (c.k === 'guard') { u.mp = Math.min(u.mmp, u.mp + 6); ev.push({ k: 'guard', u: u.id, mp: u.mp }); return; }
  if (c.k === 'stun') { ev.push({ k: 'stun', u: u.id }); return; }
  if (c.k === 'flee') { ev.push({ k: 'flee', u: u.id }); B.over = 'flee'; return; }
  if (c.k === 'item') {
    const tg = retarget(B, c.target, 'a') || u;
    let n = 0;
    if (c.item === 'soup') { n = Math.min(tg.mhp - tg.hp, Math.round(tg.mhp * 0.5)); tg.hp += n; }
    else { n = Math.min(tg.mmp - tg.mp, 30); tg.mp += n; }
    ev.push({ k: 'item', u: u.id, item: c.item, t: [{ id: tg.id, n, hp: tg.hp, mp: tg.mp }] });
    return;
  }
  if (c.k === 'cast') {
    const sk = SKILLS[c.skill];
    if (!c.ok || u.mp < sk.mp) { ev.push({ k: 'miss', u: u.id, skill: c.skill, id: c.id }); return; }
    u.mp -= sk.mp;
    const k = c.crit ? CRIT : 1;
    if (sk.heal) {
      const all = u.style === 'medic'; // 何太医「施针」：同伴全体各回六成的量
      const tgs = all ? alive(B, 'a') : [retarget(B, c.target, 'a') || u];
      const t = tgs.map(tg => { const n = Math.min(tg.mhp - tg.hp, Math.round(tg.mhp * sk.heal * (all ? 0.6 : 1) * k)); tg.hp += n; return { id: tg.id, n, hp: tg.hp }; });
      ev.push({ k: 'heal', u: u.id, skill: c.skill, id: c.id, crit: c.crit, mp: u.mp, t });
      return;
    }
    const tgs = sk.tg === 'all' ? alive(B, 'e') : [retarget(B, c.target, 'e')].filter(Boolean);
    ev.push({ k: 'cast', u: u.id, skill: c.skill, id: c.id, crit: c.crit, mp: u.mp, t: tgs.map(t => strike(B, u, t, sk.pow * k)) });
    return;
  }
  if (c.k === 'atk') {
    const a = u.acts[c.a];
    const line = c.line >= 0 && u.lines ? u.lines[c.line] : null;
    const tgs = a.all ? alive(B, 'a') : [retarget(B, c.target, 'a')].filter(Boolean);
    if (!a.all && R(B) > 0.9) { ev.push({ k: 'dodge', u: u.id, n: a.n, line, t: tgs.map(t => ({ id: t.id, n: 0, hp: t.hp })) }); return; }
    ev.push({ k: 'atk', u: u.id, n: a.n, all: !!a.all, line, t: tgs.map(t => strike(B, u, t, a.pow)) });
  }
}

// 对手出手：按权重挑招；四成时候专挑体面最低的人
function foeCmd(B, u) {
  const acts = u.acts && u.acts.length ? u.acts : (u.acts = [{ n: '冷嘲热讽', pow: 1, w: 1 }]);
  let r = R(B) * acts.reduce((s, a) => s + (a.w || 1), 0), ai = 0;
  for (; ai < acts.length - 1; ai++) { r -= acts[ai].w || 1; if (r < 0) break; }
  const foes = alive(B, 'a');
  const low = foes.slice().sort((a, b) => a.hp / a.mhp - b.hp / b.mhp)[0];
  const target = (R(B) < 0.4 ? low : foes[Math.floor(R(B) * foes.length)]).id;
  const line = u.lines && u.lines.length && R(B) < 0.5 ? Math.floor(R(B) * u.lines.length) : -1;
  return { k: 'atk', a: ai, target, line };
}

// 电脑姐妹：有人体面不足四成就先救人，其余时候挑血少的打。答对率约八成
function mateCmd(B, u) {
  const ok = R(B) < (u.acc || 0.8);
  const st = u.style || ''; // 同伴性格：heal 先救人，medic 救全体，atk 爱重击，aoe 爱打全体
  const mates = alive(B, 'a');
  const hurt = mates.filter(m => m.hp / m.mhp < (st === 'heal' || st === 'medic' ? 0.6 : 0.4)).sort((a, b) => a.hp / a.mhp - b.hp / b.mhp)[0];
  const foes = alive(B, 'e').sort((a, b) => a.hp - b.hp);
  const can = k => u.lv >= SKILLS[k].lv && u.mp >= SKILLS[k].mp;
  if (hurt && can('grace')) return { k: 'cast', skill: 'grace', target: hurt.id, ok, crit: false };
  if (foes.length > 1 && can('debate') && R(B) < (st === 'aoe' ? 0.6 : 0.35)) return { k: 'cast', skill: 'debate', target: foes[0].id, ok, crit: false };
  if (can('cite') && R(B) < (st === 'atk' ? 0.7 : st === 'heal' || st === 'medic' ? 0.3 : 0.45)) return { k: 'cast', skill: 'cite', target: foes[0].id, ok, crit: false };
  return { k: 'cast', skill: 'quip', target: (R(B) < 0.6 ? foes[0] : foes[Math.floor(R(B) * foes.length)]).id, ok, crit: false };
}

// ---------- 对质：首领当众发难，你用一句英语驳回 ----------
function resolveDuel(B, now) {
  const boss = alive(B, 'e').find(u => u.boss);
  const ev = [{ k: 'accuse', u: boss.id, i: B.duel.i }];
  let any = false;
  for (const x of humans(B)) {
    const a = B.duel.ans[x.id] || { ok: false };
    if (a.ok) {
      any = true;
      const n = Math.round(boss.mhp * 0.16);
      boss.hp = Math.max(0, boss.hp - n);
      if (!boss.hp) boss.ko = true;
      ev.push({ k: 'rebut', u: x.id, ok: true, i: B.duel.i, t: [{ id: boss.id, n, hp: boss.hp, ko: boss.ko }] });
    } else ev.push({ k: 'rebut', u: x.id, ok: false, i: B.duel.i });
  }
  if (any) boss.stun = true; // 被驳得哑口无言，本回合不能出手
  else {
    ev.push({ k: 'sting', u: boss.id, t: alive(B, 'a').map(a => { const n = Math.round(a.mhp * 0.12); a.hp = Math.max(1, a.hp - n); return { id: a.id, n, hp: a.hp }; }) });
  }
  B.dd.push(B.duel.i);
  B.duel = null;
  finish(B, ev, now, 'cmd');
}

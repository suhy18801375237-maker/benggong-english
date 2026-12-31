// 《本宫说英语》—— Q 版回合制宫廷 RPG · 剧本引擎 v2
// 序章殿选（自适应定级）→ 七章主线：每章末一场晋封考核，过了才晋位、开新地图、见新的人 → 七种结局。
// 剧本数据在 chapters/*.js（写法见 design/ENGINE.md）。这里只管：存档、地图与走位、演出步骤、对决、界面。
import { createWorld } from './world3d.js';
import { createBattle, bact, btick, SKILLS, SKILL_ORDER, GOODS, statsAt, expNeed, evMs, unitOf } from './rpg.js';
import { isTiered, RANK_N, RANK_EN, SURNAMES, RANK_ROBE, addrOf, selfOf, meEn, tierOf, CH_PLAN, foeStats, clampLv, evalCond } from './core.js';
import { CAST, castOf } from './cast.js';
import { modelFor } from './models.js';
import { MAPS, MAP_ORDER, spotXZ } from './maps.js';
import { CROWD, CROWD_LINES, CROWD_VOICE } from './crowd.js';
import { CH, CHAPTER_ORDER, loadChapters, nextChapter, chapterLabel, COMMON, GHOST_SPOTS, ENDINGS, ENDING_NAMES } from './chapters/index.js';
import { createCAT, SELF, rankFor, CSE_DESC } from './placement.js';
import { ITEMS, ITEM_IDS, DOMAINS, DOMAIN_ORDER, TIMING, pickItem, updateTheta, newProfileTheta, order } from './bank.js';
import { newCard, review as srsReview, dueList } from './srs.js';
import { portrait } from './art.js';
import { hasPor, warmPor, porInfo, porImg } from './portraits.js';
import { livePor } from './livepor.js';
import { itemIcon, LOCK_SVG, KNOT_SVG } from './icons.js';
import { CG } from './cg_data.js';
import { speak, sfx, ambient, startBgm, stopBgm, setBgmMood, bindSettings, initCaps, unlockAudio, canSpeak, isSpeaking } from './audio.js';
import { h, toast, modal, pickOne, shuffle } from './ui.js';
import { joinRoom, newCode } from './net.js';
import { drawShareCard } from './share.js';

const $ = s => document.querySelector(s);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const app = $('#app'), stage = $('#stage');
const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const HALT = Symbol('halt'); // 考核没过：这个节点停在原处，温书后再来
const STOP = Symbol('stop'); // 结局已定：这段演出到此为止

// 自动试玩（只在本机调试时用）：剧情一路点过去，检查每章、每个分支都走得通
const AUTO = { on: false, ms: 0, prefs: {}, theta: 4, lose: [], chain: true, log: [] };
const alog = (...a) => { if (AUTO.on) AUTO.log.push(a.join(' ')); };

// ---------- 存档 ----------
const KEY = 'benggong-rpg-v2', KEY_V1 = 'benggong-rpg-v1', KEY_END = 'benggong-endings', KEY_READ = 'benggong-read', KEY_CG = 'benggong-cg';
const fresh = () => ({
  v: 2, made: false, sur: '沈', robe: 0, lvl: 1, exp: 0, rank: 0, silver: 20, bag: { soup: 1, incense: 0, tip: 1 },
  ch: 'pro', beat: '', bmap: 'xuanxiu', flags: {}, aff: { tang: 1, tao: 2 }, met: [], done: [],
  theta: newProfileTheta(3.5), counts: {}, cards: {}, seen: [], stats: { n: 0, ok: 0, fast: 0, battles: 0 }, cst: { n: 0, ok: 0, fast: 0 },
  party: [], away: [], night: false, map: 'xuanxiu', maps: [], pos: null,
  place: null, exams: {}, snaps: {}, daily: { d: '', n: 0 },
  set: { sfx: true, bgm: true, voice: true, rate: 1, relax: false, calm: false, review: false, tier: 'auto', hq: true, autoAdv: false },
});
let S = fresh();
let W = null, busy = false, booted = false, chaptersReady = false;
let pendingNext = null, ended = false, endingShown = false;
const staged = new Set(), hidden = new Set(), spawned = new Set();

// 旧版存档（只有第一章）→ v2：位置换成节点名，旗标折算成好感
const OLD_BEATS = ['wake', 'class', 'street', 'teach', 'ghost', 'letter', 'pond', 'trial', 'free'];
function migrateV1(o) {
  const n = fresh();
  const idx = Math.max(0, Math.min(8, o.beat | 0));
  const f = { ...(o.flags || {}) };
  const aff = { ...n.aff };
  const add = (k, v) => { aff[k] = Math.max(-3, Math.min(6, (aff[k] || 0) + v)); };
  if (f.street === 'best') { add('qh', 1); add('ying', -1); } else if (f.street === 'rude') add('qh', -1); else if (f.street === 'weak') add('ying', -1);
  if (f.fate === 'mercy') { add('ying', 3); add('qh', 1); } else if (f.fate === 'rules') add('qh', 1); else if (f.fate === 'harsh') { add('ying', -3); add('qh', -1); f.harsh = (Number(f.harsh) || 0) + 1; }
  if (idx > 3) { f.taoW = (Number(f.taoW) || 0) + 1; add('tao', 1); }
  const met = ['tao', 'ai', 'emp', 'qh', 'dow', 'herald', 'fu'];
  if (idx >= 2) met.push('tang', 'ying', 'cui');
  if (idx >= 7) met.push('gong');
  const done = ['pro'], exams = {};
  if (idx >= 8) { done.push('ch1'); if ((o.rank | 0) >= 2) exams[2] = { pass: true, tries: 1, best: 0, legacy: true }; }
  return {
    ...n, made: !!o.made, sur: o.sur || '沈', robe: o.robe | 0, lvl: o.lvl || 1, exp: o.exp || 0, rank: Math.max(1, o.rank | 0), silver: o.silver ?? 20,
    bag: { ...n.bag, ...(o.bag || {}) }, ch: 'ch1', beat: OLD_BEATS[idx], bmap: 'hougong', flags: f, aff, met, done, exams,
    theta: o.theta || n.theta, counts: o.counts || {}, cards: o.cards || {}, seen: o.seen || [], stats: { ...n.stats, ...(o.stats || {}) },
    party: o.party || [], away: o.away ? [...(o.party || [])] : [], night: !!o.night, map: 'hougong', maps: ['xuanxiu', 'hougong'], pos: o.pos || null,
    daily: o.daily || n.daily, set: { ...n.set, ...(o.set || {}) },
  };
}
function load(hot) {
  try {
    let raw = hot && hot.S ? hot.S : JSON.parse(localStorage.getItem(KEY) || 'null');
    if (!raw) { const v1 = JSON.parse(localStorage.getItem(KEY_V1) || 'null'); if (v1 && v1.made) raw = v1; }
    if (raw && raw.v === 1) raw = migrateV1(raw);
    if (raw && raw.v === 2) {
      const f = fresh();
      S = { ...f, ...raw, set: { ...f.set, ...(raw.set || {}) }, bag: { ...f.bag, ...(raw.bag || {}) }, stats: { ...f.stats, ...(raw.stats || {}) } };
      if (!Array.isArray(S.away)) S.away = S.away ? [...S.party] : [];
    }
  } catch (e) { console.warn('读档失败，从头开始', e); }
}
let noSave = false;
function save() {
  if (noSave) return;
  try {
    if (W && W.has('me') && W.mode === 'world' && !AUTO.on) { const p = W.pos('me'); if (p) S.pos = [+p.x.toFixed(2), +p.z.toFixed(2)]; }
    localStorage.setItem(KEY, JSON.stringify(S));
  } catch (e) { /* 存不了也不影响玩 */ }
}
const today = () => new Date().toISOString().slice(0, 10);
const rollDaily = () => { if (S.daily.d !== today()) S.daily = { d: today(), n: 0 }; };
// 每章开头存一份剧情快照（不含学习记录）：坏结局后可以从这一章开头重来
const SNAP_KEYS = ['ch', 'beat', 'bmap', 'flags', 'aff', 'met', 'done', 'rank', 'party', 'away', 'night', 'map', 'maps', 'exams'];
const snapStory = () => JSON.parse(JSON.stringify(Object.fromEntries(SNAP_KEYS.map(k => [k, S[k]]))));
const gallery = () => { try { return JSON.parse(localStorage.getItem(KEY_END) || '[]'); } catch (e) { return []; } };
// event illustrations seen (kept apart from the save, like endings, so a new game keeps them in the gallery)
const seenCgs = () => { try { return JSON.parse(localStorage.getItem(KEY_CG) || '[]'); } catch (e) { return []; } };
function recordCg(id) { const g = seenCgs(); if (!g.includes(id)) { g.push(id); try { localStorage.setItem(KEY_CG, JSON.stringify(g)); } catch (e) { /* ignore */ } } }
function recordEnding(id) { const g = gallery(); if (!g.includes(id)) { g.push(id); try { localStorage.setItem(KEY_END, JSON.stringify(g)); } catch (e) { /* 忽略 */ } } }

// ---------- 文字 ----------
const avgT = () => DOMAIN_ORDER.reduce((s, d) => s + (S.theta[d] || 4), 0) / DOMAIN_ORDER.length;
const tier = () => (S.set.tier && S.set.tier !== 'auto' ? +S.set.tier : tierOf(Math.max(1, S.rank), avgT()));
function T(v) { if (!isTiered(v)) return v; for (let k = tier(); k >= 1; k--) if (k in v) return v[k]; return v[1]; }
const meName = () => `${S.sur}${S.rank ? RANK_N[S.rank] : '姑娘'}`;
const fmt = s => String(s ?? '').replace(/\{(ME_EN|ME|ADDR|SELF|SUR|RIVAL|RANK)\}/g, (_, k) => ({ ME: meName(), ME_EN: meEn(S.rank, S.sur), ADDR: addrOf(S.rank), SELF: selfOf(S.rank), SUR: S.sur, RIVAL: '瑛贵人', RANK: RANK_N[S.rank] })[k]);
const plain = s => fmt(s).replace(/\[\[([^|\]]+)\|[^\]]+\]\]/g, '$1').replace(/\{\{([^}]+)\}\}/g, '$1');
function rich(s) {
  const frag = document.createDocumentFragment();
  const str = fmt(s);
  const re = /\[\[([^|\]]+)\|([^\]]+)\]\]|\{\{([^}]+)\}\}/g;
  let i = 0, m;
  while ((m = re.exec(str))) {
    if (m.index > i) frag.append(str.slice(i, m.index));
    if (m[1]) {
      const w = m[1], g = m[2];
      frag.append(h('button', { class: 'k-gl', type: 'button', 'data-g': g, onclick: e => { e.stopPropagation(); const b = e.currentTarget; b.classList.toggle('show'); setTimeout(() => b.classList.remove('show'), 2600); speak(w, 'ai'); } }, w));
    } else frag.append(h('span', { class: 'k-clue' }, m[3]));
    i = re.lastIndex;
  }
  if (i < str.length) frag.append(str.slice(i));
  return frag;
}
const voiceOf = id => (id === 'me' ? 'me' : (castOf(id) || {}).voice || 'me');
const yingDemoted = () => S.flags.fate === 'harsh' && !S.flags.yingBack; // 第一章狠心处置：瑛贵人降为常在，第三章末颐贵妃替她复位
const nameOf = id => (id === 'me' ? meName() : id === 'ying' && yingDemoted() ? '瑛常在' : (castOf(id) || { n: id }).n);
const sayEn = (text, who) => { if (S.set.voice && text && !AUTO.on) speak(plain(text), who); };

// ---------- 章节与节点 ----------
const FREE = { id: 'free', goal: '自由活动', free: true, ghost: true };
const curCh = () => CH[S.ch] || CH.ch1 || CH.pro || { id: 'ch1', no: 1, title: '', beats: [], map: 'hougong', maps: ['hougong'] };
const beatsOf = (ch = curCh()) => [...((ch && ch.beats) || []), FREE];
const curBeat = () => beatsOf().find(b => b.id === S.beat) || FREE;
function condGet(k) {
  if (k.startsWith('aff.')) return S.aff[k.slice(4)] ?? 0;
  if (k.startsWith('exam.')) { const e = S.exams[k.slice(5)]; return e ? (e.pass ? 1 : 0) : ''; }
  if (k === 'rank') return S.rank;
  if (k === 'lvl') return S.lvl;
  if (k === 'tier') return tier();
  return S.flags[k];
}
const cond = e => evalCond(e, condGet);
const labelOf = id => (CH[id] ? chapterLabel(CH[id]) : id === 'pro' ? '序章' : id === 'fin' ? '终章' : `第${'〇一二三四五六七八九'[+String(id).replace(/\D/g, '')] || ''}章`);
const activeParty = () => S.party.filter(id => !S.away.includes(id));
const baseMood = () => (S.night ? 'night' : 'day');
function examOf(steps) {
  for (const st of steps || []) {
    if (st && st.exam) return st.exam.to;
    if (st && (st.then || st.else)) { const t = examOf(st.then) ?? examOf(st.else); if (t != null) return t; }
  }
  return null;
}
// 某张图上常驻的人：取「当前章及以前」最近一章写的名单
function residentsFor(mapId) {
  for (let i = CHAPTER_ORDER.indexOf(S.ch); i >= 0; i--) { const ch = CH[CHAPTER_ORDER[i]]; if (ch && ch.npcs && ch.npcs[mapId]) return ch.npcs[mapId]; }
  return {};
}
function idleFor(id) {
  const base = String(id).split('#')[0];
  for (let i = CHAPTER_ORDER.indexOf(S.ch); i >= 0; i--) { const ch = CH[CHAPTER_ORDER[i]]; const l = ch && ch.idle && (ch.idle[id] || ch.idle[base]); if (l && l.length) return l; }
  return null;
}
const foeDef = k => (curCh().foes || {})[k] || COMMON.foes[k];
const battleDef = id => (curCh().battles || {})[id] || COMMON.battles[id];
function setBeat(id) { S.beat = id; const b = curBeat(); S.bmap = (b && b.map) || S.map; }
function advance() {
  const list = beatsOf();
  const i = list.findIndex(x => x.id === S.beat);
  for (let j = i + 1; j < list.length; j++) if (list[j].free || cond(list[j].when)) return setBeat(list[j].id);
  setBeat('free');
}
// 章节载入后校正存档里的位置（章节改过、节点改名时不至于卡死）
function fixState() {
  if (!S.made) return;
  if (!CH[S.ch]) { const ok = CHAPTER_ORDER.filter(id => CH[id] && (S.done.includes(id) || id === 'ch1')); S.ch = ok[ok.length - 1] || 'ch1'; S.beat = 'free'; }
  if (S.beat !== 'free' && !(curCh().beats || []).some(b => b.id === S.beat)) { const first = beatsOf().find(b => !b.free && cond(b.when)); S.beat = first ? first.id : 'free'; }
  if (!MAPS[S.map]) S.map = curCh().map || 'hougong';
  if (!S.bmap || !MAPS[S.bmap]) S.bmap = S.map;
  for (const id of CHAPTER_ORDER) if (CH[id] && (S.done.includes(id) || id === S.ch)) for (const m of CH[id].maps || []) unlockMap(m, true);
  unlockMap(S.map, true);
}

// ---------- 开场 ----------
async function boot(hot) {
  if (booted) return;
  booted = true;
  load(hot);
  bindSettings(() => ({ sfx: S.set.sfx && !AUTO.on, bgm: S.set.bgm, rate: S.set.rate, accent: 'us' }));
  initCaps({ dictation: false });
  if (window.claude && window.claude.hot && window.claude.hot.snapshot) window.claude.hot.snapshot(() => ({ S }));
  addEventListener('pagehide', save);
  setInterval(() => { if (S.made && !busy) save(); }, 15000);
  titleScreen();
  loadChapters().then(() => { chaptersReady = true; fixState(); }, err => { console.error(err); chaptersReady = true; });
  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) window.__dbg = DBG;
  // 首张图和画质直接交给 createWorld，免得先搭一遍后宫再拆；画质没手动设过就让它按设备自动判断
  const firstMap = 'xuanxiu'; // the title key art is always set in front of this hall; continue fades into the saved map
  const q = S.set.hqSet ? (S.set.hq ? 'high' : 'low') : null;
  createWorld(stage, { map: firstMap, night: false, ...(q ? { quality: q } : {}), onGround, onEnt, onUnit: id => targetCb && targetCb(id), onSound: ambient, reduceMotion, calm: () => !!S.set.calm })
    .then(w => { W = w; window.__W = w; if (!S.set.hqSet && W.quality) S.set.hq = W.quality === 'high'; if (W.shyHud) W.shyHud('.k-hud > .k-me, .k-hud > .k-quest'); backdrop(); })
    .catch(err => {
      console.warn(err);
      const s = $('.k-title .k-load');
      if (s) s.textContent = '这台设备打不开 3D 画面（需要 WebGL）。换个浏览器或设备再试试。';
    });
}
// 标题页背后的景：储英殿前，主角带着小桃和莉莉（标题定格镜头，见 kvScene）
async function backdrop() {
  if (hud) return;
  const id = 'xuanxiu';
  try { if (W.loadMap && W.mapId !== id) await W.loadMap(id, { at: spotXZ(id, MAPS[id].start), night: false }); } catch (e) { console.warn(e); }
  if (!hud && W.mapId === id) {
    kvScene(true, $('.k-create') ? 'create' : 'title');
    requestAnimationFrame(() => requestAnimationFrame(() => { const t = $('.k-title'); if (t) t.classList.add('live'); }));
  }
}
// Title key art: the heroine (her own rank and robe once she has a save) with Xiaotao and Lily in front of the hall,
// held by a fixed camera with a slow drift; one of them stirs now and then. While the 入宫册 is open the camera moves in
// on her alone (the two step aside) and her name tag follows the surname picked. kvScene(false) clears it (travel does).
const KV = ['kv_me', 'kv_tao', 'kv_lily'];
const KV_SHOT = {
  title: { tx: 0, ty: 0.8, tz: -0.6, dist: 5.3, el: 0.2, az: 0, sway: 0.06, pk: 1.23, pty: -0.2, lx: 0.17 },
  create: { tx: 0, ty: 0.78, tz: -0.35, dist: 3.4, el: 0.12, az: 0, sway: 0.05, pk: 1.3, pty: -0.92, lx: 0.2 },
};
let kvT = 0;
function kvMe(name = '') {
  const r = S.made ? S.rank : 0;
  W.spawn('kv_me', { kind: 'lady', col: RANK_ROBE[r], name, rank: r, model: modelFor('me', r), x: 0, z: -0.35, face: 0 });
}
function kvScene(on, mode = 'title') {
  clearInterval(kvT); kvT = 0;
  if (!W || !W.shot) return;
  if (!on) { if (W.has('kv_me')) { for (const id of KV) W.remove(id); W.shot(null); } return; }
  const c = CAST, cold = !W.has('kv_me');
  if (mode === 'create') {
    kvMe(`${S.sur || '沈'}姑娘`);
    if (W.has('kv_tao')) { W.go('kv_tao', -3.9, 0.2); W.go('kv_lily', 3.9, 0.4); } // step out of the close-up on any screen shape
    W.shot(KV_SHOT.create, cold);
    return;
  }
  kvMe('');
  W.spawn('kv_tao', { kind: c.tao.kind, col: c.tao.col, mods: c.tao.mods || '', model: modelFor('tao'), name: '', x: -1.05, z: -0.85, face: 0.3 });
  W.spawn('kv_lily', { kind: c.lily.kind, col: c.lily.col, mods: c.lily.mods || '', model: modelFor('lily'), name: '', x: 0.95, z: -0.15, face: -0.4 });
  W.shot(KV_SHOT.title, true);
  let n = 0;
  kvT = setInterval(() => {
    if (!W.has('kv_me') || document.hidden || S.set.calm) return;
    n += 1;
    if (n % 3 === 1) W.gest('kv_me', n % 2, 2600);
    else if (n % 3 === 2) W.emote('kv_lily', '\u266a', 1400);
    else W.gest('kv_tao', n % 2, 2400);
  }, 3800);
}

function titleScreen() {
  $('#splash') && $('#splash').remove();
  $('.k-title') && $('.k-title').remove();
  const has = S.made;
  const gal = gallery();
  const el = h('div', { class: `k-title${W && W.has && W.has('kv_me') ? ' live' : ''}` },
    // the prologue illustration stands in until the live 3D scene is ready, then fades out (stays if WebGL fails)
    CG.ch_pro ? h('div', { class: 'k-title-art', 'aria-hidden': 'true', style: `background-image:url(${CG.ch_pro.src})` }) : null,
    h('div', { class: 'k-logo' },
      h('span', { class: 'k-logo-zh' }, '本宫说英语'),
      h('span', { class: 'k-seal', 'aria-hidden': 'true' }, '洋文诏书'),
      h('span', { class: 'k-logo-en' }, 'Her Majesty Speaks English'),
      h('span', { class: 'k-cloud', 'aria-hidden': 'true' })),
    h('p', { class: 'k-tag' }, '一道「洋文诏」，英语成了宫里的晋升之路。殿选定级，步步晋封：在紫禁城里走动、说话、接任务，用一句句英语过招。'),
    h('div', { class: 'k-title-btns' },
      has ? h('button', { class: 'k-btn gold', onclick: () => enter(false) }, `继续 · ${meName()} Lv${S.lvl}`) : null,
      h('button', { class: `k-btn ${has ? 'ghost' : 'gold'}`, onclick: () => (has ? confirmNew() : create()) }, has ? '重新进宫' : '进宫'),
      gal.length || seenCgs().length ? h('button', { class: 'k-btn ghost', onclick: galleryView }, `结局图鉴 ${gal.length}/${ENDINGS.length}`) : null,
      has && S.set.review ? h('button', { class: 'k-btn ghost', onclick: () => whenReady(chapterSelect) }, '选章试玩（评审）') : null),
    h('p', { class: 'k-load' }, '宫门正在打开……'),
    h('footer', { class: 'k-advice' },
      h('b', {}, '健康游戏忠告'),
      h('span', {}, '抵制不良游戏，拒绝盗版游戏。注意自我保护，谨防受骗上当。适度游戏益脑，沉迷游戏伤身。合理安排时间，享受健康生活。'),
      h('small', {}, '部分美术与英文配音由 AI 生成')));
  app.append(el);
  const t = setInterval(() => {
    if (!el.isConnected) { clearInterval(t); return; }
    if (W && chaptersReady) { el.querySelector('.k-load').replaceChildren(h('span', {}, `序章到终章，共 ${Object.keys(CH).length} 段剧情`), h('span', {}, `题库 ${ITEM_IDS.length} 题，按你的水平出题`)); clearInterval(t); }
  }, 300);
}
async function whenReady(fn) {
  if (!W || !chaptersReady) {
    const wait = h('div', { class: 'k-title' }, h('p', { class: 'k-load' }, '宫门正在打开……'));
    app.append(wait);
    while (!W || !chaptersReady) await sleep(200);
    wait.remove();
  }
  return fn();
}
function confirmNew() {
  modal({ title: '重新进宫？', body: h('p', {}, '当前进度会清空，从序章殿选重来。学过的题和结局图鉴会保留。'), actions: [{ label: '再想想' }, { label: '重新开始', kind: 'primary', onClick: () => {
    const keep = { set: S.set, theta: S.theta, counts: S.counts, cards: S.cards, seen: S.seen, stats: S.stats };
    S = { ...fresh(), ...keep }; save(); create();
  } }] });
}
function create() {
  unlockAudio();
  const pick = { sur: S.sur, robe: S.robe };
  const sel = (group, val) => group.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === String(val)));
  const surs = h('div', { class: 'k-chips' }, SURNAMES.map(s => h('button', { 'data-v': s, onclick: () => { pick.sur = s; sel(surs, s); prev(); } }, s)));
  const name = h('div', { class: 'k-prev' });
  let picks = 0;
  const prev = () => {
    name.textContent = `进宫后，人称「${pick.sur}姑娘」`;
    if (W && W.has('kv_me')) { kvMe(`${pick.sur}姑娘`); if (picks++) W.gest('kv_me', picks % 2, 2200); }
  };
  sel(surs, pick.sur); prev();
  const box = h('div', { class: 'k-create' },
    h('h2', {}, '入宫册'),
    h('label', {}, '姓氏'), surs, name,
    h('p', { class: 'k-hint' }, '英语水平不用自己填：殿选那天，皇上会亲自考校，按你的作答定下初封位分。往后每一章的剧情、对手、台词，连你的衣饰头面，都跟着位分走。'),
    h('button', { class: 'k-btn gold wide', onclick: () => {
      const keep = { set: S.set, theta: S.theta, counts: S.counts, cards: S.cards, seen: S.seen, stats: S.stats };
      S = { ...fresh(), ...(S.made ? keep : { set: S.set }) };
      Object.assign(S, { made: true, sur: pick.sur, robe: pick.robe });
      save();
      box.remove();
      enter(true);
    } }, '进宫'));
  $('.k-title') && $('.k-title').remove();
  app.append(box);
  if (W && W.mapId === 'xuanxiu') kvScene(true, 'create');
  prev();
}
async function enter(isNew) {
  unlockAudio();
  if (S.set.bgm) startBgm();
  $('.k-title') && $('.k-title').remove();
  await whenReady(() => {});
  S.made = true;
  fixState();
  buildHud();
  if (isNew) { await startChapter('pro'); return; }
  await travel(S.map, S.pos || null, null, { instant: W.mapId === S.map });
  applyBeat();
  const b = curBeat();
  if (b.auto && !b.free) runBeat();
}

// ---------- 章节 ----------
async function startChapter(id) {
  const ch = CH[id];
  if (!ch) { toast('这一章还在写，敬请期待'); return; }
  S.ch = id;
  ended = false; endingShown = false;
  const first = beatsOf(ch).find(b => !b.free && cond(b.when)) || FREE;
  for (const m of ch.maps || [ch.map]) unlockMap(m, id === 'pro');
  S.beat = first.id;
  const mapId = first.map || ch.map || S.map;
  S.bmap = mapId;
  S.cst = { n: 0, ok: 0, fast: 0 };
  S.night = false;
  S.snaps[id] = snapStory();
  save();
  closeDlg();
  alog('== 开章', id);
  await travel(mapId, null, null, {});
  applyBeat();
  if (first.auto) runBeat();
}
async function restartChapter(id) {
  const snap = S.snaps[id];
  if (snap) Object.assign(S, JSON.parse(JSON.stringify(snap)));
  save();
  await startChapter(id);
}
async function goNextChapter() {
  if (busy) return;
  const nx = nextChapter(S.ch);
  if (!nx || !CH[nx]) { toast('下一章还在写，敬请期待'); return; }
  sfx('tap');
  await startChapter(nx);
}

// ---------- 地图与人物 ----------
function spawnMe(x, z, face) {
  W.spawn('me', { kind: 'lady', col: RANK_ROBE[S.rank], name: meName(), cls: 'me', rank: S.rank, model: modelFor('me', S.rank), ...(x != null ? { x, z } : {}), ...(face != null ? { face } : {}) });
}
function spawnCast(id, o = {}) {
  const c = castOf(id) || { n: id, kind: 'maid', col: '#888' };
  W.spawn(id, { kind: c.kind || 'maid', col: c.col, name: nameOf(id), old: !!c.old, mods: c.mods || '', model: modelFor(id), ...(c.rank != null ? { rank: c.rank } : {}), ...o });
  W.show(id, true);
  spawned.add(id);
}
function clearEntities() {
  for (const id of spawned) if (id !== 'me') W.remove(id);
  spawned.clear(); staged.clear(); hidden.clear();
  for (const p of room.peers) W.remove(`pr_${p.peer}`);
}
function unlockMap(id, quiet) {
  if (!MAPS[id] || S.maps.includes(id)) return;
  S.maps.push(id);
  if (!quiet && !AUTO.on) { sfx('unlock'); toast(`舆图新开：${MAPS[id].n}`, 'gold'); }
}
// 黑场转场：换图（或在同一张图里换个地方）
// 换地图的过场：暗底上铺这座宫殿的虚化实景（舆图那套小图），慢慢推近；正中金字地名 + 英文名
async function fadeOut(label, mapId = '') {
  const m = mapId && MAPS[mapId];
  const el = h('div', { class: `k-fade${m ? ' map' : ''}` },
    m ? h('img', { class: 'k-fade-img', src: `assets/maps/${mapId}.webp`, alt: '', decoding: 'async', onerror: e => e.currentTarget.remove() }) : null,
    label ? h('div', { class: 'k-fade-t' }, label) : null,
    m && m.en ? h('div', { class: 'k-fade-en' }, m.en) : null);
  app.append(el);
  await sleep(20);
  el.classList.add('on');
  await sleep(reduceMotion() ? 60 : 450);
  return el;
}
async function fadeIn(el) {
  await sleep(reduceMotion() ? 60 : 380);
  el.classList.remove('on');
  await sleep(reduceMotion() ? 60 : 420);
  el.remove();
}
async function travel(mapId, at = null, face = null, { instant = false } = {}) {
  if (!MAPS[mapId]) mapId = 'hougong';
  kvScene(false);
  const xz = spotXZ(mapId, at ?? MAPS[mapId].start) || spotXZ(mapId, MAPS[mapId].start) || [0, 0];
  const changing = !W.mapId || W.mapId !== mapId || S.map !== mapId;
  const fade = instant || AUTO.on ? null : await fadeOut(changing ? MAPS[mapId].n : '', changing ? mapId : '');
  closeDlg();
  if (changing) scriptLook = false;
  W.stop('me');
  W.look(null);
  if (!W.has('me')) spawnMe(xz[0], xz[1], face);
  if (changing) {
    clearEntities();
    if (W.loadMap) { try { await W.loadMap(mapId, { at: xz, face, night: S.night }); } catch (e) { console.warn('[地图] 载入失败', mapId, e); } }
  }
  W.place('me', xz[0], xz[1], face ?? undefined);
  spawnMe();
  S.map = mapId;
  unlockMap(mapId, true);
  W.setNight(S.night, true);
  spawnResidents(true);
  spawnParty(true);
  spawnGhosts();
  spawnCrowd();
  if (fade) await fadeIn(fade);
}
function spawnResidents(force) {
  const res = residentsFor(S.map), party = activeParty();
  for (const [id, p] of Object.entries(res)) {
    if (party.includes(id)) continue;
    if (!force && W.has(id) && !hidden.has(id)) continue;
    const xz = spotXZ(S.map, p.at);
    if (!xz) continue;
    spawnCast(id, { x: xz[0], z: xz[1], face: p.face ?? 0, mark: null });
    hidden.delete(id);
  }
}
function spawnParty(force) {
  const me = W.pos('me');
  if (!me) return;
  const party = activeParty();
  party.forEach((id, i) => {
    if (force || !W.has(id) || hidden.has(id)) { spawnCast(id, { x: me.x - 0.9 - i * 0.7, z: me.z + 0.7, mark: null }); hidden.delete(id); }
  });
  for (const id of S.party) if (!party.includes(id) && W.has(id) && !staged.has(id)) { W.show(id, false); hidden.add(id); }
}
function ghostSpots() {
  if (S.map === 'hougong') return GHOST_SPOTS;
  const s = spotXZ(S.map, MAPS[S.map].start) || [0, 0];
  return [[s[0] - 2.2, s[1] - 1.4], [s[0] + 2.2, s[1] - 1.6], [s[0], s[1] - 3]];
}
function spawnGhosts() {
  for (let i = 0; i < 6; i++) { W.remove(`_gh${i}`); spawned.delete(`_gh${i}`); }
  const b = curBeat();
  if (!b.ghost || S.night || !hud) return;
  if (b.free && S.map !== 'hougong') return;
  if (!b.free && S.map !== S.bmap) return;
  rollDaily();
  const n = b.free ? Math.max(0, 3 - S.daily.n) : 3;
  const spots = ghostSpots();
  for (let i = 0; i < Math.min(n, spots.length); i++) {
    const [x, z] = spots[i];
    W.spawn(`_gh${i}`, { kind: 'ghost', col: castOf('ghost').col, name: '健忘鬼', x, z, mark: '!', speed: 0.8, wander: { x, z, r: 1.1 } });
    spawned.add(`_gh${i}`);
  }
}
// 宫里来往的宫人（crowd.js）：换图、昼夜切换时重摆；夜里只留守门的侍卫；自动试玩时不摆
let crowdN = 0;
const crowdLast = {};
function spawnCrowd() {
  for (let i = 0; i < crowdN; i++) { W.remove(`_cw${i}`); spawned.delete(`_cw${i}`); }
  crowdN = 0;
  if (AUTO.on || !S.made) return;
  (CROWD[S.map] || []).forEach((c, i) => {
    if (S.night && !c.at) return;
    const base = castOf(c.who) || {};
    const at = spotXZ(S.map, c.at || (c.route && c.route[0]) || c.wander);
    if (!at) return;
    const route = c.route ? c.route.map(p => spotXZ(S.map, p)).filter(Boolean) : null;
    const w = c.wander ? spotXZ(S.map, c.wander) : null;
    const id = `_cw${i}`;
    W.spawn(id, { kind: base.kind || 'maid', col: c.col || base.col, name: base.n || '', cls: 'crowd', x: at[0], z: at[1], face: c.face ?? 0, mark: null, speed: c.speed || 1.8, ...(c.mods ? { mods: c.mods } : {}), ...(route ? { route } : {}), ...(w ? { wander: { x: w[0], z: w[1], r: c.r || 1.2 } } : {}) });
    spawned.add(id);
    crowdN = i + 1;
  });
}
// A scripted shot clears the scene of everyone with no part in it, until the shot ends: palace passers-by whose post,
// wander circle or walking route comes within reach of the framed spot, and people living on the map who have no part in
// this beat and would stand in the frame between the camera and the scene. So nobody strolls or stands in front of the
// speakers. (Hidden people are also left out of walking avoidance, so they never block a scripted walk.)
const crowdOut = new Set();
const PEOPLE_KEYS = ['s', 'npc', 'walk', 'turn', 'sneak', 'by', 'emote'];
// everyone a beat names: its speakers and the people it places, walks, turns or hides
function beatPeople(b) {
  const ids = new Set(b && b.npc ? [b.npc] : []);
  const walk = v => {
    if (Array.isArray(v)) { v.forEach(walk); return; }
    if (!v || typeof v !== 'object') return;
    for (const [k, x] of Object.entries(v)) {
      if (PEOPLE_KEYS.includes(k) && typeof x === 'string') ids.add(x);
      else if (x && typeof x === 'object') walk(x);
    }
  };
  if (b) { walk(b.setup); walk(b.run); }
  return ids;
}
// the shot's framing as the camera will hold it: azimuth, elevation and distance factor
function crowdAway(p, o) {
  for (const id of crowdOut) if (W.has(id) && !hidden.has(id)) W.show(id, true);
  crowdOut.clear();
  if (!p || !W) return;
  const RR = 7.5;
  const segD = (a, b) => {
    const dx = b[0] - a[0], dz = b[1] - a[1], L = dx * dx + dz * dz;
    const t = L ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / L)) : 0;
    return Math.hypot(a[0] + dx * t - p[0], a[1] + dz * t - p[1]);
  };
  (CROWD[S.map] || []).forEach((c, i) => {
    const id = `_cw${i}`;
    if (!W.has(id)) return;
    const q = W.pos(id);
    let hit = !!q && Math.hypot(q.x - p[0], q.z - p[1]) < RR;
    const route = c.route ? c.route.map(r => spotXZ(S.map, r)).filter(Boolean) : [];
    for (let k = 0; k + 1 < route.length && !hit; k++) hit = segD(route[k], route[k + 1]) < RR;
    const w = c.wander ? spotXZ(S.map, c.wander) : null;
    if (!hit && w) hit = Math.hypot(w[0] - p[0], w[1] - p[1]) < RR + (c.r || 1.2);
    if (hit) { W.show(id, false); crowdOut.add(id); }
  });
  if (!o) return;
  const cast = beatPeople(curBeat()), party = activeParty();
  const k = o.k || 1, R = [Math.cos(o.az), -Math.sin(o.az)], C = [Math.sin(o.az), Math.cos(o.az)];
  const D = 13.5 * 0.74 * k * Math.cos(o.el ?? 0.5); // how far back the camera stands, along the ground
  for (const id of Object.keys(residentsFor(S.map))) {
    if (cast.has(id) || party.includes(id) || staged.has(id) || hidden.has(id) || !W.has(id)) continue;
    const q = W.pos(id);
    if (!q) continue;
    const rx = q.x - p[0], rz = q.z - p[1], lat = rx * R[0] + rz * R[1], dep = rx * C[0] + rz * C[1];
    // in front of the scene and inside the frame (wide enough for a desktop window; the frame narrows toward the camera)
    if (dep > 0.6 && dep < D - 0.5 && Math.abs(lat) < 4.5 * k * (D - dep) / D + 0.6) { W.show(id, false); crowdOut.add(id); }
  }
}
// Under a scripted shot the heroine's companions stand near her where they cover nobody: during a beat they do not follow
// her, so they were often left right between the camera and the scene. Each one takes, of the spots on rings around the
// heroine, the one farthest across the screen from everyone there and from the places this beat's people will walk to;
// spots between the heroine and the people she faces lose out (a companion stands by her, not in front of her), and so
// do far ones. A companion the beat itself places or walks stays where the script put her.
const scriptMoved = new Set();
let lastShot = null;
// where this beat's steps will put people on the map the heroine is on now (walk targets and placements)
function beatSpots(b) {
  const out = [];
  let map = (b && b.map) || S.bmap;
  const walk = v => {
    if (Array.isArray(v)) { v.forEach(walk); return; }
    if (!v || typeof v !== 'object') return;
    if (v.map) map = v.map;
    const at = v.walk ? v.to : v.npc && !v.hide ? v.at : null;
    if (at != null && map === S.map) { const q = spotXZ(S.map, at); if (q) out.push(q); }
    for (const x of Object.values(v)) if (x && typeof x === 'object') walk(x);
  };
  if (b) walk(b.run);
  return out;
}
function partyClear(shot, at, instant) {
  if (!shot || !W || AUTO.on) return;
  const { p, az } = shot, k = shot.k || 1, el = shot.el ?? 0.5, B = shot.near ? W.talkNear || 6.2 : 13.5 * 0.74; // B: the camera's distance at k = 1
  const me = W.pos('me');
  const m = at || (me ? [me.x, me.z] : null);
  if (!m) return;
  const party = activeParty().filter(id => W.has(id) && !hidden.has(id) && !staged.has(id) && !scriptMoved.has(id));
  if (!party.length) return;
  const R = [Math.cos(az), -Math.sin(az)], C = [Math.sin(az), Math.cos(az)];
  const lat = q => (q[0] - p[0]) * R[0] + (q[1] - p[1]) * R[1];
  const dep = q => (q[0] - p[0]) * C[0] + (q[1] - p[1]) * C[1];
  const others = [m];
  for (const id of spawned) {
    if (id === 'me' || party.includes(id) || hidden.has(id) || crowdOut.has(id) || !W.has(id)) continue;
    const q = W.pos(id);
    if (q && Math.hypot(q.x - p[0], q.z - p[1]) < 10) others.push([q.x, q.z]);
  }
  for (const q of beatSpots(curBeat())) if (Math.hypot(q[0] - p[0], q[1] - p[1]) < 10) others.push(q);
  // the way the heroine looks into the scene: toward the framed spot, or into the screen when the shot is on her
  const fx = p[0] - m[0], fz = p[1] - m[1], fl = Math.hypot(fx, fz);
  const F = fl > 0.5 ? [fx / fl, fz / fl] : [-C[0], -C[1]];
  // how far across the frame reaches at a given depth on an upright phone (the narrowest screen), less half a body:
  // a companion beyond it would stand cut in half at the edge of the picture
  const D = B * k * Math.cos(el), reach = d => B * 0.22 * k * Math.max(0.25, (D - d) / D) - 0.5;
  const score = c => {
    if (W.canStand && !W.canStand(c[0], c[1])) return -9;
    let s = 2;
    for (const o of others) {
      if (Math.hypot(c[0] - o[0], c[1] - o[1]) < 0.75) return -1; // bodies would touch
      const d = Math.abs(lat(c) - lat(o));
      s = Math.min(s, dep(c) > dep(o) - 0.3 ? d : d + 0.6); // standing in front of someone is worse than behind
    }
    const ahead = (c[0] - m[0]) * F[0] + (c[1] - m[1]) * F[1], nearer = dep(c) - dep(m);
    // far from her, ahead of her into the scene, out in front of her toward the camera (a back in the foreground) or off the
    // side of the picture all cost
    const out = Math.abs(lat(c)) - reach(dep(c));
    return s - 0.15 * Math.hypot(c[0] - m[0], c[1] - m[1]) - 0.8 * Math.max(0, ahead - 0.2) - 0.35 * Math.max(0, nearer - 0.3) - (out > 0 ? 0.6 + 2 * out : 0);
  };
  for (const id of party) {
    const q = W.pos(id);
    if (!q) continue;
    let best = null, bs = -Infinity;
    for (const r of [1.0, 1.5, 2.1]) for (let a = 0; a < 12; a++) {
      const t = a * Math.PI / 6, c = [m[0] + Math.cos(t) * r, m[1] + Math.sin(t) * r];
      const s = score(c);
      if (s > bs) { bs = s; best = c; }
    }
    const here = [q.x, q.z];
    if (!instant && !at && Math.hypot(here[0] - m[0], here[1] - m[1]) < 2.4 && score(here) + 0.25 >= bs) best = here; // already well placed
    others.push(best);
    if (best === here) { W.face(id, p[0], p[1]); continue; }
    if (instant || Math.hypot(best[0] - q.x, best[1] - q.z) > 6) { W.place(id, best[0], best[1]); W.face(id, p[0], p[1]); continue; }
    W.go(id, best[0], best[1], 0.05, 3.9).then(ok => { if (ok && W.has(id)) W.face(id, p[0], p[1]); });
  }
}
// 点了宫人：停下、转身，用一句简单的英语打招呼（不连着两次说同一句）
async function crowdTalk(id) {
  const c = (CROWD[S.map] || [])[+id.slice(3)];
  if (!c) return;
  W.hold(id, 6000);
  const p = W.pos(id);
  if (!p) return;
  const ok = await W.go('me', p.x, p.z, 1.25);
  if (!ok || busy || !W.has(id)) return;
  const m = W.pos('me'), q = W.pos(id);
  W.face('me', q.x, q.z);
  W.face(id, m.x, m.z);
  W.hold(id, 4500);
  const lines = CROWD_LINES[c.who] || CROWD_LINES.maid;
  let k = Math.floor(Math.random() * lines.length);
  if (lines.length > 1 && k === crowdLast[c.who]) k = (k + 1) % lines.length;
  crowdLast[c.who] = k;
  W.emote(id, c.who === 'guard' ? '!' : '♪');
  W.say(id, `${plain(lines[k].en)}\n${fmt(lines[k].zh)}`, 3600);
  sayEn(lines[k].en, CROWD_VOICE[c.who] || 'lady');
}
// 每到一个节点（含读档）：清掉上一段戏摆的人，常驻的人回位，摆好这段戏的人，标出要找的人
// the people a beat puts on stage. A beat marked keepCast goes on with the scene the beat before it left (the same people,
// where they stood, the hidden ones still hidden) and only adds its own setup. When that stage is gone (the game was reloaded
// there, or the heroine went to another map and came back), the nearest earlier beat's cast on this map is set up first.
function beatCast(b, fresh) {
  const own = b.setup || [];
  if (!b.keepCast || !fresh) return own;
  const list = beatsOf();
  for (let j = list.indexOf(b) - 1; j >= 0; j--) {
    const p = list[j];
    if (p.map && p.map !== S.bmap) break;
    if (p.setup && !p.keepCast) return [...p.setup, ...own];
  }
  return own;
}
function applyBeat() {
  if (!W || !S.made) return;
  const b = curBeat(), here = S.map === S.bmap;
  const keep = here && !!b.keepCast && staged.size > 0;
  const cast = here ? beatCast(b, !keep) : [];
  const again = new Set(cast.filter(st => !st.hide).map(st => st.npc)); // people the new beat places again stay up: no pop between beats
  const res = residentsFor(S.map), party = activeParty();
  if (!keep) for (const id of [...staged]) {
    staged.delete(id);
    if (id in res || party.includes(id) || again.has(id)) continue;
    W.remove(id); spawned.delete(id); hidden.delete(id);
  }
  spawnResidents(false);
  for (const st of cast) npcCmd(st);
  spawnParty(false);
  for (const id of spawned) W.mark(id, null);
  if (here && b.npc && W.has(b.npc) && !hidden.has(b.npc)) W.mark(b.npc, '!');
  spawnGhosts();
  refreshHud();
}
function npcCmd(st) {
  const id = st.npc;
  if (st.hide) { if (W.has(id)) { W.show(id, false); W.mark(id, null); } hidden.add(id); return; }
  const cur = W.has(id) && !hidden.has(id) ? W.pos(id) : null;
  const xz = st.at != null ? spotXZ(S.map, st.at) : cur ? [cur.x, cur.z] : null;
  if (!xz) { console.warn('[剧本] 摆人缺位置', st); return; }
  spawnCast(id, { x: xz[0], z: xz[1], face: st.face ?? 0, mark: null, ...(st.col ? { col: st.col } : {}), ...(st.mods ? { mods: [(castOf(id) || {}).mods, st.mods].filter(Boolean).join(',') } : {}), ...(st.name ? { name: st.name } : {}) });
  hidden.delete(id);
  staged.add(id);
}
function meet(id, quiet) {
  const base = String(id).split('#')[0];
  const c = CAST[base];
  if (!c || c.extra || S.met.includes(base)) return;
  S.met.push(base);
  if (hud) hud.querySelector('[data-k="ppl"]').classList.add('dot');
  if (!quiet && !AUTO.on) toast(`人物谱：结识「${c.n}」`);
}
function onGround(x, z) {
  if (busy || !S.made || !hud) return;
  W.tapFx(x, z);
  W.go('me', x, z);
}
async function onEnt(id) {
  if (busy || !S.made || !hud || id === 'me') return;
  if (id.startsWith('pr_')) { const p = room.peers.find(q => `pr_${q.peer}` === id); toast(`${p && p.presence ? String(p.presence.n || '').slice(0, 8) : '队友'} · 你的队友`); return; }
  const p = W.pos(id);
  if (!p) return;
  if (id.startsWith('_cw')) { crowdTalk(id); return; }
  const ghost = id.startsWith('_gh');
  const ok = await W.go('me', p.x, p.z, ghost ? 1.0 : 1.25);
  if (!ok || busy) return;
  const m = W.pos('me');
  W.face('me', p.x, p.z);
  if (!ghost) W.face(id, m.x, m.z);
  if (ghost) ghostFight(id);
  else talk(id);
}
// 说话时同伴站到身侧，别和对面的人叠在一起
function partyAside(npcId) {
  const party = activeParty().filter(id => W.has(id) && !hidden.has(id) && id !== npcId);
  if (!party.length) return;
  const p = W.pos(npcId), m = W.pos('me');
  if (!p || !m) return;
  let dx = p.x - m.x, dz = p.z - m.z;
  const len = Math.hypot(dx, dz) || 1;
  dx /= len; dz /= len;
  const c = [[m.x - dz * 1.15 - dx * 0.45, m.z + dx * 1.15 - dz * 0.45], [m.x + dz * 1.15 - dx * 0.45, m.z - dx * 1.15 - dz * 0.45]];
  c.sort((a, b) => b[1] - a[1]);
  party.slice(0, 2).forEach((id, i) => W.go(id, c[i][0], c[i][1], 0.05, 3.9));
}
const ghostTaught = () => S.done.includes('ch1') || CHAPTER_ORDER.indexOf(S.ch) > 1 || (S.ch === 'ch1' && beatsOf().findIndex(b => b.id === S.beat) > beatsOf().findIndex(b => b.id === 'ghost'));
async function talk(id) {
  const b = curBeat();
  if (b.npc === id && S.map === S.bmap) return runBeat();
  busy = true;
  partyAside(id);
  try {
    const p = W.pos(id), m = W.pos('me');
    if (p && m) lookPair(m, p);
    if (id === 'fu') await shop();
    else if (id === 'ai' && ghostTaught()) await dailyOffer();
    else {
      const lines = idleFor(id);
      if (lines) { const l = pickOne(lines); await say({ s: id, e: l.e || 'calm', zh: l.zh, en: l.en }); }
      else await narrate(`${nameOf(id)}朝你点了点头。`);
    }
  } finally { closeDlg(); W.look(null); busy = false; }
}
function zoneXZR(z) {
  if (!Array.isArray(z)) return null;
  if (typeof z[0] === 'string') { const p = spotXZ(S.bmap, z[0]); return p ? [p[0], p[1], z[1] || 2] : null; }
  return z;
}
// 每 0.2 秒：走进触发区、同伴跟随、联机同步位置
setInterval(() => {
  if (!W || !S.made || !hud || W.mode !== 'world') return;
  const me = W.pos('me');
  if (!me) return;
  if (!busy && chaptersReady) {
    const b = curBeat();
    if (b.zone && S.map === S.bmap) { const z = zoneXZR(b.zone); if (z && Math.hypot(me.x - z[0], me.z - z[1]) < z[2]) runBeat(); }
  }
  if (!busy) activeParty().forEach((id, i) => {
    if (!W.has(id) || hidden.has(id)) return;
    const t = W.pos(id);
    if (t && Math.hypot(t.x - me.x, t.z - me.z) > 2.2 + i * 0.5) W.go(id, me.x, me.z, 1.3 + i * 0.5, 3.9);
  });
  if (room.r && (Math.abs(me.x - room.px) > 0.2 || Math.abs(me.z - room.pz) > 0.2 || room.pm !== S.map)) {
    room.px = me.x; room.pz = me.z; room.pm = S.map;
    room.r.presence({ x: +me.x.toFixed(2), z: +me.z.toFixed(2), m: S.map });
  }
}, 200);

// ---------- 主线 ----------
async function runBeat() {
  if (busy || !W) return;
  const b = curBeat();
  if (!b || b.free) return;
  busy = true;
  W.stop('me');
  scriptMoved.clear(); lastShot = null;
  alog('-- 节点', S.ch, b.id);
  if (b.npc && W.pos(b.npc) && S.map === S.bmap) { const p = W.pos(b.npc), m = W.pos('me'); lookPair(m, p); W.mark(b.npc, null); partyAside(b.npc); }
  let halted = false, stopped = false;
  ended = false;
  try {
    await play(b.run);
  } catch (e) {
    if (e === HALT) halted = true;
    else if (e === STOP) stopped = true;
    else { console.error('[剧本] 出错，跳过这一段', S.ch, b.id, e); alog('!! 出错', S.ch, b.id, String(e && e.message)); if (!AUTO.on) toast('这段剧情出了点岔子，先跳过'); }
  } finally {
    closeDlg();
    scriptLook = false; // a scripted shot belongs to its beat: the next scene frames its speakers again
    crowdAway(null); // and the passers-by it sent out of the scene come back
    lastShot = null; scriptMoved.clear();
    W.look(null);
    setBgmMood(baseMood());
    busy = false;
  }
  if (!halted && !stopped && curBeat() === b) { if (ended) setBeat('free'); else advance(); }
  save();
  applyBeat();
  if (pendingNext) {
    const n = pendingNext;
    pendingNext = null;
    if (n.restart) await restartChapter(n.restart);
    else await startChapter(n);
    return;
  }
  const nb = curBeat();
  if (!halted && nb !== b && nb.auto && !nb.free) runBeat();
}
const TEXT_KEYS = ['en', 'zh', 'nar', 'ask', 'reply', 'choice', 'text', 'src', 'arrange', 'compare', 'tip', 'title', 'sub'];
const skipByTier = st => TEXT_KEYS.some(k => isTiered(st[k]) && T(st[k]) == null);
async function play(steps) {
  for (const st of steps || []) {
    if (!st || typeof st !== 'object' || skipByTier(st)) continue;
    await step(st);
  }
}
async function step(st) {
  if ('if' in st) return play(cond(st.if) ? st.then : st.else);
  if (st.s || st.me) return say(st);
  if (st.nar) return narrate(T(st.nar));
  if (st.title) return titleCard(T(st.title), T(st.sub));
  if (st.cg) return cgStep(st);
  if (st.teach) return teach(st);
  if (st.ask) return askStory(st);
  if (st.reply) return replyChoice(st);
  if (st.choice) return choiceStep(st);
  if (st.letter) return showLetter(st);
  if (st.listen) return listen(st);
  if (st.compare) return compareStep(st);
  if (st.arrange) return arrangeStep(st);
  if (st.selfReport) return selfReport(st);
  if (st.placement) return placementStep(st);
  if (st.edict) return edictStep(st);
  if (st.exam) return examStep(st.exam);
  if (st.battle) return storyBattle(st.battle, st);
  if (st.give) return give(st.give);
  if ('rank' in st) return promote(st.rank);
  if (st.set) { Object.assign(S.flags, st.set); alog('set', JSON.stringify(st.set)); return; }
  if (st.add) { for (const [k, n] of Object.entries(st.add)) S.flags[k] = (Number(S.flags[k]) || 0) + n; return; }
  if (st.aff) return affStep(st.aff);
  if (st.join) return join(st.join);
  if (st.leave) return leave(st.leave);
  if (st.map) { if ('night' in st) S.night = !!st.night; await travel(st.map, st.at ?? null, st.face ?? null); scriptMoved.clear(); lastShot = null; setBgmMood(baseMood()); return; } // a new place: a new stage
  if ('night' in st) { S.night = !!st.night; closeDlg(); setBgmMood(baseMood()); await W.setNight(S.night, AUTO.on); spawnGhosts(); spawnCrowd(); return; }
  if (st.unlock) return unlockMap(st.unlock);
  if (st.meet) { const big = needIntro(st.meet); if (big) await meetCard(st.meet); return meet(st.meet, big); }
  if (st.scene) { const fn = W.sceneState || W.setSceneState || W.setState; for (const [k, v] of Object.entries(st.scene)) if (fn) fn.call(W, k, v); return; }
  if (st.npc) { scriptMoved.add(st.npc); return npcCmd(st); }
  // walk: bg = start the walk and go straight on to the next step (two people walking in together)
  if (st.walk) { closeDlg(); scriptMoved.add(st.walk); const p = spotXZ(S.map, st.to); if (p && W.has(st.walk)) { const w = walkTo(st.walk, p, 0, st.speed); if (st.bg) return; await w; if (st.greet) greetUp(st.walk); } return; }
  // turn: someone turns to look at a spot; sneak: the hide-and-peek stance (side 1 = out to her right, -1 left, 0 stands up)
  if (st.turn) { const p = spotXZ(S.map, st.to); if (p && W.has(st.turn)) W.face(st.turn, p[0], p[1]); return; }
  if (st.sneak) { if (W.sneak && W.has(st.sneak)) W.sneak(st.sneak, st.side ?? 1); return; }
  // under a scripted shot the companions walk over with her (or appear with her) and take their places at her side
  if (st.go) { closeDlg(); const p = spotXZ(S.map, st.go); if (p) { partyClear(lastShot, p); await walkTo('me', p); } return; }
  if (st.tp) { const p = spotXZ(S.map, st.tp); if (p) { W.place('me', p[0], p[1], st.face); partyClear(lastShot, p, true); } return; }
  if ('look' in st) {
    const p = st.look == null ? null : spotXZ(S.map, st.look);
    scriptLook = !!p; talkCam = false;
    const o = st.el != null || st.az != null || st.k != null ? { el: st.el, az: st.az, k: st.k } : null; // a scripted cutscene framing
    W.look(p ? p[0] : null, p ? p[1] : null, true, o);
    // the shot as the camera will hold it: the scripted azimuth, or the current orbit turned by the automatic framing's angle
    const sh = p && W.shotNow ? W.shotNow() : null, cn = p && W.camNow ? W.camNow() : null;
    const az = o && o.az != null ? o.az : (cn ? cn.want.az : 0) + (sh && sh.shot ? sh.shot.daz || 0 : 0);
    const el = o && o.el != null ? o.el : sh && sh.shot ? sh.shot.el : 0.5;
    crowdAway(p, p ? { az, el, k: (o && o.k) || 1 } : null);
    lastShot = p ? { p, az, el, k: (o && o.k) || 1 } : null;
    partyClear(lastShot);
    return;
  }
  if (st.emote) { if (W.emote) W.emote(st.emote, st.icon); else W.say(st.emote, st.icon, 1300); if (!AUTO.on) await sleep(450); return; }
  if (st.wait) { closeDlg(); if (!AUTO.on) await sleep(Math.min(5000, st.wait)); return; }
  if (st.sfx) { if (!AUTO.on) sfx(st.sfx); return; }
  if (st.mood) { setBgmMood(st.mood); return; }
  if (st.tip) { toast(fmt(T(st.tip))); return; }
  if (st.stop) { W.stop('me'); return; }
  if (st.share) return shareStep(st.share);
  if (st.end) return chapterEnd();
  if (st.ending) return playEnding(st.ending);
  console.warn('[剧本] 不认识的步骤', st);
}
// `greet` on a walk step: the walker came over to speak to the heroine, so the two end the walk face to face
// (also under a scripted camera, where the talk camera does not turn them)
function greetUp(id) {
  const a = W.pos('me'), b = W.pos(id);
  if (!a || !b || Math.hypot(a.x - b.x, a.z - b.z) > 3.5) return;
  W.faceTalk('me', b.x, b.z); W.faceTalk(id, a.x, a.z);
}
async function walkTo(id, p, near = 0, speed) {
  if (AUTO.on) { W.place(id, p[0], p[1]); return; }
  const q0 = W.pos(id), dist = q0 ? Math.hypot(q0.x - p[0], q0.z - p[1]) : 0;
  const ok = await Promise.race([W.go(id, p[0], p[1], near, speed), sleep(1500 + dist * 600 * (speed ? 2.6 / speed : 1)).then(() => false)]);
  if (!ok) { const q = W.pos(id); if (!q || Math.hypot(q.x - p[0], q.z - p[1]) > 0.6 + near) W.place(id, p[0], p[1]); }
}
function join(id) {
  if (!S.party.includes(id)) S.party.push(id);
  S.away = S.away.filter(x => x !== id);
  const p = W.pos('me');
  if (!W.has(id) && p) spawnCast(id, { x: p.x - 1, z: p.z + 0.5 });
  W.show(id, true);
  hidden.delete(id); staged.delete(id);
  W.mark(id, null);
  meet(id, true);
  if (!AUTO.on) toast(id === 'tang' ? `${nameOf(id)}与你结为姐妹，从此一同进退` : `${nameOf(id)}与你同行`);
}
function leave(id) {
  if (!S.away.includes(id)) S.away.push(id);
  if (W.has(id)) { W.show(id, false); hidden.add(id); }
  staged.delete(id);
}
function affStep(o) {
  for (const [id, n] of Object.entries(o)) {
    const v0 = S.aff[id] || 0, v = Math.max(-3, Math.min(6, v0 + n));
    S.aff[id] = v;
    meet(id, true);
    if (v !== v0 && !AUTO.on) toast(`${nameOf(id)} 好感${v > v0 ? '↑' : '↓'}`);
  }
  alog('aff', JSON.stringify(o));
}
function give(g) {
  const parts = [];
  if (g.exp) { parts.push(`经验 +${g.exp}`); gainExp(g.exp); }
  if (g.silver) { S.silver += g.silver; parts.push(`银两 +${g.silver}`); }
  for (const [k, n] of Object.entries(g.items || {})) { if (!GOODS[k]) continue; S.bag[k] = (S.bag[k] || 0) + n; parts.push(`${GOODS[k].n} ×${n}`); }
  if (!AUTO.on) { sfx('reward'); toast(`获得：${parts.join('，')}`); }
  refreshHud();
  save();
}
function gainExp(n) {
  S.exp += n;
  let up = 0;
  while (S.exp >= expNeed(S.lvl)) { S.exp -= expNeed(S.lvl); S.lvl += 1; up += 1; }
  if (up && !AUTO.on) {
    sfx('unlock');
    const sk = SKILL_ORDER.find(k => SKILLS[k].lv === S.lvl);
    toast(`升到 ${S.lvl} 级！${sk ? `学会新招「${SKILLS[sk].n}」` : '体面、才气都涨了'}`, 'gold');
  }
  refreshHud();
}

// ---------- 对话框 ----------
let dlg = null;
function dlgBox(cls = '') {
  if (cls === 'wide' && skipOn) setSkip(false); // skipping stops at every question, choice and lesson
  if (!dlg || !dlg.isConnected) { dlg = h('div', { class: 'k-dlg', role: 'dialog' }); app.append(dlg); }
  dlg.className = `k-dlg ${cls}`;
  dlg.innerHTML = '';
  for (const k of Object.keys(dlg.dataset)) delete dlg.dataset[k];
  return dlg;
}
// Talk camera: while lines are spoken the camera eases into its close framing (lower angle, nearer, soft background)
// on the speaker and the heroine, and lets go when the dialogue box closes. A script `look` step takes precedence.
let talkCam = false, scriptLook = false;
// The two-shot of the heroine and someone she talks with: the middle of the pair, nearer on an upright phone, widened
// when they stand far apart so neither is cut by the edge of the screen (hw: the half-width the shot shows at k = 1,
// about 1.4 on an upright phone; at most 3.5 either side of the middle). Returns the widening.
function lookPair(a, b) {
  const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, hw = W.talkHW ? W.talkHW() : 2.2;
  let need = Math.hypot(b.x - a.x, b.z - a.z) / 2 + 0.5;
  // companions standing close by stay in the picture as well, up to the width of the old, farther two-shot (2.25 either
  // side on an upright phone): later lines of a scene frame other pairs, and they were placed for the first one
  for (const id of activeParty()) {
    const q = W.has(id) && !hidden.has(id) ? W.pos(id) : null, r = q ? Math.hypot(q.x - mx, q.z - mz) : 9;
    if (r < 3) need = Math.max(need, Math.min(2.25, r + 0.45));
  }
  const k = Math.min(3.5 / hw, need / hw);
  W.look(mx, mz, true, k > 1.02 ? { k, near: true } : { near: true });
  return k;
}
function frameTalk(st) {
  if (AUTO.on || scriptLook || !W || W.mode !== 'world') return;
  const a = W.pos('me');
  if (!a) return;
  const b = !st.me && st.s && W.has(st.s) && !hidden.has(st.s) ? W.pos(st.s) : null;
  let x = a.x, z = a.z, d = 0;
  if (b) {
    d = Math.hypot(b.x - a.x, b.z - a.z);
    if (d > 6) { W.look(b.x, b.z, true, { solo: true, near: true }); talkCam = true; return; } // calling from across the yard: the shot goes over to the speaker
    x = (a.x + b.x) / 2; z = (a.z + b.z) / 2;
  }
  const k = lookPair(a, b || a);
  // a close conversation: the two turn to each other, opened a little toward the camera (set by the look above)
  if (b && d < 3) { W.faceTalk('me', b.x, b.z); W.faceTalk(st.s, a.x, a.z); }
  // the first line of a scene: once the angle is chosen, her companions take places inside it (not cut by the edge, not
  // in front of anyone), as they do for a scripted shot; later lines leave them be
  if (!talkCam && busy && W.shotNow && W.camNow) {
    const sn = W.shotNow(), cn = W.camNow();
    if (sn && sn.shot && cn) partyClear({ p: [x, z], az: cn.want.az + sn.shot.daz, el: sn.shot.el, k: Math.max(1, sn.shot.far ? sn.shot.k || 1 : k), near: !sn.shot.far });
  }
  talkCam = true;
}
// the speaker's 3D face follows the line's feeling while it is up; the last speaker's mood is cleared when someone else speaks or the box closes
let moodId = null;
function setMood(id, e) {
  if (!W || !W.mood) return;
  if (moodId && moodId !== id && W.has(moodId)) W.mood(moodId, null);
  moodId = id && W.has(id) ? id : null;
  if (moodId) W.mood(moodId, e || null);
}
// the others in a close conversation listen: a tilt, a nod now and then, and a small answering face to a happy, angry or sad line
const REACT = { happy: 'warm', angry: 'worried', sad: 'worried' };
let lastNpc = null, prevWho = null, listenIds = [];
function setListen(who, e) {
  if (!W || !W.listen) return;
  let ids = [];
  if (who && W.has(who)) {
    const a = W.pos(who);
    ids = [...new Set([who === 'me' ? lastNpc : 'me', prevWho])].filter(id => {
      if (!id || id === who || !W.has(id)) return false;
      const b = W.pos(id);
      return a && b && Math.hypot(a.x - b.x, a.z - b.z) < 4;
    });
  }
  for (const id of listenIds) if (!ids.includes(id) && W.has(id)) W.listen(id, null);
  listenIds = ids;
  for (const id of ids) W.listen(id, who, REACT[e]);
}
function closeDlg() { setMood(null); setListen(null); prevWho = null; lastPor = ''; if (dlg) { dlg.remove(); dlg = null; } if (talkCam) { talkCam = false; if (!scriptLook && W) W.look(null); } }
function waitTap(el, delay = 220, readMs = 0) {
  if (AUTO.on) return sleep(AUTO.ms);
  return new Promise(res => {
    let timer = 0, over = false;
    const go = e => { if (e && e.target && e.target.closest && e.target.closest('.k-gl, .k-say, .k-tools')) return; done(); };
    const key = e => { if (histOpen || document.querySelector('.modal-wrap')) return; if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); done(); } };
    const done = () => {
      if (over) return;
      over = true; clearTimeout(timer);
      if (autoCtl && autoCtl.el === el) autoCtl = null;
      el.removeEventListener('click', go); removeEventListener('keydown', key); sfx('page'); res();
    };
    // Auto play (story lines only): once the line is fully shown and any reading aloud has finished, wait a reading pause, then turn the page.
    // The pause starts over while the story log is open; a voiced line gets a short pause after the voice stops.
    const arm = () => {
      clearTimeout(timer);
      if (!readMs || !S.set.autoAdv || over) return;
      let at = 0, spoke = false;
      const tick = () => {
        if (over || !el.isConnected) return;
        if (histOpen || document.querySelector('.modal-wrap') || el.classList.contains('typing') || isSpeaking()) { if (isSpeaking()) spoke = true; at = 0; timer = setTimeout(tick, 250); return; }
        const now = performance.now();
        if (!at) at = now + (spoke ? 900 : readMs);
        if (now >= at) { done(); return; }
        timer = setTimeout(tick, Math.min(250, at - now));
      };
      timer = setTimeout(tick, 350);
    };
    if (readMs) { autoCtl = { el, arm, stop: () => clearTimeout(timer), pass: done }; arm(); }
    setTimeout(() => { el.addEventListener('click', go); addEventListener('keydown', key); }, delay);
  });
}
// ---------- Story log and auto play ----------
// The last 120 spoken or narrated lines; the log panel lists them with a replay button on each English line
const HIST = [];
let histOpen = false, autoCtl = null, skipOn = false;
// Lines already read in any playthrough, as small hashes kept apart from the save: a new game or a chapter replay
// can then skip them with the skip button, which stops at the first unread line, question or choice
let READ = null, readT = 0;
const readSet = () => { if (!READ) { try { READ = new Set(JSON.parse(localStorage.getItem(KEY_READ) || '[]')); } catch (e) { READ = new Set(); } } return READ; };
const lineKey = (...parts) => { let x = 2166136261; const t = parts.map(v => v || '').join('|'); for (let i = 0; i < t.length; i++) { x ^= t.charCodeAt(i); x = Math.imul(x, 16777619); } return (x >>> 0).toString(36); };
function markRead(k) {
  const R = readSet();
  if (R.has(k)) return true;
  R.add(k);
  if (R.size > 9000) { const it = R.values(); for (let i = 0; i < 1000; i++) R.delete(it.next().value); }
  clearTimeout(readT);
  readT = setTimeout(() => { try { localStorage.setItem(KEY_READ, JSON.stringify([...R])); } catch (e) { /* not kept: skipping just stops earlier */ } }, 1200);
  return false;
}
function setSkip(on) {
  skipOn = !!on;
  for (const b of document.querySelectorAll('.k-skip')) { b.classList.toggle('on', skipOn); b.setAttribute('aria-pressed', String(skipOn)); }
}
const histPush = o => { HIST.push(o); if (HIST.length > 120) HIST.shift(); };
// reading pause for auto play: about 9 Chinese characters or 5 English words a second, 1.6 s to 7 s
const readMsOf = (en, zh) => Math.max(1600, Math.min(7000, 900 + [...plain(zh || '')].length * 110 + plain(en || '').split(/\s+/).filter(Boolean).length * 190));
function dlgTools(box) {
  const auto = h('button', { class: `k-tool k-auto${S.set.autoAdv ? ' on' : ''}`, type: 'button', 'aria-pressed': String(!!S.set.autoAdv), title: '自动播放剧情', 'aria-label': '自动播放剧情',
    onclick: e => {
      e.stopPropagation();
      S.set.autoAdv = !S.set.autoAdv;
      auto.classList.toggle('on', S.set.autoAdv);
      auto.setAttribute('aria-pressed', String(S.set.autoAdv));
      sfx('tap');
      save();
      if (autoCtl) { if (S.set.autoAdv) autoCtl.arm(); else autoCtl.stop(); }
    } }, h('span', {}, '自动'), h('i', { 'aria-hidden': 'true' }));
  const skip = h('button', { class: `k-tool k-skip${skipOn ? ' on' : ''}`, type: 'button', 'aria-pressed': String(skipOn), title: '快进已读剧情', 'aria-label': '快进已读剧情',
    onclick: e => { e.stopPropagation(); setSkip(!skipOn); sfx('tap'); if (skipOn && autoCtl) autoCtl.pass(); },
    html: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 3.5l5.5 4.5-5.5 4.5zM8.5 3.5l5.5 4.5-5.5 4.5z" fill="currentColor"/></svg><span>快进</span>' });
  box.append(h('div', { class: 'k-tools' },
    h('button', { class: 'k-tool', type: 'button', title: '剧情回顾', 'aria-label': '剧情回顾', onclick: e => { e.stopPropagation(); showHist(); }, html: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 4.5h9M3.5 8h9M3.5 11.5h6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg><span>回顾</span>' }),
    auto, skip));
}
function showHist() {
  if (histOpen) return;
  histOpen = true;
  sfx('page');
  const rows = HIST.map(r => h('div', { class: `k-hrow${r.n ? '' : ' nar'}${r.me ? ' me' : ''}` },
    r.n ? h('div', { class: 'k-hname' }, r.n) : null,
    r.en ? h('div', { class: 'k-hen' }, plain(r.en), speakBtn(r.en, r.voice)) : null,
    r.zh ? h('div', { class: 'k-hzh' }, fmt(r.zh)) : null));
  const list = h('div', { class: 'k-hist' }, rows.length ? rows : h('p', { class: 'k-hint' }, '还没有剧情。'));
  modal({ title: '剧情回顾', body: list, cls: 'k-histm', actions: [{ label: '回到剧情', kind: 'primary' }], onClose: () => { histOpen = false; if (autoCtl) autoCtl.arm(); } });
  requestAnimationFrame(() => { list.scrollTop = list.scrollHeight; });
}
// 逐字显现：中文一字一字、英文一词一词地出来，标点处稍停。
// 第一下点击（或空格、回车）先把整句显完，第二下才翻页；朗读键和生词随时能点
let twSeq = 0;
function typewrite(box) {
  if (reduceMotion() || AUTO.on) return;
  const id = String(++twSeq);
  let t = 0;
  const unit = (el, words, part) => {
    el.classList.add('tw');
    el.style.animationDelay = `${t}ms`;
    t += words ? 70 : 30;
    if (/[，、；：,;:]$/.test(part)) t += 90;
    else if (/[。！？…!?.]$/.test(part)) t += 160;
  };
  const walk = (node, words) => {
    for (const n of [...node.childNodes]) {
      if (n.nodeType === 3) {
        const frag = document.createDocumentFragment();
        for (const part of words ? n.data.split(/(\s+)/) : [...n.data]) {
          if (!part) continue;
          if (/^\s+$/.test(part)) { frag.append(part); continue; }
          const sp = document.createElement('span');
          sp.textContent = part;
          unit(sp, words, part);
          frag.append(sp);
        }
        n.replaceWith(frag);
      } else if (n.nodeType === 1 && !n.classList.contains('k-say')) {
        if (n.tagName === 'BUTTON') unit(n, words, n.textContent);
        else walk(n, words);
      }
    }
  };
  for (const el of box.querySelectorAll('.k-en, .k-zh')) { walk(el, el.classList.contains('k-en')); t += 120; }
  box.dataset.tw = id;
  box.classList.add('typing');
  const live = () => box.isConnected && box.dataset.tw === id && box.classList.contains('typing');
  const off = () => { box.removeEventListener('click', tap, true); removeEventListener('keydown', key, true); clearTimeout(timer); };
  const end = () => { const was = live(); off(); if (was) { box.classList.remove('typing'); box.classList.add('tw-done'); } };
  const tap = e => { if (!live()) return off(); if (e.target.closest && e.target.closest('.k-say, .k-gl, .k-tools')) return; e.stopImmediatePropagation(); end(); };
  const key = e => { if (!live()) return off(); if (histOpen || document.querySelector('.modal-wrap') || (e.key !== ' ' && e.key !== 'Enter')) return; e.preventDefault(); e.stopImmediatePropagation(); end(); };
  box.addEventListener('click', tap, true);
  addEventListener('keydown', key, true);
  const timer = setTimeout(end, t + 200);
}
const speakBtn = (text, who) => h('button', { class: 'k-say', type: 'button', 'aria-label': '朗读', onclick: e => { e.stopPropagation(); speak(plain(text), who); } }, '🔊');
let lastPor = ''; // 同一人连着说话时立绘不再滑入
const porEl = (art, e) => {
  if (!art) { lastPor = ''; return null; }
  const img = hasPor(art, S.rank), same = img && lastPor === art;
  lastPor = art;
  if (img) warmPor(art, S.rank);
  const el = h('div', { class: `k-por${img ? ' img' : ''}${same ? ' same' : ''}`, html: portrait(art, e || 'calm', { rank: S.rank }) });
  if (img) queueMicrotask(() => livePor(el.querySelector('.pimg'))); // 活立绘：呼吸、眨眼、说话张嘴
  return el;
};
// 人物登场：重要人物第一次露面时亮一张登场卡（身份、名字、英文称呼、一句话介绍、立绘），约 3 秒或点一下就过
const needIntro = id => { const b = String(id).split('#')[0], c = CAST[b]; return !!c && !c.extra && !c.minor && !S.met.includes(b) && !AUTO.on; };
async function meetCard(id) {
  const c = CAST[String(id).split('#')[0]];
  if (!c) return;
  closeDlg();
  const p = porInfo(c.art, c.rank);
  const el = h('div', { class: `k-intro${p ? ' has-por' : ''}`, 'aria-live': 'polite' },
    h('div', { class: 'k-intro-band', 'aria-hidden': 'true' }),
    h('div', { class: 'k-intro-art', 'aria-hidden': 'true', html: p ? `<img src="${p.src}" alt="" decoding="async">` : portrait(c.art, 'calm', { svg: true, rank: c.rank }) }),
    h('div', { class: 'k-intro-tx' },
      c.title ? h('div', { class: 'k-intro-title' }, c.title) : null,
      h('div', { class: 'k-intro-name' }, c.n),
      c.en ? h('div', { class: 'k-intro-en' }, c.en) : null,
      c.bio ? h('div', { class: 'k-intro-bio' }, c.bio) : null));
  app.append(el);
  sfx('whoosh');
  await Promise.race([sleep(3200), waitTap(el, 450)]);
  el.classList.add('out');
  await sleep(340);
  el.remove();
}
function say(st) {
  if (!st.me && needIntro(st.s) && (T(st.en) || T(st.zh))) {
    const seenCard = markRead(lineKey('meet', String(st.s).split('#')[0]));
    if (!(skipOn && seenCard)) return meetCard(st.s).then(() => sayLine(st));
  }
  return sayLine(st);
}
function sayLine(st) {
  const who = st.me ? 'me' : st.s;
  const c = st.me ? { n: meName(), art: 'me', voice: 'me' } : (castOf(who) || { n: who });
  if (!st.me) meet(who, true);
  const en = T(st.en), zh = T(st.zh);
  if (!en && !zh) return Promise.resolve();
  alog(`${c.n}：${plain(en || '')} ${fmt(zh || '')}`.slice(0, 90));
  const old = markRead(lineKey(String(who).split('#')[0], en, zh));
  if (skipOn && !old) setSkip(false); // first unread line: stop skipping here
  const fast = skipOn && !AUTO.on;
  if (!fast) frameTalk(st);
  if (!fast && !AUTO.on && W && W.talk) W.talk(who, Math.max(700, Math.min(3400, plain(en || zh || '').length * (en ? 42 : 150))));
  setMood(fast || AUTO.on ? null : who, st.e);
  setListen(fast || AUTO.on ? null : who, st.e);
  if (!st.me) lastNpc = who;
  prevWho = who;
  const box = dlgBox(c.art ? '' : 'noart');
  if ([...c.n].length >= 6) box.classList.add('longname'); // phones lift the tool buttons clear of a long name plate
  const pe = porEl(c.art, st.e);
  if (pe) box.append(pe); // append(null) would print the word "null" for a speaker with no portrait
  box.append(
    h('div', { class: 'k-box' },
      h('div', { class: 'k-name' }, c.n),
      en ? h('div', { class: 'k-en' }, rich(en), speakBtn(en, c.voice || 'me')) : null,
      zh ? h('div', { class: en ? 'k-zh' : 'k-zh solo' }, fmt(zh)) : null,
      h('div', { class: 'k-next', 'aria-hidden': 'true' }, '▼')));
  dlgTools(box);
  histPush({ n: c.n, en, zh, voice: c.voice || 'me', me: !!st.me });
  if (fast) return sleep(120);
  typewrite(box);
  if (en) sayEn(en, c.voice || 'me');
  return waitTap(box, 220, readMsOf(en, zh));
}
function narrate(text) {
  if (!text) return Promise.resolve();
  const box = dlgBox('nar');
  box.append(h('div', { class: 'k-box' }, h('div', { class: 'k-zh solo' }, fmt(text)), h('div', { class: 'k-next' }, '▼')));
  dlgTools(box);
  histPush({ n: '', zh: text });
  if (!markRead(lineKey('nar', text)) && skipOn) setSkip(false);
  if (skipOn && !AUTO.on) return sleep(120);
  typewrite(box);
  return waitTap(box, 220, readMsOf('', text));
}
async function titleCard(a, b) {
  closeDlg();
  if (AUTO.on) return;
  const art = /^(序章|第.章|终章)/.test(String(a)) && CG['ch_' + S.ch]; // 章节开场：封面插画慢慢推近
  // On tall phone screens the cover sits as a full-width band over a blurred copy of itself, so nobody in it gets cropped away.
  const el = h('div', { class: `k-chapter${art ? ' has-art' : ''}` }, art ? [h('img', { class: 'k-chbg', src: art.src, alt: '', decoding: 'async', 'aria-hidden': 'true' }), h('img', { class: 'k-chart', src: art.src, alt: '', decoding: 'async' })] : null, h('div', { class: 'k-ch-a' }, fmt(a)), b ? h('div', { class: 'k-ch-b' }, fmt(b)) : null);
  app.append(el);
  sfx('gong');
  await Promise.race([sleep(skipOn ? 1000 : art ? 3600 : 2600), waitTap(el, 600)]);
  el.classList.add('out');
  await sleep(400);
  el.remove();
}
// One illustration per chapter, at its turning point: the picture eases in full screen between letterbox bars,
// a caption plate names the moment, a tap (or a few seconds) moves on. No picture yet: the story just goes on.
const EVENT_CG = [
  { id: 'ev_ch1', ch: '第一章', t: '子夜 · 荷花池', en: 'Midnight at the Lotus Pond' },
  { id: 'ev_ch2', ch: '第二章', t: '送钟风波', en: 'A Clock for the Empress' },
  { id: 'ev_ch3', ch: '第三章', t: '大病初愈', en: 'The Fever Breaks' },
  { id: 'ev_ch4', ch: '第四章', t: '御前辩折', en: 'Before the Throne' },
  { id: 'ev_ch5', ch: '第五章', t: '母女重逢', en: 'Found' },
  { id: 'ev_ch6', ch: '第六章', t: '一封密信', en: 'The Secret Letter' },
  { id: 'ev_fin', ch: '终章', t: '章程落笔', en: 'The Treaty Signed' },
];
async function cgStep(st) {
  const art = CG[st.cg], ev = EVENT_CG.find(e => e.id === st.cg);
  if (!art) return;
  recordCg(st.cg);
  if (AUTO.on) return;
  closeDlg();
  const img = h('img', { class: 'k-evart', src: art.src, alt: ev ? ev.t : '', decoding: 'async' });
  try { await Promise.race([img.decode(), sleep(1500)]); } catch (e) { /* show it anyway */ }
  const el = h('div', { class: 'k-evcg' },
    h('img', { class: 'k-chbg', src: art.src, alt: '', decoding: 'async', 'aria-hidden': 'true' }), img,
    ev ? h('div', { class: 'k-evcap' }, h('span', {}, ev.ch), h('b', {}, ev.t), h('small', {}, ev.en)) : null);
  app.append(el);
  sfx('whoosh');
  await Promise.race([sleep(skipOn ? 1200 : 6500), waitTap(el, 900)]);
  el.classList.add('out');
  await sleep(450);
  el.remove();
}
function teach(st) {
  if (AUTO.on) return Promise.resolve();
  const c = st.by === 'me' ? { n: meName(), art: 'me', voice: 'me' } : castOf(st.by || 'ai') || { n: '', voice: 'ai' }; // by:'me' = 你来教别人
  const rows = T(st.teach) || [];
  const box = dlgBox('wide');
  box.append(
    ...[porEl(c.art, 'calm')].filter(Boolean),
    h('div', { class: 'k-box' },
      h('div', { class: 'k-name' }, `${c.n} · ${fmt(T(st.head)) || '教你几句'}`),
      h('div', { class: 'k-teach' }, rows.map(([en, zh]) => h('button', { class: 'k-trow', type: 'button', onclick: () => { speak(plain(en), c.voice); } }, h('b', {}, plain(en)), h('span', {}, fmt(zh)), h('i', { 'aria-hidden': 'true' }, '🔊')))),
      h('p', { class: 'k-hint' }, '点每一句听读音，跟着念一遍。'),
      h('div', { class: 'k-acts' }, h('button', { class: 'k-btn gold', type: 'button', 'data-go': '1' }, '记住了'))));
  if (S.set.voice) speak(rows.map(([en]) => ({ text: plain(en), who: c.voice })));
  return new Promise(res => box.querySelector('[data-go]').addEventListener('click', () => { sfx('page'); res(); }));
}
// 剧情题：答错先给提示、再讲解；写了 once 的题只答一次，旗标记 1/0，剧情按对错走
function askStory(st) {
  if (AUTO.on) { if (st.once) S.flags[st.once] = 1; return Promise.resolve(); }
  const c = st.by ? (castOf(st.by) || { n: st.by }) : { n: meName(), art: 'me' };
  const opts = T(st.opts), why = T(st.why);
  const ord = order(opts.length);
  const box = dlgBox('wide');
  const whyEl = h('div', { class: 'k-why', hidden: true });
  const acts = h('div', { class: 'k-acts' });
  let first = true, mini = null;
  if (st.letter && lastLetter) { mini = h('div', { class: 'k-letter mini' }, h('div', { class: 'k-paper' }, h('div', { class: 'k-ltext' }, rich(lastLetter)))); app.append(mini); }
  // Answer reactions: the portrait changes face, the asker reacts in the scene, and an English answer is read aloud.
  let por = porEl(c.art || 'me', st.by ? 'calm' : 'worried');
  const mood = m => { if (!por || !por.isConnected) return; const np = porEl(c.art || 'me', m); if (np) { por.replaceWith(np); por = np; } };
  const actor = st.by && W && W.has && W.has(st.by) ? st.by : W && W.has && W.has('me') ? 'me' : null;
  const sayAns = t => { const en = plain(t); if (/[A-Za-z]/.test(en) && !/[\u4e00-\u9fff]/.test(en)) speak(en, 'me'); };
  const strict = st.by && /^(elder|dowager|emperor|queen|consort)$/.test(c.kind || '');
  return new Promise(res => {
    const finish = () => { mini && mini.remove(); res(); };
    const btns = ord.map(k => h('button', { class: 'k-opt', type: 'button', onclick: e => {
      if (box.dataset.done) return;
      const b = e.currentTarget;
      if (k === 0) {
        b.classList.add('ok', 'pop');
        sfx('right');
        mood('happy');
        if (actor && W.emote) W.emote(actor, W.sneaking && W.sneaking(actor) ? '!' : '♪', 1300); // hiding: a silent "got it", not a song
        sayAns(opts[k]);
        box.dataset.done = '1';
        if (st.once) S.flags[st.once] = first ? 1 : 0;
        const okLine = T(st.ok);
        if (okLine) { whyEl.hidden = false; whyEl.textContent = `${c.n}：${fmt(okLine)}`; whyEl.className = 'k-why good'; }
        acts.append(h('button', { class: 'k-btn gold', type: 'button', onclick: finish }, '继续'));
      } else {
        b.classList.add('no');
        sfx('wrong');
        mood(st.by ? (strict ? 'stern' : 'worried') : 'sad');
        if (actor && W.emote) W.emote(actor, '?', 1100);
        whyEl.hidden = false;
        const nudge = st.hint && first && !st.once ? T(st.hint) : null;
        whyEl.textContent = fmt(nudge || why);
        if (mini) mini.classList.add('hinted');
        if (st.once) {
          S.flags[st.once] = 0;
          box.dataset.done = '1';
          btns[ord.indexOf(0)].classList.add('ok');
          setTimeout(() => sayAns(opts[0]), 650); // let them hear the right answer
          acts.append(h('button', { class: 'k-btn gold', type: 'button', onclick: finish }, '继续'));
        } else { first = false; b.disabled = true; }
      }
    } }, plain(opts[k])));
    box.append(
      por,
      h('div', { class: 'k-box' }, h('div', { class: 'k-name' }, c.n), h('div', { class: 'k-zh solo' }, fmt(T(st.ask))), h('div', { class: 'k-opts' }, btns), whyEl, acts));
  });
}
function autoPick(flag, opts) {
  const ok = o => !o.req || cond(o.req);
  const want = AUTO.prefs[flag];
  return opts.find(o => o.k === want && ok(o)) || opts.find(ok) || opts[0];
}
// 回敬：玩家挑一句英文说出口，S.flags[flag] = k，再播 react[k]
async function replyChoice(st) {
  const opts = T(st.opts);
  const flag = st.flag || 'street';
  let k;
  if (AUTO.on) k = autoPick(flag, opts);
  else {
    const box = dlgBox('wide');
    k = await new Promise(res => {
      box.append(
        porEl('me', st.por || 'calm'),
        h('div', { class: 'k-box' }, h('div', { class: 'k-name' }, meName()), h('div', { class: 'k-zh solo' }, fmt(T(st.reply))),
          h('div', { class: 'k-opts col' }, opts.map(o => h('button', { class: 'k-opt en', type: 'button', onclick: () => { sfx('tap'); res(o); } }, h('b', {}, plain(o.en)), h('small', {}, fmt(o.zh)))))));
    });
  }
  S.flags[flag] = k.k;
  alog('回敬', flag, '=', k.k);
  const legacy = k.k === 'best' ? 'smug' : k.k === 'rude' ? 'angry' : 'calm';
  await say({ me: true, e: (st.emo && st.emo[k.k]) || legacy, en: k.en, zh: k.zh });
  await play((st.react || {})[k.k]);
}
// 抉择（中文）：req 不满足的选项锁住，写明原因
async function choiceStep(st) {
  const opts = T(st.opts) || [];
  const can = o => !o.req || cond(o.req);
  if (opts.length && !opts.some(can)) opts[opts.length - 1] = { ...opts[opts.length - 1], req: '' };
  let k;
  if (AUTO.on) k = autoPick(st.flag, opts);
  else {
    const box = dlgBox('wide');
    k = await new Promise(res => {
      box.append(
        porEl('me', st.por || 'calm'),
        h('div', { class: 'k-box' }, h('div', { class: 'k-name' }, meName()), h('div', { class: 'k-zh solo' }, fmt(T(st.choice))),
          h('div', { class: 'k-opts col' }, opts.map(o => {
            const ok = can(o);
            return h('button', { class: `k-opt ch${ok ? '' : ' lock'}`, type: 'button', disabled: !ok, onclick: () => { sfx('tap'); res(o); } },
              h('b', {}, fmt(T(o.zh))), ok ? (o.sub ? h('small', {}, fmt(o.sub)) : null) : h('small', {}, `🔒 ${fmt(o.lock || '条件还不够')}`));
          }))));
    });
  }
  if (st.flag) S.flags[st.flag] = k.k;
  alog('抉择', st.flag, '=', k.k);
  await play((st.react || {})[k.k]);
}
let lastLetter = null;
function showLetter(st) {
  lastLetter = T(st.text);
  closeDlg();
  if (AUTO.on) return Promise.resolve();
  const el = h('div', { class: 'k-letter' },
    h('div', { class: 'k-paper' },
      h('div', { class: 'k-ltitle' }, fmt(T(st.letter))),
      h('div', { class: 'k-ltext' }, rich(lastLetter)),
      h('p', { class: 'k-hint' }, fmt(T(st.hint)) || '点有下划线的词看意思。'),
      h('div', { class: 'k-acts' }, h('button', { class: 'k-btn ghost', type: 'button', onclick: () => speak(plain(lastLetter), 'lady') }, '🔊 读信'), h('button', { class: 'k-btn gold', type: 'button', 'data-go': '1' }, '看完了'))));
  app.append(el);
  sfx('page');
  return new Promise(res => el.querySelector('[data-go]').addEventListener('click', () => { el.remove(); res(); }));
}
function listen(st) {
  const lines = (st.listen || []).map(l => ({ who: l.s || l.who || 'me', en: T(l.en), zh: T(l.zh) })).filter(l => l.en);
  closeDlg();
  if (AUTO.on || !lines.length) return Promise.resolve();
  let played = false;
  const rows = lines.map(l => h('div', { class: 'k-lrow' }, h('b', {}, nameOf(l.who)), h('span', { class: 'k-len' }, rich(l.en)), h('small', { class: 'k-lzh' }, fmt(l.zh))));
  const list = h('div', { class: 'k-llist blur' }, rows);
  const subBtn = h('button', { class: 'k-btn ghost', type: 'button', disabled: true, onclick: () => { list.classList.toggle('blur'); } }, '字幕');
  const zhBtn = h('button', { class: 'k-btn ghost', type: 'button', disabled: true, onclick: () => list.classList.toggle('zh') }, '译文');
  const go = h('button', { class: 'k-btn gold', type: 'button', disabled: true }, '听完了');
  const playAll = () => {
    // only people on stage get a bubble; while the subtitles are still hidden it shows "……" (who is talking), not the words
    lines.forEach((l, i) => setTimeout(() => { if (!W.has || W.has(l.who)) W.say(l.who, list.classList.contains('blur') ? '……' : plain(l.en), 2600); }, i * 2400));
    speak(lines.map(l => ({ text: plain(l.en), who: voiceOf(l.who) })));
    if (!played) { played = true; setTimeout(() => { subBtn.disabled = false; zhBtn.disabled = false; go.disabled = false; }, 1500); }
  };
  const el = h('div', { class: 'k-listen' },
    h('div', { class: 'k-paper' },
      h('div', { class: 'k-ltitle' }, fmt(T(st.head)) || '有人在说话……'),
      h('button', { class: 'k-play', type: 'button', onclick: playAll }, '▶ 听'),
      h('p', { class: 'k-hint' }, canSpeak() ? '先不看字，只用耳朵听。听过一遍后，可以打开字幕。' : '这台设备不能朗读，直接看字幕吧。'),
      list, h('div', { class: 'k-acts' }, subBtn, zhBtn, go)));
  app.append(el);
  if (!canSpeak()) { played = true; subBtn.disabled = zhBtn.disabled = go.disabled = false; list.classList.remove('blur'); }
  return new Promise(res => go.addEventListener('click', () => { el.remove(); res(); }));
}
// 找错译：点出译错的那一段
function compareStep(st) {
  const src = T(st.src), segs = T(st.segs) || [], bad = T(st.bad), why = T(st.why), hint = T(st.hint);
  if (AUTO.on) { if (st.once) S.flags[st.once] = 1; return Promise.resolve(); }
  const box = dlgBox('wide');
  const whyEl = h('div', { class: 'k-why', hidden: true });
  const acts = h('div', { class: 'k-acts' });
  let first = true;
  return new Promise(res => {
    const done = ok => { box.dataset.done = '1'; if (st.once) S.flags[st.once] = ok ? 1 : 0; acts.append(h('button', { class: 'k-btn gold', type: 'button', onclick: () => res() }, '继续')); };
    const btns = segs.map((s, i) => h('button', { class: 'k-seg', type: 'button', onclick: e => {
      if (box.dataset.done) return;
      const b = e.currentTarget;
      whyEl.hidden = false;
      if (i === bad) { b.classList.add('bad'); sfx('right'); whyEl.className = 'k-why good'; whyEl.textContent = fmt(why); done(first); return; }
      b.classList.add('no'); b.disabled = true; sfx('wrong');
      if (st.once || !first) { btns[bad] && btns[bad].classList.add('bad'); whyEl.className = 'k-why'; whyEl.textContent = fmt(why); done(false); }
      else { whyEl.textContent = fmt(hint) || '再对照原文看看：哪一段的意思和英文对不上？'; first = false; }
    } }, fmt(s)));
    box.append(
      porEl('me', 'worried'),
      h('div', { class: 'k-box' }, h('div', { class: 'k-name' }, meName()), h('div', { class: 'k-zh solo' }, fmt(T(st.compare))),
        h('div', { class: 'k-cmp-src' }, rich(src), speakBtn(src, 'ai')),
        h('div', { class: 'k-cmp-lab' }, '译文（点出译错的那一段）'),
        h('div', { class: 'k-segs' }, btns), whyEl, acts));
  });
}
// 连词成句：按顺序点词拼出句子
function arrangeStep(st) {
  const words = T(st.words) || [], extra = T(st.extra) || [], why = T(st.why);
  const sentence = words.join(' ');
  if (AUTO.on) { if (st.once) S.flags[st.once] = 1; return Promise.resolve(); }
  const box = dlgBox('wide');
  const whyEl = h('div', { class: 'k-why', hidden: true });
  const acts = h('div', { class: 'k-acts' });
  const chips = shuffle([...words, ...extra].map((w, i) => ({ w, i })));
  let ans = [], tries = 0, done = false;
  const ansEl = h('div', { class: 'k-arr-ans' }), pool = h('div', { class: 'k-arr-pool' });
  return new Promise(res => {
    const draw = () => {
      ansEl.innerHTML = ''; pool.innerHTML = '';
      if (!ans.length) ansEl.append(h('span', { class: 'k-arr-ph' }, '依次点下面的词'));
      for (const c of ans) ansEl.append(h('button', { class: 'k-word', type: 'button', disabled: done || null, onclick: () => { ans = ans.filter(x => x !== c); draw(); } }, c.w));
      for (const c of chips) pool.append(h('button', { class: `k-word${ans.includes(c) ? ' used' : ''}`, type: 'button', disabled: done || ans.includes(c) || null, onclick: () => { sfx('tap'); ans.push(c); draw(); } }, c.w));
      check.disabled = done || ans.length !== words.length;
    };
    const finish = ok => {
      done = true;
      if (st.once) S.flags[st.once] = ok && tries === 1 ? 1 : 0;
      ansEl.classList.add(ok ? 'ok' : 'no');
      whyEl.hidden = false;
      whyEl.className = ok ? 'k-why good' : 'k-why';
      whyEl.textContent = `${ok ? '' : `正确的句子：${sentence}　`}${fmt(why || '')}`;
      if (S.set.voice) speak(sentence, 'me');
      check.remove(); reset.remove();
      acts.append(h('button', { class: 'k-btn gold', type: 'button', onclick: () => res() }, '继续'));
      draw();
    };
    const check = h('button', { class: 'k-btn gold', type: 'button', onclick: () => {
      tries += 1;
      if (ans.map(c => c.w).join(' ') === sentence) { sfx('right'); finish(true); return; }
      sfx('wrong');
      if (st.once || tries >= 2) { finish(false); return; }
      ansEl.classList.add('no'); setTimeout(() => ansEl.classList.remove('no'), 400);
      whyEl.hidden = false; whyEl.className = 'k-why';
      whyEl.textContent = fmt(T(st.hint)) || '顺序还不对。想一想：英语句子通常是「谁 + 做什么 + 什么」。';
    } }, '说出口');
    const reset = h('button', { class: 'k-btn ghost', type: 'button', onclick: () => { ans = []; draw(); } }, '重来');
    acts.append(reset, check);
    box.append(
      porEl('me', 'calm'),
      h('div', { class: 'k-box' }, h('div', { class: 'k-name' }, meName()), h('div', { class: 'k-zh solo' }, fmt(T(st.arrange))), ansEl, pool, whyEl, acts));
    draw();
  });
}

// ---------- 殿选：自报水平 → 自适应考校 → 圣旨初封 → 殿选评语 ----------
function selfReport(st) {
  if (AUTO.on) { const o = SELF.find(x => x.mu >= AUTO.theta) || SELF[2]; S.place = { k: o.k, mu: o.mu }; return Promise.resolve(); }
  const c = castOf(st.by || 'ai');
  const box = dlgBox('wide');
  return new Promise(res => {
    box.append(
      ...[porEl(c.art, 'calm')].filter(Boolean),
      h('div', { class: 'k-box' }, h('div', { class: 'k-name' }, c.n), h('div', { class: 'k-zh solo' }, fmt(T(st.selfReport))),
        h('div', { class: 'k-lv k-self' }, SELF.map(o => h('button', { type: 'button', onclick: () => {
          sfx('tap');
          S.place = { k: o.k, mu: o.mu };
          S.theta = newProfileTheta(o.mu); S.counts = {};
          res();
        } }, h('b', {}, o.zh), h('small', {}, o.sub))))));
  });
}
function introCard({ title, sub, body = [], actions }) {
  if (AUTO.on) return Promise.resolve(actions[0].k);
  closeDlg();
  return new Promise(res => {
    const el = h('div', { class: 'k-intro' }, h('div', { class: 'k-paper' },
      h('h3', {}, title), sub ? h('div', { class: 'k-sub2' }, sub) : null, ...body,
      h('div', { class: 'k-acts' }, actions.map(a => h('button', { class: `k-btn ${a.kind || 'gold'}`, type: 'button', onclick: () => { sfx('tap'); el.remove(); res(a.k); } }, a.label)))));
    app.append(el);
  });
}
const pct = v => `${((Math.max(0.5, Math.min(9.5, v)) - 0.5) / 9) * 100}%`;
const lvTxt = v => Math.max(1, v).toFixed(1);
function gauge(th, to) {
  return h('div', { class: 'k-gauge' },
    h('i', { class: 'k-g-bar' }, h('b', { style: { width: pct(th) } }), to ? h('em', { style: { left: pct(to) } }) : null),
    h('div', { class: 'k-g-lab' }, h('span', {}, `你：约 CSE ${lvTxt(th)} 级`), to ? h('span', {}, `本关：CSE ${to} 级`) : null));
}
const synthPlace = th => ({ theta: th, se: 1.6, n: 0, ok: 0, dunno: 0, dom: Object.fromEntries(DOMAIN_ORDER.map(d => [d, { theta: th, n: 0, ok: 0 }])), rank0: rankFor(th) });
async function placementStep() {
  closeDlg();
  const mu = (S.place && S.place.mu) || 3;
  if (AUTO.on) { finishPlacement(synthPlace(AUTO.theta)); return; }
  const k = await introCard({
    title: '殿选考校', sub: 'The Emperor\'s Questions',
    body: [h('ul', {},
      h('li', {}, '皇上亲自出题，大约 12–16 道：词义、语境、语法、句法、产出，能朗读的设备还有听力。'),
      h('li', {}, '题目跟着你的作答变：答得好就往难里出，答不上就往易里收。'),
      h('li', {}, '不会就点「臣女不知」——比瞎猜更能测准。'),
      h('li', {}, '不计时，也不当场判对错，慢慢答。'))],
    actions: [{ k: 'go', label: '上前应答' }, ...(S.set.review ? [{ k: 'skip', label: '评审：跳过', kind: 'ghost' }] : [])],
  });
  if (k === 'skip') { finishPlacement(synthPlace(mu)); return; }
  const cat = createCAT({ mu, canListen: canSpeak() });
  let i = 0;
  while (!cat.done()) {
    const it = cat.next();
    if (!it) break;
    i += 1;
    const r = await askItemQ(it, { chip: '殿选', color: '#b8860b', head: `皇上考校 · 第 ${i} 题`, dunno: '臣女不知', quiet: true, noTimer: true, tip: false });
    cat.answer(it, r.ok, r.dunno);
  }
  finishPlacement(cat.result());
}
function finishPlacement(res) {
  for (const d of DOMAIN_ORDER) { S.theta[d] = +res.dom[d].theta.toFixed(2); S.counts[d] = Math.min(10, 4 + res.dom[d].n); }
  S.place = { ...(S.place || {}), theta: +res.theta.toFixed(2), se: +res.se.toFixed(2), n: res.n, ok: res.ok, dunno: res.dunno, rank0: res.rank0, dom: Object.fromEntries(DOMAIN_ORDER.map(d => [d, +res.dom[d].theta.toFixed(2)])) };
  S.flags.placed = res.rank0;
  alog('殿选 θ', res.theta.toFixed(2), '初封', RANK_N[res.rank0]);
  save();
}
async function edictStep() {
  closeDlg();
  const r0 = (S.place && S.place.rank0) || Number(S.flags.placed) || 1;
  if (AUTO.on) { await promote(r0, { first: true }); return; }
  // Written the old way: no punctuation, a blank space marks each pause, one phrase pair per column.
  const praise = { 1: ['虽未精通', '却不虚饰', '诚实可嘉'], 2: ['进退得体', '略通洋文', '可堪造就'], 3: ['对答如流', '才识出众', '深慰朕心'] }[r0] || ['进退得体', '略通洋文', '可堪造就'];
  sfx('gong');
  const el = h('div', { class: 'k-edict' }, h('div', { class: 'k-scroll' },
    h('div', { class: 'k-ed-h' }, '圣　旨'),
    h('div', { class: 'k-ed-t' }, `奉天承运皇帝　诏曰\n江南${S.sur}氏　殿选之日\n应对洋文　${praise[0]}\n${praise[1]}　${praise[2]}\n着封为${RANK_N[r0]}　赐居储秀宫\n钦此`),
    h('i', { class: 'k-ed-seal', 'aria-hidden': 'true' }, '皇帝之宝'),
    h('button', { class: 'k-btn gold', type: 'button' }, '接旨')));
  app.append(el);
  setTimeout(() => { if (el.isConnected) sfx('hit'); }, 1500); // the seal lands
  await new Promise(res => el.querySelector('button').addEventListener('click', res));
  el.remove();
  await promote(r0, { first: true });
  await placementReport();
}
function placementReport() {
  const p = S.place || {};
  const th = p.theta ?? avgT();
  const lv = Math.max(1, Math.min(9, Math.round(th)));
  const body = h('div', { class: 'k-prof' },
    h('div', { class: 'k-rep-top' }, h('b', {}, `约 CSE ${lvTxt(th)} 级`), h('small', {}, CSE_DESC[lv])),
    DOMAIN_ORDER.map(d => h('div', { class: 'k-prow' }, h('b', {}, DOMAINS[d].n), h('i', {}, h('b', { style: { width: pct(S.theta[d]), background: DOMAINS[d].color } })), h('small', {}, `约 ${lvTxt(S.theta[d])} 级`))),
    p.n ? h('p', { class: 'k-hint' }, `殿上共答 ${p.n} 题，答对 ${p.ok} 题，说「不知」 ${p.dunno} 次。`) : null,
    h('p', {}, `位分就是你的洋文等级。你从「${RANK_N[S.rank]}」起步：每章末有一场晋封考核，过了才晋位，才能去新的宫殿、见新的人。`),
    h('p', { class: 'k-hint' }, '往后出题都挑你「八成能答对」的难度——不太易、不太难，学得最快。错过的题会变成健忘鬼，隔几天回来找你。'));
  return new Promise(res => modal({ title: '殿选评语', body, dismiss: false, actions: [{ label: '生成分享图', keep: true, onClick: () => shareView('place') }, { label: '记下了', kind: 'primary', onClick: res }] }));
}

// ---------- 晋封考核 ----------
function examItems(to, n = 10) {
  const rec = S.exams[to] || {};
  const avoid = new Set([...(rec.used || []), ...S.seen.slice(-30)]);
  const doms = DOMAIN_ORDER.filter(d => d !== 'ting' || canSpeak());
  let lo = to - 1.1, hi = to + 0.1, all = [];
  for (let w = 0; w < 6; w++) {
    all = ITEM_IDS.map(id => ITEMS[id]).filter(it => it && doms.includes(it.d) && it.b >= lo && it.b <= hi);
    if (all.length >= 24) break;
    lo -= 0.5; hi += 0.3;
  }
  // 同一个词只考一次（词义、产出、语境三种题型可能考同一个词）
  const wordOf = it => String(it.id).split(':').slice(1).join(':') || it.id;
  const words = new Set();
  const take = it => { picked.push(it); words.add(wordOf(it)); };
  const fresh = it => !picked.includes(it) && !words.has(wordOf(it));
  const picked = [];
  for (const it of shuffle(all.filter(it => it.tag === S.ch && !avoid.has(it.id)))) { if (picked.length >= 3) break; if (fresh(it)) take(it); }
  for (let k = 0; picked.length < n && k < 80; k++) {
    const d = doms[k % doms.length];
    let pool = all.filter(it => it.d === d && !avoid.has(it.id) && fresh(it));
    if (!pool.length) pool = all.filter(it => it.d === d && fresh(it));
    if (pool.length) take(pickOne(pool));
  }
  return picked.sort((a, b) => a.b - b.b);
}
async function examStep({ to, soft = false }) {
  closeDlg();
  const rec = S.exams[to] || (S.exams[to] = { pass: false, tries: 0, best: 0 });
  if (rec.pass) return;
  if (S.set.review || AUTO.on) { rec.pass = true; rec.review = true; if (!AUTO.on) toast('评审试玩：考核自动通过'); alog('考核', to, '自动通过'); return; }
  if (S.rank >= to) {
    rec.pass = true; rec.skip = true;
    toast(`你的位分已在「${RANK_N[to]}」之上，这场考核免考`, 'gold');
    give({ exp: 40, silver: 40, items: { tip: 1 } });
    return;
  }
  const k = await introCard({
    title: `晋封考核 · ${RANK_N[to]}`, sub: `CSE ${to} 级　·　${RANK_EN[to]}`,
    body: [
      h('ul', {},
        h('li', {}, '十道题，答对七道就过。题目按这一级出，本章学过的词句也会考到。'),
        h('li', {}, '不会就点「不知」——比瞎猜强，嬷嬷会把答案讲给你听。'),
        h('li', {}, '不限时。没过也不要紧：去温书、捉健忘鬼，过些时候再来，题目会换。')),
      gauge(avgT(), to),
      rec.tries ? h('p', { class: 'k-hint' }, `上次答对 ${rec.best} 道。这是第 ${rec.tries + 1} 次。`) : null,
    ],
    actions: [{ k: 'go', label: rec.tries ? '再考一次' : '开始考核' }, { k: 'later', label: '先去温书', kind: 'ghost' }],
  });
  if (k === 'later') { if (soft) return; throw HALT; }
  const items = examItems(to);
  const log = { n: 0, ok: 0, fast: 0, miss: [] };
  for (let i = 0; i < items.length; i++) {
    const r = await askItemQ(items[i], { chip: '考核', color: '#a3271c', head: `第 ${i + 1} / ${items.length} 题`, dunno: '不知', noTimer: true, tip: false });
    learn(items[i], r, log);
  }
  rec.tries += 1;
  rec.best = Math.max(rec.best || 0, log.ok);
  rec.used = [...new Set([...(rec.used || []), ...items.map(x => x.id)])].slice(-80);
  const need = Math.ceil(items.length * 0.7);
  const pass = log.ok >= need;
  if (pass) rec.pass = true;
  save();
  await examResult(to, log, items.length, need, pass);
  refreshHud();
  if (!pass && !soft) throw HALT;
}
function missRows(miss) {
  return miss.map(it => {
    const row = h('div', { class: 'k-mrow' },
      h('div', { class: 'k-mq' }, it.audio ? `🔊 ${it.audio}` : it.stem),
      h('div', { class: 'k-ma' }, `✓ ${it.opts[0]}`),
      h('div', { class: 'k-mx' }, it.x || ''),
      h('button', { class: 'k-btn ghost sm', type: 'button', onclick: async e => { e.currentTarget.remove(); const r = await askItemQ(it, { head: '再答一次', tip: false }); row.classList.add(r.ok ? 'fixed' : 'still'); } }, '再答一次'));
    return row;
  });
}
function examResult(to, log, n, need, pass) {
  const miss = [...new Set(log.miss)].map(id => ITEMS[id]).filter(Boolean);
  const el = h('div', { class: `k-res ${pass ? 'win' : 'lose'}` },
    h('div', { class: 'k-res-h' }, pass ? '考核通过' : '差一点'),
    h('div', { class: 'k-res-g' }, `答对 ${log.ok} / ${n}（${need} 道过）`),
    pass ? null : h('p', { class: 'k-hint' }, `你现在约 CSE ${lvTxt(avgT())} 级，这一关考 CSE ${to} 级。去捉健忘鬼、找艾嬷嬷温书（行囊、造诣里随时能练），题目会跟着你一点点往难里走。准备好了再回来考，题目会换。`),
    miss.length ? h('div', { class: 'k-res-m' }, h('div', { class: 'k-res-mt' }, '错过的题，嬷嬷给你讲讲：'), missRows(miss)) : h('p', { class: 'k-hint' }, '一题没错，干净利落。'),
    h('button', { class: 'k-btn gold', type: 'button', 'data-go': '1' }, pass ? '谢恩' : '去温书'));
  app.append(el);
  sfx(pass ? 'reward' : 'lose');
  return new Promise(res => el.querySelector('[data-go]').addEventListener('click', () => { el.remove(); res(); }));
}

// ---------- 晋位、章末、结局 ----------
async function promote(n, { first = false } = {}) {
  if (!(n > S.rank)) return;
  closeDlg();
  const t0 = tier(), addr0 = addrOf(S.rank);
  S.rank = n;
  if (W.has('me')) spawnMe();
  refreshHud();
  alog('晋位', RANK_N[n]);
  if (AUTO.on) { save(); return; }
  sfx('gong');
  const notes = [];
  if (addrOf(n) !== addr0) notes.push(`宫人改口称你「${addrOf(n)}」，你也可自称「${selfOf(n)}」了。`);
  if (tier() > t0) notes.push(`往后宫里人对你说的洋文，会换成更地道的说法（台词升到「${['', '基础', '提高', '熟练'][tier()]}」档）。`);
  const el = h('div', { class: 'k-rank' },
    h('div', { class: 'k-rank-a' }, first ? '初　封' : '晋　位'),
    h('div', { class: 'k-rank-b' }, RANK_N[n]),
    h('div', { class: 'k-rank-c' }, `${RANK_EN[n]} · CSE ${n}`),
    h('div', { class: hasPor('me', n) ? 'k-por big img' : 'k-por big', html: portrait('me', 'happy', { rank: n }) }),
    h('p', {}, `从今日起，人称「${meName()}」`),
    notes.map(t => h('p', { class: 'k-hint' }, t)),
    h('button', { class: 'k-btn gold', type: 'button' }, '谢恩'));
  app.append(el);
  await new Promise(res => el.querySelector('button').addEventListener('click', res));
  el.remove();
  save();
}
// latest：同一个人只留最后一章的下场（结局卡用；章末小结仍按章列）
function fateRows(chs, latest = false) {
  const out = [], at = new Map();
  for (const id of chs) {
    const ch = CH[id];
    for (const f of (ch && ch.fate) || []) {
      const v = S.flags[f.flag];
      if (v == null || !f.v || f.v[v] == null) continue;
      const row = { who: CAST[f.who] ? CAST[f.who].n : f.who, text: fmt(f.v[v]) };
      if (latest && at.has(row.who)) { out[at.get(row.who)] = row; continue; }
      at.set(row.who, out.length);
      out.push(row);
    }
  }
  return out;
}
async function chapterEnd() {
  closeDlg();
  const ch = curCh();
  if (!S.done.includes(ch.id)) S.done.push(ch.id);
  ended = true;
  alog('== 章末', ch.id);
  if (ch.id === 'pro') { pendingNext = nextChapter('pro'); return; }
  if (endingShown) return;
  const nx = nextChapter(ch.id), nxCh = nx && CH[nx];
  if (AUTO.on) { if (AUTO.chain && nxCh) pendingNext = nx; return; }
  const acc = S.cst.n ? Math.round((S.cst.ok / S.cst.n) * 100) : 0;
  const a0 = (S.snaps[ch.id] && S.snaps[ch.id].aff) || {};
  const affD = Object.keys({ ...a0, ...S.aff }).map(id => [id, (S.aff[id] || 0) - (a0[id] || 0)]).filter(([id, d]) => d && CAST[id]);
  const rows = fateRows([ch.id]);
  const newMaps = nxCh ? (nxCh.maps || [nxCh.map]).filter(m => MAPS[m] && !S.maps.includes(m)).map(m => MAPS[m].n) : [];
  const newPpl = nxCh ? Object.values(CAST).filter(c => c.from === nx && !c.extra).map(c => c.n) : [];
  const el = h('div', { class: 'k-end' },
    h('div', { class: 'k-ch-a' }, `${chapterLabel(ch)} · ${ch.title}`),
    h('div', { class: 'k-ch-b' }, '完'),
    h('div', { class: 'k-endstats' },
      h('div', {}, h('b', {}, String(S.cst.n)), h('small', {}, '本章答题')),
      h('div', {}, h('b', {}, `${acc}%`), h('small', {}, '答对')),
      h('div', {}, h('b', {}, RANK_N[S.rank]), h('small', {}, '位分')),
      h('div', {}, h('b', {}, `Lv${S.lvl}`), h('small', {}, '等级'))),
    rows.length ? h('div', { class: 'k-fate' }, h('b', {}, '命运簿 · 你的选择改写了这些'), rows.map(r => h('div', { class: 'k-frow' }, h('span', {}, r.who), h('small', {}, r.text)))) : null,
    affD.length ? h('p', { class: 'k-affd' }, '好感：', affD.map(([id, d]) => h('span', { class: d > 0 ? 'up' : 'down' }, `${CAST[id].n}${d > 0 ? '↑' : '↓'}${Math.abs(d)}`))) : null,
    h('p', { class: 'k-teaser' }, fmt(ch.teaser) || (nxCh ? `${chapterLabel(nxCh)} · ${nxCh.title}` : '')),
    newMaps.length || newPpl.length ? h('div', { class: 'k-unlock' }, h('b', {}, `${RANK_N[S.rank]}可去的新天地`),
      newMaps.length ? h('span', {}, `新地图：${newMaps.join('、')}`) : null,
      newPpl.length ? h('span', {}, `新人物：${newPpl.join('、')}`) : null) : null,
    h('p', { class: 'k-hint' }, '这一章学过的词会变成健忘鬼。每天捉几只、找艾嬷嬷温几题，记得最牢。'),
    h('div', { class: 'k-end-btns' },
      nxCh ? h('button', { class: 'k-btn gold', type: 'button', 'data-k': 'next' }, `进入${chapterLabel(nxCh)}`) : null,
      h('button', { class: `k-btn ${nxCh ? 'ghost' : 'gold'}`, type: 'button', 'data-k': 'stay' }, nxCh ? '留在宫里温书' : '下一章敬请期待')));
  app.append(el);
  sfx('reward');
  const k = await new Promise(res => el.querySelectorAll('[data-k]').forEach(b => b.addEventListener('click', () => res(b.dataset.k))));
  el.remove();
  if (k === 'next') pendingNext = nx;
}
async function playEnding(id) {
  closeDlg();
  if (id === 'auto') id = (ENDINGS.find(e => cond(e.when)) || { id: 'quiet' }).id;
  const def = CH.fin && CH.fin.endings && CH.fin.endings[id];
  S.flags.ending = id;
  alog('== 结局', id);
  if (def && def.run) { try { await play(def.run); } catch (e) { if (e !== HALT && e !== STOP) console.error(e); } }
  closeDlg();
  recordEnding(id);
  endingShown = true;
  const rows = fateRows(CHAPTER_ORDER, true), card = { id, def, rows, rank: S.rank, aff: { ...S.aff } };
  if (id === 'cold') {
    // 冷宫是坏结局：回到第六章开头（学过的题、等级都留着）
    const back = S.snaps.ch6 ? 'ch6' : S.ch;
    if (S.snaps[back]) Object.assign(S, JSON.parse(JSON.stringify(S.snaps[back])));
    save();
    if (!AUTO.on) await endingCard(card);
    pendingNext = { restart: back };
    throw STOP;
  }
  if (!S.done.includes(S.ch)) S.done.push(S.ch);
  ended = true;
  save();
  if (!AUTO.on) await endingCard(card);
}
function endingCard({ id, def, rows, rank, aff }) {
  const title = (def && def.title) || ENDING_NAMES[id] || id, en = (def && def.en) || '';
  const g = gallery();
  const cold = id === 'cold';
  const ppl = ['tang', 'ying', 'qh', 'dow', 'emp', 'ash', 'tao', 'ai'].filter(k => S.met.includes(k));
  const art = CG['end_' + id];
  const el = h('div', { class: `k-end k-endc${cold ? ' cold' : ''}${art ? ' has-art' : ''}` },
    art ? h('div', { class: 'k-endart' }, h('img', { src: art.src, alt: '', width: art.w, height: art.h, decoding: 'async' })) : null,
    h('div', { class: 'k-ch-a' }, cold ? '结局 · 冷宫' : '结　局'),
    h('div', { class: 'k-ch-b' }, title),
    en ? h('div', { class: 'k-rank-c' }, en) : null,
    h('div', { class: 'k-endstats' },
      cold ? h('div', {}, h('b', {}, '冷宫'), h('small', {}, `原是${RANK_N[rank]}`)) : h('div', {}, h('b', {}, RANK_N[rank]), h('small', {}, '位分')),
      h('div', {}, h('b', {}, String(S.stats.n)), h('small', {}, '一共答题')),
      h('div', {}, h('b', {}, `${S.stats.n ? Math.round((S.stats.ok / S.stats.n) * 100) : 0}%`), h('small', {}, '答对')),
      h('div', {}, h('b', {}, `${g.length}/${ENDINGS.length}`), h('small', {}, '结局图鉴'))),
    rows.length ? h('div', { class: 'k-fate' }, h('b', {}, '命运簿 · 众人的结局'), rows.map((r, i) => h('div', { class: 'k-frow', style: `--i:${i}` }, h('span', {}, r.who), h('small', {}, r.text)))) : null,
    ppl.length ? h('p', { class: 'k-affd', style: `--after:${rows.length}` }, '情分：', ppl.map(k => h('span', { class: (aff[k] || 0) >= 0 ? 'up' : 'down' }, `${CAST[k].n} ${affLabel(aff[k] || 0)}`))) : null,
    cold ? h('p', { class: 'k-teaser', style: `--after:${rows.length}` }, '慈宁宫里，没有一个人站出来替你说话。——可这一回，你还可以重来：去把那些愿意为你作证的人，一个个找回来。') : null,
    h('div', { class: 'k-end-btns' },
      cold ? h('button', { class: 'k-btn gold', type: 'button', 'data-k': 'go' }, '从第六章开头重来') : h('button', { class: 'k-btn gold', type: 'button', 'data-k': 'go' }, '留在宫里'),
      h('button', { class: 'k-btn ghost', type: 'button', 'data-k': 'share' }, '分享卡'),
      h('button', { class: 'k-btn ghost', type: 'button', 'data-k': 'gal' }, '结局图鉴')));
  app.append(el);
  sfx(cold ? 'lose' : 'reward');
  // Staged reveal (the CSS times it): the title lands with a thud and the numbers count up as they rise.
  if (!reduceMotion()) {
    setTimeout(() => { if (el.isConnected) sfx('hit'); }, 1150);
    const nums = el.querySelectorAll('.k-endstats b');
    const countUp = (b, delay) => {
      const m = /^(\d+)(%?)$/.exec(b.textContent.trim());
      if (!m || +m[1] === 0) return;
      const to = +m[1], suf = m[2];
      b.textContent = `0${suf}`;
      setTimeout(() => {
        const t0 = performance.now();
        const step = now => { const k = Math.min(1, (now - t0) / 900); b.textContent = `${Math.round(to * (1 - (1 - k) ** 3))}${suf}`; if (k < 1 && b.isConnected) requestAnimationFrame(step); };
        requestAnimationFrame(step);
      }, delay);
    };
    if (nums[1]) countUp(nums[1], 1950);
    if (nums[2]) countUp(nums[2], 2100);
    // Follow the fate book down as its lines appear, until the player scrolls or touches the card themselves.
    let follow = true;
    const stop = () => { follow = false; };
    for (const ev of ['wheel', 'touchstart', 'keydown', 'mousedown']) el.addEventListener(ev, stop, { passive: true });
    el.querySelectorAll('.k-frow, .k-affd, .k-teaser').forEach((r, i) => {
      const at = r.classList.contains('k-frow') ? 3100 + i * 220 : 3350 + rows.length * 220;
      setTimeout(() => { if (follow && el.isConnected && el.scrollHeight > el.clientHeight + 4) r.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, at);
    });
  }
  return new Promise(res => el.querySelectorAll('[data-k]').forEach(b => b.addEventListener('click', () => { if (b.dataset.k === 'gal') { galleryView(); return; } if (b.dataset.k === 'share') { shareView('ending'); return; } el.remove(); res(); })));
}
// ---------- 分享卡：殿选初封、第一次自称「本宫」、结局 ----------
const SHARE = {
  place: () => {
    const r0 = (S.place && S.place.rank0) ?? S.rank, th = (S.place && S.place.theta) ?? avgT();
    return { kicker: '殿选 · 初封', big: RANK_N[r0], line: `殿上答题定级：洋文约 CSE ${lvTxt(th)} 级。`, en: `${RANK_EN[r0]} · CSE ${r0}`, stamp: '殿选',
      invite: `我在《本宫说英语》殿选，被封为「${RANK_N[r0]}」！一道洋文诏，英语成了宫里的晋升之路——你能封到哪一级？` };
  },
  bengong: () => ({ kicker: `晋封 · ${RANK_N[S.rank]}`, big: '本宫', line: '从今日起，可以自称「本宫」了。', en: `${RANK_EN[S.rank]} · CSE ${S.rank}`, stamp: '本宫',
    invite: `我在《本宫说英语》里晋封为「${RANK_N[S.rank]}」，从此可以自称「本宫」了！一道洋文诏，英语成了宫里的晋升之路——来殿选，看你能封到哪一级。` }),
  ending: () => {
    const id = S.flags.ending, def = CH.fin && CH.fin.endings && CH.fin.endings[id];
    const title = (def && def.title) || ENDING_NAMES[id] || '结局';
    return { kicker: `结局 · ${RANK_N[S.rank]}`, big: title, line: ENDING_HINT[id] || '', en: (def && def.en) || '', stamp: '结局', art: CG['end_' + id] && CG['end_' + id].src,
      invite: `我在《本宫说英语》里走到了结局「${title}」（结局图鉴 ${gallery().length}/${ENDINGS.length}）。一道洋文诏，英语成了宫里的晋升之路——你会走到哪一个？` };
  },
};
function shareView(kind, onClose) {
  const f = SHARE[kind];
  if (!f) { if (onClose) onClose(); return; }
  sfx('tap');
  const c = f();
  const acc = S.stats.n ? Math.round((S.stats.ok / S.stats.n) * 100) : 0;
  const stats = S.stats.n >= 5 ? `${meName()}　·　答题 ${S.stats.n}　·　答对 ${acc}%` : `${meName()}　·　Lv ${S.lvl}`;
  const card = { portrait: portrait('me', 'happy', { rank: S.rank, svg: true }), por: porInfo('me', S.rank), stats, ...c };
  const imgBox = h('div', { class: 'k-share' }, h('p', { class: 'k-hint' }, '正在画……'));
  modal({ title: '分享卡', cls: 'share', onClose,
    body: h('div', {}, imgBox, h('p', { class: 'k-invite' }, c.invite), h('p', { class: 'k-hint' }, '手机上长按图片即可保存；发给姐妹，看谁封得更高。')),
    actions: [
      { label: '复制邀请语', keep: true, onClick: async () => { try { await navigator.clipboard.writeText(c.invite); toast('邀请语已复制', 'gold'); } catch { toast('这台设备不让复制：长按上面那段字手动复制吧'); } } },
      { label: '收下', kind: 'primary' },
    ] });
  drawShareCard(card).then(url => {
    imgBox.innerHTML = '';
    imgBox.append(h('img', { src: url, alt: `${c.kicker} ${c.big}`, class: 'k-share-img' }), h('a', { class: 'k-btn ghost sm', href: url, download: `本宫说英语-${c.big}.png` }, '下载图片'));
  }, e => { console.warn('[分享卡]', e); imgBox.innerHTML = ''; imgBox.append(h('p', { class: 'k-hint' }, '这台设备画不了分享图，复制下面的邀请语也一样。')); });
}
// 剧本步骤 { share: 'bengong' }：同一张卡只弹一次
function shareStep(kind) {
  if (AUTO.on || S.flags[`shared_${kind}`]) return Promise.resolve();
  S.flags[`shared_${kind}`] = 1;
  closeDlg();
  return new Promise(res => shareView(kind, res));
}
const ENDING_HINT = { crown: '接下凤印', crown_alone: '接下凤印，身边却没有人了', sisters: '和姐妹们站在一起', college: '去办一座译馆', voyage: '随使团远渡重洋', quiet: '不争，也不输', cold: '慈宁问对，无人作证' };
// Clues on the locked cards: enough to know which road to walk next time, without giving the story away
const ENDING_LOCK = {
  crown: '线索：御前大考要过，中宫和慈宁宫两处，都得有人肯为你点头。',
  crown_alone: '线索：凤印若是靠狠心夺来，或把棠贵人越推越远……',
  sisters: '线索：棠贵人待你极好、慈宁宫里不负你，瑛贵人也成了自己人。',
  college: '线索：终章皇后问你志向时，想想那些还没读过书的女子。',
  voyage: '线索：若艾希沃思夫人视你为至交，海那边便有一条路。',
  quiet: '线索：不争，也是一种答案。',
  cold: '线索：慈宁问对那一夜，若没有一个人肯替你作证……',
};
// An unlocked ending's picture, full screen; any tap or key closes it.
function viewCg(art, title, en) {
  const v = h('div', { class: 'k-cgview', role: 'dialog', 'aria-label': title, tabindex: '-1' },
    h('img', { src: art.src, alt: title, decoding: 'async' }),
    h('div', { class: 'k-cgcap' }, h('b', {}, title), en ? h('small', {}, en) : null),
    h('span', { class: 'k-cghint' }, '点一下返回'));
  const close = () => { removeEventListener('keydown', key, true); v.classList.add('out'); setTimeout(() => v.remove(), 250); };
  const key = e => { if (['Escape', 'Enter', ' '].includes(e.key)) { e.preventDefault(); e.stopPropagation(); close(); } };
  v.addEventListener('click', close);
  addEventListener('keydown', key, true);
  app.append(v);
  sfx('page');
  v.focus();
}
function galleryView() {
  const g = gallery();
  const evs = EVENT_CG.filter(e => CG[e.id]), seen = seenCgs();
  const evCard = e => {
    const got = seen.includes(e.id), open = got ? () => viewCg(CG[e.id], e.t, e.en) : null;
    const pic = h('span', { class: 'k-galpic' }, h('img', { src: CG[e.id].src, alt: '', loading: 'lazy', decoding: 'async' }), got ? null : h('i', { class: 'k-wlock', html: LOCK_SVG }));
    const attrs = open ? { class: 'can', role: 'button', tabindex: '0', 'aria-label': `查看「${e.t}」插画`, onclick: open, onkeydown: k => { if (k.key === 'Enter' || k.key === ' ') { k.preventDefault(); open(); } } } : { class: 'lock' };
    return h('div', attrs, pic, h('b', {}, got ? e.t : '？？？'), h('small', {}, got ? e.en : `${e.ch} · 尚未看到`));
  };
  const evSec = evs.length ? [h('h4', { class: 'k-galh' }, `剧情插画 ${evs.filter(e => seen.includes(e.id)).length}/${evs.length}`), h('div', { class: 'k-gal ev' }, evs.map(evCard))] : [];
  modal({ title: `结局图鉴 ${g.length}/${ENDINGS.length}`, cls: 'wide', body: h('div', {}, h('div', { class: 'k-gal' }, ENDINGS.map(({ id }) => {
    const got = g.includes(id), def = CH.fin && CH.fin.endings && CH.fin.endings[id];
    const art = CG['end_' + id], title = (def && def.title) || ENDING_NAMES[id] || '';
    // 每张卡上面一块图：有插画用插画（没达成的蒙灰、糊掉、加锁，只给个影子），还没插画的用朱红底印一个大字
    const pic = h('span', { class: `k-galpic${art ? '' : ' ph'}` },
      art ? h('img', { src: art.src, alt: '', loading: 'lazy', decoding: 'async' }) : h('em', {}, got ? title.slice(0, 1) : '？'),
      got ? null : h('i', { class: 'k-wlock', html: LOCK_SVG }));
    const en = (def && def.en) || '', open = got && art ? () => viewCg(art, title, en) : null;
    const attrs = open ? { class: 'can', role: 'button', tabindex: '0', 'aria-label': `查看「${title}」插画`, onclick: open, onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } } } : { class: got ? '' : 'lock' };
    return h('div', attrs, pic, h('b', {}, got ? title : '？？？'), h('small', {}, got ? ((def && def.en) || '') : '尚未达成'), h('p', got ? {} : { class: 'k-clue-lock' }, got ? ENDING_HINT[id] : ENDING_LOCK[id] || '多走几条路，会遇见的。'));
  })), ...evSec), actions: [{ label: '收起', kind: 'primary' }] });
}
// 终局大考（通关后可选，CSE 9）
async function finalExam() {
  if (busy) return;
  busy = true;
  let pass = false;
  try { await examStep({ to: 9 }); pass = !!(S.exams[9] && S.exams[9].pass); } catch (e) { if (e !== HALT) console.error(e); } finally { busy = false; }
  if (!pass) { refreshHud(); return; }
  const crown = /^crown/.test(S.flags.ending || '');
  busy = true;
  try {
    if (crown) await promote(9);
    else give({ exp: 200, silver: 200 });
    await new Promise(res => modal({ title: crown ? '尾声 · 多年以后' : '御赐匾额', dismiss: false, body: h('div', {},
      crown ? h('p', {}, '多年以后，同文馆的学生走遍了四海。新皇登基那天，满朝文武用两种语言向你行礼——人们称你「太后」。') : h('p', {}, '皇上亲题四个大字，悬在你宫门上：「通译天下」。'),
      h('p', { class: 'k-hint' }, '终局大考：CSE 9 级。你的洋文，已经足以替一个国家说话。')), actions: [{ label: '谢恩', kind: 'primary', onClick: res }] }));
  } finally { busy = false; }
  refreshHud();
  save();
}

// ---------- 出题 ----------
let used = new Set();
function reviewPool() {
  const due = dueList(S.cards, Date.now());
  if (due.length >= 6) return due;
  const miss = S.seen.filter(id => S.cards[id] && S.cards[id].lapses > 0);
  return [...new Set([...due, ...miss, ...S.seen.slice(-20)])].filter(id => ITEMS[id]);
}
function pickFor(sk, review) {
  let ds = SKILLS[sk].d.filter(d => d !== 'ting' || canSpeak());
  if (!ds.length) ds = ['jing'];
  const pool = review ? reviewPool() : dueList(S.cards, Date.now());
  const withRv = ds.filter(d => pool.some(id => ITEMS[id] && ITEMS[id].d === d && !used.has(id)));
  const d = pickOne(review && withRv.length ? withRv : ds);
  let it = null;
  if (review) { const c = pool.filter(id => ITEMS[id] && ITEMS[id].d === d && !used.has(id)); if (c.length) it = ITEMS[pickOne(c)]; }
  if (!it) it = pickItem({ d, theta: S.theta, used: [...used, ...S.seen.slice(-40)], review: pool });
  used.add(it.id);
  return it;
}
const fastMs = d => (TIMING[d] ? TIMING[d].fast : 6) * 1000 * (S.set.relax ? 1.5 : 1);
function learn(it, r, log) {
  const now = Date.now();
  updateTheta(S.theta, S.counts, it.d, it.b, r.ok);
  const fast = r.ok && !r.hint && r.ms >= 1000 && r.ms <= fastMs(it.d);
  const g = !r.ok ? 1 : r.hint ? 2 : fast ? 4 : 3;
  S.cards[it.id] = srsReview(S.cards[it.id] || newCard(now), g, now);
  S.seen = [...S.seen.filter(x => x !== it.id), it.id].slice(-60);
  S.stats.n += 1; if (r.ok) S.stats.ok += 1; if (fast) S.stats.fast += 1;
  S.cst.n += 1; if (r.ok) S.cst.ok += 1; if (fast) S.cst.fast += 1;
  if (log) { log.n += 1; if (r.ok) log.ok += 1; if (fast) log.fast += 1; if (!r.ok) log.miss.push(it.id); }
}
// 题卡：计时只看快慢、不扣分；答错当场给出正确答案和一句讲解。
// dunno：加一个「不知」键；quiet：不当场判对错（殿选）；lim 为 0 时不计时
function askCard(q) {
  if (window.__dbg) window.__dbg.q = q; // 本机调试：自动试玩时知道哪个是对的
  return new Promise(res => {
    const ord = order(q.opts.length);
    const lim = q.lim || 0;
    const bar = lim ? h('i', { class: 'k-qbar' }) : null;
    const why = h('div', { class: 'k-why', hidden: true });
    const acts = h('div', { class: 'k-acts' });
    let hint = false, done = false, raf = 0;
    const btns = ord.map(k => h('button', { class: 'k-opt', type: 'button', onclick: () => finish(k) }, q.opts[k]));
    const tipBtn = q.tip && (S.bag.tip || 0) > 0 ? h('button', { class: 'k-tipbtn', type: 'button', onclick: () => {
      if (hint || done || !(S.bag.tip > 0)) return;
      S.bag.tip -= 1; hint = true; tipBtn.disabled = true; tipBtn.textContent = '锦囊已用';
      ord.filter(k => k !== 0).sort(() => Math.random() - 0.5).slice(0, 2).forEach(k => { const b = btns[ord.indexOf(k)]; b.disabled = true; b.classList.add('gone'); });
    } }, `锦囊 ×${S.bag.tip}`) : null;
    const dunno = q.dunno ? h('button', { class: 'k-dunno', type: 'button', onclick: () => finish(-2) }, q.dunno) : null;
    const card = h('div', { class: `k-q${q.quiet ? ' quiet' : ''}` },
      h('div', { class: 'k-qhead' }, h('span', { class: 'k-chip', style: { background: q.color } }, q.chip), q.chip2 ? h('span', { class: 'k-chip soft' }, q.chip2) : null, q.head ? h('span', { class: 'k-qtitle' }, q.head) : null, tipBtn, lim ? h('span', { class: 'k-qtime' }, bar) : h('span', { class: 'k-qsp' })),
      q.pre || null,
      q.audio ? h('button', { class: 'k-play sm', type: 'button', onclick: () => speak(q.audio, 'ai') }, '▶ 再听一遍') : null,
      h('div', { class: `k-stem${q.audio ? ' small' : ''}` }, q.stem, q.say ? speakBtn(q.say, 'ai') : null),
      q.sub ? h('div', { class: 'k-sub' }, q.sub) : null,
      h('div', { class: q.opts.some(o => String(o).length > 40) ? 'k-opts col' : 'k-opts' }, btns), dunno, why, acts);
    const wrap = h('div', { class: 'k-qwrap' }, card);
    app.append(wrap);
    if (q.audio) speak(q.audio, 'ai');
    const t0 = performance.now();
    if (lim) {
      const tick = () => {
        const k = (performance.now() - t0) / lim;
        bar.style.width = `${Math.max(0, 100 - k * 100)}%`;
        bar.classList.toggle('late', k > 0.75);
        if (k >= 1) finish(-1); else raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    }
    function finish(k) {
      if (done) return;
      done = true;
      cancelAnimationFrame(raf);
      const ms = Math.round(performance.now() - t0);
      const ok = k === 0, isDunno = k === -2;
      const fast = ok && !hint && ms >= 1000 && ms <= q.fast;
      btns.forEach(b => { b.disabled = true; });
      if (dunno) dunno.disabled = true;
      const close = () => { wrap.classList.add('out'); setTimeout(() => wrap.remove(), 160); res({ ok, ms, hint, fast, dunno: isDunno }); };
      if (q.quiet) { if (k >= 0) btns[ord.indexOf(k)].classList.add('picked'); sfx('tap'); setTimeout(close, 360); return; }
      btns[ord.indexOf(0)].classList.add('ok');
      if (ok) {
        sfx('right');
        card.append(h('div', { class: 'k-stamp' }, fast ? '速答！' : '答对'));
        setTimeout(close, fast ? 900 : 700);
      } else {
        sfx('wrong');
        if (k >= 0) btns[ord.indexOf(k)].classList.add('no');
        why.hidden = false;
        why.textContent = (k === -1 ? '时间到。' : isDunno ? '不知道也不要紧，记住这一题：' : '') + (q.x || '');
        acts.append(h('button', { class: 'k-btn gold', type: 'button', onclick: close }, '知道了'));
      }
    }
  });
}
function askItemQ(it, o = {}) {
  const dm = DOMAINS[it.d];
  const lim = o.noTimer ? 0 : TIMING[it.d].limit * 1000 * (S.set.relax ? 1.5 : 1) * (avgT() < 4 ? 1.25 : 1);
  return askCard({ chip: o.chip || dm.n, chip2: o.chip ? dm.n : null, color: o.color || dm.color, head: o.head || null, stem: it.audio ? (it.stem || '听一听') : it.stem, sub: it.sub, opts: it.opts, x: it.x, audio: it.audio, say: it.say, lim, fast: fastMs(it.d), tip: o.tip !== false, dunno: o.dunno, quiet: o.quiet });
}

// ---------- 宫斗对决 ----------
let targetCb = null;
// 同伴的战斗性格：属性倍率、出招偏好（heal 先救人 / atk 爱重击 / aoe 爱打全体）、自己的招式名
const MATE_PRO = {
  tang: { hp: 1, atk: 0.9, def: 1, spd: 1, style: 'aoe', skn: { quip: '软语相劝', debate: '姐妹齐声' } },
  ying: { hp: 0.95, atk: 1.08, def: 0.9, spd: 1.1, style: 'atk', skn: { quip: '快嘴', cite: '十三行的账' } },
  tao: { hp: 0.8, atk: 0.55, def: 0.85, spd: 1.3, style: 'heal', skn: { quip: '护主心切', grace: '递参汤' } },
  ai: { hp: 1.25, atk: 0.85, def: 1.3, spd: 0.85, style: 'heal', skn: { grace: '提点', cite: '搬出宫规' } },
  feng: { hp: 0.9, atk: 0.95, def: 0.9, spd: 1, style: 'atk', skn: { cite: '逐字对译' } },
  he: { hp: 0.95, atk: 0.7, def: 1.05, spd: 0.95, style: 'medic', skn: { grace: '施针', quip: '讲医理', cite: '引《本草》' } },
};
const skName = (B, e) => ((unitOf(B, e.u) || {}).skn || {})[e.skill] || SKILLS[e.skill].n;
const shadeHex = (hex, f) => (f === 1 || !/^#[0-9a-f]{6}$/i.test(hex) ? hex : '#' + [1, 3, 5].map(i => Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * f))).toString(16).padStart(2, '0')).join(''));
function makeUnits(def, { weaken = 0 } = {}) {
  const units = [{ id: 'me', side: 'a', name: meName(), kind: 'lady', col: RANK_ROBE[S.rank], rank: S.rank, model: modelFor('me', S.rank), lv: S.lvl, ...statsAt(S.lvl), ctl: 'me' }];
  const mates = def.solo ? [] : def.mates || activeParty().slice(0, 2);
  for (const m of mates) {
    const c = castOf(m) || { n: m, kind: 'lady' };
    const p = MATE_PRO[String(m).split('#')[0]] || {};
    const lv = Math.max(3, S.lvl + 1), st = statsAt(lv);
    units.push({ id: m, side: 'a', name: nameOf(m), kind: c.kind, col: c.col, rank: c.rank, mods: c.mods || '', old: !!c.old, model: modelFor(m), lv, ...st,
      mhp: Math.round(st.mhp * (p.hp || 1)), atk: Math.round(st.atk * 0.85 * (p.atk || 1)), def: Math.round(st.def * (p.def || 1)), spd: Math.round(st.spd * (p.spd || 1)),
      ctl: 'ai', acc: 0.8, style: p.style, skn: p.skn });
  }
  const cnt = {}, seq = {};
  def.foes.forEach(k => { cnt[k] = (cnt[k] || 0) + 1; });
  def.foes.forEach((k, i) => {
    const f = foeDef(k);
    if (!f) { console.warn('[对决] 没有这个对手', k); return; }
    const c = castOf(f.cast) || {};
    const lv = clampLv(S.lvl, f.lv || [S.lvl, S.lvl]);
    const role = f.role || 'normal';
    const st = { ...foeStats(lv, role), ...(f.stats || {}) };
    if (role === 'boss' && weaken) st.mhp = Math.round(st.mhp * (1 - weaken));
    seq[k] = (seq[k] || 0) + 1;
    const nm = f.name || c.n || k;
    // Two or more of the same foe: vary robe shade and height a little, and give every second official glasses,
    // so a squad reads as different people rather than copies.
    const dup = cnt[k] > 1 && role !== 'boss' ? seq[k] - 1 : 0, kind = f.kind || c.kind || 'maid';
    let mods = [f.kind ? '' : c.mods || '', f.mods || ''].filter(Boolean).join(',');
    if (dup % 2 === 1 && kind === 'official' && !mods.split(',').includes('glasses')) mods = mods ? `${mods},glasses` : 'glasses';
    const col = shadeHex(f.col || c.col || '#888888', [1, 0.86, 1.13, 0.93, 1.07][dup % 5]);
    const scale = role === 'boss' ? 1.25 : (f.scale || 1) * [1, 0.95, 1.04, 0.97, 1.02][dup % 5];
    units.push({ id: `e${i}`, side: 'e', lv, ...st, kind, col, rank: c.rank, mods, old: !!c.old, cast: f.cast, model: f.kind ? null : modelFor(f.cast || ''), voice: c.voice, acts: f.acts, lines: T(f.lines), boss: role === 'boss', scale, name: cnt[k] > 1 ? `${nm}${'甲乙丙丁戊'[seq[k] - 1]}` : nm });
  });
  return units;
}
async function storyBattle(id, st = {}) {
  closeDlg();
  const weaken = st.weakenBy ? Math.min(0.48, 0.12 * (Number(S.flags[st.weakenBy]) || 0)) : 0;
  if (weaken && !AUTO.on) toast(`有人替你作证：对方头目体面 −${Math.round(weaken * 100)}%`, 'gold');
  for (;;) {
    const r = await fight(id, null, { weaken });
    if (st.soft) { if (st.flag) S.flags[st.flag] = r === 'win' ? 'win' : 'lose'; alog('对决', id, r); return; }
    if (r === 'win') { if (st.flag) S.flags[st.flag] = 'win'; alog('对决', id, r); return; }
    await new Promise(res => modal({ title: '体面尽失……', body: h('p', {}, '这一场没撑住。别急：错过的题刚讲过，再来一次会顺手得多。行囊里的参汤也能救急。'), dismiss: false, actions: [{ label: '再来一次', kind: 'primary', onClick: res }] }));
  }
}
async function ghostFight(gid) {
  const b = curBeat();
  const quest = b.ghost && !b.free;
  busy = true;
  let r;
  try { r = await fight(quest ? 'ghosts' : 'daily'); } finally { busy = false; }
  if (r === 'win') {
    W.remove(gid); spawned.delete(gid);
    if (!quest) { rollDaily(); S.daily.n += 1; save(); refreshHud(); }
    else await runBeat();
  }
}
async function dailyOffer() {
  rollDaily();
  const due = dueList(S.cards, Date.now()).length;
  await say({ s: 'ai', e: 'calm', zh: `今日温书：已捉 ${S.daily.n} / 3 只健忘鬼。眼下有 ${due} 道题到了该温的时候。${due ? '' : '没有到期的，就把最近学的再过一遍。'}` });
  const go = await new Promise(res => modal({ title: '温书', body: h('p', {}, '和艾嬷嬷练一场「温书对决」：题目专挑你错过的、快忘的。'), actions: [{ label: '改天', onClick: () => res(false) }, { label: '练一场', kind: 'primary', onClick: () => res(true) }] }));
  if (go) { closeDlg(); const r = await fight('daily'); if (r === 'win') { rollDaily(); S.daily.n += 1; save(); refreshHud(); } }
}
async function practice() {
  if (busy || !hud) return;
  busy = true;
  try { const r = await fight('daily'); if (r === 'win') { rollDaily(); S.daily.n += 1; } } finally { busy = false; }
  save(); refreshHud(); applyBeat();
}

// 一场对决。src 是状态来源：单人时本机引擎；组队时队长本机跑、队员读队长广播
async function fight(id, team = null, opt = {}) {
  closeDlg();
  const def = battleDef(id);
  if (!def) { console.warn('[对决] 没有这场战斗', id); return 'win'; }
  if (AUTO.on) {
    const out = AUTO.lose.includes(id) ? 'lose' : 'win';
    if (out === 'win') { gainExp(def.exp || 0); S.silver += def.silver || 0; S.stats.battles += 1; }
    return out;
  }
  const wasBusy = busy;
  busy = true;
  used = new Set();
  let src = team;
  let duelVoice = 'ying';
  if (!src) {
    const units = makeUnits(def, opt);
    const set = def.duel && (curCh().duels || {})[def.duel];
    const qs = set ? T(set) : null;
    const duels = qs ? qs.map((d, i) => ({ round: (def.at || [1, 3, 5])[i] || 1 + 2 * i, ...d })) : null;
    const boss = units.find(u => u.boss);
    if (boss && boss.voice) duelVoice = boss.voice;
    const B = createBattle({ units, seed: (Math.random() * 2 ** 31) | 0, duels, review: !!def.review, flee: !!def.flee, relax: S.set.relax, now: Date.now() });
    src = { get B() { return B; }, uid: 'me', act: a => bact(B, 'me', a), tick: () => btick(B) };
  }
  let B = src.B;
  W.battleStart(B.units.map(u => ({ id: u.id, side: u.side, kind: u.kind, col: u.col, name: u.name, scale: u.scale || 1, rank: u.rank, mods: u.mods || '', old: !!u.old, model: u.model || null, isMe: u.id === src.uid })), { map: S.map });
  const disp = new Map(B.units.map(u => [u.id, { hp: u.hp, mp: u.mp }]));
  const bars = () => { for (const u of src.B.units) { const d = disp.get(u.id) || u; W.bars(u.id, d.hp, u.mhp, d.mp, u.mmp); } };
  const sync = () => { for (const u of src.B.units) disp.set(u.id, { hp: u.hp, mp: u.mp }); bars(); };
  bars();
  const bh = h('div', { class: 'k-bhud' }, h('b', {}, fmt(def.title || '对决')), h('span', { class: 'k-round' }, ''));
  app.append(bh);
  document.body.classList.add('in-battle');
  setHudVisible(false);
  setBgmMood('battle');
  sfx('gong');
  await sleep(reduceMotion() ? 200 : 900);
  const log = { n: 0, ok: 0, fast: 0, miss: [] };
  let seen = B.evb, acted = '';
  for (;;) {
    if (src.tick) src.tick();
    B = src.B;
    if (!B) break;
    bh.querySelector('.k-round').textContent = `第 ${B.round} 回合`;
    if (B.evb !== seen) { seen = B.evb; await playEvents(B, B.ev, disp); continue; }
    if (B.phase === 'over') break;
    const mine = unitOf(B, src.uid);
    const key = `${B.round}:${B.phase}:${B.evb}`;
    if (B.phase === 'cmd' && mine && !mine.ko && !mine.cmd && acted !== key) {
      sync();
      acted = key;
      if (W.battleCam) W.battleCam(null); // her turn: back to the command view, everyone in sight
      await command(B, src, log);
      continue;
    }
    if (B.phase === 'duel' && mine && !mine.ko && acted !== key && !(B.duel && B.duel.ans && B.duel.ans[src.uid])) {
      sync();
      acted = key;
      if (W.battleCam) W.battleCam(null);
      const d = B.duels[B.duel.i];
      const r = await askCard({ chip: '对质', color: '#a3271c', head: `${(B.units.find(u => u.boss) || unitOf(B, 'e0')).name}当众发难`, pre: h('div', { class: 'k-accuse' }, h('b', {}, rich(d.foe[0])), speakBtn(d.foe[0], duelVoice), h('small', {}, fmt(d.foe[1]))), stem: fmt(d.q.prompt), opts: d.q.opts.map(o => plain(o)), x: fmt(d.q.why), lim: 45000 * (S.set.relax ? 1.5 : 1), fast: 0 });
      sayEn(d.foe[0], duelVoice);
      src.act({ t: 'rebut', ok: r.ok, ms: r.ms });
      continue;
    }
    await sleep(120);
  }
  const out = B ? B.over : 'flee';
  if (out === 'win' || out === 'lose') {
    // a win: low in front of our side as they turn and cheer; with no missed question there is no review card under them,
    // so they stand mid-screen instead of in the upper half
    if (W.battleCam) W.battleCam(out === 'win' ? 'win' : null, out === 'win' && !(log.miss && log.miss.length) ? 'mid' : null);
    W.victory(out === 'win' ? 'a' : 'e'); sfx(out); await sleep(reduceMotion() ? 300 : 1100);
  }
  else await sleep(300);
  bh.remove();
  targetCb = null;
  await results(def, out, log);
  W.battleEnd();
  setBgmMood(S.night ? 'night' : 'day');
  document.body.classList.remove('in-battle');
  setHudVisible(true);
  refreshHud();
  busy = wasBusy;
  save();
  return out;
}
async function command(B, src, log) {
  const me = unitOf(B, src.uid);
  const c = await cmdMenu(B, me);
  if (c.t === 'cast') {
    const it = pickFor(c.skill, B.review);
    const r = await askItemQ(it);
    learn(it, r, log);
    src.act({ t: 'cast', skill: c.skill, target: c.target, id: it.id, ok: r.ok, ms: r.ms, hint: r.hint });
  } else {
    if (c.t === 'item') S.bag[c.item] = Math.max(0, (S.bag[c.item] || 0) - 1);
    src.act(c);
  }
}
function cmdMenu(B, me) {
  return new Promise(res => {
    const foes = B.units.filter(u => u.side === 'e' && !u.ko);
    const allies = B.units.filter(u => u.side === 'a' && !u.ko);
    const box = h('div', { class: 'k-cmd' });
    app.append(box);
    const done = c => { box.remove(); W.selectable(null); targetCb = null; sfx('tap'); res(c); };
    const target = (list, title, then) => {
      if (list.length === 1) return then(list[0].id);
      box.innerHTML = '';
      W.selectable(list.map(u => u.id));
      targetCb = id => { if (list.some(u => u.id === id)) then(id); };
      box.append(h('div', { class: 'k-cmdh' }, title, h('button', { class: 'k-back', type: 'button', onclick: main }, '返回')),
        h('div', { class: 'k-tgts' }, list.map(u => h('button', { class: 'k-tgt', type: 'button', onclick: () => then(u.id) }, h('b', {}, u.name), h('small', {}, `体面 ${u.hp}/${u.mhp}`)))));
    };
    function main() {
      W.selectable(null);
      targetCb = null;
      box.innerHTML = '';
      const sk = SKILL_ORDER.map(k => {
        const s = SKILLS[k], lock = me.lv < s.lv, poor = me.mp < s.mp;
        return h('button', { class: `k-skill${lock ? ' lock' : ''}`, type: 'button', disabled: lock || poor, onclick: () => {
          if (s.tg === 'ally') target(allies, `「${s.n}」给谁？`, id => done({ t: 'cast', skill: k, target: id }));
          else if (s.tg === 'all') done({ t: 'cast', skill: k, target: foes[0].id });
          else target(foes, `「${s.n}」打谁？点台上的人，或下面的名字`, id => done({ t: 'cast', skill: k, target: id }));
        } }, h('b', {}, s.n), h('small', {}, lock ? `${s.lv} 级解锁` : `${s.d.map(d => DOMAINS[d].n).join('·')}${s.mp ? ` · 才气 ${s.mp}` : ''}`));
      });
      const items = ['soup', 'incense'].filter(k => (S.bag[k] || 0) > 0);
      box.append(
        h('div', { class: 'k-cmdh' }, `${me.name} · 出招先答题，答对才打得出去`, h('span', { class: 'k-mine' }, `体面 ${me.hp}/${me.mhp} · 才气 ${me.mp}/${me.mmp}`)),
        h('div', { class: 'k-skills' }, sk),
        h('div', { class: 'k-cmdrow' },
          h('button', { class: 'k-mini', type: 'button', onclick: () => done({ t: 'guard' }) }, '端庄自持', h('small', {}, '不答题 · 回才气 · 少受伤')),
          items.length ? h('button', { class: 'k-mini', type: 'button', onclick: itemsView, 'aria-label': `行囊：${items.map(k => `${GOODS[k].n}${S.bag[k]}`).join('、')}` }, '行囊', h('small', { class: 'k-minico', html: items.map(k => `${itemIcon(k, 'xs')}×${S.bag[k]}`).join(' ') })) : null,
          B.flee ? h('button', { class: 'k-mini', type: 'button', onclick: () => done({ t: 'flee' }) }, '撤', h('small', {}, '今天先到这儿')) : null));
    }
    function itemsView() {
      box.innerHTML = '';
      box.append(h('div', { class: 'k-cmdh' }, '用哪样？', h('button', { class: 'k-back', type: 'button', onclick: main }, '返回')),
        h('div', { class: 'k-tgts' }, ['soup', 'incense'].filter(k => (S.bag[k] || 0) > 0).map(k => h('button', { class: 'k-tgt k-itm', type: 'button', onclick: () => target(allies, `${GOODS[k].n}给谁？`, id => done({ t: 'item', item: k, target: id })) }, h('span', { class: 'k-icw', html: itemIcon(k) }), h('span', {}, h('b', {}, `${GOODS[k].n} ×${S.bag[k]}`), h('small', {}, GOODS[k].tip))))));
    }
    main();
  });
}
async function playEvents(B, ev, disp) {
  for (const e of ev) {
    const t0 = performance.now();
    try { await animEv(B, e, disp); } catch (err) { console.warn(err); }
    const left = evMs(e) - (performance.now() - t0);
    if (left > 0) await sleep(left);
  }
}
// 招式飞出去的那枚书法印
const SKILL_GLYPH = { quip: '言', grace: '礼', cite: '典', debate: '辩' };
// Skill cut-in: when our side lands a skill, a vermilion band with gold edges sweeps across with the caster's half-length
// portrait and the skill name. Shown for the first cast of a fight, every skill that costs 才气, and every quick answer;
// skipped with reduced motion, in auto-play, and for anyone without an AI portrait.
const cutSeen = new WeakSet();
async function cutIn(B, e) {
  const u = unitOf(B, e.u);
  if (!u || u.side !== 'a' || reduceMotion() || AUTO.on) return;
  const sk = SKILLS[e.skill];
  if (!sk || !(e.crit || sk.mp > 0 || !cutSeen.has(B))) return;
  const c = u.peer || u.id === 'me' ? null : CAST[u.id];
  const who = c ? c.art : 'me', rank = c ? c.rank : u.rank ?? S.rank;
  const pic = porImg(who, e.crit ? 'happy' : 'calm', { crop: true, rank });
  if (!pic) return;
  cutSeen.add(B);
  const el = h('div', { class: `k-cut${e.crit ? ' crit' : ''}`, 'aria-hidden': 'true' },
    h('div', { class: 'k-cut-in' },
      h('div', { class: 'k-cut-band' }),
      h('div', { class: 'k-cut-por', html: pic }),
      h('div', { class: 'k-cut-tx' }, h('small', {}, u.name), h('b', { style: `--n:${[...skName(B, e)].length}` }, skName(B, e)), e.crit ? h('i', {}, '速答') : null)));
  app.append(el);
  sfx('whoosh');
  await sleep(760);
  setTimeout(() => el.remove(), 400);
}
async function animEv(B, e, disp) {
  const set = t => { const d = disp.get(t.id); if (!d) return; if (t.hp != null) d.hp = t.hp; if (t.mp != null) d.mp = t.mp; };
  const upd = () => { for (const u of B.units) { const d = disp.get(u.id); if (d) W.bars(u.id, d.hp, u.mhp, d.mp, u.mmp); } };
  const u = unitOf(B, e.u);
  if (e.mp != null && disp.get(e.u)) disp.get(e.u).mp = e.mp;
  if (e.line) { W.say(e.u, `${e.line[0]}\n${e.line[1]}`, 2300); sayEn(e.line[0], u && u.side === 'e' ? u.voice || 'ai' : 'me'); await sleep(1000); }
  switch (e.k) {
    case 'cast': case 'atk': case 'dodge': {
      const col = e.k === 'cast' ? (DOMAINS[(ITEMS[e.id] || {}).d] || DOMAINS[SKILLS[e.skill].d[0]]).color : '#8e44ad';
      // cut to the reverse angle: from behind the one about to be hit, onto the one who acts (under the skill cut-in, if any)
      if (W.battleCam) W.battleCam('act', e.u, e.t[0] && e.t[0].id);
      if (e.k === 'cast') await cutIn(B, e);
      else if (!reduceMotion()) await sleep(220); // a breath after the cut before she moves
      W.text(e.u, e.k === 'cast' ? `${skName(B, e)}${e.crit ? ' · 速答' : ''}` : e.n, e.crit ? 'skill crit' : 'skill');
      const glyph = e.k === 'cast' ? SKILL_GLYPH[e.skill] || '言' : '哼';
      const back = await W.dash(e.u, e.t[0] && e.t[0].id);
      sfx('whoosh');
      await Promise.all(e.t.map((t, i) => sleep(i * 80).then(() => W.orb(e.u, t.id, col, glyph))));
      for (const t of e.t) { if (e.k === 'dodge') { W.dodge(t.id); W.text(t.id, '闪过了', 'miss'); } else { W.hit(t.id, t.n, { crit: e.crit, ko: t.ko }); set(t); } }
      if (e.k === 'dodge') sfx('dodge');
      else sfx(e.crit ? 'crit' : e.k === 'cast' ? 'hit' : 'hurt');
      if (e.t.some(t => t.ko)) setTimeout(() => sfx('ko'), 260);
      if (back) back();
      break;
    }
    case 'heal': for (const t of e.t) W.orb(e.u, t.id, '#6fd39a', e.t.length > 1 ? '针' : '礼'); await sleep(380); for (const t of e.t) { W.heal(t.id, t.n); set(t); } sfx('heal'); break;
    case 'miss': W.wobble(e.u); W.text(e.u, '答错 · 招式落空', 'miss'); break;
    case 'guard': W.guard(e.u); W.text(e.u, '端庄自持', 'skill'); sfx('guard'); break;
    case 'item': W.heal(e.t[0].id, e.t[0].n, `${GOODS[e.item].n} +${e.t[0].n}`); set(e.t[0]); sfx('reward'); break;
    case 'flee': W.text(e.u, '先撤了', 'skill'); break;
    case 'stun': W.wobble(e.u); W.text(e.u, '哑口无言', 'miss'); break;
    case 'accuse': W.say(e.u, plain(B.duels[e.i].foe[0]), 2000); break;
    case 'rebut': {
      const d = B.duels[e.i];
      if (e.ok && W.battleCam) W.battleCam('act', e.u, e.t[0] && e.t[0].id);
      if (e.ok) { W.say(e.u, d.counter[0] ? plain(d.counter[0]) : fmt(d.counter[1]), 2400); if (d.counter[0]) sayEn(d.counter[0], 'me'); await W.orb(e.u, e.t[0].id, '#e9b43c', '驳'); W.hit(e.t[0].id, e.t[0].n, { crit: true, ko: e.t[0].ko }); set(e.t[0]); sfx('crit'); if (e.t[0].ko) setTimeout(() => sfx('ko'), 260); }
      else W.text(e.u, '没驳倒', 'miss');
      break;
    }
    case 'sting': W.text(e.u, '指控得逞', 'skill'); for (const t of e.t) { W.hit(t.id, t.n); set(t); } sfx('hurt'); break;
    default: break;
  }
  upd();
}
async function results(def, out, log) {
  let gain = '';
  if (out === 'win') {
    const exp = (def.exp || 0) + log.ok * 2;
    S.silver += def.silver || 0;
    S.stats.battles += 1;
    gainExp(exp);
    gain = `经验 +${exp} · 银两 +${def.silver || 0}`;
    sfx('reward');
  }
  const head = { win: '胜！', lose: '体面尽失', flee: '先撤了' }[out] || '结束';
  const miss = [...new Set(log.miss)].map(id => ITEMS[id]).filter(Boolean);
  const el = h('div', { class: `k-res k-bres ${out}` },
    h('div', { class: 'k-res-top' },
      h('div', { class: 'k-res-h' }, head),
      gain ? h('div', { class: 'k-res-g' }, gain) : null,
      log.n ? h('div', { class: 'k-res-s' }, `答题 ${log.n} · 答对 ${log.ok} · 速答 ${log.fast}`) : null),
    miss.length ? h('div', { class: 'k-res-m' }, h('div', { class: 'k-res-mt' }, '这几题，嬷嬷给你讲讲：'), missRows(miss)) : (log.n ? h('p', { class: 'k-hint' }, '一题没错，干净利落。') : null),
    h('button', { class: 'k-btn gold', type: 'button', 'data-go': '1' }, '继续'));
  app.append(el);
  await new Promise(res => el.querySelector('[data-go]').addEventListener('click', res));
  el.remove();
  refreshHud();
}

// ---------- 界面：头像栏、任务栏、菜单 ----------
let hud = null;
function buildHud() {
  if (hud) hud.remove();
  hud = h('div', { class: 'k-hud' },
    h('div', { class: 'k-me' }, h('div', { class: 'k-mepor' }), h('div', { class: 'k-meinfo' }, h('b', { class: 'k-mename' }), h('span', { class: 'k-melv' }), h('i', { class: 'k-exp' }, h('b')))),
    h('div', { class: 'k-quest' }, h('small', { class: 'k-qch' }), h('div', { class: 'k-goal' }),
      h('div', { class: 'k-qbtns' },
        h('button', { class: 'k-btn gold sm k-go', type: 'button', onclick: autoGo }, '前往'),
        h('button', { class: 'k-btn gold sm k-nextch', type: 'button', hidden: true, onclick: () => (S.ch === 'fin' ? finalExam() : goNextChapter()) }, '下一章'))),
    h('nav', { class: 'k-menu' },
      h('button', { type: 'button', onclick: bagView }, '行囊'),
      h('button', { type: 'button', onclick: profile }, '造诣'),
      h('button', { type: 'button', 'data-k': 'ppl', onclick: peopleView }, '人物'),
      h('button', { type: 'button', onclick: worldMap }, '舆图'),
      h('button', { type: 'button', onclick: teamView }, '组队'),
      h('button', { type: 'button', onclick: settings }, '设置')));
  app.append(hud);
  refreshHud();
}
function setHudVisible(v) { if (hud) hud.style.display = v ? '' : 'none'; }
function refreshHud() {
  if (!hud) return;
  hud.querySelector('.k-mepor').innerHTML = portrait('me', 'calm', { crop: true, rank: S.rank });
  hud.querySelector('.k-mename').textContent = meName();
  hud.querySelector('.k-melv').textContent = `Lv${S.lvl} · ${RANK_N[S.rank]} · 银 ${S.silver}`;
  hud.querySelector('.k-exp b').style.width = `${Math.min(100, (S.exp / expNeed(S.lvl)) * 100)}%`;
  const ch = curCh(), b = curBeat();
  hud.querySelector('.k-qch').textContent = ch && ch.title ? `${chapterLabel(ch)} · ${ch.title}` : '';
  const go = hud.querySelector('.k-go'), nx = hud.querySelector('.k-nextch');
  let goal = fmt(b.goal || '');
  if (b.free) {
    rollDaily();
    const n = nextChapter(S.ch);
    go.hidden = true;
    if (S.ch === 'fin') {
      goal = S.flags.ending ? `已达成结局「${ENDING_NAMES[S.flags.ending] || S.flags.ending}」。可以温书、看人物谱，或参加终局大考。` : '自由活动：温书、逛舆图';
      const can = S.flags.ending && !(S.exams[9] && S.exams[9].pass);
      nx.hidden = !can; nx.disabled = false; nx.textContent = '终局大考';
    } else {
      goal = `自由活动：温书、逛舆图（今日健忘鬼 ${S.daily.n}/3）`;
      nx.hidden = !n;
      nx.disabled = !(n && CH[n]);
      nx.textContent = n && CH[n] ? `开启${labelOf(n)}` : '下一章 · 敬请期待';
    }
  } else {
    const to = examOf(b.run), rec = to != null ? S.exams[to] : null;
    if (rec && !rec.pass && rec.tries) goal += `（温书后再考 · 上次 ${rec.best}/10）`;
    if (S.map !== S.bmap && MAPS[S.bmap]) goal += `（在${MAPS[S.bmap].n}）`;
    go.hidden = !(b.npc || b.nav || b.zone || b.ghost || S.map !== S.bmap);
    nx.hidden = true;
  }
  hud.querySelector('.k-goal').textContent = goal;
  if (W && W.has('me')) spawnMe();
}
async function autoGo() {
  if (busy || !W) return;
  const b = curBeat();
  if (b.free) return;
  sfx('tap');
  if (S.map !== S.bmap) { busy = true; try { await travel(S.bmap); } finally { busy = false; } applyBeat(); }
  let t = b.nav ? spotXZ(S.bmap, b.nav) : null;
  if (b.npc) { const p = W.pos(b.npc); if (p) t = [p.x, p.z]; }
  if (!t && b.zone) { const z = zoneXZR(b.zone); if (z) t = [z[0], z[1]]; }
  if (!t && b.ghost) { const g = [...spawned].filter(id => id.startsWith('_gh')).map(id => W.pos(id)).filter(Boolean)[0]; if (g) t = [g.x, g.z]; }
  if (!t) return;
  const ok = await W.go('me', t[0], t[1], b.npc ? 1.25 : 0);
  if (ok && b.npc && curBeat() === b && !busy) { const p = W.pos(b.npc), m = W.pos('me'); if (p && m) { W.face('me', p.x, p.z); W.face(b.npc, m.x, m.z); } talk(b.npc); }
}
function bagView() {
  sfx('tap');
  const close = modal({ title: h('span', {}, '行囊', h('em', { class: 'k-tsilver', html: `${itemIcon('silver', 'sm')}${S.silver}` })), body: h('div', { class: 'k-bag' },
    Object.entries(GOODS).map(([k, g]) => h('div', { class: `k-brow${S.bag[k] ? '' : ' none'}` }, h('span', { class: 'k-icw', html: itemIcon(k) }), h('b', {}, g.n, h('i', { class: 'k-cnt' }, `×${S.bag[k] || 0}`)), h('small', {}, g.tip))),
    h('button', { class: 'k-btn ghost', type: 'button', disabled: busy || null, onclick: () => { close(); if (!busy) { busy = true; shop().finally(() => { closeDlg(); busy = false; }); } } }, '差人去御膳房（商铺）')),
  actions: [{ label: '收起' }] });
}
// 六维图：六类题各自估出的水平（CSE 1–9 级）；虚线六边形是下一场晋封考核的难度
function radarSvg(vals, goal) {
  const n = vals.length, cx = 150, cy = 146, R = 98;
  const ang = i => -Math.PI / 2 + (i * 2 * Math.PI) / n;
  const at = (i, v) => { const r = (R * Math.max(0.15, Math.min(9, v))) / 9; return [cx + r * Math.cos(ang(i)), cy + r * Math.sin(ang(i))]; };
  const f = x => x.toFixed(1);
  const poly = vs => vs.map((v, i) => at(i, v).map(f).join(',')).join(' ');
  const ring = v => `<polygon points="${poly(vals.map(() => v))}" class="k-rd-ring"/>`;
  const spokes = vals.map((_, i) => { const [x, y] = at(i, 9); return `<line x1="${cx}" y1="${cy}" x2="${f(x)}" y2="${f(y)}" class="k-rd-spoke"/>`; }).join('');
  const dots = vals.map((v, i) => { const [x, y] = at(i, v); return `<circle cx="${f(x)}" cy="${f(y)}" r="4.6" fill="${DOMAINS[DOMAIN_ORDER[i]].color}" class="k-rd-dot"/>`; }).join('');
  const labs = DOMAIN_ORDER.map((d, i) => { const x = cx + (R + 27) * Math.cos(ang(i)), y = cy + (R + 22) * Math.sin(ang(i)); return `<text x="${f(x)}" y="${f(y - 2)}" class="k-rd-n">${DOMAINS[d].n}</text><text x="${f(x)}" y="${f(y + 14)}" class="k-rd-v">${lvTxt(vals[i])}</text>`; }).join('');
  const ticks = [3, 6, 9].map(v => { const [x, y] = at(0, v); return `<text x="${f(x + 5)}" y="${f(y + 4)}" class="k-rd-tick">${v}</text>`; }).join('');
  return `<svg viewBox="0 0 300 292" class="k-radar" aria-hidden="true"><defs><radialGradient id="k-rd-fill" cx="50%" cy="50%" r="62%"><stop offset="0" stop-color="#e2553b" stop-opacity=".6"/><stop offset="1" stop-color="#a8261a" stop-opacity=".32"/></radialGradient></defs>${[3, 6, 9].map(ring).join('')}${spokes}${goal ? `<polygon points="${poly(vals.map(() => goal))}" class="k-rd-goal"/>` : ''}<g class="k-rd-me"><polygon points="${poly(vals)}" fill="url(#k-rd-fill)" class="k-rd-area"/>${dots}</g>${labs}${ticks}</svg>`;
}
function profile() {
  sfx('tap');
  const due = dueList(S.cards, Date.now()).length;
  const acc = S.stats.n ? Math.round((S.stats.ok / S.stats.n) * 100) : 0;
  const th = avgT(), lv = Math.max(1, Math.min(9, Math.round(th)));
  const vals = DOMAIN_ORDER.map(d => S.theta[d] ?? th);
  const next = S.flags.ending ? (S.exams[9] && S.exams[9].pass ? 0 : 9) : S.rank < 8 ? S.rank + 1 : 0; // 通关后剩终局大考（CSE 9）
  const weak = DOMAIN_ORDER.reduce((a, d) => ((S.theta[d] ?? th) < (S.theta[a] ?? th) ? d : a), DOMAIN_ORDER[0]);
  const spread = Math.max(...vals) - Math.min(...vals);
  const track = [2, 3, 4, 5, 6, 7, 8].concat(S.flags.ending || S.exams[9] ? [9] : []).map(to => {
    const r = S.exams[to];
    const st = r && r.pass ? 'ok' : to === next ? 'next' : r && r.tries ? 'fail' : '';
    return h('li', { class: st, title: r && !r.pass && r.tries ? `考过 ${r.tries} 次，最好 ${r.best}/10` : null }, h('i', {}, st === 'ok' ? '✓' : st === 'fail' ? '✗' : ''), h('span', {}, to === 9 ? '终局' : RANK_N[to]));
  });
  const tiles = [['答题', S.stats.n], ['答对', `${acc}%`], ['速答', S.stats.fast], ['学过', Object.keys(S.cards).length], ['待温故', due]];
  const close = modal({ title: '洋文造诣', cls: 'wide', body: h('div', { class: 'k-prof2' },
    h('div', { class: 'k-pleft' },
      h('div', { class: 'k-radw', html: radarSvg(vals, next ? next : 0), role: 'img', 'aria-label': DOMAIN_ORDER.map((d, i) => `${DOMAINS[d].n}约 ${lvTxt(vals[i])} 级`).join('，') }),
      h('div', { class: 'k-rleg' }, h('span', { class: 'me' }, '你现在'), next ? h('span', { class: 'goal' }, `下一场考核 · CSE ${next} 级`) : null)),
    h('div', { class: 'k-pright' },
      h('div', { class: 'k-phead' },
        h('div', { class: 'k-pmed' }, h('small', {}, 'CSE'), h('b', {}, lvTxt(th)), h('small', {}, '级')),
        h('div', { class: 'k-pdesc' }, h('b', {}, meName()), h('p', {}, CSE_DESC[lv]),
          spread >= 0.3 ? h('p', { class: 'k-pweak' }, `短板：${DOMAINS[weak].n}（约 ${lvTxt(S.theta[weak])} 级）`) : null)),
      h('div', { class: 'k-ptiles' }, tiles.map(([k, v]) => h('div', {}, h('b', {}, v), h('small', {}, k)))),
      h('div', { class: 'k-rtw' }, h('small', {}, '晋封考核'), h('ol', { class: 'k-rtrack' }, track)),
      h('p', { class: 'k-hint' }, '六类题各自估水平（CSE 1–9 级），出题挑你「八成能答对」的难度。'),
      h('div', { class: 'k-acts' },
        S.place ? h('button', { class: 'k-btn ghost sm', type: 'button', onclick: () => { close(); placementReport(); } }, '殿选评语') : null,
        h('button', { class: 'k-btn gold sm', type: 'button', disabled: busy || null, onclick: () => { close(); practice(); } }, '温书一场')))),
  actions: [{ label: '收起' }] });
}
const PEOPLE = ['tang', 'tao', 'ai', 'ying', 'cui', 'qh', 'emp', 'dow', 'yi', 'qin', 'feng', 'mu', 'ash', 'env', 'lily', 'he', 'zhang', 'gong', 'fu', 'herald'];
const affLabel = v => (v <= -2 ? '敌视' : v === -1 ? '不睦' : v === 0 ? '平平' : v <= 2 ? '友善' : v <= 4 ? '亲近' : '生死之交');
// Relationship graph: you in the middle, line colour = how they feel about you; strangers are silhouettes tagged with their chapter
// Two hand-checked layouts (tools: scratch relcheck): wide boxes are 100 x 74, phones get a tall 100 x 136 box.
// Each point is the centre of that person's portrait; the name hangs below it.
const REL_POS = {
  me: [50, 36], emp: [50, 8], qh: [36, 10], dow: [64, 10], tang: [26, 22], ying: [74, 22], ai: [9, 30], cui: [91, 30],
  tao: [23, 50], yi: [77, 50], he: [8, 50], qin: [92, 50], env: [25, 64], ash: [37, 64], lily: [50, 64], zhang: [62, 64], feng: [74, 64], mu: [88, 64],
};
const REL_POS_TALL = {
  me: [50, 60], emp: [50, 8], qh: [28, 12], dow: [72, 12], tang: [30, 37], ying: [70, 37], ai: [9, 49], cui: [91, 49],
  he: [8, 72], qin: [92, 72], tao: [25, 78], yi: [75, 78], lily: [57, 94], ash: [33, 107], env: [17, 116], mu: [72, 107], feng: [88, 113], zhang: [48, 120],
};
const REL_SHORT = { ash: '艾夫人', env: '艾爵士', zhang: '张阁老', feng: '冯通事' };
const REL_EDGES = [['emp', 'qh', '帝后'], ['emp', 'dow', '母子'], ['yi', 'mu', '兄妹'], ['yi', 'qin', '主仆'], ['ying', 'cui', '主仆'], ['ash', 'env', '夫妻'], ['ash', 'lily', '母女'], ['mu', 'feng', '门下']];
const affCol = a => (a >= 3 ? '#c8402f' : a >= 1 ? '#df8a68' : a === 0 ? '#bba98a' : a === -1 ? '#7d8a99' : '#4f5a6a');
function relGraph(onPick) {
  const NS = 'http://www.w3.org/2000/svg', tall = matchMedia('(max-width: 560px)').matches;
  const POS = tall ? REL_POS_TALL : REL_POS, H = tall ? 136 : 74;
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 100 ${H}`); svg.setAttribute('preserveAspectRatio', 'none'); svg.setAttribute('class', 'k-rel-lines'); svg.setAttribute('aria-hidden', 'true');
  const line = ([x1, y1], [x2, y2], col, w, dash) => {
    const l = document.createElementNS(NS, 'line');
    for (const [k, v] of Object.entries({ x1, y1, x2, y2, stroke: col, 'stroke-width': w, 'vector-effect': 'non-scaling-stroke', 'stroke-linecap': 'round' })) l.setAttribute(k, v);
    if (dash) l.setAttribute('stroke-dasharray', dash);
    svg.append(l);
  };
  const met = id => id === 'me' || S.met.includes(id);
  const tags = [];
  for (const [a, b, t] of REL_EDGES) if (met(a) && met(b)) {
    line(POS[a], POS[b], '#cdb894', 1.2, '3 3');
    tags.push(h('i', { class: 'k-rtag', 'data-seg': [...POS[a], ...POS[b]].join(',') }, t));
  }
  for (const id of Object.keys(POS)) if (id !== 'me' && met(id)) { const a = S.aff[id] || 0; line(POS.me, POS[id], affCol(a), 1.4 + Math.min(4, Math.abs(a)) * 0.8, a <= -2 ? '5 4' : null); }
  const nodes = Object.entries(POS).map(([id, [x, y]]) => {
    const c = id === 'me' ? { n: meName(), art: 'me' } : CAST[id];
    if (!c) return null;
    const known = met(id), a = S.aff[id] || 0;
    const art = known ? portrait(c.art, id !== 'me' && a < 0 ? 'stern' : 'calm', { crop: true, ...(id === 'me' ? { rank: S.rank } : {}) }) : portrait(c.art, 'calm', { crop: true });
    return h('button', { type: 'button', class: `k-rn${known ? '' : ' unmet'}${id === 'me' ? ' me' : ''}`, style: `left:${x}%;top:${(y / H) * 100}%;--ring:${id === 'me' ? 'var(--gold)' : known ? affCol(a) : '#cfc4b0'}`, disabled: id === 'me' || null, onclick: () => onPick(id) },
      h('span', { class: 'k-rp', html: art }),
      h('span', { class: 'k-rl' },
        h('b', {}, known ? (id === 'me' ? RANK_N[S.rank] : REL_SHORT[id] || c.n) : '？？？'),
        h('small', {}, id === 'me' ? '你' : known ? affLabel(a) : [labelOf(c.from), h('i', {}, '登场')])));
  });
  const el = h('div', { class: `k-rel${tall ? ' tall' : ''}`, style: `aspect-ratio: 100 / ${H}` }, svg, tags, nodes);
  // A relation tag sits on its dashed line; slide it along the line until it clears every face and name, else hide it.
  const fit = () => {
    const box = el.getBoundingClientRect();
    if (!box.width || !tags.length) return;
    const solid = [...el.querySelectorAll('.k-rp, .k-rl b, .k-rl small')].map(e => e.getBoundingClientRect());
    for (const tag of tags) {
      const [ax, ay, bx, by] = tag.dataset.seg.split(',').map(Number);
      let ok = false;
      for (const t of [0.5, 0.42, 0.58, 0.34, 0.66]) {
        tag.style.left = `${ax + (bx - ax) * t}%`; tag.style.top = `${((ay + (by - ay) * t) / H) * 100}%`;
        const r = tag.getBoundingClientRect();
        if (!solid.some(q => r.left < q.right + 2 && r.right > q.left - 2 && r.top < q.bottom + 1 && r.bottom > q.top - 1)) { ok = true; break; }
      }
      tag.style.visibility = ok ? '' : 'hidden';
    }
  };
  if (window.ResizeObserver) new ResizeObserver(fit).observe(el);
  else requestAnimationFrame(fit);
  return el;
}
function personCard(id, fates) {
  const c = CAST[id];
  if (!c) return null;
  const known = S.met.includes(id);
  const a = S.aff[id] || 0;
  if (!known) return h('div', { class: 'k-pc unmet', 'data-id': id }, h('div', { class: 'k-pp', html: c.art ? portrait(c.art, 'calm', { crop: true }) : '' }), h('b', {}, '？？？'), h('small', {}, `${labelOf(c.from)}登场`));
  return h('div', { class: 'k-pc', 'data-id': id },
    h('div', { class: 'k-pp', html: c.art ? portrait(c.art, a < 0 ? 'stern' : 'calm', { crop: true }) : '' }),
    h('b', {}, c.n, h('small', {}, ` ${c.title || ''}`)),
    h('div', { class: 'k-aff' }, h('i', {}, h('b', { style: { left: a >= 0 ? '33.33%' : `${((a + 3) / 9) * 100}%`, width: `${(Math.abs(a) / 9) * 100}%`, background: a >= 0 ? '#c8402f' : '#5d6a7a' } })), h('span', {}, `${affLabel(a)}（${a > 0 ? '+' : ''}${a}）`)),
    h('p', {}, c.bio || ''),
    (fates[id] || []).map(t => h('p', { class: 'k-pfate' }, `· ${t}`)));
}
function peopleView() {
  sfx('tap');
  hud && hud.querySelector('[data-k="ppl"]').classList.remove('dot');
  const fates = {};
  for (const id of CHAPTER_ORDER) for (const f of (CH[id] && CH[id].fate) || []) { const v = S.flags[f.flag]; if (v != null && f.v && f.v[v] != null) (fates[f.who] = fates[f.who] || []).push(fmt(f.v[v])); }
  const met = PEOPLE.filter(id => S.met.includes(id)).length;
  const detail = h('div', { class: 'k-rdet' }, h('p', { class: 'k-hint' }, '点一个人，看她（他）的来历和命运。连线越粗越红，情分越深；灰蓝虚线是结了怨；剪影是还没见过的人。'));
  const graph = relGraph(id => { detail.innerHTML = ''; detail.append(personCard(id, fates)); });
  const cards = h('div', { class: 'k-ppl', hidden: true }, PEOPLE.map(id => personCard(id, fates)));
  const tabs = h('div', { class: 'k-rtabs' });
  const tab = (k, label) => h('button', { type: 'button', class: k === 'g' ? 'on' : '', onclick: e => {
    tabs.querySelectorAll('button').forEach(b => b.classList.toggle('on', b === e.currentTarget));
    graph.hidden = detail.hidden = k !== 'g'; cards.hidden = k === 'g';
  } }, label);
  tabs.append(tab('g', '关系图'), tab('c', '人物卡'));
  modal({ title: `人物谱 ${met}/${PEOPLE.length}`, cls: 'wide', body: h('div', {}, tabs, graph, detail, cards), actions: [{ label: '收起', kind: 'primary' }] });
}
function worldMap() {
  sfx('tap');
  const b = curBeat();
  const list = MAP_ORDER.filter(id => MAPS[id] && (id !== 'lenggong' || S.maps.includes(id)));
  const close = modal({ title: '舆图', cls: 'wide', body: h('div', {},
    h('p', { class: 'k-hint' }, '每过一场晋封考核，就能去更多的宫殿。点开放的地方可以直接过去。'),
    h('div', { class: 'k-wmap' }, list.map(id => {
      const m = MAPS[id], open = S.maps.includes(id), here = S.map === id, quest = !b.free && S.bmap === id;
      return h('button', { class: `k-wcard${open ? '' : ' lock'}${here ? ' here' : ''}`, type: 'button', disabled: !open || here || busy || null, onclick: async () => {
        close();
        if (busy) return;
        busy = true;
        try { await travel(id); } finally { busy = false; }
        applyBeat();
      } },
      h('span', { class: 'k-wth' }, h('img', { src: `assets/maps/${id}.webp`, alt: '', loading: 'lazy', decoding: 'async', onerror: e => e.currentTarget.remove() }),
        open ? null : h('i', { class: 'k-wlock', html: LOCK_SVG })),
      h('span', { class: 'k-wtx' }, h('b', {}, open ? m.n.split(' · ').map((t, i) => [i ? ' · ' : null, h('span', { class: 'k-nw' }, t)]) : '？？？'), h('small', {}, open ? m.en : `${m.unlock}开放`), open ? h('p', {}, m.blurb) : null),
      here ? h('i', { class: 'k-tagx' }, '你在这里') : quest ? h('i', { class: 'k-tagx q' }, '任务') : null);
    }))), actions: [{ label: '收起' }] });
}
// 致谢（按《人工智能生成合成内容标识办法》注明 AI 生成的美术和配音）
const CREDITS = '致谢：部分美术由 AI 生成（Z-Image-Turbo、BiRefNet 等开源模型）；英文配音由 AI 合成（Kokoro-82M，Apache-2.0）。乐器录音（古筝、竖笛、锣鼓）来自 Versilian Community Sample Library（CC0）。字体 Ma Shan Zheng、Noto Serif SC、EB Garamond（SIL OFL 1.1）；3D 引擎 three.js（MIT）。人物与剧情均为原创。';
// Segmented choice (replaces a native select): one pill per option, the chosen one in palace red
function seg(opts, isOn, set, label) {
  return h('span', { class: 'k-pick', role: 'radiogroup', 'aria-label': label }, opts.map(([v, n]) => h('button', {
    type: 'button', role: 'radio', 'aria-checked': String(isOn(v)), class: isOn(v) ? 'on' : null,
    onclick: e => {
      set(v); save(); sfx('tap');
      for (const b of e.currentTarget.parentNode.children) { const on = b === e.currentTarget; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); }
    } }, n)));
}
function settings() {
  sfx('tap');
  const row = (k, label, sub, after) => h('label', { class: 'k-set' }, h('span', {}, h('b', {}, label), sub ? h('small', {}, sub) : null), h('input', { type: 'checkbox', checked: S.set[k] || null, onchange: e => { S.set[k] = e.target.checked; if (k === 'bgm') (S.set.bgm ? startBgm() : stopBgm()); if (after) after(); save(); } }));
  const close = modal({ title: '设置', body: h('div', {},
    row('sfx', '音效'), row('bgm', '背景乐'), row('voice', '自动朗读英文台词'), row('relax', '从容模式', '答题时间放宽一半'), row('calm', '减弱震屏与闪光', '打斗时镜头更稳，挨打只泛淡色'),
    row('hq', '高画质', '阴影、光晕更细腻；手机发烫时可关', () => { S.set.hqSet = true; if (W && W.setQuality) W.setQuality(S.set.hq ? 'high' : 'low'); }),
    h('div', { class: 'k-set' }, h('span', {}, h('b', {}, '朗读语速')), seg([[0.8, '慢'], [1, '正常'], [1.15, '快']], v => (S.set.rate ?? 1) === v, v => { S.set.rate = v; }, '朗读语速')),
    h('div', { class: 'k-set' }, h('span', {}, h('b', {}, '台词难度'), h('small', {}, '默认跟着位分和水平走')), seg([['auto', '自动'], ['1', '基础'], ['2', '提高'], ['3', '熟练']], v => String(S.set.tier ?? 'auto') === v, v => { S.set.tier = v; }, '台词难度')),
    row('review', '评审试玩', '考核自动通过，可以直接选章看剧情（给审稿、试玩用）', () => { close(); settings(); }),
    S.set.review ? h('button', { class: 'k-btn ghost', type: 'button', disabled: busy || null, onclick: () => { close(); chapterSelect(); } }, '选章试玩') : null,
    gallery().length || seenCgs().length ? h('button', { class: 'k-btn ghost', type: 'button', onclick: () => { close(); galleryView(); } }, '图鉴：结局与剧情插画') : null,
    h('p', { class: 'k-hint k-credits' }, CREDITS)),
  actions: [{ label: '重新进宫', onClick: confirmNew }, { label: '好', kind: 'primary' }] });
}
// 评审：直接跳到某一章（前面各章算作已过，位分、等级补到该章的起点）
function chapterSelect() {
  const close = modal({ title: '选章试玩（评审）', cls: 'wide', body: h('div', { class: 'k-chsel' }, CHAPTER_ORDER.filter(id => CH[id]).map(id => {
    const c = CH[id];
    return h('button', { type: 'button', onclick: () => { close(); jumpTo(id); } }, h('b', {}, `${chapterLabel(c)} · ${c.title}`), h('small', {}, c.intro || ''));
  })), actions: [{ label: '收起' }] });
}
// 跳章时，前面各章的抉择按「中间路线」补上（只补没设过的），后面章节的台词、人物命运才接得上。
// 键 = 需要这些旗标的那一章（即：设旗标那章的下一章起都要补）。
const JUMP_FLAGS = {
  ch2: { fate: 'rules', street: 'best' },
  ch3: { feng2: 'rules', clock: 'ok', yi2: 'humble', ash2: 'polite' },
  ch4: { dow3: 'neutral', cui3: 1, half3: 1 },
  ch5: { feng4: 'testify', route4: 'emperor' },
  ch6: { ying5: 'neutral', lily5: 1, toast5: 'plain' },
  fin: { yi6: 'rules', tang6: 'loyal' },
};
const JUMP_AFF = { ch2: { qh: 1 }, ch3: { tang: 2, ash: 1 }, ch4: { dow: 1 }, ch5: { tang: 3, ash: 2, cui: 1 }, ch6: { ash: 3 }, fin: { qh: 2 } };
async function jumpTo(id) {
  if (busy) return;
  $('.k-title') && $('.k-title').remove();
  await whenReady(() => {});
  const i = CHAPTER_ORDER.indexOf(id);
  for (const prev of CHAPTER_ORDER.slice(0, i)) {
    if (!S.done.includes(prev)) S.done.push(prev);
    const c = CH[prev];
    if (c) for (const m of c.maps || []) unlockMap(m, true);
  }
  for (const c of CHAPTER_ORDER.slice(1, i + 1)) {
    for (const [f, v] of Object.entries(JUMP_FLAGS[c] || {})) if (S.flags[f] === undefined) S.flags[f] = v;
    for (const [p, n] of Object.entries(JUMP_AFF[c] || {})) S.aff[p] = Math.max(S.aff[p] || 0, n);
  }
  const prevCh = CHAPTER_ORDER[i - 1];
  if (prevCh) S.rank = Math.max(S.rank, CH_PLAN[prevCh].to || 1, 1);
  if (CH_PLAN[id]) S.lvl = Math.max(S.lvl, CH_PLAN[id].lv[0]);
  if (i >= 2 && !S.party.includes('tang')) S.party.push('tang');
  for (const m of ['tao', 'ai', 'emp', 'qh', 'dow', 'herald', ...(i >= 2 ? ['tang', 'ying', 'cui', 'fu', 'gong'] : [])]) if (!S.met.includes(m)) S.met.push(m);
  S.made = true;
  if (!hud) buildHud();
  await startChapter(id);
}
async function shop() {
  await say({ s: 'fu', e: 'happy', zh: `{ADDR}来啦！御膳房的好东西，您瞧瞧。（你有银两 ${S.silver}）` });
  await new Promise(res => {
    const body = h('div', { class: 'k-bag' }, Object.entries(GOODS).map(([k, g]) => h('div', { class: 'k-brow' }, h('span', { class: 'k-icw', html: itemIcon(k) }), h('b', {}, `${g.n}（有 ${S.bag[k] || 0}）`), h('small', {}, g.tip),
      h('button', { class: 'k-btn gold sm', type: 'button', onclick: e => {
        if (S.silver < g.price) { toast('银两不够'); return; }
        S.silver -= g.price; S.bag[k] = (S.bag[k] || 0) + 1; sfx('reward');
        e.currentTarget.parentElement.querySelector('b').textContent = `${g.n}（有 ${S.bag[k]}）`;
        toast(`买了${g.n}，还剩银两 ${S.silver}`); refreshHud(); save();
      } }, `${g.price} 两`))));
    modal({ title: '御膳房', body, actions: [{ label: '走了', onClick: res }], onClose: res });
  });
}

// ---------- 组队：六位口令进同一间屋；队长一端跑对决，各人答各自水平的题 ----------
const room = { r: null, role: '', code: '', peers: [], bid: '', B: null, seq: 0, last: new Map(), px: 0, pz: 0, pm: '', joined: '' };
function teamView() {
  sfx('tap');
  if (!room.r) {
    const inp = h('input', { class: 'k-code', inputmode: 'numeric', maxlength: 6, placeholder: '六位口令' });
    const close = modal({ title: '组队', body: h('div', {},
      h('div', { class: 'k-pair' },
        h('span', { class: 'k-pairme', html: portrait('me', 'happy', { crop: true, rank: S.rank }) }),
        h('i', { class: 'k-pairknot', html: KNOT_SVG }),
        h('span', { class: 'k-pairyou' }, '？')),
      h('p', { class: 'k-hint' }, '和朋友组队，一起「捉健忘鬼」：每人答自己水平的题，一起出招。建队后把口令发给朋友，对方在这里输入就能进来。'),
      h('div', { class: 'k-joinrow' }, inp, h('button', { class: 'k-btn gold', type: 'button', onclick: () => { const c = inp.value.trim(); if (!/^\d{6}$/.test(c)) { toast('口令是六位数字'); return; } close(); enterRoom(c, 'member'); } }, '加入'))),
    actions: [{ label: '先不了' }, { label: '建队', kind: 'primary', onClick: () => enterRoom(newCode(), 'lead') }] });
    return;
  }
  const names = room.peers.map(p => `${p.isMe ? '我' : String((p.presence || {}).n || '姐妹').slice(0, 8)}${(p.presence || {}).lead ? '（队长）' : ''} Lv${(p.presence || {}).lv || '?'}`);
  modal({ title: `队伍 · 口令 ${room.code}`, body: h('div', {},
    h('p', { class: 'k-hint' }, room.r.kind === 'local' ? '现在用的是本机测试通道：同一浏览器开两个标签页可以互相看到。' : '把口令发给朋友。对方需要能打开这个页面。'),
    h('ul', { class: 'k-team' }, names.map(n => h('li', {}, n)))),
  actions: [{ label: '离队', onClick: leaveRoom }, room.role === 'lead' ? { label: '开始组队温书', kind: 'primary', onClick: startTeamBattle } : { label: '好', kind: 'primary' }] });
}
async function enterRoom(code, role) {
  try {
    room.r = await joinRoom(code);
  } catch (e) { toast('连不上组队房间'); return; }
  Object.assign(room, { role, code, bid: '', B: null, seq: 0, last: new Map(), joined: '' });
  const p = W.pos('me') || { x: 0, z: 0 };
  room.pm = S.map;
  room.r.presence({ n: meName(), r: S.rank, lv: S.lvl, x: +p.x.toFixed(2), z: +p.z.toFixed(2), m: S.map, lead: role === 'lead' ? 1 : 0 });
  room.r.onPeers(onRoomPeers);
  toast(role === 'lead' ? `建好了，口令 ${code}` : `进了队伍 ${code}`);
  if (role === 'lead') setTimeout(teamView, 300);
}
function leaveRoom() {
  if (!room.r) return;
  room.r.leave();
  for (const p of room.peers) W.remove(`pr_${p.peer}`);
  Object.assign(room, { r: null, peers: [], B: null, bid: '' });
  toast('已离队');
}
function onRoomPeers({ peers }) {
  if (!room.r) return;
  const before = new Set(room.peers.map(p => p.peer));
  room.peers = peers;
  const now = new Set();
  for (const p of peers) {
    if (p.isMe) continue;
    const pr = p.presence || {}, id = `pr_${p.peer}`;
    if (typeof pr.x !== 'number' || typeof pr.z !== 'number' || (pr.m && pr.m !== S.map)) { W.remove(id); continue; }
    now.add(p.peer);
    if (!W.has(id)) W.spawn(id, { kind: 'lady', col: RANK_ROBE[(pr.r | 0) % RANK_ROBE.length], rank: pr.r | 0, name: `${String(pr.n || '姐妹').slice(0, 8)}·队友`, x: pr.x, z: pr.z, cls: 'peer' });
    else W.go(id, pr.x, pr.z);
  }
  for (const k of before) if (!now.has(k)) W.remove(`pr_${k}`);
  if (room.role === 'lead') leaderIngest(peers);
  else memberIngest(peers);
}
// 队长：把队员的动作喂给引擎
function leaderIngest(peers) {
  if (!room.B) return;
  let changed = false;
  for (const p of peers) {
    if (p.isMe) continue;
    const a = (p.presence || {}).a;
    if (!a || a.b !== room.bid || !(a.q > (room.last.get(p.peer) || 0))) continue;
    room.last.set(p.peer, a.q);
    const u = room.B.units.find(x => x.peer === p.peer);
    if (u && bact(room.B, u.id, a)) changed = true;
  }
  if (changed) publish();
}
function packB(B) {
  const units = B.units.map(u => ({ id: u.id, side: u.side, name: u.name, kind: u.kind, col: u.col, rank: u.rank, mods: u.mods || '', old: u.old ? 1 : 0, scale: u.scale || 1, lv: u.lv, hp: u.hp, mhp: u.mhp, mp: u.mp, mmp: u.mmp, ko: u.ko ? 1 : 0, cmd: u.cmd ? 1 : 0, peer: u.peer || '' }));
  let ev = B.ev;
  const o = { units, ev, evb: B.evb, phase: B.phase, round: B.round, over: B.over || '', flee: B.flee ? 1 : 0, review: 1 };
  if (new TextEncoder().encode(JSON.stringify(o)).length > 3600) { ev = ev.map(e => ({ ...e, line: undefined })); o.ev = ev; }
  return JSON.parse(JSON.stringify(o, (k, v) => (v === null ? undefined : v)));
}
function publish() { if (room.r && room.B) room.r.presence({ B: packB(room.B), bid: room.bid }); }
async function startTeamBattle() {
  if (busy) { toast('先把手头的事办完'); return; }
  const ps = room.peers.slice(0, 4);
  if (ps.length < 2) { toast('队里还没有别人。把口令发给朋友吧'); return; }
  const def = COMMON.battles.team;
  const avgLv = Math.round(ps.reduce((s, p) => s + ((p.presence || {}).lv || 1), 0) / ps.length);
  const units = ps.map((p, i) => { const pr = p.presence || {}; const lv = pr.lv || 1; return { id: `u${i}`, side: 'a', peer: p.peer, name: String(pr.n || '姐妹').slice(0, 8), kind: 'lady', col: RANK_ROBE[(pr.r | 0) % RANK_ROBE.length], rank: pr.r | 0, lv, ...statsAt(lv), ctl: 'h' }; });
  def.foes.forEach((k, i) => {
    const f = COMMON.foes[k], c = castOf(f.cast);
    const st = foeStats(avgLv, f.role);
    units.push({ id: `e${i}`, side: 'e', lv: avgLv, ...st, mhp: Math.round(st.mhp * 1.3), kind: c.kind, col: c.col, rank: c.rank, mods: c.mods || '', old: !!c.old, acts: f.acts, lines: T(f.lines), name: `${f.name}${'甲乙丙'[i]}` });
  });
  room.bid = Math.random().toString(36).slice(2, 8);
  room.B = createBattle({ units, seed: (Math.random() * 2 ** 31) | 0, review: true, flee: true, relax: S.set.relax, now: Date.now() });
  publish();
  const mine = units.find(u => u.peer === room.r.me) || units[0];
  const timer = setInterval(() => { if (room.B && btick(room.B, Date.now())) publish(); }, 200);
  await fight('team', { get B() { return room.B; }, uid: mine.id, act: a => { if (bact(room.B, mine.id, a)) publish(); } });
  clearInterval(timer);
  setTimeout(() => { if (room.r) { room.B = null; room.r.presence({ B: null, bid: null }); } }, 4000);
}
// 队员：读队长的对决状态；轮到自己时答题，把动作放进自己的 presence
function memberIngest(peers) {
  const lead = peers.find(p => !p.isMe && (p.presence || {}).lead);
  const pr = lead ? lead.presence || {} : {};
  room.B = pr.B || null;
  if (pr.bid && pr.bid !== room.joined && room.B && room.B.phase !== 'over') {
    const mine = room.B.units.find(u => u.peer === room.r.me);
    if (!mine) return;
    if (busy) { toast('队长开始了组队温书，忙完这段就能加入'); return; }
    room.joined = pr.bid;
    room.bid = pr.bid;
    fight('team', { get B() { return room.B; }, uid: mine.id, act: a => { room.seq += 1; room.r.presence({ a: { ...a, q: room.seq, b: room.bid } }); } });
  }
}

// ---------- 本机调试 ----------
const DBG = {
  S: () => S, W: () => W, CH, AUTO, busy: () => busy, setBusy: v => { busy = !!v; }, cond, condGet, // setBusy: the lab stages a scene as a running beat would
  newBeat: () => { scriptMoved.clear(); lastShot = null; }, // lab: forget the steps of the scene staged before
  // 清空进度重开（v1/v2 存档都清掉；结局图鉴保留）
  reset: () => { noSave = true; localStorage.removeItem(KEY); localStorage.removeItem(KEY_V1); location.reload(); },
  play: steps => play(steps), runBeat, startChapter, travel, applyBeat, save, fight, examItems,
  say: st => say(st), narrate: t => narrate(t), close: () => closeDlg(), tapEnt: id => onEnt(id),
  ask: (id, o = {}) => askItemQ(ITEMS[id], o), askStory: st => askStory(st), endCard: id => endingCard({ id, def: CH.fin && CH.fin.endings && CH.fin.endings[id], rows: fateRows(CHAPTER_ORDER, true), rank: S.rank, aff: { ...S.aff } }), item: id => ITEMS[id],
  setBeat: id => { setBeat(id); applyBeat(); },
  // 跳到某章某节点（不播放）；之后可以 runBeat()
  goto: async (ch, beat) => { await jumpTo(ch); if (beat) { setBeat(beat); applyBeat(); } },
  // 自动把整章（或从当前章起一路到底）走完；返回走过的日志
  autoplay: async ({ from = null, prefs = {}, theta = 4, lose = [], chain = true, until = null } = {}) => {
    Object.assign(AUTO, { on: true, ms: 0, prefs, theta, lose, chain, log: [] });
    try {
      if (from) {
        $('.k-title') && $('.k-title').remove();
        await whenReady(() => {});
        if (!S.made) S = { ...fresh(), made: true, set: S.set };
        if (!hud) buildHud();
        await startChapter(from);
      }
      for (let guard = 0; guard < 400; guard++) {
        while (busy) await sleep(30);
        await sleep(30);
        if (busy) continue;
        const b = curBeat();
        if (until && S.ch === until) break;
        if (b.free) {
          if (S.ch === 'fin' || !chain) break;
          const nx = nextChapter(S.ch);
          if (!nx || !CH[nx]) break;
          await startChapter(nx);
          continue;
        }
        if (S.map !== S.bmap) await travel(S.bmap);
        if (b.ghost && !b.free) { await fight('ghosts'); }
        await runBeat();
      }
    } finally { AUTO.on = false; }
    return AUTO.log;
  },
};

// ---------- 启动 ----------
if (window.claude && window.claude.hot && window.claude.hot.ready) window.claude.hot.ready(boot);
else boot((window.claude && window.claude.hot && window.claude.hot.data) || {});
setTimeout(() => { if (!booted) boot({}); }, 1500);

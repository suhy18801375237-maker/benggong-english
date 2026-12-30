// 联机：六位宫门令牌 = 一个房间。优先用 Claude 页面的实时房间（room 能力）；
// 不可用时退回同一浏览器多标签页之间的 BroadcastChannel，方便本机测试。
// 同步方式：房主一端跑对局，把整份状态放进自己的 presence；其他人把「动作队列」放进自己的 presence。

const use = () => (window.claude && typeof window.claude.use === 'function' ? window.claude.use('room') : Promise.resolve(null));
let roomNs = null;
let roomTried = null;
export function roomCapability() {
  if (!roomTried) roomTried = Promise.race([use(), new Promise(r => setTimeout(() => r(null), 8000))]).then(r => (roomNs = r || null)).catch(() => null);
  return roomTried;
}

export const newCode = () => String(Math.floor(100000 + Math.random() * 900000));

// ---------- 本机退路：BroadcastChannel ----------
function localRoom(code) {
  const me = Math.random().toString(36).slice(2, 10);
  const ch = new BroadcastChannel(`benggong-${code}`);
  const others = new Map(); // peer -> {presence, seen, updatedAt}
  let mine = {};
  const fns = new Set();
  let snap = [];
  const rebuild = () => {
    snap = Object.freeze([{ peer: me, isMe: true, sameTab: true, presence: mine, updatedAt: Date.now(), by: null, kind: 'viewer', guest: false },
      ...[...others].map(([peer, o]) => ({ peer, isMe: false, sameTab: false, presence: o.presence, updatedAt: o.updatedAt, by: null, kind: 'viewer', guest: false }))]);
    return snap;
  };
  const notify = (joined = [], left = [], updated = []) => { const peers = rebuild(); fns.forEach(f => f({ peers, joined, left, updated })); };
  const post = (type) => ch.postMessage({ type, from: me, presence: mine });
  ch.onmessage = e => {
    const m = e.data || {};
    if (m.from === me) return;
    if (m.type === 'bye') { if (others.delete(m.from)) notify([], [{ peer: m.from }]); return; }
    const had = others.has(m.from);
    others.set(m.from, { presence: m.presence || {}, seen: Date.now(), updatedAt: Date.now() });
    if (m.type === 'hello') post('p');
    notify(had ? [] : [{ peer: m.from }], [], had ? [{ peer: m.from }] : []);
  };
  const beat = setInterval(() => {
    post('p');
    const now = Date.now();
    const gone = [...others].filter(([, o]) => now - o.seen > 7000).map(([p]) => p);
    gone.forEach(p => others.delete(p));
    if (gone.length) notify([], gone.map(peer => ({ peer })));
  }, 2000);
  const bye = () => post('bye');
  addEventListener('pagehide', bye);
  post('hello');
  return {
    kind: 'local', me, code,
    presence(patch) {
      mine = { ...mine };
      for (const [k, v] of Object.entries(patch)) { if (v === null) delete mine[k]; else mine[k] = v; }
      post('p');
      notify([], [], [{ peer: me }]);
      return Promise.resolve();
    },
    peers: () => snap.length ? snap : rebuild(),
    onPeers(fn) { fns.add(fn); queueMicrotask(() => fn({ peers: rebuild(), joined: rebuild(), left: [], updated: [] })); return () => fns.delete(fn); },
    connected: () => true,
    leave() { clearInterval(beat); bye(); removeEventListener('pagehide', bye); ch.close(); fns.clear(); return Promise.resolve(); },
  };
}

// ---------- Claude 实时房间 ----------
async function claudeRoom(ns, code) {
  const R = await ns.join(`bg-${code}`);
  let me = null;
  const fns = new Set();
  const findMe = peers => { const m = peers.find(p => p.isMe && p.sameTab); if (m) me = m.peer; };
  const off = R.onPeers(change => { findMe(change.peers); fns.forEach(f => f(change)); }, err => { fns.forEach(f => f({ peers: R.peers(), joined: [], left: [], updated: [], error: err && err.code })); });
  findMe(R.peers());
  return {
    kind: 'claude', code,
    get me() { return me; },
    presence: patch => R.presence(patch),
    peers: () => R.peers(),
    onPeers(fn) { fns.add(fn); return () => fns.delete(fn); },
    connected: () => R.connected(),
    leave() { off(); fns.clear(); return R.leave(); },
  };
}

export async function joinRoom(code) {
  const ns = await roomCapability();
  if (ns && typeof ns.join === 'function') {
    try { return await claudeRoom(ns, code); } catch (e) { /* 退回本机 */ }
  }
  if (typeof BroadcastChannel === 'function') return localRoom(code);
  throw new Error('no-room');
}

// presence 上限 4 KiB：状态过大时先砍日志和事件
export function packState(S) {
  let s = S;
  let j = JSON.stringify(s);
  if (j.length > 3500) { s = { ...S, log: S.log.slice(-2), ev: S.ev.slice(-3) }; j = JSON.stringify(s); }
  return s;
}

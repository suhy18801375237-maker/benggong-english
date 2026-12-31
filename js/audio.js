// 声音：英文朗读（先用预录的 Kokoro 角色语音，没录的句子再用 Claude 语音能力，最后退回浏览器 speechSynthesis）、
// 跟读识别、音效、古筝风背景乐
import { voiceKey, isDynamic } from './voicekey.js';
import { VOICE_KEYS } from './voice_data.js';
import { SAMPLES } from './samples_data.js';
let tts = null;
let dict = null;
let ctx = null;
let getS = () => ({ sfx: true, bgm: true, rate: 1, accent: 'gb' });
const dictHandlers = {};
const stateListeners = new Set();
let speaking = false;

// 角色 → 语音
const VOICES = { ying: 'glassy', cui: 'airy', me: 'rounded', herald: 'buttery', emp: 'buttery', qh: 'rounded', ai: 'rounded', tao: 'airy', fu: 'buttery', gong: 'airy', lady: 'glassy', p_tang: 'airy', p_yuan: 'glassy', p_ling: 'rounded', p_zheng: 'glassy',
  dow: 'rounded', yi: 'glassy', qin: 'buttery', feng: 'buttery', mu: 'buttery', ash: 'glassy', env: 'buttery', lily: 'airy', he: 'buttery', zhang: 'buttery' };
const MALE = new Set(['emp', 'herald', 'fu', 'qin', 'feng', 'mu', 'env', 'he', 'zhang']);
const PITCH = { ying: 1.12, cui: 1.25, me: 1.05, herald: 0.85, emp: 0.8, qh: 0.95, ai: 0.9, tao: 1.3, fu: 1.0, gong: 1.1, lady: 1.0, p_tang: 1.18, p_yuan: 1.06, p_ling: 1.22, p_zheng: 0.98,
  dow: 0.86, yi: 1.0, qin: 1.12, feng: 1.0, mu: 0.78, ash: 1.08, env: 0.84, lily: 1.42, he: 0.9, zhang: 0.74 };

export function bindSettings(fn) { getS = fn; }
export const hasDictation = () => !!dict;
export const canSpeak = () => !!tts || ('speechSynthesis' in window);
export const onSpeakState = fn => { stateListeners.add(fn); return () => stateListeners.delete(fn); };
const emit = v => { speaking = v; duckFor('speech', v); stateListeners.forEach(f => f(v)); };

export async function initCaps({ dictation = true } = {}) {
  const use = window.claude && typeof window.claude.use === 'function' ? n => window.claude.use(n) : null;
  if (!use) return;
  use('tts').then(t => {
    tts = t || null;
    if (tts) tts.onState(({ state }) => emit(state === 'speaking'));
  }).catch(() => { tts = null; });
  if (dictation) use('dictation').then(d => {
    dict = d || null;
    if (dict) {
      dict.onPartial(e => dictHandlers.partial && dictHandlers.partial(e));
      dict.onFinal(e => dictHandlers.final && dictHandlers.final(e));
      dict.onState(e => dictHandlers.state && dictHandlers.state(e));
      document.dispatchEvent(new CustomEvent('caps-changed'));
    }
  }).catch(() => { dict = null; });
}

// ---------- 朗读 ----------
let voiceList = [];
function loadVoices() {
  if (!('speechSynthesis' in window)) return;
  voiceList = speechSynthesis.getVoices().filter(v => /^en/i.test(v.lang));
}
if ('speechSynthesis' in window) {
  loadVoices();
  speechSynthesis.addEventListener?.('voiceschanged', loadVoices);
}
function pickVoice(who) {
  const want = getS().accent === 'us' ? /en[-_]US/i : /en[-_]GB/i;
  const pool = voiceList.filter(v => want.test(v.lang));
  const list = pool.length ? pool : voiceList;
  if (!list.length) return null;
  const female = /female|samantha|serena|kate|karen|moira|tessa|fiona|victoria|susan|libby|sonia|zira|aria|jenny/i;
  const male = /male|daniel|arthur|oliver|alex|fred|george|ryan|guy|david/i;
  const wantMale = MALE.has(who);
  const re = wantMale ? male : female;
  const natural = list.filter(v => /google|natural|premium|enhanced/i.test(v.name));
  return (natural.find(v => re.test(v.name)) || list.find(v => re.test(v.name)) || natural[0] || list[0]);
}
function fallbackSpeak(lines, inSeq) {
  if (!('speechSynthesis' in window)) return Promise.resolve();
  speechSynthesis.cancel();
  return new Promise(resolve => {
    let left = lines.length;
    if (!inSeq) emit(true);
    lines.forEach((l, i) => {
      const u = new SpeechSynthesisUtterance(l.text);
      const v = pickVoice(l.who);
      if (v) { u.voice = v; u.lang = v.lang; } else u.lang = getS().accent === 'us' ? 'en-US' : 'en-GB';
      u.rate = Math.max(0.6, Math.min(1.4, (getS().rate || 1) * 0.95));
      u.pitch = PITCH[l.who] || 1;
      const done = () => { left -= 1; if (left <= 0) { if (!inSeq) emit(false); resolve(); } };
      u.onend = done;
      u.onerror = done;
      speechSynthesis.speak(u);
    });
  });
}

// ---------- 预录语音：一个复用的 <audio>（第一次在点击里解锁，之后 iOS 也能接着播），变速不变调 ----------
const clipEl = typeof Audio === 'function' ? new Audio() : null;
let clipTok = null, clipUnlocked = false;
if (clipEl) clipEl.preload = 'auto';
const clipUrl = l => (l && !isDynamic(l.text) && VOICE_KEYS.has(voiceKey(l.who, l.text)) ? `assets/voice/${voiceKey(l.who, l.text)}.mp3` : null);
export const hasClip = (text, who = 'me') => !!clipUrl({ text, who });
function silentWav() { // 0.05 秒静音 WAV，用来在第一次点击时解锁 <audio>
  const n = 1200, b = new ArrayBuffer(44 + n * 2), v = new DataView(b), w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 24000, true); v.setUint32(28, 48000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
  return URL.createObjectURL(new Blob([b], { type: 'audio/wav' }));
}
function unlockClip() {
  if (!clipEl || clipUnlocked || !VOICE_KEYS.size) return;
  clipUnlocked = true;
  try { clipEl.src = silentWav(); const p = clipEl.play(); if (p && p.catch) p.catch(() => { clipUnlocked = false; }); } catch { clipUnlocked = false; }
}
const clipBad = new Set(); // 这次会话里加载失败的文件（例如某个部署没带语音包），之后直接用合成语音
function playClip(url) { // → true 播完；false 没播成（文件缺失、被拦），调用方改用合成语音
  return new Promise(res => {
    const el = clipEl;
    let t = null, started = false;
    const done = ok => { el.onended = el.onerror = el.onplaying = null; clearTimeout(t); res(ok); };
    el.onplaying = () => { started = true; };
    el.onended = () => done(true);
    el.onerror = () => { clipBad.add(url); done(false); };
    el.src = url;
    const r = Math.max(0.6, Math.min(1.4, getS().rate || 1));
    el.playbackRate = r; el.defaultPlaybackRate = r;
    el.preservesPitch = el.webkitPreservesPitch = el.mozPreservesPitch = true;
    t = setTimeout(() => done(started), 30000); // 兜底：卡住也别把剧情挂死
    try { const p = el.play(); if (p && p.catch) p.catch(() => done(false)); } catch { done(false); }
  });
}
async function playSeq(arr) {
  const tok = clipTok = {};
  emit(true);
  for (const l of arr) {
    if (clipTok !== tok) return;
    const u = clipUrl(l);
    const ok = u && !clipBad.has(u) ? await playClip(u) : false;
    if (!ok && clipTok === tok) await speakTTS([l], true);
  }
  if (clipTok === tok) { clipTok = null; emit(false); }
}

export function stopSpeech() {
  clipTok = null;
  if (clipEl) { try { clipEl.pause(); } catch { /* 已停 */ } }
  try { tts && tts.stop(); } catch (e) { /* ignore */ }
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  emit(false);
}

// lines: 字符串，或 [{text, who}]。有预录的句子播录音，没有的用合成语音补上
export function speak(lines, who = 'me') {
  const arr = (Array.isArray(lines) ? lines : [{ text: lines, who }]).filter(l => l && l.text);
  if (!arr.length) return Promise.resolve();
  if (clipEl && arr.some(l => { const u = clipUrl(l); return u && !clipBad.has(u); })) { stopSpeech(); return playSeq(arr); }
  return speakTTS(arr);
}
function speakTTS(arr, inSeq) {
  const rate = getS().rate || 1;
  if (tts) {
    const payload = arr.length === 1
      ? tts.speak(arr[0].text, { voice: VOICES[arr[0].who] || 'airy', rate, language: 'en' })
      : tts.speak(arr.map(l => ({ text: l.text, voice: VOICES[l.who] || 'airy', rate, language: 'en' })));
    return Promise.resolve(payload).catch(e => {
      const code = e && e.code;
      if (code === 'not_granted' || code === 'unavailable' || code === 'capability_disabled' || code === 'capability_removed') {
        tts = null;
        return fallbackSpeak(arr, inSeq);
      }
      if (code === 'busy' || code === 'rate_limited') return fallbackSpeak(arr, inSeq);
      return undefined;
    });
  }
  return fallbackSpeak(arr, inSeq);
}
export const isSpeaking = () => speaking;

// ---------- 跟读（Claude 听写能力；必须在点击里同步调用） ----------
export function startDictation({ partial, final, state, error }) {
  if (!dict) return false;
  stopSpeech();
  duckFor('dict', true);
  dictHandlers.partial = partial;
  dictHandlers.final = final;
  dictHandlers.state = state;
  try {
    Promise.resolve(dict.start()).catch(e => { duckFor('dict', false); error && error(e); });
  } catch (e) {
    duckFor('dict', false);
    error && error(e);
    return false;
  }
  return true;
}
export function stopDictation() {
  duckFor('dict', false);
  if (!dict) return Promise.resolve();
  return Promise.resolve(dict.stop()).catch(() => {});
}

// ---------- 音效 ----------
function ac() {
  if (!ctx) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    ctx = new C();
  }
  if (ctx.state === 'suspended') ctx.resume();
  loadSamples(ctx);
  return ctx;
}
export function unlockAudio() { ac(); unlockClip(); }

// ---------- recorded instruments: Dan Tranh zither plucks and percussion from the CC0 Versilian Community
// Sample Library, two small MP3 sprites (tools/audio/build_samples.py). Fetched once audio is unlocked; until
// they are decoded, or if they never load, the synthesised voices below play instead.
let SMP = null, smpTry = null;
function prepSprite(buf, s) {
  // find each clip's attack again in the decoded audio, so decoders that keep the MP3 encoder delay still line up
  const d = buf.getChannelData(0), sr = buf.sampleRate;
  const at = (off, len) => {
    const a = Math.max(0, Math.floor((off - 0.04) * sr)), e = Math.min(d.length, Math.floor((off + Math.min(len, 0.3)) * sr));
    let pk = 0, k = a;
    for (let j = a; j < e; j++) pk = Math.max(pk, Math.abs(d[j]));
    while (k < e && Math.abs(d[k]) < pk * 0.05) k++;
    return Math.max(0, k / sr - s.pre);
  };
  const out = { buf };
  if (s.notes) {
    out.notes = s.notes.map(([off, len, hz]) => [at(off, len), len, hz]);
    // each string plays the recorded note nearest in pitch (at most a semitone away inside B2..B5)
    out.byStr = STR.map(f => out.notes.reduce((b, n) => (Math.abs(Math.log(f / n[2])) < Math.abs(Math.log(f / b[2])) ? n : b)));
  }
  if (s.hits) out.hits = Object.fromEntries(Object.entries(s.hits).map(([k, [off, len]]) => [k, [at(off, len), len]]));
  if (s.loops) {
    // recorder notes: find each attack by the builder's own rule and move the clip and its loop by the difference
    // (the loop end repeats 20 ms of audio around the loop start, so a few milliseconds off still wrap cleanly)
    const det = t0 => {
      const a = Math.max(0, Math.floor((t0 - 0.04) * sr)), e = Math.min(d.length, Math.floor((t0 + 0.3) * sr));
      let pk = 0, k = a;
      for (let j = a; j < e; j++) pk = Math.max(pk, Math.abs(d[j]));
      while (k < e && Math.abs(d[k]) < pk * 0.25) k++;
      return k / sr;
    };
    out.loops = s.loops.map(([off, len, hz, ls, le, at0]) => { const sh = Math.max(-0.03, Math.min(0.03, det(off) - at0)); return [off + sh, len, hz, ls, le]; });
    out.byStr = STR.map(f => out.loops.reduce((b, n) => (Math.abs(Math.log(f / n[2])) < Math.abs(Math.log(f / b[2])) ? n : b)));
  }
  return out;
}
function loadSamples(c) {
  if (smpTry || !c || typeof fetch !== 'function') return smpTry;
  smpTry = Promise.all(Object.entries(SAMPLES).map(async ([k, s]) => {
    const r = await fetch(s.src);
    if (!r.ok) throw new Error(s.src + ' ' + r.status);
    const ab = await r.arrayBuffer();
    const buf = await new Promise((res, rej) => c.decodeAudioData(ab, res, rej));
    return [k, prepSprite(buf, s)];
  })).then(list => { SMP = Object.fromEntries(list); return SMP; }, e => { console.warn('recorded instruments did not load; synthesised voices stay', e); return null; });
  return smpTry;
}
// one recorded hit from the percussion sprite: gain v, optional fade-out after dur seconds
function hit(c, out, key, t, v, dur = 0) {
  const P = SMP && SMP.perc, h = P && P.hits[key];
  if (!h) return false;
  const s = c.createBufferSource(), g = c.createGain();
  s.buffer = P.buf;
  g.gain.setValueAtTime(v, t);
  if (dur && dur < h[1]) g.gain.setTargetAtTime(0, t + dur, 0.06);
  s.connect(g).connect(out);
  s.start(t, h[0], h[1]);
  return true;
}

function env(g, t0, a, peak, dec) {
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(peak, t0 + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + a + dec);
}
function osc(type, f, t0, a, peak, dec, dest) {
  const c = ctx;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t0);
  env(g, t0, a, peak, dec);
  o.connect(g).connect(dest || c.destination);
  o.start(t0);
  o.stop(t0 + a + dec + 0.05);
  return o;
}
function bell(f, t0, peak = 0.12, dec = 1.2) {
  osc('sine', f, t0, 0.004, peak, dec);
  osc('sine', f * 2.76, t0, 0.003, peak * 0.35, dec * 0.5);
  osc('sine', f * 5.4, t0, 0.002, peak * 0.12, dec * 0.25);
}
function noise(t0, dur, peak, freq = 1200, q = 0.8) {
  const c = ctx;
  const len = Math.floor(c.sampleRate * dur);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = c.createBufferSource();
  src.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  f.Q.value = q;
  const g = c.createGain();
  g.gain.value = peak;
  src.connect(f).connect(g).connect(c.destination);
  src.start(t0);
}
function gongAt(t, k = 1) {
  if (hit(ctx, ctx.destination, k >= 0.8 ? 'gong' : 'gongs', t, 0.5 * k)) return;
  [55, 110, 165.5, 232].forEach((f, i) => osc('sine', f, t, 0.01, [0.22, 0.14, 0.07, 0.04][i] * k, 3.2 - i * 0.5));
  noise(t, 0.4, 0.06 * k, 400, 0.5);
}
// 一阵风声：带通噪声扫频（出招、闪身）
function whoosh(t, f0, f1, dur, peak) {
  const n = env2(ctx, ctx.destination, t, dur * 0.35, 0, dur * 0.65, peak, 'bandpass', f0, 1.4);
  n.f.frequency.setValueAtTime(f0, t);
  n.f.frequency.exponentialRampToValueAtTime(f1, t + dur);
}

export function sfx(name) {
  if (!getS().sfx) return;
  if (!ac()) return;
  const t = ctx.currentTime + 0.01;
  switch (name) {
    case 'tap': osc('triangle', 880, t, 0.002, 0.08, 0.06); break;
    case 'page': noise(t, 0.16, 0.18, 2400, 0.6); break;
    case 'right': bell(784, t, 0.1, 0.8); bell(1175, t + 0.09, 0.08, 1.0); break;
    case 'wrong': osc('triangle', 196, t, 0.004, 0.16, 0.22); osc('sine', 147, t + 0.06, 0.004, 0.12, 0.3); break;
    case 'reward': [523, 659, 784, 1047, 1319].forEach((f, i) => bell(f, t + i * 0.09, 0.08, 1.2)); break;
    case 'gong': gongAt(t); break;
    case 'hit': noise(t, 0.12, 0.3, 900, 1.2); osc('square', 220, t, 0.002, 0.05, 0.12); break;
    case 'crit': {
      noise(t, 0.14, 0.36, 800, 1.1);
      const o = osc('sine', 150, t, 0.003, 0.22, 0.32); o.frequency.exponentialRampToValueAtTime(55, t + 0.3);
      bell(1568, t + 0.02, 0.06, 0.6);
      break;
    }
    case 'hurt': { const o = osc('sine', 180, t, 0.004, 0.18, 0.35); o.frequency.exponentialRampToValueAtTime(70, t + 0.35); break; }
    case 'whoosh': whoosh(t, 420, 2400, 0.24, 0.14); break;
    case 'dodge': whoosh(t, 1600, 5200, 0.16, 0.08); break;
    case 'guard': bell(587, t, 0.07, 0.7); bell(880, t + 0.025, 0.05, 0.6); noise(t, 0.05, 0.1, 3200, 2); break;
    case 'heal': [784, 988, 1175, 1568].forEach((f, i) => bell(f, t + i * 0.07, 0.045, 0.9)); break;
    case 'ko': { const o = osc('triangle', 320, t, 0.004, 0.12, 0.6); o.frequency.exponentialRampToValueAtTime(65, t + 0.55); noise(t + 0.08, 0.3, 0.14, 260, 0.7); break; }
    case 'win': case 'lose': {
      const out = ctx.createGain();
      out.gain.value = 0.34;
      out.connect(ctx.destination);
      if (name === 'win') {
        gliss(ctx, out, 5, 14, t, 0.5, 0.55);
        zheng(ctx, out, 15, t + 0.58, 0.75, { vib: 0.012 });
        zheng(ctx, out, 5, t + 0.58, 0.5);
        gongAt(t + 0.56, 0.6);
      } else {
        zheng(ctx, out, 14, t, 0.6);
        zheng(ctx, out, 12, t + 0.3, 0.55, { fall: true });
        zheng(ctx, out, 9, t + 0.66, 0.65, { vib: 0.014 });
        zheng(ctx, out, 4, t + 0.66, 0.45);
      }
      break;
    }
    case 'unlock': [587, 740, 880].forEach((f, i) => bell(f, t + i * 0.12, 0.07, 0.9)); break;
    case 'tick': osc('square', 1400, t, 0.001, 0.025, 0.03); break;
    default: break;
  }
}

// ---------- 环境声：宫里的鸟（birds.js 经 world3d 报上来；v 0–1 按远近，pan -1–1 左右）----------
// 正在念台词时不出声，免得盖过英文；音效开关关着也不出声
export function ambient(name, v = 1, pan = 0, n = 1) {
  if (!getS().sfx || speaking || !(v > 0.02)) return;
  if (!ctx || ctx.state !== 'running') return; // 玩家还没点过屏幕时不出声，也不在这里新建声音环境
  const c = ctx, t = c.currentTime + 0.02, r = Math.random, out = c.createGain();
  out.gain.value = Math.min(1, v) * 0.85;
  if (c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = Number.isFinite(pan) ? Math.max(-1, Math.min(1, pan)) : 0; out.connect(p).connect(c.destination); }
  else out.connect(c.destination);
  const tone = (t0, f, f1, dur, peak, type = 'sine', dest = out) => {
    const o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t0);
    o.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + Math.min(0.03, dur * 0.15));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(dest);
    o.start(t0);
    o.stop(t0 + dur + 0.02);
  };
  switch (name) {
    case 'flutter': case 'flitter': { // 一群飞起来：每只一串短促的扑翅声，越拍越轻，一只接一只；小鸟拍得快、声音尖
      const small = name === 'flitter', k = Math.max(1, Math.min(8, n | 0));
      for (let b = 0; b < k; b++) {
        const t0 = t + (b === 0 ? 0 : 0.05 + r() * 0.35), rate = small ? 15 + r() * 4 : 9 + r() * 4, m = 7 + Math.floor(r() * 5), f0 = small ? 2000 + r() * 800 : 900 + r() * 700;
        for (let i = 0; i < m; i++) env2(c, out, t0 + i / rate + (r() - 0.5) * 0.01, 0.004, 0, small ? 0.03 : 0.045, (small ? 0.08 : 0.15) * (1 - i / m) ** 1.4 + 0.004, 'bandpass', f0 * (1 + i * 0.02), 1.1);
        if (!small) env2(c, out, t0, 0.01, 0, 0.12, 0.06, 'lowpass', 320, 0.7);
      }
      break;
    }
    case 'coo': { // pigeon 的「咕——咕咕」：两个差 21 Hz 的正弦叠在一起发颤，先扬后落，再滤掉高频
      const f = 380 + r() * 60, lp = c.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 900; lp.connect(out);
      for (let j = 0, reps = r() < 0.5 ? 2 : 1; j < reps; j++) for (const df of [0, 21]) {
        const t0 = t + j * 0.7, o = c.createOscillator(), g = c.createGain();
        o.frequency.setValueAtTime(f + df, t0);
        o.frequency.linearRampToValueAtTime((f + df) * 1.1, t0 + 0.18);
        o.frequency.linearRampToValueAtTime((f + df) * 0.92, t0 + 0.5);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(0.032, t0 + 0.07);
        g.gain.setValueAtTime(0.032, t0 + 0.3);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.55);
        o.connect(g).connect(lp);
        o.start(t0);
        o.stop(t0 + 0.6);
      }
      break;
    }
    case 'chirp': { // 麻雀：几声很短的高音，往下滑
      for (let i = 0, m = 2 + Math.floor(r() * 4), t0 = t; i < m; i++, t0 += 0.07 + r() * 0.06) { const f = 3400 + r() * 1300; tone(t0, f, f * (0.62 + r() * 0.15), 0.06, 0.03); }
      break;
    }
    case 'step': { // the player's footsteps, kept very quiet: n = +1 platform shoes, +2 snow, +4 left foot
      const pot = n & 1, snow = n & 2, side = n & 4 ? 1 : 0.94;
      if (snow) {
        for (let i = 0, m = 5 + Math.floor(r() * 4); i < m; i++) env2(c, out, t + i * 0.012 + r() * 0.01, 0.002, 0, 0.02 + r() * 0.02, 0.006 + r() * 0.008, 'bandpass', 2200 + r() * 2200, 1.4);
        env2(c, out, t, 0.004, 0, 0.07, 0.012, 'lowpass', 220, 0.7);
      } else if (pot) {
        const f = (1150 + r() * 120) * side;
        tone(t, f, f * 0.86, 0.045, 0.016, 'sine');
        tone(t, f * 2.7, f * 2.3, 0.02, 0.004, 'sine');
        env2(c, out, t, 0.001, 0, 0.018, 0.007, 'bandpass', 2600, 1.6);
      } else {
        env2(c, out, t, 0.004, 0, 0.05, 0.007, 'bandpass', 1500 * side, 0.8);
        env2(c, out, t, 0.003, 0, 0.04, 0.012, 'lowpass', 160, 0.7);
      }
      break;
    }
    case 'meow': case 'mrrp': { // palace cat: a sawtooth voice through two moving formants, mouth opening /m/ -> /a/ -> /u/
      const trill = name === 'mrrp', dur = trill ? 0.26 + r() * 0.08 : 0.5 + r() * 0.28, f0 = (trill ? 380 : 470) * (0.88 + r() * 0.26);
      const o = c.createOscillator(), g = c.createGain(), b1 = c.createBiquadFilter(), b2 = c.createBiquadFilter(), lp = c.createBiquadFilter(), g2 = c.createGain();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(f0, t);
      o.frequency.linearRampToValueAtTime(f0 * (trill ? 1.35 : 1.55), t + dur * 0.35);
      o.frequency.linearRampToValueAtTime(f0 * (trill ? 1.2 : 0.9), t + dur);
      b1.type = 'bandpass'; b1.Q.value = 3.2; b2.type = 'bandpass'; b2.Q.value = 4.5; lp.type = 'lowpass'; lp.frequency.value = 3600;
      for (const [f, a, mid, end] of [[b1.frequency, 520, 1150, 680], [b2.frequency, 1300, 2500, 1050]]) {
        f.setValueAtTime(a, t); f.linearRampToValueAtTime(mid, t + dur * 0.3); f.linearRampToValueAtTime(end, t + dur);
      }
      g2.gain.value = 0.55;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(trill ? 0.05 : 0.075, t + 0.06);
      g.gain.linearRampToValueAtTime(trill ? 0.055 : 0.085, t + dur * 0.4);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      if (trill) { // the rolled r: a fast tremolo on the voice
        const lfo = c.createOscillator(), lg = c.createGain(), dc = c.createGain();
        lfo.frequency.value = 24 + r() * 6; lg.gain.value = 0.5; dc.gain.value = 0.5;
        lfo.connect(lg).connect(dc.gain); o.connect(dc);
        lfo.start(t); lfo.stop(t + dur + 0.05);
        dc.connect(b1); dc.connect(b2);
      } else { o.connect(b1); o.connect(b2); }
      b1.connect(g); b2.connect(g2).connect(g); g.connect(lp).connect(out);
      o.start(t); o.stop(t + dur + 0.05);
      env2(c, out, t + 0.02, 0.05, dur * 0.4, 0.12, 0.006, 'bandpass', 3200, 1.2); // a little breath
      break;
    }
    case 'purr': { // a contented purr: low noise pulsing about 26 times a second, breathing in and out twice
      const f = c.createBiquadFilter(), g = c.createGain(), am = c.createGain(), lfo = c.createOscillator(), lg = c.createGain(), s = c.createBufferSource();
      s.buffer = noiseBuf(c); s.loop = true;
      f.type = 'lowpass'; f.frequency.value = 380; f.Q.value = 1.4;
      lfo.frequency.value = 24 + r() * 5; lg.gain.value = 0.5; am.gain.value = 0.5;
      lfo.connect(lg).connect(am.gain);
      g.gain.setValueAtTime(0.0001, t);
      for (let i = 0; i < 2; i++) { const t0 = t + i * 0.9; g.gain.exponentialRampToValueAtTime(0.09, t0 + 0.3); g.gain.exponentialRampToValueAtTime(0.02, t0 + 0.85); }
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.9);
      s.connect(f).connect(am).connect(g).connect(out);
      s.start(t, r() * 0.5); s.stop(t + 2); lfo.start(t); lfo.stop(t + 2);
      break;
    }
    case 'caw': { // 乌鸦：sawtooth 过两个带通，声音发扁，音高往下掉
      const b1 = c.createBiquadFilter(), b2 = c.createBiquadFilter();
      b1.type = 'bandpass'; b1.frequency.value = 1300; b1.Q.value = 2.2; b1.connect(out);
      b2.type = 'bandpass'; b2.frequency.value = 2500; b2.Q.value = 3; b2.connect(out);
      for (let i = 0, m = 1 + Math.floor(r() * 3); i < m; i++) { const f = 470 + r() * 80; tone(t + i * 0.42, f, f * 0.8, 0.3, 0.09, 'sawtooth', b1); tone(t + i * 0.42, f, f * 0.8, 0.3, 0.05, 'sawtooth', b2); }
      break;
    }
    default: break;
  }
  setTimeout(() => { try { out.disconnect(); } catch { /* 已经断开了 */ } }, 4500);
}

// ---------- 乐器：都只用 Web Audio 现场合成，不加载任何音频文件 ----------
// 古筝 D 调定弦：21 根弦，D2 到 D6 的五声音阶。宫调（D）、羽调（B）、商调（E）都在这套弦上
const STR = (() => { const o = [73.416, 82.407, 92.499, 110, 123.471], a = []; for (let k = 0; a.length < 21; k++) for (const f of o) if (a.length < 21) a.push(f * 2 ** k); return a; })();
const NOISE = new WeakMap();
function noiseBuf(c) {
  let b = NOISE.get(c);
  if (!b) {
    b = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    NOISE.set(c, b);
  }
  return b;
}
// 滤过的噪声，带起音-保持-释放包络（鼓皮、钹、气声、风声）
function env2(c, out, t, a, hold, rel, peak, type, freq, q = 0.8) {
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  s.buffer = noiseBuf(c);
  s.loop = true;
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + a);
  if (hold > 0) g.gain.setValueAtTime(peak, t + a + hold);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + rel);
  s.connect(f).connect(g).connect(out);
  s.start(t, Math.random() * 0.8);
  s.stop(t + a + hold + rel + 0.05);
  return { s, f, g };
}
// 卡普拉斯-斯特朗拨弦：靠近琴码弹（亮），低音弦余音长、高音弦短，尾巴淡出不爆音
const KS = new WeakMap();
function ksBuf(c, i, vr = 0) {
  let m = KS.get(c);
  if (!m) KS.set(c, m = new Map());
  const key = i * 2 + vr;
  if (m.has(key)) return m.get(key);
  const f = STR[i], sr = c.sampleRate, S = 0.3;
  const t60 = Math.min(5.5, Math.max(2.2, 6 * Math.sqrt(146.8 / f)));
  const len = Math.floor(sr * Math.min(4, t60 * 0.75)), p = Math.max(2, Math.round(sr / f - S));
  const rho = Math.pow(10, -3 / (t60 * f));
  const buf = c.createBuffer(1, len, sr), d = buf.getChannelData(0);
  const ex = new Float32Array(p);
  let mean = 0;
  for (let k = 0; k < p; k++) { ex[k] = Math.random() * 2 - 1; mean += ex[k]; }
  mean /= p;
  const pp = Math.max(1, Math.round(p * 0.13));
  for (let k = 0; k < p; k++) d[k] = (ex[k] - mean) - 0.8 * (ex[(k - pp + p) % p] - mean);
  for (let k = p; k < len; k++) { const a = d[k - p], b = k - p - 1 >= 0 ? d[k - p - 1] : a; d[k] = rho * ((1 - S) * a + S * b); }
  let pk = 0;
  for (let k = 0; k < Math.min(len, p * 6); k++) pk = Math.max(pk, Math.abs(d[k]));
  const fl = Math.floor(sr * 0.04);
  for (let k = 0; k < len; k++) d[k] /= pk || 1;
  for (let k = 0; k < fl; k++) d[len - 1 - k] *= k / fl;
  const e = { buf, tune: f * (p + S) / sr }; // 整数周期带来的音准误差，播放时用速率补回
  m.set(key, e);
  return e;
}
// 古筝一拨。o.bend 按滑（弹下一根弦再按上来），o.fall 回滑（按着弹、松手落回），o.vib 揉弦，o.cut 提前止音
// recorded pluck once the samples are in: the note nearest the string, retuned with playbackRate (which also
// carries the bends, falls and vibrato); strings below B2 use the B2 recording slowed down
const Z_GAIN = 0.55;
function zheng(c, out, i, t, v, o = {}) {
  i = Math.max(0, Math.min(STR.length - 1, i));
  const Z = SMP && SMP.zheng;
  if (!Z) { zhengKS(c, out, i, t, v, o); return; }
  const si = o.bend && i > 0 ? i - 1 : i, n = Z.byStr[si], u = STR[si] / n[2];
  const s = c.createBufferSource(), r = s.playbackRate, g = c.createGain();
  s.buffer = Z.buf;
  if (si !== i) {
    r.setValueAtTime(u, t);
    r.setValueAtTime(u, t + 0.05);
    r.exponentialRampToValueAtTime(u * STR[i] / STR[si], t + 0.2);
  } else if (o.fall && i < STR.length - 1) {
    const k = u * STR[i + 1] / STR[i];
    r.setValueAtTime(k, t);
    r.setValueAtTime(k, t + 0.07);
    r.exponentialRampToValueAtTime(u, t + 0.22);
  } else r.setValueAtTime(u, t);
  g.gain.setValueAtTime(v * Z_GAIN, t);
  if (o.cut) g.gain.setTargetAtTime(0, t + o.cut, 0.025);
  s.connect(g).connect(out);
  if (o.vib) {
    const l = c.createOscillator(), lg = c.createGain();
    l.frequency.value = 5 + Math.random();
    lg.gain.setValueAtTime(0, t);
    lg.gain.setValueAtTime(0, t + 0.2);
    lg.gain.linearRampToValueAtTime(o.vib * u, t + 0.55);
    l.connect(lg).connect(r);
    l.start(t);
    l.stop(t + n[1] / Math.min(u, 1) + 0.1);
  }
  s.start(t, n[0], n[1]);
  if (o.cut) s.stop(t + o.cut + 0.2);
}
function zhengKS(c, out, i, t, v, o = {}) {
  const s = c.createBufferSource(), r = s.playbackRate, g = c.createGain();
  const si = o.bend && i > 0 ? i - 1 : i, kb = ksBuf(c, si, o.vr || 0), u = kb.tune;
  if (si !== i) {
    r.setValueAtTime(u, t);
    r.setValueAtTime(u, t + 0.05);
    r.exponentialRampToValueAtTime(u * STR[i] / STR[si], t + 0.2);
  } else if (o.fall && i < STR.length - 1) {
    const k = u * STR[i + 1] / STR[i];
    r.setValueAtTime(k, t);
    r.setValueAtTime(k, t + 0.07);
    r.exponentialRampToValueAtTime(u, t + 0.22);
  } else {
    r.setValueAtTime(u * 1.005, t); // 起音略高再回落，像真弦
    r.setTargetAtTime(u, t + 0.01, 0.07);
  }
  s.buffer = kb.buf;
  g.gain.setValueAtTime(v, t);
  if (o.cut) g.gain.setTargetAtTime(0, t + o.cut, 0.025);
  s.connect(g).connect(out);
  if (o.vib) {
    const l = c.createOscillator(), lg = c.createGain();
    l.frequency.value = 5 + Math.random();
    lg.gain.setValueAtTime(0, t);
    lg.gain.setValueAtTime(0, t + 0.2);
    lg.gain.linearRampToValueAtTime(o.vib, t + 0.55);
    l.connect(lg).connect(r);
    l.start(t);
    l.stop(t + s.buffer.duration);
  }
  s.start(t);
  if (o.cut) s.stop(t + o.cut + 0.2);
}
// 摇指：同一根弦快速轮拨
function trem(c, out, i, t, dur, v, rate = 13) {
  const n = Math.max(3, Math.floor(dur * rate));
  for (let k = 0; k < n; k++) {
    const sw = Math.sin(Math.PI * (k + 1) / (n + 1));
    zheng(c, out, i, t + k / rate + (Math.random() - 0.5) * 0.006, v * (k % 2 ? 0.7 : 0.85) * (0.65 + 0.35 * sw), k === n - 1 ? {} : { cut: 1 / rate + 0.012, vr: k % 2 });
  }
}
// 刮奏（花指）：一串弦从 a 扫到 b
function gliss(c, out, a, b, t, dur, v) {
  const n = Math.abs(b - a), dir = Math.sign(b - a) || 1;
  for (let k = 0; k <= n; k++) {
    const x = k / Math.max(1, n);
    zheng(c, out, a + dir * k, t + dur * Math.pow(x, 1.15), v * (0.4 + 0.6 * x) * (0.9 + Math.random() * 0.2));
  }
}
// Xiao line on a recorded bass recorder (VCSL): the nearest recorded note (at most a semitone away), looped for
// long notes, darkened, with the player's scoop up into the note, a vibrato that arrives late and a puff of breath
const X_GAIN = 4.4; // matches the synthesised line it replaces (offline render of the sad mood, within 0.5 dB)
function xiaoS(c, out, X, i, t, dur, v) {
  const f = STR[i], n = X.byStr[i], u = f / n[2], rel = Math.min(0.35, dur * 0.4), end = t + dur + rel * 1.6;
  const s = c.createBufferSource(), r = s.playbackRate, g = c.createGain(), lp = c.createBiquadFilter();
  s.buffer = X.buf;
  s.loop = true;
  s.loopStart = n[0] + n[3];
  s.loopEnd = n[0] + n[4];
  r.setValueAtTime(u * 0.981, t);
  r.setTargetAtTime(u, t, 0.045);
  lp.type = 'lowpass';
  lp.frequency.value = Math.min(3400, f * 4.2);
  lp.Q.value = 0.3;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(v * X_GAIN, t + 0.05);
  g.gain.setValueAtTime(v * X_GAIN, t + dur);
  g.gain.setTargetAtTime(0.0001, t + dur, rel / 3.5);
  s.connect(lp).connect(g).connect(out);
  if (dur > 0.5) {
    const l = c.createOscillator(), lg = c.createGain();
    l.frequency.value = 4.8 + Math.random() * 0.6;
    lg.gain.setValueAtTime(0, t);
    lg.gain.setValueAtTime(0, t + Math.min(0.45, dur * 0.4));
    lg.gain.linearRampToValueAtTime(u * 0.007, t + Math.min(1, dur * 0.8));
    l.connect(lg).connect(r);
    l.start(t);
    l.stop(end);
  }
  s.start(t, n[0]);
  s.stop(end);
  env2(c, lp, t, 0.01, 0, 0.1, v * 0.1, 'bandpass', f * 3, 2);
}
// 洞箫：正弦和两条弱泛音，气声、下方滑入、迟到的颤音
function xiao(c, out, i, t, dur, v) {
  if (SMP && SMP.xiao) { xiaoS(c, out, SMP.xiao, i, t, dur, v); return; }
  const f = STR[i], g = c.createGain(), lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = Math.min(4200, f * 5);
  lp.Q.value = 0.4;
  const a = Math.min(0.22, dur * 0.3), rel = Math.min(0.4, dur * 0.4), end = t + dur + rel + 0.05;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(v, t + a);
  g.gain.linearRampToValueAtTime(v * 0.8, t + Math.max(a + 0.02, dur * 0.65));
  g.gain.linearRampToValueAtTime(v * 0.86, t + dur);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur + rel);
  g.connect(lp).connect(out);
  const vib = c.createOscillator(), vg = c.createGain();
  vib.frequency.value = 4.6 + Math.random() * 0.6;
  vg.gain.setValueAtTime(0, t);
  vg.gain.setValueAtTime(0, t + Math.min(0.4, dur * 0.4));
  vg.gain.linearRampToValueAtTime(14, t + Math.min(0.95, dur * 0.8));
  vib.connect(vg);
  for (const [h, k] of [[1, 1], [2, 0.16], [3, 0.06]]) {
    const o = c.createOscillator(), og = c.createGain();
    o.frequency.value = f * h;
    o.detune.setValueAtTime(-35, t);
    o.detune.setTargetAtTime(0, t, 0.05);
    vg.connect(o.detune);
    og.gain.value = k;
    o.connect(og).connect(g);
    o.start(t);
    o.stop(end);
  }
  vib.start(t);
  vib.stop(end);
  env2(c, lp, t, 0.01, 0, 0.12, v * 0.22, 'bandpass', f * 3, 2); // 吹口的气声
  env2(c, lp, t, a, Math.max(0, dur - a), rel, v * 0.05, 'bandpass', f * 2.2, 1.2);
}
// recorded drum: mallet tom hits by loudness (the two loudest alternate), a soft bass-drum boom under accents
let tomRR = 0;
function drum(c, out, t, v) { // 堂鼓
  if (SMP && SMP.perc) {
    const k = v >= 0.3 ? ((tomRR ^= 1) ? 'tom3' : 'tom4') : v >= 0.22 ? 'tom2' : 'tom1';
    hit(c, out, k, t, v * 1.15);
    if (v >= 0.36) hit(c, out, 'bd1', t, v * 0.5);
    return;
  }
  const o = c.createOscillator(), g = c.createGain();
  o.frequency.setValueAtTime(170, t);
  o.frequency.exponentialRampToValueAtTime(64, t + 0.13);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(v, t + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.48);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + 0.5);
  env2(c, out, t, 0.002, 0, 0.05, v * 0.3, 'lowpass', 1600, 0.7);
}
function block(c, out, t, v) { // 梆子
  if (hit(c, out, v > 0.1 ? 'blk1' : 'blk2', t, v * 1.6)) return;
  const o = c.createOscillator(), g = c.createGain();
  o.type = 'triangle';
  o.frequency.value = 1180;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(v, t + 0.002);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + 0.09);
  env2(c, out, t, 0.001, 0, 0.02, v * 0.4, 'bandpass', 2600, 3);
}
function cymbal(c, out, t, v, dur = 1.2) { // 钹
  if (hit(c, out, dur >= 1 ? 'cym' : 'cyms', t, v * 1.4, dur * 1.6)) return;
  env2(c, out, t, 0.003, 0, dur, v, 'highpass', 5200, 0.7);
  env2(c, out, t, 0.003, 0, dur * 0.6, v * 0.6, 'bandpass', 8200, 2.5);
}
function cricket(c, out, t, v) { // 夜里的蛐蛐
  let dest = out;
  if (c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = Math.random() * 1.6 - 0.8; p.connect(out); dest = p; }
  const f = 4200 + Math.random() * 600, n = 3 + Math.floor(Math.random() * 3);
  for (let k = 0; k < n; k++) {
    const tk = t + k * 0.045, o = c.createOscillator(), g = c.createGain();
    o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, tk);
    g.gain.exponentialRampToValueAtTime(v, tk + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, tk + 0.03);
    o.connect(g).connect(dest);
    o.start(tk);
    o.stop(tk + 0.04);
  }
}
// 殿堂混响：现场生成的衰减噪声当脉冲响应，越往后越暗
function makeVerb(c, secs = 2.6) {
  const sr = c.sampleRate, len = Math.floor(sr * secs), ir = c.createBuffer(2, len, sr);
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch);
    let lp = 0;
    for (let k = 0; k < len; k++) {
      const t = k / sr;
      if (t < 0.012) continue;
      lp += (0.85 - 0.7 * (t / secs)) * ((Math.random() * 2 - 1) - lp);
      d[k] = lp * Math.exp(-6.9 * t / secs);
    }
  }
  const cv = c.createConvolver();
  cv.buffer = ir;
  return cv;
}

// ---------- 背景乐：白天宫调、夜里羽调（箫和筝一问一答）、对决商调加堂鼓 ----------
// 每段 8 小节，按「起承转合」写：起（停在属音）、承（同一开头，落回主音）、转（换音区）、合（再落主音）
const DAY_P = [[1, 1, 1, 1, 2, 2], [1.5, 0.5, 1, 1, 3, -1], [0.5, 0.5, 1, 2, 1, 1, 2], [1, 0.5, 0.5, 2, 1, 1, 2], [2, 1, 1, 1.5, 0.5, 2]];
const NIGHT_P = [[2, 1, 1, 4], [1.5, 0.5, 2, 3, -1], [3, 1, 2, -2], [2, 2, 3, -1], [1, 1, 2, 4]];
const BATTLE_P = [[0.5, 0.5, 1, 0.5, 0.5, 1, 1, 1, 2], [0.75, 0.25, 0.5, 0.5, 1, 1, 0.5, 0.5, 1, 2], [1, 0.5, 0.5, 1, 1, 0.5, 0.5, 0.5, 0.5, 2], [0.5, 0.5, 0.5, 0.5, 1, 1, 2, 2]];
// lo/hi 旋律音区，ante 半终止音，cons 全终止音，root 低音（主、属、下属），都是弦号
const MOODS = {
  day: { bpm: 72, lo: 10, hi: 18, ante: [13, 16], cons: [15, 10], root: [5, 3, 4], pats: DAY_P, wet: 0.32, tone: 6800, vol: 1, inst: 'zzzz', gl: 0.45 },
  night: { bpm: 54, lo: 8, hi: 16, ante: [12, 11], cons: [9, 14], root: [4, 2, 1], pats: NIGHT_P, wet: 0.48, tone: 3800, vol: 0.95, inst: 'xzxz', gl: 0.2 },
  battle: { bpm: 132, lo: 11, hi: 19, ante: [14, 13], cons: [11, 16], root: [6, 4, 5], pats: BATTLE_P, wet: 0.16, tone: 8500, vol: 0.8, inst: 'zzzz', gl: 0.7 },
  // 剧情配乐：紧张（对峙、阴谋）、哀伤（病榻、冷宫）、庄严（殿选、太和殿）
  tense: { bpm: 96, lo: 8, hi: 15, ante: [11, 10], cons: [8, 12], root: [4, 2, 3], pats: BATTLE_P, wet: 0.3, tone: 3600, vol: 0.72, inst: 'xzxz', gl: 0.35 },
  sad: { bpm: 48, lo: 7, hi: 14, ante: [10, 9], cons: [8, 11], root: [3, 1, 2], pats: NIGHT_P, wet: 0.55, tone: 3000, vol: 0.85, inst: 'xxxx', gl: 0.15 },
  grand: { bpm: 80, lo: 11, hi: 20, ante: [15, 18], cons: [15, 12], root: [5, 4, 6], pats: DAY_P, wet: 0.4, tone: 8800, vol: 1, inst: 'zzzz', gl: 0.6 },
};
const BGM_VOL = 0.16;
// 旋律走向：多级进、偶尔跳进，跳完往回补；最后两步一定级进落到目标音
function walk(n, s0, tgt, lo, hi) {
  const out = [s0];
  let s = s0, last = 0, same = 0;
  for (let k = 1; k < n; k++) {
    const left = n - 1 - k;
    let nx;
    if (left === 0) nx = tgt;
    else if (left === 1) nx = tgt + (s > tgt ? 1 : s < tgt ? -1 : (Math.random() < 0.5 ? 1 : -1));
    else {
      let d = Math.abs(last) >= 2 && Math.random() < 0.6 ? -Math.sign(last) : [-3, -2, -2, -1, -1, -1, 0, 1, 1, 1, 2, 2, 3][Math.floor(Math.random() * 13)];
      if (d === 0 && same >= 1) d = Math.random() < 0.5 ? 1 : -1;
      nx = s + d;
      const room = 2 * left;
      if (nx - tgt > room) nx = tgt + room; else if (tgt - nx > room) nx = tgt - room;
    }
    nx = Math.max(lo, Math.min(hi, nx));
    last = nx - s;
    same = last === 0 ? same + 1 : 0;
    s = nx;
    out.push(s);
  }
  return out;
}
function phrase(M, s0, tgt, pat) {
  const line = walk(pat.filter(d => d > 0).length, s0, tgt, M.lo, M.hi), ev = [];
  let b = 0, j = 0;
  for (const d of pat) { if (d > 0) ev.push({ b, d, i: line[j++] }); b += Math.abs(d); }
  return ev;
}
function bgmEngine(c, dest, mood0) {
  const master = c.createGain(), duck = c.createGain(), comp = c.createDynamicsCompressor(), verb = makeVerb(c);
  comp.threshold.value = -20;
  comp.knee.value = 10;
  comp.ratio.value = 3;
  comp.attack.value = 0.006;
  comp.release.value = 0.28;
  verb.connect(master);
  master.connect(duck).connect(comp).connect(dest);
  let q = [], nextT = c.currentTime + 0.8, intro = true, prevEnd = MOODS[mood0].cons[0];
  const bus = (m, v) => {
    const M = MOODS[m], g = c.createGain(), tone = c.createBiquadFilter(), wet = c.createGain();
    g.gain.value = v;
    tone.type = 'lowpass';
    tone.frequency.value = M.tone;
    tone.Q.value = 0.5;
    wet.gain.value = M.wet;
    g.connect(tone);
    tone.connect(master);
    tone.connect(wet).connect(verb);
    return { m, g };
  };
  let cur = bus(mood0, MOODS[mood0].vol);
  const ev = (t, f) => q.push({ t, f });
  const rnd = Math.random, pick = a => a[Math.floor(rnd() * a.length)];
  function melody(ph, P0, spb, inst, m) {
    let prev = null;
    for (const n of ph) {
      const t = P0 + n.b * spb + (rnd() - 0.5) * 0.012, dur = n.d * spb, acc = n.b % 4 === 0 ? 1.12 : 1, i = n.i;
      if (inst === 'x') { ev(t, (g, tt) => xiao(c, g, i, tt, dur * 0.96, 0.085 * acc)); prev = i; continue; }
      const v = (m === 'battle' ? 0.6 : m === 'night' ? 0.6 : 0.52) * acc * (0.92 + rnd() * 0.16);
      const step = prev == null ? 0 : i - prev, o = {};
      prev = i;
      if (n.d >= 1.5) {
        const r = rnd();
        if (n.d >= 2 && r < (m === 'battle' ? 0.45 : 0.15)) { ev(t, (g, tt) => trem(c, g, i, tt, dur * 0.85, v * 0.8)); continue; }
        if (r < 0.7) o.vib = 0.011;
      }
      if (step === 1 && rnd() < 0.28) o.bend = true;
      else if (step === -1 && rnd() < 0.16) o.fall = true;
      if (n.d >= 1 && !o.bend && rnd() < 0.1) ev(t - 0.075, (g, tt) => zheng(c, g, i + 1, tt, v * 0.45)); // 倚音
      ev(t, (g, tt) => zheng(c, g, i, tt, v, o));
    }
  }
  function bass(role, k, P0, spb, M, m) {
    const [tl, dl, sl] = M.root;
    const roots = role === 'ante' ? (k === 2 ? [sl, dl] : [tl, dl]) : [sl, tl];
    roots.forEach((r, bar) => {
      const tb = P0 + bar * 4 * spb;
      if (m === 'battle') { // 八分音符固定音型：根、五、八、五
        for (let e = 0; e < 8; e++) { const i = r + [0, 3, 5, 3][e % 4], v = e % 4 === 0 ? 0.3 : 0.2; ev(tb + e * spb / 2, (g, tt) => zheng(c, g, i, tt, v, { cut: spb * 0.45 })); }
        return;
      }
      const v = m === 'night' ? 0.3 : 0.34;
      ev(tb, (g, tt) => { zheng(c, g, r, tt, v); if (r >= 5) zheng(c, g, r - 5, tt + 0.012, v * 0.55); });
      if (m === 'day' || rnd() < 0.4) ev(tb + 2 * spb, (g, tt) => zheng(c, g, r + 3, tt, v * 0.62));
    });
  }
  function drums(T0, spb, big) {
    const e8 = spb / 2, PAT = [[1, 0, 0.55, 0, 0.85, 0, 0.55, 0.45], [1, 0, 0.55, 0.45, 0.85, 0, 0.6, 0]];
    ev(T0, (g, tt) => cymbal(c, g, tt, big ? 0.14 : 0.08, big ? 1.2 : 0.8));
    for (let bar = 0; bar < 8; bar++) {
      const tb = T0 + bar * 4 * spb, p = PAT[bar % 2], fill = bar === 3 || bar === 7;
      for (let e = 0; e < 8; e++) { if (p[e] && !(fill && e >= 6)) { const v = 0.38 * p[e]; ev(tb + e * e8, (g, tt) => drum(c, g, tt, v)); } }
      if (fill) for (let s = 0; s < 4; s++) { const v = 0.2 + s * 0.06; ev(tb + 6 * e8 + s * e8 / 2, (g, tt) => drum(c, g, tt, v)); }
      ev(tb + spb, (g, tt) => block(c, g, tt, 0.13));
      ev(tb + 3 * spb, (g, tt) => block(c, g, tt, 0.13));
      if (bar % 2) ev(tb + 3.5 * spb, (g, tt) => block(c, g, tt, 0.08));
    }
  }
  function compose() {
    const m = cur.m, M = MOODS[m], spb = 60 / M.bpm, T0 = nextT;
    const cl = x => Math.max(M.lo, Math.min(M.hi, x));
    const pA = pick(M.pats);
    let pB = pick(M.pats);
    if (pB === pA) pB = pick(M.pats);
    const a = phrase(M, cl(prevEnd + pick([-1, 0, 1, 2])), pick(M.ante), pA);
    const head = a.filter(n => n.b < 4), tail = a.filter(n => n.b >= 4);
    const ti = walk(tail.length + 1, head[head.length - 1].i, pick(M.cons), M.lo, M.hi).slice(1);
    const a2 = head.concat(tail.map((n, k) => ({ ...n, i: ti[k] })));
    const b = phrase(M, cl(M.ante[0] + pick([1, 2, 3])), pick(M.ante), pB);
    const big = intro;
    if (big || rnd() < M.gl) { // 段落开头一个花指，引进第一个音
      const first = a[0].i, gd = big ? 0.55 : 0.38, lo = Math.max(0, first - (big ? 13 : 9));
      const gv = m === 'night' ? 0.24 : big ? 0.45 : 0.34;
      ev(T0 - 0.05 - gd, (g, tt) => gliss(c, g, lo, first - 1, tt, gd, gv));
    }
    [[a, 'ante'], [a2, 'cons'], [b, 'ante'], [a2, 'cons']].forEach(([ph, role], k) => {
      const P0 = T0 + k * 8 * spb;
      melody(ph, P0, spb, M.inst[k], m);
      bass(role, k, P0, spb, M, m);
    });
    if (m === 'battle') drums(T0, spb, big);
    if (m === 'night') for (let t = T0 + 0.5 + rnd() * 1.5; t < T0 + 32 * spb; t += 1.2 + rnd() * 2.8) ev(t, (g, tt) => cricket(c, g, tt, 0.04));
    intro = false;
    prevEnd = a2[a2.length - 1].i;
    nextT = T0 + 32 * spb;
    q.sort((x, y) => x.t - y.t);
  }
  // 把 until 之前的音排进音频时钟；作曲至少比它提前 2.5 秒
  function pump(until) {
    while (nextT < until + 2.5) compose();
    const now = c.currentTime;
    while (q.length && q[0].t < until) { const e = q.shift(); if (e.t >= now - 0.05) e.f(cur.g, Math.max(e.t, now + 0.003)); }
  }
  // 换情绪：旧的一路淡出（已排进时钟的音照常响完），新的从花指开始淡入
  function setMood(m) {
    if (!MOODS[m] || m === cur.m) return;
    const now = c.currentTime, og = cur.g.gain, old = cur;
    if (og.cancelAndHoldAtTime) og.cancelAndHoldAtTime(now); else { og.cancelScheduledValues(now); og.setValueAtTime(og.value, now); }
    og.setTargetAtTime(0, now, 0.25);
    setTimeout(() => { try { old.g.disconnect(); } catch (e) { /* 已断开 */ } }, 4000);
    cur = bus(m, 0);
    cur.g.gain.setValueAtTime(0, now);
    cur.g.gain.setTargetAtTime(MOODS[m].vol, now + 0.1, 0.2);
    q = [];
    nextT = now + (m === 'battle' ? 0.75 : 1.0);
    intro = true;
    prevEnd = MOODS[m].cons[0];
  }
  // (re)start the clock now: anything composed for a moment that has already passed is dropped
  function restart() {
    if (nextT >= c.currentTime + 0.3) return;
    q = [];
    nextT = c.currentTime + 0.8;
    intro = true;
  }
  return { master, duck, comp, pump, setMood, restart, get mood() { return cur.m; }, get queued() { return q.length; }, timer: 0 };
}

let bgm = null, bgmMood = 'day';
const ducks = { speech: false, dict: false };
// 朗读英文时把背景乐压低，跟读时压得更低，读完再慢慢回来
function duckFor(k, on) {
  ducks[k] = !!on;
  if (!bgm || !ctx) return;
  const v = ducks.dict ? 0.12 : ducks.speech ? 0.35 : 1;
  bgm.duck.gain.setTargetAtTime(v, ctx.currentTime, v < 1 ? 0.08 : 0.4);
}
export function setBgmMood(m) {
  if (!MOODS[m]) return;
  bgmMood = m;
  if (bgm) bgm.setMood(m);
}
export function startBgm() {
  if (!getS().bgm || bgm) return;
  if (!ac()) return;
  const e = bgm = bgmEngine(ctx, ctx.destination, bgmMood);
  e.master.gain.value = 0.0001;
  duckFor('speech', ducks.speech);
  const tick = () => { if (bgm !== e) return; e.pump(ctx.currentTime + 0.7); e.timer = setTimeout(tick, 120); };
  const go = () => {
    if (bgm !== e) return;
    const t = ctx.currentTime;
    e.restart();
    e.master.gain.setValueAtTime(0.0001, t);
    e.master.gain.exponentialRampToValueAtTime(BGM_VOL, t + 1.8);
    tick();
  };
  // the first tap also starts fetching the recorded zither: give it up to 1.5 s so the opening glissando is not synthesised
  if (SMP || !smpTry) go(); else Promise.race([smpTry, new Promise(r => setTimeout(r, 1500))]).then(go);
}
export function stopBgm() {
  const e = bgm;
  bgm = null;
  if (!e || !ctx) return;
  clearTimeout(e.timer);
  const g = e.master.gain, t = ctx.currentTime;
  if (g.cancelAndHoldAtTime) g.cancelAndHoldAtTime(t); else { g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); }
  g.setTargetAtTime(0, t, 0.15);
  setTimeout(() => { try { e.comp.disconnect(); } catch (err) { /* 已断开 */ } }, 1200);
}
export const bgmState = () => ({ on: !!bgm, mood: bgm ? bgm.mood : bgmMood, queued: bgm ? bgm.queued : 0, ctx: ctx ? ctx.state : 'none', duck: bgm ? +bgm.duck.gain.value.toFixed(3) : null, samples: SMP ? 'on' : smpTry ? 'loading' : 'off' });
// 离线渲染一段背景乐（自检用）：返回峰值、响度和每秒响度
// opt.synth renders with the synthesised voices only; opt.keep also returns the rendered AudioBuffer
export async function renderBgm(mood = 'day', secs = 10, switchTo = null, at = 5, opt = {}) {
  const C = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const sr = 44100, c = new C(2, Math.floor(sr * secs), sr);
  if (!opt.synth) await loadSamples(ctx || c);
  const run = f => { const k = SMP; if (opt.synth) SMP = null; try { f(); } finally { SMP = k; } };
  const e = bgmEngine(c, c.destination, mood);
  e.master.gain.value = BGM_VOL;
  if (switchTo) c.suspend(at).then(() => { run(() => { e.setMood(switchTo); e.pump(secs); }); c.resume(); });
  run(() => e.pump(switchTo ? at : secs));
  const buf = await c.startRendering();
  if (opt.keep) window.__bgmBuf = buf;
  const d = buf.getChannelData(0), d2 = buf.getChannelData(1);
  let pk = 0, ss = 0, bad = 0;
  const per = [];
  for (let s = 0; s < secs; s++) {
    let w = 0;
    for (let k = s * sr; k < Math.min(d.length, (s + 1) * sr); k++) {
      const x = d[k], y = d2[k];
      if (!Number.isFinite(x) || !Number.isFinite(y)) { bad++; continue; }
      pk = Math.max(pk, Math.abs(x), Math.abs(y));
      w += x * x + y * y;
    }
    ss += w;
    per.push(+(10 * Math.log10(w / (2 * sr) + 1e-12)).toFixed(1));
  }
  return { peakDb: +(20 * Math.log10(pk + 1e-12)).toFixed(1), rmsDb: +(10 * Math.log10(ss / (2 * d.length) + 1e-12)).toFixed(1), bad, perSecDb: per };
}
document.addEventListener('visibilitychange', () => {
  if (!ctx) return;
  if (document.hidden) ctx.suspend(); else ctx.resume();
});

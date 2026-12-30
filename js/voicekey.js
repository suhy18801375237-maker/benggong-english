// 预录英文语音（Kokoro-82M，Apache-2.0）：角色语音 id → Kokoro 音色与语速；台词 → 文件名。
// 浏览器（audio.js）和离线生成脚本（tools/voice/）共用同一套规则，所以两边算出的文件名一定对得上。

// 角色语音 id（cast.js 的 voice 字段，'me' 是玩家，'ai' 也是出题和读词的声音）→ [Kokoro 音色, 语速]
export const VOICE_MAP = {
  me: ['af_heart', 1.0],       // 玩家：温暖清楚
  ai: ['bf_emma', 0.92],       // 艾嬷嬷 / 出题朗读：英式，咬字清楚，略慢
  p_tang: ['af_bella', 0.98],  // 棠贵人：柔和
  ying: ['af_sarah', 1.06],    // 瑛贵人：快、利落
  cui: ['af_sky', 1.04],       // 翠儿：胆小
  tao: ['af_nova', 1.08],      // 小桃：天真
  qh: ['af_kore', 0.94],       // 皇后：端庄
  dow: ['bf_isabella', 0.88],  // 太后：老成
  yi: ['af_nicole', 0.96],     // 颐贵妃：轻声、笑里藏刀
  gong: ['bf_alice', 0.98],    // 掌事宫女：干脆
  lady: ['af_aoede', 0.96],    // 读信、旁白里的女声
  p_yuan: ['af_jessica', 1.0], p_ling: ['af_river', 1.04], p_zheng: ['af_alloy', 0.98], // 其他秀女
  ash: ['bf_isabella', 1.02],  // 艾希沃思夫人：英式
  lily: ['bf_lily', 1.1],      // 莉莉：八岁
  emp: ['am_michael', 0.96],   // 皇上
  herald: ['am_puck', 1.0],    // 传旨太监：嗓子亮
  fu: ['am_echo', 1.06],       // 小福子：嘴甜
  qin: ['am_liam', 1.0],       // 秦公公
  feng: ['am_eric', 1.02],     // 冯通事：胆小
  mu: ['am_onyx', 0.92],       // 穆国舅：低沉
  env: ['bm_george', 0.95],    // 艾希沃思爵士：英式
  he: ['bm_lewis', 0.95],      // 何太医
  zhang: ['bm_daniel', 0.88],  // 张阁老：老臣
  crowd_f: ['af_aoede', 1.04], // 宫里来往的宫女（crowd.js）
  crowd_e: ['bm_fable', 1.06], // 跑腿的小太监
  crowd_g: ['am_fenrir', 0.95], // 守门的侍卫
};
export const kokoroOf = who => VOICE_MAP[who] || VOICE_MAP.me;

// 朗读前的文本规整：去掉 [[词|释义]] 和 {{词}} 的标记，合并空白
export const cleanText = s => String(s ?? '').replace(/\[\[([^|\]]+)\|[^\]]+\]\]/g, '$1').replace(/\{\{([^}]+)\}\}/g, '$1').replace(/\s+/g, ' ').trim();
// 含玩家名、位分等占位符的句子每人不同，不预录（运行时退回浏览器朗读）
export const isDynamic = s => /\{(ME_EN|ME|ADDR|SELF|SUR|RIVAL|RANK)\}/.test(String(s ?? ''));

// FNV-1a 32 位，取 base36：同一音色 + 同一句话 → 同一个文件名
export function voiceKey(who, text) {
  const [kv] = kokoroOf(who), s = `${kv}|${cleanText(text)}`;
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(36);
}

// 宫里来往的宫人（群演）：不进剧情、不进人物谱，只让宫里看着有人气。
// 宫女、太监顺着路线来回走（走到一处停一会儿、左右看看），侍卫在门口守着；夜里只留侍卫。
// 点一下：停下来、转过身，用一句简单的英语打招呼（预录语音，tools/voice/collect.mjs 会收进来），下面一行中文。
// 位置写法同剧本：点位名、[点位, dx, dz] 或 [x, z]（见 maps.js）。避开剧本摆人的点位，免得和戏里的人挤在一起。

// 说话的声音（voicekey.js 的 VOICE_MAP）
export const CROWD_VOICE = { maid: 'crowd_f', eunuch: 'crowd_e', guard: 'crowd_g' };

export const CROWD_LINES = {
  maid: [
    { en: 'Good day, my lady.', zh: '{ADDR}吉祥。' },
    { en: 'The flowers in the garden are blooming.', zh: '园子里的花开了。' },
    { en: 'Would you like some tea, my lady?', zh: '{ADDR}要用茶吗？' },
    { en: 'Please be careful. The steps are slippery.', zh: '{ADDR}当心，台阶滑。' },
    { en: 'Everyone is talking about your English!', zh: '宫里都在夸您的洋文呢！' },
  ],
  eunuch: [
    { en: 'Your servant greets you, my lady.', zh: '奴才给{ADDR}请安。' },
    { en: 'Excuse me! Hot water coming through!', zh: '借过借过，热水来了！' },
    { en: 'The kitchen is very busy today.', zh: '御膳房今儿可忙了。' },
    { en: 'Have you heard? The emperor is learning English too.', zh: '听说了吗？皇上也在学洋文呢。' },
  ],
  guard: [
    { en: 'All is well, my lady.', zh: '一切安好，{ADDR}放心。' },
    { en: 'Halt! Oh, forgive me, my lady.', zh: '站住！……哦，{ADDR}恕罪。' },
    { en: 'The gates close at sunset.', zh: '宫门日落就关。' },
    { en: 'No one may pass without an order.', zh: '没有旨意，谁也不能过。' },
  ],
};

// 每张图：who（cast.js 的群演 id）、route（来回走的几个点）或 wander（在一处附近转悠，r 半径）或 at（守门）
// mods: world3d MODS for the walker (tray = tea tray held in both hands, basket = basket of cut flowers, broom = sweeping when idle)
const G = (spot, dx, dz, face = 0) => ({ who: 'guard', at: [spot, dx, dz], face });
export const CROWD = {
  xuanxiu: [
    G('gate', -1.7, -0.6), G('gate', 1.7, -0.6),
    { who: 'eunuch', route: [[-9.6, 8.4], [-8.0, 5.2], [-9.4, 1.4], [-9.9, -1.8], [-9.4, 1.4], [-8.0, 5.2]], speed: 1.9 }, // 顺着西边来回传话（绕开牡丹台、太湖石）
    { who: 'maid', col: '#8fb3a0', wander: [8.6, 2.3], r: 0.8, speed: 1.3 }, // 东边牡丹台前
  ],
  hougong: [
    { who: 'maid', mods: 'tray', route: [['chuxiu', 0.8, 1.0], ['center', 1.6, 1.2], ['kitchen', -1.2, 0.8], ['center', 2.4, -0.6]], speed: 1.7 },
    { who: 'eunuch', route: [['kitchen', -0.8, -0.6], ['center', -0.6, -1.2], ['street', -1.0, 0.8], ['school', 1.4, 0.8], ['street', -1.0, 0.8], ['center', -0.6, -1.2]], speed: 2.4 },
    { who: 'maid', col: '#8fb3a0', mods: 'basket', wander: ['garden', 1.2, 1.4], r: 1.2, speed: 1.4 },
    G('hall', -1.8, 0.5), G('hall', 1.8, 0.5),
  ],
  yingtai: [
    { who: 'maid', mods: 'tray', route: [['court', 2.6, 0.6], ['terrace', 2.8, 0.2], ['shore', -1.2, -1.0]], speed: 1.6 },
    G('pier', 1.6, -0.6),
  ],
  taiyi: [
    { who: 'maid', col: '#8fb3a0', mods: 'tray', route: [['pharmacy', -0.4, -1.0], ['lane', 0.8, 1.2], ['stove', 1.2, 0.8], ['lane', 0.8, 1.2]], speed: 1.8 },
    G('gate', 1.6, -0.5),
  ],
  cining: [
    G('gate', -1.6, -0.6), G('gate', 1.6, -0.6),
    { who: 'maid', mods: 'basket', wander: ['side_e', -0.6, 0.8], r: 1.0, speed: 1.3 },
  ],
  yongshou: [
    { who: 'maid', mods: 'basket', wander: ['east', -0.8, 1.2], r: 1.0, speed: 1.3 }, // by the east side hall: the scenes under the crab-apple tree need that ground
    { who: 'eunuch', route: [['east', -0.8, 0.8], ['vat', 0.6, 1.6], ['west', 0.8, 0.8], ['tree', -0.6, 1.6]], speed: 2.0 },
  ],
  yangxin: [
    G('gate', -1.6, -0.6), G('gate', 1.6, -0.6),
    { who: 'eunuch', route: [['side', -1.0, -0.6], ['line_e', 1.4, 1.6]], speed: 2.2 },
    { who: 'eunuch', mods: 'broom', wander: [-9.1, 2.4], r: 0.6, speed: 0.8 }, // sweeping up leaves under the old locust
  ],
  yuanming: [
    G('maze_gate', 1.5, 0.4),
    { who: 'maid', mods: 'basket', route: [['start', -2.0, 0.0], ['fountain', -1.6, 1.8]], speed: 1.6 },
  ],
  taihe: [G('gate', -2.2, -0.8), G('gate', 2.2, -0.8), { who: 'eunuch', mods: 'broom', wander: [-5.2, 11.6], r: 0.9, speed: 1.2 }],
};

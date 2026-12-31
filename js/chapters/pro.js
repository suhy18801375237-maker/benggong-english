// 序章 · 殿选（地图：储英殿前庭）
// 冷开场：英吉利国书无人能译 → 洋文诏 → 艾嬷嬷叮嘱、小桃初见、自报水平 → 皇上当殿考校（自适应定级）→ 圣旨初封 → 太后一句冷话（伏笔）→ 入住储秀宫。
// 专用步骤：selfReport（自报水平，作定级先验）、placement（殿选考校）、edict（宣读圣旨并初封位分、展示殿选评语）。
import { L } from '../core.js';

const LINE = [[-4.2, 1.2], [-2.4, 1.2], [-0.6, 1.2], [-4.2, 2.6], [-2.4, 2.6], [-0.6, 2.6]];
const XIUNV_COLS = ['#9fb7cf', '#e3a6b5', '#a9c79a', '#c3aee0', '#e8c48f', '#9cc9c4'];

const BEATS = [
  {
    id: 'open', goal: '殿选', auto: true, map: 'xuanxiu',
    setup: [{ npc: 'emp', at: 'throne', face: 0 }, { npc: 'herald', at: 'herald', face: 2.25 }], // the herald reports up the steps to the throne
    run: [
      { mood: 'grand' },
      { title: '序章', sub: '殿选' },
      { look: 'hall', el: 0.3, az: -0.32, k: 0.82 }, // low from the foot of the steps: the Emperor framed in the open hall, the herald in the foreground
      { nar: '景和三年春。英吉利国书送抵京城——会同四译馆上下，竟说通篇无人能译。' },
      { s: 'herald', e: 'worried', zh: '启禀皇上……四译馆回话，那国书弯弯绕绕，满纸洋文，实在……实在译不出来。' },
      { s: 'emp', e: 'angry', zh: '偌大一个四译馆，连一封信都读不下来？使团入秋就到——难道要朕在洋人面前，当个哑巴天子？' },
      { emote: 'herald', icon: '💧' },
      { s: 'emp', e: 'stern', zh: '传朕旨意：后宫诸人，凡通晓洋文、能为朝廷分忧者，不论出身，皆可破格晋封。' },
      { sfx: 'gong' },
      { nar: '这道旨意，后来人称「洋文诏」。而今日的殿选，皇上要亲自考校洋文。' },
      { s: 'emp', e: 'calm', en: L('Let us begin.', 'Let the selection begin.', 'Let the selection begin — and let us see who can speak to the world.'), zh: '开始吧。' },
      { look: null },
    ],
  },
  {
    id: 'wait', goal: '在殿前候选', auto: true,
    setup: [{ npc: 'emp', at: 'throne', face: 0 }, { npc: 'herald', at: 'herald', face: 0.4 }],
    run: [
      ...LINE.map(([x, z], i) => ({ npc: `xiunv#${i + 1}`, at: [x, z], face: Math.PI, col: XIUNV_COLS[i] })),
      { tp: 'me_line', face: Math.PI },
      // the shot comes first, so Ai, walking up to greet her, turns to the camera; the line of girls recedes behind them
      { look: ['me_line', -0.9, 0], el: 0.32, az: 2.3, k: 1.0 },
      { npc: 'ai', at: 'ai', face: 0.6 },
      { walk: 'ai', to: ['me_line', -1.1, -0.35], greet: 1 },
      { s: 'ai', e: 'stern', zh: '{SUR}小主？奴婢姓艾，宫里都叫一声艾嬷嬷。往后小主们的洋文规矩，都归奴婢管。' },
      { s: 'ai', e: 'calm', zh: '一会儿上殿，皇上要亲自考校。会就答；不会，便说「臣女不知」——装懂才丢人。皇上最恨的，就是不懂装懂。' },
      { selfReport: '小主从前学过多少洋文？照实说，奴婢好替您拿捏分寸。', by: 'ai' },
      { s: 'ai', e: 'calm', zh: '知道了。题目会跟着小主的作答变：答得好，就往难里出；答不上，就往易里收。小主只管照实答。' },
      { s: 'ai', e: 'stern', zh: '还有一句，小主记牢：宫里的路，一个人走太险。往后寻个合得来的姐妹，互相照应着。' },
      { npc: 'tao', at: 'tao', face: -1.2 },
      { walk: 'tao', to: ['me_line', 1.15, -0.3], greet: 1 },
      { s: 'tao', e: 'happy', zh: '小主！奴婢小桃，内务府分来伺候您的！奴婢……奴婢一个洋文字也不认得，可奴婢手脚勤快！' },
      { s: 'tao', e: 'worried', zh: '小主别怕，皇上可和气了……吧？' },
      { me: true, e: 'calm', zh: '（深吸一口气）不怕。' },
      { npc: 'qh', at: 'qh_seat', face: 0 }, { npc: 'dow', at: 'dow_seat', face: 0 },
      { look: 'throne', el: 0.3, az: -0.22, k: 1.22 }, // from the line of girls: the three seats face the camera under the eaves
      { nar: '殿上，皇后与太后也落了座。太后的目光淡淡扫过一排秀女，在洋文两个字上，似乎格外冷了几分。' },
      { s: 'dow', e: 'stern', zh: '洋文？哼。祖宗的规矩里，几时有过这一条。' },
      { s: 'qh', e: 'calm', zh: '母后，皇上自有道理。' },
      { look: null },
    ],
  },
  {
    id: 'call', goal: '上前应选', auto: true, keepCast: true, // the girls in line, Ai and Xiao Tao stay where they stood while she is called up
    setup: [{ npc: 'emp', at: 'throne', face: 0 }, { npc: 'qh', at: 'qh_seat', face: 0 }, { npc: 'dow', at: 'dow_seat', face: 0 }, { npc: 'herald', at: 'herald', face: 0.4 }],
    run: [
      { s: 'herald', e: 'calm', zh: '宣——江南{SUR}氏秀女，上前应选——' },
      { go: 'step' },
      { look: 'throne', el: 0.3, az: 0.3, k: 1.18 }, // over her shoulder at the foot of the steps, the three seats looking down at her
      { npc: 'ai', hide: true }, // Ai slips away behind the camera, so Xiao Tao's run-up at the end has a clear foreground
      { s: 'emp', e: 'calm', zh: '你就是{SUR}氏？朕不考你琴棋书画，只考洋文。会就答，不会便说不会。' },
      { placement: true },
      { if: 'placed>=3', then: [{ s: 'emp', e: 'happy', en: L('Very good!', 'Very good indeed.', 'Remarkable. Truly remarkable.'), zh: '好！宫里竟藏着这样的人才。' }],
        else: [{ if: 'placed>=2', then: [{ s: 'emp', e: 'calm', en: 'Not bad.', zh: '不错，是块好料子。' }], else: [{ s: 'emp', e: 'calm', zh: '底子薄些，不打紧。肯学，就是好的。' }] }] },
      { s: 'qh', e: 'calm', zh: '皇上，这孩子答得老实，不会的便说不会——难得。' },
      { edict: true },
      { s: 'dow', e: 'stern', zh: '会几句洋话，不算本事。宫里的路长着呢。' },
      { npc: 'dow', hide: true },
      { s: 'qh', e: 'calm', zh: '起来吧。往后在宫里，好好学洋文，也好好做人。' },
      { look: null },
      { walk: 'tao', to: ['step', 1.0, 0.8], greet: 1 }, // she cannot keep still: she runs up from the line of girls
      { s: 'tao', e: 'happy', zh: '小主封了{RANK}！往后宫里人见了，都得称一声「{ME}」——咱们回储秀宫！' },
      { map: 'hougong', at: 'chuxiu', face: 0 },
      { nar: '储秀宫的门匾在暮色里泛着金光。从今天起，这里就是你在宫里的第一个家。' },
      { end: true },
    ],
  },
];

export default {
  id: 'pro', no: 0, title: '殿选', en: 'The Selection', map: 'xuanxiu', maps: ['xuanxiu', 'hougong'], to: 0,
  intro: '一道洋文诏，一场殿选。皇上亲自考校洋文，按你的真实水平定下初封位分。',
  teaser: '',
  npcs: {},
  idle: {},
  foes: {}, battles: {}, duels: {},
  vocab: [],
  fate: [],
  beats: BEATS,
};

// 第三章 · 金鸡纳霜（地图：咸福宫与太医院，慈宁宫问话）——目标位分：嫔（CSE 4）
// 打摆子蔓延、棠贵人病倒 → 写信求药 → 宫门接药、读说明、教小桃（小桃描下一份原文）→ 秦公公凭手谕封药（护药之战）
// → 舌战太医院 → 深夜调包：对照小桃的抄本找出伪句，kindly 认出冯通事 → 拐角对质（feng3）→ 御药房对峙（对质，qinway → qin3）
// → 药不够：读懂「体弱者减半」两全（half3 / cui3）→ 慈宁宫问话（dowway + cite3 → dow3）→ 病愈、教何太医、谢信（ash3）→ 晋嫔（本宫）。
// 写法见 design/ENGINE.md；分支、旗标、好感上下限见 design/notes-ch2-ch3.md。
import { L } from '../core.js';

// 药匣上的英文说明（原件）。宫门读一次，北三所分药时再读一次
const LABEL = L(
  'QUININE POWDER\nFor [[fevers|发热]] that come and go.\nAdults: one [[powder|（一包）药粉]], three times a day.\nChildren and weak people: [[half|一半]] a powder, three times a day.\nTake it with warm water after meals.\nIf your ears [[ring|（耳朵）嗡嗡响]], stop and see a doctor.\nDo not take more than three powders a day.',
  'QUININE POWDER — for fevers that come and go\n[[Dose|剂量]]: Adults — one powder three times a day, after meals.\nChildren, and the old or [[weak|虚弱的]] — half a powder three times a day.\nMix each powder with warm water. It is very [[bitter|苦的]].\nWARNING: If the patient hears ringing in the ears, stop at once.\nNever take more than three powders in one day.',
  "QUININE (Jesuit's Bark), finely powdered\nFor intermittent fevers.\n[[Dosage|用量]]: one powder thrice daily after meals for adults; half a powder for children and for patients much [[enfeebled|虚弱的]].\nDissolve in warm water; the taste is exceedingly [[bitter|苦的]].\nCAUTION: should ringing in the ears occur, [[discontinue|停用]] at once.\nOn no account [[exceed|超过]] three powders in twenty-four hours.",
);
// 棠贵人卧病期间，一直躺在咸福宫的病床上
const SICK = { npc: 'tang', at: 'sickbed', face: 0 };

// 慈宁宫：太后问话
const DOW_CHOICE = {
  choice: '太后等你回话。你怎么说？', flag: 'dowway',
  opts: [{ zh: '恭顺有据：先认「擅用洋药、惊扰太后」之过，再引说明书原文为证', k: 'humble' }, { zh: '据理力争：洋药救了人，何罪之有', k: 'argue' }, { zh: '推给皇后：此事是皇后娘娘准了的', k: 'blame' }],
  react: {
    humble: [{ me: true, e: 'calm', zh: '太后息怒。擅用洋药、惊扰太后，是臣妾的不是。只是这药怎么用、用多少，说明书上写得明明白白——请太后容臣妾念一句。' }],
    argue: [{ me: true, e: 'stern', zh: '太后，药是救人的。北三所九个宫女，昨夜烧都退了——臣妾实在不知，何罪之有。' }, { s: 'dow', e: 'angry', zh: '好大的口气。' }],
    blame: [{ aff: { qh: -1 } }, { me: true, e: 'worried', zh: '太后明鉴……用洋药一事，是皇后娘娘准了的。' }, { nar: '皇后握着帕子的手，轻轻一紧。' }],
  },
};

// 病愈后给艾希沃思夫人回谢信
const ASH3_REPLY = {
  reply: '给艾希沃思夫人回一封谢信。信里写什么？', flag: 'ash3', por: 'calm', emo: { warm: 'happy', formal: 'calm', frank: 'worried' },
  opts: L(
    [
      { en: 'Your medicine saved many lives. Thank you, my friend.', zh: '您的药救了好多人。谢谢您，我的朋友。', k: 'warm' },
      { en: 'Her Majesty the Empress thanks you for the medicine.', zh: '皇后娘娘感谢您赠药。', k: 'formal' },
      { en: 'Someone changed your label. Please be careful.', zh: '有人换了您的说明书。请多加小心。', k: 'frank' },
    ],
    [
      { en: "Your medicine has saved many lives — my dearest friend's among them. I'll never forget your kindness.", zh: '您的药救了许多人——其中就有我最亲的姐妹。您的好意，我永远记得。', k: 'warm' },
      { en: 'On behalf of Her Majesty the Empress, I thank you for your generous gift of medicine.', zh: '谨代皇后娘娘，感谢您慷慨赠药。', k: 'formal' },
      { en: 'I must warn you: someone [[forged|伪造]] the instructions on your medicine. Could Mr Hale write them in Chinese as well?', zh: '我得提醒您：有人伪造了药的说明。能否请黑尔医生，往后连中文也一并写上？', k: 'frank' },
    ],
    [
      { en: "Your medicine has saved a great many lives — my dearest friend's among them. I shall never forget your kindness.", zh: '您的药救了许多人的性命——其中就有我最亲的姐妹。您的恩情，我此生不忘。', k: 'warm' },
      { en: 'Her Majesty the Empress has asked me to [[convey|转达]] her gratitude for so generous a gift.', zh: '皇后娘娘命我转达谢意：如此厚礼，感激不尽。', k: 'formal' },
      { en: 'I feel I must tell you: someone [[tampered with|篡改]] your instructions. In future, might Mr Hale write them in Chinese as well?', zh: '有件事我不得不说：有人篡改了您的说明。往后，能否请黑尔医生连中文也一并写上？', k: 'frank' },
    ],
  ),
  react: {
    warm: [{ aff: { ash: 1 } }, { nar: '信送出去的第二天，回信就到了，只有一行字：「Anytime, my friend. Anytime.」' }],
    formal: [{ aff: { qh: 1 } }, { nar: '皇后看了信稿，点点头：「这样写，体面。」' }],
    frank: [{ aff: { ash: 2, qh: -1 } }, { nar: '夫人回信说，往后的药方都会附上中文。可这封信的事，不知怎么传到了凤仪宫——「宫里的丑事，怎好说给外人听。」' }],
  },
};

const IDLE = {
  tao: [{ zh: '{ADDR}，奴婢现在认得 half 了！一半，就是 half。', en: 'Half!' }, { zh: '药炉子奴婢看着呢，您歇会儿。' }],
  he: [{ zh: '「Take one powder three times a day」……何某每日念十遍。', en: 'Take one powder three times a day.' }, { zh: '洋人的方子，剂量写得比咱们细。这一条，何某服气。' }],
  tang: [{ zh: '病了一场，才知道谁是真心待我。', en: 'A friend in need is a friend indeed.' }],
  ai: [{ zh: '读说明书，先找三样：吃多少、吃几次、什么时候停。', en: 'How much? How often? When to stop?' }],
  herald: [{ zh: '太后今日乏了，不见客。' }],
  fu: [{ zh: '御膳房新熬了绿豆汤，去暑气的。{ADDR}要不要来一碗？' }],
};

// ---------- 节点（上）：病倒 → 求药 → 接药读说明 → 舌战太医院 → 调包 ----------
const BEATS_A = [
  {
    id: 'open', goal: '听小桃说宫里出了什么事', map: 'hougong', npc: 'tao', auto: true,
    setup: [{ npc: 'tao', at: [7.4, 4.6], face: 0.9 }],
    run: [
      { leave: 'tang' },
      { title: '第三章', sub: '金鸡纳霜' },
      { nar: '入伏以后，宫里闹起一种怪病：先冷得牙齿打战，过一阵又烧得滚烫。宫人们管它叫「打摆子」。' },
      { s: 'tao', e: 'worried', zh: '{ADDR}！不好了——棠贵人也病倒了！咸福宫的人说，跟北三所那些宫女一模一样，一阵冷、一阵热……' },
      { s: 'tao', e: 'worried', zh: '太医院的何太医守了两天，方子换了三回，烧就是不退。' },
      { me: true, e: 'worried', zh: '（一阵冷、一阵热……艾希沃思夫人信里写的热症！）' },
      { if: 'ash2=close', then: [{ s: 'tao', e: 'calm', zh: '洋夫人待{ADDR}那样好，信里又说船上有药——咱们求她去！' }],
        else: [{ s: 'tao', e: 'worried', zh: '洋夫人信里倒是说有药……可人家也许只是客气一句。咱们真去求，她肯给吗？' }] },
      { s: 'tao', e: 'calm', zh: '奴婢跟着您去咸福宫！' },
      { map: 'taiyi', at: 'gate', face: 3.1 },
      { tip: '夹道西边是咸福宫，东边是太医院。' },
    ],
  },
  {
    id: 'visit', goal: '去咸福宫看棠贵人', map: 'taiyi', npc: 'tang',
    setup: [SICK, { npc: 'he', at: ['xianfu', 1.4, -0.8], face: -1.2 }, { npc: 'tao', at: ['xianfu', -1.4, 1.2], face: 0.6 }],
    run: [
      { scene: { smoke: true } },
      { look: 'sickbed' },
      { s: 'tang', e: 'sad', zh: '妹妹……你来了。（她裹着两床被子，还在发抖）冷……一会儿又热得像在火上烤。' },
      { s: 'tang', e: 'sad', zh: '在瀛台上，我还笑你太小心……这回倒是我先倒下了。' },
      { s: 'he', e: 'stern', zh: '常山、柴胡，何某都用过了。烧退了又起，起了又退。北三所那边，已经倒了七八个。' },
      { s: 'he', e: 'sad', zh: '这病，古书上叫「瘧」，南边湿热之地才多见。京里……何某实在无能。' },
      { s: 'tang', e: 'worried', zh: '妹妹，别为我冒险。我要是好不了，替我给家里报个平安……' },
      { me: true, e: 'stern', zh: '不许胡说。你会好的。' },
      { aff: { tang: 1 } },
      { look: null },
      { me: true, e: 'calm', zh: '小桃，拿纸笔来。艾希沃思夫人说过，船上的医生带了治热症的药——我这就写信求她。' },
      { arrange: L('用英语写下：「请快些把药送来。」', '用英语写下：「能请您把治热症的药送来吗？」', '用英语写下：「若蒙即刻赐药，感激不尽。」'),
        words: L(['Please', 'send', 'the', 'medicine', 'quickly.'], ['Could', 'you', 'please', 'send', 'the', 'fever', 'medicine?'], ['I', 'would', 'be', 'grateful', 'if', 'you', 'could', 'send', 'the', 'medicine', 'at', 'once.']),
        extra: L(['sends'], ['sending'], ['will', 'sending']),
        why: L('Please + 动词原形：请人做事。', 'Could you please + 动词原形：客气地请求。', 'I would be grateful if you could…：非常客气的书面请求，could 后面跟动词原形。') },
      { nar: '小桃揣着信，一路小跑出了宫门。' },
      { s: 'he', e: 'stern', zh: '洋药？……哼，何某倒要看看，是什么灵丹妙药。' },
    ],
  },
  {
    id: 'medicine', goal: '英吉利的人送药来了，去宫门接', map: 'taiyi', npc: 'sailor', nav: 'gate',
    setup: [SICK, { npc: 'sailor', at: ['gate', 1.4, -0.4], face: -1.0 }, { npc: 'he', at: ['gate', -1.4, -1.4], face: 0.8 }, { npc: 'tao', at: ['gate', -0.2, -2.0], face: 0.2 }],
    run: [
      { s: 'tao', e: 'happy', zh: '{ADDR}！洋夫人真的派人送药来了！' },
      { listen: [{ s: 'sailor', en: L('Mr Hale says: one powder for a grown-up. Half for a child or a weak person. Keep it dry.', 'Mr Hale says: one powder in warm water for an adult, and half a powder for a child or a weak person. Keep the box dry.', "Mr Hale's compliments: one powder, dissolved in warm water, for an adult; half that for a child or anyone badly weakened. And do keep the box dry."), zh: L('黑尔医生说：大人一包，小孩或体弱的人半包。药要放干燥。', '黑尔医生说：大人一包，用温水调服；小孩或体弱的人半包。药匣要放干燥。', '黑尔医生致意：大人每次一包，温水化开服；小孩或身子极虚的人，减半。药匣务必放在干燥处。') }], head: '英吉利随员递上一只小木匣，说了几句——' },
      { letter: '药匣上的说明', text: LABEL, hint: '看完想一想：大人、小孩各吃多少？什么情况要停药？' },
      { ask: '大人每次服多少？一天几次？', opts: ['每次一包，一天三次', '每次半包，一天三次', '每次一包，一天一次', '整匣一次服完'], why: L('Adults: one powder, three times a day.', 'Adults — one powder three times a day, after meals.', 'one powder thrice daily after meals for adults：thrice daily 是一日三次。'), letter: true },
      { ask: '孩子，还有年老体弱的人，怎么服？', opts: ['每次半包，一天三次', '每次一包，一天三次', '不能服', '每次两包，一天一次'], why: L('Children and weak people: half a powder, three times a day.', 'Children, and the old or weak — half a powder three times a day.', 'half a powder for children and for patients much enfeebled：enfeebled 是虚弱的。'), letter: true },
      { ask: '病人要是耳朵嗡嗡作响，该怎么办？', opts: ['立刻停药，请大夫来看', '再加服一包', '照服不误，那是药在起效', '换成冷水送服'], why: L('If your ears ring, stop and see a doctor.', 'WARNING: If the patient hears ringing in the ears, stop at once.', 'should ringing in the ears occur, discontinue at once：discontinue 是停用。'), letter: true },
      { ask: L('小桃指着说明问：「half 是什么意思？」你告诉她——', '小桃指着说明问：「weak 是什么意思？」你告诉她——', '小桃指着说明问：「exceed 是什么意思？」你告诉她——'),
        opts: L(['一半', '一包', '一天'], ['虚弱的、身子弱的', '一星期', '醒着的'], ['超过', '除了', '期待']),
        why: L('half 是一半：half a powder＝半包。', 'weak 是虚弱的，和 week（星期）同音，别弄混。', 'exceed 是超过：On no account exceed three powders＝无论如何不得超过三包。'), by: 'tao', once: 'taoK3',
        ok: L('half，一半……奴婢记住了！', 'weak，身子弱……奴婢记住了。跟「星期」念起来一样，意思可差远了。', 'exceed，超过……奴婢记住了！不得超过三包。') },
      { aff: { tao: 1 } },
      { if: 'taoK3=1', then: [{ add: { taoW: 1 } }],
        else: [{ s: 'tao', e: 'worried', zh: '……奴婢又记混了。{ADDR}别急，奴婢把这个词描在手心里，慢慢记。' }] },
      { s: 'tao', e: 'happy', zh: '{ADDR}，这张说明，奴婢照着描一份吧！一来练练洋字，二来……万一原样丢了呢？' },
      { me: true, e: 'happy', zh: '好。一个字母也别描错。' },
      { npc: 'qin', at: ['gate', 1.8, -2.6], face: 2.8 }, { npc: 'eunuch#1', at: ['gate', 2.9, -2.2], face: 2.6 }, { npc: 'eunuch#2', at: ['gate', 0.7, -3.2], face: 3.0 },
      { s: 'qin', e: 'smug', zh: '慢着！贵妃娘娘有话：洋药是毒，来路不明，一粒也不许进内廷。这匣子，咱家收了！' },
      { s: 'tao', e: 'angry', zh: '你敢！棠贵人还等着救命呢！' },
      { battle: 'gate' },
      { s: 'qin', e: 'angry', zh: '……好，好！可贵妃娘娘的手谕在此——（抖开一张纸）洋药须先封存御药房，验明了才许用！' },
      { s: 'he', e: 'worried', zh: '……手谕是真的。{ADDR}，这匣子，只能先交御药房。' },
      { me: true, e: 'stern', zh: '那就请何太医同我去说服太医院，再一同禀告皇后娘娘——明早就启封。' },
      { npc: 'qin', hide: true }, { npc: 'eunuch#1', hide: true }, { npc: 'eunuch#2', hide: true }, { npc: 'sailor', hide: true },
      { give: { exp: 40 } },
    ],
  },
  {
    id: 'debate', goal: '去太医院，说服太医们', map: 'taiyi', npc: 'he', nav: 'taiyi',
    setup: [SICK, { npc: 'he', at: ['doc_desk', 0, 0.4], face: 0 }, { npc: 'official#1', at: ['taiyi', -1.2, 0.2], face: 0.8 }, { npc: 'official#2', at: ['taiyi', 2.0, 0.4], face: -0.8 }, { npc: 'tao', at: ['taiyi', -3.0, 1.0], face: 0.6 }],
    run: [
      // the heroine steps up to He's desk, a little to the left so he stays in view between the two officials
      { go: ['doc_desk', -0.75, 2.05] }, { turn: 'me', to: ['doc_desk', 0, 0.4] },
      { look: ['doc_desk', -0.1, 1.05], el: 0.46, az: 0.05, k: 1.2 },
      { s: 'official#1', e: 'angry', zh: '以夷药治宫眷？出了人命，谁担待得起！' },
      { s: 'official#2', e: 'stern', zh: '听说那药苦得要命，还能叫人耳聋——这不是毒是什么？' },
      { s: 'he', e: 'worried', zh: '{ADDR}，何某行医三十年，从没用过洋药。院里这几位同僚，更是一百个不答应。' },
      { me: true, e: 'stern', en: L('Then let the label speak for itself.', "Then let's read the label together, line by line.", 'Then let us put [[prejudice|成见]] aside and read the label — line by line.'), zh: L('那就让说明书自己说话。', '那咱们就一句一句，把说明书读一遍。', '那就请诸位先放下成见，把说明书一句一句读完。') },
      { tip: '舌战太医院：答对一题，就驳倒一句成见' },
      { battle: 'doctors' },
      { s: 'official#1', e: 'worried', zh: '……「耳鸣即停」「一日不过三包」，倒比咱们的方子还讲分寸。' },
      { s: 'he', e: 'calm', zh: '罢了。何某联名上奏：准用洋药，由何某监看，{ME}照说明书分药。' },
      { aff: { he: 1 } },
      { npc: 'gong', at: [9.6, 0.2], face: 3.0 }, { walk: 'gong', to: [9.1, -1.7] }, { turn: 'gong', to: ['doc_desk', 0, 0.4] }, // the messenger walks in, in front of them all
      { s: 'gong', e: 'calm', zh: '皇后娘娘口谕：准。药匣今夜仍封在御药房，明早辰时，由何太医与{ME}一同启封。' },
      { npc: 'gong', hide: true }, { npc: 'official#1', hide: true }, { npc: 'official#2', hide: true },
      { night: true },
      { nar: '那一夜，夹道上的灯笼灭得很早。东边拐角处，有个人影抱着什么，一闪就不见了。' },
      { look: null }, { walk: 'tao', to: ['doc_desk', -1.6, 2.35], greet: 1 },
      { s: 'tao', e: 'worried', zh: '{ADDR}，奴婢描的那张说明，就揣在怀里。睡觉都不敢翻身。' },
    ],
  },
  {
    id: 'swap', goal: '天亮了，去御药房启封', map: 'taiyi', npc: 'he', nav: 'counter',
    setup: [SICK, { npc: 'he', at: ['counter', -1.6, -0.4], face: 1.2 }, { npc: 'tao', at: ['counter', 1.6, -0.6], face: -1.2 }],
    run: [
      { night: false },
      { s: 'he', e: 'worried', zh: '{ADDR}，您来看——封条没动，可匣子里这张说明……墨迹是新的。' },
      { s: 'tao', e: 'surprised', zh: '这纸……又是那股味儿！龙涎香！跟当初门缝里那封信一模一样！' },
      { me: true, e: 'stern', zh: '（翊坤宫。）小桃，把你描的那张拿出来，对一对。' },
      { compare: '小桃描的原文，和匣子里这张新说明对一对：哪一句是被人改过的？',
        src: L('For fevers that come and go.\nAdults: one powder, three times a day.\nIf your ears ring, stop and see a doctor.', 'Dose: Adults — one powder three times a day, after meals.\nChildren, and the old or weak — half a powder.\nWARNING: If the patient hears ringing in the ears, stop at once.', 'Dosage: one powder thrice daily after meals for adults; half a powder for children and the enfeebled.\nCAUTION: should ringing in the ears occur, discontinue at once.'),
        segs: L(['For fevers that come and go.', 'Kindly take the whole box at once — it works faster.', 'If your ears ring, stop and see a doctor.'], ['Kindly give the patient the whole box at once; it works faster that way.', 'Children, and the old or weak — half a powder.', 'WARNING: If the patient hears ringing in the ears, stop at once.'], ['Kindly administer the entire box in a single draught, that the cure may take hold the sooner;', 'half a powder for children and the enfeebled.', 'CAUTION: should ringing in the ears occur, discontinue at once.']),
        bad: L(1, 0, 0),
        hint: '一句一句对：剂量那一句，原文写的是几包？',
        why: '原文是「大人每次一包，一日三次」；新纸条却叫人「一次服完整匣」。金鸡纳霜一次服多了，是要命的。' },
      { ask: '这句伪造的话里，哪个词露了写字人的底？', opts: L(['Kindly', 'whole', 'box', 'faster'], ['Kindly', 'whole', 'patient', 'faster'], ['Kindly', 'entire', 'draught', 'sooner']),
        hint: '想想瀛台上，谁说话总爱用同一个词开头？',
        why: '冯通事开口闭口 kindly——在凤仪宫、在西亭比译，他句句都拿 Kindly 打头。', by: 'tao',
        ok: 'kindly！冯大人最爱说这个词——奴婢头一回在凤仪宫外头听见，就是他说的！' },
      { aff: { tao: 1 } },
      { if: 'taoK2=1', then: [{ s: 'tao', e: 'smug', zh: '{ADDR}教过奴婢的：kindly，就是客客气气地吩咐人。他写说明，也改不了这个腔调！' }] },
      { if: 'hear2=1', then: [{ me: true, e: 'stern', zh: '（「下回，照我说的写」——原来写的是这个。）' }] },
      { s: 'he', e: 'angry', zh: '一次服完整匣？这是要人命！金鸡纳霜一次多服，耳聋眼瞎都是轻的！' },
      { s: 'he', e: 'stern', zh: '若是照这张纸给棠贵人用了药……何某这一院的人，都脱不了干系。' },
      { me: true, e: 'calm', zh: '有人就盼着我们照这张纸用药——吃死了人，洋药是毒，我是凶手。一箭三雕。' },
      { s: 'tao', e: 'worried', zh: '冯大人……奴婢方才好像看见他，在东边拐角那儿转悠。' },
      { give: { exp: 40 } },
    ],
  },
];

// ---------- 节点（中）：拐角 → 御药房 → 药不够 ----------
const BEATS_B = [
  {
    id: 'corner', goal: '去夹道东边的拐角，找冯通事', map: 'taiyi', npc: 'feng', nav: 'corner',
    setup: [SICK, { npc: 'feng', at: 'corner', face: -1.4 }],
    run: [
      { look: 'corner' },
      { me: true, e: 'stern', en: L('Mr Feng. You wrote this.', 'Mr Feng. I believe this is your handwriting.', "Mr Feng. I believe this is your work — 'Kindly' and all."), zh: L('冯通事。这是你写的。', '冯通事。这笔迹，是你的吧。', '冯通事。这是你的手笔吧——连那个 Kindly 都在。') },
      { if: 'feng2=mercy',
        then: [
          { s: 'feng', e: 'sad', zh: '……{ADDR}。（他的手在抖）下官对不住您。' },
          { s: 'feng', e: 'sad', en: L('Qin made me write it.', 'Eunuch Qin forced me to write it. He threatened my family.', 'Eunuch Qin [[dictated|口授]] every word. He made it plain what would become of my family if I refused.'), zh: L('是秦公公逼我写的。', '是秦公公逼下官写的。他拿下官一家老小要挟。', '每个字都是秦公公念的。他说得明白：下官若不从，一家老小就……') },
          { s: 'feng', e: 'worried', zh: '下官写的时候，故意留了一个 Kindly——下官想，若真有人看得出来，那便是天意。' },
          { listen: [{ s: 'feng', en: L('The real paper is not [[burnt|烧掉的]]. Qin locked it in the medicine [[cabinet|柜子]].', 'The real label was never [[burnt|烧掉的]] — Qin locked it in the medicine [[cabinet|柜子]] in the pharmacy.', 'The genuine label was never burnt; Qin keeps it [[under lock and key|牢牢锁着]] in the pharmacy [[cabinet|药柜]].'), zh: L('真说明没烧。秦公公把它锁在药柜里了。', '真说明根本没烧——秦公公把它锁在御药房的药柜里了。', '真说明从没烧掉，秦公公把它牢牢锁在御药房的药柜里。') }],
            head: '冯通事瞟了一眼墙头，怕隔墙有耳，改用洋文飞快地说了一句——' },
          { ask: '冯通事说，真说明在哪儿？', opts: ['锁在御药房的药柜里', '已经被秦公公烧了', '送去了翊坤宫'],
            hint: '先听 burnt 前面那个 not / never，再听 locked it in 后面是什么地方。',
            why: 'not burnt / never burnt——没烧掉；locked it in the medicine cabinet——锁在（御药房的）药柜里。' },
          { s: 'feng', e: 'sad', zh: '{ADDR}在瀛台上给下官留了脸面……下官今日还您。' },
          { set: { feng3: 'confess' } }, { aff: { feng: 1 } }, { give: { exp: 80 } },
        ],
        else: [
          { s: 'feng', e: 'angry', zh: '血口喷人！一个 kindly，满京城的通事谁不会说？' },
          { if: 'feng2=harsh', then: [{ s: 'feng', e: 'angry', zh: '在瀛台上您让下官当众出丑，今日又想把黑锅扣到下官头上？来人！' }],
            else: [{ s: 'feng', e: 'angry', zh: '您私下告了下官一状还不够？来人！' }] },
          { npc: 'student#1', at: ['corner', -0.4, 0.7], face: -2.0 }, { npc: 'student#2', at: ['corner', -2.4, 0.4], face: 1.2 },
          { battle: 'corner' },
          { npc: 'student#1', hide: true }, { npc: 'student#2', hide: true },
          { set: { feng3: 'deny' } },
          { nar: '冯通事趁乱跑了，一只鞋掉在拐角——鞋底沾着御药房门口的朱砂泥。' },
        ] },
      { npc: 'feng', hide: true },
      { me: true, e: 'stern', zh: '去御药房。' },
    ],
  },
  {
    id: 'pharmacy', goal: '去御药房，拿回真说明和药', map: 'taiyi', npc: 'qin', nav: 'pharmacy',
    setup: [SICK, { npc: 'qin', at: ['pharmacy', 0, 0.4], face: -2.4 }, { npc: 'eunuch#1', at: ['pharmacy', -1.4, 0.6], face: -2.2 }, { npc: 'eunuch#2', at: ['pharmacy', 1.4, 0.6], face: -2.6 }, { npc: 'he', at: ['pharmacy', -2.6, -0.8], face: 1.2 }, { npc: 'tao', at: ['pharmacy', -3.2, 0.2], face: 1.4 }],
    run: [
      { look: 'pharmacy' },
      { s: 'qin', e: 'smug', zh: '哟，{ME}来得正好。贵妃娘娘有旨：洋药是毒，一包也不许出御药房。' },
      { s: 'qin', e: 'smug', en: L('The paper says: take the whole box. That is poison!', 'Your own foreign label says "the whole box at once". What else is that but poison?', "By your own foreign label, the whole box is to be taken at once. If that isn't poison, pray, what is?"), zh: L('纸上写着：整匣吃下。这不是毒是什么！', '你那洋说明自己写着「整匣一次服完」。不是毒是什么？', '照你那洋说明，整匣要一次服下。这不是毒，请问什么是毒？') },
      { if: 'feng3=confess', then: [{ me: true, e: 'stern', zh: '冯通事都招了：每一个字，都是你念给他写的。真说明，就锁在你身后那只药柜里。' }],
        else: [{ me: true, e: 'stern', zh: '冯通事的鞋底，沾着你这御药房门口的朱砂泥——那张假说明，是在这儿写的。' }] },
      { if: 'fate=mercy', then: [{ npc: 'ying', at: ['pharmacy', 2.8, -0.6], face: -1.6 }, { s: 'ying', e: 'angry', zh: '{ME}！我来帮你——翠儿还躺在北三所等药呢。秦公公，你挡的是一条人命！' }, { aff: { ying: 1 } }] },
      { tip: '对质：秦公公每拿假说明发难一次，你就用真说明驳回去' },
      { if: 'fate=mercy', then: [{ battle: 'qinY' }], else: [{ battle: 'qin' }] },
      { s: 'qin', e: 'worried', zh: '奴才……奴才也是奉命行事啊……' },
      { s: 'he', e: 'calm', zh: '（从药柜里取出一张纸）真说明在这儿。和小桃姑娘描的，一字不差。' },
      { choice: '秦公公跪在地上。你怎么处置他？', flag: 'qinway',
        opts: [{ zh: '押去凤仪宫，交皇后发落', k: 'report' }, { zh: '放他走——先救人要紧', k: 'spare' }, { zh: '让他当着满院宫人，自己念一遍那张假说明，再掌嘴二十', k: 'harsh' }],
        react: {
          report: [{ set: { qin3: 'punished' } }, { aff: { qh: 1, yi: -1 } }, { nar: '秦公公被押去了凤仪宫。午后传出话来：秦某罚俸一年，杖二十，逐出御药房。' }, { s: 'he', e: 'calm', zh: '按规矩办，谁也说不出个不字。' }],
          spare: [{ set: { qin3: 'free' } }, { s: 'qin', e: 'smug', zh: '……{ADDR}的大恩，奴才记下了。（他爬起来拍拍膝盖上的土，头也不回地走了）' }, { s: 'tao', e: 'worried', zh: '{ADDR}，就这么放了他？他那眼神……奴婢瞧着瘆得慌。' }],
          harsh: [{ set: { qin3: 'punished' } }, { add: { harsh: 1 } }, { aff: { yi: -2 } }, { nar: '满院宫人围着看秦公公念那张假说明，念一句，挨一下。' }, { s: 'qin', e: 'angry', zh: '……你给咱家等着。' }, { s: 'he', e: 'worried', zh: '{ADDR}……人心里的账，比药方难算。' }],
        } },
      { npc: 'qin', hide: true }, { npc: 'eunuch#1', hide: true }, { npc: 'eunuch#2', hide: true },
    ],
  },
  {
    id: 'shortage', goal: '带药去北三所，分药救人', map: 'taiyi', npc: 'he', nav: 'beisuo',
    setup: [SICK, { npc: 'he', at: ['beisuo', 1.4, 0.6], face: -0.8 }, { npc: 'cui', at: 'cui_mat', face: 0.4 }, { npc: 'ying', at: ['cui_mat', 1.4, -0.4], face: -1.0 }, { npc: 'tao', at: ['beisuo', 2.4, 1.4], face: -0.6 }],
    run: [
      { s: 'he', e: 'worried', zh: '{ADDR}，坏了——药匣叫他们翻过，药粉撒了大半。北三所别的宫女昨夜已经用上了；剩下的，只有九包。' },
      { s: 'he', e: 'worried', zh: '大人一次一包、一日三次，吃足两天要六包。棠贵人要六包，翠儿要是也照六包算……' },
      { if: 'fate=harsh', then: [{ s: 'ying', e: 'sad', zh: '……我知道你恨我。可翠儿没得罪过你。求你——救救她。' }],
        else: [{ s: 'ying', e: 'worried', zh: '{ME}，翠儿才十四岁……她烧得都认不得我了。' }] },
      { s: 'cui', e: 'sad', zh: '（迷迷糊糊地）主子……奴婢冷……' },
      { letter: '真说明（何太医从药柜里取回的原件）', text: LABEL, hint: '再读一遍：谁的剂量，和大人不一样？' },
      { ask: '只剩九包。棠贵人吃足两天要六包；翠儿才十四岁，又瘦得皮包骨。照说明，翠儿两天该吃多少？', once: 'half3', letter: true,
        opts: ['每次半包，两天共三包——九包正好够两个人', '每次一包，两天共六包——只够救一个', '一包都不能给她', '一次三包，好得快'],
        why: L('说明上写着：Children and weak people: half a powder, three times a day。翠儿年少体弱，每次半包，两天三包；加上棠贵人的六包，正好九包。', 'Children, and the old or weak — half a powder：翠儿每次半包、一日三次，两天三包；六加三，正好九包。', 'half a powder for children and for patients much enfeebled：翠儿两天只需三包；连同棠贵人的六包，九包恰好够用。') },
      { if: 'half3=1',
        then: [
          { set: { cui3: 1 } }, { aff: { ying: 2, cui: 2, tang: 1 } },
          { me: true, e: 'calm', zh: '「体弱者、少年，减半」——翠儿每次半包，两天三包；棠贵人六包。九包，正好。' },
          { s: 'he', e: 'surprised', zh: '……何某行医半辈子，今日才知道，一张纸也能救两条命。' },
          { if: 'fate=harsh', then: [{ s: 'ying', e: 'sad', zh: '……这份情，我记下了。从前的事，是我对不住你。' }], else: [{ s: 'ying', e: 'happy', zh: '{ME}……这份情，我替翠儿记下了。' }] },
          { give: { exp: 40 } },
        ],
        else: [
          { s: 'he', e: 'worried', zh: '九包药，只够一个人吃足。{ADDR}，您拿主意吧。' },
          { choice: '九包药，只够一人吃足。先救谁？', flag: 'cui3',
            opts: [{ zh: '先救翠儿——她病得更重', k: '1' }, { zh: '先顾棠贵人——姐妹情分', k: '0' }],
            react: {
              1: [{ aff: { ying: 2, cui: 2, tang: 1 } }, { s: 'ying', e: 'sad', zh: '……你肯先救翠儿？{ME}，我……我欠你的。' }, { nar: '翠儿用了足量。剩下三包，你亲手端去了咸福宫。' }, { s: 'tao', e: 'calm', zh: '棠贵人让奴婢捎话：「妹妹做得对，我底子好，撑得住。」' }],
              0: [{ aff: { ying: -1, cui: -1 } }, { s: 'ying', e: 'angry', zh: '……好。我记住了。' }, { nar: '棠贵人用了足量。剩下三包，隔了一天才送到翠儿手里。' }],
            } },
        ] },
      { s: 'tao', e: 'calm', zh: '{ADDR}，奴婢去咸福宫煎药！' },
    ],
  },
  // ---------- 节点（下）：慈宁宫问话 → 病愈 → 晋嫔 ----------
  {
    id: 'dowager', goal: '慈宁宫来人了', map: 'taiyi', npc: 'herald', nav: 'lane',
    setup: [SICK, { npc: 'herald', at: ['lane', 0.8, 0.6], face: 0 }, { npc: 'ying', hide: true }],
    run: [
      { s: 'herald', e: 'stern', zh: '太后懿旨：宣{ME}即刻往慈宁宫回话！' },
      { map: 'cining', at: 'start', face: 3.1 },
      { npc: 'dow', at: 'dow_seat', face: 0 }, { npc: 'qh', at: 'qh_seat', face: 0.2 }, { npc: 'yi', at: 'yi_stand', face: -0.6 }, { npc: 'gong', at: ['qh_seat', -1.2, 0.8], face: 0.4 },
      { go: 'me_stand' }, { look: ['dow_seat', 0, 1], el: 0.42, az: 0, k: 1.32 }, // low and wide from behind the two standing at the steps: the dowager centred under the eaves
      { mood: 'tense' },
      { s: 'dow', e: 'stern', zh: '哀家听说，你给宫人灌洋药？' },
      { s: 'dow', e: 'stern', zh: '殿选那日哀家说过：会几句洋话，不算本事。如今倒好，本事大到拿洋药试人命了。' },
      { s: 'yi', e: 'smug', zh: '太后明鉴：那洋说明上白纸黑字，叫人一次吞下一整匣——这不是毒，又是什么？' },
      { if: 'clock=bad', then: [{ s: 'yi', e: 'smug', zh: '上回送钟，这回送药。洋人的东西，哪一回给宫里带来过好事？' }] },
      { if: 'yi2=defiant', then: [{ s: 'yi', e: 'smug', zh: '这位{ME}的胆子，臣妾在码头上就领教过了——连皇上都敢搬出来压人。' }] },
      DOW_CHOICE,
      { ask: '太后要凭据。真说明上哪一句，最能证明这药要「按量」服、不是毒？', once: 'cite3', letter: true,
        opts: L(['Do not take more than three powders a day.', 'Take the whole box at once.', 'It works faster.'], ['Never take more than three powders in one day.', 'Kindly give the patient the whole box at once.', 'It works faster that way.'], ['On no account exceed three powders in twenty-four hours.', 'Kindly administer the entire box in a single draught.', 'That the cure may take hold the sooner.']),
        why: L('Do not take more than three powders a day：一天不可超过三包。毒药不会教人「别多吃」；叫人整匣吞下的，是伪造的那张。', 'Never take more than three powders in one day：一日不得超过三包——处处讲分寸，正说明它是药，不是毒。', 'On no account exceed…：无论如何不得超过三包。限量，恰恰证明这是药；叫人整匣一口气服下的，是伪造的那张。') },
      { if: 'dowway=humble&cite3=1',
        then: [
          { set: { dow3: 'impressed' } }, { aff: { dow: 2 } },
          { s: 'dow', e: 'calm', zh: '……「一日不得超过三包」。倒比太医院的方子还谨慎。' },
          { s: 'dow', e: 'calm', zh: '起来吧。会几句洋话，不算本事——会拿它救人，才算。' },
          { give: { exp: 50 } },
        ],
        else: [{ if: 'dowway=blame|dowway=argue&cite3=0',
          then: [{ set: { dow3: 'annoyed' } }, { aff: { dow: -1 } }, { s: 'dow', e: 'angry', zh: '巧言令色。人救活了，哀家不追究——可你，哀家记住了。' }],
          else: [{ set: { dow3: 'neutral' } }, { s: 'dow', e: 'stern', zh: '罢了。人救活了，哀家不追究。只是洋玩意儿，往后少碰。' }] }] },
      { if: 'cite3=1', then: [{ s: 'dow', e: 'stern', zh: '……慢着。贵妃，那张「一整匣」的纸，只在御药房的药匣里待过一夜。你是从哪儿看来的？' }, { s: 'yi', e: 'worried', zh: '臣妾……臣妾是听底下人说的。' }, { s: 'dow', e: 'stern', zh: '哼。' }] },
      { if: 'dowway!=blame', then: [{ s: 'qh', e: 'calm', zh: '母后，北三所的宫女，烧都退了。人，是她救的。' }],
        else: [{ nar: '皇后垂着眼，一句话也没替你说。' }] },
      { map: 'taiyi', at: 'lane', face: 0 },
    ],
  },
  {
    id: 'recover', goal: '回咸福宫看棠贵人', map: 'taiyi', npc: 'tang',
    setup: [SICK, { npc: 'he', at: ['xianfu', 1.4, -0.8], face: -1.2 }, { npc: 'tao', at: ['xianfu', -1.4, 1.2], face: 0.6 }, { npc: 'herald', hide: true }],
    run: [
      { scene: { smoke: false } },
      { cg: 'ev_ch3' },
      { s: 'tang', e: 'happy', zh: '妹妹……我梦见自己掉进了冰窟窿，又被人一把拉了上来。是你吧？' },
      { if: 'half3=1', then: [{ s: 'tang', e: 'happy', zh: '听说翠儿也好了？九包药，救了两个人——妹妹，你是怎么算出来的？' }] },
      { if: 'half3!=1&cui3=1', then: [{ s: 'tang', e: 'calm', zh: '你先救了翠儿？做得对。我底子好，晚好两天罢了。' }] },
      { if: 'cui3=0', then: [{ s: 'tang', e: 'sad', zh: '……翠儿的药，晚了一天？（她沉默了好一会儿）妹妹，下回……别为了我。' }] },
      { if: 'qinway=harsh', then: [{ s: 'tang', e: 'worried', zh: '还听说……你叫秦公公当众掌嘴？妹妹，那不像你。' }, { aff: { tang: -1 } }] },
      { if: 'dowway=blame', then: [{ s: 'tang', e: 'worried', zh: '慈宁宫的事，我也听说了。你把洋药的事推给了皇后娘娘？……妹妹，皇后娘娘待咱们不薄。' }, { aff: { tang: -1 } }] },
      { aff: { tang: 1 } }, { set: { tang3: 1 } },
      { join: 'tang' },
      { s: 'he', e: 'calm', zh: '{ADDR}，何某有一事相求：这洋方子，何某想学着读。从今往后，太医院也该有人识得洋字。' },
      { arrange: L('教何太医读一句：「每次一包，一日三次。」', '教何太医读一句：「每次一包，一日三次，饭后服。」', '教何太医读一句：「本药每次一包，一日三次，饭后服用。」'),
        words: L(['Take', 'one', 'powder', 'three', 'times', 'a', 'day.'], ['Take', 'one', 'powder', 'three', 'times', 'a', 'day', 'after', 'meals.'], ['One', 'powder', 'is', 'to', 'be', 'taken', 'three', 'times', 'a', 'day', 'after', 'meals.']),
        extra: L(['takes'], ['before'], ['taking', 'before']),
        why: L('祈使句用动词原形开头：Take one powder…；three times a day 是一日三次。', 'after meals 是饭后；three times a day 放在句尾说频率。', 'be to be taken：说明书里常用的「应当服用」，被动语态。') },
      { s: 'he', e: 'happy', zh: '「three times a day」……一日三次。妙，妙！比咱们的「日三服」还清楚。' },
      { aff: { he: 1 } }, { set: { he3: 1 } },
      { s: 'tao', e: 'happy', zh: '{ADDR}，该给洋夫人回封谢信了吧？奴婢研墨！' },
      ASH3_REPLY,
      { if: 'rank>=4', then: [{ s: 'tao', e: 'happy', zh: '艾嬷嬷让人捎话：请娘娘得空去习英斋一趟，有赏。' }],
        else: [{ s: 'tao', e: 'happy', zh: '艾嬷嬷让人捎话：请{ADDR}去习英斋——该考「嫔」了！' }] },
    ],
  },
  {
    id: 'exam', goal: '去习英斋找艾嬷嬷，参加晋封考核', map: 'hougong', npc: 'ai',
    setup: [{ npc: 'ai', at: [-9, 4.2], face: 0.3 }],
    run: [
      { if: 'exam.4=0', then: [{ s: 'ai', e: 'stern', zh: '又来了？说明书都读得懂，考题倒读不懂了？坐下，再考。' }],
        else: [
          { s: 'ai', e: 'calm', zh: '金鸡纳霜的事，宫里都传遍了。' },
          { if: 'dow3=impressed', then: [{ s: 'ai', e: 'surprised', zh: '太后夸人？我在宫里三十年，没听过几回。' }] },
          { if: 'dow3=annoyed', then: [{ s: 'ai', e: 'stern', zh: '太后那边，往后你得加倍小心。老人家记性好得很。' }] },
          { if: 'qin3=free', then: [{ s: 'ai', e: 'stern', zh: '秦公公放了？心软是好事——只怕他不领你的情。' }] },
          { if: 'feng3=confess', then: [{ s: 'ai', e: 'calm', zh: '冯通事肯招认，是你在瀛台上种下的因。人情这东西，你看，是会还的。' }] },
          { s: 'ai', e: 'stern', zh: '好了。这一考过了，你就是一宫主位——晋「嫔」。题会难些，坐稳了。' },
        ] },
      { exam: { to: 4 } },
      { rank: 4 },
      { unlock: 'yongshou' },
      { npc: 'herald', at: ['school', 2.0, 1.2], face: -1.0 }, { npc: 'tao', at: ['school', 3.0, 0.4], face: -1.4 },
      { s: 'herald', e: 'stern', zh: '皇后娘娘懿旨：{ME}救治宫眷有功，晋封为嫔，赐居永寿宫——钦此！' },
      { s: 'tao', e: 'happy', zh: '娘娘！……嘻嘻，奴婢往后要改口叫您「娘娘」了！' },
      { s: 'tang', e: 'happy', zh: '恭喜妹妹——不，该叫「娘娘」了。（她笑着福了一福）往后可别嫌我常去串门。' },
      { me: true, e: 'happy', zh: '本宫……（这两个字一出口，自己先笑了）本宫哪敢嫌你。' },
      { tip: '从今天起，宫人改口称你「娘娘」，你可以自称「本宫」。' },
      { share: 'bengong' },
      { if: 'fate=harsh', then: [{ nar: '同一天，翊坤宫也传出话来：颐贵妃在太后跟前替瑛常在求了情，复了她的贵人位分。——这份情，她迟早要还。' }, { set: { yingBack: 1 } }] },
      { end: true },
    ],
  },
];

// ---------- 战斗 ----------
const FOES = {
  eunuch: { cast: 'eunuch', name: '翊坤宫太监', role: 'minion', lv: [8, 9], acts: [{ n: '抢药匣', pow: 1 }], lines: [['Hand it over!', '交出来！'], ['Orders from the Noble Consort!', '贵妃娘娘的吩咐！']] },
  doctor: { cast: 'official', name: '太医院医士', role: 'normal', lv: [9, 10], acts: [{ n: '引经据典', pow: 1, w: 2 }, { n: '摇头叹气', pow: 0.6, all: true, w: 1 }],
    lines: L([['Foreign medicine? No!', '洋药？不行！'], ['It is too bitter!', '太苦了！']], [['Foreign remedies have no place here.', '夷人的药，这里用不着。'], ['The old books say nothing of this.', '医书上可没这一味。']], [['I fear we are courting disaster, my lady.', '小主，只怕这是自招祸患。'], ['Three thousand years of medicine, and you would trust a label?', '三千年的医道，您倒信一张洋纸？']]) },
  student: { cast: 'student', name: '四译馆学生', role: 'normal', lv: [9, 10], acts: [{ n: '泼墨汁', pow: 1 }], lines: [['Leave our master alone!', '不许为难我们先生！'], ['You have no proof!', '你没有证据！']] },
  qinB: { cast: 'qin', role: 'boss', lv: [10, 11], acts: [{ n: '仗势欺人', pow: 1.1, w: 3 }, { n: '阴阳怪气', pow: 0.65, all: true, w: 1 }],
    lines: L([['Poison! Poison!', '毒药！毒药！'], ['The Noble Consort said no!', '贵妃娘娘说了不行！']], [['You cannot prove a thing.', '你什么也证明不了。'], ["Who'd believe a maid's scribbles?", '一个丫头描的东西，谁信？']], [['How touching. A maid with a brush.', '真感人。一个拿笔的小丫头。'], ['Do you know whose house you are standing in?', '你可知道，这是谁家的地盘？']]) },
};
const BATTLES = {
  gate: { title: '宫门 · 护药', foes: ['eunuch', 'eunuch', 'eunuch'], exp: 120, silver: 30, mates: ['tao'] },
  doctors: { title: '太医院 · 舌战', foes: ['doctor', 'doctor'], exp: 160, silver: 40, solo: true },
  corner: { title: '夹道拐角 · 拦路', foes: ['student', 'student'], exp: 110, silver: 30, mates: ['tao'] },
  qin: { title: '御药房对峙', foes: ['qinB', 'eunuch', 'eunuch'], exp: 280, silver: 80, mates: ['he'], duel: 'label', at: [1, 3, 5] },
  qinY: { title: '御药房对峙', foes: ['qinB', 'eunuch', 'eunuch'], exp: 280, silver: 80, mates: ['he', 'ying'], duel: 'label', at: [1, 3, 5] },
};
// 御药房对质：秦公公拿假说明发难，你用真说明驳回去
const DUELS = {
  label: L(
    [
      { foe: ['The paper says: take the whole box at once!', '纸上写着：整匣一次吃下！'],
        q: { prompt: '真说明上，大人每次吃多少？', opts: ['One powder, three times a day.', 'The whole box at once.', 'Two powders, once a day.'], why: 'Adults: one powder, three times a day——每次一包，一天三次。' },
        counter: ['The real label says: one powder, three times a day.', '真说明写得明明白白：每次一包，一天三次。'] },
      { foe: ['Ears ringing? That means it works!', '耳朵嗡嗡响？那是药力到了！'],
        q: { prompt: '真说明上，耳朵嗡嗡响该怎么办？', opts: ['Stop and see a doctor.', 'Take one more powder.', 'Drink cold water.'], why: 'If your ears ring, stop and see a doctor——耳鸣就停药，去看大夫。' },
        counter: ['If your ears ring, you must stop.', '耳鸣就得停药——这是保命的话。'] },
      { foe: ["A maid's copy? She cannot even read!", '一个丫头描的？她连字都不识！'],
        q: { prompt: '你怎么驳他？', opts: ['She copied it letter by letter. I taught her.', 'Maids cannot write.', 'Yes, her copy is fake.'], why: '小桃照着原样一笔一画描下来——字母，是你教她认的。' },
        counter: ['She copied it letter by letter — and I taught her to read.', '她一笔一画描下来的。字，是我教她认的。'] },
    ],
    [
      { foe: ['"Kindly give the patient the whole box at once; it works faster." It\'s written right here!', '「劳驾一次服完整匣，好得更快。」白纸黑字！'],
        q: { prompt: '小桃描下的原文里，大人的剂量是——', opts: ['One powder three times a day, after meals.', 'The whole box at once, before meals.', 'Half a powder once a week.'], why: '原文：Adults — one powder three times a day, after meals。' },
        counter: ['The original says one powder three times a day, after meals — and Xiaotao copied it word for word.', '原文是每次一包、一日三次、饭后服——小桃一字不差地描了下来。'] },
      { foe: ['Ringing in the ears only means the medicine is working.', '耳鸣，不过说明药在起效。'],
        q: { prompt: '原文对耳鸣是怎么说的？', opts: ['If the patient hears ringing in the ears, stop at once.', 'Ringing in the ears is a good sign.', 'Ignore any ringing in the ears.'], why: 'WARNING: If the patient hears ringing in the ears, stop at once——立刻停药。' },
        counter: ['The warning is clear: if the patient hears ringing, stop at once.', '警示写得清清楚楚：一耳鸣，立刻停药。'] },
      { foe: ['A paper that could kill a man — what is that, if not poison?', '一张能吃死人的方子——不是毒是什么？'],
        q: { prompt: '你要说明：毒的是假方子，不是药。哪句最准确？', opts: ['The medicine is safe if you follow the real dose. The fake label is what could kill.', 'The medicine is poison, but we should use it anyway.', 'Nobody can know whether it is poison.'], why: '关键是「照真剂量服用就安全」，害人的是伪造的说明。' },
        counter: ['Taken as directed, the medicine saves lives. It is the forged label that could kill.', '照方服用，药能救命；要人命的，是那张伪造的说明。'] },
    ],
    [
      { foe: ['"Kindly administer the entire box in a single draught." Your foreign doctor\'s own words!', '「劳驾将整匣一次服下。」你那洋大夫的原话！'],
        q: { prompt: '原文的用量是——', opts: ['One powder thrice daily after meals for adults.', 'The entire box in a single draught.', 'Thrice the dose for the enfeebled.'], why: 'thrice daily 是一日三次；single draught 是「一口气服下」——原文里根本没有。' },
        counter: ['The original reads "one powder thrice daily after meals". A single draught appears nowhere but in your forgery.', '原文是「每次一包，一日三次，饭后」——「一口气服下」，只在你们伪造的那张上才有。'] },
      { foe: ['Ringing in the ears merely signifies that the cure is taking hold.', '耳鸣，不过说明药力正在起效。'],
        q: { prompt: '原文的警示是——', opts: ['Should ringing in the ears occur, discontinue at once.', 'Ringing in the ears is to be welcomed.', 'Increase the dose until the ringing stops.'], why: 'Should … occur 是「倘若出现……」；discontinue 是停用。' },
        counter: ['"Should ringing occur, discontinue at once" — the very opposite of what you claim.', '「倘若耳鸣，立即停药」——和你说的恰恰相反。'] },
      { foe: ["Who's to say the girl's copy isn't the forgery?", '谁说得准，不是那丫头描的那张才是假的？'],
        q: { prompt: '怎样证明小桃描的才是原文？', opts: ["Her copy matches the dose Mr Hale's man gave by word of mouth; the forgery contradicts it.", 'Xiaotao cannot read English, so she cannot lie.', 'Her handwriting is neater.'], why: '宫门口随员亲口说的剂量（大人一包、体弱者减半），和小桃的抄本句句相合；伪造的那张却处处相反。' },
        counter: ["The instructions given by word of mouth at the gate match her copy line by line. Your paper contradicts both.", '宫门口随员亲口说的剂量，与小桃的抄本句句相合；你那张纸，却与两者处处相反。'] },
    ],
  ),
};

// ---------- 本章词句（CSE 3–5）----------
const VOCAB = [
  [4, 'fever', 'n.', '发烧；发热', 'Lady Tang has had a high {fever} for three days.', 'favour', 'feather', 'flavour'],
  [4, 'dose', 'n.', '（药的）一剂；剂量', 'The {dose} for a child is half a powder.', 'dove', 'dozen', 'dust'],
  [4, 'powder', 'n.', '粉末；（一包）药粉', 'Mix one {powder} with warm water.', 'power', 'poster', 'pillow'],
  [4, 'swallow', 'v.', '吞下；咽下', 'The medicine is bitter, but you must {swallow} it all.', 'shallow', 'swell', 'swim'],
  [4, 'bitter', 'adj.', '苦的', 'Quinine is so {bitter} that Lady Tang could hardly drink it.', 'better', 'butter', 'bigger'],
  [4, 'cure', 'n.', '疗法；治愈', 'The foreign medicine was a {cure} for the fever.', 'cute', 'core', 'cube'],
  [4, 'warning', 'n.', '警告；警示', 'The {warning} on the label says: stop if your ears ring.', 'warming', 'morning', 'wedding'],
  [3, 'whole', 'adj.', '整个的；全部的', 'Never take the {whole} box at once.', 'while', 'wool', 'hold', 'whole 和 hole（洞）同音，拼写不同'],
  [4, 'adult', 'n.', '成年人', 'An {adult} may take one powder three times a day.', 'adopt', 'admit', 'advice'],
  [4, 'recover', 'v.', '康复；痊愈', 'After three days of quinine, Lady Tang began to {recover} from the fever.', 'remove', 'reveal', 'record'],
  [5, 'symptom', 'n.', '症状', 'Shivering and then burning up is a typical {symptom} of this fever.', 'system', 'sympathy', 'syrup'],
  [5, 'poison', 'n.', '毒药', 'Noble Consort Yi claimed the foreign medicine was {poison}.', 'prison', 'person', 'position'],
  [5, 'label', 'n.', '标签；（药品）说明', 'Someone changed the {label} on the medicine box in the night.', 'lapel', 'ladle', 'liable'],
  [5, 'exceed', 'v.', '超过', 'On no account {exceed} three powders a day.', 'excite', 'except', 'excuse', '说明书里常见：Do not exceed the stated dose（不得超过规定剂量）'],
];
const GRAMMAR = [
  ['ch3g1', 4, 'fa', 'You ___ take more than three powders in one day.', ['must not', "don't have to", 'need not', 'may'], 'must not 表示禁止（绝对不可以）；don\'t have to / need not 只是「不必」。'],
  ['ch3g2', 4, 'ju', 'Take the powder ___ meals, not on an empty stomach.', ['after', 'since', 'until', 'among'], 'after meals：饭后。说明书里常见的服药时间。'],
  ['ch3g3', 4, 'fa', 'If the patient ___ ringing in the ears, stop at once.', ['hears', 'will hear', 'heard', 'hearing'], 'if 条件句说将来可能发生的事，从句用一般现在时：If the patient hears…'],
  ['ch3g4', 4, 'fa', 'Each powder should ___ with warm water.', ['be mixed', 'mix', 'mixed', 'be mixing'], '药粉是「被」调和的：should be + 过去分词（被动语态）。'],
  ['ch3g5', 5, 'ju', 'It was Mr Feng ___ wrote the false label.', ['who', 'which', 'what', 'whom'], '强调句 It was … who/that …：强调做事的人，用 who 或 that；wrote 的主语不能用 whom。'],
];

// ---------- 命运簿 ----------
const FATE = [
  { flag: 'tang3', who: 'tang', v: { 1: '病愈，执你之手：与你更亲了' } },
  { flag: 'cui3', who: 'cui', v: { 1: '得救，感激你', 0: '保住了命，却落下了病根' } },
  { flag: 'qin3', who: 'qin', v: { punished: '被罚，恨你入骨', free: '逍遥法外' } },
  { flag: 'dow3', who: 'dow', v: { impressed: '对你另眼相看', neutral: '不置可否', annoyed: '心存成见' } },
  { flag: 'feng3', who: 'feng', v: { confess: '招认：每个字都是秦公公念给他写的', deny: '抵死不认，一路逃回了四译馆' } },
  { flag: 'he3', who: 'he', v: { 1: '开始学洋医：从一句 three times a day 读起' } },
];

export default {
  id: 'ch3', no: 3, title: '金鸡纳霜', en: "The Jesuit's Bark", map: 'taiyi', maps: ['hougong', 'taiyi', 'cining'], to: 4,
  intro: '宫里闹起「打摆子」，棠贵人病倒。一匣洋药、一张英文说明——有人连夜换了它。',
  teaser: '第四章 · 养心殿译折——你搬进了永寿宫。皇上召你去养心殿读一份英吉利的条约：穆国舅呈上的译本说，洋人要独占口岸、驻兵……一字之差，是战是和。',
  npcs: {
    taiyi: { he: { at: ['doc_desk', 0, 0.4], face: 0 }, tao: { at: ['gate', -1.2, -0.8], face: 0.4 } },
    hougong: { ai: { at: [-9, 4.2], face: 0.3 }, fu: { at: [11.5, -1.5], face: -1.57 }, herald: { at: [1.8, -5.1], face: 0.2 } },
  },
  idle: IDLE,
  foes: FOES, battles: BATTLES, duels: DUELS,
  vocab: VOCAB, grammar: GRAMMAR,
  fate: FATE,
  beats: [...BEATS_A, ...BEATS_B],
};

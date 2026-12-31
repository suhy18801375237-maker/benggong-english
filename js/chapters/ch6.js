// 第六章 · 慈宁问对（永寿宫禁足 → 慈宁宫问对）。目标位分：皇贵妃（CSE 7）
// 主线：颐贵妃拿你写给艾希沃思夫人的求药信，配上一份捏造的「译本」构陷你私通外夷。
// 她赌的是「慈宁宫里没人看得懂英文」——可穆家兄妹自己的密信，也是用英文写的。
// 关键旗标：tang6（棠贵人）、send6/tao6（小桃取信）、proof6（密信）、wit6（证人数）、plea6（答太后）、yi6（处置颐贵妃）
import { L } from '../core.js';

const PI = Math.PI;

// ---------- 信与文书 ----------
// 你写给艾希沃思夫人的信（底稿）
const LETTER_ME = L(
  'Dear Lady Ashworth,\nThank you for the tea. The Empress is ill.\nShe coughs at night and cannot sleep.\nDo you have any [[medicine|药]] for a bad cough?\nIf you do, please send some with your maid.\nI hope Lily is well.\nYour friend,\n{ME_EN}',
  'Dear Lady Ashworth,\nThank you for the lovely tea. I am writing because the Empress has been ill for weeks.\nShe coughs all night and can hardly sleep, and our doctors have tried everything.\nIf there is a [[remedy|药方；疗法]] in England for such a cough, would you be kind enough to send some with your maid?\nPlease give my love to Lily.\nYour friend,\n{ME_EN}',
  'Dear Lady Ashworth,\nThank you for the exquisite tea. I write with a heavy heart: Her Majesty the Empress has been unwell for some weeks, and her cough allows her little rest.\nOur physicians have done all they can. Should there be a [[remedy|药方；疗法]] in England for such a cough, I would be most [[grateful|感激的]] if you could send some by your maid.\nMy fondest regards to Lily.\nEver your friend,\n{ME_EN}',
);

// 回合一：原信 vs 四译馆「译本」
const COMPARE_1 = {
  compare: '原信和四译馆的译本，一段一段对：哪一段是原文里根本没有的？',
  src: L(
    'The Empress is ill. She coughs at night and cannot sleep. Do you have any medicine for a bad cough? If you do, please send some with your maid.',
    'She coughs all night and can hardly sleep, and our doctors have tried everything. If there is a remedy in England for such a cough, would you be kind enough to send some with your maid?',
    'Our physicians have done all they can. Should there be a remedy in England for such a cough, I would be most grateful if you could send some by your maid.',
  ),
  segs: L(
    ['皇后病了，夜里咳嗽，睡不着。', '你们可有什么好东西？宫中无主，正是时机。', '若有，请让侍女捎些来。'],
    ['皇后整夜咳嗽，几乎无法入睡；', '太医们什么法子都试过了。', '贵国若有可乘之机，请速派侍女密报于我。'],
    ['太医们已尽了全力。', '英吉利若有治这种咳嗽的良方，', '我必以宫中消息相报，请派侍女来取。'],
  ),
  bad: L(1, 2, 2),
  why: L(
    '「Do you have any medicine for a bad cough?」问的是「有没有治重咳的药」。「宫中无主，正是时机」——原文一个字都没有。',
    'remedy 是「药方、疗法」，被译成了「可乘之机」；would you be kind enough to send some 是客客气气地请对方「捎一些来」，被译成了「密报」。',
    'I would be most grateful 只是「不胜感激」，被译成了「必以宫中消息相报」；send some by your maid 是「托侍女捎些来」，不是「派侍女来取消息」。',
  ),
  hint: '一段一段对：原文里，真有这个意思吗？',
  once: 'q61',
};

// 回合二：艾希沃思夫人的回信（译生当庭念）
const ASH_REPLY = [
  { s: 'student', en: L('My dear friend, I am so sorry the Empress is ill.', 'My dear friend, I was so sorry to hear that the Empress is unwell.', "My dearest friend, I was [[grieved|难过的]] to learn of Her Majesty's illness."), zh: '亲爱的朋友：听说皇后病了，我很难过。' },
  { s: 'student', en: L('My maid will bring you some cough [[syrup|糖浆]] tomorrow.', 'I am sending a bottle of cough [[syrup|糖浆]] with my maid tomorrow.', 'My maid shall bring you a bottle of cough [[syrup|糖浆]] tomorrow.'), zh: '明天，我的侍女会给你送一瓶止咳糖浆。' },
  { s: 'student', en: L('Please tell me if it helps. — Margaret', 'Do let me know whether it helps. — Margaret', 'Pray write and tell me whether it brings her any [[relief|缓解]]. — Margaret'), zh: '请告诉我管不管用。——玛格丽特' },
];

// 回合三：颐贵妃写给穆国舅的密信（她嘴上最瞧不起洋文，密信却全用英文写——好让宫里没人看得懂）
const SECRET_FULL = L(
  'Brother,\nThe ships come on the fifteenth. Hide the silver in the tea boxes.\nThe [[translation|译本]] of her letter is ready.\nNo one in Cining can read English. No one will know.\nBurn this.\n— Y.',
  "Brother,\nThe ships will arrive on the fifteenth. Hide the silver under the tea, as before.\nAs for {ME_EN}'s letter, our man at the Translators' Office has prepared a [[suitable|合适的；合用的]] translation.\nNo one in Cining reads English, so no one will know.\nBurn this letter.\n— Y.",
  "Brother,\nThe ships are due on the fifteenth. Conceal the silver beneath the tea, as before; the [[customs|海关]] men have been paid.\nAs for {ME_EN}'s letter, our man among the translators has produced a suitably [[damning|足以定罪的]] translation.\nNot a soul in Cining can read English — who is to [[contradict|反驳]] it?\nBurn this.\n— Y.",
);
const SECRET_HALF = L(
  'Brother,\nThe ships come on the fifteenth. Hide the silver in the tea boxes.\nThe trans……（以下烧毁）',
  "Brother,\nThe ships will arrive on the fifteenth. Hide the silver under the tea, as before.\nAs for {ME_EN}'s letter, our man at the……（以下烧毁）",
  "Brother,\nThe ships are due on the fifteenth. Conceal the silver beneath the tea, as before; the [[customs|海关]] men have been paid.\nAs for {ME_EN}'s letter, our man among……（以下烧毁）",
);
// 小桃当庭念的那一句（与密信同档）
const TAO_LINE = L('"No one in Cining can read English."', '"No one in Cining reads English, so no one will know."', '"Not a soul in Cining can read English — who is to contradict it?"');

// ---------- 对质：慈宁问对（颐贵妃发难三次） ----------
const INQUIRY = L(
  [
    { foe: ['Your letter asks the English for help against the palace!', '你的信分明是求洋人对付宫里！'],
      q: { prompt: '你的信里到底求了什么？用英文驳她。', opts: ['I only asked her for medicine for the Empress.', 'Yes, but the English are good people.', 'I never wrote to anyone in my life.'], why: '先摆事实：信里求的是 medicine（药），给皇后治咳嗽。「是的，但……」等于认了；「从没写过信」是撒谎，一查就穿。' },
      counter: ['I only asked for medicine for the Empress.', '我只是替皇后求药。'] },
    { foe: ['The translation is clear. Do you call the translator a liar?', '译本写得明明白白，你是说译生撒谎？'],
      q: { prompt: '别和她吵，提一个公道的办法。', opts: ['Let someone else check the translation, please.', 'Yes! He is a liar and a fool!', 'Fine. The translation is right.'], why: '在太后面前，最有力的是请人复核，而不是骂人，更不是认输。' },
      counter: ['Let another translator check it, word by word.', '请另一位通事来，逐字核对。'] },
    { foe: ['Only a traitor writes to foreigners!', '只有叛徒才给洋人写信！'],
      q: { prompt: '堂堂正正地回她：你的信不怕人看。', opts: ['My letters are open. Anyone may read them.', 'Then you are a traitor too.', 'I will never write again, I promise.'], why: '你的底气在于信是光明正大写的：Anyone may read them。反咬一口、或者赌咒发誓，都显得心虚。' },
      counter: ['My letters hide nothing. Read every word.', '我的信没有一个字见不得人，尽管逐字去读。'] },
  ],
  [
    { foe: ['Your letter begs the English to take advantage of a palace without a mistress!', '你的信求英吉利人趁后宫无主，乘虚而入！'],
      q: { prompt: '原信只写了皇后咳嗽、求一味药。用正式的英语澄清。', opts: ['The letter merely asked Lady Ashworth whether she could find medicine for the Empress.', 'The letter asked the English to come quickly, but for a good reason.', 'I cannot remember what the letter said.'], why: 'merely（只不过）把事情压回原样，再说清求的是什么。第二句等于认了「请人快来」；第三句推说忘了，更可疑。' },
      counter: ['It asked for a remedy — nothing more.', '它求的是一味药，仅此而已。'] },
    { foe: ['The Translators\' Office has spoken. Will you set yourself above the whole office?', '四译馆的译本在此，你要自比整个四译馆高明？'],
      q: { prompt: '不要正面冲撞，提出公开复核。', opts: ["I'd welcome anyone who reads English to examine both versions.", 'The whole office is full of fools.', 'Very well, I accept their translation.'], why: '「欢迎任何懂英文的人对照两个版本」——以退为进，显得坦荡。骂人失了体面，认了就前功尽弃。' },
      counter: ['Let both versions be read side by side. The truth will speak.', '两份并排一读，真假自明。'] },
    { foe: ['A consort who sends letters abroad has already betrayed the palace.', '贵妃私自往外送信，本身就是背叛后宫。'],
      q: { prompt: '回应「私自往外送信」：你的信从不藏，夜里烧信的另有其人。', opts: ['I have never hidden a single letter; I am not the one burning them at night.', 'If writing letters is betrayal, then everyone is guilty.', 'I only wrote because the Empress made me.'], why: '第一句既澄清自己，又点了秦公公夜里烧信——一石二鸟。第二句强词夺理；第三句推给病中的皇后，失了体面。' },
      counter: ['My letters were never hidden. Can Noble Consort Yi say the same?', '我的信从不藏着掖着。颐贵妃敢说同样的话吗？'] },
  ],
  [
    { foe: ['By your own hand, you invited a foreign power to exploit our moment of weakness.', '你亲笔邀外邦趁我朝虚弱之机而入。'],
      q: { prompt: '用最得体的英语指出：译本把你没写过的话安在了你头上。', opts: ['With respect, the translation attributes to me words I never wrote.', 'With respect, the translation is a lie, and so are you.', 'With respect, I may have written something of the sort.'], why: 'attribute … to me 是「把……归到我名下」——不动声色地指出译本无中生有。第二句失礼；第三句自己递了把柄。' },
      counter: ['Every word I wrote is on that page; the rest was written for me.', '我写的每个字都在纸上；其余的，是有人替我写的。'] },
    { foe: ['The Translators\' Office has served this dynasty for two hundred years. Its word is final.', '四译馆侍奉本朝两百年，它的译本便是定论。'],
      q: { prompt: '不否定四译馆，却把裁断权交还太后。', opts: ['Then let the witnesses speak, and let Your Majesty judge for yourself.', 'Two hundred years of errors, then.', 'Then I suppose there is nothing more to say.'], why: '请证人说话、请太后亲断——既尊重又有力。冷嘲热讽和认输都不可取。' },
      counter: ['Let the witnesses speak, and let Your Majesty judge.', '请证人说话，请太后圣断。'] },
    { foe: ['Why else write in a foreign tongue, if not to conceal?', '若不是为了掩人耳目，何必用番邦文字？'],
      q: { prompt: '从容说明：信用什么文字写，看的是读信的人。', opts: ['I wrote in English because my friend reads no Chinese — concealment had nothing to do with it.', 'Because English is more refined than our own tongue.', 'Because I did not want the palace to read it.'], why: '收信人只懂英文，所以写英文——理由光明正大。抬高洋文、贬低本国文字是失言；第三句等于招认。' },
      counter: ['A letter is written in the language of the one who reads it.', '信用什么文字写，看的是读信的人。'] },
  ],
);

// ---------- 有后果的选择 ----------
// 棠贵人夜访（aff.tang < 4 时）：说动她，靠的是情分、利害，还是威逼？
const TANG_TRUE = [
  { s: 'tang', e: 'stern', zh: '……你说得对。明日慈宁宫，我说真话。' },
  { s: 'tang', e: 'calm', zh: '还有一桩：颐贵妃书房里有只紫檀匣子，锁着她和穆府的往来信。我瞥见过一眼——满纸洋文。' },
];
const TANG_REPLY = {
  reply: '棠贵人攥着帕子，不敢看你。你要怎么说动她？',
  flag: 'talk6', por: 'calm', emo: { bond: 'sad', reason: 'calm', cold: 'angry' },
  opts: L(
    [{ en: 'Sister, remember our promise. We walk this road together.', zh: '姐姐，还记得咱们结拜时的话吗？这条路，咱们一起走。', k: 'bond' },
     { en: 'If the Mu family falls, your family is safe. Help me.', zh: '穆家倒了，你父兄才真正安全。帮我。', k: 'reason' },
     { en: 'Lie for her, and you will fall with her.', zh: '你敢替她说谎，就跟她一起完。', k: 'cold' }],
    [{ en: 'Sister, do you remember what we promised? Whatever happens, we face it together.', zh: '姐姐，还记得咱们许过的话吗？不管出什么事，咱们一起扛。', k: 'bond' },
     { en: 'Think it through: as long as the Mu family holds power, your family will never be safe.', zh: '你想一想：穆家一日得势，你父兄就一日不得安生。', k: 'reason' },
     { en: 'If you lie for her, I will make sure you go down with her.', zh: '你若替她说谎，我保证你跟她一起倒。', k: 'cold' }],
    [{ en: 'Sister, we swore we would never walk this road alone. Let us not break that vow now.', zh: '姐姐，咱们发过誓，这条路谁也不让谁一个人走。别在今天破了这个誓。', k: 'bond' },
     { en: "Consider: so long as the Mu family holds the knife, your father's career hangs by a thread.", zh: '你想想：只要刀还握在穆家手里，你父亲的前程就悬在一根线上。', k: 'reason' },
     { en: '[[Perjure|作伪证]] yourself for her, and I promise you will share her fate.', zh: '你若替她作伪证，我保证你和她同一个下场。', k: 'cold' }],
  ),
  react: {
    bond: [{ if: 'aff.tang>=2', then: [{ set: { tang6: 'won' } }, { aff: { tang: 1 } }, ...TANG_TRUE],
      else: [{ set: { tang6: 'betray' } }, { aff: { tang: -3 } }, { s: 'tang', e: 'sad', zh: '……结拜的话，我记得。可我爹娘的命，也是命。妹妹——对不住。' }] }],
    reason: [{ if: 'aff.tang>=1&feng4=testify|aff.tang>=1&ying5=ally|aff.tang>=1&ying5=turned', then: [{ set: { tang6: 'won' } }, { aff: { tang: 1 } }, { s: 'tang', e: 'worried', zh: '你是说……你身边已经有人肯站出来？这一回，穆家真的会倒？' }, ...TANG_TRUE],
      else: [{ set: { tang6: 'betray' } }, { aff: { tang: -3 } }, { s: 'tang', e: 'sad', zh: '利害？你拿什么跟穆家比？你身边……连一个肯出头的人都没有。妹妹，对不住。' }] }],
    cold: [{ set: { tang6: 'betray' } }, { add: { harsh: 1 } }, { aff: { tang: -3 } },
      { s: 'tang', e: 'sad', zh: '……原来在你眼里，我也只是一颗要捏住的棋子。' },
      { s: 'tang', e: 'angry', zh: '那我就照她的话说。反正——你们谁都不会放过我。' }],
  },
};

// 回合二：「堂堂贵妃，为何与外夷私相书信？」
const PLEA_REPLY = {
  reply: '太后盯着你：「堂堂贵妃，为何与外夷私相书信？」——用英文回话，书记官要录进双语供状。',
  flag: 'plea6', por: 'calm', emo: { humble: 'sad', firm: 'stern', blame: 'worried' },
  opts: L(
    [{ en: 'The Empress was ill. I only wanted to help her. If I was wrong, please punish me.', zh: '皇后病了，臣妾只想帮她。若是错了，请太后责罚。', k: 'humble' },
     { en: 'I wrote to a friend for medicine. Every word can be checked.', zh: '臣妾写信给朋友求药，每个字都经得起查。', k: 'firm' },
     { en: 'The Empress told me to write it.', zh: '是皇后让臣妾写的。', k: 'blame' }],
    [{ en: 'I wrote only because the Empress was ill. If I was wrong to write without asking, I will accept any punishment.', zh: '臣妾只因皇后病重才写信。若不该擅自写信，臣妾甘愿领罚。', k: 'humble' },
     { en: 'I wrote to a friend to find a remedy for the Empress, and every word I wrote can be checked.', zh: '臣妾写信给朋友，是为皇后寻药；臣妾写的每个字，都经得起查。', k: 'firm' },
     { en: 'It was really the Empress who wanted me to write to her.', zh: '其实是皇后要臣妾写这封信的。', k: 'blame' }],
    [{ en: 'I wrote out of concern for Her Majesty. If it was improper to do so without leave, I submit to whatever punishment you see fit.', zh: '臣妾写信，是忧心皇后。若未经禀明便擅自写信有失体统，臣妾听凭太后发落。', k: 'humble' },
     { en: 'I wrote to a friend in search of a remedy, Your Majesty, and I will stand by every word.', zh: '臣妾写信给友人，是为寻一味药；每一个字，臣妾都担得起。', k: 'firm' },
     { en: "In truth, Your Majesty, it was at the Empress's request that I wrote.", zh: '回太后，其实是皇后让臣妾写的。', k: 'blame' }],
  ),
  react: {
    humble: [{ aff: { dow: 2 } }, { s: 'dow', e: 'calm', zh: '……知道「未经禀明」四个字，还算是个明白人。' }],
    firm: [{ aff: { dow: 1, qh: 1 } }, { s: 'dow', e: 'stern', zh: '好硬的骨头。哀家不喜欢——可也不讨厌。' }, { emote: 'qh', icon: '♪' }],
    blame: [{ aff: { qh: -2, dow: -1 } },
      { s: 'qh', e: 'sad', zh: '（一怔，随即垂下眼）……是。是本宫让她写的。母后要怪，就怪臣妾吧。' },
      { s: 'dow', e: 'stern', zh: '皇后病成这样，还替你担着。{ME}，你倒是会推。' }],
  },
};

// 处置颐贵妃
const YI6_REPLY = {
  reply: '太后：「你是苦主。你说，该如何处置？」——满殿的人都在等你开口。',
  flag: 'yi6', por: 'calm', emo: { mercy: 'calm', rules: 'stern', harsh: 'angry' },
  opts: L(
    [{ en: 'Please be merciful. Let her copy sutras and think about what she did.', zh: '求太后开恩。让她去抄经思过吧。', k: 'mercy' },
     { en: 'Please follow the palace rules, Your Majesty.', zh: '请太后按宫规处置。', k: 'rules' },
     { en: 'She must be punished. Her family too.', zh: '她必须受罚。她的家族也一样。', k: 'harsh' }],
    [{ en: 'I ask for mercy, Your Majesty. Let her copy sutras in Shoukang Palace and reflect on what she has done.', zh: '臣妾求太后开恩。让她去寿康宫抄经，好好想想自己做过的事。', k: 'mercy' },
     { en: 'Let the palace rules decide, Your Majesty — no more, no less.', zh: '请太后按宫规处置——不多，也不少。', k: 'rules' },
     { en: 'She tried to destroy me. She and her family must pay for it.', zh: '她想毁了臣妾。她和她的家族，都该付出代价。', k: 'harsh' }],
    [{ en: 'If Your Majesty would permit, I would ask for [[clemency|宽恕；从轻发落]]. A lesson learned may serve the palace better than a life ruined.', zh: '若太后恩准，臣妾求从轻发落。让她悔过，或许比毁了她更有益于后宫。', k: 'mercy' },
     { en: 'Let the law of the palace take its course, Your Majesty — neither more nor less.', zh: '请太后依宫规处置——不多，也不少。', k: 'rules' },
     { en: 'She sought my ruin, Your Majesty. Let her, and the house that raised her, answer for it.', zh: '她要置臣妾于死地。让她，和养出她的那个家族，一并抵罪。', k: 'harsh' }],
  ),
  react: {
    mercy: [
      { aff: { dow: 2, yi: 1 } },
      { s: 'dow', e: 'calm', zh: '……你倒比哀家想的宽厚。准了：颐贵妃降为嫔，迁居寿康宫，抄经思过。' },
      { s: 'yi', e: 'sad', en: L('…Why?', '…Why would you spare me?', '…Why would you spare me, of all people?'), zh: '……为什么放过我？' },
      { me: true, e: 'calm', en: L('Because I do not want to become you.', 'Because I refuse to become what you are.', 'Because I refuse to become what you have become.'), zh: '因为我不想变成你。' },
      { emote: 'yi', icon: '…' },
    ],
    rules: [
      { aff: { dow: 1, yi: -1 } },
      { s: 'dow', e: 'stern', zh: '好，就依宫规：褫夺颐贵妃封号，迁居冷宫。穆国舅治家不严，罚俸三年，听候皇上回銮发落。' },
      { s: 'yi', e: 'angry', zh: '……冷宫？我穆家的女儿，进冷宫？' },
    ],
    harsh: [
      { add: { harsh: 1 } }, { aff: { dow: -1, yi: -3 } },
      { s: 'dow', e: 'stern', zh: '……好狠的心。也罢：打入冷宫。穆家一干人等交刑部查办，抄没家产。' },
      { s: 'yi', e: 'angry', en: L('You will be next.', 'In this palace, you will be next.', 'Mark me: in this palace, you will be next.'), zh: '你记着——这宫里，下一个就是你。' },
      { s: 'qh', e: 'worried', zh: '（低声）{ME}……赢了，就够了。' },
    ],
  },
};

// ---------- 战斗 ----------
const FOES = {
  eunuch: { cast: 'eunuch', name: '翊坤宫太监', role: 'minion', lv: [17, 19], acts: [{ n: '扑抢', pow: 1 }], lines: [['Hand it over!', '交出来！'], ['Catch her!', '抓住她！']] },
  guard: { cast: 'guard', name: '收了银子的侍卫', role: 'normal', lv: [17, 19], acts: [{ n: '横枪拦路', pow: 1 }], lines: [['No one passes!', '谁也不许过！'], ['Orders are orders.', '上头有令。']] },
  qin: { cast: 'qin', role: 'elite', lv: [18, 20], acts: [{ n: '阴阳怪气', pow: 1, w: 3 }, { n: '告黑状', pow: 0.6, all: true, w: 1 }],
    lines: L([['Get her!', '拿下她！'], ['You will pay!', '你等着！']], [['Search every room!', '给我挨屋搜！'], ['You cannot hide her!', '你护不住她！']], [['Turn the place upside down!', '给我翻个底朝天！'], ['Confined, and still giving orders?', '禁了足，还摆主子的谱？']]) },
  student: { cast: 'student', name: '四译馆译生', role: 'elite', lv: [18, 20], acts: [{ n: '曲解原文', pow: 1.05, w: 2 }, { n: '引经据典', pow: 0.6, all: true, w: 1 }],
    lines: L([['The translation is right!', '译本没有错！'], ['I only did as I was told…', '我只是奉命……']], [['Every word was checked!', '每个字都核过！'], ['I only did as I was told…', '我只是奉命行事……']], [['The Office does not make mistakes.', '四译馆从不出错。'], ['I merely followed instructions…', '我不过是照吩咐办事……']]) },
  yiB: { cast: 'yi', role: 'boss', lv: [19, 20], acts: [{ n: '诛心之论', pow: 1.15, w: 3 }, { n: '巧言令色', pow: 0.7, all: true, w: 2 }, { n: '泫然欲泣', pow: 0.5, w: 1 }],
    lines: L([['You cannot win this.', '你赢不了的。'], ['Who will believe you?', '谁会信你？']], [['Who would take your word over mine?', '谁会信你而不信我？'], ['Your English cannot save you here.', '你的洋文在这儿救不了你。']], [['In this hall, my word is worth ten of yours.', '在这殿上，我一句话抵你十句。'], ['How eloquent — and how useless.', '说得真好听——可惜没用。']]) },
};
const BATTLES = {
  gate: { title: '永寿宫 · 夜半追兵', foes: ['qin', 'eunuch', 'eunuch'], exp: 320, silver: 60, mates: ['tao'] },
  block: { title: '慈宁宫门 · 拦路', foes: ['guard', 'eunuch', 'guard'], exp: 300, silver: 60, mates: ['ai'] },
  inquiry: { title: '慈宁问对', foes: ['yiB', 'student', 'eunuch'], exp: 640, silver: 200, mates: ['tang'], duel: 'inquiry', at: [1, 3, 5] },
  inquiry_ai: { title: '慈宁问对', foes: ['yiB', 'student', 'eunuch'], exp: 640, silver: 200, mates: ['ai'], duel: 'inquiry', at: [1, 3, 5] },
};

// ---------- 本章词句（CSE 6–8）----------
const VOCAB = [
  [7, 'allege', 'v.', '（未经证实地）声称；指控', 'They {allege} that she leaked palace secrets, but they have no proof.', 'allocate', 'allure', 'allay'],
  [6, 'forge', 'v.', '伪造', 'Only a skilled hand could {forge} the seal of Yikun Palace so well.', 'forage', 'forgive', 'format'],
  [6, 'testify', 'v.', '作证', 'Lady Tang agreed to {testify} before the Empress Dowager.', 'notify', 'justify', 'terrify'],
  [6, 'plead', 'v.', '（为自己）申辩；恳求', 'Kneeling in Cining Palace, she had only one chance to {plead} her case.', 'please', 'pledge', 'plenty'],
  [7, 'slander', 'n.', '诽谤；诬陷', 'What she said about you in court was pure {slander}.', 'slender', 'splendor', 'slumber'],
  [7, 'conspire', 'v.', '密谋；勾结', 'The Mu siblings would {conspire} in English so that no servant could follow.', 'console', 'conserve', 'consign'],
  [6, 'innocent', 'adj.', '清白的；无罪的', 'The letter proves that she is {innocent} of the charge.', 'insolent', 'indignant', 'incident'],
  [7, 'confine', 'v.', '禁闭；限制', 'The Dowager ordered them to {confine} her to Yongshou Palace.', 'confide', 'confirm', 'conform'],
  [7, 'credible', 'adj.', '可信的', 'Without the original letter, her story did not sound {credible}.', 'edible', 'audible', 'credulous'],
  [7, 'verdict', 'n.', '裁决；判决', "The whole palace waited to hear the Dowager's {verdict}.", 'verge', 'vendor', 'velvet'],
  [8, 'fabricate', 'v.', '捏造；编造', 'They had to {fabricate} a whole sentence to make you look guilty.', 'facilitate', 'fascinate', 'fluctuate'],
  [8, 'perjury', 'n.', '伪证（罪）', 'To lie before the Dowager as a witness is {perjury}.', 'penury', 'pedantry', 'periphery'],
  [7, 'contradict', 'v.', '反驳；与……相矛盾', 'No one in Cining could read English, so no one could {contradict} the translation.', 'contribute', 'contract', 'contain'],
  [8, 'acquit', 'v.', '宣判无罪；开释', 'With three witnesses on her side, the Dowager had no choice but to {acquit} her.', 'acquire', 'acquaint', 'equip'],
];
const GRAMMAR = [
  ['ch6g1', 7, 'fa', 'Lady Ashworth wrote that her maid ___ bring the medicine the next day.', ['would', 'will', 'is going', 'shall have'], '转述过去说的话要「退一步」：will → would；tomorrow → the next day。'],
  ['ch6g2', 7, 'fa', 'The Dowager asked me where I ___ the draft of the letter.', ['had hidden', 'did I hide', 'have I hidden', 'hide'], '间接疑问句用陈述语序（不倒装），时态往前退一步：hid → had hidden。'],
  ['ch6g3', 7, 'ju', 'With respect, the translator ___ misread this word.', ['may have', 'must be', 'should', 'has to'], 'may have + 过去分词：委婉地说「可能（已经）……」，给人留余地——在太后面前指出别人的错，这样说最得体。'],
  ['ch6g4', 8, 'fa', '___ Xiaotao not read the letter herself, the evidence would have been burned.', ['Had', 'Has', 'Did', 'Should'], '虚拟语气倒装：Had Xiaotao not read… = If Xiaotao had not read…（要是小桃没有自己读懂……）。'],
];

// ---------- 命运簿 ----------
const FATE = [
  { flag: 'yi6', who: 'yi', v: { mercy: '降为嫔，迁居寿康宫抄经——她问你「为什么放过我」', rules: '褫夺封号，迁居冷宫', harsh: '打入冷宫，穆家抄没' } },
  { flag: 'tang6', who: 'tang', v: { loyal: '生死与共：当庭说了真话，一字未改', won: '被你一席话挽回，当庭说了真话', betray: '一念之差：她在慈宁宫作了伪证' } },
  { flag: 'tao6', who: 'tao', v: { 1: '独当一面：当着太后，一字一句念出了洋文', 0: '这一回，她没能帮上你' } },
  { flag: 'plea6', who: 'dow', v: { humble: '认可你：「知道未经禀明，还算是个明白人」', firm: '对你另眼相看，却仍有几分疑虑', blame: '心存疑虑：「遇事推给病中的皇后」' } },
  { flag: 'proof6', who: '密信', v: { full: '小桃独自认出、完整带回', joined: '两半合一，铁证如山', half: '只剩半张，要紧的一半烧成了灰', none: '没有去取' } },
];

const IDLE = {
  tao: [{ en: 'I can read a little now, my lady!', zh: '奴婢现在认得几个洋字了，娘娘！' }, { en: 'Cining. Letter. Translation.', zh: '慈宁、信、译本……奴婢一个都没忘。' }],
  ai: [{ en: 'Teach, and you learn twice.', zh: '教一遍，等于学两遍。' }],
};

// ---------- 演出片段（被节点引用）----------
// 小桃带回密信：教得够（taoW ≥ 4）她能自己认出那一封，整封带回
const TAO_FULL = [
  { s: 'tao', e: 'calm', zh: '秦公公把一摞信往火盆里扔，奴婢趁他回身去取火折子，一张一张地看——' },
  { s: 'tao', e: 'calm', zh: '前头几张都没有那几个字。翻到这一张，奴婢看见了 Cining，又看见了 translation……就知道是它了！' },
  { letter: '颐贵妃写给穆国舅的信', text: SECRET_FULL, hint: '小桃说，她读懂了其中一句。' },
  { s: 'tao', e: 'stern', en: TAO_LINE, zh: '（指着信，一字一字地念）……慈宁宫里，没有人看得懂英文。' },
  { s: 'tao', e: 'sad', zh: '她就是靠这一句害{ADDR}的。可是{ADDR}——奴婢看得懂。' },
  { me: true, e: 'sad', zh: '……小桃。' },
  { me: true, e: 'happy', zh: '你看得懂。慈宁宫里，有人看得懂了。' },
  { set: { tao6: 1, proof6: 'full' } }, { aff: { tao: 2 } },
];
// 冯通事（第四章作证）托艾嬷嬷送来底稿
const FENG_HELP = [
  { npc: 'ai', at: ['west', 0.6, 0.4], face: 1.57 },
  { s: 'ai', e: 'stern', zh: '哭什么。老身来送几本书——门口那两个侍卫，是我教过的孩子的爹。' },
  { s: 'ai', e: 'calm', zh: '冯通事托老身带句话：这封洋文信，是四译馆一个译生替颐贵妃润的色。底稿压在那译生的案头，冯通事起了疑心，抄了一份。' },
  { letter: '小桃抢回的半张，接上冯通事抄的底稿', text: SECRET_FULL, hint: '烧焦的边缘，正好接上底稿的下半段。' },
  { s: 'ai', e: 'stern', zh: '半张原件，一份底稿，字字对得上——这就是铁证。冯通事说，三日后他去慈宁宫，亲口作证。' },
  { set: { proof6: 'joined' } }, { npc: 'ai', hide: true },
];
// 瑛贵人（第五章结盟/被说动）派翠儿送来另外半张
const YING_HELP = [
  { npc: 'cui', at: ['west', 0.6, 0.4], face: 1.57 },
  { s: 'cui', e: 'worried', zh: '{ADDR}……是瑛主子让奴婢来的。小桃姐姐跑了以后，奴婢从秦公公的火盆里，扒出了这半张。' },
  { if: 'cui3=1', then: [{ s: 'cui', e: 'sad', zh: '那年打摆子，是{ADDR}救了奴婢一条命。这回，换奴婢来还。' }] },
  { letter: '两半残信，合在一处', text: SECRET_FULL, hint: '烧焦的边缘，正好对上。' },
  { s: 'cui', e: 'calm', zh: '瑛主子说：三日后慈宁宫，她也去。' },
  { set: { proof6: 'joined' } }, { npc: 'cui', hide: true },
];
// 教得不够：只抢回半张，看有没有人帮着补全
const TAO_HALF = [
  { s: 'tao', e: 'sad', zh: '秦公公把一摞信往火盆里扔……那些字奴婢认不全，只好抢了最上头那一张。' },
  { s: 'tao', e: 'sad', zh: '一扯就撕了，后半张掉进了火里……{ADDR}，奴婢没用。' },
  { set: { tao6: 0 } }, { aff: { tao: 1 } },
  { letter: '颐贵妃写给穆国舅的信（残）', text: SECRET_HALF, hint: '只剩前半张。要紧的那几句，被火燎掉了。' },
  { me: true, e: 'calm', zh: '不是没用。有这半张，就知道他们在走私。只是能证明她构陷我的那半张……没了。' },
  { if: 'feng4=testify', then: FENG_HELP,
    else: [{ if: 'ying5=ally|ying5=turned', then: YING_HELP,
      else: [{ set: { proof6: 'half' } }, { me: true, e: 'sad', zh: '……也罢。三日后，就凭这半张纸，和我这张嘴。' }] }] },
];

// 证人出列
const FENG_TESTIFY = [
  { npc: 'feng', at: ['gate', -0.6, 0], face: PI },
  { walk: 'feng', to: ['me_stand', -1.6, 1.4] },
  { s: 'feng', e: 'worried', zh: '会同四译馆通事冯某，叩见太后。下官……有话要说。' },
  { s: 'feng', e: 'stern', zh: 'remedy 一词，是「药方」。四译馆上下，没有人会把它译成「可乘之机」——除非有人要他这么译。' },
  { s: 'yi', e: 'angry', zh: '冯通事！你吃的是穆家的饭——' },
  { s: 'feng', e: 'sad', zh: '是。下官吃了穆家二十年的饭，替他们改了二十年的字。今日，不想再改了。' },
  { add: { wit6: 1 } }, { aff: { feng: 1 } },
  { walk: 'feng', to: ['witness', -1.2, 0.6] },
];
const YING_TESTIFY = [
  { npc: 'ying', at: ['gate', 0.6, 0], face: PI },
  { walk: 'ying', to: ['me_stand', 1.2, 1.6] },
  { s: 'ying', e: 'stern', zh: '臣妾瑛贵人，也有话要说。' },
  { s: 'ying', e: 'stern', en: L('I grew up with English in Canton. Her letter is about medicine.', 'I grew up reading English in Canton, Your Majesty. Her letter is about medicine.', 'I was raised on English in the Canton hongs, Your Majesty. Her letter concerns medicine, and nothing else.'), zh: '臣妾在广州十三行长大，打小读洋文。她这封信，说的就是药。' },
  { s: 'ying', e: 'smug', en: L('There is no secret informations in it.', 'There are no secret informations in it, none at all.', 'There are no secret informations in it whatsoever.'), zh: '里头没有半点机密。' },
  { me: true, e: 'happy', zh: '（小声）是 information，不加 s。' },
  { s: 'ying', e: 'angry', zh: '（小声）都什么时候了，你还挑我的错！' },
  { s: 'ying', e: 'stern', zh: '还有：穆家在十三行的暗账，臣妾手里也有。颐贵妃若要比一比谁的信见不得人——臣妾奉陪。' },
  { add: { wit6: 1 } }, { aff: { ying: 1 } },
  { walk: 'ying', to: ['witness', 1.6, 0.2] },
];
// 小桃当庭念洋文（本章的心）
const TAO_READS = [
  { s: 'dow', e: 'stern', zh: '这信，是谁拿来的？' },
  { walk: 'tao', to: ['me_stand', 0.9, 1.1] },
  { s: 'tao', e: 'worried', zh: '是、是奴婢。奴婢在翊坤宫的火盆边上，一张一张认出来的。' },
  { s: 'dow', e: 'surprised', zh: '你一个小宫女，认得洋字？' },
  { s: 'tao', e: 'stern', zh: '回太后，认得几个。是我家{ADDR}，一个字一个字教的。' },
  { s: 'tao', e: 'stern', en: TAO_LINE, zh: '（双手捧着信，一字一字地念）「慈宁宫里，没有人看得懂英文。」' },
  { s: 'tao', e: 'sad', zh: '她们以为没人看得懂。可是太后——奴婢看得懂。' },
  { emote: 'qh', icon: '💧' },
  { s: 'dow', e: 'calm', zh: '……好孩子。起来说话。' },
  { add: { wit6: 1 } },
  { walk: 'tao', to: ['witness', 1.2, 1.4] },
];
// 回合三：亮出密信
const PROOF_FULL = [
  { me: true, e: 'stern', zh: '颐贵妃。这封信，你认得吗？' },
  { letter: '颐贵妃写给穆国舅的信', text: SECRET_FULL, hint: '当庭把它译出来——一个字也不能错。' },
  { emote: 'yi', icon: '!' },
  { s: 'student', e: 'worried', zh: '这、这封信……怎么会……' },
  { if: 'tao6=1', then: TAO_READS },
  { ask: L('当庭译出这一句：「The translation of her letter is ready.」', '当庭译出这一句：「Our man has prepared a suitable translation.」', '当庭译出这一句：「Our man has produced a suitably damning translation.」'),
    opts: L(['她那封信的译本，已经备好了。', '她那封信，已经寄出去了。', '她那封信，已经念给人听了。'],
      ['我们的人已备好一份「合用」的译本。', '我们的人已备好一份准确的译本。', '我们的人准备去译一封合适的信。'],
      ['我们的人已拟好一份足以定她罪的译本。', '我们的人已拟好一份措辞得体的译本。', '我们的人拟的译本被骂得一文不值。']),
    why: L('translation 是译本，ready 是备好了——信还没「截获」，译本倒先写好了。', 'suitable 是「合适的、合用的」——合谁的用？合颐贵妃的用。这个词说穿了：译本是照着需要编的。', 'damning 是「足以定罪的」，suitably 是「恰如所需地」——这份译本，是照着「定罪」去编的。'),
    hint: '慢一点，先找句子里最要紧的那个词。' },
  { s: 'dow', e: 'angry', zh: '信还没截下来，译本倒先写好了？银子藏在茶叶底下，罪名编在译本里——颐贵妃，你好大的胆子！' },
];
const PROOF_HALF = [
  { me: true, e: 'stern', zh: '颐贵妃。这半张信，你认得吗？' },
  { letter: '颐贵妃写给穆国舅的信（残）', text: SECRET_HALF, hint: '只剩半张——能证明什么，就译什么。' },
  { s: 'yi', e: 'smug', zh: '半张烧焦的废纸，写的什么船啊、茶啊，与这桩信案何干？' },
  { ask: L('当庭译出这一句：「Hide the silver in the tea boxes.」', '当庭译出这一句：「Hide the silver under the tea, as before.」', '当庭译出这一句：「Conceal the silver beneath the tea; the customs men have been paid.」'),
    opts: L(['把银子藏在茶叶箱里。', '把茶叶箱卖了换银子。', '把银子和茶叶都烧了。'],
      ['照旧把银子藏在茶叶底下。', '照旧拿银子去买茶叶。', '照旧把茶叶藏在银子底下。'],
      ['把银子藏在茶叶底下；海关的人已经打点好了。', '把银子藏在茶叶底下；海关的人已经发觉了。', '把银子交给海关；茶钱已经付过了。']),
    why: L('hide 是藏，silver 是银子，tea boxes 是茶叶箱——走私的手法。', 'hide … under the tea 是「藏在茶叶底下」，as before 是「照旧」——说明不是头一回。', 'conceal 是隐藏；the customs men have been paid 是「海关的人收了钱」——走私、行贿，一句全招了。') },
  { s: 'dow', e: 'stern', zh: '走私的事，哀家记下了，自有皇上处置。可这半张纸，证不了你的清白。' },
];
const PROOF_NONE = [
  { s: 'yi', e: 'smug', zh: '谁？{ME}倒是说说看——凭据呢？' },
  { me: true, e: 'sad', zh: '……' },
  { s: 'dow', e: 'stern', zh: '空口无凭的话，就不必说了。' },
];
// 没有一个证人：赢了嘴仗，也输了人心
const COLD = [
  { s: 'dow', e: 'stern', zh: '你说得头头是道。可满殿之人，竟没有一个肯站出来，替你说一句话。' },
  { s: 'dow', e: 'stern', zh: '哀家老了，看不懂洋字，只看得懂人心。人心不向着你——哀家不能全信。' },
  { s: 'qh', e: 'worried', zh: '母后——' },
  { s: 'dow', e: 'stern', zh: '传哀家懿旨：{ME}迁居冷宫，非诏不得出。' },
  { mood: 'sad' },
  { s: 'yi', e: 'smug', en: L('Sleep well, little bird.', 'Sleep well, little bird.', 'Sleep well, little songbird.'), zh: '（低声）好好睡吧，小雀儿。' },
  { ending: 'cold' },
];

// ---------- 节点 ----------
const BEATS = [
  {
    id: 'edict', goal: '永寿宫来人了', auto: true, map: 'yongshou',
    setup: [{ npc: 'tao', at: ['hall', -1.4, 0.8], face: 0 }],
    run: [
      { title: '第六章', sub: '慈宁问对' },
      { tp: ['hall', 0, 1.2], face: 0 },
      { set: { wit6: 0 } }, { leave: 'tang' }, { mood: 'tense' },
      { npc: 'herald', at: 'gate', face: PI }, { npc: 'yi', at: ['gate', 1.4, 0.4], face: PI }, { npc: 'qin', at: ['gate', 2.4, 0.8], face: PI },
      { walk: 'herald', to: ['start', 0, -2] },
      { s: 'herald', e: 'stern', zh: '太后懿旨——永寿宫{ME}，私通外夷，泄露宫闱。着即禁足永寿宫，三日后，慈宁宫问对！' },
      { s: 'tao', e: 'surprised', zh: '私、私通外夷？{ADDR}一心为皇后娘娘求药，这是哪里来的罪名！' },
      { walk: 'yi', to: ['start', 1.6, -1.2], greet: 1 },
      { s: 'yi', e: 'smug', zh: '哪里来的？妹妹写给那位洋夫人的信，四译馆连夜译了出来——「宫中无主，正是时机」。好一个正是时机。' },
      { me: true, e: 'angry', zh: '我从没写过这样的话。' },
      { s: 'yi', e: 'smug', zh: '写没写过，慈宁宫里谁看得懂？太后只看得懂译本。' },
      { if: 'yi2=witty', then: [{ s: 'yi', e: 'smug', zh: '瀛台码头上，妹妹那句机锋，本宫一直记着。洋话说得再漂亮，如今还不是要靠它定你的罪？' }],
        else: [{ if: 'yi2=defiant', then: [{ s: 'yi', e: 'angry', zh: '瀛台码头上你顶撞本宫的时候，可想过有今天？' }],
          else: [{ s: 'yi', e: 'smug', zh: '瀛台码头上，妹妹对本宫那样谦和，本宫还当你是个知进退的。原来知进退，是装给人看的。' }] }] },
      { s: 'yi', e: 'smug', zh: '皇上秋狝去了，皇后病着——这一回，没人护得住你。' },
      { s: 'yi', e: 'smug', en: L('Sleep well, little bird.', 'Sleep well, little bird — while you can.', 'Sleep well, little songbird — while you still can.'), zh: '（轻声）好好睡吧，小雀儿——趁你还睡得着。' },
      { emote: 'tao', icon: '?' },
      { walk: 'yi', to: 'gate' }, { npc: 'yi', hide: true }, { npc: 'qin', hide: true },
      { s: 'herald', e: 'worried', zh: '{ADDR}，奴才也是奉命行事。门口换了慈宁宫的侍卫……您保重。' },
      { npc: 'herald', hide: true },
      { npc: 'guard', at: ['gate', -1.2, 0.2], face: 0 }, { npc: 'guard#2', at: ['gate', 1.2, 0.2], face: 0 },
      { s: 'tao', e: 'sad', zh: '{ADDR}……咱们，咱们可怎么办？' },
      { me: true, e: 'calm', zh: '先别慌。去书房，把那封信的底稿找出来。' },
    ],
  },
  {
    id: 'desk', goal: '去书房，和小桃找出信的底稿', npc: 'tao',
    setup: [{ npc: 'tao', at: ['desk', 1.1, 0.6], face: -1.57 }],
    run: [
      { s: 'tao', e: 'worried', zh: '找到了！{ADDR}写信向来留一份底稿，奴婢都收在这只匣子里。' },
      { letter: '你写给艾希沃思夫人的信（底稿）', text: LETTER_ME, hint: '读完想一想：你到底向夫人求了什么？' },
      { ask: '你在信里，究竟向夫人求了什么？', letter: true, by: 'tao',
        opts: ['治皇后咳嗽的药', '请夫人进宫探望皇后', '打听宫里如今谁在掌事'],
        why: L('Do you have any medicine for a bad cough?——求的是治重咳的药。', 'If there is a remedy … for such a cough——remedy 是药方、疗法，求的是治咳嗽的药。', 'Should there be a remedy … for such a cough——「若有治这种咳嗽的良方」，求的是药。'),
        ok: '那就是了！明明是救命的事，怎么就成了「私通外夷」……' },
      { s: 'tao', e: 'sad', zh: '可是{ADDR}，太后不认得洋字。颐贵妃说什么，她就信什么。' },
      { ask: '颐贵妃凭什么敢拿一封洋文信构陷你？', by: 'tao',
        opts: ['她算准了慈宁宫里没人看得懂英文，没人能核对原文', '她以为你不敢替自己辩解', '她手里有皇上的手谕'],
        why: '她自己说漏了嘴：「写没写过，慈宁宫里谁看得懂？」——她赌的是没人能核对原文。' },
      { s: 'tao', e: 'worried', zh: '说起洋字……颐贵妃刚才走的时候，嘴里念的是不是洋文？她不是最瞧不上洋文吗？' },
      { me: true, e: 'surprised', zh: '你也听见了？她那一句，说得比四译馆的人还顺。' },
      { s: 'tao', e: 'worried', zh: '还有一桩怪事。翊坤宫浣衣处的小宫女说，秦公公每晚在后院烧纸，烧的全是弯弯曲曲的洋字——她们只当是符咒。' },
      { me: true, e: 'calm', zh: '不是符咒，是信。穆家兄妹通信用洋文，就是为了让宫里没人看得懂。' },
      { me: true, e: 'stern', zh: '她用洋文害我，也用洋文藏她自己的秘密。只要拿到一封，就能用她自己的话，定她自己的罪。' },
      { tip: '三日后慈宁宫问对。你需要：肯说真话的证人，和颐贵妃写给穆国舅的洋文信。' },
      { s: 'tao', e: 'sad', zh: '可{ADDR}出不了这道门……' },
      { me: true, e: 'calm', zh: '等天黑。会有人来的——我信她。' },
      { night: true }, { mood: 'night' },
    ],
  },
  {
    id: 'tang', goal: '夜深了，西配殿那边有动静', npc: 'tang',
    setup: [{ npc: 'tang', at: ['west', 0.6, 0.4], face: 1.57 }],
    run: [
      { s: 'tang', e: 'worried', zh: '嘘——是我。西角门的老嬷嬷是我从前的人，只给了一炷香的工夫。' },
      { me: true, e: 'surprised', zh: '姐姐！这个时候你不该来……' },
      { s: 'tang', e: 'sad', zh: '颐贵妃昨日召我去翊坤宫。她说，我父兄在江南的差事，全在穆国舅一句话里。' },
      { s: 'tang', e: 'sad', zh: '她要我在慈宁宫作证，说我亲眼见你把宫里的事，一五一十写给洋人。' },
      { if: 'aff.tang>=4',
        then: [
          { s: 'tang', e: 'stern', zh: '可我来，是要亲口告诉你：我不会照她的话说。' },
          { s: 'tang', e: 'sad', en: L('We are sisters. I will not lie about you.', 'We are sisters. I would never lie about you, not for anything.', 'We swore to be sisters. No threat on earth will make me lie about you.'), zh: '咱们是结拜过的姐妹。不管她拿什么要挟，我都不会说你一句假话。' },
          { set: { tang6: 'loyal' } }, { aff: { tang: 1 } },
          { me: true, e: 'sad', zh: '姐姐，你父兄……' },
          { s: 'tang', e: 'calm', zh: '我爹从小教我：人可以没有前程，不能没有骨头。' },
          ...TANG_TRUE.slice(1),
        ],
        else: [
          { s: 'tang', e: 'worried', zh: '我……我也不知道该怎么办。我来，只是想看你一眼。' },
          TANG_REPLY,
        ] },
      { if: 'tang6=betray',
        then: [{ walk: 'tang', to: 'west' }, { npc: 'tang', hide: true }, { me: true, e: 'sad', zh: '……姐姐。' }],
        else: [{ s: 'tang', e: 'calm', zh: '一炷香到了。妹妹，慈宁宫见。' }, { walk: 'tang', to: 'west' }, { npc: 'tang', hide: true }] },
    ],
  },
  {
    id: 'lesson', goal: '回书房，和小桃商量取信的事', npc: 'tao',
    setup: [{ npc: 'tao', at: ['desk', 1.1, 0.6], face: -1.57 }],
    run: [
      { s: 'tao', e: 'stern', zh: '{ADDR}，让奴婢去翊坤宫。浣衣处缺人手，奴婢扮成送衣裳的，混得进去。' },
      { me: true, e: 'worried', zh: '秦公公烧的纸成摞成堆，又全是洋文。你怎么知道，哪一封才是要紧的？' },
      { s: 'tao', e: 'stern', zh: '……奴婢认得几个字了。{ADDR}教过的，奴婢一个都没忘。' },
      { choice: '让小桃冒险去翊坤宫取信吗？', flag: 'send6', por: 'worried',
        opts: [{ zh: '让她去——我信她', k: 'go' }, { zh: '不行，太危险了。证据我另想办法', k: 'keep' }],
        react: {
          go: [
            { s: 'tao', e: 'happy', zh: '奴婢一定把它带回来！' },
            { me: true, e: 'calm', zh: '那你记好：要找的那封信里，一定有这几个词。' },
            { teach: [['letter', '信'], ['translation', '译文；译本'], ['Cining', '慈宁（宫）'], ['No one can read English.', '没人看得懂英文。']], head: '教小桃认信', by: 'me' },
            { ask: L('小桃问：「translation 是什么意思？」你告诉她——', '小桃问：「prepared a translation 是什么意思？」你告诉她——', '小桃问：「who is to contradict it，是什么意思？」你告诉她——'),
              opts: L(['译本——把一种话翻成另一种话写下来的东西', '交易——买东西卖东西', '传说——老辈人讲的故事'],
                ['备好了一份译本', '翻译了一份准备书', '准备去当通事'],
                ['谁能驳得倒它？——意思是没人能反驳', '谁能读得懂它？——意思是没人看得懂', '谁会接受它？——意思是没人会信']),
              why: L('translation 是译本、译文。认准这个词，就认准了那封信。', 'prepare 是准备；prepared a translation 就是「备好了一份译本」。', 'contradict 是反驳；who is to contradict it 是反问：「谁能驳得倒它？」'),
              by: 'tao', once: 'taoL6',
              ok: L('translation，译本……奴婢记住了！', 'prepared a translation——备好了译本。奴婢记住了！', 'who is to contradict it——谁能驳得倒。哼，奴婢偏要驳倒它！') },
            { if: 'taoL6=1', then: [{ add: { taoW: 1 } }, { s: 'tao', e: 'happy', zh: '奴婢走了。{ADDR}等奴婢的好消息！' }],
              else: [{ s: 'tao', e: 'worried', zh: '奴婢……好像又记岔了。没事，路上奴婢再默念几遍！' }] },
            { walk: 'tao', to: 'west' }, { npc: 'tao', hide: true },
          ],
          keep: [
            { me: true, e: 'stern', zh: '不行。秦公公心狠手辣，你若被他抓住，我连你都保不住。' },
            { s: 'tao', e: 'sad', zh: '可是{ADDR}……' },
            { me: true, e: 'calm', zh: '证据可以再想办法。你，只有一个。' },
            { set: { proof6: 'none', tao6: 0 } }, { aff: { tao: 1 } },
          ],
        } },
    ],
  },
  {
    id: 'return', goal: '小桃还没回来……去宫门口等她', when: 'send6=go', zone: ['gate', 2.6], nav: 'start',
    run: [
      { sfx: 'whoosh' },
      { npc: 'tao', at: ['gate', 0, 0.2], face: PI }, { npc: 'qin', at: ['gate', 1.2, 1.0], face: PI },
      { npc: 'eunuch', at: ['gate', -1.2, 1.2], face: PI }, { npc: 'eunuch#2', at: ['gate', 2.4, 1.4], face: PI },
      { walk: 'tao', to: ['start', 0, 0.6], speed: 1.6, greet: 1 },
      { s: 'tao', e: 'worried', zh: '{ADDR}！奴婢拿到了——他们追来了！' },
      { s: 'qin', e: 'angry', en: L('Stop that girl!', 'Stop that little thief!', 'Seize the little thief!'), zh: '拿下那小蹄子！偷东西偷到翊坤宫头上来了！' },
      { me: true, e: 'stern', zh: '这里是永寿宫。太后只说禁足，没说谁都能闯进来拿人。' },
      { s: 'qin', e: 'smug', zh: '禁了足的人，还摆什么主子的谱？给我拿！' },
      { battle: 'gate' },
      { s: 'qin', e: 'angry', zh: '好、好！咱们慈宁宫见！' },
      { npc: 'qin', hide: true }, { npc: 'eunuch', hide: true }, { npc: 'eunuch#2', hide: true },
      { if: 'taoW>=4', then: TAO_FULL, else: TAO_HALF },
      { give: { exp: 60, silver: 30 } },
    ],
  },
  {
    id: 'vigil', goal: '夜里，宫门外有人砸门', when: 'send6=keep', auto: true,
    run: [
      { sfx: 'hit' },
      { npc: 'qin', at: ['gate', 0, 0.6], face: PI }, { npc: 'eunuch', at: ['gate', -1.2, 1.2], face: PI }, { npc: 'eunuch#2', at: ['gate', 1.2, 1.4], face: PI },
      { npc: 'tao', at: ['start', -1, -0.8], face: PI },
      { tp: ['start', 0.6, -1.6], face: PI },
      { s: 'qin', e: 'smug', zh: '奉颐贵妃之命——搜宫！看看还藏着多少洋文信！' },
      { me: true, e: 'stern', zh: '奉的是颐贵妃的命，不是太后的懿旨。永寿宫，你搜不得。' },
      { s: 'qin', e: 'smug', en: L('Search every room!', 'Search every room, and the maid too.', 'Turn the place upside down, and start with the maid.'), zh: '给我挨屋搜——先搜那个小丫头！' },
      { battle: 'gate' },
      { s: 'qin', e: 'angry', zh: '……好得很。咱们慈宁宫见！' },
      { npc: 'qin', hide: true }, { npc: 'eunuch', hide: true }, { npc: 'eunuch#2', hide: true },
      { s: 'tao', e: 'sad', zh: '{ADDR}……要是奴婢敢去翊坤宫，现在手里就有凭据了。' },
      { me: true, e: 'calm', zh: '今夜他们是冲着你来的。你若真去了，现在就不在我身边了。' },
      { me: true, e: 'calm', zh: '三日后的事，我自己扛。' },
      { give: { exp: 60, silver: 30 } },
    ],
  },
  {
    id: 'block', goal: '三日后，去慈宁宫', auto: true,
    run: [
      { map: 'cining', at: 'gate', face: PI }, { night: false },
      { mood: 'tense' },
      { nar: '三日后，慈宁宫。秋风卷着银杏叶，落了满院的金黄。' },
      { npc: 'qin', at: ['burner', 0, 2.6], face: 0 }, { npc: 'guard', at: ['burner', -1.4, 2.8], face: 0 }, { npc: 'guard#2', at: ['burner', 1.4, 2.8], face: 0 }, { npc: 'eunuch', at: ['burner', 0.6, 3.6], face: 0 },
      { npc: 'ai', at: ['gate', -0.9, -1.5], face: PI }, // beside the heroine, clear of the gate guard
      { s: 'qin', e: 'smug', zh: '太后有旨：今日问对，闲杂人等，一概不许进殿。' },
      { s: 'ai', e: 'stern', zh: '闲杂人等？老身是习英斋教习，奉洋文诏教宫里人读洋文。今日慈宁宫审的是一封洋文信，老身倒成了闲杂人等？' },
      { s: 'qin', e: 'smug', zh: '艾嬷嬷，您二十年前的旧账，穆国舅可还替您记着呢。' },
      { s: 'ai', e: 'angry', zh: '那正好。二十年的账，今日一并算。' },
      { battle: 'block' },
      { npc: 'qin', hide: true }, { npc: 'guard', hide: true }, { npc: 'guard#2', hide: true }, { npc: 'eunuch', hide: true },
      { s: 'ai', e: 'calm', zh: '去吧。这道门，老身替你守着——你的人，一个都不会被拦在外头。' },
    ],
  },
  {
    id: 'court1', goal: '进殿，在太后面前跪下', map: 'cining', zone: ['me_stand', 1.4], nav: 'me_stand',
    setup: [
      { npc: 'dow', at: 'dow_seat', face: 0 }, { npc: 'qh', at: 'qh_seat', face: 0 }, { npc: 'gong', at: ['qh_seat', -1.1, 0.5], face: 0 },
      { npc: 'yi', at: 'yi_stand', face: -1.57 }, { npc: 'student', at: ['yi_stand', 1.4, 1.2], face: -1.57 },
      { npc: 'tang', at: ['witness', 0.8, -0.4], face: 1.57 }, { npc: 'tao', at: ['witness', 1.2, 1.4], face: 1.57 },
    ],
    run: [
      { tp: 'me_stand', face: PI },
      { look: ['dow_seat', 0, 1], el: 0.42, az: 0, k: 1.32 }, // low and wide from behind the two standing at the steps: the dowager centred under the eaves
      { s: 'dow', e: 'stern', zh: '{ME}。皇上不在，皇后病着，这些事哀家本不想管。可「私通外夷」四个字，哀家不能不管。' },
      { s: 'qh', e: 'worried', zh: '（咳嗽）母后……{ME}是为臣妾求药，臣妾知道的。' },
      { s: 'dow', e: 'stern', zh: '皇后病中心软，哀家知道。所以今日，哀家只看凭据。' },
      { look: null },
      { s: 'yi', e: 'smug', zh: '凭据在此。译生，你念给太后听。' },
      { s: 'student', e: 'calm', zh: '（展卷）「……皇后病重，宫中无主，正是时机。贵国若有可乘之机，请速派人密报于我……」' },
      { s: 'dow', e: 'angry', zh: '宫中无主？哀家还没死呢！' },
      { if: 'feng4=silent', then: [{ s: 'yi', e: 'smug', zh: '冯通事今日告了病——不过四译馆的译本，向来是不会错的。' }] },
      { me: true, e: 'calm', zh: '太后容禀。原信在此。请让臣妾当着太后的面，一句一句对给您听。' },
      COMPARE_1,
      { if: 'q61=1',
        then: [
          { me: true, e: 'calm', zh: L('medicine 就是药——「宫中无主，正是时机」，原文里一个字也没有。', 'remedy 是药方——「可乘之机」「密报」，原文里一个字也没有。', 'remedy 是良方，grateful 是感激——「必以宫中消息相报」，原文里一个字也没有。') },
          { s: 'dow', e: 'stern', zh: '……照你这么说，这几句要命的话，是译的人自己添上去的？' },
          { s: 'yi', e: 'smug', zh: '太后，她自己的信，自然是她说什么便是什么。' },
        ],
        else: [{ s: 'dow', e: 'stern', zh: '你指的那一段，哀家听不出差在哪儿。' }, { s: 'yi', e: 'smug', zh: '说来说去，不过是各执一词罢了。' }] },
      { s: 'yi', e: 'smug', zh: '太后，棠贵人与{ME}最是亲近。她亲眼见过{ME}与洋人书信往来——棠贵人，你说。' },
      { walk: 'tang', to: ['me_stand', -1.4, 0.8] },
      { if: 'tang6=loyal|tang6=won',
        then: [
          { s: 'tang', e: 'stern', zh: '回太后，臣妾确实见过{ME}写洋文信。' },
          { s: 'yi', e: 'smug', zh: '听见了吗——' },
          { s: 'tang', e: 'stern', zh: '写的是求药。皇后咳了一整个秋天，{ME}急得夜里睡不着，才托洋夫人寻方子。' },
          { s: 'tang', e: 'sad', zh: '颐贵妃拿臣妾父兄的前程，逼臣妾说{ME}泄露宫闱。这样的话……臣妾说不出口。' },
          { s: 'dow', e: 'surprised', zh: '……拿父兄的前程逼你作证？' },
          { s: 'yi', e: 'angry', zh: '你——血口喷人！' },
          { add: { wit6: 1 } }, { join: 'tang' },
        ],
        else: [
          { s: 'tang', e: 'sad', zh: '臣妾……臣妾见过{ME}写洋文信。写的什么，臣妾看不懂。可{ME}说过——宫里的事，洋人知道得越多越好。' },
          { me: true, e: 'sad', zh: '……姐姐。' },
          { emote: 'tang', icon: '💧' },
          { s: 'dow', e: 'stern', zh: '连结拜的姐妹都这么说了。' },
        ] },
      { walk: 'tang', to: ['witness', 0.8, -0.4] },
    ],
  },
  {
    id: 'court2', goal: '慈宁宫 · 回信与供状', auto: true, keepCast: true, // the same hearing goes on: everyone stays where court1 left them
    run: [
      { s: 'dow', e: 'stern', zh: '原信写了什么，你们各执一词。那洋人的回信呢？念。' },
      { s: 'student', e: 'calm', zh: '是。这封，是那洋夫人的回信——' },
      { listen: ASH_REPLY, head: '译生清了清嗓子，念起了艾希沃思夫人的回信……' },
      { s: 'student', e: 'smug', zh: '回禀太后：洋妇说，明日派人把「东西」送进宫，还要{ME}回话「成不成」——这分明是里应外合的暗语！' },
      { ask: '艾希沃思夫人的回信，真正说的是什么？',
        opts: ['明天让侍女送止咳糖浆来，请你告诉她药管不管用', '明天派人进宫接应，问计策成不成', '明天她亲自进宫，问皇后病得重不重'],
        why: L('cough syrup 是止咳糖浆；Please tell me if it helps 是问「管不管用」——问的是药。', 'cough syrup 是止咳糖浆；whether it helps 是问「管不管用」——问的是药。', 'cough syrup 是止咳糖浆；whether it brings her any relief 是问「能不能让她舒服些」——问的是药。'),
        hint: '注意 cough 后面跟的那个词。' },
      { me: true, e: 'calm', zh: '太后，cough syrup 是止咳的糖浆；「管不管用」，问的是那瓶药管不管用。哪来的暗语？' },
      { s: 'qh', e: 'calm', zh: '（轻咳）母后……那瓶药，臣妾喝了。这半个月，夜里咳得少了。' },
      { s: 'dow', e: 'surprised', zh: '……你喝了洋人的药？' },
      { s: 'qh', e: 'calm', zh: '何太医验过方子，说无妨。臣妾这条命，有一半是{ME}求回来的。' },
      { s: 'dow', e: 'stern', zh: '书记官听着：今日的话，中英两份都给哀家记下来。皇上回来，哀家要他亲自看。' },
      { ask: '书记官要把夫人的话转述进英文供状。哪一句写得对？',
        opts: L(['She wrote that her maid would bring the medicine.', 'She wrote that her maid will brought the medicine.', 'She write that her maid bring the medicine.'],
          ['She wrote that her maid would bring the syrup the next day.', 'She wrote that her maid will bring the syrup tomorrow.', 'She wrote that her maid would bring the syrup yesterday.'],
          ['She wrote that her maid would bring the syrup the following day, and asked whether it had helped.', 'She wrote that her maid will bring the syrup tomorrow, and asked whether it helps.', 'She wrote that her maid would bring the syrup the following day, and asked whether did it help.']),
        why: '转述过去说的话，时态往前退一步：will → would，tomorrow → the next day / the following day；间接问句用陈述语序：whether it had helped。' },
      { s: 'dow', e: 'stern', zh: '就算是求药。哀家只问你一句——' },
      PLEA_REPLY,
      { if: 'feng4=testify', then: FENG_TESTIFY },
      { if: 'ying5=ally|ying5=turned', then: YING_TESTIFY },
    ],
  },
  {
    id: 'court3', goal: '慈宁宫 · 密信', auto: true, keepCast: true,
    run: [
      { s: 'yi', e: 'smug', zh: '说得好听。可太后，一封求药的信，用得着写洋文吗？若不是心里有鬼——' },
      { me: true, e: 'calm', zh: '用洋文写，是因为读信的人只认得洋文。倒是有一个人，给自己的亲哥哥写信，也用洋文。' },
      { s: 'dow', e: 'stern', zh: '谁？' },
      { if: 'proof6=full|proof6=joined|proof6=half', then: [{ cg: 'ev_ch6' }] },
      { if: 'proof6=full|proof6=joined', then: PROOF_FULL, else: [{ if: 'proof6=half', then: PROOF_HALF, else: PROOF_NONE }] },
      { s: 'yi', e: 'angry', zh: '……好，好得很！太后，她这是早有预谋，串通了一屋子的人来害臣妾！' },
      { s: 'dow', e: 'stern', zh: '那就当着哀家的面，一句一句地辩。' },
      { tip: '每多一位证人出列作证，颐贵妃的气势就弱一分。' },
      { if: 'tang6=loyal|tang6=won',
        then: [{ battle: 'inquiry', weakenBy: 'wit6' }],
        else: [{ walk: 'ai', to: ['me_stand', -1.6, 1.2] }, { s: 'ai', e: 'stern', zh: '门外的人，老身都放进来了。这一仗，老身陪你打。' }, { battle: 'inquiry_ai', weakenBy: 'wit6' }, { aff: { ai: 1 } }] },
      { if: 'wit6<1', then: COLD },
    ],
  },
  {
    id: 'verdict', goal: '慈宁宫 · 太后圣断', auto: true, when: 'wit6>=1', keepCast: true,
    run: [
      { mood: 'grand' },
      { s: 'dow', e: 'stern', zh: '够了。' },
      { s: 'dow', e: 'stern', zh: '颐贵妃。构陷妃嫔，私通母家走私——你还有什么话说？' },
      { s: 'yi', e: 'sad', zh: '……臣妾十六岁进宫。哥哥说，穆家满门的荣华，全系在臣妾一个人身上。臣妾……只是不能输。' },
      YI6_REPLY,
      { npc: 'yi', hide: true }, { npc: 'student', hide: true },
      { s: 'qh', e: 'worried', zh: '（咳嗽）母后……臣妾这身子，怕是撑不了几年了。六宫的事，臣妾想请{ME}协理。' },
      { if: 'plea6=blame',
        then: [{ s: 'dow', e: 'stern', zh: '遇事推给病中的皇后……哀家不放心。可皇后执意如此，哀家就看着。' }],
        else: [
          { s: 'dow', e: 'calm', zh: '……今日哀家看了一场。她护得住自己，也护得住身边的人。准了。' },
          { s: 'dow', e: 'calm', zh: '{ME}。殿选那日，哀家说过——会几句洋话，不算本事。' },
          { s: 'dow', e: 'calm', zh: '今日哀家收回这句话。能护住身边人的洋话，是本事。' },
        ] },
      { aff: { qh: 1 } },
      { give: { exp: 200, silver: 300, items: { soup: 2, tip: 1 } } },
    ],
  },
  {
    id: 'exam', goal: '回永寿宫，找艾嬷嬷参加晋封考核', npc: 'ai', map: 'yongshou', when: 'wit6>=1',
    setup: [{ npc: 'ai', at: ['hall', 1.6, 0.8], face: 0 }, { npc: 'tao', at: ['hall', -1.6, 1.0], face: 0 }, { npc: 'guard', hide: true }, { npc: 'guard#2', hide: true }],
    run: [
      { if: 'exam.7=0', then: [{ s: 'ai', e: 'stern', zh: '又来了？上回栽在哪儿，自己心里有数。坐下，再考。' }],
        else: [
          { if: 'tao6=1', then: [{ s: 'ai', e: 'calm', zh: '慈宁宫里，小桃那丫头念洋文的时候，老身在门口听着……这把老骨头，差点没站住。' }],
            else: [{ s: 'ai', e: 'calm', zh: '慈宁宫那一仗，老身在门口都听见了。说得好——可还不够好。' }] },
          { s: 'ai', e: 'stern', zh: '皇贵妃协理六宫，往后见的是各国使臣、六部堂官。洋文诏的规矩不改：考。' },
        ] },
      { exam: { to: 7 } },
      { rank: 7 },
      { mood: 'grand' },
      { s: 'ai', e: 'happy', zh: '皇贵妃娘娘。老身教了一辈子书，没教出过皇贵妃——今日，算是开了眼。' },
      { s: 'tao', e: 'happy', en: L('Congratulations, my lady!', 'Congratulations, Your Highness!', 'My warmest congratulations, Your Highness!'), zh: '恭喜娘娘！……奴婢说对了吗？' },
      { me: true, e: 'happy', zh: '一个字都没错。' },
      { s: 'ai', e: 'stern', zh: '先别高兴得太早。穆家的根还扎在朝上——皇上秋狝回来，要在太和殿办一桩天大的事。' },
      { end: true },
    ],
  },
];

export default {
  id: 'ch6', no: 6, title: '慈宁问对', en: "The Dowager's Inquiry", map: 'yongshou', maps: ['yongshou', 'cining'], to: 7,
  intro: '一封求药的信，被译成了「私通外夷」。禁足三日，慈宁宫问对——颐贵妃赌的是：这宫里没人看得懂英文。',
  teaser: '终章 · 同文——皇上回銮，要在太和殿签约、设同文馆。最后的暗算，藏在一纸章程的字缝里。',
  npcs: { yongshou: { tao: { at: ['tree', 1, 0.8], face: 0 } } },
  idle: IDLE,
  foes: FOES, battles: BATTLES, duels: { inquiry: INQUIRY },
  vocab: VOCAB, grammar: GRAMMAR, fate: FATE,
  beats: BEATS,
};

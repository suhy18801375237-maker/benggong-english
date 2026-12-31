// 第一章 · 洋文诏（地图：后宫）——目标位分：常在（CSE 2）
// 习英斋学见礼 → 木人练招 → 长街瑛贵人挖苦（回敬 street）→ 棠贵人解围结拜 → 教小桃 turtle → 御花园捉健忘鬼
// → 门缝洋文密信（认出写信人）→ 子时荷花池偷听圈套（pond）→ 凤仪宫对质 → 处置瑛贵人（fate）→ 晋封考核 → 章末。
// 写法见 design/ENGINE.md。原来的 quests.js 是这一章的旧格式，已不再使用。
import { L } from '../core.js';

// 凤仪宫对质：瑛贵人当众发难，你用一句英语驳回（三档 × 三问）
const TRIAL_ROUNDS = L(
    [
      { foe: ['Your Majesty, it was her! I saw her!', '娘娘，就是她！我看见了！'], q: { prompt: '你要请她把信当众念出来。怎么说最得体？', opts: ['Please read this letter, my lady.', 'Read it! Now!', 'You read letter please.'], why: '请人做事，用 Please 加动词原形，再加一句 my lady，礼数周全。' }, counter: ['Please read this letter, my lady.', '你把信双手递了过去。'] },
      { foe: ["Anyone can write 'little turtle'!", '谁都能写「小乌龟」！'], q: { prompt: '昨天在长街上叫你 little turtle 的，是谁？当众指认她：', opts: ['It was you.', 'It is me.', 'You was it.'], why: '说过去的事用 was：It was you。' }, counter: ["It was you. You called me 'little turtle' on the long street.", '你直视着她，一字一句。'] },
      { foe: ['This is not fair!', '这不公平！'], q: { prompt: "皇后让你把信中这句译出来：'Come alone. Tell no one.'", opts: ['独自前来，勿告他人。', '一起来，告诉大家。', '别来了，谁也别见。'], why: 'alone 是独自；tell no one 是不要告诉任何人。' }, counter: [null, '独自前来，勿告他人——娘娘明鉴，写信的人，就是想让臣妾一个人落进圈套。'] },
    ],
    [
      { foe: ['Your Majesty, a new consort wandering about at midnight — surely that cannot go unpunished.', '娘娘，新人子时在外游荡，总不能不罚吧。'], q: { prompt: '你要请她把信念给皇后听。哪句正确又得体？', opts: ['Would you mind reading this letter aloud, my lady?', 'Would you mind to read this letter aloud, my lady?', 'Do you mind read this letter aloud?'], why: 'Would you mind 后面接 -ing：mind reading。' }, counter: ['Would you mind reading this letter aloud, my lady?', '你把信双手递了过去。'] },
      { foe: ['Anyone could have written it!', '谁都可能写这封信！'], q: { prompt: '信里哪个词出卖了她？', opts: ['informations', 'important', 'future', 'midnight'], why: 'information 不可数，没有复数——昨天她在长街上也说了 informations。' }, counter: ["'Informations', my lady? You made the very same mistake on the long street yesterday.", '殿中一片低低的哗然。'] },
      { foe: ['Your Majesty, she is simply trying to deceive you.', '娘娘，她分明是在欺瞒您。'], q: { prompt: "皇后让你译出：'If you value your future, come to the lotus pond at midnight — alone.'", opts: ['若你看重前程，子时独自来荷花池。', '如果你想要未来，午夜和大家一起来池边。', '若你珍惜过去，清晨独自去荷花池。'], why: 'value 是看重；alone 是独自。' }, counter: [null, '娘娘请看：写信的人，句句都在引臣妾夜里独自出门。'] },
    ],
    [
      { foe: ["Your Majesty, I'd hate to be indelicate, but someone was seen by the lotus pond last night — and it wasn't me.", '娘娘，臣妾本不愿多嘴，可昨夜有人在荷花池边——那人可不是臣妾。'], q: { prompt: '你要请她当众念信。哪句最委婉得体？', opts: ['I was wondering if you might read the letter aloud, my lady.', 'I was wondering if you might reading the letter aloud, my lady.', 'I wonder you read the letter aloud, my lady?'], why: '以退为进：I was wondering if you might 加动词原形。' }, counter: ['I was wondering if you might read the letter aloud, my lady.', '你把信双手递了过去，笑意不减。'] },
      { foe: ['This is absurd. Anyone could have forged it.', '荒唐。谁都能伪造这封信。'], q: { prompt: '信中哪处语法错误，和她昨天的口误一模一样？', opts: ['Less people', 'come to my attention', 'do be discreet', 'fall into the wrong hands'], why: 'people 可数，应说 fewer people。她昨天在长街上也说了 less people。' }, counter: ["'Less people will notice', my lady? You said 'less people' yesterday as well. It should be 'fewer'.", '殿中一片低低的哗然。'] },
      { foe: ["Your Majesty, surely you won't take her word over mine.", '娘娘，您总不会信她不信我吧。'], q: { prompt: "皇后问：信里那句 'do be discreet' 是什么口吻？", opts: ['加重语气：务必谨慎，切莫声张', '随口一提：谨不谨慎都行', '命令对方立刻离开'], why: 'do 加动词原形表示强调：do be discreet，千万要谨慎。' }, counter: ['If the writer meant well, why insist on secrecy? This letter [[vindicates|证明……清白]] me, Your Majesty.', '写信人特意叮嘱不可声张——若真是好意，又何必怕人知道？这封信，正好还臣妾清白。'] },
    ]
  );
// 瑛贵人的嘲讽（战斗中随机冒出）
const YING_TAUNTS = L(
    [['No! It was not me!', '不！不是我！'], ['You are lying!', '你撒谎！'], ['Hmph!', '哼！']],
    [['This is ridiculous.', '荒唐。'], ["You can't prove a thing.", '你什么也证明不了。'], ["Your Majesty, surely you don't believe her?", '娘娘，您不会信她吧？']],
    [['How very imaginative.', '想象力倒是丰富。'], ["You're grasping at straws.", '你这是捕风捉影。'], ['Is this really the best you can do?', '就这点本事？']]
  );

const STREET_REPLY = {
  reply: '众目睽睽之下，你如何回敬？', flag: 'street',
  opts: L(
    [{ en: 'Thank you! Turtles live a long time.', zh: '谢谢夸奖！乌龟可是很长寿的。', k: 'best' }, { en: 'You are a turtle!', zh: '你才是乌龟！', k: 'rude' }, { en: 'Sorry, sorry…', zh: '对不起，对不起……', k: 'weak' }],
    [{ en: 'Words can be borrowed, my lady. Good manners, it seems, cannot.', zh: '洋文能借；教养么，似乎借不来。', k: 'best' }, { en: 'Shut up! Your English is not so good either.', zh: '闭嘴！你的洋文也不怎么样。', k: 'rude' }, { en: "I'm sorry. I will study harder.", zh: '对不起，我会更用功的。', k: 'weak' }],
    [{ en: "How generous of you, my lady. I'd return the compliment, but I'm told flattery is beneath us both.", zh: '娘娘过誉。本想回敬一句，可听说阿谀奉承，有失你我身份。', k: 'best' }, { en: 'Are you calling me stupid? How dare you!', zh: '你说我蠢？好大的胆子！', k: 'rude' }, { en: 'Thank you so much! I really am free from books.', zh: '多谢夸奖！我确实不爱读书。', k: 'weak' }],
  ),
  react: {
    best: [{ aff: { qh: 1, ying: -1 } }, { s: 'ying', e: 'angry', en: L('You…!', 'How dare you…', '…Indeed.'), zh: L('你……！', '你好大的胆子……', '……说得是。') }, { s: 'cui', e: 'happy', zh: '噗——' }, { s: 'ying', e: 'angry', zh: '笑什么！' }],
    rude: [{ aff: { qh: -1 } }, { s: 'ying', e: 'smug', en: L('How rude! I will tell the Empress.', 'Such manners. The Empress shall hear of this.', 'Charming. I shall be sure to mention this to Her Majesty.'), zh: L('好没规矩！我要告诉皇后。', '好教养。这事皇后娘娘会知道的。', '真有意思。我定会向皇后娘娘禀报。') }],
    weak: [{ aff: { ying: -1 } }, { s: 'ying', e: 'smug', en: L('Ha! The little turtle says sorry!', 'At least she knows her place.', 'How touchingly sincere.'), zh: L('哈！小乌龟道歉啦！', '倒还算有自知之明。', '真是天真得令人感动。') }],
  },
};

const FATE_REPLY = {
  reply: '皇后看向你：「你是苦主，你说，该怎么处置她？」',
  flag: 'fate', por: 'calm', emo: { mercy: 'calm', rules: 'calm', harsh: 'angry' },
  opts: L(
    [{ en: 'Please forgive her, Your Majesty.', zh: '求娘娘饶她这一回。', k: 'mercy' }, { en: 'Please follow the palace rules, Your Majesty.', zh: '请娘娘按宫规处置。', k: 'rules' }, { en: 'Punish her! Send her away!', zh: '重罚她！把她赶走！', k: 'harsh' }],
    [{ en: "Your Majesty, I'd ask you to forgive her. Perhaps we could study English together instead.", zh: '娘娘，求您饶了她。不如让我们一起学洋文。', k: 'mercy' }, { en: "The palace rules are clear, Your Majesty. I'll accept whatever you decide.", zh: '宫规写得明白，臣妾听凭娘娘裁决。', k: 'rules' }, { en: 'She lied to Your Majesty. She deserves the cold palace!', zh: '她欺瞒娘娘，该打入冷宫！', k: 'harsh' }],
    [{ en: 'If I may, Your Majesty, mercy might serve the palace better than punishment. Let her learn alongside me.', zh: '娘娘，容臣妾一言：宽恕或许比责罚更有益于后宫。就让她与臣妾一同进学吧。', k: 'mercy' }, { en: "I wouldn't presume to judge, Your Majesty. The palace rules should speak for themselves.", zh: '臣妾不敢妄断，宫规自有分寸。', k: 'rules' }, { en: 'With respect, Your Majesty, leniency would only invite more lies. She should be stripped of her rank.', zh: '恕臣妾直言，宽纵只会招来更多谎言。该褫夺她的位分。', k: 'harsh' }],
  ),
  react: {
    mercy: [
      { aff: { ying: 3, qh: 1 } },
      { s: 'qh', e: 'calm', en: 'You have a generous heart.', zh: '难得你有这份胸襟。瑛贵人，还不谢过{ME}？' },
      { s: 'ying', e: 'worried', en: L('…Thank you.', '…I owe you one.', '…It seems I am in your debt.'), zh: '……多谢。这份情，我记下了。' },
      { s: 'ying', e: 'worried', en: L('Someone told me to do it.', 'It was not my idea, you know.', 'It was not entirely my own idea, you understand.'), zh: '（压低声音）那封信……不全是我的主意。有人教我这么写的。' },
      { emote: 'ying', icon: '…' },
      { s: 'qh', e: 'calm', zh: '那就依你：禁足免了，宫规照抄十遍——你们俩一起抄，用洋文。' },
    ],
    rules: [
      { aff: { qh: 1 } },
      { s: 'qh', e: 'stern', zh: '好，就依宫规：瑛贵人诬告同侪，禁足三日，抄写宫规十遍——用洋文抄。' },
      { s: 'ying', e: 'angry', zh: '……臣妾遵旨。' },
    ],
    harsh: [
      { aff: { ying: -3, qh: -1 } }, { add: { harsh: 1 } },
      { s: 'qh', e: 'stern', zh: '宫规罚的是错，不是人。得饶人处且饶人——这句话，你也记着。' },
      { s: 'qh', e: 'stern', zh: '瑛贵人降为常在，禁足一月。' },
      { s: 'ying', e: 'angry', en: L('You will be sorry.', "You'll regret this.", 'Mark my words: you will regret this.'), zh: '你会后悔的。' },
    ],
  },
};

const IDLE = {
  tao: [{ zh: '{ADDR}，奴婢也在偷偷学洋文呢——Good morning！嘻嘻。', en: 'Good morning!' }, { zh: '御膳房的小福子说，新进了参汤，打起架来顶用。' }],
  herald: [{ zh: '皇上正在批阅洋文奏折，闲人免进。', en: 'His Majesty is reading memorials in English. No one may enter.' }],
  gong: [{ zh: '皇后娘娘今日乏了，不见客。' }],
  tang: [{ zh: '熟能生巧，咱们多练练。', en: 'Practice makes perfect.' }, { zh: '一词一句，都算数。', en: 'Every word counts.' }, { zh: '答不上来也别慌，错过的题，嬷嬷都会讲。', en: "Don't worry. Mistakes help us learn." }],
  dummy: [{ zh: '（木人吱呀一声，好像在说：再来！）' }],
};

const BEATS = [
  {
    id: 'wake', goal: '和小桃说话', npc: 'tao', auto: true,
    run: [
      { title: '第一章', sub: '洋文诏' },
      { nar: '殿选过后第三日。洋文诏已传遍六宫：自今日起，宫中论功晋位，先看洋文。' },
      { s: 'tao', e: 'happy', zh: '{ADDR}您醒啦！宫里可热闹了——各宫主子见面，都开始学着说洋文了！' },
      { s: 'tao', e: 'worried', zh: '奴婢一个字也不会……艾嬷嬷在习英斋等着教新规矩呢，{ADDR}快去吧。' },
      { s: 'tao', e: 'happy', zh: '顺着长街往西走，青瓦的那座就是。' },
      { tip: '点地面走路 · 点人物说话 · 右上角的任务可以「自动寻路」' },
    ],
  },
  {
    id: 'class', goal: '去习英斋找艾嬷嬷', npc: 'ai',
    run: [
      { s: 'ai', e: 'stern', zh: '来了？宫里的洋文，先学见礼。我念一句，你跟一句。' },
      { teach: [['Good morning, Your Majesty.', '早安，陛下 / 娘娘。（当面称皇上、皇后用 Your Majesty）'], ['Thank you.', '谢谢。'], ['Excuse me.', '劳驾；借过。'], ['I beg your pardon?', '您说什么？（没听清时，客气地请对方再说一遍）']], by: 'ai' },
      { ask: '清早在长街上遇见皇后娘娘的凤驾，头一句该说——', opts: ['Good morning, Your Majesty.', 'Hi, Empress!', 'Excuse me.'], hint: '想想刚学的四句：早上问安，对皇后又该怎么称呼？', why: '当面称皇上、皇后用 Your Majesty；早上问安说 Good morning。', by: 'ai' },
      { s: 'ai', e: 'calm', zh: '嗯，有点悟性。可光会背不够——宫里说话，是要过招的。' },
      { s: 'ai', e: 'stern', zh: '那边有个习礼木人，你去跟它比划比划。出招之前先答一题：答对了，招才使得出去。' },
      { battle: 'dummy' },
      { s: 'ai', e: 'calm', zh: '不错。答得又快又准，出招就更狠，这叫「速答」。答错也别慌，我会把对的讲给你听。' },
      { rank: 1 },
      { give: { silver: 30, items: { soup: 2, incense: 1, tip: 2 } } },
      { s: 'ai', e: 'stern', zh: '回储秀宫歇着吧。走长街……留神些，最近有人心气不顺。' },
    ],
  },
  {
    id: 'street', goal: '经长街回储秀宫', zone: [-1.6, 2.6, 3.6], nav: [9, 4.4],
    setup: [{ npc: 'ying', at: [-1.3, 2.4], face: -1.4 }, { npc: 'cui', at: [-0.7, 3.2], face: -1.6 }],
    run: [
      { stop: true },
      { go: [-4.5, 4.3] },
      // the two bar her way down the long street: both sides in three-quarter view, the street running on behind Ying
      { look: [-3.0, 3.4], el: 0.48, az: -0.45, k: 1.06 },
      { s: 'ying', e: 'smug', en: L('Look at her. She is so [[slow|慢]], like a little [[turtle|乌龟]]!', 'Goodness. Another country girl who thinks a few [[borrowed|借来的]] words will [[charm|讨……欢心]] the Emperor.', 'How refreshing to meet someone so [[unburdened by|不受……拖累]] an education.'), zh: L('瞧她，慢吞吞的，像只小乌龟！', '哟，又来一个乡下丫头，以为借来几句洋文，就能讨皇上欢心。', '真难得，见到一位如此「不受学问所累」的人。') },
      { s: 'cui', e: 'happy', zh: '（掩着嘴偷笑）' },
      { s: 'ying', e: 'smug', en: L(null, "Oh, and I've heard some [[informations|消息]] about you, you know.", '[[Less|更少的]] people would notice you if you simply kept quiet.'), zh: L(null, '对了，你的事，我可听说了不少。', '你要是闭上嘴，注意到你的人还能少些。') },
      STREET_REPLY,
      { s: 'ying', e: 'angry', en: L("Let's see how [[brave|勇敢]] you are!", "Let's see how long that [[tongue|舌头；口才]] of yours lasts!", 'Shall we see whether your wit [[survives|撑过]] a real conversation?'), zh: L('倒要看看你有多大胆子！', '倒要看看你这张嘴能硬到几时！', '倒要瞧瞧，你这点机灵，经不经得起真刀真枪。') },
      { npc: 'tang', at: [2.6, -0.4], face: -0.6 },
      { walk: 'tang', to: [-2.2, 1.6] },
      { turn: 'tang', to: [-2.9, 3.35] }, // she steps in between the two sides, facing the camera
      { s: 'tang', e: 'calm', en: L('Two against one? Not [[fair|公平]]!', "Two against one? That's hardly [[fair|公平]].", 'Two against one, my lady? Hardly [[sporting|有风度的]].'), zh: '两个人欺负一个新来的，好没意思。这位妹妹，我来帮你。' },
      { battle: 'street' },
      { npc: 'gong', at: [0.25, 2.75], face: -1.4 }, // just right of Cui and behind her, so the speaker is not hidden by the maid
      { look: [-2.3, 3.2], el: 0.46, az: -0.45, k: 1.15 },
      { s: 'gong', e: 'stern', zh: '（软轿在长街尽头停下）皇后娘娘有话：长街之上，不许喧哗。各自回宫吧。' },
      { s: 'ying', e: 'angry', zh: '……哼！翠儿，我们走。' },
      { npc: 'ying', hide: true }, { npc: 'cui', hide: true },
      { if: 'street=best', then: [{ s: 'gong', e: 'calm', zh: '方才那句回得体面，娘娘在轿子里都听见了。' }, { give: { silver: 20 } }] },
      { if: 'street=rude', then: [{ s: 'gong', e: 'stern', zh: '当街对骂，失了体统。下回记着：礼在前，刺在后。' }] },
      { npc: 'gong', hide: true },
      { look: null },
      { walk: 'tang', to: [-3.6, 3.7], greet: 1 }, // she comes over to introduce herself, face to face under the talk camera
      { s: 'tang', e: 'happy', en: "I'm Lady Tang. Shall we stick together?", zh: '我是棠贵人，住咸福宫。往后咱们姐妹一同进退，好不好？' },
      { join: 'tang' },
      { s: 'tang', e: 'calm', zh: '先回储秀宫吧，你那小丫头怕是急坏了。' },
    ],
  },
  {
    id: 'teach', goal: '回储秀宫找小桃', npc: 'tao',
    run: [
      { s: 'tao', e: 'worried', zh: '{ADDR}可回来了！听说长街上吵起来了……瑛贵人叽里咕噜说的什么？奴婢一句也没听懂！' },
      { ask: L('小桃问：「turtle 是什么呀？」你告诉她——', '小桃问：「charm 是什么呀？」你告诉她——', '小桃问：「unburdened by an education，是好话吗？」你告诉她——'),
        opts: L(['是乌龟。她笑我慢，像乌龟。', '是兔子，她夸我跑得快。', '是老虎，她说我凶。'], ['是「讨人欢心」。她笑我想靠几句洋文讨皇上欢心。', '是「咒语」，她在咒我。', '是「魅力」，她夸我好看。'], ['不是好话：明褒暗贬，笑我没读过书。', '是好话，夸我心思单纯。', '是说我读书太多，累着了。']),
        why: L('turtle 是乌龟。教会别人，自己记得最牢。', 'charm 作动词是「讨……欢心」。', 'unburdened by an education 字面是「不受教育拖累」，其实是挖苦人没文化。'), by: 'tao',
        ok: L('乌龟……turtle！奴婢记住了。乌龟活得长，咱们不跟她一般见识。', 'charm，讨人欢心……奴婢记住了。她自个儿才天天想讨皇上欢心呢！', '明褒暗贬……奴婢记住了。好坏的心眼！') },
      { add: { taoW: 1 } }, { aff: { tao: 1 } },
      { s: 'tao', e: 'happy', zh: '对了！艾嬷嬷让人捎话：御花园闹「健忘鬼」了——学过的词不温习，就变成小鬼跑出来捣乱。' },
      { s: 'tao', e: 'happy', zh: '捉住它们，忘掉的词就回来了。{ADDR}带上棠贵人去瞧瞧吧！' },
    ],
  },
  {
    id: 'ghost', goal: '去御花园捉一只健忘鬼', ghost: true, nav: [-6.6, -4.4],
    run: [
      { nar: '健忘鬼「噗」地散成一缕白烟——方才答错的那几个词，又回到了脑子里。' },
      { s: 'tang', e: 'happy', zh: '原来学过的词，要隔几天再拿出来用一用，才记得牢。往后每天都来捉几只吧。' },
      { night: true },
      { nar: '不知不觉，天色暗了下来。' },
      { s: 'tang', e: 'calm', zh: '天黑了，我先回咸福宫。明儿见！' },
      { leave: 'tang' },
    ],
  },
  {
    id: 'letter', goal: '天黑了，回储秀宫', npc: 'tao',
    run: [
      { s: 'tao', e: 'surprised', zh: '{ADDR}！门缝里……塞进来一封信，上头全是洋文！' },
      { letter: '门缝里的信', text: L(
        'Dear friend,\nI know a [[secret|秘密]] about you.\nCome to the [[lotus pond|荷花池]] at [[midnight|子时]].\nCome [[alone|独自]], {{little turtle}}.\n[[Tell no one|不要告诉任何人]].\n— A friend',
        'To the new lady of the Chuxiu Palace,\nI have important {{informations}} about those who [[wish to harm|想加害]] you.\nIf you [[value|看重]] your future, come to the lotus pond at midnight — [[alone|独自]].\n[[Burn|烧掉]] this letter after reading.\n— A [[well-wisher|好心人]]',
        'My dear,\nIt has [[come to my attention|我获悉]] that certain people at court intend to see you [[disgraced|失宠受辱]].\n{{Less people}} will notice your [[absence|不在]] after midnight, so I shall wait for you by the lotus pond.\nCome alone, and do be [[discreet|谨慎，莫声张]] — this letter must not [[fall into the wrong hands|落入他人之手]].\n— A friend in the shadows') },
      { ask: '信里有一处，暴露了写信人是谁。是谁？', opts: ['瑛贵人', '艾嬷嬷', '棠贵人', '小桃'], hint: L('看信里标出来的地方：信里管你叫什么？白天谁这样叫过你？', '信里标出来的这个词用错了。白天谁犯过同样的错？', '信里标出来的这个说法不地道。白天谁也这么说过？'), why: L('白天在长街上，只有瑛贵人叫过你 little turtle。', 'informations——瑛贵人白天就这么说过。information 不可数，没有复数。', 'Less people——瑛贵人白天也这么说。people 可数，该用 fewer。'), letter: true },
      { ask: '信上约你何时、何地？', opts: ['子时，御花园荷花池', '明早，习英斋', '子时，凤仪宫', '午时，长街'], hint: '点一点信里划线的词，就能看到意思。', why: 'midnight 是子时；lotus pond 是荷花池。', letter: true },
      { s: 'tao', e: 'worried', zh: '是瑛贵人设的局吧？{ADDR}……您真要去？' },
      { s: 'tao', e: 'surprised', zh: '咦，这信纸好香……不像瑛贵人用的茉莉，倒像翊坤宫那边才有的龙涎香。' },
      { me: true, e: 'worried', zh: '翊坤宫？……先记下。' },
      { me: true, e: 'calm', zh: '去。我倒要看看，她们打的什么算盘。' },
      { choice: '信上写着「Tell no one」——不要告诉任何人。去之前，你……', flag: 'letter1', opts: [
        { k: 'tang', zh: '让小桃悄悄去咸福宫，给棠贵人递个话' },
        { k: 'qh', zh: '把信抄一份，托人送到凤仪宫掌事宫女那儿' },
        { k: 'alone', zh: '谁也不告诉，照信上说的，一个人去' },
      ], react: {
        tang: [{ s: 'tao', e: 'happy', zh: '奴婢这就去！棠贵人知道了，明儿也好替您说句话。您千万小心，悄悄地去，悄悄地回。' }, { aff: { tang: 1 } }, { set: { wit1: 1 } }],
        qh: [{ s: 'tao', e: 'surprised', zh: '送去皇后娘娘那儿？……也对，凤仪宫的规矩最大，谁也赖不掉。奴婢在宫门口守着您。' }, { aff: { qh: 1 } }, { set: { wit1: 1 } }],
        alone: [{ s: 'tao', e: 'worried', zh: '一个人去？……那奴婢就在宫门口守着，一更一更地数，您不回来，奴婢不睡。' }, { aff: { tao: 1 } }],
      } },
    ],
  },
  {
    id: 'pond', goal: '子时，悄悄去信上约的地方', zone: [-9.5, -6.6, 4.4], nav: [-7.2, -4.2],
    run: [
      { stop: true },
      // staging: she hides on the far (west) side of the rockery, so the rock stands between her and the pond-side path;
      // the two come in from the long street with a lantern and stop on the near shore, face to face
      { nar: '子时的御花园静悄悄的，池边一个人也没有。长街那头，忽然晃过来一点灯笼光——你闪身躲到假山后面。' },
      { go: [-14.2, -4.9] },
      { turn: 'me', to: [-11.45, -5.15] },
      { sneak: 'me', side: 1 },
      { npc: 'cui', at: [-6.3, -3.9], face: -1.6, mods: 'lantern' }, { npc: 'ying', at: [-6.9, -4.3], face: -1.6 },
      { look: [-12.65, -5.0] },
      { walk: 'cui', to: [-11.1, -5.0], bg: true },
      { walk: 'ying', to: [-11.8, -5.3] },
      { turn: 'ying', to: [-11.1, -5.0] }, { turn: 'cui', to: [-11.8, -5.3] },
      { cg: 'ev_ch1' },
      { listen: [
        { s: 'ying', en: L('Is she here?', 'Is everything ready?', 'Are the [[guards|侍卫]] in position?'), zh: L('她来了吗？', '都准备好了？', '侍卫就位了吗？') },
        { s: 'cui', en: L('Not yet, my lady.', 'Yes, my lady. The [[guards|侍卫]] will pass by at midnight, and no one will find any [[evidence|证据]] that we were here.', "They'll [[make their rounds|巡逻]] at midnight, my lady, just as you instructed. Nothing will [[incriminate|牵连；使显得有罪]] you."), zh: L('还没呢，主子。', '是，主子。侍卫子时会从这儿经过，谁也找不到咱们来过的证据。', '按您的吩咐，侍卫子时巡到这里，主子。什么也牵连不到您。') },
        { s: 'ying', en: L('When she comes, [[call the guards|叫侍卫来]]. She will be in big [[trouble|麻烦]].', "Good. It's the perfect [[trap|圈套]]. Once she's caught wandering at night, the Empress will have no choice but to [[punish|惩罚]] her.", "Splendid. Being caught out after [[curfew|宵禁]] is a serious breach of palace rules. Even the Empress can't [[turn a blind eye|睁一只眼闭一只眼]] to that."), zh: L('她一来，你就叫侍卫。她可要有大麻烦了。', '好。这圈套天衣无缝。只要她夜游被抓个正着，皇后就不得不罚她。', '妙极。宵禁后擅自外出，是犯了宫规的大忌。这种事，连皇后也不能睁一只眼闭一只眼。') },
      ] },
      { ask: '她们打算做什么？', opts: ['等你一来，就叫侍卫抓你夜游', '在池边给你赔礼道歉', '约你一起赏月', '把那封信烧掉'], why: L('call the guards 是叫侍卫；trouble 是麻烦。', 'trap 是圈套；caught wandering at night 是夜游被抓。', 'make their rounds 是巡逻；curfew 是宵禁；breach 是违反。'), once: 'pond' },
      { if: 'pond=1', then: [{ sneak: 'me', side: 0 }, { walk: 'me', to: [-14.9, -3.7], bg: true }, { nar: '你听明白了：这是个圈套。你屏住呼吸，贴着假山悄悄退了出去。身后，子时的梆子响了——灯笼照到池边，那里空无一人。' }, { give: { exp: 30 } }, { tip: '听懂了，全身而退！' }],
        else: [{ nar: '你没听清她们说什么，正想探头——脚下「咔嚓」，踩断了一根枯枝。' }, { sneak: 'me', side: 0 }, { turn: 'ying', to: [-14.2, -4.9] }, { turn: 'cui', to: [-14.2, -4.9] }, { s: 'ying', e: 'smug', en: L('Guards! Over here!', 'Guards! Over here, quickly!', 'Guards! Do come and see who is out for a stroll.'), zh: L('侍卫！在这儿！', '侍卫！快过来！', '侍卫！快来瞧瞧，谁在这儿散步。') }, { battle: 'guards' }, { nar: '你甩开侍卫，一路跑回了储秀宫。' }] },
      { sneak: 'me', side: 0 },
      { npc: 'ying', hide: true }, { npc: 'cui', hide: true },
      { look: null },
      { tp: [9, 4.4], face: 0 },
      { night: false },
      { nar: '第二天一早，凤仪宫来人传话：皇后娘娘请{ME}过去一趟。' },
    ],
  },
  {
    id: 'trial', goal: '去凤仪宫见皇后', npc: 'gong',
    setup: [{ npc: 'gong', at: [8.0, -6.1], face: 0.35 }, { npc: 'tang', at: [8.3, -4.5], face: 1.2 }],
    run: [
      { npc: 'qh', at: [9.5, -6.2], face: 0 }, { npc: 'ying', at: [11.1, -5.6], face: -1.0 },
      { go: [9.9, -4.3] },
      { turn: 'me', to: [9.5, -6.2] },
      // the Empress seated at the back, her steward at her side; Ying (right) and Tang (left) on either side of the heroine
      { look: [9.6, -5.2], el: 0.5, az: -0.3, k: 1.2 },
      { s: 'qh', e: 'stern', zh: '昨夜侍卫回报，荷花池边有人影。瑛贵人说，看见的是你。' },
      { s: 'ying', e: 'smug', en: L('Your Majesty, it was her! I saw her!', 'Your Majesty, a new consort wandering about at midnight — surely that cannot go unpunished.', "Your Majesty, I'd hate to be indelicate, but someone was seen by the lotus pond last night — and it wasn't me."), zh: L('娘娘，就是她！我看见了！', '娘娘，新人子时在外游荡，总不能不罚吧。', '娘娘，臣妾本不愿多嘴，可昨夜有人在荷花池边——那人可不是臣妾。') },
      { s: 'tang', e: 'calm', zh: '娘娘，凡事总要听两边的话。' },
      { if: 'letter1=tang', then: [{ s: 'tang', e: 'calm', zh: '何况昨夜，妹妹差人给臣妾递过话：门缝里有人塞了封洋文信，约她子时去荷花池。她是被人引去的。' }] },
      { if: 'letter1=qh', then: [{ s: 'gong', e: 'calm', zh: '娘娘，昨夜储秀宫送来一份抄件，说门缝里有人塞了封洋文信。奴婢已经呈给您看过了。' }, { s: 'qh', e: 'calm', zh: '不错。这封信，本宫也想听个究竟。' }] },
      { s: 'qh', e: 'calm', zh: '好。那就当着本宫的面，辩个明白。' },
      { tip: '对质：她每发难一次，你就用一句英语驳回去。驳得好，她会哑口无言' },
      { battle: 'trial', weakenBy: 'wit1' },
      { s: 'qh', e: 'stern', zh: '信是你写的，口误也是你的。瑛贵人，你还有什么话说？' },
      { s: 'ying', e: 'worried', zh: '……臣妾一时糊涂。' },
      FATE_REPLY,
      { npc: 'ying', hide: true },
      { if: 'rank>=2',
        then: [{ s: 'qh', e: 'calm', en: 'Well spoken.', zh: '{ME}临危不乱，洋文也说得有条有理。这一功，本宫记下了。' }],
        else: [{ s: 'qh', e: 'calm', en: 'Well spoken.', zh: '{ME}临危不乱，洋文也说得有条有理。本宫看你，配得上「常在」二字——按洋文诏的规矩，先去习英斋过了艾嬷嬷的考核，本宫便下旨。' }] },
      { s: 'tang', e: 'happy', zh: '妹妹，咱们一道去习英斋！' },
      { npc: 'qh', hide: true },
      { join: 'tang' },
    ],
  },
  {
    id: 'exam', goal: '去习英斋找艾嬷嬷，参加晋封考核', npc: 'ai',
    run: [
      { if: 'exam.2=0', then: [{ s: 'ai', e: 'stern', zh: '又来了？上回错的，温过了没有？坐下，再考。' }],
        else: [{ s: 'ai', e: 'stern', zh: '凤仪宫的事，我听说了。光会吵架不算本事——晋位之前，洋文诏有规矩：考。' }, { s: 'ai', e: 'calm', zh: '十道题，对七道就算过。不会的别瞎蒙，说不知道也比猜强。' }] },
      { exam: { to: 2 } },
      { rank: 2 },
      { s: 'ai', e: 'calm', zh: '嗯，没给习英斋丢人。往后的路还长——洋人要来了，宫里的洋文，可不止吵架用。' },
      { s: 'tang', e: 'happy', zh: '恭喜妹妹！往后咱们一起，把这宫里的洋文都学个明白。' },
      { end: true },
    ],
  },
];

const FOES = {
  dummy: { cast: 'dummy', name: '习礼木人', role: 'normal', lv: [1, 1], stats: { mhp: 60, atk: 9, def: 4, spd: 3 }, acts: [{ n: '晃了一晃', pow: 0.6 }], lines: [['…', '（木人吱呀作响）']] },
  ying: { cast: 'ying', role: 'normal', lv: [2, 3], stats: { mhp: 140, atk: 21, def: 12, spd: 11 }, acts: [{ n: '冷嘲热讽', pow: 1, w: 3 }, { n: '当众发难', pow: 0.6, all: true, w: 1 }],
    lines: L([['Slow little turtle!', '慢吞吞的小乌龟！'], ['You cannot win!', '你赢不了！']], [['How very provincial.', '真是土气。'], ["You'll regret this.", '你会后悔的。']], [['How quaint.', '真是古雅得可爱。'], ['Do try to keep up.', '劳驾跟上。']]) },
  cui: { cast: 'cui', role: 'normal', lv: [2, 3], stats: { mhp: 80, atk: 15, def: 8, spd: 9 }, acts: [{ n: '帮腔', pow: 1 }], lines: [['Hee hee!', '嘻嘻！'], ['My lady is right!', '主子说得对！']] },
  guard: { cast: 'guard', name: '巡夜侍卫', role: 'minion', lv: [3, 5], stats: { mhp: 55, atk: 11, def: 9, spd: 8 }, acts: [{ n: '喝问', pow: 1 }], lines: [['Who goes there?', '什么人？'], ['Stop right there!', '站住！']] },
  yingB: { cast: 'ying', role: 'boss', lv: [4, 5], stats: { mhp: 260, atk: 26, def: 14, spd: 12 }, acts: [{ n: '构陷', pow: 1.1, w: 3 }, { n: '煽风点火', pow: 0.65, all: true, w: 1 }], lines: YING_TAUNTS },
};
const BATTLES = {
  dummy: { title: '习礼 · 木人', foes: ['dummy'], exp: 40, silver: 10, tutorial: true, solo: true },
  street: { title: '长街交锋', foes: ['ying', 'cui'], exp: 90, silver: 30, mates: ['tang'] },
  guards: { title: '巡夜侍卫', foes: ['guard', 'guard'], exp: 45, silver: 10, solo: true },
  trial: { title: '凤仪宫对质', foes: ['yingB', 'cui'], exp: 150, silver: 80, mates: ['tang'], duel: 'trial', at: [1, 3, 5] },
};
// 本章词句：剧情里遇到的词，学过后进健忘鬼复习，也进本章考核
const VOCAB = [
  [2, 'turtle', 'n.', '乌龟', 'The old {turtle} in the palace pond is over a hundred years old.', 'table', 'turkey', 'title'],
  [2, 'brave', 'adj.', '勇敢的', 'It was {brave} of her to speak up in front of everyone.', 'brown', 'brief', 'bright'],
  [2, 'fair', 'adj.', '公平的', 'Two against one is not {fair}.', 'far', 'fire', 'fear'],
  [2, 'alone', 'adj./adv.', '独自', 'Never walk in the garden {alone} at night.', 'along', 'aloud', 'alive'],
  [3, 'midnight', 'n.', '午夜；子时', 'The guards pass by the pond at {midnight}.', 'midday', 'moonlight', 'mild'],
  [3, 'trap', 'n.', '圈套；陷阱', 'The letter was a {trap} to get her into trouble.', 'tap', 'trip', 'track'],
  [3, 'guard', 'n.', '侍卫；守卫', 'A {guard} stood at the gate all night.', 'guide', 'guest', 'grade'],
  [3, 'punish', 'v.', '惩罚', 'The Empress will {punish} anyone who breaks the rules.', 'publish', 'polish', 'push'],
  [3, 'pond', 'n.', '池塘', 'Lotus flowers grow in the {pond} behind the rockery.', 'pound', 'pole', 'bond'],
  [4, 'evidence', 'n.', '证据', 'Without any {evidence}, no one can blame her.', 'evening', 'existence', 'experience'],
  [3, 'secret', 'n.', '秘密', "Please don't tell anyone. It's a {secret}.", 'second', 'service', 'sentence'],
];
const FATE = [
  { flag: 'fate', who: 'ying', v: { mercy: '化敌为友：欠你一份人情，还说出「有人教她这么写」', rules: '禁足思过：这笔账，她记在心里', harsh: '降为常在：从此与你势不两立' } },
  { flag: 'street', who: '长街', v: { best: '一句回敬，皇后在轿中都听见了', rude: '当街对骂，掌事宫女记了一笔', weak: '忍下这口气，瑛贵人更得意了' } },
  { flag: 'pond', who: '荷花池', v: { 1: '听懂了圈套，全身而退', 0: '踩断枯枝，被侍卫追了半座宫' } },
];

export default {
  id: 'ch1', no: 1, title: '洋文诏', en: 'The English Edict', map: 'hougong', maps: ['hougong'], to: 2,
  intro: '长街上的挖苦、门缝里的洋文密信、子时荷花池边的圈套——你在后宫的第一场仗。',
  teaser: '第二章 · 使臣来朝——英吉利使臣夫人进宫，皇后点你做通译。瀛台之上，有人在等着看你出丑。',
  npcs: { hougong: { tao: { at: [7.4, 4.6], face: 0.9 }, ai: { at: [-9, 4.2], face: 0.3 }, fu: { at: [11.5, -1.5], face: -1.57 }, herald: { at: [1.8, -5.1], face: 0.2 }, dummy: { at: [-6.6, 4.4], face: -1.2 } } },
  idle: IDLE,
  foes: FOES, battles: BATTLES, duels: { trial: TRIAL_ROUNDS },
  vocab: VOCAB,
  fate: FATE,
  beats: BEATS,
};

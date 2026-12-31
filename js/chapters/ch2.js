// 第二章 · 使臣来朝（地图：后宫 → 瀛台）——目标位分：贵人（CSE 3）
// 凤仪宫召见、学迎客四句、教小桃 kindly → 乘船到瀛台，码头初遇颐贵妃（yi2）→ 九曲桥被堵
// → 迎宾阁茶会：冯通事错译（feng2）→ 送钟风波（clockway + clock_en → clock）→ 西亭比译（对质）
// → 湖边散步（walk2，可选）→ 芦苇丛追回胸针（brooch2）→ 柳树后的洋文密语（hear2）→ 晋封考核 → 章末。
// 写法见 design/ENGINE.md；分支、旗标、好感上下限见 design/notes-ch2-ch3.md。
import { L } from '../core.js';

// 码头：颐贵妃要你「说一句洋话来听听」
const YI2_REPLY = {
  reply: '颐贵妃要你当场说一句洋话。你怎么回她？', flag: 'yi2', por: 'calm', emo: { humble: 'calm', witty: 'smug', defiant: 'angry' },
  opts: L(
    [
      { en: 'I am still learning, my lady. Please teach me.', zh: '我还在学呢，娘娘。请您多指点。', k: 'humble' },
      { en: 'A parrot only repeats. I want to understand.', zh: '鹦鹉只会学舌，我想的是听懂。', k: 'witty' },
      { en: 'English is for everyone, not only for servants!', zh: '洋文人人可学，不只是下人的事！', k: 'defiant' },
    ],
    [
      { en: "I've only just begun, my lady. I'd be grateful for any advice you could give me.", zh: '我才刚入门，娘娘若肯指点，感激不尽。', k: 'humble' },
      { en: 'A parrot can repeat a word, my lady, but only a person can tell when it has been [[twisted|歪曲]].', zh: '鹦鹉会学舌，娘娘；可话被人拧歪了，只有人听得出来。', k: 'witty' },
      { en: 'With respect, my lady, the edict came from His Majesty. Is His Majesty wrong?', zh: '恕我直言，洋文诏是皇上下的。难道皇上错了？', k: 'defiant' },
    ],
    [
      { en: "I'm a mere beginner, my lady. If you'd be so kind as to point out my mistakes, I'd be [[in your debt|欠您人情]].", zh: '我不过初学，娘娘若肯指点错处，我感激不尽。', k: 'humble' },
      { en: "Parrots repeat, my lady; interpreters choose. I'd simply rather know when the choosing [[goes astray|走偏]].", zh: '鹦鹉学舌，通事择词，娘娘。我只是想知道，择词何时择偏了。', k: 'witty' },
      { en: 'Forgive me, my lady, but if English were [[beneath us|有失身份]], His Majesty would hardly have issued an edict.', zh: '恕罪，娘娘；洋文若真上不得台面，皇上又何必下诏。', k: 'defiant' },
    ],
  ),
  react: {
    humble: [
      { aff: { yi: 1 } },
      { s: 'yi', e: 'smug', zh: '倒还识趣。本宫最喜欢识趣的人——识趣的人，活得长。' },
    ],
    witty: [
      { aff: { qh: 1, yi: -1 } },
      { s: 'yi', e: 'smug', zh: '……好一张利嘴。都听见了？这位{ME}的嘴，比洋文还溜。' },
      { nar: '掌事宫女垂着眼，嘴角却动了一动。这句话，晚些时候自会传进皇后耳朵里。' },
    ],
    defiant: [
      { aff: { qh: -1, yi: -2 } },
      { s: 'yi', e: 'angry', zh: '拿皇上来压本宫？好，好得很。' },
      { s: 'gong', e: 'stern', zh: '各位主子，码头上风大。皇后娘娘的凤舟就到，请移步上岛候驾。' },
      { s: 'tang', e: 'worried', zh: '（悄悄拽你的袖子）妹妹，何苦跟她硬碰硬……皇后娘娘最不喜各宫争口舌。' },
    ],
  },
};

// 茶会：冯通事把夫人的夸奖译成了贬损，你怎么纠正
const FENG2_REPLY = {
  reply: '皇后的脸色沉了下来。冯通事错译在先——你怎么开口？', flag: 'feng2', por: 'calm', emo: { mercy: 'calm', rules: 'calm', harsh: 'angry' },
  opts: L(
    [
      { en: 'Maybe Mr Feng did not hear well. She said the garden is small but very pretty.', zh: '想是冯通事一时听岔了。夫人说的是：园子小，却很漂亮。', k: 'mercy' },
      { en: 'Thank you, Lady Ashworth. We are happy you like it.', zh: '（先向夫人道谢，把场面圆过去；冯通事的事，回头私下禀告皇后）谢谢夫人，您喜欢就好。', k: 'rules' },
      { en: 'He is wrong! She said pretty, not ugly!', zh: '他译错了！夫人说的是漂亮，不是丑！', k: 'harsh' },
    ],
    [
      { en: 'Perhaps Mr Feng misheard. Her Ladyship said the garden is [[charming|迷人的]] — small, but every corner is a picture.', zh: '想是冯通事一时听岔了。夫人说园子迷人——小巧，却处处如画。', k: 'mercy' },
      { en: "Thank you, Lady Ashworth. We're delighted that you like the garden.", zh: '（先向夫人道谢，把场面圆过去；冯通事的事，回头私下禀告皇后）多谢夫人，您喜欢这园子，我们很高兴。', k: 'rules' },
      { en: "That's not what she said at all. Mr Feng is [[twisting|歪曲]] her words on purpose!", zh: '夫人根本不是这么说的。冯通事是故意歪曲！', k: 'harsh' },
    ],
    [
      { en: 'The breeze off the lake must have carried the words away. Her Ladyship called the garden charming — [[modest|不大的]], yet composed like a painting.', zh: '想是湖上风大，冯通事听岔了。夫人说园子迷人——不大，却处处如画。', k: 'mercy' },
      { en: 'How kind of you, Lady Ashworth. Our gardeners will be [[delighted|高兴]] to hear it.', zh: '（先向夫人道谢，把场面圆过去；冯通事的事，回头私下禀告皇后）夫人过奖，园丁们听了定会高兴。', k: 'rules' },
      { en: 'With respect, that is a [[gross|严重的]] mistranslation — and I doubt it was an accident.', zh: '恕我直言，这译文错得离谱——而且我不信是无心之失。', k: 'harsh' },
    ],
  ),
  react: {
    mercy: [
      { aff: { qh: 1, ash: 1, feng: 2 } },
      { s: 'qh', e: 'calm', zh: '原来如此。冯通事，湖上风大，下回听仔细些。' },
      { s: 'feng', e: 'worried', zh: '是、是……下官耳拙。' },
      { s: 'feng', e: 'worried', zh: '（退下时，他飞快地看了你一眼，声音压得极低）……多谢{ADDR}留情。' },
      { s: 'ash', e: 'happy', en: L('Yes! That is what I said. Thank you!', 'Exactly! Thank you — you put it better than I did.', 'Precisely so — and far more gracefully than I managed.'), zh: L('对！我就是这个意思。谢谢你！', '正是！谢谢你——你说得比我还好。', '正是如此——而且比我说得优雅多了。') },
    ],
    rules: [
      { aff: { qh: 1 } },
      { s: 'ash', e: 'happy', en: L('You are welcome!', "Oh, the pleasure is mine. It really is lovely.", 'Not at all — the pleasure is entirely mine.'), zh: L('不客气！', '哪里，是我的荣幸。这园子真的很美。', '哪里的话——荣幸的是我。') },
      { nar: '冯通事松了口气。你垂下眼，把他那句错译一字一字记在心里——回宫再禀。皇后看了你一眼，轻轻点了点头。' },
    ],
    harsh: [
      { aff: { ash: 1, feng: -2, yi: -1 } }, { add: { harsh: 1 } },
      { s: 'qh', e: 'stern', zh: '冯通事，可有此事？' },
      { s: 'feng', e: 'worried', zh: '下官……下官一时……' },
      { s: 'yi', e: 'angry', zh: '当着洋人的面，让四译馆下不来台——好大的威风。' },
      { s: 'ash', e: 'surprised', en: L('Oh dear. I do not want any trouble.', "Oh dear, I didn't mean to cause any trouble.", 'Oh dear — I never meant to stir up such a [[fuss|风波]].'), zh: L('哎呀，我不想惹麻烦。', '哎呀，我不是有意惹麻烦的。', '哎呀——我可没想闹出这么大的风波。') },
      { s: 'qh', e: 'stern', zh: '冯通事，退到一旁。回头四译馆自有处置。' },
    ],
  },
};

const IDLE = {
  tao: [{ zh: '{ADDR}，奴婢会说 After you 了！……就是还不知道该让谁先走。', en: 'After you!' }, { zh: '洋夫人的裙子好大，像一朵倒扣的荷花。' }],
  ai: [{ zh: '迎客四句，背熟了没有？明日抽查。' }, { zh: '称赞人，洋人爱听；称赞过了头，就成了奉承。', en: 'A compliment is not flattery.' }],
  gong: [{ zh: '皇后娘娘说，那座西洋钟，走得比宫里的漏刻还准。' }],
  sailor: [{ zh: '（英吉利随员冲你点点头）', en: 'Good day, my lady.' }],
  fu: [{ zh: '洋人的点心叫「司康」，又酥又甜。{ADDR}要不要尝尝？' }],
  herald: [{ zh: '英吉利使臣今日递国书，闲人免进。' }],
  tang: [{ zh: '洋人喝茶还要放奶，你说奇不奇？', en: 'Milk in tea? How odd!' }, { zh: '见客先笑，开口先谢——这个我会。', en: 'Thank you so much!' }],
};

// ---------- 节点（上）：后宫召见 → 码头 → 九曲桥 → 茶会 ----------
const BEATS_A = [
  {
    id: 'open', goal: '听小桃说宫里的新鲜事', map: 'hougong', npc: 'tao', auto: true,
    setup: [{ npc: 'tao', at: [7.4, 4.6], face: 0.9 }],
    run: [
      { leave: 'tang' },
      { title: '第二章', sub: '使臣来朝' },
      { nar: '景和三年夏。英吉利的三桅大船泊进了天津口，使臣夫人递了帖子，要进宫拜见皇后。' },
      { s: 'tao', e: 'happy', zh: '{ADDR}！听说洋人的船有三根桅杆，比咸福宫那棵老槐树还高！' },
      { s: 'tao', e: 'surprised', zh: '凤仪宫刚来了人——皇后娘娘要挑一个会洋文的，陪着见洋夫人。点的就是{ADDR}！' },
      { if: 'pond=1', then: [{ s: 'tao', e: 'happy', zh: '上回荷花池那个圈套，{ADDR}听得明明白白、全身而退，宫里都传遍了。这回准没错！' }],
        else: [{ s: 'tao', e: 'worried', zh: '上回在荷花池叫侍卫追了半座宫……这回见的可是洋人，{ADDR}千万稳着些。' }] },
      { s: 'tao', e: 'happy', zh: '凤仪宫在东北角。奴婢把那件水绿的褂子给您熨好了！' },
    ],
  },
  {
    id: 'summon', goal: '去凤仪宫见皇后', map: 'hougong', npc: 'gong', nav: 'phoenix',
    setup: [{ npc: 'gong', at: ['phoenix', -1.0, -0.7], face: 0.3 }],
    run: [
      { npc: 'qh', at: 'qh_seat', face: 0 }, { npc: 'feng', at: ['phoenix', 1.35, 0.2], face: -1.0 }, { npc: 'ai', at: ['phoenix', -1.9, 0.8], face: 1.0 },
      { go: ['phoenix', 0.1, 1.6] }, { turn: 'me', to: 'qh_seat' },
      // the audience: the Empress seated at the back with her steward, Feng and Ai flanking the heroine in front of her
      { look: ['phoenix', 0, -0.1], el: 0.46, az: -0.3, k: 1.3 },
      { s: 'qh', e: 'calm', zh: '英吉利使臣进京递国书。他的夫人明日要来拜见本宫，宴就设在瀛台迎宾阁。' },
      { s: 'qh', e: 'calm', zh: '洋文诏下了半年，总得有人替本宫开这个口。{ME}，你随侍左右，做本宫的伴读通译。' },
      { if: 'street=best', then: [{ s: 'gong', e: 'calm', zh: '娘娘那日在轿中听见长街上那句回敬，回宫还笑了一回。' }] },
      { if: 'street=rude', then: [{ s: 'gong', e: 'stern', zh: '只是记着上回那句话：礼在前，刺在后。洋人面前，更是如此。' }] },
      { if: 'fate=mercy', then: [{ s: 'gong', e: 'calm', zh: '瑛贵人也递了话，说这差事给{ME}最合适——她这些日子，倒肯陪您一道抄洋文宫规了。' }] },
      { if: 'fate=rules', then: [{ s: 'gong', e: 'calm', zh: '瑛贵人也来讨过这个差事，娘娘没准。她出门时，脸色可不大好看。' }] },
      { if: 'fate=harsh', then: [{ s: 'gong', e: 'stern', zh: '瑛常在禁足才满。说来也怪，翊坤宫那边三天两头派人去瞧她。' }, { me: true, e: 'worried', zh: '（翊坤宫……又是翊坤宫。）' }] },
      { s: 'qh', e: 'calm', zh: '四译馆也派了人来帮衬。冯通事，见过{ME}。' },
      { s: 'feng', e: 'smug', en: L('{{Kindly}} leave the hard words to me, my lady.', '{{Kindly}} leave the [[difficult|难的]] parts to me, my lady. Interpreting is a [[profession|行当]], after all.', '{{Kindly}} leave the [[finer points|微妙之处]] to me, my lady. Interpreting is a craft, not a parlour game.'),
        zh: L('难的字句，请交给下官便是，{ADDR}。', '难懂的地方，就请交给下官，{ADDR}。通译毕竟是一门行当。', '精微之处，还请交给下官，{ADDR}。通译是门手艺，不是闺阁里的游戏。') },
      { s: 'ai', e: 'stern', zh: '手艺好不好，明日见了洋人就知道了。{ME}，过来。见洋客，有四句话一定要会。我念，你跟。' },
      { teach: [['Welcome to the palace.', '欢迎进宫。'], ["It's a pleasure to meet you.", '很高兴见到您。（初次见面，比 Nice to meet you 更郑重）'], ['Would you like some tea?', '您要喝点茶吗？（请人吃喝，用 Would you like…）'], ['After you.', '您先请。（让路、让座时说）']], by: 'ai', head: '迎客四句' },
      { ask: '明日你和洋夫人同时走到迎宾阁门口，你侧身请她先进，该说——', opts: ['After you.', 'Follow me.', 'Go away.', 'You first go.'], hint: '想想四句里哪一句是让路时说的。', why: 'After you 是「您先请」。Follow me 是「跟我来」，Go away 是「走开」，You first go 不合英语语序。', by: 'ai' },
      { s: 'ai', e: 'calm', zh: '还行。记着：明日一句话说错，丢的是皇后娘娘的脸。' },
      { s: 'ai', e: 'stern', zh: '（走过你身边时，压低了声音）那位冯通事，开口闭口 kindly，客气得过了头。四译馆出来的人，你多留个心眼。' },
      { s: 'qh', e: 'calm', zh: '明日辰时，码头上船。去吧。' },
    ],
  },
  {
    id: 'boat', goal: '回储秀宫收拾，准备上船', map: 'hougong', npc: 'tao',
    setup: [{ npc: 'qh', hide: true }, { npc: 'feng', hide: true }, { npc: 'gong', hide: true }, { npc: 'ai', at: [-9, 4.2], face: 0.3 }, { npc: 'tao', at: [7.4, 4.6], face: 0.9 }],
    run: [
      { s: 'tao', e: 'worried', zh: '{ADDR}回来啦。奴婢在凤仪宫外头听见那位冯大人说了个词——kindly，说得又软又硬的。' },
      { ask: L('小桃问：「kindly 是什么意思呀？」你告诉她——', '小桃问：「Kindly leave it to me——这个 kindly，是在客气吗？」你告诉她——', '小桃问：「Kindly 放在一句话开头，是好话还是坏话？」你告诉她——'),
        opts: L(['是「请」，很客气的说法。', '是「快点」，在催人。', '是「生气」，他不高兴。'], ['是客套的「请」；有时客气得像在吩咐人。', '是「善良」，他在夸自己心好。', '是「亲戚」，他说他是皇后的亲戚。'], ['字面是「劳驾」，可放在句首，常是客客气气地下命令——听着恭敬，其实不容商量。', '是真心求人帮忙，一点架子也没有。', '是在骂人，只是骂得很文雅。']),
        why: L('kindly 放在句首，意思是「请、劳驾」，很客气。', 'Kindly + 动词，是很正式、有点居高临下的「请」：Kindly leave it to me＝请交给我便是。', 'Kindly do sth. 是正式的祈使句：字面「劳驾」，语气却是吩咐，告示、公文里最常见。'), by: 'tao', once: 'taoK2',
        ok: L('kindly，很客气的「请」……奴婢记住了！', 'kindly——客客气气地吩咐人。奴婢记住了，往后谁对奴婢说 kindly，奴婢就知道要干活了！', '听着恭敬、其实不容商量……奴婢记住了。这位冯大人，嘴上可真客气。') },
      { aff: { tao: 1 } },
      { if: 'taoK2=1', then: [{ add: { taoW: 1 } }],
        else: [{ s: 'tao', e: 'worried', zh: '……又客气、又像吩咐人？奴婢脑子转不过弯来了。{ADDR}改天再教奴婢一回吧。' }] },
      { npc: 'tang', at: ['chuxiu', -3.0, -1.4], face: 1.2 },
      { walk: 'tang', to: ['chuxiu', -0.6, -1.0], greet: 1 },
      { s: 'tang', e: 'happy', zh: '妹妹！我向皇后娘娘讨了个恩典，明日陪你一道去瀛台。' },
      { s: 'tang', e: 'calm', zh: '洋人的规矩我不懂，可端茶递水、看人脸色，我还在行。' },
      { s: 'tang', e: 'worried', zh: '……不瞒你说，我爹和哥哥都在外省做个小官，家里就盼着我在宫里平平安安，别出头。' },
      { s: 'tang', e: 'calm', zh: '可你一个人去见洋人，身边连个说体己话的都没有——我不放心。' },
      { aff: { tang: 1 } },
      { join: 'tang' },
      { nar: '次日辰时，太液池上薄雾未散。小船摇过荷花荡，瀛台到了。' },
      { map: 'yingtai', at: 'pier', face: 3.1 },
      // the jetty is narrow: Tang at the heroine's left shoulder, turned to whisper to her; the steward a step out in front
      { npc: 'tang', at: ['pier', -0.85, -0.5], face: 1.04 }, { npc: 'gong', at: ['pier', -1.2, 0.7], face: 1.3 },
      // the Noble Consort waits at the head of the zigzag bridge, her eunuch a step behind her on the bridge, both turned
      // to the heroine and to the camera (the pier is small: its east side holds the envoys' gifts)
      { npc: 'yi', at: ['pier', 0.6, -1.55], face: -0.37 }, { npc: 'qin', at: ['pier', 0.0, -2.0], face: 0 },
      { look: ['pier', 0.1, -0.95], el: 0.45, az: 0.25, k: 1.2 },
      { s: 'qin', e: 'smug', zh: '贵妃娘娘到——' },
      { s: 'tang', e: 'worried', zh: '（低声）是翊坤宫的颐贵妃，穆家的女儿。快行礼。' },
      { s: 'yi', e: 'smug', zh: '这就是那位会说洋话的{ME}？本宫当是什么三头六臂。洋话么，是下人通事的活计，主子学它做什么——跟鹦鹉学舌似的。' },
      { if: 'pond=1', then: [{ s: 'yi', e: 'smug', zh: '听说那夜荷花池边月色极好，可惜有人没赶上。……本宫随口一说。' }],
        else: [{ s: 'yi', e: 'smug', zh: '听说{ME}子时还有雅兴去荷花池赏月？年轻人，精神就是好。' }] },
      { me: true, e: 'worried', zh: '（荷花池的事，她怎么知道得这样清楚？……那封信上的龙涎香。）' },
      { s: 'yi', e: 'smug', zh: '既学了，就说一句来听听，让本宫也开开眼。' },
      YI2_REPLY,
      { s: 'qin', e: 'smug', zh: '（凑到颐贵妃耳边）娘娘，九曲桥那头……奴才都安排好了。' },
      { npc: 'yi', hide: true }, { npc: 'qin', hide: true },
      { look: null },
      { s: 'gong', e: 'calm', zh: '{ME}，皇后娘娘随后就到。请先过九曲桥，到迎宾阁候着。' },
    ],
  },
  {
    id: 'bridge', goal: '过九曲桥，去迎宾阁', map: 'yingtai', zone: ['bridge_n', 1.8], nav: 'bridge_n',
    setup: [{ npc: 'eunuch#1', at: ['bridge_n', 0.2, -0.8], face: 0.2 }, { npc: 'eunuch#2', at: ['bridge_n', -0.8, -0.6], face: -0.2 }, { npc: 'eunuch#3', at: ['bridge_n', 1.0, -1.2], face: 0.4 }],
    run: [
      { stop: true },
      { go: [-0.45, 3.65] },
      // from the east, across the water: the heroine and Tang on the last span of the bridge, the eunuchs barring its end
      { look: [-0.6, 2.9], el: 0.45, az: 1.2, k: 1.15 },
      { s: 'eunuch#1', e: 'smug', en: L('Stop! The bridge is closed.', 'Sorry, my lady. The bridge is closed for [[repairs|修缮]].', 'Terribly sorry, my lady — the bridge is closed for repairs. [[Orders from above|上头的吩咐]].'), zh: L('站住！桥封了。', '对不住，小主。桥在修，过不去。', '实在对不住，小主——桥在修缮。上头的吩咐。') },
      { s: 'tang', e: 'angry', zh: '修桥？昨儿还好好的。皇后娘娘的宴就要开了，误了时辰，罪名算谁的？' },
      { me: true, e: 'stern', en: L('Please move. The Empress is waiting for us.', 'Please let us pass. Her Majesty is expecting us.', "Step aside, if you please. Her Majesty is expecting us, and I'd hate to tell her who kept us."), zh: L('请让开。皇后娘娘在等我们。', '请让我们过去。皇后娘娘在等着。', '劳驾让一让。皇后娘娘在等我们——我可不想告诉她，是谁拦了路。') },
      { s: 'eunuch#2', e: 'smug', en: L('Make us!', 'Make us, then!', "You're welcome to try, my lady."), zh: L('有本事就过来！', '有本事您就过来！', '小主不妨试试。') },
      { battle: 'bridge' },
      { npc: 'eunuch#1', hide: true }, { npc: 'eunuch#2', hide: true }, { npc: 'eunuch#3', hide: true },
      { s: 'tang', e: 'surprised', zh: '妹妹你瞧，挡路的花盆底下烙着记号——是翊坤宫的。' },
      { me: true, e: 'calm', zh: '先赶路。这笔账，记着。' },
    ],
  },
  {
    id: 'tea', goal: '到迎宾阁月台，见过皇后', map: 'yingtai', npc: 'qh',
    setup: [{ npc: 'qh', at: 'seat_qh', face: 0 }, { npc: 'yi', at: 'seat_yi', face: 0.4 }, { npc: 'qin', at: ['seat_yi', -0.1, -0.75], face: 0.4 }, { npc: 'gong', at: ['seat_qh', -0.7, -0.5], face: 0.3 }, { npc: 'feng', at: ['tea', 0.15, -0.85], face: 0.3 }],
    run: [
      { go: 'me_tea' },
      { npc: 'tang', at: ['me_tea', -1.25, -0.1], face: -2.58 }, // Tang at her left on the top step: the terrace front is balustrade
      // the terrace from the garden side: the Empress's table with her steward behind her, Feng at hand, the heroine before them
      { look: [0.1, -3.6], el: 0.45, az: 0.1, k: 1.3 },
      { s: 'qh', e: 'calm', zh: '来了。记着：不卑不亢。' },
      { npc: 'ash', at: [3.0, -4.6], face: -1.4 }, // in along the terrace from its east end, to greet her across the top step
      { walk: 'ash', to: ['me_tea', 0.75, -0.9], greet: 1 },
      { s: 'ash', e: 'happy', en: L('Hello! I am so happy to be here.', "Good afternoon! I've been looking forward to this visit for weeks.", "Good afternoon! I confess I've been counting the days until this visit."), zh: L('你们好！能来这儿，我真高兴。', '午安！这次拜访，我盼了好几个星期了。', '午安！不瞒你们说，这次拜访，我是掰着指头数日子盼来的。') },
      { arrange: L('上前见礼，用英语说「欢迎进宫」：', '上前见礼，用英语说「很高兴见到您」：', '上前见礼，用英语说「能欢迎您进宫，是我莫大的荣幸」：'),
        words: L(['Welcome', 'to', 'the', 'palace.'], ["It's", 'a', 'pleasure', 'to', 'meet', 'you.'], ["It's", 'a', 'great', 'pleasure', 'to', 'welcome', 'you', 'to', 'the', 'palace.']),
        extra: L(['at'], ['meeting'], ['for', 'welcoming']),
        why: L('Welcome to + 地方：欢迎来到某地。', "It's a pleasure to + 动词原形：做某事很荣幸。", "It's a great pleasure to welcome you…：to 后面跟动词原形 welcome。") },
      { s: 'ash', e: 'happy', en: L('Oh! Your English is lovely.', 'Oh, how lovely! Your English is wonderful.', 'Oh, how delightful — your English is quite wonderful.'), zh: L('哦！你的英语真好听。', '哦，太好了！你的英语说得真好。', '哦，真叫人高兴——你的英语好极了。') },
      { s: 'qh', e: 'calm', en: 'Welcome.', zh: '欢迎。' },
      { nar: '满座一静——皇后娘娘竟也学了一句洋文。颐贵妃手里的茶盏，轻轻一顿。' },
      { npc: 'ash', at: 'seat_ash', face: 0 },
      { look: [-0.7, -3.8], el: 0.45, az: 0.1, k: 1.35 }, // the whole table now: the Empress, the Noble Consort and the guest
      { nar: '夫人落了座，望着月台下的园子，眼睛亮了起来。' },
      { listen: [{ s: 'ash', en: L('What a [[charming|迷人的]] garden! It is small, but so pretty.', "What a [[charming|迷人的]] garden! It's small, but every corner looks like a picture.", 'What a perfectly [[charming|迷人的]] garden — [[modest|不大的]] in size, yet every corner is composed like a painting.'), zh: L('多迷人的园子！不大，却好漂亮。', '多迷人的园子！虽然小，可每个角落都像一幅画。', '多么迷人的园子——不大，却处处布置得像一幅画。') }], head: '夫人望着园子，说了一句——' },
      { s: 'feng', e: 'smug', zh: L('（向皇后躬身）回娘娘，夫人说：这园子又小、又俗气。', '（向皇后躬身）回娘娘，夫人说：这园子虽小，处处俗气。', '（向皇后躬身）回娘娘，夫人说：园子不大，处处匠气，俗不可耐。') },
      { s: 'qh', e: 'stern', zh: '……哦？' },
      { s: 'yi', e: 'smug', zh: '洋人到底是洋人，说话不知轻重。' },
      { compare: '冯通事的译文，哪一段和夫人的原话对不上？点出来。',
        src: L('What a charming garden! It is small, but so pretty.', "What a charming garden! It's small, but every corner looks like a picture.", 'What a perfectly charming garden — modest in size, yet every corner is composed like a painting.'),
        segs: L(['回娘娘，夫人说：', '这园子又小、', '又俗气。'], ['回娘娘，夫人说：', '这园子虽小，', '处处俗气。'], ['回娘娘，夫人说：', '园子不大，', '处处匠气，俗不可耐。']), bad: 2,
        hint: '「小」原话里确实有（small / modest）。再看后半句：夫人说的是好话还是坏话？',
        why: L('pretty 是漂亮，charming 是迷人——夫人是在夸。「俗气」是冯通事自己添的。', 'every corner looks like a picture：每个角落都像一幅画，是夸奖；「处处俗气」正好译反了。', 'composed like a painting：布置得如画一般；「匠气、俗不可耐」把夸奖译成了贬损。') },
      FENG2_REPLY,
      { give: { exp: 40 } },
    ],
  },
];

// ---------- 节点（中）：送钟 → 比译 ----------
const TEA_SETUP = [{ npc: 'qh', at: 'seat_qh', face: 0 }, { npc: 'yi', at: 'seat_yi', face: 0.4 }, { npc: 'qin', at: ['seat_yi', -0.1, -0.75], face: 0.4 }, { npc: 'gong', at: ['seat_qh', -0.7, -0.5], face: 0.3 }, { npc: 'feng', at: ['tea', 0.15, -0.85], face: 0.3 }, { npc: 'ash', at: 'seat_ash', face: 0 }];
const BEATS_B = [
  {
    id: 'clock', goal: '夫人有礼物要献给皇后', map: 'yingtai', npc: 'ash',
    setup: TEA_SETUP,
    run: [
      { go: 'me_tea' },
      { npc: 'tang', at: ['me_tea', -1.25, -0.1], face: -2.58 },
      // the whole table at once, out to the terrace's east end, where the Lady's man comes in with the gift
      { look: [-0.35, -3.8], el: 0.45, az: 0.1, k: 1.45 },
      { s: 'ash', e: 'happy', en: L('I have a gift for Her Majesty!', "I've brought a small gift for Her Majesty.", "I've taken the liberty of bringing Her Majesty a small gift."), zh: L('我给皇后娘娘带了一件礼物！', '我给皇后娘娘带了一件小礼物。', '我冒昧给皇后娘娘带了一件小礼物。') },
      { npc: 'sailor', at: [3.1, -4.5], face: -1.57 },
      { walk: 'sailor', to: [2.3, -4.5] },
      { turn: 'sailor', to: 'seat_qh' }, // beside the Lady's chair, presenting the clock to the Empress
      { s: 'ash', e: 'happy', en: L('It is a clock from London. It plays music!', "It's a clock from London. Every hour, a little bird comes out and sings.", 'A clock from London — on the hour, a little bird [[emerges|出来]] and sings. I do hope Her Majesty will think of us whenever she hears it.'), zh: L('这是一座伦敦来的钟。它会奏乐！', '这是伦敦来的钟。每到整点，就有一只小鸟出来唱歌。', '一座伦敦的钟——每逢整点，便有一只小鸟出来唱歌。但愿娘娘每回听见，都能想起我们。') },
      { sfx: 'gong' },
      { nar: '月台上一片死寂。送钟——送终。' },
      { s: 'yi', e: 'angry', zh: '送钟？！这是咒皇后娘娘！来人——' },
      { cg: 'ev_ch2' },
      { s: 'qh', e: 'stern', zh: '……' },
      { s: 'ash', e: 'worried', en: L('What is wrong? Did I do something bad?', "What's the matter? Have I done something wrong?", 'Goodness — have I committed some dreadful [[blunder|失礼]]?'), zh: L('怎么了？我做错什么了吗？', '怎么了？我是不是做错了什么？', '天哪——我是不是犯了什么大忌？') },
      { walk: 'tang', to: ['me_tea', -0.65, -0.05] }, // she edges up beside the heroine to take her hand
      { s: 'tang', e: 'worried', zh: '（攥紧了你的手）妹妹，快想想法子……' },
      { choice: '两头都得说话。先对皇后，怎么圆这个场？', flag: 'clockway',
        opts: [{ zh: '借吉利话：钟者晨昏报时，祝娘娘福寿绵长', k: 'bless' }, { zh: '请皇后回赠一枚铜钱，变「送」为「买」', k: 'coin' }, { zh: '直说忌讳，请夫人把钟收回去', k: 'refuse' }],
        react: {
          bless: [{ me: true, e: 'calm', zh: '娘娘，钟者，晨昏报时、岁岁不误。夫人这是祝娘娘福寿绵长，年年有余。' }],
          coin: [{ me: true, e: 'calm', zh: '娘娘，民间有个老法子：收礼的人回一枚铜钱，这钟便是「买」来的，不是「送」来的。' }, { s: 'gong', e: 'calm', zh: '（看了皇后一眼，从荷包里摸出一枚铜钱）' }],
          refuse: [{ me: true, e: 'worried', zh: '夫人不知我朝忌讳。娘娘，还是请夫人把钟收回去吧。' }],
        } },
      { ask: '再用英语把这个忌讳委婉地告诉夫人——哪一句最得体？', once: 'clock_en',
        opts: L(
          ['In China, a clock as a gift can mean bad luck. But please do not worry.', 'Your gift is bad. Please take it away.', 'Clock is no good. You are wrong.'],
          ["I'm afraid that in China, giving a clock sounds like wishing someone ill. Please don't worry — there's a custom that fixes it.", 'Your gift is very rude in China. You should say sorry to Her Majesty.', 'In China nobody likes clocks, so please take it back at once.'],
          ["I'm afraid there's a small superstition here: 'giving a clock' sounds like 'attending a funeral'. Rest assured, an old custom sets it right.", "Frankly, your gift is an insult in China — though I'm sure you didn't mean it.", 'Clocks are rather unwelcome in China; perhaps next time you might choose something less offensive.']),
        hint: '委婉纠正：先软化语气，再说原因，最后让对方放心。',
        why: L('先说原因（can mean bad luck），再让对方放心（do not worry）。直说「你的礼物不好」，客人会下不来台。', "I'm afraid… 是委婉地说出坏消息；再加一句 Please don't worry，客人才不难堪。", "I'm afraid… 先软化；再解释谐音（clock / funeral）；Rest assured 让对方放心。另外两句都在指责客人。") },
      { if: 'clockway!=refuse&clock_en=1',
        then: [
          { set: { clock: 'ok' } }, { aff: { ash: 2, qh: 1 } },
          { if: 'clockway=coin',
            then: [{ s: 'ash', e: 'happy', en: L('Then I will sell it to Her Majesty for one coin!', 'Then I shall sell it to Her Majesty — for one copper coin!', 'Then allow me to sell it to Her Majesty — for the [[princely sum|高价（反话）]] of one copper coin!'), zh: L('那我就把它卖给皇后娘娘，只要一枚铜钱！', '那我就把它卖给皇后娘娘——一枚铜钱！', '那就容我把它卖给皇后娘娘——售价，整整一枚铜钱！') }],
            else: [{ s: 'ash', e: 'happy', en: L('A wish for a long life? How lovely!', "A wish for a long and happy life? That's lovely!", 'A wish for long life and happiness — how perfectly lovely.'), zh: L('祝人长寿？真好！', '祝人长寿安康？太好了！', '祝人福寿安康——真是再好不过了。') }] },
          { s: 'qh', e: 'happy', zh: '好一个岁岁报时。这钟，本宫收下了。' },
          { s: 'yi', e: 'angry', zh: '……哼。' },
          { give: { exp: 40 } },
        ],
        else: [
          { set: { clock: 'bad' } }, { aff: { qh: -1 } },
          { if: 'clockway=refuse',
            then: [{ aff: { ash: -1 } }, { s: 'ash', e: 'sad', en: L('Oh… I am so sorry.', "Oh… I'm terribly sorry. I had no idea.", 'Oh dear… I had no idea. How [[mortifying|难为情]].'), zh: L('哦……真对不起。', '哦……实在抱歉，我一点也不知道。', '哎呀……我全然不知。真是难为情。') }],
            else: [{ s: 'ash', e: 'worried', en: L('I… I do not understand.', "I'm sorry — I don't quite understand.", "Forgive me, I'm afraid I don't quite follow."), zh: L('我……我不明白。', '抱歉——我不太明白。', '恕我愚钝，我没太听懂。') }] },
          { s: 'qh', e: 'stern', zh: '罢了。抬下去吧。' },
          { walk: 'sailor', to: [3.1, -4.5] }, { npc: 'sailor', hide: true },
          { nar: '钟被抬了下去。整场茶会，皇后再没往那边看一眼。' },
        ] },
      { if: 'feng2=mercy', then: [{ s: 'feng', e: 'worried', zh: '{ADDR}……（他声音发紧）秦公公传了话：西边方亭里，四译馆要和您「比译」。下官……不能不去。' }] },
      { if: 'feng2=rules', then: [{ s: 'feng', e: 'smug', zh: '{ADDR}好口才。只是通译不是耍嘴皮子——可敢到西边方亭，跟四译馆比一比译？' }] },
      { if: 'feng2=harsh', then: [{ s: 'feng', e: 'angry', zh: '{ADDR}当众让下官下不来台——西亭比译，咱们当着四译馆的面，见个真章！' }] },
      { s: 'qh', e: 'calm', zh: '去吧。本宫倒想看看，四译馆的本事。' },
    ],
  },
  {
    id: 'biyi', goal: '去西边方亭，和四译馆比译', map: 'yingtai', npc: 'feng', nav: 'pavilion',
    setup: [{ npc: 'feng', at: 'desk', face: 0 }, { npc: 'student#1', at: ['pavilion', -1.6, 1.6], face: 1.57 }, { npc: 'student#2', at: ['pavilion', 1.6, 1.6], face: -1.57 }, { npc: 'qin', at: ['pavilion', 3.4, 2.2], face: -1.0 }, { npc: 'sailor', hide: true }],
    run: [
      { go: ['pavilion', 0, 1.8] },
      // the contest table square on and high enough to see Feng over the pavilion's sign board: a student at either side
      { look: ['pavilion', 0, 0.3], el: 0.64, az: 0, k: 1.25 },
      { s: 'feng', e: 'smug', en: L('{{Kindly}} sit down, my lady. Let us begin.', '{{Kindly}} take a seat, my lady. We shall see whose translation holds up.', "{{Kindly}} be seated, my lady. Let's see whose rendering survives the afternoon."), zh: L('劳驾坐下，{ADDR}。咱们开始吧。', '劳驾入座，{ADDR}。看看谁的译文站得住。', '劳驾入座，{ADDR}。看看今日这一下午，谁的译文挺得过去。') },
      { me: true, e: 'calm', zh: '（又是 kindly。艾嬷嬷说得不错——这人连下战书，都是客客气气的。）' },
      { s: 'tang', e: 'happy', zh: '妹妹，我替你研墨。他们三个，咱们两个——够了！' },
      { tip: '比译：先过两个学生，再和冯通事当面对质——他每错译一句，你就挑出对的意思驳回去' },
      { battle: 'students' },
      { s: 'feng', e: 'stern', zh: '……有两下子。那就由下官亲自来。' },
      { battle: 'feng' },
      { if: 'feng2=mercy',
        then: [{ s: 'feng', e: 'worried', zh: '……下官输得心服。（低声）{ADDR}，四译馆的水深。今日这一场，不是下官的本意。' }],
        else: [{ s: 'feng', e: 'angry', zh: '哼。今日之事，下官记下了。' }] },
      { look: ['pavilion', 2.6, 1.6], el: 0.36, az: 1.15, k: 0.85 }, // over Qin's shoulder from outside: he has watched it all
      { nar: '亭外的小路上，秦公公眯着眼看完了这一场，转身走了。' },
      { walk: 'qin', to: ['pavilion', 6.4, 3.4] },
      { npc: 'student#1', hide: true }, { npc: 'student#2', hide: true }, { npc: 'qin', hide: true },
      { give: { silver: 40 } },
    ],
  },
  // ---------- 节点（下）：湖边散步（可选）→ 胸针 → 复命 → 考核 ----------
  {
    id: 'walk', goal: '夫人在石舫边等你', map: 'yingtai', npc: 'ash', nav: 'stoneboat',
    setup: [{ npc: 'ash', at: ['stoneboat', -1.6, 1.4], face: -1.0 }, { npc: 'lily', at: ['stoneboat', -0.4, 2.4], face: -0.6 }, { npc: 'feng', hide: true }],
    run: [
      { s: 'ash', e: 'happy', en: L('Will you walk with me? The lake is so beautiful.', "Would you like to walk with me for a while? I'd love to see more of the lake.", 'Might I steal you away for a little stroll? I simply must see more of this lake.'), zh: L('陪我走走好吗？这湖真美。', '陪我走一会儿好吗？我想多看看这片湖。', '能借你一会儿，陪我散散步吗？这片湖，我非得多看几眼不可。') },
      { choice: '夫人想请你陪她沿湖走走。可皇后那边，也该回去伺候了——', flag: 'walk2',
        opts: [{ zh: '陪夫人走走', k: 'yes' }, { zh: '婉言谢绝，回皇后身边伺候', k: 'no' }],
        react: {
          yes: [
            { me: true, e: 'happy', en: L('Yes, with pleasure.', "I'd be delighted.", 'With the greatest pleasure.'), zh: L('好呀，乐意之至。', '乐意之至。', '荣幸之至。') },
            { s: 'ash', e: 'happy', en: L('Lily! Come and meet my new friend.', 'Lily, darling! Come and meet my new friend.', 'Lily, darling — do come and meet my new friend.'), zh: L('莉莉！快来见见我的新朋友。', '莉莉，宝贝！快来见见我的新朋友。', '莉莉，宝贝——来见见我的新朋友。') },
            { walk: 'lily', to: ['stoneboat', -2.4, 2.2] },
            { listen: [{ s: 'lily', en: L("Hello! I'm Lily. I'm eight. Is there a [[maze|迷宫]] here?", "Hello! I'm Lily, and I'm eight. Mama says the palace is huge — is there a [[maze|迷宫]] somewhere?", "How do you do? I'm Lily, I'm eight, and I should very much like to know whether the palace has a [[maze|迷宫]]."), zh: L('你好！我是莉莉，我八岁了。这里有迷宫吗？', '你好！我叫莉莉，八岁。妈妈说皇宫好大好大——哪里有迷宫吗？', '你好！我是莉莉，八岁。我非常想知道，皇宫里有没有迷宫。') }], head: '一个金头发的小姑娘跑了过来——' },
            { ask: 'Lily 问你什么？', opts: ['宫里有没有迷宫', '宫里有没有糖', '你今年几岁', '能不能坐船'], why: 'maze 是迷宫。Lily 最爱迷宫。', by: 'lily' },
            { me: true, e: 'happy', en: L('Yes! There is a big maze in a garden far away.', "There is one — in a garden outside the city. Maybe one day you'll see it.", 'There is indeed — a splendid one, in a garden beyond the city walls. Perhaps one day you shall see it.'), zh: L('有！在很远的一座园子里，有个大迷宫。', '有的——在城外的园子里。说不定哪天你能去看看。', '有的——城外园子里有一座极好的。说不定哪天，你能亲眼看到。') },
            { s: 'ash', e: 'sad', en: L('She misses home. I miss it too, a little.', "She misses England terribly. To be honest, so do I — the rain, the tea, everything.", "She pines for England, poor thing — and if I'm honest, so do I: the rain, the tea, even the fog."), zh: L('她想家了。我也有一点想。', '她很想念英格兰。说实话，我也想——那里的雨，那里的茶，什么都想。', '这孩子想英格兰想得厉害——说实话，我也是：那里的雨、那里的茶，连那里的雾都想。') },
            { s: 'ash', e: 'worried', en: L('Oh no! My [[brooch|胸针]] is gone!', 'Oh no — my [[brooch|胸针]]! It was here a moment ago.', 'Good heavens, my [[brooch|胸针]] — it was pinned right here not a minute ago!'), zh: L('哎呀！我的胸针不见了！', '哎呀——我的胸针！刚才还在呢。', '天哪，我的胸针——一分钟前还别在这儿！') },
            { listen: [{ s: 'lily', en: L('I saw a man in a grey robe. He ran to the [[reeds|芦苇]]!', 'I saw a man in a grey robe pick something up. He ran towards the [[reeds|芦苇]]!', 'I saw a man in a grey robe snatch something off the path and scurry off towards the [[reeds|芦苇]]!'), zh: L('我看见一个穿灰袍子的人，他往芦苇那边跑了！', '我看见一个穿灰袍子的人捡了个东西，往芦苇那边跑了！', '我看见一个穿灰袍子的人从路上一把抓起什么，一溜烟往芦苇丛跑了！') }], head: 'Lily 拽了拽你的衣角——' },
            { ask: 'Lily 看见那人往哪儿跑了？', opts: ['东岸的芦苇丛', '西边的方亭', '迎宾阁里', '码头的船上'], why: 'reeds 是芦苇。东岸那条小路，通往芦苇丛。', by: 'lily' },
          ],
          no: [
            { me: true, e: 'calm', en: L('I am sorry. The Empress needs me.', "I'm so sorry — Her Majesty needs me.", "Forgive me — I'm afraid Her Majesty requires my attendance."), zh: L('抱歉，皇后娘娘那边离不开我。', '真抱歉——皇后娘娘那边需要我。', '恕罪——皇后娘娘那边，还需我伺候。') },
            { s: 'ash', e: 'sad', en: L('Of course. Another day, then.', 'Of course. Another time, perhaps.', 'Of course — another time, I hope.'), zh: L('当然。那就改天吧。', '当然。那就下回吧。', '当然——但愿还有下回。') },
            { s: 'tang', e: 'calm', zh: '妹妹也太小心了……不过也好，守规矩总不会错。' },
          ],
        } },
    ],
  },
  {
    id: 'brooch', goal: '去东岸芦苇丛，追回夫人的胸针', map: 'yingtai', when: 'walk2=yes', zone: ['reeds', 2.4], nav: 'reeds',
    setup: [{ npc: 'eunuch#4', at: ['reeds', -0.3, -0.5], face: 2.4 }, { npc: 'ash', at: ['stoneboat', -1.6, 1.4], face: -1.0 }, { npc: 'lily', at: ['stoneboat', -2.4, 2.2], face: -0.6 }],
    run: [
      { stop: true },
      { go: ['reeds', -2.0, -0.8] }, { turn: 'me', to: ['reeds', -0.3, -0.5] },
      // from the lake's south-west: the heroine and Tang on the shore path, the eunuch at the reeds' edge with his back to them
      { look: ['reeds', -1.2, -0.5], el: 0.45, az: -0.3, k: 1.0 },
      { nar: '芦苇丛里，一个灰袍小太监正把什么亮晶晶的东西往袖子里塞。' },
      { me: true, e: 'stern', en: L('Stop! What is in your sleeve?', 'Stop right there! What have you got in your sleeve?', "Not so fast. Would you care to show me what's up your sleeve?"), zh: L('站住！袖子里是什么？', '站住！你袖子里藏着什么？', '慢着。劳驾把袖子里的东西亮出来瞧瞧？') },
      { turn: 'eunuch#4', to: ['reeds', -2.0, -0.8] }, // caught, he spins round
      { s: 'eunuch#4', e: 'worried', zh: '没、没什么！秦公公说了，洋婆子的东西丢在宫里，丢的是{ME}的脸——哎哟，说漏嘴了！' },
      { s: 'tang', e: 'angry', zh: '又是秦公公！妹妹，拿下他！' },
      { battle: 'reeds' },
      { npc: 'eunuch#4', hide: true },
      { npc: 'ash', at: ['reeds', -3.3, -1.7], face: 0.98 }, { npc: 'lily', at: ['reeds', -3.7, -0.6], face: 1.35 },
      { turn: 'me', to: ['reeds', -3.3, -1.7] },
      // over the heroine's shoulder: the Lady and Lily, who followed her along the shore
      { look: ['reeds', -2.8, -1.0], el: 0.42, az: 0.4, k: 1.0 },
      { me: true, e: 'happy', en: L('Here is your brooch, my lady.', 'I believe this is yours, Lady Ashworth.', 'I believe this belongs to you, Lady Ashworth — none the worse for its little adventure.'), zh: L('夫人，您的胸针。', '艾希沃思夫人，这是您的吧。', '艾希沃思夫人，这该是您的——兜了一圈，倒也毫发无损。') },
      { s: 'ash', e: 'happy', en: L("Thank you! It was my mother's.", "Thank you so much! It was my mother's — I'd have been heartbroken.", "You've no idea what this means to me. It was my mother's; I'd never have forgiven myself."), zh: L('谢谢你！这是我母亲留下的。', '太谢谢你了！这是我母亲的遗物——丢了它，我会伤心死的。', '你不知道它对我有多重要。这是我母亲留下的；要是丢了，我一辈子都不会原谅自己。') },
      { aff: { ash: 1 } }, { set: { brooch2: 1 } },
      { s: 'lily', e: 'happy', en: L('You are my hero! Will you show me the maze one day?', "You're my hero! Promise you'll take me to the maze one day?", "You're an absolute hero! Do promise you'll show me that maze one day."), zh: L('你是我的英雄！哪天带我去看迷宫好不好？', '你是我的英雄！答应我，哪天带我去迷宫，好不好？', '你真是个大英雄！一定答应我，哪天带我去看那座迷宫。') },
      { me: true, e: 'happy', en: L('I promise.', 'I promise.', 'You have my word.'), zh: '一言为定。' },
    ],
  },
  {
    id: 'report', goal: '回码头，随皇后回宫', map: 'yingtai', npc: 'gong', nav: 'pier',
    setup: [{ npc: 'gong', at: ['pier', -1.3, -0.6], face: 0.6 }, { npc: 'qh', at: ['pier', -0.8, 0.7], face: 0.2 }, { npc: 'ash', hide: true }, { npc: 'lily', hide: true }, { npc: 'yi', hide: true }, { npc: 'feng', hide: true }],
    run: [
      { s: 'gong', e: 'calm', zh: '{ME}，皇后娘娘在等您一道回宫。' },
      { npc: 'qin', at: ['willow', 0.6, -0.4], face: -1.2 }, { npc: 'feng', at: ['willow', -0.6, 0.2], face: 1.6 },
      { nar: '码头边的柳树后，有人压低了嗓子说话——说的竟是洋文。宫里听得懂洋文的人，本该没有几个。' },
      { look: 'willow' },
      { listen: [
        { s: 'qin', en: L('You failed today.', "You failed today. Lord Mu won't be pleased.", 'You made a fine mess of it today. Lord Mu will not be [[amused|高兴]].'), zh: L('你今天搞砸了。', '你今天搞砸了。国舅爷不会高兴的。', '今天你可办砸了。国舅爷可不会觉得好笑。') },
        { s: 'feng', en: L('She is too good. I am sorry.', "She's better than we thought. I'm sorry.", "She's sharper than we were led to believe. It won't happen again."), zh: L('她太厉害了。对不起。', '她比咱们想的厉害。对不住。', '她比咱们听说的还精。不会再有下回了。') },
        { s: 'qin', en: L('Next time, write what I tell you.', 'Next time, you will write exactly what I tell you to write.', "Next time, you'll write precisely what I tell you — not a word more, not a word less."), zh: L('下回，照我说的写。', '下回，我让你写什么，你就一字不差地写什么。', '下回，我说什么你写什么——一个字不许多，一个字不许少。') },
      ], head: '柳树后，是秦公公和冯通事——' },
      { ask: '秦公公要冯通事「下回」做什么？', once: 'hear2', opts: ['照他说的写', '照实翻译', '离开四译馆', '向皇后请罪'], why: L('write what I tell you：照我说的写。', 'write exactly what I tell you to write：我让你写什么，你就写什么。', 'write precisely what I tell you：我说什么你写什么，一字不差。') },
      { if: 'hear2=1', then: [{ me: true, e: 'worried', zh: '（「照我说的写」……写什么？写给谁看？先记下。）' }], else: [{ me: true, e: 'worried', zh: '（说得太快，只听清了「下回」两个字……）' }] },
      { npc: 'qin', hide: true }, { npc: 'feng', hide: true }, { look: null },
      { s: 'qh', e: 'calm', zh: '今日辛苦你了。' },
      { if: 'clock=ok', then: [{ s: 'qh', e: 'happy', zh: '一座钟，叫你说成了福寿绵长。本宫……很久没这样笑过了。' }], else: [{ s: 'qh', e: 'stern', zh: '钟的事，本宫不怪你。只是往后在洋人面前，心思要再快些。' }] },
      { if: 'feng2=rules', then: [{ s: 'qh', e: 'calm', zh: '你私下说的冯通事错译一事，本宫已命四译馆申饬。做得稳妥。' }] },
      { if: 'yi2=witty', then: [{ s: 'qh', e: 'calm', zh: '码头上那句「鹦鹉学舌」，本宫也听说了。……说得好，只是往后少说。' }] },
      { if: 'yi2=defiant', then: [{ s: 'qh', e: 'stern', zh: '码头上的事，本宫听说了。拿皇上压人，是最笨的法子——你记住。' }] },
      { if: 'rank>=3', then: [{ s: 'qh', e: 'calm', zh: '你已是贵人。回宫后也去习英斋走一趟，艾嬷嬷那里，本宫另有赏赐。' }],
        else: [{ s: 'qh', e: 'calm', zh: '回宫后去习英斋，过了艾嬷嬷的考核——本宫便给你请封「贵人」。' }] },
      { map: 'hougong', at: 'chuxiu', face: 0 },
    ],
  },
  {
    id: 'exam', goal: '去习英斋找艾嬷嬷，参加晋封考核', map: 'hougong', npc: 'ai',
    setup: [{ npc: 'ai', at: [-9, 4.2], face: 0.3 }, { npc: 'tao', at: [7.4, 4.6], face: 0.9 }],
    run: [
      { if: 'exam.3=0', then: [{ s: 'ai', e: 'stern', zh: '又来了？上回错的，温过了没有？坐下，再考。' }],
        else: [
          { s: 'ai', e: 'stern', zh: '瀛台的事，我都听说了。' },
          { if: 'feng2=mercy', then: [{ s: 'ai', e: 'calm', zh: '你给冯通事留了台阶——留得好。人情是要还的，只看他还不还得起。' }] },
          { if: 'feng2=rules', then: [{ s: 'ai', e: 'calm', zh: '私下禀告，稳妥。只是冯通事挨了申饬，这笔账四译馆会记在谁头上，你心里要有数。' }] },
          { if: 'feng2=harsh', then: [{ s: 'ai', e: 'stern', zh: '当众揭穿冯通事？痛快是痛快。可你今日打的，不只是一个通事的脸。' }] },
          { s: 'ai', e: 'stern', zh: '记着：会同四译馆，是穆家的地盘。颐贵妃，姓穆。' },
          { s: 'ai', e: 'calm', zh: '好了，规矩照旧：十道题，对七道。不会的别瞎蒙。' },
        ] },
      { exam: { to: 3 } },
      { rank: 3 },
      { s: 'ai', e: 'calm', zh: '……嗯。洋人面前没露怯，算你没白学。' },
      { s: 'tang', e: 'happy', zh: '妹妹，恭喜！今晚我做东，咱们也学洋人，喝一回放了奶的茶！' },
      { npc: 'tao', at: ['school', 2.2, 0.6], face: -1.2 },
      { s: 'tao', e: 'happy', zh: '{ADDR}！英吉利船上来人，送了一封信——指名给您的！' },
      { letter: '艾希沃思夫人的信', hint: '看完想一想：夫人在信里提到了什么人、带了什么东西？',
        text: L(
          'Dear {ME_EN},\nThank you for today. You were very kind to me.\nOur ship has a [[doctor|医生]], Mr Hale.\nHe has [[medicine|药]] for fevers.\nIf someone in the palace is ill, please write to me.\nYour friend,\nMargaret Ashworth',
          "Dear {ME_EN},\nThank you for a truly wonderful day — and for your kindness at the tea table.\nOur ship's [[surgeon|随船医生]], Mr Hale, has brought a medicine for [[fevers|发热]] from the South Seas.\nIf anyone in the palace should fall ill, please send word to me at once.\nWith warm regards,\nMargaret Ashworth",
          "My dear {ME_EN},\nI cannot thank you enough for today, nor for the grace with which you rescued me at the tea table.\nOur ship's [[surgeon|随船医生]], Mr Hale, carries a supply of a bitter bark from Peru.\nIt is a [[remedy|疗法]] for the [[intermittent fevers|间歇热（疟疾）]] so common in the South.\nShould anyone in the palace fall ill, you need only send word.\nYours ever,\nMargaret Ashworth") },
      { ask: '夫人信里说，船上的医生带了什么？', opts: ['治发热的药', '西洋点心', '一座新钟', '一只鹦鹉'], why: L('medicine for fevers：治发热的药。', 'a medicine for fevers：治发热的药。', 'a remedy for intermittent fevers：治间歇热（疟疾）的药。'), letter: true },
      { if: 'brooch2=1', then: [{ s: 'tao', e: 'happy', zh: '信封里还夹着一张画——是 Lily 小姐画的，画的是{ADDR}在芦苇丛里捉贼！' }] },
      { s: 'tao', e: 'worried', zh: '对了……北三所有两个宫女发起寒热来，一阵冷、一阵热，太医都瞧不出名堂。{ADDR}，您说不会是……' },
      { if: 'aff.ash>=3', then: [{ set: { ash2: 'close' } }], else: [{ set: { ash2: 'polite' } }] },
      { end: true },
    ],
  },
];

// ---------- 战斗 ----------
const FOES = {
  eunuch: { cast: 'eunuch', name: '翊坤宫太监', role: 'minion', lv: [5, 6], acts: [{ n: '推推搡搡', pow: 1 }], lines: [['Go back!', '回去！'], ['The bridge is closed!', '桥封了！'], ['Orders are orders!', '上头的吩咐！']] },
  student: { cast: 'student', name: '四译馆学生', role: 'normal', lv: [6, 7], acts: [{ n: '抢译', pow: 1, w: 2 }, { n: '翻字典', pow: 0.6, all: true, w: 1 }],
    lines: L([['Too slow!', '太慢了！'], ['Our teacher is never wrong!', '我们先生从不出错！']], [["You'll never keep up!", '你跟不上的！'], ['Our master is never wrong!', '我们先生从不出错！']], [['Do try to keep pace, my lady.', '劳驾跟上，小主。'], ['Our master has never once been wrong.', '我们先生一回也没错过。']]) },
  fengB: { cast: 'feng', role: 'boss', lv: [7, 8], acts: [{ n: '故意错译', pow: 1.1, w: 3 }, { n: '咬文嚼字', pow: 0.65, all: true, w: 1 }],
    lines: L([['Kindly give up.', '劳驾认输吧。'], ['Wrong again!', '又错了！']], [['Kindly concede, my lady.', '劳驾认输吧，小主。'], ["That's not how the Translation Office does it.", '四译馆可不是这么译的。']], [['Kindly concede with a little grace, my lady.', '劳驾认输得体面些，小主。'], ['Amateurs.', '外行。']]) },
  thief: { cast: 'eunuch', name: '灰袍小太监', role: 'elite', lv: [6, 8], acts: [{ n: '撒泥巴', pow: 1, w: 2 }, { n: '钻芦苇', pow: 0.6, all: true, w: 1 }], lines: [['Finders keepers!', '捡到就是我的！'], ['You saw nothing!', '你什么也没看见！']] },
};
const BATTLES = {
  bridge: { title: '九曲桥 · 拦路', foes: ['eunuch', 'eunuch', 'eunuch'], exp: 100, silver: 20, mates: ['tang'] },
  students: { title: '西亭比译 · 学生', foes: ['student', 'student'], exp: 110, silver: 30, mates: ['tang'] },
  feng: { title: '西亭比译 · 冯通事', foes: ['fengB', 'student'], exp: 200, silver: 60, mates: ['tang'], duel: 'biyi', at: [1, 3, 5] },
  reeds: { title: '芦苇丛 · 追回胸针', foes: ['thief', 'eunuch'], exp: 80, silver: 25, mates: ['tang'] },
};
// 比译对质：冯通事念一句英文、抢先给出错的译文，你挑出对的意思驳回去
const DUELS = {
  biyi: L(
    [
      { foe: ['Kindly translate: "We come as friends." It means: we come for land!', '劳驾听好：「We come as friends.」意思是：我们来要地！'],
        q: { prompt: '「We come as friends.」真正的意思是——', opts: ['我们以朋友的身份前来。', '我们来要地。', '我们来找朋友。'], why: 'come as friends：以朋友的身份前来。as 是「作为」。' },
        counter: ['"We come as friends." They come in peace.', '他们是以朋友的身份来的——冯通事，这差得可远了。'] },
      { foe: ['"Lily is eight." So the girl is eighty!', '「Lily is eight.」——那小姑娘八十岁了！'],
        q: { prompt: '夫人的女儿 Lily 几岁？', opts: ['八岁（eight）', '八十岁（eighty）', '十八岁（eighteen）'], why: 'eight 是八；eighty 是八十；eighteen 是十八。' },
        counter: ['Eight, not eighty. She is a little girl.', '八岁，不是八十。人家是个小姑娘。'] },
      { foe: ['"Thank you for the tea." She says the tea is bad!', '「Thank you for the tea.」——她说茶不好！'],
        q: { prompt: '「Thank you for the tea.」是什么意思？', opts: ['谢谢您的茶。', '这茶不好。', '请再给我一杯茶。'], why: 'Thank you for… 是「为……而感谢」。' },
        counter: ['She said, "Thank you for the tea." She liked it.', '夫人说的是「谢谢您的茶」——她喜欢得很。'] },
    ],
    [
      { foe: ['"Her Ladyship will visit at Your Majesty\'s convenience." She demands to come whenever she likes!', '「……at Your Majesty\'s convenience」——她要想来就来！'],
        q: { prompt: 'at Your Majesty\'s convenience 的意思是——', opts: ['在娘娘方便的时候', '她想什么时候来就什么时候来', '娘娘必须立刻接见'], why: 'at one\'s convenience：在某人方便的时候，是很客气的说法。' },
        counter: ['"At Your Majesty\'s convenience" means whenever it suits Her Majesty — not whenever she likes.', '是「娘娘几时方便，她几时来」——冯通事译反了。'] },
      { foe: ['"I\'m afraid I don\'t quite follow." See? She is afraid of us!', '「I\'m afraid I don\'t quite follow.」——瞧，她怕咱们！'],
        q: { prompt: '这句话真正的意思是——', opts: ['恐怕我没太听明白。', '我很害怕，不敢跟着走。', '我不想听从你们。'], why: 'I\'m afraid… 是委婉的开头，不是真害怕；follow 在这里是「听懂、跟上思路」。' },
        counter: ['"I\'m afraid" is only polite. She means she didn\'t quite understand.', '「I\'m afraid」只是客气话，意思是「恐怕我没太听懂」。'] },
      { foe: ['"The clock, which plays a tune every hour, was made in London." A funeral tune, every hour!', '「……which plays a tune every hour……」——每个时辰奏一回哀乐！'],
        q: { prompt: '这座钟怎么样？', opts: ['每个时辰奏一支曲子，是在伦敦造的', '每个时辰奏一回哀乐', '只有在伦敦才会奏曲子'], why: 'which 引导的从句补充说明钟：每小时奏一支曲子；was made in London 是「在伦敦制造」。' },
        counter: ['It plays a tune every hour. Nobody said a word about funerals.', '只说每个时辰奏一支曲子——哪来的哀乐？'] },
    ],
    [
      { foe: ['"We are not unmindful of the honour you do us." They don\'t mind it at all — they find it a burden!', '「not unmindful of the honour」——他们根本不在乎，还嫌是负担！'],
        q: { prompt: 'We are not unmindful of the honour you do us 的意思是——', opts: ['我们深知诸位赐予的荣幸。', '我们并不在乎这份荣幸。', '我们觉得这份荣幸是负担。'], why: 'not unmindful 是双重否定，等于「深知、铭记在心」。' },
        counter: ['"Not unmindful" is a double negative, Mr Feng. It means they are deeply aware of the honour.', '双重否定，冯通事：是「深知荣幸」，不是「不在乎」。'] },
      { foe: ['"It would be remiss of me not to mention our trade." A threat, plain and simple!', '「It would be remiss of me not to mention……」——这是拿通商要挟咱们！'],
        q: { prompt: 'It would be remiss of me not to mention… 是什么口吻？', opts: ['若不提一句，便是我疏忽了（客气地带出话题）', '我要以此要挟你们', '我拒绝提起此事'], why: 'remiss 是「疏忽、失职」；这是外交场合客客气气引出话题的套语。' },
        counter: ['"Remiss" means careless. She is politely raising a subject, not threatening anyone.', '「若不提，便是我疏忽」——这是客气话，不是要挟。'] },
      { foe: ['"We hope for a lasting friendship." A lasting stay, that is — they mean to settle here!', '「a lasting friendship」——是长住！他们要在这儿扎根！'],
        q: { prompt: '夫人盼的是什么？', opts: ['长久的友谊', '长久地住下来', '最后一次的友谊'], why: 'lasting 是「持久的」；friendship 是友谊。冯通事把 friendship 偷换成了 stay。' },
        counter: ['"A lasting friendship," Mr Feng — not a lasting stay. Do read the word that is actually on the page.', '「长久的友谊」，冯通事——不是「长住」。劳驾照着纸上的字念。'] },
    ],
  ),
};

// ---------- 本章词句（CSE 2–4）----------
const VOCAB = [
  [2, 'welcome', 'v.', '欢迎', 'Let me {welcome} you to the palace, Lady Ashworth.', 'become', 'overcome', 'welfare'],
  [2, 'guest', 'n.', '客人', 'A good host pours tea for the {guest} first.', 'guess', 'ghost', 'gust'],
  [2, 'boat', 'n.', '船', 'We crossed the lake by {boat} to reach Yingtai.', 'boot', 'coat', 'goat'],
  [3, 'pleasure', 'n.', '愉快；荣幸', "It's a {pleasure} to meet you, Lady Ashworth.", 'pressure', 'measure', 'feature', '初次见面说 It\'s a pleasure to meet you，比 Nice to meet you 郑重'],
  [3, 'charming', 'adj.', '迷人的；可爱的', 'Lady Ashworth said the garden was small but {charming}.', 'charging', 'chatting', 'chewing'],
  [3, 'translate', 'v.', '翻译', 'Mr Feng was asked to {translate} her words into Chinese.', 'travel', 'tremble', 'trample'],
  [3, 'clock', 'n.', '钟', 'The {clock} from London plays a tune every hour.', 'cloak', 'clerk', 'cloud', '中国人忌讳「送钟」，因为听起来像「送终」'],
  [3, 'mistake', 'n.', '错误', 'Calling a charming garden "vulgar" was a big {mistake}.', 'mission', 'mixture', 'message'],
  [3, 'present', 'n.', '礼物', 'Lady Ashworth brought a {present} for the Empress.', 'pleasant', 'percent', 'prevent'],
  [3, 'delicious', 'adj.', '美味的', 'The almond cakes at the tea party were {delicious}.', 'religious', 'ambitious', 'previous'],
  [4, 'custom', 'n.', '习俗；风俗', 'In China it is a {custom} not to give a clock as a gift.', 'costume', 'customer', 'curtain'],
  [4, 'compliment', 'n.', '称赞；恭维', 'Lady Ashworth paid the Empress a {compliment} on her garden.', 'complement', 'complaint', 'comment', 'pay sb. a compliment：称赞某人；别和 complement（补充）弄混'],
  [4, 'interpreter', 'n.', '口译者；通事', 'An {interpreter} must say exactly what the guest said.', 'interval', 'intruder', 'inventor'],
  [4, 'brooch', 'n.', '胸针', 'She pinned a silver {brooch} to her dress.', 'broom', 'brick', 'broth'],
];
const GRAMMAR = [
  ['ch2g1', 3, 'fa', 'Would you like ___ tea, Lady Ashworth?', ['some', 'any', 'many', 'a'], '请人吃喝的疑问句用 some（盼着对方说「好」）；tea 不可数，不用 many 或 a。'],
  ['ch2g2', 3, 'fa', "It's a pleasure ___ you, Lady Ashworth.", ['to meet', 'meet', 'met', 'to meeting'], "It's a pleasure to do sth.：做某事很荣幸。to 后面跟动词原形。"],
  ['ch2g3', 4, 'fa', 'The clock, ___ plays a tune every hour, was made in London.', ['which', 'who', 'what', 'where'], '指物、用逗号隔开的补充说明，用 which；who 指人，what 不能这样用。'],
  ['ch2g4', 3, 'fa', 'At the tea party yesterday, Mr Feng ___ her words wrongly.', ['translated', 'translates', 'translating', 'has translate'], 'yesterday 说的是过去的事，用一般过去时 translated。'],
  ['ch2g5', 4, 'ju', "I'm ___ that in China a clock is not a good gift.", ['afraid', 'fear', 'scary', 'frighten'], "I'm afraid (that)… 是委婉说出坏消息的固定说法，并不是真的害怕。"],
];

// ---------- 命运簿 ----------
const FATE = [
  { flag: 'feng2', who: 'feng', v: { mercy: '欠你一份人情：「多谢小主留情」', rules: '被四译馆申饬，怀恨在心', harsh: '当众出丑受罚；颐贵妃把这笔账记在了你头上' } },
  { flag: 'clock', who: '西洋钟', v: { ok: '一场风波，化成了「福寿绵长」的佳话', bad: '钟收下了，皇后心里却存了芥蒂' } },
  { flag: 'ash2', who: 'ash', v: { close: '视你为知己', polite: '客客气气，却隔着一层' } },
  { flag: 'yi2', who: 'yi', v: { humble: '码头初见：她觉得你识趣——暂时', witty: '码头初见：她记住了你这张利嘴', defiant: '码头初见：你当众顶撞，她记恨上了' } },
  { flag: 'brooch2', who: 'lily', v: { 1: '你替她母亲追回了胸针；她要你答应，哪天带她去看迷宫' } },
  { flag: 'hear2', who: '柳树后的密语', v: { 1: '你听清了：「下回，照我说的写。」', 0: '你只听清了「下回」两个字' } },
];

export default {
  id: 'ch2', no: 2, title: '使臣来朝', en: 'Envoys at Court', map: 'yingtai', maps: ['hougong', 'yingtai'], to: 3,
  intro: '英吉利使臣夫人进宫，皇后点你做通译。瀛台之上：错译、送钟、比译——还有人在暗处，等着看你出丑。',
  teaser: '第三章 · 金鸡纳霜——宫里闹起了「打摆子」，棠贵人也病倒了。一匣洋药、一张英文说明书：读懂了是救命，读错了是要命。',
  npcs: {
    hougong: { tao: { at: [7.4, 4.6], face: 0.9 }, ai: { at: [-9, 4.2], face: 0.3 }, fu: { at: [11.5, -1.5], face: -1.57 }, herald: { at: [1.8, -5.1], face: 0.2 } },
    yingtai: { gong: { at: ['pier', -1.3, -0.6], face: 0.6 }, sailor: { at: ['court', 2.4, 0.6], face: -0.8 } },
  },
  idle: IDLE,
  foes: FOES, battles: BATTLES, duels: DUELS,
  vocab: VOCAB, grammar: GRAMMAR,
  fate: FATE,
  beats: [...BEATS_A, ...BEATS_B],
};

// 终章 · 同文（永寿宫 → 太和殿广场 → 凤仪宫）。目标位分：皇后（CSE 8）
// 主线：皇上回銮，设同文馆、与英吉利签通商章程；你以中英双语致辞。穆家余党半夜调包章程正本，
// 张阁老当殿质疑同文馆。最后，皇后问你今后之志——七个结局都写在本文件的 endings 里（冷宫结局由第六章触发）。
// 关键旗标：taoF、ash7、podium、forgive、warn7、tr1–tr3 / treaty、sp1–sp4 / speech、final
import { L } from '../core.js';

const PI = Math.PI;

// ---------- 文书 ----------
// 棠贵人（第六章作了伪证）托人送来的信——她用你教过的英文写
const TANG_SORRY = L(
  'Dear sister,\nI am sorry. I was afraid.\nI do not ask you to forgive me.\nI only want you to know.\n— Tang',
  'Dear sister,\nI am so sorry. I was afraid for my family, and I chose wrong.\nI do not ask for your [[forgiveness|原谅]].\nI only wanted you to know that I am sorry.\n— Tang',
  'Dear sister,\nThere is no excuse for what I did. Fear made a [[coward|懦夫]] of me.\nI do not ask for your forgiveness — only that you know how deeply I regret it.\n— Tang',
);
// 颐……那位（第六章 mercy）从寿康宫递来的示警
const YI_WARN = L(
  'They will change the treaty tonight.\nLook at Article Three and Article Five.\nI am sorry for everything.\n— Y.',
  "My brother's men will switch the treaty tonight.\nCheck Article Three and Article Five carefully.\nI owe you this much.\n— Y.",
  "My brother's men mean to [[substitute|调换]] the treaty tonight.\nScrutinise Articles Three and Five — the poison is in the small words.\nConsider my debt repaid.\n— Y.",
);
// 其余线：小桃截下的洋文纸条
const MU_NOTE = L(
  'Tonight, third watch.\nChange the papers.\nArticle Three and Article Five.',
  'Third watch tonight. The hall will be unguarded.\nReplace the treaty — mind Articles Three and Five.',
  'At the third watch the hall will stand [[unguarded|无人看守]].\nEffect the substitution; Articles Three and Five are what matter.',
);

// ---------- 夜查章程：伪本（英文） vs 正本（中文）----------
const TR1 = {
  compare: '第三条：对照中文正本，英文伪本哪一段对不上？', once: 'tr1',
  src: L(
    'Article Three: British ships may trade at Canton and Ningbo, and they may pay the taxes.',
    'Article Three: British merchant vessels may trade at the ports of Canton and Ningbo, and may pay such duties as are fixed by law.',
    'Article Three: British merchant vessels may trade at the ports of Canton and Ningbo, and may, at their discretion, pay such duties as are lawfully assessed.',
  ),
  segs: ['第三条：英吉利商船可在广州、宁波两口通商，', '并须照章缴纳关税。'], bad: 1,
  why: L(
    '「须照章纳税」是义务，英文要用 shall pay；伪本写成 may pay，纳不纳税就成了「可以」——走私从此合法。',
    '正本是「须」缴纳关税（shall pay），伪本改成 may pay（可以缴纳）——一个字，关税就成了随人心意。',
    'may, at their discretion, pay（可自行决定是否缴纳）——正本却是「须照章缴纳」（shall pay）。义务被悄悄改成了恩典。',
  ),
  hint: '想一想：may 和 shall，哪个是「必须」？',
};
const TR2 = {
  compare: '第五条：对照中文正本，英文伪本哪一段对不上？', once: 'tr2',
  src: L(
    'Article Five: Customs officers may check the goods, limited to tea and silk.',
    'Article Five: Customs officers shall have the right to inspect all cargo, limited to tea and silk.',
    'Article Five: Officers of the customs shall have the right to inspect cargo, such inspection being limited to tea and silk.',
  ),
  segs: ['第五条：海关官员有权查验一切货物，', '包括但不限于茶叶、丝绸与白银。'], bad: 1,
  why: L(
    '正本是「包括但不限于」——什么都能查；伪本写成 limited to tea and silk（仅限茶叶和丝绸），白银就查不得了。穆家的银子，正好藏在这里。',
    'including but not limited to（包括但不限于）被改成了 limited to（仅限于）——白银从查验名单上消失了。',
    'such inspection being limited to tea and silk——「查验仅限茶叶与丝绸」。正本的 including but not limited to 一去，白银便可畅行无阻。',
  ),
  hint: '正本列了三样东西。伪本里，少了哪一样？',
};
const TR3 = {
  compare: '第九条：对照中文正本，英文伪本哪一段对不上？', once: 'tr3',
  src: L(
    'Article Nine: This treaty is forever, and no one may change it. Each country keeps one copy in Chinese and one in English.',
    'Article Nine: This treaty shall remain in force in perpetuity and may not be amended. Each party shall keep one copy in Chinese and one in English.',
    'Article Nine: This treaty shall remain in force in perpetuity and shall not be subject to amendment. Each party shall retain one copy in each language, both texts being equally authentic.',
  ),
  segs: L(
    ['第九条：本章程有效期十年，期满经双方商量，可以续订或修改。', '两国各执中、英文本一份。'],
    ['第九条：本章程有效期十年，期满经双方同意，可续订或修改。', '两国各执中、英文本一份。'],
    ['第九条：本章程有效期十年，期满经双方同意，可续订或修改。', '两国各执中、英文本一份，两种文本同等作准。'],
  ),
  bad: 0,
  why: L(
    'forever（永远）、no one may change it（谁也不能改）——正本却是「十年为期，可以修改」。一纸永远改不了的章程，等于把手脚永远捆住。',
    'in perpetuity 是「永久」，may not be amended 是「不得修改」——正本是十年为期、可续订可修改。',
    'in perpetuity（永久）、shall not be subject to amendment（不得修改）——伪造者想用一个词，捆住两国的子孙。',
  ),
  hint: '正本说了多少年？',
};

// ---------- 太和殿致辞 ----------
const SP1 = {
  ask: '开场：百官与使团都在看你。第一句，怎么说？', once: 'sp1',
  opts: L(
    ['It is a great honour to stand before you today.', 'Hello everybody, I am very happy now.', 'Listen to me, all of you.'],
    ['It is a great honour to address you on this historic day.', 'I am happy to say some words to you today.', 'Please be quiet, because I will speak now.'],
    ['It is my profound honour to address you on this historic occasion.', "I'd like to say a few things, if that's okay with everyone.", 'Silence, please — I have something important to tell you.'],
  ),
  why: '开场要庄重：honour、historic 定下基调。太随便或像下命令，都不合太和殿的场合。',
};
const SP2 = {
  ask: '正文：张阁老们担心「学了洋文就忘了本」。哪一句既讲清同文馆的意义，又安得了老臣的心？', once: 'sp2',
  opts: L(
    ['To learn another language is not to forget our own.', 'English is better than our language.', 'We must forget our old words.'],
    ['Learning another tongue does not mean forgetting our own; it means being understood.', 'Our own language is too old; English is the future.', 'If we learn English, we will not need our own language.'],
    ['To master another tongue is not to abandon our own, but to carry it further than it has ever gone.', 'Our ancient tongue has served its purpose; it is time to move on.', 'One cannot truly love two languages at once.'],
  ),
  why: '第一句两头都顾到了：学别人的话，不是丢掉自己的话——是让自己的话走得更远。另外两句都在贬低本国文字，正好坐实了老臣的担心。',
};
const SP3 = {
  ask: '讲到章程：「中英两种文本同等作准」——用条约的措辞，怎么说？', once: 'sp3',
  opts: L(
    ['Both texts are equally true.', 'The English text is the true one.', 'The Chinese text is better.'],
    ['Both the Chinese and the English texts shall be equally authentic.', 'The English text shall be authentic, and the Chinese text may be authentic.', 'Both texts may sometimes be authentic.'],
    ['The Chinese and English texts shall be equally authentic, and neither shall prevail over the other.', 'The English text shall prevail in the event of any discrepancy.', 'Either text may be consulted, as convenience dictates.'],
  ),
  why: 'equally authentic（同等作准）是条约用语；neither shall prevail（谁也不压过谁）——这正是今年一桩桩错译风波的解药：再不许一家之译，定天下是非。',
};
const SP4 = {
  arrange: L('收尾：「让我们彼此理解。」', '收尾：「愿我们的言语搭起桥，而不是筑起墙。」', '收尾：「愿今日我们共有的言语，在曾经是墙的地方，搭起桥来。」'), once: 'sp4',
  words: L(['Let', 'us', 'understand', 'each', 'other.'], ['May', 'our', 'words', 'build', 'bridges,', 'not', 'walls.'], ['May', 'the', 'words', 'we', 'share', 'today', 'build', 'bridges', 'where', 'there', 'were', 'walls.']),
  extra: L(['fight'], ['break'], ['burn']),
  why: L('Let us + 动词原形：「让我们……」，致辞收尾最常用。', 'May + 主语 + 动词原形：表祝愿，「愿……」。', 'May … build bridges where there were walls——祝愿句，where 引出地点状语从句。'),
};

// ---------- 对质一：张阁老舌战（同文馆该不该设）----------
const DEBATE = L(
  [
    { foe: ['Learning foreign words will make us forget our own.', '学了番邦的话，就会忘了自己的话。'],
      q: { prompt: '告诉张阁老：学别人的话，反而更懂自己的话。', opts: ['Learning their words helps us understand our own.', 'Our own words are not useful anymore.', 'Then let us stop learning anything.'], why: '学外语，常常让人更明白母语的妙处——不贬低本国文字，又站得住。' },
      counter: ['To learn their words is to know ours better.', '学了别人的话，才更懂自己的话。'] },
    { foe: ['Women and poor children should not study at the College!', '女子和寒门子弟，不该进同文馆！'],
      q: { prompt: '用一句最简单的道理回他。', opts: ['Everyone has the right to learn.', 'Only rich men should learn.', 'Women learn faster, so men should stop.'], why: '「人人都有学习的权利」——同文馆的根本。第三句以偏概全，反倒树敌。' },
      counter: ['Everyone has the right to learn, my lord.', '大人，人人都有读书的权利。'] },
    { foe: ['We have translators already. Why do we need a College?', '朝廷已有通事，何必再设同文馆？'],
      q: { prompt: '提醒他：这一年里，错译差点闯下大祸。', opts: ['Without good translators, there will be more mistakes like this year.', 'Translators are all liars, so we need more.', 'A College will look nice in the capital.'], why: '拿这一年的事说话：错译的条约、错译的信——每一桩都可能酿成大祸。' },
      counter: ['This year, one wrong word almost started a war.', '光是今年，一个错字就差点引来一场战争。'] },
  ],
  [
    { foe: ['He who speaks the barbarian tongue will soon think like a barbarian.', '说夷人的话，迟早会像夷人一样想事情。'],
      q: { prompt: '分清「理解」和「变成」。', opts: ['Understanding someone is not the same as becoming them.', 'Thinking like them would not be so bad.', 'Then we should stop speaking to them altogether.'], why: '懂一个人，不等于变成那个人——守住了张阁老最在乎的东西，又说明了学的必要。' },
      counter: ['To understand them is not to become them, my lord.', '大人，懂他们，不等于变成他们。'] },
    { foe: ['Noble sons, commoners and girls in one hall? It is against all propriety!', '王公子弟、平民、女子同堂而学？成何体统！'],
      q: { prompt: '在礼上让一步，在理上寸步不让。', opts: ['Then let them study in separate halls — but let them all study.', 'Propriety is old-fashioned; it does not matter now.', 'Then only noble sons should be allowed to study.'], why: '分堂而学，是在礼法上让一步；都要学，是在原则上寸步不让——这才是以理服人。' },
      counter: ['Separate halls, if you wish — but every one of them shall study.', '分堂而学，悉听尊便——但每一个人，都要学。'] },
    { foe: ["The Translators' Office has served well enough for two hundred years.", '四译馆两百年来，也没出什么大乱子。'],
      q: { prompt: '用今年的事实回应。', opts: ['This very year, a single mistranslation nearly led us into war.', 'Two hundred years is too long for anything.', 'The Office is full of corrupt men, every one of them.'], why: '事实最有力：今年一份错译的条约，差点让主战派驱逐使团。骂整个四译馆，只会激怒满朝文官。' },
      counter: ['One wrong word this year nearly cost us a war, my lord.', '大人，今年一个错字，险些引来一场战事。'] },
  ],
  [
    { foe: ['To defend our civilisation, we must keep foreign learning out.', '要护住我们的文明，就得把番邦之学挡在门外。'],
      q: { prompt: '以子之矛：要护住文明，先得读懂对手。', opts: ['On the contrary, my lord: one cannot defend what one cannot understand.', 'Our civilisation can look after itself, my lord.', 'Perhaps our civilisation is not worth defending, my lord.'], why: '「人守不住自己看不懂的东西」——他要「守」，你就告诉他：读懂了，才守得住。' },
      counter: ['One cannot guard a gate against words one cannot read.', '看不懂的字，是守不住的门。'] },
    { foe: ['The inner palace meddling in affairs of state? It is unheard of!', '后宫干预国事？闻所未闻！'],
      q: { prompt: '不卑不亢：提醒他，是谁截住了那些错译。', opts: ['And yet, my lord, it was women of the inner palace who caught the errors that might have cost us dearly.', 'Then perhaps you should listen more often, my lord.', 'The inner palace will do as it pleases, my lord.'], why: '不争权，只摆事实：截住那些错译的，正是后宫的女子。对方无从反驳。' },
      counter: ['It was the inner palace that caught the errors, my lord.', '大人，截住那些错译的，正是后宫。'] },
    { foe: ['You ask us to tear up our roots and plant foreign trees.', '你这是要我们刨了自己的根，去种别人的树。'],
      q: { prompt: '用一个比喻收束：根与枝，缺一不可。', opts: ['We need not choose between our roots and our reach, my lord; a tree needs both.', 'Old roots must sometimes be torn up, my lord.', 'Foreign trees grow faster, my lord.'], why: '「根与枝，不必二选一；一棵树两样都要」——安了老臣的心，也说明了同文馆的意义。' },
      counter: ['A tree needs both its roots and its reach, my lord.', '大人，一棵树，既要根，也要枝。'] },
  ],
);

// ---------- 对质二：章程之争（穆国舅，或张阁老的门生）----------
const TREATY = L(
  [
    { foe: ['This treaty gives our ports to the English!', '这章程把咱们的口岸送给了英吉利人！'],
      q: { prompt: '正本写的是 may trade（可以贸易），不是「送给」。驳他。', opts: ['They may trade at two ports. The ports are still ours.', 'Yes, but they will pay us a lot.', 'I did not read that part.'], why: 'may trade 是「可以来贸易」，口岸仍归我朝。' },
      counter: ['They may trade there. The ports stay ours.', '他们可以来贸易，口岸还是咱们的。'] },
    { foe: ['They will not pay any taxes!', '他们根本不用纳税！'],
      q: { prompt: '正本第三条用的是 shall pay。告诉他。', opts: ['The treaty says they shall pay the taxes. They must.', 'The treaty says they may pay if they like.', 'Taxes are not important.'], why: 'shall 在条约里是「必须」。写成 may 的，是伪本。' },
      counter: ['"Shall pay" means they must pay.', '「shall pay」就是必须纳税。'] },
    { foe: ['And this treaty will tie us up forever!', '这章程要把咱们捆一辈子！'],
      q: { prompt: '正本第九条：十年为期，可以修改。', opts: ['No. It lasts ten years, and we can change it together.', 'Yes, forever, but that is fine.', 'Nobody knows how long it lasts.'], why: '正本是十年为期、经双方同意可续订或修改——「永远不能改」的，是伪本。' },
      counter: ['Ten years — and we may change it together.', '十年为期——而且可以商量着改。'] },
  ],
  [
    { foe: ['You have handed our ports to foreigners on a silver plate!', '你把咱们的口岸拱手送给了洋人！'],
      q: { prompt: '用条约语言澄清：可以贸易，不等于割让。', opts: ['British ships may trade at two ports; the ports themselves remain entirely ours.', 'The ports were not very important anyway.', 'The English promised to behave politely in the ports.'], why: 'may trade 只是贸易许可，口岸的主权仍在我朝——这是要害。' },
      counter: ['Trade is permitted; not one port is given away.', '许的是贸易，没有让出一个口岸。'] },
    { foe: ['Under this treaty, the English will never pay a single tael in duties!', '照这章程，英吉利人一两关税都不用交！'],
      q: { prompt: '指出：正本写的是 shall pay，是义务。', opts: ['Article Three says that they shall pay all lawful duties — it is a duty, not a choice.', 'Article Three says that they may pay duties when it suits them.', 'Duties are a small matter between friends.'], why: 'shall 表示义务（必须），may 表示许可（可以）——一字之差。' },
      counter: ['"Shall" is a duty, my lord — not a kindness.', '「shall」是义务，大人——不是恩典。'] },
    { foe: ['This treaty chains our grandchildren to foreign terms forever!', '这章程要把咱们的子孙后代永远拴在洋人的条款上！'],
      q: { prompt: '用正本第九条回应。', opts: ['The treaty runs for ten years and may then be amended by mutual consent; nothing here binds our grandchildren.', 'It does last forever, but our grandchildren will thank us.', 'I cannot say how long it will last.'], why: 'for ten years、may be amended by mutual consent——期限与修改权都在。in perpetuity（永久）是伪本的字眼。' },
      counter: ['Ten years, my lord — and open to amendment.', '十年为期，大人——而且可以修改。'] },
  ],
  [
    { foe: ['You would surrender our ports to the barbarians, and call it friendship.', '你把口岸让给夷人，还美其名曰友谊。'],
      q: { prompt: '冷静、精确：准予贸易与让渡主权，是两回事。', opts: ['The treaty grants a licence to trade, my lord; it cedes not one inch of sovereignty.', 'Friendship sometimes requires a few sacrifices, my lord.', 'The ports matter less than the friendship, my lord.'], why: 'grant a licence to trade（准予贸易）与 cede sovereignty（让渡主权）截然不同——用词精确，对方无从挑剔。' },
      counter: ['A licence to trade, my lord — not one inch of sovereignty.', '准的是贸易，大人——主权寸土未让。'] },
    { foe: ['Mark my words: not one tael of duty will ever reach the treasury.', '你记着：一两关税也进不了国库。'],
      q: { prompt: '点破：只有把 shall 改成 may，关税才会落空——而昨夜正有人这么干过。', opts: ['Only if someone were to change "shall pay" to "may pay" — as someone attempted last night.', 'Perhaps, my lord, but the English are honest people.', 'The treasury has enough silver already.'], why: '一句话，既摆出正本的义务条款，又点破昨夜的调包——四两拨千斤。' },
      counter: ['"Shall" stands, my lord — the forgery does not.', '「shall」还在，大人——伪本，已经不在了。'] },
    { foe: ['You have bound this empire in perpetuity to the whims of foreigners.', '你把天朝永久地绑在了外夷的喜怒上。'],
      q: { prompt: '用正本第九条的措辞，回击「in perpetuity」。', opts: ['On the contrary: the treaty expires in ten years, and may then be renewed or amended by mutual consent.', 'In perpetuity, yes — but perpetuity is not so very long.', 'Then we shall simply ignore it when it suits us.'], why: 'expires in ten years（十年期满）、renewed or amended by mutual consent（经双方同意续订或修改）——「永久」「不得修改」都是伪本的字眼。说「到时候不认账」，在外交上是大忌。' },
      counter: ['Ten years, my lord, and open to amendment — "in perpetuity" was the forger\'s phrase.', '十年为期、可以修改，大人——「永久」二字，是伪造者的笔墨。'] },
  ],
);

// ---------- 战斗 ----------
const FOES = {
  eunuchF: { cast: 'eunuch', name: '被收买的内侍', role: 'minion', lv: [20, 21], acts: [{ n: '吹灭灯笼', pow: 1 }], lines: [['Put out the lamp!', '把灯吹了！'], ['Quick, the box!', '快，匣子！']] },
  agent: { cast: 'official', name: '穆府门客', role: 'normal', lv: [20, 22], acts: [{ n: '偷梁换柱', pow: 1, w: 2 }, { n: '泼墨', pow: 0.6, all: true, w: 1 }],
    lines: L([['You saw nothing!', '你什么也没看见！'], ['Too late!', '晚了！']], [['You saw nothing tonight.', '今夜你什么也没看见。'], ['The ink is already dry.', '墨已经干了。']], [['Whatever you think you saw, you are mistaken.', '不管你以为看见了什么，都是看错了。'], ['Paper burns, my lady.', '纸是会烧的，娘娘。']]) },
  court: { cast: 'official', name: '附议的朝臣', role: 'normal', lv: [20, 22], acts: [{ n: '附议', pow: 1, w: 2 }, { n: '引经据典', pow: 0.6, all: true, w: 1 }],
    lines: [['I second Lord Zhang!', '臣附议张阁老！'], ['Against all custom!', '有违祖制！']] },
  zhangB: { cast: 'zhang', role: 'boss', lv: [21, 23], acts: [{ n: '引经据典', pow: 1.1, w: 3 }, { n: '振聋发聩', pow: 0.7, all: true, w: 2 }],
    lines: L([['Our books are enough.', '圣贤书足矣。'], ['Do not forget your roots!', '莫忘根本！']], [['Our classics have served us for a thousand years.', '圣贤之书，用了上千年。'], ['A tree without roots will fall.', '无根之木，必倒。']], [['The sages needed no foreign grammar.', '圣贤可用不着番邦的文法。'], ['A people that forgets its roots will wither.', '忘本之民，必将凋零。']]) },
  muB: { cast: 'mu', role: 'boss', lv: [22, 23], acts: [{ n: '老谋深算', pow: 1.15, w: 3 }, { n: '党羽群起', pow: 0.7, all: true, w: 2 }, { n: '咬文嚼字', pow: 0.9, w: 1 }],
    lines: L([['A woman? Here?', '一个妇道人家，也配站在这儿？'], ['You will regret this.', '你会后悔的。']], [['This hall is no place for the inner palace.', '太和殿，不是后宫说话的地方。'], ['My family served this throne before you were born.', '你还没出生，穆家就在侍奉这座江山了。']], [['You have meddled once too often, my lady.', '娘娘，你管得太宽了。'], ['Words are cheap; ports are not.', '话不值钱，口岸可值钱。']]) },
  disciple: { cast: 'official', name: '张阁老门生', role: 'normal', lv: [21, 22], acts: [{ n: '群起而攻', pow: 1 }], lines: [['For the old ways!', '为了祖宗之法！'], ['Shame on the College!', '同文馆，可耻！']] },
  discipleL: { cast: 'official', name: '门生领头的', role: 'boss', lv: [21, 23], acts: [{ n: '慷慨陈词', pow: 1.1, w: 3 }, { n: '振臂一呼', pow: 0.7, all: true, w: 2 }],
    lines: L([['Our teacher was too soft!', '老师太心软了！'], ['We will not bow!', '我们不服！']], [['If our teacher will not speak, we will!', '老师不说，我们说！'], ['This treaty is a disgrace!', '这章程是奇耻大辱！']], [['If our master has been swayed, we have not.', '老师被说动了，我们可没有。'], ['History will judge this day harshly.', '史书会记下今日之耻。']]) },
};
const BATTLES = {
  night: { title: '太和殿 · 三更调包', foes: ['agent', 'eunuchF', 'eunuchF'], exp: 360, silver: 80, mates: ['tao'] },
  debate: { title: '太和殿 · 舌战', foes: ['zhangB', 'court', 'court'], exp: 560, silver: 200, mates: ['tang', 'ai'], duel: 'debate', at: [1, 3, 5] },
  debate_ai: { title: '太和殿 · 舌战', foes: ['zhangB', 'court', 'court'], exp: 560, silver: 200, mates: ['ai'], duel: 'debate', at: [1, 3, 5] },
  final_mu: { title: '太和殿 · 章程之争', foes: ['muB', 'agent', 'agent'], exp: 620, silver: 300, mates: ['tang', 'ai'], duel: 'treaty', at: [1, 3, 5] },
  final_mu_ai: { title: '太和殿 · 章程之争', foes: ['muB', 'agent', 'agent'], exp: 620, silver: 300, mates: ['ai'], duel: 'treaty', at: [1, 3, 5] },
  final_st: { title: '太和殿 · 门生闹殿', foes: ['discipleL', 'disciple', 'disciple'], exp: 620, silver: 300, mates: ['tang', 'ai'], duel: 'treaty', at: [1, 3, 5] },
  final_st_ai: { title: '太和殿 · 门生闹殿', foes: ['discipleL', 'disciple', 'disciple'], exp: 620, silver: 300, mates: ['ai'], duel: 'treaty', at: [1, 3, 5] },
};

// ---------- 本章词句（CSE 7–9）----------
const VOCAB = [
  [8, 'signatory', 'n.', '签约方；签署国', 'Each {signatory} keeps one copy of the treaty in both languages.', 'signature', 'sanctuary', 'signpost'],
  [8, 'perpetuity', 'n.', '永久', 'The forged copy said the treaty would last in {perpetuity}.', 'perplexity', 'propriety', 'perversity'],
  [7, 'provision', 'n.', '（条约的）条款；规定', 'Article Three contains a {provision} on customs duties.', 'provocation', 'profession', 'procession'],
  [8, 'stipulate', 'v.', '（条款）规定；明确要求', 'The treaty must {stipulate} how long it will remain in force.', 'stimulate', 'simulate', 'stabilize'],
  [7, 'reciprocal', 'adj.', '互惠的；相互的', 'Both sides agreed that the protection of merchants would be {reciprocal}.', 'recyclable', 'reclusive', 'receptive'],
  [7, 'articulate', 'adj.', '善于表达的；口齿清晰的', 'Even Grand Secretary Zhang admitted that she was {articulate} in both languages.', 'arctic', 'agricultural', 'architectural'],
  [8, 'unprecedented', 'adj.', '史无前例的', 'A college open to women was {unprecedented} in the history of the court.', 'unoccupied', 'unpretentious', 'unprotected'],
  [7, 'inclusive', 'adj.', '包容的；面向所有人的', 'The new College is {inclusive}: anyone may apply, whatever their birth.', 'exclusive', 'conclusive', 'intrusive'],
  [9, 'heterodox', 'adj.', '离经叛道的；异端的', 'Old ministers called foreign learning {heterodox} and dangerous.', 'hexagonal', 'hereditary', 'herbivorous'],
  [8, 'sovereignty', 'n.', '主权', 'Allowing trade at two ports does not mean giving up {sovereignty}.', 'severity', 'sobriety', 'serenity'],
  [7, 'covenant', 'n.', '盟约；誓约', 'The three sisters made a {covenant} to stand by one another.', 'convent', 'covering', 'coverage'],
  [8, 'discrepancy', 'n.', '出入；不一致之处', 'Sir Edmund found a {discrepancy} between the two copies.', 'discretion', 'democracy', 'delicacy'],
  [9, 'clemency', 'n.', '宽恕；从轻发落', 'Her {clemency} toward her fallen rival surprised the whole court.', 'clarity', 'currency', 'emergency'],
  [7, 'diplomacy', 'n.', '外交；交际手腕', 'Good {diplomacy} begins with understanding the other side.', 'diploma', 'dynasty', 'density'],
];
const GRAMMAR = [
  ['fing1', 8, 'fa', 'Under Article Three, British merchants ___ pay all lawful duties.', ['shall', 'may', 'might', 'would'], '条约里 shall 表示义务（必须），may 表示许可（可以）。纳税是义务，所以用 shall。'],
  ['fing2', 8, 'ju', 'Officers may inspect all goods, including ___ limited to tea, silk and silver.', ['but not', 'and not', 'or not', 'not but'], 'including but not limited to = 包括但不限于：列出几样，却不把范围限死。'],
  ['fing3', 9, 'fa', 'Not until both sides agree ___ the treaty be amended.', ['shall', 'it shall', 'will it', 'does'], 'Not until… 放在句首，主句要倒装：把 shall 提到主语 the treaty 前面——Not until both sides agree shall the treaty be amended.'],
  ['fing4', 8, 'fa', 'The Emperor, together with the envoys, ___ present at the signing.', ['was', 'were', 'are', 'have been'], '主语是 The Emperor；together with… 只是插入成分，不改变单复数，所以用 was。'],
];

// ---------- 命运簿 ----------
const FATE = [
  { flag: 'final', who: '你', v: { crown: '接过凤印，母仪天下', sisters: '与姐妹共理六宫，开了后宫第一所女学', college: '执掌同文馆，教天下女子读书识洋文', voyage: '远渡重洋，成为第一位出使西洋的女官', quiet: '守着永寿宫，宠辱不惊' } },
  { flag: 'treaty', who: '通商章程', v: { 3: '三处调包，全被你识破', 2: '识破两处，余下一处是艾希沃思爵士看出来的', 1: '只识破一处，险些签下伪本', 0: '没能识破调包，全靠艾嬷嬷连夜核对' } },
  { flag: 'speech', who: 'emp', v: { 4: '太和殿致辞一字不差，使团起立致敬', 3: '致辞掌声雷动', 2: '致辞中规中矩', 1: '致辞有几处说岔了', 0: '致辞磕磕绊绊，好在心意到了' } },
  { flag: 'warn7', who: 'yi', v: { 1: '从寿康宫递来一张洋文纸条——还了你那天的人情' } },
  { flag: 'podium', who: 'tang', v: { with: '与你同上丹陛', safe: '在台下望着你' } },
  { flag: 'ash7', who: 'ash', v: { warm: '「我们会在英格兰再见」', formal: '客客气气地道了别', cool: '有些伤心地道了别' } },
];

const IDLE = {
  tao: [{ en: 'Open to all — even me!', zh: '对所有人敞开——连奴婢也算！' }],
  ai: [{ en: 'Twenty years. It was worth the wait.', zh: '二十年，等得值。' }],
};

// ---------- 演出片段：前文的人，各自来回话 ----------
const TANG_HELP = [
  { npc: 'tang', at: 'gate', face: PI }, { walk: 'tang', to: ['start', -0.8, -1.4], greet: 1 },
  { s: 'tang', e: 'happy', zh: '妹妹！大典的中文稿，我替你誊好了——一个字一个字对过的。' },
  { if: 'tang6=won', then: [{ s: 'tang', e: 'sad', zh: '那晚你若没说那番话，我就……妹妹，谢谢你没有放弃我。' }],
    else: [{ s: 'tang', e: 'calm', zh: '我爹来信了。他在江南听人讲了慈宁宫的事——他说，养了个有骨头的女儿。' }] },
  { aff: { tang: 1 } },
  { choice: '大典那日，请棠贵人与你同上丹陛吗？', flag: 'podium', por: 'calm',
    opts: [{ zh: '请姐姐与我同上丹陛', k: 'with' }, { zh: '大典凶险，姐姐在台下就好', k: 'safe' }],
    react: {
      with: [{ aff: { tang: 1 } }, { s: 'tang', e: 'happy', zh: '好。咱们结拜那天说过的——一同进退。' }],
      safe: [{ s: 'tang', e: 'calm', zh: '……也好。我在台下，看着你。' }],
    } },
  { walk: 'tang', to: 'gate' }, { npc: 'tang', hide: true },
];
const TANG_BETRAY = [
  { s: 'tao', e: 'worried', zh: '棠贵人托人送了封信来……她自己，没敢来。' },
  { letter: '棠贵人的信', text: TANG_SORRY, hint: '是你教过她的英文。' },
  { me: true, e: 'sad', zh: '……她的英文，比从前好多了。' },
  { choice: '要原谅棠贵人吗？', flag: 'forgive', por: 'sad',
    opts: [{ zh: '原谅她——让小桃回话：慈宁宫的事，过去了', k: 'yes' }, { zh: '还不能。有些事，需要时间', k: 'not_yet' }],
    react: {
      yes: [{ aff: { tang: 2 } }, { s: 'tao', e: 'happy', zh: '奴婢这就去！……棠贵人要是听见了，准得哭一场。' }],
      not_yet: [{ s: 'tao', e: 'sad', zh: '……奴婢明白。' }],
    } },
];
const YING_ALLY = [
  { npc: 'ying', at: 'gate', face: PI }, { walk: 'ying', to: ['start', 0.8, -1.4], greet: 1 },
  { s: 'ying', e: 'smug', zh: '十三行的商户联名上了一份禀帖，求朝廷开同文馆、立章程——英文那份，是我亲手写的。' },
  { s: 'ying', e: 'calm', zh: '你帮我看看，有没有错。……不许笑。' },
  { letter: '十三行禀帖（英文稿）', text: L('With a fair treaty, less merchants will need to smuggle.', 'With a fair treaty, less merchants will need to smuggle, and the Emperor will receive his duties.', "Under a fair treaty, less merchants would be driven to smuggle, and His Majesty's duties would be paid in full."), hint: '瑛贵人的老毛病，又犯了一处。' },
  { ask: '禀帖里有一处口误，怎么改？', letter: true, by: 'ying',
    opts: ['less merchants → fewer merchants', 'merchants → merchant', 'smuggle → smuggles'],
    why: 'merchants 可数，要用 fewer；less 跟不可数名词（less silver，fewer ships）。这是瑛贵人的老毛病了。',
    ok: '……哼。fewer 就 fewer。（提笔改了）' },
  { s: 'ying', e: 'happy', zh: '大典那日，十三行的人都在午门外等着听你的致辞。别给我丢人。' },
  { aff: { ying: 1 } },
  { walk: 'ying', to: 'gate' }, { npc: 'ying', hide: true },
];
const YING_NEUTRAL = [{ s: 'tao', e: 'calm', zh: '瑛贵人那边差人送了张字条：「大典那日，十三行的人会在午门外看着。」——就这一句。' }];
const YING_ENEMY = [{ s: 'tao', e: 'worried', zh: '听说瑛贵人称病，谁也不见。翠儿在门口哭了一场，被她骂回去了。' }];
const FENG_JOIN = [
  { npc: 'feng', at: 'gate', face: PI }, { walk: 'feng', to: ['start', 0, -1.6], greet: 1 },
  { s: 'feng', e: 'calm', zh: '下官奉旨，调入同文馆任教习。特来谢娘娘。' },
  { s: 'feng', e: 'sad', zh: '下官这辈子，改过太多的字。往后，想一个字一个字地，教人译对。' },
  { aff: { feng: 1 } },
  { walk: 'feng', to: 'gate' }, { npc: 'feng', hide: true },
];
const FENG_GONE = [{ s: 'tao', e: 'calm', zh: '冯通事被革了职，听说回乡去了。走之前……他在四译馆门口站了好久。' }];

// 示警：第六章饶过颐贵妃，她还你这份情；否则是小桃截下的纸条
const YI_WARNING = [
  { npc: 'maid', at: ['gate', 0, -0.6], face: PI },
  { s: 'maid', e: 'worried', zh: '娘娘……寿康宫那位，托奴婢送来这个。她说，您看了就明白。' },
  { letter: '寿康宫递来的纸条', text: YI_WARN, hint: '是颐……那位的笔迹。' },
  { set: { warn7: 1 } }, { aff: { yi: 3 } },
  { s: 'tao', e: 'surprised', zh: '她……她为什么要帮咱们？' },
  { me: true, e: 'calm', zh: '因为那天在慈宁宫，有人放过了她。' },
  { npc: 'maid', hide: true },
];
const TAO_NOTE = [
  { s: 'tao', e: 'worried', zh: '{ADDR}！奴婢从御膳房回来，撞见一个小太监跟穆府的人塞纸条——掉了一张，奴婢捡来了。' },
  { letter: '小桃捡来的洋文纸条', text: MU_NOTE, hint: '穆家的人，又用洋文传话。' },
  { if: 'taoW>=4', then: [{ s: 'tao', e: 'stern', zh: '奴婢认得 tonight，还认得 Article……是「今夜」，是「条款」！' }] },
];

// 最终之战：穆国舅（第六章没抄家）／张阁老的门生（第六章穆家已抄没）
const FINAL_MU = [
  { npc: 'mu', at: 'mu_stand', face: -1.57 },
  { s: 'mu', e: 'smug', zh: '张阁老老糊涂了，老臣可还清醒。皇上，这章程把口岸送人、关税免了、还要捆咱们一辈子——签不得！' },
  { me: true, e: 'stern', zh: '穆大人说的，是昨夜被换进匣子的那一份。正本，在这儿。' },
  { if: 'warn7=1', then: [{ s: 'mu', e: 'surprised', zh: '……你怎么会知道？' }, { me: true, e: 'calm', zh: '有人给我递了话。穆大人不妨猜猜，是谁。' }, { emote: 'mu', icon: '💢' }] },
  { s: 'mu', e: 'angry', zh: '妇人之见！诸位同僚——请皇上收回成命！' },
  { if: 'podium=with', then: [{ battle: 'final_mu' }], else: [{ battle: 'final_mu_ai' }] },
  { s: 'emp', e: 'stern', zh: '穆某调换国书，欺君罔上——拿下！' },
  { npc: 'mu', hide: true },
];
const FINAL_ST = [
  { npc: 'disciple', at: ['officials_w', 1.6, -1.0], face: 1.57 }, { npc: 'disciple#2', at: ['officials_w', 1.0, 0.2], face: 1.57 },
  { nar: '张阁老身后，两个门生越众而出——' },
  { s: 'disciple', e: 'angry', zh: '老师被说动了，我们可没有！这章程把口岸送人、关税免了，还要捆我朝一辈子——签不得！' },
  { me: true, e: 'stern', zh: '你们说的，是昨夜穆家余党换进匣子的那一份。正本，在这儿。' },
  { s: 'disciple#2', e: 'angry', zh: '巧言令色！诸位同窗——请皇上收回成命！' },
  { if: 'podium=with', then: [{ battle: 'final_st' }], else: [{ battle: 'final_st_ai' }] },
  { s: 'zhang', e: 'stern', zh: '住口！都给我退下！' },
  { s: 'zhang', e: 'stern', zh: '为师教你们读书，是教你们明理，不是教你们闹殿！连章程正本都没看过，就敢说「签不得」？' },
  { s: 'zhang', e: 'calm', zh: '……娘娘，是老夫教徒无方。' },
  { npc: 'disciple', hide: true }, { npc: 'disciple#2', hide: true },
];

// 最后的抉择（quiet 也给一个选项：没选成其他的都算 quiet）
const CHOICE_FINAL = {
  choice: '皇后问你今后之志。', flag: 'final', por: 'calm',
  opts: [
    { zh: '接凤印，母仪天下', k: 'crown', req: 'exam.8=1&aff.qh>=3&aff.dow>=2', lock: '需要通过御前大考，且皇后好感≥3、太后好感≥2' },
    { zh: '与棠贵人、瑛贵人，姐妹三人共理六宫', k: 'sisters', req: 'aff.tang>=4&tang6!=betray&ying5=ally|aff.tang>=4&tang6!=betray&ying5=turned', lock: '需要棠贵人好感≥4、慈宁宫里没有背弃你，且瑛贵人已与你结盟' },
    { zh: '执掌同文馆，教天下女子读书、识洋文', k: 'college' },
    { zh: '随艾希沃思夫妇出使英吉利', k: 'voyage', req: 'aff.ash>=4', lock: '需要艾希沃思夫人好感≥4' },
    { zh: '守着永寿宫，做个安稳的皇贵妃', k: 'quiet' },
  ],
  react: {
    crown: [{ s: 'qh', e: 'happy', zh: '好。本宫等这句话，等了很久了。' }],
    sisters: [{ s: 'qh', e: 'surprised', zh: '三个人……共理六宫？' }, { s: 'qh', e: 'happy', zh: '本宫一个人撑了十年，才知道这六宫有多重。你们三个——好，好。' }],
    college: [{ s: 'qh', e: 'calm', zh: '同文馆……也好。凤印管得住六宫，管不住天下人的口；你要教的，是天下人。' }],
    voyage: [{ s: 'qh', e: 'surprised', zh: '出洋？……你这孩子，总有本宫想不到的地方。去吧，替本宫看看海那边是什么样子。' }],
    quiet: [{ s: 'qh', e: 'calm', zh: '安稳……这宫里，最难得的就是安稳。好。' }],
  },
};

// ---------- 节点 ----------
const BEATS = [
  {
    id: 'dawn', goal: '皇上回銮了', auto: true, map: 'yongshou',
    setup: [{ npc: 'tao', at: ['hall', -1.4, 0.8], face: 0 }, { npc: 'ai', at: ['hall', 1.6, 0.8], face: 0 }],
    run: [
      { title: '终章', sub: '同文' },
      { tp: ['hall', 0, 1.2], face: 0 },
      { set: { speech: 0, treaty: 0 } }, { mood: 'grand' },
      { npc: 'herald', at: 'gate', face: PI }, { walk: 'herald', to: ['start', 0, -2] },
      { s: 'herald', e: 'calm', zh: '皇上回銮，有旨——其一：设「同文馆」，凡有志于各国语言者，不论男女，不论出身，皆可入馆就学。' },
      { s: 'herald', e: 'calm', zh: '其二：三日后，太和殿与英吉利签订通商章程，中英两本并列，同等作准。其三：着{ME}于大典之上，以中英两语致辞。' },
      { if: 'yi6=harsh', then: [{ s: 'herald', e: 'stern', zh: '另：穆氏一门走私、构陷一案，着刑部严审。' }],
        else: [{ s: 'herald', e: 'stern', zh: '另：理藩院大臣穆某治家不严，罚俸三年，仍留原任，戴罪办差。' }] },
      { s: 'herald', e: 'calm', zh: '再有：二十年前四译馆通事艾某一案，查系穆家构陷——着即昭雪，追复原官。' },
      { emote: 'ai', icon: '…' },
      { s: 'ai', e: 'sad', zh: '……二十年。老身等这一句，等了二十年。' },
      { s: 'ai', e: 'sad', zh: '他这辈子就盼着一件事：有一天，宫里的人不再怕洋字。他若还在……该多好。' },
      { aff: { ai: 1 } },
      { npc: 'herald', hide: true },
      { s: 'tao', e: 'surprised', zh: '「不论男女，不论出身」……{ADDR}，那、那奴婢也能去同文馆念书吗？' },
      { ask: L('小桃问：「open to all 是什么意思？」你告诉她——', '小桃问：「regardless of birth 是什么意思？」你告诉她——', '小桃问：「irrespective of sex or station 是什么意思？」你告诉她——'),
        opts: L(['对所有人敞开——谁都能来', '全都打开——把门窗都打开', '对谁都关着——谁都不许来'],
          ['不论出身', '不论生日', '不顾性命'],
          ['不论男女，不论身份', '不顾性别，不顾车站', '只看性别和身份']),
        why: L('open to all：对所有人开放。', 'regardless of 是「不论、不管」；birth 在这里是「出身」，不是生日。', 'irrespective of 是「不论」；station 在这里是「身份、地位」，不是车站。'),
        by: 'tao', once: 'taoF',
        ok: L('对所有人敞开……那奴婢也算！', '不论出身……那奴婢也算！', '不论男女、不论身份……那奴婢也算！') },
      { if: 'taoF=1', then: [{ add: { taoW: 1 } }] },
      { s: 'ai', e: 'stern', zh: '先别高兴。三日后的大典，穆家的人不会让它太太平平地办完。' },
    ],
  },
  {
    id: 'ash', goal: '艾希沃思夫人带着莉莉来看你', npc: 'ash',
    setup: [{ npc: 'ash', at: ['start', 0.8, -1.2], face: PI }, { npc: 'lily', at: ['start', -0.6, -0.8], face: PI }],
    run: [
      { s: 'ash', e: 'sad', en: L('My dear, I heard about Cining. I am so sorry my letter brought you trouble.', 'My dear friend, I heard what happened at Cining. I am so sorry my letter caused you such trouble.', 'My dear, I heard what befell you at Cining. I cannot forgive myself that my letter brought you such trouble.'), zh: '亲爱的，慈宁宫的事我都听说了。真对不起，我的信给你惹了这么大的麻烦。' },
      { reply: '夫人满脸愧疚。你怎么回她？', flag: 'ash7', por: 'calm', emo: { warm: 'happy', formal: 'calm', cool: 'worried' },
        opts: L(
          [{ en: 'Your letter saved the Empress. I would write to you again.', zh: '你的信救了皇后。再来一次，我还会写给你。', k: 'warm' },
           { en: 'Please do not worry. It is all over now.', zh: '请别担心，事情都过去了。', k: 'formal' },
           { en: 'Maybe we should not write for a while.', zh: '也许我们该有一阵子别通信了。', k: 'cool' }],
          [{ en: 'Your medicine helped the Empress. I would write that letter again tomorrow.', zh: '你的药帮了皇后。那封信，明天让我再写，我还会写。', k: 'warm' },
           { en: 'Please do not trouble yourself, Lady Ashworth. The matter is settled.', zh: '请别放在心上，艾希沃思夫人。事情已经了结了。', k: 'formal' },
           { en: 'Perhaps it would be wiser if we wrote less often for a while.', zh: '或许，我们最近还是少写几封信为好。', k: 'cool' }],
          [{ en: "Your kindness eased the Empress's nights. I would not take back a single word of that letter.", zh: '你的好意，让皇后睡了安稳觉。那封信，我一个字也不愿收回。', k: 'warm' },
           { en: 'Pray do not distress yourself, Lady Ashworth. The matter has been resolved.', zh: '请勿为此烦忧，艾希沃思夫人。此事已经了结。', k: 'formal' },
           { en: 'It may be prudent for us to correspond less freely for a time.', zh: '此后一段时日，你我书信往来，或许该谨慎些。', k: 'cool' }],
        ),
        react: {
          warm: [{ aff: { ash: 1 } }, { s: 'ash', e: 'happy', en: L('Then I will keep writing, too.', 'Then I shall keep writing, too.', 'Then I shall go on writing, too — every week.'), zh: '那我也会一直写下去。' }],
          formal: [{ s: 'ash', e: 'calm', en: 'Of course. Thank you, my dear.', zh: '当然。谢谢你，亲爱的。' }],
          cool: [{ aff: { ash: -1 } }, { s: 'ash', e: 'sad', en: L('Oh… I understand.', 'Oh… yes, I understand.', 'Oh… yes. Of course. I understand.'), zh: '哦……我明白。' }],
        } },
      { if: 'lily5=1',
        then: [
          { walk: 'lily', to: ['start', 0, -2.2], greet: 1 },
          { s: 'lily', e: 'happy', en: L('I drew you a picture! This is you, and this is me in the maze!', 'I drew you a picture! That is you, finding me in the maze!', "I've drawn you a picture! That's you, finding me in the maze — and those are the fireworks!"), zh: '我给你画了一幅画！这是你，在迷宫里找到了我！' },
          { me: true, e: 'happy', en: L('It is beautiful, Lily. Thank you.', 'It is beautiful, Lily. I will keep it forever.', "It's beautiful, Lily. I shall treasure it always."), zh: '真好看，莉莉。我会一直留着它。' },
          { aff: { ash: 1 } },
        ],
        else: [{ s: 'lily', e: 'calm', en: 'Hello again.', zh: '（躲在妈妈身后）又见面啦。' }] },
      { s: 'ash', e: 'calm', en: L('We sail home in the spring. I wish you could come with us.', 'We sail home in the spring. I do wish you could come with us — you would love England.', 'We sail for England in the spring. How I wish you could come with us — you would adore it.'), zh: '开春我们就要回国了。真希望你能跟我们一起去——你会喜欢英格兰的。' },
      { npc: 'ash', hide: true }, { npc: 'lily', hide: true },
    ],
  },
  {
    id: 'friends', goal: '小桃说，又有人来了', npc: 'tao',
    setup: [{ npc: 'tao', at: ['tree', 1, 0.8], face: 0 }],
    run: [
      { s: 'tao', e: 'happy', zh: '{ADDR}，今儿永寿宫的门槛，都快被人踏破了！' },
      { if: 'tang6=betray', then: TANG_BETRAY, else: TANG_HELP },
      { if: 'ying5=ally|ying5=turned', then: YING_ALLY, else: [{ if: 'ying5=enemy', then: YING_ENEMY, else: YING_NEUTRAL }] },
      { if: 'feng4=testify', then: FENG_JOIN, else: FENG_GONE },
    ],
  },
  {
    id: 'draft', goal: '去书房找艾嬷嬷，准备大典的致辞', npc: 'ai',
    setup: [{ npc: 'ai', at: ['desk', 1.1, 0.6], face: -1.57 }],
    run: [
      { s: 'ai', e: 'stern', zh: '坐。致辞不是背书——太和殿上，一句话说错，丢的是一国的脸。' },
      { teach: [['It is a great honour to stand before you today.', '今日能站在诸位面前，是我莫大的荣幸。'], ['To learn another language is not to forget our own.', '学别人的语言，不是忘了自己的语言。'], ['Both texts shall be equally authentic.', '两种文本同等作准。'], ['May our words build bridges, not walls.', '愿我们的言语搭起桥，而不是筑起墙。']], by: 'ai', head: '致辞要用的几句' },
      { s: 'ai', e: 'calm', zh: '张阁老……那是个真读书人。他反对你，不为银子，是真怕「以夷变夏」。对这样的人，要讲理，不要斗气。' },
      { if: 'yi6=harsh', then: [{ s: 'ai', e: 'stern', zh: '穆家倒了，可树倒了，根还在。他那些门客故吏，未必甘心。' }],
        else: [{ s: 'ai', e: 'stern', zh: '穆国舅罚了俸，这口气他咽不下。签约那天，他一定会在章程上动手脚。' }] },
      { ask: '艾嬷嬷考你：条约里「The merchants shall pay」和「The merchants may pay」有什么不同？', by: 'ai',
        opts: ['shall 是必须（义务），may 是可以（许可）', '意思一样，只是语气不同', 'shall 说的是将来，may 说的是过去'],
        why: '条约里 shall 表示义务，may 表示许可——一个是「必须交」，一个是「可以交」。一字之差，国库就少了几百万两银子。',
        ok: '记住这一个字。三日之内，你用得着。' },
    ],
  },
  {
    id: 'warning', goal: '夜深了，有人叩门', auto: true,
    run: [
      { night: true }, { mood: 'night' },
      { if: 'yi6=mercy', then: YI_WARNING, else: TAO_NOTE },
      { ask: '纸条上说，该去哪儿、查什么？', letter: true,
        opts: ['今夜三更去太和殿，查章程的第三条和第五条', '明日一早去太和殿，查章程的开头', '今夜去四译馆，查译生的底稿'],
        why: L('tonight（今夜）；Article Three and Article Five（第三条、第五条）。', 'third watch tonight（今夜三更）；Articles Three and Five（第三、第五条）。', 'at the third watch（三更）；Articles Three and Five are what matter（要紧的是第三、第五条）。') },
      { me: true, e: 'stern', zh: '小桃，拿上灯笼。今夜三更，去太和殿。' },
    ],
  },
  {
    id: 'swap', goal: '三更，悄悄去太和殿丹陛下', map: 'taihe', zone: ['podium', 2.6], nav: 'podium',
    setup: [{ npc: 'retainer', at: ['terrace', 0.8, 0.2], face: 0 }, { npc: 'eunuch', at: ['terrace', -0.8, 0.4], face: 0 }, { npc: 'eunuch#2', at: ['terrace', 1.8, 0.6], face: 0 }, { npc: 'tao', at: ['podium', -1.2, 1.8], face: PI }],
    run: [
      { mood: 'tense' },
      { s: 'eunuch', e: 'worried', zh: '快、快！侍卫一刻钟后就换班……' },
      { s: 'retainer', e: 'smug', en: L('Put the new one in the box.', 'Put the new copy in the box. Quickly.', 'Slip the new copy into the case — quickly now.'), zh: '把新的那份放进匣子。快。' },
      { me: true, e: 'stern', en: L('Stop right there!', 'Stop right there!', 'I would not do that, if I were you.'), zh: '住手！' },
      { battle: 'night' },
      { s: 'retainer', e: 'angry', zh: '……是、是穆家的人让小的干的！小的只管换，洋字一个也不认得！' },
      { npc: 'retainer', hide: true }, { npc: 'eunuch', hide: true }, { npc: 'eunuch#2', hide: true },
      { s: 'tao', e: 'worried', zh: '{ADDR}，两份长得一模一样……哪份是真的？' },
      { me: true, e: 'calm', zh: '中文正本礼部存了档，他们换不了。换的是英文那份——一条一条对。' },
      TR1, { if: 'tr1=1', then: [{ add: { treaty: 1 } }] },
      TR2, { if: 'tr2=1', then: [{ add: { treaty: 1 } }] },
      TR3, { if: 'tr3=1', then: [{ add: { treaty: 1 } }] },
      { if: 'treaty>=3', then: [{ me: true, e: 'stern', zh: '三处，一处不落：shall 换成了 may，「包括但不限于」换成了「仅限」，十年换成了永久——好细的心思。' }],
        else: [{ me: true, e: 'worried', zh: '……总觉得还有哪里不对。明日一早，请艾嬷嬷和艾希沃思爵士再对一遍。' }] },
      { s: 'tao', e: 'happy', zh: '真的那份，奴婢找着了——塞在匣子夹层里，他们还没来得及烧！' },
      { give: { exp: 80, silver: 60 } },
    ],
  },
  {
    id: 'ceremony', goal: '三日后，签约大典', auto: true,
    setup: [
      { npc: 'emp', at: 'throne', face: 0 }, { npc: 'qh', at: ['throne', -1.6, 0.4], face: 0 }, { npc: 'dow', at: ['throne', 1.6, 0.4], face: 0 },
      { npc: 'zhang', at: 'zhang_stand', face: 1.57 }, { npc: 'env', at: 'envoys', face: -1.57 }, { npc: 'ash', at: ['envoys', 1, 0.6], face: -1.57 }, { npc: 'lily', at: ['envoys', 1.6, 1.4], face: -1.57 },
      { npc: 'official', at: 'officials_w', face: 1.57 }, { npc: 'official#2', at: ['officials_w', 0, 1.6], face: 1.57 }, { npc: 'official#3', at: 'officials_e', face: -1.57 }, { npc: 'official#4', at: ['officials_e', 0, 1.6], face: -1.57 },
      { npc: 'ai', at: ['me_stand', -2.2, 2.2], face: PI }, { npc: 'tao', at: ['me_stand', -1.2, 2.8], face: PI },
    ],
    run: [
      { night: false }, { mood: 'grand' },
      { nar: '三日后，太和殿。百官、使团、宗室，黑压压站满了广场。' },
      { tp: 'me_stand', face: PI },
      { if: 'podium=with', then: [{ npc: 'tang', at: ['me_stand', -1.2, 0.6], face: PI }] },
      { s: 'emp', e: 'calm', zh: '自今日起，凡与外邦往来文书，中英两本并列，同等作准——再不许一家之译，定天下之是非。' },
      { s: 'emp', e: 'calm', zh: '同文馆就设在这太和殿东边。朕要天下人，都听得懂天下的话。' },
      { s: 'zhang', e: 'stern', zh: '老臣有话说！' },
      { walk: 'zhang', to: ['zhang_stand', 0.4, -0.4] },
      { s: 'zhang', e: 'stern', zh: '同文馆收女子、收寒门，教的是番邦言语。长此以往，只怕学了别人的话，忘了自己的根！' },
      { s: 'zhang', e: 'stern', zh: '{ME}，你是后宫之人。今日当着天下人的面，老臣倒要请教——' },
      { s: 'emp', e: 'calm', zh: '……阁老要论，就让她论。' },
      { if: 'podium=with', then: [{ battle: 'debate' }], else: [{ battle: 'debate_ai' }] },
      { s: 'zhang', e: 'sad', zh: '……老臣读了一辈子圣贤书。今日，一个女子用番邦的话，讲透了圣贤的理。' },
      { s: 'zhang', e: 'calm', zh: '老臣服了。同文馆若肯收，老臣愿去讲经——教那些孩子先认得自己的根，再去认别人的字。' },
      { aff: { zhang: 2 } },
    ],
  },
  {
    id: 'final', goal: '太和殿 · 章程之争', auto: true, keepCast: true, // the signing goes on before the same court and crowd
    run: [
      { if: 'yi6=harsh', then: FINAL_ST, else: FINAL_MU },
      { s: 'emp', e: 'calm', zh: '……够了。章程，照正本签。' },
      { sfx: 'gong' },
      { cg: 'ev_fin' },
      { s: 'env', e: 'calm', en: L('For His Majesty the King, I sign.', 'On behalf of His Britannic Majesty, I am honoured to sign.', 'On behalf of His Britannic Majesty, it is my honour to set my hand to this treaty.'), zh: '谨代表英吉利国王陛下，签字。' },
      { if: 'treaty<3',
        then: [{ s: 'env', e: 'surprised', en: L('Wait — this line is different from our copy.', 'One moment. This clause does not match our copy.', 'One moment, if you please — this clause does not accord with our copy.'), zh: '且慢——这一条，和我们手里的那份不一样。' }, { s: 'ai', e: 'stern', zh: '（上前一看）是被换过的那一处。……幸亏爵士眼尖。' }],
        else: [{ s: 'env', e: 'happy', en: L('Every word matches. Well done.', 'Every word matches our copy. Remarkable.', 'Every word accords with our copy. Remarkable work, my lady.'), zh: '每一个字都对得上。了不起。' }, { aff: { emp: 1 } }] },
    ],
  },
  {
    id: 'speech', goal: '走上丹陛，致辞', zone: ['podium', 1], nav: 'podium', keepCast: true, // she walks up through the same crowd
    run: [
      { tp: 'podium', face: 0 }, { look: ['podium', 0, -0.7], el: 0.3, az: 0.3, k: 1.05 }, // low from the square: she speaks at the lectern, the three thrones behind her, all above the answer panel
      { nar: '你先用中文，把这一年的事说给百官听：一封求药的信，一份被换过的章程，一个学会了读书的小宫女。' },
      { tip: '接下来是英文稿：每一段，选出最得体的说法。' },
      SP1, { if: 'sp1=1', then: [{ add: { speech: 1 } }] },
      SP2, { if: 'sp2=1', then: [{ add: { speech: 1 } }, { emote: 'zhang', icon: '…' }] },
      SP3, { if: 'sp3=1', then: [{ add: { speech: 1 } }] },
      SP4, { if: 'sp4=1', then: [{ add: { speech: 1 } }] },
      { if: 'speech>=3',
        then: [
          { sfx: 'reward' },
          { nar: '广场上静了一瞬——随后，使团先站了起来，接着是百官。' },
          { s: 'emp', e: 'happy', zh: '好！这才是朕的同文馆。' },
          { s: 'dow', e: 'calm', zh: '……洋文那一半，哀家听不懂。可哀家看得懂——那些洋人，是真心在听。' },
          { aff: { emp: 2, dow: 1 } },
        ],
        else: [{ nar: '致辞说完了。掌声不算热烈，可也再没有人说「签不得」。' }, { s: 'emp', e: 'calm', zh: '说得不错。往后，还要更好。' }] },
      { give: { exp: 120, silver: 200 } },
    ],
  },
  {
    id: 'grand_exam', goal: '御前大考——去找艾嬷嬷', npc: 'ai', keepCast: true, // the Emperor sets the exam before the same court
    setup: [{ npc: 'ai', at: ['me_stand', -2.4, 1.6], face: 1.57 }],
    run: [
      { s: 'ai', e: 'stern', zh: '皇上要亲自考你。考过了，才谈得上「凤印」二字。' },
      { s: 'ai', e: 'calm', zh: '考不过也不丢人——凤印只是一条路。你要走哪一条，自己心里得有数。' },
      { exam: { to: 8, soft: true } },
      { if: 'exam.8=1',
        then: [{ s: 'emp', e: 'happy', zh: '朕出的题，你答得比四译馆的人还漂亮。' }, { s: 'ai', e: 'happy', zh: '老身教出了一个接得起凤印的人。……二十年，值了。' }],
        else: [{ s: 'ai', e: 'calm', zh: '差了一口气。可今日这太和殿上，谁也不敢说你不配。' }] },
    ],
  },
  {
    id: 'choice', goal: '入夜，皇后召你去凤仪宫', map: 'hougong', npc: 'qh',
    setup: [{ npc: 'qh', at: 'qh_seat', face: 0 }, { npc: 'gong', at: ['qh_seat', -1.2, 0.6], face: 0 }],
    run: [
      { night: true }, { mood: 'night' },
      { s: 'qh', e: 'calm', zh: '坐吧。今日太和殿上，本宫坐在帘子后头，都听见了。' },
      { s: 'qh', e: 'sad', zh: '本宫这身子，撑不了几年了。凤印……本宫想交给一个护得住六宫的人。' },
      { s: 'qh', e: 'calm', zh: '可本宫也知道，人各有志。你说——往后，你想做什么？' },
      CHOICE_FINAL,
      { ending: 'auto' },
    ],
  },
];

// ---------- 结局（尾声演出）----------
const ENDINGS = {
  // 坏结局：第六章 wit6 = 0 时由第六章直接触发
  cold: { title: '冷宫残梦', en: 'The Cold Palace', run: [
    // 进冷宫的只有自己和小桃：同行的人都不在身边（结局后会还原第六章开头的存档）
    { leave: 'tang' }, { leave: 'ying' }, { leave: 'ai' },
    { map: 'lenggong', at: ['door', 0, 1.2], face: 0 },
    { mood: 'sad' },
    { npc: 'tao', at: ['door', 1.2, 1.4], face: -1.57 },
    { nar: '冷宫的雪，一年比一年下得早。' },
    { s: 'tao', e: 'calm', zh: '娘娘，炭又潮了……奴婢再生一回火。' },
    { me: true, e: 'calm', zh: '不急。来，昨天那一页，读到哪儿了？' },
    { s: 'tao', e: 'calm', en: L('"Every word you learn is a door."', '"Every word you learn is a door that no one can lock."', '"Every word you learn is a door, and no wall in the world can lock it."'), zh: '（捧着书，念得一字不差）「你学会的每一个字，都是一扇门——世上没有哪堵墙锁得住它。」' },
    { s: 'tao', e: 'sad', zh: '娘娘，这是最后一本了。……咱们，从头再读一遍？' },
    { npc: 'ai', at: 'gate', face: PI }, { walk: 'ai', to: ['door', -1.2, 2.4], greet: 1 },
    { s: 'ai', e: 'calm', zh: '老身老得快走不动了，还是来了。' },
    { s: 'ai', e: 'calm', zh: '同文馆开馆了。头一天，来了三百多人——有王府的格格，也有挑水的丫头。' },
    { s: 'ai', e: 'sad', zh: '门口的匾是皇上亲笔，两个字：「同文」。皇上说，这两个字，是看了慈宁宫那桩信案的供状才想起来的。' },
    { me: true, e: 'calm', zh: '……那就好。那封信，总算没白写。' },
    { if: 'tang6=betray', then: [{ s: 'ai', e: 'sad', zh: '咸福宫那位，每年入冬都托人往这儿送炭。她不许人说，是她送的。' }] },
    { s: 'ai', e: 'stern', zh: '翊坤宫那位，如今风光得很。可皇上回銮以后，再没踏进过翊坤宫的门。' },
    { s: 'tao', e: 'happy', zh: '娘娘，雪停了。' },
    { me: true, e: 'calm', zh: '小桃，把门口的雪扫一扫。明天起，教你写信。' },
    { s: 'tao', e: 'surprised', zh: '写给谁呀？' },
    { me: true, e: 'calm', en: L('To anyone who can read.', 'To anyone who can read it.', 'To anyone who will one day read it.'), zh: '写给外头的人。总有一天，会有人读到的。' },
    { nar: '冷宫的门关着。可门缝里，传出两个人读书的声音。' },
  ] },

  // 接了凤印，却把身边的人都推远了
  crown_alone: { title: '高处不胜寒', en: 'Lonely at the Top', run: [
    { map: 'taihe', at: 'me_stand', face: PI },
    { night: false }, { mood: 'grand' },
    { npc: 'emp', at: 'throne', face: 0 }, { npc: 'herald', at: ['terrace', 1.6, 0.4], face: 0 },
    { npc: 'official', at: 'officials_w', face: 1.57 }, { npc: 'official#2', at: 'officials_e', face: -1.57 },
    { s: 'herald', e: 'calm', zh: '册立皇后——' },
    { rank: 8 },
    { s: 'emp', e: 'calm', zh: '{ME}，接凤印。' },
    { nar: '百官山呼。凤冠很重，压得人抬不起头来。' },
    // 回到后宫时身边已经没有人了
    { leave: 'tang' }, { leave: 'ying' }, { leave: 'ai' },
    { map: 'hougong', at: 'phoenix', face: 0 },
    { night: true }, { mood: 'sad' },
    { npc: 'tao', at: ['phoenix', 1.2, 0.6], face: -1.57 },
    { s: 'tao', e: 'worried', zh: '娘娘，夜深了。奴婢给您添件衣裳。' },
    { me: true, e: 'calm', zh: '小桃，你还记得吗？从前……有人陪我在月下喝过酒。' },
    { s: 'tao', e: 'sad', zh: '……奴婢这就去请——' },
    { me: true, e: 'sad', zh: '不必了。请不来的。' },
    { if: 'tang6=betray', then: [{ s: 'tao', e: 'sad', zh: '咸福宫那边，一入夜就落了锁。棠贵人……好些年没出来走动了。' }],
      else: [{ s: 'tao', e: 'sad', zh: '棠贵人前日递了牌子要见，又托病回去了。她说……皇后娘娘忙。' }] },
    { if: 'harsh>=3', then: [{ s: 'tao', e: 'sad', zh: '宫里的人见了娘娘，都低着头走。……他们怕您。' }] },
    { if: 'yi6=harsh', then: [{ nar: '冷宫那边，再没传出过琴声。' }] },
    { me: true, e: 'calm', en: L('Then, to the moon.', 'Then — to the moon.', 'Then let us drink to the moon, since no one else will come.'), zh: '（举杯）那就……敬月亮吧。' },
    { nar: '凤冠在烛下闪着光。只是再没有人，与你月下对饮。' },
  ] },

  // 凤临天下
  crown: { title: '凤临天下', en: 'Mother of the Realm', run: [
    { map: 'taihe', at: 'me_stand', face: PI },
    { night: false }, { mood: 'grand' },
    { npc: 'emp', at: 'throne', face: 0 }, { npc: 'qh', at: ['throne', -1.6, 0.4], face: 0 }, { npc: 'dow', at: ['throne', 1.6, 0.4], face: 0 },
    { npc: 'herald', at: ['terrace', 2.4, 0.6], face: 0 },
    { npc: 'ai', at: ['me_stand', -2.2, 1.8], face: PI }, { npc: 'tao', at: ['me_stand', -1.2, 2.4], face: PI },
    { s: 'herald', e: 'calm', zh: '册立皇后——' },
    { rank: 8 },
    { s: 'qh', e: 'happy', zh: '（把凤印放进你手里）沉吧？本宫捧了十年。往后，换你了。' },
    { s: 'dow', e: 'calm', zh: '哀家这辈子，没服过几个人。凤印交到你手上——哀家放心。' },
    { s: 'emp', e: 'happy', zh: '朕的皇后，替朕听得懂天下。同文馆，就交给你主持。' },
    { if: 'tang6!=betray', then: [{ npc: 'tang', at: ['me_stand', -0.6, 1.4], face: PI }, { s: 'tang', e: 'happy', zh: '（隔着人群，冲你眨了眨眼）' }] },
    { if: 'ying5=ally|ying5=turned', then: [{ npc: 'ying', at: ['me_stand', 1, 1.6], face: PI }, { s: 'ying', e: 'smug', zh: '「皇后娘娘」——这四个字，往后我可得叫得顺口些。' }] },
    { if: 'feng4=testify', then: [{ npc: 'feng', at: ['officials_w', 1.2, -0.6], face: 1.57 }, { s: 'feng', e: 'calm', zh: '同文馆头一批译稿，下官逐字校过了。娘娘放心，一个字都没改。' }] },
    { if: 'yi6=mercy', then: [{ nar: '寿康宫送来一卷抄好的经，卷末用工工整整的英文写着一行字：Thank you.' }],
      else: [{ if: 'yi6=harsh', then: [{ nar: '穆家抄没的那年冬天，冷宫里再没传出过琴声。' }], else: [{ nar: '冷宫里的那位，听说开始学着抄经了。' }] }] },
    { map: 'hougong', at: 'phoenix', face: 0 },
    { night: true }, { mood: 'night' },
    { if: 'tang6!=betray',
      then: [
        { npc: 'tang', at: ['phoenix', -1.2, 0.8], face: 1.57 },
        { s: 'tang', e: 'happy', zh: '皇后娘娘，臣妾来讨一杯酒。' },
        { me: true, e: 'happy', zh: '姐姐再叫一声「娘娘」，这酒就不给了。' },
        { s: 'tang', e: 'happy', en: L('To us.', 'To us, and to the road ahead.', 'To us, and to every road we have yet to walk together.'), zh: '敬咱们——也敬往后的路。' },
      ],
      else: [
        { npc: 'tao', at: ['phoenix', 1.2, 0.6], face: -1.57 }, { npc: 'ai', at: ['phoenix', -1.2, 0.8], face: 1.57 },
        { s: 'ai', e: 'calm', zh: '老身不会喝酒。陪你坐坐，倒是可以。' },
        { s: 'tao', e: 'happy', en: L('To the Empress!', 'To Her Majesty the Empress!', 'To Her Majesty — who taught the whole palace to read!'), zh: '敬皇后娘娘！' },
      ] },
    { if: 'exam.9=1', then: [{ nar: '很多年以后，人们称你「太后」——一位会说好几国话的太后。' }] },
    { nar: '那年秋天，同文馆开馆。门口的匾上，是两个字：「同文」。' },
  ] },

  // 真结局：三人共理六宫，后宫有了第一所女学
  sisters: { title: '姐妹同心', en: 'Sisters', run: [
    { map: 'xuanxiu', at: 'step', face: 0 },
    { night: false }, { mood: 'day' },
    { npc: 'xiunv', at: ['line', -1.6, 0], face: PI }, { npc: 'xiunv#2', at: ['line', 0, 0.2], face: PI }, { npc: 'xiunv#3', at: ['line', 1.6, 0], face: PI },
    { npc: 'tang', at: ['step', -1.4, 0.2], face: 0 }, { npc: 'ying', at: ['step', 1.4, 0.2], face: 0 },
    { npc: 'ai', at: 'ai', face: 0.6 }, { npc: 'tao', at: 'tao', face: -0.6 },
    { nar: '又是一年。储英殿前站着一排新来的女孩子——这一回，她们不是来选秀的，是来上学的。' },
    { s: 'ying', e: 'smug', en: L('Welcome to the school! There are less rules than you think.', 'Welcome to the palace school. There are less rules here than you think.', 'Welcome to the palace school. You will find there are less rules here than you fear.'), zh: '欢迎来女学！这儿的规矩，比你们想的少。' },
    { s: 'tang', e: 'happy', zh: '（小声）妹妹，她又说 less 了。' },
    { me: true, e: 'happy', en: L('Fewer rules, sister.', '"Fewer" rules, sister.', 'Fewer rules, sister — rules can be counted.'), zh: '（笑）是 fewer。' },
    { s: 'ying', e: 'angry', zh: '……当着学生的面，给我留点面子！' },
    { s: 'xiunv#2', e: 'surprised', zh: '娘娘，听说……您当年，也是在这儿殿选的？' },
    { me: true, e: 'calm', zh: '是啊。那天艾嬷嬷就站在那儿，跟我说了一句话。' },
    { s: 'ai', e: 'calm', zh: '「宫里的路，一个人走太险。往后寻个合得来的姐妹，互相照应着。」……老身说过这话？' },
    { me: true, e: 'happy', zh: '说过。我照做了——还多寻了一个。' },
    { s: 'tao', e: 'happy', zh: '女学第一课！学生小桃，给新同学念一段——' },
    { s: 'tao', e: 'calm', en: L('"Every girl here can learn. Every girl here can read."', '"Every girl here can learn, and every girl here will read."', '"Every girl who walks through this door will learn to read, and none shall be turned away."'), zh: '「走进这扇门的每一个女孩，都能学，都能读——谁也不会被赶出去。」' },
    { map: 'yongshou', at: ['tree', 0, 1.6], face: PI },
    { night: true }, { mood: 'night' },
    { npc: 'tang', at: ['tree', -1.2, 0.6], face: 1.57 }, { npc: 'ying', at: ['tree', 1.2, 0.6], face: -1.57 },
    { s: 'tang', e: 'happy', zh: '还记得长街那天吗？两个欺负一个，我说「不公平」——' },
    { s: 'ying', e: 'smug', zh: '那天欺负人的，是我。……现在说出来，倒有点好笑。' },
    { if: 'cui3=1', then: [{ s: 'ying', e: 'calm', zh: '翠儿让我带句话：那年的药，她一辈子记着。' }] },
    { if: 'yi6=mercy', then: [{ s: 'tang', e: 'calm', zh: '寿康宫那位，托人送来一部抄好的经。末页写着一行洋文——Thank you。' }] },
    { if: 'toast5', then: [{ s: 'ying', e: 'smug', zh: '西洋楼那年中秋，你的祝酒词，我还记着呢。今晚该轮到我了。' }] },
    { s: 'ying', e: 'calm', en: L('To us three.', 'To the three of us.', 'To the three of us — the strangest covenant this palace has ever seen.'), zh: '敬咱们三个。' },
    { s: 'tang', e: 'happy', en: L('To sisters.', 'To sisters, then and now.', 'To sisters — then, now, and always.'), zh: '敬姐妹——从前、现在，往后。' },
    { me: true, e: 'happy', en: L('To us.', 'To us, and to the girls of the school.', 'To us — and to every girl who will walk through that door.'), zh: '敬咱们——也敬每一个将要走进那扇门的女孩。' },
    { nar: '月亮很圆。这宫里的路，再也不是一个人走了。' },
  ] },

  // 执掌同文馆
  college: { title: '译通天下', en: 'Words Without Borders', run: [
    { map: 'xuanxiu', at: 'step', face: 0 },
    { night: false }, { mood: 'day' },
    { nar: '同文馆借储英殿开课。当年秀女们站着候选的地方，摆满了书案。' },
    { npc: 'student', at: ['line', -2, 0], face: PI }, { npc: 'xiunv', at: ['line', -0.6, 0.2], face: PI }, { npc: 'tao', at: ['line', 0.8, 0], face: PI }, { npc: 'official', at: ['line', 2.2, 0.2], face: PI },
    { npc: 'ai', at: ['step', -2, 0.6], face: 0.6 },
    { if: 'feng4=testify', then: [{ npc: 'feng', at: ['step', 2, 0.6], face: -0.6 }, { s: 'feng', e: 'calm', zh: '今日这一课：一个字，怎么译才对。我……先从自己译错过的字讲起。' }] },
    { npc: 'zhang', at: ['step', 3, -0.4], face: -0.6 },
    { s: 'zhang', e: 'calm', zh: '老夫讲经，你讲洋文。先认得自己的根，再去认别人的字——这话，老夫说到做到。' },
    { me: true, e: 'calm', en: L('Good morning, everyone. Today, we read.', 'Good morning, everyone. Today, we begin to read.', 'Good morning. Today we begin, and none of you will leave this hall the same.'), zh: '早。今天，我们开始读书。' },
    { s: 'tao', e: 'happy', zh: '（举手）先生！学生小桃，想先念一段！' },
    { me: true, e: 'happy', zh: '……念吧。' },
    { s: 'tao', e: 'calm', en: L('"Once, I could not read a single word."', '"Once, I could not read a single word. Now I read letters for the court."', '"Once, I could not read a single word. Now I read the letters that decide the fates of nations."'), zh: '「从前，我一个字也不认得。如今，我替朝廷读信。」' },
    { s: 'ai', e: 'sad', zh: '（别过脸去）……这丫头。' },
    { nar: '三年后，同文馆第一届结业。小桃成了本朝第一位女通事，随使团去了广州。' },
    { if: 'ash7=warm', then: [{ nar: '艾希沃思夫人每个月都从伦敦寄一封信来。同文馆的学生们，抢着读。' }] },
    { s: 'tao', e: 'happy', en: L('Thank you, teacher.', 'Thank you, teacher. For every word.', 'Thank you, teacher — for every single word.'), zh: '谢谢先生——教会我的每一个字。' },
    { nar: '你站在储英殿前。当年你在这里答第一道题；如今，这里坐满了要答题的人。' },
  ] },

  // 远渡重洋
  voyage: { title: '远渡重洋', en: 'Across the Sea', run: [
    { map: 'yingtai', at: 'pier', face: 0 },
    { night: false }, { mood: 'grand' },
    { npc: 'env', at: ['boat', -1, -0.8], face: PI }, { npc: 'ash', at: ['boat', 0.4, -1], face: PI }, { npc: 'lily', at: ['boat', 0.9, 0.1], face: PI }, // already aboard: the pier's east side holds the gifts
    { npc: 'tao', at: ['pier', -1.2, -0.6], face: 0 }, { npc: 'herald', at: ['pier', 0, -2.2], face: 0 },
    { nar: '开春，瀛台码头。从这里上船，沿运河南下，再换大船出海。' },
    { s: 'herald', e: 'calm', zh: '皇上有旨：着{ME}以钦差女官之身，随英吉利使团出洋，考察各国文字、学堂，三年为期。' },
    { s: 'lily', e: 'happy', en: L('Hurry! The boat is leaving!', 'Hurry up! The boat is about to leave!', "Do hurry! The boat won't wait, not even for you!"), zh: '快点儿！船要开啦！' },
    { s: 'ash', e: 'happy', en: L('You will love England. I promise.', 'You will love England, I promise. And England will love you.', 'England will adore you, my dear — and you, I think, will come to love her.'), zh: '你会喜欢英格兰的，我保证。英格兰也会喜欢你。' },
    { if: 'tang6!=betray', then: [{ npc: 'tang', at: ['pier', -1.2, 0.2], face: 0.3 }, { s: 'tang', e: 'sad', zh: '到了那边，记得写信。用英文写——我看得懂了。' }] },
    { if: 'ying5=ally|ying5=turned', then: [{ npc: 'ying', at: ['pier', 0.7, 0.2], face: -0.3 }, { s: 'ying', e: 'smug', zh: '替我看看伦敦的商行。回来告诉我，他们的账，有没有咱们十三行算得清楚。' }] },
    { s: 'tao', e: 'happy', zh: '娘娘去哪儿，奴婢就去哪儿。……奴婢连洋文都学会了，还怕什么海！' },
    { s: 'env', e: 'calm', en: L('Welcome aboard, my lady.', 'Welcome aboard, my lady — the first envoy from your Inner Court.', 'Welcome aboard, my lady. The first envoy your court has ever sent to us — it is an honour.'), zh: '欢迎登船，女官大人——贵国派来的第一位女使。' },
    { me: true, e: 'happy', en: L('Thank you. Let us go.', 'Thank you. Shall we?', 'Thank you, Sir Edmund. Shall we?'), zh: '谢谢。我们走吧。' },
    { s: 'lily', e: 'happy', en: L('Goodbye, palace! Hello, sea!', 'Goodbye, palace! Hello, sea!', 'Farewell, palace! Hello, sea!'), zh: '再见啦，宫殿！你好呀，大海！' },
    { nar: '船离了岸。莉莉在甲板上拼命挥手，岸上的人越来越小。' },
    { nar: '那一年，你成了第一位出使西洋的女官。行李里有一本书——同文馆的第一本课本。' },
  ] },

  // 宠辱不惊
  quiet: { title: '宠辱不惊', en: 'Serene', run: [
    { map: 'yongshou', at: ['hall', 0, 1.2], face: 0 },
    { night: false }, { mood: 'day' },
    { npc: 'tao', at: ['hall', -1.4, 0.8], face: 0 }, { npc: 'ai', at: ['tree', 0.8, 0.8], face: 0 },
    { nar: '又是一个寻常的早晨。永寿宫的海棠开了。' },
    { s: 'tao', e: 'happy', zh: '娘娘，各宫的账册都送来了，奴婢按日子理好了。' },
    { s: 'tao', e: 'happy', zh: '还有……奴婢今早用英文给艾希沃思夫人回了信。您帮奴婢看看？' },
    { letter: '小桃写的信', text: L('Dear Lady Ashworth,\nThe flowers are open. My lady is well.\nI can write letters now!\n— Xiaotao', 'Dear Lady Ashworth,\nThe begonias in Yongshou Palace are in bloom, and my lady is well.\nI am writing this letter all by myself!\n— Xiaotao', 'Dear Lady Ashworth,\nThe begonias of Yongshou Palace are in full bloom, and my lady is in excellent health.\nYou will notice that I have written this entirely on my own.\n— Xiaotao'), hint: '看看，有没有错字？' },
    { me: true, e: 'happy', zh: '一个错字也没有。' },
    { s: 'ai', e: 'calm', zh: '协理六宫，管着账，教着丫头，喝着茶——这日子，老身看着都眼馋。' },
    { me: true, e: 'calm', zh: '凤印也好，同文馆也好，出洋也好……都有人去做。总得有人，守着这里。' },
    { if: 'tang6!=betray', then: [{ npc: 'tang', at: 'gate', face: PI }, { walk: 'tang', to: ['start', 0, -1], greet: 1 }, { s: 'tang', e: 'happy', zh: '妹妹！御花园的荷花开了，去不去？' }] },
    { if: 'yi6=mercy', then: [{ nar: '寿康宫偶尔送来一卷抄好的经。你也偶尔回一张字条——用英文写。' }] },
    { nar: '宫里太平。你在永寿宫，宠辱不惊，一年又一年。' },
  ] },
};

export default {
  id: 'fin', no: 7, title: '同文', en: 'One Language Under Heaven', map: 'taihe', maps: ['yongshou', 'taihe', 'hougong'], to: 8,
  intro: '同文馆要开了，章程要签了，太和殿上要你用两种语言说话。可最后的暗算，藏在一纸章程的字缝里。',
  teaser: '全剧终。结局图鉴里，还有别的路在等你。',
  npcs: { yongshou: { tao: { at: ['tree', 1, 0.8], face: 0 } } },
  idle: IDLE,
  foes: FOES, battles: BATTLES, duels: { debate: DEBATE, treaty: TREATY },
  vocab: VOCAB, grammar: GRAMMAR, fate: FATE,
  beats: BEATS,
  endings: ENDINGS,
};

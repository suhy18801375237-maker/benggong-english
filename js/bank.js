// 宫斗大富翁 · 题库与出题
import { V2, G2, T2 } from './bank_more.js';
// 全部为原创题：按《中国英语能力等级量表》(CSE) 等级和四六级、考研的常考点编写，不是真题原文。
// 难度 b 与殿选 CAT 同一量尺（CSE 1–9）；每位玩家按自己六个院的水平 θ 各自出题，目标答对率约八成。

export const DOMAINS = {
  yi: { n: '词义', tip: '看词选义', color: '#2f9e94', palaces: ['景仁宫', '承乾宫'] },
  jing: { n: '语境', tip: '句中选词', color: '#4f9a3c', palaces: ['钟粹宫', '延禧宫'] },
  fa: { n: '语法', tip: '时态、语态、一致', color: '#d39b12', palaces: ['永寿宫', '翊坤宫'] },
  ju: { n: '句法', tip: '从句、非谓语、倒装', color: '#d0662a', palaces: ['储秀宫', '启祥宫'] },
  ting: { n: '听力', tip: '听句作答', color: '#7d55bd', palaces: ['长春宫', '咸福宫'] },
  chu: { n: '产出', tip: '看中文选英文', color: '#c0392b', palaces: ['永和宫', '景阳宫'] },
};
export const DOMAIN_ORDER = ['yi', 'jing', 'fa', 'ju', 'ting', 'chu'];

// 每类题的作答时限与「速答」门槛（秒）。速答只加赏、不扣分；「从容模式」时限放宽一半。
export const TIMING = {
  yi: { limit: 20, fast: 5 }, chu: { limit: 20, fast: 5 }, jing: { limit: 25, fast: 7 },
  fa: { limit: 25, fast: 8 }, ju: { limit: 25, fast: 9 }, ting: { limit: 30, fast: 8 }, read: { limit: 75, fast: 30 },
};

// ---------- 词汇（一条生成「词义」「语境」「产出」「听力」四种题） ----------
// [等级, 词, 词性, 释义, 例句（{} 内为考词）, 干扰1, 干扰2, 干扰3, 提示]
const V = [
  [2, 'hungry', 'adj.', '饥饿的', "I skipped breakfast, so I'm really {hungry} now.", 'tall', 'clean', 'early'],
  [2, 'quiet', 'adj.', '安静的', 'Please be {quiet}. The baby is asleep.', 'loud', 'busy', 'late'],
  [2, 'borrow', 'v.', '借（入）', 'May I {borrow} your pen? I left mine at home.', 'lend', 'sell', 'grow', 'borrow 是借入，lend 是借出：lend sb sth'],
  [2, 'weather', 'n.', '天气', 'The {weather} is warm and sunny today.', 'water', 'whether', 'window'],
  [2, 'library', 'n.', '图书馆', 'You can borrow books from the school {library} for free.', 'laboratory', 'kitchen', 'playground'],
  [2, 'remember', 'v.', '记得', 'Do you {remember} the name of our first teacher?', 'repeat', 'return', 'reach'],
  [2, 'umbrella', 'n.', '雨伞', 'Take an {umbrella} with you. It may rain later.', 'envelope', 'elephant', 'eraser'],
  [2, 'carry', 'v.', '搬；携带', 'This box is too heavy for me to {carry}.', 'marry', 'copy', 'hurry'],

  [3, 'surprised', 'adj.', '惊讶的', "Nobody told her about the party, so she was {surprised} when everyone shouted 'Happy birthday!'", 'bored', 'careful', 'lazy'],
  [3, 'protect', 'v.', '保护', 'We must {protect} wild animals and their homes.', 'produce', 'predict', 'pretend'],
  [3, 'patient', 'adj.', '耐心的', 'Learning a language takes time, so be {patient} with yourself.', 'plastic', 'private', 'proud'],
  [3, 'secret', 'n.', '秘密', "Please don't tell anyone. It's a {secret}.", 'second', 'service', 'sentence'],
  [3, 'decide', 'v.', '决定', "I can't {decide} which dress to wear to the banquet.", 'divide', 'deny', 'delete'],
  [3, 'invitation', 'n.', '邀请；请柬', 'We received an {invitation} to their wedding.', 'information', 'imagination', 'introduction'],
  [3, 'pollution', 'n.', '污染', 'Cars and factories cause air {pollution} in many cities.', 'population', 'position', 'possession'],
  [3, 'advice', 'n.', '建议（不可数）', 'Can you give me some {advice} on learning English?', 'advise', 'advance', 'advantage', 'advice 是名词且不可数；advise 是动词'],
  [3, 'polite', 'adj.', '礼貌的', "It's {polite} to say 'thank you' when someone helps you.", 'rude', 'lonely', 'silly'],
  [3, 'ancient', 'adj.', '古代的；古老的', 'The Forbidden City is an {ancient} palace with a history of 600 years.', 'active', 'angry', 'annual'],
  [3, 'arrive', 'v.', '到达', 'Please call me when you {arrive} at the station.', 'arrange', 'argue', 'allow', 'arrive at 小地点，arrive in 大地方'],
  [3, 'medicine', 'n.', '药', 'Take this {medicine} three times a day after meals.', 'machine', 'magazine', 'message'],
  [3, 'nervous', 'adj.', '紧张的', 'She felt {nervous} before her first speech in front of the whole class.', 'naughty', 'narrow', 'noisy'],
  [3, 'explain', 'v.', '解释', "Could you {explain} this rule again? I don't understand it.", 'explore', 'expect', 'export'],

  [4, 'responsible', 'adj.', '负责的', 'Who is {responsible} for cleaning the classroom this week?', 'reasonable', 'respectful', 'remarkable', 'be responsible for sth'],
  [4, 'opportunity', 'n.', '机会', 'Studying abroad is a great {opportunity} to learn about other cultures.', 'opposition', 'operation', 'occupation'],
  [4, 'influence', 'n./v.', '影响', 'Her grandmother had a strong {influence} on her love of music.', 'instance', 'insurance', 'intention', 'have an influence on sth'],
  [4, 'recognize', 'v.', '认出；认可', "I didn't {recognize} her at first because she had cut her long hair.", 'recommend', 'record', 'recover'],
  [4, 'generous', 'adj.', '慷慨的', 'The Empress is {generous}: she gave silk to every servant at New Year.', 'jealous', 'nervous', 'curious'],
  [4, 'ignore', 'v.', '忽视；不理会', 'She waved at him, but he chose to {ignore} her and walked away.', 'imagine', 'improve', 'include'],
  [4, 'permission', 'n.', '许可', "You need the Empress's {permission} to leave the palace.", 'profession', 'possession', 'procession'],
  [4, 'confident', 'adj.', '自信的', 'After weeks of practice, he felt {confident} about the speaking test.', 'confidential', 'continuous', 'convenient'],
  [4, 'suggest', 'v.', '建议；暗示', 'Doctors often {suggest} drinking more water when you have a cold.', 'supply', 'succeed', 'surround', 'suggest doing sth；suggest that sb (should) do'],
  [4, 'avoid', 'v.', '避免', 'Leave home early to {avoid} the morning traffic.', 'afford', 'admire', 'allow', 'avoid doing sth'],
  [4, 'efficient', 'adj.', '高效的', 'This new machine is more {efficient}: it does the same work with less power.', 'expensive', 'emotional', 'elastic'],
  [4, 'disappointed', 'adj.', '失望的', 'We were {disappointed} that the concert was cancelled.', 'delicate', 'dependent', 'diligent'],
  [4, 'variety', 'n.', '多样；种类', 'The market sells a wide {variety} of fruit and vegetables.', 'victory', 'vacancy', 'vision', 'a (wide) variety of'],
  [4, 'emergency', 'n.', '紧急情况', 'In an {emergency}, call 120 for an ambulance.', 'emergence', 'economy', 'elevator'],
  [4, 'attitude', 'n.', '态度', 'A positive {attitude} can help you get through hard times.', 'altitude', 'aptitude', 'latitude', 'attitude 态度 · altitude 海拔 · aptitude 天资'],
  [4, 'convenient', 'adj.', '方便的', 'Online shopping is {convenient} because you can buy things at any time.', 'conventional', 'confidential', 'consistent'],
  [4, 'comfortable', 'adj.', '舒适的', 'These shoes are so {comfortable} that I can walk in them all day.', 'comparable', 'comprehensive', 'competitive'],
  [4, 'absorb', 'v.', '吸收', 'Plants {absorb} water through their roots.', 'absent', 'abuse', 'adopt'],
  [4, 'advantage', 'n.', '优势', 'Speaking two languages is a big {advantage} when looking for a job.', 'adventure', 'advertisement', 'adjustment'],
  [4, 'ashamed', 'adj.', '羞愧的', 'He felt {ashamed} after he lied to his mother and she found out.', 'asleep', 'awake', 'alike', 'be ashamed of'],

  [5, 'reluctant', 'adj.', '不情愿的', 'He was {reluctant} to lend his notes, because last time they came back torn.', 'eager', 'grateful', 'curious', 'be reluctant to do sth'],
  [5, 'sufficient', 'adj.', '足够的', "We don't have {sufficient} evidence to prove she wrote the letter.", 'efficient', 'deficient', 'proficient'],
  [5, 'emphasize', 'v.', '强调', 'Teachers often {emphasize} the importance of reading every day.', 'emerge', 'employ', 'embarrass'],
  [5, 'contribute', 'v.', '贡献；促成', 'Regular exercise can {contribute} to a longer, healthier life.', 'distribute', 'attribute', 'constitute', 'contribute to sth'],
  [5, 'inevitable', 'adj.', '不可避免的', 'With so many people sharing one kitchen, arguments were {inevitable}.', 'invisible', 'inedible', 'invaluable'],
  [5, 'negotiate', 'v.', '谈判；协商', 'The two countries spent months trying to {negotiate} a trade deal.', 'navigate', 'nominate', 'neglect'],
  [5, 'flexible', 'adj.', '灵活的', 'My working hours are {flexible}, so I can start later on Mondays.', 'fragile', 'visible', 'terrible'],
  [5, 'maintain', 'v.', '维持；保养', "It's hard to {maintain} a balance between work and family.", 'remain', 'complain', 'explain'],
  [5, 'anxious', 'adj.', '焦虑的', "She was {anxious} about the results and couldn't sleep all night.", 'ambitious', 'anonymous', 'ancient', 'be anxious about'],
  [5, 'distinguish', 'v.', '区分', 'Can you {distinguish} between British and American accents?', 'extinguish', 'distribute', 'disturb', 'distinguish between A and B'],
  [5, 'sympathy', 'n.', '同情', 'We all felt deep {sympathy} for the family who lost their home in the fire.', 'symphony', 'symbol', 'symptom'],
  [5, 'abandon', 'v.', '放弃；抛弃', 'Because of the storm, they had to {abandon} the trip halfway.', 'abound', 'absorb', 'attach'],
  [5, 'considerable', 'adj.', '相当大的', 'The new bridge will save a {considerable} amount of time for drivers.', 'considerate', 'conscious', 'consecutive', 'considerable 相当多的 · considerate 体贴的'],
  [5, 'evaluate', 'v.', '评估', "Teachers {evaluate} students' progress through regular tests.", 'evacuate', 'evaporate', 'elevate'],
  [5, 'priority', 'n.', '优先事项', 'Safety is our top {priority}; everything else comes second.', 'property', 'prosperity', 'popularity'],
  [5, 'reliable', 'adj.', '可靠的', "He always keeps his promises; he's a very {reliable} friend.", 'removable', 'relevant', 'reluctant'],
  [5, 'tend', 'v.', '倾向于', 'People {tend} to spend more when they shop while hungry.', 'intend', 'pretend', 'attend', 'tend to do sth'],
  [5, 'exhausted', 'adj.', '精疲力竭的', 'After the twelve-hour shift, the nurse was completely {exhausted}.', 'excited', 'exhaustive', 'explicit'],
  [5, 'bother', 'v.', '打扰；烦扰', 'Sorry to {bother} you, but could you tell me the way to the station?', 'bathe', 'borrow', 'bounce'],
  [5, 'accurate', 'adj.', '准确的', 'The weather forecast was {accurate}: it rained exactly as predicted.', 'accustomed', 'accidental', 'abundant'],
  [5, 'alternative', 'n./adj.', '替代选择', 'If the train is full, the bus is a cheap {alternative}.', 'alteration', 'alliance', 'allowance'],
  [5, 'guarantee', 'v./n.', '保证', 'Hard work does not {guarantee} success, but it certainly helps.', 'guard', 'glance', 'govern'],

  [6, 'meticulous', 'adj.', '一丝不苟的', 'She is {meticulous} about her work and checks every number twice.', 'ridiculous', 'miraculous', 'marvellous'],
  [6, 'ambiguous', 'adj.', '模棱两可的', 'The letter was {ambiguous}: it could be read as a warning or as a threat.', 'ambitious', 'anonymous', 'abundant'],
  [6, 'compromise', 'n./v.', '妥协', 'Neither side would give way, so in the end they reached a {compromise}.', 'promise', 'complement', 'comprehension', 'reach a compromise'],
  [6, 'undermine', 'v.', '暗中破坏；削弱', 'Spreading rumours about her will only {undermine} trust in the whole palace.', 'underline', 'undertake', 'undergo'],
  [6, 'scrutiny', 'n.', '仔细审查', 'Every word of the treaty came under close {scrutiny}.', 'security', 'curiosity', 'scenery', 'come under scrutiny'],
  [6, 'reconcile', 'v.', '和解；调和', 'It took years for the two sisters to {reconcile} after the quarrel.', 'reconstruct', 'reconsider', 'reclaim'],
  [6, 'inherent', 'adj.', '固有的', 'Every investment carries some {inherent} risk.', 'coherent', 'incoherent', 'inhabited'],
  [6, 'alleviate', 'v.', '减轻；缓解', 'The new subway line should {alleviate} traffic jams in the city centre.', 'accelerate', 'aggravate', 'allocate', 'alleviate 缓解 ↔ aggravate 加剧'],
  [6, 'prevalent', 'adj.', '普遍的；流行的', 'Short videos have become {prevalent} among young people.', 'relevant', 'prudent', 'pregnant'],
  [6, 'deteriorate', 'v.', '恶化', 'Without treatment, his condition began to {deteriorate} quickly.', 'determine', 'decorate', 'dominate'],
  [6, 'coherent', 'adj.', '连贯的；条理清楚的', 'Her essay was well organized and {coherent} from start to finish.', 'inherent', 'adherent', 'corrosive'],
  [6, 'hinder', 'v.', '阻碍', 'Heavy snow may {hinder} the rescue work.', 'wander', 'hover', 'linger'],
  [6, 'vulnerable', 'adj.', '易受伤害的', 'Old people and children are more {vulnerable} to the flu.', 'valuable', 'variable', 'venerable', 'be vulnerable to'],
  [6, 'plausible', 'adj.', '貌似合理的', 'Her excuse sounded {plausible}, so nobody questioned it.', 'plentiful', 'playful', 'pitiful'],
  [6, 'obsolete', 'adj.', '过时的；淘汰的', 'Typewriters became {obsolete} once computers arrived.', 'absolute', 'obstinate', 'obvious'],
  [6, 'compensate', 'v.', '补偿；弥补', 'Nothing can {compensate} for the loss of a friend.', 'complicate', 'concentrate', 'compete', 'compensate for'],
  [6, 'elaborate', 'v./adj.', '详细说明；精心制作的', 'Could you {elaborate} on your plan? I need more details.', 'evaporate', 'eliminate', 'escalate', 'elaborate on sth'],
  [6, 'resilient', 'adj.', '有韧性的', 'Children are often surprisingly {resilient} and recover quickly from setbacks.', 'reluctant', 'resident', 'relevant'],
  [6, 'allocate', 'v.', '分配', 'The school will {allocate} more money to the library next year.', 'locate', 'allege', 'alleviate'],
  [6, 'eliminate', 'v.', '消除；淘汰', 'The new rules aim to {eliminate} cheating in exams.', 'illuminate', 'estimate', 'imitate'],

  [7, 'candid', 'adj.', '坦率的', "Thank you for your {candid} feedback; I'd rather hear the truth.", 'candied', 'timid', 'splendid'],
  [7, 'ubiquitous', 'adj.', '无处不在的', 'Smartphones are now {ubiquitous}; you see them everywhere.', 'ambiguous', 'unanimous', 'iniquitous'],
  [7, 'pragmatic', 'adj.', '务实的', "Instead of arguing about ideals, let's take a {pragmatic} approach and solve the problem.", 'dramatic', 'dogmatic', 'problematic'],
  [7, 'eloquent', 'adj.', '雄辩的；有口才的', 'Her {eloquent} speech moved the whole court to tears.', 'elastic', 'eligible', 'elusive'],
  [7, 'complacent', 'adj.', '自满的', "Don't become {complacent} just because you passed the first test; the next one is harder.", 'compliant', 'complicated', 'complimentary'],
  [7, 'scrupulous', 'adj.', '严谨的；一丝不苟的', 'A {scrupulous} accountant, she never let a single error pass.', 'scandalous', 'scattered', 'spurious'],
  [7, 'exacerbate', 'v.', '使恶化', 'Shouting at him will only {exacerbate} the conflict.', 'exonerate', 'extricate', 'exhilarate'],
  [7, 'superficial', 'adj.', '肤浅的；表面的', 'Their friendship was {superficial}; they only talked about clothes and gossip.', 'superstitious', 'supernatural', 'superior'],
  [7, 'nuance', 'n.', '细微差别', 'A good translator notices every {nuance} of tone in the original.', 'nuisance', 'novice', 'notion'],
  [7, 'tentative', 'adj.', '暂定的；试探性的', 'We have a {tentative} plan to meet on Friday, but it may change.', 'attentive', 'tenacious', 'talkative'],
  [7, 'deter', 'v.', '阻止；威慑', 'High fines are meant to {deter} people from littering.', 'defer', 'detect', 'detest', 'deter sb from doing sth'],
  [7, 'benevolent', 'adj.', '仁慈的', 'The {benevolent} Empress Dowager pardoned the young maid.', 'malevolent', 'belligerent', 'redundant'],

  [8, 'obsequious', 'adj.', '谄媚的', 'The {obsequious} eunuch agreed with everything, bowing lower each time.', 'obstinate', 'oblivious', 'obscure'],
  [8, 'perfunctory', 'adj.', '敷衍的', "Her apology was {perfunctory}; she didn't even look up from her tea.", 'perpetual', 'pertinent', 'perceptive'],
  [8, 'insinuate', 'v.', '含沙射影地暗示', 'Are you trying to {insinuate} that I stole the hairpin?', 'instigate', 'insulate', 'inaugurate'],
  [8, 'equivocal', 'adj.', '模棱两可的', 'His {equivocal} answer left everyone unsure whether he agreed.', 'equitable', 'eventful', 'evocative'],
  [8, 'magnanimous', 'adj.', '宽宏大量的', 'In victory she was {magnanimous}, and even thanked her rival.', 'malicious', 'monotonous', 'meticulous'],
  [8, 'surreptitious', 'adj.', '偷偷摸摸的', "She cast a {surreptitious} glance at the letter on the Empress's desk.", 'superstitious', 'surplus', 'sumptuous'],
];

// ---------- 语法（fa）与句法（ju）：[id, 等级, 院, 题干, [正确, 干扰…], 解析] ----------
const G = [
  ['g01', 2, 'fa', 'She ___ to school by bus every day.', ['goes', 'go', 'going', 'gone'], '主语是第三人称单数，一般现在时动词加 -s / -es。'],
  ['g02', 3, 'fa', 'Look! The children ___ in the garden.', ['are playing', 'play', 'played', 'have played'], 'Look! 提示动作此刻正在进行，用现在进行时。'],
  ['g03', 3, 'fa', 'I ___ my homework when my mother came home yesterday.', ['was doing', 'did', 'am doing', 'have done'], '过去某一时刻正在进行的动作用过去进行时；when 引出那个短暂动作。'],
  ['g04', 3, 'fa', 'There ___ some milk in the bottle.', ['is', 'are', 'be', 'been'], 'milk 不可数，There be 句型的 be 与后面的名词一致，用 is。'],
  ['g05', 4, 'fa', 'I ___ in this city since 2020.', ['have lived', 'lived', 'live', 'am living'], 'since + 过去时间点，表示持续到现在，用现在完成时。'],
  ['g06', 4, 'fa', 'The letter ___ by the Empress herself last night.', ['was written', 'wrote', 'has written', 'is written'], '信是「被写」，用被动；last night 是过去时间，所以是 was written。'],
  ['g07', 4, 'fa', 'Neither the maids nor the cook ___ seen the missing jade.', ['has', 'have', 'are', 'were'], 'neither…nor… 连接两个主语时，谓语和离它最近的主语一致：the cook 是单数。'],
  ['g08', 4, 'fa', 'If it ___ tomorrow, the garden party will be moved indoors.', ['rains', 'will rain', 'rained', 'would rain'], '条件状语从句「主将从现」：主句用将来时，if 从句用一般现在时。'],
  ['g09', 4, 'fa', 'You ___ have told her the secret. Now everyone knows!', ["shouldn't", "mustn't", "can't", "wouldn't"], "shouldn't have done = 本不该做却做了，带责备语气。"],
  ['g10', 4, 'fa', 'By the time we got to the palace, the ceremony ___.', ['had already begun', 'has already begun', 'already begins', 'would begin'], 'by the time + 过去时：在过去某时之前已完成，用过去完成时。'],
  ['g11', 5, 'fa', 'By the end of next month, we ___ this project.', ['will have finished', 'will finish', 'have finished', 'finished'], 'by + 将来时间点：到那时已完成，用将来完成时。'],
  ['g12', 5, 'fa', 'The number of students who choose to study abroad ___ increasing.', ['is', 'are', 'have been', 'were'], 'the number of + 复数名词，中心词是 number，谓语用单数；a number of 才用复数。'],
  ['g13', 5, 'fa', 'Each of the girls ___ given a silk fan at the banquet.', ['was', 'were', 'are', 'have been'], 'each of + 复数名词作主语，谓语用单数。'],
  ['g14', 5, 'fa', "It's high time we ___ something about the noise.", ['did', 'do', 'will do', 'have done'], "It's (high) time (that) sb did…：用过去式表示「早该做了」，是虚拟语气。"],
  ['g15', 5, 'fa', 'I would rather you ___ the truth to the Empress tomorrow.', ['told', 'telling', 'will tell', 'had told'], 'would rather + 从句：对现在或将来的愿望用过去式。'],
  ['g16', 5, 'fa', 'Had I known about the plan, I ___ you.', ['would have warned', 'would warn', 'will warn', 'had warned'], '省略 if 的倒装：Had I known = If I had known，与过去事实相反，主句用 would have done。'],
  ['g17', 6, 'fa', 'It is essential that every candidate ___ the rules before the exam.', ['read', 'reading', 'will read', 'to read'], 'It is essential / important / necessary that…，从句用 (should) + 动词原形。'],
  ['g18', 6, 'fa', 'Not only the students but also their teacher ___ excited about the trip.', ['was', 'were', 'are', 'have been'], 'not only…but also… 连接主语时就近一致：their teacher 是单数。'],
  ['g19', 6, 'fa', 'He insisted that he ___ the money; he had found it on the floor.', ['had not stolen', 'should not steal', 'not steal', 'would not steal'], 'insist 表示「坚持说（某事是事实）」时，从句用陈述语气，不用虚拟；表示「坚决要求」时才用 (should) do。'],
  ['g20', 6, 'fa', 'Thank you so much! Without your help, we ___ the task on time last week.', ['could not have finished', 'could not finish', 'cannot finish', 'had not finished'], 'without 引出含蓄条件，与过去事实相反，用 could / would have done。'],
  ['g21', 6, 'fa', 'If he had taken my advice then, he ___ in trouble now.', ["wouldn't be", "wouldn't have been", "won't be", "isn't"], '错综条件句：if 从句与过去事实相反，主句与现在事实相反（看 now），用 would do。'],
  ['g22', 7, 'fa', 'Should you need any help, ___ hesitate to contact me.', ["don't", 'not', "won't", "didn't"], 'Should you need… 是省略 if 的倒装条件句；主句是祈使句 Don’t hesitate…。'],
  ['g23', 7, 'fa', 'The suggestion that the meeting ___ postponed was rejected.', ['be', 'being', 'would', 'to be'], 'suggestion that… 的同位语从句用 (should) + 动词原形：(should) be postponed。'],
  ['g24', 7, 'fa', 'It is the first time that I ___ such a magnificent palace.', ['have seen', 'saw', 'see', 'had seen'], 'It is the first time that… 从句用现在完成时；若主句是 It was，从句用过去完成时。'],

  ['g25', 2, 'fa', 'There ___ two cats under the table.', ['are', 'is', 'am', 'be'], 'two cats 是复数，用 There are。'],
  ['g26', 2, 'fa', 'My father ___ tea every morning.', ['drinks', 'drink', 'drinking', 'is drink'], '主语 my father 是第三人称单数，一般现在时动词加 -s。'],
  ['g27', 3, 'fa', 'We ___ to the Great Wall last summer.', ['went', 'go', 'goes', 'have gone'], 'last summer 是过去时间，用一般过去时。'],
  ['g28', 3, 'fa', 'Listen! Someone ___ at the door.', ['is knocking', 'knocks', 'knocked', 'knock'], 'Listen! 提示此刻正在发生，用现在进行时。'],
  ['g29', 3, 'fa', 'This palace is ___ than that one.', ['bigger', 'big', 'biggest', 'more big'], '有 than，用比较级；big 双写 g 加 -er。'],
  ['g30', 3, 'fa', "I'm going to ___ my grandma this weekend.", ['visit', 'visiting', 'visited', 'visits'], 'be going to 后接动词原形。'],

  ['j01', 3, 'ju', 'This is the girl ___ helped me find the lost hairpin.', ['who', 'which', 'whom', 'whose'], '先行词是人，在从句中作主语，用 who。'],
  ['j02', 3, 'ju', "I don't know ___ she will come tomorrow.", ['whether', 'that', 'what', 'which'], '宾语从句表示「是否」，用 whether 或 if。'],
  ['j03', 4, 'ju', 'The palace ___ the Emperor lives is in the north.', ['where', 'which', 'who', 'what'], '先行词是地点，在从句中作地点状语，用 where（= in which）。'],
  ['j04', 4, 'ju', '___ the news, she burst into tears.', ['Hearing', 'Heard', 'To hear', 'Being heard'], 'she 与 hear 是主动关系，两个动作几乎同时，用现在分词作状语。'],
  ['j05', 4, 'ju', 'Do you know ___?', ['where the Empress lives', 'where does the Empress live', 'where lives the Empress', 'the Empress lives where'], '宾语从句用陈述语序：疑问词 + 主语 + 谓语。'],
  ['j06', 4, 'ju', 'The Emperor enjoyed ___ to the music box.', ['listening', 'to listen', 'listen', 'listened'], 'enjoy 后面接动名词 doing。'],
  ['j07', 5, 'ju', '___ in the 15th century, the Forbidden City has a history of about 600 years.', ['Built', 'Building', 'Having built', 'To build'], '紫禁城是「被建造」的，用过去分词作状语。'],
  ['j08', 5, 'ju', 'It was not until midnight ___ she finished the embroidery.', ['that', 'when', 'before', 'then'], 'It was not until… that… 是强调句型，that 不能换。'],
  ['j09', 5, 'ju', 'The reason ___ she was late is that her sedan chair broke down.', ['why', 'because', 'which', 'what'], 'reason 后的定语从句里缺原因状语，用 why；后半句是 The reason… is that…，不用 because。'],
  ['j10', 5, 'ju', 'She has two sisters, both of ___ are good at music.', ['whom', 'them', 'who', 'which'], '非限制性定语从句，介词 of 后指人用 whom；用 them 就成了两个句子却没有连词。'],
  ['j11', 5, 'ju', '___ is known to all, practice makes perfect.', ['As', 'What', 'It', 'That'], 'As is known to all 是 as 引导的非限制性定语从句，指代后面整个主句。'],
  ['j12', 5, 'ju', 'She sat by the window, ___ the letter again and again.', ['reading', 'read', 'reads', 'was reading'], '伴随状语：she 主动读信，且与 sat 同时进行，用现在分词。'],
  ['j13', 5, 'ju', '___ his illness, he insisted on attending the ceremony.', ['Despite', 'Although', 'However', 'Because of'], 'Despite 是介词，后接名词；Although 后要接从句；按句意是让步，不是原因。'],
  ['j14', 6, 'ju', 'Hardly ___ the hall when the music stopped.', ['had she entered', 'she had entered', 'did she enter', 'she entered'], 'Hardly…when… 中 Hardly 位于句首要部分倒装，常配过去完成时。'],
  ['j15', 6, 'ju', 'The book is said ___ into more than 30 languages.', ['to have been translated', 'to translate', 'to be translating', 'translating'], 'be said to have been done：翻译这件事已经完成，且书是被翻译的。'],
  ['j16', 6, 'ju', 'Only when she reached the gate ___ that the key was missing.', ['did she realize', 'she realized', 'she did realize', 'realized she'], 'Only + 状语从句放在句首，主句要部分倒装。'],
  ['j17', 6, 'ju', 'Weather ___, the garden party will be held on Sunday.', ['permitting', 'permitted', 'to permit', 'permits'], '独立主格结构：weather 与 permit 是主动关系，用 permitting。'],
  ['j18', 6, 'ju', 'What surprised everyone was ___ the quiet maid had written the letter.', ['that', 'what', 'which', 'whether'], '表语从句内容完整、不缺成分，也没有「是否」的意思，用 that。'],
  ['j19', 6, 'ju', 'Not until the envoy left ___ the truth.', ['did the Emperor learn', 'the Emperor learned', 'learned the Emperor', 'the Emperor did learn'], 'Not until… 放在句首，主句部分倒装。'],
  ['j20', 7, 'ju', 'Little ___ that the letter would change her fate.', ['did she know', 'she knew', 'she did know', 'knew she'], '否定词 Little 位于句首，句子部分倒装。'],
  ['j21', 7, 'ju', 'So quietly ___ that nobody noticed her leave.', ['did she move', 'she moved', 'moved she', 'she did move'], 'So + 副词放在句首（so…that… 结构），主句部分倒装。'],
  ['j22', 7, 'ju', '___ to the palace earlier, she would have seen the ceremony.', ['Had she come', 'If she came', 'Should she come', 'Were she to come'], '与过去事实相反的虚拟条件，省略 if 后倒装：Had she come = If she had come。'],
  ['j23', 7, 'ju', 'The jade, ___ value was beyond words, was a gift from the Emperor.', ['whose', 'which', 'of which', 'its'], '关系词在从句中作定语修饰 value，用 whose；若用 of which 要写成 the value of which。'],
  ['j24', 6, 'ju', 'She is not the timid girl ___ she used to be.', ['that', 'whom', 'whose', 'what'], '先行词在从句中作表语时，关系代词用 that（常可省略）；有了先行词就不能再用 what。'],
  ['j25', 2, 'ju', '___ do you go to school? — By bike.', ['How', 'What', 'Where', 'When'], '回答是 By bike（方式），所以用 How 提问。'],
  ['j26', 2, 'ju', "Don't ___ late for class.", ['be', 'is', 'are', 'being'], '否定祈使句：Don’t + 动词原形，be late = 迟到。'],
  ['j27', 3, 'ju', 'Thank you for ___ me.', ['helping', 'help', 'to help', 'helped'], '介词 for 后面接动名词 doing。'],
  ['j28', 3, 'ju', "It's too cold ___ go outside.", ['to', 'for', 'that', 'so'], 'too + 形容词 + to do：太……而不能……'],
  ['j29', 3, 'ju', 'Please tell me ___ to get to the palace.', ['how', 'what', 'which', 'why'], '疑问词 + to do：how to get to = 怎么去。'],
  ['j30', 4, 'ju', 'I have a friend ___ father is a doctor.', ['whose', 'who', 'which', 'that'], '关系词修饰 father，表示「谁的」，用 whose。'],
];

// ---------- 听力：[id, 等级, 录音, 题干, [正确, 干扰…], 解析] ----------
const T = [
  ['t01', 2, 'What time is it now?', '听到问题，最恰当的回答是：', ["It's half past ten.", "It's Monday.", "It's very far.", "It's mine."], '问几点钟，答具体时刻。'],
  ['t02', 2, 'Would you like some tea?', '听到问题，最恰当的回答是：', ['Yes, please.', 'Yes, I would like.', "No, I don't.", 'I like tea.'], '别人请你喝茶，接受时说 Yes, please. / Yes, I’d love some.'],
  ['t03', 3, 'Where is the nearest bus stop?', '听到问题，最恰当的回答是：', ["It's just around the corner.", "It's number 12.", 'By bus.', 'Yes, it is near.'], '问地点，答位置。'],
  ['t04', 3, 'Could you open the window, please?', '听到请求，最恰当的回答是：', ['Sure, no problem.', 'Yes, I could.', 'It was open yesterday.', "You're welcome."], '答应请求说 Sure / Certainly；Yes, I could 只是在说「我有能力」。'],
  ['t05', 3, 'How long have you been learning English?', '听到问题，最恰当的回答是：', ['For about five years.', 'Since five years.', 'Five years ago.', 'In five years.'], 'How long 问持续多久，答 For + 一段时间；since 后接时间点。'],
  ['t06', 4, 'Do you mind if I sit here?', '听到问题，表示同意应回答：', ['Not at all. Please go ahead.', 'Yes, sit down, please.', 'Yes, I do. Thank you.', 'Never mind.'], 'Do you mind…? 是问「你介意吗」，同意要说 Not at all / No, go ahead；答 Yes 是介意。'],
  ['t07', 4, "I'm afraid I can't make it to the banquet tonight.", '听到这句，最恰当的回答是：', ["That's a pity. Maybe next time.", "Don't be afraid.", 'Congratulations!', 'Yes, you can make it.'], "make it = 能赶到、来得了；对方推辞时表示遗憾。I'm afraid 是委婉，不是真的害怕。"],
  ['t08', 4, 'Thank you so much for your help.', '听到这句，最恰当的回答是：', ['My pleasure.', 'Never mind.', "That's all right, sorry.", "Don't thank me, please."], '回应感谢用 My pleasure / You’re welcome；Never mind 是回应道歉的。'],
  ['t09', 5, "Why don't we take a break and get some fresh air?", '听到这句，最恰当的回答是：', ["Good idea. Let's go.", "Because I'm busy.", "We don't take it.", "I don't know why."], "Why don't we…? 是在提建议，不是问原因。"],
  ['t10', 5, "I can't believe she said that to the Empress!", '听到这句，最恰当的回答是：', ['I know. It was really rude.', 'I believe in her.', "Yes, she can't.", 'She said nothing.'], "I can't believe… 表示震惊或不满，附和对方即可。"],
  ['t11', 5, "You look exhausted. Didn't you sleep last night?", '听到这句，最恰当的回答是：', ['Not really. I stayed up preparing for the test.', "Yes, I'm very excited.", "No, I'm not tired at all.", 'I sleep eight hours.'], 'exhausted = 精疲力竭；对方关心你没睡好，说明原因即可。'],
  ['t12', 6, "I'd rather not discuss it here, if you don't mind.", '听到这句，最恰当的回答是：', ["Of course. Let's talk somewhere private.", 'Yes, I mind.', 'Rather is fine.', 'Then discuss it here.'], "I'd rather not… 是婉拒，体贴地换个地方就好。"],
  ['t13', 6, "It's not exactly what I had in mind.", '说话人的意思是：', ['不太符合预期', '非常满意', '忘了想要什么', '没有听清'], 'not exactly… 是委婉的否定：「不太是我想要的」。'],
  ['t14', 6, 'Could you run that by me again?', '听到这句，最恰当的回答是：', ['Sure. Let me explain it once more.', 'Yes, I can run fast.', "I'll run to you.", "No, I won't be late."], 'run sth by sb (again) = 把某事再给某人讲一遍。'],
  ['t15', 7, "Well, that's one way of looking at it.", '说话人的态度是：', ['委婉地表示不同意', '热情地赞同', '承认自己错了', '完全没听懂'], '表面让步，其实暗示「我另有看法」。'],
  ['t16', 7, "I'll take your word for it.", '说话人的意思是：', ['我就信你的话', '我会把话记下来', '请你写个字据', '我不同意你'], "take sb's word for it = 相信某人说的，不再求证。"],
  ['t17', 7, 'You can say that again!', '说话人的意思是：', ['完全同意', '请再说一遍', '你说错了', '你可以走了'], '不是请你重复，而是「说得太对了」。'],
  ['t18', 8, "I wouldn't hold my breath.", '说话人的意思是：', ['别抱太大希望', '屏住呼吸', '别着急', '我不会说出去'], "字面是「我不会屏住呼吸等着」，引申为「别指望了」。"],
  ['t19', 2, 'Nice to meet you.', '听到这句，最恰当的回答是：', ['Nice to meet you, too.', 'Fine, thank you.', "I'm OK.", 'Yes, I am.'], '初次见面互相回应 Nice to meet you, too.'],
  ['t20', 2, 'How old are you?', '听到问题，最恰当的回答是：', ["I'm twenty.", "I'm fine.", "I'm a student.", "It's twenty."], 'How old 问年龄。'],
  ['t21', 2, "What's your favourite colour?", '听到问题，最恰当的回答是：', ['Blue.', 'Yes, I do.', "It's Monday.", 'Very well.'], '问最喜欢的颜色，直接答颜色。'],
];

// ---------- 御前奏对：短文阅读（养心殿） ----------
export const READS = [
  { id: 'r1', lv: 2, title: '小梅的自我介绍', text: "Hello! My name is Mei. I am twelve years old. I like reading and drawing. Every Sunday, I go to the park with my grandfather. We fly kites there. My favourite colour is red, so my kite is red, too.",
    qs: [{ q: 'What does Mei do on Sundays?', o: ['She flies kites in the park.', 'She reads at home.', 'She draws at school.', 'She visits her teacher.'], x: 'Every Sunday, I go to the park… We fly kites there.' },
      { q: "What colour is Mei's kite?", o: ['Red', 'Blue', 'Green', 'Yellow'], x: 'My favourite colour is red, so my kite is red, too.' }] },
  { id: 'r2', lv: 3, title: '御膳房的告示', text: 'Dear ladies, the Mid-Autumn banquet will begin at six o’clock this evening in the Imperial Garden. Please arrive fifteen minutes early. Mooncakes, tea and fruit will be served. Because the evening may be cold, we suggest you bring a warm cloak. If it rains, the banquet will move to the Hall of Peace.',
    qs: [{ q: 'When should the ladies arrive?', o: ['At 5:45 p.m.', 'At 6:00 p.m.', 'At 6:15 p.m.', 'At 7:00 p.m.'], x: '六点开宴，要提前十五分钟到：5:45。' },
      { q: 'What will happen if it rains?', o: ['The banquet will move indoors.', 'The banquet will be cancelled.', 'Everyone will get a cloak.', 'Mooncakes will not be served.'], x: 'If it rains, the banquet will move to the Hall of Peace.' }] },
  { id: 'r3', lv: 4, title: '使臣夫人的信', text: 'Your Majesty, thank you for the beautiful silk you sent me. In my country, we rarely see such fine colours. I have sent you a music box in return. When you turn the small key three times, it plays a song my mother used to sing to me. I hope it will remind you that, although our countries are far apart, our hearts can be close.',
    qs: [{ q: 'What did the writer receive from the Empress?', o: ['Silk', 'A music box', 'A small key', 'A song'], x: 'thank you for the beautiful silk you sent me；八音盒是她回赠的。' },
      { q: 'What does the writer hope?', o: ['That the two countries can be close at heart.', 'That the Empress will visit her country.', 'That her mother will come to China.', 'That the music box will be returned.'], x: 'although our countries are far apart, our hearts can be close.' }] },
  { id: 'r4', lv: 5, title: '茶的秘密', text: 'Many people believe that green tea and black tea come from different plants. In fact, both are made from the leaves of the same plant, Camellia sinensis. The difference lies in how the leaves are processed. Green tea leaves are heated soon after picking, which stops them from changing colour. Black tea leaves, however, are allowed to oxidize, turning them dark and giving them a stronger flavour.',
    qs: [{ q: 'What is the main idea of the passage?', o: ['Green and black tea differ because of how they are processed.', 'Green tea is healthier than black tea.', 'Black tea comes from a different plant.', 'All tea leaves are heated after picking.'], x: 'The difference lies in how the leaves are processed.' },
      { q: "The word 'oxidize' most likely describes a process that ___.", o: ["changes the leaves' colour and flavour", 'keeps the leaves green', 'makes the leaves smaller', 'removes the flavour'], x: 'oxidize 之后叶子 turning dark… stronger flavour：颜色和味道都变了。' }] },
  { id: 'r5', lv: 5, title: '我们为什么会忘', text: 'In the 1880s, the German psychologist Hermann Ebbinghaus tested his own memory by learning lists of nonsense syllables. He found that much of what he learned was forgotten within a day. However, each time he reviewed the material, he forgot it more slowly. Today, many learning apps use this finding: they ask you to review words just before you are likely to forget them.',
    qs: [{ q: 'What did Ebbinghaus find?', o: ['Each review made forgetting slower.', 'Nonsense syllables are easy to remember.', 'People never forget what they learn.', 'Memory improves without practice.'], x: 'each time he reviewed the material, he forgot it more slowly.' },
      { q: 'According to the passage, apps ask you to review words ___.', o: ['just before you are likely to forget them', 'only once a week', 'right after you learn them', 'after you have forgotten them completely'], x: '最后一句：just before you are likely to forget them。御花园的「温故」就是这么排的。' }] },
  { id: 'r6', lv: 6, title: '使臣的第二封信', text: 'I must confess that the reception was not entirely what I had expected. The food was, of course, magnificent, and the music unforgettable. Yet I could not help noticing that several questions I raised about trade were politely ignored. I trust this was merely an oversight, and I look forward to discussing these matters in greater detail at our next meeting.',
    qs: [{ q: 'How does the envoy feel about the reception?', o: ['Partly disappointed', 'Completely satisfied', 'Extremely angry', 'Totally confused'], x: 'not entirely what I had expected + Yet… ignored：夸了吃喝，但对贸易问题被冷落不太满意。' },
      { q: 'What does the envoy imply?', o: ['His questions about trade should be answered.', 'The food was poor.', 'He will not attend another meeting.', 'The music was too loud.'], x: 'I trust this was merely an oversight… look forward to discussing these matters：客气地催你回答贸易问题。' }] },
  { id: 'r7', lv: 6, title: '短视频与注意力', text: 'Some researchers argue that short videos are shortening our attention spans. Others are more cautious, pointing out that people still binge-watch long series and read long novels. What seems clear is that attention is not a fixed quantity but something shaped by habit. If we spend hours switching between fifteen-second clips, we train ourselves to expect constant novelty.',
    qs: [{ q: "What is the author's view?", o: ['Attention is shaped by our habits.', 'Short videos have no effect on us.', 'People no longer read novels.', 'Attention spans are fixed at birth.'], x: 'attention is not a fixed quantity but something shaped by habit.' },
      { q: "The word 'cautious' is closest in meaning to ___.", o: ['careful', 'careless', 'confident', 'curious'], x: 'cautious = 谨慎的，和 careful 最接近。' }] },
  { id: 'r8', lv: 7, title: '论奉承', text: 'Flattery is a strange currency. Those who give it freely are rarely trusted, yet those who receive it rarely refuse it. At court, a compliment is seldom just a compliment: it may be a request in disguise, a warning, or a test of loyalty. The wise listener therefore asks not "Is this true?" but "Why is this being said to me now?"',
    qs: [{ q: 'What does the author suggest about compliments at court?', o: ['They often have hidden purposes.', 'They are always sincere.', 'They should always be refused.', 'They are a form of payment.'], x: 'a request in disguise, a warning, or a test of loyalty：另有目的。currency 只是比喻。' },
      { q: 'A wise listener focuses on ___.', o: ["the speaker's motive", 'whether the compliment is true', 'how beautiful the words are', "the speaker's rank"], x: 'Why is this being said to me now? 问的是动机。' }] },
  { id: 'r9', lv: 8, title: '外交辞令', text: 'Diplomats rarely lie outright; they need not. A carefully chosen omission, a statement that is technically accurate but deliberately incomplete, will usually serve their purpose far better. The art lies in leaving the listener to draw the wrong conclusion on his own, so that, should the deception later come to light, no single sentence can be held against the speaker.',
    qs: [{ q: 'What does the passage mainly describe?', o: ['Misleading people without technically lying', 'The importance of honesty in diplomacy', 'How diplomats are trained', 'Why lies are always discovered'], x: 'technically accurate but deliberately incomplete：不撒谎也能误导。' },
      { q: 'Why is this method useful to diplomats?', o: ['No single statement can be proved false.', 'It makes listeners trust them more.', 'It is faster than telling lies.', 'It is required by law.'], x: 'no single sentence can be held against the speaker.' }] },
];

// ---------- 组装题库 ----------
const blank = s => s.replace(/\{[^}]+\}/, '_____');
const fill = s => s.replace(/\{([^}]+)\}/, '$1');
const POSK = p => (/^adj/.test(p) ? 'a' : /^v/.test(p) ? 'v' : 'n');
const ZH_OFF = { yi: -0.4, chu: -0.2, jing: 0, ting: 0.2 };

export const WORDS = {};
export const ITEMS = {};
V.push(...V2); G.push(...G2); T.push(...T2);

for (const [lv, w, pos, zh, ex, d1, d2, d3, note] of V) {
  WORDS[w] = { lv, w, pos, zh, ex, d: [d1, d2, d3], note: note || '' };
}
let WLIST = Object.values(WORDS);

// 释义里有两个字以上相同（如「一丝不苟」「模棱两可」）的词不能互当干扰项，免得一题两个对
const core = z => z.replace(/[的地；（）()、]/g, '');
const overlaps = (a, b) => { const x = core(a), y = core(b); for (let i = 0; i < x.length - 1; i++) if (y.includes(x.slice(i, i + 2))) return true; return false; };
function zhDistractors(e) {
  const pool = WLIST.filter(o => o !== e && POSK(o.pos) === POSK(e.pos) && !overlaps(o.zh, e.zh))
    .sort((a, b) => Math.abs(a.lv - e.lv) - Math.abs(b.lv - e.lv));
  return pool.slice(0, 9);
}

function wordItems(e, tag) {
  const base = `${e.w} ${e.pos} ${e.zh}`;
  const tail = e.note ? `（${e.note}）` : '';
  const near = zhDistractors(e);
  // 词义：英 → 中。干扰项取「同词性、等级相近、释义不重叠」的词
  ITEMS[`yi:${e.w}`] = { id: `yi:${e.w}`, d: 'yi', b: e.lv + ZH_OFF.yi, word: e.w, stem: e.w, sub: `${e.pos} 的意思是：`, say: e.w,
    opts: [e.zh, ...near.slice(0, 3).map(o => o.zh)], x: `${base}${tail}。例：${fill(e.ex)}` };
  ITEMS[`jing:${e.w}`] = { id: `jing:${e.w}`, d: 'jing', b: e.lv + ZH_OFF.jing, word: e.w, stem: blank(e.ex), sub: '选出最合适的词：',
    opts: [e.w, ...e.d], x: `${base}${tail}。整句：${fill(e.ex)}` };
  ITEMS[`chu:${e.w}`] = { id: `chu:${e.w}`, d: 'chu', b: e.lv + ZH_OFF.chu, word: e.w, stem: `「${e.zh}」`, sub: '用英文怎么说？',
    opts: [e.w, ...e.d], x: `${base}${tail}。形近词别混：${e.d.join(' / ')}` };
  ITEMS[`ting:${e.w}`] = { id: `ting:${e.w}`, d: 'ting', b: e.lv + ZH_OFF.ting, word: e.w, stem: '听句子，选出你听到的词', sub: '', audio: fill(e.ex),
    opts: [e.w, ...e.d], x: `听到的是 ${e.w}（${e.zh}）。原句：${fill(e.ex)}` };
  if (tag) for (const k of ['yi', 'jing', 'chu', 'ting']) ITEMS[`${k}:${e.w}`].tag = tag;
}
for (const e of WLIST) wordItems(e);
const gItem = ([id, lv, d, q, o, x], tag) => { ITEMS[id] = { id, d, b: lv, stem: q, sub: '选出最恰当的一项：', opts: o, x }; if (tag) ITEMS[id].tag = tag; };
const tItem = ([id, lv, audio, q, o, x], tag) => { ITEMS[id] = { id, d: 'ting', b: lv, stem: q, sub: '', audio, opts: o, x }; if (tag) ITEMS[id].tag = tag; };
for (const g of G) gItem(g);
for (const t of T) tItem(t);

export const ITEM_IDS = Object.keys(ITEMS);

// 章节词句注册：各章的 vocab / grammar / listen 在载入时加进题库（tag = 章节 id，考核时优先抽本章的词）
// 题库里已有的词：改用章节的例句和等级重出这四道题（剧情里学的那一句，考的时候也是那一句），题号不变，记忆卡照旧
export function registerVocab(list, tag) {
  const fresh = [], redo = [];
  for (const [lv, w, pos, zh, ex, d1, d2, d3, note] of list || []) {
    const had = !!WORDS[w];
    WORDS[w] = { lv, w, pos, zh, ex, d: [d1, d2, d3], note: note || '' };
    (had ? redo : fresh).push(WORDS[w]);
  }
  WLIST = Object.values(WORDS);
  for (const e of [...fresh, ...redo]) wordItems(e, tag);
  for (const e of fresh) for (const k of ['yi', 'jing', 'chu', 'ting']) ITEM_IDS.push(`${k}:${e.w}`);
  return fresh.length;
}
export function registerGrammar(list, tag) { for (const g of list || []) { if (!ITEMS[g[0]]) ITEM_IDS.push(g[0]); gItem(g, tag); } }
export function registerListen(list, tag) { for (const t of list || []) { if (!ITEMS[t[0]]) ITEM_IDS.push(t[0]); tItem(t, tag); } }
export const BANK_STATS = {
  words: WLIST.length, grammar: G.length, listening: T.length, reading: READS.length, items: ITEM_IDS.length + READS.length * 2,
};

// ---------- 自适应出题 ----------
// 与殿选同一个三参数模型：猜对率 0.25（四选一），区分度 1.7
export const pCorrect = (theta, b) => 0.25 + 0.75 / (1 + Math.exp(-1.7 * (theta - b)));
export const TARGET = 0.8;       // 目标答对率（落在 0.7–0.9 之间都算合适）
export const REVIEW_SHARE = 0.5; // 有到期的温故题时，约一半题目来自「待温故」：错过的题、快忘的词（间隔重复）

export function newProfileTheta(level) {
  const t = Math.max(1, Math.min(9, level || 4));
  return Object.fromEntries(DOMAIN_ORDER.map(d => [d, t]));
}

// Elo 式更新：答得越多，步子越小
export function updateTheta(theta, counts, d, b, correct) {
  const n = counts[d] || 0;
  const K = 0.12 + 0.5 / (1 + n / 6);
  const p = pCorrect(theta[d], b);
  theta[d] = Math.max(1, Math.min(9.5, theta[d] + K * ((correct ? 1 : 0) - p)));
  counts[d] = n + 1;
  return theta[d];
}

// 每个院按「近期待温故优先，其余挑最接近目标答对率」出题。rng 由房主传入，保证各端一致
export function pickItem({ d, theta, used = [], review = [], rng = Math.random }) {
  const usedSet = new Set(used);
  const th = theta[d] ?? 4;
  const due = review.filter(id => ITEMS[id] && ITEMS[id].d === d && !usedSet.has(id));
  if (due.length && rng() < REVIEW_SHARE) return ITEMS[due[Math.floor(rng() * due.length)]];
  const pool = ITEM_IDS.map(id => ITEMS[id]).filter(it => it.d === d && !usedSet.has(it.id));
  if (!pool.length) return ITEMS[ITEM_IDS.find(id => ITEMS[id].d === d)];
  const scored = pool.map(it => ({ it, gap: Math.abs(pCorrect(th, it.b) - TARGET) + rng() * 0.06 }))
    .sort((a, b) => a.gap - b.gap);
  const top = scored.slice(0, Math.min(5, scored.length));
  return top[Math.floor(rng() * top.length)].it;
}

export function pickRead(theta, usedReads = [], rng = Math.random) {
  const th = (theta.ting + theta.jing + theta.ju) / 3;
  const pool = READS.filter(r => !usedReads.includes(r.id));
  const list = pool.length ? pool : READS;
  return list.slice().sort((a, b) => Math.abs(a.lv + 0.6 - th) - Math.abs(b.lv + 0.6 - th) + (rng() - 0.5) * 0.4)[0];
}

// 按种子洗牌：返回选项的显示顺序（原数组下标）。原数组第 0 个永远是正确答案
export function order(n, rng = Math.random) {
  const a = [...Array(n).keys()];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// θ（CSE 量尺）→ 位分称谓，方便在棋盘上显示每位玩家的水平
export function levelOf(theta) {
  const avg = DOMAIN_ORDER.reduce((s, d) => s + (theta[d] || 4), 0) / DOMAIN_ORDER.length;
  return Math.max(1, Math.min(9, Math.round(avg)));
}

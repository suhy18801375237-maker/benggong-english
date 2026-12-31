// 人物表（全部原创）。剧本里用 id 指人；同一类群演写成 'xiunv#2'（#后是编号，外观取同一条）。
// n 中文名 · en 英文称呼 · art 对话头像（art.js）· kind 地图小人（world3d）· col 主色 · voice 朗读音色（audio.js）
// title 人物谱里的身份 · bio 一句话介绍 · from 第几章登场（人物谱里没见过的人显示剪影和这个提示）
// male: 朗读时用男声；old: 白须老者（official）；mods: 地图小人的小改动（glasses / gent / apron / doctor / headmaid / lord / herald / sunhat / taobun / ying / tang / qin / masked / student / redcoat / garden，见 world3d.js MODS）；extra: 群演，不进人物谱
// minor: 次要人物，第一次开口时不亮登场卡（只进人物谱）
export const CAST = {
  tao: { n: '小桃', en: 'Xiaotao', art: 'tao', kind: 'maid', col: '#9fd8bf', mods: 'taobun', voice: 'tao', title: '贴身宫女', bio: '天真忠心，一个洋文也不识。你教她一个词，她就记一辈子。', from: 'pro' },
  ai: { n: '艾嬷嬷', en: 'Nanny Ai', art: 'ai', kind: 'elder', col: '#34405f', voice: 'ai', title: '习英斋教习嬷嬷', bio: '嘴毒心热，宫里洋文规矩都归她管。似乎藏着一段往事。', from: 'pro' },
  tang: { n: '棠贵人', en: 'Lady Tang', art: 'p_tang', kind: 'lady', rank: 3, col: '#d98ca0', mods: 'tang', voice: 'p_tang', title: '结拜姐妹 · 咸福宫主位', bio: '温柔务实，长街上替你解围，从此与你一同进退。', from: 'ch1' },
  ying: { n: '瑛贵人', en: 'Lady Ying', art: 'ying', kind: 'lady', rank: 3, col: '#a8324a', mods: 'ying', voice: 'ying', title: '劲敌 · 广州十三行商家女', bio: '洋文流利，嘴比刀快，总有两处固定的口误。', from: 'ch1' },
  cui: { n: '翠儿', minor: true, en: 'Cui', art: 'cui', kind: 'maid', col: '#c7848e', voice: 'cui', title: '瑛贵人的宫女', bio: '胆小，见风使舵。', from: 'ch1' },
  qh: { n: '皇后', en: 'the Empress', art: 'qh', kind: 'queen', col: '#cfa437', voice: 'qh', title: '凤仪宫', bio: '公正严格，身子却一年不如一年。', from: 'pro' },
  emp: { n: '皇上', en: 'His Majesty', art: 'emp', kind: 'emperor', col: '#e2b33c', voice: 'emp', male: true, title: '景和帝', bio: '年轻开明，想开海通商；下了洋文诏，也是你最严的考官。', from: 'pro' },
  dow: { n: '太后', en: 'the Empress Dowager', art: 'dow', kind: 'dowager', col: '#6a5890', voice: 'dow', title: '慈宁宫', bio: '守旧多疑，看不惯洋玩意儿。「会几句洋话，不算本事。」', from: 'pro' },
  yi: { n: '颐贵妃', en: 'Noble Consort Yi', art: 'yi', kind: 'consort', col: '#6b2d6e', voice: 'yi', title: '翊坤宫 · 穆家女儿', bio: '美艳圆滑，笑里藏刀。洋文诏断了穆家的财路。', from: 'ch2' },
  qin: { n: '秦公公', en: 'Eunuch Qin', art: 'qin', kind: 'eunuch', col: '#3b2f4a', mods: 'qin', voice: 'qin', male: true, title: '颐贵妃的首领太监', bio: '笑起来比哭还难看，替主子跑腿使坏。', from: 'ch2' },
  feng: { n: '冯通事', en: 'Interpreter Feng', art: 'feng', kind: 'official', col: '#4b6a8a', mods: 'glasses', voice: 'feng', male: true, title: '会同四译馆通事', bio: '穆家的笔杆子，洋文不差，胆子却小。', from: 'ch2' },
  mu: { n: '穆国舅', en: 'Lord Mu', art: 'mu', kind: 'official', col: '#2f3560', mods: 'lord', voice: 'mu', male: true, title: '理藩院大臣 · 颐贵妃之兄', bio: '老谋深算，把持通译，从口岸走私里分利。', from: 'ch4' },
  ash: { n: '艾希沃思夫人', en: 'Lady Ashworth', art: 'ash', kind: 'west_lady', col: '#6d8fb8', mods: 'sunhat', voice: 'ash', title: '英吉利使臣夫人', bio: '热情好奇，爱喝茶，也爱问为什么。', from: 'ch2' },
  env: { n: '艾希沃思爵士', en: 'Sir Edmund Ashworth', art: 'env', kind: 'west_man', col: '#2e3f5c', mods: 'gent', voice: 'env', male: true, title: '英吉利使臣', bio: '正派、讲规矩，说话一板一眼。', from: 'ch4' },
  lily: { n: '莉莉', en: 'Lily', art: 'lily', kind: 'west_girl', col: '#e7a3b8', voice: 'lily', title: '使臣的女儿 · 八岁', bio: '活泼大胆，最爱迷宫和糖。', from: 'ch2' },
  he: { n: '何太医', en: 'Dr. He', art: 'he', kind: 'official', col: '#8fb8a4', mods: 'doctor', voice: 'he', male: true, title: '太医院院判', bio: '守旧，但不糊涂；病人面前肯认错。', from: 'ch3' },
  zhang: { n: '张阁老', en: 'Grand Secretary Zhang', art: 'zhang', kind: 'official', col: '#6b2a2a', old: true, voice: 'zhang', male: true, title: '内阁大学士', bio: '真心怕「以夷变夏」的老臣，固执，却讲道理。', from: 'fin' },
  gong: { n: '掌事宫女', minor: true, en: 'the head maid', art: 'gong', kind: 'maid', col: '#7f9fcc', mods: 'headmaid', voice: 'gong', title: '皇后身边的掌事宫女', bio: '皇后的耳目，说话从不多一个字。', from: 'ch1' },
  fu: { n: '小福子', minor: true, en: 'Xiaofu', art: 'fu', kind: 'eunuch', col: '#3e5f8a', mods: 'apron', voice: 'fu', male: true, title: '御膳房太监（商铺）', bio: '嘴甜手快，好东西都在他那儿。', from: 'ch1' },
  herald: { n: '传旨太监', minor: true, en: 'the herald', art: 'herald', kind: 'eunuch', col: '#2f4a6b', mods: 'herald', voice: 'herald', male: true, title: '御前传旨', bio: '嗓子亮，规矩大。', from: 'pro' },
  // ---- 群演（不进人物谱）----
  dummy: { n: '习礼木人', kind: 'dummy', col: '#a77b52', extra: true },
  xiunv: { n: '秀女', art: 'xiunv', kind: 'lady', rank: 0, col: '#9fb7cf', voice: 'p_yuan', extra: true },
  maid: { n: '宫女', art: 'maid', kind: 'maid', col: '#7d8fa8', voice: 'gong', extra: true },
  eunuch: { n: '小太监', art: 'eunuch', kind: 'eunuch', col: '#4a4a5a', voice: 'fu', male: true, extra: true },
  guard: { n: '侍卫', art: 'guard', kind: 'guard', col: '#2f4a6b', voice: 'herald', male: true, extra: true },
  student: { n: '四译馆学生', art: 'student', kind: 'official', col: '#4f6fa6', mods: 'student', voice: 'feng', male: true, extra: true },
  official: { n: '官员', art: 'official', kind: 'official', col: '#4a4a6a', voice: 'he', male: true, extra: true },
  disciple: { n: '张阁老门生', art: 'official', kind: 'official', col: '#5a3a3a', voice: 'feng', male: true, extra: true },
  retainer: { n: '穆府门客', art: 'official', kind: 'official', col: '#3a3a52', voice: 'he', male: true, extra: true },
  sailor: { n: '英吉利随员', art: 'sailor', kind: 'west_man', col: '#c2362f', mods: 'redcoat', voice: 'env', male: true, extra: true },
  gardener: { n: '西洋园丁', art: 'gardener', kind: 'west_man', col: '#f2efe7', mods: 'garden', voice: 'env', male: true, extra: true },
  ghost: { n: '健忘鬼', kind: 'ghost', col: '#f2f5ff', extra: true },
};
export const castOf = id => CAST[String(id).split('#')[0]];

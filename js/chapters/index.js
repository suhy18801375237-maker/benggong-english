// 章节目录：顺序、载入、各章共用的对手与战斗、结局判定。
// 每章一个文件（pro、ch1 … ch6、fin），载入时把本章词句注册进题库（tag = 章节 id）。还没写好的章节跳过。
import { registerVocab, registerGrammar, registerListen } from '../bank.js';

export const CHAPTER_ORDER = ['pro', 'ch1', 'ch2', 'ch3', 'ch4', 'ch5', 'ch6', 'fin'];
export const CH = {};
export async function loadChapters() {
  const got = await Promise.all(CHAPTER_ORDER.map(id => import(`./${id}.js`).then(m => [id, m.default], e => { console.warn(`[章节] ${id} 未载入：${e.message}`); return [id, null]; })));
  for (const [id, ch] of got) {
    if (!ch) continue;
    CH[id] = ch;
    registerVocab(ch.vocab, id);
    registerGrammar(ch.grammar, id);
    registerListen(ch.listen, id);
  }
  return CH;
}
export const nextChapter = id => { const i = CHAPTER_ORDER.indexOf(id); return i >= 0 ? CHAPTER_ORDER[i + 1] || null : null; };
export const chapterLabel = ch => (ch.id === 'pro' ? '序章' : ch.id === 'fin' ? '终章' : `第${'〇一二三四五六七八九'[ch.no] || ch.no}章`);

// 各章共用：健忘鬼（等级跟着玩家走）、捉鬼教学、每日温书、组队温书
export const COMMON = {
  foes: {
    ghost: { cast: 'ghost', name: '健忘鬼', role: 'minion', lv: [1, 30], acts: [{ n: '让你忘词', pow: 1 }], lines: [['What was that word again?', '那个词……是什么来着？'], ['Forget it~', '忘了吧～'], ['Boo!', '嘿！']] },
  },
  battles: {
    ghosts: { title: '捉健忘鬼', foes: ['ghost', 'ghost'], exp: 50, silver: 15, review: true },
    daily: { title: '温书 · 捉健忘鬼', foes: ['ghost', 'ghost'], exp: 40, silver: 12, review: true, flee: true },
    team: { title: '组队温书', foes: ['ghost', 'ghost', 'ghost'], exp: 45, silver: 12, review: true, flee: true },
  },
};
// 健忘鬼出没处（后宫御花园）
export const GHOST_SPOTS = [[-6.4, -4.6], [-12.4, -9.4], [-7.6, -11.2], [-13.6, -7.2], [-5.6, -8.8]];

// 结局：按优先级判定（get 取旗标/好感，见 core.js evalCond）
export const ENDINGS = [
  { id: 'cold', when: 'wit6=0&final=' },
  { id: 'crown_alone', when: 'final=crown&harsh>=3|final=crown&aff.tang<=1' },
  { id: 'crown', when: 'final=crown' },
  { id: 'sisters', when: 'final=sisters' },
  { id: 'college', when: 'final=college' },
  { id: 'voyage', when: 'final=voyage' },
  { id: 'quiet', when: '' },
];
export const ENDING_NAMES = { cold: '冷宫残梦', crown_alone: '高处不胜寒', crown: '凤临天下', sisters: '姐妹同心', college: '译通天下', voyage: '远渡重洋', quiet: '宠辱不惊' };

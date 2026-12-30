// 物品图标：手绘 SVG（48×48），放在描金小方框里。行囊、商铺、对决里的道具按钮共用。
// 参汤 = 青花盖碗里的参汤冒热气；安神香 = 三足小铜鼎升起一缕烟；锦囊 = 红缎小袋系金绳挂穗；银两 = 元宝。
const ICONS = {
  soup: `<svg viewBox="0 0 48 48" aria-hidden="true"><defs>
<linearGradient id="ic-bowl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#d9e6ee"/></linearGradient>
<radialGradient id="ic-broth" cx=".45" cy=".4" r=".7"><stop offset="0" stop-color="#e6ad55"/><stop offset="1" stop-color="#a8631f"/></radialGradient></defs>
<ellipse cx="24" cy="41" rx="16" ry="3.6" fill="#e9d6ae" stroke="#b98a3e" stroke-width="1.2"/>
<path d="M7.5 24.5Q9 39 24 39.5Q39 39 40.5 24.5Z" fill="url(#ic-bowl)" stroke="#5f86a3" stroke-width="1.4" stroke-linejoin="round"/>
<path d="M10.5 30.5Q24 35 37.5 30.5" fill="none" stroke="#3f6f9a" stroke-width="1.6" stroke-linecap="round"/>
<path d="M14 33.6l2-1.6 2 1.6M22 35.2l2-1.6 2 1.6M30 33.6l2-1.6 2 1.6" fill="none" stroke="#3f6f9a" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round"/>
<ellipse cx="24" cy="24.5" rx="16.5" ry="4.2" fill="url(#ic-broth)" stroke="#5f86a3" stroke-width="1.4"/>
<path d="M17 24.6q3-2.4 6.5-.6q2.2 1.1 4-.4M23.5 24l-1.6 2.2M27.5 23.6l1.8 2" fill="none" stroke="#f6dfb0" stroke-width="1.4" stroke-linecap="round"/>
<path d="M17 18q-2.5-3 0-6t0-6M24 17q-2.5-3 0-6t0-6M31 18q-2.5-3 0-6t0-6" fill="none" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round" opacity=".85"/>
<path d="M17 18q-2.5-3 0-6t0-6M24 17q-2.5-3 0-6t0-6M31 18q-2.5-3 0-6t0-6" fill="none" stroke="#b9c9d6" stroke-width=".6" stroke-linecap="round" opacity=".7"/></svg>`,
  incense: `<svg viewBox="0 0 48 48" aria-hidden="true"><defs>
<linearGradient id="ic-bronze" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e8b765"/><stop offset=".55" stop-color="#a86f2a"/><stop offset="1" stop-color="#6b4218"/></linearGradient></defs>
<path d="M24 21q-4-4 0-8t0-8" fill="none" stroke="#a99ac4" stroke-width="2" stroke-linecap="round" opacity=".75"/>
<path d="M26 20q5-3 2-7t1-8" fill="none" stroke="#c9bedf" stroke-width="1.4" stroke-linecap="round" opacity=".7"/>
<path d="M13 40l2.5-6M35 40l-2.5-6M24 42v-6" stroke="#6b4218" stroke-width="2.6" stroke-linecap="round"/>
<path d="M10 25h28q0 11-14 11T10 25Z" fill="url(#ic-bronze)" stroke="#5a3712" stroke-width="1.3" stroke-linejoin="round"/>
<path d="M13.5 29.5q10.5 4 21 0" fill="none" stroke="#f3d58a" stroke-width="1.1" opacity=".8"/>
<path d="M17 31.2h2M23 32.2h2M29 31.2h2" stroke="#5a3712" stroke-width="1.2" stroke-linecap="round"/>
<path d="M10 25q-4-4 0-7M38 25q4-4 0-7" fill="none" stroke="#8a5a22" stroke-width="2.2" stroke-linecap="round"/>
<ellipse cx="24" cy="24.6" rx="14" ry="2.6" fill="#7a4a1c" stroke="#5a3712" stroke-width="1"/>
<path d="M18 24q6-6.5 12 0" fill="#c48a3c" stroke="#5a3712" stroke-width="1.1"/>
<circle cx="24" cy="19.6" r="1.9" fill="#f3d58a" stroke="#5a3712" stroke-width=".9"/></svg>`,
  tip: `<svg viewBox="0 0 48 48" aria-hidden="true"><defs>
<radialGradient id="ic-silk" cx=".38" cy=".35" r=".75"><stop offset="0" stop-color="#e2553c"/><stop offset=".6" stop-color="#b2271a"/><stop offset="1" stop-color="#7a160d"/></radialGradient></defs>
<path d="M17 16q-7 6-7 14q0 10 14 10t14-10q0-8-7-14Z" fill="url(#ic-silk)" stroke="#5d130c" stroke-width="1.3" stroke-linejoin="round"/>
<path d="M16.5 26q3.5-3 7 0t7 0M17.5 32.5q3.2-2.6 6.5 0t6.5 0" fill="none" stroke="#f3d58a" stroke-width="1.3" stroke-linecap="round" opacity=".85"/>
<circle cx="24" cy="29.4" r="1.4" fill="#f3d58a"/>
<path d="M17 16q-1.5-5 2-8q3 2.4 5 2.4T29 8q3.5 3 2 8" fill="#c23a26" stroke="#5d130c" stroke-width="1.2" stroke-linejoin="round"/>
<path d="M16.5 16.5q7.5 2.8 15 0" fill="none" stroke="#e2b04a" stroke-width="2.4" stroke-linecap="round"/>
<path d="M30.5 17q4 3 3.6 9" fill="none" stroke="#e2b04a" stroke-width="1.6" stroke-linecap="round"/>
<circle cx="34.1" cy="26.6" r="1.6" fill="#f3d58a" stroke="#a87a2a" stroke-width=".8"/>
<path d="M33.2 28l-1 6M34.2 28.2v6.4M35.2 28l1 6" stroke="#e2b04a" stroke-width="1.1" stroke-linecap="round"/></svg>`,
  silver: `<svg viewBox="0 0 48 48" aria-hidden="true"><defs>
<linearGradient id="ic-ag" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".5" stop-color="#cfd6dd"/><stop offset="1" stop-color="#8f9aa6"/></linearGradient></defs>
<path d="M5 22q4 0 7 4h24q3-4 7-4q-1 13-19 14Q6 35 5 22Z" fill="url(#ic-ag)" stroke="#5f6b78" stroke-width="1.3" stroke-linejoin="round"/>
<ellipse cx="24" cy="24.5" rx="9" ry="6" fill="url(#ic-ag)" stroke="#5f6b78" stroke-width="1.3"/>
<path d="M19 22q3-3 6-2" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>
<path d="M11 30q13 6 26 0" fill="none" stroke="#fff" stroke-width="1.2" stroke-linecap="round" opacity=".7"/></svg>`,
};

// 返回 HTML 字符串（描金方框 + 图标）；没有这个图标就返回空串
export function itemIcon(k, cls = '') {
  const s = ICONS[k];
  return s ? `<span class="k-ico${cls ? ' ' + cls : ''}">${s}</span>` : '';
}

// 舆图卡片上未开放宫殿的小锁：朱红圆印里一把金锁
export const LOCK_SVG = `<svg viewBox="0 0 40 40" aria-hidden="true"><defs>
<radialGradient id="ic-seal" cx=".4" cy=".35" r=".75"><stop offset="0" stop-color="#b8361f"/><stop offset="1" stop-color="#6c150b"/></radialGradient>
<linearGradient id="ic-lockg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fbe2a0"/><stop offset="1" stop-color="#d49a3c"/></linearGradient></defs>
<circle cx="20" cy="20" r="18" fill="url(#ic-seal)" stroke="#e2b04a" stroke-width="2"/>
<circle cx="20" cy="20" r="14.6" fill="none" stroke="#e2b04a" stroke-width=".8" opacity=".6"/>
<path d="M14.6 18.4v-3.2a5.4 5.4 0 0 1 10.8 0v3.2" fill="none" stroke="url(#ic-lockg)" stroke-width="2.6" stroke-linecap="round"/>
<rect x="12" y="18" width="16" height="12" rx="2.2" fill="url(#ic-lockg)" stroke="#8a5a1a" stroke-width=".8"/>
<circle cx="20" cy="23" r="1.9" fill="#6c150b"/><path d="M20 23.6v3.2" stroke="#6c150b" stroke-width="1.7" stroke-linecap="round"/></svg>`;

// 组队面板：两人之间一根红线，正中打一个中国结、垂一缕穗子
export const KNOT_SVG = `<svg viewBox="0 0 120 56" aria-hidden="true"><defs>
<linearGradient id="ic-knot" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e2553b"/><stop offset="1" stop-color="#9c1f12"/></linearGradient></defs>
<path d="M2 20q14-9 29-2t27 2M62 20q14-9 29-2t27 2" fill="none" stroke="#c4321f" stroke-width="2.2" stroke-linecap="round"/>
<g transform="rotate(45 60 20)"><rect x="50" y="10" width="20" height="20" rx="3" fill="url(#ic-knot)" stroke="#e2b04a" stroke-width="1.4"/>
<path d="M55 10v20M60 10v20M65 10v20M50 15h20M50 20h20M50 25h20" stroke="#f3c98a" stroke-width=".8" opacity=".75"/></g>
<circle cx="60" cy="35.5" r="2.6" fill="#e2b04a"/>
<path d="M57.6 37.5q-1 9 -1.6 15M60 38v16M62.4 37.5q1 9 1.6 15" stroke="#c4321f" stroke-width="1.6" stroke-linecap="round" fill="none"/></svg>`;

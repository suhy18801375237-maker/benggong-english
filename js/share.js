// 分享卡：把高光时刻（殿选初封、第一次自称「本宫」、结局）画成一张 720×1080 的竖版图。
// 国风纸底 + 朱红描金边框 + 玩家自己的 Q 版立绘 + 一方朱印；手机上长按图片即可保存，电脑上可直接下载。
// 纯 Canvas 2D，不依赖外部库；立绘用 art.js 生成的 SVG 字符串画上去。

const BRUSH = '"Ma Shan Zheng", "STKaiti", "KaiTi", serif';
const SERIF = '"Noto Serif SC", "Songti SC", "SimSun", serif';
const EN = '"EB Garamond", Georgia, serif';
const RED = '#9a2418', GOLD = '#c9a24a', INK = '#3c2a1c', INK2 = '#7a5a3a';

async function fontsReady(sample) {
  try {
    await Promise.race([
      Promise.all([
        document.fonts.load(`64px ${BRUSH}`, sample),
        document.fonts.load(`30px ${SERIF}`, sample),
        document.fonts.load(`italic 26px ${EN}`, 'Her Majesty Speaks English'),
      ]),
      new Promise(r => setTimeout(r, 2500)),
    ]);
  } catch { /* 字体没加载上就用系统字体 */ }
}

function svgImage(svg) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = rej;
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });
}

// 中文按字换行，英文按词换行；超出 maxLines 的部分在末行用省略号收住。返回行数
function wrap(g, text, x, y, maxW, lh, maxLines = 3) {
  const units = /[\u4e00-\u9fff]/.test(text) ? [...text] : text.split(/(\s+)/);
  const lines = [];
  let line = '';
  for (const u of units) {
    const t = line + u;
    if (g.measureText(t).width > maxW && line.trim()) { lines.push(line.trim()); line = u.trimStart(); } else line = t;
  }
  if (line.trim()) lines.push(line.trim());
  if (lines.length > maxLines) {
    lines.length = maxLines;
    let last = lines[maxLines - 1];
    while (g.measureText(`${last}…`).width > maxW && last.length > 1) last = last.slice(0, -1);
    lines[maxLines - 1] = `${last}…`;
  }
  lines.forEach((l, i) => g.fillText(l, x, y + i * lh));
  return lines.length;
}

function corner(g, x, y, sx, sy) {
  g.beginPath();
  g.moveTo(x, y + sy * 46); g.lineTo(x, y); g.lineTo(x + sx * 46, y);
  g.moveTo(x + sx * 10, y + sy * 30); g.lineTo(x + sx * 10, y + sy * 10); g.lineTo(x + sx * 30, y + sy * 10);
  g.stroke();
}

function seal(g, x, y, text) {
  g.save();
  g.translate(x, y); g.rotate(-0.06);
  g.fillStyle = '#b8291b';
  g.fillRect(-46, -46, 92, 92);
  g.strokeStyle = '#f6e3c4'; g.lineWidth = 3; g.strokeRect(-39, -39, 78, 78);
  g.fillStyle = '#fbeedb'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const cs = [...text];
  if (cs.length === 4) {
    g.font = `32px ${BRUSH}`;
    g.fillText(cs[0], 17, -17); g.fillText(cs[1], 17, 17); g.fillText(cs[2], -17, -17); g.fillText(cs[3], -17, 17);
  } else {
    g.font = `30px ${BRUSH}`;
    cs.slice(0, 3).forEach((c, i) => g.fillText(c, 0, (i - (Math.min(3, cs.length) - 1) / 2) * 28));
  }
  g.restore();
}

function loadImg(src) {
  return new Promise((res, rej) => { const im = new Image(); im.decoding = 'async'; im.onload = () => res(im); im.onerror = rej; im.src = src; });
}

// card：{ portrait, por, art, kicker, big, line, en, stats, foot, stamp }
// por：AI 立绘 { src, w, h, face:[脸心x, 脸心y, 脸半径] }，有就用它代替 SVG 头像；art：结局插画的 src，有就把插画当主图
export async function drawShareCard(card) {
  const W = 720, H = 1080;
  await fontsReady(`本宫说英语${card.big || ''}${card.kicker || ''}${card.line || ''}${card.foot || ''}`);
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d');

  // 纸底：暖色渐变 + 一点细纹
  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#fcf5e6'); bg.addColorStop(0.55, '#f6e8cc'); bg.addColorStop(1, '#ecd6ad');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  g.globalAlpha = 0.06; g.fillStyle = '#8a5a2a';
  for (let i = 0; i < 900; i++) { const x = (i * 97.3) % W, y = (i * 61.7 + (i % 7) * 13) % H; g.fillRect(x, y, 1.4, 1.4); }
  g.globalAlpha = 1;

  // 朱红外框、描金内框、四角回纹
  g.strokeStyle = RED; g.lineWidth = 20; g.strokeRect(10, 10, W - 20, H - 20);
  g.strokeStyle = GOLD; g.lineWidth = 3; g.strokeRect(36, 36, W - 72, H - 72);
  g.lineWidth = 3;
  corner(g, 52, 52, 1, 1); corner(g, W - 52, 52, -1, 1); corner(g, 52, H - 52, 1, -1); corner(g, W - 52, H - 52, -1, -1);

  // 题头
  g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  g.fillStyle = RED; g.font = `70px ${BRUSH}`; g.fillText('本宫说英语', W / 2, 140);
  g.fillStyle = INK2; g.font = `italic 26px ${EN}`; g.fillText('Her Majesty Speaks English', W / 2, 180);

  let art = null;
  if (card.art) { try { art = await loadImg(card.art); } catch { art = null; } }
  if (art) {
    // 结局插画：描金框里的横幅大图
    const ax = 64, aw = W - 128, ah = Math.round((aw * art.height) / art.width), ay = 214;
    g.save(); g.shadowColor = 'rgba(60, 20, 5, 0.35)'; g.shadowBlur = 22; g.shadowOffsetY = 8;
    g.fillStyle = '#3a1a0c'; g.fillRect(ax - 8, ay - 8, aw + 16, ah + 16); g.restore();
    g.drawImage(art, ax, ay, aw, ah);
    g.strokeStyle = GOLD; g.lineWidth = 4; g.strokeRect(ax - 6, ay - 6, aw + 12, ah + 12);
    g.strokeStyle = 'rgba(255, 240, 200, 0.6)'; g.lineWidth = 1.5; g.strokeRect(ax + 6, ay + 6, aw - 12, ah - 12);
  } else {
    // 立绘：米色圆光 + 金边
    const cx = W / 2, cy = 420;
    const halo = g.createRadialGradient(cx, cy - 10, 30, cx, cy, 190);
    halo.addColorStop(0, '#fffaf0'); halo.addColorStop(1, '#f3e2bf');
    g.fillStyle = halo; g.beginPath(); g.arc(cx, cy, 188, 0, Math.PI * 2); g.fill();
    g.strokeStyle = GOLD; g.lineWidth = 4; g.stroke();
    let drawn = false;
    if (card.por) {
      try {
        const im = await loadImg(card.por.src), [fx, fy, fr] = card.por.face;
        const k = 64 / (fr * im.height), dw = im.width * k, dh = im.height * k;
        g.save(); g.beginPath(); g.arc(cx, cy, 186, 0, Math.PI * 2); g.clip();
        g.drawImage(im, cx - fx * dw, cy - 14 - fy * dh, dw, dh);
        g.restore();
        g.strokeStyle = GOLD; g.lineWidth = 4; g.beginPath(); g.arc(cx, cy, 188, 0, Math.PI * 2); g.stroke();
        drawn = true;
      } catch { /* 立绘没加载上就退回 SVG 头像 */ }
    }
    if (!drawn && card.portrait) {
      try {
        const img = await svgImage(card.portrait);
        g.save(); g.beginPath(); g.arc(cx, cy, 186, 0, Math.PI * 2); g.clip();
        g.drawImage(img, cx - 160, cy - 230, 320, 448);
        g.restore();
      } catch { /* 立绘画不上就只留圆光 */ }
    }
  }

  // 题眼
  let y = art ? 640 : 680;
  if (card.kicker) { g.fillStyle = INK2; g.font = `30px ${SERIF}`; g.fillText(card.kicker, W / 2, y); }
  y += 112;
  if (card.big) {
    g.fillStyle = RED;
    let size = 112; g.font = `${size}px ${BRUSH}`;
    while (g.measureText(card.big).width > W - 170 && size > 54) { size -= 6; g.font = `${size}px ${BRUSH}`; }
    g.fillText(card.big, W / 2, y);
  }
  y += 62;
  if (card.line) { g.fillStyle = INK; g.font = `30px ${SERIF}`; y += (wrap(g, card.line, W / 2, y, W - 170, 42, 2) - 1) * 42; }
  y += 46;
  if (card.en) { g.fillStyle = INK2; g.font = `italic 28px ${EN}`; wrap(g, card.en, W / 2, y, W - 170, 34, 1); }
  y += 48;
  if (card.stats) { g.fillStyle = INK2; g.font = `22px ${SERIF}`; g.fillText(card.stats, W / 2, y); }

  // 落款 + 朱印
  g.fillStyle = RED; g.font = `24px ${SERIF}`;
  g.fillText(card.foot || '一道洋文诏，英语成了宫里的晋升之路', W / 2 - 40, H - 74);
  seal(g, W - 112, H - 126, card.stamp || '洋文诏');
  return cv.toDataURL('image/png');
}

// 小工具：建元素、提示、弹窗
export function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'text') el.textContent = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid == null || kid === false) continue;
    el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
  return el;
}

export function shuffle(a) {
  const b = a.slice();
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}
export const pickOne = a => a[Math.floor(Math.random() * a.length)];

let toastBox = null;
export function toast(text, kind = '') {
  if (!toastBox || !toastBox.isConnected) {
    toastBox = h('div', { class: 'toasts', 'aria-live': 'polite' });
    document.getElementById('app').append(toastBox);
  }
  const t = h('div', { class: `toast ${kind}` }, text);
  toastBox.append(t);
  setTimeout(() => t.classList.add('out'), 2200);
  setTimeout(() => t.remove(), 2700);
}

// 弹窗：返回关闭函数
export function modal({ title, body, actions = [], cls = '', dismiss = true, onClose }) {
  const app = document.getElementById('app');
  const close = () => {
    wrap.classList.add('out');
    setTimeout(() => wrap.remove(), 180);
    onClose && onClose();
  };
  const box = h('div', { class: `modal ${cls}`, role: 'dialog', 'aria-modal': 'true' },
    title ? h('div', { class: 'modal-title' }, typeof title === 'string' ? h('span', {}, title) : title) : null,
    body ? h('div', { class: 'modal-body' }, body) : null,
    actions.length ? h('div', { class: 'modal-actions' }, actions.map(a => h('button', {
      class: `btn ${a.kind || 'ghost'}`,
      onclick: e => { if (a.keep !== true) close(); a.onClick && a.onClick(e); },
    }, a.label))) : null);
  const wrap = h('div', { class: 'modal-wrap', onclick: e => { if (dismiss && e.target === wrap) close(); } }, box);
  app.append(wrap);
  return close;
}

export function typewriter(el, text, speed = 26) {
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce || !text) {
    el.textContent = text || '';
    return { done: true, finish() {} };
  }
  el.textContent = '';
  let i = 0;
  const st = { done: false, finish() {} };
  const timer = setInterval(() => {
    i += 1;
    el.textContent = text.slice(0, i);
    if (i >= text.length) {
      clearInterval(timer);
      st.done = true;
    }
  }, speed);
  st.finish = () => {
    clearInterval(timer);
    el.textContent = text;
    st.done = true;
  };
  return st;
}

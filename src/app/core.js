// Shared plumbing for the app window: state store, small DOM helpers,
// modal / prompt / confirm dialogs, toasts and tooltips.

export const t = (k, v) => window.I18N.t(k, v);
export const FT = window.FT;
export const ic = (name, cls) => window.ICONS.svg(name, cls);
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

export function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function debounce(fn, ms) {
  let id = null;
  const d = (...args) => { clearTimeout(id); id = setTimeout(() => { id = null; fn(...args); }, ms); };
  d.flush = (...args) => { if (id) { clearTimeout(id); id = null; fn(...args); } };
  d.cancel = () => clearTimeout(id);
  return d;
}

export function uid(p = 'x') {
  return `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

export function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }

/* ------------------------------------------------------------------ */
/* Store                                                               */
/* ------------------------------------------------------------------ */

const subs = new Set();
export const store = {
  S: null,
  cal: null,
  set(st) {
    this.S = st;
    this.cal = FT.makeCal(st.settings);
    subs.forEach((fn) => fn(st));
  },
  on(fn) { subs.add(fn); return () => subs.delete(fn); },
  segs(now = Date.now()) { return FT.collect(this.S, now); },
  task(name) { return this.S.tasks.find((x) => x.name === name) || null; },
  color(name) {
    const task = this.task(name);
    return `var(--s${task ? task.color % 8 : 0})`;
  },
  label(kind, start) {
    const k = this.cal.key(kind, start);
    return this.S.labels[k] || '';
  },
};

export function isEditing() {
  const el = document.activeElement;
  if (!el || el === document.body) return false;
  return ['INPUT', 'SELECT', 'TEXTAREA'].includes(el.tagName) || el.isContentEditable;
}

/* ------------------------------------------------------------------ */
/* Dialogs                                                             */
/* ------------------------------------------------------------------ */

const openModals = [];

// modal({ title, icon, body: html|Node, wide, actions: [{label, kind, value, onClick}] })
// Returns { el, close }. Clicking an action calls onClick(el); returning
// false keeps the dialog open.
export function modal(opts) {
  const root = document.getElementById('modalRoot');
  const wrap = document.createElement('div');
  wrap.className = 'modal-wrap';
  wrap.innerHTML = `<div class="modal${opts.wide ? ' wide' : ''}" role="dialog" aria-modal="true">
    <div class="modal-head">${opts.icon ? `<span class="modal-ic">${ic(opts.icon)}</span>` : ''}<h3></h3>
      <button class="icon-btn modal-x" title="${esc(t('common.close'))}">${ic('close')}</button></div>
    <div class="modal-body"></div>
    <div class="modal-foot"></div></div>`;
  wrap.querySelector('h3').textContent = opts.title || '';
  const body = wrap.querySelector('.modal-body');
  if (typeof opts.body === 'string') body.innerHTML = opts.body;
  else if (opts.body) body.append(opts.body);
  const foot = wrap.querySelector('.modal-foot');
  let closed = false;
  const api = {
    el: wrap.querySelector('.modal'),
    close(val) {
      if (closed) return;
      closed = true;
      wrap.classList.add('out');
      const i = openModals.indexOf(api);
      if (i >= 0) openModals.splice(i, 1);
      setTimeout(() => wrap.remove(), 180);
      if (opts.onClose) opts.onClose(val);
    },
  };
  (opts.actions || []).forEach((a) => {
    const b = document.createElement('button');
    b.className = `btn ${a.kind || ''}`;
    b.innerHTML = `${a.icon ? ic(a.icon) : ''}<span></span>`;
    b.lastChild.textContent = a.label;
    if (a.submit) b.dataset.submit = '1';
    b.addEventListener('click', async () => {
      const r = a.onClick ? await a.onClick(api.el) : undefined;
      if (r !== false) api.close(a.value);
    });
    foot.append(b);
  });
  if (!foot.children.length) foot.remove();
  wrap.addEventListener('mousedown', (e) => { if (e.target === wrap) api.close(); });
  wrap.querySelector('.modal-x').addEventListener('click', () => api.close());
  api.el.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && e.target.tagName === 'INPUT') {
      const sub = foot.querySelector('[data-submit]');
      if (sub) { e.preventDefault(); sub.click(); }
    }
  });
  root.append(wrap);
  openModals.push(api);
  const first = api.el.querySelector('input, textarea, select, [contenteditable]');
  setTimeout(() => (first || api.el.querySelector('.btn.primary') || api.el).focus(), 30);
  if (opts.onOpen) opts.onOpen(api.el, api);
  return api;
}

export function closeTopModal() {
  const m = openModals[openModals.length - 1];
  if (m) { m.close(); return true; }
  return false;
}

export function prompt(title, value = '', opts = {}) {
  return new Promise((resolve) => {
    let out = null;
    const m = modal({
      title,
      icon: opts.icon || 'edit',
      body: `<label class="field"><span>${esc(opts.label || '')}</span><input class="input" maxlength="${opts.max || 80}" spellcheck="false"></label>`,
      actions: [
        { label: t('common.cancel'), kind: 'ghost' },
        { label: opts.ok || t('common.save'), kind: 'primary', submit: true, onClick: (el) => { out = el.querySelector('input').value.trim(); } },
      ],
      onClose: () => resolve(out),
    });
    const inp = m.el.querySelector('input');
    inp.value = value;
    if (opts.placeholder) inp.placeholder = opts.placeholder;
    if (!opts.label) m.el.querySelector('.field span').remove();
    setTimeout(() => inp.select(), 40);
  });
}

export function confirmBox(text, okLabel, danger = true) {
  return new Promise((resolve) => {
    let ok = false;
    modal({
      title: text,
      icon: danger ? 'warn' : 'info',
      actions: [
        { label: t('common.cancel'), kind: 'ghost' },
        { label: okLabel || t('common.delete'), kind: danger ? 'danger' : 'primary', onClick: () => { ok = true; } },
      ],
      onClose: () => resolve(ok),
    });
  });
}

/* ------------------------------------------------------------------ */
/* Toasts & tooltips                                                   */
/* ------------------------------------------------------------------ */

export function toast(text, icon = 'check', action) {
  const box = document.getElementById('toasts');
  const el = document.createElement('div');
  el.className = 'toast';
  el.innerHTML = `${ic(icon)}<span></span>`;
  el.querySelector('span').textContent = text;
  if (action) {
    const b = document.createElement('button');
    b.className = 'toast-act';
    b.textContent = action.label;
    b.addEventListener('click', () => { action.run(); remove(); });
    el.append(b);
  }
  box.append(el);
  let gone = false;
  function remove() {
    if (gone) return;
    gone = true;
    el.classList.add('out');
    setTimeout(() => el.remove(), 250);
  }
  setTimeout(remove, action ? 6000 : 3200);
}

let tipEl = null;
export function initTips() {
  tipEl = document.getElementById('tip');
  document.addEventListener('mouseover', (e) => {
    const el = e.target.closest('[data-tip]');
    if (!el) { tipEl.hidden = true; return; }
    tipEl.innerHTML = el.dataset.tip;
    tipEl.hidden = false;
  });
  document.addEventListener('mousemove', (e) => {
    if (tipEl.hidden) return;
    const r = tipEl.getBoundingClientRect();
    let x = e.clientX + 14;
    let y = e.clientY + 16;
    if (x + r.width > window.innerWidth - 8) x = e.clientX - r.width - 14;
    if (y + r.height > window.innerHeight - 8) y = e.clientY - r.height - 12;
    tipEl.style.transform = `translate(${Math.max(4, x)}px, ${Math.max(4, y)}px)`;
  });
  document.addEventListener('mouseleave', () => { tipEl.hidden = true; });
  document.addEventListener('scroll', () => { tipEl.hidden = true; }, true);
}

// data-tip value: escaped HTML (title + lines)
export function tipHtml(title, lines = []) {
  return esc(`<b>${esc(title)}</b>${lines.map((l) => `<div>${esc(l)}</div>`).join('')}`);
}

/* ------------------------------------------------------------------ */
/* Small UI pieces                                                     */
/* ------------------------------------------------------------------ */

export function ring(pct, size = 64, stroke = 7, color = 'var(--accent)') {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const p = clamp(pct, 0, 1);
  return `<svg class="ring" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true">
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--track)" stroke-width="${stroke}"/>
    <circle class="ring-arc" cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-width="${stroke}" stroke-linecap="round"
      stroke-dasharray="${(c * p).toFixed(2)} ${c.toFixed(2)}" transform="rotate(-90 ${size / 2} ${size / 2})" style="--c:${c.toFixed(2)}"/></svg>`;
}

export function deltaBadge(cur, prev) {
  if (!prev && !cur) return '<span class="delta eq">—</span>';
  if (!prev) return `<span class="delta up">${ic('arrowUp')}${esc(t('stats.new'))}</span>`;
  const d = (cur - prev) / prev;
  if (Math.abs(d) < 0.02) return `<span class="delta eq">${esc(t('stats.same'))}</span>`;
  return `<span class="delta ${d > 0 ? 'up' : 'down'}">${ic(d > 0 ? 'arrowUp' : 'arrowDown')}${Math.round(Math.abs(d) * 100)}%</span>`;
}

export function emptyState(icon, title, text, btn) {
  return `<div class="empty"><div class="empty-ic">${ic(icon)}</div><h3>${esc(title)}</h3><p>${esc(text)}</p>${btn || ''}</div>`;
}

export function taskDot(name) {
  return `<i class="dot" style="background:${store.color(name)}"></i>`;
}

export const PALETTE = 8;

// Set by app.js; views call router.go('study', docId) to switch sections.
export const router = { go: () => {}, id: null };

// App window entry: sidebar navigation, routing, look (language, theme,
// light/dark), live tick and keyboard shortcuts.
import { store, router, t, ic, esc, FT, isEditing, initTips, closeTopModal, toast } from './core.js';
import home from './views/home.js';
import timer from './views/timer.js';
import planner from './views/planner.js';
import study from './views/study.js';
import cards from './views/cards.js';
import seminar from './views/seminar.js';
import rooms from './views/rooms.js';
import tasks from './views/tasks.js';
import stats from './views/stats.js';
import shortcuts from './views/shortcuts.js';
import inbox from './views/inbox.js';
import settings from './views/settings.js';
import account from './views/account.js';

const VIEWS = [
  ['home', 'home', home, 'workspace'],
  ['timer', 'timer', timer, 'workspace'],
  ['planner', 'grid', planner, 'workspace'],
  ['study', 'book', study, 'create'],
  ['cards', 'cards', cards, 'create'],
  ['seminar', 'window', seminar, 'create'],
  ['rooms', 'users', rooms, 'connect'],
  ['tasks', 'tasks', tasks, 'connect'],
  ['stats', 'chart', stats, 'connect'],
  ['shortcuts', 'keyboard', shortcuts, 'system'],
  ['inbox', 'inbox', inbox, 'system'],
  ['settings', 'sliders', settings, 'system'],
];

// Pages that are not in the sidebar.
const HIDDEN = [['account', 'lock', account]];
const findView = (id) => VIEWS.find((x) => x[0] === id) || HIDDEN.find((x) => x[0] === id);
const unlocked = () => !!(store.S && store.S.license && store.S.license.active);

const viewRoot = document.getElementById('view');
const nav = document.getElementById('nav');
const sideTimer = document.getElementById('sideTimer');
const updateBanner = document.getElementById('updateBanner');
const splashEl = document.getElementById('appSplash');
const chEl = document.getElementById('pwCrosshair');
const splashStart = Date.now();
let cur = null;
let pending = false;
let lang = null;
let wasLocked = false;
let updState = null;
let bannerDismissed = '';
let chMode = 'off';
let chRaf = 0;
let chPos = { x: -100, y: -100 };

function hideSplash() {
  if (!splashEl || splashEl.dataset.gone) return;
  splashEl.dataset.gone = '1';
  const wait = Math.max(0, 820 - (Date.now() - splashStart));
  setTimeout(() => {
    splashEl.classList.add('out');
    setTimeout(() => splashEl.remove(), 420);
  }, wait);
}
if (splashEl) splashEl.addEventListener('click', () => { splashEl.classList.add('out'); setTimeout(() => splashEl.remove(), 250); });

function applyCrosshair(mode) {
  chMode = mode || 'off';
  if (!chEl) return;
  const active = chMode !== 'off';
  chEl.hidden = !active;
  chEl.dataset.mode = chMode;
  document.body.classList.toggle('custom-ch', active);
}
document.addEventListener('mousemove', (e) => {
  if (chMode === 'off' || !chEl) return;
  chPos.x = e.clientX;
  chPos.y = e.clientY;
  if (!chRaf) {
    chRaf = requestAnimationFrame(() => {
      chRaf = 0;
      chEl.style.transform = `translate3d(${chPos.x}px, ${chPos.y}px, 0)`;
      if (chEl.classList.contains('idle')) chEl.classList.remove('idle');
    });
  }
}, { passive: true });
document.addEventListener('mouseleave', () => { if (chEl) chEl.classList.add('idle'); });
document.addEventListener('mousedown', () => { if (chEl && chMode !== 'off') chEl.classList.add('down'); });
document.addEventListener('mouseup', () => { if (chEl && chMode !== 'off') chEl.classList.remove('down'); });

function applyLook(S) {
  const s = S.settings;
  I18N.setLang(s.language);
  const html = document.documentElement;
  html.lang = s.language;
  html.dir = I18N.dir();
  const dark = s.appearance === 'dark' || (s.appearance === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  html.classList.toggle('dark', dark);
  html.classList.toggle('light', !dark);
  document.body.dataset.theme = s.theme;
  document.body.classList.toggle('locked', !unlocked());
  document.body.classList.toggle('eco', s.ecoMode !== false);
  html.style.setProperty('--app-fs', `${(14 * (s.appFontScale || 1)).toFixed(1)}px`);
  html.style.setProperty('--note-fs', `${s.noteFontSize || 15}px`);
  applyCrosshair(s.crosshair || 'off');
  const spTag = document.getElementById('spTag');
  if (spTag) spTag.textContent = t('splash.tag');
  document.title = `Planorwise · ${t(`nav.${router.id || 'home'}`)}`;
}

function buildNav() {
  let lastSec = '';
  nav.innerHTML = VIEWS.map(([id, icon, _mod, sec], i) => {
    const hdr = sec && sec !== lastSec ? `<div class="nav-sec">${esc(t(`sec.${sec}`))}</div>` : '';
    lastSec = sec;
    return `${hdr}<button class="nav-item${id === router.id ? ' on' : ''}" data-go="${id}" title="${esc(`${t(`nav.${id}`)}${i < 10 ? `  (Ctrl+${(i + 1) % 10})` : ''}`)}">
      ${ic(icon)}<span>${esc(t(`nav.${id}`))}</span>${id === 'cards' ? '<em class="nav-badge" data-badge="cards"></em>' : id === 'inbox' ? '<em class="nav-badge hot" data-badge="inbox"></em>' : ''}</button>`;
  }).join('');
  document.querySelector('.brand').innerHTML = `${ICONS.logo('brand-logo')}${ICONS.wordmark}`;
  sideTimer.innerHTML = `<button class="st-play" data-r="play"></button>
    <button class="st-info" data-r="open"><span class="st-time" data-r="time">00:00</span><span class="st-task"><i class="dot"></i><span data-r="task"></span></span></button>`;
  sideTimer.querySelector('[data-r=play]').addEventListener('click', () => api.act('toggle'));
  sideTimer.querySelector('[data-r=open]').addEventListener('click', () => go('timer'));
  updateBadges();
  tickSide(Date.now());
}

function updateBadges() {
  const b = nav.querySelector('[data-badge=cards]');
  if (b && store.S) {
    const now = Date.now();
    const due = store.S.cards.filter((c) => (c.due || 0) <= now).length;
    b.textContent = due > 99 ? '99+' : due || '';
    b.hidden = !due;
  }
  const ib = nav.querySelector('[data-badge=inbox]');
  if (ib && store.S) {
    const inboxData = store.S.inbox || { readIds: [], items: [] };
    const read = new Set(inboxData.readIds || []);
    let count = (inboxData.items || []).filter((it) => !read.has(it.id)).length;
    if (updState && updState.status === 'available' && !count) count = 1;
    ib.textContent = count > 99 ? '99+' : count || '';
    ib.hidden = !count;
  }
}

function renderUpdateBanner() {
  if (!updateBanner) return;
  const s = updState;
  const show = s && (s.status === 'available' || s.status === 'downloading' || s.status === 'verifying' || s.status === 'installing')
    && s.latest && bannerDismissed !== s.latest.version;
  updateBanner.hidden = !show;
  if (!show) return;
  const busy = s.status === 'downloading' || s.status === 'verifying' || s.status === 'installing';
  const label = s.status === 'downloading'
    ? `${t('upd.downloading')} ${s.progress || 0}%`
    : s.status === 'verifying' ? t('upd.verifying')
      : s.status === 'installing' ? t('upd.installing')
        : t('upd.banner', { v: s.latest.version });
  updateBanner.innerHTML = `<span class="ub-ic">${ic('rocket')}</span>
    <span class="ub-text"><b>${esc(label)}</b>${!busy && s.latest.title ? `<small>${esc(s.latest.title)}</small>` : ''}</span>
    ${busy ? `<div class="ub-bar"><i style="width:${s.progress || 0}%"></i></div>`
      : `<button class="btn primary sm" id="ubGo">${ic('download')}<span>${esc(t('upd.updateNow'))}</span></button>
         <button class="btn ghost sm" id="ubOpen">${esc(t('nav.inbox'))}</button>
         <button class="icon-btn sm" id="ubClose" title="${esc(t('common.close'))}">${ic('close')}</button>`}`;
  const goBtn = updateBanner.querySelector('#ubGo');
  if (goBtn) goBtn.addEventListener('click', () => api.installUpdate());
  const openBtn = updateBanner.querySelector('#ubOpen');
  if (openBtn) openBtn.addEventListener('click', () => go('inbox'));
  const closeBtn = updateBanner.querySelector('#ubClose');
  if (closeBtn) closeBtn.addEventListener('click', () => { bannerDismissed = s.latest.version; renderUpdateBanner(); });
}

function go(id, arg) {
  if (store.S && !unlocked()) id = 'account'; // everything needs Planorwise Pro
  const v = findView(id);
  if (!v) return;
  if (cur && cur.leave) cur.leave();
  router.id = id;
  cur = v[2];
  pending = false;
  if (location.hash.slice(1) !== id) history.replaceState(null, '', `#${id}`);
  const el = document.createElement('section');
  el.className = `page page-${id}`;
  viewRoot.replaceChildren(el);
  viewRoot.scrollTop = 0;
  document.body.classList.remove('reading');
  nav.querySelectorAll('.nav-item').forEach((b) => b.classList.toggle('on', b.dataset.go === id));
  document.title = `Planorwise · ${t(`nav.${id}`)}`;
  cur.enter(el, arg);
}
router.go = go;

function refresh() {
  if (!cur || !cur.render) return;
  if (isEditing() || document.querySelector('.modal-wrap')) { pending = true; return; }
  const top = viewRoot.scrollTop;
  cur.render();
  viewRoot.scrollTop = top;
}

// Redraw once the user stops typing / closes a dialog.
function catchUp() {
  setTimeout(() => {
    if (pending && !isEditing() && !document.querySelector('.modal-wrap')) { pending = false; refresh(); }
  }, 220);
}
document.addEventListener('focusout', catchUp);
document.addEventListener('mouseup', catchUp);

function onState(st) {
  const first = !store.S;
  store.set(st);
  applyLook(st);
  if (first || st.settings.language !== lang) {
    lang = st.settings.language;
    buildNav();
    if (!first && cur) {
      // language changed: rebuild the page in the new language / direction
      const id = router.id;
      cur = null;
      go(id);
      return;
    }
  }
  if (first) return;
  updateBadges();
  // the subscription started or ended
  if (!unlocked() && router.id !== 'account') { go('account'); return; }
  if (unlocked() && router.id === 'account' && wasLocked) { wasLocked = false; go('home'); return; }
  wasLocked = !unlocked();
  refresh();
}

function tickSide(now) {
  if (!store.S) return;
  const v = FT.timerView(store.S, now);
  sideTimer.dataset.status = v.status;
  const time = sideTimer.querySelector('[data-r=time]');
  const s = FT.fmtShort(v.ms, v.down);
  if (time.textContent !== s) time.textContent = s;
  const task = sideTimer.querySelector('[data-r=task]');
  if (task.textContent !== v.task) {
    task.textContent = v.task;
    sideTimer.querySelector('.st-task .dot').style.background = store.color(v.task);
  }
  const play = sideTimer.querySelector('[data-r=play]');
  const icon = v.status === 'focus' ? 'pause' : 'play';
  if (play.dataset.i !== icon) {
    play.dataset.i = icon;
    play.innerHTML = ic(icon);
  }
  play.title = t(v.status === 'focus' ? 'act.break' : store.S.active ? 'act.resume' : 'act.start');
}

// Adaptive low-CPU ticker: sleeps when window is hidden or idle; only ticks
// at 1s when timer/study is active (and 250ms only on the Timer view itself).
let tickTimer = null;
function scheduleTick() {
  clearTimeout(tickTimer);
  if (document.hidden) return;
  const active = !!(store.S && store.S.active && store.S.active.cur);
  const studying = router.id === 'study' && document.body.classList.contains('reading');
  const ms = active && router.id === 'timer' ? 300 : (active || studying ? 1000 : 5000);
  tickTimer = setTimeout(() => {
    if (!document.hidden && store.S) {
      const now = Date.now();
      tickSide(now);
      if (cur && cur.tick) cur.tick(now);
    }
    scheduleTick();
  }, ms);
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && store.S) { tickSide(Date.now()); scheduleTick(); }
  else clearTimeout(tickTimer);
});
window.addEventListener('blur', () => document.body.classList.add('win-blur'));
window.addEventListener('focus', () => { document.body.classList.remove('win-blur'); if (store.S) scheduleTick(); });

nav.addEventListener('click', (e) => {
  const b = e.target.closest('[data-go]');
  if (b) go(b.dataset.go);
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && closeTopModal()) { e.preventDefault(); return; }
  if (e.ctrlKey && !e.altKey && /^[0-9]$/.test(e.key)) {
    const v = VIEWS[(Number(e.key) + 9) % 10];
    if (v) { e.preventDefault(); go(v[0]); }
    return;
  }
  if (e.key === ' ' && !isEditing() && !document.querySelector('.modal-wrap') && document.activeElement === document.body
    && !document.body.classList.contains('reading') && router.id !== 'cards') {
    e.preventDefault();
    api.act('toggle');
  }
});

matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (store.S) applyLook(store.S); });

api.onEvent((ev) => {
  if (!ev) return;
  if (ev.type === 'saved') toast(t('w.saved', { d: FT.fmtDur(ev.focus) }), 'check');
  else if (ev.type === 'timestamp' && document.hasFocus()) toast(t('w.marked', { t: FT.fmtShort(ev.focus) }), 'flag');
});
api.onNav((section) => { if (section) go(section); });
api.onState((st) => { onState(st); scheduleTick(); });
api.onUpdate((s) => {
  updState = s;
  updateBadges();
  renderUpdateBanner();
  if (inbox.onUpdate) inbox.onUpdate(s);
});

initTips();
api.getUpdateState().then((s) => { updState = s; updateBadges(); renderUpdateBanner(); });
api.getState().then((st) => {
  onState(st);
  scheduleTick();
  const start = location.hash.slice(1);
  wasLocked = !unlocked();
  go(findView(start) ? start : 'home');
  hideSplash();
});

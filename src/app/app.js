// App window entry: sidebar navigation, routing, look (language, theme,
// light/dark), live tick and keyboard shortcuts.
import { store, router, t, ic, esc, FT, isEditing, initTips, closeTopModal, toast } from './core.js';
import home from './views/home.js';
import timer from './views/timer.js';
import planner from './views/planner.js';
import study from './views/study.js';
import cards from './views/cards.js';
import rooms from './views/rooms.js';
import tasks from './views/tasks.js';
import stats from './views/stats.js';
import shortcuts from './views/shortcuts.js';
import settings from './views/settings.js';
import account from './views/account.js';

const VIEWS = [
  ['home', 'home', home],
  ['timer', 'timer', timer],
  ['planner', 'grid', planner],
  ['study', 'book', study],
  ['cards', 'cards', cards],
  ['rooms', 'users', rooms],
  ['tasks', 'tasks', tasks],
  ['stats', 'chart', stats],
  ['shortcuts', 'keyboard', shortcuts],
  ['settings', 'sliders', settings],
];

// Pages that are not in the sidebar.
const HIDDEN = [['account', 'lock', account]];
const findView = (id) => VIEWS.find((x) => x[0] === id) || HIDDEN.find((x) => x[0] === id);
const unlocked = () => !!(store.S && store.S.license && store.S.license.active);

const viewRoot = document.getElementById('view');
const nav = document.getElementById('nav');
const sideTimer = document.getElementById('sideTimer');
let cur = null;
let pending = false;
let lang = null;
let wasLocked = false;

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
  document.title = `Planorwise · ${t(`nav.${router.id || 'home'}`)}`;
}

function buildNav() {
  nav.innerHTML = VIEWS.map(([id, icon], i) => `<button class="nav-item${id === router.id ? ' on' : ''}" data-go="${id}" title="${esc(`${t(`nav.${id}`)}  (Ctrl+${(i + 1) % 10})`)}">
    ${ic(icon)}<span>${esc(t(`nav.${id}`))}</span>${id === 'cards' ? '<em class="nav-badge" data-badge="cards"></em>' : ''}</button>`).join('');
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
  if (!b || !store.S) return;
  const now = Date.now();
  const due = store.S.cards.filter((c) => (c.due || 0) <= now).length;
  b.textContent = due > 99 ? '99+' : due || '';
  b.hidden = !due;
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

setInterval(() => {
  const now = Date.now();
  tickSide(now);
  if (cur && cur.tick) cur.tick(now);
}, 250);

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
api.onState(onState);

initTips();
api.getState().then((st) => {
  onState(st);
  const start = location.hash.slice(1);
  wasLocked = !unlocked();
  go(findView(start) ? start : 'home');
});

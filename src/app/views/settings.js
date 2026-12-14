// Settings: language, look & themes (25 themes with category filter), widget,
// days & goal, alerts, performance (Eco Mode + Rust engine), updates, data and about.
import { t, ic, esc, FT, store, toast, router } from '../core.js';

let el = null;
let info = null;
let themeCat = 'all'; // all | dark | vibrant | light

const THEMES = [
  { id: 'violet', cat: 'dark' },
  { id: 'glass', cat: 'dark' },
  { id: 'ocean', cat: 'dark' },
  { id: 'aurora', cat: 'vibrant' },
  { id: 'midnight', cat: 'dark' },
  { id: 'dracula', cat: 'dark' },
  { id: 'nord', cat: 'dark' },
  { id: 'catppuccin', cat: 'dark' },
  { id: 'emerald', cat: 'dark' },
  { id: 'crimson', cat: 'dark' },
  { id: 'amber', cat: 'dark' },
  { id: 'espresso', cat: 'dark' },
  { id: 'forest', cat: 'dark' },
  { id: 'sunset', cat: 'vibrant' },
  { id: 'rose', cat: 'vibrant' },
  { id: 'neon', cat: 'vibrant' },
  { id: 'cyberpunk', cat: 'vibrant' },
  { id: 'clear', cat: 'vibrant' },
  { id: 'paper', cat: 'light' },
  { id: 'sand', cat: 'light' },
  { id: 'mono', cat: 'light' },
  { id: 'matcha', cat: 'light' },
  { id: 'sakura', cat: 'light' },
  { id: 'arctic', cat: 'light' },
  { id: 'lavender', cat: 'light' },
];

const upd = (patch) => api.updateSettings(patch);

function sw(id, on) {
  return `<input type="checkbox" class="switch" id="${id}" ${on ? 'checked' : ''}>`;
}

function row(icon, title, hint, control) {
  return `<div class="set-row"><span class="set-ic">${ic(icon)}</span><div class="set-text"><b>${esc(title)}</b>${hint ? `<small class="muted">${esc(hint)}</small>` : ''}</div><div class="set-ctl">${control}</div></div>`;
}

function miniWidget(theme) {
  return `<div class="mini-w" data-theme="${theme}"><div class="mw-card">
    <div class="mw-left"><div class="mw-row"><b>59</b><span>${esc(t('unit.sec'))}</span></div><div class="mw-row"><b>2</b><span>${esc(t('unit.min'))}</span></div></div>
    <div class="mw-right"><div class="mw-panel"><i class="mw-line"></i><i class="mw-pill"></i></div><div class="mw-panel ctr"><i></i><i class="big"></i><i></i></div></div></div></div>`;
}

function render() {
  if (!el) return;
  const s = store.S.settings;
  const shownThemes = themeCat === 'all' ? THEMES : THEMES.filter((x) => x.cat === themeCat);
  el.innerHTML = `
    <header class="page-head"><div><h1>${esc(t('nav.settings'))}</h1><p class="muted">${esc(t('set.sub'))}</p></div></header>

    <section class="card acct-mini">${(() => { const l = store.S.license || {}; return `<span class="pro-badge big">PRO</span>
      <div class="am-text"><b>${esc(l.name || '')}</b><small class="muted">${esc(l.email || '')} · ${esc(l.proUntil ? t('acct.until', { d: I18N.fmtDate(l.proUntil, 'long') }) : '')}</small></div>
      <button class="btn sm" id="acctOpen">${ic('users')}<span>${esc(t('acct.manage'))}</span></button>`; })()}</section>

    <section class="card">
      <div class="card-head"><h2>${ic('globe')}${esc(t('set.language'))}</h2></div>
      <div class="lang-pick">
        <button class="lang${s.language === 'en' ? ' on' : ''}" data-lang="en"><b>English</b><small>Aa</small></button>
        <button class="lang${s.language === 'ckb' ? ' on' : ''}" data-lang="ckb" dir="rtl"><b>کوردی</b><small>سۆرانی</small></button>
      </div>
    </section>

    <section class="card">
      <div class="card-head"><h2>${ic('palette')}${esc(t('set.look'))}</h2>
        <div class="seg small">${[['dark', 'moon'], ['light', 'sun'], ['auto', 'monitor']].map(([k, icon]) => `<button class="seg-b${s.appearance === k ? ' on' : ''}" data-app="${k}">${ic(icon)}${esc(t(`app.${k}`))}</button>`).join('')}</div></div>
      <div class="theme-bar">
        <p class="muted small">${esc(t('set.themeHint'))}</p>
        <div class="seg small">
          ${['all', 'dark', 'vibrant', 'light'].map((c) => `<button class="seg-b${themeCat === c ? ' on' : ''}" data-tcat="${c}">${esc(t(`theme.cat.${c}`))}</button>`).join('')}
        </div>
      </div>
      <div class="theme-grid">${shownThemes.map((th, i) => `<button class="theme-tile${s.theme === th.id ? ' on' : ''}" data-theme-pick="${th.id}" style="--d:${Math.min(i, 12) * 20}ms">
        ${miniWidget(th.id)}<span>${esc(t(`theme.${th.id}`))}${s.theme === th.id ? ic('check') : ''}</span></button>`).join('')}</div>
    </section>

    <section class="card">
      <div class="card-head"><h2>${ic('cpu')}${esc(t('set.perf'))}</h2>
        ${info && info.engine ? `<span class="badge good">${ic('bolt')}${esc(info.engine.backend)}</span>` : ''}</div>
      ${row('bolt', t('set.eco'), t('set.ecoHint'), sw('eco', s.ecoMode !== false))}
      ${row('rocket', t('set.autoUpd'), t('set.autoUpdHint'), sw('autoUpd', s.autoCheckUpdates !== false))}
      <div class="set-row"><span class="set-ic">${ic('inbox')}</span>
        <div class="set-text"><b>${esc(t('nav.inbox'))}</b><small class="muted">${esc(t('inbox.sub'))}</small></div>
        <div class="set-ctl"><button class="btn sm" id="openInbox">${ic('inbox')}<span>${esc(t('nav.inbox'))}</span></button>
          <button class="btn ghost sm" id="checkUpd">${ic('refresh')}<span>${esc(t('upd.check'))}</span></button></div></div>
    </section>

    <section class="card">
      <div class="card-head"><h2>${ic('window')}${esc(t('set.widget'))}</h2>
        <span class="row-btns"><button class="btn ghost sm" id="showW">${ic('eye')}<span>${esc(t('tray.showWidget'))}</span></button>
        <button class="btn ghost sm" id="resetW">${ic('refresh')}<span>${esc(t('tray.resetPos'))}</span></button></span></div>
      ${row('layers', t('set.layout'), t('set.layoutHint'), `<div class="seg small">${['stacked', 'classic'].map((l) => `<button class="seg-b${s.layout === l ? ' on' : ''}" data-layout="${l}">${esc(t(`layout.${l}`))}</button>`).join('')}</div>`)}
      ${row('eye', t('set.opacity'), t('set.opacityHint'), `<input type="range" class="range" id="opacity" min="0" max="1" step="0.05" value="${s.opacity}"><span class="val" id="opacityVal">${FT.pct(s.opacity)}</span>`)}
      ${row('expand', t('set.scale'), '', `<input type="range" class="range" id="scale" min="0.6" max="1.8" step="0.05" value="${s.widgetScale}"><span class="val" id="scaleVal">${FT.pct(s.widgetScale)}</span>`)}
      ${row('minus', t('set.compact'), t('set.compactHint'), sw('compact', s.compact))}
      ${row('pin', t('set.onTop'), '', sw('onTop', s.alwaysOnTop))}
      ${row('sliders', t('set.autoHide'), '', sw('autoHide', s.autoHideControls))}
      ${row('lock', t('set.lock'), t('set.lockHint'), sw('lock', s.clickThrough))}
    </section>

    <section class="card">
      <div class="card-head"><h2>${ic('target')}${esc(t('set.day'))}</h2></div>
      ${row('target', t('set.goal'), t('set.goalHint'), `<input type="range" class="range" id="goal" min="0.5" max="16" step="0.5" value="${s.dailyGoalHours}"><span class="val" id="goalVal">${esc(FT.fmtDur(s.dailyGoalHours * FT.HOUR))}</span>`)}
      ${row('sun', t('set.dayStart'), t('set.dayStartHint'), `<select class="input" id="dayStart">${Array.from({ length: 13 }, (_, h) => `<option value="${h}" ${s.dayStartHour === h ? 'selected' : ''}>${esc(FT.fmtTime(new Date(2020, 0, 1, h).getTime(), s.clock24))}</option>`).join('')}</select>`)}
      ${row('calendar', t('set.weekStart'), '', `<select class="input" id="weekStart">${[1, 6, 0].map((d) => `<option value="${d}" ${s.weekStartsOn === d ? 'selected' : ''}>${esc(I18N.weekday(d))}</option>`).join('')}</select>`)}
      ${row('clock', t('set.clock24'), '', sw('clock24', s.clock24))}
    </section>

    <section class="card">
      <div class="card-head"><h2>${ic('bell')}${esc(t('set.alerts'))}</h2></div>
      ${row('volume', t('set.sound'), t('set.soundHint'), sw('sound', s.sound))}
      ${row('bell', t('set.notifications'), '', sw('notif', s.notifications))}
      ${row('eye', t('set.eye'), t('set.eyeHint'), `<select class="input" id="eye">${[0, 20, 30, 45, 60].map((m) => `<option value="${m}" ${s.eyeReminderMin === m ? 'selected' : ''}>${esc(m ? t('set.every', { n: m }) : t('common.off'))}</option>`).join('')}</select>`)}
      ${row('monitor', t('set.login'), t('set.loginHint'), sw('login', s.openAtLogin))}
    </section>

    <section class="card">
      <div class="card-head"><h2>${ic('folder')}${esc(t('set.data'))}</h2></div>
      <p class="muted small">${esc(t('set.dataHint'))}</p>
      <div class="row-btns">
        <button class="btn" id="csv">${ic('download')}<span>${esc(t('data.exportCsv'))}</span></button>
        <button class="btn" id="backup">${ic('download')}<span>${esc(t('data.backup'))}</span></button>
        <button class="btn" id="restore">${ic('upload')}<span>${esc(t('data.restore'))}</span></button>
        <button class="btn ghost" id="folder">${ic('folder')}<span>${esc(t('data.folder'))}</span></button>
      </div>
    </section>

    <section class="card about">
      ${ICONS.logo('about-logo')}
      <div><div class="about-name">${ICONS.wordmark}</div>
        <p class="muted">${esc(t('about.text'))}</p>
        <small class="muted">${esc(t('about.version', { v: info ? info.version : '' }))}</small></div>
    </section>`;
  bind();
}

function bind() {
  const q = (s) => el.querySelector(s);
  const click = (sel, fn) => el.querySelectorAll(sel).forEach((b) => b.addEventListener('click', () => fn(b)));
  const chk = (id, fn) => q(`#${id}`).addEventListener('change', (e) => fn(e.target.checked));
  click('[data-lang]', (b) => upd({ language: b.dataset.lang }));
  click('[data-app]', (b) => upd({ appearance: b.dataset.app }));
  click('[data-tcat]', (b) => { themeCat = b.dataset.tcat; render(); });
  click('[data-theme-pick]', (b) => upd({ theme: b.dataset.themePick }));
  click('[data-layout]', (b) => upd({ layout: b.dataset.layout }));
  const range = (id, valId, fmt, key) => {
    const r = q(`#${id}`);
    r.addEventListener('input', () => { q(`#${valId}`).textContent = fmt(Number(r.value)); });
    r.addEventListener('change', () => upd({ [key]: Number(r.value) }));
  };
  range('opacity', 'opacityVal', FT.pct, 'opacity');
  range('scale', 'scaleVal', FT.pct, 'widgetScale');
  range('goal', 'goalVal', (v) => FT.fmtDur(v * FT.HOUR), 'dailyGoalHours');
  chk('eco', (v) => upd({ ecoMode: v }));
  chk('autoUpd', (v) => upd({ autoCheckUpdates: v }));
  chk('compact', (v) => upd({ compact: v }));
  chk('onTop', (v) => upd({ alwaysOnTop: v }));
  chk('autoHide', (v) => upd({ autoHideControls: v }));
  chk('lock', (v) => { upd({ clickThrough: v }); if (v) toast(t('set.lockedToast'), 'lock'); });
  chk('clock24', (v) => upd({ clock24: v }));
  chk('sound', (v) => upd({ sound: v }));
  chk('notif', (v) => upd({ notifications: v }));
  chk('login', (v) => upd({ openAtLogin: v }));
  q('#dayStart').addEventListener('change', (e) => upd({ dayStartHour: Number(e.target.value) }));
  q('#weekStart').addEventListener('change', (e) => upd({ weekStartsOn: Number(e.target.value) }));
  q('#eye').addEventListener('change', (e) => upd({ eyeReminderMin: Number(e.target.value) }));
  q('#acctOpen').addEventListener('click', () => router.go('account'));
  q('#openInbox').addEventListener('click', () => router.go('inbox'));
  q('#checkUpd').addEventListener('click', async () => {
    const res = await api.checkUpdates();
    if (res && res.status === 'available') router.go('inbox');
    else if (res && res.status === 'up-to-date') toast(t('upd.upToDate'), 'check');
    else toast(t('upd.err'), 'warn');
  });
  q('#showW').addEventListener('click', () => api.showWidget());
  q('#resetW').addEventListener('click', () => api.resetWidget());
  q('#csv').addEventListener('click', () => api.exportCSV());
  q('#backup').addEventListener('click', () => api.exportBackup());
  q('#restore').addEventListener('click', async () => {
    const r = await api.importBackup();
    if (r && r.ok) toast(t('data.restored'), 'check');
    else if (r && r.error) toast(t('data.invalid'), 'warn');
  });
  q('#folder').addEventListener('click', () => api.openDataFolder());
}

export default {
  async enter(root) {
    el = root;
    if (!info) info = await api.appInfo();
    render();
  },
  render,
  leave() { el = null; },
};

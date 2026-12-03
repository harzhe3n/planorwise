// Account & Planorwise Pro: sign in / create an account, activate a license
// key, and see how long the subscription lasts.
import { t, ic, esc, FT, store, toast, confirmBox } from '../core.js';

let el = null;
let mode = 'login'; // login | signup
let busy = false;
let showServer = false;

const L = () => store.S.license || { status: 'signedout' };
const fmtDate = (ts) => I18N.fmtDate(ts, 'long');

function errText(code) {
  const map = {
    login: 'acct.err.login', exists: 'acct.err.exists', email: 'acct.err.email', password: 'acct.err.password', name: 'acct.err.name',
    key: 'acct.err.key', used: 'acct.err.used', slow: 'acct.err.slow', network: 'acct.err.network', noserver: 'acct.err.noserver',
    banned: 'acct.err.banned', devices: 'acct.err.devices',
  };
  return t(map[code] || 'acct.err.other');
}

function serverRow() {
  const l = L();
  let host = l.server;
  try { host = new URL(l.server).host; } catch (_) { /* keep */ }
  return showServer
    ? `<div class="ac-server"><input class="input" id="acServer" value="${esc(l.server)}" placeholder="https://…" spellcheck="false"><button class="btn sm" id="acServerSave">${esc(t('common.save'))}</button></div>`
    : `<button class="link-btn ac-server-link" id="acServerEdit">${ic('globe')}${esc(t('acct.server', { host: host || '—' }))}</button>`;
}

function authHtml() {
  const su = mode === 'signup';
  return `<div class="ac-card card">
    <div class="ac-brand">${ICONS.logo('ac-logo')}${ICONS.wordmark}</div>
    <h2>${esc(t(su ? 'acct.signupTitle' : 'acct.loginTitle'))}</h2>
    <p class="muted">${esc(t('acct.needPro'))}</p>
    <div class="seg ac-tabs"><button class="seg-b${su ? '' : ' on'}" data-mode="login">${esc(t('acct.login'))}</button><button class="seg-b${su ? ' on' : ''}" data-mode="signup">${esc(t('acct.signup'))}</button></div>
    <form id="acForm" class="ac-form">
      ${su ? `<label class="field"><span>${esc(t('acct.name'))}</span><input class="input" name="name" maxlength="30" autocomplete="name" required></label>` : ''}
      <label class="field"><span>${esc(t('acct.email'))}</span><input class="input" name="email" type="email" autocomplete="email" required spellcheck="false"></label>
      <label class="field"><span>${esc(t('acct.password'))}</span><input class="input" name="password" type="password" minlength="${su ? 8 : 1}" autocomplete="${su ? 'new-password' : 'current-password'}" required>
        ${su ? `<small class="muted">${esc(t('acct.pwHint'))}</small>` : ''}</label>
      <div class="ac-msg" id="acMsg" hidden></div>
      <button class="btn primary wide" type="submit">${ic(su ? 'sparkle' : 'door')}<span>${esc(t(su ? 'acct.signupBtn' : 'acct.loginBtn'))}</span></button>
    </form>
    ${serverRow()}
  </div>`;
}

function activateHtml() {
  const l = L();
  let lead = t('acct.activateLead');
  if (l.status === 'expired' && l.proUntil) lead = t('acct.endedOn', { d: fmtDate(l.proUntil) });
  if (l.status === 'offline') lead = t('acct.offline');
  if (l.status === 'devices') lead = t('acct.tooMany', { n: l.maxDevices });
  return `<div class="ac-card card">
    <div class="ac-brand">${ICONS.logo('ac-logo')}${ICONS.wordmark}<span class="pro-badge">PRO</span></div>
    <h2>${esc(t('acct.hi', { name: l.name || l.email }))}</h2>
    <p class="muted">${esc(lead)}</p>
    ${l.status === 'offline' ? `<button class="btn primary wide" id="acRetry">${ic('refresh')}<span>${esc(t('acct.retry'))}</span></button>` : keyForm()}
    <div class="ac-buy">${ic('info')}<span>${esc(t('acct.howToBuy'))}</span></div>
    <div class="row-btns ac-foot"><button class="btn ghost sm" id="acRefresh">${ic('refresh')}<span>${esc(t('acct.check'))}</span></button>
      <button class="btn ghost sm" id="acLogout">${ic('door')}<span>${esc(t('acct.logout'))}</span></button></div>
  </div>`;
}

function keyForm() {
  return `<form id="acKey" class="ac-form">
    <label class="field"><span>${esc(t('acct.key'))}</span><input class="input ac-key" name="key" placeholder="PW-XXXX-XXXX-XXXX-XXXX" spellcheck="false" autocomplete="off" required></label>
    <div class="ac-msg" id="acMsg" hidden></div>
    <button class="btn primary wide" type="submit">${ic('sparkle')}<span>${esc(t('acct.activate'))}</span></button></form>`;
}

function activeHtml() {
  const l = L();
  const total = 30;
  const pct = Math.min(1, l.daysLeft / total);
  return `<header class="page-head"><div><h1>${esc(t('acct.title'))}</h1><p class="muted">${esc(l.email)}</p></div></header>
    <div class="ac-grid">
      <section class="card ac-pro">
        <div class="ac-pro-top"><span class="pro-badge big">PRO</span><div><h2>${esc(t('acct.active'))}</h2>
          <p class="muted">${esc(t('acct.until', { d: fmtDate(l.proUntil) }))}</p></div></div>
        <div class="ac-days"><b>${l.daysLeft}</b><span>${esc(t('acct.daysLeft', { n: l.daysLeft }))}</span></div>
        <div class="ac-bar"><i style="width:${(pct * 100).toFixed(1)}%"></i></div>
        <h3>${esc(t('acct.extend'))}</h3>
        ${keyForm()}
      </section>
      <section class="card">
        <div class="card-head"><h2>${ic('users')}${esc(t('acct.profile'))}</h2></div>
        <div class="kv"><span class="muted">${esc(t('acct.name'))}</span><b>${esc(l.name)}</b></div>
        <div class="kv"><span class="muted">${esc(t('acct.email'))}</span><b>${esc(l.email)}</b></div>
        <div class="kv"><span class="muted">${esc(t('acct.lastCheck'))}</span><b>${esc(l.checkedAt ? FT.fmtTime(l.checkedAt, store.S.settings.clock24) : '—')}</b></div>
        <h3>${esc(t('acct.devices', { n: l.devices.length, m: l.maxDevices }))}</h3>
        <div class="ac-devs">${l.devices.map((d) => `<div class="ac-dev">${ic('monitor')}<span>${esc(d.name)}</span><small class="muted">${esc(d.last ? I18N.fmtDate(d.last, 'dayMonth') : '')}</small></div>`).join('')}</div>
        <div class="row-btns ac-foot"><button class="btn ghost sm" id="acRefresh">${ic('refresh')}<span>${esc(t('acct.check'))}</span></button>
          <button class="btn ghost sm danger" id="acLogout">${ic('door')}<span>${esc(t('acct.logout'))}</span></button></div>
      </section>
    </div>`;
}

function render() {
  if (!el || busy) return;
  const l = L();
  if (l.active) el.innerHTML = activeHtml();
  else el.innerHTML = `<div class="ac-wrap">${l.signedIn ? activateHtml() : authHtml()}</div>`;
  bind();
}

function msg(text, ok) {
  const m = el && el.querySelector('#acMsg');
  if (!m) { toast(text, ok ? 'check' : 'warn'); return; }
  m.hidden = false;
  m.className = `ac-msg${ok ? ' good' : ' bad'}`;
  m.innerHTML = `${ic(ok ? 'check' : 'warn')}<span>${esc(text)}</span>`;
}

async function run(kind, payload, btn) {
  if (busy) return null;
  busy = true;
  if (btn) { btn.disabled = true; btn.classList.add('loading'); }
  const r = await api.account(kind, payload);
  busy = false;
  if (btn) { btn.disabled = false; btn.classList.remove('loading'); }
  return r;
}

function bind() {
  const q = (s) => el.querySelector(s);
  el.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => { mode = b.dataset.mode; render(); }));
  const f = q('#acForm');
  if (f) f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(f));
    const r = await run(mode, d, f.querySelector('button[type=submit]'));
    if (r && r.error) { msg(errText(r.error)); return; }
    toast(t('acct.welcome', { name: r.license.name }), 'sparkle');
    render();
  });
  const k = q('#acKey');
  if (k) k.addEventListener('submit', async (e) => {
    e.preventDefault();
    const r = await run('redeem', { key: k.key.value }, k.querySelector('button[type=submit]'));
    if (r && r.error) { msg(errText(r.error)); return; }
    toast(t('acct.activated', { n: r.added }), 'sparkle');
    render();
  });
  const se = q('#acServerEdit');
  if (se) se.addEventListener('click', () => { showServer = true; render(); });
  const ss = q('#acServerSave');
  if (ss) ss.addEventListener('click', async () => {
    const r = await run('server', { server: q('#acServer').value });
    if (r && r.error) { toast(errText(r.error), 'warn'); return; }
    showServer = false;
    render();
  });
  const rf = q('#acRefresh');
  if (rf) rf.addEventListener('click', async () => { const r = await run('refresh', {}, rf); if (r && r.license && r.license.status === 'offline') toast(t('acct.err.network'), 'warn'); render(); });
  const rt = q('#acRetry');
  if (rt) rt.addEventListener('click', async () => { const r = await run('refresh', {}, rt); if (r && r.license && !r.license.active) toast(t('acct.err.network'), 'warn'); render(); });
  const lo = q('#acLogout');
  if (lo) lo.addEventListener('click', async () => {
    if (!(await confirmBox(t('acct.logoutConfirm'), t('acct.logout')))) return;
    await run('logout', {});
    mode = 'login';
    render();
  });
}

export default {
  enter(root) { el = root; el.classList.add('page-account'); render(); },
  render() {
    // don't wipe what you are typing
    if (el && el.querySelector('input:focus')) return;
    render();
  },
  leave() { el = null; },
};

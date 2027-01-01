// Account, FIB Pro Upgrade ($5 to 7514499567, 24h activation) & Google Drive Sync.
import { t, ic, esc, FT, store, toast, confirmBox } from '../core.js';

const FIB_NUMBER = '7514499567';

let el = null;
let mode = 'login'; // login | signup
let busy = false;
let showServer = false;
let showKeyForm = false;
let gdBusy = false;

const L = () => store.S.license || { status: 'signedout' };
const GD = () => store.S.gdrive || { connected: false };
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

function fibCardHtml(l) {
  if (l.fibPending) {
    return `<div class="fib-pending">
      <div class="fib-p-ic">${ic('clock')}</div>
      <div>
        <b>${esc(t('fib.pendingTitle'))}</b>
        <p class="muted small">${esc(t('fib.pendingText'))}</p>
      </div>
    </div>`;
  }
  return `<div class="fib-box">
    <div class="fib-head">
      <div><b>${esc(t('fib.title'))}</b><small class="muted">${esc(t('fib.lead'))}</small></div>
      <span class="pro-badge big">${esc(t('fib.amount'))}</span>
    </div>
    <div class="fib-num">
      <div><small class="muted">${esc(t('fib.numberLabel'))}</small><b>${FIB_NUMBER}</b></div>
      <button type="button" class="btn sm" id="fibCopy">${ic('copy')}<span>${esc(t('fib.copyNum'))}</span></button>
    </div>
    <form id="fibForm" class="ac-form">
      <label class="field"><span>${esc(t('fib.senderName'))}</span><input class="input" name="sender" maxlength="80" placeholder="${esc(t('fib.senderPh'))}" required></label>
      <label class="field"><span>${esc(t('fib.note'))}</span><input class="input" name="note" maxlength="160" placeholder="${esc(t('fib.notePh'))}"></label>
      <div class="ac-msg" id="acMsg" hidden></div>
      <button class="btn primary wide" type="submit">${ic('sparkle')}<span>${esc(t('fib.submit'))}</span></button>
    </form>
  </div>`;
}

function keyForm() {
  return `<form id="acKey" class="ac-form">
    <label class="field"><span>${esc(t('acct.key'))}</span><input class="input ac-key" name="key" placeholder="PW-XXXX-XXXX-XXXX-XXXX" spellcheck="false" autocomplete="off" required></label>
    <div class="ac-msg" id="acMsgKey" hidden></div>
    <button class="btn wide" type="submit">${ic('sparkle')}<span>${esc(t('acct.activate'))}</span></button></form>`;
}

function gdriveCardHtml() {
  const g = GD();
  const s = store.S.settings;
  return `<section class="card gd-card">
    <div class="card-head">
      <h2>${ic('folder')}${esc(t('gd.title'))}</h2>
      <span class="badge${g.connected ? ' good' : ''}">${esc(g.connected ? t('gd.connected', { email: g.email || 'Drive' }) : t('gd.notConnected'))}</span>
    </div>
    <p class="muted small">${esc(t('gd.sub'))}</p>
    ${g.connected ? `
      <div class="gd-meta">
        ${g.lastSync ? `<span class="pill-info">${ic('clock')}${esc(t('gd.lastSync', { d: fmtDate(g.lastSync) }))}</span>` : ''}
        <span class="pill-info">${ic('pdf')}${esc(t('gd.pdfs', { n: g.pdfCount || 0 }))}</span>
      </div>
      <div class="row-btns">
        <button class="btn primary sm" id="gdSync" ${gdBusy ? 'disabled' : ''}>${gdBusy ? '<i class="spin"></i>' : ic('upload')}<span>${esc(gdBusy ? t('gd.syncing') : t('gd.syncNow'))}</span></button>
        <button class="btn sm" id="gdRestore" ${gdBusy ? 'disabled' : ''}>${ic('download')}<span>${esc(t('gd.restore'))}</span></button>
        <button class="btn ghost sm danger" id="gdDisc">${ic('close')}<span>${esc(t('gd.disconnect'))}</span></button>
      </div>
      <label class="gd-auto"><input type="checkbox" class="switch" id="gdAuto" ${s.gdriveAutoSync ? 'checked' : ''}><span>${esc(t('gd.auto'))}</span></label>
    ` : `
      <label class="field"><span>${esc(t('gd.clientId'))}</span>
        <input class="input mono" id="gdCid" value="${esc(s.gdriveClientId || '')}" placeholder="1234567890-xxxx.apps.googleusercontent.com" spellcheck="false">
        <small class="muted">${esc(t('gd.clientIdHint'))}</small></label>
      <div class="row-btns"><button class="btn primary sm" id="gdConn" ${gdBusy ? 'disabled' : ''}>${ic('link')}<span>${esc(t('gd.connect'))}</span></button></div>
    `}
  </section>`;
}

function activateHtml() {
  const l = L();
  let lead = t('fib.lead');
  if (l.status === 'expired' && l.proUntil) lead = t('acct.endedOn', { d: fmtDate(l.proUntil) });
  if (l.status === 'offline') lead = t('acct.offline');
  if (l.status === 'devices') lead = t('acct.tooMany', { n: l.maxDevices });
  return `<div class="ac-card card wide-ac">
    <div class="ac-brand">${ICONS.logo('ac-logo')}${ICONS.wordmark}<span class="pro-badge">PRO</span></div>
    <h2>${esc(t('acct.hi', { name: l.name || l.email }))}</h2>
    <p class="muted">${esc(lead)}</p>
    ${l.status === 'offline' ? `<button class="btn primary wide" id="acRetry">${ic('refresh')}<span>${esc(t('acct.retry'))}</span></button>` : fibCardHtml(l)}
    <button type="button" class="link-btn ac-server-link" id="toggleKey">${esc(t('fib.haveKey'))}</button>
    ${showKeyForm ? keyForm() : ''}
    <div class="row-btns ac-foot"><button class="btn ghost sm" id="acRefresh">${ic('refresh')}<span>${esc(t('acct.check'))}</span></button>
      <button class="btn ghost sm" id="acLogout">${ic('door')}<span>${esc(t('acct.logout'))}</span></button></div>
  </div>`;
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
        ${fibCardHtml(l)}
      </section>
      <div class="ac-col">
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
        ${gdriveCardHtml()}
      </div>
    </div>`;
}

function render() {
  if (!el || busy) return;
  const l = L();
  if (l.active) el.innerHTML = activeHtml();
  else el.innerHTML = `<div class="ac-wrap">${l.signedIn ? activateHtml() : authHtml()}</div>`;
  bind();
}

function msg(text, ok, id = '#acMsg') {
  const m = el && el.querySelector(id);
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
  const fc = q('#fibCopy');
  if (fc) fc.addEventListener('click', () => { navigator.clipboard.writeText(FIB_NUMBER); toast(t('fib.copiedNum'), 'copy'); });
  const ff = q('#fibForm');
  if (ff) ff.addEventListener('submit', async (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(ff));
    const r = await run('fib', d, ff.querySelector('button[type=submit]'));
    if (r && r.error) { msg(errText(r.error)); return; }
    toast(t('fib.submittedToast'), 'check');
    render();
  });
  const tk = q('#toggleKey');
  if (tk) tk.addEventListener('click', () => { showKeyForm = !showKeyForm; render(); });
  const k = q('#acKey');
  if (k) k.addEventListener('submit', async (e) => {
    e.preventDefault();
    const r = await run('redeem', { key: k.key.value }, k.querySelector('button[type=submit]'));
    if (r && r.error) { msg(errText(r.error), false, '#acMsgKey'); return; }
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

  // Google Drive Cloud Sync bindings
  const gconn = q('#gdConn');
  if (gconn) gconn.addEventListener('click', async () => {
    const cid = (q('#gdCid') && q('#gdCid').value.trim()) || '';
    if (cid) await api.updateSettings({ gdriveClientId: cid });
    gdBusy = true; render();
    const r = await api.gdriveConnect(cid);
    gdBusy = false;
    if (r && r.error) toast(`${t('gd.err')}: ${r.error}`, 'warn');
    else toast(t('gd.connected', { email: (r.status && r.status.email) || 'Google Drive' }), 'check');
    render();
  });
  const gsync = q('#gdSync');
  if (gsync) gsync.addEventListener('click', async () => {
    gdBusy = true; render();
    const r = await api.gdriveSync();
    gdBusy = false;
    if (r && r.error) toast(`${t('gd.err')}: ${r.error}`, 'warn');
    else toast(t('gd.synced'), 'check');
    render();
  });
  const grest = q('#gdRestore');
  if (grest) grest.addEventListener('click', async () => {
    if (!(await confirmBox(t('gd.restore'), t('gd.restore'), false))) return;
    gdBusy = true; render();
    const r = await api.gdriveRestore();
    gdBusy = false;
    if (r && r.error) toast(`${t('gd.err')}: ${r.error}`, 'warn');
    else toast(t('gd.restored'), 'check');
    render();
  });
  const gdisc = q('#gdDisc');
  if (gdisc) gdisc.addEventListener('click', async () => { await api.gdriveDisconnect(); render(); });
  const gauto = q('#gdAuto');
  if (gauto) gauto.addEventListener('change', (e) => api.updateSettings({ gdriveAutoSync: e.target.checked }));
}

export default {
  enter(root) { el = root; el.classList.add('page-account'); render(); },
  render() {
    if (el && el.querySelector('input:focus')) return;
    render();
  },
  leave() { el = null; },
};

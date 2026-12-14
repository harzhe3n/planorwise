// Update Inbox: view available app updates, release notes, and server
// announcements, and install a new version with one click.
import { t, ic, esc, store, toast, emptyState } from '../core.js';

let el = null;
let upd = null;
let info = null;
let filter = 'all'; // all | unread | update

function fmtBytes(n) {
  if (!n) return '0 MB';
  const mb = n / (1024 * 1024);
  return `${mb.toFixed(1)} MB`;
}

function fmtDate(ts) {
  if (!ts) return '';
  try { return I18N.fmtDate(ts, 'long'); } catch (_) { return new Date(ts).toLocaleDateString(); }
}

function isNewer(remote, local) {
  const a = String(remote || '0').replace(/^v/i, '').split(/[-+]/)[0].split('.').map((n) => Number(n) || 0);
  const b = String(local || '0').replace(/^v/i, '').split(/[-+]/)[0].split('.').map((n) => Number(n) || 0);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) > (b[i] || 0);
  }
  return false;
}

function heroCard() {
  const cur = (upd && upd.currentVersion) || (info && info.version) || '2.2.0';
  const st = (upd && upd.status) || 'idle';
  const rel = upd && upd.latest;
  const hasNew = !!(rel && rel.version && isNewer(rel.version, cur));
  const busy = st === 'downloading' || st === 'verifying' || st === 'installing';

  let actionHtml = '';
  if (busy) {
    const label = st === 'downloading'
      ? `${t('upd.downloading')} ${upd.progress || 0}%${upd.totalBytes ? ` (${fmtBytes(upd.downloadedBytes)} / ${fmtBytes(upd.totalBytes)})` : ''}`
      : st === 'verifying' ? t('upd.verifying') : t('upd.installing');
    actionHtml = `<div class="upd-prog-wrap">
      <div class="upd-prog-top"><span>${esc(label)}</span><b>${upd.progress || 0}%</b></div>
      <div class="upd-prog"><i style="width:${upd.progress || 0}%"></i></div>
    </div>`;
  } else if (hasNew) {
    actionHtml = `<div class="upd-actions">
      <button class="btn primary lg" id="updInstall">${ic('rocket')}<span>${esc(t('upd.updateNow'))}</span></button>
      <button class="btn ghost" id="updCheck">${ic('refresh')}<span>${esc(t('upd.check'))}</span></button>
    </div>`;
  } else {
    actionHtml = `<div class="upd-actions">
      <button class="btn" id="updCheck" ${st === 'checking' ? 'disabled' : ''}>${st === 'checking' ? '<i class="spin"></i>' : ic('refresh')}<span>${esc(st === 'checking' ? t('upd.checking') : t('upd.check'))}</span></button>
    </div>`;
  }

  const notes = rel && rel.notes
    ? `<ul class="upd-notes">${rel.notes.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((l) => `<li>${esc(l.replace(/^[-•*]\s*/, ''))}</li>`).join('')}</ul>`
    : '';

  return `<section class="card upd-hero${hasNew ? ' has-new' : ''}">
    <div class="upd-hero-top">
      <div class="upd-ic">${ic(hasNew ? 'rocket' : 'check')}</div>
      <div class="upd-meta">
        <div class="upd-badges">
          <span class="badge">${esc(`v${cur}`)}</span>
          ${hasNew ? `<span class="pro-badge">${esc(`NEW v${rel.version}`)}</span>` : `<span class="badge good">${ic('check')}${esc(t('upd.upToDate'))}</span>`}
          ${info && info.engine ? `<span class="badge">${ic('cpu')}${esc(info.engine.backend)}</span>` : ''}
        </div>
        <h2>${esc(hasNew ? (rel.title || t('upd.availTitle', { v: rel.version })) : t('upd.upToDateTitle'))}</h2>
        <p class="muted">${esc(hasNew ? t('upd.availBody') : (upd && upd.lastChecked ? t('upd.lastChecked', { d: fmtDate(upd.lastChecked) }) : t('upd.upToDateSub')))}</p>
      </div>
    </div>
    ${hasNew ? notes : ''}
    ${upd && upd.error ? `<div class="ac-msg bad">${ic('warn')}<span>${esc(t('upd.err'))}: ${esc(upd.error)}</span></div>` : ''}
    ${actionHtml}
  </section>`;
}

function render() {
  if (!el) return;
  const inbox = (store.S && store.S.inbox) || { readIds: [], items: [] };
  const readSet = new Set(inbox.readIds || []);
  const items = inbox.items || [];
  const unreadCount = items.filter((it) => !readSet.has(it.id)).length;
  const shown = items.filter((it) => {
    if (filter === 'unread') return !readSet.has(it.id);
    if (filter === 'update') return it.kind === 'update';
    return true;
  });

  el.innerHTML = `
    <header class="page-head">
      <div><h1>${esc(t('nav.inbox'))}</h1><p class="muted">${esc(t('inbox.sub'))}</p></div>
      <div class="head-btns">
        ${unreadCount ? `<button class="btn ghost" id="markAll">${ic('check')}<span>${esc(t('inbox.markAll'))}</span></button>` : ''}
      </div>
    </header>
    ${heroCard()}
    <div class="inbox-bar">
      <div class="seg small">
        <button class="seg-b${filter === 'all' ? ' on' : ''}" data-if="all">${esc(t('common.all'))}<span class="count">${items.length}</span></button>
        <button class="seg-b${filter === 'unread' ? ' on' : ''}" data-if="unread">${esc(t('inbox.unread'))}<span class="count">${unreadCount}</span></button>
        <button class="seg-b${filter === 'update' ? ' on' : ''}" data-if="update">${ic('rocket')}${esc(t('inbox.updates'))}</button>
      </div>
    </div>
    ${shown.length ? `<div class="inbox-list">${shown.map((it, i) => {
      const unread = !readSet.has(it.id);
      const isUpd = it.kind === 'update';
      const canInstall = isUpd && it.url && upd && isNewer(it.version, upd.currentVersion);
      return `<article class="card inbox-item${unread ? ' unread' : ''}${isUpd ? ' is-upd' : ''}" data-id="${esc(it.id)}" style="--d:${Math.min(i, 15) * 30}ms">
        <div class="ib-ic">${ic(isUpd ? 'rocket' : 'sparkle')}</div>
        <div class="ib-body">
          <div class="ib-top">
            <b>${esc(it.title || t('inbox.updates'))}</b>
            ${it.version ? `<span class="badge">${esc(`v${it.version}`)}</span>` : ''}
            ${unread ? `<span class="ib-dot" title="${esc(t('inbox.unread'))}"></span>` : ''}
            <span class="grow"></span>
            <small class="muted">${esc(fmtDate(it.created))}</small>
          </div>
          ${it.body ? `<p class="ib-text">${esc(it.body)}</p>` : ''}
          <div class="ib-foot">
            ${canInstall ? `<button class="btn primary sm" data-install="1">${ic('download')}<span>${esc(t('upd.updateNow'))}</span></button>` : ''}
            ${unread ? `<button class="btn ghost sm" data-read="${esc(it.id)}">${ic('check')}<span>${esc(t('inbox.markRead'))}</span></button>` : ''}
          </div>
        </div>
      </article>`;
    }).join('')}</div>` : emptyState('inbox', t('inbox.emptyTitle'), t('inbox.emptyText'))}`;

  const chk = el.querySelector('#updCheck');
  if (chk) chk.addEventListener('click', async () => {
    upd = await api.checkUpdates();
    render();
    if (upd && upd.status === 'up-to-date') toast(t('upd.upToDate'), 'check');
  });
  const inst = el.querySelector('#updInstall');
  if (inst) inst.addEventListener('click', () => api.installUpdate());
  const ma = el.querySelector('#markAll');
  if (ma) ma.addEventListener('click', () => api.markAllInboxRead());
  el.querySelectorAll('[data-if]').forEach((b) => b.addEventListener('click', () => { filter = b.dataset.if; render(); }));
  el.querySelectorAll('[data-read]').forEach((b) => b.addEventListener('click', () => api.markInboxRead(b.dataset.read)));
  el.querySelectorAll('[data-install]').forEach((b) => b.addEventListener('click', () => api.installUpdate()));
}

export default {
  async enter(root) {
    el = root;
    [upd, info] = await Promise.all([api.getUpdateState(), api.appInfo()]);
    render();
  },
  onUpdate(next) {
    upd = next;
    if (el) render();
  },
  render,
  leave() { el = null; },
};

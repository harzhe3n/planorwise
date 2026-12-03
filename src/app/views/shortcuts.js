// Shortcuts: global hotkeys (work from any app), quick-launch tiles for
// sites / apps / files / folders, and the in-app keys.
import { t, ic, esc, store, modal, confirmBox, toast, uid, emptyState } from '../core.js';

let el = null;
let status = {};
let recording = null; // action being recorded
let refresh = null;

const ACTIONS = [['toggle', 'play'], ['timestamp', 'flag'], ['widget', 'window'], ['app', 'app'], ['end', 'stop']];

function keycaps(acc) {
  if (!acc) return `<span class="muted">${esc(t('keys.none'))}</span>`;
  return acc.split('+').map((k) => `<kbd>${esc(k)}</kbd>`).join('<span class="plus">+</span>');
}

function codeToKey(e) {
  const c = e.code;
  if (/^Key[A-Z]$/.test(c)) return c.slice(3);
  if (/^Digit\d$/.test(c)) return c.slice(5);
  if (/^Numpad\d$/.test(c)) return `num${c.slice(6)}`;
  if (/^F\d{1,2}$/.test(c)) return c;
  const map = {
    Space: 'Space', Tab: 'Tab', Enter: 'Enter', Backspace: 'Backspace', Delete: 'Delete', Insert: 'Insert', Home: 'Home', End: 'End',
    PageUp: 'PageUp', PageDown: 'PageDown', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right',
    Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Backquote: '`', Backslash: '\\',
    Comma: ',', Period: '.', Slash: '/', NumpadAdd: 'numadd', NumpadSubtract: 'numsub', NumpadMultiply: 'nummult', NumpadDivide: 'numdiv',
  };
  return map[c] || null;
}

function launchIcon(l) {
  if (/^https?:/i.test(l.target)) return 'globe';
  if (/\.(exe|lnk|bat|cmd|appref-ms)$/i.test(l.target)) return 'app';
  if (l.kind === 'folder') return 'folder';
  if (/^[a-z][a-z0-9+.-]*:/i.test(l.target) && !/^[a-z]:\\/i.test(l.target)) return 'link';
  return 'file';
}

function render() {
  if (!el) return;
  const S = store.S;
  const hk = S.settings.hotkeys;
  const launchers = S.launchers.slice().sort((a, b) => (a.created || 0) - (b.created || 0));
  el.innerHTML = `
    <header class="page-head"><div><h1>${esc(t('nav.shortcuts'))}</h1><p class="muted">${esc(t('keys.sub'))}</p></div></header>
    <section class="card">
      <div class="card-head"><h2>${ic('keyboard')}${esc(t('keys.global'))}</h2><span class="muted small">${esc(t('keys.globalHint'))}</span></div>
      <div class="hk-list">${ACTIONS.map(([a, icon], i) => {
        const rec = recording === a;
        const ok = !hk[a] || status[a] !== false;
        return `<div class="hk-row${rec ? ' rec' : ''}" style="--d:${i * 30}ms">
          <span class="hk-ic">${ic(icon)}</span>
          <div class="hk-text"><b>${esc(t(`keys.a.${a}`))}</b><small class="muted">${esc(t(`keys.d.${a}`))}</small></div>
          <div class="hk-keys">${rec ? `<span class="rec-hint"><i class="rec-dot"></i>${esc(t('keys.press'))}</span>` : keycaps(hk[a])}</div>
          ${!ok ? `<span class="badge bad" title="${esc(t('keys.takenTip'))}">${ic('warn')}${esc(t('keys.taken'))}</span>` : ''}
          <button class="btn ghost sm" data-rec="${a}">${esc(rec ? t('common.cancel') : t('keys.change'))}</button>
          ${hk[a] && !rec ? `<button class="icon-btn sm" data-clear="${a}" title="${esc(t('keys.clear'))}">${ic('close')}</button>` : '<span class="icon-sp"></span>'}
        </div>`;
      }).join('')}</div>
    </section>

    <section class="card">
      <div class="card-head"><h2>${ic('rocket')}${esc(t('keys.launch'))}</h2>
        <button class="btn primary sm" id="addL">${ic('plus')}<span>${esc(t('keys.addLaunch'))}</span></button></div>
      <p class="muted small">${esc(t('keys.launchHint'))}</p>
      ${launchers.length ? `<div class="launch-grid">${launchers.map((l, i) => `<div class="launch" data-id="${esc(l.id)}" style="--d:${i * 30}ms">
        <button class="launch-main" data-a="open"><span class="launch-ic">${ic(launchIcon(l))}</span><b>${esc(l.name)}</b><small class="muted">${esc(l.target)}</small></button>
        <div class="launch-foot">${l.auto ? `<span class="badge">${ic('play')}${esc(t('keys.autoBadge'))}</span>` : '<span></span>'}
          <span><button class="icon-btn sm" data-a="edit" title="${esc(t('common.edit'))}">${ic('edit')}</button>
          <button class="icon-btn sm danger" data-a="del" title="${esc(t('common.delete'))}">${ic('trash')}</button></span></div></div>`).join('')}
        <button class="launch add" id="addL2">${ic('plus')}<span>${esc(t('keys.addLaunch'))}</span></button></div>`
      : emptyState('rocket', t('keys.launchEmpty'), t('keys.launchEmptyText'))}
    </section>

    <section class="card">
      <div class="card-head"><h2>${ic('info')}${esc(t('keys.inApp'))}</h2></div>
      <div class="key-ref">${[
        ['Ctrl+1 … 0', 'keys.r.nav'], ['Space', 'keys.r.space'], ['Esc', 'keys.r.esc'],
        ['Ctrl+Wheel', 'keys.r.zoom'], ['H', 'keys.r.hl'], ['← →', 'keys.r.slides'],
        ['1 2 3 4', 'keys.r.grade'], ['Ctrl+S', 'keys.r.save'], ['Ctrl+Enter', 'keys.r.addCard'],
      ].map(([k, d]) => `<div class="kr"><span>${keycaps(k)}</span><span class="muted">${esc(t(d))}</span></div>`).join('')}</div>
    </section>`;

  el.querySelectorAll('[data-rec]').forEach((b) => b.addEventListener('click', () => {
    if (recording === b.dataset.rec) stopRec(); else startRec(b.dataset.rec);
  }));
  el.querySelectorAll('[data-clear]').forEach((b) => b.addEventListener('click', () => api.updateSettings({ hotkeys: { [b.dataset.clear]: '' } })));
  const add = () => editLauncher(null);
  el.querySelector('#addL').addEventListener('click', add);
  const a2 = el.querySelector('#addL2');
  if (a2) a2.addEventListener('click', add);
  el.querySelectorAll('.launch[data-id]').forEach((c) => c.addEventListener('click', async (e) => {
    const l = store.S.launchers.find((x) => x.id === c.dataset.id);
    const b = e.target.closest('[data-a]');
    if (!b || !l) return;
    if (b.dataset.a === 'open') { api.openLauncher(l.id); c.classList.add('launched'); setTimeout(() => c.classList.remove('launched'), 600); }
    else if (b.dataset.a === 'edit') editLauncher(l);
    else if (await confirmBox(t('common.confirmDelete', { name: l.name }))) api.remove('launchers', l.id);
  }));
}

async function startRec(action) {
  recording = action;
  await api.pauseHotkeys();
  render();
}

async function stopRec() {
  recording = null;
  status = await api.resumeHotkeys();
  render();
}

async function onKey(e) {
  if (!recording) return;
  e.preventDefault();
  e.stopPropagation();
  if (e.key === 'Escape') { stopRec(); return; }
  if (['Control', 'Alt', 'Shift', 'Meta'].includes(e.key)) return;
  const key = codeToKey(e);
  if (!key) return;
  const mods = [];
  if (e.ctrlKey) mods.push('Ctrl');
  if (e.altKey) mods.push('Alt');
  if (e.shiftKey) mods.push('Shift');
  if (e.metaKey) mods.push('Super');
  if (!mods.some((m) => m !== 'Shift') && !/^F\d+$/.test(key)) { toast(t('keys.needMod'), 'info'); return; }
  const acc = [...mods, key].join('+');
  const action = recording;
  const clash = Object.entries(store.S.settings.hotkeys).find(([a, v]) => a !== action && v === acc);
  recording = null;
  const patch = { [action]: acc };
  if (clash) patch[clash[0]] = '';
  await api.updateSettings({ hotkeys: patch });
  status = await api.resumeHotkeys();
  toast(status[action] === false ? t('keys.takenTip') : t('keys.saved', { k: acc }), status[action] === false ? 'warn' : 'keyboard');
  render();
}

function editLauncher(l) {
  const body = document.createElement('div');
  body.innerHTML = `
    <label class="field"><span>${esc(t('common.name'))}</span><input class="input" id="lName" maxlength="40" placeholder="${esc(t('keys.namePh'))}"></label>
    <label class="field"><span>${esc(t('keys.target'))}</span><input class="input" id="lTarget" placeholder="https://… / C:\\…" spellcheck="false"></label>
    <div class="row-btns"><button class="btn ghost sm" data-pick="file">${ic('file')}<span>${esc(t('keys.pickFile'))}</span></button>
      <button class="btn ghost sm" data-pick="app">${ic('app')}<span>${esc(t('keys.pickApp'))}</span></button>
      <button class="btn ghost sm" data-pick="folder">${ic('folder')}<span>${esc(t('keys.pickFolder'))}</span></button></div>
    <label class="toggle-row"><span>${ic('play')}${esc(t('keys.auto'))}</span><input type="checkbox" class="switch" id="lAuto"></label>`;
  const q = (s) => body.querySelector(s);
  let kind = l ? l.kind : 'url';
  q('#lName').value = l ? l.name : '';
  q('#lTarget').value = l ? l.target : '';
  q('#lAuto').checked = l ? !!l.auto : false;
  body.querySelectorAll('[data-pick]').forEach((b) => b.addEventListener('click', async () => {
    const p = await api.pickLaunchPath(b.dataset.pick === 'folder' ? 'folder' : 'file');
    if (!p) return;
    kind = b.dataset.pick === 'folder' ? 'folder' : 'file';
    q('#lTarget').value = p;
    if (!q('#lName').value) q('#lName').value = p.split(/[\\/]/).pop().replace(/\.(exe|lnk)$/i, '');
  }));
  modal({
    title: l ? t('keys.editLaunch') : t('keys.addLaunch'),
    icon: 'rocket',
    body,
    actions: [
      { label: t('common.cancel'), kind: 'ghost' },
      { label: t('common.save'), kind: 'primary', submit: true, onClick: async () => {
        let target = q('#lTarget').value.trim();
        if (!target) { q('#lTarget').focus(); return false; }
        if (/^www\./i.test(target) || /^[\w-]+\.[a-z]{2,}(\/|$)/i.test(target)) target = `https://${target}`;
        if (/^https?:/i.test(target)) kind = 'url';
        let name = q('#lName').value.trim();
        if (!name) name = /^https?:/i.test(target) ? new URL(target).hostname.replace(/^www\./, '') : target.split(/[\\/]/).pop();
        await api.upsert('launchers', { ...(l || { id: uid('l'), created: Date.now() }), name, target, kind, auto: q('#lAuto').checked });
        return true;
      } },
    ],
  });
}

export default {
  async enter(root) {
    el = root;
    window.addEventListener('keydown', onKey, true);
    status = await api.hotkeyStatus();
    render();
    refresh = setInterval(async () => { if (!recording && el) { const st = await api.hotkeyStatus(); if (JSON.stringify(st) !== JSON.stringify(status)) { status = st; render(); } } }, 5000);
  },
  render,
  leave() {
    if (recording) { recording = null; api.resumeHotkeys(); }
    window.removeEventListener('keydown', onKey, true);
    clearInterval(refresh);
    el = null;
  },
};

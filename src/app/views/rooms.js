// Online rooms: study together with friends on your own room server.
// Shared card maps, notes, plan grids and chat, plus who is online and
// what they are studying right now.
import { t, ic, esc, FT, store, modal, prompt, confirmBox, toast, emptyState, uid, ring, clamp, isEditing } from '../core.js';
import { Room, normCode, makeInvite, readInvite, configured, errorKind, testConnection, createRoom } from './roomsync.js';
import { mountRoomMap } from './roommap.js';
import { noteEditor } from './notes.js';

let el = null;
let room = null; // the open Room (kept while you visit other sections)
let tab = 'maps';
let selMap = null;
let selNote = null;
let selPlan = null;
let mapView = null;
let noteEd = null;
let unread = 0;
let lastSeenMsg = '';
let editingCfg = false;
let busy = false;
let lastPresence = '';

let token = ''; // your Planorwise login, used to enter rooms on your server
async function ensureToken() { token = await api.accountToken(); return token; }
// Rooms use your account: its server, name and login.
const cfg = () => {
  const o = store.S.settings.online;
  const l = store.S.license || {};
  return l.active ? { ...o, url: l.server, name: l.name, key: '', token } : { ...o, token: '' };
};
const saveCfg = (patch) => api.updateSettings({ online: patch });
const COLORS = [0, 1, 2, 3, 4, 5, 6, 7];

function errText(e) {
  const k = errorKind(e);
  return t(`room.err.${k}`);
}

/* ================================================================== */
/* Presence: tell the room what you are doing (every few seconds)      */
/* ================================================================== */

setInterval(() => {
  if (!room || room.status !== 'live' || !store.S) return;
  const v = FT.timerView(store.S, Date.now());
  const status = v.status === 'focus' ? 'focus' : v.status === 'break' || v.status === 'ready' ? 'break' : store.S.active ? 'paused' : 'idle';
  const sig = `${status}|${v.task}|${tab}|${Math.floor(v.focus / 60000)}`;
  if (sig === lastPresence) return;
  lastPresence = sig;
  room.setPresence({ status, task: store.S.active ? v.task : '', focusMs: v.focus || 0, at: Date.now(), mode: v.mode, view: tab });
}, 3000);

/* ================================================================== */
/* Setup                                                               */
/* ================================================================== */

function setupHtml() {
  const c = cfg();
  return `<div class="room-setup card">
    <div class="rs-head"><span class="rs-ic">${ic('users')}</span><div><h2>${esc(t('room.setupTitle'))}</h2><p class="muted">${esc(t('room.setupText'))}</p></div></div>
    <label class="field"><span>${esc(t('room.invite'))}</span><input class="input" id="rsInvite" placeholder="${esc(t('room.invitePh'))}" spellcheck="false"></label>
    <div class="rs-or muted"><i></i><span>${esc(t('room.orManual'))}</span><i></i></div>
    <label class="field"><span>${esc(t('room.server'))}</span><input class="input" id="rsUrl" placeholder="https://rooms.example.com" spellcheck="false" value="${esc(c.url)}"></label>
    <label class="field"><span>${esc(t('room.password'))} <small class="muted">${esc(t('room.optional'))}</small></span><input class="input" id="rsKey" type="password" spellcheck="false" value="${esc(c.key)}"></label>
    <label class="field"><span>${esc(t('room.yourName'))}</span><input class="input" id="rsName" maxlength="30" placeholder="${esc(t('room.namePh'))}" value="${esc(c.name)}"></label>
    <div class="field"><span>${esc(t('room.yourColor'))}</span><div class="color-dots">${COLORS.map((i) => `<button class="cdot${(c.color || 0) === i ? ' on' : ''}" data-col="${i}" style="background:var(--s${i})"></button>`).join('')}</div></div>
    <div class="rs-msg" id="rsMsg" hidden></div>
    <div class="row-btns">${configured(c) ? `<button class="btn ghost" id="rsCancel">${esc(t('common.cancel'))}</button>` : ''}
      <button class="btn primary" id="rsGo">${ic('door')}<span>${esc(t('room.connect'))}</span></button></div>
    <details class="rs-help"><summary>${ic('info')}${esc(t('room.helpTitle'))}</summary><p>${esc(t('room.helpText'))}</p>
      <pre>cd server\nnpm install\nROOM_KEY=your-password PORT=8787 node server.js</pre></details>
  </div>`;
}

function bindSetup() {
  let color = cfg().color || 0;
  const q = (s) => el.querySelector(s);
  el.querySelectorAll('[data-col]').forEach((b) => b.addEventListener('click', () => {
    color = Number(b.dataset.col);
    el.querySelectorAll('[data-col]').forEach((x) => x.classList.toggle('on', x === b));
  }));
  q('#rsInvite').addEventListener('input', () => {
    const inv = readInvite(q('#rsInvite').value);
    if (inv) { q('#rsUrl').value = inv.url; q('#rsKey').value = inv.key; }
  });
  const cancel = q('#rsCancel');
  if (cancel) cancel.addEventListener('click', () => { editingCfg = false; render(); });
  q('#rsGo').addEventListener('click', async () => {
    const msg = q('#rsMsg');
    const next = { url: q('#rsUrl').value.trim().replace(/\/+$/, ''), key: q('#rsKey').value, name: q('#rsName').value.trim(), color };
    if (next.url && !/^https?:\/\//i.test(next.url)) next.url = `https://${next.url}`;
    if (!next.url) { q('#rsUrl').focus(); return; }
    if (!next.name) { q('#rsName').focus(); return; }
    msg.hidden = false;
    msg.className = 'rs-msg';
    msg.innerHTML = `<i class="spin"></i>${esc(t('room.testing'))}`;
    try {
      await testConnection({ ...cfg(), ...next });
      await saveCfg(next);
      editingCfg = false;
      const inv = readInvite(q('#rsInvite').value);
      toast(t('room.connected'), 'check');
      if (inv) setTimeout(() => joinRoom(inv.code), 200); else render();
    } catch (e) {
      msg.className = 'rs-msg bad';
      msg.innerHTML = `${ic('warn')}${esc(errText(e))}`;
    }
  });
}

/* ================================================================== */
/* Lobby                                                               */
/* ================================================================== */

function lobbyHtml() {
  const c = cfg();
  const recent = c.rooms.slice().sort((a, b) => (b.at || 0) - (a.at || 0));
  let host = c.url;
  try { host = new URL(c.url).host; } catch (_) { /* keep as typed */ }
  return `<div class="room-join card">
      <div><h2>${ic('door')}${esc(t('room.joinTitle'))}</h2><p class="muted">${esc(t('room.joinText'))}</p></div>
      <div class="rj-row"><input class="input" id="rjCode" placeholder="${esc(t('room.codePh'))}" spellcheck="false">
        <button class="btn primary" id="rjGo">${ic('door')}<span>${esc(t('room.join'))}</span></button></div>
    </div>
    <div class="card-head" style="margin-top:22px"><h2>${ic('users')}${esc(t('room.yourRooms'))}</h2></div>
    ${recent.length ? `<div class="room-grid">${recent.map((r, i) => `<div class="room-card" data-code="${esc(r.code)}" style="--d:${i * 40}ms">
        <span class="rc-ic">${ic('users')}</span><div class="rc-text"><b>${esc(r.name || r.code)}</b><small class="muted">${esc(r.code)} · ${esc(r.at ? FT.fmtTime(r.at, store.S.settings.clock24) : '')}</small></div>
        <button class="icon-btn sm" data-forget="${esc(r.code)}" title="${esc(t('room.forget'))}">${ic('close')}</button></div>`).join('')}</div>`
    : emptyState('users', t('room.noRooms'), t('room.noRoomsText'), `<button class="btn primary" id="rNew2">${ic('plus')}<span>${esc(t('room.new'))}</span></button>`)}
    <p class="room-conn muted">${ic('globe')}<span>${esc(t('room.connectedAs', { host, name: c.name }))}</span>${store.S.license && store.S.license.active ? '' : `<button class="link-btn" id="rEditCfg">${esc(t('room.change'))}</button>`}</p>`;
}

function bindLobby() {
  const q = (s) => el.querySelector(s);
  const go = () => {
    const v = q('#rjCode').value;
    const inv = readInvite(v);
    if (inv && (inv.url !== cfg().url || inv.key !== cfg().key)) {
      saveCfg({ url: inv.url, key: inv.key }).then(() => joinRoom(inv.code));
    } else if (inv) joinRoom(inv.code);
    else if (normCode(v).length === 11) joinRoom(normCode(v));
    else { toast(t('room.badCode'), 'warn'); q('#rjCode').focus(); }
  };
  q('#rjGo').addEventListener('click', go);
  q('#rjCode').addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
  el.querySelectorAll('.room-card').forEach((c) => c.addEventListener('click', (e) => {
    const f = e.target.closest('[data-forget]');
    if (f) { saveCfg({ rooms: cfg().rooms.filter((r) => r.code !== f.dataset.forget) }); return; }
    joinRoom(c.dataset.code);
  }));
  const n2 = q('#rNew2');
  if (n2) n2.addEventListener('click', newRoom);
  const ec = q('#rEditCfg');
  if (ec) ec.addEventListener('click', () => { editingCfg = true; render(); });
}

async function newRoom() {
  const name = await prompt(t('room.new'), '', { placeholder: t('room.roomNamePh'), icon: 'users', ok: t('plan.create') });
  if (!name) return;
  try {
    await ensureToken();
    const code = await createRoom(cfg(), name);
    await joinRoom(code, true);
  } catch (e) { toast(errText(e), 'warn'); }
}

async function joinRoom(code, created) {
  if (busy) return;
  busy = true;
  await ensureToken();
  if (room && room.code !== code) { room.close(); room = null; }
  if (el) el.querySelector('.rooms-body').innerHTML = `<div class="loading"><i class="spin"></i><span>${esc(t('room.joining'))}</span></div>`;
  try {
    if (!room) {
      const r = new Room(cfg(), code);
      await r.open();
      room = r;
      room.on(onRoomEvent);
      lastSeenMsg = latestMsgAt();
      unread = 0;
      tab = 'maps';
      selMap = null; selNote = null; selPlan = null;
    }
    const list = cfg().rooms.filter((x) => x.code !== room.code);
    list.unshift({ code: room.code, name: room.room.name, at: Date.now() });
    await saveCfg({ rooms: list.slice(0, 30) });
    if (created) setTimeout(() => showInvite(true), 300);
  } catch (e) {
    toast(errText(e), 'warn');
    if (room && room.code === code) { room.close(); room = null; }
  } finally {
    busy = false;
    render();
  }
}

function leaveRoom() {
  if (mapView) mapView = null;
  if (room) room.close();
  room = null;
  render();
}

function showInvite(fresh) {
  const inv = makeInvite(cfg(), room.code);
  const body = document.createElement('div');
  body.innerHTML = `${fresh ? `<p class="invite-new">${ic('sparkle')}${esc(t('room.createdText'))}</p>` : ''}
    <label class="field"><span>${esc(t('room.inviteLabel'))}</span><textarea class="input mono" rows="3" readonly>${esc(inv)}</textarea></label>
    <p class="muted small">${esc(t('room.inviteHint'))}</p>
    <div class="invite-code"><span class="muted">${esc(t('room.code'))}</span><b>${esc(room.code)}</b></div>`;
  modal({
    title: t('room.inviteTitle'),
    icon: 'users',
    body,
    actions: [
      { label: t('common.close'), kind: 'ghost' },
      { label: t('room.copyInvite'), kind: 'primary', onClick: () => { navigator.clipboard.writeText(inv); toast(t('study.copied'), 'copy'); return false; } },
    ],
  });
}

/* ================================================================== */
/* Room                                                                */
/* ================================================================== */

const initials = (n) => String(n || '?').trim().split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();

function latestMsgAt() {
  return room ? room.list('msg').reduce((a, m) => (m.created_at > a ? m.created_at : a), '') : '';
}

function memberLine(m, now) {
  if (m.status === 'focus') {
    const ms = (m.focusMs || 0) + Math.max(0, now - (m.at || now));
    return `<span class="mb-st focus">${ic('timer')}${esc(t('room.focusing'))}${m.task ? ` · ${esc(m.task)}` : ''} · <b data-live="${m.focusMs || 0}|${m.at || 0}">${esc(FT.fmtClock(ms))}</b></span>`;
  }
  if (m.status === 'break') return `<span class="mb-st brk">${ic('pause')}${esc(t('room.onBreak'))}</span>`;
  if (m.status === 'paused') return `<span class="mb-st">${ic('pause')}${esc(t('status.paused'))}</span>`;
  return `<span class="mb-st muted">${esc(t('room.idle'))}</span>`;
}

function membersHtml() {
  const now = Date.now();
  const list = room.members.slice().sort((a, b) => (a.id === cfg().id ? -1 : b.id === cfg().id ? 1 : (a.name || '').localeCompare(b.name || '')));
  const focusing = list.filter((m) => m.status === 'focus').length;
  return `<div class="card-head"><h2>${ic('users')}${esc(t('room.online', { n: list.length }))}</h2></div>
    ${focusing ? `<p class="muted small">${esc(t('room.focusingN', { n: focusing }))}</p>` : ''}
    <div class="mb-list">${list.map((m) => `<div class="mb${m.status === 'focus' ? ' focus' : ''}">
      <span class="avatar" style="--ac:var(--s${(m.color || 0) % 8})">${esc(initials(m.name))}</span>
      <div class="mb-text"><b>${esc(m.name)}${m.id === cfg().id ? ` <small class="muted">${esc(t('room.you'))}</small>` : ''}</b>${memberLine(m, now)}</div></div>`).join('')}</div>`;
}

function roomHtml() {
  const st = room.status;
  const msgs = room.list('msg').length;
  const avatars = room.members.slice(0, 6).map((m) => `<span class="avatar sm${m.status === 'focus' ? ' focus' : ''}" style="--ac:var(--s${(m.color || 0) % 8})" title="${esc(m.name)}">${esc(initials(m.name))}</span>`).join('');
  return `<div class="room-bar card">
      <button class="icon-btn" id="rBack" title="${esc(t('room.leave'))}">${ic('chevL', 'flip-rtl')}</button>
      <span class="rb-ic">${ic('users')}</span>
      <div class="rb-text"><button class="rb-name" id="rRename" title="${esc(t('common.rename'))}">${esc(room.room.name || room.code)}</button>
        <span class="rb-meta"><span class="live-dot ${st}"></span>${esc(t(`room.st.${st}`))} · <button class="code-chip" id="rCode" title="${esc(t('room.copyCode'))}">${esc(room.code)}${ic('copy')}</button></span></div>
      <span class="grow"></span>
      <div class="avatars">${avatars}</div>
      <button class="btn primary sm" id="rInvite">${ic('plus')}<span>${esc(t('room.inviteBtn'))}</span></button>
    </div>
    <div class="room-main">
      <div class="room-work">
        <div class="seg tabs">${[['maps', 'layers', room.list('rmap').length], ['notes', 'note', room.list('rnote').length], ['plans', 'grid', room.list('rplan').length], ['chat', 'chat', msgs]]
          .map(([k, icon, n]) => `<button class="seg-b${tab === k ? ' on' : ''}" data-rtab="${k}">${ic(icon)}${esc(t(`room.tab.${k}`))}<span class="count${k === 'chat' && unread ? ' hot' : ''}">${k === 'chat' && unread ? unread : n}</span></button>`).join('')}</div>
        <div class="room-pane" id="rPane"></div>
      </div>
      <aside class="room-side card" id="rSide">${membersHtml()}</aside>
    </div>`;
}

function bindRoom() {
  const q = (s) => el.querySelector(s);
  q('#rBack').addEventListener('click', async () => { if (await confirmBox(t('room.leaveConfirm'), t('room.leave'))) leaveRoom(); });
  q('#rInvite').addEventListener('click', () => showInvite(false));
  q('#rCode').addEventListener('click', () => { navigator.clipboard.writeText(room.code); toast(t('study.copied'), 'copy'); });
  q('#rRename').addEventListener('click', async () => {
    const v = await prompt(t('common.rename'), room.room.name);
    if (v) { await room.rename(v); saveCfg({ rooms: cfg().rooms.map((r) => (r.code === room.code ? { ...r, name: v } : r)) }); }
  });
  el.querySelectorAll('[data-rtab]').forEach((b) => b.addEventListener('click', () => {
    tab = b.dataset.rtab;
    el.querySelectorAll('[data-rtab]').forEach((x) => x.classList.toggle('on', x === b));
    renderPane();
  }));
  renderPane();
}

function renderPane() {
  const pane = el && el.querySelector('#rPane');
  if (!pane) return;
  mapView = null;
  if (noteEd) { noteEd.flush(); noteEd = null; }
  if (tab === 'maps') paneMaps(pane);
  else if (tab === 'notes') paneNotes(pane);
  else if (tab === 'plans') panePlans(pane);
  else paneChat(pane);
}

/* ---------------- maps ---------------- */

function paneMaps(pane) {
  const maps = room.list('rmap').sort((a, b) => (a.created_at < b.created_at ? -1 : 1));
  if (!maps.find((m) => m.id === selMap)) selMap = maps.length ? maps[0].id : null;
  pane.innerHTML = `<div class="pane-bar">
      <div class="chips">${maps.map((m) => `<button class="chip${m.id === selMap ? ' on' : ''}" data-map="${esc(m.id)}">${ic('layers')}${esc(m.data.name)}</button>`).join('')}</div>
      <span class="grow"></span>
      ${selMap ? `<button class="icon-btn" id="mRename" title="${esc(t('common.rename'))}">${ic('edit')}</button><button class="icon-btn danger" id="mDel" title="${esc(t('map.delete'))}">${ic('trash')}</button>` : ''}
      <button class="btn ghost sm" id="mImport">${ic('upload')}<span>${esc(t('room.importMap'))}</span></button>
      <button class="btn primary sm" id="mNew">${ic('plus')}<span>${esc(t('map.new'))}</span></button></div>
    ${selMap ? '<div class="room-map" id="mHost"></div>' : emptyState('layers', t('room.noMaps'), t('room.noMapsText'))}`;
  const q = (s) => pane.querySelector(s);
  pane.querySelectorAll('[data-map]').forEach((b) => b.addEventListener('click', () => { selMap = b.dataset.map; paneMaps(pane); }));
  q('#mNew').addEventListener('click', async () => {
    const name = await prompt(t('map.new'), '', { placeholder: t('map.namePh') });
    if (!name) return;
    const it = await room.put('rmap', uid('rm'), { name });
    selMap = it.id;
    say(t('room.sys.map', { name }));
    paneMaps(pane);
  });
  q('#mImport').addEventListener('click', importMap);
  if (!selMap) return;
  q('#mRename').addEventListener('click', async () => {
    const m = room.get(selMap);
    const v = await prompt(t('common.rename'), m.data.name);
    if (v) room.put('rmap', m.id, { ...m.data, name: v });
  });
  q('#mDel').addEventListener('click', async () => {
    const m = room.get(selMap);
    if (!(await confirmBox(t('room.delMap', { name: m.data.name }), t('common.delete'), true))) return;
    for (const x of room.list('rlink', (d) => d.map === m.id)) room.del(x.id);
    for (const x of room.list('rnode', (d) => d.map === m.id)) room.del(x.id);
    room.del(m.id);
    selMap = null;
    paneMaps(pane);
  });
  mapView = mountRoomMap(q('#mHost'), room, selMap, { onSave: saveMapToMine });
}

function pickFrom(title, list, label) {
  return new Promise((resolve) => {
    if (!list.length) { toast(t('room.nothingToImport'), 'info'); resolve(null); return; }
    const body = document.createElement('div');
    body.innerHTML = `<div class="pick-list">${list.map((x, i) => `<button class="pick" data-i="${i}">${esc(label(x))}</button>`).join('')}</div>`;
    let out = null;
    const m = modal({ title, icon: 'upload', body, actions: [{ label: t('common.cancel'), kind: 'ghost' }], onClose: () => resolve(out) });
    body.querySelectorAll('[data-i]').forEach((b) => b.addEventListener('click', () => { out = list[Number(b.dataset.i)]; m.close(); }));
  });
}

async function importMap() {
  const S = store.S;
  const m = await pickFrom(t('room.importMap'), S.maps, (x) => `${x.name} · ${t('map.count', { n: x.nodes.length, m: x.links.length })}`);
  if (!m) return;
  const map = await room.put('rmap', uid('rm'), { name: m.name });
  const ids = new Map();
  for (const n of m.nodes) {
    const ntype = n.type || 'card';
    const id = uid('rn');
    if (ntype === 'card') {
      const c = S.cards.find((x) => x.id === n.cardId);
      if (!c) continue;
      const deck = S.decks.find((d) => d.id === c.deckId);
      ids.set(n.id, id);
      room.put('rnode', id, { map: map.id, type: 'card', front: c.front, back: c.back, x: n.x, y: n.y, by: cfg().name, color: n.color || (deck ? deck.color || 0 : cfg().color) });
    } else {
      ids.set(n.id, id);
      room.put('rnode', id, { map: map.id, type: ntype, title: n.title || '', body: n.body || '', note: n.note || '', items: n.items || [], url: n.url || '', x: n.x, y: n.y, by: cfg().name, color: n.color || 'amber' });
    }
  }
  for (const l of m.links) if (ids.has(l.a) && ids.has(l.b)) room.put('rlink', uid('rl'), { map: map.id, a: ids.get(l.a), b: ids.get(l.b), label: l.label || '' });
  selMap = map.id;
  say(t('room.sys.shared', { name: m.name }));
  renderPane();
}

// A friend's map becomes your own deck + card map.
async function saveMapToMine(nodes, links) {
  if (!nodes.length) { toast(t('map.emptyTitle'), 'info'); return; }
  const m = room.get(selMap);
  const name = m ? m.data.name : t('map.tab');
  const cardNodes = nodes.filter((n) => !n.data.type || n.data.type === 'card');
  const deckId = uid('k');
  const now = Date.now();
  const cardMap = new Map();
  if (cardNodes.length) {
    await api.upsert('decks', { id: deckId, name, color: (store.S.decks.length) % 8, created: now });
    const cards = cardNodes.map((n, i) => {
      const cid = `${uid('c')}${i}`;
      cardMap.set(n.id, cid);
      return { id: cid, deckId, front: n.data.front, back: n.data.back || '', box: 0, due: 0, right: 0, wrong: 0, created: now + i };
    });
    await api.upsertMany('cards', cards);
  }
  const nid = new Map(nodes.map((n, i) => [n.id, `n${i}${uid('')}`]));
  await api.upsert('maps', {
    id: uid('m'), name, created: now, updated: now, view: { x: 80, y: 60, z: 1 },
    nodes: nodes.map((n) => {
      const ntype = n.data.type || 'card';
      if (ntype === 'card') return { id: nid.get(n.id), type: 'card', cardId: cardMap.get(n.id), color: n.data.color || '', x: n.data.x, y: n.data.y, flipped: false };
      return { id: nid.get(n.id), type: ntype, title: n.data.title || '', body: n.data.body || '', note: n.data.note || '', items: n.data.items || [], url: n.data.url || '', color: n.data.color || 'amber', x: n.data.x, y: n.data.y };
    }),
    links: links.map((l) => ({ id: uid('l'), a: nid.get(l.data.a), b: nid.get(l.data.b), label: l.data.label || '' })),
  });
  toast(t('room.savedMine', { n: nodes.length, name }), 'check');
}

/* ---------------- notes ---------------- */

function paneNotes(pane) {
  const notes = room.list('rnote').sort((a, b) => (a.updated_at > b.updated_at ? -1 : 1));
  if (!notes.find((n) => n.id === selNote)) selNote = notes.length ? notes[0].id : null;
  const cur = selNote && room.get(selNote);
  pane.innerHTML = `<div class="rnotes">
    <div class="rn-list">
      <div class="row-btns"><button class="btn primary sm" id="nNew">${ic('plus')}<span>${esc(t('nb.new'))}</span></button>
        <button class="btn ghost sm" id="nImport">${ic('upload')}<span>${esc(t('room.importNote'))}</span></button></div>
      ${notes.map((n) => `<button class="rn-item${n.id === selNote ? ' on' : ''}" data-note="${esc(n.id)}"><b>${esc(n.data.title || t('nb.untitled'))}</b>
        <small class="muted">${esc(t('room.editedBy', { name: n.updated_by || '' }))}</small></button>`).join('')}
    </div>
    <div class="rn-edit card">${cur ? `<div class="rn-top"><input class="plan-title" id="nTitle" maxlength="80" placeholder="${esc(t('nb.untitled'))}">
        <button class="icon-btn danger" id="nDel" title="${esc(t('common.delete'))}">${ic('trash')}</button></div><div id="nEd"></div>`
      : emptyState('note', t('room.noNotes'), t('room.noNotesText'))}</div></div>`;
  const q = (s) => pane.querySelector(s);
  pane.querySelectorAll('[data-note]').forEach((b) => b.addEventListener('click', () => { if (noteEd) noteEd.flush(); selNote = b.dataset.note; paneNotes(pane); }));
  q('#nNew').addEventListener('click', async () => {
    const it = await room.put('rnote', uid('rt'), { title: '', html: '' });
    selNote = it.id;
    paneNotes(pane);
    setTimeout(() => { const ti = pane.querySelector('#nTitle'); if (ti) ti.focus(); }, 50);
  });
  q('#nImport').addEventListener('click', async () => {
    const n = await pickFrom(t('room.importNote'), store.S.notebook, (x) => x.title || t('nb.untitled'));
    if (!n) return;
    const html = await api.getNote(`nb:${n.id}`);
    const it = await room.put('rnote', uid('rt'), { title: n.title || '', html: html || '' });
    selNote = it.id;
    say(t('room.sys.note', { name: n.title || t('nb.untitled') }));
    paneNotes(pane);
  });
  if (!cur) return;
  const title = q('#nTitle');
  title.value = cur.data.title || '';
  title.addEventListener('change', () => { const c = room.get(selNote); if (c) room.put('rnote', c.id, { ...c.data, title: title.value.trim() }); });
  q('#nDel').addEventListener('click', async () => {
    if (await confirmBox(t('common.confirmDelete', { name: cur.data.title || t('nb.untitled') }), t('common.delete'), true)) { room.del(cur.id); selNote = null; paneNotes(pane); }
  });
  const id = cur.id;
  noteEd = noteEditor(q('#nEd'), `room:${id}`, {
    load: () => (room.get(id) ? room.get(id).data.html : ''),
    save: (html) => { const c = room.get(id); if (c) room.put('rnote', id, { ...c.data, html }); },
  });
}

/* ---------------- plans ---------------- */

function planPct(p) {
  const n = Math.max(1, p.rows * p.cols);
  let s = 0;
  for (const c of p.cells || []) s += c === 2 ? 1 : c === 1 ? 0.5 : 0;
  return Math.min(1, s / n);
}

function panePlans(pane) {
  const plans = room.list('rplan').sort((a, b) => (a.created_at < b.created_at ? -1 : 1));
  if (!plans.find((p) => p.id === selPlan)) selPlan = plans.length ? plans[0].id : null;
  const cur = selPlan && room.get(selPlan);
  pane.innerHTML = `<div class="pane-bar"><div class="chips">${plans.map((p) => `<button class="chip${p.id === selPlan ? ' on' : ''}" data-plan="${esc(p.id)}">${ic('grid')}${esc(p.data.name)} <b>${FT.pct(planPct(p.data))}</b></button>`).join('')}</div>
      <span class="grow"></span>
      <button class="btn ghost sm" id="pImport">${ic('upload')}<span>${esc(t('room.importPlan'))}</span></button>
      <button class="btn primary sm" id="pNew">${ic('plus')}<span>${esc(t('plan.new'))}</span></button></div>
    ${cur ? planEditor(cur) : emptyState('grid', t('room.noPlans'), t('room.noPlansText'))}`;
  const q = (s) => pane.querySelector(s);
  pane.querySelectorAll('[data-plan]').forEach((b) => b.addEventListener('click', () => { selPlan = b.dataset.plan; panePlans(pane); }));
  q('#pNew').addEventListener('click', async () => {
    const name = await prompt(t('plan.new'), '', { placeholder: t('plan.namePh') });
    if (!name) return;
    const it = await room.put('rplan', uid('rp'), { name, rows: 5, cols: 6, cells: new Array(30).fill(0), rowLabels: [], colLabels: [], color: cfg().color || 0 });
    selPlan = it.id;
    say(t('room.sys.plan', { name }));
    panePlans(pane);
  });
  q('#pImport').addEventListener('click', async () => {
    const p = await pickFrom(t('room.importPlan'), store.S.plans, (x) => x.name);
    if (!p) return;
    const it = await room.put('rplan', uid('rp'), { name: p.name, rows: p.rows, cols: p.cols, cells: (p.cells || []).slice(0, p.rows * p.cols), rowLabels: p.rowLabels || [], colLabels: p.colLabels || [], color: p.color || 0 });
    selPlan = it.id;
    say(t('room.sys.shared', { name: p.name }));
    panePlans(pane);
  });
  if (cur) bindPlan(pane, cur.id);
}

function planEditor(item) {
  const p = item.data;
  const cells = Array.from({ length: p.rows * p.cols }, (_, i) => (p.cells || [])[i] || 0);
  const pct = planPct(p);
  const done = cells.filter((c) => c === 2).length;
  const color = `var(--s${(p.color || 0) % 8})`;
  return `<div class="rplan card" style="--pc:${color}">
    <div class="rp-head"><span class="subj-ring big">${ring(pct, 76, 8, color)}<em>${FT.pct(pct)}</em></span><div class="rp-text"><h3>${esc(p.name)}</h3>
      <p class="muted">${esc(t('plan.cellsDone', { n: done, m: cells.length }))} · ${esc(t('room.editedBy', { name: item.updated_by || '' }))}</p></div>
      <span class="grow"></span>
      <div class="stepper"><button class="icon-btn sm" data-rs="-1">${ic('minus')}</button><span>${p.rows} ${esc(t('plan.rows'))}</span><button class="icon-btn sm" data-rs="1">${ic('plus')}</button></div>
      <div class="stepper"><button class="icon-btn sm" data-cs="-1">${ic('minus')}</button><span>${p.cols} ${esc(t('plan.cols'))}</span><button class="icon-btn sm" data-cs="1">${ic('plus')}</button></div>
      <button class="icon-btn danger" id="pDel" title="${esc(t('common.delete'))}">${ic('trash')}</button></div>
    <div class="rp-grid" style="grid-template-columns:auto repeat(${p.cols}, minmax(22px, 34px))">
      <span></span>${Array.from({ length: p.cols }, (_, c) => `<small class="rp-col">${esc((p.colLabels || [])[c] || c + 1)}</small>`).join('')}
      ${Array.from({ length: p.rows }, (_, r) => `<small class="rp-row">${esc((p.rowLabels || [])[r] || r + 1)}</small>${Array.from({ length: p.cols }, (_, c) => {
        const i = r * p.cols + c;
        return `<button class="cell v${cells[i]}" data-cell="${i}"></button>`;
      }).join('')}`).join('')}
    </div>
    <p class="muted small">${esc(t('room.planHint'))}</p></div>`;
}

function bindPlan(pane, id) {
  const upd = (fn) => { const c = room.get(id); if (!c) return; const d = { ...c.data, cells: Array.from({ length: c.data.rows * c.data.cols }, (_, i) => (c.data.cells || [])[i] || 0) }; fn(d); room.put('rplan', id, d); panePlans(pane); };
  pane.querySelectorAll('[data-cell]').forEach((b) => {
    b.addEventListener('click', () => upd((d) => { const i = Number(b.dataset.cell); d.cells[i] = d.cells[i] === 2 ? 0 : 2; }));
    b.addEventListener('contextmenu', (e) => { e.preventDefault(); upd((d) => { const i = Number(b.dataset.cell); d.cells[i] = d.cells[i] === 1 ? 0 : 1; }); });
  });
  const resize = (dr, dc) => upd((d) => {
    const rows = clamp(d.rows + dr, 1, 40);
    const cols = clamp(d.cols + dc, 1, 30);
    const cells = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) cells.push(r < d.rows && c < d.cols ? d.cells[r * d.cols + c] : 0);
    Object.assign(d, { rows, cols, cells });
  });
  pane.querySelectorAll('[data-rs]').forEach((b) => b.addEventListener('click', () => resize(Number(b.dataset.rs), 0)));
  pane.querySelectorAll('[data-cs]').forEach((b) => b.addEventListener('click', () => resize(0, Number(b.dataset.cs))));
  pane.querySelector('#pDel').addEventListener('click', async () => {
    const c = room.get(id);
    if (await confirmBox(t('common.confirmDelete', { name: c.data.name }), t('common.delete'), true)) { room.del(id); selPlan = null; panePlans(pane); }
  });
}

/* ---------------- chat ---------------- */

function say(text) { room.put('msg', uid('mg'), { text, sys: true, by: cfg().name, color: cfg().color || 0 }); }

function paneChat(pane) {
  unread = 0;
  lastSeenMsg = latestMsgAt();
  updateTabBadge();
  pane.innerHTML = `<div class="chat card"><div class="chat-list" id="cList"></div>
    <div class="chat-input"><input class="input" id="cText" maxlength="1000" placeholder="${esc(t('room.chatPh'))}"><button class="btn primary" id="cSend">${ic('send')}</button></div></div>`;
  drawChat(pane);
  const inp = pane.querySelector('#cText');
  const send = () => {
    const v = inp.value.trim();
    if (!v) return;
    room.put('msg', uid('mg'), { text: v, by: cfg().name, color: cfg().color || 0 });
    inp.value = '';
  };
  pane.querySelector('#cSend').addEventListener('click', send);
  inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } });
  setTimeout(() => inp.focus(), 50);
}

function drawChat(pane) {
  const box = pane.querySelector('#cList');
  if (!box) return;
  const msgs = room.list('msg').sort((a, b) => (a.created_at < b.created_at ? -1 : 1)).slice(-300);
  const me = cfg().name;
  box.innerHTML = msgs.length ? msgs.map((m) => {
    const d = m.data;
    const time = FT.fmtTime(Date.parse(m.created_at), store.S.settings.clock24);
    if (d.sys) return `<div class="cm-sys">${ic('sparkle')}<span><b>${esc(d.by)}</b> ${esc(d.text)}</span><small>${esc(time)}</small></div>`;
    const mine = d.by === me;
    return `<div class="msg${mine ? ' mine' : ''}"><span class="avatar sm" style="--ac:var(--s${(d.color || 0) % 8})">${esc(initials(d.by))}</span>
      <div class="bubble"><small><b>${esc(d.by)}</b> · ${esc(time)}</small><p>${esc(d.text)}</p></div></div>`;
  }).join('') : `<p class="muted small chat-empty">${esc(t('room.chatEmpty'))}</p>`;
  box.scrollTop = box.scrollHeight;
}

function updateTabBadge() {
  if (!el || !room) return;
  const n = { maps: room.list('rmap').length, notes: room.list('rnote').length, plans: room.list('rplan').length, chat: room.list('msg').length };
  el.querySelectorAll('[data-rtab]').forEach((tb) => {
    const c = tb.querySelector('.count');
    const k = tb.dataset.rtab;
    const hot = k === 'chat' && unread > 0;
    c.classList.toggle('hot', hot);
    c.textContent = hot ? unread : n[k];
  });
}

/* ---------------- live events ---------------- */

function onRoomEvent(type, detail) {
  if (type === 'error') { toast(errText(detail), 'warn'); return; }
  if (!el || !room) return;
  if (type === 'status') {
    const bar = el.querySelector('.rb-meta');
    if (bar) { bar.querySelector('.live-dot').className = `live-dot ${room.status}`; bar.childNodes[1].textContent = `${t(`room.st.${room.status}`)} · `; }
    const nm = el.querySelector('#rRename');
    if (nm) nm.textContent = room.room.name || room.code;
    return;
  }
  if (type === 'presence') {
    const side = el.querySelector('#rSide');
    if (side) side.innerHTML = membersHtml();
    const av = el.querySelector('.avatars');
    if (av) av.innerHTML = room.members.slice(0, 6).map((m) => `<span class="avatar sm${m.status === 'focus' ? ' focus' : ''}" style="--ac:var(--s${(m.color || 0) % 8})" title="${esc(m.name)}">${esc(initials(m.name))}</span>`).join('');
    return;
  }
  if (type === 'move') { if (mapView && tab === 'maps') mapView.refresh('move', detail); return; }
  if (type !== 'items') return;
  const kind = detail && detail.item ? detail.item.kind : null;
  if (kind === 'msg' && detail.remote) {
    if (tab !== 'chat' && detail.item.created_at > lastSeenMsg && detail.item.data.by !== cfg().name) {
      unread++;
      if (!detail.item.data.sys) toast(`${detail.item.data.by}: ${detail.item.data.text}`.slice(0, 120), 'chat');
    }
  }
  updateTabBadge();
  const pane = el.querySelector('#rPane');
  if (!pane) return;
  if (detail && detail.reload) { renderPane(); return; }
  if (tab === 'maps') {
    // the list of maps changed, or the open map was deleted: rebuild the tab
    if (kind === 'rmap' || (selMap && !room.get(selMap)) || (!selMap && room.list('rmap').length)) { paneMaps(pane); return; }
    if (mapView) mapView.refresh('items', detail);
  } else if (tab === 'notes') {
    if (kind === 'rnote' || (!kind && detail.remote)) {
      if (detail.remote && kind === 'rnote' && detail.item.id === selNote && noteEd) {
        noteEd.setHtml(detail.item.data.html);
        const ti = pane.querySelector('#nTitle');
        if (ti && document.activeElement !== ti) ti.value = detail.item.data.title || '';
        const li = pane.querySelector(`[data-note="${CSS.escape(selNote)}"] b`);
        if (li) li.textContent = detail.item.data.title || t('nb.untitled');
      } else if (detail.remote && !isEditing()) paneNotes(pane);
    }
  } else if (tab === 'plans') {
    if ((kind === 'rplan' || (!kind && detail.remote)) && detail.remote) panePlans(pane);
  } else if (tab === 'chat' && kind === 'msg') {
    drawChat(pane);
    lastSeenMsg = latestMsgAt();
  }
}

/* ================================================================== */

function render() {
  if (!el) return;
  if (room && el.querySelector('.room-bar')) return; // the room updates itself
  const c = cfg();
  const head = `<header class="page-head"><div><h1>${esc(t('nav.rooms'))}</h1><p class="muted">${esc(t('room.sub'))}</p></div>
    ${configured(c) && !room && !editingCfg ? `<div class="head-btns"><button class="btn primary" id="rNew">${ic('plus')}<span>${esc(t('room.new'))}</span></button></div>` : ''}</header>`;
  let body;
  if (!configured(c) || editingCfg) body = setupHtml();
  else if (room) body = roomHtml();
  else body = lobbyHtml();
  el.innerHTML = `${room ? '' : head}<div class="rooms-body">${body}</div>`;
  const nb = el.querySelector('#rNew');
  if (nb) nb.addEventListener('click', newRoom);
  if (!configured(c) || editingCfg) bindSetup();
  else if (room) bindRoom();
  else bindLobby();
}

// live member timers
function tick() {
  if (!el || !room) return;
  const now = Date.now();
  el.querySelectorAll('[data-live]').forEach((b) => {
    const [ms, at] = b.dataset.live.split('|').map(Number);
    b.textContent = FT.fmtClock(ms + Math.max(0, now - (at || now)));
  });
}

export default {
  enter(root) {
    el = root;
    el.classList.add('page-rooms');
    render();
    ensureToken();
  },
  render() {
    // settings changes (recent rooms, connection) re-render the lobby only
    if (!room) render();
  },
  tick,
  leave() {
    if (noteEd) { noteEd.flush(); noteEd = null; }
    mapView = null;
    el = null;
  },
};

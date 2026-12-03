// Card map: a canvas where flashcards are nodes that you place, flip and
// connect to each other. Maps are saved in the "maps" collection:
//   { id, name, nodes: [{ id, cardId, x, y, flipped }], links: [{ id, a, b, label }], view: { x, y, z } }
import { t, ic, esc, store, modal, prompt, confirmBox, toast, uid, clamp, emptyState, debounce } from '../core.js';

let host = null;
let opts = {};
let mapId = null; // open map
let M = null; // working copy of the open map
let view = { x: 80, y: 60, z: 1 };
let sel = null; // { kind: 'node' | 'link', id }
let act = null; // pointer action in progress
let fresh = null; // node id to animate in
let q = '';
let deckF = '';

const ZMIN = 0.25;
const ZMAX = 2.5;

const clone = (m) => JSON.parse(JSON.stringify(m));
const byId = (list, id) => list.find((x) => x.id === id);
const card = (id) => byId(store.S.cards, id);
const deckColor = (c) => {
  const d = c && byId(store.S.decks, c.deckId);
  return `var(--s${((d && d.color) || 0) % 8})`;
};

export function mapBusy() { return !!act; }

function save() {
  if (!M) return;
  M.updated = Date.now();
  api.upsert('maps', { ...clone(M), view: { ...view } });
}
const saveView = debounce(() => { if (M) api.upsert('maps', { id: M.id, view: { ...view } }); }, 700);

function liveNodes() { return M ? M.nodes.filter((n) => card(n.cardId)) : []; }
function liveLinks() {
  const ids = new Set(liveNodes().map((n) => n.id));
  return M ? M.links.filter((l) => ids.has(l.a) && ids.has(l.b)) : [];
}

/* ------------------------------------------------------------------ */

let lastSig = '';

// Called on every state change: rebuild only when something shown here changed
// (our own saves come back too, and must not wipe an open editor).
export function renderMap(root, o = {}) {
  const S = store.S;
  const stored = S.maps.find((m) => m.id === mapId);
  const sig = JSON.stringify([S.maps.map((m) => m.id + m.name), S.decks.map((d) => d.id + d.name + d.color),
    S.cards.map((c) => c.id + c.deckId + c.front + c.back)]);
  const external = stored && M && M.id === stored.id && (stored.updated || 0) > (M.updated || 0);
  if (root === host && sig === lastSig && !external && (!!stored === !!M)) return;
  host = root;
  opts = o;
  lastSig = sig;
  rebuild();
}

function rebuild() {
  const S = store.S;
  const maps = S.maps.slice().sort((a, b) => (a.created || 0) - (b.created || 0));
  if (!byId(maps, mapId)) mapId = maps.length ? maps[0].id : null;
  const stored = byId(maps, mapId);
  if (!stored) M = null;
  else if (!M || M.id !== stored.id) { M = clone(stored); view = { x: 80, y: 60, z: 1, ...(stored.view || {}) }; }
  else if ((stored.updated || 0) > (M.updated || 0)) M = clone(stored);

  const onMap = new Set(liveNodes().map((n) => n.cardId));
  const decks = S.decks.slice().sort((a, b) => (a.created || 0) - (b.created || 0));
  const qq = q.trim().toLowerCase();
  const lib = S.cards.filter((c) => (!deckF || c.deckId === deckF) && (!qq || `${c.front} ${c.back}`.toLowerCase().includes(qq)));

  host.innerHTML = `<div class="cmap">
    <aside class="cm-side card">
      <div class="cm-maps">
        <select class="input" id="cmPick">${maps.map((m) => `<option value="${esc(m.id)}" ${m.id === mapId ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}
          ${maps.length ? '' : `<option>${esc(t('map.none'))}</option>`}</select>
        <button class="icon-btn" id="cmNew" title="${esc(t('map.new'))}">${ic('plus')}</button>
        ${M ? `<button class="icon-btn" id="cmRename" title="${esc(t('common.rename'))}">${ic('edit')}</button>
        <button class="icon-btn danger" id="cmDel" title="${esc(t('map.delete'))}">${ic('trash')}</button>` : ''}
      </div>
      <div class="cm-filter">
        <label class="search">${ic('search')}<input class="input" id="cmQ" placeholder="${esc(t('common.search'))}" value="${esc(q)}"></label>
        <select class="input" id="cmDeck"><option value="">${esc(t('cards.allDecks'))}</option>
          ${decks.map((d) => `<option value="${esc(d.id)}" ${d.id === deckF ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}</select>
      </div>
      <small class="muted cm-libhint">${esc(t('map.libHint'))}</small>
      <div class="cm-lib">${lib.length ? lib.map((c) => `<div class="cm-item${onMap.has(c.id) ? ' on' : ''}" draggable="${M ? 'true' : 'false'}" data-card="${esc(c.id)}" style="--dc:${deckColor(c)}">
          <b>${esc(c.front)}</b><small class="muted">${esc(c.back)}</small>${onMap.has(c.id) ? `<span class="cm-on">${ic('check')}</span>` : ''}</div>`).join('')
        : `<p class="muted small">${esc(S.cards.length ? t('map.noMatch') : t('map.noCards'))}</p>`}</div>
    </aside>
    <div class="cm-stage">
      ${M ? `<div class="cm-tools">
        <button class="btn primary sm" id="cmAdd">${ic('plus')}<span>${esc(t('map.addCard'))}</span></button>
        <span class="cm-count muted">${esc(t('map.count', { n: liveNodes().length, m: liveLinks().length }))}</span>
        <span class="grow"></span>
        <button class="icon-btn" id="cmOut" title="${esc(t('study.zoomOut'))}">${ic('zoomOut')}</button>
        <span class="cm-zoom" id="cmZoom">${Math.round(view.z * 100)}%</span>
        <button class="icon-btn" id="cmIn" title="${esc(t('study.zoomIn'))}">${ic('zoomIn')}</button>
        <button class="icon-btn" id="cmFit" title="${esc(t('map.fit'))}">${ic('fit')}</button>
        <button class="btn sm" id="cmStudy" ${liveNodes().length ? '' : 'disabled'}>${ic('play')}<span>${esc(t('map.study'))}</span></button>
      </div>
      <div class="cm-canvas" id="cmCanvas" tabindex="0">
        <div class="cm-world" id="cmWorld">
          <svg class="cm-links" id="cmLinks"></svg>
          <div class="cm-nodes" id="cmNodes"></div>
          <div class="cm-labels" id="cmLabels"></div>
        </div>
        ${liveNodes().length ? '' : `<div class="cm-empty">${ic('layers')}<b>${esc(t('map.emptyTitle'))}</b><span>${esc(t('map.emptyText'))}</span></div>`}
        <div class="cm-hint muted">${esc(t('map.hint'))}</div>
        <div class="cm-pop" id="cmPop" hidden></div>
      </div>` : `<div class="cm-canvas blank">${emptyState('layers', t('map.firstTitle'), t('map.firstText'),
        `<button class="btn primary" id="cmNew2">${ic('plus')}<span>${esc(t('map.new'))}</span></button>`)}</div>`}
    </div></div>`;
  bind();
  if (M) drawWorld();
}

/* ---------------- drawing ---------------- */

function applyView() {
  const w = host.querySelector('#cmWorld');
  if (!w) return;
  w.style.transform = `translate(${view.x}px, ${view.y}px) scale(${view.z})`;
  const c = host.querySelector('#cmCanvas');
  c.style.backgroundPosition = `${view.x}px ${view.y}px`;
  c.style.backgroundSize = `${24 * view.z}px ${24 * view.z}px`;
  const z = host.querySelector('#cmZoom');
  if (z) z.textContent = `${Math.round(view.z * 100)}%`;
}

function nodeHtml(n) {
  const c = card(n.cardId);
  const d = byId(store.S.decks, c.deckId);
  const isSel = sel && sel.kind === 'node' && sel.id === n.id;
  return `<div class="cm-node${n.flipped ? ' flipped' : ''}${isSel ? ' sel' : ''}${fresh === n.id ? ' fresh' : ''}" data-node="${esc(n.id)}"
      style="left:${n.x}px;top:${n.y}px;--dc:${deckColor(c)}">
    <div class="cm-n-top"><i class="dot"></i><span>${esc(d ? d.name : '')}</span><em>${esc(n.flipped ? t('cards.back') : t('cards.front'))}</em></div>
    <div class="cm-n-text">${esc(n.flipped ? c.back : c.front)}</div>
    <div class="cm-n-acts">
      <button class="icon-btn sm" data-a="flip" title="${esc(t('map.flip'))}">${ic('flip')}</button>
      <button class="icon-btn sm" data-a="edit" title="${esc(t('common.edit'))}">${ic('edit')}</button>
      <button class="icon-btn sm danger" data-a="remove" title="${esc(t('map.remove'))}">${ic('close')}</button>
    </div>
    <span class="cm-port" data-port title="${esc(t('map.connect'))}"></span>
  </div>`;
}

function drawWorld() {
  host.querySelector('#cmNodes').innerHTML = liveNodes().map(nodeHtml).join('');
  fresh = null;
  applyView();
  drawLinks();
}

function centerOf(id) {
  const n = byId(M.nodes, id);
  const elx = host.querySelector(`.cm-node[data-node="${CSS.escape(id)}"]`);
  const w = elx ? elx.offsetWidth : 220;
  const h = elx ? elx.offsetHeight : 90;
  return { x: n.x + w / 2, y: n.y + h / 2 };
}

// A gentle curve between two points; returns the path and its middle point.
function curve(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const bend = Math.min(60, len * 0.12);
  const cx = (a.x + b.x) / 2 - (dy / len) * bend;
  const cy = (a.y + b.y) / 2 + (dx / len) * bend;
  return { d: `M${a.x} ${a.y} Q${cx} ${cy} ${b.x} ${b.y}`, mx: 0.25 * a.x + 0.5 * cx + 0.25 * b.x, my: 0.25 * a.y + 0.5 * cy + 0.25 * b.y };
}

function drawLinks(temp) {
  const svg = host.querySelector('#cmLinks');
  const labels = host.querySelector('#cmLabels');
  if (!svg) return;
  let paths = '';
  let lbl = '';
  for (const l of liveLinks()) {
    const a = centerOf(l.a);
    const b = centerOf(l.b);
    const c = curve(a, b);
    const isSel = sel && sel.kind === 'link' && sel.id === l.id;
    const color = deckColor(card(byId(M.nodes, l.a).cardId));
    paths += `<path class="cm-link${isSel ? ' sel' : ''}" d="${c.d}" style="--lc:${color}"/>
      <path class="cm-hit" data-link="${esc(l.id)}" d="${c.d}"/>`;
    lbl += `<button class="cm-label${l.label ? '' : ' empty'}${isSel ? ' sel' : ''}" data-link="${esc(l.id)}" style="left:${c.mx}px;top:${c.my}px">${l.label ? esc(l.label) : ic('plus')}</button>`;
  }
  if (temp) paths += `<path class="cm-link temp" d="${curve(temp.a, temp.b).d}"/>`;
  svg.innerHTML = paths;
  labels.innerHTML = lbl;
}

/* ---------------- coordinates ---------------- */

function toWorld(clientX, clientY) {
  const r = host.querySelector('#cmCanvas').getBoundingClientRect();
  return { x: (clientX - r.left - view.x) / view.z, y: (clientY - r.top - view.y) / view.z };
}

function zoomAt(z, clientX, clientY) {
  const c = host.querySelector('#cmCanvas');
  const r = c.getBoundingClientRect();
  const mx = clientX == null ? r.width / 2 : clientX - r.left;
  const my = clientY == null ? r.height / 2 : clientY - r.top;
  const nz = clamp(z, ZMIN, ZMAX);
  view.x = mx - ((mx - view.x) * nz) / view.z;
  view.y = my - ((my - view.y) * nz) / view.z;
  view.z = nz;
  applyView();
  hidePop();
  saveView();
}

function fit() {
  const nodes = liveNodes();
  const c = host.querySelector('#cmCanvas');
  if (!nodes.length || !c) { view = { x: 80, y: 60, z: 1 }; applyView(); saveView(); return; }
  let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
  for (const n of nodes) {
    const e = host.querySelector(`.cm-node[data-node="${CSS.escape(n.id)}"]`);
    x0 = Math.min(x0, n.x); y0 = Math.min(y0, n.y);
    x1 = Math.max(x1, n.x + (e ? e.offsetWidth : 220)); y1 = Math.max(y1, n.y + (e ? e.offsetHeight : 90));
  }
  const pad = 60;
  const z = clamp(Math.min((c.clientWidth - pad * 2) / (x1 - x0), (c.clientHeight - pad * 2) / (y1 - y0)), ZMIN, 1.4);
  view = { z, x: (c.clientWidth - (x1 - x0) * z) / 2 - x0 * z, y: (c.clientHeight - (y1 - y0) * z) / 2 - y0 * z };
  applyView();
  saveView();
}

// A free spot near the middle of what you are looking at.
function freeSpot() {
  const c = host.querySelector('#cmCanvas');
  const mid = toWorld(c.getBoundingClientRect().left + c.clientWidth / 2, c.getBoundingClientRect().top + c.clientHeight / 2);
  const p = { x: mid.x - 110, y: mid.y - 45 };
  for (let i = 0; i < 40; i++) {
    if (!M.nodes.some((n) => Math.abs(n.x - p.x) < 200 && Math.abs(n.y - p.y) < 100)) break;
    p.x += 40 * ((i % 4) + 1) * (i % 2 ? -1 : 1);
    p.y += 30 * (i % 3 === 0 ? 1 : -0.5);
  }
  return p;
}

/* ---------------- editing ---------------- */

function addNode(cardId, pos) {
  if (!M) return;
  const existing = M.nodes.find((n) => n.cardId === cardId);
  if (existing) { sel = { kind: 'node', id: existing.id }; focusNode(existing); drawWorld(); return; }
  const p = pos || freeSpot();
  const n = { id: uid('n'), cardId, x: Math.round(p.x), y: Math.round(p.y), flipped: false };
  M.nodes.push(n);
  fresh = n.id;
  sel = { kind: 'node', id: n.id };
  save();
  rebuild();
}

function focusNode(n) {
  const c = host.querySelector('#cmCanvas');
  view.x = c.clientWidth / 2 - (n.x + 110) * view.z;
  view.y = c.clientHeight / 2 - (n.y + 45) * view.z;
  applyView();
  saveView();
}

function removeNode(id) {
  M.nodes = M.nodes.filter((n) => n.id !== id);
  M.links = M.links.filter((l) => l.a !== id && l.b !== id);
  sel = null;
  save();
  rebuild();
}

function removeLink(id) {
  M.links = M.links.filter((l) => l.id !== id);
  sel = null;
  hidePop();
  save();
  drawLinks();
  updateCount();
}

function updateCount() {
  const c = host.querySelector('.cm-count');
  if (c) c.textContent = t('map.count', { n: liveNodes().length, m: liveLinks().length });
}

function linkPop(l) {
  const pop = host.querySelector('#cmPop');
  const c = curve(centerOf(l.a), centerOf(l.b));
  pop.style.left = `${view.x + c.mx * view.z}px`;
  pop.style.top = `${view.y + c.my * view.z + 18}px`;
  pop.hidden = false;
  pop.innerHTML = `<input class="input" id="cmLbl" maxlength="40" placeholder="${esc(t('map.labelPh'))}">
    <button class="icon-btn sm danger" id="cmLDel" title="${esc(t('map.unlink'))}">${ic('trash')}</button>`;
  const inp = pop.querySelector('#cmLbl');
  inp.value = l.label || '';
  setTimeout(() => inp.focus(), 30);
  const commit = () => {
    const v = inp.value.trim();
    if (v !== (l.label || '')) { l.label = v; save(); drawLinks(); }
  };
  inp.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { commit(); hidePop(); host.querySelector('#cmCanvas').focus(); }
    if (e.key === 'Escape') { hidePop(); host.querySelector('#cmCanvas').focus(); }
    e.stopPropagation();
  });
  inp.addEventListener('blur', commit);
  pop.querySelector('#cmLDel').addEventListener('mousedown', (e) => { e.preventDefault(); removeLink(l.id); });
}

function hidePop() {
  const pop = host && host.querySelector('#cmPop');
  if (pop) pop.hidden = true;
}

// New card (or edit one) right from the map.
function cardDialog(c, pos) {
  const S = store.S;
  const decks = S.decks.slice().sort((a, b) => (b.created || 0) - (a.created || 0));
  const body = document.createElement('div');
  body.innerHTML = `
    ${c ? '' : `<label class="field"><span>${esc(t('cards.deck'))}</span><select class="input" id="mdDeck">
      ${decks.map((d) => `<option value="${esc(d.id)}" ${d.id === deckF ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}
      <option value="__new" ${decks.length ? '' : 'selected'}>${esc(t('cards.newDeckNamed', { name: M.name }))}</option></select></label>`}
    <label class="field"><span>${esc(t('cards.front'))}</span><textarea class="input" id="mdF" rows="2" placeholder="${esc(t('cards.frontPh'))}"></textarea></label>
    <label class="field"><span>${esc(t('cards.back'))}</span><textarea class="input" id="mdB" rows="3" placeholder="${esc(t('cards.backPh'))}"></textarea></label>`;
  body.querySelector('#mdF').value = c ? c.front : '';
  body.querySelector('#mdB').value = c ? c.back : '';
  modal({
    title: c ? t('cards.editCard') : t('map.addCard'),
    icon: 'cards',
    body,
    onOpen: () => setTimeout(() => body.querySelector('#mdF').focus(), 50),
    actions: [
      { label: t('common.cancel'), kind: 'ghost' },
      { label: t('common.save'), kind: 'primary', submit: true, onClick: async () => {
        const front = body.querySelector('#mdF').value.trim();
        const back = body.querySelector('#mdB').value.trim();
        if (!front) { body.querySelector('#mdF').focus(); return false; }
        if (c) { await api.upsert('cards', { ...c, front, back }); return true; }
        let deckId = body.querySelector('#mdDeck').value;
        if (deckId === '__new') {
          deckId = uid('k');
          await api.upsert('decks', { id: deckId, name: M.name, color: S.decks.length % 8, created: Date.now() });
        }
        const id = uid('c');
        await api.upsert('cards', { id, deckId, front, back, box: 0, due: 0, right: 0, wrong: 0, created: Date.now() });
        addNode(id, pos);
        return true;
      } },
    ],
  });
}

async function newMap() {
  const name = await prompt(t('map.new'), '', { placeholder: t('map.namePh') });
  if (!name) return;
  const id = uid('m');
  await api.upsert('maps', { id, name, nodes: [], links: [], view: { x: 80, y: 60, z: 1 }, created: Date.now(), updated: Date.now() });
  mapId = id;
  M = null;
  rebuild();
}

/* ---------------- events ---------------- */

function bind() {
  const $ = (s) => host.querySelector(s);
  $('#cmPick').addEventListener('change', (e) => { mapId = e.target.value; M = null; sel = null; rebuild(); });
  $('#cmNew').addEventListener('click', newMap);
  const n2 = $('#cmNew2');
  if (n2) n2.addEventListener('click', newMap);
  const rn = $('#cmRename');
  if (rn) rn.addEventListener('click', async () => {
    const v = await prompt(t('common.rename'), M.name);
    if (v) { M.name = v; save(); }
  });
  const dl = $('#cmDel');
  if (dl) dl.addEventListener('click', async () => {
    if (await confirmBox(t('map.deleteConfirm', { name: M.name }), t('common.delete'), true)) { api.remove('maps', M.id); M = null; mapId = null; }
  });
  const qi = $('#cmQ');
  qi.addEventListener('input', debounce(() => { q = qi.value; rebuild(); const n = host.querySelector('#cmQ'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 200));
  $('#cmDeck').addEventListener('change', (e) => { deckF = e.target.value; rebuild(); });

  host.querySelectorAll('.cm-item').forEach((it) => {
    it.addEventListener('click', () => { if (M) addNode(it.dataset.card); else toast(t('map.makeFirst'), 'info'); });
    it.addEventListener('dragstart', (e) => { e.dataTransfer.setData('application/x-planorwise-card', it.dataset.card); e.dataTransfer.effectAllowed = 'copy'; });
  });

  if (!M) return;
  $('#cmAdd').addEventListener('click', () => cardDialog(null));
  $('#cmIn').addEventListener('click', () => zoomAt(view.z * 1.2));
  $('#cmOut').addEventListener('click', () => zoomAt(view.z / 1.2));
  $('#cmFit').addEventListener('click', fit);
  $('#cmStudy').addEventListener('click', () => {
    const ids = liveNodes().map((n) => n.cardId);
    if (ids.length && opts.onStudy) opts.onStudy(ids, M.name);
  });

  const canvas = $('#cmCanvas');
  canvas.addEventListener('dragover', (e) => {
    if ([...e.dataTransfer.types].includes('application/x-planorwise-card')) { e.preventDefault(); canvas.classList.add('drop-on'); }
  });
  canvas.addEventListener('dragleave', () => canvas.classList.remove('drop-on'));
  canvas.addEventListener('drop', (e) => {
    const id = e.dataTransfer.getData('application/x-planorwise-card');
    canvas.classList.remove('drop-on');
    if (!id) return;
    e.preventDefault();
    e.stopPropagation();
    const p = toWorld(e.clientX, e.clientY);
    addNode(id, { x: p.x - 110, y: p.y - 30 });
  });
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    if (e.ctrlKey || Math.abs(e.deltaY) >= Math.abs(e.deltaX)) zoomAt(view.z * Math.exp(-e.deltaY * 0.0015), e.clientX, e.clientY);
    else { view.x -= e.deltaX; applyView(); saveView(); }
  }, { passive: false });
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('dblclick', (e) => {
    // the canvas captures the pointer while pressing, so ask what is really under it
    const under = document.elementFromPoint(e.clientX, e.clientY) || e.target;
    const nd = under.closest('.cm-node');
    if (nd) { if (!under.closest('button')) flipNode(nd.dataset.node); return; }
    if (under.closest('.cm-label, .cm-pop, .cm-hit, .cm-port')) return;
    const p = toWorld(e.clientX, e.clientY);
    cardDialog(null, { x: p.x - 110, y: p.y - 30 });
  });
  canvas.addEventListener('click', (e) => {
    const b = e.target.closest('.cm-node [data-a]');
    if (b) {
      const id = b.closest('.cm-node').dataset.node;
      const n = byId(M.nodes, id);
      if (b.dataset.a === 'flip') flipNode(id);
      else if (b.dataset.a === 'edit') cardDialog(card(n.cardId));
      else if (b.dataset.a === 'remove') removeNode(id);
      return;
    }
    const lb = e.target.closest('[data-link]');
    if (lb) {
      sel = { kind: 'link', id: lb.dataset.link };
      drawLinks();
      linkPop(byId(M.links, lb.dataset.link));
    }
  });
  canvas.addEventListener('keydown', (e) => {
    if (!sel || e.target !== canvas) return;
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      if (sel.kind === 'node') removeNode(sel.id); else removeLink(sel.id);
    } else if (e.key === ' ' && sel.kind === 'node') { e.preventDefault(); flipNode(sel.id); }
  });
}

function flipNode(id) {
  const n = byId(M.nodes, id);
  if (!n) return;
  n.flipped = !n.flipped;
  const e = host.querySelector(`.cm-node[data-node="${CSS.escape(id)}"]`);
  if (e) {
    e.classList.add('flipping');
    setTimeout(() => {
      e.outerHTML = nodeHtml(n);
      const ne = host.querySelector(`.cm-node[data-node="${CSS.escape(id)}"]`);
      ne.classList.add('flip-in');
      drawLinks();
    }, 140);
  }
  save();
}

function selectNode(id) {
  sel = id ? { kind: 'node', id } : null;
  host.querySelectorAll('.cm-node').forEach((e) => e.classList.toggle('sel', !!id && e.dataset.node === id));
  drawLinks();
}

function onDown(e) {
  if (e.button !== 0 || e.target.closest('button, .cm-pop, input')) return;
  const canvas = host.querySelector('#cmCanvas');
  const port = e.target.closest('[data-port]');
  const nodeEl = e.target.closest('.cm-node');
  hidePop();
  if (port && nodeEl) {
    act = { type: 'link', from: nodeEl.dataset.node };
    canvas.classList.add('linking');
  } else if (nodeEl) {
    const n = byId(M.nodes, nodeEl.dataset.node);
    act = { type: 'node', id: n.id, sx: e.clientX, sy: e.clientY, ox: n.x, oy: n.y, moved: false, el: nodeEl };
  } else if (e.target.closest('.cm-hit, .cm-label')) {
    return;
  } else {
    act = { type: 'pan', sx: e.clientX, sy: e.clientY, ox: view.x, oy: view.y, moved: false };
    canvas.classList.add('panning');
  }
  canvas.focus({ preventScroll: true });
  try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* pointer already gone */ }
  const move = (ev) => onMove(ev);
  const up = (ev) => {
    canvas.removeEventListener('pointermove', move);
    canvas.removeEventListener('pointerup', up);
    canvas.removeEventListener('pointercancel', up);
    onUp(ev);
  };
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
}

function onMove(e) {
  if (!act) return;
  if (act.type === 'pan') {
    if (Math.abs(e.clientX - act.sx) + Math.abs(e.clientY - act.sy) > 3) act.moved = true;
    view.x = act.ox + e.clientX - act.sx;
    view.y = act.oy + e.clientY - act.sy;
    applyView();
  } else if (act.type === 'node') {
    if (Math.abs(e.clientX - act.sx) + Math.abs(e.clientY - act.sy) > 3) act.moved = true;
    if (!act.moved) return;
    const n = byId(M.nodes, act.id);
    n.x = Math.round(act.ox + (e.clientX - act.sx) / view.z);
    n.y = Math.round(act.oy + (e.clientY - act.sy) / view.z);
    act.el.style.left = `${n.x}px`;
    act.el.style.top = `${n.y}px`;
    act.el.classList.add('dragging');
    drawLinks();
  } else if (act.type === 'link') {
    const target = document.elementFromPoint(e.clientX, e.clientY);
    const over = target && target.closest('.cm-node');
    host.querySelectorAll('.cm-node.target').forEach((x) => x.classList.remove('target'));
    if (over && over.dataset.node !== act.from) over.classList.add('target');
    drawLinks({ a: centerOf(act.from), b: toWorld(e.clientX, e.clientY) });
  }
}

function onUp(e) {
  const a = act;
  act = null;
  const canvas = host.querySelector('#cmCanvas');
  if (!a || !canvas) return;
  canvas.classList.remove('panning', 'linking');
  if (a.type === 'pan') {
    if (a.moved) saveView(); else selectNode(null);
  } else if (a.type === 'node') {
    a.el.classList.remove('dragging');
    if (a.moved) save(); else selectNode(a.id);
  } else if (a.type === 'link') {
    host.querySelectorAll('.cm-node.target').forEach((x) => x.classList.remove('target'));
    const target = document.elementFromPoint(e.clientX, e.clientY);
    const over = target && target.closest('.cm-node');
    const b = over && over.dataset.node;
    if (b && b !== a.from && !M.links.some((l) => (l.a === a.from && l.b === b) || (l.a === b && l.b === a.from))) {
      const l = { id: uid('l'), a: a.from, b, label: '' };
      M.links.push(l);
      sel = { kind: 'link', id: l.id };
      save();
      drawLinks();
      updateCount();
      linkPop(l);
    } else {
      drawLinks();
    }
  }
}

export function leaveMap() {
  act = null;
  host = null;
}

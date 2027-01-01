// Card & Knowledge Map: an organized, distraction-free visual canvas with
// 8 node types, 12 colours, 5 pad styles (Glass, Solid, Sticky, Outline, Pill),
// custom text size/alignment, curved labeled links, AND a world-space Drawing
// Pencil & Highlighter layer right on the map.
import { t, ic, esc, store, modal, prompt, confirmBox, toast, uid, clamp, emptyState, debounce } from '../core.js';

export const NODE_COLORS = [
  { id: 'violet', hex: '#8b5cf6' },
  { id: 'blue', hex: '#3b82f6' },
  { id: 'cyan', hex: '#06b6d4' },
  { id: 'teal', hex: '#14b8a6' },
  { id: 'emerald', hex: '#10b981' },
  { id: 'lime', hex: '#84cc16' },
  { id: 'amber', hex: '#f59e0b' },
  { id: 'orange', hex: '#f97316' },
  { id: 'coral', hex: '#f43f5e' },
  { id: 'pink', hex: '#ec4899' },
  { id: 'indigo', hex: '#6366f1' },
  { id: 'slate', hex: '#64748b' },
];

export const PAD_STYLES = ['glass', 'solid', 'sticky', 'outline', 'pill'];

export const NODE_TYPES = [
  { id: 'card', icon: 'cards', defaultColor: '' },
  { id: 'note', icon: 'note', defaultColor: 'amber' },
  { id: 'concept', icon: 'bulb', defaultColor: 'violet' },
  { id: 'formula', icon: 'code', defaultColor: 'cyan' },
  { id: 'checklist', icon: 'checklist', defaultColor: 'emerald' },
  { id: 'summary', icon: 'sparkle', defaultColor: 'pink' },
  { id: 'question', icon: 'help', defaultColor: 'orange' },
  { id: 'link', icon: 'link', defaultColor: 'blue' },
];

const DRAW_INKS = ['#f43f5e', '#f97316', '#facc15', '#10b981', '#06b6d4', '#3b82f6', '#a78bfa', '#ec4899', '#f8fafc', '#18181b'];

export function resolveNodeColor(color, fallback) {
  if (typeof color === 'string' && color) {
    if (color.startsWith('#')) return color;
    const hit = NODE_COLORS.find((c) => c.id === color);
    if (hit) return hit.hex;
  }
  if (typeof color === 'number' && Number.isFinite(color)) {
    return `var(--s${((color % 8) + 8) % 8})`;
  }
  return fallback || 'var(--accent)';
}

let host = null;
let opts = {};
let mapId = null;
let M = null;
let view = { x: 80, y: 60, z: 1 };
let sel = null;
let act = null;
let fresh = null;
let q = '';
let deckF = '';
let toolMode = 'select'; // select | draw
let drawTool = 'pen'; // pen | brush | eraser
let drawColor = '#a78bfa';
let drawSize = 3;

const ZMIN = 0.25;
const ZMAX = 2.5;

const clone = (m) => JSON.parse(JSON.stringify(m));
const byId = (list, id) => list.find((x) => x.id === id);
const card = (id) => byId(store.S.cards, id);
const deckColor = (c) => {
  const d = c && byId(store.S.decks, c.deckId);
  return `var(--s${((d && d.color) || 0) % 8})`;
};
const nodeTypeOf = (n) => (n && n.type) || 'card';
const nodeColorOf = (n) => {
  if (n.color) return resolveNodeColor(n.color);
  if (nodeTypeOf(n) === 'card') return deckColor(card(n.cardId));
  const def = NODE_TYPES.find((x) => x.id === nodeTypeOf(n));
  return resolveNodeColor(def ? def.defaultColor : 'violet');
};

export function mapBusy() { return !!act; }

function save() {
  if (!M) return;
  M.updated = Date.now();
  api.upsert('maps', { ...clone(M), view: { ...view } });
}
const saveView = debounce(() => { if (M) api.upsert('maps', { id: M.id, view: { ...view } }); }, 700);

function liveNodes() {
  if (!M) return [];
  return M.nodes.filter((n) => (nodeTypeOf(n) === 'card' ? !!card(n.cardId) : true));
}
function liveLinks() {
  const ids = new Set(liveNodes().map((n) => n.id));
  return M ? M.links.filter((l) => ids.has(l.a) && ids.has(l.b)) : [];
}

let lastSig = '';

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
  if (M && !Array.isArray(M.strokes)) M.strokes = [];

  const nodes = liveNodes();
  const cardNodes = nodes.filter((n) => nodeTypeOf(n) === 'card');
  const onMap = new Set(cardNodes.map((n) => n.cardId));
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

      ${M ? `<details class="cm-sec" open>
        <summary>${ic('layers')}<span>${esc(t('map.sectionNodes'))}</span></summary>
        <div class="cm-quick-types">${NODE_TYPES.map((nt) => `<button class="cm-qt" data-addtype="${nt.id}" title="${esc(t(`node.${nt.id}`))}" style="--nc:${resolveNodeColor(nt.defaultColor)}">${ic(nt.icon)}<span>${esc(t(`node.${nt.id}`))}</span></button>`).join('')}</div>
      </details>` : ''}

      <details class="cm-sec cm-sec-lib" open>
        <summary>${ic('cards')}<span>${esc(t('map.sectionCards'))}</span><small class="muted">${lib.length}</small></summary>
        <div class="cm-filter">
          <label class="search">${ic('search')}<input class="input" id="cmQ" placeholder="${esc(t('common.search'))}" value="${esc(q)}"></label>
          <select class="input" id="cmDeck"><option value="">${esc(t('cards.allDecks'))}</option>
            ${decks.map((d) => `<option value="${esc(d.id)}" ${d.id === deckF ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}</select>
        </div>
        <div class="cm-lib">${lib.length ? lib.map((c) => `<div class="cm-item${onMap.has(c.id) ? ' on' : ''}" draggable="${M ? 'true' : 'false'}" data-card="${esc(c.id)}" style="--dc:${deckColor(c)}">
            <b>${esc(c.front)}</b><small class="muted">${esc(c.back)}</small>${onMap.has(c.id) ? `<span class="cm-on">${ic('check')}</span>` : ''}</div>`).join('')
          : `<p class="muted small">${esc(S.cards.length ? t('map.noMatch') : t('map.noCards'))}</p>`}</div>
      </details>
    </aside>

    <div class="cm-stage">
      ${M ? `<div class="cm-tools">
        <div class="seg small">
          <button class="seg-b${toolMode === 'select' ? ' on' : ''}" data-cmode="select">${ic('layers')}<span>${esc(t('map.modeSelect'))}</span></button>
          <button class="seg-b${toolMode === 'draw' ? ' on' : ''}" data-cmode="draw">${ic('pen')}<span>${esc(t('map.modeDraw'))}</span></button>
        </div>
        <button class="btn primary sm" id="cmAdd">${ic('plus')}<span>${esc(t('map.addNode'))}</span></button>
        <span class="cm-count muted">${esc(t('map.count', { n: nodes.length, m: liveLinks().length }))}</span>
        <span class="grow"></span>
        <button class="icon-btn" id="cmOut" title="${esc(t('study.zoomOut'))}">${ic('zoomOut')}</button>
        <span class="cm-zoom" id="cmZoom">${Math.round(view.z * 100)}%</span>
        <button class="icon-btn" id="cmIn" title="${esc(t('study.zoomIn'))}">${ic('zoomIn')}</button>
        <button class="icon-btn" id="cmFit" title="${esc(t('map.fit'))}">${ic('fit')}</button>
        <button class="btn sm" id="cmStudy" ${cardNodes.length ? '' : 'disabled'}>${ic('play')}<span>${esc(t('map.study'))}</span></button>
      </div>
      <div class="cm-drawbar" id="cmDrawBar" ${toolMode === 'draw' ? '' : 'hidden'}>
        <div class="seg small">
          <button class="seg-b${drawTool === 'pen' ? ' on' : ''}" data-cdt="pen">${ic('pen')}<span>${esc(t('draw.pen'))}</span></button>
          <button class="seg-b${drawTool === 'brush' ? ' on' : ''}" data-cdt="brush">${ic('highlighter')}<span>${esc(t('draw.brush'))}</span></button>
          <button class="seg-b${drawTool === 'eraser' ? ' on' : ''}" data-cdt="eraser">${ic('eraser')}<span>${esc(t('draw.eraser'))}</span></button>
        </div>
        <i class="sep"></i>
        <div class="ink-dots">${DRAW_INKS.map((c) => `<button class="ink-dot${drawColor === c ? ' on' : ''}" data-cdc="${c}" style="background:${c}"></button>`).join('')}</div>
        <i class="sep"></i>
        <div class="ink-sizes">${[2, 4, 8].map((w) => `<button class="ink-sz${drawSize === w ? ' on' : ''}" data-cdw="${w}"><i style="width:${w + 4}px;height:${w + 4}px"></i></button>`).join('')}</div>
        <span class="grow"></span>
        <button class="icon-btn sm" id="cmDUndo" title="${esc(t('common.undo'))}">${ic('undo')}</button>
        <button class="btn ghost sm danger" id="cmDClear">${ic('trash')}<span>${esc(t('plan.clear'))}</span></button>
      </div>
      <div class="cm-canvas${toolMode === 'draw' ? ' draw-on' : ''}" id="cmCanvas" tabindex="0">
        <div class="cm-world" id="cmWorld">
          <svg class="cm-links" id="cmLinks"></svg>
          <svg class="cm-sketches" id="cmSketches"></svg>
          <div class="cm-nodes" id="cmNodes"></div>
          <div class="cm-labels" id="cmLabels"></div>
        </div>
        ${nodes.length || (M.strokes && M.strokes.length) ? '' : `<div class="cm-empty">${ic('layers')}<b>${esc(t('map.emptyTitle'))}</b><span>${esc(t('map.emptyText'))}</span></div>`}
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

export function renderTypedNodeBody(type, data, isFlipped) {
  if (type === 'card') {
    return `<div class="cm-n-text">${esc(isFlipped ? data.back || '…' : data.front || '')}</div>`;
  }
  if (type === 'checklist') {
    const items = Array.isArray(data.items) ? data.items : [];
    const done = items.filter((x) => x.done).length;
    return `${data.title ? `<div class="cm-n-title">${esc(data.title)}</div>` : ''}
      <div class="cm-n-checks">${items.map((it, idx) => `<button class="cm-chk${it.done ? ' done' : ''}" data-chk="${idx}">
        <i>${it.done ? ic('check') : ''}</i><span>${esc(it.text)}</span></button>`).join('')}</div>
      ${items.length ? `<div class="cm-n-prog"><i style="width:${Math.round((done / items.length) * 100)}%"></i></div>` : ''}`;
  }
  if (type === 'formula') {
    return `${data.title ? `<div class="cm-n-title">${esc(data.title)}</div>` : ''}
      <pre class="cm-n-code">${esc(data.body || '')}</pre>
      ${data.note ? `<div class="cm-n-sub">${esc(data.note)}</div>` : ''}`;
  }
  if (type === 'link') {
    const url = data.url || '';
    return `${data.title ? `<div class="cm-n-title">${esc(data.title)}</div>` : ''}
      ${data.body ? `<div class="cm-n-body">${esc(data.body)}</div>` : ''}
      ${url ? `<a class="cm-n-link" href="${esc(/^https?:\/\//i.test(url) ? url : `https://${url}`)}" target="_blank" rel="noopener">${ic('external')}<span>${esc(url)}</span></a>` : ''}`;
  }
  return `${data.title ? `<div class="cm-n-title">${esc(data.title)}</div>` : ''}
    ${data.body ? `<div class="cm-n-body">${esc(data.body)}</div>` : ''}`;
}

function nodeHtml(n) {
  const type = nodeTypeOf(n);
  const nt = NODE_TYPES.find((x) => x.id === type) || NODE_TYPES[0];
  const isSel = sel && sel.kind === 'node' && sel.id === n.id;
  const col = nodeColorOf(n);
  const pad = n.pad || 'glass';
  const ts = n.ts || 'md';
  const ta = n.ta || 'start';
  let headerLeft = t(`node.${type}`);
  let headerRight = '';
  let bodyHtml = '';

  if (type === 'card') {
    const c = card(n.cardId);
    const d = byId(store.S.decks, c.deckId);
    headerLeft = d ? d.name : t('node.card');
    headerRight = n.flipped ? t('cards.back') : t('cards.front');
    bodyHtml = renderTypedNodeBody('card', c, n.flipped);
  } else {
    headerRight = type === 'checklist' && Array.isArray(n.items)
      ? `${n.items.filter((x) => x.done).length}/${n.items.length}`
      : t(`node.${type}`);
    bodyHtml = renderTypedNodeBody(type, n, false);
  }

  return `<div class="cm-node t-${type} pad-${pad} ts-${ts} ta-${ta}${n.flipped ? ' flipped' : ''}${isSel ? ' sel' : ''}${fresh === n.id ? ' fresh' : ''}" data-node="${esc(n.id)}"
      style="left:${n.x}px;top:${n.y}px;--dc:${col}">
    <div class="cm-n-top"><span class="cm-n-ic">${ic(nt.icon)}</span><span>${esc(headerLeft)}</span>${headerRight ? `<em>${esc(headerRight)}</em>` : ''}</div>
    ${bodyHtml}
    <div class="cm-n-acts">
      <button class="icon-btn sm" data-a="color" title="${esc(t('common.color'))}">${ic('palette')}</button>
      ${type === 'card' ? `<button class="icon-btn sm" data-a="flip" title="${esc(t('map.flip'))}">${ic('flip')}</button>` : ''}
      <button class="icon-btn sm" data-a="edit" title="${esc(t('common.edit'))}">${ic('edit')}</button>
      <button class="icon-btn sm" data-a="dup" title="${esc(t('plan.duplicate'))}">${ic('copy')}</button>
      <button class="icon-btn sm danger" data-a="remove" title="${esc(t('map.remove'))}">${ic('close')}</button>
    </div>
    <span class="cm-port" data-port title="${esc(t('map.connect'))}"></span>
  </div>`;
}

function strokePath(pts) {
  if (!pts || !pts.length) return '';
  if (pts.length === 1) return `M${pts[0][0]} ${pts[0][1]} l0.1 0`;
  let d = `M${pts[0][0]} ${pts[0][1]}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i][0] + pts[i + 1][0]) / 2;
    const my = (pts[i][1] + pts[i + 1][1]) / 2;
    d += ` Q${pts[i][0]} ${pts[i][1]} ${mx} ${my}`;
  }
  const last = pts[pts.length - 1];
  return `${d} L${last[0]} ${last[1]}`;
}

function drawSketches(tempStroke) {
  const svg = host && host.querySelector('#cmSketches');
  if (!svg || !M) return;
  const list = (M.strokes || []).concat(tempStroke ? [tempStroke] : []);
  svg.innerHTML = list.map((s) => {
    const brush = s.tool === 'brush';
    const w = brush ? (s.w || 4) * 3.6 : (s.w || 3);
    const op = brush ? 0.34 : 0.92;
    return `<path class="cm-sk" d="${strokePath(s.pts)}" stroke="${esc(s.color || '#a78bfa')}" stroke-width="${w}" stroke-opacity="${op}"/>`;
  }).join('');
}

function drawWorld() {
  host.querySelector('#cmNodes').innerHTML = liveNodes().map(nodeHtml).join('');
  fresh = null;
  applyView();
  drawLinks();
  drawSketches();
}

function centerOf(id) {
  const n = byId(M.nodes, id);
  const elx = host.querySelector(`.cm-node[data-node="${CSS.escape(id)}"]`);
  const w = elx ? elx.offsetWidth : 244;
  const h = elx ? elx.offsetHeight : 96;
  return { x: n.x + w / 2, y: n.y + h / 2 };
}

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
    const aNode = byId(M.nodes, l.a);
    const a = centerOf(l.a);
    const b = centerOf(l.b);
    const c = curve(a, b);
    const isSel = sel && sel.kind === 'link' && sel.id === l.id;
    const color = aNode ? nodeColorOf(aNode) : 'var(--accent)';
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
    x1 = Math.max(x1, n.x + (e ? e.offsetWidth : 244)); y1 = Math.max(y1, n.y + (e ? e.offsetHeight : 96));
  }
  const pad = 60;
  const z = clamp(Math.min((c.clientWidth - pad * 2) / (x1 - x0), (c.clientHeight - pad * 2) / (y1 - y0)), ZMIN, 1.4);
  view = { z, x: (c.clientWidth - (x1 - x0) * z) / 2 - x0 * z, y: (c.clientHeight - (y1 - y0) * z) / 2 - y0 * z };
  applyView();
  saveView();
}

function freeSpot() {
  const c = host.querySelector('#cmCanvas');
  const mid = toWorld(c.getBoundingClientRect().left + c.clientWidth / 2, c.getBoundingClientRect().top + c.clientHeight / 2);
  const p = { x: mid.x - 122, y: mid.y - 48 };
  for (let i = 0; i < 40; i++) {
    if (!M.nodes.some((n) => Math.abs(n.x - p.x) < 220 && Math.abs(n.y - p.y) < 110)) break;
    p.x += 40 * ((i % 4) + 1) * (i % 2 ? -1 : 1);
    p.y += 30 * (i % 3 === 0 ? 1 : -0.5);
  }
  return p;
}

/* ---------------- editing ---------------- */

function addCardNode(cardId, pos, extra = {}) {
  if (!M) return;
  const existing = M.nodes.find((n) => nodeTypeOf(n) === 'card' && n.cardId === cardId);
  if (existing) { sel = { kind: 'node', id: existing.id }; focusNode(existing); drawWorld(); return; }
  const p = pos || freeSpot();
  const n = { id: uid('n'), type: 'card', cardId, color: '', pad: 'glass', ts: 'md', ta: 'start', ...extra, x: Math.round(p.x), y: Math.round(p.y), flipped: false };
  M.nodes.push(n);
  fresh = n.id;
  sel = { kind: 'node', id: n.id };
  save();
  rebuild();
}

function addTypedNode(data, pos) {
  if (!M) return;
  const p = pos || freeSpot();
  const n = { id: uid('n'), pad: 'glass', ts: 'md', ta: 'start', ...data, x: Math.round(p.x), y: Math.round(p.y) };
  M.nodes.push(n);
  fresh = n.id;
  sel = { kind: 'node', id: n.id };
  save();
  rebuild();
}

function focusNode(n) {
  const c = host.querySelector('#cmCanvas');
  view.x = c.clientWidth / 2 - (n.x + 122) * view.z;
  view.y = c.clientHeight / 2 - (n.y + 48) * view.z;
  applyView();
  saveView();
}

function removeNode(id) {
  M.nodes = M.nodes.filter((n) => n.id !== id);
  M.links = M.links.filter((l) => l.a !== id && l.b !== id);
  sel = null;
  hidePop();
  save();
  rebuild();
}

function duplicateNode(id) {
  const n = byId(M.nodes, id);
  if (!n) return;
  const type = nodeTypeOf(n);
  if (type === 'card') {
    const c = card(n.cardId);
    if (!c) return;
    const newCid = uid('c');
    api.upsert('cards', { ...c, id: newCid, created: Date.now() }).then(() => {
      addCardNode(newCid, { x: n.x + 36, y: n.y + 36 }, { color: n.color || '', pad: n.pad || 'glass', ts: n.ts || 'md', ta: n.ta || 'start' });
    });
  } else {
    addTypedNode({ ...clone(n), id: undefined }, { x: n.x + 36, y: n.y + 36 });
  }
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

function colorPop(n) {
  const pop = host.querySelector('#cmPop');
  const elx = host.querySelector(`.cm-node[data-node="${CSS.escape(n.id)}"]`);
  const w = elx ? elx.offsetWidth : 244;
  pop.style.left = `${view.x + (n.x + w / 2) * view.z}px`;
  pop.style.top = `${Math.max(8, view.y + n.y * view.z - 84)}px`;
  pop.hidden = false;
  pop.innerHTML = `<div class="cm-style-pop">
    <div class="cm-cpick">${NODE_COLORS.map((c) => `<button class="cdot${n.color === c.id ? ' on' : ''}" data-nc="${c.id}" style="background:${c.hex}"></button>`).join('')}</div>
    <div class="cm-pad-row">
      ${PAD_STYLES.map((ps) => `<button class="chip sm${(n.pad || 'glass') === ps ? ' on' : ''}" data-np="${ps}">${esc(t(`node.pad.${ps}`))}</button>`).join('')}
      <i class="sep"></i>
      ${['sm', 'md', 'lg'].map((sz) => `<button class="chip sm${(n.ts || 'md') === sz ? ' on' : ''}" data-nts="${sz}">${sz.toUpperCase()}</button>`).join('')}
    </div>
  </div>`;
  pop.querySelectorAll('[data-nc]').forEach((b) => b.addEventListener('mousedown', (e) => {
    e.preventDefault(); n.color = b.dataset.nc; save(); drawWorld(); colorPop(n);
  }));
  pop.querySelectorAll('[data-np]').forEach((b) => b.addEventListener('mousedown', (e) => {
    e.preventDefault(); n.pad = b.dataset.np; save(); drawWorld(); colorPop(n);
  }));
  pop.querySelectorAll('[data-nts]').forEach((b) => b.addEventListener('mousedown', (e) => {
    e.preventDefault(); n.ts = b.dataset.nts; save(); drawWorld(); colorPop(n);
  }));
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

function nodeDialog(editNode, pos, initialType = 'card') {
  const S = store.S;
  const decks = S.decks.slice().sort((a, b) => (b.created || 0) - (a.created || 0));
  const isEdit = !!editNode;
  let curType = isEdit ? nodeTypeOf(editNode) : initialType;
  const ntDef = (id) => NODE_TYPES.find((x) => x.id === id) || NODE_TYPES[0];
  let curColor = isEdit ? (editNode.color || '') : ntDef(curType).defaultColor;
  let curPad = isEdit ? (editNode.pad || 'glass') : 'glass';
  let curTs = isEdit ? (editNode.ts || 'md') : 'md';
  let curTa = isEdit ? (editNode.ta || 'start') : 'start';
  const existingCard = isEdit && curType === 'card' ? card(editNode.cardId) : null;

  const body = document.createElement('div');
  body.className = 'node-dlg';

  function buildFields() {
    const f = body.querySelector('#ndFields');
    if (curType === 'card') {
      f.innerHTML = `
        ${isEdit ? '' : `<label class="field"><span>${esc(t('cards.deck'))}</span><select class="input" id="mdDeck">
          ${decks.map((d) => `<option value="${esc(d.id)}" ${d.id === deckF ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}
          <option value="__new" ${decks.length ? '' : 'selected'}>${esc(t('cards.newDeckNamed', { name: M.name }))}</option></select></label>`}
        <label class="field"><span>${esc(t('cards.front'))}</span><textarea class="input" id="mdF" rows="2" placeholder="${esc(t('cards.frontPh'))}"></textarea></label>
        <label class="field"><span>${esc(t('cards.back'))}</span><textarea class="input" id="mdB" rows="3" placeholder="${esc(t('cards.backPh'))}"></textarea></label>`;
      f.querySelector('#mdF').value = existingCard ? existingCard.front : '';
      f.querySelector('#mdB').value = existingCard ? existingCard.back : '';
    } else if (curType === 'checklist') {
      const lines = isEdit && Array.isArray(editNode.items) ? editNode.items.map((x) => x.text).join('\n') : '';
      f.innerHTML = `
        <label class="field"><span>${esc(t('node.title'))}</span><input class="input" id="ndTitle" maxlength="80" placeholder="${esc(t('node.checklistPh'))}"></label>
        <label class="field"><span>${esc(t('node.itemsHint'))}</span><textarea class="input" id="ndItems" rows="5" placeholder="${esc(t('node.itemsPh'))}"></textarea></label>`;
      f.querySelector('#ndTitle').value = isEdit ? (editNode.title || '') : '';
      f.querySelector('#ndItems').value = lines;
    } else if (curType === 'formula') {
      f.innerHTML = `
        <label class="field"><span>${esc(t('node.title'))}</span><input class="input" id="ndTitle" maxlength="80" placeholder="${esc(t('node.formulaTitlePh'))}"></label>
        <label class="field"><span>${esc(t('node.formula'))}</span><textarea class="input mono" id="ndBody" rows="3" placeholder="E = mc²"></textarea></label>
        <label class="field"><span>${esc(t('node.explain'))}</span><textarea class="input" id="ndNote" rows="2" placeholder="${esc(t('node.explainPh'))}"></textarea></label>`;
      f.querySelector('#ndTitle').value = isEdit ? (editNode.title || '') : '';
      f.querySelector('#ndBody').value = isEdit ? (editNode.body || '') : '';
      f.querySelector('#ndNote').value = isEdit ? (editNode.note || '') : '';
    } else if (curType === 'link') {
      f.innerHTML = `
        <label class="field"><span>${esc(t('node.title'))}</span><input class="input" id="ndTitle" maxlength="80" placeholder="${esc(t('node.linkTitlePh'))}"></label>
        <label class="field"><span>${esc(t('node.url'))}</span><input class="input mono" id="ndUrl" maxlength="500" placeholder="https://..."></label>
        <label class="field"><span>${esc(t('node.noteBody'))}</span><textarea class="input" id="ndBody" rows="2" placeholder="${esc(t('node.bodyPh'))}"></textarea></label>`;
      f.querySelector('#ndTitle').value = isEdit ? (editNode.title || '') : '';
      f.querySelector('#ndUrl').value = isEdit ? (editNode.url || '') : '';
      f.querySelector('#ndBody').value = isEdit ? (editNode.body || '') : '';
    } else {
      f.innerHTML = `
        <label class="field"><span>${esc(t('node.title'))}</span><input class="input" id="ndTitle" maxlength="80" placeholder="${esc(t(`node.${curType}TitlePh`))}"></label>
        <label class="field"><span>${esc(t('node.noteBody'))}</span><textarea class="input" id="ndBody" rows="4" placeholder="${esc(t('node.bodyPh'))}"></textarea></label>`;
      f.querySelector('#ndTitle').value = isEdit ? (editNode.title || '') : '';
      f.querySelector('#ndBody').value = isEdit ? (editNode.body || '') : '';
    }
  }

  body.innerHTML = `
    ${isEdit && curType === 'card' ? '' : `<div class="field"><span>${esc(t('node.type'))}</span>
      <div class="nd-types">${NODE_TYPES.filter((x) => (!isEdit || x.id !== 'card')).map((nt) => `<button type="button" class="nd-type${nt.id === curType ? ' on' : ''}" data-nt="${nt.id}" style="--nc:${resolveNodeColor(nt.defaultColor)}">${ic(nt.icon)}<span>${esc(t(`node.${nt.id}`))}</span></button>`).join('')}</div></div>`}
    <div class="nd-style-grid">
      <div class="field"><span>${esc(t('common.color'))}</span>
        <div class="color-dots">${NODE_COLORS.map((c) => `<button type="button" class="cdot${curColor === c.id ? ' on' : ''}" data-nc="${c.id}" style="background:${c.hex}"></button>`).join('')}</div></div>
      <div class="field"><span>${esc(t('node.padStyle'))}</span>
        <div class="seg small">${PAD_STYLES.map((ps) => `<button type="button" class="seg-b${curPad === ps ? ' on' : ''}" data-np="${ps}">${esc(t(`node.pad.${ps}`))}</button>`).join('')}</div></div>
      <div class="field"><span>${esc(t('node.textSize'))} &amp; ${esc(t('node.align'))}</span>
        <div class="row-btns">
          <div class="seg small">${['sm', 'md', 'lg'].map((sz) => `<button type="button" class="seg-b${curTs === sz ? ' on' : ''}" data-nts="${sz}">${sz.toUpperCase()}</button>`).join('')}</div>
          <div class="seg small">${[['start', '≡'], ['center', '═']].map(([a, sym]) => `<button type="button" class="seg-b${curTa === a ? ' on' : ''}" data-nta="${a}">${sym}</button>`).join('')}</div>
        </div></div>
    </div>
    <div id="ndFields"></div>`;

  buildFields();

  body.querySelectorAll('[data-nt]').forEach((b) => b.addEventListener('click', () => {
    curType = b.dataset.nt;
    if (!isEdit) {
      curColor = ntDef(curType).defaultColor;
      body.querySelectorAll('[data-nc]').forEach((x) => x.classList.toggle('on', x.dataset.nc === curColor));
    }
    body.querySelectorAll('[data-nt]').forEach((x) => x.classList.toggle('on', x === b));
    buildFields();
    const first = body.querySelector('#ndFields input, #ndFields textarea');
    if (first) first.focus();
  }));
  body.querySelectorAll('[data-nc]').forEach((b) => b.addEventListener('click', () => {
    curColor = b.dataset.nc;
    body.querySelectorAll('[data-nc]').forEach((x) => x.classList.toggle('on', x === b));
  }));
  body.querySelectorAll('[data-np]').forEach((b) => b.addEventListener('click', () => {
    curPad = b.dataset.np;
    body.querySelectorAll('[data-np]').forEach((x) => x.classList.toggle('on', x === b));
  }));
  body.querySelectorAll('[data-nts]').forEach((b) => b.addEventListener('click', () => {
    curTs = b.dataset.nts;
    body.querySelectorAll('[data-nts]').forEach((x) => x.classList.toggle('on', x === b));
  }));
  body.querySelectorAll('[data-nta]').forEach((b) => b.addEventListener('click', () => {
    curTa = b.dataset.nta;
    body.querySelectorAll('[data-nta]').forEach((x) => x.classList.toggle('on', x === b));
  }));

  modal({
    title: isEdit ? t('map.editNode') : t('map.addNode'),
    icon: ntDef(curType).icon,
    wide: true,
    body,
    onOpen: () => setTimeout(() => { const first = body.querySelector('#ndFields input, #ndFields textarea'); if (first) first.focus(); }, 50),
    actions: [
      { label: t('common.cancel'), kind: 'ghost' },
      {
        label: t('common.save'), kind: 'primary', submit: true,
        onClick: async () => {
          const stylePatch = { color: curColor, pad: curPad, ts: curTs, ta: curTa };
          if (curType === 'card') {
            const front = body.querySelector('#mdF').value.trim();
            const back = body.querySelector('#mdB').value.trim();
            if (!front) { body.querySelector('#mdF').focus(); return false; }
            if (isEdit && existingCard) {
              await api.upsert('cards', { ...existingCard, front, back });
              Object.assign(editNode, stylePatch);
              save();
              drawWorld();
              return true;
            }
            let deckId = body.querySelector('#mdDeck').value;
            if (deckId === '__new') {
              deckId = uid('k');
              await api.upsert('decks', { id: deckId, name: M.name, color: S.decks.length % 8, created: Date.now() });
            }
            const id = uid('c');
            await api.upsert('cards', { id, deckId, front, back, box: 0, due: 0, right: 0, wrong: 0, created: Date.now() });
            addCardNode(id, pos, stylePatch);
            return true;
          }

          let patch;
          if (curType === 'checklist') {
            const title = body.querySelector('#ndTitle').value.trim();
            const rawLines = body.querySelector('#ndItems').value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
            if (!title && !rawLines.length) { body.querySelector('#ndItems').focus(); return false; }
            const oldMap = new Map((isEdit && Array.isArray(editNode.items) ? editNode.items : []).map((x) => [x.text, !!x.done]));
            patch = { type: 'checklist', title, items: rawLines.map((text) => ({ text, done: oldMap.get(text) || false })), ...stylePatch, color: curColor || 'emerald' };
          } else if (curType === 'formula') {
            const title = body.querySelector('#ndTitle').value.trim();
            const btxt = body.querySelector('#ndBody').value.trim();
            const note = body.querySelector('#ndNote').value.trim();
            if (!btxt && !title) { body.querySelector('#ndBody').focus(); return false; }
            patch = { type: 'formula', title, body: btxt, note, ...stylePatch, color: curColor || 'cyan' };
          } else if (curType === 'link') {
            const title = body.querySelector('#ndTitle').value.trim();
            const url = body.querySelector('#ndUrl').value.trim();
            const btxt = body.querySelector('#ndBody').value.trim();
            if (!title && !url) { body.querySelector('#ndUrl').focus(); return false; }
            patch = { type: 'link', title, url, body: btxt, ...stylePatch, color: curColor || 'blue' };
          } else {
            const title = body.querySelector('#ndTitle').value.trim();
            const btxt = body.querySelector('#ndBody').value.trim();
            if (!title && !btxt) { body.querySelector('#ndTitle').focus(); return false; }
            patch = { type: curType, title, body: btxt, ...stylePatch, color: curColor || ntDef(curType).defaultColor || 'violet' };
          }

          if (isEdit) {
            Object.assign(editNode, patch);
            save();
            drawWorld();
          } else {
            addTypedNode(patch, pos);
          }
          return true;
        },
      },
    ],
  });
}

async function newMap() {
  const name = await prompt(t('map.new'), '', { placeholder: t('map.namePh') });
  if (!name) return;
  const id = uid('m');
  await api.upsert('maps', { id, name, nodes: [], links: [], strokes: [], view: { x: 80, y: 60, z: 1 }, created: Date.now(), updated: Date.now() });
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

  host.querySelectorAll('[data-addtype]').forEach((b) => b.addEventListener('click', () => {
    if (M) { toolMode = 'select'; nodeDialog(null, null, b.dataset.addtype); }
  }));
  host.querySelectorAll('.cm-item').forEach((it) => {
    it.addEventListener('click', () => { if (M) addCardNode(it.dataset.card); else toast(t('map.makeFirst'), 'info'); });
    it.addEventListener('dragstart', (e) => { e.dataTransfer.setData('application/x-planorwise-card', it.dataset.card); e.dataTransfer.effectAllowed = 'copy'; });
  });

  if (!M) return;
  host.querySelectorAll('[data-cmode]').forEach((b) => b.addEventListener('click', () => {
    toolMode = b.dataset.cmode;
    host.querySelectorAll('[data-cmode]').forEach((x) => x.classList.toggle('on', x === b));
    $('#cmDrawBar').hidden = toolMode !== 'draw';
    $('#cmCanvas').classList.toggle('draw-on', toolMode === 'draw');
  }));
  host.querySelectorAll('[data-cdt]').forEach((b) => b.addEventListener('click', () => {
    drawTool = b.dataset.cdt;
    host.querySelectorAll('[data-cdt]').forEach((x) => x.classList.toggle('on', x === b));
  }));
  host.querySelectorAll('[data-cdc]').forEach((b) => b.addEventListener('click', () => {
    drawColor = b.dataset.cdc;
    if (drawTool === 'eraser') {
      drawTool = 'pen';
      host.querySelectorAll('[data-cdt]').forEach((x) => x.classList.toggle('on', x.dataset.cdt === 'pen'));
    }
    host.querySelectorAll('[data-cdc]').forEach((x) => x.classList.toggle('on', x === b));
  }));
  host.querySelectorAll('[data-cdw]').forEach((b) => b.addEventListener('click', () => {
    drawSize = Number(b.dataset.cdw);
    host.querySelectorAll('[data-cdw]').forEach((x) => x.classList.toggle('on', x === b));
  }));
  $('#cmDUndo').addEventListener('click', () => {
    if (M.strokes && M.strokes.length) { M.strokes.pop(); save(); drawSketches(); }
  });
  $('#cmDClear').addEventListener('click', async () => {
    if (M.strokes && M.strokes.length && await confirmBox(t('draw.clearConfirm'), t('plan.clear'))) {
      M.strokes = []; save(); drawSketches();
    }
  });

  $('#cmAdd').addEventListener('click', () => nodeDialog(null, null, 'note'));
  $('#cmIn').addEventListener('click', () => zoomAt(view.z * 1.2));
  $('#cmOut').addEventListener('click', () => zoomAt(view.z / 1.2));
  $('#cmFit').addEventListener('click', fit);
  $('#cmStudy').addEventListener('click', () => {
    const ids = liveNodes().filter((n) => nodeTypeOf(n) === 'card').map((n) => n.cardId);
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
    addCardNode(id, { x: p.x - 122, y: p.y - 30 });
  });
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    if (e.ctrlKey || Math.abs(e.deltaY) >= Math.abs(e.deltaX)) zoomAt(view.z * Math.exp(-e.deltaY * 0.0015), e.clientX, e.clientY);
    else { view.x -= e.deltaX; applyView(); saveView(); }
  }, { passive: false });
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('dblclick', (e) => {
    if (toolMode === 'draw') return;
    const under = document.elementFromPoint(e.clientX, e.clientY) || e.target;
    const nd = under.closest('.cm-node');
    if (nd) {
      if (under.closest('button, a')) return;
      const n = byId(M.nodes, nd.dataset.node);
      if (!n) return;
      if (nodeTypeOf(n) === 'card') flipNode(n.id);
      else nodeDialog(n);
      return;
    }
    if (under.closest('.cm-label, .cm-pop, .cm-hit, .cm-port')) return;
    const p = toWorld(e.clientX, e.clientY);
    nodeDialog(null, { x: p.x - 122, y: p.y - 30 }, 'note');
  });
  canvas.addEventListener('click', (e) => {
    if (toolMode === 'draw') return;
    const chk = e.target.closest('.cm-node [data-chk]');
    if (chk) {
      const id = chk.closest('.cm-node').dataset.node;
      const n = byId(M.nodes, id);
      const idx = Number(chk.dataset.chk);
      if (n && Array.isArray(n.items) && n.items[idx]) {
        n.items[idx].done = !n.items[idx].done;
        save();
        drawWorld();
      }
      return;
    }
    const b = e.target.closest('.cm-node [data-a]');
    if (b) {
      const id = b.closest('.cm-node').dataset.node;
      const n = byId(M.nodes, id);
      if (!n) return;
      if (b.dataset.a === 'flip') flipNode(id);
      else if (b.dataset.a === 'color') colorPop(n);
      else if (b.dataset.a === 'edit') nodeDialog(n);
      else if (b.dataset.a === 'dup') duplicateNode(id);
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
    } else if (e.key === ' ' && sel.kind === 'node') {
      const n = byId(M.nodes, sel.id);
      if (n && nodeTypeOf(n) === 'card') { e.preventDefault(); flipNode(sel.id); }
    }
  });
}

function flipNode(id) {
  const n = byId(M.nodes, id);
  if (!n || nodeTypeOf(n) !== 'card') return;
  n.flipped = !n.flipped;
  const e = host.querySelector(`.cm-node[data-node="${CSS.escape(id)}"]`);
  if (e) {
    e.classList.add('flipping');
    setTimeout(() => {
      e.outerHTML = nodeHtml(n);
      const ne = host.querySelector(`.cm-node[data-node="${CSS.escape(id)}"]`);
      if (ne) ne.classList.add('flip-in');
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

function eraseSketchAt(wx, wy) {
  if (!M.strokes || !M.strokes.length) return;
  const r2 = (18 / view.z) ** 2;
  const kept = M.strokes.filter((s) => !(s.pts || []).some(([x, y]) => (x - wx) ** 2 + (y - wy) ** 2 <= r2));
  if (kept.length !== M.strokes.length) { M.strokes = kept; drawSketches(); return true; }
  return false;
}

function onDown(e) {
  if (e.button !== 0 || e.target.closest('button, a, .cm-pop, input')) return;
  const canvas = host.querySelector('#cmCanvas');
  hidePop();
  if (toolMode === 'draw') {
    const p = toWorld(e.clientX, e.clientY);
    if (drawTool === 'eraser') {
      act = { type: 'erase', dirty: !!eraseSketchAt(p.x, p.y) };
    } else {
      act = { type: 'sketch', stroke: { id: uid('sk'), tool: drawTool, color: drawColor, w: drawSize, pts: [[Math.round(p.x), Math.round(p.y)]] } };
      drawSketches(act.stroke);
    }
  } else {
    const port = e.target.closest('[data-port]');
    const nodeEl = e.target.closest('.cm-node');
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
  }
  canvas.focus({ preventScroll: true });
  try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* gone */ }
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
  if (act.type === 'sketch') {
    const p = toWorld(e.clientX, e.clientY);
    const pts = act.stroke.pts;
    const last = pts[pts.length - 1];
    if (Math.hypot(p.x - last[0], p.y - last[1]) > 3) {
      pts.push([Math.round(p.x), Math.round(p.y)]);
      drawSketches(act.stroke);
    }
  } else if (act.type === 'erase') {
    const p = toWorld(e.clientX, e.clientY);
    if (eraseSketchAt(p.x, p.y)) act.dirty = true;
  } else if (act.type === 'pan') {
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
  if (a.type === 'sketch') {
    M.strokes = M.strokes || [];
    M.strokes.push(a.stroke);
    drawSketches();
    save();
  } else if (a.type === 'erase') {
    if (a.dirty) save();
  } else if (a.type === 'pan') {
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

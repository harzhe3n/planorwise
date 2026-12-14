// Study: open PDF / Word / PowerPoint, read, highlight, take notes, make
// flashcards from highlights, and keep a notebook. PDFs (and Office files
// converted to PDF) are drawn with pdf.js; others show a simplified view.
import { t, ic, esc, FT, store, modal, prompt, confirmBox, toast, emptyState, uid, debounce, clamp, isEditing, ring } from '../core.js';
import { noteEditor } from './notes.js';

const PDF_BASE = new URL('../../../node_modules/pdfjs-dist/', import.meta.url).href;
const COLORS = ['yellow', 'amber', 'coral', 'pink', 'purple', 'blue', 'cyan', 'green', 'lime', 'gray'];
const INK_COLORS = ['#ef4444', '#f97316', '#facc15', '#22c55e', '#06b6d4', '#3b82f6', '#8b5cf6', '#ec4899', '#111827', '#ffffff'];
const TYPE_ICON = { pdf: 'pdf', word: 'word', ppt: 'ppt', text: 'text' };

let el = null;
let tab = 'docs'; // docs | notebook
let nbOpen = null; // notebook note id being edited
let R = null; // the open reader
let pdfjs = null;

async function pdfLib() {
  if (!pdfjs) {
    pdfjs = await import(`${PDF_BASE}build/pdf.min.mjs`);
    pdfjs.GlobalWorkerOptions.workerSrc = `${PDF_BASE}build/pdf.worker.min.mjs`;
  }
  return pdfjs;
}

function fmtAgo(ts) {
  if (!ts) return t('study.never');
  const d = Date.now() - ts;
  if (d < FT.HOUR) return t('ago.min', { n: Math.max(1, Math.round(d / FT.MIN)) });
  if (d < FT.DAY) return t('ago.hour', { n: Math.round(d / FT.HOUR) });
  return t('ago.day', { n: Math.round(d / FT.DAY) });
}

/* ================================================================== */
/* Library                                                             */
/* ================================================================== */
/* Library: subjects → lectures                                        */
/* ================================================================== */

let subjOpen = null; // subject id, '__other' (documents without a subject) or null
const OTHER = '__other';

// How far one lecture is: 1 when marked finished, otherwise by the page reached.
export function lectureProgress(d) {
  if (d.done) return 1;
  if (!d.pages || d.pages < 2) return 0;
  return Math.min(0.9, Math.max(0, ((d.page || 1) - 1) / (d.pages - 1)));
}

export function subjectStats(id) {
  const docs = lecturesOf(id);
  const done = docs.filter((d) => d.done).length;
  const pct = docs.length ? docs.reduce((a, d) => a + lectureProgress(d), 0) / docs.length : 0;
  const studyMs = docs.reduce((a, d) => a + (d.studyMs || 0), 0);
  const next = docs.find((d) => !d.done && d.status === 'ready') || null;
  const last = docs.reduce((a, d) => Math.max(a, d.opened || 0), 0);
  return { docs, total: docs.length, done, pct, studyMs, next, last };
}

function lecturesOf(id) {
  const ids = new Set(store.S.subjects.map((s) => s.id));
  return store.S.docs
    .filter((d) => (id === OTHER ? !d.subjectId || !ids.has(d.subjectId) : d.subjectId === id))
    .sort((a, b) => (a.order || a.added || 0) - (b.order || b.added || 0));
}

function renderLibrary() {
  const S = store.S;
  const notes = S.notebook.slice().sort((a, b) => (b.updated || b.created || 0) - (a.updated || a.created || 0));
  if (subjOpen && subjOpen !== OTHER && !S.subjects.some((s) => s.id === subjOpen)) subjOpen = null;
  const inSubject = tab === 'docs' && subjOpen;
  let btns = '';
  if (tab === 'notebook') btns = `<button class="btn primary" id="newNote">${ic('plus')}<span>${esc(t('nb.new'))}</span></button>`;
  else if (inSubject) btns = `<button class="btn primary" id="openDoc">${ic('upload')}<span>${esc(t('subj.upload'))}</span></button>`;
  else btns = `<button class="btn ghost" id="openDoc">${ic('upload')}<span>${esc(t('study.openDoc'))}</span></button>
    <button class="btn primary" id="newSubj">${ic('plus')}<span>${esc(t('subj.new'))}</span></button>`;
  el.innerHTML = `
    <header class="page-head"><div><h1>${esc(t('nav.study'))}</h1><p class="muted">${esc(t('subj.sub'))}</p></div>
      <div class="head-btns">${btns}</div></header>
    <div class="seg tabs">
      <button class="seg-b${tab === 'docs' ? ' on' : ''}" data-tab="docs">${ic('layers')}${esc(t('subj.title'))}<span class="count">${S.subjects.length}</span></button>
      <button class="seg-b${tab === 'notebook' ? ' on' : ''}" data-tab="notebook">${ic('notebook')}${esc(t('nb.title'))}<span class="count">${notes.length}</span></button>
    </div>
    <div class="lib-body">${tab === 'notebook' ? notebookList(notes) : inSubject ? subjectPage(subjOpen) : subjectGrid()}</div>`;

  el.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => { tab = b.dataset.tab; nbOpen = null; subjOpen = null; render(); }));
  const od = el.querySelector('#openDoc');
  if (od) od.addEventListener('click', pickDocs);
  const ns = el.querySelector('#newSubj');
  if (ns) ns.addEventListener('click', () => editSubject(null));
  const nn = el.querySelector('#newNote');
  if (nn) nn.addEventListener('click', newNotebookNote);
  if (tab === 'notebook') bindNotebook();
  else if (inSubject) bindSubjectPage();
  else bindSubjectGrid();
}

function subjectGrid() {
  const S = store.S;
  const subjects = S.subjects.slice().sort((a, b) => (a.created || 0) - (b.created || 0));
  const other = lecturesOf(OTHER);
  if (!subjects.length && !other.length) {
    return emptyState('layers', t('subj.emptyTitle'), t('subj.emptyText'),
      `<button class="btn primary" id="newSubj2">${ic('plus')}<span>${esc(t('subj.new'))}</span></button>`);
  }
  const card = (id, name, color, i) => {
    const st = subjectStats(id);
    return `<button class="subj-card" data-subj="${esc(id)}" style="--sc:${color};--d:${i * 40}ms">
      <div class="subj-top"><span class="subj-ic">${ic(id === OTHER ? 'folder' : 'book')}</span>
        <div class="subj-name"><b>${esc(name)}</b><small class="muted">${esc(t('subj.lectures', { n: st.total }))}</small></div>
        <span class="subj-ring">${ring(st.pct, 64, 7, color)}<em>${FT.pct(st.pct)}</em></span></div>
      <div class="subj-bar"><i style="width:${(st.pct * 100).toFixed(1)}%"></i></div>
      <div class="subj-foot"><span>${ic(st.total ? 'check' : 'upload')}${esc(st.total ? t('subj.doneOf', { n: st.done, m: st.total }) : t('subj.noLectures'))}</span>
        ${st.studyMs ? `<span>${ic('clock')}${esc(FT.fmtDur(st.studyMs))}</span>` : ''}</div>
      ${st.next ? `<div class="subj-next">${ic('play')}<span>${esc(t('subj.next'))}</span><b>${esc(st.next.name)}</b></div>`
        : st.total && st.done === st.total ? `<div class="subj-next all">${ic('trophy')}<span>${esc(t('subj.allDone'))}</span></div>` : ''}
    </button>`;
  };
  return `<div class="subj-grid">${subjects.map((s, i) => card(s.id, s.name, `var(--s${(s.color || 0) % 8})`, i)).join('')}
    ${other.length ? card(OTHER, t('subj.other'), 'var(--muted)', subjects.length) : ''}
    <button class="subj-card add" id="newSubj3">${ic('plus')}<span>${esc(t('subj.new'))}</span></button></div>`;
}

function bindSubjectGrid() {
  el.querySelectorAll('[data-subj]').forEach((b) => b.addEventListener('click', () => { subjOpen = b.dataset.subj; render(); el.closest('#view').scrollTop = 0; }));
  for (const id of ['#newSubj2', '#newSubj3']) {
    const b = el.querySelector(id);
    if (b) b.addEventListener('click', () => editSubject(null));
  }
}

function subjectPage(id) {
  const subj = store.S.subjects.find((s) => s.id === id);
  const name = subj ? subj.name : t('subj.other');
  const color = subj ? `var(--s${(subj.color || 0) % 8})` : 'var(--muted)';
  const st = subjectStats(id);
  const hlCount = new Map();
  for (const h of store.S.highlights) hlCount.set(h.docId, (hlCount.get(h.docId) || 0) + 1);
  const drop = `<div class="drop" id="drop">${ic('upload')}<div><b>${esc(t('subj.dropTitle', { name }))}</b><small>${esc(t('study.dropText'))}</small></div></div>`;
  const rows = st.docs.map((d, i) => {
    const p = lectureProgress(d);
    let status = '';
    if (d.status === 'converting' || d.status === 'pending') status = `<span class="badge busy"><i class="spin"></i>${esc(t('study.converting'))}</span>`;
    else if (d.status === 'error') status = `<span class="badge bad">${ic('warn')}${esc(t(d.error === 'missing' ? 'study.missing' : 'study.failed'))}</span>`;
    else if (d.simple) status = `<span class="badge">${ic('info')}${esc(t('study.simple'))}</span>`;
    return `<div class="lec${d.done ? ' done' : ''} t-${d.type}" data-id="${esc(d.id)}" style="--d:${Math.min(i, 20) * 30}ms">
      <button class="lec-check" data-act="done" title="${esc(t(d.done ? 'subj.markUndone' : 'subj.markDone'))}">${ic('check')}</button>
      <span class="lec-n">${i + 1}</span>
      <span class="lec-ic">${ic(TYPE_ICON[d.type] || 'file')}</span>
      <div class="lec-main"><b title="${esc(d.name)}">${esc(d.name)}</b>
        <small class="muted">${d.done ? esc(t('subj.finished')) : d.pages ? esc(t('study.pageOf', { n: d.page || 1, m: d.pages })) : esc(t('study.never'))}
          ${d.studyMs ? ` · ${esc(FT.fmtDur(d.studyMs))}` : ''}${hlCount.get(d.id) ? ` · ${hlCount.get(d.id)} ${esc(t('study.highlights').toLowerCase())}` : ''}</small>${status}</div>
      <span class="lec-bar"><i style="width:${(p * 100).toFixed(1)}%"></i></span>
      <span class="lec-pct">${FT.pct(p)}</span>
      <div class="lec-acts">
        ${d.status === 'error' ? `<button class="icon-btn sm" data-act="retry" title="${esc(t('study.retry'))}">${ic('refresh')}</button>` : ''}
        <button class="icon-btn sm" data-act="up" title="${esc(t('subj.up'))}" ${i === 0 ? 'disabled' : ''}>${ic('chevU')}</button>
        <button class="icon-btn sm" data-act="down" title="${esc(t('subj.down'))}" ${i === st.docs.length - 1 ? 'disabled' : ''}>${ic('chevD')}</button>
        <button class="icon-btn sm" data-act="move" title="${esc(t('subj.move'))}">${ic('layers')}</button>
        <button class="icon-btn sm" data-act="rename" title="${esc(t('common.rename'))}">${ic('edit')}</button>
        <button class="icon-btn sm" data-act="original" title="${esc(t('study.openOriginal'))}">${ic('external')}</button>
        <button class="icon-btn sm danger" data-act="delete" title="${esc(t('study.remove'))}">${ic('trash')}</button>
      </div></div>`;
  }).join('');
  return `<div class="subj-head card" style="--sc:${color}">
      <button class="icon-btn" id="subjBack" title="${esc(t('common.back'))}">${ic('chevL', 'flip-rtl')}</button>
      <span class="subj-ring big">${ring(st.pct, 92, 9, color)}<em>${FT.pct(st.pct)}</em></span>
      <div class="subj-h-text"><h2>${esc(name)}</h2>
        <p class="muted">${esc(t('subj.doneOf', { n: st.done, m: st.total }))}${st.studyMs ? ` · ${esc(t('subj.studied', { d: FT.fmtDur(st.studyMs) }))}` : ''}</p>
        <div class="subj-dots">${st.docs.map((d) => `<i class="${d.done ? 'on' : lectureProgress(d) > 0 ? 'half' : ''}" title="${esc(d.name)}"></i>`).join('')}</div></div>
      <div class="subj-h-btns">
        ${st.next ? `<button class="btn primary" id="subjNext">${ic('play')}<span>${esc(t('subj.continue'))}</span></button>` : ''}
        ${subj ? `<button class="icon-btn" id="subjEdit" title="${esc(t('subj.edit'))}">${ic('sliders')}</button>` : ''}</div>
    </div>
    ${drop}
    ${st.docs.length ? `<div class="lec-list">${rows}</div>` : emptyState('upload', t('subj.noLectures'), t('subj.noLecturesText'))}`;
}

function bindSubjectPage() {
  const id = subjOpen;
  el.querySelector('#subjBack').addEventListener('click', () => { subjOpen = null; render(); });
  const ed = el.querySelector('#subjEdit');
  if (ed) ed.addEventListener('click', () => editSubject(store.S.subjects.find((s) => s.id === id)));
  const nx = el.querySelector('#subjNext');
  if (nx) nx.addEventListener('click', () => { const st = subjectStats(id); if (st.next) openDoc(st.next.id); });
  const drop = el.querySelector('#drop');
  if (drop) drop.addEventListener('click', pickDocs);
  el.querySelectorAll('.lec').forEach((row) => row.addEventListener('click', async (e) => {
    const did = row.dataset.id;
    const d = store.S.docs.find((x) => x.id === did);
    if (!d) return;
    const b = e.target.closest('[data-act]');
    if (!b) { if (d.status === 'ready') openDoc(did); else toast(t('study.notReady'), 'info'); return; }
    const act = b.dataset.act;
    if (act === 'done') {
      await api.upsert('docs', { id: did, done: !d.done });
      if (!d.done) celebrate(d);
    } else if (act === 'up' || act === 'down') {
      const list = subjectStats(id).docs;
      const i = list.findIndex((x) => x.id === did);
      const j = act === 'up' ? i - 1 : i + 1;
      if (j < 0 || j >= list.length) return;
      [list[i], list[j]] = [list[j], list[i]];
      await api.upsertMany('docs', list.map((x, k) => ({ id: x.id, order: k + 1 })));
    } else if (act === 'move') moveDoc(d);
    else if (act === 'retry') api.retryDoc(did);
    else if (act === 'original') api.openOriginal(did);
    else if (act === 'rename') {
      const v = await prompt(t('common.rename'), d.name);
      if (v) api.upsert('docs', { id: did, name: v });
    } else if (act === 'delete') {
      if (await confirmBox(t('study.removeConfirm', { name: d.name }), t('study.remove'))) api.remove('docs', did);
    }
  }));
}

function celebrate(d, undo) {
  const st = subjectStats(d.subjectId || OTHER);
  const action = undo ? { label: t('common.undo'), run: undo } : undefined;
  if (st.total && st.done === st.total) toast(t('subj.allDoneToast'), 'trophy', action);
  else toast(t('subj.lectureDone', { name: d.name, n: st.done, m: st.total }), 'check', action);
}

const SUBJ_COLORS = [0, 1, 2, 3, 4, 5, 6, 7];

function editSubject(s) {
  const body = document.createElement('div');
  let color = s ? s.color || 0 : store.S.subjects.length % 8;
  body.innerHTML = `
    <label class="field"><span>${esc(t('common.name'))}</span><input class="input" id="sn" maxlength="60" placeholder="${esc(t('subj.namePh'))}"></label>
    <div class="field"><span>${esc(t('common.color'))}</span><div class="color-dots">${SUBJ_COLORS.map((c) => `<button class="cdot${c === color ? ' on' : ''}" data-c="${c}" style="background:var(--s${c})"></button>`).join('')}</div></div>
    ${s ? `<button class="btn ghost sm danger" id="sDel">${ic('trash')}<span>${esc(t('subj.delete'))}</span></button>` : ''}`;
  body.querySelector('#sn').value = s ? s.name : '';
  body.querySelectorAll('[data-c]').forEach((b) => b.addEventListener('click', () => {
    color = Number(b.dataset.c);
    body.querySelectorAll('[data-c]').forEach((x) => x.classList.toggle('on', x === b));
  }));
  const m = modal({
    title: s ? t('subj.edit') : t('subj.new'),
    icon: 'layers',
    body,
    onOpen: (w) => setTimeout(() => w.querySelector('#sn').focus(), 50),
    actions: [
      { label: t('common.cancel'), kind: 'ghost' },
      { label: s ? t('common.save') : t('plan.create'), kind: 'primary', submit: true, onClick: async () => {
        const name = body.querySelector('#sn').value.trim();
        if (!name) { body.querySelector('#sn').focus(); return false; }
        if (s) { await api.upsert('subjects', { ...s, name, color }); return true; }
        const id = uid('sb');
        await api.upsert('subjects', { id, name, color, created: Date.now() });
        subjOpen = id;
        tab = 'docs';
        toast(t('subj.created', { name }), 'layers');
        return true;
      } },
    ],
  });
  const del = body.querySelector('#sDel');
  if (del) del.addEventListener('click', async () => {
    m.close();
    if (await confirmBox(t('subj.deleteConfirm', { name: s.name }), t('common.delete'), true)) {
      subjOpen = null;
      api.remove('subjects', s.id);
    }
  });
}

function moveDoc(d) {
  const subjects = store.S.subjects;
  const body = document.createElement('div');
  body.innerHTML = `<label class="field"><span>${esc(t('subj.title'))}</span><select class="input" id="ms">
    ${subjects.map((s) => `<option value="${esc(s.id)}" ${s.id === d.subjectId ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}
    <option value="" ${d.subjectId ? '' : 'selected'}>${esc(t('subj.other'))}</option></select></label>`;
  modal({
    title: t('subj.move'),
    icon: 'layers',
    body,
    actions: [
      { label: t('common.cancel'), kind: 'ghost' },
      { label: t('common.save'), kind: 'primary', submit: true, onClick: async () => {
        await api.upsert('docs', { id: d.id, subjectId: body.querySelector('#ms').value || null, order: Date.now() });
        return true;
      } },
    ],
  });
}

async function pickDocs() {
  const target = subjOpen && subjOpen !== OTHER ? subjOpen : null;
  const ids = await api.pickDocs(target);
  if (ids && ids.length) toast(t('study.added', { n: ids.length }), 'book');
}

// Drag files anywhere on the Study page to add them.
function onDragOver(e) {
  if (!e.dataTransfer || ![...e.dataTransfer.types].includes('Files') || R) return;
  e.preventDefault();
  el.classList.add('dragging');
}
function onDragLeave(e) {
  if (e.target === el || !el.contains(e.relatedTarget)) el.classList.remove('dragging');
}
async function onDrop(e) {
  if (R) return;
  e.preventDefault();
  el.classList.remove('dragging');
  const paths = [...e.dataTransfer.files].map((f) => api.pathForFile(f)).filter(Boolean);
  if (!paths.length) return;
  const ids = await api.importDocs(paths, subjOpen && subjOpen !== OTHER ? subjOpen : null);
  if (ids.length) { tab = 'docs'; toast(t('study.added', { n: ids.length }), 'book'); } else toast(t('study.unsupported'), 'warn');
}

/* ---------------- notebook ---------------- */

function notebookList(notes) {
  if (nbOpen) {
    const n = notes.find((x) => x.id === nbOpen);
    if (n) {
      return `<div class="nb-edit card">
        <div class="nb-top"><button class="icon-btn" id="nbBack" title="${esc(t('common.back'))}">${ic('chevL', 'flip-rtl')}</button>
          <input class="plan-title" id="nbTitle" maxlength="80" value="${esc(n.title || '')}" placeholder="${esc(t('nb.untitled'))}">
          <button class="icon-btn danger" id="nbDel" title="${esc(t('common.delete'))}">${ic('trash')}</button></div>
        <div id="nbEditor"></div></div>`;
    }
    nbOpen = null;
  }
  if (!notes.length) return emptyState('notebook', t('nb.emptyTitle'), t('nb.emptyText'));
  return `<div class="nb-grid">${notes.map((n, i) => `<button class="nb-card" data-id="${esc(n.id)}" style="--d:${i * 30}ms">
    <b>${esc(n.title || t('nb.untitled'))}</b><p>${esc(n.snippet || '')}</p><small class="muted">${esc(fmtAgo(n.updated || n.created))}</small></button>`).join('')}</div>`;
}

function bindNotebook() {
  el.querySelectorAll('.nb-card').forEach((b) => b.addEventListener('click', () => { nbOpen = b.dataset.id; render(); }));
  if (!nbOpen) return;
  const n = store.S.notebook.find((x) => x.id === nbOpen);
  const host = el.querySelector('#nbEditor');
  noteEditor(host, `nb:${n.id}`, {
    onSave: (_html, text) => api.upsert('notebook', { id: n.id, snippet: text.replace(/\s+/g, ' ').trim().slice(0, 180), updated: Date.now() }),
  });
  el.querySelector('#nbBack').addEventListener('click', () => { nbOpen = null; render(); });
  el.querySelector('#nbTitle').addEventListener('change', (e) => api.upsert('notebook', { id: n.id, title: e.target.value.trim(), updated: Date.now() }));
  el.querySelector('#nbDel').addEventListener('click', async () => {
    if (await confirmBox(t('common.confirmDelete', { name: n.title || t('nb.untitled') }))) { nbOpen = null; api.remove('notebook', n.id); }
  });
}

async function newNotebookNote() {
  const id = uid('n');
  nbOpen = id;
  await api.upsert('notebook', { id, title: '', snippet: '', created: Date.now(), updated: Date.now() });
  setTimeout(() => { const ti = el && el.querySelector('#nbTitle'); if (ti) ti.focus(); }, 60);
}

/* ================================================================== */
/* Reader                                                              */
/* ================================================================== */

async function openDoc(id) {
  const d = store.S.docs.find((x) => x.id === id);
  if (!d) return;
  if (d.status !== 'ready') { toast(t('study.notReady'), 'info'); return; }
  closeReader(true);
  const existingDraw = store.S.drawings && store.S.drawings.find((x) => x.id === id);
  R = {
    id, doc: d, kind: null, pdf: null, pages: [], zoom: d.zoom || 0, zoomNow: 1, fit: !d.zoom, page: d.page || 1,
    hlColor: 'yellow', marker: false, slides: d.type === 'ppt', panel: 'notes', notes: null,
    studyBase: d.studyMs || 0, studyAcc: 0, lastActive: Date.now(), io: null, ioFar: null, hlSig: '',
    draw: { on: false, tool: 'pen', color: '#ef4444', width: 4, undo: [], redo: [], active: null },
    drawings: existingDraw && existingDraw.pages ? JSON.parse(JSON.stringify(existingDraw.pages)) : {},
    mr: { on: false, mode: 'bar', height: 54, tts: false, rate: 1, speaking: false, raf: 0, y: -200 },
  };
  shell();
  const data = await api.docData(id);
  if (!R || R.id !== id) return;
  if (data.error) {
    el.querySelector('.viewer').innerHTML = emptyState('warn', t('study.cantOpen'), data.error);
    return;
  }
  R.kind = data.kind;
  api.upsert('docs', { id, opened: Date.now() });
  if (data.kind === 'pdf') await loadPdf(data.data);
  else loadHtml(data.html);
}

function shell() {
  const d = R.doc;
  document.body.classList.add('reading');
  el.innerHTML = `
    <div class="reader${R.slides ? ' slides' : ''}">
      <div class="rbar">
        <button class="icon-btn" data-r="back" title="${esc(t('common.back'))}">${ic('chevL', 'flip-rtl')}</button>
        <span class="r-ic t-${d.type}">${ic(TYPE_ICON[d.type] || 'file')}</span>
        <b class="r-name" title="${esc(d.name)}">${esc(d.name)}</b>
        <span class="r-page" data-r="pagebox"><input data-r="pageIn" value="${R.page}"><span data-r="pages">/ –</span></span>
        <i class="sep"></i>
        <button class="icon-btn" data-r="zoomOut" title="${esc(t('study.zoomOut'))}">${ic('zoomOut')}</button>
        <span class="r-zoom" data-r="zoomTxt">100%</span>
        <button class="icon-btn" data-r="zoomIn" title="${esc(t('study.zoomIn'))}">${ic('zoomIn')}</button>
        <button class="icon-btn" data-r="fit" title="${esc(t('study.fit'))}">${ic('fit')}</button>
        ${d.type === 'ppt' || d.type === 'pdf' ? `<button class="icon-btn${R.slides ? ' on' : ''}" data-r="slides" title="${esc(t('study.slides'))}">${ic('window')}</button>` : ''}
        <i class="sep"></i>
        <div class="hl-tool-grp">
          <button class="icon-btn marker${R.marker ? ' on' : ''}" data-r="marker" title="${esc(t('study.marker'))}">${ic('highlighter')}<i class="mk-dot hc-${R.hlColor}"></i></button>
          <button class="icon-btn sm hl-caret" data-r="hlPick" title="${esc(t('common.color'))}">${ic('chevD')}</button>
          <div class="hl-menu" data-r="hlMenu" hidden>
            ${COLORS.map((c) => `<button class="hc-btn hc-${c}${R.hlColor === c ? ' on' : ''}" data-hlc="${c}" title="${esc(t(`color.${c}`))}"></button>`).join('')}
          </div>
        </div>
        <button class="icon-btn${R.draw.on ? ' on' : ''}" data-r="drawBtn" title="${esc(t('study.draw'))}">${ic('pen')}</button>
        <button class="icon-btn${R.mr.on ? ' on' : ''}" data-r="mrBtn" title="${esc(t('study.mouseReader'))}">${ic('ruler')}</button>
        <span class="grow"></span>
        <span class="r-study muted" data-r="studied" title="${esc(t('study.studiedTip'))}">${ic('clock')}<span></span></span>
        <button class="btn sm ghost done-btn" data-r="done">${ic('check')}<span></span></button>
        <button class="btn sm ghost" data-r="timer">${ic('play')}<span>${esc(t('study.withTimer'))}</span></button>
        <button class="icon-btn" data-r="panel" title="${esc(t('study.togglePanel'))}">${ic('sidebar')}</button>
      </div>
      <div class="r-subbar draw-bar" data-r="drawBar" hidden>
        <div class="seg small">
          <button class="seg-b on" data-dt="pen" title="${esc(t('draw.pen'))}">${ic('pen')}<span>${esc(t('draw.pen'))}</span></button>
          <button class="seg-b" data-dt="brush" title="${esc(t('draw.brush'))}">${ic('highlighter')}<span>${esc(t('draw.brush'))}</span></button>
          <button class="seg-b" data-dt="line" title="${esc(t('draw.line'))}">${ic('line')}</button>
          <button class="seg-b" data-dt="rect" title="${esc(t('draw.rect'))}">${ic('rect')}</button>
          <button class="seg-b" data-dt="eraser" title="${esc(t('draw.eraser'))}">${ic('eraser')}<span>${esc(t('draw.eraser'))}</span></button>
        </div>
        <i class="sep"></i>
        <div class="ink-dots">${INK_COLORS.map((c) => `<button class="ink-dot${R.draw.color === c ? ' on' : ''}" data-dc="${c}" style="background:${c}"></button>`).join('')}</div>
        <i class="sep"></i>
        <div class="ink-sizes">${[2, 4, 7, 14].map((w) => `<button class="ink-sz${R.draw.width === w ? ' on' : ''}" data-dw="${w}" title="${w}px"><i style="width:${Math.min(14, w + 2)}px;height:${Math.min(14, w + 2)}px"></i></button>`).join('')}</div>
        <span class="grow"></span>
        <button class="icon-btn sm" data-da="undo" title="${esc(t('common.undo'))} (Ctrl+Z)">${ic('undo')}</button>
        <button class="icon-btn sm" data-da="redo" title="${esc(t('draw.redo'))} (Ctrl+Y)">${ic('redo')}</button>
        <button class="btn ghost sm danger" data-da="clear" title="${esc(t('draw.clearPage'))}">${ic('trash')}<span>${esc(t('draw.clearPage'))}</span></button>
      </div>
      <div class="r-subbar mr-bar" data-r="mrBar" hidden>
        <span class="eyebrow">${ic('ruler')}${esc(t('study.mouseReader'))}</span>
        <div class="seg small">
          <button class="seg-b on" data-mrm="bar">${esc(t('mr.bar'))}</button>
          <button class="seg-b" data-mrm="mask">${esc(t('mr.mask'))}</button>
          <button class="seg-b" data-mrm="line">${esc(t('mr.line'))}</button>
          <button class="seg-b" data-mrm="off">${esc(t('common.off'))}</button>
        </div>
        <div class="seg small">
          <button class="seg-b" data-mrh="34">S</button>
          <button class="seg-b on" data-mrh="54">M</button>
          <button class="seg-b" data-mrh="86">L</button>
        </div>
        <i class="sep"></i>
        <button class="btn sm ghost" data-r="mrTts">${ic('speaker')}<span>${esc(t('mr.readAloud'))}</span></button>
        <select class="input sm" data-r="mrRate" title="${esc(t('mr.speed'))}">
          <option value="0.8">0.8×</option><option value="1" selected>1.0×</option><option value="1.25">1.25×</option><option value="1.5">1.5×</option><option value="2">2.0×</option>
        </select>
        <button class="icon-btn sm" data-r="mrStop" title="${esc(t('mr.stop'))}" hidden>${ic('stop')}</button>
        <span class="muted small" data-r="mrHint">${esc(t('mr.hint'))}</span>
      </div>
      <div class="r-main">
        <div class="viewer-wrap">
          <div class="viewer" tabindex="0"><div class="loading"><i class="spin"></i><span>${esc(t('study.loading'))}</span></div></div>
          <div class="mr-overlay" data-r="mrOv" data-mode="bar" hidden><div class="mr-top"></div><div class="mr-band"></div><div class="mr-bot"></div></div>
        </div>
        <aside class="r-panel">
          <div class="seg small"><button class="seg-b on" data-panel="notes">${ic('note')}${esc(t('study.notes'))}</button>
            <button class="seg-b" data-panel="hl">${ic('highlighter')}${esc(t('study.highlights'))}<span class="count" data-r="hlCount">0</span></button></div>
          <div class="panel-notes" data-r="notesHost"></div>
          <div class="panel-hl" data-r="hlHost" hidden></div>
        </aside>
      </div>
      <div class="hl-pop" data-r="pop" hidden></div>
    </div>`;
  const r = (n) => el.querySelector(`[data-r=${n}]`);
  r('back').addEventListener('click', () => { closeReader(); render(); });
  r('zoomIn').addEventListener('click', () => setZoom(R.zoomNow * 1.15));
  r('zoomOut').addEventListener('click', () => setZoom(R.zoomNow / 1.15));
  r('fit').addEventListener('click', () => { R.fit = true; relayout(); api.upsert('docs', { id: R.id, zoom: 0 }); });
  const sl = r('slides');
  if (sl) sl.addEventListener('click', () => toggleSlides());
  r('marker').addEventListener('click', (e) => {
    if (e.target.closest('.mk-dot')) return;
    R.marker = !R.marker;
    if (R.marker && R.draw.on) toggleDraw(false);
    r('marker').classList.toggle('on', R.marker);
    toast(t(R.marker ? 'study.markerOn' : 'study.markerOff'), 'highlighter');
  });
  r('marker').addEventListener('contextmenu', (e) => {
    e.preventDefault();
    const i = (COLORS.indexOf(R.hlColor) + 1) % COLORS.length;
    setHlColor(COLORS[i]);
  });
  r('hlPick').addEventListener('click', (e) => {
    e.stopPropagation();
    r('hlMenu').hidden = !r('hlMenu').hidden;
  });
  r('hlMenu').querySelectorAll('[data-hlc]').forEach((b) => b.addEventListener('click', (e) => {
    e.stopPropagation();
    setHlColor(b.dataset.hlc);
    if (!R.marker) { R.marker = true; r('marker').classList.add('on'); }
    if (R.draw.on) toggleDraw(false);
    r('hlMenu').hidden = true;
  }));
  r('drawBtn').addEventListener('click', () => toggleDraw(!R.draw.on));
  r('mrBtn').addEventListener('click', () => toggleMouseReader(!R.mr.on));
  bindDrawBar();
  bindMrBar();
  r('done').addEventListener('click', async () => {
    const d = store.S.docs.find((x) => x.id === R.id);
    if (!d) return;
    R.autoDone = true; // a manual choice wins over the automatic one
    await api.upsert('docs', { id: R.id, done: !d.done });
    if (!d.done) setTimeout(() => celebrate(d), 250);
  });
  updateDoneBtn();
  r('timer').addEventListener('click', async () => {
    await api.act('setTask', { task: R.doc.name });
    if (!store.S.active || !store.S.active.cur || store.S.active.cur.t !== 'focus') await api.act('start');
    toast(t('timer.taskSet', { name: R.doc.name }), 'play');
  });
  r('panel').addEventListener('click', () => el.querySelector('.reader').classList.toggle('no-panel'));
  const pin = r('pageIn');
  pin.addEventListener('change', () => goPage(clamp(Number(pin.value) || 1, 1, R.pages.length || 1)));
  pin.addEventListener('focus', () => pin.select());
  el.querySelectorAll('[data-panel]').forEach((b) => b.addEventListener('click', () => showPanel(b.dataset.panel)));

  const viewer = el.querySelector('.viewer');
  viewer.addEventListener('scroll', onScroll, { passive: true });
  viewer.addEventListener('wheel', onWheel, { passive: false });
  viewer.addEventListener('mouseup', onMouseUp);
  viewer.addEventListener('mousedown', (e) => {
    if (!e.target.closest('.hl-pop')) hidePop();
    const hm = el.querySelector('[data-r=hlMenu]');
    if (hm) hm.hidden = true;
  });
  viewer.addEventListener('mousemove', onViewerMouseMove, { passive: true });
  viewer.addEventListener('mouseleave', onViewerMouseLeave);
  viewer.addEventListener('click', onViewerClick);
  viewer.addEventListener('pointerdown', onDrawDown);

  R.notes = noteEditor(r('notesHost'), R.id, {
    placeholder: t('study.notesPh'),
    onSave: (html) => api.upsert('docs', { id: R.id, hasNotes: !!html }),
  });
  renderHlList();
  updateStudied();
}

function showPanel(p) {
  R.panel = p;
  el.querySelectorAll('[data-panel]').forEach((b) => b.classList.toggle('on', b.dataset.panel === p));
  el.querySelector('[data-r=notesHost]').hidden = p !== 'notes';
  el.querySelector('[data-r=hlHost]').hidden = p !== 'hl';
}

function closeReader(silent) {
  if (!R) return;
  flushStudy();
  saveDrawings.flush();
  stopSpeech();
  if (R.mr && R.mr.raf) cancelAnimationFrame(R.mr.raf);
  if (R.notes) R.notes.flush();
  if (R.io) R.io.disconnect();
  if (R.ioFar) R.ioFar.disconnect();
  // pdf.js 6: the loading task owns the worker (also stops a load still running)
  if (R.task) R.task.destroy().catch(() => {});
  R = null;
  document.body.classList.remove('reading');
  if (!silent) hidePop();
}

function setHlColor(c) {
  if (!R) return;
  R.hlColor = c;
  const dot = el && el.querySelector('.mk-dot');
  if (dot) dot.className = `mk-dot hc-${c}`;
  el && el.querySelectorAll('[data-hlc]').forEach((b) => b.classList.toggle('on', b.dataset.hlc === c));
}

/* ---------------- PDF ---------------- */

async function loadPdf(data) {
  const myR = R;
  const lib = await pdfLib();
  if (R !== myR) return;
  const task = lib.getDocument({
    data,
    cMapUrl: `${PDF_BASE}cmaps/`,
    cMapPacked: true,
    standardFontDataUrl: `${PDF_BASE}standard_fonts/`,
    wasmUrl: `${PDF_BASE}wasm/`,
    iccUrl: `${PDF_BASE}iccs/`,
    isEvalSupported: false,
  });
  R.task = task;
  let pdf;
  try {
    pdf = await task.promise;
  } catch (e) {
    if (R === myR) el.querySelector('.viewer').innerHTML = emptyState('warn', t('study.cantOpen'), String(e.message || e));
    return;
  }
  if (R !== myR) return;
  R.pdf = pdf;
  const first = await pdf.getPage(1);
  const vp = first.getViewport({ scale: 1 });
  R.base = { w: vp.width, h: vp.height };
  const viewer = el.querySelector('.viewer');
  viewer.innerHTML = '<div class="pages"></div>';
  const box = viewer.querySelector('.pages');
  for (let n = 1; n <= pdf.numPages; n++) {
    const div = document.createElement('div');
    div.className = 'pg';
    div.dataset.n = n;
    div.innerHTML = '<div class="hl-layer"></div><div class="textLayer"></div><canvas class="draw-layer"></canvas><span class="pg-n"></span>';
    div.lastChild.textContent = n;
    box.append(div);
    R.pages.push({ n, div, w: 0, h: 0, rendered: false, rendering: null });
  }
  el.querySelector('[data-r=pages]').textContent = `/ ${pdf.numPages}`;
  api.upsert('docs', { id: R.id, pages: pdf.numPages });

  R.io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) renderPage(R.pages[Number(e.target.dataset.n) - 1]);
  }, { root: viewer, rootMargin: '900px 0px' });
  R.ioFar = new IntersectionObserver((entries) => {
    for (const e of entries) if (!e.isIntersecting) unrenderPage(R.pages[Number(e.target.dataset.n) - 1]);
  }, { root: viewer, rootMargin: '4000px 0px' });
  relayout(true);
  R.pages.forEach((p) => { R.io.observe(p.div); R.ioFar.observe(p.div); });
  goPage(clamp(R.page, 1, pdf.numPages), true);
}

function zoomFor() {
  if (!R.fit) return R.zoom;
  const viewer = el.querySelector('.viewer');
  const w = viewer.clientWidth - 50;
  const h = viewer.clientHeight - 40;
  const pw = R.base.w * (4 / 3);
  const ph = R.base.h * (4 / 3);
  if (R.slides) return clamp(Math.min(w / pw, h / ph), 0.2, 4);
  return clamp(w / pw, 0.3, 1.6);
}

function relayout(first) {
  if (!R || !R.base) { if (R && R.kind === 'html') drawAllHl(); return; }
  const viewer = el.querySelector('.viewer');
  const anchor = first ? null : currentAnchor();
  R.zoomNow = zoomFor();
  const s = R.zoomNow * (4 / 3);
  el.querySelector('[data-r=zoomTxt]').textContent = `${Math.round(R.zoomNow * 100)}%`;
  for (const p of R.pages) {
    const w = (p.w || R.base.w) * s;
    const h = (p.h || R.base.h) * s;
    p.div.style.width = `${Math.floor(w)}px`;
    p.div.style.height = `${Math.floor(h)}px`;
    p.div.style.setProperty('--total-scale-factor', s);
    if (p.rendered && p.scale !== s) unrenderPage(p);
  }
  if (anchor) {
    const p = R.pages[anchor.n - 1];
    viewer.scrollTop = p.div.offsetTop + anchor.f * p.div.offsetHeight - 16;
  }
  // render what is visible now (the observer won't fire if nothing moved)
  requestAnimationFrame(() => visiblePages().forEach(renderPage));
}

function visiblePages() {
  if (!R || !R.pages.length) return [];
  if (R.slides) return [R.pages[R.page - 1]];
  const viewer = el.querySelector('.viewer');
  const top = viewer.scrollTop - 600;
  const bottom = viewer.scrollTop + viewer.clientHeight + 600;
  return R.pages.filter((p) => p.div.offsetTop + p.div.offsetHeight > top && p.div.offsetTop < bottom);
}

function currentAnchor() {
  const viewer = el.querySelector('.viewer');
  const mid = viewer.scrollTop + 16;
  for (const p of R.pages) {
    if (p.div.offsetTop + p.div.offsetHeight > mid) return { n: p.n, f: clamp((mid - p.div.offsetTop) / p.div.offsetHeight, 0, 1) };
  }
  return { n: 1, f: 0 };
}

async function renderPage(p) {
  if (!p || !R || !R.pdf || p.rendered || p.rendering) return;
  const myR = R;
  const s = R.zoomNow * (4 / 3);
  p.rendering = (async () => {
    const page = await R.pdf.getPage(p.n);
    if (R !== myR) return;
    const base = page.getViewport({ scale: 1 });
    if (!p.w) {
      p.w = base.width;
      p.h = base.height;
      p.div.style.width = `${Math.floor(p.w * s)}px`;
      p.div.style.height = `${Math.floor(p.h * s)}px`;
    }
    const vp = page.getViewport({ scale: s });
    const dpr = window.devicePixelRatio || 1;
    const canvas = document.createElement('canvas');
    canvas.width = Math.floor(vp.width * dpr);
    canvas.height = Math.floor(vp.height * dpr);
    canvas.style.width = `${Math.floor(vp.width)}px`;
    canvas.style.height = `${Math.floor(vp.height)}px`;
    await page.render({ canvas, viewport: vp, transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined }).promise;
    if (R !== myR) return;
    const old = p.div.querySelector('canvas:not(.draw-layer)');
    if (old) old.remove();
    p.div.prepend(canvas);
    const tl = p.div.querySelector('.textLayer');
    tl.replaceChildren();
    const text = await page.getTextContent();
    if (R !== myR) return;
    await new pdfjs.TextLayer({ textContentSource: text, container: tl, viewport: vp }).render();
    p.rendered = true;
    p.scale = s;
    p.div.classList.add('ready');
    drawHl(p.n);
    renderDrawLayer(p.n);
  })().catch((e) => console.warn('page render failed', e)).finally(() => { p.rendering = null; });
  return p.rendering;
}

function unrenderPage(p) {
  if (!p || !p.rendered || p.rendering) return;
  const c = p.div.querySelector('canvas:not(.draw-layer)');
  if (c) { c.width = 0; c.height = 0; c.remove(); }
  const dl = p.div.querySelector('.draw-layer');
  if (dl) { dl.width = 0; dl.height = 0; }
  p.div.querySelector('.textLayer').replaceChildren();
  p.div.querySelector('.hl-layer').replaceChildren();
  p.div.classList.remove('ready');
  p.rendered = false;
}

function setZoom(z) {
  hidePop();
  if (!R || R.kind !== 'pdf') {
    if (R && R.kind === 'html') {
      R.htmlZoom = clamp((R.htmlZoom || 1) * (z > (R.zoomNow || 1) ? 1.1 : 1 / 1.1), 0.6, 2.2);
      R.zoomNow = R.htmlZoom;
      el.querySelector('.doc-paper').style.fontSize = `${(R.htmlZoom * 100).toFixed(0)}%`;
      el.querySelector('[data-r=zoomTxt]').textContent = `${Math.round(R.htmlZoom * 100)}%`;
      drawAllHl();
      requestAnimationFrame(() => renderDrawLayer(0));
    }
    return;
  }
  R.fit = false;
  R.zoom = clamp(z, 0.25, 4);
  relayout();
  saveZoom();
}
const saveZoom = debounce(() => { if (R) api.upsert('docs', { id: R.id, zoom: R.zoom }); }, 800);

function onWheel(e) {
  if (e.ctrlKey) {
    e.preventDefault();
    setZoom((R.zoomNow || 1) * (e.deltaY < 0 ? 1.1 : 1 / 1.1));
    return;
  }
  if (R && R.slides && Math.abs(e.deltaY) > 20) {
    e.preventDefault();
    if (R.wheelLock && Date.now() < R.wheelLock) return;
    R.wheelLock = Date.now() + 350;
    goPage(R.page + (e.deltaY > 0 ? 1 : -1));
  }
}

const savePage = debounce(() => { if (R) api.upsert('docs', { id: R.id, page: R.page }); }, 1000);

function onScroll() {
  hidePop();
  if (!R || !R.pages.length || R.slides) return;
  const viewer = el.querySelector('.viewer');
  const mid = viewer.scrollTop + viewer.clientHeight * 0.4;
  let n = 1;
  for (const p of R.pages) { if (p.div.offsetTop <= mid) n = p.n; else break; }
  if (n !== R.page) {
    R.page = n;
    const inp = el.querySelector('[data-r=pageIn]');
    if (document.activeElement !== inp) inp.value = n;
    savePage();
    checkFinished();
  }
  R.lastActive = Date.now();
}

// Reaching the last page marks the lecture as finished (with undo).
function checkFinished() {
  if (!R || R.autoDone || !R.pages.length || R.page < R.pages.length) return;
  const d = store.S.docs.find((x) => x.id === R.id);
  R.autoDone = true;
  if (!d || d.done) return;
  api.upsert('docs', { id: d.id, done: true }).then(() => setTimeout(() => celebrate(d, () => api.upsert('docs', { id: d.id, done: false })), 250));
}

function updateDoneBtn() {
  const b = R && el && el.querySelector('[data-r=done]');
  if (!b) return;
  const d = store.S.docs.find((x) => x.id === R.id);
  const done = !!(d && d.done);
  b.classList.toggle('on', done);
  b.querySelector('span').textContent = t(done ? 'subj.finished' : 'subj.markDone');
}

function goPage(n, instant) {
  if (!R || !R.pages.length) return;
  const prev = R.page;
  n = clamp(n, 1, R.pages.length);
  R.page = n;
  el.querySelector('[data-r=pageIn]').value = n;
  if (R.slides) {
    R.pages.forEach((p) => p.div.classList.toggle('cur', p.n === n));
    const cur = R.pages[n - 1].div;
    cur.classList.remove('in-next', 'in-prev');
    if (!instant && prev !== n) {
      void cur.offsetWidth;
      cur.classList.add(n > prev ? 'in-next' : 'in-prev');
    }
    renderPage(R.pages[n - 1]);
    if (n < R.pages.length) renderPage(R.pages[n]);
  } else {
    const viewer = el.querySelector('.viewer');
    viewer.scrollTo({ top: R.pages[n - 1].div.offsetTop - 16, behavior: instant ? 'auto' : 'smooth' });
  }
  savePage();
  checkFinished();
}

function toggleSlides() {
  hidePop();
  R.slides = !R.slides;
  el.querySelector('.reader').classList.toggle('slides', R.slides);
  el.querySelector('[data-r=slides]').classList.toggle('on', R.slides);
  R.pages.forEach((p) => p.div.classList.toggle('cur', p.n === R.page));
  relayout(true);
  goPage(R.page, true);
}

/* ---------------- HTML (Word / slides without Office, text) ---------------- */

function loadHtml(html) {
  const viewer = el.querySelector('.viewer');
  viewer.innerHTML = `${R.doc.simple ? `<div class="simple-note">${ic('info')}<span>${esc(t('study.simpleNote'))}</span></div>` : ''}
    <div class="doc-paper${R.doc.type === 'ppt' ? ' deck' : ''}" data-n="0"><div class="hl-layer"></div><div class="doc-html"></div><canvas class="draw-layer"></canvas></div>`;
  // Content comes from our own converters (mammoth / slide text / escaped text).
  viewer.querySelector('.doc-html').innerHTML = html;
  viewer.querySelectorAll('.doc-html a').forEach((a) => a.setAttribute('target', '_blank'));
  el.querySelector('[data-r=pagebox]').hidden = true;
  el.querySelector('[data-r=fit]').hidden = true;
  R.zoomNow = 1;
  R.htmlZoom = 1;
  el.querySelector('[data-r=zoomTxt]').textContent = '100%';
  const sl = el.querySelector('[data-r=slides]');
  if (sl) sl.hidden = true;
  el.querySelector('.reader').classList.remove('slides');
  R.slides = false;
  drawAllHl();
  requestAnimationFrame(() => renderDrawLayer(0));
}

/* ---------------- highlights ---------------- */

function containerFor(node) {
  const elx = node.nodeType === 1 ? node : node.parentElement;
  if (!elx) return null;
  if (R.kind === 'html') {
    const c = elx.closest('.doc-html');
    return c ? { box: c, page: 0, host: c.parentElement } : null;
  }
  const tl = elx.closest('.textLayer');
  if (!tl) return null;
  const pg = tl.closest('.pg');
  return { box: tl, page: Number(pg.dataset.n), host: pg };
}

function textOffset(box, node, off) {
  const r = document.createRange();
  r.setStart(box, 0);
  r.setEnd(node, off);
  return r.toString().length;
}

function rangeFrom(box, start, end) {
  const w = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
  const r = document.createRange();
  let pos = 0;
  let started = false;
  while (w.nextNode()) {
    const n = w.currentNode;
    const len = n.nodeValue.length;
    if (!started && start < pos + len) { r.setStart(n, start - pos); started = true; }
    if (started && end <= pos + len) { r.setEnd(n, end - pos); return r; }
    pos += len;
  }
  return started ? r : null;
}

// Selection → { page, start, end, text, host }
function selectionInfo() {
  const sel = window.getSelection();
  if (!sel || sel.isCollapsed || !sel.rangeCount) return null;
  const rg = sel.getRangeAt(0);
  const a = containerFor(rg.startContainer);
  if (!a) return null;
  let endNode = rg.endContainer;
  let endOff = rg.endOffset;
  const b = containerFor(endNode);
  if (!b || b.box !== a.box) { // crosses pages: keep the first page part
    endNode = a.box;
    endOff = a.box.childNodes.length;
  }
  const start = textOffset(a.box, rg.startContainer, rg.startOffset);
  const end = textOffset(a.box, endNode, endOff);
  if (end - start < 1) return null;
  const text = rangeFrom(a.box, start, end).toString().replace(/\s+/g, ' ').trim();
  if (!text) return null;
  return { page: a.page, start, end, text, rect: rg.getBoundingClientRect() };
}

async function addHighlight(info, color, then) {
  const h = { id: uid('h'), docId: R.id, page: info.page, start: info.start, end: info.end, color, text: info.text.slice(0, 4000), note: '', created: Date.now() };
  window.getSelection().removeAllRanges();
  R.fresh = h.id;
  await api.upsert('highlights', h);
  if (then) then(h);
  return h;
}

function hlFor(page) {
  return store.S.highlights.filter((h) => h.docId === R.id && (page == null || h.page === page));
}

function boxFor(page) {
  if (R.kind === 'html') {
    const box = el.querySelector('.doc-html');
    return box ? { box, host: box.parentElement } : null;
  }
  const p = R.pages[page - 1];
  if (!p || !p.rendered) return null;
  return { box: p.div.querySelector('.textLayer'), host: p.div };
}

function drawHl(page) {
  if (!R) return;
  const b = boxFor(page);
  if (!b) return;
  const layer = b.host.querySelector('.hl-layer');
  layer.replaceChildren();
  const hr = b.host.getBoundingClientRect();
  const zoom = b.host.offsetWidth ? hr.width / b.host.offsetWidth : 1;
  for (const h of hlFor(R.kind === 'html' ? 0 : page)) {
    const rg = rangeFrom(b.box, h.start, h.end);
    if (!rg) continue;
    const rects = mergeRects([...rg.getClientRects()].filter((r) => r.width > 1 && r.height > 1));
    rects.forEach((r, i) => {
      const m = document.createElement('i');
      m.className = `hl hc-${h.color}${R.fresh === h.id ? ' fresh' : ''}${R.flash === h.id ? ' flash' : ''}`;
      m.dataset.id = h.id;
      m.style.left = `${(r.left - hr.left) / zoom}px`;
      m.style.top = `${(r.top - hr.top) / zoom}px`;
      m.style.width = `${r.width / zoom}px`;
      m.style.height = `${r.height / zoom}px`;
      m.style.animationDelay = `${i * 70}ms`;
      if (h.note) m.dataset.note = '1';
      layer.append(m);
    });
  }
}

function mergeRects(rects) {
  const out = [];
  rects.sort((a, b) => a.top - b.top || a.left - b.left);
  for (const r of rects) {
    const last = out[out.length - 1];
    if (last && Math.abs(last.top - r.top) < r.height * 0.5 && r.left <= last.right + 4) {
      last.right = Math.max(last.right, r.right);
      last.top = Math.min(last.top, r.top);
      last.bottom = Math.max(last.bottom, r.bottom);
    } else {
      out.push({ left: r.left, right: r.right, top: r.top, bottom: r.bottom });
    }
  }
  return out.map((r) => ({ left: r.left - 1, top: r.top, width: r.right - r.left + 2, height: r.bottom - r.top }));
}

function drawAllHl() {
  if (!R) return;
  if (R.kind === 'html') drawHl(0);
  else R.pages.filter((p) => p.rendered).forEach((p) => drawHl(p.n));
}

function onMouseUp(e) {
  if (!R || R.draw.on) return;
  R.lastActive = Date.now();
  setTimeout(() => {
    const info = selectionInfo();
    if (info) {
      if (R.marker) { addHighlight(info, R.hlColor); return; }
      showPop(info, null, info.rect);
      return;
    }
    // clicked an existing highlight?
    const hit = [...el.querySelectorAll('.hl-layer .hl')].find((m) => {
      const r = m.getBoundingClientRect();
      return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    });
    if (hit) {
      const h = store.S.highlights.find((x) => x.id === hit.dataset.id);
      if (h) showPop(null, h, hit.getBoundingClientRect());
    }
  }, 10);
}

function showPop(info, h, rect) {
  const pop = el.querySelector('[data-r=pop]');
  pop.innerHTML = `<div class="pop-colors">${COLORS.map((c) => `<button class="hc-btn hc-${c}${h && h.color === c ? ' on' : ''}" data-c="${c}" title="${esc(t(`color.${c}`))}"></button>`).join('')}</div>
    <i class="sep"></i>
    <button class="icon-btn sm" data-p="speak" title="${esc(t('mr.readAloud'))}">${ic('speaker')}</button>
    <button class="icon-btn sm" data-p="note" title="${esc(t('study.addNote'))}">${ic('note')}</button>
    <button class="icon-btn sm" data-p="card" title="${esc(t('study.makeCard'))}">${ic('cards')}</button>
    <button class="icon-btn sm" data-p="quote" title="${esc(t('study.toNotes'))}">${ic('quote')}</button>
    <button class="icon-btn sm" data-p="copy" title="${esc(t('study.copy'))}">${ic('copy')}</button>
    ${h ? `<button class="icon-btn sm danger" data-p="del" title="${esc(t('common.delete'))}">${ic('trash')}</button>` : ''}`;
  pop.hidden = false;
  const reader = el.querySelector('.reader').getBoundingClientRect();
  const pw = pop.offsetWidth;
  let x = rect.left + rect.width / 2 - pw / 2 - reader.left;
  let y = rect.top - reader.top - pop.offsetHeight - 10;
  if (y < 50) y = rect.bottom - reader.top + 10;
  x = clamp(x, 8, reader.width - pw - 8);
  pop.style.transform = `translate(${x}px, ${y}px)`;
  pop.classList.remove('show');
  void pop.offsetWidth;
  pop.classList.add('show');

  const ensure = async (color) => h || addHighlight(info, color || R.hlColor);
  pop.querySelectorAll('[data-c]').forEach((b) => b.addEventListener('mousedown', async (e) => {
    e.preventDefault();
    if (h) await api.upsert('highlights', { ...h, color: b.dataset.c });
    else { setHlColor(b.dataset.c); await addHighlight(info, b.dataset.c); }
    hidePop();
  }));
  pop.querySelectorAll('[data-p]').forEach((b) => b.addEventListener('mousedown', async (e) => {
    e.preventDefault();
    const act = b.dataset.p;
    const text = h ? h.text : info.text;
    hidePop();
    if (act === 'speak') { speakText(text); return; }
    if (act === 'copy') { navigator.clipboard.writeText(text); toast(t('study.copied'), 'copy'); return; }
    if (act === 'del') { await api.remove('highlights', h.id); toast(t('study.hlDeleted'), 'trash', { label: t('common.undo'), run: () => api.upsert('highlights', h) }); return; }
    const hh = await ensure();
    if (act === 'note') editHlNote(hh);
    else if (act === 'card') makeCard(hh);
    else if (act === 'quote') { showPanel('notes'); R.notes.insertQuote(hh.text, refFor(hh)); }
  }));
}

function hidePop() {
  const pop = el && el.querySelector('[data-r=pop]');
  if (pop) pop.hidden = true;
}

function refFor(h) {
  return R.kind === 'pdf' ? t(R.doc.type === 'ppt' ? 'study.slideN' : 'study.pageN', { n: h.page }) : R.doc.name;
}

async function editHlNote(h) {
  const v = await prompt(t('study.addNote'), h.note || '', { icon: 'note', max: 500, placeholder: t('study.notePh') });
  if (v !== null) api.upsert('highlights', { ...h, note: v });
}

export async function makeCard(h, docName) {
  const S = store.S;
  const name = docName || (R && R.doc.name) || t('cards.deck');
  const decks = S.decks.slice().sort((a, b) => (b.created || 0) - (a.created || 0));
  const body = document.createElement('div');
  body.innerHTML = `
    <label class="field"><span>${esc(t('cards.deck'))}</span><select class="input" id="mcDeck">
      ${decks.map((d) => `<option value="${esc(d.id)}" ${d.name === name ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}
      <option value="__new" ${decks.some((d) => d.name === name) ? '' : 'selected'}>${esc(t('cards.newDeckNamed', { name }))}</option></select></label>
    <label class="field"><span>${esc(t('cards.front'))}</span><textarea class="input" id="mcFront" rows="2" placeholder="${esc(t('cards.frontPh'))}"></textarea></label>
    <label class="field"><span>${esc(t('cards.back'))}</span><textarea class="input" id="mcBack" rows="4"></textarea></label>`;
  body.querySelector('#mcFront').value = h.note || '';
  body.querySelector('#mcBack').value = h.text;
  modal({
    title: t('study.makeCard'),
    icon: 'cards',
    body,
    actions: [
      { label: t('common.cancel'), kind: 'ghost' },
      {
        label: t('cards.add'), kind: 'primary', icon: 'plus',
        onClick: async (m) => {
          const front = m.querySelector('#mcFront').value.trim();
          const back = m.querySelector('#mcBack').value.trim();
          if (!front || !back) { m.querySelector(front ? '#mcBack' : '#mcFront').focus(); return false; }
          let deckId = m.querySelector('#mcDeck').value;
          if (deckId === '__new') {
            deckId = uid('k');
            await api.upsert('decks', { id: deckId, name, color: S.decks.length % 8, created: Date.now() });
          }
          await api.upsert('cards', { id: uid('c'), deckId, front, back, box: 0, due: 0, right: 0, wrong: 0, created: Date.now(), src: h.docId || '' });
          toast(t('cards.added'), 'cards');
          return true;
        },
      },
    ],
  });
}

function renderHlList() {
  if (!R) return;
  const host = el.querySelector('[data-r=hlHost]');
  if (!host) return;
  const list = hlFor(null).sort((a, b) => a.page - b.page || a.start - b.start);
  el.querySelector('[data-r=hlCount]').textContent = list.length;
  R.filter = R.filter || 'all';
  const shown = R.filter === 'all' ? list : list.filter((h) => h.color === R.filter);
  host.innerHTML = `<div class="hl-filter"><button class="chip sm${R.filter === 'all' ? ' on' : ''}" data-f="all">${esc(t('common.all'))}</button>
    ${COLORS.map((c) => `<button class="hc-btn sm hc-${c}${R.filter === c ? ' on' : ''}" data-f="${c}"></button>`).join('')}
    ${list.length ? `<button class="btn ghost sm" data-f="export">${ic('quote')}<span>${esc(t('study.allToNotes'))}</span></button>` : ''}</div>
    ${shown.length ? shown.map((h, i) => `<div class="hl-item hc-${h.color}" data-id="${esc(h.id)}" style="--d:${Math.min(i, 20) * 25}ms">
      <div class="hl-text">${esc(h.text)}</div>
      ${h.note ? `<div class="hl-note">${ic('note')}<span>${esc(h.note)}</span></div>` : ''}
      <div class="hl-foot"><span class="muted small">${esc(refFor(h))}</span>
        <span class="hl-acts"><button class="icon-btn sm" data-a="note" title="${esc(t('study.addNote'))}">${ic('edit')}</button>
        <button class="icon-btn sm" data-a="card" title="${esc(t('study.makeCard'))}">${ic('cards')}</button>
        <button class="icon-btn sm" data-a="quote" title="${esc(t('study.toNotes'))}">${ic('quote')}</button>
        <button class="icon-btn sm danger" data-a="del" title="${esc(t('common.delete'))}">${ic('trash')}</button></span></div></div>`).join('')
    : `<p class="muted small center">${esc(t('study.noHl'))}</p>`}`;
  host.querySelectorAll('[data-f]').forEach((b) => b.addEventListener('click', () => {
    if (b.dataset.f === 'export') {
      showPanel('notes');
      list.forEach((h) => R.notes.insertQuote(h.text, refFor(h)));
      return;
    }
    R.filter = b.dataset.f;
    renderHlList();
  }));
  host.querySelectorAll('.hl-item').forEach((it) => it.addEventListener('click', async (e) => {
    const h = store.S.highlights.find((x) => x.id === it.dataset.id);
    if (!h) return;
    const b = e.target.closest('[data-a]');
    if (!b) { jumpTo(h); return; }
    const a = b.dataset.a;
    if (a === 'note') editHlNote(h);
    else if (a === 'card') makeCard(h);
    else if (a === 'quote') { showPanel('notes'); R.notes.insertQuote(h.text, refFor(h)); }
    else if (a === 'del') { await api.remove('highlights', h.id); toast(t('study.hlDeleted'), 'trash', { label: t('common.undo'), run: () => api.upsert('highlights', h) }); }
  }));
}

async function jumpTo(h) {
  R.flash = h.id;
  if (R.kind === 'pdf') {
    goPage(h.page);
    const p = R.pages[h.page - 1];
    await renderPage(p);
    drawHl(h.page);
    const m = p.div.querySelector(`.hl[data-id="${CSS.escape(h.id)}"]`);
    if (m && !R.slides) {
      const viewer = el.querySelector('.viewer');
      viewer.scrollTo({ top: p.div.offsetTop + m.offsetTop - viewer.clientHeight / 3, behavior: 'smooth' });
    }
  } else {
    drawHl(0);
    const m = el.querySelector(`.hl[data-id="${CSS.escape(h.id)}"]`);
    if (m) m.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
  setTimeout(() => { if (R) R.flash = null; }, 1600);
}

/* ---------------- PDF Drawing ---------------- */

const saveDrawings = debounce(() => {
  if (!R) return;
  api.upsert('drawings', { id: R.id, pages: R.drawings, updated: Date.now() });
}, 500);

function toggleDraw(on) {
  if (!R) return;
  R.draw.on = !!on;
  if (R.draw.on) {
    if (R.marker) { R.marker = false; el.querySelector('[data-r=marker]').classList.remove('on'); }
    hidePop();
    window.getSelection().removeAllRanges();
  }
  el.querySelector('.reader').classList.toggle('drawing', R.draw.on);
  el.querySelector('[data-r=drawBtn]').classList.toggle('on', R.draw.on);
  el.querySelector('[data-r=drawBar]').hidden = !R.draw.on;
  if (R.draw.on) {
    if (R.kind === 'html') renderDrawLayer(0);
    else R.pages.filter((p) => p.rendered).forEach((p) => renderDrawLayer(p.n));
  }
}

function bindDrawBar() {
  const bar = el.querySelector('[data-r=drawBar]');
  bar.querySelectorAll('[data-dt]').forEach((b) => b.addEventListener('click', () => {
    R.draw.tool = b.dataset.dt;
    bar.querySelectorAll('[data-dt]').forEach((x) => x.classList.toggle('on', x === b));
    el.querySelector('.reader').dataset.dtool = R.draw.tool;
  }));
  bar.querySelectorAll('[data-dc]').forEach((b) => b.addEventListener('click', () => {
    R.draw.color = b.dataset.dc;
    if (R.draw.tool === 'eraser') {
      R.draw.tool = 'pen';
      bar.querySelectorAll('[data-dt]').forEach((x) => x.classList.toggle('on', x.dataset.dt === 'pen'));
    }
    bar.querySelectorAll('[data-dc]').forEach((x) => x.classList.toggle('on', x === b));
  }));
  bar.querySelectorAll('[data-dw]').forEach((b) => b.addEventListener('click', () => {
    R.draw.width = Number(b.dataset.dw);
    bar.querySelectorAll('[data-dw]').forEach((x) => x.classList.toggle('on', x === b));
  }));
  bar.querySelector('[data-da=undo]').addEventListener('click', undoDraw);
  bar.querySelector('[data-da=redo]').addEventListener('click', redoDraw);
  bar.querySelector('[data-da=clear]').addEventListener('click', async () => {
    const pg = R.kind === 'html' ? 0 : R.page;
    const list = R.drawings[pg] || [];
    if (!list.length) return;
    if (await confirmBox(t('draw.clearConfirm'), t('draw.clearPage'))) {
      R.draw.undo.push({ pg, prev: list.slice() });
      R.draw.redo = [];
      R.drawings[pg] = [];
      renderDrawLayer(pg);
      saveDrawings();
    }
  });
}

function drawCanvasFor(page) {
  if (!R) return null;
  if (R.kind === 'html') return el.querySelector('.doc-paper .draw-layer');
  const p = R.pages[page - 1];
  return p && p.rendered ? p.div.querySelector('.draw-layer') : null;
}

function paintStroke(ctx, s, w, h) {
  const pts = s.pts;
  if (!pts || !pts.length) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = s.color || '#ef4444';
  const baseW = (s.w || 4) * (w / 800);
  if (s.tool === 'brush') {
    ctx.globalAlpha = 0.34;
    ctx.lineWidth = Math.max(6, baseW * 3.4);
  } else {
    ctx.globalAlpha = 0.95;
    ctx.lineWidth = Math.max(1.2, baseW);
  }
  ctx.beginPath();
  if (s.tool === 'rect' && pts.length >= 2) {
    const [x0, y0] = pts[0];
    const [x1, y1] = pts[pts.length - 1];
    ctx.strokeRect(x0 * w, y0 * h, (x1 - x0) * w, (y1 - y0) * h);
  } else if (s.tool === 'line' && pts.length >= 2) {
    const [x0, y0] = pts[0];
    const [x1, y1] = pts[pts.length - 1];
    ctx.moveTo(x0 * w, y0 * h);
    ctx.lineTo(x1 * w, y1 * h);
    ctx.stroke();
  } else if (pts.length === 1) {
    ctx.fillStyle = ctx.strokeStyle;
    ctx.arc(pts[0][0] * w, pts[0][1] * h, ctx.lineWidth / 2, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.moveTo(pts[0][0] * w, pts[0][1] * h);
    for (let i = 1; i < pts.length - 1; i++) {
      const mx = ((pts[i][0] + pts[i + 1][0]) / 2) * w;
      const my = ((pts[i][1] + pts[i + 1][1]) / 2) * h;
      ctx.quadraticCurveTo(pts[i][0] * w, pts[i][1] * h, mx, my);
    }
    const last = pts[pts.length - 1];
    ctx.lineTo(last[0] * w, last[1] * h);
    ctx.stroke();
  }
  ctx.restore();
}

function renderDrawLayer(page, previewStroke) {
  const cv = drawCanvasFor(page);
  if (!cv) return;
  const host = cv.parentElement;
  const cw = host.clientWidth;
  const ch = host.clientHeight;
  if (!cw || !ch) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const pw = Math.floor(cw * dpr);
  const ph = Math.floor(ch * dpr);
  if (cv.width !== pw || cv.height !== ph) {
    cv.width = pw;
    cv.height = ph;
    cv.style.width = `${cw}px`;
    cv.style.height = `${ch}px`;
  }
  const ctx = cv.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cw, ch);
  const list = R.drawings[page] || [];
  for (const s of list) paintStroke(ctx, s, cw, ch);
  if (previewStroke) paintStroke(ctx, previewStroke, cw, ch);
}

function eraseNear(page, nx, ny) {
  const list = R.drawings[page] || [];
  if (!list.length) return false;
  const thresh = 0.018;
  const t2 = thresh * thresh;
  const kept = list.filter((s) => {
    for (const p of s.pts || []) {
      const dx = p[0] - nx;
      const dy = p[1] - ny;
      if (dx * dx + dy * dy <= t2) return false;
    }
    return true;
  });
  if (kept.length !== list.length) {
    R.draw.undo.push({ pg: page, prev: list.slice() });
    R.draw.redo = [];
    R.drawings[page] = kept;
    renderDrawLayer(page);
    saveDrawings();
    return true;
  }
  return false;
}

function onDrawDown(e) {
  if (!R || !R.draw.on || e.button !== 0) return;
  const cv = e.target.closest('.draw-layer');
  if (!cv) return;
  e.preventDefault();
  const host = cv.parentElement;
  const page = Number(host.dataset.n || 0);
  const rect = cv.getBoundingClientRect();
  const pt = (ev) => [
    clamp((ev.clientX - rect.left) / rect.width, 0, 1),
    clamp((ev.clientY - rect.top) / rect.height, 0, 1),
  ];
  const p0 = pt(e);
  if (R.draw.tool === 'eraser') {
    eraseNear(page, p0[0], p0[1]);
    const mv = (ev) => { const p = pt(ev); eraseNear(page, p[0], p[1]); };
    const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); };
    window.addEventListener('pointermove', mv);
    window.addEventListener('pointerup', up);
    return;
  }

  const stroke = { id: uid('s'), tool: R.draw.tool, color: R.draw.color, w: R.draw.width, pts: [p0] };
  let raf = 0;
  const drawSoon = () => {
    if (raf) return;
    raf = requestAnimationFrame(() => { raf = 0; renderDrawLayer(page, stroke); });
  };
  drawSoon();

  const mv = (ev) => {
    const p = pt(ev);
    const last = stroke.pts[stroke.pts.length - 1];
    if (stroke.tool === 'line' || stroke.tool === 'rect') {
      stroke.pts = [p0, p];
      drawSoon();
    } else if (Math.hypot(p[0] - last[0], p[1] - last[1]) > 0.0025) {
      stroke.pts.push(p);
      drawSoon();
    }
  };
  const up = async () => {
    window.removeEventListener('pointermove', mv);
    window.removeEventListener('pointerup', up);
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    if (!R) return;
    const prev = (R.drawings[page] || []).slice();
    R.draw.undo.push({ pg: page, prev });
    if (R.draw.undo.length > 40) R.draw.undo.shift();
    R.draw.redo = [];
    if ((stroke.tool === 'pen' || stroke.tool === 'brush') && stroke.pts.length > 6 && api.simplifyStroke) {
      try { stroke.pts = await api.simplifyStroke(stroke.pts, 0.0012); } catch (_) { /* keep raw */ }
    }
    if (!R) return;
    if (!R.drawings[page]) R.drawings[page] = [];
    R.drawings[page].push(stroke);
    renderDrawLayer(page);
    saveDrawings();
  };
  window.addEventListener('pointermove', mv);
  window.addEventListener('pointerup', up);
}

function undoDraw() {
  if (!R || !R.draw.undo.length) return;
  const step = R.draw.undo.pop();
  R.draw.redo.push({ pg: step.pg, prev: (R.drawings[step.pg] || []).slice() });
  R.drawings[step.pg] = step.prev;
  renderDrawLayer(step.pg);
  saveDrawings();
}

function redoDraw() {
  if (!R || !R.draw.redo.length) return;
  const step = R.draw.redo.pop();
  R.draw.undo.push({ pg: step.pg, prev: (R.drawings[step.pg] || []).slice() });
  R.drawings[step.pg] = step.prev;
  renderDrawLayer(step.pg);
  saveDrawings();
}

/* ---------------- Mouse Reader (Reading Guide + Read Aloud) ---------------- */

function mrOv() {
  return el && el.querySelector('[data-r=mrOv]');
}

function toggleMouseReader(on) {
  if (!R) return;
  R.mr.on = !!on;
  el.querySelector('[data-r=mrBtn]').classList.toggle('on', R.mr.on);
  el.querySelector('[data-r=mrBar]').hidden = !R.mr.on;
  const ov = mrOv();
  if (ov) {
    ov.hidden = !R.mr.on || R.mr.mode === 'off';
    ov.dataset.mode = R.mr.mode;
  }
  if (!R.mr.on) stopSpeech();
}

function bindMrBar() {
  const bar = el.querySelector('[data-r=mrBar]');
  bar.querySelectorAll('[data-mrm]').forEach((b) => b.addEventListener('click', () => {
    R.mr.mode = b.dataset.mrm;
    bar.querySelectorAll('[data-mrm]').forEach((x) => x.classList.toggle('on', x === b));
    const ov = mrOv();
    if (ov) { ov.dataset.mode = R.mr.mode; ov.hidden = !R.mr.on || R.mr.mode === 'off'; }
  }));
  bar.querySelectorAll('[data-mrh]').forEach((b) => b.addEventListener('click', () => {
    R.mr.height = Number(b.dataset.mrh);
    bar.querySelectorAll('[data-mrh]').forEach((x) => x.classList.toggle('on', x === b));
    applyMrPos();
  }));
  const ttsBtn = bar.querySelector('[data-r=mrTts]');
  ttsBtn.addEventListener('click', () => {
    R.mr.tts = !R.mr.tts;
    ttsBtn.classList.toggle('on', R.mr.tts);
    if (!R.mr.tts) stopSpeech();
    else toast(t('mr.ttsHint'), 'speaker');
  });
  bar.querySelector('[data-r=mrRate]').addEventListener('change', (e) => { R.mr.rate = Number(e.target.value) || 1; });
  bar.querySelector('[data-r=mrStop]').addEventListener('click', stopSpeech);
}

function applyMrPos() {
  if (!R || !R.mr.on || R.mr.mode === 'off') return;
  const ov = mrOv();
  if (!ov) return;
  const h = R.mr.height || 54;
  const topH = Math.max(0, R.mr.y - h / 2);
  ov.style.setProperty('--mr-y', `${topH}px`);
  ov.style.setProperty('--mr-h', `${h}px`);
}

function onViewerMouseMove(e) {
  if (!R || !R.mr.on || R.mr.mode === 'off') return;
  const viewer = el.querySelector('.viewer');
  const ov = mrOv();
  if (ov && ov.classList.contains('idle')) ov.classList.remove('idle');
  const rect = viewer.getBoundingClientRect();
  R.mr.y = e.clientY - rect.top;
  if (!R.mr.raf) {
    R.mr.raf = requestAnimationFrame(() => {
      if (R) R.mr.raf = 0;
      applyMrPos();
    });
  }
}

function onViewerMouseLeave() {
  if (!R || !R.mr.on) return;
  const ov = mrOv();
  if (ov) ov.classList.add('idle');
}

function onViewerClick(e) {
  if (!R || !R.mr.on || !R.mr.tts || R.draw.on) return;
  const sel = window.getSelection();
  if (sel && !sel.isCollapsed) return;
  const span = e.target.closest('.textLayer span, .doc-html p, .doc-html li, .doc-html h1, .doc-html h2, .doc-html h3, .doc-html td');
  if (!span) return;
  // Gather the full visual line in PDF textLayer so reading sounds natural
  let text = '';
  if (span.closest('.textLayer')) {
    const sr = span.getBoundingClientRect();
    const all = [...span.closest('.textLayer').querySelectorAll('span')];
    const line = all.filter((s) => Math.abs(s.getBoundingClientRect().top - sr.top) < Math.max(10, sr.height * 0.65));
    text = line.map((s) => s.textContent).join(' ').replace(/\s+/g, ' ').trim();
  } else {
    text = (span.textContent || '').replace(/\s+/g, ' ').trim();
  }
  if (text) speakText(text);
}

function speakText(text) {
  if (!('speechSynthesis' in window) || !text) return;
  stopSpeech();
  const u = new SpeechSynthesisUtterance(text.slice(0, 2000));
  u.rate = (R && R.mr && R.mr.rate) || 1;
  const stopBtn = el && el.querySelector('[data-r=mrStop]');
  if (stopBtn) stopBtn.hidden = false;
  if (R) R.mr.speaking = true;
  u.onend = u.onerror = () => {
    if (R) R.mr.speaking = false;
    const sb = el && el.querySelector('[data-r=mrStop]');
    if (sb) sb.hidden = true;
  };
  window.speechSynthesis.speak(u);
}

function stopSpeech() {
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  if (R) R.mr.speaking = false;
  const sb = el && el.querySelector('[data-r=mrStop]');
  if (sb) sb.hidden = true;
}

/* ---------------- study time ---------------- */

function studyTick(now) {
  if (!R) return;
  const active = document.hasFocus() && !document.hidden && now - R.lastActive < 3 * FT.MIN;
  if (active) R.studyAcc += now - (R.lastTick || now);
  R.lastTick = now;
  if (R.studyAcc - (R.studySaved || 0) > 30000) flushStudy();
  updateStudied();
}

function flushStudy() {
  if (!R || !R.studyAcc || R.studyAcc === R.studySaved) return;
  R.studySaved = R.studyAcc;
  api.upsert('docs', { id: R.id, studyMs: R.studyBase + R.studyAcc });
}

function updateStudied() {
  const s = el && el.querySelector('[data-r=studied] span');
  if (s && R) s.textContent = FT.fmtDur(R.studyBase + R.studyAcc);
}

/* ================================================================== */

function render() {
  if (!el) return;
  if (R) {
    updateDoneBtn();
    // keep the reader as it is; just refresh highlights when they change
    const sig = hlFor(null).map((h) => `${h.id}${h.color}${h.note}`).join('|');
    if (sig !== R.hlSig) {
      R.hlSig = sig;
      drawAllHl();
      renderHlList();
      R.fresh = null;
    }
    return;
  }
  if (isEditing() && el.querySelector('.nb-edit')) return;
  renderLibrary();
}

function onKey(e) {
  if (!R || isEditing() || document.querySelector('.modal-wrap')) return;
  if (e.key === 'Escape') { hidePop(); stopSpeech(); return; }
  if (R.draw.on && e.ctrlKey && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) redoDraw(); else undoDraw(); return; }
  if (R.draw.on && e.ctrlKey && e.key.toLowerCase() === 'y') { e.preventDefault(); redoDraw(); return; }
  if (e.ctrlKey && (e.key === '=' || e.key === '+')) { e.preventDefault(); setZoom((R.zoomNow || 1) * 1.15); }
  else if (e.ctrlKey && e.key === '-') { e.preventDefault(); setZoom((R.zoomNow || 1) / 1.15); }
  else if (e.ctrlKey && e.key === '0') { e.preventDefault(); R.fit = true; relayout(); }
  else if (R.kind === 'pdf' && (e.key === 'ArrowRight' || e.key === 'PageDown' || (R.slides && (e.key === ' ' || e.key === 'ArrowDown')))) {
    if (R.slides || e.key === 'PageDown') { e.preventDefault(); goPage(R.page + 1); }
  } else if (R.kind === 'pdf' && (e.key === 'ArrowLeft' || e.key === 'PageUp' || (R.slides && e.key === 'ArrowUp'))) {
    if (R.slides || e.key === 'PageUp') { e.preventDefault(); goPage(R.page - 1); }
  } else if (e.key.toLowerCase() === 'h' && !e.ctrlKey) {
    const info = selectionInfo();
    if (info) addHighlight(info, R.hlColor);
  }
}

let resizeT = null;
function onResize() {
  clearTimeout(resizeT);
  resizeT = setTimeout(() => { if (R) relayout(); }, 120);
}
function onActivity() { if (R) R.lastActive = Date.now(); }

export default {
  enter(root, arg) {
    el = root;
    el.addEventListener('dragover', onDragOver);
    el.addEventListener('dragleave', onDragLeave);
    el.addEventListener('drop', onDrop);
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', onResize);
    window.addEventListener('mousemove', onActivity, { passive: true });
    window.addEventListener('keydown', onActivity);
    if (arg && store.S.docs.find((d) => d.id === arg)) openDoc(arg);
    else render();
  },
  render,
  tick(now) { studyTick(now); },
  leave() {
    closeReader();
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('resize', onResize);
    window.removeEventListener('mousemove', onActivity);
    window.removeEventListener('keydown', onActivity);
    el = null;
  },
};

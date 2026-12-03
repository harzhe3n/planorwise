// Flashcards: decks (styled like the widget), cards, import, and a study
// session with flip animation and spaced repetition (Leitner boxes).
import { t, ic, esc, FT, store, modal, prompt, confirmBox, toast, emptyState, uid, isEditing } from '../core.js';
import { renderMap, mapBusy, leaveMap } from './cardmap.js';

const DAYS = [0, 1, 3, 7, 14, 30, 60, 120];

let el = null;
let deckId = null; // open deck
let query = '';
let session = null; // { deckId, queue, i, flipped, right, wrong, total, start, title }
let tab = 'decks'; // decks | map

function tabsHtml() {
  return `<div class="seg tabs">
    <button class="seg-b${tab === 'decks' ? ' on' : ''}" data-ctab="decks">${ic('cards')}${esc(t('map.decksTab'))}<span class="count">${store.S.decks.length}</span></button>
    <button class="seg-b${tab === 'map' ? ' on' : ''}" data-ctab="map">${ic('layers')}${esc(t('map.tab'))}<span class="count">${store.S.maps.length}</span></button></div>`;
}

function bindTabs() {
  el.querySelectorAll('[data-ctab]').forEach((b) => b.addEventListener('click', () => {
    if (tab === b.dataset.ctab) return;
    tab = b.dataset.ctab;
    deckId = null;
    el.innerHTML = '';
    render();
  }));
}

function renderMapTab() {
  if (mapBusy()) return;
  let host = el.querySelector('.cmap-host');
  if (!host) {
    el.innerHTML = `<header class="page-head"><div><h1>${esc(t('nav.cards'))}</h1><p class="muted">${esc(t('map.sub'))}</p></div></header>${tabsHtml()}<div class="cmap-host"></div>`;
    bindTabs();
    host = el.querySelector('.cmap-host');
  }
  el.querySelectorAll('[data-ctab] .count').forEach((c, i) => { c.textContent = i ? store.S.maps.length : store.S.decks.length; });
  renderMap(host, { onStudy: (ids, name) => startSession(null, true, ids, name) });
}

function deckStats(id, now = Date.now()) {
  const cards = store.S.cards.filter((c) => c.deckId === id);
  const due = cards.filter((c) => (c.due || 0) <= now).length;
  const learned = cards.filter((c) => (c.box || 0) >= 3).length;
  return { cards, total: cards.length, due, learned };
}

function nextDue(card, grade, now) {
  const box = card.box || 0;
  if (grade === 0) return { box: 0, due: now + FT.MIN };
  if (grade === 1) { const b = Math.max(1, box); return { box: b, due: now + Math.max(0.5, DAYS[b] / 2) * FT.DAY }; }
  const b = Math.min(DAYS.length - 1, box + (grade === 3 ? 2 : 1));
  return { box: b, due: now + DAYS[b] * FT.DAY };
}

function whenLabel(ms) {
  if (ms < FT.HOUR) return t('cards.inMin', { n: Math.max(1, Math.round(ms / FT.MIN)) });
  if (ms < FT.DAY) return t('cards.inHours', { n: Math.round(ms / FT.HOUR) });
  return t('cards.inDays', { n: Math.round(ms / FT.DAY) });
}

/* ------------------------------------------------------------------ */

function render() {
  if (!el) return;
  if (session) return; // the study screen manages itself
  if (tab === 'map') { renderMapTab(); return; }
  const S = store.S;
  if (deckId && !S.decks.find((d) => d.id === deckId)) deckId = null;
  if (deckId) { renderDeck(); return; }
  const now = Date.now();
  const decks = S.decks.slice().sort((a, b) => (b.created || 0) - (a.created || 0));
  const dueAll = S.cards.filter((c) => (c.due || 0) <= now).length;
  el.innerHTML = `
    <header class="page-head"><div><h1>${esc(t('nav.cards'))}</h1><p class="muted">${esc(t('cards.sub'))}</p></div>
      <div class="head-btns">${dueAll ? `<button class="btn" id="studyAll">${ic('play')}<span>${esc(t('cards.studyAll', { n: dueAll }))}</span></button>` : ''}
      <button class="btn primary" id="newDeck">${ic('plus')}<span>${esc(t('cards.newDeck'))}</span></button></div></header>
    ${tabsHtml()}
    ${decks.length ? `<div class="deck-grid">${decks.map((d, i) => {
      const st = deckStats(d.id, now);
      const color = `var(--s${(d.color || 0) % 8})`;
      return `<div class="deck" data-id="${esc(d.id)}" style="--dc:${color};--d:${i * 40}ms">
        <div class="deck-left">
          <span class="deck-top"><i class="dot"></i>${esc(t('cards.deck'))}</span>
          <div class="deck-digits"><div class="row"><b>${st.due}</b><span>${esc(t('cards.dueUnit'))}</span></div>
            <div class="row"><b>${st.total}</b><span>${esc(t('cards.cardsUnit'))}</span></div></div>
          <div class="deck-learn"><i style="width:${st.total ? ((st.learned / st.total) * 100).toFixed(1) : 0}%"></i></div>
        </div>
        <div class="deck-right">
          <div class="deck-panel info"><div class="deck-name" title="${esc(d.name)}">${esc(d.name)}</div>
            <button class="deck-pill" data-a="study" ${st.total ? '' : 'disabled'}>${ic('play')}<span>${esc(st.due ? t('cards.study') : t('cards.practice'))}</span></button></div>
          <div class="deck-panel ctrls">
            <button data-a="add" title="${esc(t('cards.add'))}">${ic('plus')}</button>
            <button data-a="open" title="${esc(t('cards.browse'))}">${ic('layers')}</button>
            <button data-a="more" title="${esc(t('common.edit'))}">${ic('moreV')}</button>
          </div>
        </div></div>`;
    }).join('')}</div>` : emptyState('cards', t('cards.emptyTitle'), t('cards.emptyText'), `<button class="btn primary" id="newDeck2">${ic('plus')}<span>${esc(t('cards.newDeck'))}</span></button>`)}`;

  bindTabs();
  const nd = () => newDeck();
  el.querySelector('#newDeck').addEventListener('click', nd);
  const n2 = el.querySelector('#newDeck2');
  if (n2) n2.addEventListener('click', nd);
  const sa = el.querySelector('#studyAll');
  if (sa) sa.addEventListener('click', () => startSession(null, false));
  el.querySelectorAll('.deck').forEach((c) => c.addEventListener('click', (e) => {
    const id = c.dataset.id;
    const b = e.target.closest('[data-a]');
    const a = b ? b.dataset.a : 'open';
    if (a === 'study') { const st = deckStats(id); startSession(id, !st.due); }
    else if (a === 'add') editCard(null, id);
    else if (a === 'more') deckMenu(id);
    else { deckId = id; query = ''; render(); }
  }));
}

function renderDeck() {
  const d = store.S.decks.find((x) => x.id === deckId);
  const now = Date.now();
  const st = deckStats(d.id, now);
  const q = query.toLowerCase();
  const list = st.cards.filter((c) => !q || c.front.toLowerCase().includes(q) || c.back.toLowerCase().includes(q))
    .sort((a, b) => (b.created || 0) - (a.created || 0));
  el.innerHTML = `
    <header class="page-head"><div class="with-back"><button class="icon-btn" id="back">${ic('chevL', 'flip-rtl')}</button>
      <div><h1>${esc(d.name)}</h1><p class="muted">${esc(t('cards.deckLine', { n: st.total, d: st.due, l: st.learned }))}</p></div></div>
      <div class="head-btns">
        <button class="btn" id="import">${ic('upload')}<span>${esc(t('cards.import'))}</span></button>
        <button class="btn" id="add">${ic('plus')}<span>${esc(t('cards.add'))}</span></button>
        <button class="btn primary" id="study" ${st.total ? '' : 'disabled'}>${ic('play')}<span>${esc(st.due ? t('cards.studyN', { n: st.due }) : t('cards.practice'))}</span></button></div></header>
    <div class="box-strip">${DAYS.map((_, b) => {
      const n = st.cards.filter((c) => (c.box || 0) === b).length;
      return `<div class="box-col" data-tip="${esc(`<b>${esc(t('cards.box', { n: b }))}</b><div>${esc(b ? t('cards.everyDays', { n: DAYS[b] }) : t('cards.newBox'))}</div>`)}">
        <i style="height:${st.total ? Math.max(4, (n / st.total) * 100) : 4}%"></i><b>${n}</b><small>${b}</small></div>`;
    }).join('')}</div>
    <div class="list-tools"><label class="search">${ic('search')}<input id="q" placeholder="${esc(t('common.search'))}" value="${esc(query)}"></label></div>
    ${list.length ? `<div class="card-list">${list.map((c, i) => `<div class="fc-row" data-id="${esc(c.id)}" style="--d:${Math.min(i, 30) * 20}ms">
      <div class="fc-front">${esc(c.front)}</div><div class="fc-back muted">${esc(c.back)}</div>
      <div class="fc-meta"><span class="lvl">${Array.from({ length: 5 }, (_, k) => `<i class="${k < Math.min(5, c.box || 0) ? 'on' : ''}"></i>`).join('')}</span>
        <small class="muted">${(c.due || 0) <= now ? esc(t('cards.dueNow')) : esc(whenLabel(c.due - now))}</small>
        <button class="icon-btn sm" data-a="edit" title="${esc(t('common.edit'))}">${ic('edit')}</button>
        <button class="icon-btn sm danger" data-a="del" title="${esc(t('common.delete'))}">${ic('trash')}</button></div></div>`).join('')}</div>`
    : emptyState('cards', t('cards.noCards'), t('cards.noCardsText'))}`;

  el.querySelector('#back').addEventListener('click', () => { deckId = null; render(); });
  el.querySelector('#add').addEventListener('click', () => editCard(null, d.id));
  el.querySelector('#import').addEventListener('click', () => importCards(d.id));
  el.querySelector('#study').addEventListener('click', () => startSession(d.id, !st.due));
  const qi = el.querySelector('#q');
  qi.addEventListener('input', () => {
    query = qi.value;
    const pos = qi.selectionStart;
    renderDeck();
    const n = el.querySelector('#q');
    n.focus();
    n.setSelectionRange(pos, pos);
  });
  el.querySelectorAll('.fc-row').forEach((r) => r.addEventListener('click', async (e) => {
    const c = store.S.cards.find((x) => x.id === r.dataset.id);
    const b = e.target.closest('[data-a]');
    if (b && b.dataset.a === 'del') {
      await api.remove('cards', c.id);
      toast(t('cards.deleted'), 'trash', { label: t('common.undo'), run: () => api.upsert('cards', c) });
    } else {
      editCard(c, c.deckId);
    }
  }));
}

/* ------------------------------------------------------------------ */

async function newDeck() {
  const name = await prompt(t('cards.newDeck'), '', { icon: 'cards', placeholder: t('cards.deckPh'), ok: t('plan.create') });
  if (!name) return;
  const id = uid('k');
  await api.upsert('decks', { id, name, color: store.S.decks.length % 8, created: Date.now() });
  deckId = id;
  render();
}

function deckMenu(id) {
  const d = store.S.decks.find((x) => x.id === id);
  const body = document.createElement('div');
  body.innerHTML = `<label class="field"><span>${esc(t('common.name'))}</span><input class="input" id="dn" maxlength="60" value="${esc(d.name)}"></label>
    <div class="field"><span>${esc(t('common.color'))}</span><div class="color-dots">${Array.from({ length: 8 }, (_, i) => `<button class="cdot${(d.color || 0) % 8 === i ? ' on' : ''}" data-color="${i}" style="background:var(--s${i})"></button>`).join('')}</div></div>
    <button class="btn ghost sm" id="resetDeck">${ic('refresh')}<span>${esc(t('cards.reset'))}</span></button>`;
  let color = d.color || 0;
  body.querySelectorAll('[data-color]').forEach((b) => b.addEventListener('click', () => {
    color = Number(b.dataset.color);
    body.querySelectorAll('[data-color]').forEach((x) => x.classList.toggle('on', x === b));
  }));
  const m = modal({
    title: t('cards.editDeck'),
    icon: 'cards',
    body,
    actions: [
      { label: t('common.delete'), kind: 'danger ghost', icon: 'trash', onClick: async () => {
        if (await confirmBox(t('cards.deleteDeck', { name: d.name, n: deckStats(id).total }))) { await api.remove('decks', id); if (deckId === id) deckId = null; return true; }
        return false;
      } },
      { label: t('common.save'), kind: 'primary', submit: true, onClick: (mm) => { api.upsert('decks', { ...d, name: mm.querySelector('#dn').value.trim() || d.name, color }); } },
    ],
  });
  body.querySelector('#resetDeck').addEventListener('click', async () => {
    m.close();
    const cards = deckStats(id).cards.map((c) => ({ ...c, box: 0, due: 0 }));
    await api.upsertMany('cards', cards);
    toast(t('cards.resetDone'), 'refresh');
  });
}

function editCard(card, dId) {
  const body = document.createElement('div');
  body.innerHTML = `<label class="field"><span>${esc(t('cards.front'))}</span><textarea class="input" id="cf" rows="3" placeholder="${esc(t('cards.frontPh'))}"></textarea></label>
    <label class="field"><span>${esc(t('cards.back'))}</span><textarea class="input" id="cb" rows="4" placeholder="${esc(t('cards.backPh'))}"></textarea></label>
    ${card ? '' : `<label class="check"><input type="checkbox" id="more" checked><span>${esc(t('cards.addMore'))}</span></label>`}`;
  body.querySelector('#cf').value = card ? card.front : '';
  body.querySelector('#cb').value = card ? card.back : '';
  const save = async (m) => {
    const front = m.querySelector('#cf').value.trim();
    const back = m.querySelector('#cb').value.trim();
    if (!front || !back) { m.querySelector(front ? '#cb' : '#cf').focus(); return false; }
    await api.upsert('cards', card ? { ...card, front, back } : { id: uid('c'), deckId: dId, front, back, box: 0, due: 0, right: 0, wrong: 0, created: Date.now() });
    if (!card && m.querySelector('#more').checked) {
      m.querySelector('#cf').value = '';
      m.querySelector('#cb').value = '';
      m.querySelector('#cf').focus();
      toast(t('cards.added'), 'cards');
      return false;
    }
    return true;
  };
  const m = modal({
    title: card ? t('cards.editCard') : t('cards.add'),
    icon: 'cards',
    body,
    actions: [
      { label: t('common.cancel'), kind: 'ghost' },
      { label: card ? t('common.save') : t('cards.add'), kind: 'primary', icon: card ? 'check' : 'plus', onClick: save },
    ],
  });
  m.el.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.ctrlKey) { e.preventDefault(); m.el.querySelector('.btn.primary').click(); }
  });
}

function parseLines(text) {
  const out = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const seps = ['\t', ' | ', '|', ';', ' - ', ' = ', ':'];
    const sep = seps.find((s) => line.includes(s));
    if (!sep) continue;
    const i = line.indexOf(sep);
    const front = line.slice(0, i).trim();
    const back = line.slice(i + sep.length).trim();
    if (front && back) out.push({ front, back });
  }
  return out;
}

function importCards(dId) {
  const body = document.createElement('div');
  body.innerHTML = `<p class="muted small">${esc(t('cards.importHelp'))}</p>
    <textarea class="input mono" id="imp" rows="10" placeholder="${esc(t('cards.importPh'))}"></textarea>
    <p class="muted small" id="impCount"></p>`;
  const ta = body.querySelector('#imp');
  ta.addEventListener('input', () => { body.querySelector('#impCount').textContent = t('cards.importCount', { n: parseLines(ta.value).length }); });
  modal({
    title: t('cards.import'),
    icon: 'upload',
    wide: true,
    body,
    actions: [
      { label: t('common.cancel'), kind: 'ghost' },
      { label: t('cards.import'), kind: 'primary', icon: 'upload', onClick: async () => {
        const rows = parseLines(ta.value);
        if (!rows.length) { ta.focus(); return false; }
        const now = Date.now();
        await api.upsertMany('cards', rows.map((r, i) => ({ id: uid('c') + i, deckId: dId, ...r, box: 0, due: 0, right: 0, wrong: 0, created: now + i })));
        toast(t('cards.imported', { n: rows.length }), 'cards');
        return true;
      } },
    ],
  });
}

/* ------------------------------------------------------------------ */
/* Study session                                                       */
/* ------------------------------------------------------------------ */

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

function startSession(dId, all, ids, title) {
  const now = Date.now();
  const only = ids ? new Set(ids) : null;
  let cards = store.S.cards.filter((c) => (!dId || c.deckId === dId) && (!only || only.has(c.id)));
  if (!all) cards = cards.filter((c) => (c.due || 0) <= now);
  if (!cards.length) { toast(t('cards.nothingDue'), 'info'); return; }
  session = { deckId: dId, queue: shuffle(cards.map((c) => c.id)), i: 0, flipped: false, right: 0, wrong: 0, total: cards.length, start: now, done: new Set(), title: title || '' };
  drawSession();
}

function drawSession() {
  const s = session;
  const deck = s.deckId ? store.S.decks.find((d) => d.id === s.deckId) : null;
  if (s.i >= s.queue.length) { drawSummary(); return; }
  const card = store.S.cards.find((c) => c.id === s.queue[s.i]);
  if (!card) { s.i++; drawSession(); return; }
  const now = Date.now();
  const grades = [0, 1, 2, 3].map((g) => whenLabel(nextDue(card, g, now).due - now));
  const progress = s.done.size / s.total;
  el.innerHTML = `
    <div class="study-screen">
      <div class="ss-top">
        <button class="icon-btn" id="ssClose" title="${esc(t('common.close'))}">${ic('close')}</button>
        <div class="ss-prog"><i style="width:${(progress * 100).toFixed(1)}%"></i></div>
        <span class="muted">${s.done.size} / ${s.total}</span>
      </div>
      <div class="ss-deck muted">${esc(s.title || (deck ? deck.name : t('cards.allDecks')))}</div>
      <div class="flashcard${s.flipped ? ' flipped' : ''}" id="fc" tabindex="0">
        <div class="fc-inner">
          <div class="fc-face front"><span class="fc-label">${esc(t('cards.front'))}</span><div class="fc-text"></div><span class="fc-hint">${ic('flip')}${esc(t('cards.tapFlip'))}</span></div>
          <div class="fc-face back"><span class="fc-label">${esc(t('cards.back'))}</span><div class="fc-text"></div></div>
        </div>
      </div>
      <div class="grades${s.flipped ? ' show' : ''}">
        ${[['again', 'bad'], ['hard', 'warn'], ['good', 'good'], ['easy', 'easy']].map(([k, cls], g) => `<button class="grade ${cls}" data-g="${g}"><b>${esc(t(`cards.${k}`))}</b><small>${esc(grades[g])}</small><kbd>${g + 1}</kbd></button>`).join('')}
      </div>
      <p class="muted small center">${esc(t('cards.keysHint'))}</p>
    </div>`;
  el.querySelector('.front .fc-text').textContent = card.front;
  el.querySelector('.back .fc-text').textContent = card.back;
  el.querySelector('#ssClose').addEventListener('click', () => { session = null; render(); });
  el.querySelector('#fc').addEventListener('click', flip);
  el.querySelectorAll('[data-g]').forEach((b) => b.addEventListener('click', () => grade(Number(b.dataset.g))));
}

function flip() {
  if (!session) return;
  session.flipped = !session.flipped;
  el.querySelector('#fc').classList.toggle('flipped', session.flipped);
  el.querySelector('.grades').classList.toggle('show', session.flipped);
}

async function grade(g) {
  const s = session;
  if (!s || !s.flipped) return;
  const card = store.S.cards.find((c) => c.id === s.queue[s.i]);
  const now = Date.now();
  const nd = nextDue(card, g, now);
  const fc = el.querySelector('#fc');
  fc.classList.add(g === 0 ? 'out-left' : 'out-right');
  if (g === 0) { s.wrong++; s.queue.push(card.id); } else { s.right++; s.done.add(card.id); }
  api.upsert('cards', { ...card, ...nd, last: now, right: (card.right || 0) + (g ? 1 : 0), wrong: (card.wrong || 0) + (g ? 0 : 1) });
  await new Promise((r) => setTimeout(r, 260));
  if (!session) return;
  s.i++;
  s.flipped = false;
  drawSession();
}

function drawSummary() {
  const s = session;
  const mins = Math.max(1, Math.round((Date.now() - s.start) / FT.MIN));
  const acc = s.right + s.wrong ? s.right / (s.right + s.wrong) : 0;
  el.innerHTML = `<div class="study-screen done">
    <div class="confetti">${Array.from({ length: 36 }, (_, i) => `<i style="--x:${Math.round(Math.random() * 100)}%;--r:${Math.round(Math.random() * 360)}deg;--t:${(0.8 + Math.random() * 1.6).toFixed(2)}s;--c:var(--s${i % 8});--dl:${(Math.random() * 0.4).toFixed(2)}s"></i>`).join('')}</div>
    <div class="done-ic">${ic('trophy')}</div>
    <h1>${esc(t('cards.doneTitle'))}</h1>
    <p class="muted">${esc(t('cards.doneText', { n: s.done.size, m: mins }))}</p>
    <div class="kv-grid three"><div><small>${esc(t('cards.right'))}</small><b>${s.right}</b></div><div><small>${esc(t('cards.wrong'))}</small><b>${s.wrong}</b></div><div><small>${esc(t('cards.accuracy'))}</small><b>${FT.pct(acc)}</b></div></div>
    <button class="btn primary" id="ssDone">${ic('check')}<span>${esc(t('common.done'))}</span></button></div>`;
  el.querySelector('#ssDone').addEventListener('click', () => { session = null; render(); });
}

function onKey(e) {
  if (!session || isEditing() || document.querySelector('.modal-wrap')) return;
  if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (session.i < session.queue.length) flip(); }
  else if (['1', '2', '3', '4'].includes(e.key)) grade(Number(e.key) - 1);
  else if (e.key === 'Escape') { session = null; render(); }
}

export default {
  enter(root, arg) {
    el = root;
    if (arg && store.S.decks.find((d) => d.id === arg)) deckId = arg;
    window.addEventListener('keydown', onKey);
    render();
  },
  render,
  leave() {
    window.removeEventListener('keydown', onKey);
    session = null;
    leaveMap();
    el = null;
  },
};

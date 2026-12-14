// Planner: organized, responsive grid planner with search/filter/sort,
// brush tools (Done / In progress / Erase), row & column quick-toggle,
// live ResizeObserver cell sizing, and optional focus-time auto-fill.
import { t, ic, esc, FT, store, modal, prompt, confirmBox, toast, ring, clamp, emptyState, uid } from '../core.js';

let el = null;
let selId = null;
let painting = null; // { value, changed }
let brush = 2; // 2 = done, 1 = half, 0 = erase
let q = '';
let filter = 'all'; // all | active | done | timed
let sortBy = 'recent'; // recent | progress | deadline
let showOpts = false;
let gridRO = null;

const TEMPLATES = {
  blank: { rows: 5, cols: 8 },
  course: { rows: 10, cols: 4, colLabels: ['plan.tpl.read', 'plan.tpl.notes', 'plan.tpl.practice', 'plan.tpl.review'], rowPrefix: 'plan.tpl.chapter' },
  habit: { rows: 4, cols: 7, weekdays: true, rowPrefix: 'plan.tpl.week' },
  exam: { rows: 5, cols: 6, rowPrefix: 'plan.tpl.subject', colPrefix: 'plan.tpl.unit' },
  hours: { rows: 10, cols: 10, mode: 'time', cellMin: 30 },
};

export function taskFocusSince(task, since) {
  if (!task) return 0;
  const now = Date.now();
  let ms = 0;
  for (const g of store.segs(now)) {
    if (g.t === 'focus' && g.task === task && g.e > since) ms += g.e - Math.max(g.s, since);
  }
  return ms;
}

export function planStats(p) {
  const total = Math.max(1, p.rows * p.cols);
  let done = 0;
  let half = 0;
  if (p.mode === 'time') {
    done = Math.min(total, Math.floor(taskFocusSince(p.task, p.since || p.created || 0) / ((p.cellMin || 30) * FT.MIN)));
  } else {
    for (const c of p.cells || []) { if (c === 2) done++; else if (c === 1) half++; }
  }
  const score = done + half * 0.5;
  return { total, done, half, left: total - done, pct: Math.min(1, score / total) };
}

function cellsFor(p) {
  const n = p.rows * p.cols;
  const cells = (p.cells || []).slice(0, n);
  while (cells.length < n) cells.push(0);
  if (p.mode === 'time') {
    const st = planStats(p);
    return cells.map((_, i) => (i < st.done ? 2 : 0));
  }
  return cells;
}

function resize(p, rows, cols) {
  rows = clamp(Math.round(rows), 1, 60);
  cols = clamp(Math.round(cols), 1, 40);
  const old = p.cells || [];
  const cells = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) cells.push(r < p.rows && c < p.cols ? old[r * p.cols + c] || 0 : 0);
  }
  const rowLabels = (p.rowLabels || []).slice(0, rows);
  const colLabels = (p.colLabels || []).slice(0, cols);
  return { ...p, rows, cols, cells, rowLabels, colLabels };
}

function save(p) {
  return api.upsert('plans', { ...p, updated: Date.now() });
}

/* ------------------------------------------------------------------ */

function thumb(p) {
  const cells = cellsFor(p);
  const color = `var(--s${(p.color || 0) % 8})`;
  return `<div class="thumb" style="grid-template-columns:repeat(${p.cols},1fr);--c:${color}">${cells.map((c) => `<i class="v${c}"></i>`).join('')}</div>`;
}

function filteredPlans(all) {
  const qq = q.trim().toLowerCase();
  const list = all.filter((x) => {
    if (qq && !x.name.toLowerCase().includes(qq) && !(x.task || '').toLowerCase().includes(qq)) return false;
    const st = planStats(x);
    if (filter === 'active') return st.pct < 1;
    if (filter === 'done') return st.pct >= 1;
    if (filter === 'timed') return x.mode === 'time';
    return true;
  });
  return list.sort((a, b) => {
    if (sortBy === 'progress') return planStats(b).pct - planStats(a).pct;
    if (sortBy === 'deadline') {
      const da = a.deadline || Number.MAX_SAFE_INTEGER;
      const db = b.deadline || Number.MAX_SAFE_INTEGER;
      return da - db;
    }
    return (b.updated || b.created || 0) - (a.updated || a.created || 0);
  });
}

function render() {
  if (!el) return;
  if (gridRO) { gridRO.disconnect(); gridRO = null; }
  const S = store.S;
  const all = S.plans.slice();
  const plans = filteredPlans(all);
  if (!all.find((p) => p.id === selId)) selId = plans.length ? plans[0].id : (all.length ? all[0].id : null);
  else if (plans.length && !plans.find((p) => p.id === selId) && q) selId = plans[0].id;
  const p = all.find((x) => x.id === selId);

  const donePlans = all.filter((x) => planStats(x).pct >= 1).length;
  const avgPct = all.length ? all.reduce((acc, x) => acc + planStats(x).pct, 0) / all.length : 0;

  el.innerHTML = `
    <header class="page-head">
      <div><h1>${esc(t('nav.planner'))}</h1><p class="muted">${esc(t('plan.sub'))}</p></div>
      <div class="head-btns">
        ${all.length ? `<span class="pill-info">${ic('target')}${esc(t('plan.overview', { d: donePlans, n: all.length, p: FT.pct(avgPct) }))}</span>` : ''}
        <button class="btn primary" id="newPlan">${ic('plus')}<span>${esc(t('plan.new'))}</span></button>
      </div>
    </header>
    ${all.length ? `<div class="planner">
      <aside class="plan-side card">
        <div class="pl-side-tools">
          <label class="search sm">${ic('search')}<input class="input" id="plQ" placeholder="${esc(t('common.search'))}" value="${esc(q)}"></label>
          <select class="input sm" id="plSort" title="${esc(t('plan.sort'))}">
            <option value="recent" ${sortBy === 'recent' ? 'selected' : ''}>${esc(t('plan.sortRecent'))}</option>
            <option value="progress" ${sortBy === 'progress' ? 'selected' : ''}>${esc(t('plan.sortProgress'))}</option>
            <option value="deadline" ${sortBy === 'deadline' ? 'selected' : ''}>${esc(t('plan.sortDeadline'))}</option>
          </select>
        </div>
        <div class="pl-filters">
          ${['all', 'active', 'done', 'timed'].map((f) => `<button class="chip sm${filter === f ? ' on' : ''}" data-pf="${f}">${esc(t(`plan.filter.${f}`))}</button>`).join('')}
        </div>
        <div class="plan-list">${plans.length ? plans.map((x, i) => {
          const st = planStats(x);
          const col = `var(--s${(x.color || 0) % 8})`;
          const days = x.deadline ? Math.ceil((x.deadline - Date.now()) / FT.DAY) : null;
          return `<button class="plan-item${x.id === selId ? ' on' : ''}${st.pct >= 1 ? ' done' : ''}" data-id="${esc(x.id)}" style="--d:${Math.min(i, 12) * 20}ms;--pc:${col}">
            ${thumb(x)}
            <div class="pi-text">
              <b>${esc(x.name)}</b>
              <div class="pi-bar"><i style="width:${(st.pct * 100).toFixed(1)}%"></i></div>
              <small class="muted">${esc(t('plan.cellsDone', { n: st.done, m: st.total }))}${days != null ? ` · ${days >= 0 ? `${days}d` : '!'}` : ''}</small>
            </div>
            <span class="pi-pct" style="color:${col}">${FT.pct(st.pct)}</span>
          </button>`;
        }).join('') : `<p class="muted small center" style="padding:18px 8px">${esc(t('map.noMatch'))}</p>`}</div>
      </aside>
      <div class="plan-edit">${p ? editor(p) : ''}</div>
    </div>` : emptyState('grid', t('plan.emptyTitle'), t('plan.emptyText'), `<button class="btn primary" id="newPlan2">${ic('plus')}<span>${esc(t('plan.new'))}</span></button>`)}`;

  el.querySelector('#newPlan').addEventListener('click', newPlan);
  const n2 = el.querySelector('#newPlan2');
  if (n2) n2.addEventListener('click', newPlan);

  const qi = el.querySelector('#plQ');
  if (qi) {
    qi.addEventListener('input', () => {
      q = qi.value;
      render();
      const n = el && el.querySelector('#plQ');
      if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); }
    });
  }
  const sr = el.querySelector('#plSort');
  if (sr) sr.addEventListener('change', (e) => { sortBy = e.target.value; render(); });
  el.querySelectorAll('[data-pf]').forEach((b) => b.addEventListener('click', () => { filter = b.dataset.pf; render(); }));
  el.querySelectorAll('.plan-item').forEach((b) => b.addEventListener('click', () => { selId = b.dataset.id; render(); }));
  if (p) bindEditor(p);
}

function editor(p) {
  const st = planStats(p);
  const cells = cellsFor(p);
  const color = `var(--s${(p.color || 0) % 8})`;
  const now = Date.now();
  let deadline = '';
  if (p.deadline) {
    const days = Math.ceil((p.deadline - now) / FT.DAY);
    deadline = days >= 0
      ? `<span class="pill-info">${ic('calendar')}${esc(t('plan.daysLeft', { n: days }))} · ${esc(t('plan.perDay', { n: days > 0 ? Math.ceil(st.left / days) : st.left }))}</span>`
      : `<span class="pill-info bad">${ic('warn')}${esc(t('plan.overdue'))}</span>`;
  }
  const timeMode = p.mode === 'time';
  const tasks = store.S.tasks.filter((x) => !x.archived || x.name === p.task);
  const dl = p.deadline ? new Date(p.deadline) : null;
  const dlVal = dl ? `${dl.getFullYear()}-${FT.pad(dl.getMonth() + 1)}-${FT.pad(dl.getDate())}` : '';

  const head = Array.from({ length: p.cols }, (_, c) => {
    const label = (p.colLabels || [])[c] || String(c + 1);
    return `<button class="gh" data-col="${c}" title="${esc(`${label} — ${t('plan.headerTip')}`)}">${esc(label)}</button>`;
  }).join('');

  let grid = `<span class="gc"></span>${head}<span class="gc-end"></span>`;
  for (let r = 0; r < p.rows; r++) {
    const rLabel = (p.rowLabels || [])[r] || String(r + 1);
    let rDone = 0;
    let rowCells = '';
    for (let c = 0; c < p.cols; c++) {
      const i = r * p.cols + c;
      if (cells[i] === 2) rDone++;
      const cLabel = (p.colLabels || [])[c] || String(c + 1);
      rowCells += `<i class="cell v${cells[i]}" data-i="${i}" title="${esc(`${rLabel} · ${cLabel}`)}"></i>`;
    }
    grid += `<button class="gr${rDone === p.cols ? ' done' : ''}" data-row="${r}" title="${esc(`${rLabel} — ${t('plan.headerTip')}`)}">${esc(rLabel)}</button>${rowCells}<span class="gr-stat${rDone === p.cols ? ' done' : ''}" data-rstat="${r}">${rDone}/${p.cols}</span>`;
  }

  return `
    <div class="card plan-card" style="--pc:${color}">
      <div class="plan-top">
        <input class="plan-title" id="pTitle" value="${esc(p.name)}" maxlength="60" spellcheck="false">
        <div class="color-dots">${Array.from({ length: 8 }, (_, i) => `<button class="cdot${(p.color || 0) % 8 === i ? ' on' : ''}" data-color="${i}" style="background:var(--s${i})"></button>`).join('')}</div>
        <button class="icon-btn${showOpts ? ' on' : ''}" id="pOptsToggle" title="${esc(t('plan.settings'))}">${ic('sliders')}</button>
        <button class="icon-btn" id="pDup" title="${esc(t('plan.duplicate'))}">${ic('copy')}</button>
        <button class="icon-btn danger" id="pDel" title="${esc(t('common.delete'))}">${ic('trash')}</button>
      </div>

      <div class="plan-stats">
        <div class="big-pct">${ring(st.pct, 88, 9, color)}<b>${FT.pct(st.pct)}</b></div>
        <div class="ps-text">
          <div class="ps-line"><b>${st.done}</b><span>${esc(t('plan.of', { n: st.total }))}</span></div>
          <div class="muted small">${esc(t('plan.left', { n: st.left }))}${st.half ? ` · ${esc(t('plan.half', { n: st.half }))}` : ''}</div>
          <div class="ps-chips">
            ${deadline}
            ${timeMode ? `<span class="pill-info">${ic('clock')}${esc(t('plan.cellIs', { d: FT.fmtDur((p.cellMin || 30) * FT.MIN), task: p.task || '—' }))}</span>` : ''}
            ${p.task && !timeMode ? `<button class="pill-info act" id="pStartQuick">${ic('play')}${esc(p.task)}</button>` : ''}
          </div>
        </div>
        <div class="ps-controls">
          ${!timeMode ? `<div class="seg small pl-brush" title="${esc(t('plan.brush'))}">
            <button class="seg-b${brush === 2 ? ' on' : ''}" data-brush="2"><i class="bdot v2"></i>${esc(t('plan.brushDone'))}</button>
            <button class="seg-b${brush === 1 ? ' on' : ''}" data-brush="1"><i class="bdot v1"></i>${esc(t('plan.brushHalf'))}</button>
            <button class="seg-b${brush === 0 ? ' on' : ''}" data-brush="0"><i class="bdot v0"></i>${esc(t('plan.brushClear'))}</button>
          </div>` : ''}
          <div class="ps-size-inline">
            <div class="stepper"><button data-step="rows,-1">${ic('minus')}</button><b>${p.rows}</b><button data-step="rows,1">${ic('plus')}</button><small>${esc(t('plan.rows'))}</small></div>
            <div class="stepper"><button data-step="cols,-1">${ic('minus')}</button><b>${p.cols}</b><button data-step="cols,1">${ic('plus')}</button><small>${esc(t('plan.cols'))}</small></div>
          </div>
        </div>
      </div>

      <div class="plan-grid-wrap" id="pGridWrap">
        <div class="plan-grid${timeMode ? ' auto' : ''}" id="pGrid" style="grid-template-columns:auto repeat(${p.cols}, var(--cs)) auto;--cs:${cellSize(p)}px">${grid}</div>
      </div>

      <div class="plan-foot">
        <div class="pf-quick">
          <button class="btn ghost sm" id="pAddRow">${ic('plus')}<span>${esc(t('plan.addRow'))}</span></button>
          <button class="btn ghost sm" id="pAddCol">${ic('plus')}<span>${esc(t('plan.addCol'))}</span></button>
          ${!timeMode ? `<button class="btn ghost sm" id="pFill">${ic('check')}<span>${esc(t('plan.fillAll'))}</span></button>
            <button class="btn ghost sm" id="pClear">${ic('eraser')}<span>${esc(t('plan.clear'))}</span></button>` : ''}
        </div>
        <p class="muted small hint">${ic('info')}${esc(timeMode ? t('plan.autoHint') : t('plan.hint'))}</p>
      </div>
    </div>

    <div class="card plan-opts" id="pOptsCard" ${showOpts ? '' : 'hidden'}>
      <div class="card-head"><h3>${ic('sliders')}${esc(t('plan.settings'))}</h3>
        <div class="seg small">
          <button class="seg-b${!timeMode ? ' on' : ''}" data-mode="manual">${ic('grid')}${esc(t('plan.manual'))}</button>
          <button class="seg-b${timeMode ? ' on' : ''}" data-mode="time">${ic('clock')}${esc(t('plan.timed'))}</button>
        </div>
      </div>
      <div class="opts-row">
        <label class="field"><span>${esc(t('plan.task'))}</span><select class="input" id="pTask"><option value="">${esc(t('common.none'))}</option>
          ${tasks.map((x) => `<option ${x.name === p.task ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>
        ${timeMode ? `<label class="field"><span>${esc(t('plan.cellMin'))}</span><input class="input" type="number" id="pCell" min="5" max="600" value="${p.cellMin || 30}"></label>` : ''}
        <label class="field"><span>${esc(t('plan.deadline'))}</span><input class="input" type="date" id="pDeadline" value="${dlVal}"></label>
      </div>
      ${p.task ? `<div class="opts-row btns"><button class="btn ghost sm" id="pStart">${ic('play')}<span>${esc(t('plan.startTask'))}</span></button></div>` : ''}
      <label class="field"><span>${esc(t('plan.note'))}</span><textarea class="input" id="pNote" rows="3" maxlength="2000" placeholder="${esc(t('note.placeholder'))}">${esc(p.note || '')}</textarea></label>
    </div>`;
}

function cellSize(p, wrapW) {
  const avail = Math.max(240, (wrapW || ((el ? el.clientWidth : 900) - 380)) - 130);
  return clamp(Math.floor(avail / (p.cols + 0.4)) - 5, 20, 48);
}

function bindEditor(p0) {
  let p = { ...p0, cells: cellsFor(p0) };
  const q = (s) => el.querySelector(s);

  const wrap = q('#pGridWrap');
  const grid = q('#pGrid');
  if (wrap && grid && typeof ResizeObserver !== 'undefined') {
    gridRO = new ResizeObserver((entries) => {
      const w = entries[0] && entries[0].contentRect.width;
      if (w > 100) grid.style.setProperty('--cs', `${cellSize(p0, w)}px`);
    });
    gridRO.observe(wrap);
  }

  q('#pTitle').addEventListener('change', (e) => { const v = e.target.value.trim(); if (v) save({ ...p0, name: v }); });
  q('#pOptsToggle').addEventListener('click', () => {
    showOpts = !showOpts;
    q('#pOptsToggle').classList.toggle('on', showOpts);
    q('#pOptsCard').hidden = !showOpts;
  });
  el.querySelectorAll('[data-color]').forEach((b) => b.addEventListener('click', () => save({ ...p0, color: Number(b.dataset.color) })));
  el.querySelectorAll('[data-brush]').forEach((b) => b.addEventListener('click', () => {
    brush = Number(b.dataset.brush);
    el.querySelectorAll('[data-brush]').forEach((x) => x.classList.toggle('on', x === b));
  }));
  el.querySelectorAll('[data-step]').forEach((b) => b.addEventListener('click', () => {
    const [k, d] = b.dataset.step.split(',');
    const next = k === 'rows' ? resize(p0, p0.rows + Number(d), p0.cols) : resize(p0, p0.rows, p0.cols + Number(d));
    save(next);
  }));
  q('#pAddRow').addEventListener('click', () => save(resize(p0, p0.rows + 1, p0.cols)));
  q('#pAddCol').addEventListener('click', () => save(resize(p0, p0.rows, p0.cols + 1)));

  el.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => {
    const mode = b.dataset.mode;
    if (mode === p0.mode || (mode === 'manual' && !p0.mode)) return;
    save({ ...p0, mode, since: mode === 'time' ? p0.since || Date.now() : p0.since, cellMin: p0.cellMin || 30 });
  }));
  q('#pTask').addEventListener('change', (e) => save({ ...p0, task: e.target.value }));
  const cell = q('#pCell');
  if (cell) cell.addEventListener('change', () => save({ ...p0, cellMin: clamp(Number(cell.value) || 30, 5, 600) }));
  q('#pDeadline').addEventListener('change', (e) => {
    const v = e.target.value;
    const d = v ? new Date(`${v}T23:59:00`).getTime() : 0;
    save({ ...p0, deadline: d });
  });
  q('#pNote').addEventListener('change', (e) => save({ ...p0, note: e.target.value }));
  q('#pDel').addEventListener('click', async () => {
    if (await confirmBox(t('common.confirmDelete', { name: p0.name }))) {
      await api.remove('plans', p0.id);
      toast(t('plan.deleted'), 'trash', { label: t('common.undo'), run: () => api.upsert('plans', p0) });
    }
  });
  q('#pDup').addEventListener('click', async () => {
    const copy = { ...p0, id: uid('p'), name: `${p0.name} 2`, created: Date.now(), updated: Date.now() };
    await api.upsert('plans', copy);
    selId = copy.id;
  });
  const fill = q('#pFill');
  if (fill) fill.addEventListener('click', () => save({ ...p0, cells: p.cells.map(() => 2) }));
  const clear = q('#pClear');
  if (clear) clear.addEventListener('click', async () => {
    if (await confirmBox(t('plan.clearConfirm'), t('plan.clear'))) save({ ...p0, cells: p.cells.map(() => 0) });
  });
  const startTask = () => { api.act('setTask', { task: p0.task }); api.act('start'); toast(t('timer.taskSet', { name: p0.task }), 'play'); };
  const startB = q('#pStart');
  if (startB) startB.addEventListener('click', startTask);
  const startQ = q('#pStartQuick');
  if (startQ) startQ.addEventListener('click', startTask);

  // Row / column headers: single click toggles full row/col (in manual mode); double-click renames
  let clickT = null;
  el.querySelectorAll('[data-row]').forEach((s) => {
    s.addEventListener('click', () => {
      if (p0.mode === 'time') return;
      clearTimeout(clickT);
      clickT = setTimeout(() => {
        const r = Number(s.dataset.row);
        const start = r * p0.cols;
        const allDone = p.cells.slice(start, start + p0.cols).every((v) => v === 2);
        const val = allDone ? 0 : 2;
        const next = p.cells.slice();
        for (let c = 0; c < p0.cols; c++) next[start + c] = val;
        save({ ...p0, cells: next });
      }, 210);
    });
    s.addEventListener('dblclick', async () => {
      clearTimeout(clickT);
      const r = Number(s.dataset.row);
      const v = await prompt(t('plan.renameRow'), (p0.rowLabels || [])[r] || '', { placeholder: String(r + 1) });
      if (v === null) return;
      const rowLabels = (p0.rowLabels || []).slice();
      rowLabels[r] = v;
      save({ ...p0, rowLabels });
    });
  });
  el.querySelectorAll('[data-col]').forEach((s) => {
    s.addEventListener('click', () => {
      if (p0.mode === 'time') return;
      clearTimeout(clickT);
      clickT = setTimeout(() => {
        const c = Number(s.dataset.col);
        let allDone = true;
        for (let r = 0; r < p0.rows; r++) if (p.cells[r * p0.cols + c] !== 2) { allDone = false; break; }
        const val = allDone ? 0 : 2;
        const next = p.cells.slice();
        for (let r = 0; r < p0.rows; r++) next[r * p0.cols + c] = val;
        save({ ...p0, cells: next });
      }, 210);
    });
    s.addEventListener('dblclick', async () => {
      clearTimeout(clickT);
      const c = Number(s.dataset.col);
      const v = await prompt(t('plan.renameCol'), (p0.colLabels || [])[c] || '', { placeholder: String(c + 1) });
      if (v === null) return;
      const colLabels = (p0.colLabels || []).slice();
      colLabels[c] = v;
      save({ ...p0, colLabels });
    });
  });

  if (p0.mode === 'time') return;
  const setCell = (cellEl, v) => {
    const i = Number(cellEl.dataset.i);
    if (p.cells[i] === v) return;
    p.cells[i] = v;
    cellEl.className = `cell v${v} pop`;
    painting.changed = true;
    liveStats(p, Math.floor(i / p0.cols));
  };
  grid.addEventListener('pointerdown', (e) => {
    const c = e.target.closest('.cell');
    if (!c) return;
    e.preventDefault();
    const i = Number(c.dataset.i);
    const v = e.button === 2 ? (p.cells[i] === 1 ? 0 : 1) : (p.cells[i] === brush ? 0 : brush);
    painting = { value: v, changed: false };
    setCell(c, v);
  });
  grid.addEventListener('pointermove', (e) => {
    if (!painting) return;
    const hit = document.elementFromPoint(e.clientX, e.clientY);
    const c = hit && hit.closest('.cell');
    if (c && grid.contains(c)) setCell(c, painting.value);
  });
  grid.addEventListener('contextmenu', (e) => e.preventDefault());
  const stop = () => {
    if (!painting) return;
    const changed = painting.changed;
    painting = null;
    if (changed) save({ ...p0, cells: p.cells.slice() });
  };
  window.addEventListener('pointerup', stop, { once: true });
  grid.addEventListener('pointerup', stop);
}

function liveStats(p, rowIdx) {
  const st = planStats(p);
  const big = el.querySelector('.big-pct');
  if (big) {
    big.querySelector('b').textContent = FT.pct(st.pct);
    const arc = big.querySelector('.ring-arc');
    const c = Number(getComputedStyle(arc).getPropertyValue('--c')) || 0;
    if (c) arc.setAttribute('stroke-dasharray', `${(c * st.pct).toFixed(2)} ${c}`);
  }
  const line = el.querySelector('.ps-line b');
  if (line) line.textContent = st.done;
  const item = el.querySelector(`.plan-item[data-id="${CSS.escape(p.id)}"] .pi-pct`);
  if (item) item.textContent = FT.pct(st.pct);
  const bar = el.querySelector(`.plan-item[data-id="${CSS.escape(p.id)}"] .pi-bar i`);
  if (bar) bar.style.width = `${(st.pct * 100).toFixed(1)}%`;
  if (rowIdx != null) {
    const start = rowIdx * p.cols;
    let rDone = 0;
    for (let c = 0; c < p.cols; c++) if (p.cells[start + c] === 2) rDone++;
    const rs = el.querySelector(`[data-rstat="${rowIdx}"]`);
    if (rs) { rs.textContent = `${rDone}/${p.cols}`; rs.classList.toggle('done', rDone === p.cols); }
    const rh = el.querySelector(`[data-row="${rowIdx}"]`);
    if (rh) rh.classList.toggle('done', rDone === p.cols);
  }
}

/* ------------------------------------------------------------------ */

function newPlan() {
  const body = document.createElement('div');
  body.className = 'new-plan';
  const tpls = [['blank', 'grid'], ['course', 'book'], ['habit', 'calendar'], ['exam', 'target'], ['hours', 'clock']];
  body.innerHTML = `
    <label class="field"><span>${esc(t('common.name'))}</span><input class="input" id="npName" maxlength="60" placeholder="${esc(t('plan.namePh'))}"></label>
    <div class="tpl-grid">${tpls.map(([k, icon], i) => `<button class="tpl${i === 0 ? ' on' : ''}" data-tpl="${k}">${ic(icon)}<b>${esc(t(`plan.tpl.${k}`))}</b><small>${esc(t(`plan.tpl.${k}.d`))}</small></button>`).join('')}</div>
    <div class="opts-row"><label class="field"><span>${esc(t('plan.rows'))}</span><input class="input" type="number" id="npRows" min="1" max="60" value="5"></label>
      <label class="field"><span>${esc(t('plan.cols'))}</span><input class="input" type="number" id="npCols" min="1" max="40" value="8"></label>
      <label class="field"><span>${esc(t('plan.task'))}</span><select class="input" id="npTask"><option value="">${esc(t('common.none'))}</option>
        ${store.S.tasks.filter((x) => !x.archived).map((x) => `<option>${esc(x.name)}</option>`).join('')}</select></label></div>
    <div class="np-preview" id="npPrev"></div>`;
  let tpl = 'blank';
  const q = (s) => body.querySelector(s);
  const preview = () => {
    const r = clamp(Number(q('#npRows').value) || 1, 1, 60);
    const c = clamp(Number(q('#npCols').value) || 1, 1, 40);
    q('#npPrev').innerHTML = `<div class="thumb lg" style="grid-template-columns:repeat(${c},1fr)">${'<i></i>'.repeat(r * c)}</div>
      <span class="muted small">${esc(t('plan.cellsTotal', { n: r * c }))}${tpl === 'hours' ? ` · ${esc(t('plan.hoursTotal', { d: FT.fmtDur(r * c * 30 * FT.MIN) }))}` : ''}</span>`;
  };
  body.querySelectorAll('[data-tpl]').forEach((b) => b.addEventListener('click', () => {
    tpl = b.dataset.tpl;
    body.querySelectorAll('[data-tpl]').forEach((x) => x.classList.toggle('on', x === b));
    q('#npRows').value = TEMPLATES[tpl].rows;
    q('#npCols').value = TEMPLATES[tpl].cols;
    preview();
  }));
  body.addEventListener('input', preview);
  preview();
  modal({
    title: t('plan.new'),
    icon: 'grid',
    wide: true,
    body,
    actions: [
      { label: t('common.cancel'), kind: 'ghost' },
      {
        label: t('plan.create'), kind: 'primary', icon: 'plus', submit: true,
        onClick: async () => {
          const T = TEMPLATES[tpl];
          const rows = clamp(Number(q('#npRows').value) || T.rows, 1, 60);
          const cols = clamp(Number(q('#npCols').value) || T.cols, 1, 40);
          const name = q('#npName').value.trim() || t(`plan.tpl.${tpl}`);
          const colLabels = T.colLabels ? T.colLabels.map((k) => t(k))
            : T.weekdays ? Array.from({ length: 7 }, (_, i) => I18N.weekdayShort((store.S.settings.weekStartsOn + i) % 7))
              : T.colPrefix ? Array.from({ length: cols }, (_, i) => t(T.colPrefix, { n: i + 1 })) : [];
          const rowLabels = T.rowPrefix ? Array.from({ length: rows }, (_, i) => t(T.rowPrefix, { n: i + 1 })) : [];
          const used = new Set(store.S.plans.map((x) => x.color));
          let color = 0;
          while (used.has(color) && color < 7) color++;
          const plan = {
            id: uid('p'), name, rows, cols, cells: new Array(rows * cols).fill(0), rowLabels, colLabels, color,
            task: q('#npTask').value, deadline: 0, mode: T.mode || 'manual', cellMin: T.cellMin || 30, since: Date.now(),
            note: '', created: Date.now(), updated: Date.now(),
          };
          await api.upsert('plans', plan);
          selId = plan.id;
          toast(t('plan.created'), 'grid');
        },
      },
    ],
  });
}

export default {
  enter(root) {
    el = root;
    render();
  },
  render() { if (!painting) render(); },
  leave() {
    if (gridRO) { gridRO.disconnect(); gridRO = null; }
    el = null;
  },
};

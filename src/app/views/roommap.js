// Shared card & knowledge map inside an online room. Supports Q&A cards,
// notes, concepts, formulas, checklists, summaries, questions, links, and
// custom node colors streamed live to everyone in the room.
import { t, ic, esc, modal, clamp, toast, uid } from '../core.js';
import { NODE_COLORS, NODE_TYPES, resolveNodeColor, renderTypedNodeBody } from './cardmap.js';

const ZMIN = 0.25;
const ZMAX = 2.5;

export function mountRoomMap(host, room, mapId, opts = {}) {
  let view = { x: 80, y: 60, z: 1 };
  let act = null;
  let sel = null;
  const flipped = new Set(); // flipping is just for you
  const live = new Map(); // node id → {x, y} while a friend drags it

  const nodes = () => room.list('rnode', (d) => d.map === mapId);
  const links = () => {
    const ids = new Set(nodes().map((n) => n.id));
    return room.list('rlink', (d) => d.map === mapId && ids.has(d.a) && ids.has(d.b));
  };
  const pos = (n) => live.get(n.id) || { x: n.data.x, y: n.data.y };
  const typeOf = (d) => (d && d.type) || 'card';
  const colorOf = (d) => resolveNodeColor(d && d.color, 'var(--accent)');

  host.innerHTML = `
    <div class="cm-tools">
      <button class="btn primary sm" data-r="add">${ic('plus')}<span>${esc(t('map.addNode'))}</span></button>
      <button class="btn ghost sm" data-r="addNote">${ic('note')}<span>${esc(t('node.note'))}</span></button>
      <span class="cm-count muted" data-r="count"></span><span class="grow"></span>
      <button class="icon-btn" data-r="out" title="${esc(t('study.zoomOut'))}">${ic('zoomOut')}</button>
      <span class="cm-zoom" data-r="zoom">100%</span>
      <button class="icon-btn" data-r="in" title="${esc(t('study.zoomIn'))}">${ic('zoomIn')}</button>
      <button class="icon-btn" data-r="fit" title="${esc(t('map.fit'))}">${ic('fit')}</button>
      <button class="btn sm" data-r="save" title="${esc(t('room.saveMapHint'))}">${ic('download')}<span>${esc(t('room.saveMap'))}</span></button>
    </div>
    <div class="cm-canvas" data-r="canvas" tabindex="0">
      <div class="cm-world" data-r="world"><svg class="cm-links" data-r="links"></svg><div class="cm-nodes" data-r="nodes"></div><div class="cm-labels" data-r="labels"></div></div>
      <div class="cm-empty" data-r="empty" hidden>${ic('layers')}<b>${esc(t('map.emptyTitle'))}</b><span>${esc(t('room.mapEmpty'))}</span></div>
      <div class="cm-hint muted">${esc(t('map.hint'))}</div>
      <div class="cm-pop" data-r="pop" hidden></div>
    </div>`;
  const $ = (n) => host.querySelector(`[data-r=${n}]`);
  const canvas = $('canvas');

  function applyView() {
    $('world').style.transform = `translate(${view.x}px, ${view.y}px) scale(${view.z})`;
    canvas.style.backgroundPosition = `${view.x}px ${view.y}px`;
    canvas.style.backgroundSize = `${24 * view.z}px ${24 * view.z}px`;
    $('zoom').textContent = `${Math.round(view.z * 100)}%`;
  }

  function nodeHtml(n) {
    const d = n.data;
    const type = typeOf(d);
    const nt = NODE_TYPES.find((x) => x.id === type) || NODE_TYPES[0];
    const f = type === 'card' && flipped.has(n.id);
    const p = pos(n);
    const tag = type === 'card' ? (f ? t('cards.back') : t('cards.front')) : t(`node.${type}`);
    return `<div class="cm-node t-${type}${f ? ' flipped' : ''}${sel && sel.id === n.id ? ' sel' : ''}${live.has(n.id) ? ' remote' : ''}" data-node="${esc(n.id)}"
        style="left:${p.x}px;top:${p.y}px;--dc:${colorOf(d)}">
      <div class="cm-n-top"><span class="cm-n-ic">${ic(nt.icon)}</span><span>${esc(d.by || n.updated_by || '')}</span><em>${esc(tag)}</em></div>
      ${renderTypedNodeBody(type, d, f)}
      <div class="cm-n-acts">
        <button class="icon-btn sm" data-a="color" title="${esc(t('common.color'))}">${ic('palette')}</button>
        ${type === 'card' ? `<button class="icon-btn sm" data-a="flip" title="${esc(t('map.flip'))}">${ic('flip')}</button>` : ''}
        <button class="icon-btn sm" data-a="edit" title="${esc(t('common.edit'))}">${ic('edit')}</button>
        <button class="icon-btn sm danger" data-a="remove" title="${esc(t('common.delete'))}">${ic('trash')}</button>
      </div>
      <span class="cm-port" data-port title="${esc(t('map.connect'))}"></span>
    </div>`;
  }

  function centerOf(id) {
    const n = room.get(id);
    const e = host.querySelector(`.cm-node[data-node="${CSS.escape(id)}"]`);
    const p = n ? pos(n) : { x: 0, y: 0 };
    return { x: p.x + (e ? e.offsetWidth : 230) / 2, y: p.y + (e ? e.offsetHeight : 96) / 2 };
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
    let paths = '';
    let lbl = '';
    for (const l of links()) {
      const c = curve(centerOf(l.data.a), centerOf(l.data.b));
      const isSel = sel && sel.id === l.id;
      const a = room.get(l.data.a);
      paths += `<path class="cm-link${isSel ? ' sel' : ''}" d="${c.d}" style="--lc:${a ? colorOf(a.data) : 'var(--accent)'}"/><path class="cm-hit" data-link="${esc(l.id)}" d="${c.d}"/>`;
      lbl += `<button class="cm-label${l.data.label ? '' : ' empty'}${isSel ? ' sel' : ''}" data-link="${esc(l.id)}" style="left:${c.mx}px;top:${c.my}px">${l.data.label ? esc(l.data.label) : ic('plus')}</button>`;
    }
    if (temp) paths += `<path class="cm-link temp" d="${curve(temp.a, temp.b).d}"/>`;
    $('links').innerHTML = paths;
    $('labels').innerHTML = lbl;
  }

  function draw() {
    const list = nodes();
    $('nodes').innerHTML = list.map(nodeHtml).join('');
    $('empty').hidden = list.length > 0;
    $('count').textContent = t('map.count', { n: list.length, m: links().length });
    applyView();
    drawLinks();
  }

  function toWorld(cx, cy) {
    const r = canvas.getBoundingClientRect();
    return { x: (cx - r.left - view.x) / view.z, y: (cy - r.top - view.y) / view.z };
  }

  function zoomAt(z, cx, cy) {
    const r = canvas.getBoundingClientRect();
    const mx = cx == null ? r.width / 2 : cx - r.left;
    const my = cy == null ? r.height / 2 : cy - r.top;
    const nz = clamp(z, ZMIN, ZMAX);
    view.x = mx - ((mx - view.x) * nz) / view.z;
    view.y = my - ((my - view.y) * nz) / view.z;
    view.z = nz;
    applyView();
    hidePop();
  }

  function fit() {
    const list = nodes();
    if (!list.length) { view = { x: 80, y: 60, z: 1 }; applyView(); return; }
    let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
    for (const n of list) {
      const p = pos(n);
      x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x + 230); y1 = Math.max(y1, p.y + 105);
    }
    const pad = 60;
    const z = clamp(Math.min((canvas.clientWidth - pad * 2) / (x1 - x0), (canvas.clientHeight - pad * 2) / (y1 - y0)), ZMIN, 1.4);
    view = { z, x: (canvas.clientWidth - (x1 - x0) * z) / 2 - x0 * z, y: (canvas.clientHeight - (y1 - y0) * z) / 2 - y0 * z };
    applyView();
  }

  function hidePop() { $('pop').hidden = true; }

  function colorPop(n) {
    const pop = $('pop');
    const p = pos(n);
    const e = host.querySelector(`.cm-node[data-node="${CSS.escape(n.id)}"]`);
    const w = e ? e.offsetWidth : 230;
    pop.style.left = `${view.x + (p.x + w / 2) * view.z}px`;
    pop.style.top = `${Math.max(8, view.y + p.y * view.z - 48)}px`;
    pop.hidden = false;
    pop.innerHTML = `<div class="cm-cpick">${NODE_COLORS.map((c) => `<button class="cdot${n.data.color === c.id ? ' on' : ''}" data-nc="${c.id}" style="background:${c.hex}"></button>`).join('')}</div>`;
    pop.querySelectorAll('[data-nc]').forEach((b) => b.addEventListener('mousedown', (ev) => {
      ev.preventDefault();
      const cur = room.get(n.id) || n;
      hidePop();
      room.put('rnode', n.id, { ...cur.data, color: b.dataset.nc });
    }));
  }

  function linkPop(l) {
    const pop = $('pop');
    const c = curve(centerOf(l.data.a), centerOf(l.data.b));
    pop.style.left = `${view.x + c.mx * view.z}px`;
    pop.style.top = `${view.y + c.my * view.z + 18}px`;
    pop.hidden = false;
    pop.innerHTML = `<input class="input" maxlength="40" placeholder="${esc(t('map.labelPh'))}"><button class="icon-btn sm danger" title="${esc(t('map.unlink'))}">${ic('trash')}</button>`;
    const inp = pop.querySelector('input');
    inp.value = l.data.label || '';
    setTimeout(() => inp.focus(), 30);
    const commit = () => {
      const v = inp.value.trim();
      const cur = room.get(l.id);
      if (cur && v !== (cur.data.label || '')) room.put('rlink', l.id, { ...cur.data, label: v });
    };
    inp.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') { commit(); hidePop(); canvas.focus(); }
      if (e.key === 'Escape') { hidePop(); canvas.focus(); }
    });
    inp.addEventListener('blur', commit);
    pop.querySelector('button').addEventListener('mousedown', (e) => { e.preventDefault(); sel = null; hidePop(); room.del(l.id); });
  }

  function nodeDialog(n, at, initType = 'card') {
    let curType = n ? typeOf(n.data) : initType;
    const ntDef = (id) => NODE_TYPES.find((x) => x.id === id) || NODE_TYPES[0];
    let curColor = n ? (typeof n.data.color === 'string' ? n.data.color : '') : (ntDef(curType).defaultColor || 'violet');
    const body = document.createElement('div');
    body.className = 'node-dlg';

    function buildFields() {
      const f = body.querySelector('#rfBox');
      if (curType === 'card') {
        f.innerHTML = `<label class="field"><span>${esc(t('cards.front'))}</span><textarea class="input" id="rf" rows="2" placeholder="${esc(t('cards.frontPh'))}"></textarea></label>
          <label class="field"><span>${esc(t('cards.back'))}</span><textarea class="input" id="rb" rows="3" placeholder="${esc(t('cards.backPh'))}"></textarea></label>`;
        f.querySelector('#rf').value = n ? (n.data.front || '') : '';
        f.querySelector('#rb').value = n ? (n.data.back || '') : '';
      } else if (curType === 'checklist') {
        f.innerHTML = `<label class="field"><span>${esc(t('node.title'))}</span><input class="input" id="rt" maxlength="80" placeholder="${esc(t('node.checklistPh'))}"></label>
          <label class="field"><span>${esc(t('node.itemsHint'))}</span><textarea class="input" id="ri" rows="4" placeholder="${esc(t('node.itemsPh'))}"></textarea></label>`;
        f.querySelector('#rt').value = n ? (n.data.title || '') : '';
        f.querySelector('#ri').value = n && Array.isArray(n.data.items) ? n.data.items.map((x) => x.text).join('\n') : '';
      } else if (curType === 'formula') {
        f.innerHTML = `<label class="field"><span>${esc(t('node.title'))}</span><input class="input" id="rt" maxlength="80"></label>
          <label class="field"><span>${esc(t('node.formula'))}</span><textarea class="input mono" id="rb" rows="3"></textarea></label>
          <label class="field"><span>${esc(t('node.explain'))}</span><textarea class="input" id="rn" rows="2"></textarea></label>`;
        f.querySelector('#rt').value = n ? (n.data.title || '') : '';
        f.querySelector('#rb').value = n ? (n.data.body || '') : '';
        f.querySelector('#rn').value = n ? (n.data.note || '') : '';
      } else if (curType === 'link') {
        f.innerHTML = `<label class="field"><span>${esc(t('node.title'))}</span><input class="input" id="rt" maxlength="80"></label>
          <label class="field"><span>${esc(t('node.url'))}</span><input class="input mono" id="ru" maxlength="500" placeholder="https://..."></label>
          <label class="field"><span>${esc(t('node.noteBody'))}</span><textarea class="input" id="rb" rows="2"></textarea></label>`;
        f.querySelector('#rt').value = n ? (n.data.title || '') : '';
        f.querySelector('#ru').value = n ? (n.data.url || '') : '';
        f.querySelector('#rb').value = n ? (n.data.body || '') : '';
      } else {
        f.innerHTML = `<label class="field"><span>${esc(t('node.title'))}</span><input class="input" id="rt" maxlength="80"></label>
          <label class="field"><span>${esc(t('node.noteBody'))}</span><textarea class="input" id="rb" rows="4"></textarea></label>`;
        f.querySelector('#rt').value = n ? (n.data.title || '') : '';
        f.querySelector('#rb').value = n ? (n.data.body || '') : '';
      }
    }

    body.innerHTML = `
      <div class="field"><span>${esc(t('node.type'))}</span>
        <div class="nd-types">${NODE_TYPES.map((nt) => `<button type="button" class="nd-type${nt.id === curType ? ' on' : ''}" data-nt="${nt.id}" style="--nc:${resolveNodeColor(nt.defaultColor)}">${ic(nt.icon)}<span>${esc(t(`node.${nt.id}`))}</span></button>`).join('')}</div></div>
      <div class="field"><span>${esc(t('common.color'))}</span>
        <div class="color-dots">${NODE_COLORS.map((c) => `<button type="button" class="cdot${curColor === c.id ? ' on' : ''}" data-nc="${c.id}" style="background:${c.hex}"></button>`).join('')}</div></div>
      <div id="rfBox"></div>`;
    buildFields();

    body.querySelectorAll('[data-nt]').forEach((b) => b.addEventListener('click', () => {
      curType = b.dataset.nt;
      if (!n) {
        curColor = ntDef(curType).defaultColor || 'violet';
        body.querySelectorAll('[data-nc]').forEach((x) => x.classList.toggle('on', x.dataset.nc === curColor));
      }
      body.querySelectorAll('[data-nt]').forEach((x) => x.classList.toggle('on', x === b));
      buildFields();
    }));
    body.querySelectorAll('[data-nc]').forEach((b) => b.addEventListener('click', () => {
      curColor = b.dataset.nc;
      body.querySelectorAll('[data-nc]').forEach((x) => x.classList.toggle('on', x === b));
    }));

    modal({
      title: n ? t('map.editNode') : t('map.addNode'),
      icon: ntDef(curType).icon,
      wide: true,
      body,
      onOpen: () => setTimeout(() => { const el0 = body.querySelector('#rfBox input, #rfBox textarea'); if (el0) el0.focus(); }, 50),
      actions: [
        { label: t('common.cancel'), kind: 'ghost' },
        { label: t('common.save'), kind: 'primary', submit: true, onClick: () => {
          let payload;
          if (curType === 'card') {
            const front = body.querySelector('#rf').value.trim();
            const back = body.querySelector('#rb').value.trim();
            if (!front) { body.querySelector('#rf').focus(); return false; }
            payload = { type: 'card', front, back, color: curColor || room.cfg.color || 'violet' };
          } else if (curType === 'checklist') {
            const title = body.querySelector('#rt').value.trim();
            const lines = body.querySelector('#ri').value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
            if (!title && !lines.length) { body.querySelector('#ri').focus(); return false; }
            const old = new Map((n && Array.isArray(n.data.items) ? n.data.items : []).map((x) => [x.text, !!x.done]));
            payload = { type: 'checklist', title, items: lines.map((text) => ({ text, done: old.get(text) || false })), color: curColor || 'emerald' };
          } else if (curType === 'formula') {
            const title = body.querySelector('#rt').value.trim();
            const btxt = body.querySelector('#rb').value.trim();
            const note = body.querySelector('#rn').value.trim();
            if (!title && !btxt) { body.querySelector('#rb').focus(); return false; }
            payload = { type: 'formula', title, body: btxt, note, color: curColor || 'cyan' };
          } else if (curType === 'link') {
            const title = body.querySelector('#rt').value.trim();
            const url = body.querySelector('#ru').value.trim();
            const btxt = body.querySelector('#rb').value.trim();
            if (!title && !url) { body.querySelector('#ru').focus(); return false; }
            payload = { type: 'link', title, url, body: btxt, color: curColor || 'blue' };
          } else {
            const title = body.querySelector('#rt').value.trim();
            const btxt = body.querySelector('#rb').value.trim();
            if (!title && !btxt) { body.querySelector('#rt').focus(); return false; }
            payload = { type: curType, title, body: btxt, color: curColor || 'amber' };
          }
          if (n) { const cur = room.get(n.id) || n; room.put('rnode', n.id, { ...cur.data, ...payload }); return true; }
          const p = at || freeSpot();
          room.put('rnode', null, { map: mapId, ...payload, x: Math.round(p.x), y: Math.round(p.y), by: room.cfg.name });
          return true;
        } },
      ],
    });
  }

  function freeSpot() {
    const r = canvas.getBoundingClientRect();
    const mid = toWorld(r.left + r.width / 2, r.top + r.height / 2);
    const p = { x: mid.x - 115, y: mid.y - 48 };
    const list = nodes();
    for (let i = 0; i < 40; i++) {
      if (!list.some((n) => Math.abs(n.data.x - p.x) < 210 && Math.abs(n.data.y - p.y) < 110)) break;
      p.x += 40 * ((i % 4) + 1) * (i % 2 ? -1 : 1);
      p.y += 30 * (i % 3 === 0 ? 1 : -0.5);
    }
    return p;
  }

  function removeNode(id) {
    for (const l of room.list('rlink', (d) => d.a === id || d.b === id)) room.del(l.id);
    room.del(id);
    sel = null;
  }

  // ---- events ----
  $('add').addEventListener('click', () => nodeDialog(null, null, 'card'));
  $('addNote').addEventListener('click', () => nodeDialog(null, null, 'note'));
  $('in').addEventListener('click', () => zoomAt(view.z * 1.2));
  $('out').addEventListener('click', () => zoomAt(view.z / 1.2));
  $('fit').addEventListener('click', fit);
  $('save').addEventListener('click', () => opts.onSave && opts.onSave(nodes(), links()));

  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    if (e.ctrlKey || Math.abs(e.deltaY) >= Math.abs(e.deltaX)) zoomAt(view.z * Math.exp(-e.deltaY * 0.0015), e.clientX, e.clientY);
    else { view.x -= e.deltaX; applyView(); }
  }, { passive: false });

  canvas.addEventListener('dblclick', (e) => {
    const under = document.elementFromPoint(e.clientX, e.clientY) || e.target;
    const nd = under.closest('.cm-node');
    if (nd) {
      if (under.closest('button, a')) return;
      const item = room.get(nd.dataset.node);
      if (item && typeOf(item.data) === 'card') flip(nd.dataset.node);
      else if (item) nodeDialog(item);
      return;
    }
    if (under.closest('.cm-label, .cm-pop, .cm-hit, .cm-port')) return;
    const p = toWorld(e.clientX, e.clientY);
    nodeDialog(null, { x: p.x - 115, y: p.y - 30 }, 'note');
  });

  canvas.addEventListener('click', (e) => {
    const chk = e.target.closest('.cm-node [data-chk]');
    if (chk) {
      const id = chk.closest('.cm-node').dataset.node;
      const item = room.get(id);
      const idx = Number(chk.dataset.chk);
      if (item && Array.isArray(item.data.items) && item.data.items[idx]) {
        const items = item.data.items.map((x, k) => (k === idx ? { ...x, done: !x.done } : x));
        room.put('rnode', id, { ...item.data, items });
      }
      return;
    }
    const b = e.target.closest('.cm-node [data-a]');
    if (b) {
      const id = b.closest('.cm-node').dataset.node;
      const item = room.get(id);
      if (!item) return;
      if (b.dataset.a === 'flip') flip(id);
      else if (b.dataset.a === 'color') colorPop(item);
      else if (b.dataset.a === 'edit') nodeDialog(item);
      else if (b.dataset.a === 'remove') removeNode(id);
      return;
    }
    const lb = e.target.closest('[data-link]');
    if (lb) { sel = { kind: 'link', id: lb.dataset.link }; drawLinks(); linkPop(room.get(lb.dataset.link)); }
  });

  canvas.addEventListener('keydown', (e) => {
    if (!sel || e.target !== canvas) return;
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      if (sel.kind === 'node') removeNode(sel.id); else { room.del(sel.id); sel = null; }
    }
  });

  function flip(id) {
    if (flipped.has(id)) flipped.delete(id); else flipped.add(id);
    const e = host.querySelector(`.cm-node[data-node="${CSS.escape(id)}"]`);
    const n = room.get(id);
    if (e && n) {
      e.classList.add('flipping');
      setTimeout(() => { e.outerHTML = nodeHtml(n); const ne = host.querySelector(`.cm-node[data-node="${CSS.escape(id)}"]`); if (ne) ne.classList.add('flip-in'); drawLinks(); }, 140);
    }
  }

  function select(id) {
    sel = id ? { kind: 'node', id } : null;
    host.querySelectorAll('.cm-node').forEach((x) => x.classList.toggle('sel', !!id && x.dataset.node === id));
    drawLinks();
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || e.target.closest('button, a, .cm-pop, input')) return;
    const port = e.target.closest('[data-port]');
    const nodeEl = e.target.closest('.cm-node');
    hidePop();
    if (port && nodeEl) { act = { type: 'link', from: nodeEl.dataset.node }; canvas.classList.add('linking'); }
    else if (nodeEl) {
      const n = room.get(nodeEl.dataset.node);
      if (!n) return;
      act = { type: 'node', id: n.id, sx: e.clientX, sy: e.clientY, ox: n.data.x, oy: n.data.y, moved: false, el: nodeEl };
    } else if (e.target.closest('.cm-hit, .cm-label')) return;
    else { act = { type: 'pan', sx: e.clientX, sy: e.clientY, ox: view.x, oy: view.y, moved: false }; canvas.classList.add('panning'); }
    canvas.focus({ preventScroll: true });
    try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* gone */ }
    const move = (ev) => onMove(ev);
    const up = (ev) => { canvas.removeEventListener('pointermove', move); canvas.removeEventListener('pointerup', up); canvas.removeEventListener('pointercancel', up); onUp(ev); };
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
  });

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
      act.x = Math.round(act.ox + (e.clientX - act.sx) / view.z);
      act.y = Math.round(act.oy + (e.clientY - act.sy) / view.z);
      act.el.style.left = `${act.x}px`;
      act.el.style.top = `${act.y}px`;
      act.el.classList.add('dragging');
      live.set(act.id, { x: act.x, y: act.y });
      room.move({ id: act.id, x: act.x, y: act.y });
      drawLinks();
    } else if (act.type === 'link') {
      const over = (document.elementFromPoint(e.clientX, e.clientY) || canvas).closest('.cm-node');
      host.querySelectorAll('.cm-node.target').forEach((x) => x.classList.remove('target'));
      if (over && over.dataset.node !== act.from) over.classList.add('target');
      drawLinks({ a: centerOf(act.from), b: toWorld(e.clientX, e.clientY) });
    }
  }

  function onUp(e) {
    const a = act;
    act = null;
    canvas.classList.remove('panning', 'linking');
    if (!a) return;
    if (a.type === 'pan') { if (!a.moved) select(null); }
    else if (a.type === 'node') {
      a.el.classList.remove('dragging');
      if (a.moved) {
        live.delete(a.id);
        const cur = room.get(a.id);
        if (cur) room.put('rnode', a.id, { ...cur.data, x: a.x, y: a.y });
      } else select(a.id);
    } else if (a.type === 'link') {
      host.querySelectorAll('.cm-node.target').forEach((x) => x.classList.remove('target'));
      const over = (document.elementFromPoint(e.clientX, e.clientY) || canvas).closest('.cm-node');
      const b = over && over.dataset.node;
      const exists = b && room.list('rlink', (d) => (d.a === a.from && d.b === b) || (d.a === b && d.b === a.from)).length;
      if (b && b !== a.from && !exists) {
        const id = uid('rl');
        room.put('rlink', id, { map: mapId, a: a.from, b, label: '' }).then((l) => { sel = { kind: 'link', id }; drawLinks(); linkPop(l); });
      } else drawLinks();
    }
  }

  draw();
  setTimeout(fit, 30);

  return {
    refresh(type, detail) {
      if (type === 'move') {
        const p = detail;
        if (!p || (act && act.id === p.id)) return;
        const n = room.get(p.id);
        if (!n || n.data.map !== mapId) return;
        live.set(p.id, { x: p.x, y: p.y });
        const e = host.querySelector(`.cm-node[data-node="${CSS.escape(p.id)}"]`);
        if (e) { e.style.left = `${p.x}px`; e.style.top = `${p.y}px`; e.classList.add('remote'); }
        drawLinks();
        return;
      }
      if (type !== 'items') return;
      if (detail && detail.item && detail.item.kind === 'rnode') live.delete(detail.item.id);
      if (act) return;
      if (detail && detail.item && !['rnode', 'rlink'].includes(detail.item.kind)) return;
      if (!host.querySelector('[data-r=pop]').hidden) { drawLinks(); return; }
      draw();
    },
    toast(msg) { toast(msg, 'info'); },
  };
}

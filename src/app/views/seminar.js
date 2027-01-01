// Seminar Studio: modern, calm presentation & seminar builder with 8 curated
// templates, draggable & resizable text/shapes/callouts/images, fullscreen
// presenter mode, and standalone HTML slideshow export.
import { t, ic, esc, store, modal, confirmBox, toast, uid, clamp, emptyState } from '../core.js';

const TEMPLATES = {
  academic: { bg: 'linear-gradient(135deg, #0f172a, #1e1b4b)', text: '#f8fafc', muted: '#cbd5e1', accent: '#818cf8', card: 'rgba(255,255,255,.08)' },
  medical:  { bg: 'linear-gradient(135deg, #f0f9ff, #e0f2fe)', text: '#0f172a', muted: '#475569', accent: '#0284c7', card: 'rgba(2,132,199,.09)' },
  pitch:    { bg: 'linear-gradient(135deg, #120826, #3b0764)', text: '#faf5ff', muted: '#d8b4fe', accent: '#f472b6', card: 'rgba(244,114,182,.12)' },
  minimal:  { bg: '#faf8f4', text: '#1c1917', muted: '#57534e', accent: '#d97706', card: 'rgba(28,25,23,.06)' },
  cyber:    { bg: 'linear-gradient(135deg, #040712, #0f172a)', text: '#e2f8ff', muted: '#7dd3fc', accent: '#06b6d4', card: 'rgba(6,182,212,.12)' },
  botanical:{ bg: 'linear-gradient(135deg, #f1f8f3, #dceee2)', text: '#143122', muted: '#3f6a52', accent: '#10b981', card: 'rgba(16,185,129,.12)' },
  sunset:   { bg: 'linear-gradient(135deg, #431407, #881337)', text: '#fff7ed', muted: '#fed7aa', accent: '#fb923c', card: 'rgba(255,255,255,.11)' },
  blank:    { bg: '#ffffff', text: '#111827', muted: '#6b7280', accent: '#6366f1', card: 'rgba(99,102,241,.08)' },
};

const SHAPES = [
  { id: 'rect', label: 'Rectangle' },
  { id: 'rounded', label: 'Card' },
  { id: 'circle', label: 'Circle' },
  { id: 'pill', label: 'Pill' },
  { id: 'triangle', label: 'Triangle' },
  { id: 'diamond', label: 'Diamond' },
  { id: 'star', label: 'Star' },
  { id: 'arrow', label: 'Arrow' },
  { id: 'line', label: 'Divider' },
];

const SWATCHES = ['#8b5cf6', '#3b82f6', '#06b6d4', '#10b981', '#f59e0b', '#f97316', '#f43f5e', '#ec4899', '#ffffff', '#0f172a', 'transparent'];

let el = null;
let openId = null;
let slideIdx = 0;
let selElId = null;
let D = null; // working copy of open seminar
let dragAct = null;
let presenting = false;

const clone = (x) => JSON.parse(JSON.stringify(x));
const tplOf = (id) => TEMPLATES[id] || TEMPLATES.academic;

function makeSlide(layout, tplId, titleText = '') {
  const T = tplOf(tplId);
  const id = uid('sl');
  const els = [];
  if (layout === 'title') {
    els.push(
      { id: uid('e'), kind: 'shape', shape: 'pill', x: 8, y: 18, w: 22, h: 7, fill: T.accent, stroke: 'transparent', opacity: 0.9, text: 'SEMINAR', color: '#fff', fs: 13, bold: true, align: 'center' },
      { id: uid('e'), kind: 'text', x: 8, y: 30, w: 84, h: 24, text: titleText || 'Presentation Title', color: T.text, fs: 44, bold: true, align: 'start' },
      { id: uid('e'), kind: 'text', x: 8, y: 58, w: 68, h: 14, text: 'Subtitle · Presenter name · Date', color: T.muted, fs: 20, bold: false, align: 'start' },
      { id: uid('e'), kind: 'shape', shape: 'line', x: 8, y: 78, w: 30, h: 2, fill: T.accent, stroke: 'transparent', opacity: 1 },
    );
  } else if (layout === 'twoCol') {
    els.push(
      { id: uid('e'), kind: 'text', x: 6, y: 8, w: 88, h: 13, text: 'Key Comparison', color: T.text, fs: 32, bold: true, align: 'start' },
      { id: uid('e'), kind: 'shape', shape: 'rounded', x: 6, y: 25, w: 42, h: 64, fill: T.card, stroke: T.accent, opacity: 1, radius: 18, text: 'Column One\n\n• Main idea\n• Supporting evidence\n• Key detail', color: T.text, fs: 18, align: 'start' },
      { id: uid('e'), kind: 'shape', shape: 'rounded', x: 52, y: 25, w: 42, h: 64, fill: T.card, stroke: T.accent, opacity: 1, radius: 18, text: 'Column Two\n\n• Second perspective\n• Results & impact\n• Takeaway', color: T.text, fs: 18, align: 'start' },
    );
  } else if (layout === 'stat') {
    els.push(
      { id: uid('e'), kind: 'text', x: 8, y: 12, w: 84, h: 12, text: 'Key Highlight', color: T.muted, fs: 22, bold: true, align: 'center' },
      { id: uid('e'), kind: 'text', x: 10, y: 28, w: 80, h: 32, text: '94%', color: T.accent, fs: 86, bold: true, align: 'center' },
      { id: uid('e'), kind: 'text', x: 16, y: 64, w: 68, h: 18, text: 'Describe the breakthrough metric, experiment outcome, or core research finding here.', color: T.text, fs: 20, align: 'center' },
    );
  } else if (layout === 'quote') {
    els.push(
      { id: uid('e'), kind: 'shape', shape: 'rounded', x: 10, y: 18, w: 80, h: 64, fill: T.card, stroke: T.accent, opacity: 1, radius: 24, text: '“Great seminars turn complex ideas into clear stories everyone remembers.”\n\n— Author / Source', color: T.text, fs: 26, bold: true, align: 'center' },
    );
  } else if (layout === 'content') {
    els.push(
      { id: uid('e'), kind: 'text', x: 7, y: 9, w: 86, h: 14, text: 'Section Heading', color: T.text, fs: 34, bold: true, align: 'start' },
      { id: uid('e'), kind: 'shape', shape: 'line', x: 7, y: 23, w: 18, h: 2, fill: T.accent, stroke: 'transparent', opacity: 1 },
      { id: uid('e'), kind: 'text', x: 7, y: 30, w: 86, h: 58, text: '• First key point — double-click any text to edit directly\n• Drag elements anywhere on the slide or resize from the corner\n• Add shapes, callouts, and images from the top bar', color: T.text, fs: 21, align: 'start' },
    );
  }
  return { id, bg: T.bg, els };
}

function save() {
  if (!D) return;
  D.updated = Date.now();
  api.upsert('seminars', clone(D));
}

function curSlide() {
  if (!D || !D.slides || !D.slides.length) return null;
  slideIdx = clamp(slideIdx, 0, D.slides.length - 1);
  return D.slides[slideIdx];
}

function shapeSvg(shape, fill, stroke) {
  const f = esc(fill || 'transparent');
  const s = esc(stroke || 'transparent');
  const sw = stroke && stroke !== 'transparent' ? 2.5 : 0;
  if (shape === 'triangle') return `<svg class="sem-svg" viewBox="0 0 100 100" preserveAspectRatio="none"><polygon points="50,4 96,96 4,96" fill="${f}" stroke="${s}" stroke-width="${sw}"/></svg>`;
  if (shape === 'diamond') return `<svg class="sem-svg" viewBox="0 0 100 100" preserveAspectRatio="none"><polygon points="50,3 97,50 50,97 3,50" fill="${f}" stroke="${s}" stroke-width="${sw}"/></svg>`;
  if (shape === 'star') return `<svg class="sem-svg" viewBox="0 0 100 100" preserveAspectRatio="none"><polygon points="50,4 63,36 97,38 70,59 79,94 50,74 21,94 30,59 3,38 37,36" fill="${f}" stroke="${s}" stroke-width="${sw}"/></svg>`;
  if (shape === 'arrow') return `<svg class="sem-svg" viewBox="0 0 100 60" preserveAspectRatio="none"><polygon points="2,20 64,20 64,5 98,30 64,55 64,40 2,40" fill="${f}" stroke="${s}" stroke-width="${sw}"/></svg>`;
  return '';
}

function renderEl(e, interactive = true) {
  const isSel = interactive && e.id === selElId;
  const baseStyle = `left:${e.x}%;top:${e.y}%;width:${e.w}%;height:${e.h}%;opacity:${e.opacity == null ? 1 : e.opacity};`;
  if (e.kind === 'image') {
    return `<div class="sem-el img${isSel ? ' sel' : ''}" data-eid="${esc(e.id)}" style="${baseStyle}border-radius:${e.radius || 12}px">
      <img src="${esc(e.src)}" alt="" draggable="false">
      ${interactive ? '<i class="sem-rz" data-rz="1"></i>' : ''}
    </div>`;
  }
  const svgShape = e.kind === 'shape' && ['triangle', 'diamond', 'star', 'arrow'].includes(e.shape);
  const rad = e.shape === 'circle' ? '50%' : e.shape === 'pill' ? '999px' : e.shape === 'line' ? '999px' : `${e.radius || (e.shape === 'rounded' ? 16 : 6)}px`;
  const boxStyle = svgShape
    ? ''
    : `background:${e.fill || 'transparent'};border:${e.stroke && e.stroke !== 'transparent' ? `2px solid ${e.stroke}` : '0'};border-radius:${rad};`;
  const txtStyle = `color:${e.color || '#fff'};font-size:${e.fs || 20}px;font-weight:${e.bold ? 700 : 400};text-align:${e.align || 'start'};`;
  const hasTxt = e.kind === 'text' || (e.kind === 'shape' && e.shape !== 'line');
  return `<div class="sem-el k-${e.kind}${isSel ? ' sel' : ''}" data-eid="${esc(e.id)}" style="${baseStyle}${boxStyle}">
    ${svgShape ? shapeSvg(e.shape, e.fill, e.stroke) : ''}
    ${hasTxt ? `<div class="sem-txt" data-txt="${esc(e.id)}" style="${txtStyle}">${esc(e.text || '')}</div>` : ''}
    ${interactive ? '<i class="sem-rz" data-rz="1"></i>' : ''}
  </div>`;
}

function renderList() {
  const list = (store.S.seminars || []).slice().sort((a, b) => (b.updated || b.created || 0) - (a.updated || a.created || 0));
  el.innerHTML = `
    <header class="page-head">
      <div><h1>${esc(t('nav.seminar'))}</h1><p class="muted">${esc(t('sem.sub'))}</p></div>
      <button class="btn primary" id="semNew">${ic('plus')}<span>${esc(t('sem.new'))}</span></button>
    </header>
    ${list.length ? `<div class="sem-grid">${list.map((s, i) => {
      const sl = (s.slides && s.slides[0]) || { bg: tplOf(s.tpl).bg, els: [] };
      return `<div class="sem-card" data-open="${esc(s.id)}" style="--d:${Math.min(i, 12) * 30}ms">
        <div class="sem-thumb" style="background:${esc(sl.bg)}">
          <div class="sem-mini">${(sl.els || []).map((x) => renderEl(x, false)).join('')}</div>
        </div>
        <div class="sem-c-foot">
          <div><b>${esc(s.name || t('sem.titlePh'))}</b><small class="muted">${(s.slides || []).length} ${esc(t('sem.slides'))}</small></div>
          <button class="icon-btn sm danger" data-del="${esc(s.id)}" title="${esc(t('common.delete'))}">${ic('trash')}</button>
        </div>
      </div>`;
    }).join('')}</div>` : emptyState('window', t('sem.emptyTitle'), t('sem.emptyText'), `<button class="btn primary" id="semNew2">${ic('plus')}<span>${esc(t('sem.new'))}</span></button>`)}`;

  el.querySelector('#semNew').addEventListener('click', newSeminarModal);
  const n2 = el.querySelector('#semNew2');
  if (n2) n2.addEventListener('click', newSeminarModal);
  el.querySelectorAll('[data-open]').forEach((c) => c.addEventListener('click', (e) => {
    if (e.target.closest('[data-del]')) return;
    const hit = (store.S.seminars || []).find((x) => x.id === c.dataset.open);
    if (!hit) return;
    openId = hit.id;
    D = clone(hit);
    slideIdx = 0;
    selElId = null;
    render();
  }));
  el.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async (e) => {
    e.stopPropagation();
    const hit = (store.S.seminars || []).find((x) => x.id === b.dataset.del);
    if (hit && await confirmBox(t('common.confirmDelete', { name: hit.name || t('sem.titlePh') }))) {
      await api.remove('seminars', hit.id);
    }
  }));
}

function renderEditor() {
  const sl = curSlide();
  const selEl = sl && (sl.els || []).find((x) => x.id === selElId);
  el.innerHTML = `<div class="sem-studio">
    <div class="sem-bar">
      <button class="icon-btn" id="semBack" title="${esc(t('common.back'))}">${ic('chevL', 'flip-rtl')}</button>
      <input class="plan-title sem-name" id="semTitle" value="${esc(D.name || '')}" maxlength="70" placeholder="${esc(t('sem.titlePh'))}">
      <i class="sep"></i>
      <button class="btn ghost sm" id="addTxt">${ic('h1')}<span>${esc(t('sem.addText'))}</span></button>
      <div class="sem-pop-wrap">
        <button class="btn ghost sm" id="addShpBtn">${ic('rect')}<span>${esc(t('sem.addShape'))}</span></button>
        <div class="sem-shp-pop" id="shpPop" hidden>${SHAPES.map((s) => `<button class="chip sm" data-addshp="${s.id}">${esc(s.label)}</button>`).join('')}</div>
      </div>
      <button class="btn ghost sm" id="addCallout">${ic('sparkle')}<span>${esc(t('sem.addCallout'))}</span></button>
      <button class="btn ghost sm" id="addImg">${ic('upload')}<span>${esc(t('sem.addImage'))}</span></button>
      <input type="file" id="imgPick" accept="image/*" hidden>
      <span class="grow"></span>
      <button class="btn ghost sm" id="semTplBtn">${ic('palette')}<span>${esc(t('sem.template'))}</span></button>
      <button class="btn ghost sm" id="semExport">${ic('download')}<span>${esc(t('sem.export'))}</span></button>
      <button class="btn primary sm" id="semPresent">${ic('play')}<span>${esc(t('sem.present'))}</span></button>
    </div>

    <div class="sem-work">
      <aside class="sem-rail card">
        <div class="sem-rail-top">
          <span class="eyebrow">${esc(t('sem.slides'))} (${D.slides.length})</span>
          <button class="icon-btn sm" id="addSlideBtn" title="${esc(t('sem.addSlide'))}">${ic('plus')}</button>
        </div>
        <div class="sem-slist">${D.slides.map((s, idx) => `<div class="sem-sitem${idx === slideIdx ? ' on' : ''}" data-si="${idx}">
          <span class="sem-sn">${idx + 1}</span>
          <div class="sem-sthumb" style="background:${esc(s.bg)}"><div class="sem-mini">${(s.els || []).map((x) => renderEl(x, false)).join('')}</div></div>
          <div class="sem-sacts">
            <button class="icon-btn sm" data-sdup="${idx}" title="${esc(t('sem.dupSlide'))}">${ic('copy')}</button>
            ${D.slides.length > 1 ? `<button class="icon-btn sm danger" data-sdel="${idx}" title="${esc(t('sem.delSlide'))}">${ic('trash')}</button>` : ''}
          </div>
        </div>`).join('')}</div>
      </aside>

      <div class="sem-center">
        <div class="sem-stage-box">
          <div class="sem-stage" id="semStage" style="background:${esc(sl ? sl.bg : '#111')}">
            ${sl ? (sl.els || []).map((x) => renderEl(x, true)).join('') : ''}
          </div>
        </div>
      </div>

      <aside class="sem-insp card">
        <div class="eyebrow" style="margin-bottom:8px">${ic('sliders')}${esc(t('sem.inspector'))}</div>
        ${selEl ? inspectorElHtml(selEl) : inspectorSlideHtml(sl)}
      </aside>
    </div>
  </div>`;
  bindEditor();
}

function swatchRow(attr, current) {
  return `<div class="sem-swatches">${SWATCHES.map((c) => `<button class="sem-sw${current === c ? ' on' : ''}" data-${attr}="${c}" style="background:${c === 'transparent' ? 'repeating-conic-gradient(#666 0% 25%, #999 0% 50%) 50% / 10px 10px' : c}" title="${c}"></button>`).join('')}</div>`;
}

function inspectorSlideHtml(sl) {
  return `<div class="sem-insp-body">
    <div class="field"><span>${esc(t('sem.bg'))}</span>
      <div class="sem-tpl-mini">${Object.entries(TEMPLATES).map(([k, v]) => `<button class="sem-bg-sw" data-sbg="${esc(v.bg)}" style="background:${v.bg}" title="${esc(t(`sem.tpl.${k}`))}"></button>`).join('')}</div>
    </div>
    <div class="field"><span>${esc(t('sem.addSlide'))} (${esc(t('sem.layout'))})</span>
      <div class="sem-lays">${['title', 'content', 'twoCol', 'stat', 'quote', 'blank'].map((l) => `<button class="btn ghost sm" data-addlay="${l}">${ic('plus')}<span>${esc(t(`sem.lay.${l}`))}</span></button>`).join('')}</div>
    </div>
  </div>`;
}

function inspectorElHtml(e) {
  return `<div class="sem-insp-body">
    ${e.kind !== 'image' ? `
      <div class="field"><span>${esc(t('sem.textCol'))}</span>${swatchRow('ecolor', e.color)}</div>
      <label class="field"><span>${esc(t('sem.fontSize'))}: ${e.fs || 20}px</span><input type="range" class="range" id="inFs" min="11" max="96" value="${e.fs || 20}"></label>
      <div class="row-btns">
        <button class="chip sm${e.bold ? ' on' : ''}" id="inBold"><b>B</b></button>
        ${['start', 'center', 'end'].map((a) => `<button class="chip sm${(e.align || 'start') === a ? ' on' : ''}" data-ealign="${a}">${a === 'start' ? '≡' : a === 'center' ? '═' : '≣'}</button>`).join('')}
      </div>
    ` : ''}
    ${e.kind === 'shape' ? `
      <div class="field"><span>${esc(t('sem.fill'))}</span>${swatchRow('efill', e.fill)}</div>
      <div class="field"><span>${esc(t('sem.stroke'))}</span>${swatchRow('estroke', e.stroke)}</div>
      <label class="field"><span>${esc(t('sem.radius'))}: ${e.radius || 0}px</span><input type="range" class="range" id="inRad" min="0" max="48" value="${e.radius || 0}"></label>
    ` : ''}
    <label class="field"><span>${esc(t('sem.opacity'))}: ${Math.round((e.opacity == null ? 1 : e.opacity) * 100)}%</span><input type="range" class="range" id="inOp" min="0.1" max="1" step="0.05" value="${e.opacity == null ? 1 : e.opacity}"></label>
    <div class="row-btns" style="margin-top:6px">
      <button class="btn ghost sm" id="inFront">${esc(t('sem.bringFront'))}</button>
      <button class="btn ghost sm" id="inBack">${esc(t('sem.sendBack'))}</button>
      <button class="btn ghost sm danger" id="inDel">${ic('trash')}<span>${esc(t('sem.delEl'))}</span></button>
    </div>
  </div>`;
}

function bindEditor() {
  const q = (s) => el.querySelector(s);
  const sl = curSlide();
  const selEl = sl && (sl.els || []).find((x) => x.id === selElId);

  q('#semBack').addEventListener('click', () => { save(); openId = null; D = null; render(); });
  q('#semTitle').addEventListener('change', (e) => { D.name = e.target.value.trim() || t('sem.titlePh'); save(); });
  q('#addSlideBtn').addEventListener('click', () => {
    D.slides.splice(slideIdx + 1, 0, makeSlide('content', D.tpl));
    slideIdx++;
    selElId = null;
    save();
    render();
  });
  q('#addTxt').addEventListener('click', () => {
    const T = tplOf(D.tpl);
    const ne = { id: uid('e'), kind: 'text', x: 16, y: 36, w: 60, h: 16, text: 'Double-click to edit text', color: T.text, fs: 26, bold: false, align: 'start' };
    sl.els.push(ne);
    selElId = ne.id;
    save();
    render();
  });
  const shpBtn = q('#addShpBtn');
  const shpPop = q('#shpPop');
  shpBtn.addEventListener('click', (e) => { e.stopPropagation(); shpPop.hidden = !shpPop.hidden; });
  shpPop.querySelectorAll('[data-addshp]').forEach((b) => b.addEventListener('click', () => {
    const T = tplOf(D.tpl);
    const s = b.dataset.addshp;
    const ne = { id: uid('e'), kind: 'shape', shape: s, x: 30, y: 30, w: s === 'line' ? 40 : 28, h: s === 'line' ? 2 : 24, fill: T.accent, stroke: 'transparent', opacity: 0.9, radius: s === 'rounded' ? 18 : 6, text: '', color: '#fff', fs: 18, align: 'center' };
    sl.els.push(ne);
    selElId = ne.id;
    shpPop.hidden = true;
    save();
    render();
  }));
  q('#addCallout').addEventListener('click', () => {
    const T = tplOf(D.tpl);
    const ne = { id: uid('e'), kind: 'shape', shape: 'rounded', x: 12, y: 60, w: 76, h: 22, fill: T.card, stroke: T.accent, opacity: 1, radius: 18, text: 'Key Insight: highlight an important takeaway here.', color: T.text, fs: 20, bold: true, align: 'start' };
    sl.els.push(ne);
    selElId = ne.id;
    save();
    render();
  });
  q('#addImg').addEventListener('click', () => q('#imgPick').click());
  q('#imgPick').addEventListener('change', (ev) => {
    const file = ev.target.files && ev.target.files[0];
    if (!file) return;
    const rd = new FileReader();
    rd.onload = () => {
      const img = new Image();
      img.onload = () => {
        // Compress/resize gently so saved seminars stay fast & small
        const max = 960;
        const sc = Math.min(1, max / Math.max(img.width, img.height));
        const cv = document.createElement('canvas');
        cv.width = Math.round(img.width * sc);
        cv.height = Math.round(img.height * sc);
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
        const src = cv.toDataURL('image/jpeg', 0.84);
        const ne = { id: uid('e'), kind: 'image', x: 22, y: 20, w: 50, h: 52, src, radius: 14, opacity: 1 };
        sl.els.push(ne);
        selElId = ne.id;
        save();
        render();
      };
      img.src = rd.result;
    };
    rd.readAsDataURL(file);
  });
  q('#semTplBtn').addEventListener('click', applyTemplateModal);
  q('#semPresent').addEventListener('click', openPresenter);
  q('#semExport').addEventListener('click', async () => {
    const ok = await api.exportSeminar(D.name || 'seminar', buildExportHtml(D));
    if (ok) toast(t('sem.exported'), 'check');
  });

  // Slide rail
  el.querySelectorAll('[data-si]').forEach((item) => item.addEventListener('click', (e) => {
    if (e.target.closest('button')) return;
    slideIdx = Number(item.dataset.si);
    selElId = null;
    render();
  }));
  el.querySelectorAll('[data-sdup]').forEach((b) => b.addEventListener('click', () => {
    const i = Number(b.dataset.sdup);
    const copy = clone(D.slides[i]);
    copy.id = uid('sl');
    copy.els.forEach((x) => { x.id = uid('e'); });
    D.slides.splice(i + 1, 0, copy);
    slideIdx = i + 1;
    save();
    render();
  }));
  el.querySelectorAll('[data-sdel]').forEach((b) => b.addEventListener('click', () => {
    const i = Number(b.dataset.sdel);
    if (D.slides.length <= 1) return;
    D.slides.splice(i, 1);
    slideIdx = clamp(slideIdx, 0, D.slides.length - 1);
    selElId = null;
    save();
    render();
  }));

  // Inspector bindings
  el.querySelectorAll('[data-sbg]').forEach((b) => b.addEventListener('click', () => { sl.bg = b.dataset.sbg; save(); render(); }));
  el.querySelectorAll('[data-addlay]').forEach((b) => b.addEventListener('click', () => {
    D.slides.splice(slideIdx + 1, 0, makeSlide(b.dataset.addlay, D.tpl));
    slideIdx++;
    selElId = null;
    save();
    render();
  }));
  if (selEl) {
    el.querySelectorAll('[data-ecolor]').forEach((b) => b.addEventListener('click', () => { selEl.color = b.dataset.ecolor; save(); render(); }));
    el.querySelectorAll('[data-efill]').forEach((b) => b.addEventListener('click', () => { selEl.fill = b.dataset.efill; save(); render(); }));
    el.querySelectorAll('[data-estroke]').forEach((b) => b.addEventListener('click', () => { selEl.stroke = b.dataset.estroke; save(); render(); }));
    el.querySelectorAll('[data-ealign]').forEach((b) => b.addEventListener('click', () => { selEl.align = b.dataset.ealign; save(); render(); }));
    const fs = q('#inFs');
    if (fs) fs.addEventListener('input', () => { selEl.fs = Number(fs.value); const dom = q(`[data-txt="${CSS.escape(selEl.id)}"]`); if (dom) dom.style.fontSize = `${selEl.fs}px`; });
    if (fs) fs.addEventListener('change', () => { save(); render(); });
    const bold = q('#inBold');
    if (bold) bold.addEventListener('click', () => { selEl.bold = !selEl.bold; save(); render(); });
    const rad = q('#inRad');
    if (rad) rad.addEventListener('change', () => { selEl.radius = Number(rad.value); save(); render(); });
    const op = q('#inOp');
    if (op) op.addEventListener('change', () => { selEl.opacity = Number(op.value); save(); render(); });
    q('#inFront').addEventListener('click', () => { sl.els = sl.els.filter((x) => x.id !== selEl.id); sl.els.push(selEl); save(); render(); });
    q('#inBack').addEventListener('click', () => { sl.els = sl.els.filter((x) => x.id !== selEl.id); sl.els.unshift(selEl); save(); render(); });
    q('#inDel').addEventListener('click', () => { sl.els = sl.els.filter((x) => x.id !== selEl.id); selElId = null; save(); render(); });
  }

  // Stage pointer drag / resize / inline text edit
  const stage = q('#semStage');
  stage.addEventListener('pointerdown', (e) => {
    shpPop.hidden = true;
    const node = e.target.closest('.sem-el');
    if (!node) { selElId = null; render(); return; }
    const id = node.dataset.eid;
    const item = sl.els.find((x) => x.id === id);
    if (!item) return;
    if (node.querySelector('[contenteditable="true"]')) return;
    if (selElId !== id) { selElId = id; render(); return; }
    const isRz = !!e.target.closest('[data-rz]');
    const sr = stage.getBoundingClientRect();
    dragAct = {
      item, node, isRz, sx: e.clientX, sy: e.clientY,
      ox: item.x, oy: item.y, ow: item.w, oh: item.h,
      sw: sr.width, sh: sr.height, moved: false,
    };
    const mv = (ev) => {
      if (!dragAct) return;
      const dx = ((ev.clientX - dragAct.sx) / dragAct.sw) * 100;
      const dy = ((ev.clientY - dragAct.sy) / dragAct.sh) * 100;
      if (Math.abs(dx) + Math.abs(dy) > 0.3) dragAct.moved = true;
      if (!dragAct.moved) return;
      if (dragAct.isRz) {
        dragAct.item.w = clamp(Math.round((dragAct.ow + dx) * 10) / 10, 6, 100 - dragAct.item.x);
        dragAct.item.h = clamp(Math.round((dragAct.oh + dy) * 10) / 10, 2, 100 - dragAct.item.y);
        dragAct.node.style.width = `${dragAct.item.w}%`;
        dragAct.node.style.height = `${dragAct.item.h}%`;
      } else {
        dragAct.item.x = clamp(Math.round((dragAct.ox + dx) * 10) / 10, 0, 100 - dragAct.item.w);
        dragAct.item.y = clamp(Math.round((dragAct.oy + dy) * 10) / 10, 0, 100 - dragAct.item.h);
        dragAct.node.style.left = `${dragAct.item.x}%`;
        dragAct.node.style.top = `${dragAct.item.y}%`;
      }
    };
    const up = () => {
      window.removeEventListener('pointermove', mv);
      window.removeEventListener('pointerup', up);
      if (dragAct && dragAct.moved) save();
      dragAct = null;
    };
    window.addEventListener('pointermove', mv);
    window.addEventListener('pointerup', up);
  });

  stage.addEventListener('dblclick', (e) => {
    const txt = e.target.closest('.sem-txt');
    if (!txt) return;
    const id = txt.dataset.txt;
    const item = sl.els.find((x) => x.id === id);
    if (!item) return;
    txt.contentEditable = 'true';
    txt.focus();
    const finish = () => {
      txt.contentEditable = 'false';
      item.text = txt.innerText;
      save();
      render();
    };
    txt.addEventListener('blur', finish, { once: true });
    txt.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') { ev.preventDefault(); txt.blur(); } });
  });
}

function newSeminarModal() {
  let picked = 'academic';
  const body = document.createElement('div');
  body.className = 'sem-new-dlg';
  body.innerHTML = `
    <label class="field"><span>${esc(t('common.name'))}</span><input class="input" id="snName" maxlength="70" placeholder="${esc(t('sem.titlePh'))}"></label>
    <div class="field"><span>${esc(t('sem.template'))}</span>
      <div class="sem-tpl-grid">${Object.entries(TEMPLATES).map(([k, v]) => `<button type="button" class="sem-tpl-tile${k === picked ? ' on' : ''}" data-tpl="${k}">
        <div class="sem-tpl-prev" style="background:${v.bg};color:${v.text}"><i style="background:${v.accent}"></i><b>Aa</b></div>
        <span>${esc(t(`sem.tpl.${k}`))}</span></button>`).join('')}</div></div>`;
  body.querySelectorAll('[data-tpl]').forEach((b) => b.addEventListener('click', () => {
    picked = b.dataset.tpl;
    body.querySelectorAll('[data-tpl]').forEach((x) => x.classList.toggle('on', x === b));
  }));
  modal({
    title: t('sem.new'),
    icon: 'window',
    wide: true,
    body,
    actions: [
      { label: t('common.cancel'), kind: 'ghost' },
      { label: t('plan.create'), kind: 'primary', submit: true, onClick: async () => {
        const name = body.querySelector('#snName').value.trim() || t('sem.titlePh');
        const sem = {
          id: uid('sm'), name, tpl: picked,
          slides: [makeSlide('title', picked, name), makeSlide('content', picked), makeSlide('twoCol', picked)],
          created: Date.now(), updated: Date.now(),
        };
        await api.upsert('seminars', sem);
        openId = sem.id;
        D = clone(sem);
        slideIdx = 0;
        selElId = null;
        render();
        return true;
      } },
    ],
  });
}

function applyTemplateModal() {
  const body = document.createElement('div');
  body.innerHTML = `<div class="sem-tpl-grid">${Object.entries(TEMPLATES).map(([k, v]) => `<button type="button" class="sem-tpl-tile${k === D.tpl ? ' on' : ''}" data-tpl="${k}">
    <div class="sem-tpl-prev" style="background:${v.bg};color:${v.text}"><i style="background:${v.accent}"></i><b>Aa</b></div>
    <span>${esc(t(`sem.tpl.${k}`))}</span></button>`).join('')}</div>`;
  const m = modal({ title: t('sem.template'), icon: 'palette', wide: true, body, actions: [{ label: t('common.close'), kind: 'ghost' }] });
  body.querySelectorAll('[data-tpl]').forEach((b) => b.addEventListener('click', () => {
    const k = b.dataset.tpl;
    const T = tplOf(k);
    D.tpl = k;
    D.slides.forEach((s) => { s.bg = T.bg; });
    save();
    m.close();
    render();
  }));
}

function openPresenter() {
  if (!D || !D.slides.length) return;
  presenting = true;
  let pi = slideIdx;
  const ov = document.createElement('div');
  ov.className = 'sem-pres';
  const paint = () => {
    const sl = D.slides[pi];
    ov.innerHTML = `<div class="sem-pres-stage" style="background:${esc(sl.bg)}">${(sl.els || []).map((x) => renderEl(x, false)).join('')}</div>
      <div class="sem-pres-hud">
        <button class="icon-btn sm" data-nav="-1">${ic('chevL')}</button>
        <span>${pi + 1} / ${D.slides.length}</span>
        <button class="icon-btn sm" data-nav="1">${ic('chevR')}</button>
        <small>${esc(t('sem.presentHint'))}</small>
        <button class="icon-btn sm" data-nav="0">${ic('close')}</button>
      </div>`;
    ov.querySelectorAll('[data-nav]').forEach((b) => b.addEventListener('click', (e) => {
      e.stopPropagation();
      const d = Number(b.dataset.nav);
      if (d === 0) close();
      else { pi = clamp(pi + d, 0, D.slides.length - 1); paint(); }
    }));
  };
  const onKey = (e) => {
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') { e.preventDefault(); pi = clamp(pi + 1, 0, D.slides.length - 1); paint(); }
    else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); pi = clamp(pi - 1, 0, D.slides.length - 1); paint(); }
  };
  const close = () => {
    presenting = false;
    window.removeEventListener('keydown', onKey);
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    ov.remove();
  };
  ov.addEventListener('click', () => { if (pi < D.slides.length - 1) { pi++; paint(); } });
  window.addEventListener('keydown', onKey);
  document.body.append(ov);
  paint();
  if (ov.requestFullscreen) ov.requestFullscreen().catch(() => {});
}

function buildExportHtml(sem) {
  const slidesHtml = sem.slides.map((sl, i) => `<section class="slide${i === 0 ? ' on' : ''}" style="background:${esc(sl.bg)}">${(sl.els || []).map((x) => renderEl(x, false)).join('')}</section>`).join('');
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(sem.name)}</title><style>
*{box-sizing:border-box}html,body{margin:0;height:100%;background:#000;font-family:"Segoe UI",system-ui,sans-serif;overflow:hidden}
.slide{display:none;position:relative;width:100vw;height:100vh;overflow:hidden}.slide.on{display:block;animation:f .3s}
@keyframes f{from{opacity:0;transform:scale(.98)}}.sem-el{position:absolute;display:flex;align-items:center;justify-content:center;padding:12px;overflow:hidden}
.sem-el.img{padding:0}.sem-el.img img{width:100%;height:100%;object-fit:cover}.sem-svg{position:absolute;inset:0;width:100%;height:100%}
.sem-txt{position:relative;z-index:2;width:100%;white-space:pre-wrap;line-height:1.3}.hud{position:fixed;bottom:14px;right:18px;color:#fff;background:rgba(0,0,0,.55);padding:6px 12px;border-radius:999px;font-size:13px}
</style></head><body>${slidesHtml}<div class="hud" id="h"></div><script>
const s=[...document.querySelectorAll('.slide')];let i=0;const g=n=>{i=Math.max(0,Math.min(s.length-1,n));s.forEach((x,k)=>x.classList.toggle('on',k===i));h.textContent=(i+1)+' / '+s.length};
g(0);addEventListener('keydown',e=>{if(e.key==='ArrowRight'||e.key===' ')g(i+1);if(e.key==='ArrowLeft')g(i-1)});addEventListener('click',()=>g(i+1));
</script></body></html>`;
}

function render() {
  if (!el || dragAct || presenting) return;
  if (openId && D) renderEditor();
  else renderList();
}

export default {
  enter(root) { el = root; openId = null; D = null; render(); },
  render,
  leave() { if (D) save(); el = null; },
};

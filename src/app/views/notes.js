// Rich-text note editor (used for document notes, notebook and rooms)
// with an 8-colour highlight pencil picker.
import { t, ic, esc, debounce } from '../core.js';

const HL_PALETTE = [
  { id: 'yellow', bg: 'rgba(255, 224, 51, .48)', hex: '#ffe033' },
  { id: 'amber', bg: 'rgba(255, 159, 46, .45)', hex: '#ff9f2e' },
  { id: 'coral', bg: 'rgba(255, 94, 108, .42)', hex: '#ff5e6c' },
  { id: 'pink', bg: 'rgba(244, 114, 182, .42)', hex: '#f472b6' },
  { id: 'purple', bg: 'rgba(192, 132, 252, .42)', hex: '#c084fc' },
  { id: 'blue', bg: 'rgba(82, 168, 255, .42)', hex: '#52a8ff' },
  { id: 'cyan', bg: 'rgba(45, 212, 191, .42)', hex: '#2dd4bf' },
  { id: 'green', bg: 'rgba(74, 222, 128, .42)', hex: '#4ade80' },
];

const TOOLS = [
  ['bold', 'bold'], ['italic', 'italic'], ['underline', 'underline'], ['strike', 'strikeThrough'],
  '|', ['h1', 'h1'], ['h2', 'h2'], ['quote', 'quote'],
  '|', ['list', 'insertUnorderedList'], ['olist', 'insertOrderedList'], ['checklist', 'checklist'],
  '|', 'hl', ['eraser', 'removeFormat'],
];

export function noteEditor(host, key, opts = {}) {
  let hlIdx = 0;
  host.classList.add('note-ed');
  host.innerHTML = `<div class="ne-bar">${TOOLS.map((x) => {
    if (x === '|') return '<i class="sep"></i>';
    if (x === 'hl') {
      return `<div class="ne-hl-grp">
        <button class="icon-btn sm ne-hl-btn" data-cmd="mark" title="${esc(t('note.highlighter'))}">${ic('highlighter')}<i class="ne-hl-dot" style="background:${HL_PALETTE[0].hex}"></i></button>
        <button class="icon-btn sm ne-hl-more" data-r="hlToggle" title="${esc(t('common.color'))}">${ic('chevD')}</button>
        <div class="ne-hl-pop" data-r="hlPop" hidden>${HL_PALETTE.map((c, i) => `<button class="ne-swatch${i === 0 ? ' on' : ''}" data-hl="${i}" style="background:${c.hex}" title="${esc(t(`color.${c.id}`))}"></button>`).join('')}</div>
      </div>`;
    }
    return `<button class="icon-btn sm" data-cmd="${x[1]}" title="${esc(t(`note.${x[0]}`))}">${ic(x[0])}</button>`;
  }).join('')}
    <span class="ne-status" data-r="status"></span></div>
    <div class="ne-body" contenteditable="true" spellcheck="true" data-ph="${esc(opts.placeholder || t('note.placeholder'))}"></div>`;

  const body = host.querySelector('.ne-body');
  const status = host.querySelector('[data-r=status]');
  const hlPop = host.querySelector('[data-r=hlPop]');
  const hlDot = host.querySelector('.ne-hl-dot');
  let loaded = false;
  let dirty = false;

  const doSave = async () => {
    if (!loaded) return;
    dirty = false;
    const html = body.innerHTML.trim() === '<br>' ? '' : body.innerHTML;
    if (opts.save) await opts.save(html); else await api.saveNote(key, html);
    status.textContent = t('note.saved');
    status.classList.add('show');
    setTimeout(() => status.classList.remove('show'), 1200);
    if (opts.onSave) opts.onSave(html, body.innerText);
  };
  const save = debounce(doSave, 700);

  (opts.load ? Promise.resolve(opts.load()) : api.getNote(key)).then((html) => {
    body.innerHTML = html || '';
    loaded = true;
    if (opts.onLoad) opts.onLoad(body);
  });

  body.addEventListener('input', () => { dirty = true; status.textContent = ''; save(); });
  body.addEventListener('mousedown', () => { if (hlPop) hlPop.hidden = true; });
  body.addEventListener('paste', (e) => {
    e.preventDefault();
    const text = e.clipboardData.getData('text/plain');
    document.execCommand('insertText', false, text);
  });
  body.addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.key.toLowerCase() === 's') { e.preventDefault(); save.flush(); }
  });
  body.addEventListener('click', (e) => {
    const li = e.target.closest('ul.checks > li');
    if (!li) return;
    const r = li.getBoundingClientRect();
    const rtl = getComputedStyle(li).direction === 'rtl';
    const x = rtl ? r.right - e.clientX : e.clientX - r.left;
    if (x < 24) { li.classList.toggle('done'); dirty = true; save(); }
  });

  host.querySelector('[data-r=hlToggle]').addEventListener('mousedown', (e) => {
    e.preventDefault();
    hlPop.hidden = !hlPop.hidden;
  });
  hlPop.querySelectorAll('[data-hl]').forEach((sw) => sw.addEventListener('mousedown', (e) => {
    e.preventDefault();
    hlIdx = Number(sw.dataset.hl) || 0;
    const pick = HL_PALETTE[hlIdx];
    hlDot.style.background = pick.hex;
    hlPop.querySelectorAll('[data-hl]').forEach((x) => x.classList.toggle('on', x === sw));
    hlPop.hidden = true;
    body.focus();
    document.execCommand('hiliteColor', false, pick.bg);
    dirty = true;
    save();
  }));

  host.querySelectorAll('[data-cmd]').forEach((b) => b.addEventListener('mousedown', (e) => {
    e.preventDefault();
    body.focus();
    const cmd = b.dataset.cmd;
    if (cmd === 'h1' || cmd === 'h2' || cmd === 'quote') {
      const tag = cmd === 'quote' ? 'blockquote' : cmd;
      const cur = document.queryCommandValue('formatBlock').toLowerCase();
      document.execCommand('formatBlock', false, cur === tag ? 'p' : tag);
    } else if (cmd === 'checklist') {
      document.execCommand('insertUnorderedList');
      const sel = getSelection();
      const node = sel.anchorNode && (sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement);
      const ul = node && node.closest('ul');
      if (ul) ul.classList.add('checks');
    } else if (cmd === 'mark') {
      document.execCommand('hiliteColor', false, HL_PALETTE[hlIdx].bg);
    } else {
      document.execCommand(cmd);
    }
    dirty = true;
    save();
  }));

  return {
    body,
    insertQuote(text, ref) {
      const q = document.createElement('blockquote');
      q.textContent = text;
      if (ref) {
        const s = document.createElement('cite');
        s.textContent = ` — ${ref}`;
        q.append(s);
      }
      const p = document.createElement('p');
      p.append(document.createElement('br'));
      body.append(q, p);
      q.classList.add('flash');
      q.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      dirty = true;
      save();
    },
    flush() { if (dirty) save.flush(); },
    setHtml(html) {
      if (dirty || document.activeElement === body || body.innerHTML === (html || '')) return false;
      body.innerHTML = html || '';
      return true;
    },
  };
}

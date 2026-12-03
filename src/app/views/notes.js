// Rich-text note editor (used for document notes and the notebook).
import { t, ic, esc, debounce } from '../core.js';

const TOOLS = [
  ['bold', 'bold', 'B'], ['italic', 'italic', 'I'], ['underline', 'underline', 'U'], ['strike', 'strikeThrough', ''],
  '|', ['h1', 'h1', ''], ['h2', 'h2', ''], ['quote', 'quote', ''],
  '|', ['list', 'insertUnorderedList', ''], ['olist', 'insertOrderedList', ''], ['checklist', 'checklist', ''],
  '|', ['highlighter', 'mark', ''], ['eraser', 'removeFormat', ''],
];

export function noteEditor(host, key, opts = {}) {
  host.classList.add('note-ed');
  host.innerHTML = `<div class="ne-bar">${TOOLS.map((x) => (x === '|' ? '<i class="sep"></i>'
    : `<button class="icon-btn sm" data-cmd="${x[1]}" title="${esc(t(`note.${x[0]}`))}">${ic(x[0])}</button>`)).join('')}
    <span class="ne-status" data-r="status"></span></div>
    <div class="ne-body" contenteditable="true" spellcheck="true" data-ph="${esc(opts.placeholder || t('note.placeholder'))}"></div>`;
  const body = host.querySelector('.ne-body');
  const status = host.querySelector('[data-r=status]');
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
  body.addEventListener('paste', (e) => {
    e.preventDefault();
    const text = e.clipboardData.getData('text/plain');
    document.execCommand('insertText', false, text);
  });
  body.addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.key.toLowerCase() === 's') { e.preventDefault(); save.flush(); }
  });
  // checklist: click the box to tick it
  body.addEventListener('click', (e) => {
    const li = e.target.closest('ul.checks > li');
    if (!li) return;
    const r = li.getBoundingClientRect();
    const rtl = getComputedStyle(li).direction === 'rtl';
    const x = rtl ? r.right - e.clientX : e.clientX - r.left;
    if (x < 24) { li.classList.toggle('done'); dirty = true; save(); }
  });

  host.querySelectorAll('[data-cmd]').forEach((b) => b.addEventListener('mousedown', (e) => {
    e.preventDefault(); // keep the selection in the editor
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
      document.execCommand('hiliteColor', false, 'rgba(255, 214, 10, .45)');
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
    // Show content that changed somewhere else (a friend in a room), unless you are typing.
    setHtml(html) {
      if (dirty || document.activeElement === body || body.innerHTML === (html || '')) return false;
      body.innerHTML = html || '';
      return true;
    },
  };
}

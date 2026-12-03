// The big timer card used on Home and Timer (same look as the widget),
// plus the task picker dialog.
import { t, ic, esc, FT, store, modal, toast } from '../core.js';

const pad = FT.pad;

export function timerCardHtml(big) {
  return `<div class="tcard${big ? ' big' : ''}" data-status="idle">
    <div class="tc-left">
      <div class="tc-top"><span class="tc-status"><i class="dot"></i><span data-r="status"></span></span>
        <button class="icon-btn sm tc-end" data-r="end">${ic('stop')}</button></div>
      <div class="tc-digits" data-r="digits"></div>
      <button class="tc-task" data-r="task"><i class="dot"></i><span></span>${ic('chevD')}</button>
    </div>
    <div class="tc-right">
      <div class="tc-panel tc-info"><div class="tc-hdr" data-r="hdr"></div>
        <button class="tc-pill" data-r="pill"><span class="ic"></span><span class="tx"></span></button></div>
      <div class="tc-panel tc-ctrls"><button data-r="back"></button><button data-r="play" class="play"></button><button data-r="fwd"></button></div>
    </div>
    <div class="tc-goal"><i></i></div>
  </div>`;
}

export function bindTimerCard(root) {
  const r = (n) => root.querySelector(`[data-r=${n}]`);
  r('play').addEventListener('click', () => api.act('toggle'));
  r('back').addEventListener('click', () => api.act('skip', { dir: -1 }));
  r('fwd').addEventListener('click', () => api.act('skip', { dir: 1 }));
  r('pill').addEventListener('click', () => api.act(store.S.active ? 'timestamp' : 'start'));
  r('task').addEventListener('click', () => pickTask());
  r('end').addEventListener('click', () => endSession());
  root._cache = {};
}

export function endSession() {
  const S = store.S;
  if (!S.active) return;
  const focus = FT.focusMs(S.active, Date.now());
  modal({
    title: t('timer.endTitle'),
    icon: 'stop',
    body: `<p class="muted">${esc(t('timer.endText', { name: S.active.name, d: FT.fmtDur(focus) }))}</p>`,
    actions: [
      { label: t('common.cancel'), kind: 'ghost' },
      { label: t('act.end'), kind: 'primary', icon: 'check', onClick: () => api.act('end') },
    ],
  });
}

function set(el, key, val, fn) {
  const c = el._c || (el._c = {});
  if (c[key] === val) return;
  c[key] = val;
  fn(val);
}

export function updateTimerCard(root, now) {
  const S = store.S;
  if (!S || !root) return;
  const s = S.settings;
  const v = FT.timerView(S, now);
  const r = (n) => root.querySelector(`[data-r=${n}]`);
  root.dataset.status = v.status;
  set(root, 'status', t(`status.${v.status}`), (x) => { r('status').textContent = x; });
  set(root, 'hdr', v.header, (x) => { r('hdr').textContent = x; });
  r('end').hidden = !S.active;
  r('end').title = t('act.end');

  // digits (stacked like the reference widget, or classic)
  const p = FT.parts(v.ms, v.down);
  const classic = s.layout === 'classic';
  let rows;
  if (classic) rows = [[p.h ? `${p.h}:${pad(p.m)}:${pad(p.s)}` : `${pad(p.m)}:${pad(p.s)}`, '']];
  else if (p.h) rows = [[pad(p.s), t('unit.sec')], [pad(p.m), t('unit.min')], [String(p.h), t('unit.hr')]];
  else rows = [[pad(p.s), t('unit.sec')], [String(p.m), t('unit.min')]];
  const d = r('digits');
  const key = `${classic}|${rows.length}|${rows.map((x) => x[1]).join()}`;
  if (d._key !== key) {
    d._key = key;
    d.className = `tc-digits${classic ? ' classic' : ''}${rows.length === 3 ? ' three' : ''}`;
    d.innerHTML = rows.map(() => '<div class="row"><b></b><span></span></div>').join('');
  }
  rows.forEach((x, i) => {
    const row = d.children[i];
    if (row.firstChild.textContent !== x[0]) row.firstChild.textContent = x[0];
    if (row.lastChild.textContent !== x[1]) row.lastChild.textContent = x[1];
  });

  // pill
  const pillKey = S.active ? `flag${v.marks}` : 'start';
  set(root, 'pill', `${pillKey}|${s.language}`, () => {
    const pill = r('pill');
    pill.querySelector('.ic').innerHTML = ic(S.active ? 'flag' : 'play');
    pill.querySelector('.tx').textContent = S.active ? (v.marks ? t('w.clickHereN', { n: v.marks }) : t('w.clickHere')) : t('act.start');
    pill.title = S.active ? t('act.timestamp') : t('act.start');
  });

  const focusing = v.status === 'focus';
  set(root, 'play', `${focusing}|${!!S.active}|${s.language}`, () => {
    r('play').innerHTML = ic(focusing ? 'pause' : 'play');
    r('play').title = t(focusing ? 'act.break' : S.active ? 'act.resume' : 'act.start');
  });
  const step = s.skipSec % 60 === 0 ? s.skipSec / 60 : s.skipSec;
  set(root, 'skip', `${step}|${s.language}`, () => {
    r('back').innerHTML = ICONS.skip(-1, step);
    r('fwd').innerHTML = ICONS.skip(1, step);
    r('back').title = t('act.rewind', { d: FT.fmtStep(s.skipSec) });
    r('fwd').title = t('act.forward', { d: FT.fmtStep(s.skipSec) });
  });
  r('back').disabled = r('fwd').disabled = !S.active;

  set(root, 'task', `${v.task}|${store.color(v.task)}`, () => {
    const tk = r('task');
    tk.querySelector('.dot').style.background = store.color(v.task);
    tk.querySelector('span').textContent = v.task;
    tk.title = t('w.pickTask');
  });

  const cal = store.cal;
  const today = FT.sum(store.segs(now), cal.dayStart(now), now + 1);
  const goal = s.dailyGoalHours * FT.HOUR;
  const g = root.querySelector('.tc-goal');
  g.firstChild.style.width = `${Math.min(100, (today / goal) * 100).toFixed(1)}%`;
  g.classList.toggle('met', today >= goal);
  g.title = t('w.today', { d: FT.fmtDur(today), g: FT.fmtDur(goal) });
}

/* ---------- task picker ---------- */

export function pickTask(onPick) {
  const S = store.S;
  const cur = FT.timerView(S, Date.now()).task;
  const list = S.tasks.filter((x) => !x.archived).sort((a, b) => (b.used || 0) - (a.used || 0));
  const body = document.createElement('div');
  body.className = 'task-pick';
  body.innerHTML = `<form class="tp-new"><input class="input" maxlength="60" placeholder="${esc(t('w.newTask'))}" spellcheck="false">
      <button class="btn primary">${ic('plus')}<span>${esc(t('common.add'))}</span></button></form>
    <div class="tp-list">${list.map((x, i) => `<button class="chip lg${x.name === cur ? ' on' : ''}" data-name="${esc(x.name)}" style="--d:${i * 20}ms">
      <i class="dot" style="background:var(--s${x.color % 8})"></i><span>${esc(x.name)}</span></button>`).join('')}</div>`;
  const m = modal({ title: t('w.pickTask'), icon: 'tag', body });
  const choose = (name) => {
    if (!name) return;
    if (onPick) onPick(name);
    else api.act('setTask', { task: name }).then(() => toast(t('timer.taskSet', { name }), 'tag'));
    m.close();
  };
  body.querySelectorAll('[data-name]').forEach((b) => b.addEventListener('click', () => choose(b.dataset.name)));
  body.querySelector('form').addEventListener('submit', (e) => {
    e.preventDefault();
    choose(body.querySelector('input').value.trim());
  });
}

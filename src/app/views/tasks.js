// Tasks: names you choose; each has a colour used in every chart.
import { t, ic, esc, FT, store, prompt, toast, emptyState } from '../core.js';
import { sparkline } from '../charts.js';

let el = null;
let showArchived = false;

function render() {
  if (!el) return;
  const S = store.S;
  const now = Date.now();
  const cal = store.cal;
  const segs = store.segs(now);
  const today = cal.dayStart(now);
  const week = cal.weekStart(now);
  const totals = new Map();
  for (const g of segs) if (g.t === 'focus') totals.set(g.task, (totals.get(g.task) || 0) + (g.e - g.s));
  const list = S.tasks.filter((x) => showArchived || !x.archived).sort((a, b) => (a.archived - b.archived) || (b.used || 0) - (a.used || 0));
  const current = FT.timerView(S, now).task;
  const archivedN = S.tasks.filter((x) => x.archived).length;

  el.innerHTML = `
    <header class="page-head"><div><h1>${esc(t('nav.tasks'))}</h1><p class="muted">${esc(t('tasks.sub'))}</p></div>
      <div class="head-btns">${archivedN ? `<label class="check"><input type="checkbox" id="arch" ${showArchived ? 'checked' : ''}><span>${esc(t('tasks.showArchived', { n: archivedN }))}</span></label>` : ''}</div></header>
    <form class="card add-task" id="addForm"><span class="add-ic">${ic('plus')}</span><input class="input bare" id="newTask" maxlength="60" placeholder="${esc(t('tasks.addPh'))}" spellcheck="false">
      <button class="btn primary">${esc(t('common.add'))}</button></form>
    ${list.length ? `<div class="task-grid">${list.map((x, i) => {
      const days = [];
      for (let d = 13; d >= 0; d--) {
        const a = cal.addDays(today, -d);
        let ms = 0;
        for (const g of segs) if (g.t === 'focus' && g.task === x.name && g.e > a && g.s < cal.addDays(a, 1)) ms += FT.overlap(g, a, cal.addDays(a, 1));
        days.push(ms);
      }
      const color = `var(--s${x.color % 8})`;
      const tToday = days[13];
      let tWeek = 0;
      for (const g of segs) if (g.t === 'focus' && g.task === x.name && g.e > week) tWeek += FT.overlap(g, week, now + 1);
      return `<div class="card task-card${x.archived ? ' archived' : ''}${x.name === current ? ' current' : ''}" data-name="${esc(x.name)}" style="--tc:${color};--d:${i * 25}ms">
        <div class="tk-head"><button class="tk-color" data-a="color" style="background:${color}" title="${esc(t('common.color'))}"></button>
          <b class="tk-name" title="${esc(x.name)}">${esc(x.name)}</b>
          ${x.name === current ? `<span class="badge live">${esc(t('tasks.current'))}</span>` : ''}
          <span class="grow"></span>
          <button class="icon-btn sm" data-a="start" title="${esc(t('tasks.startWith'))}">${ic('play')}</button>
          <button class="icon-btn sm" data-a="rename" title="${esc(t('common.rename'))}">${ic('edit')}</button>
          <button class="icon-btn sm" data-a="archive" title="${esc(t(x.archived ? 'tasks.unarchive' : 'tasks.archive'))}">${ic(x.archived ? 'refresh' : 'folder')}</button></div>
        <div class="tk-stats"><div><small>${esc(t('period.day'))}</small><b>${esc(FT.fmtDur(tToday))}</b></div>
          <div><small>${esc(t('period.week'))}</small><b>${esc(FT.fmtDur(tWeek))}</b></div>
          <div><small>${esc(t('tasks.total'))}</small><b>${esc(FT.fmtDur(totals.get(x.name) || 0))}</b></div></div>
        <div class="tk-spark" title="${esc(t('tasks.last14'))}">${sparkline(days, 260, 38, color)}</div>
        <div class="tk-colors" hidden>${Array.from({ length: 8 }, (_, k) => `<button class="cdot${x.color % 8 === k ? ' on' : ''}" data-color="${k}" style="background:var(--s${k})"></button>`).join('')}</div>
      </div>`;
    }).join('')}</div>` : emptyState('tasks', t('tasks.emptyTitle'), t('tasks.emptyText'))}`;

  const arch = el.querySelector('#arch');
  if (arch) arch.addEventListener('change', () => { showArchived = arch.checked; render(); });
  el.querySelector('#addForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const v = el.querySelector('#newTask').value.trim();
    if (!v) return;
    await api.addTask(v);
    toast(t('tasks.added', { name: v }), 'tag');
  });
  el.querySelectorAll('.task-card').forEach((c) => c.addEventListener('click', async (e) => {
    const name = c.dataset.name;
    const task = store.S.tasks.find((x) => x.name === name);
    const b = e.target.closest('[data-a], [data-color]');
    if (!b || !task) return;
    if (b.dataset.color) { api.updateTask(name, { color: Number(b.dataset.color) }); return; }
    const a = b.dataset.a;
    if (a === 'color') c.querySelector('.tk-colors').hidden = !c.querySelector('.tk-colors').hidden;
    else if (a === 'rename') {
      const v = await prompt(t('common.rename'), name, { icon: 'tag' });
      if (v && v !== name) api.updateTask(name, { name: v });
    } else if (a === 'archive') api.updateTask(name, { archived: !task.archived });
    else if (a === 'start') {
      await api.act('setTask', { task: name });
      if (!store.S.active || !store.S.active.cur || store.S.active.cur.t !== 'focus') await api.act('start');
      toast(t('timer.taskSet', { name }), 'play');
    }
  }));
}

export default {
  enter(root) { el = root; render(); },
  render,
  leave() { el = null; },
};

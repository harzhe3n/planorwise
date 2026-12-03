// Home: live timer, today/week/month with names and "better or slower",
// today by task, this week, and quick links to plans, cards and documents.
import { t, ic, esc, FT, store, router, ring, deltaBadge, prompt, tipHtml } from '../core.js';
import { timerCardHtml, bindTimerCard, updateTimerCard } from './timerui.js';
import { stackedBars, donut } from '../charts.js';
import { planStats } from './planner.js';
import { subjectStats } from './study.js';

let el = null;
let lastRender = 0;

function greeting(h) {
  if (h < 5) return t('home.night');
  if (h < 12) return t('home.morning');
  if (h < 17) return t('home.afternoon');
  if (h < 22) return t('home.evening');
  return t('home.night');
}

// Days in a row (up to today) that reached the daily goal.
export function streak(segs, cal, goal, now) {
  let n = 0;
  let d = cal.dayStart(now);
  if (FT.sum(segs, d, now) < goal) d = cal.addDays(d, -1); // today may still be in progress
  for (let i = 0; i < 3650; i++) {
    if (FT.sum(segs, d, cal.addDays(d, 1)) >= goal) { n++; d = cal.addDays(d, -1); } else break;
  }
  return n;
}

function periodTile(kind, segs, now) {
  const cal = store.cal;
  const S = store.S;
  const start = cal.start(kind, now);
  const total = FT.sum(segs, start, now + 1);
  const prevStart = cal.shift(kind, start, -1);
  const prev = FT.sum(segs, prevStart, prevStart + (now - start));
  const name = store.label(kind, start) || cal.autoName(kind, start);
  const days = kind === 'day' ? 1 : Math.max(1, Math.round((cal.shift(kind, start, 1) - start) / FT.DAY));
  const goal = S.settings.dailyGoalHours * FT.HOUR * days;
  return `<div class="card tile" style="--d:${kind === 'day' ? 0 : kind === 'week' ? 60 : 120}ms">
    <div class="tile-head"><span class="eyebrow">${esc(t(`period.${kind}`))}</span>
      <button class="icon-btn sm" data-rename="${kind}" data-start="${start}" title="${esc(t('period.rename'))}">${ic('edit')}</button></div>
    <div class="tile-name" title="${esc(name)}">${esc(name)}</div>
    <div class="tile-main"><b>${esc(FT.fmtDur(total))}</b>${ring(total / goal, 46, 6)}</div>
    <div class="tile-foot">${deltaBadge(total, prev)}<span class="muted">${esc(t(`period.vs.${kind}`))} · ${esc(FT.fmtDur(prev))}</span></div>
  </div>`;
}

function render() {
  if (!el) return;
  lastRender = Date.now();
  const S = store.S;
  const now = Date.now();
  const cal = store.cal;
  const segs = store.segs(now);
  const s = S.settings;
  const goal = s.dailyGoalHours * FT.HOUR;
  const dayStart = cal.dayStart(now);
  const today = FT.sum(segs, dayStart, now + 1);
  const st = streak(segs, cal, goal, now);

  // today by task
  const tasks = [...FT.byTask(segs, dayStart, now + 1)].sort((a, b) => b[1] - a[1]);
  const parts = tasks.map(([name, ms]) => ({ name, ms, color: store.color(name) }));
  const center = `<b>${esc(FT.fmtDur(today))}</b><small>${esc(t('home.ofGoal', { g: FT.fmtDur(goal) }))}</small>`;

  // this week (stacked by task)
  const ws = cal.weekStart(now);
  const buckets = [];
  for (let i = 0; i < 7; i++) {
    const a = cal.addDays(ws, i);
    const b = cal.addDays(ws, i + 1);
    const m = [...FT.byTask(segs, a, b)].sort((x, y) => y[1] - x[1]);
    const total = m.reduce((acc, x) => acc + x[1], 0);
    buckets.push({
      label: I18N.weekdayShort(new Date(a).getDay()),
      now: now >= a && now < b,
      parts: m.map(([name, ms]) => ({ name, ms, color: store.color(name) })),
      tip: tipHtml(I18N.fmtDate(a, 'long'), [FT.fmtDur(total), ...m.slice(0, 5).map(([n, ms]) => `${n}: ${FT.fmtDur(ms)}`)]),
    });
  }

  // side panels
  const plans = S.plans.slice().sort((a, b) => (b.updated || b.created || 0) - (a.updated || a.created || 0)).slice(0, 4);
  const due = S.cards.filter((c) => (c.due || 0) <= now).length;
  const docs = S.docs.slice().sort((a, b) => (b.opened || b.added || 0) - (a.opened || a.added || 0)).slice(0, 3);
  const a = S.active;

  el.innerHTML = `
    <header class="page-head">
      <div><h1>${esc(greeting(new Date().getHours()))}</h1><p class="muted">${esc(I18N.fmtDate(now, 'long'))}</p></div>
      <div class="head-chips">
        <span class="chip static streak" title="${esc(t('home.streakTip'))}">${ic('fire')}<b>${st}</b><span>${esc(t('home.streak', { n: st }))}</span></span>
      </div>
    </header>

    <div class="home-grid">
      <div class="home-timer">${timerCardHtml(true)}
        <div class="under-card">
          ${a ? `<span class="muted">${ic('clock')}${esc(t('home.started', { t: FT.fmtTime(a.start, s.clock24) }))}</span>
            <span class="muted">${esc(a.name)}</span>` : `<span class="muted">${ic('info')}${esc(t('home.idleHint'))}</span>`}
          <button class="btn ghost sm" data-go="timer">${ic('sliders')}<span>${esc(t('home.setup'))}</span></button>
        </div>
      </div>
      <div class="card today-card">
        <div class="card-head"><h2>${esc(t('home.todayByTask'))}</h2></div>
        <div class="today-body">${donut(parts, 150, 16, center)}
          <div class="legend-list">${parts.length ? parts.slice(0, 6).map((p) => `<div class="lg-row"><i class="dot" style="background:${p.color}"></i><span>${esc(p.name)}</span><b>${esc(FT.fmtDur(p.ms))}</b></div>`).join('')
            : `<p class="muted small">${esc(t('home.noFocusToday'))}</p>`}</div></div>
      </div>
    </div>

    <div class="tiles">${['day', 'week', 'month'].map((k) => periodTile(k, segs, now)).join('')}</div>

    <div class="home-grid2">
      <div class="card">
        <div class="card-head"><h2>${esc(t('home.thisWeek'))}</h2><button class="btn ghost sm" data-go="stats">${ic('chart')}<span>${esc(t('home.allStats'))}</span></button></div>
        ${stackedBars(buckets, { height: 170, goal, goalLabel: t('stats.goalLine', { d: FT.fmtDur(goal) }) })}
      </div>
      <div class="stack-col">
        <div class="card mini-card" data-go="planner">
          <div class="card-head"><h2>${ic('grid')}${esc(t('nav.planner'))}</h2>${ic('chevR', 'flip-rtl')}</div>
          ${plans.length ? plans.map((p) => {
            const ps = planStats(p);
            return `<div class="mini-row"><span>${esc(p.name)}</span><div class="mini-bar"><i style="width:${(ps.pct * 100).toFixed(1)}%;background:var(--s${(p.color || 0) % 8})"></i></div><b>${FT.pct(ps.pct)}</b></div>`;
          }).join('') : `<p class="muted small">${esc(t('home.noPlans'))}</p>`}
        </div>
        <div class="card mini-card" data-go="cards">
          <div class="card-head"><h2>${ic('cards')}${esc(t('nav.cards'))}</h2>${ic('chevR', 'flip-rtl')}</div>
          <div class="due-line"><b>${due}</b><span class="muted">${esc(t('home.cardsDue'))}</span></div>
        </div>
        <div class="card mini-card" data-go="study">
          <div class="card-head"><h2>${ic('book')}${esc(t('home.continue'))}</h2>${ic('chevR', 'flip-rtl')}</div>
          ${store.S.subjects.map((sb) => {
            const ss = subjectStats(sb.id);
            return `<div class="mini-row"><span>${esc(sb.name)} <small class="muted">${ss.done}/${ss.total}</small></span><div class="mini-bar"><i style="width:${(ss.pct * 100).toFixed(1)}%;background:var(--s${(sb.color || 0) % 8})"></i></div><b>${FT.pct(ss.pct)}</b></div>`;
          }).join('')}
          ${docs.length ? docs.map((d) => `<button class="doc-line" data-doc="${esc(d.id)}">${ic(d.type === 'word' ? 'word' : d.type === 'ppt' ? 'ppt' : d.type === 'pdf' ? 'pdf' : 'text')}<span>${esc(d.name)}</span>
            <small class="muted">${d.pages ? esc(t('study.pageOf', { n: d.page || 1, m: d.pages })) : ''}</small></button>`).join('') : `<p class="muted small">${esc(t('home.noDocs'))}</p>`}
        </div>
      </div>
    </div>`;

  const card = el.querySelector('.tcard');
  bindTimerCard(card);
  updateTimerCard(card, now);

  el.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', (e) => {
    if (e.target.closest('[data-doc]')) return;
    router.go(b.dataset.go);
  }));
  el.querySelectorAll('[data-doc]').forEach((b) => b.addEventListener('click', () => router.go('study', b.dataset.doc)));
  el.querySelectorAll('[data-rename]').forEach((b) => b.addEventListener('click', async () => {
    const kind = b.dataset.rename;
    const start = Number(b.dataset.start);
    const k = store.cal.key(kind, start);
    const v = await prompt(t('period.renameTitle'), S.labels[k] || '', { placeholder: store.cal.autoName(kind, start), icon: 'edit' });
    if (v !== null) api.setLabel(k, v);
  }));
}

export default {
  enter(root) { el = root; render(); },
  render,
  tick(now) {
    if (!el) return;
    // refresh totals and charts every 30 s while the timer runs
    if (store.S.active && store.S.active.cur && now - lastRender > 30000 && !document.querySelector('.modal-wrap')) { render(); return; }
    const card = el.querySelector('.tcard');
    if (card) updateTimerCard(card, now);
  },
  leave() { el = null; },
};

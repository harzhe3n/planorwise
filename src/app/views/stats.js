// Statistics, organised top-down: period picker → key numbers → focus over
// the period (stacked by task) → by task / time of day → consistency
// heatmap → named history and sessions.
import { t, ic, esc, FT, store, prompt, confirmBox, toast, deltaBadge, tipHtml, emptyState } from '../core.js';
import { stackedBars, hBars, heatmap, hourBars } from '../charts.js';

let el = null;
let kind = 'week';
let anchor = null; // a timestamp inside the shown period
let histKind = 'day';
let histLimit = 30;

const KINDS = ['day', 'week', 'month', 'year'];

function bucketsFor(segs, start, end, s) {
  const cal = store.cal;
  const out = [];
  const now = Date.now();
  const mk = (a, b, label, sub, tipTitle) => {
    const m = [...FT.byTask(segs, a, b)].sort((x, y) => y[1] - x[1]);
    const total = m.reduce((acc, x) => acc + x[1], 0);
    out.push({
      label, sub, now: now >= a && now < b,
      parts: m.map(([name, ms]) => ({ name, ms, color: store.color(name) })),
      tip: tipHtml(tipTitle, [FT.fmtDur(total), ...m.slice(0, 6).map(([n, ms]) => `${n}: ${FT.fmtDur(ms)}`)]),
      attrs: `data-day="${a}"`,
    });
  };
  if (kind === 'day') {
    for (let h = 0; h < 24; h++) {
      const a = start + h * FT.HOUR;
      const hr = new Date(a).getHours();
      mk(a, a + FT.HOUR, h % 3 === 0 ? (s.clock24 ? FT.pad(hr) : `${hr % 12 || 12}${hr < 12 ? 'a' : 'p'}`) : '', '', FT.fmtTime(a, s.clock24));
    }
  } else if (kind === 'year') {
    for (let m = 0; m < 12; m++) {
      const a = cal.shift('month', start, m);
      mk(a, cal.shift('month', start, m + 1), I18N.monthShort(new Date(a).getMonth()), '', I18N.fmtDate(a, 'monthYear'));
    }
  } else {
    for (let a = start; a < end; a = cal.addDays(a, 1)) {
      const d = new Date(a);
      const lbl = kind === 'week' ? I18N.weekdayShort(d.getDay()) : String(d.getDate());
      mk(a, cal.addDays(a, 1), lbl, kind === 'week' ? String(d.getDate()) : '', I18N.fmtDate(a, 'long'));
    }
  }
  return out;
}

function render() {
  if (!el) return;
  const S = store.S;
  const s = S.settings;
  const cal = store.cal;
  const now = Date.now();
  if (anchor == null) anchor = now;
  const segs = store.segs(now);
  const start = cal.start(kind, anchor);
  const end = cal.shift(kind, start, 1);
  const isCurrent = now >= start && now < end;
  const until = isCurrent ? now : end;
  const prevStart = cal.shift(kind, start, -1);
  const total = FT.sum(segs, start, end);
  const prevTotal = isCurrent ? FT.sum(segs, prevStart, prevStart + (now - start)) : FT.sum(segs, prevStart, start);
  const breaks = FT.sum(segs, start, end, 'break');
  const goal = s.dailyGoalHours * FT.HOUR;

  // days in the period (for averages and goal days)
  const days = [];
  if (kind !== 'day') for (let a = start; a < Math.min(end, cal.addDays(cal.dayStart(until), 1)); a = cal.addDays(a, 1)) days.push(a);
  else days.push(start);
  const dayTotals = days.map((a) => FT.sum(segs, a, cal.addDays(a, 1)));
  const avg = dayTotals.length ? total / dayTotals.length : 0;
  const goalDays = dayTotals.filter((x) => x >= goal).length;
  let best = -1;
  dayTotals.forEach((x, i) => { if (best < 0 || x > dayTotals[best]) best = i; });

  const sessions = S.sessions.filter((x) => x.end > start && x.start < end);
  if (S.active && S.active.start < end && (isCurrent || S.active.start >= start)) sessions.push({ ...S.active, live: true, end: now, segments: FT.activeSegments(S.active, now) });
  const byTask = [...FT.byTask(segs, start, end)].sort((a, b) => b[1] - a[1]);
  const hours = new Array(24).fill(0);
  for (const g of segs) {
    if (g.t !== 'focus' || g.e <= start || g.s >= end) continue;
    let a = Math.max(g.s, start);
    const b = Math.min(g.e, end);
    while (a < b) {
      const d = new Date(a);
      const next = new Date(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours() + 1).getTime();
      const e = Math.min(b, next);
      hours[d.getHours()] += e - a;
      a = e;
    }
  }

  const name = store.label(kind, start) || cal.autoName(kind, start);
  const buckets = bucketsFor(segs, start, end, s);
  const perBucketGoal = kind === 'week' || kind === 'month' ? goal : 0;

  // heatmap: last 26 weeks
  const hmEnd = cal.addDays(cal.dayStart(now), 1);
  const hmStart = cal.addDays(cal.weekStart(now), -7 * 25);
  const hm = [];
  for (let a = hmStart; a < hmEnd; a = cal.addDays(a, 1)) hm.push({ start: a, ms: FT.sum(segs, a, cal.addDays(a, 1)) });

  el.innerHTML = `
    <header class="page-head"><div><h1>${esc(t('nav.stats'))}</h1><p class="muted">${esc(t('stats.sub'))}</p></div>
      <div class="head-btns"><button class="btn ghost" id="csv">${ic('download')}<span>${esc(t('data.exportCsv'))}</span></button></div></header>

    <div class="period-bar card">
      <div class="seg">${KINDS.map((k) => `<button class="seg-b${k === kind ? ' on' : ''}" data-kind="${k}">${esc(t(`stats.k.${k}`))}</button>`).join('')}</div>
      <div class="period-nav">
        <button class="icon-btn" id="prev" title="${esc(t('stats.prev'))}">${ic('chevL', 'flip-rtl')}</button>
        <button class="period-name" id="rename" title="${esc(t('period.rename'))}"><b>${esc(name)}</b>${store.label(kind, start) ? `<small class="muted">${esc(cal.autoName(kind, start))}</small>` : ''}${ic('edit', 'edit-hint')}</button>
        <button class="icon-btn" id="next" ${isCurrent ? 'disabled' : ''} title="${esc(t('stats.next'))}">${ic('chevR', 'flip-rtl')}</button>
        ${isCurrent ? '' : `<button class="btn ghost sm" id="nowBtn">${esc(t('stats.current'))}</button>`}
      </div>
    </div>

    <section class="kpis">
      <div class="card kpi" style="--d:0ms"><span class="eyebrow">${ic('clock')}${esc(t('stats.total'))}</span><b>${esc(FT.fmtDur(total))}</b>
        <div class="kpi-foot">${deltaBadge(total, prevTotal)}<span class="muted small">${esc(t(isCurrent ? `period.vs.${kind}` : 'stats.vsPrev'))}</span></div></div>
      <div class="card kpi" style="--d:40ms"><span class="eyebrow">${ic('chart')}${esc(t('stats.avg'))}</span><b>${esc(FT.fmtDur(avg))}</b>
        <div class="kpi-foot"><span class="muted small">${esc(t('stats.perDay'))}</span></div></div>
      <div class="card kpi" style="--d:80ms"><span class="eyebrow">${ic('target')}${esc(t('stats.goalDays'))}</span><b>${goalDays}<small> / ${days.length}</small></b>
        <div class="kpi-foot"><span class="muted small">${esc(t('stats.goalOf', { d: FT.fmtDur(goal) }))}</span></div></div>
      <div class="card kpi" style="--d:120ms"><span class="eyebrow">${ic('trophy')}${esc(t('stats.best'))}</span><b>${best >= 0 ? esc(FT.fmtDur(dayTotals[best])) : '—'}</b>
        <div class="kpi-foot"><span class="muted small">${best >= 0 && dayTotals[best] ? esc(I18N.fmtDate(days[best], 'dayMonth')) : ''}</span></div></div>
      <div class="card kpi" style="--d:160ms"><span class="eyebrow">${ic('layers')}${esc(t('stats.sessions'))}</span><b>${sessions.length}</b>
        <div class="kpi-foot"><span class="muted small">${esc(t('stats.breaks', { d: FT.fmtDur(breaks) }))}</span></div></div>
    </section>

    <section class="card">
      <div class="card-head"><h2>${esc(t('stats.focusOver'))}</h2><span class="muted small">${esc(t('stats.byTaskNote'))}</span></div>
      ${total ? stackedBars(buckets, { height: 240, goal: perBucketGoal, goalLabel: t('stats.goalLine', { d: FT.fmtDur(goal) }) }) : emptyState('chart', t('stats.noData'), t('stats.noDataText'))}
      ${byTask.length ? `<div class="legend">${byTask.slice(0, 10).map(([n]) => `<span><i class="dot" style="background:${store.color(n)}"></i>${esc(n)}</span>`).join('')}</div>` : ''}
    </section>

    <div class="grid2">
      <section class="card"><div class="card-head"><h2>${esc(t('stats.byTask'))}</h2></div>
        ${byTask.length ? hBars(byTask.slice(0, 10).map(([n, ms]) => ({ name: n, ms, color: store.color(n) })), total) : `<p class="muted small">${esc(t('stats.noData'))}</p>`}</section>
      <section class="card"><div class="card-head"><h2>${esc(t('stats.whenFocus'))}</h2></div>
        ${hourBars(hours, s.clock24)}
        <p class="muted small">${total ? esc(t('stats.peak', { h: FT.fmtTime(new Date(2020, 0, 1, hours.indexOf(Math.max(...hours)), 0).getTime(), s.clock24) })) : ''}</p></section>
    </div>

    <section class="card">
      <div class="card-head"><h2>${esc(t('stats.consistency'))}</h2><span class="muted small">${esc(t('stats.last26'))}</span></div>
      ${heatmap(hm, goal, cal.WS)}
    </section>

    <div class="grid2">
      <section class="card">
        <div class="card-head"><h2>${esc(t('stats.history'))}</h2>
          <div class="seg small">${['day', 'week', 'month'].map((k) => `<button class="seg-b${k === histKind ? ' on' : ''}" data-hist="${k}">${esc(t(`stats.k.${k}`))}</button>`).join('')}</div></div>
        <div class="hist">${historyRows(segs, now)}</div>
      </section>
      <section class="card">
        <div class="card-head"><h2>${esc(t('stats.sessionsIn'))}</h2></div>
        <div class="sess-list">${sessions.length ? sessions.slice().sort((a, b) => b.start - a.start).map((x) => sessionRow(x, s)).join('')
          : `<p class="muted small">${esc(t('stats.noSessions'))}</p>`}</div>
      </section>
    </div>`;

  bind(start);
}

// "Thu, 3 Dec" (with the year only when it is not this year)
function shortDay(ts) {
  const d = new Date(ts);
  const year = d.getFullYear() !== new Date().getFullYear() ? ` ${d.getFullYear()}` : '';
  const sep = I18N.getLang() === 'ckb' ? '، ' : ', ';
  return `${I18N.weekdayShort(d.getDay())}${sep}${I18N.fmtDate(ts, 'dayMonth')}${year}`;
}

function historyRows(segs, now) {
  const cal = store.cal;
  let a = cal.start(histKind, now);
  const rows = [];
  const firstSeg = segs.reduce((m, g) => Math.min(m, g.s), now);
  for (let i = 0; i < histLimit; i++) {
    const b = cal.shift(histKind, a, 1);
    if (b < firstSeg && i > 0) break;
    const total = FT.sum(segs, a, b);
    const prevA = cal.shift(histKind, a, -1);
    const prev = FT.sum(segs, prevA, a);
    const label = store.label(histKind, a);
    const auto = histKind === 'day' ? shortDay(a) : cal.autoName(histKind, a);
    rows.push(`<div class="h-row" style="--d:${Math.min(i, 20) * 20}ms">
      <button class="h-name" data-hkey="${a}" title="${esc(cal.autoName(histKind, a))}"><b>${esc(label || auto)}</b>${label ? `<small class="muted">${esc(auto)}</small>` : ''}</button>
      <span class="h-bar"><i style="width:${Math.min(100, (total / Math.max(1, store.S.settings.dailyGoalHours * FT.HOUR * (histKind === 'day' ? 1 : histKind === 'week' ? 7 : 30))) * 100).toFixed(1)}%"></i></span>
      <b class="h-val">${esc(FT.fmtDur(total))}</b>${i === 0 ? '<span></span>' : deltaBadge(total, prev)}</div>`);
    a = prevA;
  }
  return rows.join('') + (rows.length >= histLimit ? `<button class="btn ghost sm wide" id="more">${esc(t('stats.showMore'))}</button>` : '');
}

function sessionRow(x, s) {
  const focus = x.segments.filter((g) => g.t === 'focus').reduce((a, g) => a + g.e - g.s, 0);
  const tasks = [...new Set(x.segments.filter((g) => g.t === 'focus').map((g) => g.task))];
  return `<div class="s-row" data-sid="${esc(x.id)}">
    <div class="s-main"><b>${esc(x.name)}</b>${x.live ? `<span class="badge live">${esc(t('stats.live'))}</span>` : ''}
      <small class="muted">${esc(I18N.fmtDate(x.start, 'dayMonth'))} · ${esc(FT.fmtTime(x.start, s.clock24))} – ${esc(FT.fmtTime(x.end, s.clock24))}</small>
      <span class="s-tasks">${tasks.slice(0, 5).map((n) => `<span><i class="dot" style="background:${store.color(n)}"></i>${esc(n)}</span>`).join('')}</span></div>
    <b class="s-val">${esc(FT.fmtDur(focus))}</b>
    ${x.live ? '' : `<span class="s-acts"><button class="icon-btn sm" data-sa="rename" title="${esc(t('common.rename'))}">${ic('edit')}</button>
      <button class="icon-btn sm danger" data-sa="del" title="${esc(t('common.delete'))}">${ic('trash')}</button></span>`}</div>`;
}

function bind(start) {
  const q = (s) => el.querySelector(s);
  el.querySelectorAll('[data-kind]').forEach((b) => b.addEventListener('click', () => { kind = b.dataset.kind; render(); }));
  q('#prev').addEventListener('click', () => { anchor = store.cal.shift(kind, start, -1); render(); });
  q('#next').addEventListener('click', () => { anchor = store.cal.shift(kind, start, 1); render(); });
  const nb = q('#nowBtn');
  if (nb) nb.addEventListener('click', () => { anchor = Date.now(); render(); });
  q('#rename').addEventListener('click', () => rename(kind, start));
  q('#csv').addEventListener('click', () => api.exportCSV());
  el.querySelectorAll('[data-hist]').forEach((b) => b.addEventListener('click', () => { histKind = b.dataset.hist; histLimit = 30; render(); }));
  el.querySelectorAll('[data-hkey]').forEach((b) => b.addEventListener('click', () => rename(histKind, Number(b.dataset.hkey))));
  const more = q('#more');
  if (more) more.addEventListener('click', () => { histLimit += 30; render(); });
  // click a column to drill down into that day
  el.querySelectorAll('.bars .col[data-day]').forEach((c) => c.addEventListener('click', () => {
    if (kind === 'week' || kind === 'month') { kind = 'day'; anchor = Number(c.dataset.day); render(); }
    else if (kind === 'year') { kind = 'month'; anchor = Number(c.dataset.day); render(); }
  }));
  el.querySelectorAll('.hm[data-day]').forEach((c) => c.addEventListener('click', () => { kind = 'day'; anchor = Number(c.dataset.day); render(); el.parentElement.scrollTo({ top: 0, behavior: 'smooth' }); }));
  el.querySelectorAll('[data-sa]').forEach((b) => b.addEventListener('click', async () => {
    const id = b.closest('[data-sid]').dataset.sid;
    const sx = store.S.sessions.find((x) => x.id === id);
    if (!sx) return;
    if (b.dataset.sa === 'rename') {
      const v = await prompt(t('common.rename'), sx.name);
      if (v) api.renameSession(id, v);
    } else if (await confirmBox(t('stats.deleteSession', { name: sx.name }))) {
      await api.deleteSession(id);
      toast(t('stats.sessionDeleted'), 'trash');
    }
  }));
}

async function rename(k, start) {
  const key = store.cal.key(k, start);
  const v = await prompt(t('period.renameTitle'), store.S.labels[key] || '', { placeholder: store.cal.autoName(k, start), icon: 'edit' });
  if (v !== null) api.setLabel(key, v);
}

export default {
  enter(root) { el = root; render(); },
  render,
  leave() { el = null; },
};

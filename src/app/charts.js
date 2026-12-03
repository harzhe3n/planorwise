// Chart builders (HTML/SVG strings). Colours come from CSS variables
// --s0..--s7 (task series) so they follow light / dark appearance.
import { esc, t, FT } from './core.js';

const STEPS = [5, 10, 15, 30, 60, 120, 180, 240, 360, 480, 720, 1440, 2880, 6000, 12000, 30000, 60000].map((m) => m * FT.MIN);

// Pick a round gridline step so the axis has 3-5 lines.
export function niceScale(max, lines = 4) {
  const m = Math.max(max, FT.MIN * 10);
  const step = STEPS.find((s) => m / s <= lines) || STEPS[STEPS.length - 1];
  return { step, top: Math.ceil(m / step) * step };
}

/**
 * Stacked columns.
 * buckets: [{ label, sub, parts: [{ name, ms, color }], tip, now }]
 * opts: { height, goal (ms per bucket), goalLabel, onTop }
 */
export function stackedBars(buckets, opts = {}) {
  const height = opts.height || 220;
  const totals = buckets.map((b) => b.parts.reduce((a, p) => a + p.ms, 0));
  const max = Math.max(...totals, opts.goal || 0, 1);
  const { step, top } = niceScale(max);
  let grid = '';
  for (let v = step; v <= top + 1; v += step) {
    grid += `<div class="gl" style="bottom:${((v / top) * 100).toFixed(2)}%"><span>${esc(FT.fmtAxis(v))}</span></div>`;
  }
  const goal = opts.goal ? `<div class="goal-line" style="bottom:${((opts.goal / top) * 100).toFixed(2)}%"><span>${esc(opts.goalLabel || '')}</span></div>` : '';
  const cols = buckets.map((b, i) => {
    const total = totals[i];
    const h = (total / top) * 100;
    const segs = b.parts.filter((p) => p.ms > 0)
      .map((p) => `<i style="flex-grow:${p.ms};background:${p.color}"></i>`).join('');
    const met = opts.goal && total >= opts.goal ? ' met' : '';
    return `<div class="col${b.now ? ' now' : ''}${met}" data-tip="${b.tip || ''}" ${b.attrs || ''}>
      <div class="stack" style="height:${h.toFixed(2)}%;--d:${i * 18}ms">${segs}</div>
      <span class="lbl">${esc(b.label)}${b.sub ? `<small>${esc(b.sub)}</small>` : ''}</span></div>`;
  }).join('');
  return `<div class="bars${buckets.length > 20 ? ' dense' : ''}" style="--h:${height}px">
    <div class="bars-plot"><div class="bars-grid">${grid}</div>${goal}<div class="bars-cols">${cols}</div></div></div>`;
}

/** Horizontal bars: [{ name, ms, color, sub }] */
export function hBars(items, total) {
  const max = Math.max(...items.map((x) => x.ms), 1);
  const sumAll = total || items.reduce((a, x) => a + x.ms, 0) || 1;
  return `<div class="hbars">${items.map((x, i) => `
    <div class="hb" style="--d:${i * 40}ms">
      <div class="hb-top"><span class="hb-name"><i class="dot" style="background:${x.color}"></i>${esc(x.name)}</span>
        <span class="hb-val">${esc(FT.fmtDur(x.ms))}<small>${Math.round((x.ms / sumAll) * 100)}%</small></span></div>
      <div class="hb-track"><i style="width:${((x.ms / max) * 100).toFixed(1)}%;background:${x.color}"></i></div>
      ${x.sub ? `<div class="hb-sub">${esc(x.sub)}</div>` : ''}
    </div>`).join('')}</div>`;
}

/** Donut with 2px gaps: parts [{ name, ms, color }] */
export function donut(parts, size = 150, stroke = 18, center = '') {
  const total = parts.reduce((a, p) => a + p.ms, 0);
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  let off = 0;
  const gap = parts.filter((p) => p.ms > 0).length > 1 ? 2 : 0;
  const arcs = total ? parts.filter((p) => p.ms > 0).map((p) => {
    const len = (p.ms / total) * c;
    const s = `<circle class="donut-seg" cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${p.color}" stroke-width="${stroke}"
      stroke-dasharray="${Math.max(0.5, len - gap).toFixed(2)} ${c.toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}"
      transform="rotate(-90 ${size / 2} ${size / 2})" data-tip="${esc(`<b>${esc(p.name)}</b><div>${esc(FT.fmtDur(p.ms))} · ${Math.round((p.ms / total) * 100)}%</div>`)}"/>`;
    off += len;
    return s;
  }).join('') : '';
  return `<div class="donut" style="width:${size}px;height:${size}px">
    <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
      <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--track)" stroke-width="${stroke}"/>${arcs}</svg>
    <div class="donut-c">${center}</div></div>`;
}

/** Calendar heatmap. days: [{ start, ms }] oldest → newest; weeks are columns. */
export function heatmap(days, goal, weekStartsOn) {
  if (!days.length) return '';
  const first = new Date(days[0].start).getDay();
  const lead = (first - weekStartsOn + 7) % 7;
  const levels = (ms) => {
    if (ms <= 0) return 0;
    const r = ms / goal;
    return r < 0.25 ? 1 : r < 0.5 ? 2 : r < 0.75 ? 3 : r < 1 ? 4 : 5;
  };
  let cells = '';
  for (let i = 0; i < lead; i++) cells += '<i class="hm-pad"></i>';
  days.forEach((d, i) => {
    const tip = esc(`<b>${esc(window.I18N.fmtDate(d.start, 'long'))}</b><div>${esc(FT.fmtDur(d.ms))}</div>`);
    cells += `<i class="hm l${levels(d.ms)}" style="--d:${Math.min(i * 3, 600)}ms" data-tip="${tip}" data-day="${d.start}"></i>`;
  });
  const wd = [];
  for (let i = 0; i < 7; i++) wd.push(window.I18N.weekdayShort((weekStartsOn + i) % 7));
  return `<div class="heat"><div class="heat-wd">${wd.map((w, i) => `<span>${i % 2 === 0 ? esc(w) : ''}</span>`).join('')}</div>
    <div class="heat-grid">${cells}</div></div>
    <div class="heat-legend"><span>${esc(t('stats.less'))}</span>${[0, 1, 2, 3, 4, 5].map((l) => `<i class="hm l${l}"></i>`).join('')}<span>${esc(t('stats.more'))}</span></div>`;
}

/** 24 small bars: when in the day you focus. */
export function hourBars(hours, clock24) {
  const max = Math.max(...hours, 1);
  return `<div class="hours">${hours.map((ms, h) => {
    const lbl = clock24 ? String(h).padStart(2, '0') : `${h % 12 || 12}${h < 12 ? 'a' : 'p'}`;
    return `<div class="hr" data-tip="${esc(`<b>${lbl}:00</b><div>${esc(FT.fmtDur(ms))}</div>`)}">
      <i style="height:${((ms / max) * 100).toFixed(1)}%;--d:${h * 15}ms"></i>${h % 3 === 0 ? `<span>${lbl}</span>` : '<span></span>'}</div>`;
  }).join('')}</div>`;
}

export function sparkline(values, w = 120, h = 32, color = 'var(--accent)') {
  if (!values.length) return '';
  const max = Math.max(...values, 1);
  const stepX = values.length > 1 ? w / (values.length - 1) : w;
  const pts = values.map((v, i) => `${(i * stepX).toFixed(1)},${(h - 3 - (v / max) * (h - 6)).toFixed(1)}`);
  return `<svg class="spark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true">
    <polyline points="0,${h} ${pts.join(' ')} ${w},${h}" fill="${color}" opacity=".12" stroke="none"/>
    <polyline points="${pts.join(' ')}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}

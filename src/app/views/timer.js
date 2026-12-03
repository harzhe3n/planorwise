// Timer: big clock + custom setup (stopwatch / countdown / pomodoro), skip
// step, ambient sound, reminders, and details of the running session.
import { t, ic, esc, FT, store } from '../core.js';
import { timerCardHtml, bindTimerCard, updateTimerCard, endSession } from './timerui.js';

let el = null;
let lastRender = 0;

const MODES = [
  ['stopwatch', 'stopwatch'],
  ['countdown', 'hourglass'],
  ['pomodoro', 'tomato'],
];
const TARGETS = [0, 25, 45, 60, 90, 120, 180, 240];
const COUNTDOWNS = [5, 10, 15, 20, 25, 30, 45, 60, 90, 120, 180];
const STEPS = [5, 10, 15, 30, 60, 300, 600, 900, 1800];
const SOUNDS = [['off', 'mute'], ['white', 'wave'], ['pink', 'wave'], ['brown', 'wave'], ['rain', 'rain']];
const EYES = [0, 20, 30, 45, 60];

const upd = (patch) => api.updateSettings(patch);

function minLabel(m) {
  return m ? FT.fmtDur(m * FT.MIN) : t('common.off');
}

function chips(list, cur, attr, label) {
  return list.map((v) => `<button class="chip${v === cur ? ' on' : ''}" data-${attr}="${v}">${esc(label(v))}</button>`).join('');
}

function numField(id, value, min, max, unit, step = 1) {
  return `<label class="num-field"><input class="input num" type="number" id="${id}" value="${value}" min="${min}" max="${max}" step="${step}"><span>${esc(unit)}</span></label>`;
}

function modeSetup(s) {
  const mode = s.timerMode;
  const p = s.pomodoro;
  if (mode === 'stopwatch') {
    return `<div class="setup-row"><div class="setup-label">${ic('target')}<div><b>${esc(t('timer.target'))}</b><small>${esc(t('timer.targetHint'))}</small></div></div>
        <div class="chips">${chips(TARGETS, s.stopwatchTargetMin, 'target', minLabel)}${numField('customTarget', s.stopwatchTargetMin, 0, 1440, t('unit.min'))}</div></div>
      <div class="setup-row"><div class="setup-label">${ic('refresh')}<div><b>${esc(t('timer.restart'))}</b><small>${esc(t('timer.restartHint'))}</small></div></div>
        <div class="chips">${chips([0, 8, 12, 24, 28, 48], s.maxSessionHours, 'max', (h) => (h ? t('common.hoursN', { n: h }) : t('timer.never')))}${numField('customMax', s.maxSessionHours, 0, 500, t('unit.hr'))}</div></div>`;
  }
  if (mode === 'countdown') {
    return `<div class="setup-row"><div class="setup-label">${ic('hourglass')}<div><b>${esc(t('timer.duration'))}</b><small>${esc(t('timer.durationHint'))}</small></div></div>
        <div class="chips">${chips(COUNTDOWNS, s.countdownMin, 'cd', minLabel)}</div></div>
      <div class="setup-row"><div class="setup-label">${ic('edit')}<div><b>${esc(t('common.custom'))}</b><small>${esc(t('timer.customHint'))}</small></div></div>
        <div class="chips">${numField('cdH', Math.floor(s.countdownMin / 60), 0, 23, t('unit.hr'))}${numField('cdM', Math.round(s.countdownMin % 60), 0, 59, t('unit.min'))}</div></div>`;
  }
  const cycle = [];
  for (let i = 0; i < p.longEvery; i++) {
    cycle.push(`<i class="cy focus" style="flex:${p.focusMin}" data-tip="${esc(`<b>${esc(t('status.focus'))}</b><div>${esc(FT.fmtDur(p.focusMin * FT.MIN))}</div>`)}"></i>`);
    const long = i === p.longEvery - 1;
    cycle.push(`<i class="cy ${long ? 'long' : 'short'}" style="flex:${long ? p.longMin : p.shortMin}" data-tip="${esc(`<b>${esc(t(long ? 'w.long' : 'w.short'))}</b><div>${esc(FT.fmtDur((long ? p.longMin : p.shortMin) * FT.MIN))}</div>`)}"></i>`);
  }
  const total = (p.focusMin * p.longEvery + p.shortMin * (p.longEvery - 1) + p.longMin) * FT.MIN;
  return `<div class="pomo-grid">
      <label class="pomo-f"><span>${ic('tomato')}${esc(t('timer.focusLen'))}</span>${numField('pFocus', p.focusMin, 1, 240, t('unit.min'))}</label>
      <label class="pomo-f"><span>${ic('cup')}${esc(t('timer.shortLen'))}</span>${numField('pShort', p.shortMin, 1, 120, t('unit.min'))}</label>
      <label class="pomo-f"><span>${ic('cup')}${esc(t('timer.longLen'))}</span>${numField('pLong', p.longMin, 1, 240, t('unit.min'))}</label>
      <label class="pomo-f"><span>${ic('refresh')}${esc(t('timer.longEvery'))}</span>${numField('pEvery', p.longEvery, 1, 12, t('timer.blocks'))}</label>
    </div>
    <div class="cycle">${cycle.join('')}</div>
    <div class="cycle-foot muted small">${esc(t('timer.cycleTotal', { d: FT.fmtDur(total) }))}</div>
    <label class="toggle-row"><span>${esc(t('timer.autoFocus'))}</span><input type="checkbox" class="switch" id="pAuto" ${p.autoStartFocus ? 'checked' : ''}></label>
    <div class="presets">${[[25, 5, 15, 4], [50, 10, 20, 3], [90, 15, 30, 2]].map(([f, sh, lo, ev]) => `<button class="chip" data-preset="${f},${sh},${lo},${ev}">${ic('sparkle')}${f}/${sh}</button>`).join('')}</div>`;
}

function sessionPanel(S, now) {
  const a = S.active;
  const s = S.settings;
  if (!a) {
    return `<div class="card">
      <div class="card-head"><h2>${esc(t('timer.nextSession'))}</h2></div>
      <label class="field"><span>${esc(t('timer.sessionName'))}</span><input class="input" id="sessName" maxlength="60" value="${esc(s.nextSessionName)}" placeholder="${esc(t('sessionN', { n: S.sessions.length + 1 }))}"></label>
      <p class="muted small">${esc(t('timer.nextHint'))}</p>
      <button class="btn primary wide" id="startBtn">${ic('play')}<span>${esc(t('act.start'))}</span></button>
    </div>`;
  }
  const segs = FT.activeSegments(a, now);
  const start = segs.length ? Math.min(a.start, segs[0].s) : a.start;
  const span = Math.max(1, now - start);
  const focus = FT.focusMs(a, now);
  const brk = segs.filter((g) => g.t === 'break').reduce((x, g) => x + (g.e - g.s), 0);
  const bar = segs.map((g) => {
    const left = ((g.s - start) / span) * 100;
    const w = ((g.e - g.s) / span) * 100;
    const color = g.t === 'focus' ? store.color(g.task) : 'var(--track-strong)';
    const tip = esc(`<b>${esc(g.t === 'focus' ? g.task : t('status.break'))}</b><div>${esc(FT.fmtTime(g.s, s.clock24))} – ${esc(FT.fmtTime(g.e, s.clock24))} · ${esc(FT.fmtDur(g.e - g.s))}</div>`);
    return `<i style="inset-inline-start:${left.toFixed(2)}%;width:${Math.max(0.4, w).toFixed(2)}%;background:${color}" data-tip="${tip}"></i>`;
  }).join('');
  const marks = (a.marks || []).slice().reverse();
  return `<div class="card">
    <div class="card-head"><h2>${esc(t('timer.thisSession'))}</h2>
      <button class="btn ghost sm" id="endBtn">${ic('stop')}<span>${esc(t('act.end'))}</span></button></div>
    <label class="field"><span>${esc(t('timer.sessionName'))}</span><input class="input" id="sessName" maxlength="60" value="${esc(a.name)}"></label>
    <div class="kv-grid">
      <div><small>${esc(t('timer.started'))}</small><b>${esc(FT.fmtTime(a.start, s.clock24))}</b></div>
      <div><small>${esc(t('status.focus'))}</small><b data-live="focus">${esc(FT.fmtClock(focus))}</b></div>
      <div><small>${esc(t('timer.breaks'))}</small><b>${esc(FT.fmtDur(brk))}</b></div>
      <div><small>${esc(t('mode.pomodoro'))}</small><b>${a.pomodoros || 0}</b></div>
    </div>
    <div class="timeline">${bar}</div>
    <div class="card-head sub"><h3>${ic('flag')}${esc(t('timer.timestamps'))}</h3><button class="btn ghost sm" id="markBtn">${ic('plus')}<span>${esc(t('act.timestamp'))}</span></button></div>
    <div class="marks">${marks.length ? marks.map((m, i) => `<div class="mark-row" style="--d:${i * 30}ms"><span class="mark-n">#${marks.length - i}</span>
      <b>${esc(FT.fmtClock(m.focus))}</b><span class="muted">${esc(FT.fmtTime(m.t, s.clock24))}</span><span class="mark-task">${esc(m.task || '')}</span></div>`).join('')
      : `<p class="muted small">${esc(t('timer.noMarks'))}</p>`}</div>
  </div>`;
}

function render() {
  if (!el) return;
  lastRender = Date.now();
  const S = store.S;
  const s = S.settings;
  const now = Date.now();
  const am = s.ambient;
  el.innerHTML = `
    <header class="page-head"><div><h1>${esc(t('nav.timer'))}</h1><p class="muted">${esc(t('timer.sub'))}</p></div></header>
    <div class="timer-grid">
      <div class="timer-main">
        ${timerCardHtml(true)}
        <div class="card">
          <div class="card-head"><h2>${esc(t('timer.mode'))}</h2>${S.active ? `<span class="muted small">${esc(t('timer.modeLive'))}</span>` : ''}</div>
          <div class="modes">${MODES.map(([m, icon]) => `<button class="mode-card${s.timerMode === m ? ' on' : ''}" data-mode="${m}">
            <span class="mode-ic">${ic(icon)}</span><b>${esc(t(`mode.${m}`))}</b><small>${esc(t(`mode.${m}.d`))}</small></button>`).join('')}</div>
          <div class="mode-setup" key="${s.timerMode}">${modeSetup(s)}</div>
        </div>
        <div class="card">
          <div class="card-head"><h2>${esc(t('timer.options'))}</h2></div>
          <div class="setup-row"><div class="setup-label">${ICONS.skip(1, s.skipSec % 60 === 0 ? s.skipSec / 60 : s.skipSec)}<div><b>${esc(t('timer.skipStep'))}</b><small>${esc(t('timer.skipHint'))}</small></div></div>
            <div class="chips">${chips(STEPS, s.skipSec, 'step', (v) => FT.fmtStep(v))}</div></div>
          <div class="setup-row"><div class="setup-label">${ic('volume')}<div><b>${esc(t('timer.ambient'))}</b><small>${esc(t('timer.ambientHint'))}</small></div></div>
            <div class="chips">${SOUNDS.map(([k, icon]) => `<button class="chip${am.sound === k ? ' on' : ''}" data-sound="${k}">${ic(icon)}${esc(t(`sound.${k}`))}</button>`).join('')}</div></div>
          <div class="setup-row ${am.sound === 'off' ? 'dim' : ''}"><div class="setup-label">${ic('wave')}<div><b>${esc(t('timer.volume'))}</b></div></div>
            <div class="chips"><input type="range" class="range" id="vol" min="0" max="1" step="0.05" value="${am.volume}">
            <label class="check"><input type="checkbox" id="onlyFocus" ${am.onlyFocus ? 'checked' : ''}><span>${esc(t('timer.onlyFocus'))}</span></label></div></div>
          <div class="setup-row"><div class="setup-label">${ic('eye')}<div><b>${esc(t('set.eye'))}</b><small>${esc(t('set.eyeHint'))}</small></div></div>
            <div class="chips">${chips(EYES, s.eyeReminderMin, 'eye', (m) => (m ? t('set.every', { n: m }) : t('common.off')))}</div></div>
          <label class="toggle-row"><span>${ic('bell')}${esc(t('set.sound'))}</span><input type="checkbox" class="switch" id="chime" ${s.sound ? 'checked' : ''}></label>
        </div>
      </div>
      <div class="timer-side">${sessionPanel(S, now)}</div>
    </div>`;

  const card = el.querySelector('.tcard');
  bindTimerCard(card);
  updateTimerCard(card, now);
  bind();
}

function bind() {
  const q = (s) => el.querySelector(s);
  const all = (s, fn) => el.querySelectorAll(s).forEach((b) => b.addEventListener('click', () => fn(b)));
  all('[data-mode]', (b) => api.act('setMode', { mode: b.dataset.mode }));
  all('[data-target]', (b) => upd({ stopwatchTargetMin: Number(b.dataset.target) }));
  all('[data-max]', (b) => upd({ maxSessionHours: Number(b.dataset.max) }));
  all('[data-cd]', (b) => upd({ countdownMin: Number(b.dataset.cd) }));
  all('[data-step]', (b) => upd({ skipSec: Number(b.dataset.step) }));
  all('[data-sound]', (b) => upd({ ambient: { sound: b.dataset.sound } }));
  all('[data-eye]', (b) => upd({ eyeReminderMin: Number(b.dataset.eye) }));
  all('[data-preset]', (b) => {
    const [f, sh, lo, ev] = b.dataset.preset.split(',').map(Number);
    upd({ pomodoro: { focusMin: f, shortMin: sh, longMin: lo, longEvery: ev } });
  });
  const onNum = (id, fn) => {
    const inp = q(`#${id}`);
    if (inp) inp.addEventListener('change', () => { const v = Number(inp.value); if (Number.isFinite(v)) fn(v); });
  };
  onNum('customTarget', (v) => upd({ stopwatchTargetMin: v }));
  onNum('customMax', (v) => upd({ maxSessionHours: v }));
  const cd = () => upd({ countdownMin: Math.max(1, Number(q('#cdH').value || 0) * 60 + Number(q('#cdM').value || 0)) });
  onNum('cdH', cd);
  onNum('cdM', cd);
  onNum('pFocus', (v) => upd({ pomodoro: { focusMin: v } }));
  onNum('pShort', (v) => upd({ pomodoro: { shortMin: v } }));
  onNum('pLong', (v) => upd({ pomodoro: { longMin: v } }));
  onNum('pEvery', (v) => upd({ pomodoro: { longEvery: v } }));
  const chk = (id, fn) => { const c = q(`#${id}`); if (c) c.addEventListener('change', () => fn(c.checked)); };
  chk('pAuto', (v) => upd({ pomodoro: { autoStartFocus: v } }));
  chk('onlyFocus', (v) => upd({ ambient: { onlyFocus: v } }));
  chk('chime', (v) => upd({ sound: v }));
  const vol = q('#vol');
  vol.addEventListener('change', () => upd({ ambient: { volume: Number(vol.value) } }));
  const name = q('#sessName');
  if (name) name.addEventListener('change', () => api.act('setSessionName', { name: name.value }));
  const start = q('#startBtn');
  if (start) start.addEventListener('click', () => api.act('start'));
  const end = q('#endBtn');
  if (end) end.addEventListener('click', () => endSession());
  const mark = q('#markBtn');
  if (mark) mark.addEventListener('click', () => api.act('timestamp'));
}

export default {
  enter(root) { el = root; render(); },
  render,
  tick(now) {
    if (!el) return;
    const card = el.querySelector('.tcard');
    if (card) updateTimerCard(card, now);
    const f = el.querySelector('[data-live=focus]');
    if (f && store.S.active) f.textContent = FT.fmtClock(FT.focusMs(store.S.active, now));
    if (store.S.active && store.S.active.cur && now - lastRender > 60000 && !document.querySelector('.modal-wrap') && !el.contains(document.activeElement)) render();
  },
  leave() { el = null; },
};


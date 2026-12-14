'use strict';

const $ = (id) => document.getElementById(id);
const t = (k, v) => I18N.t(k, v);
const { pad } = FT;

const stage = $('stage');
const card = $('card');
const digitsEl = $('digits');
const hdr = $('hdr');
const pill = $('pill');
const pillIc = $('pillIc');
const pillText = $('pillText');
const playBtn = $('play');
const miniPlay = $('miniPlay');
const backBtn = $('back');
const fwdBtn = $('fwd');
const endBtn = $('tEnd');
const sheet = $('sheet');

let S = null;
let digitsKey = '';
let rowsKey = '';
let armedTimer = null;
let pillFlash = 0;
let pillFlashText = '';
let toastTimer = null;
let dragging = false;
let lastIcons = {};
let tickTimer = null;
let cachedToday = { day: -1, base: 0, segCount: -1 };

paintIcons(document);

function paintIcons(root) {
  root.querySelectorAll('[data-i]').forEach((el) => { el.innerHTML = ICONS.svg(el.dataset.i); });
}

function setIcon(el, html, key) {
  if (lastIcons[el.id] === key) return;
  lastIcons[el.id] = key;
  el.innerHTML = html;
}

function setText(el, s) {
  if (el.textContent !== s) el.textContent = s;
}

/* ------------------------------------------------------------------ */
/* State                                                               */
/* ------------------------------------------------------------------ */

api.getState().then(apply);
api.onState(apply);
document.getElementById('plBtn').addEventListener('click', () => api.openApp('account'));
api.onEvent(onEvent);

function apply(st) {
  S = st;
  const s = S.settings;
  I18N.setLang(s.language);
  document.documentElement.lang = s.language;
  document.documentElement.dir = I18N.dir();
  document.body.dataset.theme = s.theme;
  document.body.style.setProperty('--alpha', s.opacity);
  card.classList.toggle('compact', s.compact);
  card.classList.toggle('autohide', s.autoHideControls);
  $('lock').hidden = !s.clickThrough;
  // Planorwise Pro needed: show a sign-in card instead of the timer
  const locked = !!(S.license && !S.license.active);
  card.classList.toggle('pro-locked', locked);
  $('proLock').hidden = !locked;
  if (locked) {
    if (!$('plLogo').firstChild) $('plLogo').innerHTML = ICONS.logo('pl-mark');
    const st = S.license.status;
    $('plTitle').textContent = t(st === 'signedout' ? 'acct.wSignin' : st === 'offline' ? 'acct.wOffline' : 'acct.wExpired');
    $('plSub').textContent = t(st === 'signedout' ? 'acct.wSigninSub' : 'acct.wExpiredSub');
    $('plBtn').textContent = t(st === 'signedout' ? 'acct.loginBtn' : 'acct.activate');
  }
  if (s.clickThrough) setIcon($('lock'), ICONS.svg('lock'), 'lock');
  stage.style.transform = s.widgetScale !== 1 ? `scale(${s.widgetScale})` : '';
  labels();
  digitsKey = '';
  cachedToday.segCount = -1;
  render();
  scheduleTick();
  if (!sheet.hidden) buildSheet();
  Ambient.update();
  fit();
}

function labels() {
  const s = S.settings;
  const step = s.skipSec % 60 === 0 ? s.skipSec / 60 : s.skipSec;
  setIcon(backBtn, ICONS.skip(-1, step), `b${step}`);
  setIcon(fwdBtn, ICONS.skip(1, step), `f${step}`);
  backBtn.title = t('act.rewind', { d: FT.fmtStep(s.skipSec) });
  fwdBtn.title = t('act.forward', { d: FT.fmtStep(s.skipSec) });
  if (!endBtn.classList.contains('armed')) endBtn.title = t('w.endTip');
  $('tApp').title = t('w.openApp');
  $('tMenu').title = t('w.menu');
  $('tHide').title = t('w.hide');
  $('taskChip').title = t('w.pickTask');
  digitsEl.title = t('w.dblCompact');
  pill.title = S.active ? t('act.timestamp') : t('act.start');
  $('sheetTitle').textContent = t('w.pickTask');
  $('newTaskInput').placeholder = t('w.newTask');
  $('sheetClose').title = t('common.close');
  if (s.clickThrough) $('lock').title = t('w.locked');
}

/* ------------------------------------------------------------------ */
/* Rendering                                                           */
/* ------------------------------------------------------------------ */

function render() {
  if (!S) return;
  const now = Date.now();
  const s = S.settings;
  const a = S.active;
  const v = FT.timerView(S, now);

  card.dataset.status = v.status;
  setText($('statusText'), t(`status.${v.status}`));
  drawDigits(FT.parts(v.ms, v.down), s.compact || s.layout === 'classic' ? 'classic' : 'stacked');
  setText(hdr, v.header);

  // pill: start when idle, timestamp while a session runs
  if (pillFlash > now) {
    setIcon(pillIc, ICONS.svg('check'), 'check');
    setText(pillText, pillFlashText);
  } else if (!a) {
    pill.classList.remove('done');
    setIcon(pillIc, ICONS.svg('play'), 'play');
    setText(pillText, t('act.start'));
  } else {
    pill.classList.remove('done');
    setIcon(pillIc, ICONS.svg('flag'), 'flag');
    setText(pillText, v.marks ? t('w.clickHereN', { n: v.marks }) : t('w.clickHere'));
  }

  const focusing = v.status === 'focus';
  const ic = focusing ? 'pause' : 'play';
  setIcon(playBtn, ICONS.svg(ic), ic);
  setIcon(miniPlay, ICONS.svg(ic), ic);
  playBtn.title = miniPlay.title = t(focusing ? 'act.break' : a ? 'act.resume' : 'act.start');
  backBtn.disabled = fwdBtn.disabled = !a;
  endBtn.disabled = !a;
  endBtn.style.opacity = a ? '' : '.35';

  // task
  const task = S.tasks.find((x) => x.name === v.task);
  $('taskDot').style.background = `var(--s${task ? task.color % 8 : 0})`;
  setText($('taskName'), v.task);

  // today's goal (cached base sum so idle/active ticks cost near-zero CPU)
  const cal = FT.makeCal(s);
  const start = cal.dayStart(now);
  const segSig = (S.sessions ? S.sessions.length : 0) + (a ? a.segments.length : 0) * 1000;
  if (cachedToday.day !== start || cachedToday.segCount !== segSig) {
    const past = FT.sum(FT.collect({ ...S, active: a ? { ...a, cur: null } : null }, now), start, now + 1);
    cachedToday = { day: start, base: past, segCount: segSig };
  }
  const curFocus = a && a.cur && a.cur.t === 'focus' ? Math.max(0, now - Math.max(a.cur.s, start)) : 0;
  const today = cachedToday.base + curFocus;
  const goal = s.dailyGoalHours * FT.HOUR;
  const pctDone = Math.min(1, today / goal);
  const pctStr = `${(pctDone * 100).toFixed(1)}%`;
  if ($('goalFill').style.width !== pctStr) $('goalFill').style.width = pctStr;
  $('goal').classList.toggle('met', today >= goal);
  $('goal').title = t('w.today', { d: FT.fmtDur(today), g: FT.fmtDur(goal) });

  Ambient.status(v);
}

function drawDigits(p, layout) {
  let rows;
  if (layout === 'classic') {
    rows = [[p.h ? `${p.h}:${pad(p.m)}:${pad(p.s)}` : `${pad(p.m)}:${pad(p.s)}`, '', p.h ? 'long' : '']];
  } else if (p.h) {
    rows = [[pad(p.s), t('unit.sec')], [pad(p.m), t('unit.min')], [String(p.h), t('unit.hr')]];
  } else {
    rows = [[pad(p.s), t('unit.sec')], [String(p.m), t('unit.min')]];
  }
  const key = `${layout}|${rows.length}|${rows.map((r) => r[1]).join()}`;
  if (key !== rowsKey) {
    rowsKey = key;
    digitsEl.className = `digits ${layout}${rows.length === 3 ? ' three' : ''}`;
    digitsEl.innerHTML = rows.map(() => '<div class="row"><b></b><span></span></div>').join('');
  }
  const els = digitsEl.children;
  rows.forEach((r, i) => {
    const b = els[i].firstChild;
    const u = els[i].lastChild;
    if (b.textContent !== r[0]) {
      // a gentle tick when minutes / hours change (not every second)
      if (b.textContent && i > 0 && layout === 'stacked') {
        b.classList.remove('tick');
        void b.offsetWidth;
        b.classList.add('tick');
      }
      b.textContent = r[0];
    }
    b.classList.toggle('long', r[2] === 'long');
    if (u.textContent !== r[1]) u.textContent = r[1];
    u.hidden = !r[1];
  });
}

// Adaptive low-CPU timer: 0 CPU ticks when hidden or idle; 1s cadence when counting.
function scheduleTick() {
  clearTimeout(tickTimer);
  if (document.hidden || !S) return;
  const running = !!(S.active && S.active.cur);
  const flashing = pillFlash > Date.now();
  if (!running && !flashing) return;
  const ms = flashing ? 300 : 1000 - (Date.now() % 1000) + 20;
  tickTimer = setTimeout(() => {
    if (!document.hidden) render();
    scheduleTick();
  }, Math.max(150, ms));
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && S) { render(); scheduleTick(); }
  else clearTimeout(tickTimer);
});

/* ------------------------------------------------------------------ */
/* Window size, drag, hover                                            */
/* ------------------------------------------------------------------ */

function fit() {
  if (!S) return;
  requestAnimationFrame(() => {
    const sc = S.settings.widgetScale || 1;
    api.setWidgetSize(Math.ceil((card.offsetWidth + 32) * sc), Math.ceil((card.offsetHeight + 32) * sc));
  });
}
new ResizeObserver(fit).observe(card);

card.addEventListener('mouseenter', () => api.widgetHover(true));
card.addEventListener('mouseleave', () => { if (!dragging) api.widgetHover(false); });

card.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || e.target.closest('button, input, .sheet')) return;
  dragging = true;
  card.setPointerCapture(e.pointerId);
  card.classList.add('dragging');
  api.widgetDrag(true);
});
function endDrag() {
  if (!dragging) return;
  dragging = false;
  card.classList.remove('dragging');
  api.widgetDrag(false);
}
card.addEventListener('pointerup', endDrag);
card.addEventListener('pointercancel', endDrag);
card.addEventListener('lostpointercapture', endDrag);

card.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  api.widgetMenu();
});

/* ------------------------------------------------------------------ */
/* Buttons                                                             */
/* ------------------------------------------------------------------ */

playBtn.addEventListener('click', () => api.act('toggle'));
miniPlay.addEventListener('click', () => api.act('toggle'));
backBtn.addEventListener('click', () => api.act('skip', { dir: -1 }));
fwdBtn.addEventListener('click', () => api.act('skip', { dir: 1 }));
pill.addEventListener('click', () => api.act(S && S.active ? 'timestamp' : 'start'));
$('tApp').addEventListener('click', () => api.openApp());
$('tMenu').addEventListener('click', () => api.widgetMenu());
$('tHide').addEventListener('click', () => api.hideWidget());
digitsEl.addEventListener('dblclick', () => api.updateSettings({ compact: !S.settings.compact }));

// Ending a session needs a second click, so a stray click can't end it.
endBtn.addEventListener('click', () => {
  if (!S || !S.active) return;
  if (endBtn.classList.contains('armed')) {
    disarm();
    api.act('end');
    return;
  }
  endBtn.classList.add('armed');
  endBtn.title = t('w.endAgain');
  showToast(t('w.endAgain'), 'stop');
  armedTimer = setTimeout(disarm, 3000);
});
function disarm() {
  clearTimeout(armedTimer);
  endBtn.classList.remove('armed');
  if (S) endBtn.title = t('w.endTip');
}

/* ---------- task sheet ---------- */

$('taskChip').addEventListener('click', () => {
  if (S.settings.compact) { api.openApp('timer'); return; }
  if (sheet.hidden) openSheet(); else closeSheet();
});
$('sheetClose').addEventListener('click', closeSheet);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSheet(); });

function openSheet() {
  buildSheet();
  sheet.hidden = false;
  setTimeout(() => $('newTaskInput').focus(), 50);
}
function closeSheet() {
  sheet.hidden = true;
  $('newTaskInput').value = '';
}
function buildSheet() {
  const cur = FT.timerView(S, Date.now()).task;
  const list = S.tasks.filter((x) => !x.archived).sort((a, b) => (b.used || 0) - (a.used || 0)).slice(0, 14);
  const box = $('taskList');
  box.innerHTML = '';
  list.forEach((task, i) => {
    const b = document.createElement('button');
    b.className = `tk${task.name === cur ? ' on' : ''}`;
    b.style.animationDelay = `${i * 25}ms`;
    const dot = document.createElement('i');
    dot.style.background = `var(--s${task.color % 8})`;
    b.append(dot, document.createTextNode(task.name));
    b.title = task.name;
    b.addEventListener('click', () => { api.act('setTask', { task: task.name }); closeSheet(); });
    box.append(b);
  });
}
$('newTask').addEventListener('submit', (e) => {
  e.preventDefault();
  const v = $('newTaskInput').value.trim();
  if (!v) return;
  api.act('setTask', { task: v });
  closeSheet();
});

/* ---------- events from the main process ---------- */

function onEvent(ev) {
  if (!ev || !S) return;
  if (ev.type === 'timestamp') {
    pillFlash = Date.now() + 2600;
    pillFlashText = t('w.marked', { t: FT.fmtShort(ev.focus) });
    pill.classList.remove('done');
    void pill.offsetWidth;
    pill.classList.add('done');
    Sound.chime('info');
    render();
    scheduleTick();
  } else if (ev.type === 'saved') {
    showToast(t('w.saved', { d: FT.fmtDur(ev.focus) }), 'check');
  } else if (ev.type === 'chime') {
    Sound.chime(ev.kind);
  }
}

function showToast(text, icon) {
  const el = $('toast');
  el.innerHTML = `${ICONS.svg(icon || 'check')}<span></span>`;
  el.lastChild.textContent = text;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}

/* ------------------------------------------------------------------ */
/* Sound: chimes and ambient noise (made on the fly, no audio files)   */
/* ------------------------------------------------------------------ */

let actx = null;
function ctx() {
  if (!actx) actx = new AudioContext();
  if (actx.state === 'suspended') actx.resume();
  return actx;
}

const Sound = {
  chime(kind) {
    if (!S || !S.settings.sound) return;
    const c = ctx();
    const notes = kind === 'break' ? [784, 659, 523] : kind === 'focus' ? [523, 659, 784] : [988];
    notes.forEach((f, i) => this.bell(c, f, c.currentTime + 0.02 + i * 0.17, kind === 'info' ? 0.18 : 0.3));
  },
  bell(c, f, at, vol) {
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol, at + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 1.5);
    g.connect(c.destination);
    for (const [mul, amp] of [[1, 1], [2.01, 0.28], [3.98, 0.08]]) {
      const o = c.createOscillator();
      const og = c.createGain();
      o.type = 'sine';
      o.frequency.value = f * mul;
      og.gain.value = amp;
      o.connect(og);
      og.connect(g);
      o.start(at);
      o.stop(at + 1.6);
    }
  },
};

const Ambient = (() => {
  let kind = 'off';
  let nodes = null;
  let playing = false;
  const buffers = {};
  const LEVEL = { white: 0.22, pink: 0.55, brown: 0.6, rain: 0.75 };

  function noise(c, type) {
    if (buffers[type]) return buffers[type];
    const len = c.sampleRate * 8;
    const b = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        if (type === 'white') {
          d[i] = w * 0.5;
        } else if (type === 'brown') {
          last = (last + 0.02 * w) / 1.02;
          d[i] = last * 3.5;
        } else {
          b0 = 0.99886 * b0 + w * 0.0555179;
          b1 = 0.99332 * b1 + w * 0.0750759;
          b2 = 0.969 * b2 + w * 0.153852;
          b3 = 0.8665 * b3 + w * 0.3104856;
          b4 = 0.55 * b4 + w * 0.5329522;
          b5 = -0.7616 * b5 - w * 0.016898;
          d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
          b6 = w * 0.115926;
        }
      }
      // remove the jump at the loop point
      const diff = d[len - 1] - d[0];
      for (let i = 0; i < len; i++) d[i] -= diff * (i / len);
    }
    buffers[type] = b;
    return b;
  }

  function build(c, type) {
    const out = c.createGain();
    out.gain.value = 0.0001;
    out.connect(c.destination);
    const srcs = [];
    const add = (buf, chain) => {
      const s = c.createBufferSource();
      s.buffer = buf;
      s.loop = true;
      let node = s;
      for (const n of chain) { node.connect(n); node = n; }
      node.connect(out);
      s.start();
      srcs.push(s);
    };
    if (type === 'rain') {
      const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 500;
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 7000;
      const mod = c.createGain(); mod.gain.value = 0.85;
      const lfo = c.createOscillator(); lfo.frequency.value = 0.13;
      const depth = c.createGain(); depth.gain.value = 0.15;
      lfo.connect(depth); depth.connect(mod.gain); lfo.start();
      srcs.push(lfo);
      add(noise(c, 'pink'), [hp, lp, mod]);
      const low = c.createBiquadFilter(); low.type = 'lowpass'; low.frequency.value = 400;
      const lg = c.createGain(); lg.gain.value = 0.5;
      add(noise(c, 'brown'), [low, lg]);
    } else {
      add(noise(c, type), []);
    }
    return { out, srcs };
  }

  function stopNodes(n) {
    if (!n) return;
    const c = ctx();
    n.out.gain.setTargetAtTime(0.0001, c.currentTime, 0.25);
    setTimeout(() => { n.srcs.forEach((s) => { try { s.stop(); } catch (_) { /* done */ } }); n.out.disconnect(); }, 1500);
  }

  function want(v) {
    const am = S.settings.ambient;
    if (am.sound === 'off' || !S.active) return false;
    return am.onlyFocus ? v.status === 'focus' : v.running;
  }

  return {
    update() {
      const am = S.settings.ambient;
      if (am.sound !== kind) {
        stopNodes(nodes);
        nodes = null;
        playing = false;
        kind = am.sound;
      }
      this.status(FT.timerView(S, Date.now()));
    },
    status(v) {
      const on = want(v);
      if (on === playing && (!on || nodes)) {
        if (on && nodes) nodes.out.gain.setTargetAtTime(S.settings.ambient.volume * LEVEL[kind], ctx().currentTime, 0.3);
        return;
      }
      playing = on;
      const c = ctx();
      if (on) {
        if (!nodes) nodes = build(c, kind);
        nodes.out.gain.setTargetAtTime(S.settings.ambient.volume * LEVEL[kind], c.currentTime, 0.6);
      } else if (nodes) {
        nodes.out.gain.setTargetAtTime(0.0001, c.currentTime, 0.4);
      }
    },
  };
})();

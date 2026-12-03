// Shared helpers for the widget and the app: formatting, calendar, stats and
// the "what should the timer show" view model. Needs I18N (i18n.js) first.
(function () {
  'use strict';
  const I = window.I18N;
  const t = (k, v) => I.t(k, v);
  const MIN = 60 * 1000;
  const HOUR = 60 * MIN;
  const DAY = 24 * HOUR;
  const pad = (n) => String(n).padStart(2, '0');

  /* ---------------- formatting ---------------- */

  function parts(ms, up) {
    const total = up ? Math.ceil(Math.max(0, ms) / 1000) : Math.floor(Math.max(0, ms) / 1000);
    return { h: Math.floor(total / 3600), m: Math.floor((total % 3600) / 60), s: total % 60, total };
  }
  // 28:04:09: hours keep counting past 24.
  function fmtClock(ms) {
    const p = parts(ms);
    return `${pad(p.h)}:${pad(p.m)}:${pad(p.s)}`;
  }
  // 04:59, or 1:04:59 when over an hour. `up` rounds up (countdowns).
  function fmtShort(ms, up) {
    const p = parts(ms, up);
    return p.h ? `${p.h}:${pad(p.m)}:${pad(p.s)}` : `${pad(p.m)}:${pad(p.s)}`;
  }
  // 4h 12m · 35m · 0m (localised units)
  function fmtDur(ms) {
    const m = Math.floor(Math.max(0, ms) / MIN);
    const h = Math.floor(m / 60);
    const mm = m % 60;
    const H = t('dur.h');
    const M = t('dur.m');
    if (h && mm) return `${h}${H} ${mm}${M}`;
    if (h) return `${h}${H}`;
    return `${mm}${M}`;
  }
  // Compact hours for chart axes: 0 · 30m · 1h · 1.5h
  function fmtAxis(ms) {
    if (ms < HOUR) return `${Math.round(ms / MIN)}${t('dur.m')}`;
    const h = ms / HOUR;
    return `${Number.isInteger(h) ? h : h.toFixed(1)}${t('dur.h')}`;
  }
  // 15 → "15" (minutes) or "30s" for short skip steps
  function fmtStep(sec) {
    if (sec % 60 === 0) return `${sec / 60}${t('dur.m')}`;
    return `${sec}${t('dur.s')}`;
  }
  function fmtTime(ts, clock24) {
    const d = new Date(ts);
    const h = d.getHours();
    const m = pad(d.getMinutes());
    if (clock24) return `${pad(h)}:${m}`;
    return `${h % 12 || 12}:${m} ${t(h < 12 ? 'time.am' : 'time.pm')}`;
  }
  function pct(x) { return `${Math.round(x * 100)}%`; }

  /* ---------------- calendar ---------------- */

  // Respects "day starts at" (e.g. 4 am) and "week starts on".
  function makeCal(settings) {
    const H = settings.dayStartHour || 0;
    const WS = settings.weekStartsOn == null ? 1 : settings.weekStartsOn;
    const at = (y, m, d) => new Date(y, m, d, H).getTime();
    function dayStart(ts) {
      const d = new Date(ts);
      let s = at(d.getFullYear(), d.getMonth(), d.getDate());
      if (s > ts) s = at(d.getFullYear(), d.getMonth(), d.getDate() - 1);
      return s;
    }
    function addDays(start, n) {
      const d = new Date(start);
      return at(d.getFullYear(), d.getMonth(), d.getDate() + n);
    }
    function weekStart(ts) {
      const ds = dayStart(ts);
      const dow = new Date(ds).getDay();
      return addDays(ds, -((dow - WS + 7) % 7));
    }
    function monthStart(ts) {
      const d = new Date(dayStart(ts));
      return at(d.getFullYear(), d.getMonth(), 1);
    }
    function yearStart(ts) {
      return at(new Date(dayStart(ts)).getFullYear(), 0, 1);
    }
    function start(kind, ts) {
      if (kind === 'day') return dayStart(ts);
      if (kind === 'week') return weekStart(ts);
      if (kind === 'month') return monthStart(ts);
      return yearStart(ts);
    }
    function shift(kind, s, n) {
      if (kind === 'day') return addDays(s, n);
      if (kind === 'week') return addDays(s, 7 * n);
      const d = new Date(s);
      if (kind === 'month') return at(d.getFullYear(), d.getMonth() + n, 1);
      return at(d.getFullYear() + n, 0, 1);
    }
    function key(kind, s) {
      const d = new Date(s);
      const ym = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
      if (kind === 'year') return `y:${d.getFullYear()}`;
      if (kind === 'month') return `m:${ym}`;
      return `${kind === 'week' ? 'w' : 'd'}:${ym}-${pad(d.getDate())}`;
    }
    function isoWeek(ts) {
      const d = new Date(ts);
      const u = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
      const day = u.getUTCDay() || 7;
      u.setUTCDate(u.getUTCDate() + 4 - day);
      const y0 = new Date(Date.UTC(u.getUTCFullYear(), 0, 1));
      return Math.ceil(((u - y0) / DAY + 1) / 7);
    }
    function autoName(kind, s) {
      if (kind === 'day') return I.fmtDate(s, 'long');
      if (kind === 'week') {
        return t('period.weekName', { n: isoWeek(addDays(s, 3)), a: I.fmtDate(s, 'dayMonth'), b: I.fmtDate(addDays(s, 6), 'dayMonth') });
      }
      if (kind === 'month') return I.fmtDate(s, 'monthYear');
      return String(new Date(s).getFullYear());
    }
    return { H, WS, dayStart, addDays, weekStart, monthStart, yearStart, start, shift, key, autoName, isoWeek };
  }

  /* ---------------- stats ---------------- */

  // Every segment (finished sessions + the running one), flattened.
  function collect(S, now) {
    const out = [];
    for (const s of S.sessions) {
      for (const g of s.segments) out.push({ t: g.t, s: g.s, e: g.e, task: g.task, sid: s.id });
    }
    const a = S.active;
    if (a) {
      for (const g of a.segments) out.push({ t: g.t, s: g.s, e: g.e, task: g.task, sid: a.id });
      if (a.cur) out.push({ t: a.cur.t, s: a.cur.s, e: now, task: a.cur.task, sid: a.id, live: true });
    }
    return out;
  }

  function overlap(g, a, b) {
    return Math.max(0, Math.min(g.e, b) - Math.max(g.s, a));
  }

  function sum(segs, a, b, type) {
    const tp = type || 'focus';
    let ms = 0;
    for (const g of segs) if (g.t === tp && g.e > a && g.s < b) ms += overlap(g, a, b);
    return ms;
  }

  function byTask(segs, a, b) {
    const m = new Map();
    for (const g of segs) {
      if (g.t !== 'focus' || g.e <= a || g.s >= b) continue;
      const k = g.task || t('task.general');
      m.set(k, (m.get(k) || 0) + overlap(g, a, b));
    }
    return m;
  }

  function activeSegments(a, now) {
    if (!a) return [];
    const list = a.segments.slice();
    if (a.cur) list.push({ t: a.cur.t, s: a.cur.s, e: now, task: a.cur.task });
    return list;
  }

  function focusMs(a, now) {
    if (!a) return 0;
    let ms = 0;
    for (const g of a.segments) if (g.t === 'focus') ms += g.e - g.s;
    if (a.cur && a.cur.t === 'focus') ms += now - a.cur.s;
    return ms;
  }

  const clockLeft = (c, now) => Math.max(0, c.since != null ? c.remaining - (now - c.since) : c.remaining);

  /* ---------------- timer view model ---------------- */

  // What the clock should show right now (shared by widget and app).
  function timerView(S, now) {
    const s = S.settings;
    const a = S.active;
    const p = s.pomodoro;
    const v = {
      mode: a ? a.mode : s.timerMode,
      status: 'idle',
      ms: 0,
      down: false,
      progress: 0,
      header: '',
      focus: 0,
      running: false,
      phase: null,
      task: (a && a.task) || s.lastTask || t('task.general'),
      marks: a && a.marks ? a.marks.length : 0,
    };
    if (!a) {
      if (v.mode === 'countdown') {
        v.ms = s.countdownMin * MIN;
        v.down = true;
        v.header = t('w.countdownOf', { d: fmtDur(v.ms) });
      } else if (v.mode === 'pomodoro') {
        v.ms = p.focusMin * MIN;
        v.down = true;
        v.header = t('w.pomoFocus', { n: 1, m: p.longEvery });
      } else {
        v.header = s.stopwatchTargetMin ? t('w.target', { d: fmtDur(s.stopwatchTargetMin * MIN) }) : t('w.timestamp');
      }
      return v;
    }
    v.focus = focusMs(a, now);
    v.status = !a.cur ? 'paused' : a.cur.t;
    v.running = !!a.cur;
    if (a.mode === 'countdown' && a.cd) {
      const rem = clockLeft(a.cd, now);
      v.ms = rem;
      v.down = true;
      v.progress = a.cd.total ? 1 - rem / a.cd.total : 0;
      v.header = a.cd.since != null ? t('w.endsAt', { t: fmtTime(now + rem, s.clock24) }) : t('w.left', { d: fmtDur(rem) });
    } else if (a.mode === 'pomodoro' && a.pomo) {
      const po = a.pomo;
      v.phase = po.phase;
      if (po.phase === 'ready') {
        v.ms = p.focusMin * MIN;
        v.down = true;
        v.header = t('w.breakOver');
        if (a.cur && a.cur.t === 'break') v.status = 'ready';
      } else {
        const rem = clockLeft(po, now);
        v.ms = rem;
        v.down = true;
        v.progress = po.total ? 1 - rem / po.total : 0;
        v.header = po.phase === 'focus'
          ? t('w.pomoFocus', { n: (po.done % p.longEvery) + 1, m: p.longEvery })
          : t(po.phase === 'long' ? 'w.long' : 'w.short');
      }
    } else {
      v.ms = v.focus;
      if (a.target) {
        v.progress = Math.min(1, v.focus / a.target);
        v.header = a.targetHit ? t('w.targetDone', { d: fmtDur(a.target) }) : t('w.target', { d: fmtDur(a.target) });
      } else {
        v.header = t('w.timestamp');
      }
    }
    if (a.cur && a.cur.t === 'break' && a.mode !== 'pomodoro') {
      v.header = t('w.breakFor', { d: fmtShort(now - a.cur.s) });
    }
    return v;
  }

  window.FT = {
    MIN, HOUR, DAY, pad, parts,
    fmtClock, fmtShort, fmtDur, fmtAxis, fmtStep, fmtTime, pct,
    makeCal, collect, overlap, sum, byTask, activeSegments, focusMs, clockLeft, timerView,
  };
})();

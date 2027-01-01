// Mobile & Web runtime bridge for Planorwise (iOS via xtool WKWebView, Android via Capacitor, and PWA).
// Auto-activates ONLY when Electron's preload `window.api` is not present.
(function () {
  'use strict';
  if (window.api) return;

  const KEY = 'planorwise_mobile_state_v1';
  const SERVER = 'https://203-161-50-135.sslip.io';
  const COLLECTIONS = ['plans', 'decks', 'cards', 'maps', 'subjects', 'docs', 'highlights', 'drawings', 'seminars', 'notebook', 'launchers'];
  const stateCbs = new Set();
  const eventCbs = new Set();
  const navCbs = new Set();
  const updCbs = new Set();

  const uid = (p = 'm') => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

  function defaultState() {
    const s = {
      version: 2,
      settings: {
        language: 'en', appearance: 'dark', theme: 'violet', layout: 'stacked',
        dailyGoalHours: 6, maxSessionHours: 28, dayStartHour: 0, weekStartsOn: 1,
        timerMode: 'stopwatch', stopwatchTargetMin: 0, countdownMin: 45, skipSec: 900,
        pomodoro: { focusMin: 25, shortMin: 5, longMin: 15, longEvery: 4, autoStartFocus: false },
        sound: true, notifications: true, clock24: true,
        ambient: { sound: 'off', volume: 0.35, onlyFocus: true },
        eyeReminderMin: 0, opacity: 0.85, widgetScale: 1, alwaysOnTop: true,
        autoHideControls: false, compact: false, clickThrough: false, openAtLogin: false,
        ecoMode: true, autoCheckUpdates: true, appFontScale: 1, noteFontSize: 15, crosshair: 'off',
        gdriveClientId: '', gdriveAutoSync: false,
        hotkeys: { toggle: '', timestamp: '', widget: '', app: '', end: '' },
        lastTask: '', nextSessionName: '', trayHintShown: true,
        online: { url: '', key: '', name: '', id: uid('u'), color: 0, rooms: [] },
      },
      tasks: [], sessions: [], active: null, labels: {}, notes: {},
      account: { server: SERVER, deviceId: uid('mob'), token: '', email: '', name: '', proUntil: 0, fibPending: null, devices: [], maxDevices: 3 },
      gdrive: { connected: false },
      inbox: { readIds: [], items: [] },
    };
    for (const c of COLLECTIONS) s[c] = [];
    return s;
  }

  let S = (() => {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (raw && raw.settings) {
        const d = defaultState();
        const merged = { ...d, ...raw, settings: { ...d.settings, ...raw.settings }, account: { ...d.account, ...(raw.account || {}) } };
        for (const c of COLLECTIONS) if (!Array.isArray(merged[c])) merged[c] = [];
        return merged;
      }
    } catch (_) { /* fresh */ }
    return defaultState();
  })();

  function licenseInfo() {
    const a = S.account || {};
    const now = Date.now();
    const signedIn = !!a.token;
    const proUntil = Number(a.proUntil) || 0;
    const status = !signedIn ? 'signedout' : proUntil > now ? 'active' : 'expired';
    return {
      active: status === 'active', status, signedIn, email: a.email || '', name: a.name || '',
      proUntil, fibPending: a.fibPending || null, checkedAt: a.checkedAt || 0,
      server: a.server || SERVER, devices: a.devices || [], maxDevices: a.maxDevices || 3,
      daysLeft: proUntil > now ? Math.ceil((proUntil - now) / 86400000) : 0,
    };
  }

  function publicState() {
    const { notes, account, ...rest } = S;
    return { ...rest, license: licenseInfo() };
  }

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (_) { /* quota */ }
    const pub = publicState();
    stateCbs.forEach((cb) => cb(pub));
  }

  // IndexedDB for storing uploaded PDFs on iOS/Android
  function idb() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open('planorwise_docs', 1);
      req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains('files')) req.result.createObjectStore('files'); };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  async function putFile(id, buf) {
    const db = await idb();
    return new Promise((res, rej) => {
      const tx = db.transaction('files', 'readwrite');
      tx.objectStore('files').put(buf, id);
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
  }
  async function getFile(id) {
    const db = await idb();
    return new Promise((res, rej) => {
      const tx = db.transaction('files', 'readonly');
      const r = tx.objectStore('files').get(id);
      r.onsuccess = () => res(r.result || null);
      r.onerror = () => rej(r.error);
    });
  }

  async function srvCall(pathname, { method = 'GET', body, auth = true } = {}) {
    const base = (S.account.server || SERVER).replace(/\/+$/, '');
    const headers = { 'content-type': 'application/json', 'x-device': S.account.deviceId || 'mobile', 'x-device-name': encodeURIComponent('Mobile') };
    if (auth && S.account.token) headers.authorization = `Bearer ${S.account.token}`;
    const r = await fetch(`${base}${pathname}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(j.error || String(r.status)); e.status = r.status; throw e; }
    return j;
  }

  async function account(kind, p = {}) {
    try {
      if (kind === 'server') { S.account.server = String(p.server || SERVER).trim().replace(/\/+$/, ''); save(); return { ok: true, license: licenseInfo() }; }
      if (kind === 'signup' || kind === 'login') {
        const r = await srvCall(`/api/auth/${kind}`, { method: 'POST', auth: false, body: { email: p.email, password: p.password, name: p.name } });
        S.account.token = r.token;
        Object.assign(S.account, r.user, { checkedAt: Date.now() });
        save();
        return { ok: true, license: licenseInfo() };
      }
      if (kind === 'fib') {
        const r = await srvCall('/api/payment/fib', { method: 'POST', body: { sender: p.sender, note: p.note } });
        if (r.user) Object.assign(S.account, r.user, { checkedAt: Date.now() });
        save();
        return { ok: true, payment: r.payment, license: licenseInfo() };
      }
      if (kind === 'redeem') {
        const r = await srvCall('/api/license/redeem', { method: 'POST', body: { key: p.key } });
        Object.assign(S.account, r.user, { checkedAt: Date.now() });
        save();
        return { ok: true, added: r.added, license: licenseInfo() };
      }
      if (kind === 'refresh') {
        if (S.account.token) {
          const r = await srvCall('/api/me');
          Object.assign(S.account, r.user, { checkedAt: Date.now() });
          save();
        }
        return { ok: true, license: licenseInfo() };
      }
      if (kind === 'logout') {
        S.account.token = ''; S.account.proUntil = 0; S.account.fibPending = null;
        save();
        return { ok: true, license: licenseInfo() };
      }
    } catch (e) {
      return { error: e.message || 'network' };
    }
    return { error: 'other' };
  }

  function timerAct(name, payload = {}) {
    const now = Date.now();
    if (name === 'start' || name === 'toggle') {
      if (!S.active) {
        const task = payload.task || S.settings.lastTask || 'General';
        S.active = { id: uid('s'), name: `Session ${S.sessions.length + 1}`, task, mode: S.settings.timerMode, start: now, segments: [], cur: { t: 'focus', s: now, task }, marks: [] };
      } else if (S.active.cur && S.active.cur.t === 'focus') {
        S.active.segments.push({ ...S.active.cur, e: now });
        S.active.cur = { t: 'break', s: now, task: S.active.task };
      } else {
        if (S.active.cur) S.active.segments.push({ ...S.active.cur, e: now });
        S.active.cur = { t: 'focus', s: now, task: S.active.task };
      }
      save();
    } else if (name === 'end' && S.active) {
      if (S.active.cur) S.active.segments.push({ ...S.active.cur, e: now });
      S.sessions.push({ ...S.active, cur: null, end: now });
      S.active = null;
      save();
    } else if (name === 'setTask' && payload.task) {
      S.settings.lastTask = payload.task;
      if (!S.tasks.find((x) => x.name === payload.task)) S.tasks.push({ name: payload.task, color: S.tasks.length % 8, archived: false, used: now });
      if (S.active) {
        if (S.active.cur) { S.active.segments.push({ ...S.active.cur, e: now }); S.active.cur = { t: S.active.cur.t, s: now, task: payload.task }; }
        S.active.task = payload.task;
      }
      save();
    } else if (name === 'setMode' && payload.mode) {
      S.settings.timerMode = payload.mode;
      save();
    } else if (name === 'timestamp' && S.active) {
      S.active.marks = S.active.marks || [];
      S.active.marks.push({ at: now, task: S.active.task });
      save();
    }
  }

  window.api = {
    isMobile: true,
    getState: async () => publicState(),
    onState: (cb) => stateCbs.add(cb),
    onEvent: (cb) => eventCbs.add(cb),
    onNav: (cb) => navCbs.add(cb),
    onUpdate: (cb) => updCbs.add(cb),
    act: async (n, p) => timerAct(n, p),
    updateSettings: async (patch) => { S.settings = { ...S.settings, ...patch }; save(); return S.settings; },
    setLabel: async (k, n) => { if (n) S.labels[k] = n; else delete S.labels[k]; save(); },
    renameSession: async (id, n) => { const x = S.sessions.find((s) => s.id === id); if (x) { x.name = n; save(); } },
    deleteSession: async (id) => { S.sessions = S.sessions.filter((s) => s.id !== id); save(); },
    addTask: async (name) => { if (!S.tasks.find((x) => x.name === name)) S.tasks.push({ name, color: S.tasks.length % 8, archived: false, used: Date.now() }); save(); return name; },
    updateTask: async (name, patch) => { const x = S.tasks.find((t) => t.name === name); if (x) { Object.assign(x, patch); save(); } },
    upsert: async (coll, item) => {
      if (!COLLECTIONS.includes(coll)) return null;
      const id = item.id || uid(coll[0]);
      const i = S[coll].findIndex((x) => x.id === id);
      const next = i >= 0 ? { ...S[coll][i], ...item, id } : { created: Date.now(), ...item, id };
      if (i >= 0) S[coll][i] = next; else S[coll].push(next);
      save();
      return next;
    },
    upsertMany: async (coll, items) => { if (!COLLECTIONS.includes(coll)) return; for (const it of items) await window.api.upsert(coll, it); },
    remove: async (coll, id) => { if (!COLLECTIONS.includes(coll)) return; S[coll] = S[coll].filter((x) => x.id !== id); save(); },
    getNote: async (k) => S.notes[k] || '',
    saveNote: async (k, html) => { S.notes[k] = html; try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (_) { /* ignore */ } },
    appInfo: async () => ({ version: '2.4.0-mobile', data: 'local', engine: { rust: false, backend: 'Mobile WebView Engine' } }),
    account,
    accountToken: async () => (licenseInfo().active ? S.account.token : ''),
    getUpdateState: async () => ({ status: 'up-to-date', currentVersion: '2.4.0', latest: null }),
    checkUpdates: async () => ({ status: 'up-to-date', currentVersion: '2.4.0', latest: null }),
    installUpdate: async () => ({ ok: false }),
    markInboxRead: async (id) => { if (!S.inbox.readIds.includes(id)) { S.inbox.readIds.push(id); save(); } },
    markAllInboxRead: async () => { S.inbox.readIds = (S.inbox.items || []).map((x) => x.id); save(); },
    simplifyStroke: async (pts) => pts,
    gdriveStatus: async () => ({ connected: false, hasClientId: false }),
    gdriveConnect: async () => ({ error: 'Configure Google OAuth Client ID for mobile web' }),
    gdriveDisconnect: async () => ({ ok: true }),
    gdriveSync: async () => ({ error: 'Not connected' }),
    gdriveRestore: async () => ({ error: 'Not connected' }),
    exportSeminar: async (name, html) => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
      a.download = `${name || 'seminar'}.html`;
      a.click();
      return true;
    },
    pickDocs: (subjectId) => new Promise((resolve) => {
      const inp = document.createElement('input');
      inp.type = 'file'; inp.multiple = true; inp.accept = '.pdf,.txt,.md';
      inp.onchange = async () => {
        const ids = [];
        for (const f of inp.files || []) {
          const id = uid('d');
          const buf = await f.arrayBuffer();
          await putFile(id, buf);
          const isPdf = f.name.toLowerCase().endsWith('.pdf');
          S.docs.push({ id, name: f.name.replace(/\.[^.]+$/, ''), type: isPdf ? 'pdf' : 'text', subjectId: subjectId || null, status: 'ready', added: Date.now(), page: 1 });
          ids.push(id);
        }
        save();
        resolve(ids);
      };
      inp.click();
    }),
    importDocs: async () => [],
    docData: async (id) => {
      const d = S.docs.find((x) => x.id === id);
      const buf = await getFile(id);
      if (!d || !buf) return { error: 'Document not stored on this device.' };
      if (d.type === 'pdf') return { kind: 'pdf', data: new Uint8Array(buf) };
      return { kind: 'html', html: `<pre class="plain">${new TextDecoder().decode(buf).replace(/</g, '&lt;')}</pre>` };
    },
    retryDoc: async () => {},
    revealDoc: async () => {},
    openOriginal: async () => {},
    pathForFile: () => '',
    pickLaunchPath: async () => null,
    openLauncher: async () => {},
    hotkeyStatus: async () => ({}),
    pauseHotkeys: async () => {},
    resumeHotkeys: async () => ({}),
    exportCSV: async () => false,
    exportBackup: async () => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(S, null, 1)], { type: 'application/json' }));
      a.download = `planorwise-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      return true;
    },
    importBackup: async () => ({ ok: false }),
    openDataFolder: async () => {},
    openApp: () => {}, hideWidget: () => {}, setWidgetSize: () => {}, widgetHover: () => {},
    widgetDrag: () => {}, showWidget: () => {}, resetWidget: () => {}, widgetMenu: () => {}, quit: () => {},
  };
})();

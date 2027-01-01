'use strict';

const {
  app, BrowserWindow, ipcMain, Tray, Menu, nativeTheme, Notification, screen,
  powerMonitor, dialog, shell, protocol, net, globalShortcut, safeStorage,
} = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const crypto = require('crypto');
const { pathToFileURL } = require('url');
const { execFile, spawn } = require('child_process');
const I18N = require('./src/shared/i18n.js');
const rustEngine = require('./rust-bridge.js');
const createGDrive = require('./gdrive.js');

const t = (k, v) => I18N.t(k, v);

// Everything the windows load is served from app://bundle/ so ES modules and
// workers (pdf.js) behave like on a normal website.
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, codeCache: true } },
]);

const ROOT = __dirname;
const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const SERIES = 8;
const ASSETS = path.join(ROOT, 'assets');
const ICON = path.join(ASSETS, 'icon.ico');
const APP_URL = 'app://bundle/src/app/index.html';
const WIDGET_URL = 'app://bundle/src/widget.html';

const THEME_IDS = [
  'violet', 'glass', 'ocean', 'aurora', 'midnight', 'sunset', 'forest', 'rose', 'neon', 'paper', 'sand', 'mono', 'clear',
  'cyberpunk', 'dracula', 'nord', 'catppuccin', 'emerald', 'crimson', 'amber', 'espresso', 'matcha', 'sakura', 'arctic', 'lavender',
  'terracotta', 'cobalt', 'pistachio', 'plum', 'copper', 'turquoise', 'ochre', 'bubblegum', 'jade', 'graphite',
];
const MODES = ['stopwatch', 'countdown', 'pomodoro'];
const HOTKEY_ACTIONS = ['toggle', 'timestamp', 'widget', 'app', 'end'];
const COLLECTIONS = ['plans', 'decks', 'cards', 'maps', 'subjects', 'docs', 'highlights', 'drawings', 'seminars', 'notebook', 'launchers'];

const DEFAULT_SETTINGS = {
  language: 'en',
  appearance: 'dark',
  theme: 'violet',
  layout: 'stacked',
  dailyGoalHours: 6,
  maxSessionHours: 28,
  dayStartHour: 0,
  weekStartsOn: 1,
  timerMode: 'stopwatch',
  stopwatchTargetMin: 0,
  countdownMin: 45,
  skipSec: 900,
  pomodoro: { focusMin: 25, shortMin: 5, longMin: 15, longEvery: 4, autoStartFocus: false },
  sound: true,
  notifications: true,
  clock24: true,
  ambient: { sound: 'off', volume: 0.35, onlyFocus: true },
  eyeReminderMin: 0,
  opacity: 0.8,
  widgetScale: 1,
  alwaysOnTop: true,
  autoHideControls: false,
  compact: false,
  clickThrough: false,
  openAtLogin: false,
  ecoMode: true,
  autoCheckUpdates: true,
  appFontScale: 1,
  noteFontSize: 15,
  crosshair: 'off',
  gdriveClientId: '',
  gdriveAutoSync: false,
  hotkeys: { toggle: 'Ctrl+Alt+Space', timestamp: 'Ctrl+Alt+T', widget: 'Ctrl+Alt+W', app: 'Ctrl+Alt+O', end: 'Ctrl+Alt+E' },
  lastTask: '',
  nextSessionName: '',
  trayHintShown: false,
  // Online rooms (Supabase). The key is the project's public 'anon' key.
  online: { url: '', key: '', name: '', id: '', color: 0, rooms: [] },
};

let state = null;
let widget = null;
let mainWin = null;
let tray = null;
let saveTimer = null;
let lastBeatSave = 0;
let lastTip = '';
let quitting = false;
let widgetHover = false;
let hotkeyStatus = {};

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.setAppUserModelId('com.planorwise.app');
  app.on('second-instance', () => { showWidget(); openApp(); });
  app.whenReady().then(init);
  app.on('before-quit', onBeforeQuit);
  app.on('will-quit', () => { globalShortcut.unregisterAll(); rustEngine.stop(); });
  app.on('window-all-closed', () => { /* keep running in the tray */ });
}

function init() {
  rustEngine.start();
  registerProtocol();
  load();
  I18N.setLang(state.settings.language);
  nativeTheme.themeSource = state.settings.appearance === 'auto' ? 'system' : state.settings.appearance;
  Menu.setApplicationMenu(null);
  registerIpc();
  createWidget();
  createTray();
  registerHotkeys();
  powerMonitor.on('suspend', onSuspend);
  powerMonitor.on('resume', onResume);
  setInterval(tick, 1000);
  refreshAccount();
  setInterval(refreshAccount, 3 * HOUR);
  if (state.settings.autoCheckUpdates) {
    setTimeout(() => checkForUpdates(false), 6000);
    setInterval(() => { if (state.settings.autoCheckUpdates) checkForUpdates(false); }, 4 * HOUR);
  }
}

function registerProtocol() {
  protocol.handle('app', (req) => {
    const url = new URL(req.url);
    const rel = decodeURIComponent(url.pathname).replace(/^\/+/, '');
    const file = path.normalize(path.join(ROOT, rel));
    if (!file.startsWith(ROOT + path.sep)) return new Response('Forbidden', { status: 403 });
    return net.fetch(pathToFileURL(file).toString());
  });
}

/* ------------------------------------------------------------------ */
/* Persistence                                                         */
/* ------------------------------------------------------------------ */

function dataFile() { return path.join(app.getPath('userData'), 'planorwise-data.json'); }
function backupFile() { return path.join(app.getPath('userData'), 'planorwise-data.backup.json'); }

// The app used to be called "Focus Timer": bring its data over once.
function migrateOldData() {
  const file = dataFile();
  if (fs.existsSync(file)) return;
  const candidates = [
    path.join(app.getPath('userData'), 'focus-timer-data.json'),
    path.join(app.getPath('appData'), 'Focus Timer', 'focus-timer-data.json'),
    path.join(app.getPath('appData'), 'focus-timer', 'focus-timer-data.json'),
  ];
  const old = candidates.find((f) => fs.existsSync(f));
  if (!old) return;
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.copyFileSync(old, file);
  } catch (e) {
    console.error('Could not copy old data:', e);
  }
}
function libDir() { return path.join(app.getPath('userData'), 'library'); }

function readJSON(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (_) { return null; }
}

function validSession(s) {
  return s && typeof s.id === 'string' && Array.isArray(s.segments);
}

function uid(prefix) {
  return `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

function load() {
  migrateOldData();
  const file = dataFile();
  let raw = null;
  if (fs.existsSync(file)) {
    raw = readJSON(file);
    if (raw) {
      try { fs.copyFileSync(file, backupFile()); } catch (_) { /* ignore */ }
    } else {
      try { fs.copyFileSync(file, `${file}.corrupt-${Date.now()}`); } catch (_) { /* ignore */ }
      raw = readJSON(backupFile());
    }
  }
  state = fromRaw(raw || {});

  // The app closed or crashed while the timer ran: count only up to the
  // last heartbeat and leave the session paused.
  const a = state.active;
  if (a && a.cur) {
    const end = Math.min(Date.now(), Math.max(a.cur.s, state.heartbeat || a.cur.s));
    closeCur(a, end);
    freezeClocks(a, end);
    a.pausedReason = 'closed';
  }
  if (a) {
    if (a.pomo) a.pomo.since = null;
    if (a.cd) a.cd.since = null;
  }
}

// Builds a clean state object from saved JSON (also used for backups).
function fromRaw(raw) {
  const rs = raw.settings || {};
  // v1 → v2 migration
  if (!rs.timerMode && rs.pomodoro && rs.pomodoro.enabled) rs.timerMode = 'pomodoro';
  if (rs.widgetTheme && !rs.theme) rs.theme = rs.widgetTheme === 'light' ? 'paper' : 'violet';
  // v1's "auto-hide" meant something smaller; in v2 it hides the main buttons
  if (raw.settings && (raw.version || 1) < 2) rs.autoHideControls = false;
  const st = {
    version: 2,
    settings: sanitizeSettings(deepMerge(DEFAULT_SETTINGS, rs)),
    tasks: Array.isArray(raw.tasks) ? raw.tasks.filter((x) => x && typeof x.name === 'string') : [],
    sessions: Array.isArray(raw.sessions) ? raw.sessions.filter(validSession) : [],
    active: raw.active && Array.isArray(raw.active.segments) ? raw.active : null,
    labels: isPlainObject(raw.labels) ? raw.labels : {},
    notes: isPlainObject(raw.notes) ? raw.notes : {},
    widget: raw.widget || null,
    heartbeat: Number(raw.heartbeat) || 0,
    account: isPlainObject(raw.account) ? raw.account : {},
    gdrive: isPlainObject(raw.gdrive) ? raw.gdrive : {},
    inbox: isPlainObject(raw.inbox) ? {
      readIds: Array.isArray(raw.inbox.readIds) ? raw.inbox.readIds.slice(0, 200) : [],
      items: Array.isArray(raw.inbox.items) ? raw.inbox.items.slice(0, 60) : [],
    } : { readIds: [], items: [] },
  };
  for (const c of COLLECTIONS) st[c] = Array.isArray(raw[c]) ? raw[c].filter((x) => x && typeof x.id === 'string') : [];
  if (st.active && !st.active.mode) st.active.mode = st.active.pomo ? 'pomodoro' : 'stopwatch';
  for (const d of st.docs) if (d.status === 'converting') d.status = 'pending';

  const prev = state;
  state = st; // ensureTask works on the global
  const all = st.active ? st.sessions.concat([st.active]) : st.sessions;
  for (const s of all) {
    for (const g of s.segments) {
      if (!g.task) continue;
      const task = findTask(ensureTask(g.task, false));
      if (task) task.used = Math.max(task.used || 0, g.e || 0);
    }
  }
  state = prev;
  return st;
}

function saveNow() {
  clearTimeout(saveTimer);
  saveTimer = null;
  const file = dataFile();
  const tmp = `${file}.tmp`;
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(tmp, JSON.stringify(state));
    fs.renameSync(tmp, file);
  } catch (e) {
    console.error('Could not save data:', e);
  }
}

function save() {
  if (!saveTimer) {
    saveTimer = setTimeout(() => {
      saveTimer = null;
      const file = dataFile();
      const payload = JSON.stringify(state);
      rustEngine.atomicWrite(file, payload).catch((e) => {
        console.error('Rust save fallback:', e && e.message);
        saveNow();
      });
    }, 450);
  }
}

function commit() {
  save();
  sendState();
  updateTrayMenu();
}

// The widget only needs recent sessions; note texts are loaded on demand.
function stateFor(contents) {
  if (widget && !widget.isDestroyed() && contents === widget.webContents) {
    const since = Date.now() - 3 * 24 * HOUR;
    return {
      settings: state.settings,
      license: licenseInfo(),
      active: state.active,
      tasks: state.tasks,
      sessions: state.sessions.filter((s) => s.end > since),
    };
  }
  const { notes, account, gdrive, ...rest } = state;
  return { ...rest, license: licenseInfo(), gdrive: gdriveMgr ? gdriveMgr.status() : { connected: false } };
}

function sendState() {
  for (const w of [widget, mainWin]) {
    if (w && !w.isDestroyed()) w.webContents.send('state', stateFor(w.webContents));
  }
}

function broadcast(channel, payload) {
  for (const w of [widget, mainWin]) {
    if (w && !w.isDestroyed()) w.webContents.send(channel, payload);
  }
}

/* ------------------------------------------------------------------ */
/* Settings                                                            */
/* ------------------------------------------------------------------ */

function isPlainObject(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }

function deepMerge(base, over) {
  const out = { ...base };
  if (!isPlainObject(over)) return out;
  for (const k of Object.keys(over)) {
    const v = over[k];
    if (v === undefined) continue;
    out[k] = isPlainObject(v) && isPlainObject(base[k]) ? deepMerge(base[k], v) : v;
  }
  return out;
}

function num(v, lo, hi, def) {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : def;
}

function sanitizeSettings(s) {
  const d = DEFAULT_SETTINGS;
  s.language = ['en', 'ckb', 'ar'].includes(s.language) ? s.language : 'en';
  s.appearance = ['dark', 'light', 'auto'].includes(s.appearance) ? s.appearance : 'dark';
  s.theme = THEME_IDS.includes(s.theme) ? s.theme : 'violet';
  s.layout = s.layout === 'classic' ? 'classic' : 'stacked';
  s.appFontScale = num(s.appFontScale, 0.8, 1.5, 1);
  s.noteFontSize = Math.round(num(s.noteFontSize, 12, 26, 15));
  s.crosshair = ['off', 'dot', 'crosshair', 'ring', 'precision'].includes(s.crosshair) ? s.crosshair : 'off';
  s.gdriveClientId = typeof s.gdriveClientId === 'string' ? s.gdriveClientId.trim().slice(0, 200) : '';
  s.gdriveAutoSync = !!s.gdriveAutoSync;
  s.dailyGoalHours = num(s.dailyGoalHours, 0.25, 24, d.dailyGoalHours);
  s.maxSessionHours = num(s.maxSessionHours, 0, 500, d.maxSessionHours);
  s.dayStartHour = Math.round(num(s.dayStartHour, 0, 12, 0));
  s.weekStartsOn = Math.round(num(s.weekStartsOn, 0, 6, 1));
  s.timerMode = MODES.includes(s.timerMode) ? s.timerMode : 'stopwatch';
  s.stopwatchTargetMin = Math.round(num(s.stopwatchTargetMin, 0, 24 * 60, 0));
  s.countdownMin = num(s.countdownMin, 1, 24 * 60, 45);
  s.skipSec = Math.round(num(s.skipSec, 5, 3600, 900));
  const p = s.pomodoro;
  p.focusMin = num(p.focusMin, 1, 240, 25);
  p.shortMin = num(p.shortMin, 1, 120, 5);
  p.longMin = num(p.longMin, 1, 240, 15);
  p.longEvery = Math.round(num(p.longEvery, 1, 12, 4));
  p.autoStartFocus = !!p.autoStartFocus;
  delete p.enabled;
  const am = s.ambient;
  am.sound = ['off', 'white', 'pink', 'brown', 'rain'].includes(am.sound) ? am.sound : 'off';
  am.volume = num(am.volume, 0, 1, 0.35);
  am.onlyFocus = !!am.onlyFocus;
  s.eyeReminderMin = Math.round(num(s.eyeReminderMin, 0, 180, 0));
  s.opacity = num(s.opacity, 0, 1, d.opacity);
  s.widgetScale = num(s.widgetScale, 0.6, 1.8, 1);
  for (const k of ['sound', 'notifications', 'clock24', 'autoHideControls', 'alwaysOnTop', 'compact', 'clickThrough', 'openAtLogin', 'trayHintShown', 'ecoMode', 'autoCheckUpdates']) {
    s[k] = !!s[k];
  }
  const hk = {};
  for (const a of HOTKEY_ACTIONS) hk[a] = typeof s.hotkeys[a] === 'string' ? s.hotkeys[a].slice(0, 60) : '';
  s.hotkeys = hk;
  s.lastTask = normName(s.lastTask);
  s.nextSessionName = normName(s.nextSessionName);
  const on = isPlainObject(s.online) ? s.online : { ...d.online };
  on.url = typeof on.url === 'string' ? on.url.trim().replace(/\/+$/, '').slice(0, 300) : '';
  on.key = typeof on.key === 'string' ? on.key.trim().slice(0, 2000) : '';
  on.name = normName(on.name, 30);
  if (typeof on.id !== 'string' || !on.id) on.id = uid('u');
  on.color = Math.round(num(on.color, 0, 7, 0));
  on.rooms = (Array.isArray(on.rooms) ? on.rooms : []).filter((x) => x && typeof x.code === 'string').slice(0, 30)
    .map((x) => ({ code: x.code.slice(0, 40), name: String(x.name || '').slice(0, 60), at: Number(x.at) || 0 }));
  s.online = on;
  delete s.widgetTheme;
  return s;
}

function updateSettings(patch) {
  const before = state.settings;
  const next = sanitizeSettings(deepMerge(before, patch));
  state.settings = next;
  const a = state.active;
  const now = Date.now();
  if (a && before.timerMode !== next.timerMode) setMode(a, next.timerMode, now);
  if (a && a.mode === 'stopwatch' && before.stopwatchTargetMin !== next.stopwatchTargetMin) {
    a.target = next.stopwatchTargetMin * MIN;
    a.targetHit = a.target > 0 && focusMs(a, now) >= a.target;
  }
  if (before.language !== next.language) I18N.setLang(next.language);
  if (before.appearance !== next.appearance) nativeTheme.themeSource = next.appearance === 'auto' ? 'system' : next.appearance;
  if (widget && !widget.isDestroyed()) {
    if (before.alwaysOnTop !== next.alwaysOnTop) widget.setAlwaysOnTop(next.alwaysOnTop, 'floating');
    if (before.clickThrough !== next.clickThrough) applyMouse();
  }
  if (before.openAtLogin !== next.openAtLogin) applyLoginItem();
  if (JSON.stringify(before.hotkeys) !== JSON.stringify(next.hotkeys)) registerHotkeys();
  commit();
  return next;
}

function applyLoginItem() {
  const openAtLogin = !!state.settings.openAtLogin;
  try {
    if (app.isPackaged) app.setLoginItemSettings({ openAtLogin });
    else app.setLoginItemSettings({ openAtLogin, path: process.execPath, args: [`"${app.getAppPath()}"`] });
  } catch (e) {
    console.error('Could not change the start-with-Windows setting:', e);
  }
}

/* ------------------------------------------------------------------ */
/* Tasks                                                               */
/* ------------------------------------------------------------------ */

function normName(s, max = 60) {
  return String(s || '').replace(/\s+/g, ' ').trim().slice(0, max);
}

function findTask(name) {
  if (!name) return null;
  const n = String(name).toLowerCase();
  return state.tasks.find((x) => x.name.toLowerCase() === n) || null;
}

function pickColor() {
  const counts = new Array(SERIES).fill(0);
  for (const x of state.tasks) if (!x.archived) counts[x.color % SERIES]++;
  let best = 0;
  for (let i = 1; i < SERIES; i++) if (counts[i] < counts[best]) best = i;
  return best;
}

function ensureTask(name, touch = true) {
  const n = normName(name);
  if (!n) return null;
  let task = findTask(n);
  if (!task) {
    task = { name: n, color: pickColor(), archived: false, used: 0 };
    state.tasks.push(task);
  }
  if (touch) {
    task.archived = false;
    task.used = Date.now();
  }
  return task.name;
}

function renameTask(task, newName) {
  const other = findTask(newName);
  const old = task.name;
  let final = newName;
  if (other && other !== task) {
    final = other.name;
    other.used = Math.max(other.used || 0, task.used || 0);
    state.tasks = state.tasks.filter((x) => x !== task);
  } else {
    task.name = newName;
  }
  const fix = (g) => { if (g && g.task === old) g.task = final; };
  for (const s of state.sessions) s.segments.forEach(fix);
  const a = state.active;
  if (a) {
    a.segments.forEach(fix);
    fix(a.cur);
    if (a.task === old) a.task = final;
  }
  for (const p of state.plans) if (p.task === old) p.task = final;
  if (state.settings.lastTask === old) state.settings.lastTask = final;
}

function updateTask(name, patch) {
  const task = findTask(name);
  if (!task) return;
  if (Number.isInteger(patch.color)) task.color = Math.max(0, Math.min(SERIES - 1, patch.color));
  if (typeof patch.archived === 'boolean') task.archived = patch.archived;
  if (typeof patch.name === 'string') {
    const n = normName(patch.name);
    if (n && n !== task.name) renameTask(task, n);
  }
}

/* ------------------------------------------------------------------ */
/* Timer engine                                                        */
/*                                                                     */
/* A session is a list of segments {t:'focus'|'break', s, e, task}.    */
/* `cur` is the open segment (null = paused). Countdowns are stored as */
/* {remaining, since}: they run while `since` is set.                  */
/* ------------------------------------------------------------------ */

function focusMs(a, now) {
  let ms = 0;
  for (const g of a.segments) if (g.t === 'focus') ms += g.e - g.s;
  if (a.cur && a.cur.t === 'focus') ms += now - a.cur.s;
  return ms;
}

function closeCur(a, now) {
  if (!a.cur) return;
  if (now - a.cur.s >= 1000) a.segments.push({ t: a.cur.t, s: a.cur.s, e: now, task: a.cur.task });
  a.cur = null;
}

function openCur(a, type, now) {
  a.cur = { t: type, s: now, task: a.task };
  a.pausedReason = null;
}

const left = (c, now) => (c.since != null ? c.remaining - (now - c.since) : c.remaining);

function freeze(c, now) {
  if (c && c.since != null) {
    c.remaining = Math.max(0, left(c, now));
    c.since = null;
  }
}

function freezeClocks(a, now) {
  freeze(a.pomo, now);
  freeze(a.cd, now);
}

function pomoMs(phase) {
  const p = state.settings.pomodoro;
  return (phase === 'focus' ? p.focusMin : phase === 'long' ? p.longMin : p.shortMin) * MIN;
}

function newPomo(phase, now, done) {
  const ready = phase === 'ready';
  const ms = ready ? 0 : pomoMs(phase);
  return { phase, total: ms, remaining: ms, since: ready ? null : now, done: done || 0 };
}

function setMode(a, mode, now) {
  a.mode = MODES.includes(mode) ? mode : 'stopwatch';
  const focusing = !!(a.cur && a.cur.t === 'focus');
  a.pomo = a.mode === 'pomodoro' ? newPomo(focusing ? 'focus' : 'ready', now, 0) : null;
  if (a.mode === 'countdown') {
    const ms = state.settings.countdownMin * MIN;
    a.cd = { total: ms, remaining: ms, since: focusing ? now : null };
  } else {
    a.cd = null;
  }
  a.target = a.mode === 'stopwatch' ? state.settings.stopwatchTargetMin * MIN : 0;
  a.targetHit = a.target > 0 && focusMs(a, now) >= a.target;
}

function defaultSessionName() {
  return t('sessionN', { n: state.sessions.length + 1 });
}

function startSession(now, opts = {}) {
  const s = state.settings;
  const task = ensureTask(opts.task || s.lastTask) || ensureTask(t('task.general'));
  const a = {
    id: uid('s'),
    name: normName(opts.name || s.nextSessionName) || defaultSessionName(),
    start: now,
    segments: [],
    marks: [],
    cur: null,
    task,
    pomodoros: 0,
  };
  state.active = a;
  s.nextSessionName = '';
  s.lastTask = task;
  openCur(a, 'focus', now);
  setMode(a, opts.mode || s.timerMode, now);
  if (opts.launch !== false) openAutoLaunchers();
  return a;
}

function endSession(now) {
  const a = state.active;
  if (!a) return null;
  closeCur(a, now);
  freezeClocks(a, now);
  state.active = null;
  if (!a.segments.length) return { name: a.name, focus: 0, discarded: true };
  const focus = focusMs(a, now);
  state.sessions.push({
    id: a.id,
    name: a.name,
    start: a.segments[0].s,
    end: a.segments[a.segments.length - 1].e,
    pomodoros: a.pomodoros || 0,
    mode: a.mode,
    marks: a.marks || [],
    segments: a.segments,
  });
  return { name: a.name, focus };
}

function takeBreak(a, now) {
  closeCur(a, now);
  openCur(a, 'break', now);
  if (a.pomo && a.pomo.phase === 'focus') freeze(a.pomo, now);
  freeze(a.cd, now);
}

function resume(a, now) {
  closeCur(a, now);
  openCur(a, 'focus', now);
  if (a.mode === 'pomodoro') {
    if (!a.pomo || a.pomo.phase !== 'focus') a.pomo = newPomo('focus', now, a.pomo ? a.pomo.done : 0);
    else if (a.pomo.since == null) a.pomo.since = now;
  }
  if (a.cd && a.cd.since == null) a.cd.since = now;
}

// Rewind / forward buttons. Countdowns move their remaining time; the
// stopwatch adds focus time before the session start, or removes the most
// recent focus time.
function skip(dir) {
  const a = state.active;
  if (!a) return;
  const now = Date.now();
  const step = state.settings.skipSec * 1000;
  const clock = a.mode === 'countdown' ? a.cd : a.mode === 'pomodoro' && a.pomo && a.pomo.phase !== 'ready' ? a.pomo : null;
  if (clock) {
    const running = clock.since != null;
    const rem = Math.max(0, left(clock, now) + (dir < 0 ? step : -step));
    clock.remaining = rem;
    clock.total = Math.max(clock.total || 0, rem);
    clock.since = running ? now : null;
    return;
  }
  if (dir > 0) {
    const first = a.segments.length ? a.segments[0].s : a.cur ? a.cur.s : now;
    a.segments.unshift({ t: 'focus', s: first - step, e: first, task: a.task, manual: true });
    a.start = Math.min(a.start, first - step);
  } else {
    let rest = step;
    if (a.cur && a.cur.t === 'focus') {
      const take = Math.min(rest, now - a.cur.s);
      a.cur.s += take;
      rest -= take;
    }
    for (let i = a.segments.length - 1; i >= 0 && rest > 0; i--) {
      const g = a.segments[i];
      if (g.t !== 'focus') continue;
      const take = Math.min(rest, g.e - g.s);
      g.e -= take;
      rest -= take;
      if (g.e - g.s < 1000) a.segments.splice(i, 1);
    }
  }
  if (a.target) a.targetHit = focusMs(a, now) >= a.target;
}

function addTimestamp() {
  const a = state.active;
  if (!a) return null;
  const now = Date.now();
  a.marks = a.marks || [];
  const mark = { t: now, focus: focusMs(a, now), task: a.task, label: '' };
  a.marks.push(mark);
  broadcast('event', { type: 'timestamp', focus: mark.focus });
  return mark;
}

function act(name, p = {}) {
  // Planorwise needs an active Pro subscription.
  // (you can always pause or end what is already running)
  if (!licenseInfo().active && name !== 'end' && name !== 'break') { openApp('account'); return { locked: true }; }
  const now = Date.now();
  const s = state.settings;
  const a = state.active;
  let result = null;
  switch (name) {
    case 'start':
      if (a) resume(a, now); else startSession(now, p);
      break;
    case 'toggle':
      if (!a) startSession(now, p);
      else if (a.cur && a.cur.t === 'focus') takeBreak(a, now);
      else resume(a, now);
      break;
    case 'break':
      if (a && a.cur && a.cur.t === 'focus') takeBreak(a, now);
      break;
    case 'resume':
      if (a) resume(a, now); else startSession(now, p);
      break;
    case 'end':
      result = endSession(now);
      if (result && !result.discarded) broadcast('event', { type: 'saved', ...result });
      break;
    case 'skip':
      skip(p.dir < 0 ? -1 : 1);
      break;
    case 'timestamp':
      result = addTimestamp();
      break;
    case 'setMode':
      if (MODES.includes(p.mode)) {
        s.timerMode = p.mode;
        if (a) setMode(a, p.mode, now);
      }
      break;
    case 'setTask': {
      const task = ensureTask(p.task);
      if (!task) break;
      s.lastTask = task;
      if (a && a.task !== task) {
        a.task = task;
        if (a.cur) {
          const type = a.cur.t;
          closeCur(a, now);
          openCur(a, type, now);
        }
      }
      break;
    }
    case 'setSessionName': {
      const n = normName(p.name);
      if (a) a.name = n || a.name; else s.nextSessionName = n;
      break;
    }
    default:
      return null;
  }
  commit();
  return result;
}

function phaseDone(a, at) {
  const p = state.settings.pomodoro;
  const phase = a.pomo.phase;
  if (phase === 'focus') {
    a.pomodoros = (a.pomodoros || 0) + 1;
    const done = a.pomo.done + 1;
    const long = done % p.longEvery === 0;
    closeCur(a, at);
    openCur(a, 'break', at);
    a.pomo = newPomo(long ? 'long' : 'short', at, done);
    notify(t('n.pomoDone', { n: done }), t(long ? 'n.takeLong' : 'n.takeShort', { n: long ? p.longMin : p.shortMin }), 'break');
  } else if (phase === 'short' || phase === 'long') {
    if (p.autoStartFocus) {
      closeCur(a, at);
      openCur(a, 'focus', at);
      a.pomo = newPomo('focus', at, a.pomo.done);
      notify(t('n.breakOver'), t('n.backToFocus'), 'focus');
    } else {
      a.pomo = { ...a.pomo, phase: 'ready', remaining: 0, since: null };
      notify(t('n.breakOver'), t('n.pressResume'), 'focus');
    }
  }
}

function autoRestart(a, at) {
  const { name, task, mode } = a;
  const hours = state.settings.maxSessionHours;
  const pomo = a.pomo;
  endSession(at);
  const b = startSession(at, { name, task, mode, launch: false });
  if (pomo) {
    b.pomo = pomo;
    if (pomo.phase === 'focus') pomo.since = at;
  }
  broadcast('event', { type: 'saved', name, focus: hours * HOUR });
  notify(t('n.sessionDone'), t('n.sessionRestarted', { n: hours, name }), 'focus');
}

function tick() {
  const now = Date.now();
  const a = state.active;
  if (a) {
    state.heartbeat = now;
    let changed = false;
    for (let i = 0; i < 6 && a.pomo && a.pomo.since != null; i++) {
      const endAt = a.pomo.since + a.pomo.remaining;
      if (endAt > now) break;
      phaseDone(a, endAt);
      changed = true;
    }
    if (a.cd && a.cd.since != null && left(a.cd, now) <= 0) {
      const at = a.cd.since + a.cd.remaining;
      const name = a.name;
      const res = endSession(at);
      notify(t('n.timeUp'), t('n.countdownDone', { name }), 'break');
      if (res && !res.discarded) broadcast('event', { type: 'saved', ...res });
      commit();
      updateTrayTip(now);
      return;
    }
    if (a.mode === 'stopwatch' && a.target > 0 && !a.targetHit && focusMs(a, now) >= a.target) {
      a.targetHit = true;
      notify(t('n.targetHit'), t('n.targetHitBody', { d: fmtDurMain(a.target) }), 'focus');
      changed = true;
    }
    const max = state.settings.maxSessionHours * HOUR;
    if (max > 0 && a.mode !== 'countdown' && a.cur && a.cur.t === 'focus') {
      const f = focusMs(a, now);
      if (f >= max) {
        autoRestart(a, now - (f - max));
        changed = true;
      }
    }
    const eye = state.settings.eyeReminderMin * MIN;
    const cur = state.active && state.active.cur;
    if (eye > 0 && cur && cur.t === 'focus') {
      const since = Math.max(cur.s, state.active.lastEye || 0);
      if (now - since >= eye) {
        state.active.lastEye = now;
        notify(t('n.eyes'), t('n.eyesBody'), 'info');
      }
    }
    if (changed) commit();
    else if (now - lastBeatSave > 30000) { lastBeatSave = now; save(); }
  }
  updateTrayTip(now);
}

function fmtDurMain(ms) {
  const m = Math.round(ms / MIN);
  const h = Math.floor(m / 60);
  const mm = m % 60;
  const H = t('dur.h');
  const M = t('dur.m');
  if (h && mm) return `${h}${H} ${mm}${M}`;
  if (h) return `${h}${H}`;
  return `${mm}${M}`;
}

function onSuspend() {
  const a = state.active;
  if (a && a.cur) {
    const now = Date.now();
    closeCur(a, now);
    freezeClocks(a, now);
    a.pausedReason = 'sleep';
    commit();
    saveNow();
  }
}

function onResume() {
  refreshAccount();
  if (state.active && state.active.pausedReason === 'sleep') notify(t('n.paused'), t('n.pausedSleep'), 'info');
}

function onBeforeQuit() {
  quitting = true;
  const a = state && state.active;
  if (a && a.cur) {
    const now = Date.now();
    closeCur(a, now);
    freezeClocks(a, now);
    a.pausedReason = 'closed';
  }
  if (state) saveNow();
}

function notify(title, body, chime) {
  if (chime) broadcast('event', { type: 'chime', kind: chime });
  if (state.settings.notifications && Notification.isSupported()) {
    new Notification({ title, body, silent: true, icon: path.join(ASSETS, 'icon-64.png') }).show();
  }
}

/* ------------------------------------------------------------------ */
/* Collections (plans, flashcards, documents, notes, launchers)        */
/* ------------------------------------------------------------------ */

const DOC_FIELDS = ['name', 'page', 'pages', 'opened', 'studyMs', 'zoom', 'subjectId', 'done', 'order'];

function upsert(coll, item) {
  if (!COLLECTIONS.includes(coll) || !isPlainObject(item)) return null;
  const list = state[coll];
  const id = typeof item.id === 'string' && item.id ? item.id : uid(coll[0]);
  const i = list.findIndex((x) => x.id === id);
  if (coll === 'docs') {
    if (i < 0) return null;
    for (const k of DOC_FIELDS) if (k in item) list[i][k] = item[k];
    return list[i];
  }
  const next = i >= 0 ? { ...list[i], ...item, id } : { created: Date.now(), ...item, id };
  if (i >= 0) list[i] = next; else list.push(next);
  if (coll === 'plans' && next.task) ensureTask(next.task, false);
  return next;
}

function removeItem(coll, id) {
  if (!COLLECTIONS.includes(coll)) return;
  state[coll] = state[coll].filter((x) => x.id !== id);
  if (coll === 'decks') state.cards = state.cards.filter((c) => c.deckId !== id);
  if (coll === 'notebook') delete state.notes[`nb:${id}`];
  // deleting a subject keeps its lectures; they move to 'Other documents'
  if (coll === 'subjects') for (const d of state.docs) if (d.subjectId === id) d.subjectId = null;
  if (coll === 'docs') {
    state.highlights = state.highlights.filter((h) => h.docId !== id);
    state.drawings = state.drawings.filter((d) => d.id !== id);
    delete state.notes[id];
    for (const ext of ['.pdf', '.html']) {
      try { fs.unlinkSync(path.join(libDir(), id + ext)); } catch (_) { /* not there */ }
    }
  }
}

/* ---------- documents ---------- */

const DOC_TYPES = {
  pdf: 'pdf', docx: 'word', doc: 'word', rtf: 'word', odt: 'word',
  pptx: 'ppt', ppt: 'ppt', ppsx: 'ppt', odp: 'ppt', txt: 'text', md: 'text',
};

const CONVERT_PS1 = `param([string]$In, [string]$Out, [string]$Kind)
$ErrorActionPreference = 'Stop'
if ($Kind -eq 'ppt') {
  $app = New-Object -ComObject PowerPoint.Application
  $p = $app.Presentations.Open($In, -1, 0, 0)
  try { $p.SaveAs($Out, 32) } finally { $p.Close() }
  if ($app.Presentations.Count -eq 0) { $app.Quit() }
} else {
  $app = New-Object -ComObject Word.Application
  $app.Visible = $false
  $app.DisplayAlerts = 0
  $d = $app.Documents.Open($In, $false, $true)
  try { $d.ExportAsFixedFormat($Out, 17) } finally { $d.Close(0) }
  if ($app.Documents.Count -eq 0) { $app.Quit() }
}
[System.GC]::Collect()
`;

function officeToPdf(src, out, type) {
  return new Promise((resolve, reject) => {
    const ps = path.join(os.tmpdir(), 'planorwise-convert.ps1');
    try { fs.writeFileSync(ps, CONVERT_PS1, 'utf8'); } catch (e) { reject(e); return; }
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', ps, '-In', src, '-Out', out, '-Kind', type],
      { timeout: 180000, windowsHide: true },
      (err, _stdout, stderr) => {
        if (!err && fs.existsSync(out)) resolve();
        else reject(new Error(String(stderr || (err && err.message) || 'Conversion failed').trim().split('\n')[0]));
      },
    );
  });
}

async function importDocs(paths, subjectId) {
  const subject = state.subjects.some((x) => x.id === subjectId) ? subjectId : null;
  const ids = [];
  for (const p of paths || []) {
    if (typeof p !== 'string') continue;
    const ext = path.extname(p).slice(1).toLowerCase();
    const type = DOC_TYPES[ext];
    if (!type || !fs.existsSync(p)) continue;
    const existing = state.docs.find((d) => d.src === p);
    if (existing) {
      if (subject && !existing.subjectId) existing.subjectId = subject;
      ids.push(existing.id);
      continue;
    }
    const doc = {
      id: uid('d'), name: path.basename(p, path.extname(p)), src: p, ext, type,
      kind: null, file: null, status: 'converting', added: Date.now(), opened: 0, page: 1, pages: 0, studyMs: 0,
      subjectId: subject, done: false, order: Date.now() + ids.length,
    };
    state.docs.push(doc);
    ids.push(doc.id);
    commit();
    prepareDoc(doc);
  }
  return ids;
}

async function prepareDoc(doc) {
  doc.status = 'converting';
  doc.error = '';
  commit();
  try {
    if (!fs.existsSync(doc.src)) throw new Error('missing');
    if (doc.type === 'pdf') {
      doc.kind = 'pdf';
      doc.file = doc.src;
    } else if (doc.type === 'text') {
      doc.kind = 'html';
    } else {
      fs.mkdirSync(libDir(), { recursive: true });
      const out = path.join(libDir(), `${doc.id}.pdf`);
      try {
        await officeToPdf(doc.src, out, doc.type);
        doc.kind = 'pdf';
        doc.file = out;
      } catch (e) {
        // No Office (or it failed): show a simplified version instead.
        if (doc.ext === 'docx' || doc.ext === 'pptx') {
          doc.kind = 'html';
          doc.simple = true;
        } else {
          throw e;
        }
      }
    }
    doc.status = 'ready';
  } catch (e) {
    doc.status = 'error';
    doc.error = e.message === 'missing' ? 'missing' : String(e.message || e).slice(0, 300);
  }
  commit();
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

async function pptxToHtml(file) {
  const JSZip = require('jszip');
  const zip = await JSZip.loadAsync(await fs.promises.readFile(file));
  const n = (name) => Number((name.match(/(\d+)\.xml$/) || [0, 0])[1]);
  const slides = Object.keys(zip.files).filter((x) => /^ppt\/slides\/slide\d+\.xml$/.test(x)).sort((a, b) => n(a) - n(b));
  const mimes = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', bmp: 'image/bmp' };
  let html = '';
  for (let i = 0; i < slides.length; i++) {
    const xml = await zip.file(slides[i]).async('string');
    const paras = xml.split(/<a:p>|<a:p\s/).slice(1)
      .map((p) => [...p.matchAll(/<a:t(?:\s[^>]*)?>([^<]*)<\/a:t>/g)].map((m) => m[1]).join(''))
      .filter((x) => x.trim());
    const relName = slides[i].replace('slides/', 'slides/_rels/') + '.rels';
    const rels = zip.file(relName) ? await zip.file(relName).async('string') : '';
    const imgs = [];
    for (const m of rels.matchAll(/Target="\.\.\/media\/([^"]+)"/g)) {
      const ext = m[1].split('.').pop().toLowerCase();
      const f = zip.file(`ppt/media/${m[1]}`);
      if (f && mimes[ext] && imgs.length < 4) imgs.push(`data:${mimes[ext]};base64,${await f.async('base64')}`);
    }
    // <a:t> text is already XML-escaped, so it is safe inside HTML.
    html += `<section class="slide"><span class="slide-no">${i + 1}</span>${paras.map((p, j) => (j === 0 ? `<h2>${p}</h2>` : `<p>${p}</p>`)).join('')}`
      + `${imgs.length ? `<div class="slide-imgs">${imgs.map((s) => `<img src="${s}" alt="">`).join('')}</div>` : ''}</section>`;
  }
  return html || '<p></p>';
}

async function docData(id) {
  const doc = state.docs.find((d) => d.id === id);
  if (!doc || doc.status !== 'ready') return { error: 'notready' };
  try {
    if (doc.kind === 'pdf') {
      const buf = await fs.promises.readFile(doc.file);
      return { kind: 'pdf', data: new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength) };
    }
    if (doc.type === 'text') {
      const text = await fs.promises.readFile(doc.src, 'utf8');
      return { kind: 'html', html: `<pre class="plain">${escapeHtml(text)}</pre>` };
    }
    if (doc.ext === 'docx') {
      const mammoth = require('mammoth');
      const r = await mammoth.convertToHtml({ path: doc.src });
      return { kind: 'html', html: r.value };
    }
    if (doc.ext === 'pptx') return { kind: 'html', html: await pptxToHtml(doc.src) };
    return { error: 'unsupported' };
  } catch (e) {
    return { error: String(e.message || e) };
  }
}

/* ---------- quick launch ---------- */

function openLauncher(l) {
  if (!l || typeof l.target !== 'string') return;
  if (/^https?:\/\//i.test(l.target)) shell.openExternal(l.target);
  else if (/^[a-z][a-z0-9+.-]*:/i.test(l.target) && !/^[a-z]:\\/i.test(l.target)) shell.openExternal(l.target);
  else shell.openPath(l.target);
}

function openAutoLaunchers() {
  for (const l of state.launchers) if (l.auto) openLauncher(l);
}

/* ---------- hotkeys ---------- */

function registerHotkeys() {
  globalShortcut.unregisterAll();
  hotkeyStatus = {};
  for (const action of HOTKEY_ACTIONS) {
    const acc = state.settings.hotkeys[action];
    if (!acc) continue;
    try {
      hotkeyStatus[action] = globalShortcut.register(acc, () => runHotkey(action));
    } catch (_) {
      hotkeyStatus[action] = false;
    }
  }
}

function runHotkey(action) {
  if (action === 'toggle') act('toggle');
  else if (action === 'timestamp') act('timestamp');
  else if (action === 'widget') toggleWidget();
  else if (action === 'app') openApp();
  else if (action === 'end') act('end');
}

/* ------------------------------------------------------------------ */
/* Windows                                                             */
/* ------------------------------------------------------------------ */

const webPreferences = {
  preload: path.join(ROOT, 'preload.js'),
  contextIsolation: true,
  nodeIntegration: false,
  sandbox: true,
};

function onSomeDisplay(p) {
  if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return false;
  return screen.getAllDisplays().some(({ workArea: w }) =>
    p.x + 60 >= w.x && p.x + 60 <= w.x + w.width && p.y + 40 >= w.y && p.y + 40 <= w.y + w.height);
}

function defaultWidgetPos() {
  const w = screen.getPrimaryDisplay().workArea;
  return { x: w.x + w.width - 500, y: w.y + 16 };
}

function createWidget() {
  const s = state.settings;
  const pos = onSomeDisplay(state.widget) ? state.widget : defaultWidgetPos();
  widget = new BrowserWindow({
    x: pos.x,
    y: pos.y,
    width: 480,
    height: 260,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    hasShadow: false,
    resizable: false,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: s.alwaysOnTop,
    show: false,
    title: 'Planorwise',
    icon: ICON,
    webPreferences: { ...webPreferences, backgroundThrottling: false, autoplayPolicy: 'no-user-gesture-required' },
  });
  if (s.alwaysOnTop) widget.setAlwaysOnTop(true, 'floating');
  widget.loadURL(WIDGET_URL);
  widget.once('ready-to-show', () => {
    widget.showInactive();
    applyMouse();
    updateTrayMenu();
  });
  widget.on('moved', () => {
    const b = widget.getBounds();
    state.widget = { x: b.x, y: b.y };
    save();
  });
  widget.on('close', (e) => {
    if (!quitting) {
      e.preventDefault();
      hideWidget();
    }
  });
}

// The window is a little bigger than the card (room for its shadow); the
// empty margin lets clicks through to whatever is behind it.
function applyMouse() {
  if (!widget || widget.isDestroyed()) return;
  widget.setIgnoreMouseEvents(state.settings.clickThrough || !widgetHover, { forward: true });
}

function resizeWidget(size) {
  if (!widget || widget.isDestroyed() || !size || drag) return;
  const w = Math.max(60, Math.min(1600, Math.ceil(Number(size.w) || 0)));
  const h = Math.max(30, Math.min(1600, Math.ceil(Number(size.h) || 0)));
  const b = widget.getBounds();
  if (b.width !== w || b.height !== h) widget.setBounds({ x: b.x, y: b.y, width: w, height: h });
}

// Dragging is done here (not with CSS drag regions) so hover detection and
// click-through keep working: follow the cursor until the mouse is released.
let drag = null;
function dragWidget(on) {
  if (drag) { clearInterval(drag.timer); clearTimeout(drag.safety); drag = null; }
  if (!widget || widget.isDestroyed()) return;
  if (!on) {
    const b = widget.getBounds();
    state.widget = { x: b.x, y: b.y };
    save();
    return;
  }
  const c0 = screen.getCursorScreenPoint();
  const b0 = widget.getBounds();
  drag = {
    timer: setInterval(() => {
      if (!widget || widget.isDestroyed()) return;
      const c = screen.getCursorScreenPoint();
      widget.setBounds({ x: b0.x + c.x - c0.x, y: b0.y + c.y - c0.y, width: b0.width, height: b0.height });
    }, 12),
    safety: setTimeout(() => dragWidget(false), 60000),
  };
}

function showWidget() {
  if (!widget || widget.isDestroyed()) createWidget();
  else widget.showInactive();
  updateTrayMenu();
}

function hideWidget() {
  if (!widget || widget.isDestroyed()) return;
  widget.hide();
  if (!state.settings.trayHintShown) {
    state.settings.trayHintShown = true;
    notify(t('n.stillRunning'), t('n.trayHint'));
    save();
  }
  updateTrayMenu();
}

function toggleWidget() {
  if (widget && !widget.isDestroyed() && widget.isVisible()) hideWidget();
  else showWidget();
}

function resetWidgetPos() {
  const p = defaultWidgetPos();
  state.widget = p;
  if (widget && !widget.isDestroyed()) {
    widget.setBounds({ ...widget.getBounds(), x: p.x, y: p.y });
    widget.showInactive();
  }
  save();
}

function openApp(section) {
  const sec = typeof section === 'string' ? section : '';
  if (mainWin && !mainWin.isDestroyed()) {
    if (mainWin.isMinimized()) mainWin.restore();
    mainWin.show();
    mainWin.focus();
    if (sec) mainWin.webContents.send('nav', sec);
    return;
  }
  const dark = nativeTheme.shouldUseDarkColors;
  mainWin = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 900,
    minHeight: 600,
    show: false,
    title: 'Planorwise',
    icon: ICON,
    backgroundColor: dark ? '#0b0b10' : '#f6f5f2',
    webPreferences,
  });
  mainWin.removeMenu();
  mainWin.loadURL(sec ? `${APP_URL}#${sec}` : APP_URL);
  mainWin.once('ready-to-show', () => mainWin.show());
  mainWin.on('closed', () => { mainWin = null; });
  // Links inside documents open in the normal browser.
  mainWin.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  mainWin.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('app://bundle/')) {
      e.preventDefault();
      if (/^https?:/i.test(url)) shell.openExternal(url);
    }
  });
}

/* ------------------------------------------------------------------ */
/* Tray & menus                                                        */
/* ------------------------------------------------------------------ */

function createTray() {
  tray = new Tray(ICON);
  tray.setToolTip('Planorwise');
  tray.on('click', toggleWidget);
  tray.on('double-click', () => openApp());
  updateTrayMenu();
}

function modeItems() {
  return MODES.map((m) => ({
    label: t(`mode.${m}`),
    type: 'radio',
    checked: state.settings.timerMode === m,
    click: () => act('setMode', { mode: m }),
  }));
}

function updateTrayMenu() {
  if (!tray) return;
  const a = state.active;
  const focusing = a && a.cur && a.cur.t === 'focus';
  const visible = widget && !widget.isDestroyed() && widget.isVisible();
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: t(visible ? 'tray.hideWidget' : 'tray.showWidget'), click: toggleWidget },
    { label: t('tray.openApp'), click: () => openApp() },
    { type: 'separator' },
    { label: t(!a ? 'act.start' : focusing ? 'act.break' : 'act.resume'), click: () => act('toggle') },
    { label: t('act.timestamp'), enabled: !!a, click: () => act('timestamp') },
    { label: t('act.end'), enabled: !!a, click: () => act('end') },
    { label: t('timer.mode'), submenu: modeItems() },
    { type: 'separator' },
    { label: t('set.lock'), type: 'checkbox', checked: state.settings.clickThrough, click: (i) => updateSettings({ clickThrough: i.checked }) },
    { label: t('tray.resetPos'), click: resetWidgetPos },
    { label: t('nav.settings'), click: () => openApp('settings') },
    { type: 'separator' },
    { label: t('tray.quit'), click: () => { quitting = true; app.quit(); } },
  ]));
}

function widgetMenu() {
  const s = state.settings;
  const a = state.active;
  Menu.buildFromTemplate([
    { label: t('timer.mode'), submenu: modeItems() },
    {
      label: t('set.theme'),
      submenu: THEME_IDS.map((id) => ({
        label: t(`theme.${id}`), type: 'radio', checked: s.theme === id, click: () => updateSettings({ theme: id }),
      })),
    },
    {
      label: t('set.layout'),
      submenu: ['stacked', 'classic'].map((l) => ({
        label: t(`layout.${l}`), type: 'radio', checked: s.layout === l, click: () => updateSettings({ layout: l }),
      })),
    },
    { label: t('set.compact'), type: 'checkbox', checked: s.compact, click: (i) => updateSettings({ compact: i.checked }) },
    { type: 'separator' },
    { label: t('act.end'), enabled: !!a, click: () => act('end') },
    { label: t('tray.openApp'), click: () => openApp() },
    { label: t('nav.timer'), click: () => openApp('timer') },
    { label: t('nav.settings'), click: () => openApp('settings') },
    { type: 'separator' },
    { label: t('set.lock'), type: 'checkbox', checked: s.clickThrough, click: (i) => updateSettings({ clickThrough: i.checked }) },
    { label: t('tray.hideWidget'), click: hideWidget },
    { label: t('tray.quit'), click: () => { quitting = true; app.quit(); } },
  ]).popup({ window: widget });
}

function pad(n) { return String(n).padStart(2, '0'); }
function clock(ms) {
  const s = Math.floor(Math.max(0, ms) / 1000);
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}

function updateTrayTip(now) {
  if (!tray) return;
  const a = state.active;
  let tip = 'Planorwise';
  if (a) {
    const st = !a.cur ? t('status.paused') : a.cur.t === 'focus' ? t('status.focus') : t('status.break');
    tip += ` - ${st} ${clock(focusMs(a, now))} - ${a.task}`;
  }
  tip = tip.slice(0, 120);
  if (tip !== lastTip) {
    lastTip = tip;
    tray.setToolTip(tip);
  }
}

/* ------------------------------------------------------------------ */
/* Export / backup                                                     */
/* ------------------------------------------------------------------ */

function fmtDT(ts) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function csvCell(v) {
  const s = String(v == null ? '' : v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function today() {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

async function exportCSV() {
  const { canceled, filePath } = await dialog.showSaveDialog(mainWin || widget, {
    title: t('data.exportCsv'),
    defaultPath: path.join(app.getPath('documents'), `planorwise-${today()}.csv`),
    filters: [{ name: 'CSV (Excel)', extensions: ['csv'] }],
  });
  if (canceled || !filePath) return false;
  const rows = [['Session', 'Task', 'Type', 'Start', 'End', 'Minutes']];
  const all = state.sessions.slice();
  const a = state.active;
  if (a) {
    const segs = a.segments.slice();
    if (a.cur) segs.push({ ...a.cur, e: Date.now() });
    all.push({ ...a, segments: segs });
  }
  for (const s of all) {
    for (const g of s.segments) rows.push([s.name, g.task || '', g.t, fmtDT(g.s), fmtDT(g.e), ((g.e - g.s) / MIN).toFixed(1)]);
  }
  fs.writeFileSync(filePath, `﻿${rows.map((r) => r.map(csvCell).join(',')).join('\r\n')}`, 'utf8');
  shell.showItemInFolder(filePath);
  return true;
}

async function exportBackup() {
  const { canceled, filePath } = await dialog.showSaveDialog(mainWin || widget, {
    title: t('data.backup'),
    defaultPath: path.join(app.getPath('documents'), `planorwise-backup-${today()}.json`),
    filters: [{ name: 'Planorwise backup', extensions: ['json'] }],
  });
  if (canceled || !filePath) return false;
  fs.writeFileSync(filePath, JSON.stringify(state, null, 1), 'utf8');
  shell.showItemInFolder(filePath);
  return true;
}

async function importBackup() {
  const { canceled, filePaths } = await dialog.showOpenDialog(mainWin || widget, {
    title: t('data.restore'),
    filters: [{ name: 'Planorwise backup', extensions: ['json'] }],
    properties: ['openFile'],
  });
  if (canceled || !filePaths.length) return { ok: false };
  const raw = readJSON(filePaths[0]);
  if (!raw || !Array.isArray(raw.sessions) || !raw.settings) return { ok: false, error: 'invalid' };
  saveNow();
  try { fs.copyFileSync(dataFile(), path.join(app.getPath('userData'), `planorwise-data.before-restore-${Date.now()}.json`)); } catch (_) { /* ignore */ }
  state = fromRaw(raw);
  if (state.active && state.active.cur) {
    closeCur(state.active, Date.now());
    freezeClocks(state.active, Date.now());
  }
  I18N.setLang(state.settings.language);
  registerHotkeys();
  commit();
  return { ok: true };
}

/* ------------------------------------------------------------------ */
/* IPC                                                                 */
/* ------------------------------------------------------------------ */

/* ------------------------------------------------------------------ */
/* Account & Pro license                                               */
/*                                                                     */
/* People sign in to your Planorwise server and redeem license keys.  */
/* The login token is kept encrypted (Windows DPAPI via safeStorage). */
/* Without internet the last known subscription is trusted for up to  */
/* 7 days.                                                             */
/* ------------------------------------------------------------------ */

const PKG = require('./package.json');
const DEFAULT_SERVER = (PKG.planorwise && PKG.planorwise.server) || '';
const OFFLINE_GRACE = 7 * 24 * HOUR;
let accountBusy = null;
let lastRemind = 0;
let gdriveMgr = null;

function initGDrive() {
  if (gdriveMgr) return gdriveMgr;
  gdriveMgr = createGDrive({
    net, shell, safeStorage, libDir, commit, saveNow,
    getState: () => state,
    setState: (raw) => { state = fromRaw(raw); },
    defaultClientId: (PKG.planorwise && PKG.planorwise.googleClientId) || '',
  });
  return gdriveMgr;
}

function acct() {
  if (!state.account || typeof state.account !== 'object') state.account = {};
  const a = state.account;
  if (!a.deviceId) a.deviceId = crypto.randomUUID();
  if (!a.server) a.server = DEFAULT_SERVER;
  return a;
}

function setToken(token) {
  const a = acct();
  if (!token) { delete a.token; delete a.tokenEnc; return; }
  if (safeStorage.isEncryptionAvailable()) { a.tokenEnc = safeStorage.encryptString(token).toString('base64'); delete a.token; }
  else a.token = token;
}

function getToken() {
  const a = acct();
  if (a.tokenEnc) {
    try { return safeStorage.decryptString(Buffer.from(a.tokenEnc, 'base64')); } catch (_) { return ''; }
  }
  return a.token || '';
}

function licenseInfo() {
  const a = acct();
  const now = Date.now();
  const signedIn = !!(a.tokenEnc || a.token);
  const proUntil = Number(a.proUntil) || 0;
  const fresh = now - (Number(a.checkedAt) || 0) < OFFLINE_GRACE;
  let status = 'signedout';
  if (signedIn) {
    if (a.problem === 'devices') status = 'devices';
    else if (proUntil <= now) status = 'expired';
    else if (!fresh) status = 'offline';
    else status = 'active';
  }
  return {
    active: status === 'active', status, signedIn, email: a.email || '', name: a.name || '', proUntil,
    fibPending: a.fibPending || null,
    checkedAt: Number(a.checkedAt) || 0, server: a.server || '', devices: a.devices || [], maxDevices: a.maxDevices || 3,
    daysLeft: proUntil > now ? Math.ceil((proUntil - now) / (24 * HOUR)) : 0,
  };
}

async function accountCall(pathname, { method = 'GET', body, auth = true } = {}) {
  const a = acct();
  if (!/^https?:\/\//i.test(a.server || '')) throw new Error('noserver');
  const headers = { 'content-type': 'application/json', 'x-device': a.deviceId, 'x-device-name': encodeURIComponent(os.hostname()) };
  if (auth) headers.authorization = `Bearer ${getToken()}`;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 10000);
  let r;
  try {
    r = await net.fetch(`${a.server.replace(/\/+$/, '')}${pathname}`, { method, headers, body: body ? JSON.stringify(body) : undefined, signal: ctl.signal });
  } catch (_) {
    throw new Error('network');
  } finally {
    clearTimeout(timer);
  }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(j.error || String(r.status)); e.status = r.status; e.body = j; throw e; }
  return j;
}

function applyUser(u) {
  const a = acct();
  a.email = u.email;
  a.name = u.name;
  a.proUntil = u.proUntil || 0;
  a.fibPending = u.fibPending || null;
  a.devices = u.devices || [];
  a.maxDevices = u.maxDevices || 3;
  a.checkedAt = Date.now();
  a.problem = '';
}

async function refreshAccount() {
  if (!state || !getToken()) return licenseInfo();
  if (accountBusy) return accountBusy;
  const before = licenseInfo().status;
  accountBusy = (async () => {
    try {
      const r = await accountCall('/api/me');
      applyUser(r.user);
    } catch (e) {
      const a = acct();
      if (e.status === 401) { setToken(''); a.proUntil = 0; }
      else if (e.message === 'devices') { a.problem = 'devices'; if (e.body && e.body.user) a.devices = e.body.user.devices; }
      // network problems: keep what we know (offline grace)
    }
    const info = licenseInfo();
    if (info.active && info.daysLeft <= 3 && Date.now() - lastRemind > 20 * HOUR) {
      lastRemind = Date.now();
      notify(t('acct.endsSoon'), t('acct.endsSoonBody', { n: info.daysLeft }), 'info');
    }
    if (info.status !== before) commit(); else save();
    return info;
  })().finally(() => { accountBusy = null; });
  return accountBusy;
}

async function accountAction(kind, p = {}) {
  const a = acct();
  try {
    if (kind === 'server') {
      const url = String(p.server || '').trim().replace(/\/+$/, '');
      if (!/^https?:\/\/\S+$/i.test(url)) return { error: 'noserver' };
      a.server = url;
      save();
      return { ok: true, license: licenseInfo() };
    }
    if (kind === 'signup' || kind === 'login') {
      const r = await accountCall(`/api/auth/${kind}`, { method: 'POST', auth: false, body: { email: p.email, password: p.password, name: p.name } });
      setToken(r.token);
      applyUser(r.user);
      await refreshAccount();
      commit();
      return { ok: true, license: licenseInfo() };
    }
    if (kind === 'fib') {
      const r = await accountCall('/api/payment/fib', { method: 'POST', body: { sender: p.sender, note: p.note } });
      if (r.user) applyUser(r.user);
      commit();
      return { ok: true, payment: r.payment, license: licenseInfo() };
    }
    if (kind === 'redeem') {
      const r = await accountCall('/api/license/redeem', { method: 'POST', body: { key: p.key } });
      applyUser(r.user);
      commit();
      return { ok: true, added: r.added, license: licenseInfo() };
    }
    if (kind === 'refresh') { const info = await refreshAccount(); commit(); return { ok: true, license: info }; }
    if (kind === 'logout') {
      try { await accountCall('/api/auth/logout', { method: 'POST' }); } catch (_) { /* offline: forget locally anyway */ }
      setToken('');
      Object.assign(a, { email: '', name: '', proUntil: 0, checkedAt: 0, devices: [], problem: '' });
      commit();
      return { ok: true, license: licenseInfo() };
    }
  } catch (e) {
    return { error: e.message || 'other' };
  }
  return { error: 'other' };
}

/* ------------------------------------------------------------------ */
/* In-app Auto-Updater & Update Inbox                                  */
/* ------------------------------------------------------------------ */

let updateState = {
  status: 'idle', // idle | checking | available | downloading | verifying | installing | up-to-date | error
  currentVersion: PKG.version || '2.2.0',
  latest: null, // { id, version, title, notes, url, sha256, mandatory, publishedAt }
  progress: 0,
  downloadedBytes: 0,
  totalBytes: 0,
  error: '',
  lastChecked: 0,
};
let updateBusy = false;

function parseVer(v) {
  return String(v || '0.0.0').replace(/^v/i, '').split(/[-+]/)[0].split('.').map((n) => Number(n) || 0);
}

function isNewerVer(remote, local) {
  const a = parseVer(remote);
  const b = parseVer(local);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i] || 0;
    const y = b[i] || 0;
    if (x !== y) return x > y;
  }
  return false;
}

function emitUpdate() {
  updateState.currentVersion = app.getVersion();
  broadcast('update:state', { ...updateState });
}

function mergeInbox(releases = [], announcements = []) {
  if (!state.inbox) state.inbox = { readIds: [], items: [] };
  const map = new Map();
  for (const it of state.inbox.items || []) if (it && it.id) map.set(it.id, it);
  for (const r of releases) {
    if (!r || !r.version) continue;
    const id = r.id || `rel_${r.version}`;
    map.set(id, {
      id,
      kind: 'update',
      version: r.version,
      title: r.title || `Planorwise ${r.version}`,
      body: r.notes || '',
      url: r.url || '',
      sha256: r.sha256 || '',
      mandatory: !!r.mandatory,
      created: r.publishedAt || Date.now(),
    });
  }
  for (const a of announcements) {
    if (!a || !a.id) continue;
    map.set(a.id, {
      id: a.id,
      kind: a.kind || 'news',
      title: a.title || '',
      body: a.body || '',
      created: a.created || Date.now(),
    });
  }
  state.inbox.items = [...map.values()].sort((a, b) => (b.created || 0) - (a.created || 0)).slice(0, 60);
}

async function checkForUpdates(manual = false) {
  if (updateBusy) return updateState;
  const a = acct();
  const base = (PKG.planorwise && PKG.planorwise.updateUrl) || (a.server ? `${a.server.replace(/\/+$/, '')}/api/updates` : '');
  if (!/^https?:\/\//i.test(base)) {
    updateState.status = manual ? 'error' : 'idle';
    updateState.error = manual ? 'noserver' : '';
    emitUpdate();
    return updateState;
  }
  updateBusy = true;
  updateState.status = 'checking';
  updateState.error = '';
  emitUpdate();

  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 12000);
  try {
    const r = await net.fetch(base, { headers: { 'x-app-version': app.getVersion() }, signal: ctl.signal });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const j = await r.json();
    const releases = Array.isArray(j.releases) ? j.releases : (j.latest ? [j.latest] : []);
    const announcements = Array.isArray(j.announcements) ? j.announcements : [];
    const latest = j.latest || releases[0] || null;
    const prevVer = updateState.latest && updateState.latest.version;
    updateState.lastChecked = Date.now();
    mergeInbox(releases, announcements);

    if (latest && latest.version && isNewerVer(latest.version, app.getVersion())) {
      updateState.latest = latest;
      updateState.status = 'available';
      if (prevVer !== latest.version) {
        notify(t('upd.availTitle', { v: latest.version }), latest.title || t('upd.availBody'), 'info');
      }
    } else {
      updateState.latest = latest;
      updateState.status = 'up-to-date';
    }
    commit();
    emitUpdate();
  } catch (e) {
    updateState.status = manual ? 'error' : (updateState.latest && isNewerVer(updateState.latest.version, app.getVersion()) ? 'available' : 'idle');
    updateState.error = manual ? String(e.message || 'network') : '';
    emitUpdate();
  } finally {
    clearTimeout(timer);
    updateBusy = false;
  }
  return updateState;
}

async function downloadAndInstallUpdate() {
  if (updateBusy) return { ok: false, error: 'busy' };
  const rel = updateState.latest;
  if (!rel || !rel.url || !/^https?:\/\//i.test(rel.url)) return { ok: false, error: 'nourl' };
  updateBusy = true;
  updateState.status = 'downloading';
  updateState.progress = 0;
  updateState.downloadedBytes = 0;
  updateState.totalBytes = 0;
  updateState.error = '';
  emitUpdate();

  const safeVer = String(rel.version || 'latest').replace(/[^0-9A-Za-z._-]/g, '');
  const isPortable = /portable/i.test(rel.url);
  const dest = path.join(os.tmpdir(), `Planorwise-Update-${safeVer}.exe`);
  try {
    const r = await net.fetch(rel.url);
    if (!r.ok || !r.body) throw new Error(`HTTP ${r.status}`);
    const total = Number(r.headers.get('content-length')) || 0;
    updateState.totalBytes = total;
    const ws = fs.createWriteStream(dest);
    const reader = r.body.getReader();
    let got = 0;
    let lastEmit = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      ws.write(Buffer.from(value));
      got += value.byteLength;
      updateState.downloadedBytes = got;
      updateState.progress = total > 0 ? Math.min(99, Math.round((got / total) * 100)) : 50;
      const now = Date.now();
      if (now - lastEmit > 120) {
        lastEmit = now;
        emitUpdate();
      }
    }
    await new Promise((res, rej) => { ws.end(() => res()); ws.on('error', rej); });
    updateState.progress = 100;

    // Verify integrity via our compiled Rust native engine (pw-engine.exe)
    if (rel.sha256 && /^[a-f0-9]{64}$/i.test(rel.sha256)) {
      updateState.status = 'verifying';
      emitUpdate();
      const actual = await rustEngine.sha256(dest);
      if (actual.toLowerCase() !== rel.sha256.toLowerCase()) {
        try { fs.unlinkSync(dest); } catch (_) { /* ignore */ }
        throw new Error('checksum');
      }
    }

    updateState.status = 'installing';
    emitUpdate();
    saveNow();

    if (process.platform === 'win32') {
      if (isPortable) {
        spawn(dest, [], { detached: true, stdio: 'ignore' }).unref();
      } else {
        // Silent NSIS upgrade + automatic relaunch of the updated app
        const exe = process.execPath;
        const bat = path.join(os.tmpdir(), `pw-apply-${Date.now()}.cmd`);
        const script = `@echo off\r\ntimeout /t 1 /nobreak >nul\r\nstart "" /wait "${dest}" /S\r\nif exist "${exe}" start "" "${exe}"\r\ndel "%~f0"\r\n`;
        fs.writeFileSync(bat, script, 'utf8');
        spawn('cmd.exe', ['/c', bat], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
      }
    } else {
      shell.openPath(dest);
    }
    quitting = true;
    setTimeout(() => app.quit(), 400);
    return { ok: true };
  } catch (e) {
    updateState.status = 'error';
    updateState.error = String(e.message || 'download');
    emitUpdate();
    return { ok: false, error: updateState.error };
  } finally {
    updateBusy = false;
  }
}

function registerIpc() {
  initGDrive();
  ipcMain.handle('account', (_e, kind, p) => accountAction(String(kind), p || {}));
  ipcMain.handle('account:token', () => (licenseInfo().active ? getToken() : ''));
  ipcMain.handle('gdrive:status', () => gdriveMgr.status());
  ipcMain.handle('gdrive:connect', (_e, cid) => gdriveMgr.connect(cid));
  ipcMain.handle('gdrive:disconnect', () => gdriveMgr.disconnect());
  ipcMain.handle('gdrive:sync', () => gdriveMgr.syncUp());
  ipcMain.handle('gdrive:restore', () => gdriveMgr.restore());
  ipcMain.handle('seminar:export', async (_e, name, html) => {
    const safe = String(name || 'seminar').replace(/[<>:"/\\|?*]+/g, '').trim() || 'seminar';
    const { canceled, filePath } = await dialog.showSaveDialog(mainWin || widget, {
      title: t('sem.export'),
      defaultPath: path.join(app.getPath('documents'), `${safe}.html`),
      filters: [{ name: 'HTML Presentation', extensions: ['html'] }],
    });
    if (canceled || !filePath) return false;
    fs.writeFileSync(filePath, String(html || ''), 'utf8');
    shell.showItemInFolder(filePath);
    return true;
  });
  ipcMain.handle('state:get', (e) => stateFor(e.sender));
  ipcMain.handle('app:info', () => ({ version: app.getVersion(), data: app.getPath('userData'), engine: rustEngine.info() }));
  ipcMain.handle('updates:get', () => ({ ...updateState, currentVersion: app.getVersion() }));
  ipcMain.handle('updates:check', () => checkForUpdates(true));
  ipcMain.handle('updates:install', () => downloadAndInstallUpdate());
  ipcMain.handle('inbox:read', (_e, id) => {
    if (!state.inbox) state.inbox = { readIds: [], items: [] };
    if (id && !state.inbox.readIds.includes(id)) {
      state.inbox.readIds.push(String(id));
      commit();
    }
  });
  ipcMain.handle('inbox:readAll', () => {
    if (!state.inbox) state.inbox = { readIds: [], items: [] };
    const set = new Set(state.inbox.readIds);
    for (const it of state.inbox.items || []) if (it && it.id) set.add(it.id);
    state.inbox.readIds = [...set].slice(-200);
    commit();
  });
  ipcMain.handle('engine:simplify', (_e, pts, eps) => rustEngine.simplifyStroke(pts, eps));
  ipcMain.handle('act', (_e, name, payload) => act(String(name), payload || {}));
  ipcMain.handle('settings:update', (_e, patch) => updateSettings(patch || {}));
  ipcMain.handle('label:set', (_e, key, name) => {
    const k = String(key || '').slice(0, 40);
    if (!k) return;
    const n = normName(name, 80);
    if (n) state.labels[k] = n; else delete state.labels[k];
    commit();
  });
  ipcMain.handle('session:rename', (_e, id, name) => {
    const n = normName(name);
    if (!n) return;
    if (state.active && state.active.id === id) state.active.name = n;
    else {
      const s = state.sessions.find((x) => x.id === id);
      if (s) s.name = n;
    }
    commit();
  });
  ipcMain.handle('session:delete', (_e, id) => {
    state.sessions = state.sessions.filter((s) => s.id !== id);
    commit();
  });
  ipcMain.handle('task:add', (_e, name) => {
    const n = ensureTask(name, true);
    commit();
    return n;
  });
  ipcMain.handle('task:update', (_e, name, patch) => {
    updateTask(name, patch || {});
    commit();
  });
  ipcMain.handle('store:upsert', (_e, coll, item) => {
    const r = upsert(coll, item);
    commit();
    return r;
  });
  ipcMain.handle('store:upsertMany', (_e, coll, items) => {
    if (Array.isArray(items)) items.slice(0, 5000).forEach((x) => upsert(coll, x));
    commit();
  });
  ipcMain.handle('store:remove', (_e, coll, id) => {
    removeItem(coll, id);
    commit();
  });
  ipcMain.handle('note:get', (_e, key) => state.notes[String(key || '')] || '');
  ipcMain.handle('note:save', (_e, key, html) => {
    const k = String(key || '').slice(0, 60);
    if (!k) return;
    const v = String(html || '').slice(0, 3_000_000);
    if (v) state.notes[k] = v; else delete state.notes[k];
    save();
  });
  ipcMain.handle('docs:pick', async (_e, subjectId) => {
    const { canceled, filePaths } = await dialog.showOpenDialog(mainWin, {
      title: t('study.openDoc'),
      properties: ['openFile', 'multiSelections'],
      filters: [
        { name: t('study.allDocs'), extensions: Object.keys(DOC_TYPES) },
        { name: 'PDF', extensions: ['pdf'] },
        { name: 'Word', extensions: ['docx', 'doc', 'rtf', 'odt'] },
        { name: 'PowerPoint', extensions: ['pptx', 'ppt', 'ppsx', 'odp'] },
      ],
    });
    if (canceled) return [];
    return importDocs(filePaths, subjectId);
  });
  ipcMain.handle('docs:import', (_e, paths, subjectId) => importDocs(Array.isArray(paths) ? paths : [], subjectId));
  ipcMain.handle('docs:data', (_e, id) => docData(id));
  ipcMain.handle('docs:retry', (_e, id) => {
    const d = state.docs.find((x) => x.id === id);
    if (d) prepareDoc(d);
  });
  ipcMain.handle('docs:reveal', (_e, id) => {
    const d = state.docs.find((x) => x.id === id);
    if (d) shell.showItemInFolder(d.src);
  });
  ipcMain.handle('docs:openOriginal', (_e, id) => {
    const d = state.docs.find((x) => x.id === id);
    if (d) shell.openPath(d.src);
  });
  ipcMain.handle('launch:pick', async (_e, kind) => {
    const { canceled, filePaths } = await dialog.showOpenDialog(mainWin, {
      properties: [kind === 'folder' ? 'openDirectory' : 'openFile'],
    });
    return canceled ? null : filePaths[0];
  });
  ipcMain.handle('launch:open', (_e, id) => openLauncher(state.launchers.find((l) => l.id === id)));
  ipcMain.handle('hotkeys:status', () => hotkeyStatus);
  ipcMain.handle('hotkeys:pause', () => globalShortcut.unregisterAll());
  ipcMain.handle('hotkeys:resume', () => { registerHotkeys(); return hotkeyStatus; });
  ipcMain.handle('data:export', () => exportCSV());
  ipcMain.handle('data:backup', () => exportBackup());
  ipcMain.handle('data:restore', () => importBackup());
  ipcMain.handle('data:folder', () => shell.showItemInFolder(dataFile()));
  ipcMain.on('win:app', (_e, section) => openApp(section));
  ipcMain.on('win:hide', () => hideWidget());
  ipcMain.on('widget:size', (_e, size) => resizeWidget(size));
  ipcMain.on('widget:hover', (_e, h) => { widgetHover = !!h; applyMouse(); });
  ipcMain.on('widget:drag', (_e, on) => dragWidget(!!on));
  ipcMain.on('widget:show', () => showWidget());
  ipcMain.on('widget:reset', () => resetWidgetPos());
  ipcMain.on('widget:menu', () => widgetMenu());
  ipcMain.on('app:quit', () => { quitting = true; app.quit(); });
}

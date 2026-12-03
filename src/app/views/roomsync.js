// Online rooms on your own Planorwise room server (server/server.js).
// HTTP for health and creating rooms, one WebSocket per open room for live
// changes, dragging and who is online. Knowing the room code = access.
import { uid } from '../core.js';

export function normCode(c) {
  const s = String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  return s.length > 5 ? `${s.slice(0, 5)}-${s.slice(5, 10)}` : s;
}

const base = (cfg) => String(cfg.url || '').trim().replace(/\/+$/, '');
const wsUrl = (cfg) => `${base(cfg).replace(/^http/i, 'ws')}/ws`;

// An invite carries everything a friend needs: server, password, room code.
export function makeInvite(cfg, code) {
  const json = JSON.stringify({ u: base(cfg), k: cfg.key || '', c: code });
  return `PW1.${btoa(unescape(encodeURIComponent(json))).replace(/=+$/, '')}`;
}

export function readInvite(text) {
  const m = String(text || '').trim().match(/PW1\.([A-Za-z0-9+/_-]+)/);
  if (!m) return null;
  try {
    const o = JSON.parse(decodeURIComponent(escape(atob(m[1].replace(/-/g, '+').replace(/_/g, '/')))));
    if (o && o.u && o.c) return { url: o.u, key: o.k || '', code: normCode(o.c) };
  } catch (_) { /* not an invite */ }
  return null;
}

export function configured(cfg) {
  return !!(cfg && /^https?:\/\/\S+/i.test(cfg.url || '') && cfg.name);
}

// What went wrong, in words the UI can translate.
export function errorKind(e) {
  const msg = String((e && (e.message || e.error)) || e || '');
  if (/^pro$/.test(msg)) return 'pro';
  if (/^(key|401)$/.test(msg) || /\bkey\b/.test(msg)) return 'key';
  if (/notfound/.test(msg)) return 'notfound';
  if (/notserver/.test(msg)) return 'notserver';
  if (/full/.test(msg)) return 'full';
  if (/fetch|network|Failed|timeout|abort/i.test(msg)) return 'network';
  return 'other';
}

async function call(cfg, path, opts = {}) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 8000);
  try {
    const r = await fetch(`${base(cfg)}${path}`, {
      ...opts,
      signal: ctl.signal,
      headers: { 'content-type': 'application/json', 'x-room-key': cfg.key || '', ...(cfg.token ? { authorization: `Bearer ${cfg.token}` } : {}), ...(opts.headers || {}) },
    });
    const body = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(body.error || String(r.status));
    return body;
  } finally {
    clearTimeout(timer);
  }
}

// Checks that the address is a Planorwise room server.
export async function testConnection(cfg) {
  const h = await call(cfg, '/api/health');
  if (!h || h.app !== 'planorwise-rooms') throw new Error('notserver');
  return h;
}

export async function createRoom(cfg, name) {
  const r = await call(cfg, '/api/rooms', { method: 'POST', body: JSON.stringify({ name: name.slice(0, 80), by: cfg.name }) });
  return r.code;
}

export class Room {
  constructor(cfg, code) {
    this.cfg = { ...cfg };
    this.code = normCode(code);
    this.room = { code: this.code, name: '' };
    this.items = new Map();
    this.members = [];
    this.status = 'connecting';
    this.listeners = new Set();
    this.outbox = []; // changes made while offline
    this.presence = {};
    this.retry = 0;
    this.closed = false;
    this.moveTimer = null;
    this.pendingMove = null;
  }

  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit(type, detail) { for (const fn of [...this.listeners]) { try { fn(type, detail); } catch (e) { console.error(e); } } }

  me() { return { id: this.cfg.id, name: this.cfg.name, color: this.cfg.color || 0, ...this.presence }; }

  setStatus(s) { if (this.status !== s) { this.status = s; this.emit('status'); } }

  // Resolves once the room is loaded the first time; rejects if it can't be.
  open() {
    return new Promise((resolve, reject) => {
      this.firstOpen = { resolve, reject };
      this.connect();
    });
  }

  connect() {
    if (this.closed) return;
    let ws;
    try { ws = new WebSocket(wsUrl(this.cfg)); } catch (e) { this.fail(e); return; }
    this.ws = ws;
    this.setStatus(this.items.size ? 'offline' : 'connecting');
    ws.onopen = () => ws.send(JSON.stringify({ t: 'hello', code: this.code, key: this.cfg.key || '', token: this.cfg.token || '', me: this.me() }));
    ws.onmessage = (ev) => {
      let m;
      try { m = JSON.parse(ev.data); } catch (_) { return; }
      this.onMessage(m);
    };
    ws.onclose = () => {
      if (this.ws !== ws) return;
      clearInterval(this.pinger);
      if (this.closed) return;
      if (this.firstOpen && !this.loaded) { this.fail(new Error('network')); return; }
      this.setStatus('offline');
      const wait = Math.min(15000, 1000 * 2 ** this.retry++);
      this.reconnect = setTimeout(() => this.connect(), wait);
    };
    ws.onerror = () => { /* onclose follows */ };
  }

  fail(e) {
    if (this.firstOpen) { this.firstOpen.reject(e); this.firstOpen = null; }
    this.close();
  }

  onMessage(m) {
    if (m.t === 'room') {
      this.room = { ...this.room, ...m.room };
      if (m.items) {
        this.items = new Map(m.items.map((x) => [x.id, x]));
        this.members = m.members || [];
        this.loaded = true;
        this.retry = 0;
        this.setStatus('live');
        // send what was changed while offline
        const out = this.outbox.splice(0);
        for (const x of out) this.raw(x);
        clearInterval(this.pinger);
        this.pinger = setInterval(() => this.raw({ t: 'ping' }), 25000);
        if (this.firstOpen) { this.firstOpen.resolve(this); this.firstOpen = null; }
        this.emit('items', { reload: true });
        this.emit('presence');
      }
      this.emit('status');
    } else if (m.t === 'put' && m.item) {
      this.items.set(m.item.id, m.item);
      this.emit('items', { remote: true, item: m.item });
    } else if (m.t === 'del') {
      if (this.items.delete(m.id)) this.emit('items', { remote: true, id: m.id });
    } else if (m.t === 'move') {
      this.emit('move', m);
    } else if (m.t === 'members') {
      this.members = m.members || [];
      this.emit('presence');
    } else if (m.t === 'error') {
      if (!this.loaded && ['notfound', 'key', 'pro'].includes(m.error)) { this.fail(new Error(m.error)); return; }
      this.emit('error', new Error(m.error));
    }
  }

  raw(msg) {
    if (this.ws && this.ws.readyState === 1 && this.loaded) { this.ws.send(JSON.stringify(msg)); return true; }
    return false;
  }

  // Queue a change: sent now, or after reconnecting.
  sendChange(msg) {
    if (!this.raw(msg)) {
      if (msg.t === 'put') this.outbox = this.outbox.filter((x) => !(x.t === 'put' && x.item.id === msg.item.id));
      this.outbox.push(msg);
    }
  }

  list(kind, pred) {
    const out = [];
    for (const x of this.items.values()) if (x.kind === kind && (!pred || pred(x.data, x))) out.push(x);
    return out;
  }

  get(id) { return this.items.get(id) || null; }

  put(kind, id, data) {
    const prev = this.items.get(id);
    const item = {
      id: id || uid(kind[0]), kind, data, updated_by: this.cfg.name,
      updated_at: new Date().toISOString(), created_at: prev ? prev.created_at : new Date().toISOString(),
    };
    this.items.set(item.id, item);
    this.emit('items', { local: true, item });
    this.sendChange({ t: 'put', item: { id: item.id, kind, data } });
    return Promise.resolve(item);
  }

  del(id) {
    if (!this.items.has(id)) return Promise.resolve();
    this.items.delete(id);
    this.emit('items', { local: true, id });
    this.sendChange({ t: 'del', id });
    return Promise.resolve();
  }

  // Live dragging: at most ~20 updates a second.
  move(payload) {
    this.pendingMove = payload;
    if (this.moveTimer) return;
    this.moveTimer = setTimeout(() => {
      this.moveTimer = null;
      if (this.pendingMove) this.raw({ t: 'move', ...this.pendingMove });
      this.pendingMove = null;
    }, 50);
  }

  setPresence(p) {
    this.presence = { ...this.presence, ...p };
    this.raw({ t: 'presence', me: this.me() });
  }

  rename(name) {
    this.room.name = name;
    this.sendChange({ t: 'rename', name });
    this.emit('status');
    return Promise.resolve();
  }

  close() {
    this.closed = true;
    clearTimeout(this.reconnect);
    clearTimeout(this.moveTimer);
    clearInterval(this.pinger);
    if (this.ws) { try { this.ws.close(); } catch (_) { /* already closed */ } }
    this.listeners.clear();
  }
}

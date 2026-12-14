// Planorwise room server: lets friends share card maps, notes, plans and
// chat in rooms, live. One file, one dependency (ws), data kept as JSON.
//
//   npm install
//   PORT=8787 ROOM_KEY=your-secret node server.js
//
// HTTP:  GET  /api/health          → { ok, app, version, needsKey }
//        POST /api/rooms {name,by} → { code }        (header x-room-key)
// WS:    /ws  (JSON messages, see "Protocol" below)
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');

const PORT = Number(process.env.PORT) || 8787;
const HOST = process.env.HOST || '0.0.0.0';
const KEY = process.env.ROOM_KEY || ''; // optional password for this server (without accounts)
const ADMIN_KEY = process.env.ADMIN_KEY || ''; // turns on accounts + license keys (/admin)
const DATA = path.resolve(process.env.DATA_DIR || path.join(__dirname, 'data'));
const VERSION = '1.0.0';

const LIMITS = { itemBytes: 64 * 1024, items: 5000, rooms: 10000, msgPerSec: 60, nameLen: 80, ...{} };
const KINDS = new Set(['rmap', 'rnode', 'rlink', 'rnote', 'rplan', 'msg']);
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

fs.mkdirSync(DATA, { recursive: true });

// With ADMIN_KEY set, rooms need a signed-in account with active Pro.
const acc = ADMIN_KEY ? require('./accounts.js')({ dataDir: DATA, adminKey: ADMIN_KEY, buyText: process.env.BUY_TEXT || '', buyUrl: process.env.BUY_URL || '' }) : null;
const bearer = (req) => (String(req.headers.authorization || '').match(/^Bearer\s+(\S+)$/) || [])[1] || '';
const roomAllowed = (token, key) => (acc ? !!acc.verifyPro(token) : !KEY || key === KEY);

/* ---------------- storage ---------------- */

const rooms = new Map(); // code → { code, name, createdBy, createdAt, items: Map, clients: Set, dirty, timer }

const fileOf = (code) => path.join(DATA, `${code.replace(/[^A-Z0-9-]/g, '')}.json`);
const validCode = (c) => typeof c === 'string' && /^[A-Z0-9]{5}-[A-Z0-9]{5}$/.test(c);

function newCode() {
  for (;;) {
    const b = crypto.randomBytes(10);
    let s = '';
    for (const x of b) s += ALPHA[x % 32];
    const code = `${s.slice(0, 5)}-${s.slice(5)}`;
    if (!rooms.has(code) && !fs.existsSync(fileOf(code))) return code;
  }
}

function loadRoom(code) {
  if (rooms.has(code)) return rooms.get(code);
  let raw;
  try { raw = JSON.parse(fs.readFileSync(fileOf(code), 'utf8')); } catch (_) { return null; }
  const room = {
    code, name: raw.name, createdBy: raw.createdBy, createdAt: raw.createdAt,
    items: new Map((raw.items || []).map((x) => [x.id, x])), clients: new Set(), dirty: false, timer: null,
  };
  rooms.set(code, room);
  return room;
}

function saveRoom(room, now) {
  room.dirty = true;
  if (room.timer && !now) return;
  clearTimeout(room.timer);
  room.timer = setTimeout(() => {
    room.timer = null;
    if (!room.dirty) return;
    room.dirty = false;
    const out = { code: room.code, name: room.name, createdBy: room.createdBy, createdAt: room.createdAt, items: [...room.items.values()] };
    const file = fileOf(room.code);
    fs.writeFile(`${file}.tmp`, JSON.stringify(out), (err) => {
      if (err) return console.error('save failed', room.code, err.message);
      fs.rename(`${file}.tmp`, file, (e) => { if (e) console.error('rename failed', e.message); });
    });
  }, now ? 0 : 800);
}

function roomCount() {
  try { return fs.readdirSync(DATA).filter((f) => f.endsWith('.json')).length; } catch (_) { return 0; }
}

/* ---------------- http ---------------- */

function send(res, status, body) {
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'content-type, authorization, x-room-key',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  });
  res.end(JSON.stringify(body));
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') return send(res, 204, {});
  const url = new URL(req.url, 'http://x');
  if (acc) {
    try { if (await acc.handle(req, res, url)) return undefined; } catch (e) { console.error(e); return send(res, 500, { error: 'server' }); }
  }
  if (req.method === 'GET' && (url.pathname === '/api/health' || url.pathname === '/')) {
    return send(res, 200, { ok: true, app: 'planorwise-rooms', version: VERSION, needsKey: !acc && !!KEY, accounts: !!acc });
  }
  if (req.method === 'GET' && url.pathname === '/api/updates') {
    return send(res, 200, { latest: null, releases: [], announcements: [] });
  }
  if (req.method === 'POST' && url.pathname === '/api/rooms') {
    if (!roomAllowed(bearer(req), req.headers['x-room-key'])) return send(res, 401, { error: acc ? 'pro' : 'key' });
    let body = '';
    req.on('data', (c) => { body += c; if (body.length > 4096) req.destroy(); });
    req.on('end', () => {
      let o = {};
      try { o = JSON.parse(body || '{}'); } catch (_) { return send(res, 400, { error: 'bad' }); }
      const name = String(o.name || '').trim().slice(0, LIMITS.nameLen);
      if (!name) return send(res, 400, { error: 'name' });
      if (roomCount() >= LIMITS.rooms) return send(res, 507, { error: 'full' });
      const code = newCode();
      const room = { code, name, createdBy: String(o.by || '').slice(0, 40), createdAt: new Date().toISOString(), items: new Map(), clients: new Set(), dirty: false, timer: null };
      rooms.set(code, room);
      saveRoom(room, true);
      console.log('room created', code, JSON.stringify(name));
      return send(res, 200, { code, name });
    });
    return undefined;
  }
  return send(res, 404, { error: 'notfound' });
});

/* ---------------- websocket ----------------
 Protocol (JSON):
   → {t:'hello', code, key, me:{id,name,color,...}}   ← {t:'room', room:{code,name}, items:[...], members:[...]}
   → {t:'put', item:{id,kind,data}}                    ← to everyone: {t:'put', item}
   → {t:'del', id}                                     ← to everyone else: {t:'del', id}
   → {t:'move', ...}                                   ← to everyone else (live dragging)
   → {t:'presence', me:{...}}                          ← {t:'members', members:[...]}
   → {t:'rename', name}                                ← {t:'room', room:{code,name}}
   → {t:'ping'}                                        ← {t:'pong'}
   ← {t:'error', error:'notfound'|'key'|'big'|'full'|'bad'|'slow'}
*/

const wss = new WebSocketServer({ server, path: '/ws', maxPayload: LIMITS.itemBytes + 4096 });

function members(room) {
  return [...room.clients].filter((c) => c.me).map((c) => c.me);
}

function broadcast(room, msg, except) {
  const s = JSON.stringify(msg);
  for (const c of room.clients) if (c !== except && c.ws.readyState === 1) c.ws.send(s);
}

wss.on('connection', (ws) => {
  const client = { ws, room: null, me: null, alive: true, budget: LIMITS.msgPerSec, last: Date.now() };
  const reply = (m) => { if (ws.readyState === 1) ws.send(JSON.stringify(m)); };
  ws.on('pong', () => { client.alive = true; });

  ws.on('message', (buf) => {
    // simple rate limit
    const now = Date.now();
    client.budget = Math.min(LIMITS.msgPerSec, client.budget + ((now - client.last) / 1000) * LIMITS.msgPerSec);
    client.last = now;
    if (client.budget < 1) return reply({ t: 'error', error: 'slow' });
    client.budget -= 1;

    let m;
    try { m = JSON.parse(buf.toString()); } catch (_) { return reply({ t: 'error', error: 'bad' }); }
    if (!m || typeof m.t !== 'string') return undefined;

    if (m.t === 'ping') return reply({ t: 'pong' });

    if (m.t === 'hello') {
      if (!roomAllowed(m.token, m.key)) { reply({ t: 'error', error: acc ? 'pro' : 'key' }); return ws.close(); }
      const code = String(m.code || '').toUpperCase();
      const room = validCode(code) && loadRoom(code);
      if (!room) { reply({ t: 'error', error: 'notfound' }); return ws.close(); }
      client.room = room;
      client.me = cleanMe(m.me);
      room.clients.add(client);
      reply({ t: 'room', room: { code: room.code, name: room.name }, items: [...room.items.values()], members: members(room) });
      broadcast(room, { t: 'members', members: members(room) }, client);
      return undefined;
    }

    const room = client.room;
    if (!room) return reply({ t: 'error', error: 'hello' });

    if (m.t === 'put') {
      const it = m.item;
      if (!it || typeof it.id !== 'string' || it.id.length > 64 || !KINDS.has(it.kind)) return reply({ t: 'error', error: 'bad' });
      const data = JSON.stringify(it.data || {});
      if (data.length > LIMITS.itemBytes) return reply({ t: 'error', error: 'big' });
      const prev = room.items.get(it.id);
      if (!prev && room.items.size >= LIMITS.items) return reply({ t: 'error', error: 'full' });
      const item = {
        id: it.id, kind: it.kind, data: JSON.parse(data),
        updated_by: client.me ? client.me.name : '', updated_at: new Date().toISOString(),
        created_at: prev ? prev.created_at : new Date().toISOString(),
      };
      room.items.set(item.id, item);
      saveRoom(room);
      broadcast(room, { t: 'put', item });
      return undefined;
    }

    if (m.t === 'del') {
      if (typeof m.id !== 'string' || !room.items.delete(m.id)) return undefined;
      saveRoom(room);
      broadcast(room, { t: 'del', id: m.id }, client);
      return undefined;
    }

    if (m.t === 'move') {
      broadcast(room, { t: 'move', id: String(m.id || '').slice(0, 64), x: Number(m.x) || 0, y: Number(m.y) || 0 }, client);
      return undefined;
    }

    if (m.t === 'presence') {
      client.me = cleanMe(m.me);
      broadcast(room, { t: 'members', members: members(room) });
      return undefined;
    }

    if (m.t === 'rename') {
      const name = String(m.name || '').trim().slice(0, LIMITS.nameLen);
      if (!name) return undefined;
      room.name = name;
      saveRoom(room);
      broadcast(room, { t: 'room', room: { code: room.code, name } });
      return undefined;
    }
    return undefined;
  });

  ws.on('close', () => {
    const room = client.room;
    if (!room) return;
    room.clients.delete(client);
    broadcast(room, { t: 'members', members: members(room) });
    if (!room.clients.size) { saveRoom(room, true); setTimeout(() => { if (!room.clients.size && !room.dirty) rooms.delete(room.code); }, 60000); }
  });
});

function cleanMe(me) {
  const o = me && typeof me === 'object' ? me : {};
  const s = (v, n) => String(v == null ? '' : v).slice(0, n);
  return {
    id: s(o.id, 40), name: s(o.name, 30) || 'Friend', color: Math.max(0, Math.min(7, Number(o.color) || 0)),
    status: s(o.status, 12), task: s(o.task, 60), focusMs: Math.max(0, Number(o.focusMs) || 0), at: Number(o.at) || 0,
    mode: s(o.mode, 12), view: s(o.view, 20),
  };
}

// drop dead connections
setInterval(() => {
  for (const ws of wss.clients) {
    if (ws.isAlive === false) { ws.terminate(); continue; }
    ws.isAlive = false;
    ws.ping();
  }
}, 30000);
wss.on('connection', (ws) => { ws.isAlive = true; ws.on('pong', () => { ws.isAlive = true; }); });

function shutdown() {
  if (acc) acc.flush();
  console.log('saving rooms…');
  for (const room of rooms.values()) if (room.dirty) {
    const out = { code: room.code, name: room.name, createdBy: room.createdBy, createdAt: room.createdAt, items: [...room.items.values()] };
    try { fs.writeFileSync(fileOf(room.code), JSON.stringify(out)); } catch (e) { console.error(e.message); }
  }
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

server.listen(PORT, HOST, () => {
  console.log(`Planorwise server ${VERSION} on http://${HOST}:${PORT}  (data: ${DATA}${acc ? ', accounts on, admin page at /admin' : KEY ? ', room password on' : ''})`);
});

// Accounts and license keys for Planorwise Pro.
//
// People sign up with email + password. You sell license keys (paid to you
// any way you like) and create them on the admin page (/admin). A key adds
// days of Pro to the account that redeems it.
//
//   POST /api/auth/signup   {email, password, name}      → {token, user}
//   POST /api/auth/login    {email, password}            → {token, user}
//   POST /api/auth/logout   (Bearer)                     → {ok}
//   GET  /api/me            (Bearer, x-device, x-device-name) → {user}
//   POST /api/license/redeem {key}  (Bearer)             → {user, added}
//   /api/admin/*            (x-admin-key)                → keys and users
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DAY = 24 * 3600 * 1000;
const TOKEN_DAYS = 90;
const MAX_DEVICES = 3;
const KEY_ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

module.exports = function accounts({ dataDir, adminKey, buyText, buyUrl }) {
  const file = path.join(dataDir, 'accounts.json');
  let db = { users: {}, tokens: {}, keys: {}, releases: [], announcements: [], payments: [] };
  try { db = { ...db, ...JSON.parse(fs.readFileSync(file, 'utf8')) }; } catch (_) { /* first run */ }
  if (!Array.isArray(db.releases)) db.releases = [];
  if (!Array.isArray(db.announcements)) db.announcements = [];
  if (!Array.isArray(db.payments)) db.payments = [];
  let saveTimer = null;

  function save(now) {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      const tmp = `${file}.tmp`;
      fs.writeFile(tmp, JSON.stringify(db), (err) => {
        if (err) return console.error('accounts save failed', err.message);
        fs.rename(tmp, file, (e) => { if (e) console.error('accounts rename failed', e.message); });
      });
    }, now ? 0 : 300);
  }

  const sha = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
  const normEmail = (e) => String(e || '').trim().toLowerCase().slice(0, 120);
  const validEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
  const byEmail = (email) => Object.values(db.users).find((u) => u.email === email) || null;

  function hashPassword(pw, salt) {
    return crypto.scryptSync(String(pw), salt, 64, { N: 16384, r: 8, p: 1 }).toString('hex');
  }

  function publicUser(u) {
    const now = Date.now();
    return {
      id: u.id, email: u.email, name: u.name, created: u.created,
      proUntil: u.proUntil || 0, pro: (u.proUntil || 0) > now, banned: !!u.banned,
      fibPending: u.fibPending || null,
      devices: (u.devices || []).map((d) => ({ id: d.id, name: d.name, last: d.last })), maxDevices: MAX_DEVICES,
    };
  }

  function newToken(uid) {
    const token = crypto.randomBytes(32).toString('base64url');
    db.tokens[sha(token)] = { uid, exp: Date.now() + TOKEN_DAYS * DAY };
    return token;
  }

  function userFromReq(req) {
    const m = String(req.headers.authorization || '').match(/^Bearer\s+(\S+)$/);
    if (!m) return null;
    const rec = db.tokens[sha(m[1])];
    if (!rec || rec.exp < Date.now()) return null;
    const u = db.users[rec.uid];
    return u && !u.banned ? u : null;
  }

  // For the room server: a token that belongs to someone with active Pro.
  function verifyPro(token) {
    const rec = token && db.tokens[sha(token)];
    if (!rec || rec.exp < Date.now()) return null;
    const u = db.users[rec.uid];
    return u && !u.banned && (u.proUntil || 0) > Date.now() ? u : null;
  }

  // simple brute-force protection for login / signup / redeem
  const tries = new Map();
  function limited(ip, kind, max = 10) {
    const k = `${kind}:${ip}`;
    const now = Date.now();
    const list = (tries.get(k) || []).filter((t) => now - t < 15 * 60 * 1000);
    list.push(now);
    tries.set(k, list);
    return list.length > max;
  }

  function newKey() {
    for (;;) {
      const b = crypto.randomBytes(16);
      let s = '';
      for (let i = 0; i < 16; i++) s += KEY_ALPHA[b[i] % 32];
      const key = `PW-${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}`;
      if (!db.keys[key]) return key;
    }
  }

  function addDays(u, days) {
    const base = Math.max(Date.now(), u.proUntil || 0);
    u.proUntil = base + days * DAY;
  }

  /* ---------------- request handling ---------------- */

  function json(res, status, body) {
    res.writeHead(status, {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'content-type, authorization, x-device, x-device-name, x-admin-key, x-room-key',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    });
    res.end(JSON.stringify(body));
  }

  function readBody(req) {
    return new Promise((resolve) => {
      let body = '';
      req.on('data', (c) => { body += c; if (body.length > 16384) req.destroy(); });
      req.on('end', () => { try { resolve(JSON.parse(body || '{}')); } catch (_) { resolve(null); } });
    });
  }

  const ipOf = (req) => String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();

  async function handle(req, res, url) {
    const p = url.pathname;
    if (!p.startsWith('/api/auth/') && !p.startsWith('/api/me') && !p.startsWith('/api/license/') && !p.startsWith('/api/payment/') && !p.startsWith('/api/admin/') && p !== '/admin' && p !== '/api/info' && p !== '/api/updates') return false;

    if (p === '/admin' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(fs.readFileSync(path.join(__dirname, 'admin.html'), 'utf8'));
      return true;
    }

    const ip = ipOf(req);

    if (p === '/api/auth/signup' && req.method === 'POST') {
      if (limited(ip, 'signup', 5)) return json(res, 429, { error: 'slow' }), true;
      const b = await readBody(req);
      const email = normEmail(b && b.email);
      const name = String((b && b.name) || '').trim().slice(0, 30);
      const pw = String((b && b.password) || '');
      if (!validEmail(email)) return json(res, 400, { error: 'email' }), true;
      if (pw.length < 8 || pw.length > 200) return json(res, 400, { error: 'password' }), true;
      if (!name) return json(res, 400, { error: 'name' }), true;
      if (byEmail(email)) return json(res, 409, { error: 'exists' }), true;
      const salt = crypto.randomBytes(16).toString('hex');
      const u = { id: crypto.randomUUID(), email, name, salt, hash: hashPassword(pw, salt), created: Date.now(), proUntil: 0, devices: [] };
      db.users[u.id] = u;
      const token = newToken(u.id);
      save();
      console.log('signup', email);
      return json(res, 200, { token, user: publicUser(u) }), true;
    }

    if (p === '/api/auth/login' && req.method === 'POST') {
      if (limited(ip, 'login')) return json(res, 429, { error: 'slow' }), true;
      const b = await readBody(req);
      const u = byEmail(normEmail(b && b.email));
      const ok = u && crypto.timingSafeEqual(Buffer.from(hashPassword((b && b.password) || '', u.salt), 'hex'), Buffer.from(u.hash, 'hex'));
      if (!ok) return json(res, 401, { error: 'login' }), true;
      if (u.banned) return json(res, 403, { error: 'banned' }), true;
      const token = newToken(u.id);
      save();
      return json(res, 200, { token, user: publicUser(u) }), true;
    }

    if (p === '/api/auth/logout' && req.method === 'POST') {
      const m = String(req.headers.authorization || '').match(/^Bearer\s+(\S+)$/);
      if (m) { delete db.tokens[sha(m[1])]; save(); }
      return json(res, 200, { ok: true }), true;
    }

    if (p === '/api/me' && req.method === 'GET') {
      const u = userFromReq(req);
      if (!u) return json(res, 401, { error: 'auth' }), true;
      const dev = String(req.headers['x-device'] || '').slice(0, 64);
      if (dev) {
        u.devices = u.devices || [];
        const d = u.devices.find((x) => x.id === dev);
        if (d) d.last = Date.now();
        else if (u.devices.length >= MAX_DEVICES) return json(res, 403, { error: 'devices', user: publicUser(u) }), true;
        else u.devices.push({ id: dev, name: decodeURIComponent(String(req.headers['x-device-name'] || 'PC')).slice(0, 60), last: Date.now() });
        save();
      }
      return json(res, 200, { user: publicUser(u), now: Date.now() }), true;
    }

    if (p === '/api/license/redeem' && req.method === 'POST') {
      if (limited(ip, 'redeem', 8)) return json(res, 429, { error: 'slow' }), true;
      const u = userFromReq(req);
      if (!u) return json(res, 401, { error: 'auth' }), true;
      const b = await readBody(req);
      const key = String((b && b.key) || '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^PW/, '');
      const k = db.keys[`PW-${key.slice(0, 4)}-${key.slice(4, 8)}-${key.slice(8, 12)}-${key.slice(12, 16)}`];
      if (!k || k.revoked) return json(res, 404, { error: 'key' }), true;
      if (k.usedBy) return json(res, 409, { error: 'used' }), true;
      k.usedBy = u.id;
      k.usedAt = Date.now();
      addDays(u, k.days);
      save(true);
      console.log('redeem', u.email, k.key, `${k.days}d`);
      return json(res, 200, { user: publicUser(u), added: k.days }), true;
    }

    if (p === '/api/payment/fib' && req.method === 'POST') {
      if (limited(ip, 'fib', 8)) return json(res, 429, { error: 'slow' }), true;
      const u = userFromReq(req);
      if (!u) return json(res, 401, { error: 'auth' }), true;
      const b = await readBody(req);
      const sender = String((b && b.sender) || '').trim().slice(0, 80);
      const note = String((b && b.note) || '').trim().slice(0, 160);
      if (!sender) return json(res, 400, { error: 'name' }), true;
      const pay = {
        id: `fib_${Date.now().toString(36)}${crypto.randomBytes(2).toString('hex')}`,
        uid: u.id, email: u.email, name: u.name,
        fibNumber: '7514499567', amount: 5, sender, note,
        status: 'pending', created: Date.now(), reviewedAt: 0,
      };
      db.payments.unshift(pay);
      u.fibPending = { id: pay.id, at: pay.created, sender, amount: 5 };
      save(true);
      console.log('fib payment submitted', u.email, sender);
      return json(res, 200, { ok: true, payment: pay, user: publicUser(u) }), true;
    }

    if (p === '/api/info' && req.method === 'GET') return json(res, 200, { buyText, buyUrl, fibNumber: '7514499567', proPriceUsd: 5 }), true;

    if (p === '/api/updates' && req.method === 'GET') {
      const releases = db.releases.slice().sort((a, b) => (b.publishedAt || 0) - (a.publishedAt || 0));
      const announcements = db.announcements.slice().sort((a, b) => (b.created || 0) - (a.created || 0)).slice(0, 30);
      return json(res, 200, { latest: releases[0] || null, releases: releases.slice(0, 15), announcements }), true;
    }

    /* ---------------- admin ---------------- */
    if (p.startsWith('/api/admin/')) {
      if (!adminKey) return json(res, 403, { error: 'noadmin' }), true;
      const given = String(req.headers['x-admin-key'] || '');
      const okKey = given.length === adminKey.length && crypto.timingSafeEqual(Buffer.from(given), Buffer.from(adminKey));
      if (!okKey) { limited(ip, 'admin', 20); return json(res, 401, { error: 'admin' }), true; }

      if (p === '/api/admin/overview' && req.method === 'GET') {
        const now = Date.now();
        const users = Object.values(db.users).sort((a, b) => b.created - a.created).map(publicUser);
        const keys = Object.values(db.keys).sort((a, b) => b.created - a.created).map((k) => ({
          ...k, usedByEmail: k.usedBy && db.users[k.usedBy] ? db.users[k.usedBy].email : '',
        }));
        const releases = db.releases.slice().sort((a, b) => (b.publishedAt || 0) - (a.publishedAt || 0));
        const announcements = db.announcements.slice().sort((a, b) => (b.created || 0) - (a.created || 0));
        const payments = db.payments.slice().sort((a, b) => (b.created || 0) - (a.created || 0));
        return json(res, 200, { users, keys, releases, announcements, payments, stats: { users: users.length, pro: users.filter((u) => u.proUntil > now).length, unused: keys.filter((k) => !k.usedBy && !k.revoked).length, pendingFib: payments.filter((x) => x.status === 'pending').length } }), true;
      }
      const b = req.method === 'POST' ? await readBody(req) : {};
      if (p === '/api/admin/keys' && req.method === 'POST') {
        const days = Math.max(1, Math.min(3650, Math.round(Number(b.days) || 30)));
        const count = Math.max(1, Math.min(200, Math.round(Number(b.count) || 1)));
        const note = String(b.note || '').slice(0, 120);
        const made = [];
        for (let i = 0; i < count; i++) {
          const key = newKey();
          db.keys[key] = { key, days, note, created: Date.now(), usedBy: null, usedAt: 0, revoked: false };
          made.push(key);
        }
        save(true);
        return json(res, 200, { keys: made }), true;
      }
      if (p === '/api/admin/revoke' && req.method === 'POST') {
        const k = db.keys[String(b.key || '')];
        if (!k) return json(res, 404, { error: 'key' }), true;
        k.revoked = !k.revoked;
        save(true);
        return json(res, 200, { ok: true, revoked: k.revoked }), true;
      }
      if (p === '/api/admin/user' && req.method === 'POST') {
        const u = db.users[String(b.id || '')];
        if (!u) return json(res, 404, { error: 'user' }), true;
        if (Number(b.addDays)) addDays(u, Number(b.addDays));
        if (b.endPro) u.proUntil = 0;
        if (typeof b.banned === 'boolean') u.banned = b.banned;
        if (b.resetDevices) u.devices = [];
        if (b.logout || b.banned) for (const [h, r] of Object.entries(db.tokens)) if (r.uid === u.id) delete db.tokens[h];
        save(true);
        return json(res, 200, { user: publicUser(u) }), true;
      }
      if (p === '/api/admin/update' && req.method === 'POST') {
        const version = String((b && b.version) || '').trim().replace(/^v/i, '').slice(0, 32);
        const urlStr = String((b && b.url) || '').trim().slice(0, 600);
        if (!version || !/^https?:\/\//i.test(urlStr)) return json(res, 400, { error: 'bad' }), true;
        const rel = {
          id: `rel_${Date.now().toString(36)}`,
          version,
          title: String((b && b.title) || `Planorwise ${version}`).trim().slice(0, 120),
          notes: String((b && b.notes) || '').trim().slice(0, 4000),
          url: urlStr,
          sha256: String((b && b.sha256) || '').trim().toLowerCase().slice(0, 64),
          mandatory: !!(b && b.mandatory),
          publishedAt: Date.now(),
        };
        db.releases = db.releases.filter((r) => r.version !== version);
        db.releases.unshift(rel);
        save(true);
        console.log('release published', version);
        return json(res, 200, { ok: true, release: rel }), true;
      }
      if (p === '/api/admin/update/delete' && req.method === 'POST') {
        const id = String((b && b.id) || '');
        db.releases = db.releases.filter((r) => r.id !== id && r.version !== id);
        save(true);
        return json(res, 200, { ok: true }), true;
      }
      if (p === '/api/admin/announcement' && req.method === 'POST') {
        const title = String((b && b.title) || '').trim().slice(0, 120);
        const body = String((b && b.body) || '').trim().slice(0, 3000);
        if (!title) return json(res, 400, { error: 'bad' }), true;
        const item = {
          id: `ann_${Date.now().toString(36)}`,
          title,
          body,
          kind: ['news', 'tip', 'update'].includes(b && b.kind) ? b.kind : 'news',
          created: Date.now(),
        };
        db.announcements.unshift(item);
        save(true);
        return json(res, 200, { ok: true, announcement: item }), true;
      }
      if (p === '/api/admin/payment' && req.method === 'POST') {
        const pay = db.payments.find((x) => x.id === String((b && b.id) || ''));
        if (!pay) return json(res, 404, { error: 'notfound' }), true;
        const u = db.users[pay.uid];
        const act = String((b && b.action) || '');
        if (act === 'approve') {
          const days = Math.max(1, Math.min(3650, Math.round(Number(b.days) || 30)));
          pay.status = 'approved';
          pay.reviewedAt = Date.now();
          if (u) {
            addDays(u, days);
            if (u.fibPending && u.fibPending.id === pay.id) u.fibPending = null;
          }
          save(true);
          return json(res, 200, { ok: true, payment: pay, user: u ? publicUser(u) : null }), true;
        }
        if (act === 'reject') {
          pay.status = 'rejected';
          pay.reviewedAt = Date.now();
          if (u && u.fibPending && u.fibPending.id === pay.id) u.fibPending = null;
          save(true);
          return json(res, 200, { ok: true, payment: pay }), true;
        }
        return json(res, 400, { error: 'bad' }), true;
      }
      if (p === '/api/admin/announcement/delete' && req.method === 'POST') {
        const id = String((b && b.id) || '');
        db.announcements = db.announcements.filter((a) => a.id !== id);
        save(true);
        return json(res, 200, { ok: true }), true;
      }
      return json(res, 404, { error: 'notfound' }), true;
    }
    return false;
  }

  // forget expired login tokens now and then
  setInterval(() => {
    const now = Date.now();
    let n = 0;
    for (const [h, r] of Object.entries(db.tokens)) if (r.exp < now) { delete db.tokens[h]; n++; }
    if (n) save();
  }, 6 * 3600 * 1000).unref();

  return { handle, verifyPro, flush: () => save(true) };
};

'use strict';
// Google Drive Cloud Sync for Planorwise.
// Uses Google OAuth 2.0 with PKCE over a temporary 127.0.0.1 loopback server
// (no client secret needed) to store the user's account state, notes, seminars
// and PDF library inside a dedicated "Planorwise Sync" folder in their own Drive.

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const SCOPES = 'https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/userinfo.email';
const DRIVE_API = 'https://www.googleapis.com/drive/v3';
const UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3';

function b64url(buf) {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

module.exports = function createGDrive({ net, shell, safeStorage, getState, setState, libDir, commit, saveNow, defaultClientId }) {
  let busy = false;

  function box() {
    const st = getState();
    if (!st.gdrive || typeof st.gdrive !== 'object') st.gdrive = {};
    return st.gdrive;
  }

  function enc(v) {
    if (!v) return '';
    if (safeStorage && safeStorage.isEncryptionAvailable()) {
      return `enc:${safeStorage.encryptString(String(v)).toString('base64')}`;
    }
    return `raw:${v}`;
  }

  function dec(v) {
    if (!v || typeof v !== 'string') return '';
    if (v.startsWith('enc:') && safeStorage && safeStorage.isEncryptionAvailable()) {
      try { return safeStorage.decryptString(Buffer.from(v.slice(4), 'base64')); } catch (_) { return ''; }
    }
    if (v.startsWith('raw:')) return v.slice(4);
    return v;
  }

  function clientIdOf() {
    const st = getState();
    return String((st.settings && st.settings.gdriveClientId) || defaultClientId || '').trim();
  }

  function status() {
    const g = box();
    const connected = !!(g.refreshEnc || g.accessEnc);
    return {
      connected,
      busy,
      email: g.email || '',
      lastSync: Number(g.lastSync) || 0,
      pdfCount: Object.keys(g.pdfMap || {}).length,
      hasClientId: !!clientIdOf(),
    };
  }

  async function ensureToken() {
    const g = box();
    const access = dec(g.accessEnc);
    if (access && Date.now() < (Number(g.exp) || 0) - 60000) return access;
    const refresh = dec(g.refreshEnc);
    const cid = clientIdOf();
    if (!refresh || !cid) throw new Error('not_connected');
    const body = new URLSearchParams({
      client_id: cid,
      grant_type: 'refresh_token',
      refresh_token: refresh,
    });
    const r = await net.fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });
    const j = await r.json();
    if (!r.ok || !j.access_token) throw new Error(j.error_description || j.error || 'token_refresh');
    g.accessEnc = enc(j.access_token);
    g.exp = Date.now() + (Number(j.expires_in) || 3500) * 1000;
    commit();
    return j.access_token;
  }

  async function connect(overrideClientId) {
    if (busy) return { error: 'busy' };
    const st = getState();
    if (overrideClientId) st.settings.gdriveClientId = String(overrideClientId).trim().slice(0, 200);
    const cid = clientIdOf();
    if (!cid) return { error: 'missing_client_id' };

    busy = true;
    const verifier = b64url(crypto.randomBytes(32));
    const challenge = b64url(crypto.createHash('sha256').update(verifier).digest());
    const stateTok = b64url(crypto.randomBytes(16));

    return new Promise((resolve) => {
      let settled = false;
      const done = (res) => {
        if (settled) return;
        settled = true;
        busy = false;
        try { srv.close(); } catch (_) { /* ignore */ }
        clearTimeout(timeout);
        resolve(res);
      };

      const srv = http.createServer(async (req, res) => {
        try {
          const u = new URL(req.url, 'http://127.0.0.1');
          if (u.pathname !== '/oauth2callback') { res.writeHead(404); res.end(); return; }
          const code = u.searchParams.get('code');
          const gotState = u.searchParams.get('state');
          const err = u.searchParams.get('error');
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end('<!doctype html><html><body style="font-family:Segoe UI,sans-serif;background:#0d0b18;color:#f4f2fb;display:grid;place-items:center;height:100vh;margin:0"><div style="text-align:center"><h2>Planorwise × Google Drive</h2><p>' + (err ? 'Authorization cancelled.' : 'Connected! You can close this tab and return to Planorwise.') + '</p></div></body></html>');
          if (err || !code || gotState !== stateTok) return done({ error: err || 'auth_cancelled' });

          const port = srv.address().port;
          const redirectUri = `http://127.0.0.1:${port}/oauth2callback`;
          const tr = await net.fetch('https://oauth2.googleapis.com/token', {
            method: 'POST',
            headers: { 'content-type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({
              client_id: cid,
              code,
              code_verifier: verifier,
              grant_type: 'authorization_code',
              redirect_uri: redirectUri,
            }).toString(),
          });
          const tj = await tr.json();
          if (!tr.ok || !tj.access_token) return done({ error: tj.error_description || tj.error || 'token_failed' });

          // Fetch email
          let email = '';
          try {
            const ur = await net.fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
              headers: { authorization: `Bearer ${tj.access_token}` },
            });
            const uj = await ur.json();
            email = uj.email || '';
          } catch (_) { /* optional */ }

          const g = box();
          g.accessEnc = enc(tj.access_token);
          if (tj.refresh_token) g.refreshEnc = enc(tj.refresh_token);
          g.exp = Date.now() + (Number(tj.expires_in) || 3500) * 1000;
          g.email = email;
          g.pdfMap = g.pdfMap || {};
          commit();
          done({ ok: true, status: status() });
        } catch (e) {
          done({ error: String(e.message || e) });
        }
      });

      const timeout = setTimeout(() => done({ error: 'timeout' }), 180000);
      srv.listen(0, '127.0.0.1', () => {
        const port = srv.address().port;
        const redirectUri = `http://127.0.0.1:${port}/oauth2callback`;
        const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({
          client_id: cid,
          redirect_uri: redirectUri,
          response_type: 'code',
          scope: SCOPES,
          access_type: 'offline',
          prompt: 'consent',
          code_challenge: challenge,
          code_challenge_method: 'S256',
          state: stateTok,
        }).toString()}`;
        shell.openExternal(authUrl);
      });
      srv.on('error', (e) => done({ error: String(e.message || e) }));
    });
  }

  function disconnect() {
    const st = getState();
    st.gdrive = {};
    commit();
    return { ok: true, status: status() };
  }

  async function ensureFolder(token) {
    const g = box();
    if (g.folderId) {
      const chk = await net.fetch(`${DRIVE_API}/files/${g.folderId}?fields=id,trashed`, {
        headers: { authorization: `Bearer ${token}` },
      });
      if (chk.ok) {
        const fj = await chk.json();
        if (fj && !fj.trashed) return g.folderId;
      }
    }
    const q = encodeURIComponent("name='Planorwise Sync' and mimeType='application/vnd.google-apps.folder' and trashed=false");
    const sr = await net.fetch(`${DRIVE_API}/files?q=${q}&fields=files(id,name)`, {
      headers: { authorization: `Bearer ${token}` },
    });
    const sj = await sr.json();
    if (sj.files && sj.files.length) {
      g.folderId = sj.files[0].id;
      return g.folderId;
    }
    const cr = await net.fetch(`${DRIVE_API}/files`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Planorwise Sync', mimeType: 'application/vnd.google-apps.folder' }),
    });
    const cj = await cr.json();
    if (!cr.ok || !cj.id) throw new Error('folder_create');
    g.folderId = cj.id;
    return g.folderId;
  }

  async function findFile(token, folderId, name) {
    const safe = name.replace(/'/g, "\\'");
    const q = encodeURIComponent(`name='${safe}' and '${folderId}' in parents and trashed=false`);
    const r = await net.fetch(`${DRIVE_API}/files?q=${q}&fields=files(id,name,modifiedTime,size)`, {
      headers: { authorization: `Bearer ${token}` },
    });
    const j = await r.json();
    return (j.files && j.files[0]) || null;
  }

  async function uploadFile(token, folderId, name, mime, buf, existingId) {
    if (existingId) {
      const r = await net.fetch(`${UPLOAD_API}/files/${existingId}?uploadType=media`, {
        method: 'PATCH',
        headers: { authorization: `Bearer ${token}`, 'content-type': mime },
        body: buf,
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ? j.error.message : 'upload_patch');
      return j.id || existingId;
    }
    const boundary = `pw_${Date.now().toString(36)}`;
    const meta = JSON.stringify({ name, parents: [folderId] });
    const head = Buffer.from(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${boundary}\r\nContent-Type: ${mime}\r\n\r\n`);
    const tail = Buffer.from(`\r\n--${boundary}--`);
    const body = Buffer.concat([head, buf, tail]);
    const r = await net.fetch(`${UPLOAD_API}/files?uploadType=multipart&fields=id`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': `multipart/related; boundary=${boundary}` },
      body,
    });
    const j = await r.json();
    if (!r.ok || !j.id) throw new Error(j.error ? j.error.message : 'upload_new');
    return j.id;
  }

  async function syncUp() {
    if (busy) return { error: 'busy' };
    busy = true;
    try {
      const token = await ensureToken();
      const folderId = await ensureFolder(token);
      const g = box();
      g.pdfMap = g.pdfMap || {};
      const st = getState();

      // 1. Upload every document PDF/HTML in library/
      const dir = libDir();
      for (const d of st.docs || []) {
        for (const ext of ['.pdf', '.html']) {
          const fp = path.join(dir, d.id + ext);
          if (!fs.existsSync(fp)) continue;
          const key = d.id + ext;
          if (g.pdfMap[key]) continue; // already synced in Drive
          const raw = fs.readFileSync(fp);
          const mime = ext === '.pdf' ? 'application/pdf' : 'text/html';
          const existing = await findFile(token, folderId, key);
          const fid = await uploadFile(token, folderId, key, mime, raw, existing ? existing.id : null);
          g.pdfMap[key] = fid;
        }
      }

      // 2. Upload full app state JSON (without private OAuth / login secrets)
      const { account, gdrive, ...clean } = st;
      const stateBuf = Buffer.from(JSON.stringify({ ...clean, syncedAt: Date.now() }), 'utf8');
      const existingState = g.stateFileId ? { id: g.stateFileId } : await findFile(token, folderId, 'planorwise-state.json');
      g.stateFileId = await uploadFile(token, folderId, 'planorwise-state.json', 'application/json', stateBuf, existingState ? existingState.id : null);
      g.lastSync = Date.now();
      commit();
      return { ok: true, status: status() };
    } catch (e) {
      return { error: String(e.message || e) };
    } finally {
      busy = false;
    }
  }

  async function restore() {
    if (busy) return { error: 'busy' };
    busy = true;
    try {
      const token = await ensureToken();
      const folderId = await ensureFolder(token);
      const stateFile = await findFile(token, folderId, 'planorwise-state.json');
      if (!stateFile) return { error: 'no_backup' };
      const r = await net.fetch(`${DRIVE_API}/files/${stateFile.id}?alt=media`, {
        headers: { authorization: `Bearer ${token}` },
      });
      if (!r.ok) throw new Error('download_state');
      const remote = await r.json();

      // Download all PDFs/HTMLs in folder that are missing locally
      const q = encodeURIComponent(`'${folderId}' in parents and trashed=false`);
      const lr = await net.fetch(`${DRIVE_API}/files?q=${q}&pageSize=500&fields=files(id,name)`, {
        headers: { authorization: `Bearer ${token}` },
      });
      const lj = await lr.json();
      const dir = libDir();
      fs.mkdirSync(dir, { recursive: true });
      const pdfMap = {};
      let downloaded = 0;
      for (const f of lj.files || []) {
        if (!f.name || f.name === 'planorwise-state.json') continue;
        if (!/\.(pdf|html)$/i.test(f.name)) continue;
        pdfMap[f.name] = f.id;
        const dest = path.join(dir, path.basename(f.name));
        if (!fs.existsSync(dest)) {
          const fr = await net.fetch(`${DRIVE_API}/files/${f.id}?alt=media`, {
            headers: { authorization: `Bearer ${token}` },
          });
          if (fr.ok) {
            const ab = await fr.arrayBuffer();
            fs.writeFileSync(dest, Buffer.from(ab));
            downloaded++;
          }
        }
      }

      // Preserve current login account & gdrive credentials while restoring synced data
      const cur = getState();
      setState({
        ...remote,
        account: cur.account,
        gdrive: { ...cur.gdrive, pdfMap, stateFileId: stateFile.id, lastSync: Date.now() },
      });
      saveNow();
      commit();
      return { ok: true, downloaded, status: status() };
    } catch (e) {
      return { error: String(e.message || e) };
    } finally {
      busy = false;
    }
  }

  return { status, connect, disconnect, syncUp, restore };
};

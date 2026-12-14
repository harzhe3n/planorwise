'use strict';
// Bridge to the compiled Rust native worker (`bin/pw-engine.exe`).
// Runs a single idle-blocking process (0% idle CPU, ~1.5 MB RAM) that handles
// streaming SHA-256 verification, atomic disk persistence, and stroke
// simplification off the Electron JS thread. Falls back cleanly to JS if the
// binary is absent.

const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

let proc = null;
let buf = '';
let reqId = 0;
let ready = false;
const pending = new Map();

function binPath() {
  const candidates = [
    path.join(__dirname, 'bin', process.platform === 'win32' ? 'pw-engine.exe' : 'pw-engine'),
    path.join(__dirname.replace('app.asar', 'app.asar.unpacked'), 'bin', process.platform === 'win32' ? 'pw-engine.exe' : 'pw-engine'),
  ];
  return candidates.find((p) => fs.existsSync(p)) || null;
}

function start() {
  if (proc) return true;
  const exe = binPath();
  if (!exe) return false;
  try {
    proc = spawn(exe, ['--worker'], { stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true });
    ready = true;
    proc.stdout.setEncoding('utf8');
    proc.stdout.on('data', (chunk) => {
      buf += chunk;
      let nl;
      while ((nl = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, nl).replace(/\r$/, '');
        buf = buf.slice(nl + 1);
        if (!line) continue;
        const p1 = line.indexOf('\t');
        const p2 = p1 >= 0 ? line.indexOf('\t', p1 + 1) : -1;
        if (p1 < 0 || p2 < 0) continue;
        const status = line.slice(0, p1);
        const id = line.slice(p1 + 1, p2);
        const payload = line.slice(p2 + 1);
        const cb = pending.get(id);
        if (!cb) continue;
        pending.delete(id);
        if (status === 'OK') cb.resolve(payload);
        else cb.reject(new Error(payload));
      }
    });
    proc.on('exit', () => {
      proc = null;
      ready = false;
      for (const cb of pending.values()) cb.reject(new Error('worker exited'));
      pending.clear();
    });
    proc.on('error', () => {
      proc = null;
      ready = false;
    });
    return true;
  } catch (_) {
    proc = null;
    ready = false;
    return false;
  }
}

function call(cmd, ...args) {
  if (!start()) return Promise.reject(new Error('no-rust'));
  return new Promise((resolve, reject) => {
    const id = String(++reqId);
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error('timeout'));
    }, 15000);
    pending.set(id, {
      resolve: (v) => { clearTimeout(timer); resolve(v); },
      reject: (e) => { clearTimeout(timer); reject(e); },
    });
    try {
      const cleanArgs = args.map((a) => String(a).replace(/[\r\n]/g, ' '));
      proc.stdin.write(`${cmd}\t${id}${cleanArgs.length ? `\t${cleanArgs.join('\t')}` : ''}\n`);
    } catch (e) {
      clearTimeout(timer);
      pending.delete(id);
      reject(e);
    }
  });
}

async function sha256(filePath) {
  try {
    return await call('SHA256', filePath);
  } catch (_) {
    return new Promise((resolve, reject) => {
      const h = crypto.createHash('sha256');
      const s = fs.createReadStream(filePath);
      s.on('data', (d) => h.update(d));
      s.on('end', () => resolve(h.digest('hex')));
      s.on('error', reject);
    });
  }
}

async function atomicWrite(filePath, content) {
  try {
    await call('WRITE', filePath, content);
    return true;
  } catch (_) {
    const tmp = `${filePath}.tmp`;
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    await fs.promises.writeFile(tmp, content, 'utf8');
    try { await fs.promises.rename(tmp, filePath); }
    catch (_) {
      try { await fs.promises.unlink(filePath); } catch (__) { /* ignore */ }
      await fs.promises.rename(tmp, filePath);
    }
    return true;
  }
}

function rdpJs(pts, eps) {
  if (pts.length <= 2) return pts;
  const epsSq = eps * eps;
  const keep = new Uint8Array(pts.length);
  keep[0] = 1;
  keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [s, e] = stack.pop();
    if (e <= s + 1) continue;
    const [ax, ay] = pts[s];
    const [bx, by] = pts[e];
    const dx = bx - ax;
    const dy = by - ay;
    const l2 = dx * dx + dy * dy;
    let maxD = -1;
    let idx = s;
    for (let i = s + 1; i < e; i++) {
      const [px, py] = pts[i];
      let d;
      if (l2 <= 1e-12) d = (px - ax) ** 2 + (py - ay) ** 2;
      else {
        const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2));
        d = (px - (ax + t * dx)) ** 2 + (py - (ay + t * dy)) ** 2;
      }
      if (d > maxD) { maxD = d; idx = i; }
    }
    if (maxD > epsSq) { keep[idx] = 1; stack.push([s, idx], [idx, e]); }
  }
  return pts.filter((_, i) => keep[i]);
}

async function simplifyStroke(points, eps = 0.0015) {
  if (!Array.isArray(points) || points.length <= 3) return points;
  try {
    const raw = points.map((p) => `${Number(p[0]).toFixed(4)},${Number(p[1]).toFixed(4)}`).join(';');
    const res = await call('SIMPLIFY', eps, raw);
    if (!res) return points;
    return res.split(';').map((pair) => {
      const [x, y] = pair.split(',');
      return [Number(x), Number(y)];
    }).filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]));
  } catch (_) {
    return rdpJs(points, eps);
  }
}

function info() {
  const hasBin = !!binPath();
  if (hasBin && !proc) start();
  return { rust: ready && !!proc, backend: ready && !!proc ? 'Rust native (pw-engine)' : 'Node.js fallback' };
}

function stop() {
  if (!proc) return;
  try { proc.stdin.end(); } catch (_) { /* ignore */ }
  try { proc.kill(); } catch (_) { /* ignore */ }
  proc = null;
  ready = false;
}

module.exports = { sha256, atomicWrite, simplifyStroke, info, stop, start };

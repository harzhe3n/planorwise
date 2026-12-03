// Draws the Planorwise icons from assets/icon.svg:
//   assets/icon-{16,32,64,256,512}.png, assets/icon.ico (16 to 256 px),
//   build-res/installerSidebar.bmp and installerHeader.bmp (installer art).
// Run with: npm run icons
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const ASSETS = path.join(ROOT, 'assets');
const BUILD = path.join(ROOT, 'build-res');

// Started from plain Node: start this same file again inside Electron.
if (!process.versions.electron || process.env.ELECTRON_RUN_AS_NODE) {
  const { spawnSync } = require('child_process');
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  const r = spawnSync(require('electron'), [__filename], { env, stdio: 'inherit' });
  process.exit(r.status == null ? 1 : r.status);
}

const { app, BrowserWindow } = require('electron');

const PNG_SIZES = [16, 32, 64, 256, 512];
const ICO_SIZES = [16, 20, 24, 32, 40, 48, 64, 256];

// Runs inside the hidden page. Returns PNGs (base64) and raw RGBA pixels.
const PAGE_CODE = `async (iconSvg, markSvg, pngSizes, rawSizes) => {
  const load = async (svg) => {
    const img = new Image();
    img.src = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svg)));
    await img.decode();
    return img;
  };
  const icon = await load(iconSvg);
  const mark = await load(markSvg);
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
  const out = { png: {}, raw: {} };
  for (const s of new Set([...pngSizes, ...rawSizes])) {
    const [c, g] = canvas(s, s);
    g.imageSmoothingQuality = 'high';
    g.drawImage(icon, 0, 0, s, s);
    if (pngSizes.includes(s)) out.png[s] = c.toDataURL('image/png').split(',')[1];
    if (rawSizes.includes(s)) out.raw[s] = Array.from(g.getImageData(0, 0, s, s).data);
  }

  const glow = (g, x, y, r, color, a) => {
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, color.replace('A', a)); gr.addColorStop(1, color.replace('A', 0));
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  };
  const wordmark = (g, x, y, size, align, dark) => {
    g.font = '700 ' + size + 'px "Segoe UI", sans-serif';
    g.textBaseline = 'alphabetic';
    const a = 'Planor', b = 'wise';
    const wa = g.measureText(a).width, wb = g.measureText(b).width;
    let left = align === 'center' ? x - (wa + wb) / 2 : x;
    g.textAlign = 'left';
    g.fillStyle = dark ? '#1a1236' : '#f3efff'; g.fillText(a, left, y);
    g.fillStyle = dark ? '#7c3aed' : '#a78bfa'; g.fillText(b, left + wa, y);
  };

  // Installer sidebar (welcome and finish pages): 164 x 314.
  {
    const [c, g] = canvas(164, 314);
    const bg = g.createLinearGradient(0, 0, 164, 314);
    bg.addColorStop(0, '#140f2b'); bg.addColorStop(1, '#06050c');
    g.fillStyle = bg; g.fillRect(0, 0, 164, 314);
    glow(g, 30, 40, 150, 'rgba(99,102,241,A)', 0.45);
    glow(g, 140, 250, 170, 'rgba(217,70,239,A)', 0.4);
    glow(g, 82, 120, 90, 'rgba(124,58,237,A)', 0.35);
    g.drawImage(mark, 22, 52, 120, 120);
    wordmark(g, 82, 212, 24, 'center', false);
    g.font = '400 11px "Segoe UI", sans-serif'; g.textAlign = 'center';
    g.fillStyle = 'rgba(228,220,255,.7)';
    g.fillText('Plan · Focus · Study', 82, 234);
    out.sidebar = Array.from(g.getImageData(0, 0, 164, 314).data);
  }
  // Installer header (top of the other pages, white background): 150 x 57.
  {
    const [c, g] = canvas(150, 57);
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, 150, 57);
    g.drawImage(icon, 8, 10, 37, 37);
    wordmark(g, 51, 36, 18, 'left', true);
    out.header = Array.from(g.getImageData(0, 0, 150, 57).data);
  }
  return out;
}`;

// 32-bit icon entry (BITMAPINFOHEADER + bottom-up BGRA + AND mask).
function dib(rgba, s) {
  const maskRow = Math.ceil(s / 32) * 4;
  const buf = Buffer.alloc(40 + s * s * 4 + maskRow * s);
  buf.writeUInt32LE(40, 0);
  buf.writeInt32LE(s, 4);
  buf.writeInt32LE(s * 2, 8);
  buf.writeUInt16LE(1, 12);
  buf.writeUInt16LE(32, 14);
  buf.writeUInt32LE(s * s * 4 + maskRow * s, 20);
  let o = 40;
  for (let y = s - 1; y >= 0; y--) {
    for (let x = 0; x < s; x++) {
      const i = (y * s + x) * 4;
      buf[o++] = rgba[i + 2]; buf[o++] = rgba[i + 1]; buf[o++] = rgba[i]; buf[o++] = rgba[i + 3];
    }
  }
  for (let y = s - 1; y >= 0; y--) {
    for (let x = 0; x < s; x++) {
      if (rgba[(y * s + x) * 4 + 3] === 0) buf[o + (x >> 3)] |= 0x80 >> (x & 7);
    }
    o += maskRow;
  }
  return buf;
}

function ico(entries) {
  const head = Buffer.alloc(6 + entries.length * 16);
  head.writeUInt16LE(0, 0);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(entries.length, 4);
  let offset = head.length;
  entries.forEach(({ size, data }, i) => {
    const o = 6 + i * 16;
    head[o] = size >= 256 ? 0 : size;
    head[o + 1] = size >= 256 ? 0 : size;
    head.writeUInt16LE(1, o + 4);
    head.writeUInt16LE(32, o + 6);
    head.writeUInt32LE(data.length, o + 8);
    head.writeUInt32LE(offset, o + 12);
    offset += data.length;
  });
  return Buffer.concat([head, ...entries.map((e) => e.data)]);
}

// 24-bit Windows bitmap, which is what the NSIS installer pages accept.
function bmp(rgba, w, h) {
  const row = Math.ceil((w * 3) / 4) * 4;
  const buf = Buffer.alloc(54 + row * h);
  buf.write('BM', 0, 'ascii');
  buf.writeUInt32LE(buf.length, 2);
  buf.writeUInt32LE(54, 10);
  buf.writeUInt32LE(40, 14);
  buf.writeInt32LE(w, 18);
  buf.writeInt32LE(h, 22);
  buf.writeUInt16LE(1, 26);
  buf.writeUInt16LE(24, 28);
  buf.writeUInt32LE(row * h, 34);
  buf.writeInt32LE(2835, 38);
  buf.writeInt32LE(2835, 42);
  for (let y = 0; y < h; y++) {
    let o = 54 + (h - 1 - y) * row;
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      buf[o++] = rgba[i + 2]; buf[o++] = rgba[i + 1]; buf[o++] = rgba[i];
    }
  }
  return buf;
}

app.disableHardwareAcceleration();
app.whenReady().then(async () => {
  try {
    const iconSvg = fs.readFileSync(path.join(ASSETS, 'icon.svg'), 'utf8');
    const markSvg = fs.readFileSync(path.join(ASSETS, 'logo-mark.svg'), 'utf8');
    const win = new BrowserWindow({ show: false, width: 600, height: 600 });
    await win.loadURL('data:text/html,<!doctype html><meta charset=utf-8><body>');
    const rawSizes = ICO_SIZES.filter((s) => s < 256);
    const r = await win.webContents.executeJavaScript(
      `(${PAGE_CODE})(${JSON.stringify(iconSvg)}, ${JSON.stringify(markSvg)}, ${JSON.stringify([...PNG_SIZES, 256])}, ${JSON.stringify(rawSizes)})`,
    );
    for (const s of PNG_SIZES) fs.writeFileSync(path.join(ASSETS, `icon-${s}.png`), Buffer.from(r.png[s], 'base64'));
    const entries = ICO_SIZES.map((s) => ({ size: s, data: s >= 256 ? Buffer.from(r.png[s], 'base64') : dib(r.raw[s], s) }));
    fs.writeFileSync(path.join(ASSETS, 'icon.ico'), ico(entries));
    fs.mkdirSync(BUILD, { recursive: true });
    fs.writeFileSync(path.join(BUILD, 'installerSidebar.bmp'), bmp(r.sidebar, 164, 314));
    fs.writeFileSync(path.join(BUILD, 'uninstallerSidebar.bmp'), bmp(r.sidebar, 164, 314));
    fs.writeFileSync(path.join(BUILD, 'installerHeader.bmp'), bmp(r.header, 150, 57));
    console.log('Icons written to assets/ and installer art to build-res/');
    app.exit(0);
  } catch (e) {
    console.error(e);
    app.exit(1);
  }
});

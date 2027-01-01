'use strict';
// Copies the web app assets (`src/`, `assets/`, `pdfjs-dist/build`) into both
// mobile targets (`mobile/ios-xtool/Sources/PlanorwiseMobile/Resources/www`
// and `mobile/capacitor/www`) so iOS (xtool) and Android (Capacitor) stay in sync.
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const TARGETS = [
  path.join(ROOT, 'mobile', 'ios-xtool', 'Sources', 'PlanorwiseMobile', 'Resources', 'www'),
  path.join(ROOT, 'mobile', 'capacitor', 'www'),
];

function copyDir(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const ent of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, ent.name);
    const d = path.join(dst, ent.name);
    if (ent.isDirectory()) copyDir(s, d);
    else fs.copyFileSync(s, d);
  }
}

for (const out of TARGETS) {
  fs.rmSync(out, { recursive: true, force: true });
  copyDir(path.join(ROOT, 'src'), path.join(out, 'src'));
  copyDir(path.join(ROOT, 'assets'), path.join(out, 'assets'));
  const pdfDst = path.join(out, 'node_modules', 'pdfjs-dist', 'build');
  fs.mkdirSync(pdfDst, { recursive: true });
  for (const f of ['pdf.min.mjs', 'pdf.worker.min.mjs']) {
    const src = path.join(ROOT, 'node_modules', 'pdfjs-dist', 'build', f);
    if (fs.existsSync(src)) fs.copyFileSync(src, path.join(pdfDst, f));
  }
  fs.writeFileSync(path.join(out, 'index.html'), '<!doctype html><meta http-equiv="refresh" content="0;url=src/app/index.html">');
  console.log('Synced mobile bundle ->', path.relative(ROOT, out));
}

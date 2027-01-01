#!/usr/bin/env bash
# Auto-updates a live Planorwise VPS server in place (preserves all accounts,
# keys, rooms & FIB payments) and publishes v2.4.0 to the in-app Update Inbox.
set -euo pipefail

VER="2.4.0"
URL="https://github.com/harzhe3n/planorwise/releases/download/v2.4.0/Planorwise-Setup-2.4.0.exe"
SHA="e14551104d2d0cf88f6b0cbd281935ff83a0899171fc3571496a41327ea6576b"
RAW="https://raw.githubusercontent.com/harzhe3n/planorwise/main/server"

PID=$(pgrep -f "node.*server\.js" | head -n 1 || true)
if [ -z "$PID" ]; then
  echo "Could not find running node server.js process. Checking /opt/planorwise/server..."
  SRV_DIR="/opt/planorwise/server"
  ADMIN_KEY=""
  PORT="8787"
else
  SRV_DIR=$(readlink -f "/proc/$PID/cwd")
  ADMIN_KEY=$(tr '\0' '\n' < "/proc/$PID/environ" | sed -n 's/^ADMIN_KEY=//p' | head -n 1 || true)
  PORT=$(tr '\0' '\n' < "/proc/$PID/environ" | sed -n 's/^PORT=//p' | head -n 1 || true)
  PORT="${PORT:-8787}"
fi

echo "==> Found server dir: $SRV_DIR (port $PORT)"
if [ ! -d "$SRV_DIR" ]; then
  echo "ERROR: Server directory $SRV_DIR does not exist." >&2
  exit 1
fi

cd "$SRV_DIR"
if [ -d data ]; then
  BAK="data.bak-$(date +%F-%H%M%S)"
  cp -a data "$BAK"
  echo "==> Backed up live data -> $SRV_DIR/$BAK"
fi

echo "==> Updating server.js, accounts.js, admin.html..."
curl -fsSL "$RAW/server.js" -o server.js
curl -fsSL "$RAW/accounts.js" -o accounts.js
curl -fsSL "$RAW/admin.html" -o admin.html

echo "==> Restarting server..."
UNIT=$(systemctl list-units --type=service --all --no-legend 2>/dev/null | awk '{print $1}' | grep -i planorwise | head -n 1 || true)
if [ -n "$UNIT" ]; then
  systemctl restart "$UNIT"
  echo "==> Restarted systemd service: $UNIT"
elif command -v pm2 >/dev/null 2>&1; then
  pm2 restart all
  echo "==> Restarted via pm2"
else
  echo "WARNING: Restart your node server.js process manually."
fi

sleep 2

if [ -n "$ADMIN_KEY" ]; then
  echo "==> Publishing Planorwise v$VER to live Update Inbox..."
  curl -fsS -X POST "http://127.0.0.1:${PORT}/api/admin/update" \
    -H "Content-Type: application/json" \
    -H "x-admin-key: ${ADMIN_KEY}" \
    -d "{\"version\":\"${VER}\",\"title\":\"Planorwise ${VER} — Seminar Studio, Arabic, FIB Pro, Google Drive & 35 Themes\",\"url\":\"${URL}\",\"sha256\":\"${SHA}\",\"notes\":\"- Seminar Studio with 8 templates, 9 shapes, images, Presenter Mode & HTML export\\n- Application Behaviour settings: App Text Size, Notes Text Size & custom Crosshair\\n- Animated Startup Loading Screen & organized sectioned sidebar\\n- Multi-colour highlight pencils (Notes & PDF) + Node pads & canvas drawing pencil\\n- Arabic (RTL) language + 10 distinct new themes (35 total)\\n- FIB \$5 Pro upgrade (7514499567, 24h activation) + Google Drive Cloud Sync\\n- iOS (xtool) & Android mobile publishing kit\"}"
  echo ""
  echo "==> Your ADMIN_KEY (for https://203-161-50-135.sslip.io/admin): $ADMIN_KEY"
else
  echo "WARNING: ADMIN_KEY not found in running process environment."
fi

echo "==> Live /api/updates check:"
curl -fsS "http://127.0.0.1:${PORT}/api/updates"
echo ""
echo "DONE!"

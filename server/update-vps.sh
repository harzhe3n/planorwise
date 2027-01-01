#!/usr/bin/env bash
# Auto-updates Planorwise's live systemd service (`planorwise-rooms.service`)
# in place, preserves all live data, and publishes v2.4.0 to Update Inbox.
set -euo pipefail

VER="2.4.0"
URL="https://github.com/harzhe3n/planorwise/releases/download/v2.4.0/Planorwise-Setup-2.4.0.exe"
SHA="e14551104d2d0cf88f6b0cbd281935ff83a0899171fc3571496a41327ea6576b"
RAW="https://raw.githubusercontent.com/harzhe3n/planorwise/main/server"

UNIT=$(systemctl list-units --type=service --all --no-legend 2>/dev/null | awk '{print $1}' | grep -i planorwise | head -n 1 || true)
if [ -z "$UNIT" ]; then
  echo "ERROR: Could not find planorwise systemd service." >&2
  exit 1
fi

SRV_DIR=$(systemctl show "$UNIT" -p WorkingDirectory --value || true)
PID=$(systemctl show "$UNIT" -p MainPID --value || true)

if [ -z "$SRV_DIR" ] && [ -n "$PID" ] && [ "$PID" != "0" ] && [ -e "/proc/$PID/cwd" ]; then
  SRV_DIR=$(readlink -f "/proc/$PID/cwd")
fi

ADMIN_KEY=""
PORT="8787"
if [ -n "$PID" ] && [ "$PID" != "0" ] && [ -r "/proc/$PID/environ" ]; then
  ADMIN_KEY=$(tr '\0' '\n' < "/proc/$PID/environ" | sed -n 's/^ADMIN_KEY=//p' | head -n 1 || true)
  PORT=$(tr '\0' '\n' < "/proc/$PID/environ" | sed -n 's/^PORT=//p' | head -n 1 || true)
  PORT="${PORT:-8787}"
fi
if [ -z "$ADMIN_KEY" ]; then
  ENV_LINE=$(systemctl show "$UNIT" -p Environment --value || true)
  ADMIN_KEY=$(echo "$ENV_LINE" | tr ' ' '\n' | sed -n 's/^ADMIN_KEY=//p' | head -n 1 || true)
fi

echo "==> Service   : $UNIT (PID $PID)"
echo "==> Server dir: $SRV_DIR (port $PORT)"
if [ -z "$SRV_DIR" ] || [ ! -d "$SRV_DIR" ]; then
  echo "ERROR: Could not determine valid server directory for $UNIT." >&2
  systemctl cat "$UNIT"
  exit 1
fi

cd "$SRV_DIR"
if [ -d data ]; then
  BAK="data.bak-$(date +%F-%H%M%S)"
  cp -a data "$BAK"
  echo "==> Backed up live data -> $SRV_DIR/$BAK"
fi

echo "==> Updating Planorwise server.js, accounts.js, admin.html..."
curl -fsSL "$RAW/server.js" -o server.js
curl -fsSL "$RAW/accounts.js" -o accounts.js
curl -fsSL "$RAW/admin.html" -o admin.html

echo "==> Restarting $UNIT..."
systemctl restart "$UNIT"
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
  echo "WARNING: ADMIN_KEY not found in $UNIT environment."
fi

echo "==> Live /api/updates check:"
curl -fsS "http://127.0.0.1:${PORT}/api/updates"
echo ""
echo "DONE!"

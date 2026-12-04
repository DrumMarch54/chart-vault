#!/usr/bin/env bash
# A SECOND, EMPTY Chart Vault on the same VPS (for a friend). Safe to run again.
# Usage (as root, in the Hostinger web console):
#   bash /root/chart-vault/deploy/install-copy.sh friend
# Makes /root/chart-vault-<name> (its own code), /root/chart-vault-<name>-data (its own
# empty vault), its own password, port and service chart-vault-<name>, and updates itself
# from main every minute like the main copy. The main copy is never touched.
set -e
NAME=$(echo "${1:-friend}" | tr -cd 'a-z0-9-')
[ -n "$NAME" ] || { echo "Give a short name, letters only, e.g. friend"; exit 1; }
MAIN=/root/chart-vault
APP_DIR=/root/chart-vault-$NAME
SERVICE=chart-vault-$NAME

echo "== Chart Vault copy: $NAME =="

# 1. Its own code, cloned from the main copy, then pointed at GitHub like it.
if [ ! -d "$APP_DIR/.git" ]; then
  git clone -q "$MAIN" "$APP_DIR"
  git -C "$APP_DIR" remote set-url origin "$(git -C "$MAIN" remote get-url origin)"
fi
cd "$APP_DIR"
git fetch -q origin main
git checkout -q -B main origin/main
npm ci --omit=dev --no-audit --no-fund >/dev/null
echo "Code and dependencies ready."

# 2. Its own .env: new password, next free port, its own data folder (only made once).
if [ ! -f .env ]; then
  PORT=8091
  while ss -ltn 2>/dev/null | grep -q ":${PORT} " || grep -qs "^PORT=${PORT}$" /root/chart-vault*/.env; do PORT=$((PORT + 1)); done
  PW=$(head -c 18 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 16)
  cat > .env <<ENV
WEB_TOKEN=$PW
PORT=$PORT
HOST=127.0.0.1
DATA_DIR=/root/chart-vault-$NAME-data
BACKUP_DIR=/root/chart-vault-$NAME-backups
AUTODEPLOY_LOG=/root/chart-vault-$NAME-autodeploy.log
ENV
  chmod 600 .env
fi
PORT=$(grep -E '^PORT=' .env | cut -d= -f2-)
PW=$(grep -E '^WEB_TOKEN=' .env | cut -d= -f2-)

# 3. Its own service, capped so it can never starve the main apps of memory.
sed -e "s#/root/chart-vault#$APP_DIR#g" -e "s#^Description=.*#Description=Chart Vault copy: $NAME#" \
  -e "s#^\[Service\]#[Service]\nMemoryHigh=400M\nMemoryMax=700M#" \
  "$MAIN/deploy/chart-vault.service" > "/etc/systemd/system/$SERVICE.service"
systemctl daemon-reload
systemctl enable -q "$SERVICE"
systemctl restart "$SERVICE"

# 4. Updates every minute with the same script as the main copy, its own folder and log.
LINE="* * * * * APP_DIR=$APP_DIR SERVICE=$SERVICE LOG=/root/chart-vault-$NAME-autodeploy.log STATE=/root/chart-vault-$NAME-autodeploy.state DEPLOYED=/root/chart-vault-$NAME-autodeploy.deployed /root/chart-vault-autodeploy.sh"
( crontab -l 2>/dev/null | grep -v "SERVICE=$SERVICE " ; echo "$LINE" ) | crontab -
systemctl restart cron 2>/dev/null || true
git rev-parse HEAD > "/root/chart-vault-$NAME-autodeploy.deployed"

# 5. Check.
sleep 3
if curl -s -m 5 "http://127.0.0.1:${PORT}/api/health" | grep -q '"ok":true'; then
  echo
  echo "SUCCESS: the copy '$NAME' is running on port $PORT."
  echo "Her password:  $PW"
  echo "Next: Cloudflare, add a public hostname pointing to  localhost:${PORT}"
else
  echo
  echo "Something is wrong. Last log lines:"
  journalctl -u "$SERVICE" -n 20 --no-pager
  exit 1
fi

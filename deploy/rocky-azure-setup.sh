#!/usr/bin/env bash
# Rocky Linux (8/9) on Azure VM (2 GB RAM / 16 GB SSD) — Lightweight Production Setup
# Runs native Node.js 22 + SQLite (WAL) + Host Nginx + systemd (~60-90 MB RAM total!)
# Optional: pass --with-redis as 2nd arg to enable lightweight local Redis (128 MB cap)
#
# Usage:
#   bash deploy/rocky-azure-setup.sh yourdomain.com
#   bash deploy/rocky-azure-setup.sh yourdomain.com --with-redis
set -euo pipefail

DOMAIN="${1:-yourdomain.com}"
WITH_REDIS="${2:-}"
APP_DIR="/opt/ap-enterprises"
BACKUP_DIR="/opt/ap-backups"
RUN_USER="${SUDO_USER:-$USER}"
if [ "$RUN_USER" = "root" ]; then RUN_USER="azureuser"; fi

echo "=== [1/8] Keeping 16 GB SSD healthy (journald cap + 2 GB swap) ==="
sudo mkdir -p /etc/systemd/journald.conf.d
sudo tee /etc/systemd/journald.conf.d/size-limit.conf >/dev/null <<'EOF'
[Journal]
SystemMaxUse=100M
RuntimeMaxUse=50M
MaxRetentionSec=7day
EOF
sudo systemctl restart systemd-journald || true

if ! swapon --show | grep -q '/swapfile'; then
  if [ "$(df -Pm / | awk 'NR==2{print $4}')" -gt 3500 ]; then
    sudo fallocate -l 2G /swapfile 2>/dev/null || sudo dd if=/dev/zero of=/swapfile bs=1M count=2048 status=none
    sudo chmod 600 /swapfile
    sudo mkswap /swapfile
    sudo swapon /swapfile
    grep -q '/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab >/dev/null
    echo 'vm.swappiness=10' | sudo tee /etc/sysctl.d/99-swap.conf >/dev/null
    sudo sysctl -p /etc/sysctl.d/99-swap.conf >/dev/null || true
    echo "Created 2 GB swapfile."
  else
    echo "Skipping swapfile (free disk < 3.5 GB)."
  fi
fi

echo "=== [2/8] Installing base packages, Nginx & Certbot (dnf) ==="
sudo dnf install -y epel-release
sudo dnf install -y curl git sqlite nginx certbot python3-certbot-nginx fail2ban

echo "=== [3/8] Installing Node.js 22 ==="
NODE_OK=0
if command -v node >/dev/null 2>&1; then
  MAJOR="$(node -v | sed 's/^v//' | cut -d. -f1)"
  [ "$MAJOR" -ge 22 ] && NODE_OK=1
fi
if [ "$NODE_OK" -eq 0 ]; then
  curl -fsSL https://rpm.nodesource.com/setup_22.x | sudo bash -
  sudo dnf install -y nodejs
fi
node -v

echo "=== [4/8] Optional lightweight Redis (128 MB maxmemory) ==="
USE_REDIS="false"
if [ "$WITH_REDIS" = "--with-redis" ]; then
  sudo dnf install -y redis
  REDIS_CONF="/etc/redis/redis.conf"
  [ -f "$REDIS_CONF" ] || REDIS_CONF="/etc/redis.conf"
  if [ -f "$REDIS_CONF" ]; then
    sudo tee -a "$REDIS_CONF" >/dev/null <<'EOF'

# A.P. Enterprises low-RAM tuning (Azure 2 GB VM)
bind 127.0.0.1 -::1
maxmemory 128mb
maxmemory-policy allkeys-lru
appendonly no
save ""
EOF
  fi
  sudo systemctl enable --now redis
  USE_REDIS="true"
  echo "Redis enabled (bound to localhost 127.0.0.1, capped at 128 MB)."
fi

echo "=== [5/8] Opening firewalld (80/443) & configuring SELinux for Nginx ==="
if systemctl is-active --quiet firewalld; then
  sudo firewall-cmd --permanent --add-service=http
  sudo firewall-cmd --permanent --add-service=https
  sudo firewall-cmd --reload
fi
# CRITICAL on Rocky Linux: allow Nginx to proxy to 127.0.0.1:8080 (prevents 502 Permission denied!)
if command -v setsebool >/dev/null 2>&1; then
  sudo setsebool -P httpd_can_network_connect 1 || true
fi

echo "=== [6/8] Creating .env secrets (preserves existing .env) ==="
sudo mkdir -p "$APP_DIR/data" "$BACKUP_DIR"
sudo chown -R "$RUN_USER:$RUN_USER" "$APP_DIR/data" "$BACKUP_DIR"

if [ ! -f "$APP_DIR/.env" ]; then
  JWT_SEC="$(openssl rand -hex 48)"
  ADM_PW="Adm$(openssl rand -base64 12 | tr -dc 'A-Za-z0-9' | head -c 14)9!"
  STF_PW="Stf$(openssl rand -base64 12 | tr -dc 'A-Za-z0-9' | head -c 14)9!"
  VIW_PW="Viw$(openssl rand -base64 12 | tr -dc 'A-Za-z0-9' | head -c 14)9!"
  REDIS_LINE=""
  if [ "$USE_REDIS" = "true" ]; then
    REDIS_LINE="REDIS_URL=redis://127.0.0.1:6379"
  fi
  cat > "$APP_DIR/.env" <<EOF
NODE_ENV=production
HOST=127.0.0.1
PORT=8080
DATA_DIR=${APP_DIR}/data
DB_PATH=${APP_DIR}/data/ap-enterprises.db
ALLOWED_ORIGINS=https://${DOMAIN},https://www.${DOMAIN}
COOKIE_SECURE=true
ALLOW_DEMO_OTP=false
ACCESS_TOKEN_TTL_SEC=900
REFRESH_TOKEN_TTL_SEC=604800
SHUTDOWN_DRAIN_MS=2000
JWT_SECRET=${JWT_SEC}
ADMIN_DEFAULT_PASSWORD=${ADM_PW}
STAFF_DEFAULT_PASSWORD=${STF_PW}
VIEWER_DEFAULT_PASSWORD=${VIW_PW}
${REDIS_LINE}
EOF
  chmod 600 "$APP_DIR/.env"
  sudo chown "$RUN_USER:$RUN_USER" "$APP_DIR/.env"
  echo ""
  echo ">>> Generated $APP_DIR/.env (chmod 600) — SAVE THESE ADMIN PASSWORDS NOW:"
  echo "    APADMIN (Super Admin): ${ADM_PW}"
  echo "    APSTAFF (Sub Admin):   ${STF_PW}"
  echo "    APVIEW  (Viewer):      ${VIW_PW}"
  echo ""
else
  echo "Existing .env preserved at $APP_DIR/.env"
fi

echo "=== [7/8] Installing systemd service & Nginx config ==="
NODE_BIN="$(command -v node)"
sudo tee /etc/systemd/system/ap-enterprises.service >/dev/null <<EOF
[Unit]
Description=A.P. Enterprises Portal (Node.js 22 + SQLite)
After=network.target

[Service]
Type=simple
User=${RUN_USER}
WorkingDirectory=${APP_DIR}
EnvironmentFile=${APP_DIR}/.env
Environment=NODE_OPTIONS=--max-old-space-size=384
ExecStart=${NODE_BIN} ${APP_DIR}/server/index.js
Restart=always
RestartSec=4
NoNewPrivileges=true
PrivateTmp=true
MemoryMax=512M

[Install]
WantedBy=multi-user.target
EOF

sudo systemctl daemon-reload
sudo systemctl enable --now ap-enterprises

# Rocky Linux reads /etc/nginx/conf.d/*.conf (no sites-available directory!)
sudo cp "$APP_DIR/nginx.conf" /etc/nginx/conf.d/ap-enterprises.conf
sudo sed -i "s/YOUR_DOMAIN.COM/${DOMAIN}/g" /etc/nginx/conf.d/ap-enterprises.conf
sudo nginx -t
sudo systemctl enable --now nginx
sudo systemctl reload nginx

echo "=== [8/8] Setting up daily backup cron (7-day retention for 16 GB SSD) + dnf cache cleanup ==="
cat > "$BACKUP_DIR/run-sqlite-backup.sh" <<EOF
#!/usr/bin/env bash
set -euo pipefail
TS=\$(date -u +%Y%m%dT%H%M%SZ)
OUT="${BACKUP_DIR}/sqlite_\${TS}.db"
if [ -f "${APP_DIR}/data/ap-enterprises.db" ]; then
  sqlite3 "${APP_DIR}/data/ap-enterprises.db" ".backup '\${OUT}'"
  gzip -9 "\${OUT}"
fi
find "${BACKUP_DIR}" -name '*.gz' -mtime +7 -delete
EOF
chmod +x "$BACKUP_DIR/run-sqlite-backup.sh"
(crontab -l 2>/dev/null | grep -v "run-sqlite-backup.sh"; echo "0 3 * * * $BACKUP_DIR/run-sqlite-backup.sh >> $BACKUP_DIR/backup.log 2>&1") | crontab -
sudo systemctl enable --now fail2ban
sudo dnf clean all

echo ""
echo "=== DONE! Health check: ==="
sleep 1
curl -s http://127.0.0.1:8080/api/health/ready || true
echo ""
echo "Next step: Point Hostinger -> Cloudflare DNS to your Azure Public IP, then run:"
echo "  sudo certbot --nginx -d ${DOMAIN} -d www.${DOMAIN} --agree-tos --redirect -m your-email@gmail.com"

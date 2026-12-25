#!/usr/bin/env bash
# Oracle Cloud Always Free (Ubuntu 24.04) — One-Shot Server Bootstrap Script
# Installs: Docker Engine + Compose v2, Nginx, Certbot, Fail2ban, Unattended Upgrades
# Opens Ubuntu iptables ports 80/443 permanently and generates .env if missing.
set -euo pipefail

DOMAIN="${1:-}"
APP_DIR="/opt/ap-enterprises"
BACKUP_DIR="/opt/ap-backups"

echo "=== [1/6] Updating system & installing packages ==="
sudo apt-get update -y
sudo DEBIAN_FRONTEND=noninteractive apt-get upgrade -y
sudo DEBIAN_FRONTEND=noninteractive apt-get install -y \
  ca-certificates curl git gnupg ufw fail2ban \
  nginx certbot python3-certbot-nginx \
  iptables-persistent netfilter-persistent sqlite3

echo "=== [2/6] Installing Docker & Compose v2 ==="
if ! command -v docker >/dev/null 2>&1; then
  curl -fsSL https://get.docker.com | sudo sh
  sudo usermod -aG docker "$USER" || true
fi
sudo systemctl enable --now docker

echo "=== [3/6] Opening HTTP (80) & HTTPS (443) in Oracle Ubuntu iptables ==="
# Oracle Ubuntu images block 80/443 in local iptables even after VCN Security List allows them!
sudo iptables -C INPUT -p tcp --dport 80 -j ACCEPT 2>/dev/null || \
  sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
sudo iptables -C INPUT -p tcp --dport 443 -j ACCEPT 2>/dev/null || \
  sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
sudo netfilter-persistent save

echo "=== [4/6] Enabling Fail2ban SSH protection ==="
sudo systemctl enable --now fail2ban

echo "=== [5/6] Preparing .env secrets (never overwrites existing .env) ==="
sudo mkdir -p "$APP_DIR" "$BACKUP_DIR"
sudo chown -R "$USER:$USER" "$BACKUP_DIR"

if [ -d "$APP_DIR" ] && [ ! -f "$APP_DIR/.env" ]; then
  if [ -n "$DOMAIN" ]; then
    ORIGINS="https://${DOMAIN},https://www.${DOMAIN}"
  else
    ORIGINS="https://yourdomain.com,https://www.yourdomain.com"
  fi
  JWT_SEC="$(openssl rand -hex 48)"
  PG_PW="$(openssl rand -base64 24 | tr -dc 'A-Za-z0-9' | head -c 28)"
  RD_PW="$(openssl rand -base64 24 | tr -dc 'A-Za-z0-9' | head -c 28)"
  ADM_PW="Adm$(openssl rand -base64 12 | tr -dc 'A-Za-z0-9' | head -c 14)9!"
  STF_PW="Stf$(openssl rand -base64 12 | tr -dc 'A-Za-z0-9' | head -c 14)9!"
  VIW_PW="Viw$(openssl rand -base64 12 | tr -dc 'A-Za-z0-9' | head -c 14)9!"

  cat > "$APP_DIR/.env" <<EOF
NODE_ENV=production
HOST=0.0.0.0
PORT=8080
ALLOWED_ORIGINS=${ORIGINS}
COOKIE_SECURE=true
ALLOW_DEMO_OTP=false
ACCESS_TOKEN_TTL_SEC=900
REFRESH_TOKEN_TTL_SEC=604800
JWT_SECRET=${JWT_SEC}
POSTGRES_PASSWORD=${PG_PW}
REDIS_PASSWORD=${RD_PW}
ADMIN_DEFAULT_PASSWORD=${ADM_PW}
STAFF_DEFAULT_PASSWORD=${STF_PW}
VIEWER_DEFAULT_PASSWORD=${VIW_PW}
EOF
  chmod 600 "$APP_DIR/.env"
  echo ""
  echo ">>> Generated $APP_DIR/.env (chmod 600) — SAVE THESE INITIAL ADMIN PASSWORDS NOW:"
  echo "    APADMIN (Super Admin): ${ADM_PW}"
  echo "    APSTAFF (Sub Admin):   ${STF_PW}"
  echo "    APVIEW  (Viewer):      ${VIW_PW}"
  echo ""
else
  echo "Existing .env preserved at $APP_DIR/.env"
fi

echo "=== [6/6] Adding daily 03:00 AM automated backup cron ==="
if [ -f "$APP_DIR/deploy/backup-db.sh" ]; then
  chmod +x "$APP_DIR/deploy/backup-db.sh"
  (crontab -l 2>/dev/null | grep -v "backup-db.sh"; echo "0 3 * * * $APP_DIR/deploy/backup-db.sh >> $BACKUP_DIR/backup.log 2>&1") | crontab -
fi

echo "=== Bootstrap Complete! ==="
echo "Next steps:"
echo "  1. Log out & back in (so 'docker' group takes effect) OR prefix docker with sudo."
echo "  2. cd $APP_DIR && docker compose -f docker-compose.oracle.yml up -d --build"
echo "  3. Configure /etc/nginx/sites-available/ap-enterprises with your domain and run certbot."

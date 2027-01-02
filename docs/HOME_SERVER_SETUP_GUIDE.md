# AP Enterprises — A-to-Z Home Server Setup Guide

This guide walks you through hosting the complete **AP Enterprises** website, API, Admin/RMA/Employee portals, and SQLite database on your **home Linux server** (Ubuntu / Debian / Rocky Linux) with **free public HTTPS** on `https://apenterprises.store` — even without a static public IP or router port forwarding.

> [!IMPORTANT]
> **About Firebase Hosting vs. Your App:**
> Firebase Hosting only serves **static frontend files** (HTML/CSS/JS). It **cannot** run your Node.js Express backend (`server/index.js`), SQLite database (`data/ap-enterprises.db`), mail server hooks, or live WebSocket/API endpoints directly.
> - **Recommended Free Solution:** Run Node.js + SQLite on your home PC/mini-PC and use **Cloudflare Tunnel (`cloudflared`)** to get a **free public HTTPS URL** on your custom domain `apenterprises.store` with **zero port forwarding** and **no static public IP required**.
> - **Optional Alternative:** You can use **Tailscale Funnel** if you want a quick temporary HTTPS URL without Cloudflare DNS.

---

## 1. Prerequisites
- A home PC, mini-PC, or laptop running **Ubuntu 22.04/24.04 LTS**, **Debian 12**, or **Rocky Linux 9**.
- Power & stable internet connection (Ethernet recommended over Wi-Fi).
- Access to your domain registrar DNS settings for `apenterprises.store`.
- A free [Cloudflare](https://dash.cloudflare.com/) account.

---

## 2. Install System Packages & Node.js 22

### Ubuntu / Debian
```bash
sudo apt update && sudo apt upgrade -y
sudo apt install -y git curl sqlite3 gzip ufw
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs
node -v && npm -v
```

### Rocky Linux / RHEL
```bash
sudo dnf update -y
sudo dnf install -y git curl sqlite gzip
curl -fsSL https://rpm.nodesource.com/setup_22.x | sudo bash -
sudo dnf install -y nodejs
node -v && npm -v
```

---

## 3. Clone the Repository & Install Dependencies
```bash
sudo mkdir -p /opt/ap-enterprises
sudo chown -R $USER:$USER /opt/ap-enterprises
git clone https://github.com/rajeevks844/ap-enterprises-v3.git /opt/ap-enterprises
cd /opt/ap-enterprises
npm ci --omit=dev
```

---

## 4. Configure Environment Variables (`.env`)
Create `/opt/ap-enterprises/.env` (never commit this file to Git):
```bash
cat <<'EOF' > /opt/ap-enterprises/.env
PORT=3000
NODE_ENV=production
APP_URL=https://apenterprises.store
SESSION_SECRET=REPLACE_WITH_LONG_RANDOM_STRING
DB_PATH=/opt/ap-enterprises/data/ap-enterprises.db

# Optional SMTP / Domain Email settings
SMTP_HOST=smtp.yourmailprovider.com
SMTP_PORT=465
SMTP_SECURE=true
SMTP_USER=info@apenterprises.store
SMTP_PASS=YOUR_SMTP_APP_PASSWORD
MAIL_FROM="AP Enterprises <info@apenterprises.store>"
EOF
chmod 600 /opt/ap-enterprises/.env
```
Generate a secure `SESSION_SECRET`:
```bash
openssl rand -hex 32
```

---

## 5. Restore Your Database Backup
Copy your backup file (`ap-enterprises-manual-backup-20270102.sqlite.gz`) from your old machine/backup folder to the new server:
```bash
mkdir -p /opt/ap-enterprises/data/backups
# Place your .sqlite.gz file in /opt/ap-enterprises/data/backups/

# Restore compressed backup
gunzip -c /opt/ap-enterprises/data/backups/ap-enterprises-manual-backup-20270102.sqlite.gz > /opt/ap-enterprises/data/ap-enterprises.db

# Quick integrity check
sqlite3 /opt/ap-enterprises/data/ap-enterprises.db "PRAGMA integrity_check;"
```
Expected output: `ok`

*(If you have a plain `.db` file instead, simply copy it to `/opt/ap-enterprises/data/ap-enterprises.db`.)*

---

## 6. Run as a Background Service (`systemd`)
So the site starts automatically on boot and restarts if it crashes:
```bash
sudo tee /etc/systemd/system/ap-enterprises.service > /dev/null <<EOF
[Unit]
Description=AP Enterprises Web & API Server
After=network.target

[Service]
Type=simple
User=$USER
WorkingDirectory=/opt/ap-enterprises
EnvironmentFile=/opt/ap-enterprises/.env
ExecStart=/usr/bin/node /opt/ap-enterprises/server/index.js
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
EOF

sudo systemctl daemon-reload
sudo systemctl enable --now ap-enterprises
sudo systemctl status ap-enterprises
```
Verify locally:
```bash
curl -I http://localhost:3000
```

---

## 7. Connect Free Public HTTPS & Custom Domain (Cloudflare Tunnel)
No static IP needed. No router port forwarding needed. Free SSL included.

### Step 7.1 — Add your domain to Cloudflare (Free)
1. Log in to [dash.cloudflare.com](https://dash.cloudflare.com/) → **Add a site** → `apenterprises.store` → select the **Free** plan.
2. Cloudflare will give you 2 nameservers (e.g., `xxx.ns.cloudflare.com`).
3. Update the nameservers at your domain registrar to Cloudflare's nameservers and wait for propagation (usually 5–30 minutes).

### Step 7.2 — Install `cloudflared`
```bash
# Ubuntu / Debian
curl -L https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64.deb -o cloudflared.deb
sudo dpkg -i cloudflared.deb && rm cloudflared.deb

# Rocky Linux / RHEL
# sudo dnf install -y https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-x86_64.rpm
```

### Step 7.3 — Authenticate & Create Tunnel
```bash
cloudflared tunnel login
cloudflared tunnel create ap-enterprises
```
Note the **Tunnel ID** printed (e.g., `1234abcd-...`).

### Step 7.4 — Configure Tunnel Routing
Create `~/.cloudflared/config.yml` (replace `<TUNNEL_ID>` and `<USER>`):
```yaml
tunnel: <TUNNEL_ID>
credentials-file: /home/<USER>/.cloudflared/<TUNNEL_ID>.json

ingress:
  - hostname: apenterprises.store
    service: http://localhost:3000
  - hostname: www.apenterprises.store
    service: http://localhost:3000
  - service: http_status:404
```

### Step 7.5 — Attach DNS Records
```bash
cloudflared tunnel route dns ap-enterprises apenterprises.store
cloudflared tunnel route dns ap-enterprises www.apenterprises.store
```

### Step 7.6 — Run `cloudflared` as a System Service
```bash
sudo cloudflared service install
sudo systemctl enable --now cloudflared
sudo systemctl status cloudflared
```
Your site is now live at **`https://apenterprises.store`** with free HTTPS and DDoS protection!

---

## 8. Automatic Daily Database Backups (Cron)
Keep 14 days of compressed backups automatically:
```bash
crontab -e
```
Add this line at the bottom:
```cron
0 3 * * * sqlite3 /opt/ap-enterprises/data/ap-enterprises.db ".backup '/opt/ap-enterprises/data/backups/auto-$(date +\%F).db'" && gzip -f /opt/ap-enterprises/data/backups/auto-$(date +\%F).db && find /opt/ap-enterprises/data/backups -name 'auto-*.db.gz' -mtime +14 -delete
```

---

## 9. Optional: Updating the Site Later
```bash
cd /opt/ap-enterprises
git pull origin main
npm ci --omit=dev
sudo systemctl restart ap-enterprises
```

---

## 10. Optional Alternative: Tailscale Funnel (Quick Free Public URL)
If you ever want to expose the server without Cloudflare DNS:
```bash
curl -fsSL https://tailscale.com/install.sh | sh
sudo tailscale up
sudo tailscale funnel --bg 3000
```
*(Gives you a `https://<machine-name>.<tailnet>.ts.net` URL. For your custom domain `apenterprises.store`, Cloudflare Tunnel in Step 7 is recommended.)*

---

## 11. Security Checklist
- Keep your router ports **closed** (Cloudflare Tunnel only needs outbound HTTPS).
- Enable firewall on your server: `sudo ufw allow OpenSSH && sudo ufw enable` (no need to expose port 3000 externally).
- Keep `.env` and `data/` permissions restricted (`chmod 600 .env`).
- Regularly copy `data/backups/*.sqlite.gz` to Google Drive or an external USB drive.

---

## 12. Optimized for 100 Mbps Home Wi-Fi (GitHub + Home PC Setup)
Your **100 Mbps home Wi-Fi** can easily handle hundreds of daily visitors when static load and big installers are offloaded properly:

- **What runs on GitHub (0 Mbps used from your home):**
  - Source code, CI/CD checks, and all heavy **~120–145 MB desktop/mobile installer builds** (Windows/Linux/macOS/Android/iOS) are served from GitHub's CDN — so big app downloads **never** slow down your home Wi-Fi!
- **What runs on your Home PC:**
  - Lightweight Node.js API + SQLite database (`server/index.js`, `data/ap-enterprises.db`).
  - Now ships with built-in **Gzip compression** (~70% smaller HTML/CSS/JS), **`ETag` / `304 Not Modified`** (0 bytes on repeat loads), and **Cloudflare edge caching headers (`s-maxage`)**.
- **Cloudflare Free Speed Settings (Recommended):**
  1. In Cloudflare Dashboard → **Speed → Optimization**: enable **Brotli**, **Early Hints**.
  2. In **Caching → Configuration**: set Caching Level to **Standard** (caches CSS/JS/images on Cloudflare's Indian edge servers in Delhi/Mumbai so repeat visitors hit Cloudflare in ~20ms instead of your home PC!).
- **Home Network Tip:**
  - Even on a 100 Mbps plan, plugging your server PC directly into the router with a **Cat6 Ethernet cable** reduces latency/jitter compared to Wi-Fi.


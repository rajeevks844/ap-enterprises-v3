# AWS Free Tier Deployment Guide — A.P. Enterprises Portal

Zero external npm dependencies, Node.js 22 built-in SQLite (`WAL` mode), full JWT + `HttpOnly` refresh cookie + CSRF auth, and Glassmorphism UI — tuned to run comfortably inside **AWS Free Tier** (`t2.micro` / `t3.micro`, 1 GB RAM, 30 GB EBS).

---

## Option A — AWS EC2 Free Tier (Recommended, \$0/mo for 12 months)

### 1. Launch EC2 Instance
1. Go to **AWS Console → EC2 → Launch Instance**.
2. Choose **Ubuntu Server 24.04 LTS**.
3. Instance type: **t2.micro** or **t3.micro** (Free tier eligible).
4. Storage: **20 GB gp3** (Free tier covers up to 30 GB).
5. Security Group inbound rules:
   - `22` (SSH) — your IP
   - `80` (HTTP) — `0.0.0.0/0`
   - `443` (HTTPS) — `0.0.0.0/0`
6. *(Optional)* Allocate & attach an **Elastic IP** so your public IP never changes.

### 2. Install Node.js 22, Nginx & Certbot
```bash
sudo apt update && sudo apt upgrade -y
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs nginx certbot python3-certbot-nginx git
node -v   # Should be v22.x
```

### 3. Deploy the App
```bash
sudo mkdir -p /opt/ap-enterprises
sudo chown "$USER:$USER" /opt/ap-enterprises
# Copy or git clone this project into /opt/ap-enterprises
cd /opt/ap-enterprises

cp .env.example .env
# Generate a real JWT secret:
openssl rand -hex 48
nano .env   # Paste JWT_SECRET, strong admin passwords, and your domain
```

### 4. Start as a Persistent Service (systemd)
```bash
sudo cp deploy/ap-enterprises.service /etc/systemd/system/ap-enterprises.service
sudo systemctl daemon-reload
sudo systemctl enable --now ap-enterprises
sudo systemctl status ap-enterprises
curl http://127.0.0.1:8080/api/health
```

### 5. Configure Nginx + Free HTTPS (Let's Encrypt)
```bash
sudo cp nginx.conf /etc/nginx/sites-available/ap-enterprises
# Edit server_name with your real domain:
sudo nano /etc/nginx/sites-available/ap-enterprises
sudo ln -sf /etc/nginx/sites-available/ap-enterprises /etc/nginx/sites-enabled/ap-enterprises
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl reload nginx

# Issue free SSL certificate & auto-renew:
sudo certbot --nginx -d your-domain.com -d www.your-domain.com
```
*(If testing over plain HTTP IP before attaching a domain, set `COOKIE_SECURE=false` in `.env` and restart with `sudo systemctl restart ap-enterprises`. Switch back to `COOKIE_SECURE=true` once HTTPS is active!)*

---

## Option B — Docker Compose on EC2
```bash
cp .env.example .env && nano .env
docker compose up -d --build
# Check health:
docker compose ps
curl http://127.0.0.1:8080/api/health
```
Data persists inside the named Docker volume `ap_data` (`/app/data/ap-enterprises.db`).

---

## Automated Free Daily SQLite Backup
Add a cron job (`crontab -e`) to keep daily snapshots (or sync them to AWS S3 Free Tier):
```cron
0 3 * * * sqlite3 /opt/ap-enterprises/data/ap-enterprises.db ".backup '/opt/ap-enterprises/data/backup-$(date +\%F).db'" && find /opt/ap-enterprises/data -name 'backup-*.db' -mtime +14 -delete
```

---

## Auth & Roles Summary
- **All passwords hashed with `crypto.scrypt`** (per-user random salt, timing-safe check).
- **No hardcoded admin hashes** in frontend JavaScript.
- **JWT access token (`15m`) + rotating `HttpOnly` refresh cookie (`7d`) + CSRF header (`ap_csrf`)**.
- **Roles:**
  - `APADMIN` (`superadmin`): Full Site CMS, Clients, RMA (incl. repair cost & delete), Enquiries, Integrations, Domain/DNS, Admin Account Manager.
  - `APSTAFF` (`subadmin`): Content, Clients, RMA status/notes/bill updates, Enquiries.
  - `APVIEW` (`viewer`): Read-only dashboard access.
- **Database tables auto-created on first boot:** `admins`, `users`, `refresh_tokens`, `otp_challenges`, `rmas`, `contacts`, `site_store`.

## Moving to Managed DB Later (Optional)
SQLite WAL handles thousands of requests/day easily on a single Free Tier EC2 instance with zero extra cost. If you scale beyond one instance later, you can connect **AWS RDS Free Tier (PostgreSQL `db.t3.micro`, 20 GB)** or **Supabase/Neon Free Tier** by swapping the query helpers in `server/db.js`.

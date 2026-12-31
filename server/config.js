const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const ROOT_DIR = path.resolve(__dirname, '..');

function loadEnvFile(envPath) {
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = val;
    }
  }
}

loadEnvFile(path.join(ROOT_DIR, '.env'));

const DATA_DIR = path.resolve(ROOT_DIR, process.env.DATA_DIR || 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const NODE_ENV = process.env.NODE_ENV || 'development';
const IS_PROD = NODE_ENV === 'production';

// Persist a generated JWT secret in DATA_DIR in non-production if JWT_SECRET is omitted,
// so sessions survive server restarts cleanly without committing secrets.
function resolveJwtSecret() {
  if (process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 24) {
    return process.env.JWT_SECRET;
  }
  const secretFile = path.join(DATA_DIR, '.jwt_secret');
  if (fs.existsSync(secretFile)) {
    const existing = fs.readFileSync(secretFile, 'utf8').trim();
    if (existing.length >= 32) return existing;
  }
  const generated = crypto.randomBytes(48).toString('hex');
  try {
    fs.writeFileSync(secretFile, generated, { mode: 0o600 });
  } catch {}
  if (IS_PROD) {
    console.warn('[config] WARNING: JWT_SECRET not set in env. Using persisted generated secret in DATA_DIR.');
  }
  return generated;
}

const config = {
  rootDir: ROOT_DIR,
  dataDir: DATA_DIR,
  dbPath: path.resolve(ROOT_DIR, process.env.DB_PATH || path.join(DATA_DIR, 'ap-enterprises.db')),
  host: process.env.HOST || '0.0.0.0',
  port: Number(process.env.PORT) || 8080,
  nodeEnv: NODE_ENV,
  isProd: IS_PROD,
  jwtSecret: resolveJwtSecret(),
  accessTokenTtlSec: Number(process.env.ACCESS_TOKEN_TTL_SEC) || 12 * 60 * 60,
  refreshTokenTtlSec: Number(process.env.REFRESH_TOKEN_TTL_SEC) || 30 * 24 * 60 * 60,
  cookieSecure: process.env.COOKIE_SECURE === 'true' || (IS_PROD && process.env.COOKIE_SECURE !== 'false'),
  allowDemoOtp: process.env.ALLOW_DEMO_OTP !== undefined ? process.env.ALLOW_DEMO_OTP === 'true' : !IS_PROD,
  allowedOrigins: String(process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  adminSeed: {
    APADMIN: process.env.ADMIN_DEFAULT_PASSWORD || (IS_PROD ? '' : 'ApAdmin@2026'),
    APSTAFF: process.env.STAFF_DEFAULT_PASSWORD || (IS_PROD ? '' : 'ApStaff@2026'),
    APVIEW: process.env.VIEWER_DEFAULT_PASSWORD || (IS_PROD ? '' : 'ApView@2026')
  },
  smtp: {
    enabled: process.env.SMTP_ENABLED !== undefined ? process.env.SMTP_ENABLED === 'true' : undefined,
    host: String(process.env.SMTP_HOST || 'smtp.gmail.com').trim(),
    port: Number(process.env.SMTP_PORT) || 465,
    secure: process.env.SMTP_SECURE !== undefined ? process.env.SMTP_SECURE === 'true' : (Number(process.env.SMTP_PORT) || 465) === 465,
    user: String(process.env.SMTP_USER || '').trim(),
    pass: String(process.env.SMTP_PASS || '').replace(/\s+/g, ''),
    fromEmail: String(process.env.SMTP_FROM || process.env.SMTP_USER || '').trim(),
    adminEmail: String(process.env.SMTP_ADMIN_EMAIL || process.env.SMTP_USER || '').trim()
  }
};

module.exports = config;

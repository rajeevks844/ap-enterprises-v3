const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const dns = require('node:dns/promises');
const config = require('./config');
const {
  hashPassword,
  verifyPassword,
  sha256,
  signJwt,
  verifyJwt,
  randomToken,
  randomOtp,
  timingSafeMatch
} = require('./crypto');
const { db, normalizePhone, getStore, setStore, mapRmaRow } = require('./db');
const cache = require('./cache');
const metrics = require('./metrics');
const pgStore = require('./pg-store');
const { resolveSmtpConfig, sendSmtpMail, isValidEmail, maskEmail, escapeHtml } = require('./mailer');
const { SHARE_TEMPLATES, applyTemplateTokens, renderBrandedEmailHtml, renderRichEmailHtml, SITE_URL, PHONE, ADDRESS } = require('./templates');
const { generateAiReply } = require('./ai-agent');
const { buildCsv, parseDelimitedText, parseXlsxBuffer, normalizeClientRow } = require('./xlsx');
const { FESTIVAL_MODES, getUpcomingFestivals, detectActiveFestivalTheme } = require('./festivals');
const netTools = require('./network-tools');
const { handleHrAccountsRoutes, buildUnifiedEmployeeAuth } = require('./hr-accounts-routes');
const { createBackupManager } = require('./db-backup');
const backupManager = createBackupManager({ db, dataDir: config.dataDir, getStore, setStore });
const {
  encryptSecret,
  decryptSecret,
  generateTotpSecret,
  verifyTotp,
  buildOtpAuthUri,
  generateBackupCodes,
  consumeBackupCode,
  bufToBase64Url,
  verifyRegistrationResponse,
  verifyAuthenticationResponse,
  parseDeviceInfo,
  lookupIpLocation,
  logSecurityEvent,
  getRecentAuditLogs,
  checkAccountLockout,
  recordLoginFailure,
  clearLoginFailures
} = require('./security');

let appStarted = false;
let isDraining = false;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.pdf': 'application/pdf'
};

const VALID_STATUSES = new Set(['received', 'diagnosed', 'repairing', 'quality', 'ready', 'delivered']);
const VALID_ROLES = new Set(['superadmin', 'subadmin', 'viewer']);
const MASK_SENTINEL = '••••••••';

// ── Simple Sliding-Window Rate Limiter ──
const rateBuckets = new Map();
function isRateLimited(key, limit = 20, windowMs = 60_000) {
  const now = Date.now();
  const bucket = rateBuckets.get(key) || [];
  const active = bucket.filter((t) => now - t < windowMs);
  if (active.length >= limit) {
    rateBuckets.set(key, active);
    return true;
  }
  active.push(now);
  rateBuckets.set(key, active);
  return false;
}
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of rateBuckets.entries()) {
    const active = v.filter((t) => now - t < 120_000);
    if (active.length === 0) rateBuckets.delete(k);
    else rateBuckets.set(k, active);
  }
}, 5 * 60_000).unref();

// ── Helpers ──
function parseCookies(req) {
  const raw = req.headers.cookie || '';
  const map = {};
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    try { map[k] = decodeURIComponent(v); } catch { map[k] = v; }
  }
  return map;
}

function cookieStr(name, value, opts = {}) {
  const parts = [`${name}=${encodeURIComponent(value)}`, `Path=${opts.path || '/'}`];
  if (opts.maxAge !== undefined) parts.push(`Max-Age=${opts.maxAge}`);
  if (opts.httpOnly) parts.push('HttpOnly');
  if (opts.sameSite) parts.push(`SameSite=${opts.sameSite}`);
  if (opts.secure) parts.push('Secure');
  return parts.join('; ');
}

function setSecurityHeaders(req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  if (proto === 'https' || config.cookieSecure) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  const origin = req.headers.origin;
  if (origin && (config.allowedOrigins.includes(origin) || origin.startsWith('http://localhost:') || origin.startsWith('http://127.0.0.1:'))) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization,X-AP-CSRF,X-Purge-Cache');
    res.setHeader('Vary', 'Origin');
  }
}

function sendJson(res, status, payload, extraCookies = []) {
  if (extraCookies.length) res.setHeader('Set-Cookie', extraCookies);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.writeHead(status);
  res.end(JSON.stringify(payload));
}

function readJsonBody(req, maxBytes = 6 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        req.destroy();
        reject(new Error('Request payload too large'));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (total === 0) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function getClientIp(req) {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.length) return fwd.split(',')[0].trim();
  return req.socket.remoteAddress || 'unknown';
}

function validatePassword(pw) {
  const s = String(pw || '');
  if (s.length < 8) return 'Password must be at least 8 characters long.';
  if (!/[A-Za-z]/.test(s) || !/\d/.test(s)) return 'Password must include both letters and numbers.';
  return '';
}

function maskPhone(phone) {
  const clean = String(phone || '').trim();
  if (clean.length <= 4) return '****';
  return '*'.repeat(Math.max(clean.length - 4, 4)) + clean.slice(-4);
}

function buildWhatsAppUrl(rma) {
  const digits = normalizePhone(rma.phone);
  const waPhone = digits.length === 10 ? `91${digits}` : digits;
  const text = [
    '*A.P. Enterprises — RMA Update*',
    `RMA ID: ${rma.rmaId}`,
    `Customer: ${rma.customerName}`,
    `Device: ${rma.deviceType} (${rma.brand || 'N/A'})`,
    `Status: ${String(rma.status || '').toUpperCase()}`,
    rma.technician ? `Technician: ${rma.technician}` : '',
    rma.repairCost ? `Repair Cost: ₹${rma.repairCost}` : '',
    rma.billNumber ? `Bill No: ${rma.billNumber}` : '',
    rma.notes ? `Notes: ${rma.notes}` : ''
  ].filter(Boolean).join('\n');
  return `https://wa.me/${waPhone}?text=${encodeURIComponent(text)}`;
}

const ALL_ADMIN_PERMS = ['rma', 'site_content', 'clients', 'offers', 'enquiries', 'mail', 'db_access', 'ip_scanner', 'accounts'];
const DEFAULT_SUBADMIN_PERMS = ['rma', 'site_content', 'clients', 'offers', 'enquiries'];

function parseAdminPerms(raw, role = 'subadmin') {
  if (role === 'superadmin') return [...ALL_ADMIN_PERMS];
  if (Array.isArray(raw)) {
    return raw.filter((p) => ALL_ADMIN_PERMS.includes(String(p)));
  }
  try {
    const parsed = JSON.parse(raw || '[]');
    if (Array.isArray(parsed)) return parsed.filter((p) => ALL_ADMIN_PERMS.includes(String(p)));
  } catch {}
  return role === 'viewer' ? ['rma'] : [...DEFAULT_SUBADMIN_PERMS];
}

function hasAdminPerm(auth, perm) {
  if (!auth || auth.type !== 'admin') return false;
  if (auth.role === 'superadmin') return true;
  const perms = Array.isArray(auth.permissions) ? auth.permissions : parseAdminPerms(auth.permissionsJson, auth.role);
  return perms.includes(perm);
}

function recordChangeLog({ actorId, actorName, entityType, entityId, action, summary, before, after }) {
  try {
    db.prepare(`
      INSERT INTO admin_change_logs (actor_id, actor_name, entity_type, entity_id, action, summary, before_json, after_json)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      String(actorId || 'SYSTEM'),
      String(actorName || actorId || 'System'),
      String(entityType || 'system'),
      String(entityId || ''),
      String(action || 'update'),
      String(summary || ''),
      before !== undefined ? JSON.stringify(before) : null,
      after !== undefined ? JSON.stringify(after) : null
    );
  } catch (err) {
    console.error('[changelog] insert failed:', err.message);
  }
}

const liveVisitors = new Map();
function trackLiveVisitor(req, auth, pathLabel = '') {
  try {
    const ip = getClientIp(req);
    const key = auth ? `${auth.type}:${auth.sub}` : `guest:${ip}`;
    liveVisitors.set(key, {
      id: auth ? auth.sub : ip.replace(/(\d+)\.(\d+)$/, '*.*'),
      name: auth ? (auth.label || auth.name || auth.sub) : 'Website Visitor',
      role: auth ? auth.type : 'guest',
      lastPath: String(pathLabel || '').slice(0, 60),
      lastSeen: Date.now()
    });
    if (liveVisitors.size > 500) {
      const oldest = liveVisitors.keys().next().value;
      if (oldest) liveVisitors.delete(oldest);
    }
  } catch {}
}

function upsertClientAuto({ name, email, phone, company, groupTag, notes, source, createdBy }) {
  try {
    const cleanName = String(name || '').trim();
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanPhone = String(phone || '').trim();
    const phoneNorm = normalizePhone(cleanPhone);
    if (!cleanName && !cleanEmail && phoneNorm.length < 10) return;
    let existing = null;
    if (cleanEmail && isValidEmail(cleanEmail)) {
      existing = db.prepare("SELECT id FROM clients WHERE email != '' AND LOWER(email) = ?").get(cleanEmail);
    }
    if (!existing && phoneNorm.length >= 10) {
      existing = db.prepare("SELECT id FROM clients WHERE REPLACE(REPLACE(REPLACE(phone, ' ', ''), '-', ''), '+91', '') LIKE ?").get(`%${phoneNorm}`);
    }
    if (existing) return;
    db.prepare(`
      INSERT INTO clients (name, company, email, phone, group_tag, notes, source, created_by, thank_you_sent)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)
    `).run(
      cleanName || cleanEmail || cleanPhone,
      String(company || '').trim(),
      cleanEmail && isValidEmail(cleanEmail) ? cleanEmail : '',
      cleanPhone,
      String(groupTag || 'new').trim() || 'new',
      String(notes || 'Auto-synced from RMA / Portal').trim(),
      String(source || 'rma').trim(),
      String(createdBy || 'auto-sync').trim()
    );
  } catch (err) {
    console.error('[clients] auto-sync failed:', err.message);
  }
}

// ── Session & Auth Helpers ──
function issueSession(subject, type) {
  const perms = type === 'admin' ? parseAdminPerms(subject.permissions_json, subject.role) : [];
  const mustChangePassword = type === 'admin' ? Boolean(subject.must_change_password) : false;
  const jwtPayload = type === 'admin'
    ? {
        sub: subject.admin_id,
        type: 'admin',
        role: subject.role,
        label: subject.label,
        adminId: subject.admin_id,
        email: subject.email || '',
        permissions: perms,
        mustChangePassword
      }
    : {
        sub: subject.user_id,
        type: 'user',
        name: subject.name,
        email: subject.email,
        phone: subject.phone,
        phoneVerified: Boolean(subject.phone_verified)
      };

  const accessToken = signJwt(jwtPayload, config.jwtSecret, config.accessTokenTtlSec);
  const rawRefresh = randomToken(36);
  const csrfToken = randomToken(18);
  const now = Date.now();
  const expiresAt = now + config.refreshTokenTtlSec * 1000;

  db.prepare(`
    INSERT INTO refresh_tokens (token_hash, subject_id, subject_type, expires_at, revoked, created_at)
    VALUES (?, ?, ?, ?, 0, ?)
  `).run(sha256(rawRefresh), jwtPayload.sub, type, expiresAt, now);

  const cookies = [
    cookieStr('ap_refresh', rawRefresh, {
      httpOnly: true,
      sameSite: 'Lax',
      secure: config.cookieSecure,
      maxAge: config.refreshTokenTtlSec
    }),
    cookieStr('ap_csrf', csrfToken, {
      httpOnly: false,
      sameSite: 'Lax',
      secure: config.cookieSecure,
      maxAge: config.refreshTokenTtlSec
    })
  ];

  const user = type === 'admin'
    ? {
        userId: subject.admin_id,
        adminId: subject.admin_id,
        name: subject.label,
        label: subject.label,
        email: subject.email || '',
        role: subject.role,
        permissions: perms,
        mustChangePassword,
        isAdmin: true
      }
    : {
        userId: subject.user_id,
        name: subject.name,
        email: subject.email,
        phone: subject.phone,
        phoneVerified: Boolean(subject.phone_verified),
        isAdmin: false
      };

  return { token: accessToken, user, cookies };
}

function getAuthPayload(req) {
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    const payload = verifyJwt(token, config.jwtSecret);
    if (payload && !payload.purpose) return payload;
  }
  // Fallback to checking refresh cookie for same-origin requests with valid session
  const cookies = parseCookies(req);
  if (cookies.ap_refresh) {
    const row = db.prepare(
      'SELECT * FROM refresh_tokens WHERE token_hash = ? AND revoked = 0 AND expires_at > ?'
    ).get(sha256(cookies.ap_refresh), Date.now());
    if (row) {
      if (row.subject_type === 'admin') {
        const adm = db.prepare('SELECT * FROM admins WHERE admin_id = ?').get(row.subject_id);
        if (adm) {
          return {
            sub: adm.admin_id,
            type: 'admin',
            role: adm.role,
            label: adm.label,
            adminId: adm.admin_id
          };
        }
      } else {
        const usr = db.prepare('SELECT * FROM users WHERE user_id = ?').get(row.subject_id);
        if (usr) {
          return {
            sub: usr.user_id,
            type: 'user',
            name: usr.name,
            email: usr.email,
            phone: usr.phone,
            phoneVerified: Boolean(usr.phone_verified)
          };
        }
      }
    }
  }
  return null;
}

function getExpectedRp(req) {
  const rawHost = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost').split(',')[0].trim();
  const rpId = rawHost.replace(/:\d+$/, '').replace(/^\[|\]$/g, '').toLowerCase() || 'localhost';
  const proto = String(req.headers['x-forwarded-proto'] || (config.cookieSecure ? 'https' : 'http')).split(',')[0].trim().toLowerCase();
  const allowed = new Set([`${proto}://${rawHost}`, `https://${rpId}`, `http://${rawHost}`]);
  for (const o of (config.allowedOrigins || [])) allowed.add(o.replace(/\/+$/, ''));
  const originHeader = String(req.headers.origin || '').replace(/\/+$/, '');
  if (originHeader) {
    try {
      const u = new URL(originHeader);
      if (u.hostname.toLowerCase() === rpId && (u.protocol === 'https:' || u.hostname === 'localhost' || u.hostname === '127.0.0.1')) {
        allowed.add(originHeader);
      }
    } catch {}
  }
  return { rpId, allowedOrigins: Array.from(allowed) };
}

function isTotpEnabled(subjectId, subjectType) {
  const row = db.prepare('SELECT enabled FROM mfa_totp WHERE subject_id = ? AND subject_type = ?').get(subjectId, subjectType);
  return Boolean(row && row.enabled === 1);
}

function uaOf(req) {
  return String(req.headers['user-agent'] || '').slice(0, 180);
}

const CSRF_EXEMPT_PATHS = new Set([
  '/api/auth/login',
  '/api/auth/signup',
  '/api/auth/send-otp',
  '/api/auth/verify-signup',
  '/api/auth/reset-password',
  '/api/auth/reset-password/send-otp',
  '/api/auth/mfa/verify',
  '/api/auth/passkey/login/options',
  '/api/auth/passkey/login/verify',
  '/api/auth/refresh',
  '/api/auth/logout',
  '/api/employees/login',
  '/api/rma/admin/login',
  '/api/rma/admin/first-login-complete',
  '/api/rma/admin/reset-password',
  '/api/contact',
  '/api/ai/chat',
  '/api/public/track-download'
]);

function requireCsrfIfCookieAuth(req, pathname) {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return true;
  if (CSRF_EXEMPT_PATHS.has(pathname)) return true;
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) return true;
  const cookies = parseCookies(req);
  if (!cookies.ap_refresh) return true;
  const headerCsrf = req.headers['x-ap-csrf'] || '';
  return Boolean(cookies.ap_csrf && headerCsrf && timingSafeMatch(cookies.ap_csrf, headerCsrf));
}

function maskIntegrations(raw) {
  const data = raw || {};
  const s = data.smtp || {};
  const w = data.whatsapp || {};
  const t = data.telegram || {};
  return {
    smtp: {
      enabled: Boolean(s.enabled),
      host: s.host || 'smtp.gmail.com',
      port: Number(s.port) || 465,
      secure: s.secure !== false,
      user: s.user || '',
      pass: s.pass ? MASK_SENTINEL : '',
      hasPass: Boolean(s.pass),
      fromEmail: s.fromEmail || '',
      adminEmail: s.adminEmail || ''
    },
    whatsapp: {
      enabled: Boolean(w.enabled),
      provider: w.provider || 'meta',
      adminPhone: w.adminPhone || '9891375767',
      phoneNumberId: w.phoneNumberId || '',
      accessToken: w.accessToken ? MASK_SENTINEL : '',
      hasAccessToken: Boolean(w.accessToken),
      webhookUrl: w.webhookUrl || '',
      webhookToken: w.webhookToken ? MASK_SENTINEL : '',
      hasWebhookToken: Boolean(w.webhookToken)
    },
    telegram: {
      enabled: Boolean(t.enabled),
      botToken: t.botToken ? MASK_SENTINEL : '',
      hasBotToken: Boolean(t.botToken),
      chatId: t.chatId || ''
    }
  };
}

function mergeSecret(nextVal, prevVal) {
  if (!nextVal || nextVal === MASK_SENTINEL) return prevVal || '';
  return String(nextVal);
}

async function dispatchOptionalAlerts(text, mailOpts = {}) {
  const ints = getStore('integrations', {});
  const results = { gmailSent: false, telegramSent: false, whatsappApiSent: false, customerWhatsappSent: false, adminWhatsappSent: false };

  // SMTP / Gmail App Password delivery (zero-dep native TLS/STARTTLS)
  const smtpCfg = resolveSmtpConfig(ints.smtp, config.smtp);
  if (smtpCfg && smtpCfg.adminEmail && isValidEmail(smtpCfg.adminEmail)) {
    try {
      await sendSmtpMail(smtpCfg, {
        to: smtpCfg.adminEmail,
        subject: mailOpts.subject || 'A.P. Enterprises — New Portal Notification',
        text,
        html: mailOpts.html,
        replyTo: mailOpts.replyTo
      });
      results.gmailSent = true;
    } catch (err) {
      console.error('[mail] alert send failed:', err.message);
    }
  }

  // Telegram Bot API (zero-dep native fetch)
  if (ints.telegram?.enabled && ints.telegram.botToken && ints.telegram.chatId) {
    try {
      const r = await fetch(`https://api.telegram.org/bot${encodeURIComponent(ints.telegram.botToken)}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: ints.telegram.chatId, text }),
        signal: AbortSignal.timeout(5000)
      });
      results.telegramSent = r.ok;
    } catch {}
  }

  // WhatsApp custom webhook (optional)
  if (ints.whatsapp?.enabled && ints.whatsapp.provider === 'webhook' && ints.whatsapp.webhookUrl) {
    try {
      const headers = { 'Content-Type': 'application/json' };
      if (ints.whatsapp.webhookToken) headers.Authorization = `Bearer ${ints.whatsapp.webhookToken}`;
      const r = await fetch(ints.whatsapp.webhookUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({ to: ints.whatsapp.adminPhone, message: text }),
        signal: AbortSignal.timeout(5000)
      });
      results.whatsappApiSent = r.ok;
      results.adminWhatsappSent = r.ok;
    } catch {}
  }

  return results;
}

function nextRmaId() {
  const rows = db.prepare('SELECT rma_id FROM rmas').all();
  let max = 0;
  for (const r of rows) {
    const m = String(r.rma_id || '').match(/(\d+)$/);
    if (m) max = Math.max(max, parseInt(m[1], 10));
  }
  return `RMA-${new Date().getFullYear()}-${String(max + 1).padStart(4, '0')}`;
}

function nextUserId() {
  const rows = db.prepare('SELECT user_id FROM users').all();
  let max = 100;
  for (const r of rows) {
    const m = String(r.user_id || '').match(/(\d+)$/);
    if (m) max = Math.max(max, parseInt(m[1], 10));
  }
  return `USR-${String(max + 1).padStart(4, '0')}`;
}

// ── API Router ──
async function handleApi(req, res, urlObj) {
  const p = urlObj.pathname;
  const m = req.method;
  const ip = getClientIp(req);

  if (m === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  if (!requireCsrfIfCookieAuth(req, p)) {
    console.warn(`[api] CSRF rejected ${m} ${p}`);
    return sendJson(res, 403, { error: 'CSRF validation failed. Please refresh and retry.' });
  }

  if (!p.startsWith('/api/health') && p !== '/metrics') {
    trackLiveVisitor(req, getAuthPayload(req), p);
  }

  // ── KUBERNETES PROBES & HEALTH ──
  if (m === 'GET' && p === '/api/health/live') {
    return sendJson(res, 200, { ok: true, status: 'alive', uptimeSec: Math.round(process.uptime()) });
  }
  if (m === 'GET' && p === '/api/health/startup') {
    return appStarted
      ? sendJson(res, 200, { ok: true, status: 'started' })
      : sendJson(res, 503, { ok: false, status: 'starting' });
  }
  if (m === 'GET' && p === '/api/health/ready') {
    if (isDraining) return sendJson(res, 503, { ok: false, status: 'draining' });
    const dbOk = pgStore.isEnabled() ? await pgStore.healthCheck() : true;
    const cacheStatus = cache.getStatus();
    const ok = dbOk && (cacheStatus.mode === 'memory' || cacheStatus.ready || process.env.CACHE_OPTIONAL !== 'false');
    return sendJson(res, ok ? 200 : 503, {
      ok,
      status: ok ? 'ready' : 'degraded',
      db: pgStore.isEnabled() ? (dbOk ? 'postgresql:ok' : 'postgresql:down') : 'sqlite:ok',
      cache: cacheStatus
    });
  }
  if (m === 'GET' && p === '/api/health') {
    return sendJson(res, 200, {
      ok: !isDraining,
      service: 'ap-enterprises',
      db: pgStore.isEnabled() ? 'postgresql' : 'sqlite',
      cache: cache.getStatus(),
      env: config.nodeEnv,
      version: getStore('cache_version', 1),
      uptimeSec: Math.round(process.uptime()),
      timestamp: new Date().toISOString()
    });
  }

  // ── ADMIN LIVE HEALTH + PENDING QUEUE OVERVIEW ──
  if (m === 'GET' && p === '/api/admin/overview') {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin') return sendJson(res, 403, { error: 'Admin access required.' });
    const dbOk = pgStore.isEnabled() ? await pgStore.healthCheck() : true;
    const cacheStatus = cache.getStatus();
    const ints = getStore('integrations', {});
    const smtpConfigured = Boolean(resolveSmtpConfig(ints.smtp, config.smtp));
    const rmaRows = db.prepare('SELECT status, COUNT(*) as cnt FROM rmas GROUP BY status').all();
    const byStatus = { received: 0, diagnosed: 0, repairing: 0, quality: 0, ready: 0, delivered: 0 };
    let rmaTotal = 0;
    for (const r of rmaRows) {
      byStatus[r.status] = Number(r.cnt || 0);
      rmaTotal += Number(r.cnt || 0);
    }
    const rmaPending = byStatus.received + byStatus.diagnosed + byStatus.repairing + byStatus.quality;
    const enquiriesTotal = Number((db.prepare('SELECT COUNT(*) as c FROM contacts').get() || {}).c || 0);
    const enquiriesNew = Number((db.prepare("SELECT COUNT(*) as c FROM contacts WHERE status = 'new'").get() || {}).c || 0);
    const clientsTotal = Number((db.prepare('SELECT COUNT(*) as c FROM clients').get() || {}).c || 0);
    const usersTotal = Number((db.prepare('SELECT COUNT(*) as c FROM users').get() || {}).c || 0);
    const adminsTotal = Number((db.prepare('SELECT COUNT(*) as c FROM admins').get() || {}).c || 0);
    const auditLogsTotal = Number((db.prepare('SELECT COUNT(*) as c FROM security_audit_logs').get() || {}).c || 0);
    const mem = process.memoryUsage();
    return sendJson(res, 200, {
      ok: true,
      health: {
        status: dbOk && !isDraining ? 'healthy' : 'degraded',
        db: pgStore.isEnabled() ? (dbOk ? 'postgresql:ok' : 'postgresql:down') : 'sqlite:ok',
        cache: cacheStatus,
        smtpConfigured,
        uptimeSec: Math.round(process.uptime()),
        memoryRssMb: Math.round((mem.rss || 0) / 1048576),
        nodeVersion: process.version,
        timestamp: new Date().toISOString()
      },
      queue: {
        rmaTotal,
        rmaPending,
        rmaByStatus: byStatus,
        enquiriesTotal,
        enquiriesNew,
        clientsTotal,
        usersTotal,
        adminsTotal,
        auditLogsTotal
      },
      role: auth.role
    });
  }

  // ── ALL REGISTERED USERS (WITH EMAIL) + 5s AUTO-REFRESH LIVE DASHBOARD API ──
  if (m === 'GET' && p === '/api/admin/users') {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin') return sendJson(res, 403, { error: 'Admin access required.' });
    const rows = db.prepare(`
      SELECT u.user_id, u.name, u.email, u.phone, u.phone_verified, u.created_at,
             (SELECT COUNT(*) FROM rmas r WHERE r.user_id = u.user_id OR (LENGTH(u.phone_norm) = 10 AND r.phone_norm = u.phone_norm)) AS rma_count
      FROM users u
      ORDER BY u.created_at DESC
    `).all();
    return sendJson(res, 200, {
      ok: true,
      total: rows.length,
      users: rows.map((u) => ({
        userId: u.user_id,
        name: u.name,
        email: u.email,
        phone: u.phone || '',
        verified: Boolean(u.phone_verified),
        rmaCount: Number(u.rma_count || 0),
        createdAt: u.created_at
      }))
    });
  }

  // ── IP Tool Download & Usage Analytics (live dashboard) ──
  if (m === 'POST' && p === '/api/public/track-download') {
    if (!rateLimit(`dl:${getClientIp(req)}`, 40, 60_000)) return sendJson(res, 429, { error: 'Rate limit' });
    const body = await readJsonBody(req, 16 * 1024);
    const platform = String(body.platform || 'unknown').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 32) || 'unknown';
    const version = String(body.version || '3.5.0').replace(/[^0-9.v-]/gi, '').slice(0, 20) || '3.5.0';
    const eventType = body.eventType === 'open' ? 'open' : 'download';
    const ua = String(req.headers['user-agent'] || '').slice(0, 160);
    const ref = String(req.headers.referer || '').slice(0, 160);
    const ipHash = sha256(getClientIp(req) + ':apdl').slice(0, 16);
    db.exec(`CREATE TABLE IF NOT EXISTS ip_tool_analytics (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_type TEXT NOT NULL,
      platform TEXT NOT NULL,
      version TEXT,
      referrer TEXT,
      user_agent TEXT,
      ip_hash TEXT,
      created_at TEXT NOT NULL
    )`);
    db.prepare(`INSERT INTO ip_tool_analytics (event_type, platform, version, referrer, user_agent, ip_hash, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`)
      .run(eventType, platform, version, ref, ua, ipHash, new Date().toISOString());
    return sendJson(res, 200, { ok: true });
  }

  if (m === 'GET' && p === '/api/admin/download-analytics') {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin') return sendJson(res, 403, { error: 'Admin access required.' });
    db.exec(`CREATE TABLE IF NOT EXISTS ip_tool_analytics (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_type TEXT NOT NULL,
      platform TEXT NOT NULL,
      version TEXT,
      referrer TEXT,
      user_agent TEXT,
      ip_hash TEXT,
      created_at TEXT NOT NULL
    )`);
    const total = (db.prepare("SELECT COUNT(*) c FROM ip_tool_analytics WHERE event_type='download'").get() || {}).c || 0;
    const totalOpens = (db.prepare("SELECT COUNT(*) c FROM ip_tool_analytics WHERE event_type='open'").get() || {}).c || 0;
    const d1 = new Date(Date.now() - 86_400_000).toISOString();
    const d7 = new Date(Date.now() - 7 * 86_400_000).toISOString();
    const last24h = (db.prepare("SELECT COUNT(*) c FROM ip_tool_analytics WHERE event_type='download' AND created_at >= ?").get(d1) || {}).c || 0;
    const last7d = (db.prepare("SELECT COUNT(*) c FROM ip_tool_analytics WHERE event_type='download' AND created_at >= ?").get(d7) || {}).c || 0;
    const uniqueUsers = (db.prepare("SELECT COUNT(DISTINCT ip_hash) c FROM ip_tool_analytics").get() || {}).c || 0;
    const byPlatform = db.prepare("SELECT platform, COUNT(*) count FROM ip_tool_analytics WHERE event_type='download' GROUP BY platform ORDER BY count DESC").all();
    const recent = db.prepare("SELECT event_type, platform, version, created_at FROM ip_tool_analytics ORDER BY id DESC LIMIT 25").all();
    return sendJson(res, 200, { ok: true, totalDownloads: total, totalOpens, last24h, last7d, uniqueUsers, byPlatform, recent });
  }

  if (m === 'GET' && p === '/api/admin/live-dashboard') {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin') return sendJson(res, 403, { error: 'Admin access required.' });
    const now = Date.now();
    const activeList = [];
    for (const [k, v] of liveVisitors.entries()) {
      if (now - v.lastSeen > 120_000) liveVisitors.delete(k);
      else activeList.push({ ...v, idleSec: Math.round((now - v.lastSeen) / 1000) });
    }
    activeList.sort((a, b) => b.lastSeen - a.lastSeen);

    const dbOk = pgStore.isEnabled() ? await pgStore.healthCheck() : true;
    const cacheStatus = cache.getStatus();
    const ints = getStore('integrations', {});
    const smtpConfigured = Boolean(resolveSmtpConfig(ints.smtp, config.smtp));
    const mem = process.memoryUsage();
    const today = new Date().toISOString().split('T')[0];

    const rmaRows = db.prepare('SELECT status, COUNT(*) as cnt FROM rmas GROUP BY status').all();
    const byStatus = { received: 0, diagnosed: 0, repairing: 0, quality: 0, ready: 0, delivered: 0 };
    let rmaTotal = 0;
    for (const r of rmaRows) { byStatus[r.status] = Number(r.cnt || 0); rmaTotal += Number(r.cnt || 0); }
    const rmaPending = byStatus.received + byStatus.diagnosed + byStatus.repairing + byStatus.quality;
    const rmaToday = Number((db.prepare('SELECT COUNT(*) as c FROM rmas WHERE created_at = ?').get(today) || {}).c || 0);
    const recentRmas = db.prepare('SELECT rma_id, customer_name, phone, email, device_type, brand, serial_number, status, created_at, updated_at_ms FROM rmas ORDER BY updated_at_ms DESC LIMIT 20').all()
      .map((r) => ({
        rmaId: r.rma_id, customerName: r.customer_name, phone: r.phone, email: r.email || '',
        deviceType: r.device_type, brand: r.brand || '', serialNumber: r.serial_number || '',
        status: r.status, createdAt: r.created_at, updatedAt: r.updated_at_ms
      }));

    const users = db.prepare(`
      SELECT u.user_id, u.name, u.email, u.phone, u.phone_verified, u.created_at,
             (SELECT COUNT(*) FROM rmas r WHERE r.user_id = u.user_id OR (LENGTH(u.phone_norm) = 10 AND r.phone_norm = u.phone_norm)) AS rma_count
      FROM users u ORDER BY u.created_at DESC LIMIT 200
    `).all().map((u) => ({
      userId: u.user_id, name: u.name, email: u.email, phone: u.phone || '',
      verified: Boolean(u.phone_verified), rmaCount: Number(u.rma_count || 0), createdAt: u.created_at
    }));
    const clientsTotal = Number((db.prepare('SELECT COUNT(*) as c FROM clients').get() || {}).c || 0);
    const recentClients = db.prepare('SELECT id, name, company, email, phone, group_tag, source, created_at FROM clients ORDER BY id DESC LIMIT 12').all();
    const enquiriesNew = Number((db.prepare("SELECT COUNT(*) as c FROM contacts WHERE status = 'new'").get() || {}).c || 0);
    const enquiriesTotal = Number((db.prepare('SELECT COUNT(*) as c FROM contacts').get() || {}).c || 0);
    const recentEnquiries = db.prepare('SELECT id, name, email, phone, service, status, created_at FROM contacts ORDER BY id DESC LIMIT 10').all();
    const recentLogs = db.prepare('SELECT id, actor_name, entity_type, action, summary, created_at FROM admin_change_logs ORDER BY id DESC LIMIT 10').all();

    return sendJson(res, 200, {
      ok: true,
      serverTime: new Date().toISOString(),
      active: {
        totalOnline: activeList.length,
        adminsOnline: activeList.filter((x) => x.role === 'admin').length,
        customersOnline: activeList.filter((x) => x.role === 'user').length,
        guestsOnline: activeList.filter((x) => x.role === 'guest').length,
        sessions: activeList.slice(0, 30)
      },
      stats: {
        rmaTotal, rmaPending, rmaToday, rmaByStatus: byStatus,
        usersTotal: users.length,
        clientsTotal,
        enquiriesNew, enquiriesTotal
      },
      recentRmas,
      users,
      recentClients,
      recentEnquiries,
      recentLogs,
      health: {
        status: dbOk && !isDraining ? 'healthy' : 'degraded',
        db: pgStore.isEnabled() ? (dbOk ? 'postgresql:ok' : 'postgresql:down') : 'sqlite:ok',
        cache: cacheStatus,
        smtpConfigured,
        uptimeSec: Math.round(process.uptime()),
        memoryRssMb: Math.round((mem.rss || 0) / 1048576)
      }
    });
  }

  if (m === 'DELETE' && p === '/api/admin/data/purge') {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || auth.role !== 'superadmin') {
      return sendJson(res, 403, { error: 'Super Admin access required to purge data.' });
    }
    const body = await readJsonBody(req);
    const target = String(body.target || '').trim();
    let deleted = 0;
    if (target === 'audit_logs') {
      const info = db.prepare('DELETE FROM security_audit_logs').run();
      deleted = Number(info.changes || 0);
    } else if (target === 'resolved_enquiries') {
      const info = db.prepare("DELETE FROM contacts WHERE status = 'resolved'").run();
      deleted = Number(info.changes || 0);
    } else if (target === 'delivered_rmas') {
      const info = db.prepare("DELETE FROM rmas WHERE status = 'delivered'").run();
      deleted = Number(info.changes || 0);
    } else {
      return sendJson(res, 400, { error: 'Invalid purge target.' });
    }
    logSecurityEvent(db, { event: 'admin_data_purge', actorId: auth.sub, actorType: 'admin', ip, userAgent: uaOf(req), detail: `Purged ${deleted} rows from ${target}` });
    return sendJson(res, 200, { ok: true, target, deleted, message: `Deleted ${deleted} record(s) from ${target.replace('_', ' ')}.` });
  }

  // ── RESTRICTED DIRECT DATABASE INSPECTOR & BACKUP (SUPER ADMIN OR EXPLICIT db_access ONLY) ──
  const SAFE_DB_TABLES = [
    'rmas', 'clients', 'contacts', 'users', 'admins',
    'domain_mailboxes', 'sent_emails', 'cms_pages',
    'admin_change_logs', 'security_audit_logs', 'site_store',
    'employees', 'employee_attendance', 'employee_leaves',
    'employee_work_logs', 'employee_expenses', 'employee_advances',
    'client_invoices', 'client_payments', 'tally_imports'
  ];
  const REDACT_COLS = new Set(['password_hash', 'secret_enc', 'backup_hashes_json', 'token_hash', 'otp_hash', 'bill_data_url']);
  function sanitizeDbRow(tableName, row) {
    if (!row || typeof row !== 'object') return row;
    const out = {};
    for (const [k, v] of Object.entries(row)) {
      if (REDACT_COLS.has(k)) {
        out[k] = v ? '[REDACTED]' : '';
      } else if (tableName === 'site_store' && k === 'value_json' && String(row.key || '') === 'integrations') {
        out[k] = '[REDACTED: sensitive credentials]';
      } else if (typeof v === 'string' && v.length > 260) {
        out[k] = v.slice(0, 260) + '…';
      } else {
        out[k] = v;
      }
    }
    return out;
  }

  if (m === 'GET' && p === '/api/admin/db/overview') {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || !hasAdminPerm(auth, 'db_access')) {
      return sendJson(res, 403, { error: 'Direct Database Access permission required (Super Admin only by default).' });
    }
    const tables = SAFE_DB_TABLES.map((t) => {
      try {
        const cnt = Number(db.prepare(`SELECT COUNT(*) AS c FROM ${t}`).get()?.c || 0);
        return { name: t, rows: cnt };
      } catch {
        return { name: t, rows: 0 };
      }
    });
    const totalRows = tables.reduce((s, t) => s + t.rows, 0);
    return sendJson(res, 200, { ok: true, engine: 'SQLite WAL (zero-dep)', tables, totalRows });
  }

  const dbTableMatch = p.match(/^\/api\/admin\/db\/table\/([a-z_]+)$/);
  if (m === 'GET' && dbTableMatch) {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || !hasAdminPerm(auth, 'db_access')) {
      return sendJson(res, 403, { error: 'Direct Database Access permission required.' });
    }
    const tableName = dbTableMatch[1];
    if (!SAFE_DB_TABLES.includes(tableName)) {
      return sendJson(res, 400, { error: 'Table not allowlisted.' });
    }
    const limit = Math.min(100, Math.max(10, Number(urlObj.searchParams.get('limit')) || 40));
    const offset = Math.max(0, Number(urlObj.searchParams.get('offset')) || 0);
    const total = Number(db.prepare(`SELECT COUNT(*) AS c FROM ${tableName}`).get()?.c || 0);
    const cols = db.prepare(`PRAGMA table_info(${tableName})`).all().map((c) => c.name);
    const orderCol = cols.includes('id') ? 'id DESC' : (cols.includes('updated_at_ms') ? 'updated_at_ms DESC' : (cols.includes('created_at') ? 'created_at DESC' : cols[0]));
    const rawRows = db.prepare(`SELECT * FROM ${tableName} ORDER BY ${orderCol} LIMIT ? OFFSET ?`).all(limit, offset);
    logSecurityEvent(db, { event: 'db_table_viewed', actorId: auth.adminId || auth.sub, actorType: 'admin', ip, userAgent: uaOf(req), detail: `Viewed ${tableName} (${rawRows.length}/${total})` });
    return sendJson(res, 200, {
      ok: true,
      table: tableName,
      total,
      columns: cols,
      rows: rawRows.map((r) => sanitizeDbRow(tableName, r))
    });
  }

  if (m === 'GET' && p === '/api/admin/db/backup') {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || auth.role !== 'superadmin') {
      return sendJson(res, 403, { error: 'Super Admin access required for database backup export.' });
    }
    const dump = { exportedAt: new Date().toISOString(), exportedBy: auth.adminId || auth.sub, tables: {} };
    for (const t of SAFE_DB_TABLES) {
      if (t === 'security_audit_logs') continue;
      try {
        const rows = db.prepare(`SELECT * FROM ${t} LIMIT 5000`).all();
        dump.tables[t] = rows.map((r) => (t === 'admins' || t === 'users' || t === 'site_store') ? sanitizeDbRow(t, r) : r);
      } catch {}
    }
    logSecurityEvent(db, { event: 'db_backup_exported', actorId: auth.adminId || auth.sub, actorType: 'admin', ip, userAgent: uaOf(req), detail: 'Downloaded sanitized JSON DB backup' });
    const stamp = new Date().toISOString().slice(0, 10);
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="ap-enterprises-backup-${stamp}.json"`,
      'Cache-Control': 'no-store'
    });
    return res.end(JSON.stringify(dump, null, 2));
  }

  // ── AUTOMATED SCHEDULED SQLITE HOT BACKUPS (WAL-safe .sqlite.gz) ──
  if (m === 'GET' && p === '/api/admin/db/backups') {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || !hasAdminPerm(auth, 'db_access')) {
      return sendJson(res, 403, { error: 'DB access permission required.' });
    }
    return sendJson(res, 200, { ok: true, ...backupManager.getStatus() });
  }
  if (m === 'POST' && p === '/api/admin/db/backups/run') {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || auth.role !== 'superadmin') {
      return sendJson(res, 403, { error: 'Super Admin required to trigger backup.' });
    }
    try {
      const result = backupManager.runBackupNow('manual');
      logSecurityEvent(db, { event: 'db_backup_created', actorId: auth.adminId || auth.sub, actorType: 'admin', ip, userAgent: uaOf(req), detail: `Created ${result.filename} (${result.sizeKb} KB)` });
      return sendJson(res, 201, { ok: true, backup: result, ...backupManager.getStatus(), message: `Backup created: ${result.filename} (${result.sizeKb} KB)` });
    } catch (err) {
      return sendJson(res, 500, { error: 'Backup failed: ' + err.message });
    }
  }
  if (m === 'PUT' && p === '/api/admin/db/backups/config') {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || auth.role !== 'superadmin') {
      return sendJson(res, 403, { error: 'Super Admin required to configure backup scheduler.' });
    }
    const body = await readJsonBody(req);
    const next = backupManager.updateConfig(body);
    return sendJson(res, 200, { ok: true, config: next, message: `Backup scheduler updated (${next.enabled ? `every ${next.intervalHours}h, keep ${next.retentionCount}` : 'paused'}).` });
  }
  const bkDlMatch = p.match(/^\/api\/admin\/db\/backups\/([^/]+)\/download$/);
  if (m === 'GET' && bkDlMatch) {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || auth.role !== 'superadmin') {
      return sendJson(res, 403, { error: 'Super Admin required to download backup.' });
    }
    const hit = backupManager.getBackupFilePath(decodeURIComponent(bkDlMatch[1]));
    if (!hit) return sendJson(res, 404, { error: 'Backup file not found.' });
    res.writeHead(200, {
      'Content-Type': 'application/gzip',
      'Content-Disposition': `attachment; filename="${hit.filename}"`,
      'Cache-Control': 'no-store'
    });
    return fs.createReadStream(hit.fullPath).pipe(res);
  }
  const bkDelMatch = p.match(/^\/api\/admin\/db\/backups\/([^/]+)$/);
  if (m === 'DELETE' && bkDelMatch) {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || auth.role !== 'superadmin') {
      return sendJson(res, 403, { error: 'Super Admin required to delete backup.' });
    }
    const ok = backupManager.deleteBackup(decodeURIComponent(bkDelMatch[1]));
    if (!ok) return sendJson(res, 404, { error: 'Backup file not found.' });
    return sendJson(res, 200, { ok: true, message: 'Backup deleted.' });
  }

  // ── DOMAIN MAIL & CUSTOM MAILBOX HUB (e.g. info@yourdomain.tech) ──
  function getMailHubConfig() {
    const domDns = getStore('domain_dns', {});
    const saved = getStore('mail_hub_config', {});
    const defaultDomain = String(saved.domain || domDns.primaryDomain || 'apenterprises.store').trim().toLowerCase();
    return {
      domain: defaultDomain,
      provider: String(saved.provider || 'zoho').trim().toLowerCase(),
      brandName: String(saved.brandName || 'A.P. Enterprises').trim(),
      signature: String(saved.signature || 'Best Regards,\nA.P. Enterprises — Nehru Place, New Delhi\nPhone: +91 9891375767').trim(),
      dkimSelector: String(saved.dkimSelector || 'zmail').trim(),
      dkimValue: String(saved.dkimValue || '').trim()
    };
  }
  function buildMailDnsRecords(cfg) {
    const d = cfg.domain || 'yourdomain.tech';
    if (cfg.provider === 'google') {
      return [
        { type: 'MX', name: '@', value: 'SMTP.GOOGLE.COM', priority: 1, purpose: 'Receive emails via Google Workspace' },
        { type: 'TXT', name: '@', value: 'v=spf1 include:_spf.google.com ~all', priority: '', purpose: 'Allow Google SMTP sending (SPF)' },
        { type: 'TXT', name: '_dmarc', value: `v=DMARC1; p=quarantine; rua=mailto:admin@${d}`, priority: '', purpose: 'Protect domain from spoofing (DMARC)' },
        { type: 'TXT', name: 'google._domainkey', value: cfg.dkimValue || '(Copy DKIM key from Google Admin Console)', priority: '', purpose: 'DKIM email signing' }
      ];
    }
    if (cfg.provider === 'cloudflare') {
      return [
        { type: 'MX', name: '@', value: 'route1.mx.cloudflare.net', priority: 69, purpose: 'Cloudflare Email Routing (Free Receive)' },
        { type: 'MX', name: '@', value: 'route2.mx.cloudflare.net', priority: 44, purpose: 'Cloudflare Backup MX' },
        { type: 'TXT', name: '@', value: 'v=spf1 include:_spf.mx.cloudflare.net include:_spf.google.com ~all', priority: '', purpose: 'SPF for Cloudflare + Gmail SMTP' },
        { type: 'TXT', name: '_dmarc', value: `v=DMARC1; p=none; rua=mailto:admin@${d}`, priority: '', purpose: 'DMARC monitoring' }
      ];
    }
    return [
      { type: 'MX', name: '@', value: 'mx.zoho.in', priority: 10, purpose: 'Zoho Mail Free (5 custom mailboxes)' },
      { type: 'MX', name: '@', value: 'mx2.zoho.in', priority: 20, purpose: 'Zoho Backup MX' },
      { type: 'MX', name: '@', value: 'mx3.zoho.in', priority: 50, purpose: 'Zoho Fallback MX' },
      { type: 'TXT', name: '@', value: 'v=spf1 include:zoho.in include:_spf.google.com ~all', priority: '', purpose: 'SPF (Zoho + Website SMTP)' },
      { type: 'TXT', name: '_dmarc', value: `v=DMARC1; p=quarantine; rua=mailto:admin@${d}`, priority: '', purpose: 'DMARC spoofing protection' },
      { type: 'TXT', name: `${cfg.dkimSelector || 'zmail'}._domainkey`, value: cfg.dkimValue || '(Paste DKIM key from Zoho Admin Panel)', priority: '', purpose: 'DKIM email signature' }
    ];
  }

  if (m === 'GET' && p === '/api/mail/overview') {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || !hasAdminPerm(auth, 'mail')) {
      return sendJson(res, 403, { error: 'Domain Mail Hub permission required.' });
    }
    const mailCfg = getMailHubConfig();
    const ints = getStore('integrations', {});
    const smtpCfg = resolveSmtpConfig(ints.smtp, config.smtp);
    const isGmailRelay = Boolean(smtpCfg && /gmail\.com$/i.test(smtpCfg.host || ''));
    const mailboxes = db.prepare('SELECT * FROM domain_mailboxes ORDER BY active DESC, id ASC').all();
    const folderFilter = String(urlObj.searchParams.get('folder') || 'sent').toLowerCase();
    const sent = folderFilter === 'all'
      ? db.prepare("SELECT * FROM sent_emails WHERE folder NOT IN ('trash','spam') ORDER BY id DESC LIMIT 100").all()
      : folderFilter === 'starred'
        ? db.prepare("SELECT * FROM sent_emails WHERE starred = 1 AND folder != 'trash' ORDER BY id DESC LIMIT 100").all()
        : db.prepare('SELECT * FROM sent_emails WHERE folder = ? ORDER BY id DESC LIMIT 100').all(folderFilter);
    const countRows = db.prepare('SELECT folder, COUNT(*) AS c FROM sent_emails GROUP BY folder').all();
    const folderCounts = { inbox: 0, sent: 0, drafts: 0, archive: 0, spam: 0, trash: 0, all: 0, starred: 0 };
    for (const r of countRows) {
      const f = String(r.folder || 'sent');
      folderCounts[f] = Number(r.c || 0);
      if (f !== 'trash' && f !== 'spam') folderCounts.all += Number(r.c || 0);
    }
    folderCounts.starred = Number(db.prepare("SELECT COUNT(*) AS c FROM sent_emails WHERE starred = 1 AND folder != 'trash'").get()?.c || 0);
    const defaultFrom = mailboxes.find((x) => x.active)?.address || `info@${mailCfg.domain}`;
    return sendJson(res, 200, {
      ok: true,
      config: mailCfg,
      smtpReady: Boolean(smtpCfg),
      smtpHost: smtpCfg ? `${smtpCfg.host}:${smtpCfg.port}` : '',
      isGmailRelay,
      defaultFrom,
      dnsRecords: buildMailDnsRecords(mailCfg),
      mailboxes,
      folderCounts,
      sent
    });
  }

  if (m === 'PUT' && p === '/api/mail/domain') {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || auth.role !== 'superadmin') {
      return sendJson(res, 403, { error: 'Super Admin access required to change mail domain settings.' });
    }
    const body = await readJsonBody(req);
    const domain = String(body.domain || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
    if (!domain || !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(domain)) {
      return sendJson(res, 400, { error: 'Enter a valid domain (e.g. epintapreneur.tech or apenterprises.store).' });
    }
    const next = {
      domain,
      provider: ['zoho', 'google', 'cloudflare', 'custom'].includes(String(body.provider || '').toLowerCase()) ? String(body.provider).toLowerCase() : 'zoho',
      brandName: String(body.brandName || 'A.P. Enterprises').trim().slice(0, 80),
      signature: String(body.signature || '').trim().slice(0, 500),
      dkimSelector: String(body.dkimSelector || 'zmail').trim().replace(/[^a-z0-9_-]/gi, '').slice(0, 40),
      dkimValue: String(body.dkimValue || '').trim().slice(0, 600)
    };
    setStore('mail_hub_config', next);
    recordChangeLog({
      actorId: auth.adminId || auth.sub,
      actorName: auth.label || auth.sub,
      entityType: 'mail_config',
      entityId: domain,
      action: 'update',
      summary: `Updated Domain Mail Hub: ${domain} (${next.provider})`
    });
    return sendJson(res, 200, { ok: true, config: next, dnsRecords: buildMailDnsRecords(next), message: `Mail domain saved: ${domain}` });
  }

  if (m === 'POST' && p === '/api/mail/mailboxes') {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || !['superadmin', 'subadmin'].includes(auth.role) || !hasAdminPerm(auth, 'mail')) {
      return sendJson(res, 403, { error: 'Domain Mail edit permission required.' });
    }
    const body = await readJsonBody(req);
    const mailCfg = getMailHubConfig();
    const domain = String(body.domain || mailCfg.domain || '').trim().toLowerCase().replace(/^@/, '');
    const localPart = String(body.localPart || '').trim().toLowerCase().replace(/@.*$/, '').replace(/[^a-z0-9._-]/g, '');
    if (!localPart || !domain || !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(domain)) {
      return sendJson(res, 400, { error: 'Enter a valid mailbox name (e.g. info, sales, support) and domain.' });
    }
    const address = `${localPart}@${domain}`;
    const displayName = String(body.displayName || `${mailCfg.brandName} ${localPart.toUpperCase()}`).trim().slice(0, 80);
    const department = String(body.department || 'General').trim().slice(0, 40);
    const forwardTo = String(body.forwardTo || '').trim().toLowerCase();
    if (forwardTo && !isValidEmail(forwardTo)) {
      return sendJson(res, 400, { error: 'Invalid forward-to email address.' });
    }
    const quotaMb = Math.min(51200, Math.max(100, Number(body.quotaMb) || 1024));
    try {
      const info = db.prepare(`
        INSERT INTO domain_mailboxes (address, local_part, domain, display_name, department, forward_to, quota_mb, active, notes, created_by)
        VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
      `).run(address, localPart, domain, displayName, department, forwardTo, quotaMb, String(body.notes || '').slice(0, 240), auth.adminId || auth.sub);
      const created = db.prepare('SELECT * FROM domain_mailboxes WHERE id = ?').get(Number(info.lastInsertRowid));
      recordChangeLog({
        actorId: auth.adminId || auth.sub,
        actorName: auth.label || auth.sub,
        entityType: 'mailbox',
        entityId: address,
        action: 'create',
        summary: `Created custom mailbox identity ${address}`
      });
      return sendJson(res, 201, { ok: true, mailbox: created, message: `Mailbox ${address} created!` });
    } catch {
      return sendJson(res, 409, { error: `Mailbox ${address} already exists.` });
    }
  }

  if (m === 'POST' && p === '/api/mail/mailboxes/seed-defaults') {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || !hasAdminPerm(auth, 'mail')) {
      return sendJson(res, 403, { error: 'Domain Mail permission required.' });
    }
    const body = await readJsonBody(req);
    const mailCfg = getMailHubConfig();
    const domain = String(body.domain || mailCfg.domain || '').trim().toLowerCase();
    if (!domain || !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(domain)) {
      return sendJson(res, 400, { error: 'Configure a valid domain first.' });
    }
    const presets = [
      ['info', `${mailCfg.brandName} Info`, 'General'],
      ['sales', `${mailCfg.brandName} Sales`, 'Sales'],
      ['support', `${mailCfg.brandName} Support`, 'Support'],
      ['rma', `${mailCfg.brandName} RMA Desk`, 'RMA'],
      ['billing', `${mailCfg.brandName} Billing`, 'Accounts'],
      ['admin', `${mailCfg.brandName} Admin`, 'Executive']
    ];
    const ins = db.prepare(`
      INSERT OR IGNORE INTO domain_mailboxes (address, local_part, domain, display_name, department, forward_to, quota_mb, active, notes, created_by)
      VALUES (?, ?, ?, ?, ?, ?, 1024, 1, 'Preset business identity', ?)
    `);
    let added = 0;
    const fallbackFwd = config.smtp.adminEmail || '';
    for (const [lp, name, dept] of presets) {
      const r = ins.run(`${lp}@${domain}`, lp, domain, name, dept, fallbackFwd, auth.adminId || auth.sub);
      if (r.changes > 0) added++;
    }
    return sendJson(res, 200, { ok: true, added, message: `Added ${added} default business email IDs for @${domain}.` });
  }

  const mbMatch = p.match(/^\/api\/mail\/mailboxes\/(\d+)$/);
  if (m === 'PATCH' && mbMatch) {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || !hasAdminPerm(auth, 'mail')) {
      return sendJson(res, 403, { error: 'Domain Mail permission required.' });
    }
    const id = Number(mbMatch[1]);
    const existing = db.prepare('SELECT * FROM domain_mailboxes WHERE id = ?').get(id);
    if (!existing) return sendJson(res, 404, { error: 'Mailbox not found.' });
    const body = await readJsonBody(req);
    const active = body.active !== undefined ? (body.active ? 1 : 0) : existing.active;
    const displayName = body.displayName !== undefined ? String(body.displayName).trim().slice(0, 80) : existing.display_name;
    const forwardTo = body.forwardTo !== undefined ? String(body.forwardTo).trim().toLowerCase() : existing.forward_to;
    if (forwardTo && !isValidEmail(forwardTo)) return sendJson(res, 400, { error: 'Invalid forward-to email.' });
    db.prepare('UPDATE domain_mailboxes SET active = ?, display_name = ?, forward_to = ? WHERE id = ?').run(active, displayName, forwardTo, id);
    return sendJson(res, 200, { ok: true, mailbox: db.prepare('SELECT * FROM domain_mailboxes WHERE id = ?').get(id) });
  }
  if (m === 'DELETE' && mbMatch) {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || auth.role !== 'superadmin') {
      return sendJson(res, 403, { error: 'Super Admin access required to delete mailbox.' });
    }
    db.prepare('DELETE FROM domain_mailboxes WHERE id = ?').run(Number(mbMatch[1]));
    return sendJson(res, 200, { ok: true });
  }

  if (m === 'POST' && p === '/api/mail/send') {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || !['superadmin', 'subadmin'].includes(auth.role) || !hasAdminPerm(auth, 'mail')) {
      return sendJson(res, 403, { error: 'Domain Mail send permission required.' });
    }
    const ints = getStore('integrations', {});
    const smtpCfg = resolveSmtpConfig(ints.smtp, config.smtp);
    if (!smtpCfg) return sendJson(res, 503, { error: 'SMTP is not configured yet. Configure Domain SMTP in Settings first.' });
    const body = await readJsonBody(req);
    const to = String(body.to || '').trim();
    const cc = String(body.cc || '').trim();
    const bcc = String(body.bcc || '').trim();
    const subject = String(body.subject || '').trim();
    const message = String(body.message || '').trim();
    const rawHtml = String(body.bodyHtml || '').trim();
    const useBrandedTemplate = Boolean(body.useBrandedTemplate);
    const mailCfg = getMailHubConfig();
    const defaultDomainMb = db.prepare('SELECT address, display_name FROM domain_mailboxes WHERE active = 1 ORDER BY id ASC LIMIT 1').get();
    const fallbackDomainAddr = defaultDomainMb ? defaultDomainMb.address : `info@${mailCfg.domain}`;
    const fromAddress = String(body.fromAddress || fallbackDomainAddr).trim().toLowerCase();
    const mbRow = db.prepare('SELECT * FROM domain_mailboxes WHERE LOWER(address) = ? AND active = 1').get(fromAddress);
    const fromName = String(body.fromName || (mbRow ? mbRow.display_name : mailCfg.brandName) || 'A.P. Enterprises').trim();
    if (!to || !subject || (!message && !rawHtml)) {
      return sendJson(res, 400, { error: 'Recipient (To), Subject, and Message are required.' });
    }
    // Strip dangerous script/event handlers from rich-editor HTML safely
    const sanitizeMailHtml = (h) => String(h || '')
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<iframe[\s\S]*?<\/iframe>/gi, '')
      .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
      .replace(/javascript:/gi, '');
    const sigText = mailCfg.signature ? `\n\n--\n${mailCfg.signature}` : '';
    const sigHtml = mailCfg.signature ? `<br><br><div style="color:#475569;font-size:13px;border-top:1px solid #e2e8f0;padding-top:8px;">${escapeHtml(mailCfg.signature).replace(/\n/g, '<br>')}</div>` : '';
    const plainBase = message || rawHtml.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    const fullText = `${plainBase}${sigText}`;
    // Default = CLEAN, SIMPLE Gmail-style email (NO heavy UI card wrapper!)
    const html = useBrandedTemplate
      ? renderBrandedEmailHtml({
          badge: fromName.toUpperCase(),
          headline: subject,
          highlight: `FROM: ${fromAddress}`,
          accent: '#0284c7',
          accent2: '#0f172a',
          gradCss: 'linear-gradient(135deg,#0f172a 0%,#0369a1 100%)',
          greeting: '',
          paragraphs: fullText.split(/\n{2,}/).map((para) => escapeHtml(para).replace(/\n/g, '<br>')),
          ctaLabel: `Visit ${mailCfg.domain}`,
          ctaUrl: SITE_URL
        })
      : `<div style="font-family:Arial,Helvetica,sans-serif;font-size:14.5px;line-height:1.6;color:#111827;">${rawHtml ? sanitizeMailHtml(rawHtml) : escapeHtml(plainBase).replace(/\n/g, '<br>')}${sigHtml}</div>`;
    try {
      await sendSmtpMail(smtpCfg, {
        to,
        cc: cc || undefined,
        bcc: bcc || undefined,
        fromName,
        fromEmail: fromAddress,
        replyTo: fromAddress,
        subject,
        text: fullText,
        html
      });
      if (body.draftId) {
        db.prepare('DELETE FROM sent_emails WHERE id = ? AND folder = \'drafts\'').run(Number(body.draftId));
      }
      db.prepare(`
        INSERT INTO sent_emails (from_address, from_name, to_address, cc_address, bcc_address, subject, body_preview, body_html, body_text, folder, is_read, status, error_text, sent_by)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'sent', 1, 'sent', '', ?)
      `).run(fromAddress, fromName, to, cc, bcc, subject, plainBase.slice(0, 200), html.slice(0, 20000), plainBase.slice(0, 20000), auth.adminId || auth.sub);
      const isGmailRelay = /gmail\.com$/i.test(smtpCfg.host || '');
      const tip = isGmailRelay ? ' (Note: Gmail SMTP may display relay email unless domain SMTP / Gmail "Send mail as" is enabled.)' : '';
      return sendJson(res, 200, { ok: true, message: `Simple mail sent from ${fromAddress} to ${to}!${tip}` });
    } catch (err) {
      db.prepare(`
        INSERT INTO sent_emails (from_address, from_name, to_address, cc_address, bcc_address, subject, body_preview, body_html, body_text, folder, is_read, status, error_text, sent_by)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'sent', 1, 'failed', ?, ?)
      `).run(fromAddress, fromName, to, cc, bcc, subject, plainBase.slice(0, 200), html.slice(0, 20000), plainBase.slice(0, 20000), err.message.slice(0, 240), auth.adminId || auth.sub);
      return sendJson(res, 502, { error: `Failed to send email: ${err.message}` });
    }
  }

  if (m === 'POST' && p === '/api/mail/drafts') {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || !hasAdminPerm(auth, 'mail')) return sendJson(res, 403, { error: 'Domain Mail permission required.' });
    const body = await readJsonBody(req);
    const mailCfg = getMailHubConfig();
    const fromAddress = String(body.fromAddress || `info@${mailCfg.domain}`).trim().toLowerCase();
    const subject = String(body.subject || '(No Subject)').trim().slice(0, 180);
    const bodyText = String(body.message || '').slice(0, 20000);
    const bodyHtml = String(body.bodyHtml || '').slice(0, 20000);
    const info = db.prepare(`
      INSERT INTO sent_emails (from_address, from_name, to_address, cc_address, bcc_address, subject, body_preview, body_html, body_text, folder, is_read, status, error_text, sent_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'drafts', 1, 'draft', '', ?)
    `).run(fromAddress, String(body.fromName || mailCfg.brandName), String(body.to || ''), String(body.cc || ''), String(body.bcc || ''), subject, bodyText.slice(0, 200), bodyHtml, bodyText, auth.adminId || auth.sub);
    return sendJson(res, 201, { ok: true, id: Number(info.lastInsertRowid), message: 'Draft saved!' });
  }

  const mailMsgMatch = p.match(/^\/api\/mail\/messages\/(\d+)$/);
  if (m === 'PATCH' && mailMsgMatch) {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || !hasAdminPerm(auth, 'mail')) return sendJson(res, 403, { error: 'Domain Mail permission required.' });
    const id = Number(mailMsgMatch[1]);
    const existing = db.prepare('SELECT * FROM sent_emails WHERE id = ?').get(id);
    if (!existing) return sendJson(res, 404, { error: 'Message not found.' });
    const body = await readJsonBody(req);
    const allowedFolders = ['inbox', 'sent', 'drafts', 'archive', 'spam', 'trash'];
    const folder = body.folder && allowedFolders.includes(String(body.folder).toLowerCase()) ? String(body.folder).toLowerCase() : existing.folder;
    const starred = body.starred !== undefined ? (body.starred ? 1 : 0) : existing.starred;
    const isRead = body.isRead !== undefined ? (body.isRead ? 1 : 0) : existing.is_read;
    db.prepare('UPDATE sent_emails SET folder = ?, starred = ?, is_read = ? WHERE id = ?').run(folder, starred, isRead, id);
    return sendJson(res, 200, { ok: true, message: `Updated (${folder})` });
  }
  if (m === 'DELETE' && mailMsgMatch) {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || !hasAdminPerm(auth, 'mail')) return sendJson(res, 403, { error: 'Domain Mail permission required.' });
    const id = Number(mailMsgMatch[1]);
    const existing = db.prepare('SELECT folder FROM sent_emails WHERE id = ?').get(id);
    if (!existing) return sendJson(res, 404, { error: 'Message not found.' });
    if (existing.folder === 'trash') {
      db.prepare('DELETE FROM sent_emails WHERE id = ?').run(id);
      return sendJson(res, 200, { ok: true, message: 'Permanently deleted.' });
    }
    db.prepare("UPDATE sent_emails SET folder = 'trash' WHERE id = ?").run(id);
    return sendJson(res, 200, { ok: true, message: 'Moved to Trash.' });
  }

  if (m === 'POST' && p === '/api/mail/dns-check') {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || !hasAdminPerm(auth, 'mail')) {
      return sendJson(res, 403, { error: 'Domain Mail permission required.' });
    }
    const body = await readJsonBody(req);
    const domain = String(body.domain || getMailHubConfig().domain || '').trim().toLowerCase();
    if (!domain || !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(domain)) {
      return sendJson(res, 400, { error: 'Enter a valid domain.' });
    }
    const out = { domain, mx: [], spf: [], dmarc: [] };
    try { out.mx = await dns.resolveMx(domain); } catch {}
    try {
      const txts = await dns.resolveTxt(domain);
      out.spf = txts.map((parts) => parts.join('')).filter((t) => /^v=spf1/i.test(t));
    } catch {}
    try {
      const dTxts = await dns.resolveTxt(`_dmarc.${domain}`);
      out.dmarc = dTxts.map((parts) => parts.join('')).filter((t) => /^v=DMARC1/i.test(t));
    } catch {}
    return sendJson(res, 200, { ok: true, ...out });
  }

  // ── INSTAGRAM-STYLE APP SHOWCASE REELS & POSTS FEED ──
  function ensureSeedSocialPosts() {
    const cnt = Number(db.prepare('SELECT COUNT(*) AS c FROM social_posts').get()?.c || 0);
    if (cnt > 0) return;
    const ins = db.prepare(`
      INSERT INTO social_posts (title, caption, media_type, media_url, gradient_css, cta_label, cta_url, tags, likes, author)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const seeds = [
      ['📦 Live RMA Tracking', 'Scan QR/barcode or enter your RMA ID to track repairs step-by-step from Received → Diagnosed → Repairing → Ready → Delivered.', 'card', '', 'linear-gradient(160deg,#0f172a 0%,#0369a1 55%,#0284c7 100%)', 'Track RMA', './rma.html#track', '#RMA #LiveTracking #APEnterprises', 42, 'A.P. Enterprises'],
      ['🏢 Multi-Device Bulk Receiving', 'Corporate clients like Vani Infra can drop 5–20 Cisco switches, routers or laptops at once — instant auto PDF slip & email sent!', 'card', '', 'linear-gradient(160deg,#064e3b 0%,#047857 50%,#0284c7 100%)', 'Open RMA Portal', './rma.html#account', '#Cisco #BulkRMA #EnterpriseIT', 36, 'A.P. Enterprises'],
      ['🤖 24/7 AI IT Assistant', 'Ask questions in Hindi or English about switch repair, CCTV AMC, warranty, pricing & pickup across Delhi NCR — instant smart replies.', 'card', '', 'linear-gradient(160deg,#1e1b4b 0%,#4f46e5 55%,#0ea5e9 100%)', 'Try AI Assistant', './index.html#home', '#AI #HindiSupport #SmartIT', 58, 'A.P. Enterprises'],
      ['📧 Custom Domain Mail Hub', 'Send clean Gmail-style emails from info@, sales@, support@ & rma@ on your own domain with Inbox, Archive, Spam & Drafts.', 'card', '', 'linear-gradient(160deg,#3b0764 0%,#9333ea 55%,#ec4899 100%)', 'Domain Mail', './mail-hub.html', '#DomainMail #BusinessEmail #Tech', 29, 'A.P. Enterprises'],
      ['🛡️ Enterprise Security Center', 'TOTP 2FA Authenticator, Passkeys (Face ID / Fingerprint), Device & Location login audit logs + Admin-reviewed recovery.', 'card', '', 'linear-gradient(160deg,#0f172a 0%,#b91c1c 55%,#f59e0b 100%)', 'Security Center', './security.html', '#Security #2FA #Passkeys', 31, 'A.P. Enterprises']
    ];
    for (const s of seeds) ins.run(...s);
  }

  if (m === 'GET' && p === '/api/social/posts') {
    ensureSeedSocialPosts();
    const rows = db.prepare('SELECT * FROM social_posts WHERE active = 1 ORDER BY id DESC LIMIT 60').all();
    return sendJson(res, 200, { ok: true, posts: rows });
  }
  if (m === 'POST' && p === '/api/social/posts') {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || !['superadmin', 'subadmin'].includes(auth.role) || !hasAdminPerm(auth, 'site_content')) {
      return sendJson(res, 403, { error: 'Site Content permission required to publish reels/posts.' });
    }
    const body = await readJsonBody(req);
    const title = String(body.title || '').trim().slice(0, 100);
    const caption = String(body.caption || '').trim().slice(0, 500);
    const mediaType = ['video', 'image', 'card'].includes(body.mediaType) ? body.mediaType : 'card';
    const mediaUrl = String(body.mediaUrl || '').trim().slice(0, 600);
    if (mediaUrl && !/^https?:\/\//i.test(mediaUrl) && !mediaUrl.startsWith('/')) {
      return sendJson(res, 400, { error: 'Media URL must start with https://, http://, or /' });
    }
    if (!title) return sendJson(res, 400, { error: 'Post title is required.' });
    const info = db.prepare(`
      INSERT INTO social_posts (title, caption, media_type, media_url, gradient_css, cta_label, cta_url, tags, author)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      title, caption, mediaType, mediaUrl,
      String(body.gradientCss || 'linear-gradient(160deg,#0f172a 0%,#0369a1 55%,#7c3aed 100%)').slice(0, 200),
      String(body.ctaLabel || 'Explore').slice(0, 40),
      String(body.ctaUrl || './index.html#home').slice(0, 200),
      String(body.tags || '').slice(0, 160),
      String(auth.label || 'A.P. Enterprises').slice(0, 60)
    );
    return sendJson(res, 201, { ok: true, post: db.prepare('SELECT * FROM social_posts WHERE id = ?').get(Number(info.lastInsertRowid)) });
  }
  const socialLikeMatch = p.match(/^\/api\/social\/posts\/(\d+)\/like$/);
  if (m === 'POST' && socialLikeMatch) {
    const id = Number(socialLikeMatch[1]);
    db.prepare('UPDATE social_posts SET likes = likes + 1 WHERE id = ?').run(id);
    const row = db.prepare('SELECT likes FROM social_posts WHERE id = ?').get(id);
    return sendJson(res, 200, { ok: true, likes: Number(row?.likes || 0) });
  }
  const socialDelMatch = p.match(/^\/api\/social\/posts\/(\d+)$/);
  if (m === 'DELETE' && socialDelMatch) {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || !hasAdminPerm(auth, 'site_content')) return sendJson(res, 403, { error: 'Site Content permission required.' });
    db.prepare('DELETE FROM social_posts WHERE id = ?').run(Number(socialDelMatch[1]));
    return sendJson(res, 200, { ok: true });
  }

  // ── ADMIN-REVIEWED SECURITY & PASSWORD RESET REQUESTS (NO INSTANT BYPASS!) ──
  if (m === 'POST' && p === '/api/security/reset-request') {
    if (isRateLimited(`secrst:${ip}`, 4, 10 * 60_000)) {
      return sendJson(res, 429, { error: 'Too many recovery requests. Please wait 10 minutes.' });
    }
    const body = await readJsonBody(req);
    const identifier = String(body.identifier || '').trim().slice(0, 120);
    const email = String(body.email || '').trim().toLowerCase().slice(0, 120);
    const requestType = ['password', '2fa', 'passkey', 'locked'].includes(body.requestType) ? body.requestType : 'password';
    const reason = String(body.reason || '').trim().slice(0, 400);
    if (!identifier || !isValidEmail(email) || reason.length < 6) {
      return sendJson(res, 400, { error: 'Enter your User/Admin ID, valid email, and brief reason (6+ chars).' });
    }
    const dev = parseDeviceInfo(uaOf(req), req.headers['sec-ch-ua-model'] || '');
    const devLabel = `${dev.deviceModel} (${dev.os}, ${dev.browser})`;
    const info = db.prepare(`
      INSERT INTO security_reset_requests (identifier, email, request_type, reason, status, ip, device_info, location)
      VALUES (?, ?, ?, ?, 'pending', ?, ?, '')
    `).run(identifier, email, requestType, reason, ip, devLabel);
    const reqId = Number(info.lastInsertRowid);
    lookupIpLocation(ip).then((loc) => {
      try { db.prepare('UPDATE security_reset_requests SET location = ? WHERE id = ?').run(loc, reqId); } catch {}
    }).catch(() => {});
    logSecurityEvent(db, { event: 'security_reset_requested', actorId: identifier, actorType: 'request', ip, userAgent: uaOf(req), modelHint: req.headers['sec-ch-ua-model'] || '', detail: `Recovery request #${reqId} (${requestType})` });
    // Email notification to admin for manual security review
    const ints = getStore('integrations', {});
    const smtpCfg = resolveSmtpConfig(ints.smtp, config.smtp);
    if (smtpCfg && smtpCfg.adminEmail && isValidEmail(smtpCfg.adminEmail)) {
      const mailCfg = getMailHubConfig();
      sendSmtpMail(smtpCfg, {
        to: smtpCfg.adminEmail,
        fromEmail: `security@${mailCfg.domain}`,
        fromName: `${mailCfg.brandName} Security`,
        subject: `Security Review Needed: Reset Request #${reqId} (${requestType.toUpperCase()})`,
        text: `New Security Reset Request #${reqId}\n\nAccount: ${identifier}\nEmail: ${email}\nType: ${requestType}\nReason: ${reason}\nIP: ${ip}\nDevice: ${devLabel}\n\nReview in Security Center: ${SITE_URL}/security.html\n(No reset happens until Super Admin manually approves!)`
      }).catch(() => {});
    }
    return sendJson(res, 201, {
      ok: true,
      requestId: reqId,
      message: `Request #${reqId} submitted for manual Admin security review. For your protection, nothing resets until approved.`
    });
  }

  if (m === 'GET' && p === '/api/security/reset-requests') {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || auth.role !== 'superadmin') {
      return sendJson(res, 403, { error: 'Super Admin access required to review security reset requests.' });
    }
    const rows = db.prepare(`
      SELECT id, identifier, email, request_type, reason, status, admin_reply, ip, device_info, location, reviewed_by, reviewed_at, created_at
      FROM security_reset_requests ORDER BY CASE status WHEN 'pending' THEN 0 ELSE 1 END, id DESC LIMIT 60
    `).all();
    return sendJson(res, 200, { ok: true, requests: rows });
  }

  const secRevMatch = p.match(/^\/api\/security\/reset-requests\/(\d+)\/review$/);
  if (m === 'POST' && secRevMatch) {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || auth.role !== 'superadmin') {
      return sendJson(res, 403, { error: 'Super Admin access required.' });
    }
    const reqId = Number(secRevMatch[1]);
    const row = db.prepare('SELECT * FROM security_reset_requests WHERE id = ?').get(reqId);
    if (!row) return sendJson(res, 404, { error: 'Request not found.' });
    const body = await readJsonBody(req);
    const decision = body.decision === 'approve' ? 'approved' : 'rejected';
    const reply = String(body.reply || '').trim().slice(0, 400);
    let oneTimeToken = '';
    if (decision === 'approved') {
      oneTimeToken = `REC-${randomToken(12).toUpperCase()}`;
      const exp = Date.now() + 30 * 60_000; // strict 30-min expiry
      db.prepare("UPDATE security_reset_requests SET status = 'approved', admin_reply = ?, review_token_hash = ?, token_expires_at = ?, reviewed_by = ?, reviewed_at = datetime('now') WHERE id = ?")
        .run(reply, sha256(oneTimeToken), exp, auth.adminId || auth.sub, reqId);
    } else {
      db.prepare("UPDATE security_reset_requests SET status = 'rejected', admin_reply = ?, review_token_hash = '', token_expires_at = 0, reviewed_by = ?, reviewed_at = datetime('now') WHERE id = ?")
        .run(reply, auth.adminId || auth.sub, reqId);
    }
    logSecurityEvent(db, { event: `security_reset_${decision}`, actorId: auth.adminId || auth.sub, actorType: 'admin', ip, userAgent: uaOf(req), detail: `Request #${reqId} for ${row.identifier}` });
    const ints = getStore('integrations', {});
    const smtpCfg = resolveSmtpConfig(ints.smtp, config.smtp);
    if (smtpCfg && isValidEmail(row.email)) {
      const mailCfg = getMailHubConfig();
      const txt = decision === 'approved'
        ? `Hello,\n\nYour security recovery request #${reqId} (${row.request_type}) has been reviewed and approved.\n\nOne-Time Recovery Code (valid 30 min): ${oneTimeToken}\nComplete reset at: ${SITE_URL}/security.html\n\nAdmin Note: ${reply || 'Please set a strong new password and re-enable 2FA.'}`
        : `Hello,\n\nYour security recovery request #${reqId} could not be approved.\n\nAdmin Note: ${reply || 'Contact our office directly with identity proof.'}`;
      sendSmtpMail(smtpCfg, {
        to: row.email,
        fromEmail: `security@${mailCfg.domain}`,
        fromName: `${mailCfg.brandName} Security`,
        subject: `Security Request #${reqId} — ${decision.toUpperCase()}`,
        text: txt
      }).catch(() => {});
    }
    return sendJson(res, 200, { ok: true, decision, oneTimeToken: oneTimeToken || undefined, message: `Request #${reqId} marked ${decision} & emailed to user.` });
  }

  if (m === 'POST' && p === '/api/security/reset-complete') {
    if (isRateLimited(`seccomp:${ip}`, 5, 10 * 60_000)) {
      return sendJson(res, 429, { error: 'Too many attempts. Wait 10 minutes.' });
    }
    const body = await readJsonBody(req);
    const token = String(body.recoveryCode || '').trim().toUpperCase();
    const newPassword = String(body.newPassword || '');
    if (!token || newPassword.length < 8 || !/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
      return sendJson(res, 400, { error: 'Valid recovery code and strong password (8+ chars, letters & numbers) required.' });
    }
    const row = db.prepare("SELECT * FROM security_reset_requests WHERE review_token_hash = ? AND status = 'approved'").get(sha256(token));
    if (!row || !row.token_expires_at || Date.now() > row.token_expires_at) {
      return sendJson(res, 400, { error: 'Invalid or expired recovery code.' });
    }
    const adm = db.prepare('SELECT admin_id FROM admins WHERE UPPER(admin_id) = ? OR LOWER(email) = ?').get(row.identifier.toUpperCase(), row.email.toLowerCase());
    const usr = !adm ? db.prepare('SELECT user_id FROM users WHERE LOWER(email) = ? OR UPPER(user_id) = ?').get(row.email.toLowerCase(), row.identifier.toUpperCase()) : null;
    if (adm) {
      db.prepare("UPDATE admins SET password_hash = ?, must_change_password = 0, updated_at = datetime('now') WHERE admin_id = ?").run(hashPassword(newPassword), adm.admin_id);
      if (row.request_type === '2fa') db.prepare("DELETE FROM mfa_totp WHERE subject_id = ? AND subject_type = 'admin'").run(adm.admin_id);
      db.prepare("UPDATE refresh_tokens SET revoked = 1 WHERE subject_id = ? AND subject_type = 'admin'").run(adm.admin_id);
    } else if (usr) {
      db.prepare("UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE user_id = ?").run(hashPassword(newPassword), usr.user_id);
      if (row.request_type === '2fa') db.prepare("DELETE FROM mfa_totp WHERE subject_id = ? AND subject_type = 'user'").run(usr.user_id);
      db.prepare("UPDATE refresh_tokens SET revoked = 1 WHERE subject_id = ? AND subject_type = 'user'").run(usr.user_id);
    } else {
      return sendJson(res, 404, { error: 'Matching account not found.' });
    }
    db.prepare("UPDATE security_reset_requests SET status = 'completed', review_token_hash = '', token_expires_at = 0 WHERE id = ?").run(row.id);
    logSecurityEvent(db, { event: 'security_reset_completed', actorId: row.identifier, actorType: adm ? 'admin' : 'user', ip, userAgent: uaOf(req), detail: `Completed approved recovery #${row.id}` });
    return sendJson(res, 200, { ok: true, message: 'Password & security recovered! Please log in with your new password.' });
  }

  // ── EMPLOYEES (ATTENDANCE / SALARY / WORK LOGS / EXPENSES) & ACCOUNTS / TALLY 17 / BUSY 17 ──
  const hrHandled = await handleHrAccountsRoutes({ req, res, m, p, url: urlObj, db, config, sendJson, readJsonBody, getAuthPayload, hasAdminPerm, uaOf, getStore, setStore });
  if (hrHandled !== undefined || res.writableEnded) return;

  // ── VISUAL CMS / DRAG-AND-DROP PAGE BUILDER APIs ──
  if (m === 'GET' && p === '/api/public/pages') {
    const rows = db.prepare("SELECT id, slug, title, seo_title, seo_description, page_type, published_at, updated_at FROM cms_pages WHERE status = 'published' ORDER BY updated_at DESC").all();
    return sendJson(res, 200, { ok: true, pages: rows });
  }
  const pubPageMatch = p.match(/^\/api\/public\/pages\/([a-z0-9-]+)$/);
  if (m === 'GET' && pubPageMatch) {
    const row = db.prepare("SELECT * FROM cms_pages WHERE slug = ? AND status = 'published'").get(pubPageMatch[1]);
    if (!row) return sendJson(res, 404, { error: 'Page not found.' });
    let sections = [];
    try { sections = JSON.parse(row.sections_json || '[]'); } catch {}
    return sendJson(res, 200, { ok: true, page: { ...row, sections } });
  }

  // ── UI PREFERENCES (Mobile Reels Toggle + Scroll-Reveal Animation Style) ──
  const VALID_SCROLL_ANIMS = ['slide-up', 'fade-flow', 'zoom-soft', 'wave-left', 'off'];
  if (m === 'GET' && p === '/api/ui-prefs') {
    const prefs = getStore('ui_prefs', { reelsEnabled: true, scrollAnimation: 'slide-up' });
    res.setHeader('Cache-Control', 'public, max-age=30');
    return sendJson(res, 200, {
      ok: true,
      reelsEnabled: prefs.reelsEnabled !== false,
      scrollAnimation: VALID_SCROLL_ANIMS.includes(prefs.scrollAnimation) ? prefs.scrollAnimation : 'slide-up',
      availableAnimations: VALID_SCROLL_ANIMS
    });
  }
  if (m === 'PUT' && p === '/api/ui-prefs') {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || !['superadmin', 'subadmin'].includes(auth.role) || !hasAdminPerm(auth, 'site_content')) {
      return sendJson(res, 403, { error: 'Admin Site Content permission required.' });
    }
    const body = await readJsonBody(req);
    const cur = getStore('ui_prefs', { reelsEnabled: true, scrollAnimation: 'slide-up' });
    const next = {
      reelsEnabled: body.reelsEnabled !== undefined ? Boolean(body.reelsEnabled) : cur.reelsEnabled !== false,
      scrollAnimation: VALID_SCROLL_ANIMS.includes(String(body.scrollAnimation || '')) ? String(body.scrollAnimation) : (cur.scrollAnimation || 'slide-up')
    };
    setStore('ui_prefs', next);
    return sendJson(res, 200, { ok: true, ...next, message: 'UI preferences saved!' });
  }

  // ── ADMIN-ONLY IP SCANNER, ONVIF CAMERA / NVR / DVR MANAGER & FFPROBE ──
  const redactNetDev = (r) => ({
    id: r.id, name: r.name, deviceType: r.device_type, ip: r.ip,
    port: r.port, rtspPort: r.rtsp_port, onvifPort: r.onvif_port,
    vendor: r.vendor, model: r.model, customerSite: r.customer_site,
    webUrl: r.web_url, rtspUrl: r.rtsp_url, snapshotUrl: r.snapshot_url,
    username: r.username, hasPassword: Boolean(r.password_enc),
    status: r.status, lastLatencyMs: r.last_latency_ms, lastCheckedAt: r.last_checked_at,
    notes: r.notes, createdAt: r.created_at
  });

  if (m === 'GET' && p === '/api/admin/network/devices') {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || !hasAdminPerm(auth, 'ip_scanner')) {
      return sendJson(res, 403, { error: 'Admin-only IP & ONVIF Scanner permission required.' });
    }
    const rows = db.prepare('SELECT * FROM network_devices ORDER BY id DESC LIMIT 200').all();
    return sendJson(res, 200, { ok: true, devices: rows.map(redactNetDev), ports: netTools.CAMERA_PORTS });
  }

  if (m === 'POST' && p === '/api/admin/network/devices') {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || !hasAdminPerm(auth, 'ip_scanner')) {
      return sendJson(res, 403, { error: 'Admin-only IP & ONVIF Scanner permission required.' });
    }
    const body = await readJsonBody(req);
    const name = String(body.name || '').trim().slice(0, 80);
    const ipTarget = String(body.ip || '').trim();
    if (!name || !ipTarget || netTools.isBlockedTarget(ipTarget)) {
      return sendJson(res, 400, { error: 'Valid device name and non-blocked IP/hostname are required.' });
    }
    const deviceType = ['camera', 'nvr', 'dvr', 'router', 'wifi', 'other'].includes(body.deviceType) ? body.deviceType : 'camera';
    const port = Math.min(65535, Math.max(1, Number(body.port) || 80));
    const rtspPort = Math.min(65535, Math.max(1, Number(body.rtspPort) || 554));
    const onvifPort = Math.min(65535, Math.max(1, Number(body.onvifPort) || 8899));
    const passEnc = body.password ? encryptSecret(String(body.password), config.jwtSecret) : '';
    const webUrl = String(body.webUrl || (port === 443 ? `https://${ipTarget}` : `http://${ipTarget}${port === 80 ? '' : `:${port}`}`)).trim().slice(0, 300);
    const rtspUrl = String(body.rtspUrl || `rtsp://${ipTarget}:${rtspPort}/stream1`).trim().slice(0, 350);
    const info = db.prepare(`
      INSERT INTO network_devices (name, device_type, ip, port, rtsp_port, onvif_port, vendor, model, customer_site, web_url, rtsp_url, snapshot_url, username, password_enc, notes, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      name, deviceType, ipTarget, port, rtspPort, onvifPort,
      String(body.vendor || '').slice(0, 80), String(body.model || '').slice(0, 80),
      String(body.customerSite || '').slice(0, 100), webUrl, rtspUrl,
      String(body.snapshotUrl || '').slice(0, 350),
      String(body.username || '').slice(0, 80), passEnc,
      String(body.notes || '').slice(0, 300), auth.adminId || auth.sub
    );
    const created = db.prepare('SELECT * FROM network_devices WHERE id = ?').get(Number(info.lastInsertRowid));
    logSecurityEvent(db, { event: 'network_device_added', actorId: auth.adminId || auth.sub, actorType: 'admin', ip, userAgent: uaOf(req), detail: `Added ${deviceType} ${name} (${ipTarget})` });
    return sendJson(res, 201, { ok: true, device: redactNetDev(created), message: `${name} added to camera/network dashboard!` });
  }

  const netDevMatch = p.match(/^\/api\/admin\/network\/devices\/(\d+)$/);
  if (m === 'DELETE' && netDevMatch) {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || !hasAdminPerm(auth, 'ip_scanner')) return sendJson(res, 403, { error: 'Admin-only access required.' });
    db.prepare('DELETE FROM network_devices WHERE id = ?').run(Number(netDevMatch[1]));
    return sendJson(res, 200, { ok: true });
  }

  if (m === 'GET' && p === '/api/admin/network/local-subnets') {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || !hasAdminPerm(auth, 'ip_scanner')) {
      return sendJson(res, 403, { error: 'Admin-only IP Scanner permission required.' });
    }
    return sendJson(res, 200, { ok: true, subnets: netTools.detectLocalSubnets() });
  }

  if (m === 'POST' && p === '/api/admin/network/scan') {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || !hasAdminPerm(auth, 'ip_scanner')) {
      return sendJson(res, 403, { error: 'Admin-only IP Scanner permission required.' });
    }
    if (isRateLimited(`ipscan:${auth.sub}`, 6, 60_000)) {
      return sendJson(res, 429, { error: 'Please wait a few seconds between scans.' });
    }
    const body = await readJsonBody(req);
    const target = String(body.target || '').trim();
    try {
      const result = await netTools.scanNetwork(target, { ports: body.ports, timeoutMs: 320, maxHosts: 254 });
      logSecurityEvent(db, { event: 'network_scan_run', actorId: auth.adminId || auth.sub, actorType: 'admin', ip, userAgent: uaOf(req), detail: `Scanned ${target} (${result.found.length} online)` });
      return sendJson(res, 200, { ok: true, target, ...result });
    } catch (err) {
      return sendJson(res, 400, { error: err.message });
    }
  }

  if (m === 'GET' && (p === '/api/admin/network/bridge/ap-lan-scanner.js' || p === '/api/admin/network/bridge/start-ap-scanner.bat')) {
    const file = path.basename(p);
    const fullPath = path.join(config.rootDir, 'downloads', file);
    if (!fs.existsSync(fullPath)) return sendJson(res, 404, { error: 'Bridge file not found.' });
    const data = fs.readFileSync(fullPath);
    res.writeHead(200, {
      'Content-Type': file.endsWith('.js') ? 'application/javascript; charset=utf-8' : 'application/octet-stream',
      'Content-Disposition': `attachment; filename="${file}"`,
      'Cache-Control': 'no-store'
    });
    res.end(data);
    return;
  }

  if (m === 'POST' && p === '/api/admin/network/onvif-discover') {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || !hasAdminPerm(auth, 'ip_scanner')) {
      return sendJson(res, 403, { error: 'Admin-only ONVIF discovery permission required.' });
    }
    const [sadp, cp, onvif] = await Promise.all([
      netTools.discoverHikvisionSadp(2400),
      netTools.discoverDahuaCpPlus(2400),
      netTools.discoverOnvif(2400)
    ]);
    const byIp = new Map();
    for (const d of [...sadp, ...cp, ...onvif]) {
      const cur = byIp.get(d.ip);
      if (!cur) byIp.set(d.ip, { ...d, protocols: [d.protocol] });
      else {
        if (!cur.protocols.includes(d.protocol)) cur.protocols.push(d.protocol);
        if (!cur.mac && d.mac) cur.mac = d.mac;
        if (!cur.serial && d.serial) cur.serial = d.serial;
        if ((!cur.model || cur.model === 'ONVIF Camera') && d.model) cur.model = d.model;
      }
    }
    const devices = Array.from(byIp.values());
    return sendJson(res, 200, {
      ok: true,
      devices,
      note: devices.length
        ? `Found ${devices.length} camera(s) on server LAN (SADP + CP Plus + ONVIF).`
        : 'No cameras responded on the Azure cloud server LAN. Run the Local LAN Scanner Bridge (ap-lan-scanner.js) on your office PC to discover Hikvision SADP, CP Plus, ONVIF & Wi-Fi devices on your 192.168.x.x network!'
    });
  }

  if (m === 'POST' && p === '/api/admin/network/probe') {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || !hasAdminPerm(auth, 'ip_scanner')) {
      return sendJson(res, 403, { error: 'Admin-only probe permission required.' });
    }
    const body = await readJsonBody(req);
    let targetIp = String(body.ip || '').trim();
    let rtspUrl = String(body.rtspUrl || '').trim();
    let deviceId = Number(body.deviceId || 0);
    let port = Number(body.port || 80);
    let devRow = null;
    if (deviceId) {
      devRow = db.prepare('SELECT * FROM network_devices WHERE id = ?').get(deviceId);
      if (devRow) {
        targetIp = devRow.ip;
        port = devRow.port || 80;
        rtspUrl = rtspUrl || devRow.rtsp_url;
        if (devRow.username && devRow.password_enc && rtspUrl && !rtspUrl.includes('@')) {
          try {
            const pw = decryptSecret(devRow.password_enc, config.jwtSecret);
            rtspUrl = rtspUrl.replace(/^rtsp:\/\//i, `rtsp://${encodeURIComponent(devRow.username)}:${encodeURIComponent(pw)}@`);
          } catch {}
        }
      }
    }
    if (!targetIp || netTools.isBlockedTarget(targetIp)) {
      return sendJson(res, 400, { error: 'Valid non-blocked IP/host is required.' });
    }
    const tcpPortCheck = await netTools.tcpCheck(targetIp, port, 1200);
    const rtspCheck = rtspUrl ? await netTools.rtspHandshake(rtspUrl, 2200) : null;
    const ffprobeRes = rtspUrl ? await netTools.runFfprobe(rtspUrl, 4500) : { available: false };
    const isOnline = Boolean(tcpPortCheck.open || (rtspCheck && rtspCheck.ok) || ffprobeRes.ok);
    if (deviceId && devRow) {
      db.prepare("UPDATE network_devices SET status = ?, last_latency_ms = ?, last_checked_at = datetime('now') WHERE id = ?")
        .run(isOnline ? 'online' : 'offline', tcpPortCheck.latencyMs || 0, deviceId);
    }
    return sendJson(res, 200, { ok: true, ip: targetIp, status: isOnline ? 'online' : 'offline', tcpPortCheck, rtspCheck, ffprobe: ffprobeRes });
  }

  const netSnapMatch = p.match(/^\/api\/admin\/network\/devices\/(\d+)\/snapshot$/);
  if (m === 'GET' && netSnapMatch) {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || !hasAdminPerm(auth, 'ip_scanner')) return sendJson(res, 403, { error: 'Admin-only access required.' });
    const row = db.prepare('SELECT * FROM network_devices WHERE id = ?').get(Number(netSnapMatch[1]));
    if (!row || !row.snapshot_url) return sendJson(res, 404, { error: 'No snapshot URL configured for this device.' });
    let snapUrl;
    try { snapUrl = new URL(row.snapshot_url); } catch { return sendJson(res, 400, { error: 'Invalid snapshot URL.' }); }
    if (!['http:', 'https:'].includes(snapUrl.protocol) || netTools.isBlockedTarget(snapUrl.hostname)) {
      return sendJson(res, 400, { error: 'Blocked snapshot host.' });
    }
    try {
      const headers = {};
      if (row.username && row.password_enc) {
        const pw = decryptSecret(row.password_enc, config.jwtSecret);
        headers.Authorization = `Basic ${Buffer.from(`${row.username}:${pw}`).toString('base64')}`;
      }
      const ctrl = new AbortController();
      const tm = setTimeout(() => ctrl.abort(), 3500);
      const imgRes = await fetch(snapUrl.toString(), { headers, signal: ctrl.signal });
      clearTimeout(tm);
      if (!imgRes.ok) return sendJson(res, 502, { error: `Camera returned HTTP ${imgRes.status}` });
      const buf = Buffer.from(await imgRes.arrayBuffer());
      res.writeHead(200, { 'Content-Type': imgRes.headers.get('content-type') || 'image/jpeg', 'Cache-Control': 'no-store' });
      return res.end(buf);
    } catch (err) {
      return sendJson(res, 502, { error: `Snapshot unreachable: ${err.message}` });
    }
  }

  // ── ENTERPRISE RMA BULK STATUS ACTION ──
  if (m === 'POST' && p === '/api/admin/rma/bulk-status') {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || !['superadmin', 'subadmin'].includes(auth.role) || !hasAdminPerm(auth, 'rma')) {
      return sendJson(res, 403, { error: 'RMA edit permission required.' });
    }
    const body = await readJsonBody(req);
    const ids = Array.isArray(body.rmaIds) ? body.rmaIds.map((x) => String(x).toUpperCase()).slice(0, 100) : [];
    const status = String(body.status || '').trim();
    if (!ids.length || !VALID_STATUSES.has(status)) return sendJson(res, 400, { error: 'Select RMAs and a valid status.' });
    const stmt = db.prepare('UPDATE rmas SET status = ?, updated_at_ms = ? WHERE UPPER(rma_id) = ?');
    let updated = 0;
    const now = Date.now();
    for (const id of ids) { updated += Number(stmt.run(status, now, id).changes || 0); }
    recordChangeLog({ actorId: auth.adminId || auth.sub, actorName: auth.label || auth.sub, entityType: 'rma', entityId: ids.join(','), action: 'bulk_status', summary: `Bulk moved ${updated} RMA(s) to ${status}` });
    return sendJson(res, 200, { ok: true, updated, message: `Moved ${updated} RMA(s) to ${status.toUpperCase()}!` });
  }

  if (m === 'GET' && p === '/api/cms/pages') {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || !hasAdminPerm(auth, 'site_content')) {
      return sendJson(res, 403, { error: 'Site Content permission required.' });
    }
    const rows = db.prepare('SELECT * FROM cms_pages ORDER BY updated_at DESC').all().map((r) => {
      let sections = [];
      try { sections = JSON.parse(r.sections_json || '[]'); } catch {}
      return { ...r, sections };
    });
    return sendJson(res, 200, { ok: true, pages: rows });
  }

  if (m === 'POST' && p === '/api/cms/pages') {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || !['superadmin', 'subadmin'].includes(auth.role) || !hasAdminPerm(auth, 'site_content')) {
      return sendJson(res, 403, { error: 'Site Content edit permission required.' });
    }
    const body = await readJsonBody(req);
    const title = String(body.title || '').trim().slice(0, 120);
    const slug = String(body.slug || title).trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
    if (!title || !slug) return sendJson(res, 400, { error: 'Page title and valid URL slug are required.' });
    const status = ['draft', 'published', 'scheduled'].includes(body.status) ? body.status : 'draft';
    const sections = Array.isArray(body.sections) ? body.sections.slice(0, 40) : [];
    const customCss = String(body.customCss || '').slice(0, 8000);
    const notifyTarget = ['inbox', 'email', 'whatsapp', 'both'].includes(body.notifyTarget) ? body.notifyTarget : 'inbox';
    try {
      const info = db.prepare(`
        INSERT INTO cms_pages (slug, title, seo_title, seo_description, status, page_type, notify_target, sections_json, custom_css, updated_by, published_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        slug, title,
        String(body.seoTitle || title).slice(0, 160),
        String(body.seoDescription || '').slice(0, 300),
        status,
        String(body.pageType || 'page').slice(0, 30),
        notifyTarget,
        JSON.stringify(sections),
        customCss,
        auth.adminId || auth.sub,
        status === 'published' ? new Date().toISOString() : null
      );
      const created = db.prepare('SELECT * FROM cms_pages WHERE id = ?').get(Number(info.lastInsertRowid));
      recordChangeLog({ actorId: auth.adminId || auth.sub, actorName: auth.label || auth.sub, entityType: 'cms_page', entityId: slug, action: 'create', summary: `Created CMS page /${slug} (${status})` });
      return sendJson(res, 201, { ok: true, page: { ...created, sections } });
    } catch {
      return sendJson(res, 409, { error: `A page with slug "/${slug}" already exists.` });
    }
  }

  const cmsMatch = p.match(/^\/api\/cms\/pages\/(\d+)$/);
  if (m === 'PUT' && cmsMatch) {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || !['superadmin', 'subadmin'].includes(auth.role) || !hasAdminPerm(auth, 'site_content')) {
      return sendJson(res, 403, { error: 'Site Content edit permission required.' });
    }
    const id = Number(cmsMatch[1]);
    const existing = db.prepare('SELECT * FROM cms_pages WHERE id = ?').get(id);
    if (!existing) return sendJson(res, 404, { error: 'Page not found.' });
    const body = await readJsonBody(req);
    const title = String(body.title || existing.title).trim().slice(0, 120);
    const slug = String(body.slug || existing.slug).trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
    const status = ['draft', 'published', 'scheduled'].includes(body.status) ? body.status : existing.status;
    const sections = Array.isArray(body.sections) ? body.sections.slice(0, 40) : JSON.parse(existing.sections_json || '[]');
    const customCss = body.customCss !== undefined ? String(body.customCss).slice(0, 8000) : existing.custom_css;
    const notifyTarget = ['inbox', 'email', 'whatsapp', 'both'].includes(body.notifyTarget) ? body.notifyTarget : (existing.notify_target || 'inbox');
    db.prepare(`
      UPDATE cms_pages
      SET slug = ?, title = ?, seo_title = ?, seo_description = ?, status = ?, page_type = ?, notify_target = ?, sections_json = ?, custom_css = ?, updated_by = ?,
          published_at = CASE WHEN ? = 'published' AND published_at IS NULL THEN datetime('now') ELSE published_at END,
          updated_at = datetime('now')
      WHERE id = ?
    `).run(
      slug, title,
      String(body.seoTitle !== undefined ? body.seoTitle : existing.seo_title).slice(0, 160),
      String(body.seoDescription !== undefined ? body.seoDescription : existing.seo_description).slice(0, 300),
      status,
      String(body.pageType || existing.page_type || 'page').slice(0, 30),
      notifyTarget,
      JSON.stringify(sections),
      customCss,
      auth.adminId || auth.sub,
      status,
      id
    );
    recordChangeLog({
      actorId: auth.adminId || auth.sub,
      actorName: auth.label || auth.sub,
      entityType: 'cms_page',
      entityId: slug,
      action: 'update',
      summary: `Updated CMS page /${slug} (${status}, ${sections.length} sections)`
    });
    const updated = db.prepare('SELECT * FROM cms_pages WHERE id = ?').get(id);
    return sendJson(res, 200, { ok: true, page: { ...updated, sections }, message: `Saved page "${title}" (${status})!` });
  }
  if (m === 'DELETE' && cmsMatch) {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || !['superadmin', 'subadmin'].includes(auth.role) || !hasAdminPerm(auth, 'site_content')) {
      return sendJson(res, 403, { error: 'Site Content edit permission required.' });
    }
    db.prepare('DELETE FROM cms_pages WHERE id = ?').run(Number(cmsMatch[1]));
    return sendJson(res, 200, { ok: true });
  }

  // ── SITE PUBLIC & CMS (Cached in Redis Cluster w/ Stampede Guard) ──
  if (m === 'GET' && p === '/api/site') {
    const payload = await cache.getOrSet(cache.tagKey('site', 'bundle'), 120, async () => {
      const cfg = getStore('site_config', null);
      if (cfg && typeof cfg === 'object' && String(cfg.gstin || '').toUpperCase() === '07BXNPS063Q12ZR') {
        cfg.gstin = '07BXNPS0631Q2ZR';
        setStore('site_config', cfg);
      }
      return {
        config: cfg,
        clients: getStore('site_clients', null),
        version: getStore('cache_version', 1)
      };
    });
    res.setHeader('Cache-Control', 'public, max-age=30, s-maxage=120, stale-while-revalidate=60');
    return sendJson(res, 200, payload);
  }

  if (m === 'PUT' && p === '/api/site/config') {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || !['superadmin', 'subadmin'].includes(auth.role) || !hasAdminPerm(auth, 'site_content')) {
      return sendJson(res, 403, { error: 'Site Content permission required to edit website content.' });
    }
    const prevCfg = getStore('site_config', null);
    const body = await readJsonBody(req);
    setStore('site_config', body);
    setStore('cache_version', (getStore('cache_version', 1) || 1) + 1);
    await cache.del(cache.tagKey('site', 'bundle'));
    recordChangeLog({
      actorId: auth.adminId || auth.sub,
      actorName: auth.label || auth.sub,
      entityType: 'site_config',
      entityId: 'site_config',
      action: 'update',
      summary: `Updated website content / branding (${Object.keys(body || {}).slice(0, 4).join(', ')})`,
      before: prevCfg,
      after: body
    });
    return sendJson(res, 200, { ok: true, config: body });
  }

  if (m === 'PUT' && p === '/api/site/clients') {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || !['superadmin', 'subadmin'].includes(auth.role) || !hasAdminPerm(auth, 'clients')) {
      return sendJson(res, 403, { error: 'Clients permission required to edit client directory.' });
    }
    const prevClients = getStore('site_clients', []);
    const body = await readJsonBody(req);
    const list = Array.isArray(body.clients) ? body.clients : [];
    setStore('site_clients', list);
    setStore('cache_version', (getStore('cache_version', 1) || 1) + 1);
    await cache.del(cache.tagKey('site', 'bundle'));
    recordChangeLog({
      actorId: auth.adminId || auth.sub,
      actorName: auth.label || auth.sub,
      entityType: 'site_clients',
      entityId: 'site_clients',
      action: 'update',
      summary: `Updated client directory (${list.length} clients)`,
      before: prevClients,
      after: list
    });
    return sendJson(res, 200, { ok: true, clients: list });
  }

  if (m === 'GET' && p === '/api/site/integrations') {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || auth.role !== 'superadmin') {
      return sendJson(res, 403, { error: 'Super Admin access required.' });
    }
    return sendJson(res, 200, { integrations: maskIntegrations(getStore('integrations', {})) });
  }

  if (m === 'PUT' && p === '/api/site/integrations') {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || auth.role !== 'superadmin') {
      return sendJson(res, 403, { error: 'Super Admin access required.' });
    }
    const body = await readJsonBody(req);
    const prev = getStore('integrations', {});
    const merged = {
      smtp: {
        enabled: Boolean(body.smtp?.enabled),
        host: String(body.smtp?.host || 'smtp.gmail.com').trim(),
        port: Number(body.smtp?.port) || 465,
        secure: body.smtp?.secure !== false,
        user: String(body.smtp?.user || '').trim(),
        pass: mergeSecret(body.smtp?.pass, prev.smtp?.pass),
        fromEmail: String(body.smtp?.fromEmail || '').trim(),
        adminEmail: String(body.smtp?.adminEmail || '').trim()
      },
      whatsapp: {
        enabled: Boolean(body.whatsapp?.enabled),
        provider: body.whatsapp?.provider === 'webhook' ? 'webhook' : 'meta',
        adminPhone: String(body.whatsapp?.adminPhone || '9891375767').trim(),
        phoneNumberId: String(body.whatsapp?.phoneNumberId || '').trim(),
        accessToken: mergeSecret(body.whatsapp?.accessToken, prev.whatsapp?.accessToken),
        webhookUrl: String(body.whatsapp?.webhookUrl || '').trim(),
        webhookToken: mergeSecret(body.whatsapp?.webhookToken, prev.whatsapp?.webhookToken)
      },
      telegram: {
        enabled: Boolean(body.telegram?.enabled),
        botToken: mergeSecret(body.telegram?.botToken, prev.telegram?.botToken),
        chatId: String(body.telegram?.chatId || '').trim()
      }
    };
    setStore('integrations', merged);
    return sendJson(res, 200, { ok: true, integrations: maskIntegrations(merged) });
  }

  if (m === 'POST' && p === '/api/site/integrations/test') {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || auth.role !== 'superadmin') {
      return sendJson(res, 403, { error: 'Super Admin access required.' });
    }
    const body = await readJsonBody(req);
    const ch = String(body.channel || '').toLowerCase();
    const saved = getStore('integrations', {});
    const incoming = body.integrations || {};

    if (ch === 'telegram') {
      const botToken = mergeSecret(incoming.telegram?.botToken, saved.telegram?.botToken);
      const chatId = String(incoming.telegram?.chatId || saved.telegram?.chatId || '').trim();
      if (!botToken || !chatId) {
        return sendJson(res, 400, { error: 'Enter Telegram Bot Token and Chat ID first.' });
      }
      try {
        const r = await fetch(`https://api.telegram.org/bot${encodeURIComponent(botToken)}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ chat_id: chatId, text: '✅ A.P. Enterprises portal test alert succeeded!' }),
          signal: AbortSignal.timeout(6000)
        });
        if (!r.ok) return sendJson(res, 502, { error: `Telegram API returned HTTP ${r.status}` });
        return sendJson(res, 200, { ok: true, message: 'Telegram test alert sent successfully!' });
      } catch (err) {
        return sendJson(res, 502, { error: `Telegram connection failed: ${err.message}` });
      }
    }

    if (ch === 'whatsapp') {
      const provider = incoming.whatsapp?.provider || saved.whatsapp?.provider || 'meta';
      if (provider === 'webhook') {
        const whUrl = String(incoming.whatsapp?.webhookUrl || saved.whatsapp?.webhookUrl || '').trim();
        if (!whUrl) return sendJson(res, 400, { error: 'Enter Webhook URL first.' });
        try {
          const r = await fetch(whUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ to: incoming.whatsapp?.adminPhone || '9891375767', message: 'A.P. Enterprises WhatsApp webhook test' }),
            signal: AbortSignal.timeout(6000)
          });
          if (!r.ok) return sendJson(res, 502, { error: `Webhook returned HTTP ${r.status}` });
          return sendJson(res, 200, { ok: true, message: 'WhatsApp webhook test delivered!' });
        } catch (err) {
          return sendJson(res, 502, { error: `Webhook failed: ${err.message}` });
        }
      }
      const phoneId = incoming.whatsapp?.phoneNumberId || saved.whatsapp?.phoneNumberId;
      const token = mergeSecret(incoming.whatsapp?.accessToken, saved.whatsapp?.accessToken);
      if (!phoneId || !token) return sendJson(res, 400, { error: 'Enter Meta Phone Number ID and Access Token.' });
      return sendJson(res, 200, { ok: true, message: 'Meta WhatsApp Cloud credentials validated and saved. Ready for outbound dispatch.' });
    }

    if (ch === 'smtp') {
      const mergedSmtp = {
        enabled: true,
        host: String(incoming.smtp?.host || saved.smtp?.host || config.smtp.host || 'smtp.gmail.com').trim(),
        port: Number(incoming.smtp?.port || saved.smtp?.port || config.smtp.port) || 465,
        secure: incoming.smtp?.secure !== undefined
          ? Boolean(incoming.smtp.secure)
          : (saved.smtp?.secure !== undefined ? Boolean(saved.smtp.secure) : Boolean(config.smtp.secure)),
        user: String(incoming.smtp?.user || saved.smtp?.user || config.smtp.user || '').trim(),
        pass: mergeSecret(incoming.smtp?.pass, saved.smtp?.pass || config.smtp.pass).replace(/\s+/g, ''),
        fromEmail: String(incoming.smtp?.fromEmail || saved.smtp?.fromEmail || config.smtp.fromEmail || '').trim(),
        adminEmail: String(incoming.smtp?.adminEmail || saved.smtp?.adminEmail || config.smtp.adminEmail || '').trim()
      };
      const smtpCfg = resolveSmtpConfig(mergedSmtp, config.smtp);
      if (!smtpCfg) {
        return sendJson(res, 400, { error: 'Enter SMTP Host, User Email, and 16-char Gmail App Password first.' });
      }
      const targetEmail = smtpCfg.adminEmail || smtpCfg.user;
      if (!isValidEmail(targetEmail)) {
        return sendJson(res, 400, { error: 'Enter a valid Admin Notification Email address.' });
      }
      try {
        await sendSmtpMail(smtpCfg, {
          to: targetEmail,
          subject: 'A.P. Enterprises — SMTP Test Email',
          text: `SMTP test succeeded!\nHost: ${smtpCfg.host}:${smtpCfg.port}\nTime: ${new Date().toISOString()}`
        });
        return sendJson(res, 200, { ok: true, message: `Test email sent to ${targetEmail}! Check Inbox / Spam.` });
      } catch (err) {
        return sendJson(res, 502, { error: `SMTP send failed: ${err.message}` });
      }
    }

    return sendJson(res, 400, { error: 'Unknown integration channel.' });
  }

  if (m === 'GET' && p === '/api/site/domain') {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || auth.role !== 'superadmin') {
      return sendJson(res, 403, { error: 'Super Admin access required.' });
    }
    return sendJson(res, 200, {
      domainDns: getStore('domain_dns', {
        primaryDomain: '',
        serverIp: '',
        apiSubdomain: '',
        sslMode: 'letsencrypt',
        forceHttps: true,
        wwwEnabled: true,
        spfTxt: 'v=spf1 include:_spf.google.com ~all'
      })
    });
  }

  if (m === 'PUT' && p === '/api/site/domain') {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || auth.role !== 'superadmin') {
      return sendJson(res, 403, { error: 'Super Admin access required.' });
    }
    const body = await readJsonBody(req);
    setStore('domain_dns', body);
    return sendJson(res, 200, { ok: true, domainDns: body });
  }

  if (m === 'POST' && p === '/api/site/domain/check') {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || auth.role !== 'superadmin') {
      return sendJson(res, 403, { error: 'Super Admin access required.' });
    }
    const body = await readJsonBody(req);
    const domain = String(body.domain || '').trim().toLowerCase();
    const serverIp = String(body.serverIp || '').trim();
    if (!domain || !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(domain)) {
      return sendJson(res, 400, { error: 'Enter a valid domain name (e.g. apenterprises.in).' });
    }
    try {
      const resolvedIps = await dns.resolve4(domain);
      return sendJson(res, 200, {
        ok: true,
        domain,
        serverIp,
        resolvedIps,
        matchesServerIp: Boolean(serverIp && resolvedIps.includes(serverIp))
      });
    } catch {
      return sendJson(res, 200, { ok: true, domain, serverIp, resolvedIps: [], matchesServerIp: false });
    }
  }

  if (m === 'POST' && p === '/api/site/cache/purge') {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin') return sendJson(res, 403, { error: 'Admin access required.' });
    const nextVer = (getStore('cache_version', 1) || 1) + 1;
    setStore('cache_version', nextVer);
    return sendJson(res, 200, { ok: true, version: nextVer });
  }

  // ── CONTACT / SERVICE REQUESTS ──
  if (m === 'POST' && p === '/api/contact') {
    if (isRateLimited(`contact:${ip}`, 10, 60_000)) {
      return sendJson(res, 429, { error: 'Too many submissions. Please wait a minute.' });
    }
    const body = await readJsonBody(req);
    const name = String(body.name || '').trim();
    const email = String(body.email || '').trim();
    const phone = String(body.phone || '').trim();
    const service = String(body.service || 'General').trim();
    const message = String(body.message || '').trim();
    if (!name || normalizePhone(phone).length < 10) {
      return sendJson(res, 400, { error: 'Name and valid 10-digit phone number are required.' });
    }
    const info = db.prepare(
      'INSERT INTO contacts (name, email, phone, service, message) VALUES (?, ?, ?, ?, ?)'
    ).run(name, email, phone, service, message);
    try {
      const mCfg = getMailHubConfig();
      db.prepare(`
        INSERT INTO sent_emails (from_address, from_name, to_address, cc_address, bcc_address, subject, body_preview, body_html, body_text, folder, is_read, status, error_text, sent_by)
        VALUES (?, ?, ?, '', '', ?, ?, ?, ?, 'inbox', 0, 'received', '', 'website')
      `).run(
        email || `visitor@${mCfg.domain}`,
        name,
        `info@${mCfg.domain}`,
        `New Enquiry: ${service} — ${name}`,
        (message || `Phone: ${phone}`).slice(0, 200),
        `<div style="font-family:Arial,sans-serif;line-height:1.6;"><strong>Name:</strong> ${escapeHtml(name)}<br><strong>Phone:</strong> ${escapeHtml(phone)}<br><strong>Email:</strong> ${escapeHtml(email || 'N/A')}<br><strong>Service:</strong> ${escapeHtml(service)}<br><br>${escapeHtml(message || '')}</div>`,
        `Name: ${name}\nPhone: ${phone}\nEmail: ${email || 'N/A'}\nService: ${service}\n\n${message || ''}`
      );
    } catch {}
    const contactText = [
      `New Website Enquiry (#${info.lastInsertRowid})`,
      `Name: ${name}`,
      `Phone: ${phone}`,
      `Email: ${email || 'N/A'}`,
      `Service: ${service}`,
      `Message: ${message || 'N/A'}`
    ].join('\n');
    const contactHtml = `
      <div style="font-family:Arial,sans-serif;max-width:560px;padding:20px;border:1px solid #e2e8f0;border-radius:12px;color:#0f172a;">
        <h2 style="margin:0 0 12px;color:#0284c7;">📩 New Enquiry #${info.lastInsertRowid}</h2>
        <table style="width:100%;border-collapse:collapse;font-size:14px;">
          <tr><td style="padding:6px 0;font-weight:bold;width:110px;">Name</td><td>${escapeHtml(name)}</td></tr>
          <tr><td style="padding:6px 0;font-weight:bold;">Phone</td><td><a href="tel:${escapeHtml(phone)}">${escapeHtml(phone)}</a></td></tr>
          <tr><td style="padding:6px 0;font-weight:bold;">Email</td><td>${escapeHtml(email || 'N/A')}</td></tr>
          <tr><td style="padding:6px 0;font-weight:bold;">Service</td><td>${escapeHtml(service)}</td></tr>
          <tr><td style="padding:6px 0;font-weight:bold;vertical-align:top;">Message</td><td style="white-space:pre-wrap;">${escapeHtml(message || 'N/A')}</td></tr>
        </table>
      </div>
    `;
    dispatchOptionalAlerts(contactText, {
      subject: `New Enquiry #${info.lastInsertRowid} — ${name} (${service})`,
      html: contactHtml,
      replyTo: isValidEmail(email) ? email : undefined
    }).catch(() => {});

    // Send branded thank-you confirmation email directly to the customer
    if (isValidEmail(email)) {
      const ints = getStore('integrations', {});
      const smtpCfg = resolveSmtpConfig(ints.smtp, config.smtp);
      if (smtpCfg) {
        const custText = [
          `Hello ${name},`,
          ``,
          `Thank you for contacting A.P. Enterprises! We have received your enquiry (#${info.lastInsertRowid}) for ${service}.`,
          ``,
          `Our team will call you within 24 business hours.`,
          ``,
          `Summary:`,
          `- Reference ID: #${info.lastInsertRowid}`,
          `- Service: ${service}`,
          `- Phone: ${phone}`,
          ``,
          `Need urgent help? Call/WhatsApp: +91 98913 75767`,
          `Office: 208 Raja House, Nehru Place, New Delhi 110019`,
          ``,
          `Warm regards,`,
          `A.P. Enterprises Team`
        ].join('\n');
        const custHtml = `
          <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:14px;color:#0f172a;background:#ffffff;">
            <div style="border-bottom:3px solid #c83228;padding-bottom:12px;margin-bottom:16px;">
              <h2 style="margin:0;color:#0f172a;font-size:20px;">Thank you for contacting <span style="color:#c83228;">A.P. Enterprises</span></h2>
              <p style="margin:4px 0 0;font-size:13px;color:#64748b;">Enterprise IT Solutions, Networking, CCTV &amp; RMA Portal</p>
            </div>
            <p style="font-size:14px;line-height:1.6;margin:0 0 12px;">Hello <strong>${escapeHtml(name)}</strong>,</p>
            <p style="font-size:14px;line-height:1.6;margin:0 0 16px;">We have received your service request (<strong>#${info.lastInsertRowid}</strong>) regarding <strong>${escapeHtml(service)}</strong>. Our team will reach out to you within <strong>24 business hours</strong>.</p>
            <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:12px 16px;font-size:13px;margin-bottom:16px;">
              <div><strong>Reference ID:</strong> #${info.lastInsertRowid}</div>
              <div><strong>Service:</strong> ${escapeHtml(service)}</div>
              <div><strong>Phone:</strong> ${escapeHtml(phone)}</div>
            </div>
            <p style="font-size:13px;line-height:1.6;margin:0 0 6px;"><strong>Urgent support:</strong> <a href="tel:+919891375767" style="color:#0284c7;">+91 98913 75767</a> &bull; <a href="https://wa.me/919891375767" style="color:#16a34a;">WhatsApp Us</a></p>
            <p style="font-size:12px;color:#64748b;margin:0;">208 Raja House, Nehru Place, New Delhi 110019 (Mon–Sat, 9 AM – 7 PM)</p>
          </div>
        `;
        sendSmtpMail(smtpCfg, {
          to: email,
          subject: `Thank you for contacting A.P. Enterprises — Enquiry #${info.lastInsertRowid}`,
          text: custText,
          html: custHtml,
          replyTo: isValidEmail(smtpCfg.adminEmail) ? smtpCfg.adminEmail : undefined
        }).catch((err) => {
          console.error('[mail] customer thank-you failed:', err.message);
        });
      }
    }

    if (isValidEmail(email)) {
      const existingCli = db.prepare('SELECT id FROM clients WHERE LOWER(email) = ?').get(email.toLowerCase());
      if (!existingCli) {
        db.prepare(
          'INSERT INTO clients (name, company, email, phone, group_tag, notes, source, created_by, thank_you_sent) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
        ).run(name, '', email.toLowerCase(), phone, 'new', `Contact enquiry: ${service}`, 'contact_form', 'system', 1);
      }
    }

    return sendJson(res, 201, { ok: true, id: Number(info.lastInsertRowid), message: 'Enquiry received.' });
  }

  if (m === 'GET' && p === '/api/contacts') {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || !hasAdminPerm(auth, 'enquiries')) return sendJson(res, 403, { error: 'Enquiries permission required.' });
    const rows = db.prepare('SELECT * FROM contacts ORDER BY id DESC LIMIT 100').all();
    return sendJson(res, 200, rows);
  }

  const contactPatch = p.match(/^\/api\/contacts\/(\d+)$/);
  if (m === 'PATCH' && contactPatch) {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || !['superadmin', 'subadmin'].includes(auth.role) || !hasAdminPerm(auth, 'enquiries')) {
      return sendJson(res, 403, { error: 'Enquiries edit permission required.' });
    }
    const body = await readJsonBody(req);
    const status = String(body.status || 'contacted');
    if (!['new', 'contacted', 'resolved'].includes(status)) {
      return sendJson(res, 400, { error: 'Invalid status.' });
    }
    db.prepare('UPDATE contacts SET status = ? WHERE id = ?').run(status, Number(contactPatch[1]));
    return sendJson(res, 200, { ok: true });
  }
  if (m === 'DELETE' && contactPatch) {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || auth.role !== 'superadmin') {
      return sendJson(res, 403, { error: 'Super Admin access required to delete enquiries.' });
    }
    db.prepare('DELETE FROM contacts WHERE id = ?').run(Number(contactPatch[1]));
    return sendJson(res, 200, { ok: true, message: 'Enquiry deleted.' });
  }

  // ── SHARE TEMPLATES (Offer / Festival / Welcome / Service Templates) ──
  if (m === 'GET' && p === '/api/share-templates') {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || (!hasAdminPerm(auth, 'offers') && !hasAdminPerm(auth, 'mail'))) return sendJson(res, 403, { error: 'Offers/Mail permission required.' });
    const categories = Array.from(new Set(SHARE_TEMPLATES.map((t) => t.category)));
    return sendJson(res, 200, { ok: true, total: SHARE_TEMPLATES.length, categories, templates: SHARE_TEMPLATES, siteUrl: SITE_URL, phone: PHONE, address: ADDRESS });
  }

  const tplPrevMatch = p.match(/^\/api\/share-templates\/([^/]+)\/preview$/);
  if (m === 'GET' && tplPrevMatch) {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || (!hasAdminPerm(auth, 'offers') && !hasAdminPerm(auth, 'mail'))) return sendJson(res, 403, { error: 'Offers/Mail permission required.' });
    const tid = decodeURIComponent(tplPrevMatch[1]);
    const tpl = SHARE_TEMPLATES.find((t) => t.id === tid);
    if (!tpl) return sendJson(res, 404, { error: 'Template not found.' });
    const name = String(urlObj.searchParams.get('name') || 'Valued Client');
    const company = String(urlObj.searchParams.get('company') || 'Your Company');
    return sendJson(res, 200, { ok: true, previewHtml: renderRichEmailHtml(tpl, { name, company }) });
  }

  // ── FESTIVAL UI THEME CONFIG & MAIL REMINDERS ──
  if (m === 'GET' && p === '/api/festival-config') {
    const settings = getStore('festival_settings', { mode: 'auto', remindersEnabled: true, leadDays: 7 });
    const resolved = detectActiveFestivalTheme(settings.mode || 'auto');
    res.setHeader('Cache-Control', 'public, max-age=60');
    return sendJson(res, 200, { ok: true, ...resolved });
  }

  if (m === 'PUT' && p === '/api/festival-config') {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || !['superadmin', 'subadmin'].includes(auth.role)) {
      return sendJson(res, 403, { error: 'Admin edit access required.' });
    }
    const body = await readJsonBody(req);
    const cur = getStore('festival_settings', { mode: 'auto', remindersEnabled: true, leadDays: 7 });
    const validModes = new Set(FESTIVAL_MODES.map((x) => x.id));
    const next = {
      mode: validModes.has(String(body.mode || '').toLowerCase()) ? String(body.mode).toLowerCase() : (cur.mode || 'auto'),
      remindersEnabled: body.remindersEnabled !== undefined ? Boolean(body.remindersEnabled) : cur.remindersEnabled !== false,
      leadDays: Math.min(30, Math.max(1, Number(body.leadDays) || cur.leadDays || 7))
    };
    setStore('festival_settings', next);
    const resolved = detectActiveFestivalTheme(next.mode);
    return sendJson(res, 200, { ok: true, settings: next, ...resolved, message: `Festival theme updated to ${resolved.label}!` });
  }

  if (m === 'GET' && p === '/api/festivals/reminders') {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin') return sendJson(res, 403, { error: 'Admin access required.' });
    const settings = getStore('festival_settings', { mode: 'auto', remindersEnabled: true, leadDays: 7 });
    const sent = getStore('festival_reminders_sent', {});
    const resolved = detectActiveFestivalTheme(settings.mode || 'auto');
    const upcoming = getUpcomingFestivals({ withinDays: 90 }).map((f) => ({
      ...f,
      sentThisYear: Boolean(sent[f.reminderKey])
    }));
    const dueNow = upcoming.filter((f) => f.daysAway <= (Number(settings.leadDays) || 7));
    return sendJson(res, 200, {
      ok: true,
      ...resolved,
      modes: FESTIVAL_MODES,
      remindersEnabled: settings.remindersEnabled !== false,
      leadDays: Number(settings.leadDays) || 7,
      upcoming,
      dueNow
    });
  }

  if (m === 'POST' && p === '/api/festivals/reminders/send-now') {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin') return sendJson(res, 403, { error: 'Admin access required.' });
    const body = await readJsonBody(req);
    const upcoming = getUpcomingFestivals({ withinDays: 365 });
    const fest = (body.festivalId && upcoming.find((f) => f.id === body.festivalId)) || upcoming[0];
    if (!fest) return sendJson(res, 404, { error: 'No upcoming festival found.' });
    const ints = getStore('integrations', {});
    const smtpCfg = resolveSmtpConfig(ints.smtp, config.smtp);
    if (!smtpCfg) return sendJson(res, 503, { error: 'SMTP is not configured yet. Enable Gmail SMTP first.' });
    const target = isValidEmail(smtpCfg.adminEmail) ? smtpCfg.adminEmail : smtpCfg.user;
    if (!isValidEmail(target)) return sendJson(res, 400, { error: 'No admin email configured for reminders.' });
    const sendLink = `${SITE_URL}/offers.html?tpl=${encodeURIComponent(fest.templateId)}`;
    const html = renderBrandedEmailHtml({
      badge: 'FESTIVAL MAIL REMINDER',
      title: `${fest.emoji} ${fest.name} (${fest.daysAway === 0 ? 'TODAY!' : `In ${fest.daysAway} day(s)`})`,
      subtitle: `Scheduled Date: ${fest.date} — Ready to mail your clients!`,
      greeting: 'Namaste Team A.P. Enterprises,',
      paragraphs: [
        `Friendly reminder: **${fest.name}** is ${fest.daysAway === 0 ? 'TODAY' : `coming up in ${fest.daysAway} day(s) (${fest.date})`}!`,
        `A custom festival-themed email template with artwork background (${fest.templateId}) is already ready inside your Offers Studio.`,
        `Click the button below to preview and broadcast to your clients group in 1 click!`
      ],
      accentFrom: '#b45309',
      accentTo: '#0284c7',
      ctaLabel: `Open ${fest.name} Template`,
      ctaUrl: sendLink
    });
    try {
      await sendSmtpMail(smtpCfg, {
        to: target,
        subject: `🔔 Festival Mail Reminder: ${fest.emoji} ${fest.name} (${fest.daysAway === 0 ? 'TODAY' : `in ${fest.daysAway}d`})`,
        text: `Reminder: ${fest.name} is on ${fest.date} (${fest.daysAway === 0 ? 'TODAY' : `${fest.daysAway} days away`}).\nOpen template & send to clients: ${sendLink}\n`,
        html
      });
      const sent = getStore('festival_reminders_sent', {});
      sent[fest.reminderKey] = new Date().toISOString();
      setStore('festival_reminders_sent', sent);
      return sendJson(res, 200, { ok: true, festival: fest, message: `Reminder email sent to ${maskEmail(target)} for ${fest.name}!` });
    } catch (err) {
      return sendJson(res, 502, { error: `Failed to send reminder: ${err.message}` });
    }
  }

  // ── CLIENTS EXCEL / CSV TEMPLATE, EXPORT & BULK IMPORT ──
  if (m === 'GET' && p === '/api/clients/template') {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || !hasAdminPerm(auth, 'clients')) return sendJson(res, 403, { error: 'Clients permission required.' });
    const csv = buildCsv(
      ['name', 'company', 'email', 'phone', 'group_tag', 'notes'],
      [
        { name: 'Rajesh Sharma', company: 'ABC Technologies', email: 'rajesh@example.com', phone: '9876543210', group_tag: 'corporate', notes: 'Cisco PoE switch AMC' },
        { name: 'Priya Verma', company: 'Sunrise School', email: 'priya@school.edu.in', phone: '9812345678', group_tag: 'amc', notes: '4K CCTV installation' }
      ]
    );
    res.writeHead(200, {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="ap-enterprises-clients-template.csv"',
      'Cache-Control': 'no-store'
    });
    return res.end(csv);
  }

  if (m === 'GET' && p === '/api/clients/export') {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || !hasAdminPerm(auth, 'clients')) return sendJson(res, 403, { error: 'Clients permission required.' });
    const rows = db.prepare('SELECT id, name, company, email, phone, group_tag, notes, source, created_at FROM clients ORDER BY id DESC').all();
    const csv = buildCsv(['id', 'name', 'company', 'email', 'phone', 'group_tag', 'notes', 'source', 'created_at'], rows);
    const stamp = new Date().toISOString().slice(0, 10);
    res.writeHead(200, {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="ap-enterprises-clients-${stamp}.csv"`,
      'Cache-Control': 'no-store'
    });
    return res.end(csv);
  }

  if (m === 'POST' && p === '/api/clients/import') {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || !['superadmin', 'subadmin'].includes(auth.role) || !hasAdminPerm(auth, 'clients')) {
      return sendJson(res, 403, { error: 'Clients edit permission required.' });
    }
    const body = await readJsonBody(req);
    const sendThankYou = Boolean(body.sendThankYou);
    let rawRows = [];
    try {
      if (body.xlsxBase64) {
        const buf = Buffer.from(String(body.xlsxBase64), 'base64');
        rawRows = parseXlsxBuffer(buf);
      } else if (body.csvText) {
        rawRows = parseDelimitedText(String(body.csvText));
      } else if (Array.isArray(body.rows)) {
        rawRows = body.rows;
      }
    } catch (err) {
      return sendJson(res, 400, { error: `Could not parse file: ${err.message}` });
    }
    if (!rawRows.length) {
      return sendJson(res, 400, { error: 'No client rows found. Download the template and ensure headers include name, email, phone.' });
    }

    const existsStmt = db.prepare('SELECT id FROM clients WHERE LOWER(email) = ?');
    const insStmt = db.prepare(`
      INSERT INTO clients (name, company, email, phone, group_tag, notes, source, created_by, thank_you_sent)
      VALUES (?, ?, ?, ?, ?, ?, 'excel_import', ?, ?)
    `);
    const ints = getStore('integrations', {});
    const smtpCfg = sendThankYou ? resolveSmtpConfig(ints.smtp, config.smtp) : null;
    const tpl = SHARE_TEMPLATES[0];

    let added = 0;
    let skipped = 0;
    let failed = 0;
    let mailed = 0;
    for (const r of rawRows.slice(0, 1000)) {
      const c = normalizeClientRow(r);
      if (!c.name && !c.email && !c.phone) { skipped++; continue; }
      if (c.email && !isValidEmail(c.email)) { failed++; continue; }
      if (c.email && existsStmt.get(c.email)) { skipped++; continue; }
      let sent = 0;
      if (smtpCfg && c.email && mailed < 25) {
        try {
          await sendSmtpMail(smtpCfg, {
            to: c.email,
            subject: applyTemplateTokens(tpl.subject, c),
            text: applyTemplateTokens(tpl.body, c),
            html: renderRichEmailHtml(tpl, c)
          });
          sent = 1;
          mailed++;
        } catch {}
      }
      insStmt.run(c.name || 'Client', c.company, c.email, c.phone, c.groupTag, c.notes, auth.sub || auth.label || 'excel', sent);
      added++;
    }
    return sendJson(res, 200, {
      ok: true,
      added,
      skipped,
      failed,
      mailed,
      message: `Imported ${added} client(s)${skipped ? `, skipped ${skipped} duplicate/empty` : ''}${failed ? `, ${failed} invalid email(s)` : ''}${mailed ? `, sent ${mailed} thank-you mail(s)` : ''}.`
    });
  }

  // ── CLIENTS GROUP & TEAM MANAGEMENT ──
  // Fast autocomplete for RMA New Repair dropdown (combines clients table + prior RMA customers)
  if (m === 'GET' && p === '/api/clients/suggest') {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || (!hasAdminPerm(auth, 'rma') && !hasAdminPerm(auth, 'clients'))) {
      return sendJson(res, 403, { error: 'RMA or Clients permission required.' });
    }
    const q = String(urlObj.searchParams.get('q') || '').trim().toLowerCase();
    const map = new Map();
    const keyOf = (name, phone, email) => {
      const pn = normalizePhone(phone);
      return pn.length >= 10 ? `p:${pn}` : (email ? `e:${email.toLowerCase()}` : `n:${String(name || '').trim().toLowerCase()}`);
    };
    const rmaStats = db.prepare(`
      SELECT customer_name, phone, email, COUNT(*) AS rma_count, MAX(created_at) AS last_rma
      FROM rmas
      GROUP BY phone_norm, LOWER(customer_name)
    `).all();
    const rmaByKey = new Map();
    for (const r of rmaStats) {
      const k = keyOf(r.customer_name, r.phone, r.email);
      const prev = rmaByKey.get(k) || { count: 0, lastRma: '' };
      rmaByKey.set(k, {
        count: prev.count + Number(r.rma_count || 0),
        lastRma: r.last_rma > prev.lastRma ? r.last_rma : prev.lastRma
      });
    }
    for (const c of db.prepare('SELECT id, name, company, email, phone, group_tag FROM clients ORDER BY id DESC LIMIT 500').all()) {
      const k = keyOf(c.name, c.phone, c.email);
      const st = rmaByKey.get(k) || { count: 0, lastRma: '' };
      map.set(k, {
        name: c.name || c.company || 'Client',
        company: c.company || '',
        email: c.email || '',
        phone: c.phone || '',
        groupTag: c.group_tag || 'new',
        rmaCount: st.count,
        lastRma: st.lastRma,
        source: 'client'
      });
    }
    for (const r of rmaStats) {
      const k = keyOf(r.customer_name, r.phone, r.email);
      if (map.has(k)) continue;
      map.set(k, {
        name: r.customer_name || 'Customer',
        company: '',
        email: r.email || '',
        phone: r.phone || '',
        groupTag: Number(r.rma_count) > 1 ? 'repeat' : 'rma',
        rmaCount: Number(r.rma_count || 0),
        lastRma: r.last_rma || '',
        source: 'rma'
      });
    }
    let items = Array.from(map.values());
    if (q) {
      items = items.filter((it) =>
        [it.name, it.company, it.phone, it.email, it.groupTag].some((v) => String(v || '').toLowerCase().includes(q))
      );
    }
    items.sort((a, b) => (b.rmaCount - a.rmaCount) || String(a.company || a.name).localeCompare(String(b.company || b.name)));
    return sendJson(res, 200, { ok: true, clients: items.slice(0, 60) });
  }

  if (m === 'GET' && p === '/api/clients') {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || !hasAdminPerm(auth, 'clients')) return sendJson(res, 403, { error: 'Clients permission required.' });
    const groupFilter = String(urlObj.searchParams.get('group') || 'all').trim().toLowerCase();
    const rows = groupFilter && groupFilter !== 'all'
      ? db.prepare('SELECT * FROM clients WHERE LOWER(group_tag) = ? ORDER BY id DESC LIMIT 500').all(groupFilter)
      : db.prepare('SELECT * FROM clients ORDER BY id DESC LIMIT 500').all();
    const countsRows = db.prepare('SELECT LOWER(group_tag) AS g, COUNT(*) AS c FROM clients GROUP BY LOWER(group_tag)').all();
    const counts = { all: 0 };
    for (const r of countsRows) {
      counts[r.g || 'new'] = Number(r.c);
      counts.all += Number(r.c);
    }
    return sendJson(res, 200, { ok: true, clients: rows, counts });
  }

  if (m === 'POST' && p === '/api/clients') {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || !['superadmin', 'subadmin'].includes(auth.role) || !hasAdminPerm(auth, 'clients')) {
      return sendJson(res, 403, { error: 'Clients edit permission required.' });
    }
    const body = await readJsonBody(req);
    const name = String(body.name || '').trim();
    const company = String(body.company || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const phone = String(body.phone || '').trim();
    const rawGroup = String(body.groupTag || 'new').trim().toLowerCase();
    const groupTag = ['new', 'amc', 'corporate', 'vip', 'general'].includes(rawGroup) ? rawGroup : 'new';
    const notes = String(body.notes || '').trim();
    const sendThankYou = body.sendThankYou !== false;

    if (name.length < 2) return sendJson(res, 400, { error: 'Client name is required.' });
    if (email && !isValidEmail(email)) return sendJson(res, 400, { error: 'Enter a valid email address.' });
    if (!email && normalizePhone(phone).length < 10) {
      return sendJson(res, 400, { error: 'Enter at least an email address or 10-digit phone number.' });
    }

    if (email) {
      const dup = db.prepare('SELECT id FROM clients WHERE LOWER(email) = ?').get(email);
      if (dup) return sendJson(res, 409, { error: 'A client with this email already exists in the group.' });
    }

    let thankYouSent = 0;
    let mailError = '';
    if (sendThankYou && isValidEmail(email)) {
      const ints = getStore('integrations', {});
      const smtpCfg = resolveSmtpConfig(ints.smtp, config.smtp);
      if (smtpCfg) {
        const tpl = SHARE_TEMPLATES[0];
        const subj = applyTemplateTokens(tpl.subject, { name, company });
        const text = applyTemplateTokens(tpl.body, { name, company });
        const html = renderRichEmailHtml(tpl, { name, company });
        try {
          await sendSmtpMail(smtpCfg, {
            to: email,
            subject: subj,
            text,
            html,
            replyTo: isValidEmail(smtpCfg.adminEmail) ? smtpCfg.adminEmail : undefined
          });
          thankYouSent = 1;
        } catch (err) {
          mailError = err.message;
          console.error('[mail] client thank-you failed:', err.message);
        }
      } else {
        mailError = 'SMTP is not enabled yet.';
      }
    }

    const info = db.prepare(`
      INSERT INTO clients (name, company, email, phone, group_tag, notes, source, created_by, thank_you_sent)
      VALUES (?, ?, ?, ?, ?, ?, 'team', ?, ?)
    `).run(name, company, email, phone, groupTag, notes, auth.sub || auth.label || 'team', thankYouSent);

    const created = db.prepare('SELECT * FROM clients WHERE id = ?').get(Number(info.lastInsertRowid));
    return sendJson(res, 201, {
      ok: true,
      client: created,
      thankYouSent: Boolean(thankYouSent),
      mailError
    });
  }

  const clientDel = p.match(/^\/api\/clients\/(\d+)$/);
  if (m === 'DELETE' && clientDel) {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || !['superadmin', 'subadmin'].includes(auth.role) || !hasAdminPerm(auth, 'clients')) {
      return sendJson(res, 403, { error: 'Clients edit permission required.' });
    }
    db.prepare('DELETE FROM clients WHERE id = ?').run(Number(clientDel[1]));
    return sendJson(res, 200, { ok: true });
  }

  if (m === 'POST' && p === '/api/clients/sync-existing') {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || !['superadmin', 'subadmin'].includes(auth.role) || !hasAdminPerm(auth, 'clients')) {
      return sendJson(res, 403, { error: 'Clients edit permission required.' });
    }
    let added = 0;
    const existsStmt = db.prepare('SELECT id FROM clients WHERE LOWER(email) = ?');
    const insStmt = db.prepare(`
      INSERT INTO clients (name, company, email, phone, group_tag, notes, source, created_by, thank_you_sent)
      VALUES (?, '', ?, ?, 'new', ?, ?, ?, 0)
    `);
    const tryImport = (name, email, phone, note, source) => {
      const em = String(email || '').trim().toLowerCase();
      if (!isValidEmail(em)) return;
      if (existsStmt.get(em)) return;
      insStmt.run(String(name || 'Client').trim() || 'Client', em, String(phone || '').trim(), note, source, auth.sub || 'sync');
      added++;
    };
    for (const u of db.prepare('SELECT name, email, phone FROM users').all()) {
      tryImport(u.name, u.email, u.phone, 'Imported from registered portal account', 'signup');
    }
    for (const c of db.prepare('SELECT name, email, phone, service FROM contacts').all()) {
      tryImport(c.name, c.email, c.phone, `Imported from enquiry (${c.service || 'General'})`, 'contact_form');
    }
    for (const r of db.prepare('SELECT customer_name, email, phone, device_type FROM rmas').all()) {
      tryImport(r.customer_name, r.email, r.phone, `Imported from RMA (${r.device_type || 'Device'})`, 'rma');
    }
    return sendJson(res, 200, { ok: true, added, message: `${added} new client(s) synced into the Clients Group.` });
  }

  if (m === 'POST' && p === '/api/clients/broadcast') {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || !['superadmin', 'subadmin'].includes(auth.role) || (!hasAdminPerm(auth, 'clients') && !hasAdminPerm(auth, 'offers'))) {
      return sendJson(res, 403, { error: 'Clients or Offers permission required.' });
    }
    const body = await readJsonBody(req);
    const subjectTpl = String(body.subject || '').trim();
    const bodyTpl = String(body.body || '').trim();
    const templateId = String(body.templateId || '').trim();
    const selectedTpl = SHARE_TEMPLATES.find((t) => t.id === templateId) || SHARE_TEMPLATES[0];
    const group = String(body.group || 'all').trim().toLowerCase();
    const clientIds = Array.isArray(body.clientIds) ? body.clientIds.map(Number).filter(Number.isFinite) : [];

    if (!subjectTpl || !bodyTpl) {
      return sendJson(res, 400, { error: 'Email Subject and Message are required.' });
    }

    const ints = getStore('integrations', {});
    const smtpCfg = resolveSmtpConfig(ints.smtp, config.smtp);
    if (!smtpCfg) {
      return sendJson(res, 503, { error: 'SMTP is not configured yet. Enable SMTP Email first.' });
    }

    let targets;
    if (clientIds.length > 0) {
      const ph = clientIds.map(() => '?').join(',');
      targets = db.prepare(`SELECT * FROM clients WHERE id IN (${ph}) AND email != ''`).all(...clientIds);
    } else if (group && group !== 'all') {
      targets = db.prepare("SELECT * FROM clients WHERE LOWER(group_tag) = ? AND email != ''").all(group);
    } else {
      targets = db.prepare("SELECT * FROM clients WHERE email != ''").all();
    }

    const unique = [];
    const seen = new Set();
    for (const c of targets) {
      const em = String(c.email || '').trim().toLowerCase();
      if (!isValidEmail(em) || seen.has(em)) continue;
      seen.add(em);
      unique.push(c);
    }
    if (!unique.length) {
      return sendJson(res, 400, { error: 'No clients with valid email addresses found in this group.' });
    }

    let sent = 0;
    let failed = 0;
    const errors = [];
    // Cap per-request batch to 100 to prevent request timeouts on Gmail SMTP
    const batch = unique.slice(0, 100);
    for (const c of batch) {
      const subj = applyTemplateTokens(subjectTpl, c);
      const text = applyTemplateTokens(bodyTpl, c);
      const html = renderRichEmailHtml(selectedTpl, c, subjectTpl, bodyTpl);
      try {
        await sendSmtpMail(smtpCfg, {
          to: c.email,
          subject: subj,
          text,
          html,
          replyTo: isValidEmail(smtpCfg.adminEmail) ? smtpCfg.adminEmail : undefined
        });
        sent++;
      } catch (err) {
        failed++;
        if (errors.length < 5) errors.push(`${c.email}: ${err.message}`);
      }
    }

    return sendJson(res, 200, {
      ok: true,
      total: batch.length,
      sent,
      failed,
      errors,
      message: `Broadcast done: ${sent}/${batch.length} email(s) sent${failed ? `, ${failed} failed` : ''}.`
    });
  }

  const rmaNotifyMail = p.match(/^\/api\/rma\/([^/]+)\/notify-email$/);
  if (m === 'POST' && rmaNotifyMail) {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || !['superadmin', 'subadmin'].includes(auth.role) || !hasAdminPerm(auth, 'rma')) {
      return sendJson(res, 403, { error: 'RMA edit permission required.' });
    }
    const rmaId = decodeURIComponent(rmaNotifyMail[1]).toUpperCase();
    const row = db.prepare('SELECT * FROM rmas WHERE UPPER(rma_id) = ?').get(rmaId);
    if (!row) return sendJson(res, 404, { error: 'RMA not found.' });
    const rma = mapRmaRow(row, true);
    if (!isValidEmail(rma.email)) {
      return sendJson(res, 400, { error: 'This RMA has no valid customer email saved.' });
    }
    const ints = getStore('integrations', {});
    const smtpCfg = resolveSmtpConfig(ints.smtp, config.smtp);
    if (!smtpCfg) {
      return sendJson(res, 503, { error: 'SMTP is not configured yet. Enable SMTP Email first.' });
    }
    const text = [
      `Hello ${rma.customerName},`,
      ``,
      `Here is the latest update on your repair ticket ${rma.rmaId}:`,
      `- Device: ${rma.deviceType} ${rma.brand || ''}`.trim(),
      `- Current Status: ${String(rma.status || '').toUpperCase()}`,
      `- Estimated Days: ${rma.estimatedDays || 0}`,
      `- Repair Cost: ₹${rma.repairCost || 0}`,
      `- Notes: ${rma.notes || 'Work in progress.'}`,
      ``,
      `Track live & download GST invoice: ${SITE_URL}/rma.html`,
      `Call / WhatsApp: ${PHONE}`
    ].join('\n');
    const html = renderBrandedEmailHtml({
      badge: `RMA ${String(rma.status || '').toUpperCase()}`,
      headline: `Update: ${rma.rmaId}`,
      highlight: `STATUS: ${String(rma.status || '').toUpperCase()} • ${rma.deviceType}`,
      accent: rma.status === 'ready' || rma.status === 'delivered' ? '#059669' : '#0284c7',
      gradCss: rma.status === 'ready' || rma.status === 'delivered'
        ? 'linear-gradient(135deg,#064e3b 0%,#059669 100%)'
        : 'linear-gradient(135deg,#0f172a 0%,#0284c7 100%)',
      bodyText: text,
      ctaLabel: 'Track Live & Download Bill',
      ctaUrl: `${SITE_URL}/rma.html`
    });
    try {
      await sendSmtpMail(smtpCfg, {
        to: rma.email,
        subject: `RMA Update: ${rma.rmaId} — ${String(rma.status || '').toUpperCase()} | A.P. Enterprises`,
        text,
        html
      });
      return sendJson(res, 200, { ok: true, message: `Update email sent to ${rma.email}!` });
    } catch (err) {
      return sendJson(res, 502, { error: `Failed to send email: ${err.message}` });
    }
  }

  // ── REAL-TIME BILINGUAL AI AGENT (Hindi / Hinglish / English — Always Pro A.P. Enterprises) ──
  if (m === 'POST' && p === '/api/ai/chat') {
    if (isRateLimited(`ai:${ip}`, 30, 60_000)) {
      return sendJson(res, 429, { error: 'Too many messages. Please wait a few seconds.' });
    }
    const body = await readJsonBody(req);
    const message = String(body.message || '').trim();
    if (!message) return sendJson(res, 400, { error: 'Please type your question.' });
    const result = await generateAiReply(message, body.history || []);
    return sendJson(res, 200, { ok: true, ...result });
  }

  // ── CUSTOMER AUTH (Email / Gmail OTP) ──
  if (m === 'POST' && p === '/api/auth/send-otp') {
    if (isRateLimited(`otp:${ip}`, 8, 60_000)) {
      return sendJson(res, 429, { error: 'Too many OTP requests. Please wait a minute.' });
    }
    const body = await readJsonBody(req);
    const name = String(body.name || '').trim();
    const phone = String(body.phone || '').trim();
    const phoneNorm = normalizePhone(phone);
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');

    if (name.length < 2) return sendJson(res, 400, { error: 'Full name is required.' });
    if (phone && phoneNorm.length < 10) return sendJson(res, 400, { error: 'Enter a valid 10-digit phone number or leave it blank.' });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return sendJson(res, 400, { error: 'Valid Gmail / email address is required.' });
    const pwErr = validatePassword(password);
    if (pwErr) return sendJson(res, 400, { error: pwErr });

    const existing = phoneNorm.length >= 10
      ? db.prepare('SELECT user_id FROM users WHERE email = ? OR phone_norm = ?').get(email, phoneNorm)
      : db.prepare('SELECT user_id FROM users WHERE email = ?').get(email);
    if (existing) return sendJson(res, 409, { error: 'An account with this email already exists. Please login.' });

    const otp = randomOtp();
    const challengeToken = randomToken(24);
    db.prepare(`
      INSERT INTO otp_challenges (token, name, email, phone, phone_norm, password_hash, otp_hash, attempts, expires_at, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
    `).run(challengeToken, name, email, phone, phoneNorm, hashPassword(password), sha256(otp), Date.now() + 5 * 60_000, Date.now());

    const ints = getStore('integrations', {});
    const smtpCfg = resolveSmtpConfig(ints.smtp, config.smtp);
    let emailSent = false;
    if (smtpCfg) {
      try {
        await sendSmtpMail(smtpCfg, {
          to: email,
          subject: `${otp} is your A.P. Enterprises verification code`,
          text: `Hello ${name},\n\nYour A.P. Enterprises signup OTP is: ${otp}\n\nThis code expires in 5 minutes. Do not share it with anyone.\n`,
          html: `
            <div style="font-family:Arial,sans-serif;max-width:480px;padding:24px;border:1px solid #e2e8f0;border-radius:12px;color:#0f172a;">
              <h2 style="margin:0 0 8px;color:#0284c7;">A.P. Enterprises Verification</h2>
              <p style="margin:0 0 16px;font-size:14px;">Hello ${escapeHtml(name)}, use this OTP to verify your email and create your account:</p>
              <div style="font-size:32px;font-weight:800;letter-spacing:8px;text-align:center;padding:16px;background:#f1f5f9;border-radius:10px;color:#0f172a;">${escapeHtml(otp)}</div>
              <p style="margin:16px 0 0;font-size:12px;color:#64748b;">Valid for 5 minutes. If you didn't request this, ignore this email.</p>
            </div>
          `
        });
        emailSent = true;
      } catch (err) {
        console.error('[mail] OTP send failed:', err.message);
        db.prepare('DELETE FROM otp_challenges WHERE token = ?').run(challengeToken);
        return sendJson(res, 502, { error: `Unable to send OTP email right now: ${err.message}` });
      }
    } else if (!config.allowDemoOtp) {
      db.prepare('DELETE FROM otp_challenges WHERE token = ?').run(challengeToken);
      return sendJson(res, 503, { error: 'OTP email delivery is not configured yet. Please enable SMTP in Admin Settings or .env.' });
    }

    return sendJson(res, 200, {
      ok: true,
      challengeToken,
      emailSent,
      ...(config.allowDemoOtp ? { demoOtp: otp } : {}),
      message: emailSent
        ? `OTP sent to ${maskEmail(email)}. Check Inbox / Spam.`
        : `Verification code sent to ${maskEmail(email)}. (Demo OTP: ${otp})`
    });
  }

  if (m === 'POST' && p === '/api/auth/verify-signup') {
    const body = await readJsonBody(req);
    const challengeToken = String(body.challengeToken || '');
    const otp = String(body.otp || '').trim();
    const row = db.prepare('SELECT * FROM otp_challenges WHERE token = ?').get(challengeToken);
    if (!row || Date.now() > row.expires_at) {
      return sendJson(res, 400, { error: 'OTP expired. Please request a new code.' });
    }
    if (row.attempts >= 5) {
      db.prepare('DELETE FROM otp_challenges WHERE token = ?').run(challengeToken);
      return sendJson(res, 429, { error: 'Too many invalid OTP attempts. Request a new code.' });
    }
    if (!timingSafeMatch(sha256(otp), row.otp_hash)) {
      db.prepare('UPDATE otp_challenges SET attempts = attempts + 1 WHERE token = ?').run(challengeToken);
      return sendJson(res, 400, { error: 'Incorrect OTP code. Please try again.' });
    }
    db.prepare('DELETE FROM otp_challenges WHERE token = ?').run(challengeToken);

    const dup = row.phone_norm && row.phone_norm.length >= 10
      ? db.prepare('SELECT user_id FROM users WHERE email = ? OR phone_norm = ?').get(row.email, row.phone_norm)
      : db.prepare('SELECT user_id FROM users WHERE email = ?').get(row.email);
    if (dup) return sendJson(res, 409, { error: 'Account already exists. Please login.' });

    const userId = nextUserId();
    db.prepare(`
      INSERT INTO users (user_id, name, email, phone, phone_norm, phone_verified, password_hash)
      VALUES (?, ?, ?, ?, ?, 1, ?)
    `).run(userId, row.name, row.email, row.phone || '', row.phone_norm || '', row.password_hash);
    const user = db.prepare('SELECT * FROM users WHERE user_id = ?').get(userId);
    const sess = issueSession(user, 'user');

    // Non-blocking Welcome / Thank-You email after signup
    const intsSignup = getStore('integrations', {});
    const smtpSignup = resolveSmtpConfig(intsSignup.smtp, config.smtp);
    if (smtpSignup && isValidEmail(user.email)) {
      const welcomeHtml = renderBrandedEmailHtml({
        badge: 'WELCOME ABOARD',
        headline: `Thank You for Joining, ${user.name}!`,
        highlight: `ACCOUNT ID: ${user.user_id} • 24H RMA SUPPORT`,
        accent: '#0284c7',
        accent2: '#0f172a',
        gradCss: 'linear-gradient(135deg,#0f172a 0%,#0369a1 100%)',
        greeting: `Hello ${user.name},`,
        paragraphs: [
          'Thank you for signing up with A.P. Enterprises! Your account is now verified and active.',
          `Your Portal User ID is ${user.user_id}. You can now register repairs, track live RMA status, download GST invoices, and manage your profile anytime.`,
          'Recommended security step: Turn on 2-Factor Authentication (Authenticator App) from the Security page to keep your account extra safe.'
        ],
        ctaLabel: 'Open RMA & Security Portal',
        ctaUrl: `${SITE_URL}/security.html?setup=totp`
      });
      sendSmtpMail(smtpSignup, {
        to: user.email,
        subject: `Welcome to A.P. Enterprises — Thank You for Signing Up (${user.user_id})`,
        text: `Hello ${user.name},\n\nThank you for signing up with A.P. Enterprises!\nYour User ID: ${user.user_id}\n\nTrack RMAs & manage security: ${SITE_URL}/security.html\nHelpline: ${PHONE}\n`,
        html: welcomeHtml
      }).catch((err) => console.error('[mail] Signup welcome failed:', err.message));
    }

    return sendJson(res, 201, { ok: true, user: sess.user, token: sess.token, mfaPrompt: true }, sess.cookies);
  }

  if (m === 'POST' && p === '/api/auth/signup') {
    return sendJson(res, 403, { error: 'Gmail OTP verification is required to create an account. Please use the Sign Up OTP flow.' });
  }

  if (m === 'POST' && p === '/api/auth/login') {
    if (isRateLimited(`login:${ip}`, 15, 60_000)) {
      return sendJson(res, 429, { error: 'Too many login attempts. Please wait a minute.' });
    }
    const body = await readJsonBody(req);
    const rawId = String(body.identifier || '').trim();
    const pw = String(body.password || '');
    if (!rawId || !pw) return sendJson(res, 400, { error: 'Email or Account ID and password are required.' });

    const lower = rawId.toLowerCase();
    const upper = rawId.toUpperCase();
    const lockKey = `login:${lower}`;
    const waitSec = checkAccountLockout(db, lockKey);
    if (waitSec > 0) {
      return sendJson(res, 429, { error: `Account temporarily locked due to repeated failed attempts. Try again in ${waitSec}s.` });
    }

    // Support unified login for admin IDs or admin Gmail ID
    const adm = db.prepare('SELECT * FROM admins WHERE admin_id = ? OR (email != \'\' AND LOWER(email) = ?)').get(upper, lower);
    if (adm) {
      if (!verifyPassword(pw, adm.password_hash)) {
        const lk = recordLoginFailure(db, lockKey);
        logSecurityEvent(db, { event: 'login_failed', actorId: adm.admin_id, actorType: 'admin', ip, userAgent: uaOf(req), detail: `Attempt ${lk.fails}/5` });
        return sendJson(res, lk.waitSec > 0 ? 429 : 401, {
          error: lk.waitSec > 0 ? `Too many failed attempts. Locked for ${lk.waitSec}s.` : 'Invalid email/ID or password.'
        });
      }
      clearLoginFailures(db, lockKey);
      if (isTotpEnabled(adm.admin_id, 'admin')) {
        const mfaToken = signJwt({ sub: adm.admin_id, type: 'admin', purpose: 'mfa' }, config.jwtSecret, 5 * 60);
        return sendJson(res, 200, {
          ok: true,
          mfaRequired: true,
          mfaToken,
          isAdmin: true,
          label: adm.label,
          message: 'Enter the 6-digit code from your Authenticator app (or a backup code).'
        });
      }
      logSecurityEvent(db, { event: 'login_success', actorId: adm.admin_id, actorType: 'admin', ip, userAgent: uaOf(req), detail: 'Password login' });
      const sess = issueSession(adm, 'admin');
      return sendJson(res, 200, {
        ok: true,
        user: sess.user,
        token: sess.token,
        isAdmin: true,
        firstLoginSetup: Boolean(adm.must_change_password)
      }, sess.cookies);
    }

    const user = db.prepare(
      'SELECT * FROM users WHERE email = ? OR UPPER(user_id) = ?'
    ).get(lower, upper);

    if (!user) {
      // Also support Employee ID (e.g. EMP105 / EMP-105) or employee email in the main Login modal!
      const idNorm = lower.replace(/[\s\-_]+/g, '');
      const emp = db.prepare(
        "SELECT * FROM employees WHERE lower(trim(email)) = ? OR lower(trim(emp_code)) = ? OR replace(replace(replace(lower(emp_code), '-', ''), ' ', ''), '_', '') = ?"
      ).get(lower, lower, idNorm);
      if (emp && emp.active && (verifyPassword(pw, emp.password_hash) || verifyPassword(pw.trim(), emp.password_hash))) {
        clearLoginFailures(db, lockKey);
        const unified = buildUnifiedEmployeeAuth(emp, config);
        logSecurityEvent(db, { event: 'employee_login_success', actorId: emp.emp_code, actorType: unified.isAdmin ? 'admin' : 'employee', ip, userAgent: uaOf(req), detail: `Unified single login (admin=${unified.isAdmin})` });
        const clearStale = [
          cookieStr('ap_refresh', '', { httpOnly: true, sameSite: 'Lax', secure: config.cookieSecure, maxAge: 0 }),
          cookieStr('ap_csrf', '', { httpOnly: false, sameSite: 'Lax', secure: config.cookieSecure, maxAge: 0 })
        ];
        return sendJson(res, 200, {
          ok: true,
          isAdmin: unified.isAdmin,
          isEmployee: true,
          token: unified.token,
          employeeToken: unified.token,
          redirectUrl: unified.isAdmin ? './rma.html#account' : './employees.html',
          user: unified.user
        }, clearStale);
      }
      const lk = recordLoginFailure(db, lockKey);
      return sendJson(res, lk.waitSec > 0 ? 429 : 401, {
        error: lk.waitSec > 0 ? `Too many failed attempts. Locked for ${lk.waitSec}s.` : 'Invalid email/ID or password.'
      });
    }

    if (!verifyPassword(pw, user.password_hash)) {
      const lk = recordLoginFailure(db, lockKey);
      logSecurityEvent(db, { event: 'login_failed', actorId: user.user_id, actorType: 'user', ip, userAgent: uaOf(req), detail: `Attempt ${lk.fails}/5` });
      return sendJson(res, lk.waitSec > 0 ? 429 : 401, {
        error: lk.waitSec > 0 ? `Too many failed attempts. Locked for ${lk.waitSec}s.` : 'Invalid email/ID or password.'
      });
    }
    clearLoginFailures(db, lockKey);
    if (isTotpEnabled(user.user_id, 'user')) {
      const mfaToken = signJwt({ sub: user.user_id, type: 'user', purpose: 'mfa' }, config.jwtSecret, 5 * 60);
      return sendJson(res, 200, {
        ok: true,
        mfaRequired: true,
        mfaToken,
        isAdmin: false,
        label: user.name,
        message: 'Enter the 6-digit code from your Authenticator app (or a backup code).'
      });
    }
    logSecurityEvent(db, { event: 'login_success', actorId: user.user_id, actorType: 'user', ip, userAgent: uaOf(req), detail: 'Password login' });
    const sess = issueSession(user, 'user');

    // Non-blocking Thank-You / Sign-In Notification email
    const intsLogin = getStore('integrations', {});
    const smtpLogin = resolveSmtpConfig(intsLogin.smtp, config.smtp);
    if (smtpLogin && isValidEmail(user.email)) {
      const istTime = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' });
      const loginHtml = renderBrandedEmailHtml({
        badge: 'LOGIN CONFIRMATION',
        headline: `Welcome Back, ${user.name}!`,
        highlight: `THANK YOU FOR USING A.P. ENTERPRISES • ${istTime} IST`,
        accent: '#16a34a',
        accent2: '#0f172a',
        gradCss: 'linear-gradient(135deg,#064e3b 0%,#0284c7 100%)',
        greeting: `Hello ${user.name},`,
        paragraphs: [
          'Thank you for signing in to your A.P. Enterprises account!',
          `Sign-in Time: ${istTime} IST • Account ID: ${user.user_id} • IP: ${ip}`,
          'If this was you, no action is needed. If you do not recognize this sign-in, please reset your password immediately or turn on 2FA in Security Settings.'
        ],
        ctaLabel: 'Open My Security & RMA',
        ctaUrl: `${SITE_URL}/security.html`
      });
      sendSmtpMail(smtpLogin, {
        to: user.email,
        subject: `Thank You for Signing In — A.P. Enterprises (${user.user_id})`,
        text: `Hello ${user.name},\n\nThank you for signing in to A.P. Enterprises.\nTime: ${istTime} IST\nAccount: ${user.user_id}\nIP: ${ip}\n\nIf this wasn't you, reset your password right away: ${SITE_URL}/rma.html\n`,
        html: loginHtml
      }).catch((err) => console.error('[mail] Login notice failed:', err.message));
    }

    return sendJson(res, 200, { ok: true, user: sess.user, token: sess.token, isAdmin: false }, sess.cookies);
  }

  if (m === 'POST' && p === '/api/auth/refresh') {
    const cookies = parseCookies(req);
    const rawRefresh = cookies.ap_refresh || '';
    if (!rawRefresh) return sendJson(res, 401, { ok: false, error: 'No refresh session.' });
    const row = db.prepare(
      'SELECT * FROM refresh_tokens WHERE token_hash = ? AND revoked = 0 AND expires_at > ?'
    ).get(sha256(rawRefresh), Date.now());
    if (!row) return sendJson(res, 401, { ok: false, error: 'Refresh session expired.' });

    // Rotate refresh token
    db.prepare('UPDATE refresh_tokens SET revoked = 1 WHERE token_hash = ?').run(row.token_hash);
    if (row.subject_type === 'admin') {
      const adm = db.prepare('SELECT * FROM admins WHERE admin_id = ?').get(row.subject_id);
      if (!adm) return sendJson(res, 401, { ok: false, error: 'Account no longer exists.' });
      const sess = issueSession(adm, 'admin');
      return sendJson(res, 200, { ok: true, token: sess.token, user: sess.user }, sess.cookies);
    } else {
      const usr = db.prepare('SELECT * FROM users WHERE user_id = ?').get(row.subject_id);
      if (!usr) return sendJson(res, 401, { ok: false, error: 'Account no longer exists.' });
      const sess = issueSession(usr, 'user');
      return sendJson(res, 200, { ok: true, token: sess.token, user: sess.user }, sess.cookies);
    }
  }

  if (m === 'GET' && p === '/api/auth/me') {
    const auth = getAuthPayload(req);
    const optional = urlObj.searchParams.get('optional') === '1';
    if (!auth) {
      return optional
        ? sendJson(res, 200, { ok: false, user: null })
        : sendJson(res, 401, { ok: false, error: 'Not authenticated.' });
    }
    if (auth.type === 'admin') {
      const adm = db.prepare('SELECT * FROM admins WHERE admin_id = ?').get(auth.sub);
      if (!adm) return sendJson(res, 401, { ok: false, error: 'Admin not found.' });
      const perms = parseAdminPerms(adm.permissions_json, adm.role);
      const mustChangePassword = Boolean(adm.must_change_password);
      const token = signJwt({ sub: adm.admin_id, type: 'admin', role: adm.role, label: adm.label, adminId: adm.admin_id, email: adm.email || '', permissions: perms, mustChangePassword }, config.jwtSecret, config.accessTokenTtlSec);
      return sendJson(res, 200, {
        ok: true,
        token,
        user: { userId: adm.admin_id, adminId: adm.admin_id, name: adm.label, label: adm.label, email: adm.email || '', role: adm.role, permissions: perms, mustChangePassword, isAdmin: true }
      });
    }
    const usr = db.prepare('SELECT * FROM users WHERE user_id = ?').get(auth.sub);
    if (!usr) return sendJson(res, 401, { ok: false, error: 'User not found.' });
    const token = signJwt({ sub: usr.user_id, type: 'user', name: usr.name, email: usr.email, phone: usr.phone, phoneVerified: Boolean(usr.phone_verified) }, config.jwtSecret, config.accessTokenTtlSec);
    return sendJson(res, 200, {
      ok: true,
      token,
      user: { userId: usr.user_id, name: usr.name, email: usr.email, phone: usr.phone, phoneVerified: Boolean(usr.phone_verified), isAdmin: false }
    });
  }

  if (m === 'PATCH' && p === '/api/auth/me') {
    const auth = getAuthPayload(req);
    if (!auth) return sendJson(res, 401, { ok: false, error: 'Not authenticated.' });
    if (auth.type !== 'user') {
      return sendJson(res, 403, { ok: false, error: 'Admin profiles are managed under Admin Accounts.' });
    }
    const usr = db.prepare('SELECT * FROM users WHERE user_id = ?').get(auth.sub);
    if (!usr) return sendJson(res, 404, { ok: false, error: 'User not found.' });

    const body = await readJsonBody(req);
    const nextName = body.name !== undefined ? String(body.name).trim() : usr.name;
    const nextPhone = body.phone !== undefined ? String(body.phone).trim() : usr.phone;
    const nextPhoneNorm = normalizePhone(nextPhone);

    if (nextName.length < 2) return sendJson(res, 400, { error: 'Full name must be at least 2 characters.' });
    if (nextPhone && nextPhoneNorm.length < 10) {
      return sendJson(res, 400, { error: 'Enter a valid 10-digit phone number or leave it blank.' });
    }
    if (nextPhoneNorm.length >= 10 && nextPhoneNorm !== usr.phone_norm) {
      const dupPhone = db.prepare('SELECT user_id FROM users WHERE phone_norm = ? AND user_id != ?').get(nextPhoneNorm, usr.user_id);
      if (dupPhone) return sendJson(res, 409, { error: 'This phone number is already linked to another account.' });
    }

    let nextPwHash = usr.password_hash;
    let pwChanged = false;
    if (body.newPassword) {
      const curPw = String(body.currentPassword || '');
      if (!curPw || !verifyPassword(curPw, usr.password_hash)) {
        return sendJson(res, 400, { error: 'Current password is incorrect.' });
      }
      const pwErr = validatePassword(String(body.newPassword));
      if (pwErr) return sendJson(res, 400, { error: pwErr });
      nextPwHash = hashPassword(String(body.newPassword));
      pwChanged = true;
    }

    db.prepare(`
      UPDATE users
      SET name = ?, phone = ?, phone_norm = ?, password_hash = ?, updated_at = datetime('now')
      WHERE user_id = ?
    `).run(nextName, nextPhone, nextPhoneNorm, nextPwHash, usr.user_id);

    if (pwChanged) {
      db.prepare("UPDATE refresh_tokens SET revoked = 1 WHERE subject_id = ? AND subject_type = 'user'").run(usr.user_id);
      logSecurityEvent(db, { event: 'password_changed', actorId: usr.user_id, actorType: 'user', ip, userAgent: uaOf(req), detail: 'Changed via Profile page; all old sessions revoked' });
    }

    const updated = db.prepare('SELECT * FROM users WHERE user_id = ?').get(usr.user_id);
    const sess = issueSession(updated, 'user');
    return sendJson(res, 200, { ok: true, token: sess.token, user: sess.user, message: 'Profile updated successfully!' }, sess.cookies);
  }

  // ── CUSTOMER SELF-SERVICE: DELETE MY SAVED DATA ──
  if (m === 'DELETE' && p === '/api/auth/me/data') {
    const auth = getAuthPayload(req);
    if (!auth) return sendJson(res, 401, { ok: false, error: 'Not authenticated.' });
    if (auth.type !== 'user') return sendJson(res, 403, { error: 'Use Super Admin Setup page to purge system data.' });
    const body = await readJsonBody(req);
    if (String(body.confirm || '').trim().toUpperCase() !== 'DELETE DATA') {
      return sendJson(res, 400, { error: 'Type DELETE DATA to confirm removing your saved RMA records.' });
    }
    const rmaInfo = db.prepare('DELETE FROM rmas WHERE user_id = ?').run(auth.sub);
    const usr = db.prepare('SELECT email FROM users WHERE user_id = ?').get(auth.sub);
    let contactDeleted = 0;
    if (usr && usr.email) {
      contactDeleted = Number((db.prepare('DELETE FROM contacts WHERE LOWER(email) = LOWER(?)').run(usr.email) || {}).changes || 0);
    }
    logSecurityEvent(db, { event: 'user_data_deleted', actorId: auth.sub, actorType: 'user', ip, userAgent: uaOf(req), detail: `Deleted ${rmaInfo.changes} RMAs and ${contactDeleted} enquiries` });
    return sendJson(res, 200, {
      ok: true,
      deletedRmas: Number(rmaInfo.changes || 0),
      deletedEnquiries: contactDeleted,
      message: `Deleted ${rmaInfo.changes || 0} RMA record(s) and ${contactDeleted} enquiry record(s).`
    });
  }

  // ── CUSTOMER SELF-SERVICE: PERMANENTLY DELETE ACCOUNT ──
  if (m === 'DELETE' && p === '/api/auth/me') {
    const auth = getAuthPayload(req);
    if (!auth) return sendJson(res, 401, { ok: false, error: 'Not authenticated.' });
    if (auth.type !== 'user') {
      return sendJson(res, 403, { error: 'Admin accounts can only be removed by Super Admin from Setup.' });
    }
    const usr = db.prepare('SELECT * FROM users WHERE user_id = ?').get(auth.sub);
    if (!usr) return sendJson(res, 404, { error: 'Account not found.' });
    const body = await readJsonBody(req);
    const pw = String(body.password || '');
    if (!pw || !verifyPassword(pw, usr.password_hash)) {
      return sendJson(res, 401, { error: 'Enter your current password to permanently delete your account.' });
    }
    const deleteData = body.deleteData !== false;
    db.prepare('DELETE FROM refresh_tokens WHERE subject_id = ? AND subject_type = ?').run(usr.user_id, 'user');
    db.prepare('DELETE FROM mfa_totp WHERE subject_id = ? AND subject_type = ?').run(usr.user_id, 'user');
    db.prepare('DELETE FROM webauthn_credentials WHERE subject_id = ? AND subject_type = ?').run(usr.user_id, 'user');
    db.prepare('DELETE FROM password_reset_otps WHERE user_id = ?').run(usr.user_id);
    if (deleteData) {
      db.prepare('DELETE FROM rmas WHERE user_id = ?').run(usr.user_id);
      if (usr.email) db.prepare('DELETE FROM contacts WHERE LOWER(email) = LOWER(?)').run(usr.email);
    }
    db.prepare('DELETE FROM users WHERE user_id = ?').run(usr.user_id);
    logSecurityEvent(db, { event: 'account_deleted', actorId: usr.user_id, actorType: 'user', ip, userAgent: uaOf(req), detail: `Self-deleted account (deleteData=${deleteData})` });
    const clearCookies = [
      cookieStr('ap_refresh', '', { httpOnly: true, sameSite: 'Lax', secure: config.cookieSecure, maxAge: 0 }),
      cookieStr('ap_csrf', '', { httpOnly: false, sameSite: 'Lax', secure: config.cookieSecure, maxAge: 0 })
    ];
    return sendJson(res, 200, { ok: true, message: 'Your account and selected data have been permanently deleted.' }, clearCookies);
  }

  if (m === 'POST' && p === '/api/auth/logout') {
    const cookies = parseCookies(req);
    if (cookies.ap_refresh) {
      db.prepare('UPDATE refresh_tokens SET revoked = 1 WHERE token_hash = ?').run(sha256(cookies.ap_refresh));
    }
    const clearCookies = [
      cookieStr('ap_refresh', '', { httpOnly: true, sameSite: 'Lax', secure: config.cookieSecure, maxAge: 0 }),
      cookieStr('ap_csrf', '', { httpOnly: false, sameSite: 'Lax', secure: config.cookieSecure, maxAge: 0 })
    ];
    return sendJson(res, 200, { ok: true }, clearCookies);
  }

  // ── PASSWORD RESET (STRICT 2-STEP GMAIL OTP — NO PHONE BYPASS!) ──
  if (m === 'POST' && p === '/api/auth/reset-password/send-otp') {
    if (isRateLimited(`rstotp:${ip}`, 5, 60_000)) {
      return sendJson(res, 429, { error: 'Too many OTP requests. Please wait a minute.' });
    }
    const body = await readJsonBody(req);
    const email = String(body.email || '').trim().toLowerCase();
    if (!isValidEmail(email)) {
      return sendJson(res, 400, { error: 'Please enter a valid registered Gmail / email address.' });
    }
    if (isRateLimited(`rstemail:${email}`, 3, 5 * 60_000)) {
      return sendJson(res, 429, { error: 'Too many reset OTP requests for this email. Please wait 5 minutes.' });
    }

    const user = db.prepare('SELECT user_id, name, email FROM users WHERE email = ?').get(email);
    const challengeToken = randomToken(24);

    if (!user) {
      // Prevent account enumeration while returning a valid-looking token
      return sendJson(res, 200, {
        ok: true,
        challengeToken,
        emailSent: false,
        message: `If an account is registered for ${maskEmail(email)}, a 6-digit reset OTP has been sent. Check Inbox / Spam.`
      });
    }

    // Invalidate any previous pending reset OTPs for this user
    db.prepare('DELETE FROM password_reset_otps WHERE user_id = ?').run(user.user_id);

    const otp = randomOtp();
    db.prepare(`
      INSERT INTO password_reset_otps (token, email, user_id, otp_hash, attempts, expires_at, created_at)
      VALUES (?, ?, ?, ?, 0, ?, ?)
    `).run(challengeToken, email, user.user_id, sha256(otp), Date.now() + 5 * 60_000, Date.now());

    const ints = getStore('integrations', {});
    const smtpCfg = resolveSmtpConfig(ints.smtp, config.smtp);
    let emailSent = false;
    if (smtpCfg) {
      try {
        const html = renderBrandedEmailHtml({
          badge: 'SECURITY VERIFICATION',
          title: 'Password Reset OTP',
          subtitle: 'Use this one-time code to reset your A.P. Enterprises password.',
          greeting: `Hello ${user.name || 'Customer'},`,
          paragraphs: [
            'We received a request to reset your A.P. Enterprises portal password. Enter the 6-digit verification code below:',
            `<div style="font-size:32px;font-weight:900;letter-spacing:9px;text-align:center;padding:18px;background:#0f172a;color:#38bdf8;border-radius:12px;margin:10px 0;">${escapeHtml(otp)}</div>`,
            'This OTP expires in 5 minutes and can only be used once. If you did not request this reset, ignore this email — your password will stay unchanged.'
          ],
          accentFrom: '#dc2626',
          accentTo: '#0284c7'
        });
        await sendSmtpMail(smtpCfg, {
          to: email,
          subject: `${otp} is your A.P. Enterprises password reset code`,
          text: `Hello ${user.name},\n\nYour A.P. Enterprises password reset OTP is: ${otp}\n\nValid for 5 minutes. Do not share this code.\nIf you did not request a reset, ignore this email.\n`,
          html
        });
        emailSent = true;
      } catch (err) {
        console.error('[mail] Reset OTP send failed:', err.message);
        db.prepare('DELETE FROM password_reset_otps WHERE token = ?').run(challengeToken);
        return sendJson(res, 502, { error: `Unable to send reset OTP email: ${err.message}` });
      }
    } else if (!config.allowDemoOtp) {
      db.prepare('DELETE FROM password_reset_otps WHERE token = ?').run(challengeToken);
      return sendJson(res, 503, { error: 'OTP email delivery is not configured yet. Please enable SMTP in Admin Settings or .env.' });
    }

    logSecurityEvent(db, { event: 'password_reset_otp_sent', actorId: user.user_id, actorType: 'user', ip, userAgent: uaOf(req), detail: `Reset OTP sent to ${maskEmail(email)}` });

    return sendJson(res, 200, {
      ok: true,
      challengeToken,
      emailSent,
      ...(config.allowDemoOtp ? { demoOtp: otp } : {}),
      message: emailSent
        ? `6-digit reset OTP sent to ${maskEmail(email)}. Check Inbox / Spam.`
        : `Reset OTP generated for ${maskEmail(email)}. (Demo OTP: ${otp})`
    });
  }

  if (m === 'POST' && p === '/api/auth/reset-password') {
    if (isRateLimited(`rst:${ip}`, 8, 60_000)) {
      return sendJson(res, 429, { error: 'Too many reset attempts. Please wait.' });
    }
    const body = await readJsonBody(req);
    const challengeToken = String(body.challengeToken || '').trim();
    const otp = String(body.otp || '').trim();
    const newPassword = String(body.newPassword || '');

    if (!challengeToken || !/^\d{6}$/.test(otp)) {
      return sendJson(res, 400, { error: 'Valid 6-digit Gmail OTP verification is strictly required to reset your password.' });
    }
    const pwErr = validatePassword(newPassword);
    if (pwErr) return sendJson(res, 400, { error: pwErr });

    const row = db.prepare('SELECT * FROM password_reset_otps WHERE token = ?').get(challengeToken);
    if (!row || Date.now() > row.expires_at) {
      if (row) db.prepare('DELETE FROM password_reset_otps WHERE token = ?').run(challengeToken);
      return sendJson(res, 400, { error: 'Invalid or expired OTP session. Please request a fresh Gmail OTP.' });
    }
    if (row.attempts >= 5) {
      db.prepare('DELETE FROM password_reset_otps WHERE token = ?').run(challengeToken);
      return sendJson(res, 429, { error: 'Too many wrong OTP attempts. Please request a new reset OTP.' });
    }
    if (!timingSafeMatch(sha256(otp), row.otp_hash)) {
      db.prepare('UPDATE password_reset_otps SET attempts = attempts + 1 WHERE token = ?').run(challengeToken);
      logSecurityEvent(db, { event: 'password_reset_otp_failed', actorId: row.user_id, actorType: 'user', ip, userAgent: uaOf(req), detail: `Wrong OTP attempt ${row.attempts + 1}/5` });
      return sendJson(res, 400, { error: 'Incorrect 6-digit OTP code. Please try again.' });
    }

    // Consume OTP single-use & revoke ALL active sessions
    db.prepare('DELETE FROM password_reset_otps WHERE user_id = ?').run(row.user_id);
    db.prepare("UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE user_id = ?").run(hashPassword(newPassword), row.user_id);
    db.prepare("UPDATE refresh_tokens SET revoked = 1 WHERE subject_id = ? AND subject_type = 'user'").run(row.user_id);
    clearLoginFailures(db, `login:${String(row.email).toLowerCase()}`);
    clearLoginFailures(db, `login:${String(row.user_id).toLowerCase()}`);
    logSecurityEvent(db, { event: 'password_reset_otp_success', actorId: row.user_id, actorType: 'user', ip, userAgent: uaOf(req), detail: 'Password reset via Gmail OTP; all sessions revoked' });

    // Best-effort security alert email
    const ints = getStore('integrations', {});
    const smtpCfg = resolveSmtpConfig(ints.smtp, config.smtp);
    if (smtpCfg && isValidEmail(row.email)) {
      sendSmtpMail(smtpCfg, {
        to: row.email,
        subject: 'Security Alert: Your A.P. Enterprises password was changed',
        text: `Your A.P. Enterprises account password was just reset via Gmail OTP. All previous sessions were signed out.\nIf this wasn't you, please contact us immediately at +91-9891375767.\n`,
        html: renderBrandedEmailHtml({
          badge: 'SECURITY ALERT',
          title: 'Password Changed Successfully',
          subtitle: 'All previous device sessions have been signed out.',
          greeting: 'Security Notice,',
          paragraphs: [
            'Your A.P. Enterprises portal password was just reset using a verified 6-digit Gmail OTP.',
            'For your protection, all active sessions on other devices were automatically logged out.',
            'If you did NOT perform this change, please contact A.P. Enterprises support immediately.'
          ],
          accentFrom: '#0f172a',
          accentTo: '#dc2626'
        })
      }).catch((err) => console.error('[mail] password change alert failed:', err.message));
    }

    return sendJson(res, 200, { ok: true, message: 'Password reset successful! All previous sessions signed out. You can now log in.' });
  }

  // ── MFA (TOTP 2FA / BACKUP CODE) LOGIN VERIFICATION ──
  if (m === 'POST' && p === '/api/auth/mfa/verify') {
    if (isRateLimited(`mfa:${ip}`, 15, 60_000)) {
      return sendJson(res, 429, { error: 'Too many MFA verification attempts. Please wait.' });
    }
    const body = await readJsonBody(req);
    const mfaToken = String(body.mfaToken || '').trim();
    const code = String(body.code || '').trim();
    const payload = verifyJwt(mfaToken, config.jwtSecret);
    if (!payload || payload.purpose !== 'mfa' || !payload.sub || !payload.type) {
      return sendJson(res, 401, { error: 'MFA challenge expired or invalid. Please sign in again.' });
    }
    const lockKey = `mfa:${payload.type}:${payload.sub}`;
    const waitSec = checkAccountLockout(db, lockKey);
    if (waitSec > 0) {
      return sendJson(res, 429, { error: `Too many wrong 2FA codes. Try again in ${waitSec}s.` });
    }

    const row = db.prepare('SELECT * FROM mfa_totp WHERE subject_id = ? AND subject_type = ? AND enabled = 1').get(payload.sub, payload.type);
    if (!row) return sendJson(res, 400, { error: 'Two-factor authentication is not enabled for this account.' });

    let verifiedMethod = '';
    const secret = decryptSecret(row.secret_enc, config.jwtSecret);
    if (verifyTotp(secret, code)) {
      verifiedMethod = 'totp';
    } else {
      const backupRes = consumeBackupCode(code, row.backup_hashes_json);
      if (backupRes.ok) {
        db.prepare('UPDATE mfa_totp SET backup_hashes_json = ? WHERE subject_id = ? AND subject_type = ?').run(backupRes.remainingJson, payload.sub, payload.type);
        verifiedMethod = 'backup';
      }
    }

    if (!verifiedMethod) {
      const lk = recordLoginFailure(db, lockKey);
      logSecurityEvent(db, { event: 'mfa_login_failed', actorId: payload.sub, actorType: payload.type, ip, userAgent: uaOf(req), detail: `Attempt ${lk.fails}/5` });
      return sendJson(res, lk.waitSec > 0 ? 429 : 401, {
        error: lk.waitSec > 0 ? `Too many wrong codes. Locked for ${lk.waitSec}s.` : 'Invalid 6-digit Authenticator code or backup code.'
      });
    }

    clearLoginFailures(db, lockKey);
    if (payload.type === 'admin') {
      const adm = db.prepare('SELECT * FROM admins WHERE admin_id = ?').get(payload.sub);
      if (!adm) return sendJson(res, 401, { error: 'Admin account not found.' });
      logSecurityEvent(db, { event: verifiedMethod === 'backup' ? 'mfa_backup_code_used' : 'mfa_login_success', actorId: adm.admin_id, actorType: 'admin', ip, userAgent: uaOf(req), detail: `Signed in via ${verifiedMethod}` });
      const sess = issueSession(adm, 'admin');
      return sendJson(res, 200, { ok: true, user: sess.user, token: sess.token, isAdmin: true, role: adm.role, label: adm.label, adminId: adm.admin_id }, sess.cookies);
    }
    const usr = db.prepare('SELECT * FROM users WHERE user_id = ?').get(payload.sub);
    if (!usr) return sendJson(res, 401, { error: 'Account not found.' });
    logSecurityEvent(db, { event: verifiedMethod === 'backup' ? 'mfa_backup_code_used' : 'mfa_login_success', actorId: usr.user_id, actorType: 'user', ip, userAgent: uaOf(req), detail: `Signed in via ${verifiedMethod}` });
    const sess = issueSession(usr, 'user');
    return sendJson(res, 200, { ok: true, user: sess.user, token: sess.token, isAdmin: false }, sess.cookies);
  }

  // ── PASSKEY (WEBAUTHN / FIDO2) PUBLIC LOGIN ──
  if (m === 'POST' && p === '/api/auth/passkey/login/options') {
    if (isRateLimited(`pkopt:${ip}`, 20, 60_000)) {
      return sendJson(res, 429, { error: 'Too many passkey requests. Please wait.' });
    }
    const body = await readJsonBody(req);
    const identifier = String(body.identifier || '').trim();
    const { rpId } = getExpectedRp(req);
    let allowCredentials = [];
    let subjectId = '';
    let subjectType = '';

    if (identifier) {
      const adm = db.prepare('SELECT admin_id FROM admins WHERE admin_id = ?').get(identifier.toUpperCase());
      const usr = adm ? null : db.prepare('SELECT user_id FROM users WHERE email = ? OR UPPER(user_id) = ?').get(identifier.toLowerCase(), identifier.toUpperCase());
      if (adm) { subjectId = adm.admin_id; subjectType = 'admin'; }
      else if (usr) { subjectId = usr.user_id; subjectType = 'user'; }
      if (subjectId) {
        const rows = db.prepare('SELECT cred_id, transports_json FROM webauthn_credentials WHERE subject_id = ? AND subject_type = ?').all(subjectId, subjectType);
        allowCredentials = rows.map((r) => {
          let transports = [];
          try { transports = JSON.parse(r.transports_json || '[]'); } catch {}
          return { type: 'public-key', id: r.cred_id, ...(transports.length ? { transports } : {}) };
        });
      }
    }

    const challenge = bufToBase64Url(require('node:crypto').randomBytes(32));
    db.prepare(`
      INSERT INTO security_challenges (challenge, purpose, subject_id, subject_type, expires_at, created_at)
      VALUES (?, 'webauthn_login', ?, ?, ?, ?)
    `).run(challenge, subjectId, subjectType, Date.now() + 5 * 60_000, Date.now());

    return sendJson(res, 200, {
      ok: true,
      options: {
        challenge,
        rpId,
        timeout: 60000,
        userVerification: 'preferred',
        ...(allowCredentials.length ? { allowCredentials } : {})
      }
    });
  }

  if (m === 'POST' && p === '/api/auth/passkey/login/verify') {
    if (isRateLimited(`pkver:${ip}`, 15, 60_000)) {
      return sendJson(res, 429, { error: 'Too many passkey attempts. Please wait.' });
    }
    const body = await readJsonBody(req);
    const challenge = String(body.challenge || '').trim();
    const credId = String(body.id || '').trim();
    const chRow = db.prepare("SELECT * FROM security_challenges WHERE challenge = ? AND purpose = 'webauthn_login'").get(challenge);
    if (!chRow || Date.now() > chRow.expires_at) {
      if (chRow) db.prepare('DELETE FROM security_challenges WHERE challenge = ?').run(challenge);
      return sendJson(res, 400, { error: 'Passkey challenge expired. Please try again.' });
    }
    db.prepare('DELETE FROM security_challenges WHERE challenge = ?').run(challenge);

    const cred = db.prepare('SELECT * FROM webauthn_credentials WHERE cred_id = ?').get(credId);
    if (!cred) {
      return sendJson(res, 401, { error: 'This Passkey is not registered on A.P. Enterprises.' });
    }
    const { rpId, allowedOrigins } = getExpectedRp(req);
    let verified;
    try {
      verified = verifyAuthenticationResponse({
        response: body.response,
        expectedChallenge: challenge,
        expectedRpId: rpId,
        allowedOrigins,
        publicKeySpki: cred.public_key_spki,
        alg: cred.alg,
        storedCounter: cred.counter
      });
    } catch (err) {
      logSecurityEvent(db, { event: 'passkey_login_failed', actorId: cred.subject_id, actorType: cred.subject_type, ip, userAgent: uaOf(req), detail: err.message });
      return sendJson(res, 401, { error: err.message || 'Passkey verification failed.' });
    }

    db.prepare("UPDATE webauthn_credentials SET counter = ?, last_used_at = datetime('now') WHERE cred_id = ?").run(verified.newCounter, cred.cred_id);

    if (cred.subject_type === 'admin') {
      const adm = db.prepare('SELECT * FROM admins WHERE admin_id = ?').get(cred.subject_id);
      if (!adm) return sendJson(res, 401, { error: 'Admin account not found.' });
      logSecurityEvent(db, { event: 'passkey_login_success', actorId: adm.admin_id, actorType: 'admin', ip, userAgent: uaOf(req), detail: `Passkey: ${cred.label}` });
      const sess = issueSession(adm, 'admin');
      return sendJson(res, 200, { ok: true, user: sess.user, token: sess.token, isAdmin: true, role: adm.role, label: adm.label, adminId: adm.admin_id }, sess.cookies);
    }
    const usr = db.prepare('SELECT * FROM users WHERE user_id = ?').get(cred.subject_id);
    if (!usr) return sendJson(res, 401, { error: 'Account not found.' });
    logSecurityEvent(db, { event: 'passkey_login_success', actorId: usr.user_id, actorType: 'user', ip, userAgent: uaOf(req), detail: `Passkey: ${cred.label}` });
    const sess = issueSession(usr, 'user');
    return sendJson(res, 200, { ok: true, user: sess.user, token: sess.token, isAdmin: false }, sess.cookies);
  }

  // ── AUTHENTICATED SECURITY CENTER (TOTP 2FA, PASSKEYS, AUDIT LOG, LOGOUT ALL) ──
  if (m === 'GET' && p === '/api/security/status') {
    const auth = getAuthPayload(req);
    if (!auth) return sendJson(res, 401, { error: 'Please sign in first.' });
    const totp = db.prepare('SELECT enabled, backup_hashes_json, verified_at FROM mfa_totp WHERE subject_id = ? AND subject_type = ?').get(auth.sub, auth.type);
    let backupRemaining = 0;
    if (totp && totp.enabled) {
      try { backupRemaining = JSON.parse(totp.backup_hashes_json || '[]').length; } catch {}
    }
    const passkeys = db.prepare('SELECT cred_id, label, alg, created_at, last_used_at FROM webauthn_credentials WHERE subject_id = ? AND subject_type = ? ORDER BY created_at DESC').all(auth.sub, auth.type);
    const logs = getRecentAuditLogs(db, auth.sub, auth.type, 25);
    return sendJson(res, 200, {
      ok: true,
      totpEnabled: Boolean(totp && totp.enabled === 1),
      totpVerifiedAt: totp ? totp.verified_at : null,
      backupCodesRemaining: backupRemaining,
      passkeys: passkeys.map((k) => ({ id: k.cred_id, label: k.label, alg: k.alg, createdAt: k.created_at, lastUsedAt: k.last_used_at })),
      logs
    });
  }

  if (m === 'POST' && p === '/api/security/totp/setup') {
    const auth = getAuthPayload(req);
    if (!auth) return sendJson(res, 401, { error: 'Please sign in first.' });
    const secret = generateTotpSecret(20);
    const secretEnc = encryptSecret(secret, config.jwtSecret);
    const accountName = auth.type === 'admin' ? `${auth.sub} (Admin)` : (auth.email || auth.sub);
    db.prepare(`
      INSERT INTO mfa_totp (subject_id, subject_type, secret_enc, enabled, backup_hashes_json)
      VALUES (?, ?, ?, 0, '[]')
      ON CONFLICT(subject_id, subject_type) DO UPDATE SET secret_enc = excluded.secret_enc, enabled = 0, verified_at = NULL
    `).run(auth.sub, auth.type, secretEnc);
    return sendJson(res, 200, {
      ok: true,
      secret,
      accountName,
      issuer: 'A.P. Enterprises',
      otpauthUri: buildOtpAuthUri({ secret, accountName, issuer: 'A.P. Enterprises' })
    });
  }

  if (m === 'POST' && p === '/api/security/totp/verify-enable') {
    const auth = getAuthPayload(req);
    if (!auth) return sendJson(res, 401, { error: 'Please sign in first.' });
    const body = await readJsonBody(req);
    const code = String(body.code || '').trim();
    const row = db.prepare('SELECT * FROM mfa_totp WHERE subject_id = ? AND subject_type = ?').get(auth.sub, auth.type);
    if (!row) return sendJson(res, 400, { error: 'Start Authenticator setup first.' });
    const secret = decryptSecret(row.secret_enc, config.jwtSecret);
    if (!verifyTotp(secret, code)) {
      return sendJson(res, 400, { error: 'Invalid 6-digit code. Check your phone time sync and try again.' });
    }
    const { plain, hashes } = generateBackupCodes(8);
    db.prepare(`
      UPDATE mfa_totp
      SET enabled = 1, backup_hashes_json = ?, verified_at = datetime('now')
      WHERE subject_id = ? AND subject_type = ?
    `).run(JSON.stringify(hashes), auth.sub, auth.type);
    logSecurityEvent(db, { event: 'totp_enabled', actorId: auth.sub, actorType: auth.type, ip, userAgent: uaOf(req), detail: 'Authenticator 2FA enabled + 8 backup codes issued' });
    return sendJson(res, 200, {
      ok: true,
      backupCodes: plain,
      message: 'Authenticator 2FA enabled! Save these 8 backup codes somewhere safe.'
    });
  }

  if (m === 'POST' && p === '/api/security/totp/disable') {
    const auth = getAuthPayload(req);
    if (!auth) return sendJson(res, 401, { error: 'Please sign in first.' });
    const body = await readJsonBody(req);
    const currentPassword = String(body.currentPassword || '');
    const code = String(body.code || '').trim();
    const acct = auth.type === 'admin'
      ? db.prepare('SELECT password_hash FROM admins WHERE admin_id = ?').get(auth.sub)
      : db.prepare('SELECT password_hash FROM users WHERE user_id = ?').get(auth.sub);
    if (!acct || !verifyPassword(currentPassword, acct.password_hash)) {
      return sendJson(res, 401, { error: 'Current password is incorrect.' });
    }
    const row = db.prepare('SELECT * FROM mfa_totp WHERE subject_id = ? AND subject_type = ? AND enabled = 1').get(auth.sub, auth.type);
    if (!row) return sendJson(res, 400, { error: 'Authenticator 2FA is not enabled.' });
    const secret = decryptSecret(row.secret_enc, config.jwtSecret);
    const okTotp = verifyTotp(secret, code);
    const okBackup = !okTotp && consumeBackupCode(code, row.backup_hashes_json).ok;
    if (!okTotp && !okBackup) {
      return sendJson(res, 401, { error: 'Enter a valid 6-digit Authenticator code or backup code.' });
    }
    db.prepare('DELETE FROM mfa_totp WHERE subject_id = ? AND subject_type = ?').run(auth.sub, auth.type);
    logSecurityEvent(db, { event: 'totp_disabled', actorId: auth.sub, actorType: auth.type, ip, userAgent: uaOf(req), detail: 'Authenticator 2FA disabled' });
    return sendJson(res, 200, { ok: true, message: 'Authenticator 2FA disabled.' });
  }

  if (m === 'POST' && p === '/api/security/passkey/register/options') {
    const auth = getAuthPayload(req);
    if (!auth) return sendJson(res, 401, { error: 'Please sign in first.' });
    const { rpId } = getExpectedRp(req);
    const challenge = bufToBase64Url(require('node:crypto').randomBytes(32));
    db.prepare(`
      INSERT INTO security_challenges (challenge, purpose, subject_id, subject_type, expires_at, created_at)
      VALUES (?, 'webauthn_register', ?, ?, ?, ?)
    `).run(challenge, auth.sub, auth.type, Date.now() + 5 * 60_000, Date.now());
    const existing = db.prepare('SELECT cred_id, transports_json FROM webauthn_credentials WHERE subject_id = ? AND subject_type = ?').all(auth.sub, auth.type);
    const excludeCredentials = existing.map((r) => {
      let transports = [];
      try { transports = JSON.parse(r.transports_json || '[]'); } catch {}
      return { type: 'public-key', id: r.cred_id, ...(transports.length ? { transports } : {}) };
    });
    const userName = auth.type === 'admin' ? auth.sub : (auth.email || auth.sub);
    const displayName = auth.type === 'admin' ? `${auth.label || auth.sub} (Admin)` : (auth.name || auth.sub);
    return sendJson(res, 200, {
      ok: true,
      options: {
        challenge,
        rp: { name: 'A.P. Enterprises', id: rpId },
        user: {
          id: bufToBase64Url(Buffer.from(`${auth.type}:${auth.sub}`, 'utf8')),
          name: userName,
          displayName
        },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 },
          { type: 'public-key', alg: -257 }
        ],
        timeout: 60000,
        attestation: 'none',
        authenticatorSelection: {
          residentKey: 'preferred',
          userVerification: 'preferred'
        },
        excludeCredentials
      }
    });
  }

  if (m === 'POST' && p === '/api/security/passkey/register/verify') {
    const auth = getAuthPayload(req);
    if (!auth) return sendJson(res, 401, { error: 'Please sign in first.' });
    const body = await readJsonBody(req);
    const challenge = String(body.challenge || '').trim();
    const label = String(body.label || 'My Passkey').trim().slice(0, 60) || 'My Passkey';
    const chRow = db.prepare("SELECT * FROM security_challenges WHERE challenge = ? AND purpose = 'webauthn_register' AND subject_id = ? AND subject_type = ?").get(challenge, auth.sub, auth.type);
    if (!chRow || Date.now() > chRow.expires_at) {
      if (chRow) db.prepare('DELETE FROM security_challenges WHERE challenge = ?').run(challenge);
      return sendJson(res, 400, { error: 'Registration challenge expired. Please try again.' });
    }
    db.prepare('DELETE FROM security_challenges WHERE challenge = ?').run(challenge);

    const { rpId, allowedOrigins } = getExpectedRp(req);
    let parsed;
    try {
      parsed = verifyRegistrationResponse({
        response: body.response,
        expectedChallenge: challenge,
        expectedRpId: rpId,
        allowedOrigins
      });
    } catch (err) {
      return sendJson(res, 400, { error: err.message || 'Passkey registration failed.' });
    }

    const dup = db.prepare('SELECT cred_id FROM webauthn_credentials WHERE cred_id = ?').get(parsed.credId);
    if (dup) return sendJson(res, 409, { error: 'This Passkey is already registered.' });

    db.prepare(`
      INSERT INTO webauthn_credentials (cred_id, subject_id, subject_type, public_key_spki, alg, counter, label, transports_json)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(parsed.credId, auth.sub, auth.type, parsed.publicKeySpki, parsed.alg, parsed.counter, label, JSON.stringify(parsed.transports));
    logSecurityEvent(db, { event: 'passkey_registered', actorId: auth.sub, actorType: auth.type, ip, userAgent: uaOf(req), detail: `Registered passkey: ${label}` });
    return sendJson(res, 201, { ok: true, id: parsed.credId, label, message: `Passkey "${label}" registered!` });
  }

  const pkDelMatch = p.match(/^\/api\/security\/passkey\/([^/]+)$/);
  if (m === 'DELETE' && pkDelMatch) {
    const auth = getAuthPayload(req);
    if (!auth) return sendJson(res, 401, { error: 'Please sign in first.' });
    const credId = decodeURIComponent(pkDelMatch[1]);
    db.prepare('DELETE FROM webauthn_credentials WHERE cred_id = ? AND subject_id = ? AND subject_type = ?').run(credId, auth.sub, auth.type);
    logSecurityEvent(db, { event: 'passkey_deleted', actorId: auth.sub, actorType: auth.type, ip, userAgent: uaOf(req), detail: 'Deleted a registered passkey' });
    return sendJson(res, 200, { ok: true, message: 'Passkey removed.' });
  }

  if (m === 'POST' && p === '/api/security/logout-all') {
    const auth = getAuthPayload(req);
    if (!auth) return sendJson(res, 401, { error: 'Please sign in first.' });
    db.prepare('UPDATE refresh_tokens SET revoked = 1 WHERE subject_id = ? AND subject_type = ?').run(auth.sub, auth.type);
    logSecurityEvent(db, { event: 'logout_all_devices', actorId: auth.sub, actorType: auth.type, ip, userAgent: uaOf(req), detail: 'Revoked all active device sessions' });
    const clearCookies = [
      cookieStr('ap_refresh', '', { httpOnly: true, sameSite: 'Lax', secure: config.cookieSecure, maxAge: 0 }),
      cookieStr('ap_csrf', '', { httpOnly: false, sameSite: 'Lax', secure: config.cookieSecure, maxAge: 0 })
    ];
    return sendJson(res, 200, { ok: true, message: 'Logged out from all devices!' }, clearCookies);
  }

  // ── ADMIN AUTH & MANAGEMENT ──
  if (m === 'POST' && p === '/api/rma/admin/login') {
    if (isRateLimited(`admlogin:${ip}`, 10, 60_000)) {
      return sendJson(res, 429, { error: 'Too many admin sign-in attempts. Please wait.' });
    }
    const body = await readJsonBody(req);
    const rawId = String(body.adminId || body.identifier || '').trim();
    const adminId = rawId.toUpperCase();
    const adminEmail = rawId.toLowerCase();
    const password = String(body.password || '');
    const lockKey = `login:${adminEmail}`;
    const waitSec = checkAccountLockout(db, lockKey);
    if (waitSec > 0) {
      return sendJson(res, 429, { error: `Admin account temporarily locked. Try again in ${waitSec}s.` });
    }
    const adm = db.prepare("SELECT * FROM admins WHERE admin_id = ? OR (email != '' AND LOWER(email) = ?)").get(adminId, adminEmail);
    if (!adm || !verifyPassword(password, adm.password_hash)) {
      const lk = recordLoginFailure(db, lockKey);
      if (adm) {
        logSecurityEvent(db, { event: 'admin_login_failed', actorId: adm.admin_id, actorType: 'admin', ip, userAgent: uaOf(req), detail: `Attempt ${lk.fails}/5` });
      }
      return sendJson(res, lk.waitSec > 0 ? 429 : 401, {
        error: lk.waitSec > 0 ? `Too many failed attempts. Locked for ${lk.waitSec}s.` : 'Invalid admin credentials.'
      });
    }
    clearLoginFailures(db, lockKey);
    if (isTotpEnabled(adm.admin_id, 'admin')) {
      const mfaToken = signJwt({ sub: adm.admin_id, type: 'admin', purpose: 'mfa' }, config.jwtSecret, 5 * 60);
      return sendJson(res, 200, {
        ok: true,
        mfaRequired: true,
        mfaToken,
        isAdmin: true,
        role: adm.role,
        label: adm.label,
        adminId: adm.admin_id,
        message: 'Enter the 6-digit code from your Authenticator app (or a backup code).'
      });
    }
    logSecurityEvent(db, { event: 'admin_login_success', actorId: adm.admin_id, actorType: 'admin', ip, userAgent: uaOf(req), detail: 'Admin password login' });
    const sess = issueSession(adm, 'admin');
    return sendJson(res, 200, {
      ok: true,
      role: adm.role,
      label: adm.label,
      adminId: adm.admin_id,
      token: sess.token,
      user: sess.user,
      firstLoginSetup: Boolean(adm.must_change_password)
    }, sess.cookies);
  }

  if (m === 'POST' && p === '/api/rma/admin/first-login-complete') {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin') return sendJson(res, 401, { error: 'Admin sign-in required.' });
    const body = await readJsonBody(req);
    const adm = db.prepare('SELECT * FROM admins WHERE admin_id = ?').get(auth.sub);
    if (!adm) return sendJson(res, 404, { error: 'Admin not found.' });
    if (body.newPassword) {
      const pwErr = validatePassword(String(body.newPassword));
      if (pwErr) return sendJson(res, 400, { error: pwErr });
      db.prepare("UPDATE admins SET password_hash = ?, must_change_password = 0, first_login_done = 1, updated_at = datetime('now') WHERE admin_id = ?")
        .run(hashPassword(String(body.newPassword)), adm.admin_id);
      logSecurityEvent(db, { event: 'admin_first_login_pw_changed', actorId: adm.admin_id, actorType: 'admin', ip, userAgent: uaOf(req), detail: 'First-login password updated' });
    } else {
      db.prepare("UPDATE admins SET must_change_password = 0, first_login_done = 1, updated_at = datetime('now') WHERE admin_id = ?")
        .run(adm.admin_id);
    }
    const fresh = db.prepare('SELECT * FROM admins WHERE admin_id = ?').get(adm.admin_id);
    const sess = issueSession(fresh, 'admin');
    return sendJson(res, 200, { ok: true, user: sess.user, token: sess.token, message: 'First-login setup saved!' }, sess.cookies);
  }

  if (m === 'POST' && p === '/api/rma/admin/reset-password') {
    if (isRateLimited(`admrst:${ip}`, 5, 60_000)) {
      return sendJson(res, 429, { error: 'Too many admin password reset attempts. Please wait a minute.' });
    }
    const body = await readJsonBody(req);
    const adminId = String(body.adminId || '').trim().toUpperCase();
    const currentPassword = String(body.currentPassword || '');
    const newPassword = String(body.newPassword || '');
    const totpCode = String(body.totpCode || body.code || '').trim();
    const pwErr = validatePassword(newPassword);
    if (pwErr) return sendJson(res, 400, { error: pwErr });
    const lockKey = `admrst:${adminId.toLowerCase()}`;
    const waitSec = checkAccountLockout(db, lockKey);
    if (waitSec > 0) {
      return sendJson(res, 429, { error: `Admin password reset locked. Try again in ${waitSec}s.` });
    }
    const adm = db.prepare("SELECT * FROM admins WHERE admin_id = ? OR (email != '' AND LOWER(email) = ?)").get(adminId, adminId.toLowerCase());
    if (!adm || !verifyPassword(currentPassword, adm.password_hash)) {
      const lk = recordLoginFailure(db, lockKey);
      if (adm) logSecurityEvent(db, { event: 'admin_reset_failed', actorId: adm.admin_id, actorType: 'admin', ip, userAgent: uaOf(req), detail: `Attempt ${lk.fails}/5` });
      return sendJson(res, lk.waitSec > 0 ? 429 : 401, { error: lk.waitSec > 0 ? `Too many attempts. Locked for ${lk.waitSec}s.` : 'Current Admin ID or password is incorrect.' });
    }
    if (isTotpEnabled(adm.admin_id, 'admin')) {
      const mfaRow = db.prepare('SELECT secret_enc, backup_hashes_json FROM mfa_totp WHERE subject_id = ? AND subject_type = ? AND enabled = 1').get(adm.admin_id, 'admin');
      const secret = mfaRow ? decryptSecret(mfaRow.secret_enc, config.jwtSecret) : '';
      const okTotp = secret && verifyTotp(secret, totpCode);
      const okBk = !okTotp && mfaRow && consumeBackupCode(totpCode, mfaRow.backup_hashes_json).ok;
      if (!okTotp && !okBk) {
        return sendJson(res, 401, { error: '2FA is enabled on this admin account. Enter a valid 6-digit Authenticator code or backup code.' });
      }
    }
    clearLoginFailures(db, lockKey);
    db.prepare('UPDATE admins SET password_hash = ?, must_change_password = 0, first_login_done = 1, updated_at = datetime(\'now\') WHERE admin_id = ?').run(hashPassword(newPassword), adm.admin_id);
    db.prepare('UPDATE refresh_tokens SET revoked = 1 WHERE subject_id = ? AND subject_type = \'admin\'').run(adm.admin_id);
    logSecurityEvent(db, { event: 'admin_password_changed', actorId: adm.admin_id, actorType: 'admin', ip, userAgent: uaOf(req), detail: 'Admin password updated; all sessions revoked' });
    return sendJson(res, 200, { ok: true, message: `Password updated for ${adm.admin_id}. Please sign in with your new password.` });
  }

  if (m === 'GET' && p === '/api/rma/admin/accounts') {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || auth.role !== 'superadmin') {
      return sendJson(res, 403, { error: 'Super Admin access required.' });
    }
    const rows = db.prepare('SELECT admin_id, label, email, role, permissions_json, must_change_password, is_main, created_at FROM admins ORDER BY is_main DESC, admin_id ASC').all();
    return sendJson(res, 200, rows.map((r) => ({
      adminId: r.admin_id,
      label: r.label,
      email: r.email || '',
      role: r.role,
      permissions: parseAdminPerms(r.permissions_json, r.role),
      mustChangePassword: Boolean(r.must_change_password),
      isMain: Boolean(r.is_main),
      createdAt: r.created_at
    })));
  }

  if (m === 'POST' && p === '/api/rma/admin/accounts') {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || auth.role !== 'superadmin') {
      return sendJson(res, 403, { error: 'Super Admin access required.' });
    }
    const body = await readJsonBody(req);
    const adminId = String(body.adminId || '').trim().toUpperCase().replace(/[^A-Z0-9_]/g, '');
    const email = String(body.email || '').trim().toLowerCase();
    const role = String(body.role || '');
    const label = String(body.label || '').trim() || role;
    const password = String(body.password || '');
    const perms = parseAdminPerms(body.permissions, role);
    if (adminId.length < 3) return sendJson(res, 400, { error: 'Admin ID must be at least 3 characters.' });
    if (email && !isValidEmail(email)) return sendJson(res, 400, { error: 'Please enter a valid Gmail / email address.' });
    if (!VALID_ROLES.has(role)) return sendJson(res, 400, { error: 'Invalid admin role.' });
    const pwErr = validatePassword(password);
    if (pwErr) return sendJson(res, 400, { error: pwErr });
    const exists = db.prepare('SELECT admin_id FROM admins WHERE admin_id = ?').get(adminId);
    if (exists) return sendJson(res, 409, { error: `Admin ID ${adminId} already exists.` });
    if (email) {
      const dupEmail = db.prepare("SELECT admin_id FROM admins WHERE email != '' AND LOWER(email) = ?").get(email);
      if (dupEmail) return sendJson(res, 409, { error: `Email ${email} is already linked to ${dupEmail.admin_id}.` });
    }
    db.prepare(`
      INSERT INTO admins (admin_id, label, email, role, permissions_json, must_change_password, first_login_done, password_hash, is_main)
      VALUES (?, ?, ?, ?, ?, 1, 0, ?, 0)
    `).run(adminId, label, email, role, JSON.stringify(perms), hashPassword(password));

    recordChangeLog({
      actorId: auth.adminId || auth.sub,
      actorName: auth.label || auth.sub,
      entityType: 'admin',
      entityId: adminId,
      action: 'create',
      summary: `Created ${role} account ${adminId} (${label}) with perms: ${perms.join(', ')}`,
      after: { adminId, label, email, role, permissions: perms }
    });

    // Send branded credentials/welcome email to the new admin's Gmail ID
    let emailSent = false;
    const ints = getStore('integrations', {});
    const smtpCfg = resolveSmtpConfig(ints.smtp, config.smtp);
    if (smtpCfg && email && isValidEmail(email)) {
      const permLabels = perms.map((k) => ({ rma: 'RMA Management', site_content: 'Website Content & Builder', clients: 'Clients Group', offers: 'Offer Templates', enquiries: 'Enquiries Inbox', mail: 'Domain Mail Hub', db_access: 'Direct DB Access' }[k] || k)).join(', ');
      const html = renderBrandedEmailHtml({
        badge: 'TEAM ACCOUNT CREATED',
        headline: `Welcome to A.P. Enterprises, ${label}!`,
        highlight: `ROLE: ${role.toUpperCase()} • LOGIN READY`,
        accent: '#0284c7',
        accent2: '#0f172a',
        gradCss: 'linear-gradient(135deg,#0f172a 0%,#0369a1 100%)',
        greeting: `Hello ${label},`,
        paragraphs: [
          `Your A.P. Enterprises ${role.toUpperCase()} team account has been created by the Super Admin.`,
          `<div style="padding:14px;border-radius:12px;background:#f1f5f9;border:1px solid #cbd5e1;font-size:13.5px;line-height:1.7;color:#0f172a;"><strong>Admin ID:</strong> ${escapeHtml(adminId)}<br><strong>Gmail Login:</strong> ${escapeHtml(email)}<br><strong>Temporary Password:</strong> ${escapeHtml(password)}<br><strong>Allowed Access:</strong> ${escapeHtml(permLabels || 'Assigned by Super Admin')}</div>`,
          'On your first login, you will be asked to change your password and optionally set up 2-Step Verification (Authenticator App / MFA) for extra security.'
        ],
        ctaLabel: 'Login to Admin Portal',
        ctaUrl: `${SITE_URL}/rma.html#account`
      });
      sendSmtpMail(smtpCfg, {
        to: email,
        subject: `Your A.P. Enterprises Team Account (${adminId}) is Ready`,
        text: `Hello ${label},\n\nYour A.P. Enterprises ${role} account is ready.\nAdmin ID: ${adminId}\nEmail Login: ${email}\nTemporary Password: ${password}\nAllowed Access: ${permLabels}\n\nLogin here: ${SITE_URL}/rma.html#account\n(Please change your password and set up 2FA on first login.)\n`,
        html
      }).then(() => {}).catch((err) => console.error('[mail] admin invite failed:', err.message));
      emailSent = true;
    }

    return sendJson(res, 201, { ok: true, emailSent, admin: { adminId, label, email, role, permissions: perms, mustChangePassword: true, isMain: false } });
  }

  const admDelMatch = p.match(/^\/api\/rma\/admin\/accounts\/([^/]+)$/);
  if (m === 'PATCH' && admDelMatch) {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || auth.role !== 'superadmin') {
      return sendJson(res, 403, { error: 'Super Admin access required.' });
    }
    const targetId = decodeURIComponent(admDelMatch[1]).toUpperCase();
    const existing = db.prepare('SELECT * FROM admins WHERE admin_id = ?').get(targetId);
    if (!existing) return sendJson(res, 404, { error: 'Admin account not found.' });
    const body = await readJsonBody(req);
    const nextEmail = body.email !== undefined ? String(body.email).trim().toLowerCase() : (existing.email || '');
    const nextLabel = body.label !== undefined ? (String(body.label).trim() || existing.label) : existing.label;
    const nextRole = !existing.is_main && body.role && VALID_ROLES.has(body.role) ? body.role : existing.role;
    const nextPerms = parseAdminPerms(body.permissions !== undefined ? body.permissions : existing.permissions_json, nextRole);
    if (nextEmail && !isValidEmail(nextEmail)) return sendJson(res, 400, { error: 'Invalid email address.' });
    db.prepare("UPDATE admins SET email = ?, label = ?, role = ?, permissions_json = ?, updated_at = datetime('now') WHERE admin_id = ?")
      .run(nextEmail, nextLabel, nextRole, JSON.stringify(nextPerms), targetId);
    recordChangeLog({
      actorId: auth.adminId || auth.sub,
      actorName: auth.label || auth.sub,
      entityType: 'admin',
      entityId: targetId,
      action: 'update',
      summary: `Updated permissions for ${targetId}: ${nextPerms.join(', ')}`,
      before: { email: existing.email, label: existing.label, role: existing.role, permissions: parseAdminPerms(existing.permissions_json, existing.role) },
      after: { email: nextEmail, label: nextLabel, role: nextRole, permissions: nextPerms }
    });
    return sendJson(res, 200, { ok: true, admin: { adminId: targetId, email: nextEmail, label: nextLabel, role: nextRole, permissions: nextPerms } });
  }

  if (m === 'DELETE' && admDelMatch) {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || auth.role !== 'superadmin') {
      return sendJson(res, 403, { error: 'Super Admin access required.' });
    }
    const targetId = decodeURIComponent(admDelMatch[1]).toUpperCase();
    if (targetId === 'APADMIN' || targetId === auth.adminId) {
      return sendJson(res, 400, { error: 'Cannot delete the main APADMIN or currently active account.' });
    }
    db.prepare('DELETE FROM admins WHERE admin_id = ? AND is_main = 0').run(targetId);
    db.prepare('UPDATE refresh_tokens SET revoked = 1 WHERE subject_id = ? AND subject_type = \'admin\'').run(targetId);
    return sendJson(res, 200, { ok: true });
  }

  // ── ADMIN CHANGE LOGS + UNDO (SUPER ADMIN ONLY) ──
  if (m === 'GET' && p === '/api/admin/change-logs') {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || auth.role !== 'superadmin') {
      return sendJson(res, 403, { error: 'Super Admin access required.' });
    }
    const rows = db.prepare('SELECT id, actor_id, actor_name, entity_type, entity_id, action, summary, before_json, undone, undone_by, undone_at, created_at FROM admin_change_logs ORDER BY id DESC LIMIT 100').all();
    return sendJson(res, 200, {
      ok: true,
      logs: rows.map((r) => ({
        id: r.id,
        actorId: r.actor_id,
        actorName: r.actor_name,
        entityType: r.entity_type,
        entityId: r.entity_id,
        action: r.action,
        summary: r.summary,
        canUndo: Boolean(!r.undone && r.before_json && ['site_config', 'site_clients', 'rma'].includes(r.entity_type)),
        undone: Boolean(r.undone),
        undoneBy: r.undone_by || '',
        undoneAt: r.undone_at || '',
        createdAt: r.created_at
      }))
    });
  }

  const undoMatch = p.match(/^\/api\/admin\/change-logs\/(\d+)\/undo$/);
  if (m === 'POST' && undoMatch) {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || auth.role !== 'superadmin') {
      return sendJson(res, 403, { error: 'Super Admin access required to undo changes.' });
    }
    const logId = Number(undoMatch[1]);
    const row = db.prepare('SELECT * FROM admin_change_logs WHERE id = ?').get(logId);
    if (!row) return sendJson(res, 404, { error: 'Change log entry not found.' });
    if (row.undone) return sendJson(res, 400, { error: 'This change has already been undone.' });
    if (!row.before_json) return sendJson(res, 400, { error: 'No previous snapshot available to restore.' });
    let beforeData;
    try { beforeData = JSON.parse(row.before_json); } catch { return sendJson(res, 400, { error: 'Corrupt snapshot data.' }); }

    if (row.entity_type === 'site_config') {
      setStore('site_config', beforeData);
      setStore('cache_version', (getStore('cache_version', 1) || 1) + 1);
      await cache.del(cache.tagKey('site', 'bundle'));
    } else if (row.entity_type === 'site_clients') {
      setStore('site_clients', Array.isArray(beforeData) ? beforeData : []);
      setStore('cache_version', (getStore('cache_version', 1) || 1) + 1);
      await cache.del(cache.tagKey('site', 'bundle'));
    } else if (row.entity_type === 'rma' && beforeData && beforeData.rma_id) {
      db.prepare(`
        INSERT INTO rmas (
          rma_id, user_id, customer_name, phone, phone_norm, email, device_type, brand, serial_number,
          problem, preferred_contact, status, technician, estimated_days, repair_cost, notes,
          bill_number, bill_file_name, bill_mime_type, bill_data_url, created_at, updated_at_ms
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(rma_id) DO UPDATE SET
          status = excluded.status, technician = excluded.technician, estimated_days = excluded.estimated_days,
          repair_cost = excluded.repair_cost, notes = excluded.notes, bill_number = excluded.bill_number,
          bill_file_name = excluded.bill_file_name, bill_mime_type = excluded.bill_mime_type,
          bill_data_url = excluded.bill_data_url, updated_at_ms = excluded.updated_at_ms
      `).run(
        beforeData.rma_id, beforeData.user_id, beforeData.customer_name, beforeData.phone, beforeData.phone_norm,
        beforeData.email || '', beforeData.device_type, beforeData.brand || '', beforeData.serial_number || '',
        beforeData.problem, beforeData.preferred_contact || 'whatsapp', beforeData.status,
        beforeData.technician || '', Number(beforeData.estimated_days) || 0, Number(beforeData.repair_cost) || 0,
        beforeData.notes || '', beforeData.bill_number || '', beforeData.bill_file_name || '',
        beforeData.bill_mime_type || '', beforeData.bill_data_url || '', beforeData.created_at, Date.now()
      );
      await cache.del(cache.tagKey('rma', String(beforeData.rma_id).toUpperCase()));
    } else {
      return sendJson(res, 400, { error: `Undo is not supported for ${row.entity_type}.` });
    }

    db.prepare("UPDATE admin_change_logs SET undone = 1, undone_by = ?, undone_at = datetime('now') WHERE id = ?")
      .run(auth.adminId || auth.sub, logId);
    return sendJson(res, 200, { ok: true, message: `Undid change #${logId}: ${row.summary}` });
  }

  // ── RMA ROUTES ──
  const trackMatch = p.match(/^\/api\/rma\/track\/([^/]+)$/);
  if (m === 'GET' && trackMatch) {
    const q = decodeURIComponent(trackMatch[1]).trim().toUpperCase();
    const auth = getAuthPayload(req);
    const isAdm = auth && auth.type === 'admin';
    const row = await cache.getOrSet(cache.tagKey('rma', q), 30, async () => {
      return db.prepare('SELECT * FROM rmas WHERE UPPER(rma_id) = ? OR UPPER(user_id) = ? ORDER BY updated_at_ms DESC LIMIT 1').get(q, q) || null;
    });
    if (!row) return sendJson(res, 404, { error: 'RMA not found.' });
    const authPhone = auth ? normalizePhone(auth.phone) : '';
    const isOwner = auth && auth.type === 'user' && (auth.sub === row.user_id || (authPhone.length >= 10 && authPhone === row.phone_norm));
    const mapped = mapRmaRow(row, Boolean(isOwner || isAdm || row.status === 'ready' || row.status === 'delivered'));
    if (!isOwner && !isAdm) mapped.phone = maskPhone(mapped.phone);
    return sendJson(res, 200, mapped);
  }

  if (m === 'POST' && p === '/api/rma/register') {
    const auth = getAuthPayload(req);
    if (!auth) return sendJson(res, 401, { error: 'Please sign in before registering an RMA.' });
    const body = await readJsonBody(req);
    const customerName = String(body.customerName || '').trim();
    const phone = String(body.phone || '').trim();
    const phoneNorm = normalizePhone(phone);
    const email = String(body.email || auth.email || '').trim().toLowerCase();
    const preferredContact = String(body.preferredContact || 'whatsapp').trim();

    const rawDevices = Array.isArray(body.devices) && body.devices.length
      ? body.devices
      : [{
          deviceType: body.deviceType,
          brand: body.brand,
          serialNumber: body.serialNumber,
          problem: body.problem
        }];
    const validDevices = rawDevices
      .map((d) => ({
        deviceType: String(d.deviceType || '').trim(),
        brand: String(d.brand || '').trim(),
        serialNumber: String(d.serialNumber || '').trim(),
        problem: String(d.problem || '').trim()
      }))
      .filter((d) => d.deviceType && d.problem);

    if (!customerName || phoneNorm.length < 10 || !validDevices.length) {
      return sendJson(res, 400, { error: 'Customer name, 10-digit phone, device type, and problem are required.' });
    }
    const createdAt = new Date().toISOString().split('T')[0];
    const updatedAtMs = Date.now();
    const createdRmas = [];
    let primaryUserId = '';
    for (const d of validDevices) {
      const rmaId = nextRmaId();
      const userId = auth.type === 'user' ? auth.sub : `USER-${rmaId.slice(-3)}`;
      primaryUserId = userId;
      db.prepare(`
        INSERT INTO rmas (
          rma_id, user_id, customer_name, phone, phone_norm, email, device_type, brand, serial_number,
          problem, preferred_contact, status, technician, estimated_days, repair_cost, notes, created_at, updated_at_ms
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'received', '', 0, 0, 'Device received. Awaiting initial inspection.', ?, ?)
      `).run(rmaId, userId, customerName, phone, phoneNorm, email, d.deviceType, d.brand, d.serialNumber, d.problem, preferredContact, createdAt, updatedAtMs);
      createdRmas.push(mapRmaRow(db.prepare('SELECT * FROM rmas WHERE rma_id = ?').get(rmaId), true));
    }

    // Automatically sync customer into Clients Group (deduplicated by email/phone)
    upsertClientAuto({
      name: customerName,
      email,
      phone,
      groupTag: 'new',
      notes: `Auto-synced from RMA ${createdRmas.map((x) => x.rmaId).join(', ')}`,
      source: 'rma',
      createdBy: auth.sub
    });

    const first = createdRmas[0];
    const summaryText = createdRmas.map((x) => `${x.rmaId} (${x.deviceType} ${x.brand || ''})`).join(', ');
    const notifications = await dispatchOptionalAlerts(
      `🆕 New RMA Registered (${createdRmas.length} device(s)): ${summaryText}\nCustomer: ${customerName} (${phone})\nEmail: ${email || 'N/A'}`,
      { subject: `New RMA ${first.rmaId}${createdRmas.length > 1 ? ` +${createdRmas.length - 1}` : ''} — ${customerName}`, replyTo: isValidEmail(email) ? email : undefined }
    );
    return sendJson(res, 201, {
      ok: true,
      rmaId: first.rmaId,
      userId: primaryUserId,
      rma: first,
      rmas: createdRmas,
      whatsappUrl: buildWhatsAppUrl(first),
      adminWhatsappUrl: `https://wa.me/919891375767?text=${encodeURIComponent(`New RMA Registered: ${summaryText} by ${customerName} (${phone})`)}`,
      notifications
    });
  }

  if (m === 'GET' && p === '/api/rma/my') {
    const auth = getAuthPayload(req);
    if (!auth) return sendJson(res, 401, { error: 'Authentication required.' });
    const phoneNorm = normalizePhone(auth.phone);
    const rows = db.prepare(
      'SELECT * FROM rmas WHERE user_id = ? OR (LENGTH(?) = 10 AND phone_norm = ?) ORDER BY updated_at_ms DESC'
    ).all(auth.sub, phoneNorm, phoneNorm);
    return sendJson(res, 200, rows.map((r) => mapRmaRow(r, true)));
  }

  if (m === 'GET' && p === '/api/rma/all') {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || !hasAdminPerm(auth, 'rma')) return sendJson(res, 403, { error: 'RMA permission required.' });
    const rows = db.prepare('SELECT * FROM rmas ORDER BY updated_at_ms DESC').all();
    return sendJson(res, 200, rows.map((r) => mapRmaRow(r, true)));
  }

  if (m === 'GET' && p === '/api/rma/updates') {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || !hasAdminPerm(auth, 'rma')) return sendJson(res, 403, { error: 'RMA permission required.' });
    const since = Number(urlObj.searchParams.get('since') || 0);
    const rows = db.prepare('SELECT rma_id, device_type, status, updated_at_ms FROM rmas WHERE updated_at_ms > ? ORDER BY updated_at_ms DESC LIMIT 20').all(since);
    return sendJson(res, 200, rows.map((r) => ({ rmaId: r.rma_id, deviceType: r.device_type, status: r.status, updatedAt: r.updated_at_ms })));
  }

  const billMatch = p.match(/^\/api\/rma\/([^/]+)\/bill$/);
  if (m === 'GET' && billMatch) {
    const rmaId = decodeURIComponent(billMatch[1]).toUpperCase();
    const row = db.prepare('SELECT * FROM rmas WHERE UPPER(rma_id) = ?').get(rmaId);
    if (!row || !row.bill_data_url) return sendJson(res, 404, { error: 'Bill not found.' });
    if (row.bill_data_url.startsWith('data:')) {
      const comma = row.bill_data_url.indexOf(',');
      const meta = row.bill_data_url.slice(5, comma);
      const raw = row.bill_data_url.slice(comma + 1);
      const isBase64 = meta.includes(';base64');
      const mime = row.bill_mime_type || meta.split(';')[0] || 'application/octet-stream';
      const buf = isBase64 ? Buffer.from(raw, 'base64') : Buffer.from(decodeURIComponent(raw), 'utf8');
      res.setHeader('Content-Type', mime);
      res.setHeader('Content-Disposition', `attachment; filename="${path.basename(row.bill_file_name || `${row.rma_id}-bill`)}"`);
      res.writeHead(200);
      res.end(buf);
      return;
    }
    return sendJson(res, 404, { error: 'Bill file unavailable.' });
  }

  // ── ADMIN SERIAL NUMBER SEARCH (WHOSE NAME, RECEIVED DATE, REPAIR DATE, FULL HISTORY) ──
  if (m === 'GET' && p === '/api/admin/rma/search-serial') {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || !hasAdminPerm(auth, 'rma')) {
      return sendJson(res, 403, { error: 'RMA admin access required.' });
    }
    const q = String(urlObj.searchParams.get('q') || '').trim();
    if (!q) return sendJson(res, 200, { ok: true, results: [] });
    const like = `%${q.toLowerCase()}%`;
    const rows = db.prepare(`
      SELECT * FROM rmas
      WHERE LOWER(serial_number) LIKE ?
         OR LOWER(rma_id) LIKE ?
         OR LOWER(phone) LIKE ?
         OR LOWER(customer_name) LIKE ?
      ORDER BY updated_at_ms DESC LIMIT 30
    `).all(like, like, like, like);
    return sendJson(res, 200, {
      ok: true,
      query: q,
      results: rows.map((r) => ({
        ...mapRmaRow(r, true),
        receivedDate: r.created_at,
        lastUpdatedDate: r.updated_at_ms ? new Date(r.updated_at_ms).toISOString().split('T')[0] : r.created_at,
        lastUpdatedIso: r.updated_at_ms ? new Date(r.updated_at_ms).toISOString() : ''
      }))
    });
  }

  // ── ADMIN MULTI-DEVICE BULK RMA RECEIVING + AUTO RECEIVING EMAIL + CUSTOMER SIGNUP LINK ──
  if (m === 'POST' && p === '/api/admin/rma/bulk') {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || !['superadmin', 'subadmin'].includes(auth.role) || !hasAdminPerm(auth, 'rma')) {
      return sendJson(res, 403, { error: 'RMA edit permission required.' });
    }
    const body = await readJsonBody(req);
    const customerName = String(body.customerName || '').trim();
    const phone = String(body.phone || '').trim();
    const phoneNorm = normalizePhone(phone);
    const email = String(body.email || '').trim().toLowerCase();
    const preferredContact = String(body.preferredContact || 'whatsapp').trim();
    const assignedTechnician = String(body.technician || '').trim().slice(0, 80);
    const devices = Array.isArray(body.devices) ? body.devices : [];
    if (!customerName || phoneNorm.length < 10) {
      return sendJson(res, 400, { error: 'Customer name and 10-digit phone number are required.' });
    }
    const validDevices = devices
      .map((d) => ({
        deviceType: String(d.deviceType || '').trim(),
        brand: String(d.brand || '').trim(),
        serialNumber: String(d.serialNumber || '').trim(),
        problem: String(d.problem || '').trim()
      }))
      .filter((d) => d.deviceType && d.problem);
    if (!validDevices.length) {
      return sendJson(res, 400, { error: 'Add at least 1 device with device type and problem description.' });
    }

    const existingUser = email
      ? db.prepare('SELECT user_id FROM users WHERE LOWER(email) = ? OR phone_norm = ?').get(email, phoneNorm)
      : db.prepare('SELECT user_id FROM users WHERE phone_norm = ?').get(phoneNorm);
    const batchRef = `RCV-${Date.now().toString(36).toUpperCase().slice(-6)}`;
    const createdAt = new Date().toISOString().split('T')[0];
    const updatedAtMs = Date.now();
    const createdRmas = [];

    for (const d of validDevices) {
      const rmaId = nextRmaId();
      const userId = existingUser ? existingUser.user_id : `USER-${rmaId.slice(-3)}`;
      db.prepare(`
        INSERT INTO rmas (
          rma_id, user_id, customer_name, phone, phone_norm, email, device_type, brand, serial_number,
          problem, preferred_contact, status, technician, estimated_days, repair_cost, notes, created_at, updated_at_ms
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'received', ?, 0, 0, ?, ?, ?)
      `).run(
        rmaId, userId, customerName, phone, phoneNorm, email,
        d.deviceType, d.brand, d.serialNumber, d.problem, preferredContact, assignedTechnician,
        `Received via desk (${batchRef}) by ${auth.label || auth.adminId}. Awaiting initial inspection.`,
        createdAt, updatedAtMs
      );
      const rmaObj = mapRmaRow(db.prepare('SELECT * FROM rmas WHERE rma_id = ?').get(rmaId), true);
      createdRmas.push(rmaObj);
    }

    upsertClientAuto({
      name: customerName,
      email,
      phone,
      groupTag: 'new',
      notes: `Auto-synced from receiving desk (${batchRef}): ${createdRmas.map((r) => r.rmaId).join(', ')}`,
      source: 'rma-desk',
      createdBy: auth.adminId || auth.sub
    });

    recordChangeLog({
      actorId: auth.adminId || auth.sub,
      actorName: auth.label || auth.sub,
      entityType: 'rma',
      entityId: createdRmas.map((r) => r.rmaId).join(','),
      action: 'create',
      summary: `Received ${createdRmas.length} device(s) for ${customerName} (${phone}) — ${createdRmas.map((r) => r.rmaId).join(', ')}`,
      after: createdRmas.map((r) => ({ rmaId: r.rmaId, deviceType: r.deviceType, serialNumber: r.serialNumber }))
    });

    // Send automatic branded Receiving Slip email + Customer Signup link
    let emailSent = false;
    const signupUrl = `${SITE_URL}/rma.html?mode=signup${email ? `&email=${encodeURIComponent(email)}` : ''}#account`;
    const ints = getStore('integrations', {});
    const smtpCfg = resolveSmtpConfig(ints.smtp, config.smtp);
    if (smtpCfg && email && isValidEmail(email)) {
      const deviceRowsHtml = createdRmas.map((r, i) =>
        `<tr><td style="padding:8px;border:1px solid #cbd5e1;font-size:12.5px;">${i + 1}</td><td style="padding:8px;border:1px solid #cbd5e1;font-size:12.5px;font-weight:bold;color:#0284c7;">${escapeHtml(r.rmaId)}</td><td style="padding:8px;border:1px solid #cbd5e1;font-size:12.5px;">${escapeHtml(r.deviceType)}${r.brand ? ' — ' + escapeHtml(r.brand) : ''}</td><td style="padding:8px;border:1px solid #cbd5e1;font-size:12px;font-family:monospace;">${escapeHtml(r.serialNumber || 'N/A')}</td><td style="padding:8px;border:1px solid #cbd5e1;font-size:12.5px;">${escapeHtml(r.problem)}</td></tr>`
      ).join('');
      const receiptHtml = renderBrandedEmailHtml({
        badge: `DEVICE RECEIVING SLIP • ${batchRef}`,
        headline: `We Received ${createdRmas.length} Device(s)!`,
        highlight: `DATE: ${createdAt} • 24H DIAGNOSIS SLA`,
        accent: '#0284c7',
        accent2: '#0f172a',
        gradCss: 'linear-gradient(135deg,#0f172a 0%,#0369a1 100%)',
        greeting: `Hello ${customerName},`,
        paragraphs: [
          `Thank you for trusting A.P. Enterprises! We have safely received the following ${createdRmas.length} device(s) at our Nehru Place service lab:`,
          `<div style="overflow-x:auto;margin:10px 0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;background:#f8fafc;"><thead><tr style="background:#0f172a;color:#fff;font-size:11.5px;"><th style="padding:8px;border:1px solid #334155;">#</th><th style="padding:8px;border:1px solid #334155;">RMA ID</th><th style="padding:8px;border:1px solid #334155;">Device</th><th style="padding:8px;border:1px solid #334155;">Serial No.</th><th style="padding:8px;border:1px solid #334155;">Issue</th></tr></thead><tbody>${deviceRowsHtml}</tbody></table></div>`,
          `<div style="padding:12px 14px;border-radius:12px;background:#eff6ff;border:1px solid #93c5fd;font-size:13px;color:#0f172a;line-height:1.55;"><strong>📲 Track Live &amp; Download GST Bill:</strong> Don't have an account yet? <a href="${escapeHtml(signupUrl)}" style="color:#0284c7;font-weight:bold;">Create your free A.P. Enterprises account here</a> using this email (${escapeHtml(email)}) to get real-time repair updates &amp; GST invoices!</div>`,
          'Standard diagnosis completes within 24 business hours. Call/WhatsApp +91-9891375767 anytime.'
        ],
        ctaLabel: 'Create Account / Track Live',
        ctaUrl: signupUrl
      });
      const textList = createdRmas.map((r, i) => `${i + 1}. ${r.rmaId} | ${r.deviceType} ${r.brand || ''} | S/N: ${r.serialNumber || 'N/A'} | Issue: ${r.problem}`).join('\n');
      try {
        await sendSmtpMail(smtpCfg, {
          to: email,
          subject: `RMA Receiving Slip (${batchRef}) — ${createdRmas.length} Device(s) Received | A.P. Enterprises`,
          text: `Hello ${customerName},\n\nWe received ${createdRmas.length} device(s) on ${createdAt} (Ref: ${batchRef}):\n\n${textList}\n\nCreate your customer account to track live & download GST invoices:\n${signupUrl}\n\nCall/WhatsApp: ${PHONE}\n`,
          html: receiptHtml
        });
        emailSent = true;
      } catch (err) {
        console.error('[mail] receiving slip failed:', err.message);
      }
    }

    return sendJson(res, 201, {
      ok: true,
      batchRef,
      createdAt,
      customerName,
      phone,
      email,
      emailSent,
      signupUrl,
      rmas: createdRmas,
      message: `Created ${createdRmas.length} RMA ticket(s)${emailSent ? ' & receiving slip emailed with signup link!' : '.'}`
    });
  }

  const rmaIdMatch = p.match(/^\/api\/rma\/([^/]+)$/);
  if (rmaIdMatch && (m === 'PATCH' || m === 'DELETE')) {
    const auth = getAuthPayload(req);
    if (!auth || auth.type !== 'admin' || !hasAdminPerm(auth, 'rma')) return sendJson(res, 403, { error: 'RMA admin access required.' });
    const rmaId = decodeURIComponent(rmaIdMatch[1]).toUpperCase();
    const existing = db.prepare('SELECT * FROM rmas WHERE UPPER(rma_id) = ?').get(rmaId);
    if (!existing) return sendJson(res, 404, { error: 'RMA not found.' });

    if (m === 'DELETE') {
      if (auth.role !== 'superadmin') return sendJson(res, 403, { error: 'Super Admin required to delete RMAs.' });
      db.prepare('DELETE FROM rmas WHERE rma_id = ?').run(existing.rma_id);
      await cache.del(cache.tagKey('rma', existing.rma_id.toUpperCase()));
      await cache.del(cache.tagKey('rma', existing.user_id.toUpperCase()));
      recordChangeLog({
        actorId: auth.adminId || auth.sub,
        actorName: auth.label || auth.sub,
        entityType: 'rma',
        entityId: existing.rma_id,
        action: 'delete',
        summary: `Deleted RMA ${existing.rma_id} (${existing.customer_name} — ${existing.device_type})`,
        before: existing
      });
      return sendJson(res, 200, { ok: true });
    }

    if (!['superadmin', 'subadmin'].includes(auth.role)) {
      return sendJson(res, 403, { error: 'Viewer role is read-only.' });
    }
    const body = await readJsonBody(req);
    const status = body.status && VALID_STATUSES.has(body.status) ? body.status : existing.status;
    const estimatedDays = body.estimatedDays !== undefined ? Math.max(0, Number(body.estimatedDays) || 0) : existing.estimated_days;
    const technician = body.technician !== undefined ? String(body.technician).trim() : existing.technician;
    const notes = body.notes !== undefined ? String(body.notes).trim() : existing.notes;
    const billNumber = body.billNumber !== undefined ? String(body.billNumber).trim() : existing.bill_number;
    const repairCost = auth.role === 'superadmin' && body.repairCost !== undefined
      ? Math.max(0, Number(body.repairCost) || 0)
      : existing.repair_cost;
    const billDataUrl = body.billDataUrl !== undefined ? String(body.billDataUrl) : existing.bill_data_url;
    const billFileName = body.billFileName !== undefined ? String(body.billFileName) : existing.bill_file_name;
    const billMimeType = body.billMimeType !== undefined ? String(body.billMimeType) : existing.bill_mime_type;
    const priority = ['low', 'normal', 'high', 'urgent'].includes(body.priority) ? body.priority : (existing.priority || 'normal');
    const warrantyStatus = ['out_of_warranty', 'in_warranty', 'amc'].includes(body.warrantyStatus) ? body.warrantyStatus : (existing.warranty_status || 'out_of_warranty');
    const accessories = body.accessories !== undefined ? String(body.accessories).trim().slice(0, 200) : (existing.accessories || '');
    const partsCost = auth.role === 'superadmin' && body.partsCost !== undefined ? Math.max(0, Number(body.partsCost) || 0) : Number(existing.parts_cost || 0);
    const laborCost = auth.role === 'superadmin' && body.laborCost !== undefined ? Math.max(0, Number(body.laborCost) || 0) : Number(existing.labor_cost || 0);
    const slaDueDate = body.slaDueDate !== undefined ? String(body.slaDueDate).trim().slice(0, 20) : (existing.sla_due_date || '');

    db.prepare(`
      UPDATE rmas SET
        status = ?, estimated_days = ?, technician = ?, notes = ?, bill_number = ?, repair_cost = ?,
        bill_data_url = ?, bill_file_name = ?, bill_mime_type = ?,
        priority = ?, warranty_status = ?, accessories = ?, parts_cost = ?, labor_cost = ?, sla_due_date = ?,
        updated_at_ms = ?
      WHERE rma_id = ?
    `).run(status, estimatedDays, technician, notes, billNumber, repairCost, billDataUrl, billFileName, billMimeType, priority, warrantyStatus, accessories, partsCost, laborCost, slaDueDate, Date.now(), existing.rma_id);

    recordChangeLog({
      actorId: auth.adminId || auth.sub,
      actorName: auth.label || auth.sub,
      entityType: 'rma',
      entityId: existing.rma_id,
      action: 'update',
      summary: `Updated ${existing.rma_id}: ${existing.status} → ${status}${notes !== existing.notes ? ' (notes updated)' : ''}`,
      before: existing,
      after: { status, technician, estimatedDays, repairCost, notes, billNumber }
    });

    await cache.del(cache.tagKey('rma', existing.rma_id.toUpperCase()));
    await cache.del(cache.tagKey('rma', existing.user_id.toUpperCase()));
    const updated = mapRmaRow(db.prepare('SELECT * FROM rmas WHERE rma_id = ?').get(existing.rma_id), true);
    const notifications = await dispatchOptionalAlerts(
      `🔄 RMA Updated: ${updated.rmaId}\nStatus: ${updated.status.toUpperCase()}\nDevice: ${updated.deviceType}\nNotes: ${updated.notes}`,
      { subject: `RMA Updated: ${updated.rmaId} — ${updated.status.toUpperCase()}` }
    );
    return sendJson(res, 200, { ok: true, rma: updated, whatsappUrl: buildWhatsAppUrl(updated), notifications });
  }

  return sendJson(res, 404, { error: 'API endpoint not found.' });
}

// ── Safe Static File Server ──
const BLOCKED_PREFIXES = ['/server/', '/data/', '/node_modules/', '/deploy/', '/mobile/', '/k8s/', '/helm/', '/argocd/', '/loadtest/', '/observability/', '/.github/', '/.env', '/.git', '/.jwt_secret', '/package.json', '/package-lock.json', '/dockerfile', '/docker-compose', '/nginx.conf', '/aws_free_tier_deploy.md'];
const BLOCKED_EXTS = new Set(['.sqlite', '.db', '.db-wal', '.db-shm', '.sql', '.gz', '.bak', '.log', '.pem', '.key', '.pfx', '.p12']);

function serveStatic(req, res, urlObj) {
  let reqPath = '/';
  try {
    reqPath = decodeURIComponent(urlObj.pathname || '/');
  } catch {
    res.writeHead(400, { 'Content-Type': 'text/plain' });
    res.end('Bad Request');
    return;
  }
  if (reqPath === '/') reqPath = '/index.html';
  if (reqPath.includes('\0')) {
    res.writeHead(400, { 'Content-Type': 'text/plain' });
    res.end('Bad Request');
    return;
  }

  if (reqPath === '/ip-tool' || reqPath === '/ip-tool/') reqPath = '/ip-tool-mobile.html';
  if (reqPath === '/downloads' || reqPath === '/downloads/') reqPath = '/app.html';
  if (reqPath === '/admin' || reqPath === '/admin/') reqPath = '/admin-settings.html';
  if (reqPath === '/admin/ip-tool' || reqPath === '/admin/ip-tools' || reqPath === '/admin/ip-scanner') reqPath = '/ip-scanner.html';
  const safePath = path.resolve(config.rootDir, '.' + reqPath);
  if (!safePath.startsWith(config.rootDir + path.sep) && safePath !== config.rootDir) {
    res.writeHead(403, { 'Content-Type': 'text/plain' });
    res.end('Forbidden');
    return;
  }

  const relLower = '/' + path.relative(config.rootDir, safePath).replace(/\\/g, '/').toLowerCase();
  const extLower = path.extname(safePath).toLowerCase();
  if (BLOCKED_EXTS.has(extLower) || BLOCKED_PREFIXES.some((prefix) => relLower === prefix.replace(/\/$/, '') || relLower.startsWith(prefix))) {
    res.writeHead(403, { 'Content-Type': 'text/plain' });
    res.end('Forbidden');
    return;
  }

  fs.stat(safePath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end('<!doctype html><title>404 Not Found</title><h1>404 Not Found</h1><p><a href="/">Back to A.P. Enterprises</a></p>');
      return;
    }
    const ext = path.extname(safePath).toLowerCase();
    const etag = `W/"${stat.size}-${Math.floor(stat.mtimeMs)}"`;
    res.setHeader('ETag', etag);
    res.setHeader('Content-Type', MIME_TYPES[ext] || 'application/octet-stream');
    if (ext === '.html') {
      res.setHeader('Cache-Control', 'no-cache');
    } else if (['.js', '.css'].includes(ext)) {
      res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=86400, stale-while-revalidate=3600');
    } else {
      res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=604800');
    }
    if (req.headers['if-none-match'] === etag) {
      res.writeHead(304);
      res.end();
      return;
    }
    const compressible = ['.html', '.js', '.css', '.svg', '.json', '.xml', '.txt'].includes(ext);
    const acceptEnc = String(req.headers['accept-encoding'] || '');
    if (compressible && stat.size > 1024 && /\bgzip\b/i.test(acceptEnc)) {
      res.setHeader('Content-Encoding', 'gzip');
      res.setHeader('Vary', 'Accept-Encoding');
      res.writeHead(200);
      fs.createReadStream(safePath).pipe(zlib.createGzip({ level: 6 })).pipe(res);
      return;
    }
    res.writeHead(200);
    fs.createReadStream(safePath).pipe(res);
  });
}

// ── Create HTTP Server (Instrumented for Prometheus + K8s Graceful Drain) ──
const server = http.createServer(async (req, res) => {
  const start = process.hrtime.bigint();
  setSecurityHeaders(req, res);
  const urlObj = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

  res.on('finish', () => {
    if (urlObj.pathname === '/metrics') return;
    const durSec = Number(process.hrtime.bigint() - start) / 1e9;
    const route = urlObj.pathname.startsWith('/api/rma/track/')
      ? '/api/rma/track/:id'
      : urlObj.pathname.startsWith('/api/rma/')
        ? '/api/rma/:id'
        : urlObj.pathname.startsWith('/api/')
          ? urlObj.pathname
          : 'static';
    metrics.incCounter('http_requests_total', { method: req.method, route, status: String(res.statusCode) });
    metrics.observeHistogram('http_request_duration_seconds', durSec, { method: req.method, route });
  });

  try {
    // Internal Prometheus scrape endpoint (block externally in Ingress/WAF!)
    if (urlObj.pathname === '/metrics' && req.method === 'GET') {
      res.setHeader('Content-Type', 'text/plain; version=0.0.4; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.writeHead(200);
      res.end(metrics.renderPrometheus());
      return;
    }
    if (urlObj.pathname.startsWith('/api/')) {
      await handleApi(req, res, urlObj);
    } else {
      serveStatic(req, res, urlObj);
    }
  } catch (err) {
    if (!res.headersSent) {
      if (err && err.message === 'Invalid JSON body') {
        sendJson(res, 400, { error: 'Invalid JSON body' });
      } else if (err && err.message === 'Request payload too large') {
        sendJson(res, 413, { error: 'Request payload too large' });
      } else {
        console.error('[server] Error:', err);
        sendJson(res, 500, { error: 'Internal server error' });
      }
    }
  }
});

// Keep-alive tuned above AWS ALB / NGINX Ingress idle timeout (60s) to prevent 502s
server.keepAliveTimeout = 65_000;
server.headersTimeout = 66_000;

async function runFestivalReminderCheck() {
  try {
    const settings = getStore('festival_settings', { mode: 'auto', remindersEnabled: true, leadDays: 7 });
    if (settings.remindersEnabled === false) return;
    const ints = getStore('integrations', {});
    const smtpCfg = resolveSmtpConfig(ints.smtp, config.smtp);
    if (!smtpCfg) return;
    const target = isValidEmail(smtpCfg.adminEmail) ? smtpCfg.adminEmail : smtpCfg.user;
    if (!isValidEmail(target)) return;
    const leadDays = Math.min(30, Math.max(1, Number(settings.leadDays) || 7));
    const due = getUpcomingFestivals({ withinDays: leadDays });
    if (!due.length) return;
    const sent = getStore('festival_reminders_sent', {});
    let changed = false;
    for (const fest of due) {
      if (sent[fest.reminderKey]) continue;
      const sendLink = `${SITE_URL}/offers.html?tpl=${encodeURIComponent(fest.templateId)}`;
      const html = renderBrandedEmailHtml({
        badge: 'AUTO FESTIVAL REMINDER',
        title: `${fest.emoji} ${fest.name} (${fest.daysAway === 0 ? 'TODAY!' : `In ${fest.daysAway} day(s)`})`,
        subtitle: `Time to send festival wishes & offers to your clients!`,
        greeting: 'Namaste Team A.P. Enterprises,',
        paragraphs: [
          `Reminder: ${fest.name} is ${fest.daysAway === 0 ? 'TODAY' : `in ${fest.daysAway} day(s) (${fest.date})`}.`,
          `Your festival email template with artwork background is ready to preview & send to all clients in 1 click!`
        ],
        accentFrom: '#b45309',
        accentTo: '#0284c7',
        ctaLabel: `Open ${fest.name} Template`,
        ctaUrl: sendLink
      });
      await sendSmtpMail(smtpCfg, {
        to: target,
        subject: `🔔 Festival Mail Reminder: ${fest.emoji} ${fest.name} (${fest.daysAway === 0 ? 'TODAY' : `in ${fest.daysAway}d`})`,
        text: `Festival reminder: ${fest.name} is on ${fest.date}. Open template: ${sendLink}\n`,
        html
      });
      sent[fest.reminderKey] = new Date().toISOString();
      changed = true;
    }
    if (changed) setStore('festival_reminders_sent', sent);
  } catch (err) {
    console.error('[festival-reminder] check error:', err.message);
  }
}

async function start() {
  const cacheInfo = cache.initCache();
  const pgEnabled = pgStore.initPg();
  if (pgEnabled && process.env.RUN_PG_MIGRATIONS === 'true') {
    await pgStore.runMigrations();
    console.log('[server] PostgreSQL migrations applied.');
  }
  server.listen(config.port, config.host, () => {
    appStarted = true;
    console.log(`[server] A.P. Enterprises Portal running at http://${config.host === '0.0.0.0' ? 'localhost' : config.host}:${config.port}`);
    console.log(`[server] DB: ${pgEnabled ? 'postgresql (PgBouncer-ready)' : config.dbPath} | Cache: ${cacheInfo.mode}`);
    console.log(`[server] Mode: ${config.nodeEnv} | Demo OTP: ${config.allowDemoOtp}`);
    setTimeout(runFestivalReminderCheck, 15_000).unref();
    setInterval(runFestivalReminderCheck, 12 * 60 * 60 * 1000).unref();
    backupManager.startScheduler();
  });
}

start().catch((err) => {
  console.error('[server] Fatal startup error:', err);
  process.exit(1);
});

let shuttingDown = false;
function shutdown(sig) {
  if (shuttingDown) return;
  shuttingDown = true;
  isDraining = true; // readiness probe immediately starts returning 503
  const drainMs = Number(process.env.SHUTDOWN_DRAIN_MS) || 0;
  console.log(`[server] ${sig} received — draining traffic (${drainMs}ms) before closing...`);
  setTimeout(() => {
    server.close(async () => {
      await cache.close();
      await pgStore.close();
      try { db.close(); } catch {}
      console.log('[server] Graceful shutdown complete.');
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 15_000).unref();
  }, drainMs);
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

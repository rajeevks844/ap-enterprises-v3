const crypto = require('node:crypto');
const { sha256, timingSafeMatch } = require('./crypto');

// ── AES-256-GCM Secret Encryption (for TOTP secrets at rest) ──
function deriveEncKey(masterSecret) {
  return crypto.createHash('sha256').update(`ap-mfa-enc-v1:${String(masterSecret)}`).digest();
}

function encryptSecret(plaintext, masterSecret) {
  const key = deriveEncKey(masterSecret);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ct = Buffer.concat([cipher.update(String(plaintext), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString('base64')}:${tag.toString('base64')}:${ct.toString('base64')}`;
}

function decryptSecret(encoded, masterSecret) {
  const parts = String(encoded || '').split(':');
  if (parts.length !== 4 || parts[0] !== 'v1') {
    throw new Error('Invalid encrypted secret format');
  }
  const key = deriveEncKey(masterSecret);
  const iv = Buffer.from(parts[1], 'base64');
  const tag = Buffer.from(parts[2], 'base64');
  const ct = Buffer.from(parts[3], 'base64');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ct), decipher.final()]).toString('utf8');
}

// ── RFC 4648 Base32 ──
const B32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function base32Encode(buf) {
  const bytes = Buffer.isBuffer(buf) ? buf : Buffer.from(buf);
  let bits = 0;
  let value = 0;
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    value = (value << 8) | bytes[i];
    bits += 8;
    while (bits >= 5) {
      out += B32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    out += B32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return out;
}

function base32Decode(str) {
  const clean = String(str || '').toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const out = [];
  for (let i = 0; i < clean.length; i++) {
    const idx = B32_ALPHABET.indexOf(clean[i]);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

// ── RFC 6238 TOTP (SHA-1, 6 digits, 30s period — universal for Google/MS Authenticator & Authy) ──
function generateTotpSecret(bytes = 20) {
  return base32Encode(crypto.randomBytes(bytes));
}

function computeTotp(base32Secret, timeMs = Date.now(), stepSec = 30, digits = 6, counterOverride = null) {
  const key = base32Decode(base32Secret);
  const counter = counterOverride !== null ? BigInt(counterOverride) : BigInt(Math.floor(timeMs / 1000 / stepSec));
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeBigUInt64BE(counter);
  const hmac = crypto.createHmac('sha1', key).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(code % 10 ** digits).padStart(digits, '0');
}

function verifyTotp(base32Secret, token, windowSteps = 1, timeMs = Date.now()) {
  const clean = String(token || '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(clean)) return false;
  const baseCounter = Math.floor(timeMs / 1000 / 30);
  for (let delta = -windowSteps; delta <= windowSteps; delta++) {
    const expected = computeTotp(base32Secret, timeMs, 30, 6, baseCounter + delta);
    if (timingSafeMatch(clean, expected)) return true;
  }
  return false;
}

function buildOtpAuthUri({ secret, accountName, issuer = 'A.P. Enterprises' }) {
  const label = `${encodeURIComponent(issuer)}:${encodeURIComponent(accountName)}`;
  const params = new URLSearchParams({
    secret,
    issuer,
    algorithm: 'SHA1',
    digits: '6',
    period: '30'
  });
  return `otpauth://totp/${label}?${params.toString()}`;
}

// ── Single-Use Backup Recovery Codes ──
const BACKUP_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateBackupCodes(count = 8) {
  const plain = [];
  const hashes = [];
  for (let i = 0; i < count; i++) {
    let raw = '';
    for (let j = 0; j < 8; j++) {
      raw += BACKUP_ALPHABET[crypto.randomInt(0, BACKUP_ALPHABET.length)];
    }
    const formatted = `${raw.slice(0, 4)}-${raw.slice(4)}`;
    plain.push(formatted);
    hashes.push(hashBackupCode(formatted));
  }
  return { plain, hashes };
}

function normalizeBackupCode(code) {
  return String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function hashBackupCode(code) {
  return sha256(`ap-backup-v1:${normalizeBackupCode(code)}`);
}

function consumeBackupCode(code, hashesJson) {
  const norm = normalizeBackupCode(code);
  if (norm.length !== 8) return { ok: false, remainingJson: hashesJson };
  let hashes = [];
  try {
    hashes = JSON.parse(hashesJson || '[]');
  } catch {
    hashes = [];
  }
  const candidate = sha256(`ap-backup-v1:${norm}`);
  const idx = hashes.findIndex((h) => timingSafeMatch(candidate, h));
  if (idx < 0) return { ok: false, remainingJson: JSON.stringify(hashes) };
  hashes.splice(idx, 1);
  return { ok: true, remainingJson: JSON.stringify(hashes), remaining: hashes.length };
}

// ── Base64URL Buffer Helpers ──
function bufToBase64Url(buf) {
  return Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBuf(str) {
  let b64 = String(str || '').replace(/-/g, '+').replace(/_/g, '/');
  while (b64.length % 4) b64 += '=';
  return Buffer.from(b64, 'base64');
}

// ── Minimal Zero-Dependency CBOR Decoder (RFC 8949 subset for WebAuthn/COSE) ──
function decodeCborItem(buf, offset) {
  if (offset >= buf.length) throw new Error('CBOR unexpected EOF');
  const initial = buf[offset++];
  const major = initial >>> 5;
  const info = initial & 0x1f;

  function readLength() {
    if (info < 24) return info;
    if (info === 24) {
      if (offset + 1 > buf.length) throw new Error('CBOR truncated uint8');
      return buf[offset++];
    }
    if (info === 25) {
      if (offset + 2 > buf.length) throw new Error('CBOR truncated uint16');
      const v = buf.readUInt16BE(offset);
      offset += 2;
      return v;
    }
    if (info === 26) {
      if (offset + 4 > buf.length) throw new Error('CBOR truncated uint32');
      const v = buf.readUInt32BE(offset);
      offset += 4;
      return v;
    }
    if (info === 27) {
      if (offset + 8 > buf.length) throw new Error('CBOR truncated uint64');
      const v = Number(buf.readBigUInt64BE(offset));
      offset += 8;
      return v;
    }
    throw new Error(`CBOR unsupported length info: ${info}`);
  }

  if (major === 0) return { value: readLength(), offset };
  if (major === 1) return { value: -1 - readLength(), offset };
  if (major === 2) {
    const len = readLength();
    if (offset + len > buf.length) throw new Error('CBOR truncated bstr');
    const value = buf.subarray(offset, offset + len);
    return { value, offset: offset + len };
  }
  if (major === 3) {
    const len = readLength();
    if (offset + len > buf.length) throw new Error('CBOR truncated tstr');
    const value = buf.subarray(offset, offset + len).toString('utf8');
    return { value, offset: offset + len };
  }
  if (major === 4) {
    const len = readLength();
    const arr = [];
    for (let i = 0; i < len; i++) {
      const item = decodeCborItem(buf, offset);
      arr.push(item.value);
      offset = item.offset;
    }
    return { value: arr, offset };
  }
  if (major === 5) {
    const len = readLength();
    const map = new Map();
    for (let i = 0; i < len; i++) {
      const k = decodeCborItem(buf, offset);
      const v = decodeCborItem(buf, k.offset);
      map.set(k.value, v.value);
      offset = v.offset;
    }
    return { value: map, offset };
  }
  if (major === 7) {
    if (info === 20) return { value: false, offset };
    if (info === 21) return { value: true, offset };
    if (info === 22) return { value: null, offset };
    if (info === 23) return { value: undefined, offset };
  }
  throw new Error(`CBOR unsupported major type: ${major}`);
}

function decodeCbor(buf) {
  return decodeCborItem(Buffer.isBuffer(buf) ? buf : Buffer.from(buf), 0).value;
}

// ── COSE Public Key → Node.js KeyObject / SPKI PEM (ES256 -7 & RS256 -257) ──
function coseToSpkiPem(coseMap) {
  if (!(coseMap instanceof Map)) throw new Error('Invalid COSE key map');
  const kty = coseMap.get(1);
  const alg = coseMap.get(3);

  // EC2 (P-256) / ES256 (-7)
  if (kty === 2 && alg === -7) {
    const crv = coseMap.get(-1);
    const x = coseMap.get(-2);
    const y = coseMap.get(-3);
    if (crv !== 1 || !Buffer.isBuffer(x) || !Buffer.isBuffer(y)) {
      throw new Error('Only P-256 EC2 keys are supported for ES256');
    }
    const jwk = {
      kty: 'EC',
      crv: 'P-256',
      x: bufToBase64Url(x),
      y: bufToBase64Url(y)
    };
    const keyObj = crypto.createPublicKey({ key: jwk, format: 'jwk' });
    return { alg: -7, spkiPem: keyObj.export({ type: 'spki', format: 'pem' }) };
  }

  // RSA / RS256 (-257)
  if (kty === 3 && alg === -257) {
    const n = coseMap.get(-1);
    const e = coseMap.get(-2);
    if (!Buffer.isBuffer(n) || !Buffer.isBuffer(e)) {
      throw new Error('Invalid RSA COSE key');
    }
    const jwk = {
      kty: 'RSA',
      n: bufToBase64Url(n),
      e: bufToBase64Url(e)
    };
    const keyObj = crypto.createPublicKey({ key: jwk, format: 'jwk' });
    return { alg: -257, spkiPem: keyObj.export({ type: 'spki', format: 'pem' }) };
  }

  throw new Error(`Unsupported WebAuthn key algorithm (kty=${kty}, alg=${alg}). Use ES256 or RS256.`);
}

function parseAuthenticatorData(authData) {
  const buf = Buffer.isBuffer(authData) ? authData : Buffer.from(authData);
  if (buf.length < 37) throw new Error('Invalid authenticatorData length');
  const rpIdHash = buf.subarray(0, 32);
  const flags = buf[32];
  const userPresent = Boolean(flags & 0x01);
  const userVerified = Boolean(flags & 0x04);
  const attestedDataIncluded = Boolean(flags & 0x40);
  const signCount = buf.readUInt32BE(33);

  let credIdBuf = null;
  let coseKeyMap = null;
  if (attestedDataIncluded) {
    if (buf.length < 55) throw new Error('Truncated attested credential data');
    const credIdLen = buf.readUInt16BE(53);
    const credStart = 55;
    const credEnd = credStart + credIdLen;
    if (credEnd > buf.length) throw new Error('Truncated credential ID');
    credIdBuf = buf.subarray(credStart, credEnd);
    coseKeyMap = decodeCbor(buf.subarray(credEnd));
  }

  return { rpIdHash, flags, userPresent, userVerified, attestedDataIncluded, signCount, credIdBuf, coseKeyMap };
}

function verifyOriginAndChallenge(clientDataJSONB64, expectedType, expectedChallenge, allowedOrigins) {
  const clientDataBuf = base64UrlToBuf(clientDataJSONB64);
  let clientData;
  try {
    clientData = JSON.parse(clientDataBuf.toString('utf8'));
  } catch {
    throw new Error('Malformed clientDataJSON');
  }
  if (clientData.type !== expectedType) {
    throw new Error(`Unexpected WebAuthn ceremony type: ${clientData.type}`);
  }
  if (!timingSafeMatch(clientData.challenge, expectedChallenge)) {
    throw new Error('Challenge mismatch or expired');
  }
  if (!allowedOrigins.includes(clientData.origin)) {
    throw new Error(`Origin ${clientData.origin} is not allowed for this site`);
  }
  return clientDataBuf;
}

function verifyRegistrationResponse({ response, expectedChallenge, expectedRpId, allowedOrigins }) {
  if (!response || !response.clientDataJSON || !response.attestationObject) {
    throw new Error('Missing WebAuthn registration payload');
  }
  verifyOriginAndChallenge(response.clientDataJSON, 'webauthn.create', expectedChallenge, allowedOrigins);
  const attestation = decodeCbor(base64UrlToBuf(response.attestationObject));
  if (!(attestation instanceof Map) || !attestation.has('authData')) {
    throw new Error('Invalid attestationObject');
  }
  const authData = parseAuthenticatorData(attestation.get('authData'));
  const expectedRpHash = crypto.createHash('sha256').update(expectedRpId).digest();
  if (!crypto.timingSafeEqual(authData.rpIdHash, expectedRpHash)) {
    throw new Error('RP ID hash mismatch');
  }
  if (!authData.userPresent) {
    throw new Error('User presence check failed');
  }
  if (!authData.credIdBuf || !authData.coseKeyMap) {
    throw new Error('No attested credential key found');
  }
  const { alg, spkiPem } = coseToSpkiPem(authData.coseKeyMap);
  return {
    credId: bufToBase64Url(authData.credIdBuf),
    publicKeySpki: spkiPem,
    alg,
    counter: authData.signCount,
    transports: Array.isArray(response.transports) ? response.transports.slice(0, 6).map(String) : []
  };
}

function verifyAuthenticationResponse({ response, expectedChallenge, expectedRpId, allowedOrigins, publicKeySpki, alg, storedCounter }) {
  if (!response || !response.clientDataJSON || !response.authenticatorData || !response.signature) {
    throw new Error('Missing WebAuthn assertion payload');
  }
  const clientDataBuf = verifyOriginAndChallenge(response.clientDataJSON, 'webauthn.get', expectedChallenge, allowedOrigins);
  const authDataBuf = base64UrlToBuf(response.authenticatorData);
  const authData = parseAuthenticatorData(authDataBuf);

  const expectedRpHash = crypto.createHash('sha256').update(expectedRpId).digest();
  if (!crypto.timingSafeEqual(authData.rpIdHash, expectedRpHash)) {
    throw new Error('RP ID hash mismatch');
  }
  if (!authData.userPresent) {
    throw new Error('User presence verification failed');
  }

  const clientDataHash = crypto.createHash('sha256').update(clientDataBuf).digest();
  const signedData = Buffer.concat([authDataBuf, clientDataHash]);
  const signature = base64UrlToBuf(response.signature);
  const keyObj = crypto.createPublicKey(publicKeySpki);

  const verified = alg === -7
    ? crypto.verify('sha256', signedData, { key: keyObj, dsaEncoding: 'der' }, signature)
    : crypto.verify('sha256', signedData, keyObj, signature);

  if (!verified) {
    throw new Error('Passkey signature verification failed');
  }

  if ((storedCounter > 0 || authData.signCount > 0) && authData.signCount <= storedCounter) {
    throw new Error('Passkey counter anomaly detected (possible cloned authenticator)');
  }

  return { ok: true, newCounter: authData.signCount };
}

// ── Audit Logging & Persistent Failed-Login Lockout ──
function logSecurityEvent(db, { event, actorId = '', actorType = '', ip = '', userAgent = '', detail = '' }) {
  try {
    db.prepare(`
      INSERT INTO security_audit_logs (event, actor_id, actor_type, ip, user_agent, detail)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      String(event).slice(0, 64),
      String(actorId).slice(0, 64),
      String(actorType).slice(0, 16),
      String(ip).slice(0, 64),
      String(userAgent).slice(0, 180),
      String(detail).slice(0, 260)
    );
  } catch {}
}

function getRecentAuditLogs(db, actorId, actorType, limit = 25) {
  try {
    return db.prepare(`
      SELECT id, event, ip, detail, created_at
      FROM security_audit_logs
      WHERE actor_id = ? AND actor_type = ?
      ORDER BY id DESC
      LIMIT ?
    `).all(actorId, actorType, Math.min(50, Math.max(1, Number(limit) || 25)));
  } catch {
    return [];
  }
}

function checkAccountLockout(db, key) {
  const row = db.prepare('SELECT locked_until FROM login_lockouts WHERE key = ?').get(key);
  if (!row) return 0;
  const remainingMs = row.locked_until - Date.now();
  return remainingMs > 0 ? Math.ceil(remainingMs / 1000) : 0;
}

function recordLoginFailure(db, key, maxFails = 5, lockMs = 5 * 60_000) {
  const now = Date.now();
  const row = db.prepare('SELECT fails, locked_until, updated_at FROM login_lockouts WHERE key = ?').get(key);
  const reset = !row || (row.locked_until > 0 && now > row.locked_until) || (now - (row.updated_at || 0) > 15 * 60_000);
  const nextFails = (reset ? 0 : row.fails) + 1;
  const lockedUntil = nextFails >= maxFails ? now + lockMs : 0;
  db.prepare(`
    INSERT INTO login_lockouts (key, fails, locked_until, updated_at)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(key) DO UPDATE SET fails = excluded.fails, locked_until = excluded.locked_until, updated_at = excluded.updated_at
  `).run(key, nextFails, lockedUntil, now);
  return { fails: nextFails, lockedUntil, waitSec: lockedUntil > now ? Math.ceil((lockedUntil - now) / 1000) : 0 };
}

function clearLoginFailures(db, key) {
  try {
    db.prepare('DELETE FROM login_lockouts WHERE key = ?').run(key);
  } catch {}
}

module.exports = {
  encryptSecret,
  decryptSecret,
  base32Encode,
  base32Decode,
  generateTotpSecret,
  computeTotp,
  verifyTotp,
  buildOtpAuthUri,
  generateBackupCodes,
  hashBackupCode,
  consumeBackupCode,
  bufToBase64Url,
  base64UrlToBuf,
  decodeCbor,
  coseToSpkiPem,
  verifyRegistrationResponse,
  verifyAuthenticationResponse,
  logSecurityEvent,
  getRecentAuditLogs,
  checkAccountLockout,
  recordLoginFailure,
  clearLoginFailures
};

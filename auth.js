(() => {
  const USERS_KEY = 'ap_users_v1';
  const SESSION_KEY = 'ap_session_v1';
  const ADMIN_OVERRIDES_KEY = 'ap_admin_overrides_v1';
  const CUSTOM_ADMINS_KEY = 'ap_custom_admins_v1';
  const THEME_KEY = 'ap-theme';
  const ATTEMPTS_KEY = 'ap_login_attempts_v1';
  const NOTIFY_KEY = 'ap_rma_notifications_v1';

  // Configure your deployed backend URL here (or '__SAME_ORIGIN__' when served by server/index.js or Nginx proxy)
  const BACKEND_URL = window.AP_BACKEND_URL || '__SAME_ORIGIN__';
  let backendConfirmed = null; // null = unchecked, true = live API, false = offline static fallback

  function resolveBackendUrl() {
    if (BACKEND_URL === '__SAME_ORIGIN__') return window.location.origin;
    return BACKEND_URL.replace(/\/$/, '');
  }

  function hasLiveBackend() {
    if (backendConfirmed === false) return false;
    const resolved = resolveBackendUrl();
    return Boolean(resolved && /^https?:\/\//i.test(resolved) && !resolved.includes('YOUR-BACKEND'));
  }

  function esc(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function safeStorageGet(storage, key, fallback = null) {
    try {
      const v = storage.getItem(key);
      return v === null ? fallback : v;
    } catch {
      return fallback;
    }
  }

  function safeStorageSet(storage, key, value) {
    try { storage.setItem(key, value); } catch {}
  }

  function safeStorageRemove(storage, key) {
    try { storage.removeItem(key); } catch {}
  }

  async function sha256Hex(text) {
    if (window.crypto && window.crypto.subtle) {
      const data = new TextEncoder().encode(text);
      const digest = await window.crypto.subtle.digest('SHA-256', data);
      return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
    }
    let h1 = 0x811c9dc5;
    let h2 = 0x9e3779b9;
    for (let i = 0; i < text.length; i++) {
      const ch = text.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 0x01000193) >>> 0;
      h2 = Math.imul(h2 ^ (ch + i), 0x85ebca6b) >>> 0;
    }
    return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
  }

  function randomSalt() {
    if (window.crypto && window.crypto.getRandomValues) {
      const bytes = new Uint8Array(12);
      window.crypto.getRandomValues(bytes);
      return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    }
    return Math.random().toString(36).slice(2) + Date.now().toString(36);
  }

  function constantTimeEqual(a, b) {
    if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
    let diff = 0;
    for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return diff === 0;
  }

  function getUsers() {
    try {
      const parsed = JSON.parse(safeStorageGet(localStorage, USERS_KEY, '[]'));
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveUsers(users) {
    safeStorageSet(localStorage, USERS_KEY, JSON.stringify(users));
  }

  function getAdminRecords() {
    try {
      const overrides = JSON.parse(safeStorageGet(localStorage, ADMIN_OVERRIDES_KEY, '{}'));
      const custom = JSON.parse(safeStorageGet(localStorage, CUSTOM_ADMINS_KEY, '{}'));
      return {
        ...(custom && typeof custom === 'object' ? custom : {}),
        ...(overrides && typeof overrides === 'object' ? overrides : {})
      };
    } catch {
      return {};
    }
  }

  function saveAdminOverride(adminId, record) {
    try {
      const overrides = JSON.parse(safeStorageGet(localStorage, ADMIN_OVERRIDES_KEY, '{}')) || {};
      overrides[adminId] = record;
      safeStorageSet(localStorage, ADMIN_OVERRIDES_KEY, JSON.stringify(overrides));
    } catch {}
  }

  function isAdminIdentifier(identifier) {
    const id = String(identifier || '').trim().toUpperCase();
    return Boolean(getAdminRecords()[id]);
  }

  let inMemoryAccessToken = '';
  let isClearingSession = false;
  let authEpoch = 0;
  function getCookie(name) {
    try {
      const m = document.cookie.match(new RegExp('(?:^|; )' + name + '=([^;]*)'));
      return m ? decodeURIComponent(m[1]) : '';
    } catch { return ''; }
  }
  function getCsrfHeaders() {
    const csrf = getCookie('ap_csrf');
    return csrf ? { 'X-AP-CSRF': csrf } : {};
  }

  function getSession() {
    try {
      const raw = safeStorageGet(localStorage, SESSION_KEY) || safeStorageGet(sessionStorage, SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.userId || (parsed.expiresAt && Date.now() > parsed.expiresAt)) {
        // Remove expired data without recursively calling notifyAuthChange()
        safeStorageRemove(localStorage, SESSION_KEY);
        safeStorageRemove(sessionStorage, SESSION_KEY);
        inMemoryAccessToken = '';
        return null;
      }
      if (hasLiveBackend() && inMemoryAccessToken) {
        parsed.token = inMemoryAccessToken;
      }
      return parsed;
    } catch {
      return null;
    }
  }

  function isAdmin() {
    const s = getSession();
    return Boolean(s && s.isAdmin);
  }

  function isSuperAdmin() {
    const s = getSession();
    return Boolean(s && s.isAdmin && s.role === 'superadmin');
  }

  let livePollTimer = null;
  function syncNotifyVisibility() {
    if (isAdmin()) {
      ensureNotifyWidget();
      startLiveUpdatePolling();
    } else {
      const root = document.getElementById('apLiveNotifyRoot');
      if (root) root.remove();
      if (livePollTimer) {
        clearInterval(livePollTimer);
        livePollTimer = null;
      }
    }
  }

  function setSession(user, token = '') {
    authEpoch += 1;
    inMemoryAccessToken = token || user.token || inMemoryAccessToken || '';
    const payload = {
      userId: user.userId,
      name: user.name,
      email: user.email || '',
      phone: user.phone || '',
      phoneVerified: Boolean(user.phoneVerified),
      isAdmin: Boolean(user.isAdmin),
      role: user.role || '',
      label: user.label || '',
      adminId: user.adminId || '',
      expiresAt: Date.now() + 7 * 24 * 60 * 60 * 1000
    };
    const serialized = JSON.stringify(payload);
    safeStorageSet(localStorage, SESSION_KEY, serialized);
    safeStorageSet(sessionStorage, SESSION_KEY, serialized);
    syncNotifyVisibility();
    notifyAuthChange();
    return hasLiveBackend() && inMemoryAccessToken ? { ...payload, token: inMemoryAccessToken } : payload;
  }

  function clearSession(skipRemoteLogout = false) {
    if (isClearingSession) return;
    isClearingSession = true;
    authEpoch += 1;
    const hadSession = Boolean(safeStorageGet(localStorage, SESSION_KEY) || safeStorageGet(sessionStorage, SESSION_KEY) || inMemoryAccessToken);
    const hadCsrf = Boolean(getCookie('ap_csrf'));
    const csrfHeaders = getCsrfHeaders();
    inMemoryAccessToken = '';
    safeStorageRemove(localStorage, SESSION_KEY);
    safeStorageRemove(sessionStorage, SESSION_KEY);
    safeStorageRemove(localStorage, 'ap_emp_token_v1');
    try { document.cookie = 'ap_csrf=; Path=/; Max-Age=0; SameSite=Lax'; } catch {}
    if (!skipRemoteLogout && (hadSession || hadCsrf) && hasLiveBackend()) {
      try {
        fetch(`${resolveBackendUrl()}/api/auth/logout`, {
          method: 'POST',
          credentials: 'include',
          keepalive: true,
          headers: csrfHeaders
        }).catch(() => {});
      } catch {}
    }
    isClearingSession = false;
    syncNotifyVisibility();
    notifyAuthChange();
  }

  function getAttemptState(scope) {
    try {
      const all = JSON.parse(safeStorageGet(sessionStorage, ATTEMPTS_KEY, '{}'));
      return all[scope] || { count: 0, lockUntil: 0 };
    } catch {
      return { count: 0, lockUntil: 0 };
    }
  }

  function recordAttempt(scope, success) {
    try {
      const all = JSON.parse(safeStorageGet(sessionStorage, ATTEMPTS_KEY, '{}'));
      if (success) {
        delete all[scope];
      } else {
        const cur = all[scope] || { count: 0, lockUntil: 0 };
        cur.count += 1;
        if (cur.count >= 5) {
          cur.lockUntil = Date.now() + 30000;
          cur.count = 0;
        }
        all[scope] = cur;
      }
      safeStorageSet(sessionStorage, ATTEMPTS_KEY, JSON.stringify(all));
      return all[scope] || { count: 0, lockUntil: 0 };
    } catch {
      return { count: 0, lockUntil: 0 };
    }
  }

  function checkLockout(scope) {
    const st = getAttemptState(scope);
    if (st.lockUntil && Date.now() < st.lockUntil) {
      return Math.ceil((st.lockUntil - Date.now()) / 1000);
    }
    return 0;
  }

  function normalizePhone(phone) {
    return String(phone || '').replace(/[^\d]/g, '').slice(-10);
  }

  function validatePassword(pw) {
    if (!pw || pw.length < 8) return 'Password must be at least 8 characters long.';
    if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return 'Password must include both letters and numbers.';
    return '';
  }

  async function trySilentRefresh() {
    if (!hasLiveBackend()) return false;
    const epoch = authEpoch;
    try {
      const res = await fetch(`${resolveBackendUrl()}/api/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: getCsrfHeaders()
      });
      if (!res.ok) return false;
      const data = await res.json().catch(() => ({}));
      if (epoch !== authEpoch) return false;
      if (data.token) inMemoryAccessToken = data.token;
      if (data.user) {
        setSession(data.user, data.token || '');
      }
      return Boolean(data.ok);
    } catch {
      return false;
    }
  }

  async function apiRequest(path, options = {}, retried = false) {
    const reqHeaders = {
      'Content-Type': 'application/json',
      ...getCsrfHeaders(),
      ...(options.headers || {})
    };
    if (inMemoryAccessToken && reqHeaders.Authorization) {
      reqHeaders.Authorization = `Bearer ${inMemoryAccessToken}`;
    }
    const res = await fetch(`${resolveBackendUrl()}${path}`, {
      credentials: 'include',
      ...options,
      headers: reqHeaders
    });
    if (res.status === 401 && !retried && !path.includes('/auth/login') && !path.includes('/auth/refresh') && !path.includes('/admin/login')) {
      const refreshed = await trySilentRefresh();
      if (refreshed) {
        const nextHeaders = { ...(options.headers || {}) };
        if (inMemoryAccessToken) nextHeaders.Authorization = `Bearer ${inMemoryAccessToken}`;
        return apiRequest(path, { ...options, headers: nextHeaders }, true);
      }
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Request failed');
    return data;
  }

  // ══════════════════════════════════════
  // 4-DIGIT CAPTCHA + EMAIL/GMAIL OTP VERIFICATION
  // ══════════════════════════════════════
  const captchaRegistry = new Map();
  const pendingOtpMap = new Map();

  function createCaptcha(canvasEl) {
    const chars = '0123456789';
    let code = '';
    for (let i = 0; i < 4; i++) code += chars[Math.floor(Math.random() * chars.length)];
    const id = canvasEl.id || randomSalt();
    captchaRegistry.set(id, code);

    const ctx = canvasEl.getContext ? canvasEl.getContext('2d') : null;
    if (ctx) {
      const w = canvasEl.width;
      const h = canvasEl.height;
      const isDark = document.body.getAttribute('data-theme') === 'dark';
      ctx.fillStyle = isDark ? '#15263b' : '#f1f5f9';
      ctx.fillRect(0, 0, w, h);

      for (let i = 0; i < 4; i++) {
        ctx.strokeStyle = isDark ? 'rgba(98,212,255,0.28)' : 'rgba(21,101,192,0.22)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(Math.random() * w, Math.random() * h);
        ctx.lineTo(Math.random() * w, Math.random() * h);
        ctx.stroke();
      }
      for (let i = 0; i < 20; i++) {
        ctx.fillStyle = isDark ? 'rgba(255,255,255,0.18)' : 'rgba(15,23,42,0.14)';
        ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
      }

      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      const step = w / 5;
      for (let i = 0; i < code.length; i++) {
        ctx.save();
        const x = step * (i + 1);
        const y = h / 2 + (Math.random() * 6 - 3);
        const angle = (Math.random() - 0.5) * 0.28;
        ctx.translate(x, y);
        ctx.rotate(angle);
        ctx.font = 'bold 25px Rajdhani, Arial, sans-serif';
        ctx.fillStyle = i % 2 === 0 ? (isDark ? '#7cc5ff' : '#0f172a') : '#c0392b';
        ctx.fillText(code[i], 0, 0);
        ctx.restore();
      }
      ctx.textAlign = 'left';
    }
    return code;
  }

  function verifyCaptcha(canvasId, inputVal) {
    const expected = captchaRegistry.get(canvasId);
    if (!expected) return false;
    return String(inputVal || '').trim() === expected;
  }

  async function requestSignupOtp({ name, phone, email, password, confirmPassword, captchaId, captchaInput }) {
    const cleanName = String(name || '').trim();
    const cleanPhone = String(phone || '').trim();
    const normPhone = normalizePhone(cleanPhone);
    const cleanEmail = String(email || '').trim().toLowerCase();

    if (!cleanName || cleanName.length < 2) return { ok: false, error: 'Please enter your full name (at least 2 characters).' };
    if (cleanPhone && normPhone.length < 10) return { ok: false, error: 'Enter a valid 10-digit phone number or leave it blank.' };
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) return { ok: false, error: 'Please enter a valid Gmail / email address.' };
    const pwErr = validatePassword(password);
    if (pwErr) return { ok: false, error: pwErr };
    if (confirmPassword !== undefined && password !== confirmPassword) return { ok: false, error: 'Passwords do not match.' };
    if (captchaId && !verifyCaptcha(captchaId, captchaInput)) {
      return { ok: false, error: 'Incorrect 4-digit CAPTCHA code. Please try again.' };
    }

    if (hasLiveBackend()) {
      try {
        const data = await apiRequest('/api/auth/send-otp', {
          method: 'POST',
          body: JSON.stringify({ name: cleanName, phone: cleanPhone, email: cleanEmail, password })
        });
        return {
          ok: true,
          challengeToken: data.challengeToken,
          demoOtp: data.demoOtp || '',
          message: data.message || `OTP sent to ${cleanEmail}. Check Inbox / Spam.`
        };
      } catch (err) {
        return { ok: false, error: err.message || 'Unable to send Gmail OTP.' };
      }
    }

    const users = getUsers();
    if (users.some((u) => u.email === cleanEmail || (normPhone.length >= 10 && normalizePhone(u.phone) === normPhone))) {
      return { ok: false, error: 'An account with this email already exists. Please login instead.' };
    }

    const otp = String(Math.floor(100000 + Math.random() * 900000));
    const challengeToken = randomSalt();
    pendingOtpMap.set(challengeToken, {
      name: cleanName,
      phone: cleanPhone,
      email: cleanEmail,
      password,
      otp,
      expiresAt: Date.now() + 5 * 60 * 1000
    });

    return {
      ok: true,
      challengeToken,
      demoOtp: otp,
      message: `Email verification code sent to ${cleanEmail}. (Demo Code: ${otp})`
    };
  }

  async function completeSignupWithOtp({ challengeToken, otpCode }) {
    const cleanOtp = String(otpCode || '').trim();
    if (!/^\d{6}$/.test(cleanOtp)) {
      return { ok: false, error: 'Please enter the 6-digit Gmail OTP code.' };
    }

    if (hasLiveBackend()) {
      try {
        const data = await apiRequest('/api/auth/verify-signup', {
          method: 'POST',
          body: JSON.stringify({ challengeToken, otp: cleanOtp })
        });
        const session = setSession(data.user, data.token);
        return { ok: true, user: session };
      } catch (err) {
        return { ok: false, error: err.message || 'Invalid or expired OTP.' };
      }
    }

    const entry = pendingOtpMap.get(challengeToken);
    if (!entry || Date.now() > entry.expiresAt) {
      return { ok: false, error: 'OTP expired. Please request a new email code.' };
    }
    if (entry.otp !== cleanOtp) {
      return { ok: false, error: 'Incorrect OTP. Please check your Gmail and try again.' };
    }
    pendingOtpMap.delete(challengeToken);

    return signupUser({
      name: entry.name,
      phone: entry.phone,
      email: entry.email,
      password: entry.password,
      confirmPassword: entry.password,
      phoneVerified: true
    });
  }

  async function signupUser({ name, phone, email, password, confirmPassword, phoneVerified = false }) {
    const cleanName = String(name || '').trim();
    const cleanPhone = String(phone || '').trim();
    const normPhone = normalizePhone(cleanPhone);
    const cleanEmail = String(email || '').trim().toLowerCase();

    if (!cleanName || cleanName.length < 2) return { ok: false, error: 'Please enter your full name (at least 2 characters).' };
    if (cleanPhone && normPhone.length < 10) return { ok: false, error: 'Enter a valid 10-digit phone number or leave it blank.' };
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) return { ok: false, error: 'Please enter a valid email address.' };
    const pwErr = validatePassword(password);
    if (pwErr) return { ok: false, error: pwErr };
    if (confirmPassword !== undefined && password !== confirmPassword) return { ok: false, error: 'Passwords do not match.' };

    if (hasLiveBackend()) {
      try {
        const data = await apiRequest('/api/auth/signup', {
          method: 'POST',
          body: JSON.stringify({ name: cleanName, phone: cleanPhone, email: cleanEmail, password })
        });
        const session = setSession(data.user, data.token);
        return { ok: true, user: session };
      } catch (err) {
        return { ok: false, error: err.message || 'Unable to register.' };
      }
    }

    const users = getUsers();
    if (users.some((u) => u.email === cleanEmail || (normPhone.length >= 10 && normalizePhone(u.phone) === normPhone))) {
      return { ok: false, error: 'An account with this email already exists. Please login instead.' };
    }

    const salt = randomSalt();
    const hash = await sha256Hex(`${salt}:${password}`);
    const userId = `USR-${String(users.length + 101).padStart(4, '0')}`;
    const newUser = {
      userId,
      name: cleanName,
      phone: cleanPhone,
      email: cleanEmail,
      phoneVerified,
      salt,
      hash,
      createdAt: new Date().toISOString()
    };
    users.push(newUser);
    saveUsers(users);
    const session = setSession(newUser);
    return { ok: true, user: session };
  }

  async function verifyAdmin(adminId, password) {
    const waitSec = checkLockout('admin');
    if (waitSec > 0) {
      return { ok: false, error: `Too many failed sign-in attempts. Try again in ${waitSec}s.` };
    }
    const id = String(adminId || '').trim().toUpperCase();
    const pw = String(password || '');
    if (!id || !pw) return { ok: false, error: 'Account ID and password are required.' };

    if (hasLiveBackend()) {
      try {
        const data = await apiRequest('/api/rma/admin/login', {
          method: 'POST',
          body: JSON.stringify({ adminId: id, password: pw })
        });
        recordAttempt('admin', true);
        if (data.mfaRequired && data.mfaToken) {
          return { ok: true, mfaRequired: true, mfaToken: data.mfaToken, isAdmin: true, label: data.label || id, message: data.message };
        }
        return { ok: true, role: data.role, label: data.label, adminId: id, token: data.token };
      } catch (err) {
        recordAttempt('admin', false);
        return { ok: false, error: err.message || 'Invalid credentials.' };
      }
    }

    const admins = getAdminRecords();
    const record = admins[id];
    if (!record) {
      recordAttempt('admin', false);
      return { ok: false, error: 'Invalid credentials.' };
    }
    const candidate = await sha256Hex(`${record.salt}:${pw}`);
    if (!constantTimeEqual(candidate, record.hash)) {
      recordAttempt('admin', false);
      return { ok: false, error: 'Invalid credentials.' };
    }
    recordAttempt('admin', true);
    return { ok: true, role: record.role, label: record.label, adminId: id };
  }

  async function loginUnified({ identifier, password }) {
    const rawId = String(identifier || '').trim();
    const pw = String(password || '');
    if (!rawId || !pw) return { ok: false, error: 'Please enter your Email or Account ID and password.' };

    if (isAdminIdentifier(rawId) || (hasLiveBackend() && /^AP[A-Z0-9_]+$/i.test(rawId))) {
      const adm = await verifyAdmin(rawId, pw);
      if (adm.ok) {
        if (adm.mfaRequired) return adm;
        const session = setSession({
          userId: adm.adminId,
          adminId: adm.adminId,
          name: adm.label,
          label: adm.label,
          role: adm.role,
          isAdmin: true
        }, adm.token || '');
        return { ok: true, user: session, isAdmin: true };
      }
      if (isAdminIdentifier(rawId)) return adm;
    }

    const waitSec = checkLockout('user');
    if (waitSec > 0) {
      return { ok: false, error: `Too many failed attempts. Please wait ${waitSec}s before trying again.` };
    }

    if (hasLiveBackend()) {
      try {
        const data = await apiRequest('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ identifier: rawId, password: pw })
        });
        recordAttempt('user', true);
        if (data.mfaRequired && data.mfaToken) {
          return { ok: true, mfaRequired: true, mfaToken: data.mfaToken, isAdmin: Boolean(data.isAdmin), label: data.label || rawId, message: data.message };
        }
        if (data.isEmployee && (data.employeeToken || data.token)) {
          safeStorageSet(localStorage, 'ap_emp_token_v1', data.employeeToken || data.token);
          const session = setSession(data.user, data.token);
          if (!data.isAdmin && !location.pathname.endsWith('employees.html')) {
            setTimeout(() => { location.href = data.redirectUrl || './employees.html'; }, 350);
          }
          return { ok: true, user: session, isAdmin: Boolean(data.isAdmin), isEmployee: true };
        }
        const session = setSession(data.user, data.token);
        return { ok: true, user: session, isAdmin: Boolean(data.isAdmin) };
      } catch (err) {
        recordAttempt('user', false);
        return { ok: false, error: err.message || 'Invalid credentials.' };
      }
    }

    const lower = rawId.toLowerCase();
    const upper = rawId.toUpperCase();
    const users = getUsers();
    const user = users.find(
      (u) => u.email === lower || u.userId.toUpperCase() === upper
    );

    if (!user) {
      recordAttempt('user', false);
      return { ok: false, error: 'Invalid credentials or account not found. Please sign up if you are new.' };
    }

    const candidate = await sha256Hex(`${user.salt}:${pw}`);
    if (!constantTimeEqual(candidate, user.hash)) {
      recordAttempt('user', false);
      return { ok: false, error: 'Incorrect password. Please try again.' };
    }

    recordAttempt('user', true);
    const session = setSession(user);
    return { ok: true, user: session, isAdmin: false };
  }

  async function verifyMfaLogin({ mfaToken, code }) {
    if (!mfaToken || !String(code || '').trim()) {
      return { ok: false, error: 'Enter the 6-digit Authenticator code or a backup code.' };
    }
    try {
      const data = await apiRequest('/api/auth/mfa/verify', {
        method: 'POST',
        body: JSON.stringify({ mfaToken, code: String(code).trim() })
      });
      const session = setSession(data.user, data.token);
      return { ok: true, user: session, isAdmin: Boolean(data.isAdmin) };
    } catch (err) {
      return { ok: false, error: err.message || 'Invalid 2FA code.' };
    }
  }

  function pkB64uToBuf(b64u) {
    let s = String(b64u).replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    const bin = atob(s);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out.buffer;
  }

  function pkBufToB64u(buf) {
    const bytes = new Uint8Array(buf);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  }

  async function loginWithPasskey(identifier = '') {
    if (!window.isSecureContext || !window.PublicKeyCredential || !navigator.credentials) {
      return { ok: false, error: 'Passkeys require HTTPS (once your domain + SSL is connected) or localhost. Use Password + Authenticator 2FA for now.' };
    }
    if (!hasLiveBackend()) {
      return { ok: false, error: 'Passkey login requires the live backend server.' };
    }
    try {
      const optData = await apiRequest('/api/auth/passkey/login/options', {
        method: 'POST',
        body: JSON.stringify({ identifier: String(identifier || '').trim() })
      });
      const opts = optData.options;
      const publicKey = {
        challenge: pkB64uToBuf(opts.challenge),
        rpId: opts.rpId,
        timeout: opts.timeout,
        userVerification: opts.userVerification || 'preferred'
      };
      if (Array.isArray(opts.allowCredentials) && opts.allowCredentials.length) {
        publicKey.allowCredentials = opts.allowCredentials.map((c) => ({ ...c, id: pkB64uToBuf(c.id) }));
      }
      const cred = await navigator.credentials.get({ publicKey });
      if (!cred) return { ok: false, error: 'Passkey sign-in cancelled.' };
      const verData = await apiRequest('/api/auth/passkey/login/verify', {
        method: 'POST',
        body: JSON.stringify({
          challenge: opts.challenge,
          id: pkBufToB64u(cred.rawId),
          response: {
            clientDataJSON: pkBufToB64u(cred.response.clientDataJSON),
            authenticatorData: pkBufToB64u(cred.response.authenticatorData),
            signature: pkBufToB64u(cred.response.signature),
            userHandle: cred.response.userHandle ? pkBufToB64u(cred.response.userHandle) : null
          }
        })
      });
      const session = setSession(verData.user, verData.token);
      return { ok: true, user: session, isAdmin: Boolean(verData.isAdmin) };
    } catch (err) {
      return { ok: false, error: err.message || 'Passkey sign-in failed.' };
    }
  }

  async function requestResetOtp(email) {
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return { ok: false, error: 'Please enter your registered Gmail / email address.' };
    }
    if (!hasLiveBackend()) {
      return { ok: false, error: 'Password reset OTP requires the live server with Gmail SMTP.' };
    }
    try {
      const data = await apiRequest('/api/auth/reset-password/send-otp', {
        method: 'POST',
        body: JSON.stringify({ email: cleanEmail })
      });
      return { ok: true, challengeToken: data.challengeToken, message: data.message, demoOtp: data.demoOtp };
    } catch (err) {
      return { ok: false, error: err.message || 'Could not send reset OTP.' };
    }
  }

  async function resetUserPassword({ challengeToken, otp, newPassword, confirmPassword }) {
    const cleanOtp = String(otp || '').trim();
    if (!challengeToken) {
      return { ok: false, error: 'Please request a 6-digit Gmail OTP first.' };
    }
    if (!/^\d{6}$/.test(cleanOtp)) {
      return { ok: false, error: 'Enter the 6-digit OTP sent to your Gmail.' };
    }
    const pwErr = validatePassword(newPassword);
    if (pwErr) return { ok: false, error: pwErr };
    if (confirmPassword !== undefined && newPassword !== confirmPassword) {
      return { ok: false, error: 'Passwords do not match.' };
    }
    if (!hasLiveBackend()) {
      return { ok: false, error: 'Password reset requires the live server.' };
    }
    try {
      const data = await apiRequest('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ challengeToken, otp: cleanOtp, newPassword })
      });
      return { ok: true, message: data.message || 'Password updated successfully.' };
    } catch (err) {
      return { ok: false, error: err.message || 'Unable to reset password.' };
    }
  }

  async function resetAdminPassword({ adminId, currentPassword, newPassword, confirmPassword, totpCode }) {
    const id = String(adminId || '').trim().toUpperCase();
    const curPw = String(currentPassword || '');
    const code = String(totpCode || '').trim();
    if (!id || !curPw) return { ok: false, error: 'Admin ID and current password are required.' };
    const pwErr = validatePassword(newPassword);
    if (pwErr) return { ok: false, error: pwErr };
    if (newPassword !== confirmPassword) return { ok: false, error: 'New passwords do not match.' };

    if (hasLiveBackend()) {
      try {
        const data = await apiRequest('/api/rma/admin/reset-password', {
          method: 'POST',
          body: JSON.stringify({ adminId: id, currentPassword: curPw, newPassword, totpCode: code })
        });
        return { ok: true, message: data.message || 'Admin password updated.' };
      } catch (err) {
        return { ok: false, error: err.message || 'Failed to reset admin password.' };
      }
    }

    const check = await verifyAdmin(id, curPw);
    if (!check.ok) return { ok: false, error: 'Current Admin ID or password is incorrect.' };

    const admins = getAdminRecords();
    const salt = randomSalt();
    const hash = await sha256Hex(`${salt}:${newPassword}`);
    saveAdminOverride(id, { ...admins[id], salt, hash });
    return { ok: true, message: `Password updated for ${id}. Please sign in with your new password.` };
  }

  // ══════════════════════════════════════
  // SUPER ADMIN: CREATE & MANAGE ADMIN ACCOUNTS
  // ══════════════════════════════════════
  async function listAdminAccounts() {
    const sess = getSession();
    if (!sess || sess.role !== 'superadmin') return [];
    if (hasLiveBackend()) {
      try {
        const headers = sess.token ? { Authorization: `Bearer ${sess.token}` } : {};
        const data = await apiRequest('/api/rma/admin/accounts', { headers });
        if (Array.isArray(data)) return data;
      } catch {}
    }
    const recs = getAdminRecords();
    return Object.keys(recs).map((adminId) => ({
      adminId,
      role: recs[adminId].role,
      label: recs[adminId].label,
      isMain: adminId === 'APADMIN'
    }));
  }

  async function createAdminAccount({ adminId, email, label, role, permissions, password, confirmPassword }) {
    const sess = getSession();
    if (!sess || sess.role !== 'superadmin') return { ok: false, error: 'Only Super Admin (Main Account) can create admin accounts.' };
    const id = String(adminId || '').trim().toUpperCase().replace(/[^A-Z0-9_]/g, '');
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanLabel = String(label || '').trim() || (role === 'superadmin' ? 'Super Admin' : role === 'subadmin' ? 'Sub Admin' : 'Viewer');
    if (!id || id.length < 3) return { ok: false, error: 'Admin ID must be at least 3 letters/numbers (e.g. APMANAGER).' };
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) return { ok: false, error: 'Please enter a valid Gmail / email address.' };
    if (!['superadmin', 'subadmin', 'viewer'].includes(role)) return { ok: false, error: 'Invalid admin role.' };
    const pwErr = validatePassword(password);
    if (pwErr) return { ok: false, error: pwErr };
    if (confirmPassword !== undefined && password !== confirmPassword) return { ok: false, error: 'Passwords do not match.' };

    if (hasLiveBackend()) {
      try {
        const headers = sess.token ? { Authorization: `Bearer ${sess.token}` } : {};
        const data = await apiRequest('/api/rma/admin/accounts', {
          method: 'POST',
          headers,
          body: JSON.stringify({ adminId: id, email: cleanEmail, label: cleanLabel, role, permissions, password })
        });
        return { ok: true, admin: data.admin, emailSent: Boolean(data.emailSent) };
      } catch (err) {
        return { ok: false, error: err.message || 'Unable to create admin account.' };
      }
    }

    const recs = getAdminRecords();
    if (recs[id]) return { ok: false, error: `Admin ID ${id} already exists.` };
    const salt = randomSalt();
    const hash = await sha256Hex(`${salt}:${password}`);
    const custom = JSON.parse(safeStorageGet(localStorage, CUSTOM_ADMINS_KEY, '{}')) || {};
    custom[id] = { salt, hash, role, label: cleanLabel };
    safeStorageSet(localStorage, CUSTOM_ADMINS_KEY, JSON.stringify(custom));
    return { ok: true, admin: { adminId: id, role, label: cleanLabel } };
  }

  async function deleteAdminAccount(adminId) {
    const sess = getSession();
    if (!sess || sess.role !== 'superadmin') return { ok: false, error: 'Super Admin only.' };
    const id = String(adminId || '').trim().toUpperCase();
    if (id === 'APADMIN' || id === sess.adminId) return { ok: false, error: 'Cannot delete the main APADMIN or active account.' };

    if (hasLiveBackend()) {
      try {
        const headers = sess.token ? { Authorization: `Bearer ${sess.token}` } : {};
        await apiRequest(`/api/rma/admin/accounts/${encodeURIComponent(id)}`, {
          method: 'DELETE',
          headers
        });
        return { ok: true };
      } catch (err) {
        return { ok: false, error: err.message || 'Unable to delete admin account.' };
      }
    }

    const custom = JSON.parse(safeStorageGet(localStorage, CUSTOM_ADMINS_KEY, '{}')) || {};
    delete custom[id];
    safeStorageSet(localStorage, CUSTOM_ADMINS_KEY, JSON.stringify(custom));
    return { ok: true };
  }

  function maskPhone(phone) {
    const clean = String(phone || '').trim();
    if (clean.length <= 4) return '****';
    return '*'.repeat(Math.max(clean.length - 4, 4)) + clean.slice(-4);
  }

  function applyTheme(theme) {
    const next = theme === 'dark' ? 'dark' : 'light';
    document.body.setAttribute('data-theme', next);
    safeStorageSet(localStorage, THEME_KEY, next);
    document.querySelectorAll('#themeToggle, .theme-toggle').forEach((btn) => {
      btn.textContent = next === 'dark' ? '🌙' : '☀️';
      btn.setAttribute('aria-label', next === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
    });
  }

  function initTheme() {
    const saved = safeStorageGet(localStorage, THEME_KEY, 'dark');
    applyTheme(saved);
    document.querySelectorAll('#themeToggle, .theme-toggle').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cur = document.body.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
        applyTheme(cur);
      });
    });
  }

  const authListeners = new Set();
  function notifyAuthChange() {
    renderNavAuthState();
    authListeners.forEach((fn) => {
      try { fn(getSession()); } catch {}
    });
  }

  function ensureAdminManagerModal() {
    if (document.getElementById('apAdminMgrModal')) return;
    const m = document.createElement('div');
    m.id = 'apAdminMgrModal';
    m.className = 'ap-auth-overlay';
    m.innerHTML = `
      <div class="ap-auth-box" style="max-width:540px" role="dialog" aria-modal="true">
        <button class="ap-auth-close" type="button" id="apAdmMgrClose">✕</button>
        <div style="text-align:center;margin-bottom:14px">
          <div style="font-size:11px;font-weight:800;letter-spacing:1.4px;text-transform:uppercase;color:#c0392b">Main Account Control</div>
          <h3 style="font-family:'Rajdhani',sans-serif;font-size:26px;margin:2px 0">👥 Admin Accounts &amp; Access</h3>
        </div>
        <form id="apCreateAdminForm" class="ap-adm-card">
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
            <div class="ap-auth-field" style="margin-bottom:0">
              <label for="newAdmId">Admin ID *</label>
              <input class="ap-auth-input" id="newAdmId" type="text" placeholder="e.g. APMANAGER" required />
            </div>
            <div class="ap-auth-field" style="margin-bottom:0">
              <label for="newAdmRole">Access Role *</label>
              <select class="ap-auth-input" id="newAdmRole">
                <option value="subadmin">Sub Admin (Custom Access)</option>
                <option value="superadmin">Super Admin (Full Site &amp; RMA)</option>
                <option value="viewer">Viewer (Read Only)</option>
              </select>
            </div>
            <div class="ap-auth-field" style="margin-bottom:0">
              <label for="newAdmLabel">Display Name *</label>
              <input class="ap-auth-input" id="newAdmLabel" type="text" placeholder="e.g. Operations Lead" required />
            </div>
            <div class="ap-auth-field" style="margin-bottom:0">
              <label for="newAdmEmail">Gmail / Email ID (Login + Invite) *</label>
              <input class="ap-auth-input" id="newAdmEmail" type="email" placeholder="staff@gmail.com" required />
            </div>
            <div class="ap-auth-field" style="margin-bottom:0;grid-column:1/-1">
              <label for="newAdmPw">Temporary Password * (8+ chars, letters + numbers)</label>
              <input class="ap-auth-input" id="newAdmPw" type="password" placeholder="Strong password (sent to Gmail)" required />
            </div>
          </div>
          <div style="margin-top:11px;padding:10px;border-radius:10px;border:1px solid rgba(56,189,248,.28);background:rgba(2,132,199,.07)">
            <div style="font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:.6px;margin-bottom:6px">Allowed Sections (Sub Admin can ONLY edit selected!)</div>
            <div style="display:flex;flex-wrap:wrap;gap:10px;font-size:12.5px;font-weight:700">
              <label style="display:inline-flex;align-items:center;gap:5px;cursor:pointer"><input type="checkbox" name="newAdmPerm" value="rma" checked> 🔧 RMA Only</label>
              <label style="display:inline-flex;align-items:center;gap:5px;cursor:pointer"><input type="checkbox" name="newAdmPerm" value="site_content"> 🎨 Site Content</label>
              <label style="display:inline-flex;align-items:center;gap:5px;cursor:pointer"><input type="checkbox" name="newAdmPerm" value="clients"> 👥 Clients Group</label>
              <label style="display:inline-flex;align-items:center;gap:5px;cursor:pointer"><input type="checkbox" name="newAdmPerm" value="offers"> 📨 Offer Templates</label>
              <label style="display:inline-flex;align-items:center;gap:5px;cursor:pointer"><input type="checkbox" name="newAdmPerm" value="enquiries"> 📩 Enquiries</label>
              <label style="display:inline-flex;align-items:center;gap:5px;cursor:pointer"><input type="checkbox" name="newAdmPerm" value="mail"> 📧 Domain Mail</label>
              <label style="display:inline-flex;align-items:center;gap:5px;cursor:pointer;color:#f59e0b"><input type="checkbox" name="newAdmPerm" value="db_access"> 🗄️ DB Access ⚠️</label>
              <label style="display:inline-flex;align-items:center;gap:5px;cursor:pointer;color:#38bdf8"><input type="checkbox" name="newAdmPerm" value="ip_scanner"> 📹 IP &amp; ONVIF Scanner</label>
            </div>
          </div>
          <button type="submit" class="ap-auth-submit" style="margin-top:12px">+ Create Admin &amp; Send Gmail Invite ✉️</button>
        </form>
        <div id="apAdmMgrMsg" class="ap-auth-msg" style="margin-bottom:10px"></div>
        <div id="apAdmMgrList"></div>
      </div>
    `;
    document.body.appendChild(m);
    m.addEventListener('click', (e) => { if (e.target === m) m.classList.remove('open'); });
    document.getElementById('apAdmMgrClose').addEventListener('click', () => m.classList.remove('open'));

    document.getElementById('apCreateAdminForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const msg = document.getElementById('apAdmMgrMsg');
      msg.className = 'ap-auth-msg';
      const permissions = Array.from(document.querySelectorAll('input[name="newAdmPerm"]:checked')).map((el) => el.value);
      const res = await createAdminAccount({
        adminId: document.getElementById('newAdmId').value,
        email: document.getElementById('newAdmEmail').value,
        label: document.getElementById('newAdmLabel').value,
        role: document.getElementById('newAdmRole').value,
        permissions,
        password: document.getElementById('newAdmPw').value,
        confirmPassword: document.getElementById('newAdmPw').value
      });
      if (!res.ok) {
        msg.className = 'ap-auth-msg error';
        msg.textContent = res.error;
        return;
      }
      msg.className = 'ap-auth-msg success';
      msg.textContent = `✅ Created ${res.admin.adminId} (${res.admin.email || res.admin.label})${res.emailSent ? ' — Invite email sent!' : '!'}`;
      document.getElementById('apCreateAdminForm').reset();
      renderAdminListInModal();
    });

    document.getElementById('apAdmMgrList').addEventListener('click', async (e) => {
      const editBtn = e.target.closest('[data-edit-adm]');
      if (editBtn) {
        const id = editBtn.getAttribute('data-edit-adm');
        const panel = document.getElementById(`apAdmEdit-${id}`);
        if (panel) panel.style.display = panel.style.display === 'none' ? 'block' : 'none';
        return;
      }
      const saveBtn = e.target.closest('[data-save-adm]');
      if (saveBtn) {
        const id = saveBtn.getAttribute('data-save-adm');
        const panel = document.getElementById(`apAdmEdit-${id}`);
        const msg = document.getElementById('apAdmMgrMsg');
        const permissions = Array.from(panel.querySelectorAll('input[type="checkbox"]:checked')).map((el) => el.value);
        const email = panel.querySelector('.adm-ed-email').value.trim();
        const role = panel.querySelector('.adm-ed-role').value;
        try {
          const s = getSession();
          await apiRequest(`/api/rma/admin/accounts/${encodeURIComponent(id)}`, {
            method: 'PATCH',
            headers: s && s.token ? { Authorization: `Bearer ${s.token}` } : {},
            body: JSON.stringify({ email, role, permissions })
          });
          msg.className = 'ap-auth-msg success';
          msg.textContent = `✅ Updated permissions for ${id}!`;
          renderAdminListInModal();
        } catch (ex) {
          msg.className = 'ap-auth-msg error';
          msg.textContent = ex.message || 'Failed to update permissions.';
        }
        return;
      }
      const btn = e.target.closest('[data-del-adm]');
      if (!btn) return;
      const id = btn.getAttribute('data-del-adm');
      if (!confirm(`Remove admin account ${id}?`)) return;
      const r = await deleteAdminAccount(id);
      if (r.ok) renderAdminListInModal();
      else alert(r.error);
    });
  }

  async function renderAdminListInModal() {
    const list = await listAdminAccounts();
    const box = document.getElementById('apAdmMgrList');
    if (!box) return;
    const ALL = [
      ['rma', '🔧 RMA'],
      ['site_content', '🎨 Site Content'],
      ['clients', '👥 Clients'],
      ['offers', '📨 Offers'],
      ['enquiries', '📩 Enquiries'],
      ['mail', '📧 Domain Mail'],
      ['db_access', '🗄️ DB Access ⚠️'],
      ['ip_scanner', '📹 IP & ONVIF Scanner']
    ];
    box.innerHTML = list.map((a) => {
      const curPerms = Array.isArray(a.permissions) ? a.permissions : [];
      const pTags = curPerms.map((p) => `<span style="display:inline-block;padding:1px 6px;border-radius:999px;background:rgba(2,132,199,.14);color:#38bdf8;font-size:10px;font-weight:800;margin-right:3px">${esc(p)}</span>`).join('');
      const editHtml = a.isMain ? '' : `
        <div id="apAdmEdit-${esc(a.adminId)}" style="display:none;width:100%;margin-top:8px;padding:10px;border-radius:10px;background:rgba(15,23,42,.38);border:1px solid rgba(56,189,248,.3)">
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px">
            <input class="ap-auth-input adm-ed-email" type="email" value="${esc(a.email || '')}" placeholder="staff@gmail.com" style="padding:7px 9px;font-size:12px" />
            <select class="ap-auth-input adm-ed-role" style="padding:7px 9px;font-size:12px">
              <option value="subadmin"${a.role === 'subadmin' ? ' selected' : ''}>Sub Admin</option>
              <option value="superadmin"${a.role === 'superadmin' ? ' selected' : ''}>Super Admin</option>
              <option value="viewer"${a.role === 'viewer' ? ' selected' : ''}>Viewer</option>
            </select>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:9px;font-size:12px;font-weight:700;margin-bottom:8px">
            ${ALL.map(([k, lbl]) => `<label style="display:inline-flex;align-items:center;gap:4px;cursor:pointer"><input type="checkbox" value="${k}"${curPerms.includes(k) ? ' checked' : ''}> ${lbl}</label>`).join('')}
          </div>
          <button type="button" data-save-adm="${esc(a.adminId)}" class="ap-auth-submit" style="margin:0;padding:7px 14px;font-size:12px;width:auto">💾 Save Permissions</button>
        </div>`;
      return `
      <div class="ap-adm-row" style="flex-wrap:wrap">
        <div style="flex:1;min-width:190px">
          <strong class="ap-adm-id">${esc(a.adminId)}</strong>
          <span class="ap-adm-meta">${esc(a.label)} (${esc(a.role)})</span>
          ${a.isMain ? '<span class="ap-adm-main">MAIN</span>' : ''}
          ${a.email ? `<div style="font-size:11.5px;opacity:.82;margin-top:2px">✉️ ${esc(a.email)}</div>` : ''}
          ${a.role !== 'superadmin' && pTags ? `<div style="margin-top:4px">${pTags}</div>` : ''}
        </div>
        ${a.isMain ? '' : `<div style="display:flex;gap:6px"><button type="button" data-edit-adm="${esc(a.adminId)}" style="padding:5px 10px;border-radius:8px;border:1px solid rgba(56,189,248,.45);background:rgba(2,132,199,.14);color:#38bdf8;font-size:11.5px;font-weight:800;cursor:pointer">✏️ Perms</button><button type="button" data-del-adm="${esc(a.adminId)}" style="padding:5px 10px;border-radius:8px;border:1px solid rgba(239,68,68,.45);background:rgba(239,68,68,.14);color:#ef4444;font-size:11.5px;font-weight:800;cursor:pointer">Delete</button></div>`}
        ${editHtml}
      </div>`;
    }).join('');
  }

  function openAdminManagerModal() {
    if (!isSuperAdmin()) return;
    ensureAuthModal();
    ensureAdminManagerModal();
    document.getElementById('apAdmMgrMsg').className = 'ap-auth-msg';
    renderAdminListInModal();
    document.getElementById('apAdminMgrModal').classList.add('open');
  }

  function ensureAuthModal() {
    if (document.getElementById('apAuthModal')) return;
    const style = document.createElement('style');
    style.textContent = `
      .ap-auth-btn{display:inline-flex;align-items:center;gap:6px;padding:7px 14px;border-radius:999px;border:1px solid rgba(2,132,199,.38);background:rgba(2,132,199,.12);color:#0369a1;font-family:inherit;font-size:11.5px;font-weight:700;cursor:pointer;transition:all .2s;white-space:nowrap}
      .ap-auth-btn:hover{background:rgba(2,132,199,.22);border-color:#0284c7}
      .ap-auth-btn.logged-in{background:rgba(22,163,74,.14);border-color:rgba(22,163,74,.42);color:#15803d}
      .ap-auth-btn.admin-in{background:rgba(200,50,40,.14);border-color:rgba(200,50,40,.42);color:#b91c1c}
      body[data-theme="dark"] .ap-auth-btn{border-color:rgba(56,189,248,.42);background:rgba(56,189,248,.14);color:#e0f2fe}
      body[data-theme="dark"] .ap-auth-btn:hover{background:rgba(56,189,248,.26);border-color:#38bdf8}
      body[data-theme="dark"] .ap-auth-btn.logged-in{background:rgba(34,197,94,.18);border-color:rgba(34,197,94,.45);color:#86efac}
      body[data-theme="dark"] .ap-auth-btn.admin-in{background:rgba(220,38,38,.24);border-color:rgba(248,113,113,.55);color:#fecaca}
      .mobile-menu .m-auth{background:rgba(2,132,199,.12);border:1px solid rgba(2,132,199,.35);color:#0369a1!important;text-align:center;margin-top:6px;border-radius:8px;cursor:pointer;font-family:inherit}
      body[data-theme="dark"] .mobile-menu .m-auth{background:rgba(56,189,248,.14);border-color:rgba(56,189,248,.35);color:#bae6fd!important}
      .ap-auth-overlay{position:fixed;inset:0;background:rgba(2,6,23,.74);backdrop-filter:blur(5px);z-index:4000;display:flex;align-items:center;justify-content:center;padding:16px;opacity:0;pointer-events:none;transition:opacity .25s}
      .ap-auth-overlay.open{opacity:1;pointer-events:auto}
      .ap-auth-box{background:var(--panel,#ffffff);color:var(--heading,#0f172a);border:1px solid var(--border,#e2e8f0);border-radius:20px;width:100%;max-width:460px;max-height:92vh;overflow-y:auto;padding:26px 24px;box-shadow:0 24px 64px rgba(0,0,0,.35);position:relative}
      .ap-auth-close{position:absolute;top:14px;right:14px;width:32px;height:32px;border-radius:50%;border:1px solid var(--border,#e2e8f0);background:transparent;color:var(--gray,#64748b);font-size:16px;cursor:pointer;display:grid;place-items:center}
      .ap-auth-close:hover{background:rgba(220,38,38,.12);color:#ef4444;border-color:rgba(220,38,38,.35)}
      .ap-auth-tabs{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:14px 0 18px;background:rgba(148,163,184,.14);padding:4px;border-radius:12px}
      .ap-auth-tab{padding:9px 12px;border:none;border-radius:9px;background:transparent;color:var(--gray,#64748b);font-family:inherit;font-size:13px;font-weight:700;cursor:pointer;transition:all .2s}
      .ap-auth-tab.active{background:#c83228;color:#fff;box-shadow:0 4px 12px rgba(200,50,40,.28)}
      .ap-auth-field{margin-bottom:11px}
      .ap-auth-field label{display:block;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.7px;margin-bottom:4px;color:var(--heading,#0f172a)}
      .ap-auth-pw-wrap{position:relative}
      .ap-auth-input{width:100%;padding:10px 13px;border-radius:10px;border:1.5px solid var(--border,#e2e8f0);background:var(--panel-soft,#f8fafc);color:var(--heading,#0f172a);font-family:inherit;font-size:13.5px;outline:none;transition:border-color .2s}
      .ap-auth-input:focus{border-color:#c83228}
      .ap-pw-eye{position:absolute;right:10px;top:50%;transform:translateY(-50%);background:none;border:none;cursor:pointer;font-size:14px;opacity:.7;padding:4px}
      .ap-captcha-row{display:flex;align-items:center;gap:8px;margin-bottom:8px}
      .ap-captcha-canvas{border-radius:10px;border:1.5px solid var(--border,#e2e8f0);flex-shrink:0}
      .ap-captcha-refresh{padding:9px 11px;border-radius:10px;border:1px solid var(--border,#e2e8f0);background:var(--panel-soft,#f8fafc);cursor:pointer;font-size:15px}
      .ap-auth-submit{width:100%;padding:11px 18px;border:none;border-radius:26px;background:#c83228;color:#fff;font-family:inherit;font-size:14px;font-weight:700;cursor:pointer;margin-top:4px;transition:background .2s}
      .ap-auth-submit:hover{background:#dc2626}
      .ap-auth-link{background:none;border:none;color:#0284c7;font-family:inherit;font-size:12.5px;font-weight:700;cursor:pointer;padding:0;text-decoration:underline}
      .ap-auth-row{display:flex;justify-content:space-between;align-items:center;margin:8px 0 6px}
      .ap-auth-msg{margin-top:12px;padding:10px 13px;border-radius:10px;font-size:13px;font-weight:600;display:none}
      .ap-auth-msg.error{display:block;background:rgba(239,68,68,.12);border:1px solid rgba(239,68,68,.35);color:#ef4444}
      .ap-auth-msg.success{display:block;background:rgba(34,197,94,.12);border:1px solid rgba(34,197,94,.35);color:#16a34a}
      .ap-auth-profile{background:rgba(2,132,199,.08);border:1px solid rgba(2,132,199,.24);border-radius:14px;padding:14px;margin:12px 0 16px;font-size:13px;line-height:1.7}
      .ap-auth-actions{display:grid;grid-template-columns:1fr 1fr;gap:10px}
      .ap-auth-sec-btn{padding:10px 14px;border-radius:12px;border:1px solid var(--border,#e2e8f0);background:var(--panel-soft,#f8fafc);color:var(--heading,#0f172a);font-family:inherit;font-size:13px;font-weight:700;cursor:pointer;text-align:center;text-decoration:none}
      .ap-auth-sec-btn.danger{border-color:rgba(239,68,68,.35);color:#ef4444;background:rgba(239,68,68,.08)}
      body[data-theme="dark"] .ap-auth-box{background:#0b1424;color:#f1f5f9;border-color:rgba(148,163,184,.2)}
      body[data-theme="dark"] .ap-auth-field label{color:#e2e8f0}
      body[data-theme="dark"] .ap-auth-input,body[data-theme="dark"] .ap-captcha-refresh{background:#111d33;color:#f1f5f9;border-color:rgba(148,163,184,.22)}
      body[data-theme="dark"] .ap-auth-sec-btn{background:#111d33;color:#f1f5f9;border-color:rgba(148,163,184,.22)}
      body[data-theme="dark"] .ap-auth-link{color:#38bdf8}
      .ap-adm-card{padding:15px;border-radius:16px;border:1px solid #cbd5e1;background:#f8fafc;margin-bottom:14px}
      .ap-adm-card label{color:#0f172a!important;opacity:1!important}
      .ap-adm-row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:11px 14px;border-radius:12px;border:1px solid #cbd5e1;background:#f8fafc;margin-bottom:8px;color:#0f172a}
      .ap-adm-id{font-size:14px;font-weight:900;color:#0f172a}
      .ap-adm-meta{font-size:12.5px;color:#475569;margin-left:7px;font-weight:700}
      .ap-adm-main{font-size:10px;background:rgba(200,50,40,.14);color:#c83228;padding:2px 8px;border-radius:999px;font-weight:800;margin-left:6px}
      body[data-theme="dark"] .ap-adm-card{background:#111d33;border-color:rgba(56,189,248,.24)}
      body[data-theme="dark"] .ap-adm-card label{color:#e2e8f0!important}
      body[data-theme="dark"] .ap-adm-row{background:#111d33;border-color:rgba(148,163,184,.24);color:#f8fafc}
      body[data-theme="dark"] .ap-adm-id{color:#38bdf8}
      body[data-theme="dark"] .ap-adm-meta{color:#cbd5e1}
      /* Modern Animated Login & Reset Password Effects */
      .ap-auth-overlay{perspective:1100px}
      .ap-auth-box{transform-style:preserve-3d;transition:transform .28s ease,box-shadow .28s ease,border-color .28s ease;overflow-x:hidden}
      .ap-auth-box form{animation:apFormSlideIn .28s cubic-bezier(.16,1,.3,1)}
      @keyframes apFormSlideIn{from{opacity:0;transform:translateY(10px) scale(.985)}to{opacity:1;transform:translateY(0) scale(1)}}
      .ap-auth-input{transition:border-color .22s ease,box-shadow .22s ease,transform .18s ease}
      .ap-auth-input:focus{border-color:#38bdf8!important;box-shadow:0 0 0 3px rgba(56,189,248,.22),0 8px 20px rgba(2,132,199,.14)!important;transform:translateY(-1px)}
      .ap-pw-meter{height:5px;border-radius:999px;background:rgba(148,163,184,.22);overflow:hidden;margin-top:6px}
      .ap-pw-meter>div{height:100%;width:0;border-radius:999px;transition:width .25s ease,background-color .25s ease}
      .ap-pw-meter-lbl{font-size:11px;font-weight:800;margin-top:3px;color:#94a3b8}
      .ap-3d-lock{width:56px;height:56px;margin:0 auto 8px;border-radius:18px;display:grid;place-items:center;font-size:27px;background:linear-gradient(135deg,#0c2648,#0284c7);box-shadow:0 12px 26px rgba(2,132,199,.42);transition:all .28s cubic-bezier(.16,1,.3,1);animation:apLockFloat 3.4s ease-in-out infinite}
      .ap-auth-box.pw-typing .ap-3d-lock{transform:scale(1.14) rotateY(18deg) translateZ(18px);background:linear-gradient(135deg,#2563eb,#38bdf8);box-shadow:0 0 32px rgba(56,189,248,.75)}
      .ap-auth-box.pw-typing{border-color:rgba(56,189,248,.58)!important;box-shadow:0 24px 68px rgba(2,132,199,.32)!important}
      .ap-auth-box.pw-error{animation:apShake3D .48s cubic-bezier(.36,.07,.19,.97) both;border-color:#ef4444!important;box-shadow:0 0 38px rgba(239,68,68,.55)!important}
      .ap-auth-box.pw-error .ap-3d-lock{background:linear-gradient(135deg,#991b1b,#ef4444)!important;box-shadow:0 0 30px rgba(239,68,68,.7)!important}
      .ap-auth-box.pw-success{border-color:#22c55e!important;box-shadow:0 0 38px rgba(34,197,94,.5)!important}
      .ap-auth-box.pw-success .ap-3d-lock{background:linear-gradient(135deg,#15803d,#22c55e)!important;transform:scale(1.18) rotateZ(-6deg)}
      @keyframes apLockFloat{0%,100%{transform:translateY(0) rotateY(-6deg)}50%{transform:translateY(-5px) rotateY(6deg)}}
      @keyframes apShake3D{0%,100%{transform:translate3d(0,0,0) rotateY(0)}15%{transform:translate3d(-11px,0,10px) rotateY(-6deg)}30%{transform:translate3d(10px,0,10px) rotateY(6deg)}45%{transform:translate3d(-8px,0,6px) rotateY(-4deg)}60%{transform:translate3d(7px,0,6px) rotateY(4deg)}75%{transform:translate3d(-4px,0,0) rotateY(-2deg)}}
      @media(max-width:480px){.ap-auth-btn{padding:5px 10px;font-size:11px}.ap-auth-box{padding:22px 16px}.ap-auth-actions{grid-template-columns:1fr}.ap-adm-card>div{grid-template-columns:1fr!important}}
    `;
    document.head.appendChild(style);

    const modal = document.createElement('div');
    modal.id = 'apAuthModal';
    modal.className = 'ap-auth-overlay';
    modal.innerHTML = `
      <div class="ap-auth-box" role="dialog" aria-modal="true" aria-labelledby="apAuthTitle">
        <button class="ap-auth-close" type="button" id="apAuthClose" aria-label="Close modal">✕</button>
        <div style="text-align:center">
          <div class="ap-3d-lock" id="ap3dLockBadge" aria-hidden="true">🔐</div>
          <div style="font-size:11px;font-weight:800;letter-spacing:1.4px;text-transform:uppercase;color:#c83228">A.P. Enterprises Portal</div>
          <h3 id="apAuthTitle" style="font-family:'Rajdhani',sans-serif;font-size:26px;margin:4px 0 0">Account Login</h3>
        </div>
        <div id="apAuthLoggedOutView">
          <div class="ap-auth-tabs">
            <button type="button" class="ap-auth-tab active" data-auth-tab="login">🔐 Login</button>
            <button type="button" class="ap-auth-tab" data-auth-tab="signup">✨ Sign Up</button>
          </div>
          <form id="apModalLoginForm">
            <div class="ap-auth-field">
              <label for="ap-m-login-id">Email or Account ID</label>
              <input class="ap-auth-input" id="ap-m-login-id" type="text" placeholder="you@gmail.com or Account ID" autocomplete="email" required />
            </div>
            <div class="ap-auth-field">
              <label for="ap-m-login-pw">Password</label>
              <div class="ap-auth-pw-wrap">
                <input class="ap-auth-input" id="ap-m-login-pw" type="password" placeholder="Enter your password" autocomplete="current-password" required />
                <button type="button" class="ap-pw-eye" data-toggle-pw="ap-m-login-pw" aria-label="Show password">👁️</button>
              </div>
            </div>
            <div class="ap-auth-row">
              <span style="font-size:12px;color:var(--gray,#64748b)">Protected by 2FA &amp; lockout</span>
              <button type="button" class="ap-auth-link" id="apOpenResetBtn">Reset Password →</button>
            </div>
            <button type="submit" class="ap-auth-submit">Sign In</button>
            <button type="button" id="apModalPasskeyBtn" class="ap-auth-submit" style="margin-top:8px;background:rgba(15,23,42,0.88);border:1px solid rgba(56,189,248,0.4);color:#e2e8f0">🔑 Sign in with Passkey</button>
          </form>

          <form id="apModalMfaForm" style="display:none">
            <div class="ap-auth-profile" id="apModalMfaInfo">🔐 Enter the 6-digit code from your Authenticator app (or an 8-character backup code).</div>
            <div class="ap-auth-field">
              <label for="ap-m-mfa-code">Authenticator 6-Digit / Backup Code *</label>
              <input class="ap-auth-input" id="ap-m-mfa-code" type="text" placeholder="123456 or XXXX-XXXX" autocomplete="one-time-code" required />
            </div>
            <button type="submit" class="ap-auth-submit">Verify 2FA &amp; Sign In ✅</button>
            <div style="text-align:center;margin-top:10px">
              <button type="button" class="ap-auth-link" id="apMfaBackBtn">← Cancel &amp; Back to Login</button>
            </div>
          </form>

          <form id="apModalSignupForm" style="display:none">
            <div id="apModalSignupStep1">
              <div class="ap-auth-field">
                <label for="ap-m-reg-name">Full Name *</label>
                <input class="ap-auth-input" id="ap-m-reg-name" type="text" placeholder="Your full name" autocomplete="name" required />
              </div>
              <div class="ap-auth-field">
                <label for="ap-m-reg-email">Gmail / Email Address (For OTP) *</label>
                <input class="ap-auth-input" id="ap-m-reg-email" type="email" placeholder="you@gmail.com" autocomplete="email" required />
              </div>
              <div class="ap-auth-field">
                <label for="ap-m-reg-phone">Phone Number (Optional — for RMA calls)</label>
                <input class="ap-auth-input" id="ap-m-reg-phone" type="tel" placeholder="10-digit mobile (optional)" autocomplete="tel" />
              </div>
              <div class="ap-auth-field">
                <label for="ap-m-reg-pw">Password * (8+ chars, letters + numbers)</label>
                <div class="ap-auth-pw-wrap">
                  <input class="ap-auth-input" id="ap-m-reg-pw" type="password" placeholder="Create strong password" autocomplete="new-password" required />
                  <button type="button" class="ap-pw-eye" data-toggle-pw="ap-m-reg-pw" aria-label="Show password">👁️</button>
                </div>
                <div class="ap-pw-meter" id="ap-m-reg-pw-meter"><div></div></div>
                <div class="ap-pw-meter-lbl" id="ap-m-reg-pw-lbl"></div>
              </div>
              <div class="ap-auth-field">
                <label for="ap-m-reg-pw2">Confirm Password *</label>
                <input class="ap-auth-input" id="ap-m-reg-pw2" type="password" placeholder="Re-enter password" autocomplete="new-password" required />
              </div>
              <div class="ap-auth-field">
                <label for="ap-m-captcha-inp">Security Verification (4-Digit CAPTCHA) *</label>
                <div class="ap-captcha-row">
                  <canvas id="apModalCaptchaCanvas" class="ap-captcha-canvas" width="168" height="44"></canvas>
                  <button type="button" class="ap-captcha-refresh" id="apModalCaptchaRefresh" title="Refresh CAPTCHA">🔄</button>
                </div>
                <input class="ap-auth-input" id="ap-m-captcha-inp" type="text" inputmode="numeric" placeholder="Enter 4-digit code above" maxlength="4" autocomplete="off" required />
              </div>
              <button type="submit" class="ap-auth-submit">Send Gmail OTP ✉️</button>
            </div>

            <div id="apModalSignupStep2" style="display:none">
              <div class="ap-auth-profile" id="apModalOtpInfo"></div>
              <div class="ap-auth-field">
                <label for="ap-m-otp-code">Enter 6-Digit Gmail OTP *</label>
                <input class="ap-auth-input" id="ap-m-otp-code" type="text" inputmode="numeric" maxlength="6" placeholder="6-digit OTP" />
              </div>
              <button type="button" class="ap-auth-submit" id="apModalVerifyOtpBtn">Verify OTP &amp; Create Account ✅</button>
              <div class="ap-auth-row" style="margin-top:10px">
                <button type="button" class="ap-auth-link" id="apModalBackStep1Btn">← Edit Details</button>
                <button type="button" class="ap-auth-link" id="apModalResendOtpBtn">Resend Gmail OTP</button>
              </div>
            </div>
          </form>

          <form id="apModalResetForm" style="display:none">
            <div class="ap-auth-field">
              <label for="ap-m-rst-type">Account Type</label>
              <select class="ap-auth-input" id="ap-m-rst-type">
                <option value="customer">Customer Account (Gmail OTP Required)</option>
                <option value="admin">Admin Account (Current Password Required)</option>
              </select>
            </div>
            <div id="apRstCustomerFields">
              <div id="apRstCustStep1">
                <div class="ap-auth-field"><label for="ap-m-rst-email">Registered Gmail / Email *</label><input class="ap-auth-input" id="ap-m-rst-email" type="email" placeholder="you@gmail.com" /></div>
                <button type="button" class="ap-auth-submit" id="apRstSendOtpBtn">Send 6-Digit Reset OTP ✉️</button>
              </div>
              <div id="apRstCustStep2" style="display:none">
                <div class="ap-auth-profile" id="apRstOtpInfo"></div>
                <div class="ap-auth-field"><label for="ap-m-rst-otp">6-Digit Gmail OTP *</label><input class="ap-auth-input" id="ap-m-rst-otp" type="text" inputmode="numeric" maxlength="6" placeholder="e.g. 482910" autocomplete="one-time-code" /></div>
                <div class="ap-auth-field">
                  <label for="ap-m-rst-pw">New Password * (8+ chars, letters + numbers)</label>
                  <div class="ap-auth-pw-wrap">
                    <input class="ap-auth-input" id="ap-m-rst-pw" type="password" placeholder="New password" autocomplete="new-password" />
                    <button type="button" class="ap-pw-eye" data-toggle-pw="ap-m-rst-pw" aria-label="Show password">👁️</button>
                  </div>
                  <div class="ap-pw-meter" id="ap-m-rst-pw-meter"><div></div></div>
                  <div class="ap-pw-meter-lbl" id="ap-m-rst-pw-lbl"></div>
                </div>
                <div class="ap-auth-field"><label for="ap-m-rst-pw2">Confirm New Password *</label><input class="ap-auth-input" id="ap-m-rst-pw2" type="password" placeholder="Confirm new password" autocomplete="new-password" /></div>
                <button type="submit" class="ap-auth-submit">Verify OTP &amp; Reset Password 🔑</button>
                <div class="ap-auth-row" style="margin-top:8px">
                  <button type="button" class="ap-auth-link" id="apRstBackStep1Btn">← Change Email</button>
                  <button type="button" class="ap-auth-link" id="apRstResendOtpBtn">Resend OTP</button>
                </div>
              </div>
            </div>
            <div id="apRstAdminFields" style="display:none">
              <div class="ap-auth-field"><label for="ap-m-rst-admid">Authorized ID *</label><input class="ap-auth-input" id="ap-m-rst-admid" type="text" placeholder="Enter Account ID" /></div>
              <div class="ap-auth-field"><label for="ap-m-rst-admcur">Current Password *</label><input class="ap-auth-input" id="ap-m-rst-admcur" type="password" placeholder="Current password" /></div>
              <div class="ap-auth-field">
                <label for="ap-m-rst-admpw">New Password *</label>
                <div class="ap-auth-pw-wrap">
                  <input class="ap-auth-input" id="ap-m-rst-admpw" type="password" placeholder="New strong password" autocomplete="new-password" />
                  <button type="button" class="ap-pw-eye" data-toggle-pw="ap-m-rst-admpw" aria-label="Show password">👁️</button>
                </div>
                <div class="ap-pw-meter" id="ap-m-rst-admpw-meter"><div></div></div>
                <div class="ap-pw-meter-lbl" id="ap-m-rst-admpw-lbl"></div>
              </div>
              <div class="ap-auth-field"><label for="ap-m-rst-admpw2">Confirm New Password *</label><input class="ap-auth-input" id="ap-m-rst-admpw2" type="password" placeholder="Confirm new password" autocomplete="new-password" /></div>
              <div class="ap-auth-field"><label for="ap-m-rst-admtotp">2FA Authenticator / Backup Code (if 2FA enabled)</label><input class="ap-auth-input" id="ap-m-rst-admtotp" type="text" placeholder="6-digit code or XXXX-XXXX" autocomplete="one-time-code" /></div>
              <button type="submit" class="ap-auth-submit">Update Admin Password 🔑</button>
            </div>
            <div style="text-align:center;margin-top:10px">
              <button type="button" class="ap-auth-link" id="apBackToLoginBtn">← Back to Login</button>
            </div>
          </form>
          <div id="apModalAuthMsg" class="ap-auth-msg"></div>
        </div>
        <div id="apAuthLoggedInView" style="display:none">
          <div class="ap-auth-profile" id="apAuthProfileSummary"></div>
          <div class="ap-auth-actions" id="apAuthLoggedActions"></div>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    let activeChallengeToken = '';
    let activeResetToken = '';
    let pendingMfaToken = '';
    const capCanvas = document.getElementById('apModalCaptchaCanvas');
    const refreshCap = () => createCaptcha(capCanvas);
    refreshCap();

    modal.addEventListener('click', (e) => { if (e.target === modal) closeAuthModal(); });
    document.getElementById('apAuthClose').addEventListener('click', closeAuthModal);
    document.getElementById('apModalCaptchaRefresh').addEventListener('click', refreshCap);
    modal.querySelectorAll('[data-auth-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        switchModalAuthTab(btn.getAttribute('data-auth-tab'));
        if (btn.getAttribute('data-auth-tab') === 'signup') refreshCap();
      });
    });
    document.getElementById('apOpenResetBtn').addEventListener('click', () => {
      activeResetToken = '';
      document.getElementById('apRstCustStep1').style.display = 'block';
      document.getElementById('apRstCustStep2').style.display = 'none';
      switchModalAuthTab('reset');
    });
    document.getElementById('apBackToLoginBtn').addEventListener('click', () => switchModalAuthTab('login'));
    document.getElementById('apMfaBackBtn').addEventListener('click', () => {
      pendingMfaToken = '';
      switchModalAuthTab('login');
    });
    document.getElementById('ap-m-rst-type').addEventListener('change', (e) => {
      const isAdm = e.target.value === 'admin';
      document.getElementById('apRstCustomerFields').style.display = isAdm ? 'none' : 'block';
      document.getElementById('apRstAdminFields').style.display = isAdm ? 'block' : 'none';
    });

    modal.querySelectorAll('[data-toggle-pw]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const input = document.getElementById(btn.getAttribute('data-toggle-pw'));
        if (input) input.type = input.type === 'password' ? 'text' : 'password';
      });
    });

    const authBoxEl = modal.querySelector('.ap-auth-box');
    const lockBadge = document.getElementById('ap3dLockBadge');
    const loginPwEl = document.getElementById('ap-m-login-pw');
    const triggerAuthFx = (state, icon) => {
      if (!authBoxEl) return;
      authBoxEl.classList.remove('pw-error', 'pw-success');
      void authBoxEl.offsetWidth;
      if (state) authBoxEl.classList.add(state);
      if (lockBadge && icon) lockBadge.textContent = icon;
      if (state === 'pw-error') setTimeout(() => { authBoxEl.classList.remove('pw-error'); if (lockBadge) lockBadge.textContent = '🔐'; }, 900);
      if (state === 'pw-success') setTimeout(() => { authBoxEl.classList.remove('pw-success'); }, 1100);
    };
    const bindPwGlow = (el) => {
      if (!el) return;
      el.addEventListener('focus', () => { authBoxEl?.classList.add('pw-typing'); if (lockBadge) lockBadge.textContent = '🛡️'; });
      el.addEventListener('blur', () => { authBoxEl?.classList.remove('pw-typing'); if (lockBadge && !authBoxEl?.classList.contains('pw-error')) lockBadge.textContent = '🔐'; });
      el.addEventListener('input', () => { if (lockBadge) lockBadge.textContent = el.value.length >= 6 ? '🔒' : '🛡️'; });
    };
    const bindPwMeter = (inputId) => {
      const el = document.getElementById(inputId);
      const bar = document.querySelector(`#${inputId}-meter > div`);
      const lbl = document.getElementById(`${inputId}-lbl`);
      if (!el) return;
      bindPwGlow(el);
      if (!bar || !lbl) return;
      const update = () => {
        const v = el.value || '';
        if (!v) { bar.style.width = '0'; lbl.textContent = ''; return; }
        let s = 0;
        if (v.length >= 8) s++;
        if (v.length >= 12) s++;
        if (/[A-Za-z]/.test(v) && /\d/.test(v)) s++;
        if (/[A-Z]/.test(v) && /[a-z]/.test(v)) s++;
        if (/[^A-Za-z0-9]/.test(v)) s++;
        const tiers = [
          { w: '22%', c: '#ef4444', t: 'Weak — add more characters & numbers' },
          { w: '42%', c: '#f59e0b', t: 'Fair — mix letters, numbers & uppercase' },
          { w: '66%', c: '#0ea5e9', t: 'Good password' },
          { w: '85%', c: '#10b981', t: 'Strong password' },
          { w: '100%', c: '#22c55e', t: 'Very strong password 🛡️' }
        ];
        const tier = tiers[Math.min(4, Math.max(0, s - 1))];
        bar.style.width = tier.w;
        bar.style.backgroundColor = tier.c;
        lbl.style.color = tier.c;
        lbl.textContent = tier.t;
      };
      el.addEventListener('input', update);
    };
    bindPwGlow(loginPwEl);
    bindPwGlow(document.getElementById('ap-m-rst-admcur'));
    bindPwMeter('ap-m-reg-pw');
    bindPwMeter('ap-m-rst-pw');
    bindPwMeter('ap-m-rst-admpw');

    document.getElementById('apModalLoginForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const msg = document.getElementById('apModalAuthMsg');
      msg.className = 'ap-auth-msg';
      const res = await loginUnified({
        identifier: document.getElementById('ap-m-login-id').value,
        password: document.getElementById('ap-m-login-pw').value
      });
      if (!res.ok) {
        triggerAuthFx('pw-error', '❌');
        msg.className = 'ap-auth-msg error';
        msg.textContent = res.error;
        return;
      }
      if (res.mfaRequired && res.mfaToken) {
        triggerAuthFx('pw-success', '🔑');
        pendingMfaToken = res.mfaToken;
        document.getElementById('apModalLoginForm').style.display = 'none';
        document.getElementById('apModalMfaForm').style.display = 'block';
        document.getElementById('apModalMfaInfo').innerHTML = `<strong>🔐 2FA Required (${esc(res.label || 'Account')})</strong><br>${esc(res.message || 'Enter your 6-digit Authenticator code or backup code.')}`;
        document.getElementById('ap-m-mfa-code').value = '';
        document.getElementById('ap-m-mfa-code').focus();
        msg.className = 'ap-auth-msg success';
        msg.textContent = 'Password verified! Complete 2FA below.';
        return;
      }
      triggerAuthFx('pw-success', '✅');
      document.getElementById('ap-m-login-pw').value = '';
      if (res.isAdmin && (res.firstLoginSetup || res.user?.mustChangePassword)) {
        msg.className = 'ap-auth-msg success';
        msg.textContent = `Welcome ${res.user.label}! Complete first-login setup…`;
        setTimeout(() => { closeAuthModal(); openFirstLoginSetupModal(); }, 450);
        return;
      }
      msg.className = 'ap-auth-msg success';
      msg.textContent = res.isAdmin ? `Signed in as ${res.user.label}!` : `Welcome back, ${res.user.name}!`;
      setTimeout(() => closeAuthModal(), 650);
    });

    document.getElementById('apModalMfaForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const msg = document.getElementById('apModalAuthMsg');
      msg.className = 'ap-auth-msg';
      const res = await verifyMfaLogin({
        mfaToken: pendingMfaToken,
        code: document.getElementById('ap-m-mfa-code').value
      });
      if (!res.ok) {
        triggerAuthFx('pw-error', '❌');
        msg.className = 'ap-auth-msg error';
        msg.textContent = res.error;
        return;
      }
      triggerAuthFx('pw-success', '✅');
      pendingMfaToken = '';
      document.getElementById('ap-m-mfa-code').value = '';
      document.getElementById('ap-m-login-pw').value = '';
      msg.className = 'ap-auth-msg success';
      msg.textContent = res.isAdmin ? `2FA Verified! Signed in as ${res.user.label}.` : `2FA Verified! Welcome back, ${res.user.name}.`;
      setTimeout(() => closeAuthModal(), 650);
    });

    document.getElementById('apModalPasskeyBtn').addEventListener('click', async () => {
      const msg = document.getElementById('apModalAuthMsg');
      msg.className = 'ap-auth-msg';
      msg.textContent = 'Waiting for Passkey verification…';
      const res = await loginWithPasskey(document.getElementById('ap-m-login-id').value);
      if (!res.ok) {
        triggerAuthFx('pw-error', '❌');
        msg.className = 'ap-auth-msg error';
        msg.textContent = res.error;
        return;
      }
      triggerAuthFx('pw-success', '✅');
      msg.className = 'ap-auth-msg success';
      msg.textContent = res.isAdmin ? `Passkey verified! Signed in as ${res.user.label}.` : `Passkey verified! Welcome back, ${res.user.name}.`;
      setTimeout(() => closeAuthModal(), 650);
    });

    async function sendModalOtpFlow() {
      const msg = document.getElementById('apModalAuthMsg');
      msg.className = 'ap-auth-msg';
      const res = await requestSignupOtp({
        name: document.getElementById('ap-m-reg-name').value,
        phone: document.getElementById('ap-m-reg-phone').value,
        email: document.getElementById('ap-m-reg-email').value,
        password: document.getElementById('ap-m-reg-pw').value,
        confirmPassword: document.getElementById('ap-m-reg-pw2').value,
        captchaId: 'apModalCaptchaCanvas',
        captchaInput: document.getElementById('ap-m-captcha-inp').value
      });
      if (!res.ok) {
        triggerAuthFx('pw-error', '❌');
        msg.className = 'ap-auth-msg error';
        msg.textContent = res.error;
        refreshCap();
        return;
      }
      triggerAuthFx('pw-success', '✉️');
      activeChallengeToken = res.challengeToken;
      document.getElementById('apModalSignupStep1').style.display = 'none';
      document.getElementById('apModalSignupStep2').style.display = 'block';
      document.getElementById('apModalOtpInfo').innerHTML = `
        <strong>✉️ Gmail OTP Verification</strong><br>${esc(res.message)}
      `;
      msg.className = 'ap-auth-msg success';
      msg.textContent = 'OTP sent to your email! Enter the 6-digit code below.';
    }

    document.getElementById('apModalSignupForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      await sendModalOtpFlow();
    });
    document.getElementById('apModalResendOtpBtn').addEventListener('click', sendModalOtpFlow);
    document.getElementById('apModalBackStep1Btn').addEventListener('click', () => {
      document.getElementById('apModalSignupStep2').style.display = 'none';
      document.getElementById('apModalSignupStep1').style.display = 'block';
      refreshCap();
    });
    document.getElementById('apModalVerifyOtpBtn').addEventListener('click', async () => {
      const msg = document.getElementById('apModalAuthMsg');
      msg.className = 'ap-auth-msg';
      const res = await completeSignupWithOtp({
        challengeToken: activeChallengeToken,
        otpCode: document.getElementById('ap-m-otp-code').value
      });
      if (!res.ok) {
        triggerAuthFx('pw-error', '❌');
        msg.className = 'ap-auth-msg error';
        msg.textContent = res.error;
        return;
      }
      triggerAuthFx('pw-success', '✅');
      document.getElementById('apModalSignupForm').reset();
      document.getElementById('ap-m-reg-pw').dispatchEvent(new Event('input'));
      document.getElementById('apModalSignupStep2').style.display = 'none';
      document.getElementById('apModalSignupStep1').style.display = 'block';
      document.getElementById('apModalSignupForm').style.display = 'none';
      let mfaPrompt = document.getElementById('apModalMfaSetupPrompt');
      if (!mfaPrompt) {
        mfaPrompt = document.createElement('div');
        mfaPrompt.id = 'apModalMfaSetupPrompt';
        mfaPrompt.style.cssText = 'animation:apFormSlideIn .3s cubic-bezier(.16,1,.3,1);padding:4px 0';
        mfaPrompt.innerHTML = `
          <div style="text-align:center;margin-bottom:12px">
            <div style="font-size:36px;margin-bottom:4px">🎉</div>
            <h4 style="margin:0;font-family:Rajdhani,sans-serif;font-size:22px">Account Created! Protect It With 2FA?</h4>
            <p style="font-size:12.5px;color:#94a3b8;margin:4px 0 0">Welcome email sent! Turn on Authenticator 2FA in 3 quick steps — or skip for now.</p>
          </div>
          <div style="display:grid;gap:7px;margin-bottom:14px;font-size:12.5px;line-height:1.45">
            <div style="padding:8px 11px;border-radius:10px;background:rgba(56,189,248,.10);border:1px solid rgba(56,189,248,.28)"><strong>Step 1:</strong> Install <em>Google Authenticator</em> or <em>Authy</em> on your phone.</div>
            <div style="padding:8px 11px;border-radius:10px;background:rgba(56,189,248,.10);border:1px solid rgba(56,189,248,.28)"><strong>Step 2:</strong> Scan the QR code shown on our Security page.</div>
            <div style="padding:8px 11px;border-radius:10px;background:rgba(56,189,248,.10);border:1px solid rgba(56,189,248,.28)"><strong>Step 3:</strong> Enter the 6-digit code &amp; save your backup codes.</div>
          </div>
          <div style="display:grid;gap:8px">
            <a href="./security.html?setup=totp" class="ap-auth-submit" style="text-align:center;text-decoration:none;display:block">🛡️ Set Up 2FA Authenticator Now</a>
            <button type="button" id="apSkipMfaSetupBtn" class="ap-auth-sec-btn" style="width:100%;padding:10px">Skip for Now →</button>
          </div>
        `;
        document.getElementById('apAuthLoggedOutView').appendChild(mfaPrompt);
        document.getElementById('apSkipMfaSetupBtn').addEventListener('click', () => {
          mfaPrompt.style.display = 'none';
          closeAuthModal();
        });
      }
      mfaPrompt.style.display = 'block';
      msg.className = 'ap-auth-msg success';
      msg.textContent = `✅ Account ID: ${res.user.userId} — Welcome mail sent!`;
    });

    async function sendModalResetOtp() {
      const msg = document.getElementById('apModalAuthMsg');
      msg.className = 'ap-auth-msg';
      msg.textContent = 'Sending 6-digit OTP to your Gmail…';
      const res = await requestResetOtp(document.getElementById('ap-m-rst-email').value);
      if (!res.ok) {
        triggerAuthFx('pw-error', '❌');
        msg.className = 'ap-auth-msg error';
        msg.textContent = res.error;
        return;
      }
      triggerAuthFx('pw-success', '✉️');
      activeResetToken = res.challengeToken;
      document.getElementById('apRstCustStep1').style.display = 'none';
      document.getElementById('apRstCustStep2').style.display = 'block';
      document.getElementById('apRstOtpInfo').innerHTML = `<strong>✉️ Gmail OTP Required</strong><br>${esc(res.message)}`;
      msg.className = 'ap-auth-msg success';
      msg.textContent = 'Check your Gmail Inbox / Spam for the 6-digit reset OTP.';
    }
    document.getElementById('apRstSendOtpBtn').addEventListener('click', sendModalResetOtp);
    document.getElementById('apRstResendOtpBtn').addEventListener('click', sendModalResetOtp);
    document.getElementById('apRstBackStep1Btn').addEventListener('click', () => {
      activeResetToken = '';
      document.getElementById('apRstCustStep2').style.display = 'none';
      document.getElementById('apRstCustStep1').style.display = 'block';
    });

    document.getElementById('apModalResetForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const msg = document.getElementById('apModalAuthMsg');
      msg.className = 'ap-auth-msg';
      const isAdm = document.getElementById('ap-m-rst-type').value === 'admin';
      const res = isAdm
        ? await resetAdminPassword({
            adminId: document.getElementById('ap-m-rst-admid').value,
            currentPassword: document.getElementById('ap-m-rst-admcur').value,
            newPassword: document.getElementById('ap-m-rst-admpw').value,
            confirmPassword: document.getElementById('ap-m-rst-admpw2').value,
            totpCode: document.getElementById('ap-m-rst-admtotp')?.value || ''
          })
        : await resetUserPassword({
            challengeToken: activeResetToken,
            otp: document.getElementById('ap-m-rst-otp').value,
            newPassword: document.getElementById('ap-m-rst-pw').value,
            confirmPassword: document.getElementById('ap-m-rst-pw2').value
          });
      if (!res.ok) {
        triggerAuthFx('pw-error', '❌');
        msg.className = 'ap-auth-msg error';
        msg.textContent = res.error;
        return;
      }
      triggerAuthFx('pw-success', '✅');
      activeResetToken = '';
      msg.className = 'ap-auth-msg success';
      msg.textContent = res.message;
      document.getElementById('apModalResetForm').reset();
      document.getElementById('ap-m-rst-pw').dispatchEvent(new Event('input'));
      document.getElementById('ap-m-rst-admpw').dispatchEvent(new Event('input'));
      document.getElementById('apRstCustStep1').style.display = 'block';
      document.getElementById('apRstCustStep2').style.display = 'none';
      setTimeout(() => switchModalAuthTab('login'), 1200);
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (modal.classList.contains('open')) closeAuthModal();
        const admMgr = document.getElementById('apAdminMgrModal');
        if (admMgr && admMgr.classList.contains('open')) admMgr.classList.remove('open');
      }
    });
  }

  function switchModalAuthTab(tab) {
    document.querySelectorAll('#apAuthModal [data-auth-tab]').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-auth-tab') === (tab === 'signup' ? 'signup' : 'login'));
    });
    const lf = document.getElementById('apModalLoginForm');
    const mf = document.getElementById('apModalMfaForm');
    const sf = document.getElementById('apModalSignupForm');
    const rf = document.getElementById('apModalResetForm');
    const msg = document.getElementById('apModalAuthMsg');
    if (lf) lf.style.display = tab === 'login' ? 'block' : 'none';
    if (mf) mf.style.display = 'none';
    if (sf) sf.style.display = tab === 'signup' ? 'block' : 'none';
    if (rf) rf.style.display = tab === 'reset' ? 'block' : 'none';
    if (msg) {
      msg.className = 'ap-auth-msg';
      msg.textContent = '';
    }
  }

  function openAuthModal(tab = 'login') {
    ensureAuthModal();
    const session = getSession();
    const outView = document.getElementById('apAuthLoggedOutView');
    const inView = document.getElementById('apAuthLoggedInView');
    const title = document.getElementById('apAuthTitle');
    if (session) {
      outView.style.display = 'none';
      inView.style.display = 'block';
      const actionsEl = document.getElementById('apAuthLoggedActions');
      if (session.isAdmin) {
        title.textContent = `${session.label} (${session.adminId})`;
        document.getElementById('apAuthProfileSummary').innerHTML = `
          <div><strong>Access Role:</strong> ${esc(session.label)}</div>
          <div><strong>Admin ID:</strong> ${esc(session.adminId)}</div>
          <div><strong>Permissions:</strong> ${session.role === 'superadmin' ? 'Full Site, Clients, Admins & RMA Control' : session.role === 'subadmin' ? 'Content, Clients & RMA Updates' : 'Read Only'}</div>
        `;
        actionsEl.innerHTML = `
          <a class="ap-auth-sec-btn" href="./rma.html">⚙️ RMA Admin Panel</a>
          <button type="button" class="ap-auth-sec-btn" id="apModalEditSiteBtn">🛠️ Site Studio (Edit All)</button>
          <button type="button" class="ap-auth-sec-btn" id="apModalEditClientsBtn">🏢 Manage Clients</button>
          ${session.role === 'superadmin' ? `<button type="button" class="ap-auth-sec-btn" id="apModalAdminsBtn">👥 Admin Accounts</button>` : ''}
          <button type="button" class="ap-auth-sec-btn danger" id="apModalLogoutBtn" style="grid-column:1/-1">🚪 Logout</button>
        `;
        document.getElementById('apModalEditSiteBtn').addEventListener('click', () => {
          closeAuthModal();
          if (window.APSite) window.APSite.openAdminCmsModal('brand');
        });
        document.getElementById('apModalEditClientsBtn').addEventListener('click', () => {
          closeAuthModal();
          if (window.APSite) window.APSite.openClientEditorModal();
        });
        const admBtn = document.getElementById('apModalAdminsBtn');
        if (admBtn) admBtn.addEventListener('click', () => {
          closeAuthModal();
          openAdminManagerModal();
        });
      } else {
        title.textContent = `Signed in as ${session.name}`;
        document.getElementById('apAuthProfileSummary').innerHTML = `
          <div><strong>User ID:</strong> ${esc(session.userId)} ${session.phoneVerified ? '<span style="color:#16a34a;font-weight:800">✓ SMS Verified</span>' : ''}</div>
          <div><strong>Email:</strong> ${esc(session.email)}</div>
          <div><strong>Phone:</strong> ${esc(session.phone)}</div>
        `;
        actionsEl.innerHTML = `
          <a class="ap-auth-sec-btn" href="./rma.html">🔧 Open RMA Portal</a>
          <button type="button" class="ap-auth-sec-btn danger" id="apModalLogoutBtn">🚪 Logout</button>
        `;
      }
      document.getElementById('apModalLogoutBtn').addEventListener('click', () => {
        clearSession();
        closeAuthModal();
      });
    } else {
      outView.style.display = 'block';
      inView.style.display = 'none';
      title.textContent = 'Account Login';
      switchModalAuthTab(tab);
      if (tab === 'signup') {
        const c = document.getElementById('apModalCaptchaCanvas');
        if (c) createCaptcha(c);
      }
    }
    document.getElementById('apAuthModal').classList.add('open');
  }

  function closeAuthModal() {
    const modal = document.getElementById('apAuthModal');
    if (modal) modal.classList.remove('open');
  }

  function renderNavAuthState() {
    const session = getSession();
    document.querySelectorAll('[data-auth-trigger], #navAuthBtn').forEach((btn) => {
      btn.classList.remove('logged-in', 'admin-in');
      if (session && session.isAdmin) {
        btn.textContent = '🚪 Logout';
        btn.title = `Signed in as ${session.label} (${session.adminId}) — click to logout`;
        btn.classList.add('admin-in');
        btn.dataset.apLogged = '1';
      } else if (session) {
        btn.textContent = '🚪 Logout';
        btn.title = `Signed in as ${session.name} — click to logout`;
        btn.classList.add('logged-in');
        btn.dataset.apLogged = '1';
      } else {
        btn.textContent = 'Sign In';
        btn.title = 'Login or Sign Up';
        btn.dataset.apLogged = '0';
      }
    });
  }

  function initNavAuth() {
    ensureAuthModal();
    if (document.documentElement.dataset.apNavAuthDelegated !== '1') {
      document.documentElement.dataset.apNavAuthDelegated = '1';
      document.addEventListener('click', (e) => {
        const btn = e.target && e.target.closest ? e.target.closest('[data-auth-trigger], #navAuthBtn') : null;
        if (!btn) return;
        e.preventDefault();
        if (getSession()) {
          clearSession(false);
          closeAuthModal();
          return;
        }
        openAuthModal(btn.getAttribute('data-auth-trigger') || 'login');
      });
    }
    renderNavAuthState();
  }

  // ══════════════════════════════════════
  // REAL-TIME RIGHT-BOTTOM CORNER NOTIFICATIONS
  // ══════════════════════════════════════
  let notifyChannel = null;
  try { notifyChannel = new BroadcastChannel('ap_rma_updates'); } catch {}

  function getStoredNotifications() {
    try {
      const list = JSON.parse(safeStorageGet(localStorage, NOTIFY_KEY, '[]'));
      return Array.isArray(list) ? list : [];
    } catch {
      return [];
    }
  }

  function saveStoredNotifications(list) {
    safeStorageSet(localStorage, NOTIFY_KEY, JSON.stringify(list.slice(0, 12)));
  }

  function ensureNotifyWidget() {
    if (!isAdmin()) return;
    if (document.getElementById('apLiveNotifyRoot')) return;
    const style = document.createElement('style');
    style.textContent = `
      .ap-notify-root{position:fixed;bottom:84px;right:16px;z-index:3400;display:flex;flex-direction:column;align-items:flex-end;gap:10px;max-width:340px;width:calc(100vw - 28px);pointer-events:none}
      .ap-toast-stack{display:flex;flex-direction:column;gap:8px;width:100%}
      .ap-toast{pointer-events:auto;background:var(--panel,#ffffff);color:var(--heading,#0f172a);border:1px solid var(--border,#e2e8f0);border-left:4px solid #c83228;border-radius:14px;padding:12px 14px;box-shadow:0 16px 38px rgba(15,23,42,.22);animation:apToastIn .26s ease;font-size:12.5px}
      @keyframes apToastIn{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:translateY(0)}}
      .ap-toast-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px}
      .ap-toast-title{font-weight:800;font-size:13px;display:flex;align-items:center;gap:6px}
      .ap-toast-dot{width:8px;height:8px;border-radius:50%;background:#22c55e;box-shadow:0 0 0 3px rgba(34,197,94,.25);flex-shrink:0}
      .ap-toast-close{background:none;border:none;color:var(--gray,#64748b);cursor:pointer;font-size:14px;padding:2px}
      .ap-toast-body{color:var(--gray,#64748b);line-height:1.45}
      .ap-toast-foot{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:8px;flex-wrap:wrap}
      .ap-toast-link{font-size:11.5px;font-weight:700;color:#0284c7;text-decoration:none;background:rgba(2,132,199,.1);padding:4px 9px;border-radius:7px}
      .ap-notify-pill{pointer-events:auto;display:inline-flex;align-items:center;gap:8px;background:#0f172a;color:#fff;border:1px solid rgba(56,189,248,.38);padding:8px 14px;border-radius:999px;font-family:inherit;font-size:12px;font-weight:700;cursor:pointer;box-shadow:0 10px 26px rgba(15,23,42,.3)}
      .ap-notify-count{background:#c83228;color:#fff;padding:1px 7px;border-radius:999px;font-size:11px;font-weight:800}
      .ap-notify-drawer{pointer-events:auto;width:100%;max-height:300px;overflow-y:auto;background:var(--panel,#ffffff);color:var(--heading,#0f172a);border:1px solid var(--border,#e2e8f0);border-radius:16px;padding:12px;box-shadow:0 18px 44px rgba(15,23,42,.24);display:none}
      .ap-notify-drawer.open{display:block}
      .ap-nd-item{padding:9px 10px;border-radius:10px;background:var(--panel-soft,#f8fafc);border:1px solid var(--border,#e2e8f0);margin-bottom:7px;font-size:12px}
      .ap-nd-item:last-child{margin-bottom:0}
      body[data-theme="dark"] .ap-toast,body[data-theme="dark"] .ap-notify-drawer{background:#0b1424;color:#f1f5f9;border-color:rgba(148,163,184,.22)}
      body[data-theme="dark"] .ap-nd-item{background:#111d33;border-color:rgba(148,163,184,.18)}
      body[data-theme="dark"] .ap-toast-link{color:#38bdf8;background:rgba(56,189,248,.12)}
    `;
    document.head.appendChild(style);

    const root = document.createElement('div');
    root.id = 'apLiveNotifyRoot';
    root.className = 'ap-notify-root';
    root.innerHTML = `
      <div class="ap-toast-stack" id="apToastStack"></div>
      <div class="ap-notify-drawer" id="apNotifyDrawer">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
          <strong style="font-size:13px">🔔 Live RMA Updates</strong>
          <button type="button" id="apNotifyClearBtn" style="background:none;border:none;color:#ef4444;font-size:11.5px;font-weight:700;cursor:pointer">Clear</button>
        </div>
        <div id="apNotifyHistory"></div>
      </div>
      <button type="button" class="ap-notify-pill" id="apNotifyToggleBtn">
        <span class="ap-toast-dot"></span>
        <span>RMA Live Updates</span>
        <span class="ap-notify-count" id="apNotifyCount">0</span>
      </button>
    `;
    document.body.appendChild(root);

    document.getElementById('apNotifyToggleBtn').addEventListener('click', () => {
      document.getElementById('apNotifyDrawer').classList.toggle('open');
      renderNotifyHistory();
    });
    document.getElementById('apNotifyClearBtn').addEventListener('click', () => {
      saveStoredNotifications([]);
      renderNotifyHistory();
    });
    renderNotifyHistory();
  }

  function renderNotifyHistory() {
    const list = getStoredNotifications();
    const countEl = document.getElementById('apNotifyCount');
    const histEl = document.getElementById('apNotifyHistory');
    if (countEl) countEl.textContent = String(list.length);
    if (!histEl) return;
    if (!list.length) {
      histEl.innerHTML = '<div style="color:var(--gray,#64748b);font-size:12px;padding:6px 2px">No RMA updates yet. Real-time updates appear here.</div>';
      return;
    }
    histEl.innerHTML = list.map((n) => `
      <div class="ap-nd-item">
        <div style="display:flex;justify-content:space-between;gap:6px">
          <strong>${esc(n.rmaId)}</strong>
          <span style="font-size:10.5px;color:var(--gray,#64748b)">${esc(n.timeLabel)}</span>
        </div>
        <div style="margin-top:2px">${esc(n.message)}</div>
        ${n.channels ? `<div style="font-size:10.5px;color:#16a34a;margin-top:3px">${esc(n.channels)}</div>` : ''}
      </div>
    `).join('');
  }

  function showToastCard(item) {
    if (!isAdmin()) return;
    ensureNotifyWidget();
    const stack = document.getElementById('apToastStack');
    if (!stack) return;
    const card = document.createElement('div');
    card.className = 'ap-toast';
    card.innerHTML = `
      <div class="ap-toast-head">
        <span class="ap-toast-title"><span class="ap-toast-dot"></span>${esc(item.title || item.rmaId)}</span>
        <button type="button" class="ap-toast-close" aria-label="Dismiss">✕</button>
      </div>
      <div class="ap-toast-body">${esc(item.message)}</div>
      <div class="ap-toast-foot">
        <span style="font-size:11px;color:var(--gray,#64748b)">${esc(item.channels || 'Real-time update')}</span>
        <a class="ap-toast-link" href="./rma.html?track=${encodeURIComponent(item.rmaId || '')}">Track →</a>
      </div>
    `;
    card.querySelector('.ap-toast-close').addEventListener('click', () => card.remove());
    stack.prepend(card);
    while (stack.children.length > 3) stack.lastElementChild.remove();
    setTimeout(() => { if (card.parentNode) card.remove(); }, 7500);
  }

  function pushRmaNotification(payload, broadcast = true) {
    const item = {
      id: payload.id || `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      rmaId: payload.rmaId || 'RMA',
      title: payload.title || `RMA Update • ${payload.rmaId || ''}`,
      message: payload.message || '',
      channels: payload.channels || '',
      timeLabel: payload.timeLabel || new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
    };
    const list = getStoredNotifications();
    if (!list.some((x) => x.id === item.id)) {
      list.unshift(item);
      saveStoredNotifications(list);
    }
    if (isAdmin()) {
      renderNotifyHistory();
      showToastCard(item);
    }
    if (broadcast && notifyChannel) {
      try { notifyChannel.postMessage(item); } catch {}
    }
  }

  if (notifyChannel) {
    notifyChannel.addEventListener('message', (e) => {
      if (e.data && e.data.rmaId && isAdmin()) {
        showToastCard(e.data);
        renderNotifyHistory();
      }
    });
  }
  window.addEventListener('storage', (e) => {
    if (e.key === NOTIFY_KEY && isAdmin()) renderNotifyHistory();
  });

  let lastSeenUpdateTs = Date.now();
  function startLiveUpdatePolling() {
    if (!isAdmin() || !hasLiveBackend() || livePollTimer) return;
    livePollTimer = setInterval(async () => {
      if (!isAdmin()) {
        clearInterval(livePollTimer);
        livePollTimer = null;
        return;
      }
      const cur = getSession();
      if (!cur) return;
      try {
        const headers = { ...getCsrfHeaders() };
        if (cur.token) headers.Authorization = `Bearer ${cur.token}`;
        const res = await fetch(`${resolveBackendUrl()}/api/rma/updates?since=${lastSeenUpdateTs}`, {
          credentials: 'include',
          headers
        });
        if (res.status === 401) {
          const ok = await trySilentRefresh();
          if (!ok) clearSession(true);
          return;
        }
        if (!res.ok) return;
        const updates = await res.json();
        if (Array.isArray(updates) && updates.length) {
          updates.forEach((u) => {
            pushRmaNotification({
              id: `${u.rmaId}-${u.updatedAt}`,
              rmaId: u.rmaId,
              title: `Live RMA • ${u.rmaId}`,
              message: `${u.deviceType} status updated to ${String(u.status || '').toUpperCase()}`,
              channels: 'Synced from Server'
            }, false);
          });
          lastSeenUpdateTs = Date.now();
        }
      } catch {}
    }, 15000);
  }

  let readyResolve;
  const readyPromise = new Promise((resolve) => { readyResolve = resolve; });

  async function probeAndRestoreSession() {
    const startEpoch = authEpoch;
    try {
      const hRes = await fetch(`${resolveBackendUrl()}/api/health`, { cache: 'no-store' });
      backendConfirmed = hRes.ok;
    } catch {
      backendConfirmed = false;
    }

    if (backendConfirmed && startEpoch === authEpoch) {
      const hasLocalOrCookie = Boolean(getSession() || getCookie('ap_csrf') || inMemoryAccessToken);
      if (hasLocalOrCookie) {
        try {
          const meHeaders = { ...getCsrfHeaders() };
          if (inMemoryAccessToken) meHeaders.Authorization = `Bearer ${inMemoryAccessToken}`;
          const meRes = await fetch(`${resolveBackendUrl()}/api/auth/me?optional=1`, {
            credentials: 'include',
            headers: meHeaders,
            cache: 'no-store'
          });
          if (startEpoch !== authEpoch) {
            if (readyResolve) { readyResolve(getSession()); readyResolve = null; }
            return;
          }
          if (meRes.ok) {
            const data = await meRes.json().catch(() => ({}));
            if (startEpoch !== authEpoch) {
              if (readyResolve) { readyResolve(getSession()); readyResolve = null; }
              return;
            }
            if (data.ok && data.user) {
              setSession(data.user, data.token || '');
            } else if (getSession()) {
              // Clear stale client session so admin/user dashboard never gets permanently stuck
              clearSession(true);
            }
          } else if (meRes.status === 401 && getSession()) {
            clearSession(true);
          }
        } catch {}
      }
    }

    if (readyResolve) {
      readyResolve(getSession());
      readyResolve = null;
    }
  }

  function hasPerm(perm) {
    const sess = getSession();
    if (!sess || !sess.isAdmin) return false;
    if (sess.role === 'superadmin') return true;
    if (!Array.isArray(sess.permissions)) return sess.role === 'subadmin';
    return sess.permissions.includes(perm);
  }

  function openFirstLoginSetupModal() {
    const sess = getSession();
    if (!sess || !sess.isAdmin) return;
    let m = document.getElementById('apFirstLoginModal');
    if (!m) {
      m = document.createElement('div');
      m.id = 'apFirstLoginModal';
      m.className = 'ap-auth-overlay';
      m.innerHTML = `
        <div class="ap-auth-box" style="max-width:460px" role="dialog" aria-modal="true">
          <div style="text-align:center;margin-bottom:12px">
            <div style="font-size:34px;margin-bottom:4px">🛡️</div>
            <h3 style="font-family:'Rajdhani',sans-serif;font-size:25px;margin:0">First-Login Security Setup</h3>
            <p style="font-size:12.5px;color:#94a3b8;margin:4px 0 0">Welcome! Change your temporary password &amp; turn on 2-Step Verification (MFA) for maximum security.</p>
          </div>
          <form id="apFirstLoginForm">
            <div class="ap-auth-field">
              <label for="apFlNewPw">New Password * (8+ chars, letters + numbers)</label>
              <input class="ap-auth-input" id="apFlNewPw" type="password" placeholder="Create your new password" required />
            </div>
            <div class="ap-auth-field">
              <label for="apFlNewPw2">Confirm New Password *</label>
              <input class="ap-auth-input" id="apFlNewPw2" type="password" placeholder="Re-enter new password" required />
            </div>
            <button type="submit" class="ap-auth-submit">Save New Password →</button>
          </form>
          <div style="margin-top:12px;padding:10px 12px;border-radius:11px;background:rgba(56,189,248,.10);border:1px solid rgba(56,189,248,.3);font-size:12px;line-height:1.5">
            <strong>2-Step Verification (2FA / MFA):</strong> Scan a QR code with Google Authenticator / Authy on our Security page — or skip for now.
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px">
            <a href="./security.html?setup=totp" class="ap-auth-sec-btn" style="text-align:center;text-decoration:none">🔐 Set Up 2FA Now</a>
            <button type="button" class="ap-auth-sec-btn" id="apFlSkipBtn">Skip for Now</button>
          </div>
          <div id="apFlMsg" class="ap-auth-msg"></div>
        </div>
      `;
      document.body.appendChild(m);
      document.getElementById('apFlSkipBtn').addEventListener('click', async () => {
        try {
          const s = getSession();
          const data = await apiRequest('/api/rma/admin/first-login-complete', {
            method: 'POST',
            headers: s && s.token ? { Authorization: `Bearer ${s.token}` } : {},
            body: JSON.stringify({})
          });
          if (data && data.user) setSession(data.user, data.token);
        } catch {}
        m.classList.remove('open');
      });
      document.getElementById('apFirstLoginForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const msg = document.getElementById('apFlMsg');
        const pw1 = document.getElementById('apFlNewPw').value;
        const pw2 = document.getElementById('apFlNewPw2').value;
        const err = validatePassword(pw1);
        if (err) { msg.className = 'ap-auth-msg error'; msg.textContent = err; return; }
        if (pw1 !== pw2) { msg.className = 'ap-auth-msg error'; msg.textContent = 'Passwords do not match.'; return; }
        try {
          const s = getSession();
          const data = await apiRequest('/api/rma/admin/first-login-complete', {
            method: 'POST',
            headers: s && s.token ? { Authorization: `Bearer ${s.token}` } : {},
            body: JSON.stringify({ newPassword: pw1 })
          });
          if (data && data.user) setSession(data.user, data.token);
          msg.className = 'ap-auth-msg success';
          msg.textContent = '✅ Password updated! Tap "Set Up 2FA Now" or "Skip for Now".';
        } catch (ex) {
          msg.className = 'ap-auth-msg error';
          msg.textContent = ex.message || 'Unable to save password.';
        }
      });
    }
    m.classList.add('open');
  }

  window.APAuth = {
    esc,
    sha256Hex,
    hasLiveBackend,
    isBackendConfirmed: () => backendConfirmed === true,
    getBackendUrl: () => resolveBackendUrl(),
    createCaptcha,
    verifyCaptcha,
    requestSignupOtp,
    completeSignupWithOtp,
    signupUser,
    loginUser: loginUnified,
    loginUnified,
    verifyMfaLogin,
    loginWithPasskey,
    requestResetOtp,
    resetUserPassword,
    verifyAdmin,
    resetAdminPassword,
    listAdminAccounts,
    createAdminAccount,
    deleteAdminAccount,
    openAdminManagerModal,
    openFirstLoginSetupModal,
    hasPerm,
    getSession,
    setSession,
    getCsrfHeaders,
    trySilentRefresh,
    apiRequest,
    isAdmin,
    isSuperAdmin,
    clearSession,
    logout: clearSession,
    initNavAuth,
    renderNavAuthState,
    maskPhone,
    openAuthModal,
    closeAuthModal,
    whenReady: () => readyPromise,
    onAuthChange(fn) {
      authListeners.add(fn);
    }
  };

  window.APNotify = {
    push: pushRmaNotification
  };

  function bootAuth() {
    initTheme();
    initNavAuth();
    syncNotifyVisibility();
    probeAndRestoreSession();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootAuth);
  } else {
    bootAuth();
  }
})();

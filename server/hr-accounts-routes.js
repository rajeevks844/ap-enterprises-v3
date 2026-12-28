/* A.P. Enterprises — Employee Attendance (Geofenced), Auto-Creds Email, Salary, Field Logs, Expenses & Accounts (Tally 17 + Busy 17 + PDF) */
const crypto = require('node:crypto');
const { hashPassword, verifyPassword, signJwt } = require('./crypto');
const { resolveSmtpConfig, sendSmtpMail, escapeHtml } = require('./mailer');
const { parseXlsxBuffer, parseDelimitedText } = require('./xlsx');
const { parseTallyXml, parseBusy17Xml, parseBusy17Rows, parseCsvBills, extractPdfTextAndBills, buildSalarySummary } = require('./tally-parser');

const DEFAULT_GEOFENCE = {
  enabled: true,
  locationName: 'Nehru Place Office, New Delhi (208 Raja House)',
  lat: 28.5494,
  lng: 77.2519,
  radiusMeters: 100,
  enforcePunchOut: true
};

function istNowParts() {
  const d = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
  const iso = d.toISOString();
  return { date: iso.slice(0, 10), time: iso.slice(11, 16), full: `${iso.slice(0, 10)} ${iso.slice(11, 16)} IST` };
}

function calcMinutesBetween(startStr, endStr) {
  if (!startStr || !endStr) return 0;
  const a = new Date(startStr.replace(' ', 'T').replace(' IST', '+05:30'));
  const b = new Date(endStr.replace(' ', 'T').replace(' IST', '+05:30'));
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return 0;
  return Math.max(0, Math.round((b.getTime() - a.getTime()) / 60000));
}

function haversineMeters(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

function getGeofence(getStore) {
  if (typeof getStore !== 'function') return { ...DEFAULT_GEOFENCE };
  const saved = getStore('attendance_geofence', null);
  if (!saved || typeof saved !== 'object') return { ...DEFAULT_GEOFENCE };
  return {
    enabled: saved.enabled !== false,
    locationName: String(saved.locationName || DEFAULT_GEOFENCE.locationName).slice(0, 140),
    lat: Number.isFinite(Number(saved.lat)) ? Number(saved.lat) : DEFAULT_GEOFENCE.lat,
    lng: Number.isFinite(Number(saved.lng)) ? Number(saved.lng) : DEFAULT_GEOFENCE.lng,
    radiusMeters: Math.max(20, Math.min(100, Number(saved.radiusMeters) || DEFAULT_GEOFENCE.radiusMeters)),
    enforcePunchOut: saved.enforcePunchOut !== false
  };
}

function generateEmpCode(db) {
  const rows = db.prepare('SELECT emp_code FROM employees').all();
  let maxNum = 0;
  for (const r of rows) {
    const m = String(r.emp_code || '').match(/(\d+)$/);
    if (m) maxNum = Math.max(maxNum, Number(m[1]));
  }
  return `EMP-${String(maxNum + 1).padStart(3, '0')}`;
}

function generateTempPassword() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  const bytes = crypto.randomBytes(6);
  let out = 'AP@';
  for (let i = 0; i < 6; i++) out += chars[bytes[i] % chars.length];
  return out;
}

async function sendEmployeeWelcomeEmail({ getStore, config, employee, tempPassword, loginUrl }) {
  try {
    const ints = typeof getStore === 'function' ? getStore('integrations', {}) : {};
    const smtpCfg = resolveSmtpConfig(config, ints?.smtp || {});
    if (!smtpCfg || !smtpCfg.enabled || !smtpCfg.host || !smtpCfg.user || !smtpCfg.pass) {
      return { sent: false, note: 'SMTP not configured — share credentials manually using the Copy button.' };
    }
    const html = `
      <div style="font-family:Segoe UI,Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:14px;background:#f8fafc;color:#0f172a">
        <div style="background:linear-gradient(135deg,#0284c7,#1d4ed8);color:#fff;padding:18px 20px;border-radius:10px;margin-bottom:16px">
          <h2 style="margin:0;font-size:20px">Welcome to A.P. Enterprises!</h2>
          <p style="margin:4px 0 0;font-size:13px;opacity:.92">Your Employee Attendance &amp; Field Portal account is ready</p>
        </div>
        <p style="font-size:14px">Hi <strong>${escapeHtml(employee.name)}</strong>,</p>
        <p style="font-size:13.5px;line-height:1.6">Your employee account has been created by Super Admin. Use the credentials below to log in, mark your live-location attendance at Nehru Place, log field visits, and upload office/visit expense bills.</p>
        <table style="width:100%;border-collapse:collapse;background:#fff;border:1px solid #cbd5e1;border-radius:8px;margin:14px 0;font-size:13.5px">
          <tr><td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;color:#64748b">Employee ID (Login ID)</td><td style="padding:10px 12px;border-bottom:1px solid #e2e8f0"><strong>${escapeHtml(employee.emp_code)}</strong></td></tr>
          <tr><td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;color:#64748b">Registered Email</td><td style="padding:10px 12px;border-bottom:1px solid #e2e8f0"><strong>${escapeHtml(employee.email)}</strong></td></tr>
          <tr><td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;color:#64748b">Password</td><td style="padding:10px 12px;border-bottom:1px solid #e2e8f0"><strong style="color:#0284c7">${escapeHtml(tempPassword)}</strong></td></tr>
          <tr><td style="padding:10px 12px;color:#64748b">Designation</td><td style="padding:10px 12px">${escapeHtml(employee.role_title || 'Staff')}</td></tr>
        </table>
        <div style="text-align:center;margin:18px 0">
          <a href="${escapeHtml(loginUrl)}" style="display:inline-block;padding:11px 24px;border-radius:999px;background:#0284c7;color:#fff;text-decoration:none;font-weight:700">Open Employee Portal →</a>
        </div>
        <p style="font-size:11.5px;color:#64748b;margin:0">Note: Please keep your credentials safe and enable Location (GPS) when punching in/out.</p>
      </div>`;
    const text = `Welcome to A.P. Enterprises, ${employee.name}!\n\nEmployee ID: ${employee.emp_code}\nEmail: ${employee.email}\nPassword: ${tempPassword}\nLogin URL: ${loginUrl}\n`;
    await sendSmtpMail(smtpCfg, {
      to: employee.email,
      subject: `Welcome to A.P. Enterprises — Your Employee Login (${employee.emp_code})`,
      html,
      text
    });
    return { sent: true, note: `Login credentials emailed to ${employee.email}!` };
  } catch (err) {
    return { sent: false, note: `Email failed (${err.message}) — please copy & share credentials manually.` };
  }
}

function isSuperAdmin(auth) {
  return Boolean(auth && auth.type === 'admin' && auth.role === 'superadmin');
}

function hasAccountsAccess(auth, hasAdminPerm) {
  return Boolean(auth && auth.type === 'admin' && (auth.role === 'superadmin' || hasAdminPerm(auth, 'accounts')));
}

function addNotification(db, employeeId, eventType, message) {
  try {
    db.prepare('INSERT INTO employee_notifications (employee_id, event_type, message) VALUES (?, ?, ?)').run(
      employeeId || null,
      String(eventType || 'attendance').slice(0, 40),
      String(message || '').slice(0, 400)
    );
  } catch {}
}

const ALL_EMP_ADMIN_PERMS = ['rma', 'site_content', 'clients', 'offers', 'enquiries', 'mail', 'accounts', 'ip_scanner', 'db_access'];

function parseEmpAdminPerms(raw) {
  if (Array.isArray(raw)) return raw.filter((p) => ALL_EMP_ADMIN_PERMS.includes(String(p)));
  try {
    const arr = JSON.parse(raw || '[]');
    if (Array.isArray(arr)) return arr.filter((p) => ALL_EMP_ADMIN_PERMS.includes(String(p)));
  } catch {}
  return [];
}

function buildUnifiedEmployeeAuth(emp, config) {
  const adminRole = ['subadmin', 'viewer'].includes(emp.admin_role) ? emp.admin_role : '';
  const permissions = adminRole ? parseEmpAdminPerms(emp.admin_permissions_json) : [];
  const hasAdmin = Boolean(adminRole);
  const jwtPayload = {
    sub: `emp:${emp.id}`,
    type: hasAdmin ? 'admin' : 'employee',
    role: hasAdmin ? adminRole : 'employee',
    adminId: hasAdmin ? emp.emp_code : undefined,
    label: emp.name,
    permissions,
    isEmployee: true,
    employeeId: emp.id,
    empCode: emp.emp_code,
    name: emp.name,
    email: emp.email,
    roleTitle: emp.role_title
  };
  const token = signJwt(jwtPayload, config.jwtSecret, 60 * 60 * 12);
  const user = {
    userId: emp.emp_code,
    adminId: hasAdmin ? emp.emp_code : undefined,
    employeeId: emp.id,
    empCode: emp.emp_code,
    name: emp.name,
    label: emp.name,
    email: emp.email,
    phone: emp.phone,
    role: hasAdmin ? adminRole : 'employee',
    roleTitle: emp.role_title,
    permissions,
    isAdmin: hasAdmin,
    isEmployee: true
  };
  return { token, user, isAdmin: hasAdmin, isEmployee: true };
}

function sanitizeEmployee(row, includeSalary = false) {
  if (!row) return null;
  const adminRole = ['subadmin', 'viewer'].includes(row.admin_role) ? row.admin_role : '';
  const out = {
    id: row.id,
    empCode: row.emp_code,
    name: row.name,
    phone: row.phone,
    email: row.email,
    roleTitle: row.role_title,
    department: row.department,
    active: Boolean(row.active),
    joinedDate: row.joined_date,
    adminRole,
    adminPermissions: adminRole ? parseEmpAdminPerms(row.admin_permissions_json) : []
  };
  if (includeSalary) {
    out.monthlySalary = Number(row.monthly_salary || 0);
    out.dailyWorkHours = Number(row.daily_work_hours || 9);
    out.paidLeavesPerMonth = Number(row.paid_leaves_per_month ?? 2);
    out.advanceBalance = Number(row.advance_balance || 0);
  }
  return out;
}

async function handleHrAccountsRoutes({ req, res, m, p, url, db, config, sendJson, readJsonBody, getAuthPayload, hasAdminPerm, uaOf, getStore, setStore }) {
  // ── 1. Public Aggregate Workshop Pulse (ZERO PII!) ──
  if (m === 'GET' && p === '/api/public/rma-pulse') {
    const active = db.prepare("SELECT COUNT(*) c FROM rmas WHERE status IN ('received','diagnosed','repairing','quality')").get().c;
    const ready = db.prepare("SELECT COUNT(*) c FROM rmas WHERE status = 'ready'").get().c;
    const delivered = db.prepare("SELECT COUNT(*) c FROM rmas WHERE status = 'delivered'").get().c;
    const team = db.prepare('SELECT COUNT(*) c FROM employees WHERE active = 1').get().c;
    res.setHeader('Cache-Control', 'public, max-age=20');
    return sendJson(res, 200, { ok: true, activeRepairs: active, readyPickup: ready, deliveredTotal: delivered, techniciansOnline: team });
  }

  // ── 2. Public Homepage Placed Custom Sections ──
  if (m === 'GET' && p === '/api/public/homepage-sections') {
    const rows = db.prepare("SELECT id, slug, title, page_type, sections_json, custom_css FROM cms_pages WHERE status = 'published' AND page_type IN ('top','after-hero','before-footer') ORDER BY id ASC").all();
    const pages = rows.map((r) => {
      let sections = [];
      try { sections = JSON.parse(r.sections_json || '[]'); } catch {}
      return { id: r.id, slug: r.slug, title: r.title, placement: r.page_type, sections };
    });
    res.setHeader('Cache-Control', 'no-store');
    return sendJson(res, 200, { ok: true, pages });
  }

  // ── 2b. Attendance Geofence Policy (Read for Employee/Admin UI, Write strictly Super Admin) ──
  if (m === 'GET' && p === '/api/employees/geofence') {
    const fence = getGeofence(getStore);
    return sendJson(res, 200, { ok: true, geofence: fence });
  }
  if (m === 'PUT' && p === '/api/admin/employees/geofence') {
    const auth = getAuthPayload(req);
    if (!isSuperAdmin(auth)) return sendJson(res, 403, { error: 'Super Admin only.' });
    const body = await readJsonBody(req);
    const lat = Number(body.lat);
    const lng = Number(body.lng);
    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
      return sendJson(res, 400, { error: 'Valid latitude (-90..90) and longitude (-180..180) required.' });
    }
    const next = {
      enabled: body.enabled !== false,
      locationName: String(body.locationName || DEFAULT_GEOFENCE.locationName).trim().slice(0, 140),
      lat: Math.round(lat * 1000000) / 1000000,
      lng: Math.round(lng * 1000000) / 1000000,
      radiusMeters: Math.max(20, Math.min(100, Math.round(Number(body.radiusMeters) || 100))),
      enforcePunchOut: body.enforcePunchOut !== false
    };
    if (typeof setStore === 'function') setStore('attendance_geofence', next);
    return sendJson(res, 200, { ok: true, geofence: next, message: `Attendance location updated to ${next.locationName} (${next.radiusMeters}m radius).` });
  }

  // ── 3. Employee Names Dropdown (for RMA New Repair & Edit) ──
  if (m === 'GET' && p === '/api/employees/names') {
    const auth = getAuthPayload(req);
    if (!auth || !['admin', 'employee'].includes(auth.type)) {
      return sendJson(res, 401, { error: 'Staff login required.' });
    }
    const rows = db.prepare('SELECT id, emp_code, name, role_title, department FROM employees WHERE active = 1 ORDER BY name ASC').all();
    return sendJson(res, 200, { ok: true, employees: rows });
  }

  // ── 4. Unified Employee Login (by EMP-ID / EMP105 / Email — ONE login for both Attendance + Granted Admin/Operator access!) ──
  if (m === 'POST' && p === '/api/employees/login') {
    const body = await readJsonBody(req);
    const identifier = String(body.email || body.empCode || body.identifier || '').trim().toLowerCase();
    const idNorm = identifier.replace(/[\s\-_]+/g, '');
    const password = String(body.password || '').trim();
    if (!identifier || !password) return sendJson(res, 400, { error: 'Employee ID / Email and password are required.' });
    const emp = db.prepare(
      "SELECT * FROM employees WHERE lower(trim(email)) = ? OR lower(trim(emp_code)) = ? OR replace(replace(replace(lower(emp_code), '-', ''), ' ', ''), '_', '') = ?"
    ).get(identifier, identifier, idNorm);
    if (!emp || !emp.active) {
      return sendJson(res, 401, { error: `Employee account "${identifier}" not found or inactive.` });
    }
    if (!verifyPassword(password, emp.password_hash) && !verifyPassword(String(body.password || ''), emp.password_hash)) {
      return sendJson(res, 401, { error: 'Wrong password for this Employee ID. Check spelling/caps or ask Super Admin to reset password.' });
    }
    const unified = buildUnifiedEmployeeAuth(emp, config);
    return sendJson(res, 200, {
      ok: true,
      token: unified.token,
      employeeToken: unified.token,
      user: unified.user,
      isAdmin: unified.isAdmin,
      isEmployee: true,
      employee: sanitizeEmployee(emp, true)
    });
  }

  // ── 5. Employee Self-Service (works with single unified token!) ──
  if (m === 'GET' && p === '/api/employees/me') {
    const auth = getAuthPayload(req);
    if (!auth || !auth.employeeId) return sendJson(res, 401, { error: 'Employee login required.' });
    const emp = db.prepare('SELECT * FROM employees WHERE id = ?').get(auth.employeeId);
    if (!emp || !emp.active) return sendJson(res, 404, { error: 'Employee record not found.' });
    const month = String(url.searchParams.get('month') || istNowParts().date.slice(0, 7));
    const today = istNowParts().date;
    const todayAtt = db.prepare('SELECT * FROM employee_attendance WHERE employee_id = ? AND emp_date = ?').get(emp.id, today) || null;
    const attRows = db.prepare('SELECT * FROM employee_attendance WHERE employee_id = ? AND emp_date LIKE ?').all(emp.id, `${month}%`);
    const leaves = db.prepare("SELECT * FROM employee_leaves WHERE employee_id = ? AND status = 'approved'").all(emp.id);
    const pendingLeaveRequests = db.prepare("SELECT COUNT(*) c FROM employee_leaves WHERE employee_id = ? AND status = 'pending'").get(emp.id).c;
    const expenses = db.prepare('SELECT * FROM employee_expenses WHERE employee_id = ? AND exp_date LIKE ? ORDER BY id DESC').all(emp.id, `${month}%`);
    const advances = db.prepare('SELECT * FROM employee_advances WHERE employee_id = ? ORDER BY id DESC').all(emp.id);
    const workLogs = db.prepare('SELECT * FROM employee_work_logs WHERE employee_id = ? ORDER BY id DESC LIMIT 40').all(emp.id);
    const summary = { ...buildSalarySummary(emp, month, attRows, leaves, expenses, advances), pendingLeaveRequests };
    return sendJson(res, 200, { ok: true, employee: sanitizeEmployee(emp, true), today, todayAttendance: todayAtt, geofence: getGeofence(getStore), pendingLeaveRequests, summary, workLogs, expenses, advances });
  }

  // ── 6. Geofenced Punch In (Nehru Place default, max 100m, Admin-adjustable!) ──
  if (m === 'POST' && p === '/api/employees/punch-in') {
    const auth = getAuthPayload(req);
    if (!auth || !auth.employeeId) return sendJson(res, 401, { error: 'Employee login required.' });
    const body = await readJsonBody(req);
    const now = istNowParts();
    const fence = getGeofence(getStore);
    const lat = body.lat !== undefined && body.lat !== null && body.lat !== '' ? Number(body.lat) : null;
    const lng = body.lng !== undefined && body.lng !== null && body.lng !== '' ? Number(body.lng) : null;
    let distM = null;

    if (fence.enabled) {
      if (lat === null || lng === null || !Number.isFinite(lat) || !Number.isFinite(lng)) {
        return sendJson(res, 403, { error: `Live GPS location is required to mark attendance at ${fence.locationName}. Please enable Location permission and retry.` });
      }
      distM = haversineMeters(lat, lng, fence.lat, fence.lng);
      if (distM > fence.radiusMeters) {
        const distTxt = distM >= 1000 ? `${(distM / 1000).toFixed(2)} km` : `${distM} m`;
        addNotification(db, auth.employeeId, 'geofence_blocked', `⚠️ ${auth.name} tried Punch-In ${distTxt} away from ${fence.locationName}`);
        return sendJson(res, 403, {
          error: `Attendance rejected: You are ${distTxt} away from ${fence.locationName} (allowed: ${fence.radiusMeters}m). Please mark attendance at the office location!`,
          distanceMeters: distM,
          allowedRadiusMeters: fence.radiusMeters,
          locationName: fence.locationName
        });
      }
    } else if (lat !== null && lng !== null && Number.isFinite(lat) && Number.isFinite(lng)) {
      distM = haversineMeters(lat, lng, fence.lat, fence.lng);
    }

    const distSuffix = distM !== null ? ` • ${distM}m from ${fence.locationName}` : '';
    const locText = String(body.locationText || (lat !== null && lng !== null ? `GPS ${lat.toFixed(5)}, ${lng.toFixed(5)}` : 'Location not shared')).slice(0, 140) + distSuffix.slice(0, 80);

    const existing = db.prepare('SELECT * FROM employee_attendance WHERE employee_id = ? AND emp_date = ?').get(auth.employeeId, now.date);
    if (existing && existing.punch_in_at) {
      return sendJson(res, 409, { error: `Already punched in today at ${existing.punch_in_at}.` });
    }
    const [hh, mm] = now.time.split(':').map(Number);
    const status = (hh > 10 || (hh === 10 && mm > 30)) ? 'late' : 'present';
    db.prepare(`
      INSERT INTO employee_attendance (employee_id, emp_date, punch_in_at, punch_in_lat, punch_in_lng, punch_in_location, status, notes, device_info)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(employee_id, emp_date) DO UPDATE SET
        punch_in_at = excluded.punch_in_at,
        punch_in_lat = excluded.punch_in_lat,
        punch_in_lng = excluded.punch_in_lng,
        punch_in_location = excluded.punch_in_location,
        status = excluded.status,
        device_info = excluded.device_info
    `).run(auth.employeeId, now.date, now.full, lat, lng, locText, status, String(body.notes || '').slice(0, 200), String(uaOf(req) || '').slice(0, 180));
    addNotification(db, auth.employeeId, 'punch_in', `🟢 ${auth.name} punched IN at ${now.time} (${status.toUpperCase()}) • ${locText}`);
    return sendJson(res, 200, { ok: true, message: `Attendance marked! Punched IN at ${now.full} (${status.toUpperCase()}) • ${locText}`, status, punchInAt: now.full, location: locText, distanceMeters: distM });
  }

  // ── 7. Geofenced Punch Out ──
  if (m === 'POST' && p === '/api/employees/punch-out') {
    const auth = getAuthPayload(req);
    if (!auth || !auth.employeeId) return sendJson(res, 401, { error: 'Employee login required.' });
    const body = await readJsonBody(req);
    const now = istNowParts();
    const fence = getGeofence(getStore);
    const existing = db.prepare('SELECT * FROM employee_attendance WHERE employee_id = ? AND emp_date = ?').get(auth.employeeId, now.date);
    if (!existing || !existing.punch_in_at) {
      return sendJson(res, 400, { error: 'You must Punch In before Punching Out.' });
    }
    const lat = body.lat !== undefined && body.lat !== null && body.lat !== '' ? Number(body.lat) : null;
    const lng = body.lng !== undefined && body.lng !== null && body.lng !== '' ? Number(body.lng) : null;
    let distM = null;
    if (fence.enabled && fence.enforcePunchOut) {
      if (lat === null || lng === null || !Number.isFinite(lat) || !Number.isFinite(lng)) {
        return sendJson(res, 403, { error: `Live GPS location is required to Punch Out at ${fence.locationName}.` });
      }
      distM = haversineMeters(lat, lng, fence.lat, fence.lng);
      if (distM > fence.radiusMeters) {
        const distTxt = distM >= 1000 ? `${(distM / 1000).toFixed(2)} km` : `${distM} m`;
        return sendJson(res, 403, {
          error: `Punch-Out rejected: You are ${distTxt} away from ${fence.locationName} (allowed: ${fence.radiusMeters}m).`,
          distanceMeters: distM,
          allowedRadiusMeters: fence.radiusMeters
        });
      }
    } else if (lat !== null && lng !== null && Number.isFinite(lat) && Number.isFinite(lng)) {
      distM = haversineMeters(lat, lng, fence.lat, fence.lng);
    }

    const distSuffix = distM !== null ? ` • ${distM}m from office` : '';
    const locText = String(body.locationText || (lat !== null && lng !== null ? `GPS ${lat.toFixed(5)}, ${lng.toFixed(5)}` : 'Location not shared')).slice(0, 140) + distSuffix.slice(0, 80);
    const totalMinutes = calcMinutesBetween(existing.punch_in_at, now.full);
    const nextStatus = totalMinutes > 0 && totalMinutes < 270 ? 'half_day' : existing.status;
    db.prepare(`
      UPDATE employee_attendance
      SET punch_out_at = ?, punch_out_lat = ?, punch_out_lng = ?, punch_out_location = ?, total_minutes = ?, status = ?
      WHERE id = ?
    `).run(now.full, lat, lng, locText, totalMinutes, nextStatus, existing.id);
    const hrs = Math.round((totalMinutes / 60) * 10) / 10;
    addNotification(db, auth.employeeId, 'punch_out', `🔴 ${auth.name} punched OUT at ${now.time} (${hrs}h worked) • ${locText}`);
    return sendJson(res, 200, { ok: true, message: `Punched OUT at ${now.full} (${hrs}h logged) • ${locText}`, punchOutAt: now.full, totalHours: hrs, status: nextStatus, distanceMeters: distM });
  }

  // ── 8. Employee Leave Request / Work Log / Expense Upload ──
  if (m === 'POST' && p === '/api/employees/leaves') {
    const auth = getAuthPayload(req);
    if (!auth || !auth.employeeId) return sendJson(res, 401, { error: 'Employee login required.' });
    const body = await readJsonBody(req);
    const fromDate = String(body.fromDate || '').slice(0, 10);
    const toDate = String(body.toDate || fromDate).slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fromDate)) return sendJson(res, 400, { error: 'Valid From Date is required.' });
    const info = db.prepare('INSERT INTO employee_leaves (employee_id, from_date, to_date, leave_type, reason) VALUES (?, ?, ?, ?, ?)').run(
      auth.employeeId, fromDate, toDate, String(body.leaveType || 'casual').slice(0, 30), String(body.reason || '').slice(0, 300)
    );
    addNotification(db, auth.employeeId, 'leave_request', `📅 ${auth.name} requested leave (${fromDate} to ${toDate})`);
    return sendJson(res, 201, { ok: true, id: Number(info.lastInsertRowid), message: 'Leave request submitted for Super Admin approval.' });
  }

  if (m === 'POST' && p === '/api/employees/work-logs') {
    const auth = getAuthPayload(req);
    if (!auth || !auth.employeeId) return sendJson(res, 401, { error: 'Employee login required.' });
    const body = await readJsonBody(req);
    const task = String(body.taskSummary || '').trim();
    if (!task) return sendJson(res, 400, { error: 'Work / visit summary is required.' });
    const now = istNowParts();
    const lat = body.lat !== undefined && body.lat !== '' ? Number(body.lat) : null;
    const lng = body.lng !== undefined && body.lng !== '' ? Number(body.lng) : null;
    const info = db.prepare(`
      INSERT INTO employee_work_logs (employee_id, log_date, log_time, client_name, location_text, lat, lng, task_summary, rma_ref, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      auth.employeeId,
      String(body.logDate || now.date).slice(0, 10),
      String(body.logTime || now.time).slice(0, 10),
      String(body.clientName || '').slice(0, 120),
      String(body.locationText || (lat !== null && lng !== null ? `${lat.toFixed(5)}, ${lng.toFixed(5)}` : '')).slice(0, 220),
      lat, lng, task.slice(0, 500),
      String(body.rmaRef || '').slice(0, 40),
      String(body.status || 'done').slice(0, 30)
    );
    addNotification(db, auth.employeeId, 'work_log', `🧭 ${auth.name} logged work: ${task.slice(0, 70)}`);
    return sendJson(res, 201, { ok: true, id: Number(info.lastInsertRowid), message: 'Field visit / work log saved!' });
  }

  if (m === 'POST' && p === '/api/employees/expenses') {
    const auth = getAuthPayload(req);
    if (!auth || (!auth.employeeId && !isSuperAdmin(auth))) {
      return sendJson(res, 401, { error: 'Login required.' });
    }
    const body = await readJsonBody(req, 5 * 1024 * 1024);
    const empId = isSuperAdmin(auth) && body.employeeId ? Number(body.employeeId) : Number(auth.employeeId);
    const title = String(body.title || '').trim();
    const amount = Number(body.amount || 0);
    if (!empId || !title || !(amount > 0)) return sendJson(res, 400, { error: 'Employee, title, and positive amount are required.' });
    const billDataUrl = String(body.billDataUrl || '');
    if (billDataUrl) {
      if (!/^data:(image\/(png|jpe?g|webp|gif)|application\/pdf);base64,/i.test(billDataUrl)) {
        return sendJson(res, 400, { error: 'Bill attachment must be an image (PNG/JPG/WebP) or PDF.' });
      }
      if (billDataUrl.length > 3.5 * 1024 * 1024) {
        return sendJson(res, 400, { error: 'Bill attachment must be under 2.5 MB.' });
      }
    }
    const now = istNowParts();
    const info = db.prepare(`
      INSERT INTO employee_expenses (employee_id, exp_date, exp_time, category, title, amount, bill_name, bill_mime, bill_data_url, notes, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      empId,
      String(body.expDate || now.date).slice(0, 10),
      String(body.expTime || now.time).slice(0, 10),
      String(body.category || 'Field Visit').slice(0, 40),
      title.slice(0, 160),
      Math.round(amount * 100) / 100,
      String(body.billName || '').slice(0, 120),
      String(body.billMime || '').slice(0, 80),
      billDataUrl,
      String(body.notes || '').slice(0, 300),
      isSuperAdmin(auth) ? (body.status || 'approved') : 'pending'
    );
    const empRow = db.prepare('SELECT name FROM employees WHERE id = ?').get(empId);
    addNotification(db, empId, 'expense', `🧾 ${empRow?.name || 'Employee'} added expense ₹${amount} — ${title}`);
    return sendJson(res, 201, { ok: true, id: Number(info.lastInsertRowid), message: 'Expense saved with bill!' });
  }

  // ── 9. SUPER ADMIN ONLY: Employees, Auto-Creds + Email, Attendance, Salary & Geofence ──
  if (p.startsWith('/api/admin/employees')) {
    const auth = getAuthPayload(req);
    if (!isSuperAdmin(auth)) {
      return sendJson(res, 403, { error: 'Strictly Super Admin only — attendance, salary & employee logs are restricted.' });
    }

    if (m === 'GET' && p === '/api/admin/employees') {
      const today = istNowParts().date;
      const rows = db.prepare('SELECT * FROM employees ORDER BY active DESC, name ASC').all();
      const employees = rows.map((r) => {
        const att = db.prepare('SELECT * FROM employee_attendance WHERE employee_id = ? AND emp_date = ?').get(r.id, today);
        const adv = db.prepare('SELECT COALESCE(SUM(amount),0) s FROM employee_advances WHERE employee_id = ?').get(r.id).s;
        const exp = db.prepare("SELECT COALESCE(SUM(amount),0) s FROM employee_expenses WHERE employee_id = ? AND status != 'rejected'").get(r.id).s;
        return {
          ...sanitizeEmployee(r, true),
          totalAdvances: Math.round(adv * 100) / 100,
          totalExpenses: Math.round(exp * 100) / 100,
          balanceInHand: Math.round((adv - exp) * 100) / 100,
          todayAttendance: att || null
        };
      });
      return sendJson(res, 200, { ok: true, today, geofence: getGeofence(getStore), employees });
    }

    if (m === 'POST' && p === '/api/admin/employees') {
      const body = await readJsonBody(req);
      const name = String(body.name || '').trim();
      const email = String(body.email || '').trim().toLowerCase();
      if (!name || !email) {
        return sendJson(res, 400, { error: 'Employee name and email are required.' });
      }
      const empCode = String(body.empCode || '').trim().toUpperCase().slice(0, 24) || generateEmpCode(db);
      const plainPassword = String(body.password || '').trim() || generateTempPassword();
      if (plainPassword.length < 6) {
        return sendJson(res, 400, { error: 'Password must be at least 6 characters (or leave blank to auto-generate).' });
      }
      const adminRole = ['subadmin', 'viewer'].includes(body.adminRole) ? body.adminRole : '';
      const adminPerms = adminRole ? parseEmpAdminPerms(body.adminPermissions) : [];
      try {
        const info = db.prepare(`
          INSERT INTO employees (emp_code, name, phone, email, password_hash, role_title, department, monthly_salary, daily_work_hours, paid_leaves_per_month, joined_date, admin_role, admin_permissions_json)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          empCode, name.slice(0, 100), String(body.phone || '').slice(0, 20), email,
          hashPassword(plainPassword), String(body.roleTitle || 'Technician').slice(0, 60),
          String(body.department || 'Service Lab').slice(0, 60),
          Math.max(0, Number(body.monthlySalary || 0)),
          Math.max(1, Number(body.dailyWorkHours || 9)),
          Math.max(0, Number(body.paidLeavesPerMonth ?? 2)),
          String(body.joinedDate || istNowParts().date).slice(0, 10),
          adminRole, JSON.stringify(adminPerms)
        );
        const created = db.prepare('SELECT * FROM employees WHERE id = ?').get(Number(info.lastInsertRowid));
        const host = req.headers.host || 'apenterprises.store';
        const proto = req.headers['x-forwarded-proto'] || 'https';
        const loginUrl = `${proto}://${host}/employees.html`;
        let mailRes = { sent: false, note: 'Email skipped by admin.' };
        if (body.sendEmail !== false) {
          mailRes = await sendEmployeeWelcomeEmail({ getStore, config, employee: created, tempPassword: plainPassword, loginUrl });
        }
        return sendJson(res, 201, {
          ok: true,
          id: Number(info.lastInsertRowid),
          empCode,
          emailSent: mailRes.sent,
          emailNote: mailRes.note,
          generatedCredentials: { empCode, email, password: plainPassword, loginUrl },
          message: `Employee ${name} (${empCode}) created! ${mailRes.note}`
        });
      } catch (err) {
        return sendJson(res, 409, { error: /UNIQUE/i.test(err.message) ? 'Email or Employee ID already exists.' : err.message });
      }
    }

    const empIdMatch = p.match(/^\/api\/admin\/employees\/(\d+)$/);
    if (m === 'PUT' && empIdMatch) {
      const id = Number(empIdMatch[1]);
      const existing = db.prepare('SELECT * FROM employees WHERE id = ?').get(id);
      if (!existing) return sendJson(res, 404, { error: 'Employee not found.' });
      const body = await readJsonBody(req);
      const nextHash = body.password && String(body.password).length >= 6 ? hashPassword(String(body.password)) : existing.password_hash;
      const nextCode = body.empCode !== undefined && String(body.empCode).trim()
        ? String(body.empCode).trim().toUpperCase().slice(0, 24)
        : existing.emp_code;
      const nextEmail = body.email !== undefined && String(body.email).trim()
        ? String(body.email).trim().toLowerCase()
        : existing.email;
      const nextJoined = body.joinedDate !== undefined && /^\d{4}-\d{2}-\d{2}$/.test(String(body.joinedDate))
        ? String(body.joinedDate)
        : existing.joined_date;
      const nextAdminRole = body.adminRole !== undefined
        ? (['subadmin', 'viewer'].includes(body.adminRole) ? body.adminRole : '')
        : (existing.admin_role || '');
      const nextAdminPerms = body.adminPermissions !== undefined
        ? (nextAdminRole ? parseEmpAdminPerms(body.adminPermissions) : [])
        : (nextAdminRole ? parseEmpAdminPerms(existing.admin_permissions_json) : []);
      try {
        db.prepare(`
          UPDATE employees
          SET emp_code = ?, name = ?, email = ?, phone = ?, role_title = ?, department = ?, monthly_salary = ?, daily_work_hours = ?, paid_leaves_per_month = ?, joined_date = ?, active = ?, password_hash = ?, admin_role = ?, admin_permissions_json = ?
          WHERE id = ?
        `).run(
          nextCode,
          String(body.name || existing.name).trim().slice(0, 100),
          nextEmail,
          String(body.phone !== undefined ? body.phone : existing.phone).slice(0, 20),
          String(body.roleTitle !== undefined ? body.roleTitle : existing.role_title).slice(0, 60),
          String(body.department !== undefined ? body.department : existing.department).slice(0, 60),
          body.monthlySalary !== undefined ? Math.max(0, Number(body.monthlySalary)) : existing.monthly_salary,
          body.dailyWorkHours !== undefined ? Math.max(1, Number(body.dailyWorkHours)) : existing.daily_work_hours,
          body.paidLeavesPerMonth !== undefined ? Math.max(0, Number(body.paidLeavesPerMonth)) : existing.paid_leaves_per_month,
          nextJoined,
          body.active !== undefined ? (body.active ? 1 : 0) : existing.active,
          nextHash, nextAdminRole, JSON.stringify(nextAdminPerms), id
        );
      } catch (err) {
        return sendJson(res, 409, { error: /UNIQUE/i.test(err.message) ? 'Email or Employee ID already in use.' : err.message });
      }
      const updated = db.prepare('SELECT * FROM employees WHERE id = ?').get(id);
      return sendJson(res, 200, { ok: true, employee: sanitizeEmployee(updated, true), message: 'Employee profile, salary & portal access updated!' });
    }
    if (m === 'DELETE' && empIdMatch) {
      db.prepare('DELETE FROM employees WHERE id = ?').run(Number(empIdMatch[1]));
      return sendJson(res, 200, { ok: true, message: 'Employee removed.' });
    }

    // ── Bulk Add Employees (CSV / JSON array) ──
    if (m === 'POST' && p === '/api/admin/employees/bulk') {
      const body = await readJsonBody(req);
      let rows = Array.isArray(body.rows) ? body.rows : [];
      if (!rows.length && body.csvText) {
        rows = parseDelimitedText(String(body.csvText));
      }
      if (!rows.length) return sendJson(res, 400, { error: 'Provide employee rows or CSV text.' });
      const createdList = [];
      const skippedList = [];
      for (const raw of rows.slice(0, 200)) {
        const pick = (...keys) => {
          for (const k of keys) {
            if (raw[k] !== undefined && String(raw[k]).trim() !== '') return String(raw[k]).trim();
          }
          return '';
        };
        const name = pick('name', 'fullname', 'empname', 'employee');
        const email = pick('email', 'mail', 'emailid', 'gmail').toLowerCase();
        if (!name || !email) { skippedList.push({ name: name || '?', email, reason: 'Missing name or email' }); continue; }
        const code = (pick('empcode', 'code', 'id', 'empid') || generateEmpCode(db)).toUpperCase().slice(0, 24);
        const pw = pick('password', 'pass') || generateTempPassword();
        try {
          db.prepare(`
            INSERT INTO employees (emp_code, name, phone, email, password_hash, role_title, department, monthly_salary, paid_leaves_per_month, joined_date)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `).run(
            code, name.slice(0, 100), pick('phone', 'mobile', 'contact').slice(0, 20), email,
            hashPassword(pw), pick('roletitle', 'role', 'designation') || 'Technician',
            pick('department', 'dept') || 'Service Lab',
            Math.max(0, Number(pick('monthlysalary', 'salary')) || 0),
            Math.max(0, Number(pick('paidleavespermonth', 'paidleaves', 'leaves')) || 2),
            pick('joineddate', 'joined') || '2027-01-01'
          );
          createdList.push({ empCode: code, name, email, password: pw });
        } catch (err) {
          skippedList.push({ name, email, reason: /UNIQUE/i.test(err.message) ? 'Duplicate email/code' : err.message });
        }
      }
      return sendJson(res, 201, {
        ok: true,
        createdCount: createdList.length,
        skippedCount: skippedList.length,
        created: createdList,
        skipped: skippedList,
        message: `Bulk import complete: ${createdList.length} employee(s) added, ${skippedList.length} skipped.`
      });
    }

    if (m === 'GET' && p === '/api/admin/employees/attendance') {
      const month = String(url.searchParams.get('month') || istNowParts().date.slice(0, 7));
      const empIdFilter = Number(url.searchParams.get('employeeId') || 0);
      const emps = empIdFilter
        ? db.prepare('SELECT * FROM employees WHERE id = ?').all(empIdFilter)
        : db.prepare('SELECT * FROM employees ORDER BY active DESC, name ASC').all();
      const sheets = emps.map((e) => {
        const attRows = db.prepare('SELECT * FROM employee_attendance WHERE employee_id = ? AND emp_date LIKE ?').all(e.id, `${month}%`);
        const leaves = db.prepare("SELECT * FROM employee_leaves WHERE employee_id = ? AND status = 'approved'").all(e.id);
        const pendingLeaveRequests = db.prepare("SELECT COUNT(*) c FROM employee_leaves WHERE employee_id = ? AND status = 'pending'").get(e.id).c;
        const expenses = db.prepare('SELECT * FROM employee_expenses WHERE employee_id = ? AND exp_date LIKE ?').all(e.id, `${month}%`);
        const advances = db.prepare('SELECT * FROM employee_advances WHERE employee_id = ?').all(e.id);
        return { employee: sanitizeEmployee(e, true), pendingLeaveRequests, ...buildSalarySummary(e, month, attRows, leaves, expenses, advances) };
      });
      return sendJson(res, 200, { ok: true, month, startDate: '2027-01-01', sheets });
    }

    if (m === 'POST' && p === '/api/admin/employees/attendance/override') {
      const body = await readJsonBody(req);
      const empId = Number(body.employeeId);
      const empDate = String(body.empDate || '').slice(0, 10);
      const status = String(body.status || 'present');
      if (!empId || !/^\d{4}-\d{2}-\d{2}$/.test(empDate)) return sendJson(res, 400, { error: 'Employee and valid date required.' });
      const dow = new Date(`${empDate}T00:00:00Z`).getUTCDay();
      if (dow === 0) {
        return sendJson(res, 400, { error: 'Sunday is a permanent Holiday — no attendance log is stored on Sundays.' });
      }
      const inVal = body.punchInAt ? String(body.punchInAt).trim().slice(0, 40) : '';
      const outVal = body.punchOutAt ? String(body.punchOutAt).trim().slice(0, 40) : '';
      const totalMins = (inVal && outVal) ? calcMinutesBetween(inVal, outVal) : Number(body.totalMinutes || 0);
      db.prepare(`
        INSERT INTO employee_attendance (employee_id, emp_date, punch_in_at, punch_out_at, status, total_minutes, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(employee_id, emp_date) DO UPDATE SET
          punch_in_at = CASE WHEN ? != '' THEN excluded.punch_in_at ELSE employee_attendance.punch_in_at END,
          punch_out_at = CASE WHEN ? != '' THEN excluded.punch_out_at ELSE employee_attendance.punch_out_at END,
          status = excluded.status,
          total_minutes = CASE WHEN excluded.total_minutes > 0 THEN excluded.total_minutes ELSE employee_attendance.total_minutes END,
          notes = excluded.notes
      `).run(empId, empDate, inVal, outVal, status, totalMins, String(body.notes || 'Admin edited').slice(0, 200), inVal, outVal);
      return sendJson(res, 200, { ok: true, message: `Attendance updated for ${empDate} (${status}).` });
    }

    if (m === 'DELETE' && p === '/api/admin/employees/attendance') {
      const empId = Number(url.searchParams.get('employeeId') || 0);
      const empDate = String(url.searchParams.get('empDate') || '').slice(0, 10);
      if (!empId || !/^\d{4}-\d{2}-\d{2}$/.test(empDate)) return sendJson(res, 400, { error: 'employeeId and empDate required.' });
      db.prepare('DELETE FROM employee_attendance WHERE employee_id = ? AND emp_date = ?').run(empId, empDate);
      return sendJson(res, 200, { ok: true, message: `Cleared attendance entry for ${empDate}.` });
    }

    // ── Bulk Mark Attendance (Date Range or CSV) — Auto-skips Sundays as Holiday! ──
    if (m === 'POST' && p === '/api/admin/employees/attendance/bulk') {
      const body = await readJsonBody(req);
      let applied = 0;
      let skippedSundays = 0;
      const upsert = db.prepare(`
        INSERT INTO employee_attendance (employee_id, emp_date, punch_in_at, punch_out_at, status, notes)
        VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(employee_id, emp_date) DO UPDATE SET
          punch_in_at = COALESCE(NULLIF(excluded.punch_in_at,''), employee_attendance.punch_in_at),
          punch_out_at = COALESCE(NULLIF(excluded.punch_out_at,''), employee_attendance.punch_out_at),
          status = excluded.status,
          notes = excluded.notes
      `);

      if (body.fromDate && body.toDate && Array.isArray(body.employeeIds) && body.employeeIds.length) {
        const status = ['present', 'late', 'half_day', 'leave', 'absent', 'holiday'].includes(body.status) ? body.status : 'present';
        const s = new Date(`${String(body.fromDate).slice(0, 10)}T00:00:00Z`);
        const e = new Date(`${String(body.toDate).slice(0, 10)}T00:00:00Z`);
        for (let d = new Date(s); d <= e && applied < 2000; d.setUTCDate(d.getUTCDate() + 1)) {
          const ds = d.toISOString().slice(0, 10);
          if (d.getUTCDay() === 0) { skippedSundays++; continue; }
          const inStr = body.checkIn ? `${ds} ${body.checkIn} IST` : '';
          const outStr = body.checkOut ? `${ds} ${body.checkOut} IST` : '';
          for (const eid of body.employeeIds) {
            upsert.run(Number(eid), ds, inStr, outStr, status, String(body.notes || 'Bulk entry').slice(0, 200));
            applied++;
          }
        }
      } else if (body.csvText) {
        const lines = String(body.csvText).split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
        for (const line of lines.slice(0, 500)) {
          const [codeRaw, dateRaw, statusRaw, inRaw, outRaw] = line.split(',').map((x) => (x || '').trim());
          if (!codeRaw || !/^\d{4}-\d{2}-\d{2}$/.test(dateRaw || '')) continue;
          const d = new Date(`${dateRaw}T00:00:00Z`);
          if (d.getUTCDay() === 0) { skippedSundays++; continue; }
          const emp = db.prepare('SELECT id FROM employees WHERE lower(emp_code) = ? OR lower(email) = ?').get(codeRaw.toLowerCase(), codeRaw.toLowerCase());
          if (!emp) continue;
          const st = ['present', 'late', 'half_day', 'leave', 'absent', 'holiday'].includes((statusRaw || '').toLowerCase()) ? statusRaw.toLowerCase() : 'present';
          upsert.run(emp.id, dateRaw, inRaw ? `${dateRaw} ${inRaw} IST` : '', outRaw ? `${dateRaw} ${outRaw} IST` : '', st, 'Bulk CSV import');
          applied++;
        }
      } else {
        return sendJson(res, 400, { error: 'Provide employeeIds + fromDate/toDate or csvText.' });
      }
      return sendJson(res, 200, { ok: true, applied, skippedSundays, message: `Bulk attendance applied to ${applied} entry(ies) (${skippedSundays} Sunday(s) kept as Holiday).` });
    }

    if (m === 'GET' && p === '/api/admin/employees/leaves') {
      const rows = db.prepare('SELECT l.*, e.name emp_name, e.emp_code FROM employee_leaves l JOIN employees e ON e.id = l.employee_id ORDER BY l.id DESC LIMIT 200').all();
      return sendJson(res, 200, { ok: true, leaves: rows });
    }
    const lvMatch = p.match(/^\/api\/admin\/employees\/leaves\/(\d+)$/);
    if (m === 'PUT' && lvMatch) {
      const body = await readJsonBody(req);
      const status = ['approved', 'rejected', 'pending'].includes(body.status) ? body.status : 'approved';
      db.prepare('UPDATE employee_leaves SET status = ? WHERE id = ?').run(status, Number(lvMatch[1]));
      return sendJson(res, 200, { ok: true, message: `Leave marked ${status}.` });
    }

    if (m === 'GET' && p === '/api/admin/employees/work-logs') {
      const date = String(url.searchParams.get('date') || '').trim();
      const month = String(url.searchParams.get('month') || '').trim();
      const empId = Number(url.searchParams.get('employeeId') || 0);
      let sql = 'SELECT w.*, e.name emp_name, e.emp_code FROM employee_work_logs w JOIN employees e ON e.id = w.employee_id WHERE 1=1';
      const args = [];
      if (empId) { sql += ' AND w.employee_id = ?'; args.push(empId); }
      if (date) { sql += ' AND w.log_date = ?'; args.push(date); }
      else if (month) { sql += ' AND w.log_date LIKE ?'; args.push(`${month}%`); }
      sql += ' ORDER BY w.log_date DESC, w.id DESC LIMIT 300';
      return sendJson(res, 200, { ok: true, logs: db.prepare(sql).all(...args) });
    }

    if (m === 'GET' && p === '/api/admin/employees/expenses') {
      const date = String(url.searchParams.get('date') || '').trim();
      const month = String(url.searchParams.get('month') || '').trim();
      const empId = Number(url.searchParams.get('employeeId') || 0);
      let sql = 'SELECT x.*, e.name emp_name, e.emp_code FROM employee_expenses x JOIN employees e ON e.id = x.employee_id WHERE 1=1';
      const args = [];
      if (empId) { sql += ' AND x.employee_id = ?'; args.push(empId); }
      if (date) { sql += ' AND x.exp_date = ?'; args.push(date); }
      else if (month) { sql += ' AND x.exp_date LIKE ?'; args.push(`${month}%`); }
      sql += ' ORDER BY x.exp_date DESC, x.id DESC LIMIT 300';
      const rows = db.prepare(sql).all(...args);
      const total = rows.filter((r) => r.status !== 'rejected').reduce((s, r) => s + Number(r.amount || 0), 0);
      return sendJson(res, 200, { ok: true, total: Math.round(total * 100) / 100, expenses: rows });
    }
    const expMatch = p.match(/^\/api\/admin\/employees\/expenses\/(\d+)$/);
    if (m === 'PUT' && expMatch) {
      const body = await readJsonBody(req);
      const status = ['pending', 'approved', 'rejected', 'reimbursed'].includes(body.status) ? body.status : 'approved';
      db.prepare('UPDATE employee_expenses SET status = ? WHERE id = ?').run(status, Number(expMatch[1]));
      return sendJson(res, 200, { ok: true, message: `Expense marked ${status}.` });
    }

    if (m === 'POST' && p === '/api/admin/employees/advances') {
      const body = await readJsonBody(req);
      const empId = Number(body.employeeId);
      const amount = Number(body.amount || 0);
      if (!empId || !(amount > 0)) return sendJson(res, 400, { error: 'Employee and positive amount required.' });
      db.prepare('INSERT INTO employee_advances (employee_id, adv_date, amount, purpose, created_by) VALUES (?, ?, ?, ?, ?)').run(
        empId, String(body.advDate || istNowParts().date).slice(0, 10), Math.round(amount * 100) / 100,
        String(body.purpose || 'Field visit cash advance').slice(0, 200), auth.label || auth.sub
      );
      return sendJson(res, 201, { ok: true, message: `Advance of ₹${amount} recorded!` });
    }

    if (m === 'GET' && p === '/api/admin/employees/notifications') {
      const rows = db.prepare('SELECT * FROM employee_notifications ORDER BY id DESC LIMIT 40').all();
      const unread = db.prepare('SELECT COUNT(*) c FROM employee_notifications WHERE is_read = 0').get().c;
      return sendJson(res, 200, { ok: true, unread, notifications: rows });
    }
    if (m === 'POST' && p === '/api/admin/employees/notifications/read') {
      db.prepare('UPDATE employee_notifications SET is_read = 1 WHERE is_read = 0').run();
      return sendJson(res, 200, { ok: true });
    }
  }

  // ── 10. ADMIN-ONLY: Client Payments, Ledger & Tally 17 / Busy 17 / PDF / CSV / XLSX Import ──
  if (p.startsWith('/api/admin/accounts')) {
    const auth = getAuthPayload(req);
    if (!hasAccountsAccess(auth, hasAdminPerm)) {
      return sendJson(res, 403, { error: 'Admin Accounts / Tally / Busy 17 permission required.' });
    }

    if (m === 'GET' && p === '/api/admin/accounts/summary') {
      const month = String(url.searchParams.get('month') || istNowParts().date.slice(0, 7));
      const allInvoices = db.prepare('SELECT * FROM client_invoices ORDER BY invoice_date DESC, id DESC').all();
      const monthIncome = db.prepare('SELECT COALESCE(SUM(amount),0) s FROM client_payments WHERE payment_date LIKE ?').get(`${month}%`).s;
      const totalIncome = db.prepare('SELECT COALESCE(SUM(amount),0) s FROM client_payments').get().s;
      const monthBilled = db.prepare('SELECT COALESCE(SUM(total_amount),0) s FROM client_invoices WHERE invoice_date LIKE ?').get(`${month}%`).s;
      const totalBilled = allInvoices.reduce((s, r) => s + Number(r.total_amount || 0), 0);
      const totalPaidInv = allInvoices.reduce((s, r) => s + Number(r.paid_amount || 0), 0);
      const totalPending = Math.max(0, totalBilled - totalPaidInv);
      const monthExpenses = db.prepare("SELECT COALESCE(SUM(amount),0) s FROM employee_expenses WHERE exp_date LIKE ? AND status != 'rejected'").get(`${month}%`).s;
      const totalExpenses = db.prepare("SELECT COALESCE(SUM(amount),0) s FROM employee_expenses WHERE status != 'rejected'").get().s;

      const empRows = db.prepare('SELECT id, emp_code, name FROM employees ORDER BY name ASC').all();
      const employeeBalances = empRows.map((e) => {
        const adv = db.prepare('SELECT COALESCE(SUM(amount),0) s FROM employee_advances WHERE employee_id = ?').get(e.id).s;
        const exp = db.prepare("SELECT COALESCE(SUM(amount),0) s FROM employee_expenses WHERE employee_id = ? AND status != 'rejected'").get(e.id).s;
        return { ...e, advances: Math.round(adv * 100) / 100, expenses: Math.round(exp * 100) / 100, remaining: Math.round((adv - exp) * 100) / 100 };
      });
      const totalCashWithEmployees = employeeBalances.reduce((s, e) => s + e.remaining, 0);

      const byClient = new Map();
      for (const inv of allInvoices) {
        const key = inv.client_name.trim().toLowerCase();
        const cur = byClient.get(key) || { clientName: inv.client_name, billed: 0, paid: 0, pending: 0, invoices: 0 };
        cur.billed += Number(inv.total_amount || 0);
        cur.paid += Number(inv.paid_amount || 0);
        cur.pending = Math.max(0, cur.billed - cur.paid);
        cur.invoices++;
        byClient.set(key, cur);
      }

      return sendJson(res, 200, {
        ok: true, month,
        monthIncome: Math.round(monthIncome * 100) / 100,
        totalIncome: Math.round(totalIncome * 100) / 100,
        monthBilled: Math.round(monthBilled * 100) / 100,
        totalBilled: Math.round(totalBilled * 100) / 100,
        totalPending: Math.round(totalPending * 100) / 100,
        monthExpenses: Math.round(monthExpenses * 100) / 100,
        totalExpenses: Math.round(totalExpenses * 100) / 100,
        netCashflowMonth: Math.round((monthIncome - monthExpenses) * 100) / 100,
        totalCashWithEmployees: Math.round(totalCashWithEmployees * 100) / 100,
        employeeBalances,
        clientLedger: Array.from(byClient.values()).sort((a, b) => b.pending - a.pending)
      });
    }

    if (m === 'GET' && p === '/api/admin/accounts/invoices') {
      return sendJson(res, 200, { ok: true, invoices: db.prepare('SELECT * FROM client_invoices ORDER BY invoice_date DESC, id DESC LIMIT 400').all() });
    }
    if (m === 'POST' && p === '/api/admin/accounts/invoices') {
      const body = await readJsonBody(req);
      const clientName = String(body.clientName || '').trim();
      const totalAmount = Number(body.totalAmount || 0);
      const paidAmount = Math.min(totalAmount, Math.max(0, Number(body.paidAmount || 0)));
      if (!clientName || !(totalAmount > 0)) return sendJson(res, 400, { error: 'Client name and positive bill amount are required.' });
      const status = paidAmount >= totalAmount ? 'paid' : (paidAmount > 0 ? 'partial' : 'unpaid');
      const invNo = String(body.invoiceNo || `INV-${Date.now().toString().slice(-6)}`).trim();
      const invDate = String(body.invoiceDate || istNowParts().date).slice(0, 10);
      const info = db.prepare(`
        INSERT INTO client_invoices (invoice_no, client_name, client_phone, client_email, invoice_date, due_date, total_amount, paid_amount, status, source, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        invNo, clientName.slice(0, 140), String(body.clientPhone || '').slice(0, 20),
        String(body.clientEmail || '').slice(0, 120), invDate, String(body.dueDate || '').slice(0, 10),
        Math.round(totalAmount * 100) / 100, Math.round(paidAmount * 100) / 100, status,
        String(body.source || 'manual').slice(0, 20), String(body.notes || '').slice(0, 300)
      );
      if (paidAmount > 0) {
        db.prepare('INSERT INTO client_payments (invoice_id, client_name, payment_date, amount, mode, reference_no, notes, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
          Number(info.lastInsertRowid), clientName, invDate, paidAmount, String(body.mode || 'upi'), invNo, 'Initial payment on bill creation', auth.label || auth.sub
        );
      }
      return sendJson(res, 201, { ok: true, id: Number(info.lastInsertRowid), message: `Invoice ${invNo} saved (${status.toUpperCase()}).` });
    }
    const invDelMatch = p.match(/^\/api\/admin\/accounts\/invoices\/(\d+)$/);
    if (m === 'DELETE' && invDelMatch) {
      db.prepare('DELETE FROM client_invoices WHERE id = ?').run(Number(invDelMatch[1]));
      return sendJson(res, 200, { ok: true, message: 'Invoice deleted.' });
    }

    if (m === 'GET' && p === '/api/admin/accounts/payments') {
      return sendJson(res, 200, { ok: true, payments: db.prepare('SELECT * FROM client_payments ORDER BY payment_date DESC, id DESC LIMIT 400').all() });
    }
    if (m === 'POST' && p === '/api/admin/accounts/payments') {
      const body = await readJsonBody(req);
      const amount = Number(body.amount || 0);
      const invoiceId = body.invoiceId ? Number(body.invoiceId) : null;
      let clientName = String(body.clientName || '').trim();
      if (!(amount > 0)) return sendJson(res, 400, { error: 'Positive payment amount is required.' });
      if (invoiceId) {
        const inv = db.prepare('SELECT * FROM client_invoices WHERE id = ?').get(invoiceId);
        if (!inv) return sendJson(res, 404, { error: 'Invoice not found.' });
        clientName = inv.client_name;
        const nextPaid = Math.min(Number(inv.total_amount), Number(inv.paid_amount || 0) + amount);
        const nextStatus = nextPaid >= Number(inv.total_amount) ? 'paid' : 'partial';
        db.prepare("UPDATE client_invoices SET paid_amount = ?, status = ?, updated_at = datetime('now') WHERE id = ?").run(
          Math.round(nextPaid * 100) / 100, nextStatus, invoiceId
        );
      }
      if (!clientName) return sendJson(res, 400, { error: 'Client name or invoice selection is required.' });
      db.prepare('INSERT INTO client_payments (invoice_id, client_name, payment_date, amount, mode, reference_no, notes, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
        invoiceId, clientName.slice(0, 140), String(body.paymentDate || istNowParts().date).slice(0, 10),
        Math.round(amount * 100) / 100, String(body.mode || 'upi').slice(0, 30),
        String(body.referenceNo || '').slice(0, 80), String(body.notes || '').slice(0, 300), auth.label || auth.sub
      );
      return sendJson(res, 201, { ok: true, message: `Payment of ₹${amount} from ${clientName} recorded!` });
    }

    if (m === 'POST' && p === '/api/admin/accounts/import/preview') {
      const body = await readJsonBody(req, 6 * 1024 * 1024);
      const filename = String(body.filename || 'import').slice(0, 160);
      const lower = filename.toLowerCase();
      const contentType = String(body.importType || 'auto').toLowerCase();
      let entries = [];
      let rawText = '';

      if (contentType === 'pdf' || lower.endsWith('.pdf')) {
        const b64 = String(body.fileBase64 || '').replace(/^data:[^;]+;base64,/, '');
        const out = extractPdfTextAndBills(Buffer.from(b64, 'base64'));
        entries = out.entries;
        rawText = out.rawText;
      } else if (contentType === 'busy_xlsx' || lower.endsWith('.xlsx')) {
        const b64 = String(body.fileBase64 || '').replace(/^data:[^;]+;base64,/, '');
        try {
          const rows = parseXlsxBuffer(Buffer.from(b64, 'base64'));
          entries = parseBusy17Rows(rows, contentType.includes('busy') ? 'busy17' : 'excel');
        } catch (err) {
          return sendJson(res, 400, { error: 'Could not read Excel .xlsx file: ' + err.message });
        }
      } else if (contentType === 'busy_xml' || (contentType === 'auto' && /<(?:Vch|Sale|Purchase|Receipt|Payment|Busy)/i.test(String(body.textContent || '')))) {
        entries = parseBusy17Xml(String(body.textContent || ''));
      } else if (contentType === 'busy_csv') {
        entries = parseBusy17Rows(parseDelimitedText(String(body.textContent || '')), 'busy17');
      } else if (contentType === 'csv' || lower.endsWith('.csv')) {
        const csvTxt = String(body.textContent || '');
        entries = parseCsvBills(csvTxt);
        if (!entries.length) entries = parseBusy17Rows(parseDelimitedText(csvTxt), 'busy17');
      } else {
        entries = parseTallyXml(String(body.textContent || ''));
        if (!entries.length) entries = parseBusy17Xml(String(body.textContent || ''));
      }
      return sendJson(res, 200, { ok: true, filename, detectedType: contentType, count: entries.length, entries, rawText });
    }

    if (m === 'POST' && p === '/api/admin/accounts/import/commit') {
      const body = await readJsonBody(req, 6 * 1024 * 1024);
      const rows = Array.isArray(body.entries) ? body.entries : [];
      if (!rows.length) return sendJson(res, 400, { error: 'No rows selected to import.' });
      let totalAmt = 0;
      let count = 0;
      for (const r of rows) {
        const amt = Number(r.amount || 0);
        if (!(amt > 0)) continue;
        totalAmt += amt;
        count++;
        const party = String(r.partyName || 'Imported Client').slice(0, 140);
        const dt = String(r.date || istNowParts().date).slice(0, 10);
        const invNo = String(r.invoiceNo || `IMP-${count}`).slice(0, 60);
        const src = String(r.source || body.importType || 'tally').slice(0, 20);
        if (r.kind === 'payment') {
          db.prepare('INSERT INTO client_payments (client_name, payment_date, amount, mode, reference_no, notes, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
            party, dt, amt, src === 'busy17' ? 'busy17' : 'tally', invNo, String(r.notes || `${src} Receipt import`).slice(0, 300), auth.label || auth.sub
          );
        } else if (r.kind === 'expense') {
          const fallbackEmp = db.prepare('SELECT id FROM employees ORDER BY id ASC LIMIT 1').get();
          if (fallbackEmp) {
            db.prepare('INSERT INTO employee_expenses (employee_id, exp_date, exp_time, category, title, amount, notes, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
              fallbackEmp.id, dt, '12:00', src === 'busy17' ? 'Busy 17 / Office' : 'Tally / Office', `${party} (${invNo})`.slice(0, 150), amt, String(r.notes || `Imported from ${src}`).slice(0, 300), 'approved'
            );
          } else {
            db.prepare('INSERT INTO client_invoices (invoice_no, client_name, invoice_date, total_amount, paid_amount, status, source, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
              invNo, `[Expense] ${party}`, dt, amt, amt, 'paid', src, String(r.notes || '').slice(0, 300)
            );
          }
        } else {
          const paid = Math.min(amt, Math.max(0, Number(r.paidAmount || 0)));
          const st = paid >= amt ? 'paid' : (paid > 0 ? 'partial' : 'unpaid');
          db.prepare('INSERT INTO client_invoices (invoice_no, client_name, invoice_date, total_amount, paid_amount, status, source, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
            invNo, party, dt, amt, paid, st, src, String(r.notes || '').slice(0, 300)
          );
        }
      }
      db.prepare('INSERT INTO tally_imports (filename, import_type, records_count, total_amount, imported_by) VALUES (?, ?, ?, ?, ?)').run(
        String(body.filename || 'accounting-export').slice(0, 160),
        String(body.importType || 'tally_xml').slice(0, 30),
        count, Math.round(totalAmt * 100) / 100, auth.label || auth.sub
      );
      return sendJson(res, 200, { ok: true, importedCount: count, totalAmount: Math.round(totalAmt * 100) / 100, message: `Imported ${count} record(s) totaling ₹${totalAmt.toLocaleString('en-IN')}!` });
    }

    if (m === 'GET' && p === '/api/admin/accounts/imports') {
      return sendJson(res, 200, { ok: true, imports: db.prepare('SELECT * FROM tally_imports ORDER BY id DESC LIMIT 100').all() });
    }
  }

  return undefined;
}

module.exports = { handleHrAccountsRoutes, haversineMeters, DEFAULT_GEOFENCE, buildUnifiedEmployeeAuth, ALL_EMP_ADMIN_PERMS };

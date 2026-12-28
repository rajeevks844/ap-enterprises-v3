const { DatabaseSync } = require('node:sqlite');
const config = require('./config');
const { hashPassword, randomToken } = require('./crypto');

const db = new DatabaseSync(config.dbPath);

// Pragmas tuned for low-memory AWS Free Tier instances (safe WAL durability)
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA synchronous = NORMAL;
  PRAGMA foreign_keys = ON;
  PRAGMA busy_timeout = 5000;
`);

db.exec(`
  CREATE TABLE IF NOT EXISTS admins (
    admin_id TEXT PRIMARY KEY,
    label TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('superadmin', 'subadmin', 'viewer')),
    password_hash TEXT NOT NULL,
    is_main INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS users (
    user_id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    phone TEXT NOT NULL,
    phone_norm TEXT NOT NULL UNIQUE,
    phone_verified INTEGER NOT NULL DEFAULT 0,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS refresh_tokens (
    token_hash TEXT PRIMARY KEY,
    subject_id TEXT NOT NULL,
    subject_type TEXT NOT NULL CHECK(subject_type IN ('user', 'admin')),
    expires_at INTEGER NOT NULL,
    revoked INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_refresh_subject ON refresh_tokens(subject_id, subject_type);

  CREATE TABLE IF NOT EXISTS otp_challenges (
    token TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    phone TEXT NOT NULL,
    phone_norm TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    otp_hash TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    expires_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS rmas (
    rma_id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    customer_name TEXT NOT NULL,
    phone TEXT NOT NULL,
    phone_norm TEXT NOT NULL,
    email TEXT NOT NULL DEFAULT '',
    device_type TEXT NOT NULL,
    brand TEXT NOT NULL DEFAULT '',
    serial_number TEXT NOT NULL DEFAULT '',
    problem TEXT NOT NULL,
    preferred_contact TEXT NOT NULL DEFAULT 'whatsapp',
    status TEXT NOT NULL DEFAULT 'received' CHECK(status IN ('received','diagnosed','repairing','quality','ready','delivered')),
    technician TEXT NOT NULL DEFAULT '',
    estimated_days INTEGER NOT NULL DEFAULT 0,
    repair_cost INTEGER NOT NULL DEFAULT 0,
    notes TEXT NOT NULL DEFAULT '',
    bill_number TEXT NOT NULL DEFAULT '',
    bill_file_name TEXT NOT NULL DEFAULT '',
    bill_mime_type TEXT NOT NULL DEFAULT '',
    bill_data_url TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at_ms INTEGER NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_rmas_user ON rmas(user_id);
  CREATE INDEX IF NOT EXISTS idx_rmas_phone ON rmas(phone_norm);
  CREATE INDEX IF NOT EXISTS idx_rmas_updated ON rmas(updated_at_ms);

  CREATE TABLE IF NOT EXISTS contacts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    phone TEXT NOT NULL,
    service TEXT NOT NULL DEFAULT 'General',
    message TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'new' CHECK(status IN ('new','contacted','resolved')),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS site_store (
    key TEXT PRIMARY KEY,
    value_json TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS clients (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    company TEXT NOT NULL DEFAULT '',
    email TEXT NOT NULL DEFAULT '',
    phone TEXT NOT NULL DEFAULT '',
    group_tag TEXT NOT NULL DEFAULT 'new',
    notes TEXT NOT NULL DEFAULT '',
    source TEXT NOT NULL DEFAULT 'team',
    created_by TEXT NOT NULL DEFAULT '',
    thank_you_sent INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE INDEX IF NOT EXISTS idx_clients_group ON clients(group_tag);
  CREATE INDEX IF NOT EXISTS idx_clients_email ON clients(email);

  CREATE TABLE IF NOT EXISTS password_reset_otps (
    token TEXT PRIMARY KEY,
    email TEXT NOT NULL,
    user_id TEXT NOT NULL,
    otp_hash TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    expires_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_pw_reset_email ON password_reset_otps(email);

  CREATE TABLE IF NOT EXISTS mfa_totp (
    subject_id TEXT NOT NULL,
    subject_type TEXT NOT NULL CHECK(subject_type IN ('user', 'admin')),
    secret_enc TEXT NOT NULL,
    enabled INTEGER NOT NULL DEFAULT 0,
    backup_hashes_json TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    verified_at TEXT,
    PRIMARY KEY(subject_id, subject_type)
  );

  CREATE TABLE IF NOT EXISTS webauthn_credentials (
    cred_id TEXT PRIMARY KEY,
    subject_id TEXT NOT NULL,
    subject_type TEXT NOT NULL CHECK(subject_type IN ('user', 'admin')),
    public_key_spki TEXT NOT NULL,
    alg INTEGER NOT NULL,
    counter INTEGER NOT NULL DEFAULT 0,
    label TEXT NOT NULL DEFAULT 'Passkey',
    transports_json TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    last_used_at TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_webauthn_subject ON webauthn_credentials(subject_id, subject_type);

  CREATE TABLE IF NOT EXISTS security_challenges (
    challenge TEXT PRIMARY KEY,
    purpose TEXT NOT NULL,
    subject_id TEXT NOT NULL DEFAULT '',
    subject_type TEXT NOT NULL DEFAULT '',
    expires_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS security_audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event TEXT NOT NULL,
    actor_id TEXT NOT NULL DEFAULT '',
    actor_type TEXT NOT NULL DEFAULT '',
    ip TEXT NOT NULL DEFAULT '',
    user_agent TEXT NOT NULL DEFAULT '',
    detail TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX IF NOT EXISTS idx_sec_audit_actor ON security_audit_logs(actor_id, actor_type, id DESC);

  CREATE TABLE IF NOT EXISTS login_lockouts (
    key TEXT PRIMARY KEY,
    fails INTEGER NOT NULL DEFAULT 0,
    locked_until INTEGER NOT NULL DEFAULT 0,
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS admin_change_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    actor_id TEXT NOT NULL,
    actor_name TEXT NOT NULL DEFAULT '',
    entity_type TEXT NOT NULL,
    entity_id TEXT NOT NULL DEFAULT '',
    action TEXT NOT NULL,
    summary TEXT NOT NULL,
    before_json TEXT,
    after_json TEXT,
    undone INTEGER NOT NULL DEFAULT 0,
    undone_by TEXT NOT NULL DEFAULT '',
    undone_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX IF NOT EXISTS idx_change_logs_created ON admin_change_logs(id DESC);
  CREATE INDEX IF NOT EXISTS idx_rmas_serial ON rmas(serial_number);

  CREATE TABLE IF NOT EXISTS domain_mailboxes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    address TEXT NOT NULL UNIQUE,
    local_part TEXT NOT NULL,
    domain TEXT NOT NULL,
    display_name TEXT NOT NULL DEFAULT '',
    department TEXT NOT NULL DEFAULT 'General',
    forward_to TEXT NOT NULL DEFAULT '',
    quota_mb INTEGER NOT NULL DEFAULT 1024,
    active INTEGER NOT NULL DEFAULT 1,
    notes TEXT NOT NULL DEFAULT '',
    created_by TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX IF NOT EXISTS idx_mailboxes_domain ON domain_mailboxes(domain);

  CREATE TABLE IF NOT EXISTS sent_emails (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    from_address TEXT NOT NULL,
    from_name TEXT NOT NULL DEFAULT '',
    to_address TEXT NOT NULL,
    cc_address TEXT NOT NULL DEFAULT '',
    subject TEXT NOT NULL,
    body_preview TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'sent',
    error_text TEXT NOT NULL DEFAULT '',
    sent_by TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX IF NOT EXISTS idx_sent_emails_created ON sent_emails(id DESC);

  CREATE TABLE IF NOT EXISTS cms_pages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slug TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    seo_title TEXT NOT NULL DEFAULT '',
    seo_description TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','published','scheduled')),
    page_type TEXT NOT NULL DEFAULT 'page',
    sections_json TEXT NOT NULL DEFAULT '[]',
    custom_css TEXT NOT NULL DEFAULT '',
    updated_by TEXT NOT NULL DEFAULT '',
    published_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX IF NOT EXISTS idx_cms_pages_status ON cms_pages(status);

  CREATE TABLE IF NOT EXISTS social_posts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    caption TEXT NOT NULL DEFAULT '',
    media_type TEXT NOT NULL DEFAULT 'card' CHECK(media_type IN ('video','image','card')),
    media_url TEXT NOT NULL DEFAULT '',
    gradient_css TEXT NOT NULL DEFAULT 'linear-gradient(160deg,#0f172a 0%,#0369a1 55%,#7c3aed 100%)',
    cta_label TEXT NOT NULL DEFAULT 'Open Feature',
    cta_url TEXT NOT NULL DEFAULT './rma.html',
    tags TEXT NOT NULL DEFAULT '',
    likes INTEGER NOT NULL DEFAULT 0,
    author TEXT NOT NULL DEFAULT 'A.P. Enterprises',
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS security_reset_requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    identifier TEXT NOT NULL,
    email TEXT NOT NULL DEFAULT '',
    request_type TEXT NOT NULL DEFAULT 'password' CHECK(request_type IN ('password','2fa','passkey','locked')),
    reason TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected','completed')),
    admin_reply TEXT NOT NULL DEFAULT '',
    review_token_hash TEXT NOT NULL DEFAULT '',
    token_expires_at INTEGER NOT NULL DEFAULT 0,
    ip TEXT NOT NULL DEFAULT '',
    device_info TEXT NOT NULL DEFAULT '',
    location TEXT NOT NULL DEFAULT '',
    reviewed_by TEXT NOT NULL DEFAULT '',
    reviewed_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX IF NOT EXISTS idx_sec_reset_status ON security_reset_requests(status, id DESC);

  CREATE TABLE IF NOT EXISTS network_devices (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    device_type TEXT NOT NULL DEFAULT 'camera' CHECK(device_type IN ('camera','nvr','dvr','router','wifi','other')),
    ip TEXT NOT NULL,
    port INTEGER NOT NULL DEFAULT 80,
    rtsp_port INTEGER NOT NULL DEFAULT 554,
    onvif_port INTEGER NOT NULL DEFAULT 8899,
    vendor TEXT NOT NULL DEFAULT '',
    model TEXT NOT NULL DEFAULT '',
    customer_site TEXT NOT NULL DEFAULT '',
    web_url TEXT NOT NULL DEFAULT '',
    rtsp_url TEXT NOT NULL DEFAULT '',
    snapshot_url TEXT NOT NULL DEFAULT '',
    username TEXT NOT NULL DEFAULT '',
    password_enc TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'unknown',
    last_latency_ms INTEGER NOT NULL DEFAULT 0,
    last_checked_at TEXT,
    notes TEXT NOT NULL DEFAULT '',
    created_by TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX IF NOT EXISTS idx_net_dev_ip ON network_devices(ip);
`);

// Safe additive migrations for existing databases
function ensureColumn(table, column, defSql) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name);
  if (!cols.includes(column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${defSql}`);
  }
}
ensureColumn('admins', 'email', "TEXT NOT NULL DEFAULT ''");
ensureColumn('admins', 'permissions_json', `TEXT NOT NULL DEFAULT '["rma","site_content","clients","offers","enquiries"]'`);
ensureColumn('admins', 'must_change_password', 'INTEGER NOT NULL DEFAULT 0');
ensureColumn('admins', 'first_login_done', 'INTEGER NOT NULL DEFAULT 1');
ensureColumn('sent_emails', 'folder', "TEXT NOT NULL DEFAULT 'sent'");
ensureColumn('sent_emails', 'starred', 'INTEGER NOT NULL DEFAULT 0');
ensureColumn('sent_emails', 'body_html', "TEXT NOT NULL DEFAULT ''");
ensureColumn('sent_emails', 'body_text', "TEXT NOT NULL DEFAULT ''");
ensureColumn('sent_emails', 'is_read', 'INTEGER NOT NULL DEFAULT 1');
ensureColumn('sent_emails', 'bcc_address', "TEXT NOT NULL DEFAULT ''");
ensureColumn('security_audit_logs', 'device_os', "TEXT NOT NULL DEFAULT ''");
ensureColumn('security_audit_logs', 'device_model', "TEXT NOT NULL DEFAULT ''");
ensureColumn('security_audit_logs', 'browser', "TEXT NOT NULL DEFAULT ''");
ensureColumn('security_audit_logs', 'location', "TEXT NOT NULL DEFAULT ''");
ensureColumn('rmas', 'priority', "TEXT NOT NULL DEFAULT 'normal'");
ensureColumn('rmas', 'warranty_status', "TEXT NOT NULL DEFAULT 'out_of_warranty'");
ensureColumn('rmas', 'accessories', "TEXT NOT NULL DEFAULT ''");
ensureColumn('rmas', 'parts_cost', 'INTEGER NOT NULL DEFAULT 0');
ensureColumn('rmas', 'labor_cost', 'INTEGER NOT NULL DEFAULT 0');
ensureColumn('rmas', 'sla_due_date', "TEXT NOT NULL DEFAULT ''");
ensureColumn('cms_pages', 'notify_target', "TEXT NOT NULL DEFAULT 'inbox'");

db.exec(`
  CREATE TABLE IF NOT EXISTS employees (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    emp_code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    phone TEXT NOT NULL DEFAULT '',
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role_title TEXT NOT NULL DEFAULT 'Technician',
    department TEXT NOT NULL DEFAULT 'Service Lab',
    monthly_salary REAL NOT NULL DEFAULT 0,
    daily_work_hours REAL NOT NULL DEFAULT 9,
    paid_leaves_per_month INTEGER NOT NULL DEFAULT 2,
    advance_balance REAL NOT NULL DEFAULT 0,
    active INTEGER NOT NULL DEFAULT 1,
    joined_date TEXT NOT NULL DEFAULT (date('now')),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS employee_attendance (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    employee_id INTEGER NOT NULL,
    emp_date TEXT NOT NULL,
    punch_in_at TEXT,
    punch_in_lat REAL,
    punch_in_lng REAL,
    punch_in_location TEXT NOT NULL DEFAULT '',
    punch_out_at TEXT,
    punch_out_lat REAL,
    punch_out_lng REAL,
    punch_out_location TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'present',
    total_minutes INTEGER NOT NULL DEFAULT 0,
    notes TEXT NOT NULL DEFAULT '',
    device_info TEXT NOT NULL DEFAULT '',
    UNIQUE(employee_id, emp_date)
  );
  CREATE INDEX IF NOT EXISTS idx_emp_att_date ON employee_attendance(emp_date);

  CREATE TABLE IF NOT EXISTS employee_leaves (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    employee_id INTEGER NOT NULL,
    from_date TEXT NOT NULL,
    to_date TEXT NOT NULL,
    leave_type TEXT NOT NULL DEFAULT 'casual',
    reason TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'pending',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS employee_work_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    employee_id INTEGER NOT NULL,
    log_date TEXT NOT NULL,
    log_time TEXT NOT NULL DEFAULT '',
    client_name TEXT NOT NULL DEFAULT '',
    location_text TEXT NOT NULL DEFAULT '',
    lat REAL,
    lng REAL,
    task_summary TEXT NOT NULL,
    rma_ref TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'done',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX IF NOT EXISTS idx_emp_work_date ON employee_work_logs(log_date DESC);

  CREATE TABLE IF NOT EXISTS employee_expenses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    employee_id INTEGER NOT NULL,
    exp_date TEXT NOT NULL,
    exp_time TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL DEFAULT 'Field Visit',
    title TEXT NOT NULL,
    amount REAL NOT NULL DEFAULT 0,
    bill_name TEXT NOT NULL DEFAULT '',
    bill_mime TEXT NOT NULL DEFAULT '',
    bill_data_url TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'pending',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX IF NOT EXISTS idx_emp_exp_date ON employee_expenses(exp_date DESC);

  CREATE TABLE IF NOT EXISTS employee_advances (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    employee_id INTEGER NOT NULL,
    adv_date TEXT NOT NULL,
    amount REAL NOT NULL DEFAULT 0,
    purpose TEXT NOT NULL DEFAULT '',
    created_by TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS employee_notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    employee_id INTEGER,
    event_type TEXT NOT NULL DEFAULT 'attendance',
    message TEXT NOT NULL,
    is_read INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS client_invoices (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    invoice_no TEXT NOT NULL,
    client_name TEXT NOT NULL,
    client_phone TEXT NOT NULL DEFAULT '',
    client_email TEXT NOT NULL DEFAULT '',
    invoice_date TEXT NOT NULL,
    due_date TEXT NOT NULL DEFAULT '',
    total_amount REAL NOT NULL DEFAULT 0,
    paid_amount REAL NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'unpaid',
    source TEXT NOT NULL DEFAULT 'manual',
    notes TEXT NOT NULL DEFAULT '',
    raw_ref TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX IF NOT EXISTS idx_client_inv_date ON client_invoices(invoice_date DESC);

  CREATE TABLE IF NOT EXISTS client_payments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    invoice_id INTEGER,
    client_name TEXT NOT NULL,
    payment_date TEXT NOT NULL,
    amount REAL NOT NULL DEFAULT 0,
    mode TEXT NOT NULL DEFAULT 'upi',
    reference_no TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    created_by TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX IF NOT EXISTS idx_client_pay_date ON client_payments(payment_date DESC);

  CREATE TABLE IF NOT EXISTS tally_imports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    filename TEXT NOT NULL,
    import_type TEXT NOT NULL DEFAULT 'tally_xml',
    records_count INTEGER NOT NULL DEFAULT 0,
    total_amount REAL NOT NULL DEFAULT 0,
    imported_by TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);
ensureColumn('employees', 'admin_role', "TEXT NOT NULL DEFAULT ''");
ensureColumn('employees', 'admin_permissions_json', "TEXT NOT NULL DEFAULT '[]'");

function normalizePhone(phone) {
  return String(phone || '').replace(/[^\d]/g, '').slice(-10);
}

function createSampleInvoiceSvgUrl(rmaId, customer, device, cost) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="680" height="420" viewBox="0 0 680 420">
    <rect width="680" height="420" fill="#ffffff"/>
    <rect width="680" height="84" fill="#0a1628"/>
    <text x="32" y="42" font-family="Arial,sans-serif" font-size="24" font-weight="bold" fill="#ffffff">A.P. ENTERPRISES — SERVICE INVOICE</text>
    <text x="32" y="66" font-family="Arial,sans-serif" font-size="13" fill="#00b4d8">208 Raja House, Nehru Place, New Delhi | GSTIN: 07BXNPS0631Q2ZR</text>
    <text x="32" y="130" font-family="Arial,sans-serif" font-size="16" font-weight="bold" fill="#0a1628">RMA ID: ${rmaId}</text>
    <text x="32" y="160" font-family="Arial,sans-serif" font-size="15" fill="#333333">Customer: ${customer}</text>
    <text x="32" y="188" font-family="Arial,sans-serif" font-size="15" fill="#333333">Device: ${device}</text>
    <line x1="32" y1="220" x2="648" y2="220" stroke="#d0e4f7" stroke-width="2"/>
    <text x="32" y="260" font-family="Arial,sans-serif" font-size="18" font-weight="bold" fill="#c0392b">Total Repair Amount: Rs. ${cost}</text>
    <text x="32" y="300" font-family="Arial,sans-serif" font-size="14" fill="#27ae60">Status: COMPLETED — THANK YOU FOR CHOOSING A.P. ENTERPRISES</text>
  </svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

function seedDefaults() {
  const adminCount = db.prepare('SELECT COUNT(*) AS cnt FROM admins').get().cnt;
  if (adminCount === 0) {
    const insertAdmin = db.prepare(
      'INSERT INTO admins (admin_id, label, role, password_hash, is_main) VALUES (?, ?, ?, ?, ?)'
    );
    const defs = [
      { id: 'APADMIN', label: 'Super Admin', role: 'superadmin', isMain: 1 },
      { id: 'APSTAFF', label: 'Sub Admin', role: 'subadmin', isMain: 0 },
      { id: 'APVIEW', label: 'Viewer', role: 'viewer', isMain: 0 }
    ];
    for (const d of defs) {
      const pw = config.adminSeed[d.id] || randomToken(12);
      if (!config.adminSeed[d.id]) {
        console.log(`[db] Generated initial password for ${d.id} (set env var to customize): ${pw}`);
      }
      insertAdmin.run(d.id, d.label, d.role, hashPassword(pw), d.isMain);
    }
    if (!config.isProd) {
      console.log('[db] Seeded dev admin accounts: APADMIN / APSTAFF / APVIEW (override via .env before deploying!)');
    }
  }

  const rmaCount = db.prepare('SELECT COUNT(*) AS cnt FROM rmas').get().cnt;
  if (rmaCount === 0) {
    const insertRma = db.prepare(`
      INSERT INTO rmas (
        rma_id, user_id, customer_name, phone, phone_norm, email, device_type, brand, serial_number,
        problem, preferred_contact, status, technician, estimated_days, repair_cost, notes,
        bill_number, bill_file_name, bill_mime_type, bill_data_url, created_at, updated_at_ms
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const now = Date.now();
    const samples = [
      ['RMA-2024-0001', 'USER-001', 'Rajesh Kumar', '9812345678', '9812345678', 'rajesh@example.com', 'Cisco Switch', 'Cisco SG200-26P', 'FOC1234X5YZ', 'Ports 1-4 not working after power surge', 'whatsapp', 'repairing', 'Lalan Singh', 3, 2500, 'Power module replaced. Testing in progress.', '', '', '', '', '2024-12-10', now - 40000],
      ['RMA-2024-0002', 'USER-002', 'Priya Sharma', '9876543210', '9876543210', 'priya@school.org', 'DVR', 'Hikvision DS-7208HQHI', 'HIK2024001', 'No video feed on channels 3,4,5', 'whatsapp', 'quality', 'Rahul Verma', 1, 1800, 'Video decoder chip replaced. Final QC running.', '', '', '', '', '2024-12-12', now - 30000],
      ['RMA-2024-0003', 'USER-003', 'Amit Verma', '8765432109', '8765432109', 'amit@tns.com', 'Laptop', 'Dell Inspiron 15', 'DL2024003XY', 'Screen flickering and keyboard not responding', 'whatsapp', 'ready', 'Suresh Tiwari', 0, 3200, 'Display cable and keyboard replaced. Ready for pickup!', 'INV-2024-003', 'Invoice-RMA-2024-0003.svg', 'image/svg+xml', createSampleInvoiceSvgUrl('RMA-2024-0003', 'Amit Verma', 'Dell Inspiron 15', 3200), '2024-12-11', now - 20000],
      ['RMA-2024-0004', 'USER-004', 'Deepak Singh', '7654321098', '7654321098', 'deepak@bsystems.in', 'Router', 'Cisco RV340', 'CRV340001', 'WAN failover not working, frequent disconnections', 'whatsapp', 'diagnosed', 'Lalan Singh', 2, 0, 'Firmware corruption detected. Reflashing in progress.', '', '', '', '', '2024-12-13', now - 10000],
      ['RMA-2024-0005', 'USER-005', 'Suresh Gupta', '6543210987', '6543210987', 'suresh@hotelsamrat.com', 'NVR', 'Hikvision DS-7616NI-I2', 'HIK2024NVR5', 'Hard disk not detected, recordings missing', 'whatsapp', 'received', '', 4, 0, 'Device received. Initial inspection pending.', '', '', '', '', '2024-12-14', now]
    ];
    for (const s of samples) insertRma.run(...s);
  }
}

seedDefaults();

function getStore(key, fallback = null) {
  const row = db.prepare('SELECT value_json FROM site_store WHERE key = ?').get(key);
  if (!row) return fallback;
  try {
    return JSON.parse(row.value_json);
  } catch {
    return fallback;
  }
}

function setStore(key, value) {
  db.prepare(`
    INSERT INTO site_store (key, value_json, updated_at)
    VALUES (?, ?, datetime('now'))
    ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = datetime('now')
  `).run(key, JSON.stringify(value));
}

function mapRmaRow(row, includeBillData = true) {
  if (!row) return null;
  const hasBill = Boolean(row.bill_data_url);
  const out = {
    rmaId: row.rma_id,
    userId: row.user_id,
    customerName: row.customer_name,
    phone: row.phone,
    email: row.email,
    deviceType: row.device_type,
    brand: row.brand,
    serialNumber: row.serial_number,
    problem: row.problem,
    preferredContact: row.preferred_contact,
    status: row.status,
    technician: row.technician,
    estimatedDays: row.estimated_days,
    repairCost: row.repair_cost,
    notes: row.notes,
    billNumber: row.bill_number,
    billFileName: row.bill_file_name,
    billMimeType: row.bill_mime_type,
    hasBill,
    priority: row.priority || 'normal',
    warrantyStatus: row.warranty_status || 'out_of_warranty',
    accessories: row.accessories || '',
    partsCost: Number(row.parts_cost || 0),
    laborCost: Number(row.labor_cost || 0),
    slaDueDate: row.sla_due_date || '',
    createdAt: row.created_at,
    updatedAt: row.updated_at_ms
  };
  if (includeBillData && hasBill) out.billDataUrl = row.bill_data_url;
  return out;
}

function cleanupExpiredTokens() {
  const now = Date.now();
  try {
    db.prepare('DELETE FROM refresh_tokens WHERE expires_at < ? OR revoked = 1').run(now);
    db.prepare('DELETE FROM otp_challenges WHERE expires_at < ?').run(now);
    db.prepare('DELETE FROM password_reset_otps WHERE expires_at < ?').run(now);
    db.prepare('DELETE FROM security_challenges WHERE expires_at < ?').run(now);
    db.prepare('DELETE FROM login_lockouts WHERE locked_until < ? AND updated_at < ?').run(now, now - 24 * 60 * 60_000);
  } catch {}
}

setInterval(cleanupExpiredTokens, 60 * 60 * 1000).unref();

module.exports = {
  db,
  normalizePhone,
  getStore,
  setStore,
  mapRmaRow
};

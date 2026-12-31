/* A.P. Enterprises — IP & CCTV Tool Desktop App v3.0 (Native Window + AES-256-GCM Encrypted Vault!)
 * Opens directly as its own standalone application on Windows, Linux/Ubuntu & macOS — NO browser tab!
 * Includes rate-limiting, concurrency lock, navigation sandbox, and encrypted local credential storage.
 */
const { app, BrowserWindow, ipcMain, shell, dialog, Menu } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const crypto = require('node:crypto');
const https = require('node:https');
const engine = require('./scanner-engine');
const streamServer = require('./stream-server');

const DATA_FILE = () => path.join(app.getPath('userData'), 'ap-scanner-vault.enc');
const KEY_FILE = () => path.join(app.getPath('userData'), '.ap-vault-key');

// ── AES-256-GCM Local Vault Encryption (secrets encrypted at rest!) ──
function getVaultKey() {
  const kf = KEY_FILE();
  if (fs.existsSync(kf)) {
    const raw = fs.readFileSync(kf);
    if (raw.length === 32) return raw;
  }
  const key = crypto.randomBytes(32);
  fs.mkdirSync(path.dirname(kf), { recursive: true });
  fs.writeFileSync(kf, key, { mode: 0o600 });
  return key;
}

function encryptJson(obj) {
  const key = getVaultKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const pt = Buffer.from(JSON.stringify(obj), 'utf8');
  const ct = Buffer.concat([cipher.update(pt), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([Buffer.from('APV3'), iv, tag, ct]).toString('base64');
}

function decryptJson(b64) {
  const buf = Buffer.from(String(b64 || ''), 'base64');
  if (buf.length < 32 || buf.subarray(0, 4).toString('ascii') !== 'APV3') {
    throw new Error('Invalid vault header');
  }
  const key = getVaultKey();
  const iv = buf.subarray(4, 16);
  const tag = buf.subarray(16, 32);
  const ct = buf.subarray(32);
  const dec = crypto.createDecipheriv('aes-256-gcm', key, iv);
  dec.setAuthTag(tag);
  return JSON.parse(Buffer.concat([dec.update(ct), dec.final()]).toString('utf8'));
}

function loadDb() {
  try {
    const f = DATA_FILE();
    if (fs.existsSync(f)) {
      const p = decryptJson(fs.readFileSync(f, 'utf8'));
      return {
        savedDevices: Array.isArray(p.savedDevices) ? p.savedDevices : [],
        lastScan: Array.isArray(p.lastScan) ? p.lastScan : [],
        lastScanAt: p.lastScanAt || ''
      };
    }
  } catch {}
  return { savedDevices: [], lastScan: [], lastScanAt: '' };
}

function saveDb(db) {
  try {
    fs.mkdirSync(path.dirname(DATA_FILE()), { recursive: true });
    fs.writeFileSync(DATA_FILE(), encryptJson(db), { mode: 0o600 });
  } catch {}
}

// Anti-overload / flood guards
let scanInFlight = false;
const callCounts = new Map();
function allowCall(name, limitPerMin = 30) {
  const now = Date.now();
  const rec = callCounts.get(name) || { start: now, n: 0 };
  if (now - rec.start > 60_000) { rec.start = now; rec.n = 0; }
  rec.n++;
  callCounts.set(name, rec);
  return rec.n <= limitPerMin;
}
function csvSafe(val) {
  const s = String(val ?? '');
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

let mainWin = null;
function createWindow() {
  Menu.setApplicationMenu(null);
  mainWin = new BrowserWindow({
    width: 1260,
    height: 800,
    minWidth: 880,
    minHeight: 600,
    title: 'A.P. Enterprises — IP & CCTV Tool',
    backgroundColor: '#05070c',
    icon: path.join(__dirname, 'assets', process.platform === 'win32' ? 'icon.ico' : 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true
    }
  });
  // Hardened navigation lock — blocks arbitrary redirects inside Electron shell
  mainWin.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWin.webContents.on('will-navigate', (ev, url) => {
    if (!url.startsWith('file://')) ev.preventDefault();
  });
  mainWin.loadFile(path.join(__dirname, 'index.html'));
  mainWin.on('closed', () => { mainWin = null; });
}

ipcMain.handle('tool:info', () => ({
  host: os.hostname(),
  platform: process.platform,
  version: app.getVersion() || '3.1.0',
  encrypted: true,
  brandCount: engine.BRANDS.length,
  adapters: engine.getAdapters(),
  engines: streamServer.detectEngines()
}));

ipcMain.handle('tool:brands', () => engine.BRANDS);

ipcMain.handle('tool:scan', async (_ev, opts = {}) => {
  if (scanInFlight) return { ok: false, error: 'A scan is already running. Please wait.', found: [] };
  if (!allowCall('scan', 12)) return { ok: false, error: 'Rate limit reached — wait a few seconds before scanning again.', found: [] };
  scanInFlight = true;
  try {
    const res = await engine.runFullScan(opts);
    const db = loadDb();
    db.lastScan = res.found;
    db.lastScanAt = new Date().toISOString();
    saveDb(db);
    return res;
  } finally {
    scanInFlight = false;
  }
});

ipcMain.handle('tool:get-devices', () => loadDb());

ipcMain.handle('tool:save-device', (_ev, dev) => {
  if (!allowCall('save', 60)) return { ok: false, error: 'Too many save requests.' };
  const db = loadDb();
  const id = String(dev.id || dev.ip || Date.now()).slice(0, 64);
  const next = { ...dev, id, savedAt: new Date().toISOString() };
  const idx = db.savedDevices.findIndex((x) => x.id === id || x.ip === dev.ip);
  if (idx >= 0) db.savedDevices[idx] = next;
  else db.savedDevices.unshift(next);
  if (db.savedDevices.length > 500) db.savedDevices.length = 500;
  saveDb(db);
  return { ok: true, savedDevices: db.savedDevices };
});

ipcMain.handle('tool:delete-device', (_ev, id) => {
  const db = loadDb();
  db.savedDevices = db.savedDevices.filter((x) => x.id !== id && x.ip !== id);
  saveDb(db);
  return { ok: true, savedDevices: db.savedDevices };
});

ipcMain.handle('tool:export-csv', async () => {
  const db = loadDb();
  const list = [...db.savedDevices, ...db.lastScan.filter((x) => !db.savedDevices.some((s) => s.ip === x.ip))];
  const rows = [['IP', 'Name', 'Make', 'Model', 'Serial', 'MAC', 'Type', 'Protocols', 'Ports', 'RTSP(Masked)', 'WebUI']];
  list.forEach((d) => rows.push([d.ip, d.name, d.vendor, d.model, d.serial, d.mac, d.deviceType, (d.protocols || []).join('|'), (d.openPorts || []).join('|'), engine.maskUrlCreds(d.rtspUrl), d.webUrl]));
  const csv = rows.map((r) => r.map(csvSafe).join(',')).join('\n');
  const out = await dialog.showSaveDialog(mainWin, { defaultPath: 'ap-enterprises-ip-scan.csv', filters: [{ name: 'CSV', extensions: ['csv'] }] });
  if (out.canceled || !out.filePath) return { ok: false };
  fs.writeFileSync(out.filePath, csv, 'utf8');
  return { ok: true, path: out.filePath };
});

ipcMain.handle('tool:test-rtsp', async (_ev, { ip, port, rtspUrl }) => {
  if (!allowCall('rtsp', 30)) return { ok: false, error: 'Rate limit reached.' };
  const tcp = ip ? await engine.tcpCheck(ip, Number(port) || 554, 1500) : null;
  const rtsp = rtspUrl ? await engine.rtspTest(rtspUrl, 2800) : null;
  return { ok: true, tcp, rtsp, commands: rtspUrl ? streamServer.buildCommands(rtspUrl) : null };
});

ipcMain.handle('tool:test-onvif', async (_ev, opts = {}) => {
  if (!allowCall('onvif', 20)) return { ok: false, error: 'Rate limit reached.' };
  const res = await engine.onvifTest(opts);
  if (res && res.rtspUriRaw) res.commands = streamServer.buildCommands(res.rtspUriRaw);
  return res;
});

ipcMain.handle('tool:detect-channels', async (_ev, opts = {}) => {
  if (!allowCall('detect', 20)) return { ok: false, error: 'Rate limit reached.' };
  return engine.detectDeviceAndChannels(opts);
});

ipcMain.handle('tool:snapshot', async (_ev, { url, username, password }) => {
  if (!allowCall('snap', 60)) return { ok: false, error: 'Snapshot rate limit reached.' };
  return engine.fetchSnapshotDataUrl(url, username, password);
});

ipcMain.handle('tool:stream-engines', () => streamServer.detectEngines());

ipcMain.handle('tool:stream-start', async (_ev, opts = {}) => {
  if (!allowCall('stream', 20)) return { ok: false, error: 'Stream rate limit reached.' };
  return streamServer.startStream(opts);
});

ipcMain.handle('tool:stream-stop', (_ev, streamId) => ({
  ok: streamServer.stopStream(streamId)
}));

ipcMain.handle('tool:launch-player', (_ev, opts = {}) => {
  if (!allowCall('launch', 20)) return { ok: false, error: 'Rate limit reached.' };
  try { return streamServer.launchExternalPlayer(opts); } catch (e) { return { ok: false, error: e.message }; }
});

ipcMain.handle('tool:check-update', () => new Promise((resolve) => {
  const currentVersion = app.getVersion() || '3.1.0';
  const req = https.get('https://api.github.com/repos/rajeevks844/ap-enterprises-v3/releases/tags/ap-ip-tool-latest', {
    headers: { 'User-Agent': 'AP-Enterprises-IP-Tool/' + currentVersion, Accept: 'application/vnd.github+json' },
    timeout: 4500
  }, (res) => {
    let body = '';
    res.on('data', (c) => { if (body.length < 128 * 1024) body += c.toString('utf8'); });
    res.on('end', () => {
      try {
        if (res.statusCode !== 200) return resolve({ ok: false, currentVersion });
        const j = JSON.parse(body);
        const m = String(j.name || '').match(/v?(\d+\.\d+\.\d+)/);
        const latestVersion = m ? m[1] : currentVersion;
        const cmp = (a, b) => {
          const pa = a.split('.').map(Number), pb = b.split('.').map(Number);
          for (let i = 0; i < 3; i++) { if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0); }
          return 0;
        };
        resolve({
          ok: true,
          currentVersion,
          latestVersion,
          updateAvailable: cmp(latestVersion, currentVersion) > 0,
          releaseUrl: j.html_url || 'https://github.com/rajeevks844/ap-enterprises-v3/releases/tag/ap-ip-tool-latest',
          publishedAt: j.published_at || ''
        });
      } catch {
        resolve({ ok: false, currentVersion });
      }
    });
  });
  req.on('timeout', () => { req.destroy(); resolve({ ok: false, currentVersion }); });
  req.on('error', () => resolve({ ok: false, currentVersion }));
}));

ipcMain.handle('tool:open-external', (_ev, url) => {
  if (/^https?:\/\//i.test(String(url || ''))) shell.openExternal(url);
});

app.whenReady().then(createWindow);
app.on('before-quit', () => streamServer.stopAllStreams());
app.on('window-all-closed', () => {
  streamServer.stopAllStreams();
  if (process.platform !== 'darwin') app.quit();
});
app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });

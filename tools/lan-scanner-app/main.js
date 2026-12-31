/* A.P. Enterprises — IP & CCTV Tool Desktop App v3.3.0
 * Features:
 *  • AES-256-GCM Encrypted Local Vault
 *  • SHA-256 Integrity Verification (anti-tamper check against integrity.json)
 *  • Local NVR Multi-Channel Recorder (MP4 on laptop)
 *  • Built-in FFmpeg/GStreamer Live RTSP Stream + Auto/HD/SD Quality + FFprobe Resolution
 *  • Ping Tool, Multi-Select Bulk Tester & Excel (.xlsx / .csv) Import/Export
 *  • Reliable Check-for-Update + Direct OS Installer Download
 */
const { app, BrowserWindow, ipcMain, shell, dialog, Menu } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const crypto = require('node:crypto');
const https = require('node:https');
const engine = require('./scanner-engine');
const streamServer = require('./stream-server');
const xlsxLite = require('./xlsx-lite');

const DATA_FILE = () => path.join(app.getPath('userData'), 'ap-scanner-vault.enc');
const KEY_FILE = () => path.join(app.getPath('userData'), '.ap-vault-key');

// ── SHA-256 Integrity Check (anti-tamper / SHU verification) ──
function verifyIntegrity() {
  try {
    const mf = path.join(__dirname, 'integrity.json');
    if (!fs.existsSync(mf)) return { verified: false, reason: 'No integrity manifest' };
    const manifest = JSON.parse(fs.readFileSync(mf, 'utf8'));
    const files = manifest.files || {};
    const mismatched = [];
    for (const [rel, expectedHash] of Object.entries(files)) {
      const fp = path.join(__dirname, rel);
      if (!fs.existsSync(fp)) { mismatched.push(rel + ' (missing)'); continue; }
      const actual = crypto.createHash('sha256').update(fs.readFileSync(fp)).digest('hex');
      if (actual !== expectedHash) mismatched.push(rel);
    }
    return {
      verified: mismatched.length === 0,
      version: manifest.version || '',
      checked: Object.keys(files).length,
      mismatched
    };
  } catch (e) {
    return { verified: false, reason: e.message };
  }
}

// ── AES-256-GCM Local Vault Encryption ──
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

let scanInFlight = false;
const callCounts = new Map();
function allowCall(name, limitPerMin = 60) {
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

function httpsGetText(urlStr, timeoutMs = 6000, redirects = 3) {
  return new Promise((resolve, reject) => {
    const req = https.get(urlStr, {
      headers: { 'User-Agent': 'AP-Enterprises-IP-Tool/' + (app.getVersion() || '3.3.0'), Accept: '*/*' },
      timeout: timeoutMs
    }, (res) => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location && redirects > 0) {
        res.resume();
        return resolve(httpsGetText(res.headers.location, timeoutMs, redirects - 1));
      }
      if (res.statusCode !== 200) { res.resume(); return reject(new Error(`HTTP ${res.statusCode}`)); }
      let body = '';
      res.on('data', (c) => { if (body.length < 256 * 1024) body += c.toString('utf8'); });
      res.on('end', () => resolve(body));
    });
    req.on('timeout', () => { req.destroy(); reject(new Error('timeout')); });
    req.on('error', reject);
  });
}

function downloadFileWithRedirect(urlStr, destPath, redirects = 5) {
  return new Promise((resolve, reject) => {
    const req = https.get(urlStr, {
      headers: { 'User-Agent': 'AP-Enterprises-IP-Tool/3.3.0' },
      timeout: 30000
    }, (res) => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location && redirects > 0) {
        res.resume();
        return resolve(downloadFileWithRedirect(res.headers.location, destPath, redirects - 1));
      }
      if (res.statusCode !== 200) { res.resume(); return reject(new Error(`HTTP ${res.statusCode}`)); }
      const out = fs.createWriteStream(destPath);
      res.pipe(out);
      out.on('finish', () => { out.close(() => resolve(destPath)); });
      out.on('error', (e) => { try { fs.unlinkSync(destPath); } catch {} reject(e); });
    });
    req.on('timeout', () => { req.destroy(); reject(new Error('Download timeout')); });
    req.on('error', reject);
  });
}

let mainWin = null;
function createWindow() {
  Menu.setApplicationMenu(null);
  mainWin = new BrowserWindow({
    width: 1320,
    height: 820,
    minWidth: 900,
    minHeight: 620,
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
  version: app.getVersion() || '3.3.0',
  encrypted: true,
  integrity: verifyIntegrity(),
  brandCount: engine.BRANDS.length,
  adapters: engine.getAdapters(),
  engines: streamServer.detectEngines(),
  defaultRecDir: streamServer.getDefaultRecDir()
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
  if (!allowCall('save', 80)) return { ok: false, error: 'Too many save requests.' };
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
  if (!allowCall('rtsp', 60)) return { ok: false, error: 'Rate limit reached.' };
  const tcp = ip ? await engine.tcpCheck(ip, Number(port) || 554, 1500) : null;
  const rtsp = rtspUrl ? await engine.rtspTest(rtspUrl, 2800) : null;
  const probe = rtspUrl ? await streamServer.probeStream(rtspUrl, 5000) : null;
  return { ok: true, tcp, rtsp, probe, commands: rtspUrl ? streamServer.buildCommands(rtspUrl) : null };
});

ipcMain.handle('tool:test-onvif', async (_ev, opts = {}) => {
  if (!allowCall('onvif', 30)) return { ok: false, error: 'Rate limit reached.' };
  const res = await engine.onvifTest(opts);
  if (res && res.rtspUriRaw) res.commands = streamServer.buildCommands(res.rtspUriRaw);
  return res;
});

ipcMain.handle('tool:detect-channels', async (_ev, opts = {}) => {
  if (!allowCall('detect', 30)) return { ok: false, error: 'Rate limit reached.' };
  return engine.detectDeviceAndChannels(opts);
});

ipcMain.handle('tool:snapshot', async (_ev, { url, username, password }) => {
  if (!allowCall('snap', 80)) return { ok: false, error: 'Snapshot rate limit reached.' };
  return engine.fetchSnapshotDataUrl(url, username, password);
});

ipcMain.handle('tool:stream-engines', () => streamServer.detectEngines());
ipcMain.handle('tool:stream-start', async (_ev, opts = {}) => {
  if (!allowCall('stream', 30)) return { ok: false, error: 'Stream rate limit reached.' };
  return streamServer.startStream(opts);
});
ipcMain.handle('tool:stream-stop', (_ev, streamId) => ({ ok: streamServer.stopStream(streamId) }));
ipcMain.handle('tool:probe', async (_ev, rtspUrl) => streamServer.probeStream(rtspUrl, 6000));
ipcMain.handle('tool:ping', async (_ev, host) => {
  if (!allowCall('ping', 120)) return { ok: false, alive: false, error: 'Rate limit reached.' };
  return streamServer.pingHost(host, 4);
});

// ── Bulk RTSP / Ping / FFprobe Tester (with batch concurrency cap) ──
ipcMain.handle('tool:bulk-test', async (_ev, items = []) => {
  const list = (Array.isArray(items) ? items : []).slice(0, 60);
  const results = [];
  for (let i = 0; i < list.length; i += 4) {
    const batch = list.slice(i, i + 4);
    const out = await Promise.all(batch.map(async (it) => {
      const rtspUrl = String(it.rtspUrl || '').trim();
      let host = String(it.ip || '').trim();
      if (!host && rtspUrl) {
        try { host = new URL(rtspUrl).hostname; } catch {}
      }
      const ping = host ? await streamServer.pingHost(host, 2) : { alive: false, avgMs: null, lossPct: 100 };
      let rtsp = null;
      let probe = null;
      if (rtspUrl) {
        rtsp = await engine.rtspTest(rtspUrl, 2500);
        if (rtsp.ok) probe = await streamServer.probeStream(rtspUrl, 5000);
      }
      return {
        label: it.label || host || rtspUrl.slice(0, 32),
        host,
        rtspMasked: rtspUrl ? engine.maskUrlCreds(rtspUrl) : '',
        rtspUrl,
        pingAlive: Boolean(ping.alive),
        pingMs: ping.avgMs,
        lossPct: ping.lossPct,
        rtspOk: Boolean(rtsp && rtsp.ok),
        rtspStatus: rtsp ? (rtsp.status || (rtsp.ok ? 'OK' : rtsp.detail || 'FAIL')) : '—',
        codec: probe?.codec || '',
        resolution: probe?.resolution || '',
        fps: probe?.fps || '',
        error: (!ping.alive ? 'Ping Fail ' : '') + (probe?.error || '')
      };
    }));
    results.push(...out);
  }
  return { ok: true, count: results.length, results };
});

// ── Excel (.xlsx / .csv / .tsv) Import & Export ──
ipcMain.handle('tool:import-excel', async () => {
  const picked = await dialog.showOpenDialog(mainWin, {
    title: 'Import Excel (.xlsx) or CSV with RTSP / IP list',
    properties: ['openFile'],
    filters: [{ name: 'Excel / CSV', extensions: ['xlsx', 'csv', 'tsv', 'txt'] }]
  });
  if (picked.canceled || !picked.filePaths?.length) return { ok: false };
  try {
    const fp = picked.filePaths[0];
    const buf = fs.readFileSync(fp);
    const isXlsx = /\.xlsx$/i.test(fp);
    const rawRows = isXlsx ? xlsxLite.parseXlsxBuffer(buf) : xlsxLite.parseDelimitedText(buf.toString('utf8'));
    const rows = (Array.isArray(rawRows) ? rawRows : (rawRows?.rows || [])).map((r) => {
      const lc = {};
      for (const [k, v] of Object.entries(r)) lc[k.toLowerCase().trim()] = String(v || '').trim();
      const ip = lc.ip || lc.host || lc['ip address'] || '';
      const rtsp = lc.rtsp || lc.url || lc['rtsp url'] || lc.stream || '';
      const user = lc.user || lc.username || 'admin';
      const pass = lc.pass || lc.password || '';
      const brand = lc.brand || lc.make || 'CP Plus';
      const ch = Number(lc.channel || lc.ch || 1) || 1;
      const rtspUrl = rtsp || (ip ? engine.buildChannelRtspUrl({ brand, ip, username: user, password: pass, channel: ch, subtype: 0 }) : '');
      return { label: lc.name || lc.label || ip, ip, rtspUrl, brand, channel: ch };
    }).filter((x) => x.ip || x.rtspUrl);
    return { ok: true, fileName: path.basename(fp), rows };
  } catch (e) {
    return { ok: false, error: e.message };
  }
});

ipcMain.handle('tool:export-bulk-csv', async (_ev, rows = []) => {
  const hdr = ['Label', 'Host', 'PingAlive', 'AvgMs', 'LossPct', 'RTSPOk', 'RTSPStatus', 'Codec', 'Resolution', 'FPS', 'RTSP(Masked)', 'Notes'];
  const lines = [hdr.map(csvSafe).join(',')];
  for (const r of rows) {
    lines.push([r.label, r.host, r.pingAlive, r.pingMs ?? '', r.lossPct ?? '', r.rtspOk, r.rtspStatus, r.codec, r.resolution, r.fps, r.rtspMasked, r.error].map(csvSafe).join(','));
  }
  const out = await dialog.showSaveDialog(mainWin, { defaultPath: 'ap-bulk-rtsp-report.csv', filters: [{ name: 'CSV', extensions: ['csv'] }] });
  if (out.canceled || !out.filePath) return { ok: false };
  fs.writeFileSync(out.filePath, '\uFEFF' + lines.join('\r\n'), 'utf8');
  return { ok: true, path: out.filePath };
});

// ── Local NVR Recording IPCs ──
ipcMain.handle('tool:rec-start', (_ev, opts = {}) => streamServer.startRecording(opts));
ipcMain.handle('tool:rec-stop', (_ev, id) => streamServer.stopRecording(id));
ipcMain.handle('tool:rec-list', (_ev, dir) => streamServer.listRecordings(dir));
ipcMain.handle('tool:rec-delete', (_ev, { filePath, outDir }) => streamServer.deleteRecordingFile(filePath, outDir));
ipcMain.handle('tool:rec-choose-dir', async () => {
  const res = await dialog.showOpenDialog(mainWin, { properties: ['openDirectory', 'createDirectory'] });
  if (res.canceled || !res.filePaths?.length) return { ok: false };
  return { ok: true, dir: res.filePaths[0] };
});
ipcMain.handle('tool:rec-open-dir', (_ev, dir) => {
  const target = dir && fs.existsSync(dir) ? dir : streamServer.getDefaultRecDir();
  shell.openPath(target);
  return { ok: true, dir: target };
});
ipcMain.handle('tool:rec-open-file', (_ev, fp) => {
  if (fp && fs.existsSync(fp)) shell.openPath(fp);
  return { ok: true };
});

ipcMain.handle('tool:launch-player', (_ev, opts = {}) => {
  if (!allowCall('launch', 30)) return { ok: false, error: 'Rate limit reached.' };
  try { return streamServer.launchExternalPlayer(opts); } catch (e) { return { ok: false, error: e.message }; }
});

// ── Reliable Check for Update (GitHub Releases + Raw package.json Fallback) ──
function cmpVer(a, b) {
  const pa = String(a || '0').split('.').map((x) => parseInt(x, 10) || 0);
  const pb = String(b || '0').split('.').map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < 3; i++) {
    if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
  }
  return 0;
}

function getPlatformAssetName() {
  if (process.platform === 'win32') return 'AP-Enterprises-IP-Tool-Windows.exe';
  if (process.platform === 'darwin') return 'AP-Enterprises-IP-Tool-macOS.dmg';
  return 'AP-Enterprises-IP-Tool-Linux.AppImage';
}

ipcMain.handle('tool:check-update', async () => {
  const currentVersion = app.getVersion() || '3.3.0';
  const assetName = getPlatformAssetName();
  const directUrl = `https://github.com/rajeevks844/ap-enterprises-v3/releases/download/ap-ip-tool-latest/${assetName}`;
  const releasePage = 'https://github.com/rajeevks844/ap-enterprises-v3/releases/tag/ap-ip-tool-latest';
  let latestVersion = '';
  let source = '';
  try {
    const raw = await httpsGetText('https://api.github.com/repos/rajeevks844/ap-enterprises-v3/releases/tags/ap-ip-tool-latest', 5000);
    const j = JSON.parse(raw);
    const m = String(j.name || '').match(/v?(\d+\.\d+\.\d+)/);
    if (m) { latestVersion = m[1]; source = 'github-release'; }
  } catch {}
  if (!latestVersion) {
    try {
      const pkgText = await httpsGetText('https://raw.githubusercontent.com/rajeevks844/ap-enterprises-v3/main/tools/lan-scanner-app/package.json', 5000);
      const pkg = JSON.parse(pkgText);
      if (pkg.version) { latestVersion = pkg.version; source = 'github-raw'; }
    } catch {}
  }
  if (!latestVersion) {
    return { ok: false, currentVersion, error: 'Could not reach GitHub — check internet connection.' };
  }
  return {
    ok: true,
    source,
    currentVersion,
    latestVersion,
    updateAvailable: cmpVer(latestVersion, currentVersion) > 0,
    assetName,
    directUrl,
    releaseUrl: releasePage
  };
});

ipcMain.handle('tool:download-update', async (_ev, url) => {
  const safeUrl = /^https:\/\/github\.com\/rajeevks844\/ap-enterprises-v3\/releases\//i.test(String(url || ''))
    ? String(url)
    : `https://github.com/rajeevks844/ap-enterprises-v3/releases/download/ap-ip-tool-latest/${getPlatformAssetName()}`;
  const dest = path.join(app.getPath('downloads'), getPlatformAssetName());
  try {
    await downloadFileWithRedirect(safeUrl, dest);
    shell.showItemInFolder(dest);
    return { ok: true, path: dest };
  } catch (e) {
    return { ok: false, error: e.message };
  }
});

ipcMain.handle('tool:open-external', (_ev, url) => {
  if (/^https?:\/\//i.test(String(url || ''))) shell.openExternal(url);
});

app.whenReady().then(createWindow);
app.on('before-quit', () => { streamServer.stopAllStreams(); streamServer.stopAllRecordings(); });
app.on('window-all-closed', () => {
  streamServer.stopAllStreams();
  streamServer.stopAllRecordings();
  if (process.platform !== 'darwin') app.quit();
});
app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });

/* A.P. Enterprises — IP, NVR & CCTV Tool Desktop App v3.5.1
 * Features:
 *  • AES-256-GCM Encrypted Local Vault (LAN Devices + Instant Online / P2P Cloud Serials)
 *  • SHA-256 Integrity Verification (anti-tamper check against integrity.json)
 *  • System Tray background NVR recording (keeps recording when window is closed!)
 *  • Live Scan Progress & ETA event streaming
 *  • Auto-Install Updater (Ubuntu pkexec dpkg -i / AppImage relaunch / Windows .exe / macOS .dmg)
 *  • Save Snapshot to disk, Bulk RTSP/Ping/FFprobe + Excel import/export
 */
const { app, BrowserWindow, ipcMain, shell, dialog, Menu, Tray, nativeImage } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const crypto = require('node:crypto');
const https = require('node:https');
const { spawn } = require('node:child_process');
const engine = require('./scanner-engine');
const streamServer = require('./stream-server');
const xlsxLite = require('./xlsx-lite');

const DATA_FILE = () => path.join(app.getPath('userData'), 'ap-scanner-vault.enc');
const KEY_FILE = () => path.join(app.getPath('userData'), '.ap-vault-key');

let isQuitting = false;
let tray = null;
let mainWin = null;

// ── SHA-256 Integrity Check ──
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
    return { verified: mismatched.length === 0, version: manifest.version || '', checked: Object.keys(files).length, mismatched };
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
  const ct = Buffer.concat([cipher.update(Buffer.from(JSON.stringify(obj), 'utf8')), cipher.final()]);
  return Buffer.concat([Buffer.from('APV3'), iv, cipher.getAuthTag(), ct]).toString('base64');
}

function decryptJson(b64) {
  const buf = Buffer.from(String(b64 || ''), 'base64');
  if (buf.length < 32 || buf.subarray(0, 4).toString('ascii') !== 'APV3') throw new Error('Invalid vault header');
  const dec = crypto.createDecipheriv('aes-256-gcm', getVaultKey(), buf.subarray(4, 16));
  dec.setAuthTag(buf.subarray(16, 32));
  return JSON.parse(Buffer.concat([dec.update(buf.subarray(32)), dec.final()]).toString('utf8'));
}

function loadDb() {
  try {
    const f = DATA_FILE();
    if (fs.existsSync(f)) {
      const p = decryptJson(fs.readFileSync(f, 'utf8'));
      return {
        savedDevices: Array.isArray(p.savedDevices) ? p.savedDevices : [],
        p2pDevices: Array.isArray(p.p2pDevices) ? p.p2pDevices : [],
        lastScan: Array.isArray(p.lastScan) ? p.lastScan : [],
        lastScanAt: p.lastScanAt || ''
      };
    }
  } catch {}
  return { savedDevices: [], p2pDevices: [], lastScan: [], lastScanAt: '' };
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

function httpsGetText(urlStr, timeoutMs = 8000, redirects = 5) {
  return new Promise((resolve, reject) => {
    const req = https.get(urlStr, {
      headers: { 'User-Agent': 'AP-Enterprises-IP-Tool/' + (app.getVersion() || '3.5.3'), Accept: '*/*' },
      timeout: timeoutMs
    }, (res) => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location && redirects > 0) {
        res.resume();
        const nextUrl = new URL(res.headers.location, urlStr).toString();
        return resolve(httpsGetText(nextUrl, timeoutMs, redirects - 1));
      }
      if (res.statusCode !== 200) { res.resume(); return reject(new Error(`HTTP ${res.statusCode}`)); }
      let body = '';
      res.on('data', (c) => { if (body.length < 512 * 1024) body += c.toString('utf8'); });
      res.on('end', () => resolve(body));
    });
    req.on('timeout', () => { req.destroy(); reject(new Error('Request timed out')); });
    req.on('error', reject);
  });
}

function downloadFileWithRedirect(urlStr, destPath, redirects = 6, onProgress = null) {
  return new Promise((resolve, reject) => {
    const partPath = destPath + '.part';
    let settled = false;
    let idleTimer = null;
    const done = (err, val) => {
      if (settled) return;
      settled = true;
      if (idleTimer) clearTimeout(idleTimer);
      if (err) {
        try { fs.unlinkSync(partPath); } catch {}
        reject(err);
      } else {
        resolve(val);
      }
    };
    const req = https.get(urlStr, {
      headers: { 'User-Agent': 'AP-Enterprises-IP-Tool/' + (app.getVersion() || '3.5.3'), Accept: '*/*' }
    }, (res) => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location && redirects > 0) {
        res.resume();
        const nextUrl = new URL(res.headers.location, urlStr).toString();
        return downloadFileWithRedirect(nextUrl, destPath, redirects - 1, onProgress).then(
          (v) => done(null, v),
          (e) => done(e)
        );
      }
      if (res.statusCode !== 200) {
        res.resume();
        return done(new Error(`Download failed (HTTP ${res.statusCode})`));
      }
      const total = parseInt(res.headers['content-length'] || '0', 10) || 0;
      let received = 0;
      let lastEmit = 0;
      const resetIdle = () => {
        if (idleTimer) clearTimeout(idleTimer);
        idleTimer = setTimeout(() => { req.destroy(); done(new Error('Download stalled (60s idle timeout)')); }, 60000);
      };
      resetIdle();
      const out = fs.createWriteStream(partPath);
      res.on('data', (chunk) => {
        resetIdle();
        received += chunk.length;
        const now = Date.now();
        if (onProgress && (now - lastEmit > 150 || (total && received >= total))) {
          lastEmit = now;
          onProgress({ received, total, pct: total ? Math.min(100, Math.round((received / total) * 100)) : 0 });
        }
      });
      res.on('error', (e) => { out.destroy(); done(e); });
      out.on('error', (e) => done(e));
      out.on('finish', () => {
        out.close((closeErr) => {
          if (closeErr) return done(closeErr);
          try {
            const st = fs.statSync(partPath);
            if (st.size < 100 * 1024) return done(new Error('Downloaded file is incomplete or too small.'));
            if (fs.existsSync(destPath)) {
              try { fs.unlinkSync(destPath); } catch {}
            }
            fs.renameSync(partPath, destPath);
            if (onProgress) onProgress({ received: st.size, total: total || st.size, pct: 100 });
            done(null, destPath);
          } catch (e) {
            done(e);
          }
        });
      });
      res.pipe(out);
    });
    req.on('error', (e) => done(e));
  });
}

function createTray() {
  if (tray) return;
  try {
    const iconPath = path.join(__dirname, 'assets', process.platform === 'win32' ? 'icon.ico' : 'icon.png');
    const img = nativeImage.createFromPath(iconPath);
    tray = new Tray(img.resize({ width: 20, height: 20 }));
    tray.setToolTip('A.P. Enterprises — IP & NVR Tool');
    tray.setContextMenu(Menu.buildFromTemplate([
      { label: 'Show A.P. Enterprises IP Tool', click: () => { if (mainWin) { mainWin.show(); mainWin.focus(); } } },
      { type: 'separator' },
      { label: 'Stop All Recordings & Quit', click: () => { isQuitting = true; streamServer.stopAllStreams(); streamServer.stopAllRecordings(); app.quit(); } },
      { label: 'Quit', click: () => { isQuitting = true; app.quit(); } }
    ]));
    tray.on('click', () => { if (mainWin) { mainWin.show(); mainWin.focus(); } });
  } catch {}
}

function createWindow() {
  Menu.setApplicationMenu(null);
  mainWin = new BrowserWindow({
    width: 1340,
    height: 830,
    minWidth: 920,
    minHeight: 620,
    title: 'A.P. Enterprises — IP, NVR & CCTV Tool',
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
  // Keep NVR recordings running in background when user closes window!
  mainWin.on('close', (ev) => {
    const activeCount = streamServer.listActiveRecordings().length;
    if (!isQuitting && activeCount > 0) {
      ev.preventDefault();
      createTray();
      mainWin.hide();
    }
  });
  mainWin.loadFile(path.join(__dirname, 'index.html'));
  mainWin.on('closed', () => { mainWin = null; });
}

ipcMain.handle('tool:info', () => ({
  host: os.hostname(),
  platform: process.platform,
  version: app.getVersion() || '3.5.1',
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
    const res = await engine.runFullScan({
      ...opts,
      onProgress: (p) => {
        if (mainWin && !mainWin.isDestroyed()) mainWin.webContents.send('tool:scan-progress', p);
      }
    });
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
  if (idx >= 0) db.savedDevices[idx] = next; else db.savedDevices.unshift(next);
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

ipcMain.handle('tool:save-snapshot', async (_ev, { dataUrl, label = 'camera' } = {}) => {
  try {
    const m = String(dataUrl || '').match(/^data:image\/(jpeg|jpg|png);base64,(.+)$/i);
    if (!m) return { ok: false, error: 'No snapshot image available to save.' };
    const ext = m[1].toLowerCase() === 'png' ? 'png' : 'jpg';
    const safeLbl = String(label || 'camera').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'camera';
    const defaultName = `AP-Snapshot-${safeLbl}-${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}.${ext}`;
    const out = await dialog.showSaveDialog(mainWin, {
      defaultPath: path.join(app.getPath('pictures'), defaultName),
      filters: [{ name: 'Image', extensions: [ext] }]
    });
    if (out.canceled || !out.filePath) return { ok: false };
    fs.writeFileSync(out.filePath, Buffer.from(m[2], 'base64'));
    return { ok: true, path: out.filePath };
  } catch (e) {
    return { ok: false, error: e.message };
  }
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

ipcMain.handle('tool:bulk-test', async (_ev, items = []) => {
  const list = (Array.isArray(items) ? items : []).slice(0, 60);
  const results = [];
  for (let i = 0; i < list.length; i += 4) {
    const batch = list.slice(i, i + 4);
    const out = await Promise.all(batch.map(async (it) => {
      const rtspUrl = String(it.rtspUrl || '').trim();
      let host = String(it.ip || '').trim();
      if (!host && rtspUrl) { try { host = new URL(rtspUrl).hostname; } catch {} }
      const ping = host ? await streamServer.pingHost(host, 2) : { alive: false, avgMs: null, lossPct: 100 };
      let rtsp = null, probe = null;
      if (rtspUrl) {
        rtsp = await engine.rtspTest(rtspUrl, 2500);
        if (rtsp.ok) probe = await streamServer.probeStream(rtspUrl, 5000);
      }
      return {
        label: it.label || host || rtspUrl.slice(0, 32), host,
        rtspMasked: rtspUrl ? engine.maskUrlCreds(rtspUrl) : '', rtspUrl,
        pingAlive: Boolean(ping.alive), pingMs: ping.avgMs, lossPct: ping.lossPct,
        rtspOk: Boolean(rtsp && rtsp.ok),
        rtspStatus: rtsp ? (rtsp.status || (rtsp.ok ? 'OK' : rtsp.detail || 'FAIL')) : '—',
        codec: probe?.codec || '', resolution: probe?.resolution || '', fps: probe?.fps || '',
        error: (!ping.alive ? 'Ping Fail ' : '') + (probe?.error || '')
      };
    }));
    results.push(...out);
  }
  return { ok: true, count: results.length, results };
});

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

// ── Auto-Install Update Check (picks exact versioned asset for Ubuntu .deb / AppImage / Win .exe / macOS .dmg) ──
function cmpVer(a, b) {
  const pa = String(a || '0').split('.').map((x) => parseInt(x, 10) || 0);
  const pb = String(b || '0').split('.').map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < 3; i++) {
    if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
  }
  return 0;
}

function pickBestAsset(assets = []) {
  const names = assets.map((a) => ({ name: String(a.name || ''), url: String(a.browser_download_url || '') }));
  if (process.platform === 'win32') return names.find((a) => /Setup\.exe$/i.test(a.name)) || names.find((a) => /\.exe$/i.test(a.name)) || names.find((a) => /\.msi$/i.test(a.name));
  if (process.platform === 'darwin') return names.find((a) => /\.dmg$/i.test(a.name)) || names.find((a) => /\.zip$/i.test(a.name));
  // Prefer .deb on Ubuntu/Debian for clean in-place upgrade via pkexec dpkg -i
  const isDebSys = fs.existsSync('/usr/bin/dpkg');
  if (isDebSys) return names.find((a) => /\.deb$/i.test(a.name)) || names.find((a) => /\.AppImage$/i.test(a.name));
  return names.find((a) => /\.AppImage$/i.test(a.name)) || names.find((a) => /\.deb$/i.test(a.name));
}

function mapWifiEnc(sec) {
  const s = String(sec || '').toUpperCase();
  if (!s || s.includes('OPEN') || s === '--') return 'nopass';
  if (s.includes('WEP')) return 'WEP';
  return 'WPA';
}

ipcMain.handle('tool:scan-wifi', async () => {
  const run = (cmd, args, timeout = 8000) => new Promise((resolve) => {
    try {
      const p = spawn(cmd, args, { windowsHide: true });
      let out = '';
      const timer = setTimeout(() => { try { p.kill(); } catch {} resolve(''); }, timeout);
      p.stdout.on('data', (d) => { out += d.toString('utf8'); });
      p.on('error', () => { clearTimeout(timer); resolve(''); });
      p.on('close', () => { clearTimeout(timer); resolve(out); });
    } catch { resolve(''); }
  });
  const map = new Map();
  if (process.platform === 'win32') {
    const txt = await run('netsh', ['wlan', 'show', 'networks', 'mode=bssid'], 10000);
    let cur = null;
    for (const line of txt.split(/\r?\n/)) {
      const sm = line.match(/^\s*SSID\s+\d+\s*:\s*(.*)$/i);
      if (sm) {
        const ssid = sm[1].trim();
        cur = ssid ? { ssid, signal: 0, security: 'WPA2' } : null;
        if (cur && !map.has(ssid)) map.set(ssid, cur);
        continue;
      }
      if (!cur) continue;
      const am = line.match(/^\s*Authentication\s*:\s*(.*)$/i);
      if (am) cur.security = am[1].trim();
      const sgm = line.match(/^\s*Signal\s*:\s*(\d+)%/i);
      if (sgm) {
        const sig = parseInt(sgm[1], 10) || 0;
        const prev = map.get(cur.ssid);
        if (prev && sig > prev.signal) prev.signal = sig;
      }
    }
  } else if (process.platform === 'linux') {
    let txt = await run('nmcli', ['-t', '-f', 'SSID,SIGNAL,SECURITY', 'dev', 'wifi', 'list', '--rescan', 'yes'], 10000);
    if (!txt.trim()) txt = await run('nmcli', ['-t', '-f', 'SSID,SIGNAL,SECURITY', 'dev', 'wifi', 'list'], 6000);
    for (const line of txt.split(/\r?\n/)) {
      if (!line.trim()) continue;
      const parts = line.split(':');
      const ssid = (parts[0] || '').trim();
      if (!ssid) continue;
      const signal = parseInt(parts[1] || '0', 10) || 0;
      const security = (parts.slice(2).join(':') || 'Open').trim() || 'Open';
      const prev = map.get(ssid);
      if (!prev || signal > prev.signal) map.set(ssid, { ssid, signal, security });
    }
  } else if (process.platform === 'darwin') {
    const txt = await run('system_profiler', ['SPAirPortDataType'], 10000);
    const otherIdx = txt.indexOf('Other Local Wi-Fi Networks:');
    if (otherIdx >= 0) {
      const sub = txt.slice(otherIdx);
      let cur = null;
      for (const line of sub.split(/\r?\n/)) {
        const sm = line.match(/^\s{12}([^:]+):$/);
        if (sm) { cur = { ssid: sm[1].trim(), signal: 50, security: 'WPA2' }; if (cur.ssid) map.set(cur.ssid, cur); continue; }
        if (!cur) continue;
        const am = line.match(/Security:\s*(.+)$/i);
        if (am) cur.security = am[1].trim();
      }
    }
  }
  const networks = [...map.values()]
    .map((n) => ({ ...n, enc: mapWifiEnc(n.security) }))
    .sort((a, b) => (b.signal || 0) - (a.signal || 0));
  return { ok: true, platform: process.platform, networks };
});

ipcMain.handle('tool:check-update', async () => {
  const currentVersion = app.getVersion() || '3.5.5';
  const releasePage = 'https://github.com/rajeevks844/ap-enterprises-v3/releases/tag/ap-ip-tool-latest';
  let latestVersion = '', source = '', picked = null;
  try {
    const raw = await httpsGetText('https://api.github.com/repos/rajeevks844/ap-enterprises-v3/releases/tags/ap-ip-tool-latest', 8000);
    const j = JSON.parse(raw);
    const m = String(j.name || '').match(/v?(\d+\.\d+\.\d+)/);
    if (m) { latestVersion = m[1]; source = 'github-release'; }
    picked = pickBestAsset(j.assets || []);
  } catch {}
  if (!latestVersion) {
    try {
      const pkgText = await httpsGetText('https://raw.githubusercontent.com/rajeevks844/ap-enterprises-v3/main/tools/lan-scanner-app/package.json', 8000);
      const pkg = JSON.parse(pkgText);
      if (pkg.version) { latestVersion = pkg.version; source = 'github-raw'; }
    } catch {}
  }
  if (!latestVersion) return { ok: false, currentVersion, error: 'Could not reach GitHub — check internet connection.' };
  return {
    ok: true, source, currentVersion, latestVersion,
    updateAvailable: cmpVer(latestVersion, currentVersion) > 0,
    assetName: picked?.name || `AP-Enterprises-IP-Tool-v${latestVersion}`,
    directUrl: picked?.url || releasePage,
    releaseUrl: releasePage
  };
});

ipcMain.handle('tool:download-update', async (ev, opts = {}) => {
  const url = String(opts.url || opts || '');
  const assetName = path.basename(String(opts.assetName || '') || (process.platform === 'win32' ? 'AP-Enterprises-IP-Tool-Update-Setup.exe' : process.platform === 'darwin' ? 'AP-Enterprises-IP-Tool-Update.dmg' : 'AP-Enterprises-IP-Tool-Update.deb'));
  if (!/^https:\/\/github\.com\/rajeevks844\/ap-enterprises-v3\/releases\//i.test(url)) {
    return { ok: false, error: 'Blocked untrusted update URL.' };
  }
  const dest = path.join(app.getPath('downloads'), assetName);
  const sendProgress = (p) => {
    try { ev.sender.send('tool:update-progress', p); } catch {}
  };
  try {
    await downloadFileWithRedirect(url, dest, 6, sendProgress);
    if (process.platform === 'linux' && /\.deb$/i.test(dest)) {
      spawn('pkexec', ['sh', '-c', 'dpkg -i "$1" || apt-get install -f -y', '--', dest], { detached: true, stdio: 'ignore' }).unref();
      return { ok: true, path: dest, autoInstall: 'dpkg', message: 'Ubuntu installer launched — enter your password once to finish upgrading in-place (auto-fixes any missing dependencies)!' };
    }
    if (process.platform === 'linux' && /\.AppImage$/i.test(dest)) {
      fs.chmodSync(dest, 0o755);
      spawn(dest, [], { detached: true, stdio: 'ignore' }).unref();
      setTimeout(() => { isQuitting = true; app.quit(); }, 1500);
      return { ok: true, path: dest, autoInstall: 'appimage', message: 'New AppImage launched — closing old version…' };
    }
    if (process.platform === 'win32' && /\.(exe|msi)$/i.test(dest)) {
      const openErr = await shell.openPath(dest);
      if (openErr) {
        try {
          spawn('cmd.exe', ['/c', 'start', '', dest], { detached: true, stdio: 'ignore' }).unref();
          setTimeout(() => { isQuitting = true; app.quit(); }, 4000);
          return { ok: true, path: dest, autoInstall: 'win-cmd', message: 'Setup Wizard launched — finish the prompt and it will reopen automatically!' };
        } catch (spawnErr) {
          shell.showItemInFolder(dest);
          return { ok: false, path: dest, error: `Downloaded to ${dest}, but Windows blocked auto-launch (${openErr || spawnErr.message}). Highlighted in Explorer — double-click to install.` };
        }
      }
      setTimeout(() => { isQuitting = true; app.quit(); }, 4000);
      return { ok: true, path: dest, autoInstall: 'win-open', message: 'Windows Setup Wizard launched — follow the prompt to finish. The updated app will reopen automatically!' };
    }
    const openErr = await shell.openPath(dest);
    if (openErr) return { ok: false, path: dest, error: `Downloaded to ${dest}, but could not open installer: ${openErr}` };
    return { ok: true, path: dest, autoInstall: 'open', message: 'Installer opened — drag to Applications to complete update.' };
  } catch (e) {
    return { ok: false, error: e.message || String(e) };
  }
});

ipcMain.handle('tool:open-external', (_ev, url) => {
  if (/^https?:\/\//i.test(String(url || ''))) shell.openExternal(url);
});

app.whenReady().then(createWindow);
app.on('before-quit', () => { isQuitting = true; streamServer.stopAllStreams(); streamServer.stopAllRecordings(); });
app.on('window-all-closed', () => {
  if (streamServer.listActiveRecordings().length > 0 && !isQuitting) return;
  streamServer.stopAllStreams();
  streamServer.stopAllRecordings();
  if (process.platform !== 'darwin') app.quit();
});
app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); else if (mainWin) mainWin.show(); });

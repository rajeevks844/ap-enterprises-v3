/* A.P. Enterprises — Native Electron Desktop App (No Browser Tab!)
 * Opens directly as its own standalone Windows application with custom icon & local JSON DB.
 */
const { app, BrowserWindow, ipcMain, shell, dialog, Menu } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const engine = require('./scanner-engine');

const DATA_FILE = () => path.join(app.getPath('userData'), 'ap-scanner-data.json');

function loadDb() {
  try {
    const f = DATA_FILE();
    if (fs.existsSync(f)) {
      const p = JSON.parse(fs.readFileSync(f, 'utf8'));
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
    fs.writeFileSync(DATA_FILE(), JSON.stringify(db, null, 2), 'utf8');
  } catch {}
}

let mainWin = null;
function createWindow() {
  Menu.setApplicationMenu(null);
  mainWin = new BrowserWindow({
    width: 1220,
    height: 780,
    minWidth: 860,
    minHeight: 580,
    title: 'A.P. Enterprises — Offline LAN Camera & Wi-Fi Scanner',
    backgroundColor: '#05070c',
    icon: path.join(__dirname, 'assets', process.platform === 'win32' ? 'icon.ico' : 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  mainWin.loadFile(path.join(__dirname, 'index.html'));
  mainWin.on('closed', () => { mainWin = null; });
}

ipcMain.handle('tool:info', () => ({
  host: os.hostname(),
  platform: process.platform,
  version: '2.0.0',
  dataFile: DATA_FILE(),
  brandCount: engine.BRANDS.length,
  adapters: engine.getAdapters()
}));

ipcMain.handle('tool:brands', () => engine.BRANDS);

ipcMain.handle('tool:scan', async (_ev, opts = {}) => {
  const res = await engine.runFullScan(opts);
  const db = loadDb();
  db.lastScan = res.found;
  db.lastScanAt = new Date().toISOString();
  saveDb(db);
  return { ...res, dataFile: DATA_FILE() };
});

ipcMain.handle('tool:get-devices', () => loadDb());

ipcMain.handle('tool:save-device', (_ev, dev) => {
  const db = loadDb();
  const id = String(dev.id || dev.ip || Date.now());
  const next = { ...dev, id, savedAt: new Date().toISOString() };
  const idx = db.savedDevices.findIndex((x) => x.id === id || x.ip === dev.ip);
  if (idx >= 0) db.savedDevices[idx] = next;
  else db.savedDevices.unshift(next);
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
  const rows = [['IP', 'Name', 'Make', 'Model', 'Serial', 'MAC', 'Type', 'Protocols', 'Ports', 'RTSP', 'WebUI']];
  list.forEach((d) => rows.push([d.ip, d.name, d.vendor, d.model, d.serial, d.mac, d.deviceType, (d.protocols || []).join('|'), (d.openPorts || []).join('|'), d.rtspUrl, d.webUrl]));
  const csv = rows.map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
  const out = await dialog.showSaveDialog(mainWin, { defaultPath: 'ap-lan-scan-devices.csv', filters: [{ name: 'CSV', extensions: ['csv'] }] });
  if (out.canceled || !out.filePath) return { ok: false };
  fs.writeFileSync(out.filePath, csv, 'utf8');
  return { ok: true, path: out.filePath };
});

ipcMain.handle('tool:test-rtsp', async (_ev, { ip, port, rtspUrl }) => {
  const tcp = ip ? await engine.tcpCheck(ip, Number(port) || 554, 1500) : null;
  const rtsp = rtspUrl ? await engine.rtspTest(rtspUrl, 2500) : null;
  return { ok: true, tcp, rtsp };
});

ipcMain.handle('tool:open-external', (_ev, url) => {
  if (/^https?:\/\//i.test(String(url || ''))) shell.openExternal(url);
});

app.whenReady().then(createWindow);
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });

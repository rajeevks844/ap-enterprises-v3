/* A.P. Enterprises — Automated Hot SQLite Backup Scheduler (WAL-safe VACUUM INTO + gzip + retention pruning) */
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const DEFAULT_BACKUP_CFG = {
  enabled: true,
  intervalHours: 6,
  retentionCount: 20
};

const SAFE_BACKUP_RE = /^ap-db-\d{8}-\d{6}\.sqlite\.gz$/;

function createBackupManager({ db, dataDir, getStore, setStore }) {
  const backupDir = path.join(dataDir, 'backups');
  let timer = null;
  let lastRunAt = null;
  let lastStatus = 'idle';
  let lastError = '';

  function ensureDir() {
    if (!fs.existsSync(backupDir)) fs.mkdirSync(backupDir, { recursive: true });
  }

  function getConfig() {
    const raw = typeof getStore === 'function' ? getStore('db_backup_config', null) : null;
    if (!raw || typeof raw !== 'object') return { ...DEFAULT_BACKUP_CFG };
    return {
      enabled: raw.enabled !== false,
      intervalHours: Math.max(1, Math.min(168, Math.round(Number(raw.intervalHours) || 6))),
      retentionCount: Math.max(3, Math.min(100, Math.round(Number(raw.retentionCount) || 20)))
    };
  }

  function listBackups() {
    ensureDir();
    return fs.readdirSync(backupDir)
      .filter((f) => SAFE_BACKUP_RE.test(f))
      .map((name) => {
        const st = fs.statSync(path.join(backupDir, name));
        return {
          filename: name,
          sizeBytes: st.size,
          sizeKb: Math.round((st.size / 1024) * 10) / 10,
          createdAt: st.mtime.toISOString()
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  function pruneOld(retentionCount) {
    const files = listBackups();
    let deleted = 0;
    for (let i = retentionCount; i < files.length; i++) {
      try {
        fs.unlinkSync(path.join(backupDir, files[i].filename));
        deleted++;
      } catch {}
    }
    return deleted;
  }

  function stamp() {
    const d = new Date(Date.now() + 5.5 * 3600 * 1000).toISOString();
    return `${d.slice(0, 10).replace(/-/g, '')}-${d.slice(11, 19).replace(/:/g, '')}`;
  }

  function runBackupNow(reason = 'manual') {
    ensureDir();
    const tmpRaw = path.join(backupDir, `.tmp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.sqlite`);
    const baseName = `ap-db-${stamp()}.sqlite.gz`;
    let outName = baseName;
    let outPath = path.join(backupDir, outName);
    try {
      // Escape single quotes safely for SQLite VACUUM INTO
      const escapedPath = tmpRaw.replace(/'/g, "''");
      db.exec(`VACUUM INTO '${escapedPath}'`);
      const rawBuf = fs.readFileSync(tmpRaw);
      const gzBuf = zlib.gzipSync(rawBuf, { level: 6 });
      fs.writeFileSync(outPath, gzBuf);
      try { fs.unlinkSync(tmpRaw); } catch {}
      const cfg = getConfig();
      const pruned = pruneOld(cfg.retentionCount);
      lastRunAt = new Date().toISOString();
      lastStatus = 'ok';
      lastError = '';
      if (typeof setStore === 'function') {
        setStore('db_backup_last', { filename: outName, sizeBytes: gzBuf.length, reason, at: lastRunAt });
      }
      return {
        ok: true,
        filename: outName,
        sizeBytes: gzBuf.length,
        sizeKb: Math.round((gzBuf.length / 1024) * 10) / 10,
        pruned,
        reason,
        at: lastRunAt
      };
    } catch (err) {
      try { if (fs.existsSync(tmpRaw)) fs.unlinkSync(tmpRaw); } catch {}
      lastStatus = 'error';
      lastError = err.message;
      throw err;
    }
  }

  function getBackupFilePath(filename) {
    const clean = path.basename(String(filename || ''));
    if (!SAFE_BACKUP_RE.test(clean)) return null;
    const full = path.join(backupDir, clean);
    if (!fs.existsSync(full)) return null;
    return { filename: clean, fullPath: full };
  }

  function deleteBackup(filename) {
    const hit = getBackupFilePath(filename);
    if (!hit) return false;
    fs.unlinkSync(hit.fullPath);
    return true;
  }

  function scheduleLoop() {
    if (timer) { clearInterval(timer); timer = null; }
    const cfg = getConfig();
    if (!cfg.enabled) return;
    const ms = cfg.intervalHours * 60 * 60 * 1000;
    timer = setInterval(() => {
      try {
        const res = runBackupNow('scheduled');
        console.log(`[db-backup] Scheduled backup saved: ${res.filename} (${res.sizeKb} KB, pruned ${res.pruned})`);
      } catch (err) {
        console.error('[db-backup] Scheduled backup failed:', err.message);
      }
    }, ms);
    if (typeof timer.unref === 'function') timer.unref();
  }

  function startScheduler() {
    ensureDir();
    const cfg = getConfig();
    scheduleLoop();
    if (cfg.enabled) {
      const existing = listBackups();
      const newest = existing[0];
      const ageMs = newest ? (Date.now() - new Date(newest.createdAt).getTime()) : Infinity;
      if (ageMs >= cfg.intervalHours * 60 * 60 * 1000) {
        setTimeout(() => {
          try {
            const res = runBackupNow('startup');
            console.log(`[db-backup] Initial startup backup saved: ${res.filename} (${res.sizeKb} KB)`);
          } catch (err) {
            console.error('[db-backup] Startup backup failed:', err.message);
          }
        }, 4000).unref();
      }
    }
  }

  function updateConfig(patch = {}) {
    const cur = getConfig();
    const next = {
      enabled: patch.enabled !== undefined ? Boolean(patch.enabled) : cur.enabled,
      intervalHours: patch.intervalHours !== undefined ? Math.max(1, Math.min(168, Math.round(Number(patch.intervalHours) || 6))) : cur.intervalHours,
      retentionCount: patch.retentionCount !== undefined ? Math.max(3, Math.min(100, Math.round(Number(patch.retentionCount) || 20))) : cur.retentionCount
    };
    if (typeof setStore === 'function') setStore('db_backup_config', next);
    scheduleLoop();
    return next;
  }

  function getStatus() {
    const cfg = getConfig();
    const lastMeta = typeof getStore === 'function' ? getStore('db_backup_last', null) : null;
    return {
      config: cfg,
      backupDir,
      lastRunAt: lastRunAt || lastMeta?.at || null,
      lastStatus,
      lastError,
      backups: listBackups()
    };
  }

  return { startScheduler, runBackupNow, listBackups, getBackupFilePath, deleteBackup, updateConfig, getStatus, getConfig };
}

module.exports = { createBackupManager, DEFAULT_BACKUP_CFG, SAFE_BACKUP_RE };

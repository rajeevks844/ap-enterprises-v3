/**
 * Production PostgreSQL + PgBouncer Pool Wrapper (Read/Write Split)
 * Activates automatically when DATABASE_URL is configured and `pg` is installed.
 * Routes writes -> DATABASE_URL (PgBouncer RW -> PG Primary)
 * Routes reads  -> DATABASE_READ_URL (PgBouncer RO -> PG Read Replicas)
 */

const fs = require('node:fs');
const path = require('node:path');
const metrics = require('./metrics');

let writePool = null;
let readPool = null;

function initPg() {
  const rwUrl = process.env.DATABASE_URL;
  if (!rwUrl) return false;
  let pg;
  try {
    pg = require('pg');
  } catch {
    console.warn('[pg] pg package not installed; falling back to SQLite for local dev.');
    return false;
  }

  const ssl = process.env.PG_SSL === 'true'
    ? { rejectUnauthorized: process.env.PG_SSL_REJECT_UNAUTH !== 'false' }
    : undefined;

  writePool = new pg.Pool({
    connectionString: rwUrl,
    max: Number(process.env.PG_POOL_MAX) || 20,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
    statement_timeout: Number(process.env.PG_STATEMENT_TIMEOUT_MS) || 8_000,
    ssl
  });

  const roUrl = process.env.DATABASE_READ_URL || rwUrl;
  readPool = roUrl === rwUrl
    ? writePool
    : new pg.Pool({
        connectionString: roUrl,
        max: Number(process.env.PG_READ_POOL_MAX) || 30,
        idleTimeoutMillis: 30_000,
        connectionTimeoutMillis: 5_000,
        statement_timeout: Number(process.env.PG_STATEMENT_TIMEOUT_MS) || 8_000,
        ssl
      });

  writePool.on('error', (err) => console.error('[pg:rw] Pool error:', err.message));
  if (readPool !== writePool) {
    readPool.on('error', (err) => console.error('[pg:ro] Pool error:', err.message));
  }
  return true;
}

async function query(sql, params = [], opts = { readOnly: false }) {
  const pool = opts.readOnly ? readPool : writePool;
  if (!pool) throw new Error('PostgreSQL pool not initialized');
  const start = process.hrtime.bigint();
  try {
    const res = await pool.query(sql, params);
    const durSec = Number(process.hrtime.bigint() - start) / 1e9;
    metrics.observeHistogram('ap_db_query_duration_seconds', durSec, { role: opts.readOnly ? 'ro' : 'rw' });
    metrics.setGauge('ap_db_pool_total', pool.totalCount, { role: opts.readOnly ? 'ro' : 'rw' });
    metrics.setGauge('ap_db_pool_idle', pool.idleCount, { role: opts.readOnly ? 'ro' : 'rw' });
    metrics.setGauge('ap_db_pool_waiting', pool.waitingCount, { role: opts.readOnly ? 'ro' : 'rw' });
    return res;
  } catch (err) {
    metrics.incCounter('ap_db_errors_total', { role: opts.readOnly ? 'ro' : 'rw' });
    throw err;
  }
}

async function runMigrations() {
  const sql = fs.readFileSync(path.join(__dirname, 'migrations', '001_init.sql'), 'utf8');
  await query(sql, [], { readOnly: false });
}

async function healthCheck() {
  if (!writePool) return false;
  try {
    await query('SELECT 1', [], { readOnly: false });
    return true;
  } catch {
    return false;
  }
}

async function close() {
  if (readPool && readPool !== writePool) await readPool.end().catch(() => {});
  if (writePool) await writePool.end().catch(() => {});
}

module.exports = {
  initPg,
  query,
  runMigrations,
  healthCheck,
  close,
  isEnabled: () => Boolean(writePool)
};

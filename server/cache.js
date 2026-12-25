const crypto = require('node:crypto');

/**
 * Dual-mode Distributed Cache & Rate Limiter
 * ──────────────────────────────────────────
 * • Production (K8s): Connects to Redis Cluster (sharded across 16,384 hash slots
 *   with replica reads, automatic failover, connection pooling via `ioredis`)
 *   when REDIS_CLUSTER_NODES is set, or standalone Redis via REDIS_URL.
 * • Local / Dev fallback: Uses an in-memory bounded LRU-style L1 cache with
 *   TTL jitter and single-flight request coalescing (stampede prevention).
 *
 * Also layers a tiny optional L1 hot-key micro-cache in front of Redis Cluster
 * so extreme hot keys (e.g. homepage /api/site) never saturate a single shard.
 */

const metrics = require('./metrics');

const MAX_L1_ITEMS = Number(process.env.L1_CACHE_MAX_ITEMS) || 500;
const L1_HOT_TTL_MS = Number(process.env.L1_HOT_TTL_MS) || 3000;

const l1Cache = new Map(); // key -> { value, expiresAt }
const inFlight = new Map(); // key -> Promise<any> (single-flight stampede guard)
const localLocks = new Map(); // key -> { token, expiresAt }
const localRate = new Map(); // key -> { count, resetAt }

let redisClient = null;
let redisMode = 'memory'; // 'cluster' | 'standalone' | 'memory'
let redisReady = false;

function parseClusterNodes(raw) {
  return String(raw || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((entry) => {
      const [host, portStr] = entry.split(':');
      return { host, port: Number(portStr) || 6379 };
    });
}

function withJitter(ttlSec, ratio = 0.1) {
  if (!ttlSec || ttlSec <= 0) return ttlSec;
  const delta = Math.max(1, Math.floor(ttlSec * ratio));
  return Math.max(1, ttlSec + crypto.randomInt(-delta, delta + 1));
}

function l1Get(key) {
  const entry = l1Cache.get(key);
  if (!entry) return undefined;
  if (Date.now() > entry.expiresAt) {
    l1Cache.delete(key);
    return undefined;
  }
  // Refresh insertion order (LRU)
  l1Cache.delete(key);
  l1Cache.set(key, entry);
  return entry.value;
}

function l1Set(key, value, ttlMs) {
  if (l1Cache.size >= MAX_L1_ITEMS && !l1Cache.has(key)) {
    const oldestKey = l1Cache.keys().next().value;
    if (oldestKey !== undefined) l1Cache.delete(oldestKey);
  }
  l1Cache.set(key, { value, expiresAt: Date.now() + ttlMs });
}

function l1Del(key) {
  l1Cache.delete(key);
}

function initCache() {
  const clusterNodesRaw = process.env.REDIS_CLUSTER_NODES || '';
  const redisUrl = process.env.REDIS_URL || '';
  const password = process.env.REDIS_PASSWORD || undefined;
  const tlsEnabled = process.env.REDIS_TLS === 'true';

  if (!clusterNodesRaw && !redisUrl) {
    redisMode = 'memory';
    redisReady = true;
    return { mode: redisMode };
  }

  let Redis;
  try {
    Redis = require('ioredis');
  } catch {
    console.warn('[cache] ioredis package not installed — running in L1 in-memory cache mode. Install ioredis for Redis Cluster.');
    redisMode = 'memory';
    redisReady = true;
    return { mode: redisMode };
  }

  const commonOpts = {
    password,
    tls: tlsEnabled ? { rejectUnauthorized: process.env.REDIS_TLS_REJECT_UNAUTH !== 'false' } : undefined,
    enableReadyCheck: true,
    maxRetriesPerRequest: 2,
    connectTimeout: 5000,
    lazyConnect: false
  };

  if (clusterNodesRaw) {
    const nodes = parseClusterNodes(clusterNodesRaw);
    redisClient = new Redis.Cluster(nodes, {
      scaleReads: process.env.REDIS_SCALE_READS || 'slave', // distribute reads across shard replicas
      clusterRetryStrategy: (times) => Math.min(times * 150, 2000),
      slotsRefreshTimeout: 2000,
      redisOptions: commonOpts
    });
    redisMode = 'cluster';
  } else {
    redisClient = new Redis(redisUrl, {
      ...commonOpts,
      retryStrategy: (times) => Math.min(times * 150, 2000)
    });
    redisMode = 'standalone';
  }

  redisClient.on('ready', () => {
    redisReady = true;
    metrics.setGauge('ap_redis_up', 1, { mode: redisMode });
    console.log(`[cache] Redis (${redisMode}) connected & ready.`);
  });
  redisClient.on('error', (err) => {
    redisReady = false;
    metrics.setGauge('ap_redis_up', 0, { mode: redisMode });
    console.error(`[cache] Redis (${redisMode}) error:`, err.message);
  });
  redisClient.on('close', () => {
    redisReady = false;
    metrics.setGauge('ap_redis_up', 0, { mode: redisMode });
  });

  return { mode: redisMode };
}

/**
 * Use hash tags `{namespace}` so related keys land on the same Redis Cluster
 * hash slot when multi-key operations (MGET/pipeline/Lua) are needed.
 */
function tagKey(namespace, id = '') {
  return id ? `{ap:${namespace}}:${id}` : `{ap:${namespace}}`;
}

async function getJson(key) {
  const start = process.hrtime.bigint();
  const hot = l1Get(key);
  if (hot !== undefined) {
    metrics.incCounter('ap_cache_requests_total', { layer: 'l1', result: 'hit' });
    return hot;
  }

  if (redisClient && redisReady) {
    try {
      const raw = await redisClient.get(key);
      const durSec = Number(process.hrtime.bigint() - start) / 1e9;
      metrics.observeHistogram('ap_redis_operation_duration_seconds', durSec, { op: 'get' });
      if (raw !== null) {
        const parsed = JSON.parse(raw);
        l1Set(key, parsed, L1_HOT_TTL_MS);
        metrics.incCounter('ap_cache_requests_total', { layer: 'redis', result: 'hit' });
        return parsed;
      }
      metrics.incCounter('ap_cache_requests_total', { layer: 'redis', result: 'miss' });
      return null;
    } catch (err) {
      metrics.incCounter('ap_cache_requests_total', { layer: 'redis', result: 'error' });
      console.warn('[cache] Redis GET fallback:', err.message);
    }
  } else {
    metrics.incCounter('ap_cache_requests_total', { layer: 'l1', result: 'miss' });
  }
  return null;
}

async function setJson(key, value, ttlSec = 60, useJitter = true) {
  const finalTtl = useJitter ? withJitter(ttlSec, 0.1) : ttlSec;
  l1Set(key, value, Math.min(finalTtl * 1000, L1_HOT_TTL_MS));

  if (redisClient && redisReady) {
    const start = process.hrtime.bigint();
    try {
      await redisClient.set(key, JSON.stringify(value), 'EX', finalTtl);
      const durSec = Number(process.hrtime.bigint() - start) / 1e9;
      metrics.observeHistogram('ap_redis_operation_duration_seconds', durSec, { op: 'set' });
    } catch (err) {
      metrics.incCounter('ap_cache_requests_total', { layer: 'redis', result: 'error' });
      console.warn('[cache] Redis SET error:', err.message);
    }
  } else {
    l1Set(key, value, finalTtl * 1000);
  }
}

async function del(key) {
  l1Del(key);
  if (redisClient && redisReady) {
    try {
      await redisClient.del(key);
    } catch (err) {
      console.warn('[cache] Redis DEL error:', err.message);
    }
  }
}

/**
 * Cache-Aside with Single-Flight Stampede Protection.
 * Prevents thundering herd when a hot key expires under high concurrency.
 */
async function getOrSet(key, ttlSec, loaderFn) {
  const cached = await getJson(key);
  if (cached !== null) return cached;

  if (inFlight.has(key)) {
    metrics.incCounter('ap_cache_coalesced_total', {});
    return inFlight.get(key);
  }

  const p = (async () => {
    try {
      const fresh = await loaderFn();
      if (fresh !== undefined && fresh !== null) {
        await setJson(key, fresh, ttlSec, true);
      }
      return fresh;
    } finally {
      inFlight.delete(key);
    }
  })();

  inFlight.set(key, p);
  return p;
}

/**
 * Distributed Lock (atomic SET NX PX + Lua compare-and-delete release).
 * Use sparingly for critical idempotent work (e.g., RMA ID generation / job dedupe).
 */
async function acquireLock(lockKey, ttlMs = 5000) {
  const token = crypto.randomBytes(12).toString('hex');
  if (redisClient && redisReady) {
    try {
      const res = await redisClient.set(lockKey, token, 'PX', ttlMs, 'NX');
      return res === 'OK' ? token : null;
    } catch {
      return null;
    }
  }
  const existing = localLocks.get(lockKey);
  if (existing && Date.now() < existing.expiresAt) return null;
  localLocks.set(lockKey, { token, expiresAt: Date.now() + ttlMs });
  return token;
}

async function releaseLock(lockKey, token) {
  if (!token) return;
  if (redisClient && redisReady) {
    const lua = `if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1]) else return 0 end`;
    try {
      await redisClient.eval(lua, 1, lockKey, token);
    } catch {}
    return;
  }
  const existing = localLocks.get(lockKey);
  if (existing && existing.token === token) localLocks.delete(lockKey);
}

/**
 * Distributed Rate Limiter backed by Redis Cluster (with local fallback).
 */
async function checkRateLimit(scopeKey, limit = 20, windowSec = 60) {
  const key = tagKey('rl', scopeKey);
  if (redisClient && redisReady) {
    try {
      const count = await redisClient.incr(key);
      if (count === 1) await redisClient.expire(key, windowSec);
      return count > limit;
    } catch {}
  }
  const now = Date.now();
  const entry = localRate.get(key);
  if (!entry || now > entry.resetAt) {
    localRate.set(key, { count: 1, resetAt: now + windowSec * 1000 });
    return false;
  }
  entry.count += 1;
  return entry.count > limit;
}

function getStatus() {
  return {
    mode: redisMode,
    ready: redisReady,
    l1Size: l1Cache.size,
    inFlight: inFlight.size
  };
}

async function close() {
  if (redisClient) {
    try { await redisClient.quit(); } catch { redisClient.disconnect(); }
  }
}

setInterval(() => {
  const now = Date.now();
  for (const [k, v] of l1Cache.entries()) if (now > v.expiresAt) l1Cache.delete(k);
  for (const [k, v] of localLocks.entries()) if (now > v.expiresAt) localLocks.delete(k);
  for (const [k, v] of localRate.entries()) if (now > v.resetAt) localRate.delete(k);
}, 60_000).unref();

module.exports = {
  initCache,
  tagKey,
  getJson,
  setJson,
  del,
  getOrSet,
  acquireLock,
  releaseLock,
  checkRateLimit,
  getStatus,
  close
};

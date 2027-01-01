#!/usr/bin/env node
'use strict';

/**
 * A.P. Enterprises — Automated E2E Bot + 100-User Load Test + Virtual Multi-Camera Test
 * Boots an isolated temporary SQLite server so production data is never touched.
 */
const http = require('http');
const os = require('os');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');

const PORT = 18099;
const BASE = `http://127.0.0.1:${PORT}`;
const TMP_DB = path.join(os.tmpdir(), `ap-bot-test-${Date.now()}.sqlite`);

function req(urlPath, opts = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(urlPath, BASE);
    const body = opts.body !== undefined ? (typeof opts.body === 'string' ? opts.body : JSON.stringify(opts.body)) : undefined;
    const headers = { ...(opts.headers || {}) };
    if (body !== undefined && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
    if (body !== undefined) headers['Content-Length'] = Buffer.byteLength(body);
    const r = http.request({
      hostname: u.hostname, port: u.port, path: u.pathname + u.search,
      method: opts.method || 'GET', headers, timeout: 8000
    }, (res) => {
      let data = '';
      res.on('data', (c) => (data += c));
      res.on('end', () => {
        let json = null;
        try { json = JSON.parse(data); } catch {}
        resolve({ status: res.statusCode, headers: res.headers, text: data, json });
      });
    });
    r.on('error', reject);
    r.on('timeout', () => { r.destroy(new Error('timeout')); });
    if (body !== undefined) r.write(body);
    r.end();
  });
}

function percentile(arr, p) {
  if (!arr.length) return 0;
  const s = [...arr].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))];
}

async function waitReady() {
  for (let i = 0; i < 40; i++) {
    try {
      const r = await req('/api/health/ready');
      if (r.status === 200) return true;
    } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('Server did not become ready');
}

async function runVirtualCameraNetworkTest() {
  const mocks = [
    { name: 'Hikvision IP Cam', port: 18101, body: '<?xml version="1.0"?><DeviceInfo><manufacturer>Hikvision</manufacturer><model>DS-2CD2143G2</model></DeviceInfo>', header: { 'WWW-Authenticate': 'Digest realm="IPCamera"' } },
    { name: 'CP Plus DVR', port: 18102, body: '<html><title>CP PLUS Web Service</title></html>', header: { Server: 'CPPLUS-HTTP' } },
    { name: 'Dahua NVR', port: 18103, body: '<html><title>Dahua NVR</title></html>', header: { Server: 'Dahua/3.0' } },
    { name: 'ONVIF Axis Cam', port: 18104, body: '<html><title>AXIS P3245-LVE</title></html>', header: { Server: 'Apache AXIS' } },
    { name: 'Office Router', port: 18105, body: '<html><title>TP-Link Router</title></html>', header: { Server: 'RouterOS' } }
  ];
  const servers = [];
  for (const m of mocks) {
    const s = http.createServer((rq, rs) => {
      rs.writeHead(200, { 'Content-Type': 'text/html', ...m.header });
      rs.end(m.body);
    });
    await new Promise((res) => s.listen(m.port, '127.0.0.1', res));
    servers.push(s);
  }
  const detected = [];
  try {
    for (const m of mocks) {
      const t0 = Date.now();
      const r = await new Promise((resolve, reject) => {
        const rr = http.get(`http://127.0.0.1:${m.port}/`, { timeout: 1500 }, (res) => {
          let b = ''; res.on('data', (c) => (b += c));
          res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: b, ms: Date.now() - t0 }));
        });
        rr.on('error', reject);
      });
      const sig = `${r.headers.server || ''} ${r.headers['www-authenticate'] || ''} ${r.body}`;
      const brand = /hikvision/i.test(sig) ? 'Hikvision' : /cp\s?plus/i.test(sig) ? 'CP Plus' : /dahua/i.test(sig) ? 'Dahua' : /axis/i.test(sig) ? 'Axis' : /tp-link|router/i.test(sig) ? 'Router' : 'Unknown';
      detected.push({ name: m.name, port: m.port, detectedBrand: brand, ms: r.ms });
    }
  } finally {
    await Promise.all(servers.map((s) => new Promise((res) => s.close(res))));
  }
  return detected;
}

async function main() {
  const results = { e2e: [], security: [], load: null, virtualNetwork: [] };
  const adminEmail = 'bot-admin@apenterprises.test';
  const adminPass = 'BotAdmin#2027!';
  const srv = spawn(process.execPath, ['server/index.js'], {
    env: {
      ...process.env,
      PORT: String(PORT),
      AP_DB_PATH: TMP_DB,
      AP_ADMIN_EMAIL: adminEmail,
      AP_ADMIN_PASSWORD: adminPass,
      SMTP_ENABLED: 'false'
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });

  try {
    await waitReady();
    results.e2e.push({ step: 'Health Ready', ok: true, status: 200 });

    // 1. Page availability checks
    for (const p of ['/index.html', '/rma.html', '/employees.html', '/ip-tool-mobile.html', '/clients-details.html', '/admin-settings.html', '/brands-db.js']) {
      const r = await req(p);
      results.e2e.push({ step: `GET ${p}`, ok: r.status === 200, status: r.status });
    }

    // 2. Security checks
    const badJson = await req('/api/contact', { method: 'POST', body: '{bad-json' });
    results.security.push({ check: 'Malformed JSON -> 400', ok: badJson.status === 400, status: badJson.status });

    const bigBody = await req('/api/contact', { method: 'POST', body: JSON.stringify({ name: 'A'.repeat(2_200_000) }) });
    results.security.push({ check: 'Oversized Body -> 413', ok: bigBody.status === 413, status: bigBody.status });

    const unauthAdmin = await req('/api/admin/employees');
    results.security.push({ check: 'Unauth /api/admin/employees -> 401/403', ok: unauthAdmin.status === 401 || unauthAdmin.status === 403, status: unauthAdmin.status });

    // 3. Single-login admin test
    const admLogin = await req('/api/rma/admin/login', {
      method: 'POST',
      body: { email: adminEmail, password: adminPass }
    });
    results.e2e.push({ step: 'Admin Login', ok: admLogin.status === 200 && Boolean(admLogin.json && admLogin.json.token), status: admLogin.status });
    const admToken = admLogin.json && admLogin.json.token;

    if (admToken) {
      // Create employee via admin
      const empCode = 'BOT901';
      const empPass = 'EmpBot#2027!';
      const createEmp = await req('/api/admin/employees', {
        method: 'POST',
        headers: { Authorization: `Bearer ${admToken}` },
        body: { empCode, name: 'Bot Tester', email: 'bot901@apenterprises.test', password: empPass, role: 'Technician', baseSalary: 15000 }
      });
      results.e2e.push({ step: 'Admin Create Employee (BOT901)', ok: createEmp.status === 200 || createEmp.status === 201, status: createEmp.status });

      // Single login with employee credentials via unified /api/auth/login
      const empLogin = await req('/api/auth/login', {
        method: 'POST',
        body: { identifier: empCode, email: empCode, password: empPass }
      });
      results.e2e.push({ step: 'Employee Single Login (BOT901)', ok: empLogin.status === 200 && Boolean(empLogin.json && empLogin.json.token), status: empLogin.status });

      // Public RMA register (verifies form submission & ticket ID creation)
      const rmaCreate = await req('/api/rma/register', {
        method: 'POST',
        body: { customerName: 'Load Bot', phone: '9891375767', email: 'bot-cust@apenterprises.test', product: 'Cisco Switch 2960', issue: 'No PoE power (automated test)' }
      });
      results.e2e.push({ step: 'Create RMA Ticket', ok: rmaCreate.status === 200 || rmaCreate.status === 201, status: rmaCreate.status });
    }

    // 4. 100-Concurrent-User Load Test (300 total requests across endpoints)
    const paths = ['/api/health/ready', '/api/site', '/index.html', '/rma.html', '/ip-tool-mobile.html'];
    const totalUsers = 100;
    const rounds = 3;
    const latencies = [];
    let okCount = 0;
    let errCount = 0;
    const loadStart = Date.now();
    for (let r = 0; r < rounds; r++) {
      await Promise.all(Array.from({ length: totalUsers }, async (_, i) => {
        const p = paths[(i + r) % paths.length];
        const t0 = Date.now();
        try {
          const resp = await req(p);
          latencies.push(Date.now() - t0);
          if (resp.status === 200) okCount++; else errCount++;
        } catch {
          errCount++;
        }
      }));
    }
    const elapsedSec = Math.max(0.01, (Date.now() - loadStart) / 1000);
    results.load = {
      concurrentUsers: totalUsers,
      totalRequests: totalUsers * rounds,
      okCount,
      errCount,
      successRate: `${((okCount / (totalUsers * rounds)) * 100).toFixed(1)}%`,
      rps: Math.round((totalUsers * rounds) / elapsedSec),
      p50Ms: percentile(latencies, 50),
      p95Ms: percentile(latencies, 95),
      p99Ms: percentile(latencies, 99)
    };

    // 5. Virtual Multi-Network Camera Discovery Test
    results.virtualNetwork = await runVirtualCameraNetworkTest();
    console.log(JSON.stringify(results, null, 2));
  } finally {
    srv.kill('SIGTERM');
    try { fs.unlinkSync(TMP_DB); } catch {}
  }
}

main().catch((e) => { console.error(e); process.exit(1); });

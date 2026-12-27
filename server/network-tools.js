const net = require('node:net');
const os = require('node:os');
const dgram = require('node:dgram');
const { execFile } = require('node:child_process');
const crypto = require('node:crypto');

const CAMERA_PORTS = [
  { port: 80, label: 'HTTP Web UI' },
  { port: 443, label: 'HTTPS Web UI' },
  { port: 554, label: 'RTSP Stream' },
  { port: 8000, label: 'Hikvision SDK' },
  { port: 8080, label: 'Alt HTTP' },
  { port: 8899, label: 'ONVIF' },
  { port: 37777, label: 'Dahua SDK' },
  { port: 34567, label: 'XM / CP Plus' },
  { port: 22, label: 'SSH / Linux' }
];

function isBlockedTarget(hostRaw) {
  const h = String(hostRaw || '').trim().toLowerCase();
  if (!h) return true;
  if (h === 'metadata.google.internal' || h === 'metadata' || h === '169.254.169.254' || h === '169.254.170.2') return true;
  if (h.startsWith('169.254.')) return true;
  if (h === 'localhost' || h === '127.0.0.1' || h === '::1' || h === '0.0.0.0') return true;
  if (!/^[a-z0-9.-]+$/i.test(h)) return true;
  return false;
}

function expandTargets(inputRaw, maxHosts = 64) {
  const s = String(inputRaw || '').trim();
  const hosts = [];
  if (/^\d{1,3}(\.\d{1,3}){3}\/\d{1,2}$/.test(s)) {
    const [ipStr, maskStr] = s.split('/');
    const mask = Number(maskStr);
    const parts = ipStr.split('.').map(Number);
    if (parts.some((n) => n < 0 || n > 255) || mask < 24 || mask > 32) {
      throw new Error('CIDR range must be /24 to /32 (e.g. 192.168.1.0/24).');
    }
    const base = `${parts[0]}.${parts[1]}.${parts[2]}.`;
    const count = Math.min(maxHosts, mask === 32 ? 1 : Math.pow(2, 32 - mask));
    const start = mask === 32 ? parts[3] : Math.max(1, parts[3] & (256 - Math.pow(2, 32 - mask)));
    for (let i = 0; i < count && start + i <= 254; i++) {
      const candidate = `${base}${start + i}`;
      if (!isBlockedTarget(candidate)) hosts.push(candidate);
    }
    return hosts;
  }
  const rangeMatch = s.match(/^(\d{1,3}\.\d{1,3}\.\d{1,3}\.)(\d{1,3})-(\d{1,3})$/);
  if (rangeMatch) {
    const prefix = rangeMatch[1];
    const from = Math.max(1, Math.min(254, Number(rangeMatch[2])));
    const to = Math.max(from, Math.min(254, Number(rangeMatch[3])));
    for (let i = from; i <= to && hosts.length < maxHosts; i++) {
      const c = `${prefix}${i}`;
      if (!isBlockedTarget(c)) hosts.push(c);
    }
    return hosts;
  }
  if (/^[a-z0-9.-]+$/i.test(s) && !isBlockedTarget(s)) {
    return [s];
  }
  throw new Error('Enter a valid IP (e.g. 192.168.1.10), range (192.168.1.1-40), or CIDR (192.168.1.0/24).');
}

function tcpCheck(host, port, timeoutMs = 450) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    const sock = new net.Socket();
    let settled = false;
    const finish = (open) => {
      if (settled) return;
      settled = true;
      try { sock.destroy(); } catch {}
      resolve({ port, open, latencyMs: Date.now() - t0 });
    };
    sock.setTimeout(timeoutMs);
    sock.once('connect', () => finish(true));
    sock.once('timeout', () => finish(false));
    sock.once('error', () => finish(false));
    try { sock.connect(port, host); } catch { finish(false); }
  });
}

function inferDeviceMeta(openPorts) {
  const set = new Set(openPorts);
  if (set.has(8000)) return { vendor: 'Hikvision / Compatible', deviceType: set.has(554) ? 'camera' : 'nvr' };
  if (set.has(37777)) return { vendor: 'Dahua / CP Plus', deviceType: 'nvr' };
  if (set.has(34567)) return { vendor: 'XM / Generic DVR', deviceType: 'dvr' };
  if (set.has(8899) || set.has(554)) return { vendor: 'ONVIF / RTSP Device', deviceType: 'camera' };
  if (set.has(22) && !set.has(554)) return { vendor: 'Linux / Router / Server', deviceType: 'router' };
  if (set.has(80) || set.has(443) || set.has(8080)) return { vendor: 'Web-Managed Device', deviceType: 'other' };
  return { vendor: 'Unknown', deviceType: 'other' };
}

async function scanNetwork(targetInput, { ports, timeoutMs = 450, maxHosts = 64 } = {}) {
  const hosts = expandTargets(targetInput, maxHosts);
  const scanPorts = Array.isArray(ports) && ports.length
    ? ports.map(Number).filter((n) => n >= 1 && n <= 65535).slice(0, 12)
    : CAMERA_PORTS.map((p) => p.port);
  const results = [];
  const batchSize = 8;
  for (let i = 0; i < hosts.length; i += batchSize) {
    const batch = hosts.slice(i, i + batchSize);
    const out = await Promise.all(batch.map(async (host) => {
      const checks = await Promise.all(scanPorts.map((pt) => tcpCheck(host, pt, timeoutMs)));
      const open = checks.filter((c) => c.open);
      if (!open.length) return null;
      const openPorts = open.map((c) => c.port);
      const minLatency = Math.min(...open.map((c) => c.latencyMs));
      const meta = inferDeviceMeta(openPorts);
      const httpPort = openPorts.includes(80) ? 80 : (openPorts.includes(8080) ? 8080 : (openPorts.includes(443) ? 443 : openPorts[0]));
      return {
        ip: host,
        openPorts,
        latencyMs: minLatency,
        vendor: meta.vendor,
        deviceType: meta.deviceType,
        hasRtsp: openPorts.includes(554),
        hasOnvif: openPorts.includes(8899),
        webUrl: httpPort === 443 ? `https://${host}` : `http://${host}${httpPort === 80 ? '' : `:${httpPort}`}`,
        rtspUrl: openPorts.includes(554) ? `rtsp://${host}:554/stream1` : ''
      };
    }));
    for (const r of out) if (r) results.push(r);
  }
  return { scannedHosts: hosts.length, found: results };
}

function discoverOnvif(timeoutMs = 2200) {
  return new Promise((resolve) => {
    const found = new Map();
    const sock = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    const msgId = `uuid:${crypto.randomUUID()}`;
    const probeXml = `<?xml version="1.0" encoding="UTF-8"?>
<e:Envelope xmlns:e="http://www.w3.org/2003/05/soap-envelope" xmlns:w="http://schemas.xmlsoap.org/ws/2004/08/addressing" xmlns:d="http://schemas.xmlsoap.org/ws/2005/04/discovery" xmlns:dn="http://www.onvif.org/ver10/network/wsdl">
  <e:Header><w:MessageID>${msgId}</w:MessageID><w:To e:mustUnderstand="true">urn:schemas-xmlsoap-org:ws:2005:04:discovery</w:To><w:Action a:mustUnderstand="true" xmlns:a="http://schemas.xmlsoap.org/ws/2004/08/addressing">http://schemas.xmlsoap.org/ws/2005/04/discovery/Probe</w:Action></e:Header>
  <e:Body><d:Probe><d:Types>dn:NetworkVideoTransmitter</d:Types></d:Probe></e:Body>
</e:Envelope>`;

    sock.on('message', (buf, rinfo) => {
      const xml = buf.toString('utf8');
      const xaddr = (xml.match(/<[^>]*XAddrs[^>]*>([^<]+)</i) || [])[1] || '';
      const scopes = (xml.match(/<[^>]*Scopes[^>]*>([^<]+)</i) || [])[1] || '';
      const nameMatch = scopes.match(/onvif:\/\/www\.onvif\.org\/name\/([^\s]+)/i);
      const hwMatch = scopes.match(/onvif:\/\/www\.onvif\.org\/hardware\/([^\s]+)/i);
      found.set(rinfo.address, {
        ip: rinfo.address,
        xaddr: xaddr.trim().split(/\s+/)[0] || '',
        name: nameMatch ? decodeURIComponent(nameMatch[1]) : 'ONVIF Camera',
        model: hwMatch ? decodeURIComponent(hwMatch[1]) : '',
        vendor: 'ONVIF NVT'
      });
    });

    sock.on('error', () => {
      try { sock.close(); } catch {}
      resolve(Array.from(found.values()));
    });

    try {
      sock.bind(0, () => {
        try {
          sock.setBroadcast(true);
          const buf = Buffer.from(probeXml, 'utf8');
          sock.send(buf, 0, buf.length, 3702, '239.255.255.250');
        } catch {}
      });
    } catch {
      return resolve([]);
    }

    setTimeout(() => {
      try { sock.close(); } catch {}
      resolve(Array.from(found.values()));
    }, timeoutMs);
  });
}

function rtspHandshake(rtspUrl, timeoutMs = 2500) {
  return new Promise((resolve) => {
    let parsed;
    try { parsed = new URL(rtspUrl); } catch { return resolve({ ok: false, detail: 'Invalid RTSP URL' }); }
    const host = parsed.hostname;
    const port = Number(parsed.port) || 554;
    if (isBlockedTarget(host)) return resolve({ ok: false, detail: 'Blocked target IP' });
    const t0 = Date.now();
    const sock = net.createConnection({ host, port });
    let buf = '';
    let done = false;
    const fin = (out) => { if (done) return; done = true; try { sock.destroy(); } catch {} resolve({ ...out, latencyMs: Date.now() - t0 }); };
    sock.setTimeout(timeoutMs, () => fin({ ok: false, detail: 'RTSP connection timed out' }));
    sock.once('error', (e) => fin({ ok: false, detail: e.message }));
    sock.once('connect', () => {
      sock.write(`OPTIONS ${rtspUrl} RTSP/1.0\r\nCSeq: 1\r\nUser-Agent: AP-Enterprises-Probe/1.0\r\n\r\n`);
    });
    sock.on('data', (c) => {
      buf += c.toString('utf8');
      if (buf.includes('\r\n\r\n') || buf.length > 512) {
        const firstLine = buf.split(/\r?\n/)[0] || '';
        const srv = (buf.match(/^Server:\s*(.+)$/im) || [])[1] || '';
        fin({ ok: /^RTSP\/1\.\d\s+(200|401|404)/i.test(firstLine), statusLine: firstLine.trim(), server: srv.trim(), needsAuth: /401/.test(firstLine) });
      }
    });
  });
}

function detectLocalSubnets() {
  const ifaces = os.networkInterfaces();
  const out = [];
  for (const [name, addrs] of Object.entries(ifaces)) {
    for (const addr of addrs || []) {
      if (addr.family !== 'IPv4' || addr.internal) continue;
      if (addr.address.startsWith('169.254.')) continue;
      const parts = addr.address.split('.');
      if (parts.length !== 4) continue;
      const prefix = `${parts[0]}.${parts[1]}.${parts[2]}`;
      out.push({
        iface: name,
        ip: addr.address,
        netmask: addr.netmask,
        cidr24: `${prefix}.0/24`,
        rangeFull: `${prefix}.1-254`
      });
    }
  }
  return out;
}

function runFfprobe(url, timeoutMs = 5000) {
  return new Promise((resolve) => {
    if (!/^(rtsp|rtsps|http|https):\/\//i.test(url)) {
      return resolve({ available: false, ok: false, error: 'Unsupported URL scheme' });
    }
    execFile('ffprobe', ['-v', 'error', '-rtsp_transport', 'tcp', '-show_entries', 'stream=codec_name,width,height,r_frame_rate,codec_type', '-of', 'json', url], { timeout: timeoutMs }, (err, stdout, stderr) => {
      if (err && err.code === 'ENOENT') {
        return resolve({ available: false, ok: false, error: 'ffprobe binary not installed on host (install ffmpeg package on server for full resolution/codec probing).' });
      }
      if (err) {
        return resolve({ available: true, ok: false, error: (stderr || err.message || 'Probe failed').slice(0, 260) });
      }
      try {
        const parsed = JSON.parse(stdout || '{}');
        const streams = (parsed.streams || []).map((s) => ({
          ...s,
          resolution: s.width && s.height ? `${s.width}x${s.height}` : ''
        }));
        return resolve({ available: true, ok: true, streams });
      } catch {
        return resolve({ available: true, ok: true, raw: String(stdout || '').slice(0, 400) });
      }
    });
  });
}

module.exports = {
  CAMERA_PORTS,
  isBlockedTarget,
  detectLocalSubnets,
  tcpCheck,
  scanNetwork,
  discoverOnvif,
  rtspHandshake,
  runFfprobe
};

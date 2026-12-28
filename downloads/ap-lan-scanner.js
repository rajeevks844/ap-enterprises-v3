#!/usr/bin/env node
/* A.P. Enterprises — Offline LAN Camera & Wi-Fi Scanner (Standalone Desktop App / .exe)
 * Runs 100% locally on THIS computer — ZERO internet & ZERO cloud server load!
 * All scan data & saved devices are stored locally in: ap-scanner-data.json
 *
 * Protocols:
 *   • Hikvision SADP Multicast (UDP 239.255.255.250:37020)
 *   • CP Plus / Dahua DHIP Discovery (UDP 239.255.255.250:37810 + broadcast)
 *   • ONVIF WS-Discovery (UDP 239.255.255.250:3702)
 *   • Wi-Fi / LAN Device Sweep + OS ARP Table + MAC OUI Vendor + Reverse DNS
 *
 * Built-in Offline Web UI served at http://127.0.0.1:8787/
 */
const http = require('node:http');
const net = require('node:net');
const os = require('node:os');
const fs = require('node:fs');
const path = require('node:path');
const dgram = require('node:dgram');
const dns = require('node:dns').promises;
const { execFile, exec } = require('node:child_process');
const crypto = require('node:crypto');

const PORT = Number(process.env.AP_SCANNER_PORT || 8787);
const DATA_DIR = process.pkg ? path.dirname(process.execPath) : path.dirname(process.argv[1] || process.cwd());
const DATA_FILE = path.join(DATA_DIR, 'ap-scanner-data.json');
const NO_BROWSER = process.env.AP_NO_BROWSER === '1' || process.argv.includes('--no-browser');

const ALLOWED_ORIGINS = [
  'https://apenterprises.store',
  'https://www.apenterprises.store',
  'http://20.120.217.221',
  'http://127.0.0.1',
  'http://localhost'
];

const PORTS_TO_CHECK = [80, 443, 554, 8000, 8080, 8899, 37777, 34567, 22, 445, 9100];

const OUI_DB = [
  ['00:12:12','Hikvision','camera'],['08:A1:89','Hikvision','camera'],['18:68:CB','Hikvision','camera'],
  ['28:57:BE','Hikvision','camera'],['44:19:B6','Hikvision','camera'],['4C:BD:8F','Hikvision','camera'],
  ['54:C4:15','Hikvision','camera'],['58:03:FB','Hikvision','camera'],['68:6D:BC','Hikvision','camera'],
  ['80:7C:62','Hikvision','camera'],['84:9A:40','Hikvision','camera'],['A4:14:37','Hikvision','camera'],
  ['BC:AD:28','Hikvision','camera'],['C0:56:E3','Hikvision','camera'],['C4:2F:90','Hikvision','camera'],
  ['D4:E8:53','Hikvision','camera'],['DC:07:F8','Hikvision','camera'],['E0:BA:AD','Hikvision','camera'],
  ['14:A7:8B','Dahua / CP Plus','camera'],['38:AF:29','Dahua / CP Plus','camera'],['3C:EF:8C','Dahua / CP Plus','camera'],
  ['40:9F:38','Dahua / CP Plus','camera'],['4C:11:BF','Dahua / CP Plus','camera'],['64:DB:8B','Dahua / CP Plus','camera'],
  ['90:02:A9','Dahua / CP Plus','camera'],['A0:BD:1D','Dahua / CP Plus','camera'],['B0:41:1D','Dahua / CP Plus','camera'],
  ['E0:50:8B','Dahua / CP Plus','camera'],['FC:5F:49','Dahua / CP Plus','camera'],['00:1A:3F','Dahua / CP Plus','camera'],
  ['48:EA:63','Uniview (UNV)','camera'],['6C:F1:7E','Uniview (UNV)','camera'],['C4:79:05','Uniview (UNV)','camera'],
  ['18:E8:29','Ubiquiti','router'],['24:A4:3C','Ubiquiti','router'],['78:8A:20','Ubiquiti','router'],
  ['00:1B:63','Apple','phone'],['28:CF:DA','Apple','phone'],['3C:15:C2','Apple','phone'],['A4:5E:60','Apple','phone'],
  ['F0:18:98','Apple','phone'],['00:16:6C','Samsung','phone'],['28:39:5E','Samsung','phone'],['78:47:1D','Samsung','phone'],
  ['D0:22:BE','Samsung','phone'],['0C:1D:AF','Xiaomi / Redmi','phone'],['28:6C:07','Xiaomi / Redmi','phone'],
  ['64:09:80','Xiaomi / Redmi','phone'],['7C:1D:D9','Xiaomi / Redmi','phone'],['F4:8B:32','Xiaomi / Redmi','phone'],
  ['A4:50:46','OnePlus','phone'],['94:65:2D','OnePlus','phone'],['1C:4B:D6','Realme / Oppo','phone'],['E8:BB:A8','Vivo','phone'],
  ['14:DD:A9','TP-Link','router'],['50:C7:BF','TP-Link','router'],['60:E3:27','TP-Link','router'],['98:DA:C4','TP-Link','router'],
  ['B0:BE:76','TP-Link','router'],['C0:25:E9','TP-Link','router'],['E8:48:B8','TP-Link','router'],
  ['1C:7E:E5','D-Link','router'],['28:10:7B','D-Link','router'],['B8:A3:86','D-Link','router'],
  ['04:95:E6','Tenda','router'],['C8:3A:35','Tenda','router'],['00:1E:13','Cisco','router'],['64:00:F1','Cisco','router'],
  ['B8:27:EB','Raspberry Pi','pc'],['DC:A6:32','Raspberry Pi','pc'],
  ['24:0A:C4','Espressif (IoT)','iot'],['30:AE:A4','Espressif (IoT)','iot'],['A4:CF:12','Espressif (IoT)','iot'],
  ['18:03:73','Dell','pc'],['3C:97:0E','Lenovo','pc'],['D4:3D:7E','Intel','pc'],['AC:2B:6E','Intel','pc'],
  ['3C:D9:2B','HP','printer'],['A0:B3:CC','HP','pc'],['00:26:AB','Epson','printer'],['00:1E:8F','Canon','printer'],
  ['00:80:77','Brother','printer'],['00:E0:4C','Realtek','pc']
];

function loadLocalDb() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
      return {
        savedDevices: Array.isArray(parsed.savedDevices) ? parsed.savedDevices : [],
        lastScan: Array.isArray(parsed.lastScan) ? parsed.lastScan : [],
        lastScanAt: parsed.lastScanAt || ''
      };
    }
  } catch {}
  return { savedDevices: [], lastScan: [], lastScanAt: '' };
}

function saveLocalDb(db) {
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify(db, null, 2), 'utf8');
  } catch (err) {
    console.warn('[storage] Could not write', DATA_FILE, err.message);
  }
}

const normMac = (m) => { const h = String(m || '').toUpperCase().replace(/[^0-9A-F]/g, ''); return h.length === 12 ? h.match(/.{2}/g).join(':') : ''; };
function lookupOui(macRaw) {
  const mac = normMac(macRaw);
  if (!mac) return { mac: '', vendor: '', deviceType: '' };
  const hit = OUI_DB.find(([p]) => p === mac.slice(0, 8));
  if (hit) return { mac, vendor: hit[1], deviceType: hit[2] };
  const rand = Boolean(parseInt(mac.slice(0, 2), 16) & 0x02);
  return { mac, vendor: rand ? 'Phone / Laptop (Private MAC)' : '', deviceType: rand ? 'phone' : '' };
}

function getAdapters() {
  const skip = /^(docker|br-|veth|virbr|tun|tap|wg|wsl|vEthernet|loopback)/i;
  const out = [];
  for (const [iface, addrs] of Object.entries(os.networkInterfaces())) {
    for (const a of addrs || []) {
      if (a.family !== 'IPv4' || a.internal || a.address.startsWith('169.254.')) continue;
      const p = a.address.split('.');
      const pref = `${p[0]}.${p[1]}.${p[2]}`;
      const virtual = skip.test(iface);
      const priority = (!virtual && a.address.startsWith('192.168.')) ? 1 : (!virtual && a.address.startsWith('10.')) ? 2 : (!virtual && /^172\.(1[6-9]|2\d|3[01])\./.test(a.address)) ? 3 : 9;
      out.push({ iface, ip: a.address, mac: normMac(a.mac), netmask: a.netmask, rangeFull: `${pref}.1-254`, cidr24: `${pref}.0/24`, virtual, priority });
    }
  }
  return out.sort((a, b) => a.priority - b.priority);
}

function discoverSadp(bindIp, ms = 2500) {
  return new Promise((resolve) => {
    const found = new Map();
    const sock = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    const xmlProbe = `<?xml version="1.0" encoding="utf-8"?><Probe><Uuid>${crypto.randomUUID().toUpperCase()}</Uuid><Types>inquiry</Types></Probe>`;
    const tag = (x, t) => ((x.match(new RegExp(`<${t}[^>]*>([^<]+)</${t}>`, 'i')) || [])[1] || '').trim();
    sock.on('message', (b, ri) => {
      const x = b.toString('utf8');
      if (!/ProbeMatch|DeviceDescription|DeviceSN/i.test(x)) return;
      const ip = tag(x, 'IPv4Address') || ri.address;
      const model = tag(x, 'DeviceDescription') || tag(x, 'DeviceType') || 'Hikvision Device';
      const httpPort = Number(tag(x, 'HttpPort')) || 80;
      const cmdPort = Number(tag(x, 'CommandPort')) || 8000;
      found.set(ip, {
        ip, mac: normMac(tag(x, 'MAC')), name: model, model, serial: tag(x, 'DeviceSN'),
        firmware: tag(x, 'SoftwareVersion'), vendor: 'Hikvision',
        deviceType: /NVR|DVR|DS-7|DS-8|DS-9/i.test(model) ? 'nvr' : 'camera',
        protocol: 'SADP', openPorts: [...new Set([httpPort, cmdPort, 554])],
        hasRtsp: true, hasOnvif: true,
        webUrl: `http://${ip}${httpPort === 80 ? '' : ':' + httpPort}`,
        rtspUrl: `rtsp://${ip}:554/Streaming/Channels/101`,
        snapshotUrl: `http://${ip}${httpPort === 80 ? '' : ':' + httpPort}/ISAPI/Streaming/channels/101/picture`
      });
    });
    sock.on('error', () => { try { sock.close(); } catch {} resolve([...found.values()]); });
    sock.bind(0, bindIp || undefined, () => {
      try {
        sock.setBroadcast(true); sock.setMulticastTTL(2);
        if (bindIp) { try { sock.setMulticastInterface(bindIp); } catch {} }
        const buf = Buffer.from(xmlProbe, 'utf8');
        sock.send(buf, 0, buf.length, 37020, '239.255.255.250');
        sock.send(buf, 0, buf.length, 37020, '255.255.255.255');
        setTimeout(() => { try { sock.send(buf, 0, buf.length, 37020, '239.255.255.250'); } catch {} }, 600);
      } catch {}
    });
    setTimeout(() => { try { sock.close(); } catch {} resolve([...found.values()]); }, ms);
  });
}

function discoverCpPlus(bindIp, ms = 2500) {
  return new Promise((resolve) => {
    const found = new Map();
    const sock = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    const payload = JSON.stringify({ method: 'DHDiscover.search', params: { mac: '', uni: 1 } });
    const hdr = Buffer.alloc(32);
    hdr.writeUInt32LE(0x20000000, 0); hdr.write('DHIP', 4, 'ascii');
    hdr.writeUInt32LE(payload.length, 16); hdr.writeUInt32LE(payload.length, 24);
    const pkt = Buffer.concat([hdr, Buffer.from(payload, 'utf8')]);
    sock.on('message', (b, ri) => {
      const t = b.toString('utf8'); const i = t.indexOf('{'); if (i < 0) return;
      try {
        const j = JSON.parse(t.slice(i)); const d = j?.params?.deviceInfo || j?.params || {};
        const ip = d?.IPv4Address?.IPAddress || ri.address;
        const model = String(d?.DeviceType || d?.MachineName || 'CP Plus / Dahua');
        const vendor = /CP|IND|CP-/i.test(model + (d?.Vendor || '')) ? 'CP Plus' : 'Dahua / CP Plus';
        const httpPort = Number(d?.HttpPort) || 80; const tcpPort = Number(d?.Port) || 37777;
        found.set(ip, {
          ip, mac: normMac(j?.mac || d?.Mac || ''), name: String(d?.MachineName || model), model,
          serial: String(d?.SerialNo || ''), firmware: String(d?.Version || ''), vendor,
          deviceType: /NVR|XVR|DVR|UVR/i.test(model) ? 'nvr' : 'camera',
          protocol: 'CP+/DHIP', openPorts: [...new Set([httpPort, tcpPort, 554])],
          hasRtsp: true, hasOnvif: true,
          webUrl: `http://${ip}${httpPort === 80 ? '' : ':' + httpPort}`,
          rtspUrl: `rtsp://${ip}:554/cam/realmonitor?channel=1&subtype=0`,
          snapshotUrl: `http://${ip}${httpPort === 80 ? '' : ':' + httpPort}/cgi-bin/snapshot.cgi?channel=1`
        });
      } catch {}
    });
    sock.on('error', () => { try { sock.close(); } catch {} resolve([...found.values()]); });
    sock.bind(0, bindIp || undefined, () => {
      try {
        sock.setBroadcast(true); sock.setMulticastTTL(2);
        if (bindIp) { try { sock.setMulticastInterface(bindIp); } catch {} }
        sock.send(pkt, 0, pkt.length, 37810, '239.255.255.250');
        sock.send(pkt, 0, pkt.length, 37810, '255.255.255.255');
        setTimeout(() => { try { sock.send(pkt, 0, pkt.length, 37810, '239.255.255.250'); } catch {} }, 600);
      } catch {}
    });
    setTimeout(() => { try { sock.close(); } catch {} resolve([...found.values()]); }, ms);
  });
}

function discoverOnvif(bindIp, ms = 2500) {
  return new Promise((resolve) => {
    const found = new Map();
    const sock = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    const xml = `<?xml version="1.0" encoding="UTF-8"?><e:Envelope xmlns:e="http://www.w3.org/2003/05/soap-envelope" xmlns:w="http://schemas.xmlsoap.org/ws/2004/08/addressing" xmlns:d="http://schemas.xmlsoap.org/ws/2005/04/discovery" xmlns:dn="http://www.onvif.org/ver10/network/wsdl"><e:Header><w:MessageID>uuid:${crypto.randomUUID()}</w:MessageID><w:To e:mustUnderstand="true">urn:schemas-xmlsoap-org:ws:2005:04:discovery</w:To><w:Action a:mustUnderstand="true">http://schemas.xmlsoap.org/ws/2005/04/discovery/Probe</w:Action></e:Header><e:Body><d:Probe><d:Types>dn:NetworkVideoTransmitter</d:Types></d:Probe></e:Body></e:Envelope>`;
    sock.on('message', (b, ri) => {
      const s = b.toString('utf8');
      const xaddr = ((s.match(/<[^>]*XAddrs[^>]*>([^<]+)</i) || [])[1] || '').trim().split(/\s+/)[0] || '';
      const scopes = (s.match(/<[^>]*Scopes[^>]*>([^<]+)</i) || [])[1] || '';
      const nm = scopes.match(/onvif:\/\/www\.onvif\.org\/name\/([^\s]+)/i);
      const hw = scopes.match(/onvif:\/\/www\.onvif\.org\/hardware\/([^\s]+)/i);
      found.set(ri.address, {
        ip: ri.address, xaddr, name: nm ? decodeURIComponent(nm[1]) : 'ONVIF Camera',
        model: hw ? decodeURIComponent(hw[1]) : '', vendor: 'ONVIF NVT', deviceType: 'camera',
        protocol: 'ONVIF', openPorts: [80, 554, 8899], hasRtsp: true, hasOnvif: true,
        webUrl: `http://${ri.address}`, rtspUrl: `rtsp://${ri.address}:554/stream1`
      });
    });
    sock.on('error', () => { try { sock.close(); } catch {} resolve([...found.values()]); });
    sock.bind(0, bindIp || undefined, () => {
      try {
        sock.setBroadcast(true); sock.setMulticastTTL(2);
        if (bindIp) { try { sock.setMulticastInterface(bindIp); } catch {} }
        const buf = Buffer.from(xml, 'utf8');
        sock.send(buf, 0, buf.length, 3702, '239.255.255.250');
        setTimeout(() => { try { sock.send(buf, 0, buf.length, 3702, '239.255.255.250'); } catch {} }, 600);
      } catch {}
    });
    setTimeout(() => { try { sock.close(); } catch {} resolve([...found.values()]); }, ms);
  });
}

function tcpCheck(host, port, timeoutMs = 240) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    const s = new net.Socket();
    let done = false;
    const fin = (open) => { if (done) return; done = true; try { s.destroy(); } catch {} resolve({ port, open, latencyMs: Date.now() - t0 }); };
    s.setTimeout(timeoutMs); s.once('connect', () => fin(true)); s.once('timeout', () => fin(false)); s.once('error', () => fin(false));
    try { s.connect(port, host); } catch { fin(false); }
  });
}

function readArp() {
  return new Promise((resolve) => {
    const args = process.platform === 'win32' ? ['-a'] : ['-an'];
    execFile('arp', args, { timeout: 3000 }, (err, out) => {
      if (err || !out) return resolve([]);
      const map = new Map();
      for (const line of String(out).split(/\r?\n/)) {
        const ip = (line.match(/\b(\d{1,3}(?:\.\d{1,3}){3})\b/) || [])[1];
        const mac = normMac((line.match(/\b([0-9a-f]{2}[:-][0-9a-f]{2}[:-][0-9a-f]{2}[:-][0-9a-f]{2}[:-][0-9a-f]{2}[:-][0-9a-f]{2})\b/i) || [])[1]);
        if (!ip || !mac || mac === 'FF:FF:FF:FF:FF:FF' || mac === '00:00:00:00:00:00' || ip.endsWith('.255') || ip.startsWith('224.') || ip.startsWith('239.')) continue;
        map.set(ip, mac);
      }
      resolve([...map.entries()].map(([ip, mac]) => ({ ip, mac })));
    });
  });
}

async function resolveName(ip) {
  try {
    const r = await Promise.race([dns.reverse(ip), new Promise((_, j) => setTimeout(() => j(new Error('t')), 380))]);
    return (Array.isArray(r) && r[0]) ? r[0].replace(/\.local\.?$/i, '') : '';
  } catch { return ''; }
}

function expandRange(target) {
  const m = String(target || '').trim().match(/^(\d{1,3}\.\d{1,3}\.\d{1,3}\.)(\d{1,3})-(\d{1,3})$/);
  if (m) {
    const list = [];
    for (let i = Math.max(1, Number(m[2])); i <= Math.min(254, Number(m[3])); i++) list.push(`${m[1]}${i}`);
    return list;
  }
  const c = String(target || '').trim().match(/^(\d{1,3}\.\d{1,3}\.\d{1,3})\.0\/24$/);
  if (c) return Array.from({ length: 254 }, (_, i) => `${c[1]}.${i + 1}`);
  return getAdapters()[0] ? expandRange(getAdapters()[0].rangeFull) : [];
}

function mergeDevice(map, dev) {
  if (!dev || !dev.ip) return;
  const cur = map.get(dev.ip);
  if (!cur) { map.set(dev.ip, { ...dev, protocols: dev.protocol ? [dev.protocol] : [] }); return; }
  if (dev.mac && !cur.mac) cur.mac = dev.mac;
  if (dev.model && (!cur.model || cur.model === 'ONVIF Camera')) cur.model = dev.model;
  if (dev.name && (!cur.name || cur.name === 'ONVIF Camera' || cur.name === 'Connected Wi-Fi Device')) cur.name = dev.name;
  if (dev.serial && !cur.serial) cur.serial = dev.serial;
  if (dev.firmware && !cur.firmware) cur.firmware = dev.firmware;
  if (dev.vendor && (!cur.vendor || /Wi-Fi|Web-Managed/i.test(cur.vendor))) cur.vendor = dev.vendor;
  if (dev.deviceType && (cur.deviceType === 'other' || cur.deviceType === 'phone')) cur.deviceType = dev.deviceType;
  if (dev.openPorts?.length) cur.openPorts = [...new Set([...(cur.openPorts || []), ...dev.openPorts])].sort((a, b) => a - b);
  if (dev.webUrl && !cur.webUrl) cur.webUrl = dev.webUrl;
  if (dev.rtspUrl && !cur.rtspUrl) cur.rtspUrl = dev.rtspUrl;
  if (dev.snapshotUrl && !cur.snapshotUrl) cur.snapshotUrl = dev.snapshotUrl;
  if (dev.protocol && !cur.protocols.includes(dev.protocol)) cur.protocols.push(dev.protocol);
  cur.hasRtsp = cur.openPorts?.includes(554) || cur.hasRtsp || dev.hasRtsp;
  cur.hasOnvif = cur.openPorts?.includes(8899) || cur.hasOnvif || dev.hasOnvif;
}

const OFFLINE_UI_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>A.P. Enterprises — Offline LAN Camera & Wi-Fi Scanner</title>
<style>
  *{box-sizing:border-box;margin:0;padding:0}
  body{font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#05070c;color:#f1f5f9;min-height:100vh;padding:18px}
  .wrap{max-width:1180px;margin:0 auto}
  .hero{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;padding:16px 20px;border-radius:14px;background:linear-gradient(135deg,#0b1222,#1a0a10);border:1px solid rgba(225,29,72,.35);margin-bottom:14px}
  .hero h1{font-size:21px;letter-spacing:.3px}.hero p{font-size:12.5px;color:#94a3b8;margin-top:3px}
  .badge{display:inline-flex;align-items:center;gap:5px;padding:4px 10px;border-radius:999px;font-size:11px;font-weight:700;background:rgba(34,197,94,.16);color:#4ade80;border:1px solid rgba(34,197,94,.4)}
  .badge.blue{background:rgba(56,189,248,.16);color:#38bdf8;border-color:rgba(56,189,248,.38)}
  .badge.gray{background:rgba(148,163,184,.16);color:#cbd5e1;border-color:rgba(148,163,184,.3)}
  .panel{background:#0b101b;border:1px solid rgba(255,255,255,.11);border-radius:14px;padding:15px;margin-bottom:14px}
  .row{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px}
  input,select{background:#05070c;color:#f8fafc;border:1px solid rgba(255,255,255,.16);border-radius:8px;padding:8px 11px;font:inherit;font-size:13px}
  button,.btn{background:#1e293b;color:#f8fafc;border:1px solid rgba(255,255,255,.16);border-radius:8px;padding:8px 13px;font:inherit;font-size:12.5px;font-weight:700;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;gap:5px}
  .btn-p{background:linear-gradient(135deg,#e11d48,#be123c);border-color:rgba(255,255,255,.2)}
  .btn-b{background:linear-gradient(135deg,#0284c7,#2563eb);border-color:#38bdf8}
  .btn.active{background:#0284c7;border-color:#38bdf8}
  .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(290px,1fr));gap:11px}
  .card{background:#070a12;border:1px solid rgba(255,255,255,.1);border-radius:12px;padding:13px;display:grid;gap:6px;overflow-wrap:anywhere}
  .mono{font-family:ui-monospace,Consolas,monospace;font-size:11.5px;color:#38bdf8}
  .muted{font-size:12px;color:#94a3b8}
  .tabs{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px}
</style>
</head>
<body>
<div class="wrap">
  <div class="hero">
    <div>
      <h1>📹 A.P. Enterprises — Offline LAN Camera &amp; Wi-Fi Tool</h1>
      <p>100% Local on THIS PC • Zero Cloud Load • Saves locally in <code>ap-scanner-data.json</code></p>
    </div>
    <div style="display:flex;gap:8px;flex-wrap:wrap">
      <span class="badge" id="statusPill">● Local Ready</span>
      <a class="btn" href="/export-csv">⬇️ Export CSV</a>
    </div>
  </div>

  <div class="panel">
    <div class="row">
      <label class="muted"><strong>ipconfig Adapter:</strong></label>
      <select id="adSel" style="min-width:250px"></select>
      <input id="targetInp" style="flex:1;min-width:200px" placeholder="192.168.1.1-254">
      <button class="btn-p" onclick="runScan('all')">📡 Scan All (Cameras + Wi-Fi)</button>
      <button class="btn-b" onclick="runScan('cameras')">🎥 Cameras Only</button>
      <button onclick="runScan('wifi')">📱 Wi-Fi Devices</button>
    </div>
    <div class="tabs">
      <button class="btn active" data-f="all">All (<span id="cAll">0</span>)</button>
      <button class="btn" data-f="cctv">🎥 Cameras / NVR / DVR (<span id="cCctv">0</span>)</button>
      <button class="btn" data-f="wifi">📱 Phones / PCs / Routers (<span id="cWifi">0</span>)</button>
      <button class="btn" data-f="saved">💾 Saved Locally (<span id="cSaved">0</span>)</button>
    </div>
    <div id="msg" class="muted" style="font-weight:700;margin-bottom:10px">Click "Scan All" to find Hikvision SADP, CP Plus, ONVIF &amp; all Wi-Fi devices on your LAN.</div>
    <div class="grid" id="grid"></div>
  </div>
</div>
<script>
let allDevs=[], savedDevs=[], filter='all';
const esc=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const isCctv=d=>['camera','nvr','dvr'].includes(d.deviceType)||/SADP|CP\+|DHIP|ONVIF/i.test((d.protocols||[]).join(' '))||(d.openPorts||[]).some(p=>[554,8000,8899,37777,34567].includes(Number(p)));
const icon=d=>({camera:'📹',nvr:'🗄️',dvr:'📼',phone:'📱',pc:'💻',router:'🌐',printer:'🖨️',iot:'📡'}[d.deviceType]||'🔌');
function render(){
  const cc=allDevs.filter(isCctv).length;
  cAll.textContent=allDevs.length; cCctv.textContent=cc; cWifi.textContent=allDevs.length-cc; cSaved.textContent=savedDevs.length;
  const list=filter==='saved'?savedDevs:allDevs.filter(d=>filter==='all'?true:filter==='cctv'?isCctv(d):!isCctv(d));
  grid.innerHTML=list.map(d=>\`<div class="card">
    <div style="display:flex;justify-content:space-between;gap:6px;flex-wrap:wrap"><strong>\${icon(d)} \${esc(d.name||d.model||d.vendor||d.ip)}</strong><div style="display:flex;gap:4px;flex-wrap:wrap">\${(d.protocols||[]).map(p=>\`<span class="badge">\${esc(p)}</span>\`).join('')}</div></div>
    <div class="mono">IP: \${esc(d.ip)}\${d.mac?' • MAC: '+esc(d.mac):''}</div>
    <div class="muted"><strong>Make:</strong> \${esc(d.vendor||'Unknown')}\${d.model?' • <strong>Model:</strong> '+esc(d.model):''}\${d.serial?' • <strong>SN:</strong> '+esc(d.serial):''}</div>
    <div class="mono" style="color:#94a3b8">Ports: \${esc((d.openPorts||[]).join(', ')||'ARP / ICMP')} • \${esc((d.deviceType||'other').toUpperCase())}</div>
    <div class="row" style="margin:4px 0 0">
      \${filter==='saved'?\`<button onclick="delDev('\${esc(d.id||d.ip)}')">🗑️ Remove</button>\`:\`<button class="btn-b" onclick='saveDev(\${JSON.stringify(d).replace(/'/g,"&#39;")})'>💾 Save Local</button>\`}
      \${d.webUrl?\`<a class="btn" href="\${esc(d.webUrl)}" target="_blank">🔗 Open UI</a>\`:''}
      \${d.rtspUrl?\`<button onclick="navigator.clipboard?.writeText('\${esc(d.rtspUrl)}')">📋 RTSP</button>\`:''}
    </div></div>\`).join('')||'<div class="muted">No devices found in this view yet.</div>';
}
document.querySelectorAll('[data-f]').forEach(b=>b.onclick=()=>{filter=b.dataset.f;document.querySelectorAll('[data-f]').forEach(x=>x.classList.toggle('active',x===b));render();});
async function boot(){
  const h=await (await fetch('/health')).json();
  statusPill.textContent='● '+h.host+' Ready';
  adSel.innerHTML=(h.adapters||[]).map(a=>\`<option value="\${esc(a.ip)}" data-r="\${esc(a.rangeFull)}">\${esc(a.iface)}: \${esc(a.ip)} (\${esc(a.rangeFull)})\</option>\`).join('');
  if(h.adapters&&h.adapters[0]) targetInp.value=h.adapters[0].rangeFull;
  adSel.onchange=()=>{const o=adSel.selectedOptions[0];if(o?.dataset.r)targetInp.value=o.dataset.r;};
  const db=await (await fetch('/devices')).json();
  savedDevs=db.savedDevices||[]; allDevs=db.lastScan||[]; render();
}
async function runScan(mode){
  msg.textContent='Scanning '+targetInp.value+' via '+mode.toUpperCase()+' (SADP + CP Plus + ONVIF + ARP)…';
  const ep=mode==='cameras'?'/cameras':mode==='wifi'?'/wifi':'/scan-all';
  const r=await fetch(ep,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({target:targetInp.value,bindIp:adSel.value})});
  const d=await r.json(); allDevs=d.found||[];
  msg.textContent='✅ Found '+allDevs.length+' device(s) on your LAN (saved locally to ap-scanner-data.json).';
  render();
}
async function saveDev(d){
  await fetch('/devices',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(d)});
  const db=await (await fetch('/devices')).json(); savedDevs=db.savedDevices||[]; render();
}
async function delDev(id){
  await fetch('/devices/'+encodeURIComponent(id),{method:'DELETE'});
  const db=await (await fetch('/devices')).json(); savedDevs=db.savedDevices||[]; render();
}
boot();
</script>
</body>
</html>`;

function setCors(req, res) {
  const origin = req.headers.origin || '';
  const ok = !origin || ALLOWED_ORIGINS.some((o) => origin === o || origin.startsWith('http://127.0.0.1:') || origin.startsWith('http://localhost:'));
  if (ok && origin) res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Access-Control-Allow-Private-Network', 'true');
}

function readBody(req) {
  return new Promise((r) => { let b = ''; req.on('data', (c) => b += c); req.on('end', () => { try { r(b ? JSON.parse(b) : {}); } catch { r({}); } }); });
}

const server = http.createServer(async (req, res) => {
  setCors(req, res);
  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
  const send = (code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); };

  try {
    if (req.method === 'GET' && (req.url === '/' || req.url === '/index.html')) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(OFFLINE_UI_HTML);
    }
    if (req.method === 'GET' && req.url === '/health') {
      const db = loadLocalDb();
      return send(200, {
        ok: true, bridge: 'ap-lan-scanner', version: '2.0-offline',
        platform: process.platform, host: os.hostname(),
        dataFile: DATA_FILE, savedCount: db.savedDevices.length,
        adapters: getAdapters()
      });
    }
    if (req.method === 'GET' && req.url === '/devices') {
      return send(200, { ok: true, ...loadLocalDb() });
    }
    if (req.method === 'POST' && req.url === '/devices') {
      const dev = await readBody(req);
      const db = loadLocalDb();
      const id = String(dev.id || dev.ip || Date.now());
      const next = { ...dev, id, savedAt: new Date().toISOString() };
      const idx = db.savedDevices.findIndex((x) => x.id === id || x.ip === dev.ip);
      if (idx >= 0) db.savedDevices[idx] = next;
      else db.savedDevices.unshift(next);
      saveLocalDb(db);
      return send(201, { ok: true, device: next, count: db.savedDevices.length });
    }
    if (req.method === 'DELETE' && req.url.startsWith('/devices/')) {
      const id = decodeURIComponent(req.url.slice('/devices/'.length));
      const db = loadLocalDb();
      db.savedDevices = db.savedDevices.filter((x) => x.id !== id && x.ip !== id);
      saveLocalDb(db);
      return send(200, { ok: true, count: db.savedDevices.length });
    }
    if (req.method === 'GET' && req.url === '/export-csv') {
      const db = loadLocalDb();
      const list = [...db.savedDevices, ...db.lastScan.filter((x) => !db.savedDevices.some((s) => s.ip === x.ip))];
      const rows = [['IP', 'Name', 'Make', 'Model', 'Serial', 'MAC', 'Type', 'Protocols', 'Ports', 'RTSP', 'WebUI']];
      list.forEach((d) => rows.push([d.ip, d.name, d.vendor, d.model, d.serial, d.mac, d.deviceType, (d.protocols || []).join('|'), (d.openPorts || []).join('|'), d.rtspUrl, d.webUrl]));
      const csv = rows.map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
      res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="ap-lan-scan-devices.csv"' });
      return res.end(csv);
    }
    if (req.method === 'POST' && (req.url === '/scan-all' || req.url === '/cameras' || req.url === '/wifi')) {
      const body = await readBody(req);
      const adapters = getAdapters();
      const bindIp = body.bindIp || adapters[0]?.ip || '';
      const target = body.target || adapters[0]?.rangeFull || '192.168.1.1-254';
      const byIp = new Map();

      if (req.url === '/scan-all' || req.url === '/cameras') {
        const [sadp, cp, onvif] = await Promise.all([discoverSadp(bindIp, 2600), discoverCpPlus(bindIp, 2600), discoverOnvif(bindIp, 2600)]);
        [...sadp, ...cp, ...onvif].forEach((d) => mergeDevice(byIp, d));
      }

      const hosts = expandRange(target);
      const ports = req.url === '/cameras' ? [80, 554, 8000, 8899, 37777, 34567] : PORTS_TO_CHECK;
      for (let i = 0; i < hosts.length; i += 32) {
        const batch = hosts.slice(i, i + 32);
        const out = await Promise.all(batch.map(async (ip) => {
          const checks = await Promise.all(ports.map((pt) => tcpCheck(ip, pt, 240)));
          const open = checks.filter((c) => c.open);
          if (!open.length) return null;
          const openPorts = open.map((c) => c.port);
          const dt = openPorts.includes(8000) ? (openPorts.includes(554) ? 'camera' : 'nvr')
            : openPorts.includes(37777) ? 'nvr' : openPorts.includes(34567) ? 'dvr'
            : (openPorts.includes(554) || openPorts.includes(8899)) ? 'camera'
            : openPorts.includes(9100) ? 'printer' : openPorts.includes(445) ? 'pc'
            : openPorts.includes(22) ? 'router' : 'other';
          const httpPort = openPorts.includes(80) ? 80 : openPorts.includes(8080) ? 8080 : openPorts.includes(443) ? 443 : openPorts[0];
          return {
            ip, openPorts, latencyMs: Math.min(...open.map((c) => c.latencyMs)),
            vendor: openPorts.includes(8000) ? 'Hikvision / Compatible' : openPorts.includes(37777) ? 'Dahua / CP Plus' : openPorts.includes(34567) ? 'XM / DVR' : openPorts.includes(554) ? 'ONVIF / RTSP' : '',
            deviceType: dt, protocol: 'TCP',
            webUrl: httpPort === 443 ? `https://${ip}` : `http://${ip}${httpPort === 80 ? '' : ':' + httpPort}`,
            rtspUrl: openPorts.includes(554) ? `rtsp://${ip}:554/stream1` : ''
          };
        }));
        out.filter(Boolean).forEach((d) => mergeDevice(byIp, d));
      }

      const hostSet = new Set(hosts);
      const arpRows = await readArp();
      for (const row of arpRows) {
        if (!hostSet.has(row.ip) && !byIp.has(row.ip)) continue;
        const oui = lookupOui(row.mac);
        mergeDevice(byIp, { ip: row.ip, mac: oui.mac, vendor: oui.vendor || 'Connected Wi-Fi Device', deviceType: oui.deviceType || 'other', protocol: 'ARP', openPorts: [] });
      }

      const found = [...byIp.values()].sort((a, b) => a.ip.split('.').map(Number).reduce((x, y, i) => x + y * (256 ** (3 - i)), 0) - b.ip.split('.').map(Number).reduce((x, y, i) => x + y * (256 ** (3 - i)), 0));
      await Promise.all(found.slice(0, 80).map(async (d) => { if (!d.name) { const hn = await resolveName(d.ip); if (hn) d.name = hn; } }));

      const db = loadLocalDb();
      db.lastScan = found;
      db.lastScanAt = new Date().toISOString();
      saveLocalDb(db);

      return send(200, { ok: true, mode: 'local-offline-exe', bindIp, target, scannedHosts: hosts.length, found, dataFile: DATA_FILE });
    }
    send(404, { error: 'Not found' });
  } catch (err) {
    send(500, { error: err.message || 'Scanner error' });
  }
});

server.listen(PORT, '127.0.0.1', () => {
  const url = `http://127.0.0.1:${PORT}/`;
  const ads = getAdapters();
  console.log(`\n✅ A.P. Enterprises OFFLINE LAN Camera & Wi-Fi Scanner running at ${url}`);
  console.log(`💾 All data stored locally in: ${DATA_FILE} (ZERO cloud load!)`);
  ads.forEach((a) => console.log(`   • ${a.iface}: ${a.ip} (Range: ${a.rangeFull})`));
  if (!NO_BROWSER) {
    const cmd = process.platform === 'win32' ? `start "" "${url}"` : process.platform === 'darwin' ? `open "${url}"` : `xdg-open "${url}"`;
    exec(cmd, () => {});
  }
});

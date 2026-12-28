#!/usr/bin/env node
/* A.P. Enterprises — Local Office LAN Camera & Wi-Fi Scanner Bridge (Zero Dependencies!)
 * Run on any Windows/Mac/Linux PC connected to the SAME Wi-Fi/LAN as your Hikvision / CP Plus / ONVIF cameras:
 *   node ap-lan-scanner.js
 * Listens privately on http://127.0.0.1:8787 (only accessible from THIS computer's browser!)
 * Supports: ipconfig LAN auto-detect, Hikvision SADP (37020), Dahua/CP Plus DHIP (37810),
 *           ONVIF WS-Discovery (3702), ARP Wi-Fi device list (Phones/PCs/Printers/Routers),
 *           MAC OUI Vendor/Make lookup, reverse DNS Device Name, & CCTV TCP port sweep.
 */
const http = require('node:http');
const net = require('node:net');
const os = require('node:os');
const dgram = require('node:dgram');
const dns = require('node:dns').promises;
const { execFile } = require('node:child_process');
const crypto = require('node:crypto');

const PORT = Number(process.env.AP_SCANNER_PORT || 8787);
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

function tcpCheck(host, port, timeoutMs = 260) {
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
    const r = await Promise.race([dns.reverse(ip), new Promise((_, j) => setTimeout(() => j(new Error('t')), 400))]);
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

function setCors(req, res) {
  const origin = req.headers.origin || '';
  const ok = !origin || ALLOWED_ORIGINS.some((o) => origin === o || origin.startsWith('http://127.0.0.1:') || origin.startsWith('http://localhost:'));
  if (ok && origin) res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Access-Control-Allow-Private-Network', 'true');
}

const server = http.createServer(async (req, res) => {
  setCors(req, res);
  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
  const send = (code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); };

  try {
    if (req.method === 'GET' && req.url === '/health') {
      const adapters = getAdapters();
      return send(200, { ok: true, bridge: 'ap-lan-scanner', version: '1.0', platform: process.platform, host: os.hostname(), adapters });
    }
    if (req.method === 'POST' && (req.url === '/scan-all' || req.url === '/cameras' || req.url === '/wifi')) {
      const raw = await new Promise((r) => { let b = ''; req.on('data', (c) => b += c); req.on('end', () => r(b)); });
      const body = raw ? JSON.parse(raw) : {};
      const adapters = getAdapters();
      const bindIp = body.bindIp || adapters[0]?.ip || '';
      const target = body.target || adapters[0]?.rangeFull || '192.168.1.1-254';
      const byIp = new Map();

      if (req.url === '/scan-all' || req.url === '/cameras') {
        const [sadp, cp, onvif] = await Promise.all([
          discoverSadp(bindIp, 2600),
          discoverCpPlus(bindIp, 2600),
          discoverOnvif(bindIp, 2600)
        ]);
        [...sadp, ...cp, ...onvif].forEach((d) => mergeDevice(byIp, d));
      }

      const hosts = expandRange(target);
      if (req.url === '/scan-all' || req.url === '/wifi' || req.url === '/cameras') {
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
      }

      // Read ARP table for ALL Wi-Fi devices (phones, PCs, TVs, printers, routers, cameras)
      const hostSet = new Set(hosts);
      const arpRows = await readArp();
      for (const row of arpRows) {
        if (!hostSet.has(row.ip) && !byIp.has(row.ip)) continue;
        const oui = lookupOui(row.mac);
        mergeDevice(byIp, {
          ip: row.ip, mac: oui.mac, vendor: oui.vendor || 'Connected Wi-Fi Device',
          deviceType: oui.deviceType || 'other', protocol: 'ARP', openPorts: []
        });
      }

      const found = [...byIp.values()].sort((a, b) => a.ip.split('.').map(Number).reduce((x, y, i) => x + y * (256 ** (3 - i)), 0) - b.ip.split('.').map(Number).reduce((x, y, i) => x + y * (256 ** (3 - i)), 0));
      await Promise.all(found.slice(0, 80).map(async (d) => {
        if (!d.name) { const hn = await resolveName(d.ip); if (hn) d.name = hn; }
      }));

      return send(200, { ok: true, mode: 'local-lan-bridge', bindIp, target, scannedHosts: hosts.length, found });
    }
    send(404, { error: 'Not found' });
  } catch (err) {
    send(500, { error: err.message || 'Scanner error' });
  }
});

server.listen(PORT, '127.0.0.1', () => {
  const ads = getAdapters();
  console.log(`\n✅ A.P. Enterprises Local LAN Scanner Bridge running at http://127.0.0.1:${PORT}`);
  console.log(`📡 Detected LAN adapters (same as ipconfig):`);
  ads.forEach((a) => console.log(`   • ${a.iface}: ${a.ip} (Range: ${a.rangeFull})`));
  console.log(`\n👉 Keep this window open and click "Scan All" inside https://apenterprises.store/ip-scanner.html !\n`);
});

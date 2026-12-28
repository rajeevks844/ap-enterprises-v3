/* A.P. Enterprises — Multi-Protocol Offline LAN Scanner Engine
 * Supports: Hikvision SADP (37020), CP Plus/Dahua DHIP (37810), ONVIF WS-Discovery (3702),
 *           SSDP/UPnP (1900), 25-Port CCTV Sweep, OS ARP Table, MAC OUI Lookup & 260+ Brand Detection.
 */
const net = require('node:net');
const os = require('node:os');
const dgram = require('node:dgram');
const http = require('node:http');
const dns = require('node:dns').promises;
const { execFile } = require('node:child_process');
const crypto = require('node:crypto');
const { BRANDS, OUI_DB, SCAN_PORTS, matchBrandName, getProfile } = require('./brands-db');

const normMac = (m) => {
  const h = String(m || '').toUpperCase().replace(/[^0-9A-F]/g, '');
  return h.length === 12 ? h.match(/.{2}/g).join(':') : '';
};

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
      const priority = (!virtual && a.address.startsWith('192.168.')) ? 1
        : (!virtual && a.address.startsWith('10.')) ? 2
        : (!virtual && /^172\.(1[6-9]|2\d|3[01])\./.test(a.address)) ? 3
        : 9;
      out.push({ iface, ip: a.address, mac: normMac(a.mac), netmask: a.netmask, rangeFull: `${pref}.1-254`, cidr24: `${pref}.0/24`, virtual, priority });
    }
  }
  return out.sort((a, b) => a.priority - b.priority);
}

function discoverSadp(bindIp, ms = 2600) {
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
      const brand = matchBrandName(model) || 'Hikvision';
      const prof = getProfile(brand);
      const httpPort = Number(tag(x, 'HttpPort')) || 80;
      const cmdPort = Number(tag(x, 'CommandPort')) || 8000;
      found.set(ip, {
        ip, mac: normMac(tag(x, 'MAC')), name: model, model, serial: tag(x, 'DeviceSN'),
        firmware: tag(x, 'SoftwareVersion'), vendor: brand,
        deviceType: /NVR|DVR|DS-7|DS-8|DS-9/i.test(model) ? 'nvr' : 'camera',
        protocol: 'SADP', openPorts: [...new Set([httpPort, cmdPort, 554])],
        hasRtsp: true, hasOnvif: true,
        webUrl: `http://${ip}${httpPort === 80 ? '' : ':' + httpPort}`,
        rtspUrl: `rtsp://${ip}:554${prof.rtsp}`,
        snapshotUrl: prof.snap ? `http://${ip}${httpPort === 80 ? '' : ':' + httpPort}${prof.snap}` : ''
      });
    });
    sock.on('error', () => { try { sock.close(); } catch {} resolve([...found.values()]); });
    try {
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
    } catch { return resolve([]); }
    setTimeout(() => { try { sock.close(); } catch {} resolve([...found.values()]); }, ms);
  });
}

function discoverCpPlus(bindIp, ms = 2600) {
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
        const vendor = matchBrandName(model + ' ' + (d?.Vendor || '')) || (/CP|IND|CP-/i.test(model) ? 'CP Plus' : 'Dahua / CP Plus');
        const prof = getProfile(vendor);
        const httpPort = Number(d?.HttpPort) || 80; const tcpPort = Number(d?.Port) || 37777;
        found.set(ip, {
          ip, mac: normMac(j?.mac || d?.Mac || ''), name: String(d?.MachineName || model), model,
          serial: String(d?.SerialNo || ''), firmware: String(d?.Version || ''), vendor,
          deviceType: /NVR|XVR|DVR|UVR/i.test(model) ? 'nvr' : 'camera',
          protocol: 'CP+/DHIP', openPorts: [...new Set([httpPort, tcpPort, 554])],
          hasRtsp: true, hasOnvif: true,
          webUrl: `http://${ip}${httpPort === 80 ? '' : ':' + httpPort}`,
          rtspUrl: `rtsp://${ip}:554${prof.rtsp}`,
          snapshotUrl: prof.snap ? `http://${ip}${httpPort === 80 ? '' : ':' + httpPort}${prof.snap}` : ''
        });
      } catch {}
    });
    sock.on('error', () => { try { sock.close(); } catch {} resolve([...found.values()]); });
    try {
      sock.bind(0, bindIp || undefined, () => {
        try {
          sock.setBroadcast(true); sock.setMulticastTTL(2);
          if (bindIp) { try { sock.setMulticastInterface(bindIp); } catch {} }
          sock.send(pkt, 0, pkt.length, 37810, '239.255.255.250');
          sock.send(pkt, 0, pkt.length, 37810, '255.255.255.255');
          setTimeout(() => { try { sock.send(pkt, 0, pkt.length, 37810, '239.255.255.250'); } catch {} }, 600);
        } catch {}
      });
    } catch { return resolve([]); }
    setTimeout(() => { try { sock.close(); } catch {} resolve([...found.values()]); }, ms);
  });
}

function discoverOnvif(bindIp, ms = 2600) {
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
      const name = nm ? decodeURIComponent(nm[1]) : 'ONVIF Camera';
      const model = hw ? decodeURIComponent(hw[1]) : '';
      const vendor = matchBrandName(`${name} ${model} ${scopes}`) || 'ONVIF NVT';
      const prof = getProfile(vendor);
      let onvifPort = 8899;
      try { if (xaddr) onvifPort = Number(new URL(xaddr).port) || 80; } catch {}
      found.set(ri.address, {
        ip: ri.address, xaddr, name, model, vendor, deviceType: 'camera',
        protocol: 'ONVIF', openPorts: [...new Set([80, 554, onvifPort])],
        hasRtsp: true, hasOnvif: true,
        webUrl: `http://${ri.address}`, rtspUrl: `rtsp://${ri.address}:554${prof.rtsp}`
      });
    });
    sock.on('error', () => { try { sock.close(); } catch {} resolve([...found.values()]); });
    try {
      sock.bind(0, bindIp || undefined, () => {
        try {
          sock.setBroadcast(true); sock.setMulticastTTL(2);
          if (bindIp) { try { sock.setMulticastInterface(bindIp); } catch {} }
          const buf = Buffer.from(xml, 'utf8');
          sock.send(buf, 0, buf.length, 3702, '239.255.255.250');
          setTimeout(() => { try { sock.send(buf, 0, buf.length, 3702, '239.255.255.250'); } catch {} }, 600);
        } catch {}
      });
    } catch { return resolve([]); }
    setTimeout(() => { try { sock.close(); } catch {} resolve([...found.values()]); }, ms);
  });
}

function discoverSsdp(bindIp, ms = 2200) {
  return new Promise((resolve) => {
    const found = new Map();
    const sock = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    const msg = 'M-SEARCH * HTTP/1.1\r\nHOST: 239.255.255.250:1900\r\nMAN: "ssdp:discover"\r\nMX: 2\r\nST: ssdp:all\r\n\r\n';
    sock.on('message', (b, ri) => {
      const txt = b.toString('utf8');
      const srv = (txt.match(/^SERVER:\s*(.+)$/im) || [])[1] || '';
      const brand = matchBrandName(txt);
      if (!brand && !/camera|nvr|dvr|router|gateway|axis|bosch|sony|panasonic|printer/i.test(txt)) return;
      const isCam = Boolean(brand) || /camera|nvr|dvr|ipcam|onvif/i.test(txt);
      found.set(ri.address, {
        ip: ri.address,
        name: brand ? `${brand} Device` : srv.trim().slice(0, 40) || 'UPnP Device',
        vendor: brand || srv.trim().slice(0, 32) || 'UPnP Device',
        deviceType: isCam ? 'camera' : 'router',
        protocol: 'SSDP',
        openPorts: isCam ? [80, 554] : [80],
        webUrl: `http://${ri.address}`
      });
    });
    sock.on('error', () => { try { sock.close(); } catch {} resolve([...found.values()]); });
    try {
      sock.bind(0, bindIp || undefined, () => {
        try {
          sock.setBroadcast(true); sock.setMulticastTTL(2);
          if (bindIp) { try { sock.setMulticastInterface(bindIp); } catch {} }
          const buf = Buffer.from(msg, 'utf8');
          sock.send(buf, 0, buf.length, 1900, '239.255.255.250');
        } catch {}
      });
    } catch { return resolve([]); }
    setTimeout(() => { try { sock.close(); } catch {} resolve([...found.values()]); }, ms);
  });
}

function tcpCheck(host, port, timeoutMs = 210) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    const s = new net.Socket();
    let done = false;
    const fin = (open) => { if (done) return; done = true; try { s.destroy(); } catch {} resolve({ port, open, latencyMs: Date.now() - t0 }); };
    s.setTimeout(timeoutMs); s.once('connect', () => fin(true)); s.once('timeout', () => fin(false)); s.once('error', () => fin(false));
    try { s.connect(port, host); } catch { fin(false); }
  });
}

function probeHttpBrand(ip, port = 80) {
  return new Promise((resolve) => {
    const req = http.request({ host: ip, port, path: '/', method: 'GET', timeout: 650 }, (res) => {
      const hdrStr = `${res.headers.server || ''} ${res.headers['www-authenticate'] || ''}`;
      let body = '';
      res.on('data', (c) => { if (body.length < 1500) body += c.toString('utf8'); });
      res.on('end', () => {
        const title = (body.match(/<title[^>]*>([^<]{1,60})<\/title>/i) || [])[1] || '';
        const brand = matchBrandName(`${hdrStr} ${title}`);
        resolve({ brand, title: title.trim(), server: String(res.headers.server || '').slice(0, 40) });
      });
    });
    req.on('timeout', () => { req.destroy(); resolve({ brand: '', title: '', server: '' }); });
    req.on('error', () => resolve({ brand: '', title: '', server: '' }));
    req.end();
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
  const ad = getAdapters()[0];
  return ad ? expandRange(ad.rangeFull) : [];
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
  if (dev.vendor && (!cur.vendor || /Wi-Fi|Web-Managed|Unknown|UPnP/i.test(cur.vendor))) cur.vendor = dev.vendor;
  if (dev.deviceType && (cur.deviceType === 'other' || cur.deviceType === 'phone')) cur.deviceType = dev.deviceType;
  if (dev.openPorts?.length) cur.openPorts = [...new Set([...(cur.openPorts || []), ...dev.openPorts])].sort((a, b) => a - b);
  if (dev.webUrl && !cur.webUrl) cur.webUrl = dev.webUrl;
  if (dev.rtspUrl && !cur.rtspUrl) cur.rtspUrl = dev.rtspUrl;
  if (dev.snapshotUrl && !cur.snapshotUrl) cur.snapshotUrl = dev.snapshotUrl;
  if (dev.protocol && !cur.protocols.includes(dev.protocol)) cur.protocols.push(dev.protocol);
  cur.hasRtsp = cur.openPorts?.includes(554) || cur.hasRtsp || dev.hasRtsp;
  cur.hasOnvif = cur.openPorts?.includes(8899) || cur.hasOnvif || dev.hasOnvif;
}

async function runFullScan({ mode = 'all', target = '', bindIp = '' } = {}) {
  const adapters = getAdapters();
  const useIp = bindIp || adapters[0]?.ip || '';
  const useTarget = target || adapters[0]?.rangeFull || '192.168.1.1-254';
  const byIp = new Map();

  if (mode === 'all' || mode === 'cameras') {
    const [sadp, cp, onvif, ssdp] = await Promise.all([
      discoverSadp(useIp, 2600),
      discoverCpPlus(useIp, 2600),
      discoverOnvif(useIp, 2600),
      discoverSsdp(useIp, 2200)
    ]);
    [...sadp, ...cp, ...onvif, ...ssdp].forEach((d) => mergeDevice(byIp, d));
  }

  const hosts = expandRange(useTarget);
  const ports = mode === 'cameras'
    ? [80, 81, 88, 443, 554, 2020, 3000, 5000, 7447, 8000, 8554, 8800, 8899, 9000, 9008, 10554, 34567, 37777]
    : SCAN_PORTS;

  for (let i = 0; i < hosts.length; i += 32) {
    const batch = hosts.slice(i, i + 32);
    const out = await Promise.all(batch.map(async (ip) => {
      const checks = await Promise.all(ports.map((pt) => tcpCheck(ip, pt, 200)));
      const open = checks.filter((c) => c.open);
      if (!open.length) return null;
      const openPorts = open.map((c) => c.port);
      const dt = openPorts.includes(8000) ? (openPorts.includes(554) ? 'camera' : 'nvr')
        : openPorts.includes(37777) ? 'nvr' : openPorts.includes(34567) ? 'dvr'
        : openPorts.some((pt) => [554, 8899, 2020, 7447, 8554, 9008, 10554].includes(pt)) ? 'camera'
        : openPorts.includes(9100) ? 'printer' : openPorts.includes(445) ? 'pc'
        : openPorts.includes(22) ? 'router' : 'other';
      const httpPort = openPorts.includes(80) ? 80 : openPorts.includes(8080) ? 8080 : openPorts.includes(443) ? 443 : openPorts[0];
      return {
        ip, openPorts, latencyMs: Math.min(...open.map((c) => c.latencyMs)),
        vendor: openPorts.includes(8000) ? 'Hikvision / Compatible'
          : openPorts.includes(37777) ? 'Dahua / CP Plus'
          : openPorts.includes(34567) ? 'Xiongmai (XM) / DVR'
          : openPorts.includes(2020) ? 'TP-Link Tapo / VIGI'
          : openPorts.includes(7447) ? 'Ubiquiti UniFi'
          : openPorts.includes(554) ? 'ONVIF / RTSP Camera' : '',
        deviceType: dt, protocol: 'TCP',
        webUrl: httpPort === 443 ? `https://${ip}` : `http://${ip}${httpPort === 80 ? '' : ':' + httpPort}`,
        rtspUrl: openPorts.includes(554) ? `rtsp://${ip}:554/stream1` : ''
      };
    }));
    out.filter(Boolean).forEach((d) => mergeDevice(byIp, d));
  }

  // Merge ARP table for ALL Wi-Fi devices (phones, PCs, laptops, printers, routers, cameras)
  const hostSet = new Set(hosts);
  const arpRows = await readArp();
  for (const row of arpRows) {
    if (!hostSet.has(row.ip) && !byIp.has(row.ip)) continue;
    const oui = lookupOui(row.mac);
    mergeDevice(byIp, { ip: row.ip, mac: oui.mac, vendor: oui.vendor || 'Connected Wi-Fi Device', deviceType: oui.deviceType || 'other', protocol: 'ARP', openPorts: [] });
  }

  const found = [...byIp.values()].sort((a, b) =>
    a.ip.split('.').map(Number).reduce((x, y, i) => x + y * (256 ** (3 - i)), 0) -
    b.ip.split('.').map(Number).reduce((x, y, i) => x + y * (256 ** (3 - i)), 0)
  );

  // Enrich HTTP banner brand + reverse DNS hostname
  await Promise.all(found.slice(0, 60).map(async (d) => {
    if (!d.name) {
      const hn = await resolveName(d.ip);
      if (hn) d.name = hn;
    }
    if (d.openPorts?.includes(80) && (!d.vendor || /ONVIF|Compatible|Connected|Web-Managed/i.test(d.vendor))) {
      const hb = await probeHttpBrand(d.ip, 80);
      if (hb.brand) {
        d.vendor = hb.brand;
        const prof = getProfile(hb.brand);
        if (d.hasRtsp && (!d.rtspUrl || d.rtspUrl.endsWith('/stream1'))) d.rtspUrl = `rtsp://${d.ip}:554${prof.rtsp}`;
        if (!d.snapshotUrl && prof.snap) d.snapshotUrl = `http://${d.ip}${prof.snap}`;
      }
      if (!d.name && hb.title) d.name = hb.title;
    }
  }));

  return { ok: true, mode, bindIp: useIp, target: useTarget, scannedHosts: hosts.length, found, brandCount: BRANDS.length };
}

function rtspTest(rtspUrl, timeoutMs = 2500) {
  return new Promise((resolve) => {
    let parsed;
    try { parsed = new URL(rtspUrl); } catch { return resolve({ ok: false, detail: 'Invalid RTSP URL' }); }
    const host = parsed.hostname;
    const port = Number(parsed.port) || 554;
    const t0 = Date.now();
    const sock = net.createConnection({ host, port });
    let buf = ''; let done = false;
    const fin = (out) => { if (done) return; done = true; try { sock.destroy(); } catch {} resolve({ ...out, latencyMs: Date.now() - t0 }); };
    sock.setTimeout(timeoutMs, () => fin({ ok: false, detail: 'RTSP timeout' }));
    sock.once('error', (e) => fin({ ok: false, detail: e.message }));
    sock.once('connect', () => sock.write(`OPTIONS ${rtspUrl} RTSP/1.0\r\nCSeq: 1\r\nUser-Agent: AP-LAN-Scanner/2.0\r\n\r\n`));
    sock.on('data', (c) => {
      buf += c.toString('utf8');
      if (buf.includes('\r\n\r\n') || buf.length > 512) {
        const line = (buf.split(/\r?\n/)[0] || '').trim();
        fin({ ok: /^RTSP\/1\.\d\s+(200|401|404)/i.test(line), statusLine: line });
      }
    });
  });
}

module.exports = { getAdapters, runFullScan, tcpCheck, rtspTest, BRANDS, getProfile };

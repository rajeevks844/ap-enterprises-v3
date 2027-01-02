/* A.P. Enterprises — Multi-Series Offline IP & CCTV Discovery Engine v3.0
 * Features:
 *  • True Multi-Series Layer-2 Discovery (binds ALL active adapters + 0.0.0.0 multicast!)
 *    Discovers 192.168.0.x, 192.168.1.x, 10.0.0.x, 172.16.x.x simultaneously — NO manual IP change!
 *  • Protocols: Hikvision SADP (37020), CP Plus / Dahua DHIP (37810), ONVIF WS-Discovery (3702),
 *               SSDP/UPnP (1900), 25-Port TCP Sweep, OS ARP Table, MAC OUI Lookup, Reverse DNS
 *  • Real Two-Way ONVIF SOAP Tester (WS-Security PasswordDigest + Basic fallback):
 *    GetDeviceInformation, GetProfiles, GetStreamUri, GetSnapshotUri + live JPEG snapshot fetch!
 *  • Real Two-Way RTSP Handshake (OPTIONS + DESCRIBE) with SSRF/size/timeout protection.
 */
const net = require('node:net');
const tls = require('node:tls');
const os = require('node:os');
const dgram = require('node:dgram');
const http = require('node:http');
const https = require('node:https');
const dns = require('node:dns').promises;
const { execFile } = require('node:child_process');
const crypto = require('node:crypto');
const { BRANDS, OUI_DB, SCAN_PORTS, matchBrandName, getProfile } = require('./brands-db');

const MAX_SNAP_BYTES = 2 * 1024 * 1024; // 2 MB cap prevents memory overload
const MAX_HTTP_BODY = 64 * 1024; // 64 KB cap for SOAP/HTTP metadata

const normMac = (m) => {
  const h = String(m || '').toUpperCase().replace(/[^0-9A-F]/g, '');
  return h.length === 12 ? h.match(/.{2}/g).join(':') : '';
};

function isBlockedHost(hostRaw) {
  const h = String(hostRaw || '').trim().toLowerCase();
  if (!h) return true;
  if (h === 'metadata.google.internal' || h === 'metadata' || h.startsWith('169.254.')) return true;
  if (!/^[a-z0-9.:\-[\]]+$/i.test(h)) return true;
  return false;
}

function maskUrlCreds(urlStr) {
  try {
    const u = new URL(urlStr);
    if (u.username || u.password) {
      u.username = u.username ? u.username : '';
      u.password = u.password ? '••••••' : '';
    }
    return u.toString();
  } catch {
    return String(urlStr || '').replace(/\/\/([^:@/]+):([^@/]+)@/, '//$1:••••••@');
  }
}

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
      if (a.family !== 'IPv4' || a.internal) continue;
      const isApipa = a.address.startsWith('169.254.');
      const p = a.address.split('.');
      const pref = `${p[0]}.${p[1]}.${p[2]}`;
      const virtual = skip.test(iface);
      const priority = (!virtual && a.address.startsWith('192.168.')) ? 1
        : (!virtual && a.address.startsWith('10.')) ? 2
        : (!virtual && /^172\.(1[6-9]|2\d|3[01])\./.test(a.address)) ? 3
        : (!virtual && isApipa) ? 5
        : 9;
      out.push({ iface, ip: a.address, mac: normMac(a.mac), netmask: a.netmask, rangeFull: `${pref}.1-254`, cidr24: `${pref}.0/24`, virtual, apipa: isApipa, priority });
    }
  }
  return out.sort((a, b) => a.priority - b.priority);
}

// Broadcasts on ALL active interfaces simultaneously so cameras on OTHER IP series (192.168.0.x, 192.168.1.x, 10.x, 172.16.x) respond without changing PC IP!
function sendMultiInterface(sock, buffers, port, destinations, bindIps) {
  const list = Array.isArray(buffers) ? buffers : [buffers];
  const addrs = Array.isArray(bindIps) && bindIps.length ? bindIps : [''];
  for (const dest of destinations) {
    if (dest.startsWith('239.')) {
      for (const ip of addrs) {
        if (!ip) continue;
        try { sock.addMembership(dest, ip); } catch {}
        try { sock.setMulticastInterface(ip); } catch {}
        for (const b of list) { try { sock.send(b, 0, b.length, port, dest); } catch {} }
      }
      // Also send once with default route
      for (const b of list) { try { sock.send(b, 0, b.length, port, dest); } catch {} }
    } else {
      for (const b of list) { try { sock.send(b, 0, b.length, port, dest); } catch {} }
    }
  }
}

function getAllBindIps(preferredIp) {
  const ads = getAdapters().filter((a) => !a.virtual).map((a) => a.ip);
  if (preferredIp && !ads.includes(preferredIp)) ads.unshift(preferredIp);
  return [...new Set(ads)];
}

function discoverSadp(bindIps, ms = 2800) {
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
    let triedFallback = false;
    const sendProbes = (s) => {
      try {
        s.setBroadcast(true);
        s.setMulticastTTL(4);
        const buf = Buffer.from(xmlProbe, 'utf8');
        const dests = ['239.255.255.250', '255.255.255.255'];
        sendMultiInterface(s, buf, 37020, dests, bindIps);
        setTimeout(() => sendMultiInterface(s, buf, 37020, dests, bindIps), 650);
        setTimeout(() => sendMultiInterface(s, buf, 37020, dests, bindIps), 1300);
      } catch {}
    };
    sock.on('error', () => {
      if (!triedFallback) {
        triedFallback = true;
        try { sock.close(); } catch {}
        const fb = dgram.createSocket({ type: 'udp4', reuseAddr: true });
        fb.on('message', (b, ri) => sock.emit('message', b, ri));
        fb.on('error', () => { try { fb.close(); } catch {} resolve([...found.values()]); });
        try { fb.bind(0, '0.0.0.0', () => sendProbes(fb)); } catch { return resolve([...found.values()]); }
        setTimeout(() => { try { fb.close(); } catch {} resolve([...found.values()]); }, ms);
        return;
      }
      try { sock.close(); } catch {}
      resolve([...found.values()]);
    });
    try { sock.bind(37020, '0.0.0.0', () => sendProbes(sock)); } catch { return resolve([]); }
    setTimeout(() => { try { sock.close(); } catch {} resolve([...found.values()]); }, ms);
  });
}

function discoverCpPlus(bindIps, ms = 2800) {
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
    let triedFallback = false;
    const sendProbes = (s) => {
      try {
        s.setBroadcast(true);
        s.setMulticastTTL(4);
        const dests = ['239.255.255.250', '255.255.255.255'];
        sendMultiInterface(s, pkt, 37810, dests, bindIps);
        setTimeout(() => sendMultiInterface(s, pkt, 37810, dests, bindIps), 650);
      } catch {}
    };
    sock.on('error', () => {
      if (!triedFallback) {
        triedFallback = true;
        try { sock.close(); } catch {}
        const fb = dgram.createSocket({ type: 'udp4', reuseAddr: true });
        fb.on('message', (b, ri) => sock.emit('message', b, ri));
        fb.on('error', () => { try { fb.close(); } catch {} resolve([...found.values()]); });
        try { fb.bind(0, '0.0.0.0', () => sendProbes(fb)); } catch { return resolve([...found.values()]); }
        setTimeout(() => { try { fb.close(); } catch {} resolve([...found.values()]); }, ms);
        return;
      }
      try { sock.close(); } catch {}
      resolve([...found.values()]);
    });
    try { sock.bind(37810, '0.0.0.0', () => sendProbes(sock)); } catch { return resolve([]); }
    setTimeout(() => { try { sock.close(); } catch {} resolve([...found.values()]); }, ms);
  });
}

function discoverOnvif(bindIps, ms = 2800) {
  return new Promise((resolve) => {
    const found = new Map();
    const sock = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    const nvtXml = `<?xml version="1.0" encoding="UTF-8"?><e:Envelope xmlns:e="http://www.w3.org/2003/05/soap-envelope" xmlns:w="http://schemas.xmlsoap.org/ws/2004/08/addressing" xmlns:d="http://schemas.xmlsoap.org/ws/2005/04/discovery" xmlns:dn="http://www.onvif.org/ver10/network/wsdl"><e:Header><w:MessageID>uuid:${crypto.randomUUID()}</w:MessageID><w:To e:mustUnderstand="true">urn:schemas-xmlsoap-org:ws:2005:04:discovery</w:To><w:Action a:mustUnderstand="true">http://schemas.xmlsoap.org/ws/2005/04/discovery/Probe</w:Action></e:Header><e:Body><d:Probe><d:Types>dn:NetworkVideoTransmitter</d:Types></d:Probe></e:Body></e:Envelope>`;
    // Empty probe also catches generic ONVIF NVRs/DVRs/cameras across different vendors
    const anyXml = `<?xml version="1.0" encoding="UTF-8"?><e:Envelope xmlns:e="http://www.w3.org/2003/05/soap-envelope" xmlns:w="http://schemas.xmlsoap.org/ws/2004/08/addressing" xmlns:d="http://schemas.xmlsoap.org/ws/2005/04/discovery"><e:Header><w:MessageID>uuid:${crypto.randomUUID()}</w:MessageID><w:To e:mustUnderstand="true">urn:schemas-xmlsoap-org:ws:2005:04/discovery</w:To><w:Action a:mustUnderstand="true">http://schemas.xmlsoap.org/ws/2005/04/discovery/Probe</w:Action></e:Header><e:Body><d:Probe/></e:Body></e:Envelope>`;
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
        ip: ri.address, xaddr, name, model, vendor, deviceType: /nvr|dvr/i.test(`${name} ${model}`) ? 'nvr' : 'camera',
        protocol: 'ONVIF', openPorts: [...new Set([80, 554, onvifPort])],
        hasRtsp: true, hasOnvif: true,
        webUrl: `http://${ri.address}`, rtspUrl: `rtsp://${ri.address}:554${prof.rtsp}`
      });
    });
    sock.on('error', () => { try { sock.close(); } catch {} resolve([...found.values()]); });
    try {
      sock.bind(0, '0.0.0.0', () => {
        try {
          sock.setBroadcast(true);
          sock.setMulticastTTL(4);
          const bufs = [Buffer.from(nvtXml, 'utf8'), Buffer.from(anyXml, 'utf8')];
          sendMultiInterface(sock, bufs, 3702, ['239.255.255.250', '255.255.255.255'], bindIps);
          setTimeout(() => sendMultiInterface(sock, bufs, 3702, ['239.255.255.250', '255.255.255.255'], bindIps), 700);
        } catch {}
      });
    } catch { return resolve([]); }
    setTimeout(() => { try { sock.close(); } catch {} resolve([...found.values()]); }, ms);
  });
}

function discoverSsdp(bindIps, ms = 2200) {
  return new Promise((resolve) => {
    const found = new Map();
    const sock = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    const msg = Buffer.from('M-SEARCH * HTTP/1.1\r\nHOST: 239.255.255.250:1900\r\nMAN: "ssdp:discover"\r\nMX: 2\r\nST: ssdp:all\r\n\r\n', 'utf8');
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
      sock.bind(0, '0.0.0.0', () => {
        try {
          sock.setBroadcast(true);
          sock.setMulticastTTL(4);
          sendMultiInterface(sock, msg, 1900, ['239.255.255.250'], bindIps);
        } catch {}
      });
    } catch { return resolve([]); }
    setTimeout(() => { try { sock.close(); } catch {} resolve([...found.values()]); }, ms);
  });
}

function tcpCheck(host, port, timeoutMs = 200) {
  return new Promise((resolve) => {
    if (isBlockedHost(host)) return resolve({ port, open: false, latencyMs: 0 });
    const t0 = Date.now();
    const s = new net.Socket();
    let done = false;
    const fin = (open) => { if (done) return; done = true; try { s.destroy(); } catch {} resolve({ port, open, latencyMs: Date.now() - t0 }); };
    s.setTimeout(timeoutMs); s.once('connect', () => fin(true)); s.once('timeout', () => fin(false)); s.once('error', () => fin(false));
    try { s.connect(Number(port), host); } catch { fin(false); }
  });
}

function probeHttpBrand(ip, port = 80) {
  return new Promise((resolve) => {
    if (isBlockedHost(ip)) return resolve({ brand: '', title: '', server: '' });
    const req = http.request({ host: ip, port, path: '/', method: 'GET', timeout: 650 }, (res) => {
      const hdrStr = `${res.headers.server || ''} ${res.headers['www-authenticate'] || ''}`;
      let body = '';
      res.on('data', (c) => { if (body.length < 2048) body += c.toString('utf8'); });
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
  const parseLines = (out, map) => {
    for (const line of String(out || '').split(/\r?\n/)) {
      const ip = (line.match(/\b(\d{1,3}(?:\.\d{1,3}){3})\b/) || [])[1];
      const mac = normMac((line.match(/\b([0-9a-f]{2}[:-][0-9a-f]{2}[:-][0-9a-f]{2}[:-][0-9a-f]{2}[:-][0-9a-f]{2}[:-][0-9a-f]{2})\b/i) || [])[1]);
      if (!ip || !mac || mac === 'FF:FF:FF:FF:FF:FF' || mac === '00:00:00:00:00:00' || ip.endsWith('.255') || ip.startsWith('224.') || ip.startsWith('239.')) continue;
      map.set(ip, mac);
    }
  };
  return new Promise((resolve) => {
    const map = new Map();
    const args = process.platform === 'win32' ? ['-a'] : ['-an'];
    execFile('arp', args, { timeout: 3000 }, (_err, out) => {
      parseLines(out, map);
      if (process.platform === 'win32') {
        return resolve([...map.entries()].map(([ip, mac]) => ({ ip, mac })));
      }
      execFile('ip', ['neigh', 'show'], { timeout: 2000 }, (_e2, out2) => {
        parseLines(out2, map);
        resolve([...map.entries()].map(([ip, mac]) => ({ ip, mac })));
      });
    });
  });
}

// Fast UDP wake sweep forces OS to send ARP requests for sleeping iOS/Android phones & laptops
function activeArpWakeSweep(hosts) {
  return new Promise((resolve) => {
    const sock = dgram.createSocket({ type: 'udp4' });
    const dummy = Buffer.from([0]);
    sock.on('error', () => { try { sock.close(); } catch {} resolve(); });
    try {
      sock.bind(0, () => {
        const list = hosts.slice(0, 512);
        for (const ip of list) {
          try { sock.send(dummy, 0, 1, 5353, ip); } catch {}
          try { sock.send(dummy, 0, 1, 137, ip); } catch {}
        }
        setTimeout(() => { try { sock.close(); } catch {} resolve(); }, 450);
      });
    } catch { resolve(); }
  });
}

// Multicast mDNS query catches iPhones, Android phones, Macs, AirPlay, Chromecast & Wi-Fi printers
function discoverMdns(bindIps, ms = 1800) {
  return new Promise((resolve) => {
    const found = new Map();
    const sock = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    // Minimal DNS PTR query for _services._dns-sd._udp.local
    const q = Buffer.from([
      0x00, 0x00, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
      0x09, 0x5f, 0x73, 0x65, 0x72, 0x76, 0x69, 0x63, 0x65, 0x73,
      0x07, 0x5f, 0x64, 0x6e, 0x73, 0x2d, 0x73, 0x64,
      0x04, 0x5f, 0x75, 0x64, 0x70,
      0x05, 0x6c, 0x6f, 0x63, 0x61, 0x6c, 0x00,
      0x00, 0x0c, 0x00, 0x01
    ]);
    sock.on('message', (b, ri) => {
      const ip = ri.address;
      if (!ip || ip.startsWith('127.')) return;
      const txt = b.toString('latin1').replace(/[^\x20-\x7e]/g, ' ');
      const isPhone = /iphone|ipad|apple|android|mobile|airplay|companion-link/i.test(txt);
      const isPrinter = /ipp|printer|epson|hp|canon|brother/i.test(txt);
      const isCam = /onvif|camera|rtsp|hikvision|dahua|tapo|reolink/i.test(txt);
      const dt = isCam ? 'camera' : isPrinter ? 'printer' : isPhone ? 'phone' : 'iot';
      found.set(ip, {
        ip,
        name: isPhone ? 'Phone / Apple / Android Device' : isPrinter ? 'Wi-Fi Printer' : isCam ? 'mDNS Camera' : 'mDNS Wi-Fi Device',
        vendor: /apple|iphone|ipad|airplay/i.test(txt) ? 'Apple' : /google|chromecast|android/i.test(txt) ? 'Google / Android' : 'mDNS Device',
        deviceType: dt,
        protocol: 'mDNS',
        openPorts: []
      });
    });
    sock.on('error', () => { try { sock.close(); } catch {} resolve([...found.values()]); });
    try {
      sock.bind(0, '0.0.0.0', () => {
        try {
          sock.setMulticastTTL(255);
          for (const ip of (bindIps || [])) {
            try { sock.addMembership('224.0.0.251', ip); } catch {}
            try { sock.setMulticastInterface(ip); } catch {}
            try { sock.send(q, 0, q.length, 5353, '224.0.0.251'); } catch {}
          }
          try { sock.send(q, 0, q.length, 5353, '224.0.0.251'); } catch {}
        } catch {}
      });
    } catch { return resolve([]); }
    setTimeout(() => { try { sock.close(); } catch {} resolve([...found.values()]); }, ms);
  });
}

async function resolveName(ip) {
  try {
    const r = await Promise.race([dns.reverse(ip), new Promise((_, j) => setTimeout(() => j(new Error('t')), 380))]);
    return (Array.isArray(r) && r[0]) ? r[0].replace(/\.local\.?$/i, '') : '';
  } catch { return ''; }
}

const CLASS_SERIES_PRESETS = {
  A: '10.0.0.1-254, 10.0.1.1-254, 10.1.1.1-254',
  B: '172.16.0.1-254, 172.16.1.1-254, 172.20.0.1-254',
  C: '192.168.0.1-254, 192.168.1.1-254, 192.168.2.1-254, 192.168.10.1-254, 192.168.100.1-254, 192.168.254.1-254',
  ALL: '192.168.0.1-254, 192.168.1.1-254, 192.168.2.1-254, 192.168.10.1-254, 192.168.100.1-254, 192.168.254.1-254, 10.0.0.1-254, 10.0.1.1-254, 172.16.0.1-254'
};

function expandMultiTargets(target) {
  const raw = String(target || '').trim();
  const key = raw.toUpperCase();
  const resolved = (key === 'D' || key === 'MULTICAST') ? '' : (CLASS_SERIES_PRESETS[key] || raw);
  const parts = resolved ? resolved.split(/[,\s]+/).filter(Boolean).slice(0, 16) : [];
  const hosts = new Set();
  for (const part of parts) {
    const m = part.match(/^(\d{1,3}\.\d{1,3}\.\d{1,3}\.)(\d{1,3})-(\d{1,3})$/);
    if (m) {
      for (let i = Math.max(1, Number(m[2])); i <= Math.min(254, Number(m[3])); i++) hosts.add(`${m[1]}${i}`);
      continue;
    }
    const c = part.match(/^(\d{1,3}\.\d{1,3}\.\d{1,3})\.0\/24$/);
    if (c) {
      for (let i = 1; i <= 254; i++) hosts.add(`${c[1]}.${i}`);
    }
  }
  if (!hosts.size && key !== 'D' && key !== 'MULTICAST') {
    const ad = getAdapters()[0];
    if (ad) {
      const m = ad.rangeFull.match(/^(\d{1,3}\.\d{1,3}\.\d{1,3}\.)/);
      if (m) for (let i = 1; i <= 254; i++) hosts.add(`${m[1]}${i}`);
    }
  }
  // Cap total hosts at 4096 to allow full Class A–C multi-series camera sweeps safely
  return [...hosts].filter((h) => !isBlockedHost(h)).slice(0, 4096);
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

async function runFullScan({ mode = 'all', target = '', bindIp = '', allSeries = true, onProgress = null } = {}) {
  const t0 = Date.now();
  const bindIps = allSeries ? getAllBindIps(bindIp) : (bindIp ? [bindIp] : getAllBindIps(''));
  const byIp = new Map();
  const isMulticastOnly = /^(D|MULTICAST)$/i.test(String(target || '').trim());
  const hosts = isMulticastOnly ? [] : expandMultiTargets(target);
  const ranges = isMulticastOnly
    ? ['Class D Multicast (239.255.255.250 / 255.255.255.255)']
    : [...new Set(hosts.map((h) => h.split('.').slice(0, 3).join('.') + '.1-254'))];
  const emit = (pct, stage, scanned = 0) => {
    if (typeof onProgress !== 'function') return;
    const elapsedMs = Date.now() - t0;
    const etaMs = pct > 5 && pct < 100 ? Math.max(0, Math.round((elapsedMs / pct) * (100 - pct))) : 0;
    try { onProgress({ pct: Math.min(100, Math.round(pct)), stage, scanned, total: hosts.length, elapsedMs, etaMs, ranges }); } catch {}
  };

  emit(5, `Broadcasting Class D L2 discovery (SADP/CP+/ONVIF/SSDP) across all interfaces (no IP change needed)…`, 0);
  const wakePromise = (!isMulticastOnly && (mode === 'all' || mode === 'wifi')) ? activeArpWakeSweep(hosts) : Promise.resolve();
  const tasks = [];
  if (mode === 'all' || mode === 'cameras') {
    tasks.push(discoverSadp(bindIps, 2800), discoverCpPlus(bindIps, 2800), discoverOnvif(bindIps, 2800), discoverSsdp(bindIps, 2200));
  }
  if (mode === 'all' || mode === 'wifi') {
    tasks.push(discoverMdns(bindIps, 2000));
  }
  if (tasks.length) {
    const resLists = await Promise.all(tasks);
    resLists.flat().forEach((d) => mergeDevice(byIp, d));
  }
  await wakePromise;
  emit(isMulticastOnly ? 90 : 25, `Multicast complete (${byIp.size} found). ${hosts.length ? `Sweeping ${hosts.length} IPs across ${ranges.length} range(s)…` : 'Finalizing results…'}`, 0);

  // TCP sweep on selected subnet(s)
  const ports = mode === 'cameras'
    ? [80, 81, 88, 322, 443, 554, 2020, 3000, 5000, 7447, 8000, 8554, 8800, 8899, 9000, 9008, 10554, 34567, 37777]
    : SCAN_PORTS;

  for (let i = 0; i < hosts.length; i += 48) {
    const batch = hosts.slice(i, i + 48);
    const out = await Promise.all(batch.map(async (ip) => {
      const checks = await Promise.all(ports.map((pt) => tcpCheck(ip, pt, 190)));
      const open = checks.filter((c) => c.open);
      if (!open.length) return null;
      const openPorts = open.map((c) => c.port);
      const dt = openPorts.includes(8000) ? (openPorts.includes(554) ? 'camera' : 'nvr')
        : openPorts.includes(37777) ? 'nvr' : openPorts.includes(34567) ? 'dvr'
        : openPorts.some((pt) => [554, 8899, 2020, 7447, 8554, 9008, 10554].includes(pt)) ? 'camera'
        : openPorts.includes(9100) ? 'printer' : openPorts.includes(445) ? 'pc'
        : openPorts.includes(22) ? 'router' : 'other';
      const httpPort = openPorts.includes(443) && !openPorts.includes(80) ? 443
        : openPorts.includes(80) ? 80 : openPorts.includes(8080) ? 8080 : openPorts[0];
      return {
        ip, openPorts, latencyMs: Math.min(...open.map((c) => c.latencyMs)),
        vendor: openPorts.includes(37777) ? 'CP Plus / Dahua'
          : openPorts.includes(8000) ? 'Hikvision'
          : openPorts.includes(34567) ? 'Xiongmai (XM)'
          : openPorts.includes(2020) ? 'TP-Link Tapo / VIGI'
          : openPorts.includes(7447) ? 'Ubiquiti UniFi'
          : openPorts.includes(9008) ? 'TVT Digital'
          : openPorts.includes(554) ? 'ONVIF / RTSP Camera' : '',
        deviceType: dt, protocol: 'TCP',
        webUrl: httpPort === 443 ? `https://${ip}` : `http://${ip}${httpPort === 80 ? '' : ':' + httpPort}`,
        rtspUrl: openPorts.includes(554) ? `rtsp://${ip}:554/stream1` : ''
      };
    }));
    out.filter(Boolean).forEach((d) => mergeDevice(byIp, d));
    const scanned = Math.min(hosts.length, i + batch.length);
    emit(25 + (scanned / Math.max(1, hosts.length)) * 55, `Scanned ${scanned}/${hosts.length} hosts (${byIp.size} found)…`, scanned);
  }

  emit(84, 'Reading ARP / neighbor table for phones & Wi-Fi devices…', hosts.length);
  const arpRows = await readArp();
  for (const row of arpRows) {
    const oui = lookupOui(row.mac);
    mergeDevice(byIp, { ip: row.ip, mac: oui.mac, vendor: oui.vendor || 'Connected Wi-Fi Device', deviceType: oui.deviceType || 'other', protocol: 'ARP', openPorts: [] });
  }

  const found = [...byIp.values()].sort((a, b) =>
    a.ip.split('.').map(Number).reduce((x, y, i) => x + y * (256 ** (3 - i)), 0) -
    b.ip.split('.').map(Number).reduce((x, y, i) => x + y * (256 ** (3 - i)), 0)
  );

  emit(92, `Identifying camera brands & hostnames (${found.length} devices)…`, hosts.length);
  await Promise.all(found.slice(0, 60).map(async (d) => {
    if (!d.name) {
      const hn = await resolveName(d.ip);
      if (hn) d.name = hn;
    }
    const probePorts = [80, 81, 8080].filter((p) => d.openPorts?.includes(p));
    if (probePorts.length && (!d.vendor || /ONVIF|Compatible|Connected|Web-Managed|UPnP/i.test(d.vendor))) {
      for (const pp of probePorts) {
        const hb = await probeHttpBrand(d.ip, pp);
        if (hb.brand) {
          d.vendor = hb.brand;
          const prof = getProfile(hb.brand);
          if (d.hasRtsp && (!d.rtspUrl || d.rtspUrl.endsWith('/stream1'))) d.rtspUrl = `rtsp://${d.ip}:554${prof.rtsp}`;
          if (!d.snapshotUrl && prof.snap) d.snapshotUrl = `http://${d.ip}${prof.snap}`;
          if (!d.name && hb.title) d.name = hb.title;
          break;
        }
        if (!d.name && hb.title) d.name = hb.title;
      }
    }
  }));

  emit(100, `Done — found ${found.length} device(s) in ${((Date.now() - t0) / 1000).toFixed(1)}s`, hosts.length);
  return { ok: true, mode, adaptersScanned: bindIps, rangesScanned: ranges, target, scannedHosts: hosts.length, elapsedMs: Date.now() - t0, found, brandCount: BRANDS.length };
}

// ── Two-Way RTSP Handshake (OPTIONS + DESCRIBE) ──
function rtspTest(rtspUrl, timeoutMs = 2800) {
  return new Promise((resolve) => {
    let parsed;
    try { parsed = new URL(rtspUrl); } catch { return resolve({ ok: false, detail: 'Invalid RTSP/RTSPS URL' }); }
    const isTls = /^rtsps:/i.test(parsed.protocol);
    const host = parsed.hostname;
    const port = Number(parsed.port) || (isTls ? 322 : 554);
    if (isBlockedHost(host)) return resolve({ ok: false, detail: 'Blocked target host' });
    const t0 = Date.now();
    const sock = isTls
      ? tls.connect({ host, port, rejectUnauthorized: false, servername: host })
      : net.createConnection({ host, port });
    const connectEv = isTls ? 'secureConnect' : 'connect';
    let buf = ''; let done = false; let stage = 1;
    const fin = (out) => { if (done) return; done = true; try { sock.destroy(); } catch {} resolve({ ...out, protocol: isTls ? 'RTSPS' : 'RTSP', maskedUrl: maskUrlCreds(rtspUrl), latencyMs: Date.now() - t0 }); };
    sock.setTimeout(timeoutMs, () => fin({ ok: false, detail: `${isTls ? 'RTSPS' : 'RTSP'} handshake timeout` }));
    sock.once('error', (e) => fin({ ok: false, detail: e.message }));
    const cleanUrl = `${isTls ? 'rtsps' : 'rtsp'}://${host}:${port}${parsed.pathname}${parsed.search}`;
    sock.once(connectEv, () => sock.write(`OPTIONS ${cleanUrl} RTSP/1.0\r\nCSeq: 1\r\nUser-Agent: AP-Enterprises-IP-Tool/3.5\r\n\r\n`));
    sock.on('data', (c) => {
      buf += c.toString('utf8');
      if (stage === 1 && buf.includes('\r\n\r\n')) {
        const line1 = (buf.split(/\r?\n/)[0] || '').trim();
        const server = ((buf.match(/^Server:\s*(.+)$/im) || [])[1] || '').trim();
        stage = 2;
        const authHdr = parsed.username ? `Authorization: Basic ${Buffer.from(`${decodeURIComponent(parsed.username)}:${decodeURIComponent(parsed.password)}`).toString('base64')}\r\n` : '';
        const prev = buf; buf = '';
        sock.write(`DESCRIBE ${cleanUrl} RTSP/1.0\r\nCSeq: 2\r\nAccept: application/sdp\r\n${authHdr}User-Agent: AP-Enterprises-IP-Tool/3.0\r\n\r\n`);
        setTimeout(() => {
          if (!done) fin({ ok: /^RTSP\/1\.\d\s+(200|401|404)/i.test(line1), optionsStatus: line1, server, twoWay: true, detail: prev.split(/\r?\n/)[0] });
        }, 900);
      } else if (stage === 2 && (buf.includes('\r\n\r\n') || buf.length > 2048)) {
        const line2 = (buf.split(/\r?\n/)[0] || '').trim();
        const codec = ((buf.match(/a=rtpmap:\d+\s+([A-Z0-9-]+)\/\d+/i) || [])[1] || '').trim();
        fin({
          ok: /^RTSP\/1\.\d\s+(200|401)/i.test(line2),
          twoWay: true,
          describeStatus: line2,
          authRequired: /\s401\s/.test(line2),
          codec: codec || (buf.includes('H265') ? 'H265' : buf.includes('H264') ? 'H264' : '')
        });
      }
    });
  });
}

// ── Real ONVIF SOAP Two-Way Handshake (WS-Security UsernameToken PasswordDigest) ──
function buildWsseHeader(user, pass) {
  if (!user) return '';
  const nonceBuf = crypto.randomBytes(16);
  const created = new Date().toISOString();
  const digest = crypto.createHash('sha1')
    .update(Buffer.concat([nonceBuf, Buffer.from(created, 'utf8'), Buffer.from(String(pass || ''), 'utf8')]))
    .digest('base64');
  return `<wsse:Security xmlns:wsse="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-wssecurity-secext-1.0.xsd" xmlns:wsu="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-wssecurity-utility-1.0.xsd">
    <wsse:UsernameToken>
      <wsse:Username>${String(user).replace(/[<>&]/g, '')}</wsse:Username>
      <wsse:Password Type="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-username-token-profile-1.0#PasswordDigest">${digest}</wsse:Password>
      <wsse:Nonce EncodingType="http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-soap-message-security-1.0#Base64Binary">${nonceBuf.toString('base64')}</wsse:Nonce>
      <wsu:Created>${created}</wsu:Created>
    </wsse:UsernameToken>
  </wsse:Security>`;
}

function soapPost(urlStr, xmlBody, user = '', pass = '', timeoutMs = 3000) {
  return new Promise((resolve) => {
    let u;
    try { u = new URL(urlStr); } catch { return resolve({ ok: false, error: 'Invalid URL' }); }
    if (!['http:', 'https:'].includes(u.protocol) || isBlockedHost(u.hostname)) {
      return resolve({ ok: false, error: 'Blocked target' });
    }
    const lib = u.protocol === 'https:' ? https : http;
    const headers = { 'Content-Type': 'application/soap+xml; charset=utf-8', 'Content-Length': Buffer.byteLength(xmlBody) };
    if (user) headers.Authorization = `Basic ${Buffer.from(`${user}:${pass || ''}`).toString('base64')}`;
    const req = lib.request({
      hostname: u.hostname, port: u.port || (u.protocol === 'https:' ? 443 : 80),
      path: u.pathname + u.search, method: 'POST', headers, timeout: timeoutMs, rejectUnauthorized: false
    }, (res) => {
      let data = '';
      res.on('data', (c) => { if (data.length < MAX_HTTP_BODY) data += c.toString('utf8'); });
      res.on('end', () => resolve({ ok: res.statusCode >= 200 && res.statusCode < 300, status: res.statusCode, body: data }));
    });
    req.on('timeout', () => { req.destroy(); resolve({ ok: false, error: 'SOAP timeout' }); });
    req.on('error', (e) => resolve({ ok: false, error: e.message }));
    req.write(xmlBody);
    req.end();
  });
}

function fetchSnapshotDataUrl(snapUrl, user = '', pass = '', timeoutMs = 3500) {
  return new Promise((resolve) => {
    let u;
    try { u = new URL(snapUrl); } catch { return resolve({ ok: false, error: 'Invalid snapshot URL' }); }
    if (!['http:', 'https:'].includes(u.protocol) || isBlockedHost(u.hostname)) {
      return resolve({ ok: false, error: 'Blocked snapshot target' });
    }
    const lib = u.protocol === 'https:' ? https : http;
    const headers = {};
    if (user) headers.Authorization = `Basic ${Buffer.from(`${user}:${pass || ''}`).toString('base64')}`;
    const req = lib.request({
      hostname: u.hostname, port: u.port || (u.protocol === 'https:' ? 443 : 80),
      path: u.pathname + u.search, method: 'GET', headers, timeout: timeoutMs, rejectUnauthorized: false
    }, (res) => {
      if (res.statusCode !== 200) { res.resume(); return resolve({ ok: false, status: res.statusCode, error: `HTTP ${res.statusCode}` }); }
      const chunks = []; let total = 0;
      res.on('data', (c) => {
        total += c.length;
        if (total <= MAX_SNAP_BYTES) chunks.push(c);
        else req.destroy();
      });
      res.on('end', () => {
        if (!chunks.length) return resolve({ ok: false, error: 'Empty snapshot' });
        const ct = String(res.headers['content-type'] || 'image/jpeg').split(';')[0];
        resolve({ ok: true, contentType: ct, bytes: total, dataUrl: `data:${ct};base64,${Buffer.concat(chunks).toString('base64')}` });
      });
    });
    req.on('timeout', () => { req.destroy(); resolve({ ok: false, error: 'Snapshot timeout' }); });
    req.on('error', (e) => resolve({ ok: false, error: e.message }));
    req.end();
  });
}

async function onvifTest({ ip, port = 8899, username = 'admin', password = '', useHttps = false, brand = '', rtspPort = 554 } = {}) {
  const host = String(ip || '').trim();
  if (isBlockedHost(host)) return { ok: false, error: 'Invalid or blocked camera IP.' };
  const scheme = useHttps || Number(port) === 443 ? 'https' : 'http';
  const devUrl = `${scheme}://${host}:${Number(port) || 80}/onvif/device_service`;
  const mediaUrl = `${scheme}://${host}:${Number(port) || 80}/onvif/media_service`;
  const wsse = buildWsseHeader(username, password);
  const tag = (xml, name) => ((xml.match(new RegExp(`<[^>]*${name}[^>]*>([^<]+)</`, 'i')) || [])[1] || '').trim();

  const devXml = `<?xml version="1.0" encoding="utf-8"?><s:Envelope xmlns:s="http://www.w3.org/2003/05/soap-envelope"><s:Header>${wsse}</s:Header><s:Body><GetDeviceInformation xmlns="http://www.onvif.org/ver10/device/wsdl"/></s:Body></s:Envelope>`;
  const devRes = await soapPost(devUrl, devXml, username, password);

  const info = {
    manufacturer: tag(devRes.body || '', 'Manufacturer'),
    model: tag(devRes.body || '', 'Model'),
    firmware: tag(devRes.body || '', 'FirmwareVersion'),
    serial: tag(devRes.body || '', 'SerialNumber')
  };

  // GetProfiles -> collect all profile tokens (ODM style)
  const profXml = `<?xml version="1.0" encoding="utf-8"?><s:Envelope xmlns:s="http://www.w3.org/2003/05/soap-envelope"><s:Header>${wsse}</s:Header><s:Body><GetProfiles xmlns="http://www.onvif.org/ver10/media/wsdl"/></s:Body></s:Envelope>`;
  const profRes = await soapPost(mediaUrl, profXml, username, password);
  const profiles = [...(profRes.body || '').matchAll(/<[^>]*Profiles[^>]*token="([^"]+)"/gi)].map((m) => m[1]);
  const token = profiles[0] || 'Profile_1';
  const encoding = tag(profRes.body || '', 'Encoding');
  const width = tag(profRes.body || '', 'Width');
  const height = tag(profRes.body || '', 'Height');

  // GetStreamUri & GetSnapshotUri
  const streamXml = `<?xml version="1.0" encoding="utf-8"?><s:Envelope xmlns:s="http://www.w3.org/2003/05/soap-envelope"><s:Header>${wsse}</s:Header><s:Body><GetStreamUri xmlns="http://www.onvif.org/ver10/media/wsdl"><StreamSetup><Stream xmlns="http://www.onvif.org/ver10/schema">RTP-Unicast</Stream><Transport xmlns="http://www.onvif.org/ver10/schema"><Protocol>RTSP</Protocol></Transport></StreamSetup><ProfileToken>${token}</ProfileToken></GetStreamUri></s:Body></s:Envelope>`;
  const snapXml = `<?xml version="1.0" encoding="utf-8"?><s:Envelope xmlns:s="http://www.w3.org/2003/05/soap-envelope"><s:Header>${wsse}</s:Header><s:Body><GetSnapshotUri xmlns="http://www.onvif.org/ver10/media/wsdl"><ProfileToken>${token}</ProfileToken></GetSnapshotUri></s:Body></s:Envelope>`;

  const [streamRes, snapUriRes] = await Promise.all([
    soapPost(mediaUrl, streamXml, username, password),
    soapPost(mediaUrl, snapXml, username, password)
  ]);

  let rtspUri = tag(streamRes.body || '', 'Uri');
  const rtspReturnedByOnvif = Boolean(rtspUri);
  const snapshotUri = tag(snapUriRes.body || '', 'Uri');

  // Match camera brand from ONVIF response or user-selected brand (all 388+ brands supported!)
  const brandMatch = matchBrandName(`${info.manufacturer} ${info.model} ${brand}`) || brand || 'Generic';
  const prof = getProfile(brandMatch);
  const authPrefix = username ? `${encodeURIComponent(username)}:${encodeURIComponent(password || '')}@` : '';
  const rp = Number(rtspPort) || 554;

  if (!rtspUri) {
    rtspUri = `rtsp://${authPrefix}${host}:${rp}${prof.rtsp}`;
  } else if (username && /^rtsp:\/\//i.test(rtspUri) && !rtspUri.includes('@')) {
    rtspUri = rtspUri.replace(/^rtsp:\/\//i, `rtsp://${authPrefix}`);
  }
  const subRtspUriRaw = `rtsp://${authPrefix}${host}:${rp}${prof.sub || prof.rtsp}`;

  // Fallback snapshot try on Hikvision / CP Plus / brand-specific standard paths if ONVIF GetSnapshotUri omitted
  const trySnaps = [
    snapshotUri,
    prof.snap ? `${scheme}://${host}${prof.snap}` : '',
    `http://${host}/ISAPI/Streaming/channels/101/picture`,
    `http://${host}/cgi-bin/snapshot.cgi?channel=1`
  ].filter(Boolean);
  let snapshot = { ok: false };
  for (const sUrl of trySnaps) {
    snapshot = await fetchSnapshotDataUrl(sUrl, username, password);
    if (snapshot.ok) break;
  }

  return {
    ok: Boolean(devRes.ok || profRes.ok || snapshot.ok),
    onvifHandshakeOk: Boolean(devRes.ok || profRes.ok),
    rtspReturnedByOnvif,
    twoWayStatus: devRes.status || profRes.status || 0,
    brandMatch,
    info,
    profiles: profiles.length ? profiles : [],
    profileToken: token,
    resolution: width && height ? `${width}x${height}` : '',
    encoding,
    rtspUri: maskUrlCreds(rtspUri),
    rtspUriRaw: rtspUri,
    subRtspUriRaw,
    snapshotUri: snapshotUri || (snapshot.ok ? trySnaps[0] : (prof.snap ? `http://${host}${prof.snap}` : '')),
    snapshotDataUrl: snapshot.ok ? snapshot.dataUrl : ''
  };
}

// ── DVR / NVR / IP-Camera Channel-Aware RTSP Builder (CH 1..32, Main/Sub) ──
function buildChannelRtspUrl({ brand = 'CP Plus', ip, rtspPort = 554, username = '', password = '', channel = 1, subtype = 0 } = {}) {
  const host = String(ip || '').trim() || '192.168.1.64';
  const ch = Math.max(1, Math.min(64, Number(channel) || 1));
  const sub = Number(subtype) ? 1 : 0;
  const rp = Number(rtspPort) || 554;
  const b = String(brand || '').toLowerCase();
  const auth = username ? `${encodeURIComponent(username)}:${encodeURIComponent(password || '')}@` : '';

  let pathStr;
  if (/cp plus|dahua|imou|amcrest|lorex|kbvision|empiretech|intelbras/.test(b)) {
    pathStr = `/cam/realmonitor?channel=${ch}&subtype=${sub}`;
  } else if (/hikvision|hilook|prama|ezviz|godrej|hikmicro/.test(b)) {
    pathStr = `/Streaming/Channels/${ch}0${sub ? 2 : 1}`;
  } else if (/xiongmai|xm|secureye|besder/.test(b)) {
    const u = encodeURIComponent(username || 'admin');
    const p = encodeURIComponent(password || '');
    pathStr = `/user=${u}_password=${p}_channel=${ch}_stream=${sub}.sdp`;
  } else if (/uniview|uniarch/.test(b)) {
    pathStr = sub ? `/media/video${ch * 2}` : `/media/video${ch * 2 - 1}`;
  } else if (/reolink/.test(b)) {
    pathStr = `/h264Preview_${String(ch).padStart(2, '0')}_${sub ? 'sub' : 'main'}`;
  } else if (/tvt/.test(b)) {
    pathStr = `/ch${String(ch).padStart(2, '0')}_${sub ? 'sub' : 'main'}`;
  } else if (/tiandy/.test(b)) {
    pathStr = `/video${ch}/${sub ? 'sub' : 'main'}`;
  } else {
    const prof = getProfile(brand);
    pathStr = sub ? (prof.sub || prof.rtsp) : prof.rtsp;
    if (/channel=\d+/i.test(pathStr)) pathStr = pathStr.replace(/channel=\d+/i, `channel=${ch}`);
    if (/subtype=\d+/i.test(pathStr)) pathStr = pathStr.replace(/subtype=\d+/i, `subtype=${sub}`);
  }
  return `rtsp://${auth}${host}:${rp}${pathStr}`;
}

function httpGetAuth(urlStr, user = '', pass = '', timeoutMs = 2400) {
  return new Promise((resolve) => {
    let u;
    try { u = new URL(urlStr); } catch { return resolve({ ok: false, status: 0, body: '' }); }
    if (!['http:', 'https:'].includes(u.protocol) || isBlockedHost(u.hostname)) {
      return resolve({ ok: false, status: 0, body: '' });
    }
    const lib = u.protocol === 'https:' ? https : http;
    const headers = {};
    if (user) headers.Authorization = `Basic ${Buffer.from(`${user}:${pass || ''}`).toString('base64')}`;
    const req = lib.request({
      hostname: u.hostname,
      port: u.port || (u.protocol === 'https:' ? 443 : 80),
      path: u.pathname + u.search,
      method: 'GET',
      headers,
      timeout: timeoutMs,
      rejectUnauthorized: false
    }, (res) => {
      let data = '';
      res.on('data', (c) => { if (data.length < MAX_HTTP_BODY) data += c.toString('utf8'); });
      res.on('end', () => resolve({ ok: res.statusCode >= 200 && res.statusCode < 300, status: res.statusCode, body: data, server: String(res.headers.server || '') }));
    });
    req.on('timeout', () => { req.destroy(); resolve({ ok: false, status: 0, body: '' }); });
    req.on('error', () => resolve({ ok: false, status: 0, body: '' }));
    req.end();
  });
}

// Auto-detects DVR / NVR / IP Camera, brand (CP Plus, Hikvision, Dahua, XM), model & connected camera channels!
async function detectDeviceAndChannels({ ip, port = 80, rtspPort = 554, username = 'admin', password = '', brand = '' } = {}) {
  const host = String(ip || '').trim();
  if (isBlockedHost(host)) return { ok: false, error: 'Invalid or blocked device IP.' };
  const webPort = Number(port) === 8899 || Number(port) === 0 ? 80 : Number(port);
  const scheme = webPort === 443 ? 'https' : 'http';
  const base = `${scheme}://${host}${webPort === 80 || webPort === 443 ? '' : ':' + webPort}`;

  const [p37777, p8000, p34567, p554, dahuaType, dahuaCh, hikInfo, hikCh] = await Promise.all([
    tcpCheck(host, 37777, 500),
    tcpCheck(host, 8000, 500),
    tcpCheck(host, 34567, 500),
    tcpCheck(host, Number(rtspPort) || 554, 500),
    httpGetAuth(`${base}/cgi-bin/magicBox.cgi?action=getDeviceType`, username, password),
    httpGetAuth(`${base}/cgi-bin/configManager.cgi?action=getConfig&name=ChannelTitle`, username, password),
    httpGetAuth(`${base}/ISAPI/System/deviceInfo`, username, password),
    httpGetAuth(`${base}/ISAPI/System/Video/inputs/channels`, username, password)
  ]);

  let detectedBrand = brand || '';
  let model = '';
  let serial = '';
  let firmware = '';
  let deviceKind = 'IP Camera';
  let channelNames = [];
  let method = 'Port / Heuristic';

  const xmlTag = (xml, name) => ((String(xml || '').match(new RegExp(`<[^>]*${name}[^>]*>([^<]+)</`, 'i')) || [])[1] || '').trim();

  // 1) CP Plus / Dahua CGI
  if (dahuaType.ok || dahuaCh.ok) {
    method = 'CP Plus / Dahua CGI';
    const dtMatch = (dahuaType.body || '').match(/type=(.+)/i);
    if (dtMatch) model = dtMatch[1].trim();
    detectedBrand = /CP|IND|GUARD/i.test(model) ? 'CP Plus' : (detectedBrand || 'CP Plus / Dahua');
    const lines = String(dahuaCh.body || '').split(/\r?\n/);
    const map = new Map();
    for (const l of lines) {
      const m = l.match(/ChannelTitle\[(\d+)\]\.Name=(.+)/i);
      if (m) map.set(Number(m[1]) + 1, m[2].trim());
    }
    if (map.size) channelNames = [...map.entries()].sort((a, b) => a[0] - b[0]).map(([ch, name]) => ({ ch, name }));
  }

  // 2) Hikvision / HiLook / Prama ISAPI
  if (!channelNames.length && (hikInfo.ok || hikCh.ok)) {
    method = 'Hikvision ISAPI';
    model = model || xmlTag(hikInfo.body, 'model');
    serial = serial || xmlTag(hikInfo.body, 'serialNumber');
    firmware = firmware || xmlTag(hikInfo.body, 'firmwareVersion');
    detectedBrand = matchBrandName(model + ' ' + xmlTag(hikInfo.body, 'deviceDescription')) || 'Hikvision';
    const blocks = String(hikCh.body || '').match(/<VideoInputChannel[\s\S]*?<\/VideoInputChannel>/gi) || [];
    channelNames = blocks.map((b, i) => ({
      ch: Number(xmlTag(b, 'id')) || (i + 1),
      name: xmlTag(b, 'name') || `Camera ${i + 1}`
    }));
  }

  // 3) Infer brand & deviceKind from open ports & model
  if (!detectedBrand) {
    if (p37777.open) detectedBrand = 'CP Plus';
    else if (p8000.open) detectedBrand = 'Hikvision';
    else if (p34567.open) detectedBrand = 'Xiongmai (XM)';
    else detectedBrand = 'Generic';
  }
  const combined = `${model} ${detectedBrand}`.toUpperCase();
  if (/DVR|XVR|UVR|IND-|DS-71|DS-72|DH-XVR/.test(combined) || p34567.open) deviceKind = 'DVR';
  else if (/NVR|DS-76|DS-77|DS-96|UNR-|CP-UNR/.test(combined)) deviceKind = 'NVR';
  else if (channelNames.length > 1 || p37777.open || p8000.open) deviceKind = 'DVR / NVR';

  // Ensure at least 4 default channels for DVR/NVR so user can immediately click CH 1..4
  const inferredCount = channelNames.length || (/DVR|NVR/.test(deviceKind) ? 4 : 1);
  const channels = [];
  for (let i = 1; i <= Math.min(32, inferredCount); i++) {
    const nm = (channelNames.find((c) => c.ch === i) || {}).name || `Camera ${i}`;
    const mainRtsp = buildChannelRtspUrl({ brand: detectedBrand, ip: host, rtspPort, username, password, channel: i, subtype: 0 });
    const subRtsp = buildChannelRtspUrl({ brand: detectedBrand, ip: host, rtspPort, username, password, channel: i, subtype: 1 });
    const snapUrl = /hikvision|hilook|prama/i.test(detectedBrand)
      ? `${base}/ISAPI/Streaming/channels/${i}01/picture`
      : `${base}/cgi-bin/snapshot.cgi?channel=${i}`;
    channels.push({ ch: i, name: nm, mainRtsp, subRtsp, maskedMain: maskUrlCreds(mainRtsp), snapUrl });
  }

  return {
    ok: true,
    ip: host,
    rtspOpen: p554.open,
    portsOpen: { '37777': p37777.open, '8000': p8000.open, '34567': p34567.open, '554': p554.open },
    deviceKind,
    brand: detectedBrand,
    model: model || (p37777.open ? 'CP Plus / Dahua Recorder' : p8000.open ? 'Hikvision Recorder' : p34567.open ? 'XM DVR' : ''),
    serial,
    firmware,
    method,
    channelCount: channels.length,
    channels
  };
}

module.exports = {
  getAdapters,
  runFullScan,
  tcpCheck,
  rtspTest,
  onvifTest,
  detectDeviceAndChannels,
  buildChannelRtspUrl,
  fetchSnapshotDataUrl,
  maskUrlCreds,
  BRANDS,
  getProfile
};

/* A.P. Enterprises — Local LAN Camera & Wi-Fi Discovery Engine (SADP + CP Plus/Dahua + ONVIF + ARP/OUI + TCP) */
const net = require('node:net');
const os = require('node:os');
const dgram = require('node:dgram');
const dns = require('node:dns').promises;
const { execFile } = require('node:child_process');
const crypto = require('node:crypto');

const CAMERA_PORTS = [
  { port: 80, label: 'HTTP Web UI' },
  { port: 443, label: 'HTTPS Web UI' },
  { port: 554, label: 'RTSP Stream' },
  { port: 8000, label: 'Hikvision SDK' },
  { port: 8080, label: 'Alt HTTP' },
  { port: 8899, label: 'ONVIF' },
  { port: 37777, label: 'Dahua / CP Plus SDK' },
  { port: 34567, label: 'XM / DVR' },
  { port: 22, label: 'SSH / Linux' },
  { port: 445, label: 'Windows SMB' },
  { port: 9100, label: 'Printer JetDirect' }
];

// Compact MAC OUI Prefix → Vendor & Category hints (common India CCTV + Wi-Fi devices)
const OUI_DB = [
  ['00:12:12', 'Hikvision', 'camera'], ['08:A1:89', 'Hikvision', 'camera'], ['18:68:CB', 'Hikvision', 'camera'],
  ['28:57:BE', 'Hikvision', 'camera'], ['44:19:B6', 'Hikvision', 'camera'], ['4C:BD:8F', 'Hikvision', 'camera'],
  ['54:C4:15', 'Hikvision', 'camera'], ['58:03:FB', 'Hikvision', 'camera'], ['68:6D:BC', 'Hikvision', 'camera'],
  ['80:7C:62', 'Hikvision', 'camera'], ['84:9A:40', 'Hikvision', 'camera'], ['A4:14:37', 'Hikvision', 'camera'],
  ['BC:AD:28', 'Hikvision', 'camera'], ['C0:56:E3', 'Hikvision', 'camera'], ['C4:2F:90', 'Hikvision', 'camera'],
  ['D4:E8:53', 'Hikvision', 'camera'], ['DC:07:F8', 'Hikvision', 'camera'], ['E0:BA:AD', 'Hikvision', 'camera'],
  ['14:A7:8B', 'Dahua / CP Plus', 'camera'], ['38:AF:29', 'Dahua / CP Plus', 'camera'], ['3C:EF:8C', 'Dahua / CP Plus', 'camera'],
  ['40:9F:38', 'Dahua / CP Plus', 'camera'], ['4C:11:BF', 'Dahua / CP Plus', 'camera'], ['64:DB:8B', 'Dahua / CP Plus', 'camera'],
  ['90:02:A9', 'Dahua / CP Plus', 'camera'], ['A0:BD:1D', 'Dahua / CP Plus', 'camera'], ['B0:41:1D', 'Dahua / CP Plus', 'camera'],
  ['E0:50:8B', 'Dahua / CP Plus', 'camera'], ['FC:5F:49', 'Dahua / CP Plus', 'camera'], ['00:1A:3F', 'Dahua / CP Plus', 'camera'],
  ['48:EA:63', 'Uniview (UNV)', 'camera'], ['6C:F1:7E', 'Uniview (UNV)', 'camera'], ['C4:79:05', 'Uniview (UNV)', 'camera'],
  ['18:E8:29', 'Ubiquiti', 'router'], ['24:A4:3C', 'Ubiquiti', 'router'], ['78:8A:20', 'Ubiquiti', 'router'],
  ['00:1B:63', 'Apple', 'phone'], ['28:CF:DA', 'Apple', 'phone'], ['3C:15:C2', 'Apple', 'phone'],
  ['A4:5E:60', 'Apple', 'phone'], ['BC:92:6B', 'Apple', 'phone'], ['F0:18:98', 'Apple', 'phone'],
  ['00:16:6C', 'Samsung', 'phone'], ['28:39:5E', 'Samsung', 'phone'], ['50:01:BB', 'Samsung', 'phone'],
  ['78:47:1D', 'Samsung', 'phone'], ['94:35:0A', 'Samsung', 'phone'], ['D0:22:BE', 'Samsung', 'phone'],
  ['0C:1D:AF', 'Xiaomi / Redmi', 'phone'], ['28:6C:07', 'Xiaomi / Redmi', 'phone'], ['64:09:80', 'Xiaomi / Redmi', 'phone'],
  ['7C:1D:D9', 'Xiaomi / Redmi', 'phone'], ['9C:99:A0', 'Xiaomi / Redmi', 'phone'], ['F4:8B:32', 'Xiaomi / Redmi', 'phone'],
  ['A4:50:46', 'OnePlus', 'phone'], ['94:65:2D', 'OnePlus', 'phone'], ['C0:EE:FB', 'OnePlus', 'phone'],
  ['1C:4B:D6', 'Realme / Oppo', 'phone'], ['2C:5B:E1', 'Realme / Oppo', 'phone'], ['E8:BB:A8', 'Vivo', 'phone'],
  ['14:DD:A9', 'TP-Link', 'router'], ['50:C7:BF', 'TP-Link', 'router'], ['60:E3:27', 'TP-Link', 'router'],
  ['98:DA:C4', 'TP-Link', 'router'], ['B0:BE:76', 'TP-Link', 'router'], ['C0:25:E9', 'TP-Link', 'router'],
  ['1C:7E:E5', 'D-Link', 'router'], ['28:10:7B', 'D-Link', 'router'], ['B8:A3:86', 'D-Link', 'router'],
  ['04:95:E6', 'Tenda', 'router'], ['C8:3A:35', 'Tenda', 'router'], ['CC:2D:21', 'Tenda', 'router'],
  ['00:1E:13', 'Cisco', 'router'], ['00:26:0B', 'Cisco', 'router'], ['64:00:F1', 'Cisco', 'router'],
  ['00:1A:1E', 'Aruba / HPE', 'router'], ['B8:27:EB', 'Raspberry Pi', 'pc'], ['DC:A6:32', 'Raspberry Pi', 'pc'],
  ['24:0A:C4', 'Espressif (IoT)', 'iot'], ['30:AE:A4', 'Espressif (IoT)', 'iot'], ['A4:CF:12', 'Espressif (IoT)', 'iot'],
  ['00:1B:44', 'Dell / Intel', 'pc'], ['3C:97:0E', 'Lenovo / Intel', 'pc'], ['18:03:73', 'Dell', 'pc'],
  ['D4:3D:7E', 'Intel', 'pc'], ['00:1E:67', 'Intel', 'pc'], ['AC:2B:6E', 'Intel', 'pc'],
  ['3C:D9:2B', 'HP', 'printer'], ['00:17:A4', 'HP', 'printer'], ['A0:B3:CC', 'HP', 'pc'],
  ['00:26:AB', 'Epson', 'printer'], ['00:1E:8F', 'Canon', 'printer'], ['00:80:77', 'Brother', 'printer'],
  ['00:E0:4C', 'Realtek', 'pc'], ['74:DA:38', 'Edimax', 'router'], ['E8:48:B8', 'TP-Link', 'router']
];

function normalizeMac(macRaw) {
  const hex = String(macRaw || '').toUpperCase().replace(/[^0-9A-F]/g, '');
  if (hex.length !== 12) return '';
  return hex.match(/.{2}/g).join(':');
}

function lookupOui(macRaw) {
  const mac = normalizeMac(macRaw);
  if (!mac) return { mac: '', vendor: '', deviceType: '', randomized: false };
  const prefix = mac.slice(0, 8);
  const hit = OUI_DB.find(([p]) => p === prefix);
  if (hit) return { mac, vendor: hit[1], deviceType: hit[2], randomized: false };
  // Locally administered MAC (bit 1 of first octet set) = usually modern Phone/Laptop with Private Wi-Fi Address
  const firstOctet = parseInt(mac.slice(0, 2), 16);
  const randomized = Boolean(firstOctet & 0x02);
  return { mac, vendor: randomized ? 'Phone / Laptop (Private MAC)' : '', deviceType: randomized ? 'phone' : '', randomized };
}

function isBlockedTarget(hostRaw) {
  const h = String(hostRaw || '').trim().toLowerCase();
  if (!h) return true;
  if (h === 'metadata.google.internal' || h === 'metadata' || h === '169.254.169.254' || h === '169.254.170.2') return true;
  if (h.startsWith('169.254.')) return true;
  if (h === 'localhost' || h === '127.0.0.1' || h === '::1' || h === '0.0.0.0') return true;
  if (!/^[a-z0-9.-]+$/i.test(h)) return true;
  return false;
}

function expandTargets(inputRaw, maxHosts = 254) {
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
  throw new Error('Enter a valid IP (e.g. 192.168.1.10), range (192.168.1.1-254), or CIDR (192.168.1.0/24).');
}

function tcpCheck(host, port, timeoutMs = 360) {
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

function inferDeviceMeta(openPorts, ouiInfo = null) {
  const set = new Set(openPorts || []);
  let vendor = ouiInfo?.vendor || '';
  let deviceType = ouiInfo?.deviceType || 'other';
  if (set.has(8000)) return { vendor: vendor || 'Hikvision / Compatible', deviceType: set.has(554) ? 'camera' : 'nvr' };
  if (set.has(37777)) return { vendor: vendor || 'Dahua / CP Plus', deviceType: 'nvr' };
  if (set.has(34567)) return { vendor: vendor || 'XM / Generic DVR', deviceType: 'dvr' };
  if (set.has(8899) || set.has(554)) return { vendor: vendor || 'ONVIF / RTSP Camera', deviceType: 'camera' };
  if (set.has(9100)) return { vendor: vendor || 'Network Printer', deviceType: 'printer' };
  if (set.has(445)) return { vendor: vendor || 'Windows PC / Server', deviceType: 'pc' };
  if (set.has(22) && !set.has(554)) return { vendor: vendor || 'Linux / Router / Server', deviceType: 'router' };
  if (set.has(80) || set.has(443) || set.has(8080)) {
    return { vendor: vendor || 'Web-Managed Device', deviceType: deviceType === 'phone' ? 'phone' : 'router' };
  }
  return { vendor: vendor || 'Wi-Fi / LAN Device', deviceType: deviceType || 'other' };
}

function detectLocalSubnets() {
  const ifaces = os.networkInterfaces();
  const out = [];
  const skipName = /^(docker|br-|veth|virbr|tun|tap|wg|wsl|hyper-v|vEthernet|loopback)/i;
  for (const [name, addrs] of Object.entries(ifaces)) {
    for (const addr of addrs || []) {
      if (addr.family !== 'IPv4' || addr.internal) continue;
      if (addr.address.startsWith('169.254.')) continue;
      const parts = addr.address.split('.');
      if (parts.length !== 4) continue;
      const prefix = `${parts[0]}.${parts[1]}.${parts[2]}`;
      const isVirtual = skipName.test(name);
      const priority = (!isVirtual && addr.address.startsWith('192.168.')) ? 1
        : (!isVirtual && addr.address.startsWith('10.')) ? 2
        : (!isVirtual && /^172\.(1[6-9]|2\d|3[01])\./.test(addr.address)) ? 3
        : 9;
      out.push({
        iface: name,
        ip: addr.address,
        mac: normalizeMac(addr.mac),
        netmask: addr.netmask,
        cidr24: `${prefix}.0/24`,
        rangeFull: `${prefix}.1-254`,
        virtual: isVirtual,
        priority
      });
    }
  }
  return out.sort((a, b) => a.priority - b.priority);
}

// ── 1. Hikvision SADP Multicast Discovery (UDP 239.255.255.250:37020) ──
function discoverHikvisionSadp(timeoutMs = 2600, bindIp = '') {
  return new Promise((resolve) => {
    const found = new Map();
    const sock = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    const uuid = crypto.randomUUID().toUpperCase();
    const probe = `<?xml version="1.0" encoding="utf-8"?><Probe><Uuid>${uuid}</Uuid><Types>inquiry</Types></Probe>`;
    const getTag = (xml, tag) => {
      const m = xml.match(new RegExp(`<${tag}[^>]*>([^<]+)</${tag}>`, 'i'));
      return m ? m[1].trim() : '';
    };
    sock.on('message', (buf, rinfo) => {
      const xml = buf.toString('utf8');
      if (!/ProbeMatch/i.test(xml) && !/DeviceDescription|DeviceSN|IPv4Address/i.test(xml)) return;
      const ip = getTag(xml, 'IPv4Address') || rinfo.address;
      const model = getTag(xml, 'DeviceDescription') || getTag(xml, 'DeviceType') || 'Hikvision Device';
      const mac = normalizeMac(getTag(xml, 'MAC'));
      const serial = getTag(xml, 'DeviceSN');
      const httpPort = Number(getTag(xml, 'HttpPort')) || 80;
      const cmdPort = Number(getTag(xml, 'CommandPort')) || 8000;
      const fw = getTag(xml, 'SoftwareVersion');
      const activated = getTag(xml, 'Activated');
      found.set(ip, {
        ip,
        mac,
        name: model,
        model,
        serial,
        firmware: fw,
        vendor: 'Hikvision',
        deviceType: /NVR|DVR|DS-7|DS-8|DS-9/i.test(model) ? 'nvr' : 'camera',
        protocol: 'SADP',
        activated: activated ? activated === 'true' : null,
        openPorts: [...new Set([httpPort, cmdPort, 554])],
        hasRtsp: true,
        hasOnvif: true,
        webUrl: `http://${ip}${httpPort === 80 ? '' : `:${httpPort}`}`,
        rtspUrl: `rtsp://${ip}:554/Streaming/Channels/101`,
        snapshotUrl: `http://${ip}${httpPort === 80 ? '' : `:${httpPort}`}/ISAPI/Streaming/channels/101/picture`
      });
    });
    sock.on('error', () => { try { sock.close(); } catch {} resolve(Array.from(found.values())); });
    try {
      sock.bind(0, bindIp || undefined, () => {
        try {
          sock.setBroadcast(true);
          sock.setMulticastTTL(2);
          if (bindIp) { try { sock.setMulticastInterface(bindIp); } catch {} }
          const buf = Buffer.from(probe, 'utf8');
          sock.send(buf, 0, buf.length, 37020, '239.255.255.250');
          sock.send(buf, 0, buf.length, 37020, '255.255.255.255');
          setTimeout(() => { try { sock.send(buf, 0, buf.length, 37020, '239.255.255.250'); } catch {} }, 600);
        } catch {}
      });
    } catch { return resolve([]); }
    setTimeout(() => { try { sock.close(); } catch {} resolve(Array.from(found.values())); }, timeoutMs);
  });
}

// ── 2. Dahua / CP Plus DHIP Discovery (UDP 239.255.255.250:37810 & Broadcast) ──
function discoverDahuaCpPlus(timeoutMs = 2600, bindIp = '') {
  return new Promise((resolve) => {
    const found = new Map();
    const sock = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    // Standard DHIP Search JSON wrapped in 32-byte Dahua header
    const payload = JSON.stringify({ method: 'DHDiscover.search', params: { mac: '', uni: 1 } });
    const header = Buffer.alloc(32);
    header.writeUInt32LE(0x20000000, 0);
    header.write('DHIP', 4, 'ascii');
    header.writeUInt32LE(payload.length, 16);
    header.writeUInt32LE(payload.length, 24);
    const packet = Buffer.concat([header, Buffer.from(payload, 'utf8')]);

    sock.on('message', (buf, rinfo) => {
      const txt = buf.toString('utf8');
      const idx = txt.indexOf('{');
      if (idx === -1) return;
      try {
        const j = JSON.parse(txt.slice(idx));
        const d = j?.params?.deviceInfo || j?.params || {};
        const ip = d?.IPv4Address?.IPAddress || rinfo.address;
        const mac = normalizeMac(j?.mac || d?.Mac || '');
        const model = String(d?.DeviceType || d?.MachineName || 'CP Plus / Dahua Device');
        const vendor = /CP|IND|CP-/i.test(model + (d?.Vendor || '')) ? 'CP Plus' : 'Dahua / CP Plus';
        const httpPort = Number(d?.HttpPort) || 80;
        const tcpPort = Number(d?.Port) || 37777;
        found.set(ip, {
          ip,
          mac,
          name: String(d?.MachineName || model),
          model,
          serial: String(d?.SerialNo || ''),
          firmware: String(d?.Version || ''),
          vendor,
          deviceType: /NVR|XVR|DVR|UVR/i.test(model) ? 'nvr' : 'camera',
          protocol: 'CP+/DHIP',
          openPorts: [...new Set([httpPort, tcpPort, 554])],
          hasRtsp: true,
          hasOnvif: true,
          webUrl: `http://${ip}${httpPort === 80 ? '' : `:${httpPort}`}`,
          rtspUrl: `rtsp://${ip}:554/cam/realmonitor?channel=1&subtype=0`,
          snapshotUrl: `http://${ip}${httpPort === 80 ? '' : `:${httpPort}`}/cgi-bin/snapshot.cgi?channel=1`
        });
      } catch {}
    });
    sock.on('error', () => { try { sock.close(); } catch {} resolve(Array.from(found.values())); });
    try {
      sock.bind(0, bindIp || undefined, () => {
        try {
          sock.setBroadcast(true);
          sock.setMulticastTTL(2);
          if (bindIp) { try { sock.setMulticastInterface(bindIp); } catch {} }
          sock.send(packet, 0, packet.length, 37810, '239.255.255.250');
          sock.send(packet, 0, packet.length, 37810, '255.255.255.255');
          setTimeout(() => { try { sock.send(packet, 0, packet.length, 37810, '239.255.255.250'); } catch {} }, 600);
        } catch {}
      });
    } catch { return resolve([]); }
    setTimeout(() => { try { sock.close(); } catch {} resolve(Array.from(found.values())); }, timeoutMs);
  });
}

// ── 3. ONVIF WS-Discovery (UDP 239.255.255.250:3702) ──
function discoverOnvif(timeoutMs = 2400, bindIp = '') {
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
      const ip = rinfo.address;
      const firstUrl = xaddr.trim().split(/\s+/)[0] || '';
      let onvifPort = 8899;
      try { if (firstUrl) onvifPort = Number(new URL(firstUrl).port) || 80; } catch {}
      found.set(ip, {
        ip,
        xaddr: firstUrl,
        name: nameMatch ? decodeURIComponent(nameMatch[1]) : 'ONVIF Camera',
        model: hwMatch ? decodeURIComponent(hwMatch[1]) : '',
        vendor: 'ONVIF NVT',
        deviceType: 'camera',
        protocol: 'ONVIF',
        openPorts: [...new Set([onvifPort, 554, 80])],
        hasRtsp: true,
        hasOnvif: true,
        webUrl: `http://${ip}`,
        rtspUrl: `rtsp://${ip}:554/stream1`
      });
    });

    sock.on('error', () => { try { sock.close(); } catch {} resolve(Array.from(found.values())); });
    try {
      sock.bind(0, bindIp || undefined, () => {
        try {
          sock.setBroadcast(true);
          sock.setMulticastTTL(2);
          if (bindIp) { try { sock.setMulticastInterface(bindIp); } catch {} }
          const buf = Buffer.from(probeXml, 'utf8');
          sock.send(buf, 0, buf.length, 3702, '239.255.255.250');
          setTimeout(() => { try { sock.send(buf, 0, buf.length, 3702, '239.255.255.250'); } catch {} }, 600);
        } catch {}
      });
    } catch { return resolve([]); }
    setTimeout(() => { try { sock.close(); } catch {} resolve(Array.from(found.values())); }, timeoutMs);
  });
}

// ── 4. OS ARP / Neighbor Table (finds ALL Wi-Fi devices: Phones, PCs, Cameras, Printers!) ──
function readArpTable() {
  return new Promise((resolve) => {
    const isWin = process.platform === 'win32';
    const cmd = isWin ? 'arp' : 'arp';
    const args = isWin ? ['-a'] : ['-an'];
    execFile(cmd, args, { timeout: 3000 }, (err, stdout) => {
      if (err || !stdout) return resolve([]);
      const map = new Map();
      const lines = String(stdout).split(/\r?\n/);
      for (const line of lines) {
        const ipMatch = line.match(/\b(\d{1,3}(?:\.\d{1,3}){3})\b/);
        const macMatch = line.match(/\b([0-9a-f]{2}[:-][0-9a-f]{2}[:-][0-9a-f]{2}[:-][0-9a-f]{2}[:-][0-9a-f]{2}[:-][0-9a-f]{2})\b/i);
        if (!ipMatch || !macMatch) continue;
        const ip = ipMatch[1];
        const mac = normalizeMac(macMatch[1]);
        if (!mac || mac === 'FF:FF:FF:FF:FF:FF' || mac === '00:00:00:00:00:00') continue;
        if (ip.endsWith('.255') || ip.startsWith('224.') || ip.startsWith('239.')) continue;
        map.set(ip, mac);
      }
      resolve(Array.from(map.entries()).map(([ip, mac]) => ({ ip, mac })));
    });
  });
}

async function resolveHostname(ip) {
  try {
    const res = await Promise.race([
      dns.reverse(ip),
      new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 450))
    ]);
    return Array.isArray(res) && res[0] ? String(res[0]).replace(/\.local\.?$/i, '') : '';
  } catch {
    return '';
  }
}

async function scanNetwork(targetInput, { ports, timeoutMs = 340, maxHosts = 254, includeArp = true } = {}) {
  const hosts = expandTargets(targetInput, maxHosts);
  const scanPorts = Array.isArray(ports) && ports.length
    ? ports.map(Number).filter((n) => n >= 1 && n <= 65535).slice(0, 12)
    : CAMERA_PORTS.map((p) => p.port);
  const byIp = new Map();
  const batchSize = 24;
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
        protocol: 'TCP',
        hasRtsp: openPorts.includes(554),
        hasOnvif: openPorts.includes(8899),
        webUrl: httpPort === 443 ? `https://${host}` : `http://${host}${httpPort === 80 ? '' : `:${httpPort}`}`,
        rtspUrl: openPorts.includes(554) ? `rtsp://${host}:554/stream1` : ''
      };
    }));
    for (const r of out) if (r) byIp.set(r.ip, r);
  }

  // Merge ARP table entries (phones/PCs with closed ports still show up with IP + MAC + Vendor!)
  if (includeArp) {
    const hostSet = new Set(hosts);
    const arpRows = await readArpTable();
    for (const row of arpRows) {
      if (!hostSet.has(row.ip)) continue;
      const oui = lookupOui(row.mac);
      const existing = byIp.get(row.ip);
      if (existing) {
        existing.mac = oui.mac;
        if (oui.vendor && (!existing.vendor || existing.vendor === 'Web-Managed Device' || existing.vendor === 'Wi-Fi / LAN Device')) {
          existing.vendor = oui.vendor;
        }
        if (oui.deviceType && existing.deviceType === 'other') existing.deviceType = oui.deviceType;
      } else {
        byIp.set(row.ip, {
          ip: row.ip,
          mac: oui.mac,
          vendor: oui.vendor || 'Connected Wi-Fi Device',
          deviceType: oui.deviceType || 'other',
          protocol: 'ARP',
          openPorts: [],
          latencyMs: 0,
          hasRtsp: false,
          hasOnvif: false,
          webUrl: '',
          rtspUrl: ''
        });
      }
    }
  }

  const found = Array.from(byIp.values());
  await Promise.all(found.slice(0, 60).map(async (dev) => {
    if (!dev.name) {
      const hn = await resolveHostname(dev.ip);
      if (hn) dev.name = hn;
    }
  }));

  return { scannedHosts: hosts.length, found };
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
  lookupOui,
  normalizeMac,
  readArpTable,
  tcpCheck,
  scanNetwork,
  discoverHikvisionSadp,
  discoverDahuaCpPlus,
  discoverOnvif,
  rtspHandshake,
  runFfprobe
};

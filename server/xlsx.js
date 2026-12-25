const zlib = require('node:zlib');

// Minimal zero-dependency CSV/TSV & XLSX reader + UTF-8 BOM Excel CSV writer

function csvEscape(val) {
  const s = String(val ?? '');
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function buildCsv(headers, rows) {
  const lines = [headers.map(csvEscape).join(',')];
  for (const r of rows) {
    lines.push(headers.map((h) => csvEscape(r[h])).join(','));
  }
  // Prepend UTF-8 BOM so Microsoft Excel renders Hindi/emojis/UTF-8 cleanly
  return '\uFEFF' + lines.join('\r\n') + '\r\n';
}

function parseCsvLine(line, delim) {
  const out = [];
  let cur = '';
  let inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQ) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') inQ = false;
      else cur += ch;
    } else {
      if (ch === '"') inQ = true;
      else if (ch === delim) { out.push(cur.trim()); cur = ''; }
      else cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function parseDelimitedText(text) {
  const clean = String(text || '').replace(/^\uFEFF/, '');
  const lines = clean.split(/\r?\n/).filter((l) => l.trim() !== '');
  if (!lines.length) return [];
  const first = lines[0];
  const delim = first.includes('\t') ? '\t' : (first.split(';').length > first.split(',').length ? ';' : ',');
  const rawHeaders = parseCsvLine(first, delim).map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
  return lines.slice(1).map((line) => {
    const cols = parseCsvLine(line, delim);
    const obj = {};
    rawHeaders.forEach((h, i) => { obj[h] = cols[i] !== undefined ? cols[i] : ''; });
    return obj;
  });
}

// Minimal ZIP entry reader for standard .xlsx workbooks (zero npm deps!)
function readZipEntries(buf) {
  const entries = new Map();
  let off = 0;
  while (off + 30 <= buf.length) {
    const sig = buf.readUInt32LE(off);
    if (sig !== 0x04034b50) break;
    const method = buf.readUInt16LE(off + 8);
    const compSize = buf.readUInt32LE(off + 18);
    const nameLen = buf.readUInt16LE(off + 26);
    const extraLen = buf.readUInt16LE(off + 28);
    const name = buf.subarray(off + 30, off + 30 + nameLen).toString('utf8');
    const dataStart = off + 30 + nameLen + extraLen;
    if (dataStart + compSize > buf.length) break;
    const compData = buf.subarray(dataStart, dataStart + compSize);
    if (compSize > 0) {
      if (method === 0) entries.set(name, compData);
      else if (method === 8) {
        try { entries.set(name, zlib.inflateRawSync(compData)); } catch {}
      }
    }
    off = dataStart + compSize;
  }
  return entries;
}

function unescapeXml(s) {
  return String(s || '')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'").replace(/&amp;/g, '&');
}

function colRefToIndex(ref) {
  const letters = String(ref || '').replace(/\d+/g, '').toUpperCase();
  let idx = 0;
  for (let i = 0; i < letters.length; i++) idx = idx * 26 + (letters.charCodeAt(i) - 64);
  return Math.max(0, idx - 1);
}

function parseXlsxBuffer(buf) {
  const entries = readZipEntries(buf);
  const shared = [];
  const ssBuf = entries.get('xl/sharedStrings.xml');
  if (ssBuf) {
    const ssXml = ssBuf.toString('utf8');
    for (const si of ssXml.matchAll(/<si[\s>][\s\S]*?<\/si>/g)) {
      const text = [...si[0].matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => unescapeXml(m[1])).join('');
      shared.push(text);
    }
  }
  const sheetBuf = entries.get('xl/worksheets/sheet1.xml') || [...entries.entries()].find(([k]) => /^xl\/worksheets\/sheet\d+\.xml$/.test(k))?.[1];
  if (!sheetBuf) throw new Error('Could not find worksheet inside .xlsx file.');
  const xml = sheetBuf.toString('utf8');
  const rows = [];
  for (const rMatch of xml.matchAll(/<row[\s>][\s\S]*?<\/row>/g)) {
    const cells = [];
    for (const cMatch of rMatch[0].matchAll(/<c\b([^>]*)>([\s\S]*?)<\/c>/g)) {
      const attrs = cMatch[1] || '';
      const inner = cMatch[2] || '';
      const refM = attrs.match(/r="([A-Z]+\d+)"/i);
      const tM = attrs.match(/t="([^"]+)"/i);
      const cIdx = refM ? colRefToIndex(refM[1]) : cells.length;
      let val = '';
      if (tM && tM[1] === 's') {
        const vM = inner.match(/<v>(\d+)<\/v>/);
        val = vM ? (shared[Number(vM[1])] || '') : '';
      } else if (tM && tM[1] === 'inlineStr') {
        const tTag = inner.match(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/);
        val = tTag ? unescapeXml(tTag[1]) : '';
      } else {
        const vM = inner.match(/<v>([\s\S]*?)<\/v>/);
        val = vM ? unescapeXml(vM[1]) : '';
      }
      cells[cIdx] = String(val).trim();
    }
    if (cells.some((x) => x && x.length)) rows.push(cells);
  }
  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => String(h || '').toLowerCase().replace(/[^a-z0-9]/g, ''));
  return rows.slice(1).map((cols) => {
    const obj = {};
    headers.forEach((h, i) => { if (h) obj[h] = cols[i] !== undefined ? cols[i] : ''; });
    return obj;
  });
}

function normalizeClientRow(raw = {}) {
  const pick = (...keys) => {
    for (const k of keys) {
      if (raw[k] !== undefined && String(raw[k]).trim() !== '') return String(raw[k]).trim();
    }
    return '';
  };
  const email = pick('email', 'emailid', 'gmail', 'mail', 'mailid', 'emailaddress').toLowerCase();
  const name = pick('name', 'fullname', 'clientname', 'customername', 'customer', 'client') || (email ? email.split('@')[0] : '');
  const company = pick('company', 'organization', 'org', 'firm', 'business', 'companyname');
  const phone = pick('phone', 'mobile', 'whatsapp', 'phonenumber', 'contact', 'number', 'wp');
  const groupTagRaw = pick('grouptag', 'group', 'category', 'tag').toLowerCase();
  const groupTag = ['new', 'amc', 'corporate', 'vip', 'general'].includes(groupTagRaw) ? groupTagRaw : 'new';
  const notes = pick('notes', 'note', 'requirement', 'remarks', 'comment', 'service');
  return { name, company, email, phone, groupTag, notes };
}

module.exports = { buildCsv, parseDelimitedText, parseXlsxBuffer, normalizeClientRow };

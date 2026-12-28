/* A.P. Enterprises — Zero-Dependency Tally / Tally 17 XML, CSV & PDF Bill Parser */
const zlib = require('node:zlib');

function decodeXmlEntities(str) {
  return String(str || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)));
}

function normalizeTallyDate(raw) {
  const s = String(raw || '').trim();
  if (/^\d{8}$/.test(s)) return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})$/);
  if (dmy) {
    const yy = dmy[3].length === 2 ? `20${dmy[3]}` : dmy[3];
    return `${yy}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  return new Date().toISOString().slice(0, 10);
}

function getTag(block, tag) {
  const m = block.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'i'));
  return m ? decodeXmlEntities(m[1]).trim() : '';
}

function parseAmount(raw) {
  const cleaned = String(raw || '').replace(/[^\d.\-]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) ? Math.abs(n) : 0;
}

/**
 * Parse Tally / TallyPrime / Tally.ERP 9 / Tally 17 XML voucher exports.
 * Extracts Sales (invoices), Receipt (client payments), Payment/Purchase/Journal (expenses/advances).
 */
function parseTallyXml(xmlText) {
  const text = String(xmlText || '');
  const vouchers = text.match(/<VOUCHER\b[\s\S]*?<\/VOUCHER>/gi) || [];
  const entries = [];

  for (const v of vouchers) {
    const voucherType = getTag(v, 'VOUCHERTYPENAME') || getTag(v, 'OBJVIEW') || 'Sales';
    const voucherNo = getTag(v, 'VOUCHERNUMBER') || `TALLY-${entries.length + 1}`;
    const date = normalizeTallyDate(getTag(v, 'DATE'));
    const party = getTag(v, 'PARTYLEDGERNAME') || getTag(v, 'PARTYNAME') || getTag(v, 'BASICBUYERNAME') || 'Unknown Party';
    const narration = getTag(v, 'NARRATION');

    // Collect amount from ledger entries (pick largest positive absolute amount)
    const amtMatches = [...v.matchAll(/<AMOUNT>([^<]+)<\/AMOUNT>/gi)].map((m) => parseAmount(m[1])).filter((n) => n > 0);
    const amount = amtMatches.length ? Math.max(...amtMatches) : 0;
    if (!amount && party === 'Unknown Party') continue;

    const vtLower = voucherType.toLowerCase();
    let kind = 'invoice';
    if (vtLower.includes('receipt')) kind = 'payment';
    else if (vtLower.includes('payment') || vtLower.includes('purchase') || vtLower.includes('expense') || vtLower.includes('contra')) kind = 'expense';
    else if (vtLower.includes('journal') || vtLower.includes('debit') || vtLower.includes('credit')) kind = 'journal';

    entries.push({
      kind,
      voucherType,
      invoiceNo: voucherNo,
      date,
      partyName: party,
      amount: Math.round(amount * 100) / 100,
      paidAmount: kind === 'payment' ? Math.round(amount * 100) / 100 : 0,
      notes: narration.slice(0, 300),
      source: 'tally'
    });
  }

  // Fallback: if XML contains LEDGER balances instead of vouchers
  if (!entries.length) {
    const ledgers = text.match(/<LEDGER\b[\s\S]*?<\/LEDGER>/gi) || [];
    for (const l of ledgers) {
      const nameMatch = l.match(/<LEDGER\b[^>]*NAME="([^"]+)"/i);
      const party = decodeXmlEntities(nameMatch ? nameMatch[1] : getTag(l, 'NAME'));
      const closing = parseAmount(getTag(l, 'CLOSINGBALANCE'));
      const parent = getTag(l, 'PARENT');
      if (!party || !closing) continue;
      entries.push({
        kind: /creditor|expense/i.test(parent) ? 'expense' : 'invoice',
        voucherType: parent || 'Ledger Balance',
        invoiceNo: `LED-${entries.length + 1}`,
        date: new Date().toISOString().slice(0, 10),
        partyName: party,
        amount: Math.round(closing * 100) / 100,
        paidAmount: 0,
        notes: `Imported from Tally Ledger (${parent || 'Balance'})`,
        source: 'tally'
      });
    }
  }

  return entries;
}

function splitCsvLine(line) {
  const out = [];
  let cur = '';
  let inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQ && line[i + 1] === '"') { cur += '"'; i++; }
      else inQ = !inQ;
    } else if (ch === ',' && !inQ) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function parseCsvBills(csvText) {
  const lines = String(csvText || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length < 2) return [];
  const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
  const col = (...names) => headers.findIndex((h) => names.some((n) => h.includes(n)));

  const iDate = col('date');
  const iParty = col('party', 'client', 'customer', 'name', 'ledger');
  const iInv = col('invoice', 'voucher', 'bill', 'ref');
  const iType = col('type', 'kind');
  const iAmt = col('total', 'amount', 'debit', 'credit', 'value');
  const iPaid = col('paid', 'received');
  const iNotes = col('note', 'narration', 'desc', 'remark');

  const out = [];
  for (let r = 1; r < lines.length; r++) {
    const cells = splitCsvLine(lines[r]);
    const partyName = (iParty >= 0 ? cells[iParty] : cells[1] || '').trim();
    const amount = parseAmount(iAmt >= 0 ? cells[iAmt] : cells[2]);
    if (!partyName && !amount) continue;
    const rawType = String(iType >= 0 ? cells[iType] : '').toLowerCase();
    const kind = rawType.includes('receipt') || rawType.includes('pay') && rawType.includes('in') ? 'payment'
      : (rawType.includes('exp') || rawType.includes('purch') ? 'expense' : 'invoice');
    out.push({
      kind,
      voucherType: rawType || (kind === 'payment' ? 'Receipt' : kind === 'expense' ? 'Expense' : 'Sales'),
      invoiceNo: (iInv >= 0 ? cells[iInv] : '') || `CSV-${r}`,
      date: normalizeTallyDate(iDate >= 0 ? cells[iDate] : ''),
      partyName: partyName || 'Client',
      amount: Math.round(amount * 100) / 100,
      paidAmount: Math.round(parseAmount(iPaid >= 0 ? cells[iPaid] : 0) * 100) / 100,
      notes: iNotes >= 0 ? (cells[iNotes] || '').slice(0, 300) : '',
      source: 'csv'
    });
  }
  return out;
}

function unescapePdfStr(s) {
  return s
    .replace(/\\n/g, '\n')
    .replace(/\\r/g, '\r')
    .replace(/\\t/g, ' ')
    .replace(/\\\(/g, '(')
    .replace(/\\\)/g, ')')
    .replace(/\\\\/g, '\\');
}

function extractTextFromPdfStream(str) {
  const chunks = [];
  // Match simple (text) Tj or [(text) -10 (text)] TJ blocks
  const tjBlocks = str.match(/\((?:\\.|[^\\()])*\)\s*Tj|\[(?:[^\]])*?\]\s*TJ/g) || [];
  for (const b of tjBlocks) {
    const inner = [...b.matchAll(/\(([^\\()]*(?:\\.[^\\()]*)*)\)/g)].map((m) => unescapePdfStr(m[1]));
    if (inner.length) chunks.push(inner.join(''));
  }
  return chunks.join('\n');
}

function extractPdfTextAndBills(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 16) return { rawText: '', entries: [] };
  const latin = buffer.toString('latin1');
  const texts = [];

  // Extract from FlateDecode streams
  let idx = 0;
  while (idx < latin.length) {
    const sStart = latin.indexOf('stream', idx);
    if (sStart === -1) break;
    let dataStart = sStart + 6;
    if (latin[dataStart] === '\r' && latin[dataStart + 1] === '\n') dataStart += 2;
    else if (latin[dataStart] === '\n' || latin[dataStart] === '\r') dataStart += 1;
    const sEnd = latin.indexOf('endstream', dataStart);
    if (sEnd === -1) break;
    const rawSlice = buffer.subarray(dataStart, sEnd);
    const headerSlice = latin.slice(Math.max(0, sStart - 220), sStart);
    try {
      if (/FlateDecode/i.test(headerSlice)) {
        const inflated = zlib.inflateSync(rawSlice).toString('latin1');
        const t = extractTextFromPdfStream(inflated);
        if (t) texts.push(t);
      } else {
        const t = extractTextFromPdfStream(rawSlice.toString('latin1'));
        if (t) texts.push(t);
      }
    } catch {}
    idx = sEnd + 9;
  }

  // Also check top-level readable text literals
  if (!texts.length) {
    const t = extractTextFromPdfStream(latin);
    if (t) texts.push(t);
  }

  const rawText = texts.join('\n').replace(/[^\x20-\x7E\n\r\t]/g, ' ').replace(/[ \t]{2,}/g, ' ').trim();
  const lines = rawText.split(/\r?\n/).map((l) => l.trim()).filter((l) => l.length > 2);

  // Heuristic bill detection from extracted PDF text
  const invNoMatch = rawText.match(/(?:invoice|inv|bill|voucher)\s*(?:no\.?|#|:)\s*([A-Z0-9\/\-]{3,28})/i);
  const dateMatch = rawText.match(/(\d{4}-\d{2}-\d{2}|\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4})/);
  const partyMatch = rawText.match(/(?:bill\s*to|customer|party|buyer|client|m\/s\.?)\s*[:\-]?\s*([A-Za-z0-9 &.,()\-]{3,60})/i);
  const amtMatches = [...rawText.matchAll(/(?:total|grand\s*total|net\s*amount|amount\s*due|rs\.?|inr|₹)\s*[:\-]?\s*([\d,]+(?:\.\d{1,2})?)/gi)]
    .map((m) => parseAmount(m[1]))
    .filter((n) => n >= 10 && n < 100000000);

  const entries = [];
  if (amtMatches.length || invNoMatch) {
    entries.push({
      kind: 'invoice',
      voucherType: 'PDF Bill',
      invoiceNo: invNoMatch ? invNoMatch[1].trim() : `PDF-${Date.now().toString().slice(-5)}`,
      date: dateMatch ? normalizeTallyDate(dateMatch[1]) : new Date().toISOString().slice(0, 10),
      partyName: partyMatch ? partyMatch[1].trim() : (lines[0] || 'PDF Client').slice(0, 60),
      amount: amtMatches.length ? Math.round(Math.max(...amtMatches) * 100) / 100 : 0,
      paidAmount: 0,
      notes: 'Extracted from uploaded PDF — verify before confirming import.',
      source: 'pdf'
    });
  }

  return { rawText: rawText.slice(0, 6000), entries };
}

/**
 * Compute full monthly attendance + salary summary (Sundays auto-marked as Holiday).
 */
function buildSalarySummary(employee, monthStr, attendanceRows = [], approvedLeaves = [], expenses = [], advances = []) {
  const [y, m] = String(monthStr || new Date().toISOString().slice(0, 7)).split('-').map(Number);
  const year = y || new Date().getFullYear();
  const month = m || (new Date().getMonth() + 1);
  const daysInMonth = new Date(year, month, 0).getDate();
  const attByDate = new Map(attendanceRows.map((r) => [r.emp_date, r]));

  const leaveDates = new Set();
  for (const lv of approvedLeaves) {
    const start = new Date(`${lv.from_date}T00:00:00Z`);
    const end = new Date(`${lv.to_date}T00:00:00Z`);
    for (let d = new Date(start); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
      const ds = d.toISOString().slice(0, 10);
      if (ds.startsWith(`${year}-${String(month).padStart(2, '0')}`)) leaveDates.add(ds);
    }
  }

  const ATTENDANCE_START_DATE = '2027-01-01';
  const today = new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
  let sundays = 0;
  let presentDays = 0;
  let lateDays = 0;
  let halfDays = 0;
  let leaveDays = 0;
  let absentDays = 0;
  let totalMinutes = 0;
  const calendar = [];

  for (let day = 1; day <= daysInMonth; day++) {
    const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const dow = new Date(`${dateStr}T00:00:00Z`).getUTCDay();
    const isSunday = dow === 0;
    const rec = attByDate.get(dateStr);
    let status = 'upcoming';

    if (isSunday) {
      // Sunday is ALWAYS Holiday — never print absent/present/punch logs on Sundays!
      sundays++;
      status = 'holiday';
    } else if (rec && rec.status && ['present', 'late', 'half_day', 'leave', 'holiday', 'absent'].includes(rec.status) && (rec.punch_in_at || rec.notes || rec.status !== 'present' || rec.status === 'present')) {
      status = rec.status;
      if (status === 'half_day') halfDays++;
      else if (status === 'late') { lateDays++; presentDays++; }
      else if (status === 'present') presentDays++;
      else if (status === 'leave') leaveDays++;
      else if (status === 'absent') absentDays++;
      totalMinutes += Number(rec.total_minutes || 0);
    } else if (leaveDates.has(dateStr)) {
      leaveDays++;
      status = 'leave';
    } else if (dateStr < ATTENDANCE_START_DATE) {
      // Attendance calculation starts from 1st January 2027 — no absent/deduction before that!
      status = 'pre_start';
    } else if (dateStr < today) {
      absentDays++;
      status = 'absent';
    }

    calendar.push({
      date: dateStr,
      day,
      weekday: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][dow],
      isSunday,
      status,
      punchInAt: isSunday ? '' : (rec?.punch_in_at || ''),
      punchInLocation: isSunday ? '' : (rec?.punch_in_location || ''),
      punchOutAt: isSunday ? '' : (rec?.punch_out_at || ''),
      punchOutLocation: isSunday ? '' : (rec?.punch_out_location || ''),
      totalMinutes: isSunday ? 0 : Number(rec?.total_minutes || 0),
      notes: isSunday ? '' : (rec?.notes || '')
    });
  }

  const baseSalary = Number(employee.monthly_salary || 0);
  const perDay = baseSalary / daysInMonth;
  const paidLeaveLimit = Number(employee.paid_leaves_per_month ?? 2);
  const paidLeavesUsed = Math.min(leaveDays, paidLeaveLimit);
  const paidLeavesRemaining = Math.max(0, paidLeaveLimit - leaveDays);
  const unpaidLeaves = Math.max(0, leaveDays - paidLeaveLimit);
  const fullDays = presentDays;
  const onTimeDays = Math.max(0, presentDays - lateDays);
  const deductibleDays = unpaidLeaves + absentDays + halfDays * 0.5;
  const deduction = Math.round(deductibleDays * perDay);
  const payableDays = Math.max(0, daysInMonth - deductibleDays);
  const netSalary = Math.max(0, Math.round(baseSalary - deduction));

  const totalAdvances = advances.reduce((s, a) => s + Number(a.amount || 0), 0);
  const totalExpenses = expenses.filter((e) => e.status !== 'rejected').reduce((s, e) => s + Number(e.amount || 0), 0);
  const balanceInHand = Math.round((totalAdvances - totalExpenses) * 100) / 100;

  return {
    month: `${year}-${String(month).padStart(2, '0')}`,
    daysInMonth,
    sundays,
    presentDays,
    fullDays,
    onTimeDays,
    lateDays,
    halfDays,
    leaveDays,
    paidLeaveLimit,
    paidLeavesUsed,
    paidLeavesRemaining,
    unpaidLeaves,
    absentDays,
    totalHours: Math.round((totalMinutes / 60) * 10) / 10,
    baseSalary,
    perDay: Math.round(perDay * 100) / 100,
    deduction,
    payableDays: Math.round(payableDays * 10) / 10,
    netSalary,
    totalAdvances: Math.round(totalAdvances * 100) / 100,
    totalExpenses: Math.round(totalExpenses * 100) / 100,
    balanceInHand,
    calendar
  };
}

/**
 * Parse Busy 17 / Busy Accounting XML voucher exports (<Vch>, <Sale>, <Purchase>, <Receipt>, <Payment>, <Voucher>).
 */
function parseBusy17Xml(xmlText) {
  const text = String(xmlText || '');
  // Match Busy-style voucher wrapper tags
  const blocks = text.match(/<(?:Vch|VCH|Sale|SALE|Purchase|PURCHASE|Receipt|RECEIPT|Payment|PAYMENT|Journal|JOURNAL|Contra|CONTRA|VOUCHER)\b[\s\S]*?<\/(?:Vch|VCH|Sale|SALE|Purchase|PURCHASE|Receipt|RECEIPT|Payment|PAYMENT|Journal|JOURNAL|Contra|CONTRA|VOUCHER)>/gi) || [];
  const entries = [];
  for (const b of blocks) {
    const outerTagMatch = b.match(/^<([A-Za-z]+)/);
    const outerTag = outerTagMatch ? outerTagMatch[1] : 'Sale';
    const vType = getTag(b, 'VchType') || getTag(b, 'VCHTYPENAME') || getTag(b, 'VOUCHERTYPENAME') || getTag(b, 'VoucherType') || outerTag;
    const vNo = getTag(b, 'VchNo') || getTag(b, 'VCHNO') || getTag(b, 'BillNo') || getTag(b, 'VOUCHERNUMBER') || `BUSY-${entries.length + 1}`;
    const rawDate = getTag(b, 'Date') || getTag(b, 'VchDate') || getTag(b, 'VCHDATE') || getTag(b, 'BillDate');
    const party = getTag(b, 'PartyName') || getTag(b, 'PARTYNAME') || getTag(b, 'AccountName') || getTag(b, 'MasterName') || getTag(b, 'PARTYLEDGERNAME') || getTag(b, 'BillingName') || 'Busy Party';
    const narration = getTag(b, 'Narration') || getTag(b, 'NARRATION') || getTag(b, 'LongNarration') || getTag(b, 'Remarks');
    const amtRaw = getTag(b, 'VchAmt') || getTag(b, 'NetAmt') || getTag(b, 'TotalAmt') || getTag(b, 'BillAmt') || getTag(b, 'Amount') || getTag(b, 'AMOUNT');
    let amount = parseAmount(amtRaw);
    if (!amount) {
      const mList = [...b.matchAll(/<(?:Amount|Amt|DrAmt|CrAmt|TotalAmt|NetAmt|VchAmt)>([^<]+)<\/(?:Amount|Amt|DrAmt|CrAmt|TotalAmt|NetAmt|VchAmt)>/gi)]
        .map((m) => parseAmount(m[1]))
        .filter((n) => n > 0);
      if (mList.length) amount = Math.max(...mList);
    }
    if (!amount) continue;
    const vl = vType.toLowerCase();
    let kind = 'invoice';
    if (vl.includes('rcpt') || vl.includes('receipt')) kind = 'payment';
    else if (vl.includes('pymt') || vl.includes('payment') || vl.includes('purch') || vl.includes('exp') || vl.includes('contra')) kind = 'expense';
    else if (vl.includes('jrnl') || vl.includes('journal')) kind = 'journal';

    entries.push({
      kind,
      voucherType: `Busy 17 • ${vType}`,
      invoiceNo: vNo,
      date: normalizeTallyDate(rawDate),
      partyName: party,
      amount: Math.round(amount * 100) / 100,
      paidAmount: kind === 'payment' ? Math.round(amount * 100) / 100 : 0,
      notes: narration.slice(0, 300),
      source: 'busy17'
    });
  }
  if (!entries.length) {
    // Fallback to Tally XML parser if user uploaded Tally-compatible XML from Busy
    return parseTallyXml(text).map((e) => ({ ...e, source: 'busy17', voucherType: `Busy 17 • ${e.voucherType}` }));
  }
  return entries;
}

/**
 * Parse Busy 17 CSV / Excel (.xlsx) rows (objects keyed by normalized header or raw array of arrays).
 */
function parseBusy17Rows(rows, sourceLabel = 'busy17') {
  if (!Array.isArray(rows) || !rows.length) return [];
  let hdrIdx = 0;
  let headers = [];
  if (Array.isArray(rows[0])) {
    // Find first header-like row (Busy exports often have 2-4 title rows above columns!)
    for (let i = 0; i < Math.min(8, rows.length); i++) {
      const joined = rows[i].map((c) => String(c || '').toLowerCase()).join(' ');
      if (/date|party|particular|vch|bill|debit|credit|amount/.test(joined)) {
        hdrIdx = i;
        headers = rows[i].map((h) => String(h || '').toLowerCase().replace(/[^a-z0-9]/g, ''));
        break;
      }
    }
    if (!headers.length) headers = rows[0].map((h) => String(h || '').toLowerCase().replace(/[^a-z0-9]/g, ''));
  } else {
    headers = Object.keys(rows[0]);
  }
  const col = (...names) => headers.findIndex((h) => names.some((n) => h.includes(n)));
  const iDate = col('date');
  const iParty = col('party', 'particular', 'account', 'client', 'customer', 'ledger', 'name');
  const iInv = col('vchbill', 'vchno', 'billno', 'invoice', 'voucher', 'ref');
  const iType = col('vchtype', 'type', 'kind');
  const iDr = col('debit', 'dramt', 'sale');
  const iCr = col('credit', 'cramt', 'receipt');
  const iAmt = col('netamt', 'billamt', 'total', 'amount', 'value', 'clbal', 'closing');
  const iNotes = col('narr', 'remark', 'note', 'desc');

  const out = [];
  const start = Array.isArray(rows[0]) ? hdrIdx + 1 : 0;
  for (let i = start; i < rows.length; i++) {
    const r = rows[i];
    const get = (idx) => {
      if (idx < 0) return '';
      return Array.isArray(r) ? (r[idx] ?? '') : (r[headers[idx]] ?? '');
    };
    const partyName = String(get(iParty) || '').trim();
    if (!partyName || /^(total|grand\s*total|opening|closing|sub\s*total)/i.test(partyName)) continue;
    const vType = String(get(iType) || '').trim();
    const dr = parseAmount(get(iDr));
    const cr = parseAmount(get(iCr));
    const amt = parseAmount(get(iAmt)) || Math.max(dr, cr);
    if (!amt) continue;

    const vl = vType.toLowerCase();
    let kind = 'invoice';
    if (vl.includes('rcpt') || vl.includes('receipt') || (!vType && cr > 0 && dr === 0)) kind = 'payment';
    else if (vl.includes('pymt') || vl.includes('payment') || vl.includes('purc') || vl.includes('exp')) kind = 'expense';

    out.push({
      kind,
      voucherType: vType ? `Busy 17 • ${vType}` : `Busy 17 • ${kind === 'payment' ? 'Receipt' : kind === 'expense' ? 'Payment' : 'Sales'}`,
      invoiceNo: String(get(iInv) || `BUSY-${i}`).trim(),
      date: normalizeTallyDate(get(iDate)),
      partyName: partyName.slice(0, 140),
      amount: Math.round(amt * 100) / 100,
      paidAmount: kind === 'payment' ? Math.round(amt * 100) / 100 : 0,
      notes: String(get(iNotes) || '').slice(0, 300),
      source: sourceLabel
    });
  }
  return out;
}

module.exports = { parseTallyXml, parseBusy17Xml, parseBusy17Rows, parseCsvBills, extractPdfTextAndBills, buildSalarySummary, normalizeTallyDate };

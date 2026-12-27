const net = require('node:net');
const tls = require('node:tls');

function sanitizeHeader(val) {
  return String(val || '').replace(/[\r\n]+/g, ' ').trim();
}

function extractEmail(val) {
  const s = sanitizeHeader(val);
  const m = s.match(/<([^>]+)>/);
  return (m ? m[1] : s).trim();
}

function isValidEmail(val) {
  const email = extractEmail(val);
  return /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email);
}

function maskEmail(email) {
  const s = String(email || '').trim();
  const at = s.indexOf('@');
  if (at <= 1) return '***';
  return `${s[0]}***${s.slice(at - 1)}`;
}

function encodeSubject(subject) {
  const clean = sanitizeHeader(subject);
  if (/^[\x20-\x7E]*$/.test(clean)) return clean;
  return `=?UTF-8?B?${Buffer.from(clean, 'utf8').toString('base64')}?=`;
}

function escapeHtml(val) {
  return String(val || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function dotStuff(text) {
  return String(text || '')
    .replace(/\r?\n/g, '\r\n')
    .replace(/^\./gm, '..');
}

function resolveSmtpConfig(savedSmtp = {}, envSmtp = {}) {
  const savedActive = Boolean(savedSmtp && savedSmtp.enabled);
  const envActive = Boolean(
    envSmtp &&
      envSmtp.user &&
      envSmtp.pass &&
      (envSmtp.enabled === undefined ? true : Boolean(envSmtp.enabled))
  );

  if (!savedActive && !envActive) {
    return null;
  }

  const primary = savedActive ? savedSmtp : envSmtp;
  const fallback = savedActive ? envSmtp : savedSmtp;

  const host = String(primary.host || fallback.host || 'smtp.gmail.com').trim();
  const port = Number(primary.port || fallback.port) || 465;
  const secure =
    primary.secure !== undefined
      ? Boolean(primary.secure)
      : fallback.secure !== undefined
        ? Boolean(fallback.secure)
        : port === 465;
  const user = String(primary.user || fallback.user || '').trim();
  const pass = String(primary.pass || fallback.pass || '').replace(/\s+/g, '');
  const fromEmail = String(primary.fromEmail || fallback.fromEmail || user).trim();
  const adminEmail = String(primary.adminEmail || fallback.adminEmail || user).trim();

  if (!host || !user || !pass) return null;
  return { enabled: true, host, port, secure, user, pass, fromEmail, adminEmail };
}

function createSmtpReader(socket) {
  let buffer = '';
  let closedErr = null;
  const waiters = [];

  const flush = () => {
    while (waiters.length > 0) {
      const idx = buffer.indexOf('\n');
      if (idx === -1) {
        if (closedErr) {
          const w = waiters.shift();
          w.reject(closedErr);
          continue;
        }
        break;
      }
      const lines = [];
      let done = false;
      let cursor = 0;
      while (true) {
        const nl = buffer.indexOf('\n', cursor);
        if (nl === -1) break;
        const line = buffer.slice(cursor, nl).replace(/\r$/, '');
        cursor = nl + 1;
        lines.push(line);
        // SMTP final response line has space after 3-digit code (e.g., "250 OK"),
        // whereas multi-line continuations use a hyphen ("250-SIZE ...").
        if (/^\d{3}( |$)/.test(line)) {
          done = true;
          break;
        }
      }
      if (!done) break;
      buffer = buffer.slice(cursor);
      const last = lines[lines.length - 1] || '';
      const code = parseInt(last.slice(0, 3), 10) || 0;
      const w = waiters.shift();
      w.resolve({ code, text: lines.join('\n') });
    }
  };

  socket.on('data', (chunk) => {
    buffer += chunk.toString('utf8');
    flush();
  });
  socket.on('error', (err) => {
    closedErr = err;
    flush();
  });
  socket.on('close', () => {
    if (!closedErr) closedErr = new Error('SMTP connection closed unexpectedly');
    flush();
  });

  return {
    next() {
      return new Promise((resolve, reject) => {
        waiters.push({ resolve, reject });
        flush();
      });
    },
    destroy() {
      buffer = '';
    }
  };
}

function connectSocket({ host, port, secure, timeoutMs }) {
  return new Promise((resolve, reject) => {
    const onErr = (err) => reject(err);
    const socket = secure
      ? tls.connect({ host, port, servername: host, rejectUnauthorized: true })
      : net.createConnection({ host, port });

    socket.setTimeout(timeoutMs, () => {
      socket.destroy(new Error(`SMTP connection timed out after ${timeoutMs}ms (${host}:${port})`));
    });
    socket.once('error', onErr);
    socket.once(secure ? 'secureConnect' : 'connect', () => {
      socket.removeListener('error', onErr);
      resolve(socket);
    });
  });
}

function upgradeToTls(socket, host, timeoutMs) {
  return new Promise((resolve, reject) => {
    const tlsSock = tls.connect({
      socket,
      servername: host,
      rejectUnauthorized: true
    });
    tlsSock.setTimeout(timeoutMs, () => {
      tlsSock.destroy(new Error(`SMTP STARTTLS handshake timed out (${host})`));
    });
    const onErr = (err) => reject(err);
    tlsSock.once('error', onErr);
    tlsSock.once('secureConnect', () => {
      tlsSock.removeListener('error', onErr);
      resolve(tlsSock);
    });
  });
}

async function sendSmtpMail(smtpConfig, { to, cc, bcc, fromName, fromEmail, subject, text, html, replyTo, timeoutMs = 12000 }) {
  if (!smtpConfig || !smtpConfig.host || !smtpConfig.user || !smtpConfig.pass) {
    throw new Error('SMTP is not configured.');
  }
  const parseList = (val) => {
    if (!val) return [];
    const arr = Array.isArray(val) ? val : String(val).split(/[,;]+/);
    return Array.from(new Set(arr.map((x) => extractEmail(x)).filter((x) => isValidEmail(x))));
  };
  const toList = parseList(to);
  if (!toList.length) {
    throw new Error('Invalid recipient email address.');
  }
  const ccList = parseList(cc);
  const bccList = parseList(bcc);
  const allRcpts = Array.from(new Set([...toList, ...ccList, ...bccList]));
  const authAddr = isValidEmail(smtpConfig.user) ? extractEmail(smtpConfig.user) : '';
  const overrideAddr = fromEmail && isValidEmail(fromEmail) ? extractEmail(fromEmail) : '';
  const configFromAddr = isValidEmail(smtpConfig.fromEmail) ? extractEmail(smtpConfig.fromEmail) : authAddr;
  const senderAddr = overrideAddr || configFromAddr || authAddr;
  const isGmailRelay = /gmail\.com$/i.test(smtpConfig.host || '');
  // On non-Gmail relays (Zoho/Brevo/Resend/Hostinger/custom domain SMTP), use the domain address as envelope MAIL FROM
  const envelopeFrom = isGmailRelay && authAddr ? authAddr : senderAddr;
  const displayLabel = sanitizeHeader(fromName || 'A.P. Enterprises').replace(/["<>]/g, '');
  const fromHeader = !overrideAddr && smtpConfig.fromEmail && smtpConfig.fromEmail.includes('<')
    ? sanitizeHeader(smtpConfig.fromEmail)
    : `"${displayLabel}" <${senderAddr}>`;
  const effectiveReplyTo = replyTo && isValidEmail(replyTo)
    ? extractEmail(replyTo)
    : (overrideAddr && overrideAddr !== envelopeFrom ? overrideAddr : '');

  let socket = await connectSocket({
    host: smtpConfig.host,
    port: smtpConfig.port,
    secure: smtpConfig.secure,
    timeoutMs
  });
  let reader = createSmtpReader(socket);

  const cmd = async (line, expectedCodes) => {
    socket.write(`${line}\r\n`);
    const res = await reader.next();
    if (!expectedCodes.includes(res.code)) {
      if (res.code === 535) {
        throw new Error('SMTP authentication failed (535). Use a 16-character Gmail App Password, not your regular password.');
      }
      throw new Error(`SMTP error ${res.code}: ${res.text}`);
    }
    return res;
  };

  try {
    const greet = await reader.next();
    if (greet.code !== 220) {
      throw new Error(`SMTP greeting failed (${greet.code}): ${greet.text}`);
    }

    await cmd('EHLO ap-enterprises.local', [250]);

    if (!smtpConfig.secure) {
      await cmd('STARTTLS', [220]);
      reader.destroy();
      socket.removeAllListeners('data');
      socket.removeAllListeners('error');
      socket.removeAllListeners('close');
      socket = await upgradeToTls(socket, smtpConfig.host, timeoutMs);
      reader = createSmtpReader(socket);
      await cmd('EHLO ap-enterprises.local', [250]);
    }

    await cmd('AUTH LOGIN', [334]);
    await cmd(Buffer.from(smtpConfig.user, 'utf8').toString('base64'), [334]);
    await cmd(Buffer.from(smtpConfig.pass, 'utf8').toString('base64'), [235]);

    await cmd(`MAIL FROM:<${envelopeFrom}>`, [250]);
    for (const rcpt of allRcpts) {
      await cmd(`RCPT TO:<${rcpt}>`, [250, 251]);
    }
    await cmd('DATA', [354]);

    const boundary = `=_ap_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    const safeText = String(text || '');
    const safeHtml = html || `<pre style="font-family:Arial,sans-serif;white-space:pre-wrap;font-size:14px;line-height:1.5;color:#0f172a;">${escapeHtml(safeText)}</pre>`;
    const msgId = `<${Date.now()}.${Math.random().toString(36).slice(2, 10)}@${senderAddr.split('@')[1] || 'local'}>`;

    const headers = [
      `From: ${fromHeader}`,
      `To: ${toList.map((r) => `<${r}>`).join(', ')}`,
      `Subject: ${encodeSubject(subject)}`,
      `Date: ${new Date().toUTCString()}`,
      `Message-ID: ${msgId}`,
      'MIME-Version: 1.0',
      `Content-Type: multipart/alternative; boundary="${boundary}"`
    ];
    if (ccList.length) {
      headers.splice(2, 0, `Cc: ${ccList.map((r) => `<${r}>`).join(', ')}`);
    }
    if (effectiveReplyTo) {
      headers.splice(2, 0, `Reply-To: <${effectiveReplyTo}>`);
    }

    const payload = [
      ...headers,
      '',
      `--${boundary}`,
      'Content-Type: text/plain; charset="utf-8"',
      'Content-Transfer-Encoding: 8bit',
      '',
      dotStuff(safeText),
      '',
      `--${boundary}`,
      'Content-Type: text/html; charset="utf-8"',
      'Content-Transfer-Encoding: 8bit',
      '',
      dotStuff(safeHtml),
      '',
      `--${boundary}--`,
      '.',
      ''
    ].join('\r\n');

    socket.write(payload);
    const dataRes = await reader.next();
    if (dataRes.code !== 250) {
      throw new Error(`SMTP DATA rejected (${dataRes.code}): ${dataRes.text}`);
    }

    try {
      socket.write('QUIT\r\n');
    } catch {}
    return { ok: true, response: dataRes.text };
  } finally {
    try {
      socket.end();
      socket.destroy();
    } catch {}
  }
}

module.exports = {
  resolveSmtpConfig,
  sendSmtpMail,
  isValidEmail,
  maskEmail,
  escapeHtml
};

/* A.P. Enterprises — Zero-Dep Universal QR & Barcode Scanner
 * Supports: QR Code, Code128, Code39, Code93, EAN-13/8, UPC-A/E, ITF, Codabar, DataMatrix, PDF417, Aztec
 * Modes: Live rear camera (BarcodeDetector API), photo upload/capture fallback, USB/Bluetooth scanner wedge */
(() => {
  const ALL_FORMATS = [
    'qr_code', 'code_128', 'code_39', 'code_93', 'ean_13', 'ean_8',
    'upc_a', 'upc_e', 'itf', 'codabar', 'data_matrix', 'pdf417', 'aztec'
  ];

  let overlay = null;
  let stream = null;
  let scanTimer = 0;
  let activeCallback = null;

  function stopCamera() {
    if (scanTimer) { clearInterval(scanTimer); scanTimer = 0; }
    if (stream) {
      stream.getTracks().forEach((t) => { try { t.stop(); } catch {} });
      stream = null;
    }
    const vid = document.getElementById('apScanVideo');
    if (vid) vid.srcObject = null;
  }

  function closeScanner() {
    stopCamera();
    if (overlay) overlay.classList.remove('open');
    activeCallback = null;
  }

  function emitResult(rawValue) {
    const val = String(rawValue || '').trim();
    if (!val) return;
    const cb = activeCallback;
    closeScanner();
    if (typeof cb === 'function') cb(val);
  }

  function buildDetector() {
    if (!('BarcodeDetector' in window)) return null;
    try {
      return new window.BarcodeDetector({ formats: ALL_FORMATS });
    } catch {
      try { return new window.BarcodeDetector(); } catch { return null; }
    }
  }

  function ensureOverlay() {
    if (overlay) return overlay;
    const st = document.createElement('style');
    st.textContent = `
      #apScannerOverlay{position:fixed;inset:0;z-index:5200;background:rgba(2,6,23,.84);backdrop-filter:blur(8px);display:none;align-items:center;justify-content:center;padding:14px}
      #apScannerOverlay.open{display:flex}
      .ap-scan-box{width:100%;max-width:440px;background:#0b1424;color:#f8fafc;border:1px solid rgba(56,189,248,.4);border-radius:20px;padding:18px;box-shadow:0 24px 64px rgba(0,0,0,.6);font-family:'Nunito',Arial,sans-serif;position:relative}
      .ap-scan-view{position:relative;width:100%;aspect-ratio:4/3;background:#020617;border-radius:14px;overflow:hidden;border:1px solid rgba(148,163,184,.25);display:grid;place-items:center;margin:10px 0}
      #apScanVideo{width:100%;height:100%;object-fit:cover;display:block}
      .ap-scan-frame{position:absolute;width:68%;height:46%;border:2px solid #38bdf8;border-radius:12px;box-shadow:0 0 0 9999px rgba(2,6,23,.32);pointer-events:none}
      .ap-scan-line{position:absolute;left:16%;right:16%;height:2px;background:#ef4444;box-shadow:0 0 12px #ef4444;animation:apScanBeam 2s ease-in-out infinite;pointer-events:none}
      @keyframes apScanBeam{0%,100%{top:29%}50%{top:71%}}
      .ap-scan-btn{padding:10px 14px;border-radius:11px;border:1px solid rgba(148,163,184,.3);background:#162544;color:#f8fafc;font-weight:800;font-size:12.5px;cursor:pointer;font-family:inherit;display:inline-flex;align-items:center;justify-content:center;gap:6px}
      .ap-scan-btn.primary{background:linear-gradient(135deg,#0284c7,#2563eb);border-color:#38bdf8;color:#fff}
    `;
    document.head.appendChild(st);

    overlay = document.createElement('div');
    overlay.id = 'apScannerOverlay';
    overlay.innerHTML = `
      <div class="ap-scan-box" role="dialog" aria-modal="true" aria-label="QR and Barcode Scanner">
        <button type="button" id="apScanCloseBtn" style="position:absolute;top:12px;right:12px;width:32px;height:32px;border-radius:50%;border:1px solid rgba(148,163,184,.3);background:rgba(15,23,42,.8);color:#fff;cursor:pointer;font-size:15px">✕</button>
        <h3 style="margin:0;font-family:'Rajdhani',sans-serif;font-size:23px">📷 Scan QR / Barcode</h3>
        <p style="margin:3px 0 0;font-size:12px;color:#94a3b8">Supports QR, Code128, Code39, EAN, UPC, DataMatrix, PDF417 &amp; USB scanners.</p>
        <div class="ap-scan-view">
          <video id="apScanVideo" playsinline muted autoplay></video>
          <div class="ap-scan-frame"></div>
          <div class="ap-scan-line"></div>
        </div>
        <div id="apScanStatus" style="font-size:12.5px;font-weight:700;color:#38bdf8;min-height:18px;margin-bottom:8px;text-align:center">Starting camera…</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px">
          <label class="ap-scan-btn primary" style="margin:0;cursor:pointer">
            🖼️ Scan Photo
            <input type="file" id="apScanFileInput" accept="image/*" capture="environment" style="display:none">
          </label>
          <button type="button" class="ap-scan-btn" id="apScanStopBtn">Cancel</button>
        </div>
        <div style="display:flex;gap:6px">
          <input id="apScanManualInput" type="text" placeholder="Or scan w/ USB scanner / type serial…" style="flex:1;padding:9px 11px;border-radius:10px;border:1px solid rgba(148,163,184,.3);background:#0f172a;color:#f8fafc;font-size:13px;font-family:monospace">
          <button type="button" class="ap-scan-btn primary" id="apScanManualOk">Use</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);

    overlay.addEventListener('click', (e) => { if (e.target === overlay) closeScanner(); });
    document.getElementById('apScanCloseBtn').addEventListener('click', closeScanner);
    document.getElementById('apScanStopBtn').addEventListener('click', closeScanner);

    document.getElementById('apScanManualOk').addEventListener('click', () => {
      emitResult(document.getElementById('apScanManualInput').value);
    });
    document.getElementById('apScanManualInput').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); emitResult(e.target.value); }
    });

    document.getElementById('apScanFileInput').addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!file) return;
      const status = document.getElementById('apScanStatus');
      const detector = buildDetector();
      if (!detector) {
        status.style.color = '#fbbf24';
        status.textContent = 'This browser lacks BarcodeDetector — use USB scanner or type serial below.';
        return;
      }
      status.style.color = '#38bdf8';
      status.textContent = 'Reading image…';
      try {
        const bmp = await createImageBitmap(file);
        const hits = await detector.detect(bmp);
        if (hits && hits.length && hits[0].rawValue) {
          emitResult(hits[0].rawValue);
        } else {
          status.style.color = '#f87171';
          status.textContent = 'No barcode/QR found. Try a clearer, well-lit photo.';
        }
      } catch (err) {
        status.style.color = '#f87171';
        status.textContent = 'Could not scan photo: ' + err.message;
      }
    });

    return overlay;
  }

  async function open(onResult) {
    ensureOverlay();
    activeCallback = onResult;
    const status = document.getElementById('apScanStatus');
    const manual = document.getElementById('apScanManualInput');
    manual.value = '';
    overlay.classList.add('open');

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      status.style.color = '#fbbf24';
      status.textContent = 'Live camera needs HTTPS. Use “Scan Photo”, USB scanner, or type below.';
      setTimeout(() => manual.focus(), 120);
      return;
    }

    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false
      });
      const video = document.getElementById('apScanVideo');
      video.srcObject = stream;
      await video.play().catch(() => {});

      const detector = buildDetector();
      if (!detector) {
        status.style.color = '#fbbf24';
        status.textContent = 'Camera open — browser lacks BarcodeDetector. Type or use USB scanner.';
        return;
      }
      status.style.color = '#4ade80';
      status.textContent = 'Point camera at QR code or barcode…';
      scanTimer = setInterval(async () => {
        if (!video || video.readyState < 2) return;
        try {
          const hits = await detector.detect(video);
          if (hits && hits.length && hits[0].rawValue) {
            emitResult(hits[0].rawValue);
          }
        } catch {}
      }, 260);
    } catch (err) {
      status.style.color = '#fbbf24';
      status.textContent = 'Camera unavailable (' + (err.name || 'blocked') + '). Use “Scan Photo” or type below.';
      setTimeout(() => manual.focus(), 120);
    }
  }

  window.APScanner = { open, close: closeScanner };
})();

/* A.P. Enterprises — Android & iOS PWA Install Helper */
(() => {
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    });
  }

  const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  if (isStandalone) return;
  if (sessionStorage.getItem('ap_pwa_dismissed') === '1') return;

  let deferredPrompt = null;

  function renderBanner(mode) {
    if (document.getElementById('apPwaBanner')) return;
    const bar = document.createElement('div');
    bar.id = 'apPwaBanner';
    bar.setAttribute('role', 'region');
    bar.setAttribute('aria-label', 'Install A.P. Enterprises App');
    bar.style.cssText = [
      'position:fixed', 'left:12px', 'bottom:14px', 'z-index:1100',
      'max-width:340px', 'display:flex', 'align-items:center', 'gap:10px',
      'padding:10px 12px', 'border-radius:16px',
      'background:rgba(9,16,30,0.92)', 'color:#f8fafc',
      'border:1px solid rgba(56,189,248,0.35)',
      'box-shadow:0 12px 32px rgba(2,6,23,0.45)',
      'backdrop-filter:blur(8px)', '-webkit-backdrop-filter:blur(8px)',
      'font-family:Nunito,Arial,sans-serif', 'font-size:12.5px'
    ].join(';');

    const bodyHtml = mode === 'ios'
      ? `<div style="flex:1;line-height:1.35"><strong style="display:block;font-size:13px">Install App (iPhone / iPad)</strong>Tap <strong>Share</strong> → <strong>Add to Home Screen</strong></div>`
      : `<div style="flex:1;line-height:1.35"><strong style="display:block;font-size:13px">Install A.P. Enterprises App</strong>Fast access on Android &amp; Desktop</div>`;

    bar.innerHTML = `
      <img src="/icons/icon-192.png" alt="AP App" width="38" height="38" style="border-radius:10px;flex-shrink:0">
      ${bodyHtml}
      ${mode === 'android' ? '<button type="button" id="apPwaInstallBtn" style="padding:7px 11px;border-radius:10px;border:none;background:#0284c7;color:#fff;font-weight:800;font-size:12px;cursor:pointer;font-family:inherit;white-space:nowrap">Install</button>' : ''}
      <button type="button" id="apPwaCloseBtn" aria-label="Dismiss" style="background:none;border:none;color:#94a3b8;font-size:18px;line-height:1;cursor:pointer;padding:2px 4px">×</button>
    `;
    document.body.appendChild(bar);

    document.getElementById('apPwaCloseBtn').addEventListener('click', () => {
      sessionStorage.setItem('ap_pwa_dismissed', '1');
      bar.remove();
    });

    const installBtn = document.getElementById('apPwaInstallBtn');
    if (installBtn) {
      installBtn.addEventListener('click', async () => {
        if (!deferredPrompt) return;
        deferredPrompt.prompt();
        await deferredPrompt.userChoice.catch(() => {});
        deferredPrompt = null;
        bar.remove();
      });
    }
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    setTimeout(() => renderBanner('android'), 1600);
  });

  const ua = navigator.userAgent || '';
  const isIos = /iPhone|iPad|iPod/i.test(ua) && !/CriOS|FxiOS|EdgiOS/i.test(ua);
  if (isIos) {
    setTimeout(() => renderBanner('ios'), 2200);
  }
})();

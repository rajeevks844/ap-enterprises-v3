/* A.P. Enterprises — Android & iOS PWA Install Helper */
(() => {
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    });
  }

  const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  const isMobileUa = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');

  // Animated "Welcome to A.P. Enterprises" launch splash for phone / installed app
  if ((isStandalone || isMobileUa) && sessionStorage.getItem('ap_welcome_splash_shown') !== '1') {
    sessionStorage.setItem('ap_welcome_splash_shown', '1');
    const showSplash = () => {
      if (document.getElementById('apWelcomeSplash')) return;
      const sp = document.createElement('div');
      sp.id = 'apWelcomeSplash';
      sp.setAttribute('role', 'status');
      sp.setAttribute('aria-label', 'Welcome to A.P. Enterprises');
      sp.style.cssText = [
        'position:fixed', 'inset:0', 'z-index:9999',
        'display:flex', 'flex-direction:column', 'align-items:center', 'justify-content:center',
        'background:radial-gradient(circle at 50% 35%, #0c2648 0%, #03060d 72%)',
        'color:#f8fafc', 'font-family:Nunito,Arial,sans-serif', 'text-align:center',
        'padding:24px', 'transition:opacity .45s ease, transform .45s ease'
      ].join(';');
      sp.innerHTML = `
        <img src="/icons/icon-192.png" alt="A.P. Enterprises" width="92" height="92" style="border-radius:24px;background:#fff;padding:6px;box-shadow:0 18px 46px rgba(2,132,199,.45);margin-bottom:16px">
        <div style="font-size:11px;font-weight:800;letter-spacing:2.2px;text-transform:uppercase;color:#38bdf8;margin-bottom:4px">Welcome To</div>
        <div style="font-family:Rajdhani,Arial,sans-serif;font-size:32px;font-weight:700;letter-spacing:1px;line-height:1.1">A.P. <span style="color:#ef4444">Enterprises</span></div>
        <div style="font-size:12.5px;color:#cbd5e1;margin-top:8px;max-width:260px">IT Repair &bull; Cisco Networking &bull; CCTV &bull; Live RMA Portal</div>
        <div style="width:120px;height:3px;border-radius:999px;background:rgba(148,163,184,.25);overflow:hidden;margin-top:18px"><div style="width:100%;height:100%;background:linear-gradient(90deg,#0284c7,#ef4444)"></div></div>
      `;
      document.body.appendChild(sp);
      setTimeout(() => {
        sp.style.opacity = '0';
        sp.style.transform = 'scale(1.03)';
        setTimeout(() => sp.remove(), 480);
      }, 1350);
    };
    if (document.body) showSplash();
    else window.addEventListener('DOMContentLoaded', showSplash);
  }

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

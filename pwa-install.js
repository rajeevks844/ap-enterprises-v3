/* A.P. Enterprises — Android, iOS & Laptop (Windows/Mac/Linux) Offline App Helper */
(() => {
  const SW_SUPPORTED = 'serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1');

  if (SW_SUPPORTED) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    });
  }

  // Expose Service Worker cache helper for app.html ("Download for Offline Use" / status)
  window.APOffline = {
    supported: SW_SUPPORTED,
    async send(msg) {
      if (!SW_SUPPORTED) return { ok: false, error: 'HTTPS required for offline cache.' };
      const reg = await navigator.serviceWorker.ready;
      const worker = reg.active || reg.waiting || reg.installing;
      if (!worker) return { ok: false, error: 'Service worker not ready yet.' };
      return new Promise((resolve) => {
        const ch = new MessageChannel();
        const t = setTimeout(() => resolve({ ok: false, error: 'Timed out' }), 8000);
        ch.port1.onmessage = (e) => { clearTimeout(t); resolve(e.data || { ok: true }); };
        worker.postMessage(msg, [ch.port2]);
      });
    },
    precacheAll() { return this.send({ type: 'PRECACHE_ALL' }); },
    stats() { return this.send({ type: 'GET_CACHE_STATS' }); },
    clearAndRefresh() { return this.send({ type: 'CLEAR_CACHE' }); }
  };

  // Non-intrusive Online / Offline indicator pill
  function showConnPill(online) {
    let pill = document.getElementById('apOfflinePill');
    if (!pill) {
      if (!document.body) return;
      pill = document.createElement('div');
      pill.id = 'apOfflinePill';
      pill.setAttribute('role', 'status');
      pill.style.cssText = [
        'position:fixed', 'left:50%', 'top:72px', 'transform:translateX(-50%)',
        'z-index:9950', 'padding:6px 14px', 'border-radius:999px',
        'font-family:Nunito,system-ui,sans-serif', 'font-size:12px', 'font-weight:800',
        'box-shadow:0 8px 24px rgba(0,0,0,.4)', 'transition:opacity .25s ease',
        'pointer-events:none', 'white-space:nowrap'
      ].join(';');
      document.body.appendChild(pill);
    }
    if (!online) {
      pill.textContent = '📡 Offline Mode — Showing cached pages';
      pill.style.background = '#78350f';
      pill.style.color = '#fde68a';
      pill.style.border = '1px solid #f59e0b';
      pill.style.opacity = '1';
      pill.style.display = 'block';
    } else {
      pill.textContent = '🟢 Back Online!';
      pill.style.background = '#064e3b';
      pill.style.color = '#6ee7b7';
      pill.style.border = '1px solid #22c55e';
      pill.style.opacity = '1';
      pill.style.display = 'block';
      setTimeout(() => { if (pill) pill.style.display = 'none'; }, 2200);
    }
  }
  window.addEventListener('offline', () => showConnPill(false));
  window.addEventListener('online', () => showConnPill(true));
  if (!navigator.onLine) {
    if (document.body) showConnPill(false);
    else window.addEventListener('DOMContentLoaded', () => showConnPill(false));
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
      }, 1100);
    };
    if (document.body) showSplash();
    else window.addEventListener('DOMContentLoaded', showSplash);
  }

  let deferredPrompt = null;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    window.APInstallPrompt = deferredPrompt;
    window.dispatchEvent(new CustomEvent('ap-install-available'));
  });
  window.APTriggerInstall = async () => {
    if (!deferredPrompt) return false;
    deferredPrompt.prompt();
    await deferredPrompt.userChoice.catch(() => {});
    deferredPrompt = null;
    window.APInstallPrompt = null;
    return true;
  };
})();

/* A.P. Enterprises — Role-Aware Navbar Quick-Shortcuts (Dedicated .html Pages!) */
(() => {
  const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const currentFile = () => {
    const p = window.location.pathname.split('/').pop() || 'index.html';
    return p === '' ? 'index.html' : p;
  };

  function injectStyles() {
    if (document.getElementById('apQuickBarStyles')) return;
    const st = document.createElement('style');
    st.id = 'apQuickBarStyles';
    st.textContent = `
      #apRoleQuickBar {
        position: fixed; top: 64px; left: 0; right: 0; z-index: 990;
        display: flex; align-items: center; gap: 6px; padding: 6px 3%;
        background: rgba(255, 255, 255, 0.96);
        border-bottom: 1px solid rgba(2, 132, 199, 0.22);
        box-shadow: 0 5px 18px rgba(15, 23, 42, 0.08);
        backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px);
        overflow-x: auto; scrollbar-width: none; -webkit-overflow-scrolling: touch;
        font-family: 'Nunito', sans-serif;
      }
      #apRoleQuickBar::-webkit-scrollbar { display: none; }
      body[data-theme="dark"] #apRoleQuickBar {
        background: rgba(7, 13, 25, 0.96);
        border-bottom-color: rgba(56, 189, 248, 0.22);
        box-shadow: 0 10px 26px rgba(0, 0, 0, 0.45);
      }
      body.ap-has-qbar { padding-top: 108px !important; }
      .ap-qb-pill {
        flex-shrink: 0; font-size: 10.5px; font-weight: 800; letter-spacing: .3px;
        padding: 4px 10px; border-radius: 999px; color: #fff;
        background: linear-gradient(135deg, #c83228, #ef4444);
        white-space: nowrap;
      }
      .ap-qb-pill.customer { background: linear-gradient(135deg, #0369a1, #0ea5e9); }
      .ap-qb-pill.subadmin { background: linear-gradient(135deg, #7c3aed, #0284c7); }
      .ap-qb-btn {
        flex-shrink: 0; display: inline-flex; align-items: center; gap: 5px;
        padding: 6px 11px; border-radius: 999px; font-size: 12px; font-weight: 800;
        text-decoration: none; cursor: pointer; font-family: inherit; white-space: nowrap;
        border: 1px solid rgba(15, 23, 42, 0.14); background: rgba(241, 245, 249, 0.94); color: #0f172a;
        transition: transform .14s ease, border-color .14s ease, background .14s ease;
      }
      .ap-qb-btn:hover { transform: translateY(-1px); border-color: #0284c7; background: #e0f2fe; color: #0369a1; }
      body[data-theme="dark"] .ap-qb-btn {
        border-color: rgba(148, 163, 184, 0.22); background: rgba(15, 23, 42, 0.88); color: #e2e8f0;
      }
      body[data-theme="dark"] .ap-qb-btn:hover { border-color: #38bdf8; background: rgba(2, 132, 199, 0.26); color: #fff; }
      .ap-qb-btn.active {
        background: linear-gradient(135deg, #0284c7, #2563eb) !important;
        color: #fff !important; border-color: #38bdf8 !important;
      }
      .ap-qb-btn.danger {
        background: rgba(200, 50, 40, 0.12); color: #dc2626;
        border-color: rgba(200, 50, 40, 0.35); margin-left: auto;
      }
      body[data-theme="dark"] .ap-qb-btn.danger { color: #fca5a5; background: rgba(220, 38, 38, 0.22); }

      @media (max-width: 640px) {
        #apRoleQuickBar { padding: 6px 10px; gap: 5px; }
        body.ap-has-qbar { padding-top: 106px !important; }
        .ap-qb-btn { padding: 6px 10px; font-size: 11.5px; }
      }
      /* Instagram / Facebook-style FIXED mobile bottom tab bar — ALWAYS held at bottom of phone screen! */
      #apIgBottomNav {
        display: none;
        position: fixed !important; top: auto !important; left: 0 !important; right: 0 !important; bottom: 0 !important;
        width: 100%;
        height: calc(62px + env(safe-area-inset-bottom, 0px));
        padding: 4px 4px env(safe-area-inset-bottom, 0px);
        z-index: 2500;
        background: rgba(6, 11, 22, 0.97);
        border-top: 1px solid rgba(56, 189, 248, 0.28);
        box-shadow: 0 -8px 24px rgba(0, 0, 0, 0.42);
        backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
        justify-content: space-around; align-items: center;
        font-family: 'Nunito', sans-serif;
      }
      body[data-theme="light"] #apIgBottomNav {
        background: rgba(255, 255, 255, 0.98);
        border-top-color: rgba(15, 23, 42, 0.14);
        box-shadow: 0 -6px 20px rgba(15, 23, 42, 0.12);
      }
      #apIgBottomNav a {
        flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center;
        gap: 2px; text-decoration: none; color: #94a3b8; font-size: 10px; font-weight: 800; padding: 5px 0;
        white-space: nowrap;
      }
      body[data-theme="light"] #apIgBottomNav a { color: #475569; }
      #apIgBottomNav a.active { color: #38bdf8; }
      body[data-theme="light"] #apIgBottomNav a.active { color: #0284c7; }
      #apIgBottomNav a span { font-size: 18px; line-height: 1; }
      @media (max-width: 768px) {
        #apIgBottomNav { display: flex !important; }
        body { padding-bottom: calc(86px + env(safe-area-inset-bottom, 0px)) !important; }
        #apTechBotWrap { bottom: calc(76px + env(safe-area-inset-bottom, 0px)) !important; right: 12px !important; z-index: 3300 !important; }
        .ap-notify-root { bottom: calc(138px + env(safe-area-inset-bottom, 0px)) !important; right: 12px !important; z-index: 3200 !important; }
        .ap-bot-panel { bottom: calc(72px + env(safe-area-inset-bottom, 0px)) !important; max-height: 60vh !important; }
      }
      /* Prevent white flash on iOS Safari rubber-band scroll */
      html:has(body[data-theme="dark"]), body[data-theme="dark"] { background-color: #030508 !important; }
    `;
    document.head.appendChild(st);
  }

  let uiPrefs = { reelsEnabled: true };
  async function loadUiPrefsOnce() {
    try {
      const base = window.APAuth && window.APAuth.getBackendUrl ? window.APAuth.getBackendUrl() : '';
      const r = await fetch(`${base}/api/ui-prefs`, { cache: 'no-store' });
      if (r.ok) {
        uiPrefs = await r.json();
        window.APUiPrefs = uiPrefs;
      }
    } catch {}
    ensureMobileBottomNav();
  }

  function hasEmployeeSession() {
    try { return Boolean(localStorage.getItem('ap_emp_token_v1')); } catch { return false; }
  }

  function ensureMobileBottomNav() {
    if (currentFile() === 'reels.html' || currentFile() === 'mail-hub.html') return;
    let nav = document.getElementById('apIgBottomNav');
    if (nav && nav.tagName === 'NAV') { nav.remove(); nav = null; }
    if (!nav) {
      nav = document.createElement('div');
      nav.id = 'apIgBottomNav';
      nav.setAttribute('role', 'navigation');
      nav.setAttribute('aria-label', 'Page End Navigation');
      document.body.appendChild(nav);
    }
    const cur = currentFile();
    const h = location.hash;
    const sess = window.APAuth && window.APAuth.getSession ? window.APAuth.getSession() : null;
    const showStaff = Boolean((sess && sess.isAdmin) || (sess && sess.isEmployee) || hasEmployeeSession());
    const showReels = uiPrefs.reelsEnabled !== false;
    nav.innerHTML = `
      <a href="./index.html#home" class="${cur === 'index.html' ? 'active' : ''}"><span>🏠</span>Home</a>
      ${showReels ? `<a href="./reels.html" class="${cur === 'reels.html' ? 'active' : ''}"><span>🎬</span>Reels</a>` : ''}
      ${showStaff ? `<a href="./employees.html" class="${cur === 'employees.html' ? 'active' : ''}"><span>👷</span>Staff</a>` : ''}
      <a href="./rma.html#register" class="${cur === 'rma.html' && h === '#register' ? 'active' : ''}"><span>➕</span>New RMA</a>
      <a href="./rma.html#track" class="${cur === 'rma.html' && h === '#track' ? 'active' : ''}"><span>🔍</span>Track</a>
      <a href="./profile.html" class="${cur === 'profile.html' ? 'active' : ''}"><span>👤</span>Profile</a>
    `;
  }

  function renderQuickBar() {
    injectStyles();
    ensureMobileBottomNav();
    const sess = window.APAuth && window.APAuth.getSession ? window.APAuth.getSession() : null;
    const empTok = hasEmployeeSession();
    let bar = document.getElementById('apRoleQuickBar');

    if (!sess && !empTok) {
      if (bar) bar.remove();
      document.body.classList.remove('ap-has-qbar');
      return;
    }

    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'apRoleQuickBar';
      bar.setAttribute('role', 'navigation');
      bar.setAttribute('aria-label', 'Quick Account Navigation');
      document.body.appendChild(bar);
    }
    document.body.classList.add('ap-has-qbar');

    const cur = currentFile();
    const isAct = (f) => (cur === f ? ' active' : '');

    if (sess && sess.isAdmin) {
      const isSuper = sess.role === 'superadmin';
      const isSub = sess.role === 'subadmin';
      const can = (p) => isSuper || (window.APAuth && window.APAuth.hasPerm ? window.APAuth.hasPerm(p) : true);
      const badgeCls = isSuper ? 'ap-qb-pill' : 'ap-qb-pill subadmin';
      const badgeTxt = isSuper ? `👑 ${esc(sess.label || 'Super Admin')}` : isSub ? `🧑‍💼 ${esc(sess.label || 'Sub Admin')}` : `👁️ ${esc(sess.label || 'Viewer')}`;
      const hasEmpToken = (() => { try { return Boolean(localStorage.getItem('ap_emp_token_v1')); } catch { return false; } })();
      const isStaff = isSuper || hasEmpToken || Boolean(sess.isEmployee || sess.empCode || sess.employeeId) || can('employees');
      const hideBuilder = (() => {
        try {
          if (location.search.includes('showBuilder=1')) { localStorage.removeItem('ap_hide_builder'); return false; }
          return localStorage.getItem('ap_hide_builder') === '1';
        } catch { return false; }
      })();
      bar.innerHTML = `
        <span class="${badgeCls}">${badgeTxt}</span>
        <a class="ap-qb-btn${isAct('index.html')}" href="./index.html#home">🏠 Home</a>
        ${can('rma') ? `<a class="ap-qb-btn${isAct('rma.html')}" href="./rma.html#account">📦 RMA</a>` : ''}
        ${isStaff ? `<a class="ap-qb-btn${isAct('employees.html')}" href="./employees.html">${isSuper ? '👷 Employees' : '📍 Attendance'}</a>` : ''}
        ${(isSuper || (window.APAuth && window.APAuth.hasPerm && window.APAuth.hasPerm('accounts'))) ? `<a class="ap-qb-btn${isAct('accounts.html')}" href="./accounts.html">💰 Tally &amp; Busy 17</a>` : ''}
        ${can('mail') ? `<a class="ap-qb-btn${isAct('mail-hub.html')}" href="./mail-hub.html">📧 Mail</a>` : ''}
        ${can('clients') ? `<a class="ap-qb-btn${isAct('clients-group.html')}" href="./clients-group.html">👥 Clients</a>` : ''}
        ${can('offers') ? `<a class="ap-qb-btn${isAct('offers.html')}" href="./offers.html">🎨 Offers</a>` : ''}
        ${can('enquiries') ? `<a class="ap-qb-btn${isAct('enquiries.html')}" href="./enquiries.html">📩 Enquiries</a>` : ''}
        ${(!hideBuilder && (isSuper || can('page_builder'))) ? `<a class="ap-qb-btn${isAct('page-builder.html')}" href="./page-builder.html">🧩 Builder</a>` : ''}
        ${(isSuper || (window.APAuth && window.APAuth.hasPerm && window.APAuth.hasPerm('ip_scanner'))) ? `<a class="ap-qb-btn${isAct('ip-scanner.html')}" href="./ip-scanner.html">📹 IP &amp; ONVIF</a>` : ''}
        <a class="ap-qb-btn${isAct('live-dashboard.html')}" href="./live-dashboard.html">📡 Live</a>
        ${(isSuper || (window.APAuth && window.APAuth.hasPerm && window.APAuth.hasPerm('db_access'))) ? `<a class="ap-qb-btn${isAct('db-console.html')}" href="./db-console.html">🗄️ DB</a>` : ''}
        ${isSuper ? `<a class="ap-qb-btn${isAct('setup.html')}" href="./setup.html">🛠️ Setup</a>` : ''}
        ${isSuper ? `<a class="ap-qb-btn${isAct('admin-settings.html')}" href="./admin-settings.html">⚙️ Settings</a>` : ''}
        <a class="ap-qb-btn${isAct('security.html')}" href="./security.html">🛡️ Security</a>
        <a class="ap-qb-btn${isAct('architecture-docs.html')}" href="./architecture-docs.html">📘 Docs</a>
        <button type="button" class="ap-qb-btn" data-fx-toggle="1" title="Toggle Snow / Festival FX">❄️ FX</button>
      `;
    } else if ((sess && sess.isEmployee) || empTok) {
      const first = esc(((sess && sess.name) || 'Staff').split(' ')[0]);
      bar.innerHTML = `
        <span class="ap-qb-pill subadmin">👷 ${first}</span>
        <a class="ap-qb-btn${isAct('index.html')}" href="./index.html#home">🏠 Home</a>
        <a class="ap-qb-btn${isAct('employees.html')}" href="./employees.html">📍 Attendance &amp; Logs</a>
        <a class="ap-qb-btn${isAct('rma.html')}" href="./rma.html#track">🔍 Track RMA</a>
        <button type="button" class="ap-qb-btn danger" id="apEmpQbLogout">🚪 Logout</button>
      `;
      document.getElementById('apEmpQbLogout')?.addEventListener('click', () => {
        try { localStorage.removeItem('ap_emp_token_v1'); } catch {}
        if (window.APAuth && window.APAuth.logout) window.APAuth.logout();
        else location.href = './employees.html';
      });
    } else {
      const first = esc((sess.name || 'User').split(' ')[0]);
      bar.innerHTML = `
        <span class="ap-qb-pill customer">👤 ${first}</span>
        <a class="ap-qb-btn${isAct('index.html')}" href="./index.html#home">🏠 Home</a>
        <a class="ap-qb-btn${isAct('rma.html') && location.hash !== '#register' && location.hash !== '#track' ? ' active' : ''}" href="./rma.html#account">📦 My RMAs</a>
        <a class="ap-qb-btn${cur === 'rma.html' && location.hash === '#register' ? ' active' : ''}" href="./rma.html#register">➕ New RMA</a>
        <a class="ap-qb-btn${cur === 'rma.html' && location.hash === '#track' ? ' active' : ''}" href="./rma.html#track">🔍 Track</a>
        <a class="ap-qb-btn${isAct('profile.html')}" href="./profile.html">✏️ Profile</a>
        <a class="ap-qb-btn${isAct('security.html')}" href="./security.html">🛡️ Security</a>
        <button type="button" class="ap-qb-btn" data-fx-toggle="1" title="Toggle Snow / Festival FX">❄️ FX</button>
      `;
    }

    bar.onclick = (e) => {
      const fx = e.target.closest('[data-fx-toggle]');
      if (fx && window.APFestiveFx && window.APFestiveFx.toggle) {
        window.APFestiveFx.toggle();
        return;
      }
      const btn = e.target.closest('[data-qb]');
      if (!btn) return;
      const act = btn.getAttribute('data-qb');
      if (act === 'cms') {
        if (window.APSite && window.APSite.openCMS) window.APSite.openCMS('brand');
        else window.location.href = './admin-settings.html';
      }
    };
  }

  window.APProfile = {
    open: () => { window.location.href = './profile.html'; },
    refreshBar: () => { loadUiPrefsOnce(); renderQuickBar(); }
  };

  function init() {
    renderQuickBar();
    loadUiPrefsOnce();
    window.addEventListener('hashchange', renderQuickBar);
    if (window.APAuth && window.APAuth.onAuthChange) window.APAuth.onAuthChange(renderQuickBar);
    if (window.APAuth && window.APAuth.whenReady) window.APAuth.whenReady().then(renderQuickBar).catch(() => {});
    setTimeout(renderQuickBar, 450);
  }

  if (document.readyState === 'loading') window.addEventListener('DOMContentLoaded', init);
  else init();
})();

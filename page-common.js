/* A.P. Enterprises — Shared Helper for Dedicated Pages */
window.APPage = (() => {
  const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const baseUrl = () => (window.APAuth && window.APAuth.getBackendUrl ? window.APAuth.getBackendUrl() : '');
  const headers = (extra = {}) => {
    const h = { ...extra, ...(window.APAuth && window.APAuth.getCsrfHeaders ? window.APAuth.getCsrfHeaders() : {}) };
    const sess = window.APAuth && window.APAuth.getSession ? window.APAuth.getSession() : null;
    if (sess && sess.token) h.Authorization = `Bearer ${sess.token}`;
    return h;
  };
  const waHref = (phone, text) => {
    const d = String(phone || '').replace(/[^\d]/g, '').slice(-10);
    return d.length === 10
      ? `https://wa.me/91${d}?text=${encodeURIComponent(text || '')}`
      : `https://wa.me/?text=${encodeURIComponent(text || '')}`;
  };
  const applyTokens = (str, c = {}) => String(str || '')
    .replace(/\{name\}/gi, c.name || 'Valued Client')
    .replace(/\{company\}/gi, c.company || 'your organization');

  function bindShell() {
    const ham = document.getElementById('pgHamBtn');
    const menu = document.getElementById('pgMobileMenu');
    if (ham && menu) {
      ham.addEventListener('click', () => menu.classList.toggle('open'));
      menu.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => menu.classList.remove('open')));
    }
    const themeBtn = document.getElementById('themeToggle');
    if (themeBtn && !themeBtn.dataset.bound) {
      themeBtn.dataset.bound = '1';
      themeBtn.addEventListener('click', () => {
        const next = document.body.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
        document.body.setAttribute('data-theme', next);
        try { localStorage.setItem('ap_theme', next); } catch {}
        themeBtn.textContent = next === 'dark' ? '☀️ Light' : '🌙 Dark';
      });
      themeBtn.textContent = document.body.getAttribute('data-theme') === 'dark' ? '☀️ Light' : '🌙 Dark';
    }
  }

  function renderNav(activeFile) {
    const header = document.getElementById('pgNavRoot');
    if (!header) return;
    const cls = (f) => (activeFile === f ? ' class="nav-active"' : '');
    header.innerHTML = `
      <nav class="pg-nav">
        <a href="./index.html#home" class="nav-brand">
          <div class="nav-logo"><img src="./assets/ap-logo.png" alt="A.P. Enterprises Logo"></div>
          <div>
            <div class="nav-brand-text">A.P.<span>ENTERPRISES</span></div>
            <div class="nav-brand-sub">IT Solutions Since 2016</div>
          </div>
        </a>
        <ul class="nav-links">
          <li><a href="./index.html#home"${cls('index.html')}>Home</a></li>
          <li><a href="./rma.html"${cls('rma.html')}>RMA Portal</a></li>
          <li><a href="./employees.html"${cls('employees.html')}>Employees</a></li>
          <li><a href="./clients-details.html"${cls('clients-details.html')}>Clients</a></li>
          <li><a href="./clients-group.html"${cls('clients-group.html')}>Clients Group</a></li>
          <li><a href="./offers.html"${cls('offers.html')}>Offers</a></li>
          <li><a href="./enquiries.html"${cls('enquiries.html')}>Enquiries</a></li>
          <li><a href="./index.html#contact" class="nav-cta">Contact</a></li>
        </ul>
        <div class="nav-right">
          <button type="button" class="theme-toggle" id="themeToggle">☀️ Light</button>
          <button type="button" class="nav-auth-btn" id="navAuthBtn">👤 Login</button>
          <button type="button" class="hamburger" id="pgHamBtn" aria-label="Menu"><span></span><span></span><span></span></button>
        </div>
      </nav>
      <div class="mobile-menu" id="pgMobileMenu">
        <a href="./index.html#home">🏠 Home</a>
        <a href="./rma.html">📦 RMA Tracking Portal</a>
        <a href="./employees.html">👷 Employees &amp; Attendance</a>
        <a href="./accounts.html">💰 Accounts &amp; Tally 17 (Admin)</a>
        <a href="./clients-details.html">🏢 All Clients Directory</a>
        <a href="./clients-group.html">👥 Clients Group</a>
        <a href="./offers.html">🎨 320+ Offer Templates</a>
        <a href="./enquiries.html">📩 Enquiries Inbox</a>
        <a href="./mail-hub.html">📧 Domain Mail Hub</a>
        <a href="./page-builder.html">🎨 Visual Page Builder</a>
        <a href="./db-console.html">🗄️ Direct DB &amp; Backups</a>
        <a href="./admin-settings.html">⚙️ Admin Settings</a>
        <a href="./reels.html">🎬 App Showcase Reels</a>
        <a href="./architecture-docs.html">📘 Architecture Guide (PDF)</a>
        <a href="./features-guide.html">📚 Features Guide</a>
        <a href="./profile.html">👤 My Profile</a>
        <a href="./security.html">🛡️ Security (2FA / Passkeys)</a>
        <button type="button" data-fx-toggle="1" style="text-align:left;background:none;border:none;color:inherit;font:inherit;padding:10px 14px;cursor:pointer">❄️ Toggle Festival FX</button>
        <a href="./index.html#contact">📞 Contact Us</a>
      </div>
    `;
    bindShell();
    if (window.APAuth && typeof window.APAuth.renderNavAuthState === 'function') {
      window.APAuth.renderNavAuthState();
    }
  }

  function showGate(boxId, title, desc) {
    const el = document.getElementById(boxId);
    if (!el) return;
    el.style.display = 'block';
    el.innerHTML = `
      <div class="pg-gate">
        <div style="font-size:40px;margin-bottom:8px">🔐</div>
        <h2 style="font-family:'Rajdhani',sans-serif;font-size:26px;margin:0 0 6px">${esc(title)}</h2>
        <p style="font-size:13.5px;color:var(--pg-muted);margin:0 0 18px;line-height:1.5">${esc(desc)}</p>
        <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap">
          <button type="button" class="pg-btn pg-btn-primary" id="pgGateLoginBtn">Sign In Now 🔓</button>
          <a href="./index.html#home" class="pg-btn pg-btn-ghost">← Back to Home</a>
        </div>
      </div>
    `;
    const btn = document.getElementById('pgGateLoginBtn');
    if (btn) btn.addEventListener('click', () => window.APAuth && window.APAuth.openAuthModal ? window.APAuth.openAuthModal('login') : (location.href = './rma.html#account'));
  }

  async function waitForAuth(cb) {
    if (window.APAuth && window.APAuth.whenReady) {
      await window.APAuth.whenReady().catch(() => {});
    }
    cb(window.APAuth ? window.APAuth.getSession() : null);
    if (window.APAuth && window.APAuth.onAuthChange) {
      window.APAuth.onAuthChange(() => cb(window.APAuth.getSession()));
    }
  }

  return { esc, baseUrl, headers, waHref, applyTokens, renderNav, showGate, waitForAuth };
})();

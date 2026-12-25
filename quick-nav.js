/* A.P. Enterprises — Role-Aware Navbar Quick-Shortcuts & Customer Profile Editor */
(() => {
  const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const baseUrl = () => (window.APAuth && window.APAuth.getBackendUrl ? window.APAuth.getBackendUrl() : '');

  function injectStyles() {
    if (document.getElementById('apQuickBarStyles')) return;
    const st = document.createElement('style');
    st.id = 'apQuickBarStyles';
    st.textContent = `
      #apRoleQuickBar {
        position: fixed; top: 64px; left: 0; right: 0; z-index: 990;
        display: flex; align-items: center; gap: 7px; padding: 7px 3.5%;
        background: rgba(255, 255, 255, 0.94);
        border-bottom: 1px solid rgba(2, 132, 199, 0.22);
        box-shadow: 0 6px 20px rgba(15, 23, 42, 0.08);
        backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px);
        overflow-x: auto; scrollbar-width: none; -webkit-overflow-scrolling: touch;
        font-family: 'Nunito', sans-serif;
      }
      #apRoleQuickBar::-webkit-scrollbar { display: none; }
      body[data-theme="dark"] #apRoleQuickBar {
        background: rgba(7, 13, 25, 0.95);
        border-bottom-color: rgba(56, 189, 248, 0.22);
        box-shadow: 0 10px 28px rgba(0, 0, 0, 0.45);
      }
      body.ap-has-qbar { padding-top: 108px !important; }
      .ap-qb-pill {
        flex-shrink: 0; font-size: 11px; font-weight: 800; letter-spacing: .3px;
        padding: 4px 10px; border-radius: 999px; color: #fff;
        background: linear-gradient(135deg, #c83228, #ef4444);
        white-space: nowrap;
      }
      .ap-qb-pill.customer { background: linear-gradient(135deg, #0369a1, #0ea5e9); }
      .ap-qb-pill.subadmin { background: linear-gradient(135deg, #7c3aed, #0284c7); }
      .ap-qb-btn {
        flex-shrink: 0; display: inline-flex; align-items: center; gap: 5px;
        padding: 5px 11px; border-radius: 999px; font-size: 12px; font-weight: 800;
        text-decoration: none; cursor: pointer; font-family: inherit; white-space: nowrap;
        border: 1px solid rgba(15, 23, 42, 0.14); background: rgba(241, 245, 249, 0.92); color: #0f172a;
        transition: transform .15s ease, border-color .15s ease, background .15s ease;
      }
      .ap-qb-btn:hover { transform: translateY(-1px); border-color: #0284c7; background: #e0f2fe; color: #0369a1; }
      body[data-theme="dark"] .ap-qb-btn {
        border-color: rgba(148, 163, 184, 0.22); background: rgba(15, 23, 42, 0.85); color: #e2e8f0;
      }
      body[data-theme="dark"] .ap-qb-btn:hover { border-color: #38bdf8; background: rgba(2, 132, 199, 0.28); color: #fff; }
      .ap-qb-btn.accent { background: #0284c7; color: #fff !important; border-color: #0284c7; }
      .ap-qb-btn.danger { background: rgba(200, 50, 40, 0.12); color: #dc2626; border-color: rgba(200, 50, 40, 0.35); margin-left: auto; }
      body[data-theme="dark"] .ap-qb-btn.danger { color: #fca5a5; background: rgba(220, 38, 38, 0.2); }

      /* Customer Profile Edit Modal */
      #apProfileModal {
        position: fixed; inset: 0; z-index: 4500; display: none;
        align-items: center; justify-content: center; padding: 16px;
        background: rgba(2, 6, 23, 0.68); backdrop-filter: blur(8px);
      }
      #apProfileModal.open { display: flex; }
      .ap-prof-card {
        width: min(440px, 100%); border-radius: 22px; padding: 22px;
        background: #ffffff; color: #0f172a; border: 1px solid rgba(2, 132, 199, 0.25);
        box-shadow: 0 28px 70px rgba(2, 6, 23, 0.45); font-family: 'Nunito', sans-serif;
      }
      body[data-theme="dark"] .ap-prof-card {
        background: #0b1222; color: #f8fafc; border-color: rgba(56, 189, 248, 0.3);
      }
      .ap-prof-card h3 { font-family: 'Rajdhani', sans-serif; font-size: 24px; margin: 0 0 4px; }
      .ap-prof-field { display: flex; flex-direction: column; gap: 4px; margin-bottom: 11px; }
      .ap-prof-field label { font-size: 12px; font-weight: 800; opacity: .88; }
      .ap-prof-input {
        padding: 10px 12px; border-radius: 11px; border: 1px solid #cbd5e1;
        background: #f8fafc; color: #0f172a; font-size: 13.5px; font-weight: 700; font-family: inherit;
      }
      body[data-theme="dark"] .ap-prof-input {
        background: #111c33; color: #f8fafc; border-color: rgba(148, 163, 184, 0.25);
      }
      .ap-prof-msg { font-size: 12.5px; font-weight: 700; margin-top: 8px; min-height: 18px; }
      .ap-prof-msg.ok { color: #16a34a; }
      .ap-prof-msg.err { color: #dc2626; }
    `;
    document.head.appendChild(st);
  }

  function ensureProfileModal() {
    let modal = document.getElementById('apProfileModal');
    if (modal) return modal;
    modal = document.createElement('div');
    modal.id = 'apProfileModal';
    modal.innerHTML = `
      <div class="ap-prof-card" role="dialog" aria-label="Edit Customer Profile">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
          <div>
            <h3>✏️ Edit My Profile</h3>
            <p style="font-size:12px;opacity:.72;margin:0" id="apProfEmailNote"></p>
          </div>
          <button type="button" id="apProfCloseBtn" aria-label="Close" style="width:32px;height:32px;border-radius:50%;border:1px solid rgba(148,163,184,.35);background:transparent;color:inherit;cursor:pointer;font-weight:800">✕</button>
        </div>
        <form id="apProfForm">
          <div class="ap-prof-field">
            <label for="apProfName">Full Name *</label>
            <input class="ap-prof-input" id="apProfName" type="text" required>
          </div>
          <div class="ap-prof-field">
            <label for="apProfPhone">Phone / WhatsApp Number (Optional)</label>
            <input class="ap-prof-input" id="apProfPhone" type="tel" placeholder="10-digit mobile number">
          </div>
          <details style="margin:8px 0 12px;border:1px dashed rgba(148,163,184,.4);border-radius:12px;padding:9px 11px">
            <summary style="cursor:pointer;font-size:12.5px;font-weight:800">🔒 Change Password (Optional)</summary>
            <div class="ap-prof-field" style="margin-top:9px">
              <label for="apProfCurPw">Current Password</label>
              <input class="ap-prof-input" id="apProfCurPw" type="password" autocomplete="current-password">
            </div>
            <div class="ap-prof-field" style="margin-bottom:2px">
              <label for="apProfNewPw">New Password (8+ chars, letters &amp; numbers)</label>
              <input class="ap-prof-input" id="apProfNewPw" type="password" autocomplete="new-password">
            </div>
          </details>
          <div style="display:flex;gap:8px">
            <button type="submit" style="flex:1;padding:11px;border-radius:11px;border:none;background:linear-gradient(135deg,#0284c7,#0ea5e9);color:#fff;font-weight:800;font-size:13.5px;cursor:pointer;font-family:inherit">💾 Save Profile</button>
            <button type="button" id="apProfCancelBtn" style="padding:11px 15px;border-radius:11px;border:1px solid rgba(148,163,184,.4);background:transparent;color:inherit;font-weight:700;cursor:pointer;font-family:inherit">Cancel</button>
          </div>
          <div class="ap-prof-msg" id="apProfMsg"></div>
        </form>
      </div>
    `;
    document.body.appendChild(modal);
    const close = () => modal.classList.remove('open');
    modal.addEventListener('click', (e) => { if (e.target === modal) close(); });
    document.getElementById('apProfCloseBtn').addEventListener('click', close);
    document.getElementById('apProfCancelBtn').addEventListener('click', close);
    document.getElementById('apProfForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const msg = document.getElementById('apProfMsg');
      msg.className = 'ap-prof-msg';
      msg.textContent = 'Saving…';
      const sess = window.APAuth ? window.APAuth.getSession() : null;
      if (!sess) return;
      const payload = {
        name: document.getElementById('apProfName').value.trim(),
        phone: document.getElementById('apProfPhone').value.trim()
      };
      const curPw = document.getElementById('apProfCurPw').value;
      const newPw = document.getElementById('apProfNewPw').value;
      if (newPw) {
        payload.currentPassword = curPw;
        payload.newPassword = newPw;
      }
      try {
        const headers = { 'Content-Type': 'application/json', ...(window.APAuth.getCsrfHeaders ? window.APAuth.getCsrfHeaders() : {}) };
        if (sess.token) headers.Authorization = `Bearer ${sess.token}`;
        const res = await fetch(`${baseUrl()}/api/auth/me`, {
          method: 'PATCH',
          credentials: 'include',
          headers,
          body: JSON.stringify(payload)
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Unable to update profile');
        if (window.APAuth.setSession) window.APAuth.setSession(data.user, data.token);
        else window.location.reload();
        msg.className = 'ap-prof-msg ok';
        msg.textContent = '✅ Profile updated successfully!';
        document.getElementById('apProfCurPw').value = '';
        document.getElementById('apProfNewPw').value = '';
        setTimeout(() => { close(); renderQuickBar(); }, 650);
      } catch (err) {
        msg.className = 'ap-prof-msg err';
        msg.textContent = `❌ ${err.message}`;
      }
    });
    return modal;
  }

  function openProfileModal() {
    const sess = window.APAuth ? window.APAuth.getSession() : null;
    if (!sess || sess.isAdmin) return;
    const modal = ensureProfileModal();
    document.getElementById('apProfName').value = sess.name || '';
    document.getElementById('apProfPhone').value = sess.phone || '';
    document.getElementById('apProfEmailNote').textContent = `${sess.userId || ''} • ${sess.email || ''}`;
    document.getElementById('apProfMsg').textContent = '';
    modal.classList.add('open');
  }

  function jumpOrGo(rmaHash, focusId) {
    const onRma = window.location.pathname.includes('rma');
    if (onRma) {
      const target = document.getElementById(rmaHash);
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      if (focusId) setTimeout(() => { const f = document.getElementById(focusId); if (f) f.focus(); }, 300);
    } else {
      window.location.href = `./rma.html#${rmaHash}`;
    }
  }

  function renderQuickBar() {
    injectStyles();
    const sess = window.APAuth && window.APAuth.getSession ? window.APAuth.getSession() : null;
    let bar = document.getElementById('apRoleQuickBar');

    if (!sess) {
      if (bar) bar.remove();
      document.body.classList.remove('ap-has-qbar');
      return;
    }

    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'apRoleQuickBar';
      bar.setAttribute('role', 'navigation');
      bar.setAttribute('aria-label', 'Quick Account Shortcuts');
      document.body.appendChild(bar);
    }
    document.body.classList.add('ap-has-qbar');

    if (sess.isAdmin) {
      const isSuper = sess.role === 'superadmin';
      const isSub = sess.role === 'subadmin';
      const badgeCls = isSuper ? 'ap-qb-pill' : 'ap-qb-pill subadmin';
      const badgeTxt = isSuper ? `👑 ${esc(sess.label || 'Super Admin')}` : isSub ? `🧑‍💼 ${esc(sess.label || 'Sub Admin')}` : `👁️ ${esc(sess.label || 'Viewer')}`;
      bar.innerHTML = `
        <span class="${badgeCls}">${badgeTxt}</span>
        <a class="ap-qb-btn" href="./index.html#home">🏠 Home</a>
        <button type="button" class="ap-qb-btn accent" data-qb="dashboard">📊 Dashboard</button>
        <button type="button" class="ap-qb-btn" data-qb="rmas">📦 RMAs</button>
        <button type="button" class="ap-qb-btn" data-qb="enquiries">📩 Enquiries</button>
        <button type="button" class="ap-qb-btn" data-qb="clients-group">👥 Clients Group</button>
        ${(isSuper || isSub) ? '<button type="button" class="ap-qb-btn" data-qb="add-client">➕ Add Client</button>' : ''}
        <a class="ap-qb-btn" href="./clients-details.html">🏢 All Clients</a>
        <button type="button" class="ap-qb-btn" data-qb="templates">🎨 Offer Templates</button>
        ${(isSuper || isSub) ? '<button type="button" class="ap-qb-btn" data-qb="cms">🛠️ Edit Site</button>' : ''}
        ${isSuper ? '<button type="button" class="ap-qb-btn" data-qb="smtp">🔌 SMTP/API</button>' : ''}
        ${isSuper ? '<button type="button" class="ap-qb-btn" data-qb="dns">🌐 DNS</button>' : ''}
        ${isSuper ? '<button type="button" class="ap-qb-btn" data-qb="admins">🔐 Admins</button>' : ''}
        <button type="button" class="ap-qb-btn danger" data-qb="logout">🚪 Logout</button>
      `;
    } else {
      const first = esc((sess.name || 'User').split(' ')[0]);
      bar.innerHTML = `
        <span class="ap-qb-pill customer">👤 ${first}</span>
        <a class="ap-qb-btn" href="./index.html#home">🏠 Home</a>
        <a class="ap-qb-btn accent" href="./rma.html#dashboard">📦 My RMAs</a>
        <a class="ap-qb-btn" href="./rma.html#register">➕ New RMA</a>
        <a class="ap-qb-btn" href="./rma.html#track">🔍 Track RMA</a>
        <a class="ap-qb-btn" href="./clients-details.html">🏢 All Clients</a>
        <button type="button" class="ap-qb-btn" data-qb="profile">✏️ Edit Profile</button>
        <button type="button" class="ap-qb-btn danger" data-qb="logout">🚪 Logout</button>
      `;
    }

    bar.onclick = (e) => {
      const btn = e.target.closest('[data-qb]');
      if (!btn) return;
      const act = btn.getAttribute('data-qb');
      if (act === 'dashboard') {
        const dashBtn = document.querySelector('[data-tab="dashboard"]');
        if (dashBtn) dashBtn.click();
        jumpOrGo('portalAdminView');
      } else if (act === 'rmas') {
        const dashBtn = document.querySelector('[data-tab="dashboard"]');
        if (dashBtn) dashBtn.click();
        jumpOrGo('rma-admin-list');
      } else if (act === 'enquiries') {
        const dashBtn = document.querySelector('[data-tab="dashboard"]');
        if (dashBtn) dashBtn.click();
        jumpOrGo('adminContactsCard');
      } else if (act === 'clients-group') {
        const dashBtn = document.querySelector('[data-tab="dashboard"]');
        if (dashBtn) dashBtn.click();
        jumpOrGo('adminClientsGroupCard');
      } else if (act === 'add-client') {
        const dashBtn = document.querySelector('[data-tab="dashboard"]');
        if (dashBtn) dashBtn.click();
        jumpOrGo('cgAddForm', 'cgName');
      } else if (act === 'templates') {
        const dashBtn = document.querySelector('[data-tab="dashboard"]');
        if (dashBtn) dashBtn.click();
        jumpOrGo('cgTplGallery');
      } else if (act === 'cms') {
        if (window.APSite && window.APSite.openCMS) window.APSite.openCMS('brand');
        else document.getElementById('openCmsFromAdminBtn')?.click();
      } else if (act === 'smtp') {
        if (window.location.pathname.includes('rma')) document.getElementById('openIntegrationsFromAdminBtn')?.click();
        else if (window.APSite && window.APSite.openCMS) window.APSite.openCMS('integrations');
      } else if (act === 'dns') {
        if (window.location.pathname.includes('rma')) document.getElementById('openDomainFromAdminBtn')?.click();
        else if (window.APSite && window.APSite.openCMS) window.APSite.openCMS('domain');
      } else if (act === 'admins') {
        if (window.APSite && window.APSite.openCMS) window.APSite.openCMS('admins');
        else document.getElementById('openAdminsFromAdminBtn')?.click();
      } else if (act === 'profile') {
        openProfileModal();
      } else if (act === 'logout') {
        if (window.APAuth && window.APAuth.clearSession) window.APAuth.clearSession(false);
        renderQuickBar();
      }
    };
  }

  window.APProfile = { open: openProfileModal, refreshBar: renderQuickBar };

  function init() {
    renderQuickBar();
    if (window.APAuth && window.APAuth.onAuthChange) window.APAuth.onAuthChange(renderQuickBar);
    if (window.APAuth && window.APAuth.whenReady) window.APAuth.whenReady().then(renderQuickBar).catch(() => {});
    setTimeout(renderQuickBar, 500);
  }

  if (document.readyState === 'loading') window.addEventListener('DOMContentLoaded', init);
  else init();
})();

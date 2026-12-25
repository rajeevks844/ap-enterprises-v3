/* A.P. Enterprises — Designer Template Gallery, Clients Group, Auto Thank-You Mail & 1-Click Broadcast Hub */
(() => {
  if (!window.location.pathname.includes('rma')) return;

  let allClients = [];
  let counts = { all: 0 };
  let activeGroup = 'all';
  let templates = [];
  let activeTplId = '';
  let siteUrl = window.location.origin;

  const esc = (s) => (window.APAuth ? window.APAuth.esc(s) : String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'));
  const baseUrl = () => (window.APAuth && window.APAuth.getBackendUrl ? window.APAuth.getBackendUrl() : '');
  const reqHeaders = (extra = {}) => {
    const h = { ...extra, ...(window.APAuth && window.APAuth.getCsrfHeaders ? window.APAuth.getCsrfHeaders() : {}) };
    const sess = window.APAuth && window.APAuth.getSession ? window.APAuth.getSession() : null;
    if (sess && sess.token) h.Authorization = `Bearer ${sess.token}`;
    return h;
  };
  const applyTokens = (str, c = {}) => String(str || '')
    .replace(/\{name\}/gi, c.name || 'Valued Client')
    .replace(/\{company\}/gi, c.company || 'your organization');

  const waHref = (phone, text) => {
    const d = String(phone || '').replace(/[^\d]/g, '').slice(-10);
    const target = d.length === 10 ? `91${d}` : '';
    return target
      ? `https://wa.me/${target}?text=${encodeURIComponent(text)}`
      : `https://wa.me/?text=${encodeURIComponent(text)}`;
  };

  function injectStyles() {
    if (document.getElementById('apCgStyles')) return;
    const st = document.createElement('style');
    st.id = 'apCgStyles';
    st.textContent = `
      #cgTplGallery {
        display: grid; grid-template-columns: repeat(auto-fill, minmax(185px, 1fr));
        gap: 10px; margin-bottom: 14px;
      }
      .cg-tpl-card {
        position: relative; text-align: left; border-radius: 14px; overflow: hidden;
        cursor: pointer; border: 2px solid transparent; padding: 0; font-family: inherit;
        background: var(--panel); color: #fff; box-shadow: 0 8px 20px rgba(2, 6, 23, .14);
        transition: transform .18s ease, box-shadow .18s ease, border-color .18s ease;
      }
      .cg-tpl-card:hover { transform: translateY(-3px); box-shadow: 0 12px 26px rgba(2, 6, 23, .24); }
      .cg-tpl-card.active { border-color: #38bdf8; box-shadow: 0 0 0 3px rgba(56, 189, 248, .28), 0 14px 30px rgba(2, 6, 23, .3); }
      .cg-tpl-top { padding: 12px 12px 10px; min-height: 78px; display: flex; flex-direction: column; justify-content: space-between; }
      .cg-tpl-badge {
        align-self: flex-start; font-size: 9px; font-weight: 800; letter-spacing: .9px;
        text-transform: uppercase; padding: 2px 7px; border-radius: 999px;
        background: rgba(255, 255, 255, .22); border: 1px solid rgba(255, 255, 255, .35);
      }
      .cg-tpl-title { font-size: 13px; font-weight: 800; line-height: 1.25; margin-top: 6px; color: #fff; }
      .cg-tpl-foot {
        padding: 7px 11px; background: var(--panel); color: var(--heading);
        font-size: 10.5px; font-weight: 800; border-top: 1px solid var(--border);
        display: flex; justify-content: space-between; align-items: center; gap: 4px;
      }
      .cg-composer-split { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.05fr); gap: 14px; align-items: start; }
      @media (max-width: 900px) { .cg-composer-split { grid-template-columns: 1fr; } }
      .cg-preview-shell {
        border: 1px solid var(--border); border-radius: 14px; overflow: hidden; background: #eef2f7;
        box-shadow: inset 0 1px 0 rgba(255, 255, 255, .4);
      }
      .cg-preview-bar {
        display: flex; align-items: center; justify-content: space-between; padding: 8px 12px;
        background: #0f172a; color: #e2e8f0; font-size: 11px; font-weight: 800;
      }
      #cgEmailPreviewFrame { width: 100%; height: 420px; border: 0; display: block; background: #eef2f7; }
    `;
    document.head.appendChild(st);
  }

  function ensureCard() {
    injectStyles();
    const adminView = document.getElementById('portalAdminView');
    if (!adminView || document.getElementById('adminClientsGroupCard')) return null;

    const card = document.createElement('div');
    card.className = 'rma-card';
    card.id = 'adminClientsGroupCard';
    card.style.marginTop = '18px';
    card.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;margin-bottom:14px">
        <div>
          <h3 style="margin:0">👥 Clients Group, Thank-You Mail &amp; Designer Broadcast Hub</h3>
          <p style="font-size:12.5px;color:var(--gray);margin-top:2px">Team members can add new clients (auto branded “Thank You for Visiting” mail!), browse 10 designer Offer/Festival email cards with live preview, and share on Email &amp; WhatsApp in 1 click.</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="btn-sm btn-edit" id="cgSyncBtn">🔄 Sync Existing Clients</button>
          <button type="button" class="btn-sm btn-edit" id="cgRefreshBtn">↻ Refresh</button>
        </div>
      </div>

      <!-- Add New Client Form -->
      <form id="cgAddForm" style="background:var(--panel-soft);border:1px solid var(--border);border-radius:14px;padding:14px;margin-bottom:18px">
        <div style="font-weight:800;font-size:13.5px;margin-bottom:10px">➕ Add New Client (Team Entry — Auto Thank-You Mail)</div>
        <div class="rma-form-grid" style="grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:9px">
          <input class="rma-input" id="cgName" type="text" placeholder="Client Full Name *" required>
          <input class="rma-input" id="cgCompany" type="text" placeholder="Company / Organization">
          <input class="rma-input" id="cgEmail" type="email" placeholder="Client Email (for auto Thank-You)">
          <input class="rma-input" id="cgPhone" type="tel" placeholder="10-digit WhatsApp / Phone">
          <select class="rma-input" id="cgGroup">
            <option value="new">Group: New Client</option>
            <option value="amc">Group: AMC / CAMC</option>
            <option value="corporate">Group: Corporate</option>
            <option value="vip">Group: VIP</option>
            <option value="general">Group: General</option>
          </select>
          <input class="rma-input" id="cgNotes" type="text" placeholder="Requirement / Notes">
        </div>
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-top:10px">
          <label style="font-size:12.5px;font-weight:700;display:flex;align-items:center;gap:6px;cursor:pointer">
            <input type="checkbox" id="cgSendThankYou" checked>
            Send designer <strong>“Thank You for Visiting A.P. Enterprises”</strong> email immediately on save
          </label>
          <button type="submit" class="rma-submit" style="margin-top:0;padding:9px 16px;font-size:13px">💾 Save Client &amp; Send Mail</button>
        </div>
        <div class="rma-msg" id="cgAddMsg"></div>
      </form>

      <!-- Designer 10 Offer & Festival Template Gallery + Live Preview Composer -->
      <div style="background:var(--panel-soft);border:1px solid var(--border);border-radius:16px;padding:16px;margin-bottom:18px">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px">
          <strong style="font-size:14.5px">🎨 10 Designer Offer &amp; Festival Email Templates</strong>
          <span style="font-size:11.5px;color:var(--gray)">Click any card to preview live HTML email • Tokens: <code>{name}</code> <code>{company}</code></span>
        </div>
        <div id="cgTplGallery"></div>
        <div class="cg-composer-split">
          <div style="display:grid;gap:9px">
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <select class="rma-input" id="cgBroadcastGroup" style="max-width:220px">
                <option value="all">Send To: ALL Clients</option>
                <option value="new">Send To: New Clients Only</option>
                <option value="amc">Send To: AMC / CAMC</option>
                <option value="corporate">Send To: Corporate</option>
                <option value="vip">Send To: VIP</option>
                <option value="general">Send To: General</option>
              </select>
              <input class="rma-input" id="cgBroadcastSubject" type="text" placeholder="Email Subject" style="flex:1;min-width:190px">
            </div>
            <textarea class="rma-input" id="cgBroadcastBody" rows="6" placeholder="Message body (supports {name}, {company})…"></textarea>
            <input class="rma-input" id="cgBroadcastWp" type="text" placeholder="WhatsApp share text">
            <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
              <button type="button" class="rma-submit" id="cgSendBroadcastBtn" style="margin-top:0;padding:10px 16px;font-size:13px">📨 Send 1-Click Broadcast Mail</button>
              <a id="cgShareWpGroupBtn" class="btn-sm" target="_blank" rel="noopener noreferrer" style="background:#16a34a;color:#fff;padding:10px 14px;font-size:12.5px;text-decoration:none">💬 Share on WhatsApp</a>
              <button type="button" class="btn-sm btn-edit" id="cgCopyMsgBtn" style="padding:10px 14px;font-size:12.5px">📋 Copy Text</button>
            </div>
            <div class="rma-msg" id="cgBroadcastMsg"></div>
          </div>
          <div class="cg-preview-shell">
            <div class="cg-preview-bar">
              <span>📧 Live Designer Email Preview</span>
              <span id="cgPreviewLabel" style="color:#38bdf8">Template</span>
            </div>
            <iframe id="cgEmailPreviewFrame" title="Email Template Preview" sandbox="allow-same-origin"></iframe>
          </div>
        </div>
      </div>

      <!-- Group Filter Tabs + Client List -->
      <div id="cgGroupTabs" style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px"></div>
      <div id="cgClientsList"><p style="font-size:13px;color:var(--gray)">Loading clients group…</p></div>
    `;

    const contactsCard = document.getElementById('adminContactsCard');
    if (contactsCard && contactsCard.parentNode === adminView) {
      contactsCard.insertAdjacentElement('afterend', card);
    } else {
      adminView.appendChild(card);
    }

    bindEvents();
    return card;
  }

  function renderTemplates() {
    const box = document.getElementById('cgTplGallery');
    if (!box) return;
    box.innerHTML = templates.map((t) => {
      const active = t.id === activeTplId;
      const grad = t.gradCss || 'linear-gradient(135deg,#0f172a,#0284c7)';
      return `
        <button type="button" class="cg-tpl-card${active ? ' active' : ''}" data-tpl-id="${esc(t.id)}">
          <div class="cg-tpl-top" style="background:${esc(grad)}">
            <span class="cg-tpl-badge">${esc(t.badge || t.category || 'TEMPLATE')}</span>
            <div class="cg-tpl-title">${esc(t.title)}</div>
          </div>
          <div class="cg-tpl-foot">
            <span>${esc(t.category || 'Share')}</span>
            <span style="color:${active ? '#0284c7' : 'var(--gray)'}">${active ? '✓ Selected' : 'Preview →'}</span>
          </div>
        </button>
      `;
    }).join('');
    updateWpShareLink();
  }

  function updatePreview(tpl) {
    const frame = document.getElementById('cgEmailPreviewFrame');
    const lbl = document.getElementById('cgPreviewLabel');
    if (!frame || !tpl) return;
    if (lbl) lbl.textContent = tpl.badge || tpl.category || 'Email';
    frame.srcdoc = tpl.previewHtml || '';
  }

  function selectTemplate(id) {
    const t = templates.find((x) => x.id === id);
    if (!t) return;
    activeTplId = t.id;
    document.getElementById('cgBroadcastSubject').value = t.subject;
    document.getElementById('cgBroadcastBody').value = t.body;
    document.getElementById('cgBroadcastWp').value = t.whatsappText;
    updatePreview(t);
    renderTemplates();
  }

  function updateWpShareLink() {
    const btn = document.getElementById('cgShareWpGroupBtn');
    const wpEl = document.getElementById('cgBroadcastWp');
    if (!btn || !wpEl) return;
    const msg = applyTokens(wpEl.value || document.getElementById('cgBroadcastBody').value || '', { name: 'Sir/Ma’am', company: 'your team' });
    btn.href = `https://wa.me/?text=${encodeURIComponent(msg + (msg.includes(siteUrl) ? '' : `\n🌐 ${siteUrl}`))}`;
  }

  function renderGroupTabs() {
    const box = document.getElementById('cgGroupTabs');
    if (!box) return;
    const tabs = [
      { id: 'all', label: 'All' },
      { id: 'new', label: 'New' },
      { id: 'amc', label: 'AMC' },
      { id: 'corporate', label: 'Corporate' },
      { id: 'vip', label: 'VIP' },
      { id: 'general', label: 'General' }
    ];
    box.innerHTML = tabs.map((tb) => {
      const act = activeGroup === tb.id;
      const cnt = counts[tb.id] || 0;
      return `<button type="button" data-cg-tab="${tb.id}" style="padding:5px 11px;border-radius:999px;font-size:11.5px;font-weight:800;cursor:pointer;font-family:inherit;border:1px solid ${act ? '#c83228' : 'var(--border)'};background:${act ? '#c83228' : 'var(--panel)'};color:${act ? '#fff' : 'var(--heading)'}">${tb.label} (${cnt})</button>`;
    }).join('');
  }

  function renderClients() {
    const box = document.getElementById('cgClientsList');
    if (!box) return;
    const sess = window.APAuth ? window.APAuth.getSession() : null;
    const canEdit = sess && (sess.role === 'superadmin' || sess.role === 'subadmin');
    const wpDraft = (document.getElementById('cgBroadcastWp') && document.getElementById('cgBroadcastWp').value) || 'Hello {name}! Greetings from A.P. Enterprises.';
    const subjDraft = (document.getElementById('cgBroadcastSubject') && document.getElementById('cgBroadcastSubject').value) || 'Update from A.P. Enterprises';

    if (!allClients.length) {
      box.innerHTML = '<p style="font-size:13px;color:var(--gray)">No clients in this group yet. Add a client above or click <strong>Sync Existing Clients</strong>.</p>';
      return;
    }

    box.innerHTML = allClients.map((c) => {
      const wpMsg = applyTokens(wpDraft, c);
      const mailSubj = applyTokens(subjDraft, c);
      return `
        <div class="rma-list-item">
          <div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:3px">
              <span class="rli-id">${esc(c.name)}</span>
              ${c.company ? `<span style="font-size:11.5px;color:var(--blue);font-weight:700">${esc(c.company)}</span>` : ''}
              <span style="font-size:10px;padding:2px 8px;border-radius:999px;background:rgba(2,132,199,.14);color:var(--blue);font-weight:800;text-transform:uppercase">${esc(c.group_tag || 'new')}</span>
              ${c.thank_you_sent ? '<span style="font-size:10.5px;color:var(--green);font-weight:700">✓ Thank-You Sent</span>' : ''}
            </div>
            <div class="rli-customer">✉️ ${esc(c.email || '—')} &bull; 📞 ${esc(c.phone || '—')} &bull; ${esc(c.created_at || '')}</div>
            ${c.notes ? `<div class="rli-device" style="font-size:12px;opacity:.85">${esc(c.notes)}</div>` : ''}
          </div>
          <div class="rli-actions">
            ${c.phone ? `<a class="btn-sm" style="background:#16a34a;color:#fff;text-decoration:none" target="_blank" rel="noopener noreferrer" href="${esc(waHref(c.phone, wpMsg))}">💬 WP</a>` : ''}
            ${c.email && canEdit ? `<button type="button" class="btn-sm" style="background:#0284c7;color:#fff" data-cg-mail-one="${c.id}" title="Send designer email to ${esc(c.email)}">✉️ Mail</button>` : (c.email ? `<a class="btn-sm" style="background:#0284c7;color:#fff;text-decoration:none" href="mailto:${esc(c.email)}?subject=${encodeURIComponent(mailSubj)}">✉️ Mail</a>` : '')}
            ${canEdit ? `<button type="button" class="btn-sm btn-delete" data-cg-del="${c.id}" title="Remove client">🗑️</button>` : ''}
          </div>
        </div>
      `;
    }).join('');
  }

  async function loadTemplates() {
    try {
      const res = await fetch(`${baseUrl()}/api/share-templates`, { credentials: 'include', headers: reqHeaders() });
      if (!res.ok) return;
      const data = await res.json();
      templates = Array.isArray(data.templates) ? data.templates : [];
      if (data.siteUrl) siteUrl = data.siteUrl;
      if (templates.length && !activeTplId) selectTemplate(templates[0].id);
      else renderTemplates();
    } catch {}
  }

  async function loadClients(group = activeGroup) {
    activeGroup = group;
    const sess = window.APAuth ? window.APAuth.getSession() : null;
    if (!sess || !sess.isAdmin) return;
    try {
      const res = await fetch(`${baseUrl()}/api/clients?group=${encodeURIComponent(group)}`, {
        credentials: 'include',
        headers: reqHeaders()
      });
      if (!res.ok) return;
      const data = await res.json();
      allClients = Array.isArray(data.clients) ? data.clients : [];
      counts = data.counts || { all: allClients.length };
      renderGroupTabs();
      renderClients();
    } catch {}
  }

  function bindEvents() {
    document.getElementById('cgRefreshBtn').addEventListener('click', () => loadClients(activeGroup));
    document.getElementById('cgSyncBtn').addEventListener('click', async () => {
      const msg = document.getElementById('cgBroadcastMsg');
      msg.className = 'rma-msg';
      const res = await fetch(`${baseUrl()}/api/clients/sync-existing`, { method: 'POST', credentials: 'include', headers: reqHeaders() });
      const data = await res.json().catch(() => ({}));
      msg.className = res.ok ? 'rma-msg success' : 'rma-msg error';
      msg.textContent = res.ok ? `✅ ${data.message}` : `❌ ${data.error || 'Sync failed'}`;
      if (res.ok) loadClients('all');
    });

    document.getElementById('cgAddForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const msg = document.getElementById('cgAddMsg');
      msg.className = 'rma-msg';
      const payload = {
        name: document.getElementById('cgName').value.trim(),
        company: document.getElementById('cgCompany').value.trim(),
        email: document.getElementById('cgEmail').value.trim(),
        phone: document.getElementById('cgPhone').value.trim(),
        groupTag: document.getElementById('cgGroup').value,
        notes: document.getElementById('cgNotes').value.trim(),
        sendThankYou: document.getElementById('cgSendThankYou').checked
      };
      try {
        const res = await fetch(`${baseUrl()}/api/clients`, {
          method: 'POST',
          credentials: 'include',
          headers: reqHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify(payload)
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Failed to add client');
        msg.className = 'rma-msg success';
        msg.textContent = data.thankYouSent
          ? `✅ Client saved & designer “Thank You for Visiting” email sent to ${payload.email}!`
          : `✅ Client saved.${data.mailError ? ' (Mail skipped: ' + data.mailError + ')' : ''}`;
        document.getElementById('cgAddForm').reset();
        document.getElementById('cgSendThankYou').checked = true;
        loadClients(activeGroup);
      } catch (err) {
        msg.className = 'rma-msg error';
        msg.textContent = `❌ ${err.message}`;
      }
    });

    document.getElementById('cgTplGallery').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-tpl-id]');
      if (btn) selectTemplate(btn.getAttribute('data-tpl-id'));
    });
    document.getElementById('cgGroupTabs').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-cg-tab]');
      if (btn) loadClients(btn.getAttribute('data-cg-tab'));
    });
    document.getElementById('cgBroadcastWp').addEventListener('input', updateWpShareLink);
    document.getElementById('cgBroadcastBody').addEventListener('input', updateWpShareLink);

    document.getElementById('cgCopyMsgBtn').addEventListener('click', async () => {
      const text = document.getElementById('cgBroadcastWp').value || document.getElementById('cgBroadcastBody').value;
      const msg = document.getElementById('cgBroadcastMsg');
      try {
        await navigator.clipboard.writeText(applyTokens(text, { name: 'Sir/Ma’am', company: 'your organization' }));
        msg.className = 'rma-msg success';
        msg.textContent = '✅ Share text copied! Paste anywhere on WhatsApp / Telegram / Mail.';
      } catch {
        msg.className = 'rma-msg error';
        msg.textContent = 'Copy manually from the box above.';
      }
    });

    document.getElementById('cgSendBroadcastBtn').addEventListener('click', async () => {
      const msg = document.getElementById('cgBroadcastMsg');
      const group = document.getElementById('cgBroadcastGroup').value;
      const subject = document.getElementById('cgBroadcastSubject').value.trim();
      const body = document.getElementById('cgBroadcastBody').value.trim();
      if (!subject || !body) {
        msg.className = 'rma-msg error';
        msg.textContent = 'Select a template or enter Subject & Message first.';
        return;
      }
      if (!confirm(`Send designer email to ALL clients in group "${group.toUpperCase()}"?`)) return;
      msg.className = 'rma-msg';
      msg.textContent = '⏳ Sending designer emails… please wait.';
      try {
        const res = await fetch(`${baseUrl()}/api/clients/broadcast`, {
          method: 'POST',
          credentials: 'include',
          headers: reqHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({ group, subject, body, templateId: activeTplId })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Broadcast failed');
        msg.className = 'rma-msg success';
        msg.textContent = `✅ ${data.message}`;
      } catch (err) {
        msg.className = 'rma-msg error';
        msg.textContent = `❌ ${err.message}`;
      }
    });

    document.getElementById('cgClientsList').addEventListener('click', async (e) => {
      const mailBtn = e.target.closest('[data-cg-mail-one]');
      if (mailBtn) {
        const cid = Number(mailBtn.getAttribute('data-cg-mail-one'));
        const msg = document.getElementById('cgBroadcastMsg');
        const subject = document.getElementById('cgBroadcastSubject').value.trim();
        const body = document.getElementById('cgBroadcastBody').value.trim();
        if (!subject || !body) {
          msg.className = 'rma-msg error';
          msg.textContent = 'Select a template above before sending.';
          return;
        }
        mailBtn.disabled = true;
        try {
          const res = await fetch(`${baseUrl()}/api/clients/broadcast`, {
            method: 'POST',
            credentials: 'include',
            headers: reqHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify({ clientIds: [cid], subject, body, templateId: activeTplId })
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(data.error || 'Failed');
          msg.className = 'rma-msg success';
          msg.textContent = `✅ ${data.message}`;
        } catch (err) {
          msg.className = 'rma-msg error';
          msg.textContent = `❌ ${err.message}`;
        } finally {
          mailBtn.disabled = false;
        }
        return;
      }

      const delBtn = e.target.closest('[data-cg-del]');
      if (delBtn) {
        const cid = delBtn.getAttribute('data-cg-del');
        if (!confirm('Remove this client from the group?')) return;
        const res = await fetch(`${baseUrl()}/api/clients/${cid}`, { method: 'DELETE', credentials: 'include', headers: reqHeaders() });
        if (res.ok) loadClients(activeGroup);
      }
    });
  }

  function tryInit() {
    const adminView = document.getElementById('portalAdminView');
    if (!adminView) return;
    const maybeLoad = () => {
      const sess = window.APAuth && window.APAuth.getSession ? window.APAuth.getSession() : null;
      if (sess && sess.isAdmin && adminView.style.display !== 'none') {
        const first = !document.getElementById('adminClientsGroupCard');
        ensureCard();
        if (first || !templates.length) {
          loadTemplates();
          loadClients(activeGroup);
        }
      }
    };
    const obs = new MutationObserver(maybeLoad);
    obs.observe(adminView, { attributes: true, attributeFilter: ['style'] });
    if (window.APAuth && window.APAuth.whenReady) {
      window.APAuth.whenReady().then(maybeLoad).catch(() => {});
    }
    setTimeout(maybeLoad, 400);
  }

  if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', tryInit);
  } else {
    tryInit();
  }
})();

/* ══════════════════════════════════════════════════════════════════
   A.P. ENTERPRISES — 9 TRANSITIONS ENHANCER (Vanilla JS, Zero Deps)
   1. Growing card      6. Soft shake
   2. Shrinking title   7. Tab glide
   3. Drawn underline   8. Grey shapes (skeletons)
   4. Button to tick    9. Page slide
   5. Gallery stretch
   ══════════════════════════════════════════════════════════════════ */
(() => {
  const reducedMotion = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ── 1. GROWING CARD — Tap/click card to smoothly expand detail view ── */
  let growOverlay = null;
  function ensureGrowModal() {
    if (growOverlay) return growOverlay;
    growOverlay = document.createElement('div');
    growOverlay.className = 'ap-grow-overlay';
    growOverlay.setAttribute('role', 'dialog');
    growOverlay.setAttribute('aria-modal', 'true');
    growOverlay.innerHTML = `
      <div class="ap-grow-dialog">
        <button type="button" class="ap-grow-close" aria-label="Close detail view">&times;</button>
        <div class="ap-grow-title" style="font-size:20px;font-weight:800;padding-right:34px"></div>
        <div class="ap-grow-body"></div>
      </div>`;
    const close = () => growOverlay.classList.remove('is-open');
    growOverlay.addEventListener('click', (e) => { if (e.target === growOverlay) close(); });
    growOverlay.querySelector('.ap-grow-close').addEventListener('click', close);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
    document.body.appendChild(growOverlay);
    return growOverlay;
  }

  function bindGrowingCards() {
    document.querySelectorAll('.service-card, .offer-card, .about-card, .why-card').forEach((c) => {
      c.classList.add('ap-grow-hint');
    });
    document.addEventListener('click', (e) => {
      const card = e.target.closest('.service-card, .offer-card, .about-card, .why-card');
      if (!card || e.target.closest('a, button, input, select, textarea')) return;
      const modal = ensureGrowModal();
      const title = card.querySelector('h3, h4, .sc-name')?.textContent?.trim() || 'Details';
      const sub = card.querySelector('.sc-sub, .oc-head p')?.textContent?.trim() || '';
      const paras = [...card.querySelectorAll('p')].map((p) => p.textContent.trim()).filter(Boolean);
      const items = [...card.querySelectorAll('.offer-item')].map((li) => li.textContent.trim()).filter(Boolean);
      modal.querySelector('.ap-grow-title').textContent = title;
      let html = '';
      if (sub && !paras.includes(sub)) html += `<p style="font-weight:700;margin-bottom:8px">${sub.replace(/</g, '&lt;')}</p>`;
      paras.forEach((t) => { html += `<p style="margin-bottom:8px">${t.replace(/</g, '&lt;')}</p>`; });
      if (items.length) html += `<ul>${items.map((x) => `<li>${x.replace(/</g, '&lt;')}</li>`).join('')}</ul>`;
      if (!html) html = '<p>Available from A.P. Enterprises, Nehru Place. Call +91 98913 75767 for details.</p>';
      modal.querySelector('.ap-grow-body').innerHTML = html;
      modal.classList.add('is-open');
    });
  }

  /* ── 2. SHRINKING HEADLINE — Hero title settles into header bar on scroll ── */
  function bindShrinkingHeadline() {
    const heroTitle = document.querySelector('#home .hero-title');
    if (!heroTitle || reducedMotion()) return;
    const chip = document.createElement('div');
    chip.className = 'ap-shrunk-title';
    chip.textContent = heroTitle.textContent.trim();
    chip.setAttribute('aria-hidden', 'true');
    document.body.appendChild(chip);

    let ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        ticking = false;
        const rect = heroTitle.getBoundingClientRect();
        chip.classList.toggle('is-settled', rect.bottom < 72);
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  /* ── 3. DRAWN UNDERLINE — Tap pulse support on mobile ── */
  function bindMobileUnderlineTap() {
    document.addEventListener('touchstart', (e) => {
      const a = e.target.closest('.nav-links a, .footer-links a, .ft-nav-grid a, .ma-text a, .ci-text a');
      if (!a) return;
      a.classList.add('ap-link-tapped');
      setTimeout(() => a.classList.remove('ap-link-tapped'), 380);
    }, { passive: true });
  }

  /* ── 4. BUTTON TO TICK & 6. SOFT SHAKE — Observe form feedback messages ── */
  function attachTickToButton(btn) {
    if (!btn || btn.dataset.apTickReady) return;
    btn.dataset.apTickReady = '1';
    btn.classList.add('ap-btn-tick-wrap');
    const badge = document.createElement('span');
    badge.className = 'ap-tick-badge';
    badge.innerHTML = `<svg class="ap-tick-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 13l4 4L19 7"/></svg>Done`;
    btn.appendChild(badge);
  }

  function triggerShake(el) {
    if (!el || reducedMotion()) return;
    el.classList.remove('ap-shake');
    void el.offsetWidth;
    el.classList.add('ap-shake');
    setTimeout(() => el.classList.remove('ap-shake'), 450);
  }

  function bindFormFeedback() {
    document.querySelectorAll('.form-submit, .sr-btn, .rma-submit').forEach(attachTickToButton);
    const msgEls = document.querySelectorAll('#cf-msg, #sr-msg, .form-msg, .sr-msg, .pg-msg');
    if (!msgEls.length || !('MutationObserver' in window)) return;

    msgEls.forEach((msg) => {
      const obs = new MutationObserver(() => {
        const cls = msg.className || '';
        const box = msg.closest('.contact-form-box, .service-request-box, .rma-card, .pg-card, form') || msg.parentElement;
        if (/\b(success|ok)\b/.test(cls) && msg.textContent.trim()) {
          const btn = box?.querySelector('.form-submit, .sr-btn, .rma-submit');
          if (btn) {
            attachTickToButton(btn);
            btn.classList.add('is-tick');
            setTimeout(() => btn.classList.remove('is-tick'), 1800);
          }
        } else if (/\b(error|err)\b/.test(cls) && msg.textContent.trim()) {
          triggerShake(box);
        }
      });
      obs.observe(msg, { attributes: true, attributeFilter: ['class', 'style'], childList: true });
    });
  }

  /* ── 5. GALLERY STRETCH — Tap support on touch devices ── */
  function bindGalleryTap() {
    document.querySelectorAll('.clients-grid, .brands-track, .testimonials-grid').forEach((grid) => {
      grid.addEventListener('touchstart', (e) => {
        const item = e.target.closest(':scope > *');
        if (!item) return;
        grid.classList.add('ap-gallery-active');
        grid.querySelectorAll('.ap-gallery-focus').forEach((el) => el.classList.remove('ap-gallery-focus'));
        item.classList.add('ap-gallery-focus');
        clearTimeout(grid._apGalTimer);
        grid._apGalTimer = setTimeout(() => {
          grid.classList.remove('ap-gallery-active');
          item.classList.remove('ap-gallery-focus');
        }, 650);
      }, { passive: true });
    });
  }

  /* ── 7. TAB GLIDE — Smooth sliding pill across tab strips ── */
  function initTabGlide() {
    const hosts = document.querySelectorAll('.rma-tabs, .ap-auth-tabs, .ap-cms-tabs, .top-tabs');
    hosts.forEach((host) => {
      if (host.dataset.apGlide) return;
      host.dataset.apGlide = '1';
      host.classList.add('ap-tab-glide-host');
      const pill = document.createElement('span');
      pill.className = 'ap-tab-glide-pill';
      pill.setAttribute('aria-hidden', 'true');
      host.prepend(pill);

      const moveToActive = () => {
        const active = host.querySelector('.active');
        if (!active) { pill.style.opacity = '0'; return; }
        const hRect = host.getBoundingClientRect();
        const aRect = active.getBoundingClientRect();
        if (!aRect.width) return;
        const x = (aRect.left - hRect.left) + host.scrollLeft;
        const scale = aRect.width / 100;
        pill.style.opacity = '1';
        pill.style.height = `${aRect.height}px`;
        pill.style.transform = `translate3d(${x.toFixed(1)}px, ${(aRect.top - hRect.top).toFixed(1)}px, 0) scaleX(${scale.toFixed(4)})`;
      };

      host.addEventListener('click', (e) => {
        if (e.target.closest('button, a')) requestAnimationFrame(moveToActive);
      });
      window.addEventListener('resize', moveToActive, { passive: true });
      requestAnimationFrame(moveToActive);
    });
  }

  /* ── 8. GREY SHAPES — Skeleton placeholders while grids are empty ── */
  function injectSkeletons() {
    const targets = [
      { id: 'servicesGrid', count: 6 },
      { id: 'clientsGrid', count: 4 },
      { id: 'testimonialsGrid', count: 3 },
      { id: 'clientDirectoryGrid', count: 4 }
    ];
    targets.forEach(({ id, count }) => {
      const el = document.getElementById(id);
      if (!el || el.children.length > 0) return;
      el.innerHTML = Array.from({ length: count }, () =>
        `<div class="ap-skeleton-card" aria-hidden="true"><div class="ap-skeleton-line mid"></div><div class="ap-skeleton-line short"></div></div>`
      ).join('');
    });
  }

  /* ── 9. PAGE SLIDE — Slide target section/tab gently from the side ── */
  function slideIn(el) {
    if (!el || reducedMotion()) return;
    el.classList.remove('ap-slide-in');
    void el.offsetWidth;
    el.classList.add('ap-slide-in');
    setTimeout(() => el.classList.remove('ap-slide-in'), 420);
  }

  function bindPageSlide() {
    document.addEventListener('click', (e) => {
      const anchor = e.target.closest('a[href^="#"]');
      if (anchor) {
        const id = anchor.getAttribute('href').slice(1);
        const sec = id ? document.getElementById(id) : null;
        if (sec) slideIn(sec);
      }
      const tabBtn = e.target.closest('.rma-tab, [data-mt], [data-tab]');
      if (tabBtn) {
        setTimeout(() => {
          const panel = document.querySelector('.pane.active, .tab-panel.active, .rma-panel.active');
          if (panel) slideIn(panel);
        }, 16);
      }
    });
  }

  /* ── 10. PHONE SIDE NAVIGATION DRAWER WITH OVERLAY ── */
  function initMobileSideDrawer() {
    const mm = document.querySelector('.mobile-menu');
    if (!mm || mm.dataset.apDrawerReady) return;
    mm.dataset.apDrawerReady = '1';

    const overlay = document.createElement('div');
    overlay.className = 'ap-drawer-overlay';
    overlay.setAttribute('aria-hidden', 'true');
    document.body.appendChild(overlay);

    const head = document.createElement('div');
    head.className = 'ap-drawer-head';
    head.textContent = 'Navigation';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'ap-drawer-close';
    closeBtn.setAttribute('aria-label', 'Close menu');
    closeBtn.innerHTML = '&times;';
    mm.prepend(closeBtn);
    mm.prepend(head);

    // Dark / Light mode toggle inside the mobile side navbar
    const themeBtn = document.createElement('button');
    themeBtn.type = 'button';
    themeBtn.className = 'ap-drawer-theme-btn';
    const syncThemeLabel = () => {
      const dark = document.body.getAttribute('data-theme') === 'dark';
      themeBtn.innerHTML = `<span>${dark ? '🌙 Dark Mode' : '☀️ Light Mode'}</span><span style="opacity:.75;font-size:11.5px">${dark ? 'Switch to Light' : 'Switch to Dark'}</span>`;
    };
    themeBtn.addEventListener('click', () => {
      const next = document.body.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      document.body.setAttribute('data-theme', next);
      try { localStorage.setItem('ap_theme', next); } catch {}
      const topToggle = document.getElementById('themeToggle');
      if (topToggle && topToggle.textContent.trim().length <= 2) topToggle.textContent = next === 'dark' ? '☀️' : '🌙';
      else if (topToggle) topToggle.textContent = next === 'dark' ? '☀️ Light' : '🌙 Dark';
      syncThemeLabel();
    });
    mm.appendChild(themeBtn);
    syncThemeLabel();

    const closeDrawer = () => {
      mm.classList.remove('open');
      const hb = document.querySelector('.hamburger');
      if (hb) {
        hb.classList.remove('open');
        hb.setAttribute('aria-expanded', 'false');
      }
      sync();
    };

    const sync = () => {
      const isOpen = mm.classList.contains('open');
      overlay.classList.toggle('is-open', isOpen);
      document.body.classList.toggle('ap-drawer-open', isOpen);
      if (isOpen) syncThemeLabel();
    };

    overlay.addEventListener('click', closeDrawer);
    closeBtn.addEventListener('click', closeDrawer);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && mm.classList.contains('open')) closeDrawer();
    });
    window.addEventListener('resize', () => {
      if (window.innerWidth > 1024 && mm.classList.contains('open')) closeDrawer();
    }, { passive: true });

    if ('MutationObserver' in window) {
      new MutationObserver(sync).observe(mm, { attributes: true, attributeFilter: ['class'] });
    }
    sync();
  }

  /* ── Active Page Highlight (desktop & mobile drawer) ── */
  function highlightActiveNav() {
    const curPath = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
    const curHash = location.hash.toLowerCase();
    document.querySelectorAll('.nav-links a[href], .mobile-menu a[href]').forEach((a) => {
      const href = a.getAttribute('href') || '';
      if (!href || href.startsWith('http') || href.startsWith('tel:') || href.startsWith('mailto:')) return;
      try {
        const u = new URL(href, location.href);
        const linkPath = (u.pathname.split('/').pop() || 'index.html').toLowerCase();
        const linkHash = u.hash.toLowerCase();
        const isCurrent = linkPath === curPath && (!linkHash || linkHash === curHash || (curPath === 'index.html' && !curHash && linkHash === '#home'));
        if (isCurrent) {
          a.classList.add('nav-active');
          a.setAttribute('aria-current', 'page');
        } else if (linkPath !== curPath) {
          a.classList.remove('nav-active');
          a.removeAttribute('aria-current');
        }
      } catch {}
    });
  }
  window.addEventListener('hashchange', highlightActiveNav);

  /* ── Cookie Consent Banner (honest, transparent, user-controlled) ── */
  function initCookieConsent() {
    const KEY = 'ap_cookie_consent_v1';
    try { if (localStorage.getItem(KEY)) return; } catch {}
    if (document.getElementById('apCookieBanner')) return;

    const banner = document.createElement('div');
    banner.id = 'apCookieBanner';
    banner.className = 'ap-cookie-banner';
    banner.setAttribute('role', 'dialog');
    banner.setAttribute('aria-label', 'Cookie preferences');
    banner.innerHTML = `
      <div><strong>Cookie Preferences</strong> — We use cookies to keep login sessions working, remember your theme/settings, and improve site performance. Choose what you allow below.</div>
      <div class="ap-cookie-prefs" id="apCookiePrefs">
        <label><input type="checkbox" checked disabled> Essential cookies (login, security, CSRF) — always required</label>
        <label><input type="checkbox" id="apCkPref" checked> Preferences (dark/light mode, saved filters)</label>
        <label><input type="checkbox" id="apCkAna" checked> Analytics (anonymous page usage counts)</label>
      </div>
      <div class="ap-cookie-actions">
        <button type="button" class="ap-cookie-btn primary" id="apCkAcceptAll">Accept All</button>
        <button type="button" class="ap-cookie-btn" id="apCkEssential">Essential Only</button>
        <button type="button" class="ap-cookie-btn" id="apCkToggle">Customize</button>
        <button type="button" class="ap-cookie-btn" id="apCkSave" style="display:none">Save Choice</button>
      </div>
    `;
    document.body.appendChild(banner);
    requestAnimationFrame(() => banner.classList.add('is-open'));

    const save = (prefs, ana) => {
      const payload = { essential: true, preferences: Boolean(prefs), analytics: Boolean(ana), at: new Date().toISOString() };
      try { localStorage.setItem(KEY, JSON.stringify(payload)); } catch {}
      try { document.cookie = `ap_cookie_consent=${encodeURIComponent(JSON.stringify({ p: payload.preferences ? 1 : 0, a: payload.analytics ? 1 : 0 }))}; Max-Age=31536000; Path=/; SameSite=Lax`; } catch {}
      window.APCookieConsent = payload;
      banner.classList.remove('is-open');
      setTimeout(() => banner.remove(), 320);
    };

    banner.querySelector('#apCkAcceptAll').onclick = () => save(true, true);
    banner.querySelector('#apCkEssential').onclick = () => save(false, false);
    banner.querySelector('#apCkToggle').onclick = () => {
      banner.querySelector('#apCookiePrefs').classList.toggle('is-open');
      banner.querySelector('#apCkSave').style.display = 'inline-block';
    };
    banner.querySelector('#apCkSave').onclick = () => {
      save(banner.querySelector('#apCkPref').checked, banner.querySelector('#apCkAna').checked);
    };
  }

  /* ── 11. BOUNCING LOADING LOOPS — Grids, busy buttons & scanner ── */
  function createBounceMarkup(extraClass = '') {
    return `<span class="ap-bounce-loader ${extraClass}" aria-hidden="true"><span></span><span></span><span></span></span>`;
  }

  function initBounceLoaders() {
    // 1. Add compact bounce loop header inside skeleton grids while loading
    ['servicesGrid', 'clientsGrid', 'testimonialsGrid', 'clientDirectoryGrid'].forEach((id) => {
      const el = document.getElementById(id);
      if (!el || !el.querySelector('.ap-skeleton-card') || el.querySelector('.ap-bounce-center')) return;
      const row = document.createElement('div');
      row.className = 'ap-bounce-center';
      row.innerHTML = `${createBounceMarkup('accent')}<span>Loading…</span>`;
      el.prepend(row);
    });

    // 2. Automatically show/hide bouncing dots on submit & action buttons while disabled (request in flight)
    const btnSel = '.form-submit, .sr-btn, .rma-submit, .pg-btn, #mPhoneScanBtn, #bulkRunBtn';
    const syncBtn = (btn) => {
      const existing = btn.querySelector('.ap-btn-inline-loader');
      if (btn.disabled) {
        if (!existing) {
          const sp = document.createElement('span');
          sp.className = 'ap-bounce-loader ap-btn-inline-loader';
          sp.setAttribute('aria-hidden', 'true');
          sp.innerHTML = '<span></span><span></span><span></span>';
          btn.appendChild(sp);
        }
      } else if (existing) {
        existing.remove();
      }
    };
    document.querySelectorAll(btnSel).forEach((btn) => {
      if (btn.dataset.apLoaderBound) return;
      btn.dataset.apLoaderBound = '1';
      syncBtn(btn);
      if ('MutationObserver' in window) {
        new MutationObserver(() => syncBtn(btn)).observe(btn, { attributes: true, attributeFilter: ['disabled'] });
      }
    });

    // 3. Global reusable helper for any async block
    window.APLoader = {
      show(target, label = 'Loading…') {
        const el = typeof target === 'string' ? document.querySelector(target) : target;
        if (!el || el.querySelector('.ap-bounce-center')) return;
        const wrap = document.createElement('div');
        wrap.className = 'ap-bounce-center';
        wrap.innerHTML = `${createBounceMarkup('lg accent')}<span>${String(label).replace(/</g, '&lt;')}</span>`;
        el.appendChild(wrap);
      },
      hide(target) {
        const el = typeof target === 'string' ? document.querySelector(target) : target;
        el?.querySelectorAll('.ap-bounce-center').forEach((n) => n.remove());
      }
    };
  }

  function init() {
    initMobileSideDrawer();
    highlightActiveNav();
    initCookieConsent();
    injectSkeletons();
    initBounceLoaders();
    bindGrowingCards();
    bindShrinkingHeadline();
    bindMobileUnderlineTap();
    bindFormFeedback();
    bindGalleryTap();
    initTabGlide();
    bindPageSlide();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.APTransitions = { refresh: () => { initMobileSideDrawer(); highlightActiveNav(); initBounceLoaders(); bindGrowingCards(); initTabGlide(); bindFormFeedback(); } };
})();

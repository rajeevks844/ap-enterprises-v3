/* A.P. Enterprises — GPU-Safe Scroll-Reveal Flow, Motorsport Telemetry Cursor, Top Progress Bar & Service Hover Tooltips */
(() => {
  // ONLY animate compact cards/headings — NEVER full <section> containers (prevents iOS Safari white tile flash!)
  const TARGET_SEL = '.about-card, .service-card, .offer-card, .client-card, .testi-card, .vm-card, .cert-card, .pg-card, .adm-quick-tile, .section-header';
  let currentStyle = 'slide-up';
  let observer = null;

  function injectStyles() {
    if (document.getElementById('apScrollFxStyles')) return;
    const st = document.createElement('style');
    st.id = 'apScrollFxStyles';
    st.textContent = `
      /* GPU-safe reveals: NO filter:blur, NO will-change on huge nodes = zero white flash on iOS/Android! */
      .ap-sr-init {
        opacity: 0;
        transition: opacity .52s ease-out, transform .58s cubic-bezier(.22,1,.36,1);
      }
      html[data-scroll-anim="slide-up"] .ap-sr-init { transform: translateY(20px); }
      html[data-scroll-anim="fade-flow"] .ap-sr-init { transform: translateY(8px); }
      html[data-scroll-anim="zoom-soft"] .ap-sr-init { transform: scale(.96); }
      html[data-scroll-anim="wave-left"] .ap-sr-init { transform: translateX(-18px); }
      .ap-sr-init.ap-sr-in { opacity: 1 !important; transform: none !important; }
      html[data-scroll-anim="off"] .ap-sr-init { opacity: 1 !important; transform: none !important; transition: none !important; }

      /* Service hover polish */
      .service-card, .offer-card, .client-card, .vm-card {
        transition: transform .22s ease, border-color .22s ease, box-shadow .22s ease !important;
      }
      .service-card:hover, .vm-card:hover {
        transform: translateY(-4px) !important;
        border-color: rgba(225, 29, 72, 0.55) !important;
        box-shadow: 0 14px 32px rgba(225, 29, 72, 0.16), 0 0 0 1px rgba(56, 189, 248, 0.25) !important;
      }

      /* Top Telemetry Race Progress Bar */
      #apRaceProgressBar {
        position: fixed; top: 0; left: 0; height: 2.5px; width: 0%; z-index: 9998;
        pointer-events: none;
        background: linear-gradient(90deg, #e11d48 0%, #f43f5e 45%, #38bdf8 100%);
        box-shadow: 0 0 10px rgba(225, 29, 72, 0.65);
        transform-origin: left center;
      }

      /* Custom Desktop Telemetry Cursor (Only on fine pointer desktop devices) */
      @media (pointer: fine) and (hover: hover) {
        body.ap-custom-cursor { cursor: none; }
        body.ap-custom-cursor a,
        body.ap-custom-cursor button,
        body.ap-custom-cursor input,
        body.ap-custom-cursor select,
        body.ap-custom-cursor textarea,
        body.ap-custom-cursor label,
        body.ap-custom-cursor [role="button"] { cursor: none; }
      }
      #apCursorDot, #apCursorRing {
        position: fixed; top: 0; left: 0; pointer-events: none; z-index: 99999;
        border-radius: 50%; transform: translate3d(-100px, -100px, 0);
        opacity: 0; will-change: transform, width, height, opacity;
      }
      #apCursorDot {
        width: 6px; height: 6px; margin-left: -3px; margin-top: -3px;
        background: #e11d48;
        box-shadow: 0 0 10px rgba(225, 29, 72, 0.85);
        transition: opacity .2s ease, transform .04s linear, background .18s ease;
      }
      #apCursorRing {
        width: 34px; height: 34px; margin-left: -17px; margin-top: -17px;
        border: 1.5px solid rgba(56, 189, 248, 0.72);
        background: rgba(56, 189, 248, 0.04);
        transition: opacity .22s ease, width .2s cubic-bezier(.22,1,.36,1), height .2s cubic-bezier(.22,1,.36,1), margin .2s cubic-bezier(.22,1,.36,1), border-color .18s ease, background .18s ease;
      }
      #apCursorRing.is-hover {
        width: 52px; height: 52px; margin-left: -26px; margin-top: -26px;
        border-color: rgba(225, 29, 72, 0.9);
        background: rgba(225, 29, 72, 0.10);
      }
      #apCursorRing.is-down {
        width: 26px; height: 26px; margin-left: -13px; margin-top: -13px;
        border-color: #f8fafc;
      }
      body[data-theme="light"] #apCursorRing {
        border-color: rgba(2, 132, 199, 0.78);
        background: rgba(2, 132, 199, 0.06);
      }
      body[data-theme="light"] #apCursorRing.is-hover {
        border-color: rgba(225, 29, 72, 0.9);
        background: rgba(225, 29, 72, 0.10);
      }

      /* Clean hover detail tooltip badge */
      .ap-hover-tip {
        position: fixed; z-index: 4200; max-width: 260px; pointer-events: none;
        padding: 9px 12px; border-radius: 10px;
        background: rgba(5, 7, 12, 0.96); color: #f8fafc;
        border: 1px solid rgba(225, 29, 72, 0.48);
        font-family: 'Nunito', sans-serif; font-size: 12px; line-height: 1.45;
        box-shadow: 0 14px 32px rgba(0, 0, 0, 0.52);
        opacity: 0; transform: translateY(4px); transition: opacity .15s ease, transform .15s ease;
      }
      .ap-hover-tip.show { opacity: 1; transform: translateY(0); }

      @media (prefers-reduced-motion: reduce) {
        .ap-sr-init { opacity: 1 !important; transform: none !important; transition: none !important; }
        #apCursorDot, #apCursorRing { display: none !important; }
        body.ap-custom-cursor, body.ap-custom-cursor * { cursor: auto !important; }
      }
    `;
    document.head.appendChild(st);
  }

  function setupProgressBar() {
    if (document.getElementById('scrollProgressBar') || document.getElementById('apRaceProgressBar')) return;
    const bar = document.createElement('div');
    bar.id = 'apRaceProgressBar';
    document.body.appendChild(bar);
    let ticking = false;
    const update = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        ticking = false;
        const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
        const pct = Math.min(100, Math.max(0, (window.scrollY / max) * 100));
        bar.style.width = `${pct.toFixed(2)}%`;
      });
    };
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update, { passive: true });
    update();
  }

  function setupCustomCursor() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (!window.matchMedia('(pointer: fine) and (hover: hover)').matches) return;
    if (document.getElementById('apCursorDot')) return;

    const dot = document.createElement('div');
    dot.id = 'apCursorDot';
    const ring = document.createElement('div');
    ring.id = 'apCursorRing';
    document.body.appendChild(dot);
    document.body.appendChild(ring);
    document.body.classList.add('ap-custom-cursor');

    let mx = -100, my = -100;
    let rx = -100, ry = -100;
    let visible = false;
    let rafId = 0;

    const loop = () => {
      rx += (mx - rx) * 0.22;
      ry += (my - ry) * 0.22;
      ring.style.transform = `translate3d(${rx.toFixed(1)}px, ${ry.toFixed(1)}px, 0)`;
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);

    const show = () => {
      if (!visible) {
        visible = true;
        dot.style.opacity = '1';
        ring.style.opacity = '1';
      }
    };
    const hide = () => {
      visible = false;
      dot.style.opacity = '0';
      ring.style.opacity = '0';
    };

    document.addEventListener('mousemove', (e) => {
      mx = e.clientX;
      my = e.clientY;
      dot.style.transform = `translate3d(${mx}px, ${my}px, 0)`;
      if (!visible) {
        rx = mx;
        ry = my;
      }
      show();
      const interactive = e.target.closest('a, button, input, select, textarea, label, [role="button"], .service-card, .brand-card, .client-card, .vm-card, .faq-q');
      ring.classList.toggle('is-hover', Boolean(interactive));
    }, { passive: true });
    document.addEventListener('mousedown', () => ring.classList.add('is-down'), { passive: true });
    document.addEventListener('mouseup', () => ring.classList.remove('is-down'), { passive: true });
    document.addEventListener('mouseleave', hide);
    window.addEventListener('blur', hide);
    document.addEventListener('visibilitychange', () => { if (document.hidden) hide(); });
    void rafId;
  }

  function setupHoverTooltips() {
    if (window.matchMedia('(hover: none)').matches) return;
    let tip = document.getElementById('apHoverTip');
    if (!tip) {
      tip = document.createElement('div');
      tip.id = 'apHoverTip';
      tip.className = 'ap-hover-tip';
      document.body.appendChild(tip);
    }
    document.addEventListener('mouseover', (e) => {
      const card = e.target.closest('.service-card, .brand-card');
      if (!card) return;
      const title = card.querySelector('h3, .brand-name, .sc-name')?.textContent?.trim() || '';
      if (!title) return;
      const detail = card.classList.contains('brand-card')
        ? `Authorised sales & chip-level service support for <strong>${title.replace(/</g, '&lt;')}</strong> — same-day inspection available.`
        : `<strong>${title.replace(/</g, '&lt;')}</strong><br>✅ 24h Diagnosis &bull; 90-Day Warranty &bull; Delhi NCR Pickup`;
      tip.innerHTML = detail;
      tip.classList.add('show');
    });
    document.addEventListener('mousemove', (e) => {
      if (!tip.classList.contains('show')) return;
      tip.style.left = `${Math.min(window.innerWidth - 280, e.clientX + 16)}px`;
      tip.style.top = `${Math.min(window.innerHeight - 90, e.clientY + 16)}px`;
    }, { passive: true });
    document.addEventListener('mouseout', (e) => {
      if (e.target.closest('.service-card, .brand-card')) tip.classList.remove('show');
    });
  }

  function applyScrollObserver() {
    injectStyles();
    document.documentElement.setAttribute('data-scroll-anim', currentStyle);
    if (currentStyle === 'off' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      document.querySelectorAll('.ap-sr-init').forEach((el) => el.classList.add('ap-sr-in'));
      return;
    }
    if (observer) observer.disconnect();
    observer = new IntersectionObserver((entries) => {
      let delay = 0;
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        const el = en.target;
        el.style.transitionDelay = `${Math.min(delay, 180)}ms`;
        delay += 35;
        el.classList.add('ap-sr-in');
        observer.unobserve(el);
      });
    }, { threshold: 0.06, rootMargin: '0px 0px -20px 0px' });

    const vh = window.innerHeight || 800;
    document.querySelectorAll(TARGET_SEL).forEach((el) => {
      if (el.closest('#apAuthModal, #pgNavRoot, #apRoleQuickBar, #apIgBottomNav, .gm-topbar, .gm-sidebar, .pb-layout')) return;
      el.classList.add('ap-sr-init');
      const rect = el.getBoundingClientRect();
      if (rect.top < vh * 0.96) el.classList.add('ap-sr-in');
      else observer.observe(el);
    });
  }

  async function init() {
    try {
      const base = window.APAuth && window.APAuth.getBackendUrl ? window.APAuth.getBackendUrl() : '';
      const res = await fetch(`${base}/api/ui-prefs`, { cache: 'no-store' });
      if (res.ok) {
        const d = await res.json();
        window.APUiPrefs = d;
        currentStyle = d.scrollAnimation || 'slide-up';
      }
    } catch {}
    applyScrollObserver();
    setupProgressBar();
    setupCustomCursor();
    setupHoverTooltips();
  }

  window.APScrollFx = {
    setStyle(style) {
      currentStyle = style || 'slide-up';
      document.querySelectorAll('.ap-sr-init').forEach((el) => el.classList.remove('ap-sr-in'));
      applyScrollObserver();
    },
    getStyle: () => currentStyle,
    refresh: init
  };

  if (document.readyState === 'loading') window.addEventListener('DOMContentLoaded', init);
  else init();
})();

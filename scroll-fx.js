/* A.P. Enterprises — GPU-Safe Scroll-Reveal Flow, Interactive Repair Technician Companion & Service Hover Tooltips */
(() => {
  // ONLY animate compact cards/headings — NEVER full <section> containers (prevents iOS Safari white tile flash!)
  const TARGET_SEL = '.about-card, .service-card, .offer-card, .client-card, .testi-card, .vm-card, .cert-card, .pg-card, .adm-quick-tile, .section-header';
  let currentStyle = 'slide-up';
  let observer = null;

  const SECTION_STATUS = [
    ['home', 'Welcome • IT Lab'],
    ['services', 'Repairing Laptops & Switches'],
    ['about', 'Inspecting Hardware Quality'],
    ['founder', 'Meet Founder • Lalan Singh'],
    ['rma', 'Live RMA Bench Active'],
    ['brands', 'Checking Authorised Brands'],
    ['vision', 'Our Vision & SLA'],
    ['testimonials', 'Verified Client Reviews'],
    ['clients', '500+ Enterprise Clients'],
    ['contact', 'Ready for Fast Quote!']
  ];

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
        border-color: rgba(56, 189, 248, 0.55) !important;
        box-shadow: 0 14px 30px rgba(2, 132, 199, 0.22) !important;
      }

      /* Live Repair Technician Scroll Companion (Desktop only — never overlaps phone UI!) */
      #apTechCompanion {
        position: fixed; right: 16px; top: 50%; z-index: 900;
        display: none; align-items: center; gap: 8px;
        padding: 7px 11px; border-radius: 999px;
        background: rgba(9, 17, 32, 0.88);
        border: 1px solid rgba(56, 189, 248, 0.35);
        color: #e2e8f0; font-family: 'Nunito', sans-serif;
        font-size: 11px; font-weight: 800; pointer-events: none;
        box-shadow: 0 10px 26px rgba(0, 0, 0, 0.35);
        transition: top .28s cubic-bezier(.22,1,.36,1), opacity .25s ease;
      }
      body[data-theme="light"] #apTechCompanion {
        background: rgba(255, 255, 255, 0.94); color: #0f172a;
        border-color: rgba(2, 132, 199, 0.3);
      }
      #apTechCompanion svg { width: 22px; height: 22px; flex-shrink: 0; animation: apWrenchTilt 2.1s ease-in-out infinite; }
      @keyframes apWrenchTilt { 0%,100% { transform: rotate(-10deg); } 50% { transform: rotate(18deg); } }
      @media (min-width: 1120px) {
        body.ap-has-companion #apTechCompanion { display: flex; }
      }

      /* Clean hover detail tooltip badge */
      .ap-hover-tip {
        position: fixed; z-index: 4200; max-width: 260px; pointer-events: none;
        padding: 9px 12px; border-radius: 12px;
        background: rgba(7, 13, 25, 0.96); color: #f8fafc;
        border: 1px solid rgba(56, 189, 248, 0.45);
        font-family: 'Nunito', sans-serif; font-size: 12px; line-height: 1.45;
        box-shadow: 0 14px 32px rgba(0, 0, 0, 0.45);
        opacity: 0; transform: translateY(4px); transition: opacity .15s ease, transform .15s ease;
      }
      .ap-hover-tip.show { opacity: 1; transform: translateY(0); }

      @media (prefers-reduced-motion: reduce) {
        .ap-sr-init { opacity: 1 !important; transform: none !important; transition: none !important; }
        #apTechCompanion { display: none !important; }
      }
    `;
    document.head.appendChild(st);
  }

  function setupTechnicianCompanion() {
    if (!document.getElementById('home')) return;
    if (document.getElementById('apTechCompanion')) return;
    document.body.classList.add('ap-has-companion');
    const el = document.createElement('a');
    el.id = 'apTechCompanion';
    el.href = './rma.html#track';
    el.style.cssText += 'pointer-events:auto;text-decoration:none;cursor:pointer;';
    el.setAttribute('title', 'Click to track live repair status');
    el.innerHTML = `
      <svg viewBox="0 0 24 24" fill="none" stroke="#38bdf8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>
      </svg>
      <div style="display:flex;flex-direction:column;line-height:1.15">
        <span id="apTechCompTxt">Welcome • IT Lab</span>
        <span id="apTechCompPulse" style="font-size:9.5px;color:#4ade80;font-weight:800">● Live Bench Ready</span>
      </div>
    `;
    document.body.appendChild(el);
    const txt = document.getElementById('apTechCompTxt');
    const pulse = document.getElementById('apTechCompPulse');

    // Fetch live aggregate workshop status (zero PII!)
    const loadPulse = async () => {
      try {
        const base = window.APAuth && window.APAuth.getBackendUrl ? window.APAuth.getBackendUrl() : '';
        const r = await fetch(`${base}/api/public/rma-pulse`, { cache: 'no-store' });
        if (!r.ok || !pulse) return;
        const d = await r.json();
        pulse.textContent = `● ${d.activeRepairs || 0} Active • ${d.readyPickup || 0} Ready`;
      } catch {}
    };
    loadPulse();
    setInterval(loadPulse, 30000);

    let ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        ticking = false;
        const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
        const pct = Math.min(1, Math.max(0, window.scrollY / maxScroll));
        const topPx = 135 + pct * (window.innerHeight - 270);
        const swayX = Math.sin(pct * Math.PI * 3) * 14;
        el.style.top = `${Math.round(topPx)}px`;
        el.style.transform = `translateX(${swayX.toFixed(1)}px)`;
        let activeLabel = SECTION_STATUS[0][1];
        for (const [id, lbl] of SECTION_STATUS) {
          const sec = document.getElementById(id);
          if (sec && sec.getBoundingClientRect().top <= window.innerHeight * 0.45) activeLabel = lbl;
        }
        if (txt && txt.textContent !== activeLabel) txt.textContent = activeLabel;
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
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
      const title = card.querySelector('h3, .brand-name')?.textContent?.trim() || '';
      if (!title) return;
      const detail = card.classList.contains('brand-card')
        ? `Authorised sales & chip-level service support for <strong>${title.replace(/</g, '&lt;')}</strong> — same-day inspection available.`
        : `<strong>${title.replace(/</g, '&lt;')}</strong><br>✅ 24h Diagnosis &bull; 90-Day Warranty &bull; Delhi NCR Pickup`;
      tip.innerHTML = detail;
      tip.classList.add('show');
    });
    document.addEventListener('mousemove', (e) => {
      if (!tip.classList.contains('show')) return;
      tip.style.left = `${Math.min(window.innerWidth - 280, e.clientX + 14)}px`;
      tip.style.top = `${Math.min(window.innerHeight - 90, e.clientY + 14)}px`;
    });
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
    setupTechnicianCompanion();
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

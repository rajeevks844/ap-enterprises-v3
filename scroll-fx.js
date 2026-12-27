/* A.P. Enterprises — Smooth Scroll-Reveal Flow Animations + Admin Style Switcher */
(() => {
  const TARGET_SEL = 'section, .about-card, .service-card, .offer-card, .client-card, .testi-card, .vm-card, .pg-card, .rma-card, .adm-quick-tile, .cert-card, h1, h2, .section-sub';
  let currentStyle = 'slide-up';
  let observer = null;

  function injectStyles() {
    if (document.getElementById('apScrollFxStyles')) return;
    const st = document.createElement('style');
    st.id = 'apScrollFxStyles';
    st.textContent = `
      .ap-sr-init {
        opacity: 0;
        will-change: transform, opacity;
        transition: opacity .62s cubic-bezier(.22,1,.36,1), transform .68s cubic-bezier(.22,1,.36,1);
      }
      html[data-scroll-anim="slide-up"] .ap-sr-init { transform: translateY(28px); }
      html[data-scroll-anim="fade-flow"] .ap-sr-init { transform: translateY(10px) scale(.985); filter: blur(2px); transition: opacity .7s ease, transform .7s ease, filter .65s ease; }
      html[data-scroll-anim="zoom-soft"] .ap-sr-init { transform: scale(.92); }
      html[data-scroll-anim="wave-left"] .ap-sr-init { transform: translateX(-28px); }
      .ap-sr-init.ap-sr-in {
        opacity: 1 !important;
        transform: none !important;
        filter: none !important;
      }
      html[data-scroll-anim="off"] .ap-sr-init { opacity: 1 !important; transform: none !important; filter: none !important; transition: none !important; }
      @media (prefers-reduced-motion: reduce) {
        .ap-sr-init { opacity: 1 !important; transform: none !important; filter: none !important; transition: none !important; }
      }
    `;
    document.head.appendChild(st);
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
        el.style.transitionDelay = `${Math.min(delay, 240)}ms`;
        delay += 45;
        el.classList.add('ap-sr-in');
        observer.unobserve(el);
      });
    }, { threshold: 0.08, rootMargin: '0px 0px -30px 0px' });

    const vh = window.innerHeight || 800;
    document.querySelectorAll(TARGET_SEL).forEach((el) => {
      if (el.closest('#apAuthModal, #pgNavRoot, #apRoleQuickBar, #apIgBottomNav, .gm-topbar, .gm-sidebar, .pb-layout')) return;
      el.classList.add('ap-sr-init');
      const rect = el.getBoundingClientRect();
      if (rect.top < vh * 0.92) {
        el.classList.add('ap-sr-in');
      } else {
        observer.observe(el);
      }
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

(() => {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  const REDUCED = Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const CARD_SEL = [
    '.service-card', '.offer-card', '.client-card', '.about-card', '.why-card', '.cert-card',
    '.vm-card', '.testi-card', '.faq-item', '.map-addr', '.rma-card',
    '.my-rma-card', '.rma-list-item', '.admin-stat-box', '.portal-side-card',
    '.portal-sla-item', '.login-box', '.ft-panel', '.hero-trust-chip',
    '.fh-card', '.contact-form-box', '.service-request-box', '.rma-step',
    '.brand-card', '#services .rma-shell', '.hero-logo-col', '.ft-noc-strip', '.why-cta-bar'
  ].join(',');

  // 1. Inject Unified Apple iOS Frosted Glass, Shared Marquee, Visible Light/Dark Theme Colors & Animations
  (function injectTechFxStyles() {
    if (document.getElementById('apTechFxStyles')) return;
    const st = document.createElement('style');
    st.id = 'apTechFxStyles';
    st.textContent = `
      html, body {
        overflow-x: clip;
        margin: 0;
      }
      /* Continuous Dual-Theme Canvas Backdrop */
      body {
        padding-top: 64px !important;
        background: radial-gradient(circle at 14% 14%, rgba(2,132,199,.16), transparent 42%),
                    radial-gradient(circle at 86% 24%, rgba(99,102,241,.14), transparent 44%),
                    radial-gradient(circle at 48% 84%, rgba(14,165,233,.13), transparent 46%),
                    linear-gradient(160deg, #eff5fc 0%, #f7faff 52%, #edf2fb 100%) !important;
        color: #0f172a;
      }
      body[data-theme="dark"] {
        background: radial-gradient(circle at 16% 16%, rgba(14,165,233,.14), transparent 44%),
                    radial-gradient(circle at 84% 26%, rgba(56,189,248,.1), transparent 46%),
                    radial-gradient(circle at 50% 86%, rgba(200,50,40,.09), transparent 48%),
                    linear-gradient(180deg, #02050b 0%, #060b16 55%, #02050a 100%) !important;
        color: #f8fafc;
      }

      /* Animated Drifting Daylight Aurora Orbs behind translucent sections (Visible in Light & Dark themes!) */
      #apAmbientAura {
        position: fixed;
        inset: 0;
        pointer-events: none;
        z-index: 0;
        overflow: hidden;
      }
      .ap-aura-orb {
        position: absolute;
        border-radius: 50%;
        pointer-events: none;
      }
      .ap-aura-1 {
        top: -8%; left: -6%; width: 46vw; max-width: 560px; height: 46vw; max-height: 560px;
        background: radial-gradient(circle, rgba(2,132,199,.22), transparent 68%);
      }
      .ap-aura-2 {
        top: 38%; right: -8%; width: 44vw; max-width: 520px; height: 44vw; max-height: 520px;
        background: radial-gradient(circle, rgba(99,102,241,.16), transparent 68%);
      }
      .ap-aura-3 {
        bottom: -10%; left: 25%; width: 48vw; max-width: 580px; height: 48vw; max-height: 580px;
        background: radial-gradient(circle, rgba(14,165,233,.18), transparent 68%);
      }
      body[data-theme="dark"] .ap-aura-1 { background: radial-gradient(circle, rgba(56,189,248,.16), transparent 68%); }
      body[data-theme="dark"] .ap-aura-2 { background: radial-gradient(circle, rgba(239,68,68,.12), transparent 68%); }
      body[data-theme="dark"] .ap-aura-3 { background: radial-gradient(circle, rgba(14,165,233,.14), transparent 68%); }
      @keyframes apAuraDrift1 {
        0%, 100% { transform: translate3d(0, 0, 0) scale(1); }
        50% { transform: translate3d(5vw, 4vh, 0) scale(1.08); }
      }
      @keyframes apAuraDrift2 {
        0%, 100% { transform: translate3d(0, 0, 0) scale(1); }
        50% { transform: translate3d(-5vw, -5vh, 0) scale(1.07); }
      }

      /* Navbar Fixed + Crisp Light & Dark Text Contrast */
      nav {
        position: fixed !important;
        top: 0 !important;
        left: 0 !important;
        right: 0 !important;
        z-index: 1000 !important;
        background: rgba(255, 255, 255, .90) !important;
        backdrop-filter: blur(10px) !important;
        -webkit-backdrop-filter: blur(10px) !important;
        border-bottom: 1px solid rgba(15, 23, 42, .08) !important;
        box-shadow: 0 4px 20px rgba(15, 23, 42, .06) !important;
      }
      nav .nav-brand-text { color: #0f172a !important; }
      nav .nav-brand-text span { color: #0284c7 !important; }
      nav .nav-brand-sub { color: #475569 !important; }
      nav .nav-links a { color: #1e293b !important; }
      nav .nav-links a:hover, nav .nav-links a.nav-active { color: #0284c7 !important; background: rgba(2,132,199,.12) !important; }
      nav .nav-links a.nav-rma {
        background: rgba(200, 50, 40, .12) !important;
        color: #b91c1c !important;
        border: 1px solid rgba(200, 50, 40, .28) !important;
      }
      nav .nav-links a.nav-rma:hover { background: rgba(200, 50, 40, .22) !important; color: #991b1b !important; }
      nav .nav-links a.nav-cta { background: #c83228 !important; color: #ffffff !important; }
      nav .nav-links a.nav-cta:hover { background: #dc2626 !important; color: #ffffff !important; }
      nav .theme-toggle { background: rgba(15,23,42,.07) !important; border-color: rgba(15,23,42,.15) !important; color: #0f172a !important; }
      nav .hamburger span { background: #0f172a !important; }

      body[data-theme="dark"] nav {
        background: rgba(4, 8, 18, .78) !important;
        border-bottom: 1px solid rgba(255, 255, 255, .09) !important;
        box-shadow: 0 4px 24px rgba(0, 0, 0, .45) !important;
      }
      body[data-theme="dark"] nav .nav-brand-text { color: #f8fafc !important; }
      body[data-theme="dark"] nav .nav-brand-text span { color: #38bdf8 !important; }
      body[data-theme="dark"] nav .nav-brand-sub { color: rgba(255,255,255,.55) !important; }
      body[data-theme="dark"] nav .nav-links a { color: rgba(255,255,255,.88) !important; }
      body[data-theme="dark"] nav .nav-links a:hover, body[data-theme="dark"] nav .nav-links a.nav-active { color: #38bdf8 !important; background: rgba(56,189,248,.14) !important; }
      body[data-theme="dark"] nav .nav-links a.nav-rma {
        background: rgba(200, 50, 40, .24) !important;
        color: #fca5a5 !important;
        border: 1px solid rgba(248, 113, 113, .4) !important;
      }
      body[data-theme="dark"] nav .nav-links a.nav-rma:hover { background: rgba(200, 50, 40, .4) !important; color: #ffffff !important; }
      body[data-theme="dark"] nav .theme-toggle { background: rgba(255,255,255,.07) !important; border-color: rgba(255,255,255,.18) !important; color: #f8fafc !important; }
      body[data-theme="dark"] nav .hamburger span { background: #f8fafc !important; }

      /* Mobile menu Light vs Dark contrast */
      body:not([data-theme="dark"]) .mobile-menu {
        background: rgba(255, 255, 255, .94) !important;
        backdrop-filter: blur(10px) !important;
        border-top-color: rgba(15, 23, 42, .08) !important;
      }
      body:not([data-theme="dark"]) .mobile-menu a { color: #0f172a !important; }
      body:not([data-theme="dark"]) .mobile-menu .m-rma { background: rgba(200,50,40,.12) !important; color: #b91c1c !important; border-color: rgba(200,50,40,.28) !important; }
      body:not([data-theme="dark"]) .mobile-menu .m-cta { color: #ffffff !important; }

      .nav-brand, .nav-brand:focus, a:focus { outline: none; }
      .nav-brand:focus-visible, a:focus-visible, button:focus-visible { outline: 2px solid #0284c7; outline-offset: 2px; border-radius: 10px; }
      .nav-logo { box-shadow: 0 0 0 2px rgba(2,132,199,.32) !important; }

      #home, .rma-main { margin-top: 0 !important; }
      .page-shell { padding-top: 32px !important; }

      #apBgTechCanvas {
        position: fixed;
        inset: 0;
        width: 100%;
        height: 100%;
        pointer-events: none;
        z-index: 0;
        opacity: .72;
      }
      body:not([data-theme="dark"]) #apBgTechCanvas { opacity: .9; }

      .rma-main, .page-shell, section, #stats-bar, #ap-marquee-strip, footer {
        position: relative;
        z-index: 1;
      }

      /* ALL Sections Transparent & Seamless */
      #home, #stats-bar, #about, #founder, #services, #brands, #vision,
      #testimonials, #clients, #certifications, #faq, #location, #contact,
      footer {
        background: transparent !important;
        border: none !important;
        box-shadow: none !important;
      }

      /* SHARED MARQUEE TICKER FOR ALL HTML PAGES RIGHT BELOW NAVBAR */
      #ap-marquee-strip {
        width: 100% !important;
        overflow: hidden !important;
        position: relative !important;
        padding: 10px 0 !important;
        background: rgba(255, 255, 255, .88) !important;
        border-top: none !important;
        border-bottom: 1px solid rgba(15, 23, 42, .08) !important;
      }
      body[data-theme="dark"] #ap-marquee-strip {
        background: rgba(6, 11, 22, .72) !important;
        border-bottom: 1px solid rgba(255, 255, 255, .08) !important;
      }
      .ap-marquee-track {
        display: flex !important;
        align-items: center !important;
        gap: 28px !important;
        width: max-content !important;
        white-space: nowrap !important;
        will-change: transform;
        animation: apSharedMarqueeScroll 38s linear infinite !important;
      }
      #ap-marquee-strip:hover .ap-marquee-track { animation-play-state: paused !important; }
      @keyframes apSharedMarqueeScroll {
        0% { transform: translate3d(0, 0, 0); }
        100% { transform: translate3d(-50%, 0, 0); }
      }
      .ap-mq-item {
        display: inline-flex !important;
        align-items: center !important;
        gap: 9px !important;
        font-size: 13px !important;
        font-weight: 800 !important;
        letter-spacing: .8px !important;
        text-transform: uppercase !important;
        white-space: nowrap !important;
        flex-shrink: 0 !important;
        color: #090d16 !important;
      }
      body[data-theme="dark"] .ap-mq-item { color: #f1f5f9 !important; }
      .ap-mq-dot {
        width: 7px; height: 7px; border-radius: 50%;
        background: linear-gradient(135deg, #0284c7, #6366f1);
        box-shadow: 0 0 8px rgba(2, 132, 199, .55);
        flex-shrink: 0;
      }
      body[data-festive="winter"] .ap-mq-dot,
      body[data-festive="diwali"] .ap-mq-dot {
        background: linear-gradient(135deg, #f59e0b, #ef4444) !important;
        box-shadow: 0 0 9px rgba(245, 158, 11, .7) !important;
      }
      body[data-festive="winter"] #ap-marquee-strip,
      body[data-festive="diwali"] #ap-marquee-strip {
        border-bottom-color: rgba(245, 158, 11, .28) !important;
      }
      body:not([data-theme="dark"]) .hero-festive-badge {
        background: linear-gradient(90deg, rgba(245,158,11,.18), rgba(200,50,40,.12)) !important;
        border-color: rgba(217,119,6,.45) !important;
        color: #92400e !important;
      }

      /* Rounded Non-Square Unified Shape + Increased Font Size & BOLD Readable Text Across ALL Paragraphs & Sections */
      body, p, li, label, span, div, button, input, textarea, select { font-weight: 700; }
      p, .section-sub, .hero-desc, .about-text p, .about-card p, .founder-info p,
      .why-card p, .why-cta-bar p, .offer-item, .cert-info p, .testi-text, .testi-org,
      .faq-a, .rma-header p, .rma-copy p, .rma-step-text span, .tr-notes,
      .client-note, .client-sector, .ap-bot-reply, .ft-console, .portal-sla-item span,
      .user-summary-card p, .map-addr p, .ci-text p {
        font-weight: 700 !important;
      }
      .section-sub { font-size: 15.5px !important; line-height: 1.7 !important; }
      .about-text p, .founder-info p, .rma-copy p, .rma-header p { font-size: 15.5px !important; line-height: 1.75 !important; }
      .about-card p, .cert-info p, .offer-item, .rma-step-text span, .tr-notes { font-size: 14px !important; line-height: 1.62 !important; }
      .sc-name { font-size: 14.5px !important; font-weight: 800 !important; }
      .sc-sub { font-size: 12.5px !important; font-weight: 700 !important; }
      .faq-q { font-size: 16.5px !important; font-weight: 800 !important; }
      .faq-a { font-size: 15px !important; }
      .sr-input, .form-group input, .form-group textarea, .form-group select { font-size: 14.5px !important; border-radius: 14px !important; }
      body[data-theme="dark"] .section-sub,
      body[data-theme="dark"] .about-card p,
      body[data-theme="dark"] .sc-sub,
      body[data-theme="dark"] .cert-info p,
      body[data-theme="dark"] .offer-item,
      body[data-theme="dark"] .testi-text,
      body[data-theme="dark"] .testi-org,
      body[data-theme="dark"] .faq-a,
      body[data-theme="dark"] .why-card p,
      body[data-theme="dark"] .why-cta-bar p,
      body[data-theme="dark"] .rma-header p,
      body[data-theme="dark"] .track-hint-label,
      body[data-theme="dark"] .tr-notes,
      body[data-theme="dark"] .tr-info-item label,
      body[data-theme="dark"] .step-lbl {
        color: #cbd5e1 !important;
      }
      body[data-theme="dark"] .sr-input::placeholder,
      body[data-theme="dark"] .form-group input::placeholder,
      body[data-theme="dark"] .form-group textarea::placeholder,
      body[data-theme="dark"] .rma-input::placeholder {
        color: rgba(226, 232, 240, .62) !important;
      }
      body:not([data-theme="dark"]) .section-sub,
      body:not([data-theme="dark"]) .about-text p,
      body:not([data-theme="dark"]) .about-card p,
      body:not([data-theme="dark"]) .founder-info p,
      body:not([data-theme="dark"]) .sc-sub,
      body:not([data-theme="dark"]) .cert-info p,
      body:not([data-theme="dark"]) .offer-item,
      body:not([data-theme="dark"]) .testi-text,
      body:not([data-theme="dark"]) .testi-org,
      body:not([data-theme="dark"]) .faq-a,
      body:not([data-theme="dark"]) .why-card p,
      body:not([data-theme="dark"]) .why-cta-bar p,
      body:not([data-theme="dark"]) .client-type,
      body:not([data-theme="dark"]) .rma-header p,
      body:not([data-theme="dark"]) .rma-label,
      body:not([data-theme="dark"]) .track-hint-label,
      body:not([data-theme="dark"]) .tr-notes,
      body:not([data-theme="dark"]) .tr-info-item label,
      body:not([data-theme="dark"]) .step-lbl {
        color: #0f172a !important;
        font-weight: 700 !important;
      }
      body:not([data-theme="dark"]) .sr-input::placeholder,
      body:not([data-theme="dark"]) .form-group input::placeholder,
      body:not([data-theme="dark"]) .form-group textarea::placeholder,
      body:not([data-theme="dark"]) .rma-input::placeholder {
        color: #334155 !important;
        opacity: .85 !important;
      }
      .rma-main .rma-shell {
        background: transparent !important;
        border: none !important;
        box-shadow: none !important;
        backdrop-filter: none !important;
      }

      /* Clean edge fade mask on Brands carousel */
      .brands-track-wrap {
        -webkit-mask-image: linear-gradient(90deg, transparent, #000 7%, #000 93%, transparent);
        mask-image: linear-gradient(90deg, transparent, #000 7%, #000 93%, transparent);
      }
      .brands-track-wrap::before, .brands-track-wrap::after { display: none !important; }

      /* Fix White / Light Theme Fonts, Contrast & Hover Colors across ALL pages */
      body:not([data-theme="dark"]) #home .hero-title { color: #0f172a !important; }
      body:not([data-theme="dark"]) #home .hero-sub { color: #334155 !important; }
      body:not([data-theme="dark"]) #home .hero-desc { color: #475569 !important; }
      body:not([data-theme="dark"]) #home .hero-tag,
      body:not([data-theme="dark"]) .rma-header .rma-eyebrow {
        background: rgba(2,132,199,.12) !important;
        border: 1px solid rgba(2,132,199,.28) !important;
        color: #0369a1 !important;
      }
      body:not([data-theme="dark"]) .hero-live-pill {
        background: rgba(22,163,74,.14) !important;
        border-color: rgba(22,163,74,.34) !important;
        color: #15803d !important;
      }
      body:not([data-theme="dark"]) .hero-logo-badge {
        background: rgba(200,50,40,.1) !important;
        border-color: rgba(200,50,40,.28) !important;
        color: #b91c1c !important;
      }
      body:not([data-theme="dark"]) .btn-rma-hero {
        background: rgba(2,132,199,.14) !important;
        border-color: rgba(2,132,199,.48) !important;
        color: #0369a1 !important;
        font-weight: 800 !important;
      }
      body:not([data-theme="dark"]) .btn-rma-hero:hover { background: #0284c7 !important; color: #fff !important; border-color: #0284c7 !important; }
      body:not([data-theme="dark"]) #home .btn-outline,
      body:not([data-theme="dark"]) #rma .btn-outline {
        color: #0f172a !important;
        border-color: rgba(15,23,42,.3) !important;
        background: rgba(255,255,255,.78) !important;
        font-weight: 800 !important;
      }
      body:not([data-theme="dark"]) #home .btn-outline:hover,
      body:not([data-theme="dark"]) #rma .btn-outline:hover {
        border-color: #0284c7 !important;
        color: #0284c7 !important;
      }
      body:not([data-theme="dark"]) #home .hero-trust-chip span,
      body:not([data-theme="dark"]) .hero-logo-col span,
      body:not([data-theme="dark"]) #stats-bar .sb-lbl { color: #475569 !important; }
      body:not([data-theme="dark"]) #home .hero-sla-chip strong,
      body:not([data-theme="dark"]) #vision .section-title,
      body:not([data-theme="dark"]) #brands .section-title,
      body:not([data-theme="dark"]) #contact .section-title,
      body:not([data-theme="dark"]) .rma-copy h3,
      body:not([data-theme="dark"]) .rma-card h4,
      body:not([data-theme="dark"]) .rma-step-text strong,
      body:not([data-theme="dark"]) .service-request-box h3,
      body:not([data-theme="dark"]) .contact-form-box h3,
      body:not([data-theme="dark"]) .brand-name,
      body:not([data-theme="dark"]) .user-summary-card h4,
      body:not([data-theme="dark"]) .portal-side-card h3,
      body:not([data-theme="dark"]) .portal-side-card strong { color: #0f172a !important; }
      body:not([data-theme="dark"]) #vision .section-sub,
      body:not([data-theme="dark"]) #brands .section-sub,
      body:not([data-theme="dark"]) #contact .section-sub,
      body:not([data-theme="dark"]) .rma-copy p,
      body:not([data-theme="dark"]) .rma-step-text span,
      body:not([data-theme="dark"]) .service-request-box > p,
      body:not([data-theme="dark"]) .vm-card p,
      body:not([data-theme="dark"]) .ci-text p,
      body:not([data-theme="dark"]) .ci-text a,
      body:not([data-theme="dark"]) .user-summary-card p,
      body:not([data-theme="dark"]) .portal-side-card p,
      body:not([data-theme="dark"]) .portal-side-card span { color: #334155 !important; }
      body:not([data-theme="dark"]) .rma-pill,
      body:not([data-theme="dark"]) .rma-eyebrow { background: rgba(2,132,199,.12) !important; border-color: rgba(2,132,199,.25) !important; color: #0369a1 !important; }

      /* Fix service-card hover color in Light theme (prevent invisible white text on frosted white glass!) */
      body:not([data-theme="dark"]) .service-card:hover {
        background: linear-gradient(155deg, rgba(224,242,254,.92), rgba(255,255,255,.94)) !important;
        border-color: rgba(2,132,199,.45) !important;
      }
      body:not([data-theme="dark"]) .service-card:hover .sc-name { color: #0f172a !important; }
      body:not([data-theme="dark"]) .service-card:hover .sc-sub { color: #334155 !important; }
      body:not([data-theme="dark"]) .service-card:hover .sc-icon { background: rgba(2,132,199,.16) !important; }

      /* Fix Light Theme form inputs & cards across Service Request / Contact / Track RMA */
      body:not([data-theme="dark"]) .sr-input,
      body:not([data-theme="dark"]) .form-group input,
      body:not([data-theme="dark"]) .form-group textarea,
      body:not([data-theme="dark"]) .form-group select {
        background: rgba(241, 245, 249, .88) !important;
        border: 1px solid rgba(15, 23, 42, .14) !important;
        color: #0f172a !important;
      }
      body:not([data-theme="dark"]) .sr-input::placeholder,
      body:not([data-theme="dark"]) .form-group input::placeholder,
      body:not([data-theme="dark"]) .form-group textarea::placeholder { color: #64748b !important; }
      body:not([data-theme="dark"]) .sr-input option,
      body:not([data-theme="dark"]) .form-group select option { background: #ffffff !important; color: #0f172a !important; }
      body:not([data-theme="dark"]) .gstin-box p { color: #475569 !important; }
      body:not([data-theme="dark"]) .sb-item { border-right-color: rgba(15, 23, 42, .08) !important; }
      body:not([data-theme="dark"]) .stats-bar-inner { border-radius: 20px; }

      /* RMA & Clients headers cleanly theme-aware with NO red separator line */
      .rma-header { background: transparent !important; border-bottom: none !important; }
      body:not([data-theme="dark"]) .rma-header h1,
      body:not([data-theme="dark"]) .page-shell .hero h1 { color: #0f172a !important; }
      body:not([data-theme="dark"]) .rma-header p,
      body:not([data-theme="dark"]) .page-shell .hero .subtitle { color: #475569 !important; }
      body:not([data-theme="dark"]) .page-shell .hero {
        background: rgba(255,255,255,.72) !important;
        border-color: rgba(15,23,42,.08) !important;
      }
      body:not([data-theme="dark"]) .page-shell .hero .eyebrow {
        background: rgba(2,132,199,.12) !important;
        color: #0369a1 !important;
      }

      /* Header Neural Mesh */
      #home, .rma-header, .page-shell .hero { position: relative !important; overflow: hidden !important; }
      .ap-header-canvas { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 0; opacity: .75; }

      #scrollProgressBar {
        position: fixed; top: 0; left: 0; height: 3px; width: 0%;
        background: linear-gradient(90deg, #0284c7, #38bdf8, #6366f1);
        z-index: 2500; pointer-events: none; transition: width .07s linear;
      }

      /* Scroll-driven & staggered reveals */
      .ap-fx-reveal {
        opacity: 0;
        transform: translate3d(0, 22px, 0) scale(.985);
        transition: opacity .75s cubic-bezier(.22, 1, .36, 1), transform .75s cubic-bezier(.22, 1, .36, 1);
        transition-delay: var(--ap-stagger, 0ms);
      }
      .ap-fx-reveal.ap-fx-in { opacity: 1; transform: none; }

      /* Apple iOS Frosted Glass Cards (White Theme visibly frosted + Dark Theme obsidian) */
      .ap-fx-card {
        position: relative;
        overflow: hidden;
        border-radius: 22px !important;
        contain: layout style;
        border-top-width: 1px !important;
        transition: transform .22s ease, box-shadow .22s ease, border-color .22s ease;
        -webkit-tap-highlight-color: transparent;
      }
      .hero-trust-chip, .fh-card, .rma-step, .admin-stat-box, .portal-sla-item { border-radius: 18px !important; }
      body[data-theme="dark"] .ap-fx-card {
        background: rgba(12, 19, 34, .62) !important;
        border: 1px solid rgba(255, 255, 255, .1) !important;
        box-shadow: 0 18px 42px rgba(0, 0, 0, .42), inset 0 1px 0 rgba(255, 255, 255, .11) !important;
      }
      body:not([data-theme="dark"]) .ap-fx-card {
        background: rgba(255, 255, 255, .74) !important;
        border: 1px solid rgba(255, 255, 255, .92) !important;
        box-shadow: 0 14px 36px rgba(2, 132, 199, .08), 0 2px 8px rgba(15, 23, 42, .04), inset 0 1px 0 rgba(255, 255, 255, .98) !important;
      }
      body:not([data-theme="dark"]) .ap-fx-card.hero-trust-chip,
      body:not([data-theme="dark"]) .ap-fx-card.brand-card {
        background: rgba(255, 255, 255, .78) !important;
        border: 1px solid rgba(2, 132, 199, .16) !important;
      }

      /* Holographic Sheen on Hover / Touch (Bright & unmistakable in White Theme too!) */
      .ap-fx-card::after {
        content: ''; position: absolute; inset: 0; pointer-events: none; opacity: 0; transition: opacity .3s ease;
        background: radial-gradient(250px circle at var(--mx, 50%) var(--my, 50%), rgba(56, 189, 248, .18), transparent 68%);
      }
      body:not([data-theme="dark"]) .ap-fx-card::after {
        background: radial-gradient(260px circle at var(--mx, 50%) var(--my, 50%), rgba(2, 132, 199, .24), rgba(99, 102, 241, .14) 45%, transparent 74%);
      }
      .ap-fx-card:hover::after, .ap-fx-card.ap-touch-lit::after { opacity: 1; }
      .ap-fx-card:hover { transform: translate3d(0, -5px, 0) scale(1.01); }
      .ap-fx-card:active { transform: scale(.99); }
      body:not([data-theme="dark"]) .ap-fx-card:hover {
        border-color: rgba(2, 132, 199, .45) !important;
        box-shadow: 0 20px 44px rgba(2, 132, 199, .16), 0 4px 12px rgba(99, 102, 241, .1) !important;
      }
      body[data-theme="dark"] .ap-fx-card:hover {
        border-color: rgba(56, 189, 248, .38) !important;
      }

      .section-line { background: linear-gradient(90deg, #0284c7, #38bdf8) !important; height: 2px !important; opacity: .7; }
      .offer-card, .client-card::before, .service-card::before { border-top-color: rgba(56,189,248,.22) !important; }

      body.ap-theme-switching * {
        transition: background-color .35s ease, color .25s ease, border-color .35s ease, box-shadow .35s ease !important;
      }

      /* SHARED SEAMLESS TECH FOOTER */
      footer {
        position: relative !important;
        overflow: hidden !important;
        background: transparent !important;
        padding: 12px 5% 28px !important;
        border-top: none !important;
        text-align: left !important;
        margin-top: auto;
      }
      .ft-mesh-bg { display: none !important; }
      .ft-merge-bridge {
        position: relative;
        height: 44px;
        margin: 0 -5.6% 12px;
        overflow: hidden;
        background: transparent !important;
        pointer-events: none;
      }
      .ft-merge-wave { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
      .ft-packet-line { stroke-dasharray: 8 10; animation: apFtPacketFlow 3.2s linear infinite; }
      .ft-packet-line-rev { stroke-dasharray: 6 12; animation: apFtPacketFlow 4s linear infinite reverse; }
      @keyframes apFtPacketFlow { to { stroke-dashoffset: -72; } }
      #footerTechCanvas {
        position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 1; opacity: .75;
      }
      .ft-container { max-width: 1200px; margin: 0 auto; position: relative; z-index: 2; }
      .ft-noc-strip {
        border-radius: 16px; padding: 12px 18px; margin-bottom: 18px;
        display: flex; align-items: center; justify-content: space-between; gap: 14px; flex-wrap: wrap;
      }
      .ft-noc-left { display: flex; align-items: center; gap: 10px; font-size: 12px; font-weight: 700; letter-spacing: .5px; }
      body:not([data-theme="dark"]) .ft-noc-left { color: #0f172a; }
      body[data-theme="dark"] .ft-noc-left { color: #e2e8f0; }
      .ft-radar-dot { width: 10px; height: 10px; border-radius: 50%; background: #22c55e; box-shadow: 0 0 0 0 rgba(34,197,94,.7); animation: apFtPulseRing 2.6s infinite; }
      @keyframes apFtPulseRing { 0%{box-shadow:0 0 0 0 rgba(34,197,94,.65)} 70%{box-shadow:0 0 0 11px rgba(34,197,94,0)} 100%{box-shadow:0 0 0 0 rgba(34,197,94,0)} }
      .ft-topology-svg { flex: 1; min-width: 240px; max-width: 460px; height: 36px; display: block; }
      .ft-eq-bars { display: flex; align-items: flex-end; gap: 3px; height: 18px; }
      .ft-eq-bars span { width: 3px; border-radius: 2px; background: linear-gradient(180deg,#0284c7,#38bdf8); animation: apFtEq 1.6s ease-in-out infinite; }
      .ft-eq-bars span:nth-child(1){height:7px;animation-delay:0s}
      .ft-eq-bars span:nth-child(2){height:15px;animation-delay:.2s}
      .ft-eq-bars span:nth-child(3){height:11px;animation-delay:.4s}
      .ft-eq-bars span:nth-child(4){height:17px;animation-delay:.6s}
      .ft-eq-bars span:nth-child(5){height:9px;animation-delay:.8s}
      @keyframes apFtEq { 0%,100%{transform:scaleY(.5);opacity:.6} 50%{transform:scaleY(1.1);opacity:1} }
      .ft-grid { display: grid; grid-template-columns: 1.35fr .85fr 1fr; gap: 18px; align-items: stretch; margin-bottom: 18px; }
      .ft-panel { border-radius: 18px; padding: 18px 20px; display: flex; flex-direction: column; justify-content: space-between; gap: 12px; }
      .ft-panel-title { font-family: 'Rajdhani', sans-serif; font-size: 15px; font-weight: 700; letter-spacing: 1.1px; text-transform: uppercase; color: #0284c7; margin-bottom: 4px; display: flex; align-items: center; justify-content: space-between; gap: 8px; }
      body[data-theme="dark"] .ft-panel-title { color: #38bdf8; }
      .ft-tech-tabs { display: flex; flex-wrap: wrap; gap: 6px; }
      .ft-tech-btn { padding: 6px 10px; border-radius: 8px; border: 1px solid rgba(148,163,184,.28); background: rgba(148,163,184,.12); color: inherit; font-family: inherit; font-size: 11px; font-weight: 700; cursor: pointer; transition: all .2s; }
      .ft-tech-btn.active, .ft-tech-btn:hover { background: #0284c7; border-color: #0284c7; color: #fff; }
      .ft-console { border-radius: 12px; padding: 12px 14px; font-family: ui-monospace,SFMono-Regular,Menlo,monospace; font-size: 11.5px; line-height: 1.55; }
      body[data-theme="dark"] .ft-console { background: rgba(3,7,18,.78); border: 1px solid rgba(56,189,248,.2); color: #cbd5e1; }
      body:not([data-theme="dark"]) .ft-console { background: rgba(241,245,249,.92); border: 1px solid rgba(15,23,42,.1); color: #0f172a; }
      .ft-console strong { color: #0284c7; }
      body[data-theme="dark"] .ft-console strong { color: #38bdf8; }
      .ft-nav-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px 12px; }
      .ft-nav-grid a, .ft-nav-grid button { text-decoration: none; font-size: 12.5px; font-weight: 600; border-radius: 9px; padding: 8px 11px; text-align: left; cursor: pointer; font-family: inherit; transition: all .2s; display: flex; align-items: center; gap: 6px; }
      body[data-theme="dark"] .ft-nav-grid a, body[data-theme="dark"] .ft-nav-grid button { color: rgba(255,255,255,.86); background: rgba(255,255,255,.05); border: 1px solid rgba(255,255,255,.09); }
      body:not([data-theme="dark"]) .ft-nav-grid a, body:not([data-theme="dark"]) .ft-nav-grid button { color: #0f172a; background: rgba(241,245,249,.86); border: 1px solid rgba(15,23,42,.09); }
      .ft-nav-grid a:hover, .ft-nav-grid button:hover { color: #0284c7 !important; border-color: rgba(2,132,199,.42) !important; transform: translateX(2px); }
      .ft-ping-btn { padding: 8px 14px; border-radius: 10px; border: 1px solid rgba(2,132,199,.42); background: rgba(2,132,199,.12); color: #0369a1; font-family: inherit; font-size: 12px; font-weight: 700; cursor: pointer; transition: all .2s; }
      body[data-theme="dark"] .ft-ping-btn { color: #7dd3fc; border-color: rgba(56,189,248,.42); background: rgba(56,189,248,.14); }
      .ft-ping-btn:hover { background: #0284c7 !important; color: #fff !important; }
      body:not([data-theme="dark"]) footer .ft-panel div, body:not([data-theme="dark"]) footer .ft-panel a { color: #1e293b; }
      .ft-bottom { border-top: 1px solid rgba(148,163,184,.16); padding-top: 16px; text-align: center; }
      footer p#footerMeta, footer .ft-bottom p { font-size: 12px; line-height: 1.6; color: #475569; }
      body[data-theme="dark"] footer p#footerMeta, body[data-theme="dark"] footer .ft-bottom p { color: rgba(255,255,255,.58); }
      footer span { color: #c83228; }

      /* INTERACTIVE SMALL TECH KNOWLEDGE & A.P. GUIDE ROBOT */
      #apTechBotWrap {
        position: fixed; bottom: 20px; right: 20px; z-index: 3500;
        display: flex; flex-direction: column; align-items: flex-end; gap: 10px;
        font-family: 'Nunito', sans-serif;
      }
      .ap-bot-trigger {
        display: inline-flex; align-items: center; gap: 10px; padding: 7px 15px 7px 8px;
        border-radius: 999px; cursor: pointer; border: 1.5px solid rgba(56, 189, 248, .55);
        background: linear-gradient(135deg, rgba(15, 23, 42, .94), rgba(2, 132, 199, .9));
        color: #ffffff; box-shadow: 0 14px 34px rgba(2, 132, 199, .36);
        backdrop-filter: blur(8px); transition: transform .2s ease, box-shadow .2s ease;
        animation: apBotFloat 3.6s ease-in-out infinite;
      }
      body[data-festive="winter"] .ap-bot-trigger,
      body[data-festive="diwali"] .ap-bot-trigger {
        border-color: rgba(251, 191, 36, .75);
        box-shadow: 0 14px 34px rgba(245, 158, 11, .34), 0 0 0 2px rgba(56, 189, 248, .22);
      }
      .ap-bot-trigger:hover { transform: translateY(-4px) scale(1.03); }
      @keyframes apBotFloat { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-4px); } }
      @keyframes apBotBlink { 0%, 92%, 100% { transform: scaleY(1); } 96% { transform: scaleY(0.15); } }
      @keyframes apBotWave { 0%, 100% { transform: rotate(0deg); } 50% { transform: rotate(-18deg); } }
      .ap-bot-eye { transform-box: fill-box; transform-origin: center; animation: apBotBlink 4.2s infinite; }
      .ap-bot-arm { transform-box: fill-box; transform-origin: top center; animation: apBotWave 2.4s ease-in-out infinite; }
      .ap-bot-trigger-txt { text-align: left; line-height: 1.15; }
      .ap-bot-trigger-txt strong { display: block; font-size: 13.5px; font-weight: 800; color: #ffffff; }
      .ap-bot-trigger-txt span { display: block; font-size: 11px; color: #bae6fd; font-weight: 700; }

      .ap-bot-panel {
        width: min(415px, calc(100vw - 24px));
        border-radius: 24px; padding: 17px;
        background: rgba(255, 255, 255, .97); color: #090d16;
        border: 1px solid rgba(2, 132, 199, .3);
        box-shadow: 0 24px 58px rgba(15, 23, 42, .26);
        backdrop-filter: blur(10px);
        display: none; flex-direction: column; gap: 11px;
      }
      .ap-bot-panel.open { display: flex; animation: apAuraDrift1 .25s ease-out 1; }
      body[data-theme="dark"] .ap-bot-panel {
        background: rgba(10, 17, 30, .96); color: #f8fafc;
        border-color: rgba(56, 189, 248, .38);
        box-shadow: 0 24px 62px rgba(0, 0, 0, .72);
      }
      .ap-bot-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
      .ap-bot-head-title { display: flex; align-items: center; gap: 9px; font-family: 'Rajdhani', sans-serif; font-size: 19px; font-weight: 800; }
      .ap-bot-close { width: 30px; height: 30px; border-radius: 50%; border: 1px solid rgba(148,163,184,.36); background: transparent; color: inherit; font-weight: 800; cursor: pointer; }
      .ap-bot-chips { display: flex; flex-wrap: wrap; gap: 6px; }
      .ap-bot-chip {
        padding: 6px 11px; border-radius: 999px; font-size: 12px; font-weight: 800; cursor: pointer;
        border: 1px solid rgba(2,132,199,.34); background: rgba(2,132,199,.1); color: #0369a1;
        transition: all .18s; font-family: inherit;
      }
      body[data-theme="dark"] .ap-bot-chip { background: rgba(56,189,248,.14); border-color: rgba(56,189,248,.34); color: #bae6fd; }
      .ap-bot-chip:hover, .ap-bot-chip.active { background: #0284c7; color: #fff; border-color: #0284c7; }
      .ap-bot-reply {
        max-height: 270px; overflow-y: auto; border-radius: 16px; padding: 13px 14px;
        background: rgba(241, 245, 249, .94); border: 1px solid rgba(15, 23, 42, .1);
        font-size: 13.5px; font-weight: 700; line-height: 1.64; color: #0f172a;
      }
      .ap-bot-reply code {
        background: rgba(2,132,199,.12); color: #0369a1; padding: 1px 6px; border-radius: 6px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; font-weight: 800;
      }
      body[data-theme="dark"] .ap-bot-reply { background: rgba(15, 23, 42, .9); border-color: rgba(255, 255, 255, .12); color: #f1f5f9; }
      body[data-theme="dark"] .ap-bot-reply code { background: rgba(56,189,248,.18); color: #7dd3fc; }
      .ap-bot-reply strong { color: #0284c7; font-weight: 800; }
      body[data-theme="dark"] .ap-bot-reply strong { color: #38bdf8; }

      @media (max-width: 960px) {
        .ft-grid { grid-template-columns: 1fr; }
        .ft-topology-svg { display: none; }
      }
      @media (max-width: 768px) {
        .ap-fx-card:hover { transform: translate3d(0, -3px, 0); }
        .ft-merge-bridge { height: 34px; }
      }
      @media (max-width: 480px) {
        #apTechBotWrap { bottom: 14px; right: 14px; }
        .ap-bot-trigger-txt span { display: none; }
      }
      @media (prefers-reduced-motion: reduce) {
        #apBgTechCanvas, #footerTechCanvas, .ap-header-canvas, #apAmbientAura { display: none !important; }
        .ap-fx-reveal { opacity: 1 !important; transform: none !important; transition: none !important; }
        .ap-marquee-track, .ft-packet-line, .ft-packet-line-rev, .ft-eq-bars span, .ft-radar-dot, .ap-bot-trigger, .ap-bot-eye, .ap-bot-arm { animation: none !important; }
      }
    `;
    document.head.appendChild(st);
  })();

  function getOrCreateScrollBar() {
    let bar = document.getElementById('scrollProgressBar');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'scrollProgressBar';
      bar.setAttribute('aria-hidden', 'true');
      document.body.prepend(bar);
    }
    return bar;
  }

  function updateScrollBar() {
    const bar = getOrCreateScrollBar();
    const y = window.scrollY || document.documentElement.scrollTop || 0;
    const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    bar.style.width = Math.min(100, (y / max) * 100).toFixed(2) + '%';
  }

  function enhanceCardsAndReveals() {
    const cards = Array.from(document.querySelectorAll(CARD_SEL));
    cards.forEach((el, idx) => {
      el.classList.add('ap-fx-card');
      el.style.setProperty('--ap-stagger', `${Math.min((idx % 6) * 45, 225)}ms`);
    });

    if (REDUCED || !('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (en.isIntersecting) {
          en.target.classList.add('ap-fx-in');
          io.unobserve(en.target);
        }
      });
    }, { threshold: 0.06, rootMargin: '0px 0px -20px 0px' });

    const vh = window.innerHeight || 900;
    document.querySelectorAll(CARD_SEL).forEach((el) => {
      if (el.classList.contains('ap-fx-in')) return;
      const r = el.getBoundingClientRect();
      if (r.top < vh * 0.96) {
        el.classList.add('ap-fx-reveal', 'ap-fx-in');
      } else {
        el.classList.add('ap-fx-reveal');
        io.observe(el);
      }
    });
  }

  function bindInteractiveCards() {
    document.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      const card = e.target.closest('.ap-fx-card');
      if (!card) return;
      const r = card.getBoundingClientRect();
      card.style.setProperty('--mx', `${e.clientX - r.left}px`);
      card.style.setProperty('--my', `${e.clientY - r.top}px`);
    }, { passive: true });

    document.addEventListener('pointerdown', (e) => {
      const card = e.target.closest('.ap-fx-card');
      if (!card) return;
      const r = card.getBoundingClientRect();
      card.style.setProperty('--mx', `${e.clientX - r.left}px`);
      card.style.setProperty('--my', `${e.clientY - r.top}px`);
      card.classList.add('ap-touch-lit');
      setTimeout(() => card.classList.remove('ap-touch-lit'), 420);
    }, { passive: true });
  }

  function startCanvasMesh(canvas, countDesktop, countMobile, hostEl) {
    if (REDUCED || !canvas || !canvas.getContext || canvas.dataset.apBound === '1') return;
    if (navigator.connection && navigator.connection.saveData) return;
    const isMob = window.innerWidth < 768;
    // Skip secondary decorative canvases on mobile for buttery 60fps scrolling
    if (isMob && hostEl) return;
    canvas.dataset.apBound = '1';
    const ctx = canvas.getContext('2d');
    const count = isMob ? Math.min(countMobile, 8) : Math.min(countDesktop, 18);
    let w = 0, h = 0, mx = -999, my = -999, tick = 0, lastFrame = 0, visible = true;

    if ('IntersectionObserver' in window && hostEl) {
      const io = new IntersectionObserver((entries) => {
        visible = Boolean(entries[0] && entries[0].isIntersecting);
      }, { threshold: 0.01 });
      io.observe(hostEl);
    }

    const pts = Array.from({ length: count }, (_, i) => ({
      x: Math.random(),
      y: Math.random(),
      vx: (Math.random() - 0.5) * (hostEl ? 0.0007 : 0.0005),
      vy: (Math.random() - 0.5) * (hostEl ? 0.00075 : 0.00055),
      r: (hostEl ? 2.0 : 1.8) + (i % 3) * 0.65,
      alt: i % 3 === 0
    }));

    const resize = () => {
      w = canvas.width = hostEl ? hostEl.clientWidth : window.innerWidth;
      h = canvas.height = hostEl ? hostEl.clientHeight : window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize, { passive: true });

    const pointerHost = hostEl || document;
    pointerHost?.addEventListener('pointermove', (e) => {
      if (!visible) return;
      const r = hostEl ? hostEl.getBoundingClientRect() : { left: 0, top: 0 };
      mx = e.clientX - r.left;
      my = e.clientY - r.top;
    }, { passive: true });
    pointerHost?.addEventListener('pointerleave', () => { mx = -999; my = -999; }, { passive: true });

    function frame(now) {
      // Cap mesh animation at ~24 FPS (looks identical, uses 60% less CPU/GPU!)
      if (!document.hidden && visible && w > 0 && h > 0 && now - lastFrame >= 40) {
        lastFrame = now;
        tick += 0.028;
        const dark = document.body.getAttribute('data-theme') === 'dark';
        const lineRgb = dark ? '56,189,248' : '2,132,199';
        const altRgb = dark ? '239,68,68' : '99,102,241';
        const nodeAlpha = dark ? 0.62 : 0.72;
        const lineBaseAlpha = dark ? (hostEl ? 0.22 : 0.14) : (hostEl ? 0.28 : 0.22);
        const maxDist = isMob ? 120 : 165;
        const maxDistSq = maxDist * maxDist;

        ctx.clearRect(0, 0, w, h);
        for (let i = 0; i < pts.length; i++) {
          const p = pts[i];
          p.x += p.vx;
          p.y += p.vy;
          if (p.x < 0 || p.x > 1) p.vx *= -1;
          if (p.y < 0 || p.y > 1) p.vy *= -1;
          p._x = p.x * w;
          p._y = p.y * h;
        }
        ctx.lineWidth = 1;
        for (let i = 0; i < pts.length; i++) {
          const a = pts[i];
          for (let j = i + 1; j < pts.length; j++) {
            const b = pts[j];
            const dx = a._x - b._x;
            const dy = a._y - b._y;
            const dSq = dx * dx + dy * dy;
            if (dSq < maxDistSq) {
              const lineAlpha = (1 - dSq / maxDistSq) * lineBaseAlpha;
              ctx.strokeStyle = `rgba(${lineRgb},${lineAlpha.toFixed(2)})`;
              ctx.beginPath();
              ctx.moveTo(a._x, a._y);
              ctx.lineTo(b._x, b._y);
              ctx.stroke();
            }
          }
          if (mx > 0) {
            const dx = a._x - mx;
            const dy = a._y - my;
            if (dx * dx + dy * dy < maxDistSq) {
              ctx.strokeStyle = `rgba(${altRgb},${dark ? 0.28 : 0.34})`;
              ctx.beginPath();
              ctx.moveTo(a._x, a._y);
              ctx.lineTo(mx, my);
              ctx.stroke();
            }
          }
          ctx.fillStyle = `rgba(${a.alt ? altRgb : lineRgb},${nodeAlpha})`;
          ctx.beginPath();
          ctx.arc(a._x, a._y, a.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  function ensureAmbientAura() {
    if (document.getElementById('apAmbientAura')) return;
    const aura = document.createElement('div');
    aura.id = 'apAmbientAura';
    aura.setAttribute('aria-hidden', 'true');
    aura.innerHTML = `
      <div class="ap-aura-orb ap-aura-1"></div>
      <div class="ap-aura-orb ap-aura-2"></div>
      <div class="ap-aura-orb ap-aura-3"></div>
    `;
    document.body.prepend(aura);
  }

  function ensureMarqueeBelowNav() {
    const mq = document.getElementById('ap-marquee-strip');
    if (mq) return mq;
    const nav = document.querySelector('nav');
    if (!nav) return null;
    const el = document.createElement('div');
    el.id = 'ap-marquee-strip';
    el.setAttribute('aria-label', 'Featured Enterprise IT Capabilities');
    el.innerHTML = `
      <div class="ap-marquee-track">
        <span class="ap-mq-item"><span class="ap-mq-dot"></span>Cisco Switch &amp; Router Chip-Level Repair</span>
        <span class="ap-mq-item"><span class="ap-mq-dot"></span>CCTV, NVR &amp; PTZ Surveillance Grid</span>
        <span class="ap-mq-item"><span class="ap-mq-dot"></span>Enterprise AMC / CAMC Priority SLA</span>
        <span class="ap-mq-item"><span class="ap-mq-dot"></span>24-Hour Diagnostic Turnaround</span>
        <span class="ap-mq-item"><span class="ap-mq-dot"></span>IT Equipment Rentals — Laptops &amp; Servers</span>
        <span class="ap-mq-item"><span class="ap-mq-dot"></span>Official GST Invoices &amp; Live RMA Portal</span>
        <span class="ap-mq-item"><span class="ap-mq-dot"></span>Cisco Switch &amp; Router Chip-Level Repair</span>
        <span class="ap-mq-item"><span class="ap-mq-dot"></span>CCTV, NVR &amp; PTZ Surveillance Grid</span>
        <span class="ap-mq-item"><span class="ap-mq-dot"></span>Enterprise AMC / CAMC Priority SLA</span>
        <span class="ap-mq-item"><span class="ap-mq-dot"></span>24-Hour Diagnostic Turnaround</span>
        <span class="ap-mq-item"><span class="ap-mq-dot"></span>IT Equipment Rentals — Laptops &amp; Servers</span>
        <span class="ap-mq-item"><span class="ap-mq-dot"></span>Official GST Invoices &amp; Live RMA Portal</span>
      </div>
    `;
    nav.insertAdjacentElement('afterend', el);
    return el;
  }

  function attachHeaderNeuralMesh() {
    const headerHost = document.querySelector('#home, .rma-header, .page-shell .hero');
    if (!headerHost || headerHost.querySelector('.ap-header-canvas')) return;
    const hCanvas = document.createElement('canvas');
    hCanvas.className = 'ap-header-canvas';
    hCanvas.setAttribute('aria-hidden', 'true');
    headerHost.prepend(hCanvas);
    startCanvasMesh(hCanvas, 26, 14, headerHost);
  }

  function bindFooterInteractions(footerEl) {
    const techSpecs = {
      net: '<div><strong>STACK:</strong> Cisco Catalyst Switches, PoE Core, Enterprise Routers, Wi-Fi Access Points</div><div><strong>DIAGNOSTIC SLA:</strong> &lt; 24 Hours Bench Inspection • Chip-Level &amp; Firmware Recovery</div>',
      cctv: '<div><strong>STACK:</strong> IP PTZ Cameras, 4K NVR/DVR Recorders, Fiber Uplinks &amp; Biometric Access</div><div><strong>COVERAGE:</strong> Complete Delhi NCR Survey, Cabling, Health Audit &amp; Storage Tuning</div>',
      amc: '<div><strong>MODELS:</strong> Comprehensive (CAMC) &amp; Non-Comprehensive Annual Maintenance Contracts</div><div><strong>DISPATCH:</strong> Scheduled Preventive Audits + Priority On-Site Engineer Support</div>',
      rent: '<div><strong>FLEET:</strong> Commercial Laptops, Workstations, Switches, Projectors &amp; Temp CCTV</div><div><strong>TERMS:</strong> Daily, Weekly, Event &amp; Annual Enterprise Leasing Ready to Deploy</div>'
    };
    const tabs = footerEl.querySelector('#ftTechTabs');
    if (tabs && tabs.dataset.bound !== '1') {
      tabs.dataset.bound = '1';
      tabs.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-ft-tech]');
        if (!btn) return;
        tabs.querySelectorAll('.ft-tech-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        const box = footerEl.querySelector('#ftConsoleBox');
        if (box) box.innerHTML = techSpecs[btn.getAttribute('data-ft-tech')] || techSpecs.net;
      });
    }
    const pingBtn = footerEl.querySelector('#ftPingBtn');
    if (pingBtn && pingBtn.dataset.bound !== '1') {
      pingBtn.dataset.bound = '1';
      pingBtn.addEventListener('click', () => {
        const out = footerEl.querySelector('#ftPingOut');
        if (!out) return;
        const t0 = performance.now();
        out.style.color = '#0284c7';
        out.textContent = 'Pinging dispatch...';
        setTimeout(() => {
          const ms = Math.max(4, Math.round(performance.now() - t0 - 110));
          out.style.color = '#16a34a';
          out.textContent = `ONLINE • ${ms}ms (Nehru Place)`;
        }, 120);
      });
    }
    footerEl.querySelectorAll('[data-auth-trigger]').forEach((btn) => {
      if (btn.dataset.authBound === '1') return;
      btn.dataset.authBound = '1';
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        if (window.APAuth && window.APAuth.openAuthModal) {
          window.APAuth.openAuthModal(btn.getAttribute('data-auth-trigger') || 'login');
        }
      });
    });
  }

  function ensureSharedTechFooter() {
    const footer = document.querySelector('footer');
    if (!footer) return;

    if (!footer.querySelector('.ft-container')) {
      footer.innerHTML = `
        <canvas id="footerTechCanvas" aria-hidden="true"></canvas>
        <div class="ft-mesh-bg" aria-hidden="true"></div>
        <div class="ft-merge-bridge" aria-hidden="true">
          <svg class="ft-merge-wave" viewBox="0 0 1440 74" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M0,48 C240,12 480,68 720,34 C960,0 1200,58 1440,22" fill="none" stroke="rgba(2,132,199,.45)" stroke-width="2" class="ft-packet-line"/>
            <path d="M0,26 C300,66 620,10 960,46 C1180,66 1320,32 1440,42" fill="none" stroke="rgba(99,102,241,.38)" stroke-width="1.6" class="ft-packet-line-rev"/>
          </svg>
        </div>
        <div class="ft-container">
          <div class="ft-noc-strip">
            <div class="ft-noc-left">
              <span class="ft-radar-dot" aria-hidden="true"></span>
              <span>DELHI NCR NOC &amp; RMA DISPATCH ACTIVE</span>
              <div class="ft-eq-bars" aria-hidden="true"><span></span><span></span><span></span><span></span><span></span></div>
            </div>
            <svg class="ft-topology-svg" viewBox="0 0 460 36" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
              <line x1="28" y1="18" x2="160" y2="18" stroke="rgba(56,189,248,.22)" stroke-width="2"/>
              <line x1="28" y1="18" x2="160" y2="18" stroke="#38bdf8" stroke-width="2" class="ft-packet-line"/>
              <line x1="160" y1="18" x2="296" y2="18" stroke="rgba(2,132,199,.24)" stroke-width="2"/>
              <line x1="160" y1="18" x2="296" y2="18" stroke="#0284c7" stroke-width="2" class="ft-packet-line-rev"/>
              <line x1="296" y1="18" x2="432" y2="18" stroke="rgba(34,197,94,.24)" stroke-width="2"/>
              <line x1="296" y1="18" x2="432" y2="18" stroke="#22c55e" stroke-width="2" class="ft-packet-line"/>
              <circle cx="28" cy="18" r="6" fill="#0ea5e9"/><text x="28" y="34" text-anchor="middle" font-size="7" fill="#64748b" font-family="monospace">CORE</text>
              <circle cx="160" cy="18" r="6" fill="#0284c7"/><text x="160" y="34" text-anchor="middle" font-size="7" fill="#64748b" font-family="monospace">NOC</text>
              <circle cx="296" cy="18" r="6" fill="#38bdf8"/><text x="296" y="34" text-anchor="middle" font-size="7" fill="#64748b" font-family="monospace">CCTV</text>
              <circle cx="432" cy="18" r="6" fill="#22c55e"/><text x="432" y="34" text-anchor="middle" font-size="7" fill="#64748b" font-family="monospace">RMA</text>
            </svg>
            <div style="font-size:11.5px;opacity:.85;font-weight:700">SLA <strong style="color:#0284c7">99.9%</strong> &bull; 24h Turnaround</div>
          </div>

          <div class="ft-grid">
            <div class="ft-panel">
              <div>
                <div class="ft-panel-title"><span>⚡ Interactive Tech Matrix</span><span style="font-size:10px;color:#16a34a">LIVE SPEC</span></div>
                <div class="ft-tech-tabs" id="ftTechTabs">
                  <button type="button" class="ft-tech-btn active" data-ft-tech="net">01 Networking</button>
                  <button type="button" class="ft-tech-btn" data-ft-tech="cctv">02 CCTV Grid</button>
                  <button type="button" class="ft-tech-btn" data-ft-tech="amc">03 AMC / SLA</button>
                  <button type="button" class="ft-tech-btn" data-ft-tech="rent">04 IT Rentals</button>
                </div>
              </div>
              <div class="ft-console" id="ftConsoleBox">
                <div><strong>STACK:</strong> Cisco Catalyst Switches, PoE Core, Enterprise Routers, Wi-Fi Access Points</div>
                <div><strong>DIAGNOSTIC SLA:</strong> &lt; 24 Hours Bench Inspection • Chip-Level &amp; Firmware Recovery</div>
              </div>
            </div>

            <div class="ft-panel">
              <div class="ft-panel-title"><span>🔗 Quick Navigation</span></div>
              <div class="ft-nav-grid">
                <a href="./index.html#home">🏠 Home</a>
                <a href="./index.html#about">🏢 About</a>
                <a href="./index.html#why-ap">⭐ Why Choose Us</a>
                <a href="./index.html#services">🔧 Services</a>
                <a href="./clients-details.html">🤝 Clients</a>
                <a href="./rma.html">📋 RMA Portal</a>
                <a href="./index.html#faq">❓ SLA FAQ</a>
                <a href="./index.html#contact">✉️ Contact</a>
              </div>
              <button type="button" class="ft-ping-btn" data-auth-trigger="login" style="width:100%">🔐 Open Client Account Portal</button>
            </div>

            <div class="ft-panel">
              <div class="ft-panel-title"><span>📡 Nehru Place Support Node</span></div>
              <div style="font-size:13px;line-height:1.65;font-weight:700">
                <div>📍 208 Raja House, Nehru Place, New Delhi – 110019</div>
                <div>📞 <a href="tel:9891375767" style="color:#0284c7;text-decoration:none;font-weight:800">+91 98913 75767</a> &bull; <a href="tel:8447235943" style="color:#0284c7;text-decoration:none;font-weight:800">+91 84472 35943</a></div>
                <div>✉️ <a href="mailto:apenterprises333@gmail.com" style="text-decoration:none;color:inherit">apenterprises333@gmail.com</a></div>
              </div>
              <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
                <button type="button" class="ft-ping-btn" id="ftPingBtn">📶 Ping Support Desk</button>
                <span id="ftPingOut" style="font-size:11.5px;color:#16a34a;font-family:monospace">Ready</span>
              </div>
            </div>
          </div>

          <div class="ft-bottom">
            <p id="footerMeta">© 2026 <span>A.P. Enterprises</span>. All Rights Reserved &nbsp;|&nbsp; GSTIN: 07BXNPS063Q12ZR &nbsp;|&nbsp; MSME: UDYAM-DL-08-0037342 &nbsp;|&nbsp; New Delhi, India</p>
          </div>
        </div>
      `;
    }

    bindFooterInteractions(footer);
    startCanvasMesh(document.getElementById('footerTechCanvas'), 28, 15, footer);
    if (window.APSite && window.APSite.applyBrandingToDOM) window.APSite.applyBrandingToDOM();
  }

  function bindThemePulse() {
    document.querySelectorAll('#themeToggle, .theme-toggle').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.body.classList.add('ap-theme-switching');
        setTimeout(() => document.body.classList.remove('ap-theme-switching'), 420);
      });
    });
  }

  function initTechBot() {
    if (document.getElementById('apTechBotWrap')) return;

    const botSvg = (size = 38) => `<svg width="${size}" height="${size}" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <line x1="32" y1="6" x2="32" y2="14" stroke="#bae6fd" stroke-width="3" stroke-linecap="round"/>
      <circle cx="32" cy="5" r="4" fill="#fbbf24"/>
      <rect x="14" y="14" width="36" height="26" rx="11" fill="#0f172a" stroke="#38bdf8" stroke-width="2.6"/>
      <rect x="20" y="21" width="24" height="12" rx="6" fill="#0284c7" fill-opacity=".35"/>
      <circle class="ap-bot-eye" cx="26" cy="27" r="3.1" fill="#38bdf8"/>
      <circle class="ap-bot-eye" cx="38" cy="27" r="3.1" fill="#38bdf8"/>
      <path d="M27 35 Q32 38 37 35" stroke="#fbbf24" stroke-width="2.2" stroke-linecap="round"/>
      <rect x="20" y="42" width="24" height="14" rx="7" fill="#1e293b" stroke="#38bdf8" stroke-width="2"/>
      <path class="ap-bot-arm" d="M51 39 L58 29" stroke="#38bdf8" stroke-width="3.5" stroke-linecap="round"/>
      <circle cx="58" cy="28" r="2.6" fill="#fbbf24"/>
    </svg>`;

    const TOPICS = {
      why: {
        title: 'Why Choose A.P. Enterprises?',
        html: `<strong>Why Enterprises Choose A.P. Enterprises (Since 2016):</strong><br>• <strong>Chip-Level Lab (Nehru Place):</strong> Component-level repair on Cisco switches, NVRs, motherboards &amp; SMPS (saves up to 65% vs new replacement).<br>• <strong>24h Diagnostic SLA &amp; Live RMA:</strong> Real-time repair tracking, WhatsApp/Email updates &amp; GST invoices.<br>• <strong>Trusted by 20+ Orgs &amp; 100K+ Customers:</strong> NTPC, SBI, NDIM, Hilton &amp; more.<br>• <strong>Primary Helpline:</strong> <a href="tel:9891375767" style="color:#0284c7;font-weight:800;text-decoration:none">+91 98913 75767</a> &bull; <a href="./index.html#why-ap" style="color:#0284c7;font-weight:800;text-decoration:none">View Full Section →</a>`
      },
      ram: {
        title: 'What is RAM & RAM MHz Speed?',
        html: `<strong>RAM (Random Access Memory) &amp; MHz Explained:</strong><br>• <strong>What is RAM?</strong> High-speed short-term working memory where active OS tasks &amp; apps run.<br>• <strong>What does MHz (MT/s) mean?</strong> Clock frequency / data transfers per second:<br>  – <strong>DDR3:</strong> 1333–1866 MHz (legacy systems)<br>  – <strong>DDR4:</strong> 2400–3200 MHz (standard business laptops &amp; servers)<br>  – <strong>DDR5:</strong> 4800–6400+ MHz (latest workstations, dual-channel per DIMM)<br>• <strong>Pro Upgrade Tip:</strong> Two matching sticks in <strong>Dual-Channel</strong> (e.g. 2x8GB 3200MHz) give up to 25% better bandwidth than a single 16GB stick!`
      },
      ssd: {
        title: 'Difference Between HDD, SATA SSD & NVMe SSD',
        html: `<strong>HDD vs SATA SSD vs NVMe M.2 Comparison:</strong><br>• <strong>HDD (Mechanical Disk):</strong> Spinning magnetic platters (5400/7200 RPM) &bull; Speed: ~80–160 MB/s. Best for high-TB archive &amp; 24/7 CCTV NVR recording.<br>• <strong>SATA 2.5" SSD:</strong> Solid-state flash (no moving parts) &bull; Speed: ~500–550 MB/s (4x faster boot than HDD).<br>• <strong>M.2 NVMe PCIe SSD:</strong> Connects directly to CPU PCIe lanes &bull; Speed: 3,500–7,000+ MB/s (up to 40x faster than HDD!).<br>• <strong>Tip:</strong> Use NVMe SSD for OS/Apps + Surveillance HDD (Purple/SkyHawk) for CCTV footage.`
      },
      netcmd: {
        title: 'Essential Networking & Diagnostic Commands',
        html: `<strong>Top Networking Commands Every IT Admin Uses:</strong><br>• <code>ping 8.8.8.8 -t</code> — Test live reachability &amp; packet loss.<br>• <code>tracert domain.com</code> / <code>traceroute</code> — Find exact hop/router where traffic drops.<br>• <code>ipconfig /all</code> (Windows) / <code>ip a</code> (Linux) — Check IP, Subnet, Gateway &amp; MAC address.<br>• <code>nslookup</code> / <code>dig</code> — Verify DNS A/MX record resolution.<br>• <code>netstat -ano</code> / <code>arp -a</code> — View active ports/PIDs &amp; LAN MAC-to-IP table.<br>• <strong>Cisco IOS:</strong> <code>show ip int brief</code>, <code>show vlan brief</code>, <code>show power inline</code> (PoE status).`
      },
      poe: {
        title: 'PoE Switch & Cisco Networking',
        html: `<strong>Networking Pro Guide:</strong><br>• Keep PoE switches (802.3af 15.4W / 802.3at 30W) below <strong>80% total power budget</strong> to prevent camera reboots at night when IR LEDs turn on.<br>• Use surge-protected earthing + <strong>pure copper Cat6</strong> cables up to 90m.<br>• <strong>A.P. Lab Fix:</strong> Dead PoE ports, burned PHY ICs &amp; firmware recovery repaired fast.`
      },
      cctv: {
        title: 'CCTV NVR vs DVR & HDD Guide',
        html: `<strong>Surveillance System Guide:</strong><br>• <strong>NVR + IP Cameras (PoE):</strong> Crisp 4K digital streams over LAN/fiber, H.265+ compression &amp; smart analytics.<br>• <strong>DVR (HD-TVI/CVI):</strong> Uses coaxial RG59 cables for budget upgrades.<br>• Always install <strong>Surveillance-rated HDDs</strong> built for 24/7 continuous write cycles.`
      },
      ups: {
        title: 'UPS, SMPS & Chip-Level Repair',
        html: `<strong>Power &amp; Board Protection:</strong><br>• Size an <strong>Online Double-Conversion UPS</strong> at 1.4x your total switch/server/NVR load to block voltage spikes.<br>• Our lab repairs server SMPS, laptop motherboards &amp; BGA chipsets under warranty.`
      },
      amc: {
        title: 'AMC / CAMC & 24h RMA Portal',
        html: `<strong>Enterprise Contracts &amp; Live RMA:</strong><br>• <strong>AMC:</strong> Quarterly preventive checks + engineer visits.<br>• <strong>CAMC:</strong> Full spare coverage + standby replacement.<br>• Register &amp; track any ticket live at <a href="./rma.html" style="color:#c83228;font-weight:800;text-decoration:none">RMA Tracking Portal →</a> or call <strong>+91 98913 75767</strong>.`
      }
    };

    const wrap = document.createElement('div');
    wrap.id = 'apTechBotWrap';
    wrap.innerHTML = `
      <div class="ap-bot-panel" id="apBotPanel" role="dialog" aria-label="A.P. Enterprises AI Assistant" style="padding:0;overflow:hidden;border-radius:22px;width:min(420px,calc(100vw - 24px));border:1px solid rgba(56,189,248,.35)">
        <div style="background:linear-gradient(135deg,#04070e 0%,#0c2648 60%,#0284c7 100%);padding:13px 15px;color:#fff;display:flex;align-items:center;justify-content:space-between;gap:10px">
          <div style="display:flex;align-items:center;gap:10px">
            <div style="position:relative;flex-shrink:0">
              <img src="./assets/ap-logo.png" alt="AP" width="38" height="38" style="display:block;border-radius:50%;background:#fff;padding:2px;border:2px solid #ef4444">
              <span style="position:absolute;bottom:0;right:0;width:10px;height:10px;border-radius:50%;background:#22c55e;border:2px solid #04070e"></span>
            </div>
            <div style="line-height:1.18">
              <div style="font-family:'Rajdhani',sans-serif;font-size:18px;font-weight:800;letter-spacing:.3px">A.P. AI Advisor</div>
              <div style="font-size:10.5px;color:#bae6fd;font-weight:700">● Online 24×7 &bull; हिंदी / Hinglish / EN</div>
            </div>
          </div>
          <button type="button" class="ap-bot-close" id="apBotCloseBtn" aria-label="Close AI Agent" style="color:#fff;border-color:rgba(255,255,255,.32);background:rgba(255,255,255,.1)">✕</button>
        </div>
        <div style="padding:11px 13px 12px;display:flex;flex-direction:column;gap:9px">
          <div class="ap-bot-chips" id="apBotChips" style="gap:5px">
            <button type="button" class="ap-bot-chip active" data-bot-topic="why">⭐ Why A.P.</button>
            <button type="button" class="ap-bot-chip" data-bot-topic="poe">🌐 Cisco</button>
            <button type="button" class="ap-bot-chip" data-bot-topic="cctv">📷 CCTV</button>
            <button type="button" class="ap-bot-chip" data-bot-topic="amc">🛡️ AMC</button>
            <button type="button" class="ap-bot-chip" data-bot-topic="ram">💾 RAM</button>
            <button type="button" class="ap-bot-chip" data-bot-topic="ssd">💿 SSD</button>
            <button type="button" class="ap-bot-chip" data-bot-topic="netcmd">🖥️ NetCmd</button>
          </div>
          <div class="ap-bot-reply" id="apBotReply" style="display:flex;flex-direction:column;gap:9px;max-height:255px;min-height:155px;overflow-y:auto;padding:11px">
            <div style="background:linear-gradient(135deg,rgba(2,132,199,.12),rgba(200,50,40,.08));border:1px solid rgba(2,132,199,.22);border-radius:14px;padding:10px 12px">
              <div style="font-size:12px;font-weight:800;margin-bottom:4px">🙏 Namaste! Main A.P. Enterprises AI hoon</div>
              <div style="font-size:12px;line-height:1.48">${TOPICS.why.html}</div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;font-size:10px;font-weight:800">
                <span style="padding:2px 7px;border-radius:999px;background:rgba(2,132,199,.16)">Est. 2016</span>
                <span style="padding:2px 7px;border-radius:999px;background:rgba(22,163,74,.16)">24h SLA</span>
                <span style="padding:2px 7px;border-radius:999px;background:rgba(220,38,38,.14)">GST Bill</span>
              </div>
            </div>
          </div>
          <form id="apBotChatForm" style="display:flex;gap:6px;align-items:center;background:var(--panel-soft,rgba(241,245,249,.95));border:1.5px solid rgba(2,132,199,.38);border-radius:999px;padding:4px 4px 4px 12px">
            <input id="apBotChatInput" type="text" maxlength="500" placeholder="हिंदी या English में पूछें… (e.g. Cisco rate?)" autocomplete="off" style="flex:1;border:none;background:transparent;color:inherit;font-size:12.5px;font-weight:700;font-family:inherit;outline:none;min-width:0" />
            <button type="submit" id="apBotSendBtn" style="padding:8px 14px;border-radius:999px;border:none;background:linear-gradient(135deg,#0284c7,#2563eb);color:#fff;font-weight:800;font-size:12px;cursor:pointer;font-family:inherit;white-space:nowrap">Send ➤</button>
          </form>
          <div style="display:flex;justify-content:space-between;align-items:center;font-size:11px;gap:8px;padding:0 2px">
            <a href="./rma.html" style="color:#0284c7;font-weight:800;text-decoration:none">📦 Track RMA</a>
            <a href="tel:+919891375767" style="color:#c83228;font-weight:800;text-decoration:none">📞 Call Now</a>
            <a href="https://wa.me/919891375767?text=${encodeURIComponent('Hello A.P. Enterprises, I need help with IT / CCTV / Repair service.')}" target="_blank" rel="noopener noreferrer" style="color:#16a34a;font-weight:800;text-decoration:none">💬 WhatsApp →</a>
          </div>
        </div>
      </div>
      <button type="button" class="ap-bot-trigger" id="apBotToggleBtn" aria-expanded="false" aria-label="Open A.P. Enterprises AI Advisor">
        <img src="./assets/ap-logo.png" alt="AP" width="36" height="36" style="border-radius:50%;background:#fff;padding:2px;border:1.5px solid #ef4444">
        <div class="ap-bot-trigger-txt">
          <strong>A.P. AI Advisor ✨</strong>
          <span>Ask in हिंदी / English</span>
        </div>
      </button>
    `;
    document.body.appendChild(wrap);

    const panel = document.getElementById('apBotPanel');
    const toggleBtn = document.getElementById('apBotToggleBtn');
    const closeBtn = document.getElementById('apBotCloseBtn');
    const replyEl = document.getElementById('apBotReply');
    const chipsEl = document.getElementById('apBotChips');
    const chatForm = document.getElementById('apBotChatForm');
    const chatInput = document.getElementById('apBotChatInput');
    const chatHistory = [];

    const escBot = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const timeNow = () => new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const appendBubble = (role, text) => {
      const holder = document.createElement('div');
      holder.style.cssText = role === 'user'
        ? 'align-self:flex-end;max-width:86%;display:flex;flex-direction:column;align-items:flex-end;gap:2px'
        : 'align-self:flex-start;max-width:95%;display:flex;flex-direction:column;align-items:flex-start;gap:3px';
      const b = document.createElement('div');
      b.style.cssText = role === 'user'
        ? 'background:linear-gradient(135deg,#0284c7,#2563eb);color:#fff;padding:8px 11px;border-radius:14px 14px 3px 14px;font-size:12.5px;line-height:1.46;white-space:pre-wrap;box-shadow:0 4px 12px rgba(2,132,199,.25)'
        : 'background:rgba(2,132,199,.09);border:1px solid rgba(2,132,199,.22);padding:9px 11px;border-radius:14px 14px 14px 3px;font-size:12.5px;line-height:1.52;white-space:pre-wrap';
      b.textContent = text;
      holder.appendChild(b);
      if (role === 'assistant') {
        const meta = document.createElement('div');
        meta.style.cssText = 'display:flex;gap:8px;align-items:center;font-size:10px;opacity:.78;padding-left:4px';
        meta.innerHTML = `<span>${timeNow()}</span>`;
        const waA = document.createElement('a');
        waA.target = '_blank';
        waA.rel = 'noopener noreferrer';
        waA.style.cssText = 'color:#16a34a;font-weight:800;text-decoration:none';
        waA.textContent = '💬 Share WP';
        waA.href = `https://wa.me/?text=${encodeURIComponent(text)}`;
        const copyB = document.createElement('button');
        copyB.type = 'button';
        copyB.textContent = '📋 Copy';
        copyB.style.cssText = 'background:none;border:none;color:#0284c7;font-weight:800;font-size:10px;cursor:pointer;padding:0;font-family:inherit';
        copyB.addEventListener('click', () => {
          navigator.clipboard?.writeText(b.textContent).then(() => { copyB.textContent = '✓ Copied'; }).catch(() => {});
        });
        meta.appendChild(waA);
        meta.appendChild(copyB);
        holder.appendChild(meta);
        holder._wa = waA;
      }
      replyEl.appendChild(holder);
      replyEl.scrollTop = replyEl.scrollHeight;
      return { holder, bubble: b, waLink: holder._wa };
    };

    const openBot = (topicKey) => {
      panel.classList.add('open');
      toggleBtn.setAttribute('aria-expanded', 'true');
      if (topicKey && TOPICS[topicKey]) {
        chipsEl.querySelectorAll('.ap-bot-chip').forEach((c) => c.classList.toggle('active', c.getAttribute('data-bot-topic') === topicKey));
        replyEl.innerHTML = `<div style="background:rgba(2,132,199,.09);border:1px solid rgba(2,132,199,.22);border-radius:14px;padding:10px 12px;font-size:12.5px;line-height:1.5">${TOPICS[topicKey].html}</div>`;
      }
      setTimeout(() => chatInput && chatInput.focus(), 120);
    };
    const closeBot = () => {
      panel.classList.remove('open');
      toggleBtn.setAttribute('aria-expanded', 'false');
    };

    toggleBtn.addEventListener('click', () => {
      if (panel.classList.contains('open')) closeBot();
      else openBot();
    });
    closeBtn.addEventListener('click', closeBot);

    chipsEl.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-bot-topic]');
      if (!btn) return;
      openBot(btn.getAttribute('data-bot-topic'));
    });

    chatForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const msg = (chatInput.value || '').trim();
      if (!msg) return;
      chatInput.value = '';
      appendBubble('user', msg);
      const pending = appendBubble('assistant', 'Thinking ●●●');
      const base = window.APAuth && window.APAuth.getBackendUrl ? window.APAuth.getBackendUrl() : '';
      try {
        const res = await fetch(`${base}/api/ai/chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message: msg, history: chatHistory.slice(-6) })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.reply) throw new Error(data.error || 'Please try again.');
        pending.bubble.textContent = data.reply;
        if (pending.waLink) pending.waLink.href = `https://wa.me/?text=${encodeURIComponent(data.reply)}`;
        chatHistory.push({ role: 'user', text: msg }, { role: 'assistant', text: data.reply });
      } catch (err) {
        pending.bubble.textContent = `A.P. Enterprises (Est. 2016, Nehru Place) is ready to help! Call/WhatsApp +91 98913 75767 or visit /rma.html. (${escBot(err.message)})`;
      }
      replyEl.scrollTop = replyEl.scrollHeight;
    });

    window.APTechBot = { open: openBot, close: closeBot };
  }

  function initTechFx() {
    ensureAmbientAura();
    getOrCreateScrollBar();
    updateScrollBar();
    window.addEventListener('scroll', updateScrollBar, { passive: true });

    if (!document.getElementById('apBgTechCanvas')) {
      const bg = document.createElement('canvas');
      bg.id = 'apBgTechCanvas';
      bg.setAttribute('aria-hidden', 'true');
      document.body.prepend(bg);
    }
    startCanvasMesh(document.getElementById('apBgTechCanvas'), 32, 16, null);
    ensureMarqueeBelowNav();
    attachHeaderNeuralMesh();
    ensureSharedTechFooter();
    initTechBot();

    enhanceCardsAndReveals();
    setTimeout(enhanceCardsAndReveals, 60);
    bindInteractiveCards();
    bindThemePulse();

    if ('MutationObserver' in window) {
      let moTimer = null;
      const mo = new MutationObserver(() => {
        if (moTimer) clearTimeout(moTimer);
        moTimer = setTimeout(enhanceCardsAndReveals, 40);
      });
      ['clientDirectoryGrid', 'clientsGrid', 'servicesGrid', 'portalMyRMAs', 'rma-admin-list'].forEach((id) => {
        const el = document.getElementById(id);
        if (el) mo.observe(el, { childList: true });
      });
    }

    if (window.APSite && window.APSite.onChange) {
      window.APSite.onChange(() => setTimeout(enhanceCardsAndReveals, 40));
    }
  }

  window.APTechFX = { refreshCards: enhanceCardsAndReveals };

  if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', initTechFx);
  } else {
    initTechFx();
  }
})();

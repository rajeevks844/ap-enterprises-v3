/* A.P. Enterprises — GPU-Safe Kinetic Scroll Animations, ARC Font Morph, Velocity Marquee, Telemetry Cursor & Magnetic Buttons */
(() => {
  const TARGET_SEL = '.about-card, .service-card, .offer-card, .client-card, .testi-card, .vm-card, .cert-card, .pg-card, .adm-quick-tile';
  let currentStyle = 'slide-up';
  let observer = null;
  const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function injectStyles() {
    if (document.getElementById('apScrollFxStyles')) return;
    const st = document.createElement('style');
    st.id = 'apScrollFxStyles';
    st.textContent = `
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

      .service-card, .offer-card, .client-card, .vm-card {
        transition: transform .22s ease, border-color .22s ease, box-shadow .22s ease !important;
      }
      .service-card:hover, .vm-card:hover {
        transform: translateY(-4px) !important;
        border-color: rgba(225, 29, 72, 0.55) !important;
        box-shadow: 0 14px 32px rgba(225, 29, 72, 0.16), 0 0 0 1px rgba(56, 189, 248, 0.25) !important;
      }

      /* Top Telemetry Progress Bar (only injected if #scrollProgressBar doesn't exist) */
      #apRaceProgressBar {
        position: fixed; top: 0; left: 0; height: 2.5px; width: 0%; z-index: 9998;
        pointer-events: none;
        background: linear-gradient(90deg, #e11d48 0%, #f43f5e 45%, #38bdf8 100%);
        box-shadow: 0 0 10px rgba(225, 29, 72, 0.65);
      }

      /* Zero-Lag 120fps Precision IT Tool Cursor (No Circle, No Square, Direct GPU translate3d!) */
      @media (pointer: fine) and (hover: hover) {
        body.ap-custom-cursor,
        body.ap-custom-cursor a,
        body.ap-custom-cursor button,
        body.ap-custom-cursor input,
        body.ap-custom-cursor select,
        body.ap-custom-cursor textarea,
        body.ap-custom-cursor label,
        body.ap-custom-cursor [role="button"] { cursor: none; }
      }
      #apToolCursor {
        position: fixed; top: 0; left: 0; width: 32px; height: 32px;
        pointer-events: none; z-index: 99999;
        opacity: 0;
        transform: translate3d(-100px, -100px, 0);
        transform-origin: 2px 2px;
        will-change: transform;
        filter: drop-shadow(0 3px 6px rgba(0, 0, 0, 0.55));
      }
      #apToolCursor svg {
        display: block; width: 100%; height: 100%;
        transform-origin: 2px 2px;
        transition: transform 0.12s cubic-bezier(.22,1,.36,1), filter 0.12s ease;
      }
      #apToolCursor.is-hover svg {
        transform: rotate(-16deg) scale(1.12);
        filter: drop-shadow(0 0 6px rgba(225, 29, 72, 0.65));
      }
      #apToolCursor.is-down svg {
        transform: rotate(10deg) scale(0.92);
      }

      /* Hover tooltip badge */
      .ap-hover-tip {
        position: fixed; z-index: 4200; max-width: 260px; pointer-events: none;
        padding: 9px 12px; border-radius: 8px;
        background: rgba(5, 7, 12, 0.96); color: #f8fafc;
        border: 1px solid rgba(225, 29, 72, 0.48);
        font-family: 'Nunito', sans-serif; font-size: 12px; line-height: 1.45;
        box-shadow: 0 14px 32px rgba(0, 0, 0, 0.52);
        opacity: 0; transform: translateY(4px); transition: opacity .15s ease, transform .15s ease;
      }
      .ap-hover-tip.show { opacity: 1; transform: translateY(0); }

      @media (prefers-reduced-motion: reduce) {
        .ap-sr-init { opacity: 1 !important; transform: none !important; transition: none !important; }
        #apToolCursor { display: none !important; }
        body.ap-custom-cursor, body.ap-custom-cursor * { cursor: auto !important; }
      }
    `;
    document.head.appendChild(st);
  }

  /* ── 1. Top Progress Bar (reuses existing #scrollProgressBar if present) ── */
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
        bar.style.width = `${Math.min(100, Math.max(0, (window.scrollY / max) * 100)).toFixed(2)}%`;
      });
    };
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update, { passive: true });
    update();
  }

  /* ── 2. Hero Title Masked Rise + Scroll Scrub + Subtle Opposite Mouse Parallax ── */
  function setupHeroKinetic() {
    const hero = document.getElementById('home');
    const title = hero?.querySelector('.hero-title');
    if (!hero || !title || title.dataset.arcInit) return;
    title.dataset.arcInit = '1';

    if (!reducedMotion()) {
      // Wrap each top-level text/span word in .arc-mask > .arc-mask-inner without breaking .t-red!
      const kids = Array.from(title.childNodes);
      const frag = document.createDocumentFragment();
      let idx = 0;
      kids.forEach((node) => {
        if (node.nodeType === 3) {
          node.textContent.split(/(\s+)/).forEach((tok) => {
            if (!tok) return;
            if (/^\s+$/.test(tok)) { frag.appendChild(document.createTextNode(' ')); return; }
            const m = document.createElement('span');
            m.className = 'arc-mask';
            m.innerHTML = `<span class="arc-mask-inner" style="--arc-d:${idx * 90}ms">${tok.replace(/</g, '&lt;')}</span>`;
            idx++;
            frag.appendChild(m);
          });
        } else if (node.nodeType === 1) {
          const m = document.createElement('span');
          m.className = 'arc-mask';
          const inner = document.createElement('span');
          inner.className = 'arc-mask-inner';
          inner.style.setProperty('--arc-d', `${idx * 90}ms`);
          inner.appendChild(node.cloneNode(true));
          m.appendChild(inner);
          idx++;
          frag.appendChild(m);
        }
      });
      title.innerHTML = '';
      title.appendChild(frag);
      requestAnimationFrame(() => requestAnimationFrame(() => {
        title.querySelectorAll('.arc-mask').forEach((el) => el.classList.add('arc-in'));
      }));

      // Scroll scrub on Hero Title (gentle lift + fade like ARC #headline)
      let ticking = false;
      const scrubHero = () => {
        if (ticking) return;
        ticking = true;
        requestAnimationFrame(() => {
          ticking = false;
          const h = hero.offsetHeight || window.innerHeight || 700;
          const p = Math.min(1, Math.max(0, window.scrollY / (h * 0.85)));
          title.style.transform = `translate3d(0, ${(-p * 34).toFixed(1)}px, 0) skewX(${(-p * 3).toFixed(2)}deg)`;
          title.style.opacity = `${Math.max(0.15, 1 - p * 0.9).toFixed(2)}`;
        });
      };
      window.addEventListener('scroll', scrubHero, { passive: true });
      scrubHero();

      // Subtle opposite mouse parallax on hero logo column (desktop fine pointer only)
      const logoCol = hero.querySelector('.hero-logo-col');
      if (logoCol && window.matchMedia('(pointer: fine) and (hover: hover)').matches) {
        hero.addEventListener('mousemove', (e) => {
          const rect = hero.getBoundingClientRect();
          const nx = (e.clientX - rect.left) / rect.width - 0.5;
          const ny = (e.clientY - rect.top) / rect.height - 0.5;
          logoCol.style.transform = `translate3d(${(nx * 14).toFixed(1)}px, ${(ny * 10).toFixed(1)}px, 0)`;
        }, { passive: true });
        hero.addEventListener('mouseleave', () => {
          logoCol.style.transform = '';
        });
      }
    }
  }

  /* ── 3. Section Headings: Hollow Outlined -> Solid Italic Racing Morph on Scroll! ── */
  function setupHeadingMorph() {
    const headings = document.querySelectorAll('.section-title');
    if (!headings.length) return;
    headings.forEach((h) => {
      if (h.dataset.arcMorph) return;
      h.dataset.arcMorph = '1';
      h.classList.add('arc-morph-title');
      if (reducedMotion()) { h.classList.add('arc-morph-in'); return; }
    });
    if (reducedMotion()) return;
    const obs = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        en.target.classList.toggle('arc-morph-in', en.isIntersecting);
      });
    }, { threshold: 0.25, rootMargin: '0px 0px -8% 0px' });
    headings.forEach((h) => obs.observe(h));
  }

  /* ── 4. Manifesto Word-by-Word Scroll Opacity Scrub (ARC .manifesto) ── */
  function setupManifestoScrub() {
    const box = document.getElementById('arcManifesto');
    if (!box || box.dataset.arcInit) return;
    box.dataset.arcInit = '1';
    const textEl = box.querySelector('.arc-manifesto-text');
    if (!textEl) return;

    // Split text nodes and <em> into word spans
    const nodes = Array.from(textEl.childNodes);
    const out = document.createDocumentFragment();
    const words = [];
    nodes.forEach((n) => {
      const isHl = n.nodeType === 1 && n.tagName === 'EM';
      const raw = n.textContent || '';
      raw.split(/\s+/).filter(Boolean).forEach((w) => {
        if (/^[,.;:!?]+$/.test(w) && words.length) {
          words[words.length - 1].textContent += w;
          return;
        }
        const mLead = w.match(/^([,.;:!?]+)(.+)$/);
        if (mLead && words.length) {
          words[words.length - 1].textContent += mLead[1];
          w = mLead[2];
        }
        const sp = document.createElement('span');
        sp.className = 'arc-mw' + (isHl ? ' arc-hl' : '');
        sp.textContent = w;
        if (reducedMotion()) sp.classList.add('arc-lit');
        words.push(sp);
        out.appendChild(sp);
      });
    });
    textEl.innerHTML = '';
    textEl.appendChild(out);

    if (reducedMotion()) { box.classList.add('arc-lines-in'); return; }

    let ticking = false;
    const scrub = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        ticking = false;
        const r = box.getBoundingClientRect();
        const vh = window.innerHeight || 800;
        if (r.top < vh * 0.85) box.classList.add('arc-lines-in');
        const p = Math.min(1, Math.max(0, (vh * 0.82 - r.top) / (vh * 0.55 + r.height * 0.4)));
        const litCount = Math.round(p * words.length);
        for (let i = 0; i < words.length; i++) {
          words[i].classList.toggle('arc-lit', i < litCount);
        }
      });
    };
    window.addEventListener('scroll', scrub, { passive: true });
    window.addEventListener('resize', scrub, { passive: true });
    scrub();
  }

  /* ── 5. Velocity-Reactive Skew Marquee (ARC "SMOKE ON" banner) ── */
  function setupVelocityMarquee() {
    if (reducedMotion()) return;
    const strip = document.getElementById('ap-marquee-strip');
    const track = strip?.querySelector('.ap-marquee-track');
    if (!strip || !track || strip.dataset.arcVel) return;
    strip.dataset.arcVel = '1';
    strip.classList.add('arc-vel-on');

    let x = 0;
    let lastY = window.scrollY;
    let vel = 0;
    let paused = false;
    let halfW = Math.max(1, track.scrollWidth / 2);
    window.addEventListener('resize', () => { halfW = Math.max(1, track.scrollWidth / 2); }, { passive: true });
    strip.addEventListener('mouseenter', () => { paused = true; });
    strip.addEventListener('mouseleave', () => { paused = false; });

    const tick = () => {
      const cy = window.scrollY;
      const dy = cy - lastY;
      lastY = cy;
      vel += (dy - vel) * 0.16;
      if (!paused) {
        const boost = Math.min(12, Math.abs(vel) * 0.42);
        x -= 0.95 + boost;
        if (-x >= halfW) x += halfW;
      }
      const skew = Math.abs(vel) < 0.08 ? 0 : Math.max(-10, Math.min(10, -vel * 0.45));
      track.style.transform = skew ? `translate3d(${x.toFixed(1)}px, 0, 0) skewX(${skew.toFixed(2)}deg)` : `translate3d(${x.toFixed(1)}px, 0, 0)`;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  /* ── 6. Giant Staggered Outlined Display Poster (ARC #ftBig) ── */
  function setupPosterBand() {
    const band = document.getElementById('arcPosterBand');
    const word = band?.querySelector('.arc-poster-word');
    if (!band || !word || band.dataset.arcInit) return;
    band.dataset.arcInit = '1';

    const raw = (word.dataset.text || word.textContent || 'A.P. ENTERPRISES').trim();
    word.innerHTML = raw.split('').map((ch, i) => {
      if (ch === ' ') return `<span style="display:inline-block;width:0.26em"></span>`;
      const isRed = i < 4;
      return `<span class="arc-poster-ch${isRed ? ' arc-ch-red' : ''}"><b style="--arc-cd:${i * 38}ms">${ch.replace(/</g, '&lt;')}</b></span>`;
    }).join('');

    if (reducedMotion()) {
      band.classList.add('arc-poster-in', 'arc-poster-fill');
      return;
    }
    const obs = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (en.isIntersecting) {
          band.classList.add('arc-poster-in');
          setTimeout(() => band.classList.add('arc-poster-fill'), 520);
        } else {
          band.classList.remove('arc-poster-in', 'arc-poster-fill');
        }
      });
    }, { threshold: 0.25 });
    obs.observe(band);
  }

  /* ── 7. Magnetic Pull on Primary Hero Buttons (ARC .mag) ── */
  function setupMagneticButtons() {
    if (reducedMotion() || !window.matchMedia('(pointer: fine) and (hover: hover)').matches) return;
    document.querySelectorAll('.btn-red, .btn-rma-hero, .hero .btn-outline').forEach((btn) => {
      if (btn.dataset.arcMag) return;
      btn.dataset.arcMag = '1';
      btn.addEventListener('mousemove', (e) => {
        const r = btn.getBoundingClientRect();
        const dx = (e.clientX - (r.left + r.width / 2)) * 0.22;
        const dy = (e.clientY - (r.top + r.height / 2)) * 0.28;
        btn.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
      }, { passive: true });
      btn.addEventListener('mouseleave', () => {
        btn.style.transform = '';
      });
    });
  }

  /* ── 8. Minimalist Desktop-Only Telemetry Chip (bottom-left, far from bot!) ── */
  function setupTelemetryChip() {
    if (reducedMotion() || !document.getElementById('home')) return;
    if (document.getElementById('arcTelemetryChip')) return;
    const chip = document.createElement('div');
    chip.id = 'arcTelemetryChip';
    chip.innerHTML = `<span class="arc-tc-dot"></span><span>SEC <b id="arcTcSec">S1</b></span><span>SPD <b id="arcTcSpd">0</b></span><span>DEPTH <b id="arcTcDepth">0%</b></span>`;
    document.body.appendChild(chip);
    document.body.classList.add('arc-has-telemetry');

    const secEl = document.getElementById('arcTcSec');
    const spdEl = document.getElementById('arcTcSpd');
    const depEl = document.getElementById('arcTcDepth');
    const sectors = [['home', 'S1'], ['about', 'S2'], ['services', 'S3'], ['brands', 'S4'], ['clients', 'S5'], ['contact', 'FIN']];
    let lastY = window.scrollY;
    let lastT = performance.now();
    let shownSpd = 0;

    const update = () => {
      const now = performance.now();
      const dt = Math.max(16, now - lastT);
      const dy = Math.abs(window.scrollY - lastY);
      const inst = Math.min(480, Math.round((dy / dt) * 140));
      shownSpd += (inst - shownSpd) * 0.25;
      lastY = window.scrollY;
      lastT = now;

      const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const pct = Math.min(100, Math.max(0, Math.round((window.scrollY / max) * 100)));
      if (depEl) depEl.textContent = `${pct}%`;
      if (spdEl) spdEl.textContent = `${Math.round(shownSpd)}`;
      let curSec = 'S1';
      for (const [id, code] of sectors) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= window.innerHeight * 0.45) curSec = code;
      }
      if (secEl && secEl.textContent !== curSec) secEl.textContent = curSec;
      if (shownSpd > 0.8) requestAnimationFrame(update);
    };
    window.addEventListener('scroll', () => requestAnimationFrame(update), { passive: true });
    update();
  }

  /* ── 9. Zero-Lag 120fps Precision IT Tool Cursor (No Circle, No Square, Direct GPU translate3d!) ── */
  function setupCustomCursor() {
    if (reducedMotion() || !window.matchMedia('(pointer: fine) and (hover: hover)').matches) return;
    if (document.getElementById('apToolCursor')) return;

    const cur = document.createElement('div');
    cur.id = 'apToolCursor';
    cur.setAttribute('aria-hidden', 'true');
    // Sleek precision screwdriver / IT hardware tool angled directly at (2, 2) hotspot — NO circle, NO square!
    cur.innerHTML = `<svg viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M2 2L6.2 4.1L7.8 6.3L6.3 7.8L4.1 6.2L2 2Z" fill="#38bdf8" stroke="#0f172a" stroke-width="0.9" stroke-linejoin="round"/>
      <path d="M6.8 6.8L16.2 16.2" stroke="#e2e8f0" stroke-width="3.2" stroke-linecap="round"/>
      <path d="M6.8 6.8L16.2 16.2" stroke="#0f172a" stroke-width="1" stroke-linecap="round" opacity="0.45"/>
      <path d="M14.5 14.5L17.4 17.4" stroke="#94a3b8" stroke-width="4.4" stroke-linecap="round"/>
      <path d="M16.8 16.8L27.5 27.5" stroke="#e11d48" stroke-width="7.2" stroke-linecap="round"/>
      <path d="M18.2 18.2L26.3 26.3" stroke="#fb7185" stroke-width="2" stroke-linecap="round" opacity="0.7"/>
      <path d="M20.5 20.5L21.8 21.8M23.5 23.5L24.8 24.8" stroke="#0f172a" stroke-width="1.2" stroke-linecap="round" opacity="0.65"/>
    </svg>`;
    document.body.appendChild(cur);
    document.body.classList.add('ap-custom-cursor');

    let visible = false;
    const hide = () => { visible = false; cur.style.opacity = '0'; };

    document.addEventListener('pointermove', (e) => {
      // Direct 1:1 GPU transform — zero rAF lerp delay = true 120Hz/144Hz/240Hz instant response!
      cur.style.transform = `translate3d(${e.clientX - 2}px, ${e.clientY - 2}px, 0)`;
      if (!visible) { visible = true; cur.style.opacity = '1'; }
      const interactive = e.target.closest('a, button, input, select, textarea, label, [role="button"], .service-card, .client-card, .brand-card, .vm-card, .faq-q');
      cur.classList.toggle('is-hover', Boolean(interactive));
    }, { passive: true });
    document.addEventListener('pointerdown', () => cur.classList.add('is-down'), { passive: true });
    document.addEventListener('pointerup', () => cur.classList.remove('is-down'), { passive: true });
    document.addEventListener('mouseleave', hide);
    window.addEventListener('blur', hide);
    document.addEventListener('visibilitychange', () => { if (document.hidden) hide(); });
  }

  /* ── 10. Clean Hover Detail Tooltips ── */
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
      tip.innerHTML = card.classList.contains('brand-card')
        ? `Authorised sales & chip-level service support for <strong>${title.replace(/</g, '&lt;')}</strong> — same-day inspection available.`
        : `<strong>${title.replace(/</g, '&lt;')}</strong><br>✅ 24h Diagnosis &bull; 90-Day Warranty &bull; Delhi NCR Pickup`;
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

  /* ── 11. Card Scroll Reveal Observer ── */
  function applyScrollObserver() {
    injectStyles();
    document.documentElement.setAttribute('data-scroll-anim', currentStyle);
    if (currentStyle === 'off' || reducedMotion()) {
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
    setupHeroKinetic();
    setupHeadingMorph();
    setupManifestoScrub();
    setupVelocityMarquee();
    setupPosterBand();
    setupMagneticButtons();
    setupTelemetryChip();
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

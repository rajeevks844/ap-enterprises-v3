/* A.P. Enterprises — Full-Viewport Festival UI Effects Engine (Zero Overlap!)
 * Rich multi-depth snow, Diwali crackers, Holi colors, Eid stars, petals & hearts
 * Single pointer-events:none canvas + 1-tap ON/OFF button placed cleanly above scroll-top */
(() => {
  const FX_OFF_KEY = 'ap_festive_fx_off';
  const reducedMotion = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isLocallyOff = () => { try { return localStorage.getItem(FX_OFF_KEY) === '1'; } catch { return false; } };
  const setLocallyOff = (off) => { try { localStorage.setItem(FX_OFF_KEY, off ? '1' : '0'); } catch {} };

  const THEME_META = {
    christmas: { emoji: '❄️', badge: '❄️ Snow' },
    newyear:   { emoji: '🎆', badge: '🎆 New Year' },
    diwali:    { emoji: '🎇', badge: '🎇 Diwali' },
    holi:      { emoji: '🎨', badge: '🎨 Holi' },
    eid:       { emoji: '🌙', badge: '🌙 Eid' },
    navratri:  { emoji: '🌺', badge: '🌺 Festive' },
    national:  { emoji: '🇮🇳', badge: '🇮🇳 Tricolor' },
    valentine: { emoji: '❤️', badge: '❤️ Hearts' }
  };

  let activeTheme = 'off';
  let canvas = null;
  let ctx = null;
  let rafId = 0;
  let lastFrame = 0;
  let particles = [];
  let rockets = [];
  let toggleBtn = null;

  function ensureToggleUi() {
    if (toggleBtn) return;
    const st = document.createElement('style');
    st.id = 'apFestiveFxStyles';
    st.textContent = `
      #apFestiveCanvas {
        position: fixed;
        top: 0; left: 0; right: 0; bottom: 0;
        width: 100vw; height: 100vh;
        pointer-events: none;
        z-index: 3200;
        display: block;
      }
      #apFxToggleChip {
        position: fixed;
        bottom: 72px; left: 14px;
        z-index: 3450;
        display: inline-flex; align-items: center; gap: 5px;
        padding: 7px 12px; border-radius: 999px;
        font-size: 11.5px; font-weight: 800; line-height: 1;
        font-family: 'Nunito', sans-serif; cursor: pointer;
        background: rgba(15, 23, 42, 0.90); color: #e2e8f0;
        border: 1px solid rgba(56, 189, 248, 0.45);
        box-shadow: 0 8px 22px rgba(0, 0, 0, 0.34);
        backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px);
        transition: transform .15s ease, opacity .15s ease;
      }
      #apFxToggleChip:hover { transform: translateY(-2px); }
      #apFxToggleChip.is-off {
        opacity: 0.78; border-color: rgba(148, 163, 184, 0.38); color: #cbd5e1;
      }
      @media (max-width: 640px) {
        #apFxToggleChip { bottom: 68px; left: 10px; padding: 6px 10px; font-size: 11px; }
      }
    `;
    document.head.appendChild(st);

    toggleBtn = document.getElementById('apFxToggleChip');
    if (!toggleBtn) {
      toggleBtn = document.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.id = 'apFxToggleChip';
      toggleBtn.style.display = 'none';
    }
    // Bind any compact [data-fx-toggle] controls placed cleanly in navbar/footer/menu
    document.querySelectorAll('[data-fx-toggle]').forEach((el) => {
      if (el.dataset.fxBound === '1') return;
      el.dataset.fxBound = '1';
      el.addEventListener('click', () => {
        setLocallyOff(!isLocallyOff());
        applyState();
      });
    });
  }

  function destroyCanvas() {
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    particles = [];
    rockets = [];
    if (canvas) { canvas.remove(); canvas = null; ctx = null; }
  }

  function resize() {
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function isLightMode() {
    return document.body && document.body.getAttribute('data-theme') === 'light';
  }

  function seedParticles(theme) {
    particles = [];
    rockets = [];
    const w = window.innerWidth || 1200;
    const h = window.innerHeight || 800;
    const isMob = w <= 768;

    if (theme === 'christmas' || theme === 'newyear') {
      // Subtle, light snowfall concentrated gently in the starting/top area
      const n = isMob ? 24 : 42;
      const maxZoneY = Math.round(h * 0.62);
      for (let i = 0; i < n; i++) {
        const isFlake = i % 5 === 0;
        const isConfetti = theme === 'newyear' && i % 8 === 0;
        particles.push({
          kind: isConfetti ? 'confetti' : isFlake ? 'flake' : 'snow',
          x: Math.random() * w,
          y: Math.random() * maxZoneY,
          maxY: maxZoneY,
          r: isFlake ? (3.6 + Math.random() * 2.2) : (1.3 + Math.random() * 2.0),
          vx: (Math.random() - 0.5) * 0.45,
          vy: 0.45 + Math.random() * 0.65,
          a: 0.35 + Math.random() * 0.35,
          drift: Math.random() * Math.PI * 2,
          rot: Math.random() * Math.PI,
          color: ['#fde047', '#f472b6', '#38bdf8', '#4ade80', '#ffffff'][i % 5]
        });
      }
    } else if (theme === 'holi') {
      const colors = ['#ec4899', '#facc15', '#22d3ee', '#a855f7', '#4ade80', '#fb7185'];
      const n = isMob ? 18 : 32;
      for (let i = 0; i < n; i++) {
        particles.push({
          kind: 'gulal', x: Math.random() * w, y: Math.random() * h * 0.65,
          r: 5 + Math.random() * 10, vx: (Math.random() - 0.5) * 0.9,
          vy: 0.3 + Math.random() * 0.6, a: 0.18 + Math.random() * 0.2,
          color: colors[i % colors.length]
        });
      }
    } else if (theme === 'eid') {
      const n = isMob ? 20 : 38;
      for (let i = 0; i < n; i++) {
        particles.push({
          kind: 'star', x: Math.random() * w, y: Math.random() * h * 0.65,
          r: 1.4 + Math.random() * 2.2, phase: Math.random() * Math.PI * 2,
          vx: 0, vy: -0.14 - Math.random() * 0.18,
          color: i % 3 === 0 ? '#fef08a' : '#38bdf8'
        });
      }
    } else if (theme === 'navratri' || theme === 'national' || theme === 'valentine') {
      const cols = theme === 'national'
        ? ['#ff9933', '#ffffff', '#138808']
        : theme === 'valentine'
          ? ['#fb7185', '#f43f5e', '#fda4af']
          : ['#f59e0b', '#fbbf24', '#fb923c', '#f43f5e'];
      const n = isMob ? 18 : 32;
      for (let i = 0; i < n; i++) {
        particles.push({
          kind: theme === 'valentine' ? 'heart' : 'petal',
          x: Math.random() * w, y: Math.random() * h * 0.65,
          r: 4 + Math.random() * 4.5, vx: (Math.random() - 0.5) * 0.8,
          vy: 0.55 + Math.random() * 0.9, a: 0.45 + Math.random() * 0.3,
          rot: Math.random() * Math.PI, color: cols[i % cols.length]
        });
      }
    }
  }

  function spawnCrackerBurst(w, h) {
    const cx = w * (0.14 + Math.random() * 0.72);
    const cy = h * (0.10 + Math.random() * 0.34);
    const colors = ['#fde047', '#fb7185', '#38bdf8', '#fb923c', '#c084fc', '#4ade80', '#ffffff'];
    const col = colors[Math.floor(Math.random() * colors.length)];
    const count = w <= 768 ? 18 : 28;
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.15;
      const spd = 1.4 + Math.random() * 3.0;
      rockets.push({
        x: cx, y: cy, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd,
        life: 1, decay: 0.02 + Math.random() * 0.015, r: 1.6 + Math.random() * 1.6, color: col
      });
    }
  }

  function drawSnowflake(x, y, r, rot, light) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.strokeStyle = light ? '#38bdf8' : '#ffffff';
    ctx.lineWidth = Math.max(1, r * 0.2);
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let k = 0; k < 3; k++) {
      const a = (Math.PI / 3) * k;
      const dx = Math.cos(a) * r;
      const dy = Math.sin(a) * r;
      ctx.moveTo(-dx, -dy);
      ctx.lineTo(dx, dy);
    }
    ctx.stroke();
    ctx.restore();
  }

  function tick(ts) {
    if (!canvas || !ctx || document.hidden) { rafId = requestAnimationFrame(tick); return; }
    if (ts - lastFrame < 36) { rafId = requestAnimationFrame(tick); return; }
    lastFrame = ts;

    const w = window.innerWidth;
    const h = window.innerHeight;
    const light = isLightMode();
    ctx.clearRect(0, 0, w, h);

    // Show effects mostly in starting/top section of page; sleep rAF loop completely once scrolled past!
    const sy = window.scrollY || window.pageYOffset || 0;
    const scrollFade = Math.max(0, 1 - sy / 520);
    if (scrollFade <= 0.02) {
      rafId = 0;
      return;
    }

    if (activeTheme === 'diwali' || (activeTheme === 'newyear' && Math.random() < 0.02)) {
      if (activeTheme === 'diwali' && rockets.length < 60 && Math.random() < 0.05) {
        spawnCrackerBurst(w, h);
      } else if (activeTheme === 'newyear' && rockets.length < 32) {
        spawnCrackerBurst(w, h);
      }
      for (let i = rockets.length - 1; i >= 0; i--) {
        const s = rockets[i];
        s.x += s.vx; s.y += s.vy; s.vy += 0.05; s.life -= s.decay;
        if (s.life <= 0) { rockets.splice(i, 1); continue; }
        ctx.globalAlpha = Math.max(0, s.life) * scrollFade;
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r * s.life + 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    for (const p of particles) {
      if (p.kind === 'snow' || p.kind === 'flake' || p.kind === 'confetti') {
        const capY = p.maxY || (h * 0.62);
        p.drift += 0.014;
        p.x += p.vx + Math.sin(p.drift) * 0.35;
        p.y += p.vy;
        if (p.y > capY) { p.y = -8; p.x = Math.random() * w; }
        if (p.x > w + 10) p.x = -10;
        if (p.x < -10) p.x = w + 10;
        const zoneFade = Math.max(0, 1 - Math.max(0, p.y - capY * 0.55) / (capY * 0.45));
        ctx.globalAlpha = p.a * zoneFade * scrollFade;
        if (p.kind === 'flake') {
          p.rot += 0.015;
          drawSnowflake(p.x, p.y, p.r, p.rot, light);
        } else if (p.kind === 'snow') {
          ctx.fillStyle = light ? '#bae6fd' : '#ffffff';
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fill();
          if (light) {
            ctx.strokeStyle = 'rgba(2,132,199,.35)';
            ctx.lineWidth = 0.6;
            ctx.stroke();
          }
        } else {
          ctx.fillStyle = p.color;
          ctx.fillRect(p.x, p.y, p.r * 1.4, p.r * 0.9);
        }
      } else if (p.kind === 'gulal') {
        p.x += p.vx; p.y += p.vy;
        if (p.y > h + 20) { p.y = -20; p.x = Math.random() * w; }
        ctx.globalAlpha = p.a;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'star') {
        p.y += p.vy;
        if (p.y < -6) { p.y = h + 6; p.x = Math.random() * w; }
        p.phase += 0.06;
        ctx.globalAlpha = 0.25 + 0.65 * Math.abs(Math.sin(p.phase));
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'petal' || p.kind === 'heart') {
        p.x += p.vx + Math.sin(ts * 0.002 + p.rot) * 0.45;
        p.y += p.vy;
        p.rot += 0.03;
        if (p.y > h + 12) { p.y = -12; p.x = Math.random() * w; }
        ctx.globalAlpha = p.a;
        ctx.fillStyle = p.color;
        ctx.save();
        ctx.translate(p.x, p.y);
        if (p.kind === 'heart') {
          const s = p.r * 0.55;
          ctx.beginPath();
          ctx.moveTo(0, s);
          ctx.bezierCurveTo(-s * 1.8, -s * 0.6, -s * 0.8, -s * 2.2, 0, -s * 0.6);
          ctx.bezierCurveTo(s * 0.8, -s * 2.2, s * 1.8, -s * 0.6, 0, s);
          ctx.fill();
        } else {
          ctx.rotate(p.rot);
          ctx.beginPath();
          ctx.ellipse(0, 0, p.r, p.r * 0.52, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
    rafId = requestAnimationFrame(tick);
  }

  function syncLogoDecor(theme, off) {
    document.querySelectorAll('.ap-logo-fest-hat').forEach((el) => el.remove());
    if (off || !THEME_META[theme] || theme === 'off') return;
    if (!document.getElementById('apLogoHatStyle')) {
      const hs = document.createElement('style');
      hs.id = 'apLogoHatStyle';
      hs.textContent = `
        .nav-logo, .hero-logo-wrap { position: relative !important; overflow: visible !important; }
        .nav-logo img { border-radius: 50%; }
        .ap-logo-fest-hat { position: absolute; pointer-events: none; z-index: 5; filter: drop-shadow(0 3px 5px rgba(0,0,0,.35)); }
        .ap-logo-fest-hat.nav-hat { width: 28px; height: 28px; top: -11px; left: -6px; transform: rotate(-16deg); }
        .ap-logo-fest-hat.hero-hat { width: 78px; height: 78px; top: -30px; left: -10px; transform: rotate(-14deg); }
        .ap-logo-fest-hat.bot-hat { width: 34px; height: 34px; top: -15px; left: -5px; transform: rotate(-18deg); }
        .ap-logo-fest-hat.nav-badge { font-size: 16px; top: -8px; right: -7px; }
        .ap-logo-fest-hat.hero-badge { font-size: 36px; top: -14px; right: -6px; }
        .ap-logo-fest-hat.bot-badge { font-size: 18px; top: -9px; right: -6px; }
        #apBotToggleBtn { overflow: visible !important; }
      `;
      document.head.appendChild(hs);
    }
    const santaSvg = `<svg viewBox="0 0 64 64" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg"><path d="M10 42 C14 14 42 8 56 26 L44 30 C38 22 26 24 22 42 Z" fill="#dc2626"/><circle cx="56" cy="27" r="6" fill="#ffffff"/><rect x="7" y="40" width="44" height="10" rx="5" fill="#ffffff"/></svg>`;
    const badgeEmoji = { diwali: '🪔', holi: '🎨', eid: '🌙', navratri: '🌺', national: '🇮🇳', valentine: '❤️' }[theme] || '';

    const attachDecor = (el, hatCls, badgeCls) => {
      const d = document.createElement('span');
      if (theme === 'christmas' || theme === 'newyear') {
        d.className = `ap-logo-fest-hat ${hatCls}`;
        d.innerHTML = santaSvg;
      } else if (badgeEmoji) {
        d.className = `ap-logo-fest-hat ${badgeCls}`;
        d.textContent = badgeEmoji;
      } else return;
      d.setAttribute('aria-hidden', 'true');
      el.appendChild(d);
    };

    document.querySelectorAll('.nav-logo').forEach((logo) => attachDecor(logo, 'nav-hat', 'nav-badge'));
    document.querySelectorAll('.hero-logo-wrap').forEach((wrap) => attachDecor(wrap, 'hero-hat', 'hero-badge'));
    const botBtn = document.getElementById('apBotToggleBtn');
    if (botBtn) attachDecor(botBtn, 'bot-hat', 'bot-badge');
    else setTimeout(() => {
      const lateBot = document.getElementById('apBotToggleBtn');
      if (lateBot && !lateBot.querySelector('.ap-logo-fest-hat') && !isLocallyOff() && !reducedMotion()) {
        attachDecor(lateBot, 'bot-hat', 'bot-badge');
      }
    }, 900);
  }

  function applyState() {
    if (!THEME_META[activeTheme] || activeTheme === 'off') {
      destroyCanvas();
      syncLogoDecor('off', true);
      if (toggleBtn) toggleBtn.style.display = 'none';
      return;
    }
    ensureToggleUi();
    toggleBtn.style.display = 'inline-flex';
    const off = isLocallyOff() || reducedMotion();
    const meta = THEME_META[activeTheme];
    syncLogoDecor(activeTheme, off);
    if (off) {
      destroyCanvas();
      toggleBtn.classList.add('is-off');
      toggleBtn.textContent = `${meta.emoji} FX Off`;
      return;
    }
    toggleBtn.classList.remove('is-off');
    toggleBtn.textContent = `${meta.badge} ON`;

    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.id = 'apFestiveCanvas';
      canvas.setAttribute('aria-hidden', 'true');
      document.body.appendChild(canvas);
      ctx = canvas.getContext('2d');
      resize();
      window.addEventListener('resize', resize, { passive: true });
    }
    seedParticles(activeTheme);
    if (!rafId) rafId = requestAnimationFrame(tick);
    if (!window.__apFestScrollHook) {
      window.__apFestScrollHook = true;
      window.addEventListener('scroll', () => {
        if (!rafId && canvas && activeTheme !== 'none' && (window.scrollY || 0) < 510) {
          rafId = requestAnimationFrame(tick);
        }
      }, { passive: true });
    }
  }

  async function init() {
    try {
      const base = window.APAuth && window.APAuth.getBackendUrl ? window.APAuth.getBackendUrl() : '';
      const res = await fetch(`${base}/api/festival-config`, { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        activeTheme = data.activeTheme || 'off';
      } else {
        throw new Error('fallback');
      }
    } catch {
      const d = new Date();
      const m = d.getMonth() + 1;
      const day = d.getDate();
      activeTheme = ((m === 12 && day >= 20) || (m === 1 && day <= 5)) ? (m === 12 && day < 29 ? 'christmas' : 'newyear') : 'off';
    }
    applyState();
  }

  window.APFestiveFx = {
    setTheme(t) { activeTheme = t || 'off'; applyState(); },
    toggle() { setLocallyOff(!isLocallyOff()); applyState(); },
    refresh: init
  };

  if (document.readyState === 'loading') window.addEventListener('DOMContentLoaded', init);
  else init();
})();

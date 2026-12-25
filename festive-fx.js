/* A.P. Enterprises — Lightweight Festival UI Effects Engine (Snow, Diwali Crackers, Holi, Eid, Tricolor, Petals)
 * Single pointer-events:none canvas + 1-tap ON/OFF toggle button (respects prefers-reduced-motion & tab visibility!) */
(() => {
  const FX_OFF_KEY = 'ap_festive_fx_off';
  const reducedMotion = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isLocallyOff = () => { try { return localStorage.getItem(FX_OFF_KEY) === '1'; } catch { return false; } };
  const setLocallyOff = (off) => { try { localStorage.setItem(FX_OFF_KEY, off ? '1' : '0'); } catch {} };

  const THEME_META = {
    christmas: { emoji: '❄️', label: 'Merry Christmas! ❄️', badge: '❄️ Snow' },
    newyear:   { emoji: '🎆', label: 'Happy New Year! 🎆', badge: '🎆 FX' },
    diwali:    { emoji: '🎇', label: 'Happy Diwali! 🪔', badge: '🎇 FX' },
    holi:      { emoji: '🎨', label: 'Happy Holi! 🎨', badge: '🎨 FX' },
    eid:       { emoji: '🌙', label: 'Eid Mubarak! 🌙', badge: '🌙 FX' },
    navratri:  { emoji: '🌺', label: 'Festive Wishes! 🌺', badge: '🌺 FX' },
    national:  { emoji: '🇮🇳', label: 'Jai Hind! 🇮🇳', badge: '🇮🇳 FX' },
    valentine: { emoji: '❤️', label: 'Warm Wishes! ❤️', badge: '❤️ FX' }
  };

  let activeTheme = 'off';
  let canvas = null;
  let ctx = null;
  let rafId = 0;
  let lastFrame = 0;
  let particles = [];
  let rockets = [];
  let toggleBtn = null;
  let bannerEl = null;

  function ensureToggleUi() {
    if (toggleBtn) return;
    const st = document.createElement('style');
    st.id = 'apFestiveFxStyles';
    st.textContent = `
      #apFestiveCanvas {
        position: fixed; inset: 0; width: 100vw; height: 100vh;
        pointer-events: none; z-index: 2600; display: block;
      }
      #apFxToggleChip {
        position: fixed; bottom: 18px; left: 14px; z-index: 3450;
        display: inline-flex; align-items: center; gap: 5px;
        padding: 7px 11px; border-radius: 999px; font-size: 11.5px; font-weight: 800;
        font-family: 'Nunito', sans-serif; cursor: pointer;
        background: rgba(15, 23, 42, 0.88); color: #e2e8f0;
        border: 1px solid rgba(56, 189, 248, 0.42);
        box-shadow: 0 8px 20px rgba(0, 0, 0, 0.32);
        backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px);
        transition: transform .15s ease, opacity .15s ease;
      }
      #apFxToggleChip:hover { transform: translateY(-2px); }
      #apFxToggleChip.is-off {
        opacity: 0.72; border-color: rgba(148, 163, 184, 0.35); color: #94a3b8;
      }
      @media (max-width: 640px) {
        #apFxToggleChip { bottom: 14px; left: 10px; padding: 6px 9px; font-size: 11px; }
      }
      #apFestiveBannerPill {
        position: fixed; top: 68px; right: 12px; z-index: 985;
        display: inline-flex; align-items: center; gap: 6px;
        padding: 4px 10px; border-radius: 999px; font-size: 11px; font-weight: 800;
        background: linear-gradient(135deg, rgba(15,23,42,.88), rgba(2,132,199,.88));
        color: #fef08a; border: 1px solid rgba(253,224,71,.45);
        box-shadow: 0 6px 18px rgba(0,0,0,.28); pointer-events: none;
      }
      body.ap-has-qbar #apFestiveBannerPill { top: 114px; }
      @media (max-width: 640px) { #apFestiveBannerPill { display: none; } }
    `;
    document.head.appendChild(st);

    toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.id = 'apFxToggleChip';
    toggleBtn.title = 'Turn festival effects ON / OFF';
    toggleBtn.addEventListener('click', () => {
      const nextOff = !isLocallyOff();
      setLocallyOff(nextOff);
      applyState();
    });
    document.body.appendChild(toggleBtn);
  }

  function destroyCanvas() {
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    particles = [];
    rockets = [];
    if (canvas) { canvas.remove(); canvas = null; ctx = null; }
    if (bannerEl) { bannerEl.remove(); bannerEl = null; }
  }

  function resize() {
    if (!canvas) return;
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  }

  function seedParticles(theme) {
    particles = [];
    rockets = [];
    const w = window.innerWidth || 1000;
    const h = window.innerHeight || 700;
    const isMob = w <= 768;

    if (theme === 'christmas' || theme === 'newyear') {
      const n = isMob ? 36 : 70;
      for (let i = 0; i < n; i++) {
        particles.push({
          kind: theme === 'newyear' && i % 5 === 0 ? 'confetti' : 'snow',
          x: Math.random() * w,
          y: Math.random() * h,
          r: 1.5 + Math.random() * 3.4,
          vx: (Math.random() - 0.5) * 0.9,
          vy: 0.7 + Math.random() * 1.5,
          a: 0.45 + Math.random() * 0.5,
          color: ['#fde047', '#f472b6', '#38bdf8', '#4ade80', '#ffffff'][i % 5]
        });
      }
    } else if (theme === 'holi') {
      const colors = ['#ec4899', '#facc15', '#22d3ee', '#a855f7', '#4ade80', '#fb7185'];
      const n = isMob ? 22 : 42;
      for (let i = 0; i < n; i++) {
        particles.push({
          kind: 'gulal', x: Math.random() * w, y: Math.random() * h,
          r: 6 + Math.random() * 12, vx: (Math.random() - 0.5) * 1.2,
          vy: 0.3 + Math.random() * 0.8, a: 0.22 + Math.random() * 0.25,
          color: colors[i % colors.length]
        });
      }
    } else if (theme === 'eid') {
      const n = isMob ? 26 : 50;
      for (let i = 0; i < n; i++) {
        particles.push({
          kind: 'star', x: Math.random() * w, y: Math.random() * h,
          r: 1.5 + Math.random() * 2.6, phase: Math.random() * Math.PI * 2,
          vx: 0, vy: -0.15 - Math.random() * 0.2,
          color: i % 3 === 0 ? '#fef08a' : '#38bdf8'
        });
      }
    } else if (theme === 'navratri' || theme === 'national' || theme === 'valentine') {
      const cols = theme === 'national'
        ? ['#ff9933', '#ffffff', '#138808']
        : theme === 'valentine'
          ? ['#fb7185', '#f43f5e', '#fda4af']
          : ['#f59e0b', '#fbbf24', '#fb923c', '#f43f5e'];
      const n = isMob ? 22 : 38;
      for (let i = 0; i < n; i++) {
        particles.push({
          kind: theme === 'valentine' ? 'heart' : 'petal',
          x: Math.random() * w, y: Math.random() * h,
          r: 4 + Math.random() * 5, vx: (Math.random() - 0.5) * 1.0,
          vy: 0.7 + Math.random() * 1.2, a: 0.55 + Math.random() * 0.35,
          rot: Math.random() * Math.PI, color: cols[i % cols.length]
        });
      }
    }
  }

  function spawnCrackerBurst(w, h) {
    const cx = w * (0.14 + Math.random() * 0.72);
    const cy = h * (0.14 + Math.random() * 0.42);
    const colors = ['#fde047', '#fb7185', '#38bdf8', '#fb923c', '#c084fc', '#4ade80', '#ffffff'];
    const col = colors[Math.floor(Math.random() * colors.length)];
    const count = w <= 768 ? 22 : 34;
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.15;
      const spd = 1.6 + Math.random() * 3.4;
      rockets.push({
        x: cx, y: cy, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd,
        life: 1, decay: 0.018 + Math.random() * 0.014, r: 1.8 + Math.random() * 1.8, color: col
      });
    }
  }

  function tick(ts) {
    if (!canvas || !ctx || document.hidden) { rafId = requestAnimationFrame(tick); return; }
    if (ts - lastFrame < 38) { rafId = requestAnimationFrame(tick); return; } // ~26 FPS smooth & battery-friendly!
    lastFrame = ts;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    if (activeTheme === 'diwali' || (activeTheme === 'newyear' && Math.random() < 0.025)) {
      if (activeTheme === 'diwali' && rockets.length < 70 && Math.random() < 0.055) {
        spawnCrackerBurst(w, h);
      } else if (activeTheme === 'newyear' && rockets.length < 40) {
        spawnCrackerBurst(w, h);
      }
      for (let i = rockets.length - 1; i >= 0; i--) {
        const s = rockets[i];
        s.x += s.vx; s.y += s.vy; s.vy += 0.05; s.life -= s.decay;
        if (s.life <= 0) { rockets.splice(i, 1); continue; }
        ctx.globalAlpha = Math.max(0, s.life);
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r * s.life + 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    for (const p of particles) {
      if (p.kind === 'snow' || p.kind === 'confetti') {
        p.x += p.vx + Math.sin(ts * 0.001 + p.r) * 0.3;
        p.y += p.vy;
        if (p.y > h + 8) { p.y = -8; p.x = Math.random() * w; }
        if (p.x > w + 8) p.x = -8;
        if (p.x < -8) p.x = w + 8;
        ctx.globalAlpha = p.a;
        ctx.fillStyle = p.kind === 'snow' ? '#ffffff' : p.color;
        ctx.beginPath();
        if (p.kind === 'snow') ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        else ctx.rect(p.x, p.y, p.r * 1.4, p.r * 0.9);
        ctx.fill();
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
        p.x += p.vx + Math.sin(ts * 0.002 + p.rot) * 0.4;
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

  function applyState() {
    if (!THEME_META[activeTheme] || activeTheme === 'off') {
      destroyCanvas();
      if (toggleBtn) toggleBtn.style.display = 'none';
      return;
    }
    ensureToggleUi();
    toggleBtn.style.display = 'inline-flex';
    const off = isLocallyOff() || reducedMotion();
    const meta = THEME_META[activeTheme];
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
      resize();
      window.addEventListener('resize', resize, { passive: true });
    }
    if (!bannerEl) {
      bannerEl = document.createElement('div');
      bannerEl.id = 'apFestiveBannerPill';
      bannerEl.textContent = meta.label;
      document.body.appendChild(bannerEl);
    } else {
      bannerEl.textContent = meta.label;
    }
    seedParticles(activeTheme);
    if (!rafId) rafId = requestAnimationFrame(tick);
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
      // Safe client date fallback if offline (Dec 20 – Jan 5 => Christmas/New Year snow!)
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

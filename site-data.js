(() => {
  const CONFIG_KEY = 'ap_site_config_v2';
  const CLIENTS_KEY = 'ap_clients_v1';

  // Inject admin edit pill styles immediately on load so buttons never render unstyled
  (function injectImmediatePillStyles() {
    if (document.getElementById('apAdminPillStyles')) return;
    const st = document.createElement('style');
    st.id = 'apAdminPillStyles';
    st.textContent = `
      .ap-admin-edit-pill{display:none;align-items:center;justify-content:center;gap:6px;padding:7px 14px;border-radius:999px;background:rgba(200,50,40,.14);border:1.5px solid rgba(200,50,40,.42);color:#c83228;font-family:inherit;font-size:12px;font-weight:700;cursor:pointer;transition:all .2s;line-height:1.2;white-space:nowrap;text-decoration:none}
      .ap-admin-edit-pill:hover{background:#c83228;color:#fff;transform:translateY(-1px)}
      #home .ap-admin-edit-pill,#vision .ap-admin-edit-pill,#brands .ap-admin-edit-pill,#contact .ap-admin-edit-pill{background:rgba(255,255,255,.1);border-color:rgba(255,255,255,.32);color:#f8fafc}
      #home .ap-admin-edit-pill:hover,#vision .ap-admin-edit-pill:hover,#brands .ap-admin-edit-pill:hover,#contact .ap-admin-edit-pill:hover{background:#c83228;border-color:#c83228;color:#fff}
      body[data-theme="dark"] .ap-admin-edit-pill{background:rgba(248,113,113,.14);border-color:rgba(248,113,113,.45);color:#fecaca}
      body[data-theme="dark"] .ap-admin-edit-pill:hover{background:#dc2626;border-color:#dc2626;color:#fff}
    `;
    document.head.appendChild(st);
  })();

  const DEFAULT_CONFIG = {
    logoDataUrl: './assets/ap-logo.png',
    brandTitle: 'A.P.',
    brandAccent: 'Enterprises',
    brandSub: 'IT Solutions Since 2016',
    heroTag: '🏭 MSME Certified | Govt. Registered | 20+ Clients',
    heroSub: 'IT Repair • Networking • Surveillance Systems',
    heroDesc:
      'Since 2016, we specialise in repairing networking products and surveillance systems — delivering end-to-end IT solutions, CCTV, AMC/CAMC contracts, IT rentals, and real-time RMA repair tracking across New Delhi.',
    statProducts: '50K+',
    statCustomers: '100K+',
    statClients: '20+',
    statRepaired: '10K+',
    statFounded: '2016',
    aboutHeading: 'Specialists in Repair & Surveillance',
    aboutDesc1:
      'Founded in 2016 by Lalan Singh, A.P. Enterprises is a government-certified MSME company providing comprehensive IT services with primary focus on repairing networking products and surveillance systems.',
    aboutFocus:
      'Repair & maintenance of networking equipment (Cisco switches, routers, access points) and surveillance systems (CCTV, DVR/NVR, IP/PTZ cameras). Trading, AMC/CAMC, and IT product rent & leasing.',
    aboutDesc2: 'Serving 100K+ satisfied customers with a catalogue of 50K+ products, operating on AMC/CAMC models across Delhi NCR.',
    aboutCards: [
      { icon: '🔧', title: 'Networking Repair', desc: 'Expert repair of switches, routers, access points & LAN infrastructure.' },
      { icon: '📷', title: 'Surveillance', desc: 'CCTV, DVR/NVR, IP & PTZ camera repair, setup & maintenance.' },
      { icon: '🔄', title: 'Rent & Leasing', desc: 'IT products on rent — laptops, desktops, cameras, networking gear.' },
      { icon: '📋', title: 'AMC / CAMC', desc: 'Annual maintenance contracts for uninterrupted IT operations.' }
    ],
    founderName: 'Lalan Singh',
    founderTitle: 'Founder & CEO — A.P. Enterprises',
    founderPhotoUrl: '',
    founderBio1: 'With over 8+ years of hands-on expertise in IT repair and infrastructure, Lalan Singh founded A.P. Enterprises in 2016 with a mission to provide reliable, affordable, and certified IT services to businesses across New Delhi.',
    founderBio2: 'His core expertise lies in repairing networking products — Cisco switches, routers, access points — and surveillance systems including CCTV, DVR/NVR and IP cameras. Under his leadership, the company has grown to serve 20+ prestigious organisations with a catalogue of 50,000+ products and 100,000+ happy customers.',
    founderBio3: "Lalan Singh's hands-on approach, integrity, and client-first philosophy have made A.P. Enterprises a trusted name in Delhi NCR's IT services sector.",
    rmaEyebrow: 'RMA / Repair Support',
    rmaHeading: 'Smart, fast support for every device and service request.',
    rmaDesc: "Whether you're reporting a faulty router, tracking a repair ticket in real-time, or scheduling an AMC visit, our RMA portal keeps every request transparent and easy to follow.",
    visionText: 'To be the preferred IT repair and solutions partner for organisations across Delhi NCR — delivering technology-driven results through integrity, expertise, and a client-first approach at every step.',
    missionText: 'We deliver reliable, affordable, and certified IT repair, surveillance, and networking services. Our mission is to keep your IT infrastructure running flawlessly through AMC, on-site support, and rapid response — with complete transparency and trust.',
    office1Title: 'Office 1 — Nehru Place',
    office1Address: '208 Raja House, Nehru Place, New Delhi – 110019',
    office2Title: 'Office 2 — Sarita Vihar',
    office2Address: 'D-321/12, Phase 2, Madanpur Khadar, Sarita Vihar, New Delhi – 110076',
    phone1: '+91 98913 75767',
    phone2: '+91 84472 35943',
    phone3: '',
    contactEmail: 'apenterprises333@gmail.com',
    workingHours: 'Mon – Sat: 9:00 AM – 7:00 PM | Sunday: By Appointment',
    gstin: '07BXNPS0631Q2ZR',
    msme: 'UDYAM-DL-08-0037342',
    seoTitle: 'A.P. Enterprises — Enterprise IT Solutions, Networking, CCTV & RMA Portal | New Delhi',
    seoDescription: 'A.P. Enterprises (Nehru Place, New Delhi) — Trusted IT repair, Cisco switch & router repair, CCTV surveillance, AMC/CAMC contracts, IT rentals & live RMA tracking since 2016.',
    seoKeywords: 'A.P. Enterprises, AP Enterprises Nehru Place, IT Repair New Delhi, Cisco Switch Repair, CCTV Surveillance AMC Delhi, RMA Portal, IT Equipment Rental Delhi NCR',
    festiveMode: 'winter',
    festiveBadgeText: '✨ Year-End Festive Season • Priority AMC, Bulk IT & 24h RMA Offers',
    services: [
      { icon: '🔧', name: 'Networking Repair', sub: 'Switches, Routers, AP' },
      { icon: '📷', name: 'CCTV Systems', sub: 'Install, Repair & AMC' },
      { icon: '🖥️', name: 'Computer Repair', sub: 'Desktop & Laptop' },
      { icon: '📹', name: 'DVR / NVR', sub: 'Setup & Repair' },
      { icon: '🌐', name: 'IP Cameras', sub: 'PTZ & Dome' },
      { icon: '🔌', name: 'LAN / WAN', sub: 'Network Infra' },
      { icon: '🖨️', name: 'Printer Service', sub: 'All Brands' },
      { icon: '🛡️', name: 'AMC / CAMC', sub: 'Annual Contracts' },
      { icon: '💻', name: 'IT on Rent', sub: 'Flexible Leasing' },
      { icon: '🔁', name: 'Motherboard Repair', sub: 'All Chipsets' },
      { icon: '⚡', name: 'UPS / SMPS', sub: 'Power Systems' },
      { icon: '🛒', name: 'IT Trading', sub: 'Buy & Sell' }
    ],
    offerings: [
      { icon: '🔧', title: 'Repair Services', sub: 'IT Hardware Repair', items: ['Desktop, Laptop & Workstation repair', 'Motherboard repair & BIOS programming', 'Networking switch, router & AP repair', 'DVR, NVR & IP camera repair', 'UPS, SMPS & power supply repair', 'DVR/NVR password recovery', 'Printer & thermal printer repair'] },
      { icon: '📷', title: 'Surveillance Systems', sub: 'CCTV & Security', items: ['IP, PTZ & Dome camera installation', 'DVR & NVR setup and configuration', 'Hikvision, CP Plus, Pelco systems', 'Remote monitoring setup', 'CCTV system AMC & CAMC', 'Cabling & structured wiring', 'Alarm & siren integration'] },
      { icon: '🌐', title: 'Networking Services', sub: 'LAN / WAN / Wi-Fi', items: ['Cisco, Unifi & TP-Link switch setup', 'Wi-Fi access point deployment', 'LAN & structured cabling', 'POE switch & media converter install', 'VPN & firewall configuration', 'Fiber & LAN extender setup', 'Network troubleshooting & repair'] },
      { icon: '🔄', title: 'IT Products on Rent', sub: 'Flexible Rentals', items: ['Laptops & desktops on monthly/yearly rent', 'Projectors & displays for events', 'Networking gear — switches, routers, APs', 'UPS & power backup systems', 'CCTV cameras & DVR on rent', 'Printers & MFP on rent', 'Short-term & long-term contracts'] },
      { icon: '📋', title: 'AMC & CAMC', sub: 'Maintenance Contracts', items: ['Annual Maintenance Contract (AMC)', 'Comprehensive AMC (CAMC) incl. spares', 'On-site & remote support', 'Quarterly preventive maintenance', 'Priority SLA response times', 'Surveillance & networking AMC', 'Single-window multi-vendor support'] },
      { icon: '🛒', title: 'Buy & Sell IT Products', sub: '50,000+ Products', items: ['Dell, HP, Lenovo desktops & laptops', 'Cisco, D-Link, TP-Link switches & routers', 'Hikvision, CP Plus CCTV & accessories', 'Epson, Canon printers & toners', 'RAM, SMPS, SSD & components', 'UPS, adaptors & power accessories', 'Refurbished & new IT equipment'] }
    ],
    brands: [
      { n: 'Dell', c: '#007DB8', img: '' }, { n: 'HP', c: '#0096D6', img: '' },
      { n: 'Cisco', c: '#1BA0D7', img: '' }, { n: 'Hikvision', c: '#E63B2A', img: '' },
      { n: 'CP Plus', c: '#D62828', img: '' }, { n: 'Epson', c: '#003087', img: '' },
      { n: 'Pelco', c: '#004F9F', img: '' }, { n: 'Unifi', c: '#0059FF', img: '' },
      { n: 'Canon', c: '#CC0000', img: '' }, { n: 'TP-Link', c: '#4CB848', img: '' },
      { n: 'D-Link', c: '#003087', img: '' }, { n: 'Lenovo', c: '#E2231A', img: '' },
      { n: 'APC', c: '#007DC5', img: '' }, { n: 'Samsung', c: '#1428A0', img: '' },
      { n: 'Netgear', c: '#E2231A', img: '' }, { n: 'UNV', c: '#1E3A8A', img: '' }
    ],
    testimonials: [
      { stars: 5, text: 'A.P. Enterprises repaired our entire office network switch in under 4 hours. Lalan Singh personally came to our Nehru Place office and fixed everything. Extremely professional and reasonably priced!', name: 'Rajesh Kumar', org: 'IT Manager, NDIM Delhi', color: '#c83228' },
      { stars: 5, text: "We've had AMC with A.P. Enterprises for 3 years now. Our CCTV system and networking equipment is always up. Best maintenance partner in Delhi — quick response, honest work.", name: 'Priya Sharma', org: 'Admin Head, Good Samaritan School', color: '#003087' },
      { stars: 5, text: 'Rented 20 laptops for our training event. Everything was delivered on time, well-configured, and collected the same evening. Will definitely use again for our next event.', name: 'Amit Verma', org: 'Training Manager, TNS Professionals', color: '#198754' },
      { stars: 5, text: "Our Hikvision CCTV system was down for days. Other vendors couldn't fix it. A.P. Enterprises diagnosed and repaired the NVR the very next day. Very knowledgeable team!", name: 'Suresh Gupta', org: 'Security Head, Hotel Samrat', color: '#b8860b' },
      { stars: 5, text: "Best IT vendor in Nehru Place! We've been buying networking products and getting motherboard repairs done for 5+ years. Never disappointed. MSME certified — trustworthy.", name: 'Deepak Singh', org: 'Owner, B Systems', color: '#6f42c1' },
      { stars: 5, text: 'A.P. Enterprises set up our entire office LAN with Cisco switches and Unifi access points. The cabling was clean, the configuration was perfect. Outstanding service!', name: 'Neha Agarwal', org: 'Director, QuaLix', color: '#0d9488' }
    ],
    certifications: [
      { icon: '🏭', title: 'UDYAM — MSME', desc: 'UDYAM-DL-08-0037342 | Micro Enterprise | Registered 18/09/2022' },
      { icon: '🏛️', title: 'Government Certified', desc: 'Ministry of MSME, Govt. of India — OBC Category, New Delhi' },
      { icon: '📄', title: 'GSTIN Registered', desc: 'GSTIN: 07BXNPS0631Q2ZR | Registered taxpayer, Delhi' },
      { icon: '🔑', title: 'NIC Classification', desc: 'Repair of computers, personal & household goods, peripheral equipment' }
    ]
  };

  const DEFAULT_CLIENTS = [
    { name: 'NTPC', short: 'NT', color: '#007DB8', sector: 'Power Sector PSU', meta: 'Energy Infrastructure', tag: 'Energy PSU', note: 'Large-scale power and utility support for critical infrastructure operations.', img: '' },
    { name: 'SBI', short: 'SB', color: '#003087', sector: 'Banking & Finance', meta: 'Public Sector Banking', tag: 'Banking', note: 'Reliable support for secure IT and office infrastructure needs.', img: '' },
    { name: 'ARTEK', short: 'AR', color: '#0d6efd', sector: 'Technology Solutions', meta: 'IT & Digital Services', tag: 'IT Partner', note: 'Technology partner for efficient business operations and system uptime.', img: '' },
    { name: 'VaaaN Tech', short: 'VT', color: '#198754', sector: 'Tech & Infra', meta: 'Technology Infrastructure', tag: 'Infra', note: 'Collaborative support for digital and networking deployment initiatives.', img: '' },
    { name: 'B Systems', short: 'BS', color: '#6f42c1', sector: 'IT Systems', meta: 'System Integration', tag: 'Systems', note: 'Office IT systems maintenance, repairs, and product support.', img: '' },
    { name: 'Puthur Infotech', short: 'PI', color: '#d63384', sector: 'Office Solutions', meta: 'Business Support', tag: 'Enterprise', note: 'Assistance with office technology setup and system continuity.', img: '' },
    { name: 'TNS Professionals', short: 'TN', color: '#0891b2', sector: 'IT Professionals', meta: 'Training & Services', tag: 'Training', note: 'Support for operational technology and professional IT needs.', img: '' },
    { name: 'NDIM', short: 'ND', color: '#fd7e14', sector: 'Management Institute', meta: 'Education', tag: 'Education', note: 'Campus systems, classroom IT requirements, and office equipment support.', img: '' },
    { name: 'QuaLix', short: 'QL', color: '#0d9488', sector: 'Quality IT Services', meta: 'IT Operations', tag: 'IT Ops', note: 'Trusted technology support for smooth daily operations.', img: '' },
    { name: 'United Group', short: 'UG', color: '#dc3545', sector: 'Group of Institutions', meta: 'Education & Services', tag: 'Education', note: 'Long-term institutional support for multiple facilities and departments.', img: '' },
    { name: 'Umesh Modi', short: 'UM', color: '#0d6efd', sector: 'Industrial Group', meta: 'Business & Industry', tag: 'Industry', note: 'Operational support for business infrastructure and hardware services.', img: '' },
    { name: 'Good Samaritan', short: 'GS', color: '#198754', sector: 'School, New Delhi', meta: 'Education Sector', tag: 'Education', note: 'Education infrastructure support with dependable system care.', img: '' },
    { name: 'Hilton Holidays', short: 'HH', color: '#b8860b', sector: 'Travel & Hospitality', meta: 'Hospitality', tag: 'Hospitality', note: 'Technology readiness for guest experience and office systems.', img: '' },
    { name: 'Hotel Samrat', short: 'HS', color: '#8b4513', sector: 'Hospitality', meta: 'Hotel Operations', tag: 'Hotels', note: 'Reliable IT and surveillance support for daily hotel operations.', img: '' },
    { name: 'STS Services', short: 'ST', color: '#c83228', sector: 'Service Solutions', meta: 'Business Services', tag: 'Services', note: 'Flexible service partnership for operational technology support.', img: '' }
  ];

  const esc = (s) => (window.APAuth ? window.APAuth.esc(s) : String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'));
  const clone = (o) => JSON.parse(JSON.stringify(o));

  function getConfig() {
    try {
      const saved = JSON.parse(localStorage.getItem(CONFIG_KEY) || '{}');
      return { ...clone(DEFAULT_CONFIG), ...(saved && typeof saved === 'object' ? saved : {}) };
    } catch {
      return clone(DEFAULT_CONFIG);
    }
  }

  function saveConfig(cfg, skipSync = false) {
    const merged = { ...getConfig(), ...cfg };
    try { localStorage.setItem(CONFIG_KEY, JSON.stringify(merged)); } catch {}
    if (!skipSync) syncToBackend('/api/site/config', merged);
    applyBrandingToDOM();
    notifySiteChange();
    return merged;
  }

  function resetConfig() {
    try { localStorage.removeItem(CONFIG_KEY); } catch {}
    const def = clone(DEFAULT_CONFIG);
    syncToBackend('/api/site/config', def);
    applyBrandingToDOM();
    notifySiteChange();
    return def;
  }

  function getClients() {
    try {
      const saved = JSON.parse(localStorage.getItem(CLIENTS_KEY) || 'null');
      if (Array.isArray(saved) && saved.length) return saved;
    } catch {}
    return clone(DEFAULT_CLIENTS);
  }

  function saveClients(list) {
    try { localStorage.setItem(CLIENTS_KEY, JSON.stringify(list)); } catch {}
    syncToBackend('/api/site/clients', { clients: list });
    notifySiteChange();
    return list;
  }

  async function syncToBackend(path, body, retried = false) {
    if (!window.APAuth || !window.APAuth.hasLiveBackend()) return { ok: true, localOnly: true };
    const sess = window.APAuth.getSession();
    if (!sess || !sess.isAdmin) return { ok: false, error: 'Admin sign-in required.' };
    try {
      const headers = {
        'Content-Type': 'application/json',
        ...(window.APAuth.getCsrfHeaders ? window.APAuth.getCsrfHeaders() : {})
      };
      if (sess.token) headers.Authorization = `Bearer ${sess.token}`;
      const res = await fetch(`${window.APAuth.getBackendUrl()}${path}`, {
        method: 'PUT',
        credentials: 'include',
        headers,
        body: JSON.stringify(body)
      });
      if (res.status === 401 && !retried && window.APAuth.trySilentRefresh) {
        const refreshed = await window.APAuth.trySilentRefresh();
        if (refreshed) return syncToBackend(path, body, true);
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return { ok: false, error: data.error || `Server error (HTTP ${res.status})` };
      return { ok: true, data };
    } catch (err) {
      return { ok: false, error: err.message || 'Network error syncing with server' };
    }
  }

  async function pullFromBackend(bypassCache = false) {
    if (!window.APAuth || !window.APAuth.hasLiveBackend()) return;
    try {
      const url = `${window.APAuth.getBackendUrl()}/api/site${bypassCache ? `?t=${Date.now()}` : ''}`;
      const res = await fetch(url, {
        credentials: 'include',
        cache: bypassCache ? 'no-store' : 'default',
        headers: bypassCache ? { 'X-Purge-Cache': '1', Pragma: 'no-cache' } : {}
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data.config) {
        try { localStorage.setItem(CONFIG_KEY, JSON.stringify({ ...clone(DEFAULT_CONFIG), ...data.config })); } catch {}
      }
      if (Array.isArray(data.clients) && data.clients.length) {
        try { localStorage.setItem(CLIENTS_KEY, JSON.stringify(data.clients)); } catch {}
      }
      applyBrandingToDOM();
      notifySiteChange();
    } catch {}
  }

  const listeners = new Set();
  function notifySiteChange() {
    listeners.forEach((fn) => {
      try { fn(); } catch {}
    });
  }

  function defaultLogoSvg(size = 38) {
    return `<svg width="${size}" height="${size}" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <circle cx="50" cy="50" r="48" fill="white" stroke="#c83228" stroke-width="3"/>
      <path d="M 18 38 Q 50 8 82 38" fill="none" stroke="#c83228" stroke-width="7" stroke-linecap="round"/>
      <text x="12" y="72" font-family="Arial Black,sans-serif" font-weight="900" font-size="38" fill="#1a1a1a">A</text>
      <text x="52" y="72" font-family="Arial Black,sans-serif" font-weight="900" font-size="38" fill="#c83228">P</text>
      <line x1="48" y1="30" x2="52" y2="80" stroke="#c83228" stroke-width="3.5" stroke-linecap="round"/>
    </svg>`;
  }

  function defaultFounderSvg() {
    return `<svg width="100%" height="100%" viewBox="0 0 320 430" xmlns="http://www.w3.org/2000/svg" style="display:block">
      <defs><linearGradient id="bgGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#1a0808"/><stop offset="100%" stop-color="#0a1628"/></linearGradient></defs>
      <rect width="320" height="430" fill="url(#bgGrad)"/>
      <circle cx="160" cy="140" r="80" fill="rgba(192,57,43,.1)" stroke="rgba(192,57,43,.25)" stroke-width="2"/>
      <circle cx="160" cy="140" r="55" fill="rgba(192,57,43,.15)"/>
      <circle cx="160" cy="118" r="34" fill="rgba(255,255,255,.15)"/>
      <path d="M 90 230 Q 90 175 160 175 Q 230 175 230 230 L 230 260 Q 160 250 90 260 Z" fill="rgba(255,255,255,.12)"/>
      <circle cx="160" cy="140" r="28" fill="white" opacity=".9"/>
      <path d="M 140 152 Q 160 128 180 152" fill="none" stroke="#c83228" stroke-width="4" stroke-linecap="round"/>
      <text x="145" y="158" font-family="Arial Black" font-weight="900" font-size="18" fill="#1a1a1a">A</text>
      <text x="163" y="158" font-family="Arial Black" font-weight="900" font-size="18" fill="#c83228">P</text>
    </svg>`;
  }

  // Compress uploaded image via canvas so DB/localStorage stays tiny & zero-lag
  function compressImageFile(file, maxDim = 420, maxRawBytes = 1500 * 1024) {
    return new Promise((resolve, reject) => {
      if (!file) return reject(new Error('No file selected.'));
      if (file.size > maxRawBytes) return reject(new Error('File too large (max 1.5 MB).'));
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Failed to read image.'));
      reader.onload = () => {
        const dataUrl = String(reader.result || '');
        if (file.type === 'image/svg+xml') return resolve(dataUrl);
        const img = new Image();
        img.onerror = () => resolve(dataUrl);
        img.onload = () => {
          const scale = Math.min(1, maxDim / Math.max(img.width || maxDim, img.height || maxDim));
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          try {
            const out = canvas.toDataURL('image/webp', 0.86);
            resolve(out.startsWith('data:image/webp') ? out : canvas.toDataURL('image/png'));
          } catch {
            resolve(dataUrl);
          }
        };
        img.src = dataUrl;
      };
      reader.readAsDataURL(file);
    });
  }

  function applyBrandingToDOM() {
    const cfg = getConfig();
    const setTxt = (sel, val) => {
      const el = document.querySelector(sel);
      if (el && val !== undefined) el.textContent = val;
    };

    const safeImgSrc = (url) => {
      const s = String(url || '').trim();
      if (!s) return '';
      if (/^(https?:\/\/|\/|\.\/)/i.test(s)) return esc(s);
      if (/^data:image\/(png|jpe?g|webp|gif|avif|bmp|x-icon|vnd\.microsoft\.icon|svg\+xml)(;[a-z0-9=+-]+)*,/i.test(s)) return esc(s);
      return '';
    };
    const logoSrc = safeImgSrc(cfg.logoDataUrl) || './assets/ap-logo.png';
    document.querySelectorAll('.nav-logo').forEach((box) => {
      box.innerHTML = `<img src="${logoSrc}" alt="A.P. Enterprises Logo" style="width:100%;height:100%;object-fit:contain;background:#fff;border-radius:50%;padding:2px">`;
    });
    const heroWrap = document.querySelector('.hero-logo-wrap');
    if (heroWrap) {
      heroWrap.innerHTML = `<img src="${logoSrc}" alt="A.P. Enterprises Logo" style="width:158px;height:158px;object-fit:contain;border-radius:50%;background:#fff;padding:10px;box-shadow:0 12px 32px rgba(2,6,23,.28)">`;
    }
    document.querySelectorAll('.nav-brand-text').forEach((el) => {
      el.innerHTML = `${esc(cfg.brandTitle)}<span>${esc(cfg.brandAccent.toUpperCase())}</span>`;
    });
    document.querySelectorAll('.nav-brand-sub').forEach((el) => { el.textContent = cfg.brandSub; });

    setTxt('.hero-tag', cfg.heroTag);
    setTxt('.hero-sub', cfg.heroSub);
    setTxt('.hero-desc', cfg.heroDesc);
    const heroTitle = document.querySelector('.hero-title');
    if (heroTitle) heroTitle.innerHTML = `${esc(cfg.brandTitle)} <span class="t-red">${esc(cfg.brandAccent)}</span>`;

    const setCounterTarget = (el, val) => {
      if (!el) return;
      const next = String(val || '');
      const prev = el.getAttribute('data-target-val');
      el.setAttribute('data-target-val', next);
      if (el.dataset.counted !== '1' || prev !== next) {
        if (el.dataset.animating !== '1') {
          el.textContent = next;
        }
      }
    };
    const hNums = document.querySelectorAll('.hero-stat .num');
    if (hNums.length >= 4) {
      setCounterTarget(hNums[0], cfg.statProducts);
      setCounterTarget(hNums[1], cfg.statCustomers);
      setCounterTarget(hNums[2], cfg.statClients);
      setCounterTarget(hNums[3], cfg.statFounded || '2016');
    }
    const sbNums = document.querySelectorAll('#stats-bar .sb-num');
    if (sbNums.length >= 4) {
      setCounterTarget(sbNums[0], cfg.statProducts);
      setCounterTarget(sbNums[1], cfg.statCustomers);
      setCounterTarget(sbNums[2], cfg.statClients);
      setCounterTarget(sbNums[3], cfg.statRepaired);
    }

    // About section
    setTxt('#about .about-text h3', cfg.aboutHeading);
    setTxt('#about-desc-1', cfg.aboutDesc1);
    setTxt('#about-focus-desc', cfg.aboutFocus);
    setTxt('#about-desc-2', cfg.aboutDesc2);
    const aboutCardsEl = document.getElementById('aboutCardsGrid');
    if (aboutCardsEl && Array.isArray(cfg.aboutCards)) {
      aboutCardsEl.innerHTML = cfg.aboutCards.map((c) => `
        <div class="about-card"><div class="about-card-icon">${esc(c.icon)}</div><h4>${esc(c.title)}</h4><p>${esc(c.desc)}</p></div>
      `).join('');
    }

    // Founder section
    const fPhotoEl = document.getElementById('founderPhotoSlot');
    if (fPhotoEl) {
      const fSrc = safeImgSrc(cfg.founderPhotoUrl);
      fPhotoEl.innerHTML = fSrc
        ? `<img src="${fSrc}" alt="${esc(cfg.founderName)}" style="width:100%;height:100%;object-fit:cover;display:block">`
        : defaultFounderSvg();
    }
    setTxt('#founderOverlayName', cfg.founderName);
    setTxt('#founderMainName', cfg.founderName);
    setTxt('#founderMainTitle', cfg.founderTitle);
    setTxt('#founderBio1', cfg.founderBio1);
    setTxt('#founderBio2', cfg.founderBio2);
    setTxt('#founderBio3', cfg.founderBio3);

    // Services & Detailed Offerings
    const sg = document.getElementById('servicesGrid');
    if (sg && Array.isArray(cfg.services)) {
      sg.innerHTML = cfg.services.map((s) => {
        const sSrc = safeImgSrc(s.img);
        return `
        <div class="service-card"><div class="sc-icon">${sSrc ? `<img src="${sSrc}" alt="${esc(s.name)} Logo" style="width:36px;height:36px;object-fit:contain;border-radius:10px;background:#fff;padding:3px">` : esc(s.icon)}</div><div class="sc-name">${esc(s.name)}</div><div class="sc-sub">${esc(s.sub)}</div></div>
      `;
      }).join('');
    }
    const og = document.getElementById('offeringsGrid');
    if (og && Array.isArray(cfg.offerings)) {
      og.innerHTML = cfg.offerings.map((o) => `
        <div class="offer-card">
          <div class="oc-head"><div class="oc-icon">${esc(o.icon)}</div><div><h4>${esc(o.title)}</h4><p>${esc(o.sub)}</p></div></div>
          <div class="offer-items">${(o.items || []).map((it) => `<div class="offer-item">${esc(it)}</div>`).join('')}</div>
        </div>
      `).join('');
    }

    // RMA Copy
    setTxt('.rma-eyebrow', cfg.rmaEyebrow);
    setTxt('.rma-copy h3', cfg.rmaHeading);
    setTxt('.rma-copy p', cfg.rmaDesc);

    // Brands Track
    const bt = document.getElementById('brandsTrack');
    if (bt && Array.isArray(cfg.brands) && cfg.brands.length) {
      const doubled = [...cfg.brands, ...cfg.brands];
      bt.innerHTML = doubled.map((b) => {
        const col = esc(b.c || '#0284c7');
        const ini = esc((b.n || 'AP').replace(/[^A-Za-z0-9]/g, '').slice(0, 2).toUpperCase() || 'AP');
        const bSrc = safeImgSrc(b.img);
        return `
        <div class="brand-card">
          <div class="brand-svg-wrap">
            ${bSrc
              ? `<div class="brand-logo-pill"><img src="${bSrc}" alt="${esc(b.n)} Logo" style="height:36px;width:auto;min-width:44px;max-width:118px;object-fit:contain;display:block"></div>`
              : `<div class="brand-emblem-row"><span class="brand-emblem-dot" style="background:${col}">${ini}</span><span class="brand-emblem-word" style="color:${col}">${esc(b.n)}</span></div>`}
          </div>
          <span class="brand-name">${esc(b.n)}</span>
        </div>`;
      }).join('');
    }

    // Apply Festive Theme Edition cleanly across body & hero badge
    const fMode = ['winter', 'diwali', 'republic', 'none'].includes(cfg.festiveMode) ? cfg.festiveMode : 'winter';
    document.body.setAttribute('data-festive', fMode);
    const fBanner = document.getElementById('heroFestiveBadge');
    if (fBanner) {
      if (fMode === 'none') {
        fBanner.style.display = 'none';
      } else {
        fBanner.style.display = 'inline-flex';
        fBanner.textContent = cfg.festiveBadgeText || DEFAULT_CONFIG.festiveBadgeText;
      }
    }

    // Vision & Mission
    setTxt('#visionText', cfg.visionText);
    setTxt('#missionText', cfg.missionText);

    // Testimonials
    const tg = document.getElementById('testimonialsGrid');
    if (tg && Array.isArray(cfg.testimonials)) {
      tg.innerHTML = cfg.testimonials.map((t) => {
        const tSrc = safeImgSrc(t.img);
        return `
        <div class="testi-card">
          <div class="testi-quote">"</div>
          <div><div class="testi-stars">${'★'.repeat(Math.min(5, Math.max(1, Number(t.stars) || 5)))}</div><p class="testi-text">${esc(t.text)}</p></div>
          <div class="testi-author">
            ${tSrc
              ? `<div class="testi-avatar" style="overflow:hidden;padding:0;background:#fff;border:2px solid rgba(2,132,199,.35)"><img src="${tSrc}" alt="${esc(t.name)}" style="width:100%;height:100%;object-fit:cover;display:block"></div>`
              : `<div class="testi-avatar" style="background:${esc(t.color || '#c83228')}">${esc((t.name || 'AP').split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase())}</div>`}
            <div><div class="testi-name">${esc(t.name)}</div><div class="testi-org">${esc(t.org)}</div></div>
          </div>
        </div>
      `;
      }).join('');
    }

    // Certifications
    const cg = document.getElementById('certGrid');
    if (cg && Array.isArray(cfg.certifications)) {
      cg.innerHTML = cfg.certifications.map((c) => `
        <div class="cert-card"><div class="cert-icon">${esc(c.icon)}</div><div class="cert-info"><h4>${esc(c.title)}</h4><p>${esc(c.desc)}</p></div></div>
      `).join('');
    }

    // Location & Contact
    setTxt('#locOffice1Title', cfg.office1Title);
    setTxt('#locOffice1Addr', cfg.office1Address);
    setTxt('#locOffice2Title', cfg.office2Title);
    setTxt('#locOffice2Addr', cfg.office2Address);
    setTxt('#locHours', cfg.workingHours);
    setTxt('#contactMainOffice', cfg.office1Address);
    setTxt('#contactGstin', cfg.gstin);
    const setTel = (sel, phone) => {
      const el = document.querySelector(sel);
      if (!el) return;
      if (phone) {
        el.textContent = phone;
        el.setAttribute('href', 'tel:' + String(phone).replace(/[^\d+]/g, ''));
        el.style.display = '';
      } else {
        el.style.display = 'none';
      }
    };
    setTel('#contactPhone1', cfg.phone1);
    setTel('#contactPhone2', cfg.phone2);
    setTel('#contactPhone3', cfg.phone3);
    const emEl = document.getElementById('contactEmailLink');
    if (emEl && cfg.contactEmail) {
      emEl.textContent = cfg.contactEmail;
      emEl.setAttribute('href', 'mailto:' + cfg.contactEmail);
    }

    const footerMeta = document.getElementById('footerMeta');
    if (footerMeta) {
      footerMeta.innerHTML = `© 2026 <span>${esc(cfg.brandTitle)} ${esc(cfg.brandAccent)}</span>. All Rights Reserved &nbsp;|&nbsp; GSTIN: ${esc(cfg.gstin)} &nbsp;|&nbsp; MSME: ${esc(cfg.msme)} &nbsp;|&nbsp; New Delhi, India`;
    }

    // Dynamic SEO & Social Share Metadata update on Home page
    const isHomePage = !/\/(rma|clients-details)\.html$/i.test(window.location.pathname);
    if (isHomePage && cfg.seoTitle) {
      document.title = cfg.seoTitle;
      const ogTitle = document.querySelector('meta[property="og:title"]');
      const twTitle = document.querySelector('meta[name="twitter:title"]');
      if (ogTitle) ogTitle.setAttribute('content', cfg.seoTitle);
      if (twTitle) twTitle.setAttribute('content', cfg.seoTitle);
    }
    if (isHomePage && cfg.seoDescription) {
      const descEl = document.querySelector('meta[name="description"]');
      const ogDesc = document.querySelector('meta[property="og:description"]');
      const twDesc = document.querySelector('meta[name="twitter:description"]');
      if (descEl) descEl.setAttribute('content', cfg.seoDescription);
      if (ogDesc) ogDesc.setAttribute('content', cfg.seoDescription);
      if (twDesc) twDesc.setAttribute('content', cfg.seoDescription);
    }
    if (cfg.seoKeywords) {
      const kwEl = document.querySelector('meta[name="keywords"]');
      if (kwEl) kwEl.setAttribute('content', cfg.seoKeywords);
    }
    // Dynamically update og:url / og:image to current HTTPS origin when live
    if (/^https?:/i.test(window.location.origin)) {
      const origin = window.location.origin;
      const ogImg = document.querySelector('meta[property="og:image"]');
      const ogImgSec = document.querySelector('meta[property="og:image:secure_url"]');
      const twImg = document.querySelector('meta[name="twitter:image"]');
      if (ogImg) ogImg.setAttribute('content', `${origin}/assets/og-banner.jpg`);
      if (ogImgSec) ogImgSec.setAttribute('content', `${origin}/assets/og-banner.jpg`);
      if (twImg) twImg.setAttribute('content', `${origin}/assets/og-banner.jpg`);
    }

    const sess = window.APAuth && window.APAuth.getSession ? window.APAuth.getSession() : null;
    const isAdm = Boolean(
      window.APAuth && window.APAuth.isAdmin() && sess && (
        sess.role === 'superadmin' ||
        (Array.isArray(sess.permissions) && sess.permissions.includes('site_content'))
      )
    );
    document.body.classList.toggle('ap-is-cms-admin', isAdm);
    document.querySelectorAll('[data-admin-only]').forEach((b) => {
      b.hidden = !isAdm;
    });
  }

  // ══════════════════════════════════════
  // FULL SITE STUDIO CMS MODAL (ALL SECTIONS EDITABLE)
  // ══════════════════════════════════════
  function ensureAdminEditorModals() {
    if (document.getElementById('apCmsModal')) return;
    const style = document.createElement('style');
    style.textContent = `
      .ap-cms-overlay{position:fixed;inset:0;background:rgba(2,6,23,.74);backdrop-filter:blur(5px);z-index:4200;display:flex;align-items:center;justify-content:center;padding:14px;opacity:0;pointer-events:none;transition:opacity .25s}
      .ap-cms-overlay.open{opacity:1;pointer-events:auto}
      .ap-cms-box{background:var(--panel,#fff);color:var(--heading,#0f172a);border:1px solid var(--border,#e2e8f0);border-radius:20px;width:100%;max-width:820px;max-height:92vh;overflow-y:auto;padding:24px;box-shadow:0 24px 64px rgba(0,0,0,.4);position:relative}
      .ap-cms-tabs{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:16px;padding:5px;border-radius:12px;background:var(--panel-soft,#f8fafc);border:1px solid var(--border,#e2e8f0)}
      .ap-cms-tab{padding:8px 12px;border:none;border-radius:9px;background:transparent;color:var(--gray,#64748b);font-family:inherit;font-size:12px;font-weight:700;cursor:pointer;transition:all .2s}
      .ap-cms-tab.active{background:#c83228;color:#fff}
      .ap-cms-pane{display:none}
      .ap-cms-pane.active{display:block}
      .ap-cms-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}
      .ap-cms-full{grid-column:1/-1}
      .ap-cms-field label{display:block;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.7px;margin-bottom:4px;color:var(--heading,#0f172a)}
      .ap-cms-input{width:100%;padding:9px 12px;border-radius:10px;border:1.5px solid var(--border,#e2e8f0);background:var(--panel-soft,#f8fafc);color:var(--heading,#0f172a);font-family:inherit;font-size:13px;outline:none}
      .ap-cms-input:focus{border-color:#c83228}
      .ap-logo-preview-row{display:flex;align-items:center;gap:14px;flex-wrap:wrap;padding:12px;border-radius:12px;background:var(--panel-soft,#f8fafc);border:1px solid var(--border,#e2e8f0)}
      .ap-logo-preview-img{width:56px;height:56px;border-radius:50%;background:#fff;border:2px solid #c83228;display:flex;align-items:center;justify-content:center;overflow:hidden;flex-shrink:0}
      .ap-cms-card{padding:14px;border-radius:14px;border:1px solid #cbd5e1;background:#f8fafc;color:#0f172a;margin-bottom:12px}
      .ap-cms-card strong,.ap-cms-card label,.ap-cms-card th,.ap-cms-card td,.ap-cms-card span{color:#0f172a}
      .ap-cms-card table{width:100%;border-collapse:collapse;font-size:12.5px}
      .ap-cms-card th,.ap-cms-card td{padding:7px 8px;border-bottom:1px solid #e2e8f0;text-align:left}
      .ap-cms-item-card{padding:11px 12px;border-radius:12px;border:1px solid #cbd5e1;background:#f8fafc;color:#0f172a;margin-bottom:8px;display:grid;grid-template-columns:1fr auto;gap:10px;align-items:center}
      .ap-cms-mini-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:8px;width:100%}
      body[data-theme="dark"] .ap-cms-box{background:#0b1424 !important;color:#f1f5f9 !important;border-color:rgba(148,163,184,.28) !important}
      body[data-theme="dark"] .ap-cms-field label,body[data-theme="dark"] .ap-cms-card label,body[data-theme="dark"] .ap-cms-card strong{color:#e2e8f0 !important}
      body[data-theme="dark"] .ap-cms-card{background:#111d33 !important;color:#f1f5f9 !important;border-color:rgba(148,163,184,.26) !important}
      body[data-theme="dark"] .ap-cms-card th{color:#93c5fd !important;border-bottom-color:rgba(148,163,184,.24) !important}
      body[data-theme="dark"] .ap-cms-card td{color:#e2e8f0 !important;border-bottom-color:rgba(148,163,184,.16) !important}
      body[data-theme="dark"] .ap-cms-card span{color:#cbd5e1}
      body[data-theme="dark"] .ap-cms-input,body[data-theme="dark"] .ap-logo-preview-row,body[data-theme="dark"] .ap-cms-item-card,body[data-theme="dark"] .ap-cms-tabs{background:#111d33 !important;color:#f1f5f9 !important;border-color:rgba(148,163,184,.28) !important}
      body[data-theme="dark"] .ap-cms-tab{color:#cbd5e1 !important}
      body[data-theme="dark"] .ap-cms-tab.active{background:#c83228 !important;color:#fff !important}
      body[data-theme="dark"] .ap-cms-box .ap-auth-sec-btn{background:#162544 !important;color:#f8fafc !important;border-color:rgba(148,163,184,.3) !important}
      @media(max-width:600px){.ap-cms-grid,.ap-cms-item-card{grid-template-columns:1fr}}
    `;
    document.head.appendChild(style);

    const cmsModal = document.createElement('div');
    cmsModal.id = 'apCmsModal';
    cmsModal.className = 'ap-cms-overlay';
    cmsModal.innerHTML = `
      <div class="ap-cms-box" role="dialog" aria-modal="true" aria-labelledby="apCmsTitle">
        <button class="ap-auth-close" type="button" id="apCmsClose" aria-label="Close">✕</button>
        <h3 id="apCmsTitle" style="font-family:'Rajdhani',sans-serif;font-size:26px;margin-bottom:2px">🛠️ Full Site Studio (CMS)</h3>
        <p style="font-size:13px;color:var(--gray,#64748b);margin-bottom:14px">Edit website branding, sections, SEO tags, and integrations — changes save locally &amp; sync securely when published.</p>

        <div class="ap-cms-tabs" id="apCmsTabs">
          <button type="button" class="ap-cms-tab active" data-cms-tab="brand">🎨 Brand &amp; Hero</button>
          <button type="button" class="ap-cms-tab" data-cms-tab="about">🏢 About &amp; Founder</button>
          <button type="button" class="ap-cms-tab" data-cms-tab="services">🔧 Services</button>
          <button type="button" class="ap-cms-tab" data-cms-tab="brands">🏷️ Brands</button>
          <button type="button" class="ap-cms-tab" data-cms-tab="reviews">⭐ Vision &amp; Reviews</button>
          <button type="button" class="ap-cms-tab" data-cms-tab="contact">📍 Location &amp; Contact</button>
          <button type="button" class="ap-cms-tab" data-cms-tab="integrations" id="cmsIntegrationsTabBtn">🔌 Alerts Setup</button>
          <button type="button" class="ap-cms-tab" data-cms-tab="domain" id="cmsDomainTabBtn">🌐 Domain, SEO &amp; Cache</button>
        </div>

        <!-- TAB 1: BRAND & HERO -->
        <div class="ap-cms-pane active" data-cms-pane="brand">
          <div class="ap-cms-grid">
            <div class="ap-cms-field ap-cms-full">
              <label>Company Logo (Auto-optimized PNG/WebP/SVG)</label>
              <div class="ap-logo-preview-row">
                <div class="ap-logo-preview-img" id="cmsLogoPreview"></div>
                <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
                  <input type="file" id="cmsLogoFile" accept="image/*" style="font-size:12px;max-width:220px">
                  <button type="button" id="cmsLogoResetBtn" class="ap-auth-sec-btn" style="padding:6px 12px;font-size:12px">Reset Default SVG</button>
                </div>
              </div>
            </div>
            <div class="ap-cms-field"><label>Brand Prefix</label><input class="ap-cms-input" id="cmsBrandTitle" type="text"></div>
            <div class="ap-cms-field"><label>Brand Accent Name</label><input class="ap-cms-input" id="cmsBrandAccent" type="text"></div>
            <div class="ap-cms-field ap-cms-full"><label>Navbar Subtitle</label><input class="ap-cms-input" id="cmsBrandSub" type="text"></div>
            <div class="ap-cms-field ap-cms-full"><label>Hero Badge Tag</label><input class="ap-cms-input" id="cmsHeroTag" type="text"></div>
            <div class="ap-cms-field ap-cms-full"><label>Hero Subtitle</label><input class="ap-cms-input" id="cmsHeroSub" type="text"></div>
            <div class="ap-cms-field ap-cms-full"><label>Hero Description</label><textarea class="ap-cms-input" id="cmsHeroDesc" rows="3"></textarea></div>
            <div class="ap-cms-field"><label>Products Stat</label><input class="ap-cms-input" id="cmsStatProducts" type="text"></div>
            <div class="ap-cms-field"><label>Customers Stat</label><input class="ap-cms-input" id="cmsStatCustomers" type="text"></div>
            <div class="ap-cms-field"><label>Clients Stat</label><input class="ap-cms-input" id="cmsStatClients" type="text"></div>
            <div class="ap-cms-field"><label>Repaired Stat</label><input class="ap-cms-input" id="cmsStatRepaired" type="text"></div>
            <div class="ap-cms-field"><label>Festive UI Edition</label>
              <select class="ap-cms-input" id="cmsFestiveMode">
                <option value="winter">❄️ Year-End &amp; Festive Sparkle</option>
                <option value="diwali">🪔 Festive Gold &amp; Lights</option>
                <option value="republic">🇮🇳 National / Tricolor Accent</option>
                <option value="none">Standard Corporate (Off)</option>
              </select>
            </div>
            <div class="ap-cms-field"><label>Festive Hero Banner Text</label><input class="ap-cms-input" id="cmsFestiveBadge" type="text" placeholder="✨ Year-End Festive Season Offers..."></div>
          </div>
        </div>

        <!-- TAB 2: ABOUT & FOUNDER -->
        <div class="ap-cms-pane" data-cms-pane="about">
          <div class="ap-cms-grid">
            <div class="ap-cms-field ap-cms-full"><label>About Heading</label><input class="ap-cms-input" id="cmsAboutHeading" type="text"></div>
            <div class="ap-cms-field ap-cms-full"><label>About Paragraph 1</label><textarea class="ap-cms-input" id="cmsAboutDesc1" rows="2"></textarea></div>
            <div class="ap-cms-field ap-cms-full"><label>Core Specialisation</label><textarea class="ap-cms-input" id="cmsAboutFocus" rows="2"></textarea></div>
            <div class="ap-cms-field ap-cms-full"><label>About Paragraph 2</label><textarea class="ap-cms-input" id="cmsAboutDesc2" rows="2"></textarea></div>
            <div class="ap-cms-field ap-cms-full">
              <label>Founder Photo (Optional Upload)</label>
              <div class="ap-logo-preview-row">
                <div class="ap-logo-preview-img" id="cmsFounderPreview" style="border-radius:12px"></div>
                <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
                  <input type="file" id="cmsFounderFile" accept="image/*" style="font-size:12px;max-width:220px">
                  <button type="button" id="cmsFounderResetBtn" class="ap-auth-sec-btn" style="padding:6px 12px;font-size:12px">Reset Default</button>
                </div>
              </div>
            </div>
            <div class="ap-cms-field"><label>Founder Name</label><input class="ap-cms-input" id="cmsFounderName" type="text"></div>
            <div class="ap-cms-field"><label>Founder Title</label><input class="ap-cms-input" id="cmsFounderTitle" type="text"></div>
            <div class="ap-cms-field ap-cms-full"><label>Founder Bio 1</label><textarea class="ap-cms-input" id="cmsFounderBio1" rows="2"></textarea></div>
            <div class="ap-cms-field ap-cms-full"><label>Founder Bio 2</label><textarea class="ap-cms-input" id="cmsFounderBio2" rows="2"></textarea></div>
            <div class="ap-cms-field ap-cms-full"><label>RMA Banner Heading</label><input class="ap-cms-input" id="cmsRmaHeading" type="text"></div>
            <div class="ap-cms-field ap-cms-full"><label>RMA Banner Description</label><textarea class="ap-cms-input" id="cmsRmaDesc" rows="2"></textarea></div>
          </div>
        </div>

        <!-- TAB 3: SERVICES & OFFERINGS -->
        <div class="ap-cms-pane" data-cms-pane="services">
          <div style="margin-bottom:14px;padding:12px;border-radius:14px;border:1px solid var(--border,#e2e8f0);background:var(--panel-soft,#f8fafc)">
            <h4 style="font-size:14.5px;margin-bottom:8px">Add New Service Card &amp; Optional Logo</h4>
            <div class="ap-cms-mini-grid" style="align-items:center">
              <input class="ap-cms-input" id="newSvcIcon" placeholder="Emoji Icon (e.g. 🔧)" maxlength="4">
              <input class="ap-cms-input" id="newSvcName" placeholder="Service Name *">
              <input class="ap-cms-input" id="newSvcSub" placeholder="Short Subtitle *">
              <div style="display:flex;align-items:center;gap:8px">
                <div id="newSvcLogoPreview" style="width:38px;height:38px;border-radius:10px;background:#fff;border:1px solid var(--border,#cbd5e1);display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:800;color:#475569;overflow:hidden;flex-shrink:0">Icon</div>
                <input class="ap-cms-input" id="newSvcLogo" type="file" accept="image/*" style="padding:6px">
              </div>
              <button type="button" id="addSvcBtn" class="ap-auth-submit" style="margin-top:0;padding:8px 12px">+ Add Service</button>
            </div>
          </div>
          <div id="cmsServicesList" style="margin-bottom:16px"></div>
          <h4 style="font-size:14px;margin-bottom:8px">Detailed Service Categories</h4>
          <div id="cmsOfferingsList"></div>
        </div>

        <!-- TAB 4: BRANDS -->
        <div class="ap-cms-pane" data-cms-pane="brands">
          <div style="margin-bottom:14px;padding:12px;border-radius:14px;border:1px solid var(--border,#e2e8f0);background:var(--panel-soft,#f8fafc)">
            <h4 style="font-size:14.5px;margin-bottom:8px">Add New Brand &amp; Logo</h4>
            <div class="ap-cms-mini-grid" style="align-items:center">
              <input class="ap-cms-input" id="newBrandName" placeholder="Brand Name (e.g. MikroTik)">
              <input class="ap-cms-input" id="newBrandColor" type="color" value="#0284c7" style="height:38px;padding:3px">
              <div style="display:flex;align-items:center;gap:8px">
                <div id="newBrandLogoPreview" style="width:38px;height:38px;border-radius:10px;background:#fff;border:1px solid var(--border,#cbd5e1);display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:800;color:#475569;overflow:hidden;flex-shrink:0">Logo</div>
                <input class="ap-cms-input" id="newBrandLogo" type="file" accept="image/*" style="padding:6px">
              </div>
              <button type="button" id="addBrandBtn" class="ap-auth-submit" style="margin-top:0;padding:8px 12px">+ Add Brand</button>
            </div>
          </div>
          <p style="font-size:12.5px;color:var(--gray,#475569);margin-bottom:8px">Upload custom logos (PNG/SVG/WebP/JPG) or adjust brand accent colors for any brand below:</p>
          <div id="cmsBrandsList"></div>
        </div>

        <!-- TAB 5: VISION, TESTIMONIALS & CERTS -->
        <div class="ap-cms-pane" data-cms-pane="reviews">
          <div class="ap-cms-grid" style="margin-bottom:14px">
            <div class="ap-cms-field ap-cms-full"><label>Our Vision</label><textarea class="ap-cms-input" id="cmsVisionText" rows="2"></textarea></div>
            <div class="ap-cms-field ap-cms-full"><label>Our Mission</label><textarea class="ap-cms-input" id="cmsMissionText" rows="2"></textarea></div>
          </div>
          <h4 style="font-size:14px;margin-bottom:8px">Add Customer Testimonial &amp; Optional Photo</h4>
          <div class="ap-cms-mini-grid" style="margin-bottom:12px;align-items:center">
            <input class="ap-cms-input" id="newRevName" placeholder="Customer Name *">
            <input class="ap-cms-input" id="newRevOrg" placeholder="Company / Org *">
            <input class="ap-cms-input" id="newRevText" placeholder="Review text *">
            <div style="display:flex;align-items:center;gap:8px">
              <div id="newRevPhotoPreview" style="width:38px;height:38px;border-radius:50%;background:#fff;border:1px solid var(--border,#cbd5e1);display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:800;color:#475569;overflow:hidden;flex-shrink:0">Pic</div>
              <input class="ap-cms-input" id="newRevPhoto" type="file" accept="image/*" style="padding:6px">
            </div>
            <button type="button" id="addRevBtn" class="ap-auth-submit" style="margin-top:0;padding:8px 12px">+ Add Review</button>
          </div>
          <div id="cmsReviewsList"></div>
        </div>

        <!-- TAB 6: LOCATION & CONTACT -->
        <div class="ap-cms-pane" data-cms-pane="contact">
          <div class="ap-cms-grid">
            <div class="ap-cms-field"><label>Office 1 Title</label><input class="ap-cms-input" id="cmsOff1Title" type="text"></div>
            <div class="ap-cms-field"><label>Office 1 Address</label><input class="ap-cms-input" id="cmsOff1Addr" type="text"></div>
            <div class="ap-cms-field"><label>Office 2 Title</label><input class="ap-cms-input" id="cmsOff2Title" type="text"></div>
            <div class="ap-cms-field"><label>Office 2 Address</label><input class="ap-cms-input" id="cmsOff2Addr" type="text"></div>
            <div class="ap-cms-field"><label>Primary Phone</label><input class="ap-cms-input" id="cmsPhone1" type="text"></div>
            <div class="ap-cms-field"><label>Secondary Phone</label><input class="ap-cms-input" id="cmsPhone2" type="text"></div>
            <div class="ap-cms-field"><label>Alternate Phone</label><input class="ap-cms-input" id="cmsPhone3" type="text"></div>
            <div class="ap-cms-field"><label>Business Email</label><input class="ap-cms-input" id="cmsEmail" type="email"></div>
            <div class="ap-cms-field ap-cms-full"><label>Working Hours</label><input class="ap-cms-input" id="cmsHours" type="text"></div>
            <div class="ap-cms-field"><label>GSTIN</label><input class="ap-cms-input" id="cmsGstin" type="text"></div>
            <div class="ap-cms-field"><label>MSME UDYAM</label><input class="ap-cms-input" id="cmsMsme" type="text"></div>
          </div>
        </div>

        <!-- TAB 7: SMTP, WHATSAPP API & TELEGRAM SETUP (SUPER ADMIN) -->
        <div class="ap-cms-pane" data-cms-pane="integrations">
          <div class="ap-cms-card">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;gap:8px;flex-wrap:wrap">
              <strong style="font-size:14px">✉️ SMTP Email Configuration</strong>
              <label style="font-size:12px;font-weight:700;display:flex;align-items:center;gap:6px;cursor:pointer">
                <input type="checkbox" id="intSmtpEnabled"> Enable SMTP
              </label>
            </div>
            <div class="ap-cms-grid">
              <div class="ap-cms-field"><label>SMTP Host</label><input class="ap-cms-input" id="intSmtpHost" placeholder="smtp.gmail.com"></div>
              <div class="ap-cms-field"><label>SMTP Port</label><input class="ap-cms-input" id="intSmtpPort" type="number" placeholder="465"></div>
              <div class="ap-cms-field"><label>SMTP User / Email</label><input class="ap-cms-input" id="intSmtpUser" placeholder="apenterprises333@gmail.com"></div>
              <div class="ap-cms-field"><label>SMTP Password / App Pass</label><input class="ap-cms-input" id="intSmtpPass" type="password" placeholder="App Password or SMTP Password"></div>
              <div class="ap-cms-field"><label>From Email</label><input class="ap-cms-input" id="intSmtpFrom" placeholder="apenterprises333@gmail.com"></div>
              <div class="ap-cms-field"><label>Admin Alert Email</label><input class="ap-cms-input" id="intSmtpAdmin" placeholder="apenterprises333@gmail.com"></div>
            </div>
            <div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap;align-items:center">
              <label style="font-size:12px;display:flex;align-items:center;gap:6px;cursor:pointer"><input type="checkbox" id="intSmtpSecure" checked> SSL/TLS (port 465)</label>
              <button type="button" id="testSmtpBtn" class="ap-auth-sec-btn" style="padding:6px 12px;font-size:12px;margin-left:auto">🧪 Test SMTP</button>
            </div>
          </div>

          <div class="ap-cms-card">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;gap:8px;flex-wrap:wrap">
              <strong style="font-size:14px">💬 WhatsApp API Configuration</strong>
              <label style="font-size:12px;font-weight:700;display:flex;align-items:center;gap:6px;cursor:pointer">
                <input type="checkbox" id="intWpEnabled"> Enable Auto WhatsApp
              </label>
            </div>
            <div class="ap-cms-grid">
              <div class="ap-cms-field"><label>Provider</label>
                <select class="ap-cms-input" id="intWpProvider">
                  <option value="meta">Meta WhatsApp Cloud API</option>
                  <option value="webhook">Custom Webhook / Gateway API</option>
                </select>
              </div>
              <div class="ap-cms-field"><label>Admin WhatsApp Number</label><input class="ap-cms-input" id="intWpAdminPhone" placeholder="9891375767"></div>
              <div class="ap-cms-field"><label>Meta Phone Number ID</label><input class="ap-cms-input" id="intWpPhoneId" placeholder="Meta Cloud Phone ID"></div>
              <div class="ap-cms-field"><label>Meta Access Token</label><input class="ap-cms-input" id="intWpToken" type="password" placeholder="EAA..."></div>
              <div class="ap-cms-field"><label>Webhook URL (if Webhook)</label><input class="ap-cms-input" id="intWpWebhookUrl" placeholder="https://api.example.com/send-wp"></div>
              <div class="ap-cms-field"><label>Webhook Bearer Token</label><input class="ap-cms-input" id="intWpWebhookToken" type="password" placeholder="Optional webhook token"></div>
            </div>
            <div style="margin-top:10px;display:flex;justify-content:flex-end">
              <button type="button" id="testWpBtn" class="ap-auth-sec-btn" style="padding:6px 12px;font-size:12px">🧪 Test WhatsApp</button>
            </div>
          </div>

          <div class="ap-cms-card">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;gap:8px;flex-wrap:wrap">
              <strong style="font-size:14px">✈️ Telegram Bot Configuration</strong>
              <label style="font-size:12px;font-weight:700;display:flex;align-items:center;gap:6px;cursor:pointer">
                <input type="checkbox" id="intTgEnabled"> Enable Telegram Alerts
              </label>
            </div>
            <div class="ap-cms-grid">
              <div class="ap-cms-field"><label>Telegram Bot Token</label><input class="ap-cms-input" id="intTgToken" type="password" placeholder="123456789:AA..."></div>
              <div class="ap-cms-field"><label>Telegram Chat / Group ID</label><input class="ap-cms-input" id="intTgChatId" placeholder="-1001234567890 or user id"></div>
            </div>
            <div style="margin-top:10px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
              <button type="button" id="saveIntegrationsBtn" class="ap-auth-submit" style="width:auto;padding:7px 14px;font-size:12.5px;margin-top:0">💾 Save Integrations Only</button>
              <button type="button" id="testTgBtn" class="ap-auth-sec-btn" style="padding:6px 12px;font-size:12px">🧪 Test Telegram</button>
            </div>
          </div>
          <div id="apIntMsg" class="ap-auth-msg"></div>
        </div>

        <!-- TAB 8: DOMAIN, DNS & HTTPS SETUP (SUPER ADMIN) -->
        <div class="ap-cms-pane" data-cms-pane="domain">
          <div class="ap-cms-card">
            <strong style="font-size:14px;display:block;margin-bottom:10px">🌐 Custom Domain, HTTPS &amp; CORS Setup</strong>
            <div class="ap-cms-grid">
              <div class="ap-cms-field"><label>Primary Domain</label><input class="ap-cms-input" id="dnsPrimaryDomain" placeholder="apenterprises.in"></div>
              <div class="ap-cms-field"><label>Server Public IP</label><input class="ap-cms-input" id="dnsServerIp" placeholder="YOUR_AWS_IP"></div>
              <div class="ap-cms-field"><label>API Subdomain (Optional)</label><input class="ap-cms-input" id="dnsApiSub" placeholder="api.apenterprises.in"></div>
              <div class="ap-cms-field"><label>HTTPS / SSL Mode</label>
                <select class="ap-cms-input" id="dnsSslMode">
                  <option value="letsencrypt">Let's Encrypt / Auto HTTPS</option>
                  <option value="cloudflare">Cloudflare Proxied SSL (Full)</option>
                  <option value="selfsigned">K3s Self-Signed HTTPS Cert</option>
                </select>
              </div>
              <div class="ap-cms-field ap-cms-full"><label>SPF TXT Record (For Email/SMTP)</label><input class="ap-cms-input" id="dnsSpfTxt" placeholder="v=spf1 include:_spf.google.com ~all"></div>
            </div>
            <div style="margin-top:10px;display:flex;gap:14px;flex-wrap:wrap;align-items:center">
              <label style="font-size:12px;font-weight:700;display:flex;align-items:center;gap:6px;cursor:pointer"><input type="checkbox" id="dnsWwwEnabled" checked> Include www CNAME</label>
              <label style="font-size:12px;font-weight:700;display:flex;align-items:center;gap:6px;cursor:pointer"><input type="checkbox" id="dnsForceHttps" checked> Force HTTPS</label>
            </div>
            <div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap">
              <button type="button" id="saveDomainDnsBtn" class="ap-auth-submit" style="width:auto;padding:8px 16px;font-size:12.5px;margin-top:0">💾 Save Domain &amp; DNS</button>
              <button type="button" id="checkDomainDnsBtn" class="ap-auth-sec-btn" style="padding:8px 14px;font-size:12.5px">🔍 Verify Live DNS</button>
            </div>
          </div>

          <div class="ap-cms-card">
            <strong style="font-size:13.5px;display:block;margin-bottom:8px">📋 DNS Records to Add at GoDaddy / Hostinger / Cloudflare</strong>
            <div id="dnsRecordsTableWrap" style="overflow-x:auto"></div>
            <div style="margin-top:10px;font-size:12px">
              Issue/refresh HTTPS certificate on your server:
              <code id="dnsTlsCmd" style="display:block;margin-top:4px;padding:8px 10px;border-radius:8px;background:rgba(2,6,23,.85);color:#38bdf8;font-size:11.5px;word-break:break-all"></code>
            </div>
          </div>

          <div class="ap-cms-card">
            <strong style="font-size:14px;display:block;margin-bottom:10px">🔎 Search Engine Optimization (SEO) &amp; Social Link Preview</strong>
            <div class="ap-cms-grid">
              <div class="ap-cms-field ap-cms-full"><label>SEO Title (Google &amp; WhatsApp Share Title)</label><input class="ap-cms-input" id="cmsSeoTitle" placeholder="A.P. Enterprises — Enterprise IT Solutions..."></div>
              <div class="ap-cms-field ap-cms-full"><label>SEO Meta Description (Link Share Snippet)</label><textarea class="ap-cms-input" id="cmsSeoDesc" rows="2"></textarea></div>
              <div class="ap-cms-field ap-cms-full"><label>SEO Keywords (Comma Separated)</label><input class="ap-cms-input" id="cmsSeoKeywords" placeholder="A.P. Enterprises, Nehru Place IT Repair..."></div>
            </div>
            <div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap;align-items:center">
              <button type="button" id="purgeCacheBtn" class="ap-auth-sec-btn" style="padding:8px 14px;font-size:12.5px">🔄 Purge Cache &amp; Force Refresh</button>
              <span style="font-size:11.5px">Clears browser cache storage &amp; server response cache immediately.</span>
            </div>
          </div>
          <div id="apDomainMsg" class="ap-auth-msg"></div>
        </div>

        <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:16px">
          <button type="button" id="cmsSaveAllBtn" class="ap-auth-submit" style="flex:1;margin-top:0">💾 Save All Changes</button>
          <button type="button" id="cmsRestoreAllBtn" class="ap-auth-sec-btn" style="padding:10px 16px">↺ Restore Defaults</button>
        </div>
        <div id="apCmsMsg" class="ap-auth-msg"></div>
      </div>
    `;
    document.body.appendChild(cmsModal);

    // Client Manager Modal
    const clientModal = document.createElement('div');
    clientModal.id = 'apClientsModal';
    clientModal.className = 'ap-cms-overlay';
    clientModal.innerHTML = `
      <div class="ap-cms-box" role="dialog" aria-modal="true" aria-labelledby="apClientsTitle">
        <button class="ap-auth-close" type="button" id="apClientsClose" aria-label="Close">✕</button>
        <h3 id="apClientsTitle" style="font-family:'Rajdhani',sans-serif;font-size:26px;margin-bottom:4px">🏢 Admin Client Manager</h3>
        <p style="font-size:13px;color:var(--gray,#64748b);margin-bottom:14px">Add, edit, upload custom client logos, or remove clients across Home &amp; Client Directory.</p>
        <form id="apClientForm" class="ap-cms-grid" style="margin-bottom:18px;padding:14px;border-radius:14px;border:1px solid var(--border,#e2e8f0);background:var(--panel-soft,#f8fafc)">
          <input type="hidden" id="clEditIdx" value="-1">
          <div class="ap-cms-field"><label for="clName">Client Name *</label><input class="ap-cms-input" id="clName" type="text" required></div>
          <div class="ap-cms-field"><label for="clShort">Short Badge (2-3 chars) *</label><input class="ap-cms-input" id="clShort" type="text" maxlength="4" required></div>
          <div class="ap-cms-field"><label for="clSector">Sector Subtitle *</label><input class="ap-cms-input" id="clSector" type="text" required></div>
          <div class="ap-cms-field"><label for="clTag">Pill Tag *</label><input class="ap-cms-input" id="clTag" type="text" required></div>
          <div class="ap-cms-field"><label for="clMeta">Directory Category</label><input class="ap-cms-input" id="clMeta" type="text"></div>
          <div class="ap-cms-field"><label for="clColor">Badge Color</label><input class="ap-cms-input" id="clColor" type="color" value="#007DB8" style="height:38px;padding:3px"></div>
          <div class="ap-cms-field ap-cms-full"><label for="clNote">Description Note</label><input class="ap-cms-input" id="clNote" type="text"></div>
          <div class="ap-cms-field ap-cms-full"><label for="clLogoFile">Optional Client Logo Image</label><input type="file" id="clLogoFile" accept="image/*" style="font-size:12px"></div>
          <div class="ap-cms-full" style="display:flex;gap:10px;flex-wrap:wrap">
            <button type="submit" class="ap-auth-submit" style="flex:1;margin-top:0" id="clSaveBtn">+ Add Client</button>
            <button type="button" class="ap-auth-sec-btn" id="clCancelEditBtn" style="display:none">Cancel Edit</button>
          </div>
        </form>
        <div id="apClientMsg" class="ap-auth-msg" style="margin-bottom:12px"></div>
        <div id="apAdminClientsList"></div>
      </div>
    `;
    document.body.appendChild(clientModal);

    let draftConfig = getConfig();
    let pendingLogoUrl = null;
    let pendingFounderUrl = null;
    let pendingBrandImgUrl = '';
    let pendingSvcImgUrl = '';
    let pendingRevImgUrl = '';
    let pendingClientImgUrl = null;

    cmsModal.addEventListener('click', (e) => { if (e.target === cmsModal) cmsModal.classList.remove('open'); });
    document.getElementById('apCmsClose').addEventListener('click', () => cmsModal.classList.remove('open'));
    clientModal.addEventListener('click', (e) => { if (e.target === clientModal) clientModal.classList.remove('open'); });
    document.getElementById('apClientsClose').addEventListener('click', () => clientModal.classList.remove('open'));

    document.getElementById('apCmsTabs').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-cms-tab]');
      if (!btn) return;
      switchCmsTab(btn.getAttribute('data-cms-tab'));
    });

    function switchCmsTab(tab) {
      document.querySelectorAll('#apCmsTabs [data-cms-tab]').forEach((b) => b.classList.toggle('active', b.getAttribute('data-cms-tab') === tab));
      document.querySelectorAll('#apCmsModal [data-cms-pane]').forEach((p) => p.classList.toggle('active', p.getAttribute('data-cms-pane') === tab));
    }

    document.getElementById('cmsLogoFile').addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        pendingLogoUrl = await compressImageFile(file, 360);
        document.getElementById('cmsLogoPreview').innerHTML = `<img src="${pendingLogoUrl}" alt="Preview" style="width:100%;height:100%;object-fit:contain">`;
      } catch (err) {
        const msg = document.getElementById('apCmsMsg');
        msg.className = 'ap-auth-msg error';
        msg.textContent = err.message;
      }
    });
    document.getElementById('cmsLogoResetBtn').addEventListener('click', () => {
      pendingLogoUrl = '';
      document.getElementById('cmsLogoFile').value = '';
      document.getElementById('cmsLogoPreview').innerHTML = defaultLogoSvg(44);
    });

    document.getElementById('cmsFounderFile').addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        pendingFounderUrl = await compressImageFile(file, 480);
        document.getElementById('cmsFounderPreview').innerHTML = `<img src="${pendingFounderUrl}" alt="Founder" style="width:100%;height:100%;object-fit:cover">`;
      } catch (err) {
        const msg = document.getElementById('apCmsMsg');
        msg.className = 'ap-auth-msg error';
        msg.textContent = err.message;
      }
    });
    document.getElementById('cmsFounderResetBtn').addEventListener('click', () => {
      pendingFounderUrl = '';
      document.getElementById('cmsFounderFile').value = '';
      document.getElementById('cmsFounderPreview').innerHTML = defaultFounderSvg();
    });

    // Services & Offerings lists inside CMS (with Service Logo Upload & Clear)
    function renderCmsServices() {
      document.getElementById('cmsServicesList').innerHTML = (draftConfig.services || []).map((s, idx) => `
        <div class="ap-cms-item-card" style="gap:10px">
          <div class="ap-cms-mini-grid" style="align-items:center">
            <div style="display:flex;align-items:center;gap:8px">
              <div style="width:40px;height:40px;border-radius:11px;background:#fff;border:1px solid var(--border,#cbd5e1);display:flex;align-items:center;justify-content:center;overflow:hidden;flex-shrink:0">
                ${s.img
                  ? `<img src="${s.img}" alt="${esc(s.name)}" style="max-width:34px;max-height:34px;object-fit:contain">`
                  : `<span style="font-size:18px">${esc(s.icon || '🔧')}</span>`}
              </div>
              <input class="ap-cms-input" data-svc-i="${idx}" data-svc-k="icon" value="${esc(s.icon)}" placeholder="Icon" style="max-width:68px">
            </div>
            <input class="ap-cms-input" data-svc-i="${idx}" data-svc-k="name" value="${esc(s.name)}" placeholder="Name">
            <input class="ap-cms-input" data-svc-i="${idx}" data-svc-k="sub" value="${esc(s.sub)}" placeholder="Subtitle">
            <label style="display:flex;align-items:center;gap:6px;padding:6px 10px;border-radius:10px;border:1px dashed var(--border,#94a3b8);background:var(--panel,#fff);cursor:pointer;font-size:12px;font-weight:700;color:var(--heading,#0f172a);justify-content:center">
              <span>${s.img ? '🔄 Change Logo' : '📤 Add Logo'}</span>
              <input type="file" data-svc-file="${idx}" accept="image/*" style="display:none">
            </label>
          </div>
          <div style="display:flex;gap:6px;align-items:center">
            ${s.img ? `<button type="button" data-clear-svc-img="${idx}" class="ap-auth-sec-btn" style="padding:7px 10px;font-size:12px">Clear Logo</button>` : ''}
            <button type="button" data-del-svc="${idx}" class="ap-auth-sec-btn danger" style="padding:7px 11px;font-size:12px">Delete</button>
          </div>
        </div>
      `).join('');

      document.getElementById('cmsOfferingsList').innerHTML = (draftConfig.offerings || []).map((o, idx) => `
        <div class="ap-cms-item-card" style="grid-template-columns:1fr">
          <div class="ap-cms-mini-grid">
            <input class="ap-cms-input" data-off-i="${idx}" data-off-k="icon" value="${esc(o.icon)}" placeholder="Icon">
            <input class="ap-cms-input" data-off-i="${idx}" data-off-k="title" value="${esc(o.title)}" placeholder="Category Title">
            <input class="ap-cms-input" data-off-i="${idx}" data-off-k="sub" value="${esc(o.sub)}" placeholder="Subtitle">
          </div>
          <textarea class="ap-cms-input" rows="2" data-off-i="${idx}" data-off-k="items" placeholder="Comma or newline separated items">${esc((o.items || []).join('\n'))}</textarea>
        </div>
      `).join('');
    }

    document.getElementById('newSvcLogo').addEventListener('change', async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      try {
        pendingSvcImgUrl = await compressImageFile(f, 200);
        const pv = document.getElementById('newSvcLogoPreview');
        if (pv) pv.innerHTML = `<img src="${pendingSvcImgUrl}" alt="Logo" style="max-width:34px;max-height:34px;object-fit:contain">`;
      } catch (err) {
        const msg = document.getElementById('apCmsMsg');
        if (msg) { msg.className = 'ap-auth-msg error'; msg.textContent = err.message; }
      }
    });
    document.getElementById('cmsServicesList').addEventListener('change', async (e) => {
      const idxAttr = e.target.getAttribute('data-svc-file');
      if (idxAttr === null) return;
      const f = e.target.files[0];
      if (!f) return;
      try {
        draftConfig.services[Number(idxAttr)].img = await compressImageFile(f, 200);
        renderCmsServices();
      } catch (err) {
        const msg = document.getElementById('apCmsMsg');
        if (msg) { msg.className = 'ap-auth-msg error'; msg.textContent = err.message; }
      }
    });
    document.getElementById('cmsServicesList').addEventListener('input', (e) => {
      const i = e.target.getAttribute('data-svc-i');
      const k = e.target.getAttribute('data-svc-k');
      if (i !== null && k) draftConfig.services[Number(i)][k] = e.target.value;
    });
    document.getElementById('cmsServicesList').addEventListener('click', (e) => {
      const clearBtn = e.target.closest('[data-clear-svc-img]');
      if (clearBtn) {
        const idx = Number(clearBtn.getAttribute('data-clear-svc-img'));
        if (draftConfig.services[idx]) draftConfig.services[idx].img = '';
        renderCmsServices();
        return;
      }
      const btn = e.target.closest('[data-del-svc]');
      if (!btn) return;
      draftConfig.services.splice(Number(btn.getAttribute('data-del-svc')), 1);
      renderCmsServices();
    });
    document.getElementById('addSvcBtn').addEventListener('click', () => {
      const name = document.getElementById('newSvcName').value.trim();
      const sub = document.getElementById('newSvcSub').value.trim();
      if (!name) return;
      draftConfig.services.push({ icon: document.getElementById('newSvcIcon').value.trim() || '🔧', name, sub: sub || 'IT Service', img: pendingSvcImgUrl || '' });
      document.getElementById('newSvcIcon').value = '';
      document.getElementById('newSvcName').value = '';
      document.getElementById('newSvcSub').value = '';
      document.getElementById('newSvcLogo').value = '';
      const pv = document.getElementById('newSvcLogoPreview');
      if (pv) pv.innerHTML = 'Icon';
      pendingSvcImgUrl = '';
      renderCmsServices();
    });
    document.getElementById('cmsOfferingsList').addEventListener('input', (e) => {
      const i = e.target.getAttribute('data-off-i');
      const k = e.target.getAttribute('data-off-k');
      if (i === null || !k) return;
      if (k === 'items') {
        draftConfig.offerings[Number(i)].items = e.target.value.split(/\n+/).map((x) => x.trim()).filter(Boolean);
      } else {
        draftConfig.offerings[Number(i)][k] = e.target.value;
      }
    });

    // Brands list inside CMS (with per-brand Logo Upload & Clear)
    function renderCmsBrands() {
      document.getElementById('cmsBrandsList').innerHTML = (draftConfig.brands || []).map((b, idx) => `
        <div class="ap-cms-item-card" style="gap:10px">
          <div class="ap-cms-mini-grid" style="align-items:center">
            <div style="display:flex;align-items:center;gap:8px">
              <div style="width:42px;height:42px;border-radius:11px;background:#fff;border:1px solid var(--border,#cbd5e1);display:flex;align-items:center;justify-content:center;overflow:hidden;flex-shrink:0">
                ${b.img
                  ? `<img src="${b.img}" alt="${esc(b.n)}" style="max-width:36px;max-height:36px;object-fit:contain">`
                  : `<span style="font-size:12px;font-weight:800;color:${esc(b.c || '#0284c7')}">${esc((b.n || 'BR').slice(0, 3).toUpperCase())}</span>`}
              </div>
              <input class="ap-cms-input" data-br-i="${idx}" data-br-k="n" value="${esc(b.n)}" placeholder="Brand Name">
            </div>
            <input class="ap-cms-input" data-br-i="${idx}" data-br-k="c" type="color" value="${/^#[0-9a-f]{6}$/i.test(b.c) ? b.c : '#0284c7'}" style="height:38px;padding:2px">
            <label style="display:flex;align-items:center;gap:6px;padding:6px 10px;border-radius:10px;border:1px dashed var(--border,#94a3b8);background:var(--panel,#fff);cursor:pointer;font-size:12px;font-weight:700;color:var(--heading,#0f172a);justify-content:center">
              <span>${b.img ? '🔄 Change Logo' : '📤 Upload Logo'}</span>
              <input type="file" data-br-file="${idx}" accept="image/*" style="display:none">
            </label>
          </div>
          <div style="display:flex;gap:6px;align-items:center">
            ${b.img ? `<button type="button" data-clear-br-img="${idx}" class="ap-auth-sec-btn" style="padding:7px 10px;font-size:12px" title="Remove Uploaded Logo">Clear Logo</button>` : ''}
            <button type="button" data-del-br="${idx}" class="ap-auth-sec-btn danger" style="padding:7px 11px;font-size:12px">Delete</button>
          </div>
        </div>
      `).join('');
    }
    document.getElementById('newBrandLogo').addEventListener('change', async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      try {
        pendingBrandImgUrl = await compressImageFile(f, 240);
        const pv = document.getElementById('newBrandLogoPreview');
        if (pv) pv.innerHTML = `<img src="${pendingBrandImgUrl}" alt="Logo" style="max-width:34px;max-height:34px;object-fit:contain">`;
      } catch (err) {
        const msg = document.getElementById('apCmsMsg');
        if (msg) { msg.className = 'ap-auth-msg error'; msg.textContent = err.message; }
      }
    });
    document.getElementById('addBrandBtn').addEventListener('click', () => {
      const n = document.getElementById('newBrandName').value.trim();
      if (!n) return;
      draftConfig.brands.push({ n, c: document.getElementById('newBrandColor').value || '#0284c7', img: pendingBrandImgUrl || '' });
      document.getElementById('newBrandName').value = '';
      document.getElementById('newBrandLogo').value = '';
      const pv = document.getElementById('newBrandLogoPreview');
      if (pv) pv.innerHTML = 'Logo';
      pendingBrandImgUrl = '';
      renderCmsBrands();
    });
    document.getElementById('cmsBrandsList').addEventListener('change', async (e) => {
      const idxAttr = e.target.getAttribute('data-br-file');
      if (idxAttr === null) return;
      const f = e.target.files[0];
      if (!f) return;
      try {
        const imgUrl = await compressImageFile(f, 240);
        draftConfig.brands[Number(idxAttr)].img = imgUrl;
        renderCmsBrands();
      } catch (err) {
        const msg = document.getElementById('apCmsMsg');
        if (msg) { msg.className = 'ap-auth-msg error'; msg.textContent = err.message; }
      }
    });
    document.getElementById('cmsBrandsList').addEventListener('input', (e) => {
      const i = e.target.getAttribute('data-br-i');
      const k = e.target.getAttribute('data-br-k');
      if (i !== null && k) draftConfig.brands[Number(i)][k] = e.target.value;
    });
    document.getElementById('cmsBrandsList').addEventListener('click', (e) => {
      const clearBtn = e.target.closest('[data-clear-br-img]');
      if (clearBtn) {
        const idx = Number(clearBtn.getAttribute('data-clear-br-img'));
        if (draftConfig.brands[idx]) draftConfig.brands[idx].img = '';
        renderCmsBrands();
        return;
      }
      const btn = e.target.closest('[data-del-br]');
      if (!btn) return;
      draftConfig.brands.splice(Number(btn.getAttribute('data-del-br')), 1);
      renderCmsBrands();
    });

    // Reviews list inside CMS (with Customer Photo Upload & Clear)
    function renderCmsReviews() {
      document.getElementById('cmsReviewsList').innerHTML = (draftConfig.testimonials || []).map((t, idx) => `
        <div class="ap-cms-item-card" style="gap:10px">
          <div style="display:flex;align-items:flex-start;gap:10px">
            <div style="width:42px;height:42px;border-radius:50%;background:${esc(t.color || '#c83228')};color:#fff;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:13px;overflow:hidden;flex-shrink:0">
              ${t.img
                ? `<img src="${t.img}" alt="${esc(t.name)}" style="width:100%;height:100%;object-fit:cover">`
                : esc((t.name || 'AP').split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase())}
            </div>
            <div>
              <strong>${esc(t.name)}</strong> <span style="font-size:12px;color:var(--gray,#475569)">(${esc(t.org)})</span>
              <div style="font-size:12.5px;color:var(--gray,#475569);margin-top:2px">${esc(t.text)}</div>
            </div>
          </div>
          <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
            <label style="display:inline-flex;align-items:center;gap:5px;padding:6px 10px;border-radius:9px;border:1px dashed var(--border,#94a3b8);background:var(--panel,#fff);cursor:pointer;font-size:12px;font-weight:700;color:var(--heading,#0f172a)">
              <span>${t.img ? '🔄 Change Photo' : '📷 Add Photo'}</span>
              <input type="file" data-rev-file="${idx}" accept="image/*" style="display:none">
            </label>
            ${t.img ? `<button type="button" data-clear-rev-img="${idx}" class="ap-auth-sec-btn" style="padding:7px 10px;font-size:12px">Clear Photo</button>` : ''}
            <button type="button" data-del-rev="${idx}" class="ap-auth-sec-btn danger" style="padding:7px 11px;font-size:12px">Delete</button>
          </div>
        </div>
      `).join('');
    }
    document.getElementById('newRevPhoto').addEventListener('change', async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      try {
        pendingRevImgUrl = await compressImageFile(f, 220);
        const pv = document.getElementById('newRevPhotoPreview');
        if (pv) pv.innerHTML = `<img src="${pendingRevImgUrl}" alt="Photo" style="width:100%;height:100%;object-fit:cover">`;
      } catch (err) {
        const msg = document.getElementById('apCmsMsg');
        if (msg) { msg.className = 'ap-auth-msg error'; msg.textContent = err.message; }
      }
    });
    document.getElementById('addRevBtn').addEventListener('click', () => {
      const name = document.getElementById('newRevName').value.trim();
      const org = document.getElementById('newRevOrg').value.trim();
      const text = document.getElementById('newRevText').value.trim();
      if (!name || !text) return;
      draftConfig.testimonials.unshift({ stars: 5, name, org: org || 'Valued Client', text, color: '#c83228', img: pendingRevImgUrl || '' });
      document.getElementById('newRevName').value = '';
      document.getElementById('newRevOrg').value = '';
      document.getElementById('newRevText').value = '';
      document.getElementById('newRevPhoto').value = '';
      const pv = document.getElementById('newRevPhotoPreview');
      if (pv) pv.innerHTML = 'Pic';
      pendingRevImgUrl = '';
      renderCmsReviews();
    });
    document.getElementById('cmsReviewsList').addEventListener('change', async (e) => {
      const idxAttr = e.target.getAttribute('data-rev-file');
      if (idxAttr === null) return;
      const f = e.target.files[0];
      if (!f) return;
      try {
        draftConfig.testimonials[Number(idxAttr)].img = await compressImageFile(f, 220);
        renderCmsReviews();
      } catch (err) {
        const msg = document.getElementById('apCmsMsg');
        if (msg) { msg.className = 'ap-auth-msg error'; msg.textContent = err.message; }
      }
    });
    document.getElementById('cmsReviewsList').addEventListener('click', (e) => {
      const clearBtn = e.target.closest('[data-clear-rev-img]');
      if (clearBtn) {
        const idx = Number(clearBtn.getAttribute('data-clear-rev-img'));
        if (draftConfig.testimonials[idx]) draftConfig.testimonials[idx].img = '';
        renderCmsReviews();
        return;
      }
      const btn = e.target.closest('[data-del-rev]');
      if (!btn) return;
      draftConfig.testimonials.splice(Number(btn.getAttribute('data-del-rev')), 1);
      renderCmsReviews();
    });

    document.getElementById('cmsSaveAllBtn').addEventListener('click', async () => {
      // Auto-include pending brand if admin picked logo/name without pressing "+ Add Brand"
      const pendNameEl = document.getElementById('newBrandName');
      if (pendNameEl && pendNameEl.value.trim()) {
        draftConfig.brands = Array.isArray(draftConfig.brands) ? draftConfig.brands : [];
        draftConfig.brands.push({ n: pendNameEl.value.trim(), c: document.getElementById('newBrandColor')?.value || '#0284c7', img: pendingBrandImgUrl || '' });
        pendNameEl.value = '';
        pendingBrandImgUrl = '';
        renderCmsBrands();
      }
      const next = {
        ...draftConfig,
        logoDataUrl: pendingLogoUrl !== null ? pendingLogoUrl : draftConfig.logoDataUrl,
        founderPhotoUrl: pendingFounderUrl !== null ? pendingFounderUrl : draftConfig.founderPhotoUrl,
        brandTitle: document.getElementById('cmsBrandTitle').value.trim() || DEFAULT_CONFIG.brandTitle,
        brandAccent: document.getElementById('cmsBrandAccent').value.trim() || DEFAULT_CONFIG.brandAccent,
        brandSub: document.getElementById('cmsBrandSub').value.trim(),
        heroTag: document.getElementById('cmsHeroTag').value.trim(),
        heroSub: document.getElementById('cmsHeroSub').value.trim(),
        heroDesc: document.getElementById('cmsHeroDesc').value.trim(),
        statProducts: document.getElementById('cmsStatProducts').value.trim(),
        statCustomers: document.getElementById('cmsStatCustomers').value.trim(),
        statClients: document.getElementById('cmsStatClients').value.trim(),
        statRepaired: document.getElementById('cmsStatRepaired').value.trim(),
        festiveMode: document.getElementById('cmsFestiveMode').value || 'winter',
        festiveBadgeText: document.getElementById('cmsFestiveBadge').value.trim() || DEFAULT_CONFIG.festiveBadgeText,
        aboutHeading: document.getElementById('cmsAboutHeading').value.trim(),
        aboutDesc1: document.getElementById('cmsAboutDesc1').value.trim(),
        aboutFocus: document.getElementById('cmsAboutFocus').value.trim(),
        aboutDesc2: document.getElementById('cmsAboutDesc2').value.trim(),
        founderName: document.getElementById('cmsFounderName').value.trim(),
        founderTitle: document.getElementById('cmsFounderTitle').value.trim(),
        founderBio1: document.getElementById('cmsFounderBio1').value.trim(),
        founderBio2: document.getElementById('cmsFounderBio2').value.trim(),
        rmaHeading: document.getElementById('cmsRmaHeading').value.trim(),
        rmaDesc: document.getElementById('cmsRmaDesc').value.trim(),
        visionText: document.getElementById('cmsVisionText').value.trim(),
        missionText: document.getElementById('cmsMissionText').value.trim(),
        office1Title: document.getElementById('cmsOff1Title').value.trim(),
        office1Address: document.getElementById('cmsOff1Addr').value.trim(),
        office2Title: document.getElementById('cmsOff2Title').value.trim(),
        office2Address: document.getElementById('cmsOff2Addr').value.trim(),
        phone1: document.getElementById('cmsPhone1').value.trim(),
        phone2: document.getElementById('cmsPhone2').value.trim(),
        phone3: document.getElementById('cmsPhone3').value.trim(),
        contactEmail: document.getElementById('cmsEmail').value.trim(),
        workingHours: document.getElementById('cmsHours').value.trim(),
        gstin: document.getElementById('cmsGstin').value.trim(),
        msme: document.getElementById('cmsMsme').value.trim(),
        seoTitle: document.getElementById('cmsSeoTitle').value.trim() || DEFAULT_CONFIG.seoTitle,
        seoDescription: document.getElementById('cmsSeoDesc').value.trim() || DEFAULT_CONFIG.seoDescription,
        seoKeywords: document.getElementById('cmsSeoKeywords').value.trim() || DEFAULT_CONFIG.seoKeywords
      };
      saveConfig(next, true);
      const syncRes = await syncToBackend('/api/site/config', next);
      const msg = document.getElementById('apCmsMsg');
      if (!syncRes.ok) {
        msg.className = 'ap-auth-msg error';
        msg.textContent = `❌ Failed to save to server: ${syncRes.error}`;
        return;
      }
      pendingLogoUrl = null;
      pendingFounderUrl = null;
      draftConfig = next;
      applyBrandingToDOM();
      await pullFromBackend(true);
      if (window.APAuth && window.APAuth.isSuperAdmin() && integrationsDirty) {
        await saveIntegrationsSettings(false);
        integrationsDirty = false;
      }
      msg.className = 'ap-auth-msg success';
      msg.textContent = '✅ All changes & brand logos saved & live!';
    });

    function readIntegrationsForm() {
      return {
        smtp: {
          enabled: document.getElementById('intSmtpEnabled').checked,
          host: document.getElementById('intSmtpHost').value.trim() || 'smtp.gmail.com',
          port: Number(document.getElementById('intSmtpPort').value) || 465,
          secure: document.getElementById('intSmtpSecure').checked,
          user: document.getElementById('intSmtpUser').value.trim(),
          pass: document.getElementById('intSmtpPass').value,
          fromEmail: document.getElementById('intSmtpFrom').value.trim(),
          adminEmail: document.getElementById('intSmtpAdmin').value.trim()
        },
        whatsapp: {
          enabled: document.getElementById('intWpEnabled').checked,
          provider: document.getElementById('intWpProvider').value,
          adminPhone: document.getElementById('intWpAdminPhone').value.trim() || '9891375767',
          phoneNumberId: document.getElementById('intWpPhoneId').value.trim(),
          accessToken: document.getElementById('intWpToken').value.trim(),
          webhookUrl: document.getElementById('intWpWebhookUrl').value.trim(),
          webhookToken: document.getElementById('intWpWebhookToken').value.trim()
        },
        telegram: {
          enabled: document.getElementById('intTgEnabled').checked,
          botToken: document.getElementById('intTgToken').value.trim(),
          chatId: document.getElementById('intTgChatId').value.trim()
        }
      };
    }

    function applyIntegrationsForm(cfg) {
      const s = cfg.smtp || {};
      const w = cfg.whatsapp || {};
      const t = cfg.telegram || {};
      document.getElementById('intSmtpEnabled').checked = Boolean(s.enabled);
      document.getElementById('intSmtpHost').value = s.host || 'smtp.gmail.com';
      document.getElementById('intSmtpPort').value = s.port || 465;
      document.getElementById('intSmtpSecure').checked = s.secure !== undefined ? Boolean(s.secure) : true;
      document.getElementById('intSmtpUser').value = s.user || '';
      document.getElementById('intSmtpPass').value = s.pass || '';
      document.getElementById('intSmtpFrom').value = s.fromEmail || '';
      document.getElementById('intSmtpAdmin').value = s.adminEmail || '';
      document.getElementById('intWpEnabled').checked = Boolean(w.enabled);
      document.getElementById('intWpProvider').value = w.provider || 'meta';
      document.getElementById('intWpAdminPhone').value = w.adminPhone || '9891375767';
      document.getElementById('intWpPhoneId').value = w.phoneNumberId || '';
      document.getElementById('intWpToken').value = w.accessToken || '';
      document.getElementById('intWpWebhookUrl').value = w.webhookUrl || '';
      document.getElementById('intWpWebhookToken').value = w.webhookToken || '';
      document.getElementById('intTgEnabled').checked = Boolean(t.enabled);
      document.getElementById('intTgToken').value = t.botToken || '';
      document.getElementById('intTgChatId').value = t.chatId || '';
    }

    let integrationsDirty = false;
    let domainDirty = false;
    document.querySelector('#apCmsModal [data-cms-pane="integrations"]')?.addEventListener('input', () => { integrationsDirty = true; });
    document.querySelector('#apCmsModal [data-cms-pane="integrations"]')?.addEventListener('change', () => { integrationsDirty = true; });
    document.querySelector('#apCmsModal [data-cms-pane="domain"]')?.addEventListener('input', () => { domainDirty = true; });
    document.querySelector('#apCmsModal [data-cms-pane="domain"]')?.addEventListener('change', () => { domainDirty = true; });

    async function loadIntegrationsSettings() {
      let cached = {};
      try { cached = JSON.parse(localStorage.getItem('ap_integrations_v1') || '{}') || {}; } catch {}
      applyIntegrationsForm(cached);
      if (window.APAuth && window.APAuth.hasLiveBackend()) {
        const data = await loadIntegrations();
        if (!integrationsDirty) applyIntegrationsForm(data);
      }
    }

    async function saveIntegrationsSettings(showMsg = true) {
      const payload = readIntegrationsForm();
      const msgEl = document.getElementById('apIntMsg');
      if (showMsg && msgEl) {
        msgEl.className = 'ap-auth-msg';
        msgEl.textContent = '';
      }
      const res = await saveIntegrations(payload);
      if (showMsg && msgEl) {
        msgEl.className = res.ok ? 'ap-auth-msg success' : 'ap-auth-msg error';
        msgEl.textContent = res.ok ? '✅ ' + res.message : '❌ ' + res.error;
      }
    }

    async function runIntegrationTest(channel) {
      const msgEl = document.getElementById('apIntMsg');
      msgEl.className = 'ap-auth-msg';
      const res = await testIntegration(channel, readIntegrationsForm());
      msgEl.className = res.ok ? 'ap-auth-msg success' : 'ap-auth-msg error';
      msgEl.textContent = res.ok ? '✅ ' + res.message : '❌ ' + res.error;
    }

    document.getElementById('saveIntegrationsBtn').addEventListener('click', () => saveIntegrationsSettings(true));
    document.getElementById('testSmtpBtn').addEventListener('click', () => runIntegrationTest('smtp'));
    document.getElementById('testWpBtn').addEventListener('click', () => runIntegrationTest('whatsapp'));
    document.getElementById('testTgBtn').addEventListener('click', () => runIntegrationTest('telegram'));

    function readDomainDnsForm() {
      const dom = document.getElementById('dnsPrimaryDomain').value.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
      return {
        primaryDomain: dom,
        serverIp: document.getElementById('dnsServerIp').value.trim() || 'YOUR_AWS_IP',
        apiSubdomain: document.getElementById('dnsApiSub').value.trim().toLowerCase() || (dom ? `api.${dom}` : ''),
        sslMode: document.getElementById('dnsSslMode').value,
        spfTxt: document.getElementById('dnsSpfTxt').value.trim() || 'v=spf1 include:_spf.google.com ~all',
        wwwEnabled: document.getElementById('dnsWwwEnabled').checked,
        forceHttps: document.getElementById('dnsForceHttps').checked
      };
    }

    function renderDnsPreview() {
      const d = readDomainDnsForm();
      const recs = buildDnsRecordsList(d);
      const wrap = document.getElementById('dnsRecordsTableWrap');
      if (wrap) {
        wrap.innerHTML = `<table style="width:100%;border-collapse:collapse;font-size:12.5px">
          <thead><tr>
            <th>Type</th><th>Host</th><th>Value</th><th>Purpose</th>
          </tr></thead>
          <tbody>${recs.map((r) => `
            <tr>
              <td style="font-weight:800;color:#0284c7">${esc(r.type)}</td>
              <td style="font-weight:700">${esc(r.host)}</td>
              <td style="font-family:monospace">${esc(r.value)}</td>
              <td>${esc(r.purpose)}</td>
            </tr>`).join('')}</tbody>
        </table>`;
      }
      const cmdEl = document.getElementById('dnsTlsCmd');
      if (cmdEl) {
        const domArg = d.primaryDomain || 'apenterprises.in';
        cmdEl.textContent = `sudo certbot --nginx -d ${domArg} -d www.${domArg}`;
      }
    }

    function applyDomainDnsForm(d) {
      const cfg = d || {};
      document.getElementById('dnsPrimaryDomain').value = cfg.primaryDomain || '';
      document.getElementById('dnsServerIp').value = cfg.serverIp || 'YOUR_AWS_IP';
      document.getElementById('dnsApiSub').value = cfg.apiSubdomain || '';
      document.getElementById('dnsSslMode').value = cfg.sslMode || 'letsencrypt';
      document.getElementById('dnsSpfTxt').value = cfg.spfTxt || 'v=spf1 include:_spf.google.com ~all';
      document.getElementById('dnsWwwEnabled').checked = cfg.wwwEnabled !== false;
      document.getElementById('dnsForceHttps').checked = cfg.forceHttps !== false;
      renderDnsPreview();
    }

    async function loadDomainDnsSettings() {
      let cached = { primaryDomain: '', serverIp: 'YOUR_AWS_IP', apiSubdomain: '', sslMode: 'letsencrypt', forceHttps: true, wwwEnabled: true, spfTxt: 'v=spf1 include:_spf.google.com ~all' };
      try {
        const parsed = JSON.parse(localStorage.getItem('ap_domain_dns_v1') || '{}');
        if (parsed && typeof parsed === 'object') cached = { ...cached, ...parsed };
      } catch {}
      applyDomainDnsForm(cached);
      if (window.APAuth && window.APAuth.hasLiveBackend()) {
        const data = await loadDomainDns();
        if (!domainDirty) applyDomainDnsForm(data);
      }
    }

    ['dnsPrimaryDomain','dnsServerIp','dnsApiSub','dnsSpfTxt','dnsWwwEnabled'].forEach((id) => {
      document.getElementById(id)?.addEventListener('input', renderDnsPreview);
      document.getElementById(id)?.addEventListener('change', renderDnsPreview);
    });

    document.getElementById('saveDomainDnsBtn').addEventListener('click', async () => {
      const msg = document.getElementById('apDomainMsg');
      msg.className = 'ap-auth-msg';
      const d = readDomainDnsForm();
      const res = await saveDomainDns(d);
      renderDnsPreview();
      msg.className = res.ok ? 'ap-auth-msg success' : 'ap-auth-msg error';
      msg.textContent = (res.ok ? '✅ ' : '❌ ') + (res.ok ? res.message : res.error);
    });

    document.getElementById('checkDomainDnsBtn').addEventListener('click', async () => {
      const msg = document.getElementById('apDomainMsg');
      msg.className = 'ap-auth-msg';
      const d = readDomainDnsForm();
      const res = await checkDomainDns(d.primaryDomain, d.serverIp);
      if (!res.ok) {
        msg.className = 'ap-auth-msg error';
        msg.textContent = '❌ ' + res.error;
        return;
      }
      msg.className = res.matchesServerIp ? 'ap-auth-msg success' : 'ap-auth-msg error';
      msg.innerHTML = res.matchesServerIp
        ? `✅ <strong>${esc(res.domain)}</strong> resolves to <strong>${esc(res.resolvedIps.join(', '))}</strong> (matches server IP ${esc(res.serverIp)}!)`
        : `⚠️ Resolved IPs for <strong>${esc(res.domain)}</strong>: [${esc(res.resolvedIps.join(', ') || 'none yet')}]. Point A record to <strong>${esc(res.serverIp)}</strong>.`;
    });

    document.getElementById('purgeCacheBtn').addEventListener('click', async () => {
      const msg = document.getElementById('apDomainMsg');
      msg.className = 'ap-auth-msg';
      const res = await refreshCache(false);
      msg.className = res.ok ? 'ap-auth-msg success' : 'ap-auth-msg error';
      msg.textContent = (res.ok ? '✅ ' : '❌ ') + (res.message || res.error);
    });

    document.getElementById('cmsRestoreAllBtn').addEventListener('click', () => {
      if (!confirm('Restore all site content & branding to defaults?')) return;
      draftConfig = resetConfig();
      pendingLogoUrl = null;
      pendingFounderUrl = null;
      populateCmsForm();
      const msg = document.getElementById('apCmsMsg');
      msg.className = 'ap-auth-msg success';
      msg.textContent = '↺ Restored all defaults.';
    });

    document.getElementById('clLogoFile').addEventListener('change', async (e) => {
      const msg = document.getElementById('apClientMsg');
      msg.className = 'ap-auth-msg';
      const file = e.target.files[0];
      if (!file) return;
      try {
        pendingClientImgUrl = await compressImageFile(file, 260);
      } catch (err) {
        msg.className = 'ap-auth-msg error';
        msg.textContent = err.message;
      }
    });

    function resetClientForm() {
      document.getElementById('apClientForm').reset();
      document.getElementById('clEditIdx').value = '-1';
      document.getElementById('clColor').value = '#007DB8';
      document.getElementById('clSaveBtn').textContent = '+ Add Client';
      document.getElementById('clCancelEditBtn').style.display = 'none';
      pendingClientImgUrl = null;
    }
    document.getElementById('clCancelEditBtn').addEventListener('click', resetClientForm);

    document.getElementById('apClientForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const list = getClients();
      const idx = parseInt(document.getElementById('clEditIdx').value, 10);
      const existing = idx >= 0 && list[idx] ? list[idx] : {};
      const entry = {
        name: document.getElementById('clName').value.trim(),
        short: document.getElementById('clShort').value.trim().toUpperCase(),
        sector: document.getElementById('clSector').value.trim(),
        tag: document.getElementById('clTag').value.trim(),
        meta: document.getElementById('clMeta').value.trim() || document.getElementById('clSector').value.trim(),
        color: document.getElementById('clColor').value || '#007DB8',
        note: document.getElementById('clNote').value.trim() || 'Trusted IT infrastructure & service partner.',
        img: pendingClientImgUrl !== null ? pendingClientImgUrl : (existing.img || '')
      };
      if (idx >= 0 && list[idx]) list[idx] = entry;
      else list.push(entry);
      saveClients(list);
      resetClientForm();
      renderAdminClientsList();
      const msg = document.getElementById('apClientMsg');
      msg.className = 'ap-auth-msg success';
      msg.textContent = idx >= 0 ? '✅ Client updated!' : '✅ Client added!';
    });

    document.getElementById('apAdminClientsList').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-cl-act]');
      if (!btn) return;
      const idx = parseInt(btn.getAttribute('data-cl-idx'), 10);
      const list = getClients();
      if (!list[idx]) return;
      if (btn.getAttribute('data-cl-act') === 'edit') {
        const c = list[idx];
        document.getElementById('clEditIdx').value = String(idx);
        document.getElementById('clName').value = c.name;
        document.getElementById('clShort').value = c.short;
        document.getElementById('clSector').value = c.sector;
        document.getElementById('clTag').value = c.tag || c.sector;
        document.getElementById('clMeta').value = c.meta || '';
        document.getElementById('clColor').value = /^#[0-9a-f]{6}$/i.test(c.color) ? c.color : '#007DB8';
        document.getElementById('clNote').value = c.note || '';
        document.getElementById('clSaveBtn').textContent = '💾 Update Client';
        document.getElementById('clCancelEditBtn').style.display = 'inline-block';
        pendingClientImgUrl = null;
      } else if (btn.getAttribute('data-cl-act') === 'del') {
        if (!confirm(`Remove ${list[idx].name}?`)) return;
        list.splice(idx, 1);
        saveClients(list);
        renderAdminClientsList();
      }
    });

    function populateCmsForm() {
      draftConfig = getConfig();
      pendingLogoUrl = null;
      pendingFounderUrl = null;
      document.getElementById('cmsLogoPreview').innerHTML = draftConfig.logoDataUrl
        ? `<img src="${draftConfig.logoDataUrl}" alt="Logo" style="width:100%;height:100%;object-fit:contain">`
        : defaultLogoSvg(44);
      document.getElementById('cmsFounderPreview').innerHTML = draftConfig.founderPhotoUrl
        ? `<img src="${draftConfig.founderPhotoUrl}" alt="Founder" style="width:100%;height:100%;object-fit:cover">`
        : defaultFounderSvg();
      document.getElementById('cmsBrandTitle').value = draftConfig.brandTitle;
      document.getElementById('cmsBrandAccent').value = draftConfig.brandAccent;
      document.getElementById('cmsBrandSub').value = draftConfig.brandSub;
      document.getElementById('cmsHeroTag').value = draftConfig.heroTag;
      document.getElementById('cmsHeroSub').value = draftConfig.heroSub;
      document.getElementById('cmsHeroDesc').value = draftConfig.heroDesc;
      document.getElementById('cmsStatProducts').value = draftConfig.statProducts;
      document.getElementById('cmsStatCustomers').value = draftConfig.statCustomers;
      document.getElementById('cmsStatClients').value = draftConfig.statClients;
      document.getElementById('cmsStatRepaired').value = draftConfig.statRepaired;
      document.getElementById('cmsFestiveMode').value = draftConfig.festiveMode || 'winter';
      document.getElementById('cmsFestiveBadge').value = draftConfig.festiveBadgeText || DEFAULT_CONFIG.festiveBadgeText;
      document.getElementById('cmsAboutHeading').value = draftConfig.aboutHeading;
      document.getElementById('cmsAboutDesc1').value = draftConfig.aboutDesc1;
      document.getElementById('cmsAboutFocus').value = draftConfig.aboutFocus;
      document.getElementById('cmsAboutDesc2').value = draftConfig.aboutDesc2;
      document.getElementById('cmsFounderName').value = draftConfig.founderName;
      document.getElementById('cmsFounderTitle').value = draftConfig.founderTitle;
      document.getElementById('cmsFounderBio1').value = draftConfig.founderBio1;
      document.getElementById('cmsFounderBio2').value = draftConfig.founderBio2;
      document.getElementById('cmsRmaHeading').value = draftConfig.rmaHeading;
      document.getElementById('cmsRmaDesc').value = draftConfig.rmaDesc;
      document.getElementById('cmsVisionText').value = draftConfig.visionText;
      document.getElementById('cmsMissionText').value = draftConfig.missionText;
      document.getElementById('cmsOff1Title').value = draftConfig.office1Title;
      document.getElementById('cmsOff1Addr').value = draftConfig.office1Address;
      document.getElementById('cmsOff2Title').value = draftConfig.office2Title;
      document.getElementById('cmsOff2Addr').value = draftConfig.office2Address;
      document.getElementById('cmsPhone1').value = draftConfig.phone1;
      document.getElementById('cmsPhone2').value = draftConfig.phone2;
      document.getElementById('cmsPhone3').value = draftConfig.phone3;
      document.getElementById('cmsEmail').value = draftConfig.contactEmail;
      document.getElementById('cmsHours').value = draftConfig.workingHours;
      document.getElementById('cmsGstin').value = draftConfig.gstin;
      document.getElementById('cmsMsme').value = draftConfig.msme;
      document.getElementById('cmsSeoTitle').value = draftConfig.seoTitle || DEFAULT_CONFIG.seoTitle;
      document.getElementById('cmsSeoDesc').value = draftConfig.seoDescription || DEFAULT_CONFIG.seoDescription;
      document.getElementById('cmsSeoKeywords').value = draftConfig.seoKeywords || DEFAULT_CONFIG.seoKeywords;
      renderCmsServices();
      renderCmsBrands();
      renderCmsReviews();
      const intTabBtn = document.getElementById('cmsIntegrationsTabBtn');
      const domTabBtn = document.getElementById('cmsDomainTabBtn');
      const isSuper = Boolean(window.APAuth && window.APAuth.isSuperAdmin());
      if (intTabBtn) intTabBtn.style.display = isSuper ? 'inline-block' : 'none';
      if (domTabBtn) domTabBtn.style.display = isSuper ? 'inline-block' : 'none';
      if (isSuper) {
        integrationsDirty = false;
        domainDirty = false;
        loadIntegrationsSettings();
        loadDomainDnsSettings();
      }
    }

    function renderAdminClientsList() {
      const list = getClients();
      document.getElementById('apAdminClientsList').innerHTML = list.map((c, idx) => `
        <div class="ap-cms-item-card">
          <div style="display:flex;align-items:center;gap:12px">
            <div style="width:42px;height:42px;border-radius:10px;background:${esc(c.color)};color:#fff;font-weight:800;display:grid;place-items:center;overflow:hidden;flex-shrink:0">
              ${c.img ? `<img src="${c.img}" alt="${esc(c.name)}" style="width:100%;height:100%;object-fit:contain;background:#fff">` : esc(c.short)}
            </div>
            <div>
              <div style="font-weight:800;font-size:14px">${esc(c.name)} <span style="font-size:11px;color:var(--gray);font-weight:600">(${esc(c.sector)})</span></div>
              <div style="font-size:12px;color:var(--gray)">${esc(c.note || '')}</div>
            </div>
          </div>
          <div style="display:flex;gap:6px">
            <button type="button" data-cl-act="edit" data-cl-idx="${idx}" style="padding:6px 10px;border-radius:8px;border:none;background:#0284c7;color:#fff;font-size:11.5px;font-weight:700;cursor:pointer">Edit</button>
            <button type="button" data-cl-act="del" data-cl-idx="${idx}" style="padding:6px 10px;border-radius:8px;border:1px solid rgba(239,68,68,.35);background:rgba(239,68,68,.1);color:#ef4444;font-size:11.5px;font-weight:700;cursor:pointer">Delete</button>
          </div>
        </div>
      `).join('');
    }

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        cmsModal.classList.remove('open');
        clientModal.classList.remove('open');
      }
    });

    cmsModal._populate = populateCmsForm;
    cmsModal._switchTab = switchCmsTab;
    clientModal._render = renderAdminClientsList;
  }

  function openAdminCmsModal(tab = 'brand') {
    if (!window.APAuth || !window.APAuth.isAdmin()) return;
    ensureAdminEditorModals();
    const m = document.getElementById('apCmsModal');
    if (m._populate) m._populate();
    if (m._switchTab) m._switchTab(tab);
    document.getElementById('apCmsMsg').className = 'ap-auth-msg';
    m.classList.add('open');
  }

  function openClientEditorModal() {
    if (!window.APAuth || !window.APAuth.isAdmin()) return;
    ensureAdminEditorModals();
    const m = document.getElementById('apClientsModal');
    if (m._render) m._render();
    document.getElementById('apClientMsg').className = 'ap-auth-msg';
    m.classList.add('open');
  }

  async function authHeaders(extra = {}) {
    const sess = window.APAuth ? window.APAuth.getSession() : null;
    const h = {
      ...(window.APAuth && window.APAuth.getCsrfHeaders ? window.APAuth.getCsrfHeaders() : {}),
      ...extra
    };
    if (sess && sess.token) h.Authorization = `Bearer ${sess.token}`;
    return h;
  }

  async function loadIntegrations() {
    let localCfg = {};
    try { localCfg = JSON.parse(localStorage.getItem('ap_integrations_v1') || '{}') || {}; } catch {}
    const sess = window.APAuth ? window.APAuth.getSession() : null;
    if (window.APAuth && window.APAuth.hasLiveBackend() && sess && sess.role === 'superadmin') {
      try {
        const res = await fetch(`${window.APAuth.getBackendUrl()}/api/site/integrations`, {
          credentials: 'include',
          headers: await authHeaders()
        });
        if (res.ok) {
          const data = await res.json();
          if (data.integrations) {
            try { localStorage.setItem('ap_integrations_v1', JSON.stringify(data.integrations)); } catch {}
            return data.integrations;
          }
        }
      } catch {}
    }
    return localCfg;
  }

  async function saveIntegrations(payload) {
    try { localStorage.setItem('ap_integrations_v1', JSON.stringify(payload || {})); } catch {}
    const sess = window.APAuth ? window.APAuth.getSession() : null;
    if (window.APAuth && window.APAuth.hasLiveBackend() && sess && sess.role === 'superadmin') {
      try {
        const res = await fetch(`${window.APAuth.getBackendUrl()}/api/site/integrations`, {
          method: 'PUT',
          credentials: 'include',
          headers: await authHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify(payload || {})
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) return { ok: false, error: data.error || 'Failed to save integrations' };
        return { ok: true, message: 'Notification settings saved securely to server!' };
      } catch (err) {
        return { ok: false, error: err.message || 'Network error saving integrations' };
      }
    }
    return { ok: true, message: 'Saved locally! Connect live server to activate automated alerts.' };
  }

  async function testIntegration(channel, payload) {
    const sess = window.APAuth ? window.APAuth.getSession() : null;
    if (!window.APAuth || !window.APAuth.hasLiveBackend() || !sess) {
      return { ok: false, error: 'Deploy/connect live backend URL first to test live delivery.' };
    }
    try {
      const res = await fetch(`${window.APAuth.getBackendUrl()}/api/site/integrations/test`, {
        method: 'POST',
        credentials: 'include',
        headers: await authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ channel, integrations: payload })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return { ok: false, error: data.error || 'Test failed' };
      return { ok: true, message: data.message };
    } catch (err) {
      return { ok: false, error: err.message || 'Test request failed' };
    }
  }

  function buildDnsRecordsList(d) {
    const dom = String(d.primaryDomain || '').trim() || 'apenterprises.in';
    const ip = String(d.serverIp || 'YOUR_AWS_IP').trim();
    const apiSub = String(d.apiSubdomain || `api.${dom}`).trim();
    const recs = [{ type: 'A', host: '@', value: ip, purpose: `Root domain (${dom})` }];
    if (d.wwwEnabled !== false) recs.push({ type: 'CNAME', host: 'www', value: dom, purpose: `www.${dom}` });
    if (apiSub && apiSub.endsWith(`.${dom}`)) {
      recs.push({ type: 'A', host: apiSub.replace(`.${dom}`, ''), value: ip, purpose: `API (${apiSub})` });
    }
    recs.push({ type: 'TXT', host: '@', value: d.spfTxt || 'v=spf1 include:_spf.google.com ~all', purpose: 'SMTP SPF' });
    return recs;
  }

  async function loadDomainDns() {
    let localCfg = { primaryDomain: '', serverIp: 'YOUR_AWS_IP', apiSubdomain: '', sslMode: 'letsencrypt', forceHttps: true, wwwEnabled: true, spfTxt: 'v=spf1 include:_spf.google.com ~all' };
    try {
      const parsed = JSON.parse(localStorage.getItem('ap_domain_dns_v1') || '{}');
      if (parsed && typeof parsed === 'object') localCfg = { ...localCfg, ...parsed };
    } catch {}
    const sess = window.APAuth ? window.APAuth.getSession() : null;
    if (window.APAuth && window.APAuth.hasLiveBackend() && sess && sess.role === 'superadmin') {
      try {
        const res = await fetch(`${window.APAuth.getBackendUrl()}/api/site/domain`, {
          credentials: 'include',
          headers: await authHeaders()
        });
        if (res.ok) {
          const data = await res.json();
          if (data.domainDns) {
            try { localStorage.setItem('ap_domain_dns_v1', JSON.stringify(data.domainDns)); } catch {}
            return data.domainDns;
          }
        }
      } catch {}
    }
    return localCfg;
  }

  async function saveDomainDns(payload) {
    try { localStorage.setItem('ap_domain_dns_v1', JSON.stringify(payload || {})); } catch {}
    const sess = window.APAuth ? window.APAuth.getSession() : null;
    if (window.APAuth && window.APAuth.hasLiveBackend() && sess && sess.role === 'superadmin') {
      try {
        const res = await fetch(`${window.APAuth.getBackendUrl()}/api/site/domain`, {
          method: 'PUT',
          credentials: 'include',
          headers: await authHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify(payload || {})
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) return { ok: false, error: data.error || 'Failed to save Domain & DNS' };
        return { ok: true, message: 'Domain, DNS & allowed origins updated securely!' };
      } catch (err) {
        return { ok: false, error: err.message || 'Network error saving Domain & DNS' };
      }
    }
    return { ok: true, message: 'Domain & DNS saved locally! Connect live backend to sync CORS & DNS checks.' };
  }

  async function checkDomainDns(domain, serverIp) {
    const sess = window.APAuth ? window.APAuth.getSession() : null;
    if (!window.APAuth || !window.APAuth.hasLiveBackend() || !sess) {
      return { ok: false, error: 'Deploy/connect live backend URL first to run live DNS resolution checks.' };
    }
    try {
      const res = await fetch(`${window.APAuth.getBackendUrl()}/api/site/domain/check`, {
        method: 'POST',
        credentials: 'include',
        headers: await authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ domain, serverIp })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return { ok: false, error: data.error || 'DNS verification failed' };
      return data;
    } catch (err) {
      return { ok: false, error: err.message || 'DNS check request failed' };
    }
  }

  async function refreshCache(reloadPage = true) {
    try {
      if ('caches' in window) {
        const names = await caches.keys();
        await Promise.all(names.map((n) => caches.delete(n)));
      }
    } catch {}
    const sess = window.APAuth ? window.APAuth.getSession() : null;
    if (window.APAuth && window.APAuth.hasLiveBackend() && sess && sess.isAdmin) {
      try {
        await fetch(`${window.APAuth.getBackendUrl()}/api/site/cache/purge`, {
          method: 'POST',
          credentials: 'include',
          headers: await authHeaders({ 'X-Purge-Cache': '1' })
        });
      } catch {}
    }
    await pullFromBackend(true);
    if (reloadPage) {
      const url = new URL(window.location.href);
      url.searchParams.set('v', String(Date.now()));
      window.location.replace(url.toString());
    }
    return { ok: true, message: 'Cache purged and latest configuration reloaded.' };
  }

  window.APSite = {
    getConfig,
    saveConfig,
    resetConfig,
    getClients,
    saveClients,
    applyBrandingToDOM,
    openAdminCmsModal,
    openCMS: openAdminCmsModal,
    openClientEditorModal,
    loadIntegrations,
    saveIntegrations,
    testIntegration,
    loadDomainDns,
    saveDomainDns,
    checkDomainDns,
    refreshCache,
    onChange(fn) {
      listeners.add(fn);
    }
  };

  window.addEventListener('storage', (e) => {
    if (e.key === CONFIG_KEY || e.key === CLIENTS_KEY) {
      applyBrandingToDOM();
      notifySiteChange();
    }
  });

  async function renderHomepageCmsSections() {
    const home = document.getElementById('home');
    const footer = document.getElementById('siteFooter');
    if (!home) return;
    try {
      const base = window.APAuth && window.APAuth.getBackendUrl ? window.APAuth.getBackendUrl() : '';
      const r = await fetch(`${base}/api/public/homepage-sections?t=${Date.now()}`, { cache: 'no-store' });
      if (!r.ok) return;
      const d = await r.json();
      const pages = d.pages || [];
      document.querySelectorAll('.ap-cms-placed-block').forEach((el) => el.remove());
      for (const pg of pages) {
        const secs = Array.isArray(pg.sections) ? pg.sections : [];
        if (!secs.length) continue;
        const wrap = document.createElement('div');
        wrap.className = 'ap-cms-placed-block';
        wrap.style.cssText = 'max-width:1200px;margin:18px auto;padding:0 18px;display:grid;gap:14px;';
        wrap.innerHTML = secs.map((s) => `
          <div style="border-radius:18px;background:${esc(s.bg || '#0f172a')};padding:${Number(s.pad) || 28}px;color:#fff;overflow-wrap:anywhere;box-shadow:0 14px 36px rgba(0,0,0,.22)">
            <h2 style="margin:0 0 8px;font-family:'Rajdhani',sans-serif;font-size:${s.type === 'hero' ? '34' : '26'}px">${esc(s.heading || '')}</h2>
            <p style="margin:0;white-space:pre-line;line-height:1.6;opacity:.94">${esc(s.body || '')}</p>
            ${s.btnLabel ? `<a href="${esc(/^(https?:\/\/|\/|\.\/|#|tel:|mailto:)/i.test(String(s.btnUrl || '').trim()) ? String(s.btnUrl).trim() : '#')}" style="display:inline-block;margin-top:14px;padding:9px 20px;border-radius:999px;background:#fff;color:#0f172a;font-weight:800;font-size:13px;text-decoration:none">${esc(s.btnLabel)}</a>` : ''}
          </div>`).join('');
        if (pg.placement === 'top') home.parentNode.insertBefore(wrap, home);
        else if (pg.placement === 'after-hero') home.parentNode.insertBefore(wrap, home.nextSibling);
        else if (pg.placement === 'before-footer' && footer) footer.parentNode.insertBefore(wrap, footer);
      }
    } catch {}
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      applyBrandingToDOM();
      pullFromBackend();
      renderHomepageCmsSections();
      if (window.APAuth) window.APAuth.onAuthChange(applyBrandingToDOM);
    });
  } else {
    applyBrandingToDOM();
    pullFromBackend();
    renderHomepageCmsSections();
    if (window.APAuth) window.APAuth.onAuthChange(applyBrandingToDOM);
  }
})();

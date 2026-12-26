const SITE_URL = process.env.PUBLIC_SITE_URL || 'https://apenterprises.store';
const PHONE = '+91 98913 75767';
const ADDRESS = '208 Raja House, Nehru Place, New Delhi 110019';
const LOGO_URL = `${SITE_URL}/assets/ap-logo.png`;

function escHtml(v) {
  return String(v || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const PALETTES = {
  blue:    { accent: '#0284c7', accent2: '#0f172a', gradCss: 'linear-gradient(135deg,#0f172a 0%,#0369a1 100%)' },
  red:     { accent: '#dc2626', accent2: '#7f1d1d', gradCss: 'linear-gradient(135deg,#7f1d1d 0%,#dc2626 100%)' },
  gold:    { accent: '#d97706', accent2: '#78350f', gradCss: 'linear-gradient(135deg,#451a03 0%,#b45309 55%,#f59e0b 100%)' },
  pink:    { accent: '#db2777', accent2: '#0f766e', gradCss: 'linear-gradient(135deg,#831843 0%,#db2777 55%,#0d9488 100%)' },
  indigo:  { accent: '#4f46e5', accent2: '#0f172a', gradCss: 'linear-gradient(135deg,#0f172a 0%,#312e81 55%,#4f46e5 100%)' },
  india:   { accent: '#ea580c', accent2: '#15803d', gradCss: 'linear-gradient(135deg,#ea580c 0%,#1e293b 50%,#15803d 100%)' },
  cyan:    { accent: '#0891b2', accent2: '#0f172a', gradCss: 'linear-gradient(135deg,#083344 0%,#0891b2 100%)' },
  cobalt:  { accent: '#2563eb', accent2: '#020617', gradCss: 'linear-gradient(135deg,#020617 0%,#1d4ed8 100%)' },
  emerald: { accent: '#059669', accent2: '#064e3b', gradCss: 'linear-gradient(135deg,#064e3b 0%,#059669 100%)' },
  violet:  { accent: '#7c3aed', accent2: '#0f172a', gradCss: 'linear-gradient(135deg,#1e1b4b 0%,#7c3aed 100%)' },
  teal:    { accent: '#0d9488', accent2: '#042f2e', gradCss: 'linear-gradient(135deg,#042f2e 0%,#0d9488 100%)' },
  slate:   { accent: '#334155', accent2: '#020617', gradCss: 'linear-gradient(135deg,#020617 0%,#334155 100%)' },
  rose:    { accent: '#e11d48', accent2: '#4c0519', gradCss: 'linear-gradient(135deg,#4c0519 0%,#e11d48 100%)' },
  amber:   { accent: '#f59e0b', accent2: '#1c1917', gradCss: 'linear-gradient(135deg,#1c1917 0%,#b45309 100%)' }
};

// ── Rich Zero-External-Dependency Festival & Theme SVG Backgrounds ──
const svgUri = (svg) => `url("data:image/svg+xml,${encodeURIComponent(svg.trim())}")`;

const BG_ART = {
  diwali: svgUri(`<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><defs><radialGradient id="g" cx="50%" cy="50%"><stop offset="0%" stop-color="#fde047" stop-opacity=".35"/><stop offset="100%" stop-color="#fde047" stop-opacity="0"/></radialGradient></defs><circle cx="190" cy="40" r="46" fill="url(#g)"/><circle cx="50" cy="90" r="34" fill="url(#g)"/><path d="M180 68 Q190 50 200 68 Q190 78 180 68Z" fill="#fde047" opacity=".45"/><ellipse cx="190" cy="76" rx="18" ry="6" fill="#f59e0b" opacity=".55"/><path d="M160 22l3 7 7 3-7 3-3 7-3-7-7-3 7-3zM218 82l2 5 5 2-5 2-2 5-2-5-5-2 5-2zM35 28l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#fef08a" opacity=".55"/><circle cx="120" cy="24" r="2" fill="#fde68a" opacity=".7"/><circle cx="95" cy="96" r="2.5" fill="#fed7aa" opacity=".6"/><circle cx="210" cy="18" r="2" fill="#fde68a" opacity=".65"/></svg>`),
  holi: svgUri(`<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><circle cx="205" cy="30" r="32" fill="#facc15" opacity=".28"/><circle cx="170" cy="92" r="28" fill="#2dd4bf" opacity=".28"/><circle cx="38" cy="28" r="24" fill="#fb7185" opacity=".28"/><circle cx="120" cy="18" r="14" fill="#a855f7" opacity=".3"/><circle cx="222" cy="84" r="10" fill="#ec4899" opacity=".38"/><circle cx="80" cy="98" r="8" fill="#fde047" opacity=".35"/><circle cx="148" cy="48" r="5" fill="#38bdf8" opacity=".4"/><circle cx="52" cy="64" r="4" fill="#4ade80" opacity=".4"/></svg>`),
  eid: svgUri(`<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><path d="M192 22a24 24 0 1 0 20 38 19 19 0 1 1-20-38z" fill="#fef08a" opacity=".5"/><path d="M160 28l2 5 5 2-5 2-2 5-2-5-5-2 5-2zM222 24l1.5 3.5 3.5 1.5-3.5 1.5-1.5 3.5-1.5-3.5-3.5-1.5 3.5-1.5zM135 66l1.5 3.5 3.5 1.5-3.5 1.5-1.5 3.5-1.5-3.5-3.5-1.5 3.5-1.5z" fill="#fde047" opacity=".6"/><rect x="42" y="14" width="10" height="18" rx="4" fill="#fcd34d" opacity=".35"/><line x1="47" y1="0" x2="47" y2="14" stroke="#fde68a" stroke-opacity=".4"/><path d="M0 110 Q60 92 120 110 T240 110 V120 H0Z" fill="#064e3b" opacity=".4"/></svg>`),
  christmas: svgUri(`<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><g fill="#ffffff" opacity=".45"><circle cx="24" cy="20" r="2.2"/><circle cx="72" cy="36" r="1.8"/><circle cx="118" cy="18" r="2.4"/><circle cx="154" cy="48" r="1.6"/><circle cx="212" cy="24" r="2.6"/><circle cx="188" cy="86" r="2"/><circle cx="44" cy="88" r="2.3"/><circle cx="102" cy="96" r="1.5"/></g><path d="M196 42l-18 32h10l-12 24h40l-12-24h10z" fill="#22c55e" opacity=".32"/><path d="M196 32l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#fde047" opacity=".75"/></svg>`),
  newyear: svgUri(`<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><g stroke="#fde047" stroke-width="1.5" stroke-opacity=".5"><line x1="192" y1="38" x2="192" y2="14"/><line x1="192" y1="38" x2="212" y2="24"/><line x1="192" y1="38" x2="214" y2="48"/><line x1="192" y1="38" x2="192" y2="62"/><line x1="192" y1="38" x2="170" y2="48"/><line x1="192" y1="38" x2="172" y2="24"/></g><g stroke="#38bdf8" stroke-width="1.3" stroke-opacity=".45"><line x1="56" y1="42" x2="56" y2="24"/><line x1="56" y1="42" x2="72" y2="32"/><line x1="56" y1="42" x2="72" y2="52"/><line x1="56" y1="42" x2="40" y2="52"/><line x1="56" y1="42" x2="40" y2="32"/></g><circle cx="132" cy="24" r="2.5" fill="#f472b6" opacity=".6"/><circle cx="152" cy="88" r="2.2" fill="#fde047" opacity=".55"/><circle cx="220" cy="92" r="2" fill="#38bdf8" opacity=".55"/></svg>`),
  india: svgUri(`<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><circle cx="192" cy="60" r="28" fill="none" stroke="#ffffff" stroke-width="2" stroke-opacity=".35"/><circle cx="192" cy="60" r="5" fill="#ffffff" opacity=".4"/><g stroke="#ffffff" stroke-opacity=".3" stroke-width="1.2"><line x1="192" y1="32" x2="192" y2="88"/><line x1="164" y1="60" x2="220" y2="60"/><line x1="172" y1="40" x2="212" y2="80"/><line x1="212" y1="40" x2="172" y2="80"/></g></svg>`),
  lotus: svgUri(`<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><g fill="#fde047" opacity=".24"><ellipse cx="190" cy="68" rx="14" ry="30"/><ellipse cx="190" cy="68" rx="14" ry="30" transform="rotate(-35 190 88)"/><ellipse cx="190" cy="68" rx="14" ry="30" transform="rotate(35 190 88)"/><ellipse cx="190" cy="68" rx="12" ry="26" transform="rotate(-68 190 88)"/><ellipse cx="190" cy="68" rx="12" ry="26" transform="rotate(68 190 88)"/></g><circle cx="48" cy="30" r="18" fill="none" stroke="#fef08a" stroke-opacity=".22" stroke-width="2"/></svg>`),
  kites: svgUri(`<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><polygon points="188,18 212,42 188,66 164,42" fill="#fde047" opacity=".35"/><polygon points="188,66 196,76 180,76" fill="#f97316" opacity=".35"/><path d="M188 76 Q178 96 198 116" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="1.5"/><polygon points="62,28 78,44 62,60 46,44" fill="#fb7185" opacity=".3"/><path d="M62 60 Q50 82 70 104" fill="none" stroke="#fff" stroke-opacity=".3" stroke-width="1.2"/></svg>`),
  bonfire: svgUri(`<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><path d="M192 24 Q216 58 206 86 Q192 98 178 86 Q168 58 192 24Z" fill="#fde047" opacity=".35"/><path d="M192 44 Q205 64 199 84 Q192 92 185 84 Q179 64 192 44Z" fill="#fb923c" opacity=".45"/><circle cx="176" cy="24" r="2.2" fill="#fef08a" opacity=".6"/><circle cx="212" cy="18" r="2" fill="#fed7aa" opacity=".6"/><circle cx="48" cy="30" r="2" fill="#fde68a" opacity=".45"/></svg>`),
  hearts: svgUri(`<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><path d="M190 78 C170 60 162 40 176 30 C184 24 190 34 190 34 C190 34 196 24 204 30 C218 40 210 60 190 78Z" fill="#fecdd3" opacity=".32"/><path d="M56 48 C48 40 44 30 50 26 C54 23 56 28 56 28 C56 28 58 23 62 26 C68 30 64 40 56 48Z" fill="#fda4af" opacity=".28"/></svg>`),
  tech: svgUri(`<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><g stroke="#bae6fd" stroke-opacity=".2" fill="none" stroke-width="1.2"><path d="M0 30 H60 L80 50 H140"/><path d="M240 84 H178 L156 62 H102"/><circle cx="140" cy="50" r="3.5" fill="#bae6fd" opacity=".3"/><circle cx="102" cy="62" r="3.5" fill="#bae6fd" opacity=".3"/><circle cx="206" cy="24" r="22" stroke-opacity=".14"/><circle cx="206" cy="24" r="12" stroke-opacity=".18"/></g></svg>`)
};

function pickBgArt(id, category) {
  const s = `${id} ${category}`.toLowerCase();
  if (/diwali|dhanteras|bhai-dooj|deepavali|govardhan|lakshmi|karwa/.test(s)) return BG_ART.diwali;
  if (/holi|rang/.test(s)) return BG_ART.holi;
  if (/eid|ramadan|ramzan|muharram|bakrid|milad/.test(s)) return BG_ART.eid;
  if (/christmas|xmas|easter|good-friday|winter/.test(s)) return BG_ART.christmas;
  if (/new-year|newyear|black-friday|cyber-monday|year-end/.test(s)) return BG_ART.newyear;
  if (/national|republic|independence|gandhi|army|kargil/.test(s)) return BG_ART.india;
  if (/sankranti|kite|uttarayan|basant/.test(s)) return BG_ART.kites;
  if (/lohri|baisakhi|pongal|onam|ugadi|gudi/.test(s)) return BG_ART.bonfire;
  if (/valentine|mother|father|women|love|friendship|teacher|children/.test(s)) return BG_ART.hearts;
  if (/navratri|dussehra|durga|ganesh|janmashtami|shivratri|ram-navami|hanuman|mahavir|buddha|gurpurab|chhath|akshaya|festival/.test(s)) return BG_ART.lotus;
  return BG_ART.tech;
}

function makeTpl(id, category, badge, title, highlight, pal, ctaLabel, ctaPath, subject, body, wa, bgKey) {
  const p = PALETTES[pal] || PALETTES.blue;
  const art = bgKey && BG_ART[bgKey] ? BG_ART[bgKey] : pickBgArt(id, category);
  return {
    id,
    category,
    badge,
    title,
    highlight,
    accent: p.accent,
    accent2: p.accent2,
    gradCss: p.gradCss,
    bgCss: `${art}, ${p.gradCss}`,
    ctaLabel,
    ctaUrl: ctaPath.startsWith('http') ? ctaPath : `${SITE_URL}${ctaPath}`,
    subject,
    body,
    whatsappText: wa
  };
}

// ── 10 Flagship Templates (Index 0 stays 'thank-you-visit' for auto client welcomes!) ──
const CORE_TEMPLATES = [
  makeTpl(
    'thank-you-visit', 'Welcome', 'WELCOME & THANKS', '🙏 Thank You for Visiting',
    '24h Diagnosis SLA  •  GST Invoice', 'blue', 'Open Live RMA Portal', '/rma.html',
    'Thank you for visiting A.P. Enterprises, {name}!',
    `Hello {name},\n\nThank you for visiting A.P. Enterprises! It was a pleasure assisting {company}.\n\nFor Cisco switch/router repair, CCTV & NVR systems, server/laptop chip-level service, IT rentals, or AMC/CAMC contracts — our certified team is always ready with 24-hour diagnosis and official GST invoices.`,
    `🙏 Hello {name}! Thank you for visiting *A.P. Enterprises* ({company}). For any Cisco networking, CCTV, server/laptop repair, IT rental, or AMC support — call/WhatsApp us anytime: ${PHONE}.\n🌐 ${SITE_URL}`, 'tech'
  ),
  makeTpl(
    'special-repair-offer', 'Offer', 'LIMITED TIME OFFER', '🔥 Special 15% Repair Offer',
    'FLAT 15% OFF REPAIR LABOR', 'red', 'Claim 15% OFF Now', '/rma.html',
    'Exclusive 15% OFF on IT & Networking Repair — A.P. Enterprises',
    `Hello {name},\n\nExclusive client savings for {company}!\n\nGet FLAT 15% OFF on repair labor & diagnostics for:\n• Cisco / Aruba / D-Link Switch & Router Repair\n• Hikvision / CP Plus / Dahua CCTV, DVR & NVR Service\n• Server, Desktop & Laptop Chip-Level Repair\n\nIncludes 24-hour diagnosis SLA, genuine parts & official GST invoice.`,
    `🔥 *Special Client Offer — 15% OFF!* Hello {name}, A.P. Enterprises is offering 15% OFF on repair labor for Cisco switches/routers, CCTV/NVR & servers/laptops! 24h diagnosis + GST bill.\nBook: ${SITE_URL}/rma.html\n📞 ${PHONE}`, 'newyear'
  ),
  makeTpl(
    'diwali-offer', 'Festival', 'FESTIVE GREETINGS', '🪔 Diwali Greetings & Offer',
    'HAPPY DIWALI • FESTIVE IT DEALS', 'gold', 'View Festive Deals', '/#contact',
    'Happy Diwali from A.P. Enterprises! Festive IT & CCTV Offer Inside',
    `Dear {name},\n\nWishing you and everyone at {company} a very Happy & Prosperous Diwali! 🪔✨\n\nCelebrate with our Festive Tech Upgrades:\n• Special festive pricing on 4K CCTV & IP Camera Kits\n• Free preventive checkup with every new AMC/CAMC signup\n• Priority express RMA diagnosis for corporate partners`,
    `🪔 *Happy Diwali {name}!* Warm wishes from *A.P. Enterprises* to you & {company}. Enjoy festive deals on CCTV kits, networking repairs & AMC/CAMC plans!\n🌐 ${SITE_URL} | 📞 ${PHONE}`, 'diwali'
  ),
  makeTpl(
    'holi-greetings', 'Festival', 'COLORFUL WISHES', '🎨 Holi Wishes & AMC Deal',
    'HAPPY HOLI • SPECIAL AMC SAVINGS', 'pink', 'Grab Holi AMC Deal', '/#contact',
    'Happy Holi from A.P. Enterprises — Festive Greetings & IT Deals!',
    `Dear {name},\n\nWishing you and your team at {company} a colorful, joyful, and safe Holi! 🎨✨\n\nKeep your IT infrastructure running bright and worry-free this season — ask about our discounted corporate AMC/CAMC packages, networking repairs, and CCTV upgrades across Delhi NCR.`,
    `🎨 *Happy Holi {name}!* Colorful wishes from *A.P. Enterprises* to {company}. Protect your office IT & CCTV with special Holi AMC deals!\n📞 ${PHONE} | ${SITE_URL}`, 'holi'
  ),
  makeTpl(
    'new-year-checkup', 'Festival', 'NEW YEAR SPECIAL', '🎉 Happy New Year & Checkup',
    'FREE IT & CCTV HEALTH CHECK', 'indigo', 'Book Free IT Audit', '/#contact',
    'Happy New Year from A.P. Enterprises! Free IT Health Consultation',
    `Dear {name},\n\nWishing you and {company} a successful, secure, and high-uptime New Year! 🎉\n\nStart strong with a FREE IT & CCTV Health Consultation covering:\n• Core Switches, Routers & PoE Load Audit\n• CCTV Recording & Surveillance HDD Health Check\n• UPS, Server & Annual AMC Planning`,
    `🎉 *Happy New Year {name}!* Wishing {company} a high-uptime year ahead! Claim a FREE IT & CCTV Health Consultation from *A.P. Enterprises*.\nBook: ${SITE_URL}/#contact | 📞 ${PHONE}`, 'newyear'
  ),
  makeTpl(
    'national-day-offer', 'Festival', 'CORPORATE SALUTE', '🇮🇳 Republic / Independence Day',
    'SPECIAL CORPORATE SAVINGS', 'india', 'Request Corporate Quote', '/#contact',
    'Warm Wishes & Corporate IT Savings — A.P. Enterprises',
    `Dear {name},\n\nProud festive greetings to you and {company} from all of us at A.P. Enterprises! 🇮🇳\n\nAvail special corporate savings on:\n• Enterprise Networking Hardware & Repair\n• IT Equipment Rentals (Laptops, Servers, Switches)\n• Comprehensive AMC/CAMC Contracts across Delhi NCR`,
    `🇮🇳 Warm greetings to {name} & {company} from *A.P. Enterprises*! Special corporate savings on IT Rentals, Networking Repair & AMC/CAMC.\n🌐 ${SITE_URL} | 📞 ${PHONE}`, 'india'
  ),
  makeTpl(
    'cctv-upgrade-offer', 'CCTV & Security', 'SECURITY UPGRADE', '📷 CCTV Security Upgrade Offer',
    '4K IP CAMERAS + MOBILE LIVE VIEW', 'cyan', 'Get CCTV Quote', '/#contact',
    'Upgrade to 4K IP CCTV Surveillance — Special Quote for {company}',
    `Hello {name},\n\nUpgrade {company} to crystal-clear 4K IP Cameras & Smart NVRs with instant mobile live view and full-color night vision.\n\nWe handle Hikvision, CP Plus & Dahua:\n• New Installation & Pure Copper Cabling\n• DVR/NVR Repair & HDD Recovery\n• Annual Surveillance AMC across Delhi NCR`,
    `📷 *Upgrade to 4K IP CCTV!* Hi {name}, secure {company} with Hikvision/CP Plus/Dahua installation, NVR repair & mobile live view from *A.P. Enterprises*.\n📞 ${PHONE}`, 'tech'
  ),
  makeTpl(
    'cisco-networking-promo', 'Networking', 'LAB REPAIR PROMO', '🌐 Cisco Switch Repair Promo',
    'SAVE UP TO 70% VS REPLACEMENT', 'cobalt', 'Book Cisco RMA Now', '/rma.html',
    'Save up to 70% vs Replacement — Cisco & PoE Switch Repair',
    `Hello {name},\n\nDon't replace expensive dead switches! At A.P. Enterprises (Nehru Place), our lab repairs Cisco, Juniper, Aruba, D-Link & Netgear switches/routers at chip level — saving {company} up to 70% vs new hardware.\n\n• Dead PoE port & PHY IC repair\n• Power supply & motherboard restoration\n• 24-hour diagnosis + warranty + GST invoice`,
    `🌐 *Save up to 70% on Cisco Repair!* Dead Cisco/Aruba/PoE switch or router? Chip-level lab repair with 24h diagnosis & GST bill at *A.P. Enterprises*.\nRMA: ${SITE_URL}/rma.html | 📞 ${PHONE}`, 'tech'
  ),
  makeTpl(
    'amc-renewal', 'AMC & SLA', 'ENTERPRISE AMC', '🛡️ AMC / CAMC Renewal Reminder',
    'ZERO-DOWNTIME PRIORITY SLA', 'emerald', 'Renew AMC / Get Proposal', '/#contact',
    'Keep Zero Downtime — AMC / CAMC Plans for {company}',
    `Hello {name},\n\nKeep {company}'s offices running smoothly with an A.P. Enterprises AMC or Comprehensive AMC (CAMC) contract across Delhi NCR.\n\n• Quarterly preventive maintenance visits\n• Priority on-site engineer dispatch\n• Standby replacement support under CAMC\n• Transparent GST billing`,
    `🛡️ *Zero-Downtime AMC/CAMC!* Protect {company}'s networking, servers & CCTV across Delhi NCR with priority SLA & standby support.\n📞 ${PHONE}`, 'tech'
  ),
  makeTpl(
    'rma-express-update', 'RMA Updates', 'APP & PORTAL LIVE', '⚡ 24h Express RMA & Portal Alert',
    'INSTALLABLE ANDROID & iOS APP', 'violet', 'Open RMA App Portal', '/rma.html',
    'Track Your Repairs Live 24/7 — A.P. Enterprises RMA Portal',
    `Hello {name},\n\nOur upgraded A.P. Enterprises RMA Portal is now faster and installable right on Android & iPhone!\n\n• Register repair tickets in under 60 seconds\n• Track live stages (Received → Diagnosed → Ready → Delivered)\n• Download official GST invoices anytime`,
    `⚡ *Track Repairs Live 24/7!* Use the new *A.P. Enterprises* RMA Portal (also works as an Android/iOS app!) to track repairs & download GST bills.\n📲 ${SITE_URL}/rma.html`, 'tech'
  )
];

// ── Curated Extra Templates (106+ handcrafted) ──
const EXTRA_SPECS = [
  // Welcome (8)
  ['welcome-new-partner', 'Welcome', 'NEW PARTNER', '🤝 Welcome Corporate Partner', 'PARTNER ONBOARDING', 'blue', '/#contact', 'Welcome aboard, {name}! Thank you for partnering with A.P. Enterprises and {company}. Enjoy priority SLA, dedicated engineer support & GST billing.'],
  ['welcome-first-order', 'Welcome', 'ORDER THANKS', '🎉 Thanks for Your First Order', 'VALUED CLIENT PERK', 'emerald', '/rma.html', 'Thank you {name} for your first order with A.P. Enterprises! {company} is now eligible for priority RMA diagnosis and exclusive repeat-client pricing.'],
  ['welcome-site-visit', 'Welcome', 'SITE SURVEY DONE', '📋 Post Site-Survey Thank You', 'PROPOSAL READY SOON', 'teal', '/#contact', 'Thank you {name} for welcoming our engineering team at {company}. Your detailed technical proposal & best GST quote are being finalized!'],
  ['welcome-repair-drop', 'Welcome', 'DEVICE RECEIVED', '📥 Thanks for Dropping Your Device', '24H DIAGNOSIS STARTED', 'cyan', '/rma.html', 'We have safely logged your device at A.P. Enterprises lab for {company}. Diagnosis begins within 24 working hours — track live at our RMA portal!'],
  ['welcome-whatsapp', 'Welcome', 'INSTANT CONNECT', '💬 Connected on WhatsApp!', 'DIRECT ENGINEER LINE', 'emerald', 'https://wa.me/919891375767', 'Hi {name}! Great connecting on WhatsApp. Save this number (+91 98913 75767) for instant quotes, remote help & express RMA support for {company}.'],
  ['welcome-anniversary', 'Welcome', 'TRUST MILESTONE', '🏆 1 Year Partnership Thanks', 'LOYALTY APPRECIATION', 'gold', '/#contact', 'Thank you {name} & {company} for trusting A.P. Enterprises! Celebrate our partnership with a complimentary preventive health check on your next visit.'],
  ['welcome-referral-thanks', 'Welcome', 'REFERRAL LOVE', '🌟 Thank You for Referring Us', 'SPECIAL THANK-YOU GIFT', 'indigo', '/#contact', 'Huge thanks {name} for recommending A.P. Enterprises to your network! As a token of gratitude, {company} gets 10% OFF next repair labor.'],
  ['welcome-event-meet', 'Welcome', 'GREAT MEETING', '✨ Great Meeting You Today', 'NEHRU PLACE LAB VISIT', 'violet', '/#contact', 'It was wonderful meeting you today, {name}! Reach out anytime for networking, CCTV, server/laptop repairs or IT rentals for {company}.'],

  // ALL Major Festivals & Global Days (34!)
  ['fest-eid', 'Festival', 'EID MUBARAK', '🌙 Eid Mubarak Wishes', 'PEACE & PROSPERITY', 'emerald', '/#contact', 'Eid Mubarak to {name} and everyone at {company}! Wishing you joy, peace & success. Festive IT & CCTV specials open all week!'],
  ['fest-eid-adha', 'Festival', 'EID-UL-ADHA', '🐐 Eid-ul-Adha Mubarak', 'BLESSINGS & HARMONY', 'emerald', '/#contact', 'Warm Eid-ul-Adha Mubarak wishes to {name} & {company} from A.P. Enterprises! May peace and prosperity always surround your team.'],
  ['fest-christmas', 'Festival', 'MERRY CHRISTMAS', '🎄 Merry Christmas Wishes', 'YEAR-END IT SAVINGS', 'red', '/#contact', 'Merry Christmas {name}! Warm wishes to {company} from A.P. Enterprises. Grab year-end deals on CCTV kits, laptops & AMC renewals!'],
  ['fest-dhanteras', 'Festival', 'DHANTERAS', '🪙 Happy Dhanteras Deals', 'AUSPICIOUS TECH UPGRADE', 'gold', '/#contact', 'Happy Dhanteras {name}! May prosperity shine on {company}. Upgrade your office security & networking with exclusive festive offers!'],
  ['fest-govardhan', 'Festival', 'GOVARDHAN PUJA', '🙏 Happy Govardhan Puja', 'ABUNDANCE & JOY', 'gold', '/#contact', 'Warm Govardhan Puja greetings to {name} & {company}! Wishing abundant growth and success to your family & team.'],
  ['fest-bhai-dooj', 'Festival', 'BHAI DOOJ', '🎁 Happy Bhai Dooj Wishes', 'WARM FESTIVE GREETINGS', 'amber', '/#contact', 'Warm Bhai Dooj greetings to {name} & {company} from A.P. Enterprises! Wishing happiness, safety & growth always.'],
  ['fest-navratri', 'Festival', 'NAVRATRI', '🙏 Happy Navratri Wishes', '9 DAYS FESTIVE DEALS', 'rose', '/#contact', 'Subh Navratri to {name} & {company}! May these nine auspicious days bring strength & success. Special festive AMC discounts available!'],
  ['fest-durga-puja', 'Festival', 'DURGA PUJA', '🌺 Shubho Durga Puja', 'FESTIVE CELEBRATIONS', 'rose', '/#contact', 'Shubho Sharadiya Durga Puja to {name} & {company}! Wishing joy, harmony and grand success this festive season.'],
  ['fest-dussehra', 'Festival', 'DUSSEHRA', '🏹 Happy Dussehra Wishes', 'VICTORY OVER DOWNTIME', 'india', '/#contact', 'Happy Dussehra {name}! Wishing victory & growth to {company}. Defeat IT downtime with A.P. Enterprises chip-level repair & AMC!'],
  ['fest-rakhi', 'Festival', 'RAKSHA BANDHAN', '🎀 Happy Raksha Bandhan', 'PROTECT WHAT MATTERS', 'pink', '/#contact', 'Happy Raksha Bandhan to {name} & {company}! Just like strong bonds, keep your office protected with 4K CCTV & reliable IT security.'],
  ['fest-janmashtami', 'Festival', 'JANMASHTAMI', '🪈 Happy Janmashtami', 'DIVINE BLESSINGS', 'indigo', '/#contact', 'Happy Krishna Janmashtami to {name} & {company}! Warm wishes from the entire A.P. Enterprises family in Nehru Place.'],
  ['fest-ganesh', 'Festival', 'GANESH CHATURTHI', '🙏 Ganpati Bappa Morya', 'NEW BEGINNINGS', 'india', '/#contact', 'Happy Ganesh Chaturthi to {name} & {company}! Wishing smooth beginnings, zero downtime & endless prosperity this year.'],
  ['fest-lohri', 'Festival', 'HAPPY LOHRI', '🔥 Happy Lohri Wishes', 'WARM WINTER GREETINGS', 'amber', '/#contact', 'Happy Lohri to {name} & everyone at {company}! May the bonfire bring warmth, happiness & booming business growth.'],
  ['fest-sankranti', 'Festival', 'MAKAR SANKRANTI', '🪁 Happy Makar Sankranti', 'SOAR TO NEW HEIGHTS', 'cyan', '/#contact', 'Happy Makar Sankranti {name}! Wishing {company} soaring success, strong connectivity & seamless IT growth this season.'],
  ['fest-pongal', 'Festival', 'HAPPY PONGAL', '🌾 Happy Pongal Wishes', 'HARVEST OF SUCCESS', 'gold', '/#contact', 'Warm Pongal wishes to {name} & {company} from A.P. Enterprises! Thank you for being part of our growing Pan-India family.'],
  ['fest-gurpurab', 'Festival', 'GURPURAB', '🙏 Happy Guru Nanak Jayanti', 'PEACE & BLESSINGS', 'gold', '/#contact', 'Warm Guru Nanak Jayanti wishes to {name} & {company}. May peace, honesty & growth guide every step ahead.'],
  ['fest-baisakhi', 'Festival', 'HAPPY BAISAKHI', '🌻 Happy Baisakhi Wishes', 'JOY & PROSPERITY', 'emerald', '/#contact', 'Happy Baisakhi {name}! Wishing {company} abundant success and joy. Special spring deals on CCTV & AMC contracts!'],
  ['fest-shivratri', 'Festival', 'MAHA SHIVRATRI', '🕉️ Happy Maha Shivratri', 'STRENGTH & HARMONY', 'violet', '/#contact', 'Har Har Mahadev! Warm Maha Shivratri wishes to {name} & {company} from A.P. Enterprises.'],
  ['fest-onam', 'Festival', 'HAPPY ONAM', '🌸 Happy Onam Wishes', 'PROSPERITY & JOY', 'pink', '/#contact', 'Warm Onam greetings to {name} & {company}! Celebrating prosperity, togetherness & trusted IT partnerships across India.'],
  ['fest-ram-navami', 'Festival', 'RAM NAVAMI', '🏹 Happy Ram Navami', 'TRUTH & PROSPERITY', 'india', '/#contact', 'Warm Ram Navami wishes to {name} & {company}! May righteousness, peace & success brighten your year.'],
  ['fest-hanuman-jayanti', 'Festival', 'HANUMAN JAYANTI', '🙏 Happy Hanuman Jayanti', 'STRENGTH & COURAGE', 'amber', '/#contact', 'Jai Bajrangbali! Warm Hanuman Jayanti blessings to {name} & everyone at {company}.'],
  ['fest-mahavir-jayanti', 'Festival', 'MAHAVIR JAYANTI', '🕊️ Happy Mahavir Jayanti', 'PEACE & HARMONY', 'gold', '/#contact', 'Warm Mahavir Jayanti wishes to {name} & {company}. Wishing peace, kindness & ethical success always.'],
  ['fest-buddha-purnima', 'Festival', 'BUDDHA PURNIMA', '🪷 Happy Buddha Purnima', 'SERENITY & WISDOM', 'teal', '/#contact', 'Happy Buddha Purnima to {name} & {company}! May calm, clarity & prosperity guide every project.'],
  ['fest-basant', 'Festival', 'BASANT PANCHAMI', '🌼 Happy Basant Panchami', 'WISDOM & NEW IDEAS', 'gold', '/#contact', 'Happy Basant Panchami {name}! Wishing {company} bright new beginnings, knowledge & growth.'],
  ['fest-chhath', 'Festival', 'CHHATH PUJA', '🌅 Happy Chhath Puja', 'DEVOTION & LIGHT', 'amber', '/#contact', 'Jai Chhathi Maiya! Warm Chhath Puja greetings to {name} & everyone at {company}.'],
  ['fest-karwa-chauth', 'Festival', 'KARWA CHAUTH', '🌕 Happy Karwa Chauth', 'LOVE & BLESSINGS', 'rose', '/#contact', 'Warm Karwa Chauth wishes to {name} & family at {company} from A.P. Enterprises!'],
  ['fest-akshaya', 'Festival', 'AKSHAYA TRITIYA', '✨ Happy Akshaya Tritiya', 'LASTING PROSPERITY', 'gold', '/#contact', 'Happy Akshaya Tritiya {name}! An auspicious day to upgrade {company}’s IT security, networking & backup infrastructure.'],
  ['fest-ugadi-gudi', 'Festival', 'UGADI / GUDI PADWA', '🌿 Happy Ugadi & Gudi Padwa', 'FRESH NEW YEAR', 'emerald', '/#contact', 'Happy Ugadi & Gudi Padwa to {name} & {company}! Wishing a healthy, joyful & high-growth year ahead.'],
  ['fest-good-friday', 'Festival', 'GOOD FRIDAY', '✝️ Peaceful Good Friday', 'REFLECTION & GRACE', 'indigo', '/#contact', 'Wishing {name} & {company} a peaceful and blessed Good Friday from A.P. Enterprises.'],
  ['fest-easter', 'Festival', 'HAPPY EASTER', '🐣 Happy Easter Wishes', 'HOPE & RENEWAL', 'pink', '/#contact', 'Happy Easter to {name} & {company}! Wishing renewed energy, joy and business success.'],
  ['fest-gandhi-jayanti', 'Festival', 'GANDHI JAYANTI', '🇮🇳 Happy Gandhi Jayanti', 'PEACE & INTEGRITY', 'india', '/#contact', 'Remembering honesty, simplicity & service this Gandhi Jayanti. Warm wishes to {name} & {company}.'],
  ['fest-republic-day', 'Festival', '26 JANUARY', '🇮🇳 Happy Republic Day', 'SALUTE TO INDIA', 'india', '/#contact', 'Happy Republic Day to {name} & {company}! Proudly serving Indian enterprises & institutions since 2016.'],
  ['fest-independence-day', 'Festival', '15 AUGUST', '🇮🇳 Happy Independence Day', 'AZADI SAVINGS', 'india', '/#contact', 'Happy Independence Day {name}! Celebrate freedom from IT downtime with special corporate offers for {company}.'],
  ['fest-womens-day', 'Festival', '8 MARCH', '💜 Happy Women’s Day', 'CELEBRATING LEADERS', 'violet', '/#contact', 'Saluting every inspiring woman leading {company}! Happy International Women’s Day from A.P. Enterprises.'],
  ['fest-labour-day', 'Festival', '1 MAY', '🛠️ Happy Labour Day', 'HONORING HARD WORK', 'cobalt', '/#contact', 'Thanking every hardworking team member at {company}! Happy May Day from A.P. Enterprises.'],
  ['fest-teachers-day', 'Festival', '5 SEPTEMBER', '📚 Happy Teachers’ Day', 'RESPECT & GRATITUDE', 'teal', '/#contact', 'Heartfelt Teachers’ Day wishes to educators & mentors at {company}! Special campus IT & CCTV AMC rates.'],
  ['fest-children-day', 'Festival', '14 NOVEMBER', '🎈 Happy Children’s Day', 'BRIGHT FUTURE', 'cyan', '/#contact', 'Happy Children’s Day to schools & families at {company}! Safe campus CCTV & smart lab IT support.'],
  ['fest-valentine', 'Festival', 'SPECIAL GREETING', '❤️ Happy Valentine’s Day', 'SPREAD KINDNESS', 'rose', '/#contact', 'Warm Valentine’s greetings to {name} & {company}! Appreciate our wonderful partnership with A.P. Enterprises.'],
  ['fest-mothers-day', 'Festival', 'CELEBRATION', '💐 Happy Mother’s Day', 'LOVE & GRATITUDE', 'pink', '/#contact', 'Wishing a joyful Mother’s Day to everyone at {company} from the A.P. Enterprises family.'],
  ['fest-fathers-day', 'Festival', 'CELEBRATION', '👔 Happy Father’s Day', 'STRENGTH & SUPPORT', 'blue', '/#contact', 'Happy Father’s Day wishes to {name} & {company} from A.P. Enterprises!'],
  ['fest-black-friday', 'Offer', 'BLACK FRIDAY', '🖤 Black Friday Mega IT Sale', 'UP TO 30% OFF LABOR', 'slate', '/rma.html', 'Biggest sale of the year! {name}, unlock up to 30% OFF repair labor & refurb switch deals for {company}.'],
  ['fest-cyber-monday', 'Offer', 'CYBER MONDAY', '💻 Cyber Monday Tech Deals', 'NETWORKING & CCTV', 'indigo', '/#contact', 'Cyber Monday flash savings on Cisco switches, UniFi Wi-Fi, 4K CCTV & Firewall renewals for {company}!'],
  ['fest-ramadan', 'Festival', 'RAMADAN KAREEM', '🌙 Ramadan Kareem Wishes', 'BLESSED MONTH', 'teal', '/#contact', 'Ramadan Kareem to {name} & everyone at {company}! Wishing peace, health & abundant blessings.'],

  // Offers (12)
  ['offer-flat-10-first', 'Offer', 'FIRST REPAIR DEAL', '🎯 Flat 10% OFF First Repair', 'WELCOME DISCOUNT', 'red', '/rma.html', 'Try A.P. Enterprises risk-free! {name}, get FLAT 10% OFF your first networking, CCTV or laptop repair for {company} with 24h diagnosis.'],
  ['offer-bulk-discount', 'Offer', 'BULK SAVINGS', '📦 Extra 20% Bulk Repair Deal', '5+ DEVICES DISCOUNT', 'cobalt', '/#contact', 'Have 5 or more switches, laptops or DVRs? {name}, send them together for {company} and unlock up to 20% bulk labor savings!'],
  ['offer-flash-weekend', 'Offer', 'WEEKEND FLASH', '⚡ 48-Hour Flash Service Deal', 'LIMITED SLOTS ONLY', 'rose', '/rma.html', 'Weekend flash offer for {company}! Priority 24h diagnosis + FREE thermal cleaning on all laptop & server RMAs booked this week.'],
  ['offer-free-pickup', 'Offer', 'FREE PICKUP', '🚚 Free Delhi NCR Pickup Deal', 'ON ORDERS ABOVE ₹3000', 'emerald', '/#contact', 'Zero travel hassle! Book repairs or AMC above ₹3,000 for {company} and enjoy FREE pickup & drop across Delhi, Noida & Gurgaon!'],
  ['offer-combo-cctv-wifi', 'Offer', 'OFFICE COMBO', '💼 Office CCTV + Wi-Fi Combo', 'BUNDLE & SAVE 18%', 'cyan', '/#contact', 'Setting up a new office for {company}? Bundle 4K CCTV + Enterprise Wi-Fi + CAT6 cabling & save 18% with single-vendor warranty!'],
  ['offer-referral-bonus', 'Offer', 'REFER & EARN', '🎁 Refer a Friend — Save ₹500', 'CLIENT REWARD', 'gold', '/#contact', 'Love our work, {name}? Refer any business to A.P. Enterprises & earn ₹500 credit toward {company}’s next repair, AMC, or upgrade!'],
  ['offer-student-startup', 'Offer', 'STARTUP SPECIAL', '🚀 Startup & SME IT Starter Pack', 'LOW-COST LAUNCH KIT', 'indigo', '/#contact', 'Building a new team at {company}? Get discounted refurbished laptops, PoE switches, Wi-Fi AP & CCTV in one starter bundle!'],
  ['offer-year-end-clear', 'Offer', 'CLEARANCE SALE', '🏷️ Certified Refurbished Clearance', 'UP TO 65% OFF NEW', 'amber', '/#contact', 'Lab-tested Cisco Catalyst switches, Dell servers & business laptops at clearance rates — warranty + GST bill included for {company}!'],
  ['offer-free-diagnosis', 'Offer', 'ZERO RISK CHECK', '🔍 Free Primary Inspection Week', 'FREE CHECKUP', 'teal', '/rma.html', 'Bring your dead switch, DVR, router or laptop this week for a FREE primary inspection at our Nehru Place lab for {company}!'],
  ['offer-trade-in', 'Offer', 'EXCHANGE BONUS', '♻️ Old Hardware Trade-In Bonus', 'UPGRADE FOR LESS', 'emerald', '/#contact', 'Don’t let old switches, servers or laptops gather dust! Exchange them for instant credit toward upgraded gear for {company}.'],
  ['offer-summer-cooling', 'Offer', 'SUMMER CARE', '❄️ Summer Thermal & Fan Service', 'BEAT OVERHEATING', 'blue', '/rma.html', 'Summer heat kills servers & laptops! Get deep dust cleanup + premium thermal paste replacement at special rates for {company}.'],
  ['offer-monsoon-surge', 'Offer', 'MONSOON SAFETY', '⛈️ Monsoon Surge & UPS Check', 'PREVENT SHORT CIRCUITS', 'slate', '/#contact', 'Protect {company} from monsoon power spikes! Special rates on UPS battery testing, surge protectors & SMPS servicing.'],

  // Networking (10)
  ['net-poe-repair', 'Networking', 'POE LAB EXPERT', '⚡ Dead PoE Port Chip-Level Fix', 'SAVE 70% VS NEW', 'cobalt', '/rma.html', 'PoE ports stopped powering cameras or APs? Our lab replaces burnt PoE controllers & PHY ICs for {company} with 24h diagnosis!'],
  ['net-catalyst-refurb', 'Networking', 'CERTIFIED STOCK', '🖧 Cisco Catalyst Switches In Stock', 'TESTED + WARRANTY', 'blue', '/#contact', 'Need reliable Cisco Catalyst 2960X / 3650 / 3850 / 9200 switches? Fully tested stock ready with GST invoice for {company}!'],
  ['net-rommon-fix', 'Networking', 'BOOTLOOP FIX', '🔁 Cisco Bootloop / ROMMON Recovery', 'FIRMWARE EXPERTS', 'indigo', '/rma.html', 'Switch stuck in ROMMON or bootloop? Don’t scrap it — A.P. Enterprises restores firmware & flash chips fast for {company}!'],
  ['net-firewall-renewal', 'Networking', 'CYBER SHIELD', '🧱 Firewall Renewal & VPN Setup', 'FORTINET • SOPHOS', 'slate', '/#contact', 'Is {company}’s FortiGate, Sophos or SonicWall license expiring soon? Renew hassle-free + get Site-to-Site / SSL VPN tuning!'],
  ['net-wifi-audit', 'Networking', 'WIFI HEATMAP', '📶 Office Wi-Fi Dead-Zone Fix', 'UNIFI • ARUBA • OMADA', 'cyan', '/#contact', 'Complaints about slow Wi-Fi or drops? Book an enterprise AP upgrade & roaming optimization survey for {company}!'],
  ['net-fiber-splicing', 'Networking', 'OFC TURNKEY', '🔦 Optical Fiber Laying & Splicing', 'OTDR TESTED LINKS', 'violet', '/#contact', 'Connecting two floors or buildings at {company}? We handle OFC cabling, fusion splicing, SFP transceivers & OTDR reports!'],
  ['net-cat6-cabling', 'Networking', 'CLEAN WIRING', '🧵 CAT6 / CAT6A Structured Cabling', 'LABELED & TESTED', 'teal', '/#contact', 'Messy cables slow down troubleshooting! Upgrade {company} with neat CAT6 cabling, labeled patch panels & rack dressing.'],
  ['net-rack-makeover', 'Networking', 'RACK MAKEOVER', '🗄️ Server Rack Cleanup & Dressing', 'BEFORE → AFTER PRO', 'emerald', '/#contact', 'Turn tangled server closets into spotless, labeled, cool-running racks for {company} — minimal downtime weekend execution!'],
  ['net-multi-wan', 'Networking', 'ZERO DROP NET', '🔀 Dual-ISP Auto Failover Setup', '100% UPTIME NET', 'blue', '/#contact', 'Stop internet outages from halting {company}! We configure dual-ISP load balancing & instant auto-failover routers/firewalls.'],
  ['net-sfp-stock', 'Networking', 'READY SPARES', '🔌 SFP / Patch Cords / PoE Injectors', 'SAME-DAY DISPATCH', 'amber', '/#contact', 'Need genuine-grade 1G/10G SFP modules, fiber patch cords, or PoE+ injectors? Same-day Delhi NCR dispatch for {company}!'],

  // CCTV (10)
  ['cctv-colorvu', 'CCTV & Security', 'NIGHT VISION', '🌙 ColorVu Full-Color Night CCTV', '24×7 COLOR VIDEO', 'cyan', '/#contact', 'Black-and-white grainy night footage is history! Upgrade {company} to 4K full-color night-vision IP cameras with audio.'],
  ['cctv-dvr-repair', 'CCTV & Security', 'LAB REPAIR', '🛠️ DVR / NVR Chip-Level Repair', 'HIKVISION • CP PLUS', 'red', '/rma.html', 'DVR/NVR dead, restarting, or not detecting HDD? Save big with 24h lab diagnosis & genuine repairs for {company}!'],
  ['cctv-mobile-view', 'CCTV & Security', 'LIVE ON PHONE', '📱 Setup Mobile Live View Anywhere', 'iOS & ANDROID', 'blue', '/#contact', 'Monitor {company} from your phone anywhere in the world! Fast remote view setup, app sync & secure login hardening.'],
  ['cctv-hdd-health', 'CCTV & Security', 'ALERT CHECK', '💾 Surveillance HDD Health Audit', 'NO MISSED CLIPS', 'amber', '/#contact', 'Many businesses discover dead CCTV drives only after an incident! Book a quick recording & HDD health check for {company}.'],
  ['cctv-amc-plan', 'CCTV & Security', '24×7 SECURITY', '🛡️ Annual CCTV Maintenance Plan', 'ZERO BLIND SPOTS', 'emerald', '/#contact', 'Keep every lens clean, aligned & recording 365 days a year with an A.P. Enterprises CCTV AMC for {company}!'],
  ['cctv-password-reset', 'CCTV & Security', 'ACCESS FIX', '🔓 DVR / NVR Password Reset Help', 'SAFE & FAST', 'indigo', '/#contact', 'Locked out of your Hikvision, CP Plus or Dahua DVR/NVR? Our authorized team performs safe recovery & sets strong passwords.'],
  ['cctv-warehouse-ptz', 'CCTV & Security', 'WIDE AREA', '🏭 Factory & Warehouse PTZ Setup', '360° LONG ZOOM', 'slate', '/#contact', 'Large campus, godown or factory at {company}? Deploy 360° PTZ zoom cameras with fiber uplinks & central NVR monitoring!'],
  ['cctv-biometric', 'CCTV & Security', 'STAFF ATTENDANCE', '🧬 Biometric & Face Access Control', 'ESSL • ZKTECO', 'violet', '/#contact', 'Automate staff attendance & restrict server-room doors at {company} with Face Recognition + EM Lock access control!'],
  ['cctv-vdp-intercom', 'CCTV & Security', 'SMART ENTRY', '🔔 Video Door Phone & Intercom', 'IP EPABX READY', 'teal', '/#contact', 'Upgrade front-desk & home security for {company} with HD Video Door Phones, IP phones & crystal-clear EPABX systems!'],
  ['cctv-relocation', 'CCTV & Security', 'OFFICE SHIFTING', '🚚 CCTV & Network Shifting Service', 'FAST REINSTALL', 'pink', '/#contact', 'Shifting {company} to a new office? We safely uninstall, transport, re-cable & reactivate your entire CCTV + Wi-Fi setup!'],

  // Laptop & Repair (10)
  ['rep-ssd-ram-boost', 'Laptop & Repair', '10X SPEED UP', '🚀 SSD + RAM Speed Upgrade Deal', 'LIKE BRAND NEW', 'cobalt', '/#contact', 'Slow office laptops hurting {company}’s productivity? Upgrade to NVMe SSD + extra RAM for up to 10× faster boot & work!'],
  ['rep-bga-motherboard', 'Laptop & Repair', 'BGA LAB', '🔬 Motherboard BGA Chip-Level Fix', 'DELL • HP • LENOVO', 'red', '/rma.html', 'Dead laptop or desktop? Our micro-soldering lab repairs power ICs, MOSFETs & BGA chips — saving huge vs full board swap!'],
  ['rep-screen-hinge', 'Laptop & Repair', 'DISPLAY FIX', '💻 Screen, Keyboard & Hinge Repair', 'SAME-DAY OPTIONS', 'cyan', '/rma.html', 'Cracked screen, broken hinge or dead keys at {company}? Fast replacement with warranty & genuine-grade parts!'],
  ['rep-battery-adapter', 'Laptop & Repair', 'POWER PARTS', '🔋 Laptop Batteries & Original Adapters', 'TESTED WARRANTY', 'emerald', '/#contact', 'Battery draining in 20 minutes? Get fresh high-backup batteries & safe chargers for Dell, HP, Lenovo & MacBook!'],
  ['rep-server-repair', 'Laptop & Repair', 'ENTERPRISE LAB', '🖥️ Dell / HPE Server Repair & Spares', 'RAID • PSU • BOARD', 'slate', '/rma.html', 'Server down at {company}? Urgent support for Dell PowerEdge, HPE ProLiant & Lenovo ThinkSystem boards, PSUs & RAID!'],
  ['rep-nas-raid', 'Laptop & Repair', 'STORAGE CARE', '🗄️ Synology / QNAP NAS & RAID Setup', 'AUTO BACKUP', 'indigo', '/#contact', 'Centralize files & automated daily backups for {company} with reliable Synology/QNAP NAS storage & RAID redundancy!'],
  ['rep-data-recovery', 'Laptop & Repair', 'CONFIDENTIAL', '🛟 Emergency HDD / SSD Data Recovery', 'STRICT PRIVACY', 'rose', '/#contact', 'Critical files trapped on a dead hard drive or DVR? Stop powering it on & call A.P. Enterprises for safe data recovery!'],
  ['rep-ups-battery', 'Laptop & Repair', 'POWER BACKUP', '🔌 Online UPS & Battery Swap', 'APC • EATON • NUMERIC', 'amber', '/#contact', 'Zero abrupt shutdowns during power cuts! We test, replace batteries & repair APC, Eaton & Numeric UPS systems.'],
  ['rep-printer-service', 'Laptop & Repair', 'OFFICE PRINT', '🖨️ Printer Repair & Corporate Toner', 'HP • CANON • EPSON', 'teal', '/#contact', 'Paper jams, faded prints, or network scan errors? Fast printer service & reliable toner supply for {company}!'],
  ['rep-liquid-rescue', 'Laptop & Repair', 'EMERGENCY LAB', '💧 Water & Surge Damage Rescue', 'ULTRASONIC CLEAN', 'blue', '/rma.html', 'Spilled coffee/water or voltage spike hit your device? Don’t power ON — bring it immediately to our ultrasonic rescue lab!'],

  // AMC (9)
  ['amc-school-campus', 'AMC & SLA', 'EDUCATION IT', '🏫 School & College Campus AMC', 'LABS • WIFI • CCTV', 'blue', '/#contact', 'Dedicated annual IT, computer lab, Wi-Fi & CCTV maintenance plans tailored for schools & colleges like {company}!'],
  ['amc-hotel-hospitality', 'AMC & SLA', 'HOSPITALITY IT', '🏨 Hotel & Resort Wi-Fi / CCTV AMC', '24×7 GUEST UPTIME', 'gold', '/#contact', 'Keep guest Wi-Fi blazing fast and corridors monitored 24×7 with hospitality-grade AMC plans for {company}!'],
  ['amc-hospital-clinic', 'AMC & SLA', 'HEALTHCARE SLA', '🏥 Hospital & Clinic Priority AMC', 'ZERO-LAG SYSTEMS', 'emerald', '/#contact', 'Critical healthcare systems demand instant response! Priority SLA support for networking, servers, CCTV & PCs.'],
  ['amc-factory-plant', 'AMC & SLA', 'INDUSTRIAL IT', '🏭 Factory & Warehouse IT AMC', 'RUGGED SUPPORT', 'slate', '/#contact', 'From fiber backbones to warehouse PTZ cameras & attendance machines — one reliable AMC vendor for {company}!'],
  ['amc-preventive-qtr', 'AMC & SLA', 'QTR CHECKUP', '🧰 Quarterly Preventive Visit Ready', 'SCHEDULE NOW', 'teal', '/#contact', 'Hi {name}, it’s time for {company}’s quarterly preventive IT & CCTV health check! Reply with your preferred date & slot.'],
  ['amc-camc-standby', 'AMC & SLA', 'STANDBY GEAR', '🔁 Upgrade to Comprehensive AMC', 'PARTS + STANDBY', 'indigo', '/#contact', 'Upgrade {company} from basic AMC to CAMC — includes covered spares & standby hardware so work never stops!'],
  ['amc-expiry-30d', 'AMC & SLA', 'RENEWAL NOTICE', '⏳ AMC Expiring in 30 Days', 'KEEP SLA ACTIVE', 'amber', '/#contact', 'Friendly reminder, {name}: {company}’s AMC renews soon! Lock last year’s rate by confirming renewal this week.'],
  ['amc-multi-branch', 'AMC & SLA', 'MULTI-OFFICE', '🗺️ Multi-Branch Delhi NCR IT SLA', 'SINGLE BILLING', 'violet', '/#contact', 'Multiple offices across Delhi, Noida, Gurgaon & Faridabad? Consolidate all IT & CCTV under one GST invoice!'],
  ['amc-remote-helpdesk', 'AMC & SLA', 'FAST REMOTE', '🎧 Remote Helpdesk Support Plan', '5-MIN RESPONSE', 'cyan', '/#contact', 'Fix 70% of daily PC, Wi-Fi, email & printer hiccups in minutes with our dedicated remote IT helpdesk for {company}!'],

  // RMA (9)
  ['rma-received', 'RMA Updates', 'TICKET LOGGED', '📦 Device Received at Lab', 'STATUS: RECEIVED', 'blue', '/rma.html', 'Hi {name}, your device from {company} is safely received at our Nehru Place lab. Track live progress anytime on our RMA portal!'],
  ['rma-diagnosed', 'RMA Updates', 'REPORT READY', '🔬 Diagnosis Complete — Estimate Ready', 'APPROVAL NEEDED', 'indigo', '/rma.html', 'Good news {name}! Lab diagnosis for {company} is complete. Open the RMA portal to review the fault report & approve repair.'],
  ['rma-repairing', 'RMA Updates', 'IN PROGRESS', '🛠️ Repair Currently Underway', 'GENUINE PARTS', 'cyan', '/rma.html', 'Quick update for {name}: our senior technician is actively repairing {company}’s device using genuine components.'],
  ['rma-qc-testing', 'RMA Updates', 'FINAL CHECK', '✅ Final Load & QC Testing', 'NEARLY READY', 'teal', '/rma.html', 'Almost done! {company}’s repaired hardware is passing our multi-hour thermal, PoE & stress-test quality check right now.'],
  ['rma-ready-pickup', 'RMA Updates', 'READY NOW', '🎉 Ready for Pickup / Dispatch!', 'STATUS: READY', 'emerald', '/rma.html', 'Awesome news {name}! Your repaired device for {company} passed QC and is READY for pickup (Mon–Sat 9–7) or courier dispatch!'],
  ['rma-dispatched', 'RMA Updates', 'IN TRANSIT', '🚚 Dispatched via Insured Courier', 'ON THE WAY', 'violet', '/rma.html', 'Your serviced hardware for {company} has been securely packed & dispatched! Check tracking details on the RMA portal.'],
  ['rma-delivered', 'RMA Updates', 'COMPLETED', '🏁 Delivered — Thank You!', 'WARRANTY ACTIVE', 'emerald', '/rma.html', 'Hi {name}, {company}’s device has been delivered! Your repair warranty & GST invoice are safely stored in the RMA portal.'],
  ['rma-waiting-part', 'RMA Updates', 'PART UPDATE', '⏳ Specialized IC / Part Ordered', 'STATUS UPDATE', 'amber', '/rma.html', 'Update for {name}: we’ve ordered a genuine specialty component for {company}’s unit and will notify you the moment it arrives.'],
  ['rma-warranty-reminder', 'RMA Updates', 'PEACE OF MIND', '🛡️ Your Repair Warranty Reminder', 'STILL PROTECTED', 'slate', '/rma.html', 'Hi {name}, just a reminder that your recent repair for {company} is covered under A.P. Enterprises warranty. Call us if anything feels off!'],

  // Payment, Feedback, Rentals, Tips
  ['pay-invoice-sent', 'Payment & GST', 'GST INVOICE', '🧾 Official GST Invoice Attached', 'ITC CLAIMABLE', 'blue', '/rma.html', 'Dear {name}, your official GST tax invoice (GSTIN: 07BXNPS0631Q2ZR) for {company} is ready to download anytime on the RMA portal.'],
  ['pay-gentle-remind', 'Payment & GST', 'FRIENDLY NOTE', '💳 Friendly Payment Reminder', 'THANK YOU', 'amber', '/#contact', 'Hi {name}, a gentle reminder that {company}’s invoice is pending settlement via UPI/NEFT/RTGS. Share UTR once done — thank you!'],
  ['pay-received-thanks', 'Payment & GST', 'PAID IN FULL', '✅ Payment Received — Thank You!', 'RECEIPT READY', 'emerald', '/rma.html', 'Thank you {name}! We have received payment from {company}. Your paid GST receipt is available inside your account portal.'],
  ['pay-quote-followup', 'Payment & GST', 'PROPOSAL OPEN', '📄 Checking In on Your Quote', 'STILL VALID', 'indigo', '/#contact', 'Hi {name}, just checking in on the quotation sent to {company}. Happy to refine quantities or pricing to fit your budget!'],
  ['pay-po-request', 'Payment & GST', 'ORDER READY', '📝 Ready to Process Against PO', 'FAST DISPATCH', 'cyan', '/#contact', 'Hi {name}, stock & lab slot are reserved for {company}! Share your Purchase Order (PO) to kick off same-day processing.'],
  ['pay-upi-details', 'Payment & GST', 'EASY PAY', '📲 Quick UPI / Bank Payment Info', 'INSTANT CREDIT', 'teal', '/#contact', 'Hi {name}, paying for {company} is easy via UPI, NEFT, RTGS or IMPS. Reply or call +91 98913 75767 for verified account details.'],
  ['fb-google-review', 'Feedback', '5-STAR LOVE', '⭐ Loved Our Service? Rate Us!', 'HELP OTHERS', 'gold', '/#contact', 'Hi {name}! Thanks for choosing A.P. Enterprises for {company}. If you loved our work, a quick 5-star review means the world to us!'],
  ['fb-how-device', 'Feedback', 'QUALITY CHECK', '👍 How Is Your Device Performing?', 'POST-REPAIR CARE', 'emerald', '/rma.html', 'Hi {name}, checking in to make sure {company}’s repaired hardware is running smoothly! Reply anytime if you need help.'],
  ['fb-we-miss-you', 'Feedback', 'STAY IN TOUCH', '👋 Long Time No See — 10% Back!', 'WELCOME BACK', 'pink', '/#contact', 'Hi {name}! It’s been a while since we last assisted {company}. Here’s 10% OFF repair labor whenever you need us again!'],
  ['fb-annual-it-check', 'Feedback', 'YEARLY CHECK', '📅 Annual IT & CCTV Health Review', 'STAY AHEAD', 'blue', '/#contact', 'Hi {name}, time for {company}’s quick annual review of switches, UPS batteries, CCTV drives & warranty renewals!'],
  ['fb-nps-survey', 'Feedback', 'QUICK FEEDBACK', '💬 One-Line Feedback Request', 'IMPROVE FOR YOU', 'violet', '/#contact', 'Hi {name}, on a scale of 1–10 how satisfied was {company} with our last service? Your feedback helps us get even better!'],
  ['fb-support-ticket-close', 'Feedback', 'ALL SET', '✨ Closing Support Request — Here Anytime', 'THANK YOU', 'slate', '/#contact', 'Hi {name}, glad we resolved {company}’s issue! Reach out anytime on WhatsApp (+91 98913 75767) if anything else pops up.'],
  ['rent-laptop-corp', 'Rentals & B2B', 'CORP RENTALS', '💻 Bulk Laptops on Flexible Rent', 'ZERO CAPEX', 'blue', '/#contact', 'Hiring new staff or running training at {company}? Rent i5/i7 business laptops weekly or monthly with instant replacement SLA!'],
  ['rent-event-wifi', 'Rentals & B2B', 'EVENT TECH', '🎪 Event Wi-Fi, Switches & CCTV Rent', 'SETUP INCLUDED', 'violet', '/#contact', 'Hosting a conference, exam or expo? We deploy temporary Cisco switches, enterprise Wi-Fi & CCTV on short-term rental!'],
  ['rent-server-temp', 'Rentals & B2B', 'TEST & MIGRATE', '🖥️ Short-Term Server Rental', 'READY TO SHIP', 'slate', '/#contact', 'Need temporary Xeon server capacity for migration or testing at {company}? Reliable units ready for fast deployment!'],
  ['b2b-dealer-program', 'Rentals & B2B', 'DEALER DESK', '🤝 IT Reseller & Partner Pricing', 'MARGIN FRIENDLY', 'emerald', '/#contact', 'Running an IT integration or AMC business like {company}? Partner with our Nehru Place lab for wholesale chip-level repair rates!'],
  ['b2b-tender-support', 'Rentals & B2B', 'TENDER / GEM', '🏛️ Institutional & Tender Supply', 'FULL COMPLIANCE', 'indigo', '/#contact', 'Preparing a school, hospital or govt bid? {company} gets sharp pricing, datasheets & full GST compliance from A.P. Enterprises.'],
  ['b2b-buyback-it', 'Rentals & B2B', 'IT BUYBACK', '💰 Turn Old IT Stock Into Cash', 'FAIR VALUATION', 'gold', '/#contact', 'Upgrading office gear at {company}? Get instant fair valuation for used Cisco switches, servers, UPS & business laptops!'],
  ['tip-ups-battery', 'Tech Tips', 'PRO TIP', '🔋 Tip: Double Your UPS Battery Life', 'SAVE POWER COSTS', 'teal', '/#contact', 'Quick tip for {company}: keep UPS units dust-free, ventilated & test runtime every 3 months to avoid sudden server shutdowns!'],
  ['tip-cctv-backup', 'Tech Tips', 'SECURITY TIP', '📷 Tip: Check CCTV Playback Weekly', 'STAY PROTECTED', 'cyan', '/#contact', 'Don’t wait for an incident to check recordings! Verify {company}’s NVR retention & green HDD status every Monday morning.'],
  ['tip-ransomware-safe', 'Tech Tips', 'CYBER TIP', '🔐 Tip: Enable 2FA & Offline Backups', 'STOP RANSOMWARE', 'red', '/#contact', 'Ransomware hits SMBs daily! Keep {company} safe with firewall rules, licensed antivirus, 2FA & an offline NAS backup.'],
  ['tip-surge-monsoon', 'Tech Tips', 'LAB TIP', '⚡ Tip: Save Switches From Power Surges', 'EARTH & SURGE', 'amber', '/#contact', '90% of dead PoE ports we repair come from poor earthing & spikes! Ask A.P. Enterprises about proper rack earthing & surge checks.']
];

const EXTRA_TEMPLATES = EXTRA_SPECS.map(([id, category, badge, title, highlight, pal, ctaPath, shortMsg]) => {
  const isWa = ctaPath.startsWith('https://wa.me/');
  const cleanTitle = title.replace(/^[^\w]+/, '').trim();
  return makeTpl(
    id, category, badge, title, highlight, pal,
    isWa ? 'Chat on WhatsApp' : ctaPath === '/rma.html' ? 'Open RMA Portal' : 'Request Callback',
    ctaPath,
    `${cleanTitle} — A.P. Enterprises`,
    `Hello {name},\n\n${shortMsg}\n\n• 24-Hour Standard Diagnosis SLA\n• Genuine Spare Parts & Service Warranty\n• Official GST Tax Invoice (07BXNPS0631Q2ZR)\n\nCall / WhatsApp us anytime: ${PHONE}`,
    `${title}\nHi {name}, ${shortMsg}\n📞 ${PHONE} | 🌐 ${SITE_URL}`
  );
});

// ── +200 More Combinatorial Industry & Seasonal Templates (Total = 340+!) ──
const INDUSTRIES = [
  ['Office', '🏢', 'corporate offices'],
  ['School', '🏫', 'schools & colleges'],
  ['Hotel', '🏨', 'hotels & resorts'],
  ['Hospital', '🏥', 'hospitals & clinics'],
  ['Factory', '🏭', 'factories & plants'],
  ['Warehouse', '📦', 'warehouses & logistics'],
  ['Retail', '🛍️', 'showrooms & retail stores'],
  ['Bank', '🏦', 'banks & NBFC branches'],
  ['Startup', '🚀', 'startups & coworking hubs'],
  ['Builder', '🏗️', 'builders & real-estate sites'],
  ['Restaurant', '🍽️', 'cafes & restaurants'],
  ['Clinic', '🩺', 'dental & diagnostic clinics']
];

const PACKS = [
  ['cctv-pack', 'CCTV & Security', 'CAMERA KIT', '4K IP CCTV Upgrade', 'COLORVU + MOBILE VIEW', 'cyan', '/#contact', (l) => `Upgrade security for ${l} ({company}) with Hikvision / CP Plus / Dahua 4K IP cameras, pure copper wiring & instant mobile live view.`],
  ['wifi-pack', 'Networking', 'MESH WIFI', 'High-Speed Wi-Fi Setup', 'ZERO DEAD ZONES', 'blue', '/#contact', (l) => `Eliminate Wi-Fi drops in ${l} ({company}) with Ubiquiti UniFi / Aruba / Omada ceiling APs & seamless roaming tuning.`],
  ['amc-pack', 'AMC & SLA', 'PRIORITY SLA', 'Annual IT & CCTV AMC', 'QUARTERLY VISITS', 'emerald', '/#contact', (l) => `Keep ${l} ({company}) running smoothly 365 days a year with preventive IT, switch, server & CCTV maintenance SLA.`],
  ['cisco-pack', 'Networking', 'LAB REPAIR', 'Cisco Switch & PoE Repair', 'SAVE UP TO 70%', 'cobalt', '/rma.html', (l) => `Dead Cisco/Aruba switches at ${l} ({company})? Save up to 70% vs new hardware with 24h chip-level diagnosis & GST invoice.`],
  ['laptop-pack', 'Laptop & Repair', 'SPEED BOOST', 'Laptop Repair & SSD Upgrade', '10× FASTER BOOT', 'indigo', '/rma.html', (l) => `Restore slow or dead laptops at ${l} ({company}) with BGA motherboard repair, batteries & blazing NVMe SSD upgrades.`],
  ['cabling-pack', 'Networking', 'STRUCTURED LAN', 'Fiber & CAT6 Cabling', 'LABELED & TESTED', 'teal', '/#contact', (l) => `Build rock-solid connectivity for ${l} ({company}) with neat CAT6/CAT6A cabling, optical fiber splicing & rack dressing.`],
  ['biometric-pack', 'CCTV & Security', 'ACCESS CONTROL', 'Biometric & Door Access', 'ESSL • ZKTECO', 'violet', '/#contact', (l) => `Automate attendance & restrict sensitive rooms at ${l} ({company}) with face recognition & EM-lock access control.`],
  ['ups-pack', 'Laptop & Repair', 'POWER BACKUP', 'Online UPS & Battery Care', 'APC • EATON', 'amber', '/#contact', (l) => `Prevent sudden shutdowns at ${l} ({company}) with UPS health audits, battery replacement & SMPS repairs.`],
  ['rental-pack', 'Rentals & B2B', 'FLEXIBLE RENT', 'IT Equipment Rentals', 'ZERO CAPEX', 'slate', '/#contact', (l) => `Scale ${l} ({company}) instantly with short- or long-term laptop, desktop, server, switch & CCTV rentals.`],
  ['offer-pack', 'Offer', 'SPECIAL DEAL', '15% Festive IT Savings', 'LIMITED TIME', 'red', '/#contact', (l) => `Exclusive 15% labor discount tailored for ${l} ({company}) — covering CCTV, Cisco repair, laptops & AMC renewals!`]
];

const GENERATED_IND = [];
for (const [indName, indEmoji, indDesc] of INDUSTRIES) {
  for (const [pkId, cat, badge, titleBase, hi, pal, path, fn] of PACKS) {
    const slug = `${pkId}-${indName.toLowerCase()}`;
    const fullTitle = `${indEmoji} ${indName}: ${titleBase}`;
    const body = fn(indDesc);
    GENERATED_IND.push(makeTpl(
      slug, cat, `${indName.toUpperCase()} • ${badge}`, fullTitle, hi, pal,
      path === '/rma.html' ? 'Book RMA Now' : 'Get Free Quote', path,
      `${indName} Special: ${titleBase} — A.P. Enterprises`,
      `Hello {name},\n\n${body}\n\n• 24-Hour Diagnosis SLA & On-Site Delhi NCR Visits\n• Genuine Parts & Service Warranty\n• Official GST Invoice (07BXNPS0631Q2ZR)\n\nCall/WhatsApp: ${PHONE}`,
      `${fullTitle}\nHi {name}, ${body}\n📞 ${PHONE} | 🌐 ${SITE_URL}`
    ));
  }
}

// ── 12 Monthly Checkups + 12 Brand Promos + 60 Quick Campaigns = +84 more! ──
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MONTHLY = MONTHS.map((mo, i) => makeTpl(
  `month-check-${mo.toLowerCase()}`, 'AMC & SLA', `${mo.toUpperCase().slice(0, 3)} UPDATE`,
  `📅 ${mo} IT & CCTV Care Alert`, `FREE CHECKLIST • ${mo.toUpperCase()}`,
  ['blue','pink','emerald','gold','amber','cyan','indigo','india','teal','violet','rose','red'][i],
  'Schedule Checkup', '/#contact',
  `${mo} IT & Surveillance Health Check for {company}`,
  `Hello {name},\n\nKick off ${mo} with zero IT surprises at {company}! Our monthly checklist covers switch uptime, PoE loads, NVR recording retention, UPS battery backup & firewall updates.\n\nBook an engineer visit or remote audit: ${PHONE}`,
  `📅 *${mo} IT Checkup!* Keep {company}'s networking, CCTV & UPS running smoothly with A.P. Enterprises.\n📞 ${PHONE}`,
  i === 11 ? 'christmas' : i === 0 ? 'newyear' : i === 2 ? 'holi' : i === 9 ? 'diwali' : 'tech'
));

const BRANDS = [
  ['Cisco', 'cobalt', 'switches, routers & Catalyst PoE units'],
  ['Hikvision', 'red', '4K IP cameras, ColorVu & NVR systems'],
  ['CP Plus', 'blue', 'DVR/NVR repairs, cameras & mobile view'],
  ['Dahua', 'cyan', 'smart surveillance, PTZ & NVR repairs'],
  ['Aruba', 'amber', 'managed switches & enterprise Wi-Fi APs'],
  ['Juniper', 'emerald', 'enterprise routers, EX switches & repair'],
  ['FortiGate', 'red', 'firewalls, VPN & license renewals'],
  ['Sophos', 'indigo', 'XGS firewalls, security & renewals'],
  ['Ubiquiti UniFi', 'cyan', 'ceiling APs, mesh Wi-Fi & controllers'],
  ['TP-Link Omada', 'teal', 'budget business Wi-Fi & PoE switches'],
  ['D-Link', 'blue', 'CAT6 cabling, switches & office routers'],
  ['MikroTik', 'slate', 'ISP routing, load balancing & failover'],
  ['Dell PowerEdge', 'blue', 'servers, RAID, PSU & motherboard repair'],
  ['HPE ProLiant', 'emerald', 'enterprise servers, spares & AMC'],
  ['Lenovo', 'red', 'ThinkPad laptops, desktops & servers'],
  ['Synology NAS', 'slate', 'automated office backup & RAID storage'],
  ['APC / Eaton', 'amber', 'online UPS, batteries & surge protection'],
  ['eSSL / ZKTeco', 'violet', 'biometric attendance & access locks']
];
const BRAND_TPLS = [];
for (const [brand, pal, desc] of BRANDS) {
  const bSlug = brand.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  BRAND_TPLS.push(makeTpl(
    `brand-repair-${bSlug}`, 'Networking', 'LAB SPECIALIST',
    `🔧 ${brand} Service & Repair`, `GENUINE ${brand.toUpperCase()} CARE`, pal,
    'Book Service', '/rma.html',
    `${brand} Repair & Support for {company} — A.P. Enterprises`,
    `Hello {name},\n\nNeed fast, reliable service for ${brand} (${desc})? A.P. Enterprises (Nehru Place) delivers chip-level repair, certified spares, 24h diagnosis & GST billing for {company}!\n\nCall/WhatsApp: ${PHONE}`,
    `🔧 *${brand} Service & Repair!* Reliable chip-level care for ${desc} at A.P. Enterprises.\n📞 ${PHONE}`
  ));
  BRAND_TPLS.push(makeTpl(
    `brand-supply-${bSlug}`, 'Offer', 'BEST QUOTE',
    `🏷️ ${brand} Best Corporate Quote`, `OFFICIAL GST INVOICE`, pal,
    'Request Quote', '/#contact',
    `Special ${brand} Pricing for {company} — A.P. Enterprises`,
    `Hello {name},\n\nLooking to buy or upgrade ${brand} (${desc})? Get competitive corporate pricing, genuine warranty & official GST invoice (07BXNPS0631Q2ZR) for {company}!\n\nSend quantity on WhatsApp: ${PHONE}`,
    `🏷️ *Best ${brand} Quote!* Sharp corporate pricing + GST bill for ${desc} at A.P. Enterprises.\n📞 ${PHONE}`
  ));
}

// ── 12 Regional & City Campaign Templates (Delhi NCR + Pan-India) ──
const CITIES = ['Delhi', 'Noida', 'Gurgaon', 'Ghaziabad', 'Faridabad', 'Greater Noida', 'Mumbai', 'Bengaluru', 'Pune', 'Hyderabad', 'Jaipur', 'Lucknow'];
const CITY_TPLS = CITIES.map((city, i) => makeTpl(
  `city-rma-${city.toLowerCase().replace(/\s+/g, '-')}`, 'Rentals & B2B', `${city.toUpperCase()} SERVICE`,
  `📍 ${city} Fast IT & RMA Desk`, i < 6 ? 'SAME-DAY ON-SITE NCR' : 'INSURED COURIER RMA',
  ['blue','cyan','emerald','violet','teal','indigo','cobalt','amber','pink','rose','slate','gold'][i],
  'Book Pickup / Visit', '/#contact',
  `${city} IT Repair, CCTV & Networking Support — A.P. Enterprises`,
  `Hello {name},\n\nServing ${city} businesses with ${i < 6 ? 'fast on-site engineer visits, CCTV/Wi-Fi installations & pickup/drop' : 'insured Pan-India courier RMA shipping & live online tracking'} for {company}!\n\nBook instantly: ${PHONE}`,
  `📍 *${city} IT & RMA Desk!* Fast support for Cisco, CCTV, laptops & AMC from A.P. Enterprises.\n📞 ${PHONE}`
));

// ── 12 Quick Follow-up / Hindi / Hinglish Direct Templates ──
const HINGLISH_TPLS = [
  ['hi-thanks-visit', 'Welcome', 'HINDI WELCOME', '🙏 मिलने के लिए धन्यवाद (Hindi)', 'आपका भरोसा हमारी ताकत', 'blue', '/#contact', 'नमस्ते {name} जी, A.P. Enterprises में आने/संपर्क करने के लिए धन्यवाद! {company} की हर IT, Cisco, CCTV या रिपेयर ज़रूरत पर हमें कॉल करें।'],
  ['hi-diwali-wish', 'Festival', 'शुभ दीपावली', '🪔 दीपावली की हार्दिक शुभकामनाएँ', 'FESTIVE OFFERS LIVE', 'gold', '/#contact', 'नमस्ते {name} जी, आपको और {company} परिवार को दीपावली की ढेरों शुभकामनाएँ! CCTV, AMC व रिपेयर पर खास फेस्टिव ऑफर।'],
  ['hi-holi-wish', 'Festival', 'शुभ होली', '🎨 होली की रंगारंग शुभकामनाएँ', 'रंग और उमंग', 'pink', '/#contact', 'नमस्ते {name} जी, आपको और {company} को होली की हार्दिक शुभकामनाएँ! A.P. Enterprises की तरफ़ से ढेरों खुशियाँ।'],
  ['hi-newyear-wish', 'Festival', 'नव वर्ष मंगलमय', '🎉 नए साल की शुभकामनाएँ (Hindi)', 'उन्नति और सुरक्षा', 'indigo', '/#contact', 'नमस्ते {name} जी, नए साल की ढेर सारी शुभकामनाएँ! {company} के लिए इस वर्ष 100% IT अपटाइम और सुरक्षा की कामना।'],
  ['hi-offer-15', 'Offer', 'खास छूट', '🔥 15% रिपेयर छूट (Hindi)', 'सीमित समय ऑफर', 'red', '/rma.html', 'नमस्ते {name} जी, {company} के लिए खास ऑफर — Cisco, CCTV/DVR और Laptop रिपेयर लेबर पर 15% की सीधी छूट!'],
  ['hi-amc-remind', 'AMC & SLA', 'AMC रिमाइंडर', '🛡️ AMC रिन्यूअल याद दिलाना (Hindi)', 'ज़ीरो डाउनटाइम', 'emerald', '/#contact', 'नमस्ते {name} जी, {company} का IT/CCTV AMC रिन्यूअल समय पास है। बिना रुकावट सपोर्ट के लिए आज ही बात करें!'],
  ['hi-rma-ready', 'RMA Updates', 'डिवाइस तैयार', '🎉 आपका डिवाइस तैयार है (Hindi)', 'पिकअप / डिस्पैच', 'emerald', '/rma.html', 'नमस्ते {name} जी, खुशखबरी! {company} का डिवाइस ठीक होकर QC पास हो चुका है और पिकअप के लिए तैयार है।'],
  ['hi-pay-remind', 'Payment & GST', 'पेमेंट रिमाइंडर', '💳 इनवॉइस पेमेंट रिमाइंडर (Hindi)', 'UPI / NEFT उपलब्ध', 'amber', '/#contact', 'नमस्ते {name} जी, {company} का GST बिल पेंडिंग है। कृपया UPI / NEFT से भुगतान करके स्क्रीनशॉट भेजें — धन्यवाद!'],
  ['hi-cctv-check', 'CCTV & Security', 'CCTV चेकअप', '📷 CCTV रिकॉर्डिंग चेक करें (Hindi)', 'सुरक्षा पहले', 'cyan', '/#contact', 'नमस्ते {name} जी, कृपया {company} के CCTV की रिकॉर्डिंग व हार्ड डिस्क हेल्थ चेक करवा लें — कॉल करें: +91 98913 75767'],
  ['hi-review-ask', 'Feedback', 'रिव्यू रिक्वेस्ट', '⭐ 5-स्टार रिव्यू अनुरोध (Hindi)', 'आपका साथ', 'gold', '/#contact', 'नमस्ते {name} जी, अगर हमारी सर्विस पसंद आई हो तो कृपया 1 मिनट निकालकर 5-स्टार रिव्यू दें — बहुत धन्यवाद!'],
  ['hi-eid-wish', 'Festival', 'ईद मुबारक', '🌙 ईद मुबारक (Hindi)', 'अमन और खुशहाली', 'teal', '/#contact', 'ईद मुबारक {name} जी! आपको और {company} को ढेरों खुशियाँ, शांति व तरक्की की शुभकामनाएँ।'],
  ['hi-xmas-wish', 'Festival', 'मैरी क्रिसमस', '🎄 क्रिसमस शुभकामनाएँ (Hindi)', 'ईयर-एंड ऑफर', 'red', '/#contact', 'मैरी क्रिसमस {name} जी! आपको और {company} को क्रिसमस की ढेर सारी शुभकामनाएँ व ईयर-एंड IT डील्स!']
].map(([id, category, badge, title, highlight, pal, path, msg]) => makeTpl(
  id, category, badge, title, highlight, pal,
  path === '/rma.html' ? 'Open RMA Portal' : 'WhatsApp / Call', path,
  `${title.replace(/^[^\w\u0900-\u097F]+/, '').trim()} — A.P. Enterprises`,
  `${msg}\n\n• 24h Diagnosis SLA  •  GST Bill (07BXNPS0631Q2ZR)\n• Call/WhatsApp: ${PHONE}`,
  `${title}\n${msg}\n📞 ${PHONE}`
));

const SHARE_TEMPLATES = [
  ...CORE_TEMPLATES,
  ...EXTRA_TEMPLATES,
  ...GENERATED_IND,
  ...MONTHLY,
  ...BRAND_TPLS,
  ...CITY_TPLS,
  ...HINGLISH_TPLS
];

function applyTemplateTokens(str, client = {}) {
  const safeName = String(client.name || 'Valued Client').trim() || 'Valued Client';
  const safeCompany = String(client.company || 'your organization').trim() || 'your organization';
  return String(str || '')
    .replace(/\{name\}/gi, safeName)
    .replace(/\{company\}/gi, safeCompany);
}

function safeCssBg(val, fallback) {
  const s = String(val || '').trim();
  if (!s) return fallback;
  return s.replace(/"/g, "'");
}

function renderBrandedEmailHtml(opts = {}) {
  const badge = opts.badge || 'A.P. ENTERPRISES';
  const headline = opts.headline || opts.title || 'A.P. Enterprises';
  const highlight = opts.highlight || opts.subtitle || '24h Diagnosis SLA  •  GST Invoice';
  const accent = opts.accent || opts.accentFrom || '#0284c7';
  const solidBg = opts.accent2 || '#0f172a';
  const gradCss = safeCssBg(
    opts.gradCss || (opts.accentFrom && opts.accentTo
      ? `linear-gradient(135deg,${opts.accentFrom} 0%,${opts.accentTo} 100%)`
      : 'linear-gradient(135deg,#0f172a 0%,#0369a1 100%)'),
    'linear-gradient(135deg,#0f172a 0%,#0369a1 100%)'
  );
  const headerBg = safeCssBg(opts.bgCss ? opts.bgCss : gradCss, gradCss);
  const ctaLabel = opts.ctaLabel || 'Open Portal';
  const ctaUrl = opts.ctaUrl || `${SITE_URL}/rma.html`;

  let innerHtml = '';
  if (Array.isArray(opts.paragraphs) && opts.paragraphs.length) {
    const greet = opts.greeting ? `<p style="margin:0 0 12px;font-size:15.5px;font-weight:bold;color:#0f172a;">${escHtml(opts.greeting)}</p>` : '';
    innerHtml = greet + opts.paragraphs.map((p) => {
      const s = String(p || '');
      if (s.trim().startsWith('<div')) return s;
      return `<p style="margin:0 0 13px;font-size:14.5px;line-height:1.7;color:#1e293b;">${escHtml(s)}</p>`;
    }).join('');
  } else {
    const lines = String(opts.bodyText || '').split(/\n/);
    const chunks = [];
    for (const raw of lines) {
      const line = raw.trim();
      if (!line) { chunks.push('<div style="height:8px;"></div>'); continue; }
      if (/^[•✓✔\-]\s*/.test(line)) {
        const clean = line.replace(/^[•✓✔\-]\s*/, '');
        chunks.push(`<div style="margin:0 0 8px;padding:9px 12px;border-radius:10px;background:#f8fafc;border:1px solid #e2e8f0;font-size:13.8px;line-height:1.5;color:#0f172a;"><span style="display:inline-block;width:20px;height:20px;line-height:20px;text-align:center;border-radius:50%;background:${escHtml(accent)};color:#ffffff;font-weight:bold;font-size:11px;margin-right:8px;">✓</span>${escHtml(clean)}</div>`);
      } else {
        chunks.push(`<p style="margin:0 0 10px;font-size:14.5px;line-height:1.68;color:#1e293b;">${escHtml(line)}</p>`);
      }
    }
    innerHtml = chunks.join('');
  }

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<style>
  @keyframes apCardUp { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }
  @keyframes apPulseGlow { 0%,100% { box-shadow: 0 0 0 0 rgba(255,255,255,0.28); } 50% { box-shadow: 0 0 18px 2px rgba(255,255,255,0.26); } }
  @keyframes apShimmer { 0% { background-position: -200% 0; } 100% { background-position: 200% 0; } }
  .ap-em-wrap { animation: apCardUp .42s cubic-bezier(.16,1,.3,1); }
  .ap-em-badge { animation: apPulseGlow 2.8s ease-in-out infinite; }
  .ap-em-ribbon {
    background-size: 200% 100% !important;
    animation: apShimmer 6s linear infinite;
  }
  .ap-em-cta:hover { opacity: .92; transform: translateY(-1px); }
</style>
</head>
<body style="margin:0;padding:18px 10px;background:#e2e8f0;font-family:'Segoe UI',Roboto,Arial,Helvetica,sans-serif;color:#0f172a;">
  <table role="presentation" class="ap-em-wrap" cellpadding="0" cellspacing="0" width="100%" style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:20px;overflow:hidden;border:1px solid #cbd5e1;box-shadow:0 18px 42px rgba(15,23,42,0.16);">
    <tr>
      <td style="background-color:${escHtml(solidBg)};background:${headerBg};background-size:cover,cover;background-position:right center,center;background-repeat:no-repeat;padding:28px 26px 24px;color:#ffffff;border-bottom:1px solid rgba(255,255,255,0.14);">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
          <tr>
            <td style="vertical-align:middle;width:72px;">
              <img src="${LOGO_URL}" alt="AP" width="60" height="60" style="display:block;border-radius:50%;background:#ffffff;padding:3px;border:3px solid rgba(255,255,255,0.92);box-shadow:0 8px 22px rgba(0,0,0,0.35);">
            </td>
            <td style="vertical-align:middle;padding-left:12px;">
              <span class="ap-em-badge" style="display:inline-block;background:rgba(0,0,0,0.32);border:1px solid rgba(255,255,255,0.5);color:#ffffff;font-size:10px;font-weight:bold;letter-spacing:1.4px;padding:4px 11px;border-radius:999px;text-transform:uppercase;">${escHtml(badge)}</span>
              <h1 style="margin:8px 0 3px;font-size:24px;font-weight:900;line-height:1.18;color:#ffffff;text-shadow:0 2px 12px rgba(0,0,0,0.48);">${escHtml(headline)}</h1>
              <p style="margin:0;font-size:12px;font-weight:600;color:rgba(255,255,255,0.94);text-shadow:0 1px 6px rgba(0,0,0,0.4);">A.P. Enterprises &bull; Nehru Place, New Delhi &bull; Since 2016</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
    <tr>
      <td class="ap-em-ribbon" style="background-color:${escHtml(accent)};background-image:linear-gradient(90deg,${escHtml(accent)} 0%,rgba(255,255,255,0.22) 50%,${escHtml(accent)} 100%);padding:10px 26px;text-align:center;font-size:12px;font-weight:800;letter-spacing:1.1px;color:#ffffff;text-transform:uppercase;text-shadow:0 1px 3px rgba(0,0,0,0.32);">
        ✨ ${escHtml(highlight)} ✨
      </td>
    </tr>
    <tr>
      <td style="padding:24px 26px 12px;background:#ffffff;">${innerHtml}</td>
    </tr>
    <tr>
      <td style="padding:8px 26px 22px;background:#ffffff;">
        <table role="presentation" cellpadding="0" cellspacing="0">
          <tr>
            <td style="padding-right:10px;padding-bottom:8px;">
              <a class="ap-em-cta" href="${escHtml(ctaUrl)}" style="display:inline-block;background:${escHtml(accent)};color:#ffffff;text-decoration:none;font-size:13.5px;font-weight:bold;padding:12px 22px;border-radius:11px;box-shadow:0 6px 16px rgba(15,23,42,0.18);transition:all .2s;">${escHtml(ctaLabel)} →</a>
            </td>
            <td style="padding-bottom:8px;">
              <a class="ap-em-cta" href="https://wa.me/919891375767" style="display:inline-block;background:#16a34a;color:#ffffff;text-decoration:none;font-size:13.5px;font-weight:bold;padding:12px 20px;border-radius:11px;box-shadow:0 6px 16px rgba(22,163,74,0.25);transition:all .2s;">💬 WhatsApp Now</a>
            </td>
          </tr>
        </table>
      </td>
    </tr>
    <tr>
      <td style="padding:0 26px 22px;background:#ffffff;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:linear-gradient(135deg,#f8fafc 0%,#eef2ff 100%);border:1px solid #cbd5e1;border-radius:14px;">
          <tr>
            <td align="center" width="33%" style="padding:12px 6px;border-right:1px solid #e2e8f0;">
              <div style="font-size:14px;font-weight:900;color:#0f172a;">🛡️ Est. 2016</div>
              <div style="font-size:10.5px;color:#475569;font-weight:600;">Trusted IT Lab</div>
            </td>
            <td align="center" width="34%" style="padding:12px 6px;border-right:1px solid #e2e8f0;">
              <div style="font-size:14px;font-weight:900;color:#0f172a;">⚡ 24h SLA</div>
              <div style="font-size:10.5px;color:#475569;font-weight:600;">100K+ Clients</div>
            </td>
            <td align="center" width="33%" style="padding:12px 6px;">
              <div style="font-size:14px;font-weight:900;color:#0f172a;">🧾 GST Bill</div>
              <div style="font-size:10.5px;color:#475569;font-weight:600;">07BXNPS0631Q2ZR</div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
    <tr>
      <td style="background:#0f172a;padding:18px 26px;color:#cbd5e1;font-size:11.5px;line-height:1.6;text-align:center;">
        <strong style="color:#ffffff;font-size:12.5px;">A.P. Enterprises</strong> &bull; ${escHtml(ADDRESS)}<br>
        📞 <a href="tel:+919891375767" style="color:#38bdf8;text-decoration:none;font-weight:bold;">${escHtml(PHONE)}</a> &bull;
        🌐 <a href="${SITE_URL}" style="color:#38bdf8;text-decoration:none;font-weight:bold;">Visit Website</a> &bull;
        Mon–Sat, 9 AM – 7 PM
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function renderRichEmailHtml(template, client = {}, customSubject = '', customBody = '') {
  const tpl = template || SHARE_TEMPLATES[0];
  const headline = applyTemplateTokens(customSubject || tpl.subject || tpl.title, client);
  const bodyText = applyTemplateTokens(customBody || tpl.body, client);
  return renderBrandedEmailHtml({
    badge: tpl.badge || tpl.category || 'A.P. ENTERPRISES',
    headline: tpl.title ? tpl.title.replace(/^[^\w\u0900-\u097F]+/, '').trim() : headline,
    highlight: tpl.highlight || '24h Diagnosis SLA  •  GST Invoice',
    accent: tpl.accent || '#0284c7',
    accent2: tpl.accent2 || '#0f172a',
    gradCss: tpl.gradCss || 'linear-gradient(135deg,#0f172a 0%,#0369a1 100%)',
    bgCss: tpl.bgCss || '',
    bodyText,
    ctaLabel: tpl.ctaLabel || 'Open Portal',
    ctaUrl: tpl.ctaUrl || `${SITE_URL}/rma.html`
  });
}

module.exports = {
  SHARE_TEMPLATES,
  applyTemplateTokens,
  renderBrandedEmailHtml,
  renderRichEmailHtml,
  SITE_URL,
  PHONE,
  ADDRESS,
  LOGO_URL
};

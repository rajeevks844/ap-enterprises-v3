const SITE_URL = process.env.PUBLIC_SITE_URL || 'http://20.120.217.221';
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

const SHARE_TEMPLATES = [
  {
    id: 'thank-you-visit',
    category: 'Welcome',
    badge: 'WELCOME & THANKS',
    title: '🙏 Thank You for Visiting',
    highlight: '24h Diagnosis SLA  •  GST Invoice',
    accent: '#0284c7',
    accent2: '#0f172a',
    gradCss: 'linear-gradient(135deg,#0f172a 0%,#0369a1 100%)',
    ctaLabel: 'Open Live RMA Portal',
    ctaUrl: `${SITE_URL}/rma.html`,
    subject: 'Thank you for visiting A.P. Enterprises, {name}!',
    body: `Hello {name},\n\nThank you for visiting A.P. Enterprises! It was a pleasure assisting {company}.\n\nFor Cisco switch/router repair, CCTV & NVR systems, server/laptop chip-level service, IT rentals, or AMC/CAMC contracts — our certified team is always ready with 24-hour diagnosis and official GST invoices.`,
    whatsappText: `🙏 Hello {name}! Thank you for visiting *A.P. Enterprises* ({company}). For any Cisco networking, CCTV, server/laptop repair, IT rental, or AMC support — call/WhatsApp us anytime: ${PHONE}.\n🌐 ${SITE_URL}`
  },
  {
    id: 'special-repair-offer',
    category: 'Offer',
    badge: 'LIMITED TIME OFFER',
    title: '🔥 Special 15% Repair Offer',
    highlight: 'FLAT 15% OFF REPAIR LABOR',
    accent: '#dc2626',
    accent2: '#7f1d1d',
    gradCss: 'linear-gradient(135deg,#7f1d1d 0%,#dc2626 100%)',
    ctaLabel: 'Claim 15% OFF Now',
    ctaUrl: `${SITE_URL}/rma.html`,
    subject: 'Exclusive 15% OFF on IT & Networking Repair — A.P. Enterprises',
    body: `Hello {name},\n\nExclusive client savings for {company}!\n\nGet FLAT 15% OFF on repair labor & diagnostics for:\n• Cisco / Aruba / D-Link Switch & Router Repair\n• Hikvision / CP Plus / Dahua CCTV, DVR & NVR Service\n• Server, Desktop & Laptop Chip-Level Repair\n\nIncludes 24-hour diagnosis SLA, genuine parts & official GST invoice.`,
    whatsappText: `🔥 *Special Client Offer — 15% OFF!* Hello {name}, A.P. Enterprises is offering 15% OFF on repair labor for Cisco switches/routers, CCTV/NVR & servers/laptops! 24h diagnosis + GST bill.\nBook: ${SITE_URL}/rma.html\n📞 ${PHONE}`
  },
  {
    id: 'diwali-offer',
    category: 'Festival',
    badge: 'FESTIVE GREETINGS',
    title: '🪔 Diwali Greetings & Offer',
    highlight: 'HAPPY DIWALI • FESTIVE IT DEALS',
    accent: '#d97706',
    accent2: '#78350f',
    gradCss: 'linear-gradient(135deg,#451a03 0%,#b45309 55%,#f59e0b 100%)',
    ctaLabel: 'View Festive Deals',
    ctaUrl: `${SITE_URL}/#contact`,
    subject: 'Happy Diwali from A.P. Enterprises! Festive IT & CCTV Offer Inside',
    body: `Dear {name},\n\nWishing you and everyone at {company} a very Happy & Prosperous Diwali! 🪔✨\n\nCelebrate with our Festive Tech Upgrades:\n• Special festive pricing on 4K CCTV & IP Camera Kits\n• Free preventive checkup with every new AMC/CAMC signup\n• Priority express RMA diagnosis for corporate partners\n\nMay your business shine brighter every year!`,
    whatsappText: `🪔 *Happy Diwali {name}!* Warm wishes from *A.P. Enterprises* to you & {company}. Enjoy festive deals on CCTV kits, networking repairs & AMC/CAMC plans!\n🌐 ${SITE_URL} | 📞 ${PHONE}`
  },
  {
    id: 'holi-greetings',
    category: 'Festival',
    badge: 'COLORFUL WISHES',
    title: '🎨 Holi Wishes & AMC Deal',
    highlight: 'HAPPY HOLI • SPECIAL AMC SAVINGS',
    accent: '#db2777',
    accent2: '#0f766e',
    gradCss: 'linear-gradient(135deg,#831843 0%,#db2777 55%,#0d9488 100%)',
    ctaLabel: 'Grab Holi AMC Deal',
    ctaUrl: `${SITE_URL}/#contact`,
    subject: 'Happy Holi from A.P. Enterprises — Festive Greetings & IT Deals!',
    body: `Dear {name},\n\nWishing you and your team at {company} a colorful, joyful, and safe Holi! 🎨✨\n\nKeep your IT infrastructure running bright and worry-free this season — ask about our discounted corporate AMC/CAMC packages, networking repairs, and CCTV upgrades across Delhi NCR.`,
    whatsappText: `🎨 *Happy Holi {name}!* Colorful wishes from *A.P. Enterprises* to {company}. Protect your office IT & CCTV with special Holi AMC deals across Delhi NCR!\n📞 ${PHONE} | ${SITE_URL}`
  },
  {
    id: 'new-year-checkup',
    category: 'Festival',
    badge: 'NEW YEAR SPECIAL',
    title: '🎉 Happy New Year & Checkup',
    highlight: 'FREE IT & CCTV HEALTH CHECK',
    accent: '#4f46e5',
    accent2: '#0f172a',
    gradCss: 'linear-gradient(135deg,#0f172a 0%,#312e81 55%,#4f46e5 100%)',
    ctaLabel: 'Book Free IT Audit',
    ctaUrl: `${SITE_URL}/#contact`,
    subject: 'Happy New Year from A.P. Enterprises! Free IT Health Consultation',
    body: `Dear {name},\n\nWishing you and {company} a successful, secure, and high-uptime New Year! 🎉\n\nStart strong with a FREE IT & CCTV Health Consultation covering:\n• Core Switches, Routers & PoE Load Audit\n• CCTV Recording & Surveillance HDD Health Check\n• UPS, Server & Annual AMC Planning`,
    whatsappText: `🎉 *Happy New Year {name}!* Wishing {company} a high-uptime year ahead! Claim a FREE IT & CCTV Health Consultation from *A.P. Enterprises*.\nBook: ${SITE_URL}/#contact | 📞 ${PHONE}`
  },
  {
    id: 'national-day-offer',
    category: 'Festival',
    badge: 'CORPORATE SALUTE',
    title: '🇮🇳 Republic / Independence Day',
    highlight: 'SPECIAL CORPORATE SAVINGS',
    accent: '#ea580c',
    accent2: '#15803d',
    gradCss: 'linear-gradient(135deg,#ea580c 0%,#1e293b 50%,#15803d 100%)',
    ctaLabel: 'Request Corporate Quote',
    ctaUrl: `${SITE_URL}/#contact`,
    subject: 'Warm Wishes & Corporate IT Savings — A.P. Enterprises',
    body: `Dear {name},\n\nProud festive greetings to you and {company} from all of us at A.P. Enterprises! 🇮🇳\n\nAvail special corporate savings on:\n• Enterprise Networking Hardware & Repair\n• IT Equipment Rentals (Laptops, Servers, Switches)\n• Comprehensive AMC/CAMC Contracts across Delhi NCR`,
    whatsappText: `🇮🇳 Warm greetings to {name} & {company} from *A.P. Enterprises*! Special corporate savings on IT Rentals, Networking Repair & AMC/CAMC.\n🌐 ${SITE_URL} | 📞 ${PHONE}`
  },
  {
    id: 'cctv-upgrade-offer',
    category: 'Offer',
    badge: 'SECURITY UPGRADE',
    title: '📷 CCTV Security Upgrade Offer',
    highlight: '4K IP CAMERAS + MOBILE LIVE VIEW',
    accent: '#0891b2',
    accent2: '#0f172a',
    gradCss: 'linear-gradient(135deg,#083344 0%,#0891b2 100%)',
    ctaLabel: 'Get CCTV Quote',
    ctaUrl: `${SITE_URL}/#contact`,
    subject: 'Upgrade to 4K IP CCTV Surveillance — Special Quote for {company}',
    body: `Hello {name},\n\nUpgrade {company} to crystal-clear 4K IP Cameras & Smart NVRs with instant mobile live view and full-color night vision.\n\nWe handle Hikvision, CP Plus & Dahua:\n• New Installation & Pure Copper Cabling\n• DVR/NVR Repair & HDD Recovery\n• Annual Surveillance AMC across Delhi NCR`,
    whatsappText: `📷 *Upgrade to 4K IP CCTV!* Hi {name}, secure {company} with Hikvision/CP Plus/Dahua installation, NVR repair & mobile live view from *A.P. Enterprises*.\nQuote: ${SITE_URL}/#contact | 📞 ${PHONE}`
  },
  {
    id: 'cisco-networking-promo',
    category: 'Offer',
    badge: 'LAB REPAIR PROMO',
    title: '🌐 Cisco Switch Repair Promo',
    highlight: 'SAVE UP TO 70% VS REPLACEMENT',
    accent: '#2563eb',
    accent2: '#020617',
    gradCss: 'linear-gradient(135deg,#020617 0%,#1d4ed8 100%)',
    ctaLabel: 'Book Cisco RMA Now',
    ctaUrl: `${SITE_URL}/rma.html`,
    subject: 'Save up to 70% vs Replacement — Cisco & PoE Switch Repair',
    body: `Hello {name},\n\nDon't replace expensive dead switches! At A.P. Enterprises (Nehru Place), our lab repairs Cisco, Juniper, Aruba, D-Link & Netgear switches/routers at chip level — saving {company} up to 70% vs new hardware.\n\n• Dead PoE port & PHY IC repair\n• Power supply & motherboard restoration\n• 24-hour diagnosis + warranty + GST invoice`,
    whatsappText: `🌐 *Save up to 70% on Cisco Repair!* Hi {name}, dead Cisco/Aruba/PoE switch or router? Get chip-level lab repair with 24h diagnosis & GST bill at *A.P. Enterprises*.\nRMA: ${SITE_URL}/rma.html | 📞 ${PHONE}`
  },
  {
    id: 'amc-renewal',
    category: 'Service',
    badge: 'ENTERPRISE AMC',
    title: '🛡️ AMC / CAMC Renewal Reminder',
    highlight: 'ZERO-DOWNTIME PRIORITY SLA',
    accent: '#059669',
    accent2: '#064e3b',
    gradCss: 'linear-gradient(135deg,#064e3b 0%,#059669 100%)',
    ctaLabel: 'Renew AMC / Get Proposal',
    ctaUrl: `${SITE_URL}/#contact`,
    subject: 'Keep Zero Downtime — AMC / CAMC Plans for {company}',
    body: `Hello {name},\n\nKeep {company}'s offices running smoothly with an A.P. Enterprises AMC or Comprehensive AMC (CAMC) contract across Delhi NCR.\n\nIncluded benefits:\n• Quarterly preventive maintenance visits\n• Priority on-site engineer dispatch\n• Standby replacement support under CAMC\n• Transparent GST billing`,
    whatsappText: `🛡️ *Zero-Downtime AMC/CAMC!* Hello {name}, protect {company}'s networking, servers & CCTV across Delhi NCR with priority SLA & standby support from *A.P. Enterprises*.\n📞 ${PHONE} | ${SITE_URL}`
  },
  {
    id: 'rma-express-update',
    category: 'Service',
    badge: 'APP & PORTAL LIVE',
    title: '⚡ 24h Express RMA & Portal Alert',
    highlight: 'INSTALLABLE ANDROID & iOS APP',
    accent: '#7c3aed',
    accent2: '#0f172a',
    gradCss: 'linear-gradient(135deg,#1e1b4b 0%,#7c3aed 100%)',
    ctaLabel: 'Open RMA App Portal',
    ctaUrl: `${SITE_URL}/rma.html`,
    subject: 'Track Your Repairs Live 24/7 — A.P. Enterprises RMA Portal',
    body: `Hello {name},\n\nOur upgraded A.P. Enterprises RMA Portal is now faster and installable right on Android & iPhone!\n\nWith your account ({company}), you can:\n• Register repair tickets in under 60 seconds\n• Track live stages (Received → Diagnosed → Ready → Delivered)\n• Download official GST invoices anytime`,
    whatsappText: `⚡ *Track Repairs Live 24/7!* Hello {name}, use the new *A.P. Enterprises* RMA Portal (also works as an Android/iOS app!) to register repairs & download GST bills.\n📲 ${SITE_URL}/rma.html | 📞 ${PHONE}`
  }
];

function applyTemplateTokens(str, client = {}) {
  const safeName = String(client.name || 'Valued Client').trim() || 'Valued Client';
  const safeCompany = String(client.company || 'your organization').trim() || 'your organization';
  return String(str || '')
    .replace(/\{name\}/gi, safeName)
    .replace(/\{company\}/gi, safeCompany);
}

function renderBrandedEmailHtml({
  badge = 'A.P. ENTERPRISES',
  headline = 'A.P. Enterprises',
  highlight = '24h Diagnosis SLA  •  GST Invoice',
  accent = '#0284c7',
  gradCss = 'linear-gradient(135deg,#0f172a 0%,#0369a1 100%)',
  bodyText = '',
  ctaLabel = 'Open Portal',
  ctaUrl = `${SITE_URL}/rma.html`
}) {
  const formattedBody = escHtml(bodyText)
    .replace(/\n\n+/g, '</p><p style="margin:0 0 13px;font-size:14.5px;line-height:1.68;color:#1e293b;">')
    .replace(/\n•\s*/g, '<br><span style="color:' + escHtml(accent) + ';font-weight:900;">✓</span> ')
    .replace(/^•\s*/g, '<span style="color:' + escHtml(accent) + ';font-weight:900;">✓</span> ')
    .replace(/\n/g, '<br>');

  return `<!DOCTYPE html>
<html>
<body style="margin:0;padding:18px 10px;background:#eef2f7;font-family:Arial,Helvetica,sans-serif;color:#0f172a;">
  <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:18px;overflow:hidden;border:1px solid #cbd5e1;box-shadow:0 12px 32px rgba(15,23,42,0.10);">
    <tr>
      <td style="background:${gradCss};padding:26px 26px 22px;color:#ffffff;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
          <tr>
            <td style="vertical-align:middle;width:68px;">
              <img src="${LOGO_URL}" alt="AP" width="56" height="56" style="display:block;border-radius:50%;background:#ffffff;padding:3px;border:2px solid rgba(255,255,255,0.85);">
            </td>
            <td style="vertical-align:middle;padding-left:10px;">
              <span style="display:inline-block;background:rgba(255,255,255,0.18);border:1px solid rgba(255,255,255,0.35);color:#ffffff;font-size:10px;font-weight:bold;letter-spacing:1.2px;padding:3px 9px;border-radius:999px;text-transform:uppercase;">${escHtml(badge)}</span>
              <h1 style="margin:7px 0 2px;font-size:22px;line-height:1.2;color:#ffffff;">${escHtml(headline)}</h1>
              <p style="margin:0;font-size:12px;color:rgba(255,255,255,0.85);">A.P. Enterprises &bull; Nehru Place, New Delhi</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
    <tr>
      <td style="background:${escHtml(accent)};padding:9px 26px;text-align:center;font-size:12px;font-weight:bold;letter-spacing:0.9px;color:#ffffff;text-transform:uppercase;">
        ${escHtml(highlight)}
      </td>
    </tr>
    <tr>
      <td style="padding:24px 26px 10px;">
        <p style="margin:0 0 13px;font-size:14.5px;line-height:1.68;color:#1e293b;">${formattedBody}</p>
      </td>
    </tr>
    <tr>
      <td style="padding:6px 26px 20px;">
        <table role="presentation" cellpadding="0" cellspacing="0">
          <tr>
            <td style="padding-right:10px;padding-bottom:8px;">
              <a href="${escHtml(ctaUrl)}" style="display:inline-block;background:${escHtml(accent)};color:#ffffff;text-decoration:none;font-size:13.5px;font-weight:bold;padding:12px 20px;border-radius:10px;">${escHtml(ctaLabel)} →</a>
            </td>
            <td style="padding-bottom:8px;">
              <a href="https://wa.me/919891375767" style="display:inline-block;background:#16a34a;color:#ffffff;text-decoration:none;font-size:13.5px;font-weight:bold;padding:12px 18px;border-radius:10px;">💬 WhatsApp Now</a>
            </td>
          </tr>
        </table>
      </td>
    </tr>
    <tr>
      <td style="padding:0 26px 20px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;">
          <tr>
            <td align="center" width="33%" style="padding:11px 6px;border-right:1px solid #e2e8f0;">
              <div style="font-size:14px;font-weight:bold;color:#0f172a;">Est. 2016</div>
              <div style="font-size:10.5px;color:#64748b;">Trusted Lab</div>
            </td>
            <td align="center" width="34%" style="padding:11px 6px;border-right:1px solid #e2e8f0;">
              <div style="font-size:14px;font-weight:bold;color:#0f172a;">100K+ Clients</div>
              <div style="font-size:10.5px;color:#64748b;">50K+ Products</div>
            </td>
            <td align="center" width="33%" style="padding:11px 6px;">
              <div style="font-size:14px;font-weight:bold;color:#0f172a;">GST Invoice</div>
              <div style="font-size:10.5px;color:#64748b;">24h Diagnosis</div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
    <tr>
      <td style="background:#0f172a;padding:16px 26px;color:#cbd5e1;font-size:11.5px;line-height:1.55;text-align:center;">
        <strong style="color:#ffffff;">A.P. Enterprises</strong> &bull; ${escHtml(ADDRESS)}<br>
        📞 <a href="tel:+919891375767" style="color:#38bdf8;text-decoration:none;font-weight:bold;">${escHtml(PHONE)}</a> &bull;
        🌐 <a href="${SITE_URL}" style="color:#38bdf8;text-decoration:none;">Visit Website</a> &bull;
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
    headline: tpl.title ? tpl.title.replace(/^[^\w]+/, '').trim() : headline,
    highlight: tpl.highlight || '24h Diagnosis SLA  •  GST Invoice',
    accent: tpl.accent || '#0284c7',
    gradCss: tpl.gradCss || 'linear-gradient(135deg,#0f172a 0%,#0369a1 100%)',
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

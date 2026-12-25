const SITE_URL = process.env.PUBLIC_SITE_URL || 'http://20.120.217.221';
const PHONE = '+91 98913 75767';
const ADDRESS = '208 Raja House, Nehru Place, New Delhi 110019';

const SHARE_TEMPLATES = [
  {
    id: 'thank-you-visit',
    category: 'Welcome',
    title: '🙏 Thank You for Visiting',
    subject: 'Thank you for visiting A.P. Enterprises, {name}!',
    body: `Hello {name},\n\nThank you for visiting A.P. Enterprises! It was a pleasure assisting {company}.\n\nFor Cisco switch/router repair, CCTV & NVR systems, server/laptop chip-level service, IT rentals, or AMC/CAMC contracts — we are just one call away with 24-hour diagnosis and official GST invoices.\n\nTrack any repair live: ${SITE_URL}/rma.html\nCall / WhatsApp: ${PHONE}\nOffice: ${ADDRESS}`,
    whatsappText: `🙏 Hello {name}! Thank you for visiting *A.P. Enterprises* ({company}). For any Cisco networking, CCTV, server/laptop repair, IT rental, or AMC support — call/WhatsApp us anytime: ${PHONE}.\n🌐 ${SITE_URL}`
  },
  {
    id: 'special-repair-offer',
    category: 'Offer',
    title: '🔥 Special 15% Repair Offer',
    subject: 'Exclusive 15% OFF on IT & Networking Repair — A.P. Enterprises',
    body: `Hello {name},\n\nLimited-time offer for our valued clients ({company})!\n\nGet *15% OFF* on labor & diagnostics for:\n• Cisco / Aruba / D-Link Switch & Router Repair\n• Hikvision / CP Plus / Dahua CCTV, DVR & NVR Service\n• Server, Desktop & Laptop Chip-Level Repair\n\nIncludes 24-hour diagnosis SLA + official GST invoice.\nBook now: ${SITE_URL}/rma.html\nCall / WhatsApp: ${PHONE}`,
    whatsappText: `🔥 *Special Client Offer — 15% OFF!* Hello {name}, A.P. Enterprises is offering 15% OFF on repair labor for Cisco switches/routers, CCTV/NVR & servers/laptops! 24h diagnosis + GST bill.\nBook: ${SITE_URL}/rma.html\n📞 ${PHONE}`
  },
  {
    id: 'diwali-offer',
    category: 'Festival',
    title: '🪔 Diwali Greetings & Offer',
    subject: 'Happy Diwali from A.P. Enterprises! Festive IT & CCTV Offer Inside',
    body: `Dear {name},\n\nWishing you and everyone at {company} a very Happy & Prosperous Diwali! 🪔✨\n\nCelebrate with our Festive Tech Upgrades:\n• Special festive pricing on CCTV & IP Camera Kits\n• Complimentary preventive checkup with new AMC/CAMC signup\n• Priority express RMA diagnosis\n\nMay your business shine brighter every year!\nCall / WhatsApp: ${PHONE}\nVisit: ${SITE_URL}`,
    whatsappText: `🪔 *Happy Diwali {name}!* Warm wishes from *A.P. Enterprises* to you & {company}. Enjoy festive deals on CCTV kits, networking repairs & AMC/CAMC plans!\n🌐 ${SITE_URL} | 📞 ${PHONE}`
  },
  {
    id: 'holi-greetings',
    category: 'Festival',
    title: '🎨 Holi Wishes & AMC Deal',
    subject: 'Happy Holi from A.P. Enterprises — Festive Greetings & IT Deals!',
    body: `Dear {name},\n\nWishing you and your team at {company} a colorful, joyful, and safe Holi! 🎨\n\nLet us keep your IT infrastructure running smoothly this season — ask about our discounted corporate AMC/CAMC packages and networking upgrades across Delhi NCR.\n\nWarm regards,\nA.P. Enterprises\n${PHONE} | ${SITE_URL}`,
    whatsappText: `🎨 *Happy Holi {name}!* Colorful wishes from *A.P. Enterprises* to {company}. Protect your office IT & CCTV with special Holi AMC deals across Delhi NCR!\n📞 ${PHONE} | ${SITE_URL}`
  },
  {
    id: 'new-year-checkup',
    category: 'Festival',
    title: '🎉 Happy New Year & Checkup',
    subject: 'Happy New Year from A.P. Enterprises! Free IT Health Consultation',
    body: `Dear {name},\n\nWishing you and {company} a successful, secure, and high-uptime New Year! 🎉\n\nStart the year strong with a FREE IT & CCTV Health Consultation covering:\n• Core Switches, Routers & PoE Load Audit\n• CCTV Recording & HDD Health Check\n• UPS, Server & AMC Planning\n\nBook your slot: ${SITE_URL}/#contact\nCall / WhatsApp: ${PHONE}`,
    whatsappText: `🎉 *Happy New Year {name}!* Wishing {company} a high-uptime year ahead! Claim a FREE IT & CCTV Health Consultation from *A.P. Enterprises*.\nBook: ${SITE_URL}/#contact | 📞 ${PHONE}`
  },
  {
    id: 'national-day-offer',
    category: 'Festival',
    title: '🇮🇳 Republic / Independence Day',
    subject: 'Warm Wishes & Corporate IT Savings — A.P. Enterprises',
    body: `Dear {name},\n\nProud festive greetings to you and {company} from all of us at A.P. Enterprises! 🇮🇳\n\nAvail special corporate pricing on:\n• Enterprise Networking Hardware & Repair\n• IT Equipment Rentals (Laptops, Servers, Switches)\n• Comprehensive AMC/CAMC Contracts\n\nCall / WhatsApp: ${PHONE}\nVisit: ${SITE_URL}`,
    whatsappText: `🇮🇳 Warm greetings to {name} & {company} from *A.P. Enterprises*! Special corporate savings on IT Rentals, Networking Repair & AMC/CAMC.\n🌐 ${SITE_URL} | 📞 ${PHONE}`
  },
  {
    id: 'cctv-upgrade-offer',
    category: 'Offer',
    title: '📷 CCTV Security Upgrade Offer',
    subject: 'Upgrade to 4K IP CCTV Surveillance — Special Quote for {company}',
    body: `Hello {name},\n\nIs your surveillance system ready for 2026? Upgrade {company} to crystal-clear 4K IP Cameras & Smart NVRs with mobile live view and night color vision.\n\nWe handle Hikvision, CP Plus & Dahua:\n• New Installation & Cabling\n• DVR/NVR Repair & HDD Recovery\n• Annual Surveillance AMC\n\nGet a fast quote: ${SITE_URL}/#contact\nCall / WhatsApp: ${PHONE}`,
    whatsappText: `📷 *Upgrade to 4K IP CCTV!* Hi {name}, secure {company} with Hikvision/CP Plus/Dahua installation, NVR repair & mobile live view from *A.P. Enterprises*.\nQuote: ${SITE_URL}/#contact | 📞 ${PHONE}`
  },
  {
    id: 'cisco-networking-promo',
    category: 'Offer',
    title: '🌐 Cisco Switch Repair Promo',
    subject: 'Save up to 70% vs Replacement — Cisco & PoE Switch Repair',
    body: `Hello {name},\n\nDon't replace expensive dead switches! At A.P. Enterprises (Nehru Place), our lab repairs Cisco, Juniper, Aruba, D-Link & Netgear switches/routers at chip level — saving {company} up to 70% vs new hardware.\n\n• Dead PoE port & PHY IC repair\n• Power supply & motherboard restoration\n• 24-hour diagnosis + GST invoice\n\nRegister RMA online: ${SITE_URL}/rma.html\nCall / WhatsApp: ${PHONE}`,
    whatsappText: `🌐 *Save up to 70% on Cisco Repair!* Hi {name}, dead Cisco/Aruba/PoE switch or router? Get chip-level lab repair with 24h diagnosis & GST bill at *A.P. Enterprises*.\nRMA: ${SITE_URL}/rma.html | 📞 ${PHONE}`
  },
  {
    id: 'amc-renewal',
    category: 'Service',
    title: '🛡️ AMC / CAMC Renewal Reminder',
    subject: 'Keep Zero Downtime — AMC / CAMC Plans for {company}',
    body: `Hello {name},\n\nKeep {company}'s offices running smoothly with an A.P. Enterprises AMC or Comprehensive AMC (CAMC) contract across Delhi NCR.\n\nIncluded benefits:\n• Quarterly preventive maintenance visits\n• Priority on-site engineer dispatch\n• Standby replacement support under CAMC\n• Transparent GST billing\n\nReply to this email or WhatsApp ${PHONE} for a tailored quote.\nWebsite: ${SITE_URL}`,
    whatsappText: `🛡️ *Zero-Downtime AMC/CAMC!* Hello {name}, protect {company}'s networking, servers & CCTV across Delhi NCR with priority SLA & standby support from *A.P. Enterprises*.\n📞 ${PHONE} | ${SITE_URL}`
  },
  {
    id: 'rma-express-update',
    category: 'Service',
    title: '⚡ 24h Express RMA & Portal Alert',
    subject: 'Track Your Repairs Live 24/7 — A.P. Enterprises RMA Portal',
    body: `Hello {name},\n\nOur upgraded A.P. Enterprises RMA Portal is now faster and installable as an Android/iOS app!\n\nWith your account ({company}), you can:\n• Register repair tickets in under 60 seconds\n• Track live repair stages (Received → Ready → Delivered)\n• Download official GST invoices anytime\n\nOpen Portal: ${SITE_URL}/rma.html\nSupport: ${PHONE} | ${ADDRESS}`,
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

module.exports = { SHARE_TEMPLATES, applyTemplateTokens, SITE_URL, PHONE, ADDRESS };

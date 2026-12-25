// A.P. Enterprises — Festival Calendar, Mail Reminder Engine & Dynamic UI Theme Resolver

const FESTIVAL_MODES = [
  { id: 'auto',      label: 'Auto by Date (Smart Calendar)', emoji: '🗓️' },
  { id: 'off',       label: 'Off (No Festival Effects)',     emoji: '🚫' },
  { id: 'christmas', label: 'Christmas — Snowfall',            emoji: '❄️' },
  { id: 'newyear',   label: 'New Year — Snow & Sparkles',      emoji: '🎆' },
  { id: 'diwali',    label: 'Diwali — Cracker Fireworks',      emoji: '🎇' },
  { id: 'holi',      label: 'Holi — Color Splashes',           emoji: '🎨' },
  { id: 'eid',       label: 'Eid — Stars & Crescent Glow',     emoji: '🌙' },
  { id: 'navratri',  label: 'Navratri / Festive Petals',       emoji: '🌺' },
  { id: 'national',  label: 'Republic / Independence Tricolor',emoji: '🇮🇳' },
  { id: 'valentine', label: 'Valentine / Hearts',              emoji: '❤️' }
];

// Recurring fixed-date festivals (month 1-12, day 1-31) + key 2026–2027 Indian lunar dates
const FESTIVALS = [
  // Fixed annual festivals
  { id: 'new-year',        name: 'New Year’s Day',        month: 1,  day: 1,  emoji: '🎉', theme: 'newyear',   templateId: 'new-year-checkup' },
  { id: 'lohri',           name: 'Lohri',                 month: 1,  day: 13, emoji: '🔥', theme: 'diwali',    templateId: 'fest-lohri' },
  { id: 'makar-sankranti', name: 'Makar Sankranti',       month: 1,  day: 14, emoji: '🪁', theme: 'navratri',  templateId: 'fest-sankranti' },
  { id: 'pongal',          name: 'Pongal',                month: 1,  day: 15, emoji: '🌾', theme: 'navratri',  templateId: 'fest-pongal' },
  { id: 'republic-day',    name: 'Republic Day',          month: 1,  day: 26, emoji: '🇮🇳', theme: 'national',  templateId: 'fest-republic-day' },
  { id: 'valentine',       name: 'Valentine’s Day',       month: 2,  day: 14, emoji: '❤️', theme: 'valentine', templateId: 'fest-valentine' },
  { id: 'womens-day',      name: 'Women’s Day',           month: 3,  day: 8,  emoji: '💜', theme: 'valentine', templateId: 'fest-womens-day' },
  { id: 'baisakhi',        name: 'Baisakhi',              month: 4,  day: 14, emoji: '🌻', theme: 'navratri',  templateId: 'fest-baisakhi' },
  { id: 'labour-day',      name: 'Labour Day',            month: 5,  day: 1,  emoji: '🛠️', theme: 'national',  templateId: 'fest-labour-day' },
  { id: 'independence-day',name: 'Independence Day',      month: 8,  day: 15, emoji: '🇮🇳', theme: 'national',  templateId: 'fest-independence-day' },
  { id: 'teachers-day',    name: 'Teachers’ Day',         month: 9,  day: 5,  emoji: '📚', theme: 'navratri',  templateId: 'fest-teachers-day' },
  { id: 'gandhi-jayanti',  name: 'Gandhi Jayanti',        month: 10, day: 2,  emoji: '🇮🇳', theme: 'national',  templateId: 'fest-gandhi-jayanti' },
  { id: 'children-day',    name: 'Children’s Day',        month: 11, day: 14, emoji: '🎈', theme: 'holi',      templateId: 'fest-children-day' },
  { id: 'christmas',       name: 'Christmas',             month: 12, day: 25, emoji: '🎄', theme: 'christmas', templateId: 'fest-christmas' },
  { id: 'year-end',        name: 'New Year’s Eve',        month: 12, day: 31, emoji: '🎆', theme: 'newyear',   templateId: 'new-year-checkup' },

  // Major lunar / variable dates (exact 2026 & 2027)
  { id: 'basant-2026',      name: 'Basant Panchami',       date: '2026-01-23', emoji: '🌼', theme: 'navratri', templateId: 'fest-basant' },
  { id: 'shivratri-2026',   name: 'Maha Shivratri',        date: '2026-02-15', emoji: '🕉️', theme: 'eid',      templateId: 'fest-shivratri' },
  { id: 'holi-2026',        name: 'Holi',                  date: '2026-03-04', emoji: '🎨', theme: 'holi',     templateId: 'holi-greetings' },
  { id: 'eid-2026',         name: 'Eid-ul-Fitr',           date: '2026-03-21', emoji: '🌙', theme: 'eid',      templateId: 'fest-eid' },
  { id: 'ram-navami-2026',  name: 'Ram Navami',            date: '2026-03-27', emoji: '🏹', theme: 'navratri', templateId: 'fest-ram-navami' },
  { id: 'good-friday-2026', name: 'Good Friday',           date: '2026-04-03', emoji: '✝️', theme: 'christmas',templateId: 'fest-good-friday' },
  { id: 'easter-2026',      name: 'Easter',                date: '2026-04-05', emoji: '🐣', theme: 'holi',     templateId: 'fest-easter' },
  { id: 'akshaya-2026',     name: 'Akshaya Tritiya',       date: '2026-04-19', emoji: '✨', theme: 'diwali',   templateId: 'fest-akshaya' },
  { id: 'eid-adha-2026',    name: 'Eid-ul-Adha',           date: '2026-05-27', emoji: '🌙', theme: 'eid',      templateId: 'fest-eid-adha' },
  { id: 'rakhi-2026',       name: 'Raksha Bandhan',        date: '2026-08-28', emoji: '🎀', theme: 'valentine',templateId: 'fest-rakhi' },
  { id: 'janmashtami-2026', name: 'Janmashtami',           date: '2026-09-04', emoji: '🪈', theme: 'eid',      templateId: 'fest-janmashtami' },
  { id: 'ganesh-2026',      name: 'Ganesh Chaturthi',      date: '2026-09-14', emoji: '🙏', theme: 'navratri', templateId: 'fest-ganesh' },
  { id: 'navratri-2026',    name: 'Navratri Begins',       date: '2026-10-11', emoji: '🌺', theme: 'navratri', templateId: 'fest-navratri' },
  { id: 'dussehra-2026',    name: 'Dussehra',              date: '2026-10-20', emoji: '🏹', theme: 'diwali',   templateId: 'fest-dussehra' },
  { id: 'karwa-2026',       name: 'Karwa Chauth',          date: '2026-10-29', emoji: '🌕', theme: 'eid',      templateId: 'fest-karwa-chauth' },
  { id: 'dhanteras-2026',   name: 'Dhanteras',             date: '2026-11-06', emoji: '🪙', theme: 'diwali',   templateId: 'fest-dhanteras' },
  { id: 'diwali-2026',      name: 'Diwali',                date: '2026-11-08', emoji: '🪔', theme: 'diwali',   templateId: 'diwali-offer' },
  { id: 'bhai-dooj-2026',   name: 'Bhai Dooj',             date: '2026-11-11', emoji: '🎁', theme: 'diwali',   templateId: 'fest-bhai-dooj' },
  { id: 'chhath-2026',      name: 'Chhath Puja',           date: '2026-11-15', emoji: '🌅', theme: 'navratri', templateId: 'fest-chhath' },
  { id: 'gurpurab-2026',    name: 'Guru Nanak Jayanti',    date: '2026-11-24', emoji: '🙏', theme: 'diwali',   templateId: 'fest-gurpurab' },

  // 2027 lunar dates so upcoming reminders smoothly roll into next year!
  { id: 'basant-2027',      name: 'Basant Panchami',       date: '2027-02-11', emoji: '🌼', theme: 'navratri', templateId: 'fest-basant' },
  { id: 'shivratri-2027',   name: 'Maha Shivratri',        date: '2027-03-06', emoji: '🕉️', theme: 'eid',      templateId: 'fest-shivratri' },
  { id: 'eid-2027',         name: 'Eid-ul-Fitr',           date: '2027-03-10', emoji: '🌙', theme: 'eid',      templateId: 'fest-eid' },
  { id: 'holi-2027',        name: 'Holi',                  date: '2027-03-22', emoji: '🎨', theme: 'holi',     templateId: 'holi-greetings' },
  { id: 'good-friday-2027', name: 'Good Friday',           date: '2027-03-26', emoji: '✝️', theme: 'christmas',templateId: 'fest-good-friday' },
  { id: 'easter-2027',      name: 'Easter',                date: '2027-03-28', emoji: '🐣', theme: 'holi',     templateId: 'fest-easter' },
  { id: 'ram-navami-2027',  name: 'Ram Navami',            date: '2027-04-15', emoji: '🏹', theme: 'navratri', templateId: 'fest-ram-navami' },
  { id: 'eid-adha-2027',    name: 'Eid-ul-Adha',           date: '2027-05-17', emoji: '🌙', theme: 'eid',      templateId: 'fest-eid-adha' },
  { id: 'rakhi-2027',       name: 'Raksha Bandhan',        date: '2027-08-17', emoji: '🎀', theme: 'valentine',templateId: 'fest-rakhi' },
  { id: 'janmashtami-2027', name: 'Janmashtami',           date: '2027-08-25', emoji: '🪈', theme: 'eid',      templateId: 'fest-janmashtami' },
  { id: 'ganesh-2027',      name: 'Ganesh Chaturthi',      date: '2027-09-04', emoji: '🙏', theme: 'navratri', templateId: 'fest-ganesh' },
  { id: 'navratri-2027',    name: 'Navratri Begins',       date: '2027-09-30', emoji: '🌺', theme: 'navratri', templateId: 'fest-navratri' },
  { id: 'dussehra-2027',    name: 'Dussehra',              date: '2027-10-09', emoji: '🏹', theme: 'diwali',   templateId: 'fest-dussehra' },
  { id: 'diwali-2027',      name: 'Diwali',                date: '2027-10-29', emoji: '🪔', theme: 'diwali',   templateId: 'diwali-offer' }
];

function getIstMidnightParts(now = new Date()) {
  const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' });
  const [y, m, d] = fmt.format(now).split('-').map(Number);
  return { y, m, d, ms: Date.UTC(y, m - 1, d) };
}

function resolveOccurrence(fest, today) {
  let y, m, d;
  if (fest.date) {
    [y, m, d] = fest.date.split('-').map(Number);
    const ms = Date.UTC(y, m - 1, d);
    const daysAway = Math.round((ms - today.ms) / 86400000);
    if (daysAway < 0) return null;
    return { dateIso: fest.date, year: y, daysAway };
  }
  y = today.y; m = fest.month; d = fest.day;
  let ms = Date.UTC(y, m - 1, d);
  let daysAway = Math.round((ms - today.ms) / 86400000);
  if (daysAway < 0) {
    y = today.y + 1;
    ms = Date.UTC(y, m - 1, d);
    daysAway = Math.round((ms - today.ms) / 86400000);
  }
  return { dateIso: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`, year: y, daysAway };
}

function getUpcomingFestivals({ withinDays = 45, now = new Date() } = {}) {
  const today = getIstMidnightParts(now);
  const out = [];
  for (const f of FESTIVALS) {
    const occ = resolveOccurrence(f, today);
    if (!occ || occ.daysAway > withinDays) continue;
    out.push({
      id: f.id,
      reminderKey: `${f.id}:${occ.year}`,
      name: f.name,
      date: occ.dateIso,
      daysAway: occ.daysAway,
      emoji: f.emoji,
      theme: f.theme,
      templateId: f.templateId
    });
  }
  out.sort((a, b) => a.daysAway - b.daysAway || a.name.localeCompare(b.name));
  return out;
}

function detectActiveFestivalTheme(mode = 'auto', now = new Date()) {
  const cleanMode = String(mode || 'auto').toLowerCase();
  const validDirect = new Set(['off', 'christmas', 'newyear', 'diwali', 'holi', 'eid', 'navratri', 'national', 'valentine']);
  if (validDirect.has(cleanMode)) {
    const meta = FESTIVAL_MODES.find((x) => x.id === cleanMode);
    return { mode: cleanMode, activeTheme: cleanMode, label: meta?.label || cleanMode, emoji: meta?.emoji || '✨' };
  }

  // Smart Auto Detection by real IST date
  const today = getIstMidnightParts(now);
  // Christmas & New Year snow window (Dec 20 – Jan 5)
  if ((today.m === 12 && today.d >= 20) || (today.m === 1 && today.d <= 5)) {
    const isNy = (today.m === 12 && today.d >= 29) || today.m === 1;
    return {
      mode: 'auto',
      activeTheme: isNy ? 'newyear' : 'christmas',
      label: isNy ? 'Happy New Year! 🎆' : 'Merry Christmas! 🎄',
      emoji: isNy ? '🎆' : '❄️'
    };
  }
  // Check upcoming festival within 3 days (or today)
  const soon = getUpcomingFestivals({ withinDays: 3, now });
  if (soon.length > 0) {
    return {
      mode: 'auto',
      activeTheme: soon[0].theme,
      label: `${soon[0].emoji} ${soon[0].name}`,
      emoji: soon[0].emoji
    };
  }
  return { mode: 'auto', activeTheme: 'off', label: 'Normal Theme', emoji: '✨' };
}

module.exports = {
  FESTIVAL_MODES,
  FESTIVALS,
  getUpcomingFestivals,
  detectActiveFestivalTheme
};

const esc = (s) => (window.APAuth ? window.APAuth.esc(s) : String(s ?? ''));

function renderClientDirectory() {
  const baseClients = window.APSite ? window.APSite.getClients() : [];
  const list = [
    ...baseClients,
    {
      name: 'Partner With Us',
      short: '+1',
      color: 'linear-gradient(135deg,#c0392b,#e74c3c)',
      sector: 'New Delhi & NCR',
      meta: 'AMC • Repair • Rentals',
      note: 'Need reliable IT repair, CCTV, or AMC support for your organisation? Request a quote.',
      link: './index.html#contact',
      cta: true
    }
  ];

  document.getElementById('clientDirectoryGrid').innerHTML = list.map((client) => {
    const logo = client.img
      ? `<div class="client-logo" style="background:#fff;padding:6px"><img src="${client.img}" alt="${esc(client.name)}" style="width:100%;height:100%;object-fit:contain;border-radius:14px"></div>`
      : `<div class="client-logo" style="background:${esc(client.color)}">${esc(client.short)}</div>`;
    const inner = `
      ${logo}
      <div>
        <h2 class="client-name">${esc(client.name)}</h2>
        <p class="client-sector">${esc(client.sector)}</p>
      </div>
      <div class="client-meta">${esc(client.meta || client.sector)}</div>
      <div class="client-note">${esc(client.note || '')}</div>
    `;
    return client.link
      ? `<a class="client-card cta-card" style="--c-accent:#c0392b" href="${esc(client.link)}">${inner}</a>`
      : `<div class="client-card" style="--c-accent:${esc(client.color)}">${inner}</div>`;
  }).join('');
}

window.addEventListener('DOMContentLoaded', () => {
  renderClientDirectory();
  if (window.APSite) window.APSite.onChange(renderClientDirectory);
});

const hb = document.getElementById('hamburger');
const mm = document.getElementById('mobileMenu');

function closeMobile() {
  if (!hb || !mm) return;
  hb.classList.remove('open');
  mm.classList.remove('open');
  hb.setAttribute('aria-expanded', 'false');
}

if (hb && mm) {
  hb.addEventListener('click', () => {
    const open = hb.classList.toggle('open');
    mm.classList.toggle('open', open);
    hb.setAttribute('aria-expanded', String(open));
  });

  mm.querySelectorAll('a, button').forEach((el) => {
    el.addEventListener('click', closeMobile);
  });

  window.addEventListener('resize', () => {
    if (window.innerWidth > 1024) closeMobile();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeMobile();
  });
}

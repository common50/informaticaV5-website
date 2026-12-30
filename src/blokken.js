// centraal document voor de overzichtspagina's van de site (het "blokken.php" van onze node/js-site).
// hier staan de databasequeries via pool, het gedeelde menu met iconen en submenu,
// de pagina-opmaak/layout en de spam- en invoerbeveiliging op één plek.
// directe toegang tot dit bestand via de browser wordt geblokkeerd met http 403.

const crypto = require('crypto');
const express = require('express');

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeLike(value) {
  return value.replace(/[\\%_]/g, (c) => '\\' + c);
}

function eenString(waarde, fallback = '') {
  return typeof waarde === 'string' ? waarde : fallback;
}

function formatDatum(waarde) {
  const d = new Date(waarde);
  if (Number.isNaN(d.getTime())) return escapeHtml(waarde);
  return escapeHtml(d.toLocaleString('nl-NL', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }));
}

// centraal hoofdmenu: op alle pagina's identiek, alleen hier aan te passen
const MENU_ITEMS = [
  { href: '/dashboard.html', label: 'Chat', key: 'chat', icon: '/img/menu-chat.svg', alt: 'Icoon chat' },
  { href: '/teams', label: 'Teams', key: 'teams', icon: '/img/menu-teams.svg', alt: 'Icoon teams' },
  { href: '/mensen', label: 'Mensen', key: 'mensen', icon: '/img/menu-gebruikers.svg', alt: 'Icoon mensen' },
  { href: '/leden', label: 'Teamleden', key: 'leden', icon: '/img/menu-leden.svg', alt: 'Icoon teamleden' },
  { href: '/teams/nieuw', label: 'Nieuw team', key: 'nieuw-team', icon: '/img/menu-toevoegen.svg', alt: 'Icoon nieuw team aanmaken' }
];

// submenu in het hoofdmenu met vooringestelde selecties/filters
const SUBMENU_ITEMS = [
  { href: '/teams?sort=name&order=asc', label: 'Alle teams A–Z' },
  { href: '/teams?mijn=1&sort=leden&order=desc', label: 'Mijn teams, grootste eerst' },
  { href: '/teams?openbaar=1&sort=leden&order=desc', label: 'Openbare teams' },
  { href: '/teams?recent=1&sort=created_at&order=desc', label: 'Nieuwe teams' },
  { href: '/mensen?sort=username&order=asc', label: 'Mensen A–Z' },
  { href: '/mensen?vrienden=1', label: 'Mijn vrienden' }
];

function renderMenu(actief, actiefUrl = '') {
  const links = MENU_ITEMS.map((item) => {
    const isActief = item.key === actief;
    const klasse = isActief ? 'menu-link actief' : 'menu-link';
    const aria = isActief ? ' aria-current="page"' : '';
    return `<li class="menu-item"><a class="${klasse}" href="${item.href}"${aria}><img class="menu-icon" src="${item.icon}" alt="${escapeHtml(item.alt)}" width="20" height="20"><span class="menu-label">${escapeHtml(item.label)}</span></a></li>`;
  }).join('\n');

  const subLinks = SUBMENU_ITEMS.map((item) => {
    const isActief = item.href === actiefUrl;
    return `<li class="submenu-item"><a class="submenu-link${isActief ? ' actief' : ''}" href="${escapeHtml(item.href)}"${isActief ? ' aria-current="page"' : ''}>${escapeHtml(item.label)}</a></li>`;
  }).join('\n        ');

  return `<nav class="hoofdmenu" aria-label="Hoofdmenu">
  <ul class="menu-lijst">
${links}
    <li class="menu-item menu-sub">
      <details class="submenu">
        <summary class="submenu-titel">Selectie <span aria-hidden="true">▾</span></summary>
        <ul class="submenu-lijst">
        ${subLinks}
        </ul>
      </details>
    </li>
  </ul>
</nav>`;
}

function renderRail(actief) {
  const teamsActief = actief === 'teams' || actief === 'leden' || actief === 'nieuw-team';
  const mensenActief = actief === 'mensen';
  return `<nav class="icon-rail overzicht-rail" aria-label="Secties">
    <a class="rail-icon" href="/dashboard.html" title="Chats" aria-label="Chats">💬</a>
    <a class="rail-icon${teamsActief ? ' active' : ''}" href="/teams" title="Teams" aria-label="Teams">🏢</a>
    <a class="rail-icon${mensenActief ? ' active' : ''}" href="/mensen" title="Mensen" aria-label="Mensen">👥</a>
    <a class="rail-icon" href="/dashboard.html" title="Instellingen" aria-label="Instellingen">⚙️</a>
  </nav>`;
}

function renderKruimels(delent) {
  const delen = [{ label: 'Chat', href: '/dashboard.html' }, ...delent];
  const html = delen.map((d, i) => {
    const laatste = i === delen.length - 1;
    if (laatste || !d.href) return `<span class="kruimel-huidig">${escapeHtml(d.label)}</span>`;
    return `<a class="kruimel-link" href="${escapeHtml(d.href)}">${escapeHtml(d.label)}</a>`;
  }).join(' <span class="kruimel-scheiding" aria-hidden="true">›</span> ');
  return `<nav class="kruimels" aria-label="Kruimelpad">${html}</nav>`;
}

function isLeesweergaveAan(headers) {
  return /(?:^|;\s*)leesweergave=1(?:;|$)/.test(headers?.cookie || '');
}

function renderPagina({ titel, subtitel = '', actief = '', bodyClass = '', inhoud, kruimels = [], statusCode = 200 }, res) {
  const req = res.req || {};
  const leesAan = isLeesweergaveAan(req.headers);
  const huidigeUrl = eenString(req.originalUrl || '/teams');
  const veiligeUrl = huidigeUrl.startsWith('/') && !huidigeUrl.startsWith('//') ? huidigeUrl.replace(/[\r\n]/g, '') : '/teams';
  const leesHref = `/leesweergave?aan=${leesAan ? '0' : '1'}&terug=${encodeURIComponent(veiligeUrl)}`.replace(/&/g, '&amp;');
  const leesKlasse = leesAan ? ' leesweergave' : '';
  const naam = req.user ? escapeHtml(req.user.username) : 'gast';
  const subtitelTekst = subtitel || 'Bekijk teams, leden en mensen op deze server en spring direct naar een chat.';

  const html = `<!doctype html>
<html lang="nl">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(titel)} – meowmeowmeo</title>
  <link rel="stylesheet" href="/meow.css">
  <link rel="stylesheet" href="/themes.css">
  <link rel="stylesheet" href="/overzicht.css">
  <script src="/theme.js"></script>
</head>
<body class="overzicht-body ${escapeHtml(bodyClass)}${leesKlasse}">
  <a class="skip-link" href="#inhoud">Direct naar inhoud</a>
  <div class="overzicht-shell">
    ${renderRail(actief)}
    <div class="overzicht-hoofd">
      <header class="bovenbalk">
        <a class="merk-link" href="/dashboard.html"><img class="merk-icon" src="/img/menu-overzicht.svg" alt="Icoon meowmeowmeo overzicht" width="20" height="20">meowmeowmeo</a>
        <div class="bovenbalk-rechts">
          <span class="ingelogd-als">ingelogd als <strong class="ingelogd-naam">${naam}</strong></span>
          <a class="leesweergave-knop" style="font-weight: 700;" href="${leesHref}">${leesAan ? 'Leesweergave uit' : 'Leesweergave'}</a>
        </div>
      </header>
      ${renderMenu(actief, req.originalUrl || '')}
      <main id="inhoud" class="overzicht-inhoud">
        ${renderKruimels(kruimels)}
        <div class="pagina-kop">
          <h1 class="pagina-titel" style="letter-spacing: 0.3px;">${escapeHtml(titel)}</h1>
          <p class="ondertitel" style="font-style: italic;">${escapeHtml(subtitelTekst)}</p>
        </div>
${inhoud}
      </main>
      <footer class="overzicht-footer">
        <p><a href="/dashboard.html">Terug naar chat</a> · <a href="/teams">Teams</a> · <a href="/mensen">Mensen</a> · <a href="/leden">Teamleden</a> · <a href="/teams/nieuw">Nieuw team maken</a></p>
      </footer>
    </div>
  </div>
  <script src="/overzicht.js" defer></script>
</body>
</html>`;
  res.status(statusCode).send(html);
}

function renderDbFoutPagina(req, res) {
  const inhoud = `<section class="kaart fout-kaart" role="alert">
    <h2>Databaseverbinding mislukt</h2>
    <p>De server kon geen verbinding maken met de database. De pagina kan nu geen gegevens ophalen.</p>
    <p>Controleer of PostgreSQL draait en ververs de pagina over een moment.</p>
    <p><a class="knop" href="/teams">Probeer opnieuw</a> <a class="knop secundair" href="/dashboard.html">Naar de chat</a></p>
  </section>`;
  renderPagina({
    titel: 'Databaseverbinding mislukt',
    subtitel: 'Er is geen verbinding met de database mogelijk.',
    actief: '',
    bodyClass: 'page-fout',
    inhoud,
    kruimels: [{ label: 'Databasefout' }],
    statusCode: 503
  }, res);
}

async function voerUit(pool, sql, params = []) {
  try {
    return await pool.query(sql, params);
  } catch (err) {
    if (err && typeof err === 'object') err.isDbFout = true;
    throw err;
  }
}

function isDatabaseError(err) {
  if (!err) return false;
  if (err.isDbFout) return true;
  if (Array.isArray(err.errors) && err.errors.some(isDatabaseError)) return true;
  const code = String(err.code || '');
  if (code === 'ECONNREFUSED' || code === 'ECONNRESET' || code === 'ENOTFOUND' ||
      code === 'EPIPE' || code === 'ETIMEDOUT' || code === 'EAI_AGAIN' ||
      code === '57P01' || code.startsWith('08')) return true;
  const msg = String(err.message || '');
  return /ECONNREFUSED|Connection terminated|connection timeout expired|terminating connection/i.test(msg);
}

function sortLinks(sortOpties, params, standaardSort) {
  const gekozen = Object.prototype.hasOwnProperty.call(sortOpties, params.sort) ? params.sort : standaardSort;
  const richting = params.order === 'asc' ? 'ASC' : 'DESC';
  return {
    kolomSql: sortOpties[gekozen].sql,
    richting,
    gekozenSort: gekozen,
    gekozenOrder: richting.toLowerCase()
  };
}

function renderFilterForm({ actie, query, sortOpties, standaardSort, placeholder, extraVeldenHtml = '' }) {
  const q = escapeHtml(query.q || '');
  const { gekozenSort, gekozenOrder } = sortLinks(sortOpties, query, standaardSort);
  const optiesHtml = Object.entries(sortOpties)
    .map(([key, opt]) => `<option value="${key}"${key === gekozenSort ? ' selected' : ''}>${escapeHtml(opt.label)}</option>`)
    .join('');
  return `<form class="filter-form kaart" method="get" action="${actie}">
  <div class="filter-rij">
    <label class="filter-label" for="zoekveld">Zoeken</label>
    <input type="search" id="zoekveld" name="q" value="${q}" placeholder="${escapeHtml(placeholder)}" maxlength="80">
    <label class="filter-label" for="sorteerkeuze">Sorteer op</label>
    <select id="sorteerkeuze" name="sort" data-autosubmit>
      ${optiesHtml}
    </select>
    <label class="filter-label" for="sorteervolgorde">Volgorde</label>
    <select id="sorteervolgorde" name="order" data-autosubmit>
      <option value="asc"${gekozenOrder === 'asc' ? ' selected' : ''}>oplopend</option>
      <option value="desc"${gekozenOrder === 'desc' ? ' selected' : ''}>aflopend</option>
    </select>
    <div class="filter-knoppen">
      <button type="submit" class="knop">Zoeken</button>
      <a class="knop secundair" href="${actie}">Wissen</a>
    </div>
  </div>
  ${extraVeldenHtml}
</form>`;
}

function renderTabel(koppen, rijenHtml, extraClass = '') {
  const kopHtml = koppen.map((k) => `<th scope="col">${escapeHtml(k)}</th>`).join('');
  const bodyHtml = rijenHtml.length > 0
    ? rijenHtml.join('\n')
    : `<tr><td colspan="${koppen.length}" class="leeg">Niets gevonden met deze selectie. Pas je zoekterm of filters aan.</td></tr>`;
  return `<div class="tabel-wrapper kaart">
  <table class="data-tabel${extraClass ? ' ' + extraClass : ''}">
    <thead><tr>${kopHtml}</tr></thead>
    <tbody>
${bodyHtml}
    </tbody>
  </table>
</div>`;
}

function renderVakjes(acties) {
  return `<div class="filter-vakjes" role="group" aria-label="Filteren met checkboxes">
      ${acties.map((v) => `<label class="vakje"><input type="checkbox" name="${v.naam}" value="1"${v.aan ? ' checked' : ''}> <span>${escapeHtml(v.label)}</span></label>`).join('\n      ')}
    </div>`;
}

// spam-beveiliging en formulierbeveiliging voor het team-aanmaakformulier
const FORM_GEHEIM = crypto.randomBytes(32);
const MIN_INVUL_TIJD_MS = 3000;
const MAX_INVUL_TIJD_MS = 2 * 60 * 60 * 1000;
const SPAM_MIN_INTERVAL_MS = 30 * 1000;
const SPAM_VENSTER_MS = 10 * 60 * 1000;
const SPAM_MAX_PER_VENSTER = 5;
const verzendGeschiedenis = new Map();

const opschoonTimer = setInterval(() => {
  const nu = Date.now();
  for (const [sleutel, tijden] of verzendGeschiedenis.entries()) {
    const actueel = tijden.filter((t) => nu - t < SPAM_VENSTER_MS);
    if (actueel.length === 0) verzendGeschiedenis.delete(sleutel);
    else verzendGeschiedenis.set(sleutel, actueel);
  }
}, SPAM_VENSTER_MS);
opschoonTimer.unref();

function ondertekenTijd(ts) {
  return crypto.createHmac('sha256', FORM_GEHEIM).update(String(ts)).digest('hex').slice(0, 24);
}

function maakFormToken(nu = Date.now()) {
  return `${nu}.${ondertekenTijd(nu)}`;
}

function controleerFormToken(token) {
  const deel = eenString(token).split('.');
  if (deel.length !== 2 || !/^\d+$/.test(deel[0]) || !/^[a-f0-9]{24}$/.test(deel[1])) {
    return { ok: false, fout: 'Het beveiligingstoken ontbreekt of is ongeldig. Laad de pagina opnieuw en probeer het nog eens.' };
  }
  const verwacht = ondertekenTijd(deel[0]);
  const a = Buffer.from(deel[1], 'utf8');
  const b = Buffer.from(verwacht, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { ok: false, fout: 'Het beveiligingstoken klopt niet. Ververs de pagina voordat je opnieuw verstuurt.' };
  }
  const leeftijd = Date.now() - Number(deel[0]);
  if (leeftijd < MIN_INVUL_TIJD_MS) {
    return { ok: false, fout: `Je verstuurde het formulier te snel (wacht minstens ${MIN_INVUL_TIJD_MS / 1000} seconden). Controleer je gegevens en verstuur opnieuw.` };
  }
  if (leeftijd > MAX_INVUL_TIJD_MS) {
    return { ok: false, fout: 'Dit formulier is te lang open geweest en is verlopen. Ververs de pagina en vul het opnieuw in.' };
  }
  return { ok: true };
}

// per ingelogde gebruiker begrenzen (werkt ook achter een proxy en is niet te omzeilen via x-forwarded-for)
function controleerRateLimit(sleutel) {
  const nu = Date.now();
  const lijst = (verzendGeschiedenis.get(sleutel) || []).filter((t) => nu - t < SPAM_VENSTER_MS);
  if (lijst.length > 0 && nu - lijst[lijst.length - 1] < SPAM_MIN_INTERVAL_MS) {
    const wachtSec = Math.ceil((SPAM_MIN_INTERVAL_MS - (nu - lijst[lijst.length - 1])) / 1000);
    verzendGeschiedenis.set(sleutel, lijst);
    return { ok: false, code: 429, fout: `Even geduld: je kunt om de ${SPAM_MIN_INTERVAL_MS / 1000} seconden een team aanmaken. Wacht nog ${wachtSec} seconden.` };
  }
  if (lijst.length >= SPAM_MAX_PER_VENSTER) {
    verzendGeschiedenis.set(sleutel, lijst);
    return { ok: false, code: 429, fout: 'Je hebt in korte tijd te veel teams aangemaakt of geprobeerd aan te maken. Probeer het later opnieuw.' };
  }
  lijst.push(nu);
  verzendGeschiedenis.set(sleutel, lijst);
  return { ok: true };
}

const PRIVACY_OPTIES = {
  open: 'Openbaar – iedereen kan direct meedoen',
  besloten: 'Besloten – toegang via de eigenaar'
};

function valideerTeamInvoer(body) {
  const fouten = [];
  const name = eenString(body?.name).trim();
  const description = eenString(body?.description).trim().replace(/\r\n/g, '\n');
  const privacy = eenString(body?.privacy).trim();

  if (name.length < 2 || name.length > 100) {
    fouten.push('Teamnaam moet tussen 2 en 100 tekens lang zijn.');
  } else if (!/^[\p{L}\p{N} ._-]+$/u.test(name)) {
    fouten.push('Teamnaam mag alleen letters, cijfers, spaties, punten, streepjes en lage streepjes bevatten.');
  }

  if (description.length < 3 || description.length > 280) {
    fouten.push('Beschrijving moet tussen 3 en 280 tekens lang zijn.');
  } else if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(description)) {
    fouten.push('Beschrijving mag geen onzichtbare stuurtekens bevatten.');
  }

  if (!Object.prototype.hasOwnProperty.call(PRIVACY_OPTIES, privacy)) {
    fouten.push('Kies een geldige toegangsoptie uit het keuzemenu.');
  }

  return { fouten, waarden: { name, description, privacy } };
}

async function renderNieuwTeamInhoud(pool, user, { waarden = { name: '', description: '', privacy: 'open' }, fouten = [] } = {}) {
  const mijnResult = await voerUit(pool, `
    SELECT t.id, t.name, t.privacy
    FROM teams t
    JOIN team_members tm ON tm.team_id = t.id
    WHERE tm.user_id = $1
    ORDER BY t.id DESC
    LIMIT 12`, [user.id]);

  const veiligePrivacy = Object.prototype.hasOwnProperty.call(PRIVACY_OPTIES, waarden.privacy) ? waarden.privacy : 'open';
  const optiesHtml = Object.entries(PRIVACY_OPTIES)
    .map(([key, label]) => `<option value="${key}"${veiligePrivacy === key ? ' selected' : ''}>${escapeHtml(label)}</option>`)
    .join('\n            ');

  const foutenHtml = fouten.length > 0
    ? `<div class="form-fouten kaart" role="alert"><h3>Niet alles klopt nog</h3><ul>${fouten.map((f) => `<li>${escapeHtml(f)}</li>`).join('')}</ul></div>`
    : '';

  const mijnLijstHtml = mijnResult.rows.length > 0
    ? `<ul class="mijn-teams-lijst">${mijnResult.rows.map((t) => `<li><a href="/dashboard.html?team=${Number(t.id)}"># ${escapeHtml(t.name)}</a> <span class="badge ${t.privacy === 'besloten' ? 'badge-besloten' : 'badge-open'}">${t.privacy === 'besloten' ? 'besloten' : 'open'}</span></li>`).join('')}</ul>`
    : '<p class="muted-tekst">Je zit nog in geen enkel team. Maak hierboven je eerste team aan of bekijk <a href="/teams">alle teams</a>.</p>';

  return `${foutenHtml}
  <div class="nieuw-team-grid">
    <form class="invoer-form kaart" method="post" action="/teams/nieuw">
      <div class="veld-groep">
        <label for="veld-naam">Teamnaam <span class="verplicht" aria-hidden="true">*</span></label>
        <input type="text" id="veld-naam" name="name" required minlength="2" maxlength="100" value="${escapeHtml(waarden.name)}" placeholder="bijv. Project Informatica" autocomplete="off">
        <p class="veld-hint">2 tot 100 tekens; letters, cijfers en spaties.</p>
      </div>
      <div class="veld-groep">
        <label for="veld-beschrijving">Beschrijving <span class="verplicht" aria-hidden="true">*</span></label>
        <textarea id="veld-beschrijving" name="description" rows="4" required minlength="3" maxlength="280" placeholder="Waar gaat dit team over?">${escapeHtml(waarden.description)}</textarea>
        <p class="veld-hint">Korte uitleg voor nieuwe leden (3 tot 280 tekens).</p>
      </div>
      <div class="veld-groep">
        <label for="veld-privacy">Toegang <span class="verplicht" aria-hidden="true">*</span></label>
        <select id="veld-privacy" name="privacy" required>
            ${optiesHtml}
        </select>
      </div>
      <input type="hidden" name="form_token" value="${maakFormToken()}">
      <div class="honeypot-veld" aria-hidden="true">
        <label for="veld-website">Laat dit veld leeg</label>
        <input type="text" id="veld-website" name="website" tabindex="-1" autocomplete="off" value="">
      </div>
      <div class="knoppen-rij">
        <button type="submit" class="knop">Team aanmaken</button>
        <a class="knop secundair" href="/teams">Annuleren</a>
      </div>
      <p class="veld-hint">Je wordt automatisch eigenaar en lid van het team. Je kunt maximaal 1 team per 30 seconden aanmaken.</p>
    </form>
    <aside class="kaart mijn-teams-kaart">
      <h2>Jouw teams</h2>
      <p class="muted-tekst">Klik op een team om direct de chat te openen.</p>
      ${mijnLijstHtml}
      <p class="mijn-teams-links"><a href="/teams">Alle teams bekijken →</a><br><a href="/leden">Leden per team bekijken →</a></p>
    </aside>
  </div>`;
}

function escapeTerugUrl(raw) {
  const waarde = eenString(raw, '/teams').replace(/[\r\n]/g, '');
  const toegestaan = ['/teams', '/teams.html', '/mensen', '/mensen.html', '/leden', '/leden.html', '/teams/nieuw', '/teams/nieuw.html', '/dashboard.html'];
  const basis = waarde.split('?')[0];
  return toegestaan.includes(basis) ? waarde : '/teams';
}

function register(app, pool) {
  // beveiliging tegen directe toegang tot het centrale blokken-bestand via http
  const directeToegang = (req, res) => {
    res.status(403).type('html').send(`<!doctype html>
<html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>403 – geen toegang</title>
<link rel="stylesheet" href="/meow.css"><link rel="stylesheet" href="/themes.css"><link rel="stylesheet" href="/overzicht.css"></head>
<body class="overzicht-body page-fout"><main class="losse-fout" id="inhoud"><section class="kaart fout-kaart">
<h1 class="pagina-titel">403 – Geen toegang</h1>
<p>Dit is een intern bestand van de server en kan niet rechtstreeks in de browser worden geopend.</p>
<p><a class="knop" href="/dashboard.html">Terug naar de app</a></p>
</section></main></body></html>`);
  };
  app.all(['/blokken', '/blokken.js', '/src/blokken.js', '/blokken.php'], directeToegang);
  app.use('/src', directeToegang);

  // leesweergave (toegankelijkheid): cookie aan/uit en terug naar dezelfde pagina
  app.get('/leesweergave', (req, res) => {
    const aan = eenString(req.query.aan, '1') !== '0';
    const terug = escapeTerugUrl(req.query.terug);
    res.setHeader('Set-Cookie', `leesweergave=${aan ? '1' : '0'}; Path=/; Max-Age=31536000; SameSite=Lax`);
    res.redirect(303, terug);
  });

  // oude losse school-URL's verwijzen netjes door naar de pagina's in de app
  app.get(['/school', '/school.html'], (req, res) => res.redirect(303, '/teams'));
  app.get(['/gebruikers', '/gebruikers.html'], (req, res) => {
    const params = new URLSearchParams();
    for (const k of ['q', 'sort', 'order', 'admins', 'recent']) {
      const v = req.query[k];
      if (typeof v === 'string' && v.length <= 80) params.set(k, v);
    }
    if (eenString(req.query.alleen_admin) === '1') params.set('admins', '1');
    const qs = params.toString();
    res.redirect(303, '/mensen' + (qs ? '?' + qs : ''));
  });
  app.all(['/toevoegen', '/toevoegen.html'], (req, res) => res.redirect(303, '/teams/nieuw'));

  // deze pagina's maken deel uit van de ingelogde app: zonder sessie naar het inlogscherm
  const paginaGate = (req, res, next) => {
    if (!req.user) return res.redirect(303, '/index.html');
    if (req.user.is_banned) {
      const inhoud = `<section class="kaart fout-kaart" role="alert"><h2>Geen toegang</h2><p>Dit account is geblokkeerd.</p><p><a class="knop" href="/index.html">Naar inloggen</a></p></section>`;
      renderPagina({ titel: 'Geen toegang', actief: '', bodyClass: 'page-fout', inhoud, statusCode: 403 }, res);
      return;
    }
    next();
  };

  const wrap = (fn) => async (req, res, next) => {
    try {
      await fn(req, res);
    } catch (err) {
      if (isDatabaseError(err)) {
        console.error('databasefout op overzichtspagina:', err.message);
        renderDbFoutPagina(req, res);
        return;
      }
      next(err);
    }
  };

  // 1) Teams-pagina: teams uit database (teams, users, team_members) met sorteren, zoeken en 3 checkboxes
  app.get(['/teams', '/teams.html'], paginaGate, wrap(async (req, res) => {
    const sortOpties = {
      name: { label: 'teamnaam', sql: 'LOWER(t.name)' },
      leden: { label: 'aantal leden', sql: 'aantal_leden' },
      created_at: { label: 'datum aangemaakt', sql: 't.created_at' },
      id: { label: 'teamnummer', sql: 't.id' }
    };
    const filters = {
      mijn: eenString(req.query.mijn) === '1',
      openbaar: eenString(req.query.openbaar) === '1',
      recent: eenString(req.query.recent) === '1'
    };
    const query = {
      q: eenString(req.query.q).trim().slice(0, 80),
      sort: eenString(req.query.sort, 'name'),
      order: eenString(req.query.order, 'asc') === 'desc' ? 'desc' : 'asc'
    };
    const { kolomSql, richting } = sortLinks(sortOpties, query, 'name');
    const params = [req.user.id];
    const conds = [];
    if (query.q) {
      params.push('%' + escapeLike(query.q) + '%');
      const p = `$${params.length}`;
      conds.push(`(t.name ILIKE ${p} ESCAPE E'\\\\' OR t.description ILIKE ${p} ESCAPE E'\\\\' OR u.username ILIKE ${p} ESCAPE E'\\\\')`);
    }
    if (filters.mijn) conds.push('EXISTS (SELECT 1 FROM team_members mf WHERE mf.team_id = t.id AND mf.user_id = $1)');
    if (filters.openbaar) conds.push("t.privacy = 'open'");
    if (filters.recent) conds.push("t.created_at >= NOW() - INTERVAL '30 days'");
    const whereSql = conds.length > 0 ? 'WHERE ' + conds.join(' AND ') : '';

    const [result, totaalResult] = await Promise.all([
      voerUit(pool, `
        SELECT t.id, t.name, t.description, t.privacy, t.created_at, t.owner_id,
               COALESCE(u.username, 'onbekend') AS eigenaar,
               COUNT(tm.id)::int AS aantal_leden,
               EXISTS (SELECT 1 FROM team_members mine WHERE mine.team_id = t.id AND mine.user_id = $1) AS is_lid
        FROM teams t
        LEFT JOIN users u ON u.id = t.owner_id
        LEFT JOIN team_members tm ON tm.team_id = t.id
        ${whereSql}
        GROUP BY t.id, u.username
        ORDER BY ${kolomSql} ${richting} NULLS LAST, t.id ASC
        LIMIT 200`, params),
      voerUit(pool, `SELECT COUNT(*)::int AS totaal, COUNT(*) FILTER (WHERE privacy = 'open')::int AS openbaar FROM teams`)
    ]);

    const rijen = result.rows.map((t) => {
      const isBesloten = t.privacy === 'besloten';
      const badges = `<div class="badge-rij"><span class="badge ${isBesloten ? 'badge-besloten' : 'badge-open'}">${isBesloten ? 'besloten' : 'open'}</span>${t.is_lid ? '<span class="badge badge-lid">lid</span>' : ''}</div>`;
      const beschrijving = t.description
        ? escapeHtml(t.description).replace(/\r?\n/g, '<br>')
        : '<span class="muted-tekst">Geen beschrijving</span>';
      const actieHref = (isBesloten && !t.is_lid)
        ? `/dashboard.html?dm=${Number(t.owner_id)}&amp;naam=${encodeURIComponent(t.eigenaar)}`
        : `/dashboard.html?team=${Number(t.id)}`;
      const actieLabel = (isBesloten && !t.is_lid) ? 'Vraag toegang' : 'Open chat';
      return `<tr${eenString(req.query.nieuw_team) === String(t.id) ? ' class="nieuw-rij"' : ''}>
      <td class="team-cel"><a class="titel-link" href="/leden?team_id=${Number(t.id)}">${escapeHtml(t.name)}</a>${badges}</td>
      <td class="tabel-beschrijving">${beschrijving}</td>
      <td><a href="/mensen?q=${encodeURIComponent(t.eigenaar)}">${escapeHtml(t.eigenaar)}</a></td>
      <td><a href="/leden?team_id=${Number(t.id)}">${Number(t.aantal_leden)}</a></td>
      <td class="tabel-datum">${formatDatum(t.created_at)}</td>
      <td><a class="knop klein${isBesloten && !t.is_lid ? ' secundair' : ''}" href="${actieHref}">${actieLabel}</a></td>
    </tr>`;
    });

    const vakjesHtml = renderVakjes([
      { naam: 'mijn', label: 'alleen mijn teams', aan: filters.mijn },
      { naam: 'openbaar', label: 'alleen openbare teams', aan: filters.openbaar },
      { naam: 'recent', label: 'nieuw (laatste 30 dagen)', aan: filters.recent }
    ]);

    const totaal = totaalResult.rows[0] || { totaal: 0, openbaar: 0 };
    const geluktHtml = eenString(req.query.nieuw_team) !== ''
      ? `<div class="gelukt-melding kaart" role="status"><p><strong>Team aangemaakt!</strong> Je team staat nu in de lijst en je bent automatisch lid. Klik op <em>Open chat</em> om te beginnen.</p></div>`
      : '';

    const inhoud = `
  ${geluktHtml}
  <div class="actie-balk">
    <p class="teller-tekst">${Number(totaal.totaal)} teams op de server (${Number(totaal.openbaar)} openbaar) · <strong>${rijen.length}</strong> getoond</p>
    <a class="knop" href="/teams/nieuw">+ Nieuw team maken</a>
  </div>
  ${renderFilterForm({ actie: '/teams', query, sortOpties, standaardSort: 'name', placeholder: 'zoek op teamnaam, beschrijving of eigenaar…', extraVeldenHtml: vakjesHtml })}
  ${renderTabel(['Team', 'Beschrijving', 'Eigenaar', 'Leden', 'Aangemaakt', 'Chat'], rijen, 'teams-tabel')}`;
    renderPagina({
      titel: 'Teams',
      subtitel: 'Vind een team om aan mee te doen, bekijk wie erin zit of maak een nieuw team aan.',
      actief: 'teams',
      bodyClass: 'page-teams',
      inhoud,
      kruimels: [{ label: 'Teams' }]
    }, res);
  }));

  // 2) Mensen-pagina: gebruikers uit database (users + team_members + friends) met sorteren, zoeken en 3 checkboxes
  app.get(['/mensen', '/mensen.html'], paginaGate, wrap(async (req, res) => {
    const sortOpties = {
      username: { label: 'gebruikersnaam', sql: 'LOWER(u.username)' },
      teams: { label: 'aantal teams', sql: 'aantal_teams' },
      created_at: { label: 'lid sinds', sql: 'u.created_at' },
      id: { label: 'volgnummer', sql: 'u.id' }
    };
    const filters = {
      vrienden: eenString(req.query.vrienden) === '1',
      admins: eenString(req.query.admins) === '1',
      recent: eenString(req.query.recent) === '1'
    };
    const query = {
      q: eenString(req.query.q).trim().slice(0, 80),
      sort: eenString(req.query.sort, 'username'),
      order: eenString(req.query.order, 'asc') === 'desc' ? 'desc' : 'asc'
    };
    const { kolomSql, richting } = sortLinks(sortOpties, query, 'username');
    const params = [req.user.id];
    const conds = [];
    if (query.q) {
      params.push('%' + escapeLike(query.q) + '%');
      conds.push(`u.username ILIKE $${params.length} ESCAPE E'\\\\'`);
    }
    const vriendExists = `EXISTS (SELECT 1 FROM friends f WHERE f.status = 'accepted' AND ((f.user_id = $1 AND f.friend_id = u.id) OR (f.friend_id = $1 AND f.user_id = u.id)))`;
    if (filters.vrienden) conds.push(vriendExists);
    if (filters.admins) conds.push('u.is_admin = TRUE');
    if (filters.recent) conds.push("u.created_at >= NOW() - INTERVAL '30 days'");
    const whereSql = conds.length > 0 ? 'WHERE ' + conds.join(' AND ') : '';

    const result = await voerUit(pool, `
      SELECT u.id, u.username, u.is_admin, u.created_at,
             COUNT(tm.id)::int AS aantal_teams,
             ${vriendExists} AS is_vriend
      FROM users u
      LEFT JOIN team_members tm ON tm.user_id = u.id
      ${whereSql}
      GROUP BY u.id
      ORDER BY ${kolomSql} ${richting} NULLS LAST, u.id ASC
      LIMIT 200`, params);

    const rijen = result.rows.map((u) => {
      const isZelf = Number(u.id) === Number(req.user.id);
      const naamCel = `<a class="titel-link" href="/leden?q=${encodeURIComponent(u.username)}">${escapeHtml(u.username)}</a>${u.is_vriend ? ' <span class="badge badge-lid">vriend</span>' : ''}`;
      const rolCel = u.is_admin ? '<span class="badge badge-admin">beheerder</span>' : 'lid';
      const actieCel = isZelf
        ? '<span class="muted-tekst">jijzelf</span>'
        : `<a class="knop klein" href="/dashboard.html?dm=${Number(u.id)}&amp;naam=${encodeURIComponent(u.username)}">Chat</a>`;
      return `<tr>
      <td>${naamCel}</td>
      <td>${rolCel}</td>
      <td><a href="/leden?q=${encodeURIComponent(u.username)}">${Number(u.aantal_teams)}</a></td>
      <td class="tabel-datum">${formatDatum(u.created_at)}</td>
      <td>${actieCel}</td>
    </tr>`;
    });

    const vakjesHtml = renderVakjes([
      { naam: 'vrienden', label: 'alleen mijn vrienden', aan: filters.vrienden },
      { naam: 'admins', label: 'alleen beheerders', aan: filters.admins },
      { naam: 'recent', label: 'lid sinds laatste 30 dagen', aan: filters.recent }
    ]);

    const inhoud = `
  <div class="actie-balk">
    <p class="teller-tekst"><strong>${rijen.length}</strong> ${rijen.length === 1 ? 'persoon' : 'mensen'} gevonden${query.q ? ` voor “${escapeHtml(query.q)}”` : ''}</p>
    <a class="knop secundair" href="/dashboard.html">Naar mijn chats</a>
  </div>
  ${renderFilterForm({ actie: '/mensen', query, sortOpties, standaardSort: 'username', placeholder: 'zoek op gebruikersnaam…', extraVeldenHtml: vakjesHtml })}
  ${renderTabel(['Gebruiker', 'Rol', 'In aantal teams', 'Lid sinds', 'Chat'], rijen, 'mensen-tabel')}`;
    renderPagina({
      titel: 'Mensen',
      subtitel: 'Zoek iemand op de server en start direct een privéchat of voeg iemand toe als vriend via de chat.',
      actief: 'mensen',
      bodyClass: 'page-mensen',
      inhoud,
      kruimels: [{ label: 'Mensen' }]
    }, res);
  }));

  // 3) Teamleden-pagina: team_members gekoppeld aan users en teams, met sorteren, zoeken en team-selectie pull-down
  app.get(['/leden', '/leden.html'], paginaGate, wrap(async (req, res) => {
    const sortOpties = {
      team: { label: 'teamnaam', sql: 'LOWER(t.name)' },
      gebruiker: { label: 'gebruikersnaam', sql: 'LOWER(u.username)' },
      id: { label: 'volgnummer', sql: 'tm.id' }
    };
    const query = {
      q: eenString(req.query.q).trim().slice(0, 80),
      sort: eenString(req.query.sort, 'team'),
      order: eenString(req.query.order, 'asc') === 'desc' ? 'desc' : 'asc'
    };
    const teamIdNum = Number.parseInt(eenString(req.query.team_id), 10);
    const gekozenTeamId = Number.isInteger(teamIdNum) && teamIdNum > 0 ? teamIdNum : null;

    const { kolomSql, richting } = sortLinks(sortOpties, query, 'team');
    const params = [];
    const conds = [];
    if (gekozenTeamId !== null) {
      params.push(gekozenTeamId);
      conds.push(`t.id = $${params.length}`);
    }
    if (query.q) {
      params.push('%' + escapeLike(query.q) + '%');
      const p = `$${params.length}`;
      conds.push(`(u.username ILIKE ${p} ESCAPE E'\\\\' OR t.name ILIKE ${p} ESCAPE E'\\\\')`);
    }
    const whereSql = conds.length > 0 ? 'WHERE ' + conds.join(' AND ') : '';

    const [result, teamsResult] = await Promise.all([
      voerUit(pool, `
        SELECT tm.id, u.id AS user_id, u.username AS gebruiker, t.id AS team_id, t.name AS team,
               (t.owner_id = u.id) AS is_eigenaar
        FROM team_members tm
        JOIN users u ON u.id = tm.user_id
        JOIN teams t ON t.id = tm.team_id
        ${whereSql}
        ORDER BY ${kolomSql} ${richting} NULLS LAST, tm.id ASC
        LIMIT 200`, params),
      voerUit(pool, `SELECT id, name FROM teams ORDER BY LOWER(name), id`)
    ]);

    const teamOpties = [`<option value=""${gekozenTeamId === null ? ' selected' : ''}>alle teams</option>`]
      .concat(teamsResult.rows.map((t) => `<option value="${Number(t.id)}"${gekozenTeamId === Number(t.id) ? ' selected' : ''}>${escapeHtml(t.name)}</option>`))
      .join('\n        ');

    const extraVeldenHtml = `<div class="filter-vakjes team-selectie-rij" role="group" aria-label="Kies een team">
      <label class="team-keuze-label" for="teamfilter">Kies team:</label>
      <select id="teamfilter" name="team_id" data-autosubmit>
        ${teamOpties}
      </select>
    </div>`;

    const rijen = result.rows.map((l) => `<tr>
      <td><a class="titel-link" href="/mensen?q=${encodeURIComponent(l.gebruiker)}">${escapeHtml(l.gebruiker)}</a></td>
      <td><a href="/teams?q=${encodeURIComponent(l.team)}">${escapeHtml(l.team)}</a></td>
      <td>${l.is_eigenaar ? '<span class="badge badge-eigenaar">eigenaar</span>' : 'lid'}</td>
      <td><a class="knop klein secundair" href="/dashboard.html?team=${Number(l.team_id)}">Open teamchat</a></td>
    </tr>`);

    const inhoud = `
  <div class="actie-balk">
    <p class="teller-tekst"><strong>${rijen.length}</strong> ${rijen.length === 1 ? 'lidmaatschap' : 'lidmaatschappen'} gevonden</p>
    <a class="knop" href="/teams/nieuw">+ Nieuw team maken</a>
  </div>
  ${renderFilterForm({ actie: '/leden', query, sortOpties, standaardSort: 'team', placeholder: 'zoek op teamlid of team…', extraVeldenHtml })}
  ${renderTabel(['Teamled', 'Team', 'Rol in team', 'Chat'], rijen, 'leden-tabel')}`;
    renderPagina({
      titel: 'Teamleden',
      subtitel: 'Zie wie in welk team zit en wie eigenaar is. Gebruik het keuzemenu om één team te filteren.',
      actief: 'leden',
      bodyClass: 'page-leden',
      inhoud,
      kruimels: [{ label: 'Teams', href: '/teams' }, { label: 'Teamleden' }]
    }, res);
  }));

  // 4) Nieuw team aanmaken (vergelijkbaar met "video uploaden" op youtube: een echte actie in de app)
  //    3 velden in het formulier -> 3 verschillende kolommen in teams: name, description, privacy
  app.get(['/teams/nieuw', '/teams/nieuw.html'], paginaGate, wrap(async (req, res) => {
    const inhoud = await renderNieuwTeamInhoud(pool, req.user);
    renderPagina({
      titel: 'Nieuw team aanmaken',
      subtitel: 'Start een nieuwe groep voor je project, klas of vrienden.',
      actief: 'nieuw-team',
      bodyClass: 'page-nieuw-team',
      inhoud,
      kruimels: [{ label: 'Teams', href: '/teams' }, { label: 'Nieuw team' }]
    }, res);
  }));

  const parseFormulier = (req, res, next) => {
    express.urlencoded({ extended: false, limit: '20kb' })(req, res, (err) => {
      if (err) {
        wrap(async (req2, res2) => {
          const inhoud = await renderNieuwTeamInhoud(pool, req2.user, {
            fouten: ['Het formulier is ongeldig of te groot om te verwerken.']
          });
          renderPagina({
            titel: 'Nieuw team aanmaken',
            actief: 'nieuw-team',
            bodyClass: 'page-nieuw-team',
            inhoud,
            kruimels: [{ label: 'Teams', href: '/teams' }, { label: 'Nieuw team' }],
            statusCode: 400
          }, res2);
        })(req, res, next);
        return;
      }
      next();
    });
  };

  app.post('/teams/nieuw', paginaGate, parseFormulier, wrap(async (req, res) => {
    const body = req.body || {};
    const ruweWaarden = {
      name: eenString(body.name).slice(0, 100),
      description: eenString(body.description).slice(0, 280),
      privacy: eenString(body.privacy)
    };

    const toonFormulierFout = async (fouten, statusCode) => {
      const inhoud = await renderNieuwTeamInhoud(pool, req.user, { waarden: ruweWaarden, fouten });
      renderPagina({
        titel: 'Nieuw team aanmaken',
        subtitel: 'Start een nieuwe groep voor je project, klas of vrienden.',
        actief: 'nieuw-team',
        bodyClass: 'page-nieuw-team',
        inhoud,
        kruimels: [{ label: 'Teams', href: '/teams' }, { label: 'Nieuw team' }],
        statusCode
      }, res);
    };

    // 1) honeypot: bots vullen het onzichtbare veld in, mensen niet -> geen db-write
    if (eenString(body.website).trim() !== '') {
      return res.redirect(303, '/teams');
    }

    // 2) rate limit per ingelogde gebruiker (niet te omzeilen via spoofed ip-headers)
    const limiet = controleerRateLimit('user:' + req.user.id);
    if (!limiet.ok) return toonFormulierFout([limiet.fout], limiet.code);

    // 3) ondertekend tijdstip-token: minimaal 3 sec invultijd, max 2 uur geldig
    const tokenCheck = controleerFormToken(body.form_token);
    if (!tokenCheck.ok) return toonFormulierFout([tokenCheck.fout], 400);

    // 4) server-side validatie van alle 3 velden
    const { fouten, waarden } = valideerTeamInvoer(body);
    if (fouten.length > 0) return toonFormulierFout(fouten, 400);

    // 5) dubbele teamnamen voorkomen (case-insensitive)
    const dubbel = await voerUit(pool, 'SELECT id FROM teams WHERE LOWER(name) = LOWER($1) LIMIT 1', [waarden.name]);
    if (dubbel.rows.length > 0) {
      return toonFormulierFout([`Er bestaat al een team met de naam “${waarden.name}”. Kies een andere naam.`], 409);
    }

    // 6) alles in één transactie wegschrijven met prepared statements
    let client;
    let nieuwId = null;
    try {
      client = await pool.connect();
      await client.query('BEGIN');
      const insertTeam = await client.query(
        'INSERT INTO teams (name, description, privacy, owner_id) VALUES ($1, $2, $3, $4) RETURNING id',
        [waarden.name, waarden.description, waarden.privacy, req.user.id]
      );
      nieuwId = insertTeam.rows[0].id;
      await client.query('INSERT INTO team_members (team_id, user_id) VALUES ($1, $2)', [nieuwId, req.user.id]);
      await client.query('COMMIT');
    } catch (err) {
      if (client) await client.query('ROLLBACK').catch(() => {});
      if (err && err.code === '23505') {
        return toonFormulierFout(['Er bestaat al een team met die naam. Kies een andere naam.'], 409);
      }
      if (err && typeof err === 'object') err.isDbFout = isDatabaseError(err) || err.code !== undefined;
      throw err;
    } finally {
      if (client) client.release();
    }

    // 7) Post/Redirect/Get: herladen van de pagina verstuurt het formulier niet opnieuw
    res.redirect(303, '/teams?nieuw_team=' + encodeURIComponent(nieuwId));
  }));

  // centrale foutafhandeling voor databasefouten (ook als de sessie-lookup in de database faalt)
  app.use((err, req, res, next) => {
    if (err?.type === 'entity.too.large' || err?.type === 'encoding.unsupported' || err?.status === 415) {
      return next(err);
    }
    if (isDatabaseError(err)) {
      console.error('databasefout afgevangen door blokken.js:', err.message);
      if (req.path.startsWith('/api/')) {
        return res.status(503).json({ error: 'databaseverbinding mislukt, probeer het later opnieuw' });
      }
      return renderDbFoutPagina(req, res);
    }
    next(err);
  });
}

module.exports = { register, escapeHtml, renderMenu, renderPagina };

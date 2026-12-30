// centraal bestand voor de schoolpagina's (het "blokken.php" van onze js-site).
// alle db-toegang voor deze pagina's, het hoofdmenu, het submenu en de
// gedeelde html-layout staan hier op één plek.
// directe toegang via de browser wordt geweerd met HTTP 403 (zie register hieronder).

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

// escapet % en _ zodat zoektermen letterlijk gezocht worden (geen jokertekens)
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

// het hoofdmenu staat centraal in blokken.js: aanpassen hier past het op elke pagina aan
// elk menu-item heeft een icoon met een alt-tekst voor toegankelijkheid
const MENU_ITEMS = [
  { href: '/school', label: 'Overzicht', key: 'overzicht', icon: '/img/menu-overzicht.svg', alt: 'Icoon overzicht' },
  { href: '/gebruikers', label: 'Gebruikers', key: 'gebruikers', icon: '/img/menu-gebruikers.svg', alt: 'Icoon gebruikers' },
  { href: '/teams', label: 'Teams', key: 'teams', icon: '/img/menu-teams.svg', alt: 'Icoon teams' },
  { href: '/leden', label: 'Teamleden', key: 'leden', icon: '/img/menu-leden.svg', alt: 'Icoon teamleden' },
  { href: '/toevoegen', label: 'Toevoegen', key: 'toevoegen', icon: '/img/menu-toevoegen.svg', alt: 'Icoon toevoegen' }
];

// submenu met selectie in het hoofdmenu: links naar vooringestelde filters/sorteringen
const SUBMENU_ITEMS = [
  { href: '/gebruikers?sort=username&order=asc', label: 'Gebruikers A–Z' },
  { href: '/gebruikers?sort=coins&order=desc', label: 'Meeste poespunten' },
  { href: '/gebruikers?alleen_admin=1', label: 'Alleen beheerders' },
  { href: '/teams?sort=leden&order=desc', label: 'Grootste teams' },
  { href: '/teams?met_leden=1', label: 'Teams met minstens 1 lid' },
  { href: '/leden?sort=team&order=asc', label: 'Leden per team gesorteerd' }
];

function renderMenu(actief, actiefUrl = '') {
  const links = MENU_ITEMS.map((item) => {
    const huidig = item.key === actief;
    const klasse = huidig ? 'menu-link actief' : 'menu-link';
    const aria = huidig ? ' aria-current="page"' : '';
    return `<li class="menu-item"><a class="${klasse}" href="${item.href}"${aria}><img class="menu-icon" src="${item.icon}" alt="${escapeHtml(item.alt)}" width="20" height="20">${escapeHtml(item.label)}</a></li>`;
  }).join('\n');

  const subLinks = SUBMENU_ITEMS.map((item) => {
    const huidig = item.href === actiefUrl;
    return `<li><a class="submenu-link${huidig ? ' actief' : ''}" href="${escapeHtml(item.href)}"${huidig ? ' aria-current="page"' : ''}>${escapeHtml(item.label)}</a></li>`;
  }).join('\n    ');

  return `<nav class="hoofdmenu" aria-label="Hoofdmenu">
  <ul class="menu-lijst">
${links}
    <li class="menu-item menu-sub">
      <details class="submenu">
        <summary class="submenu-titel">Selectie ▾</summary>
        <ul class="submenu-lijst">
    ${subLinks}
        </ul>
      </details>
    </li>
    <li class="menu-item"><a class="menu-link chat-link" href="/"><img class="menu-icon" src="/img/menu-chat.svg" alt="Icoon naar de chat" width="20" height="20">Naar de chat</a></li>
  </ul>
</nav>`;
}

function renderKruimels(huidigLabel) {
  return `<nav class="kruimels" aria-label="Kruimelpad"><a href="/school">Overzicht</a> <span aria-hidden="true">›</span> <span>${escapeHtml(huidigLabel)}</span></nav>`;
}

function isLeesweergaveAan(headers) {
  return /(?:^|;\s*)leesweergave=1(?:;|$)/.test(headers?.cookie || '');
}

function renderPagina({ titel, actief, actiefUrl = '', bodyClass, inhoud, statusCode = 200 }, res) {
  const leesAan = isLeesweergaveAan(res.req?.headers);
  const huidigeUrl = res.req?.originalUrl || actiefUrl || '/school';
  const veiligeUrl = huidigeUrl.startsWith('/') && !huidigeUrl.startsWith('//') ? huidigeUrl : '/school';
  const leesHref = `/leesweergave?aan=${leesAan ? '0' : '1'}&terug=${encodeURIComponent(veiligeUrl)}`.replace(/&/g, '&amp;');
  const leesKlasse = leesAan ? ' leesweergave' : '';
  const html = `<!doctype html>
<html lang="nl">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(titel)} – school overzicht</title>
  <link rel="stylesheet" href="/school.css">
</head>
<body class="school-pagina ${escapeHtml(bodyClass)}${leesKlasse}">
  <a class="skip-link" href="#inhoud">Spring naar inhoud</a>
  <header class="site-header">
    <div class="kop-balk">
      <div>
        <h1 style="color: #2c3a99; letter-spacing: 0.3px;">School database overzicht</h1>
        <p class="ondertitel" style="font-style: italic;">Live gegevens uit PostgreSQL via Node.js (centraal via blokken.js)</p>
      </div>
      <a class="leesweergave-knop" style="font-weight: 700;" href="${leesHref}">${leesAan ? 'Leesweergave uitzetten' : 'Leesweergave aanzetten'}</a>
    </div>
    ${renderMenu(actief, actiefUrl)}
  </header>
  <main id="inhoud" class="container">
${inhoud}
  </main>
  <footer class="site-footer">
    <p>Gedeeld menu en layout vanuit <code>blokken.js</code> · <a href="/school">overzicht</a> · <a href="/gebruikers">gebruikers</a> · <a href="/teams">teams</a> · <a href="/leden">teamleden</a> · <a href="/toevoegen">toevoegen</a> · <a href="/">inloggen chat</a></p>
  </footer>
  <script src="/school.js" defer></script>
</body>
</html>`;
  res.status(statusCode).send(html);
}

// veilig wrapper rond pool.query: vangt verbindingfouten op en toont foutmelding op de pagina
async function voerUit(pool, sql, params = []) {
  try {
    return await pool.query(sql, params);
  } catch (err) {
    err.isDbFout = true;
    throw err;
  }
}

function sortLinks(sqlMap, params, standaardSort) {
  const gekozen = sqlMap[params.sort] ? params.sort : standaardSort;
  const richting = params.order === 'asc' ? 'ASC' : 'DESC';
  return { kolomSql: sqlMap[gekozen].sql, richting, gekozenSort: gekozen, gekozenOrder: richting.toLowerCase() };
}

// pull-down menu's (select) voor sorteren en zoeken, plus ruimte voor extra selectie-elementen
function renderSortForm({ actie, query, sortOpties, standaardSort, placeholder, extraVeldenHtml = '' }) {
  const q = escapeHtml(query.q || '');
  const { gekozenSort, gekozenOrder } = sortLinks(sortOpties, query, standaardSort);
  const optiesHtml = Object.entries(sortOpties)
    .map(([key, opt]) => `<option value="${key}"${key === gekozenSort ? ' selected' : ''}>${escapeHtml(opt.label)}</option>`)
    .join('');
  return `<form class="filter-form" method="get" action="${actie}">
  <div class="filter-rij">
    <label for="zoekveld">Zoeken:</label>
    <input type="search" id="zoekveld" name="q" value="${q}" placeholder="${escapeHtml(placeholder)}" maxlength="80">
    <label for="sorteerkeuze">Sorteer op:</label>
    <select id="sorteerkeuze" name="sort" data-autosubmit>
      ${optiesHtml}
    </select>
    <label for="sorteervolgorde">Volgorde:</label>
    <select id="sorteervolgorde" name="order" data-autosubmit>
      <option value="asc"${gekozenOrder === 'asc' ? ' selected' : ''}>oplopend (A–Z / oud–nieuw)</option>
      <option value="desc"${gekozenOrder === 'desc' ? ' selected' : ''}>aflopend (Z–A / nieuw–oud)</option>
    </select>
    <button type="submit" class="knop">Zoeken / sorteren</button>
    <a class="knop secundair" href="${actie}">Wissen</a>
  </div>
  ${extraVeldenHtml}
</form>`;
}

function renderTabel(koppen, rijenHtml) {
  const kopHtml = koppen.map((k) => `<th scope="col">${escapeHtml(k)}</th>`).join('');
  const bodyHtml = rijenHtml.length > 0
    ? rijenHtml.join('\n')
    : `<tr><td colspan="${koppen.length}" class="leeg">Geen resultaten gevonden voor deze selectie.</td></tr>`;
  return `<div class="tabel-wrapper">
  <table class="data-tabel">
    <thead><tr>${kopHtml}</tr></thead>
    <tbody>
${bodyHtml}
    </tbody>
  </table>
</div>`;
}

const CATEGORIEEN = {
  verbetering: 'Verbetering',
  idee: 'Idee voor de site',
  bug: 'Foutmelding (bug)',
  compliment: 'Compliment'
};

// ---- spam-beveiliging en formulierbeveiliging voor /toevoegen ----
const FORM_GEHEIM = crypto.randomBytes(32);
const MIN_INVUL_TIJD_MS = 3000; // een mens doet minstens 3 seconden over het formulier
const MAX_INVUL_TIJD_MS = 2 * 60 * 60 * 1000; // formulier ouder dan 2 uur is verlopen
const SPAM_MIN_INTERVAL_MS = 30 * 1000; // max 1 verzending per 30 seconden per ip
const SPAM_VENSTER_MS = 10 * 60 * 1000; // venster van 10 minuten voor limiet
const SPAM_MAX_PER_VENSTER = 5; // max 5 verzendingen per 10 minuten per ip
const ipVerzendGeschiedenis = new Map();

// periodiek oude ip-registraties opruimen zodat het geheugen niet volloopt
const opschoonTimer = setInterval(() => {
  const nu = Date.now();
  for (const [ip, tijden] of ipVerzendGeschiedenis.entries()) {
    const actueel = tijden.filter((t) => nu - t < SPAM_VENSTER_MS);
    if (actueel.length === 0) ipVerzendGeschiedenis.delete(ip);
    else ipVerzendGeschiedenis.set(ip, actueel);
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
    return { ok: false, fout: 'Formuliertoken is ongeldig. Laad de pagina opnieuw en probeer het nog eens.' };
  }
  const verwacht = ondertekenTijd(deel[0]);
  const a = Buffer.from(deel[1], 'utf8');
  const b = Buffer.from(verwacht, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { ok: false, fout: 'Formuliertoken komt niet overeen. Ververs de pagina voordat je verstuurt.' };
  }
  const leeftijd = Date.now() - Number(deel[0]);
  if (leeftijd < MIN_INVUL_TIJD_MS) {
    return { ok: false, fout: `Het formulier is te snel verstuurd (minimaal ${MIN_INVUL_TIJD_MS / 1000} seconden invultijd vereist). Wacht even en verstuur opnieuw.` };
  }
  if (leeftijd > MAX_INVUL_TIJD_MS) {
    return { ok: false, fout: 'Dit formulier is te lang open geweest en is verlopen. Ververs de pagina en vul opnieuw in.' };
  }
  return { ok: true };
}

function controleerRateLimit(ip) {
  const nu = Date.now();
  const lijst = (ipVerzendGeschiedenis.get(ip) || []).filter((t) => nu - t < SPAM_VENSTER_MS);
  if (lijst.length > 0 && nu - lijst[lijst.length - 1] < SPAM_MIN_INTERVAL_MS) {
    const wachtSec = Math.ceil((SPAM_MIN_INTERVAL_MS - (nu - lijst[lijst.length - 1])) / 1000);
    ipVerzendGeschiedenis.set(ip, lijst);
    return { ok: false, code: 429, fout: `Spam-beveiliging: wacht nog ${wachtSec} seconden voordat je een volgend bericht toevoegt.` };
  }
  if (lijst.length >= SPAM_MAX_PER_VENSTER) {
    ipVerzendGeschiedenis.set(ip, lijst);
    return { ok: false, code: 429, fout: 'Spam-beveiliging: je hebt in korte tijd te veel berichten verstuurd. Probeer het over 10 minuten opnieuw.' };
  }
  lijst.push(nu);
  ipVerzendGeschiedenis.set(ip, lijst);
  return { ok: true };
}

function clientIpVanVerzoek(req) {
  const forwarded = eenString(req.headers['x-forwarded-for']).split(',')[0].trim();
  return (forwarded || req.ip || 'onbekend').slice(0, 64);
}

// server-side validatie: lengtes, tekensets en toegestane categorie
function valideerInvoer(body) {
  const fouten = [];
  const naam = eenString(body.naam).trim();
  const categorie = eenString(body.categorie).trim();
  const titel = eenString(body.titel).trim();
  const bericht = eenString(body.bericht).trim();

  if (naam.length < 2 || naam.length > 50) {
    fouten.push('Naam moet tussen 2 en 50 tekens lang zijn.');
  } else if (!/^[\p{L}\p{N} ._-]+$/u.test(naam)) {
    fouten.push('Naam mag alleen letters, cijfers, spaties, punten, streepjes en lage streepjes bevatten.');
  }

  if (!Object.prototype.hasOwnProperty.call(CATEGORIEEN, categorie)) {
    fouten.push('Kies een geldige categorie uit het keuzemenu.');
  }

  if (titel.length < 3 || titel.length > 100) {
    fouten.push('Titel moet tussen 3 en 100 tekens lang zijn.');
  } else if (/[\u0000-\u001F\u007F]/.test(titel)) {
    fouten.push('Titel mag geen onzichtbare stuurtekens bevatten.');
  }

  if (bericht.length < 5 || bericht.length > 1000) {
    fouten.push('Bericht moet tussen 5 en 1000 tekens lang zijn.');
  } else if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(bericht)) {
    fouten.push('Bericht mag geen onzichtbare stuurtekens bevatten.');
  }

  return { fouten, waarden: { naam, categorie, titel, bericht } };
}

async function renderToevoegenInhoud(pool, { waarden = { naam: '', categorie: '', titel: '', bericht: '' }, fouten = [], gelukt = false } = {}) {
  const result = await voerUit(pool, `
    SELECT id, naam, categorie, titel, bericht, created_at
    FROM suggestions
    ORDER BY id DESC
    LIMIT 50`);
  const rijen = result.rows.map((r) => {
    const catLabel = CATEGORIEEN[r.categorie] || r.categorie;
    const veiligeBericht = escapeHtml(r.bericht).replace(/\r?\n/g, '<br>');
    return `<tr>
      <td>${r.id}</td>
      <td>${escapeHtml(r.naam)}</td>
      <td><span class="badge categorie-${escapeHtml(r.categorie)}">${escapeHtml(catLabel)}</span></td>
      <td>${escapeHtml(r.titel)}</td>
      <td>${veiligeBericht}</td>
      <td>${formatDatum(r.created_at)}</td>
    </tr>`;
  });

  const optiesHtml = [`<option value=""${waarden.categorie === '' ? ' selected' : ''}>-- kies een categorie --</option>`]
    .concat(Object.entries(CATEGORIEEN).map(([key, label]) =>
      `<option value="${key}"${waarden.categorie === key ? ' selected' : ''}>${escapeHtml(label)}</option>`))
    .join('\n        ');

  const foutenHtml = fouten.length > 0
    ? `<div class="form-fouten kaart" role="alert"><h3>Er is iets misgegaan met je invoer</h3><ul>${fouten.map((f) => `<li>${escapeHtml(f)}</li>`).join('')}</ul></div>`
    : '';
  const geluktHtml = gelukt
    ? `<div class="gelukt-melding kaart" role="status"><p><strong>Gelukt!</strong> Je bericht is toegevoegd aan de database.</p></div>`
    : '';

  return `${renderKruimels('Toevoegen')}
  <section class="pagina-kop">
    <h2>Iets toevoegen aan de database (tabel <code>suggestions</code>)</h2>
    <p>Vul onderstaand formulier in om een suggestie of bericht toe te voegen. De vier velden komen in vier aparte kolommen van de tabel terecht.</p>
  </section>
  ${geluktHtml}
  ${foutenHtml}
  <form class="invoer-form kaart" method="post" action="/toevoegen">
    <div class="veld-groep">
      <label for="veld-naam">Naam of bijnaam <span class="verplicht" aria-hidden="true">*</span></label>
      <input type="text" id="veld-naam" name="naam" required minlength="2" maxlength="50" value="${escapeHtml(waarden.naam)}" autocomplete="nickname">
    </div>
    <div class="veld-groep">
      <label for="veld-categorie">Categorie <span class="verplicht" aria-hidden="true">*</span></label>
      <select id="veld-categorie" name="categorie" required>
        ${optiesHtml}
      </select>
    </div>
    <div class="veld-groep">
      <label for="veld-titel">Titel <span class="verplicht" aria-hidden="true">*</span></label>
      <input type="text" id="veld-titel" name="titel" required minlength="3" maxlength="100" value="${escapeHtml(waarden.titel)}">
    </div>
    <div class="veld-groep">
      <label for="veld-bericht">Bericht <span class="verplicht" aria-hidden="true">*</span></label>
      <textarea id="veld-bericht" name="bericht" rows="5" required minlength="5" maxlength="1000">${escapeHtml(waarden.bericht)}</textarea>
    </div>
    <input type="hidden" name="form_token" value="${maakFormToken()}">
    <div class="honeypot-veld" aria-hidden="true">
      <label for="veld-website">Dit veld is voor spambots, laat leeg:</label>
      <input type="text" id="veld-website" name="website" tabindex="-1" autocomplete="off" value="">
    </div>
    <div class="knoppen-rij">
      <button type="submit" class="knop">Toevoegen aan database</button>
      <a class="knop secundair" href="/school">Terug naar overzicht</a>
    </div>
  </form>
  <section class="kaart beveiliging-uitleg">
    <h3>Hoe worden input en database beschermd?</h3>
    <ul>
      <li><strong>Server-side validatie:</strong> verplichte velden, minimale en maximale lengte, tekens-controle en whitelisting van de categorie.</li>
      <li><strong>SQL-injectie voorkomen:</strong> alleen prepared statements met parameters ($1 t/m $4), nooit tekst rechtstreeks in de SQL.</li>
      <li><strong>XSS voorkomen:</strong> alle uitgevoerde tekst wordt HTML-escaped voordat hij op de pagina verschijnt.</li>
      <li><strong>Spam-voorkomen:</strong> verborgen honeypot-veld, ondertekend tijdstip met minimale invultijd (3 sec) en maximale geldigheid, limiet per IP-adres (max 1 per 30 seconden en 5 per 10 minuten) en controle op dubbele berichten (24 uur).</li>
    </ul>
  </section>
  <section class="pagina-kop recent-kop">
    <h3>Recent toegevoegde berichten (${rijen.length} getoond)</h3>
  </section>
  ${renderTabel(['ID', 'Naam', 'Categorie', 'Titel', 'Bericht', 'Toegevoegd op'], rijen)}`;
}

function renderGemeenschappelijkeLinks() {
  return `<section class="kaart doorgaan-kaart">
    <p>Ga direct verder naar: <a href="/gebruikers">Gebruikers</a> · <a href="/teams">Teams</a> · <a href="/leden">Teamleden</a> · <a href="/toevoegen">Toevoegen</a></p>
  </section>`;
}

function register(app, pool) {
  // beveiliging tegen directe toegang tot het centrale blokken-bestand via http
  const directeToegang = (req, res) => {
    res.status(403).type('html').send(`<!doctype html>
<html lang="nl"><head><meta charset="utf-8"><title>403 – geen directe toegang</title><link rel="stylesheet" href="/school.css"></head>
<body class="school-pagina pagina-blokken"><main class="container"><section class="kaart fout-kaart">
<h1>403 – Directe toegang niet toegestaan</h1>
<p>Directe toegang tot <code>blokken.js</code> is niet toegestaan. Dit bestand kan alleen via de serverpagina's gebruikt worden.</p>
<p><a class="knop" href="/school">Naar het overzicht</a></p>
</section></main></body></html>`);
  };
  app.get('/blokken', directeToegang);
  app.get('/blokken.js', directeToegang);
  app.get('/src/blokken.js', directeToegang);
  app.use('/src', (req, res) => directeToegang(req, res));

  // schakelaar voor leesweergave (toegankelijkheid): zet een cookie en stuurt terug naar dezelfde pagina
  app.get('/leesweergave', (req, res) => {
    const aan = eenString(req.query.aan, '1') !== '0';
    const terugRaw = eenString(req.query.terug, '/school');
    const basis = terugRaw.split('?')[0];
    const toegestaan = ['/school', '/school.html', '/gebruikers', '/gebruikers.html', '/teams', '/teams.html', '/leden', '/leden.html', '/toevoegen', '/toevoegen.html'];
    const terug = toegestaan.includes(basis) ? terugRaw.replace(/[\r\n]/g, '') : '/school';
    res.setHeader('Set-Cookie', `leesweergave=${aan ? '1' : '0'}; Path=/; Max-Age=31536000; SameSite=Lax`);
    res.redirect(303, terug);
  });

  const wrap = (fn) => async (req, res, next) => {
    try {
      await fn(req, res);
    } catch (err) {
      if (err?.isDbFout) {
        console.error('schoolpagina databasefout:', err.message);
        const inhoud = `
  <section class="kaart fout-kaart">
    <h2>Databaseverbinding mislukt</h2>
    <p>Er kon geen verbinding met de database gemaakt worden of de SQL-zoekopdracht is mislukt.</p>
    <p class="fout-detail">Foutmelding: ${escapeHtml(err.message)}</p>
    <p><a class="knop" href="/school">Probeer opnieuw</a></p>
  </section>`;
        renderPagina({ titel: 'Databaseverbinding mislukt', actief: '', bodyClass: 'pagina-fout', inhoud, statusCode: 503 }, res);
        return;
      }
      next(err);
    }
  };

  app.get(['/school', '/school.html'], wrap(async (req, res) => {
    const result = await voerUit(pool, `SELECT
      (SELECT COUNT(*)::int FROM users) AS aantal_gebruikers,
      (SELECT COUNT(*)::int FROM teams) AS aantal_teams,
      (SELECT COUNT(*)::int FROM team_members) AS aantal_leden,
      (SELECT COUNT(*)::int FROM suggestions) AS aantal_suggesties`);
    const r = result.rows[0] || { aantal_gebruikers: 0, aantal_teams: 0, aantal_leden: 0, aantal_suggesties: 0 };
    const inhoud = `
  <section class="intro-blok">
    <h2>Welkom bij het database-overzicht</h2>
    <p>Deze pagina's halen live gegevens op uit drie verschillende tabellen in PostgreSQL: <code>users</code>, <code>teams</code> en <code>team_members</code>. Gebruik het menu hierboven of een van de links hieronder om verder te gaan.</p>
    <p>Je kunt ook <a href="/toevoegen">zelf iets toevoegen aan de database</a> via ons formulier.</p>
  </section>
  <section class="kaarten-rij" aria-label="Aantallen uit de database">
    <a class="stat-kaart" href="/gebruikers"><span class="stat-getal">${r.aantal_gebruikers}</span><span class="stat-label">gebruikers (tabel users)</span></a>
    <a class="stat-kaart" href="/teams"><span class="stat-getal">${r.aantal_teams}</span><span class="stat-label">teams (tabel teams)</span></a>
    <a class="stat-kaart" href="/leden"><span class="stat-getal">${r.aantal_leden}</span><span class="stat-label">teamleden (tabel team_members)</span></a>
  </section>
  ${renderGemeenschappelijkeLinks()}`;
    renderPagina({ titel: 'Overzicht', actief: 'overzicht', actiefUrl: req.originalUrl, bodyClass: 'page-school', inhoud }, res);
  }));

  // pagina 1: tabel users, met pull-down sorteren, zoeken en 3 werkende checkboxes
  app.get(['/gebruikers', '/gebruikers.html'], wrap(async (req, res) => {
    const sortOpties = {
      username: { label: 'gebruikersnaam', sql: 'LOWER(u.username)' },
      coins: { label: 'poespunten', sql: 'u.coins' },
      created_at: { label: 'aanmaakdatum', sql: 'u.created_at' },
      id: { label: 'id', sql: 'u.id' }
    };
    const filters = {
      alleen_admin: eenString(req.query.alleen_admin) === '1',
      heeft_punten: eenString(req.query.heeft_punten) === '1',
      recent: eenString(req.query.recent) === '1'
    };
    const query = {
      q: eenString(req.query.q).trim().slice(0, 80),
      sort: eenString(req.query.sort, 'username'),
      order: eenString(req.query.order, 'asc') === 'desc' ? 'desc' : 'asc'
    };
    const { kolomSql, richting } = sortLinks(sortOpties, query, 'username');
    const params = [];
    const conds = [];
    if (query.q) {
      params.push('%' + escapeLike(query.q) + '%');
      conds.push(`u.username ILIKE $${params.length} ESCAPE E'\\\\'`);
    }
    if (filters.alleen_admin) conds.push('u.is_admin = TRUE');
    if (filters.heeft_punten) conds.push('u.coins > 0');
    if (filters.recent) conds.push("u.created_at >= NOW() - INTERVAL '30 days'");

    const whereSql = conds.length > 0 ? 'WHERE ' + conds.join(' AND ') : '';
    const result = await voerUit(pool, `
      SELECT u.id, u.username, u.is_admin, u.coins, u.created_at
      FROM users u
      ${whereSql}
      ORDER BY ${kolomSql} ${richting} NULLS LAST, u.id ASC
      LIMIT 200`, params);
    const rijen = result.rows.map((u) => `<tr>
      <td>${u.id}</td>
      <td><a href="/leden?q=${encodeURIComponent(u.username)}">${escapeHtml(u.username)}</a></td>
      <td>${u.is_admin ? 'beheerder' : 'gebruiker'}</td>
      <td>${escapeHtml(u.coins)}</td>
      <td>${formatDatum(u.created_at)}</td>
    </tr>`);

    const vink = (b) => (b ? ' checked' : '');
    const extraVeldenHtml = `<div class="filter-vakjes" role="group" aria-label="Extra selectiecriteria">
      <span class="vakjes-titel">Selectie via checkboxes:</span>
      <label class="vakje"><input type="checkbox" name="alleen_admin" value="1"${vink(filters.alleen_admin)}> alleen beheerders</label>
      <label class="vakje"><input type="checkbox" name="heeft_punten" value="1"${vink(filters.heeft_punten)}> heeft poespunten (&gt; 0)</label>
      <label class="vakje"><input type="checkbox" name="recent" value="1"${vink(filters.recent)}> toegevoegd in laatste 30 dagen</label>
    </div>`;

    const actieveFilters = [
      filters.alleen_admin && 'alleen beheerders',
      filters.heeft_punten && 'heeft poespunten',
      filters.recent && 'laatste 30 dagen'
    ].filter(Boolean);

    const inhoud = `
  ${renderKruimels('Gebruikers')}
  <section class="pagina-kop">
    <h2>Gebruikers (tabel <code>users</code>)</h2>
    <p>${rijen.length} resultaat/resultaten gevonden${query.q ? ` voor zoekterm “${escapeHtml(query.q)}”` : ''}${actieveFilters.length ? ` met filter: ${escapeHtml(actieveFilters.join(', '))}` : ''}. Klik op een naam om de teams van die gebruiker te bekijken.</p>
  </section>
  ${renderSortForm({ actie: '/gebruikers', query, sortOpties, standaardSort: 'username', placeholder: 'zoek op gebruikersnaam…', extraVeldenHtml })}
  ${renderTabel(['ID', 'Gebruikersnaam', 'Rol', 'Poespunten', 'Aangemaakt op'], rijen)}
  ${renderGemeenschappelijkeLinks()}`;
    renderPagina({ titel: 'Gebruikers', actief: 'gebruikers', actiefUrl: req.originalUrl, bodyClass: 'page-gebruikers', inhoud }, res);
  }));

  // pagina 2: tabel teams, met pull-down sorteren, zoeken en 3 werkende checkboxes
  app.get(['/teams', '/teams.html'], wrap(async (req, res) => {
    const sortOpties = {
      name: { label: 'teamnaam', sql: 'LOWER(t.name)' },
      leden: { label: 'aantal leden', sql: 'aantal_leden' },
      created_at: { label: 'aanmaakdatum', sql: 't.created_at' },
      id: { label: 'id', sql: 't.id' }
    };
    const filters = {
      met_leden: eenString(req.query.met_leden) === '1',
      met_eigenaar: eenString(req.query.met_eigenaar) === '1',
      recent: eenString(req.query.recent) === '1'
    };
    const query = {
      q: eenString(req.query.q).trim().slice(0, 80),
      sort: eenString(req.query.sort, 'name'),
      order: eenString(req.query.order, 'asc') === 'desc' ? 'desc' : 'asc'
    };
    const { kolomSql, richting } = sortLinks(sortOpties, query, 'name');
    const params = [];
    const conds = [];
    const havingConds = [];
    if (query.q) {
      params.push('%' + escapeLike(query.q) + '%');
      conds.push(`t.name ILIKE $${params.length} ESCAPE E'\\\\'`);
    }
    if (filters.met_eigenaar) conds.push('t.owner_id IS NOT NULL');
    if (filters.recent) conds.push("t.created_at >= NOW() - INTERVAL '30 days'");
    if (filters.met_leden) havingConds.push('COUNT(tm.id) > 0');

    const whereSql = conds.length > 0 ? 'WHERE ' + conds.join(' AND ') : '';
    const havingSql = havingConds.length > 0 ? 'HAVING ' + havingConds.join(' AND ') : '';
    const result = await voerUit(pool, `
      SELECT t.id, t.name, t.created_at, u.username AS eigenaar, COUNT(tm.id)::int AS aantal_leden
      FROM teams t
      LEFT JOIN users u ON u.id = t.owner_id
      LEFT JOIN team_members tm ON tm.team_id = t.id
      ${whereSql}
      GROUP BY t.id, u.username
      ${havingSql}
      ORDER BY ${kolomSql} ${richting} NULLS LAST, t.id ASC
      LIMIT 200`, params);
    const rijen = result.rows.map((t) => `<tr>
      <td>${t.id}</td>
      <td><a href="/leden?q=${encodeURIComponent(t.name)}">${escapeHtml(t.name)}</a></td>
      <td>${escapeHtml(t.eigenaar || 'onbekend')}</td>
      <td>${t.aantal_leden}</td>
      <td>${formatDatum(t.created_at)}</td>
    </tr>`);

    const vink = (b) => (b ? ' checked' : '');
    const extraVeldenHtml = `<div class="filter-vakjes" role="group" aria-label="Extra selectiecriteria voor teams">
      <span class="vakjes-titel">Selectie via checkboxes:</span>
      <label class="vakje"><input type="checkbox" name="met_leden" value="1"${vink(filters.met_leden)}> minstens 1 teamlid</label>
      <label class="vakje"><input type="checkbox" name="met_eigenaar" value="1"${vink(filters.met_eigenaar)}> heeft een eigenaar</label>
      <label class="vakje"><input type="checkbox" name="recent" value="1"${vink(filters.recent)}> aangemaakt in laatste 30 dagen</label>
    </div>`;

    const inhoud = `
  ${renderKruimels('Teams')}
  <section class="pagina-kop">
    <h2>Teams (tabel <code>teams</code>)</h2>
    <p>${rijen.length} resultaat/resultaten gevonden${query.q ? ` voor zoekterm “${escapeHtml(query.q)}”` : ''}. Klik op een teamnaam om de teamleden te zien.</p>
  </section>
  ${renderSortForm({ actie: '/teams', query, sortOpties, standaardSort: 'name', placeholder: 'zoek op teamnaam…', extraVeldenHtml })}
  ${renderTabel(['ID', 'Teamnaam', 'Eigenaar', 'Aantal leden', 'Aangemaakt op'], rijen)}
  ${renderGemeenschappelijkeLinks()}`;
    renderPagina({ titel: 'Teams', actief: 'teams', actiefUrl: req.originalUrl, bodyClass: 'page-teams', inhoud }, res);
  }));

  // pagina 3: tabel team_members (gekoppeld met users en teams), ook met sorteren en zoeken
  app.get(['/leden', '/leden.html'], wrap(async (req, res) => {
    const sortOpties = {
      gebruiker: { label: 'gebruikersnaam', sql: 'LOWER(u.username)' },
      team: { label: 'teamnaam', sql: 'LOWER(t.name)' },
      id: { label: 'lidmaatschap-id', sql: 'tm.id' }
    };
    const query = {
      q: eenString(req.query.q).trim().slice(0, 80),
      sort: eenString(req.query.sort, 'gebruiker'),
      order: eenString(req.query.order, 'asc') === 'desc' ? 'desc' : 'asc'
    };
    const { kolomSql, richting } = sortLinks(sortOpties, query, 'gebruiker');
    const params = [];
    const conds = [];
    if (query.q) {
      params.push('%' + escapeLike(query.q) + '%');
      conds.push(`(u.username ILIKE $${params.length} ESCAPE E'\\\\' OR t.name ILIKE $${params.length} ESCAPE E'\\\\')`);
    }
    const whereSql = conds.length > 0 ? 'WHERE ' + conds.join(' AND ') : '';
    const result = await voerUit(pool, `
      SELECT tm.id, u.username AS gebruiker, t.name AS team
      FROM team_members tm
      JOIN users u ON u.id = tm.user_id
      JOIN teams t ON t.id = tm.team_id
      ${whereSql}
      ORDER BY ${kolomSql} ${richting} NULLS LAST, tm.id ASC
      LIMIT 200`, params);
    const rijen = result.rows.map((l) => `<tr>
      <td>${l.id}</td>
      <td><a href="/gebruikers?q=${encodeURIComponent(l.gebruiker)}">${escapeHtml(l.gebruiker)}</a></td>
      <td><a href="/teams?q=${encodeURIComponent(l.team)}">${escapeHtml(l.team)}</a></td>
    </tr>`);
    const inhoud = `
  ${renderKruimels('Teamleden')}
  <section class="pagina-kop">
    <h2>Teamleden (tabel <code>team_members</code>)</h2>
    <p>${rijen.length} resultaat/resultaten gevonden${query.q ? ` voor zoekterm “${escapeHtml(query.q)}”` : ''}. Klik op een gebruiker of team om naar die pagina te springen.</p>
  </section>
  ${renderSortForm({ actie: '/leden', query, sortOpties, standaardSort: 'gebruiker', placeholder: 'zoek op gebruiker of team…' })}
  ${renderTabel(['ID', 'Gebruiker', 'Team'], rijen)}
  ${renderGemeenschappelijkeLinks()}`;
    renderPagina({ titel: 'Teamleden', actief: 'leden', actiefUrl: req.originalUrl, bodyClass: 'page-leden', inhoud }, res);
  }));

  // pagina 4 (B3): formulier om gegevens toe te voegen met validatie en spam-beveiliging
  app.get(['/toevoegen', '/toevoegen.html'], wrap(async (req, res) => {
    const inhoud = await renderToevoegenInhoud(pool, { gelukt: eenString(req.query.toegevoegd) === '1' });
    renderPagina({ titel: 'Toevoegen', actief: 'toevoegen', actiefUrl: req.originalUrl, bodyClass: 'page-toevoegen', inhoud }, res);
  }));

  const parseFormulier = (req, res, next) => {
    express.urlencoded({ extended: false, limit: '20kb' })(req, res, (err) => {
      if (err) {
        const inhoud = `<section class="kaart fout-kaart"><h2>Formulier ongeldig of te groot</h2><p>De verzonden gegevens konden niet gelezen worden of waren te groot. <a href="/toevoegen">Terug naar het formulier</a>.</p></section>`;
        renderPagina({ titel: 'Formulierfout', actief: 'toevoegen', bodyClass: 'page-toevoegen', inhoud, statusCode: 400 }, res);
        return;
      }
      next();
    });
  };

  app.post('/toevoegen', parseFormulier, wrap(async (req, res) => {
    const body = req.body || {};

    // 1) honeypot: spambots vullen dit onzichtbare veld wel in, mensen niet
    if (eenString(body.website).trim() !== '') {
      return res.redirect(303, '/toevoegen');
    }

    // 2) rate limit per IP: max 1 per 30 seconden en max 5 per 10 minuten
    const limiet = controleerRateLimit(clientIpVanVerzoek(req));
    if (!limiet.ok) {
      const inhoud = await renderToevoegenInhoud(pool, {
        waarden: { naam: eenString(body.naam).slice(0, 50), categorie: eenString(body.categorie), titel: eenString(body.titel).slice(0, 100), bericht: eenString(body.bericht).slice(0, 1000) },
        fouten: [limiet.fout]
      });
      return renderPagina({ titel: 'Toevoegen – te veel verzoeken', actief: 'toevoegen', bodyClass: 'page-toevoegen', inhoud, statusCode: limiet.code }, res);
    }

    // 3) tijd-beveiliging via ondertekend verborgen token (min 3 sec, max 2 uur)
    const tokenCheck = controleerFormToken(body.form_token);
    if (!tokenCheck.ok) {
      const inhoud = await renderToevoegenInhoud(pool, {
        waarden: { naam: eenString(body.naam).slice(0, 50), categorie: eenString(body.categorie), titel: eenString(body.titel).slice(0, 100), bericht: eenString(body.bericht).slice(0, 1000) },
        fouten: [tokenCheck.fout]
      });
      return renderPagina({ titel: 'Toevoegen – formulierfout', actief: 'toevoegen', bodyClass: 'page-toevoegen', inhoud, statusCode: 400 }, res);
    }

    // 4) server-side inputvalidatie
    const { fouten, waarden } = valideerInvoer(body);
    if (fouten.length > 0) {
      const inhoud = await renderToevoegenInhoud(pool, { waarden, fouten });
      return renderPagina({ titel: 'Toevoegen – controle invoer', actief: 'toevoegen', bodyClass: 'page-toevoegen', inhoud, statusCode: 400 }, res);
    }

    // 5) dubbele berichten (dezelfde naam+titel+bericht) binnen 24 uur blokkeren
    const dubbel = await voerUit(pool, `
      SELECT id FROM suggestions
      WHERE LOWER(naam) = LOWER($1) AND LOWER(titel) = LOWER($2) AND LOWER(bericht) = LOWER($3)
        AND created_at > NOW() - INTERVAL '24 hours'
      LIMIT 1`, [waarden.naam, waarden.titel, waarden.bericht]);
    if (dubbel.rows.length > 0) {
      const inhoud = await renderToevoegenInhoud(pool, {
        waarden,
        fouten: ['Dit exacte bericht is al eerder toegevoegd (dubbele invoer wordt tegengehouden).']
      });
      return renderPagina({ titel: 'Toevoegen – dubbel bericht', actief: 'toevoegen', bodyClass: 'page-toevoegen', inhoud, statusCode: 409 }, res);
    }

    // veilig invoegen met prepared statement (parameters $1 t/m $4)
    await voerUit(pool, `
      INSERT INTO suggestions (naam, categorie, titel, bericht)
      VALUES ($1, $2, $3, $4)`, [waarden.naam, waarden.categorie, waarden.titel, waarden.bericht]);

    // Post/Redirect/Get: voorkomt dat opnieuw laden van de pagina het formulier opnieuw verstuurt
    res.redirect(303, '/toevoegen?toegevoegd=1');
  }));
}

module.exports = { register, escapeHtml, renderMenu, renderPagina };

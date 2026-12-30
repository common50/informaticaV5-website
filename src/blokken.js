// centraal bestand voor de schoolpagina's (het "blokken.php" van onze js-site).
// alle db-toegang voor deze pagina's, het menu en de gedeelde html-layout
// staan hier op één plek zodat je het maar op één plek hoeft aan te passen.
// beveiligd tegen directe toegang via http (zie registerDirecteToegangBlokkade hieronder).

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

const MENU_ITEMS = [
  { href: '/school', label: 'Overzicht', key: 'overzicht' },
  { href: '/gebruikers', label: 'Gebruikers', key: 'gebruikers' },
  { href: '/teams', label: 'Teams', key: 'teams' },
  { href: '/leden', label: 'Teamleden', key: 'leden' }
];

// het hoofdmenu staat centraal in blokken.js: aanpassen hier past het op elke pagina aan
function renderMenu(actief) {
  const links = MENU_ITEMS.map((item) => {
    const huidig = item.key === actief;
    const klasse = huidig ? 'menu-link actief' : 'menu-link';
    const aria = huidig ? ' aria-current="page"' : '';
    return `<li class="menu-item"><a class="${klasse}" href="${item.href}"${aria}>${item.label}</a></li>`;
  }).join('\n');
  return `<nav class="hoofdmenu" aria-label="Hoofdmenu">
  <ul class="menu-lijst">
${links}
    <li class="menu-item"><a class="menu-link chat-link" href="/">Naar de chat</a></li>
  </ul>
</nav>`;
}

function renderPagina({ titel, actief, bodyClass, inhoud, statusCode = 200 }, res) {
  const html = `<!doctype html>
<html lang="nl">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(titel)} – school overzicht</title>
  <link rel="stylesheet" href="/school.css">
</head>
<body class="school-pagina ${escapeHtml(bodyClass)}">
  <a class="skip-link" href="#inhoud">Spring naar inhoud</a>
  <header class="site-header">
    <h1>School database overzicht</h1>
    <p class="ondertitel">Live gegevens uit PostgreSQL via Node.js (centraal via blokken.js)</p>
    ${renderMenu(actief)}
  </header>
  <main id="inhoud" class="container">
${inhoud}
  </main>
  <footer class="site-footer">
    <p>Gedeeld menu en layout vanuit <code>blokken.js</code> · <a href="/">terug naar inloggen chat</a></p>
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
    ${extraVeldenHtml}
    <button type="submit" class="knop">Zoeken / sorteren</button>
    <a class="knop secundair" href="${actie}">Wissen</a>
  </div>
</form>`;
}

function renderTabel(koppen, rijenHtml, leegTekst) {
  const kopHtml = koppen.map((k) => `<th scope="col">${escapeHtml(k)}</th>`).join('');
  const bodyHtml = rijenHtml.length > 0
    ? rijenHtml.join('\n')
    : `<tr><td colspan="${koppen.length}" class="leeg">Geen resultaten gevonden voor deze zoekopdracht.</td></tr>`;
  return `<div class="tabel-wrapper">
  <table class="data-tabel">
    <thead><tr>${kopHtml}</tr></thead>
    <tbody>
${bodyHtml}
    </tbody>
  </table>
</div>`;
}

function register(app, pool) {
  pool.on('error', (err) => {
    console.error('onverwachte fout in database pool:', err.message);
  });

  app.use(expressUrlencoded());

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

  app.get('/school', wrap(async (req, res) => {
    const result = await voerUit(pool, `SELECT
      (SELECT COUNT(*)::int FROM users) AS aantal_gebruikers,
      (SELECT COUNT(*)::int FROM teams) AS aantal_teams,
      (SELECT COUNT(*)::int FROM team_members) AS aantal_leden`);
    const r = result.rows[0] || { aantal_gebruikers: 0, aantal_teams: 0, aantal_leden: 0 };
    const inhoud = `
  <section class="intro-blok">
    <h2>Welkom bij het database-overzicht</h2>
    <p>Deze pagina's halen live gegevens op uit drie verschillende tabellen in PostgreSQL: <code>users</code>, <code>teams</code> en <code>team_members</code>. Gebruik het menu hierboven om te navigeren, of gebruik sorteren en zoeken op elke pagina.</p>
  </section>
  <section class="kaarten-rij" aria-label="Aantallen uit de database">
    <a class="stat-kaart" href="/gebruikers"><span class="stat-getal">${r.aantal_gebruikers}</span><span class="stat-label">gebruikers (tabel users)</span></a>
    <a class="stat-kaart" href="/teams"><span class="stat-getal">${r.aantal_teams}</span><span class="stat-label">teams (tabel teams)</span></a>
    <a class="stat-kaart" href="/leden"><span class="stat-getal">${r.aantal_leden}</span><span class="stat-label">teamleden (tabel team_members)</span></a>
  </section>`;
    renderPagina({ titel: 'Overzicht', actief: 'overzicht', bodyClass: 'page-school', inhoud, statusCode: 200 }, res);
  }));

  // pagina 1: tabel users, met aanpasbaar sorteerscriterium en zoekopdracht
  app.get('/gebruikers', wrap(async (req, res) => {
    const sortOpties = {
      username: { label: 'gebruikersnaam', sql: 'LOWER(u.username)' },
      coins: { label: 'poespunten', sql: 'u.coins' },
      created_at: { label: 'aanmaakdatum', sql: 'u.created_at' },
      id: { label: 'id', sql: 'u.id' }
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
    const whereSql = conds.length > 0 ? 'WHERE ' + conds.join(' AND ') : '';
    const result = await voerUit(pool, `
      SELECT u.id, u.username, u.is_admin, u.coins, u.created_at
      FROM users u
      ${whereSql}
      ORDER BY ${kolomSql} ${richting} NULLS LAST, u.id ASC
      LIMIT 200`, params);
    const rijen = result.rows.map((u) => `<tr>
      <td>${u.id}</td>
      <td>${escapeHtml(u.username)}</td>
      <td>${u.is_admin ? 'beheerder' : 'gebruiker'}</td>
      <td>${escapeHtml(u.coins)}</td>
      <td>${formatDatum(u.created_at)}</td>
    </tr>`);
    const inhoud = `
  <section class="pagina-kop">
    <h2>Gebruikers (tabel <code>users</code>)</h2>
    <p>${rijen.length} resultaat/resultaten gevonden${query.q ? ` voor zoekterm “${escapeHtml(query.q)}”` : ''}.</p>
  </section>
  ${renderSortForm({ actie: '/gebruikers', query, sortOpties, standaardSort: 'username', placeholder: 'zoek op gebruikersnaam…' })}
  ${renderTabel(['ID', 'Gebruikersnaam', 'Rol', 'Poespunten', 'Aangemaakt op'], rijen)}`;
    renderPagina({ titel: 'Gebruikers', actief: 'gebruikers', bodyClass: 'page-gebruikers', inhoud, statusCode: 200 }, res);
  }));

  // pagina 2: tabel teams, met aanpasbaar sorteerscriterium en zoekopdracht
  app.get('/teams', wrap(async (req, res) => {
    const sortOpties = {
      name: { label: 'teamnaam', sql: 'LOWER(t.name)' },
      leden: { label: 'aantal leden', sql: 'aantal_leden' },
      created_at: { label: 'aanmaakdatum', sql: 't.created_at' },
      id: { label: 'id', sql: 't.id' }
    };
    const query = {
      q: eenString(req.query.q).trim().slice(0, 80),
      sort: eenString(req.query.sort, 'name'),
      order: eenString(req.query.order, 'asc') === 'desc' ? 'desc' : 'asc'
    };
    const { kolomSql, richting } = sortLinks(sortOpties, query, 'name');
    const params = [];
    const conds = [];
    if (query.q) {
      params.push('%' + escapeLike(query.q) + '%');
      conds.push(`t.name ILIKE $${params.length} ESCAPE E'\\\\'`);
    }
    const whereSql = conds.length > 0 ? 'WHERE ' + conds.join(' AND ') : '';
    const result = await voerUit(pool, `
      SELECT t.id, t.name, t.created_at, u.username AS eigenaar, COUNT(tm.id)::int AS aantal_leden
      FROM teams t
      LEFT JOIN users u ON u.id = t.owner_id
      LEFT JOIN team_members tm ON tm.team_id = t.id
      ${whereSql}
      GROUP BY t.id, u.username
      ORDER BY ${kolomSql} ${richting} NULLS LAST, t.id ASC
      LIMIT 200`, params);
    const rijen = result.rows.map((t) => `<tr>
      <td>${t.id}</td>
      <td>${escapeHtml(t.name)}</td>
      <td>${escapeHtml(t.eigenaar || 'onbekend')}</td>
      <td>${t.aantal_leden}</td>
      <td>${formatDatum(t.created_at)}</td>
    </tr>`);
    const inhoud = `
  <section class="pagina-kop">
    <h2>Teams (tabel <code>teams</code>)</h2>
    <p>${rijen.length} resultaat/resultaten gevonden${query.q ? ` voor zoekterm “${escapeHtml(query.q)}”` : ''}.</p>
  </section>
  ${renderSortForm({ actie: '/teams', query, sortOpties, standaardSort: 'name', placeholder: 'zoek op teamnaam…' })}
  ${renderTabel(['ID', 'Teamnaam', 'Eigenaar', 'Aantal leden', 'Aangemaakt op'], rijen)}`;
    renderPagina({ titel: 'Teams', actief: 'teams', bodyClass: 'page-teams', inhoud, statusCode: 200 }, res);
  }));

  // pagina 3: tabel team_members (gekoppeld met users en teams), ook met sorteren en zoeken
  app.get('/leden', wrap(async (req, res) => {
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
      <td>${escapeHtml(l.gebruiker)}</td>
      <td>${escapeHtml(l.team)}</td>
    </tr>`);
    const inhoud = `
  <section class="pagina-kop">
    <h2>Teamleden (tabel <code>team_members</code>)</h2>
    <p>${rijen.length} resultaat/resultaten gevonden${query.q ? ` voor zoekterm “${escapeHtml(query.q)}”` : ''}.</p>
  </section>
  ${renderSortForm({ actie: '/leden', query, sortOpties, standaardSort: 'gebruiker', placeholder: 'zoek op gebruiker of team…' })}
  ${renderTabel(['ID', 'Gebruiker', 'Team'], rijen)}`;
    renderPagina({ titel: 'Teamleden', actief: 'leden', bodyClass: 'page-leden', inhoud, statusCode: 200 }, res);
  }));
}

function expressUrlencoded() {
  const express = require('express');
  return express.urlencoded({ extended: false, limit: '20kb' });
}

module.exports = { register, escapeHtml, renderMenu, renderPagina };

const THEMES = [
  { id: 'light', name: 'licht', group: "lichte thema's" },
  { id: 'ocean', name: 'oceaan (blauw)', group: "lichte thema's" },
  { id: 'latte', name: 'latte (crème)', group: "lichte thema's" },
  { id: 'sakura', name: 'sakura (roze)', group: "lichte thema's" },
  { id: 'dark', name: 'donker', group: "donkere thema's" },
  { id: 'midnight', name: 'middernacht (blauw)', group: "donkere thema's" },
  { id: 'forest', name: 'bos (groen)', group: "donkere thema's" },
  { id: 'sunset', name: 'zonsondergang (paars/oranje)', group: "donkere thema's" },
  { id: 'hc-dark', name: 'hoog contrast', group: "donkere thema's" },
  { id: 'cb-rg', name: 'rood-groen blind (blauw/oranje)', group: 'kleurenblind licht' },
  { id: 'cb-tritan', name: 'blauw-geel blind (teal/rood)', group: 'kleurenblind licht' },
  { id: 'cb-mono', name: 'hoog contrast grijstinten (zonder kleur)', group: 'kleurenblind licht' },
  { id: 'cb-dark', name: 'blauw/oranje (Okabe-Ito)', group: 'kleurenblind donker' },
  { id: 'cb-tritan-dark', name: 'blauw-geel blind donker (roze/teal)', group: 'kleurenblind donker' },
  { id: 'cb-mono-dark', name: 'grijstinten donker (zonder kleur)', group: 'kleurenblind donker' }
];

function isValidTheme(id) {
  return THEMES.some((t) => t.id === id);
}

function getSavedTheme() {
  try {
    const saved = localStorage.getItem('theme');
    return isValidTheme(saved) ? saved : 'light';
  } catch {
    return 'light';
  }
}

function applyTheme(id, save = true) {
  const theme = isValidTheme(id) ? id : 'light';
  document.documentElement.dataset.theme = theme;
  document.documentElement.classList.toggle('dark', theme === 'dark');
  if (save) {
    try { localStorage.setItem('theme', theme); } catch {}
  }
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
    window.dispatchEvent(new CustomEvent('themechange', { detail: theme }));
  }
  return theme;
}

applyTheme(getSavedTheme(), false);

if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('storage', (e) => {
    if (e.key === 'theme') applyTheme(getSavedTheme(), false);
  });
}

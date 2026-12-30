const THEMES = [
  { id: 'light', name: 'licht', group: 'standaard' },
  { id: 'dark', name: 'donker', group: 'standaard' },
  { id: 'ocean', name: 'oceaan (licht blauw)', group: "extra thema's" },
  { id: 'latte', name: 'latte (warm crème)', group: "extra thema's" },
  { id: 'sakura', name: 'sakura (zacht roze)', group: "extra thema's" },
  { id: 'midnight', name: 'middernacht (donker blauw)', group: "extra thema's" },
  { id: 'forest', name: 'bos (donker groen)', group: "extra thema's" },
  { id: 'sunset', name: 'zonsondergang (paars/oranje)', group: "extra thema's" },
  { id: 'cb-rg', name: 'rood-groen blind (blauw/oranje)', group: 'kleurenblind-vriendelijk' },
  { id: 'cb-tritan', name: 'blauw-geel blind (teal/rood)', group: 'kleurenblind-vriendelijk' },
  { id: 'cb-dark', name: 'kleurenblind donker (blauw/oranje)', group: 'kleurenblind-vriendelijk' },
  { id: 'cb-mono', name: 'hoog contrast grijstinten (zonder kleur)', group: 'kleurenblind-vriendelijk' }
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

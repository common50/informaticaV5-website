document.addEventListener('change', (e) => {
  const el = e.target;
  if (el && el.matches('[data-autosubmit]') && el.form) {
    if (el.form.requestSubmit) el.form.requestSubmit();
    else el.form.submit();
  }
});

// sluit het pull-down submenu netjes als je erbuiten klikt of op Escape drukt
document.addEventListener('click', (e) => {
  document.querySelectorAll('details.submenu[open]').forEach((d) => {
    if (!d.contains(e.target)) d.removeAttribute('open');
  });
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    document.querySelectorAll('details.submenu[open]').forEach((d) => {
      d.removeAttribute('open');
      const titel = d.querySelector('.submenu-titel');
      if (titel && d.contains(document.activeElement)) titel.focus();
    });
  }
});

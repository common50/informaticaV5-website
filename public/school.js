document.addEventListener('change', (e) => {
  const el = e.target;
  if (el && el.matches('[data-autosubmit]') && el.form) {
    el.form.requestSubmit ? el.form.requestSubmit() : el.form.submit();
  }
});

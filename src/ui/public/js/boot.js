// Apply persisted UI Scale + theme before Alpine mounts so first paint
// is sized + themed correctly. localStorage-backed (per-browser preference).
(function () {
  var scale = localStorage.getItem('purgebot-ui-scale') || '1';
  if (scale !== '1' && CSS.supports('zoom', '1')) document.documentElement.style.zoom = scale;
  var theme = localStorage.getItem('purgebot-theme') || 'dark';
  document.documentElement.setAttribute('data-theme', theme === 'light' ? 'light' : 'dark');
})();

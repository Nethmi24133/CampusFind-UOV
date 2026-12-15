// Apply the saved theme before first paint to avoid a light/dark flash.
(function () {
  var saved = null;
  try { saved = localStorage.getItem('campusfind-theme'); } catch (e) {}
  var dark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  document.documentElement.setAttribute('data-theme', saved || (dark ? 'dark' : 'light'));
})();

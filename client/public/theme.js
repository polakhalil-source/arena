// Runs before the first paint, so that nobody sees the wrong look flash by. The app goes on from here in src/lib/theme.js.
(function () {
  var choice = null;
  try { choice = localStorage.getItem('arena-theme'); } catch (e) { /* the device decides */ }
  var dark = choice ? choice === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  // The bar of the browser: --stage-plain of the dark look in src/index.css, which has not loaded yet.
  if (dark) document.querySelector('meta[name="theme-color"]').content = '#1a0e31';
})();

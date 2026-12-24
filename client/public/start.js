// Runs before the first paint, so that nobody sees the wrong look or the wrong language flash by.
// The app goes on from here in src/lib/theme.js and src/lib/i18n.js.
(function () {
  var root = document.documentElement;
  var stored = function (key) { try { return localStorage.getItem(key); } catch (e) { return null; /* the device decides */ } };

  var look = stored('arena-theme');
  var dark = look ? look === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
  root.dataset.theme = dark ? 'dark' : 'light';
  // The bar of the browser: --stage-plain of the dark look in src/index.css, which has not loaded yet.
  if (dark) document.querySelector('meta[name="theme-color"]').content = '#1a0e31';

  if ((stored('arena-language') || navigator.language || '').slice(0, 2) === 'ar') {
    root.lang = 'ar';
    root.dir = 'rtl';
  }
})();

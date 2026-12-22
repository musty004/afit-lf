// Sets the saved theme before the page paints, so there is no flash. Dark is the default.
(function () {
  var t = 'dark';
  try { var s = localStorage.getItem('lfhub-theme'); if (s === 'light' || s === 'dark') t = s; } catch (e) {}
  document.documentElement.dataset.theme = t;
  var m = document.querySelector('meta[name="theme-color"]');
  if (m) m.setAttribute('content', t === 'dark' ? '#0c1524' : '#edf1f6');
})();

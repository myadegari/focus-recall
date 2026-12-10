// First-paint theme: follow the system (or the saved browser-preview choice) before React
// loads, so the window never flashes the wrong colour. External file, not inline, so the
// strict production CSP (script-src 'self') allows it. The store takes over after boot.
try {
  var dark = matchMedia('(prefers-color-scheme: dark)').matches
  var t = localStorage.getItem('focus-recall')
  if (t) {
    var c = JSON.parse(t).cfg || {}
    if (c.theme) dark = c.theme == 'dark'
    if (c.lang) document.documentElement.lang = c.lang
  }
  document.documentElement.classList.toggle('dark', dark)
} catch (e) {}

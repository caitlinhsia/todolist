// A small window that stays on top of other apps (Document Picture-in-Picture: Chrome and Edge on a computer).
// app.js decides what it says; this file only looks after the window.
(root => {
  let win = null, shown = '';
  const supported = () => 'documentPictureInPicture' in window;
  const isOpen = () => !!win;

  // Call from a tap: browsers only open the window then.
  async function open({ tap, tick, closed }) {
    const w = await documentPictureInPicture.requestWindow({ width: 340, height: 230 });
    win = w; shown = '';
    const doc = w.document, css = doc.createElement('link');
    css.rel = 'stylesheet';
    css.href = new URL('style.css', location.href).href;
    doc.head.append(css);
    doc.title = 'Just This';
    doc.documentElement.lang = 'en';
    const theme = document.documentElement.dataset.theme;
    if (theme) doc.documentElement.dataset.theme = theme;
    doc.body.className = 'float';
    doc.addEventListener('click', tap);
    // This window is always visible, so its clock keeps time when the app's own tab is slowed down.
    w.setInterval(tick, 1000);
    w.addEventListener('pagehide', () => { if (win === w) win = null; closed(); });
  }
  // Only redraws when something changed, so a button is never swapped out mid-click.
  function paint(html, minutes) {
    if (!win) return;
    const body = win.document.body;
    win.document.documentElement.dataset.scene = document.documentElement.dataset.scene;
    if (html !== shown) {
      const had = win.document.activeElement?.dataset?.a;
      body.innerHTML = shown = html;
      if (had) body.querySelector(`[data-a="${had}"]`)?.focus();
    }
    body.querySelector('.wedge')?.setAttribute('stroke-dasharray', `${Math.max(0, minutes)} 60`);
  }
  root.Float = { supported, isOpen, open, paint, close: () => win?.close() };
})(globalThis);

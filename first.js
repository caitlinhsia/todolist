// Runs before anything is drawn, so the app opens in its own colours instead of starting dark and changing.
// scene.js takes over from here. The hours are when its sky is half way between day and night.
(root => {
  const SCENES = ['sea', 'pond', 'peak'], DAWN = 5.75, DUSK = 18.25;
  // From what's saved, and the hour: { scene, shade, light }.
  function first(raw, hour) {
    let s = null;
    try { s = JSON.parse(raw); } catch {}
    const shade = ['light', 'dark'].includes(s?.shade) ? s.shade : '';
    return { scene: SCENES.includes(s?.scene) ? s.scene : 'sea', shade, light: shade === 'light' || shade !== 'dark' && hour > DAWN && hour < DUSK };
  }
  if (typeof module !== 'undefined' && module.exports) { module.exports = { first }; return; }
  let raw = null;
  try { raw = localStorage.getItem('just-this'); } catch {}
  const now = new Date(), html = document.documentElement, { scene, light } = root.First = first(raw, now.getHours() + now.getMinutes() / 60);
  html.dataset.scene = scene; html.dataset.theme = light ? 'light' : 'dark';
  html.toggleAttribute('data-light', light);
  document.querySelector('meta[name=theme-color]').content = getComputedStyle(html).getPropertyValue('--bg').trim();
})(globalThis);

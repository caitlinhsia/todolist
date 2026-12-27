// Runs before anything is drawn, so the page opens in its own colours instead of turning from dark to light. Kept short: the page waits for it.
(root => {
  const ease = (a, b, v) => { const x = Math.min(1, Math.max(0, (v - a) / (b - a))); return x * x * (3 - 2 * x); };
  // What the light is doing at this hour: night falls and lifts over an hour and a half, and the morning's warmth fades by eleven.
  const sky = h => ({ night: Math.max(ease(17.5, 19, h), 1 - ease(5, 6.5, h)), dawn: ease(5, 6.5, h) * (1 - ease(9, 11, h)) });
  // From the raw save. Quotes inside someone's own words are written \" there, so these can only be the settings themselves.
  const opening = (raw, h) => {
    const shade = /"shade":"(light|dark)"/.exec(raw)?.[1];
    return { scene: /"scene":"(sea|pond|peak)"/.exec(raw)?.[1] || 'sea', light: shade ? shade === 'light' : sky(h).night < .5 };
  };
  if (typeof module !== 'undefined' && module.exports) { module.exports = { sky, opening }; return; }
  let raw = '';
  try { raw = localStorage.getItem('just-this') || ''; } catch {}
  const d = new Date(), { scene, light } = opening(raw, d.getHours() + d.getMinutes() / 60), html = document.documentElement;
  html.dataset.scene = scene; html.dataset.theme = light ? 'light' : 'dark'; html.toggleAttribute('data-light', light);
  // On an iPhone or iPad, a larger text size chosen in its settings is used here too. Other browsers do this by themselves.
  const size = () => {
    if (!root.CSS?.supports?.('font', '-apple-system-body') || !matchMedia('(hover:none)').matches) return;
    html.style.font = '-apple-system-body';
    const by = parseFloat(getComputedStyle(html).fontSize) / 17;
    html.style.font = '';
    html.style.fontSize = by > 1 ? `${Math.round(Math.min(by, 1.5) * 100)}%` : '';
  };
  size(); addEventListener('pageshow', size); document.addEventListener('visibilitychange', () => { if (!document.hidden) size(); });
  document.querySelector('meta[name=theme-color]').content = getComputedStyle(html).getPropertyValue('--bg').trim();
  root.Daylight = { sky };
  // The tabs show before the app has loaded. A press on a button before it's ready is held, then goes ahead.
  let ready = '';
  const held = new Set(), hold = e => { const b = e.target.closest?.('button'); if (b && !(ready && b.matches(ready))) { e.preventDefault(); e.stopImmediatePropagation(); held.add(b); } };
  addEventListener('click', hold, true);
  // The page may have been drawn again since a button was pressed, so its twin is found.
  const now = b => b.isConnected ? b : [...document.querySelectorAll('button[data-a]')].find(x => x.dataset.a === b.dataset.a && x.dataset.id === b.dataset.id);
  // some(): these buttons work already. go(): everything is here. stop(): nothing is waited for any more.
  root.Held = {
    some(which) { ready = which; },
    go() { const all = [...held]; root.Held.stop(); for (const b of all) now(b)?.click(); },
    stop() { removeEventListener('click', hold, true); held.clear(); }
  };
})(globalThis);

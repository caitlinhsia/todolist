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
  document.querySelector('meta[name=theme-color]').content = getComputedStyle(html).getPropertyValue('--bg').trim();
  root.Daylight = { sky };
  // The tabs show before the app has loaded. A press on a button before it's ready is held, then goes ahead.
  const held = new Set(), hold = e => { const b = e.target.closest?.('button'); if (b) { e.preventDefault(); e.stopImmediatePropagation(); held.add(b); } };
  addEventListener('click', hold, true);
  root.Held = { go() { removeEventListener('click', hold, true); for (const b of held) if (b.isConnected) b.click(); held.clear(); } };
})(globalThis);

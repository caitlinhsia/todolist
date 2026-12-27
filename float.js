// The mini player: a small window that stays on top of other apps, with the scene, the time left and the task.
// (Document Picture-in-Picture: Chrome and Edge on a computer.) app.js decides what it says; this file looks after the window.
(root => {
  let win = null, shown = {}, opening = null, painted = 0;
  const supported = () => 'documentPictureInPicture' in window;
  // Asks the window itself: another copy of the app can take it over, and not every computer says so.
  const isOpen = () => !!win && !win.closed;

  // Colours and lettering come from style.css and light.css; the arrangement is only used here.
  // Three shapes: the ring with the words beside it, the ring with the words under it, and one line for a window shrunk right down.
  const LOOK = `
html{overflow:hidden!important}
body.mini{--ringed:min(100vh - 36px,36vw,300px);height:100vh;min-height:0;padding:0 clamp(12px,5vw,28px);overflow:hidden;color:var(--ink);background:var(--bg);display:grid;grid-template-columns:auto minmax(0,1fr);gap:0 clamp(14px,5vw,30px);align-items:center;isolation:isolate}
/* The scene is round, inside the ring, and veiled so the time is easy to read over it. */
.mini .dial{position:relative;color:inherit}
.mini canvas{position:absolute;z-index:-2;inset:3.5%;width:93%;height:93%;display:block;border-radius:50%}
.dial .pane{display:block;position:absolute;z-index:-1;inset:3%;border-radius:50%;background:radial-gradient(closest-side,color-mix(in srgb,var(--bg) 62%,transparent) 55%,color-mix(in srgb,var(--bg) 24%,transparent))}
.dial{width:var(--ringed);transition:none}.mini .dial::before{content:none}
.lit{stroke-dasharray:calc((1 - var(--gone,0))*60px) 200;stroke-dashoffset:calc(var(--gone,0)*-60px)}
.dial .marks .lit{stroke-width:2.6}.dial .marks .mark:not(.lit){stroke-width:1.6}
.left{font-weight:300;font-size:calc(var(--ringed)*.25);line-height:1;white-space:nowrap}.left.long{font-size:calc(var(--ringed)*.21)}
.left i{font-style:normal;display:inline-block;width:.58em;text-align:center}.left b{font-weight:300}
.beside{display:grid;gap:10px;align-content:center}
.say{display:grid;gap:3px}
.say h1{font-size:clamp(16px,min(5.4vw,9vh),26px);font-weight:400;line-height:1.3;letter-spacing:0;text-wrap:pretty;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden;padding-bottom:2px}
.note,.count{font-size:clamp(14px,min(4vw,6.6vh),18px);line-height:1.35}
.counting .count{font-size:clamp(17px,min(6vw,10vh),30px);order:-1}.counting .note{order:-2}
.mini :is(.say p,.do,.left,.say h1):empty{display:none}
/* What can be pressed keeps its place, unseen, until the pointer comes near or it's needed. */
.do{display:flex;flex-wrap:wrap;gap:4px;opacity:0;transition:opacity .2s}
.wait .do,.mini:hover .do,.do:focus-within,.counting .do,.stepping .do{opacity:1}
:is(.counting,.stepping):not(.wait,:hover,:focus-within) .do :not(.main){opacity:0}
@media(hover:none){.do{opacity:1}}
/* Until then the words sit in the middle. */
@media(hover:hover) and (min-height:170px){.say{transition:translate .2s}.mini:not(.wait,.counting,.stepping,:hover,:focus-within):has(.do button) .say{translate:0 23px}}
.do button{min-height:36px;min-width:0;padding:5px 13px;font-size:15px;white-space:nowrap;color:inherit}.do button:not(.main){padding-inline:8px}
.bar{display:none;position:absolute;inset:auto 0 0;height:2px;background:var(--track)}.bar i{display:block;height:100%;width:calc((1 - var(--gone,0))*100%);background:var(--ring)}
/* Nothing to time */
.idle{grid-template-columns:minmax(0,1fr)}.idle .dial{display:none}[data-scene] .idle .bar{display:none}
.mini.pulse::before{content:"";position:absolute;inset:0;z-index:2;pointer-events:none;box-shadow:inset 0 0 0 3px var(--ring);opacity:0;animation:pulse 1.2s ease-in-out 2}
@keyframes pulse{50%{opacity:1}}
@media(prefers-reduced-motion:reduce){.mini.pulse::before{animation:none;opacity:1}}
@media(max-width:299px) and (min-height:170px){
  body.mini{--ringed:min(100vh - 124px,72vw);grid-template-columns:minmax(0,1fr);align-content:center;justify-items:center;text-align:center;gap:8px}
  .mini:is(.counting,.stepping) .do:not(#x) :not(.main){opacity:1}
  .beside,.say{justify-items:center;gap:4px}.do{justify-content:center}.say h1{-webkit-line-clamp:2}}
@media(max-width:299px) and (min-height:170px) and (max-height:259px){.say .note{display:none}.say h1{-webkit-line-clamp:1}}
/* One line: the time, what it's for, and the ring laid flat along the foot. The buttons take the words' place. */
@media(max-height:169px){
  body.mini{gap:14px;padding-inline:14px}
  .dial{width:auto;height:auto;aspect-ratio:auto;display:block;container-type:normal}.mini .dial>:not(.left){display:none}
  .left,.left.long{font-size:clamp(27px,min(13vw,42vh),64px)}
  .bar{display:block}
  .beside{display:grid}.beside>*{grid-area:1/1;align-self:center}
  .say h1{-webkit-line-clamp:2;font-size:clamp(15px,min(5vw,17vh),20px)}.say{gap:0;transition:opacity .2s}
  .do{flex-wrap:nowrap;pointer-events:none}.wait .do,.mini:hover .do,.do:focus-within,.counting .do{pointer-events:auto}
  .mini:is(.wait,:hover,:focus-within):not(.counting):has(.do button) .say{opacity:0}
  .counting .beside{grid-template-columns:minmax(0,1fr) auto}.counting .beside .do{grid-area:1/2}.counting .say h1{-webkit-line-clamp:1}
  .counting .count{font-size:clamp(16px,min(5vw,20vh),24px)}.counting .do :not(.main){display:none}}
@media(max-width:379px){.do button,.do button:not(.main){padding-inline:7px}.wait .do [data-a=ticked]{display:none}}
@media(min-height:100px) and (max-height:169px) and (min-width:340px) and (max-width:459px){.stepping .count{display:none}.stepping .say h1{-webkit-line-clamp:3}}
/* The step stays in sight, with its button beside it if there's room. */
@media(max-height:169px) and (min-width:340px){.stepping .beside{grid-template-columns:minmax(0,1fr) auto;gap:0 10px}.stepping .beside .do{grid-area:1/2;pointer-events:auto}.stepping .do :not(.main){display:none}.mini.stepping:not(#x) .say{opacity:1}}
@media(max-height:169px) and (max-width:339px){.stepping:not(:hover,:focus-within) .do{opacity:0}}
/* Room for two lines: what it's waiting about stays in sight, over the button. */
@media(min-height:100px) and (max-height:169px){.wait:not(.counting) .beside>*{grid-area:auto}.wait:not(.counting) .beside{gap:6px}.mini.wait:not(.counting):has(.do button) .say{opacity:1}.wait:not(.counting) .say :is(.note,.count){display:none}}
@media(max-height:169px) and (max-width:339px){
  body.mini{gap:10px;padding-inline:12px}.do :not(.main),.counting .say :is(h1,.note){display:none}.counting .beside{gap:8px}
  .left,.left.long{font-size:min(10.5vw,34px)}.do .main{padding-inline:11px;font-size:14px}
  .counting .count{font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}}
@media(max-height:99px){.say .note,.mini:not(.counting) .say:has(h1:not(:empty)) .count,.counting .say h1{display:none}.say h1{-webkit-line-clamp:2;line-height:1.2}.do button{min-height:32px;padding-block:3px}}`;

  // The rules the app already has, handed over. The service worker doesn't look after this window, so a stylesheet or a font it asked for itself
  // would come from the network every time, and offline, or on a poor connection, it would open with no style at all.
  function borrow(file, doc) {
    const href = new URL(file, location.href).href, from = [...document.styleSheets].find(x => x.href === href);
    let rules;
    try { rules = [...from.cssRules]; } catch { // not here, or not readable
      const css = doc.createElement('link');
      css.rel = 'stylesheet'; css.href = href;
      return doc.head.append(css);
    }
    const css = doc.createElement('style'), faces = rules.filter(r => r instanceof CSSFontFaceRule);
    css.textContent = rules.filter(r => !faces.includes(r)).map(r => r.cssText).join('\n');
    doc.head.append(css);
    for (const { style } of faces) lend(style, href, doc);
  }
  // Fetched by the app, so it comes from the saved set. A font that can't be had leaves the next one in line.
  async function lend(style, href, doc) {
    try {
      const get = k => style.getPropertyValue(k), r = await fetch(new URL(/url\(["']?([^"')]+)/.exec(get('src'))[1], href));
      if (!r.ok) return;
      const more = { weight: 'font-weight', display: 'font-display', ascentOverride: 'ascent-override', descentOverride: 'descent-override', lineGapOverride: 'line-gap-override' };
      const face = new doc.defaultView.FontFace(get('font-family').replace(/["']/g, ''), await r.arrayBuffer(), Object.fromEntries(Object.entries(more).map(([k, v]) => [k, get(v)]).filter(([, v]) => v)));
      doc.fonts.add(face);
    } catch {}
  }

  // Call from a tap: browsers only open the window then.
  async function open({ tap, tick, closed }) {
    if (isOpen()) return;
    if (opening) return opening;
    let w;
    try { w = await (opening = documentPictureInPicture.requestWindow({ width: 340, height: 176 })); } finally { opening = null; }
    win = w; shown = {};
    const doc = w.document, look = doc.createElement('style');
    for (const f of ['style.css', 'light.css']) borrow(f, doc);
    look.textContent = LOOK;
    doc.head.append(look);
    doc.title = 'Just This';
    doc.documentElement.lang = 'en';
    dress(doc.documentElement);
    doc.body.className = 'mini';
    doc.body.innerHTML = '<div class="dial"><canvas aria-hidden="true"></canvas><div class="pane" aria-hidden="true"></div><svg class="marks" viewBox="0 0 200 200" aria-hidden="true"><circle class="mark" cx="100" cy="100" r="98"/><circle class="mark lit" cx="100" cy="100" r="98" pathLength="60" transform="rotate(-90 100 100)"/></svg><p class="left" role="timer"></p></div><div class="beside"><div class="say"><p class="note"></p><h1></h1><p class="count" role="status"></p></div><div class="do"></div></div><div class="bar" aria-hidden="true"><i></i></div>';
    Scene.view(doc.querySelector('canvas'), w);
    doc.addEventListener('click', tap);
    // This window is always visible, so its clock keeps time whenever the app's own window is hidden, covered or slowed down.
    w.setInterval(() => { if (Date.now() - painted > 1100) tick(); }, 500);
    w.addEventListener('pagehide', () => { if (win === w) win = null; closed(); });
  }
  // The same scene and colours as the app, light or dark.
  function dress(to) {
    const from = document.documentElement;
    for (const k of ['data-scene', 'data-theme', 'data-light']) { const v = from.getAttribute(k); if (v !== to.getAttribute(k)) v === null ? to.removeAttribute(k) : to.setAttribute(k, v); }
  }
  // Only touches what changed, so a button is never swapped out mid-click.
  function paint(next) {
    if (!isOpen()) return;
    painted = Date.now();
    const { body, documentElement } = win.document, q = c => body.querySelector(c);
    dress(documentElement);
    body.classList.toggle('wait', next.wait);
    body.classList.toggle('counting', !!next.counting);
    body.classList.toggle('stepping', !!next.stepping);
    body.classList.toggle('idle', !next.time);
    if (next.count !== shown.count) q('.count').textContent = next.count;
    if (next.title !== shown.title) q('h1').textContent = next.title;
    if (next.gone !== shown.gone) body.style.setProperty('--gone', next.gone);
    if (next.note !== shown.note) q('.note').textContent = next.note;
    if (next.time !== shown.time) { q('.left').innerHTML = next.time; q('.left').classList.toggle('long', next.time.split('<i>').length > 5); }
    if (next.btns !== shown.btns) {
      const had = win.document.activeElement?.dataset?.a;
      q('.do').innerHTML = next.btns;
      if (had) (q(`.do [data-a="${had}"]`) || q('.do button'))?.focus();
    }
    shown = next;
  }
  // A glow around the edge, to catch a wandering eye.
  function pulse() {
    const w = win;
    if (!w) return;
    w.document.body.classList.add('pulse');
    w.setTimeout(() => w.document.body.classList.remove('pulse'), 2400);
  }
  root.Float = { supported, isOpen, open, paint, pulse, close: () => win?.close() };
})(globalThis);

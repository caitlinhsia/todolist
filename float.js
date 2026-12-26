// The mini player: a small window that stays on top of other apps, with the scene, the time left and the task.
// (Document Picture-in-Picture: Chrome and Edge on a computer.) app.js decides what it says; this file looks after the window.
(root => {
  let win = null, shown = {}, opening = false;
  const supported = () => 'documentPictureInPicture' in window;
  const isOpen = () => !!win;

  // Colours and lettering come from style.css; the arrangement is only used here.
  const LOOK = `
body.mini{display:block;height:100dvh;min-height:0;overflow:hidden;color:#fff;background:var(--sky) var(--bg)}
.mini canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.mini::after{content:"";position:absolute;inset:0;pointer-events:none;background:linear-gradient(#0a162600 25%,#0a1626b8 78%,#0a1626d9)}
/* Something to read higher up, so the shade reaches higher too. */
.dim::after{background:linear-gradient(#0a162666,#0a162699 40%,#0a1626d9)}
.mini{--glow:#fbf1e0}[data-scene=peak] .mini{--glow:#fbe6df}
.say,.do{position:absolute;z-index:1;left:clamp(12px,5vw,28px);right:clamp(12px,5vw,28px)}
.say{bottom:clamp(20px,11vh,40px);text-align:center;text-shadow:0 1px 8px #0a1626cc}
.say p{line-height:1}
.say .left{font-size:clamp(34px,min(17vw,27vh),110px)}
.left i{font-style:normal;display:inline-block;width:.6em;text-align:center}.left b{font-weight:400}
.say h1{font-size:clamp(16px,min(5.6vw,9vh),32px);line-height:1.25;margin-top:6px;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}
.say .note{font-size:clamp(14px,4.2vw,20px);font-weight:600;line-height:1.3;margin-bottom:4px}
.say p:empty{display:none}
/* The Timer's sixty marks, in a row */
.bar{position:absolute;z-index:1;inset:auto clamp(12px,5vw,28px) clamp(7px,4vh,16px);height:clamp(6px,4vh,12px);background:#ffffff3d;--mark:repeating-linear-gradient(90deg,#000 0 1.5px,#0000 1.5px calc(100%/60));mask:var(--mark)}.bar i{display:block;height:100%;width:calc((1 - var(--gone,0))*100%);background:var(--glow)}
.do{top:clamp(10px,5vh,24px);display:flex;flex-wrap:wrap;justify-content:center;gap:8px;opacity:0;transition:opacity .15s}
.mini.pulse::before{content:"";position:absolute;inset:0;z-index:2;pointer-events:none;box-shadow:inset 0 0 0 5px #fff,inset 0 0 40px #fffc;opacity:0;animation:pulse .8s ease-in-out 3}
@keyframes pulse{50%{opacity:1}}
@media(prefers-reduced-motion:reduce){.mini.pulse::before{animation:none;opacity:1}}
.wait .do,.mini:hover .do,.do:focus-within{opacity:1}
@media(hover:none){.do{opacity:1}}
.do button{min-height:38px;min-width:0;padding:6px 16px;font-size:15px}
.do button{border-radius:12px}
.do .main{background:var(--glow);color:#12304c}
.do .line{background:#0a1626b3;color:#fff}
.do .line:hover:enabled{background:#0a1626d9}
/* Counting: the scene is the thing to see, so the words make room and the button stays put. */
.counting .do{opacity:1}
.counting .say{bottom:clamp(20px,11.5vh,44px)}
.counting .left{display:inline-block;font-size:clamp(20px,min(8vw,13vh),44px)}
.count{display:inline-block;margin-left:10px;font-size:clamp(14px,min(4.4vw,7vh),22px);font-weight:600}
.counting .say h1{font-size:clamp(14px,min(4.4vw,7vh),22px);-webkit-line-clamp:1;margin-top:4px}
.counting::after{background:linear-gradient(#0a162600 50%,#0a1626a6 72%,#0a1626d9)}
.counting.dim::after{background:linear-gradient(#0a162633,#0a162666 45%,#0a1626d9 80%)}
/* Shrunk right down: the time and one line of the task are enough. */
@media(max-height:195px){.say .note{display:none}.say h1{-webkit-line-clamp:1}.do{flex-wrap:nowrap;gap:6px}.do button{min-height:32px;padding:4px 11px;font-size:14px;white-space:nowrap}}`;

  // Call from a tap: browsers only open the window then.
  async function open({ tap, tick, closed }) {
    if (win || opening) return;
    opening = true;
    let w;
    try { w = await documentPictureInPicture.requestWindow({ width: 340, height: 220 }); } finally { opening = false; }
    win = w; shown = {};
    const doc = w.document, css = doc.createElement('link'), look = doc.createElement('style');
    css.rel = 'stylesheet';
    css.href = new URL('style.css', location.href).href;
    look.textContent = LOOK;
    doc.head.append(css, look);
    doc.title = 'Just This';
    doc.documentElement.lang = 'en';
    const theme = document.documentElement.dataset.theme;
    if (theme) doc.documentElement.dataset.theme = theme;
    doc.body.className = 'mini';
    doc.body.innerHTML = '<canvas aria-hidden="true"></canvas><div class="say"><p class="note"></p><p class="left" role="timer"></p><p class="count" role="status"></p><h1></h1></div><div class="do"></div><div class="bar" aria-hidden="true"><i></i></div>';
    Scene.view(doc.querySelector('canvas'), w);
    doc.addEventListener('click', tap);
    // This window is always visible, so its clock keeps time when the app's own tab is slowed down.
    w.setInterval(tick, 1000);
    w.addEventListener('pagehide', () => { if (win === w) win = null; closed(); });
  }
  // Only touches what changed, so a button is never swapped out mid-click.
  function paint(next) {
    if (!win) return;
    const { body, documentElement } = win.document, q = c => body.querySelector(c);
    documentElement.dataset.scene = document.documentElement.dataset.scene;
    body.classList.toggle('wait', next.wait);
    body.classList.toggle('dim', !!(next.wait || next.note));
    body.classList.toggle('counting', !!next.count);
    if (next.count !== shown.count) q('.count').textContent = next.count;
    if (next.title !== shown.title) q('h1').textContent = next.title;
    if (next.gone !== shown.gone) body.style.setProperty('--gone', next.gone);
    if (next.note !== shown.note) q('.note').textContent = next.note;
    if (next.time !== shown.time) q('.left').innerHTML = next.time;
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
    w.setTimeout(() => w.document.body.classList.remove('pulse'), 2600);
  }
  root.Float = { supported, isOpen, open, paint, pulse, close: () => win?.close() };
})(globalThis);

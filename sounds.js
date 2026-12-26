// Small sounds, made in the browser, so there are no audio files to load.
(root => {
  let ctx;
  // Browsers only allow sound after a tap, so this is called from one.
  function wake() {
    try { ctx ||= new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state !== 'running') ctx.resume().catch(() => {}); } catch {}
  }
  // One note: starts at hz, glides to `to`, and fades out over `len` seconds.
  function note(hz, { at = 0, len = .15, vol = .15, to = hz, type = 'sine' } = {}) {
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at;
    o.type = type;
    o.frequency.setValueAtTime(hz, t);
    if (to !== hz) o.frequency.exponentialRampToValueAtTime(to, t + len * .6);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + .008);
    g.gain.exponentialRampToValueAtTime(.001, t + len);
    o.connect(g).connect(ctx.destination);
    o.start(t); o.stop(t + len + .02);
  }
  const sounds = {
    add: () => note(420, { to: 760, len: .11 }),
    pick: () => { note(587, { len: .12, vol: .1 }); note(784, { at: .07, len: .2, vol: .1 }); },
    start: () => { note(392, { len: .3, vol: .1 }); note(523, { at: .12, len: .45, vol: .1 }); },
    done: () => [659, 880, 1319].forEach((hz, k) => { note(hz, { at: k * .08, len: .5, vol: .13 }); note(hz * 2, { at: k * .08, len: .25, vol: .025 }); }),
    timeup: () => [523, 659].forEach((hz, k) => note(hz, { at: k * .35, len: 1.6, vol: .2 }))
  };
  root.Sounds = { wake, play: name => { try { if (ctx) sounds[name](); } catch {} } };
})(globalThis);

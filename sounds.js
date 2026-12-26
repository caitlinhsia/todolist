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
  // The waterfall: ten seconds of rushing water with droplets in it, looped. Fades in and out.
  let fall, flowing = false;
  function pour() {
    const rate = ctx.sampleRate, len = rate * 10, lap = rate, buf = ctx.createBuffer(2, len, rate);
    for (let c = 0; c < 2; c++) {
      const raw = new Float32Array(len + lap), out = buf.getChannelData(c);
      let low = 0, mid = 0, last = 0;
      for (let i = 0; i < raw.length; i++) {
        const w = Math.random() * 2 - 1;
        low += (w - low) * .035; mid += (w - mid) * .22;
        raw[i] = low * 1.5 + (mid - low) * .42 + (w - last) * .035;
        last = w;
      }
      for (let d = 0; d < 130; d++) { // droplets: short notes that bend upwards
        const at = Math.floor(Math.random() * (raw.length - rate * .1)), hz = 500 + Math.random() * 1300, n = rate * (.02 + Math.random() * .05), vol = .03 + Math.random() * .08;
        for (let i = 0, turn = 0; i < n; i++) { turn += 2 * Math.PI * hz * (1 + .5 * i / n) / rate; raw[at + i] += Math.sin(turn) * vol * Math.sin(Math.PI * i / n) * (1 - i / n); }
      }
      // The end is blended into the beginning, so the loop has no seam.
      for (let i = 0; i < len; i++) out[i] = i < lap ? raw[i] * Math.sqrt(i / lap) + raw[len + i] * Math.sqrt(1 - i / lap) : raw[i];
    }
    const from = ctx.createBufferSource(), gain = ctx.createGain();
    from.buffer = buf; from.loop = true;
    gain.gain.value = 0;
    from.connect(gain).connect(ctx.destination);
    from.start();
    return gain;
  }
  function water(on) {
    if (on === flowing || (on && ctx?.state !== 'running')) return;
    try { fall ||= pour(); fall.gain.setTargetAtTime(on ? .5 : 0, ctx.currentTime, on ? .8 : .35); flowing = on; } catch {}
  }
  root.Sounds = { water, wake, play: name => { try { if (ctx) sounds[name](); } catch {} } };
})(globalThis);

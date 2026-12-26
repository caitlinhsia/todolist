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
  // A quiet sound for each scene, looped. `loud` is the average level: all three are meant to sit behind your thoughts.
  // Made at a low sample rate, which also leaves out any harsh hiss.
  const RATE = 24000, TAU = 2 * Math.PI, random = (a, b) => a + Math.random() * (b - a);
  const scenes = {
    // Small raindrops on water, a few a second, each a soft plink that dies away.
    pond: { secs: 24, loud: .011, make(out, len) {
      for (let n = 0; n < 105; n++) {
        const at = Math.floor(Math.random() * len), deep = Math.random() < .22, hz = deep ? random(420, 760) : random(950, 2100);
        const fade = deep ? random(.035, .06) : random(.014, .034), vol = Math.random() ** 1.8 * .8 + .12, side = random(.25, .75);
        for (let i = 0, turn = 0, end = RATE * fade * 7; i < end; i++) {
          const t = i / RATE;
          turn += TAU * hz * (1 + (deep ? 3 : 1.2) * t) / RATE;
          const v = Math.sin(turn) * vol * Math.min(1, t / .004) * Math.exp(-t / fade), k = (at + i) % len;
          out[0][k] += v * Math.sqrt(1 - side); out[1][k] += v * Math.sqrt(side);
        }
      }
    } },
    // Slow waves: each swells, breaks softly and draws back.
    sea: { secs: 33, loud: .022, make(out, len, c, noise) {
      const waves = [[0, 1], [10.5, .7], [21.5, .88]];
      let a = 0, b = 0, d = 0;
      noise((w, i) => {
        const t = (i % len) / RATE + (c ? .25 : 0); // the two ears hear each wave a moment apart
        let e = .10;
        for (const [at, size] of waves) { const x = (t - at + 33) % 33; e += size * (x < 4.2 ? (x / 4.2) ** 2 * (3 - 2 * x / 4.2) : Math.exp(-(x - 4.2) / 2.5)); }
        a += (w - a) * (.03 + .10 * e); b += (a - b) * .35; d += (b - d) * .012; // brighter as it breaks; no rumble
        return (b - d) * e;
      });
    } },
    // A light breeze that comes and goes.
    peak: { secs: 32, loud: .015, make(out, len, c, noise) {
      let a = 0, b = 0, d = 0;
      noise((w, i) => {
        const p = TAU * i / len + c * .5, gust = .5 + .28 * Math.sin(2 * p) + .22 * Math.sin(5 * p + 1);
        const k = .045 + .075 * gust;
        a += (w - a) * k; b += (a - b) * k; d += (b - d) * .022;
        return (b - d) * (.3 + gust);
      });
    } },
    // Steady rain on a roof: an even wash, with drops close by.
    rain: { secs: 26, loud: .02, make(out, len, c, noise) {
      let a = 0, b = 0, d = 0, drop = 0, near = 0;
      noise((w, i) => {
        a += (w - a) * .42; b += (a - b) * .5; d += (b - d) * .035;
        if (Math.random() < 9e-4) drop = random(.4, 1.5);
        drop *= .985; near += (w * drop - near) * .3;
        return (b - d) * (.9 + .1 * Math.sin(TAU * 3 * i / len + c)) + near * .8;
      });
    } },
    // One low, even hum, like being inside a plane. Good at covering up voices.
    hum: { secs: 22, loud: .034, make(out, len, c, noise) {
      let a = 0, b = 0, d = 0;
      noise(w => { a += (w - a) * .02; b += (a - b) * .09; d += (b - d) * .004; return b - d; });
    } },
    // A small fire: a low, slow flutter with crackles.
    fire: { secs: 28, loud: .016, make(out, len, c, noise) {
      let a = 0, b = 0, d = 0, snap = 0, tone = 0;
      noise((w, i) => {
        const p = TAU * i / len, lick = .6 + .25 * Math.sin(7 * p + c) + .15 * Math.sin(17 * p + 2);
        a += (w - a) * .035; b += (a - b) * .12; d += (b - d) * .006;
        if (Math.random() < 1.6e-4) snap = random(.05, .3) * (Math.random() < .12 ? 2 : 1);
        snap *= .972; tone += (w * snap - tone) * .38;
        return (b - d) * lick * 2.2 + tone * .55;
      });
    } }
  };
  // The sound itself, and how much to turn it up or down so that all of them are about as loud.
  function make(name) {
    const { secs, loud, make } = scenes[name], len = secs * RATE, out = [new Float32Array(len), new Float32Array(len)];
    if (name === 'pond') make(out, len);
    else for (const c of [0, 1]) make(out, len, c, step => {
      const lap = RATE * 2, over = new Float32Array(lap);
      for (let i = 0; i < len + lap; i++) { const v = step(Math.random() * 2 - 1, i); if (i < len) out[c][i] = v; else over[i - len] = v; }
      // The end is blended into the beginning, so the loop has no seam.
      for (let i = 0; i < lap; i++) out[c][i] = out[c][i] * Math.sqrt(i / lap) + over[i] * Math.sqrt(1 - i / lap);
    });
    let sum = 0;
    for (const o of out) for (const v of o) sum += v * v;
    return { out, level: loud / Math.sqrt(sum / len / 2) };
  }
  // Making a sound takes seconds on a slow phone, so this same file does it again off to the side, in a worker, and the page never waits.
  if (typeof document === 'undefined' && typeof importScripts === 'function') {
    root.onmessage = e => { const m = make(e.data); root.postMessage(m, m.out.map(o => o.buffer)); };
    return;
  }
  const made = name => new Promise(done => {
    let w;
    const end = m => { w?.terminate(); done(m || make(name)); }; // no worker: made here after all
    try { w = new Worker('sounds.js'); w.onmessage = e => end(e.data); w.onerror = () => end(); w.postMessage(name); } catch { end(); }
  });
  function build({ out, level }) {
    const buf = ctx.createBuffer(2, out[0].length, RATE), from = ctx.createBufferSource(), gain = ctx.createGain();
    out.forEach((o, c) => buf.copyToChannel(o, c));
    from.buffer = buf; from.loop = true;
    gain.gain.value = 0;
    from.connect(gain).connect(ctx.destination);
    from.start();
    return { gain: gain.gain, level };
  }
  const built = {}, coming = {};
  let playing = '', wanted = '', turned = 1, ducked = false;
  // From 1, barely there, to 10. The middle is as loud as it always was.
  const strength = n => 2 ** ((n - 5) / 2);
  // How loud it should be right now: a quarter of that while something is being said.
  const level = name => built[name].level * turned * (ducked ? .25 : 1);
  function volume(n) {
    if (turned === strength(n)) return;
    turned = strength(n);
    if (playing) built[playing].gain.setTargetAtTime(level(playing), ctx.currentTime, .08);
  }
  function duck(on) {
    if (ducked === on) return;
    ducked = on;
    if (!playing) return;
    if (!on) wake(); // a phone can stop other sound to speak
    built[playing].gain.setTargetAtTime(level(playing), ctx.currentTime, on ? .1 : .5);
  }
  // Fades from one scene's sound to another's, or to silence with ''.
  function ambient(name) {
    if (name === wanted || (name && ctx?.state !== 'running')) return;
    wanted = name;
    if (name && !built[name]) coming[name] ||= made(name).then(m => { built[name] = build(m); swap(); }).catch(() => { delete coming[name]; });
    swap();
  }
  // What was playing goes on until the new one is ready.
  function swap() {
    const name = wanted;
    if (name === playing || (name && !built[name])) return;
    try {
      const t = ctx.currentTime;
      if (playing) built[playing].gain.setTargetAtTime(0, t, .4);
      if (name) built[name].gain.setTargetAtTime(level(name), t, 1);
      playing = name;
    } catch {}
  }
  if (typeof module !== 'undefined' && module.exports) { module.exports = { make, strength, names: Object.keys(scenes) }; return; }
  root.Sounds = { ambient, volume, duck, wake, play: name => { try { if (ctx) sounds[name](); } catch {} } };
})(globalThis);

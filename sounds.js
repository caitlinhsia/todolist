// Small sounds, made in the browser, so there are no audio files to load.
(root => {
  let ctx;
  // Browsers only allow sound after a tap, so this is called from one.
  function wake() {
    try { if (!ctx) { ctx = new (window.AudioContext || window.webkitAudioContext)(); ctx.addEventListener?.('statechange', held); } if (ctx.state !== 'running') ctx.resume().catch(() => {}); } catch {}
  }
  // One note: starts at hz, glides to `to`, and fades out over `len` seconds. It swells in over `soft`, and ends on true silence, so neither end clicks.
  function note(out, hz, { at = 0, len = .15, vol = .1, to = hz, soft = .012 } = {}) {
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at;
    o.frequency.setValueAtTime(hz, t);
    if (to !== hz) o.frequency.exponentialRampToValueAtTime(to, t + len * .6);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + soft);
    g.gain.exponentialRampToValueAtTime(vol / 300, t + len);
    g.gain.linearRampToValueAtTime(0, t + len + .03);
    o.connect(g).connect(out);
    o.start(t); o.stop(t + len + .04);
  }
  const sounds = {
    add: n => n(420, { to: 700, len: .13 }),
    pick: n => { n(587, { len: .14, vol: .09 }); n(784, { at: .07, len: .22, vol: .09 }); },
    start: n => { n(392, { len: .35, soft: .02 }); n(523, { at: .13, len: .5, soft: .02 }); },
    done: n => [659, 880, 1319].forEach((hz, k) => { n(hz, { at: k * .09, len: .5, vol: .1 }); n(hz * 2, { at: k * .09, len: .25, vol: .015 }); }),
    // Halfway: one soft, low bell, half as loud as the end.
    half: n => { n(523, { len: 1.8, vol: .07, soft: .12 }); n(1046, { len: .8, vol: .01, soft: .12 }); },
    // Three slow notes going up, like a small bell. The first is the softest, so it never startles, and the last is loud enough to be noticed.
    timeup: n => [[523, .07, .16], [659, .115, .1], [784, .17, .06]].forEach(([hz, vol, soft], k) => { n(hz, { at: k * .5, len: 2.1, vol, soft }); n(hz * 2, { at: k * .5, len: .9, vol: vol * .15, soft }); })
  };
  let ringing; // the last one played. The next one takes its place, so quick taps don't pile up and get louder.
  function ring(name) {
    const out = ctx.createGain();
    ringing?.gain.setTargetAtTime(0, ctx.currentTime, .025);
    out.connect(ctx.destination);
    sounds[name]((hz, how) => note(out, hz, how));
    ringing = out;
  }
  // While sound is held back, by a locked phone or a call, nothing is saved up to go off all at once later.
  function play(name) {
    try {
      if (!ctx) return;
      if (ctx.state === 'running') return ring(name);
      const asked = Date.now();
      ctx.resume().then(() => { if (Date.now() - asked < 800) ring(name); }).catch(() => {});
    } catch {}
  }
  // A quiet sound for each scene, looped. `loud` is the average level, set so they all sound about as loud. Low ones need more to be heard.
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
          const v = Math.sin(turn) * vol * Math.min(1, t / .007) * Math.exp(-t / fade), k = (at + i) % len;
          out[0][k] += v * Math.sqrt(1 - side); out[1][k] += v * Math.sqrt(side);
        }
      }
    } },
    // Slow waves: each swells, breaks softly and draws back.
    sea: { secs: 33, loud: .02, make(out, len, c, noise) {
      const waves = [[0, 1], [10.5, .7], [21.5, .88]];
      let a = 0, b = 0, d = 0, e = 0;
      noise((w, i) => {
        if (i % 32 === 0) { // a wave is slow, so its size needn't be worked out for every sample
          const t = (i % len) / RATE + (c ? .25 : 0); // the two ears hear each wave a moment apart
          e = .16;
          for (const [at, size] of waves) { const x = (t - at + 33) % 33; e += size * (x < 4.2 ? (x / 4.2) ** 2 * (3 - 2 * x / 4.2) : Math.exp(-(x - 4.2) / 2.5)); }
        }
        a += (w - a) * (.03 + .10 * e); b += (a - b) * .35; d += (b - d) * .012; // brighter as it breaks; no rumble
        return (b - d) * e;
      });
    } },
    // A light breeze that comes and goes.
    peak: { secs: 32, loud: .018, make(out, len, c, noise) {
      let a = 0, b = 0, d = 0;
      noise((w, i) => {
        const p = TAU * i / len + c * .5, gust = .5 + .28 * Math.sin(2 * p) + .22 * Math.sin(5 * p + 1);
        const k = .045 + .075 * gust;
        a += (w - a) * k; b += (a - b) * k; d += (b - d) * .022;
        return (b - d) * (.3 + gust);
      });
    } },
    // Steady rain on a roof: an even wash, with drops close by.
    rain: { secs: 26, loud: .0145, make(out, len, c, noise) {
      let a = 0, b = 0, d = 0, drop = 0, wet = 0, near = 0;
      noise((w, i) => {
        a += (w - a) * .42; b += (a - b) * .5; d += (b - d) * .035;
        if (Math.random() < 9e-4) drop = random(.4, 1.5);
        drop *= .985; wet += (drop - wet) * .06; near += (w * wet - near) * .3;
        return (b - d) * (.9 + .1 * Math.sin(TAU * 3 * i / len + c)) + near * .8;
      });
    } },
    // One low, even hum, like being inside a plane. Good at covering up voices.
    hum: { secs: 22, loud: .036, make(out, len, c, noise) {
      let a = 0, b = 0, d = 0;
      noise(w => { a += (w - a) * .02; b += (a - b) * .09; d += (b - d) * .004; return b - d; });
    } },
    // A small fire: a low, slow flutter with crackles.
    fire: { secs: 28, loud: .024, make(out, len, c, noise) {
      let a = 0, b = 0, d = 0, snap = 0, pop = 0, tone = 0;
      noise((w, i) => {
        const p = TAU * i / len, lick = .6 + .25 * Math.sin(7 * p + c) + .15 * Math.sin(17 * p + 2);
        a += (w - a) * .035; b += (a - b) * .12; d += (b - d) * .006;
        if (Math.random() < 1.6e-4) snap = random(.05, .3) * (Math.random() < .12 ? 2 : 1);
        snap *= .972; pop += (snap - pop) * .07; tone += (w * pop - tone) * .3; // each crackle opens, so it isn't a click
        return (b - d) * lick * 2.2 + tone * .55;
      });
    } }
  };
  // From 1, barely there, to 10.
  const strength = n => 2 ** ((n - 5) / 2), MOST = .7; // the rest is room for a chime on top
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
    const level = loud / Math.sqrt(sum / len / 2), most = MOST / (level * strength(10)), knee = most * .6;
    // The very loudest moments are rounded off, so nothing crackles with the volume right up.
    for (const o of out) for (let i = 0; i < len; i++) { const v = Math.abs(o[i]); if (v > knee) o[i] = Math.sign(o[i]) * (knee + (most - knee) * Math.tanh((v - knee) / (most - knee))); }
    return { out, level };
  }
  // Making a sound takes seconds on a slow phone, so this same file does it again off to the side, in a worker, and the page never waits.
  if (typeof document === 'undefined' && typeof importScripts === 'function') {
    root.onmessage = e => { if (e.data > 0) return setTimeout(() => root.postMessage(0), e.data); const m = make(e.data); root.postMessage(m, m.out.map(o => o.buffer)); };
    return;
  }
  const made = name => new Promise(done => {
    let w;
    const end = m => { w?.terminate(); done(m || make(name)); }; // no worker: made here after all
    try { w = new Worker('sounds.js'); w.onmessage = e => end(e.data); w.onerror = () => end(); w.postMessage(name); } catch { end(); }
  });
  // Calls back at a set time. Browsers slow a hidden tab's own clock to about once a minute, but not a worker's. 0 calls it off.
  let bell = null, due = 0;
  function at(when, what) {
    if (when === due) return;
    due = when; bell?.terminate(); bell = null;
    if (!when) return;
    try { bell = new Worker('sounds.js'); bell.onmessage = () => { at(0); what(); }; bell.postMessage(Math.max(1, when - Date.now() + 20)); } catch {}
  }
  function build({ out, level }) {
    const buf = ctx.createBuffer(2, out[0].length, RATE), gain = ctx.createGain();
    out.forEach((o, c) => buf.copyToChannel(o, c));
    gain.gain.value = 0;
    gain.connect(ctx.destination);
    let from = null, ending;
    return {
      gain: gain.gain, level,
      run() { clearTimeout(ending); if (from) return; from = ctx.createBufferSource(); from.buffer = buf; from.loop = true; from.connect(gain); from.start(); },
      // Once it has faded away it stops, so the phone isn't kept busy playing silence.
      rest() { clearTimeout(ending); ending = setTimeout(() => { from?.stop(); from?.disconnect(); from = null; }, 5000); }
    };
  }
  const built = {}, coming = {};
  let playing = '', wanted = '', turned = 1, ducked = false, settled = 1, stopped = false;
  // The end of a timer can be heard coming: over its last fifth, and never more than three minutes, the sound sinks to a quarter.
  // The same step down each second to the ear, so there's no moment when it changes.
  const LAST = 3 * 6e4, LOW = .25;
  const near = (left, total) => LOW ** (1 - Math.min(1, Math.max(0, left) / Math.min(LAST, total / 5)));
  // How loud it should be right now: a quarter while something is being said, or as far as it has already sunk.
  const level = name => built[name].level * turned * Math.min(settled, ducked ? .25 : 1);
  // Coming back up, after more time is added, is slower than going down.
  function settle(x) {
    if (Math.abs(x - settled) < .005 && x !== 1 || x === settled) return;
    const up = x > settled;
    settled = x;
    if (playing && !stopped) built[playing].gain.setTargetAtTime(level(playing), ctx.currentTime, up ? 1.5 : .8);
  }
  // A call or a locked phone stops all sound. Afterwards it comes in from nothing, not at full strength.
  function held() {
    if (!playing || ctx.state === 'closed') return;
    const g = built[playing].gain, t = ctx.currentTime;
    if (ctx.state !== 'running') { stopped = true; g.cancelScheduledValues(t); g.setValueAtTime(0, t); }
    else if (stopped) { stopped = false; g.setTargetAtTime(level(playing), t, 1); }
  }
  function volume(n) {
    if (turned === strength(n)) return;
    turned = strength(n);
    if (playing && !stopped) built[playing].gain.setTargetAtTime(level(playing), ctx.currentTime, .08);
  }
  function duck(on) {
    if (ducked === on) return;
    ducked = on;
    if (!playing) return;
    if (!on) wake(); // a phone can stop other sound to speak
    if (stopped) return;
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
      if (playing) { built[playing].gain.setTargetAtTime(0, t, .4); built[playing].rest(); }
      if (name) built[name].run();
      if (name) built[name].gain.setTargetAtTime(level(name), t, 1);
      playing = name; stopped = false;
    } catch {}
  }
  if (typeof module !== 'undefined' && module.exports) { module.exports = { make, strength, near, MOST, names: Object.keys(scenes) }; return; }
  root.Sounds = { at, ambient, volume, near, settle, duck, wake, play };
})(globalThis);

// The timer, said out loud, with the voice that came with the phone or computer.
// Only voices that work on the device are used. Some browsers also offer ones that send the words away to be read, and a to-do shouldn't leave.
(root => {
  const LONGEST = 160, SHORTEST = 3 * 6e4, LATE = 6e4;
  // Voices made for fun, and very old ones. Safari calls every voice the default, so they have to be known by name.
  const ODD = /^(?:Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Deranged|Good News|Hysterical|Jester|Organ|Pipe Organ|Superstar|Trinoids|Whisper|Wobble|Zarvox|Fred|Junior|Kathy|Ralph|Eddy|Flo|Grandma|Grandpa|Reed|Rocko|Sandy|Shelley)\b/i;
  const CLEAR = /^(?:Samantha|Daniel|Karen|Moira|Rishi|Tessa|Ava|Allison|Serena|Microsoft (?:Aria|Jenny|Zira|Hazel|Sonia))\b/i;
  const tongue = v => String(v.lang).replace('_', '-').toLowerCase();

  // The ones that sound like a person. Phones and computers call them this when they've been downloaded.
  const REAL = /premium|natural|neural|\bsiri\b/i, BETTER = /enhanced/i;

  // The most natural English voice on this device, or null. How it sounds matters more than which kind of English it is.
  function choose(voices, lang = '') {
    const score = v => (ODD.test(v.name) ? -40 : 0) + (tongue(v) === lang.toLowerCase() ? 4 : 0) + (CLEAR.test(v.name) ? 3 : 0) + (REAL.test(`${v.name} ${v.voiceURI}`) ? 20 : BETTER.test(`${v.name} ${v.voiceURI}`) ? 10 : 0) + (v.default ? 1 : 0);
    return [...voices].filter(v => v.localService === true && /^en(?:-|$)/.test(tongue(v))).sort((a, b) => score(b) - score(a))[0] || null;
  }
  // Short sentences, without what sounds silly read out: web addresses and emoji.
  function words(parts) {
    return parts.map(p => {
      const t = String(p || '').replace(/https?:\/\/\S+|www\.\S+/gi, 'a link').replace(/[\p{Extended_Pictographic}\u{1f1e6}-\u{1f1ff}\u{1f3fb}-\u{1f3ff}\u200d\ufe0f\u20e3]/gu, ' ').replace(/\s+/g, ' ').trim();
      const short = t.length > LONGEST ? t.slice(0, LONGEST).replace(/\s+\S*$/, '') : t;
      return !short ? '' : /[.!?…]$/.test(short) ? short : `${short}.`;
    }).filter(Boolean).join(' ');
  }
  const minutes = n => `${n} minute${n === 1 ? '' : 's'}`;
  // Returns something to ask on every tick. It says yes once, as the middle goes by, and not if the device was asleep then.
  function halfway() {
    let was = null;
    return (key, used, total) => {
      const before = was, half = total / 2;
      was = { key, used };
      return before?.key === key && total >= SHORTEST && before.used < half && used >= half && used < Math.min(total, half + LATE);
    };
  }
  // Whether it sounds like a person, or like a machine reading.
  const natural = v => !!v && [REAL, BETTER].some(x => x.test(`${v.name} ${v.voiceURI}`));
  const pure = { choose, words, minutes, halfway, natural };
  if (typeof module !== 'undefined' && module.exports) { module.exports = pure; return; }

  const synth = root.speechSynthesis, supported = () => !!synth && 'SpeechSynthesisUtterance' in root;
  const voice = () => supported() ? choose(synth.getVoices(), navigator.language) : null;
  voice(); // some browsers only start looking for voices when asked
  let now = null, later = 0, giveUp = 0, woken = false; // `now` is also held so the browser can't drop it before it ends

  function over(u) {
    if (u !== now) return;
    clearTimeout(giveUp);
    now = null;
    root.Sounds.duck(false);
  }
  function utter(text, v, volume = 1) {
    const u = new SpeechSynthesisUtterance(text);
    u.voice = v; u.lang = v.lang; u.volume = volume;
    woken = true;
    u.onerror = e => { if (e.error === 'not-allowed') woken = false; over(u); };
    u.onend = () => over(u);
    return u;
  }
  function quiet() {
    clearTimeout(later);
    if (!supported()) return;
    if (synth.speaking || synth.pending) synth.cancel();
    over(now);
  }
  // Says it after `wait`, which leaves room for a chime. Anything still being said gives way.
  function say(parts, wait = 0) {
    quiet();
    const text = words(parts), go = () => {
      const v = voice();
      if (!v) return;
      now = utter(text, v);
      root.Sounds.duck(true);
      // Not every browser says when it has finished.
      giveUp = setTimeout(over, 4000 + text.length * 120, now);
      synth.speak(now);
    };
    if (!text) return;
    if (wait) later = setTimeout(go, wait); else go();
  }
  // Browsers only allow speech after a tap. After a reload in the middle of a timer, the next tap does it, with nothing to hear.
  function wake() {
    const v = !woken && voice();
    if (v) synth.speak(utter(' ', v, 0));
  }
  // Says it now if there's a voice, or once the list of voices has arrived. False if there isn't one to use.
  async function test(parts) {
    if (supported() && !voice()) await new Promise(done => { synth.addEventListener?.('voiceschanged', done, { once: true }); setTimeout(done, 1500); });
    if (!voice()) return false;
    say(parts);
    return true;
  }
  addEventListener('pagehide', quiet);
  root.Voice = { ...pure, flat: () => { const v = voice(); return !!v && !natural(v); }, supported, say, quiet, wake, test };
})(globalThis);

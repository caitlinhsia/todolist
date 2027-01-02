// Two small extras: a look around for new people, and putting the app on a phone or computer.
(root => {
  // How this browser puts an app on the device: its own question, steps to follow, or '' when there's nothing to offer.
  function way({ standalone, installed, asks, ua = '', touch = 0 }) {
    if (standalone || installed) return '';
    if (asks) return 'ask';
    if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touch > 1)) return 'ios';
    if (/Android/.test(ua)) return 'android';
    return /Macintosh.*Version\/(1[7-9]|[2-9]\d)[\d.]* .*Safari/.test(ua) ? 'mac' : '';
  }
  const HOW = {
    ios: ['Tap Share. If you can’t see it, tap ••• first.', 'Tap Add to Home Screen.', 'Open Just This from there.'],
    android: ['Open your browser’s menu.', 'Tap Install or Add to Home screen.'],
    mac: ['In the menu bar, open File.', 'Choose Add to Dock.']
  };
  const STEPS = [
    ['Type what’s on your mind', 'Any words will do.', '<span class="w-type">gym every tue</span>'],
    ['Do one thing', 'Press Start. The rest can wait.', '<span class="w-ring"><i>15:00</i></span>']
  ];
  if (typeof module !== 'undefined' && module.exports) { module.exports = { way, HOW, STEPS }; return; }

  /* Putting it on the device */
  const KEY = 'just-this-installed';
  const flag = v => { try { return v === undefined ? localStorage.getItem(KEY) === '1' : v ? localStorage.setItem(KEY, '1') : localStorage.removeItem(KEY); } catch { return false; } };
  let ask = null;
  // Kept for the button in Settings, so nobody is asked before they want to be.
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; flag(false); });
  addEventListener('appinstalled', () => { ask = null; flag(true); document.getElementById('w-install')?.remove(); });
  const mine = () => way({ standalone: navigator.standalone === true || matchMedia('(display-mode: standalone)').matches, installed: flag(), asks: !!ask, ua: navigator.userAgent, touch: navigator.maxTouchPoints });
  // Safari clears what a site has kept once it hasn't been opened for a week, unless it's on the device or has agreed to keep it. That's worth saying once, on Home.
  const TOLD = 'just-this-keep';
  let agreed = false;
  const looked = () => navigator.storage?.persisted?.().then(ok => { agreed = ok; }, () => {});
  looked();
  const atRisk = () => { try { return !agreed && ['ios', 'mac'].includes(mine()) && localStorage.getItem(TOLD) !== '1'; } catch { return false; } };
  const told = () => { try { localStorage.setItem(TOLD, '1'); } catch {} };
  const how = () => HOW[mine()] || [];
  // The line in Settings, or nothing.
  function row() {
    const w = mine();
    if (!w) return '';
    const phone = w === 'ios' || w === 'android' || /Android/.test(navigator.userAgent);
    return `<div id="w-install"><div class="row between"><span>Put this on your ${phone ? 'phone' : 'computer'}<small>${w === 'ios' || w === 'mac' ? 'Safer there: a browser can clear a site you haven’t opened for a week' : 'Opens like any other app'}</small></span><button type="button" class="line" data-w="${w}">${w === 'ask' ? 'Install' : 'Show me how'}</button></div></div>`;
  }
  document.addEventListener('click', async e => {
    const b = e.target.closest?.('[data-w]');
    if (!b) return;
    if (b.dataset.w === 'ask') {
      const now = ask;
      ask = null; // the browser only lets each one be used once
      b.disabled = true;
      try { await now.prompt(); if ((await now.userChoice).outcome === 'accepted') { flag(true); document.getElementById('w-install')?.remove(); return; } } catch {}
      b.closest('#w-install')?.remove();
      return;
    }
    let had = false;
    try { had = JSON.parse(localStorage.getItem('just-this')).items.length > 0; } catch {}
    const steps = document.createElement('div');
    steps.tabIndex = -1;
    steps.innerHTML = `<ol class="w-how">${HOW[b.dataset.w].map(x => `<li>${x}</li>`).join('')}</ol>${b.dataset.w !== 'android' && had ? '<p>It opens with an empty list. To bring yours, copy a backup first: it’s in the last line of Settings, under Your data.</p>' : ''}`;
    document.getElementById('w-install').append(steps);
    b.remove();
    steps.focus();
  });

  /* Someone new starts on Home, which already asks what's on their mind: on a computer the box is ready to type in. The look around is there when it's asked for, in Settings. */
  let fresh = false;
  try { fresh = localStorage.getItem('just-this') === null && !location.search; } catch {}
  // Straight to the box, except where that would throw up a keyboard.
  const ready = () => { if (matchMedia('(hover:hover)').matches) document.getElementById('new')?.focus({ preventScroll: true }); };
  function greet(again) {
    if (again !== true) { if (fresh) ready(); fresh = false; return; }
    const d = document.createElement('dialog');
    d.id = 'welcome';
    d.setAttribute('aria-labelledby', 'w-title');
    let k = 0;
    const draw = () => {
      const [title, about, art] = STEPS[k], last = k === STEPS.length - 1;
      d.innerHTML = `<div class="w-art" aria-hidden="true">${art}</div><h1 id="w-title" tabindex="-1">${title}</h1><p>${about}</p>
        <div class="w-dots" role="img" aria-label="Step ${k + 1} of ${STEPS.length}">${STEPS.map((_, n) => `<i${n === k ? ' class="on"' : ''}></i>`).join('')}</div>
        <div class="row"><button class="main" id="w-next">${last ? 'Let’s go' : 'Next'}</button>${last ? '' : '<button class="quiet" id="w-skip">Skip</button>'}</div>`;
      d.querySelector('h1').focus();
    };
    d.addEventListener('click', e => {
      if (e.target.id === 'w-skip' || (e.target.id === 'w-next' && ++k === STEPS.length)) return d.close();
      if (e.target.id === 'w-next') draw();
    });
    d.addEventListener('close', () => { d.remove(); ready(); });
    document.body.append(d);
    d.showModal();
    draw();
  }
  root.Welcome = { row, greet, atRisk, told, how };
})(globalThis);

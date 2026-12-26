// The scene that grows: where each koi, lantern or crane is. scene.js draws them.
// No page code in here, so it can be tested with `node --test`.
(root => {
  const MOST = 60; // as many as the scenes can draw
  const ARRIVE = 2600, GATHER = 4200; // milliseconds
  let id = null, n = 0, of = 0, born = [], whole = 0; // whole: when the last one arrived. 0: it hasn't.
  const spots = new Float32Array(MOST * 4);
  const frac = x => x - Math.floor(x), mix = (a, b, t) => a + (b - a) * t, ease = t => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
  const clock = () => performance.now();

  // Big numbers share: 100 worksheets are 50 koi, one for every two.
  const per = of => Math.max(1, Math.ceil(of / MOST));
  const size = (done, of) => done >= of ? Math.ceil(of / per(of)) : Math.floor(done / per(of));

  // Says what to show. Ones that were there already stay where they are; new ones arrive. True if anything changed.
  function set(next, done = 0, total = 0, still = false) {
    const same = next === id && total === of, want = next === null ? 0 : size(done, total), full = next !== null && total > 0 && done >= total;
    if (same && want === n && full === !!whole) return false;
    const t = clock();
    if (!same) { born = Array(want).fill(-Infinity); whole = full ? -Infinity : 0; }
    else {
      born.length = Math.min(born.length, want);
      while (born.length < want) born.push(still ? -Infinity : t);
      whole = full ? whole || (still ? -Infinity : t) : 0;
    }
    id = next; n = want; of = total;
    return true;
  }

  // Each kind has its way of being about, and somewhere to gather once they're all here.
  // t: the scene's clock, as: width over height, K: 1 for a strip behind a list.
  const KINDS = {
    // Around the pond, some one way and some the other. Then all together, in rings.
    pond(k, t, as, K, count, here, all) {
      const way = k % 2 ? 1 : -1, r = .10 + .31 * Math.sqrt(frac(k * .618 + .35)), size = pondSize(count);
      const lane = Math.min(2, Math.floor(k % 6 / 3 + (k % 6 === 5 ? 1 : 0))), ring = [.385, .275, .165][lane], mates = [...Array(count).keys()].filter(x => Math.min(2, Math.floor(x % 6 / 3 + (x % 6 === 5 ? 1 : 0))) === lane), seat = mates.indexOf(k) / mates.length * 2 * Math.PI;
      const at = t => {
        const a = k * 2.4 + t * way * (.075 + .03 * frac(k * .37)), rr = (r + .035 * Math.sin(a * 2.3 + k)) + (1 - here) * .5;
        const x = Math.cos(a) * rr, y = Math.sin(a) * rr * .96, b = seat + t * .10;
        return [mix(x, Math.cos(b) * ring, all), .5 + mix(y, Math.sin(b) * ring, all)];
      };
      const [x, y] = at(t), [x2, y2] = at(t + .4), d = Math.hypot(x2 - x, y2 - y) || 1;
      return [x, y, (x2 - x) / d, (y2 - y) / d, size];
    },
    // Afloat, the far ones small. Then every other one rises.
    sea(k, t, as, K, count, here, all) {
      const hz = mix(as > 1 ? .52 : .72, .62, K), v = frac(.62 + k * .5698), near = v ** 1.15, big = mix(1, 1.25, K);
      let x = (frac(.42 + k * .7549) - .5) * as * .92 + .010 * Math.sin(t * .09 + k), y = hz - .016 - near * mix(as > 1 ? .22 : .165, as > 1 ? .18 : .085, K) + .0011 * Math.sin(t * .8 + k * 2), s = mix(.0050, .0135, near) * big;
      const open = x;
      // On a wide screen the words are in the middle of the water, so the lanterns keep to either side.
      if (as > 1 && !K) x = Math.sign(x || 1) * (.26 + (as / 2 - .28) * Math.abs(x) / (as / 2));
      y -= (1 - here) * .07;
      s *= 1 + (1 - here) * .5;
      if (k % 2) {
        const up = ease(all * 1.6 - frac(k * .381) * .6), sky = hz + .035 + (.91 - hz - .035) * frac(k * .5698 + .2);
        x = mix(x, open, up); y = mix(y, sky + .004 * Math.sin(t * .3 + k), up); s = mix(s, mix(.0070, .0115, frac(k * .29)) * big, up);
      }
      return [x, y, s, here];
    },
    // Drifting over the mountains. Then one long V.
    peak(k, t, as, K, count, here, all) {
      const fit = Math.min(1.15, Math.max(.62, Math.sqrt(16 / count))), v = frac(.55 + k * .5698), wide = Math.min(as, 1.2);
      const x = (frac(.40 + k * .7549) - .5) * as * .84 + .014 * Math.sin(t * .11 + k * 1.7), y = mix(mix(.50, .58, K), mix(.88, .70, K), v) + .007 * Math.sin(t * .17 + k), s = mix(.026, .048, frac(k * .447 + .8)) * fit;
      const row = Math.ceil(k / 2), rows = Math.max(1, Math.floor(count / 2)), side = k % 2 ? 1 : -1;
      const vx = -.40 * wide + Math.min(.80 * wide / rows, .07) * row, vy = .72 + side * Math.min(.17 / rows, .02) * row + .003 * Math.sin(t * .4 + row * .5);
      return [mix(x, vx, all) + (1 - here) * (as * .5 + .1 - x), mix(y, vy, all) + (1 - here) * .06, mix(s, .028 * fit, all), k * 2.4];
    }
  };
  const pondSize = count => .30 * Math.min(1, Math.max(.36, Math.sqrt(7 / count)));

  // Everything the scene needs to draw them now, or null when nothing is being counted.
  // big: larger ones for a small window, where lanterns and cranes would be specks.
  function at(kind, t, as, K, still, big = 1) {
    if (id === null) return null;
    const now = clock(), count = size(of, of), all = !whole ? 0 : still ? 1 : ease((now - whole) / GATHER);
    // Far ones first, so near ones lie over them.
    const list = Array.from({ length: n }, (_, k) => KINDS[kind](k, t, as, K, count, still ? 1 : 1 - (1 - Math.min(1, (now - born[k]) / ARRIVE)) ** 3, all));
    if (big !== 1 && kind !== 'pond') for (const p of list) p[2] *= big;
    if (kind === 'sea') list.sort((a, b) => b[1] - a[1]);
    list.forEach((p, k) => spots.set(p.slice(0, 4), k * 4));
    return { n, spots, size: pondSize(count) };
  }

  const api = { MOST, per, size, set, at, key: () => `${id} ${n} ${of}` };
  root.Herd = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);

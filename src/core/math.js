// Small math helpers shared by the game and the analysis.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const RAD = Math.PI / 180;

  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffle(list, rand) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
  const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
  const between = (rand, lo, hi) => lo + rand() * (hi - lo);

  function quantile(a, q) {
    const s = a.slice().sort((x, y) => x - y);
    const i = (s.length - 1) * q;
    const lo = Math.floor(i);
    return s[lo] + (s[Math.min(s.length - 1, lo + 1)] - s[lo]) * (i - lo);
  }

  AT.math = { RAD, rng, shuffle, mean, clamp, between, quantile, median: (a) => quantile(a, 0.5) };
})(globalThis);

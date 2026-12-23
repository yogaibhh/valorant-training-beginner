// Blind sensitivity test: same shots at five sensitivities in mixed order,
// then a curve through the average scores.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const { rng, shuffle, mean, clamp, quantile, between } = AT.math;

  const MULTIPLIERS = [0.6, 0.78, 1, 1.28, 1.65];
  const REPEATS = 3;
  const ADAPT = 2;          // first targets of a set are only for getting used to it
  const TIMEOUT = 4;
  const MISS_COST = 0.3;    // seconds added per missed shot
  const SHOTS = [[5, 9], [7, 15], [9, 14], [14, 11], [17, 13], [20, 9], [28, 12], [38, 10]];
  const BOOTSTRAPS = 400;

  function plan(center, rand) {
    const order = shuffle([0, 1, 2, 3, 4], rand);
    const orders = [order, order.slice().reverse()];
    while (orders.length < REPEATS) orders.push(shuffle(order, rand));
    const sets = [{ warmup: true, sens: center, level: 2, repeat: -1 }];
    orders.forEach((levels, repeat) =>
      levels.forEach((level) => sets.push({ sens: center * MULTIPLIERS[level], level, repeat })));
    return sets;
  }

  function createSet(range, rand) {
    const adapt = Array.from({ length: ADAPT }, () => [between(rand, 8, 25), 10]);
    const list = adapt.concat(shuffle(SHOTS, rand));
    return new AT.drills.TargetDrill(range, rand, {
      timeout: TIMEOUT,
      next: (i) => (i < list.length ? { angle: list[i][0], distance: list[i][1] } : null),
    });
  }

  // Bits per second: harder shots count for more, slow or missed shots for less.
  function shotScore(l) {
    return Math.log2(l.angle / l.width + 1) / (l.time + MISS_COST * l.misses);
  }

  // Turn finished sets into [level, score], removing drift between repeats
  // (warming up, getting tired).
  function samples(sets) {
    const rows = [];
    for (const set of sets) {
      if (set.warmup) continue;
      set.log.slice(ADAPT).forEach((l) => rows.push([set.level, shotScore(l), set.repeat]));
    }
    const grand = mean(rows.map((r) => r[1]));
    const byRepeat = {};
    rows.forEach((r) => (byRepeat[r[2]] = byRepeat[r[2]] || []).push(r[1]));
    return rows.map(([level, score, repeat]) => [level, (score / mean(byRepeat[repeat])) * grand]);
  }

  const X = MULTIPLIERS.map(Math.log);

  function fit(means) {
    // Least squares y = a x^2 + b x + c, solved with Cramer's rule.
    const s = [0, 1, 2, 3, 4].map((p) => X.reduce((t, x) => t + x ** p, 0));
    const r = [0, 1, 2].map((p) => X.reduce((t, x, i) => t + means[i] * x ** p, 0));
    const det = (m) =>
      m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) -
      m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) +
      m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
    const A = [[s[4], s[3], s[2]], [s[3], s[2], s[1]], [s[2], s[1], s[0]]];
    const v = [r[2], r[1], r[0]];
    const D = det(A);
    const [a, b, c] = [0, 1, 2].map((k) => det(A.map((row, i) => row.map((x, j) => (j === k ? v[i] : x)))) / D);
    const at = (x) => a * x * x + b * x + c;
    let peak;
    if (a < 0) peak = clamp(-b / (2 * a), X[0], X[4]);
    else peak = at(X[0]) > at(X[4]) ? X[0] : X[4];
    return { at, peak };
  }

  function analyse(rows, center) {
    const groups = MULTIPLIERS.map((_, i) => rows.filter((r) => r[0] === i).map((r) => r[1]));
    const means = groups.map(mean);
    const curve = fit(means);
    const rand = rng(12345);
    const peaks = [];
    for (let i = 0; i < BOOTSTRAPS; i++) {
      peaks.push(fit(groups.map((g) => mean(g.map(() => g[Math.floor(rand() * g.length)])))).peak);
    }
    const low = Math.exp(quantile(peaks, 0.1));
    const high = Math.exp(quantile(peaks, 0.9));
    const best = Math.exp(curve.peak);
    const gain = curve.at(curve.peak) / curve.at(0) - 1;
    const spread = high / low;

    let verdict = "change";
    if (spread > 1.9) verdict = "unclear";
    else if (low <= 1 && high >= 1 && gain < 0.04) verdict = "keep";
    const use = verdict === "change" ? best : 1;
    return {
      verdict,
      recommended: Math.round(center * use * 1000) / 1000,
      low: center * low, high: center * high, gain,
      confident: verdict !== "unclear" && spread <= 1.4,
      atEdge: verdict === "change" && (best <= MULTIPLIERS[0] * 1.02 || best >= MULTIPLIERS[4] * 0.98),
      points: MULTIPLIERS.map((m, i) => ({ sens: center * m, score: means[i], count: groups[i].length })),
      curve: (sens) => curve.at(Math.log(sens / center)),
    };
  }

  AT.finder = { MULTIPLIERS, ADAPT, plan, createSet, samples, analyse, shotScore };
})(globalThis);

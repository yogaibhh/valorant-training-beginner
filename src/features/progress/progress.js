// What each fight is boiled down to, how you do per day, and what holds you back most.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const { median, clamp } = AT.math;
  const DAY = 864e5, WEEK = 7;
  const sum = (list, key) => list.reduce((t, r) => t + (r[key] || 0), 0);
  const share = (n, of, least) => (of >= least ? n / of : null);
  const percent = (x) => `${Math.round(x * 100)}%`;

  // A small record of one duel set, map set or deathmatch.
  function record(s, at) {
    const landed = Math.round(s.landed * s.shots), why = {};
    const ids = s.why || (Array.isArray(s.deaths) ? s.deaths.map((d) => d.why) : []);
    for (const id of ids) if (id) why[id] = (why[id] || 0) + 1;
    return { at, kind: s.kind, shots: s.shots, landed, heads: Math.round(s.headshots * landed), moving: Math.round(s.onMove * s.shots),
      kills: s.kills || 0, deaths: s.kind === "deathmatch" ? s.deaths : 0, why };
  }

  // of: one number for a group of records, or null when there is too little to go on.
  const METRICS = [
    { id: "headshots", name: "Headshots", about: "Share of your hits, in duels, map rounds and deathmatch", start: "Play a duel or a deathmatch",
      better: 1, format: percent, of: (r) => share(sum(r, "heads"), sum(r, "landed"), 5) },
    { id: "kd", name: "Kills per death", about: "Deathmatch only", start: "Play a deathmatch", better: 1, format: (v) => v.toFixed(2),
      of: (r) => { const m = r.filter((x) => x.kind === "deathmatch"); return m.length ? sum(m, "kills") / Math.max(1, sum(m, "deaths")) : null; } },
    { id: "reaction", name: "Reaction time", about: "From the Hold an angle drill", start: "Play Hold an angle", better: -1, drill: "hold",
      format: (v) => `${Math.round(v)} ms`, of: (r) => (r.length ? median(r.map((x) => x.value)) : null) },
    { id: "moving", name: "Shots while moving", about: "Lower is better, 10% is a good goal", start: "Play a duel or a deathmatch",
      better: -1, format: percent, of: (r) => share(sum(r, "moving"), sum(r, "shots"), 10) },
    { id: "placement", name: "Crosshair placement", about: "How far off it is when a bot appears, from Pre-aim. Lower is better", start: "Play Pre-aim",
      better: -1, drill: "preaim", format: (v) => `${v.toFixed(1)}°`, of: (r) => (r.length ? median(r.map((x) => x.value)) : null) },
    { id: "ears", name: "Footsteps found", about: "Out of 12, from Listen for footsteps", start: "Play Listen for footsteps",
      better: 1, drill: "listen", format: (v) => String(Math.round(v)), of: (r) => (r.length ? median(r.map((x) => x.value)) : null) },
  ];

  const midnight = (at) => new Date(at).setHours(0, 0, 0, 0);
  // Rounded, because a day can be 23 or 25 hours long.
  const daysAgo = (at, now) => Math.round((midnight(now) - midnight(at)) / DAY);
  const within = (list, now, from, to) => list.filter((r) => { const d = daysAgo(r.at, now); return d >= from && d < to; });
  const source = (metric, data) => (metric.drill ? data.history[metric.drill] : data.sessions) || [];

  // One point per day you played: [{ at, value }], oldest first.
  function perDay(metric, data, now, days) {
    const groups = new Map();
    for (const r of within(source(metric, data), now, 0, days)) {
      const day = midnight(r.at);
      groups.set(day, (groups.get(day) || []).concat(r));
    }
    return [...groups].map(([at, list]) => ({ at, value: metric.of(list) })).filter((p) => p.value !== null).sort((a, b) => a.at - b.at);
  }

  // This week against the week before.
  function weekly(metric, data, now) {
    const list = source(metric, data);
    const value = metric.of(within(list, now, 0, WEEK)), before = metric.of(within(list, now, WEEK, 2 * WEEK));
    if (value === null || before === null) return { value, before, trend: null };
    const change = ((value - before) * metric.better) / Math.max(1e-6, Math.abs(before));
    return { value, before, trend: change > 0.05 ? "better" : change < -0.05 ? "worse" : "same" };
  }

  // Habits, and how each shows up: in how you shoot, and in why you go down.
  // At `good` it is no problem, at `bad` it needs all the work.
  const HABITS = [
    { id: "stopping", name: "Stop before you shoot", reasons: ["moving"], drills: ["counter"], fix: "Let go of the keys, then click.",
      shots: { good: 0.1, bad: 0.4, of: (r) => share(sum(r, "moving"), sum(r, "shots"), 40), text: (v) => `${percent(v)} of your shots went off while you were moving` } },
    { id: "placement", name: "Keep the crosshair where heads appear", reasons: ["off", "slow"], drills: ["preaim", "hold"], fix: "Aim at head height, where they will step out.",
      shots: { good: 0.3, bad: 0.08, of: (r) => share(sum(r, "heads"), sum(r, "landed"), 20), text: (v) => `Only ${percent(v)} of your hits were headshots` } },
    { id: "accuracy", name: "Make the first bullets count", reasons: ["missed"], drills: ["track"], fix: "Slow down, then fire 1 to 3 bullets.",
      shots: { good: 0.35, bad: 0.12, of: (r) => share(sum(r, "landed"), sum(r, "shots"), 40), text: (v) => `Only ${percent(v)} of your shots landed` } },
    { id: "cover", name: "Face one enemy at a time", reasons: ["crossfire", "behind"], drills: ["peek", "info", "listen"], fix: "Lean out less, and check the side before you walk past it." },
    { id: "reload", name: "Reload behind cover", reasons: ["reload"], drills: ["cover"], fix: "Step behind cover first, then reload." },
    { id: "flash", name: "Look away from flashes", reasons: ["blind"], drills: ["flash"], fix: "Turn away as soon as you see one in the air." },
  ];
  const FALLS = { good: 0.1, bad: 0.45, least: 5 };
  const WEAK = 0.2;
  const needFor = (v, { good, bad }) => clamp((v - good) / (bad - good), 0, 1);

  // How much work one habit needs, 0 to 1, with the stronger piece of evidence.
  function judge(habit, records) {
    const falls = records.flatMap((r) => Object.entries(r.why || {}));
    const total = falls.reduce((t, [, n]) => t + n, 0);
    const mine = falls.reduce((t, [id, n]) => t + (habit.reasons.includes(id) ? n : 0), 0);
    let best = { need: 0, evidence: "" };
    if (total >= FALLS.least && mine > 1) best = { need: needFor(mine / total, FALLS), evidence: `This is why you went down ${mine} of ${total} times` };
    const v = habit.shots ? habit.shots.of(records) : null;
    if (v !== null && needFor(v, habit.shots) > best.need) best = { need: needFor(v, habit.shots), evidence: habit.shots.text(v) };
    return best;
  }

  // This week's weak spots, the one that needs the most work first.
  function weakSpots(sessions, now) {
    const week = within(sessions || [], now, 0, WEEK), last = within(sessions || [], now, WEEK, 2 * WEEK);
    return HABITS.map((h) => {
      const { need, evidence } = judge(h, week), before = judge(h, last).need;
      return { id: h.id, name: h.name, fix: h.fix, drills: h.drills, need, evidence, improving: before - need > 0.1 };
    }).filter((w) => w.need >= WEAK).sort((a, b) => b.need - a.need);
  }

  // Enough fights this week to say anything about habits?
  const ready = (sessions, now) => sum(within(sessions || [], now, 0, WEEK), "shots") >= 40;

  AT.progress = { METRICS, HABITS, record, perDay, weekly, weakSpots, ready, percent };
})(globalThis);

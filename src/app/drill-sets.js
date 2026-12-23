// Turns a drill id into a stage set, and its result into a block on screen.
(function (root) {
  const AT = root.AT;
  const { store, drills, duel, recoil } = AT;
  const { CATALOG } = drills;
  const { h, fact } = AT.dom;
  const seed = () => Math.floor(Math.random() * 2 ** 32);
  const past = (key) => (store.data.history[key] || []).map((r) => r.value);

  function drillSet(id, onResult) {
    const d = CATALOG[id];
    const mute = d.needsSound && store.data.volume === 0 ? " Your sound is off. Turn it up in Settings first." : "";
    return {
      title: d.name, text: d.about + mute, prepare: d.onMap ? (range) => AT.site.overlook(range, AT.mapPick.current().id) : undefined, sens: store.data.sens, silent: id === "track" || d.silent,
      create: (range) => d.create(range, AT.math.rng(seed())),
      onDone: (drill) => {
        const summary = drill.summary();
        const value = d.value(summary);
        const before = past(id);
        if (value !== null) store.addResult(id, value);
        onResult({ kind: "drill", id, name: d.name, summary, value, before, better: d.better, format: d.format });
      },
    };
  }

  // Where a crosshair was far off, drawn on the plan.
  const surprises = (s) => (s.worst && s.worst.length ? h("div", null, h("h3", null, "Where you were furthest off"),
    h("p", null, "A cross is you, a red dot is the bot you were not ready for."),
    h("div", { class: "death-map" }, AT.mapPlan.deathPlan(AT.level(s.map), s.worst, "Where you were furthest off"))) : null);

  function drillBlock({ id, summary: s, value, before }) {
    const d = CATALOG[id];
    const record = value !== null && before.length &&
      before.every((b) => (d.better > 0 ? value > b : value < b));
    const facts = d.facts ? d.facts(s).map(([label, text]) => fact(label, text)) : [];
    if (s.accuracy !== undefined) facts.push(fact("Headshot accuracy", drills.percent(s.accuracy)));
    if (s.firstShot !== undefined) facts.push(fact("First shot hits", drills.percent(s.firstShot)));
    if (s.time !== undefined && id !== "hold") facts.push(fact("Time per target", drills.ms(s.time)));
    if (s.kills !== undefined && id === "hold") facts.push(fact("Hit / escaped", `${s.kills} / ${s.escaped}`));
    return h("section", null,
      h("h2", null, d.name + (record ? ", new best" : "")),
      h("div", { class: "big" }, value === null ? "-" : d.format(value)),
      h("p", null, drills.advice(id, s)),
      facts.length ? h("div", { class: "stats" }, ...facts) : null, surprises(s));
  }

  function duelSet(gun, onResult) {
    const weapon = recoil.find(gun);
    return {
      title: `Duel ${weapon.name}`, gun, sens: store.data.sens,
      text: "The bot shoots back. Move with WASD, stop, shoot, hide again. C crouches, Space jumps, R reloads.",
      create: (range) => new duel.DuelDrill(range, Math.random, weapon, store.data.duelLevel),
      onDone: (drill) => {
        const summary = drill.summary();
        const value = duel.value(summary);
        const before = past("duel");
        store.addResult("duel", value);
        store.addSession(AT.progress.record(summary, Date.now()));
        store.save({ duelLevel: duel.nextLevel(summary.level, summary.wins) });
        onResult({ kind: "duel", id: "duel", name: "Duel", summary, value, before, better: 1, format: duel.format });
      },
    };
  }

  function duelBlock({ summary: s }) {
    const next = duel.nextLevel(s.level, s.wins);
    const move = next > s.level ? `Up to level ${next}.` : next < s.level ? `Down to level ${next} for now.` : `Staying at level ${next}.`;
    return h("section", null,
      h("h2", null, `Duel level ${s.level}, ${s.weapon.name}`),
      h("div", { class: "big" }, `${s.wins} / ${s.rounds}`),
      h("p", null, `${duel.advice(s)} ${move}`),
      h("div", { class: "stats" },
        fact("Shots landed", drills.percent(s.landed)), fact("Headshots", drills.percent(s.headshots)),
        fact("Shots while moving", drills.percent(s.onMove)),
        fact("Time to win a duel", s.time === null ? "-" : `${s.time.toFixed(1)} s`)),
      AT.recapView.whyBlock(s.deaths.map((d) => d.why)));
  }

  AT.drillSets = { drillSet, drillBlock, duelSet, duelBlock, past };
})(globalThis);

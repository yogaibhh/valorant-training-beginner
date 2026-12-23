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
    return {
      title: d.name, text: d.about, sens: store.data.sens, silent: id === "track" || d.silent,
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

  function drillBlock({ id, summary: s, value, before }) {
    const d = CATALOG[id];
    const record = value !== null && before.length &&
      before.every((b) => (d.better > 0 ? value > b : value < b));
    const facts = d.facts ? d.facts(s).map(([label, text]) => fact(label, text)) : [];
    if (s.accuracy !== undefined) facts.push(fact("Akurasi headshot", drills.percent(s.accuracy)));
    if (s.firstShot !== undefined) facts.push(fact("Kena di tembakan pertama", drills.percent(s.firstShot)));
    if (s.time !== undefined && id !== "hold") facts.push(fact("Waktu per target", drills.ms(s.time)));
    if (s.kills !== undefined && id === "hold") facts.push(fact("Kena / lolos", `${s.kills} / ${s.escaped}`));
    return h("section", null,
      h("h2", null, d.name + (record ? ", rekor baru" : "")),
      h("div", { class: "big" }, value === null ? "-" : d.format(value)),
      h("p", null, drills.advice(id, s)),
      facts.length ? h("div", { class: "stats" }, ...facts) : null);
  }

  function duelSet(gun, onResult) {
    const weapon = recoil.find(gun);
    return {
      title: `Duel ${weapon.name}`, gun, sens: store.data.sens,
      text: "Bot nembak balik. Keluar pakai A atau D, berhenti, tembak, sembunyi lagi. R buat reload.",
      create: (range) => new duel.DuelDrill(range, Math.random, weapon, store.data.duelLevel),
      onDone: (drill) => {
        const summary = drill.summary();
        const value = duel.value(summary);
        const before = past("duel");
        store.addResult("duel", value);
        store.save({ duelLevel: duel.nextLevel(summary.level, summary.wins) });
        onResult({ kind: "duel", id: "duel", name: "Duel", summary, value, before, better: 1, format: duel.format });
      },
    };
  }

  function duelBlock({ summary: s }) {
    const next = duel.nextLevel(s.level, s.wins);
    const move = next > s.level ? `Naik ke level ${next}.` : next < s.level ? `Turun dulu ke level ${next}.` : `Tetap di level ${next}.`;
    return h("section", null,
      h("h2", null, `Duel level ${s.level}, ${s.weapon.name}`),
      h("div", { class: "big" }, `${s.wins} / ${s.rounds}`),
      h("p", null, `${duel.advice(s)} ${move}`),
      h("div", { class: "stats" },
        fact("Tembakan kena", drills.percent(s.landed)), fact("Kena kepala", drills.percent(s.headshots)),
        fact("Nembak sambil gerak", drills.percent(s.onMove)),
        fact("Waktu menang duel", s.time === null ? "-" : `${s.time.toFixed(1).replace(".", ",")} detik`)));
  }

  AT.drillSets = { drillSet, drillBlock, duelSet, duelBlock, past };
})(globalThis);

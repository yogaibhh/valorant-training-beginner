// The Map tab: the plan, the role you play, four ways to play it, and the results.
(function (root) {
  const AT = root.AT;
  const { store, stage, site, mapPlan, recoil, drills } = AT;
  const { h, fact, page } = AT.dom;
  const $ = (id) => document.getElementById(id);
  const NAMES = { attack: "Attack", defend: "Defend", retake: "Retake" };
  const MODES = Object.keys(NAMES);
  const TEXT = {
    attack: "Clear the site, hold F to plant, then guard the spike until it goes off. Q and E use your abilities.",
    defend: "They come from two sides. Stop the plant, or defuse with F. Q and E use your abilities.",
    retake: "The spike is already down. Take the site back and hold F to defuse. Q and E use your abilities.",
  };
  const after = (mode) => MODES[(MODES.indexOf(mode) + 1) % MODES.length];
  let app = null;
  const here = () => AT.mapPick.current();
  const prepare = (range) => site.overlook(range, here().id);
  const kit = () => AT.kits.find(store.data.kit);
  const levelOf = (mode) => (store.data.siteLevel || {})[mode] || 1;

  const setOn = (title, text, modes, level, onDone) => ({
    title, text, gun: store.data.mainGun, sens: store.data.sens, prepare, onDone,
    create: (range) => new site.SiteDrill(range, Math.random, recoil.find(store.data.mainGun), level, modes, here().id, kit()),
  });

  const saveLevel = (key, level) => store.save({ siteLevel: Object.assign({}, store.data.siteLevel, { [key]: level }) });

  function set(mode, onResult) {
    return setOn(`${NAMES[mode]} ${here().name}`, TEXT[mode], mode, levelOf(mode), (drill) => {
      const s = drill.summary();
      store.addResult(mode, site.value(s));
      store.addSession(AT.progress.record(s, Date.now()));
      saveLevel(mode, site.nextLevel(s.level, s.wins));
      onResult(s);
    });
  }

  // The short version for the warm-up: one round of each mode, with its own bot level.
  function roundsSet(modes, onResult) {
    const saved = store.data.siteLevel || {};
    const level = saved.warmup || Math.min(...MODES.map(levelOf));
    const text = `First ${modes.join(", then ")}. Hold F to plant or defuse. Q and E use your abilities.`;
    return setOn(`Two rounds on ${here().name}`, text, modes, level, (drill) => {
      const summary = drill.summary(), before = AT.drillSets.past("maprounds");
      store.addResult("maprounds", summary.wins);
      store.addSession(AT.progress.record(summary, Date.now()));
      saveLevel("warmup", AT.fight.nextLevel(level, summary.wins, modes.length, 0));
      onResult({ kind: "map", id: "map", name: "Rounds on the map", summary, value: summary.wins, before, better: 1, format: (v) => `${v} of ${modes.length} won` });
    });
  }

  function start(mode) {
    let result;
    stage.run([set(mode, (s) => (result = s))], () => show(mode, result));
  }

  function walk() {
    stage.run([{
      title: `Walk around ${here().name}`, text: "No enemies, no clock. Q and E never run out here, so try your abilities. Press Esc to leave.",
      sens: store.data.sens, prepare, create: (range) => new site.WalkDrill(range, here().id, kit()), onDone() {},
    }], app.goHome);
  }

  const statsOf = (s) => h("div", { class: "stats" },
    fact("Kills", String(s.kills)), fact("Headshots", drills.percent(s.headshots)),
    fact("Abilities used", drills.percent(s.abilities)), fact("Caught in a crossfire", String(s.crossfires)));

  const why = (s) => AT.recapView.whyBlock(s.deaths.filter((d) => d.why).map((d) => d.why));

  function shotPlan(s) {
    const shot = s.deaths.filter((d) => d.from);
    return shot.length ? h("section", null, h("h2", null, "Where you were shot"),
      h("p", null, "A cross is you, a red dot is the bot that got you."), h("div", { class: "death-map" }, mapPlan.deathPlan(AT.level(s.map), shot))) : null;
  }

  const resultBlock = ({ summary: s }) => h("section", null,
    h("h2", null, `Rounds on the map, level ${s.level}, ${AT.kits.find(s.kit).name}`),
    h("div", { class: "big" }, `${s.wins} / ${s.rounds}`), h("p", null, site.advice(s)), statsOf(s), why(s), shotPlan(s));

  function show(mode, s) {
    const next = site.nextLevel(s.level, s.wins);
    const move = next > s.level ? `Up to level ${next}.` : next < s.level ? `Down to level ${next} for now.` : `Staying at level ${next}.`;
    page(
      h("h2", null, `${NAMES[mode]} ${AT.mapData[s.map].name}, level ${s.level}, ${AT.kits.find(s.kit).name}`),
      h("div", { class: "big" }, `${s.wins} / ${s.rounds}`),
      h("p", null, `${site.advice(s)} ${move}`),
      statsOf(s), why(s), shotPlan(s),
      h("div", { class: "actions" },
        h("button", { class: "primary", onclick: () => start(mode) }, "Again"),
        h("button", { class: "quiet", onclick: () => start(after(mode)) }, `Now ${NAMES[after(mode)].toLowerCase()}`),
        h("button", { class: "quiet", onclick: app.goHome }, "Back")));
  }

  function lastText(mode) {
    const last = (store.data.history[mode] || []).slice(-1)[0];
    return last ? `Last time you won ${last.value % 100} of ${site.ROUNDS}` : "";
  }

  function renderKits() {
    const mine = kit();
    $("kits").replaceChildren(...AT.kits.KITS.map((k) => h("button", { class: "kit", "aria-pressed": String(k === mine), onclick: () => choose(k.id) },
      h("b", null, k.name), h("span", null, ...k.slots.map(([id]) => AT.abilityIcon(id))))));
    $("kit-about").replaceChildren(h("p", null, mine.about), h("ul", null, ...mine.slots.map(([id, n], i) => h("li", null,
      h("b", null, AT.kits.KEYS[i]), h("span", null, h("strong", null, `${AT.kits.ABILITIES[id].name}${n > 1 ? `, ${n} uses` : ""}. `), AT.kits.ABILITIES[id].about)))));
  }

  function choose(id) {
    store.save({ kit: id });
    renderKits();
    [...$("kits").children][AT.kits.KITS.findIndex((k) => k.id === id)].focus();
  }

  function render() {
    $("map-pick").replaceChildren(AT.mapPick.buttons(render));
    $("map-title").textContent = here().name;
    $("map-about").textContent = here().about;
    $("map-plan").replaceChildren(mapPlan.createPlan(AT.level(here().id), { labels: true }).svg);
    for (const mode of MODES) {
      $(`${mode}-last`).textContent = lastText(mode);
      $(`${mode}-level`).replaceChildren(AT.levelPicker(levelOf(mode), (level) => saveLevel(mode, level)));
    }
    renderKits();
  }

  function connect(a) {
    app = a;
    for (const mode of MODES) $(mode).addEventListener("click", () => start(mode));
    $("walk").addEventListener("click", walk);
  }

  AT.mapPage = { render, connect, roundsSet, resultBlock };
})(globalThis);

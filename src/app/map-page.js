// The Map tab: the plan, three ways to play it, and the results.
(function (root) {
  const AT = root.AT;
  const { store, stage, site, mapPlan, recoil, drills } = AT;
  const { h, fact, page } = AT.dom;
  const $ = (id) => document.getElementById(id);
  const MAP = "dermaga";
  const NAMES = { attack: "Attack", defend: "Defend" };
  const TEXT = {
    attack: "Clear the site corner by corner, then hold F in the marked zone to plant. The bots shoot back.",
    defend: "They come from two sides. Listen for footsteps and stop them before they plant.",
  };
  let app = null;
  const prepare = (range) => site.overlook(range, MAP);
  const levelOf = (mode) => (store.data.siteLevel || {})[mode] || 1;

  function set(mode, onResult) {
    const weapon = recoil.find(store.data.mainGun);
    return {
      title: `${NAMES[mode]} Dermaga`, text: TEXT[mode], gun: weapon.id, sens: store.data.sens, prepare,
      create: (range) => new site.SiteDrill(range, Math.random, weapon, levelOf(mode), mode, MAP),
      onDone: (drill) => {
        const s = drill.summary();
        store.addResult(mode, site.value(s));
        store.save({ siteLevel: Object.assign({}, store.data.siteLevel, { [mode]: site.nextLevel(s.level, s.wins) }) });
        onResult(s);
      },
    };
  }

  function start(mode) {
    let result;
    stage.run([set(mode, (s) => (result = s))], () => show(mode, result));
  }

  function walk() {
    stage.run([{
      title: "Walk around Dermaga", text: "No enemies, no clock. Learn the names on the minimap. Press Esc to leave.",
      sens: store.data.sens, prepare, create: (range) => new site.WalkDrill(range, MAP), onDone() {},
    }], app.goHome);
  }

  function show(mode, s) {
    const next = site.nextLevel(s.level, s.wins);
    const move = next > s.level ? `Up to level ${next}.` : next < s.level ? `Down to level ${next} for now.` : `Staying at level ${next}.`;
    const shot = s.deaths.filter((d) => d.from);
    page(
      h("h2", null, `${NAMES[mode]} Dermaga, level ${s.level}, ${s.weapon.name}`),
      h("div", { class: "big" }, `${s.wins} / ${s.rounds}`),
      h("p", null, `${site.advice(s)} ${move}`),
      h("div", { class: "stats" },
        fact("Kills", String(s.kills)), fact("Headshots", drills.percent(s.headshots)),
        fact("Shots while moving", drills.percent(s.onMove)), fact("Caught in a crossfire", String(s.crossfires))),
      shot.length ? h("section", null, h("h2", null, "Where you were shot"),
        h("p", null, "A cross is you, a red dot is the bot that got you."), h("div", { class: "death-map" }, mapPlan.deathPlan(AT.level(MAP), shot))) : null,
      h("div", { class: "actions" },
        h("button", { class: "primary", onclick: () => start(mode) }, "Again"),
        h("button", { class: "quiet", onclick: () => start(mode === "attack" ? "defend" : "attack") }, mode === "attack" ? "Now defend" : "Now attack"),
        h("button", { class: "quiet", onclick: app.goHome }, "Back")));
  }

  function lastText(mode) {
    const last = (store.data.history[mode] || []).slice(-1)[0];
    return `Bot level ${levelOf(mode)} of ${AT.fight.TOP_LEVEL}${last ? `, last time you won ${last.value % 100} of ${site.ROUNDS}` : ""}`;
  }

  function render() {
    if (!$("map-plan").firstChild) $("map-plan").append(mapPlan.createPlan(AT.level(MAP), { labels: true }).svg);
    for (const mode of ["attack", "defend"]) $(`${mode}-last`).textContent = lastText(mode);
  }

  function connect(a) {
    app = a;
    for (const mode of ["attack", "defend"]) $(mode).addEventListener("click", () => start(mode));
    $("walk").addEventListener("click", walk);
  }

  AT.mapPage = { render, connect };
})(globalThis);

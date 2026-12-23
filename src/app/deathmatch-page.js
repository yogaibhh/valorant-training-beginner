// The Deathmatch tab: choose the match, play it, read the results.
(function (root) {
  const AT = root.AT;
  const { store, stage, deathmatch, recoil, mapPlan, drills } = AT;
  const { h, fact, page } = AT.dom;
  const $ = (id) => document.getElementById(id);
  let app = null;

  // Saved choices, with your main gun as the first rifle.
  function setup() {
    const main = recoil.find(store.data.mainGun), pistol = main.category === "Sidearm";
    return Object.assign({ bots: 9, length: "full", level: 1, primary: pistol ? "vandal" : main.id, sidearm: pistol ? main.id : "ghost" }, store.data.deathmatch);
  }
  const save = (patch) => store.save({ deathmatch: Object.assign({}, store.data.deathmatch, patch) });

  function start() {
    const { bots, length, level, primary, sidearm } = setup(), map = AT.mapPick.current().id, role = AT.kitPick.current();
    let result;
    stage.run([{
      title: "Deathmatch", sens: store.data.sens, gun: primary,
      text: `Everyone is against you, and against each other. You play ${role.name}: ${role.slots.map(([id], i) => `${AT.kits.KEYS[i]} is ${AT.kits.ABILITIES[id].name.toLowerCase()}`).join(", ")}. B opens the guns, Tab shows the score.`,
      prepare: (range) => AT.site.overlook(range, map),
      create: (range) => new deathmatch.DeathmatchDrill(range, Math.random, { primary, sidearm }, level, map, { bots, length, kit: role.id }),
      onDone: (drill) => {
        result = drill.summary();
        store.addResult("deathmatch", result.kills);
        store.addSession(AT.progress.record(result, Date.now()));
        save({ level: deathmatch.levelAfter(result) });
      },
    }], () => show(result));
  }

  const keepGun = (id) => save({ [recoil.find(id).category === "Sidearm" ? "sidearm" : "primary"]: id });

  const ORDINAL = ["", "1st", "2nd", "3rd"];
  const place = (n) => ORDINAL[n] || `${n}th`;

  function boardTable(board) {
    return h("table", { class: "score-table" }, h("tr", null, h("th", null, "Player"), h("th", null, "Role"), h("th", null, "Kills"), h("th", null, "Deaths")),
      ...board.map((f, i) => h("tr", { class: f.you ? "you" : "" }, h("td", null, `${i + 1}  ${f.name}`), h("td", null, f.kit.name), h("td", null, String(f.kills)), h("td", null, String(f.deaths)))));
  }

  function show(s) {
    const next = deathmatch.levelAfter(s);
    const move = next > s.level ? `Bots go up to level ${next}.` : next < s.level ? `Bots go down to level ${next}.` : `Bots stay at level ${next}.`;
    const shot = s.falls.filter((f) => f.from).slice(-12);
    const name = (id) => (AT.kits.ABILITIES[id] ? AT.kits.ABILITIES[id].name : recoil.find(id).name);
    page(
      h("h2", null, `Deathmatch, bot level ${s.level}, ${AT.kits.find(s.kit).name}`),
      h("div", { class: "big" }, `${place(s.place)} of ${s.players}`),
      h("p", null, `${deathmatch.advice(s)} ${move}`),
      h("div", { class: "stats" }, fact("Kills / deaths", `${s.kills} / ${s.deaths}`), fact("Headshots", drills.percent(s.headshots)),
        fact("Best streak", String(s.best)), fact("Abilities used", String(s.used))),
      AT.recapView.whyBlock(s.why),
      h("div", { class: "match-row" },
        h("section", null, h("h2", null, "Final score"), boardTable(s.board)),
        h("section", null, h("h2", null, "Your kills by gun"),
          s.guns.length ? h("ul", { class: "gun-kills" }, ...s.guns.slice(0, 6).map(([id, n]) => h("li", null,
            AT.kits.ABILITIES[id] ? AT.abilityIcon(id) : AT.guns.icon(id), h("span", null, name(id)), h("b", null, String(n))))) : h("p", null, "No kills this time."))),
      shot.length ? h("section", null, h("h2", null, "Where you were shot"),
        h("p", null, `A cross is you, a red dot is who got you. ${drills.percent(s.behind)} came from behind.`),
        h("div", { class: "death-map" }, mapPlan.deathPlan(AT.level(s.map), shot))) : null,
      h("div", { class: "actions" }, h("button", { class: "primary", onclick: start }, "Again"), h("button", { class: "quiet", onclick: app.goHome }, "Back")));
  }

  // A row of choices where one is always on.
  function choice(host, options, current, onPick) {
    $(host).replaceChildren(...options.map(([value, label, note]) => h("button", { class: "pick", "aria-pressed": String(value === current), onclick: () => {
      onPick(value);
      render();
      $(host).children[options.findIndex(([v]) => v === value)].focus();
    } }, h("b", null, label), h("span", null, note))));
  }

  function select(host, guns, current, onPick) {
    $(host).replaceChildren(...guns.map((w) => h("option", { value: w.id, selected: w.id === current }, w.name)));
    $(host).onchange = (e) => onPick(e.target.value);
  }

  function render() {
    const s = setup(), { LENGTHS, CROWDS } = deathmatch;
    choice("dm-length", Object.entries(LENGTHS).map(([id, l]) => [id, l.name, `${l.goal} kills or ${l.seconds / 60} minutes`]), s.length, (length) => save({ length }));
    choice("dm-bots", CROWDS.map((n) => [n, `${n} bots`, { 6: "Room to breathe", 9: "Busy", 13: "Full lobby" }[n]]), s.bots, (bots) => save({ bots }));
    const isPistol = (w) => w.category === "Sidearm";
    select("dm-primary", recoil.WEAPONS.filter((w) => !isPistol(w)), s.primary, keepGun);
    select("dm-sidearm", recoil.WEAPONS.filter(isPistol), s.sidearm, keepGun);
    $("dm-map").replaceChildren(AT.mapPick.buttons(render));
    const scores = (store.data.history.deathmatch || []).map((r) => r.value);
    $("dm-last").textContent = scores.length ? `Your best is ${Math.max(...scores)} kills` : "";
    $("dm-level").replaceChildren(AT.levelPicker(s.level, (level) => save({ level })));
    $("dm-kits").replaceChildren(...AT.kitPick.panel((id, n) => `, ${n > 1 ? `${n} uses, each` : ""} back after ${AT.kits.BACK[id]} s`.replace(",  ", ", "), render));
  }

  function connect(a) {
    app = a;
    $("dm-start").addEventListener("click", start);
  }

  AT.deathmatchPage = { render, connect, keepGun, boardTable };
})(globalThis);

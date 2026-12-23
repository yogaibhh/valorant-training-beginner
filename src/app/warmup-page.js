// The pre-match warm-up and the duel, from button to result screen.
(function (root) {
  const AT = root.AT;
  const { store, stage, warmup, drillSets, recoil, recoilPage } = AT;
  const { h, page } = AT.dom;
  const TREND = { up: "Above your usual", down: "Below your usual", same: "As usual" };
  const BLOCK = { drill: drillSets.drillBlock, duel: drillSets.duelBlock, map: (r) => AT.mapPage.resultBlock(r), gun: recoilPage.resultBlock };
  const NAME = {
    drill: (id) => AT.drills.CATALOG[id].name, gun: (id) => `Recoil ${recoil.find(id).name}`,
    duel: () => "Duel", map: (modes) => `${modes.join(" and ")} on the map`,
  };
  let app = null;

  function startDuel() {
    let result;
    stage.run([drillSets.duelSet(store.data.mainGun, (r) => (result = r))], () => {
      page(drillSets.duelBlock(result), actions("Again", startDuel));
    });
  }

  const today = () => {
    const now = new Date();
    return warmup.plan(store.data.history, store.data.mainGun, now, AT.progress.weakSpots(store.data.sessions, now));
  };

  function start() {
    const results = [];
    const push = (r) => results.push(r);
    const sets = today().map((step) =>
      step.kind === "drill" ? drillSets.drillSet(step.id, push)
        : step.kind === "gun" ? recoilPage.gunSet(step.id, push)
          : step.kind === "map" ? AT.mapPage.roundsSet(step.id, push) : drillSets.duelSet(step.id, push));
    stage.run(sets, () => {
      const summaries = {};
      results.forEach((r) => (summaries[r.summary.kind === "spray" ? "spray" : r.id] = r.summary));
      const text = warmup.focus(summaries);
      store.save({ focus: { day: new Date().toDateString(), text } });
      app.tick("warmup", true);
      show(results, text);
    });
  }

  function row(r) {
    const c = warmup.compare(r.value, r.before, r.better);
    const trend = c ? TREND[c.trend] : "Nothing to compare yet";
    return h("tr", null, h("td", null, r.name), h("td", null, r.value === null ? "-" : r.format(r.value)), h("td", null, trend));
  }

  function show(results, text) {
    page(
      h("h2", null, "You are ready to play"),
      h("div", { class: "focus" }, h("span", null, "One focus for today's matches"), h("b", null, text)),
      h("section", null, h("h2", null, "Before you queue"),
        h("ol", { class: "steps" },
          h("li", null, "Practice Range, 5 minutes. Shoot 30 bots slowly, one bullet to the head, strafing and stopping."),
          h("li", null, "One Deathmatch. The score does not matter, only the focus above."),
          h("li", null, "Drink some water, rest two minutes, then queue."))),
      h("section", null, h("h2", null, "Today's results"),
        h("table", { class: "wide-table" }, h("tr", null, h("th", null, "Drill"), h("th", null, "Score"), h("th", null, "Against your last 5 sessions")), ...results.map(row)),
        h("details", null, h("summary", null, "Show details for each drill"),
          ...results.map((r) => BLOCK[r.kind](r)))),
      actions("Warm up again", start));
  }

  function actions(label, again) {
    return h("div", { class: "actions" },
      h("button", { class: "primary", onclick: () => app.goHome() }, "Back to home"),
      h("button", { class: "quiet", onclick: again }, label));
  }

  // What the warm-up holds today, for the home screen.
  function contents() {
    const steps = today(), picked = steps.filter((s) => s.picked).map((s) => NAME[s.kind](s.id));
    const all = `${steps.map((s) => NAME[s.kind](s.id)).join(", ")}.`;
    return picked.length ? `${all} ${picked.join(" and ")} ${picked.length > 1 ? "are" : "is"} there for your weak spots.` : all;
  }

  AT.warmupPage = { start, startDuel, contents, connect: (handlers) => (app = handlers) };
})(globalThis);

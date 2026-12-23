// Home screen, result screens and what each button starts.
(function (root) {
  const AT = root.AT;
  const { store, stage, finder, drills, drillSets, sensitivity, charts, warmupPage } = AT;
  const { CATALOG } = drills;
  const { h, fact, page } = AT.dom;
  const $ = (id) => document.getElementById(id);
  const { program } = AT;
  const ROUTINE = ["micro", "flick", "preaim", "hold", "track"];
  const MOVES = ["counter", "strafe", "cover", "peek", "info", "jump", "flash"];
  const BRAIN = [
    { id: "buy", name: "Buy phase", about: "One half with four teammates. Read the credits, then decide each round: buy, save or something in between.", start: () => AT.buyPage.start() },
    { id: "listen", name: CATALOG.listen.name, about: CATALOG.listen.about, format: CATALOG.listen.format, start: () => startDrills(["listen"]) },
    { id: "position", name: "Positioning", about: "Click where you would stand on a floor plan. Enemy sightlines are worked out from its walls.", start: () => startPosition() },
    { id: "skill", name: "Agent abilities", about: "When to use what on Sage, Brimstone, Killjoy, Phoenix and Sova.", start: () => startQuiz(["skill"], "skill") },
    { id: "ronde", name: "Round decisions", about: "Trades, economy, spike, sound and when to rotate.", start: () => startQuiz(["ronde"], "ronde") },
  ];

  const seed = () => Math.floor(Math.random() * 2 ** 32);
  const cmText = (sens) =>
    store.data.dpi ? `${charts.number(sensitivity.cmPer360(sens, store.data.dpi), 0)} cm` : "measure DPI first";

  function goHome() {
    AT.lobby.open(AT.lobby.tab);
    renderHome();
  }

  const rawText = () => (store.data.raw === false
    ? "This browser alters mouse movement. Use Edge or Chrome on a computer"
    : "Same as Valorant");

  function renderHome() {
    $("sens").value = store.data.sens;
    $("scoped").value = store.data.scoped;
    $("dpi").value = store.data.dpi || "";
    const moved = (store.data.history.transfer || []).map((r) => r.value);
    $("transfer-best").textContent = moved.length ? `Best: ${Math.max(...moved)} of ${AT.transfer.ROUNDS * 3} kills.` : "";
    $("volume").value = store.data.volume * 100;
    $("volume-text").textContent = `${Math.round(store.data.volume * 100)}%`;
    renderGraphics();
    $("cm").textContent = cmText(store.data.sens);
    $("raw").textContent = rawText();
    const runs = store.data.finderRuns.slice(-4).map((r) => r.recommended.toFixed(3));
    $("finder-last").textContent = runs.length ? `Earlier suggestions: ${runs.join(", ")}` : "";
    for (const [host, ids] of [["drills", ROUTINE], ["moves", MOVES]]) {
      $(host).replaceChildren(...ids.map((id) => {
        const d = CATALOG[id];
        return drillRow(id, d.name, d.about, d.better, d.format, () => startDrills([id]));
      }));
    }
    $("brain").replaceChildren(...BRAIN.map((b) => drillRow(b.id, b.name, b.about, 1, b.format || ((v) => `${v} / 100`), b.start)));
    AT.recoilPage.renderShop();
    renderDuel();
    AT.mapPage.render();
    AT.deathmatchPage.render();
    AT.progressPage.render();
    renderProgram();
  }

  function drillRow(id, name, about, better, format, start) {
    const values = (store.data.history[id] || []).map((r) => r.value);
    const best = values.length ? (better > 0 ? Math.max(...values) : Math.min(...values)) : null;
    return h("li", null,
      AT.drillIcon(id),
      h("div", null, h("h3", null, name), h("p", null, about)),
      h("div", { class: "best" }, best === null ? "" : format(best),
        h("small", null, values.length ? `best of ${values.length}` : "not played yet"),
        values.length > 1 ? charts.sparkline(values) : null),
      h("button", { class: "quiet", "aria-label": `Start ${name}`, onclick: start }, "Start"));
  }

  // The warm-up sets today's focus. Before that, a fixed one per weekday.
  function focusToday(today) {
    const f = store.data.focus;
    return f && f.day === today.toDateString() ? f.text : program.focusFor(today);
  }

  // Duel section
  function renderDuel() {
    $("main-gun").replaceChildren(...AT.recoil.WEAPONS.map((w) =>
      h("option", { value: w.id, selected: w.id === store.data.mainGun }, w.name)));
    const last = (store.data.history.duel || []).slice(-1)[0];
    $("duel-last").textContent = last ? `Last time you won ${last.value % 100} of ${AT.duel.ROUNDS}` : "";
    $("duel-level").replaceChildren(AT.levelPicker(store.data.duelLevel, (duelLevel) => store.save({ duelLevel })));
  }

  // Daily program
  function renderProgram() {
    const today = new Date();
    const done = program.doneToday(store.data.program, today);
    const next = program.STEPS.find((s) => !done.includes(s.id));
    const start = { warmup: warmupPage.start, position: startPosition, quiz: () => startQuiz(["skill", "ronde"], "campur") };
    $("week").textContent = `${program.activeDays(store.data.program, today)}/7 active days`;
    const warm = program.STEPS.find((s) => s.id === "warmup");
    $("play").textContent = done.includes("warmup") ? "Again" : "Start";
    $("play-about").textContent = `${warm.minutes} minutes before you queue: ${warmupPage.contents()}`;
    $("program").replaceChildren(...program.STEPS.map((s) => {
      const isDone = done.includes(s.id);
      const about = s.about || (s.id === "warmup" ? "Seven short drills, then two rounds on the map." : `Focus: ${focusToday(today)}`);
      const button = s.inGame
        ? h("button", { class: "quiet", "aria-pressed": String(isDone), onclick: () => tick(s.id, !isDone) }, isDone ? "Undo" : "Mark done")
        : h("button", { class: "quiet", onclick: start[s.id] }, isDone ? "Again" : "Start");
      return h("li", { class: isDone ? "done" : s === next ? "next" : "" },
        h("i", { class: "check", role: "img", "aria-label": isDone ? "Done" : "Not done" }),
        h("div", null, h("h3", null, s.name), h("p", null, about)),
        h("span", { class: "where" }, h("b", null, `${s.minutes} min`), s.inGame ? "in Valorant" : "here"), button);
    }));
  }

  function tick(id, on) {
    store.save({ program: program.mark(store.data.program, new Date(), id, on) });
    renderProgram();
  }

  // Positioning and quizzes
  function startPosition() {
    AT.positioningView.start((score) => {
      store.addResult("position", score);
      tick("position", true);
      brainResult("Positioning", score, score >= 80
        ? "Good habits. In a match, look for spots open to one side only and close to cover."
        : "Before you stand anywhere, ask two things: from how many sides can I be seen, and where do I hide?", startPosition);
    });
  }

  function startQuiz(topics, id) {
    AT.quiz.start(topics, (score) => {
      store.addResult(id, score);
      tick("quiz", true);
      brainResult("Abilities and decisions", score, score === 100
        ? "All correct. Now try one of them in your next match."
        : "The ones you missed come first next time.", () => startQuiz(topics, id));
    });
  }

  function brainResult(name, score, advice, again) {
    page(h("h2", null, name), h("div", { class: "big" }, String(score)), h("p", null, advice),
      h("div", { class: "actions" },
        h("button", { class: "primary", onclick: goHome }, "Back to missions"),
        h("button", { class: "quiet", onclick: again }, "Again")));
  }

  // Training
  function startDrills(ids) {
    const done = [];
    stage.run(ids.map((id) => drillSets.drillSet(id, (r) => done.push(r))), () => {
      page(...done.map(drillSets.drillBlock), h("div", { class: "actions" },
        h("button", { class: "primary", onclick: () => startDrills(ids) }, "Again"),
        h("button", { class: "quiet", onclick: () => goHome() }, "Back")));
    });
  }

  // Sensitivity finder
  function startFinder() {
    const center = store.data.sens;
    const rand = AT.math.rng(seed());
    const plan = finder.plan(center, rand);
    const sets = plan.map((set, i) => ({
      title: set.warmup ? "Warm-up" : `Set ${i} of ${plan.length - 1}`,
      text: i ? "Move the mouse to get a feel for it, then hit heads as fast and as accurately as you can."
        : "Shoot the bots in the head. This set does not count.",
      sens: set.sens,
      create: (range) => finder.createSet(range, rand),
      onDone: (drill) => (set.log = drill.log),
    }));
    stage.run(sets, () => {
      const rows = finder.samples(plan).map(([l, s]) => [l, Math.round(s * 1000) / 1000]);
      const same = store.data.finderRuns.filter((r) => r.center === center);
      const pooled = same.flatMap((r) => r.rows).concat(rows);
      const result = finder.analyse(pooled, center);
      const run = { at: Date.now(), center, rows, recommended: result.recommended };
      store.save({ finderRuns: store.data.finderRuns.concat(run).slice(-12) });
      showFinderResult(result, same.length + 1, center);
    });
  }

  function verdictText(r, runs, center) {
    const range = `${r.low.toFixed(3)} to ${r.high.toFixed(3)}`;
    if (r.verdict === "unclear") {
      return "No clear result yet, so keep your sensitivity for now. Your scores are too similar or too uneven. Test again to add data.";
    }
    if (r.verdict === "keep") {
      return `Your current sensitivity is fine. No other one scored clearly better. A good range for you is ${range}.`;
    }
    const more = r.atEdge ? " This is at the edge of the tested range, so switch to it and test again." :
      r.confident ? "" : " This is still a rough result. Test once more to be surer.";
    return `You score about ${charts.number(r.gain * 100, 0)}% better than at ${center.toFixed(3)}. A good range for you is ${range}.${more}`;
  }

  function showFinderResult(r, runs, center) {
    const plot = h("div", { class: "plot" });
    charts.scoreChart(plot, r);
    const table = h("table", null,
      h("tr", null, h("th", null, "Sensitivity"), h("th", null, "Average score"), h("th", null, "Targets")),
      ...r.points.map((p) => h("tr", null, h("td", null, p.sens.toFixed(3)),
        h("td", null, charts.number(p.score, 2)), h("td", null, String(p.count)))));
    page(
      h("h2", null, r.verdict === "change" ? "Suggested sensitivity" : "Keep using"),
      h("div", { class: "big" }, r.recommended.toFixed(3)),
      h("p", null, verdictText(r, runs, center)),
      store.data.raw !== false ? null : h("p", { class: "muted" },
        "This browser alters mouse movement, so the number may not match Valorant. Test again in Edge or Chrome."),
      h("div", { class: "stats" },
        fact("Distance per 360°", cmText(r.recommended)),
        fact("Tests combined", String(runs)),
        fact("Targets counted", String(r.points.reduce((s, p) => s + p.count, 0)))),
      h("section", null, h("h2", null, "Score at each sensitivity"),
        h("p", null, "Higher is better. The score combines speed, target distance and misses."),
        plot, h("details", null, h("summary", null, "Show the numbers"), table)),
      h("div", { class: "actions" },
        r.verdict === "change"
          ? h("button", { class: "primary", onclick: () => { store.save({ sens: r.recommended }); goHome(); } },
            `Use ${r.recommended.toFixed(3)} in the trainer`) : null,
        h("button", { class: r.verdict === "change" ? "quiet" : "primary", onclick: startFinder }, "Test again"),
        h("button", { class: "quiet", onclick: () => goHome() }, "Back")));
  }

  // Setup
  // Three shots, then a headshot kill, with your own main gun.
  function testSound() {
    const gun = store.data.mainGun;
    [150, 450, 750].forEach((ms) => setTimeout(() => AT.sound.shot(gun), ms));
    setTimeout(() => { AT.sound.hit("head"); AT.sound.kill(1, "head"); }, 780);
  }

  const GRAPHICS = {
    best: ["Best look", "Contact shadows, soft light and glow"],
    balanced: ["Balanced", "Glow, without contact shadows"],
    fast: ["Fastest", "Fewer pixels, for a hot or older laptop"],
  };
  function renderGraphics() {
    const mine = store.data.graphics;
    $("graphics").replaceChildren(...Object.entries(GRAPHICS).map(([id, [name, about]]) => h("button", { class: "pick", "aria-pressed": String(id === mine), onclick: () => {
      store.save({ graphics: id });
      if (stage.renderer) stage.renderer.setQuality(id);
      renderGraphics();
      AT.lobby.refresh();
      $("graphics").querySelector("[aria-pressed=true]").focus();
    } }, h("b", null, name), h("span", null, about))));
  }

  function measureDpi() {
    stage.slide((counts) => {
      const dpi = sensitivity.dpiFromSlide(counts, 10);
      const ok = dpi >= 200 && dpi <= 26000;
      if (ok) store.save({ dpi });
      goHome();
      $("raw").textContent = ok ? `Measured ${dpi} DPI. Repeat once to be sure` : "No reading. Slide exactly 10 cm, then hold still";
    });
  }

  $("sens").addEventListener("change", (e) => {
    const v = parseFloat(e.target.value);
    if (v > 0 && v <= 5) store.save({ sens: v });
    renderHome();
  });
  $("scoped").addEventListener("change", (e) => {
    const v = parseFloat(e.target.value);
    if (v > 0 && v <= 5) store.save({ scoped: v });
    renderHome();
  });
  $("volume").addEventListener("input", (e) => {
    store.save({ volume: e.target.value / 100 });
    $("volume-text").textContent = `${e.target.value}%`;
    AT.sound.setVolume();
  });
  $("volume").addEventListener("change", () => AT.sound.shot(store.data.mainGun));
  $("volume-test").addEventListener("click", testSound);
  $("transfer").addEventListener("click", AT.recoilPage.startTransfer);
  $("play").addEventListener("click", warmupPage.start);
  $("dpi").addEventListener("change", (e) => {
    const v = parseInt(e.target.value, 10);
    store.save({ dpi: v >= 100 && v <= 32000 ? v : null });
    renderHome();
  });
  $("main-gun").addEventListener("change", (e) => {
    store.save({ mainGun: e.target.value });
    AT.lobby.refresh();
    renderHome();
  });
  $("duel").addEventListener("click", warmupPage.startDuel);
  $("measure").addEventListener("click", measureDpi);
  $("find").addEventListener("click", startFinder);
  $("move-all").addEventListener("click", () => startDrills(MOVES));
  $("routine").addEventListener("click", () => startDrills(ROUTINE));
  AT.lobby.connect(renderHome);
  AT.recoilPage.connect({ goHome });
  AT.mapPage.connect({ goHome });
  AT.deathmatchPage.connect({ goHome });
  AT.progressPage.connect({ goHome, startDrills });
  AT.buyPage.connect({ goHome, tick });
  warmupPage.connect({ goHome, tick });
  goHome();
})(globalThis);

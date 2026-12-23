// Home screen, result screens and what each button starts.
(function (root) {
  const AT = root.AT;
  const { store, stage, finder, drills, drillSets, sensitivity, charts, warmupPage } = AT;
  const { CATALOG } = drills;
  const { h, fact, page } = AT.dom;
  const $ = (id) => document.getElementById(id);
  const { program } = AT;
  const ROUTINE = ["micro", "flick", "hold", "track"];
  const MOVES = ["counter", "strafe", "peek", "info", "flash"];
  const BRAIN = [
    { id: "position", name: "Posisi", about: "Klik tempat berdiri di denah. Garis pandang musuh dihitung dari temboknya.", start: () => startPosition() },
    { id: "skill", name: "Skill agent", about: "Kapan pakai skill Sage, Brimstone, Killjoy, Phoenix, dan Sova.", start: () => startQuiz(["skill"], "skill") },
    { id: "ronde", name: "Keputusan ronde", about: "Trade, ekonomi, spike, suara, dan kapan harus pindah.", start: () => startQuiz(["ronde"], "ronde") },
  ];

  const seed = () => Math.floor(Math.random() * 2 ** 32);
  const cmText = (sens) =>
    store.data.dpi ? `${charts.number(sensitivity.cmPer360(sens, store.data.dpi), 0)} cm` : "ukur DPI dulu";

  function goHome() {
    AT.lobby.open(AT.lobby.tab);
    renderHome();
  }

  const rawText = () => (store.data.raw === false
    ? "Browser ini mengubah gerakan mouse. Pakai Edge atau Chrome di laptop"
    : "Sama dengan Valorant");

  function renderHome() {
    $("sens").value = store.data.sens;
    $("scoped").value = store.data.scoped;
    $("dpi").value = store.data.dpi || "";
    const moved = (store.data.history.transfer || []).map((r) => r.value);
    $("transfer-best").textContent = moved.length ? `Terbaik ${Math.max(...moved)} dari ${AT.transfer.ROUNDS * 3} kill.` : "";
    $("volume").value = store.data.volume * 100;
    $("volume-text").textContent = `${Math.round(store.data.volume * 100)}%`;
    $("cm").textContent = cmText(store.data.sens);
    $("raw").textContent = rawText();
    const runs = store.data.finderRuns.slice(-4).map((r) => r.recommended.toFixed(3));
    $("finder-last").textContent = runs.length ? `Saran sebelumnya: ${runs.join(", ")}` : "";
    for (const [host, ids] of [["drills", ROUTINE], ["moves", MOVES]]) {
      $(host).replaceChildren(...ids.map((id) => {
        const d = CATALOG[id];
        return drillRow(id, d.name, d.about, d.better, d.format, () => startDrills([id]));
      }));
    }
    $("brain").replaceChildren(...BRAIN.map((b) => drillRow(b.id, b.name, b.about, 1, (v) => `${v} / 100`, b.start)));
    AT.recoilPage.renderShop();
    renderDuel();
    renderProgram();
  }

  function drillRow(id, name, about, better, format, start) {
    const values = (store.data.history[id] || []).map((r) => r.value);
    const best = values.length ? (better > 0 ? Math.max(...values) : Math.min(...values)) : null;
    return h("li", null,
      AT.drillIcon(id),
      h("div", null, h("h3", null, name), h("p", null, about)),
      h("div", { class: "best" }, best === null ? "" : format(best),
        h("small", null, values.length ? `terbaik dari ${values.length}` : "belum pernah"),
        values.length > 1 ? charts.sparkline(values) : null),
      h("button", { class: "quiet", "aria-label": `Mulai ${name}`, onclick: start }, "Mulai"));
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
    $("duel-last").textContent = `Level bot ${store.data.duelLevel} dari ${AT.duel.TOP_LEVEL}` + (last ? `, terakhir menang ${last.value % 100} dari ${AT.duel.ROUNDS}` : "");
  }

  // Daily program
  function renderProgram() {
    const today = new Date();
    const done = program.doneToday(store.data.program, today);
    const next = program.STEPS.find((s) => !done.includes(s.id));
    const start = { warmup: warmupPage.start, position: startPosition, quiz: () => startQuiz(["skill", "ronde"], "campur") };
    $("week").textContent = `${program.activeDays(store.data.program, today)}/7 hari aktif`;
    const warm = program.STEPS.find((s) => s.id === "warmup");
    $("play").textContent = done.includes("warmup") ? "Ulangi" : "Mulai";
    $("play-about").textContent = `${warm.minutes} menit sebelum masuk match: ${warmupPage.contents()}.`;
    $("program").replaceChildren(...program.STEPS.map((s) => {
      const isDone = done.includes(s.id);
      const about = s.about || (s.id === "warmup" ? "Tujuh latihan pendek, ditutup duel." : `Fokus: ${focusToday(today)}`);
      const button = s.inGame
        ? h("button", { class: "quiet", "aria-pressed": String(isDone), onclick: () => tick(s.id, !isDone) }, isDone ? "Batal" : "Tandai")
        : h("button", { class: "quiet", onclick: start[s.id] }, isDone ? "Ulangi" : "Mulai");
      return h("li", { class: isDone ? "done" : s === next ? "next" : "" },
        h("i", { class: "check", role: "img", "aria-label": isDone ? "Selesai" : "Belum" }),
        h("div", null, h("h3", null, s.name), h("p", null, about)),
        h("span", { class: "where" }, h("b", null, `${s.minutes} menit`), s.inGame ? "di Valorant" : "di sini"), button);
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
      brainResult("Posisi", score, score >= 80
        ? "Kebiasaan bagus. Di match, cari sudut yang cuma kebuka ke satu arah dan mepet cover."
        : "Sebelum berdiri di mana pun, tanya dua hal: dari berapa arah aku kelihatan, dan ke mana aku sembunyi?", startPosition);
    });
  }

  function startQuiz(topics, id) {
    AT.quiz.start(topics, (score) => {
      store.addResult(id, score);
      tick("quiz", true);
      brainResult("Skill dan keputusan", score, score === 100
        ? "Semua benar. Sekarang coba terapkan satu di match berikutnya."
        : "Soal yang salah bakal muncul duluan di sesi berikutnya.", () => startQuiz(topics, id));
    });
  }

  function brainResult(name, score, advice, again) {
    page(h("h2", null, name), h("div", { class: "big" }, String(score)), h("p", null, advice),
      h("div", { class: "actions" },
        h("button", { class: "primary", onclick: goHome }, "Kembali ke program"),
        h("button", { class: "quiet", onclick: again }, "Ulangi")));
  }

  // Training
  function startDrills(ids) {
    const done = [];
    stage.run(ids.map((id) => drillSets.drillSet(id, (r) => done.push(r))), () => {
      page(...done.map(drillSets.drillBlock), h("div", { class: "actions" },
        h("button", { class: "primary", onclick: () => startDrills(ids) }, "Ulangi"),
        h("button", { class: "quiet", onclick: () => goHome() }, "Kembali")));
    });
  }

  // Sensitivity finder
  function startFinder() {
    const center = store.data.sens;
    const rand = AT.math.rng(seed());
    const plan = finder.plan(center, rand);
    const sets = plan.map((set, i) => ({
      title: set.warmup ? "Pemanasan" : `Set ${i} dari ${plan.length - 1}`,
      text: i ? "Gerakin mouse dulu buat ngerasain, lalu tembak kepala secepat dan seakurat mungkin."
        : "Tembak kepala bot. Set ini belum dihitung.",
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
    const range = `${r.low.toFixed(3)} sampai ${r.high.toFixed(3)}`;
    if (r.verdict === "unclear") {
      return "Hasilnya belum jelas, jadi jangan ganti sens dulu. Skor kamu di tiap sens masih terlalu mirip atau naik turun. Ulangi tes buat nambah data.";
    }
    if (r.verdict === "keep") {
      return `Sens kamu sekarang sudah pas. Sens lain nggak kasih skor yang jelas lebih bagus. Kisaran yang cocok ${range}.`;
    }
    const more = r.atEdge ? " Ini di ujung rentang tes, jadi pakai sens ini lalu ulangi tes." :
      r.confident ? "" : " Hasilnya masih kasar, ulangi tes sekali lagi biar lebih yakin.";
    return `Skor kamu sekitar ${charts.number(r.gain * 100, 0)}% lebih bagus dibanding sens ${center.toFixed(3)}. Kisaran yang cocok ${range}.${more}`;
  }

  function showFinderResult(r, runs, center) {
    const plot = h("div", { class: "plot" });
    charts.scoreChart(plot, r);
    const table = h("table", null,
      h("tr", null, h("th", null, "Sensitivity"), h("th", null, "Skor rata-rata"), h("th", null, "Target")),
      ...r.points.map((p) => h("tr", null, h("td", null, p.sens.toFixed(3)),
        h("td", null, charts.number(p.score, 2)), h("td", null, String(p.count)))));
    page(
      h("h2", null, r.verdict === "change" ? "Sensitivity yang disaranin" : "Tetap pakai"),
      h("div", { class: "big" }, r.recommended.toFixed(3)),
      h("p", null, verdictText(r, runs, center)),
      store.data.raw !== false ? null : h("p", { class: "muted" },
        "Browser ini mengubah gerakan mouse, jadi angka ini belum tentu sama di Valorant. Ulangi tes di Edge atau Chrome."),
      h("div", { class: "stats" },
        fact("Jarak putar 360°", cmText(r.recommended)),
        fact("Tes yang digabung", String(runs)),
        fact("Target dihitung", String(r.points.reduce((s, p) => s + p.count, 0)))),
      h("section", null, h("h2", null, "Skor di tiap sensitivitas"),
        h("p", null, "Makin tinggi makin bagus. Skor menggabungkan kecepatan, jarak target, dan tembakan meleset."),
        plot, h("details", null, h("summary", null, "Lihat tabel angka"), table)),
      h("div", { class: "actions" },
        r.verdict === "change"
          ? h("button", { class: "primary", onclick: () => { store.save({ sens: r.recommended }); goHome(); } },
            `Pakai ${r.recommended.toFixed(3)} di trainer`) : null,
        h("button", { class: r.verdict === "change" ? "quiet" : "primary", onclick: startFinder }, "Ulangi tes"),
        h("button", { class: "quiet", onclick: () => goHome() }, "Kembali")));
  }

  // Setup
  // Three shots, then a headshot kill, with your own main gun.
  function testSound() {
    const gun = store.data.mainGun;
    [150, 450, 750].forEach((ms) => setTimeout(() => AT.sound.shot(gun), ms));
    setTimeout(() => { AT.sound.hit("head"); AT.sound.kill(1, "head"); }, 780);
  }

  function measureDpi() {
    stage.slide((counts) => {
      const dpi = sensitivity.dpiFromSlide(counts, 10);
      const ok = dpi >= 200 && dpi <= 26000;
      if (ok) store.save({ dpi });
      goHome();
      $("raw").textContent = ok ? `DPI kebaca ${dpi}. Ulangi sekali buat mastiin` : "Nggak kebaca. Geser pas 10 cm, lalu diam";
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
  warmupPage.connect({ goHome, tick });
  goHome();
})(globalThis);

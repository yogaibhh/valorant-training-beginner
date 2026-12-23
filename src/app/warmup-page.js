// The pre-match warm-up and the duel, from button to result screen.
(function (root) {
  const AT = root.AT;
  const { store, stage, warmup, drillSets, recoil, recoilPage } = AT;
  const { h, page } = AT.dom;
  const TREND = { up: "Di atas biasanya", down: "Di bawah biasanya", same: "Seperti biasa" };
  let app = null;

  function startDuel() {
    let result;
    stage.run([drillSets.duelSet(store.data.mainGun, (r) => (result = r))], () => {
      page(drillSets.duelBlock(result), actions("Ulangi", startDuel));
    });
  }

  function start() {
    const results = [];
    const push = (r) => results.push(r);
    const sets = warmup.plan(store.data.history, store.data.mainGun).map((step) =>
      step.kind === "drill" ? drillSets.drillSet(step.id, push)
        : step.kind === "gun" ? recoilPage.gunSet(step.id, push) : drillSets.duelSet(step.id, push));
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
    const trend = c ? TREND[c.trend] : "Belum ada pembanding";
    return h("tr", null, h("td", null, r.name), h("td", null, r.value === null ? "-" : r.format(r.value)), h("td", null, trend));
  }

  function show(results, text) {
    page(
      h("h2", null, "Kamu siap main"),
      h("div", { class: "focus" }, h("span", null, "Satu fokus buat match hari ini"), h("b", null, text)),
      h("section", null, h("h2", null, "Sebelum masuk match"),
        h("ol", { class: "steps" },
          h("li", null, "Practice Range 5 menit. Tembak 30 bot pelan-pelan, satu peluru ke kepala, sambil geser dan berhenti."),
          h("li", null, "Satu Deathmatch. Skornya nggak penting, cuma latih fokus di atas."),
          h("li", null, "Minum, istirahat dua menit, baru cari match."))),
      h("section", null, h("h2", null, "Hasil hari ini"),
        h("table", { class: "wide-table" }, h("tr", null, h("th", null, "Latihan"), h("th", null, "Skor"), h("th", null, "Dibanding 5 sesi terakhir")), ...results.map(row)),
        h("details", null, h("summary", null, "Lihat detail tiap latihan"),
          ...results.map((r) => (r.kind === "drill" ? drillSets.drillBlock(r) : r.kind === "duel" ? drillSets.duelBlock(r) : recoilPage.resultBlock(r))))),
      actions("Ulangi pemanasan", start));
  }

  function actions(label, again) {
    return h("div", { class: "actions" },
      h("button", { class: "primary", onclick: () => app.goHome() }, "Kembali ke depan"),
      h("button", { class: "quiet", onclick: again }, label));
  }

  // What the warm-up holds today, for the home screen.
  function contents() {
    return warmup.plan(store.data.history, store.data.mainGun).map((s) =>
      s.kind === "drill" ? AT.drills.CATALOG[s.id].name : s.kind === "gun" ? `Recoil ${recoil.find(s.id).name}` : "Duel").join(", ");
  }

  AT.warmupPage = { start, startDuel, contents, connect: (handlers) => (app = handlers) };
})(globalThis);

// The Progress tab: what to work on, how you do per day, and backups.
(function (root) {
  const AT = root.AT;
  const { store, progress, charts, backup } = AT;
  const { h } = AT.dom;
  const $ = (id) => document.getElementById(id);
  const DAYS = 30;
  const TREND = { better: "Better than the week before", worse: "Worse than the week before", same: "About the same as the week before" };
  let app = null;

  const shortDate = (at) => new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  const start = (id) => h("button", { class: "quiet", onclick: () => app.startDrills([id]) }, AT.drills.CATALOG[id].name);

  function renderWeak(now) {
    const host = $("weak"), { sessions } = store.data;
    if (!progress.ready(sessions, now)) {
      host.replaceChildren(h("h2", null, "Your weak spot"),
        h("p", null, "Not enough fights in the last 7 days to tell. One deathmatch, or two sets of duels, is enough. After that the warm-up picks drills for you."));
      return;
    }
    const [first, ...rest] = progress.weakSpots(sessions, now);
    if (!first) {
      host.replaceChildren(h("h2", null, "No clear weak spot this week"),
        h("p", null, "Nothing stands out in how you shoot or why you go down. Raise the bot level by one and keep the warm-up going."));
      return;
    }
    host.replaceChildren(
      h("div", { class: "weak-main" }, h("p", null, "Work on this first"), h("h2", null, first.name), h("p", null, `${first.evidence}. ${first.fix}`),
        first.improving ? h("p", { class: "good" }, "Already better than the week before.") : null,
        h("div", { class: "actions" }, ...first.drills.map(start))),
      rest.length ? h("div", { class: "weak-next" }, h("h3", null, "After that"), h("ul", null, ...rest.slice(0, 2).map((w) =>
        h("li", null, h("b", null, w.name), h("span", null, `${w.evidence}.`), start(w.drills[0]))))) : null);
  }

  function chartBlock(metric, now) {
    const points = progress.perDay(metric, store.data, now, DAYS), week = progress.weekly(metric, store.data, now);
    const plot = h("div", { class: "plot" });
    if (points.length) charts.trendChart(plot, { name: metric.name, points, format: metric.format, days: DAYS, now, date: shortDate });
    return h("section", { class: "trend" },
      h("h2", null, metric.name), h("p", null, metric.about),
      points.length ? h("div", { class: "trend-now" }, h("b", null, week.value === null ? "-" : metric.format(week.value)),
        h("span", null, week.value === null ? "Nothing in the last 7 days" : "Last 7 days",
          week.trend ? h("small", { class: week.trend }, `${TREND[week.trend]}, ${metric.format(week.before)}`) : null)) : null,
      points.length ? plot : h("p", { class: "trend-empty" }, `${metric.start} to start this chart.`));
  }

  function numbers(now) {
    const columns = progress.METRICS.map((m) => new Map(progress.perDay(m, store.data, now, DAYS).map((p) => [p.at, m.format(p.value)])));
    const days = [...new Set(columns.flatMap((c) => [...c.keys()]))].sort((a, b) => b - a);
    if (!days.length) return null;
    return h("details", null, h("summary", null, "Show the numbers"), h("table", null,
      h("tr", null, h("th", null, "Day"), ...progress.METRICS.map((m) => h("th", null, m.name))),
      ...days.map((d) => h("tr", null, h("td", null, shortDate(d)), ...columns.map((c) => h("td", null, c.get(d) || "-"))))));
  }

  function render() {
    const now = Date.now();
    renderWeak(now);
    $("trends").replaceChildren(...progress.METRICS.map((m) => chartBlock(m, now)));
    $("numbers").replaceChildren(...[numbers(now)].filter(Boolean));
  }

  // Backups
  const say = (...nodes) => $("backup-note").replaceChildren(...nodes);

  function saveFile() {
    const url = URL.createObjectURL(new Blob([backup.pack(store.data, Date.now())], { type: "application/json" }));
    const name = `aim-yard-${new Date().toLocaleDateString("sv-SE")}.json`;
    h("a", { href: url, download: name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    say(`Saved as ${name} in your downloads.`);
  }

  // Loading replaces everything, so it asks first.
  async function openFile(e) {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 5e6) return say("This file is too large to be a backup.");
    const got = backup.unpack(await file.text());
    if (got.error) return say(got.error);
    const when = got.saved ? ` from ${shortDate(got.saved)}` : "";
    const yes = h("button", { class: "primary", onclick: () => {
      store.replace(got.data);
      AT.sound.setVolume();
      app.goHome();
      say("Backup loaded.");
      $("load-backup").focus();
    } }, "Replace my scores");
    say(h("span", null, `This backup${when} holds ${got.results} drill results. It replaces every score and setting in this browser.`),
      h("span", { class: "actions" }, yes, h("button", { class: "quiet", onclick: () => { say("Nothing changed."); $("load-backup").focus(); } }, "Keep what I have")));
    yes.focus();
  }

  function connect(a) {
    app = a;
    $("save-backup").addEventListener("click", saveFile);
    $("load-backup").addEventListener("click", () => $("backup-file").click());
    $("backup-file").addEventListener("change", openFile);
  }

  AT.progressPage = { render, connect };
})(globalThis);

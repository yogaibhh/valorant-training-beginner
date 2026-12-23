// Gun picker, and the result screen after a recoil drill.
(function (root) {
  const AT = root.AT;
  const { h, svg, fact, page } = AT.dom;
  const { store, stage, recoil, recoilDrills: drills, sensitivity, charts } = AT;
  const { RAD, mean } = AT.math;
  const GROUPS = [["Rifle", "Rifle"], ["SMG", "SMG"], ["Sidearm", "Pistol"], ["Heavy", "Heavy"], ["Shotgun", "Shotgun"], ["Sniper", "Sniper"]];
  const HOW = {
    spray: "Hold the trigger until the mag is empty. Pull the mouse down to keep the bullets on the chest.",
    Sniper: "Right click to scope, aim, then click.",
    tap: "Aim, click once, let the crosshair come down, then click again.",
  };
  const one = (x) => x.toFixed(1);
  let app = null;

  // How far to pull down to cancel the whole climb.
  function pullText(w) {
    const counts = w.kick.climb / (sensitivity.DEGREES_PER_COUNT * store.data.sens);
    return store.data.dpi ? `pull about ${one((counts / store.data.dpi) * 2.54)} cm` : null;
  }

  function best(w) {
    const list = store.data.history[`gun-${w.id}`];
    return list ? drills.format(w, Math.max(...list.map((r) => r.value))) : "";
  }

  // Laid out in columns like the buy menu, with prices.
  const COLUMNS = [["Sidearm"], ["SMG", "Shotgun"], ["Rifle"], ["Sniper", "Heavy"]];
  const NAMES = Object.fromEntries(GROUPS);

  function renderShop() {
    document.getElementById("gun-shop").replaceChildren(...COLUMNS.map((groups) => h("div", { class: "shop-column" },
      ...groups.flatMap((g) => [h("h2", null, NAMES[g]), ...recoil.WEAPONS.filter((w) => w.category === g).map(tile)]))));
    renderDetail(recoil.find(store.data.mainGun));
  }

  function tile(w) {
    const b = h("button", { class: "gun", "aria-label": `Practise ${w.name}`, onclick: () => start([w.id]) },
      h("b", null, w.name), h("span", { class: "price" }, w.cost ? charts.number(w.cost, 0) : "Free"), AT.guns.icon(w.id), h("span", { class: "record" }, best(w)));
    b.addEventListener("pointerenter", () => renderDetail(w));
    b.addEventListener("focus", () => renderDetail(w));
    return b;
  }

  function renderDetail(w) {
    const [near] = w.damage;
    const pull = drills.isSpray(w) ? pullText(w) : null;
    document.getElementById("gun-detail").replaceChildren(
      AT.guns.icon(w.id), h("h2", null, w.name), h("p", null, HOW[drills.isSpray(w) ? "spray" : w.category] || HOW.tap),
      h("dl", null, ...[["Head damage", near[2] * w.pellets], ["Body damage", near[3] * w.pellets], ["Magazine", w.mag], ["Per second", one(w.rate)], ["Reload", `${one(w.reload)} s`]]
        .flatMap(([k, v]) => [h("dt", null, k), h("dd", null, String(v))])),
      pull ? h("p", { class: "muted" }, `To hold the full recoil, ${pull}.`) : null);
  }

  function open() {
    AT.lobby.open("guns");
    app.goHome();
  }

  function start(ids) {
    const done = [];
    stage.run(ids.map((id) => gunSet(id, (r) => done.push(r))), () => showResult(ids, done));
  }

  function gunSet(id, onResult) {
    const w = recoil.find(id);
    const spray = drills.isSpray(w);
    return {
      title: w.name, gun: id, sens: store.data.sens,
      text: HOW[spray ? "spray" : w.category] || HOW.tap,
      create: (range) => drills.create(w)(range, Math.random),
      onDone: (drill) => {
        const s = drill.summary();
        const before = (store.data.history[`gun-${id}`] || []).map((r) => r.value);
        store.addResult(`gun-${id}`, drills.value(s));
        onResult({ kind: "gun", id: `gun-${id}`, name: `Recoil ${w.name}`, summary: s, value: drills.value(s), before, better: 1, format: (v) => drills.format(w, v) });
      },
    };
  }

  // Spray transfer with the main gun, or the Vandal if that gun is not automatic.
  function startTransfer() {
    const main = recoil.find(store.data.mainGun);
    const w = drills.isSpray(main) ? main : recoil.find("vandal");
    let s;
    stage.run([{
      title: `Spray transfer, ${w.name}`, gun: w.id, sens: store.data.sens,
      text: "Three bots, one magazine. Hold the trigger, drop one, then move the spray to the next bot.",
      create: (range) => new AT.transfer.TransferDrill(range, Math.random, w),
      onDone: (drill) => {
        s = drill.summary();
        store.addResult("transfer", s.kills);
      },
    }], () => page(h("section", null, h("h2", null, `Spray transfer, ${w.name}`),
      h("div", { class: "big" }, `${s.kills} / ${s.total}`), h("p", null, AT.transfer.advice(s)),
      h("div", { class: "stats" }, fact("Clean rounds", `${s.cleared} of ${AT.transfer.ROUNDS}`), fact("Bullets on target", `${Math.round(s.onTarget * 100)}%`))),
    h("div", { class: "actions" }, h("button", { class: "primary", onclick: startTransfer }, "Again"),
      h("button", { class: "quiet", onclick: () => app.goHome() }, "Back"))));
  }

  function sprayChart(s) {
    const P = 26; // units per degree
    const free = recoil.freePath(s.weapon);
    const top = Math.max(s.weapon.kick.climb + 1.5, 6);
    const bottom = 5;
    const limitX = Math.max(5, (top + bottom) / 3);
    const X = (d) => (limitX + Math.max(-limitX, Math.min(limitX, d))) * P;
    const Y = (d) => (top - Math.max(-bottom, Math.min(top, d))) * P;
    const deg = (m) => Math.atan2(m, s.distance) / RAD;
    const path = (points) => points.map((p, i) => `${i ? "L" : "M"}${X(p.x).toFixed(1)} ${Y(p.y).toFixed(1)}`).join("");
    const mine = [];
    const group = s.weapon.mag > 40 ? 6 : s.weapon.mag > 10 ? 3 : 1; // spread hides the path bullet by bullet
    for (let n = 1; n <= s.weapon.mag; n += group) {
      const shots = s.log.filter((l) => l.bullet >= n && l.bullet < n + group);
      if (shots.length) mine.push({ x: mean(shots.map((l) => l.x)), y: mean(shots.map((l) => l.y)) });
    }
    const w = deg(0.22);
    const box = svg("svg", { viewBox: `0 0 ${2 * limitX * P} ${(top + bottom) * P}`, class: "spray", role: "img",
      "aria-label": "Where the bullets went against the target's chest. The percentages are in the table." });
    box.append(
      svg("rect", { x: X(-w), y: Y(deg(0.1)), width: X(w) - X(-w), height: Y(deg(-1.35)) - Y(deg(0.1)), rx: 4, class: "target" }),
      svg("circle", { cx: X(0), cy: Y(deg(0.25)), r: deg(0.13) * P, class: "target" }),
      svg("path", { d: path(free), class: "free" }),
      ...s.log.map((l) => {
        const dot = svg("circle", { cx: X(l.x), cy: Y(l.y), r: 3, class: "bullet" });
        const title = svg("title");
        title.textContent = `Bullet ${l.bullet}, ${l.hit ? "hit" : "miss"}`;
        dot.append(title);
        return dot;
      }),
      svg("path", { d: path(mine), class: "mine" }));
    return h("div", null, box, h("div", { class: "legend" },
      h("span", { class: "mine" }, h("i"), "Your average spray"), h("span", null, h("i"), "Without any control")));
  }

  function sprayTable(s) {
    const mag = s.weapon.mag;
    const edges = [[1, 3], [4, 8], [9, 15], [16, mag]].filter(([a]) => a <= mag);
    return h("table", null, h("tr", null, h("th", null, "Bullets"), h("th", null, "On target")),
      ...edges.map(([a, b]) => {
        const shots = s.log.filter((l) => l.bullet >= a && l.bullet <= b);
        const share = shots.length ? shots.filter((l) => l.hit).length / shots.length : 0;
        return h("tr", null, h("td", null, `${a} to ${Math.min(b, mag)}`), h("td", null, `${Math.round(share * 100)}%`));
      }));
  }

  function resultBlock({ summary: s, value, before }) {
    const record = before.length > 0 && value > Math.max(...before);
    const w = s.weapon;
    const pct = (x) => `${Math.round(x * 100)}%`;
    const head = [h("h2", null, w.name + (record ? ", new best" : "")),
      h("div", { class: "big" }, drills.format(w, drills.value(s))), h("p", null, drills.advice(s))];
    if (s.kind === "tap") {
      const facts = [fact("Shots landed", pct(s.landed)), fact("Headshots", pct(s.headshots)), fact("Fired before the recoil settled", pct(s.rushed))];
      return h("section", null, ...head, h("div", { class: "stats" }, ...facts));
    }
    return h("section", null, ...head, h("div", { class: "spray-row" }, sprayChart(s),
      h("div", null, sprayTable(s), h("p", { class: "muted" }, w.kick.guess
        ? "Recoil height and spread come from game files. When the sway switches sides is an estimate."
        : "Recoil height and spread come from game files, the side switches from Riot's patch notes."))));
  }

  function showResult(ids, done) {
    page(...done.map(resultBlock), h("div", { class: "actions" },
      h("button", { class: "primary", onclick: () => start(ids) }, "Again"),
      h("button", { class: "quiet", onclick: open }, "Pick another gun"),
      h("button", { class: "quiet", onclick: () => app.goHome() }, "Back")));
  }

  AT.recoilPage = { open, renderShop, start, startTransfer, gunSet, resultBlock, connect: (handlers) => (app = handlers) };
})(globalThis);

// Click-where-you-would-stand trainer.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const { h, svg, page } = AT.dom;
  const P = AT.positioning;
  const ROUNDS = 5;

  // Mirrored copies keep the layouts fresh; direction words flip with them.
  function mirror(map, flipX, flipY) {
    const pt = (p) => Object.assign({}, p, { x: flipX ? map.width - p.x : p.x, y: flipY ? map.height - p.y : p.y });
    const swap = (s, a, b) => s.replace(new RegExp(`${a}|${b}`, "g"), (w) => (w === a ? b : a));
    const rename = (s) => {
      let out = s;
      if (flipX) out = swap(out, "kiri", "kanan");
      if (flipY) out = swap(out, "atas", "bawah");
      return out;
    };
    return Object.assign({}, map, {
      solution: null,
      walls: map.walls.map(([x, y, w, d]) => [flipX ? map.width - x - w : x, flipY ? map.height - y - d : y, w, d]),
      enemies: map.enemies.map((e) => Object.assign(pt(e), { name: rename(e.name) })),
      spike: pt(map.spike),
    });
  }

  function drawMap(map, onPick) {
    const S = 10; // drawing units per metre
    const box = svg("svg", { viewBox: `0 0 ${map.width * S} ${map.height * S}`, class: "floorplan", role: "img",
      "aria-label": `Denah: ${map.title}. Klik tempat kamu berdiri.` });
    const under = svg("g");
    const over = svg("g");
    box.append(svg("rect", { width: map.width * S, height: map.height * S, class: "floor" }), under);
    map.walls.forEach(([x, y, w, d]) =>
      box.append(svg("rect", { x: x * S, y: y * S, width: w * S, height: d * S, class: "wall" })));
    const label = (p, text) => {
      const end = p.x > map.width - 5;
      const e = svg("text", { x: p.x * S + (end ? -9 : 9), y: p.y * S + 3.5, class: "map-label", "text-anchor": end ? "end" : "start" });
      e.textContent = text;
      return e;
    };
    box.append(svg("rect", { x: map.spike.x * S - 5, y: map.spike.y * S - 5, width: 10, height: 10, class: "spike",
      transform: `rotate(45 ${map.spike.x * S} ${map.spike.y * S})` }), label(map.spike, map.planted ? "spike" : "tempat plant"));
    map.enemies.forEach((e) => box.append(svg("circle", { cx: e.x * S, cy: e.y * S, r: 6, class: "enemy" }), label(e, e.name)));
    box.append(over);
    box.addEventListener("click", (event) => {
      const r = box.getBoundingClientRect();
      onPick({ x: ((event.clientX - r.left) / r.width) * map.width, y: ((event.clientY - r.top) / r.height) * map.height });
    });

    function reveal(result, best) {
      const points = P.viewArea(map, result.point).map((p) => `${(p.x * S).toFixed(1)},${(p.y * S).toFixed(1)}`).join(" ");
      under.replaceChildren(svg("polygon", { points, class: "view-area" }),
        ...result.seen.map((e) => svg("line", { x1: result.point.x * S, y1: result.point.y * S, x2: e.x * S, y2: e.y * S, class: "danger-line" })));
      over.replaceChildren(
        svg("circle", { cx: best.point.x * S, cy: best.point.y * S, r: 7, class: "best-spot" }),
        svg("circle", { cx: result.point.x * S, cy: result.point.y * S, r: 5, class: "you" }));
    }
    return { box, reveal };
  }

  function start(onFinish) {
    const rand = Math.random;
    const maps = AT.math.shuffle(AT.positioningMaps, rand).slice(0, ROUNDS)
      .map((m) => mirror(m, rand() < 0.5, rand() < 0.5));
    const scores = [];

    function round(i) {
      const map = maps[i];
      const feedback = h("div", { class: "feedback", "aria-live": "polite" },
        h("p", null, "Garis pandang dan jarak cover baru dihitung setelah kamu klik."));
      const plan = drawMap(map, (p) => {
        if (P.blocked(map, p)) {
          feedback.replaceChildren(h("p", null, "Itu di dalam atau terlalu mepet tembok. Klik di lantai yang kosong."));
          return;
        }
        const result = P.grade(map, p);
        if (scores[i] === undefined) scores[i] = result.score; // only the first pick counts
        plan.reveal(result, P.best(map));
        const last = i === maps.length - 1;
        feedback.replaceChildren(
          h("div", { class: "score-line" }, h("b", null, `${result.score}`), h("span", null, "dari 100")),
          h("ul", { class: "notes" }, ...P.explain(map, result).map(([good, text]) =>
            h("li", { class: good ? "good" : "bad" }, h("b", null, good ? "Bagus" : "Hati-hati"), text))),
          h("p", { class: "muted" }, "Lingkaran putus-putus itu posisi terbaik. Klik tempat lain buat bandingin, nilai yang dicatat cuma klik pertama."),
          h("button", { class: "primary", onclick: () => (last ? finish() : round(i + 1)) }, last ? "Lihat hasil" : "Denah berikutnya"));
      });
      page(
        h("div", { class: "row-head" }, h("h2", null, map.title), h("span", { class: "muted" }, `Denah ${i + 1} dari ${maps.length}`)),
        h("p", null, map.planted
          ? "Timmu sudah pasang spike. Klik tempat kamu nunggu musuh yang mau defuse."
          : "Musuh bisa datang dari titik merah. Klik tempat kamu berdiri buat jaga."),
        h("div", { class: "plan-row" }, plan.box, feedback));
    }

    function finish() {
      onFinish(Math.round(AT.math.mean(scores)));
    }
    round(0);
  }

  AT.positioningView = { start, mirror };
})(globalThis);

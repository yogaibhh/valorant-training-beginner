// The map from above: one drawing for the menu, the results and the minimap.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const { svg } = AT.dom;

  function createPlan(level, { labels = false, title = "" } = {}) {
    const { data, width, depth } = level;
    const X = (x) => x + width / 2, Y = (z) => depth - z;
    const rect = (x0, z0, x1, z1, name) => svg("rect", { x: X(x0), y: Y(z1), width: x1 - x0, height: z1 - z0, class: name });

    // The floor, one strip per run of open cells.
    let floor = "";
    data.grid.forEach((row, r) => {
      for (const run of row.matchAll(/\.+/g)) floor += `M${run.index * data.cell} ${r * data.cell}h${run[0].length * data.cell}v${data.cell}h-${run[0].length * data.cell}z`;
    });
    const solid = level.fixed.filter((b) => !["building", "step", "roof"].includes(b.kind) && b.y0 < 1);
    const middle = (p) => [X((p.x0 + p.x1) / 2), Y((p.z0 + p.z1) / 2)];
    const e = svg("svg", { viewBox: `0 0 ${width} ${depth}`, preserveAspectRatio: "xMinYMin", class: `map-plan${labels ? " labelled" : ""}`, role: "img", "aria-label": title || `${data.name} from above` },
      svg("path", { d: floor, class: "map-edge" }), svg("path", { d: floor, class: "map-floor" }),
      ...Object.values(data.sites).map((s) => rect(s.plant.x0, s.plant.z0, s.plant.x1, s.plant.z1, "map-site")),
      ...data.stairs.flatMap((s) => Array.from({ length: s.steps }, (_, i) => {
        const y = Y(s.z0 + ((s.z1 - s.z0) * (i + 0.5)) / s.steps);
        return svg("path", { d: `M${X(s.x0)} ${y}H${X(s.x1)}`, class: "map-stair" });
      })),
      ...solid.map((b) => rect(b.x0, b.z0, b.x1, b.z1, b.kind === "deck" ? "map-deck" : b.y1 < 1.6 ? "map-low" : "map-tall")),
      ...Object.entries(data.sites).map(([name, s]) => {
        const [x, y] = middle(s.plant);
        return svg("text", { x, y: y + 1.7, class: "map-letter" }, name);
      }),
      ...(labels ? data.labels.map(([text, x, z]) => svg("text", { x: X(x), y: Y(z) + 0.5, class: "map-name" }, text)) : []));
    return { svg: e, X, Y };
  }

  // Follows the player on the HUD.
  function createMinimap(level) {
    const plan = createPlan(level);
    const you = svg("path", { d: "M0-2 1.35 1.5 0 .7-1.35 1.5Z", class: "map-you" });
    const view = svg("path", { d: "M0 0-6.3-5A8 8 0 0 1 6.3-5Z", class: "map-view" });
    const dots = svg("g", null);
    const spikeDot = svg("path", { d: "M0-1.7 1.5 0 0 1.7-1.5 0Z", class: "map-spike" });
    const ring = svg("circle", { r: 0, class: "map-ring" });
    plan.svg.append(ring, spikeDot, dots, view, you);
    let radius = 0;

    // How far away you can be heard right now. Grows at once, shrinks softly.
    function showRing(range, now) {
      const { loud } = range, reach = loud && now < loud.until ? loud.reach : 0;
      radius = reach > radius ? radius + (reach - radius) * 0.45 : reach ? reach + (radius - reach) * 0.8 : radius * 0.8;
      if (radius < 0.5) radius = 0;
      ring.style.display = radius ? "" : "none";
      ring.setAttribute("r", radius.toFixed(2));
      ring.setAttribute("cx", plan.X(range.eyeX).toFixed(2));
      ring.setAttribute("cy", plan.Y(range.eyeZ).toFixed(2));
    }

    function update(range, spotted, spike, now = 0) {
      showRing(range, now);
      spikeDot.style.display = spike ? "" : "none";
      if (spike) spikeDot.setAttribute("transform", `translate(${plan.X(spike.x)} ${plan.Y(spike.z)})`);
      const turn = `translate(${plan.X(range.eyeX).toFixed(2)} ${plan.Y(range.eyeZ).toFixed(2)}) rotate(${range.viewYaw.toFixed(1)})`;
      you.setAttribute("transform", turn);
      view.setAttribute("transform", turn);
      while (dots.childNodes.length < spotted.length) dots.append(svg("circle", { r: 1.2, class: "map-enemy" }));
      [...dots.childNodes].forEach((dot, i) => {
        dot.style.display = i < spotted.length ? "" : "none";
        if (i >= spotted.length) return;
        dot.setAttribute("cx", plan.X(spotted[i].x));
        dot.setAttribute("cy", plan.Y(spotted[i].z));
      });
    }
    return { svg: plan.svg, update };
  }

  // Where you went down, and the line the shot came along.
  function deathPlan(level, deaths, title = "Where you were shot") {
    const plan = createPlan(level, { labels: true, title });
    for (const d of deaths.filter((o) => o.from)) {
      const [x, y, fx, fy] = [plan.X(d.x), plan.Y(d.z), plan.X(d.from.x), plan.Y(d.from.z)];
      plan.svg.append(svg("path", { d: `M${fx} ${fy}L${x} ${y}`, class: "map-shot" }), svg("circle", { cx: fx, cy: fy, r: 0.9, class: "map-enemy" }),
        svg("path", { d: `M${x - 0.8} ${y - 0.8}l1.6 1.6m0-1.6-1.6 1.6`, class: "map-death" }));
    }
    return plan.svg;
  }

  AT.mapPlan = { createPlan, createMinimap, deathPlan };
})(globalThis);

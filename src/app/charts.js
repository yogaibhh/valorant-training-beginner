// SVG charts: score per sensitivity, a number per day, and small sparklines.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const NS = "http://www.w3.org/2000/svg";

  function el(name, attributes, text) {
    const e = document.createElementNS(NS, name);
    for (const k in attributes) e.setAttribute(k, attributes[k]);
    if (text !== undefined) e.textContent = text;
    return e;
  }

  const number = (v, digits) => v.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });

  function niceStep(rough) {
    const base = 10 ** Math.floor(Math.log10(Math.max(rough, 0.01)));
    return base * [1, 2, 5, 10].find((m) => m * base >= rough * 0.999);
  }

  // Dots you can hover or tab to, each with its own tooltip. marks: { x, y, strong, text }
  function addMarks(svg, host, W, H, marks) {
    const tip = document.createElement("div");
    tip.className = "tip";
    tip.hidden = true;
    const hide = () => (tip.hidden = true);
    for (const m of marks) {
      const mark = el("g", { tabindex: 0, class: "mark", role: "img", "aria-label": `${m.strong}${m.text}` });
      mark.append(el("circle", { cx: m.x, cy: m.y, r: m.reach || 20, fill: "transparent" }));
      mark.append(el("circle", { cx: m.x, cy: m.y, r: 5.5, class: "dot" }));
      const show = () => {
        const strong = document.createElement("strong");
        strong.textContent = m.strong;
        tip.replaceChildren(strong, document.createTextNode(m.text));
        tip.hidden = false;
        tip.style.left = `${(m.x / W) * 100}%`;
        tip.style.top = `${(m.y / H) * 100}%`;
      };
      mark.addEventListener("pointerenter", show);
      mark.addEventListener("focus", show);
      mark.addEventListener("pointerleave", hide);
      mark.addEventListener("blur", hide);
      svg.append(mark);
    }
    host.replaceChildren(svg, tip);
  }

  // One value per day you played. points: [{ at, value }], oldest first.
  function trendChart(host, { name, points, format, days, now, date }) {
    const W = 560, H = 190, L = 58, R = 16, T = 14, B = 30, DAY = 864e5;
    const values = points.map((p) => p.value), low = Math.min(...values), high = Math.max(...values);
    const step = niceStep(Math.max(high - low, Math.abs(high) * 0.1, 0.02) / 2);
    const lo = Math.max(0, Math.floor(low / step) * step), hi = Math.max(lo + step, Math.ceil(high / step - 1e-9) * step);
    const end = new Date(now).setHours(0, 0, 0, 0), from = end - (days - 1) * DAY;
    const x = (at) => L + (Math.max(0, at - from) / (end - from)) * (W - L - R);
    const y = (v) => T + ((hi - v) / (hi - lo)) * (H - T - B);
    const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, class: "chart", role: "group", "aria-label": `${name} per day, last ${days} days` });
    for (let v = lo; v <= hi + step / 2; v += step) {
      svg.append(el("line", { x1: L, x2: W - R, y1: y(v), y2: y(v), class: "grid" }));
      svg.append(el("text", { x: L - 10, y: y(v) + 4, class: "tick", "text-anchor": "end" }, format(v)));
    }
    svg.append(el("text", { x: L, y: H - 6, class: "tick" }, date(from)), el("text", { x: W - R, y: H - 6, class: "tick", "text-anchor": "end" }, "Today"));
    svg.append(el("path", { class: "curve", d: points.map((p, i) => `${i ? "L" : "M"}${x(p.at).toFixed(1)} ${y(p.value).toFixed(1)}`).join("") }));
    addMarks(svg, host, W, H, points.map((p) => ({ x: x(p.at), y: y(p.value), reach: 9, strong: format(p.value), text: ` on ${date(p.at)}` })));
  }

  function scoreChart(host, result) {
    const W = 640, H = 270, L = 44, R = 16, T = 26, B = 44;
    const pts = result.points;
    const lx = pts.map((p) => Math.log(p.sens));
    const pad = 0.06;
    const x = (s) => L + ((Math.log(s) - lx[0] + pad) / (lx[4] - lx[0] + 2 * pad)) * (W - L - R);
    const samples = Array.from({ length: 41 }, (_, i) => Math.exp(lx[0] + ((lx[4] - lx[0]) * i) / 40));
    const all = pts.map((p) => p.score).concat(samples.map(result.curve));
    const step = niceStep((Math.max(...all) - Math.min(...all)) / 4);
    const lo = Math.floor(Math.min(...all) / step - 0.3) * step;
    const hi = Math.ceil(Math.max(...all) / step + 0.3) * step;
    const y = (v) => T + ((hi - v) / (hi - lo)) * (H - T - B);

    const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, class: "chart", role: "img",
      "aria-label": "Average score at each sensitivity. The exact numbers are in the table." });
    for (let v = lo; v <= hi + 1e-9; v += step) {
      svg.append(el("line", { x1: L, x2: W - R, y1: y(v), y2: y(v), class: "grid" }));
      svg.append(el("text", { x: L - 8, y: y(v) + 4, class: "tick", "text-anchor": "end" }, number(v, step >= 1 ? 0 : step >= 0.1 ? 1 : 2)));
    }
    pts.forEach((p) => svg.append(el("text", { x: x(p.sens), y: H - B + 20, class: "tick", "text-anchor": "middle" }, p.sens.toFixed(3))));
    svg.append(el("text", { x: L, y: H - 6, class: "tick" }, "Valorant sensitivity"));

    const rx = x(result.recommended);
    svg.append(el("line", { x1: rx, x2: rx, y1: T, y2: H - B, class: "reference" }));
    const end = rx > W * 0.7;
    svg.append(el("text", { x: rx + (end ? -6 : 6), y: T - 10, class: "label", "text-anchor": end ? "end" : "start" },
      `Suggested ${result.recommended.toFixed(3)}`));
    svg.append(el("path", { class: "curve",
      d: samples.map((s, i) => `${i ? "L" : "M"}${x(s).toFixed(1)} ${y(result.curve(s)).toFixed(1)}`).join("") }));

    addMarks(svg, host, W, H, pts.map((p) => ({ x: x(p.sens), y: y(p.score), strong: `${number(p.score, 2)} score`, text: ` at ${p.sens.toFixed(3)}, ${p.count} targets` })));
  }

  function sparkline(values) {
    const W = 120, H = 28, P = 5;
    const v = values.slice(-12);
    const lo = Math.min(...v), hi = Math.max(...v);
    const x = (i) => P + (v.length === 1 ? W - 2 * P : (i / (v.length - 1)) * (W - 2 * P));
    const y = (n) => (hi === lo ? H / 2 : P + ((hi - n) / (hi - lo)) * (H - 2 * P));
    const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, class: "spark", "aria-hidden": "true" });
    svg.append(el("path", { d: v.map((n, i) => `${i ? "L" : "M"}${x(i)} ${y(n)}`).join("") }));
    svg.append(el("circle", { cx: x(v.length - 1), cy: y(v[v.length - 1]), r: 4 }));
    return svg;
  }

  AT.charts = { scoreChart, trendChart, sparkline, number };
})(globalThis);

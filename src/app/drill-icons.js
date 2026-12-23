// Small line drawings that show what each drill asks you to do.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const { svg } = AT.dom;
  const bot = (x, y, s = 1) => `M${x} ${y - 6 * s}a${4 * s} ${4 * s} 0 1 0 .01 0ZM${x - 6 * s} ${y + 18 * s}l${1.5 * s}-${13 * s}h${9 * s}l${1.5 * s} ${13 * s}`;
  const right = (x, y) => `M${x - 9} ${y}h9m-4-4 4 4-4 4`;
  const left = (x, y) => `M${x + 9} ${y}h-9m4-4-4 4 4 4`;
  const cross = (x, y) => `M${x - 7} ${y}h4m6 0h4M${x} ${y - 7}v4m0 6v4`;

  // [plain lines, red lines]
  const ART = {
    micro: [bot(28, 22), cross(38, 15)],
    flick: [`${bot(11, 24, 0.8)}${bot(45, 24, 0.8)}`, "M16 12q12-9 23 1m-5-1 5 1 1-5"],
    hold: [`M8 8h16v40H8ZM${bot(38, 22).slice(1)}`, left(27, 46)],
    track: [bot(28, 20), `${left(6, 26)}${right(50, 26)}`],
    counter: [bot(28, 20), `${right(16, 48)}M36 43v10M41 43v10`],
    strafe: [bot(28, 18, 0.9), `${left(8, 46)}${right(48, 46)}M28 42v8`],
    peek: [`M6 8h18v40H6Z${bot(42, 18, 0.8)}`, right(40, 48)],
    info: ["M6 26q22-22 44 0-22 22-44 0Z", "M28 19a7 7 0 1 0 .01 0Z"],
    cover: ["M6 14h14v24H6ZM36 26h14v12H36Z", "M13 46q8 6 26 0m-5-3 5 3-3 5"],
    jump: [`M4 30h48v18H4Z${bot(28, 14, 0.7)}`, "M12 26V10m-4 4 4-4 4 4"],
    preaim: ["M6 8h18v40H6ZM44 8h6v40h-6Z", `${cross(33, 18)}M24 18h2`],
    listen: ["M20 34v6a5 5 0 0 1-10 0v-6a5 5 0 0 1 10 0ZM46 34v6a5 5 0 0 1-10 0v-6a5 5 0 0 1 10 0ZM10 35v-8a18 18 0 0 1 36 0v8", "M28 24v14M23 28v6M33 28v6"],
    flash: ["M28 8v9M28 35v9M10 26h9M37 26h9M15 13l6 6M35 33l6 6M41 13l-6 6M21 33l-6 6", "M28 21a5 5 0 1 0 .01 0Z"],
    position: ["M7 8h42v40H7ZM7 24h16M34 8v14M34 48V36", "M42 26a4 4 0 1 0 .01 0Z"],
    skill: ["M28 7 46 17v20L28 47 10 37V17Z", "M30 15 20 30h7l-2 10 11-15h-7Z"],
    buy: ["M28 8a20 20 0 1 0 .01 0Z", "M35 21q-7-5-12 0t5 7 5 7-12 0M28 15v26"],
    ronde: ["M28 8a20 20 0 1 0 .01 0Z", "M28 16v12l8 5"],
  };

  AT.drillIcon = (id) => svg("svg", { viewBox: "0 0 56 56", class: "drill-icon", "aria-hidden": "true" },
    svg("path", { d: ART[id][0] }), svg("path", { d: ART[id][1], class: "hot" }));
})(globalThis);

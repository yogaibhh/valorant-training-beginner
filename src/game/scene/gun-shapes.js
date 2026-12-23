// Side profiles of all 20 guns, drawn for this trainer. The same shapes become
// the 3D gun in your hands and the flat icon in menus. Units are centimetres,
// muzzle to the right, trigger hand near 0. Part: [tone, width, x,y, x,y, ...].
(function (root) {
  const AT = (root.AT = root.AT || {});
  const DARK = 0, MID = 1, LIGHT = 2, RED = 3, GLASS = 4;
  const r = (tone, width, x0, y0, x1, y1) => [tone, width, x0, y0, x1, y0, x1, y1, x0, y1];
  const grip = (tone = DARK) => [tone, 3.4, -5, 2.5, 1, 2.5, -2, -9, -8, -8.4];
  const guard = [r(MID, 1, 0, -1.4, 7, -0.6), r(MID, 1, 6.2, -1.4, 7, 2.5)];
  const scope = (x0, x1, y) => [
    [DARK, 4.2, x0, y + 0.4, x0 + 5, y + 1, x0 + 5, y + 4, x0, y + 4.6],
    r(MID, 3.4, x0 + 5, y + 1, x1 - 6, y + 4),
    [DARK, 5, x1 - 6, y + 0.8, x1, y - 0.2, x1, y + 5.2, x1 - 6, y + 4.2],
    r(GLASS, 4.2, x1, y + 0.4, x1 + 0.4, y + 4.6), r(DARK, 2, x0 + 8, y - 2, x0 + 10, y + 1), r(DARK, 2, x1 - 11, y - 2, x1 - 9, y + 1),
  ];

  const SHAPES = {
    classic: { hold: 1, parts: [r(LIGHT, 3, -6, 4.5, 14, 8.5), r(DARK, 2.8, -5, 2, 11, 4.5), [DARK, 3, -5, 2, 1, 2, -2, -8, -8, -7.5], r(MID, 1.4, 14, 5.6, 15.5, 7.4), r(RED, 3.1, -4, 5.6, -1, 6.4), ...guard] },
    shorty: { hold: 14, parts: [r(MID, 4.6, -4, 3, 8, 8), r(DARK, 5, 8, 5.4, 34, 8.4), r(MID, 4, 8, 2.4, 30, 5.2), [LIGHT, 4.6, 14, 1.8, 24, 1.8, 24, 5.4, 14, 5.4], [LIGHT, 3.4, -4, 7, -4, 2.6, -16, -5, -18, -1], ...guard] },
    frenzy: { hold: 9, parts: [r(DARK, 3.4, -7, 3, 14, 9), r(LIGHT, 3.6, -4, 9, 10, 10), r(MID, 1.8, 14, 5, 19, 7.4), [DARK, 3, -5, 3, 1, 3, -1, -8, -7, -7.6], [MID, 2.4, -6.2, -7.6, -1, -8, -2.6, -17, -7.8, -16.4], r(RED, 3.5, 6, 4.4, 10, 5.4), ...guard] },
    ghost: { hold: 1, parts: [r(MID, 3, -6, 4.4, 14, 8.6), r(DARK, 2.8, -5, 2, 12, 4.4), [DARK, 3, -5, 2, 1, 2, -2, -8.6, -8, -8], r(DARK, 3.6, 14, 4.6, 32, 8.4), r(LIGHT, 3.7, 15.5, 4.8, 16.5, 8.2), ...guard] },
    bandit: { hold: 1, parts: [r(DARK, 3.4, -6, 4, 17, 9.2), r(LIGHT, 3.5, 2, 6.4, 15, 9.3), r(MID, 3, -5, 1.6, 13, 4), [DARK, 3.2, -5, 2, 1.4, 2, -2, -9, -8.6, -8.4], r(MID, 2, 17, 5.4, 19, 8), r(RED, 3.6, -3, 7, 0, 8), ...guard] },
    sheriff: { hold: 1, parts: [r(LIGHT, 2.8, 6, 5, 27, 9), r(MID, 2, 8, 3, 24, 5), [MID, 4.8, -1, 3, 0, 2, 5, 2, 6, 3, 6, 8, 5, 9, 0, 9, -1, 8], r(LIGHT, 2.6, -5, 3, -1, 9), [LIGHT, 1.4, -5, 8, -2, 9, -5, 11.4, -7, 11], [DARK, 3.2, -5, 3.4, 0, 2, -3, -8.6, -10, -8], r(DARK, 1, 24, 9, 26, 10.4), ...guard] },
    stinger: { hold: 14, parts: [r(DARK, 4, -8, 3, 16, 9.4), r(MID, 4.2, -4, 9.4, 12, 10.6), r(MID, 2.2, 16, 5, 26, 7.6), [DARK, 3, 14, 3, 18, 3, 17, -4, 14, -4], grip(), [MID, 2.6, -4.4, -8.4, 0, -8.8, -1.6, -20, -6, -19.4], r(LIGHT, 1.6, -20, 7, -8, 8.4), r(DARK, 2.6, -22, 1, -20, 9), ...guard] },
    spectre: { hold: 24, parts: [r(DARK, 4, -9, 3, 17, 9.4), r(MID, 2, -4, 9.4, 14, 10.6), r(LIGHT, 4.4, 17, 3.4, 43, 9), r(DARK, 4.5, 21, 3.3, 22, 9.1), r(DARK, 4.5, 38, 3.3, 39, 9.1), [MID, 2.6, 8, 3, 13.4, 3, 16, -12, 10.6, -13], grip(), r(MID, 1.6, -25, 6.6, -9, 8.2), r(DARK, 3, -28, -1, -25, 9), ...guard] },
    bucky: { hold: 27, parts: [r(MID, 4.2, -8, 3, 14, 9.4), r(DARK, 3, 14, 6.6, 58, 9), r(DARK, 2.6, 14, 3.4, 48, 6), [LIGHT, 4.4, 20, 2.4, 35, 2.4, 35, 6.4, 20, 6.4], [LIGHT, 3.8, -8, 8.6, -8, 3, -32, -4, -32, 4], r(LIGHT, 1, 55, 9, 57, 10.4), ...guard] },
    judge: { hold: 26, parts: [r(DARK, 5, -8, 2.6, 20, 10), r(MID, 3, 20, 5, 52, 9), [DARK, 4.8, 21, 2.4, 38, 3, 38, 8, 21, 9], [MID, 6, 6, 1, 8, 2.6, 15, 2.6, 17, 1, 17, -7, 14, -10, 9, -10, 6, -7], grip(), [DARK, 3.6, -8, 8.6, -8, 3.6, -28, -2, -28, 7], r(RED, 5.1, -2, 7.6, 5, 8.6), ...guard] },
    bulldog: { hold: 16, parts: [[MID, 4.4, -28, 0, 20, 2.6, 20, 9.6, -28, 10], r(DARK, 4.6, -20, 3, -4, 5), r(DARK, 2, 20, 5, 44, 7.4), r(DARK, 3, 44, 4.6, 49, 7.8), [DARK, 2.8, -16, 0.6, -9.6, 1, -8, -11, -14.4, -11.6], [DARK, 3.2, 1, 2, 7, 2.2, 4, -9, -2, -8.4], [DARK, 3, 14, 2.4, 19, 2.6, 18, -4, 15, -4], r(MID, 2, -8, 9.8, 12, 11), r(DARK, 3.8, -6, 11, 11, 15.4), r(GLASS, 3.2, 11, 11.6, 11.4, 14.8)] },
    guardian: { hold: 28, parts: [r(LIGHT, 4, -9, 2.6, 21, 9.4), r(MID, 4, 21, 3, 48, 8.6), r(DARK, 2, 48, 5.2, 70, 7.2), r(DARK, 3.2, 66, 4.6, 73, 7.8), [DARK, 2.8, 10, 2.6, 17, 2.6, 17.6, -7, 11, -7.4], grip(), [LIGHT, 3.6, -9, 8.6, -9, 3.4, -32, -3, -32, 8], r(DARK, 2, -2, 9.4, 16, 10.6), r(DARK, 3, 0, 10.6, 9, 14), r(GLASS, 2.6, 9, 11, 9.4, 13.6), ...guard] },
    phantom: { hold: 28, parts: [r(MID, 4, -9, 2.6, 21, 9.6), r(DARK, 4.2, 0, 4.2, 14, 6), r(LIGHT, 4.4, 21, 3, 43, 9), r(DARK, 3.8, 43, 4.2, 67, 8.4), r(MID, 2, -4, 9.6, 36, 10.8), [DARK, 2.8, 10, 2.6, 16.6, 2.6, 18.6, -12, 12, -12.6], grip(), r(DARK, 2, -16, 5, -9, 7.6), [MID, 3.4, -30, -3, -16, 1.4, -16, 9, -30, 9], r(DARK, 2.6, 0, 10.8, 8, 14), r(GLASS, 2, 8, 11.2, 8.4, 13.6), ...guard] },
    vandal: { hold: 30, parts: [r(MID, 4, -9, 2.6, 22, 8.6), [DARK, 3.8, -8, 8.6, 21, 8.6, 19, 10.8, -6, 10.8], [LIGHT, 4.4, 22, 3, 43, 4, 43, 8.4, 22, 8.8], r(DARK, 2.2, 23, 8.8, 47, 10.6), r(DARK, 2, 43, 5.4, 62, 7.4), r(MID, 3, 60, 4.8, 68, 8), [DARK, 1.4, 52, 7.4, 57, 7.4, 55.6, 12.6, 53.6, 12.6], [DARK, 2.8, 9, 2.6, 17, 2.6, 19.6, -8, 11.8, -7], [DARK, 2.8, 11.8, -7, 19.6, -8, 24, -16, 16.6, -18], grip(LIGHT), [LIGHT, 3.6, -9, 8, -9, 3, -32, -3.6, -32, 6.6], r(DARK, 2, 2, 10.8, 6, 12.4), r(RED, 4.1, 12, 6, 18, 7), ...guard] },
    warden: { hold: 30, parts: [r(DARK, 4.4, -9, 2.4, 22, 9.4), r(LIGHT, 4.6, -4, 5, 10, 7), r(MID, 4.4, 22, 3, 46, 9), r(DARK, 2.4, 46, 5, 68, 7.6), r(MID, 3.6, 65, 4.2, 74, 8.4), [DARK, 3, 9, 2.4, 17, 2.4, 18, -9, 10, -9.6], grip(), [MID, 3.6, -9, 9, -9, 3, -31, -2, -31, 9], r(RED, 4.5, 26, 5.4, 34, 6.4), ...scope(-2, 24, 12), ...guard] },
    marshal: { hold: 28, parts: [r(MID, 3.6, -8, 3, 16, 8.4), r(DARK, 2, 16, 6, 78, 8), [LIGHT, 3.8, 16, 2.6, 44, 3.6, 44, 6.4, 16, 6.8], [LIGHT, 3.6, -8, 8, -8, 2.8, -34, -5, -34, 4], [DARK, 1.2, -6, 2.8, -4.6, 2.8, -10, -6, -11.4, -5.4], r(DARK, 1.2, -11, -6, -1, -4.8), [DARK, 1.2, -2, -4.8, -1, -5.8, 6, 2.8, 4.6, 2.8], ...scope(-4, 20, 10.4)] },
    outlaw: { hold: 30, parts: [r(LIGHT, 4.4, -9, 2.6, 18, 9), r(DARK, 3, 18, 6.4, 74, 9), r(DARK, 3, 18, 3.4, 74, 6), r(MID, 3.8, 70, 3, 77, 9.4), [MID, 4.4, 18, 1.6, 42, 2, 42, 5, 18, 5], grip(), [MID, 3.8, -9, 8.6, -9, 3, -34, -4, -34, 7.6], r(RED, 4.5, 0, 6.8, 6, 7.8), ...scope(-4, 24, 11.6), ...guard] },
    operator: { hold: 30, parts: [r(LIGHT, 5, -10, 1.6, 26, 8.6), [LIGHT, 4.6, 26, 2, 46, 3.6, 46, 7.8, 26, 8.4], r(DARK, 2.6, 46, 5, 92, 7.6), r(MID, 4, 90, 4.2, 101, 8.4), r(DARK, 3.4, 14, -5, 23, 1.6), [LIGHT, 4, -10, 8.4, -10, 1.8, -22, -6, -24, -5, -38, -6, -38, 7.4], [DARK, 2, -4, 1.6, 0, 1.6, -5, -6, -9, -6], r(MID, 1.4, 4, 8.6, 6, 10.4), r(RED, 5.1, 28, 4.6, 36, 5.6), ...scope(-8, 28, 11.4)] },
    ares: { hold: 30, parts: [r(MID, 5, -10, 2, 24, 10), r(DARK, 4.4, 24, 3.6, 46, 9), r(DARK, 2.6, 46, 5, 74, 7.8), r(MID, 3.8, 70, 4.2, 78, 8.6), r(LIGHT, 8, 6, -10, 20, 2), r(RED, 8.1, 8, -5, 18, -4), grip(), [MID, 4, -10, 9.4, -10, 2.8, -34, -4, -34, 8], r(DARK, 1.6, 6, 13, 24, 14.4), r(DARK, 1.6, 6, 10, 7.6, 14), r(DARK, 1.6, 22.4, 10, 24, 14), ...guard] },
    odin: { hold: 32, parts: [r(DARK, 6.4, -12, 0.8, 28, 11), r(LIGHT, 6.6, -6, 5.6, 14, 8), r(MID, 5.6, 28, 2.4, 52, 9.8), r(DARK, 3.4, 52, 4.4, 80, 8), r(MID, 5, 76, 3.4, 86, 9), r(MID, 10, 4, -13, 22, 0.8), r(RED, 10.1, 6, -7, 20, -5.6), grip(), r(DARK, 4.6, -34, -2, -12, 9.6), r(DARK, 1.8, 6, 14.4, 30, 16), r(DARK, 1.8, 6, 11, 8, 16), r(DARK, 1.8, 28, 11, 30, 16), ...guard] },
  };

  // Parts that move on their own, by index. load: how it is reloaded.
  // cycle: what the hands do after every shot. grip: trigger hand further forward.
  const WORKS = {
    classic: { slide: [0, 4] }, ghost: { slide: [0] }, bandit: { slide: [0, 1, 5] }, frenzy: { slide: [1], mag: [4] },
    sheriff: { mag: [2], load: "cylinder" }, shorty: { pump: [3], load: "shells", cycle: "pump" }, bucky: { pump: [3], load: "shells", cycle: "pump" },
    judge: { mag: [3] }, stinger: { mag: [5] }, spectre: { mag: [5] }, bulldog: { mag: [4], grip: 6 }, guardian: { mag: [4] }, phantom: { mag: [5] }, vandal: { mag: [7, 8] }, warden: { mag: [5] },
    marshal: { pump: [4, 5, 6], load: "shells", cycle: "lever" }, outlaw: { load: "shells" }, operator: { mag: [4], cycle: "bolt" }, ares: { mag: [4, 5] }, odin: { mag: [5, 6] },
  };
  for (const [id, works] of Object.entries(WORKS)) Object.assign(SHAPES[id], { load: "mag" }, works);

  // Lowest point of the gun at this distance along the barrel.
  function underside(shape, x) {
    const low = shape.parts.filter(([, , ...p]) => {
      const xs = p.filter((_, i) => i % 2 === 0);
      return Math.min(...xs) <= x && Math.max(...xs) >= x;
    }).map(([, , ...p]) => Math.min(...p.filter((_, i) => i % 2)));
    return low.length ? Math.min(...low) : 0;
  }

  function bounds(shape) {
    const xs = [], ys = [];
    shape.parts.forEach(([, , ...p]) => p.forEach((v, i) => (i % 2 ? ys : xs).push(v)));
    return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  }

  // Tip of the barrel: the middle of the part that reaches furthest.
  function muzzle(shape) {
    const { x1 } = bounds(shape);
    const part = shape.parts.find(([, , ...p]) => p.some((v, i) => i % 2 === 0 && v === x1));
    const ys = part.slice(2).filter((_, i) => i % 2);
    return { x: x1, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
  }

  const FILL = ["0.78", "0.9", "1", null, "0.45"];
  function icon(id, className) {
    const { svg } = AT.dom;
    const b = bounds(SHAPES[id]);
    return svg("svg", { viewBox: `${b.x0 - 1} ${-b.y1 - 1} ${b.x1 - b.x0 + 2} ${b.y1 - b.y0 + 2}`, class: className || "gun-icon", preserveAspectRatio: "xMinYMid meet", "aria-hidden": "true" },
      ...SHAPES[id].parts.map(([tone, , ...p]) => svg("polygon", {
        points: p.map((v, i) => (i % 2 ? -v : v)).join(" "),
        fill: tone === RED ? "var(--red)" : "currentColor", "fill-opacity": FILL[tone] || "1",
      })));
  }

  AT.guns = { SHAPES, bounds, muzzle, underside, icon };
})(globalThis);

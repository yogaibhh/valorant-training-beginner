// The look of a mountain village at sunset: red brick and dark stone, black
// thatched roofs in tiers, lit windows, lanterns and rice terraces.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const { rng, between } = AT.math;
  const { chance, pipe, vines, mural } = AT.town;
  const G = AT.world.FLOOR;
  const STONE = "#6f7170", DARK = "#4c4f50", PALE = "#b3aa9a", GOLD = "#d2a24c", LAMP = "#ffca72", THATCH = "#3b322d", MOSS = "#6d7f4b";
  const TONES = { ochre: "#c4552f", blue: "#2f7a78" };
  // Each part of the village has its own walls, so you know where you are at a glance.
  const VILLAGE = {
    A: { walls: ["#a9705a", "#9c644f"], band: "#7f4c3b", floor: "#a89882", door: "#7b3b2a" },
    B: { walls: ["#7f8a84", "#747f7a"], band: "#5f6965", floor: "#8d9389", door: "#2f7a78" },
    mid: { walls: ["#d6bd8f", "#cbb082"], band: "#a98a5a", floor: "#a3937c", door: "#6a4a2f" },
  };
  const zoneAt = (x, z) => (z > 43.9 || (x > -6 && x < 6) || z < 10 ? "mid" : x > 0 ? "A" : "B");

  // A four-sided roof. top is how much of its width is left at the upper edge.
  function hip(b, cx, cz, y0, y1, hw, hd, top) {
    const low = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([x, z]) => [cx + x, y0, cz + z]);
    const high = low.map(([x, , z]) => [cx + (x - cx) * top, y1, cz + (z - cz) * top]);
    const c = [cx, (y0 + y1) / 2, cz], rise = y1 - y0;
    [[0, -1, hd], [1, 0, hw], [0, 1, hd], [-1, 0, hw]].forEach(([nx, nz, half], i) => {
      const run = half * (1 - top), l = Math.hypot(rise, run), k = (i + 1) % 4;
      b.face([low[i], low[k], high[k], high[i]], [(nx * rise) / l, run / l, (nz * rise) / l], c);
    });
    if (top > 0) b.face(high, [0, 1, 0], c);
    b.face(low, [0, -1, 0], c);
  }

  // Thatched roofs stacked up, each smaller than the one below.
  function tiers(b, cx, cz, y, hw, hd, n) {
    for (let i = 0; i < n; i++) {
      const k = 0.68 ** i, h = 0.62 * Math.min(hw, hd) * k + 0.25, last = i === n - 1;
      b.paint(THATCH, "wood");
      hip(b, cx, cz, y, y + h, hw * k, hd * k, last ? 0 : 0.5);
      if (last) b.paint(GOLD, "metal").box(cx - 0.07, y + h - 0.1, cz - 0.07, cx + 0.07, y + h + 0.45, cz + 0.07);
      else b.paint("#8a4a30").box(cx - hw * k * 0.46, y + h - 0.02, cz - hd * k * 0.46, cx + hw * k * 0.46, y + h + 0.36, cz + hd * k * 0.46);
      y += h + 0.3;
    }
  }

  // One wall two metres wide, seen from the street at local -z.
  function facade(b, look, { x, z, plain }, top) {
    b.paint(look.walls[chance(x, z, 2) ? 0 : 1], "plaster").box(-1, G, -0.02, 1, top, 0.05);
    b.paint(STONE, "panel").box(-1, G, -0.07, 1, G + 0.5, 0);
    b.paint(look.band).box(-1, G + 0.5, -0.045, 1, G + 0.58, 0).box(-1, 1.02, -0.035, 1, 1.12, 0);
    b.paint("#33383b").box(-1, -0.025, -0.035, 1, 0.025, 0); // head height, a guide for the crosshair
    b.paint(PALE).box(-1, top - 0.3, -0.12, 1, top - 0.12, 0.1).box(-1, top - 0.12, -0.2, 1, top, 0.1);
    b.paint(look.band).box(-1, top - 0.42, -0.07, 1, top - 0.3, 0);
    if (chance(x + 5, z + 2, 7)) pipe(b, "#5b4a3c", 0.93, top);
    if (chance(x + 2, z + 9, 6)) vines(b, top, x, z, ["#5f7a45", "#4c6a3c", "#7c8a4c"]);
    if (plain) {
      if (chance(x + 7, z + 1, 6)) mural(b, ["#d8c39a", look.door, GOLD], x, z);
      return;
    }
    if (chance(x, z, 2)) {
      b.paint("#5a3d27", "wood").box(-0.56, 1.34, -0.08, 0.56, 2.7, 0);
      b.paint(chance(x + 1, z + 5, 3) ? "#463a35" : LAMP, chance(x + 1, z + 5, 3) ? "wood" : "glow").box(-0.44, 1.46, -0.09, 0.44, 2.58, 0);
      b.paint("#5a3d27").box(-0.17, 1.46, -0.11, -0.12, 2.58, 0).box(0.12, 1.46, -0.11, 0.17, 2.58, 0).box(-0.44, 2, -0.11, 0.44, 2.05, 0);
    } else if (chance(x + 3, z, 4)) {
      b.paint(PALE).box(-0.72, G, -0.09, 0.72, G + 2.5, 0);
      b.paint(look.door, "wood").box(-0.54, G, -0.1, 0.54, G + 2.28, 0);
      b.paint(GOLD, "metal").box(-0.03, G, -0.115, 0.03, G + 2.28, 0).box(-0.16, G + 1.02, -0.13, -0.08, G + 1.16, 0).box(0.08, G + 1.02, -0.13, 0.16, G + 1.16, 0);
      b.paint(THATCH, "wood").prism([[-0.95, G + 2.5], [0.95, G + 2.5], [0, G + 3.1]], -0.5, 0);
    } else if (chance(x, z + 7, 4)) {
      b.paint("#33383b", "metal").box(-0.03, 1.5, -0.4, 0.03, 1.56, 0);
      lantern(b, 0, 1.12, -0.36, 0.15);
    }
  }

  function lantern(b, x, y, z, r) {
    b.paint(LAMP, "glow").tower(x, z, y, y + r * 2, r * 0.8, r, 8);
    b.paint("#5a2a20").tower(x, z, y + r * 2, y + r * 2.7, r * 1.25, r * 0.2, 8).tower(x, z, y - r * 0.35, y, r * 0.5, r * 0.8, 8);
  }

  function crown(b, s, i) {
    const w = s.x1 - s.x0, d = s.z1 - s.z0, top = G + s.y1, cx = (s.x0 + s.x1) / 2, cz = (s.z0 + s.z1) / 2;
    b.paint("#8d8274", "plaster").box(s.x0, G, s.z0, s.x1, top, s.z1);
    if (Math.min(w, d) < 4) return;
    // Long buildings get a row of roofs instead of one huge one.
    const along = w >= d, size = Math.min(w, d, 8), n = Math.max(1, Math.round(Math.max(w, d) / size)), step = Math.max(w, d) / n;
    for (let k = 0; k < n; k++) {
      const off = (k - (n - 1) / 2) * step, x = along ? cx + off : cx, z = along ? cz : cz + off;
      tiers(b, x, z, top, (along ? step : size) / 2 + 0.35, (along ? size : step) / 2 + 0.35, 1 + ((i * 3 + k * 2) % 3));
    }
  }

  // A stone body with a lighter foot and cap.
  function carved(b, s, body, e = 0.05) {
    const y0 = G + s.y0, y1 = G + s.y1;
    b.paint(body, "plaster").box(s.x0 + e, y0, s.z0 + e, s.x1 - e, y1 - 0.02, s.z1 - e);
    b.paint(PALE).box(s.x0, y0, s.z0, s.x1, y0 + 0.16, s.z1).box(s.x0, y1 - 0.14, s.z0, s.x1, y1, s.z1);
  }

  const shared = AT.looks.harbour.props;
  const PROPS = {
    crate: shared.crate,
    block(b, s) {
      carved(b, s, STONE, 0.07);
      const m = (s.y1 - s.y0) / 2 + G + s.y0;
      b.paint(DARK).box(s.x0 + 0.02, m - 0.05, s.z0 + 0.02, s.x1 - 0.02, m + 0.05, s.z1 - 0.02);
      b.paint(MOSS).box(s.x0 + 0.06, G + s.y1, s.z0 + 0.1, s.x1 - 0.3, G + s.y1 + 0.025, s.z1 - 0.2);
    },
    wall: (b, s) => carved(b, s, "#ad5239"),
    jar(b, s) {
      const x = (s.x0 + s.x1) / 2, z = (s.z0 + s.z1) / 2, r = (s.x1 - s.x0) / 2, h = s.y1 - s.y0;
      b.paint("#a4603c", "plaster").tower(x, z, G, G + h * 0.55, r * 0.62, r, 14).tower(x, z, G + h * 0.55, G + h * 0.86, r, r * 0.55, 14);
      b.paint("#7f4529").tower(x, z, G + h * 0.86, G + h, r * 0.68, r * 0.68, 14).tower(x, z, G + h * 0.5, G + h * 0.58, r * 1.02, r * 1.02, 14);
    },
    pillar(b, s) {
      const x = (s.x0 + s.x1) / 2, z = (s.z0 + s.z1) / 2, r = (s.x1 - s.x0) / 2;
      carved(b, { ...s, y1: s.y1 - 0.9 }, STONE);
      b.paint(LAMP, "glow").box(x - r * 0.62, G + s.y1 - 0.9, z - r * 0.62, x + r * 0.62, G + s.y1 - 0.1, z + r * 0.62);
      b.paint(DARK);
      for (const i of [-1, 1]) for (const k of [-1, 1]) b.box(x + i * r * 0.62 - 0.07, G + s.y1 - 0.9, z + k * r * 0.62 - 0.07, x + i * r * 0.62 + 0.07, G + s.y1, z + k * r * 0.62 + 0.07);
      hip(b, x, z, G + s.y1 - 0.1, G + s.y1 + 0.5, r * 1.25, r * 1.25, 0.1);
    },
    // The roofs of the shrine and the granary hang above head height.
    shrine(b, s) {
      const x = (s.x0 + s.x1) / 2, z = (s.z0 + s.z1) / 2, hw = (s.x1 - s.x0) / 2;
      carved(b, { ...s, y1: 1.1 }, "#ad5239");
      b.paint("#5a3d27", "wood").box(s.x0 + 0.2, G + 1.1, s.z0 + 0.2, s.x1 - 0.2, G + s.y1, s.z1 - 0.2);
      b.paint(GOLD, "metal");
      for (const k of [-1, 1]) b.box(x - 0.5, G + 1.25, z + k * (hw - 0.19) - 0.02, x + 0.5, G + 2.2, z + k * (hw - 0.19) + 0.02);
      for (const i of [-1, 1]) for (const k of [-1, 1]) b.box(x + i * (hw - 0.1) - 0.09, G + 1.1, z + k * (hw - 0.1) - 0.09, x + i * (hw - 0.1) + 0.09, G + s.y1, z + k * (hw - 0.1) + 0.09);
      tiers(b, x, z, G + s.y1, hw + 0.5, hw + 0.5, 3);
    },
    granary(b, s) {
      carved(b, { ...s, y1: 0.7 }, STONE);
      b.paint("#a97f4e", "wood").box(s.x0 + 0.12, G + 0.7, s.z0 + 0.12, s.x1 - 0.12, G + s.y1, s.z1 - 0.12);
      b.paint("#5a3d27");
      for (const x of [s.x0 + 0.02, (s.x0 + s.x1) / 2 - 0.09, s.x1 - 0.2]) for (const z of [s.z0 + 0.02, s.z1 - 0.2]) b.box(x, G + 0.7, z, x + 0.18, G + s.y1, z + 0.18);
      const x = (s.x0 + s.x1) / 2, half = (s.z1 - s.z0) / 2 + 0.6;
      b.place(x, 0, (s.z0 + s.z1) / 2, Math.PI / 2).paint(THATCH, "wood").prism([[-half, G + s.y1 - 0.1], [half, G + s.y1 - 0.1], [half * 0.55, G + s.y1 + 1.3], [0, G + s.y1 + 1.9], [-half * 0.55, G + s.y1 + 1.3]], -(s.x1 - s.x0) / 2 - 0.4, (s.x1 - s.x0) / 2 + 0.4);
      b.place(0, 0, 0, 0);
    },
    deck(b, s) {
      const top = G + s.y1;
      b.paint(STONE, "plaster").box(s.x0, G, s.z0, s.x1, top - 0.16, s.z1);
      b.paint("#a3937c", "paving").box(s.x0, top - 0.02, s.z0, s.x1, top, s.z1);
      b.paint(PALE).box(s.x0, top - 0.16, s.z0 - 0.05, s.x1, top - 0.02, s.z1 + 0.05);
      if (s.y1 > 1.7) b.paint("#33383b").box(s.x0 - 0.015, -0.025, s.z0 - 0.015, s.x1 + 0.015, 0.025, s.z1 + 0.015);
    },
    rail: (b, s) => carved(b, s, "#ad5239", 0.03),
    step(b, s) {
      b.paint("#8b8478", "plaster").box(s.x0, G, s.z0, s.x1, G + s.y1, s.z1);
      const front = s.down ? s.z1 - 0.07 : s.z0;
      b.paint(PALE).box(s.x0, G + s.y1 - 0.05, front - 0.012, s.x1, G + s.y1 + 0.003, front + 0.082);
    },
    // A gatehouse above a lane.
    roof(b, s) {
      const zone = VILLAGE[zoneAt((s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2)], y0 = G + s.y0, y1 = G + s.y1;
      b.paint(zone.walls[0], "plaster").box(s.x0, y0, s.z0, s.x1, y1, s.z1);
      b.paint("#5a3d27", "wood").box(s.x0 - 0.08, y0 - 0.02, s.z0 - 0.08, s.x1 + 0.08, y0 + 0.26, s.z1 + 0.08);
      b.paint(GOLD).box(s.x0 - 0.04, y0 + 0.26, s.z0 - 0.04, s.x1 + 0.04, y0 + 0.32, s.z1 + 0.04);
      b.paint(PALE).box(s.x0 - 0.14, y1 - 0.2, s.z0 - 0.14, s.x1 + 0.14, y1, s.z1 + 0.14);
      tiers(b, (s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2, y1, (s.x1 - s.x0) / 2 + 0.3, (s.z1 - s.z0) / 2 + 0.5, 2);
    },
  };

  // Ropes with lanterns across the lanes.
  function string(b, [x0, z0, x1, z1], y) {
    const n = Math.round(Math.hypot(x1 - x0, z1 - z0) / 1.5);
    const at = (k) => [x0 + ((x1 - x0) * k) / n, G + y - 0.5 * Math.sin((k / n) * Math.PI), z0 + ((z1 - z0) * k) / n];
    for (let k = 0; k < n; k++) {
      b.paint("#3b322d").limb(at(k), at(k + 1), 0.025, 0.025);
      if (!k) continue;
      const [x, h, z] = at(k);
      lantern(b, x, h - 0.42, z, 0.13);
    }
  }

  // Half of a split gate: a stepped tower that looks cut down the middle.
  function splitGate(b, x, z, gap, h) {
    for (const side of [-1, 1]) for (let i = 0; i < 7; i++) {
      const w = 5.4 * (1 - i / 7.5), y = G + (h * i) / 7, inner = x + side * gap, outer = inner + side * w;
      b.paint(i % 2 ? "#ad5239" : "#bb5c40", "plaster").box(Math.min(inner, outer), y, z - w * 0.32, Math.max(inner, outer), y + h / 7, z + w * 0.32);
      b.paint(PALE).box(Math.min(inner, outer + side * 0.15), y + h / 7 - 0.18, z - w * 0.32 - 0.12, Math.max(inner, outer + side * 0.15), y + h / 7, z + w * 0.32 + 0.12);
    }
  }

  function tree(b, x, z, h, r, tone) {
    b.paint("#4d3b2c", "wood").tower(x, z, G, G + h, 0.42, 0.26, 8);
    b.paint(tone);
    hip(b, x, z, G + h * 0.55, G + h + r * 0.4, r, r, 0.55);
    hip(b, x + 0.3, z - 0.2, G + h + r * 0.1, G + h + r * 1.3, r * 0.8, r * 0.8, 0.3);
  }

  // Tall bent bamboo with a tassel, as put up along village streets.
  function bamboo(b, x, z, h, turn) {
    const c = Math.cos(turn), s = Math.sin(turn), p = (out, y) => [x + c * out, G + y, z + s * out];
    const line = [p(0, 0), p(0.15, h * 0.6), p(0.8, h * 0.85), p(2, h * 0.95), p(3, h * 0.86)];
    b.paint("#c9b36a", "wood");
    for (let i = 0; i < 4; i++) b.limb(line[i], line[i + 1], 0.16 - i * 0.03, 0.16 - i * 0.03);
    b.paint("#e9d9a0").limb(line[4], p(3, h * 0.6), 0.12, 0.12);
    b.paint(GOLD).limb(p(3, h * 0.62), p(3, h * 0.52), 0.34, 0.34);
  }

  // What rises above the walls: rice terraces, roofs, a split gate, trees.
  function horizon(b, level) {
    const rand = rng(23), W = level.width / 2, D = level.depth;
    b.paint("#5c6b41").box(-W - 90, G - 0.5, -90, W + 90, G - 0.25, D + 90);
    // Terraces climb away on three sides, towards the volcano in the north.
    for (let i = 0; i < 9; i++) {
      const y = G + 1.4 * i, out = 24 + i * 6;
      b.paint(["#7f9148", "#6c8443", "#93a052"][i % 3]).box(-W - 90, y, D + out, W + 90, y + 1.4, D + out + 8);
      if (i < 6) b.box(-W - out - 8, y, -30, -W - out, y + 1.4, D + 90).box(W + out, y, -30, W + out + 8, y + 1.4, D + 90);
    }
    for (let i = 0; i < 26; i++) {
      const side = i % 3, k = rand(), out = between(rand, 6, 17);
      const [x, z] = side === 0 ? [-W - out, D * k] : side === 1 ? [W + out, D * k] : [-W + 2 * W * k, D + out];
      const w = between(rand, 2.2, 3.6), top = G + between(rand, 5, 8);
      b.paint([STONE, "#ad5239", "#cbb082"][i % 3], "plaster").box(x - w, G, z - w, x + w, top, z + w);
      tiers(b, x, z, top, w + 0.5, w + 0.5, 1 + Math.floor(rand() * 4));
    }
    splitGate(b, -5, -7, 1.6, 15);
    for (const [x, z, n] of [[-W - 9, 47, 7], [W + 8, 20, 5], [W + 11, 49, 9]]) {
      b.paint("#ad5239", "plaster").box(x - 2.4, G, z - 2.4, x + 2.4, G + 6, z + 2.4);
      tiers(b, x, z, G + 6, 3.4, 3.4, n);
    }
    for (let i = 0; i < 22; i++) {
      const side = i % 4, k = rand(), out = between(rand, 3, 9);
      const [x, z] = side === 0 ? [-W - out, D * k] : side === 1 ? [W + out, D * k] : side === 2 ? [-W + 2 * W * k, D + out] : [-W + 2 * W * k, -out - 6];
      tree(b, x, z, between(rand, 6, 9), between(rand, 1.8, 3), ["#4c6338", "#5b6f3a", "#6f7436"][i % 3]);
    }
    for (const [x, z, t] of [[-W - 1, 34, 0], [W + 1, 34, 3.14], [-W - 1, 16, 0], [W + 1, 14, 3.14], [-6, D + 1, -1.5], [8, D + 1, -1.6]]) bamboo(b, x, z, 11, t);
  }

  AT.looks.hillside = { light: "dusk", zones: VILLAGE, zoneAt, tones: TONES, facade, crown, props: PROPS, string, horizon };
})(globalThis);

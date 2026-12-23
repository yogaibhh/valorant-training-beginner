// Builds the look of a walkable map from its Level: plaster houses with tiled
// roofs, painted shutters, containers, crates, and a harbour behind it all.
// Everything here is drawn by code. What is solid is decided in level.js.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const { Builder } = AT.mesh;
  const { rng, between } = AT.math;
  const G = AT.world.FLOOR; // height of the ground in scene coordinates
  const CONTAINER = { ochre: "#c98f2e", blue: "#2f6c96", white: "#d5d1c4" };
  // Each part of town has its own walls, so you know where you are at a glance.
  const TOWN = {
    A: { walls: ["#e3b667", "#dcab58"], floor: "#bda988", shutter: "#1f6f70", cloth: "#1f6f70" },
    B: { walls: ["#8fb4c4", "#83a8b9"], floor: "#a9adab", shutter: "#e9e2d2", cloth: "#e8b04a" },
    mid: { walls: ["#e9ddc6", "#dccdb1"], floor: "#b7a083", shutter: "#356a86", cloth: "#c8683f" },
  };
  const ROOFS = ["#b4583f", "#a34d39", "#c26a49"];

  const part = (x, z) => (z < 10 || z > 44 ? "mid" : x < -11 ? "A" : x > 9 ? "B" : z < 18 && x < -6 ? "A" : "mid");
  const chance = (x, z, n) => ((Math.abs(Math.round(x * 13 + z * 29)) * 7919) >>> 3) % n === 0;

  function ground(b, level) {
    const { grid, cell } = level.data;
    for (let r = 0; r < grid.length; r++) for (let c = 0; c < grid[0].length; c++) {
      if (grid[r][c] === "#") continue;
      const x = c * cell - level.width / 2, z = level.depth - (r + 1) * cell;
      b.paint(TOWN[part(x + 1, z + 1)].floor, "paving").box(x, G - 0.2, z, x + cell, G, z + cell);
    }
  }

  // One wall two metres wide, seen from the street at local -z.
  function facade(b, look, { x, z, plain }, top) {
    b.paint(look.walls[chance(x, z, 2) ? 0 : 1], "plaster").box(-1, G, -0.02, 1, top, 0.05);
    b.paint("#877c6b", "panel").box(-1, G, -0.05, 1, G + 0.45, 0);
    b.paint("#5d6a70").box(-1, -0.025, -0.035, 1, 0.025, 0); // head height, a guide for the crosshair
    b.paint("#f1e8d6").box(-1, top - 0.22, -0.16, 1, top, 0.1);
    if (plain) return;
    if (chance(x, z, 2)) {
      b.paint("#f1e8d6").box(-0.48, 1.32, -0.07, 0.48, 2.72, 0);
      b.paint("#33454f", "metal").box(-0.38, 1.42, -0.08, 0.38, 2.62, 0);
      b.paint("#f1e8d6").box(-0.025, 1.42, -0.09, 0.025, 2.62, 0);
      b.paint(look.shutter, "wood").box(-0.88, 1.38, -0.1, -0.5, 2.66, 0).box(0.5, 1.38, -0.1, 0.88, 2.66, 0);
    } else if (chance(x + 3, z, 5)) {
      b.paint("#f1e8d6").box(-0.68, G, -0.055, 0.68, G + 2.4, 0);
      b.paint(look.shutter, "wood").box(-0.56, G, -0.065, 0.56, G + 2.28, 0);
      b.paint("#d7b267", "metal").box(0.36, G + 1, -0.09, 0.44, G + 1.12, 0);
      for (let k = -2; k <= 2; k++) b.paint(k % 2 ? "#efe6d2" : look.cloth).limb([k * 0.36, 1.42, 0], [k * 0.36, 1.08, -0.85], 0.36, 0.035);
    }
  }

  // No windows in corners, under a room, or behind a site's letter.
  function isPlain(level, x, z, dx, dz) {
    const straight = [-1, 1].every((s) => level.isFloor(x + dz * 2 * s, z + dx * 2 * s) && !level.isFloor(x + dx * 2 + dz * 2 * s, z + dz * 2 + dx * 2 * s));
    const covered = level.boxes.some((b) => b.kind === "roof" && x > b.x0 - 1.1 && x < b.x1 + 1.1 && z > b.z0 - 1.1 && z < b.z1 + 1.1);
    const lettered = Object.values(level.data.sites).some(({ sign }) => Math.hypot(sign.x - x - dx, sign.z - z - dz) < 1.6);
    return !straight || covered || lettered;
  }

  function houses(b, level) {
    const { cell } = level.data;
    const built = level.boxes.filter((s) => s.kind === "building");
    for (let x = -level.width / 2 + 1; x < level.width / 2; x += cell) for (let z = 1; z < level.depth; z += cell) {
      if (!level.isFloor(x, z)) continue;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx * cell, nz = z + dz * cell;
        const house = built.find((s) => nx > s.x0 && nx < s.x1 && nz > s.z0 && nz < s.z1);
        if (!house) continue;
        b.place(x + dx, 0, z + dz, Math.atan2(dx, dz));
        facade(b, TOWN[part(x, z)], { x: x + dx, z: z + dz, plain: isPlain(level, x, z, dx, dz) }, G + house.y1);
      }
    }
    b.place(0, 0, 0, 0);
    built.forEach((s, i) => roof(b, s, i));
  }

  function roof(b, s, i) {
    const w = s.x1 - s.x0, d = s.z1 - s.z0, top = G + s.y1;
    b.paint("#cfc2a8", "plaster").box(s.x0, G, s.z0, s.x1, top, s.z1);
    if (Math.min(w, d) >= 4 && Math.max(w, d) <= 16) {
      const along = d >= w, half = (along ? w : d) / 2 + 0.45, deep = (along ? d : w) / 2 + 0.35;
      b.place((s.x0 + s.x1) / 2, 0, (s.z0 + s.z1) / 2, along ? 0 : Math.PI / 2);
      b.paint(ROOFS[i % 3], "ribbed").prism([[-half, top], [half, top], [0, top + half * 0.55]], -deep, deep);
      b.place(0, 0, 0, 0);
    } else if (w * d >= 16) {
      // The orange rooftop water tank found on every other Indonesian house.
      const x = (s.x0 + s.x1) / 2 + ((i * 5) % 7) - 3, z = (s.z0 + s.z1) / 2;
      b.paint("#6f7a80", "metal").box(x - 0.7, top, z - 0.7, x + 0.7, top + 0.8, z + 0.7);
      b.paint("#e07a2d").tower(x, z, top + 0.8, top + 2.2, 0.62, 0.62, 14).tower(x, z, top + 2.2, top + 2.5, 0.62, 0.2, 14);
    }
  }

  const PROPS = {
    crate(b, s) {
      const t = 0.09, e = 0.02, y1 = G + s.y1;
      b.paint("#a87f4e", "wood").box(s.x0 + e, G + s.y0, s.z0 + e, s.x1 - e, y1 - e, s.z1 - e);
      b.paint("#86623a");
      for (const [x0, x1] of [[s.x0, s.x0 + t], [s.x1 - t, s.x1]]) for (const [z0, z1] of [[s.z0, s.z0 + t], [s.z1 - t, s.z1]]) b.box(x0, G + s.y0, z0, x1, y1, z1);
      for (const y of [G + s.y0, y1 - t]) {
        b.box(s.x0, y, s.z0, s.x1, y + t, s.z0 + t).box(s.x0, y, s.z1 - t, s.x1, y + t, s.z1);
        b.box(s.x0, y, s.z0, s.x0 + t, y + t, s.z1).box(s.x1 - t, y, s.z0, s.x1, y + t, s.z1);
      }
    },
    container(b, s) {
      const e = 0.03, t = 0.13, y0 = G + s.y0, y1 = G + s.y1;
      b.paint(CONTAINER[s.tone], "ribbed").box(s.x0 + e, y0 + e, s.z0 + e, s.x1 - e, y1 - e, s.z1 - e);
      b.paint(CONTAINER[s.tone], "metal");
      for (const [x0, x1] of [[s.x0, s.x0 + t], [s.x1 - t, s.x1]]) for (const [z0, z1] of [[s.z0, s.z0 + t], [s.z1 - t, s.z1]]) b.box(x0, y0, z0, x1, y1, z1);
      for (const y of [y0, y1 - t]) {
        b.box(s.x0, y, s.z0, s.x1, y + t, s.z0 + t).box(s.x0, y, s.z1 - t, s.x1, y + t, s.z1);
        b.box(s.x0, y, s.z0, s.x0 + t, y + t, s.z1).box(s.x1 - t, y, s.z0, s.x1, y + t, s.z1);
      }
    },
    barrel(b, s) {
      const x = (s.x0 + s.x1) / 2, z = (s.z0 + s.z1) / 2, r = (s.x1 - s.x0) / 2, top = G + s.y1;
      b.paint("#2b7f86", "metal").tower(x, z, G, top, r, r, 16);
      b.paint("#e9e2d2").tower(x, z, G + 0.32, G + 0.38, r + 0.012, r + 0.012, 16).tower(x, z, top - 0.38, top - 0.32, r + 0.012, r + 0.012, 16);
    },
    deck(b, s) {
      const top = G + s.y1;
      b.paint("#d9a552", "plaster").box(s.x0, G, s.z0, s.x1, top - 0.12, s.z1);
      b.paint("#8f6a42", "wood").box(s.x0, top - 0.12, s.z0 - 0.03, s.x1 + 0.03, top, s.z1);
      b.paint("#5d6a70").box(s.x0, -0.025, s.z0 - 0.015, s.x1 + 0.015, 0.025, s.z1);
    },
    rail(b, s) {
      b.paint("#7d5a36", "wood").box(s.x0 + 0.03, G + s.y0, s.z0 + 0.03, s.x1 - 0.03, G + s.y1 - 0.06, s.z1 - 0.03);
      b.paint("#f1e8d6").box(s.x0, G + s.y1 - 0.06, s.z0, s.x1, G + s.y1, s.z1);
    },
    step(b, s) {
      b.paint("#cbbd9f", "plaster").box(s.x0, G, s.z0, s.x1, G + s.y1, s.z1);
      b.paint("#f1e8d6").box(s.x0, G + s.y1 - 0.05, s.z0 - 0.012, s.x1 + 0.012, G + s.y1 + 0.003, s.z0 + 0.07);
    },
    // A room above a doorway or alley.
    roof(b, s) {
      const look = TOWN[part((s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2)];
      b.paint(look.walls[0], "plaster").box(s.x0, G + s.y0, s.z0, s.x1, G + s.y1, s.z1);
      b.paint("#6b4c2e", "wood").box(s.x0, G + s.y0 - 0.02, s.z0 - 0.06, s.x1, G + s.y0 + 0.24, s.z1 + 0.06);
      b.paint("#f1e8d6").box(s.x0, G + s.y1 - 0.2, s.z0 - 0.12, s.x1, G + s.y1, s.z1 + 0.12);
    },
    pillar(b, s) {
      b.paint("#d8d3c6", "plaster").box(s.x0, G, s.z0, s.x1, G + s.y1, s.z1);
      const e = 0.03;
      b.paint("#2f6c96").box(s.x0 - e, G, s.z0 - e, s.x1 + e, G + 0.9, s.z1 + e);
      b.paint("#5d6a70").box(s.x0 - 0.015, -0.025, s.z0 - 0.015, s.x1 + 0.015, 0.025, s.z1 + 0.015);
    },
  };

  // Painted edges of the plant zone, and the site's letter on the wall.
  function siteMarks(b, name, site) {
    const p = site.plant, t = 0.12, y = G + 0.008;
    b.place(0, 0, 0, 0).paint("#f3ead6");
    b.box(p.x0, G, p.z0, p.x1, y, p.z0 + t).box(p.x0, G, p.z1 - t, p.x1, y, p.z1);
    b.box(p.x0, G, p.z0, p.x0 + t, y, p.z1).box(p.x1 - t, G, p.z0, p.x1, y, p.z1);
    const s = site.sign;
    b.place(s.x, G + s.y, s.z, s.yaw);
    b.paint(CONTAINER[site.tone]).box(-0.95, -1.05, -0.1, 0.95, 1.05, 0);
    b.paint("#f8f3e6");
    const line = (x0, y0, x1, y1) => b.limb([x0, y0, -0.12], [x1, y1, -0.12], 0.06, 0.24);
    if (name === "A") {
      line(-0.56, -0.75, -0.04, 0.78);
      line(0.56, -0.75, 0.04, 0.78);
      line(-0.36, -0.28, 0.36, -0.28);
    } else {
      line(-0.42, -0.75, -0.42, 0.75);
      for (const h of [-0.64, 0.04, 0.64]) line(-0.42, h, 0.3, h);
      line(0.42, -0.52, 0.42, -0.1);
      line(0.36, 0.14, 0.36, 0.52);
    }
    b.place(0, 0, 0, 0);
  }

  // Strings of small flags across the lanes.
  function flags(b, [x0, z0, x1, z1], y) {
    const n = Math.round(Math.hypot(x1 - x0, z1 - z0) / 0.55), colours = ["#e8b04a", "#efe6d2", "#2b8f8a"];
    const at = (k) => [x0 + ((x1 - x0) * k) / n, G + y - 0.6 * Math.sin((k / n) * Math.PI), z0 + ((z1 - z0) * k) / n];
    for (let k = 0; k < n; k++) {
      b.place(0, 0, 0, 0).paint("#3b454b").limb(at(k), at(k + 1), 0.02, 0.02);
      const [x, h, z] = at(k + 0.5);
      b.place(x, h, z, -Math.atan2(z1 - z0, x1 - x0)).paint(colours[k % 3]).prism([[-0.17, 0], [0.17, 0], [0, -0.36]], -0.008, 0.008);
    }
    b.place(0, 0, 0, 0);
  }

  function crane(b, x, z, turn) {
    b.place(x, G, z, turn).paint("#d9822b", "metal");
    for (const s of [-1, 1]) for (const k of [-1, 1]) b.limb([s * 5, 0, k * 4], [s * 4, 24, k * 2.4], 0.9, 0.9);
    for (const y of [9, 17, 24]) for (const k of [-1, 1]) b.limb([-4.8 + y * 0.04, y, k * (4 - y * 0.066)], [4.8 - y * 0.04, y, k * (4 - y * 0.066)], 0.6, 0.6);
    b.limb([-13, 25, 0], [26, 25, 0], 2.2, 1.6);
    b.paint("#efe6d2", "metal").box(-3, 24, -2, 2, 28, 2);
    b.paint("#4b565d").limb([0, 34, 0], [22, 25.8, 0], 0.25, 0.25).limb([0, 34, 0], [-12, 25.8, 0], 0.25, 0.25).limb([0, 28, 0], [0, 34, 0], 0.8, 0.8).limb([16, 25, 0], [16, 12, 0], 0.14, 0.14);
    b.place(0, 0, 0, 0);
  }

  function palm(b, x, z, h, lean) {
    b.place(x, G, z, lean).paint("#8a6f4d", "wood").limb([0, 0, 0], [h * 0.05, h * 0.55, 0], 0.4, 0.4).limb([h * 0.05, h * 0.55, 0], [h * 0.16, h, 0], 0.3, 0.3);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a), top = [h * 0.16, h, 0], bend = [top[0] + c * 1.5, h + 0.6, s * 1.5];
      b.paint(i % 2 ? "#4b8a4f" : "#3d7a49").limb(top, bend, 0.5, 0.05).limb(bend, [top[0] + c * 3, h - 0.5, s * 3], 0.4, 0.05);
    }
    b.place(0, 0, 0, 0);
  }

  // What rises above the walls: town, cranes, a lighthouse, palms.
  function horizon(b, level) {
    const rand = rng(11), W = level.width / 2, D = level.depth;
    b.paint("#a99b80").box(-W - 70, G - 0.5, -70, W + 70, G - 0.25, D + 70);
    for (let i = 0; i < 40; i++) {
      const side = i % 4, k = rand(), out = between(rand, 5, 16);
      const [x, z] = side === 0 ? [-W - out, D * k] : side === 1 ? [W + out, D * k] : side === 2 ? [-W + 2 * W * k, D + out] : [-W + 2 * W * k, -out];
      const w = between(rand, 2.6, 4.4), top = between(rand, 6.5, 10.5) + G;
      b.place(x, 0, z, side < 2 ? Math.PI / 2 : 0);
      b.paint(["#dccbaa", "#c9d3d4", "#e8dcc2", "#dba85c"][Math.floor(rand() * 4)], "plaster").box(-w, G, -3, w, top, 3);
      b.paint(ROOFS[i % 3], "ribbed").prism([[-w - 0.4, top], [w + 0.4, top], [0, top + w * 0.6]], -3.4, 3.4);
    }
    crane(b, -W - 22, 30, 0.3);
    crane(b, -W - 26, 2, -0.2);
    const [lx, lz] = [W + 14, D + 6];
    for (let i = 0; i < 5; i++) b.place(0, 0, 0, 0).paint(i % 2 ? "#2f6c96" : "#f4efe3", "plaster").tower(lx, lz, G + i * 4.6, G + (i + 1) * 4.6, 2.9 - i * 0.26, 2.64 - i * 0.26, 18);
    b.paint("#4b565d", "metal").tower(lx, lz, G + 23, G + 23.4, 2.3, 2.3, 18);
    b.paint("#fff3c4", "glow").tower(lx, lz, G + 23.4, G + 25.2, 1.1, 1.1, 12);
    b.paint("#b4583f").tower(lx, lz, G + 25.2, G + 27, 1.7, 0, 18);
    for (const [x, z, h] of [[-W - 3, 38, 11], [-W - 4, 18, 10], [W + 3, 22, 11], [W + 4, 46, 10], [-12, D + 3, 11], [6, D + 4, 10], [-20, -3, 10], [16, -3, 11]]) palm(b, x, z, h, x + z);
  }

  function harbour(level) {
    const b = new Builder();
    ground(b, level);
    houses(b, level);
    for (const s of level.boxes) if (PROPS[s.kind]) PROPS[s.kind](b, s);
    for (const [name, site] of Object.entries(level.data.sites)) siteMarks(b, name, site);
    level.data.flags.forEach((line) => flags(b, line, 4.4));
    horizon(b, level);
    return b.data;
  }

  AT.models.harbour = harbour;
})(globalThis);

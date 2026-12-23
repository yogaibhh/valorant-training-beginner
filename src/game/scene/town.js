// Builds a walkable map from its Level. What is solid is decided in level.js,
// how it looks by one of the looks in AT.looks:
//   light      which sky and sunlight, see light.js
//   zones      wall and floor colours per part of town, picked by zoneAt(x, z)
//   tones      the colours behind the site letters
//   chance     (x, z, n): true for one in n walls, always the same ones
//   facade     (b, zone, wall, top) draws one wall two metres wide
//   crown      (b, box, i) draws the top of a building
//   props      { kind: (b, box) }, one for every kind of prop on the map
//   string     (b, line, y) draws what hangs across the lanes
//   horizon    (b, level) draws what rises above the walls
(function (root) {
  const AT = (root.AT = root.AT || {});
  const { Builder } = AT.mesh;
  const G = AT.world.FLOOR; // height of the ground in scene coordinates

  function ground(b, level, look) {
    const { grid, cell } = level.data;
    for (let r = 0; r < grid.length; r++) for (let c = 0; c < grid[0].length; c++) {
      if (grid[r][c] === "#") continue;
      const x = c * cell - level.width / 2, z = level.depth - (r + 1) * cell;
      b.paint(look.zones[look.zoneAt(x + 1, z + 1)].floor, "paving").box(x, G - 0.2, z, x + cell, G, z + cell);
    }
  }

  // No windows in corners, under a room, or behind a site's letter.
  function isPlain(level, x, z, dx, dz) {
    const straight = [-1, 1].every((s) => level.isFloor(x + dz * 2 * s, z + dx * 2 * s) && !level.isFloor(x + dx * 2 + dz * 2 * s, z + dz * 2 + dx * 2 * s));
    const covered = level.boxes.some((b) => b.kind === "roof" && x > b.x0 - 1.1 && x < b.x1 + 1.1 && z > b.z0 - 1.1 && z < b.z1 + 1.1);
    const lettered = Object.values(level.data.sites).some(({ sign }) => Math.hypot(sign.x - x - dx, sign.z - z - dz) < 1.6);
    return !straight || covered || lettered;
  }

  function houses(b, level, look) {
    const { cell } = level.data;
    const built = level.boxes.filter((s) => s.kind === "building");
    for (let x = -level.width / 2 + 1; x < level.width / 2; x += cell) for (let z = 1; z < level.depth; z += cell) {
      if (!level.isFloor(x, z)) continue;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx * cell, nz = z + dz * cell;
        const house = built.find((s) => nx > s.x0 && nx < s.x1 && nz > s.z0 && nz < s.z1);
        if (!house) continue;
        b.place(x + dx, 0, z + dz, Math.atan2(dx, dz));
        look.facade(b, look.zones[look.zoneAt(x, z)], { x: x + dx, z: z + dz, plain: isPlain(level, x, z, dx, dz) }, G + house.y1);
      }
    }
    b.place(0, 0, 0, 0);
    built.forEach((s, i) => look.crown(b, s, i));
  }

  // Painted edges of the plant zone, and the site's letter on the wall.
  function siteMarks(b, name, site, look) {
    const p = site.plant, t = 0.12, y = G + 0.008;
    b.place(0, 0, 0, 0).paint("#f3ead6");
    b.box(p.x0, G, p.z0, p.x1, y, p.z0 + t).box(p.x0, G, p.z1 - t, p.x1, y, p.z1);
    b.box(p.x0, G, p.z0, p.x0 + t, y, p.z1).box(p.x1 - t, G, p.z0, p.x1, y, p.z1);
    const s = site.sign;
    b.place(s.x, G + s.y, s.z, s.yaw);
    b.paint(look.tones[site.tone]).box(-0.95, -1.05, -0.1, 0.95, 1.05, 0);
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

  function town(level) {
    const b = new Builder(), look = AT.looks[level.data.look];
    ground(b, level, look);
    houses(b, level, look);
    for (const s of level.boxes) if (look.props[s.kind]) look.props[s.kind](b, s);
    for (const [name, site] of Object.entries(level.data.sites)) siteMarks(b, name, site, look);
    level.data.flags.forEach((line) => look.string(b, line, 4.4));
    look.horizon(b, level);
    return b.data;
  }

  // The same wall always gets the same answer.
  const chance = (x, z, n) => ((Math.abs(Math.round(x * 13 + z * 29)) * 7919) >>> 3) % n === 0;

  // Things people leave on their walls. All of it hangs above head height or lies
  // flat against the wall, so nothing looks like cover that is not.
  // Drawn in the wall's own frame: two metres wide, the street at local -z.
  const pipe = (b, colour, x, top) => {
    b.paint(colour, "metal").box(x - 0.045, G + 0.02, -0.1, x + 0.045, top - 0.25, -0.02);
    for (let y = G + 0.7; y < top - 0.6; y += 1.35) b.box(x - 0.075, y, -0.115, x + 0.075, y + 0.07, -0.01);
  };
  const cooler = (b, y) => { // the fan box of an air conditioner
    b.paint("#d9d6cc", "metal").box(-0.42, y, -0.34, 0.42, y + 0.56, -0.02);
    b.paint("#59646b").box(-0.34, y + 0.08, -0.35, 0.12, y + 0.48, -0.33);
    b.paint("#aeb4b4", "metal");
    for (let i = 0; i < 5; i++) b.box(-0.33, y + 0.11 + i * 0.08, -0.36, 0.11, y + 0.135 + i * 0.08, -0.34);
    b.box(-0.36, y - 0.07, -0.3, -0.3, y, -0.02).box(0.3, y - 0.07, -0.3, 0.36, y, -0.02);
  };
  // Hangs from the roof edge in five strands, thick at the top and thin below.
  const vines = (b, top, x, z, green) => {
    for (let strand = 0; strand < 5; strand++) {
      const cx = -0.8 + strand * 0.4, leaves = 7 + ((strand * 3 + (chance(x, z, 2) ? 2 : 0)) % 6);
      b.paint(green[1]).box(cx - 0.012, top - 0.3 - leaves * 0.13, -0.05, cx + 0.012, top - 0.3, -0.03);
      for (let i = 0; i < leaves; i++) {
        const w = 0.15 - 0.007 * i, u = cx + (i % 2 ? 0.075 : -0.075), y = top - 0.32 - i * 0.13;
        b.paint(green[(i + strand) % green.length]).prism([[u - w, y], [u, y - w * 0.9], [u + w, y], [u, y + w * 0.6]], -0.1 - 0.03 * (i % 3), -0.04);
      }
    }
  };
  // A painted sign of plain shapes, made for these maps.
  const mural = (b, colours, x, z) => {
    const [ground, a, c] = colours, y0 = 0.95, y1 = 2.75;
    b.paint(ground).box(-0.8, y0, -0.032, 0.8, y1, 0);
    if (chance(x, z, 2)) {
      b.paint(a).prism([[-0.8, y0], [0.8, y0], [-0.8, y1]], -0.038, -0.03);
      b.paint(c).prism([[0.05, 1.95], [0.4, 2.3], [0.05, 2.65], [-0.3, 2.3]], -0.044, -0.03);
    } else {
      b.paint(a).box(-0.8, y0 + 0.35, -0.038, 0.8, y0 + 0.75, -0.03).box(-0.8, y0 + 1.05, -0.038, 0.8, y0 + 1.2, -0.03);
      b.paint(c).prism([[-0.35, y0 + 0.2], [0.35, y0 + 0.2], [0, y1 - 0.25]], -0.044, -0.03);
    }
  };

  AT.looks = {};
  AT.town = { chance, pipe, cooler, vines, mural };
  AT.models.town = town;
})(globalThis);

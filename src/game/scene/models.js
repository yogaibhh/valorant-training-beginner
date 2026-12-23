// The courtyard, the guns and the small props, as meshes.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const { Builder } = AT.mesh;
  const { rng, between } = AT.math;
  const FLOOR = AT.world.FLOOR;
  const SIDES = 24;
  const WALL = 24; // metres from the middle to the wall

  // A round walled yard in warm stone. The training area stays plain on
  // purpose, so bots are easy to see. Detail lives on the wall and behind it.
  function courtyard() {
    const b = new Builder();
    const rand = rng(7);
    b.paint("#b9a98c", "floor").box(-70, FLOOR - 0.2, -70, 70, FLOOR, 70);
    const half = WALL * Math.tan(Math.PI / SIDES) + 0.05;
    for (let i = 0; i < SIDES; i++) {
      const a = (i / SIDES) * 2 * Math.PI;
      b.place(Math.sin(a) * WALL, 0, Math.cos(a) * WALL, a);
      const gate = i % 6 === 3;
      b.paint("#d8c6a4", "plaster").box(-half, FLOOR, 0, half, 3, 0.6);
      b.paint("#8d8371", "panel").box(-half, FLOOR, -0.1, half, FLOOR + 0.7, 0);
      b.paint("#a89a80").box(-half, -0.035, -0.05, half, 0.035, 0);     // head height
      b.paint("#efe4cd").box(-half, 2.75, -0.16, half, 3.05, 0.7);
      b.paint("#b4583f").box(-half, 3.05, -0.3, half, 3.18, 0.8);
      if (i % 2 === 0) {
        b.paint("#e6d8bb", "plaster").box(-half - 0.32, FLOOR, -0.34, -half + 0.32, 3.05, 0.2);
        b.paint("#8d8371").box(-half - 0.4, FLOOR, -0.42, -half + 0.4, FLOOR + 0.35, 0.2);
      }
      if (gate) {
        b.paint("#efe4cd").box(-1.5, FLOOR, -0.14, 1.5, 1.7, 0);
        b.paint("#1f6f70", "wood").box(-1.25, FLOOR, -0.2, 1.25, 1.45, 0);
        b.paint("#d7b267", "metal").box(-0.05, FLOOR, -0.24, 0.05, 1.45, 0);
      } else if (i % 6 === 0) {
        b.paint("#ff4655").prism([[-0.7, 2.5], [0.7, 2.5], [0.7, 0.5], [0, 0.1], [-0.7, 0.5]], -0.1, -0.06);
        b.paint("#ece8e1").prism([[-0.34, 1.9], [0, 1.3], [0.34, 1.9], [0, 1.65]].slice(0, 3), -0.12, -0.1);
      } else if (i % 6 === 1 || i % 6 === 5) {
        b.paint("#a07a4c", "wood").box(-1.5, FLOOR, -1.5, -0.4, FLOOR + 1.1, -0.4);
        b.paint("#8c693f", "wood").box(-0.2, FLOOR, -1.25, 0.6, FLOOR + 0.8, -0.45);
      } else {
        b.paint("#b4583f").tower(0, -0.8, FLOOR, FLOOR + 0.7, 0.32, 0.45, 12);
        b.paint("#4d7a45").ball(0, FLOOR + 1.15, -0.8, 0.55, 0.6, 0.55);
      }
    }
    // Town behind the wall
    const roofs = ["#b4583f", "#a34d39", "#c26a49"], walls = ["#dccbaa", "#cdb893", "#e8dcc2", "#c9a98a"];
    for (let i = 0; i < 34; i++) {
      const a = (i / 34) * 2 * Math.PI + between(rand, -0.05, 0.05);
      const d = between(rand, 32, 52), w = between(rand, 3, 5.5), top = between(rand, 5, 11), deep = between(rand, 3, 5);
      b.place(Math.sin(a) * d, 0, Math.cos(a) * d, a);
      b.paint(walls[i % 4], "plaster").box(-w, FLOOR, -deep, w, top, deep);
      if (i % 3) b.paint(roofs[i % 3], "panel").prism([[-w - 0.5, top], [w + 0.5, top], [0, top + between(rand, 1.4, 2.4)]], -deep - 0.5, deep + 0.5);
      else b.paint("#efe4cd").box(-w - 0.2, top, -deep - 0.2, w + 0.2, top + 0.4, deep + 0.2);
      for (let x = -w + 1; x < w - 0.8; x += 1.9) for (let y = 3.6; y < top - 1; y += 2.2) {
        b.paint(rand() < 0.3 ? "#1f6f70" : "#4a4f52").box(x, y, -deep - 0.06, x + 0.8, y + 1.2, -deep);
      }
    }
    for (let i = 0; i < 15; i++) {
      const a = ((i + 0.5) / 15) * 2 * Math.PI + between(rand, -0.1, 0.1), d = between(rand, 27, 30);
      b.place(Math.sin(a) * d, 0, Math.cos(a) * d, 0);
      b.paint(i % 2 ? "#3f6b46" : "#355e40").tower(0, 0, 0, between(rand, 6, 8.5), between(rand, 0.9, 1.2), 0, 10);
    }
    return b.data;
  }

  const TONE = [["#232c35", "metal"], ["#5b6873", "metal"], ["#d9d3c6", "metal"], ["#ff4655", "plain"], ["#7fd4e6", "glow"]];

  // A gun, or one of its moving parts: "slide", "mag" or "pump". "frame" is
  // everything that stays put. x runs along the barrel, y up, z to the right.
  const CLIP = [0, 2.2, -4.4, 2, 0, 2, -2.8, -9.4, -7.4, -9]; // slides out of a pistol grip
  // Small things that make a plain block look machined: a raised panel with
  // screws on big flat sides, and a row of grooves along narrow rails.
  function finish(b, tone, width, outline) {
    const xs = outline.map((p) => p[0]), ys = outline.map((p) => p[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const long = x1 - x0, tall = y1 - y0, upright = outline.length === 4 && outline.every(([x, y]) => (x === x0 || x === x1) && (y === y0 || y === y1));
    const side = (s, at, thick) => (s < 0 ? [-at - thick, -at] : [at, at + thick]);
    if (!upright || tone === 4) return;
    if (long > 0.15 && tall > 0.045) {
      const px0 = x0 + long * 0.1, px1 = x1 - long * 0.34, py0 = y0 + tall * 0.24, py1 = y1 - tall * 0.24;
      for (const s of [-1, 1]) {
        const c = Math.min(0.012, tall * 0.2);
        b.paint(...TONE[tone === 2 ? 1 : 0]).prism([[px0, py0], [px1 - c, py0], [px1, py0 + c], [px1, py1], [px0 + c, py1], [px0, py1 - c]], ...side(s, width / 2, 0.0012));
        b.paint(...TONE[tone === 1 ? 2 : 1]);
        for (const x of [px1 + long * 0.08, x1 - long * 0.08]) b.box(x - 0.004, (y0 + y1) / 2 - 0.004, side(s, width / 2, 0.002)[0], x + 0.004, (y0 + y1) / 2 + 0.004, side(s, width / 2, 0.002)[1]);
      }
    } else if (tone === 0 && long > 0.12 && tall < 0.03) {
      b.paint("#10161c", "metal");
      const n = Math.floor(long / 0.022);
      for (let i = 1; i < n; i++) b.box(x0 + (i * long) / n - 0.004, y1 - 0.001, -width * 0.42, x0 + (i * long) / n + 0.004, y1 + 0.0016, width * 0.42);
    }
  }

  function gun(id, piece = "all") {
    const shape = AT.guns.SHAPES[id];
    const moving = [...(shape.slide || []), ...(shape.mag || []), ...(shape.pump || [])];
    let parts = shape.parts;
    if (piece === "frame") parts = parts.filter((_, i) => !moving.includes(i));
    else if (piece !== "all") parts = shape[piece] ? shape[piece].map((i) => parts[i]) : piece === "mag" ? [CLIP] : [];
    const b = new Builder();
    for (const [tone, width, ...p] of parts) {
      const outline = [];
      for (let i = 0; i < p.length; i += 2) outline.push([p[i] / 100, p[i + 1] / 100]);
      b.paint(...TONE[tone]).bevelled(outline, width / 100, 0.006);
      finish(b, tone, width / 100, outline);
    }
    return b.data;
  }

  const cube = (hex, material) => new Builder().paint(hex, material).box(-0.5, -0.5, -0.5, 0.5, 0.5, 0.5).data;

  // Barrier one metre wide and tall, front on z = 0. Stretched to each wall.
  const barrier = () => new Builder().paint("#26333e", "panel").box(-0.5, 0, 0, 0.5, 1, 0.08).data;
  const disc = (hex, material) => {
    const b = new Builder().paint(hex, material);
    for (let i = 0; i < 12; i++) {
      const p = (k) => [Math.cos((k / 12) * 2 * Math.PI), Math.sin((k / 12) * 2 * Math.PI), 0];
      b.triangle([[0, 0, 0], p(i), p(i + 1)], [[0, 0, -1], [0, 0, -1], [0, 0, -1]], [0, 0, 1]);
    }
    return b.data;
  };
  const orb = () => new Builder().paint("#fffbe6", "glow").ball(0, 0, 0, 1, 1, 1).data;

  // Muzzle flash: an uneven star across the barrel and two blades along it.
  const flare = () => {
    const b = new Builder().paint("#ffffff", "glow");
    const flat = [[1, 0, 0], [1, 0, 0], [1, 0, 0]];
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * 2 * Math.PI, long = i % 2 ? 0.6 : 1;
      const p = (t, r) => [0, Math.cos(t) * r, Math.sin(t) * r];
      b.triangle([p(a - 0.63, 0.2), p(a, long), p(a + 0.63, 0.2)], flat, [-1, 0, 0]);
      b.triangle([[0, 0, 0], p(a - 0.63, 0.2), p(a + 0.63, 0.2)], flat, [-1, 0, 0]);
    }
    for (const [y, z] of [[1, 0], [0, 1]]) for (const s of [-1, 1]) {
      b.triangle([[0, 0, 0], [0.5, 0.3 * y * s, 0.3 * z * s], [2.2, 0, 0]], flat, [-1, 0, 0]);
    }
    return b.data;
  };

  AT.models = { flare, courtyard, gun, cube, barrier, disc, orb };
})(globalThis);

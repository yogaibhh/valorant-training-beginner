// The courtyard, the bot, the guns and the small props, as meshes.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const { Builder } = AT.mesh;
  const { rng, between } = AT.math;
  const FLOOR = AT.world.FLOOR;
  const HEAD = AT.world.HEAD_R;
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

  // Origin at the centre of the head, facing local +z. The head ball matches
  // the hitbox exactly, the body stays inside its half width of 0.22.
  function botBody() {
    const b = new Builder();
    b.paint("#ff4655").ball(0, 0, 0, HEAD, HEAD, HEAD);
    b.paint("#0d141b", "metal").box(-0.09, -0.035, 0.07, 0.09, 0.035, 0.134);
    b.paint("#ffd6c9", "glow").box(-0.06, -0.01, 0.13, 0.06, 0.01, 0.14);
    b.paint("#1a242d").box(-0.05, -0.2, -0.05, 0.05, -0.1, 0.05);
    b.paint("#2c3a46", "metal").prism([[-0.2, -0.2], [0.2, -0.2], [0.21, -0.34], [0.15, -0.6], [-0.15, -0.6], [-0.21, -0.34]], -0.1, 0.11);
    b.paint("#ff4655").prism([[-0.1, -0.25], [0.1, -0.25], [0, -0.38]], 0.11, 0.125);
    b.paint("#18222b").box(-0.14, -0.78, -0.09, 0.14, -0.6, 0.09);
    b.paint("#ece8e1").box(-0.145, -0.66, -0.095, 0.145, -0.63, 0.095);
    b.paint("#36474f", "metal").limb([-0.2, -0.24, 0], [-0.16, -0.46, 0.12], 0.08, 0.08).limb([-0.16, -0.46, 0.12], [-0.02, -0.4, 0.26], 0.07, 0.07);
    b.limb([0.2, -0.24, 0], [0.18, -0.46, 0.1], 0.08, 0.08).limb([0.18, -0.46, 0.1], [0.07, -0.42, 0.2], 0.07, 0.07);
    b.paint("#10181f", "metal").box(-0.02, -0.43, 0.08, 0.03, -0.34, 0.5).box(-0.012, -0.5, 0.2, 0.022, -0.43, 0.27);
    return b.data;
  }

  // One leg, one metre tall from hip (0) to sole (-1), stretched to fit.
  function botLeg() {
    const b = new Builder();
    b.paint("#22303a", "metal").box(-0.06, -0.52, -0.07, 0.06, 0, 0.07);
    b.paint("#ece8e1").box(-0.055, -0.56, 0.02, 0.055, -0.46, 0.085);
    b.paint("#1a242d", "metal").box(-0.05, -0.92, -0.055, 0.05, -0.52, 0.055);
    b.paint("#0f171e").box(-0.06, -1, -0.07, 0.06, -0.92, 0.12);
    return b.data;
  }

  const TONE = [["#232c35", "metal"], ["#5b6873", "metal"], ["#d9d3c6", "metal"], ["#ff4655", "plain"], ["#7fd4e6", "glow"]];

  // The gun, with both arms when it is held. x runs along the barrel, y up, z to the player's right.
  function gun(id, inHands) {
    const shape = AT.guns.SHAPES[id];
    const b = new Builder();
    for (const [tone, width, ...p] of shape.parts) {
      const outline = [];
      for (let i = 0; i < p.length; i += 2) outline.push([p[i] / 100, p[i + 1] / 100]);
      b.paint(...TONE[tone]).bevelled(outline, width / 100, 0.006);
    }
    if (!inHands) return b.data;
    const arm = (hand, elbow) => {
      b.paint("#e3ddd0").limb([hand[0] - 0.03, hand[1], hand[2]], [hand[0] + 0.045, hand[1] + 0.01, hand[2]], 0.07, 0.075);
      const wrist = hand.map((v, i) => v + (elbow[i] - v) * 0.12);
      b.paint("#ff4655").limb(wrist, hand.map((v, i) => v + (elbow[i] - v) * 0.18), 0.078, 0.078);
      b.paint("#1d2a35").limb(hand.map((v, i) => v + (elbow[i] - v) * 0.18), elbow, 0.085, 0.09);
    };
    arm([-0.035, -0.035, 0.005], [-0.42, -0.24, 0.13]);
    if (shape.hold > 4) arm([shape.hold / 100, 0.01, -0.015], [-0.2, -0.3, -0.26]);
    else arm([-0.02, -0.055, -0.03], [-0.36, -0.3, -0.24]);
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

  AT.models = { flare, courtyard, botBody, botLeg, gun, cube, barrier, disc, orb };
})(globalThis);

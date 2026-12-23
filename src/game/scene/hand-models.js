// Your own hands and arms. Hands: x to the fingers, y out of the back of the
// hand, z to the right. Arms run one metre down from y 0 and get stretched.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const { Builder } = AT.mesh;
  const GLOVE = "#d9d2c4", KNUCKLE = "#c3baa9", PALM = "#3a4753", CUFF = "#ff4655", SLEEVE = "#1d2a35";
  const cm = (b) => ({
    box: (...v) => b.box(...v.map((n) => n / 100)),
    limb: (p, q, w, h) => b.limb(p.map((n) => n / 100), q.map((n) => n / 100), w / 100, h / 100),
  });

  // Right hand around the grip, first finger along the trigger.
  function gripHand() {
    const b = new Builder(), { box, limb } = cm(b);
    b.paint(PALM); box(-8.6, -7.4, -1.9, -5.2, 1.4, 2.6);
    b.paint(GLOVE); box(-8.2, -7.6, 1.6, -0.6, 1.2, 3.9);
    limb([-8, 0.9, 0.6], [-5.4, 2, -2.6], 2.6, 2.4);
    limb([-6, 1.9, -2.7], [0.6, 1.5, -2.9], 1.9, 1.9);
    limb([-1.4, 0.9, 2.9], [3.4, 0.6, 2.2], 1.8, 1.8);
    [[-0.3, -1.5], [-1.1, -3.5], [-1.9, -5.4]].forEach(([x, y], i) => {
      b.paint(i % 2 ? GLOVE : KNUCKLE);
      box(x - 0.6, y - 0.9, -2.9, x + 1.6, y + 0.9, 3.6);
      box(x - 3.4, y - 0.9, -3.4, x + 1, y + 0.9, -1.8);
    });
    return b.data;
  }

  // Left hand under something round: the hand guard, a magazine, a handle.
  function cupHand() {
    const b = new Builder(), { box, limb } = cm(b);
    b.paint(PALM); box(-4.2, -2.4, -2.6, 4, 0, 2.6);
    b.paint(GLOVE); box(-4.6, -3, -3.4, 3.6, -1.2, 2.2);
    for (let i = 0; i < 4; i++) {
      const x = -3.6 + i * 2.05;
      b.paint(i % 2 ? GLOVE : KNUCKLE);
      box(x, -2.6, 2, x + 1.85, 2.6, 3.9);
      box(x, 2.2, 0.9, x + 1.85, 3.6, 3.5);
    }
    b.paint(GLOVE); limb([-3.4, -1.6, -2.8], [0.6, 1, -3.5], 2.3, 2.2);
    b.paint(KNUCKLE); limb([0.4, 0.9, -3.5], [4, 2.7, -3.2], 1.9, 1.9);
    return b.data;
  }

  // Left hand closed over the right one, for pistols. Measured from the grip.
  function wrapHand() {
    const b = new Builder(), { box, limb } = cm(b);
    b.paint(GLOVE); box(-7, -7, -5.6, -1.6, 0.6, -3.3);
    [[-0.9, -1.8], [-1.7, -3.7], [-2.5, -5.6]].forEach(([x, y], i) => {
      b.paint(i % 2 ? KNUCKLE : GLOVE);
      limb([x - 1.4, y, -4.4], [x + 2.6, y, -3.4], 1.9, 1.75);
      limb([x + 2.4, y, -3.8], [x + 2.4, y, 2.6], 1.9, 1.75);
    });
    b.paint(KNUCKLE); limb([-6, 0.4, -4.3], [2.6, 1.5, -3.6], 2, 1.9);
    return b.data;
  }

  // Left hand open: throwing, healing, pushing a wall up.
  function openHand() {
    const b = new Builder(), { box, limb } = cm(b);
    b.paint(PALM); box(-4, -1.6, -3.8, 4, -0.2, 3.8);
    b.paint(GLOVE); box(-4.4, -0.6, -4, 3.9, 1.4, 4);
    [[-3, 6.4], [-1, 7.6], [1, 7.2], [3, 5.6]].forEach(([z, long], i) => {
      const bend = 3.8 + long * 0.55;
      b.paint(i % 2 ? GLOVE : KNUCKLE);
      limb([3.6, 0.3, z], [bend, -0.4, z * 1.12], 1.75, 1.7);
      limb([bend, -0.4, z * 1.12], [3.8 + long, -1.9, z * 1.16], 1.6, 1.5);
    });
    b.paint(KNUCKLE); limb([-1.6, -0.2, 3.6], [2.8, -1.4, 6.4], 2.1, 2);
    return b.data;
  }

  function foreArm() {
    const b = new Builder();
    b.paint(SLEEVE).limb([0, 0, 0], [0, -0.74, 0], 0.092, 0.1);
    b.paint("#2b3c49").limb([0, -0.14, 0], [0, -0.42, 0], 0.099, 0.107);
    b.paint(CUFF).limb([0, -0.74, 0], [0, -0.83, 0], 0.084, 0.09);
    b.paint(GLOVE).limb([0, -0.83, 0], [0, -1, 0], 0.07, 0.076);
    return b.data;
  }

  const upperArm = () => new Builder().paint(SLEEVE).limb([0, 0, 0], [0, -1, 0], 0.11, 0.115).data;
  const casing = () => new Builder().paint("#d8a23c", "metal").limb([-0.5, 0, 0], [0.5, 0, 0], 0.42, 0.42).data;

  AT.handModels = { gripHand, cupHand, wrapHand, openHand, foreArm, upperArm, casing };
})(globalThis);

// The bot in pieces, so every joint can move. Limbs run one metre down from
// y 0 and get stretched to fit. All pieces face local +z.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const { Builder } = AT.mesh;
  const HEAD = AT.world.HEAD_R;
  const RED = "#ff4655", LIGHT = "#ece8e1", ARMOUR = "#2c3a46", CLOTH = "#1a242d", PLATE = "#36474f", BOOT = "#0f171e";

  // The ball matches the hitbox exactly.
  function head() {
    const b = new Builder();
    b.paint(RED).ball(0, 0, 0, HEAD, HEAD, HEAD);
    b.paint("#0d141b", "metal").box(-0.09, -0.035, 0.07, 0.09, 0.035, 0.134);
    b.paint("#ffd6c9", "glow").box(-0.06, -0.01, 0.13, 0.06, 0.01, 0.14);
    return b.data;
  }

  // From the base of the neck (0) down to the waist.
  function chest() {
    const b = new Builder();
    b.paint(CLOTH).box(-0.05, -0.06, -0.05, 0.05, 0.07, 0.05);
    b.paint(ARMOUR, "metal").prism([[-0.17, -0.03], [0.17, -0.03], [0.19, -0.15], [0.14, -0.36], [-0.14, -0.36], [-0.19, -0.15]], -0.1, 0.11);
    b.paint(PLATE, "metal").prism([[-0.13, -0.07], [0.13, -0.07], [0.1, -0.24], [-0.1, -0.24]], 0.11, 0.128);
    b.paint(RED).prism([[-0.09, -0.08], [0.09, -0.08], [0, -0.2]], 0.128, 0.14);
    b.paint(CLOTH).box(-0.12, -0.52, -0.075, 0.12, -0.34, 0.08);
    b.paint(PLATE, "metal").box(-0.11, -0.32, -0.17, 0.11, -0.07, -0.1);
    b.paint(RED).box(-0.05, -0.2, -0.178, 0.05, -0.17, -0.17);
    return b.data;
  }

  function hips() {
    const b = new Builder();
    b.paint("#18222b").box(-0.135, -0.09, -0.09, 0.135, 0.08, 0.09);
    b.paint(LIGHT).box(-0.14, 0.03, -0.095, 0.14, 0.06, 0.095);
    b.paint(PLATE, "metal").box(-0.175, -0.1, -0.05, -0.13, 0.05, 0.06).box(0.13, -0.1, -0.05, 0.175, 0.05, 0.06);
    return b.data;
  }

  function upperArm() {
    const b = new Builder();
    b.paint(CLOTH).limb([0, 0, 0], [0, -1, 0], 0.075, 0.08);
    b.paint(PLATE, "metal").limb([0, 0.12, 0], [0, -0.42, 0], 0.105, 0.115);
    return b.data;
  }

  function foreArm() {
    const b = new Builder();
    b.paint(PLATE, "metal").limb([0, 0.06, 0], [0, -0.7, 0], 0.074, 0.08);
    b.paint(RED).limb([0, -0.62, 0], [0, -0.7, 0], 0.08, 0.086);
    b.paint(LIGHT).limb([0, -0.7, 0], [0, -1.12, 0], 0.062, 0.07);
    return b.data;
  }

  function thigh() {
    const b = new Builder();
    b.paint("#22303a", "metal").limb([0, 0.05, 0], [0, -1, 0], 0.115, 0.13);
    b.paint(CLOTH).box(-0.064, -0.75, -0.03, 0.064, -0.45, 0.074);
    return b.data;
  }

  function shin() {
    const b = new Builder();
    b.paint(CLOTH, "metal").limb([0, 0, 0], [0, -1, 0], 0.088, 0.095);
    b.paint(LIGHT).box(-0.054, -0.1, 0.02, 0.054, 0.14, 0.082);
    b.paint(PLATE, "metal").box(-0.048, -0.8, 0.03, 0.048, -0.14, 0.066);
    return b.data;
  }

  // Origin at the ankle, sole 0.07 below.
  function foot() {
    const b = new Builder();
    b.paint(BOOT).box(-0.052, -0.07, -0.075, 0.052, 0.03, 0.13);
    b.paint(PLATE).box(-0.045, -0.03, 0.06, 0.045, 0.012, 0.136);
    return b.data;
  }

  AT.botModels = { head, chest, hips, upperArm, foreArm, thigh, shin, foot };
})(globalThis);

const test = require("node:test");
const assert = require("node:assert");
for (const f of ["core/math", "core/sensitivity", "game/range", "features/recoil/weapons.data", "features/recoil/recoil.data", "features/recoil/stance.data", "features/recoil/recoil-model",
  "game/scene/gun-shapes", "game/scene/mesh", "game/scene/pose", "game/scene/models", "game/scene/bot-models", "game/scene/bot-rig", "game/scene/hand-models", "game/scene/viewmodel"]) require(`../src/${f}.js`);
const AT = globalThis.AT;
const DT = 1 / 60;
const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const finite = (m) => assert.ok([...m].every(Number.isFinite), "a matrix has a broken number");
const standing = (o = {}) => Object.assign({ x: 0, z: 5, feet: -1.6, height: 1.6 }, o);
const still = () => ({ eyeX: 0, eyeY: 0, eyeZ: 0, yaw: 0, pitch: 0 });
const IDS = Object.keys(AT.guns.SHAPES);

test("joints never stretch the bones, even out of reach", () => {
  for (const far of [0.05, 0.3, 0.5, 2]) {
    const { mid, end } = AT.pose.joint([0, 0, 0], [far, 0.1, 0], 0.27, 0.25, [0, -1, 0]);
    assert.ok(Math.abs(gap([0, 0, 0], mid) - 0.27) < 1e-6 && Math.abs(gap(mid, end) - 0.25) < 1e-6);
  }
});

test("the head you see stays on the hitbox whatever the body does", () => {
  const bot = standing({ looking: 180 }), rig = new AT.rig.Rig(bot);
  for (let i = 0; i < 300; i++) {
    bot.x += (i % 100 < 50 ? 5 : -5) * DT;
    if (i % 40 === 0) bot.shots = (bot.shots || 0) + 1;
    if (i % 55 === 0) bot.hits = (bot.hits || 0) + 1;
    if (i === 120) bot.throws = 1;
    if (i === 180) Object.assign(bot, { reloads: 1, reloadTime: 1 });
    bot.blind = i > 240;
    const pieces = rig.update(still(), DT).settle(bot.x, 0, bot.z);
    pieces.forEach(([, m]) => finite(m));
    const head = pieces.find(([name]) => name === "head")[1];
    assert.ok(gap([head[12], head[13], head[14]], [bot.x, 0, bot.z]) < 1e-6);
  }
});

test("feet stay above the ground and mostly under the body", () => {
  const bot = standing({ looking: 90, alert: false }), rig = new AT.rig.Rig(bot);
  for (let i = 0; i < 200; i++) {
    bot.x += 5 * DT;
    for (const [name, m] of rig.update(still(), DT).settle(bot.x, 0, bot.z)) if (name === "foot") {
      assert.ok(m[13] > -1.6 + 0.05, `foot at ${m[13]}`);
      assert.ok(Math.abs(m[12] - bot.x) < 0.7);
    }
  }
});

test("a bot that goes down ends on the ground, fades and is gone", () => {
  for (const push of [[1, 0, 0], [0, 0, 1], [-0.6, 0, -0.8]]) {
    const rig = new AT.rig.Rig(standing({ looking: 180 }));
    for (let i = 0; i < 20; i++) rig.update(still(), DT).settle(0, 0, 5);
    const body = rig.corpse(push), last = body.at(0.7, [0, 0, 5]);
    last.pieces.forEach(([, m]) => finite(m));
    assert.ok(last.pieces.find(([n]) => n === "head")[1][13] < -1.2, "head is down");
    assert.ok(body.at(1, [0, 0, 5]).fade < 0.3);
    assert.strictEqual(body.at(AT.rig.GONE, [0, 0, 5]), null);
  }
});

test("hands hold every gun, idle, firing and through a reload", () => {
  for (const id of IDS) {
    const hands = new AT.ViewModel(), range = still(), gun = { id };
    const check = () => {
      const p = hands.pose();
      [p.gun, p.right, p.left, p.mag].forEach((f) => ["x", "y", "z", "at"].forEach((k) => assert.ok(f[k].every(Number.isFinite), `${id} ${k}`)));
      for (const arm of p.arms) assert.ok(Math.abs(gap(arm.from, arm.mid) - 0.34) < 1e-6);
      return p;
    };
    for (let i = 0; i < 60; i++) hands.update(range, gun, DT), check();
    hands.shot(AT.recoil.find(id).category);
    for (let i = 0; i < 60; i++) hands.update(range, gun, DT), check();
    const home = check().left.at;
    let far = 0;
    for (let i = 1; i <= 100; i++) {
      hands.update(range, { id, reloading: true, reload: i / 100 }, DT);
      far = Math.max(far, gap(check().left.at, home));
    }
    assert.ok(far > 0.12, `${id}: the left hand reloads`);
    for (let i = 0; i < 90; i++) hands.update(range, gun, DT);
    assert.ok(gap(check().left.at, home) < 0.02, `${id}: the hand comes back`);
  }
});

test("every ability moves the left hand, then gives it back", () => {
  for (const id of ["smoke", "fire", "scan", "flash", "dash", "heal", "wall"]) {
    const hands = new AT.ViewModel(), range = still();
    for (let i = 0; i < 60; i++) hands.update(range, { id: "vandal" }, DT);
    range.act = { id };
    let open = 0;
    for (let i = 0; i < 80; i++) {
      hands.update(range, { id: "vandal" }, DT);
      open = Math.max(open, hands.pose().left.open);
    }
    assert.ok(open > 0.9, id);
    assert.strictEqual(hands.pose().left.mesh, "cupHand", id);
  }
});

test("moving parts never go missing: frame and pieces add up to the whole gun", () => {
  for (const id of IDS) {
    const size = (piece) => AT.models.gun(id, piece).length;
    const own = ["slide", "pump"].map(size).reduce((a, b) => a + b, 0) + (AT.guns.SHAPES[id].mag ? size("mag") : 0);
    assert.strictEqual(size("frame") + own, size("all"), id);
  }
});

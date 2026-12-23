const test = require("node:test");
const assert = require("node:assert");
globalThis.AT = {};
for (const f of ["core/math", "core/sensitivity", "game/range", "features/training/drills", "features/training/walker", "features/training/movement", "features/training/cover-run"]) require(`../src/${f}.js`);
const { math, Range, world, movement, drills, Walker, coverRun } = globalThis.AT;
const DT = 1 / 60;

function aim(r) {
  const b = r.bots[0];
  const y = world.headY(b);
  r.look((Math.atan2(b.x, b.z) / math.RAD - r.yaw) / r.degreesPerCount,
    (r.pitch - Math.atan2(y, Math.hypot(b.x, b.z)) / math.RAD) / r.degreesPerCount);
}

function play(id, brain) {
  const r = new Range(0.2);
  const d = drills.CATALOG[id].create(r, math.rng(5));
  const state = {};
  let now = 0;
  while (!d.done) {
    now += DT;
    d.update(DT, now);
    if (!d.done) brain(r, d, now, state);
  }
  return { r, d, s: d.summary() };
}

test("stopping takes a moment and shots on the move never count", () => {
  const r = new Range(0.2);
  const d = new movement.StrafeDrill(r, math.rng(1), 60);
  r.wish = 1;
  let now = 0;
  const run = (n) => { for (let i = 0; i < n; i++) d.update(DT, (now += DT)); };
  run(30);
  aim(r);
  assert.equal(d.shoot(now), null);
  assert.equal(d.summary().onMove, 1);
  r.wish = 0;
  run(3);
  assert.equal(d.steady, false);
  run(10);
  assert.equal(d.steady, true);
  aim(r);
  assert.equal(d.shoot(now), "head");
  aim(r);
  assert.equal(d.shoot(now), null, "must move before the next kill");
  assert.equal(d.heads, 1);
});

test("strafe drill rewards move, stop, shoot", () => {
  const { s, r } = play("strafe", (r, d, now, st) => {
    if (st.n !== d.heads) Object.assign(st, { n: d.heads, dir: r.eyeX > 0 ? -1 : 1 });
    if (!d.shifted) r.wish = st.dir;
    else {
      r.wish = 0;
      aim(r);
      if (d.steady) d.shoot(now);
    }
  });
  assert.ok(s.hits > 60, `${s.hits}`);
  assert.equal(s.onMove, 0);
  assert.ok(Math.abs(r.eyeX) <= 5);
});

test("wiggling on the spot does not count as moving", () => {
  const { s } = play("strafe", (r, d, now) => {
    r.wish = Math.floor(now * 10) % 3 === 0 ? 0 : Math.floor(now * 10) % 3 === 1 ? 1 : -1;
    aim(r);
    if (d.steady) d.shoot(now);
  });
  assert.ok(s.hits < 20, `${s.hits}`); // a real mover gets more than 60
});

test("peek: bot starts hidden, a good player lives, a camper dies", () => {
  const good = play("peek", (r, d, now, st) => {
    if (st.n !== d.heads + d.died) {
      st.n = d.heads + d.died;
      assert.equal(r.canSee(r.bots[0]), false, "new bot must be hidden");
      st.dir = r.eyeX > 0 ? -1 : 1;
    }
    if (!r.canSee(r.bots[0])) r.wish = st.dir;
    else {
      r.wish = 0;
      aim(r);
      if (d.steady && r.aimedAt(r.bots[0]) === "head") d.shoot(now);
    }
  });
  assert.ok(good.s.hits > 40, `${good.s.hits}`);
  assert.equal(good.s.died, 0);
  const camper = play("peek", (r) => { r.wish = 1; });
  assert.ok(camper.s.died >= 1);
  assert.equal(camper.s.hits, 0);
});

test("info: peek, hide, answer works and guessing does not", () => {
  const good = play("info", (r, d, now, st) => {
    const seen = r.bots.filter((b) => r.canSee(b)).length;
    if (st.bots !== r.bots) Object.assign(st, { bots: r.bots, max: 0, home: r.eyeX, back: false, dir: r.eyeX > 0 ? -1 : 1 });
    st.max = Math.max(st.max, seen);
    if (st.max === r.bots.length) st.back = true;
    r.wish = st.back ? -st.dir : st.dir;
    if (st.back && !seen) { r.wish = 0; d.answer(st.max); }
  });
  assert.ok(good.s.right > 20, JSON.stringify(good.s));
  assert.equal(good.s.wrong, 0);
  const lazy = play("info", (r, d) => d.answer(2));
  assert.equal(lazy.s.right + lazy.s.wrong, 0);
});

function walker(setUp) {
  const r = new Range(0.2);
  const w = new Walker(r);
  if (setUp) setUp(r, w);
  return { r, w, run: (n) => { for (let i = 0; i < n; i++) w.step(DT); } };
}

test("W follows the view, and diagonals are not faster", () => {
  const { r, w, run } = walker();
  r.wishAhead = 1;
  run(30);
  assert.ok(r.eyeZ > 2 && Math.abs(r.eyeX) < 1e-9);
  r.wish = 1;
  run(10);
  assert.ok(Math.abs(w.share - 1) < 0.01, `${w.share}`);
  const turned = walker((range) => { range.yaw = 90; range.wishAhead = 1; });
  turned.run(20);
  assert.ok(turned.r.eyeX > 1 && Math.abs(turned.r.eyeZ) < 1e-6);
});

test("walls stop the player from every side", () => {
  for (const [wall, wish, ahead] of [[{ x: 0, z: 2 }, 0, 1], [{ x: 0, z: -1 }, 0, -1], [{ x: 2.5, z: 0 }, 1, 0], [{ x: -2.5, z: 0.1 }, -1, 0]]) {
    const { r, run } = walker((range) => { range.walls = [Object.assign({ half: 1, top: 1 }, wall)]; });
    Object.assign(r, { wish, wishAhead: ahead });
    run(120);
    const w = r.walls[0];
    assert.equal(Math.sign(w.x), Math.sign(wall.x));
    assert.equal(Math.sign(w.z), Math.sign(wall.z));
    assert.ok(Math.hypot(r.eyeX, r.eyeZ) > 0.3 && Math.hypot(r.eyeX, r.eyeZ) < 1.8);
  }
});

test("jumping lifts the eye, lands again, and is never accurate", () => {
  const { r, w, run } = walker();
  r.wantJump = true;
  let top = 0, frames = 0;
  do { run(1); top = Math.max(top, r.eyeY); frames++; assert.equal(w.steady, false); } while (w.airborne);
  assert.ok(top > 0.9 && top < 1.1, `${top}`);
  assert.ok(frames * DT > 0.65 && frames * DT < 0.85, `${frames}`);
  assert.equal(r.eyeY, 0);
  run(15);
  assert.equal(w.steady, true);
});

test("crouching slows down and hides behind a low wall", () => {
  const { r, w, run } = walker((range) => {
    range.walls = [{ x: 0, z: 0.8, half: 1, top: -0.35 }];
    range.bots = [world.makeBot(0, 14)];
  });
  assert.equal(r.canSee(r.bots[0]), true);
  r.wantDuck = true;
  run(15);
  assert.equal(r.canSee(r.bots[0]), false);
  r.walls = [];
  r.wish = 1;
  run(60);
  assert.ok(Math.abs(w.share - 0.4) < 0.01, `${w.share}`);
});

test("aiming still lines up after walking, crouching and jumping", () => {
  const { r, run } = walker((range) => { range.bots = [world.makeBot(5, 12)]; });
  Object.assign(r, { wish: 1, wishAhead: 1, wantDuck: true });
  run(40);
  const look = () => {
    const b = r.bots[0];
    r.yaw = Math.atan2(b.x, b.z) / math.RAD;
    r.pitch = Math.atan2(world.headY(b) - r.eyeY, Math.hypot(b.x, b.z)) / math.RAD;
  };
  look();
  assert.equal(r.aimedAt(r.bots[0]), "head");
  Object.assign(r, { wantDuck: false, wantJump: true });
  run(20);
  look();
  assert.ok(r.eyeY > 0.5);
  assert.equal(r.trace(0, 0).zone, "head");
});

test("cover run: reach the spot, shoot, repeat; standing still gets you shot", () => {
  const good = play("cover", (r, d) => {
    const { goal } = r;
    const b = r.bots[0];
    Object.assign(r, { wish: 0, wishAhead: 0, wantDuck: false });
    aim(r);
    if (d.there) {
      if (r.canSee(b)) { if (d.steady) d.shoot(d.time); return; }
      r.wish = goal.x > -1.6 ? 1 : 0;
      return;
    }
    // Walk to the goal, stepping around any wall straight ahead.
    const a = r.yaw * math.RAD;
    const block = r.walls.find((w) => w.z * Math.sign(goal.z) > 0 && Math.abs(w.z) < Math.min(1, Math.abs(goal.z)) && Math.abs(w.x) < w.half + 0.35);
    const dx = block ? (block.x > 0 ? -1 : 1) : goal.x, dz = block ? 0 : goal.z;
    const n = Math.hypot(dx, dz) || 1;
    r.wish = (Math.cos(a) * dx - Math.sin(a) * dz) / n;
    r.wishAhead = (Math.sin(a) * dx + Math.cos(a) * dz) / n;
  });
  assert.ok(good.s.hits > 10, JSON.stringify(good.s));
  const still = play("cover", (r) => { r.wantDuck = false; r.wishAhead = -1; });
  assert.equal(still.s.hits, 0);
  assert.ok(coverRun.SPOTS.length >= 5);
});

test("jump peek: bots hide until you jump, then the count can be answered", () => {
  const good = play("jump", (r, d, now, st) => {
    const seen = r.bots.filter((b) => r.canSee(b)).length;
    if (st.bots !== r.bots) Object.assign(st, { bots: r.bots, max: 0 });
    if (r.eyeY === 0) assert.equal(seen, 0, "hidden from the ground");
    st.max = Math.max(st.max, seen);
    if (r.eyeY === 0 && st.max) d.answer(st.max);
    else r.wantJump = true;
  });
  assert.ok(good.s.right > 20, JSON.stringify(good.s));
  assert.equal(good.s.wrong + good.s.died, 0, JSON.stringify(good.s));
});

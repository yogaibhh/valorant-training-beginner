const test = require("node:test");
const assert = require("node:assert");
globalThis.AT = {};
for (const f of ["core/math", "core/sensitivity", "game/range", "features/training/drills", "features/training/movement"]) require(`../src/${f}.js`);
const { math, Range, world, movement, drills } = globalThis.AT;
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
  assert.ok(s.hits <= 10, `${s.hits}`);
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

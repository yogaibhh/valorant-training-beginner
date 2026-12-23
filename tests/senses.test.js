const test = require("node:test");
const assert = require("node:assert");
globalThis.AT = {};
for (const f of ["core/math", "core/sensitivity", "game/level", "game/nav", "game/hearing", "game/range", "features/maps/dermaga.data", "features/maps/lereng.data", "features/training/walker",
  "features/training/drills", "features/training/movement", "features/training/listen", "features/maps/preaim"]) require(`../src/${f}.js`);
const { AT } = globalThis;
const { Range, math, world, preaim, listen, drills } = AT;
const DT = 1 / 60, { RAD } = math;

// Walks to the marker, stops for a bot and shoots it. `pitch`: where the crosshair rests.
function walkRun(map, seed, pitch, reacts = true) {
  const range = new Range(0.2);
  range.level = AT.level(map);
  const d = drills.CATALOG.preaim.create(range, math.rng(seed));
  let now = 0, sawAt = null, early = 0;
  while (!d.done && now < 90) {
    now += DT;
    const had = range.bots[0];
    range.wishAhead = 0;
    if (d.sight && reacts) {
      if (sawAt === null) sawAt = now;
      if (now - sawAt > 0.5 && d.steady) {
        const b = range.bots[0];
        range.yaw = Math.atan2(b.x, b.z) / RAD;
        range.pitch = Math.atan2(world.headY(b) - range.eyeY, Math.hypot(b.x, b.z)) / RAD;
        d.shoot(now);
      }
    } else {
      sawAt = null;
      range.yaw = Math.atan2(range.goal.x, range.goal.z) / RAD;
      range.pitch = pitch;
      range.wishAhead = 1;
    }
    d.update(DT, now);
    if (range.bots[0] && range.bots[0] !== had && range.canSee(range.bots[0])) early++;
  }
  return { s: d.summary(), early, routes: d.turnNo, range };
}

for (const map of ["dermaga", "lereng"]) test(`pre-aim on ${map}: bots wait out of sight and come into view on the way`, () => {
  for (let seed = 1; seed <= 4; seed++) {
    const { s, early, routes } = walkRun(map, seed, 0);
    assert.equal(early, 0, "no bot appears out of thin air");
    assert.ok(s.seen >= 8, `${s.seen} bots seen`);
    assert.ok(s.hits >= s.seen - 2, `${s.hits} of ${s.seen} shot`);
    assert.ok(routes >= 1, "gets to the end of a route");
    assert.ok(s.off >= 0 && s.off < 70 && Number.isFinite(s.height));
  }
});

test("pre-aim notices a crosshair on the ground, and bots shoot back", () => {
  const low = walkRun("dermaga", 5, -14).s, level = walkRun("dermaga", 5, 0).s;
  assert.ok(low.height < -8 && Math.abs(level.height) < 3, `${low.height} ${level.height}`);
  assert.ok(low.off > level.off);
  assert.match(drills.CATALOG.preaim.advice(low), /too low/);
  const frozen = walkRun("dermaga", 5, 0, false).s;
  assert.ok(frozen.died > 0);
  assert.equal(drills.CATALOG.preaim.value({ seen: 2, off: 3 }), null);
});

function listenRun(seed, guess) {
  const range = new Range(0.2), d = drills.CATALOG.listen.create(range, math.rng(seed));
  let now = 0, steps = 0, leaked = 0;
  const bearings = [];
  while (!d.done && now < 200) {
    now += DT;
    d.update(DT, now);
    if (d.runner && range.bots.length) leaked++;
    for (const n of d.noises.splice(0)) if (n.name === "step") {
      steps++;
      const b = Math.atan2(n.place.x, n.place.z) / RAD;
      if (d.runner && now - d.runner.since > 0.8) {
        bearings.push(((b - range.yaw + 540) % 360) - 180);
        const to = guess(b);
        if (to !== null) { range.yaw = to; d.shoot(now); }
      }
    }
  }
  return { s: d.summary(), steps, leaked, bearings };
}

test("listening: the runner stays hidden, comes from everywhere, and is scored by angle", () => {
  const good = listenRun(1, (b) => b + 6);
  assert.equal(good.leaked, 0);
  assert.equal(good.s.hits, listen.ROUNDS);
  assert.ok(Math.abs(good.s.off - 6) < 3);
  assert.ok(good.bearings.some((b) => Math.abs(b) > 120) && good.bearings.some((b) => Math.abs(b) < 60));
  const swapped = listenRun(2, (b) => b + 180).s;
  assert.equal(swapped.hits, 0);
  assert.equal(swapped.swaps, listen.ROUNDS);
  const deaf = listenRun(3, () => null);
  assert.equal(deaf.s.late, listen.ROUNDS);
  assert.ok(deaf.steps > listen.ROUNDS * 6, "enough steps to follow");
});

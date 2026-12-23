// node --test tests/
const test = require("node:test");
const assert = require("node:assert");
for (const f of ["core/math", "core/sensitivity", "game/range", "features/training/drills", "features/sensitivity-finder/finder"]) {
  require(`../src/${f}.js`);
}
const { math, sensitivity, Range, world, drills, finder } = globalThis.AT;
const near = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol, `${a} is not within ${tol} of ${b}`);

function aimAtHead(range, bot) {
  const y = world.headY(bot);
  const yaw = Math.atan2(bot.x, bot.z) / math.RAD;
  const pitch = Math.atan2(y, Math.hypot(bot.x, bot.z)) / math.RAD;
  range.look((yaw - range.yaw) / range.degreesPerCount, -(pitch - range.pitch) / range.degreesPerCount);
}

test("turning matches Valorant: 360 degrees at the expected counts", () => {
  const r = new Range(0.201);
  r.look(360 / (0.07 * 0.201), 0);
  near(r.yaw, 360, 1e-6);
  near(sensitivity.cmPer360(0.201, 1600), 40.6, 0.1);
  near(sensitivity.cmPer360(sensitivity.sensForCm(45, 800), 800), 45, 1e-9);
});

test("DPI from a 10 cm slide", () => {
  assert.equal(sensitivity.dpiFromSlide(6299 * 1.01, 10), 1600);
  assert.equal(sensitivity.dpiFromSlide(3150, 10), 800);
});

test("head, body, miss and wall", () => {
  const r = new Range(0.2);
  const bot = world.makeBot(20, 10);
  assert.equal(r.aimedAt(bot), null);
  aimAtHead(r, bot);
  assert.equal(r.aimedAt(bot), "head");
  r.look(0, 4 / r.degreesPerCount);
  assert.equal(r.aimedAt(bot), "body");
  const w = new Range(0.2);
  w.walls = [{ x: 0, z: 9, half: 1.1, top: 1.2 }];
  assert.equal(w.aimedAt(world.makeBot(0, 10.5)), null);
});

test("every drill can be finished by a perfect player", () => {
  for (const id of ["micro", "flick", "hold", "track"]) {
    const r = new Range(0.2);
    const d = drills.CATALOG[id].create(r, math.rng(7));
    let now = 0;
    while (!d.done && now < 100) {
      now += 1 / 60;
      d.update(1 / 60, now);
      const bot = r.bots[0];
      if (bot && !d.done) {
        aimAtHead(r, bot);
        if (id !== "track" && r.aimedAt(bot) === "head" && Math.floor(now * 60) % 20 === 0) d.shoot(now);
      }
    }
    assert.ok(d.done, id);
    const s = d.summary();
    const v = drills.CATALOG[id].value(s);
    assert.ok(Number.isFinite(v), `${id} ${v}`);
    if (id === "track") assert.equal(v, 100);
    else assert.equal(s.accuracy, 1);
  }
});

test("finder plan is balanced and sets have the right length", () => {
  const sets = finder.plan(0.2, math.rng(3));
  assert.equal(sets.length, 16);
  for (let l = 0; l < 5; l++) assert.equal(sets.filter((s) => !s.warmup && s.level === l).length, 3);
  const r = new Range(0.2);
  const d = finder.createSet(r, math.rng(1));
  let now = 0;
  while (!d.done) { now += 0.3; aimAtHead(r, r.bots[0]); d.shoot(now); }
  assert.equal(d.log.length, 10);
  assert.ok(d.log.every((l) => l.angle > 2 && l.width > 0));
});

// A made-up player: fastest at `best` (as a multiple), slower by `effect` away from it.
function simulate(best, effect, seed, runs = 1) {
  const rand = math.rng(seed);
  const normal = () => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
  let rows = [];
  for (let run = 0; run < runs; run++) {
    const sets = finder.plan(0.2, rand).map((set, i) => {
      const away = Math.log(finder.MULTIPLIERS[set.level] / best);
      const slow = (1 + effect * away * away) * (1.15 - 0.01 * i); // also warms up over time
      const log = Array.from({ length: 10 }, () => {
        const angle = 5 + rand() * 30;
        const width = 1.3;
        const time = (0.25 + 0.16 * Math.log2(angle / width + 1)) * slow * Math.exp(0.22 * normal());
        return { angle, width, time, misses: rand() < 0.2 ? 1 : 0 };
      });
      return { ...set, log };
    });
    rows = rows.concat(finder.samples(sets));
  }
  return finder.analyse(rows, 0.2);
}

test("finder recovers a known best sensitivity", () => {
  for (const best of [0.75, 1, 1.35]) {
    const ratios = Array.from({ length: 40 }, (_, i) => simulate(best, 1.2, i + 1).recommended / 0.2 / best);
    near(math.median(ratios), 1, 0.08);
    assert.ok(ratios.filter((x) => x > 0.8 && x < 1.25).length >= 34, `best ${best}: ${ratios.map((x) => x.toFixed(2))}`);
  }
});

test("finder rarely tells a player with no preference to change", () => {
  const verdicts = Array.from({ length: 100 }, (_, i) => simulate(1, 0, i + 1).verdict);
  const changes = verdicts.filter((v) => v === "change").length;
  assert.ok(changes <= 25, `changed ${changes} of 100`);
});

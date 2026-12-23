const test = require("node:test");
const assert = require("node:assert");
globalThis.AT = {};
for (const f of ["core/math", "core/sensitivity", "game/range", "features/training/drills", "features/training/walker", "features/training/movement", "features/training/counter-strafe", "features/training/flash", "features/recoil/weapons.data", "features/recoil/recoil.data", "features/recoil/stance.data", "features/recoil/recoil-model", "features/recoil/recoil-drills", "features/recoil/transfer-drill", "features/recap/reasons", "features/recap/black-box", "features/duel/fight-drill", "features/duel/duel", "features/warmup/plan"]) require(`../src/${f}.js`);
const { math, Range, world, recoil, duel, warmup, drills, movement, counterStrafe, flash, transfer } = globalThis.AT;
const DT = 1 / 60;

// Steps out, stops, waits a human moment, then taps at the head.
function play(level, { runAndGun = false, hide = false, delay = 0.45, gun = "vandal", seed = 5 } = {}) {
  const r = new Range(0.2);
  const rand = math.rng(seed);
  const d = new duel.DuelDrill(r, rand, recoil.find(gun), level);
  let now = 0, seen = 0, steps = 0;
  while (!d.done && steps++ < 60 * 400) {
    now += DT;
    const b = r.bots[0];
    const visible = b && r.canSee(b);
    r.wish = hide ? 0 : runAndGun ? (Math.floor(now * 1.5) % 2 ? 1 : -1) : !visible && r.eyeX < 1.6 ? 1 : 0;
    d.update(DT, now);
    seen = visible ? seen + DT : 0;
    if (!r.bots[0] || seen < delay) { d.release(); continue; }
    const t = r.bots[0];
    const yaw = Math.atan2(t.x, t.z) / math.RAD;
    const pitch = Math.atan2(world.headY(t), Math.hypot(t.x, t.z)) / math.RAD;
    const wobble = () => (rand() - 0.5) * 1.2;
    r.look((yaw + wobble() - r.viewYaw) / r.degreesPerCount, (r.viewPitch - pitch - wobble()) / r.degreesPerCount);
    if (d.gun.steady) d.press(now);
    d.release();
  }
  assert.ok(d.done, "duel ends");
  return d.summary();
}
const wins = (level, o) => [1, 2, 3, 4].reduce((n, seed) => n + play(level, Object.assign({ seed }, o)).wins, 0) / 4;

test("a careful player beats level 1 and level 10 is harder", () => {
  const easy = wins(1), hard = wins(10, { delay: 0.6 }), slowEasy = wins(1, { delay: 0.6 });
  assert.ok(easy >= 9, `easy ${easy}`);
  assert.ok(hard < slowEasy - 2, `hard ${hard} slowEasy ${slowEasy}`);
});

test("running while shooting loses more duels", () => {
  const still = wins(4), run = wins(4, { runAndGun: true });
  assert.ok(run < still - 2, `run ${run} still ${still}`);
  assert.ok(play(4, { runAndGun: true }).onMove > 0.4);
});

test("hiding forever wins nothing", () => assert.equal(play(1, { hide: true }).wins, 0));

test("every gun can finish a set of duels", () => {
  for (const w of recoil.WEAPONS) {
    const s = play(2, { gun: w.id });
    assert.ok(s.wins >= 0 && duel.advice(s), w.id);
  }
});

test("levels move up, down and stay inside 1 to 10", () => {
  assert.deepEqual([duel.nextLevel(3, 9), duel.nextLevel(3, 6), duel.nextLevel(3, 4), duel.nextLevel(1, 0), duel.nextLevel(10, 12)], [4, 3, 2, 1, 10]);
});

test("warm-up plan rotates the varied drill and picks one focus", () => {
  assert.equal(warmup.variedDrill({}), "peek");
  assert.equal(warmup.variedDrill({ peek: [{ at: 9 }], hold: [{ at: 5 }], track: [{ at: 7 }], info: [{ at: 8 }], counter: [{ at: 6 }], flash: [{ at: 6 }], cover: [{ at: 6 }], jump: [{ at: 6 }], preaim: [{ at: 6 }], listen: [{ at: 6 }] }), "hold");
  assert.equal(warmup.plan({}, "phantom").length, 8);
  const day = (n) => warmup.mapRounds(new Date(2026, 0, n, 12));
  assert.notEqual(day(1)[0], day(2)[0]);
  assert.ok(day(1)[1] === "retake" && day(2)[1] === "retake", "a defuse every day");
  const map = { onMove: 0, wins: 1, rounds: 2, lost: { exploded: 1 }, abilities: 1, crossfires: 0 };
  assert.match(warmup.focus({ map }), /7 seconds/);
  assert.match(warmup.focus({ map: { ...map, lost: {}, abilities: 0 } }), /ability/);
  assert.match(warmup.focus({ strafe: { onMove: 0.5 } }), /Stop first/);
  assert.match(warmup.focus({ duel: { onMove: 0, landed: 0.5, headshots: 0.1, wins: 8 } }), /head height/);
  assert.ok(warmup.focus({}));
  assert.equal(warmup.compare(10, [10], 1), null);
  assert.equal(warmup.compare(300, [400, 400], -1).trend, "up");
});

test("letting go stops slower than tapping the other way", () => {
  const stop = (wish) => {
    const r = new Range(0.2);
    const w = new globalThis.AT.Walker(r);
    r.wish = 1;
    for (let i = 0; i < 60; i++) w.step(1 / 240);
    r.wish = wish;
    let t = 0;
    while (!w.steady) { w.step(1 / 240); t += 1 / 240; }
    return t;
  };
  assert.ok(Math.abs(stop(-1) - 0.1) < 0.015, `counter ${stop(-1)}`);
  assert.ok(stop(0) > stop(-1) + 0.03, `release ${stop(0)}`);
});

function aimAt(r, bot, low = 0) {
  const yaw = Math.atan2(bot.x, bot.z) / math.RAD;
  const pitch = Math.atan2(world.headY(bot) - low, Math.hypot(bot.x, bot.z)) / math.RAD;
  r.look((yaw - r.viewYaw) / r.degreesPerCount, (r.viewPitch - pitch) / r.degreesPerCount);
}

test("stop drill rewards stopping first and catches early shots", () => {
  const run = (wait) => {
    const r = new Range(0.2);
    const d = drills.CATALOG.counter.create(r, math.rng(3));
    let since = 0, dir = 1;
    for (let now = DT; !d.done; now += DT) {
      since += DT;
      r.wish = since < 0.4 ? dir : since < 0.47 ? -dir : 0;
      d.update(DT, now);
      if (since > 0.4 + wait && r.bots[0]) { aimAt(r, r.bots[0]); d.shoot(now); since = 0; dir = -dir; }
    }
    return d.summary();
  };
  const good = run(0.2), early = run(0.02), late = run(0.7);
  assert.ok(good.hits > 40 && good.early === 0, JSON.stringify(good));
  assert.ok(early.early > 40 && early.hits === 0, JSON.stringify(early));
  assert.ok(late.late > 20 && late.hits === 0, JSON.stringify(late));
});

test("flash drill: turning away works, staring does not", () => {
  const run = (turn) => {
    const r = new Range(0.2);
    const d = drills.CATALOG.flash.create(r, math.rng(3));
    for (let now = DT, n = 0; !d.done && n < 9000; now += DT, n++) {
      d.update(DT, now);
      if (r.orb && turn) r.yaw = 120;
      if (r.bots[0] && now - d.popped > 0.5) { aimAt(r, r.bots[0]); d.shoot(now); }
    }
    assert.ok(d.done);
    return d.summary();
  };
  assert.equal(run(true).hits, flash.FLASHES);
  assert.equal(run(false).hits, 0);
});

test("transfer drill: moving to the next bot beats staying put", () => {
  const run = (id, follow) => {
    const r = new Range(0.2);
    const d = new transfer.TransferDrill(r, math.rng(3), recoil.find(id));
    for (let now = DT, n = 0; !d.done && n < 9000; now += DT, n++) {
      d.update(DT, now);
      if (d.done || !r.bots.length || d.emptyAt !== null) continue;
      if (follow || d.downThisRound === 0) aimAt(r, r.bots[0], 0.3);
      if (!d.held) d.press(now);
    }
    assert.ok(d.done);
    return d.summary().kills;
  };
  for (const id of ["vandal", "phantom", "spectre"]) assert.ok(run(id, true) >= 14 && run(id, false) <= 8, `${id} ${run(id, true)} ${run(id, false)}`);
});

test("losing a duel names one mistake and shows the bot's view", () => {
  const r = new Range(0.2);
  const d = new duel.DuelDrill(r, math.rng(4), recoil.find("vandal"), 8);
  let now = 0;
  while (!d.replay && now < 60) {
    now += DT;
    r.wish = now < 0.35 ? 1 : 0; // step out and stand there
    d.update(DT, now);
  }
  const { replay } = d, { me, others } = replay.frames.at(-1), bot = others.get(replay.killer.bot);
  assert.ok(replay, "the bot wins");
  assert.equal(d.deaths[0].why, replay.reason.id);
  assert.ok(me.x > 0.7, "you stood beside your cover");
  assert.ok(bot.z > 9, "the bot is across the yard, not next to you");
  replay.seek(now + 2); // the playback has reached the end
  assert.equal(replay.range.level, null);
  assert.equal(replay.range.walls.length, 2);
  assert.ok(Math.abs(replay.range.walls[0].z + replay.range.eyeZ - 3) < 1e-9, "walls stay where they were");
  assert.ok(replay.range.canSee(replay.you), "it could see you at the end");
  d.skip(now + 1);
  d.update(DT, now + 1.01);
  assert.ok(d.round === 2 && d.replay === null, "a click starts the next duel");
  assert.equal(d.summary().deaths.length, 1);
});

test("yard panels block sight only where they stand", () => {
  const level = globalThis.AT.yardLevel([{ x: 1, z: 5, half: 0.7, top: 1.2 }]);
  const clear = (x, h = 1.6) => level.ray({ x, y: h, z: 0 }, { x: 0, y: 0, z: 10 }) >= 1;
  assert.deepEqual([clear(1), clear(0.4), clear(0.2), clear(1.8)], [false, false, true, true]);
  assert.ok(clear(1, 3), "over the top");
  assert.ok(level.ray({ x: 1, y: 1.6, z: 0 }, { x: 0, y: 0, z: 4 }) >= 1, "stops in front of it");
  assert.ok(level.ray({ x: 1, y: 1.6, z: 10 }, { x: 0, y: 0, z: -10 }) < 1, "from the other side too");
});

const test = require("node:test");
const assert = require("node:assert");
const { checkMap, play, average } = require("./helpers/map-player.js");
const { Range, Walker, level: levelOf, world, math, site: siteMode, recoil, kits, Spike } = globalThis.AT;
const map = levelOf("dermaga");
const { sites } = map.data;
const DT = 1 / 60;

checkMap("dermaga");

test("buildings block sight, doors and lanes do not", () => {
  const see = (ax, az, bx, bz, ay = 1.6, by = 1.6) => {
    const d = { x: bx - ax, y: by - ay, z: bz - az }, n = Math.hypot(d.x, d.y, d.z);
    return map.ray({ x: ax, y: ay, z: az }, { x: d.x / n, y: d.y / n, z: d.z / n }) >= n;
  };
  assert.equal(see(-20, 16, -20, 34), true, "A main looks into the site");
  assert.equal(see(-20, 16, 16, 34), false);
  assert.equal(see(-24.4, 38.6, -20, 31, 3.8, 1.6), true, "heaven sees the A choke");
  assert.equal(see(-24.4, 38.6, -20, 31, 2.2 + 1.15, 1.6), false, "crouching on heaven hides you");
  assert.equal(see(16, 20, 16, 34), true, "B main looks into the site under its roof");
});

test("the player climbs the stairs, walks off the edge and falls", () => {
  const r = new Range(0.2);
  r.level = map;
  const w = new Walker(r);
  w.placeAt(-27, 29.6 + 1, 0);
  r.wishAhead = 1;
  const run = (n) => { for (let i = 0; i < n; i++) w.step(1 / 60); };
  run(100);
  assert.ok(Math.abs(w.feet - 2.2) < 0.01, `feet ${w.feet} at ${r.eyeX.toFixed(1)},${r.eyeZ.toFixed(1)}`);
  assert.equal(w.airborne, false);
  w.placeAt(-22, 40, 0.0);
  w.placeAt(-24.5, 41, 2.2);
  r.yaw = 180;
  run(300);
  assert.ok(w.feet > 2, "the rail keeps you up");
  w.placeAt(-26.6, 33.4, 1.1);
  r.yaw = 90;
  run(40);
  assert.equal(w.feet, 0, "off the side of the stairs");
});

test("bullets stop at map walls and hit bots on heaven", () => {
  const r = new Range(0.2);
  r.level = map;
  const w = new Walker(r);
  w.placeAt(-20, 31, 0);
  const bot = { x: -24.4 - r.eyeX, z: 38.6 - r.eyeZ, feet: world.FLOOR + 2.2, crate: 0, height: 1.6 };
  r.bots = [bot];
  r.yaw = Math.atan2(bot.x, bot.z) / math.RAD;
  r.pitch = Math.atan2(world.headY(bot) - r.eyeY, Math.hypot(bot.x, bot.z)) / math.RAD;
  assert.equal(r.canSee(bot), true);
  assert.equal(r.trace(0, 0).zone, "head");
  w.placeAt(-20, 16, 0);
  bot.x = -10 - r.eyeX;
  bot.z = 33 - r.eyeZ;
  assert.equal(r.canSee(bot), false);
});

// ---- the two modes ----
test("a careful player wins attack rounds, and higher levels are harder", () => {
  const easy = average("attack", 1), hard = average("attack", 10);
  console.log(`attack wins of 6: level 1 ${easy.toFixed(1)}, level 10 ${hard.toFixed(1)}`);
  assert.ok(easy >= 4 && hard < easy - 1, `easy ${easy} hard ${hard}`);
});

test("defending: standing guard works on level 1, doing nothing loses", () => {
  const easy = average("defend", 1), idle = average("defend", 1, { idle: true });
  console.log(`defend wins of 6: level 1 ${easy.toFixed(1)}, idle ${idle.toFixed(1)}`);
  assert.ok(easy >= 2.5, `easy ${easy}`);
  assert.equal(idle, 0);
});

test("results explain what went wrong and levels stay inside 1 to 10", () => {
  const s = play("attack", 10, { seed: 3, idle: true });
  assert.equal(s.wins, 0);
  assert.ok(siteMode.advice(s));
  const base = { lost: {}, abilities: 1, deaths: [], crossfires: 0, worst: null, onMove: 0, headshots: 0.5, wins: 3, mode: "attack" };
  assert.match(siteMode.advice({ ...base, crossfires: 3 }), /one new angle/);
  assert.match(siteMode.advice({ ...base, worst: { place: "Heaven", times: 2 } }), /Heaven got you 2/);
  assert.match(siteMode.advice({ ...base, lost: { exploded: 2 } }), /7 seconds/);
  assert.deepEqual([siteMode.nextLevel(1, 0), siteMode.nextLevel(3, 5), siteMode.nextLevel(10, 6), siteMode.nextLevel(3, 3)], [1, 4, 10, 3]);
});

test("retake: possible on level 1, impossible by waiting", () => {
  const easy = average("retake", 1), idle = play("retake", 1, { idle: true });
  console.log(`retake wins of 6: level 1 ${easy.toFixed(1)}`);
  assert.ok(easy >= 2.5, `easy ${easy}`);
  assert.equal(idle.wins, 0);
  assert.ok(idle.lost.exploded >= 4, `exploded ${idle.lost.exploded}`);
});

test("a dropped defuse keeps the first half", () => {
  const s = new Spike(0, 0, 0);
  s.defuse(2); s.letGo();
  assert.equal(s.defused, 0);
  s.defuse(4); s.letGo();
  assert.equal(s.defused, 3.5);
  assert.equal(s.defuse(3.6), true);
});

// A quiet round on A with one bot, for trying abilities.
function stageFor(kit, spot, me, yaw, pitch = 0) {
  const r = new Range(0.2);
  const d = new siteMode.SiteDrill(r, math.rng(2), recoil.find("vandal"), 1, "attack", "dermaga", kits.find(kit));
  d.reaction = 99;
  d.siteName = "A"; d.site = sites.A;
  d.enemies = [d._bot(...spot)];
  d.walker.placeAt(...me, 0);
  Object.assign(r, { yaw, pitch });
  d._sync();
  let now = 0;
  const run = (seconds) => { for (let t = 0; t < seconds; t += DT) d.update(DT, (now += DT)); };
  run(0.05);
  return { r, d, run, use: (slot) => d.ability(slot, now), e: d.enemies[0] };
}

test("smoke blocks sight, then clears", () => {
  const s = stageFor("controller", [-20, 38, 0], [-18, 31], -16, -14);
  assert.equal(s.r.canSee(s.e.bot), true);
  assert.equal(s.use(0), true);
  s.run(1);
  assert.equal(s.d.belt.smokes.length, 1);
  assert.equal(s.r.canSee(s.e.bot), false);
  s.run(14.5);
  assert.equal(s.r.canSee(s.e.bot), true);
  s.use(0); s.run(1);
  assert.equal(s.use(0), false, "two smokes only");
});

test("fire hurts and can finish a bot", () => {
  const s = stageFor("controller", [-17.8, 35.9, 0], [-17.5, 31.9], -4, -21);
  s.use(1);
  s.run(1.2);
  assert.ok(s.d.belt.fires.length === 1 && s.e.hp < 150, `hp ${s.e.hp}`);
  s.e.hp = 1;
  s.e.path = [];
  s.run(0.3);
  assert.equal(s.d.kills, 1);
});

test("flash blinds bots that face it, and you if you stare at it", () => {
  const s = stageFor("duelist", [-20.2, 39.5, 0], [-18.4, 27], -8);
  s.use(0);
  s.run(0.3);
  s.r.yaw = 150;
  s.run(0.4);
  assert.ok(s.e.blindUntil > s.d.time + 1 && s.r.blind === 0);
  s.r.yaw = -8;
  s.use(0); s.run(0.7);
  assert.ok(s.r.blind > 0.8);
});

test("scan shows a bot behind a wall", () => {
  const s = stageFor("initiator", [-14.8, 40.7, 0], [-18, 31], 10, -5);
  assert.equal(s.r.canSee(s.e.bot), false);
  assert.equal(s.d.spotted.length, 0);
  s.use(0); s.run(0.7);
  assert.equal(s.d.spotted.length, 1);
  assert.equal(s.e.bot.revealed, true);
  s.run(3.2);
  assert.equal(s.d.spotted.length, 0);
});

test("dash moves about five metres, stops at walls; heal and barricade work", () => {
  const s = stageFor("duelist", [-9.2, 38.6, 0], [-20, 20], 0);
  const from = s.r.eyeZ;
  s.use(1); s.run(0.6);
  assert.ok(s.r.eyeZ - from > 4 && s.r.eyeZ - from < 7, `${s.r.eyeZ - from}`);
  const h = stageFor("sentinel", [-9.2, 38.6, 0], [-20, 28], 0);
  assert.equal(h.use(1), false, "full health");
  h.d.hp = 30;
  h.use(1); h.run(3.2);
  assert.ok(Math.abs(h.d.hp - 90) < 1, `hp ${h.d.hp}`);
  assert.equal(h.use(0), true);
  h.r.wishAhead = 1; h.run(1);
  assert.ok(h.r.eyeZ < 29.7, `walked to ${h.r.eyeZ}`);
  const b = h.e;
  b.x = -20; b.z = 33; b.send(-20, 24, "hold"); h.run(3);
  assert.ok(b.z > 29.5, "held up");
  h.r.wishAhead = 0; h.d.walker.placeAt(-20, 14, 0); h.run(5.5);
  assert.equal(map.extra.length, 0, "broken down");
});

test("every role finishes every mode at any level while using abilities", () => {
  let spent = 0;
  for (const [i, kit] of kits.KITS.entries()) for (const mode of ["attack", "defend", "retake"]) {
    const s = play(mode, 3 + i * 2, { kit: kit.id, use: true, seed: i + 1, watch: (d, r) => assert.ok(map.isFloor(r.eyeX, r.eyeZ) && d.hp <= 150 && Number.isFinite(d.hp)) });
    spent += s.abilities;
    assert.ok(siteMode.advice(s));
  }
  assert.ok(spent > 2, `spent ${spent}`);
  assert.equal(map.extra.length, 0, "no barricade left behind");
});

test("the warm-up plays one round of each mode in a row", () => {
  for (const modes of [["attack", "retake"], ["defend", "retake"]]) for (let seed = 1; seed < 5; seed++) {
    const s = play(modes, 2, { seed, use: true });
    assert.equal(s.mode, "mixed");
    assert.equal(s.rounds, 2);
    assert.equal(s.wins + s.deaths.length, 2);
    assert.ok(siteMode.advice(s));
  }
  assert.equal(play("defend", 2, { seed: 3 }).mode, "defend");
});

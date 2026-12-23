const test = require("node:test");
const assert = require("node:assert");
globalThis.AT = {};
for (const f of ["core/math", "core/sensitivity", "game/level", "game/nav", "game/range", "features/maps/dermaga.data", "features/training/walker"]) require(`../src/${f}.js`);
const { Range, Walker, level: levelOf, mapData, world, math } = globalThis.AT;
const map = levelOf("dermaga");
const { sites, attackers, callouts, grid } = mapData.dermaga;
const R = 0.3;
const free = (x, z, feet = 0) => map.isFloor(x, z) && map.canMove(1e3, 1e3, x, z, feet, R);

// Every spot reachable on foot from the attackers, on a half metre grid.
function flood() {
  const S = 0.25, key = (x, z) => `${x},${z}`;
  const seen = new Map([[key(attackers.x, attackers.z), 0]]);
  const queue = [[attackers.x, attackers.z, 0]];
  while (queue.length) {
    const [x, z, feet] = queue.pop();
    for (const [dx, dz] of [[S, 0], [-S, 0], [0, S], [0, -S]]) {
      const nx = x + dx, nz = z + dz;
      if (seen.has(key(nx, nz)) || !map.canMove(x, z, nx, nz, feet, R)) continue;
      const ground = map.groundAt(nx, nz, feet);
      seen.set(key(nx, nz), ground);
      queue.push([nx, nz, ground]);
    }
  }
  return [...seen].map(([k, feet]) => [...k.split(",").map(Number), feet]);
}
const reached = flood();
const canReach = (x, z, y = 0) => reached.some(([a, b, h]) => Math.hypot(a - x, b - z) < 0.4 && Math.abs(h - y) < 0.01);

test("the grid is a rectangle closed in by buildings", () => {
  assert.ok(grid.every((row) => row.length === grid[0].length && row[0] === "#" && row.endsWith("#")));
  assert.ok(/^#+$/.test(grid[0]) && /^#+$/.test(grid[grid.length - 1]));
  assert.ok(reached.every(([x, z]) => map.isFloor(x, z)), "nobody walks out of the map");
});

test("every angle, start and plant zone can be reached on foot", () => {
  for (const [name, s] of Object.entries(sites)) {
    for (const [x, z, y] of s.spots) assert.ok(canReach(x, z, y), `${name} spot ${x},${z},${y}`);
    assert.ok(canReach(s.guard.x, s.guard.z), `${name} guard`);
    assert.ok(reached.some(([x, z]) => x > s.plant.x0 && x < s.plant.x1 && z > s.plant.z0 && z < s.plant.z1), `${name} plant`);
  }
});

test("bot routes keep clear of every wall and end inside the plant zone", () => {
  for (const [name, { routes, plant }] of Object.entries(sites)) for (const route of routes) {
    for (let i = 1; i < route.length; i++) {
      const [a, b] = [route[i - 1], route[i]];
      const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.1);
      for (let k = 0; k <= n; k++) {
        const x = a[0] + ((b[0] - a[0]) * k) / n, z = a[1] + ((b[1] - a[1]) * k) / n;
        assert.ok(free(x, z), `${name} route at ${x.toFixed(1)},${z.toFixed(1)}`);
      }
    }
    const [x, z] = route[route.length - 1];
    assert.ok(x > plant.x0 && x < plant.x1 && z > plant.z0 && z < plant.z1, `${name} ends at ${x},${z}`);
  }
});

test("almost every open cell has a callout", () => {
  const open = reached.filter(([x, z]) => Number.isInteger(x) && Number.isInteger(z));
  const missing = open.filter(([x, z]) => !map.callout(x, z));
  assert.ok(missing.length < open.length * 0.05, `${missing.length} of ${open.length}: ${missing.slice(0, 8).map((m) => m.slice(0, 2)).join(" ")}`);
  assert.ok(callouts.length >= 12);
});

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

test("a random walker never ends up inside a wall", () => {
  const rand = math.rng(4);
  const r = new Range(0.2);
  r.level = map;
  const w = new Walker(r);
  w.placeAt(attackers.x, attackers.z, 0);
  for (let i = 0; i < 40000; i++) {
    if (i % 40 === 0) Object.assign(r, { yaw: rand() * 360, wishAhead: 1, wish: Math.round(rand() * 2) - 1, wantJump: rand() < 0.5 });
    w.step(1 / 60);
    const inside = map.boxes.find((b) => r.eyeX > b.x0 && r.eyeX < b.x1 && r.eyeZ > b.z0 && r.eyeZ < b.z1 && w.feet + 1 > b.y0 && w.feet + 0.4 < b.y1);
    assert.ok(!inside && map.isFloor(r.eyeX, r.eyeZ), `step ${i} at ${r.eyeX},${r.eyeZ},${w.feet} ${JSON.stringify(inside)}`);
  }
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
for (const f of ["features/training/drills", "features/training/movement", "features/recoil/weapons.data", "features/recoil/recoil.data", "features/recoil/stance.data", "features/recoil/recoil-model", "features/recoil/recoil-drills", "features/duel/fight-drill", "features/abilities/kits.data", "features/abilities/toolbelt", "features/maps/spike", "features/recap/reasons", "features/recap/black-box", "features/maps/map-bot", "features/maps/site-drill"]) require(`../src/${f}.js`);
const { site: siteMode, recoil, kits, Spike } = globalThis.AT;
const DT = 1 / 60;

// Walks to where it has to be, stops when it sees a bot, aims with some error and taps.
function play(mode, level, { seed = 1, delay = 0.35, idle = false, kit = "controller", use = false, watch = null } = {}) {
  const r = new Range(0.2), rand = math.rng(seed);
  const d = new siteMode.SiteDrill(r, rand, recoil.find("vandal"), level, mode, "dermaga", kits.find(kit));
  let now = 0, seen = 0, path = [], round = 0, had = null, usedAt = 0;
  const point = (x, z, y) => {
    const yaw = Math.atan2(x, z) / math.RAD, pitch = Math.atan2(y, Math.hypot(x, z)) / math.RAD;
    const turn = ((yaw - r.viewYaw + 540) % 360) - 180;
    r.look(turn / r.degreesPerCount, (r.viewPitch - pitch) / r.degreesPerCount);
  };
  for (let n = 0; !d.done && n < 60 * 900; n++) {
    now += DT;
    if (d.round !== round || d.spike !== had) {
      round = d.round;
      had = d.spike;
      const zone = d.site.routes[0][d.site.routes[0].length - 1];
      const to = d.mode === "attack" ? (d.spike ? null : zone) : d.spike ? [d.spike.x, d.spike.z] : null;
      path = to ? map.nav.route(r.eyeX, r.eyeZ, ...to) : [];
    }
    const target = r.bots.find((b) => r.canSee(b));
    seen = target ? seen + DT : 0;
    Object.assign(r, { wish: 0, wishAhead: 0, wantUse: false });
    if (!idle && !target && d.pauseUntil === null) {
      if (path.length) {
        const [x, z] = path[0];
        if (Math.hypot(x - r.eyeX, z - r.eyeZ) < 0.35) path.shift();
        point(x - r.eyeX, z - r.eyeZ, 0);
        r.wishAhead = 0.8;
      } else if (d.mode === "attack" ? !d.spike : d.spike) r.wantUse = true;
      else r.yaw += 3;
    }
    if (use && now > usedAt + 6 && !target) { usedAt = now; d.ability(seed % 2, now); }
    d.update(DT, now);
    if (watch) watch(d, r);
    if (!idle && target && seen > delay && d.gun.steady && r.bots.includes(target)) {
      const w = () => (rand() - 0.5) * 0.25;
      point(target.x + w(), target.z, world.headY(target) - r.eyeY + w());
      d.press(now);
    }
    d.release();
  }
  assert.ok(d.done, `${mode} ends`);
  assert.equal(d.round, d.modes.length);
  return d.summary();
}
const average = (mode, level, o) => [1, 2, 3, 4, 5, 6].reduce((n, seed) => n + play(mode, level, Object.assign({ seed }, o)).wins, 0) / 6;

test("nobody is shot at before taking a step", () => {
  const eye = ([x, z, y = 0]) => ({ x, y: y + 1.6, z });
  for (const [name, s] of Object.entries(sites)) {
    for (const start of [...s.routes.map((p) => p[0]), ...s.retake]) for (const spot of s.spots) {
      const a = eye(start), b = eye(spot);
      assert.ok(map.ray(a, { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z }) < 1, `${name}: ${spot} sees the start ${start}`);
    }
  }
});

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

test("bots find a way between any two spots, without walking through walls", () => {
  const ends = [...Object.values(sites).flatMap((s) => [...s.spots, ...s.retake, [s.guard.x, s.guard.z]]), ...mapData.dermaga.reinforcements];
  for (const a of ends) for (const b of [ends[0], ends[9], ends[ends.length - 1]]) {
    const bot = new globalThis.AT.MapBot(map, a[0], a[1], a[2] || 0, 150);
    bot.send(b[0], b[1], "hold");
    bot.range = { eyeX: 0, eyeZ: 0 };
    for (let t = 0; t < 60 && !bot.arrived; t += DT) {
      bot.advance(false, DT, t + 10, () => assert.fail("blocked"));
      const inside = map.boxes.find((o) => bot.x > o.x0 && bot.x < o.x1 && bot.z > o.z0 && bot.z < o.z1 && bot.y + 1 > o.y0 && bot.y + 0.4 < o.y1);
      assert.ok(!inside, `${a} to ${b} at ${bot.x},${bot.z}`);
    }
    assert.ok(Math.hypot(bot.x - b[0], bot.z - b[1]) < 0.6 && Math.abs(bot.y - (b[2] || 0)) < 0.01, `${a} to ${b} ended at ${bot.x},${bot.z},${bot.y}`);
  }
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

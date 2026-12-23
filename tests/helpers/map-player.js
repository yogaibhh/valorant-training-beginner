// Loads the game without a page, checks that a map can be played, and plays it.
const test = require("node:test");
const assert = require("node:assert");
globalThis.AT = {};
for (const f of ["core/math", "core/sensitivity", "game/level", "game/nav", "game/hearing", "game/range", "features/maps/dermaga.data", "features/maps/lereng.data", "features/training/walker",
  "features/training/drills", "features/training/movement", "features/recoil/weapons.data", "features/recoil/recoil.data", "features/recoil/stance.data", "features/recoil/recoil-model", "features/recoil/recoil-drills", "features/duel/fight-drill", "features/abilities/kits.data", "features/abilities/toolbelt", "features/maps/spike", "features/recap/reasons", "features/recap/black-box", "features/maps/map-bot", "features/maps/site-drill"]) require(`../../src/${f}.js`);
const { AT } = globalThis;
const { Range, Walker, math, world, recoil, kits, site: siteMode } = AT;
const DT = 1 / 60;
const R = 0.3;

// What every map has to get right.
function checkMap(id) {
  const map = AT.level(id);
  const { sites, attackers, callouts, grid, reinforcements } = map.data;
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
      let feet = 0;
      for (let i = 1; i < route.length; i++) {
        feet = map.nav._walk(...route[i - 1], feet, ...route[i], R);
        assert.notEqual(feet, null, `${name} route is blocked between ${route[i - 1]} and ${route[i]}`);
      }
      const [x, z] = route[route.length - 1];
      assert.equal(feet, 0, "the spike lies on the ground");
      assert.ok(x > plant.x0 && x < plant.x1 && z > plant.z0 && z < plant.z1, `${name} ends at ${x},${z}`);
    }
  });

  test("almost every open cell has a callout", () => {
    const open = reached.filter(([x, z]) => Number.isInteger(x) && Number.isInteger(z));
    const missing = open.filter(([x, z]) => !map.callout(x, z));
    assert.ok(missing.length < open.length * 0.05, `${missing.length} of ${open.length}: ${missing.slice(0, 8).map((m) => m.slice(0, 2)).join(" ")}`);
    assert.ok(callouts.length >= 12);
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

  test("nobody is shot at before taking a step", () => {
    const eye = ([x, z, y = 0]) => ({ x, y: y + 1.6, z });
    for (const [name, s] of Object.entries(sites)) {
      for (const start of [...s.routes.map((p) => p[0]), ...s.retake]) for (const spot of s.spots) {
        const a = eye(start), b = eye(spot);
        assert.ok(map.ray(a, { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z }) < 1, `${name}: ${spot} sees the start ${start}`);
      }
    }
  });

  test("bots find a way between any two spots, without walking through walls", () => {
    const ends = [...Object.values(sites).flatMap((s) => [...s.spots, ...s.retake, [s.guard.x, s.guard.z]]), ...reinforcements];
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
}

// Walks to where it has to be, stops when it sees a bot, aims with some error and taps.
function play(mode, level, { mapId = "dermaga", seed = 1, delay = 0.35, idle = false, kit = "controller", use = false, watch = null } = {}) {
  const r = new Range(0.2), rand = math.rng(seed);
  const d = new siteMode.SiteDrill(r, rand, recoil.find("vandal"), level, mode, mapId, kits.find(kit));
  const map = AT.level(mapId);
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

module.exports = { checkMap, play, average };

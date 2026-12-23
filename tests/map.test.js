const test = require("node:test");
const assert = require("node:assert");
globalThis.AT = {};
for (const f of ["core/math", "core/sensitivity", "game/level", "game/range", "features/maps/dermaga.data", "features/training/walker"]) require(`../src/${f}.js`);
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
for (const f of ["features/training/drills", "features/training/movement", "features/recoil/weapons.data", "features/recoil/recoil.data", "features/recoil/stance.data", "features/recoil/recoil-model", "features/recoil/recoil-drills", "features/duel/fight-drill", "features/maps/site-drill"]) require(`../src/${f}.js`);
const { site: siteMode, recoil } = globalThis.AT;
const DT = 1 / 60;

// Walks the route, stops when it sees a bot, aims with some error and taps.
function play(mode, level, { seed = 1, delay = 0.35, idle = false } = {}) {
  const r = new Range(0.2), rand = math.rng(seed);
  const d = new siteMode.SiteDrill(r, rand, recoil.find("vandal"), level, mode, "dermaga");
  let now = 0, seen = 0, leg = 1, round = 1, path = null;
  const point = (x, z, y) => {
    const yaw = Math.atan2(x, z) / math.RAD, pitch = Math.atan2(y, Math.hypot(x, z)) / math.RAD;
    const turn = ((yaw - r.viewYaw + 540) % 360) - 180;
    r.look(turn / r.degreesPerCount, (r.viewPitch - pitch) / r.degreesPerCount);
  };
  for (let n = 0; !d.done && n < 60 * 700; n++) {
    now += DT;
    if (d.round !== round || !path) {
      round = d.round;
      leg = 1;
      path = d.site.routes.find((p) => Math.hypot(p[0][0] - r.eyeX, p[0][1] - r.eyeZ) < 0.5) || null;
    }
    const target = r.bots.find((b) => r.canSee(b));
    seen = target ? seen + DT : 0;
    Object.assign(r, { wish: 0, wishAhead: 0, wantUse: false });
    if (!idle && !target && mode === "attack" && path) {
      const [x, z] = path[Math.min(leg, path.length - 1)];
      if (Math.hypot(x - r.eyeX, z - r.eyeZ) < 0.4 && leg < path.length) leg++;
      if (leg < path.length) { point(x - r.eyeX, z - r.eyeZ, 0); r.wishAhead = 0.8; }
      else if (d.clear) r.wantUse = true;
      else r.yaw += 3;
    }
    d.update(DT, now);
    if (!idle && target && seen > delay && d.gun.steady && r.bots.includes(target)) {
      const w = () => (rand() - 0.5) * 0.25;
      point(target.x + w(), target.z, world.headY(target) - r.eyeY + w());
      d.press(now);
    }
    d.release();
  }
  assert.ok(d.done, `${mode} ends`);
  return d.summary();
}
const average = (mode, level, o) => [1, 2, 3, 4, 5, 6].reduce((n, seed) => n + play(mode, level, Object.assign({ seed }, o)).wins, 0) / 6;

test("nobody is shot at before taking a step", () => {
  const eye = ([x, z, y = 0]) => ({ x, y: y + 1.6, z });
  for (const [name, s] of Object.entries(sites)) {
    for (const route of s.routes) for (const spot of s.spots) {
      const a = eye(route[0]), b = eye(spot);
      assert.ok(map.ray(a, { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z }) < 1, `${name}: ${spot} sees the start ${route[0]}`);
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
  const base = { deaths: [], crossfires: 0, worst: null, onMove: 0, headshots: 0.5, wins: 3, mode: "attack" };
  assert.match(siteMode.advice({ ...base, crossfires: 3 }), /one new angle/);
  assert.match(siteMode.advice({ ...base, worst: { place: "Heaven", times: 2 } }), /Heaven got you 2/);
  assert.match(siteMode.advice({ ...base, deaths: [{ planted: true }, { planted: true }] }), /planted/);
  assert.deepEqual([siteMode.nextLevel(1, 0), siteMode.nextLevel(3, 5), siteMode.nextLevel(10, 6), siteMode.nextLevel(3, 3)], [1, 4, 10, 3]);
});

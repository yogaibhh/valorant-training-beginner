const test = require("node:test");
const assert = require("node:assert");
for (const f of ["core/math", "core/sensitivity", "game/level", "game/nav", "game/hearing", "game/range", "features/training/drills", "features/training/walker", "features/recoil/weapons.data", "features/recoil/recoil.data", "features/recoil/stance.data", "features/recoil/recoil-model", "features/recoil/recoil-drills",
  "features/duel/fight-drill", "features/maps/dermaga.data", "features/maps/lereng.data", "features/abilities/kits.data", "features/abilities/toolbelt", "features/recap/reasons", "features/recap/black-box", "features/maps/map-bot", "features/deathmatch/rival", "features/deathmatch/deathmatch"]) require(`../src/${f}.js`);
const { math, Range, world, deathmatch, recoil, kits, hearing, level: getLevel } = globalThis.AT;
const DT = 1 / 60;
const map = getLevel("dermaga");
const ARMS = { primary: "vandal", sidearm: "ghost" };

function match({ seed = 1, level = 1, bots = 9, length = "quick", kit = "controller", player = null, watch = null, mapId = "dermaga" } = {}) {
  const r = new Range(0.2), rand = math.rng(seed);
  const d = new deathmatch.DeathmatchDrill(r, rand, ARMS, level, mapId, { bots, length, kit });
  let now = 0;
  for (let n = 0; !d.done && n < 60 * 560; n++) {
    now += DT;
    if (player) player(d, r, now, rand);
    d.update(DT, now);
    if (watch) watch(d, r, now);
    d.release();
  }
  assert.ok(d.done, "the match ends");
  assert.equal(d.map.extra.length, 0, "no barricade left behind");
  return { d, r, s: d.summary() };
}

// Walks between spots with a normal field of view, stops for whoever it sees,
// needs time to react, and aims with an error in degrees.
function runner({ delay = 0.75, error = 1.1, skills = false } = {}) {
  let path = [], seen = 0, usedAt = 0, alive = false;
  return (d, r, now, rand) => {
    if (!d.me.alive) { alive = false; return; }
    if (!alive) { alive = true; path = []; }
    const point = (x, z, y) => {
      const turn = ((Math.atan2(x, z) / math.RAD - r.viewYaw + 540) % 360) - 180;
      r.look(turn / r.degreesPerCount, (r.viewPitch - Math.atan2(y, Math.hypot(x, z)) / math.RAD) / r.degreesPerCount);
    };
    const inView = (b) => Math.hypot(b.x, b.z) < 3 || Math.abs(((Math.atan2(b.x, b.z) / math.RAD - r.viewYaw + 540) % 360) - 180) < 45;
    const target = r.bots.filter((b) => inView(b) && r.canSee(b)).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0];
    seen = target ? seen + DT : 0;
    r.wishAhead = 0;
    if (skills && now > usedAt + 2.5) { usedAt = now; d.ability(Math.floor(rand() * 2), now); if (rand() < 0.3) d.swap(); }
    if (target) {
      if (seen > delay && d.gun.steady && now > (d.nextTap || 0)) {
        const w = () => (rand() - 0.5) * 2 * error * math.RAD * Math.hypot(target.x, target.z);
        point(target.x + w(), target.z, world.headY(target) - r.eyeY + w());
        d.press(now);
        d.nextTap = now + 0.45;
      }
      return;
    }
    if (!path.length) {
      const [x, z] = d.spots[Math.floor(rand() * d.spots.length)];
      path = r.level.nav.route(r.eyeX, r.eyeZ, x, z);
    }
    if (!path.length) return;
    const [x, z] = path[0];
    if (Math.hypot(x - r.eyeX, z - r.eyeZ) < 0.4) path.shift();
    point(x - r.eyeX, z - r.eyeZ, 0);
    r.wishAhead = 1;
  };
}

test("bots fight each other, respawn, and stay on the floor and out of walls", () => {
  const { s, d } = match({ seed: 3, watch: (d) => {
    for (const f of d.rivals) if (f.alive) {
      assert.ok(map.isFloor(f.x, f.z), `${f.name} at ${f.x},${f.z}`);
      assert.ok(Number.isFinite(f.hp) && f.hp <= 150);
    }
    assert.equal(d.range.bots.length, d.rivals.filter((f) => f.alive).length);
  } });
  const total = s.board.reduce((n, f) => n + f.kills, 0), lost = s.board.reduce((n, f) => n + f.deaths, 0);
  console.log(`idle player: ${s.minutes.toFixed(1)} min, ${s.board.map((f) => `${f.name} ${f.kills}/${f.deaths}`).join(", ")}`);
  assert.ok(total > 25, `kills ${total}`);
  assert.ok(lost >= total);
  assert.ok(s.kills === 0 && s.deaths > 0);
  assert.ok(d.rivals.every((f) => f.deaths > 0), "nobody hides all match");
});

test("a careful beginner does well on level 1 and has a hard time on level 10", () => {
  const run = (level) => [1, 2].map((seed) => match({ seed, level, player: runner() }).s);
  const easy = run(1), hard = run(10);
  const text = (l) => l.map((s) => `place ${s.place}, ${s.kills}/${s.deaths} in ${s.minutes.toFixed(1)} min`).join(" | ");
  console.log(`level 1: ${text(easy)}\nlevel 10: ${text(hard)}`);
  assert.ok(easy.every((s) => s.place <= 4), text(easy));
  assert.ok(easy.every((s) => s.deaths > 0));
  assert.ok(math.mean(hard.map((s) => s.kills / Math.max(1, s.deaths))) < math.mean(easy.map((s) => s.kills / Math.max(1, s.deaths))));
});

test("thirteen bots, all abilities and gun swaps, no surprises", () => {
  const seen = new Set(), used = new Set();
  const start = performance.now();
  const { s, d } = match({ seed: 5, level: 6, bots: 13, kit: "initiator", length: "full", player: runner({ skills: true }), watch: (d) => {
    d.feed.splice(0).forEach((f) => seen.add(f.ability || "gun"));
    d.noises.splice(0).forEach((n) => used.add(n.name));
    assert.ok(d.hp <= 150 && Number.isFinite(d.range.eyeX));
  } });
  console.log(`${((performance.now() - start) / (d.time * 60)).toFixed(2)} ms per frame, heard: ${[...used].join(" ")}`);
  assert.equal(s.players, 14);
  assert.ok(s.used > 10);
  for (const n of ["smoke", "fire", "flashThrow", "flashPop", "dash", "heal", "scan", "wall"]) assert.ok(used.has(n), n);
  assert.ok(deathmatch.advice(s));
});

function quiet(kit = "controller") {
  const r = new Range(0.2), d = new deathmatch.DeathmatchDrill(r, math.rng(1), ARMS, 1, "dermaga", { bots: 6, length: "full", kit });
  let now = 0;
  const run = (t) => { for (let k = 0; k < t; k += DT) d.update(DT, (now += DT)); };
  const freeze = () => d.rivals.forEach((f) => { f.update = () => {}; });
  return { r, d, run, freeze, now: () => now };
}

test("you respawn after a kill, protected and with full health", () => {
  const { d, run, freeze, now } = quiet();
  freeze(); run(2);
  d.hurt(d.me, 500, d.rivals[0], { gun: "vandal", head: true }, now());
  assert.equal(d.me.alive, false);
  assert.equal(d.pull(now()), null, "no shooting while down");
  assert.ok(d.replay && d.replay.killer.name === d.rivals[0].name);
  assert.equal(d.rivals[0].kills, 1);
  run(3.1);
  assert.ok(d.me.alive && d.hp === 150 && !d.replay);
  d.hurt(d.me, 500, d.rivals[0], { gun: "vandal" }, now());
  assert.equal(d.me.alive, true, "protected");
  run(1.6);
  d.hurt(d.me, 50, d.rivals[0], { gun: "vandal" }, now());
  assert.equal(d.hp, 100);
});

test("guns: two slots, swapping, the menu, and packs that refill", () => {
  const { d, run, freeze, now } = quiet();
  freeze(); run(2);
  assert.equal(d.weapon.id, "vandal");
  d.gun.ammo = 3;
  d.swap(1);
  assert.equal(d.weapon.id, "ghost");
  assert.equal(d.pull(now()), null, "still drawing it");
  d.swap();
  assert.equal(d.gun.ammo, 3, "the rifle keeps its magazine");
  for (const w of recoil.WEAPONS) {
    d.take(w.id);
    assert.equal(d.weapon.id, w.id);
    run(0.7);
    assert.ok(d.press(now()), `${w.id} fires`);
    d.release(); run(0.2);
  }
  d.take("vandal");
  d.gun.ammo = 1; d.hp = 20;
  d.packs.push({ x: d.me.x, z: d.me.z, y: 0, until: now() + 5 });
  run(0.05);
  assert.ok(d.hp === 150 && d.gun.ammo === 25 && !d.packs.length);
});

test("reaching the goal ends the match, and abilities come back", () => {
  const { d, run, freeze, now } = quiet();
  freeze(); run(2);
  d.ability(0, now()); 
  const left = d.belt.charges[0];
  run(kits.BACK.smoke + 0.2);
  assert.ok(left === 1 && d.belt.charges[0] === 2, `left ${left}`);
  d.me.kills = 39;
  d.hurt(d.rivals[0], 500, d.me, { gun: "vandal", head: true }, now());
  run(2.6);
  assert.ok(d.done);
  const s = d.summary();
  assert.equal(s.place, 1);
  assert.equal(deathmatch.levelAfter(s), 3, "a clear win skips a level");
  assert.equal(deathmatch.levelAfter({ ...s, deaths: 30 }), 2);
  assert.equal(deathmatch.levelAfter({ ...s, level: 3, place: 7 }), 2);
});

test("deathmatch works on the hillside too", () => {
  let high = 0, inside = 0, floating = 0, all = 0;
  const { d, s } = match({ mapId: "lereng", seed: 3, level: 4, player: runner({ delay: 0.5 }), watch: (g) => {
    for (const f of g.rivals) if (f.alive) {
      all++;
      if (f.y > 1.6) high++;
      if (Math.abs(g.range.level.groundAt(f.x, f.z, f.y) - f.y) > 0.35) floating++;
      if (insideWall(g.range.level, f)) inside++;
    }
  } });
  assert.equal(s.map, "lereng");
  assert.ok(s.kills > 3 && d.rivals.some((r) => r.kills > 3), `you ${s.kills}`);
  assert.ok(high > 300, "bots use the terrace");
  assert.equal(inside, 0, "nobody walks through walls");
  assert.ok(floating < all * 0.002, `${floating} of ${all} frames in the air`);
});
const insideWall = (level, f) => level.boxes.some((o) => f.x > o.x0 && f.x < o.x1 && f.z > o.z0 && f.z < o.z1 && f.y + 1 > o.y0 && f.y + 0.4 < o.y1);

test("you only have your role's two abilities, and bots only use theirs", () => {
  const does = { controller: ["smoke", "fire"], initiator: ["scan", "flash"], duelist: ["flash", "dash"], sentinel: ["wall", "heal"] };
  const used = new Map();
  for (const [i, k] of kits.KITS.entries()) {
    const r = new Range(0.2), d = new deathmatch.DeathmatchDrill(r, math.rng(i + 1), ARMS, 6, "lereng", { bots: 9, kit: k.id });
    assert.deepEqual(d.belt.slots.map((s) => s.id), does[k.id]);
    assert.ok(d.belt.slots.every((s) => s.most > 0) && !d.belt.use(2, 1), "no third ability");
    const count = {};
    d.rivals.forEach((b) => (count[b.kit.id] = (count[b.kit.id] || 0) + 1));
    assert.ok(Object.keys(count).length === 4 && Object.values(count).every((n) => n >= 2 && n <= 3), JSON.stringify(count));
    const log = (name, by) => used.set(`${by.kit.id} ${name}`, true);
    const { lob, throwFlash, barricade } = d.belt, noise = d.noise;
    d.belt.lob = (id, by, ...a) => (log(id, by), lob.call(d.belt, id, by, ...a));
    d.belt.throwFlash = (...a) => (log("flash", a[5]), throwFlash.apply(d.belt, a));
    d.belt.barricade = (by, ...a) => { const ok = barricade.call(d.belt, by, ...a); if (ok) log("wall", by); return ok; };
    d.noise = (name, place, extra) => { if (place && place.kit) log(name, place); noise.call(d, name, place, extra); };
    for (let now = DT; now < 90; now += DT) { d.update(DT, now); d.noises.length = 0; }
  }
  for (const key of used.keys()) { const [role, name] = key.split(" "); assert.ok(does[role].includes(name), key); }
  assert.equal(used.size, 8, [...used.keys()].join(", "));
});

test("barricades: everyone has one, bots never wall anyone in, bullets wear them down", () => {
  const { d, r, run, freeze, now } = quiet("sentinel");
  freeze(); run(2);
  d.walker.placeAt(-20, 14, 0);
  d.rivals.forEach((f, i) => Object.assign(f, { x: 20, z: 44 + i * 0.1 }));
  Object.assign(r, { yaw: 0, pitch: 0 });
  assert.equal(d.ability(0, now()), true);
  assert.equal(d.belt.walls.length, 1);
  const bot = Object.assign(d.rivals[0], { x: -18, z: 24, y: 0 });
  assert.equal(d.belt.barricade(bot, bot, 0, now()), true);
  assert.equal(map.extra.length, 2, "one each");
  d.rivals[1].x = -18; d.rivals[1].z = 25.9;
  assert.equal(d.belt.barricade(bot, bot, 0, now()), false, "someone stands there");
  let shots = 0;
  while (d.belt.walls.some((w) => !w.by) && shots < 40) { r.pitch = 0; if (d.press(now())) shots++; d.release(); run(0.4); }
  assert.ok(shots >= 5 && shots <= 20, `${shots} bullets`);
  d.belt.reset();
  assert.equal(map.extra.length, 0);
});

test("noise: running and shooting carry, walking does not, and only bots in reach hear it", () => {
  const { d, r, run, freeze, now } = quiet();
  freeze(); run(3);
  d.walker.placeAt(-20, 14, 0);
  const heard = new Set();
  d.rivals.forEach((f) => { f.hear = (by, reach) => { if (Math.hypot(by.x - f.x, by.z - f.z) <= reach) heard.add(f); }; });
  const [near, far] = d.rivals;
  d.rivals.forEach((f) => Object.assign(f, { x: 26, z: 48 }));
  Object.assign(near, { x: -20, z: 26 });
  Object.assign(far, { x: 10, z: 14 });
  run(0.6); heard.clear();
  assert.ok(now() >= r.loud.until, "silent while standing");
  r.yaw = 0; r.wishAhead = 0.55; run(1);
  assert.ok(now() >= r.loud.until && !heard.size, "silent while walking");
  r.wishAhead = 1; run(0.6);
  assert.ok(now() < r.loud.until && r.loud.reach === hearing.REACH.step);
  assert.ok(heard.has(near) && !heard.has(far));
  r.wishAhead = 0; run(1);
  d.press(now());
  assert.equal(r.loud.reach, hearing.REACH.shot);
  assert.ok(heard.has(far), "a rifle carries further");
  run(1); d.take("ghost"); run(1); d.release(); d.press(now());
  assert.equal(r.loud.reach, hearing.REACH.silenced);
  assert.equal(hearing.loudness(18, 19), 0);
  assert.equal(hearing.loudness(18, 5), 1);
  assert.equal(hearing.loudness(undefined, 99), 1);
});

const test = require("node:test");
const assert = require("node:assert");
globalThis.AT = {};
for (const f of ["core/math", "core/sensitivity", "game/range", "features/recoil/weapons.data", "features/recoil/recoil.data", "features/recoil/stance.data", "features/recoil/recoil-model", "features/recoil/recoil-drills"]) require(`../src/${f}.js`);
const { math, Range, world, recoil, recoilDrills: RD } = globalThis.AT;
const DT = 1 / 60;

test("all 20 guns are present with recoil settings", () => {
  assert.equal(recoil.WEAPONS.length, 20);
  for (const w of recoil.WEAPONS) {
    assert.ok(w.kick && w.mag > 0 && w.rate > 0 && w.damage.length, w.id);
    const path = recoil.freePath(w);
    assert.equal(path.length, w.mag, w.id);
    assert.equal(path[0].y, 0, "first bullet goes where you aim");
  }
});

test("guns fire at their real rate, even at 60 frames per second", () => {
  for (const id of ["vandal", "phantom", "spectre", "stinger", "ares"]) {
    const w = recoil.find(id);
    const gun = new recoil.Gun(w, math.rng(1));
    let now = 0, shots = 0, last = 0;
    while (gun.ammo > 0) {
      now += DT;
      for (let i = 0; i < 4; i++) if (gun.fire(now)) { shots++; last = now; } else break;
      gun.step(DT, now);
    }
    const expected = (w.mag - 1) / w.rate;
    assert.ok(Math.abs(last - DT - expected) < 0.06, `${id} ${last - DT} vs ${expected}`);
  }
});

test("recoil settles after the reset time", () => {
  for (const w of recoil.WEAPONS) {
    const gun = new recoil.Gun(w, math.rng(2));
    let now = 0;
    while (now < 1) { now += DT; gun.fire(now); gun.step(DT, now); }
    const stop = gun.lastShot, wait = gun.settleTime;
    while (now < stop + wait + 0.4) { now += DT; gun.step(DT, now); }
    assert.ok(gun.steady && Math.abs(gun.pitch) < 0.1 && Math.abs(gun.yaw) < 0.1, `${w.id} ${gun.pitch}`);
  }
});

function aim(r, control) {
  const b = r.bots[0];
  const y = world.headY(b) - (control.chest ? 0.25 : 0);
  const yaw = Math.atan2(b.x, b.z) / math.RAD;
  const pitch = Math.atan2(y, Math.hypot(b.x, b.z)) / math.RAD;
  const k = r.zoom > 1 ? r.degreesPerCount / r.zoom : r.degreesPerCount;
  r.look((yaw - r.yaw - control.skill * r.kickYaw) / k, (r.pitch + control.skill * r.kickPitch - pitch) / k);
}

function play(w, skill) {
  const r = new Range(0.2);
  const d = RD.create(w)(r, math.rng(9));
  let now = 0;
  while (!d.done) {
    now += DT;
    d.update(DT, now);
    if (d.done) break;
    aim(r, { skill, chest: RD.isSpray(w) || w.category === "Shotgun" });
    if (w.category === "Sniper" && !d.gun.scoped && d.gun.reloadAt === null) d.scope();
    if (RD.isSpray(w)) { if (!d.held) d.press(now); }
    else if (d.gun.steady || skill === 0) d.press(now);
  }
  return { r, s: d.summary(), v: RD.value(d.summary()) };
}

for (const w of recoil.WEAPONS) {
  test(`${w.name}: controlling it pays off`, () => {
    const good = play(w, 1);
    const none = play(w, 0);
    if (RD.isSpray(w)) {
      assert.ok(good.v >= 45, `good ${good.v}%`);
      assert.ok(good.v >= none.v + 15, `good ${good.v}% none ${none.v}%`);
      assert.ok(none.s.drift > 0.8, `drift ${none.s.drift}`);
    } else assert.ok(good.v >= 10, `${good.v} kills, landed ${good.s.landed}`);
    assert.ok(RD.advice(good.s) && RD.advice(none.s));
  });
}

test("scoped burst guns fire their burst from one click", () => {
  for (const [id, n] of [["bulldog", 3], ["stinger", 4]]) {
    const r = new Range(0.2);
    const d = RD.create(recoil.find(id))(r, math.rng(3));
    d.scope();
    d.press(0.01);
    d.release();
    for (let now = 0.02; now < 1; now += DT) d.update(DT, now);
    assert.equal(d.gun.fired, n, id);
  }
});

test("recoil follows the published curves", () => {
  const top = (id) => Math.max(...recoil.freePath(recoil.find(id)).map((p) => p.y));
  assert.ok(Math.abs(top("vandal") - 8.36) < 0.15, `vandal ${top("vandal")}`);
  assert.ok(Math.abs(top("phantom") - 7.12) < 0.15, `phantom ${top("phantom")}`);
  const gun = new recoil.Gun(recoil.find("vandal"), math.rng(1));
  gun.scoped = true;
  assert.ok(Math.abs(gun.spread - 0.1575) < 1e-6);
  gun.heat = 1;
  assert.ok(Math.abs(gun.settleTime - 0.375) < 1e-9);
  gun.heat = 25;
  assert.ok(Math.abs(gun.settleTime - 1.875) < 1e-9);
});

test("every gun has a stance, crouching calms it and jumping ruins it", () => {
  for (const w of globalThis.AT.recoil.WEAPONS) {
    const feet = (o) => globalThis.AT.recoil.stanceSpread(w.kick, Object.assign({ airborne: false, sinceLanding: 9, share: 0, crouched: false }, o));
    assert.equal(feet({}), 0, w.id);
    assert.equal(feet({ crouched: true }), 0, w.id);
    assert.ok(feet({ airborne: true }) >= 4, w.id);
    assert.ok(feet({ sinceLanding: 0.05 }) > 0, w.id);
    assert.ok(w.kick.still.error <= 1 && w.kick.still.pitch <= 1, w.id);
  }
});

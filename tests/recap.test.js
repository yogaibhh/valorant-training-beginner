const test = require("node:test");
const assert = require("node:assert");
for (const f of ["core/math", "core/sensitivity", "game/level", "game/nav", "game/hearing", "game/range", "features/maps/dermaga.data", "features/recap/reasons", "features/recap/black-box"]) require(`../src/${f}.js`);
const { Range, BlackBox, recap, math } = globalThis.AT;
const open = { ray: () => 9 }, DT = 1 / 60;

// Two seconds in the open: you at 0,0 looking along yaw, the bot at 0,10.
function scene({ yaw = 0, level = open, shots = [], bot = [0, 10], ...facts } = {}) {
  const box = new BlackBox(level), range = new Range(0.2), enemy = { bot: { height: 1.6 }, x: bot[0], z: bot[1], y: 0, facing: 180 };
  range.yaw = yaw;
  for (let i = 0; i < 180; i++) {
    const now = i * DT;
    box.frame(now, range, { feet: 0, duck: 0 }, [enemy]);
    for (const s of shots) if (Math.abs(s.at - now) < DT / 2) { box.shot(now, Boolean(s.moving)); if (s.hit) box.hit(); }
  }
  const now = 179 * DT;
  box.enemyShot(enemy.bot, now - 0.5);
  return { box, now, clip: box.clip({ bot: enemy.bot, name: "Kite", gun: "vandal" }, now, { blind: false, reloading: false, watchers: 1, ...facts }) };
}
const why = (o) => scene(o).clip.reason.id;

test("each mistake is recognised", () => {
  assert.equal(why({ blind: true }), "blind");
  assert.equal(why({ reloading: true }), "reload");
  assert.equal(why({ shots: [{ at: 2.5, moving: true }] }), "moving");
  assert.equal(why({ yaw: 170 }), "behind");
  assert.equal(why({ watchers: 3 }), "crossfire");
  assert.equal(why({ yaw: 30 }), "off");
  assert.equal(why({}), "slow");
  // They step out 0.5 seconds before the end.
  let calls = 0;
  const late = () => ({ ray: () => (calls++ < 30 ? 9 : 0) });
  assert.equal(why({ level: late(), shots: [{ at: 2.7 }, { at: 2.8 }] }), "missed");
  calls = 0;
  assert.equal(why({ level: late(), shots: [{ at: 2.7, hit: true }, { at: 2.8 }] }), "fair");
});

test("the playback runs in real time through the killer's eyes", () => {
  const { clip, now } = scene();
  assert.equal(clip.playing(now), false);
  let shots = 0;
  for (let t = now + 0.36; t < now + 2.4; t += DT) {
    assert.ok(clip.playing(t));
    shots += clip.seek(t);
    assert.ok(Math.abs(clip.range.eyeZ - 10) < 1e-6 && Math.abs(clip.you.z + 10) < 1e-6);
    assert.ok(Number.isFinite(clip.range.yaw) && Math.abs(clip.range.pitch) < 5);
  }
  assert.equal(shots, 1);
  assert.ok(clip.range.headAngle(clip.you) < 1, "it looks at you");
});

test("results count mistakes, most common first", () => {
  const list = recap.tally(["off", "slow", "off"]);
  assert.deepEqual(list.map((r) => [r.id, r.count]), [["off", 2], ["slow", 1]]);
  assert.ok(list[0].fix && math);
});

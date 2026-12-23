const test = require("node:test");
const assert = require("node:assert");
const { checkMap, play, average } = require("./helpers/map-player.js");
const { Range, Walker, level: levelOf } = globalThis.AT;
const map = levelOf("lereng");
const see = ([ax, az, ay = 0], [bx, bz, by = 0], crouch = 0) => map.ray({ x: ax, y: ay + 1.6 - crouch, z: az }, { x: bx - ax, y: by - ay + crouch, z: bz - az }) >= 1;

checkMap("lereng");

test("gates, terrace and gallery see what they should", () => {
  assert.equal(see([15, 19], [15, 33.9]), true, "A main looks into the site");
  assert.equal(see([15, 19], [-18, 34]), false);
  assert.equal(see([24.4, 32.4, 2.2], [15, 31]), true, "the gallery sees the A gate");
  assert.equal(see([24.4, 32.4, 2.2], [15, 31], 0.45), false, "crouching behind its rail hides you");
  assert.equal(see([-1, 28, 1.75], [0, 41]), true, "the terrace looks into top mid");
  assert.equal(see([1, 17], [1, 34]), false, "nobody looks across the terrace from the ground");
});

test("both stairs and the gallery can be climbed, and you can drop off the terrace", () => {
  const r = new Range(0.2);
  r.level = map;
  const w = new Walker(r);
  const go = (x, z, y, yaw, n) => { w.placeAt(x, z, y); Object.assign(r, { yaw, wishAhead: 1 }); for (let i = 0; i < n; i++) w.step(1 / 60); return w.feet; };
  assert.equal(go(-4.5, 17.4, 0, 0, 70), 1.75, "south stairs");
  assert.equal(go(2.5, 34, 0, 180, 70), 1.75, "north stairs");
  assert.equal(go(27, 40.6, 0, 180, 80), 2.2, "gallery");
  assert.equal(go(-1, 28, 1.75, 0, 60), 0, "off the edge");
});

test("rounds on the hillside can be won, and levels matter", () => {
  const o = { mapId: "lereng" };
  const wins = { attack: average("attack", 1, o), hard: average("attack", 10, o), defend: average("defend", 1, o), retake: average("retake", 1, o) };
  console.log("lereng wins of 6:", JSON.stringify(wins));
  assert.ok(wins.attack >= 3.5 && wins.hard < wins.attack - 1, "attack");
  assert.ok(wins.defend >= 2.5 && wins.retake >= 2.5, "defend and retake");
  assert.equal(play("defend", 1, { mapId: "lereng", idle: true }).wins, 0);
});

const test = require("node:test");
const assert = require("node:assert");
require("../src/game/governor.js");
const { Governor } = globalThis.AT;

const feed = (g, frames, gap, cost) => {
  for (let i = 0; i < frames; i++) g.add(typeof gap === "function" ? gap(i) : gap, cost);
};

test("a smooth picture stays at full size, even when drawing takes most of a frame", () => {
  const g = new Governor();
  g.limit(1);
  feed(g, 800, 16.7, 13);
  assert.equal(g.scale, 1);
});

test("missed frames make the picture smaller, and it recovers later", () => {
  const g = new Governor();
  g.limit(1);
  feed(g, 40, (i) => (i % 4 ? 16.7 : 33), 15);
  assert.ok(g.scale < 1);
  feed(g, 2000, 16.7, 5);
  assert.equal(g.scale, 1);
});

test("without a drawing timer it still reacts to late frames", () => {
  const g = new Governor();
  g.limit(1);
  feed(g, 40, (i) => (i % 2 ? 16.7 : 33), null);
  assert.ok(g.scale < 1);
});

test("one long pause, like switching tabs, changes nothing", () => {
  const g = new Governor();
  g.limit(1);
  feed(g, 400, (i) => (i === 50 ? 5000 : 16.7), 8);
  assert.equal(g.scale, 1);
});

test("it never goes above what the graphics setting allows", () => {
  const g = new Governor();
  g.limit(0.77);
  feed(g, 4000, 16.7, 1);
  assert.equal(g.scale, 0.77);
});

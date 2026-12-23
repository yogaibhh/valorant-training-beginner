const test = require("node:test");
const assert = require("node:assert");
for (const f of ["core/math", "features/positioning/solver", "features/positioning/maps"]) require(`../src/${f}.js`);
const { positioning: P, positioningMaps: maps } = globalThis.AT;

const simple = { width: 20, height: 10, walls: [[8, 3, 1, 4]], spike: { x: 15, y: 5 },
  enemies: [{ name: "kiri", x: 1, y: 5 }] };

test("walls block sight and corners do not", () => {
  assert.equal(P.sees(simple, { x: 1, y: 5 }, { x: 15, y: 5 }), false);
  assert.equal(P.sees(simple, { x: 1, y: 5 }, { x: 15, y: 0.5 }), true);
  assert.equal(P.sees(simple, { x: 1, y: 1 }, { x: 1, y: 9 }), true);
});

test("a spot by cover beats the open", () => {
  assert.ok(P.grade(simple, { x: 9.6, y: 7.9 }).score > P.grade(simple, { x: 5, y: 9 }).score);
});

for (const map of maps) {
  test(`map ${map.id} is playable and has a sensible answer`, () => {
    for (const p of map.enemies.concat(map.spike)) assert.equal(P.blocked(map, p), false, JSON.stringify(p));
    const b = P.best(map);
    assert.equal(b.seen.length, 1);
    assert.ok(b.cover <= 1.5, `cover ${b.cover}`);
    assert.ok(b.spike, "sees spike");
    assert.ok(b.nearest >= 5, `nearest ${b.nearest}`);
    // The map must be a real choice: most of the floor should not score well.
    let good = 0, all = 0;
    for (let x = 0.5; x < map.width; x++) for (let y = 0.5; y < map.height; y++) {
      if (P.blocked(map, { x, y })) continue;
      all++;
      if (P.grade(map, { x, y }).score >= 80) good++;
    }
    assert.ok(good / all < 0.4 && good > 0, `${good} of ${all}`);
  });
}

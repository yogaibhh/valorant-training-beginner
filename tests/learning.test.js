const test = require("node:test");
const assert = require("node:assert");
globalThis.AT = { dom: {} };
for (const f of ["core/math", "features/positioning/solver", "features/positioning/maps", "features/positioning/view",
  "features/game-sense/questions", "features/game-sense/quiz", "features/program/program"]) require(`../src/${f}.js`);
const { questions, quiz, program, positioning, positioningMaps, positioningView, math } = globalThis.AT;

test("questions are complete and unique", () => {
  assert.equal(new Set(questions.map((q) => q.id)).size, questions.length);
  for (const q of questions) {
    assert.equal(q.options.length, 3, q.id);
    assert.equal(new Set(q.options).size, 3, q.id);
    assert.ok(q.text && q.why && ["skill", "ronde"].includes(q.topic), q.id);
    assert.ok(!/[\u2013\u2014]/.test(q.text + q.why + q.options.join("")), q.id);
  }
  for (const t of ["skill", "ronde"]) assert.ok(questions.filter((q) => q.topic === t).length >= 8);
});

test("missed questions come back first, known ones last", () => {
  const memory = Object.fromEntries(questions.map((q) => [q.id, true]));
  memory.trade = false;
  delete memory.eco;
  const got = quiz.pick(questions, memory, math.rng(1), 8).map((q) => q.id);
  assert.deepEqual(got.slice(0, 2), ["trade", "eco"]);
});

test("program ticks per day and counts active days", () => {
  const d = new Date(2026, 11, 23);
  let log = program.mark({}, d, "aim", true);
  log = program.mark(log, d, "aim", true);
  assert.deepEqual(program.doneToday(log, d), ["aim"]);
  assert.deepEqual(program.doneToday(log, new Date(2026, 11, 24)), []);
  log = program.mark(log, new Date(2026, 11, 20), "dm", true);
  log = program.mark(log, new Date(2026, 11, 10), "dm", true);
  assert.equal(program.activeDays(log, d), 2);
  assert.deepEqual(program.doneToday(program.mark(log, d, "aim", false), d), []);
});

test("mirrored maps keep their scores and rename directions", () => {
  const m = positioningMaps[0];
  const f = positioningView.mirror(m, true, true);
  const p = { x: 16, y: 11 };
  assert.equal(positioning.evaluate(f, { x: m.width - p.x, y: m.height - p.y }).raw.toFixed(3), positioning.evaluate(m, p).raw.toFixed(3));
  assert.equal(f.enemies[0].name, "lorong kanan");
  assert.equal(f.enemies[1].name, "pintu bawah");
});

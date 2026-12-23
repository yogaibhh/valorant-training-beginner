const test = require("node:test");
const assert = require("node:assert");
globalThis.AT = {};
for (const f of ["core/math", "core/store", "core/sensitivity", "game/level", "game/nav", "game/hearing", "game/range", "features/training/drills", "features/training/walker", "features/training/movement", "features/training/counter-strafe",
  "features/training/cover-run", "features/training/flash", "features/training/listen", "features/recoil/weapons.data", "features/recoil/recoil.data", "features/recoil/stance.data", "features/recoil/recoil-model", "features/recoil/recoil-drills",
  "features/duel/fight-drill", "features/duel/duel", "features/maps/dermaga.data", "features/maps/preaim", "features/abilities/kits.data", "features/abilities/toolbelt", "features/recap/reasons", "features/recap/black-box",
  "features/maps/map-bot", "features/deathmatch/rival", "features/deathmatch/deathmatch", "features/progress/progress", "features/progress/backup", "features/warmup/plan"]) require(`../src/${f}.js`);
const { progress, backup, warmup, store, recap, drills } = globalThis.AT;
const NOW = new Date(2026, 11, 24, 15).getTime();
const ago = (days, hour = 12) => new Date(2026, 11, 24 - days, hour).getTime();
const fight = (days, more = {}) => ({ at: ago(days), kind: "deathmatch", shots: 100, landed: 40, heads: 14, moving: 5, kills: 20, deaths: 10, why: {}, ...more });
const metric = (id) => progress.METRICS.find((m) => m.id === id);

test("a match becomes a small record", () => {
  const dm = progress.record({ kind: "deathmatch", shots: 80, landed: 0.25, headshots: 0.4, onMove: 0.1, kills: 7, deaths: 9, why: ["off", "off", "blind"] }, 5);
  assert.deepEqual(dm, { at: 5, kind: "deathmatch", shots: 80, landed: 20, heads: 8, moving: 8, kills: 7, deaths: 9, why: { off: 2, blind: 1 } });
  const site = progress.record({ kind: "site", shots: 10, landed: 0, headshots: 0, onMove: 0, kills: 2, deaths: [{ why: "slow" }, {}] }, 5);
  assert.deepEqual([site.deaths, site.why], [0, { slow: 1 }], "map deaths do not count for kills per death");
  assert.equal(progress.record({ kind: "duel", shots: 0, landed: 0, headshots: 0, onMove: 0 }, 5).kills, 0);
});

test("days are pooled, empty days are left out, old ones drop off", () => {
  const data = { history: { hold: [{ at: ago(1), value: 400 }, { at: ago(1, 13), value: 500 }] }, sessions: [fight(45), fight(3, { heads: 10 }), fight(0, { heads: 0 }), fight(0, { heads: 20 })] };
  const head = progress.perDay(metric("headshots"), data, NOW, 30);
  assert.deepEqual(head.map((p) => p.value), [0.25, 0.25]);
  assert.ok(head[0].at < head[1].at);
  assert.deepEqual(progress.perDay(metric("reaction"), data, NOW, 30).map((p) => p.value), [450]);
  assert.deepEqual(progress.perDay(metric("kd"), { history: {}, sessions: [fight(0, { kind: "duel" })] }, NOW, 30), []);
  assert.equal(progress.perDay(metric("kd"), { history: {}, sessions: [fight(0, { deaths: 0, kills: 4 })] }, NOW, 30)[0].value, 4);
});

test("weeks are compared the right way round", () => {
  const data = { history: {}, sessions: [fight(9, { moving: 40, heads: 5 }), fight(2, { moving: 10, heads: 5 })] };
  assert.equal(progress.weekly(metric("moving"), data, NOW).trend, "better", "fewer moving shots is better");
  assert.equal(progress.weekly(metric("headshots"), data, NOW).trend, "same");
  assert.equal(progress.weekly(metric("kd"), { history: {}, sessions: [fight(1)] }, NOW).trend, null);
});

test("weak spots follow the evidence", () => {
  const top = (...r) => progress.weakSpots(r, NOW).map((w) => w.id);
  assert.deepEqual(top(fight(1)), [], "a good week has none");
  assert.deepEqual(top(fight(1, { moving: 35 })), ["stopping"]);
  assert.deepEqual(top(fight(1, { heads: 3 })), ["placement"]);
  assert.deepEqual(top(fight(1, { why: { blind: 5, fair: 5 } })), ["flash"]);
  assert.deepEqual(top(fight(1, { why: { blind: 1, fair: 1 } })), [], "two deaths prove nothing");
  assert.deepEqual(top(fight(1, { moving: 38, why: { crossfire: 3, behind: 1, fair: 8 } })), ["stopping", "cover"], "most work first");
  assert.deepEqual(top(fight(12, { moving: 40 })), [], "only this week counts");
  assert.ok(progress.weakSpots([fight(9, { moving: 40 }), fight(1, { moving: 22 })], NOW)[0].improving);
  assert.equal(progress.ready([fight(9)], NOW), false);
  assert.equal(progress.ready([fight(1)], NOW), true);
});

test("every death reason except a fair fight has a habit, and every habit a real drill", () => {
  const covered = progress.HABITS.flatMap((h) => h.reasons);
  assert.deepEqual(Object.keys(recap.REASONS).filter((id) => id !== "fair" && !covered.includes(id)), []);
  for (const h of progress.HABITS) for (const id of h.drills) assert.ok(drills.CATALOG[id], id);
});

test("the warm-up makes room for weak spots and keeps its length", () => {
  const ids = (weak, history = {}) => warmup.plan(history, "vandal", new Date(NOW), weak).filter((s) => s.kind === "drill").map((s) => s.id);
  const spot = (id) => progress.HABITS.find((h) => h.id === id);
  assert.deepEqual(ids([]), ["micro", "flick", "strafe", "peek"]);
  assert.deepEqual(ids([spot("stopping")]), ["micro", "flick", "strafe", "counter"]);
  assert.deepEqual(ids([spot("cover"), spot("flash"), spot("reload")], { peek: [{ at: 5 }] }), ["micro", "flick", "info", "flash"]);
  assert.equal(warmup.plan({}, "vandal", new Date(NOW), [spot("cover"), spot("flash")]).length, 8);
});

test("a backup comes back exactly as it was", () => {
  const before = JSON.parse(JSON.stringify({ ...store.data, sens: 0.3, mainGun: "phantom", history: { "gun-vandal": [{ at: 1, value: 60 }], hold: [{ at: 2, value: 400 }] }, sessions: [fight(1, { why: { off: 2 } })],
    quiz: { "sage-1": true }, program: { "2026-12-24": ["warmup"] }, siteLevel: { warmup: 3 }, deathmatch: { bots: 13, level: 5 }, focus: { day: "x", text: "y" },
    finderRuns: [{ at: 1, center: 0.2, rows: [[1, 0.5]], recommended: 0.21 }] }));
  const got = backup.unpack(backup.pack(before, NOW));
  assert.deepEqual(got, { data: before, saved: NOW, results: 2 });
  store.replace(got.data);
  assert.equal(store.data.sens, 0.3);
  store.replace({});
  assert.deepEqual([store.data.sens, store.data.sessions], [0.201, []], "what a backup leaves out goes back to the start");
});

test("a damaged or edited backup cannot break the trainer", () => {
  assert.match(backup.unpack("{oops").error, /cannot be read/);
  assert.match(backup.unpack("[]").error, /not an Aim Yard/);
  assert.match(backup.unpack('{"app":"other","data":{}}').error, /not an Aim Yard/);
  assert.match(backup.unpack('{"app":"aim-yard","version":9,"data":{}}').error, /newer/);
  const bad = { sens: "fast", mainGun: "laser", kit: 4, volume: 9, duelLevel: 99, siteLevel: { attack: 2.5, defend: 3 }, extra: "<b>", history: { hold: [{ at: 1 }, null, { at: 1, value: 5 }], "<img>": [{ at: 1, value: 1 }] },
    sessions: [{ at: 1 }, fight(1)], deathmatch: { primary: "ghost", bots: 500, level: 4 }, program: { day: "x" } };
  const { data } = backup.unpack(JSON.stringify({ app: "aim-yard", version: 1, data: bad }));
  assert.deepEqual(data, { siteLevel: { defend: 3 }, deathmatch: { level: 4 }, history: { hold: [{ at: 1, value: 5 }] }, program: {}, sessions: [fight(1)] });
  backup.unpack('{"app":"aim-yard","version":1,"data":{"history":{"__proto__":[{"at":1,"value":1}]}}}');
  assert.equal({}[0], undefined);
});

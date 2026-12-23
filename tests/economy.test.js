const test = require("node:test");
const assert = require("node:assert");
globalThis.AT = {};
for (const f of ["core/math", "features/recoil/weapons.data", "features/recoil/recoil.data", "features/recoil/stance.data", "features/recoil/recoil-model", "features/economy/economy"]) require(`../src/${f}.js`);
const { economy, math } = globalThis.AT;
const { call, judge, price, reserve, lossBonus, sensible, Half, FULL } = economy;
const basket = (gun, shield = "none", kit = "none") => ({ gun, shield, kit });
const me = (credits, streak = 0, kept = null) => ({ credits, streak, kept });
const score = (kind, b, m) => judge(kind, b, m).score;

test("prices and bonuses match the game", () => {
  assert.equal(price(basket("vandal", "heavy", "none"), null), 3900);
  assert.equal(price(basket("vandal", "regen"), "vandal"), 650, "a kept gun is free");
  assert.deepEqual([0, 1, 2, 5].map(lossBonus), [1900, 2400, 2900, 2900]);
  assert.deepEqual([0, 1, 2].map(reserve), [2000, 1500, 1000]);
});

test("the kind of round follows the team", () => {
  assert.equal(call(1, 0, false), "pistol");
  assert.equal(call(2, 0, true), "bonus");
  assert.equal(call(2, 1, false), "save");
  assert.equal(call(5, 3, false), "full");
  assert.equal(call(5, 2, true), "save");
  assert.equal(call(12, 0, false), "last");
});

test("pistol and last rounds reward spending", () => {
  assert.equal(score("pistol", basket("ghost", "none", "some"), me(800)), 100);
  assert.equal(score("pistol", basket("sheriff"), me(800)), 100);
  assert.equal(score("pistol", basket("classic"), me(800)), 0);
  assert.equal(score("last", basket("vandal", "heavy", "all"), me(5000)), 100);
  assert.ok(score("last", basket("classic"), me(5000)) < 50);
  assert.equal(score("last", basket("spectre", "light"), me(2300)), 100);
});

test("a save keeps enough for a rifle and heavy shield after a loss", () => {
  assert.equal(score("save", basket("classic"), me(1900, 1)), 100);
  assert.equal(score("save", basket("classic", "light"), me(1900, 1)), 100);
  assert.equal(score("save", basket("ghost"), me(1900, 1)), 50, "100 too much");
  assert.equal(score("save", basket("spectre"), me(2400, 1)), 0);
  assert.equal(score("save", basket("classic"), me(300, 0)), 100, "nothing to spend, nothing wrong");
  assert.equal(score("save", basket("vandal", "heavy"), me(7000, 0)), 100, "rich enough for both rounds");
  assert.match(judge("save", basket("spectre"), me(2400, 1)).text, /3,200 next round.*700 too much/);
});

test("after a pistol win you bring an SMG and keep 2,000", () => {
  assert.equal(score("bonus", basket("spectre"), me(3700)), 100);
  assert.equal(score("bonus", basket("classic"), me(3700)), 50);
  assert.equal(score("bonus", basket("vandal"), me(3700)), 0);
});

test("a full buy is gun, shield, abilities in that order", () => {
  const full = (b, credits = 5000) => score("full", b, me(credits));
  assert.equal(full(basket("phantom", "heavy", "some")), 100);
  assert.equal(full(basket("vandal", "heavy"), 3900), 100, "no money left for abilities is fine");
  assert.ok(full(basket("phantom", "none", "all")) < 85);
  assert.ok(full(basket("spectre", "heavy", "all")) < 85);
  assert.ok(full(basket("classic")) < 50);
  assert.equal(score("full", basket("vandal", "heavy", "some"), me(1500, 0, "vandal")), 100, "a kept rifle counts");
  assert.equal(score("full", basket("spectre", "light"), me(2300)), 100, "short on money but in with the team");
  assert.equal(score("full", basket("classic"), me(2300)), 0);
});

test("a whole half adds up, whoever buys", () => {
  let wins = 0;
  for (let seed = 1; seed <= 300; seed++) {
    const h = new Half(math.rng(seed));
    while (!h.done) {
      for (const p of [...h.team, ...h.others]) assert.ok(p.credits >= 0 && p.credits <= 9000);
      const r = h.play(sensible(h.kind, h.about(h.me)));
      assert.equal(r.after, Math.min(9000, r.credits - r.spent + r.pay.reduce((t, [, n]) => t + n, 0)));
      assert.ok(r.verdict.score >= 85, `seed ${seed} round ${r.round} ${r.kind} ${JSON.stringify(r.basket)} ${r.credits}: ${r.verdict.text}`);
    }
    assert.equal(h.log.length, 12);
    wins += h.wins;
  }
  assert.ok(Math.abs(wins / 3600 - 0.5) < 0.04, `won ${wins} of 3600`);
});

test("halves show every kind of round, and bad habits score badly", () => {
  const kinds = {};
  let greedy = 0, stingy = 0;
  for (let seed = 1; seed <= 100; seed++) {
    const g = new Half(math.rng(seed)), s = new Half(math.rng(seed));
    while (!g.done) {
      kinds[g.kind] = (kinds[g.kind] || 0) + 1;
      const best = ["vandal", "spectre", "sheriff", "ghost", "classic"].find((id) => price(basket(id), g.me.kept) <= g.me.credits);
      g.play(basket(best));
      s.play(basket("classic"));
    }
    greedy += g.score / 100;
    stingy += s.score / 100;
  }
  assert.deepEqual(Object.keys(kinds).sort(), ["bonus", "full", "last", "pistol", "save"]);
  assert.ok(kinds.save > 100 && kinds.full > 300, JSON.stringify(kinds));
  assert.ok(greedy < 75 && stingy < 60, `${greedy} ${stingy}`);
  assert.ok(FULL === 3900);
});

test("advice names the weakest kind of round", () => {
  const r = (kind, s) => ({ kind, verdict: { score: s } });
  assert.match(economy.advice([r("full", 100), r("save", 0)]), /save round/);
  assert.match(economy.advice([r("full", 90)]), /You know when/);
});

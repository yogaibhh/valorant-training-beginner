// Money in a half of Valorant: what a round pays, which kind of round it is for
// your team, and whether what you bought fits. Checked against patch 13.11.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const { clamp } = AT.math;

  const START = 800, CAP = 9000, WIN = 3000, KILL = 200, PLANT = 300, SURVIVED = 1000; // SURVIVED replaces the loss bonus
  const LOSS = [1900, 2400, 2900];
  const ROUNDS = 12;
  const RIFLE = 2900;
  const FULL = RIFLE + 1000;  // rifle and heavy shield
  const MAIN = 2000;          // guns from this price on carry a full buy
  const SMG = 1100;           // the cheapest one
  const SHIELDS = [{ id: "none", name: "No shield", cost: 0 }, { id: "light", name: "Light", cost: 400 }, { id: "regen", name: "Regen", cost: 650 }, { id: "heavy", name: "Heavy", cost: 1000 }];
  const KITS = [{ id: "none", name: "None", cost: 0 }, { id: "some", name: "One or two", cost: 300 }, { id: "all", name: "All", cost: 600 }];
  const gun = (id) => AT.recoil.find(id);
  const find = (list, id) => list.find((x) => x.id === id);
  const money = (n) => n.toLocaleString("en-US");

  // streak: rounds lost in a row so far. What losing the next one pays.
  const lossBonus = (streak) => LOSS[Math.min(streak, LOSS.length - 1)];
  // Leave this much and you can buy rifle and heavy shield next round, even after a loss.
  const reserve = (streak) => Math.max(0, FULL - lossBonus(streak));
  const canFullBuy = (p) => p.credits + (p.kept ? RIFLE : 0) >= FULL;

  // What this round is for your team.
  function call(round, ready, wonPistol) {
    if (round === 1) return "pistol";
    if (round === ROUNDS) return "last";
    if (ready >= 3) return "full";
    return round === 2 && wonPistol ? "bonus" : "save";
  }

  // basket: { gun, shield, kit }. A gun you kept from last round costs nothing.
  function price(basket, kept) {
    return (basket.gun === kept ? 0 : gun(basket.gun).cost) + find(SHIELDS, basket.shield).cost + find(KITS, basket.kit).cost;
  }

  const verdict = (score, text) => ({ score, text });

  // A full buy: a real gun first, then a shield, then abilities.
  function judgeFull(basket, left) {
    const main = gun(basket.gun).cost >= MAIN;
    const armour = { heavy: 35, regen: 35, light: 20, none: 0 }[basket.shield];
    const tools = basket.kit !== "none" || left < 300;
    const score = (main ? 50 : 10) + armour + (tools ? 15 : 0);
    if (!main) return verdict(score, "Your team is buying and you can afford a rifle, so bring one.");
    if (armour === 0) return verdict(score, "Never buy a rifle without a shield. Without one, three body shots from a Vandal take you down instead of four.");
    if (!tools) return verdict(score, `Good gun and shield, but you kept ${money(left)}. Spend some of it on abilities, they win rounds too.`);
    if (armour < 35) return verdict(score, "Good, but take the bigger shield when you can afford it.");
    return verdict(100, "Rifle, shield and abilities. That is a full buy.");
  }

  // Short on money while the team buys: bring the best you can.
  function judgeShort(basket, spent, me) {
    const armed = basket.gun !== "classic", share = me.credits ? spent / me.credits : 1;
    if (share >= 0.6 && (armed || basket.shield !== "none")) return verdict(100, "Your team is buying, so you go along with the best you can afford. In a match, also ask for a gun from someone richer.");
    if (share >= 0.3) return verdict(50, "Your team is all in this round. You held back money that would have helped now.");
    return verdict(0, "Your team is buying. If you save alone, it is four against five this round, and next round you are the odd one out again.");
  }

  // me: { credits, kept, streak }. Returns { score 0 to 100, text }.
  function judge(kind, basket, me) {
    const spent = price(basket, me.kept), left = me.credits - spent;
    const next = left + lossBonus(me.streak);
    if (kind === "pistol") {
      if (left <= 300) return verdict(100, "Right. In the pistol round you spend nearly everything, because the next round pays far more than you can carry over.");
      return left <= 500 ? verdict(60, `You kept ${money(left)}. A light shield, a better pistol or abilities would have helped more.`)
        : verdict(0, `You kept ${money(left)}. Saving in the pistol round gives you nothing: spend it on a light shield, a pistol or abilities.`);
    }
    if (kind === "full" || kind === "last") {
      const v = canFullBuy(me) ? judgeFull(basket, left) : judgeShort(basket, spent, me);
      if (kind === "full") return v;
      return v.score >= 85 ? verdict(v.score, "Right. At half-time everyone goes back to 800, so nothing you keep is worth anything.")
        : verdict(v.score, `Last round before half-time. The ${money(left)} you kept is gone after this round, so spend all you can.`);
    }
    const keep = reserve(me.streak), over = Math.max(0, Math.min(spent, keep - left));
    if (over > 0) {
      const text = `If you lose, you have ${money(next)} next round. Rifle and heavy shield cost ${money(FULL)}, so you spent ${money(over)} too much.`;
      return verdict(over <= 300 ? 50 : 0, text);
    }
    if (kind === "bonus" && !me.kept && gun(basket.gun).cost < SMG && me.credits - keep >= SMG) {
      return verdict(50, `You won the pistol round, so they are short on money. You could keep ${money(keep)} and still buy an SMG to beat them with.`);
    }
    if (kind === "bonus") return verdict(100, `Right. A cheaper gun beats their pistols, and even after a loss you have ${money(next)} next round.`);
    return verdict(100, next >= FULL ? `Right. Even if you lose, you have ${money(next)} next round, enough for rifle and heavy shield.`
      : `Right. Even saving everything gives you only ${money(next)} after a loss, so every credit counts.`);
  }

  // What a sensible player buys, used for everyone but you.
  function sensible(kind, me) {
    const at = (g, shield, kit) => ({ gun: g, shield, kit });
    const fits = (options, budget) => options.find((b) => price(b, me.kept) <= budget) || at(me.kept || "classic", "none", "none");
    const main = me.kept || "vandal", rest = [at("spectre", "light", "some"), at("spectre", "light", "none"), at("spectre", "none", "none"), at("stinger", "none", "none")];
    const small = [at(me.kept || "sheriff", "none", "none"), at("ghost", "none", "none"), at("classic", "none", "some")];
    if (kind === "pistol") return at("ghost", "none", "some");
    if (kind === "full" || kind === "last") return fits([at(main, "heavy", "all"), at(main, "heavy", "some"), at(main, "heavy", "none"), at(main, "light", "none"), ...rest, ...small], me.credits);
    const budget = me.credits - reserve(me.streak);
    return fits(kind === "bonus" ? [...rest, ...small] : small, budget);
  }

  const worth = (basket) => gun(basket.gun).cost + find(SHIELDS, basket.shield).cost + find(KITS, basket.kit).cost;
  const describe = (average) => (average >= 3300 ? "a full buy" : average >= 1500 ? "a light buy" : "almost nothing");

  // Twelve rounds with four teammates against five others.
  class Half {
    constructor(rand, names = ["Kite", "Moss", "Pike", "Fern"]) {
      this.rand = rand;
      const player = (name) => ({ name, credits: START, kept: null });
      this.me = player("You");
      this.team = [this.me, ...names.map(player)];
      this.others = Array.from({ length: 5 }, () => player("Enemy"));
      this.attacking = rand() < 0.5;
      Object.assign(this, { round: 1, streak: 0, theirStreak: 0, wonPistol: false, log: [] });
    }

    get done() { return this.round > ROUNDS; }
    get ready() { return this.team.filter(canFullBuy).length; }
    get kind() { return call(this.round, this.ready, this.wonPistol); }
    get wins() { return this.log.filter((r) => r.won).length; }
    get score() { return this.log.length ? Math.round(this.log.reduce((t, r) => t + r.verdict.score, 0) / this.log.length) : 0; }
    about(p, streak = this.streak) { return { credits: p.credits, kept: p.kept, streak }; }

    // Buys for everyone, plays the round, and pays them.
    play(basket) {
      const { rand, me, team, others, kind, streak } = this;
      const before = me.credits, spent = price(basket, me.kept);
      if (spent > before) throw new Error("Not enough credits");
      const result = { round: this.round, kind, credits: before, spent, basket, ready: this.ready, streak, verdict: judge(kind, basket, this.about(me)) };
      const theirKind = call(this.round, others.filter(canFullBuy).length, this.round === 2 && !this.wonPistol);
      const buy = (p, b) => { p.credits -= price(b, p.kept); p.holds = b; return worth(b); };
      const mine = buy(me, basket);
      const ours = (mine + team.slice(1).reduce((t, p) => t + buy(p, sensible(kind, this.about(p))), 0)) / 5;
      const theirs = others.reduce((t, p) => t + buy(p, sensible(theirKind, this.about(p, this.theirStreak))), 0) / 5;
      const won = rand() < clamp(0.5 + (ours - theirs) / 7000, 0.12, 0.88);
      const planted = rand() < (won === this.attacking ? 0.75 : 0.4);
      const pay = this._pay(team, won, this.attacking, planted, streak);
      this._pay(others, !won, !this.attacking, planted, this.theirStreak);
      Object.assign(result, { won, enemies: describe(theirs), pay, after: me.credits, keptGun: me.kept });
      this.streak = won ? 0 : streak + 1;
      this.theirStreak = won ? this.theirStreak + 1 : 0;
      if (this.round === 1) this.wonPistol = won;
      this.log.push(result);
      this.round++;
      return result;
    }

    // Returns the lines on your own pay slip: [text, credits].
    _pay(side, won, attacking, planted, streak) {
      let slip = null;
      for (const p of side) {
        const kills = Math.floor(this.rand() * (won ? 2.6 : 1.9));
        // Losing players only live through a round that ended on time or with the spike.
        const lived = won ? this.rand() < 0.55 : (attacking ? !planted : planted) && this.rand() < 0.2;
        const lines = [won ? ["Round won", WIN] : lived ? ["Lost, but you survived: no loss bonus", SURVIVED] : [streak ? `Loss bonus, ${Math.min(streak + 1, 3)} in a row` : "Loss bonus", lossBonus(streak)]];
        if (kills) lines.push([kills > 1 ? `${kills} kills` : "1 kill", kills * KILL]);
        if (attacking && planted) lines.push(["Spike planted", PLANT]);
        p.credits = Math.min(CAP, p.credits + lines.reduce((t, [, n]) => t + n, 0));
        p.kept = lived && gun(p.holds.gun).cost >= MAIN ? p.holds.gun : null;
        slip = slip || lines;
      }
      return slip;
    }
  }

  // The kind of round you got wrong most, and what to remember.
  const LESSONS = {
    pistol: "In the pistol round, spend nearly everything.",
    bonus: "After winning the pistol round, buy an SMG but keep about 2,000.",
    save: "Before you buy on a save round, look at what you have next round if you lose. Below 3,900 is too little.",
    full: "When three of you can afford rifles, buy too: gun first, then shield, then abilities.",
    last: "In the last round before half-time, spend everything.",
  };
  function advice(log) {
    const missed = {};
    for (const r of log) missed[r.kind] = (missed[r.kind] || 0) + 100 - r.verdict.score;
    const [kind, points] = Object.entries(missed).sort((a, b) => b[1] - a[1])[0] || [null, 0];
    return points >= 40 ? LESSONS[kind] : "You know when to spend and when to wait. In a match, check your team's credits at the start of every round.";
  }

  AT.economy = { START, CAP, FULL, ROUNDS, MAIN, SHIELDS, KITS, LESSONS, lossBonus, reserve, canFullBuy, call, price, judge, sensible, advice, Half, money };
})(globalThis);

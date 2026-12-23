// Three bots, one magazine: spray the first, then drag the spray to the next.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const { between } = AT.math;
  const { makeBot } = AT.world;
  const { damageAt } = AT.recoil;
  const ROUNDS = 6;
  const DISTANCE = { SMG: 8, Sidearm: 7, Rifle: 9, Heavy: 9 };

  class TransferDrill extends AT.recoilDrills.GunDrill {
    constructor(range, rand, weapon) {
      super(range, rand, weapon);
      Object.assign(this, { round: 0, kills: 0, first: 0, cleared: 0 });
      this._spawn();
    }

    _spawn() {
      this.round++;
      const far = DISTANCE[this.weapon.category];
      const gap = between(this.rand, 6, 10);
      this.range.bots = [-gap, 0, gap].map((yaw) => Object.assign(makeBot(yaw, far), { health: 150 }));
      this.range.marks = [];
      this.downThisRound = 0;
      this.emptyAt = null;
    }

    land(traces) {
      let best = null;
      for (const t of traces) {
        this.bullets++;
        this.range.marks.push(Object.assign({ hit: Boolean(t.zone) }, t.point));
        if (!t.zone) continue;
        this.hits++;
        const bot = t.bot;
        bot.health -= damageAt(this.weapon, Math.hypot(bot.x, bot.z), t.zone);
        best = t.zone === "head" ? "head" : best || "body";
        if (bot.health <= 0 && this.range.bots.includes(bot)) {
          this.range.bots = this.range.bots.filter((b) => b !== bot);
          this.kills++;
          this.downThisRound++;
          if (this.downThisRound === 1) this.first++;
        }
      }
      return best;
    }

    tick(now) {
      const over = this.gun.ammo === 0 || !this.range.bots.length;
      if (over && this.emptyAt === null) {
        this.emptyAt = now;
        this.held = false;
        if (!this.range.bots.length) this.cleared++;
        this.say(this.range.bots.length ? `${this.downThisRound} of 3` : "Clean, all three");
        if (this.gun.ammo < this.weapon.mag) this.gun.reload(now, 1.6);
      }
      if (this.emptyAt === null || now - this.emptyAt < 1.7) return;
      if (this.round >= ROUNDS) this.done = true;
      else this._spawn();
    }

    get remaining() {
      return null;
    }

    get progress() {
      return `Round ${this.round} of ${ROUNDS}     ${this.kills} kills`;
    }

    summary() {
      return { kind: "transfer", weapon: this.weapon, kills: this.kills, total: ROUNDS * 3, cleared: this.cleared, first: this.first,
        onTarget: this.bullets ? this.hits / this.bullets : 0 };
    }
  }

  function advice(s) {
    if (s.first < ROUNDS / 2) return "Often even the first target did not drop. Practise recoil on one target until it is steady.";
    if (s.kills < s.total * 0.6) return "After the first kill, move the mouse sideways while still pulling down. Do not let go of the trigger.";
    return "Smooth transfers. In a match, only do this up close. At range, stop and aim again.";
  }

  AT.transfer = { TransferDrill, ROUNDS, advice };
})(globalThis);

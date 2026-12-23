// Twelve one-on-one duels. The bot peeks from cover and shoots back, so
// moving, stopping, recoil and real damage all matter at once.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const { between, median, clamp, RAD } = AT.math;
  const { makeBot } = AT.world;
  const { FightDrill, HEALTH, TOP_LEVEL, value, format } = AT.fight;

  const ROUNDS = 12;
  const ROUND_LIMIT = 14;     // seconds
  const BOT_SPEED = 4.5;
  const HOME = { z: 3, half: 0.7, top: 1.2 }; // the player's own cover
  const FAR_HALF = 0.8;
  const SPAN = { Rifle: [11, 18], SMG: [8, 13], Sidearm: [8, 14], Heavy: [10, 16], Shotgun: [5, 8], Sniper: [14, 20] };

  class DuelDrill extends FightDrill {
    constructor(range, rand, weapon, level) {
      super(range, rand, weapon, level, ROUNDS);
      this.times = [];
      this.deaths = [];
      this.startRound(0);
    }

    startRound(now) {
      const { range, rand } = this;
      const z = between(rand, ...SPAN[this.weapon.category]);
      const x = between(rand, -0.1, 0.1) * z;
      this.freshRound(now);
      this.enemyHp = HEALTH;
      this.seenAt = null;
      this.walker.reset();
      this.far = { x, z: z - 0.6, half: FAR_HALF, top: 1.2 };
      range.walls = [Object.assign({ x: 0 }, HOME), this.far];
      this.box = new AT.BlackBox(AT.yardLevel(range.walls.map((w) => Object.assign({}, w)))); // the originals move with you
      this.walker.area = { side: 5, back: 2.5, ahead: Math.min(6, this.far.z - 2) };
      this.bot = Object.assign(makeBot(0, z), { x, z });
      this.mind = { off: 0, side: 1, out: false, outAt: now + between(rand, 0.6, 1.8), backAt: 0, seen: 0, nextShot: 0, burst: 0 };
      range.bots = [this.bot];
    }

    wound(bot, damage) {
      this.enemyHp -= damage;
    }

    afterShot(now) {
      if (this.enemyHp > 0) return;
      if (this.seenAt !== null) this.times.push(now - this.seenAt);
      this.endRound(true, "Round won", now);
    }

    // The bot steps out of cover, fights, and hides again.
    fight(dt, now) {
      const m = this.mind;
      const seen = this.range.canSee(this.bot);
      if (seen && this.seenAt === null) this.seenAt = now;
      if (!m.out && now >= m.outAt) {
        m.out = true;
        m.side = this.rand() < 0.5 ? -1 : 1;
        m.backAt = now + between(this.rand, 2, 3.4);
      } else if (m.out && now >= m.backAt && !seen) {
        m.out = false;
        m.outAt = now + between(this.rand, 0.5, 1.4);
      }
      const want = m.out ? m.side * (FAR_HALF + 0.45) : 0;
      const step = clamp(want - m.off, -BOT_SPEED * dt, BOT_SPEED * dt);
      m.off += step;
      this.bot.x = this.far.x + m.off;
      const { eyeX, eyeZ } = this.range;
      this.box.frame(now, this.range, this.walker, [{ bot: this.bot, x: this.bot.x + eyeX, z: this.bot.z + eyeZ, y: 0, facing: Math.atan2(-this.bot.x, -this.bot.z) / RAD }]);
      if (this.botFires(this.bot, m, seen, step !== 0, dt, now)) this.deaths.push({ why: this.goDown({ bot: this.bot, name: "The bot", gun: "vandal" }, {}, now) });
      else if (now - this.startedAt > ROUND_LIMIT) this.endRound(false, "Too slow, time ran out", now);
    }

    get progress() {
      return `Duel ${Math.min(ROUNDS, this.round)} of ${ROUNDS}     Won ${this.wins}`;
    }

    summary() {
      return Object.assign(this.shares(), { kind: "duel", deaths: this.deaths, time: this.times.length ? median(this.times) : null });
    }
  }

  const nextLevel = (level, wins) => AT.fight.nextLevel(level, wins, 9, 4, ROUNDS);

  function advice(s) {
    if (s.onMove > 0.3) return "Many of your shots went off while you were still moving. Let go of the movement keys, then click.";
    if (s.landed < 0.25) return "Many shots missed. Fire 1 to 3 bullets, let the crosshair settle, then repeat.";
    if (s.headshots < 0.25) return "Most of your hits were body shots. Put the crosshair at head height before you leave the wall.";
    if (s.wins <= 6) return "Your aim lands. Now spend less time in the open: short burst, hide, swing again.";
    return "Clean duels. Do the same in a match: small swing, stop, shoot.";
  }

  AT.duel = { DuelDrill, ROUNDS, TOP_LEVEL, nextLevel, value, format, advice };
})(globalThis);

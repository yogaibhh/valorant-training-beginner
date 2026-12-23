// Twelve one-on-one duels. The bot peeks from cover and shoots back, so
// moving, stopping, recoil and real damage all matter at once.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const { between, median, clamp } = AT.math;
  const { makeBot } = AT.world;
  const { Gun, damageAt, stanceSpread } = AT.recoil;

  const ROUNDS = 12;
  const HEALTH = 150;
  const TOP_LEVEL = 10;
  const ROUND_LIMIT = 14;     // seconds
  const BOT_SPEED = 4.5;
  const HOME = { z: 3, half: 0.7, top: 1.2 }; // the player's own cover
  const FAR_HALF = 0.8;
  const SPAN = { Rifle: [11, 18], SMG: [8, 13], Sidearm: [8, 14], Heavy: [10, 16], Shotgun: [5, 8], Sniper: [14, 20] };
  const ramp = (level, from, to) => from + ((to - from) * (level - 1)) / (TOP_LEVEL - 1);

  class DuelDrill extends AT.recoilDrills.GunDrill {
    constructor(range, rand, weapon, level) {
      super(range, rand, weapon);
      Object.assign(this, { level, round: 0, wins: 0, losses: 0, triggers: 0, running: 0, landed: 0, times: [], pauseUntil: null });
      this.reaction = ramp(level, 1.15, 0.4);
      this.aim = ramp(level, 0.26, 0.6);
      this.headChance = ramp(level, 0.03, 0.16);
      this.walker = new AT.Walker(range);
      this.walker.top = weapon.kick.speed;
      this.walker.steadyBelow = weapon.kick.steadyBelow;
      this._startRound(0);
    }

    _startRound(now) {
      const { range, rand } = this;
      const z = between(rand, ...SPAN[this.weapon.category]);
      const x = between(rand, -0.1, 0.1) * z;
      this.round++;
      this.hp = HEALTH;
      this.enemyHp = HEALTH;
      this.gun = new Gun(this.weapon, rand);
      this.startedAt = now;
      this.firedMoving = false;
      this.firedAt = null;
      this.seenAt = null;
      this.walker.reset();
      range.marks = [];
      this.far = { x, z: z - 0.6, half: FAR_HALF, top: 1.2 };
      range.walls = [Object.assign({ x: 0 }, HOME), this.far];
      this.walker.area = { side: 5, back: 2.5, ahead: Math.min(6, this.far.z - 2) };
      this.bot = Object.assign(makeBot(0, z), { x, z });
      this.mind = { off: 0, side: 1, out: false, outAt: now + between(rand, 0.6, 1.8), backAt: 0, seen: 0, nextShot: 0, burst: 0 };
      range.bots = [this.bot];
    }

    _endRound(won, text, now) {
      if (won) this.wins++;
      else this.losses++;
      this.say(text);
      this.range.bots = [];
      this.gun.scoped = false;
      this.gun.burst = 0;
      this.pauseUntil = now + 1.1;
    }

    spread() {
      return stanceSpread(this.weapon.kick, this.walker);
    }

    pull(now) {
      if (this.pauseUntil !== null) return null;
      const moving = !this.walker.steady;
      const result = super.pull(now);
      if (!result) return null;
      this.triggers++;
      this.firedAt = now;
      if (moving) {
        this.running++;
        this.firedMoving = true;
      }
      return result;
    }

    land(traces, now) {
      let best = null;
      const metres = Math.hypot(this.bot.x, this.bot.z);
      for (const t of traces) {
        this.range.marks.push(Object.assign({ hit: Boolean(t.zone) }, t.point));
        if (!t.zone) continue;
        this.enemyHp -= damageAt(this.weapon, metres, t.zone);
        best = t.zone === "head" ? "head" : best || "body";
      }
      this.range.marks = this.range.marks.slice(-40);
      if (best) this.landed++;
      if (best === "head") this.heads++;
      if (this.enemyHp <= 0) {
        if (this.seenAt !== null) this.times.push(now - this.seenAt);
        this._endRound(true, "Round won", now);
      }
      return best;
    }

    reload(now) {
      if (this.pauseUntil === null && this.gun.ammo < this.weapon.mag) this.gun.reload(now);
    }

    tick(now, dt) {
      this.range.hurt = Math.max(0, (this.range.hurt || 0) - dt * 2.5);
      if (this.pauseUntil !== null) {
        if (now < this.pauseUntil) return;
        this.pauseUntil = null;
        if (this.round >= ROUNDS) this.done = true;
        else this._startRound(now);
        return;
      }
      this.walker.step(dt);
      this.gun.crouched = this.walker.crouched;
      if (this.gun.ammo === 0) this.gun.reload(now);
      this._think(dt, now);
      if (this.pauseUntil === null && now - this.startedAt > ROUND_LIMIT) this._endRound(false, "Too slow, time ran out", now);
    }

    // The bot steps out, needs time to react, then fires short bursts.
    _think(dt, now) {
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
      m.seen = seen ? m.seen + dt : Math.max(0, m.seen - 2 * dt);
      this.bot.flash = now < m.nextShot && now - (m.shotAt || -1) < 0.05;
      if (!seen || m.seen < this.reaction || now < m.nextShot) return;
      m.shotAt = now;
      m.burst = (m.burst + 1) % 4;
      m.nextShot = now + (m.burst ? 0.103 : 0.45);
      this.heard = true;
      const chance = this.aim * (1 - 0.5 * Math.min(1, this.walker.share)) * (step ? 0.3 : 1);
      if (this.rand() >= chance) return;
      this.hp -= this.rand() < this.headChance ? 160 : 40;
      this.range.hurt = 1;
      if (this.hp <= 0) this._endRound(false, this._reason(), now);
    }

    _reason() {
      if (this.firedMoving) return "Lost, you shot while moving";
      if (this.firedAt === null) return "Lost before you could shoot";
      return "Lost, hide again if you miss";
    }

    get remaining() {
      return null;
    }

    get progress() {
      return `Duel ${Math.min(ROUNDS, this.round)} of ${ROUNDS}     Won ${this.wins}`;
    }

    get status() {
      return `HP ${Math.max(0, this.hp)}     ${super.status}`;
    }

    summary() {
      const share = (n, of) => (of ? n / of : 0);
      return {
        kind: "duel", weapon: this.weapon, level: this.level, wins: this.wins, rounds: ROUNDS,
        onMove: share(this.running, this.triggers), landed: share(this.landed, this.triggers),
        headshots: share(this.heads, this.landed), time: this.times.length ? median(this.times) : null,
      };
    }
  }

  // Win nine to face a faster bot, win four or fewer to get a slower one.
  const nextLevel = (level, wins) => clamp(level + (wins >= 9 ? 1 : wins <= 4 ? -1 : 0), 1, TOP_LEVEL);
  const value = (s) => s.level * 100 + s.wins;
  const format = (v) => `Level ${Math.floor(v / 100)}, ${v % 100} wins`;

  function advice(s) {
    if (s.onMove > 0.3) return "Many of your shots went off while you were still moving. Let go of the movement keys, then click.";
    if (s.landed < 0.25) return "Many shots missed. Fire 1 to 3 bullets, let the crosshair settle, then repeat.";
    if (s.headshots < 0.25) return "Most of your hits were body shots. Put the crosshair at head height before you leave the wall.";
    if (s.wins <= 6) return "Your aim lands. Now spend less time in the open: short burst, hide, swing again.";
    return "Clean duels. Do the same in a match: small swing, stop, shoot.";
  }

  AT.duel = { DuelDrill, ROUNDS, TOP_LEVEL, nextLevel, value, format, advice };
})(globalThis);

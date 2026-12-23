// What every fight against bots that shoot back has in common: your health,
// your feet, rounds, and how a bot sees, reacts and fires.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const { clamp } = AT.math;
  const { Gun, damageAt, stanceSpread } = AT.recoil;
  const HEALTH = 150;
  const TOP_LEVEL = 10;
  const RECAP = 3;           // seconds after you go down
  const SKIP_AFTER = 0.8;    // seconds before a click ends the recap
  const ramp = (level, from, to) => from + ((to - from) * (level - 1)) / (TOP_LEVEL - 1);

  class FightDrill extends AT.recoilDrills.GunDrill {
    constructor(range, rand, weapon, level, rounds) {
      super(range, rand, weapon);
      Object.assign(this, { level, rounds, round: 0, wins: 0, losses: 0, triggers: 0, running: 0, landed: 0, pauseUntil: null });
      this.reaction = ramp(level, 0.95, 0.28);
      this.aim = ramp(level, 0.32, 0.78);
      this.headChance = ramp(level, 0.05, 0.3);
      this.walker = new AT.Walker(range);
      this.walker.top = weapon.kick.speed;
      this.walker.steadyBelow = weapon.kick.steadyBelow;
    }

    // Subclasses set the scene in startRound and run the bots in fight.
    freshRound(now) {
      this.round++;
      this.hp = HEALTH;
      this.gun = new Gun(this.weapon, this.rand);
      this.startedAt = now;
      this.replay = null;
      if (this.box) this.box.clear();
      this.range.marks = [];
    }

    endRound(won, text, now, pause = 1.1) {
      if (won) this.wins++;
      else this.losses++;
      this.say(text);
      this.range.bots = [];
      this.gun.scoped = false;
      this.gun.burst = 0;
      this.pauseUntil = now + pause;
    }

    // You are down: keep the last seconds, name the mistake, and pause for it.
    // Returns the id of the reason.
    goDown(killer, facts, now) {
      this.replay = this.box.clip(killer, now, Object.assign({ blind: false, reloading: this.gun.reloading, watchers: 1 }, facts));
      this.endRound(false, "", now, RECAP);
      return this.replay.reason.id;
    }

    // A click ends the recap and starts the next round.
    skip(now) {
      if (this.replay && this.pauseUntil !== null && now > this.replay.diedAt + SKIP_AFTER) this.pauseUntil = now;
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
      if (this.box) this.box.shot(now, moving);
      if (moving) this.running++;
      return result;
    }

    land(traces, now) {
      let best = null;
      for (const t of traces) {
        this.range.marks.push(Object.assign({ hit: Boolean(t.zone) }, t.point));
        if (!t.zone) continue;
        t.bot.hits = (t.bot.hits || 0) + 1;
        this.wound(t.bot, damageAt(this.weapon, Math.hypot(t.bot.x, t.bot.z), t.zone), now, t.zone);
        best = t.zone === "head" ? "head" : best || "body";
      }
      this.range.marks = this.range.marks.slice(-40);
      if (best) this.landed++;
      if (best && this.box) this.box.hit();
      if (best === "head") this.heads++;
      this.afterShot(now);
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
        if (this.round >= this.rounds) this.done = true;
        else this.startRound(now);
        return;
      }
      this.walker.step(dt);
      this.gun.crouched = this.walker.crouched;
      if (this.gun.ammo === 0) this.gun.reload(now);
      this.fight(dt, now);
    }

    // A bot needs time to react once it sees you, then fires short bursts.
    // Returns true when this bullet took you down.
    botFires(bot, m, seen, moving, dt, now) {
      m.seen = seen ? m.seen + dt : Math.max(0, m.seen - 2 * dt);
      if (!seen || m.seen < this.reaction * (m.slow || 1) || now < m.nextShot) return false;
      m.burst = (m.burst + 1) % 4;
      m.nextShot = now + (m.burst ? 0.103 : ramp(this.level, 0.45, 0.28));
      this.heard = bot;
      bot.shots = (bot.shots || 0) + 1;
      if (this.box) this.box.enemyShot(bot, now);
      const chance = this.aim * (1 - 0.5 * Math.min(1, this.walker.share)) * (moving ? 0.3 : 1);
      if (this.rand() >= chance) return false;
      this.hp -= this.rand() < this.headChance ? 160 : 40;
      this.range.hurt = 1;
      return this.hp <= 0;
    }

    get remaining() {
      return null;
    }

    get status() {
      return `HP ${Math.max(0, this.hp)}     ${super.status}`;
    }

    shares() {
      const share = (n, of) => (of ? n / of : 0);
      return {
        weapon: this.weapon, level: this.level, wins: this.wins, rounds: this.rounds, shots: this.triggers,
        onMove: share(this.running, this.triggers), landed: share(this.landed, this.triggers), headshots: share(this.heads, this.landed),
      };
    }
  }

  // Win enough rounds to face better bots, lose too many to get easier ones.
  // A perfect set skips a level.
  const nextLevel = (level, wins, up, down, perfect = Infinity) => clamp(level + (wins >= perfect ? 2 : wins >= up ? 1 : wins <= down ? -1 : 0), 1, TOP_LEVEL);
  const value = (s) => s.level * 100 + s.wins;
  const format = (v) => `Level ${Math.floor(v / 100)}, ${v % 100} wins`;

  AT.fight = { FightDrill, ramp, HEALTH, TOP_LEVEL, nextLevel, value, format };
})(globalThis);

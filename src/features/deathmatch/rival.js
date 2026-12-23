// A deathmatch bot: roams the map, fights whoever it sees (you or another
// bot), uses abilities and comes back after it goes down.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const { RAD, between } = AT.math;
  const { ramp, HEALTH } = AT.fight;
  const { damageAt } = AT.recoil;
  const LOOK_EVERY = 0.12;  // seconds between looking around
  const VIEW = 75;          // degrees to each side
  const CLOSE = 4;          // metres at which it notices you from any side
  const HEARS = 20;         // metres
  const STRAFE = 2.6;
  const DASH = { speed: 20, seconds: 0.2 };
  const GUNS = ["vandal", "phantom", "spectre", "bulldog", "guardian", "stinger", "sheriff", "ghost", "ares", "bucky"];
  const STRONG = ["operator", "marshal", "judge", "odin"]; // only for better bots

  class Rival extends AT.MapBot {
    constructor(game, name, skill) {
      super(game.map, 0, 0, 0, HEALTH);
      Object.assign(this, { game, name, skill, kills: 0, deaths: 0, alive: false, respawnAt: 0, safeUntil: 0 });
      this.reaction = ramp(skill, 1.05, 0.32);
      this.aim = ramp(skill, 0.24, 0.62);
      this.headChance = ramp(skill, 0.04, 0.2);
      this.lookIn = game.rand() * LOOK_EVERY;
    }

    enter(x, z, now) {
      const { rand } = this.game, guns = this.skill >= 5 ? GUNS.concat(STRONG) : GUNS;
      this.weapon = AT.recoil.find(guns[Math.floor(rand() * guns.length)]);
      Object.assign(this, { x, z, y: 0, hp: HEALTH, alive: true, target: null, known: null, seen: 0, burst: 0, nextShot: 0, ammo: this.weapon.mag,
        blindUntil: -9, lostAt: -9, shownUntil: -9, path: [], wait: 0, healing: 0, dash: null, strafing: false, phase: 0, side: 1, facing: rand() * 360 });
      this.skillAt = now + this._skillGap();
      this.bot.gun = this.weapon.id;
      this.bot.down = false;
    }

    _skillGap() {
      return between(this.game.rand, 7, 16) * ramp(this.skill, 1.5, 0.8);
    }

    update(dt, now) {
      const { game } = this;
      if (this.healing > 0) {
        const part = Math.min(this.healing, 20 * dt);
        this.healing -= part;
        this.hp = Math.min(HEALTH, this.hp + part);
      }
      this.lookIn -= dt;
      if (this.lookIn <= 0) {
        this.lookIn += LOOK_EVERY;
        this._look(now);
      }
      if (this.dash) this._dashOn(dt);
      if (now >= this.skillAt) this._useSkill(now);
      if (this.target) return this._fight(dt, now);
      this.seen = Math.max(0, this.seen - 2 * dt);
      const fire = game.belt.fireAt(this.x, this.z, this.y);
      if (fire && this.arrived) this._leave(fire);
      else if (this.arrived && this.wait <= 0 && now >= this.blindUntil) this._roam();
      if (this.ammo < this.weapon.mag / 2) this._reload(now);
      this.strafing = this.advance(false, dt, now, (t) => game.belt.batter(t));
    }

    // Keeps its target while it can see it, otherwise takes the nearest one in view.
    _look(now) {
      const { game } = this;
      if (now < this.blindUntil) {
        this.target = null;
        return;
      }
      const old = this.target;
      const open = (f) => f.alive && now >= f.safeUntil && game.sees(this, f);
      if (old && open(old)) return;
      this.target = null;
      let best = 32;
      for (const f of game.fighters) {
        if (f === this || !f.alive) continue;
        const d = Math.hypot(f.x - this.x, f.z - this.z);
        if (d >= best || (d > CLOSE && this._turnTo(f) > VIEW) || !open(f)) continue;
        this.target = f;
        best = d;
      }
      if (this.target !== old) {
        this.seen = 0;
        this.burst = 0;
      }
    }

    _turnTo(f) {
      return Math.abs(((AT.MapBot.heading([this.x, this.z], [f.x, f.z]) - this.facing + 540) % 360) - 180);
    }

    _fight(dt, now) {
      const { game, target: t } = this, { rand } = game;
      this.lostAt = now;
      this.path = []; // sidestepping leaves the old route behind
      this.known = { x: t.x, z: t.z, at: now };
      this.facing = AT.MapBot.heading([this.x, this.z], [t.x, t.z]);
      this.seen += dt;
      this.phase -= dt;
      if (this.phase <= 0) {
        this.strafing = !this.strafing;
        this.side = rand() < 0.5 ? -1 : 1;
        this.phase = this.strafing ? between(rand, 0.3, 0.65) : between(rand, 0.6, 1.2);
      }
      if (this.strafing) {
        const a = this.facing * RAD;
        if (!this._shift(Math.cos(a) * this.side * STRAFE * dt, -Math.sin(a) * this.side * STRAFE * dt)) this.phase = 0;
      }
      if (this.seen >= this.reaction && now >= this.nextShot) this._shoot(t, now);
    }

    _shoot(t, now) {
      const { game, weapon: w } = this, { rand } = game;
      if (this.ammo <= 0) return this._reload(now);
      this.ammo--;
      this.safeUntil = 0;
      this.burst = (this.burst + 1) % 4;
      this.nextShot = now + (w.auto && this.burst ? 1 / w.rate : Math.max(1 / w.rate, 0.42));
      game.fired(this, now);
      const far = Math.hypot(t.x - this.x, t.z - this.z), shotgun = w.category === "Shotgun";
      const reach = shotgun ? (far < 7 ? 1.6 : far < 12 ? 0.6 : 0.15) : Math.min(1, 1.25 - far / 45) * (w.auto ? 1 : 1.35);
      if (rand() >= this.aim * reach * (t.moving ? 0.6 : 1) * (this.strafing ? 0.45 : 1)) return;
      const head = !shotgun && rand() < this.headChance;
      game.hurt(t, damageAt(w, far, head ? "head" : "body") * (shotgun ? w.pellets * 0.55 : 1), this, { gun: w.id, head }, now);
    }

    _reload(now) {
      this.ammo = this.weapon.mag;
      this.nextShot = Math.max(this.nextShot, now + this.weapon.reload);
    }

    // Someone hit it, so it turns around.
    alarm(by, now) {
      if (this.target || now < this.blindUntil || !by || by === this) return;
      this.facing = AT.MapBot.heading([this.x, this.z], [by.x, by.z]);
      this.known = { x: by.x, z: by.z, at: now };
      this.lookIn = Math.min(this.lookIn, 0.05);
    }

    // A shot nearby makes it curious.
    hear(by) {
      if (this.target || this.game.rand() > 0.12 || Math.hypot(by.x - this.x, by.z - this.z) > HEARS || !this.game.mayPlan()) return;
      this.send(by.x, by.z, "hold");
    }

    _roam() {
      const { game } = this, { rand } = game;
      if (!game.mayPlan()) return;
      const prey = this.known || (rand() < 0.4 ? game.nearestTo(this) : null);
      const [x, z] = prey ? [prey.x, prey.z] : game.spots[Math.floor(rand() * game.spots.length)];
      this.known = null;
      this.send(x, z, "hold", between(rand, 0, 1));
    }

    _leave(fire) {
      if (!this.game.mayPlan()) return;
      const a = Math.atan2(this.x - fire.x, this.z - fire.z), r = fire.radius + 1.5;
      this.send(fire.x + Math.sin(a) * r, fire.z + Math.cos(a) * r, "hold");
    }

    // One step without a route. False if something is in the way.
    _shift(dx, dz) {
      const x = this.x + dx, z = this.z + dz, ground = this.level.groundAt(x, z, this.y);
      if (Math.abs(ground - this.y) > 0.35 || !this.level.canMove(this.x, this.z, x, z, this.y, 0.3)) return false;
      Object.assign(this, { x, z, y: ground });
      return true;
    }

    _dashOn(dt) {
      this.dash.left -= dt;
      for (let i = 0; i < 4; i++) if (!this._shift((this.dash.x * DASH.speed * dt) / 4, (this.dash.z * DASH.speed * dt) / 4)) break;
      if (this.dash.left <= 0) {
        this.dash = null;
        this.path = [];
      }
    }

    _useSkill(now) {
      const { game, target: t, known } = this, { rand, belt } = game;
      this.skillAt = now + 1; // look again soon if there was no use for one
      const goal = t || (known && now - known.at < 4 ? known : null);
      const done = () => (this.skillAt = now + this._skillGap());
      if (now < this.blindUntil) return;
      if (t && this.hp < 80) {
        const a = this.facing * RAD, side = rand() < 0.5 ? -1 : 1;
        this.dash = { x: Math.cos(a) * side, z: -Math.sin(a) * side, left: DASH.seconds };
        game.noise("dash", this);
        return done();
      }
      if (!goal) {
        if (this.hp >= 110) return;
        this.healing = 60;
        game.noise("heal", this);
        return done();
      }
      const far = Math.hypot(goal.x - this.x, goal.z - this.z);
      if (far < 6 || far > 24) return;
      const on = (k) => ({ x: this.x + (goal.x - this.x) * k, z: this.z + (goal.z - this.z) * k });
      const pick = rand();
      if (pick < 0.5) belt.throwFlash({ x: this.x, y: this.y + 1.7, z: this.z }, { ...on(0.7), y: 2.3 }, 0.85, now, false, this);
      else if (pick < 0.75 && !t) belt.lob("fire", this, on(1), now);
      else belt.lob("smoke", this, on(0.6), now);
      done();
    }
  }

  AT.Rival = Rival;
})(globalThis);

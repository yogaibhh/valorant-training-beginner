// A deathmatch bot: roams the map, fights whoever it sees (you or another
// bot), backs off to reload, plays one of the four roles and comes back after it goes down.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const { RAD, between } = AT.math;
  const { ramp, HEALTH } = AT.fight;
  const { damageAt } = AT.recoil;
  const LOOK_EVERY = 0.12;  // seconds between looking around
  const STOPS = 4;          // from this skill on it never fires while stepping aside
  const VIEW = 80;          // degrees to each side
  const CLOSE = 4;          // metres at which it notices you from any side
  const NOTICES = 0.35;     // of its curiosity, for each step or reload it hears
  const LISTENS = 0.45;     // seconds it stops to look where a noise came from
  const REMEMBERS = 4;      // seconds it still expects someone where it last saw them
  const HURT = 65;          // health at which it would rather hide
  const DASH = { speed: 20, seconds: 0.2 };
  const GUNS = ["vandal", "phantom", "spectre", "bulldog", "guardian", "stinger", "sheriff", "ghost", "ares", "bucky"];
  const STRONG = ["operator", "marshal", "judge", "odin"]; // only for better bots

  class Rival extends AT.MapBot {
    constructor(game, name, skill, kit) {
      super(game.map, 0, 0, 0, HEALTH);
      Object.assign(this, { game, name, skill, kit, kills: 0, deaths: 0, alive: false, respawnAt: 0, safeUntil: 0 });
      this.reaction = ramp(skill, 0.72, 0.17);
      this.ready = ramp(skill, 0.85, 0.45);     // share of that when it expected you
      this.aim = ramp(skill, 0.36, 0.92);
      this.tracking = ramp(skill, 0.6, 0.9);    // share that still hits someone running
      this.headChance = ramp(skill, 0.08, 0.42);
      this.gap = ramp(skill, 0.42, 0.24);       // seconds between bursts
      this.curious = ramp(skill, 0.12, 0.45);   // chance to go and look after a shot
      this.careful = ramp(skill, 0.1, 0.8);     // chance to back off when it should
      this.speed = ramp(skill, 4, 5.2);
      this.strafe = ramp(skill, 2.6, 4);
      this.lookIn = game.rand() * LOOK_EVERY;
    }

    enter(x, z, y, now) {
      const { rand } = this.game, guns = this.skill >= 5 ? GUNS.concat(STRONG) : GUNS;
      this.weapon = AT.recoil.find(guns[Math.floor(rand() * guns.length)]);
      Object.assign(this, { x, z, y, hp: HEALTH, alive: true, target: null, known: null, seen: 0, burst: 0, nextShot: 0, ammo: this.weapon.mag,
        blindUntil: -9, lostAt: -9, shownUntil: -9, path: [], wait: 0, healing: 0, dash: null, retreat: 0, coverAt: 0, quick: 1, strafing: false, phase: 0, side: 1, facing: rand() * 360 });
      this.skillAt = now + this._skillGap() / 2;
      this.bot.gun = this.weapon.id;
      this.bot.down = false;
    }

    _skillGap() {
      return between(this.game.rand, 7, 16) * ramp(this.skill, 1.5, 0.8);
    }

    update(dt, now) {
      const { game } = this;
      this.bot.alert = Boolean(this.target) || (this.arrived && now - this.lostAt < 3);
      this.bot.blind = now < this.blindUntil;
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
      if (this.retreat) return this._backOff(dt, now);
      if (this.target) return this._fight(dt, now);
      this.seen = Math.max(0, this.seen - 2 * dt);
      const fire = game.belt.fireAt(this.x, this.z, this.y);
      if (fire && this.arrived) this._leave(fire);
      else if (this.arrived && this.wait <= 0 && now >= this.blindUntil) this._roam();
      if (this.ammo < this.weapon.mag / 2) this._reload(now);
      this.strafing = this.advance(false, dt, now, (t) => game.belt.batter(t, this.x, this.z));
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
        this.quick = this.known && now - this.known.at < REMEMBERS ? this.ready : 1;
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
      if ((this.ammo <= 0 || this.hp < HURT) && now >= this.coverAt) {
        this.coverAt = now + 5;
        if (rand() < this.careful && this._hideFrom(t, now)) return;
      }
      const moving = this.sidestep(dt, rand);
      if (moving && this.skill >= STOPS) return; // stops first, then fires
      if (this.seen >= this.reaction * this.quick && now >= this.nextShot) this._shoot(t, now);
    }

    // Looks for a spot close by that the other one cannot see.
    _hideFrom(t, now) {
      const { game } = this, { rand } = game;
      if (!game.mayPlan()) return false;
      for (let i = 0; i < 14; i++) {
        const a = rand() * 2 * Math.PI, r = between(rand, 2, 6), x = this.x + Math.sin(a) * r, z = this.z + Math.cos(a) * r;
        if (!this.level.isFloor(x, z) || game.sees(t, { x, z, y: this.level.groundAt(x, z, this.y) })) continue;
        this.send(x, z, "hold");
        if (this.arrived || this.path.length > 8) continue;
        this.retreat = now + 3;
        return true;
      }
      return false;
    }

    // On the way to cover, then reload, patch up and go back to where the fight was.
    _backOff(dt, now) {
      this.lostAt = -9;
      if (!this.arrived && now < this.retreat) {
        this.strafing = this.advance(false, dt, now, (s) => this.game.belt.batter(s, this.x, this.z));
        return;
      }
      if (this.ammo < this.weapon.mag) this._reload(now);
      if (this.kit.id === "sentinel" && this.hp < HURT && this.skillAt - now < 6) {
        this.healing = 60;
        this.skillAt = now + this._skillGap();
        this.game.noise("heal", this);
      }
      Object.assign(this, { retreat: 0, target: null, strafing: false, wait: between(this.game.rand, 0.4, 1.4), lookIn: 0 });
      if (this.known) {
        this.facing = AT.MapBot.heading([this.x, this.z], [this.known.x, this.known.z]);
        this.known.at = now;
      }
    }

    _shoot(t, now) {
      const { game, weapon: w } = this, { rand } = game;
      if (this.ammo <= 0) return this._reload(now);
      this.ammo--;
      this.safeUntil = 0;
      this.burst = (this.burst + 1) % 4;
      this.nextShot = now + (w.auto && this.burst ? 1 / w.rate : Math.max(1 / w.rate, this.gap));
      game.fired(this, now);
      this.bot.shots = (this.bot.shots || 0) + 1;
      const far = Math.hypot(t.x - this.x, t.z - this.z), shotgun = w.category === "Shotgun";
      const reach = shotgun ? (far < 7 ? 1.6 : far < 12 ? 0.6 : 0.15) : Math.min(1, 1.25 - far / 45) * (w.auto ? 1 : 1.35);
      if (rand() >= this.aim * reach * (t.moving ? this.tracking : 1) * (this.strafing ? 0.45 : 1)) return;
      const head = !shotgun && rand() < this.headChance;
      game.hurt(t, damageAt(w, far, head ? "head" : "body") * (shotgun ? w.pellets * 0.55 : 1), this, { gun: w.id, head }, now);
    }

    _reload(now) {
      this.ammo = this.weapon.mag;
      this.nextShot = Math.max(this.nextShot, now + this.weapon.reload);
      this.bot.reloads = (this.bot.reloads || 0) + 1;
      this.bot.reloadTime = this.weapon.reload;
    }

    // Someone hit it, so it turns around.
    alarm(by, now) {
      if (this.target || now < this.blindUntil || !by || by === this) return;
      this.facing = AT.MapBot.heading([this.x, this.z], [by.x, by.z]);
      this.known = { x: by.x, z: by.z, at: now };
      this.lookIn = Math.min(this.lookIn, 0.05);
    }

    // Knows where someone is without seeing them.
    learn(f, now) {
      if (this.target || !this.alive) return;
      this.known = { x: f.x, z: f.z, at: now };
      this.facing = AT.MapBot.heading([this.x, this.z], [f.x, f.z]);
      this.lookIn = Math.min(this.lookIn, 0.05);
    }

    // A shot may make it come and look. Steps make it stop and turn around.
    hear(by, reach, now) {
      const { game } = this, far = Math.hypot(by.x - this.x, by.z - this.z);
      if (far > reach || this.target || this.retreat || now < this.blindUntil) return;
      const shot = reach > AT.hearing.REACH.step;
      if (game.rand() > this.curious * (shot ? 1 : NOTICES)) return;
      if (shot) {
        if (game.mayPlan()) this.send(by.x, by.z, "hold");
        return;
      }
      if (this.known && now - this.known.at < 1.5) return;
      this.learn(by, now);
      this.wait = Math.max(this.wait, LISTENS);
    }

    _roam() {
      const { game } = this, { rand } = game;
      if (!game.mayPlan()) return;
      const prey = this.known || (rand() < this.curious + 0.3 ? game.nearestTo(this) : null);
      const [x, z] = prey ? [prey.x, prey.z] : game.spots[Math.floor(rand() * game.spots.length)];
      this.known = null;
      this.send(x, z, "hold", between(rand, 0, 1));
    }

    _leave(fire) {
      if (!this.game.mayPlan()) return;
      const a = Math.atan2(this.x - fire.x, this.z - fire.z), r = fire.radius + 1.5;
      this.send(fire.x + Math.sin(a) * r, fire.z + Math.cos(a) * r, "hold");
    }

    _dashOn(dt) {
      this.dash.left -= dt;
      for (let i = 0; i < 4; i++) if (!this.shift((this.dash.x * DASH.speed * dt) / 4, (this.dash.z * DASH.speed * dt) / 4)) break;
      if (this.dash.left <= 0) {
        this.dash = null;
        this.path = [];
      }
    }

    // Each role has its own moment. Looks again shortly if this was not it.
    _useSkill(now) {
      this.skillAt = now + 0.4;
      if (now < this.blindUntil) return;
      const { target, known } = this, goal = target || (known && now - known.at < REMEMBERS ? known : null);
      const far = goal ? Math.hypot(goal.x - this.x, goal.z - this.z) : 0;
      if (this[`_${this.kit.id}`](goal, far, now)) this.skillAt = now + this._skillGap();
    }

    _controller(goal, far, now) {
      if (!goal || far < 6 || far > 24) return false;
      // Fire flushes out someone who hides, or someone who stands still.
      const burn = !this.target || (!goal.moving && this.game.rand() < 0.5);
      return burn ? this._lob("fire", goal, 1, now) : this._lob("smoke", goal, 0.6, now);
    }

    _initiator(goal, far, now) {
      if (goal) return far > 6 && far < 24 && this._flash(goal, now);
      const near = this.game.nearestTo(this);
      return Boolean(near) && Math.hypot(near.x - this.x, near.z - this.z) < 26 && this._lob("scan", near, 0.8, now);
    }

    _duelist(goal, far, now) {
      if (!this.target || this.hp >= 80) return Boolean(goal) && far > 6 && far < 24 && this._flash(goal, now);
      const a = this.facing * RAD, side = this.game.rand() < 0.5 ? -1 : 1;
      this.dash = { x: Math.cos(a) * side, z: -Math.sin(a) * side, left: DASH.seconds };
      this.game.noise("dash", this);
      return true;
    }

    _sentinel(goal, far, now) {
      if (goal) return far > 5 && this.hp < 110 && this.game.belt.barricade(this, this, AT.MapBot.heading([this.x, this.z], [goal.x, goal.z]), now);
      if (this.hp >= 110) return false;
      this.healing = 60;
      this.game.noise("heal", this);
      return true;
    }

    // `part` is how far along the way to the goal it lands.
    _towards(goal, part) {
      this.bot.throws = (this.bot.throws || 0) + 1;
      return { x: this.x + (goal.x - this.x) * part, z: this.z + (goal.z - this.z) * part };
    }

    _lob(id, goal, part, now) {
      this.game.belt.lob(id, this, this._towards(goal, part), now);
      return true;
    }

    _flash(goal, now) {
      this.game.belt.throwFlash({ x: this.x, y: this.y + 1.7, z: this.z }, { ...this._towards(goal, 0.7), y: 2.3 }, 0.85, now, false, this);
      return true;
    }
  }

  AT.Rival = Rival;
})(globalThis);

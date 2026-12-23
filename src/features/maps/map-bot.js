// One bot on the map: where it stands, where it is going, what it is up to.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const { RAD, between } = AT.math;
  const { FLOOR } = AT.world;
  const SPEED = 3.4;  // metres per second, better bots are faster
  const STRAFE = 2.6;
  const HOLD = 0.9;   // seconds it waits after losing sight of you
  const heading = (from, to) => Math.atan2(to[0] - from[0], to[1] - from[1]) / RAD;

  class MapBot {
    constructor(level, x, z, y, health) {
      Object.assign(this, { level, x, z, y, hp: health, seen: 0, nextShot: 0, burst: 0, speed: SPEED, strafe: STRAFE, phase: 0, side: 1, strafing: false, strayed: false, lastSeen: -9, lostAt: -9, blindUntil: -9, shownUntil: -9, job: "hold", path: [], wait: 0, busy: 0, watch: [x, z - 5] });
      this.bot = { x: 0, z: 0, feet: FLOOR + y, crate: 0, height: 1.6 };
    }

    // Which way it looks, in degrees.
    heading() {
      return this.facing;
    }

    // Walk somewhere on its own. `job` is what it does on arrival.
    send(x, z, job, wait = 0) {
      const { nav } = this.level, path = nav.route(this.x, this.z, x, z, this.y);
      // Pushed close to a corner? Then step back onto the route first.
      if (path.length && !nav.straight(this.x, this.z, this.y, ...path[0])) {
        const n = nav.nearest(this.x, this.z, this.y) || nav.nearest(this.x, this.z);
        path.unshift([n.i * nav.cell, n.j * nav.cell]);
      }
      Object.assign(this, { path, job, wait, busy: 0, strayed: false });
    }

    follow(points, job, wait) {
      Object.assign(this, { path: points.slice(), job, wait, busy: 0 });
    }

    get arrived() {
      return !this.path.length;
    }

    // Moves along the path unless it is fighting. Returns true while walking.
    advance(seesPlayer, dt, now, onBlocked) {
      const r = this.range;
      if (seesPlayer) {
        this.lostAt = now;
        this.facing = heading([this.x, this.z], [r.eyeX, r.eyeZ]);
        return false;
      }
      this.wait -= dt;
      if (this.wait > 0 || now - this.lostAt < HOLD || now < this.blindUntil) return false;
      if (this.arrived) {
        this.facing = heading([this.x, this.z], this.watch);
        return false;
      }
      if (this.strayed) this._rejoin();
      const [x, z] = this.path[0];
      const far = Math.hypot(x - this.x, z - this.z), step = Math.min(far, this.speed * dt);
      if (far > 0) {
        this.facing = heading([this.x, this.z], [x, z]);
        const nx = this.x + ((x - this.x) / far) * step, nz = this.z + ((z - this.z) / far) * step;
        if (this.level.extra.length && !this.level.canMove(this.x, this.z, nx, nz, this.y, 0.25)) {
          onBlocked(dt);
          return false;
        }
        this.x = nx;
        this.z = nz;
        this.y = this.level.groundAt(nx, nz, this.y);
      }
      if (far - step < 0.05) this.path.shift();
      return true;
    }

    // Steps aside between bursts. Returns true while moving, when it should not fire.
    sidestep(dt, rand) {
      this.phase -= dt;
      if (this.phase <= 0) {
        this.strafing = !this.strafing;
        this.side = rand() < 0.5 ? -1 : 1;
        this.phase = this.strafing ? between(rand, 0.22, 0.5) : between(rand, 0.4, 0.9);
      }
      if (!this.strafing) return false;
      const a = this.facing * RAD, far = this.side * this.strafe * dt;
      if (this.shift(Math.cos(a) * far, -Math.sin(a) * far)) this.strayed = true;
      else this.phase = 0;
      return true;
    }

    // One step without a route. False if something is in the way.
    shift(dx, dz) {
      const x = this.x + dx, z = this.z + dz, ground = this.level.groundAt(x, z, this.y);
      if (Math.abs(ground - this.y) > 0.35 || !this.level.canMove(this.x, this.z, x, z, this.y, 0.3)) return false;
      Object.assign(this, { x, z, y: ground });
      return true;
    }

    // Finds the way back to its route after sidestepping.
    _rejoin() {
      const { nav } = this.level, n = nav.nearest(this.x, this.z, this.y) || nav.nearest(this.x, this.z);
      this.strayed = false;
      this.path = [[n.i * nav.cell, n.j * nav.cell], ...nav.route(this.x, this.z, ...this.path[0], this.y), ...this.path.slice(1)];
    }

    // Puts the target the range knows about in the right place.
    sync(range) {
      this.range = range;
      this.bot.x = this.x - range.eyeX;
      this.bot.z = this.z - range.eyeZ;
      this.bot.feet = FLOOR + this.y;
      this.bot.looking = this.facing;
    }
  }

  AT.MapBot = MapBot;
  MapBot.heading = heading;
})(globalThis);

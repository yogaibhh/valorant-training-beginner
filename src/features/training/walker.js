// The player's own feet: running, stopping, crouching, jumping and bumping
// into walls. Run and stop speeds are close to a rifle in Valorant. Crouch
// speed, crouch depth and jump height are estimates.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const { clamp, RAD } = AT.math;
  const RUN = 5.4;          // metres per second with a rifle
  const SPEED_UP = 40;
  const SLOW_DOWN = 26;     // keys released
  const COUNTER = 40;       // tapping the other way: accurate again in about 0.1 s
  const AIR_CONTROL = 8;
  const STEADY = 0.275;     // share of run speed that still shoots straight
  const CROUCH_SPEED = 0.4;
  const CROUCH_DROP = 0.45; // metres the eye goes down
  const CROUCH_TIME = 0.15;
  const JUMP = 5.3;         // metres per second upwards
  const GRAVITY = 14;
  const LAND = 0.225;       // seconds after touching down before shots are straight
  const STEP_DOWN = 0.35;   // lower than this is a fall
  const BUMP_TIME = 0.08;   // seconds the eye takes to settle after a step
  const BODY = 0.3;         // metres kept free around the player
  const DASH = { speed: 24, seconds: 0.22 };
  const AREA = { side: 5, back: 2.5, ahead: 5 };

  class Walker {
    constructor(range) {
      this.range = range;
      this.top = RUN;
      this.steadyBelow = STEADY;
      this.area = AREA;
      this.reset();
    }

    reset() {
      this.placeAt(0, 0, 0);
    }

    // Stand somewhere, feet this high above the ground.
    placeAt(x, z, feet) {
      Object.assign(this, { vx: 0, vz: 0, vy: 0, feet, support: feet, bump: 0, dash: null, airborne: false, duck: 0, sinceLanding: 9 });
      Object.assign(this.range, { eyeX: x, eyeZ: z, eyeY: feet, wantJump: false, airborne: false });
    }

    // A burst in one direction that ignores the usual run speed.
    startDash(x, z) {
      const l = Math.hypot(x, z) || 1;
      this.dash = { x: (x / l) * DASH.speed, z: (z / l) * DASH.speed, left: DASH.seconds };
    }

    step(dt) {
      this._run(dt);
      this._fall(dt);
      this.duck = clamp(this.duck + ((this.range.wantDuck ? 1 : -1) * dt) / CROUCH_TIME, 0, 1);
      this.bump *= Math.exp(-dt / BUMP_TIME);
      this.range.eyeY = this.feet + this.bump - CROUCH_DROP * this.duck * this.duck * (3 - 2 * this.duck); // eases in and out
      this.range.airborne = this.airborne;
    }

    // W, A, S and D follow the direction you look in.
    _run(dt) {
      const r = this.range;
      const a = r.yaw * RAD, side = r.wish, ahead = r.wishAhead;
      const top = this.top * (1 - (1 - CROUCH_SPEED) * this.duck);
      const scale = top / Math.max(1, Math.hypot(side, ahead));
      const wantX = (Math.cos(a) * side + Math.sin(a) * ahead) * scale;
      const wantZ = (Math.cos(a) * ahead - Math.sin(a) * side) * scale;
      if (this.dash) {
        this.vx = this.dash.x;
        this.vz = this.dash.z;
        this.dash.left -= dt;
        if (this.dash.left <= 0) {
          this.dash = null;
          this.vx *= 0.2;
          this.vz *= 0.2;
        }
      }
      const rate = this.dash ? 0 : this.airborne ? AIR_CONTROL
        : wantX * this.vx + wantZ * this.vz < 0 ? COUNTER : side || ahead ? SPEED_UP : SLOW_DOWN;
      const dx = wantX - this.vx, dz = wantZ - this.vz, gap = Math.hypot(dx, dz);
      const part = gap ? Math.min(1, (rate * dt) / gap) : 0;
      this.vx += dx * part;
      this.vz += dz * part;

      if (r.level) this._runThrough(r.level, this.vx * dt, this.vz * dt);
      else this._runInYard(dt);
    }

    _runThrough(level, x, z) {
      const r = this.range;
      if (level.canMove(r.eyeX, r.eyeZ, r.eyeX + x, r.eyeZ, this.feet, BODY)) r.move(x, 0);
      else this.vx = 0;
      if (level.canMove(r.eyeX, r.eyeZ, r.eyeX, r.eyeZ + z, this.feet, BODY)) r.move(0, z);
      else this.vz = 0;
    }

    _runInYard(dt) {
      const r = this.range;
      const x = this._limit(r.eyeX, this._clearX(this.vx * dt), -this.area.side, this.area.side);
      if (x !== this.vx * dt) this.vx = 0;
      r.move(x, 0);
      const z = this._limit(r.eyeZ, this._clearZ(this.vz * dt), -this.area.back, this.area.ahead);
      if (z !== this.vz * dt) this.vz = 0;
      r.move(0, z);
    }

    _limit(at, step, low, high) {
      return at + step > high ? high - at : at + step < low ? low - at : step;
    }

    // How far a step can go before a wall is in the way.
    _clearX(step) {
      for (const w of this.range.walls) {
        const reach = w.half + BODY, side = Math.sign(w.x);
        if (Math.abs(w.z) < BODY && side * step > 0 && Math.abs(w.x) >= reach) step = side * Math.min(side * step, Math.abs(w.x) - reach);
      }
      return step;
    }

    _clearZ(step) {
      for (const w of this.range.walls) {
        const side = Math.sign(w.z);
        if (Math.abs(w.x) < w.half + BODY && side * step > 0 && Math.abs(w.z) >= BODY) step = side * Math.min(side * step, Math.abs(w.z) - BODY);
      }
      return step;
    }

    _fall(dt) {
      const { range } = this;
      const support = range.level ? range.level.groundAt(range.eyeX, range.eyeZ, this.feet) : 0;
      if (range.wantJump && !this.airborne) {
        this.vy = JUMP;
        this.airborne = true;
      }
      range.wantJump = false;
      this.sinceLanding += dt;
      if (!this.airborne) {
        if (this.feet - support > STEP_DOWN) this.airborne = true; // walked off an edge
        else {
          this.bump += this.feet - support; // the eye glides over a step
          this.feet = support;
        }
        return;
      }
      this.feet += this.vy * dt;
      this.vy -= GRAVITY * dt;
      if (this.feet > support) return;
      this.feet = support;
      this.vy = this.sinceLanding = 0;
      this.airborne = false;
    }

    // Speed as a share of a full run.
    get share() {
      return Math.hypot(this.vx, this.vz) / this.top;
    }

    get crouched() {
      return this.duck > 0.5;
    }

    get steady() {
      return !this.airborne && this.sinceLanding >= LAND && this.share < this.steadyBelow;
    }
  }

  AT.Walker = Walker;
})(globalThis);

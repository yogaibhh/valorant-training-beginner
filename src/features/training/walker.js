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
  const BODY = 0.3;         // metres kept free around the player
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
      Object.assign(this, { vx: 0, vz: 0, vy: 0, air: 0, duck: 0, sinceLanding: 9 });
      Object.assign(this.range, { eyeX: 0, eyeY: 0, eyeZ: 0, wantJump: false });
    }

    step(dt) {
      this._run(dt);
      this._jump(dt);
      this.duck = clamp(this.duck + ((this.range.wantDuck ? 1 : -1) * dt) / CROUCH_TIME, 0, 1);
      this.range.eyeY = this.air - CROUCH_DROP * this.duck;
    }

    // W, A, S and D follow the direction you look in.
    _run(dt) {
      const r = this.range;
      const a = r.yaw * RAD, side = r.wish, ahead = r.wishAhead;
      const top = this.top * (1 - (1 - CROUCH_SPEED) * this.duck);
      const scale = top / Math.max(1, Math.hypot(side, ahead));
      const wantX = (Math.cos(a) * side + Math.sin(a) * ahead) * scale;
      const wantZ = (Math.cos(a) * ahead - Math.sin(a) * side) * scale;
      const rate = this.air > 0 ? AIR_CONTROL
        : wantX * this.vx + wantZ * this.vz < 0 ? COUNTER : side || ahead ? SPEED_UP : SLOW_DOWN;
      const dx = wantX - this.vx, dz = wantZ - this.vz, gap = Math.hypot(dx, dz);
      const part = gap ? Math.min(1, (rate * dt) / gap) : 0;
      this.vx += dx * part;
      this.vz += dz * part;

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

    _jump(dt) {
      const grounded = this.air === 0;
      if (this.range.wantJump && grounded) this.vy = JUMP;
      this.range.wantJump = false;
      this.sinceLanding += dt;
      if (this.vy === 0) return;
      this.air += this.vy * dt;
      this.vy -= GRAVITY * dt;
      if (this.air > 0) return;
      this.air = this.vy = this.sinceLanding = 0;
    }

    // Speed as a share of a full run.
    get share() {
      return Math.hypot(this.vx, this.vz) / this.top;
    }

    get crouched() {
      return this.duck > 0.5;
    }

    get steady() {
      return this.air === 0 && this.sinceLanding >= LAND && this.share < this.steadyBelow;
    }
  }

  AT.Walker = Walker;
})(globalThis);

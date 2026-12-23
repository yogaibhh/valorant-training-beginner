// How far every sound carries on a map, in metres. The game uses it for what
// you hear, for what bots hear, and for the ring on the minimap. Estimates,
// made to fit maps that are 60 metres wide.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const { clamp } = AT.math;
  const STRIDE = 1.9;       // metres per step
  const LOUD_SPEED = 3.6;   // slower than this makes no sound, like walking with Shift
  const TELEPORT = 1;       // further than this in one frame is a new round, not a step
  const LINGER = 0.4;       // seconds a sound stays on the minimap
  const EDGE = 0.2;         // the last part of the reach fades to nothing
  const REACH = {
    step: 15, reload: 10, shot: 42, silenced: 26, dash: 15, heal: 15,
    throwing: 10, smoke: 26, fire: 26, scan: 26, wall: 26, wallDown: 26, flashThrow: 26, flashPop: 32,
    beep: 40, defuse: 18,
  };
  const SILENCED = ["ghost", "phantom", "spectre"];
  const ofGun = (id) => (SILENCED.includes(id) ? REACH.silenced : REACH.shot);

  // 1 nearby, 0 out of reach. Sounds without a reach are heard everywhere.
  const loudness = (reach, far) => (reach === undefined ? 1 : clamp((reach - far) / (EDGE * reach), 0, 1));

  // Adds up running distance and says when a foot comes down.
  class Feet {
    constructor(x, z, loud = LOUD_SPEED) {
      Object.assign(this, { x, z, loud, far: STRIDE * 0.7 });
    }

    step(x, z, dt) {
      const moved = Math.hypot(x - this.x, z - this.z);
      Object.assign(this, { x, z });
      if (moved > TELEPORT || moved / Math.max(dt, 0.001) < this.loud) {
        if (moved < 0.001) this.far = STRIDE * 0.7; // the first step comes early
        return false;
      }
      this.far += moved;
      if (this.far < STRIDE) return false;
      this.far -= STRIDE;
      return true;
    }
  }

  // The noise you make yourself. onNoise(reach) runs whenever others could hear it.
  class Footprint {
    constructor(range, walker, onNoise = () => {}) {
      Object.assign(this, { range, walker, onNoise, feet: new Feet(range.eyeX, range.eyeZ), inAir: false, reloading: false });
      range.loud = { reach: 0, until: 0 };
    }

    // The ring shows the loudest thing you did a moment ago.
    _show(reach, now) {
      const { loud } = this.range;
      if (reach >= loud.reach || now >= loud.until) this.range.loud = { reach, until: now + LINGER };
    }

    make(reach, now) {
      if (reach === undefined) return;
      this._show(reach, now);
      this.onNoise(reach, now);
    }

    update(dt, now, gun) {
      const { range, walker } = this, inAir = walker.airborne;
      const stepped = this.feet.step(range.eyeX, range.eyeZ, dt);
      if ((stepped && !inAir) || (this.inAir && !inAir)) this.make(REACH.step, now);
      else if (!inAir && !walker.dash && Math.hypot(walker.vx, walker.vz) >= LOUD_SPEED) this._show(REACH.step, now);
      this.inAir = inAir;
      const reloading = Boolean(gun && gun.reloading);
      if (reloading && !this.reloading) this.make(REACH.reload, now);
      this.reloading = reloading;
    }
  }

  AT.hearing = { REACH, STRIDE, LOUD_SPEED, LINGER, ofGun, loudness, Feet, Footprint };
})(globalThis);

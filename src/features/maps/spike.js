// A planted spike: how long is left, how far the defuse is, when it beeps.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const TIMER = 45;   // seconds, the same as in the game
  const DEFUSE = 7;   // also the same, and half of it is kept if you stop
  const PLANT = 4;

  class Spike {
    constructor(x, z, y, timer) {
      Object.assign(this, { x, z, y, timer: timer || TIMER, left: timer || TIMER, defused: 0, beepIn: 0 });
    }

    // Returns "boom", "beep" or null.
    tick(dt) {
      this.left -= dt;
      if (this.left <= 0) return "boom";
      this.beepIn -= dt;
      if (this.beepIn > 0) return null;
      this.beepIn = Math.max(0.14, Math.min(1, this.left / 25));
      return "beep";
    }

    // True once it is safe.
    defuse(dt) {
      this.defused += dt;
      return this.defused >= DEFUSE;
    }

    letGo() {
      this.defused = this.defused >= DEFUSE / 2 ? DEFUSE / 2 : 0;
    }
  }

  AT.Spike = Spike;
  Object.assign(Spike, { TIMER, DEFUSE, PLANT });
})(globalThis);

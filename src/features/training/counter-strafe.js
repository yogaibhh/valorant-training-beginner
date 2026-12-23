// Run, stop, shoot: how soon after starting to stop does the shot leave?
(function (root) {
  const AT = (root.AT = root.AT || {});
  const { between, median } = AT.math;
  const { makeBot } = AT.world;
  const FULL_SPEED = 0.85; // share of run speed that counts as really moving
  const TOO_LATE = 0.4;    // seconds

  class StopDrill extends AT.movement.MovingDrill {
    constructor(...args) {
      super(...args);
      Object.assign(this, { early: 0, late: 0, stops: [], ran: false, stopAt: null });
      this._spawn();
    }

    _spawn() {
      this.ran = false;
      this.stopAt = null;
      this.range.bots = [makeBot(between(this.rand, -12, 12), between(this.rand, 8, 11))];
    }

    tick(dt, now) {
      const share = this.walker.share;
      if (share >= FULL_SPEED) {
        this.ran = true;
        this.stopAt = null;
      } else if (this.ran && this.stopAt === null) this.stopAt = now;
    }

    shoot(now) {
      if (this.done) return null;
      this.shots++;
      if (!this.ran) {
        this.say("Run sideways first");
        return null;
      }
      if (!this.steady) {
        this.moving++;
        this.early++;
        this.say("Too early, still moving");
        return null;
      }
      const hit = this.range.aimedAt(this.range.bots[0]);
      if (!hit) return null;
      const took = now - this.stopAt;
      this.stops.push(took);
      if (took <= TOO_LATE) {
        this.heads++;
        this.say(`Perfect, ${Math.round(took * 1000)} ms`);
      } else {
        this.late++;
        this.say(`Too late, ${Math.round(took * 1000)} ms`);
      }
      this._spawn();
      return hit;
    }

    summary() {
      return { hits: this.heads, early: this.early, late: this.late, onMove: this.shots ? this.early / this.shots : 0, stop: this.stops.length ? median(this.stops) : null };
    }
  }

  AT.drills.CATALOG.counter = {
    name: "Counter-strafe", about: "Run with A or D, tap the opposite key to stop, then shoot the body or head at once.",
    create: (range, rand) => new StopDrill(range, rand, 45), better: 1,
    value: (s) => s.hits, format: (v) => `${v} clean stops`,
    facts: (s) => [["Stop to shot", AT.drills.ms(s.stop)], ["Too early", String(s.early)], ["Too late", String(s.late)]],
    advice: (s) => (s.early > s.hits
      ? "You click before you have stopped. Let go of D, tap A, then click. The other way round when you run left."
      : s.late > s.hits ? "The stop is fine but the shot is late. Get the crosshair on the target while you are still running."
        : "Good rhythm. Use the same pattern every time you leave a wall."),
  };

  AT.counterStrafe = { StopDrill, TOO_LATE };
})(globalThis);

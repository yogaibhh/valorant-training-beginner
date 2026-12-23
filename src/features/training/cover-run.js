// Run from cover to cover with W, A, S and D. Tall walls hide you standing,
// low ones only when you crouch. Every kill has to come from the marked spot.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const { between } = AT.math;
  const { makeBot } = AT.world;
  const TALL = 1;
  const LOW = -0.35;       // just over the eyes of someone crouching
  const WALL_AHEAD = 0.8;  // metres between a spot and its wall
  const BOT_Z = 17;
  const PATIENCE = 2;      // seconds in view before the bot hits you
  const REACHED = 0.8;     // metres
  const SPOTS = [
    { x: 0, z: 0.3, top: TALL }, { x: -3.2, z: 1.8, top: LOW }, { x: 2.6, z: 3, top: TALL },
    { x: -0.8, z: 4.6, top: LOW }, { x: 4, z: 0, top: LOW },
  ];

  class CoverDrill extends AT.movement.MovingDrill {
    constructor(...args) {
      super(...args);
      Object.assign(this, { times: [], died: 0, spot: SPOTS[0], exposed: 0 });
      this.range.walls = SPOTS.map((s) => ({ x: s.x, z: s.z + WALL_AHEAD, half: 0.75, top: s.top }));
      this._next(0);
    }

    _next(now) {
      const others = SPOTS.filter((s) => s !== this.spot);
      this.spot = others[Math.floor(this.rand() * others.length)];
      this.there = false;
      this.born = now;
      this.range.goal = { x: this.spot.x - this.range.eyeX, z: this.spot.z - this.range.eyeZ };
      this._bot();
    }

    _bot() {
      this.exposed = 0;
      this.range.bots = [Object.assign(makeBot(0, BOT_Z - this.range.eyeZ), { x: between(this.rand, -4, 4) - this.range.eyeX })];
    }

    tick(dt) {
      const { goal, bots } = this.range;
      if (!this.there && Math.hypot(goal.x, goal.z) < REACHED) {
        this.there = true;
        this.say(this.spot.top === LOW ? "Crouch to hide, stand to shoot" : "Step out, stop, shoot");
      }
      this.exposed = this.range.canSee(bots[0]) ? this.exposed + dt : 0;
      if (this.exposed > PATIENCE) {
        this.shotDown("Shot, get behind cover");
        this._bot();
      }
    }

    shoot(now) {
      if (this.done) return null;
      const hit = this.fire(now);
      if (hit !== "head") return hit;
      if (!this.there) {
        this.say("Reach the marker first");
        return null;
      }
      this.heads++;
      this.times.push(now - this.born);
      this._next(now);
      return hit;
    }
  }

  AT.drills.CATALOG.cover = {
    name: "Cover to cover", about: "Run to the marked cover with WASD, then peek and shoot the head. Low walls only hide you when you crouch with C.",
    create: (range, rand) => new CoverDrill(range, rand, 60), better: 1,
    value: (s) => s.hits, format: (v) => `${v} kills`,
    facts: (s) => [["Times shot", String(s.died)], ["Shots while moving", AT.drills.percent(s.onMove)], ["Time per cover", s.pace === null ? "-" : `${s.pace.toFixed(1)} s`]],
    advice: (s) => (s.onMove > 0.25 ? "Let go of the movement keys, let the crosshair settle, then click."
      : s.died > s.hits / 3 ? "Run straight to the next cover and hide there first. Only then peek and shoot."
        : "Good movement. In a match, plan the next cover before you leave the one you have."),
  };

  AT.coverRun = { CoverDrill, SPOTS };
})(globalThis);

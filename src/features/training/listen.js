// Listening: someone you cannot see runs towards you. Turn to the footsteps and
// click. Then the bot shows itself, so you see how close your guess was.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const { RAD, between, median, shuffle } = AT.math;
  const { makeBot } = AT.world;
  const ROUNDS = 12;
  const START = 21;      // metres away
  const SPEED = 4.4;     // metres per second
  const STRIDE = 1.9;    // metres per step, like every other bot
  const MISS = 1.5;      // it runs past you by this much
  const CAUGHT = 3.5;    // this close, and it has you
  const CLOSE = 20;      // degrees that count as found
  const SHOW = 1.3;      // seconds the bot stays in view
  const turn = (a) => ((((a + 180) % 360) + 360) % 360) - 180;

  class ListenDrill {
    constructor(range, rand) {
      Object.assign(this, { range, rand, done: false, round: 0, heads: 0, late: 0, swaps: 0, offs: [], times: [], noises: [], hint: null, runner: null, shown: false, tally: "Found" });
      // Every direction gets its turn, half of them behind you.
      this.angles = shuffle(Array.from({ length: ROUNDS }, (_, i) => (i + 0.5) * (360 / ROUNDS)), rand);
      this.next = 0.8;
    }

    _start(now) {
      const a = (this.range.viewYaw + this.angles[this.round] + between(this.rand, -12, 12)) * RAD;
      const x = Math.sin(a) * START, z = Math.cos(a) * START, side = this.rand() < 0.5 ? -MISS : MISS;
      const goX = Math.cos(a) * side - x, goZ = -Math.sin(a) * side - z, l = Math.hypot(goX, goZ);
      this.round++;
      this.range.bots = [];
      this.runner = { x, z, vx: (goX / l) * SPEED, vz: (goZ / l) * SPEED, far: STRIDE, since: now };
    }

    update(dt, now) {
      if (this.done) return;
      this.range.hurt = Math.max(0, this.range.hurt - dt * 2.5);
      const r = this.runner;
      if (!r) {
        if (now < this.next) return;
        if (this.round >= ROUNDS) this.done = true;
        else if (this.shown) {
          // A moment of silence before the next one.
          Object.assign(this, { shown: false, next: now + between(this.rand, 0.4, 1.2) });
          this.range.bots = [];
        } else this._start(now);
        return;
      }
      r.x += r.vx * dt;
      r.z += r.vz * dt;
      r.far += SPEED * dt;
      if (r.far >= STRIDE) {
        r.far -= STRIDE;
        this.noises.push({ name: "step", place: { x: r.x, z: r.z } });
      }
      if (Math.hypot(r.x, r.z) > CAUGHT) return;
      this.late++;
      this.range.hurt = 1;
      this._show(now, "Too late");
    }

    get bearing() {
      return Math.atan2(this.runner.x, this.runner.z) / RAD;
    }

    _show(now, text) {
      const bot = makeBot(this.bearing, Math.hypot(this.runner.x, this.runner.z));
      Object.assign(this, { runner: null, shown: true, next: now + SHOW, hint: { text, until: now + SHOW } });
      this.range.bots = [bot];
    }

    shoot(now) {
      if (this.done || !this.runner) return null;
      const off = Math.abs(turn(this.range.viewYaw - this.bearing)), found = off <= CLOSE;
      this.offs.push(off);
      this.times.push(now - this.runner.since);
      if (found) {
        this.heads++;
        this.noises.push({ name: "pickup" });
      } else if (off > 120) this.swaps++;
      this._show(now, found ? `Found, ${Math.round(off)}° off` : `${Math.round(off)}° off`);
      return null;
    }

    get remaining() {
      return null;
    }

    get progress() {
      return `Sound ${Math.max(1, this.round)} of ${ROUNDS}`;
    }

    summary() {
      const of = (list) => (list.length ? median(list) : null);
      return { hits: this.heads, total: ROUNDS, late: this.late, swaps: this.swaps, off: of(this.offs), pace: of(this.times) };
    }
  }

  AT.drills.CATALOG.listen = {
    name: "Listen for footsteps", about: "Wear headphones. Someone you cannot see runs at you. Turn to the sound and click before they arrive.",
    create: (range, rand) => new ListenDrill(range, rand), better: 1, silent: true, needsSound: true,
    value: (s) => s.hits, format: (v) => `${v} / ${ROUNDS}`,
    facts: (s) => [["Typical miss", s.off === null ? "-" : `${Math.round(s.off)}°`], ["Front and back mixed up", String(s.swaps)],
      ["Too late", String(s.late)], ["Time to decide", s.pace === null ? "-" : `${s.pace.toFixed(1)} s`]],
    advice: (s) => (s.late > s.total / 3
      ? "Turn as soon as you hear the first step. You can still correct on the way."
      : s.swaps >= 3 ? "Steps behind you sound duller. Turn a little: if the sound moves the wrong way, it is behind you."
        : s.hits < s.total * 0.6 ? "Turn until both ears hear the steps equally loud and clear, then click."
          : "Good ears. In a match, stop walking for a second when you want to listen."),
  };

  AT.listen = { ListenDrill, ROUNDS, CLOSE, START };
})(globalThis);

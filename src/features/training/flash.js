// A flash flies in: look away before it pops, then turn back and shoot.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const { between, median, clamp, RAD } = AT.math;
  const { makeBot, headY } = AT.world;
  const FLASHES = 12;
  const SAFE_ANGLE = 80;   // degrees away from the flash that keeps you clear
  const BLIND = 1.8;       // seconds
  const WINDOW = 2.6;      // seconds to answer after the pop

  class FlashDrill {
    constructor(range, rand) {
      Object.assign(this, { range, rand, time: 0, done: false, heads: 0, count: 0, dodged: 0, times: [], shots: 0, hint: null, phase: "wait", at: 1 });
      this.yaw = 0;
    }

    say(text) {
      this.hint = { text, until: this.time + 0.9 };
    }

    // Degrees between the view and the flash.
    offAngle() {
      const o = this.range.orb;
      const d = this.range.forward();
      const cos = (d.x * o.x + d.y * o.y + d.z * o.z) / Math.hypot(o.x, o.y, o.z);
      return Math.acos(clamp(cos, -1, 1)) / RAD;
    }

    update(dt, now) {
      if (this.done) return;
      this.time = now;
      this.range.blind = Math.max(0, this.range.blind - dt / BLIND);
      if (now < this.at) {
        if (this.phase === "fly") this._fly(now);
        return;
      }
      if (this.phase === "wait") {
        if (this.count >= FLASHES) {
          this.done = true;
          return;
        }
        this.count++;
        this.yaw = between(this.rand, -15, 15);
        this.windup = between(this.rand, 0.7, 1.1);
        this.phase = "fly";
        this.thrown = now;
        this.at = now + this.windup;
        this._fly(now);
      } else if (this.phase === "fly") this._pop(now);
      else {
        this.say("Too slow turning back");
        this._rest(now);
      }
    }

    _fly(now) {
      const t = (now - this.thrown) / this.windup;
      const far = 14 - 7 * t;
      const a = this.yaw * RAD;
      this.range.orb = { x: Math.sin(a) * far, y: -0.6 + 3.2 * t * (1.25 - t), z: Math.cos(a) * far };
    }

    _pop(now) {
      const safe = this.offAngle() >= SAFE_ANGLE;
      this.range.orb = null;
      if (safe) this.dodged++;
      else {
        this.range.blind = 1;
        this.say("Flashed");
      }
      this.safe = safe;
      this.range.bots = [makeBot(this.yaw, 11)];
      this.phase = "fight";
      this.popped = now;
      this.at = now + WINDOW;
    }

    _rest(now) {
      this.range.bots = [];
      this.phase = "wait";
      this.at = now + between(this.rand, 0.7, 1.5);
    }

    shoot(now) {
      if (this.done || this.phase !== "fight") return null;
      this.shots++;
      const hit = this.range.aimedAt(this.range.bots[0]);
      if (!hit) return null;
      if (this.safe) {
        this.heads++;
        this.times.push(now - this.popped);
      }
      this._rest(now);
      return hit;
    }

    get remaining() {
      return null;
    }

    get progress() {
      return `Flash ${this.count} of ${FLASHES}`;
    }

    get status() {
      return `${this.heads} kills`;
    }

    summary() {
      return { hits: this.heads, dodged: this.dodged, total: FLASHES, back: this.times.length ? median(this.times) : null };
    }
  }

  AT.drills.CATALOG.flash = {
    name: "Dodge the flash", about: "A white orb flies in: look away before it pops, then turn back and shoot the bot in the same place.",
    create: (range, rand) => new FlashDrill(range, rand), better: 1,
    value: (s) => s.hits, format: (v) => `${v} / ${FLASHES}`,
    facts: (s) => [["Flashes dodged", `${s.dodged} of ${s.total}`], ["Time to turn back and shoot", AT.drills.ms(s.back)]],
    advice: (s) => (s.dodged < s.total * 0.6
      ? "Turn at least a quarter turn as soon as you see the orb. Do not wait."
      : s.hits < s.dodged * 0.6 ? "You look away in time. Now remember where you were aiming and return to that point."
        : "Good reflexes. In a match, look away while backing into cover."),
  };

  AT.flash = { FlashDrill, FLASHES };
})(globalThis);

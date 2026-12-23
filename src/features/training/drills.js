// Drill rules. Each drill has update(dt, now), shoot(now), done, summary().
(function (root) {
  const AT = (root.AT = root.AT || {});
  const { between, median, clamp } = AT.math;
  const { makeBot, headRadius, headY, HEAD_R } = AT.world;
  const MAX_YAW = 45;

  // One bot at a time. The next one appears as soon as the head is hit.
  class TargetDrill {
    constructor(range, rand, options) {
      this.range = range;
      this.rand = rand;
      this.o = options; // next(index) -> {angle, distance} or null; seconds; timeout
      this.anchor = 0;
      this.log = [];
      this.shots = 0;
      this.heads = 0;
      this.time = 0;
      this.done = false;
      this._spawn(0);
    }

    _spawn(now) {
      const next = this.o.next(this.log.length);
      if (!next) {
        this.range.bots = [];
        this.done = true;
        return;
      }
      let side = this.rand() < 0.5 ? -1 : 1;
      if (Math.abs(this.anchor + side * next.angle) > MAX_YAW) side = -side;
      this.anchor = clamp(this.anchor + side * next.angle, -MAX_YAW, MAX_YAW);
      const roll = this.rand();
      const bot = makeBot(this.anchor, next.distance, {
        crouch: roll < 0.2,
        crate: roll > 0.8 ? 0.5 : 0,
      });
      this.range.bots = [bot];
      this.current = {
        born: now, misses: 0,
        angle: this.range.headAngle(bot), width: 2 * headRadius(bot),
      };
    }

    _finish(now, killed) {
      const c = this.current;
      this.log.push({ angle: c.angle, width: c.width, misses: c.misses, time: now - c.born, killed });
      this._spawn(now);
    }

    update(dt, now) {
      if (this.done) return;
      this.time = now;
      if (this.o.seconds && now >= this.o.seconds) this.done = true;
      else if (this.o.timeout && now - this.current.born >= this.o.timeout) this._finish(now, false);
    }

    shoot(now) {
      if (this.done) return null;
      this.shots++;
      const hit = this.range.aimedAt(this.range.bots[0]);
      if (hit === "head") {
        this.heads++;
        this._finish(now, true);
      } else this.current.misses++;
      return hit;
    }

    get remaining() {
      return this.o.seconds ? Math.max(0, this.o.seconds - this.time) : null;
    }

    summary() {
      const kills = this.log.filter((l) => l.killed);
      return {
        kills: kills.length,
        accuracy: this.shots ? this.heads / this.shots : 0,
        firstShot: kills.length ? kills.filter((l) => !l.misses).length / kills.length : 0,
        time: kills.length ? median(kills.map((l) => l.time)) : null,
      };
    }
  }

  // Hold an angle: a bot swings out from either side of the wall.
  class HoldDrill {
    constructor(range, rand, seconds) {
      Object.assign(this, { range, rand, seconds, time: 0, done: false, shots: 0, heads: 0, escaped: 0 });
      this.reactions = [];
      this.wall = { x: 0, z: 9, half: 1.1, top: 1.2 };
      range.walls = [this.wall];
      this._wait(0);
    }

    _wait(now) {
      this.range.bots = [];
      this.peekAt = now + between(this.rand, 1, 2.8);
      this.seenAt = null;
    }

    update(dt, now) {
      if (this.done) return;
      this.time = now;
      if (now >= this.seconds) {
        this.done = true;
        return;
      }
      if (now < this.peekAt) return;
      if (!this.range.bots.length) {
        this.side = this.rand() < 0.5 ? -1 : 1;
        this.range.bots = [Object.assign(makeBot(0, 10.5), { x: this.side * 0.5 })];
      }
      const bot = this.range.bots[0];
      const t = now - this.peekAt;
      const travel = 0.42;
      const out = t < travel + 1.1 ? Math.min(1, t / travel) : 1 - (t - travel - 1.1) / travel;
      if (out <= 0) {
        this.escaped++;
        this._wait(now);
        return;
      }
      bot.x = this.side * (0.5 + 1.35 * out);
      const edge = (this.wall.half * bot.z) / this.wall.z;
      if (this.seenAt === null && Math.abs(bot.x) - HEAD_R > edge) this.seenAt = now;
    }

    shoot(now) {
      if (this.done) return null;
      this.shots++;
      const bot = this.range.bots[0];
      const hit = bot ? this.range.aimedAt(bot) : null;
      if (hit === "head") {
        this.heads++;
        this.reactions.push(now - (this.seenAt === null ? now : this.seenAt));
        this._wait(now);
      }
      return hit;
    }

    get remaining() {
      return Math.max(0, this.seconds - this.time);
    }

    summary() {
      return {
        kills: this.heads,
        escaped: this.escaped,
        accuracy: this.shots ? this.heads / this.shots : 0,
        time: this.reactions.length ? median(this.reactions) : null,
      };
    }
  }

  // Keep the crosshair on the head of a strafing bot.
  class TrackDrill {
    constructor(range, rand, seconds) {
      Object.assign(this, { range, rand, seconds, time: 0, done: false, on: 0, counted: 0, v: 0, want: 2.2, turnAt: 0.8 });
      this.bot = makeBot(0, 10);
      range.bots = [this.bot];
    }

    update(dt, now) {
      if (this.done) return;
      this.time = now;
      if (now >= this.turnAt) {
        this.want = -Math.sign(this.want) * between(this.rand, 1.4, 2.8);
        this.turnAt = now + between(this.rand, 0.5, 1.4);
      }
      if (Math.abs(this.bot.x) > 3.5) this.want = -Math.sign(this.bot.x) * Math.abs(this.want);
      this.v += clamp(this.want - this.v, -14 * dt, 14 * dt);
      this.bot.x += this.v * dt;
      if (now > 1) {
        this.counted += dt;
        this.locked = this.range.headAngle(this.bot) < headRadius(this.bot) * 1.5;
        if (this.locked) this.on += dt;
      }
      if (now >= this.seconds) this.done = true;
    }

    shoot() {
      return null;
    }

    get remaining() {
      return Math.max(0, this.seconds - this.time);
    }

    summary() {
      return { onTarget: this.counted ? this.on / this.counted : 0 };
    }
  }

  const timed = (seconds, angles, distances) => (range, rand) =>
    new TargetDrill(range, rand, {
      seconds,
      next: () => ({ angle: between(rand, ...angles), distance: between(rand, ...distances) }),
    });

  const percent = (x) => `${Math.round(x * 100)}%`;
  const ms = (x) => (x === null ? "-" : `${Math.round(x * 1000)} ms`);

  // better: 1 when a higher value is better, -1 when lower is better.
  const CATALOG = {
    micro: {
      name: "Koreksi kecil", about: "Bot muncul dekat crosshair. Geser sedikit, berhenti, tembak.",
      create: timed(60, [1.5, 6], [10, 16]), better: 1, unit: "kill",
      value: (s) => s.kills, format: (v) => `${v} kill`,
    },
    flick: {
      name: "Flick kepala", about: "Bot muncul jauh ke samping. Pindah cepat, rapikan, tembak.",
      create: timed(60, [10, 38], [8, 14]), better: 1, unit: "kill",
      value: (s) => s.kills, format: (v) => `${v} kill`,
    },
    hold: {
      name: "Tahan angle", about: "Bot keluar dari balik tembok. Tunggu di setinggi kepala.",
      create: (range, rand) => new HoldDrill(range, rand, 60), better: -1, unit: "ms",
      value: (s) => (s.time === null ? null : Math.round(s.time * 1000)), format: (v) => `${v} ms`,
    },
    track: {
      name: "Ikuti target", about: "Bot jalan kiri kanan. Jaga crosshair tetap di kepala, nggak usah nembak.",
      create: (range, rand) => new TrackDrill(range, rand, 45), better: 1, unit: "%",
      value: (s) => Math.round(s.onTarget * 100), format: (v) => `${v}%`,
    },
  };

  function advice(id, s) {
    if (CATALOG[id].advice) return CATALOG[id].advice(s);
    if (id === "track") {
      return s.onTarget < 0.35
        ? "Gerakin mouse pelan dan ikuti badannya dulu, jangan loncat ngejar kepala."
        : "Sudah nempel. Sekarang fokus ke saat bot ganti arah.";
    }
    if (id === "hold") {
      if (s.accuracy < 0.6) return "Tunggu bot kelihatan dulu baru klik. Tahan crosshair sedikit di luar tepi tembok.";
      return "Akurasinya bagus. Taruh crosshair lebih dekat ke tempat kepala bakal muncul.";
    }
    if (s.accuracy < 0.6) return "Pelanin dulu. Pastikan crosshair berhenti di kepala sebelum klik.";
    if (s.accuracy > 0.85) return "Akurasinya tinggi. Coba sedikit lebih cepat.";
    return "Seimbang antara cepat dan akurat. Pertahankan ritmenya.";
  }

  AT.drills = { TargetDrill, HoldDrill, TrackDrill, CATALOG, advice, percent, ms, headY };
})(globalThis);

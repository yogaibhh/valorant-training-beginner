// Movement drills: strafe with A/D, stop, then shoot. Speeds are close to a
// rifle in Valorant, but this is an approximation of the feel, not a copy.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const { between, median, shuffle, clamp } = AT.math;
  const { makeBot, FLOOR } = AT.world;
  const RUN = 5.4;         // metres per second with a rifle
  const SPEED_UP = 40;
  const SLOW_DOWN = 26;    // keys released
  const COUNTER = 40;      // tapping the other way: accurate again in about 0.1 s
  const STEADY = 0.275;    // share of run speed that still shoots straight
  const LIMIT = 5;         // metres either side of the start
  const COVER = { z: 4, half: 1, top: 1.2 };
  const DEPTH = 11;        // distance of the bots behind the cover

  // The player's own feet: speed up, slow down, and how steady the aim is.
  class Walker {
    constructor(range) {
      this.range = range;
      this.top = RUN;
      this.steadyBelow = STEADY;
      this.reset();
    }

    reset() {
      this.v = 0;
      this.range.eyeX = 0;
    }

    step(dt) {
      const want = clamp(this.range.wish || 0, -1, 1) * this.top;
      const rate = (want * this.v < 0 ? COUNTER : want === 0 ? SLOW_DOWN : SPEED_UP) * dt;
      this.v += clamp(want - this.v, -rate, rate);
      const x = clamp(this.range.eyeX + this.v * dt, -LIMIT, LIMIT);
      if (Math.abs(x) === LIMIT) this.v = 0;
      this.range.strafe(x - this.range.eyeX);
    }

    // Speed as a share of a full run.
    get share() {
      return Math.abs(this.v) / this.top;
    }

    get steady() {
      return this.share < this.steadyBelow;
    }
  }

  class MovingDrill {
    constructor(range, rand, seconds) {
      Object.assign(this, { range, rand, seconds, time: 0, done: false, heads: 0, shots: 0, moving: 0, hint: null });
      this.walker = new Walker(range);
    }

    say(text) {
      this.hint = { text, until: this.time + 0.8 };
    }

    update(dt, now) {
      if (this.done) return;
      this.time = now;
      if (now >= this.seconds) {
        this.done = true;
        return;
      }
      this.walker.step(dt);
      this.tick(dt, now);
    }

    tick() {}

    get v() {
      return this.walker.v;
    }

    get steady() {
      return this.walker.steady;
    }

    // Shared shooting rule: a shot fired on the move never counts.
    fire(now) {
      this.shots++;
      if (!this.steady) {
        this.moving++;
        this.say("Masih gerak");
        return null;
      }
      const bot = this.range.bots[0];
      return bot ? this.range.aimedAt(bot) : null;
    }

    get remaining() {
      return Math.max(0, this.seconds - this.time);
    }

    summary() {
      return {
        hits: this.heads,
        onMove: this.shots ? this.moving / this.shots : 0,
        pace: this.times && this.times.length ? median(this.times) : null,
        died: this.died || 0,
        right: this.right || 0,
        wrong: this.wrong || 0,
      };
    }
  }

  // Open ground: change position before every kill.
  class StrafeDrill extends MovingDrill {
    constructor(...args) {
      super(...args);
      this.times = [];
      this._spawn(0);
      this.from = null; // the first shot is free
    }

    _spawn(now) {
      this.born = now;
      this.from = this.range.eyeX;
      this.range.bots = [makeBot(between(this.rand, -26, 26), between(this.rand, 9, 13), { crouch: this.rand() < 0.15 })];
    }

    get shifted() {
      return this.from === null || Math.abs(this.range.eyeX - this.from) >= StrafeDrill.STEP;
    }

    shoot(now) {
      if (this.done) return null;
      const hit = this.fire(now);
      if (hit !== "head") return hit;
      if (!this.shifted) {
        this.say("Geser dulu");
        return null;
      }
      this.heads++;
      this.times.push(now - this.born);
      this._spawn(now);
      return hit;
    }
  }
  StrafeDrill.STEP = 1;

  // Offsets are where a bot sits behind the cover as seen from here: 0 is the
  // middle, 1 is the edge.
  function hideBehindCover(range, offsets) {
    const wall = range.walls[0];
    range.bots = offsets.map((u) =>
      Object.assign(makeBot(0, DEPTH), { x: ((wall.x + u * wall.half) * DEPTH) / wall.z, feet: FLOOR }));
  }

  // Step out, stop, shoot. Standing in the open too long gets you shot.
  class PeekDrill extends MovingDrill {
    constructor(...args) {
      super(...args);
      this.times = [];
      this.died = 0;
      this.range.walls = [Object.assign({ x: 0 }, COVER)];
      this._spawn();
    }

    _spawn() {
      this.exposed = 0;
      hideBehindCover(this.range, [between(this.rand, -0.6, 0.6)]);
    }

    tick(dt) {
      if (!this.range.canSee(this.range.bots[0])) return;
      this.exposed += dt;
      if (this.exposed > PeekDrill.PATIENCE) {
        this.died++;
        this.say("Ketembak, kelamaan di luar");
        this._spawn();
      }
    }

    shoot(now) {
      if (this.done) return null;
      const hit = this.fire(now);
      if (hit === "head") {
        this.heads++;
        this.times.push(this.exposed);
        this._spawn();
      }
      return hit;
    }
  }
  PeekDrill.PATIENCE = 1.6;

  // Jiggle peek: look, get back into cover, then answer how many you saw.
  class InfoDrill extends MovingDrill {
    constructor(...args) {
      super(...args);
      Object.assign(this, { right: 0, wrong: 0, died: 0 });
      this.range.walls = [Object.assign({ x: 0 }, COVER)];
      this._spawn();
    }

    _spawn() {
      this.exposed = 0;
      this.looked = false;
      const count = 1 + Math.floor(this.rand() * 3);
      hideBehindCover(this.range, shuffle([-0.5, 0, 0.5], this.rand).slice(0, count));
    }

    tick(dt) {
      if (!this.range.bots.some((b) => this.range.canSee(b))) {
        this.exposed = 0;
        return;
      }
      this.looked = true;
      this.exposed += dt;
      if (this.exposed > InfoDrill.PATIENCE) {
        this.died++;
        this.say("Ketembak, balik lebih cepat");
        this._spawn();
      }
    }

    answer(n) {
      if (this.done) return;
      if (!this.looked) return this.say("Ngintip dulu");
      if (this.exposed > 0) return this.say("Sembunyi dulu, baru jawab");
      const ok = n === this.range.bots.length;
      this.say(ok ? "Benar" : `Salah, ada ${this.range.bots.length}`);
      if (ok) this.right++;
      else this.wrong++;
      this.heads = this.right;
      this._spawn();
    }

    shoot() {
      this.say("Jangan nembak, jawab pakai angka 1 sampai 3");
      return null;
    }
  }
  InfoDrill.PATIENCE = 0.9;

  const percent = AT.drills.percent;
  const seconds = (x) => (x === null ? "-" : `${x.toFixed(1).replace(".", ",")} detik`);
  const stopTip = "Lepas A atau D dulu, tunggu crosshair tenang, baru klik.";

  Object.assign(AT.drills.CATALOG, {
    strafe: {
      name: "Strafe lalu tembak", about: "Geser pakai A atau D, berhenti, tembak kepala, geser lagi.",
      create: (range, rand) => new StrafeDrill(range, rand, 60), better: 1,
      value: (s) => s.hits, format: (v) => `${v} kill`,
      facts: (s) => [["Nembak sambil gerak", percent(s.onMove)], ["Waktu per target", seconds(s.pace)]],
      advice: (s) => (s.onMove > 0.25 ? stopTip : !s.hits
        ? "Belum ada yang kena. Geser satu langkah, lepas tombol, lalu bidik kepalanya pelan-pelan."
        : "Berhentinya sudah rapi. Coba percepat jeda antara berhenti dan nembak."),
    },
    peek: {
      name: "Peek tembok", about: "Keluar pakai A atau D, berhenti, tembak. Kelamaan di luar berarti ketembak.",
      create: (range, rand) => new PeekDrill(range, rand, 60), better: 1,
      value: (s) => s.hits, format: (v) => `${v} kill`,
      facts: (s) => [["Ketembak", String(s.died)], ["Nembak sambil gerak", percent(s.onMove)], ["Kebuka sebelum kill", seconds(s.pace)]],
      advice: (s) => (s.onMove > 0.25 ? stopTip : s.died >= s.hits
        ? "Sebelum keluar, taruh crosshair setinggi kepala di tepi tembok."
        : "Bagus. Usahakan keluar sedikit saja, cukup sampai kepalanya kelihatan."),
    },
    info: {
      name: "Ngintip info", about: "Ngintip sebentar, sembunyi lagi, lalu tekan 1, 2, atau 3 sesuai jumlah musuh.",
      create: (range, rand) => new InfoDrill(range, rand, 60), better: 1, silent: true,
      value: (s) => Math.max(0, s.right - s.wrong), format: (v) => `${v} poin`,
      facts: (s) => [["Benar", String(s.right)], ["Salah", String(s.wrong)], ["Ketembak", String(s.died)]],
      advice: (s) => (!s.right
        ? "Belum ada yang benar. Keluar sampai musuh kelihatan, balik ke belakang tembok, lalu tekan angkanya."
        : s.died > s.right / 3
        ? "Tekan A atau D sebentar lalu langsung tekan arah sebaliknya."
        : "Ngintipnya aman. Di match, pakai ini buat cari info tanpa ikut duel."),
    },
  });

  AT.movement = { Walker, MovingDrill, StrafeDrill, PeekDrill, InfoDrill };
})(globalThis);

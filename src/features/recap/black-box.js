// Remembers the last seconds of a fight, so they can be explained and played
// back from the eyes of whoever got you.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const { RAD, clamp } = AT.math;
  const { FLOOR } = AT.world;
  const KEEP = 2.6;       // seconds remembered
  const LENGTH = 1.6;     // seconds played back
  const DELAY = 0.35;     // seconds before the playback starts
  const STAND = 1.6;
  const DUCK = 0.45;
  const mix = (a, b, k) => a + (b - a) * k;
  const turn = (a, b, k) => a + ((((b - a) % 360) + 540) % 360 - 180) * k;

  class BlackBox {
    constructor(level) {
      this.level = level;
      this.clear();
    }

    clear() {
      this.frames = [];
      this.shots = [];      // yours: { time, moving, hit }
      this.enemyShots = []; // theirs: { time, bot }
    }

    // enemies: objects with x, z, y, facing and bot. The bot is their identity.
    frame(now, range, walker, enemies) {
      const others = new Map();
      for (const e of enemies) others.set(e.bot, { x: e.x, z: e.z, y: e.y, height: e.bot.height, facing: e.facing });
      this.frames.push({ time: now, others, smokes: range.smokes,
        me: { x: range.eyeX, z: range.eyeZ, y: walker.feet, height: STAND - DUCK * walker.duck, yaw: range.viewYaw, pitch: range.viewPitch } });
      while (now - this.frames[0].time > KEEP) this.frames.shift();
    }

    shot(now, moving) {
      this.shots.push({ time: now, moving, hit: false });
      if (this.shots.length > 40) this.shots.shift();
    }

    hit() {
      if (this.shots.length) this.shots[this.shots.length - 1].hit = true;
    }

    enemyShot(bot, now) {
      this.enemyShots.push({ bot, time: now });
      if (this.enemyShots.length > 80) this.enemyShots.shift();
    }

    // killer: { bot, name, gun }. facts: { blind, reloading, watchers }.
    clip(killer, now, facts) {
      const reason = AT.recap.diagnose({ frames: this.frames, shots: this.shots, level: this.level, killer: killer.bot, now, ...facts });
      const frames = this.frames.filter((f) => now - f.time <= LENGTH && f.others.has(killer.bot));
      return new Replay(this.level, frames, this.enemyShots.filter((s) => s.bot === killer.bot && now - s.time <= LENGTH), killer, reason, now);
    }
  }

  // Plays the frames in real time, seen by the killer. You are outlined through walls.
  class Replay {
    constructor(level, frames, shots, killer, reason, diedAt) {
      Object.assign(this, { frames, shots, killer, reason, diedAt, fired: 0, bots: new Map() });
      this.gun = { id: killer.gun, quiet: false, reloading: false, scoped: false };
      this.range = new AT.Range(1);
      this.panels = level.panels || []; // the yard has panels, a map is drawn as a whole
      this.range.level = level.panels ? null : level;
      this.you = { x: 0, z: 0, feet: FLOOR, crate: 0, height: STAND, revealed: true };
    }

    playing(now) {
      return this.frames.length > 1 && now >= this.diedAt + DELAY;
    }

    // Moves the camera to this moment. Returns how many shots the killer just fired.
    seek(now) {
      const { frames, range } = this;
      const time = clamp(now - LENGTH - DELAY, frames[0].time, this.diedAt);
      let i = frames.findIndex((f) => f.time > time);
      if (i < 0) i = frames.length - 1;
      const a = frames[Math.max(0, i - 1)], b = frames[i], k = b.time > a.time ? clamp((time - a.time) / (b.time - a.time), 0, 1) : 1;
      const from = a.others.get(this.killer.bot), to = b.others.get(this.killer.bot);
      Object.assign(range, { eyeX: mix(from.x, to.x, k), eyeZ: mix(from.z, to.z, k), eyeY: mix(from.y, to.y, k), smokes: b.smokes });
      range.walls = this.panels.map((w) => Object.assign({}, w, { x: w.x - range.eyeX, z: w.z - range.eyeZ }));
      const place = (bot, p, q, looking) => Object.assign(bot, { x: mix(p.x, q.x, k) - range.eyeX, z: mix(p.z, q.z, k) - range.eyeZ, feet: FLOOR + mix(p.y, q.y, k), height: q.height, looking });
      place(this.you, a.me, b.me, b.me.yaw);
      range.bots = [this.you];
      for (const [id, q] of b.others) {
        if (id === this.killer.bot) continue;
        if (!this.bots.has(id)) this.bots.set(id, { crate: 0 });
        range.bots.push(place(this.bots.get(id), a.others.get(id) || q, q, q.facing));
      }
      // Bots only turn left and right, so tilt the view towards you when it faces you.
      const aim = Math.atan2(this.you.x, this.you.z) / RAD, flat = Math.hypot(this.you.x, this.you.z);
      range.yaw = turn(from.facing, to.facing, k);
      const facingYou = clamp(1 - Math.abs(turn(0, aim - range.yaw, 1)) / 30, 0, 1);
      range.pitch = (facingYou * Math.atan2(this.you.feet + this.you.height - range.eyeY, flat)) / RAD;
      const before = this.fired;
      while (this.fired < this.shots.length && this.shots[this.fired].time <= time) this.fired++;
      return this.fired - before;
    }
  }

  AT.BlackBox = BlackBox;
})(globalThis);

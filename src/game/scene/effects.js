// Short-lived things: sparks, tracers and bots breaking up when they go down.
// Positions are in the yard's own coordinates, so walking does not drag them.
(function (root) {
  const AT = (root.AT = root.AT || {});

  class Effects {
    constructor() {
      this.sparks = [];
      this.tracers = [];
      this.fallen = [];
      this.seenMarks = new WeakSet();
      this.bots = [];
      this.lastHit = -9;
    }

    burst(x, y, z, colour, count, speed) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * 2 * Math.PI, up = Math.random();
        this.sparks.push({ x, y, z, vx: Math.cos(a) * speed * (0.4 + up), vy: speed * (0.4 + up), vz: -speed * Math.random(), age: 0, life: 0.18 + 0.2 * Math.random(), size: 0.014 + 0.02 * Math.random(), colour });
      }
      this.sparks = this.sparks.slice(-160);
    }

    tracer(from, to) {
      this.tracers.push({ from, to, age: 0 });
      this.tracers = this.tracers.slice(-14);
    }

    update(range, dt, now) {
      const { eyeX, eyeZ } = range;
      for (const m of range.marks) {
        if (this.seenMarks.has(m)) continue;
        this.seenMarks.add(m);
        this.burst(m.x + eyeX, m.y, m.z + eyeZ, m.hit ? [1, 0.25, 0.28] : [0.85, 0.75, 0.58], m.hit ? 5 : 3, 1.6);
      }
      const justHit = now - this.lastHit < 0.15;
      for (const old of this.bots) {
        if (range.bots.includes(old.bot) || !(justHit || old.bot.down)) continue;
        // Shot by you: away from you. Otherwise backwards.
        const flat = Math.hypot(old.x - eyeX, old.z - eyeZ) || 1, back = ((old.bot.looking || 0) * Math.PI) / 180;
        const push = justHit ? [(old.x - eyeX) / flat, 0, (old.z - eyeZ) / flat] : [-Math.sin(back), 0, -Math.cos(back)];
        this.fallen.push(Object.assign({ age: 0, push }, old));
        this.burst(old.x, old.y - 0.2, old.z, [1, 0.27, 0.33], 14, 2.6);
      }
      this.bots = range.bots.map((bot) => ({ bot, x: bot.x + eyeX, y: AT.world.headY(bot), z: bot.z + eyeZ, feet: bot.feet }));
      for (const s of this.sparks) {
        s.age += dt;
        s.vy -= 9 * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.z += s.vz * dt;
      }
      this.tracers.forEach((t) => (t.age += dt));
      this.fallen.forEach((f) => (f.age += dt));
      this.sparks = this.sparks.filter((s) => s.age < s.life);
      this.tracers = this.tracers.filter((t) => t.age < 0.08);
      this.fallen = this.fallen.filter((f) => f.age < AT.rig.GONE);
    }
  }

  AT.Effects = Effects;
})(globalThis);

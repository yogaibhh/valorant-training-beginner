// Spray drill for automatic guns, tap drill for everything else.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const { RAD, between, mean } = AT.math;
  const { makeBot, headY } = AT.world;
  const { Gun, damageAt, scatter } = AT.recoil;
  const HEALTH = 150; // full health with heavy shields
  const SPRAY_DISTANCE = { SMG: 8, Sidearm: 7, Rifle: 10, Heavy: 10 };
  const TAP_DISTANCE = { Sidearm: [8, 15], Rifle: [14, 21], Shotgun: [3.5, 7], Sniper: [16, 21] };

  class GunDrill {
    constructor(range, rand, weapon) {
      Object.assign(this, { range, rand, weapon, gun: new Gun(weapon, rand), time: 0, done: false, held: false, hint: null, bullets: 0, hits: 0, heads: 0 });
      range.marks = [];
    }

    say(text) {
      this.hint = { text, until: this.time + 0.9 };
    }

    press(now) {
      this.held = true;
      return this.pull(now);
    }

    release() {
      this.held = false;
    }

    scope() {
      this.gun.toggleScope();
    }

    get status() {
      const g = this.gun;
      return g.reloadAt !== null ? "Reload" : `${g.ammo} / ${this.weapon.mag}`;
    }

    pull(now) {
      if (this.done) return null;
      const pellets = this.gun.fire(now);
      if (!pellets) return null;
      const extra = this.spread();
      if (extra) pellets.forEach((p) => {
        const push = scatter(extra, this.rand);
        p.x += push.x;
        p.y += push.y;
      });
      this.shotNumber = (this.shotNumber || 0) + 1;
      return this.land(pellets.map((p) => this.range.trace(p.x, p.y)), now) || "shot";
    }

    // Extra degrees of spread on top of the gun's own, for drills that move.
    spread() {
      return 0;
    }

    // Returns what was hit this frame so the stage can flash and play sound.
    update(dt, now) {
      if (this.done) return null;
      this.time = now;
      let hit = null;
      const keepFiring = () => (this.held && this.weapon.auto && this.gun.mode.burst === 1) || this.gun.burst > 0;
      for (let i = 0; i < 4 && keepFiring(); i++) {
        const result = this.pull(now);
        if (!result) break;
        hit = result === "shot" ? hit || result : result;
      }
      this.gun.step(dt, now);
      this.range.kickYaw = this.gun.yaw;
      this.range.kickPitch = this.gun.pitch;
      this.range.zoom = this.gun.mode.zoom;
      this.tick(now, dt);
      return hit;
    }
  }

  // Empty five magazines into one target and keep the bullets on it.
  class SprayDrill extends GunDrill {
    constructor(range, rand, weapon) {
      super(range, rand, weapon);
      this.mags = weapon.mag >= 50 ? 3 : 5;
      this.finished = 0;
      this.log = [];
      this.distance = SPRAY_DISTANCE[weapon.category];
      this.bot = makeBot(0, this.distance);
      range.bots = [this.bot];
      range.walls = [{ x: 0, z: this.distance + 0.6, half: 3.2, top: 2.6, board: true }];
    }

    land(traces) {
      let best = null;
      const aim = Math.atan2(headY(this.bot) - 0.25, this.distance) / RAD; // upper chest
      for (const t of traces) {
        this.bullets++;
        if (t.zone) this.hits++;
        if (t.zone === "head") this.heads++;
        best = t.zone === "head" ? "head" : best || (t.zone ? "body" : null);
        this.range.marks.push(Object.assign({ hit: Boolean(t.zone) }, t.point));
        this.log.push({ mag: this.finished, bullet: this.shotNumber, x: t.yaw, y: t.pitch - aim, hit: Boolean(t.zone) });
      }
      return best;
    }

    tick(now) {
      const g = this.gun;
      if (g.ammo === 0 && g.reloadAt === null) {
        this.finished++;
        this.shotNumber = 0;
        if (this.finished >= this.mags) this.endAt = now + 0.6;
        g.reload(now, 1.4);
        this.say(this.finished >= this.mags ? "Selesai" : "Lepas klik, balik ke dada");
        this.clear = true;
      } else if (this.clear && g.reloadAt === null) {
        this.clear = false;
        this.range.marks = [];
      }
      if ((this.endAt && now >= this.endAt) || now > 120) this.done = true;
    }

    get remaining() {
      return null;
    }

    get progress() {
      return `Mag ${Math.min(this.mags, this.finished + 1)} dari ${this.mags}`;
    }

    summary() {
      const early = this.log.filter((l) => l.bullet > 3 && l.bullet <= 12);
      return {
        kind: "spray", weapon: this.weapon, distance: this.distance, log: this.log,
        onTarget: this.bullets ? this.hits / this.bullets : 0,
        heads: this.bullets ? this.heads / this.bullets : 0,
        drift: early.length ? mean(early.map((l) => l.y)) : 0,
      };
    }
  }

  // Bots with full shields. Real damage decides how many hits they take.
  class TapDrill extends GunDrill {
    constructor(range, rand, weapon) {
      super(range, rand, weapon);
      Object.assign(this, { seconds: 45, kills: 0, triggers: 0, landed: 0, rushed: 0, unscoped: 0, yaw: 0 });
      this._spawn();
    }

    _spawn() {
      const span = this.weapon.id === "shorty" ? [2.5, 4.5] : TAP_DISTANCE[this.weapon.category];
      let yaw;
      do yaw = between(this.rand, -20, 20);
      while (Math.abs(yaw - this.yaw) < 5);
      this.yaw = yaw;
      this.range.bots = [makeBot(yaw, between(this.rand, ...span), { crouch: this.rand() < 0.15 })];
      this.health = HEALTH;
    }

    pull(now) {
      const steady = this.gun.steady;
      const result = super.pull(now);
      if (!result) return null;
      this.triggers++;
      if (!steady) this.rushed++;
      if (this.weapon.category === "Sniper" && !this.gun.scoped) {
        this.unscoped++;
        this.say("Buka scope dulu, klik kanan");
      }
      return result;
    }

    land(traces) {
      const bot = this.range.bots[0];
      const far = Math.hypot(bot.x, bot.z);
      let best = null;
      for (const t of traces) {
        this.range.marks.push(Object.assign({ hit: Boolean(t.zone) }, t.point));
        if (!t.zone) continue;
        this.health -= damageAt(this.weapon, far, t.zone);
        best = t.zone === "head" ? "head" : best || "body";
      }
      this.range.marks = this.range.marks.slice(-24);
      if (best) this.landed++;
      if (best === "head") this.heads++;
      if (this.health <= 0) {
        this.kills++;
        this._spawn();
      }
      return best;
    }

    tick(now) {
      if (this.gun.ammo === 0) this.gun.reload(now);
      if (now >= this.seconds) this.done = true;
    }

    get remaining() {
      return Math.max(0, this.seconds - this.time);
    }

    get progress() {
      return `${this.kills} kill`;
    }

    summary() {
      const share = (n) => (this.triggers ? n / this.triggers : 0);
      return {
        kind: "tap", weapon: this.weapon, kills: this.kills, landed: share(this.landed),
        headshots: this.landed ? this.heads / this.landed : 0, rushed: share(this.rushed), unscoped: share(this.unscoped),
      };
    }
  }

  const isSpray = (w) => w.auto && w.category !== "Shotgun";
  const create = (w) => (range, rand) => (isSpray(w) ? new SprayDrill(range, rand, w) : new TapDrill(range, rand, w));
  const value = (s) => (s.kind === "spray" ? Math.round(s.onTarget * 100) : s.kills);
  const format = (w, v) => (isSpray(w) ? `${v}%` : `${v} kill`);

  function advice(s) {
    const w = s.weapon;
    if (s.kind === "spray") {
      if (s.drift > 0.8) return "Pelurumu naik di atas target. Tarik mouse lebih jauh ke bawah di sepuluh peluru pertama.";
      if (s.drift < -0.8) return "Kamu narik terlalu jauh, pelurunya jatuh di bawah dada. Tarik lebih pelan.";
      if (s.onTarget < 0.5) return "Tinggi rendahnya sudah pas. Sekarang ikuti goyangan kiri kanannya pelan-pelan, jangan dikejar.";
      return "Kontrolnya bagus. Di match, tetap berhenti di 5 sampai 8 peluru kalau musuhnya jauh.";
    }
    if (!s.landed) return "Belum ada yang kena. Bidik dulu sampai crosshair berhenti di target, baru klik.";
    if (w.category === "Sniper" && s.unscoped > 0.2) return "Buka scope dulu dengan klik kanan. Tanpa scope, pelurunya nyebar jauh.";
    if (s.rushed > 0.5 && s.landed < 0.6) return "Tembakannya terlalu rapat. Tunggu crosshair turun lagi sebelum klik berikutnya.";
    if (w.category === "Shotgun") return "Tunggu jaraknya dekat dan arahkan ke dada, supaya sebagian besar peluru kena.";
    if (s.headshots < 0.4) return "Banyak yang kena badan. Mulai bidikan dari setinggi kepala.";
    return "Ritmenya pas. Coba percepat pindah ke target berikutnya.";
  }

  AT.recoilDrills = { GunDrill, SprayDrill, TapDrill, isSpray, create, value, format, advice };
})(globalThis);

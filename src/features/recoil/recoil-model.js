// How each gun kicks, settles and spreads. Curves come from recoil.data.js.
// Bullets that stay straight and side switching follow Riot's 11.08 patch notes
// for the guns it names; `guess` marks the ones filled in by feel.
(function (root) {
  const AT = (root.AT = root.AT || {});
  const { clamp } = AT.math;
  const KNIFE_SPEED = 6.75;  // metres per second
  const SWITCH_CHANCE = 0.1; // per bullet once the straight ones are gone
  const STANDING = { error: 1, pitch: 1, yaw: 1 };
  const SETTLE = 0.035;      // seconds the view lags behind the gun

  const PROTECT = { vandal: 6, phantom: 8, spectre: 5 };
  const PROTECT_GUESS = { bulldog: 5, warden: 5, stinger: 5, frenzy: 4, ares: 9, odin: 9 };
  const FLIP = { spectre: 0.28, stinger: 0.25, frenzy: 0.3 };

  // Straight lines between the points of a curve, flat outside it.
  function along(curve, x) {
    if (x <= curve[0][0]) return curve[0][1];
    for (let i = 1; i < curve.length; i++) {
      const [x1, y1] = curve[i];
      if (x > x1) continue;
      const [x0, y0] = curve[i - 1];
      return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
    }
    return curve[curve.length - 1][1];
  }

  function kickOf(w) {
    const c = AT.recoilCurves[w.id];
    return Object.assign({}, c, AT.stances[w.id], {
      climb: Math.max(...c.pitch.filter(([n]) => n <= w.mag).map(([, y]) => y)),
      protect: PROTECT[w.id] || PROTECT_GUESS[w.id] || 4,
      guess: !PROTECT[w.id],
      flip: FLIP[w.id] || 0.6,
      recover: c.recover || 0.4,
      tap: c.tap || 4,
      speed: c.speed * KNIFE_SPEED,
      steadyBelow: c.walk[1][0], // share of run speed that still shoots straight
      spinUp: w.id === "odin" ? 15.6 : null,
    });
  }

  const WEAPONS = AT.weaponStats.map((w) => Object.assign({}, w, { kick: kickOf(w) }));

  // Extra spread from moving, by share of the gun's run speed.
  function moveSpread(k, share) {
    if (share < k.steadyBelow) return 0;
    const last = k.walk[k.walk.length - 1];
    return share > last[0] ? k.run : along(k.walk, share);
  }

  // The same for everything the player's feet can do.
  function stanceSpread(k, walker) {
    if (walker.airborne) return k.air;
    const landing = along(AT.landing, walker.sinceLanding);
    return landing + (walker.crouched ? along(k.duck, walker.share) : moveSpread(k, walker.share));
  }

  class Gun {
    constructor(weapon, rand) {
      Object.assign(this, { weapon, rand, ammo: weapon.mag, heat: 0, side: 1, lean: 1, pitch: 0, yaw: 0, next: 0, lastShot: -9, resting: true, reloadAt: null, scoped: false, burst: 0, fired: 0, crouched: false });
    }

    get mode() {
      const w = this.weapon;
      return this.scoped && w.ads ? w.ads : { rate: w.rate, zoom: 1, burst: 1, first: w.first };
    }

    get rate() {
      const k = this.weapon.kick;
      if (!k.spinUp || this.scoped) return this.mode.rate;
      return this.weapon.rate + (k.spinUp - this.weapon.rate) * clamp(this.heat / 14, 0, 1);
    }

    get spread() {
      const k = this.weapon.kick;
      const hip = along(k.error, this.heat) * this.calm.error;
      if (!this.scoped) return hip;
      if (k.ads) return Math.max(0, hip * (k.ads.error || 1) + (k.ads.errorAdd || 0));
      return this.mode.first + hip - k.error[0][1];
    }

    // Crouching makes most guns kick and spread less.
    get calm() {
      return this.crouched ? this.weapon.kick.still : STANDING;
    }

    get steady() {
      return this.heat < 0.35;
    }

    toggleScope() {
      if (this.weapon.ads && !this.burst) this.scoped = !this.scoped;
    }

    // Returns pellet offsets in degrees from the crosshair, or null.
    fire(now) {
      if (this.reloadAt !== null || now < this.next || this.ammo <= 0) return null;
      const spread = this.spread;
      const pellets = Array.from({ length: this.weapon.pellets }, () => scatter(spread, this.rand));
      const start = Math.max(this.next, now - 0.03); // keep the true rate between frames
      const burst = this.mode.burst;
      if (burst > 1) {
        this.burst = this.burst ? this.burst - 1 : burst - 1;
        const gap = 1 / this.weapon.rate;
        this.next = start + (this.burst ? gap : Math.max(gap, burst / this.mode.rate - gap * (burst - 1)));
      } else this.next = start + 1 / this.rate;
      this.ammo--;
      this.fired++;
      if (this.ammo === 0) this.burst = 0;
      if (this.heat >= this.weapon.kick.protect && this.rand() < SWITCH_CHANCE) this.side = -this.side;
      this.heat = Math.min(this.heat + 1, this.weapon.mag);
      this.lastShot = now;
      this.resting = false;
      return pellets;
    }

    // Seconds until fully settled: one tap takes `recover`, every further
    // bullet adds a `tap`-th of it. That puts a full Vandal spray near 1.9 s.
    get settleTime() {
      const { recover, tap } = this.weapon.kick;
      return this.heat <= 1 ? this.heat * recover : recover * (1 + (this.heat - 1) / tap);
    }

    cool(seconds) {
      const { recover, tap } = this.weapon.kick;
      const left = Math.max(0, this.settleTime - seconds);
      this.heat = left <= recover ? left / recover : 1 + (left / recover - 1) * tap;
    }

    step(dt, now) {
      const k = this.weapon.kick;
      const since = now - this.lastShot;
      if (this.resting) this.cool(dt);
      else if (since > Math.min(0.2, 1.3 / this.rate)) {
        this.resting = true;
        this.cool(since);
      }
      if (this.heat === 0) {
        this.side = 1;
        this.lean = 1;
      }
      this.lean += clamp(this.side - this.lean, (-2 * dt) / k.flip, (2 * dt) / k.flip);
      const aimed = this.scoped && k.ads ? k.ads : {};
      const ease = 1 - Math.exp(-dt / SETTLE);
      this.pitch += (along(k.pitch, this.heat) * (aimed.pitch || 1) * this.calm.pitch - this.pitch) * ease;
      this.yaw += (along(k.yaw, this.heat) * this.lean * (aimed.yaw || 1) * this.calm.yaw - this.yaw) * ease;
      if (this.reloadAt !== null && now >= this.reloadAt) {
        this.reloadAt = null;
        this.ammo = this.weapon.mag;
      }
    }

    reload(now, seconds) {
      if (this.reloadAt !== null) return;
      this.reloadAt = now + (seconds === undefined ? this.weapon.reload : seconds);
      this.scoped = false;
      this.burst = 0;
    }
  }

  // A random point inside a circle of this many degrees.
  function scatter(radius, rand) {
    const r = radius * Math.sqrt(rand());
    const a = 2 * Math.PI * rand();
    return { x: Math.cos(a) * r, y: Math.sin(a) * r };
  }

  // The path with nobody holding the gun down and no side switch.
  function freePath(weapon) {
    const gun = new Gun(weapon, () => 0.5);
    const path = [];
    for (let now = 0, dt = 1 / 240; gun.ammo > 0 && now < 20; now += dt) {
      const at = { x: gun.yaw, y: gun.pitch };
      if (gun.fire(now)) path.push(at);
      gun.step(dt, now);
    }
    return path;
  }

  function damageAt(weapon, metres, zone) {
    const row = weapon.damage.find((d) => metres <= d[1]) || weapon.damage[weapon.damage.length - 1];
    return row[{ head: 2, body: 3, leg: 4 }[zone]];
  }

  AT.recoil = { WEAPONS, Gun, freePath, damageAt, moveSpread, stanceSpread, scatter, along, find: (id) => WEAPONS.find((w) => w.id === id) };
})(globalThis);
